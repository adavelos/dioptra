#!/usr/bin/env bash
# Dioptra: one command per action. Run ./make.sh help for the list.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FOUNDATION="$ROOT/../foundation"
cd "$ROOT"

load_env() {
  set -a
  # shellcheck disable=SC1091
  . "$ROOT/.env.dev"
  [ -f "$ROOT/.env.dev.secrets" ] && . "$ROOT/.env.dev.secrets"
  set +a
  # Paths in .env.dev are relative to the repository root; the backend runs from backend/.
  case "$DIOPTRA_DB_PATH" in /*) ;; *) DIOPTRA_DB_PATH="$ROOT/$DIOPTRA_DB_PATH" ;; esac
  case "$DIOPTRA_STATIC_DIR" in /*) ;; *) DIOPTRA_STATIC_DIR="$ROOT/$DIOPTRA_STATIC_DIR" ;; esac
  export DIOPTRA_DB_PATH DIOPTRA_STATIC_DIR
  mkdir -p "$(dirname "$DIOPTRA_DB_PATH")"
}

ui_deps() { [ -d "$ROOT/frontend/node_modules" ] || (cd "$ROOT/frontend" && npm ci --no-audit --no-fund); }

# <version>-<short commit>: what the app shows under the user's name and stores with feedback.
build_id() {
  local version
  version=$(sed -n 's/^version = "\(.*\)"/\1/p' "$ROOT/backend/pyproject.toml")
  echo "$version-$(git -C "$ROOT" rev-parse --short HEAD)"
}

usage() {
  cat <<'EOF2'
Usage: ./make.sh <command>

  dev                 API on DIOPTRA_PORT (auto-reload) and the Vite UI on DIOPTRA_UI_PORT
  serve               build the UI, then serve API and UI on one port (DIOPTRA_PORT)
  stop                stop what dev, serve or up started on this machine
  build               build the UI into frontend/dist
  test                backend tests, frontend unit tests, UI build, browser tests
  backup              copy the dev database to data/backups/ with an integrity check (keeps the newest 14)
  up | down | logs    the container (compose.yml); data in DIOPTRA_DATA_DIR (default ./data)
  deploy ACTION       the server, through foundation/ops/app-deploy.sh (ACTION: all, status, backup,
                      install-backup, fetch-backup, ...; add --dry-run first to print the commands)

  account ...         the people who may sign in (the shared login, foundation/security/bin/user.sh):
    add USER EMAIL ROLE [NAME]   new account; ROLE is admin, editor or reader; asks for the password
    role USER ROLE               change the role; the account's other applications are kept
    passwd USER                  set a new password
    disable USER | enable USER | remove USER
    list                         every account of the shared login, with its groups
                      Runs on the server over SSH. --local (first) runs on this machine's copy instead.

  feedback pull [--local]        download the Feedback box items into feedback/ (read only on the server)
  feedback sort                  file the items by the State in their ticket.md
EOF2
}

# ── accounts ────────────────────────────────────────────────────────────────
# Dioptra's role is one login group; an account may also hold groups of other applications, and
# changing the role here keeps those. Owners are left alone: they are admins already, everywhere.
DIOPTRA_GROUPS=(dioptra-admins dioptra-editors dioptra-readers)

role_group() {
  case "$1" in
    admin) echo dioptra-admins ;; editor) echo dioptra-editors ;; reader) echo dioptra-readers ;;
    *) echo "role: admin, editor or reader" >&2; exit 2 ;;
  esac
}

account() {
  local where=server
  if [ "${1:-}" = --local ]; then where=local; shift; fi
  local userctl
  if [ "$where" = local ]; then
    userctl() { "$FOUNDATION/security/bin/user.sh" "$@"; }
  else
    eval "$(grep -E '^(SERVER_HOST|SERVER_USER)=' "$FOUNDATION/gateway/deploy.env")"
    local remote="$SERVER_USER@$SERVER_HOST"
    userctl() { ssh -t "$remote" /opt/pa/security/bin/user.sh "$(printf '%q ' "$@")"; }
  fi
  # The current groups of USER, from `user.sh list` ("USER  GROUPS  EMAIL").
  groups_of() { userctl list | tr -d '\r' | awk -v u="$1" '$1 == u { print $2 }'; }

  local sub="${1:-}"; shift || true
  case "$sub" in
    add)
      [ $# -ge 3 ] && [ $# -le 4 ] || { echo "usage: ./make.sh account add USER EMAIL ROLE [NAME]" >&2; exit 2; }
      userctl add "$1" "$2" "$(role_group "$3")" "${4:-$1}"
      ;;
    role)
      [ $# -eq 2 ] || { echo "usage: ./make.sh account role USER ROLE" >&2; exit 2; }
      local want current kept=() g
      want=$(role_group "$2")
      current=$(groups_of "$1")
      [ -n "$current" ] || { echo "no account $1" >&2; exit 1; }
      case ",$current," in *,owners,*) echo "$1 is an owner: admin of every application already; not changed" >&2; exit 1 ;; esac
      for g in ${current//,/ }; do
        case " ${DIOPTRA_GROUPS[*]} " in *" $g "*) ;; *) kept+=("$g") ;; esac
      done
      kept+=("$want")
      userctl groups "$1" "$(IFS=,; echo "${kept[*]}")"
      ;;
    passwd|disable|enable|remove)
      [ $# -eq 1 ] || { echo "usage: ./make.sh account $sub USER" >&2; exit 2; }
      userctl "$sub" "$1"
      ;;
    list)
      userctl list
      ;;
    *) usage; exit 2 ;;
  esac
}

cmd="${1:-help}"
shift || true
case "$cmd" in
  dev)
    load_env; ui_deps
    (cd backend && uv run uvicorn dioptra.app:create_app --factory --host 127.0.0.1 --port "$DIOPTRA_PORT" --reload) &
    api=$!
    trap 'kill $api 2>/dev/null' EXIT INT TERM
    (cd frontend && npm run dev)
    ;;
  serve)
    load_env; ui_deps
    (cd frontend && npm run build)
    cd backend && exec uv run uvicorn dioptra.app:create_app --factory --host 127.0.0.1 --port "$DIOPTRA_PORT"
    ;;
  stop)
    pkill -f "uvicorn dioptra.app:create_app" 2>/dev/null || true
    pkill -f "$ROOT/frontend/node_modules/.bin/vite" 2>/dev/null || true
    if docker compose ps -q dioptra 2>/dev/null | grep -q .; then
      export DIOPTRA_DATA_DIR="${DIOPTRA_DATA_DIR:-$ROOT/data}"
      docker compose stop
    fi
    echo "Stopped."
    ;;
  build)
    ui_deps; cd frontend && npm run build
    ;;
  test)
    (cd backend && uv run pytest -q)
    ui_deps
    (cd frontend && npm run test:unit && npm run build && npm run test:ui)
    ;;
  backup)
    load_env
    mkdir -p "$ROOT/data/backups"
    out="$ROOT/data/backups/dioptra-$(date +%Y%m%d-%H%M%S).sqlite3"
    (cd backend && uv run python -c "import sqlite3,sys; s=sqlite3.connect(sys.argv[1]); d=sqlite3.connect(sys.argv[2]); s.backup(d); r=d.execute('PRAGMA integrity_check').fetchone()[0]; d.close(); s.close(); sys.exit(0 if r=='ok' else 'integrity check failed: '+r)" "$DIOPTRA_DB_PATH" "$out")
    ls -1t "$ROOT"/data/backups/dioptra-*.sqlite3 | tail -n +15 | xargs -r rm --
    echo "Backup: $out"
    ;;
  up)
    export DIOPTRA_DATA_DIR="${DIOPTRA_DATA_DIR:-$ROOT/data}"
    DIOPTRA_BUILD="$(build_id)"; export DIOPTRA_BUILD
    mkdir -p "$DIOPTRA_DATA_DIR"
    docker network inspect pa-edge >/dev/null 2>&1 || docker network create pa-edge >/dev/null
    docker compose up -d --build
    ;;
  down)
    export DIOPTRA_DATA_DIR="${DIOPTRA_DATA_DIR:-$ROOT/data}"
    docker compose down
    ;;
  logs)
    export DIOPTRA_DATA_DIR="${DIOPTRA_DATA_DIR:-$ROOT/data}"
    docker compose logs -f dioptra
    ;;
  deploy)
    opts=()
    if [ "${1:-}" = --dry-run ]; then opts=(--dry-run); shift; fi
    DIOPTRA_BUILD="$(build_id)"; export DIOPTRA_BUILD
    exec "$FOUNDATION/ops/app-deploy.sh" "${opts[@]}" "$ROOT" "$@"
    ;;
  account)
    account "$@"
    ;;
  feedback)
    sub="${1:-}"; shift || true
    case "$sub" in
      pull) exec python3 "$ROOT/tools/feedback.py" pull "$@" ;;
      sort) exec python3 "$ROOT/tools/feedback.py" sort ;;
      *) usage; exit 2 ;;
    esac
    ;;
  help|-h|--help) usage ;;
  *) usage; exit 2 ;;
esac

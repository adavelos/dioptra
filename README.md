# Dioptra — Project Finance

A web application for a construction and engineering practice: clients,
projects, partners, and the ledgers between them. The people of the practice
share one set of books, each signed in with their own account and working in a
role. It runs on the PA server behind the shared login, at `/dioptra/`.

It was a Windows desktop application (Tauri, Rust, one local SQLite file) until
2026-12-06; that version is kept under the git tag `desktop-final`. Its data was
not migrated: it was not in use, and the web application starts empty.

---

## 1. What the app is for

A practice takes on **projects** for **clients**, and engages **partners**
(subcontractors and suppliers) to deliver parts of them. Money moves in two
directions and has to be tracked separately:

- what a client has been **invoiced** and what they have **paid**
- what a partner has **billed** and what they have been **paid**

Everything the app shows — receivables, payables, margin, whether a project is
running healthy or over — is derived from those four facts. Nothing is entered
twice, and no total is ever stored.

### The domain, precisely

| Entity | Meaning | Key relations |
|---|---|---|
| **Client** | The paying party (ΕΡΓΟΔΟΤΗΣ) | has many projects |
| **Project** | A job with an agreed value (ΕΡΓΟ) | belongs to one client |
| **Partner** | Subcontractor, supplier, or other (ΣΥΝΕΡΓΑΤΗΣ) | engaged via commitments |
| **Commitment** | A partner engaged on a project at an agreed value | one project, one partner |
| **Ledger** | A running account (ΚΑΡΤΕΛΑ) | one per project, or one per commitment |
| **Entry** | A dated debit or credit line | belongs to one ledger |

Two rules are worth memorising, because most of the code exists to protect them:

1. **One client ledger per project.**
2. **One partner ledger per commitment** — and several commitments may exist for
   the same partner and project. That is deliberate: a separate purchase order
   and a separate subcontract are separate accounts, not one merged balance.

### Sign convention

The four money columns on every entry mean different things depending on which
side of the business the ledger sits on. Getting this backwards inverts every
figure downstream, so it is stated once here and honoured everywhere:

| | debit | credit |
|---|---|---|
| **Client ledger** | you invoiced the client | the client paid you |
| **Partner ledger** | you paid the partner | the partner billed you |

### Workspaces

Two independent sets of books — **Έργα** (construction projects) and
**Υπηρεσίες** (services) — selected by `mode`. Identical structure; only a noun
changes in the interface (*Project* / *Service*, `PRJ-` / `SRV-`). They never
mix: no query, view, or total ever spans both.

---

## 2. Shape of the system

```
browser ──► gateway (/dioptra/) ──► Authelia: signed in? which groups?
                │  strips /dioptra, forwards Remote-User and Remote-Groups
                ▼
        dioptra container (port 8006)
        ├─ FastAPI   backend/src/dioptra/      API under /api, /health, the built UI at /
        │   ├─ api.py        routes; every request one BEGIN IMMEDIATE transaction
        │   ├─ service.py    every read and write (ported from the desktop commands.rs)
        │   ├─ security.py   the caller and their role, from the forwarded groups
        │   ├─ errors.py     refusals as sentences, in English and Greek
        │   ├─ money.py      euros ↔ cents, the only place that rounds
        │   ├─ feedback.py   the Feedback box, and the read-only export for triage
        │   └─ migrations/   001 the schema, 002 who changed what, 003 feedback
        ├─ Vue UI    frontend/src/
        │   ├─ domain/store.js   domain model and every calculation (unchanged from desktop)
        │   ├─ domain/i18n.js    English and Greek
        │   ├─ api.js            Store's mutations → HTTP
        │   └─ App.vue, views/, modals/, components/
        └─ /data/dioptra.sqlite3   (server: /opt/pa/dioptra/data)
```

---

## 3. The decisions that shape everything

### The database is the only source of truth

Every mutation goes to the server, and the server returns **the entire
workspace**, which replaces what the browser holds. The browser never edits its
own copy, so it cannot drift from what is stored, and a change made by someone
else appears with the next write or reload.

A single practice's books are a few hundred kilobytes; a full reload is a
handful of indexed queries.

### Reads are synchronous, writes are asynchronous

`store.js` keeps the workspace in memory, so every read (`Store.clients()`,
`Store.projectPosition(p)`) is an ordinary synchronous call. `api.js` replaces
each mutating `Store` method with an async one that calls the API and feeds the
returned snapshot back through `Store.load()`. **Every mutation call site must
`await`.**

### Balances are never stored

Entries are the only facts. Every total, position and margin is computed:
`store.js` for display, the `ledger_totals` view for anything the database
needs.

### Money is integer cents in the database, euros on the wire

The database stores `*_cents INTEGER`. Conversion happens only in
`backend/src/dioptra/money.py`, rounding half away from zero.

### Invariants live in the schema

One client ledger per project, one partner ledger per commitment, no duplicate
client or partner names within a workspace: unique indexes, not JavaScript
checks. `errors.py` maps each constraint to the sentence the user reads.

### One set of books, several people

Everyone signed in sees the same books. Concurrent writes queue: every request
is one `BEGIN IMMEDIATE` transaction. Each record keeps who created it, who
changed it last, and when; the entry tables show it on hover.

---

## 4. Roles and accounts

The role comes from the login groups the gateway forwards:

| Group | Role | May |
|---|---|---|
| `owners` | admin | everything, in every PA application |
| `dioptra-admins` | admin | everything in Dioptra: records, entries, import, backup, reset |
| `dioptra-editors` | editor | records and entries; no import, backup or reset |
| `dioptra-readers` | reader | read only; the screens show a notice and no edit buttons |

Any other signed-in account is refused (403). A request with no identity
headers is the local admin `DIOPTRA_LOCAL_USER`: that is `./make.sh dev`, and
the container's host port, which is bound to `127.0.0.1` for that reason. The
server refuses what a role may not do; the screens only hide it.

Accounts are those of the shared login. `./make.sh account` wraps
`foundation/security/bin/user.sh`, over SSH on the server by default
(`--local` first runs on this machine's copy):

```bash
./make.sh account add eleni eleni@example.gr editor "Eleni K."   # asks for the password (12+ characters)
./make.sh account role eleni reader       # keeps the account's groups of other applications
./make.sh account passwd eleni
./make.sh account disable eleni           # enable, remove
./make.sh account list
```

Sign-in is the password only (Authelia `one_factor`). `Planned`: the
authenticator, later. A role change applies when the person's session ends.

---

## 5. Feedback

Every role has a **Feedback** button in the rail: a message and up to five
screenshots (PNG, JPEG, WebP or GIF, 5 MB each), chosen or pasted. The server
stores who sent it, their role, the screen, the workspace and the build
(`<version>-<commit>`, also shown under the user's name). There is no triage
screen in the application and no reply from it.

Triage follows the specs manager's process: `./make.sh feedback pull` downloads
the items (read only), the agent writes a ticket per item, the owner decides,
and approved items become `FB-n` rows in [BACKLOG.md](BACKLOG.md). The process
is [docs/feedback-process.md](docs/feedback-process.md).

---

## 6. Layout

```
dioptra/
├── backend/                 FastAPI, SQLAlchemy 2, SQLite, uv
│   ├── src/dioptra/
│   └── tests/               API, roles, money, migrations, feedback
├── frontend/                Vue 3, Vite
│   ├── src/
│   └── tests/
│       ├── baseline/        the shared workspaces and pinned figures
│       ├── unit/            store.js under node --test
│       └── ui/              Playwright over the built app and the real backend
├── tools/feedback.py        feedback pull and sort
├── tools/logo.py            regenerates logo.png and the app icon
├── docs/                    feedback process, the conversion plan
├── Dockerfile, compose.yml, .env.dev, .env.prod
└── make.sh                  one command per action
```

### Where to start reading

`frontend/src/domain/store.js`: the domain model, the calculations, and the
vocabulary. Read `commitmentPosition` and `projectPosition` and you understand
the business. Then `backend/src/dioptra/migrations/001_init.sql`, the same model
in SQL, and `backend/src/dioptra/service.py`.

---

## 7. Running it

Requires `uv`, Node 22 and, for the container, Docker.

```bash
./make.sh dev        # API on 8006 (auto-reload) and the Vite UI on 5278
./make.sh serve      # build the UI, serve everything on 8006
./make.sh test       # backend, frontend unit, UI build, browser tests
./make.sh up         # the container, on 127.0.0.1:8017, data in ./data
```

Settings are in `.env.dev` (development) and `.env.prod` (the container); there
are no secrets. The first browser test run needs
`cd frontend && npx playwright install chromium`.

### Screens and the API

The screens have one tool: the light and dark switch, beside the language
switch. Import, backup and reset are API calls for admins only
(`PUT /api/workspaces/{mode}`, `GET /api/backup`,
`POST /api/workspaces/{mode}/reset`), with no button (owner decision,
2026-12-06). The server checks the role on each.

Sample data, locally, for a look around (`./make.sh serve` or `dev` running):

```bash
for m in erga ypiresies; do
  curl -s -X PUT -H 'Content-Type: application/json' \
    --data @frontend/tests/baseline/$m.workspace.json \
    127.0.0.1:8006/api/workspaces/$m > /dev/null
done
```

### Deployment

Through the shared `foundation/ops/app-deploy.sh`, from `main` with a clean tree:

```bash
./make.sh deploy --dry-run all    # print the commands
./make.sh deploy all              # build, ship, sync, up, status
./make.sh deploy install-backup   # once: the nightly backup at 03:30
```

The first deployment needs no `seed-data`: the application starts empty. The
gateway route and the login rules are in `foundation/gateway` and
`foundation/security`; the order of the first deployment is R13 in
`foundation/PLAN.md`.

### Backup and restore

- On the server, nightly (`install-backup`), and on demand with
  `./make.sh deploy backup`; `./make.sh deploy fetch-backup` downloads the
  newest, and `python3 ../foundation/ops/sqlite-restore-check.py <file>` checks it.
- `GET /api/backup` (admin) returns the whole database, a consistent copy made
  with `VACUUM INTO` while the application runs.
- `PUT /api/workspaces/{mode}` (admin) replaces one workspace with an exported
  JSON file: every record gets a fresh id, and the codes are kept.

### Migrations

Add `backend/src/dioptra/migrations/00N_name.sql` and append it to
`MIGRATIONS` in `db.py`. Never edit or reorder one that has run on the server.
`user_version` tracks how far a database has come.

---

## 8. State of the work

**Done** (2026-12-06, locally): the web application with every screen of the
desktop one, roles, who changed what, the Feedback box and its triage tools,
the container, the gateway route and the login rules. Tests: backend, frontend
unit and browser suites pass; the gateway's own suites pass with the new route.

**Not done.** Deployment to the server (R13 in `foundation/PLAN.md`). PDF and
Excel export of ledgers. The authenticator for sign-in.

**Known limits.** A change by one person reaches another's screen at their next
write or reload, not live. Errors and confirmations use the browser's own
dialogs.

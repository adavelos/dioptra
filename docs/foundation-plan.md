# Plan: Dioptra as a Foundation Application

This plan moves Dioptra from a Windows desktop application (Tauri, Rust, local SQLite) to a web application that runs on the PA server behind the shared gateway and login, with several accounts. It follows the foundation rules in `/home/adavelos/pa/foundation/standards/STACK.md` and `/home/adavelos/pa/foundation/PRINCIPLES.md`.

## Status labels

- `Decided`: confirmed by the owner (2026-12-06).
- `Done`: built and tested locally (2026-12-06).
- `Proposed`: a design choice in this plan, not implemented.
- `Planned`: expected work, not started.

**Status (2026-12-06):** phases 0 to 5 are `Done`; the target design sections below are built as described, unless a
note says otherwise. Phase 6, the server, is `Planned` and tracked as R13 in `foundation/PLAN.md`. The design sections
keep their original `Proposed` wording as the record of what was agreed.
- `Open question`: needs the owner's decision.

## Current state

`Verified` from the repository on 2026-12-06 (branch `develop`, commit `e6c252c`):

| Part | What it is |
|------|------------|
| `app/` | Plain HTML, CSS and JS, no build. `store.js` (domain model and calculations, 560 lines), `app.js` (rendering, 1,173 lines), `i18n.js` (Greek and English), `persistence.js` (bridge to Rust or `localStorage`). |
| `src-tauri/` | Rust backend: 22 commands in `commands.rs`, migrations and daily backups in `db.rs`, constraint-to-message mapping in `error.rs`, euro-to-cent conversion in `model.rs`. |
| `src-tauri/migrations/001_init.sql` | Tables `client`, `partner`, `project`, `commitment`, `ledger`, `entry`, `counter`; view `ledger_totals`. Money in integer cents; every row carries `mode` (`erga` or `ypiresies`). |
| `tests/` | `node --test` unit suite over `store.js`, Playwright suite over `app/index.html`, shared baseline in `tests/baseline/`. |

Known gaps (`Verified`):

- No accounts and no notion of who made a change.
- The README says the database is in `%APPDATA%`; since commit `075550d` it is in `data/` beside the executable.
- The real books have not been imported yet (README, "State of the work").

## Decisions

| Topic | Decision |
|-------|----------|
| Accounts | `Decided`: one shared set of books (the practice's), with roles per account. |
| Login | `Decided`: the shared Authelia login. Dioptra reads `Remote-User` and `Remote-Groups` from the gateway, as ResOps does (`resops/backend-py/src/resops/security.py`). |
| Stack | `Decided`: the full stack in `STACK.md`: FastAPI, Pydantic, SQLAlchemy 2, SQLite, `uv`; Vue 3 with Vite. |
| Desktop app | `Decided`: retired. The last desktop commit is tagged before the Tauri code is removed. |
| Feedback | `Decided`: a feedback box in the application, triaged outside it with the specs manager process (pull, ticket, owner review, backlog, implemented, deployed). |
| Sign-in strength | `Decided`: password only to start (Authelia `one_factor`). The authenticator can be added later by changing the access rule only. |
| Accounts | `Decided`: managed with a `make.sh` tool in this repository. |
| Existing data | `Decided`: the desktop app is not in use. The web application starts empty; there is no data migration. |

## Target design

### Roles

`Proposed`: three roles, each from an Authelia group. A signed-in account with none of these groups gets 403 from the gateway (Authelia access rule), and 403 from the application as a second check.

| Role | Authelia group | Can |
|------|----------------|-----|
| Admin | `owners` or `dioptra-admins` | Everything, including import, workspace reset, and database backup download. |
| Editor | `dioptra-editors` | Read and change clients, partners, projects, commitments and entries; send feedback. |
| Reader | `dioptra-readers` | Read everything; send feedback. Every other change gets 403. |

Without identity headers (local development, the direct port) the caller is an admin, as in ResOps.

The relative who runs the practice gets `dioptra-admins` (`Assumption`). The `owners` group keeps full access because it covers every owner application.

### Change history

`Proposed`: with more than one person writing to the books, every row of `client`, `partner`, `project`, `commitment`, `ledger` and `entry` gets `created_by`, `updated_by` and `updated_at`, filled from `Remote-User`. This records who last changed a row; it does not store derived values, so it keeps the rule in `AGENTS.md` ("Never store a derived value").

### Feedback box

`Proposed`, modelled on the specs manager (`/home/adavelos/specs-support/sm2-space/sm2-analysis/Feedback-Process.md`):

In the application:

- A "Feedback" button on every screen opens a form: the message, and up to 5 screenshots (pasted or chosen as files).
- The application stores one row per item in table `feedback`: `id`, `at` (UTC), `author` (`Remote-User`), `role`, `context` (the screen route), `mode` (`erga` or `ypiresies`), `build`, `message`, and the screenshots in table `feedback_attachment`. Any role may send feedback.
- `build` is `<version>-<commit>`, baked into the image at build time. The application shows it under the user's name and in the feedback form, so a ticket can read the code the user saw.
- There is no triage screen in the application. Feedback ids are never reused or renumbered.

Outside the application, in this repository:

- `./make.sh feedback pull`: reads the server's feedback over SSH, read-only (`docker exec dioptra python -m dioptra.feedback export`), and writes one folder per item under `feedback/` (git-ignored): `item.json`, `screenshot-<n>.<ext>`, `item.html`.
- The folder follows the ticket's state, as in the specs manager: `1-not-analyzed/`, `2-analyzed/`, `3-decided/`, `4-implemented/`, `5-deployed/`. The key is `prod-<id>`; `./make.sh feedback sort` files the folders.
- Skill `.claude/skills/feedback-triage/SKILL.md`, adapted from the specs manager skill: pull, select (stop), write `ticket.md` (stop for the owner's review), add rows to `BACKLOG.md` (ids `FB-<n>`), then mark implemented and deployed. The ticket template and severity scale are the same.
- `docs/feedback-process.md`: the process for people, changed in the same commit as the skill.
- `Not implemented`, by design: replying to the sender from the application. The owner answers the relative directly.

### Accounts tool

`Proposed`: `./make.sh account <action>`, a wrapper over the shared `foundation/security/bin/user.sh`, so nobody types Authelia group names by hand.

| Command | Does |
|---------|------|
| `account add <username> <email> <admin\|editor\|reader> [display name]` | Creates the login account with the role's group; asks for the password. |
| `account role <username> <admin\|editor\|reader>` | Replaces the account's `dioptra-*` group and keeps its other groups. |
| `account passwd <username>` | Sets a new password. |
| `account disable\|enable\|remove <username>` | As `user.sh`. |
| `account list` | Lists the accounts that have a Dioptra role, with the role. |

- The role-to-group map is in one place in `make.sh`.
- It runs against the server by default (`ssh -t` to `/opt/pa/security/bin/user.sh`, server address from `foundation/gateway/deploy.env`), or against the local login with `--local`.
- It refuses to change an account in `owners`: those are managed with `user.sh` directly.

### Backend

`Proposed`: `backend/` with package `dioptra`.

- One Alembic-free migration runner like the Rust one: numbered SQL files, `PRAGMA user_version`. `001_init.sql` is kept as is; new files add the change-history columns (`002_audit.sql`) and `feedback` (`003_feedback.sql`). Rule unchanged: never edit a shipped migration.
- REST API under `api/`, one route per Rust command, keeping the camelCase field names. Every change returns the workspace snapshot, as now, so the frontend keeps one source of truth.
- Money: integer cents in the database, euros on the wire, conversion in one module (`dioptra/money.py`), replacing `model::money`.
- Constraint names mapped to user messages in one place, replacing `error.rs`.
- `reset_workspace` and `import_workspace` become admin-only, instead of DEV-only.
- `/health`, port from `DIOPTRA_PORT`, database at `/data/dioptra.sqlite3` (the shape the shared `ops/` scripts expect).
- The Rust unit tests in `db.rs` and `commands.rs` are ported to `pytest`, and the backend is checked against `tests/baseline/expected.mjs` figures.

### Frontend

`Proposed`: `frontend/`, Vue 3 and Vite.

- `store.js` moves as is to `frontend/src/domain/store.js` and keeps its synchronous read API and its `node --test` suite. It is the tested core and is not rewritten.
- `persistence.js` is replaced by a small API client using `fetch` with relative URLs (`api/...`).
- `app.js` is split into Vue components per screen. `i18n.js` is reused.
- `/api/me` returns the account and role; the UI hides change controls for readers (the backend still refuses them).
- Web app manifest with `start_url` and `scope` under `/dioptra/`, so the relative can add it to a phone or desktop home screen.
- The Playwright suite is adapted to the Vue screens and run against `./make.sh serve`.

### Foundation integration

`Proposed`:

| Item | Value |
|------|-------|
| Path prefix | `/dioptra/` |
| Container port | `8006` (`DIOPTRA_PORT`) |
| Local host port | `127.0.0.1:8017` (`DIOPTRA_HOST_PORT`) |
| Vite dev port | `5278` (`DIOPTRA_UI_PORT`) |
| Server folder | `/opt/pa/dioptra/` |
| Commands | `make.sh`: `dev`, `serve`, `stop`, `build`, `test`, `backup`, `up`, `down`, `logs`, `deploy`, `account`, `feedback` |

The ports were free in `foundation/PORTS.md` on 2026-12-06; they are checked again before the deploy.

Changes outside this repository:

- `foundation/gateway/nginx/gateway.conf`: `= /dioptra` redirect and `/dioptra/` behind `owner-auth.conf`.
- `foundation/security/config/configuration.yml`: a rule for `^/dioptra([/?].*)?$` allowing `owners`, `dioptra-admins`, `dioptra-editors`, `dioptra-readers`, policy `one_factor`.
- `foundation/security/bin/user.sh`: the three groups added to `known_groups`.
- `foundation/MANIFEST.md`, `PORTS.md`, `PLAN.md`: inventory entry, ports, and the decision that the shared login now serves a relative's application with its own roles.

## Phases

| # | Work | Check | Status |
|---|------|-------|--------|
| 0 | Repository: clone in `/home/adavelos/pa/dioptra` on `develop`; tag `desktop-final` on `e6c252c`. | Tag exists; history kept. | `Done`: tag `desktop-final` |
| 1 | Backend: schema, migrations 002 (change history) and 003 (feedback), all commands as REST routes, roles, feedback API and export. | `pytest` passes, including the baseline figures. | `Done`: 61 tests |
| 2 | Frontend: Vue screens, `store.js` moved with its tests, read-only mode, feedback box with screenshots, build stamp. | `node --test` and Playwright pass. | `Done`: 68 unit, 18 browser |
| 3 | Container and local foundation: `Dockerfile`, `compose.yml`, `make.sh`, `.env.dev`, `.env.prod`; local gateway and Authelia; `make.sh account` with `--local`. | Accounts made with the tool get their role under `/dioptra/` locally. | `Done`: image runs and answers `/health`; `gateway/test/e2e.sh` passes with a `dioptra-editors` account; the account tool was checked against a stand-in `user.sh`, not the real one |
| 4 | Feedback triage: `make.sh feedback pull` and `sort`, the skill, `docs/feedback-process.md`, `BACKLOG.md`. | A test item sent locally becomes a ticket and a backlog row. | `Done`: pull and sort checked on a real export; no ticket written yet |
| 5 | Remove `src-tauri/`, Tauri scripts and dependencies; update `README.md`, `AGENTS.md`, `CLAUDE.md`. | No Tauri files left; docs match the code. | `Done` |
| 6 | Server: deploy with `ops/app-deploy.sh` (`build`, `ship`, `sync`, `up`; starts empty), gateway and Authelia changes, accounts with `make.sh account`, nightly backup. | `/dioptra/` behind login; each account gets its role; one backup passes the restore check; one feedback pull works. | `Planned` |

Every change that alters how a figure is derived is reported on its own, as `CLAUDE.md` requires. The port aims to change no figure: the baseline fixtures prove it.

## Risks

- Moving the domain logic from Rust to Python can change a figure without anyone noticing. Mitigation: the baseline figures are checked by both the backend and the frontend suites.
- Import used to keep the file's ids, which collide across the two workspaces (both samples start at `cli_1`). `Done`: import now mints fresh ids and maps every reference; codes are kept.
- Two people editing at the same time: the last write wins on a row. `Assumption`: acceptable for a small practice; the change history shows who wrote last.
- A financial application on the public internet behind a password only. Mitigation: the authenticator is one access-rule change away (`one_factor` to `two_factor`), with no application change.
- Feedback screenshots may show the practice's figures. They stay on the server and in the git-ignored `feedback/` folder, and are never committed.

## Open questions

1. Which accounts and which role each (the relative as admin is the working assumption). Made with `make.sh account` in phase 6.
2. Should Claude read feedback through an MCP tool too, in addition to `make.sh feedback pull`? Not planned for now.
3. A Web Push notification to the owner on new feedback: not planned for now.

# Dioptra — Project Finance

A desktop application for a construction and engineering practice: clients,
projects, partners, and the ledgers between them. One machine, one SQLite file,
no server, no login, no network.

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
┌──────────────────────────── Tauri window ────────────────────────────┐
│                                                                       │
│  app/          WebView — plain HTML, CSS, JS. No framework, no build. │
│  ├─ app.js         rendering and events                               │
│  ├─ store.js       domain model, calculations, validation             │
│  └─ persistence.js ── the seam ──┐                                    │
│                                   │  invoke()                          │
├───────────────────────────────────┼──────────────────────────────────┤
│                                   ▼                                   │
│  src-tauri/    Rust — the only thing that touches the database        │
│  ├─ commands.rs   every read and write the frontend may perform       │
│  ├─ model.rs      wire types, euro↔cent conversion                    │
│  ├─ db.rs         connection, migrations, id sequences                │
│  └─ error.rs      one error type, user-readable messages              │
│                                   │                                    │
│                                   ▼                                    │
│              dioptra.sqlite  (OS app-data directory)                   │
└───────────────────────────────────────────────────────────────────────┘
```

There is **no bundler**. `app/` is loaded as-is in development and embedded into
the executable at build time. `window.__TAURI__` is exposed globally
(`withGlobalTauri`), so there is nothing to import and nothing to transpile.
Adding a frontend dependency later means adding Vite; until that day, this is one
whole class of problem the project does not have.

---

## 3. The five decisions that shape everything

### The database is the only source of truth

Every mutation goes to Rust, and Rust returns **the entire workspace**, which
replaces what the frontend holds. The frontend never edits its own copy, so it
cannot drift from what is on disk.

This sounds wasteful and is not. A single practice's books are a few hundred
kilobytes; a full reload is a handful of indexed queries. The correctness this
buys — there is exactly one place a number can come from — is worth far more
than the microseconds. Revisit only when a snapshot measurably hurts, which it
will not for years.

### Reads are synchronous, writes are asynchronous

`store.js` keeps the workspace in memory, so every read — `Store.clients()`,
`Store.projectPosition(p)`, `Store.portfolio()` — is an ordinary synchronous
call and all render code stays simple.

Writes cross into Rust and return promises. `persistence.js` replaces each
mutating `Store` method with an async version that calls the backend and feeds
the returned snapshot back through `Store.load()`.

**Every mutation call site must therefore `await`.** A missing `await` does not
throw; it renders before the write lands, and the record appears one repaint
late. If a saved row flickers in a beat behind, that is the cause, every time.

### Balances are never stored

Entries are the only facts. Every total, position, and margin is computed:
`store.js` for display, and the `ledger_totals` view for anything the database
needs to know. There is no cached total to invalidate and no reconciliation job,
because there is nothing that can disagree.

### Money is integer cents in the database, euros on the wire

Balances are sums of sums, and binary floats drift once you start adding them.
The database stores `*_cents INTEGER`. Conversion happens in exactly one place —
`model::money` — so the frontend keeps working in whole euros and no rounding
decision is ever made twice.

### Invariants live in the schema

One client ledger per project, one partner ledger per commitment, no duplicate
client or partner names within a workspace: all of these are unique indexes, not
JavaScript checks that a future call site can forget to run. `store.js` still
validates, but only to produce a good message before the round trip — the
database is what actually guarantees it.

`error.rs` maps each constraint name to the sentence the user reads. A
constraint added without a matching arm there will surface as raw SQLite text.

---

## 4. Layout

```
source/
├── app/                        frontend
│   ├── index.html              shell; script order matters
│   ├── styles.css              design tokens, light and dark
│   ├── store.js                domain model — the interesting file
│   ├── persistence.js          Store's mutations → SQLite or localStorage
│   └── app.js                  rendering and event handling
│
├── src-tauri/
│   ├── src/{main,commands,model,db,error}.rs
│   ├── migrations/001_init.sql
│   ├── capabilities/default.json   what the window is allowed to do
│   ├── icons/                      generated; see icons/README.md
│   ├── Cargo.toml, build.rs, tauri.conf.json
│
├── logo.png                    icon source, 1024×1024
├── tools-logo.py               regenerates it
└── package.json                only dependency is the Tauri CLI
```

### Where to start reading

`app/store.js` — the domain model, the calculations, and the vocabulary. Read
`commitmentPosition` and `projectPosition` and you understand the business.
Then `src-tauri/migrations/001_init.sql`, which is the same model in SQL.

---

## 5. Running it

Requires Rust, Node, and on Windows the MSVC build tools.

```
npm install
npm run dev      # first run compiles the Rust tree — 5-15 minutes
npm run build    # installer under src-tauri/target/release/bundle/nsis/
```

The bundle target is **NSIS only**. It installs per-user, so it needs no
administrator rights, and it checks for the WebView2 runtime and fetches it if
missing — which is the thing a bare `.exe` cannot do. MSI was dropped: it needs
admin and buys nothing without group-policy deployment.

The installer is **unsigned**. SmartScreen will show *"Windows protected your
PC"* on first run, and the client has to choose *More info → Run anyway*. Tell
them before they open it.

`app/index.html` also opens directly in a browser, with localStorage standing in
for SQLite. Use it for layout work — it saves a compile cycle. The browser path
is always DEV; it has no shipped form.

### DEV and PROD

The build profile is the switch, and it is the only switch. `npm run dev`
compiles a debug binary and is DEV; `npm run build` is PROD. There is no flag,
no environment variable and no setting, so a binary in a client's hands cannot
be argued into DEV by whoever is running it.

A DEV build carries a tools row at the foot of the left rail: theme, export,
import, **load sample data**, and **clear this workspace**. A PROD build has
none of it — the rail ends at the Έργα / Υπηρεσίες switch, and the app opens
empty on a fresh install rather than seeded.

The row not rendering is not the protection. Every command stays callable from
the webview console in a release build too, so `reset_workspace` and
`import_workspace` check the profile themselves through `dev_only()` in
`commands.rs` and refuse in PROD. Any future command that can destroy or
replace records needs the same guard; read-only ones like `db_path` and
`backup_database` do not, being the safety net rather than the hazard.

Sample data is a workspace `store.js` builds and returns — it is not installed
in place. The tools button feeds it through the same import path an exported
file takes, so the desktop build writes it to SQLite like any other data.

### Where the data lives

One file, `dioptra.sqlite`, in the OS application-data directory
(`%APPDATA%\gr.dioptra.app` on Windows) — never beside the executable, which
on Windows sits in Program Files and is not writable.

That one file is the entire backup. `backup_database` copies it through
SQLite's own `VACUUM INTO` rather than a filesystem copy, because under WAL a
plain copy can miss committed data.

**Automatic backups.** On startup, before the window opens, the app writes one
dated copy per calendar day to `backups/dioptra-YYYY-MM-DD.sqlite` beside the
database, keeping the last 14 and deleting older ones. Startup is deliberate:
it captures the books as the last session left them, before this one can damage
anything, and a second run on the same day will not overwrite the morning's copy
with damage the user is trying to undo. It needs no scheduled task — an external
job copying the file would race the app's own connection.

A failed backup is logged and never blocks the app from opening. Restoring is a
manual file copy over `dioptra.sqlite`, with the app closed.

### Migrations

Add `migrations/00N_name.sql`, append it to `MIGRATIONS` in `src/db.rs`. Never
edit or reorder one that has shipped — someone's real books have already been
through it. `user_version` tracks how far a database has come.

---

## 6. State of the work

**Done.** Schema, migrations, all backend commands, error mapping, backup, the
persistence bridge, a complete browser prototype, the DEV/PROD split, edit and
delete across every entity, the `await` migration, and daily rolling backups.

**Not started.** Importing the real books, PDF and Excel export of ledgers, a
signed installer, auto-update, and a smoke test suite over the commands.

**Known limits.** The installer is unsigned, so Windows SmartScreen warns on
first run. Import and export are DEV-only, which means the initial load of a
client's existing books has to be done from a development build.

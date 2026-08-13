# Working on this codebase

Read `README.md` first — it explains the domain and the five decisions the
design rests on. This file is about how to make changes without breaking them.

---

## Ground rules

**Match the surrounding style.** This codebase has a voice: aligned assignments,
section banners in comments, terse helpers, comments that explain *why* and never
*what*. `store.js` is the reference. Code that reads like it was generated is a
defect here even when it works.

**Do not add dependencies.** No framework, no bundler, no utility library. The
frontend is plain JS on purpose and `Cargo.toml` is short on purpose. If a task
seems to need one, say so and stop — do not introduce it and mention it after.

**Never store a derived value.** Balances, totals, margins, positions: computed
from entries, always. A schema change that caches a total is wrong regardless of
what it makes faster.

**Do not put business logic in `app.js`.** It renders and it dispatches events.
Rules and arithmetic live in `store.js` for display and in `commands.rs` for
persistence. A calculation appearing in a template string is a bug.

**Keep `store.js`'s read API synchronous.** Making a reader async cascades into
every render function. Only mutations cross into Rust.

---

## The invariants

These are enforced by unique indexes in `migrations/001_init.sql`. Do not
duplicate the enforcement in JavaScript, and do not weaken it:

- one client ledger per project
- one partner ledger per commitment
- no duplicate client or partner name within a workspace
- `mode` is `erga` or `ypiresies`, never anything else, never spanning both

If you add a constraint, add its arm to the `From<rusqlite::Error>` mapping in
`error.rs`, or it will surface to the user as raw SQLite text.

---

## Money

Euros on the wire, **integer cents in the database**. Conversion happens only in
`model::money`. Never introduce a `REAL` money column, never round outside that
module, and never compare monetary values for equality after arithmetic in JS.

---

## Adding a backend command

1. Write it in `commands.rs`, taking `mode: String` and returning
   `Result<Snapshot>` — mutations always return the fresh snapshot.
2. Register it in the `invoke_handler!` list in `main.rs`. Forgetting this
   produces a confusing runtime "command not found", not a compile error.
3. Add it to `MUTATIONS` in `persistence.js` with its argument mapping.
4. Errors: `Err(Error::msg("A sentence the user can act on."))` — lowercase
   technical jargon is not acceptable in a user-facing message.

Serde is `rename_all = "camelCase"`, so Rust `employer_id` is `employerId` on
the wire, matching what `store.js` already uses. Keep it that way; do not rename
fields to be tidier.

---

## Adding a migration

New file `migrations/00N_name.sql`, appended to `MIGRATIONS` in `db.rs`. **Never
edit or reorder a shipped migration** — real books have been through it. Test by
running the app against an existing database, not a fresh one.

---

## Mutations are async — three rules that follow

The migration is done. Every mutation goes through `attempt()`, which is now
`async`. What it left behind is worth stating, because all three failures are
silent and all three shipped once already:

**1. `await` every call site.** `if (!await attempt(...)) return;` inside an
`async` handler. A missing `await` does not throw — the rejected promise is
truthy, the caller proceeds as though the write succeeded, and the user is told
nothing. That is how records get discarded without a single error appearing.

**2. A mutation resolves to the workspace, not to the record.** The database
mints ids, so there is no record to hand back. Code that needs the new row reads
it out of `Store` afterwards — `Store.clients().find(...)` by the name it just
sent, `Store.clientLedgerOf(projectId)` for a ledger. Anything doing
`created.id` on a mutation result is reading a property off a snapshot.

**3. Numbers must be coerced before they cross.** `Object.fromEntries(new
FormData(...))` yields strings; the Rust structs declare `f64` and serde will
not coerce, so `"85000"` rejects the whole invoke before the command runs.
`#[serde(default)]` does not save you — it covers a missing field, not a
wrongly typed one. The conversion belongs in `persistence.js`'s argument
mappers, which own the wire format; not in `app.js`, where arithmetic does not
belong at all.

---

## DEV and PROD

There is one switch and it is the build profile. `npm run dev` compiles a debug
binary — that is DEV. `npm run build` is PROD. No flag, no env var, no setting:
a shipped binary cannot be argued into DEV by whoever is running it.

`is_dev_build()` in `commands.rs` is the only place that reads it. Two things
follow from it:

- The tools row in the rail (`#tools`) renders only in DEV. It ships `hidden`
  and `init()` reveals it, so PROD never flashes it.
- `reset_workspace` and `import_workspace` call `dev_only()` and refuse in
  PROD. **Hiding a button is not protection** — a command stays callable from
  the webview console. Any new command that can destroy or replace records
  gets the same guard. Read-only commands (`db_path`, `backup_database`) do
  not: they are the safety net, not the hazard.

---

## Testing a change

Two suites, one command. `npm test` runs both in sequence — the unit suite
first, because it is the fast guard, then the browser suite. First-time setup:
`npx playwright install chromium`.

- **`npm run test:unit`** — `node --test "tests/unit/*.test.mjs"`. Runs
  `store.js` in isolation: the calculations, the invariants, the workspace
  API, and the shared baseline.
- **`npm run test:ui`** — Playwright, `tests/ui/*.spec.mjs`. Opens the real
  `app/index.html` in headless Chromium with localStorage standing in for
  SQLite. This is the only path that exercises the async write-through and
  every render in `app.js`. It proves nothing about Rust.

File names own the runner: `*.test.mjs` is unit, `*.spec.mjs` is UI, and
`node --test` never matches the UI files.

The two suites share one source of truth. `tests/baseline/` holds the
checked-in workspaces — `Store.sample('erga')` and `Store.sample('ypiresies')`
serialized — plus `expected.mjs`, the pinned figures both suites assert
against. Regenerate with `node tests/baseline/gen.mjs`; never hand-edit a
fixture. A drift guard in `baseline.test.mjs` fails the run if a fixture is
not a fresh generation of the current model, so the baseline cannot go stale
silently. UI expectations are derived from `expected.mjs` through the same
Intl calls `app.js` makes, so a locale change updates every spec in one place.

What the browser path cannot cover, `npm run dev` must: a change touching the
Rust commands or the schema is not tested until the real app has run against a
real database that already has data in it. Never claim a backend change works
without `npm run dev`.

---

## Environment

Source is edited in WSL, and so is every test under `npm test` — neither
suite touches the Rust toolchain. **Rust builds and `npm run dev` run on
Windows.** Rust compiles against WebView2 and MSVC — it will not build under
WSL, and the Linux WebKit webview behaves differently besides.

Do not run `cargo` or `npm run dev` from WSL against a shared directory. Both
toolchains would share `src-tauri/target/`, mixing Linux and MSVC artifacts and
forcing endless rebuilds.

---

## When you are unsure

Ask. This is a working accounting system for a real practice — a plausible-looking
wrong number is worse than a missing feature, and it can go unnoticed for months.
If a change affects how a figure is derived, say so explicitly rather than
folding it into a larger diff.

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

## The async migration (current work)

`app.js` still calls `Store` mutations synchronously. They now return promises.

The good news: nearly every call site goes through `attempt()` at `app.js:72`.
Converting that helper and its callers covers most of the surface:

```js
async function attempt(fn) {
  try { await fn(); return true; }
  catch (err) { alert(err.message); return false; }
}
```

Each caller then becomes `if (!await attempt(...)) return;` inside an `async`
handler. The stragglers are the direct calls — `delEntry` and the `importJson`
path, which still calls `Store.load` instead of `Persistence.import`, so a
loaded file is never written to the database.

**A missing `await` does not throw.** It renders before the write lands and the
record appears one repaint late. If you see a saved row flicker in behind, that
is the cause. Check for it before assuming anything more interesting.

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

There is no test suite yet. Until there is:

- **Layout and rendering:** open `app/index.html` in a browser. localStorage
  stands in for SQLite, and the ⛁ tool loads sample data. No compile needed.
- **Anything touching the backend:** `npm run dev`. There is no shortcut; the
  browser path does not exercise a single line of Rust.
- **Schema changes:** run against a database that already has data in it.

Never claim a backend change works without having run `npm run dev`.

---

## Environment

Source is edited in WSL; **builds and tests run on Windows.** Rust compiles
against WebView2 and MSVC — it will not build under WSL, and the Linux WebKit
webview behaves differently besides.

Do not run `cargo` or `npm run dev` from WSL against a shared directory. Both
toolchains would share `src-tauri/target/`, mixing Linux and MSVC artifacts and
forcing endless rebuilds.

---

## When you are unsure

Ask. This is a working accounting system for a real practice — a plausible-looking
wrong number is worse than a missing feature, and it can go unnoticed for months.
If a change affects how a figure is derived, say so explicitly rather than
folding it into a larger diff.

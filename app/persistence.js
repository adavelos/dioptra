/* ══════════════════════════════════════════════════════════════════════════
   persistence.js — the seam between the UI and where the data actually lives
   ══════════════════════════════════════════════════════════════════════════

   Load order: store.js → persistence.js → app.js.

   store.js keeps its in-memory arrays and every calculation it already does.
   This file changes only *where the arrays come from* and *what happens after
   a mutation*:

       under Tauri   → SQLite, via the Rust commands in src-tauri/src/commands.rs
       in a browser  → localStorage, so the prototype still runs by double-click

   How it works: each mutating Store method is replaced by an async version
   that calls the backend, receives the full workspace snapshot back, and hands
   it to Store.load(). The reading half of the Store API — clients(), portfolio(),
   projectPosition() and the rest — is untouched and stays synchronous, which is
   why render code needs no rewriting.

   THE ONE THING app.js MUST CHANGE
   Mutations now return a Promise. Every call site becomes:

       await Store.createClient(data);   // in an async handler
       render();

   A forgotten `await` will not throw — it will simply render before the write
   lands, and the row will appear on the next repaint. If a newly added record
   flickers in late, that is the bug.
   ══════════════════════════════════════════════════════════════════════════ */

const Persistence = (function () {
  'use strict';

  const TAURI = typeof window !== 'undefined' && !!window.__TAURI__;
  const invoke = TAURI ? window.__TAURI__.core.invoke : null;
  const LS_KEY = 'dioptra.workspaces.v1';

  /* ── backends ───────────────────────────────────────────────────────
     Both expose the same two operations: run a named mutation, and give
     back the resulting snapshot of the active workspace.                */

  const sqlite = {
    async snapshot(mode) {
      return invoke('load_workspace', { mode });
    },
    async run(command, args) {
      return invoke(command, { mode: Store.mode, ...args });
    }
  };

  /* The browser fallback. Applies the mutation to the in-memory arrays via
     the original Store method, then writes the whole workspace to
     localStorage. Adequate for a prototype, and only for a prototype:
     no transactions, no constraints, a few megabytes of headroom. */
  const local = {
    async snapshot(mode) {
      const all = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
      return all[mode] || null;
    },
    async run(command, args, original) {
      const result = original(args);
      const all = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
      all[Store.mode] = Store.serialize();
      localStorage.setItem(LS_KEY, JSON.stringify(all));
      return result;
    }
  };

  const backend = TAURI ? sqlite : local;

  /* DEV or PROD. Rust decides from the build profile; the browser prototype
     is always DEV, since it has no shipped form. Resolved once in init(),
     because every caller is a render path and cannot await. */
  let dev = !TAURI;

  /* ── wire types ─────────────────────────────────────────────────────
     Every form builds its payload with `Object.fromEntries(new FormData())`,
     which yields strings for everything. The Rust structs declare `f64`, and
     serde does not coerce: `"85000"` arrives as a type error and the whole
     invoke rejects before the command runs. `#[serde(default)]` does not
     help — it covers a missing field, not a wrongly typed one.

     Converting here rather than in app.js keeps the arithmetic out of the
     render layer, and keeps it in the one file that owns the wire format. */
  const num = v => {
    if (v === '' || v === null || v === undefined) return 0;
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error('That amount is not a number.');
    return n;
  };

  const projectData    = d => ({ ...d, agreedInvoice: num(d.agreedInvoice),
                                       agreedCash:    num(d.agreedCash) });
  const commitmentData = d => ({ ...d, agreedAmount:  num(d.agreedAmount) });
  const entryData      = d => ({ ...d, invoiceDebit:  num(d.invoiceDebit),
                                       invoiceCredit: num(d.invoiceCredit),
                                       cashDebit:     num(d.cashDebit),
                                       cashCredit:    num(d.cashCredit) });

  /* ── mutation map ───────────────────────────────────────────────────
     Store method → Rust command, and how its arguments are named on the
     wire. Rust receives camelCase and deserialises to snake_case fields.  */
  const MUTATIONS = {
    createClient:     ['create_client',      d => ({ data: d })],
    updateClient:     ['update_client',      (id, d) => ({ id, data: d })],
    deleteClient:     ['delete_client',      id => ({ id })],

    createPartner:    ['create_partner',     d => ({ data: d })],
    updatePartner:    ['update_partner',     (id, d) => ({ id, data: d })],
    deletePartner:    ['delete_partner',     id => ({ id })],

    createProject:    ['create_project',     d => ({ data: projectData(d) })],
    updateProject:    ['update_project',     (id, d) => ({ id, data: projectData(d) })],
    deleteProject:    ['delete_project',     id => ({ id })],

    createCommitment: ['create_commitment',  d => ({ data: commitmentData(d) })],
    updateCommitment: ['update_commitment',  (id, d) => ({ id, data: commitmentData(d) })],
    deleteCommitment: ['delete_commitment',  id => ({ id })],

    ensureClientLedger: ['ensure_client_ledger', projectId => ({ projectId })],

    /* addEntry/removeEntry drop the `kind` argument the prototype needed:
       a ledger id identifies its own kind in the database. Kept in the
       signature so existing call sites keep working unchanged. */
    addEntry:    ['add_entry',    (kind, ledgerId, data) => ({ ledgerId, data: entryData(data) })],
    updateEntry: ['update_entry', (kind, ledgerId, id, data) => ({ id, data: entryData(data) })],
    removeEntry: ['remove_entry', (kind, ledgerId, entryId) => ({ id: entryId })],

    reset: ['reset_workspace', () => ({})]
  };

  /* Replace each mutation with an async write-through version. */
  function wrap() {
    for (const [method, [command, toArgs]] of Object.entries(MUTATIONS)) {
      const original = Store[method];
      if (typeof original !== 'function') continue;   // not yet implemented in store.js

      Store[method] = async function (...callArgs) {
        if (!TAURI) return local.run(command, null, () => original.apply(Store, callArgs));

        const snapshot = await backend.run(command, toArgs(...callArgs));
        Store.load(snapshot);       // single source of truth: the database
        return snapshot;
      };
    }
  }

  /* ── public ─────────────────────────────────────────────────────────── */
  return {
    get isDesktop() { return TAURI; },
    get isDev() { return dev; },

    /* Call once, before the first render. Loads the active workspace and
       installs the write-through wrappers. */
    async init() {
      wrap();
      if (TAURI) dev = await invoke('is_dev');
      await this.reload();
    },

    /* Pull the active workspace from storage into Store. Call after any
       mode switch. */
    async reload() {
      const snapshot = await backend.snapshot(Store.mode);
      if (snapshot) Store.load(snapshot);
    },

    /* Replace the active workspace with an exported file's contents. */
    async import(payload) {
      if (TAURI) {
        const snapshot = await invoke('import_workspace', { mode: Store.mode, payload });
        Store.load(snapshot);
      } else {
        Store.load(payload);
        await local.run(null, null, () => {});
      }
    },

    /* Where the database file is, so the user can be told. */
    async databasePath() {
      return TAURI ? invoke('db_path') : '(browser storage)';
    },

    /* One file is the whole backup. Prompts for a destination. */
    async backup() {
      if (!TAURI) throw new Error('Backup is only available in the desktop app.');
      const stamp = new Date().toISOString().slice(0, 10);
      const dest = await window.__TAURI__.dialog.save({
        defaultPath: `dioptra-backup-${stamp}.sqlite`,
        filters: [{ name: 'SQLite database', extensions: ['sqlite'] }]
      });
      if (!dest) return null;
      return invoke('backup_database', { dest });
    }
  };
})();

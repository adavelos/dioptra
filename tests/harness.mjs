/* ══════════════════════════════════════════════════════════════════════════
   harness.mjs — loading store.js into Node without changing it
   ══════════════════════════════════════════════════════════════════════════

   store.js is an IIFE assigning a global `const Store`, written for a <script>
   tag: no exports, nothing Node can import. It is also entirely free of DOM —
   no document, no window, no localStorage — so the only thing missing is a
   way in.

   `new Function` is that way. The source is evaluated in its own scope and the
   appended `return` hands back the object the IIFE built. store.js is never
   read as a module and never edited to suit the tests, which is the point:
   these tests exercise the file that ships.

   Each call re-evaluates, so every test gets its own WORKSPACES. Store holds
   module-level state, and sharing one instance would leak a client created in
   one test into the counts of the next.
   ══════════════════════════════════════════════════════════════════════════ */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SRC = readFileSync(new URL('../app/store.js', import.meta.url), 'utf8');

export const freshStore = () => new Function(`${SRC}\nreturn Store;`)();

/* ── money ──────────────────────────────────────────────────────────────
   AGENTS.md: never compare monetary values for equality after arithmetic in
   JS. Half a cent is the tolerance — finer than the integer cents the
   database stores, so a real error cannot hide underneath it. */
export function closeTo(actual, expected, what = 'value') {
  assert.ok(
    Math.abs(actual - expected) < 0.005,
    `${what}: expected ≈ ${expected}, got ${actual}`
  );
}

/* ── fixtures ───────────────────────────────────────────────────────────
   The least a number can hang off: one client, one partner, one project.
   Revenue defaults round so margins read at a glance. */
export function seed(S, project = {}) {
  const client  = S.createClient({ name: 'Papadopoulos Bros' });
  const partner = S.createPartner({ name: 'Betonex Concrete' });
  const proj    = S.createProject({
    title: 'Block A', employerId: client.id,
    agreedInvoice: 100000, agreedCash: 0, ...project
  });
  return { client, partner, project: proj };
}

/* Entry tuples everywhere below are [invDr, invCr, cashDr, cashCr] — the
   order totals() reads them in. Dates are constant on purpose: no figure in
   store.js is derived from one, and varying them would imply otherwise. */
const ENTRY = ([invoiceDebit, invoiceCredit, cashDebit, cashCredit]) =>
  ({ date: '2026-03-01', invoiceDebit, invoiceCredit, cashDebit, cashCredit });

/* A commitment with its partner ledger already posted to. */
export function commit(S, { projectId, partnerId, agreedAmount = 0, entries = [] }) {
  const commitment = S.createCommitment({ projectId, partnerId, agreedAmount });
  const ledger     = S.partnerLedgerOf(commitment.id);
  entries.forEach(e => S.addEntry('partner', ledger.id, ENTRY(e)));
  return { commitment, ledger };
}

/* The client ledger for a project, posted to. */
export function billClient(S, projectId, entries = []) {
  const ledger = S.ensureClientLedger(projectId);
  entries.forEach(e => S.addEntry('client', ledger.id, ENTRY(e)));
  return ledger;
}

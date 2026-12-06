/* ══════════════════════════════════════════════════════════════════════════
   harness.mjs — shared fixtures for the store.js unit suite
   ══════════════════════════════════════════════════════════════════════════

   `freshStore` comes from ../baseline/loader.mjs — the one way store.js is
   evaluated in Node, shared with the baseline generator so unit and UI tests
   build and read the same workspace. Everything here builds small fixtures on
   top of it and holds the money-comparison tolerance.
   ══════════════════════════════════════════════════════════════════════════ */

import assert from 'node:assert/strict';
import { freshStore } from '../baseline/loader.mjs';

export { freshStore };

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

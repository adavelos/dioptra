/* ══════════════════════════════════════════════════════════════════════════
   calculations.test.mjs — every figure the user reads
   ══════════════════════════════════════════════════════════════════════════

   Nothing here is stored, so nothing here is checked by the schema. These
   functions are the only definition of what a balance, a position or a margin
   means, and a sign flipped in one of them produces a plausible wrong number
   rather than an error. That is the failure this file exists to catch.
   ══════════════════════════════════════════════════════════════════════════ */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { freshStore, closeTo, seed, commit, billClient } from './harness.mjs';

/* ── totals ─────────────────────────────────────────────────────────────
   The raw four-column sum. Everything else is built on it. */
describe('totals', () => {
  test('sums each column and balances debit against credit', () => {
    const S = freshStore();
    const t = S.totals([
      { invoiceDebit: 100, invoiceCredit:  40, cashDebit: 10, cashCredit: 4 },
      { invoiceDebit:  50, invoiceCredit:  10, cashDebit:  5, cashCredit: 1 }
    ]);
    closeTo(t.invDr,   150, 'invDr');
    closeTo(t.invCr,    50, 'invCr');
    closeTo(t.cashDr,   15, 'cashDr');
    closeTo(t.cashCr,    5, 'cashCr');
    closeTo(t.invBal,  100, 'invBal');
    closeTo(t.cashBal,  10, 'cashBal');
    closeTo(t.total,   110, 'total');
  });

  test('an absent ledger and an empty one agree', () => {
    const S = freshStore();
    for (const entries of [[], null, undefined]) {
      const t = S.totals(entries);
      closeTo(t.total, 0, 'total');
      closeTo(t.invBal, 0, 'invBal');
    }
  });

  test('missing columns count as zero, not NaN', () => {
    const S = freshStore();
    const t = S.totals([{ invoiceDebit: 100 }]);
    closeTo(t.invDr, 100, 'invDr');
    closeTo(t.total, 100, 'total');
    assert.ok(!Number.isNaN(t.cashBal), 'cashBal went NaN on a partial entry');
  });
});

/* ── commitmentPosition ─────────────────────────────────────────────────
   Partner ledger: credit = the partner billed us, debit = we paid them.
   Reversing this reads a paid commitment as unpaid. */
describe('commitmentPosition', () => {
  const build = (agreedAmount, entries) => {
    const S = freshStore();
    const { project, partner } = seed(S);
    const { commitment } = commit(S, {
      projectId: project.id, partnerId: partner.id, agreedAmount, entries
    });
    return S.commitmentPosition(commitment);
  };

  test('credits are what the partner billed, debits what we paid', () => {
    const pos = build(30000, [
      [0, 14500, 0,    0],   // billed us 14500 on invoice
      [0,     0, 0, 2500],   // billed us 2500 in cash
      [12000, 0, 0,    0],   // we paid 12000 on invoice
      [0,     0, 1000, 0]    // we paid 1000 in cash
    ]);
    closeTo(pos.billed,      17000, 'billed');
    closeTo(pos.paid,        13000, 'paid');
    closeTo(pos.outstanding,  4000, 'outstanding');
    closeTo(pos.remaining,   13000, 'remaining');
    assert.equal(pos.overrun, false);
  });

  test('remaining goes negative and overrun trips once billed passes agreed', () => {
    const pos = build(20000, [[0, 24500, 0, 0]]);
    closeTo(pos.remaining, -4500, 'remaining');
    assert.equal(pos.overrun, true);
  });

  test('billed exactly to the agreed amount is not an overrun', () => {
    const pos = build(20000, [[0, 20000, 0, 0]]);
    closeTo(pos.remaining, 0, 'remaining');
    assert.equal(pos.overrun, false, 'a commitment billed in full read as overrun');
  });

  test('a commitment with no entries is fully remaining', () => {
    const pos = build(15000, []);
    closeTo(pos.billed,     0, 'billed');
    closeTo(pos.remaining, 15000, 'remaining');
    assert.equal(pos.overrun, false);
  });
});

/* ── projectPosition ────────────────────────────────────────────────────
   Client ledger: debit = we invoiced the client, credit = they paid us —
   the opposite hand to the partner ledger above. */
describe('projectPosition', () => {
  test('revenue is both agreed columns; invoiced and received are opposite hands', () => {
    const S = freshStore();
    const { project } = seed(S, { agreedInvoice: 85000, agreedCash: 12000 });
    billClient(S, project.id, [
      [28000,     0, 4000,    0],   // invoiced 28000 + 4000 cash
      [    0, 25000,    0, 4000]    // client paid 25000 + 4000 cash
    ]);
    const pos = S.projectPosition(project);
    closeTo(pos.revenue,    97000, 'revenue');
    closeTo(pos.invoiced,   32000, 'invoiced');
    closeTo(pos.received,   29000, 'received');
    closeTo(pos.receivable,  3000, 'receivable');
  });

  test('margin is revenue less what is committed, not less what is billed', () => {
    const S = freshStore();
    const { project, partner } = seed(S, { agreedInvoice: 100000 });
    // Agreed 40000, but the partner has only billed 10000 so far. The margin
    // is the projection — it must not improve just because invoices are late.
    commit(S, {
      projectId: project.id, partnerId: partner.id,
      agreedAmount: 40000, entries: [[0, 10000, 0, 0]]
    });
    const pos = S.projectPosition(project);
    closeTo(pos.committed,   40000, 'committed');
    closeTo(pos.billedCost,  10000, 'billedCost');
    closeTo(pos.margin,      60000, 'margin');
    closeTo(pos.marginPct,      60, 'marginPct');
  });

  test('payable is billed cost not yet paid, across every commitment', () => {
    const S = freshStore();
    const { project, partner } = seed(S);
    const other = S.createPartner({ name: 'Voltis Electrical' });
    commit(S, { projectId: project.id, partnerId: partner.id, agreedAmount: 20000,
                entries: [[0, 12000, 0, 0], [5000, 0, 0, 0]] });
    commit(S, { projectId: project.id, partnerId: other.id,   agreedAmount: 30000,
                entries: [[0, 8000, 0, 0]] });
    const pos = S.projectPosition(project);
    closeTo(pos.committed,  50000, 'committed');
    closeTo(pos.billedCost, 20000, 'billedCost');
    closeTo(pos.paidCost,    5000, 'paidCost');
    closeTo(pos.payable,    15000, 'payable');
    assert.equal(pos.count, 2);
  });

  test('use is capped at 100% when commitments exceed revenue', () => {
    const S = freshStore();
    const { project, partner } = seed(S, { agreedInvoice: 100000 });
    commit(S, { projectId: project.id, partnerId: partner.id, agreedAmount: 150000 });
    const pos = S.projectPosition(project);
    closeTo(pos.use,      100, 'use');
    closeTo(pos.margin, -50000, 'margin');
  });

  test('a project with no revenue reports 0%, not Infinity', () => {
    const S = freshStore();
    const { project, partner } = seed(S, { agreedInvoice: 0, agreedCash: 0 });
    commit(S, { projectId: project.id, partnerId: partner.id, agreedAmount: 5000 });
    const pos = S.projectPosition(project);
    closeTo(pos.margin, -5000, 'margin');
    assert.equal(pos.marginPct, 0, 'marginPct divided by zero revenue');
    assert.equal(pos.use, 0, 'use divided by zero revenue');
  });
});

/* ── band ───────────────────────────────────────────────────────────────
   One rule behind every colour and label in the UI, so its edges are worth
   pinning exactly. */
describe('band', () => {
  test('the boundaries fall where the labels say', () => {
    const S = freshStore();
    assert.equal(S.band(-0.01), 'neg');
    assert.equal(S.band(0),     'warn', 'break-even is tight, not an overrun');
    assert.equal(S.band(14.99), 'warn');
    assert.equal(S.band(15),    'pos',  '15% is the healthy threshold, inclusive');
    assert.equal(S.band(80),    'pos');
  });

  test('every band has a label', () => {
    const S = freshStore();
    assert.equal(S.bandLabel('neg'),  'Overrun');
    assert.equal(S.bandLabel('warn'), 'Tight');
    assert.equal(S.bandLabel('pos'),  'Healthy');
  });
});

/* ── portfolio ──────────────────────────────────────────────────────────
   The workspace roll-up. */
describe('portfolio', () => {
  test('weights by size — it is not the average of the project percentages', () => {
    const S = freshStore();
    const client  = S.createClient({ name: 'Aegean Hotels' });
    const partner = S.createPartner({ name: 'Hydroplan' });

    // 50% margin on a small project, 0% on a large one. Averaging the two
    // percentages gives 25%; the money says 12.5%.
    const small = S.createProject({ title: 'Small', employerId: client.id, agreedInvoice: 100000 });
    const large = S.createProject({ title: 'Large', employerId: client.id, agreedInvoice: 300000 });
    commit(S, { projectId: small.id, partnerId: partner.id, agreedAmount:  50000 });
    commit(S, { projectId: large.id, partnerId: partner.id, agreedAmount: 300000 });

    const p = S.portfolio();
    closeTo(p.revenue,   400000, 'revenue');
    closeTo(p.committed, 350000, 'committed');
    closeTo(p.margin,     50000, 'margin');
    closeTo(p.marginPct,   12.5, 'marginPct');
    assert.equal(p.positions.length, 2);
  });

  test('receivable and payable roll up across projects', () => {
    const S = freshStore();
    const { project, partner } = seed(S);
    const second = S.createProject({
      title: 'Second', employerId: S.clients()[0].id, agreedInvoice: 50000
    });
    billClient(S, project.id, [[10000, 0, 0, 0], [0, 4000, 0, 0]]);
    billClient(S, second.id,  [[ 7000, 0, 0, 0]]);
    commit(S, { projectId: project.id, partnerId: partner.id, agreedAmount: 9000,
                entries: [[0, 6000, 0, 0], [1000, 0, 0, 0]] });

    const p = S.portfolio();
    closeTo(p.received,    4000, 'received');
    closeTo(p.receivable, 13000, 'receivable');
    closeTo(p.payable,     5000, 'payable');
  });

  test('an empty workspace rolls up to zero, not NaN', () => {
    const S = freshStore();
    const p = S.portfolio();
    closeTo(p.revenue, 0, 'revenue');
    assert.equal(p.marginPct, 0);
    assert.equal(p.positions.length, 0);
  });
});

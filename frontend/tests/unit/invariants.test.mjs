/* ══════════════════════════════════════════════════════════════════════════
   invariants.test.mjs — the rules store.js enforces before the round trip
   ══════════════════════════════════════════════════════════════════════════

   The database is the real enforcement: these same rules live in the unique
   indexes and foreign keys of 001_init.sql, and the backend checks them
   again with the same sentences (backend/src/dioptra/errors.py). store.js
   states them so the rules have one readable home next to the calculations.

   Two things follow. The messages are part of the contract and are asserted
   verbatim — a user cannot act on lowercased SQLite text. And where a rule
   here drifts from the schema, this file is where it shows.
   ══════════════════════════════════════════════════════════════════════════ */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { freshStore, closeTo, seed, commit } from './harness.mjs';

/* ── unique names within a workspace ────────────────────────────────────
   ux_client_name / ux_partner_name are on (mode, lower(name)), so the
   comparison is case-insensitive. store.js trims as well. */
describe('duplicate names', () => {
  test('a client name collides regardless of case or surrounding space', () => {
    const S = freshStore();
    S.createClient({ name: 'Aegean Hotels S.A.' });
    for (const name of ['Aegean Hotels S.A.', 'aegean hotels s.a.', '  Aegean Hotels S.A.  ']) {
      assert.throws(() => S.createClient({ name }),
        { message: 'A client with this name already exists.' }, `accepted "${name}"`);
    }
    assert.equal(S.counts().clients, 1);
  });

  test('a partner name collides the same way', () => {
    const S = freshStore();
    S.createPartner({ name: 'Betonex Concrete Supplies' });
    assert.throws(() => S.createPartner({ name: 'BETONEX CONCRETE SUPPLIES' }),
      { message: 'A partner with this name already exists.' });
  });

  test('a record may keep its own name on update', () => {
    const S = freshStore();
    const client = S.createClient({ name: 'Ktima Nemea', afm: '094 556 771' });
    S.updateClient(client.id, { name: 'Ktima Nemea', afm: '094 556 772' });
    assert.equal(S.client(client.id).afm, '094 556 772');
  });

  test('but may not take one already in use', () => {
    const S = freshStore();
    S.createClient({ name: 'Aegean Hotels' });
    const other = S.createClient({ name: 'Ktima Nemea' });
    assert.throws(() => S.updateClient(other.id, { name: 'aegean hotels' }),
      { message: 'A client with this name already exists.' });
  });

  test('a name is required', () => {
    const S = freshStore();
    assert.throws(() => S.createClient({ name: '   ' }),  { message: 'A client needs a name.' });
    assert.throws(() => S.createPartner({ name: '' }),    { message: 'A partner needs a name.' });
  });
});

/* ── deletes that are refused ───────────────────────────────────────────
   ON DELETE RESTRICT in the schema. Refused here first so the user is told
   what is in the way and how many. */
describe('referential refusals', () => {
  test('a client with projects cannot be deleted, and is counted in the message', () => {
    const S = freshStore();
    const { client, project } = seed(S);
    assert.throws(() => S.deleteClient(client.id),
      { message: 'This client still has 1 project. Remove or reassign them first.' });

    S.createProject({ title: 'Second', employerId: client.id, agreedInvoice: 1 });
    assert.throws(() => S.deleteClient(client.id),
      { message: 'This client still has 2 projects. Remove or reassign them first.' });

    S.deleteProject(project.id);
    S.deleteProject(S.projects()[0].id);
    S.deleteClient(client.id);
    assert.equal(S.counts().clients, 0);
  });

  test('a partner engaged on a commitment cannot be deleted', () => {
    const S = freshStore();
    const { project, partner } = seed(S);
    const { commitment } = commit(S, { projectId: project.id, partnerId: partner.id });
    assert.throws(() => S.deletePartner(partner.id),
      { message: 'This partner is engaged on 1 commitment. Remove those first.' });

    S.deleteCommitment(commitment.id);
    S.deletePartner(partner.id);
    assert.equal(S.counts().partners, 0);
  });
});

/* ── one ledger per thing ───────────────────────────────────────────────
   ux_client_ledger on project_id, ux_partner_ledger on commitment_id. Both
   are partial indexes keyed on kind. */
describe('ledger ownership', () => {
  test('a commitment is born with exactly one partner ledger', () => {
    const S = freshStore();
    const { project, partner } = seed(S);
    const { commitment } = commit(S, { projectId: project.id, partnerId: partner.id });
    const owned = S.partnerLedgers().filter(l => l.commitmentId === commitment.id);
    assert.equal(owned.length, 1);
    assert.equal(S.partnerLedgerOf(commitment.id).id, owned[0].id);
  });

  test('a second commitment for the same partner and project is a separate record', () => {
    const S = freshStore();
    const { project, partner } = seed(S);
    const a = commit(S, { projectId: project.id, partnerId: partner.id, agreedAmount: 26000 });
    const b = commit(S, { projectId: project.id, partnerId: partner.id, agreedAmount: 11500 });

    assert.notEqual(a.commitment.id, b.commitment.id, 'the second commitment was merged into the first');
    assert.notEqual(a.ledger.id, b.ledger.id, 'the two commitments share a ledger');
    assert.equal(S.counts().commitments, 2);
    assert.equal(S.counts().partnerLedgers, 2);
    closeTo(S.projectPosition(project).committed, 37500, 'committed');
  });

  test('deleting a commitment takes its ledger with it', () => {
    const S = freshStore();
    const { project, partner } = seed(S);
    const { commitment } = commit(S, {
      projectId: project.id, partnerId: partner.id, entries: [[0, 5000, 0, 0]]
    });
    S.deleteCommitment(commitment.id);
    assert.equal(S.counts().partnerLedgers, 0, 'the partner ledger outlived its commitment');
    assert.equal(S.partnerLedgerOf(commitment.id), null);
  });

  test('ensureClientLedger is idempotent', () => {
    const S = freshStore();
    const { project } = seed(S);
    const first  = S.ensureClientLedger(project.id);
    const second = S.ensureClientLedger(project.id);
    assert.equal(first.id, second.id);
    assert.equal(S.counts().clientLedgers, 1);
  });

  test('deleting a project cascades to commitments, their ledgers and its own', () => {
    const S = freshStore();
    const { project, partner } = seed(S);
    commit(S, { projectId: project.id, partnerId: partner.id, entries: [[0, 5000, 0, 0]] });
    commit(S, { projectId: project.id, partnerId: partner.id });
    S.ensureClientLedger(project.id);

    S.deleteProject(project.id);
    assert.deepEqual(S.counts(), {
      clients: 1, projects: 0, partners: 1,
      commitments: 0, clientLedgers: 0, partnerLedgers: 0
    });
  });
});

/* ── validation on the way in ───────────────────────────────────────────*/
describe('project validation', () => {
  test('a title and an existing client are both required', () => {
    const S = freshStore();
    const client = S.createClient({ name: 'Aegean Hotels' });
    assert.throws(() => S.createProject({ title: ' ', employerId: client.id }),
      { message: 'A project needs a title.' });
    assert.throws(() => S.createProject({ title: 'Wing', employerId: 'cli_999' }),
      { message: 'Pick a client, or create one.' });
  });

  test('the period cannot end before it starts', () => {
    const S = freshStore();
    const client = S.createClient({ name: 'Aegean Hotels' });
    assert.throws(() => S.createProject({
      title: 'Wing', employerId: client.id, periodStart: '2026-08', periodEnd: '2026-02'
    }), { message: 'The last month falls before the first month.' });

    // Equal months are a one-month project, not an error.
    const ok = S.createProject({
      title: 'Survey', employerId: client.id, periodStart: '2026-03', periodEnd: '2026-03'
    });
    assert.equal(S.monthSpan(ok.periodStart, ok.periodEnd), 1);
  });

  test('a commitment needs a live project and a real partner', () => {
    const S = freshStore();
    const { project, partner } = seed(S);
    assert.throws(() => S.createCommitment({ projectId: 'prj_999', partnerId: partner.id }),
      { message: 'That project no longer exists.' });
    assert.throws(() => S.createCommitment({ projectId: project.id, partnerId: 'par_999' }),
      { message: 'Pick a partner.' });
  });

  test('an entry needs a date and a ledger that exists', () => {
    const S = freshStore();
    const { project } = seed(S);
    const ledger = S.ensureClientLedger(project.id);
    assert.throws(() => S.addEntry('client', ledger.id, { date: '' }),
      { message: 'An entry needs a date.' });
    assert.throws(() => S.addEntry('client', 'cled_999', { date: '2026-03-01' }),
      { message: 'That ledger no longer exists.' });
  });
});

/* ── numbers arriving as strings ────────────────────────────────────────
   FormData yields strings for every field. store.js coerces at the boundary;
   if it stopped, the arithmetic downstream would concatenate instead of add
   and the failure would look like a very large project. */
describe('numeric coercion at the boundary', () => {
  test('project amounts are coerced on create and update', () => {
    const S = freshStore();
    const client = S.createClient({ name: 'Aegean Hotels' });
    const project = S.createProject({
      title: 'Wing', employerId: client.id, agreedInvoice: '85000', agreedCash: '12000'
    });
    assert.equal(typeof project.agreedInvoice, 'number');
    closeTo(S.projectPosition(project).revenue, 97000, 'revenue');

    S.updateProject(project.id, { title: 'Wing', employerId: client.id, agreedInvoice: '90000' });
    closeTo(S.projectPosition(S.project(project.id)).revenue, 90000, 'revenue after update');
  });

  test('commitment and entry amounts are coerced', () => {
    const S = freshStore();
    const { project, partner } = seed(S);
    const commitment = S.createCommitment({
      projectId: project.id, partnerId: partner.id, agreedAmount: '26000'
    });
    const ledger = S.partnerLedgerOf(commitment.id);
    S.addEntry('partner', ledger.id, { date: '2026-03-20', invoiceCredit: '14500' });

    const pos = S.commitmentPosition(commitment);
    closeTo(pos.agreed,    26000, 'agreed');
    closeTo(pos.billed,    14500, 'billed');
    closeTo(pos.remaining, 11500, 'remaining');
  });
});

/* ── entries ────────────────────────────────────────────────────────────*/
describe('entries', () => {
  test('an edited entry changes the balance it feeds', () => {
    const S = freshStore();
    const { project, partner } = seed(S);
    const { commitment, ledger } = commit(S, {
      projectId: project.id, partnerId: partner.id, agreedAmount: 20000,
      entries: [[0, 12000, 0, 0]]
    });
    const entry = ledger.entries[0];
    S.updateEntry('partner', ledger.id, entry.id, { date: entry.date, invoiceCredit: 15000 });
    closeTo(S.commitmentPosition(commitment).billed, 15000, 'billed after edit');

    S.removeEntry('partner', ledger.id, entry.id);
    closeTo(S.commitmentPosition(commitment).billed, 0, 'billed after removal');
  });

  test('removing an entry that is already gone is not an error', () => {
    const S = freshStore();
    const { project } = seed(S);
    const ledger = S.ensureClientLedger(project.id);
    S.removeEntry('client', ledger.id, 'ent_999');
    S.removeEntry('client', 'cled_999', 'ent_999');
    assert.equal(ledger.entries.length, 0);
  });
});

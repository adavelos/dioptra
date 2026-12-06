/* ══════════════════════════════════════════════════════════════════════════
   workspace.test.mjs — modes, the snapshot contract, periods, sample data
   ══════════════════════════════════════════════════════════════════════════

   `erga` and `ypiresies` are separate books that happen to share one database.
   The snapshot is the shape they cross the wire in, the same shape
   `read_snapshot` in backend/src/dioptra/service.py answers with, which is
   why its field list is asserted here rather than left to be found at runtime.
   ══════════════════════════════════════════════════════════════════════════ */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { freshStore, closeTo, seed, commit } from './harness.mjs';

/* ── the two workspaces ─────────────────────────────────────────────────*/
describe('modes', () => {
  test('records do not leak between them', () => {
    const S = freshStore();
    seed(S);
    assert.equal(S.counts().projects, 1);

    S.setMode('ypiresies');
    assert.equal(S.counts().projects, 0, 'an erga project appeared in ypiresies');
    assert.equal(S.portfolio().revenue, 0);

    S.setMode('erga');
    assert.equal(S.counts().projects, 1, 'switching back lost the erga project');
  });

  test('an unknown mode is ignored rather than blanking the workspace', () => {
    const S = freshStore();
    seed(S);
    S.setMode('bogus');
    assert.equal(S.mode, 'erga');
    assert.equal(S.counts().projects, 1);
  });

  test('terminology follows the mode, including inside error messages', () => {
    const S = freshStore();
    assert.equal(S.terms().j, 'project');
    assert.throws(() => S.createProject({ title: '' }), { message: 'A project needs a title.' });

    S.setMode('ypiresies');
    assert.equal(S.terms().j, 'service');
    assert.equal(S.terms().pfx, 'SRV');
    assert.throws(() => S.createProject({ title: '' }), { message: 'A service needs a title.' });
  });

  test('reset clears only the active workspace', () => {
    const S = freshStore();
    seed(S);
    S.setMode('ypiresies');
    seed(S);
    S.reset();
    assert.equal(S.counts().projects, 0);

    S.setMode('erga');
    assert.equal(S.counts().projects, 1, 'reset cleared the other workspace too');
  });
});

/* ── the snapshot contract ──────────────────────────────────────────────
   The API speaks camelCase, so these names are the wire format on both
   sides. A field renamed in service.py and not here arrives as undefined
   and reads as an empty workspace — no error, just missing books. */
describe('snapshot', () => {
  const FIELDS = ['mode', 'clients', 'projects', 'partners',
                  'commitments', 'clientLedgers', 'partnerLedgers', 'seq'];

  test('serialize emits exactly the fields Snapshot declares', () => {
    const S = freshStore();
    seed(S);
    assert.deepEqual(Object.keys(S.serialize()).sort(), [...FIELDS].sort());
  });

  test('a snapshot from the backend loads and is readable through the API', () => {
    const S = freshStore();
    S.load({
      mode: 'erga',
      clients:  [{ id: 'cli_1', name: 'Aegean Hotels S.A.' }],
      partners: [{ id: 'par_1', name: 'Hydroplan Mechanical' }],
      projects: [{ id: 'prj_1', code: 'PRJ-003', employerId: 'cli_1',
                   title: 'Hotel Wing', agreedInvoice: 210000, agreedCash: 0 }],
      commitments: [{ id: 'cmt_1', code: 'CMT-001', projectId: 'prj_1',
                      employerId: 'cli_1', partnerId: 'par_1', agreedAmount: 74000 }],
      clientLedgers:  [{ id: 'cled_1', code: 'CL-003', projectId: 'prj_1', employerId: 'cli_1',
                         entries: [{ id: 'ent_1', date: '2026-02-01', invoiceDebit: 45000 }] }],
      partnerLedgers: [{ id: 'pled_1', code: 'PL-001', commitmentId: 'cmt_1',
                         entries: [{ id: 'ent_2', date: '2026-04-10', invoiceCredit: 44000 }] }],
      seq: 9
    });

    const pos = S.projectPosition(S.project('prj_1'));
    closeTo(pos.revenue,   210000, 'revenue');
    closeTo(pos.invoiced,   45000, 'invoiced');
    closeTo(pos.committed,  74000, 'committed');
    closeTo(pos.billedCost, 44000, 'billedCost');
    closeTo(pos.margin,    136000, 'margin');

    // A partner ledger has to resolve back to its partner, project and client
    // for the UI to be able to title it.
    const ctx = S.ledgerContext(S.partnerLedger('pled_1'));
    assert.equal(ctx.partner.name, 'Hydroplan Mechanical');
    assert.equal(ctx.project.title, 'Hotel Wing');
    assert.equal(ctx.client.name,  'Aegean Hotels S.A.');
  });

  test('a snapshot loads into the workspace it names, not the active one', () => {
    const S = freshStore();
    S.load({ mode: 'ypiresies', clients: [{ id: 'cli_1', name: 'Hellenic Retail Group' }] });
    assert.equal(S.mode, 'ypiresies');
    assert.equal(S.counts().clients, 1);

    S.setMode('erga');
    assert.equal(S.counts().clients, 0, 'a ypiresies snapshot landed in erga');
  });

  test('serialize round-trips through load', () => {
    const S = freshStore();
    const { project, partner } = seed(S, { agreedInvoice: 64000, agreedCash: 6000 });
    commit(S, { projectId: project.id, partnerId: partner.id,
                agreedAmount: 41000, entries: [[0, 16000, 0, 0], [16000, 0, 0, 0]] });
    const before = S.projectPosition(project);

    const T = freshStore();
    T.load(JSON.parse(JSON.stringify(S.serialize())));
    const after = T.projectPosition(T.project(project.id));

    assert.deepEqual(
      { ...after, ledger: undefined },
      { ...before, ledger: undefined },
      'the position changed across a serialize/load round trip'
    );
  });
});

/* ── periods ────────────────────────────────────────────────────────────
   Month granularity, and the span is inclusive of both ends: Jan–Aug is
   eight months of work, not seven. */
describe('period helpers', () => {
  test('monthSpan counts both ends', () => {
    const S = freshStore();
    assert.equal(S.monthSpan('2026-01', '2026-08'), 8);
    assert.equal(S.monthSpan('2026-03', '2026-03'), 1);
    assert.equal(S.monthSpan('2026-06', '2027-05'), 12);
    assert.equal(S.monthSpan('2026-01', '2028-01'), 25);
  });

  test('an incomplete period spans nothing', () => {
    const S = freshStore();
    assert.equal(S.monthSpan('2026-01', null), 0);
    assert.equal(S.monthSpan(null, '2026-08'), 0);
    assert.equal(S.monthSpan(undefined, undefined), 0);
  });

  test('labels and text degrade to an em dash rather than a broken string', () => {
    const S = freshStore();
    assert.equal(S.monthLabel('2026-01'), 'Jan 2026');
    assert.equal(S.monthLabel('2026-13'), '');
    assert.equal(S.monthLabel(''), '');
    assert.equal(S.periodText({ periodStart: '2026-01', periodEnd: '2026-08' }), 'Jan 2026 – Aug 2026');
    assert.equal(S.periodText({ periodStart: '2026-03', periodEnd: '2026-03' }), 'Mar 2026');
    assert.equal(S.periodText({ periodStart: '2026-01' }), '—');
    assert.equal(S.periodText(null), '—');
  });

  test('duration is singular at one month', () => {
    const S = freshStore();
    assert.equal(S.durationText({ periodStart: '2026-03', periodEnd: '2026-03' }), '1 month');
    assert.equal(S.durationText({ periodStart: '2026-01', periodEnd: '2026-08' }), '8 months');
    assert.equal(S.durationText({}), '—');
  });
});

/* ── lookup pools ───────────────────────────────────────────────────────*/
describe('lookup pools', () => {
  test('seeded values and typed ones merge, deduplicated and sorted', () => {
    const S = freshStore();
    const client = S.createClient({ name: 'Ktima Nemea', doy: 'Corinth' });
    S.createPartner({ name: 'Geoscan', doy: 'Kalamata' });
    S.createProject({ title: 'Storage Hall', employerId: client.id, location: 'Sparta' });
    S.createProject({ title: 'Second Hall', employerId: client.id, location: 'Sparta' });

    const locations = S.locationPool();
    assert.equal(locations.filter(l => l === 'Sparta').length, 1, 'a location was listed twice');
    assert.ok(locations.includes('Nafplio'), 'the seeded locations were dropped');
    assert.deepEqual(locations, [...locations].sort((a, b) => a.localeCompare(b)));

    const offices = S.taxOfficePool();
    assert.ok(offices.includes('Kalamata'), 'a partner tax office was dropped');
    assert.equal(offices.filter(o => o === 'Corinth').length, 1);
  });
});

/* ── sample data ────────────────────────────────────────────────────────
   The ⛁ fixture is what DEV work is done against, so a mistake in it is
   read as a mistake in the app. It goes through the same import path as an
   exported file, which means it has to satisfy the same invariants. */
describe('sample workspace', () => {
  const loaded = mode => {
    const S = freshStore();
    S.load(S.sample(mode));
    return S;
  };

  test('erga is internally consistent', () => {
    const S = loaded('erga');
    assert.equal(S.mode, 'erga');

    for (const c of S.commitments()) {
      const owned = S.partnerLedgers().filter(l => l.commitmentId === c.id);
      assert.equal(owned.length, 1, `commitment ${c.code} has ${owned.length} partner ledgers`);
      const project = S.project(c.projectId);
      assert.ok(project, `commitment ${c.code} points at a missing project`);
      assert.equal(c.employerId, project.employerId,
        `commitment ${c.code} names a different client to its project`);
      assert.ok(S.partner(c.partnerId), `commitment ${c.code} points at a missing partner`);
    }

    for (const l of S.clientLedgers()) {
      assert.ok(S.project(l.projectId), `client ledger ${l.code} points at a missing project`);
      const owned = S.clientLedgers().filter(x => x.projectId === l.projectId);
      assert.equal(owned.length, 1, `project ${l.projectId} has ${owned.length} client ledgers`);
    }

    for (const p of S.projects()) {
      assert.ok(S.client(p.employerId), `${p.code} points at a missing client`);
    }
  });

  test('ypiresies is internally consistent', () => {
    const S = loaded('ypiresies');
    assert.equal(S.mode, 'ypiresies');
    assert.equal(S.terms().j, 'service');
    for (const c of S.commitments()) {
      assert.equal(S.partnerLedgers().filter(l => l.commitmentId === c.id).length, 1);
      assert.ok(S.project(c.projectId));
      assert.ok(S.partner(c.partnerId));
    }
  });

  /* Hand-computed from the entries in sampleErga. If one of these moves, a
     sample entry moved with it — which is fine, but it should be deliberate. */
  test('PRJ-001 rolls up to the figures its entries describe', () => {
    const S = loaded('erga');
    const project = S.projects().find(p => p.code === 'PRJ-001');
    const pos = S.projectPosition(project);

    closeTo(pos.revenue,    97000, 'revenue');    // 85000 invoice + 12000 cash
    closeTo(pos.invoiced,   63000, 'invoiced');   // 28000 + 31000 + 4000 cash
    closeTo(pos.received,   52000, 'received');   // 25000 + 20000 + 7000 cash
    closeTo(pos.receivable, 11000, 'receivable');
    closeTo(pos.committed,  59500, 'committed');  // 26000 + 11500 + 22000
    closeTo(pos.billedCost, 60300, 'billedCost');
    closeTo(pos.paidCost,   23500, 'paidCost');
    closeTo(pos.payable,    36800, 'payable');
    closeTo(pos.margin,     37500, 'margin');
    assert.equal(pos.count, 3);
    assert.equal(S.band(pos.marginPct), 'pos');
  });

  test('the sample carries a commitment billed exactly to its agreed amount', () => {
    const S = loaded('erga');
    const project = S.projects().find(p => p.code === 'PRJ-001');
    const positions = S.commitmentsOf(project.id).map(S.commitmentPosition);

    const exact = positions.find(p => p.agreed === 11500);
    closeTo(exact.billed, 11500, 'billed');
    assert.equal(exact.overrun, false, 'billed in full read as an overrun');

    const over = positions.find(p => p.agreed === 22000);
    closeTo(over.billed, 24500, 'billed');
    assert.equal(over.overrun, true);
  });
});

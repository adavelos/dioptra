/* ══════════════════════════════════════════════════════════════════════════
   baseline.test.mjs — the shared baseline stays honest, cheaply
   ══════════════════════════════════════════════════════════════════════════

   The checked-in workspace JSON under tests/baseline/ is the single data
   baseline both suites consume. It cannot silently drift:

     · the files must be a fresh generation from the current model — a
       hand-edit or a stale check-in fails here;
     · they must load as snapshots and satisfy the invariants the schema
       enforces for real imported data;
     · their derived figures must match the pinned numbers in expected.mjs —
       a sample entry moving is caught and has to be deliberate.

   These run under `npm test` and need no browser. The UI suite renders the
   same files; a figure moved here is a figure moved there.
   ══════════════════════════════════════════════════════════════════════════ */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { freshStore, closeTo } from './harness.mjs';
import { generate } from '../baseline/gen.mjs';
import { erga, ypiresies } from '../baseline/expected.mjs';

const fixture = mode => JSON.parse(
  readFileSync(new URL(`../baseline/${mode}.workspace.json`, import.meta.url), 'utf8'));

const loaded = mode => {
  const S = freshStore();
  S.load(fixture(mode));
  return S;
};

const FIELDS = ['mode', 'clients', 'projects', 'partners',
                'commitments', 'clientLedgers', 'partnerLedgers', 'seq'];

/* ── the fixture files ────────────────────────────────────────────────────*/
describe('baseline integrity', () => {
  test('the checked-in fixtures are a fresh generation from the current model', () => {
    for (const mode of ['erga', 'ypiresies']) {
      assert.deepEqual(fixture(mode), generate(mode),
        `${mode}.workspace.json drifted from a fresh generation — run node tests/baseline/gen.mjs`);
    }
  });

  test('every fixture is a snapshot in the wire shape', () => {
    for (const mode of ['erga', 'ypiresies']) {
      assert.deepEqual(Object.keys(fixture(mode)).sort(), [...FIELDS].sort(), mode);
      assert.equal(fixture(mode).mode, mode, `${mode} fixture names a different workspace`);
    }
  });

  test('internal references resolve and ledgers stay one-to-one', () => {
    for (const mode of ['erga', 'ypiresies']) {
      const S = loaded(mode);
      for (const c of S.commitments()) {
        const p = S.project(c.projectId);
        assert.ok(p, `${c.code} points at a missing project`);
        assert.ok(S.partner(c.partnerId), `${c.code} points at a missing partner`);
        assert.equal(c.employerId, p.employerId,
          `${c.code} names a different client to its project`);
        assert.equal(S.partnerLedgers().filter(l => l.commitmentId === c.id).length, 1,
          `${c.code} must own exactly one partner ledger`);
      }
      for (const l of S.clientLedgers()) {
        assert.ok(S.project(l.projectId), `client ledger ${l.code} points at a missing project`);
        assert.equal(S.clientLedgers().filter(x => x.projectId === l.projectId).length, 1,
          `project ${l.projectId} has more than one client ledger`);
      }
    }
  });

  test('a loaded fixture round-trips through serialize', () => {
    const S = loaded('erga');
    const T = freshStore();
    T.load(S.serialize());
    assert.deepEqual(T.counts(), S.counts(), 'the round trip lost records');
  });
});

/* ── erga figures ─────────────────────────────────────────────────────────
   Hand-computed in expected.mjs. What the UI renders, the store must first
   derive — these are the same numbers, asserted where they are cheapest. */
describe('erga figures', () => {
  const S = loaded('erga');
  const pos = code => S.projectPosition(S.projects().find(p => p.code === code));

  test('counts match the pinned totals', () => {
    assert.deepEqual(S.counts(), erga.counts);
  });

  for (const [code, x] of Object.entries(erga.projects)) {
    test(`${code} matches the pinned figures`, () => {
      const p = pos(code);
      closeTo(p.revenue,    x.revenue,    `${code} revenue`);
      closeTo(p.committed,  x.committed,  `${code} committed`);
      closeTo(p.margin,     x.margin,     `${code} margin`);
      closeTo(p.receivable, x.receivable, `${code} receivable`);
      closeTo(p.payable,    x.payable,    `${code} payable`);
      assert.equal(S.band(p.marginPct), x.band, `${code} health band`);
    });
  }

  test('portfolio rolls up to the pinned totals', () => {
    const p = S.portfolio();
    closeTo(p.revenue,    erga.portfolio.revenue,    'revenue');
    closeTo(p.committed,  erga.portfolio.committed,  'committed');
    closeTo(p.margin,     erga.portfolio.margin,     'margin');
    closeTo(p.received,   erga.portfolio.received,   'received');
    closeTo(p.receivable, erga.portfolio.receivable, 'receivable');
    closeTo(p.payable,    erga.portfolio.payable,    'payable');
  });
});

/* ── ypiresies figures ────────────────────────────────────────────────────*/
describe('ypiresies figures', () => {
  const S = loaded('ypiresies');

  test('counts match the pinned totals', () => {
    assert.deepEqual(S.counts(), ypiresies.counts);
  });

  for (const [code, x] of Object.entries(ypiresies.projects)) {
    test(`${code} matches the pinned figures`, () => {
      const p = S.projectPosition(S.projects().find(p => p.code === code));
      closeTo(p.revenue,   x.revenue,   `${code} revenue`);
      closeTo(p.committed, x.committed, `${code} committed`);
      closeTo(p.margin,    x.margin,    `${code} margin`);
    });
  }
});

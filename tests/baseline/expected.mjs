/* ══════════════════════════════════════════════════════════════════════════
   expected.mjs — the one source of truth for every figure both suites assert
   ══════════════════════════════════════════════════════════════════════════

   The unit suite (baseline.test.mjs) asserts these against the store's
   derived figures; the UI suite derives its expected rendered strings from
   the same numbers via the eur()/eur2() helpers in tests/ui/fixtures.mjs.
   A figure that matters moves here — nowhere else.

   Hand-computed from the entries in the generated fixtures. If one of these
   stops matching, a baseline entry moved with it, which is fine as long as it
   was deliberate: update this file and regenerate in the same change.
   ══════════════════════════════════════════════════════════════════════════ */

export const erga = {
  counts: {
    clients: 4, partners: 5, projects: 5,
    commitments: 11, clientLedgers: 4, partnerLedgers: 11
  },

  /* Per-project figures the registers and ledger views display. */
  projects: {
    'PRJ-001': { title: 'Apartment Block Renovation', client: 'Papadopoulos Bros General Partnership',
                 revenue: 97000, committed: 59500, margin: 37500,
                 receivable: 11000, payable: 36800, band: 'pos' },
    'PRJ-002': { title: 'Detached House Construction', client: 'Ioannis Dimitriou',
                 revenue: 163000, committed: 96500, margin: 66500,
                 receivable: -33000, payable: 21000, band: 'pos' },
    'PRJ-003': { title: 'Hotel Wing Refurbishment', client: 'Aegean Hotels S.A.',
                 revenue: 210000, committed: 145000, margin: 65000,
                 receivable: 68000, payable: 38100, band: 'pos' },
    'PRJ-004': { title: 'Underground Parking Structure', client: 'Papadopoulos Bros General Partnership',
                 revenue: 104000, committed: 58000, margin: 46000,
                 receivable: 0, payable: 0, band: 'pos' },
    'PRJ-005': { title: 'Winery Storage Hall', client: 'Ktima Nemea Winery',
                 revenue: 70000, committed: 41000, margin: 29000,
                 receivable: 0, payable: 0, band: 'pos' }
  },

  /* Dashboard roll-up. Net working capital is receivable less payable. */
  portfolio: {
    revenue: 644000, committed: 400000, margin: 244000,
    received: 199000, receivable: 46000, payable: 95900,
    workingCapital: 46000 - 95900
  },

  /* The ledger shown without clicking on each ledger route: the first pick.
     Net position follows the sign convention — partner ledger credits are
     what the partner billed us, so a positive balance of billed-over-paid is
     negative here. */
  firstClientLedger: { title: 'Apartment Block Renovation', receivable: 11000 },
  firstPartnerLedger: { partner: 'Betonex Concrete Supplies', commitment: 'CMT-001', net: -12300 }
};

export const ypiresies = {
  counts: {
    clients: 2, partners: 1, projects: 2,
    commitments: 1, clientLedgers: 2, partnerLedgers: 1
  },

  projects: {
    'SRV-001': { title: 'Building Permit Documentation', revenue: 18000, committed: 3200, margin: 14800 },
    'SRV-002': { title: 'Structural Assessment Study', revenue: 8000, committed: 0, margin: 8000 }
  },

  portfolio: {
    revenue: 26000, committed: 3200, margin: 22800,
    received: 14500, receivable: 2500, payable: 2800
  }
};

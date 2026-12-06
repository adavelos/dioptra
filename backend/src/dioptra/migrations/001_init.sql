-- ══════════════════════════════════════════════════════════════════════════
-- 001_init.sql — initial schema
-- ══════════════════════════════════════════════════════════════════════════
--
-- Mirrors the domain in app/store.js exactly. Two things differ from the
-- prototype's in-memory arrays, both deliberate:
--
--   1. `mode` is a column, not two parallel object trees. One set of tables
--      serves both workspaces; every query filters on it.
--   2. Money is INTEGER cents. Never REAL. Balances are sums of sums, and
--      binary floats drift. The Rust layer converts to/from euros at the
--      boundary so the frontend keeps working in whole euros.
--
-- Ids stay TEXT in the `cli_1` / `prj_7` form the frontend already uses, so
-- nothing in app.js has to change. They are minted from the `counter` table.
-- ══════════════════════════════════════════════════════════════════════════

CREATE TABLE client (
  id          TEXT PRIMARY KEY,
  mode        TEXT NOT NULL CHECK (mode IN ('erga','ypiresies')),
  name        TEXT NOT NULL,
  address     TEXT,
  phone       TEXT,
  email       TEXT,
  afm         TEXT,
  doy         TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
-- store.js rejects duplicate names case-insensitively; enforce it here too.
CREATE UNIQUE INDEX ux_client_name ON client(mode, lower(name));

CREATE TABLE partner (
  id          TEXT PRIMARY KEY,
  mode        TEXT NOT NULL CHECK (mode IN ('erga','ypiresies')),
  name        TEXT NOT NULL,
  category    TEXT,
  address     TEXT,
  phone       TEXT,
  email       TEXT,
  afm         TEXT,
  doy         TEXT,
  identity_no TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX ux_partner_name ON partner(mode, lower(name));

CREATE TABLE project (
  id                   TEXT PRIMARY KEY,
  mode                 TEXT NOT NULL CHECK (mode IN ('erga','ypiresies')),
  code                 TEXT NOT NULL,
  employer_id          TEXT NOT NULL REFERENCES client(id) ON DELETE RESTRICT,
  title                TEXT NOT NULL,
  location             TEXT,
  period_start         TEXT,               -- 'YYYY-MM'
  period_end           TEXT,               -- 'YYYY-MM'
  agreed_invoice_cents INTEGER NOT NULL DEFAULT 0,
  agreed_cash_cents    INTEGER NOT NULL DEFAULT 0,
  notes                TEXT,
  created_at           TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (period_start IS NULL OR period_end IS NULL OR period_end >= period_start)
);
CREATE UNIQUE INDEX ux_project_code ON project(mode, code);
CREATE INDEX ix_project_client ON project(employer_id);

-- A partner engaged on a project at an agreed value. Several may exist for
-- the same partner+project pair — that is the point of the record.
CREATE TABLE commitment (
  id                  TEXT PRIMARY KEY,
  mode                TEXT NOT NULL CHECK (mode IN ('erga','ypiresies')),
  code                TEXT NOT NULL,
  project_id          TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  employer_id         TEXT NOT NULL REFERENCES client(id) ON DELETE RESTRICT,
  partner_id          TEXT NOT NULL REFERENCES partner(id) ON DELETE RESTRICT,
  type                TEXT,               -- Subcontract | Purchase Order | Other
  scope               TEXT,
  start_date          TEXT,               -- 'YYYY-MM-DD'
  agreed_amount_cents INTEGER NOT NULL DEFAULT 0,
  created_at          TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX ux_commitment_code ON commitment(mode, code);
CREATE INDEX ix_commitment_project ON commitment(project_id);
CREATE INDEX ix_commitment_partner ON commitment(partner_id);

-- One table for both ledger kinds. A client ledger hangs off a project;
-- a partner ledger hangs off a commitment. Exactly one of the two is set.
CREATE TABLE ledger (
  id            TEXT PRIMARY KEY,
  mode          TEXT NOT NULL CHECK (mode IN ('erga','ypiresies')),
  kind          TEXT NOT NULL CHECK (kind IN ('client','partner')),
  code          TEXT NOT NULL,
  project_id    TEXT REFERENCES project(id)    ON DELETE CASCADE,
  employer_id   TEXT REFERENCES client(id)     ON DELETE RESTRICT,
  commitment_id TEXT REFERENCES commitment(id) ON DELETE CASCADE,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (
    (kind = 'client'  AND project_id IS NOT NULL AND commitment_id IS NULL) OR
    (kind = 'partner' AND commitment_id IS NOT NULL)
  )
);
-- The two invariants store.js enforces in JS, now guaranteed by the engine:
-- one client ledger per project, one partner ledger per commitment.
CREATE UNIQUE INDEX ux_client_ledger  ON ledger(project_id)    WHERE kind = 'client';
CREATE UNIQUE INDEX ux_partner_ledger ON ledger(commitment_id) WHERE kind = 'partner';
CREATE UNIQUE INDEX ux_ledger_code    ON ledger(mode, kind, code);

CREATE TABLE entry (
  id                   TEXT PRIMARY KEY,
  ledger_id            TEXT NOT NULL REFERENCES ledger(id) ON DELETE CASCADE,
  date                 TEXT NOT NULL,      -- 'YYYY-MM-DD', ISO so it sorts
  reason               TEXT,
  invoice_debit_cents  INTEGER NOT NULL DEFAULT 0,
  invoice_credit_cents INTEGER NOT NULL DEFAULT 0,
  cash_debit_cents     INTEGER NOT NULL DEFAULT 0,
  cash_credit_cents    INTEGER NOT NULL DEFAULT 0,
  created_at           TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ix_entry_ledger ON entry(ledger_id, date);

-- Id and code sequences. Kept in the DB rather than derived from row counts,
-- because `count + 1` starts handing out duplicates the moment you delete.
CREATE TABLE counter (
  name  TEXT PRIMARY KEY,
  value INTEGER NOT NULL DEFAULT 0
);

-- ── derived values ────────────────────────────────────────────────────────
-- store.js `totals()`, expressed once, in SQL. Anything that needs a balance
-- reads this view; nothing recomputes it by hand.
CREATE VIEW ledger_totals AS
SELECT
  l.id AS ledger_id,
  COALESCE(SUM(e.invoice_debit_cents),  0) AS inv_dr,
  COALESCE(SUM(e.invoice_credit_cents), 0) AS inv_cr,
  COALESCE(SUM(e.cash_debit_cents),     0) AS cash_dr,
  COALESCE(SUM(e.cash_credit_cents),    0) AS cash_cr
FROM ledger l
LEFT JOIN entry e ON e.ledger_id = l.id
GROUP BY l.id;

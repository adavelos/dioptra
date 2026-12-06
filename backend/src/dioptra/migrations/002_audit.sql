-- ══════════════════════════════════════════════════════════════════════════
-- 002_audit.sql — who last changed each record
-- ══════════════════════════════════════════════════════════════════════════
--
-- Several people now write to one set of books. Each record says who made it
-- and who touched it last, from the gateway's Remote-User. These are facts
-- about the write, not derived values: no total, balance or margin is stored.
--
-- `created_at` already exists on every table from 001. SQLite cannot add a
-- column with a non-constant default, so `updated_at` is filled by the
-- application on every write, and back-filled here from `created_at`.
-- ══════════════════════════════════════════════════════════════════════════

ALTER TABLE client     ADD COLUMN created_by TEXT;
ALTER TABLE client     ADD COLUMN updated_by TEXT;
ALTER TABLE client     ADD COLUMN updated_at TEXT;

ALTER TABLE partner    ADD COLUMN created_by TEXT;
ALTER TABLE partner    ADD COLUMN updated_by TEXT;
ALTER TABLE partner    ADD COLUMN updated_at TEXT;

ALTER TABLE project    ADD COLUMN created_by TEXT;
ALTER TABLE project    ADD COLUMN updated_by TEXT;
ALTER TABLE project    ADD COLUMN updated_at TEXT;

ALTER TABLE commitment ADD COLUMN created_by TEXT;
ALTER TABLE commitment ADD COLUMN updated_by TEXT;
ALTER TABLE commitment ADD COLUMN updated_at TEXT;

ALTER TABLE ledger     ADD COLUMN created_by TEXT;

ALTER TABLE entry      ADD COLUMN created_by TEXT;
ALTER TABLE entry      ADD COLUMN updated_by TEXT;
ALTER TABLE entry      ADD COLUMN updated_at TEXT;

UPDATE client     SET updated_at = created_at;
UPDATE partner    SET updated_at = created_at;
UPDATE project    SET updated_at = created_at;
UPDATE commitment SET updated_at = created_at;
UPDATE entry      SET updated_at = created_at;

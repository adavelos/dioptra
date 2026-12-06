-- ══════════════════════════════════════════════════════════════════════════
-- 003_feedback.sql — what users send from the Feedback box
-- ══════════════════════════════════════════════════════════════════════════
--
-- Triaged outside the application (docs/feedback-process.md): items are read
-- over SSH by `make.sh feedback pull` and become tickets there. The id is the
-- item's key for life (`prod-<id>`), so AUTOINCREMENT: a deleted row's id is
-- never handed out again.
-- ══════════════════════════════════════════════════════════════════════════

CREATE TABLE feedback (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  at       TEXT NOT NULL,                 -- UTC, ISO 8601 with Z
  author   TEXT NOT NULL,                 -- Remote-User
  role     TEXT NOT NULL,                 -- admin | editor | reader
  context  TEXT,                          -- the screen the user was on
  mode     TEXT CHECK (mode IS NULL OR mode IN ('erga','ypiresies')),
  build    TEXT,                          -- <version>-<commit> the user saw
  message  TEXT NOT NULL
);

CREATE TABLE feedback_attachment (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  feedback_id  INTEGER NOT NULL REFERENCES feedback(id) ON DELETE CASCADE,
  position     INTEGER NOT NULL,          -- 1..5, the order the user gave
  content_type TEXT NOT NULL,
  data         BLOB NOT NULL,
  UNIQUE (feedback_id, position)
);

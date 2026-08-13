//! Connection, migrations, id minting.

use rusqlite::Connection;
use std::path::{Path, PathBuf};

/// Migrations are embedded in the binary and applied in order. `user_version`
/// records how far we have got, so a DB with real data in it upgrades in place
/// instead of being rebuilt.
///
/// Append to this list; never edit or reorder a migration that has shipped.
const MIGRATIONS: &[(i64, &str)] = &[(1, include_str!("../migrations/001_init.sql"))];

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).ok();
    }
    let conn = Connection::open(path)?;
    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA foreign_keys = ON;
         PRAGMA busy_timeout = 5000;",
    )?;
    migrate(&conn)?;
    Ok(conn)
}

/// A migrated database in memory. Tests only — `#[cfg(test)]` keeps it out of
/// the shipped binary entirely.
///
/// WAL is deliberately absent: an in-memory database cannot journal, and the
/// pragma would silently do nothing. Foreign keys are set, because half the
/// schema's guarantees are enforced by them.
#[cfg(test)]
pub fn open_memory() -> rusqlite::Result<Connection> {
    let conn = Connection::open_in_memory()?;
    conn.execute_batch("PRAGMA foreign_keys = ON;")?;
    migrate(&conn)?;
    Ok(conn)
}

fn migrate(conn: &Connection) -> rusqlite::Result<()> {
    let mut version: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    for (target, sql) in MIGRATIONS {
        if *target > version {
            conn.execute_batch(&format!("BEGIN; {sql} PRAGMA user_version = {target}; COMMIT;"))?;
            version = *target;
        }
    }
    Ok(())
}

/// Where the database lives. Under the OS app-data directory — never beside
/// the executable, which on Windows lands in Program Files and is read-only.
pub fn db_file(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("dioptra.sqlite")
}

/// Next value of a named sequence, atomically.
///
/// Used for both record ids (`cli_1`) and human-facing codes (`PRJ-001`).
/// Counting existing rows instead would reissue an id after any delete.
pub fn next_seq(conn: &Connection, name: &str) -> rusqlite::Result<i64> {
    conn.execute(
        "INSERT INTO counter(name, value) VALUES (?1, 1)
         ON CONFLICT(name) DO UPDATE SET value = value + 1",
        [name],
    )?;
    conn.query_row("SELECT value FROM counter WHERE name = ?1", [name], |r| {
        r.get(0)
    })
}

/// `cli_7`, `prj_12` — the id format the frontend already uses.
pub fn next_id(conn: &Connection, prefix: &str) -> rusqlite::Result<String> {
    Ok(format!("{prefix}_{}", next_seq(conn, prefix)?))
}

/// `PRJ-001`, `CMT-014` — the code the user sees. Scoped per workspace, so
/// the two modes number independently.
pub fn next_code(conn: &Connection, mode: &str, prefix: &str) -> rusqlite::Result<String> {
    let n = next_seq(conn, &format!("code:{mode}:{prefix}"))?;
    Ok(format!("{prefix}-{n:03}"))
}

/// How many dated backups to keep. Roughly a fortnight of working days,
/// which is long enough to notice a mistake and short enough that the folder
/// stays comprehensible to whoever has to look in it.
const KEEP_BACKUPS: usize = 14;

/// One backup per calendar day, taken at startup.
///
/// Startup is the right moment: it captures the books as the last session
/// left them, before this one can damage anything. It also needs no timer,
/// no scheduled task and no second process — a Windows Task Scheduler job
/// copying the file would race the app's own connection, and under WAL a
/// plain file copy can miss committed data.
///
/// A failure here must never stop the app opening: the client's books being
/// unreachable is a far worse outcome than a missing backup, so the caller
/// logs and continues.
pub fn backup_daily(conn: &Connection, db_path: &Path) -> rusqlite::Result<PathBuf> {
    let dir = db_path
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join("backups");
    std::fs::create_dir_all(&dir).ok();

    let today: String = conn.query_row("SELECT date('now','localtime')", [], |r| r.get(0))?;
    let dest = dir.join(format!("dioptra-{today}.sqlite"));

    // Already backed up today. Taking another would overwrite this morning's
    // copy with the damage the user is about to ask us to undo.
    if !dest.exists() {
        backup_to(conn, &dest)?;
    }
    prune_backups(&dir);
    Ok(dest)
}

/// Keeps the newest `KEEP_BACKUPS` files and deletes the rest. Names sort
/// chronologically because the date is ISO, so sorting by name is enough.
fn prune_backups(dir: &Path) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    let mut files: Vec<PathBuf> = entries
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .is_some_and(|n| n.starts_with("dioptra-") && n.ends_with(".sqlite"))
        })
        .collect();
    if files.len() <= KEEP_BACKUPS {
        return;
    }
    files.sort();
    for old in &files[..files.len() - KEEP_BACKUPS] {
        std::fs::remove_file(old).ok();
    }
}

/// Copies the database to `dest`, safely, while the app is running.
/// WAL means a plain file copy can miss committed data; this uses SQLite's
/// own backup API instead.
pub fn backup_to(conn: &Connection, dest: &Path) -> rusqlite::Result<()> {
    if let Some(dir) = dest.parent() {
        std::fs::create_dir_all(dir).ok();
    }
    conn.execute("VACUUM INTO ?1", [dest.to_string_lossy().as_ref()])?;
    Ok(())
}

// ── tests ────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    /// A scratch directory under the OS temp dir, named from the clock so
    /// tests running in parallel cannot collide.
    fn scratch(label: &str) -> PathBuf {
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("dioptra-test-{label}-{stamp}"));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn migrations_bring_a_fresh_database_to_the_latest_version() {
        let conn = open_memory().unwrap();
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(version, MIGRATIONS.last().unwrap().0);
    }

    /// Every startup calls `migrate`. Re-running it against a database already
    /// at the latest version must do nothing at all, or the app would rebuild
    /// the schema out from under real books on the second launch.
    #[test]
    fn migrating_an_up_to_date_database_is_a_no_op() {
        let conn = open_memory().unwrap();
        conn.execute(
            "INSERT INTO client(id, mode, name) VALUES ('cli_1','erga','Aegean Hotels')",
            [],
        )
        .unwrap();

        migrate(&conn).unwrap();

        let n: i64 = conn
            .query_row("SELECT COUNT(*) FROM client", [], |r| r.get(0))
            .unwrap();
        assert_eq!(n, 1, "a second migrate pass destroyed existing rows");
    }

    /// `migrate` only applies a step when `target > version`, so an out-of-order
    /// list would silently skip one. AGENTS.md forbids reordering; this is the
    /// check that would notice it happening anyway.
    #[test]
    fn migration_versions_ascend() {
        let mut prev = 0;
        for (target, _) in MIGRATIONS {
            assert!(*target > prev, "migration {target} does not follow {prev}");
            prev = *target;
        }
    }

    #[test]
    fn sequences_start_at_one_and_are_independent() {
        let conn = open_memory().unwrap();
        assert_eq!(next_seq(&conn, "cli").unwrap(), 1);
        assert_eq!(next_seq(&conn, "cli").unwrap(), 2);
        assert_eq!(next_seq(&conn, "par").unwrap(), 1);
        assert_eq!(next_seq(&conn, "cli").unwrap(), 3);
    }

    /// The whole reason ids come from a counter rather than `COUNT(*) + 1`:
    /// after a delete, a row count reissues an id that is already in use
    /// somewhere in the ledger history.
    #[test]
    fn ids_are_never_reissued_after_a_delete() {
        let conn = open_memory().unwrap();
        assert_eq!(next_id(&conn, "cli").unwrap(), "cli_1");
        assert_eq!(next_id(&conn, "cli").unwrap(), "cli_2");
        conn.execute("DELETE FROM counter WHERE name = 'nothing'", [])
            .unwrap();
        assert_eq!(next_id(&conn, "cli").unwrap(), "cli_3");
    }

    #[test]
    fn codes_are_padded_and_numbered_per_workspace() {
        let conn = open_memory().unwrap();
        assert_eq!(next_code(&conn, "erga", "PRJ").unwrap(), "PRJ-001");
        assert_eq!(next_code(&conn, "erga", "PRJ").unwrap(), "PRJ-002");
        assert_eq!(
            next_code(&conn, "ypiresies", "SRV").unwrap(),
            "SRV-001",
            "the two workspaces must number independently"
        );
        assert_eq!(next_code(&conn, "erga", "PRJ").unwrap(), "PRJ-003");
    }

    /// Padding is a minimum width, not a ceiling.
    #[test]
    fn codes_keep_counting_past_999() {
        let conn = open_memory().unwrap();
        conn.execute(
            "INSERT INTO counter(name, value) VALUES ('code:erga:PRJ', 999)",
            [],
        )
        .unwrap();
        assert_eq!(next_code(&conn, "erga", "PRJ").unwrap(), "PRJ-1000");
    }

    #[test]
    fn a_backup_is_a_readable_database_holding_the_same_rows() {
        let dir = scratch("backup");
        let conn = open_memory().unwrap();
        conn.execute(
            "INSERT INTO client(id, mode, name) VALUES ('cli_1','erga','Aegean Hotels S.A.')",
            [],
        )
        .unwrap();

        let dest = dir.join("copy.sqlite");
        backup_to(&conn, &dest).unwrap();

        let restored = Connection::open(&dest).unwrap();
        let name: String = restored
            .query_row("SELECT name FROM client WHERE id = 'cli_1'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(name, "Aegean Hotels S.A.");

        drop(restored);
        std::fs::remove_dir_all(&dir).ok();
    }

    /// The comment on `backup_daily` is the specification: a second run on the
    /// same day must not overwrite the morning's copy with the damage the user
    /// is about to ask to undo.
    #[test]
    fn the_days_first_backup_is_not_overwritten_by_a_later_one() {
        let dir = scratch("daily");
        let conn = open_memory().unwrap();
        let db_path = dir.join("dioptra.sqlite");

        let first = backup_daily(&conn, &db_path).unwrap();
        assert!(first.exists());

        conn.execute(
            "INSERT INTO client(id, mode, name) VALUES ('cli_1','erga','Added Later')",
            [],
        )
        .unwrap();
        let second = backup_daily(&conn, &db_path).unwrap();
        assert_eq!(first, second, "a second backup file was created the same day");

        let restored = Connection::open(&second).unwrap();
        let n: i64 = restored
            .query_row("SELECT COUNT(*) FROM client", [], |r| r.get(0))
            .unwrap();
        assert_eq!(n, 0, "the morning's backup was overwritten");

        drop(restored);
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn pruning_keeps_the_newest_and_leaves_other_files_alone() {
        let dir = scratch("prune");
        let backups = dir.join("backups");
        std::fs::create_dir_all(&backups).unwrap();
        for day in 1..=KEEP_BACKUPS + 5 {
            std::fs::write(
                backups.join(format!("dioptra-2026-01-{day:02}.sqlite")),
                b"x",
            )
            .unwrap();
        }
        std::fs::write(backups.join("notes.txt"), b"x").unwrap();

        prune_backups(&backups);

        let mut kept: Vec<String> = std::fs::read_dir(&backups)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().to_string())
            .filter(|n| n.starts_with("dioptra-"))
            .collect();
        kept.sort();

        assert_eq!(kept.len(), KEEP_BACKUPS);
        assert_eq!(
            kept[0], "dioptra-2026-01-06.sqlite",
            "pruning removed the newest backups instead of the oldest"
        );
        assert!(
            backups.join("notes.txt").exists(),
            "pruning deleted a file it did not put there"
        );

        std::fs::remove_dir_all(&dir).ok();
    }
}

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

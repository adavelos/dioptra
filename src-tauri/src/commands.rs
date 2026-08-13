//! The commands `app/store.js` calls.
//!
//! One rule holds this together: **the frontend never computes a number it
//! could get from here, and never writes a row it could ask for here.** The
//! JS keeps a cached snapshot for rendering; every mutation goes through this
//! module and returns a fresh snapshot, so the cache cannot drift.
//!
//! Names and arguments deliberately mirror the `Store` API the prototype
//! already exposes, so porting `store.js` is a mechanical substitution.

use crate::db::{self, next_code, next_id};
use crate::error::{Error, Result};
use crate::model::{money::*, *};
use rusqlite::{params, Connection, OptionalExtension};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{Manager, State};

/// The single connection, guarded. SQLite handles one writer at a time and
/// this app has exactly one user, so a mutex is the whole story.
pub struct Db(pub Mutex<Connection>);

fn check_mode(mode: &str) -> Result<()> {
    match mode {
        "erga" | "ypiresies" => Ok(()),
        _ => Err(Error::msg("Unknown workspace.")),
    }
}

/// DEV or PROD, decided by the build profile and nothing else. `npm run dev`
/// compiles a debug binary and is DEV; `npm run build` is PROD. There is no
/// flag, no environment variable and no setting — a shipped binary cannot be
/// talked into DEV by whoever is running it.
const fn is_dev_build() -> bool {
    cfg!(debug_assertions)
}

/// Refuses a command that has no business existing in a shipped build.
///
/// Hiding the buttons is not the protection; this is. A command stays
/// callable from the webview console whether or not anything renders it.
fn dev_only() -> Result<()> {
    if is_dev_build() {
        return Ok(());
    }
    Err(Error::msg(
        "That tool is only available in a development build.",
    ))
}

fn required(value: &str, message: &str) -> Result<String> {
    let t = value.trim();
    if t.is_empty() {
        return Err(Error::msg(message));
    }
    Ok(t.to_string())
}

// ── reads ────────────────────────────────────────────────────────────────

fn read_snapshot(conn: &Connection, mode: &str) -> Result<Snapshot> {
    let clients = conn
        .prepare(
            "SELECT id, name, address, phone, email, afm, doy
               FROM client WHERE mode = ?1 ORDER BY name COLLATE NOCASE",
        )?
        .query_map([mode], |r| {
            Ok(Client {
                id: r.get(0)?,
                name: r.get(1)?,
                address: r.get(2)?,
                phone: r.get(3)?,
                email: r.get(4)?,
                afm: r.get(5)?,
                doy: r.get(6)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    let partners = conn
        .prepare(
            "SELECT id, name, category, address, phone, email, afm, doy, identity_no
               FROM partner WHERE mode = ?1 ORDER BY name COLLATE NOCASE",
        )?
        .query_map([mode], |r| {
            Ok(Partner {
                id: r.get(0)?,
                name: r.get(1)?,
                category: r.get(2)?,
                address: r.get(3)?,
                phone: r.get(4)?,
                email: r.get(5)?,
                afm: r.get(6)?,
                doy: r.get(7)?,
                identity_no: r.get(8)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    let projects = conn
        .prepare(
            "SELECT id, code, employer_id, title, location, period_start, period_end,
                    agreed_invoice_cents, agreed_cash_cents, notes
               FROM project WHERE mode = ?1 ORDER BY code",
        )?
        .query_map([mode], |r| {
            Ok(Project {
                id: r.get(0)?,
                code: r.get(1)?,
                employer_id: r.get(2)?,
                title: r.get(3)?,
                location: r.get(4)?,
                period_start: r.get(5)?,
                period_end: r.get(6)?,
                agreed_invoice: to_euros(r.get(7)?),
                agreed_cash: to_euros(r.get(8)?),
                notes: r.get(9)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    let commitments = conn
        .prepare(
            "SELECT id, code, project_id, employer_id, partner_id, type, scope,
                    start_date, agreed_amount_cents
               FROM commitment WHERE mode = ?1 ORDER BY code",
        )?
        .query_map([mode], |r| {
            Ok(Commitment {
                id: r.get(0)?,
                code: r.get(1)?,
                project_id: r.get(2)?,
                employer_id: r.get(3)?,
                partner_id: r.get(4)?,
                kind: r.get(5)?,
                scope: r.get(6)?,
                start_date: r.get(7)?,
                agreed_amount: to_euros(r.get(8)?),
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    let mut client_ledgers = read_ledgers(conn, mode, "client")?;
    let mut partner_ledgers = read_ledgers(conn, mode, "partner")?;
    attach_entries(conn, mode, &mut client_ledgers)?;
    attach_entries(conn, mode, &mut partner_ledgers)?;

    Ok(Snapshot {
        mode: mode.to_string(),
        clients,
        projects,
        partners,
        commitments,
        client_ledgers,
        partner_ledgers,
        seq: 1,
    })
}

fn read_ledgers(conn: &Connection, mode: &str, kind: &str) -> Result<Vec<Ledger>> {
    Ok(conn
        .prepare(
            "SELECT id, code, project_id, employer_id, commitment_id
               FROM ledger WHERE mode = ?1 AND kind = ?2 ORDER BY code",
        )?
        .query_map(params![mode, kind], |r| {
            Ok(Ledger {
                id: r.get(0)?,
                code: r.get(1)?,
                project_id: r.get(2)?,
                employer_id: r.get(3)?,
                commitment_id: r.get(4)?,
                entries: Vec::new(),
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?)
}

/// One query for every entry in the workspace, then bucketed in memory.
/// Cheaper and simpler than a query per ledger.
fn attach_entries(conn: &Connection, mode: &str, ledgers: &mut [Ledger]) -> Result<()> {
    if ledgers.is_empty() {
        return Ok(());
    }
    let rows = conn
        .prepare(
            "SELECT e.ledger_id, e.id, e.date, e.reason,
                    e.invoice_debit_cents, e.invoice_credit_cents,
                    e.cash_debit_cents, e.cash_credit_cents
               FROM entry e JOIN ledger l ON l.id = e.ledger_id
              WHERE l.mode = ?1
              ORDER BY e.date, e.rowid",
        )?
        .query_map([mode], |r| {
            Ok((
                r.get::<_, String>(0)?,
                Entry {
                    id: r.get(1)?,
                    date: r.get(2)?,
                    reason: r.get(3)?,
                    invoice_debit: to_euros(r.get(4)?),
                    invoice_credit: to_euros(r.get(5)?),
                    cash_debit: to_euros(r.get(6)?),
                    cash_credit: to_euros(r.get(7)?),
                },
            ))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    for (ledger_id, entry) in rows {
        if let Some(l) = ledgers.iter_mut().find(|l| l.id == ledger_id) {
            l.entries.push(entry);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn load_workspace(db: State<Db>, mode: String) -> Result<Snapshot> {
    check_mode(&mode)?;
    let conn = db.0.lock().unwrap();
    read_snapshot(&conn, &mode)
}

// ── clients ──────────────────────────────────────────────────────────────

#[tauri::command]
pub fn create_client(db: State<Db>, mode: String, data: Client) -> Result<Snapshot> {
    check_mode(&mode)?;
    let name = required(&data.name, "A client needs a name.")?;
    let conn = db.0.lock().unwrap();
    let id = next_id(&conn, "cli")?;
    conn.execute(
        "INSERT INTO client(id, mode, name, address, phone, email, afm, doy)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
        params![id, mode, name, data.address, data.phone, data.email, data.afm, data.doy],
    )?;
    read_snapshot(&conn, &mode)
}

#[tauri::command]
pub fn update_client(db: State<Db>, mode: String, id: String, data: Client) -> Result<Snapshot> {
    check_mode(&mode)?;
    let name = required(&data.name, "A client needs a name.")?;
    let conn = db.0.lock().unwrap();
    let n = conn.execute(
        "UPDATE client SET name=?3, address=?4, phone=?5, email=?6, afm=?7, doy=?8
          WHERE id=?1 AND mode=?2",
        params![id, mode, name, data.address, data.phone, data.email, data.afm, data.doy],
    )?;
    if n == 0 {
        return Err(Error::msg("That client no longer exists."));
    }
    read_snapshot(&conn, &mode)
}

/// Refuses while projects still point at the client. The schema says
/// `ON DELETE RESTRICT`; this turns that into a sentence worth reading.
#[tauri::command]
pub fn delete_client(db: State<Db>, mode: String, id: String) -> Result<Snapshot> {
    check_mode(&mode)?;
    let conn = db.0.lock().unwrap();
    let used: i64 = conn.query_row(
        "SELECT COUNT(*) FROM project WHERE employer_id = ?1",
        [&id],
        |r| r.get(0),
    )?;
    if used > 0 {
        return Err(Error::msg(format!(
            "This client still has {used} project(s). Remove or reassign them first."
        )));
    }
    conn.execute("DELETE FROM client WHERE id=?1 AND mode=?2", params![id, mode])?;
    read_snapshot(&conn, &mode)
}

// ── partners ─────────────────────────────────────────────────────────────

#[tauri::command]
pub fn create_partner(db: State<Db>, mode: String, data: Partner) -> Result<Snapshot> {
    check_mode(&mode)?;
    let name = required(&data.name, "A partner needs a name.")?;
    let conn = db.0.lock().unwrap();
    let id = next_id(&conn, "par")?;
    conn.execute(
        "INSERT INTO partner(id, mode, name, category, address, phone, email, afm, doy, identity_no)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
        params![id, mode, name, data.category, data.address, data.phone,
                data.email, data.afm, data.doy, data.identity_no],
    )?;
    read_snapshot(&conn, &mode)
}

#[tauri::command]
pub fn update_partner(db: State<Db>, mode: String, id: String, data: Partner) -> Result<Snapshot> {
    check_mode(&mode)?;
    let name = required(&data.name, "A partner needs a name.")?;
    let conn = db.0.lock().unwrap();
    let n = conn.execute(
        "UPDATE partner SET name=?3, category=?4, address=?5, phone=?6,
                            email=?7, afm=?8, doy=?9, identity_no=?10
          WHERE id=?1 AND mode=?2",
        params![id, mode, name, data.category, data.address, data.phone,
                data.email, data.afm, data.doy, data.identity_no],
    )?;
    if n == 0 {
        return Err(Error::msg("That partner no longer exists."));
    }
    read_snapshot(&conn, &mode)
}

#[tauri::command]
pub fn delete_partner(db: State<Db>, mode: String, id: String) -> Result<Snapshot> {
    check_mode(&mode)?;
    let conn = db.0.lock().unwrap();
    let used: i64 = conn.query_row(
        "SELECT COUNT(*) FROM commitment WHERE partner_id = ?1",
        [&id],
        |r| r.get(0),
    )?;
    if used > 0 {
        return Err(Error::msg(format!(
            "This partner is engaged on {used} commitment(s). Remove those first."
        )));
    }
    conn.execute("DELETE FROM partner WHERE id=?1 AND mode=?2", params![id, mode])?;
    read_snapshot(&conn, &mode)
}

// ── projects ─────────────────────────────────────────────────────────────

fn validate_project(conn: &Connection, mode: &str, p: &Project) -> Result<()> {
    required(&p.title, "A project needs a title.")?;
    let exists: Option<String> = conn
        .query_row(
            "SELECT id FROM client WHERE id=?1 AND mode=?2",
            params![p.employer_id, mode],
            |r| r.get(0),
        )
        .optional()?;
    if exists.is_none() {
        return Err(Error::msg("Pick a client, or create one."));
    }
    if let (Some(a), Some(b)) = (&p.period_start, &p.period_end) {
        if !a.is_empty() && !b.is_empty() && b < a {
            return Err(Error::msg("The last month falls before the first month."));
        }
    }
    Ok(())
}

#[tauri::command]
pub fn create_project(db: State<Db>, mode: String, data: Project) -> Result<Snapshot> {
    check_mode(&mode)?;
    let conn = db.0.lock().unwrap();
    validate_project(&conn, &mode, &data)?;
    let id = next_id(&conn, "prj")?;
    let prefix = if mode == "ypiresies" { "SRV" } else { "PRJ" };
    let code = next_code(&conn, &mode, prefix)?;
    conn.execute(
        "INSERT INTO project(id, mode, code, employer_id, title, location,
                             period_start, period_end,
                             agreed_invoice_cents, agreed_cash_cents, notes)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)",
        params![id, mode, code, data.employer_id, data.title.trim(), data.location,
                data.period_start, data.period_end,
                to_cents(data.agreed_invoice), to_cents(data.agreed_cash), data.notes],
    )?;
    read_snapshot(&conn, &mode)
}

#[tauri::command]
pub fn update_project(db: State<Db>, mode: String, id: String, data: Project) -> Result<Snapshot> {
    check_mode(&mode)?;
    let conn = db.0.lock().unwrap();
    validate_project(&conn, &mode, &data)?;
    let n = conn.execute(
        "UPDATE project SET employer_id=?3, title=?4, location=?5,
                            period_start=?6, period_end=?7,
                            agreed_invoice_cents=?8, agreed_cash_cents=?9, notes=?10
          WHERE id=?1 AND mode=?2",
        params![id, mode, data.employer_id, data.title.trim(), data.location,
                data.period_start, data.period_end,
                to_cents(data.agreed_invoice), to_cents(data.agreed_cash), data.notes],
    )?;
    if n == 0 {
        return Err(Error::msg("That project no longer exists."));
    }
    read_snapshot(&conn, &mode)
}

/// Cascades: the project's client ledger, its commitments, their partner
/// ledgers, and every entry underneath. Destructive, so the UI must confirm
/// with a count before calling it.
#[tauri::command]
pub fn delete_project(db: State<Db>, mode: String, id: String) -> Result<Snapshot> {
    check_mode(&mode)?;
    let conn = db.0.lock().unwrap();
    conn.execute("DELETE FROM project WHERE id=?1 AND mode=?2", params![id, mode])?;
    read_snapshot(&conn, &mode)
}

// ── commitments ──────────────────────────────────────────────────────────

/// Always a new record — never merged with an existing one for the same
/// partner+project pair — and it always brings its own partner ledger.
#[tauri::command]
pub fn create_commitment(db: State<Db>, mode: String, data: Commitment) -> Result<Snapshot> {
    check_mode(&mode)?;
    let conn = db.0.lock().unwrap();

    let employer_id: String = conn
        .query_row(
            "SELECT employer_id FROM project WHERE id=?1 AND mode=?2",
            params![data.project_id, mode],
            |r| r.get(0),
        )
        .optional()?
        .ok_or_else(|| Error::msg("That project no longer exists."))?;

    let partner_ok: Option<String> = conn
        .query_row(
            "SELECT id FROM partner WHERE id=?1 AND mode=?2",
            params![data.partner_id, mode],
            |r| r.get(0),
        )
        .optional()?;
    if partner_ok.is_none() {
        return Err(Error::msg("Pick a partner."));
    }

    let id = next_id(&conn, "cmt")?;
    let code = next_code(&conn, &mode, "CMT")?;
    conn.execute(
        "INSERT INTO commitment(id, mode, code, project_id, employer_id, partner_id,
                                type, scope, start_date, agreed_amount_cents)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
        params![id, mode, code, data.project_id, employer_id, data.partner_id,
                data.kind, data.scope, data.start_date, to_cents(data.agreed_amount)],
    )?;

    let ledger_id = next_id(&conn, "pled")?;
    let ledger_code = next_code(&conn, &mode, "PL")?;
    conn.execute(
        "INSERT INTO ledger(id, mode, kind, code, commitment_id, project_id, employer_id)
         VALUES (?1,?2,'partner',?3,?4,?5,?6)",
        params![ledger_id, mode, ledger_code, id, data.project_id, employer_id],
    )?;

    read_snapshot(&conn, &mode)
}

#[tauri::command]
pub fn update_commitment(
    db: State<Db>,
    mode: String,
    id: String,
    data: Commitment,
) -> Result<Snapshot> {
    check_mode(&mode)?;
    let conn = db.0.lock().unwrap();
    let n = conn.execute(
        "UPDATE commitment SET partner_id=?3, type=?4, scope=?5, start_date=?6,
                               agreed_amount_cents=?7
          WHERE id=?1 AND mode=?2",
        params![id, mode, data.partner_id, data.kind, data.scope,
                data.start_date, to_cents(data.agreed_amount)],
    )?;
    if n == 0 {
        return Err(Error::msg("That commitment no longer exists."));
    }
    read_snapshot(&conn, &mode)
}

#[tauri::command]
pub fn delete_commitment(db: State<Db>, mode: String, id: String) -> Result<Snapshot> {
    check_mode(&mode)?;
    let conn = db.0.lock().unwrap();
    conn.execute("DELETE FROM commitment WHERE id=?1 AND mode=?2", params![id, mode])?;
    read_snapshot(&conn, &mode)
}

// ── ledgers and entries ──────────────────────────────────────────────────

/// One client ledger per project. Returns the snapshot either way — creating
/// it if absent, leaving it alone if present.
#[tauri::command]
pub fn ensure_client_ledger(db: State<Db>, mode: String, project_id: String) -> Result<Snapshot> {
    check_mode(&mode)?;
    let conn = db.0.lock().unwrap();
    let existing: Option<String> = conn
        .query_row(
            "SELECT id FROM ledger WHERE kind='client' AND project_id=?1",
            [&project_id],
            |r| r.get(0),
        )
        .optional()?;
    if existing.is_none() {
        let employer_id: String = conn
            .query_row(
                "SELECT employer_id FROM project WHERE id=?1 AND mode=?2",
                params![project_id, mode],
                |r| r.get(0),
            )
            .optional()?
            .ok_or_else(|| Error::msg("That project no longer exists."))?;
        let id = next_id(&conn, "cled")?;
        let code = next_code(&conn, &mode, "CL")?;
        conn.execute(
            "INSERT INTO ledger(id, mode, kind, code, project_id, employer_id)
             VALUES (?1,?2,'client',?3,?4,?5)",
            params![id, mode, code, project_id, employer_id],
        )?;
    }
    read_snapshot(&conn, &mode)
}

#[tauri::command]
pub fn add_entry(
    db: State<Db>,
    mode: String,
    ledger_id: String,
    data: Entry,
) -> Result<Snapshot> {
    check_mode(&mode)?;
    required(&data.date, "An entry needs a date.")?;
    let conn = db.0.lock().unwrap();
    let exists: Option<String> = conn
        .query_row(
            "SELECT id FROM ledger WHERE id=?1 AND mode=?2",
            params![ledger_id, mode],
            |r| r.get(0),
        )
        .optional()?;
    if exists.is_none() {
        return Err(Error::msg("That ledger no longer exists."));
    }
    let id = next_id(&conn, "ent")?;
    conn.execute(
        "INSERT INTO entry(id, ledger_id, date, reason,
                           invoice_debit_cents, invoice_credit_cents,
                           cash_debit_cents, cash_credit_cents)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
        params![id, ledger_id, data.date, data.reason,
                to_cents(data.invoice_debit), to_cents(data.invoice_credit),
                to_cents(data.cash_debit), to_cents(data.cash_credit)],
    )?;
    read_snapshot(&conn, &mode)
}

#[tauri::command]
pub fn update_entry(db: State<Db>, mode: String, id: String, data: Entry) -> Result<Snapshot> {
    check_mode(&mode)?;
    required(&data.date, "An entry needs a date.")?;
    let conn = db.0.lock().unwrap();
    let n = conn.execute(
        "UPDATE entry SET date=?2, reason=?3, invoice_debit_cents=?4,
                          invoice_credit_cents=?5, cash_debit_cents=?6,
                          cash_credit_cents=?7
          WHERE id=?1",
        params![id, data.date, data.reason,
                to_cents(data.invoice_debit), to_cents(data.invoice_credit),
                to_cents(data.cash_debit), to_cents(data.cash_credit)],
    )?;
    if n == 0 {
        return Err(Error::msg("That entry no longer exists."));
    }
    read_snapshot(&conn, &mode)
}

#[tauri::command]
pub fn remove_entry(db: State<Db>, mode: String, id: String) -> Result<Snapshot> {
    check_mode(&mode)?;
    let conn = db.0.lock().unwrap();
    conn.execute("DELETE FROM entry WHERE id=?1", [&id])?;
    read_snapshot(&conn, &mode)
}

// ── whole-workspace operations ───────────────────────────────────────────

/// Wipes one workspace. The other is untouched.
#[tauri::command]
pub fn reset_workspace(db: State<Db>, mode: String) -> Result<Snapshot> {
    dev_only()?;
    check_mode(&mode)?;
    let mut conn = db.0.lock().unwrap();
    let tx = conn.transaction()?;
    tx.execute(
        "DELETE FROM entry WHERE ledger_id IN (SELECT id FROM ledger WHERE mode=?1)",
        [&mode],
    )?;
    tx.execute("DELETE FROM ledger     WHERE mode=?1", [&mode])?;
    tx.execute("DELETE FROM commitment WHERE mode=?1", [&mode])?;
    tx.execute("DELETE FROM project    WHERE mode=?1", [&mode])?;
    tx.execute("DELETE FROM partner    WHERE mode=?1", [&mode])?;
    tx.execute("DELETE FROM client     WHERE mode=?1", [&mode])?;
    tx.execute("DELETE FROM counter WHERE name LIKE 'code:' || ?1 || ':%'", [&mode])?;
    tx.commit()?;
    read_snapshot(&conn, &mode)
}

/// Replaces a workspace with the contents of an exported JSON file.
///
/// Ids in the payload are preserved verbatim, so relations survive the round
/// trip, and the id counters are advanced past whatever came in — otherwise
/// the next `next_id` would collide with an imported record.
#[tauri::command]
pub fn import_workspace(db: State<Db>, mode: String, payload: Snapshot) -> Result<Snapshot> {
    dev_only()?;
    check_mode(&mode)?;
    let mut conn = db.0.lock().unwrap();
    let tx = conn.transaction()?;

    tx.execute(
        "DELETE FROM entry WHERE ledger_id IN (SELECT id FROM ledger WHERE mode=?1)",
        [&mode],
    )?;
    for t in ["ledger", "commitment", "project", "partner", "client"] {
        tx.execute(&format!("DELETE FROM {t} WHERE mode=?1"), [&mode])?;
    }

    for c in &payload.clients {
        tx.execute(
            "INSERT INTO client(id, mode, name, address, phone, email, afm, doy)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
            params![c.id, mode, c.name, c.address, c.phone, c.email, c.afm, c.doy],
        )?;
    }
    for p in &payload.partners {
        tx.execute(
            "INSERT INTO partner(id, mode, name, category, address, phone, email, afm, doy, identity_no)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
            params![p.id, mode, p.name, p.category, p.address, p.phone,
                    p.email, p.afm, p.doy, p.identity_no],
        )?;
    }
    for p in &payload.projects {
        tx.execute(
            "INSERT INTO project(id, mode, code, employer_id, title, location,
                                 period_start, period_end,
                                 agreed_invoice_cents, agreed_cash_cents, notes)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)",
            params![p.id, mode, p.code, p.employer_id, p.title, p.location,
                    p.period_start, p.period_end,
                    to_cents(p.agreed_invoice), to_cents(p.agreed_cash), p.notes],
        )?;
    }
    for c in &payload.commitments {
        tx.execute(
            "INSERT INTO commitment(id, mode, code, project_id, employer_id, partner_id,
                                    type, scope, start_date, agreed_amount_cents)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
            params![c.id, mode, c.code, c.project_id, c.employer_id, c.partner_id,
                    c.kind, c.scope, c.start_date, to_cents(c.agreed_amount)],
        )?;
    }
    for (kind, ledgers) in [
        ("client", &payload.client_ledgers),
        ("partner", &payload.partner_ledgers),
    ] {
        for l in ledgers {
            tx.execute(
                "INSERT INTO ledger(id, mode, kind, code, project_id, employer_id, commitment_id)
                 VALUES (?1,?2,?3,?4,?5,?6,?7)",
                params![l.id, mode, kind, l.code, l.project_id, l.employer_id, l.commitment_id],
            )?;
            for e in &l.entries {
                tx.execute(
                    "INSERT INTO entry(id, ledger_id, date, reason,
                                       invoice_debit_cents, invoice_credit_cents,
                                       cash_debit_cents, cash_credit_cents)
                     VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
                    params![e.id, l.id, e.date, e.reason,
                            to_cents(e.invoice_debit), to_cents(e.invoice_credit),
                            to_cents(e.cash_debit), to_cents(e.cash_credit)],
                )?;
            }
        }
    }

    // Advance the id counters past every imported id, so nothing collides.
    for prefix in ["cli", "par", "prj", "cmt", "cled", "pled", "ent"] {
        let high: i64 = tx.query_row(
            "SELECT COALESCE(MAX(CAST(substr(id, length(?1) + 2) AS INTEGER)), 0)
               FROM (SELECT id FROM client UNION ALL SELECT id FROM partner
                     UNION ALL SELECT id FROM project UNION ALL SELECT id FROM commitment
                     UNION ALL SELECT id FROM ledger UNION ALL SELECT id FROM entry)
              WHERE id LIKE ?1 || '\\_%' ESCAPE '\\'",
            [prefix],
            |r| r.get(0),
        )?;
        tx.execute(
            "INSERT INTO counter(name, value) VALUES (?1, ?2)
             ON CONFLICT(name) DO UPDATE SET value = MAX(value, ?2)",
            params![prefix, high],
        )?;
    }

    tx.commit()?;
    read_snapshot(&conn, &mode)
}

// ── build profile ────────────────────────────────────────────────────────

/// Answers the one question the frontend needs: is this a development build?
/// It decides whether the tools row renders at all. The guards above do not
/// depend on the answer — they check for themselves.
#[tauri::command]
pub fn is_dev() -> Result<bool> {
    Ok(is_dev_build())
}

// ── file locations and backup ────────────────────────────────────────────

#[tauri::command]
pub fn db_path(app: tauri::AppHandle) -> Result<String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| Error::msg(e.to_string()))?;
    Ok(db::db_file(&dir).to_string_lossy().to_string())
}

/// Writes a consistent copy of the whole database to `dest`. One file is the
/// entire backup — that simplicity is worth protecting.
#[tauri::command]
pub fn backup_database(db: State<Db>, dest: String) -> Result<String> {
    let conn = db.0.lock().unwrap();
    let path = PathBuf::from(&dest);
    db::backup_to(&conn, &path)?;
    Ok(dest)
}

// ── tests ────────────────────────────────────────────────────────────────
//
// The commands above take a Tauri `State`, which cannot be built outside a
// running app, so they are not reachable from here. What is reachable is
// everything beneath them: the schema, the read path, the validation helpers
// and the wire format. Rows go in through SQL for the same reason.

#[cfg(test)]
mod tests {
    use super::*;

    /// One of everything, in `erga`. Cents in the columns, as the schema
    /// stores them: 210 000 € of revenue, a 74 000 € commitment.
    fn workspace() -> Connection {
        let conn = db::open_memory().unwrap();
        conn.execute_batch(
            "INSERT INTO client(id, mode, name, afm)
               VALUES ('cli_1','erga','Aegean Hotels S.A.','800 123 456');
             INSERT INTO partner(id, mode, name, category)
               VALUES ('par_1','erga','Hydroplan Mechanical','Subcontractor');
             INSERT INTO project(id, mode, code, employer_id, title, location,
                                 period_start, period_end,
                                 agreed_invoice_cents, agreed_cash_cents)
               VALUES ('prj_1','erga','PRJ-001','cli_1','Hotel Wing Refurbishment',
                       'Vouliagmeni','2026-02','2026-07', 21000000, 0);
             INSERT INTO commitment(id, mode, code, project_id, employer_id, partner_id,
                                    type, scope, start_date, agreed_amount_cents)
               VALUES ('cmt_1','erga','CMT-001','prj_1','cli_1','par_1',
                       'Subcontract','HVAC replacement, east wing','2026-03-15', 7400000);
             INSERT INTO ledger(id, mode, kind, code, project_id, employer_id)
               VALUES ('cled_1','erga','client','CL-001','prj_1','cli_1');
             INSERT INTO ledger(id, mode, kind, code, commitment_id, project_id, employer_id)
               VALUES ('pled_1','erga','partner','PL-001','cmt_1','prj_1','cli_1');",
        )
        .unwrap();
        conn
    }

    fn project(title: &str, employer_id: &str) -> Project {
        Project {
            id: String::new(),
            code: String::new(),
            employer_id: employer_id.to_string(),
            title: title.to_string(),
            location: None,
            period_start: None,
            period_end: None,
            agreed_invoice: 0.0,
            agreed_cash: 0.0,
            notes: None,
        }
    }

    // ── guards ───────────────────────────────────────────────────────────

    #[test]
    fn only_the_two_workspaces_are_accepted() {
        assert!(check_mode("erga").is_ok());
        assert!(check_mode("ypiresies").is_ok());
        for bad in ["", "ERGA", "erga ", "both", "'; DROP TABLE client; --"] {
            assert_eq!(
                check_mode(bad).unwrap_err().0,
                "Unknown workspace.",
                "accepted {bad:?} as a workspace"
            );
        }
    }

    #[test]
    fn required_trims_and_refuses_blanks() {
        assert_eq!(
            required("  Aegean Hotels  ", "unused").unwrap(),
            "Aegean Hotels"
        );
        for blank in ["", "   ", "\t\n"] {
            assert_eq!(
                required(blank, "A client needs a name.").unwrap_err().0,
                "A client needs a name."
            );
        }
    }

    /// The build profile is the only switch. `cargo test` is a debug build, so
    /// that is the arm exercised by default; `cargo test --release` exercises
    /// the refusal a shipped binary gives.
    #[test]
    fn dev_only_follows_the_build_profile() {
        assert_eq!(is_dev_build(), cfg!(debug_assertions));
        if cfg!(debug_assertions) {
            assert!(dev_only().is_ok(), "DEV tools unreachable in a debug build");
        } else {
            assert_eq!(
                dev_only().unwrap_err().0,
                "That tool is only available in a development build."
            );
        }
    }

    // ── validation ───────────────────────────────────────────────────────

    #[test]
    fn a_project_needs_a_title_and_a_client_in_the_same_workspace() {
        let conn = workspace();
        assert!(validate_project(&conn, "erga", &project("Hotel Wing", "cli_1")).is_ok());

        assert_eq!(
            validate_project(&conn, "erga", &project("   ", "cli_1"))
                .unwrap_err()
                .0,
            "A project needs a title."
        );
        assert_eq!(
            validate_project(&conn, "erga", &project("Hotel Wing", "cli_999"))
                .unwrap_err()
                .0,
            "Pick a client, or create one."
        );
        assert_eq!(
            validate_project(&conn, "ypiresies", &project("Hotel Wing", "cli_1"))
                .unwrap_err()
                .0,
            "Pick a client, or create one.",
            "a client from the other workspace was accepted"
        );
    }

    #[test]
    fn a_period_may_not_end_before_it_starts() {
        let conn = workspace();
        let mut p = project("Hotel Wing", "cli_1");

        p.period_start = Some("2026-08".into());
        p.period_end = Some("2026-02".into());
        assert_eq!(
            validate_project(&conn, "erga", &p).unwrap_err().0,
            "The last month falls before the first month."
        );

        // Equal months are a one-month project, not an error.
        p.period_end = Some("2026-08".into());
        assert!(validate_project(&conn, "erga", &p).is_ok());

        // An empty string is not a month and must not be compared as one —
        // "" sorts before every real month and would reject the whole form.
        p.period_start = Some(String::new());
        p.period_end = Some("2026-02".into());
        assert!(validate_project(&conn, "erga", &p).is_ok());
    }

    // ── the read path ────────────────────────────────────────────────────

    #[test]
    fn a_snapshot_converts_cents_back_to_euros() {
        let snap = read_snapshot(&workspace(), "erga").unwrap();
        assert_eq!(snap.projects[0].agreed_invoice, 210_000.0);
        assert_eq!(snap.projects[0].agreed_cash, 0.0);
        assert_eq!(snap.commitments[0].agreed_amount, 74_000.0);
    }

    #[test]
    fn a_snapshot_holds_only_its_own_workspace() {
        let conn = workspace();
        conn.execute(
            "INSERT INTO client(id, mode, name)
             VALUES ('cli_2','ypiresies','Hellenic Retail Group')",
            [],
        )
        .unwrap();

        let erga = read_snapshot(&conn, "erga").unwrap();
        assert_eq!(erga.clients.len(), 1);
        assert_eq!(erga.clients[0].name, "Aegean Hotels S.A.");

        let ypiresies = read_snapshot(&conn, "ypiresies").unwrap();
        assert_eq!(ypiresies.clients.len(), 1);
        assert_eq!(ypiresies.clients[0].name, "Hellenic Retail Group");
        assert!(
            ypiresies.projects.is_empty(),
            "an erga project appeared in ypiresies"
        );
        assert!(ypiresies.partner_ledgers.is_empty());
    }

    #[test]
    fn entries_land_on_their_own_ledger_in_date_order() {
        let conn = workspace();
        conn.execute_batch(
            "INSERT INTO entry(id, ledger_id, date, reason, invoice_debit_cents)
               VALUES ('ent_2','cled_1','2026-06-15','Fit-out progress claim', 6800000);
             INSERT INTO entry(id, ledger_id, date, reason, invoice_debit_cents)
               VALUES ('ent_1','cled_1','2026-02-01','Mobilisation invoice', 4500000);
             INSERT INTO entry(id, ledger_id, date, reason, invoice_credit_cents)
               VALUES ('ent_3','pled_1','2026-04-10','HVAC plant procurement', 4400000);",
        )
        .unwrap();

        let snap = read_snapshot(&conn, "erga").unwrap();

        let client = &snap.client_ledgers[0];
        assert_eq!(
            client.entries.len(),
            2,
            "a partner entry leaked into the client ledger"
        );
        assert_eq!(
            client.entries[0].date, "2026-02-01",
            "entries came back in insertion order, not date order"
        );
        assert_eq!(client.entries[0].invoice_debit, 45_000.0);
        assert_eq!(client.entries[1].date, "2026-06-15");

        let partner = &snap.partner_ledgers[0];
        assert_eq!(partner.entries.len(), 1);
        assert_eq!(partner.entries[0].invoice_credit, 44_000.0);
        assert_eq!(partner.entries[0].invoice_debit, 0.0);
    }

    #[test]
    fn an_empty_workspace_reads_as_empty_rather_than_failing() {
        let snap = read_snapshot(&db::open_memory().unwrap(), "erga").unwrap();
        assert_eq!(snap.mode, "erga");
        assert!(snap.clients.is_empty());
        assert!(snap.client_ledgers.is_empty());
        assert!(snap.partner_ledgers.is_empty());
    }

    // ── the wire format store.js reads ───────────────────────────────────

    #[test]
    fn each_ledger_kind_carries_the_owner_the_frontend_looks_up() {
        let snap = read_snapshot(&workspace(), "erga").unwrap();
        assert_eq!(snap.client_ledgers[0].project_id.as_deref(), Some("prj_1"));
        assert_eq!(
            snap.partner_ledgers[0].commitment_id.as_deref(),
            Some("cmt_1")
        );
    }

    #[test]
    fn the_snapshot_crosses_the_wire_in_camel_case() {
        let snap = read_snapshot(&workspace(), "erga").unwrap();
        let json = serde_json::to_string(&snap).unwrap();

        for key in [
            "\"employerId\"",
            "\"clientLedgers\"",
            "\"partnerLedgers\"",
            "\"agreedInvoice\"",
            "\"agreedCash\"",
            "\"agreedAmount\"",
            "\"projectId\"",
            "\"commitmentId\"",
            "\"periodStart\"",
            "\"invoiceDebit\"",
        ] {
            assert!(json.contains(key), "{key} is missing from the snapshot");
        }
        for snake in ["employer_id", "client_ledgers", "agreed_invoice", "period_start"] {
            assert!(!json.contains(snake), "{snake} crossed the wire in snake_case");
        }
        // `kind` is renamed to `type`, which is what store.js reads.
        assert!(json.contains("\"type\":\"Subcontract\""));
    }

    /// `skip_serializing_if` keeps the owner a ledger does not use absent
    /// rather than null. store.js tests these by truthiness, so a null would
    /// behave the same today — but only by luck, and the shape is the contract.
    #[test]
    fn an_unused_ledger_owner_is_absent_from_the_wire_not_null() {
        let snap = read_snapshot(&workspace(), "erga").unwrap();
        let json = serde_json::to_string(&snap.client_ledgers[0]).unwrap();
        assert!(json.contains("\"projectId\":\"prj_1\""));
        assert!(
            !json.contains("commitmentId"),
            "a client ledger carried a commitmentId"
        );
    }

    // ── the invariants the schema guarantees ─────────────────────────────

    #[test]
    fn a_project_may_have_only_one_client_ledger() {
        let conn = workspace();
        assert!(
            conn.execute(
                "INSERT INTO ledger(id, mode, kind, code, project_id, employer_id)
                 VALUES ('cled_2','erga','client','CL-002','prj_1','cli_1')",
                [],
            )
            .is_err(),
            "a second client ledger was accepted for one project"
        );
    }

    #[test]
    fn a_commitment_may_have_only_one_partner_ledger() {
        let conn = workspace();
        assert!(
            conn.execute(
                "INSERT INTO ledger(id, mode, kind, code, commitment_id, project_id, employer_id)
                 VALUES ('pled_2','erga','partner','PL-002','cmt_1','prj_1','cli_1')",
                [],
            )
            .is_err(),
            "a second partner ledger was accepted for one commitment"
        );
    }

    /// `ux_client_ledger` is partial — `WHERE kind = 'client'`. Partner ledgers
    /// carry a project_id too, and several of them on one project is the normal
    /// case, so the index must not reach them.
    #[test]
    fn several_partner_ledgers_may_share_a_project() {
        let conn = workspace();
        conn.execute_batch(
            "INSERT INTO commitment(id, mode, code, project_id, employer_id,
                                    partner_id, agreed_amount_cents)
               VALUES ('cmt_2','erga','CMT-002','prj_1','cli_1','par_1', 5200000);
             INSERT INTO ledger(id, mode, kind, code, commitment_id, project_id, employer_id)
               VALUES ('pled_2','erga','partner','PL-002','cmt_2','prj_1','cli_1');",
        )
        .expect("a second commitment on the same partner and project was refused");

        let snap = read_snapshot(&conn, "erga").unwrap();
        assert_eq!(snap.commitments.len(), 2);
        assert_eq!(snap.partner_ledgers.len(), 2);
    }

    #[test]
    fn a_name_is_unique_within_a_workspace_but_free_in_the_other() {
        let conn = workspace();
        assert!(
            conn.execute(
                "INSERT INTO client(id, mode, name) VALUES ('cli_2','erga','aegean hotels s.a.')",
                [],
            )
            .is_err(),
            "a duplicate client name was accepted, differing only in case"
        );
        conn.execute(
            "INSERT INTO client(id, mode, name) VALUES ('cli_3','ypiresies','Aegean Hotels S.A.')",
            [],
        )
        .expect("the same name must be free in the other workspace");
    }

    #[test]
    fn a_client_cannot_be_deleted_while_a_project_points_at_it() {
        let conn = workspace();
        assert!(
            conn.execute("DELETE FROM client WHERE id = 'cli_1'", [])
                .is_err(),
            "a client with projects was deleted"
        );
    }

    #[test]
    fn deleting_a_project_takes_its_commitments_ledgers_and_entries() {
        let conn = workspace();
        conn.execute_batch(
            "INSERT INTO entry(id, ledger_id, date, invoice_debit_cents)
               VALUES ('ent_1','cled_1','2026-02-01', 4500000);
             INSERT INTO entry(id, ledger_id, date, invoice_credit_cents)
               VALUES ('ent_2','pled_1','2026-04-10', 4400000);",
        )
        .unwrap();

        conn.execute("DELETE FROM project WHERE id = 'prj_1' AND mode = 'erga'", [])
            .unwrap();

        let snap = read_snapshot(&conn, "erga").unwrap();
        assert!(snap.projects.is_empty());
        assert!(
            snap.commitments.is_empty(),
            "a commitment outlived its project"
        );
        assert!(snap.client_ledgers.is_empty());
        assert!(
            snap.partner_ledgers.is_empty(),
            "a partner ledger outlived its project"
        );

        let orphans: i64 = conn
            .query_row("SELECT COUNT(*) FROM entry", [], |r| r.get(0))
            .unwrap();
        assert_eq!(orphans, 0, "entries were orphaned rather than deleted");

        // The client and the partner are records in their own right.
        assert_eq!(snap.clients.len(), 1);
        assert_eq!(snap.partners.len(), 1);
    }

    /// `next_code` reads the `counter` table, never `MAX(code)`. That is what
    /// stops a delete reissuing a code — but it also means anything inserting
    /// rows that carry their own codes has to advance the counter to match,
    /// or the next minted code collides with one already there.
    #[test]
    fn code_counters_do_not_notice_rows_that_arrived_with_their_own_codes() {
        let conn = db::open_memory().unwrap();
        conn.execute_batch(
            "INSERT INTO client(id, mode, name) VALUES ('cli_1','erga','Aegean Hotels');
             INSERT INTO project(id, mode, code, employer_id, title)
               VALUES ('prj_1','erga','PRJ-001','cli_1','Arrived with its code');",
        )
        .unwrap();

        assert_eq!(next_code(&conn, "erga", "PRJ").unwrap(), "PRJ-001");
        assert!(
            conn.execute(
                "INSERT INTO project(id, mode, code, employer_id, title)
                 VALUES ('prj_2','erga','PRJ-001','cli_1','Minted next')",
                [],
            )
            .is_err(),
            "ux_project_code let a duplicate code through"
        );
    }
}

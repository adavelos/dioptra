"""The operations `store.js` calls, against the database.

One rule holds this together: **the frontend never computes a number it could
get from here, and never writes a row it could ask for here.** It keeps a
cached snapshot for rendering; every change goes through this module and
returns a fresh snapshot, so the cache cannot drift.

Carried over from the desktop build's `commands.rs` statement for statement:
the same SQL, the same checks, the same cascades. Two things are new: every
write records who made it (`created_by`, `updated_by`, `updated_at`), and the
whole-workspace operations are admin only instead of DEV only.
"""

from sqlalchemy import Connection, text

from .db import next_code, next_id
from .errors import Refusal, gone
from .models import ClientIn, CommitmentIn, EntryIn, PartnerIn, ProjectIn, SnapshotIn
from .money import to_cents, to_euros
from .security import Caller

MODES = ("erga", "ypiresies")
NOW = "strftime('%Y-%m-%dT%H:%M:%SZ','now')"


def check_mode(mode: str) -> None:
    if mode not in MODES:
        raise Refusal("unknownMode", status=404)


def _required(value: str | None, key: str, **vars) -> str:
    t = (value or "").strip()
    if not t:
        raise Refusal(key, **vars)
    return t


def _q(conn: Connection, sql: str, **params):
    return conn.execute(text(sql), params)


def _one(conn: Connection, sql: str, **params):
    return _q(conn, sql, **params).scalar_one_or_none()


def _drop_none(d: dict) -> dict:
    return {k: v for k, v in d.items() if v is not None}


# ── reads ────────────────────────────────────────────────────────────────

def _audit(r) -> dict:
    return _drop_none({"createdBy": r.created_by, "updatedBy": r.updated_by, "updatedAt": r.updated_at})


def read_snapshot(conn: Connection, mode: str) -> dict:
    clients = [
        {"id": r.id, "name": r.name, "address": r.address, "phone": r.phone, "email": r.email,
         "afm": r.afm, "doy": r.doy, **_audit(r)}
        for r in _q(conn, """SELECT id, name, address, phone, email, afm, doy,
                                    created_by, updated_by, updated_at
                               FROM client WHERE mode = :m ORDER BY name COLLATE NOCASE""", m=mode)
    ]
    partners = [
        {"id": r.id, "name": r.name, "category": r.category, "address": r.address, "phone": r.phone,
         "email": r.email, "afm": r.afm, "doy": r.doy, "identityNo": r.identity_no, **_audit(r)}
        for r in _q(conn, """SELECT id, name, category, address, phone, email, afm, doy, identity_no,
                                    created_by, updated_by, updated_at
                               FROM partner WHERE mode = :m ORDER BY name COLLATE NOCASE""", m=mode)
    ]
    projects = [
        {"id": r.id, "code": r.code, "employerId": r.employer_id, "title": r.title,
         "location": r.location, "periodStart": r.period_start, "periodEnd": r.period_end,
         "agreedInvoice": to_euros(r.agreed_invoice_cents), "agreedCash": to_euros(r.agreed_cash_cents),
         "notes": r.notes, **_audit(r)}
        for r in _q(conn, """SELECT id, code, employer_id, title, location, period_start, period_end,
                                    agreed_invoice_cents, agreed_cash_cents, notes,
                                    created_by, updated_by, updated_at
                               FROM project WHERE mode = :m ORDER BY code""", m=mode)
    ]
    commitments = [
        {"id": r.id, "code": r.code, "projectId": r.project_id, "employerId": r.employer_id,
         "partnerId": r.partner_id, "type": r.type, "scope": r.scope, "startDate": r.start_date,
         "agreedAmount": to_euros(r.agreed_amount_cents), **_audit(r)}
        for r in _q(conn, """SELECT id, code, project_id, employer_id, partner_id, type, scope,
                                    start_date, agreed_amount_cents,
                                    created_by, updated_by, updated_at
                               FROM commitment WHERE mode = :m ORDER BY code""", m=mode)
    ]
    client_ledgers = _read_ledgers(conn, mode, "client")
    partner_ledgers = _read_ledgers(conn, mode, "partner")
    _attach_entries(conn, mode, client_ledgers + partner_ledgers)
    return {
        "mode": mode, "clients": clients, "projects": projects, "partners": partners,
        "commitments": commitments, "clientLedgers": client_ledgers, "partnerLedgers": partner_ledgers,
        # Vestigial: ids come from the database. Kept so an exported file still loads anywhere.
        "seq": 1,
    }


def _read_ledgers(conn: Connection, mode: str, kind: str) -> list[dict]:
    # projectId / employerId / commitmentId stay absent rather than null when unset, so the
    # frontend's truthiness checks keep behaving.
    return [
        _drop_none({"id": r.id, "code": r.code, "projectId": r.project_id, "employerId": r.employer_id,
                    "commitmentId": r.commitment_id}) | {"entries": []}
        for r in _q(conn, """SELECT id, code, project_id, employer_id, commitment_id
                               FROM ledger WHERE mode = :m AND kind = :k ORDER BY code""", m=mode, k=kind)
    ]


def _attach_entries(conn: Connection, mode: str, ledgers: list[dict]) -> None:
    """One query for every entry in the workspace, then bucketed in memory."""
    if not ledgers:
        return
    by_id = {l["id"]: l for l in ledgers}
    for r in _q(conn, """SELECT e.ledger_id, e.id, e.date, e.reason,
                                e.invoice_debit_cents, e.invoice_credit_cents,
                                e.cash_debit_cents, e.cash_credit_cents,
                                e.created_by, e.updated_by, e.updated_at
                           FROM entry e JOIN ledger l ON l.id = e.ledger_id
                          WHERE l.mode = :m
                          ORDER BY e.date, e.rowid""", m=mode):
        ledger = by_id.get(r.ledger_id)
        if ledger is not None:
            ledger["entries"].append({
                "id": r.id, "date": r.date, "reason": r.reason,
                "invoiceDebit": to_euros(r.invoice_debit_cents),
                "invoiceCredit": to_euros(r.invoice_credit_cents),
                "cashDebit": to_euros(r.cash_debit_cents),
                "cashCredit": to_euros(r.cash_credit_cents),
                **_audit(r),
            })


def load_workspace(conn: Connection, mode: str) -> dict:
    check_mode(mode)
    return read_snapshot(conn, mode)


# ── clients ──────────────────────────────────────────────────────────────

def _client_params(d: ClientIn) -> dict:
    return {"address": d.address, "phone": d.phone, "email": d.email, "afm": d.afm, "doy": d.doy}


def create_client(conn: Connection, who: Caller, mode: str, data: ClientIn) -> dict:
    check_mode(mode)
    who.require_write()
    name = _required(data.name, "errClientName")
    _q(conn, f"""INSERT INTO client(id, mode, name, address, phone, email, afm, doy,
                                    created_by, updated_by, updated_at)
                 VALUES (:id, :m, :name, :address, :phone, :email, :afm, :doy, :u, :u, {NOW})""",
       id=next_id(conn, "cli"), m=mode, name=name, u=who.user, **_client_params(data))
    return read_snapshot(conn, mode)


def update_client(conn: Connection, who: Caller, mode: str, id: str, data: ClientIn) -> dict:
    check_mode(mode)
    who.require_write()
    name = _required(data.name, "errClientName")
    n = _q(conn, f"""UPDATE client SET name=:name, address=:address, phone=:phone, email=:email,
                                       afm=:afm, doy=:doy, updated_by=:u, updated_at={NOW}
                      WHERE id=:id AND mode=:m""",
           id=id, m=mode, name=name, u=who.user, **_client_params(data)).rowcount
    if n == 0:
        raise gone("errClientGone")
    return read_snapshot(conn, mode)


def delete_client(conn: Connection, who: Caller, mode: str, id: str) -> dict:
    """Refused while projects still point at the client: the schema says ON DELETE RESTRICT,
    this turns that into a sentence worth reading."""
    check_mode(mode)
    who.require_write()
    used = _one(conn, "SELECT COUNT(*) FROM project WHERE employer_id = :id", id=id)
    if used:
        raise Refusal("errClientInUse", n=used, j=True)
    _q(conn, "DELETE FROM client WHERE id=:id AND mode=:m", id=id, m=mode)
    return read_snapshot(conn, mode)


# ── partners ─────────────────────────────────────────────────────────────

def _partner_params(d: PartnerIn) -> dict:
    return {"category": d.category, "address": d.address, "phone": d.phone, "email": d.email,
            "afm": d.afm, "doy": d.doy, "identity_no": d.identity_no}


def create_partner(conn: Connection, who: Caller, mode: str, data: PartnerIn) -> dict:
    check_mode(mode)
    who.require_write()
    name = _required(data.name, "errPartnerName")
    _q(conn, f"""INSERT INTO partner(id, mode, name, category, address, phone, email, afm, doy,
                                     identity_no, created_by, updated_by, updated_at)
                 VALUES (:id, :m, :name, :category, :address, :phone, :email, :afm, :doy,
                         :identity_no, :u, :u, {NOW})""",
       id=next_id(conn, "par"), m=mode, name=name, u=who.user, **_partner_params(data))
    return read_snapshot(conn, mode)


def update_partner(conn: Connection, who: Caller, mode: str, id: str, data: PartnerIn) -> dict:
    check_mode(mode)
    who.require_write()
    name = _required(data.name, "errPartnerName")
    n = _q(conn, f"""UPDATE partner SET name=:name, category=:category, address=:address, phone=:phone,
                                        email=:email, afm=:afm, doy=:doy, identity_no=:identity_no,
                                        updated_by=:u, updated_at={NOW}
                      WHERE id=:id AND mode=:m""",
           id=id, m=mode, name=name, u=who.user, **_partner_params(data)).rowcount
    if n == 0:
        raise gone("errPartnerGone")
    return read_snapshot(conn, mode)


def delete_partner(conn: Connection, who: Caller, mode: str, id: str) -> dict:
    check_mode(mode)
    who.require_write()
    used = _one(conn, "SELECT COUNT(*) FROM commitment WHERE partner_id = :id", id=id)
    if used:
        raise Refusal("errPartnerInUse", n=used, commitment=True)
    _q(conn, "DELETE FROM partner WHERE id=:id AND mode=:m", id=id, m=mode)
    return read_snapshot(conn, mode)


# ── projects ─────────────────────────────────────────────────────────────

def _validate_project(conn: Connection, mode: str, p: ProjectIn) -> str:
    title = _required(p.title, "errProjectTitle", j=True)
    if _one(conn, "SELECT id FROM client WHERE id=:id AND mode=:m", id=p.employer_id, m=mode) is None:
        raise Refusal("errPickClient")
    if p.period_start and p.period_end and p.period_end < p.period_start:
        raise Refusal("errPeriodOrder")
    return title


def _project_params(d: ProjectIn) -> dict:
    return {"employer_id": d.employer_id, "location": d.location, "period_start": d.period_start,
            "period_end": d.period_end, "inv": to_cents(d.agreed_invoice), "cash": to_cents(d.agreed_cash),
            "notes": d.notes}


def create_project(conn: Connection, who: Caller, mode: str, data: ProjectIn) -> dict:
    check_mode(mode)
    who.require_write()
    title = _validate_project(conn, mode, data)
    prefix = "SRV" if mode == "ypiresies" else "PRJ"
    pid = next_id(conn, "prj")
    _q(conn, f"""INSERT INTO project(id, mode, code, employer_id, title, location,
                                     period_start, period_end, agreed_invoice_cents, agreed_cash_cents,
                                     notes, created_by, updated_by, updated_at)
                 VALUES (:id, :m, :code, :employer_id, :title, :location, :period_start, :period_end,
                         :inv, :cash, :notes, :u, :u, {NOW})""",
       id=pid, m=mode, code=next_code(conn, mode, prefix), title=title, u=who.user, **_project_params(data))
    return read_snapshot(conn, mode)


def update_project(conn: Connection, who: Caller, mode: str, id: str, data: ProjectIn) -> dict:
    check_mode(mode)
    who.require_write()
    title = _validate_project(conn, mode, data)
    n = _q(conn, f"""UPDATE project SET employer_id=:employer_id, title=:title, location=:location,
                                        period_start=:period_start, period_end=:period_end,
                                        agreed_invoice_cents=:inv, agreed_cash_cents=:cash, notes=:notes,
                                        updated_by=:u, updated_at={NOW}
                      WHERE id=:id AND mode=:m""",
           id=id, m=mode, title=title, u=who.user, **_project_params(data)).rowcount
    if n == 0:
        raise gone("errProjectGone", j=True)
    return read_snapshot(conn, mode)


def delete_project(conn: Connection, who: Caller, mode: str, id: str) -> dict:
    """Cascades: the client ledger, the commitments, their partner ledgers, and every entry
    underneath. The UI confirms with a count before calling it."""
    check_mode(mode)
    who.require_write()
    _q(conn, "DELETE FROM project WHERE id=:id AND mode=:m", id=id, m=mode)
    return read_snapshot(conn, mode)


# ── commitments ──────────────────────────────────────────────────────────

def create_commitment(conn: Connection, who: Caller, mode: str, data: CommitmentIn) -> dict:
    """Always a new record, never merged with an existing one for the same partner and project,
    and it always brings its own partner ledger."""
    check_mode(mode)
    who.require_write()
    employer_id = _one(conn, "SELECT employer_id FROM project WHERE id=:id AND mode=:m",
                       id=data.project_id, m=mode)
    if employer_id is None:
        raise gone("errProjectGone", j=True)
    if _one(conn, "SELECT id FROM partner WHERE id=:id AND mode=:m", id=data.partner_id, m=mode) is None:
        raise Refusal("errPickPartner")

    cid = next_id(conn, "cmt")
    _q(conn, f"""INSERT INTO commitment(id, mode, code, project_id, employer_id, partner_id,
                                        type, scope, start_date, agreed_amount_cents,
                                        created_by, updated_by, updated_at)
                 VALUES (:id, :m, :code, :project_id, :employer_id, :partner_id,
                         :type, :scope, :start_date, :amount, :u, :u, {NOW})""",
       id=cid, m=mode, code=next_code(conn, mode, "CMT"), project_id=data.project_id,
       employer_id=employer_id, partner_id=data.partner_id, type=data.type, scope=data.scope,
       start_date=data.start_date, amount=to_cents(data.agreed_amount), u=who.user)
    _q(conn, """INSERT INTO ledger(id, mode, kind, code, commitment_id, project_id, employer_id, created_by)
                VALUES (:id, :m, 'partner', :code, :cid, :project_id, :employer_id, :u)""",
       id=next_id(conn, "pled"), m=mode, code=next_code(conn, mode, "PL"), cid=cid,
       project_id=data.project_id, employer_id=employer_id, u=who.user)
    return read_snapshot(conn, mode)


def update_commitment(conn: Connection, who: Caller, mode: str, id: str, data: CommitmentIn) -> dict:
    """The project and its client are fixed at creation: money is already recorded against them."""
    check_mode(mode)
    who.require_write()
    if _one(conn, "SELECT id FROM partner WHERE id=:id AND mode=:m", id=data.partner_id, m=mode) is None:
        raise Refusal("errPickPartner")
    n = _q(conn, f"""UPDATE commitment SET partner_id=:partner_id, type=:type, scope=:scope,
                                           start_date=:start_date, agreed_amount_cents=:amount,
                                           updated_by=:u, updated_at={NOW}
                      WHERE id=:id AND mode=:m""",
           id=id, m=mode, partner_id=data.partner_id, type=data.type, scope=data.scope,
           start_date=data.start_date, amount=to_cents(data.agreed_amount), u=who.user).rowcount
    if n == 0:
        raise gone("errCommitmentGone")
    return read_snapshot(conn, mode)


def delete_commitment(conn: Connection, who: Caller, mode: str, id: str) -> dict:
    check_mode(mode)
    who.require_write()
    _q(conn, "DELETE FROM commitment WHERE id=:id AND mode=:m", id=id, m=mode)
    return read_snapshot(conn, mode)


# ── ledgers and entries ──────────────────────────────────────────────────

def ensure_client_ledger(conn: Connection, who: Caller, mode: str, project_id: str) -> dict:
    """One client ledger per project: created if absent, left alone if present."""
    check_mode(mode)
    who.require_write()
    if _one(conn, "SELECT id FROM ledger WHERE kind='client' AND project_id=:p", p=project_id) is None:
        employer_id = _one(conn, "SELECT employer_id FROM project WHERE id=:id AND mode=:m",
                           id=project_id, m=mode)
        if employer_id is None:
            raise gone("errProjectGone", j=True)
        _q(conn, """INSERT INTO ledger(id, mode, kind, code, project_id, employer_id, created_by)
                    VALUES (:id, :m, 'client', :code, :p, :e, :u)""",
           id=next_id(conn, "cled"), m=mode, code=next_code(conn, mode, "CL"), p=project_id,
           e=employer_id, u=who.user)
    return read_snapshot(conn, mode)


def _entry_params(d: EntryIn) -> dict:
    return {"date": d.date, "reason": d.reason,
            "idr": to_cents(d.invoice_debit), "icr": to_cents(d.invoice_credit),
            "cdr": to_cents(d.cash_debit), "ccr": to_cents(d.cash_credit)}


def add_entry(conn: Connection, who: Caller, mode: str, ledger_id: str, data: EntryIn) -> dict:
    check_mode(mode)
    who.require_write()
    _required(data.date, "errEntryDate")
    if _one(conn, "SELECT id FROM ledger WHERE id=:id AND mode=:m", id=ledger_id, m=mode) is None:
        raise gone("errLedgerGone")
    _q(conn, f"""INSERT INTO entry(id, ledger_id, date, reason,
                                   invoice_debit_cents, invoice_credit_cents, cash_debit_cents,
                                   cash_credit_cents, created_by, updated_by, updated_at)
                 VALUES (:id, :l, :date, :reason, :idr, :icr, :cdr, :ccr, :u, :u, {NOW})""",
       id=next_id(conn, "ent"), l=ledger_id, u=who.user, **_entry_params(data))
    return read_snapshot(conn, mode)


def update_entry(conn: Connection, who: Caller, mode: str, id: str, data: EntryIn) -> dict:
    check_mode(mode)
    who.require_write()
    _required(data.date, "errEntryDate")
    # Scoped to the workspace through the ledger: an entry id alone would reach the other one.
    n = _q(conn, f"""UPDATE entry SET date=:date, reason=:reason, invoice_debit_cents=:idr,
                                      invoice_credit_cents=:icr, cash_debit_cents=:cdr,
                                      cash_credit_cents=:ccr, updated_by=:u, updated_at={NOW}
                      WHERE id=:id AND ledger_id IN (SELECT id FROM ledger WHERE mode=:m)""",
           id=id, m=mode, u=who.user, **_entry_params(data)).rowcount
    if n == 0:
        raise gone("errEntryGone")
    return read_snapshot(conn, mode)


def remove_entry(conn: Connection, who: Caller, mode: str, id: str) -> dict:
    check_mode(mode)
    who.require_write()
    _q(conn, "DELETE FROM entry WHERE id=:id AND ledger_id IN (SELECT id FROM ledger WHERE mode=:m)",
       id=id, m=mode)
    return read_snapshot(conn, mode)


# ── whole-workspace operations (admin only) ──────────────────────────────

def _clear(conn: Connection, mode: str) -> None:
    _q(conn, "DELETE FROM entry WHERE ledger_id IN (SELECT id FROM ledger WHERE mode=:m)", m=mode)
    for table in ("ledger", "commitment", "project", "partner", "client"):
        _q(conn, f"DELETE FROM {table} WHERE mode=:m", m=mode)


def reset_workspace(conn: Connection, who: Caller, mode: str) -> dict:
    """Wipes one workspace. The other is untouched."""
    check_mode(mode)
    who.require_admin()
    _clear(conn, mode)
    _q(conn, "DELETE FROM counter WHERE name LIKE 'code:' || :m || ':%'", m=mode)
    return read_snapshot(conn, mode)


def import_workspace(conn: Connection, who: Caller, mode: str, payload: SnapshotIn) -> dict:
    """Replaces a workspace with an exported file's contents.

    Every record gets a fresh id and every reference is mapped to it, so the
    relations survive and nothing collides. The desktop build kept the file's
    ids verbatim, which failed as soon as the other workspace held the same
    ones: ids are unique across both workspaces, and the sample data of both
    starts at `cli_1`. Codes (`PRJ-001`) are what people see and are kept, and
    the code counters move past them so the next new record continues the
    numbering.
    """
    check_mode(mode)
    who.require_admin()
    _clear(conn, mode)
    u = who.user
    ids: dict[str, str] = {}

    def mint(old: str, prefix: str) -> str:
        ids[old] = next_id(conn, prefix)
        return ids[old]

    def ref(old: str | None) -> str | None:
        # A reference the file does not resolve is kept as it is, and the foreign key refuses it.
        return ids.get(old, old) if old else old

    for c in payload.clients:
        _q(conn, f"""INSERT INTO client(id, mode, name, address, phone, email, afm, doy,
                                        created_by, updated_by, updated_at)
                     VALUES (:id, :m, :name, :address, :phone, :email, :afm, :doy, :u, :u, {NOW})""",
           id=mint(c.id, "cli"), m=mode, name=c.name, u=u, **_client_params(c))
    for p in payload.partners:
        _q(conn, f"""INSERT INTO partner(id, mode, name, category, address, phone, email, afm, doy,
                                         identity_no, created_by, updated_by, updated_at)
                     VALUES (:id, :m, :name, :category, :address, :phone, :email, :afm, :doy,
                             :identity_no, :u, :u, {NOW})""",
           id=mint(p.id, "par"), m=mode, name=p.name, u=u, **_partner_params(p))
    for p in payload.projects:
        params = _project_params(p) | {"employer_id": ref(p.employer_id)}
        _q(conn, f"""INSERT INTO project(id, mode, code, employer_id, title, location, period_start,
                                         period_end, agreed_invoice_cents, agreed_cash_cents, notes,
                                         created_by, updated_by, updated_at)
                     VALUES (:id, :m, :code, :employer_id, :title, :location, :period_start, :period_end,
                             :inv, :cash, :notes, :u, :u, {NOW})""",
           id=mint(p.id, "prj"), m=mode, code=p.code, title=p.title, u=u, **params)
    for c in payload.commitments:
        _q(conn, f"""INSERT INTO commitment(id, mode, code, project_id, employer_id, partner_id,
                                            type, scope, start_date, agreed_amount_cents,
                                            created_by, updated_by, updated_at)
                     VALUES (:id, :m, :code, :project_id, :employer_id, :partner_id,
                             :type, :scope, :start_date, :amount, :u, :u, {NOW})""",
           id=mint(c.id, "cmt"), m=mode, code=c.code, project_id=ref(c.project_id),
           employer_id=ref(c.employer_id), partner_id=ref(c.partner_id), type=c.type, scope=c.scope,
           start_date=c.start_date, amount=to_cents(c.agreed_amount), u=u)
    for kind, prefix, ledgers in (("client", "cled", payload.client_ledgers),
                                  ("partner", "pled", payload.partner_ledgers)):
        for l in ledgers:
            lid = mint(l.id, prefix)
            _q(conn, """INSERT INTO ledger(id, mode, kind, code, project_id, employer_id, commitment_id,
                                           created_by)
                        VALUES (:id, :m, :k, :code, :p, :e, :c, :u)""",
               id=lid, m=mode, k=kind, code=l.code, p=ref(l.project_id), e=ref(l.employer_id),
               c=ref(l.commitment_id), u=u)
            for e in l.entries:
                _q(conn, f"""INSERT INTO entry(id, ledger_id, date, reason, invoice_debit_cents,
                                               invoice_credit_cents, cash_debit_cents, cash_credit_cents,
                                               created_by, updated_by, updated_at)
                             VALUES (:id, :l, :date, :reason, :idr, :icr, :cdr, :ccr, :u, :u, {NOW})""",
                   id=mint(e.id, "ent"), l=lid, u=u, **_entry_params(e))

    # Code counters past every imported code, so the next new record continues the numbering.
    # The desktop build left these behind, and the next project was refused as a duplicate code.
    prefix = "SRV" if mode == "ypiresies" else "PRJ"
    for name, table, where in (
        (prefix, "project", ""),
        ("CMT", "commitment", ""),
        ("CL", "ledger", "AND kind = 'client'"),
        ("PL", "ledger", "AND kind = 'partner'"),
    ):
        high = _one(conn, f"""SELECT COALESCE(MAX(CAST(substr(code, length(:p) + 2) AS INTEGER)), 0)
                                FROM {table} WHERE mode = :m AND code LIKE :p || '-%' {where}""",
                    p=name, m=mode)
        _bump(conn, f"code:{mode}:{name}", high)
    return read_snapshot(conn, mode)


def _bump(conn: Connection, name: str, high: int) -> None:
    _q(conn, """INSERT INTO counter(name, value) VALUES (:n, :v)
                ON CONFLICT(name) DO UPDATE SET value = MAX(value, :v)""", n=name, v=high)

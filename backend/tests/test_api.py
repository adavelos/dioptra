"""The operations, through the HTTP API, as the frontend calls them."""

import base64

import pytest

from .conftest import ADMIN, EDITOR, OWNER, READER, STRANGER, Books, baseline

WIRE = {
    "clients": ("id", "name", "address", "phone", "email", "afm", "doy"),
    "partners": ("id", "name", "category", "address", "phone", "email", "afm", "doy"),
    "projects": ("id", "code", "employerId", "title", "location", "periodStart", "periodEnd",
                 "agreedInvoice", "agreedCash"),
    "commitments": ("id", "code", "projectId", "employerId", "partnerId", "type", "scope", "startDate",
                    "agreedAmount"),
}

# ── the baseline survives the round trip ─────────────────────────────────

def natural(ws: dict) -> dict:
    """A workspace with every id replaced by what people see: names and codes.

    An import mints fresh ids, so ids cannot be compared; every relation and
    every amount can, through the records' own names and codes.
    """
    name = {**{c["id"]: c["name"] for c in ws["clients"]}, **{p["id"]: p["name"] for p in ws["partners"]}}
    code = {x["id"]: x["code"] for k in ("projects", "commitments") for x in ws[k]}
    entries = lambda l: sorted(  # noqa: E731
        [e["date"], e["reason"], e["invoiceDebit"], e["invoiceCredit"], e["cashDebit"], e["cashCredit"]]
        for e in l["entries"])
    return {
        "clients": sorted([c[f] for f in WIRE["clients"][1:]] for c in ws["clients"]),
        "partners": sorted([p[f] for f in WIRE["partners"][1:]] for p in ws["partners"]),
        "projects": sorted([p["code"], name[p["employerId"]], *[p[f] for f in WIRE["projects"][3:]]]
                           for p in ws["projects"]),
        "commitments": sorted([c["code"], code[c["projectId"]], name[c["employerId"]], name[c["partnerId"]],
                               c["type"], c["scope"], c["startDate"], c["agreedAmount"]] for c in ws["commitments"]),
        "clientLedgers": sorted([l["code"], code[l["projectId"]], name[l["employerId"]], entries(l)]
                                for l in ws["clientLedgers"]),
        "partnerLedgers": sorted([l["code"], code[l["commitmentId"]], entries(l)] for l in ws["partnerLedgers"]),
    }


@pytest.mark.parametrize("mode", ["erga", "ypiresies"])
def test_the_baseline_workspace_round_trips_unchanged(client, mode):
    """Every relation and amount the frontend suites assert on comes back as it went in.
    store.js derives every figure from these, so equal records mean equal figures."""
    sent = baseline(mode)
    got = Books(client, mode).ok("PUT", "", sent)
    assert natural(got) == natural(sent)


def test_both_sample_workspaces_import_side_by_side(client):
    """Ids are unique across both workspaces and both samples start at cli_1: the import must
    not collide, and must not touch the other workspace."""
    erga = Books(client, "erga").ok("PUT", "", baseline("erga"))
    ypi = Books(client, "ypiresies").ok("PUT", "", baseline("ypiresies"))
    assert natural(Books(client, "erga").load()) == natural(erga) == natural(baseline("erga"))
    assert natural(ypi) == natural(baseline("ypiresies"))
    ids = [x["id"] for ws in (erga, ypi) for k in ("clients", "projects", "partners", "commitments") for x in ws[k]]
    assert len(ids) == len(set(ids))


def test_new_records_after_an_import_take_the_next_codes(client):
    """The desktop build left the code counters behind after an import, so the next project was
    refused as a duplicate PRJ-001. They now move past what came in."""
    b = Books(client)
    b.ok("PUT", "", baseline("erga"))
    some_client = b.load()["clients"][0]["id"]
    p = b.project("After import", some_client)
    assert p["code"] == "PRJ-006"
    ws = b.load()
    c, _ = b.commitment(p["id"], ws["partners"][0]["id"])
    assert c["code"] == "CMT-012"
    assert b.client_ledger(p["id"])["code"] == "CL-005"


# ── clients and partners ─────────────────────────────────────────────────

def test_a_client_needs_a_name_and_a_unique_one(books):
    assert books.refused("POST", "/clients", {"name": "  "}) == "A client needs a name."
    books.client("Aegean Hotels")
    assert books.refused("POST", "/clients", {"name": "aegean hotels"}) == "A client with this name already exists."


def test_names_are_unique_per_workspace_only(client):
    Books(client, "erga").client("Same")
    Books(client, "ypiresies").client("Same")


def test_a_client_with_projects_cannot_be_deleted(books):
    c = books.client("Aegean Hotels")
    books.project("Wing", c["id"])
    books.project("Lobby", c["id"])
    assert books.refused("DELETE", f"/clients/{c['id']}") == \
        "This client still has 2 projects. Remove or reassign them first."


def test_refusals_come_in_the_users_language(client):
    b = Books(client, "ypiresies", {"Accept-Language": "el"})
    c = b.client("Πελάτης")
    b.project("Μελέτη", c["id"])
    assert b.refused("DELETE", f"/clients/{c['id']}") == \
        "Αυτός ο πελάτης έχει ακόμα 1 υπηρεσία. Αφαιρέστε ή επανατοποθετήστε τα πρώτα."


def test_a_partner_on_a_commitment_cannot_be_deleted(books):
    c, p = books.client("C"), books.partner("P")
    prj = books.project("J", c["id"])
    books.commitment(prj["id"], p["id"], agreedAmount=1000)
    assert books.refused("DELETE", f"/partners/{p['id']}") == \
        "This partner is engaged on 1 commitment. Remove those first."


def test_updating_a_record_that_is_gone_is_a_404(books):
    assert books.refused("PUT", "/clients/cli_99", {"name": "X"}, status=404) == "That client no longer exists."


def test_blank_optional_text_is_stored_as_nothing(books):
    c = books.client("C", address="  ", phone="210")
    assert c["address"] is None and c["phone"] == "210"


# ── projects, commitments, ledgers, entries ──────────────────────────────

def test_project_codes_follow_the_workspace(client):
    erga, ypi = Books(client, "erga"), Books(client, "ypiresies")
    assert erga.project("J", erga.client("C")["id"])["code"] == "PRJ-001"
    assert ypi.project("S", ypi.client("C")["id"])["code"] == "SRV-001"


def test_a_project_checks_its_title_client_and_period(books):
    c = books.client("C")
    assert books.refused("POST", "/projects", {"title": "", "employerId": c["id"]}) == "A project needs a title."
    assert books.refused("POST", "/projects", {"title": "J", "employerId": "cli_404"}) == \
        "Pick a client, or create one."
    assert books.refused("POST", "/projects", {"title": "J", "employerId": c["id"],
                                               "periodStart": "2026-05", "periodEnd": "2026-04"}) == \
        "The last month falls before the first month."


def test_amounts_arrive_as_form_strings_and_are_kept_to_the_cent(books):
    c = books.client("C")
    p = books.project("J", c["id"], agreedInvoice="85000.10", agreedCash="")
    assert p["agreedInvoice"] == 85000.10 and p["agreedCash"] == 0
    assert books.refused("POST", "/projects", {"title": "K", "employerId": c["id"], "agreedCash": "abc"}) == \
        "That amount is not a number."


def test_each_commitment_brings_its_own_partner_ledger(books):
    c, p = books.client("C"), books.partner("P")
    prj = books.project("J", c["id"])
    a, la = books.commitment(prj["id"], p["id"], agreedAmount=26000, type="Purchase Order")
    b, lb = books.commitment(prj["id"], p["id"], agreedAmount=11500)
    assert (a["code"], b["code"]) == ("CMT-001", "CMT-002")
    assert (la["code"], lb["code"]) == ("PL-001", "PL-002")
    assert a["employerId"] == c["id"] and la["projectId"] == prj["id"]


def test_one_client_ledger_per_project(books):
    c = books.client("C")
    prj = books.project("J", c["id"])
    first = books.client_ledger(prj["id"])
    again = books.client_ledger(prj["id"])
    assert first["id"] == again["id"] and first["code"] == "CL-001"
    assert "commitmentId" not in first


def test_entries_are_added_changed_and_removed(books):
    c = books.client("C")
    prj = books.project("J", c["id"])
    ledger = books.client_ledger(prj["id"])
    assert books.refused("POST", f"/ledgers/{ledger['id']}/entries", {"date": ""}) == "An entry needs a date."
    ws = books.ok("POST", f"/ledgers/{ledger['id']}/entries",
                  {"date": "2026-03-15", "reason": "Claim", "invoiceDebit": "28000", "cashDebit": 4000})
    e = ws["clientLedgers"][0]["entries"][0]
    assert (e["invoiceDebit"], e["cashDebit"], e["invoiceCredit"]) == (28000, 4000, 0)
    ws = books.ok("PUT", f"/entries/{e['id']}", {"date": "2026-03-16", "reason": "Claim", "invoiceDebit": 27999.99})
    assert ws["clientLedgers"][0]["entries"][0]["invoiceDebit"] == 27999.99
    ws = books.ok("DELETE", f"/entries/{e['id']}")
    assert ws["clientLedgers"][0]["entries"] == []


def test_an_entry_cannot_be_reached_from_the_other_workspace(client):
    erga, ypi = Books(client, "erga"), Books(client, "ypiresies")
    prj = erga.project("J", erga.client("C")["id"])
    ledger = erga.client_ledger(prj["id"])
    eid = erga.ok("POST", f"/ledgers/{ledger['id']}/entries", {"date": "2026-01-01"})["clientLedgers"][0]["entries"][0]["id"]
    ypi.refused("PUT", f"/entries/{eid}", {"date": "2026-01-02"}, status=404)
    ypi.ok("DELETE", f"/entries/{eid}")
    assert erga.load()["clientLedgers"][0]["entries"][0]["date"] == "2026-01-01"


def test_deleting_a_project_takes_everything_underneath(books):
    c, p = books.client("C"), books.partner("P")
    prj = books.project("J", c["id"])
    _, pl = books.commitment(prj["id"], p["id"])
    cl = books.client_ledger(prj["id"])
    books.ok("POST", f"/ledgers/{pl['id']}/entries", {"date": "2026-01-01", "invoiceCredit": 10})
    books.ok("POST", f"/ledgers/{cl['id']}/entries", {"date": "2026-01-01", "invoiceDebit": 10})
    ws = books.ok("DELETE", f"/projects/{prj['id']}")
    assert ws["projects"] == ws["commitments"] == ws["clientLedgers"] == ws["partnerLedgers"] == []
    assert len(ws["clients"]) == 1 and len(ws["partners"]) == 1


def test_unknown_workspace(books):
    books.mode = "bogus"
    assert books.refused("GET", status=404) == "Unknown workspace."


# ── who did it ───────────────────────────────────────────────────────────

def test_every_write_records_who_made_it(client):
    c = Books(client, headers=ADMIN).client("C")
    assert c["createdBy"] == "takis"
    ws = Books(client, headers=EDITOR).ok("PUT", f"/clients/{c['id']}", {"name": "C2"})
    assert ws["clients"][0]["createdBy"] == "takis" and ws["clients"][0]["updatedBy"] == "eleni"


# ── roles ────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("headers, role", [(ADMIN, "admin"), (OWNER, "admin"), (EDITOR, "editor"), (READER, "reader")])
def test_the_role_comes_from_the_login_groups(client, headers, role):
    me = client.get("/api/me", headers=headers).json()
    assert (me["role"], me["signedIn"]) == (role, True)


def test_without_identity_headers_the_caller_is_the_local_admin(client):
    """No login in front, so nothing to sign out of: the screens offer no Sign out."""
    me = client.get("/api/me").json()
    assert (me["user"], me["role"], me["build"], me["signedIn"]) == ("local", "admin", "2.0.0-test", False)


def test_an_account_without_a_dioptra_group_is_refused(client):
    r = client.get("/api/workspaces/erga", headers=STRANGER)
    assert r.status_code == 403 and r.json()["detail"] == "This account has no access to Dioptra."


def test_a_reader_sees_everything_and_changes_nothing(client):
    Books(client, headers=ADMIN).client("C")
    reader = Books(client, headers=READER)
    assert [c["name"] for c in reader.load()["clients"]] == ["C"]
    assert reader.refused("POST", "/clients", {"name": "D"}, status=403) == \
        "This account is read-only: changes are not allowed."
    reader.refused("DELETE", "/clients/cli_1", status=403)


def test_an_editor_keeps_the_books_but_cannot_replace_them(client):
    editor = Books(client, headers=EDITOR)
    editor.client("C")
    assert editor.refused("POST", "/reset", status=403) == "Only an administrator can do that."
    editor.refused("PUT", "", baseline("erga"), status=403)
    assert client.get("/api/backup", headers=EDITOR).status_code == 403


def test_an_admin_can_reset_one_workspace_and_leave_the_other(client):
    erga, ypi = Books(client, "erga", ADMIN), Books(client, "ypiresies", ADMIN)
    erga.project("J", erga.client("C")["id"])
    ypi.client("Kept")
    assert erga.ok("POST", "/reset")["clients"] == []
    assert [c["name"] for c in ypi.load()["clients"]] == ["Kept"]
    assert erga.project("J", erga.client("C")["id"])["code"] == "PRJ-001"


def test_an_admin_downloads_a_backup(client):
    Books(client, headers=ADMIN).client("C")
    r = client.get("/api/backup", headers=ADMIN)
    assert r.status_code == 200 and r.content[:16] == b"SQLite format 3\x00"


# ── feedback ─────────────────────────────────────────────────────────────

PNG = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\x00" * 32).decode()


def test_any_role_can_send_feedback_with_screenshots(client):
    r = client.post("/api/feedback", headers=READER, json={
        "message": "The total looks wrong", "context": "/client-ledgers", "mode": "erga",
        "attachments": [{"contentType": "image/png", "data": PNG}] * 2})
    assert r.status_code == 200 and r.json() == {"id": 1}

    from dioptra.feedback import export
    with client.app.state.engine.begin() as conn:
        item = export(conn)["items"][0]
    assert (item["author"], item["role"], item["context"], item["mode"], item["build"]) == \
        ("logistis", "reader", "/client-ledgers", "erga", "2.0.0-test")
    assert item["at"].endswith("Z")
    assert [a["position"] for a in item["attachments"]] == [1, 2]
    assert item["attachments"][0]["data"] == PNG


def test_feedback_needs_a_message_and_at_most_five_images(client):
    post = lambda body: client.post("/api/feedback", json=body)  # noqa: E731
    assert post({"message": "  "}).json()["detail"] == "Write a message first."
    assert post({"message": "x", "attachments": [{"contentType": "image/png", "data": PNG}] * 6}).json()["detail"] \
        == "At most 5 screenshots."
    assert post({"message": "x", "attachments": [{"contentType": "text/html", "data": PNG}]}).status_code == 422
    assert post({"message": "x", "attachments": [{"contentType": "image/png", "data": "not base64!"}]}).status_code == 422


def test_feedback_ids_are_never_reused(client):
    for _ in range(2):
        client.post("/api/feedback", json={"message": "x"})
    with client.app.state.engine.begin() as conn:
        from sqlalchemy import text
        conn.execute(text("DELETE FROM feedback WHERE id = 2"))
    assert client.post("/api/feedback", json={"message": "y"}).json() == {"id": 3}


def test_the_export_command_prints_every_item(client, settings, capsys):
    client.post("/api/feedback", json={"message": "hello"})
    from dioptra.feedback import main
    assert main(["export", "--db", str(settings.db_path)]) == 0
    import json
    assert json.loads(capsys.readouterr().out)["items"][0]["message"] == "hello"

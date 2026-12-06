"""Money conversion and the database layer, carried over from the desktop build's Rust tests."""

import sqlite3

import pytest
from sqlalchemy import text

from dioptra.db import MIGRATIONS, backup_to, make_engine, next_code, next_id
from dioptra.errors import from_integrity
from dioptra.money import to_cents, to_euros


# ── money ────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("euros", [0.0, 1.0, 0.01, 85_000.0, 12_345.67, 97_000.5, -2_500.0])
def test_euros_survive_the_round_trip(euros):
    assert to_euros(to_cents(euros)) == euros


def test_conversion_is_to_whole_cents():
    assert to_cents(0.0) == 0
    assert to_cents(1.0) == 100
    assert to_cents(85_000.0) == 8_500_000
    assert to_cents(12_345.67) == 1_234_567
    assert to_euros(1_234_567) == 12_345.67


def test_sub_cent_amounts_round_rather_than_truncate():
    assert to_cents(0.005) == 1
    assert to_cents(0.004) == 0
    assert to_cents(-0.005) == -1, "rounding must be symmetric about zero"


def test_a_midpoint_binary_cannot_represent_rounds_down():
    """Documented, not desired: 1.005 sits a hair below the midpoint in binary. Same as the Rust build."""
    assert to_cents(1.005) == 100


def test_large_sums_keep_every_cent():
    assert to_cents(9_999_999.99) == 999_999_999
    assert to_euros(999_999_999) == 9_999_999.99


def test_negative_balances_convert_like_positive_ones():
    assert to_cents(-2_500.75) == -250_075
    assert to_euros(-250_075) == -2_500.75


# ── migrations and sequences ─────────────────────────────────────────────

@pytest.fixture
def engine(tmp_path):
    e = make_engine(tmp_path / "t.sqlite3")
    yield e
    e.dispose()


def test_migrations_bring_a_fresh_database_to_the_latest_version(engine):
    with engine.begin() as c:
        assert c.execute(text("PRAGMA user_version")).scalar_one() == MIGRATIONS[-1][0]


def test_migrating_an_up_to_date_database_is_a_no_op(tmp_path):
    path = tmp_path / "t.sqlite3"
    e = make_engine(path)
    with e.begin() as c:
        c.execute(text("INSERT INTO client(id, mode, name) VALUES ('cli_1','erga','Kept')"))
    e.dispose()
    e = make_engine(path)
    with e.begin() as c:
        assert c.execute(text("SELECT name FROM client")).scalar_one() == "Kept"
    e.dispose()


def test_a_desktop_database_upgrades_in_place(tmp_path):
    """A database that only went through 001 (the desktop build) keeps its rows and gains the rest."""
    from importlib import resources
    path = tmp_path / "desktop.sqlite"
    raw = sqlite3.connect(path)
    raw.executescript(resources.files("dioptra.migrations").joinpath("001_init.sql").read_text()
                      + "PRAGMA user_version = 1;"
                      + "INSERT INTO client(id, mode, name) VALUES ('cli_1','erga','Old');")
    raw.close()
    e = make_engine(path)
    with e.begin() as c:
        row = c.execute(text("SELECT name, updated_at FROM client")).one()
        assert row.name == "Old" and row.updated_at is not None
        assert c.execute(text("SELECT COUNT(*) FROM feedback")).scalar_one() == 0
    e.dispose()


def test_migration_versions_ascend():
    versions = [v for v, _ in MIGRATIONS]
    assert versions == sorted(versions) and len(set(versions)) == len(versions)


def test_sequences_start_at_one_and_are_independent(engine):
    with engine.begin() as c:
        assert next_id(c, "cli") == "cli_1"
        assert next_id(c, "cli") == "cli_2"
        assert next_id(c, "prj") == "prj_1"


def test_ids_are_never_reissued_after_a_delete(engine):
    with engine.begin() as c:
        next_id(c, "cli")
        c.execute(text("DELETE FROM client"))
        assert next_id(c, "cli") == "cli_2"


def test_codes_are_padded_and_numbered_per_workspace(engine):
    with engine.begin() as c:
        assert next_code(c, "erga", "PRJ") == "PRJ-001"
        assert next_code(c, "erga", "PRJ") == "PRJ-002"
        assert next_code(c, "ypiresies", "PRJ") == "PRJ-001"


def test_codes_keep_counting_past_999(engine):
    with engine.begin() as c:
        c.execute(text("INSERT INTO counter(name, value) VALUES ('code:erga:CMT', 999)"))
        assert next_code(c, "erga", "CMT") == "CMT-1000"


def test_a_backup_is_a_readable_database_holding_the_same_rows(engine, tmp_path):
    with engine.begin() as c:
        c.execute(text("INSERT INTO client(id, mode, name) VALUES ('cli_1','erga','Backed up')"))
    dest = tmp_path / "copy" / "b.sqlite3"
    backup_to(engine, dest)
    raw = sqlite3.connect(dest)
    assert raw.execute("SELECT name FROM client").fetchone()[0] == "Backed up"
    assert raw.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    raw.close()


# ── constraint names in plain words ──────────────────────────────────────

def refusal(engine, setup: list[str], offending: str) -> str:
    """Goes through real SQLite: the mapping matches on text SQLite produces."""
    with engine.begin() as c:
        for s in setup:
            c.execute(text(s))
    try:
        with engine.begin() as c:
            c.execute(text(offending))
    except Exception as err:  # noqa: BLE001
        return from_integrity(err).message("en")
    raise AssertionError("the statement was accepted")


CLIENT = "INSERT INTO client(id, mode, name) VALUES ('cli_1','erga','Aegean Hotels')"
PARTNER = "INSERT INTO partner(id, mode, name) VALUES ('par_1','erga','Betonex')"
PROJECT = "INSERT INTO project(id, mode, code, employer_id, title) VALUES ('prj_1','erga','PRJ-001','cli_1','Block A')"


def test_a_duplicate_client_name_is_named_in_plain_words(engine):
    assert refusal(engine, [CLIENT], "INSERT INTO client(id, mode, name) VALUES ('cli_2','erga','aegean hotels')") \
        == "A client with this name already exists."


def test_a_duplicate_partner_name_is_named_in_plain_words(engine):
    assert refusal(engine, [PARTNER], "INSERT INTO partner(id, mode, name) VALUES ('par_2','erga','BETONEX')") \
        == "A partner with this name already exists."


def test_a_record_still_referenced_is_named_in_plain_words(engine):
    assert refusal(engine, [CLIENT, PROJECT], "DELETE FROM client WHERE id = 'cli_1'") \
        == "That record is still referenced by something else."


def test_a_second_ledger_for_the_same_owner_is_named_in_plain_words(engine):
    """The desktop build's known gap (raw SQLite text), closed here."""
    ledger = ("INSERT INTO ledger(id, mode, kind, code, project_id, employer_id) "
              "VALUES ('{id}','erga','client','{code}','prj_1','cli_1')")
    assert refusal(engine, [CLIENT, PROJECT, ledger.format(id="cled_1", code="CL-001")],
                   ledger.format(id="cled_2", code="CL-002")) == "This project already has a client ledger."


def test_an_unmapped_constraint_falls_through_to_the_raw_message(engine):
    msg = refusal(engine, [], "INSERT INTO client(id, mode, name) VALUES ('cli_9','bogus','X')")
    assert "CHECK constraint failed" in msg

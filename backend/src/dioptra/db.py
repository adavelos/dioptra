"""Connection, migrations, id minting.

SQLAlchemy 2 Core with the schema's own SQL: the queries are the desktop
build's, carried over statement for statement, so the numbers cannot move.

Several people may write at once now. Every request runs in one transaction
that starts with BEGIN IMMEDIATE, so a write takes SQLite's write lock before
it reads the counters it is about to bump, and two requests never mint the
same id. The books are small; serialising requests costs nothing visible.
"""

from importlib import resources
from pathlib import Path

from sqlalchemy import Connection, Engine, create_engine, event, text
from sqlalchemy.pool import StaticPool

# Applied in order; `user_version` records how far a database has come.
# Append to this list; never edit or reorder a migration that has shipped.
MIGRATIONS = [
    (1, "001_init.sql"),
    (2, "002_audit.sql"),
    (3, "003_feedback.sql"),
]


def make_engine(path: Path | str) -> Engine:
    memory = str(path) == ":memory:"
    if not memory:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(
        "sqlite://" if memory else f"sqlite:///{path}",
        # One connection for an in-memory database, or every checkout would see an empty one.
        **({"poolclass": StaticPool, "connect_args": {"check_same_thread": False}} if memory else {}),
    )

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_conn, _record):
        # pysqlite's own transaction handling is off, so BEGIN below is the only one.
        dbapi_conn.isolation_level = None
        cur = dbapi_conn.cursor()
        if not memory:
            cur.execute("PRAGMA journal_mode = WAL")
        cur.execute("PRAGMA foreign_keys = ON")
        cur.execute("PRAGMA busy_timeout = 5000")
        cur.close()

    @event.listens_for(engine, "begin")
    def _on_begin(conn):
        conn.exec_driver_sql("BEGIN IMMEDIATE")

    migrate(engine)
    return engine


def migrate(engine: Engine) -> None:
    raw = engine.raw_connection()
    try:
        cur = raw.cursor()
        version = cur.execute("PRAGMA user_version").fetchone()[0]
        for target, name in MIGRATIONS:
            if target > version:
                sql = resources.files("dioptra.migrations").joinpath(name).read_text(encoding="utf-8")
                cur.executescript(f"BEGIN; {sql}\nPRAGMA user_version = {target}; COMMIT;")
                version = target
        cur.close()
    finally:
        raw.close()


def next_seq(conn: Connection, name: str) -> int:
    """Next value of a named sequence. Counting rows instead would reissue an id after a delete."""
    conn.execute(
        text("INSERT INTO counter(name, value) VALUES (:n, 1) "
             "ON CONFLICT(name) DO UPDATE SET value = value + 1"),
        {"n": name},
    )
    return conn.execute(text("SELECT value FROM counter WHERE name = :n"), {"n": name}).scalar_one()


def next_id(conn: Connection, prefix: str) -> str:
    """`cli_7`, `prj_12`: the id format the frontend already uses."""
    return f"{prefix}_{next_seq(conn, prefix)}"


def next_code(conn: Connection, mode: str, prefix: str) -> str:
    """`PRJ-001`, `CMT-014`: the code the user sees, numbered per workspace."""
    return f"{prefix}-{next_seq(conn, f'code:{mode}:{prefix}'):03d}"


def backup_to(engine: Engine, dest: Path) -> None:
    """A consistent copy while the app runs. Under WAL a plain file copy can miss committed data."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    raw = engine.raw_connection()
    try:
        raw.cursor().execute("VACUUM INTO ?", (str(dest),))
    finally:
        raw.close()

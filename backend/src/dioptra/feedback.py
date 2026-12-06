"""The Feedback box: storing what users send, and reading it back out for triage.

Triage happens outside the application (docs/feedback-process.md). On the
server, `make.sh feedback pull` runs `dioptra-feedback export` inside the
container over SSH: read only, one JSON document on stdout with every item and
its screenshots (base64). Nothing here changes or deletes an item: the id is
the item's key for life.
"""

import argparse
import base64
import binascii
import json
import sys

from sqlalchemy import Connection, text

from .errors import Refusal
from .models import FeedbackIn
from .security import Caller

MAX_ATTACHMENTS = 5
MAX_ATTACHMENT_MB = 5
MAX_MESSAGE = 10_000
IMAGE_TYPES = ("image/png", "image/jpeg", "image/webp", "image/gif")


def submit(conn: Connection, who: Caller, data: FeedbackIn, build: str) -> dict:
    """Any role may send feedback, readers included."""
    message = (data.message or "").strip()
    if not message:
        raise Refusal("errFeedbackEmpty")
    if len(data.attachments) > MAX_ATTACHMENTS:
        raise Refusal("errFeedbackTooMany", n=MAX_ATTACHMENTS)
    files = []
    for a in data.attachments:
        try:
            raw = base64.b64decode(a.data, validate=True)
        except (binascii.Error, ValueError):
            raise Refusal("errFeedbackImage", mb=MAX_ATTACHMENT_MB) from None
        if a.content_type not in IMAGE_TYPES or not raw or len(raw) > MAX_ATTACHMENT_MB * 1024 * 1024:
            raise Refusal("errFeedbackImage", mb=MAX_ATTACHMENT_MB)
        files.append((a.content_type, raw))

    mode = data.mode if data.mode in ("erga", "ypiresies") else None
    fid = conn.execute(
        text("""INSERT INTO feedback(at, author, role, context, mode, build, message)
                VALUES (strftime('%Y-%m-%dT%H:%M:%SZ','now'), :author, :role, :context, :mode, :build, :message)
                RETURNING id"""),
        # The build is the server's own: the code that stored the item is the code to read.
        {"author": who.user, "role": who.role, "context": (data.context or "")[:500] or None,
         "mode": mode, "build": build, "message": message[:MAX_MESSAGE]},
    ).scalar_one()
    for position, (content_type, raw) in enumerate(files, start=1):
        conn.execute(
            text("""INSERT INTO feedback_attachment(feedback_id, position, content_type, data)
                    VALUES (:f, :p, :t, :d)"""),
            {"f": fid, "p": position, "t": content_type, "d": raw},
        )
    return {"id": fid}


def export(conn: Connection) -> dict:
    """Every item with its screenshots, in id order, for `make.sh feedback pull`."""
    items = []
    for r in conn.execute(text("SELECT id, at, author, role, context, mode, build, message FROM feedback ORDER BY id")):
        attachments = [
            {"position": a.position, "contentType": a.content_type,
             "data": base64.b64encode(a.data).decode("ascii")}
            for a in conn.execute(
                text("SELECT position, content_type, data FROM feedback_attachment "
                     "WHERE feedback_id = :f ORDER BY position"), {"f": r.id})
        ]
        items.append({"id": r.id, "at": r.at, "author": r.author, "role": r.role, "context": r.context,
                      "mode": r.mode, "build": r.build, "message": r.message, "attachments": attachments})
    return {"items": items}


def main(argv: list[str] | None = None) -> int:
    """`dioptra-feedback export`: read only, JSON on stdout."""
    from .config import get_settings
    from .db import make_engine

    parser = argparse.ArgumentParser(prog="dioptra-feedback")
    parser.add_argument("action", choices=["export"])
    parser.add_argument("--db", help="database path (default: DIOPTRA_DB_PATH)")
    args = parser.parse_args(argv)
    engine = make_engine(args.db or get_settings().db_path)
    with engine.begin() as conn:
        json.dump(export(conn), sys.stdout, ensure_ascii=False)
    sys.stdout.write("\n")
    engine.dispose()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

"""REST API. One route per operation `store.js` performs; every change answers with the workspace.

Routes are relative to the application root (the gateway strips `/dioptra/`).
"""

from collections.abc import Callable
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.responses import Response
from sqlalchemy.exc import IntegrityError

from . import feedback, service
from .db import backup_to
from .errors import from_integrity
from .models import ClientIn, CommitmentIn, EntryIn, FeedbackIn, PartnerIn, ProjectIn, SnapshotIn
from .security import Caller, caller_from_headers

router = APIRouter(prefix="/api")


def get_caller(request: Request) -> Caller:
    return caller_from_headers(request.headers, request.app.state.settings.local_user)


Who = Annotated[Caller, Depends(get_caller)]


class Tx:
    """One transaction per request, committed before the response is built.

    Done in the handler rather than as a yield dependency, so a commit is never
    still pending when the answer has already gone out.
    """

    def __init__(self, request: Request):
        self.engine = request.app.state.engine

    def __call__(self, fn: Callable, *args):
        try:
            with self.engine.begin() as conn:
                return fn(conn, *args)
        except IntegrityError as err:
            raise from_integrity(err) from None


Run = Annotated[Tx, Depends(Tx)]


@router.get("/me")
def me(request: Request, who: Who):
    # signedIn: the gateway named the caller, so there is a login session to sign out of.
    return {"user": who.user, "role": who.role, "canWrite": who.can_write, "isAdmin": who.is_admin,
            "signedIn": bool((request.headers.get("remote-user") or "").strip()),
            "build": request.app.state.settings.build, "dev": request.app.state.settings.is_dev}


# ── workspace ────────────────────────────────────────────────────────────

@router.get("/workspaces/{mode}")
def load_workspace(mode: str, _who: Who, run: Run):
    return run(service.load_workspace, mode)


@router.post("/workspaces/{mode}/reset")
def reset_workspace(mode: str, who: Who, run: Run):
    return run(service.reset_workspace, who, mode)


@router.put("/workspaces/{mode}")
def import_workspace(mode: str, payload: SnapshotIn, who: Who, run: Run):
    return run(service.import_workspace, who, mode, payload)


# ── records ──────────────────────────────────────────────────────────────

@router.post("/workspaces/{mode}/clients")
def create_client(mode: str, data: ClientIn, who: Who, run: Run):
    return run(service.create_client, who, mode, data)


@router.put("/workspaces/{mode}/clients/{id}")
def update_client(mode: str, id: str, data: ClientIn, who: Who, run: Run):
    return run(service.update_client, who, mode, id, data)


@router.delete("/workspaces/{mode}/clients/{id}")
def delete_client(mode: str, id: str, who: Who, run: Run):
    return run(service.delete_client, who, mode, id)


@router.post("/workspaces/{mode}/partners")
def create_partner(mode: str, data: PartnerIn, who: Who, run: Run):
    return run(service.create_partner, who, mode, data)


@router.put("/workspaces/{mode}/partners/{id}")
def update_partner(mode: str, id: str, data: PartnerIn, who: Who, run: Run):
    return run(service.update_partner, who, mode, id, data)


@router.delete("/workspaces/{mode}/partners/{id}")
def delete_partner(mode: str, id: str, who: Who, run: Run):
    return run(service.delete_partner, who, mode, id)


@router.post("/workspaces/{mode}/projects")
def create_project(mode: str, data: ProjectIn, who: Who, run: Run):
    return run(service.create_project, who, mode, data)


@router.put("/workspaces/{mode}/projects/{id}")
def update_project(mode: str, id: str, data: ProjectIn, who: Who, run: Run):
    return run(service.update_project, who, mode, id, data)


@router.delete("/workspaces/{mode}/projects/{id}")
def delete_project(mode: str, id: str, who: Who, run: Run):
    return run(service.delete_project, who, mode, id)


@router.post("/workspaces/{mode}/projects/{id}/client-ledger")
def ensure_client_ledger(mode: str, id: str, who: Who, run: Run):
    return run(service.ensure_client_ledger, who, mode, id)


@router.post("/workspaces/{mode}/commitments")
def create_commitment(mode: str, data: CommitmentIn, who: Who, run: Run):
    return run(service.create_commitment, who, mode, data)


@router.put("/workspaces/{mode}/commitments/{id}")
def update_commitment(mode: str, id: str, data: CommitmentIn, who: Who, run: Run):
    return run(service.update_commitment, who, mode, id, data)


@router.delete("/workspaces/{mode}/commitments/{id}")
def delete_commitment(mode: str, id: str, who: Who, run: Run):
    return run(service.delete_commitment, who, mode, id)


@router.post("/workspaces/{mode}/ledgers/{ledger_id}/entries")
def add_entry(mode: str, ledger_id: str, data: EntryIn, who: Who, run: Run):
    return run(service.add_entry, who, mode, ledger_id, data)


@router.put("/workspaces/{mode}/entries/{id}")
def update_entry(mode: str, id: str, data: EntryIn, who: Who, run: Run):
    return run(service.update_entry, who, mode, id, data)


@router.delete("/workspaces/{mode}/entries/{id}")
def remove_entry(mode: str, id: str, who: Who, run: Run):
    return run(service.remove_entry, who, mode, id)


# ── feedback and backup ──────────────────────────────────────────────────

@router.post("/feedback")
def submit_feedback(request: Request, data: FeedbackIn, who: Who, run: Run):
    return run(feedback.submit, who, data, request.app.state.settings.build)


@router.get("/backup")
def backup(request: Request, who: Who):
    """The whole database as one file, consistent while the app runs. Admin only."""
    who.require_admin()
    with TemporaryDirectory() as tmp:
        dest = Path(tmp) / "dioptra.sqlite3"
        backup_to(request.app.state.engine, dest)
        body = dest.read_bytes()
    name = f"dioptra-backup-{date.today().isoformat()}.sqlite3"
    return Response(body, media_type="application/vnd.sqlite3",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})

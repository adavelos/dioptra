import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from dioptra.app import create_app
from dioptra.config import Settings

# The checked-in workspaces both frontend suites read; the backend reads them too.
BASELINE = Path(__file__).resolve().parents[2] / "frontend" / "tests" / "baseline"


def baseline(mode: str) -> dict:
    return json.loads((BASELINE / f"{mode}.workspace.json").read_text(encoding="utf-8"))


def as_user(user: str, groups: str) -> dict:
    """The identity headers the gateway forwards after the Authelia login."""
    return {"Remote-User": user, "Remote-Groups": groups}


ADMIN = as_user("takis", "dioptra-admins")
EDITOR = as_user("eleni", "dioptra-editors")
READER = as_user("logistis", "dioptra-readers")
OWNER = as_user("adavelos", "owners")
STRANGER = as_user("someone", "resops-readers")


@pytest.fixture
def settings(tmp_path) -> Settings:
    return Settings(db_path=tmp_path / "dioptra.sqlite3", static_dir=tmp_path / "no-ui", build="2.0.0-test")


@pytest.fixture
def client(settings) -> TestClient:
    with TestClient(create_app(settings)) as c:
        yield c


class Books:
    """Small helpers over the API, so a test reads as what the user does."""

    def __init__(self, client: TestClient, mode: str = "erga", headers: dict | None = None):
        self.c, self.mode, self.h = client, mode, headers or {}

    def url(self, path: str = "") -> str:
        return f"/api/workspaces/{self.mode}{path}"

    def ok(self, method: str, path: str = "", json=None) -> dict:
        r = self.c.request(method, self.url(path), json=json, headers=self.h)
        assert r.status_code == 200, r.text
        return r.json()

    def refused(self, method: str, path: str = "", json=None, status: int = 422) -> str:
        r = self.c.request(method, self.url(path), json=json, headers=self.h)
        assert r.status_code == status, r.text
        return r.json()["detail"]

    def load(self) -> dict:
        return self.ok("GET")

    def client(self, name: str, **kw) -> dict:
        ws = self.ok("POST", "/clients", {"name": name, **kw})
        return next(c for c in ws["clients"] if c["name"] == name)

    def partner(self, name: str, **kw) -> dict:
        ws = self.ok("POST", "/partners", {"name": name, **kw})
        return next(p for p in ws["partners"] if p["name"] == name)

    def project(self, title: str, employer_id: str, **kw) -> dict:
        ws = self.ok("POST", "/projects", {"title": title, "employerId": employer_id, **kw})
        return next(p for p in ws["projects"] if p["title"] == title)

    def commitment(self, project_id: str, partner_id: str, **kw) -> tuple[dict, dict]:
        ws = self.ok("POST", "/commitments", {"projectId": project_id, "partnerId": partner_id, **kw})
        c = ws["commitments"][-1]
        ledger = next(l for l in ws["partnerLedgers"] if l["commitmentId"] == c["id"])
        return c, ledger

    def client_ledger(self, project_id: str) -> dict:
        ws = self.ok("POST", f"/projects/{project_id}/client-ledger")
        return next(l for l in ws["clientLedgers"] if l["projectId"] == project_id)


@pytest.fixture
def books(client) -> Books:
    return Books(client)

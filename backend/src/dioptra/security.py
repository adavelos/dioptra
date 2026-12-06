"""Who is asking, and what their role lets them do.

Dioptra has no login of its own. The gateway puts it behind the shared
Authelia login and forwards who is signed in: `Remote-User` (the username) and
`Remote-Groups` (comma-separated). The gateway drops any copy of these headers
sent by a client, so the backend must only be reachable through the gateway or
on 127.0.0.1 / the Docker network.

There is one set of books, the practice's. The role comes from the groups:

    admin   owners or dioptra-admins   everything
    editor  dioptra-editors            read and change the books
    reader  dioptra-readers            read only

A signed-in account in none of these groups is refused outright; Authelia's
access rule should have stopped it first, so this is the second check. A
request with no identity at all (local development, the direct port) is an
admin named after `DIOPTRA_LOCAL_USER`, as ResOps treats it.

Any role may send feedback. Destroying or replacing a whole workspace is admin
only, as the desktop build kept it DEV only.
"""

from dataclasses import dataclass

from .errors import Refusal

ADMIN, EDITOR, READER = "admin", "editor", "reader"

# The one place a role is tied to a login group. make.sh's account tool mirrors this map.
GROUP_ROLES = (
    ("owners", ADMIN),
    ("dioptra-admins", ADMIN),
    ("dioptra-editors", EDITOR),
    ("dioptra-readers", READER),
)


@dataclass(frozen=True)
class Caller:
    user: str
    role: str

    @property
    def can_write(self) -> bool:
        return self.role in (ADMIN, EDITOR)

    @property
    def is_admin(self) -> bool:
        return self.role == ADMIN

    def require_write(self) -> None:
        if not self.can_write:
            raise Refusal("readOnly", status=403)

    def require_admin(self) -> None:
        if not self.is_admin:
            raise Refusal("adminOnly", status=403)


def caller_from_headers(headers, local_user: str) -> Caller:
    user = (headers.get("remote-user") or "").strip()
    if not user:
        return Caller(user=local_user, role=ADMIN)
    groups = {g.strip() for g in (headers.get("remote-groups") or "").split(",") if g.strip()}
    for group, role in GROUP_ROLES:  # strongest first
        if group in groups:
            return Caller(user=user, role=role)
    raise Refusal("noAccess", status=403)

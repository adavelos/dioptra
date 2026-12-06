"""Wire types.

The exact shapes `store.js` passes around, so the frontend needs no reshaping
on either side of the call. Field names are camelCase on the wire (`employerId`,
not `employer_id`); keep them that way. Money crosses in euros and is stored as
integer cents (see `money`).
"""

from typing import Annotated, Any

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field
from pydantic.alias_generators import to_camel

from .errors import Refusal


def _euros(v: Any) -> float:
    """A form sends strings; an empty box means nothing was entered, so zero."""
    if v is None or v == "":
        return 0.0
    try:
        n = float(v)
    except (TypeError, ValueError):
        raise Refusal("errAmount") from None
    if n != n or n in (float("inf"), float("-inf")):
        raise Refusal("errAmount")
    return n


def _text(v: Any) -> str | None:
    """Blank optional text is stored as NULL, not as an empty string."""
    if v is None:
        return None
    s = str(v)
    return s if s.strip() else None


Euros = Annotated[float, BeforeValidator(_euros)]
Text = Annotated[str | None, BeforeValidator(_text)]


class Wire(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")


class ClientIn(Wire):
    id: str = ""
    name: str = ""
    address: Text = None
    phone: Text = None
    email: Text = None
    afm: Text = None
    doy: Text = None


class PartnerIn(Wire):
    id: str = ""
    name: str = ""
    category: Text = None
    address: Text = None
    phone: Text = None
    email: Text = None
    afm: Text = None
    doy: Text = None
    identity_no: Text = None


class ProjectIn(Wire):
    id: str = ""
    code: str = ""
    employer_id: str = ""
    title: str = ""
    location: Text = None
    period_start: Text = None
    period_end: Text = None
    agreed_invoice: Euros = 0.0
    agreed_cash: Euros = 0.0
    notes: Text = None


class CommitmentIn(Wire):
    id: str = ""
    code: str = ""
    project_id: str = ""
    employer_id: str = ""
    partner_id: str = ""
    type: Text = None
    scope: Text = None
    start_date: Text = None
    agreed_amount: Euros = 0.0


class EntryIn(Wire):
    id: str = ""
    date: str = ""
    reason: Text = None
    invoice_debit: Euros = 0.0
    invoice_credit: Euros = 0.0
    cash_debit: Euros = 0.0
    cash_credit: Euros = 0.0


class LedgerIn(Wire):
    id: str = ""
    code: str = ""
    project_id: str | None = None
    employer_id: str | None = None
    commitment_id: str | None = None
    entries: list[EntryIn] = Field(default_factory=list)


class SnapshotIn(Wire):
    """An exported workspace, as `Store.serialize()` writes it."""
    mode: str | None = None
    clients: list[ClientIn] = Field(default_factory=list)
    projects: list[ProjectIn] = Field(default_factory=list)
    partners: list[PartnerIn] = Field(default_factory=list)
    commitments: list[CommitmentIn] = Field(default_factory=list)
    client_ledgers: list[LedgerIn] = Field(default_factory=list)
    partner_ledgers: list[LedgerIn] = Field(default_factory=list)


class FeedbackAttachmentIn(BaseModel):
    content_type: str = Field(alias="contentType")
    data: str  # base64, without a data: prefix


class FeedbackIn(BaseModel):
    message: str = ""
    context: str | None = None
    mode: str | None = None
    attachments: list[FeedbackAttachmentIn] = Field(default_factory=list)

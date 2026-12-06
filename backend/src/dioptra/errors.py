"""One error type, one message, in the user's language.

Every refusal is a `Refusal` carrying a message key; the API turns it into a
sentence in the language the frontend asked for (`Accept-Language`, `en` or
`el`). The sentences are the ones `app/i18n.js` already uses for the same
checks, so a refusal reads the same whether the browser or the server caught it.

SQLite's constraint violations map to keys here too. The unique indexes in the
schema are the real enforcement; this is only how they get named. A constraint
added without an arm below reaches the user as raw SQLite text: add the arm.
"""

import sqlite3

TERMS = {
    "en": {"erga": ("project", "projects"), "ypiresies": ("service", "services")},
    "el": {"erga": ("έργο", "έργα"), "ypiresies": ("υπηρεσία", "υπηρεσίες")},
}

MESSAGES = {
    "en": {
        "unknownMode": "Unknown workspace.",
        "readOnly": "This account is read-only: changes are not allowed.",
        "adminOnly": "Only an administrator can do that.",
        "noAccess": "This account has no access to Dioptra.",
        "errClientName": "A client needs a name.",
        "errClientDup": "A client with this name already exists.",
        "errClientGone": "That client no longer exists.",
        "errClientInUse": "This client still has {n} {j}. Remove or reassign them first.",
        "errPartnerName": "A partner needs a name.",
        "errPartnerDup": "A partner with this name already exists.",
        "errPartnerGone": "That partner no longer exists.",
        "errPartnerInUse": "This partner is engaged on {n} {commitment}. Remove those first.",
        "errProjectTitle": "A {j} needs a title.",
        "errPickClient": "Pick a client, or create one.",
        "errPeriodOrder": "The last month falls before the first month.",
        "errProjectGone": "That {j} no longer exists.",
        "errPickPartner": "Pick a partner.",
        "errCommitmentGone": "That commitment no longer exists.",
        "errLedgerGone": "That ledger no longer exists.",
        "errEntryDate": "An entry needs a date.",
        "errEntryGone": "That entry no longer exists.",
        "errClientLedgerDup": "This project already has a client ledger.",
        "errPartnerLedgerDup": "This commitment already has a partner ledger.",
        "errReferenced": "That record is still referenced by something else.",
        "errAmount": "That amount is not a number.",
        "errFeedbackEmpty": "Write a message first.",
        "errFeedbackTooMany": "At most {n} screenshots.",
        "errFeedbackImage": "A screenshot must be an image of at most {mb} MB.",
        "commitmentWord": "commitment",
        "commitmentsWord": "commitments",
    },
    "el": {
        "unknownMode": "Άγνωστος χώρος εργασίας.",
        "readOnly": "Αυτός ο λογαριασμός είναι μόνο για ανάγνωση: δεν επιτρέπονται αλλαγές.",
        "adminOnly": "Μόνο ένας διαχειριστής μπορεί να το κάνει αυτό.",
        "noAccess": "Αυτός ο λογαριασμός δεν έχει πρόσβαση στη Dioptra.",
        "errClientName": "Ο πελάτης χρειάζεται όνομα.",
        "errClientDup": "Υπάρχει ήδη πελάτης με αυτό το όνομα.",
        "errClientGone": "Αυτός ο πελάτης δεν υπάρχει πλέον.",
        "errClientInUse": "Αυτός ο πελάτης έχει ακόμα {n} {j}. Αφαιρέστε ή επανατοποθετήστε τα πρώτα.",
        "errPartnerName": "Ο συνεργάτης χρειάζεται όνομα.",
        "errPartnerDup": "Υπάρχει ήδη συνεργάτης με αυτό το όνομα.",
        "errPartnerGone": "Αυτός ο συνεργάτης δεν υπάρχει πλέον.",
        "errPartnerInUse": "Αυτός ο συνεργάτης είναι εμπλεγμένος σε {n} {commitment}. Αφαιρέστε πρώτα αυτές.",
        "errProjectTitle": "Το {j} χρειάζεται τίτλο.",
        "errPickClient": "Επιλέξτε πελάτη, ή δημιουργήστε έναν.",
        "errPeriodOrder": "Ο τελευταίος μήνας είναι πριν τον πρώτο μήνα.",
        "errProjectGone": "Αυτό το {j} δεν υπάρχει πλέον.",
        "errPickPartner": "Επιλέξτε συνεργάτη.",
        "errCommitmentGone": "Αυτή η ανάληψη δεν υπάρχει πλέον.",
        "errLedgerGone": "Αυτή η καρτέλα δεν υπάρχει πλέον.",
        "errEntryDate": "Η εγγραφή χρειάζεται ημερομηνία.",
        "errEntryGone": "Αυτή η εγγραφή δεν υπάρχει πλέον.",
        "errClientLedgerDup": "Αυτό το έργο έχει ήδη καρτέλα πελάτη.",
        "errPartnerLedgerDup": "Αυτή η ανάληψη έχει ήδη καρτέλα συνεργάτη.",
        "errReferenced": "Η εγγραφή χρησιμοποιείται ακόμα από κάτι άλλο.",
        "errAmount": "Το ποσό δεν είναι αριθμός.",
        "errFeedbackEmpty": "Γράψτε πρώτα ένα μήνυμα.",
        "errFeedbackTooMany": "Το πολύ {n} στιγμιότυπα.",
        "errFeedbackImage": "Ένα στιγμιότυπο πρέπει να είναι εικόνα έως {mb} MB.",
        "commitmentWord": "ανάληψη",
        "commitmentsWord": "αναλήψεις",
    },
}


class Refusal(Exception):
    """A request the application declines, with the reason as a message key.

    `status` is the HTTP status the API answers with: 422 for a rule, 404 for
    a record that is gone, 403 for a role that may not do this.
    """

    def __init__(self, key: str, status: int = 422, raw: str | None = None, **vars):
        super().__init__(key)
        self.key = key
        self.status = status
        self.raw = raw
        self.vars = vars

    def message(self, lang: str = "en", mode: str | None = None) -> str:
        if self.raw is not None:
            return self.raw
        table = MESSAGES.get(lang, MESSAGES["en"])
        vars = dict(self.vars)
        # Count-dependent nouns are picked here, as app.js does: there is no plural engine.
        n = vars.get("n")
        if "j" in vars:
            one, many = TERMS.get(lang, TERMS["en"]).get(mode or "", TERMS[lang if lang in TERMS else "en"]["erga"])
            vars["j"] = one if n is None or n == 1 else many
        if "commitment" in vars:
            vars["commitment"] = table["commitmentWord"] if n == 1 else table["commitmentsWord"]
        text = table.get(self.key) or MESSAGES["en"].get(self.key, self.key)
        for k, v in vars.items():
            text = text.replace("{" + k + "}", str(v))
        return text


def gone(key: str, **vars) -> Refusal:
    return Refusal(key, status=404, **vars)


def from_integrity(err: sqlite3.IntegrityError | Exception) -> Refusal:
    """Names a constraint violation. Unknown constraints keep SQLite's own text.

    SQLite names the index only when it is on an expression (`ux_client_name`
    is on `lower(name)`); for the partial ledger indexes it names the columns.
    The desktop build matched on index names there and never fired; matching
    on what SQLite actually says closes that gap.
    """
    raw = str(getattr(err, "orig", err))
    if "ux_client_name" in raw:
        return Refusal("errClientDup")
    if "ux_partner_name" in raw:
        return Refusal("errPartnerDup")
    if "ledger.project_id" in raw:
        return Refusal("errClientLedgerDup")
    if "ledger.commitment_id" in raw:
        return Refusal("errPartnerLedgerDup")
    if "FOREIGN KEY" in raw:
        return Refusal("errReferenced")
    return Refusal("raw", raw=raw)

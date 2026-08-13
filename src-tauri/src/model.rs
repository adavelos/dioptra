//! Wire types.
//!
//! These are the exact shapes `app/store.js` already passes around, so the
//! frontend needs no reshaping on either side of the call. Field names are
//! camelCase to match; money crosses the wire in whole euros as f64 and is
//! stored as integer cents (see `money`).

use serde::{Deserialize, Serialize};

/// Euros on the wire, cents in the database.
///
/// Rounding happens exactly once, here, on the way in. Everything downstream
/// is integer arithmetic.
pub mod money {
    pub fn to_cents(euros: f64) -> i64 {
        (euros * 100.0).round() as i64
    }
    pub fn to_euros(cents: i64) -> f64 {
        cents as f64 / 100.0
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Client {
    #[serde(default)]
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub address: Option<String>,
    #[serde(default)]
    pub phone: Option<String>,
    #[serde(default)]
    pub email: Option<String>,
    #[serde(default)]
    pub afm: Option<String>,
    #[serde(default)]
    pub doy: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Partner {
    #[serde(default)]
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub category: Option<String>,
    #[serde(default)]
    pub address: Option<String>,
    #[serde(default)]
    pub phone: Option<String>,
    #[serde(default)]
    pub email: Option<String>,
    #[serde(default)]
    pub afm: Option<String>,
    #[serde(default)]
    pub doy: Option<String>,
    #[serde(default)]
    pub identity_no: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub code: String,
    /// The client. Named `employerId` throughout, preserving the mapping back
    /// to the original ΕΡΓΟΔΟΤΗΣ column in the spreadsheets.
    pub employer_id: String,
    pub title: String,
    #[serde(default)]
    pub location: Option<String>,
    #[serde(default)]
    pub period_start: Option<String>,
    #[serde(default)]
    pub period_end: Option<String>,
    #[serde(default)]
    pub agreed_invoice: f64,
    #[serde(default)]
    pub agreed_cash: f64,
    #[serde(default)]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Commitment {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub code: String,
    pub project_id: String,
    #[serde(default)]
    pub employer_id: String,
    pub partner_id: String,
    #[serde(default, rename = "type")]
    pub kind: Option<String>,
    #[serde(default)]
    pub scope: Option<String>,
    #[serde(default)]
    pub start_date: Option<String>,
    #[serde(default)]
    pub agreed_amount: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    #[serde(default)]
    pub id: String,
    pub date: String,
    #[serde(default)]
    pub reason: Option<String>,
    #[serde(default)]
    pub invoice_debit: f64,
    #[serde(default)]
    pub invoice_credit: f64,
    #[serde(default)]
    pub cash_debit: f64,
    #[serde(default)]
    pub cash_credit: f64,
}

/// One ledger with its entries inlined — the shape `store.js` expects, where
/// `ledger.entries` is a plain array.
///
/// `projectId` / `employerId` are set on client ledgers; `commitmentId` on
/// partner ledgers. The unused ones stay absent rather than null so the
/// frontend's truthiness checks keep behaving.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Ledger {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub code: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub project_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub employer_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub commitment_id: Option<String>,
    #[serde(default)]
    pub entries: Vec<Entry>,
}

/// Everything in one workspace, in one payload.
///
/// The frontend loads this once per mode switch and keeps it in memory, which
/// is why `app.js` can stay synchronous. For a single contractor's books this
/// is a few hundred kilobytes at most; revisit only if that stops being true.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub mode: String,
    pub clients: Vec<Client>,
    pub projects: Vec<Project>,
    pub partners: Vec<Partner>,
    pub commitments: Vec<Commitment>,
    pub client_ledgers: Vec<Ledger>,
    pub partner_ledgers: Vec<Ledger>,
    /// Vestigial: ids come from the database now. Kept so an exported file
    /// still loads into the browser prototype.
    pub seq: i64,
}

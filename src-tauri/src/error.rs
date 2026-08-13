//! One error type, one message.
//!
//! Every command returns `Result<T, Error>`, and `Error` serialises to a plain
//! string. The frontend already catches thrown errors from `store.js` and
//! shows `err.message`; a rejected `invoke` lands in the same catch with the
//! same shape, so the UI's error handling needs no changes.

use serde::{Serialize, Serializer};

#[derive(Debug)]
pub struct Error(pub String);

impl Error {
    pub fn msg(s: impl Into<String>) -> Self {
        Error(s.into())
    }
}

impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for Error {}

impl Serialize for Error {
    // Fully qualified: the `Result<T>` alias at the bottom of this file
    // shadows the std one, and the trait requires the std signature.
    fn serialize<S: Serializer>(&self, s: S) -> std::result::Result<S::Ok, S::Error> {
        s.serialize_str(&self.0)
    }
}

/// Turns SQLite's constraint violations into the sentences the user reads.
///
/// The unique indexes in the schema are the real enforcement; this is only
/// how they get named. Any constraint not listed here falls through to the
/// raw message rather than being swallowed.
impl From<rusqlite::Error> for Error {
    fn from(e: rusqlite::Error) -> Self {
        let raw = e.to_string();
        let friendly = if raw.contains("ux_client_name") {
            "A client with this name already exists."
        } else if raw.contains("ux_partner_name") {
            "A partner with this name already exists."
        } else if raw.contains("ux_client_ledger") {
            "This project already has a client ledger."
        } else if raw.contains("ux_partner_ledger") {
            "This commitment already has a partner ledger."
        } else if raw.contains("FOREIGN KEY") {
            "That record is still referenced by something else."
        } else {
            return Error(raw);
        };
        Error(friendly.into())
    }
}

impl From<std::io::Error> for Error {
    fn from(e: std::io::Error) -> Self {
        Error(e.to_string())
    }
}

impl From<serde_json::Error> for Error {
    fn from(e: serde_json::Error) -> Self {
        Error(e.to_string())
    }
}

pub type Result<T> = std::result::Result<T, Error>;

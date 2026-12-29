//! Schede aperte, per riaprirle al prossimo avvio (solo percorsi, in un JSON locale).

use std::fs;
use std::io;
use std::path::Path;

use serde::{Deserialize, Serialize};

pub const MAX_TABS: usize = 10;

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Session {
    pub paths: Vec<String>,
    pub active: usize,
}

fn limited(mut s: Session) -> Session {
    s.paths.truncate(MAX_TABS);
    s.active = s.active.min(s.paths.len().saturating_sub(1));
    s
}

/// Un file mancante o danneggiato equivale a nessuna scheda.
pub fn load(file: &Path) -> Session {
    limited(fs::read_to_string(file).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default())
}

pub fn save(file: &Path, session: Session) -> io::Result<()> {
    if let Some(parent) = file.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(file, serde_json::to_string_pretty(&limited(session)).map_err(io::Error::other)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn persists_at_most_ten_tabs() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("session.json");
        assert_eq!(load(&f), Session::default());
        save(&f, Session { paths: (0..15).map(|i| format!("{i}.md")).collect(), active: 14 }).unwrap();
        let s = load(&f);
        assert_eq!((s.paths.len(), s.active), (10, 9));
        fs::write(&f, "rotto").unwrap();
        assert_eq!(load(&f), Session::default());
    }
}

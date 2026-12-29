//! Storico dei documenti recenti (JSON locale, indipendente dalla cache).

use std::fs;
use std::io;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

pub const MAX_ENTRIES: usize = 20;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RecentEntry {
    pub path: String,
    pub name: String,
    /// Secondi dall'epoca Unix dell'ultima apertura.
    pub opened_at: u64,
}

pub struct RecentStore {
    file: PathBuf,
    entries: Vec<RecentEntry>,
}

impl RecentStore {
    /// Carica lo storico; un file mancante o illeggibile equivale a uno storico vuoto.
    pub fn load(file: PathBuf) -> Self {
        let entries = fs::read_to_string(&file)
            .ok()
            .and_then(|s| serde_json::from_str::<Vec<RecentEntry>>(&s).ok())
            .unwrap_or_default();
        RecentStore { file, entries }
    }

    pub fn list(&self) -> Vec<RecentEntry> {
        self.entries.clone()
    }

    /// Aggiunge o aggiorna un documento (nessun duplicato) e lo porta in cima.
    pub fn touch(&mut self, path: &str, name: &str, now: u64) -> io::Result<()> {
        self.entries.retain(|e| !same_path(&e.path, path));
        self.entries.insert(0, RecentEntry { path: path.into(), name: name.into(), opened_at: now });
        self.entries.truncate(MAX_ENTRIES);
        self.save()
    }

    /// Rimuove una sola voce: mai il file originale.
    pub fn remove(&mut self, path: &str) -> io::Result<()> {
        self.entries.retain(|e| !same_path(&e.path, path));
        self.save()
    }

    pub fn clear(&mut self) -> io::Result<()> {
        self.entries.clear();
        self.save()
    }

    fn save(&self) -> io::Result<()> {
        if let Some(parent) = self.file.parent() {
            fs::create_dir_all(parent)?;
        }
        let json = serde_json::to_string_pretty(&self.entries).map_err(io::Error::other)?;
        let tmp = self.file.with_extension("json.tmp");
        fs::write(&tmp, json)?;
        fs::rename(&tmp, &self.file)
    }
}

fn same_path(a: &str, b: &str) -> bool {
    if cfg!(windows) { a.eq_ignore_ascii_case(b) } else { a == b }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store() -> (tempfile::TempDir, RecentStore) {
        let d = tempfile::tempdir().unwrap();
        let s = RecentStore::load(d.path().join("cfg").join("recent.json"));
        (d, s)
    }

    #[test]
    fn adds_most_recent_first_without_duplicates() {
        let (_d, mut s) = store();
        s.touch("/a.md", "a.md", 1).unwrap();
        s.touch("/b.md", "b.md", 2).unwrap();
        s.touch("/a.md", "a.md", 3).unwrap();
        let l = s.list();
        assert_eq!(l.len(), 2);
        assert_eq!((l[0].path.as_str(), l[0].opened_at), ("/a.md", 3));
        assert_eq!(l[1].path, "/b.md");
    }

    #[test]
    fn respects_limit() {
        let (_d, mut s) = store();
        for i in 0..(MAX_ENTRIES + 5) {
            s.touch(&format!("/{i}.md"), "x", i as u64).unwrap();
        }
        assert_eq!(s.list().len(), MAX_ENTRIES);
        assert_eq!(s.list()[0].path, format!("/{}.md", MAX_ENTRIES + 4));
    }

    #[test]
    fn remove_single_entry_never_deletes_the_document() {
        let d = tempfile::tempdir().unwrap();
        let doc = d.path().join("doc.md");
        fs::write(&doc, "# x").unwrap();
        let mut s = RecentStore::load(d.path().join("recent.json"));
        let p = doc.to_string_lossy().to_string();
        s.touch(&p, "doc.md", 1).unwrap();
        s.touch("/other.md", "other.md", 2).unwrap();
        s.remove(&p).unwrap();
        assert_eq!(s.list().len(), 1);
        assert!(doc.exists());
    }

    #[test]
    fn clear_and_persistence() {
        let (d, mut s) = store();
        s.touch("/a.md", "a.md", 1).unwrap();
        let reloaded = RecentStore::load(d.path().join("cfg").join("recent.json"));
        assert_eq!(reloaded.list().len(), 1);
        s.clear().unwrap();
        assert!(RecentStore::load(d.path().join("cfg").join("recent.json")).list().is_empty());
    }

    #[test]
    fn corrupted_file_is_tolerated() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("recent.json");
        fs::write(&f, "{not json").unwrap();
        assert!(RecentStore::load(f).list().is_empty());
    }
}

//! Preferenze utente (JSON locale).

use std::fs;
use std::io;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    pub theme: String,
    /// Lingua dell'interfaccia; vuota = quella del sistema.
    pub language: String,
    /// Riapre all'avvio le schede lasciate aperte.
    pub restore_tabs: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Settings { theme: "light".into(), language: String::new(), restore_tabs: true }
    }
}

pub struct SettingsStore {
    file: PathBuf,
    current: Settings,
}

impl SettingsStore {
    pub fn load(file: PathBuf) -> Self {
        let current = fs::read_to_string(&file)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default();
        SettingsStore { file, current }
    }

    pub fn get(&self) -> Settings {
        self.current.clone()
    }

    pub fn set_theme(&mut self, theme: &str) -> io::Result<()> {
        let valid = !theme.is_empty() && theme.len() <= 32 && theme.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
        if !valid {
            return Err(io::Error::new(io::ErrorKind::InvalidInput, "nome tema non valido"));
        }
        self.current.theme = theme.into();
        self.save()
    }

    pub fn set_language(&mut self, language: &str) -> io::Result<()> {
        if !["", "en", "it", "es", "fr", "de", "pt"].contains(&language) {
            return Err(io::Error::new(io::ErrorKind::InvalidInput, "lingua non supportata"));
        }
        self.current.language = language.into();
        self.save()
    }

    pub fn set_restore_tabs(&mut self, restore: bool) -> io::Result<()> {
        self.current.restore_tabs = restore;
        self.save()
    }

    fn save(&self) -> io::Result<()> {
        if let Some(parent) = self.file.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::write(&self.file, serde_json::to_string_pretty(&self.current).map_err(io::Error::other)?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn theme_persists_and_is_validated() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("settings.json");
        let mut s = SettingsStore::load(f.clone());
        assert_eq!(s.get().theme, "light");
        s.set_theme("sepia").unwrap();
        assert_eq!(SettingsStore::load(f).get().theme, "sepia");
        assert!(s.set_theme("../evil").is_err());
        assert!(s.set_theme("").is_err());

        let f = d.path().join("lang.json");
        let mut s = SettingsStore::load(f.clone());
        assert_eq!(s.get().language, "");
        s.set_language("de").unwrap();
        assert_eq!(SettingsStore::load(f).get().language, "de");
        assert!(s.set_language("xx").is_err());
        assert!(s.get().restore_tabs);
        s.set_restore_tabs(false).unwrap();
        assert!(!SettingsStore::load(d.path().join("lang.json")).get().restore_tabs);
    }
}

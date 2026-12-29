//! Percorsi dei dati dell'applicazione, centralizzati qui (cache, preferenze, storico).
//!
//! Modalità portable: se la variabile `MDREADER_PORTABLE_DATA` è impostata (lo fa il launcher
//! PortableApps.com) oppure accanto all'eseguibile esiste `portable.flag`, tutti i dati
//! vivono in una cartella `Data` portabile e nulla viene scritto nel sistema ospitante.

use std::path::{Path, PathBuf};

pub const PORTABLE_ENV: &str = "MDREADER_PORTABLE_DATA";
pub const PORTABLE_FLAG: &str = "portable.flag";

#[derive(Debug, Clone)]
pub struct Paths {
    pub config: PathBuf,
    pub cache: PathBuf,
    pub portable_root: Option<PathBuf>,
}

impl Paths {
    /// Costruisce i percorsi in modalità portable.
    pub fn portable(root: PathBuf) -> Self {
        Paths { config: root.join("Settings"), cache: root.join("Cache"), portable_root: Some(root) }
    }

    /// Costruisce i percorsi standard del sistema operativo.
    /// `config_base` e `cache_base` sono le cartelle di sistema (es. `%APPDATA%`, `%LOCALAPPDATA%`).
    pub fn standard(config_base: &Path, cache_base: &Path) -> Self {
        let name = app_dir_name();
        let cache = if cfg!(windows) {
            cache_base.join(name).join("Cache") // %LOCALAPPDATA%/MarkdownReader/Cache
        } else {
            cache_base.join(name)
        };
        Paths { config: config_base.join(name), cache, portable_root: None }
    }

    pub fn is_portable(&self) -> bool {
        self.portable_root.is_some()
    }
}

fn app_dir_name() -> &'static str {
    if cfg!(any(windows, target_os = "macos")) { "MarkdownReader" } else { "markdown-reader" }
}

/// Determina la cartella dati portable, se richiesta.
pub fn detect_portable(env_value: Option<String>, exe_dir: Option<&Path>) -> Option<PathBuf> {
    if let Some(v) = env_value.filter(|v| !v.trim().is_empty()) {
        return Some(PathBuf::from(v));
    }
    let dir = exe_dir?;
    dir.join(PORTABLE_FLAG).is_file().then(|| dir.join("Data"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn env_variable_wins() {
        let p = detect_portable(Some("D:/PortableApps/Data".into()), None).unwrap();
        assert_eq!(p, PathBuf::from("D:/PortableApps/Data"));
    }

    #[test]
    fn flag_file_enables_portable_mode() {
        let dir = tempfile::tempdir().unwrap();
        assert!(detect_portable(None, Some(dir.path())).is_none());
        std::fs::write(dir.path().join(PORTABLE_FLAG), "").unwrap();
        assert_eq!(detect_portable(None, Some(dir.path())).unwrap(), dir.path().join("Data"));
    }

    #[test]
    fn portable_layout_is_self_contained() {
        let root = PathBuf::from("X:/Data");
        let p = Paths::portable(root.clone());
        assert!(p.is_portable());
        assert!(p.cache.starts_with(&root) && p.config.starts_with(&root));
    }

    #[test]
    fn standard_layout_uses_system_bases() {
        let p = Paths::standard(Path::new("/cfg"), Path::new("/cache"));
        assert!(p.config.starts_with("/cfg") && p.cache.starts_with("/cache"));
        assert!(!p.is_portable());
    }
}

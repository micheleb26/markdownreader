//! Cache persistente delle sole immagini/GIF remote.
//!
//! * chiave = SHA-256 dell'URL (nessuna collisione/path traversal possibile);
//! * contenuti scritti solo se il tipo reale (magic number) è un'immagine ammessa;
//! * limite complessivo con eliminazione dei file usati meno di recente (LRU via mtime);
//! * i video non passano mai di qui.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::SystemTime;

use sha2::{Digest, Sha256};

use crate::sniff::{self, MediaClass, IMAGE_EXTS};

pub const DEFAULT_MAX_BYTES: u64 = 200 * 1024 * 1024;
static TMP_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone)]
pub struct Cache {
    dir: PathBuf,
    max_bytes: u64,
}

#[derive(Debug, PartialEq, Eq, serde::Serialize)]
pub struct ClearReport {
    pub removed: usize,
    pub failed: usize,
}

#[derive(Debug, PartialEq, Eq, serde::Serialize)]
pub struct CacheInfo {
    pub files: usize,
    pub bytes: u64,
}

pub struct CachedImage {
    pub bytes: Vec<u8>,
    pub mime: &'static str,
}

impl Cache {
    pub fn new(dir: PathBuf, max_bytes: u64) -> Self {
        Cache { dir, max_bytes }
    }

    pub fn key(url: &str) -> String {
        Sha256::digest(url.as_bytes()).iter().map(|b| format!("{b:02x}")).collect()
    }

    fn path_for(&self, key: &str, ext: &str) -> PathBuf {
        self.dir.join(format!("{key}.{ext}"))
    }

    /// Restituisce l'immagine in cache, se presente e ancora valida; aggiorna l'ultimo accesso.
    pub fn get(&self, url: &str) -> Option<CachedImage> {
        let key = Self::key(url);
        for ext in IMAGE_EXTS {
            let path = self.path_for(&key, ext);
            let Ok(bytes) = fs::read(&path) else { continue };
            let valid = sniff::sniff(&bytes).filter(|k| k.class == MediaClass::Image && k.ext == ext);
            match valid {
                Some(kind) => {
                    touch(&path);
                    return Some(CachedImage { bytes, mime: kind.mime });
                }
                None => {
                    let _ = fs::remove_file(&path); // file corrotto o manomesso
                }
            }
        }
        None
    }

    /// Memorizza un'immagine già scaricata. Rifiuta contenuti non riconosciuti come immagini.
    pub fn put(&self, url: &str, bytes: &[u8]) -> io::Result<&'static str> {
        let kind = sniff::sniff(&bytes[..bytes.len().min(64)])
            .filter(|k| k.class == MediaClass::Image)
            .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidData, "contenuto non è un'immagine ammessa"))?;
        fs::create_dir_all(&self.dir)?;
        let key = Self::key(url);
        let tmp = self.dir.join(format!("{key}.{}.tmp", TMP_COUNTER.fetch_add(1, Ordering::Relaxed)));
        fs::write(&tmp, bytes)?;
        fs::rename(&tmp, self.path_for(&key, kind.ext))?;
        self.evict();
        Ok(kind.mime)
    }

    fn entries(&self) -> Vec<(PathBuf, u64, SystemTime)> {
        let Ok(rd) = fs::read_dir(&self.dir) else { return Vec::new() };
        rd.filter_map(|e| e.ok())
            .filter_map(|e| {
                let md = e.metadata().ok()?;
                md.is_file().then(|| (e.path(), md.len(), md.modified().unwrap_or(SystemTime::UNIX_EPOCH)))
            })
            .collect()
    }

    /// Elimina i file meno recenti finché la cache rientra nel limite.
    fn evict(&self) {
        let mut entries = self.entries();
        let mut total: u64 = entries.iter().map(|e| e.1).sum();
        if total <= self.max_bytes {
            return;
        }
        entries.sort_by_key(|e| e.2);
        for (path, size, _) in entries {
            if total <= self.max_bytes {
                break;
            }
            if fs::remove_file(&path).is_ok() {
                total -= size;
            }
        }
    }

    pub fn info(&self) -> CacheInfo {
        let entries = self.entries();
        CacheInfo { files: entries.len(), bytes: entries.iter().map(|e| e.1).sum() }
    }

    /// Svuota la cache. I file in uso (es. bloccati su Windows) vengono saltati e conteggiati.
    pub fn clear(&self) -> ClearReport {
        let mut report = ClearReport { removed: 0, failed: 0 };
        for (path, _, _) in self.entries() {
            match fs::remove_file(&path) {
                Ok(()) => report.removed += 1,
                Err(_) => report.failed += 1,
            }
        }
        report
    }
}

fn touch(path: &Path) {
    if let Ok(f) = fs::OpenOptions::new().write(true).open(path) {
        let _ = f.set_modified(SystemTime::now());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn png(extra: usize) -> Vec<u8> {
        let mut v = vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
        v.resize(8 + extra, 7);
        v
    }

    fn cache(max: u64) -> (tempfile::TempDir, Cache) {
        let dir = tempfile::tempdir().unwrap();
        let c = Cache::new(dir.path().join("Cache"), max);
        (dir, c)
    }

    #[test]
    fn put_then_get_roundtrip() {
        let (_d, c) = cache(DEFAULT_MAX_BYTES);
        assert!(c.get("https://x.test/a.png").is_none());
        assert_eq!(c.put("https://x.test/a.png", &png(100)).unwrap(), "image/png");
        let hit = c.get("https://x.test/a.png").unwrap();
        assert_eq!((hit.mime, hit.bytes.len()), ("image/png", 108));
        assert!(c.get("https://x.test/b.png").is_none());
    }

    #[test]
    fn rejects_non_images() {
        let (_d, c) = cache(DEFAULT_MAX_BYTES);
        assert!(c.put("u", b"<svg><script/></svg>").is_err());
        assert!(c.put("u", b"<html></html>").is_err());
        let mut mp4 = b"\0\0\0\x20ftypisom".to_vec();
        mp4.resize(64, 0);
        assert!(c.put("u", &mp4).is_err(), "i video non vanno mai in cache");
        assert_eq!(c.info().files, 0);
    }

    #[test]
    fn corrupted_entry_is_dropped() {
        let (_d, c) = cache(DEFAULT_MAX_BYTES);
        c.put("u", &png(50)).unwrap();
        let p = c.path_for(&Cache::key("u"), "png");
        fs::write(&p, b"garbage").unwrap();
        assert!(c.get("u").is_none());
        assert!(!p.exists());
    }

    #[test]
    fn evicts_oldest_when_over_limit() {
        let (_d, c) = cache(250);
        c.put("a", &png(92)).unwrap(); // 100 byte
        std::thread::sleep(std::time::Duration::from_millis(30));
        c.put("b", &png(92)).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(30));
        assert!(c.get("a").is_some()); // "a" diventa il più recente
        std::thread::sleep(std::time::Duration::from_millis(30));
        c.put("c", &png(92)).unwrap(); // supera 250 -> elimina "b"
        assert!(c.get("b").is_none());
        assert!(c.get("a").is_some() && c.get("c").is_some());
    }

    #[test]
    fn clear_removes_everything_but_touches_nothing_else() {
        let (d, c) = cache(DEFAULT_MAX_BYTES);
        let doc = d.path().join("doc.md");
        fs::write(&doc, "# ciao").unwrap();
        c.put("a", &png(10)).unwrap();
        c.put("b", &png(10)).unwrap();
        assert_eq!(c.info().files, 2);
        assert_eq!(c.clear(), ClearReport { removed: 2, failed: 0 });
        assert_eq!(c.info().files, 0);
        assert!(doc.exists());
        assert_eq!(c.clear(), ClearReport { removed: 0, failed: 0 }); // cache già vuota
    }

    #[test]
    fn keys_are_hex_and_stable() {
        let k = Cache::key("https://x.test/../../etc/passwd");
        assert_eq!(k.len(), 64);
        assert!(k.chars().all(|c| c.is_ascii_hexdigit()));
        assert_eq!(k, Cache::key("https://x.test/../../etc/passwd"));
    }
}

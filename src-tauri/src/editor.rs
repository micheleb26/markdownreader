//! Salvataggio dall'editor: copia di sicurezza e scrittura atomica del documento.
//!
//! Il contenuto è testo opaco: il backend non conosce il Markdown.

use std::fs;
use std::path::{Path, PathBuf};

use crate::annotations::sidecar_path;
use crate::documents::{decode, has_markdown_extension, MAX_DOC_BYTES};

fn bak_of(path: &Path) -> PathBuf {
    let mut name = path.as_os_str().to_owned();
    name.push(".bak");
    PathBuf::from(name)
}

fn fail(e: std::io::Error) -> String {
    match e.kind() {
        std::io::ErrorKind::PermissionDenied => "E_SAVE_READONLY".into(),
        _ => format!("E_SAVE|{e}"),
    }
}

/// Crea `<documento>.bak` e, se ci sono annotazioni, `.<documento>.json.bak`.
/// Senza annotazioni un vecchio `.json.bak` viene rimosso: la coppia resta coerente.
pub fn backup(doc: &Path) -> Result<(), String> {
    let side = sidecar_path(doc)?;
    fs::copy(doc, bak_of(doc)).map_err(|e| format!("E_BACKUP|{e}"))?;
    let side_bak = bak_of(&side);
    if side.is_file() {
        fs::copy(&side, &side_bak).map_err(|e| format!("E_BACKUP|{e}"))?;
    } else if side_bak.is_file() {
        fs::remove_file(&side_bak).map_err(|e| format!("E_BACKUP|{e}"))?;
    }
    Ok(())
}

/// Ricodifica il testo come il file esistente (BOM, UTF-16, Windows-1252).
/// Se un carattere non esiste in Windows-1252 si passa a UTF-8.
fn encode(text: &str, previous: &[u8]) -> Vec<u8> {
    let utf16 = |bom: [u8; 2], f: fn(u16) -> [u8; 2]| bom.into_iter().chain(text.encode_utf16().flat_map(f)).collect();
    if previous.starts_with(&[0xEF, 0xBB, 0xBF]) {
        [&[0xEF, 0xBB, 0xBF][..], text.as_bytes()].concat()
    } else if previous.starts_with(&[0xFF, 0xFE]) {
        utf16([0xFF, 0xFE], u16::to_le_bytes)
    } else if previous.starts_with(&[0xFE, 0xFF]) {
        utf16([0xFE, 0xFF], u16::to_be_bytes)
    } else if std::str::from_utf8(previous).is_ok() {
        text.as_bytes().to_vec()
    } else {
        let (bytes, _, unmappable) = encoding_rs::WINDOWS_1252.encode(text);
        if unmappable { text.as_bytes().to_vec() } else { bytes.into_owned() }
    }
}

/// Sovrascrive il documento. `expected` è il contenuto che l'editor crede sia su disco:
/// se un altro programma lo ha cambiato si segnala invece di sovrascrivere.
pub fn save(doc: &Path, text: &str, expected: Option<&str>) -> Result<(), String> {
    if !has_markdown_extension(doc) {
        return Err("E_DOC_NOT_MARKDOWN".into());
    }
    let previous = match fs::read(doc) {
        Ok(b) => b,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound && expected.is_none() => Vec::new(),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Err("E_DOC_CHANGED".into()),
        Err(e) => return Err(fail(e)),
    };
    if expected.is_some_and(|x| decode(&previous).0 != x) {
        return Err("E_DOC_CHANGED".into());
    }
    if fs::metadata(doc).is_ok_and(|m| m.permissions().readonly()) {
        return Err("E_SAVE_READONLY".into());
    }
    let bytes = encode(text, &previous);
    if bytes.len() as u64 > MAX_DOC_BYTES {
        return Err("E_DOC_TOO_BIG".into());
    }
    let mut tmp = doc.as_os_str().to_owned();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    fs::write(&tmp, bytes).map_err(fail)?;
    fs::rename(&tmp, doc).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        fail(e)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dir() -> (tempfile::TempDir, PathBuf) {
        let d = tempfile::tempdir().unwrap();
        let p = d.path().join("pippo.md");
        fs::write(&p, "uno").unwrap();
        (d, p)
    }

    #[test]
    fn backup_copies_document_and_annotations() {
        let (d, p) = dir();
        let side = d.path().join(".pippo.md.json");
        fs::write(&side, "{\"version\":1}").unwrap();
        backup(&p).unwrap();
        assert_eq!(fs::read_to_string(d.path().join("pippo.md.bak")).unwrap(), "uno");
        assert_eq!(fs::read_to_string(d.path().join(".pippo.md.json.bak")).unwrap(), "{\"version\":1}");
        fs::remove_file(&side).unwrap();
        backup(&p).unwrap();
        assert!(!d.path().join(".pippo.md.json.bak").exists());
    }

    #[test]
    fn save_detects_external_changes_unless_forced() {
        let (d, p) = dir();
        save(&p, "due", Some("uno")).unwrap();
        assert_eq!(save(&p, "tre", Some("uno")), Err("E_DOC_CHANGED".into()));
        assert_eq!(fs::read_to_string(&p).unwrap(), "due");
        save(&p, "tre", None).unwrap();
        assert_eq!(fs::read_to_string(&p).unwrap(), "tre");
        assert!(!d.path().join("pippo.md.tmp").exists());
        assert!(save(&d.path().join("a.txt"), "x", None).is_err());
    }

    #[test]
    fn keeps_the_original_encoding() {
        assert_eq!(encode("è", b"\xEF\xBB\xBFa"), b"\xEF\xBB\xBF\xC3\xA8");
        assert_eq!(encode("ab", &[0xFF, 0xFE]), [0xFF, 0xFE, b'a', 0, b'b', 0]);
        assert_eq!(encode("a", &[0xFE, 0xFF]), [0xFE, 0xFF, 0, b'a']);
        assert_eq!(encode("é", &[b'c', 0xE9]), [0xE9]);
        assert_eq!(encode("→", &[0xE9]), "→".as_bytes());
    }
}

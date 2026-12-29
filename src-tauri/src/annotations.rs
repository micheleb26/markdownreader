//! File laterale delle annotazioni: `.<nome documento>.json` accanto al documento.
//!
//! Esempio: `pippo.md` → `.pippo.md.json`. Il backend tratta il contenuto come JSON
//! opaco (non conosce il significato delle annotazioni né il Markdown): valida solo la forma
//! minima, la dimensione e scrive in modo atomico. Cancellando il file le annotazioni si perdono.

use std::fs;
use std::path::{Path, PathBuf};

use serde_json::Value;

use crate::documents::has_markdown_extension;

pub const MAX_BYTES: usize = 10 * 1024 * 1024;

/// Percorso del file laterale di un documento.
pub fn sidecar_path(doc: &Path) -> Result<PathBuf, String> {
    if !has_markdown_extension(doc) {
        return Err("E_DOC_NOT_MARKDOWN".into());
    }
    let name = doc.file_name().ok_or("E_DOC_NAME")?.to_string_lossy();
    Ok(doc.with_file_name(format!(".{name}.json")))
}

/// Legge le annotazioni. `Ok(None)` se il file laterale non esiste.
pub fn load(doc: &Path) -> Result<Option<Value>, String> {
    let path = sidecar_path(doc)?;
    let text = match fs::read_to_string(&path) {
        Ok(t) => t,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(format!("E_ANN_READ|{e}")),
    };
    if text.len() > MAX_BYTES {
        return Err("E_ANN_TOO_BIG".into());
    }
    let value: Value = serde_json::from_str(&text)
        .map_err(|_| "E_ANN_CORRUPT".to_string())?;
    validate(&value)?;
    Ok(Some(value))
}

/// Salva le annotazioni; `None` elimina il file laterale (nessuna annotazione rimasta).
pub fn save(doc: &Path, data: Option<&Value>) -> Result<(), String> {
    let path = sidecar_path(doc)?;
    let Some(data) = data else {
        return match fs::remove_file(&path) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(format!("E_ANN_DELETE|{e}")),
        };
    };
    validate(data)?;
    let json = serde_json::to_string_pretty(data).map_err(|e| e.to_string())?;
    if json.len() > MAX_BYTES {
        return Err("E_ANN_LIMIT".into());
    }
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, json).map_err(write_error)?;
    fs::rename(&tmp, &path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        write_error(e)
    })
}

fn write_error(e: std::io::Error) -> String {
    match e.kind() {
        std::io::ErrorKind::PermissionDenied => {
            "E_ANN_READONLY".into()
        }
        _ => format!("E_ANN_SAVE|{e}"),
    }
}

fn validate(v: &Value) -> Result<(), String> {
    let ok = v.as_object().is_some_and(|o| o.get("version").is_some_and(Value::is_u64));
    if ok { Ok(()) } else { Err("E_ANN_FORMAT".into()) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn doc(d: &tempfile::TempDir) -> PathBuf {
        let p = d.path().join("pippo.md");
        fs::write(&p, "# x").unwrap();
        p
    }

    #[test]
    fn sidecar_naming() {
        assert_eq!(sidecar_path(Path::new("/a/pippo.md")).unwrap(), PathBuf::from("/a/.pippo.md.json"));
        assert_eq!(sidecar_path(Path::new("/a/Note.markdown")).unwrap(), PathBuf::from("/a/.Note.markdown.json"));
        assert!(sidecar_path(Path::new("/a/pippo.txt")).is_err());
    }

    #[test]
    fn save_load_roundtrip_preserves_order_and_data() {
        let d = tempfile::tempdir().unwrap();
        let p = doc(&d);
        assert_eq!(load(&p).unwrap(), None);
        let data = json!({"version": 1, "annotations": [{"id": "a", "note": "ciao àè"}], "strokes": []});
        save(&p, Some(&data)).unwrap();
        assert!(d.path().join(".pippo.md.json").is_file());
        assert_eq!(load(&p).unwrap().unwrap(), data);
        let text = fs::read_to_string(d.path().join(".pippo.md.json")).unwrap();
        assert!(text.find("version").unwrap() < text.find("annotations").unwrap());
        assert!(!d.path().join(".pippo.md.json.tmp").exists());
    }

    #[test]
    fn none_removes_the_sidecar_and_never_touches_the_document() {
        let d = tempfile::tempdir().unwrap();
        let p = doc(&d);
        save(&p, Some(&json!({"version": 1}))).unwrap();
        save(&p, None).unwrap();
        assert!(!d.path().join(".pippo.md.json").exists());
        assert!(p.exists());
        save(&p, None).unwrap(); // idempotente
    }

    #[test]
    fn corrupted_or_foreign_files_are_reported_not_overwritten() {
        let d = tempfile::tempdir().unwrap();
        let p = doc(&d);
        let side = d.path().join(".pippo.md.json");
        fs::write(&side, "{ non json").unwrap();
        assert!(load(&p).unwrap_err().contains("E_ANN_CORRUPT"));
        assert_eq!(fs::read_to_string(&side).unwrap(), "{ non json");
        fs::write(&side, "[1,2]").unwrap();
        assert!(load(&p).is_err());
        assert!(save(&p, Some(&json!([1]))).is_err());
    }
}

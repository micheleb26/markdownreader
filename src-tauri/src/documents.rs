//! Lettura dei documenti Markdown dal disco (nessuna elaborazione del Markdown).

use std::fs;
use std::io::Read;
use std::path::Path;

use serde::Serialize;

pub const MAX_DOC_BYTES: u64 = 20 * 1024 * 1024;
const EXTENSIONS: [&str; 3] = ["md", "markdown", "mdown"];

#[derive(Debug, Serialize)]
pub struct Document {
    pub path: String,
    pub name: String,
    pub text: String,
    pub encoding: &'static str,
}

pub fn has_markdown_extension(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
}

/// Decodifica il testo: BOM UTF-8/UTF-16, altrimenti UTF-8 e, se non valido, Windows-1252.
pub fn decode(bytes: &[u8]) -> (String, &'static str) {
    if let Some(rest) = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]) {
        return (String::from_utf8_lossy(rest).into_owned(), "UTF-8");
    }
    if bytes.starts_with(&[0xFF, 0xFE]) {
        let (s, _, _) = encoding_rs::UTF_16LE.decode(&bytes[2..]);
        return (s.into_owned(), "UTF-16LE");
    }
    if bytes.starts_with(&[0xFE, 0xFF]) {
        let (s, _, _) = encoding_rs::UTF_16BE.decode(&bytes[2..]);
        return (s.into_owned(), "UTF-16BE");
    }
    match std::str::from_utf8(bytes) {
        Ok(s) => (s.to_owned(), "UTF-8"),
        Err(_) => (encoding_rs::WINDOWS_1252.decode(bytes).0.into_owned(), "Windows-1252"),
    }
}

pub fn read_document(path: &Path) -> Result<Document, String> {
    if !has_markdown_extension(path) {
        return Err("E_DOC_NOT_MARKDOWN".into());
    }
    let meta = fs::metadata(path).map_err(io_message)?;
    if !meta.is_file() {
        return Err("E_DOC_NOT_FILE".into());
    }
    if meta.len() > MAX_DOC_BYTES {
        return Err("E_DOC_TOO_BIG".into());
    }
    let mut bytes = Vec::with_capacity(meta.len() as usize);
    fs::File::open(path).map_err(io_message)?.take(MAX_DOC_BYTES + 1).read_to_end(&mut bytes).map_err(io_message)?;
    if bytes.contains(&0) && !bytes.starts_with(&[0xFF, 0xFE]) && !bytes.starts_with(&[0xFE, 0xFF]) {
        return Err("E_DOC_BINARY".into());
    }
    let (text, encoding) = decode(&bytes);
    Ok(Document {
        path: path.to_string_lossy().into_owned(),
        name: path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
        text,
        encoding,
    })
}

fn io_message(e: std::io::Error) -> String {
    use std::io::ErrorKind::*;
    match e.kind() {
        NotFound => "E_DOC_NOT_FOUND".into(),
        PermissionDenied => "E_DOC_PERMISSION".into(),
        _ => format!("E_DOC_READ|{e}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_common_encodings() {
        assert_eq!(decode("àèì".as_bytes()), ("àèì".to_string(), "UTF-8"));
        assert_eq!(decode(b"\xEF\xBB\xBFciao").0, "ciao");
        assert_eq!(decode(&[0xFF, 0xFE, b'a', 0, b'b', 0]), ("ab".to_string(), "UTF-16LE"));
        assert_eq!(decode(&[0xFE, 0xFF, 0, b'a', 0, b'b']), ("ab".to_string(), "UTF-16BE"));
        assert_eq!(decode(&[b'c', b'a', b'f', 0xE9]), ("café".to_string(), "Windows-1252"));
    }

    #[test]
    fn reads_valid_document_and_reports_errors() {
        let d = tempfile::tempdir().unwrap();
        let ok = d.path().join("a.md");
        fs::write(&ok, "# Titolo\n").unwrap();
        let doc = read_document(&ok).unwrap();
        assert_eq!((doc.name.as_str(), doc.text.as_str()), ("a.md", "# Titolo\n"));

        assert!(read_document(&d.path().join("missing.md")).unwrap_err().contains("E_DOC_NOT_FOUND"));
        let txt = d.path().join("a.exe");
        fs::write(&txt, "x").unwrap();
        assert!(read_document(&txt).unwrap_err().contains("E_DOC_NOT_MARKDOWN"));
        let bin = d.path().join("bin.md");
        fs::write(&bin, [0u8, 1, 2, 0, 3]).unwrap();
        assert!(read_document(&bin).unwrap_err().contains("E_DOC_BINARY"));
        assert!(read_document(d.path()).is_err());
    }

    #[test]
    fn extension_check_is_case_insensitive() {
        assert!(has_markdown_extension(Path::new("X.MD")));
        assert!(has_markdown_extension(Path::new("x.markdown")));
        assert!(!has_markdown_extension(Path::new("x.txt")));
    }
}

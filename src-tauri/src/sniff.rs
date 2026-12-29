//! Riconoscimento del tipo reale di un file multimediale dai primi byte (magic number).
//!
//! Non ci si fida mai di estensione o header HTTP: ciò che non è riconosciuto
//! qui non viene né memorizzato né servito.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MediaClass {
    Image,
    Video,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MediaKind {
    pub class: MediaClass,
    pub mime: &'static str,
    /// Estensione usata per il file in cache (solo per le immagini).
    pub ext: &'static str,
}

const fn image(mime: &'static str, ext: &'static str) -> MediaKind {
    MediaKind { class: MediaClass::Image, mime, ext }
}
const fn video(mime: &'static str, ext: &'static str) -> MediaKind {
    MediaKind { class: MediaClass::Video, mime, ext }
}

/// Estensioni usate in cache, in ordine di ricerca.
pub const IMAGE_EXTS: [&str; 6] = ["png", "jpg", "gif", "webp", "avif", "bmp"];

/// Riconosce immagini (PNG, JPEG, GIF, WebP, AVIF, BMP) e video (MP4/MOV, WebM/MKV, AVI).
/// `head` deve contenere almeno i primi 64 byte del file (meno se il file è più corto).
pub fn sniff(head: &[u8]) -> Option<MediaKind> {
    if head.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Some(image("image/png", "png"));
    }
    if head.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Some(image("image/jpeg", "jpg"));
    }
    if head.starts_with(b"GIF87a") || head.starts_with(b"GIF89a") {
        return Some(image("image/gif", "gif"));
    }
    if head.len() >= 12 && &head[0..4] == b"RIFF" {
        match &head[8..12] {
            b"WEBP" => return Some(image("image/webp", "webp")),
            b"AVI " => return Some(video("video/x-msvideo", "avi")),
            _ => {}
        }
    }
    if head.len() >= 18 && &head[0..2] == b"BM" {
        // Il campo "dimensione header DIB" ha solo pochi valori validi.
        let dib = u32::from_le_bytes([head[14], head[15], head[16], head[17]]);
        if matches!(dib, 12 | 40 | 52 | 56 | 64 | 108 | 124) {
            return Some(image("image/bmp", "bmp"));
        }
    }
    if head.len() >= 12 && &head[4..8] == b"ftyp" {
        let brand = &head[8..12];
        return match brand {
            b"avif" | b"avis" => Some(image("image/avif", "avif")),
            b"heic" | b"heix" | b"mif1" | b"msf1" | b"hevc" => None,
            b"qt  " => Some(video("video/quicktime", "mov")),
            _ => Some(video("video/mp4", "mp4")),
        };
    }
    if head.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]) {
        let window = &head[..head.len().min(64)];
        let is_webm = window.windows(4).any(|w| w == b"webm");
        return Some(if is_webm {
            video("video/webm", "webm")
        } else {
            video("video/x-matroska", "mkv")
        });
    }
    None
}

/// Tipi MIME dichiarati accettabili per un video remoto (controllo preliminare, non sufficiente).
pub fn is_allowed_video_mime(mime: &str) -> bool {
    matches!(
        mime,
        "video/mp4"
            | "video/webm"
            | "video/x-matroska"
            | "video/x-msvideo"
            | "video/avi"
            | "video/quicktime"
            | "video/x-m4v"
            | "application/octet-stream"
            | "binary/octet-stream"
    )
}

pub fn is_allowed_image_mime(mime: &str) -> bool {
    mime.starts_with("image/") && !mime.starts_with("image/svg") || mime == "application/octet-stream"
}

#[cfg(test)]
mod tests {
    use super::*;

    fn padded(prefix: &[u8]) -> Vec<u8> {
        let mut v = prefix.to_vec();
        v.resize(64, 0);
        v
    }

    #[test]
    fn recognises_images() {
        assert_eq!(sniff(&padded(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A])).unwrap().mime, "image/png");
        assert_eq!(sniff(&padded(&[0xFF, 0xD8, 0xFF, 0xE0])).unwrap().mime, "image/jpeg");
        assert_eq!(sniff(&padded(b"GIF89a")).unwrap().mime, "image/gif");
        let mut webp = b"RIFF\0\0\0\0WEBP".to_vec();
        webp.resize(64, 0);
        assert_eq!(sniff(&webp).unwrap().mime, "image/webp");
        let mut avif = b"\0\0\0\x1cftypavif".to_vec();
        avif.resize(64, 0);
        assert_eq!(sniff(&avif).unwrap().mime, "image/avif");
    }

    #[test]
    fn recognises_video_containers() {
        let mut mp4 = b"\0\0\0\x20ftypisom".to_vec();
        mp4.resize(64, 0);
        assert_eq!(sniff(&mp4).unwrap().mime, "video/mp4");
        let mut avi = b"RIFF\0\0\0\0AVI LIST".to_vec();
        avi.resize(64, 0);
        assert_eq!(sniff(&avi).unwrap().mime, "video/x-msvideo");
        assert_eq!(sniff(&padded(&[0x1A, 0x45, 0xDF, 0xA3])).unwrap().mime, "video/x-matroska");
        let mut webm = vec![0x1A, 0x45, 0xDF, 0xA3, 0x42, 0x82, 0x84];
        webm.extend_from_slice(b"webm");
        webm.resize(64, 0);
        assert_eq!(sniff(&webm).unwrap().mime, "video/webm");
    }

    #[test]
    fn rejects_active_and_unknown_content() {
        assert!(sniff(b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>").is_none());
        assert!(sniff(b"<!DOCTYPE html><html>").is_none());
        assert!(sniff(b"MZ\x90\x00 executable").is_none());
        assert!(sniff(b"").is_none());
        let mut heic = b"\0\0\0\x18ftypheic".to_vec();
        heic.resize(64, 0);
        assert!(sniff(&heic).is_none());
    }

    #[test]
    fn mime_filters() {
        assert!(is_allowed_image_mime("image/png"));
        assert!(!is_allowed_image_mime("image/svg+xml"));
        assert!(!is_allowed_image_mime("text/html"));
        assert!(is_allowed_video_mime("video/mp4"));
        assert!(!is_allowed_video_mime("text/html"));
    }
}

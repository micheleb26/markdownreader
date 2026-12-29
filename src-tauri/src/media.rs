//! Servizio delle risorse multimediali tramite il protocollo `mdrmedia://`.
//!
//! Il frontend non fa mai richieste di rete: chiede `mdrmedia://localhost/m?doc=..&src=..` e
//! questo modulo decide se la risorsa è locale o remota, la valida, e la serve.
//! * immagini/GIF: validate (MIME + magic number), remote → cache persistente;
//! * video locali: letti a blocchi con supporto Range;
//! * video remoti: proxy Range a blocchi limitati, solo in memoria (nessuna copia su disco).

use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

use futures_util::StreamExt;

use crate::cache::Cache;
use crate::net::{self, NetError};
use crate::sniff::{self, MediaClass};

pub const MAX_IMAGE_BYTES: usize = 25 * 1024 * 1024;
/// Dimensione massima di un singolo blocco video servito (bufferizzazione minima).
pub const VIDEO_CHUNK: u64 = 4 * 1024 * 1024;

pub struct MediaResponse {
    pub status: u16,
    pub headers: Vec<(&'static str, String)>,
    pub body: Vec<u8>,
}

impl MediaResponse {
    fn error(status: u16, message: &str) -> Self {
        MediaResponse {
            status,
            headers: vec![("Content-Type", "text/plain; charset=utf-8".into())],
            body: message.as_bytes().to_vec(),
        }
    }

    fn ok_image(mime: &str, body: Vec<u8>) -> Self {
        MediaResponse { status: 200, headers: vec![("Content-Type", mime.into()), ("Cache-Control", "no-store".into())], body }
    }
}

fn net_error(e: &NetError) -> MediaResponse {
    let status = match e {
        NetError::InvalidUrl(_) | NetError::BlockedAddress => 403,
        NetError::TooLarge => 413,
        NetError::Timeout => 504,
        NetError::Http(404) | NetError::Http(410) => 404,
        _ => 502,
    };
    MediaResponse::error(status, &e.to_string())
}

/// Punto d'ingresso: `query` è la query string dell'URI, `range` l'header Range della richiesta.
pub async fn handle(cache: &Cache, query: &str, range: Option<&str>) -> MediaResponse {
    let (mut doc, mut src) = (None, None);
    for (k, v) in url::form_urlencoded::parse(query.as_bytes()) {
        match k.as_ref() {
            "doc" => doc = Some(v.into_owned()),
            "src" => src = Some(v.into_owned()),
            _ => {}
        }
    }
    let Some(src) = src.filter(|s| !s.is_empty() && s.len() <= 4096) else {
        return MediaResponse::error(400, "parametro src mancante");
    };
    let lower = src.to_ascii_lowercase();
    if lower.starts_with("http://") || lower.starts_with("https://") {
        remote(cache, &src, range).await
    } else {
        match resolve_local(doc.as_deref(), &src) {
            Ok(path) => serve_local(&path, range),
            Err(m) => MediaResponse::error(403, m),
        }
    }
}

// ---------------------------------------------------------------- locale

/// Trasforma il riferimento Markdown in un percorso di file, relativo al documento.
pub fn resolve_local(doc: Option<&str>, src: &str) -> Result<PathBuf, &'static str> {
    let cut = src.find(['#', '?']).unwrap_or(src.len());
    let decoded = percent_decode(&src[..cut]);
    if decoded.is_empty() || decoded.contains('\0') {
        return Err("percorso non valido");
    }
    // Schemi (file:, data:, javascript:, ...) non sono ammessi; "C:\" è un'unità Windows.
    if let Some(i) = decoded.find(':') {
        let is_drive = i == 1 && decoded.as_bytes()[0].is_ascii_alphabetic();
        if !is_drive && decoded[..i].chars().all(|c| c.is_ascii_alphanumeric() || "+-.".contains(c)) {
            return Err("schema non consentito");
        }
    }
    let candidate = Path::new(&decoded);
    let full = if candidate.is_absolute() {
        candidate.to_path_buf()
    } else {
        let dir = doc.map(Path::new).and_then(Path::parent).ok_or("documento di riferimento mancante")?;
        dir.join(candidate)
    };
    full.canonicalize().map_err(|_| "file non trovato")
}

fn percent_decode(s: &str) -> String {
    fn hex(b: u8) -> Option<u8> {
        (b as char).to_digit(16).map(|d| d as u8)
    }
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (hex(bytes[i + 1]), hex(bytes[i + 2])) {
                out.push(h * 16 + l);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn serve_local(path: &Path, range: Option<&str>) -> MediaResponse {
    let Ok(mut file) = File::open(path) else { return MediaResponse::error(404, "file non trovato") };
    let Ok(len) = file.metadata().map(|m| m.len()) else { return MediaResponse::error(404, "file non leggibile") };
    let mut head = [0u8; 64];
    let n = file.read(&mut head).unwrap_or(0);
    let Some(kind) = sniff::sniff(&head[..n]) else {
        return MediaResponse::error(415, "tipo di file non supportato");
    };
    match kind.class {
        MediaClass::Image => {
            if len > MAX_IMAGE_BYTES as u64 {
                return MediaResponse::error(413, "immagine troppo grande");
            }
            let mut body = Vec::with_capacity(len as usize);
            if file.seek(SeekFrom::Start(0)).and_then(|_| file.read_to_end(&mut body)).is_err() {
                return MediaResponse::error(500, "lettura non riuscita");
            }
            MediaResponse::ok_image(kind.mime, body)
        }
        MediaClass::Video => {
            let Some((start, end)) = parse_range(range, Some(len)) else {
                return range_not_satisfiable(len);
            };
            let end = end.min(start + VIDEO_CHUNK - 1).min(len - 1);
            let mut body = vec![0u8; (end - start + 1) as usize];
            if file.seek(SeekFrom::Start(start)).and_then(|_| file.read_exact(&mut body)).is_err() {
                return MediaResponse::error(500, "lettura non riuscita");
            }
            partial(kind.mime, start, end, len, body)
        }
    }
}

fn partial(mime: &str, start: u64, end: u64, total: u64, body: Vec<u8>) -> MediaResponse {
    MediaResponse {
        status: 206,
        headers: vec![
            ("Content-Type", mime.into()),
            ("Content-Range", format!("bytes {start}-{end}/{total}")),
            ("Accept-Ranges", "bytes".into()),
        ],
        body,
    }
}

fn range_not_satisfiable(total: u64) -> MediaResponse {
    let mut r = MediaResponse::error(416, "intervallo non valido");
    r.headers.push(("Content-Range", format!("bytes */{total}")));
    r
}

/// Interpreta `Range: bytes=a-b | a- | -n`. Senza header equivale a `bytes=0-`.
/// Restituisce (inizio, fine inclusa) oppure `None` se non soddisfacibile.
pub fn parse_range(header: Option<&str>, total: Option<u64>) -> Option<(u64, u64)> {
    let Some(h) = header else { return Some((0, total.map_or(u64::MAX, |t| t.saturating_sub(1)))) };
    let spec = h.trim().strip_prefix("bytes=")?;
    if spec.contains(',') {
        return None; // più intervalli: non supportato
    }
    let (a, b) = spec.split_once('-')?;
    let total_end = total.map_or(u64::MAX, |t| t.saturating_sub(1));
    let (start, end) = match (a.trim(), b.trim()) {
        ("", n) => {
            let n: u64 = n.parse().ok()?;
            let t = total?;
            (t.saturating_sub(n), t.saturating_sub(1))
        }
        (s, "") => (s.parse().ok()?, total_end),
        (s, e) => (s.parse().ok()?, e.parse::<u64>().ok()?.min(total_end)),
    };
    if start > end || total.is_some_and(|t| start >= t) {
        return None;
    }
    Some((start, end))
}

// ---------------------------------------------------------------- remoto

async fn remote(cache: &Cache, url: &str, range: Option<&str>) -> MediaResponse {
    if let Err(e) = net::validate_url(url) {
        return net_error(&e);
    }
    if looks_like_video(url) {
        return remote_video(url, range).await;
    }
    if let Some(hit) = cache.get(url) {
        return MediaResponse::ok_image(hit.mime, hit.bytes);
    }
    remote_image(cache, url).await
}

fn looks_like_video(url: &str) -> bool {
    let path = url::Url::parse(url).map(|u| u.path().to_ascii_lowercase()).unwrap_or_default();
    ["mp4", "m4v", "mov", "webm", "mkv", "avi"].iter().any(|e| path.ends_with(&format!(".{e}")))
}

async fn remote_image(cache: &Cache, url: &str) -> MediaResponse {
    let (bytes, mime) = match net::download_limited(url, MAX_IMAGE_BYTES).await {
        Ok(v) => v,
        Err(e) => return net_error(&e),
    };
    if mime.as_deref().is_some_and(|m| !sniff::is_allowed_image_mime(m)) {
        return MediaResponse::error(415, "tipo MIME non consentito");
    }
    let Some(kind) = sniff::sniff(&bytes[..bytes.len().min(64)]).filter(|k| k.class == MediaClass::Image) else {
        return MediaResponse::error(415, "il contenuto non è un'immagine supportata");
    };
    let _ = cache.put(url, &bytes); // un errore di scrittura non impedisce la visualizzazione
    MediaResponse::ok_image(kind.mime, bytes)
}

async fn remote_video(url: &str, range: Option<&str>) -> MediaResponse {
    let spec = match range.map(str::trim).and_then(|r| r.strip_prefix("bytes=")) {
        None => format!("0-{}", VIDEO_CHUNK - 1),
        Some(s) if s.starts_with('-') => format!("-{}", s[1..].parse::<u64>().unwrap_or(VIDEO_CHUNK).min(VIDEO_CHUNK)),
        Some(_) => match parse_range(range, None) {
            Some((s, e)) => format!("{s}-{}", e.min(s.saturating_add(VIDEO_CHUNK - 1))),
            None => return range_not_satisfiable(0),
        },
    };
    let resp = match net::get_range(url, &spec).await {
        Ok(r) => r,
        Err(e) => return net_error(&e),
    };
    match resp.status().as_u16() {
        206 => {}
        416 => return range_not_satisfiable(0),
        200 => return MediaResponse::error(501, "il server non supporta le richieste Range: streaming non disponibile"),
        code => return net_error(&NetError::Http(code)),
    }
    let declared = net::declared_mime(resp.headers()).unwrap_or_default();
    if !declared.is_empty() && !sniff::is_allowed_video_mime(&declared) {
        return MediaResponse::error(415, "tipo MIME video non consentito");
    }
    let Some((s, e, total)) = resp
        .headers()
        .get(reqwest::header::CONTENT_RANGE)
        .and_then(|v| v.to_str().ok())
        .and_then(parse_content_range)
    else {
        return MediaResponse::error(502, "risposta Range non valida");
    };
    let mut body = Vec::new();
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let Ok(chunk) = chunk else { return MediaResponse::error(502, "connessione interrotta") };
        if (body.len() + chunk.len()) as u64 > VIDEO_CHUNK {
            return MediaResponse::error(413, "blocco di risposta troppo grande");
        }
        body.extend_from_slice(&chunk);
    }
    let mime = if s == 0 {
        match sniff::sniff(&body[..body.len().min(64)]) {
            Some(k) if k.class == MediaClass::Video => k.mime,
            _ => return MediaResponse::error(415, "il contenuto non è un video supportato"),
        }
    } else if declared.starts_with("video/") {
        return partial(&declared, s, e, total, body);
    } else {
        "video/mp4"
    };
    partial(mime, s, e, total, body)
}

/// `bytes 0-99/1000` -> (0, 99, 1000)
pub fn parse_content_range(h: &str) -> Option<(u64, u64, u64)> {
    let rest = h.trim().strip_prefix("bytes ")?;
    let (range, total) = rest.split_once('/')?;
    let (s, e) = range.split_once('-')?;
    Some((s.parse().ok()?, e.parse().ok()?, total.parse().ok()?))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn range_parsing() {
        assert_eq!(parse_range(Some("bytes=0-99"), Some(1000)), Some((0, 99)));
        assert_eq!(parse_range(Some("bytes=500-"), Some(1000)), Some((500, 999)));
        assert_eq!(parse_range(Some("bytes=-100"), Some(1000)), Some((900, 999)));
        assert_eq!(parse_range(Some("bytes=0-5000"), Some(1000)), Some((0, 999)));
        assert_eq!(parse_range(None, Some(1000)), Some((0, 999)));
        assert_eq!(parse_range(Some("bytes=2000-"), Some(1000)), None);
        assert_eq!(parse_range(Some("bytes=5-2"), Some(1000)), None);
        assert_eq!(parse_range(Some("bytes=0-1,5-9"), Some(1000)), None);
        assert_eq!(parse_range(Some("items=0-1"), Some(1000)), None);
        assert_eq!(parse_range(Some("bytes=10-"), None), Some((10, u64::MAX)));
    }

    #[test]
    fn content_range_parsing() {
        assert_eq!(parse_content_range("bytes 0-99/1000"), Some((0, 99, 1000)));
        assert_eq!(parse_content_range("bytes 0-99/*"), None);
        assert_eq!(parse_content_range("garbage"), None);
    }

    #[test]
    fn local_resolution_is_relative_to_document_and_decodes_percent() {
        let d = tempfile::tempdir().unwrap();
        fs::create_dir(d.path().join("img")).unwrap();
        fs::write(d.path().join("img").join("my pic.png"), "x").unwrap();
        let doc = d.path().join("doc.md");
        let p = resolve_local(Some(doc.to_str().unwrap()), "img/my%20pic.png#frag").unwrap();
        assert!(p.ends_with("my pic.png"));
        assert!(resolve_local(Some(doc.to_str().unwrap()), "missing.png").is_err());
        assert!(resolve_local(None, "relative.png").is_err());
    }

    #[test]
    fn local_resolution_rejects_schemes() {
        let d = tempfile::tempdir().unwrap();
        let doc = d.path().join("doc.md");
        for bad in ["file:///etc/passwd", "javascript:alert(1)", "data:image/png;base64,AAAA", "ftp://x/a.png"] {
            assert!(resolve_local(Some(doc.to_str().unwrap()), bad).is_err(), "{bad}");
        }
    }

    fn png() -> Vec<u8> {
        let mut v = vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
        v.resize(100, 1);
        v
    }

    fn query(doc: &Path, src: &str) -> String {
        url::form_urlencoded::Serializer::new(String::new()).append_pair("doc", doc.to_str().unwrap()).append_pair("src", src).finish()
    }

    #[tokio::test]
    async fn serves_local_image_and_refuses_non_media() {
        let d = tempfile::tempdir().unwrap();
        fs::write(d.path().join("a.png"), png()).unwrap();
        fs::write(d.path().join("secret.txt"), "password=123").unwrap();
        fs::write(d.path().join("evil.svg"), "<svg><script>1</script></svg>").unwrap();
        let cache = Cache::new(d.path().join("c"), 1 << 20);
        let doc = d.path().join("doc.md");

        let ok = handle(&cache, &query(&doc, "a.png"), None).await;
        assert_eq!((ok.status, ok.body.len()), (200, 100));
        // Un file qualunque non viene mai esposto, anche se referenziato come immagine.
        assert_eq!(handle(&cache, &query(&doc, "secret.txt"), None).await.status, 415);
        assert_eq!(handle(&cache, &query(&doc, "evil.svg"), None).await.status, 415);
        assert_eq!(handle(&cache, &query(&doc, "nope.png"), None).await.status, 403);
        assert_eq!(handle(&cache, &query(&doc, "file:///c:/x.png"), None).await.status, 403);
    }

    #[tokio::test]
    async fn serves_local_video_with_ranges() {
        let d = tempfile::tempdir().unwrap();
        let mut mp4 = b"\0\0\0\x20ftypisom".to_vec();
        mp4.resize(10_000, 9);
        fs::write(d.path().join("v.mp4"), &mp4).unwrap();
        let cache = Cache::new(d.path().join("c"), 1 << 20);
        let doc = d.path().join("doc.md");

        let r = handle(&cache, &query(&doc, "v.mp4"), Some("bytes=100-199")).await;
        assert_eq!((r.status, r.body.len()), (206, 100));
        assert!(r.headers.iter().any(|(k, v)| *k == "Content-Range" && v == "bytes 100-199/10000"));
        let all = handle(&cache, &query(&doc, "v.mp4"), Some("bytes=0-")).await;
        assert_eq!((all.status, all.body.len()), (206, 10_000));
        assert_eq!(handle(&cache, &query(&doc, "v.mp4"), Some("bytes=20000-")).await.status, 416);
    }

    #[tokio::test]
    async fn remote_requests_to_internal_hosts_are_blocked() {
        let d = tempfile::tempdir().unwrap();
        let cache = Cache::new(d.path().join("c"), 1 << 20);
        let doc = d.path().join("doc.md");
        for u in ["http://127.0.0.1/a.png", "http://10.0.0.5/v.mp4", "http://169.254.169.254/x.png", "https://[::1]/a.gif"] {
            assert_eq!(handle(&cache, &query(&doc, u), None).await.status, 403, "{u}");
        }
        assert_eq!(handle(&cache, "src=", None).await.status, 400);
    }

    // ------------------------------------------------ rete (server locale di prova)

    use crate::net::RELAX_FOR_TESTS;
    use crate::testserver::{start, Route};
    use std::collections::HashMap;

    fn mp4(len: usize) -> Vec<u8> {
        let mut v = b"\0\0\0\x20ftypisom".to_vec();
        v.resize(len, 5);
        v
    }

    fn status_of(r: &MediaResponse) -> u16 {
        r.status
    }

    #[tokio::test]
    async fn remote_image_download_validation_and_cache() {
        RELAX_FOR_TESTS.with(|c| c.set(true));
        let mut routes = HashMap::new();
        routes.insert("/ok.png", Route::ok("image/png", png()));
        routes.insert("/lie.png", Route::ok("image/png", b"<html><script>1</script></html>".to_vec()));
        routes.insert("/svg", Route::ok("image/svg+xml", b"<svg xmlns='http://www.w3.org/2000/svg'><script>1</script></svg>".to_vec()));
        routes.insert("/page", Route::ok("text/html", png()));
        routes.insert("/big.png", Route::ok("image/png", {
            let mut v = png();
            v.resize(MAX_IMAGE_BYTES + 10, 0);
            v
        }));
        routes.insert("/gone.png", Route { status: 404, content_type: "text/plain", body: vec![], location: None, ranges: false });
        let origin = start(routes).await;
        let d = tempfile::tempdir().unwrap();
        let cache = Cache::new(d.path().join("c"), 1 << 24);
        let doc = d.path().join("doc.md");

        let url = format!("{origin}/ok.png");
        let first = handle(&cache, &query(&doc, &url), None).await;
        assert_eq!((first.status, first.body.len()), (200, 100));
        assert_eq!(cache.info().files, 1, "salvata in cache dopo la validazione");
        // seconda richiesta: servita dalla cache anche se il server non c'è più
        let cached = Cache::new(d.path().join("c"), 1 << 24);
        let again = handle(&cached, &query(&doc, &format!("{origin}/ok.png")), None).await;
        assert_eq!(again.status, 200);

        // il tipo reale conta più degli header HTTP
        assert_eq!(status_of(&handle(&cache, &query(&doc, &format!("{origin}/lie.png")), None).await), 415);
        assert_eq!(status_of(&handle(&cache, &query(&doc, &format!("{origin}/svg")), None).await), 415);
        assert_eq!(status_of(&handle(&cache, &query(&doc, &format!("{origin}/page")), None).await), 415);
        assert_eq!(status_of(&handle(&cache, &query(&doc, &format!("{origin}/big.png")), None).await), 413);
        assert_eq!(status_of(&handle(&cache, &query(&doc, &format!("{origin}/gone.png")), None).await), 404);
        assert_eq!(cache.info().files, 1, "i contenuti non validati non entrano in cache");
    }

    #[tokio::test]
    async fn redirects_are_followed_revalidated_and_limited() {
        RELAX_FOR_TESTS.with(|c| c.set(true));
        let mut routes = HashMap::new();
        routes.insert("/a.png", Route::ok("image/png", png()));
        routes.insert("/r1", Route::redirect("/a.png"));
        routes.insert("/evil", Route::redirect("file:///etc/passwd"));
        routes.insert("/loop", Route::redirect("/loop"));
        let origin = start(routes).await;
        let d = tempfile::tempdir().unwrap();
        let cache = Cache::new(d.path().join("c"), 1 << 24);
        let doc = d.path().join("doc.md");
        assert_eq!(handle(&cache, &query(&doc, &format!("{origin}/r1")), None).await.status, 200);
        assert_eq!(handle(&cache, &query(&doc, &format!("{origin}/evil")), None).await.status, 403);
        assert_eq!(handle(&cache, &query(&doc, &format!("{origin}/loop")), None).await.status, 502);
    }

    #[tokio::test]
    async fn remote_video_streams_in_bounded_range_chunks() {
        RELAX_FOR_TESTS.with(|c| c.set(true));
        let total = 10_000_000usize; // > blocco massimo da 4 MiB
        let mut routes = HashMap::new();
        routes.insert("/v.mp4", Route::video(mp4(total), true));
        routes.insert("/norange.mp4", Route::video(mp4(5000), false));
        let origin = start(routes).await;
        let d = tempfile::tempdir().unwrap();
        let cache = Cache::new(d.path().join("c"), 1 << 24);
        let doc = d.path().join("doc.md");

        let first = handle(&cache, &query(&doc, &format!("{origin}/v.mp4")), Some("bytes=0-")).await;
        assert_eq!(first.status, 206);
        assert_eq!(first.body.len() as u64, VIDEO_CHUNK, "un solo blocco, non l'intero file");
        assert!(first.headers.iter().any(|(k, v)| *k == "Content-Range" && v == &format!("bytes 0-{}/{total}", VIDEO_CHUNK - 1)));

        let seek = handle(&cache, &query(&doc, &format!("{origin}/v.mp4")), Some("bytes=9000000-")).await;
        assert_eq!(seek.status, 206);
        assert_eq!(seek.body.len(), total - 9_000_000);

        // niente copie permanenti: la cache resta vuota
        assert_eq!(cache.info().files, 0);

        // server senza Range: errore chiaro, nessun download completo
        let nr = handle(&cache, &query(&doc, &format!("{origin}/norange.mp4")), Some("bytes=0-")).await;
        assert_eq!(nr.status, 501);
    }

    #[tokio::test]
    async fn remote_video_rejects_non_video_content() {
        RELAX_FOR_TESTS.with(|c| c.set(true));
        let mut routes = HashMap::new();
        routes.insert("/fake.mp4", Route::video(b"<html><script>1</script></html>".to_vec().into_iter().chain(std::iter::repeat(0).take(200)).collect(), true));
        let origin = start(routes).await;
        let d = tempfile::tempdir().unwrap();
        let cache = Cache::new(d.path().join("c"), 1 << 24);
        let doc = d.path().join("doc.md");
        let r = handle(&cache, &query(&doc, &format!("{origin}/fake.mp4")), Some("bytes=0-")).await;
        assert_eq!(r.status, 415);
    }
}

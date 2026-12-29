//! Piccolo server HTTP locale usato solo nei test (loopback consentito via `RELAX_FOR_TESTS`).

use std::collections::HashMap;
use std::sync::Arc;

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

pub struct Route {
    pub status: u16,
    pub content_type: &'static str,
    pub body: Vec<u8>,
    pub location: Option<String>,
    /// Se `true` il server onora l'header Range.
    pub ranges: bool,
}

impl Route {
    pub fn ok(content_type: &'static str, body: Vec<u8>) -> Self {
        Route { status: 200, content_type, body, location: None, ranges: false }
    }
    pub fn video(body: Vec<u8>, ranges: bool) -> Self {
        Route { status: 200, content_type: "video/mp4", body, location: None, ranges }
    }
    pub fn redirect(to: &str) -> Self {
        Route { status: 302, content_type: "text/plain", body: vec![], location: Some(to.into()), ranges: false }
    }
}

/// Avvia il server su una porta casuale e restituisce l'origine (`http://127.0.0.1:porta`).
pub async fn start(routes: HashMap<&'static str, Route>) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let origin = format!("http://127.0.0.1:{}", listener.local_addr().unwrap().port());
    let routes = Arc::new(routes);
    tokio::spawn(async move {
        loop {
            let Ok((mut sock, _)) = listener.accept().await else { return };
            let routes = routes.clone();
            tokio::spawn(async move {
                let mut buf = vec![0u8; 8192];
                let n = sock.read(&mut buf).await.unwrap_or(0);
                let req = String::from_utf8_lossy(&buf[..n]).to_string();
                let path = req.split_whitespace().nth(1).unwrap_or("/").to_string();
                let range = req.lines().find_map(|l| {
                    l.to_ascii_lowercase().strip_prefix("range: bytes=").map(|r| r.trim().to_string())
                });
                let Some(route) = routes.get(path.as_str()) else {
                    let _ = sock.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").await;
                    return;
                };
                let (status, body, extra) = match (&range, route.ranges) {
                    (Some(r), true) => {
                        let (a, b) = r.split_once('-').unwrap();
                        let total = route.body.len();
                        let start: usize = a.parse().unwrap_or(0);
                        let end: usize = b.parse().map(|e: usize| e.min(total - 1)).unwrap_or(total - 1);
                        (206, route.body[start..=end].to_vec(), format!("Content-Range: bytes {start}-{end}/{total}\r\n"))
                    }
                    _ => (route.status, route.body.clone(), String::new()),
                };
                let loc = route.location.as_ref().map(|l| format!("Location: {l}\r\n")).unwrap_or_default();
                let head = format!(
                    "HTTP/1.1 {status} X\r\nContent-Type: {}\r\nContent-Length: {}\r\n{extra}{loc}Connection: close\r\n\r\n",
                    route.content_type,
                    body.len()
                );
                let _ = sock.write_all(head.as_bytes()).await;
                let _ = sock.write_all(&body).await;
            });
        }
    });
    origin
}

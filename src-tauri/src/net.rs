//! Accesso di rete controllato: è l'unico punto dell'applicazione che apre connessioni remote.
//!
//! Protezioni: solo http/https su porte note, niente credenziali nell'URL, risoluzione DNS
//! con rifiuto degli indirizzi non pubblici (SSRF), redirect seguiti a mano e rivalidati a
//! ogni salto, timeout, limite dimensionale, nessun cookie.

use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::time::Duration;

use futures_util::StreamExt;
use reqwest::header::{HeaderMap, HeaderValue};
use url::{Host, Url};

pub const MAX_REDIRECTS: usize = 5;
pub const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
pub const TOTAL_TIMEOUT: Duration = Duration::from_secs(30);
const ALLOWED_PORTS: [u16; 4] = [80, 443, 8080, 8443];
const USER_AGENT: &str = "MarkdownReader";

#[cfg(test)]
thread_local! {
    /// Solo nei test: consente il loopback e porte arbitrarie per parlare con un server locale.
    pub static RELAX_FOR_TESTS: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
}

fn relaxed() -> bool {
    #[cfg(test)]
    {
        RELAX_FOR_TESTS.with(|c| c.get())
    }
    #[cfg(not(test))]
    {
        false
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum NetError {
    InvalidUrl(&'static str),
    BlockedAddress,
    DnsFailure,
    TooManyRedirects,
    Http(u16),
    TooLarge,
    Timeout,
    Network,
}

impl std::fmt::Display for NetError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            NetError::InvalidUrl(why) => write!(f, "URL non valido: {why}"),
            NetError::BlockedAddress => write!(f, "indirizzo locale o interno non consentito"),
            NetError::DnsFailure => write!(f, "host non risolvibile"),
            NetError::TooManyRedirects => write!(f, "troppi reindirizzamenti"),
            NetError::Http(code) => write!(f, "risposta HTTP {code}"),
            NetError::TooLarge => write!(f, "risorsa troppo grande"),
            NetError::Timeout => write!(f, "timeout della richiesta"),
            NetError::Network => write!(f, "errore di rete"),
        }
    }
}

fn v4_is_public(ip: Ipv4Addr) -> bool {
    let o = ip.octets();
    !(ip.is_unspecified()
        || ip.is_loopback()
        || ip.is_private()
        || ip.is_link_local()
        || ip.is_broadcast()
        || ip.is_multicast()
        || ip.is_documentation()
        || o[0] == 0
        || (o[0] == 100 && (64..=127).contains(&o[1])) // CGNAT 100.64.0.0/10
        || (o[0] == 192 && o[1] == 0 && o[2] == 0) // 192.0.0.0/24
        || (o[0] == 198 && (o[1] == 18 || o[1] == 19)) // benchmark 198.18.0.0/15
        || o[0] >= 240) // riservato / futuro
}

fn v6_is_public(ip: Ipv6Addr) -> bool {
    if let Some(v4) = ip.to_ipv4_mapped() {
        return v4_is_public(v4);
    }
    let s = ip.segments();
    !(ip.is_unspecified()
        || ip.is_loopback()
        || ip.is_multicast()
        || (s[0] & 0xfe00) == 0xfc00 // unique local fc00::/7
        || (s[0] & 0xffc0) == 0xfe80 // link-local fe80::/10
        || (s[0] == 0x2001 && s[1] == 0x0db8) // documentazione
        || (s[0] == 0x0064 && s[1] == 0xff9b)) // NAT64: può raggiungere reti interne
}

/// `true` se l'indirizzo è instradabile pubblicamente.
pub fn ip_is_public(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => v4_is_public(v4),
        IpAddr::V6(v6) => v6_is_public(v6),
    }
}

/// Validazione sintattica (senza rete) di un URL remoto.
pub fn validate_url(raw: &str) -> Result<Url, NetError> {
    let url = Url::parse(raw).map_err(|_| NetError::InvalidUrl("sintassi"))?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err(NetError::InvalidUrl("schema non consentito"));
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err(NetError::InvalidUrl("credenziali nell'URL"));
    }
    if url.host().is_none() {
        return Err(NetError::InvalidUrl("host mancante"));
    }
    let port = url.port_or_known_default().unwrap_or(0);
    if !ALLOWED_PORTS.contains(&port) && !relaxed() {
        return Err(NetError::InvalidUrl("porta non consentita"));
    }
    Ok(url)
}

/// Risolve l'host e restituisce gli indirizzi, rifiutando tutto se anche uno solo non è pubblico.
async fn resolve_public(url: &Url) -> Result<(String, Vec<SocketAddr>), NetError> {
    let port = url.port_or_known_default().ok_or(NetError::InvalidUrl("porta"))?;
    match url.host().ok_or(NetError::InvalidUrl("host mancante"))? {
        Host::Ipv4(ip) => public_only(vec![SocketAddr::new(IpAddr::V4(ip), port)], ip.to_string()),
        Host::Ipv6(ip) => public_only(vec![SocketAddr::new(IpAddr::V6(ip), port)], ip.to_string()),
        Host::Domain(name) => {
            let lookup = tokio::time::timeout(CONNECT_TIMEOUT, tokio::net::lookup_host((name, port)))
                .await
                .map_err(|_| NetError::Timeout)?
                .map_err(|_| NetError::DnsFailure)?;
            public_only(lookup.collect(), name.to_string())
        }
    }
}

fn public_only(addrs: Vec<SocketAddr>, host: String) -> Result<(String, Vec<SocketAddr>), NetError> {
    if addrs.is_empty() {
        return Err(NetError::DnsFailure);
    }
    if !relaxed() && addrs.iter().any(|a| !ip_is_public(a.ip())) {
        return Err(NetError::BlockedAddress);
    }
    Ok((host, addrs))
}

/// Esegue una GET validata, seguendo i redirect a mano (ognuno rivalidato e ririsolto).
/// L'indirizzo verificato viene "fissato" nel client per evitare DNS rebinding.
pub async fn get_validated(raw_url: &str, extra: HeaderMap) -> Result<reqwest::Response, NetError> {
    let mut url = validate_url(raw_url)?;
    for _ in 0..=MAX_REDIRECTS {
        let (host, addrs) = resolve_public(&url).await?;
        let client = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(CONNECT_TIMEOUT)
            .timeout(TOTAL_TIMEOUT)
            .user_agent(USER_AGENT)
            .resolve_to_addrs(&host, &addrs)
            .build()
            .map_err(|_| NetError::Network)?;
        let resp = client
            .get(url.clone())
            .headers(extra.clone())
            .send()
            .await
            .map_err(|e| if e.is_timeout() { NetError::Timeout } else { NetError::Network })?;
        if resp.status().is_redirection() {
            let loc = resp
                .headers()
                .get(reqwest::header::LOCATION)
                .and_then(|v| v.to_str().ok())
                .ok_or(NetError::Network)?;
            let next = url.join(loc).map_err(|_| NetError::InvalidUrl("redirect"))?;
            url = validate_url(next.as_str())?;
            continue;
        }
        return Ok(resp);
    }
    Err(NetError::TooManyRedirects)
}

/// Scarica un corpo con limite dimensionale rigido (controllo su Content-Length e sui byte letti).
pub async fn download_limited(raw_url: &str, max_bytes: usize) -> Result<(Vec<u8>, Option<String>), NetError> {
    let resp = get_validated(raw_url, HeaderMap::new()).await?;
    if !resp.status().is_success() {
        return Err(NetError::Http(resp.status().as_u16()));
    }
    if resp.content_length().is_some_and(|l| l > max_bytes as u64) {
        return Err(NetError::TooLarge);
    }
    let mime = declared_mime(resp.headers());
    let mut body = Vec::new();
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|e| if e.is_timeout() { NetError::Timeout } else { NetError::Network })?;
        if body.len() + chunk.len() > max_bytes {
            return Err(NetError::TooLarge);
        }
        body.extend_from_slice(&chunk);
    }
    Ok((body, mime))
}

/// Richiede un intervallo di byte (`spec` è la parte dopo `bytes=`, es. `0-1023` o `-500`).
pub async fn get_range(raw_url: &str, spec: &str) -> Result<reqwest::Response, NetError> {
    let mut headers = HeaderMap::new();
    let value = HeaderValue::from_str(&format!("bytes={spec}")).map_err(|_| NetError::Network)?;
    headers.insert(reqwest::header::RANGE, value);
    headers.insert(reqwest::header::ACCEPT_ENCODING, HeaderValue::from_static("identity"));
    get_validated(raw_url, headers).await
}

/// MIME dichiarato dal server, senza parametri e in minuscolo.
pub fn declared_mime(headers: &HeaderMap) -> Option<String> {
    headers
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(|v| v.split(';').next().unwrap_or("").trim().to_ascii_lowercase())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn public(s: &str) -> bool {
        ip_is_public(s.parse().unwrap())
    }

    #[test]
    fn blocks_internal_ipv4() {
        for ip in [
            "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254",
            "0.0.0.0", "100.64.0.1", "255.255.255.255", "224.0.0.1", "198.18.0.1", "240.0.0.1",
        ] {
            assert!(!public(ip), "{ip} dovrebbe essere bloccato");
        }
    }

    #[test]
    fn allows_public_ipv4() {
        for ip in ["8.8.8.8", "1.1.1.1", "93.184.216.34", "172.32.0.1"] {
            assert!(public(ip), "{ip} dovrebbe essere consentito");
        }
    }

    #[test]
    fn blocks_internal_ipv6() {
        for ip in ["::1", "::", "fc00::1", "fd12:3456::1", "fe80::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "64:ff9b::7f00:1"] {
            assert!(!public(ip), "{ip} dovrebbe essere bloccato");
        }
        assert!(public("2606:4700:4700::1111"));
    }

    #[test]
    fn url_validation() {
        assert!(validate_url("https://example.com/a.png").is_ok());
        assert!(validate_url("http://example.com:8080/a.png").is_ok());
        for bad in [
            "file:///etc/passwd", "ftp://example.com/a.png", "javascript:alert(1)", "data:image/png;base64,AAAA",
            "https://user:pw@example.com/a.png", "https://example.com:22/a.png", "not a url",
        ] {
            assert!(validate_url(bad).is_err(), "{bad} dovrebbe essere rifiutato");
        }
    }

    #[tokio::test]
    async fn rejects_loopback_and_private_literals_before_connecting() {
        for u in ["http://127.0.0.1/a.png", "http://[::1]/a.png", "http://192.168.0.10/a.png", "http://169.254.169.254/latest/meta-data"] {
            assert_eq!(get_validated(u, HeaderMap::new()).await.unwrap_err(), NetError::BlockedAddress, "{u}");
        }
    }

    #[tokio::test]
    async fn rejects_localhost_by_dns() {
        let err = get_validated("http://localhost/a.png", HeaderMap::new()).await.unwrap_err();
        assert!(matches!(err, NetError::BlockedAddress | NetError::DnsFailure));
    }
}

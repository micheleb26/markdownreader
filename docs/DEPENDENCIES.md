# Dipendenze e licenze

Licenza del progetto: **MIT** (permissiva, nota, compatibile con tutte le dipendenze sotto; Apache-2.0 avrebbe aggiunto
la clausola brevetti ma senza vantaggi concreti qui).

## Scelte e alternative

| Esigenza | Scelta | Alternative valutate | Motivo |
|---|---|---|---|
| Framework desktop | Tauri 2 (stabile 2.13) | Electron | richiesto; binario ~10 MB e WebView di sistema |
| Motore Markdown | `react-markdown` + `remark-gfm` + `rehype-raw` + `rehype-sanitize` + `rehype-slug` | `markdown-it`+DOMPurify (più leggero, produce stringhe HTML: i media dovrebbero essere ri-agganciati al DOM); `marked`; `micromark` diretto | produce nodi React (nessun `dangerouslySetInnerHTML`), i componenti `img/a/video` si sostituiscono per delegare il media; pipeline di sanitizzazione standard. Costo: bundle JS ~600 kB (184 kB gzip) |
| Ricerca | CSS Custom Highlight API + TreeWalker | `mark.js`, modifica del DOM | nessuna dipendenza, non altera il DOM di React; supportata da WebView2/WebKitGTK/WKWebView recenti |
| Rete | `reqwest` 0.12 (`rustls-tls`, `stream`) | `ureq` (sincrono), `hyper` diretto | async, client "fissabile" a IP verificati; `rustls` evita OpenSSL/cmake; DNS con `tokio` |
| Dialoghi file | `tauri-plugin-dialog` | `rfd` | plugin ufficiale |
| Apertura link | `open` | `tauri-plugin-opener` | nessun permesso aggiuntivo nel frontend; schema validato in Rust |
| Hash cache | `sha2` | `blake3` | già universale |
| Codifica testo | `encoding_rs` | `chardetng` | basta UTF-8/UTF-16/Windows-1252 |
| Formato dati | JSON (`serde_json`) | SQLite | 20 voci: JSON è più leggero |
| Immagini | WebView | crate `image` | niente decodifica lato app, nessuna superficie aggiuntiva |
| Video | `<video>` nativo | libmpv, FFmpeg | vedi [VIDEO.md](VIDEO.md) |

Nessuna dipendenza di telemetria, aggiornamento automatico o servizi online.

## Licenze (alberi di produzione effettivi)

- **JS** — 122 pacchetti: MIT (118), ISC (2), BSD-2-Clause (1), Apache-2.0 OR MIT (1).
- **Rust** — 293 crate: in prevalenza MIT / Apache-2.0 (anche in doppia licenza), poi BSD-3-Clause, ISC, Zlib, Unicode-3.0, Unlicense, CC0.
  **MPL-2.0** (copyleft debole, a livello di file): `cssparser`, `cssparser-macros`, `selectors`, `dtoa-short`, `option-ext`
  (dipendenze transitive di Tauri). Non impone nulla al codice del progetto; se si ridistribuiscono binari occorre
  mettere a disposizione i sorgenti di quelle crate (sono pubbliche su crates.io). Nessuna GPL/LGPL/AGPL nell'albero.
- **Runtime di sistema** (non distribuiti): WebView2 (Microsoft), WebKitGTK (LGPL), WKWebView (Apple); i codec sono quelli del sistema,
  il progetto non li include né li ridistribuisce (nessun problema di brevetti H.264/H.265 a carico del progetto).

Aggiornare questa sezione con `cargo metadata` / `npm ls --omit=dev` a ogni modifica delle dipendenze.

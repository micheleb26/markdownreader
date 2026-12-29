# Test

Dalla radice del repository:

```powershell
npm test                          # 164 test Vitest (frontend)
cd src-tauri; cargo test --lib    # 49 test Rust (backend)
```

| Requisito (istruzioni.md §17) | Dove |
|---|---|
| Apertura documenti, codifiche, errori | `documents.rs`; `tests/app.test.tsx` (apertura, drag&drop, errori, argomento di avvio) |
| Rendering Markdown | `tests/markdown.test.tsx` |
| Ricerca | `tests/search.test.tsx`, `tests/app.test.tsx` (Ctrl/Cmd+F, successivo/precedente, ESC, nessun risultato, 3000 paragrafi < 1 s) |
| Quattro temi | `tests/themes.test.ts` |
| Stampa | `tests/print.test.ts` + prova reale: PDF generato dal WebView con tema Dark → 2 pagine bianche, senza UI |
| Immagini locali e remote | `media.rs` (server locale di prova, SSRF, MIME, magic number, limite dimensione), `tests/media.test.tsx` |
| Annotazioni, disegno, PDF | `annotations.rs`, `pdf.rs`; `tests/annotations-core.test.tsx`, `annotations-store.test.tsx`, `annotations-ui.test.tsx` + prova reale: file laterale creato, ripristino alla riapertura, PDF A4 con evidenziazioni/appunti/tratti |
| GIF animate | stesse vie delle immagini (GIF riconosciuta e servita intatta); animazione verificata nel WebView reale |
| Cache e cancellazione | `cache.rs` (round-trip, LRU, file corrotti, rifiuto non-immagini, clear) + `tests/app.test.tsx` (conferma) |
| Storico, rimozione singola, svuotamento | `recent.rs` + `tests/app.test.tsx` |
| Video locali | `media.rs` (Range) + prova reale su MP4/MKV/WebM/AVI |
| Streaming | `media.rs` (blocchi limitati, seek, server senza Range, contenuto falso) + prova reale su sorgenti pubbliche |
| Formati e codec | tabella in [VIDEO.md](VIDEO.md) (solo Windows verificato) |
| Sicurezza del rendering | `tests/security.test.tsx`, `tests/architecture.test.ts` (CSP, capability) |
| Separazione renderer/backend | `tests/architecture.test.ts` |
| Sostituibilità motore video | `tests/media.test.tsx` |
| Portable | prova manuale: `portable.flag` → dati in `Data\`, nessuna scrittura nel profilo |

## Non automatizzato
- La finestra di stampa del sistema (`print_page`) e il dialogo «Apri…» nativo: verificati solo a livello di codice.
- Linux/macOS: video, stampa, interfaccia su un desktop reale.
- CI: da configurare (GitHub Actions su `windows-latest`, `ubuntu-latest`, `macos-latest`).

## Prove manuali via DevTools
Con `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333` si può collegare un client CDP all'app
compilata (stesso metodo usato per le verifiche sopra).

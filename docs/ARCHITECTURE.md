# Architettura

```
┌──────────────────────────── Frontend (WebView, React/TypeScript) ───────────────────────────┐
│  App (UI)                                                                                    │
│   ├─ modules/markdown  MarkdownEngine (interfaccia) ─ reactMarkdownEngine ─ MarkdownView     │
│   ├─ modules/media     MediaBlock → MediaImage | MediaVideo ─ VideoEngine (interfaccia)      │
│   ├─ modules/search    findMatches + CSS Custom Highlight                                    │
│   ├─ modules/themes    registro + variabili CSS     modules/print  @media print              │
│   ├─ modules/documents link e percorsi              modules/recent / settings (UI)           │
│   └─ modules/backend   interfaccia Backend ── tauriBackend.ts  (UNICO import di @tauri-apps) │
└──────────────────────────────┬───────────────────────────────────────────────────────────────┘
                               │ comandi Tauri (permessi uno per uno)  +  protocollo mdrmedia://
┌──────────────────────────────┴──────────────── Backend (Rust) ───────────────────────────────┐
│ commands ─ documents (lettura/codifica) ─ recent ─ settings ─ paths (portable/standard)       │
│ media (protocollo mdrmedia) ─ net (SSRF, redirect, limiti) ─ cache (SHA-256, LRU) ─ sniff     │
└───────────────────────────────────────────────────────────────────────────────────────────────┘
```

## Lingue
I testi stanno in `src/modules/i18n/<lingua>.ts`; `en.ts` definisce le chiavi e TypeScript segnala quelle mancanti. Il backend Rust non produce testi per l'utente ma codici `E_…` (con eventuale `|dettaglio`), tradotti dal frontend. Per aggiungere una lingua: nuovo file, voce in `LANGUAGES`/`DICTIONARIES` e nella lista di `settings.rs`.

## Editor
- `modules/editor/milkdown.ts` è l'unico file che conosce Milkdown/ProseMirror; l'interfaccia usa `EditorHandle`.
- `modules/editor/blocks.ts` divide il sorgente in blocchi e al salvataggio ricopia identici quelli non toccati.
- `modules/annotations/prune.ts` confronta il documento visualizzato prima e dopo e scarta le annotazioni senza riferimento certo.
- `src-tauri/src/editor.rs` fa backup e scrittura atomica (mantiene codifica e BOM); scrive solo documenti aperti nella sessione.
- Con `freezePrototype` attivo Milkdown richiede la correzione in testa a `milkdown.ts` (verificata da `tests/editor-frozen.test.ts`): va ricontrollata aggiornando la libreria.

## Responsabilità

| Frontend | Backend |
|---|---|
| Interpretare il Markdown, sanitizzare l'HTML, visualizzare | Leggere file e decodificarli (nessuna conoscenza del Markdown) |
| Temi, ricerca, stampa, interfaccia | Percorsi, cache, storico, preferenze |
| Scegliere *come mostrare* una risorsa (img/video) | Decidere *se e come ottenerla*: validazione, rete, cache |

Il frontend non effettua **mai** richieste di rete: la CSP vieta ogni origine esterna. Le risorse si chiedono al
backend tramite URL `mdrmedia://localhost/m?doc=<documento>&src=<riferimento>` (su Windows
`http://mdrmedia.localhost/…`).

## Interfaccia del renderer Markdown

`src/modules/markdown/engine.ts`:

```ts
interface MarkdownEngine { readonly id: string; render(source: string, ctx: RenderContext): ReactNode }
interface RenderContext { renderMedia(ref: MediaRef): ReactNode; onLink(href: string): void }
```

Il motore identifica le risorse (`MediaRef`) e le consegna a `ctx.renderMedia`: non carica, valida né cache nulla.
Non conosce Tauri né il backend (verificato da `tests/architecture.test.ts`). Il backend Rust non contiene logica Markdown.

### Sostituire il motore Markdown

1. Creare `src/modules/markdown/<nuovoMotore>.tsx` che esporti un oggetto `MarkdownEngine`.
2. Applicare **sempre** una sanitizzazione equivalente a `sanitizeSchema.ts` (vedi `tests/security.test.tsx`).
3. Registrarlo in `registry.ts` (`current = nuovoMotore`) o chiamando `setMarkdownEngine`.
4. Eseguire `npm test`: i test di rendering e sicurezza valgono per qualunque motore. Nessuna modifica a Rust.

### Sostituire il motore video

`src/modules/media/video/engine.ts` definisce `VideoEngine { id, Player }` (props: `src`, `title`, `onError`).
Predefinito: elemento `<video>` del WebView (`nativeVideoEngine.tsx`). Registrare un altro motore con
`setVideoEngine`. Il motore riceve un URL già risolto e ignora Markdown, Tauri e provenienza del file.
Vedi [VIDEO.md](VIDEO.md).

## Moduli e file principali

| Area | File |
|---|---|
| Lettura documenti | `src-tauri/src/documents.rs`, comandi in `commands.rs` |
| Risorse multimediali | `media.rs` (protocollo), `net.rs`, `sniff.rs`, `src/modules/media/*` |
| Cache | `src-tauri/src/cache.rs` |
| Documenti recenti | `recent.rs`, `src/modules/recent/*` |
| Preferenze | `settings.rs` |
| Percorsi / portable | `paths.rs` |
| Ricerca | `src/modules/search/*` |
| Temi | `src/modules/themes/{themes.ts,themes.css}` |
| Stampa | `src/modules/print/print.css`, comando `print_page` |
| Costanti | `src/core/constants.ts`; lato Rust in testa a ciascun modulo |

## Cache

`%LOCALAPPDATA%\MarkdownReader\Cache\` (Windows), `~/.cache/markdown-reader/` (Linux, XDG), `~/Library/Caches/MarkdownReader/` (macOS).
Chiave = SHA-256 dell'URL; solo immagini/GIF validate con il magic number; limite 200 MiB con eliminazione dei meno
recenti (mtime aggiornato a ogni lettura); scrittura atomica (file temporaneo + rename). **I video non vanno mai in cache**:
vengono serviti a blocchi da 4 MiB solo in memoria (buffering minimo, nulla da ripulire alla chiusura).
«Cancella cache» elimina solo quella cartella e riporta i file in uso non eliminati.

## Documenti recenti e preferenze

JSON in `%APPDATA%\MarkdownReader\` (`recent.json`, `settings.json`), max 20 voci, indipendenti dalla cache.
La rimozione di una voce non tocca mai il documento.

## Modalità portable

Se è impostata `MDREADER_PORTABLE_DATA` o accanto all'eseguibile c'è `portable.flag`, tutto vive in `Data\`
(`Settings\`, `Cache\`, `WebView2\`) e non si scrive nel profilo di sistema (verificato). Vedi [PACKAGING.md](PACKAGING.md).

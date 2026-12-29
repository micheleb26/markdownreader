# Markdown Reader

Lettore desktop di documenti Markdown (`.md`): semplice, leggero, veloce e sicuro.
Tauri 2 + React + Rust. Gratuito, open source (MIT), **senza pubblicità, telemetria o tracciamento**;
i documenti locali si leggono senza connessione Internet.

> Stato: sviluppo attivo. Compilato e testato su **Windows x86_64**; compilazione Linux verificata in Docker;
> macOS non ancora verificato; installer Windows (NSIS) prodotto e provato; pacchetto PortableApps.com (.paf.exe) prodotto e provato; Linux/macOS non ancora
> pacchettizzati (vedi [docs/PACKAGING.md](docs/PACKAGING.md)).

## Caratteristiche

- **Schede** (fino a 10) riaperte all'avvio, nuovo documento e «Salva con nome».
- **Editor visuale** (WYSIWYG) del Markdown, con copie `.bak` e salvataggio che lascia intatti i blocchi non modificati.
- Sola lettura (non è un editor): CommonMark + GFM (tabelle, liste di attività, testo barrato), HTML incorporato sanitizzato.
- Apertura con finestra nativa, trascinamento del file, o «Apri con» dal sistema operativo; gestione di UTF-8/UTF-16/Windows-1252.
- Ricerca nel testo visualizzato (`Ctrl+F` / `Cmd+F`), con conteggio, successivo/precedente, `Esc` per chiudere.
- Quattro temi: Light, Dark, Sepia/Warm, Paper (preferenza salvata in locale).
- Stampa con stile dedicato (indipendente dal tema), tramite la stampa del sistema operativo.
- Evidenziazione, sottolineatura, appunti e disegno a mano libera, salvati in `.nomefile.md.json` accanto al documento ([docs/ANNOTATIONS.md](docs/ANNOTATIONS.md)); esportazione in PDF.
- Interfaccia in inglese, italiano, spagnolo, francese, tedesco e portoghese; selezione, copia e menu del tasto destro.
- Immagini locali e remote, GIF animate, cache locale con limite e funzione «Cancella cache».
- Video MP4/MKV/AVI/WebM locali e in streaming (HTTP Range), solo su azione esplicita per i remoti.
- Documenti recenti (rimozione singola o totale, senza mai toccare i file).
- Modalità portable (PortableApps.com: vedi documentazione di packaging).

Elementi Markdown supportati: titoli, paragrafi, grassetto/corsivo/barrato, elenchi ordinati/non/annidati,
citazioni, link, immagini, GIF, video, tabelle, codice (inline e a blocchi, solo testo), linee orizzontali,
liste di attività, HTML sicuro (`details`, `kbd`, `sub`, `sup`, tabelle…). Non supportati: SVG, formule, diagrammi,
evidenziazione sintattica del codice, note a piè pagina.

## Sistemi supportati

| Piattaforma | Stato |
|---|---|
| Windows 10/11 x86_64 (WebView2) | compilato e testato |
| Linux x86_64 / ARM64 (WebKitGTK 4.1) | compilato in Docker; test video su desktop reale da fare |
| macOS Apple Silicon / Intel (WKWebView) | non ancora compilato né testato |

## Sviluppo e compilazione

### Prerequisiti (da installare, non sono inclusi)
- **Rust** stabile ≥ 1.77 ([rustup](https://rustup.rs)) e **Node.js** ≥ 20.19 con npm.
- **Windows**: «Build Tools per Visual Studio» con il carico *Sviluppo desktop con C++*, toolchain Rust `x86_64-pc-windows-msvc`;
  WebView2 (già presente in Windows 10/11 aggiornati).
- **Linux** (Debian/Ubuntu): `libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev libjavascriptcoregtk-4.1-dev libssl-dev libxdo-dev librsvg2-dev build-essential pkg-config`
  (elenco di riferimento: [docker/linux-build.Dockerfile](docker/linux-build.Dockerfile)).
- **macOS**: Xcode Command Line Tools (non ancora verificato).

### Dopo il clone
Tutti i comandi dalla **radice del repository**:

```powershell
npm ci                                 # dipendenze JavaScript (quelle Rust si scaricano alla prima compilazione)
npm run tauri dev                      # sviluppo con ricarica a caldo (la prima volta compila il backend: qualche minuto)
npm test                               # test frontend
cd src-tauri; cargo test --lib         # test backend
npx tauri build --no-bundle            # eseguibile release senza installer
```

L'eseguibile risulta in `src-tauri/target/release/markdown-reader(.exe)`.
Usare sempre `tauri build` per gli eseguibili: un semplice `cargo build --release` non incorpora il frontend e l'app
cercherebbe il server di sviluppo. Se `rustc` termina con un errore improvviso (es. `STATUS_ACCESS_VIOLATION`) basta rilanciare il comando.

### Dove modificare
| Cosa | Dove |
|---|---|
| Interfaccia, temi, ricerca, stampa, rendering Markdown, video | `src/` (React + TypeScript) |
| File, cache, rete, storico, preferenze, protocollo multimediale | `src-tauri/src/` (Rust) |
| Sostituire il motore Markdown o video | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |

Aggiungendo un comando Tauri vanno aggiornati sia `src-tauri/build.rs` sia `src-tauri/capabilities/default.json`
(un test lo verifica). Il renderer Markdown e il modulo video non devono importare `@tauri-apps/*`: solo
`src/modules/backend/tauriBackend.ts` può farlo (verificato da `tests/architecture.test.ts`).

### Pacchetti
- Installer Windows: `npx tauri build --bundles nsis` (output in `src-tauri/target/release/bundle/nsis/`).
- Portable Windows: dopo la build, `powershell -File scripts/make-portable.ps1` (output in `out/windows/`).
- Linux da Windows con Docker Desktop attivo: `powershell -File scripts/build-linux-docker.ps1` (output in `out/linux/`).
Dettagli e limiti in [docs/PACKAGING.md](docs/PACKAGING.md).

## Test

Dalla radice del repository:

```powershell
npm test                                # frontend (Vitest)
cd src-tauri; cargo test --lib          # backend (Rust)
```

Dettagli in [docs/TESTING.md](docs/TESTING.md). Documenti di prova in `samples/`.

## Utilizzo

Guida completa: [docs/USER_GUIDE.md](docs/USER_GUIDE.md). In breve: `Ctrl+O` apri, `Ctrl+F` cerca, `Ctrl+P` stampa,
menu «Recenti», selettore del tema, «Impostazioni» → «Cancella cache».

## Documentazione tecnica

- [Architettura e moduli](docs/ARCHITECTURE.md) — compreso come sostituire il motore Markdown o video
- [Sicurezza](docs/SECURITY.md)
- [Video: motore, codec, limiti](docs/VIDEO.md)
- [Dipendenze e licenze](docs/DEPENDENCIES.md)
- [Decisioni e assunti](docs/DECISIONS.md)
- [Packaging e distribuzione](docs/PACKAGING.md)

## Screenshot

Gli screenshot ufficiali verranno aggiunti con la prima release; si possono generare aprendo `samples/demo.md`.

## Licenza

[MIT](LICENSE). Le dipendenze hanno licenze permissive compatibili; dettagli in
[docs/DEPENDENCIES.md](docs/DEPENDENCIES.md).

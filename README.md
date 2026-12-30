# Markdown Reader

Desktop reader for Markdown (`.md`) documents: simple, lightweight, fast and secure.
Tauri 2 + React + Rust. Free, open source (MIT), **with no ads, telemetry or tracking**;
local documents are read without an Internet connection.

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/Y5V52DD6XO)

> Status: under active development. Built and tested on **Windows x86_64**; Linux build verified in Docker;
> macOS not verified yet; Windows installer (NSIS) built and tried; PortableApps.com package (.paf.exe) built and tried; Linux packages built in Docker; macOS not
> packaged yet (see [docs/PACKAGING.md](docs/PACKAGING.md)).

| Light | Dark | Sepia |
|:---:|:---:|:---:|
| ![Markdown Reader, light theme](docs/images/theme-light.png) | ![Markdown Reader, dark theme](docs/images/theme-dark.png) | ![Markdown Reader, sepia theme](docs/images/theme-sepia.png) |

## Features

- **Tabs** (up to 10) reopened at startup, new document and “Save as”.
- **Visual editor** (WYSIWYG) for Markdown, with `.bak` copies and saving that leaves unmodified blocks untouched.
- Reading view: CommonMark + GFM (tables, task lists, strikethrough), sanitized embedded HTML.
- Open with the native dialog, by dragging the file, or with “Open with” from the operating system; handles UTF-8/UTF-16/Windows-1252.
- Search in the displayed text (`Ctrl+F` / `Cmd+F`), with match count, next/previous, `Esc` to close.
- Four themes: Light, Dark, Sepia/Warm, Paper (preference saved locally).
- Printing with a dedicated style (independent of the theme), through the operating system's printing.
- Highlighting, underlining, notes and freehand drawing, saved in `.filename.md.json` next to the document ([docs/ANNOTATIONS.md](docs/ANNOTATIONS.md)); PDF export.
- Interface and user guide in English, Italian, Spanish, French, German and Portuguese; selection, copy and right-click menu.
- Local and remote images, animated GIFs, local cache with a size limit and a “Clear cache” function.
- Local and streaming MP4/MKV/AVI/WebM video (HTTP Range); remote videos only on explicit action.
- Recent documents (remove one or all, without ever touching the files).
- Portable mode (PortableApps.com: see the packaging documentation).

Supported Markdown elements: headings, paragraphs, bold/italic/strikethrough, ordered/unordered/nested lists,
quotes, links, images, GIFs, video, tables, code (inline and blocks, plain text only), horizontal rules,
task lists, safe HTML (`details`, `kbd`, `sub`, `sup`, tables…). Not supported: SVG, formulas, diagrams,
code syntax highlighting, footnotes.

## Supported systems

| Platform | Status |
|---|---|
| Windows 10/11 x86_64 (WebView2) | built and tested |
| Linux x86_64 / ARM64 (WebKitGTK 4.1) | built in Docker; video testing on a real desktop still to do |
| macOS Apple Silicon / Intel (WKWebView) | not built or tested yet |

## Development and building

### Prerequisites (to be installed, not included)
- Stable **Rust** ≥ 1.77 ([rustup](https://rustup.rs)) and **Node.js** ≥ 20.19 with npm.
- **Windows**: “Build Tools for Visual Studio” with the *Desktop development with C++* workload, Rust toolchain `x86_64-pc-windows-msvc`;
  WebView2 (already present on up-to-date Windows 10/11).
- **Linux** (Debian/Ubuntu): `libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev libjavascriptcoregtk-4.1-dev libssl-dev libxdo-dev librsvg2-dev build-essential pkg-config`
  (reference list: [docker/linux-build.Dockerfile](docker/linux-build.Dockerfile)).
- **macOS**: Xcode Command Line Tools (not verified yet).

### After cloning
All commands from the **repository root**:

```powershell
npm ci                                 # JavaScript dependencies (Rust ones are downloaded at the first build)
npm run tauri dev                      # development with hot reload (the first run compiles the backend: a few minutes)
npm test                               # frontend tests
cd src-tauri; cargo test --lib         # backend tests
npx tauri build --no-bundle            # release executable without installer
```

The executable ends up in `src-tauri/target/release/markdown-reader(.exe)`.
Always use `tauri build` for executables: a plain `cargo build --release` does not embed the frontend and the app
would look for the development server. If `rustc` stops with a sudden error (e.g. `STATUS_ACCESS_VIOLATION`), just run the command again.

### Where to make changes
| What | Where |
|---|---|
| Interface, themes, search, printing, Markdown rendering, video | `src/` (React + TypeScript) |
| Files, cache, network, history, preferences, media protocol | `src-tauri/src/` (Rust) |
| Replacing the Markdown or video engine | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| User guide, one file per language | `packaging/portableapps/help_*.html` |

When adding a Tauri command, update both `src-tauri/build.rs` and `src-tauri/capabilities/default.json`
(a test checks this). The Markdown renderer and the video module must not import `@tauri-apps/*`: only
`src/modules/backend/tauriBackend.ts` may (checked by `tests/architecture.test.ts`).

### Packages
- Windows installer: `npx tauri build --bundles nsis` (output in `src-tauri/target/release/bundle/nsis/`).
- Windows portable: after the build, `powershell -File scripts/make-portable.ps1` (output in `out/windows/`).
- Linux from Windows with Docker Desktop running: `powershell -File scripts/build-packages.ps1` builds tar.gz, deb, rpm,
  Arch and Void packages for x86_64 and ARM64 (output in `out/packages/dist/`).

Details and limits in [docs/PACKAGING.md](docs/PACKAGING.md).

## Tests

From the repository root:

```powershell
npm test                                # frontend (Vitest)
cd src-tauri; cargo test --lib          # backend (Rust)
```

Details in [docs/TESTING.md](docs/TESTING.md). Sample documents in `samples/`.

## Usage

Full guide: [docs/USER_GUIDE.md](docs/USER_GUIDE.md). In short: `Ctrl+O` open, `Ctrl+F` search, `Ctrl+P` print,
“Recent” menu, theme picker, “Settings” → “Clear cache”. The illustrated guide opens from the app, in the interface language.

## Technical documentation

The documents in `docs/` are written in Italian, except the security document, which is in English.

- [Architecture and modules](docs/ARCHITECTURE.md) — including how to replace the Markdown or video engine
- [Security](docs/SECURITY.md)
- [Video: engine, codecs, limits](docs/VIDEO.md)
- [Dependencies and licenses](docs/DEPENDENCIES.md)
- [Decisions and assumptions](docs/DECISIONS.md)
- [Packaging and distribution](docs/PACKAGING.md)

## License

[MIT](LICENSE). Dependencies have compatible permissive licenses; details in
[docs/DEPENDENCIES.md](docs/DEPENDENCIES.md).

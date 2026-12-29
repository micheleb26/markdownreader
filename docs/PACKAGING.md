# Packaging e distribuzione

**Stato:** Windows — installer NSIS prodotto e provato; pacchetto PortableApps.com (.paf.exe) prodotto e provato. Linux: deb, rpm, Arch, xbps e tar.gz. macOS: non ancora pacchettizzato.

## Windows

### Installer (NSIS) — fatto
```powershell
npx tauri build --bundles nsis        # dalla radice del repo
```
Output: `src-tauri/target/release/bundle/nsis/Markdown Reader_0.1.0_x64-setup.exe` (~2 MiB, installazione per-utente, senza amministratore;
scarica il bootstrapper di WebView2 se manca). Provato: installazione silenziosa (`/S /D=<cartella>`), voce in «App e funzionalità»,
collegamento nel menu Start, disinstallazione che rimuove tutto. Associazione `.md`/`.markdown` dichiarata in `tauri.conf.json`.
Non firmato: Windows SmartScreen mostrerà un avviso finché non si acquista un certificato di firma del codice.
MSI (WiX) disponibile con `--bundles msi` (non provato).

### Portable PortableApps.com — fatto
```powershell
npx tauri build --no-bundle
powershell -File scripts/make-portable.ps1
```
Output in `out/windows/`: cartella `MarkdownReaderPortable/`, `MarkdownReaderPortable-<versione>.zip` e
`MarkdownReaderPortable_<versione>.paf.exe` (sorgenti in `packaging/portableapps/`). La guida è un file per lingua (`help_en-US.html`, `help_it-IT.html`, …) con immagini
in `Other/Help/Images/`; `help.html`, richiesto dall'installer, è l'indice che rimanda alle lingue. L'app apre il file della lingua
dell'interfaccia (inglese per le altre); aggiungendo una lingua va aggiornata anche `help_file` in `src-tauri/src/commands.rs`.
Servono *PortableApps.com Launcher* e *PortableApps.com Installer* in `%LOCALAPPDATA%`; se mancano, lo script salta quei passaggi
(senza launcher lo zip non è davvero portable).

Il launcher imposta `MDREADER_PORTABLE_DATA=%PAL:DataDir%`. Provato: avvio tramite `MarkdownReaderPortable.exe` con dati in `Data\`,
e installazione del `.paf.exe` in una cartella temporanea. Zip e `.paf.exe` non contengono dati utente; lo script conserva la
cartella `Data\` già presente in `out/windows/`.

Prima di pubblicare: rivedere `appinfo.ini` (categoria, homepage) e usare il *PortableApps.com Validator* (non eseguito).
Requisito sul PC ospite: WebView2 Runtime (presente in Windows 10/11 aggiornati).
- Architettura: x86_64 (ARM64 valutabile con `aarch64-pc-windows-msvc`).

## Linux

```powershell
powershell -File scripts/build-packages.ps1              # amd64 e arm64, poi le prove di installazione
powershell -File scripts/build-packages.ps1 -Arch amd64 -SkipTests
```
Output in `out/packages/dist/`: `.tar.gz` (albero `usr/`), `.deb`, `.rpm`, `.pkg.tar.zst` (Arch) e `.xbps` (Void).
Lo script sostituisce in `dist/` solo i pacchetti delle architetture compilate, e solo se la compilazione riesce.

Un solo binario per architettura, compilato su Ubuntu 22.04 (glibc 2.35, WebKitGTK 4.1); arm64 è cross-compilato.
Il layout (eseguibile, `.desktop`, icone, guida) viene dal `.deb` di Tauri, i pacchetti li crea nfpm
(`packaging/linux/nfpm.yaml`), quello di Void `xbps-create`.

| Pacchetto | Distribuzioni |
|---|---|
| `.deb` | Debian 12+, Ubuntu 22.04+ e derivate |
| `.rpm` | Fedora, AlmaLinux/Rocky/RHEL 10 (serve EPEL), openSUSE Tumbleweed |
| `.pkg.tar.zst` | Arch e derivate |
| `.xbps` | Void (glibc; non musl) |

**Non coperte:** RHEL/AlmaLinux/Rocky 9 e CentOS Stream 9 offrono solo WebKitGTK 4.0, mentre Tauri 2 richiede la 4.1
(servirebbe un Flatpak). Void musl richiederebbe una compilazione a parte.

I pacchetti non sono firmati. Il video richiede i plugin GStreamer della distribuzione.

## macOS (non verificato)
`.app`/`.dmg` con `tauri build`. Firma con Developer ID e notarizzazione (`APPLE_*` variabili d'ambiente) obbligatorie per
la distribuzione fuori dallo store; `.pkg` opzionale con `productbuild`. Target: `aarch64-apple-darwin` e
`x86_64-apple-darwin` (universale con `--target universal-apple-darwin`). Serve un Mac per compilare e testare.

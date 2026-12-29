# Sicurezza

Il programma è un lettore: **non esegue mai codice proveniente dai documenti**.

## Modello

| Minaccia | Contromisura | Verifica |
|---|---|---|
| Script/handler in HTML incorporato | `rehype-sanitize` (schema GitHub, solo `video` aggiunto); niente `script`, `iframe`, `object`, `embed`, `form`, `style`, `on*` | `tests/security.test.tsx` |
| Schemi pericolosi (`javascript:`, `data:`, `file:`…) | filtrati dal sanitizzatore e da `classifyLink`; `open_external` ammette solo http/https/mailto | `security`, `links` |
| Codice nei blocchi | solo testo | `markdown`, `security` |
| Esecuzione dal webview verso Internet | CSP `default-src 'none'`; `img/media-src` solo `mdrmedia`; `connect-src` solo IPC; `frame/object-src 'none'` | `architecture.test.ts`, prova reale (fetch bloccato) |
| SSRF / reti interne | `net.rs`: solo http(s), porte 80/443/8080/8443, niente credenziali nell'URL, DNS risolto e **tutti** gli indirizzi devono essere pubblici (loopback, privati, link-local, CGNAT, multicast, ULA, mapped, NAT64 bloccati); indirizzo verificato "fissato" nel client (no DNS rebinding); redirect manuali max 5 e rivalidati a ogni salto | test `net`, `media` |
| Contenuto camuffato | magic number (PNG/JPEG/GIF/WebP/AVIF/BMP, MP4/MOV/MKV/WebM/AVI) oltre al MIME; non riconosciuto = rifiutato e mai salvato | `sniff`, `media` |
| SVG (script, risorse esterne) | **non visualizzato** né locale né remoto | `media.test.tsx` |
| Risorse enormi / server lenti | immagini max 25 MiB, timeout connessione 10 s / totale 30 s, blocchi video 4 MiB | `media` |
| Lettura di file arbitrari via `![](..)` | il backend serve un file locale solo se è riconosciuto come immagine/video; testo, chiavi ecc. → 415 | `media` |
| Path traversal in cache | nomi = SHA-256 esadecimale | `cache` |
| Documento malevolo che usa le API native | il webview vede solo comandi con permesso dedicato; nessun permesso `*:default`, fs, shell, http | `architecture.test.ts` |
| Telemetria | nessuna dipendenza né richiesta automatica | `architecture.test.ts` |

## Capability Tauri

`src-tauri/capabilities/default.json`: `core:event:allow-listen/unlisten` (solo per il trascinamento dei file) e un
permesso `allow-<comando>` per ciascuno dei 12 comandi, definiti in `build.rs`. Il dialogo di apertura è invocato dal
backend, quindi il frontend non ha il permesso `dialog`.

## Scrittura accanto al documento
L'unica scrittura fuori da cache/impostazioni è `.nome.md.json` (annotazioni) accanto al Markdown e il PDF scelto dall'utente. Il JSON è validato (≤10 MB, palette chiusa, numeri finiti), non è mai eseguito né interpretato come HTML, e un file danneggiato non viene sovrascritto. Vedi [ANNOTATIONS.md](ANNOTATIONS.md).

## Limiti noti

- `style-src` include `'unsafe-inline'` (necessario per gli stili inline di React); il sanitizzatore elimina comunque
  ogni attributo `style` proveniente dai documenti.
- Un documento può far aprire (con un clic dell'utente) link http/https/mailto nel browser predefinito.
- Un video remoto è validato sul primo blocco (magic number); i blocchi successivi dello stesso URL si fidano di quella verifica.
- Percorsi locali assoluti fuori dalla cartella del documento sono ammessi se il file è un'immagine/video valido.

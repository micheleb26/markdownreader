# Video

## Motore scelto: elemento `<video>` del WebView di sistema

| Alternativa | Pro | Contro | Esito |
|---|---|---|---|
| **`<video>` nativo del WebView** (WebView2 / WebKitGTK / WKWebView) | 0 byte aggiunti, usa i decoder (e l'accelerazione hardware) del sistema, seek/Range gratis | AVI quasi mai supportato; MKV/HEVC dipendono dal sistema | **scelto** |
| libmpv / libVLC | quasi tutti i formati | decine di MB, DLL/librerie da distribuire, licenze GPL/LGPL, integrazione nel rendering | scartato (richiesto: leggerezza) |
| FFmpeg (decodifica/transcodifica) | universale | pesante, brevetti/licenze codec, il progetto esclude la transcodifica | scartato |
| GStreamer diretto | flessibile | già usato da WebKitGTK su Linux; duplicarlo non serve | scartato |

Il motore è dietro l'interfaccia `VideoEngine` (vedi [ARCHITECTURE.md](ARCHITECTURE.md)) e quindi sostituibile.

## Streaming

Il backend fa da proxy Range (`media.rs`): ogni richiesta del player diventa una `GET` con `Range` verso il server,
limitata a **4 MiB** per risposta, verificata (SSRF, MIME, magic number sul primo blocco) e restituita come `206`.
Nulla viene scritto su disco. Un server che ignora `Range` produce un errore esplicito (501): non si scarica l'intero file.
La riproduzione parte solo dopo il clic su «Riproduci». HLS (`.m3u8`) **non è supportato** (WebView2 e WebKitGTK non lo
riproducono nativamente; richiederebbe una libreria JS/segmentatore: valutabile in futuro).

## Esiti dei test reali — Windows 11, WebView2 159

Prove su file generati con FFmpeg (`samples/media`):

| File | Contenitore / video / audio | Esito |
|---|---|---|
| `clip-h264-aac.mp4` | MP4 / H.264 / AAC | riprodotto |
| `clip-h264-aac.mkv` | MKV / H.264 / AAC | riprodotto |
| `clip-vp9-opus.webm` | WebM / VP9 / Opus | riprodotto |
| `clip-h265-aac.mp4` | MP4 / H.265 / AAC | riprodotto (dipende da decoder HEVC/GPU del PC) |
| `clip-h264-mp3.avi` | AVI / H.264 / MP3 | **non supportato** (messaggio all'utente) |
| `clip-mpeg4-mp3.avi` | AVI / MPEG-4 / MP3 | **non supportato** (messaggio all'utente) |
| `flower.mp4` / `flower.webm` remoti (MDN) | streaming con Range | riprodotti |

## Matrice di supporto (attesa, da confermare sulle altre piattaforme)

| Formato | Windows (WebView2) | Linux (WebKitGTK) | macOS (WKWebView) |
|---|---|---|---|
| MP4 H.264/AAC | sì | sì, se i plugin GStreamer (`gst-libav`/`gst-plugins-bad`) sono installati | sì |
| MP4 H.265 | dipende da HW/estensione HEVC | dipende da GStreamer | sì (HW Apple) |
| WebM VP8/VP9/AV1 | sì | sì | VP9/AV1 secondo versione macOS |
| MKV | sì per H.264/VP9 + AAC/Opus/MP3 (verificato) | dipende da GStreamer | **limitato**: Safari/WKWebView non supporta Matroska in generale |
| AVI | **no** | dipende da GStreamer (spesso sì) | **no** |

Solo la colonna Windows è stata verificata; le altre sono previsioni da confermare con test reali.
**Codec consigliati nei documenti: MP4 con H.264 + AAC** (universale). Se un file non è riproducibile l'app mostra un
messaggio e non si blocca; non c'è transcodifica.
Dipendenze aggiuntive: nessuna su Windows/macOS; su Linux i plugin GStreamer (`gstreamer1.0-libav`, `-plugins-good`, `-plugins-bad`).

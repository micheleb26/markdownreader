# Security

The program is a reader: **it never executes code coming from documents**.

## Model

| Threat | Countermeasure | Verification |
|---|---|---|
| Scripts/handlers in embedded HTML | `rehype-sanitize` (GitHub schema, only `video` added); no `script`, `iframe`, `object`, `embed`, `form`, `style`, `on*` | `tests/security.test.tsx` |
| Dangerous schemes (`javascript:`, `data:`, `file:`…) | filtered by the sanitizer and by `classifyLink`; `open_external` allows only http/https/mailto | `security`, `links` |
| Code in code blocks | plain text only | `markdown`, `security` |
| Execution from the webview towards the Internet | CSP `default-src 'none'`; `img/media-src` only `mdrmedia`; `connect-src` only IPC; `frame/object-src 'none'` | `architecture.test.ts`, real-world test (fetch blocked) |
| SSRF / internal networks | `net.rs`: http(s) only, ports 80/443/8080/8443, no credentials in the URL, DNS is resolved and **all** addresses must be public (loopback, private, link-local, CGNAT, multicast, ULA, mapped, NAT64 are blocked); the verified address is "pinned" in the client (no DNS rebinding); manual redirects, at most 5, revalidated at every hop | tests `net`, `media` |
| Disguised content | magic number (PNG/JPEG/GIF/WebP/AVIF/BMP, MP4/MOV/MKV/WebM/AVI) in addition to the MIME type; unrecognized = rejected and never saved | `sniff`, `media` |
| SVG (scripts, external resources) | **not displayed**, neither local nor remote | `media.test.tsx` |
| Huge resources / slow servers | images up to 25 MiB, connection timeout 10 s / total 30 s, 4 MiB video chunks | `media` |
| Arbitrary file reads through `![](..)` | the backend serves a local file only if it is recognized as an image/video; text, keys, etc. → 415 | `media` |
| Path traversal in the cache | file names = hexadecimal SHA-256 | `cache` |
| Malicious document using the native APIs | the webview only sees commands with a dedicated permission; no `*:default`, fs, shell or http permissions | `architecture.test.ts` |
| Telemetry | no dependency and no automatic request | `architecture.test.ts` |

## Tauri capabilities

`src-tauri/capabilities/default.json`: `core:event:allow-listen/unlisten` (only for file drag and drop) and one
`allow-<command>` permission for each command defined in `build.rs`. The open dialog is invoked by the
backend, so the frontend does not have the `dialog` permission.

## Writing next to the document
The only writes outside the cache/settings are `.name.md.json` (annotations) next to the Markdown file and the PDF chosen by the user. The JSON is validated (≤10 MB, closed color palette, finite numbers), is never executed or interpreted as HTML, and a damaged file is not overwritten. See [ANNOTATIONS.md](ANNOTATIONS.md).

## Known limitations

- `style-src` includes `'unsafe-inline'` (required for React inline styles); the sanitizer still removes
  every `style` attribute coming from documents.
- A document can cause http/https/mailto links to open in the default browser (when the user clicks them).
- A remote video is validated on its first chunk (magic number); later chunks of the same URL rely on that check.
- Absolute local paths outside the document's folder are allowed if the file is a valid image/video.

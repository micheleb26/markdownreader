# Decisioni e assunti

Il documento `istruzioni.md` prevedeva una Fase 1 di approvazione; su richiesta esplicita si è proceduto con
l'implementazione dichiarando gli assunti qui sotto.

1. **Versioni stabili**: Tauri 2.13 (non la 3.0 alpha), React 19, Vite 7, Vitest 3, TypeScript 5.9, reqwest 0.12.
2. **Nome app**: «Markdown Reader», identificatore `org.markdownreader.app`; cartelle dati `MarkdownReader` / `markdown-reader`. Provvisori.
3. **Licenza MIT**, «michele.b26» come titolare.
4. **SVG escluso** ovunque (anche locale): più semplice e sicuro di una sanitizzazione.
5. **HTTP ammesso** oltre a HTTPS (molti README datati), con le stesse protezioni; nessun upgrade automatico. Porte 80/443/8080/8443.
6. **Video**: `<video>` del WebView, nessun motore aggiuntivo; AVI non supportato su Windows/macOS e dichiarato come tale; niente HLS (non nativo).
7. **Streaming** tramite proxy Range nel backend (4 MiB per blocco, solo memoria) per applicare SSRF/MIME e non ammettere richieste di rete dal frontend.
8. **Immagini remote**: caricamento «lazy» del browser (solo quando visibili) → scaricate automaticamente quando compaiono, come richiesto; i video no.
9. **Cache** 200 MiB, eliminazione dei meno recenti; **storico** 20 voci; **documenti** fino a 20 MB, estensioni `.md .markdown .mdown`.
10. **Preferenze** salvate dal backend in JSON (non `localStorage`) così il portable funziona; solo il tema.
11. **Ricerca** con CSS Custom Highlight API (se il WebView non la supporta la ricerca conta ma non evidenzia).
12. **Interfaccia in italiano**, senza sistema di localizzazione (non richiesto).
13. **Nessun auto-aggiornamento**, nessun plugin non necessario.
14. **Stampa** tramite `WebviewWindow::print` (dialogo di sistema) + `@media print`.
15. **Nessun evidenziatore di sintassi** nei blocchi di codice (non richiesto; eviterebbe dipendenze pesanti).
16. **Pacchettizzazione rimandata** come da richiesta; macOS non compilato.

## Annotazioni e PDF
- File laterale **JSON** `.<nome>.md.json` (non YAML/XML): nessuna dipendenza, tipi chiari, atomico; cancellato quando vuoto; mai sovrascritto se corrotto.
- Annotazioni di testo ancorate al testo renderizzato + citazione; appunti legati a un testo selezionato.
- Disegno ancorato al blocco, approssimato al riflusso.
- PDF diretto solo su Windows (WebView2); altrove stampa di sistema.
- Annotazioni incluse nel PDF per scelta dell'utente; appunti in elenco finale.

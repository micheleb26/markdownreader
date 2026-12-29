# Annotazioni, disegno e PDF

## Funzioni
- **Evidenzia / sottolinea** il testo selezionato (5 colori), con **appunto** opzionale.
- **Disegno a mano libera**: penna, evidenziatore, gomma, 5 colori, 3 spessori, annulla (`Ctrl+Z`), `Esc` per uscire.
- **Pannello Annotazioni**: elenco in ordine di documento, vai al punto, modifica/elimina, «Elimina tutte».
- **Esporta PDF**: A4, stile di stampa (sfondo bianco, indipendente dal tema), con o senza annotazioni; gli appunti sono elencati in coda in «Appunti».

## File laterale
Per `pippo.md` le annotazioni stanno in `.pippo.md.json` nella stessa cartella (file nascosto su Linux/macOS; su Windows ha solo il nome che inizia con il punto).

- Formato **JSON** (scelto rispetto a YAML/XML: nativo in JS e Rust, nessuna dipendenza, nessuna ambiguità di tipi, validazione semplice).
- Eliminare il file = perdere annotazioni e disegni. Il documento Markdown non viene mai modificato.
- Il file viene creato al primo salvataggio e **rimosso** quando non resta alcuna annotazione.
- Scrittura atomica (file temporaneo + rinomina), salvataggio 0,6 s dopo l'ultima modifica e alla chiusura/cambio documento.
- File danneggiato o non valido, o di una versione più recente: annotazioni **disattivate** e messaggio; il file **non viene mai sovrascritto**.
- Limite 10 MB. Cartella in sola lettura: messaggio d'errore, la lettura del documento funziona comunque.
- Anche in modalità portable il file laterale sta accanto al documento (non in `Data\`).

Esempio (`version` 1):
```json
{ "version": 1,
  "annotations": [{ "id": "…", "kind": "highlight|underline", "color": "yellow|green|blue|pink|orange",
    "start": 39, "end": 49, "selector": { "exact": "importante", "prefix": "…", "suffix": "…" },
    "note": "testo opzionale", "created": "ISO-8601", "updated": "ISO-8601" }],
  "strokes": [{ "id": "…", "tool": "pen|marker", "color": "black|red|blue|green|orange", "width": 4,
    "block": 3, "fingerprint": "p:Un altro paragrafo…", "points": [[0.12, 10.5]], "created": "ISO-8601" }] }
```

## Ancoraggio (come le annotazioni seguono il testo)
- **Testo**: offset nel testo *renderizzato* + citazione (`exact`, 32 caratteri di contesto prima/dopo). Se il Markdown cambia, l'annotazione si ricolloca sulla citazione migliore (contesto, poi vicinanza). Se la citazione non esiste più è **non ancorata**: resta nel pannello (con avviso) ma non è evidenziata.
- **Disegno**: ancorato a un blocco di primo livello (indice + impronta del testo); la x è una frazione della larghezza pagina, la y è relativa al blocco. Segue il riflusso del testo **solo approssimativamente**; se il blocco sparisce il tratto è nascosto (resta nel file).

## Sicurezza
- Il file viene validato: colori e tipi sono chiavi di una tavolozza (mai CSS dal file), numeri finiti, voci non valide scartate.
- Appunti e citazioni sono mostrati solo come testo (nessun HTML).
- Nuovi comandi con permesso dedicato: `annotations_load`, `annotations_save` (scrivono solo `.<nome>.md.json` accanto a un file Markdown), `pick_pdf_path`, `export_pdf` (solo estensione `.pdf`, cartella esistente).

## PDF
- **Windows**: esportazione diretta con WebView2 `PrintToPdf` (A4, margini 18 mm dal CSS di stampa, sfondi attivi, senza intestazioni/piè di pagina).
- **Linux/macOS**: l'esportazione diretta non è ancora implementata; l'app apre la stampa di sistema e avvisa di scegliere «Salva come PDF» (con «grafica di sfondo» per vedere le evidenziazioni).
- Nel PDF il disegno è nella posizione relativa al blocco: se l'impaginazione di stampa differisce dallo schermo, il tratto può risultare leggermente spostato.

## Limiti noti
- Le evidenziazioni usano la CSS Custom Highlight API (WebView2/WebKitGTK recenti); su motori senza supporto non sono visibili.
- Nessun appunto «libero» non legato a testo; nessuna annotazione dentro immagini/video.
- Disegno non pensato per tablet con penna a pressione (usa pointer events senza pressione).

# Guida utente

## Installazione e avvio
Windows: eseguire `markdown-reader.exe` (richiede WebView2, già presente in Windows 10/11 aggiornati). Versione portable:
copiare la cartella su una chiavetta; dati e preferenze restano nella sottocartella `Data`.
Si può anche aprire un file `.md` con «Apri con» → Markdown Reader.

## Aprire documenti
`Apri…` (`Ctrl+O`), trascinare un file `.md` nella finestra, oppure dal menu **Recenti**. I collegamenti a altri `.md`
relativi si aprono nell'app; `#sezione` scorre al titolo; http/https/mailto si aprono nel browser predefinito **solo dopo un tuo clic**.
Dimensione massima: 20 MB.

## Selezione e copia
`Ctrl+A` (`Cmd+A`) seleziona tutto il documento, `Ctrl+C` copia la selezione. Il tasto destro apre il menu «Seleziona tutto» / «Copia» (quest'ultima grigia se non c'è selezione). Nei campi di testo resta il comportamento del sistema.

## Lingua
Inglese, italiano, spagnolo, francese, tedesco e portoghese. All'avvio si usa la lingua del sistema (inglese se non supportata); si cambia in Impostazioni → Lingua.

## Ricerca
`Ctrl+F` (`Cmd+F` su macOS): scrivi, `Invio` = successiva, `Maiusc+Invio` = precedente, `Esc` chiude. Il contatore mostra
«n di totale» o «Nessun risultato». Si cerca nel testo visualizzato, non nel Markdown grezzo.

## Temi
Menu a tendina nella barra: Light, Dark, Sepia/Warm, Paper. La scelta è salvata.

## Annotazioni e disegno
Seleziona del testo: compare una barra per evidenziare, sottolineare (5 colori) o aggiungere un appunto. Clic sul testo annotato per modificarlo. Il pulsante «Annotazioni» apre l'elenco, «Disegna» la penna a mano libera (`Esc` per uscire). Tutto è salvato in `.nomefile.md.json` accanto al documento: se lo elimini, le annotazioni sono perse. Dettagli in [ANNOTATIONS.md](ANNOTATIONS.md).

## Modifica (editor visuale)
Il pulsante **Modifica**, accanto ai temi, apre il documento in un editor visuale: titoli, grassetto, corsivo, barrato, codice, elenchi e liste di attività, collegamenti, immagini, citazioni, blocchi di codice, linee, tabelle, annulla/ripristina. Si salva con l'icona **Salva** nella barra in alto (accanto a **Salva con nome…**) o con `Ctrl+S`; su un documento mai salvato chiede nome e cartella. Non c'è salvataggio automatico. L'editor si lascia col pulsante **Modifica**; la scheda si chiude con la sua `×`. Con modifiche non salvate l'icona accanto al nome del file cambia; uscendo dall'app viene chiesto se uscire e perderle o annullare.

- **Copie di sicurezza:** all'apertura dell'editor si creano `pippo.md.bak` e, se ci sono annotazioni, `.pippo.md.json.bak`. Vengono **sovrascritte a ogni apertura**.
- **Fedeltà:** i blocchi non toccati restano identici. Un blocco modificato viene riscritto e può cambiare stile (marcatori degli elenchi, allineamento delle tabelle).
- **Sola lettura nell'editor:** front matter, HTML, definizioni di collegamenti e note a piè di pagina (e i paragrafi che le usano) sono mostrati come sorgente e conservati così come sono.
- **Annotazioni:** dopo il salvataggio resta solo ciò che ha un riferimento certo. Testo o contesto cambiato, paragrafo spostato o ambiguo → l'annotazione viene eliminata con il suo appunto, dopo un avviso. Un disegno resta solo se il suo blocco non è cambiato.
- Se un altro programma ha modificato il file, l'app chiede prima di sovrascrivere.

## Schede, nuovo documento, salva con nome
- Ogni file si apre in una scheda, fino a **10**. Riaprire un file già aperto porta alla sua scheda.
- Chiusura: `×`, clic centrale o `Ctrl+W`; col tasto destro sulla scheda: chiudi, chiudi a sinistra, a destra, tutte. `Ctrl+Tab` cambia scheda.
- **Nuovo** (`Ctrl+N`) apre un foglio bianco nell'editor; il primo salvataggio chiede nome e cartella.
- **Salva con nome…** (`Ctrl+Maiusc+S`) scrive una copia con le annotazioni ancora valide; l'originale non cambia. Un file sovrascritto viene prima copiato in `.bak`. Se la copia finisce in un'altra cartella, i percorsi relativi di immagini e collegamenti non vengono adattati.
- **Impostazioni → Riapri le schede all'avvio** (attiva): le schede salvate tornano al riavvio; i documenti mai salvati no (l'app chiede prima di chiudere). Se disattivata, chiudendo con più schede l'app chiede se chiudere tutto o solo la scheda corrente.
- Ogni avvio è un processo separato: con più finestre aperte, viene ricordata l'ultima che ha cambiato schede.

## Esporta PDF
Il pulsante PDF salva il documento in PDF A4 (su Windows direttamente; su Linux/macOS tramite «Salva come PDF» della stampa), con o senza annotazioni.

## Stampa
`Stampa` (`Ctrl+P`): usa la finestra di stampa del sistema, con uno stile pulito indipendente dal tema. I video non si
stampano: compare solo una riga di riferimento.

## Immagini e GIF
Formati: PNG, JPEG, GIF (animate), WebP, AVIF, BMP, locali o http(s). Le immagini remote sono scaricate da Markdown Reader
(non dal contenuto del documento), controllate e conservate in cache. SVG non viene mostrato. Indirizzi locali/interni sono bloccati.

## Video e streaming
Formati: MP4 (H.264/AAC consigliato), WebM, MKV e AVI **se** il sistema ha i codec (vedi [VIDEO.md](VIDEO.md); su Windows AVI non è riproducibile).
Si scrive come immagine: `![descrizione](filmato.mp4)` oppure `<video src="…">`. I video locali sono pronti con i controlli
(play, volume, barra di avanzamento, schermo intero). I **video remoti partono solo con «Riproduci»** e vengono letti a pezzi:
nulla viene scaricato prima né conservato dopo. Se il server non supporta le richieste Range, lo streaming non è disponibile.

## Cache e privacy
`Impostazioni` → `Cancella cache` (con conferma) elimina solo immagini/GIF scaricate; non tocca documenti, preferenze o recenti.
Nessuna telemetria, nessun account, nessuna connessione se non quelle richieste dai contenuti del documento.

## Documenti recenti
Menu **Recenti**: clic per aprire, ✕ per togliere la voce (il file non viene eliminato), «Svuota elenco» (con conferma).
Se un file è stato spostato o eliminato compare un messaggio e puoi rimuovere la voce.

## Versione portable
Eseguire dalla cartella portable: preferenze, storico, cache e dati del browser incorporato restano in `Data\`.

## Guida e informazioni
L'icona «i» nella barra apre nel browser la guida illustrata nella lingua dell'interfaccia (`help_it-IT.html`, `help_en-US.html`, …). Versione e autore sono in fondo a **Impostazioni**.

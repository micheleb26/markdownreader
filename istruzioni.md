# Progetto: Markdown Reader

## 1. Obiettivo del progetto

Realizzare un'applicazione desktop open source per la lettura di documenti Markdown (`.md`), sviluppata utilizzando:

- Tauri per il framework desktop.
- React per l'interfaccia utente.
- Rust per il backend e le funzionalità native.

L'applicazione dovrà essere multipiattaforma e compilabile per:

- Linux.
- Windows.
- macOS.

L'obiettivo è creare un lettore Markdown semplice, leggero, veloce, sicuro e intuitivo, con particolare attenzione alla qualità della lettura e alla gestione dei contenuti multimediali.

Il software dovrà essere:

- Completamente gratuito.
- Open source.
- Privo di pubblicità.
- Privo di telemetria.
- Privo di sistemi di tracciamento.
- Utilizzabile senza connessione Internet per la lettura dei documenti locali.

L'architettura dovrà consentire di aggiungere nuove funzionalità in futuro senza dover riprogettare l'applicazione.

## 2. Principi architetturali fondamentali

### 2.1 Indipendenza del motore Markdown

Una scelta architetturale fondamentale è mantenere il motore di rendering Markdown indipendente dalle funzionalità native di Tauri.

Il rendering Markdown dovrà essere gestito da un componente dedicato all'interno del frontend React, attraverso un'interfaccia ben definita.

Il backend Rust non dovrà conoscere i dettagli implementativi del motore Markdown.

Dovrà essere possibile sostituire il motore di rendering Markdown con un altro componente senza dover modificare il backend Rust o le funzionalità native dell'applicazione.

Prevedere:

- Un'interfaccia o un'astrazione dedicata al rendering Markdown.
- Un componente React incaricato della visualizzazione del documento.
- Una separazione tra caricamento del documento, elaborazione Markdown e visualizzazione.
- Nessuna dipendenza diretta del motore Markdown dalle API native di Tauri.
- Nessuna logica di rendering Markdown nel backend Rust.

### 2.2 Separazione dei moduli

Organizzare il progetto in moduli indipendenti, con responsabilità ben definite.

Prevedere almeno:

- Interfaccia utente.
- Gestione dei documenti.
- Motore Markdown.
- Gestione delle risorse multimediali.
- Gestione delle immagini.
- Gestione delle GIF.
- Gestione dei video.
- Gestione della cache.
- Gestione dei documenti recenti.
- Gestione della ricerca.
- Gestione dei temi.
- Gestione della stampa.
- Comunicazione con il backend.
- Funzionalità native del sistema operativo.

Il modulo multimediale dovrà essere indipendente dal motore Markdown.

Il renderer Markdown dovrà limitarsi a interpretare il documento e identificare le risorse da visualizzare. Il caricamento, la validazione e la gestione delle risorse dovranno essere demandati ai moduli dedicati.

### 2.3 Indipendenza del motore video

Il motore di riproduzione video dovrà essere indipendente dal renderer Markdown e dalle funzionalità native di Tauri.

Definire un'interfaccia dedicata alla riproduzione multimediale, in modo da poter sostituire in futuro il motore video senza dover modificare il renderer Markdown o il resto dell'applicazione.

Valutare le soluzioni disponibili, privilegiando:

- Leggerezza.
- Stabilità.
- Compatibilità multipiattaforma.
- Supporto ai principali formati video.
- Basso consumo di risorse.
- Licenze compatibili con il progetto.

Non vincolare l'architettura a una libreria video specifica.

### 2.4 Scelte tecnologiche

Utilizzare Tauri + React + Rust.

Per le altre dipendenze tecnologiche valutare le soluzioni disponibili, privilegiando:

- Dimensioni ridotte.
- Prestazioni.
- Stabilità.
- Sicurezza.
- Manutenibilità.
- Compatibilità multipiattaforma.
- Licenze open source compatibili con la distribuzione.

Non introdurre librerie pesanti quando una soluzione più semplice può soddisfare lo stesso requisito.

Prima di scegliere le dipendenze, confrontare le alternative ragionevoli e motivare le decisioni.

Non utilizzare servizi esterni o componenti che richiedano connessioni Internet per il normale funzionamento del programma.

## 3. Funzionalità di lettura Markdown

### 3.1 Apertura dei documenti

L'applicazione dovrà consentire di:

- Aprire file Markdown con estensione `.md`.
- Visualizzare il contenuto in formato correttamente renderizzato.
- Aprire documenti tramite finestra di dialogo nativa.
- Trascinare un file Markdown all'interno della finestra dell'applicazione.
- Gestire correttamente errori di apertura e file non validi.
- Gestire correttamente la codifica del testo.

Il contenuto dovrà essere visualizzato in modalità lettura.

Non implementare un editor Markdown.

### 3.2 Formattazione

Gestire correttamente gli elementi standard Markdown:

- Titoli e sottotitoli.
- Paragrafi.
- Grassetto e corsivo.
- Testo barrato.
- Elenchi ordinati e non ordinati.
- Elenchi annidati.
- Citazioni.
- Collegamenti.
- Immagini.
- GIF animate.
- Video.
- Tabelle.
- Blocchi di codice.
- Codice inline.
- Separatori orizzontali.
- Elementi HTML consentiti in sicurezza.

Valutare il supporto alle estensioni Markdown più diffuse, come tabelle e liste di attività, privilegiando la compatibilità con i documenti comunemente utilizzati.

Il supporto dovrà essere documentato.

### 3.3 Scorrimento

Consentire lo scorrimento verticale tramite:

- Rotellina del mouse.
- Touchpad.
- Barra di scorrimento.
- Tastiera.

Lo scorrimento dovrà essere fluido anche con documenti contenenti immagini, tabelle e contenuti multimediali.

## 4. Ricerca nel documento

Implementare la ricerca testuale attraverso:

- `CTRL + F` su Windows e Linux.
- `CMD + F` su macOS.

La funzione dovrà consentire di:

- Inserire una parola o una frase.
- Evidenziare le corrispondenze nel documento.
- Passare alla corrispondenza successiva.
- Tornare alla corrispondenza precedente.
- Visualizzare il numero delle corrispondenze.
- Chiudere la ricerca con `ESC`.
- Gestire correttamente l'assenza di risultati.

La ricerca dovrà operare sul testo effettivamente visualizzato e non sul codice Markdown originale.

Dovrà funzionare correttamente anche in presenza di titoli, tabelle, elenchi e blocchi di codice.

Non è necessario cercare all'interno del contenuto dei video o delle immagini.

La ricerca dovrà essere sufficientemente veloce anche su documenti di grandi dimensioni.

## 5. Temi di visualizzazione

Implementare quattro temi distinti.

### 5.1 Light

- Sfondo chiaro.
- Testo scuro.
- Aspetto tradizionale e pulito.

### 5.2 Dark

- Sfondo scuro.
- Testo chiaro.
- Contrasto adeguato alla lettura in ambienti poco illuminati.

### 5.3 Sepia / Warm

- Sfondo giallino o color crema.
- Testo scuro.
- Tonalità calde.
- Aspetto riposante per la lettura prolungata.

### 5.4 Paper

- Simulazione dell'aspetto di una pagina cartacea o di un e-reader.
- Sfondo color carta.
- Contrasto morbido.
- Tipografia e spaziatura orientate alla lettura.
- Aspetto essenziale, senza elementi grafici superflui.

### 5.5 Gestione dei temi

I temi dovranno modificare la presentazione del documento e dell'interfaccia senza alterare il contenuto Markdown.

Implementare i temi utilizzando variabili CSS o un sistema equivalente centralizzato.

La scelta dovrà essere accessibile dall'interfaccia principale.

Salvare localmente la preferenza dell'utente, in modo che venga mantenuta tra le sessioni.

Prevedere la possibilità di aggiungere ulteriori temi in futuro.

## 6. Stampa

Implementare la possibilità di stampare il documento Markdown.

La stampa dovrà:

- Utilizzare le funzionalità di stampa del sistema operativo.
- Stampare il documento formattato e non il codice Markdown.
- Gestire correttamente la suddivisione del contenuto su più pagine.
- Evitare, quando possibile, che tabelle, immagini e blocchi di codice vengano spezzati in modo poco leggibile.
- Utilizzare uno stile specifico per la stampa, indipendente dal tema utilizzato a schermo.
- Non stampare pulsanti, controlli o altri elementi dell'interfaccia.

Valutare l'implementazione attraverso CSS `@media print` e le funzionalità di stampa disponibili nell'ambiente desktop.

La stampa dovrà funzionare su Linux, Windows e macOS.

Per i contenuti multimediali, le immagini dovranno poter essere stampate, mentre per i video sarà sufficiente prevedere un'eventuale rappresentazione statica, senza tentare di stampare la riproduzione.

## 7. Gestione delle immagini

### 7.1 Immagini locali

Consentire la visualizzazione delle immagini locali referenziate nei documenti Markdown.

Gestire correttamente i percorsi relativi al documento.

Le immagini dovranno essere caricate senza modificare i file originali.

### 7.2 Immagini remote

Consentire il download e la visualizzazione delle immagini remote referenziate nei documenti Markdown.

Il download dovrà avvenire attraverso un gestore delle risorse dedicato.

Non consentire al renderer Markdown di effettuare liberamente richieste di rete.

Prevedere:

- Validazione degli URL.
- Preferenza per HTTPS.
- Controllo dei redirect.
- Controllo del MIME type.
- Verifica della reale natura del file.
- Limiti dimensionali.
- Timeout delle richieste.
- Gestione degli errori di rete.
- Protezione da richieste verso indirizzi locali e risorse interne.
- Nessuna esecuzione del contenuto scaricato.

Non fidarsi esclusivamente dell'estensione del file o degli header HTTP.

### 7.3 Formati immagine supportati

Prevedere il supporto almeno per:

- PNG.
- JPEG/JPG.
- GIF.
- WebP.
- AVIF.
- BMP, se ritenuto opportuno.

Valutare attentamente il supporto SVG.

I file SVG, soprattutto se remoti, dovranno essere trattati come contenuti potenzialmente attivi e non dovranno poter eseguire script o caricare risorse esterne.

Se necessario, escludere SVG dalla visualizzazione diretta oppure prevedere una conversione sicura.

### 7.4 GIF animate

Le GIF dovranno essere visualizzate mantenendo la loro animazione originale.

Non dovranno essere convertite automaticamente in immagini statiche.

Prevedere:

- Riproduzione delle animazioni.
- Rispetto della temporizzazione originale.
- Supporto alle GIF locali.
- Download delle GIF remote.
- Memorizzazione nella cache.
- Gestione degli errori di caricamento.

La visualizzazione dovrà avvenire direttamente nel documento Markdown.

Non implementare un editor o un sistema di modifica delle GIF.

## 8. Gestione dei video

L'applicazione dovrà consentire la visualizzazione e la riproduzione di video referenziati nei documenti Markdown.

La gestione dei video dovrà essere affidata a un modulo multimediale indipendente dal motore Markdown.

### 8.1 Formati video supportati

Prevedere il supporto ai principali formati video di uso comune.

Considerare prioritariamente:

- MP4.
- AVI.
- MKV.

Il supporto a questi contenitori dovrà essere valutato in relazione ai codec video e audio effettivamente utilizzati.

**Non è richiesto il supporto universale a tutti i formati video, codec, profili o varianti esistenti.**

L'obiettivo è supportare i formati e le combinazioni di codec più diffusi, privilegiando:

- Compatibilità multipiattaforma.
- Stabilità della riproduzione.
- Leggerezza.
- Prestazioni.
- Basso consumo di RAM e CPU.
- Semplicità di distribuzione.

Non introdurre dipendenze pesanti per supportare formati o codec marginali.

Se un file utilizza un codec non supportato, informare chiaramente l'utente senza provocare blocchi o errori dell'applicazione.

Non è necessario implementare conversione o transcodifica dei video.

### 8.2 Compatibilità dei codec

Durante la progettazione individuare un insieme ragionevole di codec video e audio da supportare.

Considerare prioritariamente i codec più diffusi e compatibili con i principali sistemi operativi.

Non dare per scontato che la compatibilità con un contenitore garantisca la compatibilità con tutti i codec che può contenere.

Documentare:

- Formati supportati.
- Codec supportati.
- Eventuali limitazioni.
- Differenze tra Windows, Linux e macOS.
- Eventuali dipendenze aggiuntive.

La compatibilità dovrà essere verificata con test reali sui sistemi operativi supportati.

### 8.3 Video locali

Consentire la riproduzione di video locali referenziati nei documenti Markdown.

Prevedere:

- Avvio e pausa.
- Controllo del volume.
- Avanzamento e arretramento.
- Barra di avanzamento.
- Visualizzazione a schermo intero.
- Indicazione della durata, quando disponibile.
- Gestione degli errori di riproduzione.

La riproduzione dovrà avvenire all'interno dell'interfaccia dell'applicazione, senza obbligare l'utente ad aprire un programma esterno.

### 8.4 Video remoti e streaming

Consentire la riproduzione di video remoti tramite streaming.

L'obiettivo è permettere la visualizzazione del video senza dover scaricare necessariamente l'intero file prima della riproduzione.

Prevedere:

- Riproduzione progressiva quando supportata dal server.
- Supporto alle richieste HTTP Range, quando disponibili.
- Gestione della connessione e dei relativi errori.
- Controllo della riproduzione.
- Possibilità di mettere in pausa e riprendere.
- Possibilità di spostarsi all'interno del video, quando supportato.
- Gestione delle interruzioni della connessione.

Valutare anche la compatibilità con i protocolli di streaming più diffusi, come HLS, se tecnicamente conveniente.

Lo streaming dovrà essere avviato soltanto attraverso un'azione esplicita dell'utente.

Non riprodurre automaticamente i video remoti all'apertura del documento.

Non effettuare download preventivi di video non richiesti.

Non memorizzare automaticamente interi video nella cache persistente.

### 8.5 Buffering temporaneo

Durante lo streaming utilizzare esclusivamente il buffering necessario alla riproduzione.

I dati temporanei dovranno essere gestiti separatamente dalla cache persistente delle immagini e delle GIF.

Prevedere la rimozione dei dati temporanei non più necessari, ad esempio dopo la chiusura del video o dell'applicazione.

Non conservare copie permanenti dei video remoti, salvo eventuali future funzionalità esplicitamente richieste dall'utente.

### 8.6 Sicurezza dei contenuti video

Accettare esclusivamente URL e formati video autorizzati.

Non consentire l'esecuzione di script o contenuti attivi provenienti dai server remoti.

Non utilizzare i collegamenti video per avviare programmi esterni.

Non scaricare automaticamente file diversi dai formati multimediali esplicitamente autorizzati.

Prevedere limiti e controlli sulle risorse remote.

### 8.7 Scelta del motore di riproduzione

Durante la progettazione confrontare le soluzioni disponibili per ottenere una riproduzione video affidabile su Linux, Windows e macOS.

Valutare:

- Supporto nativo dei WebView.
- Librerie multimediali multipiattaforma.
- Eventuale integrazione di un motore dedicato.
- Dimensioni delle dipendenze.
- Compatibilità dei codec.
- Impatto su RAM e CPU.
- Licenze.
- Distribuzione e packaging.

Privilegiare una soluzione leggera.

Non introdurre automaticamente FFmpeg, VLC o altri motori multimediali pesanti senza averne valutato la reale necessità.

Se il supporto ai formati selezionati richiede dipendenze aggiuntive, documentare chiaramente le conseguenze.

L'architettura dovrà consentire di sostituire il motore di riproduzione senza modificare il renderer Markdown.

## 9. Gestione della cache

Le risorse remote scaricate per la visualizzazione dei documenti dovranno essere conservate in una cache locale dedicata.

### 9.1 Percorsi della cache

Utilizzare le directory standard previste dai diversi sistemi operativi.

- Windows: `%LOCALAPPDATA%/<NomeApplicazione>/Cache/`.
- Linux: directory XDG Cache, normalmente `~/.cache/<NomeApplicazione>/`.
- macOS: directory Cache dell'applicazione all'interno della Library dell'utente.

Non utilizzare percorsi personali o directory hardcoded.

Centralizzare la gestione dei percorsi nel backend Rust.

### 9.2 Contenuti della cache

Prevedere la memorizzazione di:

- Immagini remote.
- GIF remote.
- Eventuali risorse grafiche autorizzate.

I video remoti dovranno essere riprodotti in streaming senza scaricare necessariamente l'intero file.

Eventuali dati temporanei di buffering dovranno essere gestiti separatamente e non dovranno trasformarsi in una copia permanente del video.

### 9.3 Gestione della cache

- Evitare di scaricare nuovamente risorse già presenti e valide.
- Evitare collisioni tra file.
- Utilizzare identificatori sicuri per le risorse.
- Non memorizzare contenuti non validati.
- Gestire gli errori di download.
- Prevedere limiti alla dimensione complessiva della cache.
- Valutare una politica di eliminazione delle risorse meno utilizzate.

### 9.4 Funzione Cancella cache

Inserire nelle impostazioni dell'applicazione un'opzione:

**Cancella cache**

La funzione dovrà:

- Eliminare le immagini scaricate.
- Eliminare le GIF scaricate.
- Eliminare eventuali altre risorse scaricate e memorizzate nella cache.
- Non eliminare i documenti Markdown originali.
- Non eliminare le preferenze.
- Non eliminare lo storico dei documenti recenti.

Prima di procedere, chiedere conferma all'utente.

Gestire correttamente i file eventualmente ancora in uso.

Dopo la cancellazione, le risorse potranno essere scaricate nuovamente quando necessarie.

## 10. Gestione dei documenti recenti

L'applicazione dovrà mantenere un elenco degli ultimi documenti Markdown visualizzati.

### 10.1 Informazioni memorizzate

Per ogni documento conservare:

- Percorso completo.
- Nome del documento.
- Data e ora dell'ultima apertura.

Evitare duplicati.

Se un documento già presente viene aperto nuovamente, aggiornare la relativa voce.

### 10.2 Apertura dei documenti recenti

Selezionando una voce dello storico, tentare di riaprire il documento corrispondente.

Gestire correttamente i casi in cui:

- Il documento è stato spostato.
- Il documento è stato rinominato.
- Il documento è stato eliminato.
- L'unità contenente il documento non è disponibile.
- Non esistono più i permessi di accesso.

Informare l'utente senza provocare blocchi o errori dell'applicazione.

### 10.3 Eliminazione delle voci

Prevedere:

1. Eliminazione di un singolo documento dallo storico.
2. Cancellazione completa dello storico.

La cancellazione di una voce dovrà rimuovere esclusivamente il riferimento allo storico.

Non dovrà mai cancellare il documento Markdown originale.

La cancellazione completa dello storico dovrà richiedere conferma.

### 10.4 Memorizzazione

Lo storico dovrà essere conservato esclusivamente in locale.

Utilizzare un formato semplice, come JSON o SQLite, scegliendo la soluzione più leggera e appropriata.

Prevedere un limite ragionevole al numero di documenti conservati.

Lo storico dovrà essere indipendente dalla cache.

La cancellazione della cache non dovrà modificare lo storico e viceversa.

### 10.5 Interfaccia

Prevedere una sezione o un menu facilmente accessibile per i documenti recenti.

Ogni voce dovrà consentire di:

- Aprire il documento.
- Rimuoverlo dallo storico.

Prevedere un comando per svuotare completamente l'elenco.

## 11. Interfaccia utente

L'interfaccia dovrà essere minimalista, intuitiva e orientata alla lettura.

Prevedere almeno:

- Area principale per il documento.
- Comando per aprire un documento.
- Comando per stampare.
- Controllo per selezionare il tema.
- Funzione di ricerca.
- Accesso ai documenti recenti.
- Accesso alle impostazioni.
- Opzione Cancella cache.
- Barra di scorrimento verticale.
- Controlli per la riproduzione video.

I controlli multimediali dovranno essere visibili soltanto quando necessari.

L'interfaccia dovrà adattarsi alle differenti dimensioni delle finestre e alle caratteristiche dei sistemi operativi supportati.

Non implementare funzionalità aggiuntive non richieste.

## 12. Sicurezza

La sicurezza dovrà essere considerata un requisito architetturale fondamentale.

### 12.1 Divieto assoluto di esecuzione di codice

L'applicazione è un lettore di documenti e non necessita di eseguire codice proveniente dai contenuti visualizzati.

Non dovrà mai:

- Eseguire JavaScript incorporato nei documenti.
- Eseguire JavaScript scaricato da Internet.
- Eseguire script HTML.
- Eseguire script di sistema.
- Eseguire comandi del sistema operativo.
- Avviare programmi esterni sulla base del contenuto Markdown.
- Interpretare blocchi di codice Markdown come codice eseguibile.
- Caricare plugin o estensioni provenienti dai documenti.

I blocchi di codice dovranno essere visualizzati esclusivamente come testo.

### 12.2 HTML incorporato

Sanitizzare l'HTML prima della visualizzazione.

Eliminare:

- Script.
- Event handler JavaScript.
- Elementi iframe.
- Object ed embed.
- Elementi che consentono l'esecuzione di contenuti attivi.
- Attributi pericolosi.
- URL con schemi non autorizzati.

Consentire esclusivamente gli elementi HTML che possono essere visualizzati in sicurezza.

### 12.3 Collegamenti

I collegamenti presenti nei documenti Markdown potranno essere visualizzati e resi cliccabili.

La loro apertura dovrà essere un'azione esplicita dell'utente.

I collegamenti esterni dovranno essere aperti tramite il browser predefinito o attraverso il meccanismo appropriato del sistema operativo.

Non scaricare automaticamente i documenti collegati.

Impedire l'apertura automatica di protocolli potenzialmente pericolosi.

### 12.4 Isolamento Tauri

Configurare Tauri secondo il principio del minimo privilegio.

Il frontend dovrà disporre esclusivamente delle autorizzazioni necessarie.

Non consentire ai documenti Markdown di accedere alle API native.

Limitare e documentare le capability Tauri.

Non utilizzare permessi generici quando sono disponibili autorizzazioni specifiche.

### 12.5 Sicurezza della rete

Le operazioni di rete dovranno essere limitate alle risorse multimediali autorizzate.

Prevedere:

- Whitelist dei formati.
- Validazione degli URL.
- Controllo dei redirect.
- Protezione da SSRF.
- Protezione contro accessi a indirizzi locali e servizi interni.
- Timeout.
- Limiti dimensionali.
- Controllo dei MIME type.
- Gestione degli errori.

Non fidarsi esclusivamente delle estensioni dei file.

La riproduzione di video e il download delle immagini non dovranno mai consentire l'esecuzione di contenuti attivi.

## 13. Privacy

L'applicazione dovrà rispettare rigorosamente la privacy dell'utente.

Requisiti obbligatori:

- Nessuna pubblicità.
- Nessuna telemetria.
- Nessun tracciamento.
- Nessuna raccolta di dati personali.
- Nessun account.
- Nessuna sincronizzazione cloud.
- Nessuna connessione a server esterni per il normale funzionamento.
- Nessuna dipendenza da servizi online.

Le sole connessioni di rete previste saranno quelle richieste per il download delle immagini e delle GIF e per la riproduzione dei contenuti multimediali remoti.

Le preferenze, la cache e lo storico dovranno rimanere locali.

Non effettuare richieste di rete automatiche non necessarie.

## 14. Compatibilità e distribuzione

Utilizzare un'unica base di codice per i sistemi operativi supportati.

Le eventuali differenze tra piattaforme dovranno essere gestite attraverso moduli e configurazioni specifiche.

### 14.1 Linux

Prevedere la possibilità di generare:

- `.deb` per Debian, Ubuntu e derivate.
- `.rpm` per Fedora, RHEL e derivate.
- PKGBUILD per Arch Linux.
- AppImage.
- Flatpak, se tecnicamente conveniente.

Documentare le dipendenze necessarie per compilazione ed esecuzione.

### 14.2 Windows

Prevedere due modalità di distribuzione.

**Versione installabile**

- Installatore Windows.
- Installazione standard.
- Disinstallazione tramite Windows.
- Gestione corretta dei collegamenti.
- Gestione delle informazioni applicative.

**Versione portable**

Realizzare una versione destinata a PortableApps.com.

Non considerare sufficiente la distribuzione di un semplice eseguibile `.exe`.

Verificare i requisiti ufficiali di PortableApps.com, compresi:

- Struttura delle directory.
- Launcher.
- Gestione dei dati e delle preferenze.
- Funzionamento senza installazione.
- Assenza di scritture indesiderate nel sistema ospitante.
- Compatibilità con la piattaforma PortableApps.com.

La versione portable dovrà poter essere utilizzata da una chiavetta USB o da un'altra unità rimovibile.

I dati e le preferenze dovranno poter essere conservati nella struttura portable, senza richiedere privilegi amministrativi.

Verificare che anche la cache delle immagini e lo storico dei documenti siano compatibili con la modalità portable.

### 14.3 macOS

Prevedere almeno:

- `.dmg`.
- `.app`.
- Eventuale `.pkg`.

Documentare firma del codice, notarizzazione e distribuzione.

### 14.4 Architetture hardware

Valutare il supporto a:

- Linux x86_64.
- Linux ARM64.
- Windows x86_64.
- macOS Apple Silicon.
- macOS Intel, se supportato dalle versioni tecnologiche selezionate.

Documentare le architetture effettivamente supportate.

## 15. Prestazioni e consumi

Il programma dovrà essere leggero e veloce.

Prestare attenzione a:

- Tempi di avvio.
- Consumo di RAM.
- Utilizzo della CPU.
- Velocità di apertura dei documenti.
- Fluidità dello scorrimento.
- Velocità della ricerca.
- Gestione di documenti grandi.
- Caricamento delle immagini.
- Riproduzione delle GIF.
- Riproduzione dei video.

Evitare aggiornamenti dell'interfaccia non necessari e operazioni ridondanti.

Le risorse multimediali dovranno essere caricate quando necessarie, evitando di scaricare preventivamente tutte le immagini e i video di un documento.

Non introdurre sistemi di caching complessi senza una motivazione tecnica.

Non introdurre motori video pesanti per ottenere una compatibilità universale che non è richiesta dal progetto.

## 16. Qualità del codice e manutenzione

Il codice dovrà essere:

- Chiaro.
- Leggibile.
- Modulare.
- Documentato.
- Facilmente manutenibile.
- Privo di dipendenze inutili.

Utilizzare convenzioni coerenti per nomi di file, directory, componenti, funzioni e variabili.

Evitare file e componenti eccessivamente grandi.

Centralizzare le configurazioni e le costanti.

Prevedere controlli di qualità e gestione degli errori.

## 17. Test

Prevedere test adeguati alle funzionalità implementate.

Almeno:

- Test di apertura dei documenti.
- Test del rendering Markdown.
- Test della ricerca.
- Test dei quattro temi.
- Test della stampa.
- Test delle immagini locali e remote.
- Test delle GIF animate.
- Test della cache.
- Test della cancellazione della cache.
- Test dello storico.
- Test dell'eliminazione delle singole voci.
- Test della cancellazione completa dello storico.
- Test della riproduzione dei video locali.
- Test dello streaming video.
- Test dei principali formati e codec supportati.
- Test di sicurezza del rendering.
- Test della separazione tra renderer Markdown e backend Rust.
- Test della sostituibilità del motore video.

Verificare le funzionalità multimediali su tutte le piattaforme supportate.

Per AVI e MKV prevedere test con i codec effettivamente selezionati, non soltanto con differenti estensioni.

Non è necessario testare ogni possibile codec esistente.

Prevedere test di compilazione sulle piattaforme supportate, utilizzando CI quando possibile.

## 18. Struttura del repository e documentazione

Il repository dovrà contenere almeno:

- Codice sorgente completo.
- Configurazioni Tauri.
- Frontend React.
- Backend Rust.
- Moduli indipendenti.
- Test.
- Configurazioni di compilazione.
- Documentazione tecnica.
- Documentazione per gli utenti.
- Licenza open source.
- README.md.
- `.gitignore`.

### 18.1 README.md

Descrivere:

- Progetto.
- Caratteristiche.
- Sistemi operativi supportati.
- Screenshot.
- Installazione.
- Compilazione.
- Utilizzo.
- Licenza.

### 18.2 Documentazione tecnica

Documentare:

- Architettura.
- Organizzazione dei moduli.
- Responsabilità frontend/backend.
- Interfaccia del renderer Markdown.
- Procedura per sostituire il motore Markdown.
- Gestione delle risorse multimediali.
- Gestione della cache.
- Gestione dello storico.
- Motore video scelto.
- Codec supportati.
- Dipendenze.
- Procedure di compilazione.
- Test.
- Packaging.
- Sicurezza.

### 18.3 Documentazione utente

Documentare:

- Installazione.
- Avvio.
- Apertura dei documenti.
- Ricerca.
- Selezione dei temi.
- Stampa.
- Visualizzazione di immagini e GIF.
- Riproduzione video.
- Streaming.
- Formati video supportati.
- Gestione della cache.
- Gestione dei documenti recenti.
- Utilizzo della versione portable.

Non inserire nei sorgenti o nella documentazione percorsi personali, nomi utente o riferimenti specifici alla macchina di sviluppo.

## 19. Licenza

Il progetto dovrà essere open source.

Valutare una licenza permissiva, preferibilmente MIT o Apache-2.0, motivando la scelta.

Verificare che tutte le dipendenze selezionate abbiano licenze compatibili con la distribuzione del software.

Prestare particolare attenzione alle licenze delle librerie multimediali e dei codec eventualmente utilizzati.

Documentare eventuali dipendenze soggette a licenze differenti.

## 20. Gestione dello sviluppo

Procedere per fasi.

Non iniziare immediatamente a scrivere tutto il codice.

### Fase 1 - Analisi e progettazione

- Analizzare i requisiti.
- Individuare eventuali ambiguità.
- Proporre le dipendenze tecnologiche.
- Confrontare i motori Markdown disponibili.
- Confrontare le soluzioni per la riproduzione multimediale.
- Definire i principali formati e codec video da supportare.
- Definire l'architettura.
- Definire la struttura delle directory.
- Definire le interfacce tra i moduli.
- Definire la strategia di packaging.
- Definire le strategie di sicurezza.

Presentare le scelte e le relative motivazioni.

Se esistono decisioni importanti che richiedono una preferenza dell'utente, formulare domande prima di procedere.

Non chiedere conferma per dettagli tecnici secondari che possono essere risolti autonomamente.

### Fase 2 - Progettazione dettagliata

Definire:

- Struttura completa del progetto.
- Componenti React.
- Moduli Rust.
- Interfacce frontend/backend.
- Astrazione del motore Markdown.
- Gestione dei temi.
- Gestione della ricerca.
- Strategia di stampa.
- Gestione delle immagini.
- Gestione delle GIF.
- Gestione dei video.
- Gestione dello streaming.
- Motore video sostituibile.
- Codec supportati.
- Gestione della cache.
- Gestione dello storico.
- Modello di sicurezza.

### Fase 3 - Implementazione

Procedere con lo sviluppo delle funzionalità previste.

Implementare e verificare ogni modulo prima di passare al successivo.

Non lasciare funzionalità dichiarate come completate ma prive di implementazione.

### Fase 4 - Test e ottimizzazione

Verificare il funzionamento, correggere gli errori e ottimizzare le prestazioni.

### Fase 5 - Packaging

Preparare le procedure di compilazione e distribuzione per i diversi sistemi operativi.

Verificare separatamente i pacchetti prodotti.

### Fase 6 - Documentazione finale

Completare tutta la documentazione tecnica e per gli utenti.

## 21. Regole operative per lo sviluppo assistito da AI

Durante lo sviluppo:

1. Non inventare API, dipendenze o funzionalità.
2. Verificare la documentazione ufficiale quando necessario.
3. Preferire documentazione ufficiale e repository originali.
4. Utilizzare versioni stabili delle tecnologie.
5. Non modificare l'architettura concordata senza spiegare le ragioni.
6. Non introdurre funzionalità non richieste.
7. Non duplicare codice.
8. Non lasciare codice inutilizzato o dipendenze superflue.
9. Non considerare completata una funzionalità senza averne verificato il funzionamento.
10. Segnalare chiaramente eventuali limitazioni.
11. Mantenere aggiornata la documentazione.
12. Fornire istruzioni precise per eseguire, compilare e testare il progetto.
13. Specificare sempre la directory di riferimento dei comandi.
14. Non dare per scontato che l'ambiente disponga di tutte le dipendenze necessarie.

## 22. Vincoli fondamentali

Il progetto deve rimanere fedele ai seguenti principi:

- Semplicità.
- Leggerezza.
- Velocità.
- Sicurezza.
- Privacy.
- Open source.
- Compatibilità multipiattaforma.
- Architettura modulare.
- Indipendenza del renderer Markdown da Tauri.
- Indipendenza del sistema multimediale dal renderer Markdown.
- Motore video sostituibile.
- Supporto ai principali formati video, senza perseguire la compatibilità universale.
- Nessuna esecuzione di codice proveniente dai documenti.
- Gestione controllata delle risorse remote.

Non trasformare il progetto in un editor Markdown, un gestore documentale o una piattaforma complessa.

L'obiettivo è realizzare un lettore Markdown desktop completo e affidabile.

Le funzionalità aggiuntive saranno valutate in seguito, mantenendo la compatibilità con l'architettura progettata.

## 23. Primo risultato richiesto

Iniziare esclusivamente dalla Fase 1.

Prima di scrivere codice:

1. Analizzare tutti i requisiti.
2. Evidenziare eventuali punti ambigui.
3. Proporre le tecnologie e le dipendenze.
4. Confrontare le alternative per il motore Markdown.
5. Confrontare le alternative per la riproduzione di immagini e GIF.
6. Confrontare le alternative per la riproduzione video e lo streaming.
7. Individuare i principali formati e codec video da supportare, privilegiando quelli più diffusi e compatibili con le piattaforme previste.
8. Verificare la compatibilità di MP4, AVI e MKV in relazione ai codec selezionati.
9. Proporre un motore video leggero e sostituibile.
10. Proporre l'architettura modulare.
11. Proporre la struttura del repository.
12. Descrivere la strategia multipiattaforma.
13. Descrivere come realizzare la versione PortableApps.com.
14. Descrivere la gestione della cache e dei documenti recenti.
15. Evidenziare i principali rischi tecnici e di sicurezza.
16. Verificare le implicazioni delle licenze delle dipendenze.

Presentare una proposta tecnica motivata.

Non iniziare l'implementazione prima della mia approvazione.
# Tony — guida tecnica modulo Frutteto

Modulo tenant: tipicamente `frutteto` (minuscolo; verificare `tenant.modules`).

Tendina terreno: solo terreni attivi la cui coltura è da frutto (`isTerrenoFrutteto`). In modifica resta il terreno già collegato. Non proporre frutteti `chiuso` né terreni archiviati. Il poligono del terreno non è obbligatorio.

## Path standalone (relativi a `modules/frutteto/views/`)

| Pagina | File |
|--------|------|
| Dashboard frutteto | `frutteto-dashboard-standalone.html` |
| Anagrafica frutteti | `frutteti-standalone.html` |
| Raccolta frutta | `raccolta-frutta-standalone.html` |
| Potatura | `potatura-standalone.html` |
| Trattamenti | `trattamenti-standalone.html` |
| Concimazioni | `concimazioni-standalone.html` |
| Statistiche | `frutteto-statistiche-standalone.html` |



## Page JS (dopo extract in modulo)

Logica pagina e wiring Tony (`currentTableData` / form) vivono in `modules/frutteto/js/` (non più in shared monolitico per queste viste):

- `frutteti-page.js` (anagrafica frutteti)
- `frutteto-dashboard-page.js` (dashboard frutteto)
- `frutteto-statistiche-page.js` (statistiche)
- `raccolta-page.js` (raccolta frutta)
- `trattamenti-page.js`
- `concimazioni-page.js`
- `potatura-page.js`

Le view in `modules/frutteto/views/` restano struttura HTML (dove serve, Google Maps resta nell'HTML) e caricano il JS con `<script type="module" src="../js/<pagina>-page.js">`.

Trattamenti vigneto/frutteto condividono meccanica in `shared/js/trattamenti-coltura-page.js`. In riapertura (Modifica, Completa, trattamento precedente) le righe passano da `righeProdottiPerForm`: restano avversità, numero di registrazione e conferma, anche sul nome scritto a mano. `#registro-scheda-esito` mostra la card (nome e numero) da `ripristinaCardProdottoSalvato`, senza un nuovo Leggi scheda. Il banner è giallo «Conferma l'avversità» finché la riga non ha la Conferma.

**Schede e Mostra archiviati (#349):** `shared/js/filtri-storico.js` — `bindAzioniLista(container, { onEdit, onCompleta, onDelete, onError })` delega i clic `[data-edit-row]` / `[data-completa-row]` / `[data-delete-row]` sul contenitore della lista (`.table-container`), così rispondono anche le schede della pelle Proposta sul telefono; `apriConAvviso` mostra `messaggioAperturaTrattamento(err)` (default `MESSAGGIO_APERTURA_TRATTAMENTO` «Non riesco ad aprire il trattamento.») se l’apertura del modulo fallisce. Checkbox `#filter-mostra-archiviati` (spenta all’inizio, `mostraArchiviatiSelezionato`): `impiantiPerFiltro` / `terreniPerFiltro` includono impianti chiusi / terreni archiviati solo nel filtro; `impiantiPerInserimento` tiene le tendine di inserimento sugli aperti. Righe con terreno archiviato: « (archiviato)» e `isRegistroSolaLettura({ registro, terreno: { stato: row.terrenoStato }, impianto })` → solo consultazione (`terrenoStato` aggiunto dai servizi `trattamenti-vigneto-service.js` / `trattamenti-frutteto-service.js`). Test `tests/trattamenti-schede-archiviati.test.js`.

## Registro privato trattamenti (#208/#210)

Meccanica condivisa vigneto / frutteto / seminativo in `shared/js/trattamenti-coltura-page.js` + `shared/js/registro-trattamenti*.js` (pagine `trattamenti-page.js` del modulo).

- **Testata:** frase `NOTA_REGISTRO_PRIVATO` («Registro privato di compilazione… GFV non invia il file al SIAN né al fascicolo.»), pulsanti `#btn-export-registro-csv` / `#btn-export-registro-xml` (`esportaRegistro`: righe con trattamento di `listRows` + dati azienda dal tenant → `registro-trattamenti.csv|xml`, toast «Export del registro privato scaricato. GFV non lo invia al SIAN.»).
- **Riga prodotto:** `htmlMetaRegistro` («Scheda non confermata» / «Confermato: avversità», pulsante `.btn-leggi-scheda` «Leggi scheda», JSON riga in `.registro-json`). Esito in `#registro-scheda-esito`. `attaccaLetturaScheda` (`shared/js/registro-trattamenti-form.js`) → callable `leggiSchedaRegistroTrattamento` (`functions/registro-trattamenti-scheda.js`, client `shared/js/registro-trattamenti-scheda-client.js`): legge **solo** il CSV open data del Ministero della Salute (pagina dataset dati.salute.gov.it, cache in memoria istanza 6 ore, niente Firestore, **nessuna lettura SIAN** dal #415). Se il campo prodotto contiene solo cifre (`numeroDalCampoProdotto`) il form manda anche `numero`/`numeroRegistrazione`: `chiaveRicercaScheda` accetta nome o numero, `normalizzaNumeroRegistrazione` toglie gli zeri iniziali (`002513` = `2513`, `0` resta `0`), `trovaRegistrazioneUnica` per numero trova anche i revocati (#418). Risposta: `prodotti[]`, `proposto` (se l’unico nome esatto è revocato e c’è un prodotto ancora in commercio con lo stesso nome base), `dataLettura`, `fonte`; `htmlPannelloOpenData` mostra avviso «l’etichetta fa fede» (`AVVISO_ETICHETTA_FA_FEDE`), attribuzione IODL (`htmlAttribuzioneOpenData`), elenco **Scegli** se più prodotti, `classificaStatoAmministrativo` (autorizzato / revocato / scaduto / sospeso / non_verificato) con banner rosso e `data-conferma-bloccata` per i non in commercio, altrimenti `campiManuali` (coltura, avversità, dose ha/hl, carenza, numero massimo, intervallo: **scritti dall’azienda**, `registroConfermaManuale`). Non trovato → link `URL_BANCA_FITOSANITARI`; errore → «Gli open data non si leggono…». Righe di impiego del server **non** si usano più (nessun menu impieghi, nessuna rilettura a sei mesi). Conferma → `unisciConfermaSpecie` + `salvaSuProdotto` (`confermeSpecie`, `titolare`, `statoAmministrativoScheda`). Mai valori inventati.
- **Valori d'etichetta (#424/#426/#428):** `shared/js/registro-trattamenti-etichetta.js` (nuovo) legge, per numero di registrazione, `shared/data/fitofarmaci-etichette/per-registrazione/<numero a 6 cifre>.json` (`numeroFileEtichetta` r. 432, `percorsoValoriEtichetta` r. 443, `caricaSchedaEtichetta` r. 458, cache per numero; vocabolario `colture-vocabolario.json` con `caricaVocabolarioColture` r. 485; indice `indice.json`, origine in `README-origine.md`, dati v3 del 17/11/2026, 58 etichette). `preparaEtichetta` restituisce `stato` `mancante` / `da-ricontrollare` / `senza-coltura` / `non-estratta` / `coltura-generica` (categoria «ortaggi» su coltura ortiva, avviso grigio, campi vuoti; non usa «ortaggi» come padre in `righePerColtura`; messaggio `MSG_ETICHETTA_COLTURA_GENERICA` = «L'etichetta cita gli ortaggi in generale, non {coltura}: controlla l'etichetta», `registro-trattamenti-etichetta.js` r. 14, template con `{coltura}` sostituito da `messaggioColturaGenerica` r. 156-159; ramo in `preparaEtichetta` r. 538-541; semaforo `motivo('coltura_generica', 'grigio', …)` in `registro-trattamenti-conformita.js` r. 306-311; testo in grigio `#555` da `htmlMessaggioEtichetta` in `registro-trattamenti-form.js` r. 396-405; solo avviso: `testiSegnalati` (`registro-trattamenti-conformita.js` r. 1081-1085) tiene solo i motivi rosso/giallo, quindi il grigio non entra in «Salvare comunque?» (`shared/js/trattamenti-coltura-page.js` r. 1659-1661) e non blocca il salvataggio) / `coltura-assente` / `pronto` con i messaggi `MSG_ETICHETTA_*`; `righePerColtura` e `candidatiColtura` (plurali, sinonimi, coltura «padre»). Non sceglie l'avversità se è più di una e non scrive un numero se la dose è un intervallo o ha condizioni diverse (`campi.<k>.scrivi` vuoto, `voci[]`). In `shared/js/registro-trattamenti-form.js`: `campiConEtichetta` (r. 398: campi `.registro-coltura`, `.registro-avversita-scelta` con «Scegli…»/«Altra…», `.registro-dose-ha`, `.registro-dose-hl`, `.registro-carenza`, `.registro-massimo`, `.registro-intervallo`), `htmlVociEtichetta` (r. 323, «Scegli la riga che vale per il tuo caso», pulsanti `.registro-voce-etichetta`), `htmlFonteEtichetta` (r. 307, «da etichetta, pag. N» + `data-mostra-frase`), `htmlDicituraEtichetta` (r. 387), `FRASE_CONFERMA_CONTROLLATA` accanto a `data-conferma-manuale`. Il clic su una voce (`applicaVoceEtichetta` r. 752, `segnaVoceScelta` r. 707, `copiaAttributiVoce` r. 652) scrive il valore nel campo e ne copia gli attributi `data-*`; il cambio di `.registro-coltura` o dell'avversità ridisegna (`disegna(..., { ignoraValoriConferma: true })`, r. ~895-910). Salvataggio: `origineDaInput` (r. 585) / `leggiCampiAzienda` (r. 610) → `origineValori` per campo (`origine` `etichetta`|`azienda`, `pagina`, `idRiga`, `unita`, `condizione`, `epoca`, `periodo`, `nonNecessario`) normalizzato da `normalizzaOrigineValori` (`shared/js/registro-trattamenti.js` r. 51) insieme a `carenzaNonNecessaria`; `numeroSingoloTesto` (r. 41) rifiuta intervalli («4-8»). Un valore ritoccato a mano diventa `azienda`. Test: `tests/registro-trattamenti-etichetta.test.js`. **Copertura:** valori solo per i 58 prodotti con file in `per-registrazione/`; per gli altri l'app mostra «Valori d'etichetta non ancora disponibili in GFV per questo prodotto: vedi etichetta» (`MSG_ETICHETTA_MANCANTE`, r. 10). File citati nel `README-origine.md` e assenti nel repo (buco tecnico, non una decisione): elenco in `GUIDA/VIGNETO/tony/guida-tecnica.md`, «Valori d'etichetta».
- **«Leggi scheda» e numero (#418/#422):** `richiestaLetturaScheda` (form r. 74) manda `numero`/`numeroRegistrazione` se l'anagrafica prodotto ha il numero, altrimenti il nome ripulito da `nomeProdottoPerRicercaScheda` (r. 62: toglie prefissi tipo «Inse.», «Fung.», «Conc.» e confezioni «da 1 lt.»); se la ricerca non trova nulla `htmlPannelloOpenData` (r. 465) mostra `.registro-numero-manuale` + `[data-riprova-numero]` «Cerca per numero» (listener r. ~927). #418: ricerca per numero anche per i revocati e niente `NaN` nei campi numerici del form (`valoreInputNumerico`, `numeroFinito`).
- **Operatore da elenco (#422):** `shared/js/registro-operatore.js` (nuovo): `caricaOperatoriAzienda` (users del tenant con ruolo `operaio` o `caposquadra`, `stato == 'attivo'`, come `loadOperai`/`loadCaposquadra` di Gestione lavori), `unisciOperatori`, `riconosciOperatore`, `preparaValoreOperatore`, `riempiTendinaOperatore` (r. 111, `#trattamento-operatore` diventa `<select>` con «— Seleziona —», persone e `OPERATORE_ALTRO` «Altro» che mostra `#trattamento-operatore-altro`), `leggiOperatoreDalForm` (r. 146, salva il **nome visibile**, non l'id), `mostraOperatoreNelForm` (r. 201), `operatoreDaLavoro` (caposquadra, altrimenti operaio). Usato da `shared/js/trattamenti-coltura-page.js` (vigneto e frutteto: Trattamenti e Concimazioni), `modules/orticole/js/trattamenti-page.js` e `modules/seminativo/js/trattamenti-page.js` (stesso script per Trattamenti e Concimazioni); `modules/vigneto/js/concimazioni-page.js` e `modules/frutteto/js/concimazioni-page.js` usano `mostraOperatoreNelForm(t.operatore, { risolviNome: getDisplayNameForUserId })`. Le viste `*-standalone.html` hanno ora `<select id="trattamento-operatore">` + `#trattamento-operatore-altro`. **Visibilità (voluto, Pier 18/11):** `#trattamento-operatore-group` si vede solo con il modulo Manodopera attivo (`shared/js/trattamenti-coltura-page.js` r. 1731-1734; Concimazioni `modules/frutteto/js/concimazioni-page.js` r. 1556-1559); senza Manodopera compare `#trattamento-proprietario-message` «Lavoro svolto dal proprietario (modulo Manodopera non attivo).» e al salvataggio `operatore` resta `''` (r. 1592; Concimazioni r. 1433). Con Manodopera la select ha `required` nell'HTML (`modules/frutteto/views/trattamenti-standalone.html` r. 210-212, `concimazioni-standalone.html` r. 201-203); per le righe da lavoro o attività il codice lo toglie (`trattamenti-coltura-page.js` r. 1386, Concimazioni r. 1254) e per le altre lo rimette (r. 1389, r. 1257). **Elenco operatori, stato attuale:** solo utenti del tenant con ruolo `operaio` o `caposquadra` e `stato == 'attivo'`; titolare e manager non sono nell'elenco e si indicano con «Altro» (testo libero); si salva il nome visibile, non l'id. **Modifica decisa da Pier il 18/11 (titolare e manager nell'elenco), in attesa di PR di codice:** finché non è mergiata la guida descrive il comportamento attuale. **Possibile difetto, da provare nel browser, in attesa di PR:** senza Manodopera il gruppo è nascosto ma per le righe non da lavoro/attività il codice rimette `required` sulla select (`shared/js/trattamenti-coltura-page.js` r. 1389; Concimazioni `modules/frutteto/js/concimazioni-page.js` r. 1257): il browser potrebbe bloccare il salvataggio su un campo nascosto. Regola Pier 18/11: con Manodopera attiva l'operatore è obbligatorio, senza è nascosto.
- **Specie (coltura precompilata, non più «coltura della scheda SIAN»):** `core/config/registro-trattamenti-specie.js` — vigneto da `destinazioneUva` (`vino` → vite da vino, `vendita_uva` → vite da tavola, `misto` → null), frutteto da specie (`Kiwi` → actinidia, `Altro` → null), seminativo da coltura campagna (`Grano` → frumento), orticole da `MAPPA_COLTURA_ORTICOLE` (`colturaSchedaOrticole`); alias in `ALIAS_COLTURA_SCHEDA`.
- **Campi form:** `trattamento-giorni-carenza` (placeholder «Dalla riga confermata, altrimenti dall'anagrafica»), `#registro-nota`, `trattamento-acqua-hl-ha` / `trattamento-acqua-hl-tot` (`bindAcquaCampi`, l’uno dall’altro con la superficie). Mapping Tony: acqua in `tony-form-mapping.js`; numero di registrazione, principio attivo, avversità e carenza **non** si chiedono a voce e non si inventano (li conferma l’azienda dalla lettura pubblica). `tony-form-injector.js` conserva i campi registro della riga (`principioAttivo`, `avversita`, `specieUsata`, `impieghiMassimiAnno`, `giorniMinimiTraPassaggi`, …).
- **Salvataggio:** dopo `validaDosaggiProdotti`, `messaggiAvvisoForm` / `avvisoImpieghiEIntervallo` (non bloccanti: scheda non confermata, numero massimo impieghi nell’anno, intervallo minimo tra passaggi, diluizione) → `confirm(… «Salvare comunque?»)`. Modelli `TrattamentoVigneto` / `TrattamentoFrutteto` / `SeminativoTrattamento` con acqua e righe registro.
- **Cancellazione:** `valutaCancellazioneRegistro` — confermato con meno di tre anni (`ANNI_CONSERVAZIONE_REGISTRO`) richiede la conferma «Confermo di avere già esportato il registro.» (`exportConfermato`); i movimenti di magazzino restano; la riga torna «da completare».
- **Miscela del lavoro:** `lavoro.miscelaPrevista` da Gestione lavori (vedi `GUIDA/MANODOPERA/tony/guida-tecnica.md`, Form Tony → Miscela prevista).
- **Deploy:** resta la sola callable `leggiSchedaRegistroTrattamento`; trigger `onProdottoSchedaScritto` e schedulato `leggiSchedeRegistroInCoda` sono stati **tolti** (#415, `functions/registro-trattamenti-lettura.js` eliminato). `functions/scripts/sync-notification-modules.cjs` copia `shared/js/registro-trattamenti-fonte.js` in `functions/lib/registro-trattamenti-fonte.mjs` (testi fonte/licenza). Test: `tests/registro-trattamenti-csv.test.js` (ricerca sul CSV, per numero, esito nel form, semaforo, `valoreInputNumerico`), `tests/nessun-sian-in-produzione.test.js`.

## Pianificazione e calcolo materiali (condivisi con Vigneto)

Il JS sta nel modulo vigneto; la view frutteto lo carica con `?coltura=frutteto`:

- `../../vigneto/views/pianifica-impianto-standalone.html?coltura=frutteto` — `modules/vigneto/js/pianifica-impianto-page.js`
- `../../vigneto/views/calcolo-materiali-standalone.html?coltura=frutteto` — `modules/vigneto/js/calcolo-materiali-page.js`

## pageType / liste Tony

- **`concimazioni_frutteto`** — `modules/frutteto/js/concimazioni-page.js` (caricato da `concimazioni-standalone.html`, che imposta solo il placeholder) aggiorna `window.currentTableData` ed emette `table-data-ready`.

Anagrafica, dashboard, statistiche e raccolta non espongono ancora `currentTableData` per Tony.

## Terreni (core) → modulo

- `core/terreni-standalone.html`: `gestisciFrutteto(terrenoId)` → `modules/frutteto/views/frutteti-standalone.html?terrenoId=…` (anagrafica).

## Navigazione intent

Target utili: `frutteto`, `frutteti`, `statistiche frutteto`, `raccolta frutta`, `potatura frutteto`, `trattamenti frutteto`, `calcolo materiali frutteto`, `pianificazione impianto frutteto` — allineare a `functions/index.js` / mappa `core/js/tony/engine.js` (procedura utente: **Dashboard Frutteto**, non dashboard vigneto).

## Riassunto Tony

- **`FRUTTETO/utente/guida-sintesi.md`** → campo `guida_sintesi_frutteto` in `tony-service.js` (dedup primo turno come Core / Parco / Vigneto).

## Permessi

`frutteto-statistiche-standalone.html` può restringere a Manager/Amministratore; la dashboard frutteto in campione non replica lo stesso blocco del vigneto: verificare su altre viste.

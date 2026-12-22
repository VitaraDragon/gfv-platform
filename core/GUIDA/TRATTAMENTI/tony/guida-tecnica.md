# Tony — guida tecnica modulo Trattamenti

Modulo tenant: `trattamenti` (minuscolo; `AVAILABLE_MODULES` in `core/config/subscription-plans.js`: 🧪, `price: 4`, `available: true`, `category: 'operativo'`). Verificare sempre su **moduli effettivi** (pagati + prova + bundle), non su `tenant.modules` grezzo. Non è in nessun bundle di `BUNDLES`.

## Stato del codice (base `c77d332b`, PR #670–#687)

- `MODULO_TRATTAMENTI_GATING_ATTIVO = true` in `shared/js/modulo-trattamenti-gate.js` (Opzione A **accesa**). `MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA = false` (campo `tenant.trattamentiRetrocompat`, nessun tenant lo ha).
- Con gating spento (solo test/`options.gatingAttivo:false`) gli helper restituiscono il comportamento storico e **non** leggono il tenant.
- Prova: `functions/module-trial.js` (`AVAILABLE_MODULE_IDS` include `trattamenti`, `MODULE_TRIAL_DAYS = 30`, nessun `MODULE_REQUIRES`). Catalogo Stripe: `functions/scripts/sync-stripe-catalog.js` (`id: 'trattamenti'`, `monthly: 4`, «GFV Modulo Trattamenti»); lo script va eseguito perché esista il prezzo.
- `core/admin/abbonamento-standalone.html`: filtra `module.hidden === true` dai moduli acquistabili (nessun flag impostato su `trattamenti`); dopo `startModuleTrial` riallinea `effectiveModules`/`moduleTrials` dalla risposta della callable.
- `core/js/module-page-guard.js`: `DEFAULT_LABELS.trattamenti = 'Trattamenti'`; `mostraModuloDisattivo('trattamenti')` → «Modulo non attivo» + «Vai ad Abbonamento».

## Gate — `shared/js/modulo-trattamenti-gate.js`

Decisione pura sincrona + helper `*Async` (lettura tenant via `tenant-service.getCurrentTenant`, cache di pagina; errore di lettura → `false`). `options.tenant`/`gatingAttivo` servono ai test.

| Funzione | Significato |
|----------|-------------|
| `isModuloTrattamentiAttivo(tenant, now, options)` / `isModuloTrattamentiAttivoAsync` | modulo effettivo (`hasModuleAccessFromTenant`) |
| `moduloTrattamentiAttivoNota(options, ridisegna)` | lettura sincrona per la UI; tenant ignoto → `false` poi `ridisegna` |
| `creaRecordFitosanitarioDaLavoroConsentito(codiceCategoria, opts)` | `false` solo per `trattamenti` senza modulo; `concimazione` sempre `true` |
| `valutaAllineamentoTrattamentoCollegato(tipoLavoro, risolviCodice, opts)` | `{ salta }`: senza modulo non sincronizza né scollega il record esistente |
| `registroFitosanitarioRidotto(categoria, moduloAttivo)` | `true` se pagina trattamenti senza modulo (storico base) |
| `campiFase3TrattamentiVisibili(+Async)` | campi UE/AGEA, patentino, controllo funzionale |
| `esitoHubTrattamenti(+Async)` → `spento\|visibile\|senza-modulo\|riservato`, `hubTrattamentiVisibile(+Async)`, `hubTrattamentiConsentitoRuolo`, `TESTO_HUB_TRATTAMENTI_RISERVATO` | hub e voce dashboard (manager/admin) |
| `schedeEtichettaVisibili(+Async)`, `leggiSchedaTrattamentiDisponibile(+Async)` | schede nell'hub; «Leggi scheda» nel lavoro |
| `esitoExportTrattamenti(+Async)` → `spento\|base\|registro`, `exportBaseTrattamentiVisibile*`, `exportRegistroUeVisibile*` | quale export mostrare |
| `applicaColonneStoricoBase(table)`, `INDICI_COLONNE_NASCOSTE_STORICO_BASE = [6,7,8,9]`, `applicaSottotitoloPaginaTrattamenti`, `nascondiExportRegistro`, `TESTO_STORICO_BASE_VUOTO`, `TESTO_SOTTOTITOLO_TRATTAMENTI_MODULO_SPENTO`, `TESTO_HUB_TRATTAMENTI_NON_DISPONIBILE` | UI storico base |

## Pagine e file — `modules/trattamenti/`

| Pagina / file | Ruolo |
|---------------|-------|
| `views/trattamenti-hub-standalone.html` (+ `trattamenti-hub.css`) | Registro trattamenti aziendale; titolo «Registro trattamenti», `data-gfv-module="trattamenti"`; bootstrap `avviaHubTrattamenti()` |
| `js/hub-trattamenti-page.js` | Controller hub. `PAGE_ID = 'trattamenti'`, `PAGE_TYPE = 'trattamenti_hub'`. Esito `spento` → `TESTO_HUB_TRATTAMENTI_NON_DISPONIBILE`; `riservato` → «Riservato a manager e amministratore»; `senza-modulo` → `mostraModuloDisattivo`. Periodo via `bindReportPeriodo` (`report-periodo-binder.js`, config `trattamenti` in `modules/report/js/report-periodo.js`: 4 modi, `anniN: 12`, chiave storage `gfv_report_periodo_v1`). Esporta `risolviOperatoriHub`, `htmlDettaglioRiga`. |
| `services/registro-unico.js` | Funzioni pure: `aggregaRegistroUnico`, `filtraRegistroUnico`, `kpiRegistroUnico`, `opzioniFiltroRegistro`, `mappaPatentiniDaProfili`, `categoriaDaMappa`, `eRecordFertilizzante`, `dataIsoRegistro`. Esclude concimazioni (`tipoTrattamento: 'fertilizzante'` o categoria `concimazione`); chiave di dedup `lavoro:<id>` / `attivita:<id>` / `<fonte>:<id>`; righe senza record da lavori (non annullati) e attività senza `lavoroId` di categoria `trattamenti`. |
| `services/registro-unico-lettura.js` | `leggiRegistroUnico`, `creaLettriciPredefinite`: legge in sola lettura vigneti/frutteti (per impianto), `trattamentiSeminativo`, `trattamentiOrticole`, lavori, attività, terreni (anche archiviati), macchine, campagne, `profiliManodopera`; ogni fonte è isolata (errore → vuoto). |
| `services/registro-unico-export.js` | `COLONNE_EXPORT_BASE`, `COLONNE_EXPORT_REGISTRO_UE`, `righeExportBase`, `righeExportRegistroUe`, `preparaDocumentoExport`, `NOTA_EXPORT_PRIVATO`, `dataLetturaRighe`, `operatoriGrezziExport`. File `lavori-trattamenti` / `registro-trattamenti-ue`; PDF orizzontale. |
| `js/registro-export-file.js` | `collegaExportLavori` (base, id `btn-export-base-*`), `collegaExportRegistro` (hub UE), `collegaExportRegistroSuPulsantiBase` (UE sulle pagine coltura), `righeRegistroDaListaColtura`; PDF: `spezzaSoloParole` / `larghezzeColonnePdfConMinIntestazione` (niente spezzatura a metà parola); ExcelJS/jsPDF da CDN al click; stile `EXPORT_VERDE_GFV #2E7D32`. |
| `js/schede-etichetta-pagina.js` | `montaSchedeEtichetta(doc, { tenant })`: sezione `#schede-etichetta` dentro `#hub-app`; elenco da `caricaIndiceEtichette` (open data), dettaglio via `risolviSchedaEtichetta`; testi in `TESTI_SCHEDA_ETICHETTA`, avviso `AVVISO_ETICHETTA_FA_FEDE`. Nessuna scrittura. |
| `js/voce-dashboard-trattamenti.js` | `applicaVoceDashboardTrattamenti(container, opts)`; card `data-gfv-voce-trattamenti="1"`, `HREF_HUB_TRATTAMENTI`. |

Core collegato: `core/js/dashboard-hub.js` (`MODULE_CATALOG.trattamenti`, 🌿; Azioni rapide filtrano hub senza manager/admin), `core/js/dashboard-sections.js` (`createTrattamentiCard` solo se modulo + manager/admin), `core/js/dashboard-controller.js` (`applicaVoceDashboardTrattamenti` con `ruoli`), `core/js/ui-pelle-state.js` (`PELLE_SHELL_ORDER`: voce `trattamenti`, `optional`, `requireManagerOrAdmin: true`, **prima delle colture** — menu moduli e Azioni rapide pelle), `core/js/ui-pelle-icons.js` (`trattamenti: 'flask'`, `'🌿': 'sprout'`). `.btn[hidden]{display:none!important}` in `responsive-standalone.css` / `list-views.css`.

## Moduli condivisi — `shared/js/`

- `trattamenti-campi-fase3.js`: campi opzionali `oraTrattamento`, `parcella`, `codiceColturaEppo` (`MAPPA_EPPO_COLTURA`, `codiceEppoSuggerito`), `stadioFenologicoBbch`, `patentinoOperatore`; `campiFase3DaInviare(root, categoria, visibile)` (gruppo nascosto → chiavi **assenti** dal payload), `preparaCampiFase3NelForm`, `collegaPatentinoOperatore`, `patentinoPerSelezione`. Id DOM: `trattamento-campi-fase3`, `trattamento-ora`, `trattamento-parcella`, `trattamento-codice-eppo`, `trattamento-stadio-bbch`, `trattamento-patentino`.
- `registro-operatore.js`: `etichettaOperatoreExport` (mai uid → «Operatore non disponibile»), `etichettaOperatoreLista` (→ «—»), `risolviNomiOperatoriExport`, `risolviNomeUtente`, `sembraUidUtente`, `OPERATORE_ALTRO`. Operatore del form: tendina `trattamento-operatore` (operai + caposquadra attivi del tenant + «Altro»).
- `scheda-etichetta-contratto.js`: schema `GFV scheda etichetta 1`, `normalizzaSchedaEtichetta`, `normalizzaInserimentoAzienda`, `validaSchedaEtichetta`, `proiettaSchedaSuValori11` (scarta PDF, URL e percorsi di file).
- `scheda-etichetta-sorgenti.js`: registro sorgenti (`ID_ETICHETTA_AZIENDA`, `ID_OPENDATA_MINISTERO`, `ID_FORNITORE_ESTERNO` = Piano B **spento** finché non si passa `attiva:true` + `traduci`), `ORDINE_SORGENTI_DEFAULT`, `risolviSchedaEtichetta`. `CONDIVISIONE_ETICHETTE_TRA_AZIENDE_ATTIVA = false`. Collezione privata `tenants/{tenantId}/schedeEtichetta/{schedaId}`; nessuna UI di inserimento schede azienda oggi.
- `registro-trattamenti-lavoro.js` (`aggiornaSezioneMiscelaLavoro`: miscela se modulo attivo, `#lavoro-prodotti-usati-section` se spento; con modulo attivo e testo già presente resta `readOnly`; `#lavoro-miscela-nome` → suggerimenti da 3ª lettera, max 10, `cercaProdottiSuggerimenti` su schede + elenco Ministero, priorità coltura terreno, revocati/scaduti/sospesi in coda in rosso; **Leggi scheda** = `cercaProdottiUnificata` schede+Ministero senza link forzato; box grigio `MESSAGGIO_SCHEDA_NON_DISPONIBILE`), `registro-trattamenti-lavoro-semaforo.js` + `semaforo-etichetta-pianificazione.js` / `registro-trattamenti-conformita.js` (semaforo spento senza modulo; con dose/ha in etichetta il colore lo decide solo dose/ha, g/hl informativo; rosso g/hl solo se etichetta ha unicamente dose/hl), `registro-trattamenti-campo.js`, `registro-trattamenti-form.js`, `trattamento-campo-from-lavoro.js` (`creaRecordFitosanitarioDaLavoroConsentito`: senza modulo non crea il record `trattamenti`; `concimazione` sì).
- `scarico-magazzino-ui.js`: `applyScaricoMagazzinoUi(t, { hasMagazzinoModule, categoria, moduloTrattamentiAttivo })` — con `categoria === 'trattamenti'` la casella scarico richiede il modulo. Servizio `modules/magazzino/services/trattamento-scarico-magazzino-service.js`: con `categoriaRegistro === 'trattamenti'` e modulo spento ritorna `{ movimentoIds, saltato: true }`.
- `avviso-carenza-raccolta.js`: `aggiornaAvvisoCarenzaDaRiga` e wiring pagine raccolta nascondono il box se modulo non attivo.
- `trattamenti-coltura-page.js`: `mountTrattamentiColturaPage(cfg)` per Vigneto/Frutteto; storico base (`ridotto`) → colonne nascoste, niente conformità né azioni, `htmlCellaProdottiLista(row, ridotto)` mostra `prodottiUsatiTesto`; `esportaRegistro`, `saveTrattamento`, `openModalCompleta`, `apriModificaTrattamento`, `deleteTrattamentoConfirmRow` escono se `registroFitosanitarioRidotto`; export `base` → `collegaExportLavori`, `registro` → `collegaExportRegistroSuPulsantiBase`. Seminativo e Orticole: stessa logica nelle rispettive `trattamenti-page.js`.

## Dati

- Il testo libero «Prodotti usati» sta sul lavoro: campo `prodottiUsatiTesto` (form `lavoro-prodotti-usati` in `core/admin/gestione-lavori-standalone.html`; scritto da `gestione-lavori-events.js` solo se la sezione è visibile ed editabile; mostrato nel dettaglio lavoro). Viene copiato nei record Vigneto/Frutteto/Seminativo/Orticole dai servizi/modelli (`TrattamentoVigneto`, `TrattamentoFrutteto`, `SeminativoTrattamento`, `OrticolaTrattamento`).
- Senza modulo `gestione-lavori-events.js` **conserva** `miscelaPrevista`/`registroAvvisi` esistenti (`miscelaSalvata.conserva`) e non sincronizza il record collegato.
- Fase 3: campi opzionali sui 4 modelli trattamento; `Macchina.dataControlloFunzionale` (Timestamp, form `macchina-data-controllo-funzionale` in `gestione-macchine-standalone.html`, `gestione-macchine-events.js` → `applicaVisibilitaControlloFunzionale`); `numeroPatentino` su `profiliManodopera/{userId}` via `saveProfiloManodoperaPatentino` / `patchProfiloPatentino` (`core/services/profilo-manodopera-service.js`; `profilo-manodopera-normalize.js`). Input `scheda-numero-patentino` nel modal «Scheda competenze» di `gestione-operai-standalone.html`; lettura: manager/admin o proprio profilo.

- Quaderno (PR E, 2026-12-22): tipi seed `Difesa post-raccolta` / `Concia sementi` (`categoriaCodice: 'trattamenti'`) e `Concimazione organica` / `Concimazione minerale` (`concimazione`) in `core/config/app-catalog-seed-data.js`; il seed `initializeTipiLavoroPredefiniti` (Gestione lavori, Diario) aggiunge per nome quelli mancanti anche ai tenant esistenti. `tipoLavoroETrattamento` riconosce `post-raccolta` e `concia`. Irrigazione: `volumeM3` + `unitaVolume: 'm3'` su `lavori` / `attivita` (form `lavoro-volume-irrigazione`, `attivita-volume-irrigazione`; `shared/js/irrigazione-volume-form.js`, visibile se `isTipoIrrigazione`); in `foglioIrrigazioni` record `irrigazioniOrticole` → `volumeM3DaRecord(lavoro|attività)` → «—». PDF quaderno: `righePdfQuaderno` formatta `superficieHa` con `formatEttari`. Nessun mapping Tony per il campo volume.

## Tony

- **Lista**: `pageType: 'trattamenti_hub'` — `window.currentTableData` con `items` (fonte, coltura, terreno, data, operatore, macchina, lavoroId, haRecord) e `summary` («N trattamenti nel registro» / «Nessun trattamento nel periodo»); merge `setContext('page', …)` ed evento `table-data-ready`.
- **Form**: in `core/config/tony-form-mapping.js` i campi `lavoro-acqua-hl-ha`, `lavoro-acqua-hl-tot`, `lavoro-miscela-prodotto`, `lavoro-miscela-dose-ha` hanno `richiedeModuloTrattamenti: true`; `core/js/tony-form-injector.js` li salta (log «modulo trattamenti non attivo») se `isModuloTrattamentiAttivoAsync()` è `false`. Non c'è mapping Tony per `lavoro-prodotti-usati` né per il form trattamento Fase 3.
- **Navigazione**: target APRI_PAGINA hub (es. «trattamenti» / «registro trattamenti») solo con modulo effettivo e ruolo manager/amministratore; altrimenti spiega il limite. Guide in `GUIDA_LOAD_ENTRIES` + `guida_sintesi_trattamenti`.
- Landing: `functions/lib/tony-landing-prompt.js` risponde che il modulo Trattamenti esiste (hub, export Excel/PDF, schede etichetta), rimanda ad Abbonamento per condizioni e non dà consigli sui prodotti.

## Test di riferimento

`tests/modulo-trattamenti-gate.test.js`, `tests/modulo-trattamenti-fase2-gating.test.js`, `tests/trattamenti-campi-fase3.test.js`, `tests/trattamenti-registro-unico.test.js`, `tests/trattamenti-export-fase5.test.js`, `tests/trattamenti-export-grafica-prodotti-usati.test.js`, `tests/trattamenti-schede-fase6.test.js`, `tests/trattamenti-schede-archiviati.test.js`, `tests/trattamento-scarico-magazzino-gate.test.js`, `tests/trattamento-campo-from-lavoro.test.js`, `tests/registro-trattamenti.test.js`, `tests/ui-pelle.test.js`.

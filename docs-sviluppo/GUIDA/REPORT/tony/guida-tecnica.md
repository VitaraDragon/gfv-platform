# Tony — guida tecnica modulo Report

Modulo: **`report`**. Hub: `modules/report/views/report-dashboard-standalone.html` (`hasReportModuleAccess`).

**Regole comuni (2026-12-08):** `report-time-range.js` — confini annata/solare/campagna (anno rif. = fine; 2026 = 2025/26). **Periodo unificato (10 pagine: Sintesi/Vigneto/Terreni/Frutteto/Economici/Manodopera/Macchine/Magazzino/Conto terzi + Entrate):** `report-periodo.js` (`MODI_4` + `CUSTOM_MIGRATE`; Vigneto/Terreni/Frutteto/Economici/Manodopera/Macchine/Magazzino/Conto terzi/Entrate: `anniN` 12; Sintesi: 8) + `report-periodo-stato.js` (URL `?modo=&anno=&da=&a=` + localStorage `gfv_report_periodo_v1:{tenantId}:{uid}`, precedenza URL>storage>default) + `report-periodo-binder.js`. Intervallo: vuote→annata in corso, scambio se invertito, fine `.999`, nessun confronto (policy B). Link: `hrefWithPeriodo` / `hrefReportDedicato(stato?)` / hub cards; Entrate aggiorna `ct-link` con `statoPerLink()`. **Conto terzi:** `loadContoTerziPeriodBundle` include preventivi collegati ai lavori del periodo (ricavi); indicatori stato solo su `preventiviInRange` (5 date). Un preventivo può contare in più periodi. **Magazzino:** nota fissa giacenza attuale (non storica). Tariffe Report: `resolveTariffaOperaio*` senza default 10/12/15; ore senza tariffa escluse + `oreSenzaTariffa` / partial. Compensi: `getTariffaOperaio` invariata.

| Area | Path |
|------|------|
| Hub | `report-dashboard-standalone.html` |
| Terreni | `report-terreni-standalone.html` + `services/report-terreni-aggregate.js` + `services/report-terreni-service.js`; 4 modalità periodo (default annata); perimetro tutti i terreni; una riga per terreno (`classificazioneTerreni`); ricavi/quota da registro mappati a `terrenoId`; costi Economici; produzione da vendemmie/raccolte; layout come Vigneto. |
| Economici | `report-economici-standalone.html` (+ aggregate: `allocatePercentages`, mensile impilato, €/ha su ha grezzi **solo terreni attribuiti**, palette blu/arancione/verde/giallo per Manodopera/Macchine/Prodotti/Carburante, Carburante/`isProdottoCarburante` colore `--carb` `#E0A800`, cache periodo, Chart.js, `prepareEconomiciExportData` con colonna "Anagrafica coltura"; UI riapplica filtri attuali a fine load periodo). **Servizi:** `report-economici-service.js` + `report-economici-aggregate.js` (aggregazione terreno × coltura); `shared/js/riconciliazione-terreni-coltura.js` (`classificaTerrenoColtura`, `riconciliazioneTotale`: stati (i) `STATO_ATTRIBUITO`, (ii) `STATO_MODULO_INATTIVO`, (iii) `STATO_SENZA_ANAGRAFICA`, (?) `STATO_COLTURA_NON_RICONOSCIUTA` con sotto-etichette `ETICHETTA_SENZA_MODULO_DEDICATO`/`ETICHETTA_NON_RICONOSCIUTA`; somma stati = totale; `famigliaColtura` ignora morfologia tipoCampo; arricchimento righe con `statoAnagrafica`, note riconciliazione). `shared/js/coltura-terreno.js` (`famigliaColtura`: vigneto/frutteto/orticole/seminativo/altro/nessuna per categoria o nome, preferisce categoria). **Ore manodopera:** conta solo ore validate per data nel periodo (`report-labour-ore-periodo.js`). |
| Vigneto | `report-standalone.html` + `services/report-vigneto-aggregate.js` + `services/report-vigneto-service.js`; ricavi certi da `report-ricavi-registro.js` (`aggregaRicaviPerModulo`, modulo vigneto) con data da `report-ricavi-raccolta.js` (`dataRicavo` = data raccolta se collegata); quota stimata separata; costi da Economici (attribuito + famiglia vigneto → terrenoId); produzione/resa da vendemmie; serie `periodoSerie` (4 modi, n=4); Macchine categoria solo con Parco Macchine. Solo se `vigneto` in modules. |
| Conto terzi | `report-conto-terzi-standalone.html` + binder periodo (`pageId: 'conto-terzi'`) + `services/report-conto-terzi-service.js` / `report-conto-terzi-aggregate.js` + palette. Preventivi collegati ai lavori per ricavi; indicatori stato su date in range. |
| Frutteto | `report-frutteto-standalone.html` + `report-frutteto-service.js` / `report-frutteto-aggregate.js`; ricavi certi da `report-ricavi-registro.js` (`aggregaRicaviPerModulo`); quota stimata (`quotaStimataConferimenti`) separata. |
| Magazzino / Manodopera | `report-magazzino-standalone.html` (binder `magazzino`; nota giacenza attuale), `report-manodopera-standalone.html` (se moduli attivi). |
| Macchine | `report-macchine-standalone.html` + binder `macchine`; solo con `parcomacchine` / `parco-macchine`. |
| Entrate (admin) | `core/admin/entrate-standalone.html` + binder `entrate` (stesso storage/URL); filtro su `data`; `ct-link` con periodo; avviso non bloccante se salvataggio fuori periodo; la Vista conferimento segue il periodo (movimenti nel periodo, o annata se senza movimenti; dettaglio completo). |
| Sintesi | `report-sintesi-standalone.html` + `services/report-sintesi-aggregate.js` + `services/report-sintesi-service.js` + riuso `report-ricavi-registro.js`. Serie `periodoSerie` (4 modi, n=4); ricavi certi / quota stimata / costi Economici / margine; Conto terzi escluso; Macchine categoria solo con Parco Macchine; export Excel. **Non ha ancora un target nel page-map Tony** (non aggiunto in questa consegna). |

Card hub: Frutteto/Magazzino/Manodopera se modulo attivo; Macchine se Parco Macchine; Sintesi attiva (`report-sintesi-standalone.html`); Conto terzi se `contoterzi`.

Catalog dashboard: `MODULE_CATALOG.report` in `dashboard-hub.js`.

Guide: `REPORT/utente/guida.md`, `guida-sintesi.md`. Caricate da `tony-service.js` (`GUIDA_LOAD_ENTRIES` + `guida_sintesi_*`).

## Page-map / tony-nav

| Target | Path |
|--------|------|
| `report` | `modules/report/views/report-dashboard-standalone.html` |
| `report terreni` | `modules/report/views/report-terreni-standalone.html` |
| `report economici` | `modules/report/views/report-economici-standalone.html` |
| `report vigneto` | `modules/report/views/report-standalone.html` |
| `report conto terzi` | `modules/report/views/report-conto-terzi-standalone.html` |

Nessun target page-map per Sintesi (ancora). In `tony-routes.json`, `TONY_PAGE_MAP`, gate modulo `report`, quick-reply «portami al report». Sintesi guida: `guida_sintesi_report`.


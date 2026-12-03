# Tony — guida tecnica modulo Report

Modulo: **`report`**. Hub: `modules/report/views/report-dashboard-standalone.html` (`hasReportModuleAccess`).

| Area | Path |
|------|------|
| Hub | `report-dashboard-standalone.html` |
| Terreni | `report-terreni-standalone.html` |
| Economici | `report-economici-standalone.html` (+ aggregate: `allocatePercentages`, mensile impilato, €/ha su ha grezzi **solo terreni attribuiti**, palette blu/arancione/verde/giallo per Manodopera/Macchine/Prodotti/Carburante, Carburante/`isProdottoCarburante` colore `--carb` `#E0A800`, cache periodo, Chart.js, `prepareEconomiciExportData` con colonna "Anagrafica coltura"; UI riapplica filtri attuali a fine load periodo). **Servizi:** `report-economici-service.js` + `report-economici-aggregate.js` (aggregazione terreno × coltura); `shared/js/riconciliazione-terreni-coltura.js` (`classificaTerrenoColtura`, `riconciliazioneTotale`: stati (i) `STATO_ATTRIBUITO`, (ii) `STATO_MODULO_INATTIVO`, (iii) `STATO_SENZA_ANAGRAFICA`, (?) `STATO_COLTURA_NON_RICONOSCIUTA` con sotto-etichette `ETICHETTA_SENZA_MODULO_DEDICATO`/`ETICHETTA_NON_RICONOSCIUTA`; somma stati = totale; `famigliaColtura` ignora morfologia tipoCampo; arricchimento righe con `statoAnagrafica`, note riconciliazione). `shared/js/coltura-terreno.js` (`famigliaColtura`: vigneto/frutteto/orticole/seminativo/altro/nessuna per categoria o nome, preferisce categoria). **Ore manodopera:** conta solo ore validate per data nel periodo (`report-labour-ore-periodo.js`). |
| Vigneto MVP | `report-standalone.html` (solo se `vigneto` in modules) |

Card (frutteto, magazzino, manodopera, contoTerzi, sintesi): attive, aprono sezioni dedicate con dati e statistiche per area.

Catalog dashboard: `MODULE_CATALOG.report` in `dashboard-hub.js`.

Guide: `REPORT/utente/guida.md`, `guida-sintesi.md`. Caricate da `tony-service.js` (`GUIDA_LOAD_ENTRIES` + `guida_sintesi_*`).

## Page-map / tony-nav

| Target | Path |
|--------|------|
| `report` | `modules/report/views/report-dashboard-standalone.html` |
| `report terreni` | `modules/report/views/report-terreni-standalone.html` |
| `report economici` | `modules/report/views/report-economici-standalone.html` |
| `report vigneto` | `modules/report/views/report-standalone.html` |

In `tony-routes.json`, `TONY_PAGE_MAP`, gate modulo `report`, quick-reply «portami al report». Sintesi: `guida_sintesi_report`.


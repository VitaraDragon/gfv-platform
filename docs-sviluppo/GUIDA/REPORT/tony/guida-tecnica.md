# Tony — guida tecnica modulo Report

Modulo: **`report`**. Hub: `modules/report/views/report-dashboard-standalone.html` (`hasReportModuleAccess`).

| Area | Path |
|------|------|
| Hub | `report-dashboard-standalone.html` |
| Terreni | `report-terreni-standalone.html` |
| Economici | `report-economici-standalone.html` (+ aggregate: `allocatePercentages`, mensile impilato, €/ha su ha grezzi **solo terreni attribuiti**, Carburante/`isProdottoCarburante` colore `--carb` `#E0A800`, cache periodo, Chart.js, `prepareEconomiciExportData`; UI riapplica filtri attuali a fine load periodo). **Servizi:** `report-economici-service.js` + `report-economici-aggregate.js` (aggregazione terreno × coltura); `shared/js/riconciliazione-terreni-coltura.js` (classificazione terreni: attribuito/modulo_inattivo/senza_anagrafica, arricchimento righe con `statoAnagrafica`, note riconciliazione). **Ore manodopera:** conta solo ore validate per data nel periodo (`report-labour-ore-periodo.js`). |
| Vigneto MVP | `report-standalone.html` (solo se `vigneto` in modules) |

Card «soon» (frutteto, magazzino, manodopera, contoTerzi, sintesi): `href: '#'` + badge In sviluppo — **non** navigare come pagine reali.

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


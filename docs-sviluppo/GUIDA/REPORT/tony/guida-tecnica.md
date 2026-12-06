# Tony — guida tecnica modulo Report

Modulo: **`report`**. Hub: `modules/report/views/report-dashboard-standalone.html` (`hasReportModuleAccess`).

| Area | Path |
|------|------|
| Hub | `report-dashboard-standalone.html` |
| Terreni | `report-terreni-standalone.html` |
| Economici | `report-economici-standalone.html` (+ aggregate: `allocatePercentages`, mensile impilato, €/ha su ha grezzi **solo terreni attribuiti**, palette blu/arancione/verde/giallo per Manodopera/Macchine/Prodotti/Carburante, Carburante/`isProdottoCarburante` colore `--carb` `#E0A800`, cache periodo, Chart.js, `prepareEconomiciExportData` con colonna "Anagrafica coltura"; UI riapplica filtri attuali a fine load periodo). **Servizi:** `report-economici-service.js` + `report-economici-aggregate.js` (aggregazione terreno × coltura); `shared/js/riconciliazione-terreni-coltura.js` (`classificaTerrenoColtura`, `riconciliazioneTotale`: stati (i) `STATO_ATTRIBUITO`, (ii) `STATO_MODULO_INATTIVO`, (iii) `STATO_SENZA_ANAGRAFICA`, (?) `STATO_COLTURA_NON_RICONOSCIUTA` con sotto-etichette `ETICHETTA_SENZA_MODULO_DEDICATO`/`ETICHETTA_NON_RICONOSCIUTA`; somma stati = totale; `famigliaColtura` ignora morfologia tipoCampo; arricchimento righe con `statoAnagrafica`, note riconciliazione). `shared/js/coltura-terreno.js` (`famigliaColtura`: vigneto/frutteto/orticole/seminativo/altro/nessuna per categoria o nome, preferisce categoria). **Ore manodopera:** conta solo ore validate per data nel periodo (`report-labour-ore-periodo.js`). |
| Vigneto MVP | `report-standalone.html` (solo se `vigneto` in modules) |
| Conto terzi (#611/#613/#619/#621) | `report-conto-terzi-standalone.html` + `services/report-conto-terzi-aggregate.js` + `js/report-chart-colors.js` + `css/report-chart-palette.css`. **Due misure ettari:** `resolveEttariDistintiTerreni` → KPI/`ettari` = **Superficie servita** (`ettariLabel` r. 807); `resolveEttariLavorati` (r. 338) = somma passaggi → `ettariLavorati` (r. 808). **€/ha:** `euroPerHa(ricaviVal, ettariLavorati)` (import da `report-economici-aggregate.js` r. 195; vuoto se ha ≤ 0). `aggregateByCliente` (r. 488) espone entrambe. Note Excel (r. 991): «Superficie servita = terreni contati una volta; Ettari lavorati = somma dei passaggi; €/ha sugli ettari lavorati.» UI: `fmtNum(..., 2)` su ha (KPI r. 524, tabella r. 783, schede r. 746); Excel `numFmt = '0.00'` (r. 968–992). Cassetto: CSS `td.col-prev .prev-num { white-space: nowrap }` (r. 115–116), `rif-id` può andare a capo (r. 118–119); `td.col-tipo` / `td.col-terr` `white-space: normal` (r. 101–103); badge `.warn-badge` nowrap (r. 132–133). Grafici: `RICAVI_COLOR` / `COSTI_COLOR` (r. 357–358) = `COLORS.prod` / `COLORS.mac`; barre clienti con `chartColorsForItems(..., { reservedColors: [RICAVI_COLOR, COSTI_COLOR] })` (`report-chart-colors.js` r. 109). |

Card (frutteto, magazzino, manodopera, sintesi): attive, aprono sezioni dedicate. Conto terzi: riga tabella sopra.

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

In `tony-routes.json`, `TONY_PAGE_MAP`, gate modulo `report`, quick-reply «portami al report». Sintesi: `guida_sintesi_report`.


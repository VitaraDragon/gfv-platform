# Report — sintesi per Tony

Modulo **`report`** (Report/Bilancio). Ingresso dal **pulsante moduli** → **Report**.

## Cosa c’è oggi
- Hub `report-dashboard`: card per area.
- **Terreni** (featured) → `report-terreni-standalone.html` (stato campi, confronti, input/ore).
- **Economici** → `report-economici-standalone.html` (KPI + grafici impilati per categoria, quote % coerenti, €/ha su ettari attribuiti non arrotondati, costi terreno × coltura con Carburante in giallo ambra distinto da Macchine, filtri terreno/coltura preservati al cambio periodo, dettaglio voci, export filtrato; niente ricavi/margine). **Ore manodopera:** conta solo ore validate per data nel periodo. **Riconciliazione terreni:** * sul nome terreno = senza anagrafica coltura (vigneto/frutteto/campagna); ore/costi compaiono in Economici/Statistiche generale ma non nelle Statistiche modulo specifico; note a fondo pagina spiegano.
- Con **Vigneto** attivo: card Vigneto → `report-standalone.html` (export/tabelle vendemmie/lavori MVP).
- Altre card (Frutteto, Magazzino, Manodopera, Conto terzi, Sintesi): spesso badge **In sviluppo** (href `#`) finché non implementate.

## Gate
Senza modulo Report: messaggio di blocco e invito ad **Abbonamento**.

**← Dashboard Principale** dall’hub. Non inventare export o bilanci economici se la card è «in sviluppo».

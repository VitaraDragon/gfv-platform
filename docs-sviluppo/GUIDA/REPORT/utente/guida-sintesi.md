# Report — sintesi per Tony

Modulo **`report`** (Report/Bilancio). Ingresso dal **pulsante moduli** → **Report**.

## Cosa c’è oggi
- Hub `report-dashboard`: card per area.
- **Terreni** (featured) → `report-terreni-standalone.html` (stato campi, confronti, input/ore).
- **Economici** → `report-economici-standalone.html` (KPI + grafici impilati per categoria blu/arancione/verde/giallo per manodopera/macchine/prodotti/carburante, quote % coerenti, €/ha su ettari attribuiti non arrotondati, costi terreno × coltura, filtri terreno/coltura preservati al cambio periodo, dettaglio voci, export filtrato; niente ricavi/margine). **Ore manodopera:** conta solo ore validate per data nel periodo. **Riconciliazione terreni:** stati (i) attribuito a modulo, (ii) modulo di famiglia non attivo, (iii) modulo attivo senza anagrafica coltura (asterisco *), (?) coltura senza modulo dedicato (Olivo/Prato/Medica) o non riconosciuta; somma (i)+(ii)+(iii)+(?) = totale; famiglia coltura ignora morfologia campo; colonna export "Anagrafica coltura"; note a fondo pagina spiegano.
- Con **Vigneto** attivo: card Vigneto → `report-standalone.html` (export/tabelle vendemmie/lavori MVP).
- **Conto terzi** → `report-conto-terzi-standalone.html`: KPI con **Superficie servita** (terreni una volta) e **Ettari lavorati** (somma passaggi); **€/ha** sugli ettari lavorati (vuoto se 0); ettari a 2 decimali; cassetto con PREV intero, Tipo/Terreno a capo, badge «Senza prev.» intero; grafici palette condivisa (Ricavi/Costi riservati); Excel con note sulla differenza delle due misure.
- Altre card (Frutteto, Magazzino, Manodopera, Sintesi): attive, raccolgono dati e statistiche per area.

## Gate
Senza modulo Report: messaggio di blocco e invito ad **Abbonamento**.

**← Dashboard Principale** dall’hub. 

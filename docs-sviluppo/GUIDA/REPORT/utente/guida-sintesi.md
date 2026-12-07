# Report — sintesi per Tony

Modulo **`report`** (Report/Bilancio). Ingresso dal **pulsante moduli** → **Report**.

## Cosa c’è oggi
- **Anno di riferimento** (agraria) = anno di fine annata (2026 = 2025/26); etichetta «2025/26»; apertura sull’annata in corso; stessa regola in Vendite ed entrate.
- **Ore senza tariffa** escluse dal costo in tutti i report (niente default 10 €/h); costo parziale (*) e nota «N h senza tariffa escluse».
- Hub `report-dashboard`: card per area.
- **Terreni** (featured, sempre con Report) → `report-terreni-standalone.html`: produzione/resa/ricavi/costi/margine **per terreno** e **per campagna (1 set–31 ago)**; tutti i terreni aziendali; export Excel. Totali possono non coincidere con la Sintesi (annata 11/11–10/11; terreni senza campagna/altra coltura in «Altri costi»).
- **Economici** → `report-economici-standalone.html` (KPI + grafici impilati per categoria blu/arancione/verde/giallo per manodopera/macchine/prodotti/carburante, quote % coerenti, €/ha su ettari attribuiti non arrotondati, costi terreno × coltura, filtri terreno/coltura preservati al cambio periodo, dettaglio voci, export filtrato; niente ricavi/margine). **Ore manodopera:** conta solo ore validate per data nel periodo. **Riconciliazione terreni:** stati (i) attribuito a modulo, (ii) modulo di famiglia non attivo, (iii) modulo attivo senza anagrafica coltura (asterisco *), (?) coltura senza modulo dedicato (Olivo/Prato/Medica) o non riconosciuta; somma (i)+(ii)+(iii)+(?) = totale; famiglia coltura ignora morfologia campo; colonna export "Anagrafica coltura"; note a fondo pagina spiegano.
- Con **Vigneto** attivo: card Vigneto → `report-standalone.html` (produzione, resa, ricavi dal registro, costi e margine per vigneto, confronto annate, export Excel).
- **Conto terzi** → `report-conto-terzi-standalone.html`: KPI con **Superficie servita** (terreni una volta) e **Ettari lavorati** (somma passaggi); **€/ha** sugli ettari lavorati (vuoto se 0); ettari a 2 decimali; cassetto con PREV intero, Tipo/Terreno a capo, badge «Senza prev.» intero; grafici palette condivisa (Ricavi/Costi riservati); Excel con note sulla differenza delle due misure.
- **Frutteto** (se attivo): produzione/resa/costi + ricavi certi dal registro Vendite ed entrate; quota stimata da acconti/saldi separata (mai sommata).
- **Magazzino** / **Manodopera** (se attivi): report di area con export Excel.
- **Macchine**: solo con Parco Macchine attivo.
- **Sintesi** → `report-sintesi-standalone.html`: ricavi certi dal registro (imponibile, IVA esclusa), quota stimata in KPI/colonna separati, costi come Economici, margine solo su ricavi certi; aree = moduli attivi (Frutteto, Vigneto, Terreni) + Altri costi; confronto annate (agraria/solare, senza intervallo personalizzato); Conto terzi escluso; Macchine categoria solo con Parco Macchine; export Excel (KPI, Per area, Confronto annate, Note).

## Gate
Senza modulo Report: messaggio di blocco e invito ad **Abbonamento**. Sintesi ed Economici: Manager/Amministratore.

**← Dashboard Principale** dall’hub.

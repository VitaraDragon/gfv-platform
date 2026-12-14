# Report — sintesi per Tony

Modulo **`report`** (Report/Bilancio). Ingresso dal **pulsante moduli** → **Report**.

## Cosa c’è oggi
- **Periodo condiviso** (Sintesi/Vigneto/Terreni/Frutteto/Economici/Manodopera/Macchine/Magazzino/Conto terzi; anche registro Entrate): 4 modalità (annata default, campagna set–ago, anno solare, intervallo); anno rif. = fine (2026 = 2025/26); memoria in URL + dispositivo (non profilo); link Report portano il periodo. Intervallo: vuote→annata in corso, no confronto.
- **Ore senza tariffa** escluse dal costo in tutti i report (niente default 10 €/h); costo parziale (*) e nota «N h senza tariffa escluse» sul perimetro/periodo.
- Hub `report-dashboard`: card per area (href con periodo se presente).
- **Terreni** (featured, sempre con Report) → `report-terreni-standalone.html`: produzione/resa/ricavi/costi/margine **per terreno**; apre sull’annata; tutti i terreni aziendali; export Excel. Perimetro diverso dalla Sintesi (terreni senza campagna/altra coltura in «Altri costi» in Sintesi).
- **Economici** → `report-economici-standalone.html` (KPI + grafici impilati per categoria blu/arancione/verde/giallo per manodopera/macchine/prodotti/carburante, quote % coerenti, €/ha su ettari attribuiti non arrotondati, costi terreno × coltura, filtri terreno/coltura preservati al cambio periodo, dettaglio voci, export filtrato; niente ricavi/margine). **Ore manodopera:** conta solo ore validate per data nel periodo. **Riconciliazione terreni:** stati (i) attribuito a modulo, (ii) modulo di famiglia non attivo, (iii) modulo attivo senza anagrafica coltura (asterisco *), (?) coltura senza modulo dedicato (Olivo/Prato/Medica) o non riconosciuta; somma (i)+(ii)+(iii)+(?) = totale; famiglia coltura ignora morfologia campo; colonna export "Anagrafica coltura"; note a fondo pagina spiegano.
- Con **Vigneto** attivo: card Vigneto → `report-standalone.html` (produzione, resa, ricavi dal registro, costi e margine per vigneto, confronto periodi, export Excel).
- **Conto terzi** → `report-conto-terzi-standalone.html`: periodo a 4 modalità; indicatori con **Superficie servita** / **Ettari lavorati** / **€/ha**; ricavi da preventivo collegato anche fuori range date; indicatori stato preventivi solo sulle 5 date nel periodo; Excel con note.
- **Frutteto** (se attivo): produzione/resa/costi + ricavi certi dal registro Vendite ed entrate; quota stimata da acconti/saldi separata (mai sommata).
- **Magazzino** / **Manodopera** (se attivi): report di area con periodo a 4 modalità ed export Excel; Magazzino: giacenza/valore = attuale in anagrafica.
- **Macchine**: solo con Parco Macchine attivo; periodo a 4 modalità.
- **Sintesi** → `report-sintesi-standalone.html`: ricavi certi dal registro (imponibile, IVA esclusa), quota stimata in KPI/colonna separati, costi come Economici, margine solo su ricavi certi; aree = moduli attivi (Frutteto, Vigneto, Terreni) + Altri costi; 4 modalità periodo; Conto terzi escluso; Macchine categoria solo con Parco Macchine; export Excel (KPI, Per area, Confronto periodi, Note).

## Gate
Senza modulo Report: messaggio di blocco e invito ad **Abbonamento**. Sintesi ed Economici: Manager/Amministratore.

**← Dashboard Principale** dall’hub.

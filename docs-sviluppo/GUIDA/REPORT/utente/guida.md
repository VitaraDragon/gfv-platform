# Guida Report / Bilancio

Il modulo **Report** raccoglie viste e export per area (terreni, colture, …). Serve il modulo attivo in **Abbonamento** (o prova).

---

## Percorso consigliato

1. **Pulsante moduli** (graffetta in alto a sinistra) → **Report** → hub. **[Impara qui](#mini-guida-hub-report)**  
2. Aprite **Terreni** (report campi). **[Impara qui](#mini-guida-report-terreni)**  
3. Aprite **Economici** per i costi per terreno/coltura. **[Impara qui](#mini-guida-report-economici)**  
4. Se avete **Vigneto**, usate la card **Vigneto** per gli export MVP. **[Impara qui](#mini-guida-report-vigneto)**  

---

## Indice

| Argomento | Link |
|-----------|------|
| Hub Report | [Impara qui](#mini-guida-hub-report) |
| Report Terreni | [Impara qui](#mini-guida-report-terreni) |
| Report Economici | [Impara qui](#mini-guida-report-economici) |
| Report Vigneto | [Impara qui](#mini-guida-report-vigneto) |
| Aree in sviluppo | [Impara qui](#aree-in-sviluppo) |

---

## Mini-guida hub Report

1. Aprite il **pulsante moduli** → **Report**.  
2. Vedete una griglia di card; quelle operative hanno link, quelle **In sviluppo** non aprono ancora una pagina.  
3. **← Dashboard Principale** torna alla home.

---

## Mini-guida report Terreni

1. Dall'hub toccate **Terreni**.  
2. Esplorate stato campi, confronti di annata e input/ore sul terreno selezionato (come da etichette in pagina).  
3. Se mancano dati, verificate **Terreni** e i registri di lavoro/diario.

---

## Mini-guida report Economici

1. Dall'hub toccate **Economici**.  
2. Scegliete il **periodo** (annata agraria, anno solare o intervallo), eventualmente **terreno** e **coltura**. Cambiando solo terreno/coltura la tabella si aggiorna subito senza ricaricare tutto il periodo.  
3. In alto vedete i **riquadri** (totale costi con barretta e percentuali per categoria che sommano a 100, €/ha sui terreni attribuiti allineato a tabella ed export, ore, voci incomplete), i **grafici** (ciambella per categoria, barre impilate per terreno, andamento mensile impilato per categoria) e poi la tabella. Su telefono la tabella diventa **schede** per terreno × coltura.  
4. Le colonne di costo sono **Manodopera** (blu), **Macchine** (arancione), **Prodotti** (verde) e **Carburante** (giallo ambra). Uscite magazzino e prodotti trattamento riconosciuti come carburante finiscono in Carburante; il resto in Prodotti. Manodopera e macchine compaiono prima; prodotti e carburante possono arrivare un attimo dopo («Sto caricando i prodotti…»). Cambiando il **periodo** restano applicati terreno e coltura già scelti (tabella, grafici, riquadri ed export).  
5. **Ore e costi manodopera:** contano solo le ore validate (con data dell'ora nel periodo), anche su lavori non ancora completati. Se un'ora non è validata o cade fuori dal periodo selezionato, non compare nei costi.  
6. Tocca una **riga** o una colonna di costo (anche una scheda sul telefono) per il **dettaglio voci**: data, origine, descrizione e importo; dove manca il prezzo compare «prezzo mancante». Vale anche per **Non attribuito a un terreno**.  
7. Se il totale è parziale compare un **avviso in alto** e l'asterisco (*) sulle cifre; «—» solo se non c'è alcun valore noto. **Riconciliazione terreni e colture:** ogni terreno viene classificato secondo lo stato dell'anagrafica coltura. Gli stati sono:  
   - **(i) Attribuito a modulo**: esiste almeno un record coltura (vigneto/frutteto/campagna) e il modulo è attivo.  
   - **(ii) Modulo di famiglia non attivo**: la famiglia coltura è riconosciuta (es. vigneto, frutteto, seminativo, orticole) ma il modulo non è attivo. Ore e costi compaiono in Economici e Statistiche generali, ma non nelle Statistiche del modulo specifico.  
   - **(iii) Modulo attivo senza anagrafica coltura**: il modulo è attivo ma manca il record coltura (vigneto/frutteto/campagna). Un asterisco (*) appare sul nome del terreno. Ore e costi compaiono in Economici e Statistiche generali, ma non nelle Statistiche del modulo specifico fino a quando non si crea il record coltura.  
   - **(?) Coltura senza modulo dedicato**: coltura nota ma senza modulo specifico (es. Olivo, Prato, Medica) o coltura non riconosciuta (anagrafica vuota o illeggibile). Diverso da «modulo non attivo».  
   La somma **(i) + (ii) + (iii) + (?) = totale** terreni. La classificazione considera solo la **famiglia coltura** (vigneto/frutteto/seminativo/orticole) senza la morfologia del campo (pianura/collina/montagna). Nel foglio Excel esportato compare la colonna **Anagrafica coltura** che indica lo stato. Le note a fondo pagina spiegano la riconciliazione.  
8. **Esporta Excel** esporta **esattamente ciò che vedi** (filtri inclusi), con colonna **Carburante** e **Anagrafica coltura**: fogli Dettaglio, Per coltura, Totale azienda, **Voci** e Note. In questa scheda non ci sono ricavi né margine.

---

## Mini-guida report Vigneto

Compare solo se il modulo **Vigneto** è attivo. Apre la vista report vigneto (export/tabelle vendemmie e lavori — MVP). Senza Vigneto la card non viene proposta.

---

## Aree disponibili

Le sezioni **Frutteto**, **Magazzino**, **Manodopera**, **Conto terzi** e **Sintesi** trasversale sono attive e raccolgono dati e statistiche specifiche per ogni area. Ogni sezione presenta indicatori, conteggi e viste dedicate all'area di competenza.

---

## Se qualcosa non compare

1. Modulo **Report** attivo?  
2. Per Vigneto: anche il modulo **Vigneto** attivo?  
3. Ruolo e tenant corretti?

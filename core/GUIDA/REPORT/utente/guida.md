# Guida Report / Bilancio

Il modulo **Report** raccoglie viste e export per area (terreni, colture, …). Serve il modulo attivo in **Abbonamento** (o prova).

**Periodo condiviso (Sintesi, Vigneto, Terreni, Frutteto, Economici, Manodopera, Macchine, Magazzino, Conto terzi):** quattro modalità nello stesso selettore — **Annata agraria** (11 nov–10 nov, default) · **Campagna** (1 set–31 ago) · **Anno solare** · **Intervallo**. **Anno di riferimento** = anno in cui **finisce** l’annata/campagna (2026 = 2025/26). Nessun anno futuro. Il periodo si ricorda nel **link (URL)** e sul **dispositivo** (non nel profilo). In Intervallo, se manca una data si usa l’annata in corso; date invertite si scambiano; non c’è confronto con periodi precedenti. I link tra Report portano il periodo corrente. (Il registro **Vendite ed entrate** usa lo stesso periodo condiviso; dettagli nella guida CORE.)

**Ore senza tariffa:** nei report le ore senza tariffa oraria configurata **non** entrano nel costo (niente tariffa di default). Il costo resta sui valori noti, segnato **parziale** (*); in nota compare quante ore sono state escluse. «—» solo se non c’è alcun valore noto.

---

## Percorso consigliato

1. **Pulsante moduli** (graffetta in alto a sinistra) → **Report** → hub. **[Impara qui](#mini-guida-hub-report)**  
2. Aprite **Terreni** (report campi). **[Impara qui](#mini-guida-report-terreni)**  
3. Aprite **Economici** per i costi per terreno/coltura. **[Impara qui](#mini-guida-report-economici)**  
4. Se avete **Vigneto**, usate la card **Vigneto** per produzione, ricavi dal registro, costi e margine. **[Impara qui](#mini-guida-report-vigneto)**  
5. Se avete **Conto terzi**, aprite la card **Conto terzi** per i totali e i grafici del periodo. **[Impara qui](#mini-guida-report-conto-terzi)**  
6. Aprite **Sintesi** per ricavi, costi e margine per area con confronto fra annate. **[Impara qui](#mini-guida-report-sintesi)**  

---

## Indice

| Argomento | Link |
|-----------|------|
| Hub Report | [Impara qui](#mini-guida-hub-report) |
| Report Terreni | [Impara qui](#mini-guida-report-terreni) |
| Report Economici | [Impara qui](#mini-guida-report-economici) |
| Report Vigneto | [Impara qui](#mini-guida-report-vigneto) |
| Report Conto terzi | [Impara qui](#mini-guida-report-conto-terzi) |
| Report Sintesi | [Impara qui](#mini-guida-report-sintesi) |
| Altre aree | [Impara qui](#aree-disponibili) |

---

## Mini-guida hub Report

1. Aprite il **pulsante moduli** → **Report**.  
2. Vedete una griglia di card; quelle operative hanno link, quelle **In sviluppo** non aprono ancora una pagina.  
3. **← Dashboard Principale** torna alla home.

---

## Mini-guida report Terreni

1. Dall'hub toccate **Terreni** (card sempre presente con il modulo Report).  
2. Scegliete il **tipo periodo** (come in Sintesi/Vigneto: annata, campagna set–ago, anno solare o intervallo). La pagina si apre sull’**annata** in corso; la campagna è una scelta. Filtrate per **Famiglia** (moduli attivi + «Senza coltura / altre colture») e **Terreno**.  
3. In alto: indicatori (produzione, resa, ricavi certi, quota stimata, costi, margine) con confronto al periodo precedente; grafici; tabella o schede per terreno. Tocca una riga per il **cassetto** (serie periodi, raccolte/cicli, costi per coltura, link al report di famiglia se Vigneto/Frutteto).  
4. **Perimetro diverso dalla Sintesi:** il periodo è condiviso; qui entrano **tutti** i terreni aziendali (anche senza campagna o con altra coltura), mentre la Sintesi manda quelli senza coltura dedicata in «Altri costi». I totali quindi possono non coincidere.  
5. Ricavi certi solo dal registro (imponibile, IVA esclusa); una vendita collegata a una raccolta conta nel periodo della data della raccolta, le altre alla data della vendita (il registro Entrate elenca per data dell'entrata); quota stimata separata, mai sommata; margine solo sui ricavi certi. Ore senza tariffa escluse sul perimetro/filtro e nel periodo scelto (costo *parziale*); niente tariffa di default. Avvisi se manca campagna/coltura in anagrafica o se c'è produzione commerciale senza vendite.  
6. **Esporta Excel** replica KPI, per terreno, confronto periodi, raccolte, costi per coltura e Note.

---

## Mini-guida report Economici

1. Dall'hub toccate **Economici**.  
2. Scegliete il **periodo** (annata agraria, campagna set–ago, anno solare o intervallo), eventualmente **terreno** e **coltura**. Cambiando solo terreno/coltura la tabella si aggiorna subito senza ricaricare tutto il periodo.  
3. In alto vedete i **riquadri** (totale costi con barretta e percentuali per categoria che sommano a 100, €/ha sui terreni attribuiti allineato a tabella ed export, ore, voci incomplete), i **grafici** (ciambella per categoria, barre impilate per terreno, andamento mensile impilato per categoria) e poi la tabella. Su telefono la tabella diventa **schede** per terreno × coltura.  
4. Le colonne di costo sono **Manodopera** (blu), **Macchine** (arancione), **Prodotti** (verde) e **Carburante** (giallo ambra). Uscite magazzino e prodotti trattamento riconosciuti come carburante finiscono in Carburante; il resto in Prodotti. Manodopera e macchine compaiono prima; prodotti e carburante possono arrivare un attimo dopo («Sto caricando i prodotti…»). Cambiando il **periodo** restano applicati terreno e coltura già scelti (tabella, grafici, riquadri ed export).  
5. **Ore e costi manodopera:** contano solo le ore validate (con data dell'ora nel periodo), anche su lavori non ancora completati. Se un'ora non è validata o cade fuori dal periodo selezionato, non compare nei costi. Le ore **senza tariffa** configurata sono escluse dal costo e dichiarate in nota («N h senza tariffa escluse»).  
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

Compare solo se il modulo **Vigneto** è attivo. Dall’hub toccate **Vigneto** (riservata a Manager e Amministratore). Senza Vigneto la card non viene proposta.

1. Scegliete il **tipo periodo** (annata, campagna set–ago, anno solare o intervallo), l’**anno di riferimento** (fine annata/campagna: 2026 = 2025/26) e, se serve, un **vigneto** (Tutti o singolo).  
2. In alto i **riquadri**: produzione (q), resa (q.li/ha), ricavi certi, quota stimata (stima), costi e margine, ciascuno con la variazione rispetto al periodo precedente (in Intervallo il confronto non c’è). Produzione e resa arrivano dalle **vendemmie** del periodo. I **ricavi certi** arrivano solo dal registro **Vendite ed entrate** (vendite di prodotto collegate al vigneto, imponibile, IVA esclusa). Senza vendite compare «—» e un **avviso** in pagina e nel cassetto. La **quota stimata** da acconti e saldi resta separata e **non** entra nei ricavi certi né nel margine.  
3. Il **margine** è ricavi certi meno costi (allineati al Report Economici). Se mancano i ricavi, i costi sono parziali o condivisi tra più vigneti sullo stesso terreno, il margine resta «—».  
4. I **grafici** mostrano produzione per periodo, ricavi certi per periodo (impilati per vigneto; senza vendite nessuna barra) e costi per categoria (scelto vs precedente). La categoria **Macchine** compare solo con **Parco Macchine**.  
5. Tabella su desktop e **schede** sul telefono; toccando un vigneto si apre il **cassetto** con la serie per periodo, i costi per categoria e l’elenco vendemmie (con «Costo vendemmia»).  
6. **Esporta Excel** esporta ciò che vedete: fogli KPI, Per vigneto, Confronto periodi, Vendemmie e Note (quota in colonne «stima»).

---

## Mini-guida report Conto terzi

Compare se i moduli **Report** e **Conto terzi** sono attivi. Dall’hub toccate **Conto terzi**.

1. Scegliete il **periodo** (annata agraria, campagna set–ago, anno solare o intervallo) e gli altri **filtri** (cliente, tipo lavoro, stato preventivo) come da etichette in pagina.  
2. In alto vedete i **riquadri**: ricavi, costi, margine, **Superficie servita** (terreni contati una volta), **Ettari lavorati** (somma dei passaggi) e **€/ha**. Il **€/ha** è calcolato sugli **ettari lavorati** (non sulla superficie servita). Se gli ettari lavorati sono zero, il €/ha resta vuoto. Gli ettari in pagina hanno sempre due decimali (es. 7,00).  
3. La tabella **Per cliente** e, sul telefono, le **schede** ripetono entrambe le misure di ettari. Aprendo un cliente, il **cassetto** elenca i lavori: la colonna **Preventivo** mostra intero il numero `PREV-…` (non si spezza sul trattino); «quota di» può andare a capo, mentre «(n lavori)» resta sempre su una sola riga. Le colonne **Tipo** e **Terreno** vanno a capo (es. «Vendemmia Meccanica» su due righe); il badge **Senza prev.** resta su una riga.  
4. I **grafici** usano la palette condivisa dei report: nel mensile **Ricavi** e **Costi** hanno due colori fissi e contrastanti; i clienti del grafico a barre usano gli altri colori senza ripetizioni nello stesso grafico («Altri» resta grigio).  
5. **Esporta Excel** esporta ciò che vedete (KPI, Per cliente, Lavori, Note). Nei fogli indicatori / Per cliente / Lavori gli ettari sono in formato `0.00`. Nel foglio **Note** leggete: «Superficie servita = terreni contati una volta; Ettari lavorati = somma dei passaggi; €/ha sugli ettari lavorati».  
6. I **ricavi** di un lavoro usano il preventivo collegato anche se le date del preventivo cadono fuori dal periodo (es. accettato in un’annata e lavoro nella successiva). I indicatori «in attesa / accettati / rifiutati» contano invece i preventivi con almeno una delle cinque date nel periodo (un preventivo può comparire in più periodi).

I clienti, i preventivi e le tariffe restano nel modulo **Conto terzi**; questa pagina è solo il riepilogo del periodo scelto.

---

## Mini-guida report Sintesi

Dall’hub toccate **Sintesi** (sempre presente se Report è attivo; riservata a Manager e Amministratore).

1. Scegliete il **tipo periodo** (annata, campagna set–ago, anno solare o intervallo) e l’**anno di riferimento** (fine annata/campagna: 2026 = 2025/26). Nei confronti (non in Intervallo) si usano periodi omogenei (scelto + tre precedenti).  
2. In alto i **riquadri**: ricavi certi, quota stimata (stima), costi e margine, ciascuno con la variazione rispetto al periodo precedente. I **ricavi certi** arrivano solo dal registro **Vendite ed entrate** (vendite di prodotto collegate a un campo, imponibile, IVA esclusa). Senza vendite compare «—», non zero. La **quota stimata** da acconti e saldi resta in un riquadro e in una colonna separati, con la parola «stima», e **non** entra nei ricavi certi né nel margine.  
3. Il **margine** è ricavi certi meno costi. Se mancano i ricavi certi o i costi sono parziali (asterisco), il margine resta «—». Il margine totale usa i costi delle sole aree che hanno ricavi certi.  
4. Le **aree** dipendono dai moduli attivi: Frutteto, Vigneto, Terreni (Seminativo e/o Orticole), più la riga **Altri costi** (costi non attribuiti a un’area attiva), così la somma costi coincide con il Totale azienda di Economici. Conto terzi non entra in Sintesi (ha il proprio report). La categoria **Macchine** nei costi compare solo se è attivo **Parco Macchine**.  
5. I **grafici** mostrano i ricavi certi per periodo (impilati per area) e i costi per categoria (scelto vs precedente). Tabella su desktop e **schede** sul telefono; toccando un’area si apre il **cassetto** con la serie per periodo e il link al report dedicato (con il periodo nel link).  
6. **Esporta Excel** esporta ciò che vedete: fogli KPI, Per area, Confronto periodi e Note (quota stimata in colonne separate, titolate «stima»).

---

## Aree disponibili

- **Frutteto** (se il modulo è attivo): produzione, resa, costi e ricavi certi dal registro Vendite ed entrate, con quota stimata da acconti/saldi in colonna separata.  
- **Magazzino** e **Manodopera** (se attivi): report di area con lo stesso periodo a 4 modalità; in Magazzino valore e giacenza sono la giacenza attuale in anagrafica (non storica al periodo).  
- **Macchine**: compare solo con **Parco Macchine** attivo; stesso periodo condiviso a 4 modalità.  
- **Sintesi**: descritta nella [mini-guida Report Sintesi](#mini-guida-report-sintesi).  
- **Conto terzi**: descritto nella [mini-guida Report Conto terzi](#mini-guida-report-conto-terzi).

---

## Se qualcosa non compare

1. Modulo **Report** attivo?  
2. Per Vigneto: anche il modulo **Vigneto** attivo?  
3. Per Macchine: anche **Parco Macchine** attivo?  
4. Ruolo Manager/Amministratore per Sintesi, Economici e gli altri report strategici?  
5. Ruolo e tenant corretti?

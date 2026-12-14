# Guida modulo Magazzino

Questa guida è per chi ha **attivato il modulo Magazzino** sull'azienda. Senza quel modulo non troverete **Magazzino** nel pulsante moduli (graffetta in alto a sinistra) né queste pagine.

Verificate **Abbonamento** o chiedete all'amministratore se il modulo non compare. Di solito le funzioni magazzino sono pensate per **Manager** e **Amministratore**; altri ruoli possono avere accessi più limitati.

---

## Percorso consigliato

1. **Pulsante moduli** (graffetta in alto a sinistra) → **Magazzino** → **home magazzino** (numeri, azioni rapide). **[Impara qui](#da-dove-si-entra)**
2. **Anagrafica prodotti** per censire prodotti, categorie, unità di misura e soglie. **[Impara qui](#mini-guida-anagrafica-prodotti)**
3. **Movimenti** per entrate e uscite che aggiornano le **giacenze**. **[Impara qui](#mini-guida-movimenti)**
4. **Consumi per categoria** per capire dove sono stati usati i prodotti (lettura e filtri). **[Impara qui](#tracciabilita-consumi)**
5. Se usate **Vigneto** o **Frutteto**, gli scarichi da trattamenti o concimazioni possono aggiornare il magazzino quando la configurazione lo prevede. **[Impara qui](#collegamento-con-vigneto-e-frutteto)**
6. Con **Tony Avanzato**, dalla chat potete **fotografare** una bolla o una fattura: Tony legge le cifre e, dopo la vostra conferma, i dati scendono in **Movimenti** e in **Archivio documenti**. **[Impara qui](#mini-guida-foto-bolla-o-fattura)**

---

## Indice delle sezioni

| Argomento | Vai alla sezione |
|-----------|------------------|
| Entrata e home magazzino | [Impara qui](#da-dove-si-entra) |
| Anagrafica prodotti (nuovo, filtri, categorie) | [Impara qui](#mini-guida-anagrafica-prodotti) |
| Movimenti (entrate, uscite, salvataggio) | [Impara qui](#mini-guida-movimenti) |
| Carburante (hub, carico cisterna, pieno mezzo, pieno con Tony) | [Impara qui](#mini-guida-carburante) |
| Consumi per categoria | [Impara qui](#tracciabilita-consumi) |
| Sotto scorta e avvisi | [Impara qui](#sotto-scorta) |
| Collegamento Vigneto / Frutteto | [Impara qui](#collegamento-con-vigneto-e-frutteto) |
| Foto bolla o fattura (Tony) | [Impara qui](#mini-guida-foto-bolla-o-fattura) |
| Se qualcosa non compare | [Impara qui](#se-qualcosa-non-compara) |

---

## Da dove si entra

1. Dalla **dashboard principale** aprite il pulsante moduli (graffetta in alto a sinistra) e toccate **Magazzino** (📦). Se avete configurato **I miei accessi**, può esserci anche una scorciatoia lì.
2. **Senza Manodopera**, scorrendo **in fondo** alla dashboard potete trovare un **riquadro** **Magazzino** (eventualmente con avviso ⚠ se ci sono prodotti **sotto scorta**): è un’extra opzionale. Con **Manodopera** attivo i moduli verticali sono **solo** nel **pulsante moduli** o nelle scorciatoie. In **Richiede attenzione** possono comparire alert su prodotti sotto scorta che aprono direttamente il magazzino.
3. Arrivate alla **home del magazzino**: riepilogo con numeri (prodotti attivi, valore giacenza, eventuali **sotto scorta**), **azioni rapide** verso **Anagrafica prodotti**, **Movimenti**, **Consumi per categoria** e **Archivio documenti** (originali delle bolle/fatture acquisite con Tony).
4. Da lì usate i pulsanti o le schede per aprire la sezione che vi serve. Il pulsante **← Dashboard Principale** riporta alla home generale. Dalle pagine interne (prodotti, movimenti, …) **← Dashboard** riporta all’hub Magazzino.

---

## Cosa trovi nella home magazzino

- **Riepilogo**: conteggi utili a colpo d'occhio (prodotti, valore stimato, voci sotto soglia).
- **Azioni rapide**: scorciatoie verso anagrafica, movimenti, tracciabilità e **Archivio documenti**.
- **Avvisi**: se compaiono messaggi su prodotti sotto scorta, aprite **Anagrafica prodotti** o **Movimenti** per verificare giacenze e ultimi carichi/scarichi.

---

## Mini-guida: Anagrafica prodotti

Pagina **Anagrafica prodotti** (da home magazzino o menu).

### Filtri e lista

Di solito potete filtrare per **stato** (attivo / non attivo), **categoria** (es. fitofarmaci, fertilizzanti, sementi, altro, secondo come avete configurato l'azienda) e **ricerca testuale**. **Pulisci filtri** azzera le scelte.

La tabella mostra nome, categoria, unità di misura, giacenza, soglia di scorta, prezzo dove previsto, stato. Accanto al nome dei **fitofarmaci** può comparire un pallino colorato sullo **stato amministrativo** del prodotto, preso dagli open data del Ministero della Salute (passateci sopra per leggere lo stato):

- **verde** — prodotto ancora in commercio (autorizzato, ri-registrato o rinnovato);  
- **rosso** — **revocato**, **scaduto** o **sospeso**;  
- **nessun pallino** — lo stato non è stato verificato (per esempio il prodotto non è mai stato cercato dal registro dei trattamenti).

### Nuovo prodotto

1. **Nuovo prodotto** (o equivalente).
2. Compilate i campi richiesti in schermata: di regola **nome**, **categoria**, **unità di misura**, **scorta minima** (soglia per gli avvisi), **prezzo** se lo usate in contabilità interna.
3. Per i **fitofarmaci** possono comparire campi aggiuntivi (es. dosaggi, **giorni di carenza**): seguite le etichette e la normativa.
4. **Salva** per registrare. **Annulla** chiude senza salvare.

### Scheda pubblica dei fitofarmaci

L’app **non legge più da sola** la scheda dopo il **Salva**: la lettura avviene solo quando voi cercate il prodotto con **Leggi scheda** nella pagina **Trattamenti** di vigneto, frutteto, seminativo e orticole. I dati arrivano dagli **open data del Ministero della Salute** (licenza IODL 2.0) e nel modulo del prodotto, in sola lettura, trovate **Numero di registrazione**, **Principio attivo**, **Titolare**, **Stato**, **Fonte** e **Data di lettura**, con l’avviso «Verifica sempre l’etichetta autorizzata: è quella che fa fede». Non si scrivono a mano. Avversità, dose e carenza non arrivano dal Ministero: le conferma l’azienda nella pagina **Trattamenti** e la conferma resta sul prodotto per la volta dopo. Il prodotto si può cercare anche per **numero di registrazione**, anche se revocato (vedi la guida del modulo coltura).

### Modifica ed eliminazione

**Modifica** sulla riga apre lo stesso modulo con i dati già presenti; **Salva** conferma. **Elimina** (se presente) chiede conferma: usatelo solo se siete sicuri, perché può essere legato a movimenti o registri di campo.

---

## Mini-guida: Movimenti

Pagina **Movimenti** (entrate e uscite).

### Lista e filtri

Potete filtrare per **tipo** (entrata / uscita), **prodotto** e a volte per **periodo** o testo di ricerca, secondo quanto offre la pagina. La lista mostra data, prodotto, tipo movimento, quantità, riferimenti utili (lavoro, attività, note).

### Nuovo movimento

1. **Nuovo movimento** (o **Registra movimento**).
2. Scegliete **prodotto** e **tipo**: **Entrata** (carico, acquisto, rettifica in positivo) o **Uscita** (scarico, uso, rettifica in negativo).
3. **Data** e **quantità** sono di solito obbligatorie; rispettate l'**unità di misura** del prodotto (kg, l, confezioni, ecc.).
4. Se la pagina lo permette, collegate il movimento a un **lavoro** o a un'**attività** quando lo scarico nasce da un intervento già registrato: aiuta la tracciabilità.
5. **Salva**. Dopo il salvataggio la **giacenza** del prodotto si aggiorna in base alla logica dell'app.

### Modifiche

Se è consentita la **modifica** o l'**eliminazione** di un movimento già registrato, usate le azioni sulla riga e confermate: le giacenze possono ricalcolarsi. Se non vedete il pulsante, il dato potrebbe essere bloccato da regole di sistema o permessi.

---

## Mini-guida: Carburante

Il **Carburante** è una **categoria speciale** nel Magazzino: gasolio, benzina e AdBlue per i mezzi. Ha un **hub dedicato** (ingresso dalla home magazzino) con scorta separata per ogni prodotto, carico cisterna e pieno mezzo.

### Ingresso

1. Dalla **home magazzino** tocca la card **Carburante** (⛽).
2. Si apre l'**hub Carburante** con panoramica: scorta per prodotto (gasolio, benzina, AdBlue — **non un totale unico**), movimenti recenti, avvisi se qualcosa è sotto scorta.
3. Da lì: azioni rapide verso **Scorta** (anagrafica prodotti filtrata), **Carico** (entrata cisterna), **Pieno** (uscita sul mezzo), **Prodotti** (anagrafica famiglia carburante), **Elenco consumi**.

### Carico cisterna (entrata)

Quando **arrivo** il rifornimento nella **cisterna** (camion esterno o consegna):

1. Dall'hub Carburante → **Carico**.
2. Si apre **Movimenti** con filtro già impostato su categoria **carburante**, tipo **entrata**.
3. **Nuovo movimento** (o equivalente): scegli il **prodotto** (gasolio, benzina, AdBlue già in anagrafica), data, **quantità** in litri, eventuale prezzo e numero documento.
4. **Salva**: la giacenza del prodotto **aumenta**.

Il carico cisterna è un movimento di **magazzino** normale, solo con la categoria e l'origine corrette. Non serve un form speciale.

### Pieno mezzo (uscita)

Quando **rifornisci** un trattore o un mezzo dalla cisterna:

1. Dall'hub Carburante → **Pieno**.
2. Si apre **Movimenti** con filtro categoria **carburante**, tipo **uscita**, e in testata compare «Pieno mezzo».
3. **Nuovo movimento**: scegli il **prodotto** (gasolio o benzina), il **mezzo** (dal menu mezzi), data e **quantità** in litri.
4. **Salva**: la giacenza del prodotto **diminuisce**, il movimento resta collegato al mezzo.

Se non hai il **modulo Parco Macchine** attivo, la card **Pieno** può essere disabilitata con un messaggio: puoi comunque registrare il **carico cisterna** (entrata generica), ma il pieno sul mezzo serve il modulo Parco per l'anagrafica mezzi.

### Pieno con Tony (voce o chat)

Su **Movimenti** (anche partendo dall'hub Carburante → **Pieno**, con in testata «Pieno mezzo»), se hai **Magazzino** e **Parco Macchine**, puoi dire a Tony qualcosa come «ho fatto il pieno al pickup, 40 litri di benzina» oppure «pieno al T5, 50 litri di gasolio».

Tony riconosce il gesto (uscita, pieno sul mezzo), prende litri, prodotto (gasolio, benzina, AdBlue) e il nome del mezzo se li dici, e mette la data a **oggi** se non la indichi. Se manca il mezzo ti chiede «A quale mezzo hai fatto il pieno?»; se manca la quantità «Quanti litri sono?». Il prodotto, se non lo dici, lo scegli tu dal menu del form.

Aprendo il form Tony dice «Apro il pieno e compilo i dati.»; se sei su un'altra pagina, «Ti porto al pieno.» e ti porta a Movimenti. I riempitivi (tipo «quasi», «circa», typo come «qusi») non entrano nel nome del mezzo. Se due mezzi hanno lo stesso nome (es. due pickup), Tony chiede solo tra quelli, per esempio «Pieno benzina ~40 litri. Quale dei due pickup: A o B?».

Il movimento **non si registra da solo**: controlla il form e conferma (sì / salva) o correggi prima di salvare. Così la giacenza diminuisce e il movimento resta collegato al mezzo.

Questo è il pieno da **Movimenti**, per chi usa l'hub Carburante (in pratica manager o amministratore). Non è la **scheda Pieno in campo** del workspace mobile operaio/caposquadra, descritta sotto.

### Scorta separata per prodotto

Ogni prodotto carburante (gasolio, benzina, AdBlue) ha **giacenza** e **scorta minima** proprie. L'hub mostra le **tre card** separate (o quanti prodotti carburante hai in anagrafica), **non** una somma unica in litri: sono prodotti diversi.

- **Sotto scorta**: se la giacenza di un prodotto scende sotto la soglia impostata, compare l'avviso nell'hub e nella home magazzino.

### Anagrafica prodotti carburante

Come per gli altri prodotti, i carburanti vanno **prima** censiti in **Anagrafica prodotti** con categoria **Carburante**, unità di misura **L** (litri), scorta minima e prezzo se serve.

- Da **Prodotti** (home magazzino o hub carburante) puoi filtrare per categoria **Carburante** e vedere/modificare solo quelli.

### Pieno in campo (versione mobile)

Se hai **Manodopera** attivo e un **lavoro** assegnato con un **mezzo** (trattore), nella **versione mobile campo** (operaio/caposquadra) può comparire una **scheda Pieno** sotto il dettaglio lavoro.

Serve per registrare «**ho fatto il pieno adesso in campo**» direttamente dal telefono, senza passare dalla pagina Movimenti desktop. La scheda compare **solo** se:

- Il lavoro ha un **mezzo** (non solo attrezzo).
- L'azienda ha il **Magazzino** attivo (anche in prova).
- Ci sono prodotti **carburante** in anagrafica.

Dettaglio del gesto in campo: guida **Manodopera** (sezione operaio/caposquadra workspace mobile).

---

## Consumi per categoria

Pagina di **consultazione** (non sostituisce i movimenti manuali): mostra come i prodotti sono stati **consumati** nel tempo, spesso collegati a **terreno**, **categoria** e contesto di utilizzo (lavori, trattamenti, ecc.).

1. Aprire **Consumi per categoria** dalla home magazzino.
2. Impostare i **filtri** (categoria, terreno, vista **raggruppata** o **dettaglio**): usate i pulsanti di aggiornamento previsti in pagina prima di leggere i totali. **Mostra archiviati**, spento all’inizio, rimette nel filtro i terreni archiviati. In elenco il nome ha **(archiviato)**.
3. Le tabelle e i totali dipendono dai **movimenti** e dagli scarichi collegati ai moduli di campo: se mancano registrazioni, i numeri saranno incompleti.

---

## Sotto scorta

Un prodotto è spesso considerato **sotto scorta** quando la **giacenza** scende sotto la **scorta minima** impostata in anagrafica.

- Controllate prima se ci sono **movimenti** dimenticati o quantità errate.
- Correggendo i movimenti o registrando un'**entrata**, la giacenza torna coerente e l'avviso può sparire.

---

## Collegamento con Vigneto e Frutteto

Quando completate un **trattamento** o una **concimazione** e avete **spuntato** la casella **Registra scarico in magazzino**, l'app crea il **movimento di uscita** collegato (non basta avere Magazzino attivo). Vale anche se Magazzino è in **prova**. Se eliminate quello scarico da **Movimenti**, il trattamento viene aggiornato (storno) e la casella si toglie.

- I prodotti devono esistere in **anagrafica** con la stessa unità di misura che usate in campo.
- Se lo scarico non compare, verificate permessi, magazzino attivo e che il prodotto sia selezionabile dal registro.
- Per i **trattamenti fitosanitari** lo scarico da registro funziona solo con il modulo **Trattamenti** attivo (pagato o in prova): senza, la casella **Registra scarico in magazzino** non compare. Le **concimazioni** non dipendono dal modulo Trattamenti.

---

## Mini-guida: foto bolla o fattura

Serve **Tony Avanzato** (oltre al Magazzino) e un ruolo **manager** o **amministratore**. L’ingresso è la **fotocamera in chat Tony**, non un menu nascosto.

1. Aprite Tony → icona **fotocamera** → **scattate** (o caricate il PDF) della bolla o della fattura.
2. **Acquisizione terminata**: Tony legge le **cifre** (quantità, prezzi, numero documento) e apre il **riepilogo da controllare**.
3. **Registra dati**: nascono o si aggiornano i **movimenti** di entrata. Sulla **bolla** il prezzo può restare **in attesa** fino alla **fattura** (senza raddoppiare la merce). L’originale finisce in **Archivio documenti**.
4. In **Movimenti** potete filtrare le entrate **senza prezzo**; in dashboard/hub Magazzino Tony può ricordarvi i **prezzi in attesa**.

Foto nitida, un foglio, luce uniforme. Controllate sempre il riepilogo prima di registrare: Tony è più attento sui numeri di una lettura affrettata, ma una foto storta può ancora sbagliare.

Dettaglio del gesto in chat: guida **Tony** (sezione foto bolla o fattura).

---

## Se qualcosa non compare

- **Modulo non attivo** sull'abbonamento → niente voce **Magazzino** nel **pulsante moduli** (né riquadro in fondo pagina).
- **Giacenze strane** → controllate **movimenti** e unità di misura; spesso manca un carico iniziale.
- **Tracciabilità vuota o incompleta** → servono movimenti o scarichi registrati; la pagina è di lettura.
- **Non vedo il pulsante Nuovo** → ruolo o permesso insufficiente; chiedete al manager.
- **Non vedo la fotocamera in chat Tony** → servono Tony Avanzato, Magazzino e ruolo manager/admin; la guida **Tony** spiega il gesto.

---

## Dove approfondire

- Guida **Core** (Terreni, Diario, Lavori).
- Guide **Vigneto** e **Frutteto** per i registri che generano consumi.
- Guida **Tony** per fotografare bolla o fattura dalla chat.
- Guida **Conto terzi** se collegate prezzi e offerte esterne.

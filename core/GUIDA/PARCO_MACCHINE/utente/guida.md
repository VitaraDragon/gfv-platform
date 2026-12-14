# Guida Parco Macchine

Questa guida è per chi ha **attivato il modulo Parco Macchine** sull’azienda. Senza quel modulo non troverete **Parco Macchine** nel pulsante moduli (graffetta in alto a sinistra) né queste pagine: è normale.

Se non sapete se è attivo, controllate **Abbonamento** o chiedete all’amministratore.

---

## Percorso consigliato

1. **Pulsante moduli** (graffetta in alto a sinistra) → **Parco Macchine** → **hub** con numeri e azioni rapide. **[Impara qui: entrata](#da-dove-si-entra)**
2. Per **censire in fretta** un trattore, un attrezzo o un mezzo di flotta usate le rispettive **elenchi** dal hub (pulsante **Nuovo** / **Nuova**). **[Trattori](#mini-guida-trattori-elenco-e-creazione-rapida)** · **[Attrezzi](#mini-guida-attrezzi-elenco-e-creazione-rapida)** · **[Flotta](#mini-guida-flotta-aziendale)**
3. Per **modificare**, **cancellare**, cambiare **stato** o compilare **tutti i dettagli** (marca, targa, contatore, manutenzioni, costo orario…): usate **Anagrafica macchine**. **[Impara qui](#mini-guida-gestione-macchine-anagrafica-completa)**
4. **Scadenze** (date, tagliandi km per flotta, ore limite per trattori/attrezzi) e **Guasti** (segnalazioni e chiusure) quando servono. **[Scadenze](#mini-guida-scadenze)** · **[Guasti](#mini-guida-officina-e-guasti)**

---

## Indice delle sezioni

| Argomento | Vai alla sezione |
|-----------|-------------------|
| Cosa significa la colonna **Stato** | [Impara qui](#la-colonna-stato-cosa-indica) |
| Trattori: elenco e creazione rapida | [Impara qui](#mini-guida-trattori-elenco-e-creazione-rapida) |
| Attrezzi: CV minimi e categoria | [Impara qui](#mini-guida-attrezzi-elenco-e-creazione-rapida) |
| Automezzi aziendali | [Impara qui](#mini-guida-flotta-aziendale) |
| Anagrafica macchine (modifica, elimina, stato, form completo) | [Impara qui](#mini-guida-gestione-macchine-anagrafica-completa) |
| Scadenze (manutenzioni, tagliandi km, revisione, assicurazione) | [Impara qui](#mini-guida-scadenze) |
| Officina e guasti | [Impara qui](#mini-guida-officina-e-guasti) |
| Diario attività e mezzi | [Impara qui](#diario-attivita-e-mezzi) |
| Se qualcosa non compare | [Impara qui](#se-qualcosa-non-compara) |

---

## Da dove si entra

1. Dalla **dashboard** aprite il pulsante moduli (graffetta in alto a sinistra) e toccate **Parco Macchine** (🚜). Se avete configurato **I miei accessi**, può esserci anche una scorciatoia lì.
2. **Senza Manodopera**, scorrendo **in fondo** alla dashboard potete trovare un **riquadro** **Parco Macchine**: è un’extra opzionale. Con **Manodopera** attivo i moduli verticali sono **solo** nel **pulsante moduli** o nelle scorciatoie. In **Richiede attenzione** possono comparire alert su **scadenze** o **guasti** che aprono il modulo.
3. Arrivate alla **pagina hub** «Gestione Parco Macchine»: **Panoramica** con conteggi (trattori, attrezzature, flotta, manutenzioni, scadenze, officina/guasti) e **Azioni rapide** verso le singole pagine. Il pulsante **← Dashboard Principale** riporta alla home generale. Dalle liste del modulo (trattori, attrezzature, …) **← Dashboard** riporta all’hub.

Da smartphone i passi sono gli stessi; i pulsanti possono andare a capo.

---

## Cosa trovi nell'hub

- **Panoramica:** numeri riassuntivi per capire quanti mezzi avete registrato e se ci sono **scadenze** o **guasti** da tenere d’occhio. Per la **flotta aziendale** compare anche il totale **km** (non ore).
- **Azioni rapide:** collegamenti a **Elenco Trattori**, **Elenco Attrezzature**, **Automezzi aziendali**, **Anagrafica macchine**, **Scadenze**, **Officina & Guasti**.

---

## La colonna Stato: cosa indica

La colonna **Stato** vi dice **in che situazione operativa** è il mezzo **nell’anagrafica**. Non è un “giudizio” sulla qualità del lavoro in campo: è un aiuto per sapere se il mezzo è libero, occupato, fermo in officina, ecc.

Valori che trovate spesso (etichette e colori possono variare leggermente, ma il significato è questo):

| Stato (testo in schermata) | Significato pratico |
|---------------------------|---------------------|
| **Disponibile** | Il mezzo è considerato **utilizzabile** e non segnalato come guasto o in riparazione programmata. |
| **In uso** | Il mezzo risulta **già assegnato o in utilizzo** (non “libero” per un altro intervento simultaneo). |

**Scelta in Diario e Gestione lavori (#337 B6):** un trattore o attrezzo **in uso** resta **selezionabile** nella tendina (etichetta tipo «Nome — in uso»), con un **avviso sotto** la tendina. Al **salvataggio** compare una **conferma** («…è già in uso in un’altra attività. Salvo lo stesso?»): OK salva, Annulla resta sul form. Non è disabilitato (`core/js/mezzo-in-uso-avviso.js`).
| **In manutenzione** | **Fermo** per manutenzione pianificata o revisione; va gestito prima di riutilizzarlo. |
| **Guasto** | **Non utilizzabile** finché non rimesso in sesto (può essere collegato a una segnalazione in officina). |
| **Dismesso** | Mezzo **tolto dall’uso** in azienda (storico/conservazione dati); compare soprattutto in **Anagrafica macchine** con i filtri giusti. |

**Dove si cambia lo stato:** non dalle sole tabelle “leggere” degli elenchi trattori/attrezzi/flotta (lì di solito vedete solo l’elenco). Per **impostare o modificare lo stato** aprite **Anagrafica macchine**, **Modifica** sulla riga del mezzo e scegliete lo **Stato** nel modulo, poi **Salva**.

---

## Mini-guida: trattori (elenco e creazione rapida)

Pagina **Elenco Trattori** (dal hub → Azioni rapide).

**Cosa vedete:** tabella con **Nome**, **Marca / Modello** (se compilati altrove), **Ore**, **Stato**. In alto un campo **Cerca** per filtrare per nome o testo.

**Aggiungere un trattore nuovo**

1. Cliccate **Nuovo Trattore**.
2. Nel modulo compilate **Nome** (almeno **3 caratteri**) e **Cavalli (CV)** — potenza del trattore, **obbligatoria**.
3. Cliccate **Salva**. Compare un messaggio di conferma e la tabella si aggiorna.
4. **Annulla** chiude senza salvare.

**Modificare, cancellare o cambiare stato**

Da questa pagina **non** c’è il pulsante Modifica su ogni riga: serve la pagina **Anagrafica macchine** (vedi sezione dedicata). Lì potete anche aggiungere marca, modello, ore, manutenzioni, ecc.

---

## Mini-guida: attrezzi (elenco e creazione rapida)

Pagina **Elenco Attrezzature**.

**Cosa vedete:** **Nome**, **Categoria**, **CV min.** (cavalli minimi richiesti), **Stato**.

### Perché i CV minimi sono importanti

Il campo **Cavalli minimi richiesti (CV)** indica **quanta potenza deve avere almeno il trattore** che traina o aziona quell’attrezzo in sicurezza e conformità al tipo di lavoro. L’app usa questo valore per **compatibilità** tra trattore e attrezzo (es. non abbinate un attrezzo pesante a un trattore troppo debole). Se il CV del trattore in anagrafica è **inferiore** ai CV minimi dell’attrezzo, in altre schermate (es. Diario o lavori) **potreste non poter selezionare** quella combinazione finché non correggete i dati.

**Aggiungere un attrezzo**

1. **Nuova Attrezzatura**.
2. **Nome** (almeno 3 caratteri).
3. **Categoria:** aprite l’**elenco cliccabile** e scegliete una categoria (sono le categorie macchina **della vostra azienda** registrate in anagrafica). Se manca una voce, in **Anagrafica macchine** potete crearne una nuova dal flusso attrezzo (pulsante **Nuova** accanto alla categoria).
4. **Cavalli minimi richiesti (CV):** numero **obbligatorio** e realistico per il vostro uso.
5. **Capacità botte (quintali):** solo se l’attrezzo ha un serbatoio (nebulizzatore, atomizzatore, barra, botte). 1 quintale = 100 litri. Lasciatelo vuoto su un aratro. Se lo scrivete deve essere maggiore di zero.
6. **Salva**. **Annulla** chiude senza salvare.

**Modifica, eliminazione, stato, altri campi:** da **Anagrafica macchine**, dove sugli attrezzi trovate anche **Capacità botte (quintali)** e nella scheda dell’attrezzo la voce **Botte (q)**.

La capacità della botte serve ai lavori di **trattamento**: con la **miscela prevista** del lavoro l’app calcola quante botti piene servono, la dose a botte piena e l’ultima botte parziale, e la squadra le vede in campo.

---

## Mini-guida: flotta aziendale

Pagina **Automezzi aziendali** per **automezzi, veicoli, furgoni** (non trattori agricoli nel senso dell’elenco trattori).

**Cosa vedete:** tabella con **Nome**, **Tipo**, **Targa**, **Km** (contatore chilometrico), **Stato**. I mezzi di flotta si gestiscono a **chilometri**, non a ore: tagliandi e contatore sono in km come in officina stradale.

**Aggiungere un mezzo**

1. **Nuovo Mezzo (Flotta)** (o titolo equivalente).
2. **Nome** (almeno 3 caratteri).
3. **Tipo:** scegliete dall’elenco tra **Automezzo**, **Veicolo**, **Furgone**.
4. **Salva**.

Dettagli aggiuntivi (targa, km attuali, prossimo tagliando, revisione, assicurazione, stato, …): **Anagrafica macchine**.

---

## Mini-guida: Anagrafica macchine (anagrafica completa)

Pagina **Anagrafica macchine** (dal hub **Anagrafica macchine** o dal menu amministrativo, secondo i permessi). Qui gestite **tutto il parco** in un colpo solo: **filtri**, **nuovo**, **modifica**, **elimina**, **stato**, **manutenzioni**, **note**, **costo orario**, ecc.

### Filtri in alto

- **Filtra per Stato:** Tutti, Disponibile, In uso, In manutenzione, Guasto, Dismesso — per concentrarvi sui mezzi che vi interessano.
- **Filtra per Tipo:** Tutti, Trattori, Attrezzi, **Flotta** (per attrezzi può comparire anche il filtro per **categoria**).
- **Mostra solo Attive:** **Tutte** oppure **Solo attive** (utile per nascondere i dismessi se non volete vederli sempre).
- **Pulisci filtri** riporta i filtri a una vista larga.

### Elenco macchine

Ogni riga è un mezzo. Troverete pulsanti del tipo **Modifica** e **Elimina** (icone/testo secondo la versione).

### Aggiungere una macchina nuova (form completo)

1. Cliccate **Nuova Macchina** (o equivalente).
2. **Tipo macchina:** scegliete **Trattore**, **Attrezzo** oppure **Mezzo aziendale** (flotta: furgone, automezzo, veicolo).
   - Con il modulo **Trattamenti** attivo il form ha anche **Data controllo funzionale** (facoltativa, controllo funzionale dell'irroratrice): compare nel dettaglio e negli export del registro trattamenti. Senza il modulo il campo non compare.
3. **Nome macchina** (obbligatorio): nome che riconoscete in azienda.
4. **Stato** (obbligatorio): uno tra Disponibile, In uso, In manutenzione, Guasto, Dismesso — scegliete dalla situazione reale.
5. Se avete scelto **Trattore:** compare **Potenza (CV)** — obbligatoria; contatore in **ore** (iniziali, attuali, prossima manutenzione per ore e/o data); opzionali **Prossima revisione** e **Scadenza assicurazione**.
6. Se avete scelto **Attrezzo:** compaiono **Categoria principale** (elenco cliccabile; potete aggiungere una categoria con **Nuova** se il sistema lo consente), eventuale **Sottocategoria**, e **Cavalli minimi richiesti (CV)** — obbligatori; contatore e manutenzione in **ore**.
7. Se avete scelto **Mezzo aziendale (flotta):** scegliete il sottotipo (**Furgone**, **Automezzo**, **Veicolo**); contatore in **km** (iniziali e attuali), **Prossimo tagliando (km)**, più **Prossima revisione**, **Scadenza assicurazione** e **Prossima manutenzione** (data) se vi servono. Non compaiono ore né costo orario — la flotta non usa il contatore ore.
8. Opzionali comuni (trattore/attrezzo): **Marca**, **Modello**, **Targa / numero identificativo**, **Numero telaio**, **Data acquisto**, **Costo orario** (€/h, solo mezzi agricoli), **Note**.
9. Cliccate **Salva** per registrare. **Annulla** chiude senza applicare le modifiche se non avete ancora salvato.

### Modificare una macchina esistente

1. Trovate il mezzo nell’elenco (usate i filtri se serve).
2. Cliccate **Modifica** sulla riga.
3. Si riapre lo stesso modulo con i dati già presenti: cambiate ciò che serve (stato, ore o km, prossima manutenzione/tagliando, revisione, assicurazione, ecc.).
4. **Salva**.

### Eliminare una macchina

1. **Modifica** (o dalla riga, secondo layout) e poi il pulsante **Elimina**, oppure **Elimina** direttamente sulla riga se presente.
2. Confermate se l’app lo chiede. L’operazione è spesso **definitiva** per quell’anagrafica: usatela solo se siete sicuri.

### Storico guasti (sulla scheda)

Per una macchina già salvata, in modifica può comparire uno **storico guasti** in basso: riepilogo delle segnalazioni legate a quel mezzo, ciascuna con il suo stato (**In attesa**, **Continuazione approvata**, **Sospeso**, **Risolto** o **🚫 Annullato** se chi l’aveva segnalata l’ha ritirata). Serve a tenere traccia di cosa è successo nel tempo.

---

## Mini-guida: scadenze

Pagina **Scadenze** (dal hub). Qui vedete **cosa sta per scadere o è già scaduto** in base ai dati registrati in anagrafica:

- **Trattori e attrezzi:** prossima manutenzione per **data** e/o per **ore** contatore.
- **Automezzi aziendali** (furgone, automezzo, veicolo): **tagliando (km)** — confronto tra km attuali e soglia km del prossimo tagliando; in più **revisione** e **assicurazione** per **data** (come per i trattori).

**Filtro Stato:** **Tutti** oppure **Solo scaduti** per concentrarvi sulle urgenze.

**Tabella:** per ogni riga vedete il **mezzo**, il **tipo** di scadenza (Manutenzione, **Tagliando (km)**, Manutenzione (ore), Revisione, Assicurazione…), la situazione con **colori / puntini** (rosso = molto vicino o scaduto, giallo = attenzione, verde = ok — i testi esatti sono in schermata). Per i tagliandi km, l’urgenza segue i km rimanenti (es. meno di 500 km o superamento soglia).

**Aggiornare una scadenza (rinnovo)**

1. Cercate l’icona o il pulsante per **rinnovare** / **aggiornare** sulla riga (spesso un simbolo di aggiornamento).
2. Si apre un modulo: inserite la **nuova data** (manutenzione, revisione, assicurazione), le **nuove ore limite** (trattori/attrezzi) **oppure** il **nuovo limite km** del tagliando (flotta), a seconda del tipo di riga.
3. **Salva** conferma. **Annulla** chiude senza salvare.

Dopo il salvataggio, i dati del mezzo in **Anagrafica macchine** si aggiornano in modo coerente.

---

## Mini-guida: Officina e guasti

### Elenco guasti

Pagina **Officina & Guasti** (dal hub). Vedete le **segnalazioni** con gravità, data, stato, dettagli.

**Filtro** in alto: **Solo aperti** (solo ciò che non è chiuso) oppure **Tutti**.

**Stato della riga guasto:** **Aperto** (in attesa), **Continuazione approvata**, **Sospeso**, **Risolto** oppure **Annullato** (grigio: chi l’aveva segnalato l’ha ritirato finché era in attesa). Una nuova segnalazione, anche grave, non manda avvisi o notifiche: la vedete in questo elenco e nel contatore dei guasti aperti (**Richiede attenzione** sulla dashboard, panoramica del modulo). Risolti e annullati sono chiusi: con **Solo aperti** non compaiono e non contano tra i guasti aperti della panoramica e di **Richiede attenzione**.

**Segna risolto:** è qui che chiudete un guasto. Su ogni guasto non ancora chiuso (aperto, con continuazione approvata o sospeso) compare il pulsante **Segna risolto**: si apre la finestra **Segna come risolto**, scrivete se volete le **note di risoluzione** (facoltative) e confermate con **Segna risolto**. Un guasto chiuso non si riapre da qui: se il problema torna, serve una nuova segnalazione. Se il guasto riguarda una **macchina** o un **attrezzo**, il mezzo torna allo stato che aveva prima della segnalazione (**disponibile** o **in uso**), ma solo se è ancora segnato come guasto e non ha altri guasti aperti. Se lo stato del mezzo non si aggiorna leggete «Guasto risolto, ma non ho potuto aggiornare lo stato del mezzo: controllalo in Parco macchine.»; se nel frattempo qualcun altro l’ha già chiuso, «Questo guasto è già stato chiuso.». Se il guasto era **grave** e aveva fermato un lavoro, quel lavoro riparte da solo (in corso se era già iniziato, altrimenti assegnato); se sullo stesso lavoro c’è ancora un altro guasto aperto, resta sospeso. Se la ripresa non riesce, accanto al guasto risolto (o annullato) compare **Riprendi lavoro**.

**Guasti chiusi da chi li ha segnalati:** finché un guasto è **in attesa**, chi l’ha segnalato può chiuderlo da solo con **Risolto da me** (il guasto si chiude subito e lo vedete **Risolto**; le sue note le trovate nello **storico guasti** della scheda del mezzo) o ritirarlo con **Annulla segnalazione** (lo vedete con il badge **Annullato**). In tutti e due i casi il mezzo torna come prima, con le stesse regole di **Segna risolto**. Un guasto annullato non si riapre: se l’annullamento è stato un errore, chi aveva segnalato fa una nuova segnalazione. Se il guasto non è più in attesa (per esempio **Continuazione approvata** o **Sospeso**), chi ha segnalato non può più chiuderlo né annullarlo: lo chiudete voi con **Segna risolto**.

### Nuova segnalazione (da campo o ufficio)

Dal pulsante **Segnala guasto** (in elenco guasti) si apre la pagina di **segnalazione**. Operaio e caposquadra la trovano invece come scheda **⚠️ Segnala un problema** nel workspace di campo (non più nel menu ingranaggio). Compilate i campi che vi chiede la schermata: **mezzo** (se applicabile), **gravità**, **descrizione** del problema, ecc., poi **inviate / salvate** secondo il pulsante mostrato. Il modulo può includere anche **GPS opzionale** per ricordare il punto (precisione non certificata). Caposquadra e operai possono segnare come guasta una macchina o un attrezzo dalla scheda **⚠️ Segnala un problema**; dopo l’invio leggono **Segnalazione inviata. Grazie.** Con gravità **grave** e un lavoro collegato, il lavoro si sospende se segnalate voi, il caposquadra di quel lavoro di squadra o l’operaio sul proprio lavoro autonomo; se segnala un operaio di squadra, o un caposquadra su un lavoro tutto suo, il lavoro non cambia e lui legge «Segnalazione inviata. Il lavoro lo sospende il caposquadra o il manager.»: se va fermato, lo sospendete voi o il caposquadra. Il **lavoro** collegato è già proposto: dal campo è quello della scheda **Lavoro** (scelto da chi segnala o, se non ha mai scelto, quello che la scheda propone da sola: prima il lavoro in corso), altrimenti il lavoro **già in corso** di chi segnala (non quello creato per ultimo); **trattore** e **attrezzo** sono quelli di quel lavoro e cambiano se si sceglie un altro lavoro, ma si possono sempre cambiare a mano. Il menu dei lavori elenca solo i lavori aperti assegnati a chi segnala (suoi o della sua squadra). Nei menu della segnalazione un mezzo con un guasto aperto ha la scritta «(già in guasto)» e non si sceglie; quando il guasto si chiude con **Risolto da me** o **Annulla segnalazione**, torna subito selezionabile.

---

## Diario attività e mezzi

Se il modulo Parco Macchine è attivo, nel **Diario attività** possono comparire i campi per **trattore**, **attrezzo** e **ore macchina**. Sono **opzionali**: se quel giorno non usate un mezzo, lasciateli vuoti. Le combinazioni trattore–attrezzo rispettano i **CV** e le compatibilità descritte sopra.

Con **Manodopera** attiva, gli stessi mezzi restano collegati anche ai flussi ore e lavori.

---

## Se qualcosa non compare

- **Modulo non attivo** → niente voce **Parco Macchine** nel **pulsante moduli** (né riquadro in fondo pagina).
- **Ruolo** → **Anagrafica macchine** e alcune azioni sono per chi ha permessi da manager/amministratore.
- **Lista vuota** → create prima i mezzi da **Nuovo** negli elenchi o da **Anagrafica macchine**.
- **Attrezzo non selezionabile con un trattore** → controllate **CV del trattore** e **CV minimi** dell’attrezzo in anagrafica.

---

## Dove approfondire

- Guida **Core** (dashboard, Diario, Impostazioni) nella stessa documentazione utente.
- Guida **Manodopera** (quando disponibile) per incroci ore e lavori.

---

## Costo orario mezzi (#560)

La scheda di ogni mezzo (trattore o attrezzo) include un **aiuto** e un pulsante **Calcola una stima** per il costo orario. Il calcolo considera parametri come ammortamento, manutenzione ordinaria, assicurazioni e carburante (per trattori).

### Salvataggio con data di validità e storico

Ogni volta che salvi un costo orario, l'app registra la **data di validità** della tariffa. Lo **storico** delle tariffe precedenti resta consultabile nella scheda del mezzo. Quando calcoli un costo per lavori passati, l'app usa la **tariffa alla data** del lavoro, non quella attuale.

---

## Avviso mezzi senza tariffa in Economici (#562-#566)

Nel Report Economici, se ci sono **trattori o attrezzi senza tariffa**, in alto compare un avviso: **«N mezzi senza tariffa»** con link a **Anagrafica macchine**. Toccando il link si apre la lista mezzi; toccando un id si apre la scheda del mezzo dove puoi inserire o aggiornare la tariffa.

Nella colonna costi dei mezzi, dove manca la tariffa compare **«— tariffa mancante»** invece di 0%.

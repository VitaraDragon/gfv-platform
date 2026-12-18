# Guida Core — usare GFV con solo l’app base

Benvenuto. Questa guida è per chi usa l’azienda **senza aver attivato i moduli opzionali** (vigneto, manodopera, magazzino e così via). Ti aiuta a orientarti senza passare dal tecnichese.

Se nella tua azienda sono già attivi altri moduli, la **dashboard avrà più scorciatoie e sezioni**: non ti preoccupare se qui non le nomiamo tutte; troverai le spiegazioni dettagliate nella guida del modulo che hai attivato.

## Terreno archiviato

Un terreno che non usate più (fine affitto o vendita) si **archivia**, non si cancella. Lo storico resta: lavori, ore e registri mostrano ancora il nome, con la scritta **(archiviato)**.

### Come funziona l'archiviazione

Quando il terreno ha dati collegati (lavori, ore, vigneti, frutteti, potature o trattamenti), il pulsante in elenco è **Elimina / Archivia** e l’app apre **modali** (non un `prompt` del browser) in **tre passaggi**:

1. **Conferma con OK e Annulla**: «Sul terreno «{nome}» ci sono {elenco}. Il terreno esce da elenchi, tendine e conteggi. Lavori, ore, vigneti, potature e trattamenti restano consultabili con il suo nome. Puoi ripristinarlo quando vuoi. Anche i vigneti e i frutteti ancora aperti si chiudono: lo storico resta.» Se ci sono lavori ancora aperti, aggiunge una frase che li rende in sola lettura.
2. **Motivo dell'archiviazione**: scelta tra **1 = fine affitto**, **2 = vendita**, **3 = altro** (con nota facoltativa).
3. **Messaggio finale**: «Terreno archiviato. Lo storico resta consultabile e puoi ripristinarlo quando vuoi.»

Se il terreno non ha nulla collegato, il pulsante in elenco resta **Elimina / Archivia** e compare un **modale** «Sei sicuro di voler eliminare il terreno «{nome}»?» (non un `prompt` del browser).

### Dove compaiono gli archiviati

In elenco gli archiviati sono nascosti finché non spuntate **Mostra archiviati**. Da lì potete **Ripristinare** il terreno: torna negli elenchi, ma un vigneto o un frutteto già chiuso resta chiuso.

Gli archiviati non contano nel limite terreni del piano, non ricevono avvisi meteo e non entrano nei totali dei terreni in **Statistiche** (numero di terreni e superfici). Nelle tendine (nuovo lavoro, attività, Tony) compaiono solo i terreni attivi, senza nessun segno: **(archiviato)** compare solo nello storico e in lista con **Mostra archiviati**.

### Errori

Se la verifica dei collegamenti non riesce, non si cancella nulla: compare «Non riesco a controllare i dati collegati, riprova».

Se cambiate la **famiglia** di coltura del terreno (es. Vite → Melo, o Vite → Pomodoro) e almeno un lato è vigneto, frutteto o orticole, prima del salvataggio compare il dialogo **Cambio coltura** (**Continua** / **Annulla**), che elenca i lavori aperti. Con **Continua** l’app chiude da sola i lavori aperti: diventano **completato** se hanno avanzamento od ore, altrimenti **annullato** (restano nello storico in sola lettura; le macchine vengono liberate); chiude anche gli impianti vigneto/frutteto aperti. Le campagne orticole **non** si chiudono. Un cambio nella stessa famiglia (es. due ortive) non apre il dialogo. **Annulla** non salva nulla. La coltura di un lavoro nuovo è quella del terreno. Superficie modificata: aggiorna anche superficie vigneto/frutteto aperti e campagne in corso; registri già salvati non toccati.

## Percorso consigliato quando inizi

1. **Per primo Impostazioni** (in alto a destra, icona ingranaggio): dati azienda e account; il **podere solo se vi serve** (non è obbligatorio). **[Impara qui: Impostazioni](#prima-cosa-dati-aziendali-e-poderi)**  
2. Se sei **manager** o **amministratore**, orientati sulla **dashboard** (panoramica, pulsante moduli in alto a sinistra, scorciatoie). **[Impara qui: Dashboard manager](#mini-guida-dashboard-per-manager-e-amministratore)**  
3. Poi **Terreni**: premi **+ Aggiungi Terreno** e compila anche **Categoria Coltura** e **Coltura**. Se il terreno c’è già ma senza coltura, prima **✏️ Modifica**. **[Impara qui: Terreni](#mini-guida-aggiungere-o-modificare-un-terreno)**  
4. Solo dopo registrate le giornate in campo. **Senza** il modulo **Manodopera**: nel **Diario attività** (senza coltura sul terreno, lì **Coltura** resta vuota). **Con** Manodopera: in **Gestione lavori** e **Segnatura ore**, non nel Diario (con Manodopera il Diario non serve per le giornate nuove e resta solo come **storico** da consultare). **[Impara qui: Diario](#mini-guida-compilare-il-diario-attivita)**  
5. Usa la **mappa** e **Statistiche** per il quadro d’insieme e i grafici filtrati. **[Impara qui: Mappa](#mini-guida-la-mappa-in-dashboard)** · **[Impara qui: Statistiche](#mini-guida-statistiche-e-filtri)**  
6. In **Impostazioni**, attiva o regola le **Notifiche sul telefono** sul telefono (ciclo lavoro e assenze) se usate Manodopera in campo. **[Impara qui: Notifiche](#mini-guida-notifiche-push)**

---

## Come leggere questa guida

- Parliamo come tra amici: passi concreti, niente dietro le quinte.
- Dove serve un approfondimento trovi il richiamo **«Impara qui»** con link alla mini-guida giusta.
- Se qualcosa non lo vedi sullo schermo, spesso dipende dal **tuo ruolo** o dal fatto che un **modulo non è attivo**: è normale.

---

## Indice delle mini-guide

| Argomento | Dove andare |
|-----------|-------------|
| Dashboard per manager e amministratore | [Impara qui](#mini-guida-dashboard-per-manager-e-amministratore) |
| Dati azienda e poderi | [Impara qui](#prima-cosa-dati-aziendali-e-poderi) |
| Scegliere una voce dai menu dell’app | [Impara qui](#elenchi-cliccabili-menu-con-la-freccetta) |
| Aggiungere o modificare un terreno (anche confini sulla mappa) | [Impara qui](#mini-guida-aggiungere-o-modificare-un-terreno) |
| Portare dentro il piano colturale del CAA | [Impara qui](#mini-guida-porta-dentro-il-piano-colturale-del-caa) |
| Dividere un terreno sulla mappa | [Impara qui](#mini-guida-dividi-terreno) |
| Compilare il diario attività | [Impara qui](#mini-guida-compilare-il-diario-attivita) |
| La mappa aziendale | [Impara qui](#mini-guida-la-mappa-in-dashboard) |
| Statistiche e filtri | [Impara qui](#mini-guida-statistiche-e-filtri) |
| Vendite ed entrate | [Impara qui](#mini-guida-vendite-ed-entrate) |
| IVA nelle impostazioni | [Impara qui](#mini-guida-iva-nelle-impostazioni) |
| Abbonamento e piani | [Impara qui](#abbonamento-e-piani) |
| Accedere, password e più aziende | [Impara qui](#mini-guida-accedere-password-e-aziende) |
| Tony (assistente in chat) | [Impara qui](#tony-lassistente-in-chat) |
| Notifiche sul telefono (telefono) | [Impara qui](#mini-guida-notifiche-push) |
| Installare l’app (PWA) | [Impara qui](#mini-guida-installare-lapp-pwa) |
| «C’è una nuova versione»: aggiornare l’app | [Impara qui](#mini-guida-ce-una-nuova-versione) |

---

## Entrare e lavorare sulla giusta azienda

Vedi anche la [mini-guida accesso](#mini-guida-accedere-password-e-aziende).

- Accedi con **email e password**.
- L’app lavora sempre su **un’azienda alla volta**. Se partecipi a più aziende, usa l’opzione per **cambiare azienda** prima di cercare dati o inserire informazioni.
- **Suggerimento:** se “non trovi più un terreno o un’attività”, controlla prima di avere selezionato l’azienda giusta.

---

## I ruoli, in parole povere

- **Amministratore:** gestisce utenti, ruoli e abbonamento e può fare tutto ciò che fa un manager sul piano operativo.
- **Manager:** organizza il lavoro in campagna: terreni, attività, statistiche e collegamenti operativi quando i moduli sono attivi.
- **Caposquadra:** coordina la squadra sui lavori assegnati (serve il modulo dedicato alle squadre e ai lavori strutturati).
- **Operaio:** esegue i compiti assegnati e registra le ore (stesso discorso: senza il modulo giusto, alcune schermate non compariranno o saranno limitate).

La **dashboard cambia** in base al ruolo: non aspettarti le stesse scorciatoie se sei manager rispetto a se sei operaio.

---

## Mini-guida: dashboard per manager e amministratore

Questa sezione vale se, dopo il login, vedi la **dashboard completa** da ufficio (non la versione mobile semplificata per operaio o caposquadra). Quello che compare dipende da **ruolo**, **piano** e **moduli attivi** sull’abbonamento.

### Intestazione in alto

Oltre al titolo dell’azienda, di solito trovi:

- **Impostazioni** — dati azienda, poderi, account personale (vedi sezione dedicata).
- **Guide** — apre la documentazione utente nel browser (moduli attivi + Core).
- **Mappa** — collegamento rapido alla **mappa satellitare** terreni (e lavori, se i moduli lo prevedono).
- **Invita collaboratore** — compare con il **modulo Manodopera** attivo e permessi da manager/amministratore.
- **Gestisci utenti** — nel menu **ingranaggio** (accanto a Impostazioni) per **manager e amministratore**, anche **senza** il modulo Manodopera: da lì invitate collaboratori e impostate i ruoli.

### Panoramica (tre sezioni)

Sotto l’intestazione (e il meteo, se attivo), la **panoramica** è divisa in **tre sezioni** affiancate:

1. **Richiede attenzione** — elenco automatico di situazioni da controllare (es. prodotti sotto scorta, guasti o scadenze mezzi, affitti in scadenza, ore da validare, lavori da pianificare). Ogni voce è **cliccabile** e ti porta alla schermata giusta. Se tutto è a posto, compare un messaggio di conferma.
2. **Per te oggi** — collegamenti fissi verso mappa e statistiche. **Senza Manodopera** trovi anche **Diario attività** e **Terreni**; **con Manodopera** trovi l’area lavori/squadre/ore e il Diario **non** compare qui (le giornate nuove passano da Gestione lavori).
3. **Accessi rapidi** — moduli che hai **fissato con la stella** (☆/★) o usato di recente **su questo dispositivo** (con Manodopera attivo il **Diario attività** non compare qui nemmeno se l’avevi fissato). Per fissare un modulo: apri l’elenco moduli (vedi sotto) e usa la stella accanto alla voce che ti serve spesso.  
Nella **Home attuale** questa terza sezione **non** si vede: al suo posto, sotto la panoramica, trovi il riquadro **Azioni rapide** con fino a **sei** collegamenti ai primi moduli dell’elenco (per esempio Terreni, Gestione lavori, Vigneto).

### Sezione **I miei accessi** (non è una voce di menu)

**I miei accessi** è una **sezione della dashboard** (barra con fino a **cinque scorciatoie** e **Configura**), non una voce dell’elenco moduli. Le preferenze restano **solo su questo browser**.  
Nella Home con la pelle attuale (Proposta) questa sezione **non** si vede: per entrare nei moduli usa il pulsante in alto descritto sotto, oppure **Per te oggi** e **Azioni rapide**.

### Meteo sede

Con il **piano Base** (a pagamento), compare **Meteo sede** con previsioni per l’indirizzo dell’azienda in **Impostazioni**. Sul **piano gratuito** al posto delle previsioni compare «Meteo sede disponibile con il piano Base» con il collegamento **Vai ad Abbonamento →**.  
Con il **modulo Meteo** attivo la sezione si arricchisce (previsioni estese e pagina dedicata). Il meteo usa il **pin della sede** sulla mappa: se manca compare «Imposta il pin della sede in Impostazioni per vedere il meteo.» Andate in **Impostazioni** → **Sede aziendale sulla mappa**: se avete già scritto indirizzo e città, l’app cerca da sola il punto e vi chiede «Controlla il pin e salva»; controllate che sia giusto e premete **Salva Impostazioni Azienda**. Se il servizio non risponde entro qualche secondo compare «Meteo non disponibile al momento. Riprova più tardi.»: ricaricate più tardi la dashboard.  
**Pin messo da solo:** se in **Impostazioni** ci sono già indirizzo e città ma manca il pin, anche per le aziende che erano già iscritte, quando il manager o l’amministratore apre la dashboard l’app prova a mettere il pin da sola e lo salva. Se non trova il numero civico in quel comune, mette il pin al centro del comune e in cima alla dashboard scrive «Ho messo il pin al centro di …: spostalo sulla sede in Impostazioni». Se non trova nemmeno il comune, compare «Non trovo la sede a …: metti il pin a mano in Impostazioni (ingranaggio in alto a destra).» con il collegamento **Apri Impostazioni**: lì cliccate voi il punto giusto sulla mappa e premete **Salva Impostazioni Azienda**. Appena il pin è salvato, il **Meteo sede** si aggiorna subito, senza ricaricare la pagina. Il pin resta salvato nei dati dell’azienda e vale su tutti i telefoni e computer: il tentativo automatico si fa una volta sola per l’azienda.

### Scadenze e «In arrivo»

Due sezioni affiancate:

- **Scadenze amministrazione** — affitti, revisioni, assicurazioni con data imminente o superata.
- **In arrivo** — manutenzioni mezzi, lavori da pianificare, ore da validare (secondo i moduli attivi).

### Aprire i moduli — pulsante in alto (pelle Proposta)

Il modo **principale** per aprire Terreni, Diario, Vigneto, Magazzino, ecc. è il **pulsante moduli in alto a sinistra** nella barra della pelle: icona a **graffetta**, etichetta accessibile **«Apri o chiudi i moduli»** (su desktop spesso «Proposta · …», su telefono di solito solo l’icona). **Non** cercare un pulsante separato «📂 Moduli» nella Home: con la pelle Proposta quel controllo storico **non compare**.

1. Tocca il pulsante moduli in alto a sinistra (graffetta / «Apri o chiudi i moduli»).
2. Si apre il **pannello moduli** con voci cliccabili: ogni riga ha un’**icona** (es. 🍇), un **titolo** (es. **Vigneto**) e una **breve descrizione**.
3. Tocca la voce che ti serve: si apre quella pagina e il pannello si chiude.

Nell’elenco trovi sempre almeno **Home** (torna alla dashboard), **Terreni** e **Statistiche**; **senza Manodopera** anche **Diario attività**; poi ogni **modulo attivo** (Vigneto, Manodopera, Magazzino, Conto terzi, Parco macchine, Meteo, Report, …).  
**Per tornare alla dashboard:** graffetta in alto a sinistra → **Home**. **Oppure**, su molte pagine, il pulsante «← Dashboard» **in alto a destra** (se lo vedi).  
Con **Manodopera** attivo compare anche **Gestione lavori** e **Statistiche** apre le statistiche manodopera; il **Diario attività** **non** compare nel menu (né in **Per te oggi**): le giornate nuove vanno in **Gestione lavori**. Un link diretto al Diario, se raggiunto, mostra solo lo **storico** (vedi [mini-guida Diario](#mini-guida-compilare-il-diario-attivita)).  
**Impostazioni**, **Abbonamento**, **Guide** e **Logout** non sono in questo elenco: stanno nel menu dell’**ingranaggio** in alto a destra («Apri o chiudi le opzioni»). Se lavorate in più aziende, lì trovate anche **Azienda** (vedi [Impara qui: più aziende](#mini-guida-accedere-password-e-aziende)). Accanto c’è l’icona della **mappa**.

**Non serve cercare altro** se hai Manodopera: Vigneto, Magazzino e gli altri moduli sono **solo** in questo elenco (o in **Per te oggi** / **Azioni rapide**). Scorrendo la dashboard **non** troverai altre righe «Vigneto» o «Magazzino» fuori dal pannello — ed è normale.

### Riquadri modulo in fondo alla pagina (solo in alcuni casi)

**Cosa sono:** **riquadri** bianchi, larghi quasi tutta la pagina, con icona a sinistra (es. 🍇) e titolo **Vigneto** (o **Prodotti e Magazzino**, **Conto Terzi**, …) — **stesso aspetto** delle voci nel pannello moduli, ma **scritti direttamente nella pagina**, **sotto** Scadenze e In arrivo, se **scorri fino in fondo**. Non vanno confusi con le **tre sezioni** della panoramica (Richiede attenzione, Per te oggi, Accessi rapidi).

**Quando li vedi:** solo se avete **moduli opzionali attivi** (Vigneto, Magazzino, …) e **non** avete il **modulo Manodopera**. Servono da scorciatoia: un clic e entri nel modulo senza riaprire il pannello.

**Quando non li vedi:** se avete **Manodopera** attivo (caso più comune in aziende con squadre e ore). I moduli restano nel pannello aperto dal pulsante in alto; non manca nulla.

**In sintesi:** per aprire un modulo → pulsante moduli in alto a sinistra → tocca la voce. I riquadri in fondo pagina sono un’**extra** opzionale, non obbligatoria, e molti utenti **non li vedono mai**.

### Solo app base (nessun modulo opzionale)

Se l’abbonamento non include moduli extra (vigneto, manodopera, magazzino, …), **non** è un errore se non vedete quelle voci: restano disponibili **Terreni**, **Diario attività** e **Statistiche** dal pannello moduli e da **Per te oggi**, e **Abbonamento** dall’ingranaggio in alto a destra. Squadre, lavori strutturati e macchine richiedono i rispettivi moduli.

### Caposquadra e operaio

Se il tuo unico ruolo è **operaio** o **caposquadra**, la dashboard mostra in genere la **versione mobile** o sezioni dedicate al campo, non questa panoramica da ufficio. Senza **modulo Manodopera** attivo può comparire un avviso che invita ad attivarlo.

Con **Manodopera** attivo, dopo il login l’operaio e il caposquadra vanno **direttamente** alla versione mobile («Apro il tuo lavoro…»), senza vedere prima la dashboard, sia dal telefono sia dal computer: per loro non c’è una versione desktop, e se aprono a mano un indirizzo dell’ufficio l’app li riporta al workspace. Se l’area non si apre, compare «Non riesco ad aprire la tua area. Riprova» con il pulsante **Riprova**. Manager e amministratore restano sempre sulla dashboard.

---

## Prima cosa: dati aziendali e poderi

**Perché farlo subito:** così nome azienda e contatti sono già pronti quando apri Terreni o il Diario. I **poderi** servono solo se raggruppate i campi; altrimenti potete passare direttamente ai Terreni.

**Passi:**

1. Premi **Impostazioni** (icona ingranaggio, in alto a destra). In pagina leggi «Configura azienda e account».
2. Nel riquadro **Informazioni Azienda** compila un campo alla volta: **Nome Azienda** (obbligatorio), **Partita IVA**, **Codice Fiscale**, **Indirizzo**, **Città**, **CAP**, **Provincia**. Poi **Sede aziendale sulla mappa**: scrivi l’indirizzo e premi **🔍 Cerca**, oppure **Da anagrafica**, oppure **Rimuovi pin**. Se indirizzo e città sono già scritti ma il pin manca, all'apertura della mappa l'app cerca il punto da sola («Controlla il pin e salva»): verificate e salvate. Se non trova il civico lo mette al centro del comune («Ho messo il pin al centro di …: spostalo sulla sede in Impostazioni»), se non trova il comune compare «Non trovo la sede a …: metti il pin a mano in Impostazioni (ingranaggio in alto a destra).»: cliccate voi il punto giusto sulla mappa. Se l'indirizzo cercato non è nel comune scritto in **Città**, compare «Non trovo questo indirizzo a …: metti il pin a mano sulla mappa.»: cliccate voi il punto giusto sulla mappa. Il pin serve anche per il **Meteo sede** in dashboard.
3. **Logo (facoltativo):** nello stesso riquadro, campo **Logo**. In pagina trovi formati ammessi e dimensione massima. Il logo viene usato **nei preventivi** del modulo **Conto terzi**. Puoi anche **rimuovere** il logo se cambiate idea. Il logo si registra insieme a **Salva Impostazioni Azienda**.
4. **Podere (facoltativo).** Solo se lavorate per **poderi** (fattorie, cascine, blocchi di campagna): nello stesso **Impostazioni** aprite **Gestione Poderi** e premete **➕ Aggiungi Podere**. Nel riquadro: **Nome Podere** (obbligatorio), **Indirizzo** e **🔍 Cerca** (potete anche cliccare sulla mappa per il punto), **Note** se servono, poi **Salva**. In elenco, su un podere già creato: **✏️ Modifica** oppure **🗑️ Elimina**. Se non vi serve un podere, **saltate** questo passo e andate ai Terreni.
5. **Liste personalizzate** (di solito **manager** o **amministratore**): potete aggiungere **tipi di lavoro** e **colture** specifiche della vostra azienda, così compaiono nei menu (Diario, Terreni, ecc.). Le voci **già previste dal sistema** **non si eliminano**; potete invece arricchire con le vostre. Una **coltura** aggiunta da voi ha **🗑️ Elimina**: l’app chiede «Eliminare la coltura «…»?» e la elimina solo se **non è usata** da nessuna attività del **Diario** e da nessun **terreno**, anche archiviato. Se è usata compare un errore che dice quante attività del diario e quanti terreni la usano («Impossibile eliminare: la coltura è utilizzata da …»): la coltura resta, e per toglierla prima cambiate la coltura su quei terreni e attività. Se l’app non riesce a controllare dove è usata, non elimina nulla («Non riesco a verificare dove è usata questa coltura. Riprova; non la elimino.»).
6. **Tariffa del proprietario:** nella sezione **Tariffe** c’è una **tariffa oraria** per il calcolo dei **costi** quando il lavoro è tracciato dal **Diario attività** — utile soprattutto se **non** avete il modulo **Manodopera** attivo. Salvate con **Salva Tariffa Proprietario**.

**Solo con i moduli giusti (accenno):** le **tariffe orarie per tipo operaio** compaiono in Impostazioni **solo se il modulo Manodopera è attivo**. I **coefficienti di morfologia** (maggiorazioni per tipo di terreno rispetto alla pianura, usati nelle tariffe Conto terzi) compaiono **solo se il modulo Conto terzi è attivo**. Non entrano nel dettaglio in questa guida Core: quando attivate quei moduli, usate la documentazione dedicata a **Manodopera** e **Conto terzi**.

**Per tutti gli utenti**, nello stesso **Impostazioni**, c’è il riquadro **Impostazioni Account Personale**: **Nome**, **Cognome**, **Email** (non si modifica), **Telefono**, poi **Salva Impostazioni Account** (mentre salva il pulsante dice «Salvataggio…»). **Nome** e **Cognome** non sono obbligatori: potete salvare anche lasciandoli vuoti. Finché sono vuoti, sotto compare il suggerimento «Aggiungi nome e cognome: compariranno nei registri e negli elenchi.», che sparisce appena ne scrivete uno. Senza nome e cognome, in alto nella dashboard al posto del vostro nome compare il nome dell’azienda (o, se manca anche quello, la prima parte della vostra email). Più sotto: **Cambio Password** e la scheda **Notifiche** (push sul telefono: ciclo lavoro, assenze, eventuale WhatsApp di escalation — vedi [mini-guida Notifiche sul telefono](#mini-guida-notifiche-push)). Il **Telefono** nel box Account serve anche se attivate WhatsApp per le assenze.

Quando torni in **Terreni**, nel modulo del singolo terreno potrai collegare il campo al podere giusto dal menu dedicato (se non compare nulla, torna in Impostazioni e verifica di aver salvato il podere).

---

## Elenchi cliccabili (menu con la freccetta)

In molte schermate devi scegliere un valore da un **elenco che si apre quando clicchi** (il riquadro con la freccia verso il basso).

**Come usarli bene:**

1. **Clicca** sul riquadro per aprire l’elenco.
2. Se ci sono **due livelli** (esempio tipico in Terreni: prima la **categoria** della coltura, poi la **coltura** vera e propria), scegli **prima** la categoria giusta: solo dopo si aggiorna il secondo elenco con le voci possibili.
3. **Scorri** l’elenco se è lungo; su cellulare puoi anche digitare se il sistema lo permette nel tuo browser.
4. Se leggi «Seleziona prima la categoria» o messaggi simili, significa che manca un passaggio prima — torna al punto precedente e completa la scelta nell’ordine indicato dalle etichette.

**Niente doppioni negli elenchi.** Categorie, colture e tipi di lavoro con lo **stesso nome** compaiono **una volta sola** in tutti gli elenchi (Terreni, Diario, Gestione lavori, Conto terzi, Frutteto, Seminativo), anche se in passato l’azienda si era ritrovata delle copie. Le voci **predefinite** dell’app che mancavano ricompaiono da sole aprendo le pagine: non serve ricrearle a mano, e aprire più pagine insieme non crea copie nuove.

Se un **podere** non compare sul terreno, va creato in **Impostazioni** con **➕ Aggiungi Podere**. Se nel **Diario** non compare la **coltura**, il terreno non ce l’ha: **Terreni** → **✏️ Modifica** → **Categoria Coltura** e **Coltura** → **Salva Terreno**. Le colture in più dell’azienda, se servono, si aggiungono nelle liste di **Impostazioni**.

---

## Mini-guida: aggiungere o modificare un terreno

**Aprire la scheda**

- Apri la **graffetta in alto a sinistra** e scegli **Terreni**.
- Per **un terreno nuovo** premi **+ Aggiungi Terreno**. Si apre il riquadro **Aggiungi Terreno**.
- Per **modificarne** uno già in lista, sulla riga premi **✏️** (il fumetto dice **Modifica**). Si apre il riquadro **Modifica Terreno**, con i dati già compilati.

**Icone Vigneto e Frutteto (solo se i moduli sono attivi sull’azienda)**

- Nella **lista** dei terreni possono comparire, sulla riga, due pulsanti piccoli: **grappolo** e **mela**.
- **Grappolo:** non è un «gioco»: serve ad aprire l’**anagrafica vigneti** del modulo Vigneto già **legata a quel terreno** (il link apre direttamente la scheda vigneti collegata al campo che stavi guardando). Da lì gestisci i vigneti di quel campo; per il **riepilogo viola** del modulo (numeri, vendemmie, azioni rapide) usa il pulsante **Dashboard** che trovi in quella pagina oppure la voce **Vigneto** dal **pannello moduli** (pulsante in alto → **Vigneto**).
- **Mela:** stesso schema per il modulo **Frutteto**, aprendo l’**anagrafica frutteti** per quel terreno.

**Filtri sopra la lista:** il filtro **Categoria** ha le voci Vigneto, Frutteto, Seminativo e **Ortive**; scegliendo una categoria, l’elenco **Coltura** mostra solo le colture dei terreni di quella categoria.

**Compilare i campi, uno alla volta**

Campi **obbligatori** (il form non lascia salvare vuoto): **Nome Terreno** e **Tipo Possesso**. **Categoria Coltura** e **Coltura** vanno scelte sempre lo stesso (prima la categoria, poi la coltura): senza, il **Diario attività** non vi fa scegliere la coltura e non salva la giornata.

- **Nome Terreno** — obbligatorio. Un nome che tutti in azienda capiscono (podere + pezzo, oppure il nome locale del campo).
- **Superficie (ettari)** — facoltativa. A mano, oppure la calcola la mappa quando chiudete il contorno (vedi sotto).
- **Categoria Coltura** — prima questa. Aprite l’elenco (parte da «-- Seleziona categoria --»); ogni categoria compare una sola volta. Se l’elenco mostra «-- Errore caricamento colture: riprova o ricarica la pagina --», ricaricate la pagina e riaprite il terreno. **[Come funzionano gli elenchi? Impara qui](#elenchi-cliccabili-menu-con-la-freccetta)**
- **Coltura** — solo dopo la categoria. Prima l’elenco dice «-- Seleziona prima la categoria --». Scegliete la coltura principale del campo. Senza categoria e coltura il Diario resta bloccato.
- **Podere** — facoltativo. Se non serve, lasciate «-- Nessun podere --». Se il podere non c’è, in fondo al campo c’è **Gestisci poderi nelle impostazioni**: tornate a **Impostazioni** e premete **➕ Aggiungi Podere**.
- **Morfologia del terreno** — facoltativa: **Pianura**, **Collina** o **Montagna**.
- **Tipo Possesso** — obbligatorio: **Proprietà** oppure **Affitto**. Se scegliete **Affitto**, compaiono **Data Scadenza Affitto** (obbligatoria) e **Canone Mensile** (facoltativo).
- **Note** — facoltative.

In fondo al riquadro: **Annulla** chiude senza salvare. Per registrare premete **Salva Terreno**.

**Mappa e confini (superficie automatica)**

La mappa nella scheda terreno serve a **disegnare il contorno del campo** sulla vista satellitare.

1. Nel campo **Cerca indirizzo** scrivete la zona e premete **🔍 Cerca**, oppure **📍 Centra sulla mia posizione** se siete già in campo (la precisione GPS può oscillare: per confini precisi conviene sempre controllare a video).
2. Premete **✏️ Traccia Confini**: la modalità di disegno si attiva (il pulsante mostra che siete in tracciamento).
3. **Clicca sulla mappa** lungo il perimetro: ogni clic aggiunge un punto del contorno. Servono **almeno tre punti** per avere una superficie chiusa.
4. Per **chiudere** il perimetro: tocca vicino al **primo punto** (pallino bianco) oppure fai **doppio tap**. Se sbagli l’ultimo angolo, **↩️ Togli ultimo**.
5. I campi **già salvati** restano visibili in chiaro: se tocchi o trascini un punto sul loro bordo, il vertice si **aggancia** (così due campi attaccati combaciano).
6. Puoi **aggiungere un punto usando il GPS** con **➕ Punto da GPS** se ti trovi sul confine (ricorda che il GPS è approssimativo: il testo sotto la mappa lo ricorda; spesso si integra con click precisi).
7. Per **correggere** il disegno: il contorno è modificabile — puoi **spostare i punti** (vertici) trascinandoli sulla mappa finché il poligono coincide con il confine reale. Puoi anche **spostare tutta la forma** se il sistema lo consente trascinando l’area.
8. Se vuoi **ricominciare da capo** il disegno, usa **🗑️ Cancella**: elimina tutto il poligono e puoi ripartire.
9. Quando il poligono è valido, la **superficie calcolata** si aggiorna (in ettari) e il campo superficie in alto può compilarsi automaticamente.
10. **Salva Terreno** chiude la scheda e registra tutto.

Se la mappa non si carica, compare un avviso: in quel caso serve una configurazione tecnica delle mappe lato sistema (non è colpa dei tuoi passaggi).

**Recupero: terreno già creato, ma senza coltura**

Capita se il terreno è stato salvato senza **Categoria Coltura** e **Coltura** (anche dal dialogo di registrazione). Il **Diario attività** in quel caso non vi fa scegliere la coltura. Non è un guasto del Diario, e la coltura lì resta obbligatoria.

1. **graffetta in alto a sinistra** → **Terreni**.
2. Sulla riga del terreno premi **✏️** (fumetto **Modifica**).
3. Scegli prima **Categoria Coltura**, poi **Coltura**.
4. Premi **Salva Terreno**.
5. Solo dopo registrate le giornate in campo:
   - **senza Manodopera** aprite il **Diario attività**: dopo il salvataggio sul terreno la **Coltura** si riempie da sola; se è ancora vuota, ricontrollate di aver salvato categoria e coltura sul terreno;
   - **con Manodopera** andate in **Gestione lavori** e **Segnatura ore**, non nel Diario (vedi la guida **Manodopera**).

---

## Mini-guida: porta dentro il piano colturale del CAA

In alto nella pagina **Terreni**, **manager e amministratori** vedono **Porta dentro il piano colturale del CAA**. Serve sia se partite da zero sia se avete già i campi disegnati.

**Cosa caricare**

L’app riconosce da sola, dal contenuto del file, i formati tipici dei CAA: mappa (anche in un archivio compresso), oppure un archivio che contiene insieme mappa e foglio particelle. Per l’elenco particelle (facoltativo) accettate anche fogli Excel, CSV e LibreOffice, anche dentro lo stesso archivio. Il PDF della domanda **non** contiene i confini sulla mappa: se lo caricate, l’app vi spiega di chiedere al CAA il file della mappa.

**Abbinamento ai terreni già presenti**

Dopo la lettura propone di abbinare gli appezzamenti ai terreni dell’azienda già in elenco (restano fuori i terreni dei clienti e quelli archiviati). Se un appezzamento del CAA copre più varietà o più terreni separati (es. due vigneti vicini), l’import lo riconosce e propone **abbina a più terreni**; potete anche aggiungere o togliere terreni a mano con **+ aggiungi un altro terreno** e **×**.

**Sicurezza dei dati**

Non salva nulla senza conferma e non sovrascrive nome, superficie o confini senza una scelta esplicita. Aggiunge i dati catastali (comune, foglio, particella, subalterno) e il riferimento al piano del CAA.

**Se qualcosa blocca il salvataggio**

Le righe «da controllare» partono senza spunta. Se resta una riga spuntata senza terreno scelto, compare l’avviso a comparsa **Non posso ancora salvare** (visibile da qualsiasi punto della finestra) e l’elenco porta sulla riga evidenziata in rosso: scegliete il terreno oppure togliete la spunta.

---

## Mini-guida: Dividi terreno

Solo **manager e amministratori**, su terreni **attivi dell’azienda** che hanno già la mappa disegnata (non sui terreni dei clienti né sugli archiviati). Vale per tutte le colture: vigneto, frutteto, oliveto, orticole, seminativo.

1. Aprite il terreno e premete **Dividi terreno**.
2. Tracciate una **linea da un bordo all’altro** del campo. Se la linea non attraversa il terreno o lo taglia in più di due parti, l’app avvisa e potete rifare la linea.
3. Potete ripetere quante volte serve, anche per separare strisce strette di due o tre filari di varietà diverse.
4. La parte **più grande** resta il terreno originale (tiene lavori, trattamenti, ore e storico). La parte **nuova** eredita podere, tipo di possesso e dati catastali/CAA, ma parte **senza storico** e **senza canone di affitto**, con la nota «Diviso da …». Prima di salvare l’app chiede conferma.

---

## Mini-guida: compilare il diario attività

**Quando usarla:** ogni volta che vuoi **documentare un intervento** in campo con il solo app base (senza il modulo strutturato sui «lavori»).

**Diario o Gestione lavori? Dipende da Manodopera.**

- **Senza Manodopera:** il Diario è il posto dove registrate le giornate in campo (passi qui sotto). La pagina **Gestione lavori** non si usa: se la aprite compare l’avviso «Modulo Manodopera non attivo». Se avevate Manodopera e l’avete spenta, i lavori registrati fino a quel momento ricompaiono nel Diario come attività (vedi sotto).
- **Con Manodopera:** il Diario **esce dal menu** e resta solo come **storico** (link diretto o segnalibro). Vedete le attività già salvate, ma **non** c’è più **Aggiungi attività** e dalle righe non si modifica né si elimina; un avviso in alto vi rimanda a **Gestione lavori**, dove si registrano le giornate nuove (guida **Manodopera**). Vale per **tutti** i ruoli, incluso caposquadra e operaio.

**Quando attivate o spegnete Manodopera, i dati vi seguono.** La copia parte **solo** aprendo (o ricaricando) la pagina **Abbonamento**: dopo un pagamento online quando Abbonamento si ricarica; se il modulo scade o viene tolto **senza** aprire Abbonamento, la migrazione **non** parte finché non aprite quella pagina (poi toast e, se i documenti sono tanti, uno spinner). I dati si copiano **una volta sola**, senza cancellare nulla:

- **Attivate Manodopera:** le attività del Diario diventano **lavori** in **Gestione lavori** (chiusi come completati; quella di oggi non ancora chiusa resta in corso). Le righe che non si possono trasformare in un lavoro restano in fondo a Gestione lavori, sezione **Attività precedenti**, in sola lettura, con motivo leggibile tra parentesi: «Tipo Altro», «Conto terzi incompleto», «Campi obbligatori mancanti».
- **Spegnete Manodopera:** i lavori tornano nel **Diario** come **attività modificabili** (non restano bloccati come storico). Se ci sono lavori ancora aperti, prima di procedere compare l’avviso «Hai N lavori ancora aperti: chiudili o li vedrai solo in storico.»: scegliete **Annulla** per chiuderli prima, oppure **Continua**.
- A fine copia compare un messaggio del tipo «Migrazione dati: N creati, M già collegati, K in sola lettura.» Se invece leggete «Migrazione dati Manodopera non completata. Puoi riprovare.», riaprite **Abbonamento**: la copia riparte senza creare doppioni.

**Passi:**

1. Apri la **graffetta in alto a sinistra** e scegli **Diario attività**.
2. Premi **➕ Aggiungi Attività**: si apre il riquadro.
3. **Data:** giorno in cui è stato fatto l’intervento.
4. **Terreno:** sceglilo dall’elenco (solo terreni già creati in Terreni).
5. **Tipo di lavoro** e **coltura**, nell’ordine delle etichette: prima la **Categoria** (es. potatura, trattamenti); se la categoria ne ha, compare la **Sottocategoria** (facoltativa, es. manuale o meccanica); poi il **Tipo di lavoro**, che elenca solo i tipi di quella categoria e adatti alla **coltura del terreno** (es. **Vendemmia** solo su Vite; scuotitore su frutteto). Se il tipo che cercate non c’è, potete aggiungerlo con **➕ Nuovo** accanto all’elenco. Infine **Categoria Coltura** e **Coltura**. **Coltura** è obbligatoria: dopo che avete salvato categoria e coltura sul terreno, nel Diario la Coltura si riempie da sola; se resta vuota, manca la coltura sul terreno — apri **Terreni**, premi **✏️ Modifica** su quel terreno, scegli **Categoria Coltura** e **Coltura**, **Salva Terreno**, poi torna qui. Senza **Coltura** l’attività non si salva: compare «La coltura è obbligatoria».
6. **Orari:** ora di inizio obbligatoria; ora di fine se hai finito il turno (aiuta anche il calcolo delle ore).
7. **Pause (minuti):** indica le pause effettive; le **ore nette** si aggiornano in base a orari e pause.
8. **Note:** cosa avete fatto, condizioni, nome del turno, ecc.
9. Opzionale: flag per **includere una posizione approssimativa** se sei sul campo e vuoi una traccia leggera sulla mappa (non è una misura certificata).
10. **Salva Attività**.

Se più avanti attivate altri moduli, nella stessa pagina possono comparire sezioni extra (macchine, categorie di lavoro più articolate, conto terzi…): seguite le etichette in schermata o la guida del modulo corrispondente.

**Esempio:** «Potatura Sangiovese vicino al fosso» → data odierna, terreno giusto, tipo lavoro potatura, coltura vite, orari reali, nota con «settore fosso».

---

## Mini-guida: la mappa in dashboard

La **mappa aziendale** mostra i terreni che hanno **già i confini tracciati** in Terreni. Puoi aprirla da:

- il link **Mappa** in intestazione (manager/amministratore);
- **Per te oggi** → «Mappa satellitare terreni e lavori»;
- la pagina dedicata se la trovi nel **pannello moduli** (pulsante in alto) o nelle scorciatoie della dashboard.

Se non hai ancora disegnato nessun contorno, compare un invito ad andare in Terreni: **[come tracciare](#mini-guida-aggiungere-o-modificare-un-terreno)**.

**Con solo app base (senza modulo squadre/lavori avanzato):** di solito vedi la **mappa satellitare** con i poligoni dei campi. Naviga zoomando e trascinando come su una mappa normale.

**Se la vostra azienda ha il modulo Manodopera (o lavori strutturati):** possono comparire **filtri** per podere e coltura, **zone lavorate**, **indicatori / progresso** dei lavori e il layer **Allarmi** (pin **!** rosso/giallo sul terreno del lavoro in problema — spesso acceso di default; posizione = terreno assegnato, non GPS dipendente). Il dettaglio passo passo è nella guida **Manodopera**.

Per usare bene la mappa, conviene avere **nome e confini** dei terreni già a posto nella pagina Terreni.

---

## Mini-guida: statistiche e filtri

Nella pagina **Statistiche** puoi leggere totali e grafici basati su ciò che avete registrato nel **Diario attività** (e su altri dati se avete moduli attivi).

**Filtri in alto (da sinistra a destra, in genere):**

- **Periodo:** come nei Report (annata agraria, campagna, anno solare o intervallo). All’apertura è l’annata agraria in corso: i totali in alto non comprendono tutto lo storico. Cambiare periodo aggiorna subito i numeri.
- **Terreno:** «tutti i terreni» oppure un solo campo.
- **Tipo di lavoro:** «tutti i tipi» oppure un solo tipo.

Poi usa **Applica filtri** per aggiornare numeri e grafici del riquadro in alto (terreno e tipo di lavoro). **Reset** azzera solo terreno e tipo di lavoro: il periodo resta quello scelto.

Se cambiate terreno o tipo di lavoro e non succede nulla, controlla di aver premuto **Applica filtri**.

**Totali dei terreni:** **Terreni Totali** e le superfici (**Superficie Totale**, di proprietà e in affitto) contano solo i terreni **dell’azienda ancora attivi**. Un terreno archiviato esce da questi totali, ma i lavori e le attività fatti lì restano nello storico; i terreni dei clienti del Conto terzi non ci entrano.

---

## Mini-guida: Notifiche sul telefono

Le **Notifiche sul telefono** arrivano sul **telefono o browser** anche quando non avete la chat di Tony aperta. Servono soprattutto al **ciclo lavoro** e alle **assenze** (modulo Manodopera). I **promemoria di Tony in dashboard** (scorte, scadenze, guasti, meteo…) restano **in app**: non sono la stessa cosa delle push.

### Dove si configurano

1. Aprite **Impostazioni** (ingranaggio in alto).  
2. Nella scheda **Notifiche** (visibile a **tutti i ruoli**):  
   - **Notifiche sul telefono (ciclo lavoro)** — on/off e **fascia oraria** (default tipico **05:00–21:00**, fuso Europe/Rome).  
   - **Reminder conferme mancanti** — dopo quante ore avvisare il caposquadra se qualcuno non ha confermato una comunicazione (default **6**).  
   - **Notifiche sul telefono (assenze oggi)** — on/off dedicato alle assenze.  
   - **WhatsApp (escalation assenze)** — opzionale e **spento** di default: un solo messaggio dopo circa **10 minuti utili** in fascia WhatsApp se non aprite la push; serve il **telefono** compilato nell’account.  
3. Salvate con **Salva preferenze notifiche**.

Alla prima attivazione il browser può chiedere il **permesso** di mostrare notifiche: va **consentito**, altrimenti le push non partono su quel dispositivo.

### Cosa può arrivare (ciclo lavoro)

| Evento | Chi tipicamente | Cosa fare al tocco |
|--------|-----------------|--------------------|
| Nuova **comunicazione** di squadra | Operaio / caposquadra destinatario | Apre la **versione mobile**, scheda comunicazioni sul lavoro |
| **Nuovo lavoro** assegnato | Caposquadra o operaio assegnatario | Apre la versione mobile sul lavoro |
| **Conferme mancanti** | Caposquadra mittente | Torna alle comunicazioni del lavoro |
| **Ore da validare** | Caposquadra | Versione mobile, validazione ore (può raggruppare più segnalazioni nella giornata) |
| Lavoro **da approvare** / **sospeso** | Manager / amministratore | Apre **Gestione lavori** |
| **Assenza oggi** | Caposquadra + manager | Capo: versione mobile; manager: Gestione lavori (sostituto) |

Fuori dalla fascia oraria le urgenze restano in coda e partono quando la finestra riparte. Senza permesso browser, senza push attive, o senza chiave push configurata sull’installazione, gli eventi possono comunque essere registrati ma **non** vedrete la notifica sul dispositivo.

### Differenza con Tony

- **Tony** (chat / briefing dashboard): consigli e risposte **dentro** l’app.  
- **Push**: avvisi **sul dispositivo** per urgenze operative, con link diretto alla schermata utile.

---

## Mini-guida: installare l’app (PWA)

Su alcuni browser (Chrome/Edge) in **login** o **registrazione da invito** può comparire un invito a **installare** GFV come app. Su iPhone spesso si usa **Aggiungi a Home** dal menu di Safari. Non è obbligatorio: l’app funziona anche solo nel browser. L’installazione aiuta le **Notifiche sul telefono** e l’apertura rapida, ma dipende dal dispositivo e dai permessi.

---

## Mini-guida: «C’è una nuova versione»

Quando pubblichiamo una versione nuova dell’app, in fondo allo schermo compare una barra scura con la scritta **C’è una nuova versione** e il pulsante verde **Aggiorna**.

- **Quando compare:** solo se online c’è davvero una versione più nuova di quella che state usando. L’app controlla quando la aprite, quando ci tornate da un’altra app o scheda e ogni 15 minuti circa. La prima volta che aprite l’app su un dispositivo la barra non compare.  
- **Dove:** in quasi tutte le pagine dell’app: accesso, registrazione da invito, dashboard, versione mobile di campo, **Segna ore**, **Diario attività**, **Statistiche**, **Terreni**, **Impostazioni**, le pagine di amministrazione (per esempio **Gestione lavori**, **Validazione ore**, **Gestione squadre**, **Guasti**, **Report**, **Abbonamento**), la mappa dell’azienda e le pagine dei moduli (**Manodopera**, **Vigneto**, **Frutteto**, **Seminativo**, **Orticole**, **Conto terzi**, **Magazzino**, **Parco macchine**, **Meteo**, **Report**). Non serve tornare alla dashboard per aggiornare.  
- **Niente si ricarica prima di Aggiorna:** potete finire quello che state facendo. Il ricaricamento parte solo dopo che avete toccato **Aggiorna**.  
- **Aggiorna** resta sempre toccabile: la barra sta sopra le finestre aperte e sopra Tony (il pulsante di Tony si sposta un po’ più in alto).

### Passi

1. Salvate quello che state scrivendo (ore, segnalazione, scheda…).  
2. Toccate **Aggiorna**: il pulsante sparisce e la barra resta su **Aggiornamento in corso…** e riprova finché la pagina si ricarica con la versione nuova (fino a circa **60 secondi**); poi la barra sparisce. Per la stessa versione non ricompare. Se dopo quell’attesa la versione nuova non è ancora partita, la barra torna con **Aggiorna**: salvate e toccatelo di nuovo, la pagina si ricarica subito.  
3. Se avete scritto qualcosa in un modulo della pagina, o un salvataggio è ancora in corso, prima compare la domanda **Hai dati non salvati: aggiorni lo stesso?** Dopo che avete salvato (per esempio le ore con **Segna ore** o nella scheda **Ore** del campo, o una segnalazione guasto inviata) la domanda non compare più.  
   - **Annulla**: non si ricarica nulla, i dati scritti restano e la barra resta in basso. Salvate e poi toccate di nuovo **Aggiorna**.  
   - **Aggiorna**: la pagina si ricarica subito e quello che non avevate salvato si perde.

La conversazione con **Tony** non si perde: dopo il ricaricamento la chat riparte con i messaggi di prima, anche se avete confermato **Aggiorna** nella domanda. La barra usa la lingua scelta nella versione mobile di campo (italiano, romeno, inglese, albanese, francese).

Potete entrare anche mentre è in corso un aggiornamento: l’accesso arriva in fondo e la pagina non si ricarica a metà del login. Se l’attesa si prolunga (circa 10 secondi) l’app riprende l’aggiornamento.

---

## Mini-guida: accedere, password e aziende

### Login
1. Aprite la pagina di **accesso** dell’app.  
2. Inserite **email** e **password** dell’account.  
3. Se non ricordate la password: link **Password dimenticata?** → inserite l’email → ricevete le istruzioni per reimpostarla (controllate anche lo spam).  
4. Se email o password non sono corrette, l’app lo dice in italiano («Email o password errati»); con troppi tentativi o rete assente vi indica di riprovare più tardi o di controllare la connessione. Con **Esci** (Logout) tornate al login senza messaggi di sessione persa.  
5. Potete entrare anche mentre è in corso un aggiornamento: l’accesso arriva in fondo e la pagina non si ricarica a metà del login. Se l’attesa si prolunga (circa 10 secondi) l’app riprende l’aggiornamento.

**Se l’app vi riporta al login con un messaggio:**
- «La sessione non è stata conservata: riprova; se sei in incognito usa una finestra normale.» → rifate l’accesso; se usate una finestra in incognito, aprite GFV in una finestra normale.
- «Questo browser non mi lascia ricordare l’accesso…» → il browser blocca i dati dei siti (incognito o cookie bloccati): aprite GFV in una finestra normale oppure consentite i dati dei siti per GFV nelle impostazioni del browser.
- «L’accesso è cambiato in un’altra scheda. Accedi di nuovo con l’account che vuoi usare.» → in un’altra scheda è entrato un altro account: accedete di nuovo con quello giusto.
- «Profilo utente non trovato. Completa la registrazione o contatta l’amministratore.» → l’account esiste ma non è collegato a un’azienda: completate la registrazione o chiedete all’amministratore un nuovo invito.

### Nuova azienda vs invito
- **Registrazione** (nuovo account + nuova azienda): usatela solo se state creando l’azienda da zero.  
- Se vi hanno **invitato** per email: aprite il **link nell’invito** (non la registrazione generica) e completate i dati richiesti. Il **cellulare** lo scrivete voi (non arriva già compilato dall’invito). Dettaglio inviti/ruoli nella guida **Manodopera** (manager).
- Se l’invito non va a buon fine compare un messaggio: «Token invalido o già utilizzato.» (link già usato o annullato), «Token scaduto. Contatta l'amministratore per un nuovo invito.», «L'email dell'account non corrisponde all'invito.» (usate l’email a cui è arrivato l’invito) oppure «Appartieni già a questa azienda» (siete già dentro: fate semplicemente il login). Negli altri casi chiedete a chi vi ha invitato un **nuovo invito**.

### Più aziende
Se il vostro utente appartiene a più aziende, lavorate sempre su **un’azienda alla volta** e sceglietela **prima** di cercare dati o inserire informazioni.

- **Al login** compare la finestra **Seleziona Azienda** («Hai accesso a più aziende. Scegli quale vuoi utilizzare:»): per ogni azienda vedete nome, eventuale etichetta **Predefinito**, **ruoli** e **stato**. Toccate quella giusta per entrare nella dashboard; **Annulla** chiude la finestra.
- **Durante il lavoro**: ingranaggio in alto a destra → **Azienda** (sotto c’è il nome di quella attuale) → si riapre **Seleziona Azienda**; dopo la scelta la pagina si ricarica con i dati dell’altra azienda. In dashboard può comparire anche il pulsante **🏢** con il nome dell’azienda: fa la stessa cosa.
- Ruoli e accesso valgono **per azienda**: potete essere manager in una e operaio in un’altra. Se in un’azienda siete stati **disattivati**, lì non potete entrare finché non vi riattivano: chiedete al **manager** di quell’azienda di riattivarvi. Se siete stati **rimossi**, serve un nuovo invito. Le altre aziende restano.
- Se siete stati invitati in una seconda azienda con lo **stesso account**, dopo aver aperto il link d’invito le aziende compaiono **tutte** in **Seleziona Azienda**.

### Account in Impostazioni
Da loggati, in **Impostazioni**: nome/cognome/telefono, **Cambio password**, **Notifiche**.

---

## Abbonamento e piani

Nella pagina **Abbonamento** (ingranaggio in alto a destra → **Abbonamento**) vedi il **piano corrente** e i **moduli** che potete attivare.

### Piano gratuito (Free)

- Di solito **limiti** su terreni (es. massimo 5) e attività al mese (es. 30).
- **Nessun modulo** opzionale **acquistabile** finché non passate al piano Base.
- La **prova gratuita di 30 giorni** è disponibile **solo con il piano Base**, dalla pagina **Abbonamento**: si prova **un modulo alla volta** e **una sola volta per ciascun modulo** (senza carta). Se un modulo è già in prova leggete «Puoi avere un solo modulo in prova alla volta. Attendi la scadenza o attiva l'abbonamento.»; se quel modulo l’avete già provato, «Hai già usato la prova gratuita per questo modulo.» e resta solo l’attivazione a pagamento; i dati restano salvati dopo la scadenza; per continuare serve il modulo a pagamento.
- **Tony Guida solo nei primi 7 giorni** dalla registrazione (con un tetto di domande al giorno); dopo, per usarlo serve il piano Base.

### Piano Base (a pagamento)

- Terreni e attività **senza i limiti** del gratuito (secondo quanto indicato in pagina Abbonamento).
- **Tony Guida**: assistente in chat per **orientarvi** (dove andare, cosa significa un’etichetta, passi da fare). Su questo piano Tony può anche suggerire **moduli utili** per la vostra azienda, in modo non invadente.
- I **moduli verticali** (Vigneto, Frutteto, **Seminativo**, **Orticole**, Manodopera, Magazzino, Conto terzi, Parco macchine, Meteo, Vendemmia meccanica, Report, **Trattamenti**, …) si **attivano a parte**, ciascuno con il suo prezzo (o in prova 30 giorni con il piano Base, un modulo alla volta e una sola volta per modulo): ogni modulo aggiunge voci al **pannello moduli** e nuove pagine.
- Il modulo **Trattamenti** (🧪) si attiva a parte come gli altri (o in prova 30 giorni) e **non è incluso nei bundle**: aggiunge il **registro trattamenti** aziendale in dashboard, l'export Excel/PDF del registro UE/AGEA e le schede etichetta. **Senza** il modulo le concimazioni restano come sempre e i trattamenti fitosanitari restano consultabili in sola lettura. Vedi la guida modulo **Trattamenti**.
- Il **modulo Tony Avanzato** (se lo attivate) aggiunge **automazioni**: aprire pagine, compilare schede, filtrare elenchi, **fotografare bolle e fatture** (Tony legge le cifre; voi confermate e i dati scendono in magazzino). È **distinto** da Tony Guida incluso nel Base: potete usare la guida senza acquistare le automazioni.

### Cosa fare in pratica

- Avvicinati ai limiti del Free → valuta il passaggio a **Base**.
- Con il piano **Base**, in Abbonamento → **prova 30 giorni** (una sola volta per modulo) o attiva a pagamento **solo i moduli** che vi servono.
- Con il piano **Free**, se toccate un modulo in **Moduli Disponibili** leggete «La prova gratuita dei moduli è disponibile con il piano Base.»: prima serve **✨ Passa al Piano Base**.
- Un modulo **in prova** funziona come uno pagato: per esempio con **Manodopera** in prova si aprono la **home Manodopera** e **Gestione lavori** con tutte le funzioni.
- Piano e moduli si cambiano **solo** da questa pagina (pagamento online, prova, **Disattiva** / **Riattiva**), e solo da chi gestisce l’abbonamento. Il passaggio a **Base** avviene sempre con il pagamento online. Il ritorno da **Base** a **Free** non si fa dall’app: compare «Il passaggio a un piano inferiore non è ancora disponibile dall'app. Per annullare l'abbonamento contatta l'assistenza.»
- Alla **disattivazione** un modulo smette subito di funzionare; se era già pagato potete spesso **riattivarlo** fino alla data già coperta (dettaglio in pagina).
- Se attivate o spegnete **Manodopera**, aprendo **Abbonamento** i dati passano da Diario a Gestione lavori (o, allo spegnimento, tornano nel Diario come **attività modificabili**) senza perdere nulla; con lavori ancora aperti vi viene chiesta una conferma. **[Impara qui: Diario](#mini-guida-compilare-il-diario-attivita)**
- **Vendemmia meccanica** dipende da **Conto terzi**: se disattivate Conto terzi, l’app disattiva anche Vendemmia meccanica così **non la pagate più**. Per riattivare Vendemmia meccanica, **riattivate prima Conto terzi**.
- Per capire Tony (chat, voce, differenza Guida/Avanzato, documenti foto/PDF) apri la **guida modulo Tony** dalla raccolta Guide.

**Non devi capire nulla di tecnologia:** pensa al piano come al “pacchetto servizi” della tua azienda e ai moduli come optionali à la carte.

---

## Tony: l’assistente in chat

### Chi lo vede

- **Piano gratuito:** **Tony Guida** c’è **solo nei primi 7 giorni** dalla registrazione, con un massimo di domande al giorno (oltre il limite Tony risponde «Hai raggiunto il limite giornaliero di 30 domande del periodo di prova di Tony Guida. Riprova domani, oppure passa al piano Base per usare Tony senza limiti.»). Dopo i 7 giorni il pulsante chat non compare più: serve il piano **Base**.
- **Piano Base:** **Tony Guida** — spiega l’app, risponde su passi e termini, può suggerire **moduli** utili in base a come usate l’azienda (senza pressione commerciale).
- **Modulo Tony Avanzato** (attivabile in Abbonamento): aggiunge **azioni** nell’interfaccia (aprire sezioni, compilare moduli, filtrare tabelle), oltre alla guida testuale.

### Cosa puoi chiedere (esempi)

- «Dove aggiungo un terreno?» — percorsi e passi in linguaggio semplice.
- «Cosa significa questo stato?» — spiegazione di etichette in schermata.
- Con **Tony Avanzato**: «Portami al diario», «Mostrami solo i terreni in affitto» (se sei sulla lista giusta), e flussi guidati descritti nella guida Tony.

Le azioni automatiche dipendono dal **modulo Tony**, dal **ruolo** e dalla **pagina** in cui ti trovi: a volte Tony ti guida a mano invece di premere al posto tuo.

### I primi 7 giorni: Tony ti accompagna

All’**iscrizione** potete preparare l’azienda con Tony, in chat. Dopo aver creato l’account Tony propone tre domande: toccate **Sì, iniziamo** oppure **Salta tutto**.

1. **Sede legale.** Tony chiede dov’è la sede: bastano via, numero civico e comune; va bene anche solo il comune (per esempio «Faenza, RA») o una località. Se manca il numero civico Tony lo chiede una volta sola: ditelo (via e comune già detti restano, il numero si aggiunge alla via), oppure rispondete «non ce l’ho» o «dopo»; se rispondete altro, Tony tiene la sede senza numero e passa ai poderi. Quando Tony parla ad alta voce, dice la stessa frase che leggete in chat.
2. **Poderi.** Sono facoltativi: dite come li chiamate, oppure che non ne avete.
3. **Terreni.** Per ogni terreno dite nome, ettari e coltura (per esempio «Vigna Alta, 3 ettari di sangiovese»). Tony conferma ogni terreno ripetendo nome, ettari e coltura e quanti terreni avete su cinque, poi chiede se ne avete altri. Se dite una varietà d’uva (Trebbiano, Sangiovese, Albana, Lambrusco…), Tony la scrive come coltura a sé, non come «Vite da Vino»; «uva», «vite» e «vigna» restano Vite da Vino.
4. **Riepilogo «Confermi?».** Si apre al quinto terreno, quando dite «no», «basta» o «riepilogo», oppure con **Vedi il riepilogo**. Dal riepilogo, con **Torna alla chat**, Tony riprende dalla domanda sui poderi. Qui controllate e correggete tutto (per la sede serve almeno il **Comune**) e salvate con **Sì, salva**: solo allora sede, poderi e terreni entrano in azienda.

Con **Dopo** saltate una domanda. Se la voce di Tony è accesa, Tony legge anche le risposte; con la voce spenta compare **▶ Ascolta**. Il microfono scrive la frase nel campo: controllatela e premete **Invia**. Il riepilogo si conferma solo toccando **Sì, salva**, non a voce.

Fino al salvataggio i dati restano una bozza sul dispositivo: la sola registrazione crea l’account e l’azienda, non i terreni, e se non finite la bozza sparisce dopo qualche ora. Sul piano gratuito al massimo **5 terreni** (il **+** del riepilogo si spegne a 5).

Se avete preparato l’azienda insieme a Tony al momento dell’iscrizione, nei **primi 7 giorni** Tony si apre da solo, **una volta sola**, dopo il primo accesso (manager e amministratore; non nella schermata in campo di operaio e caposquadra) e scrive: «Ciao …! Per 7 giorni ti guido dentro l’app, a passi brevi. Usa la graffetta in alto a sinistra per aprire i moduli.» Se manca ancora il pin della sede aggiunge «(il pin della sede manca ancora: lo metti in Impostazioni, con l’ingranaggio in alto a destra)». Su telefono il pannello si apre senza far salire la tastiera.

Il messaggio è solo testo: **non ci sono pulsanti** né «Chiudi percorso», e nei giorni seguenti Tony non ripropone il saluto. Su un altro telefono o computer Tony può salutarti di nuovo. Per muoverti usa la **graffetta in alto a sinistra** (Terreni, Diario attività o Gestione lavori, secondo i moduli attivi) e l’**ingranaggio in alto a destra** per **Impostazioni**, dove si mette il pin della sede. Se ti serve, chiedi a Tony: ti spiega dove andare.

### Salutare Tony quando hai finito

Quando hai finito puoi salutare Tony con una frase breve, per esempio «grazie», «a posto così», «basta così», «a dopo» o «buon lavoro»: Tony risponde «Va bene, a presto!» e, se stavi parlando a voce con il microfono sempre acceso, lo spegne. «Ciao» da solo chiude solo se Tony ti ha già risposto (all’inizio vale come saluto). Una frase che contiene anche una domanda o una richiesta («grazie, mi apri i terreni?») non chiude: Tony risponde alla richiesta.

Per **voce**, **briefing in dashboard**, **esempi completi** e **operaio/caposquadra**, apri la documentazione del **modulo Tony** dal pulsante **Guide** (stesso stile delle guide Magazzino, Manodopera, Conto terzi).

---

## Guida scritta nell’app

Dal pulsante **Guide** nella dashboard apri la documentazione nel browser: puoi leggere queste stesse cose con **caratteri e impostazione** pensati per lo schermo.

---

## Se qualcosa non torna

1. Controlla **azienda selezionata** e **ruolo**.
2. Verifica se il **modulo** necessario è attivo (altrimenti la funzione non sarà in dashboard).
3. Rileggi il messaggio in schermata: spesso spiega già perché un pulsante non c’è.

---

## Dove approfondire dopo

Quando attivate un modulo (vigneto, manodopera, magazzino, …), aprite la **guida dedicata a quel modulo**: lì troverete i passaggi per le funzioni nuove che compariranno in dashboard e nei menu.

---

## Mini-guida vendite ed entrate

**Vendite ed entrate** è la sezione per registrare ricavi e uscite finanziarie. Accesso dalla dashboard: **Amministrazione** (hamburger in alto a sinistra) → **Vendite ed entrate**.

### Cos'è

Registra:
- **Entrate** da vendite: prodotto venduto, acquirente, data, quantità, prezzo, IVA, acconto
- **Consegne**: conferimento in cooperativa o conferimento a terzi (es. frantoi), quantità senza prezzo finale (si registra l'importo completo quando arrivano i dati definitivi o il preventivo)
- **Preventivi** di **Conto terzi**: registrazione servizio da fatturare a clienti CT

### Come funziona

1. Dall'elenco, **+ Nuova entrata** apre il form.
2. **Tipo**: Entrata, Conferimento o Consegna. Cambiando tipo, i campi variano: Consegna non ha il prezzo completo al momento della registrazione; Conferimento suggerisce la cooperativa come destinatario. Preventivi per CT si registrano insieme al preventivo nella scheda cliente CT.
3. **Prodotto venduto**: scegli dalla tendina o inserisci nuovo.
4. **Acquirente**: nome azienda o cooperativa. Conferimenti suggeriscono la cooperativa dell'azienda se presente in Impostazioni.
5. **Coltura**: facoltativa, utile per collegare l'entrata a un terreno specifico.
6. **Data**, **Quantità** e **Unità di misura**.
7. **Prezzo unitario** e **Importo totale**: l'app calcola l'importo moltiplicando prezzo per quantità. Se modifichi l'importo manualmente, il prezzo unitario si ricalcola.
8. **IVA**: aliquota in % (es. 22, 10, 4). L'app legge le aliquote da Impostazioni / IVA. Per **Consegna o Conferimento** senza prezzo finale, lascia vuota l'IVA; quando arriva il dato definitivo, modifica l'entrata e aggiungi prezzo e IVA.
9. **Acconto** (facoltativo): importo anticipato dal cliente.
10. **Note** (facoltativo).
11. **Salva**.

### Aliquota IVA manuale

Quando cambi **Tipo**, **Coltura** o **Prodotto**, l'app suggerisce l'IVA da Impostazioni ma **non sovrascrive** un'aliquota già inserita manualmente. Se riapri il modulo dopo aver salvato, l'aliquota resta quella salvata finché non la modifichi tu.

### Dati vecchi formato euro

Dati importati prima dell'introduzione della tendina Unità di misura potrebbero avere '€' come unità: l'app li legge e li mostra senza errori; non serve correggerli se sono corretti.

### Tony e acconto

Tony può aiutarti a registrare una vendita con acconto: «registra una vendita di vino, 100 litri a 2 euro al litro, acconto 50 euro». Tony compila il form e lo salva.

---

## Mini-guida IVA nelle impostazioni

**IVA** si gestisce in **Impostazioni** → sezione IVA. L'accesso richiede ruolo manager o amministratore.

### Cosa vedi

La pagina principale mostra il **Regime IVA** dell'azienda:
- **Ordinario**: aliquote IVA standard (22%, 10%, 4%…) e necessità di emissione fatture con rivalsa.
- **Speciale agricolo (l'art. 34)**: regime di esonero con compensazione agricola (aliquote ridotte e applicazione della rivalsa IVA semplificata).

### Tabelle aliquote e compensazione

Per aprire le **tabelle delle aliquote** e **compensazione**, tocca l'**icona ingranaggio** (⚙️) nella sezione IVA. Le tabelle sono accessibili anche da telefono:
- **Aliquote IVA**: elenco delle aliquote applicabili per prodotto/servizio (es. Vino 10%, Olio 10%, Uva da tavola 10%, Servizi 22%).
- **Compensazione agricola**: percentuali di compensazione per regime speciale, applicate automaticamente nelle fatture emesse.

### Modificare il regime

Per cambiare regime (da Ordinario a Speciale o viceversa), usa il pulsante **Cambia regime** nella pagina principale. La modifica richiede conferma esplicita.

### Uso nelle Vendite ed entrate

Le aliquote salvate qui sono quelle suggerite nel form di **Vendite ed entrate** quando scegli un prodotto o una coltura. Puoi comunque inserire un'aliquota manuale diversa per singola entrata.


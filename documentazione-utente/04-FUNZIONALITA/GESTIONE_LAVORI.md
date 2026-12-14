# 📋 Guida Funzionalità – Gestione Lavori

Gestisci l’intero ciclo di vita dei lavori: pianificazione, assegnazione, avanzamento e completamento.

---

## 🎯 Obiettivi

- Pianificare lavori per terreni e colture specifiche
- Assegnare incarichi a capisquadra o operai autonomi
- Tracciare avanzamento e zone lavorate
- Collegare macchine e attrezzi

---

## 👥 Ruoli richiesti

- **Manager** (pieno accesso)
- **Amministratore** (se modulo Manodopera attivo)

---

## 🧭 Percorso

1. Dashboard → sezione **Gestione Manodopera**
2. Click su **Gestione Lavori**

---

## ➕ Creare un lavoro

1. Click **Nuovo Lavoro**
2. Compila i campi principali:
   - **Nome lavoro**
   - **Terreno** (solo terreni con mappa inclusa)
   - **Tipo lavoro** (dalla struttura gerarchica categorie)
   - **Data inizio** e **Durata prevista**
   - **Note** (es. obiettivi specifici)
3. Assegnazione:
   - **A caposquadra** → il caposquadra coordina la squadra
   - **Diretta a operaio** → lavoro autonomo, ideale per trattoristi
   - **Squadra** (opzionale): seleziona la squadra preconfigurata
4. Macchine (opzionale):
   - Seleziona **Trattore** e **Attrezzo** compatibili
5. Salva

📌 Il sistema imposta automaticamente lo stato **“Pianificato”**.

---

## ✏️ Modificare un lavoro

1. Apri il lavoro dalla lista
2. Clicca **Modifica**
3. Aggiorna campi necessari (assegnatari, date, note, macchine)
4. Salva

⚠️ Se cambi caposquadra/operai, avvisa la squadra: eventuali comunicazioni rapide non si aggiornano automaticamente.

---

## 🔄 Stati lavoro

| Stato | Descrizione | Come si imposta |
| --- | --- | --- |
| Pianificato | Lavoro creato, non assegnato | Creazione |
| Assegnato | Assegnato a caposquadra/operaio | Salvataggio con assegnazione |
| In corso | Lavoro iniziato | Caposquadra → “Inizia lavoro” |
| Completato | Attività finite | Caposquadra/Manager → “Completa lavoro” |
| Approvato | Validato dal Manager | Manager → “Approva lavoro” |
| Sospeso | Lavoro fermato per guasto o altro motivo; si può creare una **ripresa** | Manager → **⏳ Sospendi** (o Modifica con stato Sospeso); Caposquadra → **Sospendi lavoro**; Manager → **Crea ripresa** |
| Rinviato | Lavoro rimandato per **maltempo**; si può creare una **ripresa** | Manager → **🌧️ Rinvia**; Manager → **Crea ripresa** |
| Sospeso per assenza | Manca un operaio della squadra; serve un **sostituto** o il ripristino | Manager → **Conferma e sospendi** / **⏸️ Sospeso per assenza**; poi **Assegna sostituto** |

### ⏸️ Sospensione e ripresa

- Il **Manager**, in **Gestione Lavori**, su un lavoro **Assegnato** o **In corso** usa **⏳ Sospendi** (motivo **Guasto** o **Altro**, nota obbligatoria solo per Altro) oppure **🌧️ Rinvia** (solo **Maltempo**), con **data di ripresa** facoltativa. Con la data il lavoro di ripresa viene creato subito; senza data il lavoro resta **Sospeso** o **Rinviato** e la ripresa si crea dopo con **Crea ripresa**.
- Il **caposquadra** può **sospendere** un lavoro **Assegnato** o **In corso** con **Sospendi lavoro**, scrivendo il motivo a testo libero. Il lavoro passa allo stato **Sospeso**.
- La sospensione operativa è diversa dalla **sospensione per assenza** (manca un operaio della squadra): in quel caso il Manager conferma l’assenza con **Conferma e sospendi** scegliendo quali lavori del giorno fermare (il lavoro autonomo dell’assente è già spuntato, quelli di squadra no e proseguono senza chi manca) oppure usa **⏸️ Sospeso per assenza** sul singolo lavoro, e poi assegna un sostituto o ripristina il lavoro, senza creare una ripresa.
- Il **Manager**, in **Gestione Lavori**, può creare un **nuovo lavoro di ripresa** collegato al lavoro sospeso tramite il pulsante **Crea ripresa**. Si apre una finestra in cui scegliere la **data di inizio** del nuovo lavoro (non è impostata automaticamente sul solo “oggi”): vengono copiati terreno, tipo lavoro e assegnazione; il nuovo lavoro è in stato **Assegnato** e collegato al precedente per tracciabilità.
- Quando il **lavoro di ripresa** viene **completato e approvato** dal Manager (approvazione **non parziale**), il sistema **chiude automaticamente** anche il lavoro **sospeso** originale, impostandolo a **Completato**. In lista compare il collegamento tramite la ripresa approvata.
- Ricaricando **Gestione Lavori**, eventuali catene già completate ma non allineate vengono **riparate automaticamente** (allineamento retroattivo).
- Se in console compare un avviso di **skip** su una ripresa il cui lavoro sospeso originale **non esiste più** nel database (documento eliminato), il messaggio è atteso: non indica un errore sulla catena appena chiusa.

---

## 🗺️ Tracciamento zone lavorate

- Sui lavori di **squadra** le zone le segna il **caposquadra** (si fa dire dagli operai dove hanno lavorato); sui lavori **autonomi** l’operaio assegnato
- Ogni poligono indica una zona completata
- I dati vengono mostrati sulla **Mappa Aziendale** per distinguere superfici lavorate/restanti
- La percentuale di avanzamento è la superficie coperta dall’unione delle zone sul terreno: le aree chiuse che si sovrappongono contano una volta sola, i tratti aperti (con la larghezza) si sommano, mai oltre il 100%
- Le zone segnate in passato dagli operai contano ancora (si leggono tutte); dato che ora l’area lavorata è l’unione delle zone ritagliata sul terreno, il numero può cambiare un poco rispetto a prima
- Un lavoro completato senza nessuna zona mostra **✅ Completato (nessuna zona tracciata)** al posto della percentuale

---

## 🕒 Avanzamento & Diario da Lavori

- Ogni lavoro “In corso” appare nella sezione **Diario da Lavori**
- Le ore validate generano automaticamente attività giornaliere con:
  - Data
  - Terreno
  - Tipo lavoro
  - Ore totali e operai coinvolti
- Il Manager può filtrare per periodo e terreno

---

## 💬 Comunicazioni e squadra

- In caso di lavori di squadra, il caposquadra può inviare **Comunicazioni di Ritrovo**
- Gli operai ricevono notifiche nella loro dashboard e devono confermare
- I contatti squadra (email/cellulare) sono sempre accessibili

---

## 🧮 Integrazione con altre sezioni

- **Segnatura ore**: gli operai associano ogni ora a un lavoro → fondamentali per avanzamento e compensi
- **Calcolo compensi**: usa le ore validate per calcolare il costo lavoro per operaio
- **Parco macchine**: aggiorna automaticamente ore macchine e segnala guasti
- **Statistiche**: riepiloga lavori attivi/pianificati/completati e superficie lavorata

---

## ✅ Checklist Manager

- [ ] Terreno e tipo lavoro corretti
- [ ] Assegnazione confermata
- [ ] Durata realistica
- [ ] Trattori/attrezzi disponibili
- [ ] Comunicazione inviata alla squadra
- [ ] Monitoraggio ore e zone giornaliero

---

## 🆘 Problemi frequenti

| Sintomo | Possibile causa | Soluzione |
| --- | --- | --- |
| Lavoro non visibile al caposquadra | Assegnazione mancante | Modifica lavoro e assegna |
| Percentuale completamento errata | Zone non tracciate | Disegna poligoni aggiornati |
| Macchina bloccata “in uso” | Lavoro non completato | Completa lavoro o libera macchine in Gestione Lavori |
| Lavoro sospeso resta sospeso dopo ripresa completata | Ripresa approvata prima del fix, o origine eliminata | Ricarica Gestione Lavori (repair automatico); se persiste, verifica che esista ancora il documento sospeso collegato |

---

Hai bisogno di approfondire? Consulta le guide caposquadra/operaio o la [FAQ](../02-FAQ.md).


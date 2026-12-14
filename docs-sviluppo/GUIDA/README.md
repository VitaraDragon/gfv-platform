# GUIDA GFV Platform

Documentazione divisa per **ambito** e per **pubblico**:

- **`utente/`** — linguaggio semplice, passi pratici, nessun dettaglio tecnico.
- **`tony/`** — riferimento tecnico per l’assistente (path, moduli, integrazioni).

## Struttura

| Cartella | Contenuto |
|----------|-----------|
| `CORE/` | App base senza moduli opzionali attivi |
| `PARCO_MACCHINE/` | Modulo Parco Macchine (trattori, attrezzi, flotta, scadenze, guasti, legame Diario) |
| `VIGNETO/` | Modulo Vigneto (dashboard, anagrafica vigneti, registri, statistiche, pianificazione) |
| `FRUTTETO/` | Modulo Frutteto (dashboard, anagrafica frutteti, registri, raccolta, statistiche; strumenti impianto condivisi con Vigneto) |
| `MAGAZZINO/` | Modulo Magazzino (home, prodotti, movimenti, tracciabilità consumi, sotto scorta; legami Vigneto/Frutteto dove abilitati) |
| `MANODOPERA/` | Manodopera: guide utente per ruolo (`guida-manager`, `guida-caposquadra`, `guida-operaio`) + indice; versione mobile campo; pagine admin |
| `CONTO_TERZI/` | Conto Terzi: clienti esterni, terreni clienti, mappa, tariffe, preventivi (bozza–invio–accettazione–pianifica lavoro), legame con Gestione lavori e Diario |
| `METEO/` | Meteo sede (piano Base) e modulo Meteo (mappa campi, alert, previsioni per terreno; legame dashboard, Terreni, Tony briefing) |
| `SEMINATIVO/` | Seminativo: campagne annuali (terreno + coltura + varietà + anno), semina, lavorazioni terreno, trattamenti, concimazioni, raccolta/mietitura, piano colturale, statistiche |
| `ORTICOLE/` | Orticole: campagne a pieno campo (terreno + coltura + varietà + annata + ciclo 1/2), semina e trapianto, lavorazioni, irrigazione, trattamenti (registro privato), concimazioni, raccolta, statistiche. |
| `TRATTAMENTI/` | Modulo Trattamenti (attivabile da Abbonamento): registro trattamenti aziendale, campi UE 2023/564 e AGEA, patentino, export Excel/PDF, schede etichetta; comportamento senza modulo (storico in sola lettura, «Prodotti usati») |
| `TONY/` | Modulo Tony (Tony Avanzato): assistente in chat, widget, voce, differenza tra guida e automazioni, piani, profilo campo, briefing dashboard |
| `INTERSEZIONI/` | Flussi che attraversano più moduli |
| Altri ambiti | Da compilare modulo per modulo dove manca ancora una cartella `GUIDA/<MODULO>/` |

## Allineamento codice

La fonte di verità resta il **codice**. Questa cartella va aggiornata quando cambiano schermate o permessi.

## Tony

In runtime, `core/services/tony-service.js` concatena in ordine: **`CORE/utente/guida.md`**, **`CORE/tony/guida-tecnica.md`**, **`TONY/utente/guida.md`** (modulo Tony — uso assistente), **`TONY/tony/guida-tecnica.md`**, poi **intersezioni**, poi altri moduli in **`GUIDA/`** ( **`PARCO_MACCHINE`**, **`VIGNETO`**, **`FRUTTETO`**, **`MAGAZZINO`**, **`MANODOPERA`**, **`CONTO_TERZI`**, **`METEO`**, **`SEMINATIVO`**: `utente` + `tony`), infine **legacy** `guida-app/moduli/`. **`TRATTAMENTI`** (`utente` + `tony`, sintesi `guida_sintesi_trattamenti`) è documentata in repo ma **non è ancora** in `GUIDA_LOAD_ENTRIES` di `tony-service.js` (da aggiungere con una modifica di codice dedicata). **Riassunti:** `guida_sintesi` (Core), `guida_sintesi_parco_macchine`, `guida_sintesi_vigneto`, `guida_sintesi_frutteto`, `guida_sintesi_magazzino`, `guida_sintesi_manodopera`, `guida_sintesi_conto_terzi`, **`guida_sintesi_meteo`**, **`guida_sintesi_seminativo`**, **`guida_sintesi_tony`** (modulo Tony) — dedup primo turno vs `guida_app` (vedi `tony-service.js`).

## Deploy

Copia speculare sotto [`core/GUIDA/README.md`](../../core/GUIDA/README.md) per il caricamento via HTTP nelle pagine standalone (stesso principio della precedente `guida-app`).

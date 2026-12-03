# Statistiche core — guida tecnica Tony

Path: `core/statistiche-standalone.html`. Accesso: menu moduli → Statistiche.

**Anno solare** (1 gen - 31 dic), nessun confronto tra anni, nessuna annata agraria (solo Report Economici). Blocchi per modulo attivo (`hasModuleAccess`): Manodopera, Conto terzi, Magazzino, Vigneto, Frutteto, Seminativo, Orticole. Ogni blocco: numeri reali, conteggi allineati Economici (`statistiche-controller.js`).

**Ore validate**: solo con `data` dell'ora nel periodo (`validatedHours` nei servizi lavori modulo). **Ettari**: terreni aziendali attivi (no archiviati `isTerrenoArchiviato`, no clienti CT `clienteId`). **Niente doppio conteggio**: Diario storico con Manodopera, ore macchina da lavori strutturati.

**Senza Report**: blocchi visibili, CTA «Vuoi analisi complette? → Abbonamento» (link `/core/admin/abbonamento.html`), mancano costi/€/margini/export (solo Report). Filtri: anno, Non specificato, archiviati, date gg/mm/aaaa. Ingresso unico: `statistiche-standalone` (nessuna pagina statistiche separata per modulo).

Servizi: `core/services/statistiche-*.js`, controller `core/js/statistiche-controller.js`. Tony: contesto base, non automazioni su statistiche senza Report attivo.

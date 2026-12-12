# Statistiche core — guida tecnica Tony

Path: `core/statistiche-standalone.html`. Accesso: menu moduli → Statistiche.

**Periodo** come nei Report (`core/js/statistiche-periodo.js`, pageId `statistiche`): annata agraria (quella di apertura), campagna, anno solare, intervallo. Stessa barra, stesso stato e stessa chiave sul dispositivo dei Report. All’apertura il riquadro generale non mostra più tutto lo storico. Nessun confronto tra periodi. Blocchi per modulo attivo (`hasModuleAccess`): Manodopera, Conto terzi, Magazzino, Vigneto, Frutteto, Seminativo, Orticole. Ogni blocco: numeri reali, conteggi allineati Economici (`statistiche-controller.js`). I link «apri Report» portano lo stesso periodo.

**Ore validate**: solo con `data` dell'ora nel periodo (`validatedHours` nei servizi lavori modulo). **Ettari**: terreni aziendali attivi (no archiviati `isTerrenoArchiviato`, no clienti CT `clienteId`). **Niente doppio conteggio**: Diario storico con Manodopera, ore macchina da lavori strutturati.

**Senza Report**: blocchi visibili, CTA «Vuoi analisi complette? → Abbonamento» (link `/core/admin/abbonamento.html`), mancano costi/€/margini/export (solo Report). Filtri: periodo (pageId `statistiche`), terreno, tipo lavoro; **Reset** non tocca il periodo. Date gg/mm/aaaa. Ingresso unico: `statistiche-standalone` (nessuna pagina statistiche separata per modulo).

Servizi: `core/services/statistiche-*.js`, controller `core/js/statistiche-controller.js`. Tony: contesto base, non automazioni su statistiche senza Report attivo.

# Cambio coltura — guida tecnica Tony

**Comportamento attuale (codice):** dialogo **Cambio coltura** (`showConfirmDialog`, bottoni **Continua** / **Annulla`) se cambia la **famiglia** di coltura e almeno un lato è vigneto, frutteto o orticole (`cambioCategoriaColtura` in `shared/js/effetti-salvataggio-terreno.js`). Due ortive (stessa famiglia) = nessun dialogo e nessuna chiusura automatica.

Con **Continua** (`preparaEffettiSalvataggioTerreno` / `core/js/terreni-events.js`): salva il terreno; chiude i lavori aperti (stato ≠ `completato` e ≠ `annullato`) via `payloadChiusuraLavoroCambioColtura` → `completato` se avanzamento/ore, altrimenti `annullato` con `motivoChiusura: 'cambio_coltura'` / `chiusoPerCambioColtura`; libera macchine (`liberaMacchineDaLavoro`); chiude impianti vigneto/frutteto aperti (`statoImpianto: 'chiuso'`, `motivoChiusura: 'cambio_coltura'`). **Le campagne orticole non si chiudono** (si leggono i `seminativi` solo per allineare la superficie). **Annulla**: `procedi: false`, nessun salvataggio.

Path: `core/js/terreni-events.js` (~378-479), `shared/js/effetti-salvataggio-terreno.js`, `shared/js/storico-sola-lettura.js`, `shared/js/coltura-terreno.js` (`famigliaColtura`).

Guida utente: `GUIDA/CORE/utente/guida.md`, sintesi CORE; anche VIGNETO / FRUTTETO / ORTICOLE.

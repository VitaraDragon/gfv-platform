# Cambio coltura — guida tecnica Tony

**Decisione 3 dic 2026 (Pier)**: lavori aperti vanno chiusi prima del cambio coltura. Dialogo **Cambio coltura** (bottoni Continua / Annulla) elenca lavori aperti; con Continua chiude lavori (sola lettura, libera macchine), chiude impianti vigneto/frutteto, campagne seminativo/orticole. Annulla non salva.

Path: `core/js/terreni-events.js`, `shared/js/effetti-salvataggio-terreno.js`. Controller terreni pre-save check.

**Stato codice develop 3 dic 2026**: se il controllo per Orticole non è implementato, annotare in guida tecnica **«difetto in attesa PR»** senza toccare il codice. L'utente sa che il comportamento descritto è quello previsto. Regole attuali in guida utente: rr.31 CORE, r.11 sintesi, rr.307-309 tecnica.

Collega a VIGNETO, FRUTTETO, SEMINATIVO, ORTICOLE, CORE.

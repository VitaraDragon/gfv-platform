/**
 * Registro delle sorgenti della scheda etichetta. Stessa interfaccia per tutte:
 * `id`, `disponibile()`, `leggiScheda(numero, ctx)` → contratto oppure null.
 * L'ordine di risoluzione è configurabile. Una sorgente che fallisce non blocca le altre.
 *
 * Piano B — fornitore esterno: implementare `traduci(numero, ctx)` che restituisce
 * i campi strutturati (o già il contratto) e passare `{ attiva: true, traduci }` a
 * `creaSorgenteFornitoreEsterno`. Poi registrare la sorgente nell'ordine.
 * Non si toccano registro, semaforo o export: consumano il contratto
 * (o la proiezione 1.1), mai il formato del fornitore.
 * @module shared/js/scheda-etichetta-sorgenti
 */

import { caricaSchedaEtichetta } from './registro-trattamenti-etichetta.js';
import {
  SCHEMA_SCHEDA_ETICHETTA,
  normalizzaInserimentoAzienda,
  normalizzaSchedaEtichetta
} from './scheda-etichetta-contratto.js';

export const ID_OPENDATA_MINISTERO = 'opendata_ministero';
export const ID_ETICHETTA_AZIENDA = 'etichetta_azienda';
export const ID_FORNITORE_ESTERNO = 'fornitore_esterno';

/**
 * Banca dati condivisa tra aziende: spenta.
 * Nessuna collezione globale viene letta o scritta.
 */
export const CONDIVISIONE_ETICHETTE_TRA_AZIENDE_ATTIVA = false;

/**
 * Scrittura sulla collezione privata consentita dalle rules.
 * Questa funzione non scrive: il flag dice ai chiamanti che la regola c'è.
 * La condivisione tra aziende resta spenta.
 */
export const SCRITTURA_SCHEDE_ETICHETTA_PUBBLICATA = true;

export const PERCORSO_COLLEZIONE_PRIVATA = 'tenants/{tenantId}/schedeEtichetta/{schedaId}';

/**
 * Stesso testo di `firestore.rules`. Non è ancora pubblicata su Firebase: il deploy rules è dopo il merge.
 * Storage: nessun file. Il PDF non si conserva.
 */
export const REGOLA_FIRESTORE_SCHEDE_ETICHETTA_PROPOSTA = [
  'match /tenants/{tenantId}/schedeEtichetta/{schedaId} {',
  '  allow read: if isAuthenticated() && belongsToTenant(tenantId);',
  '  allow create, update, delete: if isAuthenticated() && belongsToTenant(tenantId) && isManagerOrAdmin(tenantId);',
  '}'
].join('\n');

/** Prima la scheda confermata dall'azienda, poi gli open data, poi il fornitore (spento). */
export const ORDINE_SORGENTI_DEFAULT = Object.freeze([
  ID_ETICHETTA_AZIENDA,
  ID_OPENDATA_MINISTERO,
  ID_FORNITORE_ESTERNO
]);

export const ETICHETTE_SORGENTE = Object.freeze({
  [ID_OPENDATA_MINISTERO]: 'Open data del Ministero',
  [ID_ETICHETTA_AZIENDA]: "Scheda dell'azienda",
  [ID_FORNITORE_ESTERNO]: 'Fornitore esterno'
});

function messaggioErrore(err) {
  return err && err.message ? String(err.message) : 'errore';
}

function prendi(registro, id) {
  if (!registro) return null;
  if (typeof registro.get === 'function') return registro.get(id) || null;
  return registro[id] || null;
}

/**
 * Open data già in `shared/data/fitofarmaci-etichette/per-registrazione/`.
 * @param {{ carica?: typeof caricaSchedaEtichetta }} [deps]
 */
export function creaSorgenteOpenData(deps = {}) {
  const carica = deps && typeof deps.carica === 'function' ? deps.carica : caricaSchedaEtichetta;
  return {
    id: ID_OPENDATA_MINISTERO,
    disponibile() {
      return true;
    },
    async leggiScheda(numero, ctx) {
      const raw = await carica(numero, (ctx && ctx.fetchOpzioni) || {});
      if (!raw) return null;
      const esito = normalizzaSchedaEtichetta(raw, {
        sorgente: ID_OPENDATA_MINISTERO,
        lettaIl: ctx && ctx.lettaIl
      });
      return esito.ok ? esito.scheda : null;
    }
  };
}

/**
 * Schede private dell'azienda. Senza un lettore iniettato non tocca Firestore:
 * la regola non è pubblicata. Il lettore, se c'è, riceve solo il numero e il contesto.
 * @param {{ leggi?: (numero: string, ctx?: object) => Promise<object|null> }} [deps]
 */
export function creaSorgenteEtichettaAzienda(deps = {}) {
  const leggi = deps && typeof deps.leggi === 'function' ? deps.leggi : null;
  return {
    id: ID_ETICHETTA_AZIENDA,
    disponibile() {
      return true;
    },
    async leggiScheda(numero, ctx) {
      if (CONDIVISIONE_ETICHETTE_TRA_AZIENDE_ATTIVA) {
        throw new Error('Condivisione tra aziende spenta');
      }
      if (!leggi) return null;
      const raw = await leggi(numero, ctx);
      if (!raw) return null;
      if (raw.schema === SCHEMA_SCHEDA_ETICHETTA && raw.sorgente === ID_ETICHETTA_AZIENDA) {
        const gia = normalizzaSchedaEtichetta(raw, {
          sorgente: ID_ETICHETTA_AZIENDA,
          lettaIl: raw.lettaIl || (ctx && ctx.lettaIl),
          confermataDallAzienda: true
        });
        return gia.ok ? gia.scheda : null;
      }
      const esito = normalizzaInserimentoAzienda(raw, { lettaIl: ctx && ctx.lettaIl });
      return esito.ok ? esito.scheda : null;
    }
  };
}

/**
 * Piano B. Spenta finché non si passa `attiva: true` e `traduci`.
 * `traduci` restituisce il formato del fornitore; qui diventa il contratto.
 * @param {{ attiva?: boolean, traduci?: (numero: string, ctx?: object) => Promise<object|null> }} [deps]
 */
export function creaSorgenteFornitoreEsterno(deps = {}) {
  const attiva = !!(deps && deps.attiva === true);
  const traduci = deps && typeof deps.traduci === 'function' ? deps.traduci : null;
  return {
    id: ID_FORNITORE_ESTERNO,
    disponibile() {
      return attiva && typeof traduci === 'function';
    },
    async leggiScheda(numero, ctx) {
      if (!attiva || !traduci) return null;
      const raw = await traduci(numero, ctx);
      if (!raw) return null;
      const esito = normalizzaSchedaEtichetta(raw, {
        sorgente: ID_FORNITORE_ESTERNO,
        lettaIl: ctx && ctx.lettaIl,
        confermataDallAzienda: false
      });
      return esito.ok ? esito.scheda : null;
    }
  };
}

/**
 * @param {{ azienda?: object, opendata?: object, fornitore?: object }} [deps]
 * @returns {Map<string, { id: string, disponibile: Function, leggiScheda: Function }>}
 */
export function registroSorgentiPredefinito(deps = {}) {
  const opzioni = deps || {};
  const mappa = new Map();
  mappa.set(ID_ETICHETTA_AZIENDA, creaSorgenteEtichettaAzienda(opzioni.azienda || {}));
  mappa.set(ID_OPENDATA_MINISTERO, creaSorgenteOpenData(opzioni.opendata || {}));
  mappa.set(ID_FORNITORE_ESTERNO, creaSorgenteFornitoreEsterno(opzioni.fornitore || {}));
  return mappa;
}

/**
 * Aggiunge una sorgente senza cambiare il contratto. L'ordine si estende in coda se l'id è nuovo.
 * @param {Map<string, object>} registro
 * @param {{ id: string, disponibile: Function, leggiScheda: Function }} sorgente
 * @param {string[]} [ordine]
 */
export function registraSorgente(registro, sorgente, ordine) {
  const next = new Map(registro || []);
  if (sorgente && sorgente.id) next.set(sorgente.id, sorgente);
  const base = Array.isArray(ordine) ? ordine.slice() : ORDINE_SORGENTI_DEFAULT.slice();
  if (sorgente && sorgente.id && !base.includes(sorgente.id)) base.push(sorgente.id);
  return { registro: next, ordine: base };
}

/**
 * @param {string} numero
 * @param {{ ordine?: string[], registro?: Map<string, object>, lettaIl?: string }} [opzioni]
 * @returns {Promise<{ scheda: object|null, errori: { id: string, messaggio: string }[] }>}
 */
export async function risolviSchedaEtichetta(numero, opzioni = {}) {
  const opts = opzioni || {};
  const ordine = Array.isArray(opts.ordine) && opts.ordine.length
    ? opts.ordine
    : ORDINE_SORGENTI_DEFAULT;
  const registro = opts.registro || registroSorgentiPredefinito(opts.deps || {});
  const errori = [];
  for (const id of ordine) {
    const sorgente = prendi(registro, id);
    if (!sorgente || typeof sorgente.disponibile !== 'function' || typeof sorgente.leggiScheda !== 'function') {
      continue;
    }
    let attiva = false;
    try {
      attiva = sorgente.disponibile(opts) === true;
    } catch (err) {
      errori.push({ id, messaggio: messaggioErrore(err) });
      continue;
    }
    if (!attiva) continue;
    try {
      const scheda = await sorgente.leggiScheda(numero, opts);
      if (scheda) return { scheda, errori };
    } catch (err) {
      errori.push({ id, messaggio: messaggioErrore(err) });
    }
  }
  return { scheda: null, errori };
}

/**
 * Nessuna lettura e nessuna scrittura partono da qui.
 * Collezione globale o condivisa: rifiutata. Questa funzione non esegue la lettura.
 * @param {string} percorso
 * @returns {{ eseguita: false, motivo: string, collezione?: string }}
 */
export function accessoCollezioneEtichette(percorso) {
  const p = String(percorso || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const privata = /^tenants\/[^/]+\/schedeEtichetta(\/[^/]+)?$/.test(p);
  if (CONDIVISIONE_ETICHETTE_TRA_AZIENDE_ATTIVA || !privata) {
    return { eseguita: false, motivo: 'collezione non privata' };
  }
  if (!SCRITTURA_SCHEDE_ETICHETTA_PUBBLICATA) {
    return { eseguita: false, motivo: 'rules', collezione: PERCORSO_COLLEZIONE_PRIVATA };
  }
  return { eseguita: false, motivo: 'rules', collezione: PERCORSO_COLLEZIONE_PRIVATA };
}

/**
 * Prepara i soli dati strutturati. Non scrive. `consentita` resta false.
 * @param {object} input
 * @param {{ lettaIl?: string }} [opzioni]
 */
export function preparaScritturaSchedaAzienda(input, opzioni = {}) {
  const esito = normalizzaInserimentoAzienda(input, opzioni || {});
  if (!esito.ok) {
    return { consentita: false, motivo: 'non valida', scheda: null, motivi: esito.motivi, scartati: esito.scartati };
  }
  const accesso = accessoCollezioneEtichette('tenants/azienda/schedeEtichetta/bozza');
  return {
    consentita: false,
    motivo: accesso.motivo,
    collezione: PERCORSO_COLLEZIONE_PRIVATA,
    scheda: esito.scheda,
    scartati: esito.scartati,
    regolaProposta: REGOLA_FIRESTORE_SCHEDE_ETICHETTA_PROPOSTA
  };
}

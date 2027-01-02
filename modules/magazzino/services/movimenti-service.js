/**
 * Movimenti Service - Servizio per gestione movimenti di magazzino (entrate/uscite)
 * CRUD movimenti e aggiornamento giacenza prodotto. Scarico oltre giacenza permesso (alert in UI).
 *
 * @module modules/magazzino/services/movimenti-service
 */

import {
  getDocumentData,
  getCollectionData,
  updateDocument,
  getDocument,
  runFirestoreTransaction,
  serverTimestamp
} from '../../../core/services/firebase-service.js';
import { getCurrentTenantId } from '../../../core/services/tenant-service.js';
import { MovimentoMagazzino } from '../models/MovimentoMagazzino.js';
import { getAllProdotti } from './prodotti-service.js';
import {
  movimentoGiacenzaDelta,
  parseGiacenzaDelta,
  calcolaGiacenzaDaMovimenti,
  rilevaScartoGiacenza
} from './giacenza-utils.js';
import { arrotondaQuantita } from '../../../shared/js/formato-quantita.js';
import { isProdottoSottoScortaONegativo } from '../../../shared/js/prodotto-sotto-scorta.js';

const COLLECTION_NAME = 'movimentiMagazzino';
const PRODOTTI_COLLECTION = 'prodotti';

/** `error.code` di deleteMovimento quando il documento non esiste più (già eliminato). */
export const MOVIMENTO_NON_TROVATO = 'MOVIMENTO_NON_TROVATO';

function snapEsiste(snap) {
  if (!snap) return false;
  if (typeof snap.exists === 'function') return snap.exists();
  return snap.exists === true;
}

function snapDati(snap) {
  if (!snap) return null;
  if (typeof snap.data === 'function') return snap.data() || null;
  return null;
}

function giacenzaPulita(valore) {
  const n = arrotondaQuantita(valore, 3);
  return n == null ? 0 : n;
}

function giacenzaDopoDelta(attuale, delta) {
  return giacenzaPulita(giacenzaPulita(attuale) + parseGiacenzaDelta(delta));
}

function quantitaPulita(quantita) {
  const n = arrotondaQuantita(quantita, 3);
  return n == null ? quantita : n;
}

function nuovoIdMovimento() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mov-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function payloadMovimento(movimento, { created }) {
  const payload = movimento.toFirestore();
  delete payload.createdAt;
  delete payload.updatedAt;
  payload.quantita = quantitaPulita(movimento.quantita);
  payload.giacenzaApplicata = true;
  payload.updatedAt = serverTimestamp();
  if (created) payload.createdAt = serverTimestamp();
  return payload;
}

function erroreMovimentoNonTrovato() {
  const nonTrovato = new Error('Movimento non trovato');
  nonTrovato.code = MOVIMENTO_NON_TROVATO;
  return nonTrovato;
}

/**
 * Id movimento da stringa o dall'esito di createMovimento / setMovimentoConId.
 * @param {*} esito
 * @returns {string}
 */
export function idMovimentoDaEsito(esito) {
  if (esito == null) return '';
  if (typeof esito === 'string' || typeof esito === 'number') return String(esito);
  if (typeof esito === 'object') return String(esito.movimentoId || esito.id || '');
  return '';
}

/**
 * Giacenza e avvisi dopo un movimento.
 * @param {object|null|undefined} prodotto
 * @param {number} giacenza
 * @returns {{ giacenza: number, sottoZero: boolean, sottoScorta: boolean }}
 */
export function esitoGiacenzaDopoMovimento(prodotto, giacenza) {
  const g = giacenzaPulita(giacenza);
  return {
    giacenza: g,
    sottoZero: g < 0,
    sottoScorta: isProdottoSottoScortaONegativo({ ...(prodotto || {}), giacenza: g })
  };
}

/**
 * Ottieni tutti i movimenti del tenant
 * @param {Object} options - Opzioni di query
 * @param {string} options.orderBy - Campo per ordinamento (default: 'data')
 * @param {string} options.orderDirection - Direzione ordinamento ('asc' | 'desc', default: 'desc')
 * @param {string} options.prodottoId - Filtra per prodotto (opzionale)
 * @param {string} options.tipo - Filtra per tipo 'entrata' | 'uscita' (opzionale)
 * @param {number} options.limit - Limite risultati (opzionale)
 * @returns {Promise<Array<MovimentoMagazzino>>} Array di movimenti
 */
export async function getAllMovimenti(options = {}) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }

    const {
      orderBy = 'data',
      orderDirection = 'desc',
      prodottoId = null,
      tipo = null,
      limit: limitCount = null
    } = options;

    const whereFilters = [];
    if (prodottoId) {
      whereFilters.push(['prodottoId', '==', prodottoId]);
    }
    if (tipo) {
      whereFilters.push(['tipo', '==', tipo]);
    }

    const documents = await getCollectionData(COLLECTION_NAME, {
      tenantId,
      orderBy,
      orderDirection,
      where: whereFilters.length > 0 ? whereFilters : undefined,
      limit: limitCount || undefined
    });

    return documents.map((doc) => MovimentoMagazzino.fromData(doc));
  } catch (error) {
    console.error('Errore recupero movimenti:', error);
    throw new Error(`Errore recupero movimenti: ${error.message}`);
  }
}

/**
 * Ottieni un movimento per ID
 * @param {string} movimentoId - ID movimento
 * @returns {Promise<MovimentoMagazzino|null>} Movimento o null
 */
export async function getMovimento(movimentoId) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }
    if (!movimentoId) {
      throw new Error('ID movimento obbligatorio');
    }

    const data = await getDocumentData(COLLECTION_NAME, movimentoId, tenantId);
    if (!data) return null;

    return MovimentoMagazzino.fromData(data);
  } catch (error) {
    console.error('Errore recupero movimento:', error);
    throw new Error(`Errore recupero movimento: ${error.message}`);
  }
}

/**
 * Crea un nuovo movimento e aggiorna la giacenza del prodotto
 * Scarico oltre giacenza è permesso (la giacenza può diventare negativa; alert in UI).
 * @param {Object} movimentoData - Dati movimento (prodottoId, data, tipo, quantita, prezzoUnitario?, lavoroId?, attivitaId?, note?, userId?)
 * @returns {Promise<{ movimentoId: string, giacenza: number, sottoZero: boolean, sottoScorta: boolean }>}
 */
export async function createMovimento(movimentoData) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }

    const movimento = new MovimentoMagazzino(movimentoData);
    movimento.quantita = quantitaPulita(movimento.quantita);
    const validation = movimento.validate();
    if (!validation.valid) {
      throw new Error(`Validazione fallita: ${validation.errors.join(', ')}`);
    }

    const movimentoId = nuovoIdMovimento();
    const movimentoRef = getDocument(COLLECTION_NAME, movimentoId, tenantId);
    const prodottoRef = getDocument(PRODOTTI_COLLECTION, movimento.prodottoId, tenantId);
    const delta = movimentoGiacenzaDelta(movimento.tipo, movimento.quantita);

    const esito = await runFirestoreTransaction(async (transaction) => {
      const prodSnap = await transaction.get(prodottoRef);
      if (!snapEsiste(prodSnap)) {
        throw new Error('Prodotto non trovato');
      }
      const prodotto = snapDati(prodSnap) || {};
      const giacenza = giacenzaDopoDelta(prodotto.giacenza, delta);
      transaction.set(movimentoRef, payloadMovimento(movimento, { created: true }));
      transaction.update(prodottoRef, {
        giacenza,
        updatedAt: serverTimestamp()
      });
      return esitoGiacenzaDopoMovimento(prodotto, giacenza);
    });

    return { movimentoId, ...esito };
  } catch (error) {
    console.error('Errore creazione movimento:', error);
    throw new Error(`Errore creazione movimento: ${error.message}`);
  }
}

/**
 * Aggiorna un movimento esistente senza modificare la giacenza.
 * Consentito solo per campi che non alterano quantità, tipo o prodotto.
 * @param {string} movimentoId - ID movimento
 * @param {Object} updates - Campi da aggiornare (prezzoUnitario, prezzoInAttesa, note, documentoFatturaId, …)
 * @returns {Promise<{ movimentoId: string, giacenza: number, sottoZero: boolean, sottoScorta: boolean }>}
 */
export async function updateMovimento(movimentoId, updates = {}) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }
    if (!movimentoId) {
      throw new Error('ID movimento obbligatorio');
    }

    const existing = await getMovimento(movimentoId);
    if (!existing) {
      throw new Error('Movimento non trovato');
    }

    if (updates.quantita != null && updates.quantita !== existing.quantita) {
      throw new Error('Aggiornamento quantità non supportato da updateMovimento');
    }
    if (updates.tipo != null && updates.tipo !== existing.tipo) {
      throw new Error('Aggiornamento tipo non supportato da updateMovimento');
    }
    if (updates.prodottoId != null && updates.prodottoId !== existing.prodottoId) {
      throw new Error('Aggiornamento prodotto non supportato da updateMovimento');
    }

    const merged = Object.assign({}, existing, updates, { id: existing.id });
    const movimento = new MovimentoMagazzino(merged);
    const validation = movimento.validate();
    if (!validation.valid) {
      throw new Error(`Validazione fallita: ${validation.errors.join(', ')}`);
    }

    await updateDocument(COLLECTION_NAME, movimentoId, movimento.toFirestore(), tenantId);
    const prodotto = await getDocumentData(PRODOTTI_COLLECTION, movimento.prodottoId, tenantId);
    return {
      movimentoId,
      ...esitoGiacenzaDopoMovimento(prodotto || {}, prodotto && prodotto.giacenza)
    };
  } catch (error) {
    console.error('Errore aggiornamento movimento:', error);
    throw new Error(`Errore aggiornamento movimento: ${error.message}`);
  }
}

/**
 * Elimina un movimento e ripristina la giacenza del prodotto
 * @param {string} movimentoId - ID movimento
 * @returns {Promise<void>}
 */
export async function deleteMovimento(movimentoId) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }
    if (!movimentoId) {
      throw new Error('ID movimento obbligatorio');
    }

    const movimentoRef = getDocument(COLLECTION_NAME, movimentoId, tenantId);

    await runFirestoreTransaction(async (transaction) => {
      const movSnap = await transaction.get(movimentoRef);
      if (!snapEsiste(movSnap)) {
        throw erroreMovimentoNonTrovato();
      }
      const movimento = snapDati(movSnap) || {};
      const prodottoId = movimento.prodottoId;
      const applicaRipristino = movimento.giacenzaApplicata !== false && prodottoId;
      let prodottoRef = null;
      let prodotto = null;
      if (applicaRipristino) {
        prodottoRef = getDocument(PRODOTTI_COLLECTION, prodottoId, tenantId);
        const prodSnap = await transaction.get(prodottoRef);
        if (!snapEsiste(prodSnap)) {
          throw new Error('Prodotto non trovato');
        }
        prodotto = snapDati(prodSnap) || {};
      }
      if (applicaRipristino && prodottoRef) {
        const deltaRipristino = -movimentoGiacenzaDelta(movimento.tipo, movimento.quantita);
        transaction.update(prodottoRef, {
          giacenza: giacenzaDopoDelta(prodotto.giacenza, deltaRipristino),
          updatedAt: serverTimestamp()
        });
      }
      transaction.delete(movimentoRef);
    });
  } catch (error) {
    if (!error || error.code !== MOVIMENTO_NON_TROVATO) {
      console.error('Errore eliminazione movimento:', error);
    }
    const wrapped = new Error(`Errore eliminazione movimento: ${error.message}`);
    if (error && error.code === MOVIMENTO_NON_TROVATO) wrapped.code = MOVIMENTO_NON_TROVATO;
    throw wrapped;
  }
}

/**
 * Crea o riscrive un movimento con ID deterministico (setDoc) e allinea la giacenza.
 * Giacenza: delta = effetto del nuovo movimento − effetto di quello già presente con lo stesso ID
 * (stesso ID + stessa quantità = nessuna variazione, quindi salvataggi ripetuti non scaricano due volte).
 * @param {string} movimentoId - ID deterministico
 * @param {Object} movimentoData - Stessi campi di createMovimento
 * @returns {Promise<{ movimentoId: string, created: boolean, delta: number, giacenza: number, sottoZero: boolean, sottoScorta: boolean }>}
 */
export async function setMovimentoConId(movimentoId, movimentoData) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }
    if (!movimentoId) {
      throw new Error('ID movimento obbligatorio');
    }

    const movimento = new MovimentoMagazzino(movimentoData);
    movimento.quantita = quantitaPulita(movimento.quantita);
    const validation = movimento.validate();
    if (!validation.valid) {
      throw new Error(`Validazione fallita: ${validation.errors.join(', ')}`);
    }

    const movimentoRef = getDocument(COLLECTION_NAME, movimentoId, tenantId);
    const prodottoNuovoRef = getDocument(PRODOTTI_COLLECTION, movimento.prodottoId, tenantId);

    const esito = await runFirestoreTransaction(async (transaction) => {
      const movSnap = await transaction.get(movimentoRef);
      const existing = snapEsiste(movSnap) ? (snapDati(movSnap) || {}) : null;
      const nuovoEffetto = movimentoGiacenzaDelta(movimento.tipo, movimento.quantita);
      let delta = nuovoEffetto;
      /** @type {{ prodottoId: string, delta: number }|null} */
      let ripristinoVecchioProdotto = null;

      if (existing) {
        if (existing.giacenzaApplicata === false) {
          delta = nuovoEffetto;
        } else {
          const vecchioEffetto = movimentoGiacenzaDelta(existing.tipo, existing.quantita);
          if (existing.prodottoId === movimento.prodottoId) {
            delta = parseGiacenzaDelta(nuovoEffetto - vecchioEffetto);
          } else {
            ripristinoVecchioProdotto = {
              prodottoId: existing.prodottoId,
              delta: parseGiacenzaDelta(-vecchioEffetto)
            };
          }
        }
      }

      const prodNuovoSnap = await transaction.get(prodottoNuovoRef);
      if (!snapEsiste(prodNuovoSnap)) {
        throw new Error('Prodotto non trovato');
      }
      const prodottoNuovo = snapDati(prodNuovoSnap) || {};

      let prodottoVecchio = null;
      let prodottoVecchioRef = null;
      if (ripristinoVecchioProdotto) {
        prodottoVecchioRef = getDocument(PRODOTTI_COLLECTION, ripristinoVecchioProdotto.prodottoId, tenantId);
        const prodVecchioSnap = await transaction.get(prodottoVecchioRef);
        if (!snapEsiste(prodVecchioSnap)) {
          throw new Error('Prodotto non trovato');
        }
        prodottoVecchio = snapDati(prodVecchioSnap) || {};
      }

      transaction.set(movimentoRef, payloadMovimento(movimento, { created: !existing }), { merge: true });

      if (ripristinoVecchioProdotto && prodottoVecchioRef) {
        transaction.update(prodottoVecchioRef, {
          giacenza: giacenzaDopoDelta(prodottoVecchio.giacenza, ripristinoVecchioProdotto.delta),
          updatedAt: serverTimestamp()
        });
      }
      const giacenza = delta !== 0
        ? giacenzaDopoDelta(prodottoNuovo.giacenza, delta)
        : giacenzaPulita(prodottoNuovo.giacenza);
      if (delta !== 0) {
        transaction.update(prodottoNuovoRef, {
          giacenza,
          updatedAt: serverTimestamp()
        });
      }

      return {
        movimentoId,
        created: !existing,
        delta,
        ...esitoGiacenzaDopoMovimento(prodottoNuovo, giacenza)
      };
    });

    return esito;
  } catch (error) {
    console.error('Errore scrittura movimento con ID:', error);
    throw new Error(`Errore scrittura movimento: ${error.message}`);
  }
}

/**
 * Riallinea la giacenza in anagrafica alla somma dei movimenti del prodotto.
 * @param {string} prodottoId
 * @returns {Promise<{ prodottoId: string, aggiornato: boolean, giacenza: number, scarto: number }>}
 */
export async function riconciliaGiacenzaProdotto(prodottoId) {
  const tenantId = getCurrentTenantId();
  if (!tenantId) throw new Error('Nessun tenant corrente disponibile');
  if (!prodottoId) throw new Error('ID prodotto obbligatorio');

  const movimenti = await getAllMovimenti({ prodottoId });
  const daMovimenti = calcolaGiacenzaDaMovimenti(movimenti, prodottoId);
  const prodottoRef = getDocument(PRODOTTI_COLLECTION, prodottoId, tenantId);

  return runFirestoreTransaction(async (transaction) => {
    const prodSnap = await transaction.get(prodottoRef);
    if (!snapEsiste(prodSnap)) throw new Error('Prodotto non trovato');
    const prodotto = snapDati(prodSnap) || {};
    const rilevato = rilevaScartoGiacenza(prodotto.giacenza, daMovimenti);
    if (rilevato.allineato) {
      return { prodottoId, aggiornato: false, giacenza: rilevato.daMovimenti, scarto: 0 };
    }
    transaction.update(prodottoRef, {
      giacenza: rilevato.daMovimenti,
      updatedAt: serverTimestamp()
    });
    return {
      prodottoId,
      aggiornato: true,
      giacenza: rilevato.daMovimenti,
      scarto: rilevato.scarto
    };
  });
}

/**
 * Riallinea tutte le giacenze prodotto alla somma dei rispettivi movimenti.
 * @returns {Promise<{ aggiornati: number, giaAllineati: number }>}
 */
export async function riconciliaGiacenzeDaMovimenti() {
  const prodotti = await getAllProdotti({ soloAttivi: false });
  let aggiornati = 0;
  let giaAllineati = 0;
  for (const prodotto of prodotti || []) {
    if (!prodotto || !prodotto.id) continue;
    const esito = await riconciliaGiacenzaProdotto(prodotto.id);
    if (esito.aggiornato) aggiornati += 1;
    else giaAllineati += 1;
  }
  return { aggiornati, giaAllineati };
}

/**
 * Prodotti sotto scorta minima (per alert in home e dashboard Manager)
 * @returns {Promise<Array<Prodotto>>} Array di prodotti sotto scorta minima (solo attivi)
 */
export async function getProdottiSottoScortaMinima() {
  try {
    const prodotti = await getAllProdotti({ soloAttivi: true });
    return prodotti.filter((p) => p.isSottoScortaMinima());
  } catch (error) {
    console.error('Errore recupero prodotti sotto scorta:', error);
    throw new Error(`Errore recupero prodotti sotto scorta: ${error.message}`);
  }
}

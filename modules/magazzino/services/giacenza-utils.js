/**
 * Delta giacenza magazzino — funzioni pure, senza I/O.
 * Lo scarico oltre giacenza è permesso (il totale può diventare negativo).
 *
 * @module modules/magazzino/services/giacenza-utils
 */

import { arrotondaQuantita } from '../../../shared/js/formato-quantita.js';

/**
 * @param {*} delta
 * @returns {number}
 */
export function parseGiacenzaDelta(delta) {
  const n = Number(delta);
  if (!Number.isFinite(n)) {
    throw new Error('Delta giacenza non valido');
  }
  const arrotondato = arrotondaQuantita(n, 3);
  return arrotondato == null ? n : arrotondato;
}

/**
 * Variazione giacenza per un movimento: entrata +, uscita −.
 * @param {string} tipo
 * @param {number} quantita
 * @returns {number}
 */
export function movimentoGiacenzaDelta(tipo, quantita) {
  const q = Number(quantita);
  if (!Number.isFinite(q) || q <= 0) {
    throw new Error('Quantità movimento non valida');
  }
  if (tipo === 'entrata') return q;
  if (tipo === 'uscita') return -q;
  throw new Error('Tipo movimento non valido');
}

/**
 * Anagrafica prodotto non deve riscrivere `giacenza` (la tengono i movimenti via increment).
 * @param {Object} data
 * @returns {Object}
 */
export function omitGiacenzaFromAnagraficaPayload(data) {
  if (!data || typeof data !== 'object') return data;
  const { giacenza, ...rest } = data;
  return rest;
}

/**
 * Somma corretta di delta concorrenti (quello che fa FieldValue.increment).
 * @param {number} start
 * @param {number[]} deltas
 * @returns {number}
 */
export function composeGiacenza(start, deltas) {
  return (Number(start) || 0) + (Array.isArray(deltas) ? deltas.reduce((acc, d) => acc + Number(d), 0) : 0);
}

/**
 * Race read-modify-write: ogni writer ha letto `start` e l'ultimo overwrite vince.
 * @param {number} start
 * @param {number[]} deltas
 * @returns {number}
 */
export function lastWriteWinsGiacenza(start, deltas) {
  const s = Number(start) || 0;
  if (!Array.isArray(deltas) || !deltas.length) return s;
  return s + Number(deltas[deltas.length - 1]);
}

function giacenzaPulita(valore) {
  const n = arrotondaQuantita(valore, 3);
  return n == null ? 0 : n;
}

/**
 * Giacenza ricostruita dai movimenti del prodotto: entrate meno uscite,
 * stesso arrotondamento a 3 decimali di movimenti-service.
 * @param {object[]} movimenti
 * @param {string} prodottoId
 * @returns {number}
 */
export function calcolaGiacenzaDaMovimenti(movimenti, prodottoId) {
  const id = String(prodottoId == null ? '' : prodottoId);
  let acc = 0;
  (movimenti || []).forEach((m) => {
    if (!m) return;
    if (id && String(m.prodottoId || '') !== id) return;
    const tipo = String(m.tipo || '').toLowerCase();
    if (tipo !== 'entrata' && tipo !== 'uscita') return;
    const q = arrotondaQuantita(m.quantita, 3);
    if (q == null || !(q > 0)) return;
    const delta = tipo === 'entrata' ? q : -q;
    acc = giacenzaPulita(acc + parseGiacenzaDelta(delta));
  });
  return acc;
}

/**
 * Scarto tra giacenza in anagrafica e somma dei movimenti.
 * @param {*} giacenzaAnagrafica
 * @param {*} giacenzaDaMovimenti
 * @returns {{ anagrafica: number, daMovimenti: number, scarto: number, allineato: boolean }}
 */
export function rilevaScartoGiacenza(giacenzaAnagrafica, giacenzaDaMovimenti) {
  const anagrafica = giacenzaPulita(giacenzaAnagrafica);
  const daMovimenti = giacenzaPulita(giacenzaDaMovimenti);
  const scarto = giacenzaPulita(anagrafica - daMovimenti);
  return {
    anagrafica,
    daMovimenti,
    scarto,
    allineato: scarto === 0
  };
}

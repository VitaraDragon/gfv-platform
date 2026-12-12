/**
 * Campagne seminativo/orticole nel periodo condiviso.
 * Una campagna entra se il suo intervallo (1 set – 31 ago) si sovrappone al periodo, estremi inclusi.
 * Etichetta non riconosciuta → esclusa. Periodo non valido → righe invariate.
 * @module shared/js/statistiche-campagne-periodo
 */

import { intervalloCampagna } from '../../modules/seminativo/models/SeminativoSpese.js';

/**
 * @param {string} iso
 * @returns {boolean}
 */
function dataIsoValida(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [ys, ms, ds] = iso.split('-').map(Number);
  const d = new Date(ys, ms - 1, ds);
  return d.getFullYear() === ys && d.getMonth() === ms - 1 && d.getDate() === ds;
}

/**
 * @param {*} periodo
 * @returns {boolean}
 */
function periodoValido(periodo) {
  if (!periodo || typeof periodo !== 'object') return false;
  if (!dataIsoValida(periodo.isoFrom) || !dataIsoValida(periodo.isoTo)) return false;
  return periodo.isoFrom <= periodo.isoTo;
}

/**
 * @param {string} label
 * @param {{ isoFrom?: string, isoTo?: string }|null|undefined} periodo
 * @returns {boolean}
 */
export function campagnaSovrapponePeriodo(label, periodo) {
  if (!periodoValido(periodo)) return false;
  const range = intervalloCampagna(label);
  if (!range) return false;
  return range.inizio <= periodo.isoTo && range.fine >= periodo.isoFrom;
}

/**
 * @param {Array<{ campagna?: string }>|null|undefined} righe
 * @param {{ isoFrom?: string, isoTo?: string }|null|undefined} periodo
 * @returns {Array}
 */
export function righeCampagneNelPeriodo(righe, periodo) {
  const rows = Array.isArray(righe) ? righe : [];
  if (!periodoValido(periodo)) return rows.slice();
  return rows.filter((row) => campagnaSovrapponePeriodo(row && row.campagna, periodo));
}

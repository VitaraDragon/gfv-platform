/**
 * Regola ore Report Manodopera/Macchine (periodo solare):
 * conta `ora.data` nel range, indipendentemente da dataInizio/stato lavoro.
 * Esclude CT; non scarta i caposquadra.
 *
 * @module modules/report/services/report-labour-ore-periodo
 */

import { dateLikeToLocalCalendarIso } from '../../../core/js/date-format-it.js';
import { oraInPeriodoIso } from '../../../core/js/statistiche-ore-report.js';
import { dataIsoFromAny } from './report-economici-aggregate.js';

/**
 * @param {Date|string|*} start
 * @param {Date|string|*} end
 * @returns {{ isoFrom: string, isoTo: string }}
 */
export function isoBoundsFromPeriod(start, end) {
  return {
    isoFrom: dataIsoFromAny(start) || '',
    isoTo: dataIsoFromAny(end) || ''
  };
}

/**
 * Lavoro aziendale idoneo a caricare ore (niente CT, terreno noto).
 * Non richiede `completato` né dataInizio nel range.
 *
 * @param {object|null|undefined} lavoro
 * @param {Map<string, object>|null|undefined} terrenoById
 * @returns {boolean}
 */
export function isLavoroAziendalePerOreReport(lavoro, terrenoById) {
  if (!lavoro) return false;
  if (lavoro.clienteId && String(lavoro.clienteId).trim()) return false;
  const tid = lavoro.terrenoId != null ? String(lavoro.terrenoId) : '';
  if (!tid) return false;
  if (terrenoById && !terrenoById.has(tid)) return false;
  const stato = String(lavoro.stato || '').toLowerCase();
  if (stato === 'annullato') return false;
  return true;
}

/**
 * @param {*} oraDoc
 * @returns {object|null}
 */
export function normalizeOraDoc(oraDoc) {
  if (!oraDoc) return null;
  return typeof oraDoc.data === 'function' ? oraDoc.data() : oraDoc;
}

/**
 * Ora validate nel periodo su `ora.data` (calendario locale).
 * @param {object|null|undefined} ora
 * @param {string} isoFrom
 * @param {string} isoTo
 * @param {{ campoOre?: string, stati?: string[] }} [opts]
 * @returns {boolean}
 */
export function oraInPeriodoReport(ora, isoFrom, isoTo, opts = {}) {
  if (!ora) return false;
  const stati = opts.stati || ['validate'];
  const stato = String(ora.stato || '');
  if (!stati.includes(stato)) return false;
  const campo = opts.campoOre || 'oreNette';
  const n = Number(ora[campo]) || 0;
  if (n <= 0) return false;
  return oraInPeriodoIso(ora.data, isoFrom, isoTo);
}

/**
 * Data ISO della riga ore (non del lavoro).
 * @param {object|null|undefined} ora
 * @returns {string|null}
 */
export function dataIsoFromOra(ora) {
  return dateLikeToLocalCalendarIso(ora && ora.data) || null;
}

/**
 * Regola ore Report Manodopera/Macchine (periodo solare):
 * conta `ora.data` nel range, indipendentemente da dataInizio/stato lavoro.
 * Esclude CT; non scarta i caposquadra.
 *
 * @module modules/report/services/report-labour-ore-periodo
 */

import { dateLikeToLocalCalendarIso } from '../../../core/js/date-format-it.js';
import { oraInPeriodoIso } from '../../../core/js/statistiche-ore-report.js';
import { chiaveLavoroDiario, dataIsoFromAny } from './report-economici-aggregate.js';
import {
  chiaveAntiDoppioDaOraMacchina,
  dataIsoLocaleOreMacchina
} from '../../../shared/js/ore-macchine-periodo.js';
import {
  attribuisciOreMacchinaRigheLavoro,
  oreMacchinaEffettive
} from '../../../core/services/ore-operai-logic.js';
import { eLavoroContoTerzi } from '../../../shared/js/lavoro-conto-terzi.js';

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
  if (eLavoroContoTerzi(lavoro, terrenoById)) return false;
  const tid = lavoro.terrenoId != null ? String(lavoro.terrenoId) : '';
  if (!tid) return false;
  if (terrenoById) {
    if (!terrenoById.has(tid)) return false;
    // Difesa: terreno cliente anche se la mappa non è stata filtrata a monte (es. Statistiche).
    const t = terrenoById.get(tid);
    if (t && t.clienteId && String(t.clienteId).trim()) return false;
  }
  const stato = String(lavoro.stato || '').toLowerCase();
  if (stato === 'annullato') return false;
  return true;
}

/**
 * Lavoro conto terzi idoneo a caricare ore (stesse regole di periodo, niente costi).
 * Riconosce il cliente dal lavoro o dal terreno.
 *
 * @param {object|null|undefined} lavoro
 * @param {Map<string, object>|null|undefined} terrenoById
 * @returns {boolean}
 */
export function isLavoroContoTerziPerOreReport(lavoro, terrenoById) {
  if (!lavoro) return false;
  if (!eLavoroContoTerzi(lavoro, terrenoById)) return false;
  const tid = lavoro.terrenoId != null ? String(lavoro.terrenoId) : '';
  if (!tid) return false;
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
  return dataIsoLocaleOreMacchina(ora && ora.data) || dateLikeToLocalCalendarIso(ora && ora.data) || null;
}

/**
 * Chiavi anti-doppio Diario ← ore validate su `ora.data` (non `dataInizio` lavoro).
 * Non richiede lavoro completato.
 *
 * @param {Array<{ id?: string, terrenoId?: *, tipoLavoro?: string }>} lavori
 * @param {Map<string, { oreDocs?: Array }>|null|undefined} oreByLavoroId
 * @param {string} isoFrom
 * @param {string} isoTo
 * @param {{ campoOre?: string, includeOreInChiave?: boolean }} [opts]
 * @returns {Set<string>}
 */
export function buildChiaviDiarioDaOreValidate(lavori, oreByLavoroId, isoFrom, isoTo, opts = {}) {
  const chiavi = new Set();
  const campoOre = opts.campoOre || 'oreNette';
  const includeOre = !!opts.includeOreInChiave;
  const map = oreByLavoroId instanceof Map ? oreByLavoroId : null;
  for (const lav of lavori || []) {
    if (!lav || !lav.terrenoId) continue;
    const tid = String(lav.terrenoId);
    const tipoLavoroLavoro = lav.tipoLavoro || '';
    const entry = map && lav.id != null ? map.get(String(lav.id)) : null;
    const rawOre = [];
    for (const oraDoc of (entry && entry.oreDocs) || []) {
      const oraRaw = normalizeOraDoc(oraDoc);
      if (!oraRaw) continue;
      const id = oraDoc && oraDoc.id != null ? String(oraDoc.id) : (oraRaw.id != null ? String(oraRaw.id) : '');
      rawOre.push(id ? { ...oraRaw, id } : oraRaw);
    }
    const oreLavoro = campoOre === 'oreMacchina'
      ? attribuisciOreMacchinaRigheLavoro(rawOre, lav)
      : rawOre;
    for (const oraRaw of oreLavoro) {
      const ora = campoOre === 'oreMacchina' && !oraRaw.oreMacchinaAttribuzioneRisolta
        ? { ...oraRaw, oreMacchina: oreMacchinaEffettive(oraRaw, lav) }
        : oraRaw;
      if (!oraInPeriodoReport(ora, isoFrom, isoTo, { campoOre, stati: ['validate'] })) continue;
      const dataIso = dataIsoFromOra(ora);
      if (!dataIso) continue;
      if (campoOre === 'oreMacchina' && includeOre) {
        const chiaveMacchina = chiaveAntiDoppioDaOraMacchina(
          { ...ora, terrenoId: ora.terrenoId || tid },
          lav,
          Number(ora.oreMacchina) || 0
        );
        if (chiaveMacchina) chiavi.add(chiaveMacchina);
        continue;
      }
      const tipoLavoro = campoOre === 'oreMacchina'
        ? (ora.tipoLavoro || tipoLavoroLavoro)
        : tipoLavoroLavoro;
      const base = chiaveLavoroDiario(tid, dataIso, tipoLavoro);
      if (includeOre) {
        chiavi.add(`${base}|${Number(ora[campoOre]) || 0}`);
      } else {
        chiavi.add(base);
      }
    }
  }
  return chiavi;
}

/**
 * True se il lavoro ha una data di inizio utilizzabile in query indexed.
 * @param {object|null|undefined} lavoro
 * @returns {boolean}
 */
export function lavoroHaDataInizio(lavoro) {
  return !!(lavoro && (lavoro.dataInizio || lavoro.data));
}

/**
 * Merge per id: con ore su `ora.data` include anche lavori senza dataInizio.
 *
 * @param {object[]} primary
 * @param {object[]} [extraWithoutDataInizio]
 * @returns {object[]}
 */
export function mergeLavoriPerOrePeriodo(primary, extraWithoutDataInizio = []) {
  const byId = new Map();
  for (const l of primary || []) {
    if (l && l.id != null) byId.set(String(l.id), l);
  }
  for (const l of extraWithoutDataInizio || []) {
    if (!l || l.id == null) continue;
    const id = String(l.id);
    if (byId.has(id)) continue;
    if (l.dataInizio || l.data) continue;
    byId.set(id, l);
  }
  return [...byId.values()];
}

/**
 * Ambito load lavori per ore su `ora.data` (startedOnOrBeforeEnd).
 * Senza dataInizio → incluso; con data → dataInizio ≤ end.
 *
 * @param {object|null|undefined} lavoro
 * @param {Date} end
 * @param {(value: *, start: Date, end: Date) => boolean} inRangeFn
 * @returns {boolean}
 */
export function lavoroInScopeStartedOnOrBeforeEnd(lavoro, end, inRangeFn) {
  if (!lavoro) return false;
  const x = lavoro.dataInizio || lavoro.data;
  if (!x) return true;
  if (typeof inRangeFn !== 'function') {
    const t = x && typeof x.toDate === 'function' ? x.toDate() : new Date(x);
    if (Number.isNaN(t.getTime())) return false;
    return t.getTime() <= end.getTime();
  }
  return inRangeFn(x, new Date(0), end);
}

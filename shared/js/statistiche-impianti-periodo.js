/**
 * Periodo unico sulle Statistiche Vigneto e Frutteto.
 * Puro: nessuna I/O. Il solare resta sul documento aggregato; le altre modalità filtrano in memoria.
 * @module shared/js/statistiche-impianti-periodo
 */

import { dateLikeToLocalCalendarIso } from '../../core/js/date-format-it.js';
import { isoInPeriodo, mesiDelPeriodo } from '../../core/js/statistiche-periodo.js';

/**
 * Anno solare: stesso percorso di oggi (aggregato `{id}_{anno}`).
 * @param {{ modo?: string }|null|undefined} stato
 * @returns {boolean}
 */
export function isPeriodoSolare(stato) {
  return !!(stato && stato.modo === 'solar');
}

/**
 * Chiave di sessione: il periodo intero, non solo l'anno.
 * @param {{ modo?: string, anno?: string|number|null, da?: string, a?: string }|null|undefined} stato
 * @returns {string}
 */
export function chiaveCachePeriodo(stato) {
  const s = stato || {};
  const anno = s.anno == null ? '' : String(s.anno);
  return `${s.modo || ''}|${anno}|${s.da || ''}|${s.a || ''}`;
}

/**
 * Un valore per ogni mese di calendario toccato. Manca la chiave `AAAA-MM` → 0.
 * @param {Record<string, number>|null|undefined} mappaPerMese
 * @param {*} periodo
 * @returns {{ labels: string[], valori: number[] }}
 */
export function serieMensilePeriodo(mappaPerMese, periodo) {
  const mesi = mesiDelPeriodo(periodo);
  const map = mappaPerMese && typeof mappaPerMese === 'object' ? mappaPerMese : {};
  return {
    labels: mesi.map((mese) => mese.label),
    valori: mesi.map((mese) => {
      const n = Number(map[mese.chiave]);
      return Number.isFinite(n) ? n : 0;
    })
  };
}

/**
 * Data Date / Timestamp / stringa → giorno di calendario locale, estremi inclusi.
 * Assente o non valida → fuori.
 * @param {*} val
 * @param {*} periodo
 * @returns {boolean}
 */
export function isoInPeriodoData(val, periodo) {
  const iso = dateLikeToLocalCalendarIso(val);
  if (!iso) return false;
  return isoInPeriodo(iso, periodo);
}

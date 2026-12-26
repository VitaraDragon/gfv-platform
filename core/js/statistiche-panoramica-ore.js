/**
 * Panoramica Statistiche: Diario attività + ore validate di Gestione Lavori.
 * Evita il doppio conteggio se un'attività è già collegata a un lavoro.
 * Funzioni pure, usate da service e controller.
 *
 * @module core/js/statistiche-panoramica-ore
 */

import { dateLikeToLocalCalendarIso } from './date-format-it.js';
import {
  oreMacchinaEffettiveDiario,
  risolviOreMacchinaSuOreRows
} from '../../modules/report/services/report-macchine-shared.js';

/**
 * Data ISO locale da attività o riga ore.
 * @param {*} dataLike
 * @returns {string}
 */
export function dataIsoPanoramica(dataLike) {
  if (typeof dataLike === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dataLike)) {
    return dataLike.slice(0, 10);
  }
  return dateLikeToLocalCalendarIso(dataLike) || '';
}

/**
 * True se l'attività del Diario è già rappresentata dalle ore validate del lavoro.
 * @param {object} att
 * @param {Set<string>} lavoroIdsConOre
 * @returns {boolean}
 */
export function diarioGiaCopertoDaLavoro(att, lavoroIdsConOre) {
  if (!att || !att.lavoroId) return false;
  if (!(lavoroIdsConOre instanceof Set)) return false;
  return lavoroIdsConOre.has(String(att.lavoroId));
}

/**
 * Converte ore validate in righe compatibili con le aggregazioni Panoramica.
 * @param {{ lavoroId?: string, lavoro?: object, ora?: object }[]} oreRows
 * @param {{ terrenoNomeById?: Record<string, string>|Map<string, string> }} [opts]
 * @returns {object[]}
 */
export function oreValidateComeAttivita(oreRows, opts = {}) {
  const nomi = opts.terrenoNomeById;
  const nomeTerreno = (id) => {
    if (!id) return '';
    if (nomi instanceof Map) return nomi.get(String(id)) || '';
    if (nomi && typeof nomi === 'object') return nomi[String(id)] || '';
    return '';
  };
  const out = [];
  const rowsRisolte = risolviOreMacchinaSuOreRows(oreRows);
  for (const row of rowsRisolte || []) {
    const ora = row && (row.ora || row);
    const lavoro = (row && row.lavoro) || {};
    if (!ora) continue;
    if (String(ora.stato || 'validate') !== 'validate') continue;
    const data = dataIsoPanoramica(ora.data);
    if (!data) continue;
    const terrenoId = ora.terrenoId || lavoro.terrenoId || '';
    const lavoroId = row.lavoroId || ora.lavoroId || lavoro.id || '';
    out.push({
      id: ora.id || `${lavoroId}:${data}:${ora.operaioId || ''}`,
      data,
      oreNette: Number(ora.oreNette) || 0,
      oreMacchina: Number(ora.oreMacchina) || 0,
      macchinaId: ora.macchinaId || null,
      attrezzoId: ora.attrezzoId || null,
      tipoLavoro: ora.tipoLavoro || lavoro.tipoLavoro || 'Non specificato',
      terrenoId,
      terrenoNome: ora.terrenoNome || lavoro.terrenoNome || nomeTerreno(terrenoId) || 'Non specificato',
      lavoroId: lavoroId ? String(lavoroId) : null,
      origine: 'lavoro',
      operaioId: ora.operaioId || null
    });
  }
  return out;
}

/**
 * Unisce Diario e ore validate, senza doppio conteggio.
 * @param {object[]} attivita
 * @param {{ lavoroId?: string, lavoro?: object, ora?: object }[]} oreRows
 * @param {{ terrenoId?: string, tipoLavoro?: string, terrenoNomeById?: Record<string, string>|Map<string, string> }} [periodo]
 * @returns {object[]}
 */
export function mergeDiarioEOreValidate(attivita, oreRows, periodo = {}) {
  const oreComeAtt = oreValidateComeAttivita(oreRows, periodo);
  const lavoroIds = new Set(
    oreComeAtt.map((r) => r.lavoroId).filter(Boolean).map(String)
  );
  const diario = [];
  for (const att of attivita || []) {
    if (!att) continue;
    if (diarioGiaCopertoDaLavoro(att, lavoroIds)) continue;
    if (periodo.terrenoId && String(att.terrenoId || '') !== String(periodo.terrenoId)) continue;
    if (periodo.tipoLavoro && String(att.tipoLavoro || '') !== String(periodo.tipoLavoro)) continue;
    diario.push({
      ...att,
      oreMacchina: (att.macchinaId || att.attrezzoId)
        ? oreMacchinaEffettiveDiario(att)
        : (att.oreMacchina != null ? att.oreMacchina : null)
    });
  }
  const oreFiltrate = oreComeAtt.filter((r) => {
    if (periodo.terrenoId && String(r.terrenoId || '') !== String(periodo.terrenoId)) return false;
    if (periodo.tipoLavoro && String(r.tipoLavoro || '') !== String(periodo.tipoLavoro)) return false;
    return true;
  });
  return diario.concat(oreFiltrate);
}

/**
 * Totale ore nette sulle righe Panoramica.
 * @param {object[]} righe
 * @returns {number}
 */
export function totaleOrePanoramica(righe) {
  const sum = (righe || []).reduce((s, r) => s + (Number(r && r.oreNette) || 0), 0);
  return parseFloat(sum.toFixed(2));
}

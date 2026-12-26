/**
 * Builder unico ore macchine per periodo.
 * Stesso filtro su ora.data locale, stessa chiave anti-doppio e stesso perimetro
 * per Statistiche e Report Macchine.
 *
 * @module shared/js/ore-macchine-periodo
 */

import { dateLikeToLocalCalendarIso } from '../../core/js/date-format-it.js';

/**
 * Stessa chiave usata dai Report: terreno|data|tipo (tipo in minuscolo).
 * @param {*} terrenoId
 * @param {string} dataIso
 * @param {string} tipoLavoro
 * @returns {string}
 */
function chiaveLavoroDiario(terrenoId, dataIso, tipoLavoro) {
  return `${String(terrenoId || '')}|${String(dataIso || '')}|${String(tipoLavoro || '').trim().toLowerCase()}`;
}

/**
 * Tipo lavoro della chiave anti-doppio: prima la riga ore, poi il lavoro.
 * @param {object|null|undefined} ora
 * @param {object|null|undefined} lavoro
 * @returns {string}
 */
export function tipoLavoroChiaveDiarioMacchina(ora, lavoro) {
  return String((ora && ora.tipoLavoro) || (lavoro && lavoro.tipoLavoro) || '');
}

/**
 * Terreno della chiave anti-doppio: prima il lavoro, poi la riga ore.
 * @param {object|null|undefined} ora
 * @param {object|null|undefined} lavoro
 * @returns {string}
 */
export function terrenoIdChiaveDiarioMacchina(ora, lavoro) {
  const tid = (lavoro && lavoro.terrenoId) || (ora && ora.terrenoId) || '';
  return tid != null ? String(tid) : '';
}

/**
 * Data locale della riga (ora.data o attività), mai UTC troncato a caso.
 * @param {*} val
 * @returns {string}
 */
export function dataIsoLocaleOreMacchina(val) {
  const locale = dateLikeToLocalCalendarIso(val);
  if (locale) return locale;
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
  return '';
}

/**
 * Chiave terreno|data|tipo|ore.
 * @param {*} terrenoId
 * @param {string} dataIso
 * @param {string} tipoLavoro
 * @param {number} ore
 * @returns {string}
 */
export function chiaveDiarioMacchinaPeriodo(terrenoId, dataIso, tipoLavoro, ore) {
  const oreKey = Number.isFinite(Number(ore)) ? String(Number(ore)) : '0';
  return `${chiaveLavoroDiario(terrenoId, dataIso, tipoLavoro)}|${oreKey}`;
}

/**
 * Chiave anti-doppio da una riga ore validate + lavoro.
 * @param {object} ora
 * @param {object} lavoro
 * @param {number} [ore]
 * @returns {string}
 */
export function chiaveAntiDoppioDaOraMacchina(ora, lavoro, ore) {
  const tid = terrenoIdChiaveDiarioMacchina(ora, lavoro);
  const dataIso = dataIsoLocaleOreMacchina(ora && ora.data);
  if (!tid || !dataIso) return '';
  const tipo = tipoLavoroChiaveDiarioMacchina(ora, lavoro);
  const oreVal = ore != null ? ore : (Number(ora && ora.oreMacchina) || 0);
  return chiaveDiarioMacchinaPeriodo(tid, dataIso, tipo, oreVal);
}

/**
 * Chiave anti-doppio da un Diario puro.
 * @param {object} att
 * @param {number} ore
 * @returns {string}
 */
export function chiaveAntiDoppioDaDiarioMacchina(att, ore) {
  if (!att || !att.terrenoId) return '';
  const dataIso = dataIsoLocaleOreMacchina(att.data);
  if (!dataIso) return '';
  return chiaveDiarioMacchinaPeriodo(att.terrenoId, dataIso, att.tipoLavoro || '', ore);
}

/**
 * Periodo unico delle Statistiche core: stessi confini dei Report (pageId `statistiche`).
 * Puro: nessuna I/O. I dati restano quelli già caricati; qui si filtra in memoria.
 * @module core/js/statistiche-periodo
 */

import { periodoBounds } from '../../modules/report/js/report-periodo.js';
import { dateLikeToLocalCalendarIso } from './date-format-it.js';

export const STATISTICHE_PERIODO_PAGE_ID = 'statistiche';

const MESI_IT_BREVI = [
  'Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu',
  'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'
];

/**
 * @param {string} iso
 * @returns {{ y: number, m: number, d: number }|null}
 */
function parseYmd(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [ys, ms, ds] = iso.split('-').map(Number);
  const d = new Date(ys, ms - 1, ds);
  if (d.getFullYear() !== ys || d.getMonth() !== ms - 1 || d.getDate() !== ds) return null;
  return { y: ys, m: ms, d: ds };
}

/**
 * @param {*} p
 * @returns {boolean}
 */
export function isPeriodoIso(p) {
  if (!p || typeof p !== 'object') return false;
  return !!(parseYmd(p.isoFrom) && parseYmd(p.isoTo));
}

/**
 * Estremi inclusi. Data assente o non valida → fuori.
 * @param {string} iso
 * @param {*} p
 * @returns {boolean}
 */
export function isoInPeriodo(iso, p) {
  if (!iso || !isPeriodoIso(p)) return false;
  const day = String(iso).slice(0, 10);
  if (!parseYmd(day)) return false;
  if (p.isoFrom > p.isoTo) return false;
  return day >= p.isoFrom && day <= p.isoTo;
}

/**
 * Periodo → confronto ISO inclusivo. Numero → anno solare `AAAA-` (come i predicati storici).
 * @param {*} val
 * @param {object|number|string} annoOPeriodo
 * @returns {boolean}
 */
export function dataInAnnoOPeriodo(val, annoOPeriodo) {
  const iso = dateLikeToLocalCalendarIso(val);
  if (!iso) return false;
  if (isPeriodoIso(annoOPeriodo)) return isoInPeriodo(iso, annoOPeriodo);
  const anno = Number(annoOPeriodo);
  if (!Number.isFinite(anno)) return false;
  return iso.startsWith(`${anno}-`);
}

/**
 * @param {{ modo?: string, anno?: string|number|null, da?: string, a?: string }} stato
 * @param {Date} [now]
 * @returns {{ isoFrom: string, isoTo: string, label: string }}
 */
export function periodoIsoDaStato(stato, now = new Date()) {
  const bounds = periodoBounds(STATISTICHE_PERIODO_PAGE_ID, stato || {}, now);
  return {
    isoFrom: dateLikeToLocalCalendarIso(bounds.start),
    isoTo: dateLikeToLocalCalendarIso(bounds.end),
    label: bounds.label || ''
  };
}

/**
 * Secondo argomento delle sezioni: oggetto periodo oppure anno numerico.
 * @param {object|number|string|null|undefined} annoOPeriodo
 * @returns {{ periodo: object }|{ anno: * }}
 */
export function campiPeriodoInput(annoOPeriodo) {
  if (isPeriodoIso(annoOPeriodo)) return { periodo: annoOPeriodo };
  return { anno: annoOPeriodo };
}

/**
 * Un bucket per mese di calendario toccato. Anno a 2 cifre solo se il periodo attraversa un capodanno.
 * @param {*} p
 * @returns {{ chiave: string, mese: number, label: string, ore: number }[]}
 */
export function mesiDelPeriodo(p) {
  if (!isPeriodoIso(p)) return [];
  const a = parseYmd(p.isoFrom);
  const b = parseYmd(p.isoTo);
  if (!a || !b || p.isoFrom > p.isoTo) return [];
  const cross = a.y !== b.y;
  /** @type {{ chiave: string, mese: number, label: string, ore: number }[]} */
  const out = [];
  let y = a.y;
  let m = a.m;
  while (y < b.y || (y === b.y && m <= b.m)) {
    const chiave = `${y}-${String(m).padStart(2, '0')}`;
    const nome = MESI_IT_BREVI[m - 1];
    out.push({
      chiave,
      mese: m,
      label: cross ? `${nome} ${String(y).slice(-2)}` : nome,
      ore: 0
    });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

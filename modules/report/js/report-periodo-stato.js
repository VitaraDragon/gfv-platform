/**
 * Stato periodo Report: URL + localStorage (funzioni pure; search/storage iniettati).
 * Memoria sul dispositivo e nel link — non nel profilo Firestore.
 */
import {
  REPORT_PERIODO_PAGINE,
  periodoAnnoDefault,
  periodoAnnoOptions,
  periodoBounds
} from './report-periodo.js';

/** @typedef {{ modo: string, anno: number|null, da: string, a: string }} PeriodoStato */

export const REPORT_PERIODO_STORAGE_PREFIX = 'gfv_report_periodo_v1';

/**
 * @param {string|null|undefined} tenantId
 * @param {string|null|undefined} uid
 * @returns {string|null}
 */
export function reportPeriodoStorageKey(tenantId, uid) {
  if (!tenantId || !uid) return null;
  return `${REPORT_PERIODO_STORAGE_PREFIX}:${tenantId}:${uid}`;
}

/**
 * @param {string} pageId
 * @param {Date} [now]
 * @returns {PeriodoStato}
 */
export function periodoStatoDefault(pageId, now = new Date()) {
  const modo = 'agrarian';
  return {
    modo,
    anno: periodoAnnoDefault(pageId, modo, now),
    da: '',
    a: ''
  };
}

/**
 * @param {string} ymd
 * @returns {boolean}
 */
export function isValidIsoDate(ymd) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const [ys, ms, ds] = ymd.split('-').map(Number);
  const d = new Date(ys, ms - 1, ds);
  return d.getFullYear() === ys && d.getMonth() === ms - 1 && d.getDate() === ds;
}

/**
 * Una sorgente vale solo per intero: valida o scartata.
 * @param {string} pageId
 * @param {Partial<PeriodoStato>|null|undefined} raw
 * @param {Date} [now]
 * @returns {PeriodoStato|null}
 */
export function validatePeriodoStato(pageId, raw, now = new Date()) {
  if (!raw || typeof raw !== 'object') return null;
  const cfg = REPORT_PERIODO_PAGINE[pageId];
  if (!cfg) return null;

  const modo = String(raw.modo || '');
  const modi = cfg.modi && cfg.modi.length ? cfg.modi : (cfg.campagna ? ['campagna'] : ['agrarian']);
  if (!modi.includes(modo)) return null;

  if (modo === 'custom') {
    // parametri incoerenti: custom non porta anno
    if (raw.anno != null && raw.anno !== '' && Number.isFinite(Number(raw.anno))) return null;
    const da = raw.da == null ? '' : String(raw.da);
    const a = raw.a == null ? '' : String(raw.a);
    if (da && !isValidIsoDate(da)) return null;
    if (a && !isValidIsoDate(a)) return null;
    // entrambe vuote ok (fallback annata in bounds); una sola ok
    return { modo: 'custom', anno: null, da, a };
  }

  // non-custom: niente da/a
  if ((raw.da && String(raw.da)) || (raw.a && String(raw.a))) return null;

  const annoNum = Number(raw.anno);
  if (!Number.isFinite(annoNum) || !Number.isInteger(annoNum)) return null;
  const opts = periodoAnnoOptions(pageId, modo, now);
  if (!opts.some((o) => o.value === annoNum)) return null;

  return { modo, anno: annoNum, da: '', a: '' };
}

/**
 * @param {string|URLSearchParams} search
 * @returns {Partial<PeriodoStato>}
 */
export function parsePeriodoFromSearch(search) {
  const sp = typeof search === 'string'
    ? new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
    : search;
  /** @type {Partial<PeriodoStato>} */
  const out = {};
  if (sp.has('modo')) out.modo = sp.get('modo') || '';
  if (sp.has('anno')) {
    const n = Number(sp.get('anno'));
    out.anno = Number.isFinite(n) ? n : /** @type {any} */ (sp.get('anno'));
  }
  if (sp.has('da')) out.da = sp.get('da') || '';
  if (sp.has('a')) out.a = sp.get('a') || '';
  return out;
}

/**
 * @param {PeriodoStato} stato
 * @param {string|URLSearchParams} [existingSearch]
 * @returns {string} query senza `?`
 */
export function serializePeriodoToSearch(stato, existingSearch = '') {
  const sp = typeof existingSearch === 'string'
    ? new URLSearchParams(existingSearch.startsWith('?') ? existingSearch.slice(1) : existingSearch)
    : new URLSearchParams(existingSearch);
  sp.delete('modo');
  sp.delete('anno');
  sp.delete('da');
  sp.delete('a');
  if (!stato) return sp.toString();
  sp.set('modo', stato.modo);
  if (stato.modo === 'custom') {
    if (stato.da) sp.set('da', stato.da);
    if (stato.a) sp.set('a', stato.a);
  } else if (stato.anno != null) {
    sp.set('anno', String(stato.anno));
  }
  return sp.toString();
}

/**
 * Aggiunge i parametri periodo all'href (senza stato → href invariato).
 * Conserva altri query param già presenti.
 * @param {string} href
 * @param {PeriodoStato|null|undefined} stato
 * @returns {string}
 */
export function hrefWithPeriodo(href, stato) {
  if (!stato || !href || href === '#') return href;
  const hashIdx = href.indexOf('#');
  const hash = hashIdx >= 0 ? href.slice(hashIdx) : '';
  const withoutHash = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
  const qIdx = withoutHash.indexOf('?');
  const path = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
  const existing = qIdx >= 0 ? withoutHash.slice(qIdx + 1) : '';
  const q = serializePeriodoToSearch(stato, existing);
  return q ? `${path}?${q}${hash}` : `${path}${hash}`;
}

/**
 * @param {string|null} key
 * @param {{ getItem?: Function }|null|undefined} storage
 * @returns {Partial<PeriodoStato>|null}
 */
export function readPeriodoFromStorage(key, storage) {
  if (!key || !storage || typeof storage.getItem !== 'function') return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      modo: parsed.modo,
      anno: parsed.anno,
      da: parsed.da || '',
      a: parsed.a || ''
    };
  } catch (_) {
    return null;
  }
}

/**
 * @param {string|null} key
 * @param {PeriodoStato} stato
 * @param {{ setItem?: Function }|null|undefined} storage
 */
export function writePeriodoToStorage(key, stato, storage) {
  if (!key || !storage || typeof storage.setItem !== 'function' || !stato) return;
  try {
    storage.setItem(key, JSON.stringify({
      modo: stato.modo,
      anno: stato.anno,
      da: stato.da || '',
      a: stato.a || ''
    }));
  } catch (_) {
    // quota / storage assente: ignora
  }
}

/**
 * Precedenza URL > localStorage > default. Una sorgente per intero.
 * @param {{
 *   pageId: string,
 *   search?: string|URLSearchParams,
 *   storage?: { getItem?: Function }|null,
 *   tenantId?: string|null,
 *   uid?: string|null,
 *   now?: Date,
 *   allowStorage?: boolean
 * }} args
 * @returns {{ stato: PeriodoStato, source: 'url'|'storage'|'default' }}
 */
export function resolvePeriodoStato(args) {
  const pageId = args.pageId;
  const now = args.now instanceof Date ? args.now : new Date();
  const fromUrl = validatePeriodoStato(pageId, parsePeriodoFromSearch(args.search || ''), now);
  if (fromUrl) return { stato: fromUrl, source: 'url' };

  if (args.allowStorage !== false) {
    const key = reportPeriodoStorageKey(args.tenantId, args.uid);
    const stored = validatePeriodoStato(pageId, readPeriodoFromStorage(key, args.storage), now);
    if (stored) return { stato: stored, source: 'storage' };
  }

  return { stato: periodoStatoDefault(pageId, now), source: 'default' };
}

/**
 * Precompila da/a con i confini del periodo corrente (passaggio a Intervallo).
 * @param {string} pageId
 * @param {PeriodoStato} statoPrima
 * @param {Date} [now]
 * @returns {{ da: string, a: string }}
 */
export function dateBoundsForCustomPrefill(pageId, statoPrima, now = new Date()) {
  const b = periodoBounds(pageId, statoPrima, now);
  return {
    da: formatIsoLocal(b.start),
    a: formatIsoLocal(b.end)
  };
}

/**
 * @param {Date} d
 * @returns {string}
 */
function formatIsoLocal(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

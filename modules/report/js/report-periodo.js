/**
 * Logica di periodo condivisa per le viste Report (+ Entrate).
 * Solo ciò che oggi differisce tra pagine è in REPORT_PERIODO_PAGINE.
 * Gli helper di confini restano in report-time-range.js (non modificarli qui).
 */
import {
  annoRiferimentoCorrente,
  annoRiferimentoOptions,
  getAgrarianBoundsByEndYear,
  getSolarYearBounds,
  formatRangeIt,
  campagnaCorrente,
  campagnaOptions,
  getCampagnaBounds
} from './report-time-range.js';

/**
 * @typedef {'oggi'|'annata'} CustomMancanti
 * @typedef {{
 *   mancanti: CustomMancanti,
 *   fineMs: 0|999,
 *   scambia: boolean,
 *   labelVuota: string|null
 * }} CustomConfig
 * @typedef {{
 *   modi: ReadonlyArray<string>,
 *   anniN: number,
 *   custom: CustomConfig|null,
 *   campagna?: boolean
 * }} PaginaPeriodoConfig
 */

/** @type {Readonly<Record<string, PaginaPeriodoConfig>>} */
export const REPORT_PERIODO_PAGINE = Object.freeze({
  sintesi: Object.freeze({
    modi: Object.freeze(['agrarian', 'solar']),
    anniN: 8,
    custom: null
  }),
  vigneto: Object.freeze({
    modi: Object.freeze(['agrarian', 'solar']),
    anniN: 12,
    custom: null
  }),
  frutteto: Object.freeze({
    modi: Object.freeze(['agrarian', 'solar', 'custom']),
    anniN: 8,
    custom: Object.freeze({
      mancanti: 'annata',
      fineMs: 0,
      scambia: false,
      labelVuota: null
    })
  }),
  terreni: Object.freeze({
    modi: Object.freeze([]),
    anniN: 12,
    custom: null,
    campagna: true
  }),
  economici: Object.freeze({
    modi: Object.freeze(['agrarian', 'solar', 'custom']),
    anniN: 8,
    custom: Object.freeze({
      mancanti: 'oggi',
      fineMs: 999,
      scambia: true,
      labelVuota: null
    })
  }),
  manodopera: Object.freeze({
    modi: Object.freeze(['agrarian', 'solar', 'custom']),
    anniN: 8,
    custom: Object.freeze({
      mancanti: 'oggi',
      fineMs: 999,
      scambia: true,
      labelVuota: null
    })
  }),
  macchine: Object.freeze({
    modi: Object.freeze(['agrarian', 'solar', 'custom']),
    anniN: 8,
    custom: Object.freeze({
      mancanti: 'oggi',
      fineMs: 999,
      scambia: true,
      labelVuota: null
    })
  }),
  magazzino: Object.freeze({
    modi: Object.freeze(['agrarian', 'solar', 'custom']),
    anniN: 8,
    custom: Object.freeze({
      mancanti: 'oggi',
      fineMs: 999,
      scambia: true,
      labelVuota: null
    })
  }),
  'conto-terzi': Object.freeze({
    modi: Object.freeze(['agrarian', 'solar', 'custom']),
    anniN: 8,
    custom: Object.freeze({
      mancanti: 'oggi',
      fineMs: 0,
      scambia: false,
      labelVuota: null
    })
  }),
  entrate: Object.freeze({
    modi: Object.freeze(['agrarian', 'solar', 'custom']),
    anniN: 8,
    custom: Object.freeze({
      mancanti: 'annata',
      fineMs: 0,
      scambia: false,
      labelVuota: 'Intervallo personalizzato'
    })
  })
});

/**
 * @param {string} pageId
 * @returns {PaginaPeriodoConfig}
 */
function cfg(pageId) {
  const c = REPORT_PERIODO_PAGINE[pageId];
  if (!c) throw new Error(`report-periodo: pagina sconosciuta "${pageId}"`);
  return c;
}

/**
 * Valore select (`solar` / altro) → modo helper (`solare` / `agraria`).
 * @param {string} valore
 * @returns {'solare'|'agraria'}
 */
export function periodoModoReport(valore) {
  return valore === 'solar' ? 'solare' : 'agraria';
}

/**
 * @param {string} pageId
 * @param {string} valoreModo
 * @param {Date} [now]
 * @returns {Array<{ value: number, label: string, text: string }>}
 */
export function periodoAnnoOptions(pageId, valoreModo, now = new Date()) {
  const c = cfg(pageId);
  if (c.campagna) {
    return campagnaOptions(now, { n: c.anniN }).map((opt) => ({
      value: opt.value,
      label: opt.label,
      text: opt.label
    }));
  }
  const modo = periodoModoReport(valoreModo);
  return annoRiferimentoOptions(now, modo, { n: c.anniN }).map((opt) => ({
    value: opt.value,
    label: opt.label,
    text: modo === 'agraria' ? `Annata agraria ${opt.label}` : opt.label
  }));
}

/**
 * @param {string} pageId
 * @param {string} valoreModo
 * @param {Date} [now]
 * @returns {number}
 */
export function periodoAnnoDefault(pageId, valoreModo, now = new Date()) {
  const c = cfg(pageId);
  if (c.campagna) return campagnaCorrente(now);
  return annoRiferimentoCorrente(now, periodoModoReport(valoreModo));
}

/**
 * @param {string} pageId
 * @param {string} valoreModo
 * @param {string|number|null|undefined} valoreAnno
 * @param {Date} [now]
 * @returns {number}
 */
export function periodoAnnoRiferimento(pageId, valoreModo, valoreAnno, now = new Date()) {
  const c = cfg(pageId);
  if (c.campagna) {
    const n = Number(valoreAnno);
    return Number.isFinite(n) && n ? n : campagnaCorrente(now);
  }
  const parsed = Number(valoreAnno);
  if (Number.isFinite(parsed) && parsed) return parsed;
  return annoRiferimentoCorrente(now, periodoModoReport(valoreModo));
}

/**
 * @param {string} da
 * @param {string} a
 * @param {CustomConfig} custom
 * @param {Date} now
 * @returns {{ start: Date, end: Date, label: string }}
 */
function boundsCustom(da, a, custom, now) {
  const endSuffix = custom.fineMs === 999 ? 'T23:59:59.999' : 'T23:59:59';
  let start;
  let end;

  if (custom.mancanti === 'annata') {
    const fallback = getAgrarianBoundsByEndYear(annoRiferimentoCorrente(now, 'agraria'));
    start = da ? new Date(`${da}T00:00:00`) : fallback.start;
    end = a ? new Date(`${a}${endSuffix}`) : fallback.end;
  } else {
    // mancanti → oggi (stesso istante di now, come le viste legacy)
    start = da ? new Date(`${da}T00:00:00`) : new Date(now.getTime());
    end = a ? new Date(`${a}${endSuffix}`) : new Date(now.getTime());
  }

  if (custom.scambia && start > end) {
    const x = start;
    start = end;
    end = x;
  }

  // Entrate: formatRangeIt(...) || 'Intervallo personalizzato'; altrimenti solo formatRangeIt
  const rangeLabel = formatRangeIt(start, end);
  const label = custom.labelVuota ? (rangeLabel || custom.labelVuota) : rangeLabel;

  return { start, end, label };
}

/**
 * @param {string} pageId
 * @param {{ modo?: string, anno?: string|number|null, da?: string, a?: string }} input
 * @param {Date} [now]
 * @returns {{ start: Date, end: Date, label: string }}
 */
export function periodoBounds(pageId, input = {}, now = new Date()) {
  const c = cfg(pageId);
  if (c.campagna) {
    return getCampagnaBounds(periodoAnnoRiferimento(pageId, '', input.anno, now));
  }

  const modo = input.modo || 'agrarian';
  if (modo === 'custom') {
    if (!c.custom) {
      // pagine senza custom non dovrebbero arrivare qui; ripiego annata
      const refY = periodoAnnoRiferimento(pageId, 'agrarian', input.anno, now);
      return getAgrarianBoundsByEndYear(refY);
    }
    return boundsCustom(input.da || '', input.a || '', c.custom, now);
  }

  const refY = periodoAnnoRiferimento(pageId, modo, input.anno, now);
  if (modo === 'solar') {
    // (refY, 6, 1) e (refY, 5, 15) producono lo stesso anno solare
    return getSolarYearBounds(new Date(refY, 6, 1));
  }
  return getAgrarianBoundsByEndYear(refY);
}

function createOptionEl() {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    return document.createElement('option');
  }
  return { value: '', textContent: '' };
}

/**
 * Adattatore DOM: riempie sel-year in base a sel-mode (come fillYearSelect legacy).
 * @param {{ pageId: string, selMode: { value: string }, selYear: { value: string, innerHTML: string, options: ArrayLike<{value:string}>, appendChild: Function }, now?: Date }} args
 */
export function riempiSelectAnno(args) {
  const { pageId, selMode, selYear } = args;
  const now = args.now instanceof Date ? args.now : new Date();
  const modoVal = selMode.value;
  const prev = selYear.value;
  const opts = periodoAnnoOptions(pageId, modoVal, now);
  selYear.innerHTML = '';
  for (const opt of opts) {
    const o = createOptionEl();
    o.value = String(opt.value);
    o.textContent = opt.text;
    selYear.appendChild(o);
  }
  const values = [...selYear.options].map((o) => o.value);
  if (prev && values.some((v) => v === prev)) selYear.value = prev;
  else selYear.value = String(periodoAnnoDefault(pageId, modoVal, now));
}

/**
 * Adattatore DOM per Report Terreni (solo campagna).
 * @param {{ pageId?: string, selCampagna: { value: string, innerHTML: string, options: ArrayLike<{value:string}>, appendChild: Function }, now?: Date }} args
 */
export function riempiSelectCampagna(args) {
  const pageId = args.pageId || 'terreni';
  const { selCampagna } = args;
  const now = args.now instanceof Date ? args.now : new Date();
  const prev = selCampagna.value;
  const opts = periodoAnnoOptions(pageId, '', now);
  selCampagna.innerHTML = '';
  for (const opt of opts) {
    const o = createOptionEl();
    o.value = String(opt.value);
    o.textContent = opt.text;
    selCampagna.appendChild(o);
  }
  const values = [...selCampagna.options].map((o) => o.value);
  if (prev && values.some((v) => v === prev)) selCampagna.value = prev;
  else selCampagna.value = String(periodoAnnoDefault(pageId, '', now));
}

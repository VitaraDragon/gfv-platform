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
  getCampagnaBounds,
  labelAnnata,
  labelCampagna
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
 * @typedef {{
 *   id: string,
 *   label: string,
 *   startIso: string,
 *   endIso: string,
 *   inCorso: boolean,
 *   annoRiferimento: number|null,
 *   senzaConfronto?: boolean
 * }} PeriodoSerieItem
 */

/**
 * Custom unificato per Sintesi / Vigneto / Terreni
 * (Aperto 2: vuote → annata; scambio con orari normalizzati; fine .999).
 * @typedef {CustomConfig & { scambiaConOrari?: boolean }} CustomConfigExt
 */
const CUSTOM_MIGRATE = Object.freeze({
  mancanti: /** @type {CustomMancanti} */ ('annata'),
  fineMs: /** @type {0|999} */ (999),
  scambia: true,
  scambiaConOrari: true,
  labelVuota: null
});

const MODI_4 = Object.freeze(['agrarian', 'campagna', 'solar', 'custom']);

/** @type {Readonly<Record<string, PaginaPeriodoConfig>>} */
export const REPORT_PERIODO_PAGINE = Object.freeze({
  sintesi: Object.freeze({
    modi: MODI_4,
    anniN: 8,
    custom: CUSTOM_MIGRATE
  }),
  vigneto: Object.freeze({
    modi: MODI_4,
    anniN: 12,
    custom: CUSTOM_MIGRATE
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
    modi: MODI_4,
    anniN: 12,
    custom: CUSTOM_MIGRATE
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
 * Non gestisce `campagna` (usare direttamente il valore select con periodoSerie).
 * @param {string} valore
 * @returns {'solare'|'agraria'}
 */
export function periodoModoReport(valore) {
  return valore === 'solar' ? 'solare' : 'agraria';
}

/**
 * @param {string} valoreModo
 * @returns {boolean}
 */
export function isModoCampagna(valoreModo) {
  return valoreModo === 'campagna';
}

/**
 * @param {string} pageId
 * @param {string} valoreModo
 * @param {Date} [now]
 * @returns {Array<{ value: number, label: string, text: string }>}
 */
export function periodoAnnoOptions(pageId, valoreModo, now = new Date()) {
  const c = cfg(pageId);
  if (c.campagna || valoreModo === 'campagna') {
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
  if (c.campagna || valoreModo === 'campagna') return campagnaCorrente(now);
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
  if (c.campagna || valoreModo === 'campagna') {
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
    if (custom.scambiaConOrari) {
      // PR2: dopo scambio la data minore è 00:00, la maggiore 23:59:59(.999)
      const endSuffixMs = custom.fineMs === 999 ? 999 : 0;
      const lo = end;
      const hi = start;
      start = new Date(lo.getFullYear(), lo.getMonth(), lo.getDate(), 0, 0, 0, 0);
      end = new Date(hi.getFullYear(), hi.getMonth(), hi.getDate(), 23, 59, 59, endSuffixMs);
    } else {
      const x = start;
      start = end;
      end = x;
    }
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

  if (modo === 'campagna') {
    const refY = periodoAnnoRiferimento(pageId, 'campagna', input.anno, now);
    return getCampagnaBounds(refY);
  }

  const refY = periodoAnnoRiferimento(pageId, modo, input.anno, now);
  if (modo === 'solar') {
    // (refY, 6, 1) e (refY, 5, 15) producono lo stesso anno solare
    return getSolarYearBounds(new Date(refY, 6, 1));
  }
  return getAgrarianBoundsByEndYear(refY);
}

/**
 * Aperto 1 — default provvisorio B: solo il periodo scelto, nessun confronto.
 * Cambiare il return (A/B/C) qui in poche righe se Pier sceglie altrimenti.
 * @returns {'pari-durata-precedente'|'solo-periodo'|'stesso-intervallo-anno-prima'}
 */
export function periodoSerieCustomPolicy() {
  // A = pari-durata-precedente | B = solo-periodo | C = stesso-intervallo-anno-prima
  return 'solo-periodo';
}

/**
 * @param {Date} d
 * @returns {string}
 */
function formatLocalIsoDate(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Serie di confronto (forma di buildAnnate / buildCampagne).
 * @param {string} pageId
 * @param {{ modo?: string, anno?: string|number|null, da?: string, a?: string }} stato
 * @param {{ n?: number, now?: Date }} [opts]
 * @returns {PeriodoSerieItem[]}
 */
export function periodoSerie(pageId, stato = {}, opts = {}) {
  const now = opts.now instanceof Date ? opts.now : new Date();
  const n = Math.max(1, Math.min(20, Number(opts.n) || 4));
  const modo = stato.modo || 'agrarian';

  if (modo === 'custom') {
    const policy = periodoSerieCustomPolicy();
    const bounds = periodoBounds(pageId, stato, now);
    const startIso = formatLocalIsoDate(bounds.start);
    const endIso = formatLocalIsoDate(bounds.end);
    const inCorso = now.getTime() >= bounds.start.getTime()
      && now.getTime() <= bounds.end.getTime();
    const head = {
      id: 'custom',
      label: bounds.label || formatRangeIt(bounds.start, bounds.end) || 'Intervallo',
      startIso,
      endIso,
      inCorso,
      annoRiferimento: null,
      senzaConfronto: true
    };
    // B (default): solo il periodo. A/C non implementati → stesso comportamento di B finché Pier non sceglie.
    if (policy === 'pari-durata-precedente' || policy === 'stesso-intervallo-anno-prima') {
      // Placeholder: quando Pier sceglie A o C, costruire qui il secondo elemento della serie.
      return [head];
    }
    return [head];
  }

  const y0 = periodoAnnoRiferimento(pageId, modo, stato.anno, now);
  if (!Number.isFinite(y0)) return [];

  /** @type {PeriodoSerieItem[]} */
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const y = y0 - i;
    let bounds;
    let id;
    let label;
    if (modo === 'solar') {
      bounds = getSolarYearBounds(new Date(y, 6, 1));
      id = String(y);
      label = `Anno solare ${y}`;
    } else if (modo === 'campagna') {
      bounds = getCampagnaBounds(y);
      const startY = bounds.start.getFullYear();
      id = `${startY}/${startY + 1}`;
      label = `Campagna ${labelCampagna(y)}`;
    } else {
      bounds = getAgrarianBoundsByEndYear(y);
      const startY = bounds.start.getFullYear();
      id = `${startY}/${startY + 1}`;
      label = `Annata agraria ${labelAnnata(y)}`;
    }
    const startIso = formatLocalIsoDate(bounds.start);
    const endIso = formatLocalIsoDate(bounds.end);
    const inCorso = now.getTime() >= bounds.start.getTime()
      && now.getTime() <= bounds.end.getTime();
    out.push({
      id,
      label,
      startIso,
      endIso,
      inCorso,
      annoRiferimento: y
    });
  }
  return out;
}

/**
 * Messaggio KPI senza confronto (Aperto 1 / testi neutri).
 * @param {{ senzaConfronto?: boolean }|null|undefined} head
 * @returns {string}
 */
export function periodoMessaggioSenzaConfronto(head) {
  if (head && head.senzaConfronto) return 'Nessun confronto in modalità Intervallo';
  return 'Nessun periodo precedente con dati';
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
 * Adattatore DOM legacy (solo campagna). Usa modo `campagna`.
 * @param {{ pageId?: string, selCampagna: { value: string, innerHTML: string, options: ArrayLike<{value:string}>, appendChild: Function }, now?: Date }} args
 */
export function riempiSelectCampagna(args) {
  const pageId = args.pageId || 'terreni';
  const { selCampagna } = args;
  const now = args.now instanceof Date ? args.now : new Date();
  const prev = selCampagna.value;
  const opts = periodoAnnoOptions(pageId, 'campagna', now);
  selCampagna.innerHTML = '';
  for (const opt of opts) {
    const o = createOptionEl();
    o.value = String(opt.value);
    o.textContent = opt.text;
    selCampagna.appendChild(o);
  }
  const values = [...selCampagna.options].map((o) => o.value);
  if (prev && values.some((v) => v === prev)) selCampagna.value = prev;
  else selCampagna.value = String(periodoAnnoDefault(pageId, 'campagna', now));
}

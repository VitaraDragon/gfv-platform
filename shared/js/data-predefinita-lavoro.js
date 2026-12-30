/**
 * Data predefinita di pieni e zone lavorate / non lavorate.
 * Giorno di calendario in Europe/Rome. Sabato e domenica sono validi.
 *
 * @module shared/js/data-predefinita-lavoro
 */

const TZ_ROMA = 'Europe/Rome';
export const MESSAGGIO_DATA_NON_VALIDA = 'Scegli una data valida, non successiva a oggi.';

export function oggiIsoRoma(now) {
  const d = now instanceof Date ? now : new Date();
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ_ROMA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(d);
}

export function isDataCalendarioValida(value) {
  if (typeof value !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parts = value.split('-');
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function giornoRomaDaValore(val) {
  if (val == null || val === '') return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val.trim())) {
    const iso = val.trim().slice(0, 10);
    return isDataCalendarioValida(iso) ? iso : '';
  }
  let d = null;
  if (val instanceof Date) d = val;
  else if (typeof val === 'object' && typeof val.toDate === 'function') {
    try { d = val.toDate(); } catch (e) { return ''; }
  } else if (typeof val === 'object') {
    const secs = val.seconds != null ? val.seconds : val._seconds;
    if (typeof secs === 'number') d = new Date(secs * 1000);
  } else {
    d = new Date(val);
  }
  if (!d || Number.isNaN(d.getTime())) return '';
  return oggiIsoRoma(d);
}

/**
 * Data predefinita:
 * - lavoro in_corso iniziato prima di oggi → oggi
 * - altrimenti data del lavoro (la ripresa usa la propria data)
 * - senza lavoro / data non valida / data futura → oggi
 *
 * @param {object|null|undefined} lavoro
 * @param {Date} [now]
 * @returns {string} YYYY-MM-DD
 */
export function dataPredefinitaLavoro(lavoro, now) {
  const oggi = oggiIsoRoma(now);
  if (!lavoro) return oggi;
  const giornoLavoro = giornoRomaDaValore(lavoro.dataInizio);
  if (!giornoLavoro) return oggi;
  if (giornoLavoro > oggi) return oggi;
  const stato = String(lavoro.stato || '').toLowerCase();
  if (stato === 'in_corso' && giornoLavoro < oggi) return oggi;
  return giornoLavoro;
}

export function validaDataNonFutura(value, now) {
  if (!isDataCalendarioValida(value)) {
    return { ok: false, error: MESSAGGIO_DATA_NON_VALIDA };
  }
  if (value > oggiIsoRoma(now)) {
    return { ok: false, error: MESSAGGIO_DATA_NON_VALIDA };
  }
  return { ok: true, giorno: value };
}

/**
 * Precompila un input date. Non sovrascrive una data scelta dall'utente per lo stesso lavoro.
 *
 * @param {HTMLInputElement|null} input
 * @param {object|null} lavoro
 * @param {{ now?: Date, lavoroId?: string|null }} [opts]
 */
export function applicaDataPredefinitaAlCampo(input, lavoro, opts = {}) {
  if (!input) return '';
  const oggi = oggiIsoRoma(opts.now);
  input.setAttribute('max', oggi);
  const lavoroId = String(
    (opts.lavoroId != null ? opts.lavoroId : (lavoro && (lavoro.id || lavoro.lavoroId))) || ''
  );
  const stessoLavoro = String(input.dataset.lavoroId || '') === lavoroId && lavoroId !== '';
  const sceltaUtente = input.dataset.userTouched === '1' && stessoLavoro && isDataCalendarioValida(input.value);
  if (!sceltaUtente) {
    input.value = dataPredefinitaLavoro(lavoro, opts.now);
    input.dataset.userTouched = '';
  }
  input.dataset.lavoroId = lavoroId;
  if (input.dataset.gfvDataBound !== '1') {
    input.dataset.gfvDataBound = '1';
    input.addEventListener('change', () => {
      input.dataset.userTouched = '1';
    });
    input.addEventListener('input', () => {
      input.dataset.userTouched = '1';
    });
  }
  return input.value;
}

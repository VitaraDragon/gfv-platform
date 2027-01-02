/**
 * Date in italiano per contesto Tony (chat/TTS), allineato a functions/index.js formatDataItaliana.
 * @module core/js/date-format-it
 */

const MONTHS_IT = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
];

const GIORNI_SETTIMANA = [
  'domenica',
  'lunedì',
  'martedì',
  'mercoledì',
  'giovedì',
  'venerdì',
  'sabato',
];

/**
 * ISO YYYY-MM-DD → "10 aprile 2026"
 * @param {string} isoDateStr
 * @returns {string}
 */
export function formatIsoDateToItalianLong(isoDateStr) {
  if (!isoDateStr || typeof isoDateStr !== 'string') return '';
  const m = isoDateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(isoDateStr);
  const day = parseInt(m[3], 10);
  const monthIdx = parseInt(m[2], 10) - 1;
  const year = m[1];
  if (!Number.isFinite(day) || monthIdx < 0 || monthIdx > 11) return isoDateStr;
  return `${day} ${MONTHS_IT[monthIdx]} ${year}`;
}

/**
 * ISO YYYY-MM-DD → "10/04/2026" (gg/mm/aaaa, senza locale browser).
 * @param {string} isoDateStr
 * @returns {string}
 */
export function formatIsoDateToItalianShort(isoDateStr) {
  if (!isoDateStr || typeof isoDateStr !== 'string') return '';
  const m = isoDateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(isoDateStr);
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/**
 * Date, Timestamp Firestore, ISO o gg/mm/aaaa → "26/12/2026".
 * Il giorno è quello di calendario in Europe/Rome.
 * @param {*} val
 * @returns {string}
 */
export function formatDateLikeToItalianShort(val) {
  if (val == null || val === '') return '';
  if (typeof val === 'string') {
    const testo = val.trim();
    const iso = testo.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
    const italiana = testo.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (italiana) {
      return `${String(italiana[1]).padStart(2, '0')}/${String(italiana[2]).padStart(2, '0')}/${italiana[3]}`;
    }
  }
  const d = dateLikeToDate(val);
  if (!d) return '';
  const iso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(d);
  return formatIsoDateToItalianShort(iso);
}

/**
 * Qualsiasi data valida → YYYY-MM-DD di calendario locale.
 * Accetta ISO, gg/mm/aaaa, Date e Timestamp. Valore non valido → ''.
 * @param {*} val
 * @returns {string}
 */
export function normalizzaDataCalendarioIso(val) {
  if (val == null || val === '') return '';
  if (typeof val === 'string') {
    const testo = val.trim();
    const iso = testo.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) {
      const y = Number(iso[1]);
      const m = Number(iso[2]);
      const d = Number(iso[3]);
      const dt = new Date(y, m - 1, d);
      if (dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d) {
        return `${iso[1]}-${iso[2]}-${iso[3]}`;
      }
      return '';
    }
    const italiana = testo.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (italiana) {
      const d = Number(italiana[1]);
      const m = Number(italiana[2]);
      const y = Number(italiana[3]);
      const dt = new Date(y, m - 1, d);
      if (dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d) {
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
      return '';
    }
  }
  return dateLikeToLocalCalendarIso(val);
}

/**
 * Intervallo in gg/mm/aaaa, sempre con dataDa <= dataA.
 * Non stampa stringhe grezze né date troncate.
 * @param {*} dataDa
 * @param {*} dataA
 * @param {string} [seVuoto='Tutti i periodi']
 * @returns {string}
 */
export function formatIntervalloDateIt(dataDa, dataA, seVuoto = 'Tutti i periodi') {
  const a = normalizzaDataCalendarioIso(dataDa);
  const b = normalizzaDataCalendarioIso(dataA);
  if (!a && !b) return seVuoto;
  let inizio = a || b;
  let fine = b || a;
  if (inizio > fine) {
    const tmp = inizio;
    inizio = fine;
    fine = tmp;
  }
  const sinistra = formatIsoDateToItalianShort(inizio);
  const destra = formatIsoDateToItalianShort(fine);
  if (!sinistra || !destra || sinistra.indexOf('/') < 0 || destra.indexOf('/') < 0) return seVuoto;
  if (inizio === fine) return sinistra;
  return `${sinistra} - ${destra}`;
}

/**
 * Qualsiasi valore data (Timestamp Firestore, Date, ISO, millis, {seconds}/{_seconds} da callable) → Date oppure null.
 * @param {*} val
 * @returns {Date|null}
 */
export function dateLikeToDate(val) {
  if (val == null || val === '') return null;
  let d = null;
  if (val instanceof Date) {
    d = val;
  } else if (typeof val === 'object' && typeof val.toDate === 'function') {
    try { d = val.toDate(); } catch (e) { return null; }
  } else if (typeof val === 'object') {
    const secs = val.seconds != null ? val.seconds : val._seconds;
    if (typeof secs === 'number') d = new Date(secs * 1000);
  } else {
    d = new Date(val);
  }
  return d && !isNaN(d.getTime()) ? d : null;
}

/**
 * Timestamp Firestore, Date, ISO string, ecc. → YYYY-MM-DD (UTC via toISOString, come nel resto del progetto).
 * @param {*} val
 * @returns {string}
 */
export function dateLikeToIsoDateString(val) {
  if (val == null || val === '') return '';
  if (typeof val === 'object' && typeof val.toDate === 'function') {
    try {
      const d = val.toDate();
      return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
    } catch (e) {
      return '';
    }
  }
  if (typeof val === 'object' && val.seconds != null) {
    const d = new Date(val.seconds * 1000);
    return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
  }
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? '' : val.toISOString().slice(0, 10);
  }
  const s = String(val);
  const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const d = new Date(s);
  return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

/**
 * @param {*} val
 * @returns {string}
 */
export function formatDateLikeToItalianLong(val) {
  const iso = dateLikeToIsoDateString(val);
  return iso ? formatIsoDateToItalianLong(iso) : '';
}

/**
 * Calendario locale YYYY-MM-DD (stesso giorno che l’utente vede in UI, non UTC).
 * @param {*} val
 * @returns {string}
 */
export function dateLikeToLocalCalendarIso(val) {
  if (val == null || val === '') return '';
  let d;
  if (typeof val === 'object' && typeof val.toDate === 'function') {
    try {
      d = val.toDate();
    } catch (e) {
      return '';
    }
  } else if (typeof val === 'object' && val != null && val.seconds != null) {
    d = new Date(val.seconds * 1000);
  } else if (val instanceof Date) {
    d = val;
  } else {
    d = new Date(val);
  }
  if (!d || isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Data “solo calendario” in italiano per tabelle/dashboard (locale utente).
 * @param {*} val
 * @returns {string}
 */
export function formatDateLikeToItalianLongLocal(val) {
  const iso = dateLikeToLocalCalendarIso(val);
  return iso ? formatIsoDateToItalianLong(iso) : '';
}

/**
 * Es. "sabato 10 aprile 2026" (utile per intestazioni/dettaglio giornaliero).
 * @param {*} val
 * @returns {string}
 */
export function formatDateLikeToItalianLongWeekday(val) {
  const iso = dateLikeToLocalCalendarIso(val);
  if (!iso) return '';
  const parts = iso.split('-').map((x) => parseInt(x, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return '';
  const dt = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  if (isNaN(dt.getTime())) return '';
  const w = GIORNI_SETTIMANA[dt.getDay()];
  return `${w} ${formatIsoDateToItalianLong(iso)}`;
}

/**
 * Data/ora per elenchi (es. guasti): "10 aprile 2026, ore 14:30"
 * @param {*} val
 * @returns {string}
 */
export function formatDateTimeItalianReadable(val) {
  if (val == null || val === '') return '—';
  let d;
  if (typeof val === 'object' && typeof val.toDate === 'function') {
    try {
      d = val.toDate();
    } catch (e) {
      return '—';
    }
  } else if (typeof val === 'object' && val != null && val.seconds != null) {
    d = new Date(val.seconds * 1000);
  } else if (val instanceof Date) {
    d = val;
  } else {
    d = new Date(val);
  }
  if (!d || isNaN(d.getTime())) return '—';
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const datePart = formatIsoDateToItalianLong(`${y}-${mo}-${day}`);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${datePart}, ore ${hh}:${mm}`;
}

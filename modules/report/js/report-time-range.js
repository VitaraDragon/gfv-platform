/**
 * Periodi per report: annata agraria (11 nov – 10 nov), annata solare, intervallo personalizzato.
 *
 * «Anno di riferimento» (modalità agraria) = anno in cui finisce l'annata:
 * 2026 → 2025/26 = 11/11/2025 – 10/11/2026.
 */

/**
 * Etichetta corta annata agraria: 2026 → «2025/26».
 * @param {number} annoFine
 * @returns {string}
 */
export function labelAnnata(annoFine) {
  const y = Number(annoFine);
  if (!Number.isFinite(y)) return '';
  const startY = y - 1;
  const endShort = String(y).slice(-2);
  return `${startY}/${endShort}`;
}

/**
 * @param {Date} [refDate]
 * @returns {{ start: Date, end: Date, label: string }}
 */
export function getAgrarianYearBounds(refDate = new Date()) {
  const y = refDate.getFullYear();
  const m = refDate.getMonth();
  const d = refDate.getDate();
  let startY = y;
  if (m < 10 || (m === 10 && d < 11)) {
    startY = y - 1;
  }
  const endY = startY + 1;
  const start = new Date(startY, 10, 11, 0, 0, 0, 0);
  const end = new Date(endY, 10, 10, 23, 59, 59, 999);
  return {
    start,
    end,
    label: `Annata agraria ${labelAnnata(endY)} (11 nov – 10 nov)`
  };
}

/**
 * Confini annata agraria dall'anno di fine (anno di riferimento).
 * @param {number} annoFine es. 2026 → 11/11/2025 – 10/11/2026
 * @returns {{ start: Date, end: Date, label: string }}
 */
export function getAgrarianBoundsByEndYear(annoFine) {
  const y = Number(annoFine);
  if (!Number.isFinite(y)) {
    return getAgrarianYearBounds();
  }
  return getAgrarianYearBounds(new Date(y, 0, 15));
}

/**
 * Anno solare (1 gen – 31 dic) per l'anno di refDate.
 * @param {Date} [refDate]
 */
export function getSolarYearBounds(refDate = new Date()) {
  const y = refDate.getFullYear();
  const start = new Date(y, 0, 1, 0, 0, 0, 0);
  const end = new Date(y, 11, 31, 23, 59, 59, 999);
  return {
    start,
    end,
    label: `Anno solare ${y}`
  };
}

/**
 * Anno di riferimento corrente (selettore / apertura pagina).
 * Agraria: da 11/11 incluso → anno civile + 1 (fine annata in corso); altrimenti anno civile.
 * Solare: anno civile.
 *
 * @param {Date} [now]
 * @param {'agraria'|'solare'} [modo]
 * @returns {number}
 */
export function annoRiferimentoCorrente(now = new Date(), modo = 'agraria') {
  const d = now instanceof Date ? now : new Date();
  if (modo === 'solare') return d.getFullYear();
  const y = d.getFullYear();
  const m = d.getMonth();
  const day = d.getDate();
  if (m > 10 || (m === 10 && day >= 11)) return y + 1;
  return y;
}

/**
 * Opzioni selettore anno di riferimento (nessuna annata successiva).
 * Prima voce = annata in corso.
 *
 * @param {Date} [now]
 * @param {'agraria'|'solare'} [modo]
 * @param {{ n?: number }} [opts]
 * @returns {Array<{ value: number, label: string }>}
 */
export function annoRiferimentoOptions(now = new Date(), modo = 'agraria', opts = {}) {
  const n = Math.max(1, Math.min(20, Number(opts.n) || 8));
  const current = annoRiferimentoCorrente(now, modo);
  /** @type {Array<{ value: number, label: string }>} */
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const y = current - i;
    out.push({
      value: y,
      label: modo === 'solare' ? String(y) : labelAnnata(y)
    });
  }
  return out;
}

/**
 * @param {Date} start
 * @param {Date} end
 */
export function formatRangeIt(start, end) {
  try {
    const o = { day: 'numeric', month: 'long', year: 'numeric' };
    return `${start.toLocaleDateString('it-IT', o)} — ${end.toLocaleDateString('it-IT', o)}`;
  } catch (_) {
    return '';
  }
}

/**
 * Etichetta corta campagna set–ago: 2026 → «2025/26».
 * (Stesso formato corto di labelAnnata; la campagna «2025/2026» in anagrafica = annoFine 2026.)
 * @param {number} annoFine
 * @returns {string}
 */
export function labelCampagna(annoFine) {
  const y = Number(annoFine);
  if (!Number.isFinite(y)) return '';
  const startY = y - 1;
  const endShort = String(y).slice(-2);
  return `${startY}/${endShort}`;
}

/**
 * Confini campagna agricola IT (1 set – 31 ago) dall'anno di fine.
 * Stessa convenzione di getAgrarianYearBounds: fine a 23:59:59.999.
 * @param {number} annoFine es. 2026 → 1/9/2025 – 31/8/2026
 * @returns {{ start: Date, end: Date, label: string }}
 */
export function getCampagnaBounds(annoFine) {
  const y = Number(annoFine);
  if (!Number.isFinite(y)) {
    return getCampagnaBounds(campagnaCorrente());
  }
  const startY = y - 1;
  const start = new Date(startY, 8, 1, 0, 0, 0, 0);
  const end = new Date(y, 7, 31, 23, 59, 59, 999);
  return {
    start,
    end,
    label: `Campagna ${labelCampagna(y)} (1 set – 31 ago)`
  };
}

/**
 * Anno di fine della campagna in corso: da 1/9 incluso → anno civile + 1, altrimenti anno civile.
 * @param {Date} [now]
 * @returns {number}
 */
export function campagnaCorrente(now = new Date()) {
  const d = now instanceof Date ? now : new Date();
  const y = d.getFullYear();
  const m = d.getMonth();
  const day = d.getDate();
  if (m > 8 || (m === 8 && day >= 1)) return y + 1;
  return y;
}

/**
 * Opzioni selettore campagna (nessuna campagna futura). Prima voce = in corso.
 * @param {Date} [now]
 * @param {{ n?: number }} [opts]
 * @returns {Array<{ value: number, label: string }>}
 */
export function campagnaOptions(now = new Date(), opts = {}) {
  const n = Math.max(1, Math.min(20, Number(opts.n) || 8));
  const current = campagnaCorrente(now);
  /** @type {Array<{ value: number, label: string }>} */
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const y = current - i;
    out.push({
      value: y,
      label: `Campagna ${labelCampagna(y)}`
    });
  }
  return out;
}

/**
 * Elenco campagne da selezionata indietro (stessa forma di buildAnnate).
 * @param {number} annoFine anno di riferimento (= anno in cui finisce la campagna)
 * @param {{ n?: number, now?: Date }} [opts]
 * @returns {Array<{ id: string, label: string, startIso: string, endIso: string, inCorso: boolean, annoRiferimento: number }>}
 */
export function buildCampagne(annoFine, opts = {}) {
  const n = Math.max(1, Math.min(20, Number(opts.n) || 4));
  const now = opts.now instanceof Date ? opts.now : new Date();
  const y0 = Number(annoFine);
  if (!Number.isFinite(y0)) return [];

  /** @type {ReturnType<typeof buildCampagne>} */
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const y = y0 - i;
    const bounds = getCampagnaBounds(y);
    const startY = bounds.start.getFullYear();
    const startIso = formatLocalIsoDateCampagna(bounds.start);
    const endIso = formatLocalIsoDateCampagna(bounds.end);
    const inCorso = now.getTime() >= bounds.start.getTime()
      && now.getTime() <= bounds.end.getTime();
    out.push({
      id: `${startY}/${startY + 1}`,
      label: `Campagna ${labelCampagna(y)}`,
      startIso,
      endIso,
      inCorso,
      annoRiferimento: y
    });
  }
  return out;
}

/**
 * ISO locale YYYY-MM-DD (evita dipendenza da report-economici-aggregate).
 * @param {Date} d
 * @returns {string}
 */
function formatLocalIsoDateCampagna(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

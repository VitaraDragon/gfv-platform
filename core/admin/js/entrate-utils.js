/**
 * Helper puri per Vendite ed entrate (niente Firebase / I/O).
 * @module core/admin/js/entrate-utils
 */

/**
 * Converte Timestamp Firestore, Date o stringa in ISO `YYYY-MM-DD`.
 * Usato dalle etichette/filtri del selettore raccolte (evita `String(Timestamp)`).
 * @param {unknown} value
 * @returns {string}
 */
export function toIsoDate(value) {
  if (value == null || value === '') return '';

  if (typeof value === 'string') {
    const m = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return formatLocalIsoDate(parsed);
    return '';
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    return formatLocalIsoDate(value);
  }

  if (typeof value === 'object') {
    if (typeof value.toDate === 'function') {
      try {
        const d = value.toDate();
        if (d instanceof Date && !Number.isNaN(d.getTime())) return formatLocalIsoDate(d);
      } catch (_) {
        /* ignore */
      }
    }
    if (typeof value.seconds === 'number') {
      const ms = value.seconds * 1000 + Math.floor(Number(value.nanoseconds || 0) / 1e6);
      const d = new Date(ms);
      if (!Number.isNaN(d.getTime())) return formatLocalIsoDate(d);
    }
  }

  return '';
}

function formatLocalIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Sorgente campi per categoria prodotto (consegna senza raccolta).
 * @param {string} categoria
 * @returns {'vigneti'|'frutteti'|'terreni'|null}
 */
export function campiSourceForCategoria(categoria) {
  const c = String(categoria || '');
  if (c === 'uva') return 'vigneti';
  if (c === 'frutta') return 'frutteti';
  if (c === 'seminativo' || c === 'ortaggi') return 'terreni';
  return null;
}

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const ANNATA_YYYY_RE = /^\d{4}$/;

/**
 * Confini annata agraria del conferimento: Y → 11/11/Y – 10/11/Y+1.
 * @param {unknown} annata
 * @returns {{ startIso: string, endIso: string }|null}
 */
export function annataConferimentoBounds(annata) {
  const yRaw = String(annata == null ? '' : annata).trim();
  if (!ANNATA_YYYY_RE.test(yRaw)) return null;
  const y = Number(yRaw);
  const next = y + 1;
  return {
    startIso: `${y}-11-11`,
    endIso: `${next}-11-10`
  };
}

/**
 * Etichetta annata tipo «2025/26» (valore salvato invariato).
 * @param {unknown} annata
 * @returns {string}
 */
export function etichettaAnnataConferimento(annata) {
  const raw = String(annata == null ? '' : annata).trim();
  if (!ANNATA_YYYY_RE.test(raw)) return raw;
  const y = Number(raw);
  const next2 = String((y + 1) % 100).padStart(2, '0');
  return `${raw}/${next2}`;
}

/**
 * Testo banner salvataggio fuori periodo.
 * @param {string} [tipo]
 * @returns {string}
 */
export function testoAvvisoFuoriPeriodo(tipo) {
  if (tipo === 'consegna') return 'Consegna salvata, ma fuori dal periodo mostrato';
  return 'Entrata salvata, ma fuori dal periodo mostrato';
}

/**
 * @param {string} dayIso
 * @param {string} startIso
 * @param {string} endIso
 * @returns {boolean}
 */
function dayInPeriodInclusive(dayIso, startIso, endIso) {
  if (!ISO_DAY_RE.test(dayIso)) return false;
  if (startIso && dayIso < startIso) return false;
  if (endIso && dayIso > endIso) return false;
  return true;
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function movimentoDayIso(value) {
  const d = toIsoDate(value);
  return ISO_DAY_RE.test(d) ? d : '';
}

/**
 * Date valide dei movimenti collegati al conferimento (consegne + entrate).
 * @param {object} conf
 * @param {Array<object>} consegne
 * @param {Array<object>} entrate
 * @returns {string[]}
 */
function giorniMovimentiConferimento(conf, consegne, entrate) {
  const id = conf && conf.id != null ? String(conf.id) : '';
  if (!id) return [];
  const days = [];
  for (const c of consegne || []) {
    if (!c || String(c.conferimentoId || '') !== id) continue;
    const d = movimentoDayIso(c.data);
    if (d) days.push(d);
  }
  for (const e of entrate || []) {
    if (!e || String(e.conferimentoId || '') !== id) continue;
    const d = movimentoDayIso(e.data);
    if (d) days.push(d);
  }
  return days;
}

/**
 * Intersezione inclusiva di due intervalli ISO giorno.
 * @param {string} aStart
 * @param {string} aEnd
 * @param {string} bStart
 * @param {string} bEnd
 * @returns {boolean}
 */
function rangesIntersectInclusive(aStart, aEnd, bStart, bEnd) {
  if (!aStart || !aEnd || !bStart || !bEnd) return false;
  return aStart <= bEnd && bStart <= aEnd;
}

/**
 * True se il conferimento compare nel periodo (regole 1–3).
 * @param {object} conf
 * @param {Array<object>} consegne
 * @param {Array<object>} entrate
 * @param {string} startIso
 * @param {string} endIso
 * @returns {boolean}
 */
export function conferimentoCompareNelPeriodo(conf, consegne, entrate, startIso, endIso) {
  const days = giorniMovimentiConferimento(conf, consegne, entrate);
  if (days.length) {
    return days.some((d) => dayInPeriodInclusive(d, startIso, endIso));
  }
  const bounds = annataConferimentoBounds(conf && conf.annata);
  if (!bounds) return true;
  return rangesIntersectInclusive(bounds.startIso, bounds.endIso, startIso, endIso);
}

/**
 * Confronta due id conferimento per ordinamento lista periodo.
 * @param {object} a
 * @param {object} b
 * @returns {number}
 */
function compareConferimentiNelPeriodo(a, b) {
  const aNum = ANNATA_YYYY_RE.test(String((a && a.annata) || '').trim());
  const bNum = ANNATA_YYYY_RE.test(String((b && b.annata) || '').trim());
  if (aNum && !bNum) return -1;
  if (!aNum && bNum) return 1;
  if (aNum && bNum) {
    const ya = Number(String(a.annata).trim());
    const yb = Number(String(b.annata).trim());
    if (yb !== ya) return yb - ya;
  }
  const ida = String((a && a.id) || '');
  const idb = String((b && b.id) || '');
  if (ida < idb) return -1;
  if (ida > idb) return 1;
  return 0;
}

/**
 * Conferimenti visibili nel periodo, ordinati.
 * @param {Array<object>} conferimenti
 * @param {Array<object>} consegne
 * @param {Array<object>} entrate
 * @param {string} startIso
 * @param {string} endIso
 * @returns {Array<object>}
 */
export function conferimentiNelPeriodo(conferimenti, consegne, entrate, startIso, endIso) {
  return (conferimenti || [])
    .filter((c) => conferimentoCompareNelPeriodo(c, consegne, entrate, startIso, endIso))
    .slice()
    .sort(compareConferimentiNelPeriodo);
}

/**
 * True se esiste almeno un movimento collegato con data valida fuori periodo.
 * @param {object} conf
 * @param {Array<object>} consegne
 * @param {Array<object>} entrate
 * @param {string} startIso
 * @param {string} endIso
 * @returns {boolean}
 */
export function conferimentoHaMovimentiFuoriPeriodo(conf, consegne, entrate, startIso, endIso) {
  const days = giorniMovimentiConferimento(conf, consegne, entrate);
  return days.some((d) => !dayInPeriodInclusive(d, startIso, endIso));
}

/**
 * Mantiene la selezione se ancora in lista, altrimenti il primo; lista vuota → null.
 * @param {Array<string>} lista
 * @param {string|null|undefined} selectedId
 * @returns {string|null}
 */
export function scegliConferimento(lista, selectedId) {
  const ids = (lista || []).map((id) => String(id));
  if (!ids.length) return null;
  const sel = selectedId != null && selectedId !== '' ? String(selectedId) : '';
  if (sel && ids.includes(sel)) return sel;
  return ids[0];
}

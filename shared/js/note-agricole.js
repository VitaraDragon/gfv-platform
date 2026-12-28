/**
 * Note di campo: toglie gli identificativi tecnici Firestore lasciando lotti,
 * numeri ministeriali, date e dosi.
 * @module shared/js/note-agricole
 */

const ID_FIRESTORE_20 = /\(([A-Za-z0-9]{20})\)/g;
const ID_FIRESTORE_8_PUNTINI = /\(([A-Za-z0-9]{8})(?:…|\.\.\.)\)/g;
const ID_FIRESTORE_28 = /\(([A-Za-z0-9]{28})\)/g;

/**
 * @param {unknown} testo
 * @returns {string}
 */
export function pulisciNoteDaIdTecnici(testo) {
  let t = String(testo == null ? '' : testo);
  if (!t.trim()) return '';
  t = t.replace(ID_FIRESTORE_20, '');
  t = t.replace(ID_FIRESTORE_28, '');
  t = t.replace(ID_FIRESTORE_8_PUNTINI, '');
  return t
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/\s+\./g, '.')
    .trim();
}

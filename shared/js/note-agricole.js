/**
 * Note di campo: toglie gli identificativi tecnici Firestore lasciando lotti,
 * numeri ministeriali, date e dosi.
 * @module shared/js/note-agricole
 */

const ID_FIRESTORE_20 = /\(([A-Za-z0-9]{20})\)/g;
const ID_FIRESTORE_8_PUNTINI = /\(([A-Za-z0-9]{8})(?:…|\.\.\.)\)/g;
const ID_FIRESTORE_28 = /\(([A-Za-z0-9]{28})\)/g;
const UUID_FIRESTORE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/**
 * @param {unknown} testo
 * @returns {string}
 */
export function pulisciNoteDaIdTecnici(testo) {
  let t = String(testo == null ? '' : testo);
  if (!t.trim()) return '';
  const solo = t.trim();
  if (/^Scarico da trattamento\s+\w+\s*\([^)]*\)\s*\.?$/i.test(solo)) {
    return 'Scarico da trattamento (registrato automaticamente)';
  }
  t = t.replace(/Scarico da trattamento\s+(\w+)\s*\([^)]*\)/gi, 'Scarico da trattamento ($1)');
  t = t.replace(ID_FIRESTORE_20, '');
  t = t.replace(ID_FIRESTORE_28, '');
  t = t.replace(ID_FIRESTORE_8_PUNTINI, '');
  t = t.replace(UUID_FIRESTORE, '');
  t = t.replace(/\(\s*(?:…|\.\.\.)\s*\)/g, '');
  return t
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/\s+\./g, '.')
    .trim();
}

/**
 * Plurale italiano e conteggio (solo visualizzazione).
 * @module shared/js/plurale-it
 */

/**
 * @param {*} n
 * @param {string} singolare
 * @param {string} pluraleForm
 * @returns {string}
 */
export function plurale(n, singolare, pluraleForm) {
  const num = Number(n) || 0;
  return num === 1 ? singolare : pluraleForm;
}

/**
 * @param {*} n
 * @param {string} singolare
 * @param {string} pluraleForm
 * @returns {string}
 */
export function fraseConteggio(n, singolare, pluraleForm) {
  const num = Number(n) || 0;
  return `${num} ${plurale(num, singolare, pluraleForm)}`;
}

/**
 * Coda di un elenco troncato: 1 → "1 altro" / "1 altra"; N ≥ 2 → "altri N" / "altre N".
 * @param {*} n
 * @param {'m'|'f'} [genere]
 * @returns {string}
 */
export function fraseAltriEccedenti(n, genere) {
  const num = Number(n) || 0;
  if (num <= 0) return '';
  const femminile = genere === 'f';
  if (num === 1) return femminile ? '1 altra' : '1 altro';
  return (femminile ? 'altre ' : 'altri ') + num;
}
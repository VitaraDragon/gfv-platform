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
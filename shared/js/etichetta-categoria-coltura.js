/**
 * Etichette categoria coltura in UI (i dati restano invariati, es. Ortive).
 * @module shared/js/etichetta-categoria-coltura
 */

const DISPLAY = { Ortive: 'Orticole', ortive: 'Orticole' };

/**
 * @param {*} categoria
 * @returns {string}
 */
export function etichettaCategoriaColtura(categoria) {
  const raw = String(categoria || '').trim();
  if (!raw) return raw;
  if (DISPLAY[raw]) return DISPLAY[raw];
  if (raw.toLowerCase() === 'ortive') return 'Orticole';
  return raw;
}
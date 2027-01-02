/**
 * Etichetta leggibile della gravità guasto (solo visualizzazione).
 * Il valore salvato resta "grave" / "non-grave".
 * @module shared/js/etichetta-gravita-guasto
 */

/**
 * @param {*} gravita
 * @returns {string}
 */
export function etichettaGravitaGuasto(gravita) {
  const g = String(gravita == null ? '' : gravita).trim().toLowerCase();
  if (!g) return '';
  if (g === 'non-grave' || g === 'non grave') return 'non grave';
  if (g === 'grave') return 'grave';
  return g.replace(/-/g, ' ');
}

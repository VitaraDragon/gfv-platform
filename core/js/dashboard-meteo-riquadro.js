/**
 * Riquadro meteo in Home: visibile con modulo Meteo, oppure invito sul piano Free.
 * @module core/js/dashboard-meteo-riquadro
 */

/**
 * @param {{ planId?: string, hasMeteoModule?: boolean }} opts
 * @returns {boolean}
 */
export function deveMostrareRiquadroMeteoHome(opts) {
  const o = opts || {};
  const planId = String(o.planId || '').toLowerCase();
  if (planId === 'free') return true;
  return o.hasMeteoModule === true;
}

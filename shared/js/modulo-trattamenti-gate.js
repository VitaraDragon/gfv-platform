/**
 * Gate unico del modulo Trattamenti (Fase 1).
 * Puro: nessun Firestore. Nessun chiamante finché l'Opzione A resta spenta.
 * @module shared/js/modulo-trattamenti-gate
 */

import { hasModuleAccessFromTenant } from '../../core/utils/module-access-resolver.js';

export const MODULO_TRATTAMENTI_ID = 'trattamenti';

/** Interruttore unico dell'Opzione A. Spento finché non si decidono prezzi e i tenant esistenti. */
export const MODULO_TRATTAMENTI_GATING_ATTIVO = false;

/** Regola di retrocompatibilità predisposta, non attiva. */
export const MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA = false;

/**
 * Campo dedicato del tenant, da scrivere in futuro solo con Admin SDK.
 * Oggi nessun tenant lo ha.
 * @param {object|null|undefined} tenant
 * @returns {boolean}
 */
export function retrocompatTrattamentiTenant(tenant) {
  return !!(tenant && tenant.trattamentiRetrocompat === true);
}

/**
 * Con l'interruttore spento è true per tutti: le pagine non cambiano.
 * @param {object|null|undefined} tenant
 * @param {Date} [now]
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean }} [options]
 *   `options` serve ai test, per accendere l'interruttore senza cambiare le costanti.
 * @returns {boolean}
 */
export function isModuloTrattamentiAttivo(tenant, now = new Date(), options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return true;

  if (hasModuleAccessFromTenant(tenant, MODULO_TRATTAMENTI_ID, now)) return true;

  const retrocompatAttiva = opts.retrocompatAttiva ?? MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA;
  if (retrocompatAttiva && retrocompatTrattamentiTenant(tenant)) return true;

  return false;
}

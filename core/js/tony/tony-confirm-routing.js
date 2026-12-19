/** Pure helpers — instradamento conferme cortesi (testabili senza DOM). */

import { checkFarewellIntent, tonyIsConfirmOrCourtesyConfirm } from './tony-congedo.js';

function normalizeOfferText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[''`´’]/g, '')
    .trim();
}

/**
 * Tony ha appena offerto di aprire / portare / mostrare una pagina.
 * @param {string} text
 * @returns {boolean}
 */
export function tonyLastTonyTextOffersOpen(text) {
  var t = normalizeOfferText(text);
  if (!t) return false;
  if (/vuoi aprire/.test(t)) return true;
  if (/vuoi (che )?(ti )?(apra|porti|mostri)/.test(t)) return true;
  if (/aprire la pagina/.test(t)) return true;
  if (/ti porto |apro (la |il |i |le )/.test(t)) return true;
  return false;
}

/**
 * Offerta specifica: aprire il modulo Meteo.
 * @param {string} text
 * @returns {boolean}
 */
export function tonyLastTonyTextOffersMeteoModule(text) {
  var t = normalizeOfferText(text);
  if (!t) return false;
  if (!/\bmeteo\b/.test(t)) return false;
  return tonyLastTonyTextOffersOpen(text) || /aprire il modulo meteo|modulo meteo/.test(t);
}

/**
 * Offerta di riepilogo dashboard.
 * @param {string} text
 * @returns {boolean}
 */
export function tonyLastTonyTextOffersRiassunto(text) {
  var t = String(text || '');
  return /vuoi che ti faccia un riassunto|preferisci procedere tu|chiedimi il dettaglio/i.test(t);
}

/**
 * Ultimo messaggio Tony è un riepilogo/area già consegnato (non una proposta da eseguire).
 * @param {string} text
 * @returns {boolean}
 */
export function tonyLastTonyTextLooksLikeRiassunto(text) {
  var t = String(text || '');
  if (!t) return false;
  if (tonyLastTonyTextOffersOpen(t)) return false;
  return /meteo\s*:|tutto in ordine|tutto a posto|da controllare oggi|senza prezzo|ore da validare|lavori in corso|non vedo criticit|botte di ferro|non ci sono lavori programmati|entrate ancora senza prezzo/i.test(t);
}

/**
 * @param {{
 *   lastTonyText?: string,
 *   offeredRiassunto?: boolean,
 *   proactiveOfferFresh?: boolean,
 *   confirmDialogOpen?: boolean,
 *   pendingNavigation?: object|null
 * }} [opts]
 * @returns {boolean}
 */
export function tonyComputeTonyOffriva(opts) {
  opts = opts || {};
  if (opts.offeredRiassunto) return true;
  if (opts.proactiveOfferFresh) return true;
  if (opts.confirmDialogOpen) return true;
  if (opts.pendingNavigation) return true;
  if (tonyLastTonyTextOffersRiassunto(opts.lastTonyText)) return true;
  if (tonyLastTonyTextOffersOpen(opts.lastTonyText)) return true;
  return false;
}

/**
 * Decide se una conferma cortese esegue l'azione in sospeso, il riepilogo o il congedo.
 * @param {string} text
 * @param {{
 *   lastTonyText?: string,
 *   offeredRiassunto?: boolean,
 *   proactiveOfferFresh?: boolean,
 *   confirmDialogOpen?: boolean,
 *   pendingNavigation?: object|null,
 *   tonyHaGiaRisposto?: boolean
 * }} [opts]
 * @returns {{ kind: string, pending?: object|null }}
 */
export function tonyResolveConfirmTurn(text, opts) {
  opts = opts || {};
  var confirm = tonyIsConfirmOrCourtesyConfirm(text);
  var offriva = tonyComputeTonyOffriva(opts);

  if (confirm && (opts.confirmDialogOpen || opts.pendingNavigation)) {
    return { kind: 'execute_pending', pending: opts.pendingNavigation || null };
  }
  if (confirm && tonyLastTonyTextOffersMeteoModule(opts.lastTonyText)) {
    return { kind: 'open_meteo' };
  }
  if (confirm && opts.proactiveOfferFresh) {
    return { kind: 'execute_proactive_open' };
  }
  if (
    confirm &&
    (opts.offeredRiassunto || tonyLastTonyTextOffersRiassunto(opts.lastTonyText)) &&
    !tonyLastTonyTextOffersOpen(opts.lastTonyText)
  ) {
    return { kind: 'riassunto' };
  }
  if (
    confirm &&
    tonyLastTonyTextLooksLikeRiassunto(opts.lastTonyText) &&
    !opts.confirmDialogOpen &&
    !opts.pendingNavigation &&
    !opts.proactiveOfferFresh
  ) {
    return { kind: 'courtesy_ack' };
  }
  if (checkFarewellIntent(text, { tonyHaGiaRisposto: opts.tonyHaGiaRisposto, tonyOffriva: offriva })) {
    return { kind: 'farewell' };
  }
  return { kind: 'none' };
}

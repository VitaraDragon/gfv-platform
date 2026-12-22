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
 * Offerta specifica: aprire il modulo Meteo. «Dal menu puoi aprire il modulo Meteo» è un'istruzione, non un'offerta.
 * @param {string} text
 * @returns {boolean}
 */
export function tonyLastTonyTextOffersMeteoModule(text) {
  var t = normalizeOfferText(text);
  if (!t) return false;
  if (!/\bmeteo\b/.test(t)) return false;
  if (tonyLastTonyTextOffersOpen(text)) return true;
  if (/\bdal menu\b/.test(t)) return false;
  return /\b(vuoi|preferisci|posso|ti va)\b[^.!?]{0,60}\bmodulo meteo\b|\bmodulo meteo\s*\?/.test(t);
}

/**
 * Tony ha appena parlato del modulo o del riquadro Meteo (anche solo per spiegare come aprirlo a mano).
 * @param {string} text
 * @returns {boolean}
 */
export function tonyLastTonyTextMentionsMeteoModule(text) {
  return /\b(modulo|riquadro) meteo\b/.test(normalizeOfferText(text));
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
 *   tonyHaGiaRisposto?: boolean,
 *   tonyAdvancedActive?: boolean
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
  // Senza Tony Avanzato confermato attivo Tony non apre pagine: «ok grazie» dopo il meteo è solo cortesia.
  if (confirm && opts.tonyAdvancedActive !== true && tonyLastTonyTextMentionsMeteoModule(opts.lastTonyText)) {
    return { kind: 'courtesy_ack' };
  }
  if (confirm && opts.tonyAdvancedActive === true && tonyLastTonyTextOffersMeteoModule(opts.lastTonyText)) {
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

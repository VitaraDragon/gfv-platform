/**
 * Lavori ammessi nel menu «Lavoro corrente» della segnalazione guasti.
 * Solo assegnato, in corso e attivo. Niente rinviati, sospesi o chiusi.
 *
 * @module core/js/lavoro-corrente-guasto
 */

const STATI_LAVORO_CORRENTE_GUASTO = new Set(['assegnato', 'in_corso', 'attivo']);

/**
 * @param {object|string|null|undefined} lavoroOStato
 * @returns {boolean}
 */
export function isLavoroCorrenteSegnalazioneGuasto(lavoroOStato) {
  const stato = typeof lavoroOStato === 'string'
    ? lavoroOStato
    : String((lavoroOStato && lavoroOStato.stato) || 'assegnato');
  return STATI_LAVORO_CORRENTE_GUASTO.has(stato.trim());
}

/**
 * @param {Array<object>} lavori
 * @returns {Array<object>}
 */
export function filtraLavoriCorrentiSegnalazioneGuasto(lavori) {
  return (Array.isArray(lavori) ? lavori : []).filter((lavoro) => isLavoroCorrenteSegnalazioneGuasto(lavoro));
}

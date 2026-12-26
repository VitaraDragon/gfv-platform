/**
 * Parser deterministico di gravità e stato guasti dalle domande a Tony.
 * Il valore salvato resta "grave" / "non-grave"; in risposta si usa solo linguaggio naturale.
 * Allineato a functions/tony-guasti-context.js.
 * @module shared/js/filtro-guasti-tony
 */

/**
 * @param {string} [message]
 * @returns {string}
 */
export function normalizeFiltroGuastiMsg(message) {
  return String(message || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[''`´’]/g, '')
    .replace(/-/g, ' ')
    .replace(/[?!.,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * @param {string} [message]
 * @returns {'grave'|'non-grave'|'tutti'}
 */
export function filtroGravitaGuastiDaMessaggio(message) {
  const m = normalizeFiltroGuastiMsg(message);
  if (!m) return 'tutti';
  if (/\bnon\s+grav[ei]\b/.test(m)) return 'non-grave';
  if (/\b(liev[ei]|piccol[oi]|non\s+bloccant[ei])\b/.test(m)) return 'non-grave';
  if (/\bgrav[ei]\b/.test(m) && !/\bnon\s+grav/.test(m)) return 'grave';
  if (/\bbloccant[ei]\b/.test(m) && !/\bnon\s+bloccant/.test(m)) return 'grave';
  if (/\bferm[oi]\b/.test(m) && !/\bnon\s+ferm/.test(m)) return 'grave';
  return 'tutti';
}

/**
 * @param {string} [message]
 * @returns {'aperti'|'risolti'|'tutti'}
 */
export function filtroStatoGuastiDaMessaggio(message) {
  const m = normalizeFiltroGuastiMsg(message);
  if (!m) return 'aperti';
  if (/\b(risolt[oi]|riparat[oi]|chius[oi])\b/.test(m)) return 'risolti';
  const haStatoAperto = /\b(apert[oi]|in corso|da riparare|da risolvere|attiv[oi]|adesso|ora)\b/.test(m);
  if (/\btutti i guasti\b/.test(m) && !haStatoAperto) return 'tutti';
  return 'aperti';
}

/**
 * @param {*} gravita
 * @returns {'grave'|'non-grave'|''}
 */
export function gravitaGuastoSalvata(gravita) {
  const g = String(gravita == null ? '' : gravita).trim().toLowerCase().replace(/_/g, '-');
  if (g === 'grave' || g === 'alta' || g === 'bloccante') return 'grave';
  if (g === 'non-grave' || g === 'non grave' || g === 'lieve' || g === 'bassa') return 'non-grave';
  return '';
}

/**
 * @param {*} stato
 * @returns {boolean}
 */
export function isGuastoRisoltoTony(stato) {
  const s = String(stato == null ? '' : stato).trim().toLowerCase();
  return s === 'risolto' || s === 'riparato' || s === 'chiuso';
}

/**
 * @param {*} stato
 * @returns {boolean}
 */
export function isGuastoApertoTony(stato) {
  const s = String(stato == null ? '' : stato).trim().toLowerCase() || 'in-attesa';
  return s !== 'risolto' && s !== 'annullato' && s !== 'riparato' && s !== 'chiuso';
}

/**
 * @param {Array<object>} guasti
 * @param {{ gravita?: string, stato?: string }} [filtri]
 * @returns {Array<object>}
 */
export function filtraGuastiPerGravitaEStato(guasti, filtri) {
  const f = filtri || {};
  const gravita = f.gravita === 'grave' || f.gravita === 'non-grave' ? f.gravita : 'tutti';
  const stato = f.stato === 'risolti' || f.stato === 'tutti' ? f.stato : 'aperti';
  return (Array.isArray(guasti) ? guasti : []).filter(function (g) {
    if (!g) return false;
    if (stato === 'aperti' && !isGuastoApertoTony(g.stato)) return false;
    if (stato === 'risolti' && !isGuastoRisoltoTony(g.stato)) return false;
    if (stato === 'tutti' && String(g.stato || '').trim().toLowerCase() === 'annullato') return false;
    if (gravita === 'tutti') return true;
    return gravitaGuastoSalvata(g.gravita) === gravita;
  });
}

/**
 * Il briefing locale della Dashboard copre solo i guasti aperti (con eventuale filtro di gravità).
 * @param {string} [message]
 * @param {object|null|undefined} briefing
 * @returns {boolean}
 */
export function tonyDashboardPuoRispondereGuastiInLocale(message, briefing) {
  const stato = filtroStatoGuastiDaMessaggio(message);
  if (stato === 'risolti' || stato === 'tutti') return false;
  const gravita = filtroGravitaGuastiDaMessaggio(message);
  if (gravita === 'tutti') return true;
  return !!(briefing && Array.isArray(briefing.guastiApertiElenco));
}

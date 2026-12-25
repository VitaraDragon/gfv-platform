/**
 * Catalogo unico degli stati macchina, con etichette in italiano.
 * Le chiavi interne restano quelle salvate; in schermata non si mostrano mai.
 * @module core/services/macchina-stati
 */

export const STATI_MACCHINA = Object.freeze([
  'disponibile',
  'in_uso',
  'in_manutenzione',
  'guasto',
  'guasto-lavoro-in-corso',
  'dismesso'
]);

const ETICHETTE = Object.freeze({
  disponibile: 'Disponibile',
  in_uso: 'In uso',
  in_manutenzione: 'In manutenzione',
  guasto: 'Guasto',
  'guasto-lavoro-in-corso': 'Guasto (lavoro in corso)',
  dismesso: 'Dismesso'
});

const ETICHETTE_CON_ICONA = Object.freeze({
  disponibile: '✅ Disponibile',
  in_uso: '🔄 In uso',
  in_manutenzione: '🔧 In manutenzione',
  guasto: '❌ Guasto',
  'guasto-lavoro-in-corso': '⚠️ Guasto (lavoro in corso)',
  dismesso: '🗑️ Dismesso'
});

/**
 * @param {unknown} stato
 * @returns {string}
 */
export function normalizzaStatoMacchina(stato) {
  const testo = String(stato == null ? '' : stato).trim().toLowerCase();
  if (testo === 'in-uso') return 'in_uso';
  if (testo === 'in-manutenzione') return 'in_manutenzione';
  return testo;
}

/**
 * @param {unknown} stato
 * @returns {boolean}
 */
export function isStatoMacchinaValido(stato) {
  const n = normalizzaStatoMacchina(stato);
  return !n || STATI_MACCHINA.includes(n);
}

/**
 * @param {unknown} stato
 * @param {{ icone?: boolean }} [options]
 * @returns {string}
 */
export function etichettaStatoMacchina(stato, options = {}) {
  const n = normalizzaStatoMacchina(stato);
  if (!n) return '—';
  const mappa = options && options.icone ? ETICHETTE_CON_ICONA : ETICHETTE;
  return mappa[n] || 'Stato sconosciuto';
}

/**
 * Classe CSS del badge stato, allineata alle liste standalone.
 * @param {unknown} stato
 * @returns {string}
 */
export function classeBadgeStatoMacchina(stato) {
  const n = normalizzaStatoMacchina(stato);
  if (n === 'disponibile') return 'badge-disponibile';
  if (n === 'in_uso') return 'badge-in-uso';
  if (n === 'in_manutenzione') return 'badge-manutenzione';
  if (n === 'guasto' || n === 'guasto-lavoro-in-corso') return 'badge-guasto';
  if (n === 'dismesso') return 'badge-dismesso';
  return '';
}

/**
 * Badge HTML con etichetta italiana. Mai la chiave grezza.
 * @param {unknown} stato
 * @param {(value: unknown) => string} [escapeHtml]
 * @returns {string}
 */
export function htmlBadgeStatoMacchina(stato, escapeHtml) {
  const label = etichettaStatoMacchina(stato);
  const safe = typeof escapeHtml === 'function' ? escapeHtml(label) : String(label);
  const cls = classeBadgeStatoMacchina(stato);
  return cls ? '<span class="badge ' + cls + '">' + safe + '</span>' : safe;
}

/**
 * Mezzo fermo per guasto grave o per guasto mentre il lavoro è ancora in corso.
 * @param {unknown} stato
 * @returns {boolean}
 */
export function isStatoMacchinaGuasto(stato) {
  const n = normalizzaStatoMacchina(stato);
  return n === 'guasto' || n === 'guasto-lavoro-in-corso';
}

/**
 * Chiudere un lavoro non deve rimettere disponibile un mezzo ancora fermo.
 * @param {unknown} stato
 * @returns {boolean}
 */
export function statoMacchinaBloccaLiberazione(stato) {
  const n = normalizzaStatoMacchina(stato);
  return n === 'guasto' || n === 'guasto-lavoro-in-corso' || n === 'in_manutenzione';
}

/**
 * Un secondo guasto non grave non declassa un mezzo già in guasto grave.
 * @param {{ statoAttuale?: unknown, gravita?: unknown }} input
 * @returns {string}
 */
export function statoMacchinaDopoSegnalazione({ statoAttuale, gravita } = {}) {
  const attuale = normalizzaStatoMacchina(statoAttuale);
  const proposto = String(gravita || '').toLowerCase() === 'non-grave'
    ? 'guasto-lavoro-in-corso'
    : 'guasto';
  if (attuale === 'guasto') return 'guasto';
  return proposto;
}

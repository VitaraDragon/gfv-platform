/**
 * Risoluzione tariffe operai (puro, senza Firebase) — condiviso labour/Economici.
 * Nei Report: solo tariffa personalizzata o config tipo tenant; nessun default 10/12/15.
 * @module modules/report/services/report-labour-tariffe-resolve
 */

/**
 * Risolve tariffa oraria operaio (personalizzata → config tipo). Senza fallback numerico.
 * @param {object|null} tariffeOperai
 * @param {object|null} operaio
 * @returns {{ tariffa: number|null, fromConfig: boolean }}
 */
export function resolveTariffaOperaio(tariffeOperai, operaio) {
  if (operaio && operaio.tariffaPersonalizzata != null && operaio.tariffaPersonalizzata !== '') {
    const n = Number(operaio.tariffaPersonalizzata);
    if (!Number.isNaN(n) && n > 0) return { tariffa: n, fromConfig: true };
  }
  const tipo = (operaio && operaio.tipoOperaio) || null;
  if (tariffeOperai && tipo && tariffeOperai[tipo] != null && tariffeOperai[tipo] !== '') {
    const n = Number(tariffeOperai[tipo]);
    if (!Number.isNaN(n) && n > 0) return { tariffa: n, fromConfig: true };
  }
  return { tariffa: null, fromConfig: false };
}

/**
 * @param {object|null} tariffeOperai
 * @param {object|null} user
 * @returns {{ tariffa: number|null, fromConfig: boolean, missing: boolean }}
 */
export function resolveTariffaOperaioWithMissing(tariffeOperai, user) {
  if (!user) {
    return { tariffa: null, fromConfig: false, missing: true };
  }
  const { tariffa, fromConfig } = resolveTariffaOperaio(tariffeOperai, user);
  return { tariffa, fromConfig, missing: !fromConfig };
}

/**
 * Nota UI/export per ore escluse dal costo.
 * @param {number|null|undefined} ore
 * @returns {string|null}
 */
export function noteOreSenzaTariffa(ore) {
  const n = Number(ore);
  if (!(n > 0) || Number.isNaN(n)) return null;
  const rounded = Math.round(n * 100) / 100;
  const nLabel = Number.isInteger(rounded)
    ? String(rounded)
    : String(rounded).replace('.', ',');
  return `${nLabel} h senza tariffa escluse`;
}

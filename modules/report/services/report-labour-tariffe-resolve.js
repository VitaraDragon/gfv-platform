/**
 * Risoluzione tariffe operai (puro, senza Firebase) — condiviso labour/Economici.
 * @module modules/report/services/report-labour-tariffe-resolve
 */

export const TARIFFE_OPERAI_DEFAULT = {
  semplice: 10.0,
  specializzato: 12.0,
  trattorista: 15.0,
  meccanico: 14.0,
  elettricista: 14.0,
  altro: 10.0
};

/**
 * Risolve tariffa oraria operaio (personalizzata → config tipo → default).
 * @param {object|null} tariffeOperai
 * @param {object|null} operaio
 * @returns {{ tariffa: number, fromConfig: boolean }}
 */
export function resolveTariffaOperaio(tariffeOperai, operaio) {
  if (operaio && operaio.tariffaPersonalizzata != null && operaio.tariffaPersonalizzata !== '') {
    return { tariffa: Number(operaio.tariffaPersonalizzata), fromConfig: true };
  }
  const tipo = (operaio && operaio.tipoOperaio) || null;
  if (tariffeOperai && tipo && tariffeOperai[tipo] != null) {
    return { tariffa: Number(tariffeOperai[tipo]), fromConfig: true };
  }
  if (tipo && TARIFFE_OPERAI_DEFAULT[tipo] != null) {
    return { tariffa: TARIFFE_OPERAI_DEFAULT[tipo], fromConfig: false };
  }
  return { tariffa: 10.0, fromConfig: false };
}

/**
 * @param {object|null} tariffeOperai
 * @param {object|null} user
 * @returns {{ tariffa: number, fromConfig: boolean, missing: boolean }}
 */
export function resolveTariffaOperaioWithMissing(tariffeOperai, user) {
  if (!user) {
    return { tariffa: 10, fromConfig: false, missing: true };
  }
  const { tariffa, fromConfig } = resolveTariffaOperaio(tariffeOperai, user);
  const missing = !fromConfig && user.tariffaPersonalizzata == null
    && !tariffeOperai && !user.tipoOperaio;
  return { tariffa, fromConfig, missing: !!missing };
}

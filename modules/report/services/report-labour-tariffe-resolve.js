/**
 * Risoluzione tariffe operai (puro, senza Firebase) — condiviso labour/Economici.
 * Nei Report: solo tariffa personalizzata o config tipo tenant; nessun default 10/12/15.
 * @module modules/report/services/report-labour-tariffe-resolve
 */

/** Conservato per eventuali letture legacy fuori path Report; i resolve Report non lo usano. */
export const TARIFFE_OPERAI_DEFAULT = {
  semplice: 10.0,
  specializzato: 12.0,
  trattorista: 15.0,
  meccanico: 14.0,
  elettricista: 14.0,
  altro: 10.0
};

/**
 * Risolve tariffa oraria operaio (personalizzata → config tipo). Senza fallback numerico.
 * @param {object|null} tariffeOperai
 * @param {object|null} operaio
 * @returns {{ tariffa: number|null, fromConfig: boolean }}
 */
export function resolveTariffaOperaio(tariffeOperai, operaio) {
  if (operaio && operaio.tariffaPersonalizzata != null && operaio.tariffaPersonalizzata !== '') {
    const n = Number(operaio.tariffaPersonalizzata);
    if (!Number.isNaN(n)) return { tariffa: n, fromConfig: true };
  }
  const tipo = (operaio && operaio.tipoOperaio) || null;
  if (tariffeOperai && tipo && tariffeOperai[tipo] != null && tariffeOperai[tipo] !== '') {
    const n = Number(tariffeOperai[tipo]);
    if (!Number.isNaN(n)) return { tariffa: n, fromConfig: true };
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

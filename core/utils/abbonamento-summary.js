/**
 * Parti del riepilogo Abbonamento (prove vs «nessun modulo»).
 * Il prezzo resta calcolato a parte sui soli moduli/bundle pagati.
 * @module core/utils/abbonamento-summary
 */

import { MODULE_TRIAL_DAYS, isTrialRecordActive } from './module-access-resolver.js';

/**
 * Data di fine prova: dalla callable, altrimenti oggi + giorni di prova.
 * @param {object|null|undefined} startData
 * @param {Date} [now]
 * @param {number} [trialDays]
 * @returns {string|*}
 */
export function endsAtProvaDaRisposta(startData, now = new Date(), trialDays = MODULE_TRIAL_DAYS) {
  if (startData && startData.endsAt) return startData.endsAt;
  const days = Number(trialDays) > 0 ? Number(trialDays) : MODULE_TRIAL_DAYS;
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Scrive subito la prova attiva sul tenant locale, usando il modulo cliccato.
 * @param {object|null|undefined} tenantData
 * @param {string} moduleId
 * @param {object|null|undefined} startData
 * @param {Date} [now]
 * @returns {object}
 */
export function applicaProvaModuloSuTenant(tenantData, moduleId, startData, now = new Date()) {
  const tenant = Object.assign({}, tenantData || {});
  const trials = Object.assign({}, tenant.moduleTrials || {});
  trials[moduleId] = Object.assign({}, trials[moduleId] || {}, {
    status: 'active',
    endsAt: endsAtProvaDaRisposta(startData, now),
  });
  tenant.moduleTrials = trials;
  return tenant;
}

/**
 * Se la rilettura è indietro, rimette la prova appena avviata.
 * @param {object|null|undefined} tenantRiletto
 * @param {string} moduleId
 * @param {object|null|undefined} tenantConProvaLocale
 * @returns {object|null|undefined}
 */
export function conservaProvaLocaleSeRiletturaIndietro(tenantRiletto, moduleId, tenantConProvaLocale) {
  const localRecord =
    tenantConProvaLocale && tenantConProvaLocale.moduleTrials
      ? tenantConProvaLocale.moduleTrials[moduleId]
      : null;
  if (!isTrialRecordActive(localRecord)) return tenantRiletto;
  const rereadRecord =
    tenantRiletto && tenantRiletto.moduleTrials ? tenantRiletto.moduleTrials[moduleId] : null;
  if (isTrialRecordActive(rereadRecord)) return tenantRiletto;
  return applicaProvaModuloSuTenant(tenantRiletto, moduleId, { endsAt: localRecord.endsAt });
}

/**
 * @param {{
 *   effectiveModules?: string[],
 *   trialModuleIds?: string[],
 *   trialLabels?: string[]
 * }} input
 * @returns {{
 *   showNessunModuloAttivo: boolean,
 *   trialBlockText: string|null
 * }}
 */
export function buildAbbonamentoSummaryTrialState(input = {}) {
  const effective = Array.isArray(input.effectiveModules) ? input.effectiveModules : [];
  const trialIds = Array.isArray(input.trialModuleIds) ? input.trialModuleIds : [];
  const labels = Array.isArray(input.trialLabels) ? input.trialLabels : [];

  let trialBlockText = null;
  if (trialIds.length > 0) {
    const body = labels.length > 0 ? labels.join('; ') : trialIds.join('; ');
    trialBlockText = `In prova (${trialIds.length}): ${body}`;
  }

  return {
    showNessunModuloAttivo: effective.length === 0,
    trialBlockText,
  };
}

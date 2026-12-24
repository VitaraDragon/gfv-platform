/**
 * Login E2E sui tenant multi-mese.
 * @module tests/e2e/sim/helpers/multimese-login
 */

import {
  loginAsManagerFromDevPage,
  pickManifestEntry,
} from './sim-login.js';
import {
  gotoDirect,
  loginDiretto,
  loginPayloadFromEntry,
  personaByRole,
} from './login-diretto.js';

export const TEMPLATE_MULTIMESE = 'lab-multimese-completo';
export const TEMPLATE_DIARIO = 'lab-multimese-diario-trattamenti';

export const ORTICOLE_HUB_PATH =
  '/modules/orticole/views/orticole-dashboard-standalone.html?emulator=1';
export const ORTICOLE_IMPIANTO_PATH =
  '/modules/orticole/views/impianto-standalone.html?emulator=1';
export const ORTICOLE_LAVORAZIONI_PATH =
  '/modules/orticole/views/lavorazioni-standalone.html?emulator=1';
export const ORTICOLE_RACCOLTA_PATH =
  '/modules/orticole/views/raccolta-standalone.html?emulator=1';
export const ORTICOLE_TRATTAMENTI_PATH =
  '/modules/orticole/views/trattamenti-standalone.html?emulator=1';
export const HUB_TRATTAMENTI_PATH =
  '/modules/trattamenti/views/trattamenti-hub-standalone.html?emulator=1';
export const ABBONAMENTO_PATH =
  '/core/admin/abbonamento-standalone.html?emulator=1';
export const REPORT_DASHBOARD_PATH =
  '/modules/report/views/report-dashboard-standalone.html?emulator=1';
export const VM_PIANO_PATH =
  '/modules/vendemmia-meccanica/views/piano-stagione-standalone.html?emulator=1';

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} templateId
 */
export async function loginManagerTemplate(page, templateId, target) {
  const entry = await loginAsManagerFromDevPage(page, {
    preferTemplateId: templateId,
    preferSeedComplete: true,
  });
  if (target) await gotoDirect(page, target);
  return entry;
}

/**
 * @param {object} entry
 * @param {string} role
 */
export function personasByRole(entry, role) {
  const list = Array.isArray(entry && entry.personas) ? entry.personas : [];
  return list.filter((p) => Array.isArray(p.ruoli) && p.ruoli.includes(role));
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {object} entry
 * @param {object} persona
 * @param {string} target
 */
export async function loginPersona(page, entry, persona, target) {
  const payload = loginPayloadFromEntry(entry, persona);
  await loginDiretto(page, payload, target);
}

export { pickManifestEntry, personaByRole };

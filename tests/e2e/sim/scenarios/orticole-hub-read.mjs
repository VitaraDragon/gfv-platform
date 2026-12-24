/**
 * Hub Orticole: cicli, lavorazioni, raccolte, trattamenti.
 * @module tests/e2e/sim/scenarios/orticole-hub-read
 */

import {
  loginManagerTemplate,
  ORTICOLE_HUB_PATH,
  ORTICOLE_IMPIANTO_PATH,
  ORTICOLE_LAVORAZIONI_PATH,
  ORTICOLE_RACCOLTA_PATH,
  ORTICOLE_TRATTAMENTI_PATH,
  TEMPLATE_MULTIMESE,
} from '../helpers/multimese-login.js';
import { attachConsoleGuard, expectNoConsoleErrors } from '../helpers/console-guard.js';

async function waitHeading(page, fragment) {
  await page.locator('h1').filter({ hasText: fragment }).waitFor({ timeout: 45_000 });
}

export async function runOrticoleHubReadAssertions(page, expect) {
  const bag = attachConsoleGuard(page);
  await loginManagerTemplate(page, TEMPLATE_MULTIMESE, ORTICOLE_HUB_PATH);
  await waitHeading(page, 'Orticole');
  await expect(page.locator('#stat-campagne')).toBeVisible();
  await page.waitForFunction(() => {
    const el = document.getElementById('stat-campagne');
    const txt = (el?.textContent || '').trim();
    return txt && txt !== '—';
  }, { timeout: 45_000 });
  const campagne = (await page.locator('#stat-campagne').textContent()) || '';
  expect(campagne.trim()).not.toBe('—');

  await page.goto(ORTICOLE_IMPIANTO_PATH);
  await waitHeading(page, 'Semina e trapianto');

  await page.goto(ORTICOLE_LAVORAZIONI_PATH);
  await waitHeading(page, 'Lavorazioni');

  await page.goto(ORTICOLE_RACCOLTA_PATH);
  await waitHeading(page, 'Raccolta');

  await page.goto(ORTICOLE_TRATTAMENTI_PATH);
  await waitHeading(page, 'Trattamenti');

  expectNoConsoleErrors(bag, expect);
}

/**
 * Scadenze macchine, guasti con GPS, promemoria.
 * @module tests/e2e/sim/scenarios/scadenze-macchine-gps-read
 */

import {
  DASHBOARD_PATH,
  GUASTI_LIST_PATH,
  SCADENZE_LIST_PATH,
} from '../helpers/sim-login.js';
import { loginManagerTemplate, TEMPLATE_MULTIMESE } from '../helpers/multimese-login.js';
import { attachConsoleGuard, expectNoConsoleErrors } from '../helpers/console-guard.js';

export async function runScadenzeMacchineGpsReadAssertions(page, expect) {
  const bag = attachConsoleGuard(page);
  await loginManagerTemplate(page, TEMPLATE_MULTIMESE, SCADENZE_LIST_PATH);
  await page.locator('h1').filter({ hasText: 'Scadenze' }).waitFor({ timeout: 45_000 });
  await page.waitForFunction(() => {
    const container = document.getElementById('table-container');
    if (!container || container.querySelector('.loading')) return false;
    return container.querySelectorAll('.scadenze-table tbody tr, .status-dot').length >= 1;
  }, { timeout: 45_000 });

  const dots = page.locator('.status-dot');
  expect(await dots.count()).toBeGreaterThan(0);

  await page.goto(GUASTI_LIST_PATH);
  await page.locator('h1').filter({ hasText: /Guasti|Officina/i }).waitFor({ timeout: 45_000 });
  const bodyGuasti = (await page.locator('body').textContent()) || '';
  expect(bodyGuasti.length).toBeGreaterThan(20);

  await page.goto(DASHBOARD_PATH);
  await page.locator('h1, .dashboard, #dashboard').first().waitFor({ timeout: 45_000 });
  const dash = (await page.locator('body').textContent()) || '';
  expect(/scaden|promemoria|manutenz|in arrivo/i.test(dash)).toBeTruthy();

  expectNoConsoleErrors(bag, expect);
}

/**
 * Report 90 giorni, vendemmia meccanica con zone escluse, ricerca storico.
 * @module tests/e2e/sim/scenarios/report-storico-ricerca-read
 */

import { ATTIVITA_LIST_PATH } from '../helpers/sim-login.js';
import {
  loginManagerTemplate,
  REPORT_DASHBOARD_PATH,
  TEMPLATE_MULTIMESE,
  VM_PIANO_PATH,
} from '../helpers/multimese-login.js';
import { attachConsoleGuard, expectNoConsoleErrors } from '../helpers/console-guard.js';

export async function runReportStoricoRicercaReadAssertions(page, expect) {
  const bag = attachConsoleGuard(page);
  await loginManagerTemplate(page, TEMPLATE_MULTIMESE, REPORT_DASHBOARD_PATH);
  await page.locator('h1').first().waitFor({ timeout: 45_000 });
  const reportText = (await page.locator('body').textContent()) || '';
  expect(reportText.length).toBeGreaterThan(40);

  await page.goto(VM_PIANO_PATH);
  await page.locator('h1').filter({ hasText: /Piano Stagione/i }).waitFor({ timeout: 45_000 });
  const piano = (await page.locator('body').textContent()) || '';
  expect(/ettar|esclus|vendemm/i.test(piano)).toBeTruthy();

  await page.goto(ATTIVITA_LIST_PATH);
  await page.locator('h1').filter({ hasText: /Diario|Attività/i }).waitFor({ timeout: 45_000 });

  const coltura = page.locator('#filter-coltura');
  if (await coltura.count()) {
    const options = coltura.locator('option');
    const n = await options.count();
    if (n > 1) {
      const val = await options.nth(1).getAttribute('value');
      if (val) await coltura.selectOption(val);
    }
  }

  const oggi = new Date();
  const da = new Date(oggi);
  da.setDate(da.getDate() - 90);
  const iso = (d) => d.toISOString().slice(0, 10);
  if (await page.locator('#filter-data-da').count()) {
    await page.locator('#filter-data-da').fill(iso(da));
    await page.locator('#filter-data-a').fill(iso(oggi));
  }

  await page.waitForFunction(() => {
    const container = document.getElementById('attivita-container');
    if (!container) return false;
    if (/Caricamento/i.test(container.textContent || '')) return false;
    return true;
  }, { timeout: 45_000 });

  expectNoConsoleErrors(bag, expect);
}

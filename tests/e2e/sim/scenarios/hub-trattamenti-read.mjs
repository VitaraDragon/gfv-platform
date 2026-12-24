/**
 * Hub unico Trattamenti: registro, Compila / Modifica.
 * @module tests/e2e/sim/scenarios/hub-trattamenti-read
 */

import {
  HUB_TRATTAMENTI_PATH,
  loginManagerTemplate,
  TEMPLATE_MULTIMESE,
} from '../helpers/multimese-login.js';
import { attachConsoleGuard, expectNoConsoleErrors } from '../helpers/console-guard.js';

export async function runHubTrattamentiReadAssertions(page, expect) {
  const bag = attachConsoleGuard(page);
  await loginManagerTemplate(page, TEMPLATE_MULTIMESE, HUB_TRATTAMENTI_PATH);
  await page.locator('h1').filter({ hasText: 'Registro trattamenti' }).waitFor({ timeout: 45_000 });
  await page.waitForFunction(() => {
    const stato = (document.getElementById('hub-stato')?.textContent || '').trim();
    const app = document.getElementById('hub-app');
    if (stato && /non disponibile|riservato|Accesso non disponibile/i.test(stato) && app?.hidden) {
      return true;
    }
    return app && !app.hidden;
  }, { timeout: 45_000 });

  const stato = ((await page.locator('#hub-stato').textContent()) || '').trim();
  if (/non disponibile|riservato/i.test(stato)) {
    throw new Error(`Hub trattamenti non aperto: ${stato}`);
  }

  await page.locator('#filter-modo-periodo').selectOption('custom');
  const oggi = new Date();
  const da = new Date(oggi);
  da.setDate(da.getDate() - 90);
  const iso = (d) => {
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${day}`;
  };
  await page.locator('#date-from').fill(iso(da));
  await page.locator('#date-to').fill(iso(oggi));

  await page.waitForFunction(() => {
    const kpi = (document.getElementById('kpi-totale')?.textContent || '').trim();
    return kpi && kpi !== '—';
  }, { timeout: 45_000 });

  const totale = (await page.locator('#kpi-totale').textContent()) || '';
  expect(totale.trim()).not.toBe('—');

  const corpo = page.locator('#registro-corpo');
  await corpo.waitFor({ timeout: 45_000 });
  const rows = corpo.locator('tr');
  expect(await rows.count()).toBeGreaterThan(0);

  const testoCorpo = (await page.locator('#registro-corpo').textContent()) || '';
  const testoSchede = (await page.locator('#registro-schede').textContent()) || '';
  expect(/Compila|Modifica/.test(`${testoCorpo} ${testoSchede}`)).toBeTruthy();

  expectNoConsoleErrors(bag, expect);
}

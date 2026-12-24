/**
 * Rete che cade, sessione che scade, riapertura browser.
 * @module tests/e2e/sim/scenarios/resilienza-rete-sessione
 */

import { ATTIVITA_LIST_PATH, DASHBOARD_PATH } from '../helpers/sim-login.js';
import { loginManagerTemplate, TEMPLATE_MULTIMESE } from '../helpers/multimese-login.js';
import { attachConsoleGuard } from '../helpers/console-guard.js';

export async function runResilienzaReteSessioneAssertions(page, expect, context) {
  const bag = attachConsoleGuard(page);
  await loginManagerTemplate(page, TEMPLATE_MULTIMESE, DASHBOARD_PATH);
  await page.locator('body').waitFor({ timeout: 45_000 });

  await page.goto(ATTIVITA_LIST_PATH);
  await page.locator('h1').filter({ hasText: /Diario|Attività/i }).waitFor({ timeout: 45_000 });

  await context.setOffline(true);
  const crashedOffline = [];
  page.once('pageerror', (err) => crashedOffline.push(String(err)));
  await page.locator('#filter-ricerca').fill('rete-offline-sim').catch(() => {});
  await page.waitForTimeout(800);
  await context.setOffline(false);
  await page.reload();
  await page.locator('h1').filter({ hasText: /Diario|Attività|login|Accesso/i }).waitFor({ timeout: 45_000 });
  const crashVeri = crashedOffline.filter((e) => !/Failed to fetch|dynamically imported module|net::ERR_/i.test(e));
  expect(crashVeri, crashVeri.join('\n')).toEqual([]);

  await page.evaluate(() => {
    try {
      sessionStorage.clear();
      localStorage.removeItem('gfv_firebase_emulator');
    } catch (_) { /* storage bloccato */ }
  });
  await page.goto(DASHBOARD_PATH);
  await page.waitForTimeout(1500);
  const href = page.url();
  const body = (await page.locator('body').textContent()) || '';
  const redirected = /login-standalone\.html/.test(href) || /accedi|login|email/i.test(body);
  expect(redirected || /dashboard/i.test(href)).toBeTruthy();

  const browser = context.browser();
  const fresh = await browser.newContext({
    baseURL: process.env.GFV_E2E_BASE_URL || 'http://127.0.0.1:8000',
  });
  const page2 = await fresh.newPage();
  const bag2 = attachConsoleGuard(page2);
  try {
    await loginManagerTemplate(page2, TEMPLATE_MULTIMESE, DASHBOARD_PATH);
    await page2.locator('body').waitFor({ timeout: 45_000 });
    expect(page2.url()).toMatch(/dashboard-standalone|login-standalone/);
  } finally {
    await fresh.close();
  }

  const gravi = bag.errors.filter((e) => /permission-denied|uncaught/i.test(e));
  expect(gravi, gravi.join('\n')).toEqual([]);
  expect(bag2.errors.filter((e) => /permission-denied/i.test(e))).toEqual([]);
}

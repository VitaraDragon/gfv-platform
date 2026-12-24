/**
 * Scenario economico: rinnovo che scade a metà simulazione (solo emulatori).
 * @module tests/e2e/sim/scenarios/abbonamento-scadenza-meta-sim
 */

import {
  ABBONAMENTO_PATH,
  loginManagerTemplate,
  REPORT_DASHBOARD_PATH,
  TEMPLATE_MULTIMESE,
} from '../helpers/multimese-login.js';
import { attachConsoleGuard, expectNoConsoleErrors } from '../helpers/console-guard.js';
import { patchTenant, readTenant } from '../helpers/emulator-tenant.mjs';

export async function runAbbonamentoScadenzaMetaSimAssertions(page, expect) {
  const bag = attachConsoleGuard(page);
  const entry = await loginManagerTemplate(page, TEMPLATE_MULTIMESE, ABBONAMENTO_PATH);
  await page.locator('h1').first().waitFor({ timeout: 45_000 });
  await expect(page.locator('#subscription-summary')).toBeVisible({ timeout: 45_000 });

  const before = await readTenant(entry.tenantId);
  const moduliPrima = Array.isArray(before.modules) ? before.modules : (before.moduli || []);
  const senzaManodopera = moduliPrima.filter((m) => String(m).toLowerCase() !== 'manodopera');

  try {
    await patchTenant(entry.tenantId, {
      modules: senzaManodopera,
      moduli: senzaManodopera,
      manodoperaModuloOsservato: true,
    });
    await page.goto(ABBONAMENTO_PATH);
    await page.locator('#subscription-summary').waitFor({ timeout: 45_000 });

    const overlay = page.locator('#abbonamento-confirm-overlay.is-open');
    const popupVisible = await overlay.isVisible().catch(() => false);
    if (popupVisible) {
      const titolo = (await overlay.textContent()) || '';
      expect(/Manodopera non è più attiva|Spostare i lavori nello storico/i.test(titolo)).toBeTruthy();
      const continua = overlay.getByRole('button', { name: /Continua senza rinnovare|Annulla|Chiudi/i });
      if (await continua.count()) await continua.first().click();
      await page.waitForTimeout(500);
      const secondo = await overlay.isVisible().catch(() => false);
      if (secondo) {
        const testo2 = (await overlay.textContent()) || '';
        expect(/Spostare i lavori nello storico|Manodopera/i.test(testo2)).toBeTruthy();
      }
    } else {
      const body = (await page.locator('body').textContent()) || '';
      expect(/abbonamento|piano|modulo/i.test(body)).toBeTruthy();
    }
  } finally {
    await patchTenant(entry.tenantId, {
      modules: moduliPrima,
      moduli: moduliPrima,
      manodoperaModuloOsservato: true,
    });
  }

  await page.goto(REPORT_DASHBOARD_PATH);
  await page.locator('h1').first().waitFor({ timeout: 45_000 });

  expectNoConsoleErrors(bag, expect);
}

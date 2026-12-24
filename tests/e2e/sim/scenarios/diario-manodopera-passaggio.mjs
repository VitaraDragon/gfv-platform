/**
 * Attiva Manodopera sul tenant Diario e verifica disattivazione Diario.
 * Solo emulatori.
 * @module tests/e2e/sim/scenarios/diario-manodopera-passaggio
 */

import { ATTIVITA_LIST_PATH, GESTIONE_LAVORI_PATH } from '../helpers/sim-login.js';
import { loginManagerTemplate, TEMPLATE_DIARIO } from '../helpers/multimese-login.js';
import { attachConsoleGuard, expectNoConsoleErrors } from '../helpers/console-guard.js';
import { patchTenant, readTenant } from '../helpers/emulator-tenant.mjs';

export async function runDiarioManodoperaPassaggioAssertions(page, expect) {
  const bag = attachConsoleGuard(page);
  const entry = await loginManagerTemplate(page, TEMPLATE_DIARIO, ATTIVITA_LIST_PATH);
  await page.locator('h1').filter({ hasText: /Diario|Attività/i }).waitFor({ timeout: 45_000 });

  const before = await readTenant(entry.tenantId);
  const moduliPrima = Array.isArray(before.modules) ? before.modules : (before.moduli || []);
  expect(moduliPrima.map((m) => String(m).toLowerCase())).not.toContain('manodopera');

  const moduliDopo = Array.from(new Set([...moduliPrima, 'manodopera']));
  try {
    await patchTenant(entry.tenantId, {
      modules: moduliDopo,
      moduli: moduliDopo,
      manodoperaModuloOsservato: true,
    });

    await page.goto(ATTIVITA_LIST_PATH);
    await page.locator('h1').filter({ hasText: /Diario|Attività/i }).waitFor({ timeout: 45_000 });
    const body = (await page.locator('body').textContent()) || '';
    const storico = /storico/i.test(body) || (await page.locator('body').getAttribute('data-gfv-diario')) === 'storico';
    const addBtn = page.getByRole('button', { name: /Aggiungi Attività/i });
    const addVisible = await addBtn.isVisible().catch(() => false);
    expect(storico || !addVisible).toBeTruthy();

    await page.goto(GESTIONE_LAVORI_PATH);
    await page.waitForURL(/gestione-lavori-standalone\.html|attivita-standalone\.html/, { timeout: 45_000 });
  } finally {
    await patchTenant(entry.tenantId, {
      modules: moduliPrima,
      moduli: moduliPrima,
    });
  }

  expectNoConsoleErrors(bag, expect);
}

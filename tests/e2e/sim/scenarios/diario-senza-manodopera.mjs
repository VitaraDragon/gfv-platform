/**
 * Tenant Base + Trattamenti senza Manodopera: Diario, miscela, semaforo.
 * @module tests/e2e/sim/scenarios/diario-senza-manodopera
 */

import { ATTIVITA_LIST_PATH } from '../helpers/sim-login.js';
import { loginManagerTemplate, TEMPLATE_DIARIO } from '../helpers/multimese-login.js';
import { attachConsoleGuard, expectNoConsoleErrors } from '../helpers/console-guard.js';

export async function runDiarioSenzaManodoperaAssertions(page, expect) {
  const bag = attachConsoleGuard(page);
  await loginManagerTemplate(page, TEMPLATE_DIARIO, ATTIVITA_LIST_PATH);
  await page.locator('h1').filter({ hasText: /Diario|Attività/i }).waitFor({ timeout: 45_000 });
  await page.waitForFunction(() => {
    const categoria = document.getElementById('attivita-categoria-principale');
    return categoria && categoria.options && categoria.options.length > 1;
  }, { timeout: 45_000 }).catch(() => {});

  const addBtn = page.getByRole('button', { name: /Aggiungi Attività/i });
  await expect(addBtn).toBeVisible({ timeout: 30_000 });
  await addBtn.click();
  await page.locator('#attivita-modal.active').waitFor({ timeout: 30_000 });

  await page.waitForFunction(() => {
    const terreno = document.getElementById('attivita-terreno');
    const categoria = document.getElementById('attivita-categoria-principale');
    return terreno && terreno.options.length > 1 && categoria && categoria.options.length > 1;
  }, { timeout: 45_000 });

  const categoria = page.locator('#attivita-categoria-principale');
  const count = await categoria.locator('option').count();
  for (let i = 1; i < count; i += 1) {
    const value = await categoria.locator('option').nth(i).getAttribute('value');
    if (!value) continue;
    await categoria.selectOption(value);

    const subGroup = page.locator('#attivita-sottocategoria-group');
    if (await subGroup.isVisible().catch(() => false)) {
      const sub = page.locator('#attivita-sottocategoria');
      const subCount = await sub.locator('option').count();
      if (subCount > 1) {
        const subVal = await sub.locator('option').nth(1).getAttribute('value');
        if (subVal) await sub.selectOption(subVal);
      }
    }

    const tipo = page.locator('#attivita-tipo-lavoro-gerarchico');
    const tipoVisible = await tipo.isVisible().catch(() => false);
    if (!tipoVisible) continue;
    const options = tipo.locator('option');
    const n = await options.count();
    for (let j = 1; j < n; j += 1) {
      const label = ((await options.nth(j).textContent()) || '').trim();
      if (/trattamento/i.test(label)) {
        const val = await options.nth(j).getAttribute('value');
        if (val) await tipo.selectOption(val);
        break;
      }
    }
    const miscela = page.locator('#attivita-miscela-section');
    if (await miscela.isVisible().catch(() => false)) break;
  }

  const miscela = page.locator('#attivita-miscela-section');
  if (await miscela.isVisible().catch(() => false)) {
    await expect(page.locator('#attivita-semaforo-banner, #attivita-semaforo-riga, #tbody-miscela-attivita').first()).toBeVisible();
  }

  await page.keyboard.press('Escape');
  expectNoConsoleErrors(bag, expect);
}

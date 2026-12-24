/**
 * Concorrenza 10 operai su cellulare ↔ capisquadra/manager.
 * Due ondate da 5 per proteggere la RAM, scritture concorrenti sullo stesso tenant.
 * @module tests/e2e/sim/scenarios/concorrenza-10-operai-mobile
 */

import {
  FIELD_WORKSPACE_PATH,
  GESTIONE_LAVORI_PATH,
  GUASTI_LIST_PATH,
  SEGNALAZIONE_GUASTI_PATH,
  VALIDAZIONE_ORE_PATH,
} from '../helpers/sim-login.js';
import {
  loginManagerTemplate,
  loginPersona,
  personasByRole,
  pickManifestEntry,
  TEMPLATE_MULTIMESE,
} from '../helpers/multimese-login.js';
import { attachConsoleGuard } from '../helpers/console-guard.js';
import { REPORT_DASHBOARD_PATH } from '../helpers/multimese-login.js';

const MOBILE = { width: 390, height: 844 };

async function operaioTurno(browser, entry, operaio, index) {
  const context = await browser.newContext({
    viewport: MOBILE,
    geolocation: { latitude: 45.512 + index * 0.001, longitude: 11.718 + index * 0.001 },
    permissions: ['geolocation'],
    baseURL: process.env.GFV_E2E_BASE_URL || 'http://127.0.0.1:8000',
  });
  const page = await context.newPage();
  const bag = attachConsoleGuard(page);
  const esito = { email: operaio.email, ok: false, errori: bag.errors };
  try {
    await loginPersona(page, entry, operaio, FIELD_WORKSPACE_PATH);
    await page.locator('body').waitFor({ timeout: 45_000 });
    const testo = (await page.locator('body').textContent()) || '';
    if (/permission-denied|non hai i permessi/i.test(testo)) {
      throw new Error(`permesso negato per ${operaio.email}`);
    }

    if (index < 2) {
      await page.goto(SEGNALAZIONE_GUASTI_PATH);
      await page.locator('#guasto-includi-posizione').check().catch(() => {});
      await page.locator('#btn-gps-posizione').click().catch(() => {});
      const tipoGenerico = page.locator('#tipo-generico');
      if (await tipoGenerico.count()) {
        await tipoGenerico.check();
        await tipoGenerico.dispatchEvent('change');
      }
      if (await page.locator('#guasto-ubicazione').count()) {
        await page.locator('#guasto-ubicazione').fill(`Campo operaio ${index + 1}`);
      }
      if (await page.locator('#guasto-tipo-problema').count()) {
        await page.locator('#guasto-tipo-problema').selectOption({ index: 1 }).catch(() => {});
      }
      if (await page.locator('#gravita-non-grave').count()) {
        await page.locator('#gravita-non-grave').check();
      }
      if (await page.locator('#guasto-dettagli').count()) {
        await page.locator('#guasto-dettagli').fill(`Guasto concorrente GPS operaio ${index + 1}`);
      }
      const submit = page.locator('#segnala-guasto-form button[type="submit"]');
      if (await submit.count()) await submit.click();
    }

    if (index === 2) {
      const assenzaBtn = page.getByRole('button', { name: /Segnala assenza/i });
      if (await assenzaBtn.count()) {
        await assenzaBtn.click();
        if (await page.locator('#assenza-segnala-tipo').count()) {
          await page.locator('#assenza-segnala-tipo').selectOption('malattia');
        }
        if (await page.locator('#assenza-segnala-giorno').count()) {
          await page.locator('#assenza-segnala-giorno').fill(new Date().toISOString().slice(0, 10));
        }
        const send = page.locator('#segnala-assenza-form button[type="submit"]');
        if (await send.count()) await send.click();
      }
    }

    esito.ok = true;
  } catch (err) {
    esito.errore = String(err && err.message ? err.message : err);
  } finally {
    await context.close();
  }
  return esito;
}

export async function runConcorrenza10OperaiMobileAssertions(page, expect, browser) {
  const managerBag = attachConsoleGuard(page);
  const entry = await loginManagerTemplate(page, TEMPLATE_MULTIMESE, GESTIONE_LAVORI_PATH);
  await page.locator('h1').filter({ hasText: /lavori/i }).waitFor({ timeout: 45_000 });

  const picked = await pickManifestEntry(page, {
    preferTemplateId: TEMPLATE_MULTIMESE,
    requirePersonas: true,
  });
  const operai = personasByRole(picked, 'operaio');
  expect(operai.length).toBeGreaterThanOrEqual(10);
  const dieci = operai.slice(0, 10);

  const primaOndata = await Promise.all(dieci.slice(0, 5).map((op, i) => operaioTurno(browser, picked, op, i)));
  const secondaOndata = await Promise.all(dieci.slice(5, 10).map((op, i) => operaioTurno(browser, picked, op, i + 5)));
  const tutti = [...primaOndata, ...secondaOndata];
  const falliti = tutti.filter((r) => !r.ok);
  expect(falliti, JSON.stringify(falliti)).toEqual([]);

  const capi = personasByRole(picked, 'caposquadra');
  if (capi[0]) {
    const ctxCapo = await browser.newContext({
      viewport: MOBILE,
      baseURL: process.env.GFV_E2E_BASE_URL || 'http://127.0.0.1:8000',
    });
    const pageCapo = await ctxCapo.newPage();
    try {
      await loginPersona(pageCapo, picked, capi[0], FIELD_WORKSPACE_PATH);
      await pageCapo.locator('body').waitFor({ timeout: 45_000 });
    } finally {
      await ctxCapo.close();
    }
  }

  await loginManagerTemplate(page, TEMPLATE_MULTIMESE, GUASTI_LIST_PATH);
  await page.locator('h1').first().waitFor({ timeout: 45_000 });
  await loginManagerTemplate(page, TEMPLATE_MULTIMESE, VALIDAZIONE_ORE_PATH);
  await page.locator('h1').first().waitFor({ timeout: 45_000 });
  await loginManagerTemplate(page, TEMPLATE_MULTIMESE, REPORT_DASHBOARD_PATH);
  await page.locator('h1').first().waitFor({ timeout: 45_000 });
  await page.goto(GESTIONE_LAVORI_PATH);
  await page.locator('h1').filter({ hasText: /lavori/i }).waitFor({ timeout: 45_000 });

  const permessi = managerBag.errors.filter((e) => /permission-denied/i.test(e));
  expect(permessi, permessi.join('\n')).toEqual([]);
  expect(entry.tenantId).toBe(picked.tenantId);
}

import { test, expect } from './helpers/gfv-test.js';
import { runDiarioManodoperaPassaggioAssertions } from './scenarios/diario-manodopera-passaggio.mjs';

test.describe('Simulatore multi-mese — passaggio Diario / Manodopera', () => {
  test('attivazione Manodopera disattiva il Diario', async ({ page }) => {
    test.setTimeout(120_000);
    await runDiarioManodoperaPassaggioAssertions(page, expect);
  });
});

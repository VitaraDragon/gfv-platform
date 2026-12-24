import { test, expect } from './helpers/gfv-test.js';
import { runDiarioSenzaManodoperaAssertions } from './scenarios/diario-senza-manodopera.mjs';

test.describe('Simulatore multi-mese — Diario senza Manodopera', () => {
  test('attività e trattamento con miscela e semaforo', async ({ page }) => {
    test.setTimeout(120_000);
    await runDiarioSenzaManodoperaAssertions(page, expect);
  });
});

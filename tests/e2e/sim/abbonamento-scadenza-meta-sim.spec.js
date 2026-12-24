import { test, expect } from './helpers/gfv-test.js';
import { runAbbonamentoScadenzaMetaSimAssertions } from './scenarios/abbonamento-scadenza-meta-sim.mjs';

test.describe('Simulatore multi-mese — abbonamento', () => {
  test('rinnovo che scade a metà simulazione', async ({ page }) => {
    test.setTimeout(120_000);
    await runAbbonamentoScadenzaMetaSimAssertions(page, expect);
  });
});

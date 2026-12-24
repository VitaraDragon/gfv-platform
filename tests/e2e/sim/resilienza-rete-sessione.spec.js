import { test, expect } from './helpers/gfv-test.js';
import { runResilienzaReteSessioneAssertions } from './scenarios/resilienza-rete-sessione.mjs';

test.describe('Simulatore multi-mese — resilienza', () => {
  test('rete che cade, sessione che scade, riapertura browser', async ({ page, context }) => {
    test.setTimeout(150_000);
    await runResilienzaReteSessioneAssertions(page, expect, context);
  });
});

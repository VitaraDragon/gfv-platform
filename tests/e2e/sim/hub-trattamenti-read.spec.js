import { test, expect } from './helpers/gfv-test.js';
import { runHubTrattamentiReadAssertions } from './scenarios/hub-trattamenti-read.mjs';

test.describe('Simulatore multi-mese — hub Trattamenti', () => {
  test('registro, righe da compilare e compilate', async ({ page }) => {
    test.setTimeout(120_000);
    await runHubTrattamentiReadAssertions(page, expect);
  });
});

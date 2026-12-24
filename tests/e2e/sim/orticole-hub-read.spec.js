import { test, expect } from './helpers/gfv-test.js';
import { runOrticoleHubReadAssertions } from './scenarios/orticole-hub-read.mjs';

test.describe('Simulatore multi-mese — hub Orticole', () => {
  test('hub, cicli, lavorazioni, raccolte e trattamenti', async ({ page }) => {
    test.setTimeout(120_000);
    await runOrticoleHubReadAssertions(page, expect);
  });
});

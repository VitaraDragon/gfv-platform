import { test, expect } from './helpers/gfv-test.js';
import { runImportTerreniSinteticoAssertions } from './scenarios/import-terreni-sintetico.mjs';

test.describe('Simulatore multi-mese — import terreni', () => {
  test('GeoJSON e CSV sintetici dal modal piano colturale', async ({ page }) => {
    test.setTimeout(120_000);
    await runImportTerreniSinteticoAssertions(page, expect);
  });
});

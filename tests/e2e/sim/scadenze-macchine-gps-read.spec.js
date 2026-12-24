import { test, expect } from './helpers/gfv-test.js';
import { runScadenzeMacchineGpsReadAssertions } from './scenarios/scadenze-macchine-gps-read.mjs';

test.describe('Simulatore multi-mese — scadenze e GPS', () => {
  test('scadenze macchine, guasti con GPS e promemoria', async ({ page }) => {
    test.setTimeout(120_000);
    await runScadenzeMacchineGpsReadAssertions(page, expect);
  });
});

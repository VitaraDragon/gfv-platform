import { test, expect } from './helpers/gfv-test.js';
import { runReportStoricoRicercaReadAssertions } from './scenarios/report-storico-ricerca-read.mjs';

test.describe('Simulatore multi-mese — report e storico', () => {
  test('report 90 giorni, zone escluse e ricerca per coltura e data', async ({ page }) => {
    test.setTimeout(120_000);
    await runReportStoricoRicercaReadAssertions(page, expect);
  });
});

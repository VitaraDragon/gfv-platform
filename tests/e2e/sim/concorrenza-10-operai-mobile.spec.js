import { test, expect } from './helpers/gfv-test.js';
import { runConcorrenza10OperaiMobileAssertions } from './scenarios/concorrenza-10-operai-mobile.mjs';

test.describe('Simulatore multi-mese — concorrenza 10 operai', () => {
  test('dieci operai sul cellulare, capisquadra e manager', async ({ page, browser }) => {
    test.setTimeout(300_000);
    await runConcorrenza10OperaiMobileAssertions(page, expect, browser);
  });
});

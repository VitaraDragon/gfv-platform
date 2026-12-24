/**
 * Playwright E2E — GFV Farm Simulator v4 (browser su stack locale).
 * Prerequisiti: npm run sim:emulators + npm start + tenant sim_* in manifest (sim:run).
 * Esecuzione locale: `npm run sim:e2e` (scripts/sim-e2e-run.mjs). CLI nativa: `npm run sim:e2e:pw`.
 */
import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.GFV_E2E_BASE_URL || 'http://127.0.0.1:8000';
const isExplore =
  process.env.GFV_E2E_MODE === 'explore' || process.env.GFV_E2E_FAST === '1';
/** Spec multi-mese: solo explore. Il progetto seriale (app-update) riesegue sim-chromium e altrimenti li farebbe entrare nel gate. */
const EXPLORE_ONLY_SPECS = [
  /orticole-hub-read\.spec\.js/,
  /hub-trattamenti-read\.spec\.js/,
  /diario-senza-manodopera\.spec\.js/,
  /diario-manodopera-passaggio\.spec\.js/,
  /scadenze-macchine-gps-read\.spec\.js/,
  /report-storico-ricerca-read\.spec\.js/,
  /abbonamento-scadenza-meta-sim\.spec\.js/,
  /import-terreni-sintetico\.spec\.js/,
  /resilienza-rete-sessione\.spec\.js/,
  /concorrenza-10-operai-mobile\.spec\.js/,
];
/** Locale: Chrome di sistema (no download). CI: `sim:e2e:install` + Chromium bundled. */
const browserChannel =
  process.env.GFV_E2E_BROWSER_CHANNEL || (process.env.CI ? undefined : 'chrome');

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 1,
  reporter: [
    ['list'],
    ['./tests/e2e/sim/reporters/sim-diagnostic-reporter.mjs'],
  ],
  timeout: isExplore ? 45_000 : 120_000,
  expect: { timeout: isExplore ? 12_000 : 45_000 },
  use: {
    baseURL,
    ...(browserChannel ? { channel: browserChannel } : {}),
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
  },
  projects: [
    {
      name: 'sim-chromium',
      workers: process.env.CI ? 2 : 1,
      testMatch: /tests\/e2e\/sim\/.*\.spec\.js/,
      testIgnore: [
        /app-update\.spec\.js/,
        /manodopera-migrazione\.spec\.js/,
        ...(isExplore ? [] : EXPLORE_ONLY_SPECS),
      ],
    },
    {
      name: 'sim-serial',
      workers: 1,
      dependencies: ['sim-chromium'],
      testMatch: /tests\/e2e\/sim\/(app-update|manodopera-migrazione)\.spec\.js/,
    },
  ],
});

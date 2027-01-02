import { defineConfig, configDefaults } from 'vitest/config';
import { resolve } from 'path';
import vue from '@vitejs/plugin-vue';

/**
 * Test che avviano un emulatore Firebase o il simulatore.
 * Restano lanciabili con: npx vitest run --config vitest.emulator.config.js
 */
export const EMULATOR_TEST_FILES = [
  'tests/simulator/**',
  'tests/entrate-rules-extra.test.js',
  'tests/entrate-rules.test.js',
  'tests/storage-membership-rules.test.js',
  'tests/firestore-guasti-rules.test.js',
  'tests/firestore-lavori-ripresa-rules.test.js',
  'tests/firestore-macchine-guasti-rules.test.js',
  'tests/firestore-membership-autorevole-rules.test.js',
  'tests/firestore-ore-riquadro-rules.test.js',
  'tests/firestore-tenant-billing-rules.test.js',
  'tests/firestore-tony-landing-setup-rules.test.js',
  'tests/firestore-users-membership-rules.test.js',
  'tests/firestore-zone-lavorate-rules.test.js'
];

/** `npm run sim:test:vitest` e i file rules restano lanciabili col config predefinito. */
function richiestaEsplicitaGruppoEmulatori(argv = process.argv) {
  return argv.some((arg) => {
    const n = String(arg).replace(/\\/g, '/');
    return n.includes('tests/simulator')
      || /tests\/(?:entrate-rules(?:-extra)?|storage-membership-rules|firestore-[\w-]+-rules)\.test\.js$/.test(n);
  });
}

export default defineConfig({
  plugins: [vue()],
  test: {
    // Ambiente di test
    environment: 'node',
    
    // Glob pattern per file di test
    include: ['tests/**/*.test.js'],

    // Gruppo senza emulatori: esclusioni predefinite Vitest + file emulatore/simulatore.
    // Se il comando punta già a quei file, non escluderli (sim:test:vitest).
    exclude: richiestaEsplicitaGruppoEmulatori()
      ? [...configDefaults.exclude]
      : [...configDefaults.exclude, ...EMULATOR_TEST_FILES],
    
    // Coverage
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'tests/',
        '*.config.js',
        '**/*.standalone.html'
      ]
    },
    
    // Timeout per test (in ms)
    testTimeout: 10000,
    
    // Setup file - Mock Firebase prima di eseguire i test
    setupFiles: ['./tests/setup.js'],
    
    // Globals (per usare describe, test, expect senza import)
    globals: true
  },
  
  resolve: {
    alias: {
      '@': resolve(__dirname, './'),
      '@core': resolve(__dirname, './core'),
      '@shared': resolve(__dirname, './shared')
    }
  }
});

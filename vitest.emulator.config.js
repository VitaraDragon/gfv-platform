import { defineConfig, configDefaults } from 'vitest/config';
import { resolve } from 'path';
import vue from '@vitejs/plugin-vue';
import { EMULATOR_TEST_FILES } from './vitest.config.js';

/**
 * Gruppo emulatori / simulatore.
 * Comando: npx vitest run --config vitest.emulator.config.js
 * I test del simulatore restano anche su: npm run sim:test:vitest
 */
export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'node',
    include: EMULATOR_TEST_FILES,
    exclude: [...configDefaults.exclude],
    testTimeout: 120000,
    hookTimeout: 120000,
    fileParallelism: false,
    setupFiles: ['./tests/setup.js'],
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

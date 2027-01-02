import { defineConfig } from 'vitest/config';
import { resolve } from 'path';
import vue from '@vitejs/plugin-vue';

/**
 * Benchmark tempi filtri cascata. Fuori dalla suite Vitest dei file .test.js.
 * Comando: npm run bench:cascade
 */
export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'node',
    include: ['benchmarks/cascade-v3.bench.js'],
    testTimeout: 10000,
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

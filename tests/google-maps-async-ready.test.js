/**
 * @vitest-environment node
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ensureGoogleMapsReady,
  googleMapsClassiPronte,
  resetGoogleMapsReadyForTest
} from '../shared/js/google-maps-ready.js';

const root = join(process.cwd());

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git' || name === 'landing' || name === 'dist-app') continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else if (/\.(html|js)$/.test(name)) acc.push(full);
  }
  return acc;
}

afterEach(() => {
  resetGoogleMapsReadyForTest();
  delete globalThis.google;
});

describe('ensureGoogleMapsReady', () => {
  it('non risolve finché importLibrary(maps) non espone MapTypeId', async () => {
    let mapsPronto = false;
    globalThis.google = {
      maps: {
        importLibrary: async (nome) => {
          if (nome === 'maps') {
            mapsPronto = true;
            globalThis.google.maps.Map = function Map() {};
            globalThis.google.maps.MapTypeId = { SATELLITE: 'satellite' };
          }
          if (nome === 'geometry') {
            globalThis.google.maps.geometry = { spherical: {} };
          }
        }
      }
    };
    expect(googleMapsClassiPronte(['maps', 'geometry'])).toBe(false);
    const ok = await ensureGoogleMapsReady({ libraries: ['maps', 'geometry'], timeoutMs: 2000 });
    expect(ok).toBe(true);
    expect(mapsPronto).toBe(true);
    expect(globalThis.google.maps.MapTypeId.SATELLITE).toBe('satellite');
  });

  it('riusa la stessa attesa se due chiamate partono insieme', async () => {
    globalThis.google = {
      maps: {
        Map: function Map() {},
        MapTypeId: { SATELLITE: 'satellite' },
        geometry: { spherical: {} }
      }
    };
    const a = ensureGoogleMapsReady({ timeoutMs: 500 });
    const b = ensureGoogleMapsReady({ timeoutMs: 500 });
    await expect(Promise.all([a, b])).resolves.toEqual([true, true]);
  });
});

describe('guardia statica loader Google Maps async', () => {
  it('nessun file risolve solo su script.onload dopo loading=async senza attendere MapTypeId', () => {
    const files = walk(root);
    const violazioni = [];
    files.forEach((file) => {
      const src = readFileSync(file, 'utf8');
      if (!src.includes('loading=async')) return;
      const onloadResolve = /(?:script|s)\.onload\s*=\s*(?:resolve|\(\)\s*=>\s*\{?\s*resolve)/.test(src)
        || /script\.onload\s*=\s*resolve/.test(src);
      if (!onloadResolve) return;
      if (!src.includes('MapTypeId') && !src.includes('ensureGoogleMapsReady')) {
        violazioni.push(relative(root, file));
      }
    });
    expect(violazioni).toEqual([]);
  });
});

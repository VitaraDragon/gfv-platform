/**
 * Import terreni PCG con GeoJSON + CSV sintetici.
 * @module tests/e2e/sim/scenarios/import-terreni-sintetico
 */

import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TERRENI_LIST_PATH } from '../helpers/sim-login.js';
import { loginManagerTemplate, TEMPLATE_MULTIMESE } from '../helpers/multimese-login.js';
import { attachConsoleGuard, expectNoConsoleErrors } from '../helpers/console-guard.js';

function polygon(lng, lat, d = 0.0015) {
  return [[
    [lng - d, lat - d],
    [lng + d, lat - d],
    [lng + d, lat + d],
    [lng - d, lat + d],
    [lng - d, lat - d],
  ]];
}

function buildSyntheticFiles() {
  const dir = mkdtempSync(join(tmpdir(), 'gfv-pcg-'));
  const geo = {
    type: 'FeatureCollection',
    crs: { type: 'name', properties: { name: 'EPSG:4326' } },
    features: [
      {
        type: 'Feature',
        properties: {
          id_appezzamento: 'SIM-PCG-1',
          cod_coltura: '1521',
          varieta: 'Glera',
          superficie_grafica: 1.25,
        },
        geometry: { type: 'Polygon', coordinates: polygon(11.55, 45.41) },
      },
      {
        type: 'Feature',
        properties: {
          id_appezzamento: 'SIM-PCG-2',
          cod_coltura: 'Grano',
          varieta: 'Bologna',
          superficie_grafica: 2.1,
        },
        geometry: { type: 'Polygon', coordinates: polygon(11.57, 45.42) },
      },
      {
        type: 'Feature',
        properties: {
          id_appezzamento: 'SIM-PCG-3',
          cod_coltura: '1521',
          varieta: 'Merlot',
          superficie_grafica: 0.8,
        },
        geometry: { type: 'Polygon', coordinates: polygon(11.59, 45.43) },
      },
    ],
  };
  const csv = [
    'Provincia;Comune;Foglio;Particella;Subalterno;Cod. Coltura;Superficie (ha)',
    'VI;Lonigo;12;101;;1521;1,25',
    'VI;Lonigo;12;102;;Grano;2,10',
    'VI;Lonigo;12;103;;1521;0,80',
  ].join('\n');
  const geoPath = join(dir, 'piano-sintetico.geojson');
  const csvPath = join(dir, 'particelle-sintetiche.csv');
  writeFileSync(geoPath, JSON.stringify(geo), 'utf8');
  writeFileSync(csvPath, csv, 'utf8');
  return { geoPath, csvPath };
}

export async function runImportTerreniSinteticoAssertions(page, expect) {
  const bag = attachConsoleGuard(page);
  await loginManagerTemplate(page, TEMPLATE_MULTIMESE, TERRENI_LIST_PATH);
  await page.locator('h1').filter({ hasText: 'Terreni' }).waitFor({ timeout: 45_000 });

  const btn = page.locator('#pcg-import-button');
  await btn.waitFor({ state: 'visible', timeout: 45_000 });
  await btn.click();
  await page.locator('#pcg-import-modal').waitFor({ state: 'visible', timeout: 20_000 });

  const files = buildSyntheticFiles();
  await page.locator('#pcg-piano-file').setInputFiles(files.geoPath);
  await page.locator('#pcg-particelle-file').setInputFiles(files.csvPath);
  await page.locator('#pcg-analyze-button').click();

  await page.waitForFunction(() => {
    const err = (document.getElementById('pcg-error')?.textContent || '').trim();
    const rows = document.querySelectorAll('#pcg-rows .pcg-row');
    const confirm = document.getElementById('pcg-confirm-button');
    return rows.length >= 1 || (confirm && !confirm.disabled) || err.length > 0;
  }, { timeout: 45_000 });

  const err = ((await page.locator('#pcg-error').textContent()) || '').trim();
  expect(err).toBe('');
  expect(await page.locator('#pcg-rows .pcg-row').count()).toBeGreaterThan(0);

  const confirm = page.locator('#pcg-confirm-button');
  await expect(confirm).toBeEnabled({ timeout: 20_000 });
  await confirm.click();

  await page.waitForFunction(() => {
    const modal = document.getElementById('pcg-import-modal');
    const hidden = !modal || modal.style.display === 'none' || modal.getAttribute('aria-hidden') === 'true';
    const rows = document.querySelectorAll('#terreni-container .terreno-row');
    return hidden || rows.length >= 1;
  }, { timeout: 45_000 });

  await page.goto(TERRENI_LIST_PATH);
  await page.locator('#terreni-container .terreno-row').first().waitFor({ timeout: 45_000 });
  expect(await page.locator('#terreni-container .terreno-row').count()).toBeGreaterThan(0);

  expectNoConsoleErrors(bag, expect);
}

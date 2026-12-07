/**
 * Snapshot markup del blocco periodo nelle viste Report (+ Entrate).
 * Deve restare invariato dopo il refactor (solo import script possono cambiare).
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** @type {Array<{ id: string, path: string }>} */
const PAGES = [
  { id: 'sintesi', path: 'modules/report/views/report-sintesi-standalone.html' },
  { id: 'vigneto', path: 'modules/report/views/report-standalone.html' },
  { id: 'frutteto', path: 'modules/report/views/report-frutteto-standalone.html' },
  { id: 'terreni', path: 'modules/report/views/report-terreni-standalone.html' },
  { id: 'economici', path: 'modules/report/views/report-economici-standalone.html' },
  { id: 'manodopera', path: 'modules/report/views/report-manodopera-standalone.html' },
  { id: 'macchine', path: 'modules/report/views/report-macchine-standalone.html' },
  { id: 'magazzino', path: 'modules/report/views/report-magazzino-standalone.html' },
  { id: 'conto-terzi', path: 'modules/report/views/report-conto-terzi-standalone.html' },
  { id: 'entrate', path: 'core/admin/entrate-standalone.html' }
];

/**
 * @param {string} html
 * @returns {{ modeOptions: Array<{value:string,text:string,selected:boolean}>, ids: string[], labels: Array<{for:string,text:string}> }}
 */
function extractPeriodMarkup(html) {
  const filtersMatch = html.match(/<div class="filters">([\s\S]*?)<\/div>\s*<div class="period-hint" id="period-label"/i)
    || html.match(/<div class="filters">([\s\S]*?)<div class="period-hint" id="period-label"/i);
  const block = filtersMatch ? filtersMatch[1] : html;

  /** @type {Array<{value:string,text:string,selected:boolean}>} */
  const modeOptions = [];
  const modeSel = block.match(/<select\s+id="sel-mode"[^>]*>([\s\S]*?)<\/select>/i);
  if (modeSel) {
    const re = /<option\b([^>]*)\bvalue=(["'])(.*?)\2([^>]*)>([\s\S]*?)<\/option>/gi;
    let m;
    while ((m = re.exec(modeSel[1]))) {
      const attrs = `${m[1]} ${m[4]}`;
      modeOptions.push({
        value: m[3],
        text: m[5].replace(/\s+/g, ' ').trim(),
        selected: /\bselected\b/i.test(attrs)
      });
    }
  }

  const idOrder = [];
  const idRe = /\bid="(sel-mode|sel-year|sel-campagna|group-year|group-from|group-to|group-campagna|date-from|date-to|period-label)"/g;
  // period-label is outside filters; scan full html for order of period-related ids in the main panel
  const panel = html.match(/<div id="main-content"[\s\S]*?<div class="period-hint" id="period-label">/i);
  const scan = panel ? panel[0] : html;
  let im;
  const idRe2 = /\bid="(sel-mode|sel-year|sel-campagna|group-year|group-from|group-to|group-campagna|date-from|date-to|period-label)"/g;
  while ((im = idRe2.exec(scan))) {
    idOrder.push(im[1]);
  }

  const labels = [];
  const labelRe = /<label\s+for="(sel-mode|sel-year|sel-campagna|date-from|date-to)"[^>]*>([\s\S]*?)<\/label>/gi;
  let lm;
  const labelScan = filtersMatch ? filtersMatch[0] : block;
  while ((lm = labelRe.exec(labelScan))) {
    labels.push({ for: lm[1], text: lm[2].replace(/\s+/g, ' ').trim() });
  }

  return { modeOptions, ids: idOrder, labels };
}

describe('report-periodo markup', () => {
  for (const page of PAGES) {
    it(`${page.id}: markup periodo stabile`, () => {
      const html = readFileSync(join(root, page.path), 'utf8');
      const snap = extractPeriodMarkup(html);
      expect(snap).toMatchSnapshot();
    });
  }
});

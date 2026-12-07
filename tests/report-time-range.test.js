/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getAgrarianYearBounds,
  getAgrarianBoundsByEndYear,
  getSolarYearBounds,
  annoRiferimentoCorrente,
  labelAnnata,
  annoRiferimentoOptions,
  getCampagnaBounds,
  campagnaCorrente,
  labelCampagna,
  campagnaOptions,
  buildCampagne
} from '../modules/report/js/report-time-range.js';
import { buildAnnate } from '../modules/report/services/report-sintesi-aggregate.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const viewsDir = join(root, 'modules/report/views');

/** Estrae argomenti delle chiamate a fnName( … ) su una sola riga / blocco bilanciato. */
function callArgs(source, fnName) {
  const out = [];
  const needle = `${fnName}(`;
  let from = 0;
  while (from < source.length) {
    const i = source.indexOf(needle, from);
    if (i < 0) break;
    let depth = 1;
    let j = i + needle.length;
    while (j < source.length && depth > 0) {
      const ch = source[j];
      if (ch === '(') depth += 1;
      else if (ch === ')') depth -= 1;
      j += 1;
    }
    out.push(source.slice(i + needle.length, j - 1).trim());
    from = j;
  }
  return out;
}

describe('report-time-range', () => {
  it('annata agraria 2025 (ref 15 nov) → 11/11/2025 – 10/11/2026', () => {
    const b = getAgrarianYearBounds(new Date(2025, 10, 15));
    expect(b.start.getFullYear()).toBe(2025);
    expect(b.start.getMonth()).toBe(10);
    expect(b.start.getDate()).toBe(11);
    expect(b.end.getFullYear()).toBe(2026);
    expect(b.end.getMonth()).toBe(10);
    expect(b.end.getDate()).toBe(10);
  });

  it('getAgrarianBoundsByEndYear(2026) → 11/11/2025–10/11/2026', () => {
    const b = getAgrarianBoundsByEndYear(2026);
    expect(b.start.getFullYear()).toBe(2025);
    expect(b.start.getMonth()).toBe(10);
    expect(b.start.getDate()).toBe(11);
    expect(b.end.getFullYear()).toBe(2026);
    expect(b.end.getMonth()).toBe(10);
    expect(b.end.getDate()).toBe(10);
  });

  it('confini 10/11 e 11/11 (anche 29/2 e 31/12)', () => {
    const on10 = getAgrarianYearBounds(new Date(2026, 10, 10));
    expect(on10.start.getFullYear()).toBe(2025);
    expect(on10.end.getFullYear()).toBe(2026);
    const on11 = getAgrarianYearBounds(new Date(2026, 10, 11));
    expect(on11.start.getFullYear()).toBe(2026);
    expect(on11.end.getFullYear()).toBe(2027);
    const leap = getAgrarianYearBounds(new Date(2024, 1, 29));
    expect(leap.start.getFullYear()).toBe(2023);
    const nye = getAgrarianYearBounds(new Date(2025, 11, 31));
    expect(nye.start.getFullYear()).toBe(2025);
  });

  it('anno solare 2025 → 1 gen – 31 dic 2025', () => {
    const b = getSolarYearBounds(new Date(2025, 5, 15));
    expect(b.start.getFullYear()).toBe(2025);
    expect(b.start.getMonth()).toBe(0);
    expect(b.start.getDate()).toBe(1);
    expect(b.end.getFullYear()).toBe(2025);
    expect(b.end.getMonth()).toBe(11);
    expect(b.end.getDate()).toBe(31);
  });

  it('annoRiferimentoCorrente agraria: 10/11 = anno, 11/11 = anno+1', () => {
    expect(annoRiferimentoCorrente(new Date(2026, 10, 10), 'agraria')).toBe(2026);
    expect(annoRiferimentoCorrente(new Date(2026, 10, 11), 'agraria')).toBe(2027);
    expect(annoRiferimentoCorrente(new Date(2026, 5, 1), 'agraria')).toBe(2026);
    expect(annoRiferimentoCorrente(new Date(2026, 5, 1), 'solare')).toBe(2026);
  });

  it('labelAnnata(2026) → 2025/26', () => {
    expect(labelAnnata(2026)).toBe('2025/26');
    expect(labelAnnata(2027)).toBe('2026/27');
  });

  it('annoRiferimentoOptions: prima = in corso, nessuna successiva', () => {
    const now = new Date(2026, 5, 15);
    const opts = annoRiferimentoOptions(now, 'agraria', { n: 3 });
    expect(opts[0].value).toBe(2026);
    expect(opts[0].label).toBe('2025/26');
    expect(opts.map((o) => o.value)).toEqual([2026, 2025, 2024]);
    const solar = annoRiferimentoOptions(now, 'solare', { n: 2 });
    expect(solar[0]).toEqual({ value: 2026, label: '2026' });
  });

  it('buildAnnate invariato: 2026 → 2025/2026', () => {
    const list = buildAnnate(2026, { modo: 'agraria', n: 1, now: new Date(2026, 5, 1) });
    expect(list[0].startIso).toBe('2025-11-11');
    expect(list[0].endIso).toBe('2026-11-10');
    expect(list[0].id).toBe('2025/2026');
    expect(list[0].annoRiferimento).toBe(2026);
  });

  it('label getAgrarianBoundsByEndYear usa 2025/26 (non 2025/2026)', () => {
    expect(getAgrarianBoundsByEndYear(2026).label).toMatch(/2025\/26/);
    expect(getAgrarianBoundsByEndYear(2026).label).not.toMatch(/2025\/2026/);
  });

  it('campagna 2026 → 1/9/2025–31/8/2026; confini 31/8 e 1/9; 31/12; bisestile', () => {
    const b = getCampagnaBounds(2026);
    expect(b.start.getFullYear()).toBe(2025);
    expect(b.start.getMonth()).toBe(8);
    expect(b.start.getDate()).toBe(1);
    expect(b.end.getFullYear()).toBe(2026);
    expect(b.end.getMonth()).toBe(7);
    expect(b.end.getDate()).toBe(31);
    expect(b.end.getHours()).toBe(23);
    expect(b.end.getMinutes()).toBe(59);
    expect(b.label).toMatch(/2025\/26/);

    const on31ago = getCampagnaBounds(campagnaCorrente(new Date(2026, 7, 31)));
    expect(on31ago.end.getFullYear()).toBe(2026);
    expect(on31ago.start.getFullYear()).toBe(2025);

    const on1set = getCampagnaBounds(campagnaCorrente(new Date(2026, 8, 1)));
    expect(on1set.start.getFullYear()).toBe(2026);
    expect(on1set.end.getFullYear()).toBe(2027);

    const nye = getCampagnaBounds(campagnaCorrente(new Date(2025, 11, 31)));
    expect(nye.start.getFullYear()).toBe(2025);
    expect(nye.end.getFullYear()).toBe(2026);

    const leap = getCampagnaBounds(2024);
    expect(leap.start.getFullYear()).toBe(2023);
    expect(leap.end.getFullYear()).toBe(2024);
    expect(leap.end.getMonth()).toBe(7);
  });

  it('campagnaCorrente: 31/8 = anno, 1/9 = anno+1', () => {
    expect(campagnaCorrente(new Date(2026, 7, 31))).toBe(2026);
    expect(campagnaCorrente(new Date(2026, 8, 1))).toBe(2027);
    expect(campagnaCorrente(new Date(2026, 5, 1))).toBe(2026);
  });

  it('labelCampagna(2026) → 2025/26', () => {
    expect(labelCampagna(2026)).toBe('2025/26');
    expect(labelCampagna(2027)).toBe('2026/27');
  });

  it('campagnaOptions: prima = in corso, nessuna futura', () => {
    const now = new Date(2026, 5, 15);
    const opts = campagnaOptions(now, { n: 3 });
    expect(opts[0].value).toBe(2026);
    expect(opts[0].label).toBe('Campagna 2025/26');
    expect(opts.map((o) => o.value)).toEqual([2026, 2025, 2024]);
  });

  it('buildCampagne n=4 contigue; 2026 → 1/9/2025–31/8/2026', () => {
    const list = buildCampagne(2026, { n: 4, now: new Date(2026, 5, 1) });
    expect(list).toHaveLength(4);
    expect(list[0].startIso).toBe('2025-09-01');
    expect(list[0].endIso).toBe('2026-08-31');
    expect(list[0].id).toBe('2025/2026');
    expect(list[0].annoRiferimento).toBe(2026);
    expect(list[0].inCorso).toBe(true);
    expect(list.map((c) => c.annoRiferimento)).toEqual([2026, 2025, 2024, 2023]);
    expect(list[1].startIso).toBe('2024-09-01');
    expect(list[1].endIso).toBe('2025-08-31');
  });

  it('helper annata invariati dopo aggiunta campagna', () => {
    expect(labelAnnata(2026)).toBe('2025/26');
    const b = getAgrarianBoundsByEndYear(2026);
    expect(b.start.getFullYear()).toBe(2025);
    expect(b.start.getMonth()).toBe(10);
    expect(b.start.getDate()).toBe(11);
    expect(b.end.getFullYear()).toBe(2026);
    expect(b.end.getMonth()).toBe(10);
    expect(b.end.getDate()).toBe(10);
    expect(annoRiferimentoCorrente(new Date(2026, 10, 11), 'agraria')).toBe(2027);
    const list = buildAnnate(2026, { modo: 'agraria', n: 1, now: new Date(2026, 5, 1) });
    expect(list[0].startIso).toBe('2025-11-11');
    expect(list[0].endIso).toBe('2026-11-10');
  });

  it('modulo report-periodo + viste: niente getAgrarianYearBounds(…, 10, 15); helpers e import condivisi', () => {
    const htmlFiles = readdirSync(viewsDir).filter((f) => f.endsWith('.html'));
    expect(htmlFiles.length).toBeGreaterThan(0);
    const periodoPath = join(root, 'modules/report/js/report-periodo.js');
    const periodoSrc = readFileSync(periodoPath, 'utf8');
    const scanPaths = [
      { label: 'report-periodo.js', path: periodoPath, source: periodoSrc },
      ...htmlFiles.map((f) => ({
        label: f,
        path: join(viewsDir, f),
        source: readFileSync(join(viewsDir, f), 'utf8')
      })),
      {
        label: 'entrate-standalone.html',
        path: join(root, 'core/admin/entrate-standalone.html'),
        source: readFileSync(join(root, 'core/admin/entrate-standalone.html'), 'utf8')
      }
    ];

    const periodViews = new Set([
      'report-sintesi-standalone.html',
      'report-standalone.html',
      'report-frutteto-standalone.html',
      'report-terreni-standalone.html',
      'report-economici-standalone.html',
      'report-manodopera-standalone.html',
      'report-macchine-standalone.html',
      'report-magazzino-standalone.html',
      'report-conto-terzi-standalone.html',
      'entrate-standalone.html'
    ]);

    const bad = [];
    for (const { label, source } of scanPaths) {
      if (/getAgrarianYearBounds\s*\(\s*new\s+Date\s*\(\s*[^)]*10\s*,\s*15/.test(source)) {
        bad.push(`${label}: getAgrarianYearBounds(…, 10, 15)`);
      }
      if (/yNow\s*\+\s*1/.test(source)) {
        bad.push(`${label}: yNow+1`);
      }
      if (label === 'report-periodo.js') {
        if (!/getAgrarianBoundsByEndYear/.test(source)) {
          bad.push(`${label}: manca getAgrarianBoundsByEndYear`);
        }
        if (!/getCampagnaBounds|campagnaOptions|campagnaCorrente/.test(source)) {
          bad.push(`${label}: manca helper campagna`);
        }
        for (const fn of ['getAgrarianYearBounds', 'getSolarYearBounds', 'getAgrarianBoundsByEndYear']) {
          for (const args of callArgs(source, fn)) {
            if (!args) continue;
            if (/^new\s+Date\s*\(/.test(args)) continue;
            if (fn === 'getAgrarianBoundsByEndYear') continue;
            if (fn === 'getAgrarianYearBounds' && args) {
              if (!/^new\s+Date\s*\(/.test(args)) bad.push(`${label}: ${fn}(${args})`);
            }
          }
        }
        continue;
      }
      if (periodViews.has(label)) {
        if (!/report-periodo\.js/.test(source)) {
          bad.push(`${label}: manca import report-periodo.js`);
        }
      }
      if (label === 'report-terreni-standalone.html') {
        if (!/buildCampagne|report-periodo\.js/.test(source)) {
          bad.push(`${label}: manca buildCampagne o report-periodo`);
        }
        continue;
      }
      if (label === 'entrate-standalone.html') {
        if (/new\s+Date\s*\(\s*refY\s*,\s*0\s*,\s*1\s*\)/.test(source)) {
          bad.push(`${label}: fallback custom ancora su refY gen–dic`);
        }
      }
    }
    expect(bad, `chiamate non allineate:\n${bad.join('\n')}`).toEqual([]);
  });
});

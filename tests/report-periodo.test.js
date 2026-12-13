/**
 * Invarianza: report-periodo.js deve coincidere con la fixture legacy valore per valore.
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPORT_PERIODO_PAGINE,
  periodoModoReport,
  periodoAnnoOptions,
  periodoAnnoDefault,
  periodoAnnoRiferimento,
  periodoBounds,
  riempiSelectAnno,
  riempiSelectCampagna
} from '../modules/report/js/report-periodo.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixture = JSON.parse(
  readFileSync(join(root, 'tests/fixtures/report-periodo-legacy.json'), 'utf8')
);

function noonLocal(clockYmd) {
  const [ys, ms, ds] = clockYmd.split('-').map(Number);
  return new Date(ys, ms - 1, ds, 12, 0, 0, 0);
}

function serializeLocal(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return null;
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
}

function serializeBounds(b) {
  if (!b) return null;
  return {
    start: serializeLocal(b.start),
    end: serializeLocal(b.end),
    label: b.label == null ? null : String(b.label)
  };
}

function makeSelect(initial = '') {
  const options = [];
  return {
    _value: initial,
    get value() { return this._value; },
    set value(v) { this._value = String(v); },
    options,
    get innerHTML() {
      return options.map((o) => `<option value="${o.value}">${o.textContent}</option>`).join('');
    },
    set innerHTML(html) {
      options.length = 0;
      this._value = '';
    },
    appendChild(o) {
      options.push({ value: String(o.value), textContent: String(o.textContent ?? '') });
    }
  };
}

const VIEW_PATHS = [
  'modules/report/views/report-sintesi-standalone.html',
  'modules/report/views/report-standalone.html',
  'modules/report/views/report-frutteto-standalone.html',
  'modules/report/views/report-terreni-standalone.html',
  'modules/report/views/report-economici-standalone.html',
  'modules/report/views/report-manodopera-standalone.html',
  'modules/report/views/report-macchine-standalone.html',
  'modules/report/views/report-magazzino-standalone.html',
  'modules/report/views/report-conto-terzi-standalone.html',
  'core/admin/entrate-standalone.html'
];

/**
 * Pagine migrate a MODI_4 + CUSTOM_MIGRATE + anniN 12: divergono dalla fixture legacy
 * (opzioni 8→12 e Intervallo). Sintesi resta nella fixture (anniN 8); Vigneto/Terreni già allineati.
 */
const PR3_PAGES = new Set(['frutteto', 'economici', 'manodopera']);
const PR4_PAGES = new Set(['macchine', 'magazzino', 'conto-terzi', 'entrate']);
const FIXTURE_SKIP = new Set([...PR3_PAGES, ...PR4_PAGES]);

describe('report-periodo invarianza vs fixture legacy', () => {
  it('contiene tutte le 10 pagine della fixture + statistiche + trattamenti', () => {
    expect(Object.keys(REPORT_PERIODO_PAGINE).sort()).toEqual(
      [...Object.keys(fixture.pages), 'statistiche', 'trattamenti'].sort()
    );
  });

  for (const pageId of Object.keys(fixture.pages)) {
    // Escluse: opzioni anno 12 vs 8 e Intervallo PR2 (CUSTOM_MIGRATE); vedi describe PR3/PR4 sotto.
    if (FIXTURE_SKIP.has(pageId)) continue;
    const pageFix = fixture.pages[pageId];

    describe(pageId, () => {
      for (const clockSnap of pageFix.clocks) {
        const now = noonLocal(clockSnap.clock);

        if (pageFix.kind === 'campagna') {
          it(`campagna @ ${clockSnap.clock}`, () => {
            const modo = 'campagna';
            const opts = periodoAnnoOptions(pageId, modo, now).map((o) => ({
              value: String(o.value),
              text: o.text
            }));
            expect(opts).toEqual(clockSnap.options);
            expect(String(periodoAnnoDefault(pageId, modo, now))).toEqual(clockSnap.defaultYear);

            const selCampagna = makeSelect('');
            riempiSelectCampagna({ pageId, selCampagna, now });
            expect(selCampagna.options.map((o) => ({ value: o.value, text: o.textContent }))).toEqual(clockSnap.options);
            expect(selCampagna.value).toEqual(clockSnap.defaultYear);

            expect(serializeBounds(periodoBounds(pageId, { modo, anno: clockSnap.defaultYear }, now)))
              .toEqual(clockSnap.cases.default);

            expect(periodoAnnoRiferimento(pageId, modo, '', now)).toEqual(clockSnap.cases.empty.anno);
            expect(serializeBounds(periodoBounds(pageId, { modo, anno: '' }, now)))
              .toEqual(clockSnap.cases.empty.bounds);

            for (const key of ['first', 'middle', 'last']) {
              const c = clockSnap.cases[key];
              expect(serializeBounds(periodoBounds(pageId, { modo, anno: c.anno }, now))).toEqual(c.bounds);
            }
          });
          continue;
        }

        for (const [mode, modeSnap] of Object.entries(clockSnap.byMode)) {
          it(`${mode} @ ${clockSnap.clock}`, () => {
            const opts = periodoAnnoOptions(pageId, mode, now).map((o) => ({
              value: String(o.value),
              text: o.text
            }));
            expect(opts).toEqual(modeSnap.options);
            expect(String(periodoAnnoDefault(pageId, mode, now))).toEqual(modeSnap.defaultYear);

            const selMode = makeSelect(mode);
            const selYear = makeSelect('');
            riempiSelectAnno({ pageId, selMode, selYear, now });
            expect(selYear.options.map((o) => ({ value: o.value, text: o.textContent }))).toEqual(modeSnap.options);
            expect(selYear.value).toEqual(modeSnap.defaultYear);

            expect(serializeBounds(periodoBounds(pageId, {
              modo: mode,
              anno: modeSnap.defaultYear
            }, now))).toEqual(modeSnap.cases.default);

            // empty year
            const emptyBounds = serializeBounds(periodoBounds(pageId, { modo: mode, anno: '' }, now));
            expect(emptyBounds).toEqual(modeSnap.cases.emptyYear.bounds);

            for (const key of ['first', 'middle', 'last']) {
              const c = modeSnap.cases[key];
              expect(serializeBounds(periodoBounds(pageId, { modo: mode, anno: c.year }, now)))
                .toEqual(c.bounds);
            }

            if (mode === 'custom' && modeSnap.cases.custom) {
              const combos = {
                bothEmpty: ['', ''],
                onlyFrom: ['2026-03-01', ''],
                onlyTo: ['', '2026-06-15'],
                both: ['2026-03-01', '2026-06-15'],
                inverted: ['2026-06-15', '2026-03-01']
              };
              for (const [name, [da, a]] of Object.entries(combos)) {
                expect(serializeBounds(periodoBounds(pageId, {
                  modo: 'custom',
                  anno: modeSnap.defaultYear,
                  da,
                  a
                }, now))).toEqual(modeSnap.cases.custom[name]);
              }
            }
          });
        }
      }
    });
  }
});

describe('report-periodo differenze preservate', () => {
  const now = noonLocal('2026-12-07');

  it('Vigneto ha 12 anni; Sintesi 8', () => {
    expect(periodoAnnoOptions('vigneto', 'agrarian', now)).toHaveLength(12);
    expect(periodoAnnoOptions('sintesi', 'agrarian', now)).toHaveLength(8);
  });

  it('tutte le 10 pagine seguono la regola PR2 (CUSTOM_MIGRATE); nessuna legacy', () => {
    for (const pageId of Object.keys(REPORT_PERIODO_PAGINE)) {
      expect([...REPORT_PERIODO_PAGINE[pageId].modi]).toEqual(['agrarian', 'campagna', 'solar', 'custom']);
      expect(REPORT_PERIODO_PAGINE[pageId].custom).toMatchObject({
        mancanti: 'annata',
        fineMs: 999,
        scambia: true,
        labelVuota: null
      });
      const inv = periodoBounds(pageId, {
        modo: 'custom',
        da: '2026-06-15',
        a: '2026-03-01'
      }, now);
      expect(serializeLocal(inv.start)).toBe('2026-03-01 00:00:00.000');
      expect(serializeLocal(inv.end)).toBe('2026-06-15 23:59:59.999');
      const empty = periodoBounds(pageId, { modo: 'custom', da: '', a: '' }, now);
      expect(serializeLocal(empty.start)).toBe('2026-11-11 00:00:00.000');
      expect(serializeLocal(empty.end)).toBe('2027-11-10 23:59:59.999');
    }
  });

  it('Terreni: 4 modalità; campagna come modo', () => {
    expect(REPORT_PERIODO_PAGINE.terreni.campagna).toBeFalsy();
    expect([...REPORT_PERIODO_PAGINE.terreni.modi]).toEqual(['agrarian', 'campagna', 'solar', 'custom']);
    const b = periodoBounds('terreni', { modo: 'campagna', anno: 2026 }, now);
    expect(serializeLocal(b.start)).toBe('2025-09-01 00:00:00.000');
    expect(serializeLocal(b.end)).toBe('2026-08-31 23:59:59.999');
  });

  it('periodoModoReport', () => {
    expect(periodoModoReport('solar')).toBe('solare');
    expect(periodoModoReport('agrarian')).toBe('agraria');
    expect(periodoModoReport('custom')).toBe('agraria');
  });
});

/** Nomi esportati da report-time-range.js (devono essere importati se usati come `nome(`). */
const TIME_RANGE_EXPORTS = [
  'labelAnnata',
  'getAgrarianYearBounds',
  'getAgrarianBoundsByEndYear',
  'getSolarYearBounds',
  'annoRiferimentoCorrente',
  'annoRiferimentoOptions',
  'formatRangeIt',
  'labelCampagna',
  'getCampagnaBounds',
  'campagnaCorrente',
  'campagnaOptions',
  'buildCampagne'
];

/**
 * @param {string} source
 * @returns {Set<string>}
 */
function importedNamesFromSource(source) {
  const names = new Set();
  const re = /import\s*\{([^}]*)\}\s*from\s*['"][^'"]+['"]/g;
  let m;
  while ((m = re.exec(source))) {
    for (const part of m[1].split(',')) {
      const raw = part.trim();
      if (!raw) continue;
      const id = raw.split(/\s+as\s+/i)[0].trim();
      if (id) names.add(id);
    }
  }
  return names;
}

/**
 * @param {string} source
 * @param {string} name
 * @returns {boolean}
 */
function hasLocalFunction(source, name) {
  return new RegExp(`function\\s+${name}\\s*\\(`).test(source);
}

const PR2_PAGES = [
  'modules/report/views/report-sintesi-standalone.html',
  'modules/report/views/report-standalone.html',
  'modules/report/views/report-terreni-standalone.html'
];

const PR3_VIEW_PATHS = [
  'modules/report/views/report-frutteto-standalone.html',
  'modules/report/views/report-economici-standalone.html',
  'modules/report/views/report-manodopera-standalone.html'
];

const PR4_VIEW_PATHS = [
  'modules/report/views/report-macchine-standalone.html',
  'modules/report/views/report-magazzino-standalone.html',
  'modules/report/views/report-conto-terzi-standalone.html',
  'core/admin/entrate-standalone.html'
];

function assertModi4AndIntervalloLikeSintesi(pages, now) {
  for (const pageId of pages) {
    expect([...REPORT_PERIODO_PAGINE[pageId].modi]).toEqual(['agrarian', 'campagna', 'solar', 'custom']);
  }
  for (const modo of ['agrarian', 'campagna', 'solar']) {
    const vignetoOpts = periodoAnnoOptions('vigneto', modo, now).map((o) => ({
      value: String(o.value),
      text: o.text
    }));
    expect(vignetoOpts).toHaveLength(12);
    for (const pageId of pages) {
      const opts = periodoAnnoOptions(pageId, modo, now).map((o) => ({
        value: String(o.value),
        text: o.text
      }));
      expect(opts).toEqual(vignetoOpts);
    }
  }
  for (const pageId of pages) {
    const pageFix = fixture.pages[pageId];
    for (const clockSnap of pageFix.clocks) {
      const clockNow = noonLocal(clockSnap.clock);
      for (const modo of ['agrarian', 'solar']) {
        const modeSnap = clockSnap.byMode[modo];
        expect(serializeBounds(periodoBounds(pageId, {
          modo,
          anno: modeSnap.defaultYear
        }, clockNow))).toEqual(modeSnap.cases.default);
        for (const key of ['first', 'middle']) {
          const c = modeSnap.cases[key];
          expect(serializeBounds(periodoBounds(pageId, { modo, anno: c.year }, clockNow)))
            .toEqual(c.bounds);
        }
      }
    }
  }
  const combos = {
    bothEmpty: ['', ''],
    onlyFrom: ['2026-03-01', ''],
    onlyTo: ['', '2026-06-15'],
    both: ['2026-03-01', '2026-06-15'],
    inverted: ['2026-06-15', '2026-03-01']
  };
  for (const [, [da, a]] of Object.entries(combos)) {
    const sintesi = serializeBounds(periodoBounds('sintesi', {
      modo: 'custom',
      da,
      a
    }, now));
    for (const pageId of pages) {
      expect(serializeBounds(periodoBounds(pageId, { modo: 'custom', da, a }, now)))
        .toEqual(sintesi);
    }
  }
  const inv = periodoBounds(pages[0], {
    modo: 'custom',
    da: '2026-06-15',
    a: '2026-03-01'
  }, now);
  expect(serializeLocal(inv.start)).toBe('2026-03-01 00:00:00.000');
  expect(serializeLocal(inv.end)).toBe('2026-06-15 23:59:59.999');
  // Intervallo vuoto = annata corrente (now 2026-12-07 → 11/11/2026 – 10/11/2027)
  const empty = periodoBounds(pages[0], { modo: 'custom', da: '', a: '' }, now);
  expect(serializeLocal(empty.start)).toBe('2026-11-11 00:00:00.000');
  expect(serializeLocal(empty.end)).toBe('2027-11-10 23:59:59.999');
}

describe('report-periodo PR3 Frutteto/Economici/Manodopera', () => {
  const now = noonLocal('2026-12-07');
  it('modi / anni / bounds / Intervallo = Sintesi', () => {
    assertModi4AndIntervalloLikeSintesi(['frutteto', 'economici', 'manodopera'], now);
  });
});

describe('report-periodo PR4 Macchine/Magazzino/Conto terzi/Entrate', () => {
  const now = noonLocal('2026-12-07');
  it('modi / anni / bounds / Intervallo = Sintesi (CUSTOM_MIGRATE)', () => {
    assertModi4AndIntervalloLikeSintesi(['macchine', 'magazzino', 'conto-terzi', 'entrate'], now);
  });
});

describe('report-periodo viste migrate', () => {
  it('ogni vista importa report-periodo.js e non contiene più le copie legacy', () => {
    const forbidden = [
      /annoRiferimentoOptions\s*\(/,
      /getAgrarianBoundsByEndYear\s*\(/,
      /getSolarYearBounds\s*\(/,
      /campagnaOptions\s*\(/
    ];
    const bad = [];
    for (const rel of VIEW_PATHS) {
      const src = readFileSync(join(root, rel), 'utf8');
      if (!/report-periodo\.js/.test(src)) bad.push(`${rel}: manca import report-periodo.js`);
      for (const re of forbidden) {
        if (re.test(src)) bad.push(`${rel}: contiene ancora ${re}`);
      }
      if (/function\s+fillYearSelect\s*\(\s*\)\s*\{[\s\S]*?annoRiferimentoOptions/.test(src)) {
        bad.push(`${rel}: fillYearSelect ancora locale con annoRiferimentoOptions`);
      }
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('PR2: Sintesi/Vigneto/Terreni usano un solo binder e periodoSerie', () => {
    const bad = [];
    for (const rel of PR2_PAGES) {
      const src = readFileSync(join(root, rel), 'utf8');
      if (!/bindReportPeriodo\s*\(/.test(src)) bad.push(`${rel}: manca bindReportPeriodo`);
      if (!/periodoSerie\s*\(/.test(src)) bad.push(`${rel}: manca periodoSerie`);
      if (/buildAnnate\s*\(/.test(src)) bad.push(`${rel}: ancora buildAnnate`);
      if (/buildCampagne\s*\(/.test(src)) bad.push(`${rel}: ancora buildCampagne`);
      if (/sel-campagna/.test(src)) bad.push(`${rel}: ancora sel-campagna`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('PR3/PR4: viste migrate usano binder; niente listener periodo locali', () => {
    const bad = [];
    const reportViews = [...PR3_VIEW_PATHS, ...PR4_VIEW_PATHS.filter((p) => !p.includes('entrate'))];
    for (const rel of [...reportViews, ...PR4_VIEW_PATHS.filter((p) => p.includes('entrate'))]) {
      const src = readFileSync(join(root, rel), 'utf8');
      if (!/bindReportPeriodo\s*\(/.test(src)) bad.push(`${rel}: manca bindReportPeriodo`);
      if (!/applyStorageAfterAuth\s*\(/.test(src)) bad.push(`${rel}: manca applyStorageAfterAuth`);
      if (!/getCurrentTenantId/.test(src)) bad.push(`${rel}: manca getCurrentTenantId`);
      if (!/formatRangeIt/.test(src)) bad.push(`${rel}: manca formatRangeIt`);
      if (!/periodoBounds/.test(src)) bad.push(`${rel}: manca periodoBounds`);
      if (!/value="campagna"/.test(src)) bad.push(`${rel}: manca option campagna`);
      if (/function\s+fillYearSelect\s*\(/.test(src) || /function\s+fillYears\s*\(/.test(src)) {
        bad.push(`${rel}: ancora fillYearSelect/fillYears locale`);
      }
      if (/selMode\.addEventListener\s*\(\s*['"]change['"]/.test(src)) {
        bad.push(`${rel}: listener periodo locale su selMode (deve gestirlo il binder)`);
      }
      if (/dateFrom\.addEventListener\s*\(\s*['"]change['"]/.test(src)) {
        bad.push(`${rel}: listener periodo locale su dateFrom`);
      }
      if (!rel.includes('entrate') && !/id="link-dashboard"/.test(src)) {
        bad.push(`${rel}: manca id link-dashboard`);
      }
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('Entrate: ct-link usa hrefWithPeriodo e statoPerLink; avviso fuori periodo non bloccante', () => {
    const src = readFileSync(join(root, 'core/admin/entrate-standalone.html'), 'utf8');
    expect(src).toMatch(/hrefWithPeriodo\s*\(/);
    expect(src).toMatch(/statoPerLink\s*\(/);
    expect(src).toMatch(/id="ct-link"/);
    expect(src).toMatch(/ricavi dei lavori conto terzi nel periodo \(senza IVA\)/);
    expect(src).toMatch(/data dell’entrata/);
    expect(src).toMatch(/id="period-fuori-banner"/);
    expect(src).toMatch(/showFuoriPeriodoBanner\s*\(/);
    expect(src).toMatch(/hideFuoriPeriodoBanner\s*\(/);
    expect(src).not.toMatch(/alert\(\s*['"]Entrata salvata, ma fuori dal periodo mostrato['"]\s*\)/);
    // Banner anche da acconto e consegna
    expect(src).toMatch(/form-acconto[\s\S]*showFuoriPeriodoBanner|showFuoriPeriodoBanner[\s\S]*form-acconto/);
    expect(src.split('showFuoriPeriodoBanner').length - 1).toBeGreaterThanOrEqual(4);
  });

  it('ogni helper report-time-range usato come nome( è importato (o definito in locale)', () => {
    const bad = [];
    for (const rel of VIEW_PATHS) {
      const src = readFileSync(join(root, rel), 'utf8');
      const imported = importedNamesFromSource(src);
      for (const name of TIME_RANGE_EXPORTS) {
        const used = new RegExp(`\\b${name}\\s*\\(`).test(src);
        if (!used) continue;
        if (imported.has(name) || hasLocalFunction(src, name)) continue;
        bad.push(`${rel}: usa ${name}( senza import né definizione locale`);
      }
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('report-time-range.js invariato rispetto al contenuto atteso (helper presenti)', () => {
    const src = readFileSync(join(root, 'modules/report/js/report-time-range.js'), 'utf8');
    expect(src).toMatch(/export function getAgrarianBoundsByEndYear/);
    expect(src).toMatch(/export function campagnaOptions/);
  });
});

#!/usr/bin/env node
/**
 * Estrae la logica di periodo legacy dalle viste Report e produce uno snapshot JSON.
 * Uso: node scripts/report-periodo-snapshot.mjs [--ref <sha>] [--out <path>]
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import * as timeRange from '../modules/report/js/report-time-range.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const CLOCKS = [
  '2026-08-31',
  '2026-09-01',
  '2026-11-10',
  '2026-11-11',
  '2026-12-07',
  '2028-01-01'
];

/** @type {Array<{ id: string, path: string, kind: 'mode'|'campagna' }>} */
const PAGES = [
  { id: 'sintesi', path: 'modules/report/views/report-sintesi-standalone.html', kind: 'mode' },
  { id: 'vigneto', path: 'modules/report/views/report-standalone.html', kind: 'mode' },
  { id: 'frutteto', path: 'modules/report/views/report-frutteto-standalone.html', kind: 'mode' },
  { id: 'terreni', path: 'modules/report/views/report-terreni-standalone.html', kind: 'campagna' },
  { id: 'economici', path: 'modules/report/views/report-economici-standalone.html', kind: 'mode' },
  { id: 'manodopera', path: 'modules/report/views/report-manodopera-standalone.html', kind: 'mode' },
  { id: 'macchine', path: 'modules/report/views/report-macchine-standalone.html', kind: 'mode' },
  { id: 'magazzino', path: 'modules/report/views/report-magazzino-standalone.html', kind: 'mode' },
  { id: 'conto-terzi', path: 'modules/report/views/report-conto-terzi-standalone.html', kind: 'mode' },
  { id: 'entrate', path: 'core/admin/entrate-standalone.html', kind: 'mode' }
];

const FN_NAMES = [
  'fillYearSelect',
  'fillYears',
  'currentPeriodBounds',
  'currentPeriod',
  'currentMode',
  'currentYear',
  'fillCampagnaSelect',
  'currentAnnoFine'
];

function parseArgs(argv) {
  let ref = null;
  let out = null;
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === '--ref' && argv[i + 1]) {
      ref = argv[++i];
    } else if (argv[i] === '--out' && argv[i + 1]) {
      out = argv[++i];
    }
  }
  return { ref, out };
}

function readSource(relPath, ref) {
  if (!ref) {
    return readFileSync(join(root, relPath), 'utf8');
  }
  const r = spawnSync('git', ['show', `${ref}:${relPath}`], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024
  });
  if (r.status !== 0) {
    throw new Error(`git show ${ref}:${relPath} failed: ${r.stderr || r.stdout}`);
  }
  return r.stdout;
}

/**
 * Estrae una function declaration bilanciando le graffe.
 * @param {string} source
 * @param {string} name
 * @returns {string|null}
 */
function extractFunction(source, name) {
  const re = new RegExp(`function\\s+${name}\\s*\\(`);
  const m = re.exec(source);
  if (!m) return null;
  const start = m.index;
  let i = source.indexOf('{', start);
  if (i < 0) return null;
  let depth = 0;
  let inStr = null;
  let escape = false;
  for (; i < source.length; i += 1) {
    const ch = source[i];
    if (inStr) {
      if (escape) {
        escape = false;
        continue;
      }
      if (ch === '\\') {
        escape = true;
        continue;
      }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inStr = ch;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(start, i + 1);
      }
    }
  }
  return null;
}

/**
 * @param {string} clockYmd
 * @returns {Date}
 */
function noonLocal(clockYmd) {
  const [ys, ms, ds] = clockYmd.split('-').map(Number);
  return new Date(ys, ms - 1, ds, 12, 0, 0, 0);
}

/**
 * @param {Date} d
 * @returns {string}
 */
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

function makeOption() {
  return { value: '', textContent: '' };
}

/**
 * @param {string} [initial]
 */
function makeSelect(initial = '') {
  /** @type {Array<{value:string,textContent:string}>} */
  const options = [];
  const sel = {
    _value: initial,
    get value() {
      return this._value;
    },
    set value(v) {
      this._value = String(v);
    },
    options,
    get innerHTML() {
      return options.map((o) => `<option value="${o.value}">${o.textContent}</option>`).join('');
    },
    set innerHTML(html) {
      options.length = 0;
      this._value = '';
      if (!html) return;
      const re = /<option\b[^>]*\bvalue=(["'])(.*?)\1[^>]*>([\s\S]*?)<\/option>/gi;
      let m;
      while ((m = re.exec(String(html)))) {
        options.push({ value: m[2], textContent: m[3] });
      }
    },
    appendChild(o) {
      options.push({ value: String(o.value), textContent: String(o.textContent ?? '') });
    }
  };
  return sel;
}

function makeInput(initial = '') {
  return { value: initial };
}

/**
 * Costruisce un contesto vm con elementi finti e Date fissa.
 * @param {{ clock: Date, modeValue?: string, yearValue?: string, campagnaValue?: string, dateFrom?: string, dateTo?: string, pageId: string }} opts
 */
function buildSandbox(opts) {
  const clock = opts.clock;
  const RealDate = Date;

  function FakeDate(...args) {
    if (args.length === 0) return new RealDate(clock.getTime());
    if (args.length === 1) return new RealDate(args[0]);
    return new RealDate(...args);
  }
  FakeDate.now = () => clock.getTime();
  FakeDate.parse = RealDate.parse.bind(RealDate);
  FakeDate.UTC = RealDate.UTC.bind(RealDate);
  Object.setPrototypeOf(FakeDate, RealDate);
  FakeDate.prototype = RealDate.prototype;

  const selMode = makeSelect(opts.modeValue || 'agrarian');
  const selYear = makeSelect(opts.yearValue || '');
  const selCampagna = makeSelect(opts.campagnaValue || '');
  const dateFrom = makeInput(opts.dateFrom || '');
  const dateTo = makeInput(opts.dateTo || '');

  const byId = {
    'sel-mode': selMode,
    'sel-year': selYear,
    'sel-campagna': selCampagna,
    'date-from': dateFrom,
    'date-to': dateTo
  };

  const document = {
    getElementById(id) {
      return byId[id] || null;
    },
    createElement(tag) {
      if (tag === 'option') return makeOption();
      return { tagName: String(tag).toUpperCase() };
    }
  };

  const sandbox = {
    Date: FakeDate,
    document,
    selMode,
    selYear,
    selCampagna,
    dateFrom,
    dateTo,
    console,
    // helpers reali (chiusura su Date reale dentro il modulo — vedi note sotto)
    getAgrarianBoundsByEndYear: timeRange.getAgrarianBoundsByEndYear,
    getSolarYearBounds: timeRange.getSolarYearBounds,
    getAgrarianYearBounds: timeRange.getAgrarianYearBounds,
    formatRangeIt: timeRange.formatRangeIt,
    annoRiferimentoOptions: timeRange.annoRiferimentoOptions,
    annoRiferimentoCorrente: timeRange.annoRiferimentoCorrente,
    campagnaOptions: timeRange.campagnaOptions,
    campagnaCorrente: timeRange.campagnaCorrente,
    getCampagnaBounds: timeRange.getCampagnaBounds,
    buildCampagne: timeRange.buildCampagne
  };

  // Gli helper importati catturano la Date del modulo ES; per `new Date()` nei helper
  // usiamo wrapper che iniettano l'orologio quando non ci sono argomenti.
  sandbox.annoRiferimentoOptions = (now, modo, o) =>
    timeRange.annoRiferimentoOptions(now instanceof RealDate ? now : clock, modo, o);
  sandbox.annoRiferimentoCorrente = (now, modo) =>
    timeRange.annoRiferimentoCorrente(now instanceof RealDate ? now : clock, modo);
  sandbox.campagnaOptions = (now, o) =>
    timeRange.campagnaOptions(now instanceof RealDate ? now : clock, o);
  sandbox.campagnaCorrente = (now) =>
    timeRange.campagnaCorrente(now instanceof RealDate ? now : clock);
  sandbox.getAgrarianBoundsByEndYear = (y) => timeRange.getAgrarianBoundsByEndYear(y);
  sandbox.getSolarYearBounds = (d) => timeRange.getSolarYearBounds(d instanceof RealDate ? d : clock);
  sandbox.getCampagnaBounds = (y) => timeRange.getCampagnaBounds(y);
  sandbox.formatRangeIt = (a, b) => timeRange.formatRangeIt(a, b);

  return { sandbox, selMode, selYear, selCampagna, dateFrom, dateTo, FakeDate, RealDate };
}

/**
 * @param {string} source
 * @returns {Record<string, string>}
 */
function extractPeriodFns(source) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const name of FN_NAMES) {
    const code = extractFunction(source, name);
    if (code) out[name] = code;
  }
  return out;
}

/**
 * Esegue le funzioni estratte in vm.
 * @param {Record<string, string>} fns
 * @param {ReturnType<typeof buildSandbox>} built
 */
function installFns(fns, built) {
  const body = Object.values(fns).join('\n\n');
  const script = new vm.Script(body + `
;this.__api = {
  fillYearSelect: typeof fillYearSelect === 'function' ? fillYearSelect : (typeof fillYears === 'function' ? fillYears : null),
  fillCampagnaSelect: typeof fillCampagnaSelect === 'function' ? fillCampagnaSelect : null,
  currentPeriodBounds: typeof currentPeriodBounds === 'function' ? currentPeriodBounds : (typeof currentPeriod === 'function' ? currentPeriod : null),
  currentMode: typeof currentMode === 'function' ? currentMode : null,
  currentYear: typeof currentYear === 'function' ? currentYear : null,
  currentAnnoFine: typeof currentAnnoFine === 'function' ? currentAnnoFine : null
};
`);
  vm.createContext(built.sandbox);
  script.runInContext(built.sandbox);
  return built.sandbox.__api;
}

function readModeOptions(source) {
  const m = source.match(/<select\s+id="sel-mode"[^>]*>([\s\S]*?)<\/select>/i);
  if (!m) return [];
  const opts = [];
  const re = /<option\b[^>]*\bvalue=(["'])(.*?)\1[^>]*>([\s\S]*?)<\/option>/gi;
  let om;
  while ((om = re.exec(m[1]))) {
    opts.push({ value: om[2], text: om[3].replace(/\s+/g, ' ').trim() });
  }
  return opts;
}

function yearOptionList(sel) {
  return sel.options.map((o) => ({ value: o.value, text: o.textContent }));
}

function middleIndex(n) {
  return Math.floor((n - 1) / 2);
}

/**
 * @param {{ id: string, path: string, kind: string }} page
 * @param {string} source
 * @param {Date} clock
 */
function snapshotPageClock(page, source, clock) {
  const fns = extractPeriodFns(source);
  const clockKey = [
    clock.getFullYear(),
    String(clock.getMonth() + 1).padStart(2, '0'),
    String(clock.getDate()).padStart(2, '0')
  ].join('-');

  if (page.kind === 'campagna') {
    const built = buildSandbox({ clock, pageId: page.id, campagnaValue: '' });
    const api = installFns(fns, built);
    api.fillCampagnaSelect();
    const options = yearOptionList(built.selCampagna);
    const defaultYear = built.selCampagna.value;

    const cases = {
      default: serializeBounds(api.currentPeriodBounds()),
      empty: null,
      first: null,
      middle: null,
      last: null
    };

    // empty
    {
      const b2 = buildSandbox({ clock, pageId: page.id, campagnaValue: '' });
      const a2 = installFns(fns, b2);
      // non chiamare fill: value vuoto
      cases.empty = {
        anno: a2.currentAnnoFine(),
        bounds: serializeBounds(a2.currentPeriodBounds())
      };
    }

    for (const [key, idx] of [
      ['first', 0],
      ['middle', middleIndex(options.length)],
      ['last', options.length - 1]
    ]) {
      const val = options[idx]?.value || '';
      const b3 = buildSandbox({ clock, pageId: page.id, campagnaValue: val });
      const a3 = installFns(fns, b3);
      cases[key] = {
        anno: val,
        bounds: serializeBounds(a3.currentPeriodBounds())
      };
    }

    return {
      clock: clockKey,
      options,
      defaultYear,
      cases
    };
  }

  const modeOptions = readModeOptions(source);
  /** @type {Record<string, any>} */
  const byMode = {};

  for (const modeOpt of modeOptions) {
    const mode = modeOpt.value;
    const built = buildSandbox({ clock, pageId: page.id, modeValue: mode, yearValue: '' });
    const api = installFns(fns, built);
    api.fillYearSelect();
    const options = yearOptionList(built.selYear);
    const defaultYear = built.selYear.value;

    /** @type {Record<string, any>} */
    const cases = {
      default: serializeBounds(api.currentPeriodBounds()),
      emptyYear: null,
      first: null,
      middle: null,
      last: null
    };

    {
      const b2 = buildSandbox({ clock, pageId: page.id, modeValue: mode, yearValue: '' });
      const a2 = installFns(fns, b2);
      // value vuoto, senza fill (fill imposterebbe default)
      cases.emptyYear = {
        year: a2.currentYear ? a2.currentYear() : null,
        bounds: serializeBounds(a2.currentPeriodBounds())
      };
    }

    for (const [key, idx] of [
      ['first', 0],
      ['middle', middleIndex(options.length)],
      ['last', options.length - 1]
    ]) {
      const val = options[idx]?.value || '';
      const b3 = buildSandbox({ clock, pageId: page.id, modeValue: mode, yearValue: val });
      const a3 = installFns(fns, b3);
      cases[key] = {
        year: val,
        bounds: serializeBounds(a3.currentPeriodBounds())
      };
    }

    if (mode === 'custom') {
      const customCases = {};
      const combos = [
        ['bothEmpty', '', ''],
        ['onlyFrom', '2026-03-01', ''],
        ['onlyTo', '', '2026-06-15'],
        ['both', '2026-03-01', '2026-06-15'],
        ['inverted', '2026-06-15', '2026-03-01']
      ];
      for (const [name, from, to] of combos) {
        const b4 = buildSandbox({
          clock,
          pageId: page.id,
          modeValue: 'custom',
          yearValue: defaultYear,
          dateFrom: from,
          dateTo: to
        });
        const a4 = installFns(fns, b4);
        // fill year non necessario per custom bounds, ma allinea DOM
        if (a4.fillYearSelect) a4.fillYearSelect();
        b4.dateFrom.value = from;
        b4.dateTo.value = to;
        b4.selMode.value = 'custom';
        customCases[name] = serializeBounds(a4.currentPeriodBounds());
      }
      cases.custom = customCases;
    }

    byMode[mode] = {
      options,
      defaultYear,
      cases
    };
  }

  return {
    clock: clockKey,
    modes: modeOptions,
    byMode
  };
}

function main() {
  const { ref, out } = parseArgs(process.argv);
  /** @type {Record<string, any>} */
  const result = {
    ref: ref || 'working-tree',
    clocks: CLOCKS,
    pages: {}
  };

  for (const page of PAGES) {
    const source = readSource(page.path, ref);
    const fns = extractPeriodFns(source);
    const clocksOut = [];
    for (const c of CLOCKS) {
      clocksOut.push(snapshotPageClock(page, source, noonLocal(c)));
    }
    result.pages[page.id] = {
      path: page.path,
      kind: page.kind,
      extracted: Object.keys(fns).sort(),
      clocks: clocksOut
    };
  }

  const json = `${JSON.stringify(result, null, 2)}\n`;
  if (out) {
    mkdirSync(dirname(join(root, out)), { recursive: true });
    writeFileSync(join(root, out), json, 'utf8');
  } else {
    process.stdout.write(json);
  }
}

main();

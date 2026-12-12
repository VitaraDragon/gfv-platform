/**
 * Periodo unico sulle Statistiche Seminativo e Orticole.
 * now = 12/12/2026 12:00 locale.
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { intervalloCampagna } from '../modules/seminativo/models/SeminativoSpese.js';
import { periodoIsoDaStato } from '../core/js/statistiche-periodo.js';
import {
  campagnaSovrapponePeriodo,
  righeCampagneNelPeriodo
} from '../shared/js/statistiche-campagne-periodo.js';
import {
  reportPeriodoStorageKey,
  resolvePeriodoStato
} from '../modules/report/js/report-periodo-stato.js';
import { bindReportPeriodo } from '../modules/report/js/report-periodo-binder.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const now = new Date(2026, 11, 12, 12, 0, 0, 0);

const RIGHE = [
  { id: 'c0', campagna: '2024/2025' },
  { id: 'c1', campagna: '2025/2026' },
  { id: 'c2', campagna: '2026/2027' },
  { id: 'c3', campagna: '2027/2028' },
  { id: 'c4', campagna: '' }
];

function idsNelPeriodo(stato) {
  const periodo = periodoIsoDaStato(stato, now);
  return righeCampagneNelPeriodo(RIGHE, periodo).map((row) => row.id);
}

function makeSelect(initial = '') {
  const options = [];
  /** @type {Record<string, Function[]>} */
  const listeners = {};
  return {
    _value: initial,
    get value() { return this._value; },
    set value(v) { this._value = String(v); },
    options,
    get innerHTML() {
      return options.map((o) => `<option value="${o.value}">${o.textContent}</option>`).join('');
    },
    set innerHTML(_html) {
      options.length = 0;
      this._value = '';
    },
    appendChild(o) {
      options.push({ value: String(o.value), textContent: String(o.textContent ?? '') });
    },
    addEventListener(type, fn) {
      if (!listeners[type]) listeners[type] = [];
      listeners[type].push(fn);
    },
    dispatchEvent(type) {
      for (const fn of listeners[type] || []) fn();
    }
  };
}

function makeInput(initial = '') {
  /** @type {Record<string, Function[]>} */
  const listeners = {};
  return {
    _value: initial,
    get value() { return this._value; },
    set value(v) { this._value = String(v); },
    addEventListener(type, fn) {
      if (!listeners[type]) listeners[type] = [];
      listeners[type].push(fn);
    },
    dispatchEvent(type) {
      for (const fn of listeners[type] || []) fn();
    }
  };
}

function makeGroup() {
  const classes = new Set();
  return {
    classList: {
      toggle(name, on) {
        if (on) classes.add(name);
        else classes.delete(name);
      },
      contains(name) { return classes.has(name); }
    }
  };
}

function memoryStorage(seed = {}) {
  const map = { ...seed };
  return {
    getItem(k) {
      return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null;
    },
    setItem(k, v) { map[k] = String(v); },
    _map: map
  };
}

function makeEls() {
  return {
    selMode: makeSelect('agrarian'),
    selYear: makeSelect(''),
    groupYear: makeGroup(),
    groupFrom: makeGroup(),
    groupTo: makeGroup(),
    dateFrom: makeInput(''),
    dateTo: makeInput(''),
    periodLabel: { textContent: '' }
  };
}

describe('intervallo campagna', () => {
  it("2025/2026 è 1 set–31 ago; etichetta non riconosciuta è null", () => {
    expect(intervalloCampagna('2025/2026')).toEqual({
      inizio: '2025-09-01',
      fine: '2026-08-31'
    });
    expect(intervalloCampagna('boh')).toBeNull();
  });
});

describe('righe nel periodo', () => {
  it('sovrapposizione, non contenimento; etichetta vuota esclusa', () => {
    expect(idsNelPeriodo({ modo: 'agrarian', anno: 2027 })).toEqual(['c2', 'c3']);
    expect(idsNelPeriodo({ modo: 'agrarian', anno: 2026 })).toEqual(['c1', 'c2']);
    expect(idsNelPeriodo({ modo: 'campagna', anno: 2027 })).toEqual(['c2']);
    expect(idsNelPeriodo({ modo: 'solar', anno: 2026 })).toEqual(['c1', 'c2']);
    expect(idsNelPeriodo({ modo: 'custom', da: '2026-08-31', a: '2026-09-01' })).toEqual(['c1', 'c2']);
    expect(idsNelPeriodo({ modo: 'custom', da: '2026-09-01', a: '2026-09-01' })).toEqual(['c2']);
    for (const ids of [
      idsNelPeriodo({ modo: 'agrarian', anno: 2027 }),
      idsNelPeriodo({ modo: 'agrarian', anno: 2026 }),
      idsNelPeriodo({ modo: 'campagna', anno: 2027 }),
      idsNelPeriodo({ modo: 'solar', anno: 2026 })
    ]) {
      expect(ids).not.toContain('c4');
    }
  });

  it('etichetta non riconosciuta esclusa; periodo non valido lascia le righe', () => {
    const extra = [
      ...RIGHE,
      { id: 'c5', campagna: '2026' },
      { id: 'c6', campagna: '2025/2027' }
    ];
    const periodo = periodoIsoDaStato({ modo: 'agrarian', anno: 2027 }, now);
    expect(campagnaSovrapponePeriodo('2026', periodo)).toBe(false);
    expect(campagnaSovrapponePeriodo('2025/2027', periodo)).toBe(false);
    expect(campagnaSovrapponePeriodo('', periodo)).toBe(false);
    expect(righeCampagneNelPeriodo(extra, periodo).map((row) => row.id)).toEqual(['c2', 'c3']);
    expect(righeCampagneNelPeriodo(extra, null).map((row) => row.id)).toEqual([
      'c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'
    ]);
    expect(righeCampagneNelPeriodo(extra, { isoFrom: '2026-13-01', isoTo: '2026-09-01' }).map((row) => row.id))
      .toEqual(['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
  });

  it('orticole: i due cicli della stessa campagna entrano o escono insieme', () => {
    const cicli = [
      { id: 'a', campagna: '2026/2027', ciclo: 1 },
      { id: 'b', campagna: '2026/2027', ciclo: 2 }
    ];
    const dentro = periodoIsoDaStato({ modo: 'agrarian', anno: 2027 }, now);
    const fuori = periodoIsoDaStato({ modo: 'campagna', anno: 2026 }, now);
    expect(righeCampagneNelPeriodo(cicli, dentro).map((row) => row.id)).toEqual(['a', 'b']);
    expect(righeCampagneNelPeriodo(cicli, fuori)).toEqual([]);
  });
});

describe('stato condiviso pageId statistiche', () => {
  it('URL vince sullo storage, lo storage sul default annata 2026/27', () => {
    const key = reportPeriodoStorageKey('t1', 'u1');
    expect(key).toBe('gfv_report_periodo_v1:t1:u1');
    const storage = memoryStorage({
      [key]: JSON.stringify({ modo: 'campagna', anno: 2026, da: '', a: '' })
    });

    const daUrl = resolvePeriodoStato({
      pageId: 'statistiche',
      search: '?modo=solar&anno=2026',
      storage,
      tenantId: 't1',
      uid: 'u1',
      now,
      allowStorage: true
    });
    expect(daUrl.source).toBe('url');
    expect(daUrl.stato).toMatchObject({ modo: 'solar', anno: 2026 });

    const daStorage = resolvePeriodoStato({
      pageId: 'statistiche',
      search: '',
      storage,
      tenantId: 't1',
      uid: 'u1',
      now
    });
    expect(daStorage.source).toBe('storage');
    expect(daStorage.stato).toMatchObject({ modo: 'campagna', anno: 2026 });

    const fallback = resolvePeriodoStato({
      pageId: 'statistiche',
      search: '',
      now,
      tenantId: 't1',
      uid: 'u1'
    });
    expect(fallback.source).toBe('default');
    expect(fallback.stato).toEqual({ modo: 'agrarian', anno: 2027, da: '', a: '' });
  });

  it('default: storage vuoto, zero replaceState, statoPerLink null', () => {
    const storage = memoryStorage();
    const replaceCalls = [];
    const binder = bindReportPeriodo({
      pageId: 'statistiche',
      els: makeEls(),
      storage,
      locationRef: { search: '', pathname: '/seminativo-statistiche-standalone.html', hash: '' },
      historyRef: {
        state: {},
        replaceState(_s, _t, url) { replaceCalls.push(url); }
      },
      getAuthIds: () => ({ tenantId: 't1', uid: 'u1' }),
      now,
      formatLabel: (b) => b.label
    });

    expect(binder.applyStorageAfterAuth()).toBe(false);
    expect(Object.keys(storage._map)).toHaveLength(0);
    expect(replaceCalls).toHaveLength(0);
    expect(binder.statoPerLink()).toBeNull();
  });
});

describe('guard sorgente seminativo e orticole', () => {
  const htmlFiles = [
    'modules/seminativo/views/seminativo-statistiche-standalone.html',
    'modules/orticole/views/orticole-statistiche-standalone.html'
  ];
  const pageFiles = [
    'modules/seminativo/js/statistiche-page.js',
    'modules/orticole/js/statistiche-page.js'
  ];
  const ids = [
    'filter-modo-periodo',
    'filter-anno-moduli',
    'group-year',
    'group-from',
    'date-from',
    'group-to',
    'date-to',
    'period-label'
  ];

  it('barra, .hidden, bind, periodo e niente dashboardLink', () => {
    for (const rel of htmlFiles) {
      const html = readFileSync(join(root, rel), 'utf8');
      for (const id of ids) expect(html).toContain(`id="${id}"`);
      expect(html).toMatch(/\.hidden\s*\{[^}]*display\s*:\s*none\s*!important/);
      expect(html).toContain('Nessuna campagna nel periodo scelto');
      expect(html).not.toContain('dashboardLink');
      expect(html).not.toContain('compaiono quando esiste almeno una campagna');
    }
    for (const rel of pageFiles) {
      const src = readFileSync(join(root, rel), 'utf8');
      expect(src).toMatch(/bindReportPeriodo\s*\(/);
      expect(src).toContain("pageId: 'statistiche'");
      expect(src).toContain('applyStorageAfterAuth()');
      expect(src).toContain('righeCampagneNelPeriodo');
      expect(src).not.toContain('dashboardLink');
      const iApply = src.indexOf('applyStorageAfterAuth()');
      const iLoad = src.indexOf('await load()');
      expect(iApply).toBeGreaterThan(-1);
      expect(iLoad).toBeGreaterThan(iApply);
    }
  });
});

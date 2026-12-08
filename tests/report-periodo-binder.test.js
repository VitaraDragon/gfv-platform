/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { bindReportPeriodo } from '../modules/report/js/report-periodo-binder.js';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  hrefWithPeriodo,
  reportPeriodoStorageKey,
  resolvePeriodoStato
} from '../modules/report/js/report-periodo-stato.js';
import { buildReportSectionCards } from '../modules/report/js/report-hub-cards.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function noonLocal(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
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
    periodLabel: { textContent: '' },
    dashboardLink: { href: './report-dashboard-standalone.html' }
  };
}

describe('bindReportPeriodo — nessun persist sul default', () => {
  const now = noonLocal('2026-12-07');

  it('apertura senza URL né storage → storage vuoto e replaceState non chiamato', () => {
    const storage = memoryStorage();
    const replaceCalls = [];
    const loc = { search: '', pathname: '/report-sintesi-standalone.html', hash: '' };
    const els = makeEls();
    const binder = bindReportPeriodo({
      pageId: 'sintesi',
      els,
      storage,
      locationRef: loc,
      historyRef: {
        state: {},
        replaceState(_s, _t, url) { replaceCalls.push(url); }
      },
      getAuthIds: () => ({ tenantId: 't1', uid: 'u1' }),
      now
    });
    expect(replaceCalls).toHaveLength(0);
    expect(Object.keys(storage._map)).toHaveLength(0);

    const applied = binder.applyStorageAfterAuth();
    expect(applied).toBe(false);
    expect(replaceCalls).toHaveLength(0);
    expect(Object.keys(storage._map)).toHaveLength(0);
    // Default: ← Dashboard senza parametri (non propagare il default all’hub)
    expect(els.dashboardLink.href).toBe('./report-dashboard-standalone.html');
    expect(binder.statoPerLink()).toBeNull();
  });

  it('pagina default → ← Dashboard senza query → hub card senza query', () => {
    const storage = memoryStorage();
    const els = makeEls();
    const binder = bindReportPeriodo({
      pageId: 'sintesi',
      els,
      storage,
      locationRef: { search: '', pathname: '/report-sintesi-standalone.html', hash: '' },
      historyRef: { state: {}, replaceState() {} },
      getAuthIds: () => ({ tenantId: 't1', uid: 'u1' }),
      now
    });
    binder.applyStorageAfterAuth();
    expect(els.dashboardLink.href).toBe('./report-dashboard-standalone.html');

    const dashSearch = els.dashboardLink.href.includes('?')
      ? els.dashboardLink.href.slice(els.dashboardLink.href.indexOf('?'))
      : '';
    const hubResolved = resolvePeriodoStato({
      pageId: 'terreni',
      search: dashSearch,
      storage,
      tenantId: 't1',
      uid: 'u1',
      now
    });
    expect(hubResolved.source).toBe('default');
    const periodo = (hubResolved.source === 'url' || hubResolved.source === 'storage')
      ? hubResolved.stato
      : null;
    const cards = buildReportSectionCards(['vigneto', 'terreni', 'sintesi'], { periodo });
    expect(cards.find((c) => c.id === 'vigneto').href).toBe('./report-standalone.html');
    expect(cards.find((c) => c.id === 'terreni').href).toBe('./report-terreni-standalone.html');
    expect(cards.find((c) => c.id === 'sintesi').href).toBe('./report-sintesi-standalone.html');
  });

  it('hub senza stato → card senza query → pagina non scrive in storage', () => {
    const storage = memoryStorage();
    const hubResolved = resolvePeriodoStato({
      pageId: 'terreni',
      search: '',
      storage,
      tenantId: 't1',
      uid: 'u1',
      now
    });
    expect(hubResolved.source).toBe('default');
    const periodo = null;
    const cards = buildReportSectionCards(['terreni'], { periodo });
    const terreniHref = cards.find((c) => c.id === 'terreni').href;
    expect(terreniHref).toBe('./report-terreni-standalone.html');

    const cardSearch = terreniHref.includes('?')
      ? terreniHref.slice(terreniHref.indexOf('?'))
      : '';
    const replaceCalls = [];
    const els = makeEls();
    const binder = bindReportPeriodo({
      pageId: 'terreni',
      els,
      storage,
      locationRef: { search: cardSearch, pathname: '/report-terreni-standalone.html', hash: '' },
      historyRef: {
        state: {},
        replaceState(_s, _t, url) { replaceCalls.push(url); }
      },
      getAuthIds: () => ({ tenantId: 't1', uid: 'u1' }),
      now
    });
    expect(binder.applyStorageAfterAuth()).toBe(false);
    expect(Object.keys(storage._map)).toHaveLength(0);
    expect(replaceCalls).toHaveLength(0);
    expect(els.dashboardLink.href).toBe('./report-dashboard-standalone.html');
  });
});

describe('bindReportPeriodo — storage e cambio', () => {
  const now = noonLocal('2026-12-07');

  it('storage valido applicato; poi cambio anno scrive storage e URL', () => {
    const key = reportPeriodoStorageKey('t1', 'u1');
    const storage = memoryStorage({
      [key]: JSON.stringify({ modo: 'solar', anno: 2025, da: '', a: '' })
    });
    const replaceCalls = [];
    const loc = { search: '', pathname: '/report-standalone.html', hash: '' };
    const els = makeEls();

    const binder = bindReportPeriodo({
      pageId: 'vigneto',
      els,
      storage,
      locationRef: loc,
      historyRef: {
        state: {},
        replaceState(_s, _t, url) { replaceCalls.push(url); }
      },
      getAuthIds: () => ({ tenantId: 't1', uid: 'u1' }),
      now
    });

    expect(binder.applyStorageAfterAuth()).toBe(true);
    expect(els.selMode.value).toBe('solar');
    expect(String(els.selYear.value)).toBe('2025');
    expect(replaceCalls.some((u) => /modo=solar/.test(u) && /anno=2025/.test(u))).toBe(true);
    expect(els.dashboardLink.href).toMatch(/modo=solar/);
    expect(binder.statoPerLink()).toMatchObject({ modo: 'solar', anno: 2025 });

    const before = replaceCalls.length;
    els.selYear.value = '2024';
    els.selYear.dispatchEvent('change');
    expect(replaceCalls.length).toBeGreaterThan(before);
    expect(replaceCalls[replaceCalls.length - 1]).toMatch(/anno=2024/);
    const stored = JSON.parse(storage.getItem(key));
    expect(stored.anno).toBe(2024);
    expect(stored.modo).toBe('solar');
    expect(els.dashboardLink.href).toMatch(/anno=2024/);
  });

  it('URL valido all’apertura viene salvato', () => {
    const storage = memoryStorage();
    const replaceCalls = [];
    const loc = {
      search: '?modo=campagna&anno=2026',
      pathname: '/report-terreni-standalone.html',
      hash: ''
    };
    const els = makeEls();
    bindReportPeriodo({
      pageId: 'terreni',
      els,
      storage,
      locationRef: loc,
      historyRef: {
        state: {},
        replaceState(_s, _t, url) { replaceCalls.push(url); }
      },
      getAuthIds: () => ({ tenantId: 't1', uid: 'u1' }),
      now
    });
    expect(els.selMode.value).toBe('campagna');
    expect(String(els.selYear.value)).toBe('2026');
    expect(replaceCalls.length).toBeGreaterThan(0);
    // storage ancora vuoto senza auth ids al primo persist se getAuthIds già ritorna id
    const key = reportPeriodoStorageKey('t1', 'u1');
    expect(storage.getItem(key)).toBeTruthy();
  });
});

describe('hub senza periodo salvato', () => {
  const now = noonLocal('2026-12-07');

  it('source default → href identici a oggi (senza parametri)', () => {
    const resolved = resolvePeriodoStato({
      pageId: 'terreni',
      search: '',
      storage: memoryStorage(),
      tenantId: 't1',
      uid: 'u1',
      now
    });
    expect(resolved.source).toBe('default');
    const periodo = (resolved.source === 'url' || resolved.source === 'storage')
      ? resolved.stato
      : null;
    const cards = buildReportSectionCards(['vigneto'], { periodo });
    expect(cards.find((c) => c.id === 'vigneto').href).toBe('./report-standalone.html');
    expect(cards.find((c) => c.id === 'terreni').href).toBe('./report-terreni-standalone.html');
  });

  it('anno storage oltre le 8 di Sintesi resta valido con pageId terreni (12)', () => {
    const key = reportPeriodoStorageKey('t1', 'u1');
    const storage = memoryStorage({
      [key]: JSON.stringify({ modo: 'agrarian', anno: 2017, da: '', a: '' })
    });
    const asSintesi = resolvePeriodoStato({
      pageId: 'sintesi',
      search: '',
      storage,
      tenantId: 't1',
      uid: 'u1',
      now
    });
    expect(asSintesi.source).toBe('default');
    const asTerreni = resolvePeriodoStato({
      pageId: 'terreni',
      search: '',
      storage,
      tenantId: 't1',
      uid: 'u1',
      now
    });
    expect(asTerreni.source).toBe('storage');
    expect(asTerreni.stato.anno).toBe(2017);
  });
});

describe('bindReportPeriodo — PR3/PR4 pagine a 4 modalità', () => {
  const now = noonLocal('2026-12-07');
  const pages = ['frutteto', 'economici', 'manodopera', 'macchine', 'magazzino', 'conto-terzi', 'entrate'];

  for (const pageId of pages) {
    it(`${pageId}: apertura senza URL né storage → storage vuoto, statoPerLink null`, () => {
      const storage = memoryStorage();
      const replaceCalls = [];
      const els = makeEls();
      const binder = bindReportPeriodo({
        pageId,
        els,
        storage,
        locationRef: { search: '', pathname: `/report-${pageId}-standalone.html`, hash: '' },
        historyRef: {
          state: {},
          replaceState(_s, _t, url) { replaceCalls.push(url); }
        },
        getAuthIds: () => ({ tenantId: 't1', uid: 'u1' }),
        now
      });
      expect(replaceCalls).toHaveLength(0);
      expect(Object.keys(storage._map)).toHaveLength(0);
      expect(binder.applyStorageAfterAuth()).toBe(false);
      expect(Object.keys(storage._map)).toHaveLength(0);
      expect(els.dashboardLink.href).toBe('./report-dashboard-standalone.html');
      expect(binder.statoPerLink()).toBeNull();
    });

    it(`${pageId}: default → hub → card → pagina senza salvataggio`, () => {
      const storage = memoryStorage();
      const els = makeEls();
      const binder = bindReportPeriodo({
        pageId,
        els,
        storage,
        locationRef: { search: '', pathname: `/report-${pageId}-standalone.html`, hash: '' },
        historyRef: { state: {}, replaceState() {} },
        getAuthIds: () => ({ tenantId: 't1', uid: 'u1' }),
        now
      });
      binder.applyStorageAfterAuth();
      expect(els.dashboardLink.href).toBe('./report-dashboard-standalone.html');

      const hubResolved = resolvePeriodoStato({
        pageId: 'sintesi',
        search: '',
        storage,
        tenantId: 't1',
        uid: 'u1',
        now
      });
      expect(hubResolved.source).toBe('default');
      const modsForCard = {
        frutteto: ['frutteto'],
        economici: ['economici'],
        manodopera: ['manodopera'],
        macchine: ['parcomacchine'],
        magazzino: ['magazzino'],
        'conto-terzi': ['contoterzi'],
        entrate: ['contoterzi']
      };
      const cardIdByPage = {
        frutteto: 'frutteto',
        economici: 'economici',
        manodopera: 'manodopera',
        macchine: 'macchine',
        magazzino: 'magazzino',
        'conto-terzi': 'contoTerzi',
        entrate: 'contoTerzi'
      };
      const cards = buildReportSectionCards(modsForCard[pageId] || [pageId], { periodo: null });
      const card = cards.find((c) => c.id === cardIdByPage[pageId]);
      expect(card).toBeTruthy();
      expect(card.href.includes('?')).toBe(false);

      const pageEls = makeEls();
      const pageBinder = bindReportPeriodo({
        pageId,
        els: pageEls,
        storage,
        locationRef: { search: '', pathname: `/report-${pageId}-standalone.html`, hash: '' },
        historyRef: { state: {}, replaceState() {} },
        getAuthIds: () => ({ tenantId: 't1', uid: 'u1' }),
        now
      });
      expect(pageBinder.applyStorageAfterAuth()).toBe(false);
      expect(Object.keys(storage._map)).toHaveLength(0);
    });

    it(`${pageId}: ?modo=campagna dall’hub applicato e salvato; URL > storage`, () => {
      const storage = memoryStorage();
      const replaceCalls = [];
      const els = makeEls();
      // sel-mode nel harness ha solo agrarian di default; simula option campagna
      els.selMode.options.push({ value: 'campagna', textContent: 'Campagna' });
      const binder = bindReportPeriodo({
        pageId,
        els,
        storage,
        locationRef: {
          search: '?modo=campagna&anno=2026',
          pathname: `/report-${pageId}-standalone.html`,
          hash: ''
        },
        historyRef: {
          state: {},
          replaceState(_s, _t, url) { replaceCalls.push(url); }
        },
        getAuthIds: () => ({ tenantId: 't1', uid: 'u1' }),
        now
      });
      expect(els.selMode.value).toBe('campagna');
      expect(String(els.selYear.value)).toBe('2026');
      expect(replaceCalls.length).toBeGreaterThan(0);
      const key = reportPeriodoStorageKey('t1', 'u1');
      expect(storage.getItem(key)).toBeTruthy();
      expect(JSON.parse(storage.getItem(key)).modo).toBe('campagna');
      expect(els.dashboardLink.href).toMatch(/modo=campagna/);
      expect(binder.statoPerLink()).toMatchObject({ modo: 'campagna', anno: 2026 });
    });
  }

  it('Entrate: ct-link senza query sul default e con query dopo scelta', () => {
    const base = '../../modules/report/views/report-conto-terzi-standalone.html';
    const storage = memoryStorage();
    const els = makeEls();
    const binder = bindReportPeriodo({
      pageId: 'entrate',
      els,
      storage,
      locationRef: { search: '', pathname: '/entrate-standalone.html', hash: '' },
      historyRef: { state: {}, replaceState() {} },
      getAuthIds: () => ({ tenantId: 't1', uid: 'u1' }),
      now
    });
    binder.applyStorageAfterAuth();
    expect(hrefWithPeriodo(base, binder.statoPerLink())).toBe(base);

    els.selMode.options.push({ value: 'campagna', textContent: 'Campagna' });
    els.selMode.value = 'campagna';
    els.selMode.dispatchEvent('change');
    const withQ = hrefWithPeriodo(base, binder.statoPerLink());
    expect(withQ).toMatch(/\?/);
    expect(withQ).toMatch(/modo=/);

    const src = readFileSync(join(root, 'core/admin/entrate-standalone.html'), 'utf8');
    expect(src).toMatch(/hrefWithPeriodo\s*\(/);
    expect(src).toMatch(/statoPerLink\s*\(/);
  });
});

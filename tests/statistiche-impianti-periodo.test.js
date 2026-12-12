/**
 * Periodo unico sulle Statistiche Vigneto e Frutteto.
 * now = 12/12/2026 12:00 locale.
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { periodoIsoDaStato } from '../core/js/statistiche-periodo.js';
import {
  chiaveCachePeriodo,
  isPeriodoSolare,
  isoInPeriodoData,
  serieMensilePeriodo
} from '../shared/js/statistiche-impianti-periodo.js';
import {
  reportPeriodoStorageKey,
  resolvePeriodoStato
} from '../modules/report/js/report-periodo-stato.js';
import { bindReportPeriodo } from '../modules/report/js/report-periodo-binder.js';

const { firebaseStore, aggregateVigneto, aggregateFrutteto } = vi.hoisted(() => ({
  firebaseStore: { docs: {}, cols: {} },
  aggregateVigneto: vi.fn(async () => {
    throw new Error('getStatisticheAggregate non va chiamato sul periodo');
  }),
  aggregateFrutteto: vi.fn(async () => {
    throw new Error('getStatisticheAggregate non va chiamato sul periodo');
  })
}));

vi.mock('../core/services/firebase-service.js', () => ({
  getDb: () => null,
  getDocumentData: async (col, id) => firebaseStore.docs[`${col}/${id}`] || null,
  getCollectionData: async (path) => firebaseStore.cols[path] || [],
  dateToTimestamp: (d) => d,
  timestampToDate: (v) => (v instanceof Date ? v : new Date(v)),
  collection: () => ({}),
  getDocs: async () => ({ forEach() {} }),
  query: () => ({}),
  where: () => ({}),
  doc: () => ({}),
  getDoc: async () => ({ exists: () => false, data: () => ({}) }),
  getAuthInstance: () => ({}),
  onAuthStateChanged: () => () => {}
}));

vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: () => 't1',
  initializeTenantService: () => {},
  getCurrentTenant: async () => ({}),
  hasModuleAccess: async () => false
}));

vi.mock('../core/services/auth-service.js', () => ({
  getCurrentUserData: async () => null
}));

vi.mock('../core/services/lavori-service.js', () => ({
  getAllLavori: async () => [],
  getLavoro: async () => null
}));

vi.mock('../modules/vigneto/services/vigneto-statistiche-aggregate-service.js', () => ({
  getStatisticheAggregate: aggregateVigneto,
  getProduzioneTemporaleAggregata: vi.fn(),
  getCostiTemporaleAggregati: vi.fn()
}));

vi.mock('../modules/frutteto/services/frutteto-statistiche-aggregate-service.js', () => ({
  getStatisticheAggregate: aggregateFrutteto,
  getProduzioneTemporaleAggregata: vi.fn(),
  getCostiTemporaleAggregati: vi.fn()
}));

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const now = new Date(2026, 11, 12, 12, 0, 0, 0);
const MESI = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];

function makeSelect(initial = '') {
  const options = [];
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
    }
  };
}

function makeInput(initial = '') {
  return {
    _value: initial,
    get value() { return this._value; },
    set value(v) { this._value = String(v); },
    addEventListener() {}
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

describe('periodo e serie mensile', () => {
  it('periodoIsoDaStato, solare e chiave cache', () => {
    expect(periodoIsoDaStato({ modo: 'agrarian', anno: 2027 }, now)).toMatchObject({
      isoFrom: '2026-11-11',
      isoTo: '2027-11-10'
    });
    expect(periodoIsoDaStato({ modo: 'campagna', anno: 2027 }, now)).toMatchObject({
      isoFrom: '2026-09-01',
      isoTo: '2027-08-31'
    });
    expect(periodoIsoDaStato({ modo: 'solar', anno: 2026 }, now)).toMatchObject({
      isoFrom: '2026-01-01',
      isoTo: '2026-12-31'
    });
    expect(isPeriodoSolare({ modo: 'solar', anno: 2026 })).toBe(true);
    expect(isPeriodoSolare({ modo: 'agrarian', anno: 2027 })).toBe(false);
    expect(isPeriodoSolare({ modo: 'campagna', anno: 2027 })).toBe(false);
    expect(isPeriodoSolare({ modo: 'custom', da: '2026-03-01', a: '2026-03-31' })).toBe(false);
    expect(chiaveCachePeriodo({ modo: 'agrarian', anno: 2026 })).not.toBe(
      chiaveCachePeriodo({ modo: 'solar', anno: 2026 })
    );
  });

  it('serieMensilePeriodo: 13 barre in annata, 12 nel solare, buco a 0', () => {
    const annata = periodoIsoDaStato({ modo: 'agrarian', anno: 2027 }, now);
    const serie = serieMensilePeriodo({ '2026-11': 4, '2027-11': 9 }, annata);
    expect(serie.labels).toHaveLength(13);
    expect(serie.labels[0]).toBe('Nov 26');
    expect(serie.labels[12]).toBe('Nov 27');
    expect(serie.valori[0]).toBe(4);
    expect(serie.valori[1]).toBe(0);
    expect(serie.valori[12]).toBe(9);

    const solare = periodoIsoDaStato({ modo: 'solar', anno: 2026 }, now);
    const serieSolare = serieMensilePeriodo({ '2026-01': 1, '2026-12': 3 }, solare);
    expect(serieSolare.labels).toEqual(MESI);
    expect(serieSolare.valori[0]).toBe(1);
    expect(serieSolare.valori[1]).toBe(0);
    expect(serieSolare.valori[11]).toBe(3);
  });

  it('isoInPeriodoData: estremi annata e valori non validi', () => {
    const annata = periodoIsoDaStato({ modo: 'agrarian', anno: 2027 }, now);
    expect(isoInPeriodoData('2026-11-10', annata)).toBe(false);
    expect(isoInPeriodoData('2026-11-11', annata)).toBe(true);
    expect(isoInPeriodoData('2027-11-10', annata)).toBe(true);
    expect(isoInPeriodoData('2027-11-11', annata)).toBe(false);
    expect(isoInPeriodoData(null, annata)).toBe(false);
    expect(isoInPeriodoData('boh', annata)).toBe(false);
  });
});

describe('servizi sul periodo', () => {
  beforeEach(() => {
    aggregateVigneto.mockClear();
    aggregateFrutteto.mockClear();
    firebaseStore.docs = {
      'vigneti/v1': {
        id: 'v1',
        terrenoId: 'ter1',
        varieta: 'Barbera',
        superficieEttari: 2,
        statoImpianto: 'attivo',
        speseCantinaAnno: 80,
        speseAltroAnno: 40
      },
      'frutteti/f1': {
        id: 'f1',
        terrenoId: 'ter1',
        specie: 'Melo',
        varieta: 'Golden',
        superficieEttari: 1,
        statoImpianto: 'attivo'
      }
    };
    firebaseStore.cols = {
      lavori: [],
      'vigneti/v1/vendemmie': [
        {
          id: 'fuori',
          vignetoId: 'v1',
          data: new Date(2026, 10, 10),
          quantitaQli: 10,
          quantitaEttari: 1,
          costoTotale: 5,
          varieta: 'Barbera',
          gradazione: 18
        },
        {
          id: 'dentro',
          vignetoId: 'v1',
          data: new Date(2026, 10, 11),
          quantitaQli: 25,
          quantitaEttari: 1,
          costoTotale: 8,
          varieta: 'Barbera',
          gradazione: 22
        }
      ],
      'frutteti/f1/raccolte': [
        {
          id: 'fuori',
          data: new Date(2026, 10, 10),
          quantitaKg: 10,
          costoTotale: 4,
          scartoTotaleKg: 9,
          specie: 'Melo',
          calibro: 'S'
        },
        {
          id: 'dentro',
          data: new Date(2026, 10, 11),
          quantitaKg: 30,
          costoTotale: 6,
          scartoTotaleKg: 2,
          specie: 'Melo',
          calibro: 'M'
        }
      ]
    };
  });

  it('anno solare uguale al periodo 1 gen–31 dic; in annata le spese manuali restano fuori', async () => {
    const { aggregaSpeseVignetoAnno, aggregaSpeseVignetoPeriodo } = await import(
      '../modules/vigneto/services/lavori-vigneto-service.js'
    );
    const anno = await aggregaSpeseVignetoAnno('v1', 2026);
    const solare = await aggregaSpeseVignetoPeriodo('v1', '2026-01-01', '2026-12-31');
    expect(solare).toEqual(anno);
    expect(anno.speseCantinaAnno).toBe(80);
    expect(anno.speseAltroAnno).toBe(40);
    expect(anno.costoTotaleAnno).toBe(120);

    const annata = periodoIsoDaStato({ modo: 'agrarian', anno: 2027 }, now);
    const speseAnnata = await aggregaSpeseVignetoPeriodo('v1', annata.isoFrom, annata.isoTo);
    expect(speseAnnata.speseCantinaAnno).toBe(0);
    expect(speseAnnata.speseAltroAnno).toBe(0);
    expect(speseAnnata.costoTotaleAnno).toBe(0);
  });

  it('vendemmia e raccolta del 10 nov fuori, dell’11 nov dentro; aggregato mai chiamato', async () => {
    const { getStatisticheVignetoPeriodo, getQualitaUvaPeriodo } = await import(
      '../modules/vigneto/services/vigneto-statistiche-service.js'
    );
    const { getStatisticheFruttetoPeriodo, getQualitaFruttaPeriodo } = await import(
      '../modules/frutteto/services/frutteto-statistiche-service.js'
    );
    const annata = periodoIsoDaStato({ modo: 'agrarian', anno: 2027 }, now);

    const vigneto = await getStatisticheVignetoPeriodo('v1', annata);
    expect(vigneto.produzioneTotaleQli).toBe(25);
    expect(vigneto.numeroVendemmie).toBe(1);
    expect(vigneto.produzionePerMese['2026-11']).toBe(25);
    expect(vigneto.spesePerMese['2026-11']).toBe(8);
    expect(aggregateVigneto).not.toHaveBeenCalled();

    const qualita = await getQualitaUvaPeriodo('v1', annata);
    expect(qualita.Barbera.gradazioneMedia).toBe(22);
    expect(qualita.Barbera.quantitaQli).toBe(25);

    const frutteto = await getStatisticheFruttetoPeriodo('f1', annata);
    expect(frutteto.produzioneTotaleKg).toBe(30);
    expect(frutteto.numeroRaccolte).toBe(1);
    expect(frutteto.scartoTotaleKg).toBe(2);
    expect(frutteto.produzionePerMese['2026-11']).toBe(30);
    expect(aggregateFrutteto).not.toHaveBeenCalled();

    const qualitaFrutta = await getQualitaFruttaPeriodo('f1', annata);
    expect(qualitaFrutta.Melo.calibro).toEqual({ M: 30 });
    expect(aggregateVigneto).not.toHaveBeenCalled();
    expect(aggregateFrutteto).not.toHaveBeenCalled();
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
      locationRef: { search: '', pathname: '/vigneto-statistiche-standalone.html', hash: '' },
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

describe('guard sorgente vigneto e frutteto', () => {
  const htmlFiles = [
    'modules/vigneto/views/vigneto-statistiche-standalone.html',
    'modules/frutteto/views/frutteto-statistiche-standalone.html'
  ];
  const pageFiles = [
    'modules/vigneto/js/vigneto-statistiche-page.js',
    'modules/frutteto/js/frutteto-statistiche-page.js'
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

  it('barra, .hidden, bind, niente filtro-anno né dashboardLink', () => {
    for (const rel of htmlFiles) {
      const html = readFileSync(join(root, rel), 'utf8');
      expect(html).not.toContain('filtro-anno');
      for (const id of ids) expect(html).toContain(`id="${id}"`);
      expect(html).toMatch(/\.hidden\s*\{[^}]*display\s*:\s*none\s*!important/);
      expect(html).not.toContain('dashboardLink');
    }
    for (const rel of pageFiles) {
      const src = readFileSync(join(root, rel), 'utf8');
      expect(src).not.toContain('filtro-anno');
      expect(src).toMatch(/bindReportPeriodo\s*\(/);
      expect(src).toContain("pageId: 'statistiche'");
      expect(src).toContain('applyStorageAfterAuth()');
      expect(src).not.toContain('dashboardLink');
      const iApply = src.indexOf('applyStorageAfterAuth()');
      const iLoad = src.indexOf('await loadCharts()');
      expect(iApply).toBeGreaterThan(-1);
      expect(iLoad).toBeGreaterThan(iApply);
    }
  });

  it('le dashboard restano su getStatistiche(id, anno)', () => {
    const vigneto = readFileSync(join(root, 'modules/vigneto/js/vigneto-dashboard-page.js'), 'utf8');
    const frutteto = readFileSync(join(root, 'modules/frutteto/js/frutteto-dashboard-page.js'), 'utf8');
    expect(vigneto).toContain('getStatisticheVigneto(currentVignetoId, currentAnno)');
    expect(frutteto).toContain('getStatisticheFrutteto(currentFruttetoId, currentAnno)');
  });
});

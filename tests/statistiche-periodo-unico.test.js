/**
 * Periodo unico Statistiche core (stessa barra dei Report).
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPORT_PERIODO_PAGINE,
  periodoAnnoOptions
} from '../modules/report/js/report-periodo.js';
import {
  hrefWithPeriodo,
  reportPeriodoStorageKey,
  resolvePeriodoStato
} from '../modules/report/js/report-periodo-stato.js';
import { bindReportPeriodo } from '../modules/report/js/report-periodo-binder.js';
import {
  STATISTICHE_PERIODO_PAGE_ID,
  dataInAnnoOPeriodo,
  isPeriodoIso,
  mesiDelPeriodo,
  periodoIsoDaStato
} from '../core/js/statistiche-periodo.js';
import { calcolaBloccoManodoperaAnnata } from '../core/js/statistiche-manodopera-blocco.js';
import { lavoroInAnnata } from '../core/js/statistiche-manodopera-blocco.js';
import { rowInAnnata } from '../core/js/statistiche-conto-terzi-blocco.js';
import { vendemmiaInAnnata, calcolaBloccoVignetoAnnata } from '../core/js/statistiche-vigneto-blocco.js';
import { raccoltaInAnnata as raccoltaFruttetoInAnnata } from '../core/js/statistiche-frutteto-blocco.js';
import { raccoltaInAnnata as raccoltaSeminativoInAnnata } from '../core/js/statistiche-seminativo-blocco.js';
import { eventoInAnnata } from '../core/js/statistiche-orticole-blocco.js';
import { movimentoInAnnata } from '../core/js/statistiche-magazzino-blocco.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const now = new Date(2026, 11, 12, 12, 0, 0, 0);

const AGR26 = { isoFrom: '2025-11-11', isoTo: '2026-11-10', label: 'Annata agraria 2025/26 (11 nov – 10 nov)' };
const SOL26 = { isoFrom: '2026-01-01', isoTo: '2026-12-31', label: 'Anno solare 2026' };
const CAMP2526 = { isoFrom: '2025-09-01', isoTo: '2026-08-31', label: 'Campagna 2025/26 (1 set – 31 ago)' };
const FINE26 = { isoFrom: '2026-11-11', isoTo: '2026-12-31', label: '11 nov 2026 — 31 dic 2026' };

function localDate(y, m, d) {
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
    periodLabel: { textContent: '' }
  };
}

const oreRows = [
  { operaioId: 'a', stato: 'validate', oreNette: 5, data: localDate(2025, 11, 10) },
  { operaioId: 'a', stato: 'validate', oreNette: 3, data: localDate(2025, 11, 11) },
  { operaioId: 'a', stato: 'validate', oreNette: 4, data: localDate(2026, 3, 15) },
  { operaioId: 'a', stato: 'validate', oreNette: 2, data: localDate(2026, 11, 10) },
  { operaioId: 'a', stato: 'validate', oreNette: 6, data: localDate(2026, 11, 11) },
  { operaioId: 'a', stato: 'validate', oreNette: 1.5, data: localDate(2026, 12, 5) }
];

const lavori = [
  { id: 'l1', stato: 'completato', dataInizio: localDate(2025, 11, 12) },
  { id: 'l2', stato: 'in_corso', dataInizio: localDate(2026, 11, 11) },
  { id: 'l3', stato: 'assegnato', dataInizio: localDate(2026, 6, 1) },
  { id: 'l4', stato: 'annullato', dataInizio: localDate(2026, 6, 2) },
  { id: 'l5', stato: 'completato', dataInizio: localDate(2026, 6, 3), clienteId: 'cli-1' }
];

describe('periodoIsoDaStato e opzioni statistiche', () => {
  it('pageId e modi', () => {
    expect(STATISTICHE_PERIODO_PAGE_ID).toBe('statistiche');
    expect([...REPORT_PERIODO_PAGINE.statistiche.modi]).toEqual(['agrarian', 'campagna', 'solar', 'custom']);
  });

  it('confini per modo, date invertite e vuote', () => {
    expect(periodoIsoDaStato({ modo: 'agrarian', anno: 2027 }, now)).toMatchObject({
      isoFrom: '2026-11-11',
      isoTo: '2027-11-10'
    });
    expect(periodoIsoDaStato({ modo: 'agrarian', anno: 2026 }, now)).toMatchObject({
      isoFrom: '2025-11-11',
      isoTo: '2026-11-10',
      label: 'Annata agraria 2025/26 (11 nov – 10 nov)'
    });
    expect(periodoIsoDaStato({ modo: 'campagna', anno: 2026 }, now)).toMatchObject({
      isoFrom: '2025-09-01',
      isoTo: '2026-08-31'
    });
    expect(periodoIsoDaStato({ modo: 'solar', anno: 2026 }, now)).toMatchObject({
      isoFrom: '2026-01-01',
      isoTo: '2026-12-31'
    });
    expect(periodoIsoDaStato({ modo: 'custom', da: '2026-03-01', a: '2026-03-31' }, now)).toMatchObject({
      isoFrom: '2026-03-01',
      isoTo: '2026-03-31'
    });
    expect(periodoIsoDaStato({ modo: 'custom', da: '2026-03-31', a: '2026-03-01' }, now)).toMatchObject({
      isoFrom: '2026-03-01',
      isoTo: '2026-03-31'
    });
    expect(periodoIsoDaStato({ modo: 'custom', da: '', a: '' }, now)).toMatchObject({
      isoFrom: '2026-11-11',
      isoTo: '2027-11-10'
    });
  });

  it('12 opzioni, prima 2026/27, uguali a entrate', () => {
    const opts = periodoAnnoOptions('statistiche', 'agrarian', now);
    const entrate = periodoAnnoOptions('entrate', 'agrarian', now);
    expect(opts).toHaveLength(12);
    expect(opts[0]).toMatchObject({ value: 2027, text: 'Annata agraria 2026/27' });
    expect(opts).toEqual(entrate);
  });
});

describe('stato statistiche: URL, storage, default, link', () => {
  it('precedenza e chiave condivisa con i Report', () => {
    const key = reportPeriodoStorageKey('t1', 'u1');
    expect(key).toBe('gfv_report_periodo_v1:t1:u1');

    const daUrl = resolvePeriodoStato({
      pageId: 'statistiche',
      search: '?modo=solar&anno=2026',
      now
    });
    expect(daUrl.source).toBe('url');
    expect(daUrl.stato).toMatchObject({ modo: 'solar', anno: 2026 });

    const storage = memoryStorage({
      [key]: JSON.stringify({ modo: 'campagna', anno: 2026, da: '', a: '' })
    });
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
      search: '?modo=solar&anno=2099',
      now,
      tenantId: 't1',
      uid: 'u1'
    });
    expect(fallback.source).toBe('default');
    expect(fallback.stato).toEqual({ modo: 'agrarian', anno: 2027, da: '', a: '' });

    const href = './report-manodopera-standalone.html';
    expect(hrefWithPeriodo(href, null)).toBe(href);
    expect(hrefWithPeriodo(href, { modo: 'solar', anno: 2026, da: '', a: '' }))
      .toBe(`${href}?modo=solar&anno=2026`);
  });
});

describe('bindReportPeriodo pageId statistiche', () => {
  it('default senza persist; cambio a solare scrive stato, storage e URL', () => {
    const storage = memoryStorage();
    const replaceCalls = [];
    const els = makeEls();
    let changes = 0;
    const binder = bindReportPeriodo({
      pageId: 'statistiche',
      els,
      storage,
      locationRef: { search: '', pathname: '/statistiche-standalone.html', hash: '' },
      historyRef: {
        state: {},
        replaceState(_s, _t, url) { replaceCalls.push(url); }
      },
      getAuthIds: () => ({ tenantId: 't1', uid: 'u1' }),
      now,
      onPeriodChange: () => { changes += 1; },
      formatLabel: (b) => b.label
    });

    expect(binder.applyStorageAfterAuth()).toBe(false);
    expect(Object.keys(storage._map)).toHaveLength(0);
    expect(replaceCalls).toHaveLength(0);
    expect(binder.statoPerLink()).toBeNull();
    expect(els.periodLabel.textContent).toBe('Annata agraria 2026/27 (11 nov – 10 nov)');

    els.selMode.value = 'solar';
    els.selMode.dispatchEvent('change');
    expect(changes).toBe(1);
    expect(binder.statoPerLink()).toMatchObject({ modo: 'solar', anno: 2026 });
    expect(storage._map['gfv_report_periodo_v1:t1:u1']).toContain('"modo":"solar"');
    expect(replaceCalls).toEqual(['/statistiche-standalone.html?modo=solar&anno=2026']);
  });
});

describe('manodopera sul periodo', () => {
  function blocco(periodo) {
    return calcolaBloccoManodoperaAnnata({
      periodo,
      oggi: now,
      oreRows,
      lavori
    });
  }

  it('ore validate e lavori per AGR26, SOL26, CAMP2526 e intervallo', () => {
    const agr = blocco(AGR26);
    expect(agr.oreValidateAnno).toBe(9);
    expect(agr.lavoriAttiviAnno).toBe(1);
    expect(agr.lavoriCompletatiAnno).toBe(1);
    expect(agr.lavoriAnnullatiAnno).toBe(1);
    expect(agr.anno).toBeNull();
    expect(agr.periodo).toEqual(AGR26);

    const sol = blocco(SOL26);
    expect(sol.oreValidateAnno).toBe(13.5);
    expect(sol.lavoriAttiviAnno).toBe(2);
    expect(sol.lavoriCompletatiAnno).toBe(0);
    expect(sol.lavoriAnnullatiAnno).toBe(1);

    expect(blocco(CAMP2526).oreValidateAnno).toBe(12);
    expect(blocco(FINE26).oreValidateAnno).toBe(7.5);
  });

  it('media: fuori periodo = label intera; dentro = mese in corso', () => {
    const agr = blocco(AGR26);
    expect(agr.mediaOreGiornoMeseCorrente).toBe(3);
    expect(agr.mediaOreGiornoEtichetta).toBe(AGR26.label);
    expect(agr.oreValidateMeseCorrente).toBe(9);

    const sol = blocco(SOL26);
    expect(sol.mediaOreGiornoMeseCorrente).toBe(1.5);
    expect(sol.mediaOreGiornoEtichetta).toBe('Dic 2026');
    expect(sol.oreValidateMeseCorrente).toBe(1.5);
  });

  it('serie mensile SOL26 (12) e AGR26 (13) e API anno solare', () => {
    const sol = blocco(SOL26);
    expect(sol.orePerMese.map((b) => b.label)).toEqual([
      'Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'
    ]);
    expect(sol.orePerMese.map((b) => b.ore)).toEqual([0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 8, 1.5]);

    const agr = blocco(AGR26);
    expect(agr.orePerMese).toHaveLength(13);
    expect(agr.orePerMese[0]).toMatchObject({ chiave: '2025-11', label: 'Nov 25', ore: 3 });
    expect(agr.orePerMese[4]).toMatchObject({ chiave: '2026-03', label: 'Mar 26', ore: 4 });
    expect(agr.orePerMese[12]).toMatchObject({ chiave: '2026-11', label: 'Nov 26', ore: 2 });

    const legacy = calcolaBloccoManodoperaAnnata({
      anno: 2026,
      oggi: now,
      oreRows,
      lavori
    });
    expect(legacy.oreValidateAnno).toBe(13.5);
    expect(legacy.anno).toBe(2026);
    expect(legacy.periodo).toBeNull();
    expect(legacy.orePerMese).toHaveLength(12);
  });
});

describe('vigneto sul periodo', () => {
  const input = {
    vigneti: [{ id: 'v1', superficieEttari: 2 }],
    vendemmie: [
      { quantitaQli: 10, data: localDate(2025, 9, 20) },
      { quantitaQli: 20, data: localDate(2026, 9, 15) },
      { quantitaQli: 5, data: localDate(2026, 11, 12) }
    ]
  };

  it('produzione e resa', () => {
    expect(calcolaBloccoVignetoAnnata({ ...input, periodo: AGR26 }).produzioneQli).toBe(20);
    expect(calcolaBloccoVignetoAnnata({ ...input, periodo: SOL26 }).produzioneQli).toBe(25);
    expect(calcolaBloccoVignetoAnnata({ ...input, periodo: CAMP2526 }).produzioneQli).toBe(10);
    expect(calcolaBloccoVignetoAnnata({ ...input, periodo: AGR26 }).resaQliHa).toBe(10);
  });
});

describe('estremi inclusi e mesiDelPeriodo', () => {
  const preds = [
    (row, p) => lavoroInAnnata({ dataInizio: row }, p),
    (row, p) => rowInAnnata({ dataInizio: row }, p),
    (row, p) => vendemmiaInAnnata({ data: row }, p),
    (row, p) => raccoltaFruttetoInAnnata({ data: row }, p),
    (row, p) => raccoltaSeminativoInAnnata({ data: row }, p),
    (row, p) => eventoInAnnata({ data: row }, p),
    (row, p) => movimentoInAnnata({ data: row }, p)
  ];

  function tutti(data, periodo, atteso) {
    for (const pred of preds) {
      expect(pred(data, periodo)).toBe(atteso);
    }
  }

  it('confini AGR26, CAMP2526, SOL26 e anno numerico', () => {
    tutti(localDate(2026, 11, 10), AGR26, true);
    tutti(localDate(2026, 11, 11), AGR26, false);
    tutti(localDate(2025, 11, 11), AGR26, true);
    tutti(localDate(2025, 11, 10), AGR26, false);
    tutti(localDate(2026, 8, 31), CAMP2526, true);
    tutti(localDate(2026, 9, 1), CAMP2526, false);
    tutti(localDate(2026, 12, 31), SOL26, true);
    tutti(localDate(2027, 1, 1), SOL26, false);
    tutti(localDate(2026, 6, 1), 2026, true);
    tutti(localDate(2025, 12, 31), 2026, false);
    tutti(localDate(2027, 1, 1), 2026, false);
    expect(dataInAnnoOPeriodo(null, AGR26)).toBe(false);
    expect(dataInAnnoOPeriodo('', 2026)).toBe(false);
    expect(isPeriodoIso(AGR26)).toBe(true);
  });

  it('mesi toccati, senza tetto; periodo non valido → []', () => {
    const mesi = mesiDelPeriodo({ isoFrom: '2024-12-15', isoTo: '2026-01-02' });
    expect(mesi).toHaveLength(14);
    expect(mesi[0]).toMatchObject({ chiave: '2024-12', label: 'Dic 24', ore: 0 });
    expect(mesi[13]).toMatchObject({ chiave: '2026-01', label: 'Gen 26', ore: 0 });
    expect(mesiDelPeriodo(null)).toEqual([]);
    expect(mesiDelPeriodo({})).toEqual([]);
  });
});

describe('guard sorgente statistiche', () => {
  const html = readFileSync(join(root, 'core/statistiche-standalone.html'), 'utf8');
  const controller = readFileSync(join(root, 'core/js/statistiche-controller.js'), 'utf8');
  const events = readFileSync(join(root, 'core/js/statistiche-events.js'), 'utf8');
  const sezioni = [
    'core/js/statistiche-manodopera-section.js',
    'core/js/statistiche-conto-terzi-section.js',
    'core/js/statistiche-magazzino-section.js',
    'core/js/statistiche-vigneto-section.js',
    'core/js/statistiche-frutteto-section.js',
    'core/js/statistiche-seminativo-section.js',
    'core/js/statistiche-orticole-section.js'
  ].map((rel) => readFileSync(join(root, rel), 'utf8'));

  it('markup, bind, controller, eventi, etichette, hrefReport', () => {
    for (const id of [
      'filter-modo-periodo',
      'group-year',
      'filter-anno-moduli',
      'group-from',
      'date-from',
      'group-to',
      'date-to',
      'period-label'
    ]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).not.toContain('filter-data-da');
    expect(html).not.toContain('filter-data-a');
    expect(html).not.toContain('statistiche-annata-moduli-bar');
    expect(html).not.toContain('dashboardLink');
    expect(html).toMatch(/\.hidden\s*\{[^}]*display\s*:\s*none\s*!important/);
    expect(html).toContain("bindReportPeriodo({ pageId: 'statistiche'");
    const iApply = html.indexOf('applyStorageAfterAuth()');
    const iInit = html.indexOf('initAppEarly = initAppWrapper()');
    expect(iApply).toBeGreaterThan(-1);
    expect(iInit).toBeGreaterThan(iApply);
    expect(html).not.toContain('(annata)');
    expect(html).not.toContain("nell'annata");

    expect(controller).not.toContain("getElementById('filter-data-da')");
    expect(controller).not.toContain('resolvePeriodoMacchineAnnata(');
    expect(events).not.toContain('filter-data-');

    for (const src of sezioni) {
      expect(src).toContain('hrefReport');
      expect(src).not.toContain('(annata)');
      expect(src).not.toContain("nell'annata");
      expect(src).not.toContain("nell\\'annata");
    }
  });
});

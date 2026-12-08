/**
 * @vitest-environment node
 * PR5: Vista conferimento Entrate segue il periodo condiviso.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  annataConferimentoBounds,
  conferimentiNelPeriodo,
  conferimentoHaMovimentiFuoriPeriodo,
  scegliConferimento,
  etichettaAnnataConferimento,
  testoAvvisoFuoriPeriodo
} from '../core/admin/js/entrate-utils.js';
import { Conferimento } from '../core/models/Conferimento.js';
import { periodoBounds } from '../modules/report/js/report-periodo.js';
import { periodoStatoDefault, hrefWithPeriodo } from '../modules/report/js/report-periodo-stato.js';
import { bindReportPeriodo } from '../modules/report/js/report-periodo-binder.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const now = new Date(2026, 11, 8, 12, 0, 0, 0);

function isoDay(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function boundsIso(stato) {
  const b = periodoBounds('entrate', stato, now);
  return { startIso: isoDay(b.start), endIso: isoDay(b.end) };
}

const conferimenti = [
  { id: 'cA', annata: '2025' },
  { id: 'cB', annata: '2025' },
  { id: 'cC', annata: '2026' },
  { id: 'cD', annata: '2024' },
  { id: 'cE', annata: 'abc' },
  { id: 'cF', annata: '2026' }
];

const consegne = [
  { conferimentoId: 'cA', data: '2025-12-01' },
  { conferimentoId: 'cF', data: '2026-03-01' }
];

const entrate = [
  { conferimentoId: 'cB', data: '2026-12-01', tipo: 'acconto' }
];

function idsNelPeriodo(stato, consegneExtra = consegne, entrateExtra = entrate) {
  const { startIso, endIso } = boundsIso(stato);
  return conferimentiNelPeriodo(conferimenti, consegneExtra, entrateExtra, startIso, endIso).map(
    (c) => c.id
  );
}

describe('entrate-utils: periodo conferimenti', () => {
  it('annataConferimentoBounds e etichettaAnnataConferimento', () => {
    expect(annataConferimentoBounds('2025')).toEqual({
      startIso: '2025-11-11',
      endIso: '2026-11-10'
    });
    expect(annataConferimentoBounds('abc')).toBeNull();
    expect(etichettaAnnataConferimento('2025')).toBe('2025/26');
    expect(etichettaAnnataConferimento('2099')).toBe('2099/00');
    expect(etichettaAnnataConferimento('abc')).toBe('abc');
  });

  it('conferimentiNelPeriodo: 4 modalità + default + intervallo (dataset PR5)', () => {
    const def = periodoStatoDefault('entrate', now);
    expect(boundsIso(def)).toEqual({ startIso: '2026-11-11', endIso: '2027-11-10' });
    expect(idsNelPeriodo(def)).toEqual(['cC', 'cB', 'cE']);

    expect(idsNelPeriodo({ modo: 'agrarian', anno: 2026, da: '', a: '' })).toEqual([
      'cF',
      'cA',
      'cE'
    ]);
    expect(idsNelPeriodo({ modo: 'campagna', anno: 2026, da: '', a: '' })).toEqual([
      'cF',
      'cA',
      'cD',
      'cE'
    ]);
    expect(idsNelPeriodo({ modo: 'solar', anno: 2026, da: '', a: '' })).toEqual([
      'cC',
      'cF',
      'cB',
      'cE'
    ]);
    expect(
      idsNelPeriodo({ modo: 'custom', anno: null, da: '2026-10-01', a: '2026-12-31' })
    ).toEqual(['cC', 'cB', 'cE']);
  });

  it('estremi inclusivi agrarian 2026 per consegna cF', () => {
    const { startIso, endIso } = boundsIso({ modo: 'agrarian', anno: 2026, da: '', a: '' });
    expect(startIso).toBe('2025-11-11');
    expect(endIso).toBe('2026-11-10');
    const withEnd = conferimentiNelPeriodo(
      [{ id: 'cF', annata: '2026' }],
      [{ conferimentoId: 'cF', data: '2026-11-10' }],
      [],
      startIso,
      endIso
    );
    expect(withEnd.map((c) => c.id)).toEqual(['cF']);
    const afterEnd = conferimentiNelPeriodo(
      [{ id: 'cF', annata: '2026' }],
      [{ conferimentoId: 'cF', data: '2026-11-11' }],
      [],
      startIso,
      endIso
    );
    expect(afterEnd.map((c) => c.id)).toEqual([]);
  });

  it('scegliConferimento', () => {
    expect(scegliConferimento(['cC', 'cB', 'cE'], 'cB')).toBe('cB');
    expect(scegliConferimento(['cC', 'cB', 'cE'], 'cA')).toBe('cC');
    expect(scegliConferimento([], 'cB')).toBeNull();
  });

  it('conferimentoHaMovimentiFuoriPeriodo', () => {
    const solar = boundsIso({ modo: 'solar', anno: 2026, da: '', a: '' });
    const agrarian = boundsIso({ modo: 'agrarian', anno: 2026, da: '', a: '' });
    const cA = { id: 'cA', annata: '2025' };
    expect(
      conferimentoHaMovimentiFuoriPeriodo(cA, consegne, entrate, solar.startIso, solar.endIso)
    ).toBe(true);
    expect(
      conferimentoHaMovimentiFuoriPeriodo(cA, consegne, entrate, agrarian.startIso, agrarian.endIso)
    ).toBe(false);
    expect(
      conferimentoHaMovimentiFuoriPeriodo(
        cA,
        consegne,
        [...entrate, { conferimentoId: 'cA', data: '2026-12-05', tipo: 'acconto' }],
        agrarian.startIso,
        agrarian.endIso
      )
    ).toBe(true);
  });
});

describe('Entrate Vista conferimento: guard sorgente (fallisce sulla base)', () => {
  const src = readFileSync(join(root, 'core/admin/entrate-standalone.html'), 'utf8');

  it('nessun cf-annata; cf-conf presente; onPeriodChange richiama renderConferimentoVista', () => {
    expect(src).not.toMatch(/cf-annata/);
    expect(src).toMatch(/id="cf-conf"/);
    expect(src).toMatch(/onPeriodChange:\s*\(\)\s*=>\s*\{[\s\S]*renderConferimentoVista\s*\(/);
  });

  it('labelBreve usa etichetta 2025/26', () => {
    expect(new Conferimento({ categoriaProdotto: 'uva', annata: '2025' }).labelBreve('Rossi')).toBe(
      'Uva 2025/26, Rossi'
    );
  });
});

describe('Banner fuori periodo consegna (fallisce sulla base)', () => {
  it('testoAvvisoFuoriPeriodo', () => {
    expect(testoAvvisoFuoriPeriodo('consegna')).toBe(
      'Consegna salvata, ma fuori dal periodo mostrato'
    );
    expect(testoAvvisoFuoriPeriodo('entrata')).toBe(
      'Entrata salvata, ma fuori dal periodo mostrato'
    );
  });

  it('form-consegna passa showFuoriPeriodoBanner(\'consegna\'); acconto/entrata no; niente alert', () => {
    const src = readFileSync(join(root, 'core/admin/entrate-standalone.html'), 'utf8');
    const consegnaStart = src.indexOf("getElementById('form-consegna').addEventListener('submit'");
    const accontoStart = src.indexOf("getElementById('form-acconto').addEventListener('submit'");
    const entrataStart = src.indexOf("getElementById('form-entrata').addEventListener('submit'");
    expect(consegnaStart).toBeGreaterThan(-1);
    expect(accontoStart).toBeGreaterThan(-1);
    expect(entrataStart).toBeGreaterThan(-1);

    const consegnaBlock = src.slice(consegnaStart, entrataStart > consegnaStart ? src.indexOf("getElementById('f-tipo').addEventListener('change'") : src.length);
    expect(consegnaBlock).toMatch(/showFuoriPeriodoBanner\(\s*['"]consegna['"]\s*\)/);
    expect(consegnaBlock).not.toMatch(/showFuoriPeriodoBanner\(\s*\)/);

    const accontoBlock = src.slice(accontoStart, consegnaStart);
    expect(accontoBlock).toMatch(/showFuoriPeriodoBanner\s*\(/);
    expect(accontoBlock).not.toMatch(/showFuoriPeriodoBanner\(\s*['"]consegna['"]\s*\)/);

    const entrataBlock = src.slice(entrataStart);
    expect(entrataBlock).toMatch(/showFuoriPeriodoBanner\s*\(/);
    expect(entrataBlock).not.toMatch(/showFuoriPeriodoBanner\(\s*['"]consegna['"]\s*\)/);

    expect(src).not.toMatch(/alert\(\s*['"][^'"]*fuori dal periodo[^'"]*['"]\s*\)/);
  });
});

describe('Regole condivise periodo (PR1-4 + PR5)', () => {
  it('cf-conf non entra in href/storage/URL; ct-link senza query sul default', () => {
    const src = readFileSync(join(root, 'core/admin/entrate-standalone.html'), 'utf8');
    expect(src).toMatch(/hrefWithPeriodo\s*\(/);
    expect(src).toMatch(/localStorage|writePeriodoToStorage|readPeriodoFromStorage|replaceState|URLSearchParams/);
    // cf-conf è solo select locale: non deve comparire accanto alle API di periodo/URL
    const periodApiHits = src.match(
      /hrefWithPeriodo\([\s\S]{0,220}|replaceState\([\s\S]{0,220}|URLSearchParams\([\s\S]{0,220}|localStorage[\s\S]{0,120}/g
    ) || [];
    for (const hit of periodApiHits) {
      expect(hit).not.toMatch(/cf-conf/);
    }

    function memoryStorage() {
      const map = new Map();
      return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        removeItem: (k) => map.delete(k)
      };
    }
    function makeSelect(initial = '') {
      const options = [];
      const listeners = {};
      return {
        _value: initial,
        get value() { return this._value; },
        set value(v) { this._value = String(v); },
        options,
        set innerHTML(_html) { options.length = 0; this._value = ''; },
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
      const listeners = {};
      return {
        _value: initial,
        get value() { return this._value; },
        set value(v) { this._value = String(v); },
        addEventListener(type, fn) {
          if (!listeners[type]) listeners[type] = [];
          listeners[type].push(fn);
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
    const base = '../../modules/report/views/report-conto-terzi-standalone.html';
    const binder = bindReportPeriodo({
      pageId: 'entrate',
      els: {
        selMode: makeSelect('agrarian'),
        selYear: makeSelect(''),
        groupYear: makeGroup(),
        groupFrom: makeGroup(),
        groupTo: makeGroup(),
        dateFrom: makeInput(''),
        dateTo: makeInput(''),
        periodLabel: { textContent: '' }
      },
      storage: memoryStorage(),
      locationRef: { search: '', pathname: '/entrate-standalone.html', hash: '' },
      historyRef: { state: {}, replaceState() {} },
      getAuthIds: () => ({ tenantId: 't1', uid: 'u1' }),
      now
    });
    binder.applyStorageAfterAuth();
    expect(hrefWithPeriodo(base, binder.statoPerLink())).toBe(base);
  });

  it('annataCorrente scrittura e consegne-service invariati rispetto alla base', () => {
    const entrateSrc = readFileSync(join(root, 'core/admin/entrate-standalone.html'), 'utf8');
    const consegneSrc = readFileSync(join(root, 'core/services/consegne-service.js'), 'utf8');
    const accontoMatch = entrateSrc.match(/annata:\s*annataCorrente\(\)/g) || [];
    expect(accontoMatch.length).toBeGreaterThanOrEqual(2);
    expect(consegneSrc).toMatch(/annata:\s*meta\.annata\s*\|\|\s*annataCorrente\(\)/);
  });

  it('fixture legacy e snapshot markup periodo presenti', () => {
    const fixture = readFileSync(
      join(root, 'tests/fixtures/report-periodo-legacy.json'),
      'utf8'
    );
    expect(fixture.length).toBeGreaterThan(10);
    const snap = readFileSync(
      join(root, 'tests/__snapshots__/report-periodo-markup.test.js.snap'),
      'utf8'
    );
    expect(snap).toMatch(/entrate/);
    expect(snap).not.toMatch(/cf-conf/);
  });
});

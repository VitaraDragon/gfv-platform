/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  periodoAnnoOptions,
  periodoBounds,
  periodoSerie,
  periodoSerieCustomPolicy
} from '../modules/report/js/report-periodo.js';
import { buildAnnate } from '../modules/report/services/report-sintesi-aggregate.js';
import { buildCampagne } from '../modules/report/js/report-time-range.js';
import { hrefReportDedicato } from '../modules/report/services/report-sintesi-aggregate.js';
import { buildReportSectionCards } from '../modules/report/js/report-hub-cards.js';
import {
  hrefWithPeriodo,
  isValidIsoDate,
  parsePeriodoFromSearch,
  periodoStatoDefault,
  readPeriodoFromStorage,
  reportPeriodoStorageKey,
  resolvePeriodoStato,
  serializePeriodoToSearch,
  validatePeriodoStato,
  writePeriodoToStorage
} from '../modules/report/js/report-periodo-stato.js';

function noonLocal(clockYmd) {
  const [ys, ms, ds] = clockYmd.split('-').map(Number);
  return new Date(ys, ms - 1, ds, 12, 0, 0, 0);
}

function serializeLocal(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return null;
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
}

function memoryStorage(seed = {}) {
  const map = { ...seed };
  return {
    getItem(k) {
      if (Object.prototype.hasOwnProperty.call(map, k)) return map[k];
      return null;
    },
    setItem(k, v) { map[k] = String(v); },
    _map: map
  };
}

describe('periodoSerie parity', () => {
  const now = noonLocal('2026-12-07');

  it('agrarian/solar = buildAnnate; campagna = buildCampagne', () => {
    for (const pageId of ['sintesi', 'vigneto', 'terreni']) {
      const agrarian = periodoSerie(pageId, { modo: 'agrarian', anno: 2026 }, { n: 4, now });
      expect(agrarian).toEqual(buildAnnate(2026, { modo: 'agraria', n: 4, now }));
      const solar = periodoSerie(pageId, { modo: 'solar', anno: 2026 }, { n: 4, now });
      expect(solar).toEqual(buildAnnate(2026, { modo: 'solare', n: 4, now }));
      const campagna = periodoSerie(pageId, { modo: 'campagna', anno: 2026 }, { n: 4, now });
      expect(campagna).toEqual(buildCampagne(2026, { n: 4, now }));
    }
  });

  it('custom (Aperto 1 B): solo un periodo, senzaConfronto', () => {
    expect(periodoSerieCustomPolicy()).toBe('solo-periodo');
    const serie = periodoSerie('sintesi', {
      modo: 'custom',
      da: '2026-01-01',
      a: '2026-01-31'
    }, { n: 4, now });
    expect(serie).toHaveLength(1);
    expect(serie[0].senzaConfronto).toBe(true);
    expect(serie[0].startIso).toBe('2026-01-01');
    expect(serie[0].endIso).toBe('2026-01-31');
  });
});

describe('bounds 4 modalità × 3 pagine', () => {
  it('annata cambia anno di riferimento a 10/11 vs 11/11', () => {
    const a = periodoBounds('sintesi', { modo: 'agrarian', anno: null }, noonLocal('2026-11-10'));
    const b = periodoBounds('sintesi', { modo: 'agrarian', anno: null }, noonLocal('2026-11-11'));
    expect(serializeLocal(a.start)).toBe('2025-11-11 00:00:00.000');
    expect(serializeLocal(b.start)).toBe('2026-11-11 00:00:00.000');
  });

  it('campagna 31/8 vs 1/9', () => {
    const a = periodoBounds('vigneto', { modo: 'campagna', anno: null }, noonLocal('2026-08-31'));
    const b = periodoBounds('vigneto', { modo: 'campagna', anno: null }, noonLocal('2026-09-01'));
    expect(serializeLocal(a.end)).toBe('2026-08-31 23:59:59.999');
    expect(serializeLocal(b.start)).toBe('2026-09-01 00:00:00.000');
  });

  it('bisestili e intervallo', () => {
    const agr = periodoBounds('terreni', { modo: 'agrarian', anno: 2024 }, noonLocal('2026-12-07'));
    expect(serializeLocal(agr.start)).toBe('2023-11-11 00:00:00.000');
    expect(serializeLocal(agr.end)).toBe('2024-11-10 23:59:59.999');
    const sol = periodoBounds('sintesi', { modo: 'solar', anno: 2024 }, noonLocal('2026-12-07'));
    expect(serializeLocal(sol.start)).toBe('2024-01-01 00:00:00.000');
    expect(serializeLocal(sol.end)).toBe('2024-12-31 23:59:59.999');
    const cam = periodoBounds('vigneto', { modo: 'campagna', anno: 2024 }, noonLocal('2026-12-07'));
    expect(serializeLocal(cam.end)).toBe('2024-08-31 23:59:59.999');
    const inv = periodoBounds('sintesi', {
      modo: 'custom',
      da: '2024-02-29',
      a: '2025-02-28'
    }, noonLocal('2026-12-07'));
    expect(serializeLocal(inv.start)).toBe('2024-02-29 00:00:00.000');
    expect(serializeLocal(inv.end)).toBe('2025-02-28 23:59:59.999');
  });

  it('intervallo invertito, vuoto→annata, un giorno', () => {
    const now = noonLocal('2026-12-07');
    const inv = periodoBounds('vigneto', { modo: 'custom', da: '2026-06-15', a: '2026-03-01' }, now);
    expect(serializeLocal(inv.start)).toBe('2026-03-01 00:00:00.000');
    expect(serializeLocal(inv.end)).toBe('2026-06-15 23:59:59.999');
    const empty = periodoBounds('terreni', { modo: 'custom', da: '', a: '' }, now);
    expect(serializeLocal(empty.start)).toBe('2026-11-11 00:00:00.000');
    expect(serializeLocal(empty.end)).toBe('2027-11-10 23:59:59.999');
    const one = periodoBounds('sintesi', { modo: 'custom', da: '2026-05-01', a: '2026-05-01' }, now);
    expect(serializeLocal(one.start)).toBe('2026-05-01 00:00:00.000');
    expect(serializeLocal(one.end)).toBe('2026-05-01 23:59:59.999');
  });

  it('nessun anno futuro nelle opzioni', () => {
    const now = noonLocal('2026-12-07');
    for (const pageId of ['sintesi', 'vigneto', 'terreni']) {
      for (const modo of ['agrarian', 'campagna', 'solar']) {
        const opts = periodoAnnoOptions(pageId, modo, now);
        const max = Math.max(...opts.map((o) => o.value));
        const def = opts[0].value;
        expect(max).toBe(def);
        expect(opts.every((o) => o.value <= def)).toBe(true);
      }
    }
  });
});

describe('stato URL / storage precedenza', () => {
  const now = noonLocal('2026-12-07');

  it('isValidIsoDate rifiuta 2026-02-30', () => {
    expect(isValidIsoDate('2026-02-28')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
  });

  it('URL valido > storage > default', () => {
    const storage = memoryStorage({
      [reportPeriodoStorageKey('t1', 'u1')]: JSON.stringify({
        modo: 'solar',
        anno: 2025,
        da: '',
        a: ''
      })
    });
    const fromUrl = resolvePeriodoStato({
      pageId: 'sintesi',
      search: 'modo=agrarian&anno=2024',
      storage,
      tenantId: 't1',
      uid: 'u1',
      now
    });
    expect(fromUrl.source).toBe('url');
    expect(fromUrl.stato).toEqual({ modo: 'agrarian', anno: 2024, da: '', a: '' });

    const fromStore = resolvePeriodoStato({
      pageId: 'sintesi',
      search: 'modo=nope&anno=2024',
      storage,
      tenantId: 't1',
      uid: 'u1',
      now
    });
    expect(fromStore.source).toBe('storage');
    expect(fromStore.stato.modo).toBe('solar');

    const def = resolvePeriodoStato({
      pageId: 'sintesi',
      search: '',
      storage: memoryStorage(),
      tenantId: 't1',
      uid: 'u1',
      now
    });
    expect(def.source).toBe('default');
    expect(def.stato).toEqual(periodoStatoDefault('sintesi', now));
  });

  it('scarta URL incoerente e storage altro tenant/uid', () => {
    expect(validatePeriodoStato('sintesi', { modo: 'custom', anno: 2026, da: '2026-01-01', a: '2026-02-01' }, now))
      .toBeNull();
    expect(validatePeriodoStato('sintesi', { modo: 'agrarian', anno: 2099 }, now)).toBeNull();
    expect(validatePeriodoStato('sintesi', { modo: 'agrarian', anno: 'xx' }, now)).toBeNull();
    expect(validatePeriodoStato('sintesi', { modo: 'custom', da: '2026-02-30', a: '2026-03-01' }, now)).toBeNull();

    const storage = memoryStorage({
      [reportPeriodoStorageKey('t1', 'u1')]: JSON.stringify({ modo: 'solar', anno: 2025, da: '', a: '' })
    });
    const other = resolvePeriodoStato({
      pageId: 'sintesi',
      search: '',
      storage,
      tenantId: 't2',
      uid: 'u1',
      now
    });
    expect(other.source).toBe('default');
  });

  it('PR3/PR4: campagna e anno condiviso 2016 validi; oltre 12 opzioni scartato; URL>storage>default', () => {
    const nowPr = noonLocal('2026-12-08');
    for (const pageId of ['frutteto', 'economici', 'manodopera', 'macchine', 'magazzino', 'conto-terzi', 'entrate']) {
      expect(validatePeriodoStato(pageId, { modo: 'campagna', anno: 2026 }, nowPr)).toMatchObject({
        modo: 'campagna',
        anno: 2026
      });
      expect(validatePeriodoStato(pageId, { modo: 'agrarian', anno: 2016 }, nowPr)).toMatchObject({
        modo: 'agrarian',
        anno: 2016
      });
      // oltre le 12 opzioni (es. 2013 con now 2026 → 14 anni fa)
      expect(validatePeriodoStato(pageId, { modo: 'agrarian', anno: 2013 }, nowPr)).toBeNull();

      const key = reportPeriodoStorageKey('t1', 'u1');
      const storage = memoryStorage({
        [key]: JSON.stringify({ modo: 'agrarian', anno: 2016, da: '', a: '' })
      });
      const fromStore = resolvePeriodoStato({
        pageId,
        search: 'modo=nope&anno=2099',
        storage,
        tenantId: 't1',
        uid: 'u1',
        now: nowPr
      });
      expect(fromStore.source).toBe('storage');
      expect(fromStore.stato.anno).toBe(2016);

      const fromUrl = resolvePeriodoStato({
        pageId,
        search: '?modo=agrarian&anno=2016',
        storage: memoryStorage(),
        tenantId: 't1',
        uid: 'u1',
        now: nowPr
      });
      expect(fromUrl.source).toBe('url');
      expect(fromUrl.stato.anno).toBe(2016);
    }
  });

  it('senza tenant/uid niente lettura/scrittura; storage che lancia', () => {
    expect(reportPeriodoStorageKey(null, 'u')).toBeNull();
    const throwing = {
      getItem() { throw new Error('boom'); },
      setItem() { throw new Error('boom'); }
    };
    expect(readPeriodoFromStorage('k', throwing)).toBeNull();
    expect(() => writePeriodoToStorage('k', { modo: 'agrarian', anno: 2026, da: '', a: '' }, throwing)).not.toThrow();
  });

  it('round-trip serialize/parse', () => {
    const stato = { modo: 'custom', anno: null, da: '2026-01-01', a: '2026-02-01' };
    const q = serializePeriodoToSearch(stato, 'foo=1');
    expect(q).toContain('foo=1');
    expect(parsePeriodoFromSearch(q)).toMatchObject({ modo: 'custom', da: '2026-01-01', a: '2026-02-01' });
  });
});

describe('link periodo', () => {
  it('hrefReportDedicato / hub senza stato invariati; con stato aggiungono query', () => {
    expect(hrefReportDedicato('vigneto')).toBe('./report-standalone.html');
    expect(hrefReportDedicato('vigneto', { modo: 'solar', anno: 2025, da: '', a: '' }))
      .toBe('./report-standalone.html?modo=solar&anno=2025');
    expect(hrefWithPeriodo('./report-terreni-standalone.html?x=1', { modo: 'agrarian', anno: 2026, da: '', a: '' }))
      .toBe('./report-terreni-standalone.html?x=1&modo=agrarian&anno=2026');
    const cards = buildReportSectionCards([]);
    expect(cards.find((c) => c.id === 'sintesi').href).toBe('./report-sintesi-standalone.html');
  });
});

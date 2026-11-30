/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  buildStoricoCostoOraOnChange,
  tariffaMacchinaAllaData
} from '../core/services/tariffa-macchina.js';
import { costiMacchineFromOreMap } from '../modules/report/services/report-macchine-shared.js';
import {
  countEconomiciIncompleteByCategory,
  listMacchineSenzaTariffaIds
} from '../modules/report/services/report-economici-aggregate.js';

describe('tariffaMacchinaAllaData', () => {
  it('senza storico restituisce costoOra', () => {
    expect(tariffaMacchinaAllaData({ costoOra: 40 }, '2024-06-01')).toBe(40);
    expect(tariffaMacchinaAllaData({ costoOra: null }, '2024-06-01')).toBe(null);
  });

  it('due tariffe con cambio a metà anno', () => {
    const m = {
      costoOra: 50,
      storicoCostoOra: [
        { costoOra: 30, validoDal: null },
        { costoOra: 50, validoDal: '2025-07-01' }
      ]
    };
    expect(tariffaMacchinaAllaData(m, '2025-06-30')).toBe(30);
    expect(tariffaMacchinaAllaData(m, '2025-07-01')).toBe(50);
    expect(tariffaMacchinaAllaData(m, '2025-12-01')).toBe(50);
  });

  it('data prima del primo cambio usa la tariffa «da sempre»', () => {
    const m = {
      costoOra: 60,
      storicoCostoOra: [
        { costoOra: 25, validoDal: null },
        { costoOra: 40, validoDal: '2024-03-01' },
        { costoOra: 60, validoDal: '2026-01-01' }
      ]
    };
    expect(tariffaMacchinaAllaData(m, '2023-12-31')).toBe(25);
  });

  it('buildStoricoCostoOraOnChange: primo cambio mette la vecchia da sempre', () => {
    const storico = buildStoricoCostoOraOnChange({ costoOra: 30 }, 45, '2026-03-15');
    expect(storico).toEqual([
      { costoOra: 30, validoDal: null },
      { costoOra: 45, validoDal: '2026-03-15' }
    ]);
  });
});

describe('report ore × tariffa storica', () => {
  it('lavoro con ore prima e dopo il cambio usa la tariffa giusta', () => {
    const macchina = {
      id: 't1',
      costoOra: 50,
      storicoCostoOra: [
        { costoOra: 30, validoDal: null },
        { costoOra: 50, validoDal: '2025-07-01' }
      ]
    };
    const macchineById = new Map([['t1', macchina]]);
    const nomi = new Map([['t1', 'Fiat']]);

    const prima = costiMacchineFromOreMap({ t1: 2 }, macchineById, nomi, {
      dataIso: '2025-06-01',
      hasParco: true
    });
    expect(prima.costoMacchine).toBe(60); // 2 × 30
    expect(prima.voci[0].costoOra).toBe(30);

    const dopo = costiMacchineFromOreMap({ t1: 2 }, macchineById, nomi, {
      dataIso: '2025-08-01',
      hasParco: true
    });
    expect(dopo.costoMacchine).toBe(100); // 2 × 50
    expect(dopo.voci[0].costoOra).toBe(50);
  });

  it('senza storico il risultato è identico a oggi (numero in mappa)', () => {
    const asNumber = costiMacchineFromOreMap(
      { t1: 3 },
      new Map([['t1', 40]]),
      new Map([['t1', 'T']]),
      { dataIso: '2024-01-01', hasParco: true }
    );
    const asObj = costiMacchineFromOreMap(
      { t1: 3 },
      new Map([['t1', { costoOra: 40 }]]),
      new Map([['t1', 'T']]),
      { dataIso: '2024-01-01', hasParco: true }
    );
    expect(asNumber.costoMacchine).toBe(120);
    expect(asObj.costoMacchine).toBe(120);
  });
});

describe('mezzi senza tariffa', () => {
  it('dismesse e con 0 ore restano escluse', () => {
    const voci = [
      { categoria: 'macchine', prezzoMancante: true, macchinaId: 'ok', ore: 2 },
      { categoria: 'macchine', prezzoMancante: true, macchinaId: 'dismessa', ore: 5 },
      { categoria: 'macchine', prezzoMancante: true, macchinaId: 'zeroOre', ore: 0 }
    ];
    const meta = new Map([
      ['ok', { stato: 'disponibile' }],
      ['dismessa', { stato: 'dismesso' }],
      ['zeroOre', { stato: 'disponibile' }]
    ]);
    const ids = listMacchineSenzaTariffaIds(voci, meta);
    expect(ids).toEqual(['ok']);
    expect(countEconomiciIncompleteByCategory(voci, meta).macchine).toBe(1);
  });
});

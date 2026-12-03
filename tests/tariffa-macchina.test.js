/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  buildStoricoCostoOraOnChange,
  normalizzaDataIso,
  tariffaMacchinaAllaData
} from '../core/services/tariffa-macchina.js';
import {
  costiMacchineFromOreMap,
  costoOreMacchinaConVoce,
  hrefMacchineSenzaTariffa
} from '../modules/report/services/report-macchine-shared.js';
import {
  asteriscoMacchineIncomplete,
  buildEconomiciVoci,
  countEconomiciIncompleteByCategory,
  listMacchineSenzaTariffaIds
} from '../modules/report/services/report-economici-aggregate.js';
import { costoOreMacchinaAllaData } from '../core/services/tariffa-macchina.js';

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

  it('togliere la tariffa: voce null da quella data', () => {
    const storico = buildStoricoCostoOraOnChange(
      {
        costoOra: 50,
        storicoCostoOra: [
          { costoOra: 30, validoDal: null },
          { costoOra: 50, validoDal: '2025-07-01' }
        ]
      },
      null,
      '2026-02-01'
    );
    expect(storico).toEqual([
      { costoOra: 30, validoDal: null },
      { costoOra: 50, validoDal: '2025-07-01' },
      { costoOra: null, validoDal: '2026-02-01' }
    ]);
    const m = { costoOra: null, storicoCostoOra: storico };
    expect(tariffaMacchinaAllaData(m, '2025-08-01')).toBe(50);
    expect(tariffaMacchinaAllaData(m, '2026-02-01')).toBe(null);
    expect(tariffaMacchinaAllaData(m, '2026-06-01')).toBe(null);
  });

  it('stessa data: sostituisce la voce invece di aggiungerne un\'altra', () => {
    const storico = buildStoricoCostoOraOnChange(
      {
        costoOra: 40,
        storicoCostoOra: [
          { costoOra: 30, validoDal: null },
          { costoOra: 40, validoDal: '2026-03-15' }
        ]
      },
      55,
      '2026-03-15'
    );
    expect(storico).toEqual([
      { costoOra: 30, validoDal: null },
      { costoOra: 55, validoDal: '2026-03-15' }
    ]);
  });

  it('Timestamp a 00:30 Europe/Rome non usa il giorno UTC precedente', () => {
    // 1 luglio 2025 00:30 CEST = 30 giugno 2025 22:30 UTC
    const ts = {
      toDate: () => new Date('2025-06-30T22:30:00.000Z')
    };
    expect(normalizzaDataIso(ts)).toBe('2025-07-01');
    const m = {
      costoOra: 50,
      storicoCostoOra: [
        { costoOra: 30, validoDal: null },
        { costoOra: 50, validoDal: '2025-07-01' }
      ]
    };
    expect(tariffaMacchinaAllaData(m, ts)).toBe(50);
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

describe('costoOreMacchinaConVoce (spese/compensi)', () => {
  it('senza tariffa: costo 0 come oggi + voce per listMacchineSenzaTariffaIds', () => {
    const senza = { id: 'ok', costoOra: null, stato: 'disponibile' };
    const conTariffa = { id: 'ok', costoOra: 40, stato: 'disponibile' };
    const dismessa = { id: 'dismessa', costoOra: null, stato: 'dismesso' };

    const missing = costoOreMacchinaConVoce(senza, 'ok', 2, '2026-03-01');
    expect(missing.costo).toBe(0);
    expect(missing.costo).toBe(costoOreMacchinaAllaData(senza, 2, '2026-03-01'));
    expect(missing.voce).toEqual({
      categoria: 'macchine',
      prezzoMancante: true,
      macchinaId: 'ok',
      ore: 2,
      dismessa: false
    });

    const ok = costoOreMacchinaConVoce(conTariffa, 'ok', 2, '2026-03-01');
    expect(ok.costo).toBe(80);
    expect(ok.costo).toBe(costoOreMacchinaAllaData(conTariffa, 2, '2026-03-01'));
    expect(ok.voce).toBeNull();

    const skipDismessa = costoOreMacchinaConVoce(dismessa, 'dismessa', 5, '2026-03-01');
    expect(skipDismessa.costo).toBe(0);
    expect(skipDismessa.voce).toBeNull();

    const zeroOre = costoOreMacchinaConVoce(senza, 'ok', 0, '2026-03-01');
    expect(zeroOre.voce).toBeNull();

    const voci = [
      missing.voce,
      { categoria: 'macchine', prezzoMancante: true, macchinaId: 'dismessa', ore: 5, dismessa: true },
      { categoria: 'macchine', prezzoMancante: true, macchinaId: 'zeroOre', ore: 0 }
    ].filter(Boolean);
    expect(listMacchineSenzaTariffaIds(voci)).toEqual(['ok']);
  });

  it('senza storico i totali restano identici a costoOreMacchinaAllaData', () => {
    const m = { costoOra: 25 };
    expect(costoOreMacchinaConVoce(m, 't1', 3, '2024-01-01').costo).toBe(
      costoOreMacchinaAllaData(m, 3, '2024-01-01')
    );
  });

  it('href: una scheda o ?ids=', () => {
    const base = '/gestione-macchine-standalone.html';
    expect(hrefMacchineSenzaTariffa(['a'], base)).toBe(`${base}?macchinaId=a`);
    expect(hrefMacchineSenzaTariffa(['a', 'b'], base)).toBe(`${base}?ids=a%2Cb`);
  });
});

describe('asteriscoMacchineIncomplete (dettaglio spese riga)', () => {
  it('asterisco se la riga ha voci macchina incomplete, altrimenti stringa vuota', () => {
    const incomplete = [
      { categoria: 'macchine', prezzoMancante: true, macchinaId: 'trattore', ore: 3, dismessa: false }
    ];
    expect(asteriscoMacchineIncomplete(incomplete)).toBe('*');
    expect(asteriscoMacchineIncomplete([])).toBe('');
    expect(asteriscoMacchineIncomplete(null)).toBe('');
    expect(asteriscoMacchineIncomplete([
      { categoria: 'macchine', prezzoMancante: true, macchinaId: 'x', ore: 0 }
    ])).toBe('');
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

  it('buildEconomiciVoci preserva ore/dismessa: 6 mezzi contati, dismessa e 0 ore escluse', () => {
    // Riproduce il buco post-#560: costiMacchineFromOreMap mette ore/dismessa,
    // ma pushVoce le perdeva → listMacchineSenzaTariffaIds usciva vuota sul report reale.
    const seiMezzi = [
      { mid: 'erpice', ore: 5.5 },
      { mid: 'rimorchio', ore: 9 },
      { mid: 'seminatrice', ore: 5.5 },
      { mid: 'lamborghini', ore: 5.5 },
      { mid: 'landini', ore: 12 },
      { mid: 'newholland', ore: 5.5 }
    ];
    const detailSenzaTariffa = seiMezzi.map(({ mid, ore }) => ({
      origine: 'lavoro',
      categoria: 'macchine',
      descrizione: `${mid} (${ore} h)`,
      importo: null,
      prezzoMancante: true,
      macchinaId: mid,
      ore,
      dismessa: false
    }));
    detailSenzaTariffa.push(
      {
        origine: 'lavoro',
        categoria: 'macchine',
        descrizione: 'dismessa (3 h)',
        importo: null,
        // prezzoMancante true + dismessa: verifica che pushVoce copi il flag
        prezzoMancante: true,
        macchinaId: 'dismessa',
        ore: 3,
        dismessa: true
      },
      {
        origine: 'lavoro',
        categoria: 'macchine',
        descrizione: 'zeroOre (0 h)',
        importo: null,
        prezzoMancante: true,
        macchinaId: 'zeroOre',
        ore: 0,
        dismessa: false
      }
    );

    const voci = buildEconomiciVoci({
      terreni: [{ id: 't1', nome: 'Campo', coltura: 'Grano' }],
      colturaContext: {},
      lavoriCosti: [
        {
          id: 'lav1',
          terrenoId: 't1',
          dataIso: '2026-03-01',
          tipoLavoro: 'Lavorazione',
          missingMacchine: true,
          costoMacchine: null,
          voci: detailSenzaTariffa
        }
      ],
      attivitaCosti: [],
      prodottiCosti: []
    });

    const ids = listMacchineSenzaTariffaIds(voci);
    expect(ids).toHaveLength(6);
    expect(ids.sort()).toEqual(seiMezzi.map((m) => m.mid).sort());
    expect(countEconomiciIncompleteByCategory(voci).macchine).toBe(6);
    expect(ids).not.toContain('dismessa');
    expect(ids).not.toContain('zeroOre');
  });
});

/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  buildAnnate,
  buildSintesiAnnata,
  chartRicaviBarValue,
  confrontoAnnate,
  confrontoMetrica,
  resolveSintesiAreeAttive,
  prepareSintesiExportData,
  margineDaRicaviECosti,
  costiAreaFromSum
} from '../modules/report/services/report-sintesi-aggregate.js';

describe('buildAnnate', () => {
  it('agraria anno 2026 → 11/11/2025–10/11/2026', () => {
    const list = buildAnnate(2026, { modo: 'agraria', n: 1, now: new Date(2026, 5, 1) });
    expect(list).toHaveLength(1);
    expect(list[0].startIso).toBe('2025-11-11');
    expect(list[0].endIso).toBe('2026-11-10');
    expect(list[0].id).toBe('2025/2026');
    expect(list[0].label).toMatch(/2025\/2026/);
  });

  it('confine 10/11 ancora annata precedente; 11/11 nuova', () => {
    const on10 = buildAnnate(2026, { modo: 'agraria', n: 1, now: new Date(2026, 10, 10, 12, 0, 0) });
    expect(on10[0].inCorso).toBe(true);
    const on11 = buildAnnate(2027, { modo: 'agraria', n: 1, now: new Date(2026, 10, 11, 0, 0, 0) });
    expect(on11[0].startIso).toBe('2026-11-11');
    expect(on11[0].inCorso).toBe(true);
    const closed = buildAnnate(2026, { modo: 'agraria', n: 1, now: new Date(2026, 10, 11, 12, 0, 0) });
    expect(closed[0].inCorso).toBe(false);
  });

  it('solare e elenco n annate consecutive senza buchi', () => {
    const list = buildAnnate(2024, { modo: 'solare', n: 4, now: new Date(2024, 6, 1) });
    expect(list.map((a) => a.id)).toEqual(['2024', '2023', '2022', '2021']);
    expect(list[0].startIso).toBe('2024-01-01');
    expect(list[0].endIso).toBe('2024-12-31');
    for (let i = 0; i < list.length - 1; i += 1) {
      expect(list[i].startIso > list[i + 1].endIso).toBe(true);
    }
  });
});

describe('confrontoAnnate / confrontoMetrica', () => {
  it('delta e % corretti', () => {
    const c = confrontoMetrica(120, 100);
    expect(c.delta).toBe(20);
    expect(c.deltaPct).toBe(20);
  });

  it('precedente null → delta null; precedente 0 → deltaPct null', () => {
    expect(confrontoMetrica(50, null).delta).toBeNull();
    expect(confrontoMetrica(null, 50).delta).toBeNull();
    const z = confrontoMetrica(40, 0);
    expect(z.delta).toBe(40);
    expect(z.deltaPct).toBeNull();
  });

  it('prima annata senza precedente', () => {
    const c = confrontoAnnate([{ ricaviCerti: 10, quotaStimata: 2, costi: 5, margine: 5 }]);
    expect(c.messaggioPrecedente).toMatch(/Nessuna annata precedente/);
    expect(c.ricaviCerti.delta).toBeNull();
  });

  it('margine confrontato solo se entrambi esistono', () => {
    const c = confrontoAnnate([
      { ricaviCerti: 100, costi: 40, margine: null },
      { ricaviCerti: 80, costi: 30, margine: 50 }
    ]);
    expect(c.margine.delta).toBeNull();
    const ok = confrontoAnnate([
      { ricaviCerti: 100, costi: 40, margine: 60 },
      { ricaviCerti: 80, costi: 30, margine: 50 }
    ]);
    expect(ok.margine.delta).toBe(10);
  });
});

describe('buildSintesiAnnata — ricavi / quota / margine', () => {
  const classificazione = [
    { terrenoId: 't1', famiglia: 'seminativo', stato: 'attribuito' },
    { terrenoId: 't-fru', famiglia: 'frutteto', stato: 'attribuito' }
  ];

  it('acconti/saldi non cambiano ricavi certi né margine; quota solo nel suo campo', () => {
    const entrateBase = [
      {
        id: 'e1',
        tipo: 'vendita_prodotto',
        importo: 1000,
        data: '2025-12-01',
        fruttetoId: 'f1'
      }
    ];
    const entrateConAcconti = [
      ...entrateBase,
      { id: 'a1', tipo: 'acconto', importo: 200, data: '2025-12-10', conferimentoId: 'c1' },
      { id: 's1', tipo: 'saldo', importo: 300, data: '2026-01-10', conferimentoId: 'c1' }
    ];
    const consegne = [
      {
        conferimentoId: 'c1',
        quantitaNetta: 10,
        unita: 'q',
        data: '2025-12-05',
        fruttetoId: 'f1'
      }
    ];
    const rows = [
      {
        terrenoId: 'tf',
        statoAnagrafica: 'attribuito',
        famigliaColtura: 'frutteto',
        costoManodopera: 100,
        costoMacchine: 50,
        costoProdotti: 20,
        costoCarburante: 10,
        totale: 180
      }
    ];
    const base = buildSintesiAnnata({
      entrate: entrateBase,
      consegne,
      economiciRows: rows,
      classificazioneTerreni: classificazione,
      areeAttive: { frutteto: true },
      hasParco: true,
      startIso: '2025-11-11',
      endIso: '2026-11-10'
    });
    const withQuota = buildSintesiAnnata({
      entrate: entrateConAcconti,
      consegne,
      economiciRows: rows,
      classificazioneTerreni: classificazione,
      areeAttive: { frutteto: true },
      hasParco: true,
      startIso: '2025-11-11',
      endIso: '2026-11-10'
    });
    expect(base.aree.frutteto.ricaviCerti).toBe(1000);
    expect(withQuota.aree.frutteto.ricaviCerti).toBe(1000);
    expect(base.totali.margine).toBe(withQuota.totali.margine);
    expect(withQuota.aree.frutteto.quotaStimata).toBeGreaterThan(0);
    expect(withQuota.exportSnapshot.ricaviCerti).toBe(1000);
    expect(withQuota.exportSnapshot.quotaStimataStima).toBeGreaterThan(0);
    expect(withQuota.exportSnapshot).not.toHaveProperty('totaleConStima');
    expect(withQuota.exportSnapshot).not.toHaveProperty('ricaviPiuQuota');
    expect(withQuota.exportSnapshot).not.toHaveProperty('totaleConQuota');
    // margine = ricavi − costi, senza quota
    expect(withQuota.totali.margine).toBe(820);
    expect(withQuota.totali.ricaviCerti + (withQuota.totali.quotaStimata || 0)).not.toBe(
      withQuota.totali.margine + (withQuota.totali.costi || 0)
    );
  });

  it('margine — senza ricavi o con costi parziali; totale solo su aree con ricavi', () => {
    expect(margineDaRicaviECosti(null, { totale: 10, partial: false })).toBeNull();
    expect(margineDaRicaviECosti(100, { totale: 40, partial: true })).toBeNull();
    expect(margineDaRicaviECosti(100, { totale: 40, partial: false })).toBe(60);

    const built = buildSintesiAnnata({
      entrate: [
        { id: 'e1', tipo: 'vendita_prodotto', importo: 500, data: '2025-12-01', fruttetoId: 'f1' }
      ],
      consegne: [],
      economiciRows: [
        {
          terrenoId: 'tf',
          statoAnagrafica: 'attribuito',
          famigliaColtura: 'frutteto',
          costoManodopera: 100,
          costoMacchine: null,
          partialMacchine: true,
          costoProdotti: 0,
          costoCarburante: 0
        },
        {
          terrenoId: 'tv',
          statoAnagrafica: 'attribuito',
          famigliaColtura: 'vigneto',
          costoManodopera: 200,
          costoMacchine: 0,
          costoProdotti: 0,
          costoCarburante: 0
        }
      ],
      areeAttive: { frutteto: true, vigneto: true },
      hasParco: true,
      startIso: '2025-11-11',
      endIso: '2026-11-10'
    });
    expect(built.aree.frutteto.margine).toBeNull();
    expect(built.aree.vigneto.ricaviCerti).toBeNull();
    expect(built.totali.margine).toBeNull();
  });

  it('vendita vignetoId → Vigneto non Frutteto; seminativo → Terreni; terreno fuori famiglia → note', () => {
    const built = buildSintesiAnnata({
      entrate: [
        { id: 'v1', tipo: 'vendita_prodotto', importo: 300, data: '2025-12-01', vignetoId: 'vg1' },
        { id: 't1', tipo: 'vendita_prodotto', importo: 150, data: '2025-12-02', terrenoId: 't1' },
        { id: 't2', tipo: 'vendita_prodotto', importo: 80, data: '2025-12-03', terrenoId: 't-fru' },
        { id: 'x1', tipo: 'vendita_prodotto', importo: 40, data: '2025-12-04' }
      ],
      consegne: [],
      economiciRows: [],
      classificazioneTerreni: classificazione,
      areeAttive: { frutteto: true, vigneto: true, terreni: true },
      hasParco: false,
      startIso: '2025-11-11',
      endIso: '2026-11-10',
      includeCosti: false
    });
    expect(built.aree.vigneto.ricaviCerti).toBe(300);
    expect(built.aree.frutteto.ricaviCerti).toBeNull();
    expect(built.aree.terreni.ricaviCerti).toBe(150);
    expect(built.meta.nNonAttribuite).toBe(1);
    expect(built.meta.importoNonAttribuite).toBe(40);
    expect(built.meta.venditeTerrenoNonSeminativoOrticole.n).toBe(1);
    expect(built.meta.venditeTerrenoNonSeminativoOrticole.importo).toBe(80);
    expect(built.notes.some((n) => /non Seminativo\/Orticole/i.test(n))).toBe(true);
  });

  it('nNonAttribuite contato una sola volta; Altri costi + aree = totale Economici', () => {
    const rows = [
      {
        terrenoId: 'tf',
        statoAnagrafica: 'attribuito',
        famigliaColtura: 'frutteto',
        costoManodopera: 100,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      },
      {
        terrenoId: 'tx',
        statoAnagrafica: 'senza_anagrafica',
        famigliaColtura: 'frutteto',
        costoManodopera: 50,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      },
      {
        terrenoId: '__non_attribuito__',
        nonAttribuito: true,
        costoManodopera: 25,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      }
    ];
    const built = buildSintesiAnnata({
      entrate: [
        { id: 'x1', tipo: 'vendita_prodotto', importo: 10, data: '2025-12-01' },
        { id: 'x2', tipo: 'vendita_prodotto', importo: 20, data: '2025-12-02' }
      ],
      consegne: [],
      economiciRows: rows,
      areeAttive: { frutteto: true },
      hasParco: true,
      startIso: '2025-11-11',
      endIso: '2026-11-10'
    });
    expect(built.meta.nNonAttribuite).toBe(2);
    expect(built.aree.frutteto.costi.totale).toBe(100);
    expect(built.aree.altri.costi.totale).toBe(75);
    expect(built.totali.costi).toBe(175);
    expect(built.meta.riconciliazioneCostiOk).toBe(true);
  });

  it('senza parco categoria macchine assente anche da export', () => {
    const costs = costiAreaFromSum({
      costoManodopera: 10,
      costoMacchine: 5,
      costoProdotti: 1,
      costoCarburante: 1,
      totale: 17,
      partialTotale: false
    }, false);
    expect(costs).not.toHaveProperty('macchine');

    const built = buildSintesiAnnata({
      entrate: [],
      consegne: [],
      economiciRows: [{
        terrenoId: 'tf',
        statoAnagrafica: 'attribuito',
        famigliaColtura: 'frutteto',
        costoManodopera: 10,
        costoMacchine: 5,
        costoProdotti: 0,
        costoCarburante: 0
      }],
      areeAttive: { frutteto: true },
      hasParco: false,
      startIso: '2025-11-11',
      endIso: '2026-11-10'
    });
    expect(built.aree.frutteto.costi).not.toHaveProperty('macchine');
    expect(built.exportSnapshot.aree.frutteto.costiDettaglio).not.toHaveProperty('macchine');

    const exp = prepareSintesiExportData({
      hasParco: false,
      kpi: { ricaviCerti: 0, quotaStimata: null, costi: 10, margine: null },
      confronto: {},
      byArea: [{
        label: 'Frutteto',
        ricaviCerti: null,
        quotaStimata: null,
        costi: built.aree.frutteto.costi,
        margine: null,
        deltaRicavi: null
      }],
      notes: [],
      annateConfronto: []
    });
    expect(exp.perArea[0]).not.toHaveProperty('macchine');
    expect(exp.kpi).toHaveProperty('quotaStimataStima');
    expect(exp.kpi).not.toHaveProperty('totaleConStima');
  });

  it('con parco macchine presente', () => {
    const costs = costiAreaFromSum({
      costoManodopera: 10,
      costoMacchine: 5,
      costoProdotti: 0,
      costoCarburante: 0,
      totale: 15,
      partialTotale: false
    }, true);
    expect(costs.macchine).toBe(5);
  });

  it('conferimenti senza consegne contati una sola volta con tre aree attive', () => {
    const entrate = [
      {
        id: 'acc1',
        tipo: 'acconto',
        importo: 250,
        data: '2025-12-10',
        conferimentoId: 'conf-senza-consegne'
      },
      {
        id: 'v1',
        tipo: 'vendita_prodotto',
        importo: 400,
        data: '2025-12-01',
        fruttetoId: 'f1'
      }
    ];
    const built = buildSintesiAnnata({
      entrate,
      consegne: [],
      economiciRows: [{
        terrenoId: 'tf',
        statoAnagrafica: 'attribuito',
        famigliaColtura: 'frutteto',
        costoManodopera: 100,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      }],
      classificazioneTerreni: classificazione,
      areeAttive: { frutteto: true, vigneto: true, terreni: true },
      hasParco: true,
      startIso: '2025-11-11',
      endIso: '2026-11-10'
    });
    const note = built.notes.find((n) => /senza consegne utili/i.test(n));
    expect(note).toBeTruthy();
    expect(note).toMatch(/senza consegne utili: 1 /);
    expect(note).toMatch(/€ 250/);
    // non triplicato (3 aree × 1)
    expect(note).not.toMatch(/: 3 /);
    expect(note).not.toMatch(/€ 750/);
    expect(built.aree.frutteto.ricaviCerti).toBe(400);
    expect(built.aree.frutteto.quotaStimata).toBeNull();
    expect(built.totali.margine).toBe(300);
  });
});

describe('resolveSintesiAreeAttive', () => {
  it('terreni con seminativo o orticole; parco con alias', () => {
    expect(resolveSintesiAreeAttive(['seminativo']).terreni).toBe(true);
    expect(resolveSintesiAreeAttive(['orticole']).terreni).toBe(true);
    expect(resolveSintesiAreeAttive(['frutteto']).terreni).toBe(false);
    expect(resolveSintesiAreeAttive(['parco-macchine']).hasParco).toBe(true);
    expect(resolveSintesiAreeAttive(['parcomacchine']).hasParco).toBe(true);
  });
});

describe('chartRicavi (ritocco b)', () => {
  it('area senza vendite → null (nessuna barra), non 0', () => {
    expect(chartRicaviBarValue(null)).toBeNull();
    const built = buildSintesiAnnata({
      entrate: [{
        id: 'v1',
        tipo: 'vendita_prodotto',
        importo: 400,
        data: '2025-12-01',
        fruttetoId: 'f1'
      }],
      consegne: [],
      economiciRows: [],
      areeAttive: { frutteto: true, vigneto: true, terreni: false },
      hasParco: false,
      startIso: '2025-11-11',
      endIso: '2026-11-10',
      includeCosti: false
    });
    /** Stesso contratto di assembleSintesiReport → chartRicavi.perArea */
    const perArea = {
      frutteto: chartRicaviBarValue(built.aree.frutteto.ricaviCerti),
      vigneto: chartRicaviBarValue(built.aree.vigneto.ricaviCerti)
    };
    expect(perArea.frutteto).toBe(400);
    expect(perArea.vigneto).toBeNull();
    expect(perArea.vigneto).not.toBe(0);
  });
});

describe('nota costi Frutteto (ritocco c)', () => {
  it('nota divergenza Report Frutteto solo se area Frutteto attiva', () => {
    const con = buildSintesiAnnata({
      entrate: [],
      consegne: [],
      economiciRows: [],
      areeAttive: { frutteto: true, vigneto: false, terreni: false },
      hasParco: false,
      startIso: '2025-11-11',
      endIso: '2026-11-10',
      includeCosti: false
    });
    expect(con.notes.some((n) =>
      /costi del Frutteto/i.test(n) && /Report Economici/i.test(n) && /Report Frutteto/i.test(n)
    )).toBe(true);

    const senza = buildSintesiAnnata({
      entrate: [],
      consegne: [],
      economiciRows: [],
      areeAttive: { frutteto: false, vigneto: true, terreni: false },
      hasParco: false,
      startIso: '2025-11-11',
      endIso: '2026-11-10',
      includeCosti: false
    });
    expect(senza.notes.some((n) => /costi del Frutteto/i.test(n))).toBe(false);
  });
});

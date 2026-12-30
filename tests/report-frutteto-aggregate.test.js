/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  chartColorsForItems,
  readReportChartColors,
  isAltriLabel
} from '../modules/report/js/report-chart-colors.js';
import {
  assembleFruttetoReport,
  prezzoMedioEuroKg,
  resaQHa,
  scartoPct,
  kgToQ,
  combineSpeseFrutteto,
  aggregateProduzioneForChart,
  prepareFruttetoExportData,
  enrichRaccolta,
  aggregateCostiEventiPerPeriodo,
  isFullSolarYearBounds,
  sumCostiMensili
} from '../modules/report/services/report-frutteto-aggregate.js';

describe('Report Frutteto — aggregazione', () => {
  const frutteti = [
    { id: 'f1', nome: 'Melo Nord', specie: 'Melo', varieta: 'Golden', superficieEttari: 2 },
    { id: 'f2', nome: 'Pesco Sud', specie: 'Pesco', varieta: 'Redhaven', superficieEttari: 1 },
    { id: 'f3', nome: 'Pero Est', specie: 'Pero', varieta: 'Abate', superficieEttari: 3 }
  ];

  const periodo = { startIso: '2026-01-01', endIso: '2026-12-31' };

  it('resa e scarto corretti (q/ha e % sul raccolto)', () => {
    expect(kgToQ(250)).toBe(2.5);
    expect(resaQHa(2000, 2)).toBe(10);
    expect(scartoPct(50, 1000)).toBe(5);

    const r = enrichRaccolta({
      id: 'r1',
      fruttetoId: 'f1',
      data: '2026-09-01',
      specie: 'Melo',
      varieta: 'Golden',
      quantitaKg: 2000,
      quantitaEttari: 2,
      scartoTotaleKg: 100
    }, { fruttetoNome: 'Melo Nord', ricavo: 3000 });
    expect(r.quantitaQ).toBe(20);
    expect(r.scartoPct).toBe(5);
    expect(r.resaQHa).toBe(10);
    expect(r.ricavo).toBe(3000);
    expect(r.prezzoMedioEuroKg).toBe(1.5);
  });

  it('prezzoVendita sulla raccolta non produce ricavo; nessuna vendita → null', () => {
    expect(prezzoMedioEuroKg(null, 100)).toBeNull();

    const report = assembleFruttetoReport({
      frutteti,
      raccolte: [{
        id: 'r2',
        fruttetoId: 'f1',
        data: '2026-09-10',
        specie: 'Melo',
        varieta: 'Golden',
        quantitaKg: 500,
        quantitaEttari: 1,
        scartoTotaleKg: 0,
        prezzoVendita: 9.99,
        ricavo: 9999
      }],
      speseByFruttetoId: {
        f1: { costoTotale: 200, speseManodopera: 100, speseMacchine: 50, speseProdotti: 50 }
      },
      entrate: [],
      ...periodo
    });
    expect(report.raccolte[0].ricavo).toBeNull();
    expect(report.kpi.ricavi).toBeNull();
    expect(report.byFrutteto[0].ricavi).toBeNull();
    expect(report.byFrutteto[0].senzaEntrate).toBe(true);
    expect(report.byFrutteto[0].margine).toBeNull();
  });

  it('ricavi = somma vendite del frutteto; margine = ricavi − costi', () => {
    const report = assembleFruttetoReport({
      frutteti,
      raccolte: [{
        id: 'r1',
        fruttetoId: 'f1',
        data: '2026-09-01',
        specie: 'Melo',
        varieta: 'Golden',
        quantitaKg: 1000,
        quantitaEttari: 1
      }],
      speseByFruttetoId: {
        f1: { costoTotale: 400, speseManodopera: 400 }
      },
      entrate: [
        {
          id: 'e1',
          tipo: 'vendita_prodotto',
          importo: 700,
          data: '2026-09-15',
          fruttetoId: 'f1',
          raccoltaId: 'frutteto:f1:r1'
        },
        {
          id: 'e2',
          tipo: 'vendita_prodotto',
          importo: 300,
          data: '2026-10-01',
          fruttetoId: 'f1'
        },
        {
          id: 'e3',
          tipo: 'acconto',
          importo: 500,
          data: '2026-09-20',
          conferimentoId: 'C1'
        }
      ],
      ...periodo
    });
    expect(report.byFrutteto[0].ricavi).toBe(1000);
    expect(report.byFrutteto[0].margine).toBe(600);
    expect(report.kpi.ricavi).toBe(1000);
    expect(report.raccolte[0].ricavo).toBe(700);
    expect(report.raccolte[0].prezzoMedioEuroKg).toBe(0.7);
  });

  it('costi parziali → margine null; margine invariato con quota stimata', () => {
    const baseInput = {
      frutteti,
      raccolte: [{
        id: 'r3',
        fruttetoId: 'f1',
        data: '2026-08-01',
        specie: 'Melo',
        varieta: 'Golden',
        quantitaKg: 1000,
        quantitaEttari: 1
      }],
      speseByFruttetoId: {
        f1: {
          costoTotale: 150,
          speseManodopera: 100,
          speseMacchine: null,
          missingMacchine: true,
          speseProdotti: 50,
          partial: true
        }
      },
      entrate: [
        { id: 'e1', tipo: 'vendita_prodotto', importo: 2000, data: '2026-08-10', fruttetoId: 'f1' }
      ],
      ...periodo
    };
    const report = assembleFruttetoReport(baseInput);
    expect(report.byFrutteto[0].costi).toBe(150);
    expect(report.byFrutteto[0].partialCosti).toBe(true);
    expect(report.byFrutteto[0].margine).toBeNull();
    expect(report.kpi.partialCosti).toBe(true);

    const withQuota = assembleFruttetoReport({
      ...baseInput,
      speseByFruttetoId: {
        f1: { costoTotale: 150, speseManodopera: 150 }
      },
      consegne: [
        { conferimentoId: 'C1', data: '2026-08-05', quantitaNetta: 10, unita: 'q', fruttetoId: 'f1' }
      ],
      entrate: [
        ...baseInput.entrate,
        { tipo: 'saldo', importo: 999, conferimentoId: 'C1', data: '2026-09-01' }
      ]
    });
    expect(withQuota.byFrutteto[0].ricavi).toBe(2000);
    expect(withQuota.byFrutteto[0].quotaStimata).toBe(999);
    expect(withQuota.byFrutteto[0].margine).toBe(1850);
    expect(withQuota.kpi.ricavi).toBe(2000);
    expect(withQuota.kpi.quotaStimata).toBe(999);
  });

  it('manodopera parziale: costi noti + oreSenzaTariffa per riga e in note', () => {
    const report = assembleFruttetoReport({
      frutteti,
      raccolte: [{
        id: 'r1',
        fruttetoId: 'f1',
        data: '2026-08-01',
        specie: 'Melo',
        varieta: 'Golden',
        quantitaKg: 1000,
        quantitaEttari: 1
      }],
      speseByFruttetoId: {
        f1: {
          costoTotale: 80,
          speseManodopera: 80,
          missingManodopera: true,
          oreSenzaTariffa: 4,
          speseMacchine: 0,
          speseProdotti: 0,
          partial: true
        }
      },
      ...periodo
    });
    expect(report.byFrutteto[0].partialCosti).toBe(true);
    expect(report.byFrutteto[0].oreSenzaTariffa).toBe(4);
    expect(report.byFrutteto[0].margine).toBeNull();
    expect(report.notes.some((n) => /4 h senza tariffa escluse/.test(n))).toBe(true);
    const exp = prepareFruttetoExportData(report);
    expect(exp.perFrutteto[0].oreSenzaTariffa).toBe(4);
  });

  it('quota stimata non è mai sommata ai ricavi (KPI/export)', () => {
    const senza = assembleFruttetoReport({
      frutteti,
      raccolte: [],
      speseByFruttetoId: {},
      entrate: [
        { id: 'e1', tipo: 'vendita_prodotto', importo: 100, data: '2026-06-01', fruttetoId: 'f1' }
      ],
      ...periodo
    });
    const con = assembleFruttetoReport({
      frutteti,
      raccolte: [],
      speseByFruttetoId: {},
      entrate: [
        { id: 'e1', tipo: 'vendita_prodotto', importo: 100, data: '2026-06-01', fruttetoId: 'f1' },
        { tipo: 'acconto', importo: 500, conferimentoId: 'C1', data: '2026-07-01' }
      ],
      consegne: [
        { conferimentoId: 'C1', data: '2026-06-15', quantitaNetta: 5, unita: 'q', fruttetoId: 'f1' }
      ],
      ...periodo
    });
    expect(senza.kpi.ricavi).toBe(100);
    expect(con.kpi.ricavi).toBe(100);
    expect(con.kpi.quotaStimata).toBe(500);
    expect(con.byFrutteto[0].ricavi).toBe(100);
    const exp = prepareFruttetoExportData(con);
    expect(exp.kpi.ricavi).toBe(100);
    expect(exp.kpi.quotaStimata).toBe(500);
    expect(exp.perFrutteto[0].ricavi).toBe(100);
    expect(exp.perFrutteto[0].quotaStimata).toBe(500);
  });

  it('frutteto con sole vendite o sola quota stimata compare come riga', () => {
    const onlyVendite = assembleFruttetoReport({
      frutteti,
      raccolte: [],
      speseByFruttetoId: {},
      entrate: [
        { id: 'e1', tipo: 'vendita_prodotto', importo: 80, data: '2026-05-01', fruttetoId: 'f2' }
      ],
      ...periodo
    });
    expect(onlyVendite.byFrutteto.some((r) => r.fruttetoId === 'f2')).toBe(true);
    expect(onlyVendite.byFrutteto.find((r) => r.fruttetoId === 'f2').ricavi).toBe(80);

    const onlyQuota = assembleFruttetoReport({
      frutteti,
      raccolte: [],
      speseByFruttetoId: {},
      entrate: [
        { tipo: 'saldo', importo: 120, conferimentoId: 'C9', data: '2026-05-01' }
      ],
      consegne: [
        { conferimentoId: 'C9', data: '2026-04-01', quantitaNetta: 3, unita: 'q', fruttetoId: 'f3' }
      ],
      ...periodo
    });
    expect(onlyQuota.byFrutteto.some((r) => r.fruttetoId === 'f3')).toBe(true);
    expect(onlyQuota.byFrutteto.find((r) => r.fruttetoId === 'f3').quotaStimata).toBe(120);
  });

  it('filtro frutteto e filtro specie/varietà', () => {
    const input = {
      frutteti,
      raccolte: [
        {
          id: '1', fruttetoId: 'f1', data: '2026-09-01', specie: 'Melo', varieta: 'Golden',
          quantitaKg: 1000, quantitaEttari: 1
        },
        {
          id: '2', fruttetoId: 'f1', data: '2026-09-02', specie: 'Pero', varieta: 'Abate',
          quantitaKg: 500, quantitaEttari: 0.5
        },
        {
          id: '3', fruttetoId: 'f2', data: '2026-09-03', specie: 'Pesco', varieta: 'Redhaven',
          quantitaKg: 800, quantitaEttari: 1
        }
      ],
      speseByFruttetoId: {},
      entrate: [
        {
          id: 'e1', tipo: 'vendita_prodotto', importo: 100, data: '2026-09-10',
          fruttetoId: 'f1', raccoltaId: 'frutteto:f1:1'
        },
        {
          id: 'e2', tipo: 'vendita_prodotto', importo: 50, data: '2026-09-11',
          fruttetoId: 'f1', raccoltaId: 'frutteto:f1:2'
        },
        {
          id: 'e3', tipo: 'vendita_prodotto', importo: 200, data: '2026-09-12',
          fruttetoId: 'f2', raccoltaId: 'frutteto:f2:3'
        },
        { tipo: 'saldo', importo: 300, conferimentoId: 'C1', data: '2026-10-01' }
      ],
      consegne: [
        { conferimentoId: 'C1', data: '2026-09-01', quantitaNetta: 10, unita: 'q', fruttetoId: 'f1' }
      ],
      ...periodo
    };

    const byFru = assembleFruttetoReport(input, { fruttetoId: 'f1' });
    expect(byFru.raccolte).toHaveLength(2);
    expect(byFru.kpi.ricavi).toBe(150);
    expect(byFru.byFrutteto.every((r) => r.fruttetoId === 'f1')).toBe(true);

    const bySpecie = assembleFruttetoReport(input, { specie: 'Melo' });
    expect(bySpecie.kpi.ricavi).toBe(100);
    expect(bySpecie.kpi.quotaStimata).toBeNull();
    expect(bySpecie.byFrutteto[0].quotaStimata).toBeNull();
    expect(bySpecie.notes.some((n) => /quota stimata non disponibile con filtro specie/i.test(n))).toBe(true);
  });

  it('KPI = somma righe = export per ricavi e quota stimata', () => {
    const report = assembleFruttetoReport({
      frutteti,
      raccolte: [
        {
          id: 'r1', fruttetoId: 'f1', data: '2026-09-01', specie: 'Melo', varieta: 'Golden',
          quantitaKg: 2000, quantitaEttari: 2, scartoTotaleKg: 40, calibro: 'A', costoTotale: 100
        },
        {
          id: 'r2', fruttetoId: 'f2', data: '2026-09-15', specie: 'Pesco', varieta: 'Redhaven',
          quantitaKg: 800, quantitaEttari: 1, scartoTotaleKg: 20, costoTotale: 50
        }
      ],
      speseByFruttetoId: {
        f1: { costoTotale: 500, speseManodopera: 300, speseMacchine: 100, speseProdotti: 100 },
        f2: { costoTotale: 200, speseManodopera: 120, speseMacchine: 40, speseProdotti: 40 }
      },
      entrate: [
        {
          id: 'e1', tipo: 'vendita_prodotto', importo: 3000, data: '2026-09-20',
          fruttetoId: 'f1', raccoltaId: 'frutteto:f1:r1'
        },
        {
          id: 'e2', tipo: 'vendita_prodotto', importo: 1600, data: '2026-09-25',
          fruttetoId: 'f2', raccoltaId: 'frutteto:f2:r2'
        },
        { tipo: 'acconto', importo: 400, conferimentoId: 'C1', data: '2026-10-01' }
      ],
      consegne: [
        { conferimentoId: 'C1', data: '2026-09-05', quantitaNetta: 8, unita: 'q', fruttetoId: 'f1' },
        { conferimentoId: 'C1', data: '2026-09-06', quantitaNetta: 2, unita: 'q', fruttetoId: 'f2' }
      ],
      ...periodo
    });

    const sumRicavi = report.byFrutteto.reduce((a, r) => a + (r.ricavi || 0), 0);
    const sumQuota = report.byFrutteto.reduce((a, r) => a + (r.quotaStimata || 0), 0);
    expect(report.kpi.ricavi).toBe(sumRicavi);
    expect(report.kpi.quotaStimata).toBe(sumQuota);

    const exp = prepareFruttetoExportData(report);
    expect(exp.kpi.ricavi).toBe(report.kpi.ricavi);
    expect(exp.kpi.quotaStimata).toBe(report.kpi.quotaStimata);
    expect(exp.kpi.annotazione).toMatch(/registro Vendite ed entrate/i);
    expect(exp.perFrutteto.map((r) => r.ricavi).sort()).toEqual(
      report.byFrutteto.map((r) => r.ricavi).sort()
    );
  });

  it('costo orario mancante → — / * (partial o null)', () => {
    const onlyMissing = combineSpeseFrutteto({
      speseManodopera: null,
      missingManodopera: true,
      speseMacchine: null,
      missingMacchine: true,
      speseProdotti: null,
      missingProdotti: true
    });
    expect(onlyMissing.value).toBeNull();

    const partial = combineSpeseFrutteto({
      costoTotale: 150,
      speseManodopera: 100,
      speseMacchine: null,
      missingMacchine: true,
      speseProdotti: 50,
      partial: true
    });
    expect(partial.partial).toBe(true);
    expect(partial.value).toBe(150);
  });

  it('totali costi uguali all’aggregazione del modulo Frutteto', () => {
    const speseModulo = {
      f1: {
        costoTotale: 1234.56,
        speseManodopera: 800,
        speseMacchine: 200,
        speseProdotti: 234.56,
        spesePotatura: 100,
        speseTrattamenti: 50,
        speseRaccolta: 650
      },
      f2: {
        costoTotale: 400,
        speseManodopera: 250,
        speseMacchine: 100,
        speseProdotti: 50
      }
    };
    const report = assembleFruttetoReport({
      frutteti,
      raccolte: [
        {
          id: 'a', fruttetoId: 'f1', data: '2026-09-01', specie: 'Melo', varieta: 'Golden',
          quantitaKg: 1000, quantitaEttari: 1
        },
        {
          id: 'b', fruttetoId: 'f2', data: '2026-09-05', specie: 'Pesco', varieta: 'Redhaven',
          quantitaKg: 400, quantitaEttari: 0.5
        }
      ],
      speseByFruttetoId: speseModulo,
      ...periodo
    });
    expect(report.byFrutteto.find((r) => r.fruttetoId === 'f1').costi).toBe(1234.56);
    expect(report.byFrutteto.find((r) => r.fruttetoId === 'f2').costi).toBe(400);
    expect(report.kpi.costi).toBe(1634.56);
  });

  it('«Altri» in grigio e colori unici per i primi frutteti', () => {
    const byFrutteto = Array.from({ length: 9 }, (_, i) => ({
      fruttetoId: `f${i}`,
      fruttetoNome: `Frutteto ${i}`,
      produzioneQ: 100 - i * 5,
      produzioneKg: (100 - i * 5) * 100
    }));
    const chart = aggregateProduzioneForChart(byFrutteto, [], { topN: 7 });
    expect(chart.length).toBe(8);
    expect(chart[chart.length - 1].nome).toBe('Altri');
    expect(isAltriLabel(chart[chart.length - 1].nome)).toBe(true);

    const colors = readReportChartColors(null);
    const cols = chartColorsForItems(chart, colors);
    expect(cols[cols.length - 1]).toBe(colors.altri);
    const named = cols.slice(0, -1);
    expect(new Set(named).size).toBe(named.length);
    expect(named.every((c) => c !== colors.altri)).toBe(true);
  });

  it('filtro su un frutteto: grafico per specie', () => {
    const report = assembleFruttetoReport({
      frutteti,
      raccolte: [
        {
          id: '1', fruttetoId: 'f1', data: '2026-09-01', specie: 'Melo', varieta: 'Golden',
          quantitaKg: 1000, quantitaEttari: 1
        },
        {
          id: '2', fruttetoId: 'f1', data: '2026-09-02', specie: 'Pero', varieta: 'Abate',
          quantitaKg: 500, quantitaEttari: 0.5
        },
        {
          id: '3', fruttetoId: 'f2', data: '2026-09-03', specie: 'Pesco', varieta: 'Redhaven',
          quantitaKg: 800, quantitaEttari: 1
        }
      ],
      speseByFruttetoId: {},
      ...periodo
    }, { fruttetoId: 'f1' });
    expect(report.raccolte).toHaveLength(2);
    expect(report.chartProduzione.map((c) => c.nome).sort()).toEqual(['Melo', 'Pero']);
    expect(report.chartProduzione.find((c) => c.nome === 'Melo').valore).toBe(10);
  });

  it('periodo a cavallo di due anni: solo costi dentro il periodo', () => {
    const eventi = [
      { id: 'a', fruttetoId: 'f1', dataIso: '2025-10-01', costo: 100 },
      { id: 'b', fruttetoId: 'f1', dataIso: '2025-12-01', costo: 50 },
      { id: 'c', fruttetoId: 'f1', dataIso: '2026-06-15', costo: 200 },
      { id: 'd', fruttetoId: 'f1', dataIso: '2026-11-20', costo: 80 },
      { id: 'e', fruttetoId: 'f1', dataIso: '2025-11-11', costo: 25 },
      { id: 'b', fruttetoId: 'f1', dataIso: '2025-12-01', costo: 50 }
    ];

    const r = aggregateCostiEventiPerPeriodo(eventi, '2025-11-11', '2026-11-10');
    expect(r.totale).toBe(275);
    expect(r.byFruttetoId.get('f1')).toBe(275);
    expect(r.costiMensili.map((m) => m.ym).sort()).toEqual(['2025-11', '2025-12', '2026-06']);
  });

  it('anno solare intero = aggregazione del modulo (tutti gli eventi datati dell’anno)', () => {
    expect(isFullSolarYearBounds(new Date(2026, 0, 1), new Date(2026, 11, 31))).toBe(true);
    expect(isFullSolarYearBounds(new Date(2025, 10, 11), new Date(2026, 10, 10))).toBe(false);

    const eventiAnno = [
      { id: '1', fruttetoId: 'f1', dataIso: '2026-01-15', costo: 100 },
      { id: '2', fruttetoId: 'f1', dataIso: '2026-07-01', costo: 250 },
      { id: '3', fruttetoId: 'f1', dataIso: '2026-12-20', costo: 50 },
      { id: 'out', fruttetoId: 'f1', dataIso: '2025-12-31', costo: 999 }
    ];
    const periodoAgg = aggregateCostiEventiPerPeriodo(eventiAnno, '2026-01-01', '2026-12-31');
    const sommaModulo = 100 + 250 + 50;
    expect(periodoAgg.totale).toBe(sommaModulo);
    expect(sumCostiMensili(periodoAgg.costiMensili)).toBe(sommaModulo);

    const report = assembleFruttetoReport({
      frutteti,
      raccolte: [{
        id: 'r', fruttetoId: 'f1', data: '2026-09-01', specie: 'Melo', varieta: 'Golden',
        quantitaKg: 100, quantitaEttari: 1
      }],
      speseByFruttetoId: {
        f1: {
          costoTotale: sommaModulo,
          speseManodopera: sommaModulo,
          costiMensili: periodoAgg.costiMensili
        }
      },
      ...periodo
    });
    expect(report.kpi.costi).toBe(sommaModulo);
  });

  it('grafico mensile = KPI costi (senza voci undated)', () => {
    const costiMensili = [
      { ym: '2026-03', costi: 120 },
      { ym: '2026-06', costi: 80 },
      { ym: '2026-09', costi: 200 }
    ];
    const totale = 400;
    const report = assembleFruttetoReport({
      frutteti,
      raccolte: [
        {
          id: 'r1', fruttetoId: 'f1', data: '2026-06-01', specie: 'Melo', varieta: 'Golden',
          quantitaKg: 500, quantitaEttari: 1
        },
        {
          id: 'r2', fruttetoId: 'f2', data: '2026-09-01', specie: 'Pesco', varieta: 'Redhaven',
          quantitaKg: 300, quantitaEttari: 1
        }
      ],
      speseByFruttetoId: {
        f1: {
          costoTotale: 200,
          speseManodopera: 200,
          costiMensili: [
            { ym: '2026-03', costi: 120 },
            { ym: '2026-06', costi: 80 }
          ]
        },
        f2: {
          costoTotale: 200,
          speseManodopera: 200,
          costiMensili: [{ ym: '2026-09', costi: 200 }]
        }
      },
      ...periodo
    });
    expect(report.kpi.costi).toBe(totale);
    expect(sumCostiMensili(report.chartMensile)).toBe(report.kpi.costi);
    expect(sumCostiMensili(costiMensili)).toBe(totale);
  });

  it('errore registro / consegne: ricavi o quota — con nota', () => {
    const noEntrate = assembleFruttetoReport({
      frutteti,
      raccolte: [{
        id: 'r1', fruttetoId: 'f1', data: '2026-09-01', specie: 'Melo', varieta: 'Golden',
        quantitaKg: 100, quantitaEttari: 1
      }],
      speseByFruttetoId: { f1: { costoTotale: 10 } },
      entrateDisponibili: false,
      ...periodo
    });
    expect(noEntrate.kpi.ricavi).toBeNull();
    expect(noEntrate.notes.some((n) => /Registro entrate non disponibile/i.test(n))).toBe(true);

    const noConsegne = assembleFruttetoReport({
      frutteti,
      raccolte: [],
      speseByFruttetoId: {},
      entrate: [
        { id: 'e1', tipo: 'vendita_prodotto', importo: 50, data: '2026-05-01', fruttetoId: 'f1' }
      ],
      consegneDisponibili: false,
      ...periodo
    });
    expect(noConsegne.kpi.ricavi).toBe(50);
    expect(noConsegne.kpi.quotaStimata).toBeNull();
    expect(noConsegne.notes.some((n) => /Consegne non disponibili/i.test(n))).toBe(true);
  });

  it('terreno a frutta senza impianto riceve i costi una sola volta', () => {
    const report = assembleFruttetoReport({
      frutteti: [{ id: 'f1', nome: 'Melo Nord', specie: 'Melo', varieta: 'Golden', terrenoId: 't-imp', superficieEttari: 2 }],
      raccolte: [],
      speseByFruttetoId: new Map([['f1', { costoTotale: 10, speseManodopera: 10, speseMacchine: 0, speseProdotti: 0 }]]),
      economiciRows: [
        {
          terrenoId: 'tf',
          terrenoNome: 'Frutteto Ovest Pesche',
          famigliaColtura: 'frutteto',
          costoProdotti: 2.88,
          costoManodopera: 0,
          costoMacchine: 0,
          costoCarburante: 0
        }
      ],
      terreni: [
        { id: 't-imp', nome: 'Melo Nord', famigliaColtura: 'frutteto' },
        { id: 'tf', nome: 'Frutteto Ovest Pesche', coltura: 'Pesche', famigliaColtura: 'frutteto' }
      ],
      startIso: '2026-01-01',
      endIso: '2026-12-31'
    });
    const solo = report.byFrutteto.find((r) => r.fruttetoNome === 'Frutteto Ovest Pesche');
    const imp = report.byFrutteto.find((r) => r.fruttetoId === 'f1');
    expect(solo.costi).toBe(2.88);
    expect(imp.costi).toBe(10);
    expect(report.kpi.costi).toBe(12.88);
  });

  it('frutteto con impianto resta invariato se non ci sono terreni senza anagrafica', () => {
    const report = assembleFruttetoReport({
      frutteti,
      raccolte: [],
      speseByFruttetoId: {
        f1: { costoTotale: 100, speseManodopera: 100, speseMacchine: 0, speseProdotti: 0 }
      },
      ...periodo
    });
    expect(report.byFrutteto.find((r) => r.fruttetoId === 'f1').costi).toBe(100);
  });
});

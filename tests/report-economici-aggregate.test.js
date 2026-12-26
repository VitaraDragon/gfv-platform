/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  aggregateEconomiciRows,
  buildEconomiciLines,
  buildEconomiciVoci,
  companyTotal,
  euroPerHa,
  filterUsciteMagazzinoPerEconomici,
  prepareEconomiciExportData,
  prodottoCostFromMovimentoUscita,
  prodottoCostFromTrattamento,
  resolveColturaAtDate,
  sumNullable,
  sumVociImporti,
  TERRENO_NON_ATTRIBUITO_ID,
  vociForRow,
  assembleEconomiciReport,
  mergeDocsById,
  dataIsoInRange,
  dataIsoFromAny,
  totalsByColtura,
  isProdottoCarburante,
  splitCostoProdottoCarburanteFromTrattamento,
  allocatePercentages,
  aggregateMonthlyFromVoci,
  aggregateByTerrenoForChart,
  isEconomiciDataReady
} from '../modules/report/services/report-economici-aggregate.js';

describe('Report Economici — aggregazione', () => {
  const terreni = [
    { id: 't1', nome: 'Campo A', coltura: 'Orzo', superficie: 10 },
    { id: 't2', nome: 'Campo B', coltura: 'Vite', superficie: 5 }
  ];

  const colturaContext = {
    campagneSeminativo: [
      { id: 'c2025', terrenoId: 't1', campagna: '2024/2025', colturaNome: 'Grano' },
      { id: 'c2026', terrenoId: 't1', campagna: '2025/2026', colturaNome: 'Orzo' }
    ],
    campagneOrticole: [],
    vigneti: [{ id: 'v1', terrenoId: 't2', varieta: 'Sangiovese' }],
    frutteti: []
  };

  it('aggrega per terreno × coltura e calcola €/ha', () => {
    const lines = buildEconomiciLines({
      terreni,
      colturaContext,
      lavoriCosti: [
        { terrenoId: 't1', dataIso: '2025-12-10', tipoLavoro: 'Aratura', ore: 8, costoManodopera: 120, costoMacchine: 40 }
      ],
      attivitaCosti: [
        { terrenoId: 't1', dataIso: '2026-02-01', tipoLavoro: 'Ripuntatura', ore: 2, costoManodopera: 30, costoMacchine: 10 }
      ],
      prodottiCosti: [
        { terrenoId: 't1', dataIso: '2026-02-01', costoProdotti: 50 }
      ]
    });
    const { rows } = aggregateEconomiciRows(lines);
    expect(rows).toHaveLength(1);
    expect(rows[0].coltura).toBe('Orzo');
    expect(rows[0].ore).toBe(10);
    expect(rows[0].costoManodopera).toBe(150);
    expect(rows[0].costoMacchine).toBe(50);
    expect(rows[0].costoProdotti).toBe(50);
    expect(rows[0].totale).toBe(250);
    expect(euroPerHa(250, 10)).toBe(25);
    expect(rows[0].euroHa).toBe(25);
  });

  it('somma oreSenzaTariffa delle lines sulla riga terreno×coltura', () => {
    const { rows } = aggregateEconomiciRows([
      {
        terrenoId: 't1',
        terrenoNome: 'Campo A',
        coltura: 'Orzo',
        ore: 4,
        oreSenzaTariffa: 2.5,
        costoManodopera: 0,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      },
      {
        terrenoId: 't1',
        terrenoNome: 'Campo A',
        coltura: 'Orzo',
        ore: 3,
        oreSenzaTariffa: 1.5,
        costoManodopera: 0,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      }
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].oreSenzaTariffa).toBe(4);
  });

  it('usa la coltura della campagna alla data, non quella attuale del terreno', () => {
    const lines = buildEconomiciLines({
      terreni,
      colturaContext,
      lavoriCosti: [
        { terrenoId: 't1', dataIso: '2025-03-15', tipoLavoro: 'Aratura', ore: 4, costoManodopera: 60, costoMacchine: 0 }
      ],
      attivitaCosti: [],
      prodottiCosti: []
    });
    const { rows } = aggregateEconomiciRows(lines);
    expect(rows).toHaveLength(1);
    expect(rows[0].coltura).toBe('Grano');
    expect(terreni[0].coltura).toBe('Orzo');
  });

  it('resolveColturaAtDate: vigneto/frutteto/seminativo/orticole', () => {
    expect(resolveColturaAtDate({
      terrenoId: 't1',
      dataIso: '2025-01-10',
      campagneSeminativo: colturaContext.campagneSeminativo,
      terrenoColtura: 'Orzo'
    })).toBe('Grano');

    expect(resolveColturaAtDate({
      terrenoId: 't2',
      dataIso: '2026-01-10',
      vigneti: colturaContext.vigneti,
      terrenoColtura: 'Mais'
    })).toBe('Sangiovese');

    expect(resolveColturaAtDate({
      terrenoId: 't3',
      dataIso: '2026-01-10',
      campagneOrticole: [{ id: 'o1', terrenoId: 't3', campagna: '2025/2026', colturaNome: 'Pomodoro' }],
      terrenoColtura: 'X'
    })).toBe('Pomodoro');

    expect(resolveColturaAtDate({
      terrenoId: 't4',
      dataIso: '2026-01-10',
      frutteti: [{ terrenoId: 't4', specie: 'Melo' }],
      terrenoColtura: 'X'
    })).toBe('Melo');

    expect(resolveColturaAtDate({
      explicitColtura: 'Dal documento',
      terrenoColtura: 'Orzo'
    })).toBe('Dal documento');
  });

  it('non conta due volte diario e lavoro stesso giorno/tipo', () => {
    const lines = buildEconomiciLines({
      terreni,
      colturaContext,
      lavoriCosti: [
        { terrenoId: 't1', dataIso: '2026-01-10', tipoLavoro: 'Erpicatura', ore: 4, costoManodopera: 60, costoMacchine: 20 }
      ],
      attivitaCosti: [
        { terrenoId: 't1', dataIso: '2026-01-10', tipoLavoro: 'Erpicatura', ore: 4, costoManodopera: 60, costoMacchine: 20 }
      ],
      prodottiCosti: []
    });
    const { rows } = aggregateEconomiciRows(lines);
    expect(rows[0].costoManodopera).toBe(60);
    expect(rows[0].costoMacchine).toBe(20);
    expect(rows[0].ore).toBe(4);
  });

  it('dal trattamento prende solo costo prodotti', () => {
    const p = prodottoCostFromTrattamento({
      costoProdotto: 80,
      costoManodopera: 60,
      costoMacchina: 40,
      prodotti: [{ prodotto: 'Rame', costo: 80, quantita: 2 }]
    });
    expect(p.costoProdotti).toBe(80);

    const lines = buildEconomiciLines({
      terreni,
      colturaContext,
      lavoriCosti: [
        { terrenoId: 't1', dataIso: '2026-03-01', tipoLavoro: 'Trattamento', ore: 3, costoManodopera: 45, costoMacchine: 15 }
      ],
      attivitaCosti: [],
      prodottiCosti: [{ terrenoId: 't1', dataIso: '2026-03-01', costoProdotti: p.costoProdotti }]
    });
    const { rows } = aggregateEconomiciRows(lines);
    expect(rows[0].totale).toBe(140);
  });

  it('sumNullable e totali parziali: somma noti + partial, — solo senza noti', () => {
    expect(sumNullable([10, 20], { anyMissing: false })).toEqual({ value: 30, partial: false });
    expect(sumNullable([10, null], { anyMissing: true })).toEqual({ value: 10, partial: true });
    expect(sumNullable([null, null], { anyMissing: true })).toEqual({ value: null, partial: false });
    expect(sumNullable([], { anyMissing: false })).toEqual({ value: 0, partial: false });

    const lines = buildEconomiciLines({
      terreni,
      colturaContext,
      lavoriCosti: [
        { terrenoId: 't1', dataIso: '2026-01-01', tipoLavoro: 'A', ore: 2, costoManodopera: 40, costoMacchine: 0 },
        {
          terrenoId: 't1',
          dataIso: '2026-01-02',
          tipoLavoro: 'B',
          ore: 1,
          costoManodopera: null,
          missingManodopera: true,
          costoMacchine: 0,
          notes: ['Tariffa oraria non impostata']
        }
      ],
      attivitaCosti: [],
      prodottiCosti: [
        { terrenoId: 't1', dataIso: '2026-01-01', costoProdotti: 25 },
        {
          terrenoId: 't1',
          dataIso: '2026-01-03',
          costoProdotti: null,
          missingProdotti: true,
          notes: ['Prezzo prodotto non in anagrafica (o costo non registrato sul trattamento)']
        }
      ]
    });
    const { rows, notes } = aggregateEconomiciRows(lines);
    expect(rows[0].costoManodopera).toBe(40);
    expect(rows[0].partialManodopera).toBe(true);
    expect(rows[0].costoProdotti).toBe(25);
    expect(rows[0].partialProdotti).toBe(true);
    expect(rows[0].totale).toBe(65);
    expect(rows[0].partialTotale).toBe(true);
    expect(rows[0].euroHa).toBe(6.5);
    expect(rows[0].partialEuroHa).toBe(true);
    expect(notes.some((n) => /parziale/i.test(n))).toBe(true);

    const tot = companyTotal(rows);
    expect(tot.costoManodopera).toBe(40);
    expect(tot.partialManodopera).toBe(true);
    expect(tot.totale).toBe(65);
    expect(tot.partialTotale).toBe(true);
  });

  it('— solo quando non c’è nessun valore noto', () => {
    const lines = buildEconomiciLines({
      terreni,
      colturaContext,
      lavoriCosti: [
        {
          terrenoId: 't1',
          dataIso: '2026-01-01',
          tipoLavoro: 'Aratura',
          ore: 2,
          costoManodopera: null,
          missingManodopera: true,
          costoMacchine: 0
        }
      ],
      attivitaCosti: [],
      prodottiCosti: []
    });
    const { rows } = aggregateEconomiciRows(lines);
    expect(rows[0].costoManodopera).toBeNull();
    expect(rows[0].partialManodopera).toBe(false);
    expect(rows[0].costoMacchine).toBe(0);
    expect(rows[0].totale).toBe(0);
    expect(rows[0].partialTotale).toBe(true);
  });

  it('magazzino: esclude scarichi trattamento e somma uscita concime separata', () => {
    const uscite = filterUsciteMagazzinoPerEconomici(
      [
        { id: 'mov-trat', tipo: 'uscita', quantita: 2, prezzoUnitario: 10 },
        { id: 'mov-concime', tipo: 'uscita', quantita: 5, prezzoUnitario: 4 },
        { id: 'mov-fuel', tipo: 'uscita', quantita: 1, prezzoUnitario: 1.5, origineCarburante: 'pieno' },
        { id: 'mov-linked', tipo: 'uscita', quantita: 1, prezzoUnitario: 9, origineTrattamentoId: 'tr1' },
        { id: 'mov-lavoro', tipo: 'uscita', quantita: 2, prezzoUnitario: 5, origineTrattamentoId: 'lav1', origineTrattamentoModulo: 'lavoro' }
      ],
      ['mov-trat']
    );
    expect(uscite.map((m) => m.id)).toEqual(['mov-concime', 'mov-lavoro']);

    const pTrat = prodottoCostFromTrattamento({
      costoProdotto: 20,
      magazzinoMovimentoIds: ['mov-trat'],
      prodotti: [{ prodotto: 'Rame', costo: 20, quantita: 2 }]
    });
    const pConc = prodottoCostFromMovimentoUscita({ quantita: 5, prezzoUnitario: 4 });
    expect(pConc.costoProdotti).toBe(20);

    const lines = buildEconomiciLines({
      terreni,
      colturaContext,
      lavoriCosti: [],
      attivitaCosti: [],
      prodottiCosti: [
        { terrenoId: 't1', dataIso: '2026-04-01', costoProdotti: pTrat.costoProdotti },
        { terrenoId: 't1', dataIso: '2026-04-02', costoProdotti: pConc.costoProdotti }
      ]
    });
    const { rows } = aggregateEconomiciRows(lines);
    expect(rows[0].costoProdotti).toBe(40);
  });

  it('uscita senza terreno → Non attribuito (in azienda, fuori totali coltura)', () => {
    const lines = buildEconomiciLines({
      terreni,
      colturaContext,
      lavoriCosti: [
        { terrenoId: 't1', dataIso: '2026-01-01', tipoLavoro: 'A', ore: 1, costoManodopera: 10, costoMacchine: 0 }
      ],
      attivitaCosti: [],
      prodottiCosti: [
        { nonAttribuito: true, costoProdotti: 33 }
      ]
    });
    const { rows } = aggregateEconomiciRows(lines);
    expect(rows.some((r) => r.terrenoId === TERRENO_NON_ATTRIBUITO_ID)).toBe(true);
    expect(rows.find((r) => r.nonAttribuito).costoProdotti).toBe(33);

    const byColtura = totalsByColtura(rows);
    expect(byColtura.every((r) => r.coltura !== 'Senza coltura' || r.costoProdotti !== 33)).toBe(true);
    expect(byColtura.reduce((s, r) => s + (r.costoProdotti || 0), 0)).toBe(0);

    const tot = companyTotal(rows);
    expect(tot.costoProdotti).toBe(33);
    expect(tot.costoManodopera).toBe(10);
    expect(tot.totale).toBe(43);
  });

  it('filtra per terreno e coltura storica', () => {
    const lines = buildEconomiciLines({
      terreni,
      colturaContext,
      lavoriCosti: [
        { terrenoId: 't1', dataIso: '2025-03-01', tipoLavoro: 'A', ore: 1, costoManodopera: 10, costoMacchine: 0 },
        { terrenoId: 't2', dataIso: '2026-01-02', tipoLavoro: 'B', ore: 2, costoManodopera: 20, costoMacchine: 5 }
      ],
      attivitaCosti: [],
      prodottiCosti: []
    });
    const onlyGrano = aggregateEconomiciRows(lines, { coltura: 'Grano' });
    expect(onlyGrano.rows).toHaveLength(1);
    expect(onlyGrano.rows[0].coltura).toBe('Grano');
  });

  it('prepareEconomiciExportData rispetta i filtri visibili e include note periodo/filtri', () => {
    const input = {
      terreni,
      colturaContext,
      lavoriCosti: [
        { terrenoId: 't1', dataIso: '2025-03-01', tipoLavoro: 'A', ore: 1, costoManodopera: 10, costoMacchine: 0 },
        { terrenoId: 't2', dataIso: '2026-01-02', tipoLavoro: 'B', ore: 2, costoManodopera: 20, costoMacchine: 5 }
      ],
      attivitaCosti: [],
      prodottiCosti: [
        { terrenoId: 't1', dataIso: '2025-03-02', costoProdotti: 7, origine: 'trattamento', voci: [{ descrizione: 'Rame', importo: 7, origine: 'trattamento' }] }
      ]
    };
    const full = assembleEconomiciReport(input);
    const filtered = assembleEconomiciReport(input, { coltura: 'Grano' });
    expect(filtered.rows).toHaveLength(1);
    expect(filtered.voci.every((v) => v.coltura === 'Grano')).toBe(true);
    expect(filtered.voci.length).toBeLessThan(full.voci.length);

    const exportData = prepareEconomiciExportData(filtered, {
      periodoLabel: 'Annata 2025/2026',
      coltura: 'Grano',
      terrenoId: null
    });
    expect(exportData.dettaglio).toHaveLength(1);
    expect(exportData.dettaglio[0].coltura).toBe('Grano');
    expect(exportData.voci.every((v) => v.coltura === 'Grano')).toBe(true);
    expect(exportData.filtroColtura).toBe('Grano');
    expect(exportData.filtroTerreno).toBe('Tutti');
    expect(exportData.noteRows[0]).toMatch(/Periodo/);
    expect(exportData.noteRows.some((n) => /Filtro coltura: Grano/.test(n))).toBe(true);
  });

  it('somma voci dettaglio = valore riga anche con prezzo mancante (parziale)', () => {
    const input = {
      terreni,
      colturaContext,
      lavoriCosti: [
        {
          terrenoId: 't1',
          dataIso: '2026-01-10',
          tipoLavoro: 'Aratura',
          ore: 3,
          costoManodopera: 45,
          costoMacchine: 15,
          voci: [
            { origine: 'lavoro', categoria: 'manodopera', descrizione: 'Mario 3h', importo: 45 },
            { origine: 'lavoro', categoria: 'macchine', descrizione: 'Trattore 1h', importo: 15 }
          ]
        }
      ],
      attivitaCosti: [],
      prodottiCosti: [
        {
          terrenoId: 't1',
          dataIso: '2026-01-11',
          costoProdotti: 20,
          missingProdotti: false,
          origine: 'trattamento',
          voci: [
            { descrizione: 'Rame', importo: 20, prezzoMancante: false, origine: 'trattamento' },
            { descrizione: 'Zolfo', importo: null, prezzoMancante: true, origine: 'trattamento' }
          ]
        }
      ]
    };

    const report = assembleEconomiciReport(input);
    expect(report.rows).toHaveLength(1);
    const row = report.rows[0];
    expect(row.costoManodopera).toBe(45);
    expect(row.costoMacchine).toBe(15);
    expect(row.costoProdotti).toBe(20);
    expect(row.totale).toBe(80);

    const vociAll = vociForRow(report.voci, row);
    const sumAll = sumVociImporti(vociAll);
    // Somma dei noti = cella; le voci a prezzo mancante restano fuori dalla somma
    expect(sumAll.value).toBe(80);
    expect(sumAll.partial).toBe(true);

    const vociMano = vociForRow(report.voci, row, 'manodopera');
    expect(sumVociImporti(vociMano).value).toBe(45);

    const nonAttr = assembleEconomiciReport({
      terreni,
      colturaContext,
      lavoriCosti: [],
      attivitaCosti: [],
      prodottiCosti: [
        {
          nonAttribuito: true,
          dataIso: '2026-02-01',
          costoProdotti: 12,
          origine: 'uscita_magazzino',
          voci: [{ descrizione: 'Concime', importo: 12, origine: 'uscita_magazzino' }]
        }
      ]
    });
    const na = nonAttr.rows.find((r) => r.terrenoId === TERRENO_NON_ATTRIBUITO_ID);
    expect(na).toBeTruthy();
    expect(sumVociImporti(vociForRow(nonAttr.voci, na)).value).toBe(12);
  });

  it('buildEconomiciVoci rispetta anti-doppio diario/lavoro', () => {
    const voci = buildEconomiciVoci({
      terreni,
      colturaContext,
      lavoriCosti: [
        { terrenoId: 't1', dataIso: '2026-01-10', tipoLavoro: 'Erpicatura', ore: 4, costoManodopera: 60, costoMacchine: 20 }
      ],
      attivitaCosti: [
        { terrenoId: 't1', dataIso: '2026-01-10', tipoLavoro: 'Erpicatura', ore: 4, costoManodopera: 60, costoMacchine: 20 }
      ],
      prodottiCosti: []
    });
    const mano = voci.filter((v) => v.categoria === 'manodopera');
    expect(mano).toHaveLength(1);
    expect(mano[0].importo).toBe(60);
  });

  it('isProdottoCarburante: categoria anagrafica o nome (gasolio/benzina/carburante/GPL)', () => {
    expect(isProdottoCarburante({ categoria: 'carburante', nome: 'X' })).toBe(true);
    expect(isProdottoCarburante({ categoria: 'fitofarmaci', nome: 'Rame' })).toBe(false);
    expect(isProdottoCarburante('Gasolio agricolo')).toBe(true);
    expect(isProdottoCarburante('Benzina verde')).toBe(true);
    expect(isProdottoCarburante('GPL autotrazione')).toBe(true);
    expect(isProdottoCarburante('Carburante trakt')).toBe(true);
    expect(isProdottoCarburante('Concime NPK')).toBe(false);
  });

  it('split carburante vs prodotti: somme 4 categorie e export colonna Carburante', () => {
    const split = splitCostoProdottoCarburanteFromTrattamento({
      prodotti: [
        { prodotto: 'Rame', costo: 40, quantita: 1 },
        { prodotto: 'Gasolio', costo: 60, quantita: 20 }
      ]
    });
    expect(split.costoProdotti).toBe(40);
    expect(split.costoCarburante).toBe(60);

    const pFuel = prodottoCostFromMovimentoUscita(
      { quantita: 10, prezzoUnitario: 1.5 },
      { categoria: 'carburante', nome: 'Gasolio', prezzoUnitario: 1.5 }
    );
    expect(pFuel.costoCarburante).toBe(15);
    expect(pFuel.costoProdotti).toBe(0);

    const report = assembleEconomiciReport({
      terreni,
      colturaContext,
      lavoriCosti: [
        { terrenoId: 't1', dataIso: '2026-01-10', tipoLavoro: 'Aratura', ore: 2, costoManodopera: 30, costoMacchine: 20 }
      ],
      attivitaCosti: [],
      prodottiCosti: [
        {
          terrenoId: 't1',
          dataIso: '2026-01-11',
          costoProdotti: 40,
          costoCarburante: 60,
          origine: 'trattamento',
          voci: [
            { descrizione: 'Rame', importo: 40, categoria: 'prodotti', origine: 'trattamento' },
            { descrizione: 'Gasolio', importo: 60, categoria: 'carburante', origine: 'trattamento' }
          ]
        },
        {
          terrenoId: 't1',
          dataIso: '2026-01-12',
          costoProdotti: 0,
          costoCarburante: 15,
          origine: 'uscita_magazzino',
          voci: [{ descrizione: 'Uscita magazzino: Gasolio × 10', importo: 15, categoria: 'carburante', origine: 'uscita_magazzino' }]
        }
      ]
    });
    expect(report.rows).toHaveLength(1);
    const row = report.rows[0];
    expect(row.costoManodopera).toBe(30);
    expect(row.costoMacchine).toBe(20);
    expect(row.costoProdotti).toBe(40);
    expect(row.costoCarburante).toBe(75);
    expect(row.totale).toBe(165);

    const tot = companyTotal(report.rows);
    expect(tot.costoCarburante).toBe(75);
    expect(tot.totale).toBe(165);

    const fuelVoci = vociForRow(report.voci, row, 'carburante');
    expect(sumVociImporti(fuelVoci).value).toBe(75);

    const exportData = prepareEconomiciExportData(report, { periodoLabel: 'Test' });
    expect(exportData.dettaglio[0].costoCarburante).toBe(75);
    expect(exportData.voci.some((v) => v.categoria === 'carburante')).toBe(true);

    const monthly = aggregateMonthlyFromVoci(report.voci);
    expect(monthly.some((m) => m.key === '2026-01' && m.totale >= 165)).toBe(true);
    const gen = monthly.find((m) => m.key === '2026-01');
    expect(gen.costoManodopera).toBe(30);
    expect(gen.costoMacchine).toBe(20);
    expect(gen.costoProdotti).toBe(40);
    expect(gen.costoCarburante).toBe(75);

    const byTerreno = aggregateByTerrenoForChart(report.rows, 8);
    expect(byTerreno[0].costoCarburante).toBe(75);
  });

  it('allocatePercentages: quote intere sulla stessa base, somma 100', () => {
    const parts = [100, 100, 100, 5.5];
    const tot = parts.reduce((a, b) => a + b, 0);
    const pct = allocatePercentages(parts, tot);
    expect(pct.reduce((a, b) => a + b, 0)).toBe(100);
    // Arrotondamento indipendente darebbe 33+33+33+2=101 o 33+33+33+1=100 con 5% vs 6%
    expect(pct[3]).toBeGreaterThanOrEqual(1);
    expect(pct[3]).toBeLessThanOrEqual(2);
    expect(allocatePercentages([0, 0, 0, 0], 0)).toEqual([0, 0, 0, 0]);
    expect(allocatePercentages([10, 0, 0, 0]).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('€/ha: stesso valore su riga, totale azienda ed export (ettari non arrotondati)', () => {
    const superficie = 10.123; // euro() → 10.12: senza fix KPI e tabella divergevano
    const lines = buildEconomiciLines({
      terreni: [{ id: 't1', nome: 'Campo della strada', coltura: 'Orzo', superficie }],
      colturaContext: { campagneSeminativo: [], campagneOrticole: [], vigneti: [], frutteti: [] },
      lavoriCosti: [
        { terrenoId: 't1', dataIso: '2026-01-10', tipoLavoro: 'Aratura', ore: 2, costoManodopera: 1500, costoMacchine: 280 }
      ],
      attivitaCosti: [],
      prodottiCosti: []
    });
    const { rows } = aggregateEconomiciRows(lines);
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row.ettari).toBe(superficie);
    const expected = euroPerHa(row.totale, superficie);
    expect(row.euroHa).toBe(expected);
    expect(row.euroHa).not.toBe(euroPerHa(row.totale, Math.round(superficie * 100) / 100));

    const tot = companyTotal(rows);
    expect(tot.euroHa).toBe(expected);
    expect(tot.ettari).toBe(superficie);

    const exportData = prepareEconomiciExportData(
      { rows, byColtura: totalsByColtura(rows), totaleAzienda: tot, notes: [], voci: [] },
      { periodoLabel: 'Test', terrenoId: 't1', terrenoNome: 'Campo della strada', coltura: 'Orzo' }
    );
    expect(exportData.dettaglio[0].euroHa).toBe(expected);
    expect(exportData.totaleAzienda[0].euroHa).toBe(expected);
  });

  it('€/ha senza filtri: riquadro = riga attribuita = export (ignora costi Non attribuito)', () => {
    // Caso ritest post-470: senza filtri KPI e tabella divergevano di 1 centesimo
    // perché il totale azienda includeva costi «Non attribuito» nel €/ha.
    const superficie = 72.15;
    const input = {
      terreni: [{ id: 't1', nome: 'Campo Vite', coltura: 'Vite', superficie }],
      colturaContext: { campagneSeminativo: [], campagneOrticole: [], vigneti: [], frutteti: [] },
      lavoriCosti: [
        { terrenoId: 't1', dataIso: '2026-03-01', tipoLavoro: 'Potatura', ore: 8, costoManodopera: 12345.67, costoMacchine: 0 }
      ],
      attivitaCosti: [],
      prodottiCosti: [
        { nonAttribuito: true, dataIso: '2026-03-02', costoProdotti: 0.72 }
      ]
    };
    // Nessun filtro (come «Tutti» in UI)
    const report = assembleEconomiciReport(input, {});
    expect(report.rows.some((r) => r.nonAttribuito)).toBe(true);
    const attributed = report.rows.filter((r) => !r.nonAttribuito);
    expect(attributed).toHaveLength(1);
    const row = attributed[0];
    const tot = report.totaleAzienda;
    const expected = euroPerHa(row.totale, superficie);
    expect(row.euroHa).toBe(expected);
    expect(tot.euroHa).toBe(expected);
    // Il totale costi include il non attribuito, ma €/ha no
    expect(tot.totale).toBeGreaterThan(row.totale);
    expect(tot.euroHa).not.toBe(euroPerHa(tot.totale, superficie));

    const exportData = prepareEconomiciExportData(report, {
      periodoLabel: 'Test senza filtri',
      terrenoId: null,
      coltura: null
    });
    expect(exportData.dettaglio.find((r) => !r.nonAttribuito).euroHa).toBe(expected);
    expect(exportData.totaleAzienda[0].euroHa).toBe(expected);

    // Con filtro terreno: stesso €/ha (non attribuito escluso dal filtro)
    const filtered = assembleEconomiciReport(input, { terrenoId: 't1' });
    expect(filtered.totaleAzienda.euroHa).toBe(expected);
    expect(filtered.rows.every((r) => !r.nonAttribuito)).toBe(true);
  });

  it('dopo “cambio periodo”: riassemblaggio con filtri terreno+coltura attivi (no leak altre righe)', () => {
    const input = {
      terreni: [
        { id: 'strada', nome: 'Campo della strada', coltura: 'Orzo', superficie: 8 },
        { id: 'orzo', nome: "Campo dell'orzo", coltura: 'Orzo', superficie: 12 },
        { id: 'mais', nome: 'Campo mais', coltura: 'Mais', superficie: 5 }
      ],
      colturaContext: { campagneSeminativo: [], campagneOrticole: [], vigneti: [], frutteti: [] },
      lavoriCosti: [
        { terrenoId: 'strada', dataIso: '2026-02-01', tipoLavoro: 'A', ore: 1, costoManodopera: 10, costoMacchine: 0 },
        { terrenoId: 'orzo', dataIso: '2026-02-02', tipoLavoro: 'B', ore: 1, costoManodopera: 20, costoMacchine: 0 },
        { terrenoId: 'mais', dataIso: '2026-02-03', tipoLavoro: 'C', ore: 1, costoManodopera: 30, costoMacchine: 0 }
      ],
      attivitaCosti: [],
      prodottiCosti: []
    };
    // Simula: filtri Orzo già attivi, poi (dopo reload periodo) si applica anche terreno
    const onlyColtura = assembleEconomiciReport(input, { coltura: 'Orzo' });
    expect(onlyColtura.rows).toHaveLength(2);
    const filtered = assembleEconomiciReport(input, { terrenoId: 'strada', coltura: 'Orzo' });
    expect(filtered.rows).toHaveLength(1);
    expect(filtered.rows[0].terrenoId).toBe('strada');
    expect(filtered.rows.every((r) => r.coltura === 'Orzo')).toBe(true);
    expect(filtered.voci.every((v) => v.terrenoId === 'strada' && v.coltura === 'Orzo')).toBe(true);

    const exportData = prepareEconomiciExportData(filtered, {
      periodoLabel: 'Anno solare 2026',
      terrenoId: 'strada',
      terrenoNome: 'Campo della strada',
      coltura: 'Orzo'
    });
    expect(exportData.dettaglio).toHaveLength(1);
    expect(exportData.filtroTerreno).toBe('Campo della strada');
    expect(exportData.filtroColtura).toBe('Orzo');
    expect(exportData.voci.every((v) => v.terrenoId === 'strada')).toBe(true);
  });

  it('merge dual format: trattamento data stringa + Timestamp nello stesso periodo, contati una volta', () => {
    const start = new Date(2025, 10, 11); // 11 nov 2025
    const end = new Date(2026, 10, 10, 23, 59, 59, 999);
    const isoDoc = {
      id: 'trat-iso',
      terrenoId: 't1',
      data: '2026-03-15',
      costoProdotto: 30,
      prodotti: [{ prodotto: 'Rame', costo: 30, quantita: 1 }]
    };
    // Timestamp-like (Firestore) per 2026-04-01 locale ≈ seconds
    const tsDate = new Date(2026, 3, 1, 12, 0, 0);
    const tsDoc = {
      id: 'trat-ts',
      terrenoId: 't1',
      data: { seconds: Math.floor(tsDate.getTime() / 1000), nanoseconds: 0 },
      costoProdotto: 45,
      prodotti: [{ prodotto: 'Zolfo', costo: 45, quantita: 2 }]
    };
    // Duplicato ISO già presente nella lista Timestamp (stesso id) → una sola volta
    const tsDup = { ...isoDoc, data: { seconds: Math.floor(new Date('2026-03-15T12:00:00').getTime() / 1000), nanoseconds: 0 } };

    expect(dataIsoInRange(isoDoc.data, start, end)).toBe(true);
    expect(dataIsoInRange(tsDoc.data, start, end)).toBe(true);

    const merged = mergeDocsById([isoDoc], [tsDoc, tsDup])
      .filter((d) => dataIsoInRange(d.data, start, end));
    expect(merged.map((d) => d.id).sort()).toEqual(['trat-iso', 'trat-ts']);
    expect(merged).toHaveLength(2);

    const prodottiCosti = merged.map((row) => ({
      terrenoId: row.terrenoId,
      dataIso: dataIsoFromAny(row.data),
      ...prodottoCostFromTrattamento(row)
    }));

    const { rows } = assembleEconomiciReport({
      terreni,
      colturaContext,
      lavoriCosti: [],
      attivitaCosti: [],
      prodottiCosti
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].costoProdotti).toBe(75);
  });

  it('isEconomiciDataReady: false finché prodotti/carburante non sono pronti (gate caricamento UI)', () => {
    expect(isEconomiciDataReady(null)).toBe(false);
    expect(isEconomiciDataReady({})).toBe(false);
    expect(isEconomiciDataReady({ meta: { labourReady: true, prodottiReady: false } })).toBe(false);
    expect(isEconomiciDataReady({ meta: { labourReady: true } })).toBe(false);
    expect(isEconomiciDataReady({ meta: { labourReady: true, prodottiReady: true } })).toBe(true);
  });
});

/**
 * Ore senza tariffa filtrate dal periodo (PR2 Vigneto/Terreni + PR3 Frutteto/Economici/Manodopera).
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { costiFromOreBundle } from '../modules/report/services/report-economici-labour-costs.js';
import { isoBoundsFromPeriod } from '../modules/report/services/report-labour-ore-periodo.js';
import { periodoBounds } from '../modules/report/js/report-periodo.js';
import { buildVignetoAnnata, prepareVignetoExportData } from '../modules/report/services/report-vigneto-aggregate.js';
import {
  buildTerreniCampagna,
  prepareTerreniExportData
} from '../modules/report/services/report-terreni-aggregate.js';
import {
  assembleEconomiciReport,
  prepareEconomiciExportData
} from '../modules/report/services/report-economici-aggregate.js';
import { assembleManodoperaReport } from '../modules/report/services/report-manodopera-aggregate.js';
import { assembleFruttetoReport } from '../modules/report/services/report-frutteto-aggregate.js';
import { assembleMacchineReport } from '../modules/report/services/report-macchine-aggregate.js';
import {
  assembleContoTerziReport,
  countPreventiviByStato
} from '../modules/report/services/report-conto-terzi-aggregate.js';
import {
  assembleMagazzinoReport,
  prepareMagazzinoExportData
} from '../modules/report/services/report-magazzino-aggregate.js';
import { filtraEntrate } from '../core/models/Entrata.js';

/**
 * Specchio della logica in assembleContoTerziFromBundle (service):
 * enrichment su preventivi (anche collegati), KPI stato solo su preventiviInRange.
 */
function assembleContoTerziFromBundleLike(bundle, filters = {}) {
  const report = assembleContoTerziReport({
    lavori: bundle.lavori || [],
    costiByLavoroId: bundle.costiByLavoroId || new Map(),
    preventivi: bundle.preventivi || [],
    clienti: bundle.clienti || [],
    terreni: bundle.terreni || [],
    movimenti: bundle.movimenti || [],
    prodotti: bundle.prodotti || []
  }, filters);
  const preventiviKpi = Array.isArray(bundle.preventiviInRange)
    ? bundle.preventiviInRange
    : (bundle.preventivi || []);
  const preventiviFiltrati = preventiviKpi.filter((p) => {
    if (!p) return false;
    if (filters.clienteId && String(p.clienteId || '') !== String(filters.clienteId)) return false;
    if (filters.tipoLavoro && String(p.tipoLavoro || '') !== String(filters.tipoLavoro)) return false;
    if (filters.statoPreventivo) {
      if (filters.statoPreventivo === '__senza__') return false;
      if (String(p.stato || '') !== String(filters.statoPreventivo)) return false;
    }
    return true;
  });
  const count = countPreventiviByStato(preventiviFiltrati);
  if (report.kpi) {
    report.kpi.preventiviInAttesa = count.inAttesa || 0;
    report.kpi.preventiviAccettati = count.accettati || 0;
    report.kpi.preventiviRifiutatiOScaduti = count.rifiutatiOScaduti || 0;
  }
  return report;
}

function noonLocal(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

function ctxNoTariff() {
  return {
    usersById: new Map([
      ['op1', { id: 'op1', nome: 'Luigi', cognome: 'Verdi', tipoOperaio: 'fisso' }]
    ]),
    tariffeOperai: {}, // nessuna tariffa → ore senza tariffa
    macchineById: new Map(),
    macchineNomiById: new Map(),
    hasParco: false,
    tariffaProprietario: null,
    tariffaProprietarioConfigurata: false
  };
}

const lavoro = {
  id: 'lav1',
  stato: 'in_corso',
  dataInizio: '2025-08-01',
  terrenoId: 't1',
  tipoLavoro: 'Potatura'
};

/** Ore: fuori campagna 2026 (ago 2025), in campagna, fuori dopo (set 2026), a cavallo intervallo */
const oreDocs = [
  { stato: 'validate', oreNette: 10, data: '2025-08-15', operaioId: 'op1' }, // fuori campagna 2026
  { stato: 'validate', oreNette: 7, data: '2025-10-01', operaioId: 'op1' }, // in campagna
  { stato: 'validate', oreNette: 5, data: '2026-01-10', operaioId: 'op1' }, // in campagna + in intervallo
  { stato: 'validate', oreNette: 4, data: '2025-12-20', operaioId: 'op1' }, // in campagna + in intervallo
  { stato: 'validate', oreNette: 9, data: '2026-09-05', operaioId: 'op1' } // fuori campagna 2026
];

describe('ore senza tariffa nel periodo — Vigneto e Terreni', () => {
  const now = noonLocal('2026-12-07');

  it('campagna 2026: solo ore 1/9/2025–31/8/2026; nota e costi partial', () => {
    const b = periodoBounds('vigneto', { modo: 'campagna', anno: 2026 }, now);
    const periodo = isoBoundsFromPeriod(b.start, b.end);
    expect(periodo.isoFrom).toBe('2025-09-01');
    expect(periodo.isoTo).toBe('2026-08-31');

    const labour = costiFromOreBundle(lavoro, oreDocs, ctxNoTariff(), { periodo });
    // 7+5+4 = 16; esclude 10 (ago) e 9 (set)
    expect(labour.oreSenzaTariffa).toBe(16);
    expect(labour.missingManodopera).toBe(true);
    expect(labour.costoManodopera).toBeNull();

    const vigneti = [{ id: 'v1', varieta: 'Sangiovese', terrenoId: 't1', superficieEttari: 2 }];
    const ecoRow = {
      terrenoId: 't1',
      famigliaColtura: 'vigneto',
      statoAnagrafica: 'attribuito',
      costoManodopera: labour.costoManodopera,
      costoMacchine: 0,
      costoProdotti: 0,
      costoCarburante: 0,
      totale: 0,
      oreSenzaTariffa: labour.oreSenzaTariffa,
      partialTotale: true,
      partialManodopera: true
    };
    const builtV = buildVignetoAnnata({
      vigneti,
      vendemmie: [],
      entrate: [],
      consegne: [],
      economiciRows: [ecoRow],
      hasParco: false,
      startIso: periodo.isoFrom,
      endIso: periodo.isoTo,
      includeCosti: true
    });
    expect(builtV.totali.oreSenzaTariffa).toBe(16);
    expect(builtV.notes.some((n) => /16 h senza tariffa escluse/.test(n))).toBe(true);
    expect(builtV.totali.costiPartial || builtV.byVigneto[0].costi.partial).toBe(true);

    const exportV = prepareVignetoExportData({
      hasParco: false,
      kpi: builtV.totali,
      confronto: {},
      byVigneto: builtV.byVigneto,
      notes: builtV.notes,
      annateConfronto: [],
      vendemmieExport: []
    });
    expect(exportV.notes.some((n) => /16 h senza tariffa escluse/.test(n))).toBe(true);

    const builtT = buildTerreniCampagna({
      terreni: [{
        terrenoId: 't1', terrenoNome: 'Campo', famiglia: 'vigneto',
        stato: 'attribuito', ettari: 2
      }],
      impianti: { vigneti, frutteti: [] },
      raccolte: { seminativo: [], orticole: [], frutteto: [] },
      vendemmie: [],
      entrate: [],
      consegne: [],
      economiciRows: [ecoRow],
      famiglieAttive: { vigneto: true },
      hasParco: false,
      startIso: periodo.isoFrom,
      endIso: periodo.isoTo,
      includeCosti: true
    });
    expect(builtT.totali.oreSenzaTariffa).toBe(16);
    expect(builtT.notes.some((n) => /16 h senza tariffa escluse/.test(n))).toBe(true);
    const exportT = prepareTerreniExportData({
      hasParco: false,
      kpi: { ...builtT.totali, oreSenzaTariffa: builtT.totali.oreSenzaTariffa },
      confronto: {},
      byTerreno: builtT.byTerreno,
      notes: builtT.notes
    });
    expect(exportT.kpi.oreSenzaTariffa).toBe(16);
  });

  it('Intervallo a cavallo d’anno 2025-12-15→2026-01-15: solo ore nel range', () => {
    const b = periodoBounds('terreni', {
      modo: 'custom',
      da: '2025-12-15',
      a: '2026-01-15'
    }, now);
    const periodo = isoBoundsFromPeriod(b.start, b.end);
    expect(periodo.isoFrom).toBe('2025-12-15');
    expect(periodo.isoTo).toBe('2026-01-15');

    const labour = costiFromOreBundle(lavoro, oreDocs, ctxNoTariff(), { periodo });
    // 4 (20/12) + 5 (10/01) = 9
    expect(labour.oreSenzaTariffa).toBe(9);

    const ecoRow = {
      terrenoId: 't1',
      famigliaColtura: 'vigneto',
      statoAnagrafica: 'attribuito',
      costoManodopera: null,
      costoMacchine: 0,
      costoProdotti: 0,
      costoCarburante: 0,
      totale: 0,
      oreSenzaTariffa: labour.oreSenzaTariffa,
      partialTotale: true,
      partialManodopera: true
    };
    const vigneti = [{ id: 'v1', varieta: 'X', terrenoId: 't1', superficieEttari: 1 }];
    const builtV = buildVignetoAnnata({
      vigneti,
      vendemmie: [],
      entrate: [],
      consegne: [],
      economiciRows: [ecoRow],
      hasParco: false,
      startIso: periodo.isoFrom,
      endIso: periodo.isoTo,
      includeCosti: true
    });
    expect(builtV.totali.oreSenzaTariffa).toBe(9);
    expect(builtV.notes.some((n) => /9 h senza tariffa escluse/.test(n))).toBe(true);

    const builtT = buildTerreniCampagna({
      terreni: [{
        terrenoId: 't1', terrenoNome: 'Campo', famiglia: 'vigneto',
        stato: 'attribuito', ettari: 1
      }],
      impianti: { vigneti, frutteti: [] },
      raccolte: { seminativo: [], orticole: [], frutteto: [] },
      vendemmie: [],
      entrate: [],
      consegne: [],
      economiciRows: [ecoRow],
      famiglieAttive: { vigneto: true },
      hasParco: false,
      startIso: periodo.isoFrom,
      endIso: periodo.isoTo
    });
    expect(builtT.totali.oreSenzaTariffa).toBe(9);
    expect(builtT.notes.some((n) => /9 h senza tariffa escluse/.test(n))).toBe(true);
  });
});

describe('ore senza tariffa nel periodo — PR3 Frutteto/Economici/Manodopera', () => {
  const now = noonLocal('2026-12-07');
  const pages = ['frutteto', 'economici', 'manodopera'];
  const modi = [
    { modo: 'agrarian', anno: 2026 },
    { modo: 'campagna', anno: 2026 },
    { modo: 'solar', anno: 2026 },
    { modo: 'custom', da: '2025-12-15', a: '2026-01-15' }
  ];

  function labourForBounds(b) {
    const periodo = isoBoundsFromPeriod(b.start, b.end);
    return {
      periodo,
      labour: costiFromOreBundle(lavoro, oreDocs, ctxNoTariff(), { periodo })
    };
  }

  for (const pageId of pages) {
    for (const stato of modi) {
      const label = stato.modo === 'custom'
        ? `${pageId} Intervallo ${stato.da}→${stato.a}`
        : `${pageId} ${stato.modo} ${stato.anno}`;
      it(`${label}: ore fuori periodo escluse; nota presente`, () => {
        const b = periodoBounds(pageId, stato, now);
        const { periodo, labour } = labourForBounds(b);
        expect(labour.oreSenzaTariffa).toBeGreaterThan(0);

        // Fuori periodo: 10h (15/08/2025) non in intervallo né in campagna 2026 né solar 2026
        // (solar 2026 = 1/1–31/12/2026 → 10h fuori; agrarian 2026 = 11/11/2025–10/11/2026 → 10h fuori)
        if (stato.modo === 'custom') {
          expect(periodo.isoFrom).toBe('2025-12-15');
          expect(periodo.isoTo).toBe('2026-01-15');
          expect(labour.oreSenzaTariffa).toBe(9);
        } else if (stato.modo === 'campagna') {
          expect(labour.oreSenzaTariffa).toBe(16);
        } else if (stato.modo === 'agrarian') {
          // 11/11/2025–10/11/2026: 4+5+9 = 18 (escluse 10 ago + 7 ott)
          expect(labour.oreSenzaTariffa).toBe(18);
        } else if (stato.modo === 'solar') {
          // 2026: 5+9 = 14
          expect(labour.oreSenzaTariffa).toBe(14);
        }

        if (pageId === 'economici') {
          const report = assembleEconomiciReport({
            lines: [{
              terrenoId: 't1',
              terrenoNome: 'Campo',
              coltura: 'Uva',
              ore: labour.oreSenzaTariffa,
              oreSenzaTariffa: labour.oreSenzaTariffa,
              costoManodopera: null,
              costoMacchine: 0,
              costoProdotti: 0,
              costoCarburante: 0
            }]
          });
          expect(report.oreSenzaTariffa).toBe(labour.oreSenzaTariffa);
          expect(report.notes.some((n) => new RegExp(`${labour.oreSenzaTariffa} h senza tariffa`).test(n))).toBe(true);
        }

        if (pageId === 'manodopera') {
          const report = assembleManodoperaReport({
            lines: [{
              operaioId: 'op1',
              nome: 'Luigi Verdi',
              tipo: 'fisso',
              ore: labour.oreSenzaTariffa,
              tariffa: null,
              tariffaMissing: true,
              costo: null,
              terrenoId: 't1',
              terrenoNome: 'Campo',
              dataIso: periodo.isoFrom
            }],
            linesDaValidare: []
          });
          expect(report.notes.some((n) => new RegExp(`${labour.oreSenzaTariffa} h senza tariffa`).test(n))).toBe(true);
        }

        if (pageId === 'frutteto') {
          const report = assembleFruttetoReport({
            frutteti: [{ id: 'f1', nome: 'Melo Nord', specie: 'Melo' }],
            raccolte: [],
            speseByFruttetoId: new Map([
              ['f1', {
                costi: null,
                partial: true,
                oreSenzaTariffa: labour.oreSenzaTariffa,
                mensile: []
              }]
            ]),
            startIso: periodo.isoFrom,
            endIso: periodo.isoTo,
            entrate: [],
            consegne: []
          });
          expect(report.notes.some((n) => new RegExp(`${labour.oreSenzaTariffa} h senza tariffa`).test(n))).toBe(true);
        }
      });
    }
  }

  it('Manodopera: filtro terreno/operaio → nota solo del filtro', () => {
    const lines = [
      {
        operaioId: 'op1', nome: 'A', tipo: 'fisso', ore: 5,
        tariffaMissing: true, costo: null, terrenoId: 't1', terrenoNome: 'T1', dataIso: '2026-01-01'
      },
      {
        operaioId: 'op2', nome: 'B', tipo: 'fisso', ore: 7,
        tariffaMissing: true, costo: null, terrenoId: 't2', terrenoNome: 'T2', dataIso: '2026-01-01'
      }
    ];
    const reportAll = assembleManodoperaReport({ lines, linesDaValidare: [] });
    expect(reportAll.notes.some((n) => /12 h senza tariffa/.test(n))).toBe(true);

    const byTerreno = assembleManodoperaReport({ lines, linesDaValidare: [] }, { terrenoId: 't1' });
    expect(byTerreno.notes.some((n) => /5 h senza tariffa/.test(n))).toBe(true);
    expect(byTerreno.notes.some((n) => /12 h senza tariffa/.test(n))).toBe(false);

    const byOperaio = assembleManodoperaReport({ lines, linesDaValidare: [] }, { operaioId: 'op2' });
    expect(byOperaio.notes.some((n) => /7 h senza tariffa/.test(n))).toBe(true);
  });

  it('Frutteto: filtro fruttetoId → nota solo del filtro', () => {
    const input = {
      frutteti: [
        { id: 'f1', nome: 'Nord', specie: 'Melo' },
        { id: 'f2', nome: 'Sud', specie: 'Pesco' }
      ],
      raccolte: [],
      speseByFruttetoId: new Map([
        ['f1', { costi: null, partial: true, oreSenzaTariffa: 5, mensile: [] }],
        ['f2', { costi: null, partial: true, oreSenzaTariffa: 7, mensile: [] }]
      ]),
      startIso: '2025-11-11',
      endIso: '2026-11-10',
      entrate: [],
      consegne: []
    };
    const all = assembleFruttetoReport(input);
    expect(all.notes.some((n) => /12 h senza tariffa/.test(n))).toBe(true);
    const filtered = assembleFruttetoReport(input, { fruttetoId: 'f1' });
    expect(filtered.notes.some((n) => /5 h senza tariffa/.test(n))).toBe(true);
    expect(filtered.notes.some((n) => /12 h senza tariffa/.test(n))).toBe(false);
  });

  it('Economici: nota ore senza tariffa rispetta filtro terreno/coltura', () => {
    const lines = [
      {
        terrenoId: 't1',
        terrenoNome: 'T1',
        coltura: 'Uva',
        ore: 5,
        oreSenzaTariffa: 5,
        costoManodopera: null,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      },
      {
        terrenoId: 't2',
        terrenoNome: 'T2',
        coltura: 'Mele',
        ore: 7,
        oreSenzaTariffa: 7,
        costoManodopera: null,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      }
    ];
    const noFilter = assembleEconomiciReport({ lines });
    expect(noFilter.rows).toHaveLength(2);
    expect(noFilter.oreSenzaTariffa).toBe(12);
    expect(noFilter.notes.some((n) => /12 h senza tariffa escluse/.test(n))).toBe(true);

    const byT1 = assembleEconomiciReport({ lines }, { terrenoId: 't1' });
    expect(byT1.rows).toHaveLength(1);
    expect(byT1.oreSenzaTariffa).toBe(5);
    expect(byT1.notes.some((n) => /5 h senza tariffa escluse/.test(n))).toBe(true);
    expect(byT1.notes.some((n) => /12 h senza tariffa/.test(n))).toBe(false);
    const exportT1 = prepareEconomiciExportData(byT1, { periodoLabel: 'test', terrenoId: 't1' });
    expect(exportT1.noteRows.some((n) => /5 h senza tariffa escluse/.test(n))).toBe(true);

    const byMele = assembleEconomiciReport({ lines }, { coltura: 'mele' });
    expect(byMele.rows).toHaveLength(1);
    expect(byMele.oreSenzaTariffa).toBe(7);
    expect(byMele.notes.some((n) => /7 h senza tariffa escluse/.test(n))).toBe(true);
  });
});

describe('ore / periodo — PR4 Macchine/Magazzino/Conto terzi/Entrate', () => {
  const now = noonLocal('2026-12-07');
  const expectedByModo = {
    agrarian: 18,
    campagna: 16,
    solar: 14,
    custom: 9
  };
  const modi = [
    { modo: 'agrarian', anno: 2026 },
    { modo: 'campagna', anno: 2026 },
    { modo: 'solar', anno: 2026 },
    { modo: 'custom', da: '2025-12-15', a: '2026-01-15' }
  ];

  for (const pageId of ['macchine', 'magazzino', 'conto-terzi', 'entrate']) {
    for (const stato of modi) {
      const key = stato.modo === 'custom' ? 'custom' : stato.modo;
      it(`${pageId} ${stato.modo}: ore fuori periodo escluse (= ${expectedByModo[key]})`, () => {
        const b = periodoBounds(pageId, stato, now);
        const periodo = isoBoundsFromPeriod(b.start, b.end);
        const labour = costiFromOreBundle(lavoro, oreDocs, ctxNoTariff(), { periodo });
        expect(labour.oreSenzaTariffa).toBe(expectedByModo[key]);
      });
    }
  }

  it('Conto terzi: ore senza tariffa per cliente nel filtro (caratterizzazione base)', () => {
    const lavori = [
      {
        id: 'l1', clienteId: 'c1', terrenoId: 't1', tipoLavoro: 'A',
        dataInizio: '2026-01-10', stato: 'completato', preventivoId: null
      },
      {
        id: 'l2', clienteId: 'c2', terrenoId: 't1', tipoLavoro: 'B',
        dataInizio: '2026-01-10', stato: 'completato', preventivoId: null
      }
    ];
    const costiByLavoroId = new Map([
      ['l1', { ore: 5, oreSenzaTariffa: 5, costoManodopera: null, missingManodopera: true, costoMacchine: 0, missingMacchine: false }],
      ['l2', { ore: 7, oreSenzaTariffa: 7, costoManodopera: null, missingManodopera: true, costoMacchine: 0, missingMacchine: false }]
    ]);
    const clienti = [
      { id: 'c1', ragioneSociale: 'Cliente 1' },
      { id: 'c2', ragioneSociale: 'Cliente 2' }
    ];
    const all = assembleContoTerziReport({
      lavori, costiByLavoroId, preventivi: [], clienti, terreni: [], movimenti: [], prodotti: []
    });
    expect(all.notes.some((n) => /12 h senza tariffa escluse/.test(n))).toBe(true);
    expect(all.kpi.oreSenzaTariffa).toBe(12);

    const c1 = assembleContoTerziReport({
      lavori, costiByLavoroId, preventivi: [], clienti, terreni: [], movimenti: [], prodotti: []
    }, { clienteId: 'c1' });
    expect(c1.notes.some((n) => /5 h senza tariffa escluse/.test(n))).toBe(true);
    expect(c1.kpi.oreSenzaTariffa).toBe(5);

    const c2 = assembleContoTerziReport({
      lavori, costiByLavoroId, preventivi: [], clienti, terreni: [], movimenti: [], prodotti: []
    }, { clienteId: 'c2' });
    expect(c2.notes.some((n) => /7 h senza tariffa escluse/.test(n))).toBe(true);
    expect(c2.kpi.oreSenzaTariffa).toBe(7);
  });

  it('Macchine: filtro macchinaId → nota ore da validare solo del mezzo (caratterizzazione base)', () => {
    const linesDaValidare = [
      { macchinaId: 'm1', terrenoId: 't1', ore: 3, tipoMezzo: 'trattore', dataIso: '2026-01-10' },
      { macchinaId: 'm2', terrenoId: 't1', ore: 4, tipoMezzo: 'trattore', dataIso: '2026-01-10' }
    ];
    const all = assembleMacchineReport({
      lines: [],
      linesDaValidare,
      macchineMetaById: new Map([
        ['m1', { nome: 'T1', tipo: 'trattore' }],
        ['m2', { nome: 'T2', tipo: 'trattore' }]
      ]),
      carburanteByMacchinaId: new Map(),
      guastiByMacchinaId: new Map()
    });
    expect(all.notes.some((n) => /7 ore macchina ancora da validare/.test(n))).toBe(true);

    const m1 = assembleMacchineReport({
      lines: [],
      linesDaValidare,
      macchineMetaById: new Map([
        ['m1', { nome: 'T1', tipo: 'trattore' }],
        ['m2', { nome: 'T2', tipo: 'trattore' }]
      ]),
      carburanteByMacchinaId: new Map(),
      guastiByMacchinaId: new Map()
    }, { macchinaId: 'm1' });
    expect(m1.notes.some((n) => /^3 ore macchina ancora da validare/.test(n))).toBe(true);
    expect(m1.notes.some((n) => /7 ore macchina/.test(n))).toBe(false);

    const m2 = assembleMacchineReport({
      lines: [],
      linesDaValidare,
      macchineMetaById: new Map([
        ['m1', { nome: 'T1', tipo: 'trattore' }],
        ['m2', { nome: 'T2', tipo: 'trattore' }]
      ]),
      carburanteByMacchinaId: new Map(),
      guastiByMacchinaId: new Map()
    }, { macchinaId: 'm2' });
    expect(m2.notes.some((n) => /^4 ore macchina ancora da validare/.test(n))).toBe(true);
  });

  it('D5 Magazzino: nota giacenza attuale sempre presente (report + Excel Note)', () => {
    const report = assembleMagazzinoReport({
      movimenti: [],
      prodotti: [],
      usciteEscluseEconomici: []
    });
    expect(report.notes.some((n) => /giacenza attuale in anagrafica, non storica al periodo/.test(n))).toBe(true);
    const exp = prepareMagazzinoExportData(report);
    const noteText = JSON.stringify(exp);
    expect(noteText).toMatch(/giacenza attuale in anagrafica, non storica al periodo/);
  });

  it('D6: lavoro nel periodo + preventivo fuori date → ricavo se collegato; KPI solo inRange', () => {
    const prev = {
      id: 'prev1',
      numero: 'PREV-OUT',
      clienteId: 'c1',
      lavoroId: 'lav1',
      stato: 'accettato_manager',
      totale: 800,
      dataAccettazione: '2025-10-15',
      dataInvio: '2025-10-01',
      tipoLavoro: 'Aratura'
    };
    const lav = {
      id: 'lav1',
      clienteId: 'c1',
      terrenoId: 't1',
      tipoLavoro: 'Aratura',
      dataInizio: '2026-12-01',
      preventivoId: 'prev1',
      stato: 'completato',
      superficieTotaleLavorata: 2
    };
    const costi = new Map([
      ['lav1', {
        ore: 2, oreSenzaTariffa: 0, costoManodopera: 20,
        missingManodopera: false, costoMacchine: 0, missingMacchine: false
      }]
    ]);
    const clienti = [{ id: 'c1', ragioneSociale: 'CT' }];
    const terreni = [{ id: 't1', nome: 'Campo', superficie: 2 }];

    // Sintomo base: senza preventivo nella lista → senza ricavo
    const missing = assembleContoTerziFromBundleLike({
      lavori: [lav],
      costiByLavoroId: costi,
      preventivi: [],
      preventiviInRange: [],
      clienti,
      terreni,
      movimenti: [],
      prodotti: []
    });
    expect(missing.lavori[0].senzaPreventivo).toBe(true);
    expect(missing.lavori[0].ricavo).toBeNull();

    // Correzione: preventivo collegato presente → ricavo; KPI stato invariati (0 in range)
    const fixed = assembleContoTerziFromBundleLike({
      lavori: [lav],
      costiByLavoroId: costi,
      preventivi: [prev],
      preventiviInRange: [],
      clienti,
      terreni,
      movimenti: [],
      prodotti: []
    });
    expect(fixed.lavori[0].senzaPreventivo).toBe(false);
    expect(fixed.lavori[0].ricavo).toBe(800);
    expect(fixed.kpi.preventiviAccettati).toBe(0);
    expect(fixed.kpi.preventiviInAttesa).toBe(0);

    const withRange = assembleContoTerziFromBundleLike({
      lavori: [lav],
      costiByLavoroId: costi,
      preventivi: [prev],
      preventiviInRange: [prev],
      clienti,
      terreni,
      movimenti: [],
      prodotti: []
    });
    expect(withRange.kpi.preventiviAccettati).toBe(1);
  });

  it('Entrate filtraEntrate: bounds 4 modalità, bordi inclusi; incassato indipendente da dataIncasso; invertito scambiato', () => {
    const items = [
      { data: '2025-11-10', tipo: 'altro', importo: 1, incassato: false },
      { data: '2025-11-11', tipo: 'altro', importo: 2, incassato: true, dataIncasso: '2027-01-01' },
      { data: '2026-11-10', tipo: 'altro', importo: 3, incassato: false, dataIncasso: '2025-01-01' },
      { data: '2026-11-11', tipo: 'altro', importo: 4, incassato: true }
    ];
    const agrarian = periodoBounds('entrate', { modo: 'agrarian', anno: 2026 }, now);
    const pa = isoBoundsFromPeriod(agrarian.start, agrarian.end);
    expect(pa.isoFrom).toBe('2025-11-11');
    expect(pa.isoTo).toBe('2026-11-10');
    const listAgr = filtraEntrate(items, { start: pa.isoFrom, end: pa.isoTo });
    expect(listAgr.map((i) => i.data)).toEqual(['2025-11-11', '2026-11-10']);
    expect(listAgr.filter((i) => i.incassato).map((i) => i.data)).toEqual(['2025-11-11']);

    const campagna = isoBoundsFromPeriod(
      periodoBounds('entrate', { modo: 'campagna', anno: 2026 }, now).start,
      periodoBounds('entrate', { modo: 'campagna', anno: 2026 }, now).end
    );
    expect(campagna.isoFrom).toBe('2025-09-01');
    expect(campagna.isoTo).toBe('2026-08-31');

    const solarB = periodoBounds('entrate', { modo: 'solar', anno: 2026 }, now);
    const solar = isoBoundsFromPeriod(solarB.start, solarB.end);
    const listS = filtraEntrate([
      { data: '2025-12-31', importo: 1 },
      { data: '2026-01-01', importo: 2 },
      { data: '2026-12-31', importo: 3 },
      { data: '2027-01-01', importo: 4 }
    ], { start: solar.isoFrom, end: solar.isoTo });
    expect(listS.map((i) => i.data)).toEqual(['2026-01-01', '2026-12-31']);

    const inv = periodoBounds('entrate', {
      modo: 'custom',
      da: '2026-06-15',
      a: '2026-03-01'
    }, now);
    const pi = isoBoundsFromPeriod(inv.start, inv.end);
    expect(pi.isoFrom).toBe('2026-03-01');
    expect(pi.isoTo).toBe('2026-06-15');
    const listInv = filtraEntrate([
      { data: '2026-02-28', importo: 1 },
      { data: '2026-03-01', importo: 2 },
      { data: '2026-06-15', importo: 3 },
      { data: '2026-06-16', importo: 4 }
    ], { start: pi.isoFrom, end: pi.isoTo });
    expect(listInv.map((i) => i.data)).toEqual(['2026-03-01', '2026-06-15']);
  });
});

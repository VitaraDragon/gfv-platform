/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest';
import {
  buildVignetoAnnata,
  prepareVignetoExportData,
  produzioneEResa,
  filterByVignetoForView,
  filterNotesForVignetoView,
  oreSenzaTariffaForVignetoView,
  AVVISO_SENZA_VENDITE
} from '../modules/report/services/report-vigneto-aggregate.js';
import { chartRicaviBarValue } from '../modules/report/services/report-sintesi-aggregate.js';

const vigneti = [
  { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1', superficieEttari: 2 },
  { id: 'v2', varieta: 'Trebbiano', terrenoId: 't2', superficieEttari: 1 }
];

function vendita(overrides = {}) {
  return {
    id: 'e1',
    tipo: 'vendita_prodotto',
    importo: 1000,
    data: '2025-12-01',
    vignetoId: 'v1',
    ...overrides
  };
}

describe('produzioneEResa', () => {
  it('somma qli e calcola resa; ettari 0 → resa null', () => {
    const { produzioneQ, resaQHa } = produzioneEResa(
      [{ quantitaQli: 10 }, { quantitaQli: 5 }],
      2
    );
    expect(produzioneQ).toBe(15);
    expect(resaQHa).toBe(7.5);
    expect(produzioneEResa([{ quantitaQli: 10 }], 0).resaQHa).toBeNull();
  });
});

describe('buildVignetoAnnata — ricavi', () => {
  it('solo vendita_prodotto con vignetoId; frutteto/terreno ignorati; senza vendite null', () => {
    const built = buildVignetoAnnata({
      vigneti,
      vendemmie: [],
      entrate: [
        vendita(),
        { id: 'e2', tipo: 'vendita_prodotto', importo: 500, data: '2025-12-02', fruttetoId: 'f1' },
        { id: 'e3', tipo: 'vendita_prodotto', importo: 200, data: '2025-12-03', terrenoId: 'tx' }
      ],
      consegne: [],
      economiciRows: [],
      hasParco: true,
      startIso: '2025-11-11',
      endIso: '2026-11-10',
      includeCosti: true
    });
    const r1 = built.byVigneto.find((r) => r.id === 'v1');
    const r2 = built.byVigneto.find((r) => r.id === 'v2');
    expect(r1.ricaviCerti).toBe(1000);
    expect(r2.ricaviCerti).toBeNull();
    expect(r2.senzaVendite).toBe(true);
    expect(r2.avvisoSenzaVendite).toBe(AVVISO_SENZA_VENDITE);
    expect(built.totali.ricaviCerti).toBe(1000);
  });

  it('ricavi da raccoltaId vendemmia:vignetoId; imponibile', () => {
    const built = buildVignetoAnnata({
      vigneti,
      vendemmie: [],
      entrate: [{
        id: 'e1',
        tipo: 'vendita_prodotto',
        importo: 250.555,
        data: '2025-12-01',
        raccoltaId: 'vendemmia:v1:xyz'
      }],
      consegne: [],
      economiciRows: [],
      hasParco: false,
      startIso: '2025-11-11',
      endIso: '2026-11-10'
    });
    expect(built.byVigneto.find((r) => r.id === 'v1').ricaviCerti).toBe(250.56);
  });
});

describe('buildVignetoAnnata — separazione quota', () => {
  it('acconti/saldi non cambiano ricavi, margine, totali; export senza somma', () => {
    const base = {
      vigneti,
      vendemmie: [],
      entrate: [vendita({ importo: 800 })],
      consegne: [],
      economiciRows: [{
        terrenoId: 't1',
        statoAnagrafica: 'attribuito',
        famigliaColtura: 'vigneto',
        costoManodopera: 200,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      }],
      hasParco: false,
      startIso: '2025-11-11',
      endIso: '2026-11-10'
    };
    const senza = buildVignetoAnnata(base);
    const con = buildVignetoAnnata({
      ...base,
      entrate: [
        ...base.entrate,
        { id: 'a1', tipo: 'acconto', importo: 300, data: '2025-12-10', conferimentoId: 'c1' },
        { id: 's1', tipo: 'saldo', importo: 100, data: '2026-01-10', conferimentoId: 'c1' }
      ],
      consegne: [{
        id: 'cons1',
        data: '2025-12-05',
        campoId: 'vigneto:v1',
        quantitaKg: 1000
      }]
    });
    expect(con.totali.ricaviCerti).toBe(senza.totali.ricaviCerti);
    expect(con.totali.margine).toBe(senza.totali.margine);
    expect(con.totali.costi).toBe(senza.totali.costi);
    const snap = JSON.stringify(con.exportSnapshot);
    expect(snap).not.toMatch(/totaleConStima|ricaviPiuQuota|ricavi\+quota/i);
    expect(con.exportSnapshot).toHaveProperty('quotaStimataStima');
    expect(con.exportSnapshot).toHaveProperty('ricaviCerti');
  });
});

describe('buildVignetoAnnata — margine e costi', () => {
  it('margine — senza ricavi, costi parziali o condivisi; totale solo con ricavi', () => {
    const shared = [
      { id: 'va', varieta: 'A', terrenoId: 'tShared', superficieEttari: 1 },
      { id: 'vb', varieta: 'B', terrenoId: 'tShared', superficieEttari: 1 }
    ];
    const built = buildVignetoAnnata({
      vigneti: shared,
      vendemmie: [],
      entrate: [vendita({ vignetoId: 'va', importo: 500 })],
      consegne: [],
      economiciRows: [{
        terrenoId: 'tShared',
        statoAnagrafica: 'attribuito',
        famigliaColtura: 'vigneto',
        costoManodopera: 100,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      }],
      hasParco: true,
      startIso: '2025-11-11',
      endIso: '2026-11-10'
    });
    const a = built.byVigneto.find((r) => r.id === 'va');
    const b = built.byVigneto.find((r) => r.id === 'vb');
    expect(a.costiCondivisi).toBe(true);
    expect(a.costi.totale).toBeNull();
    expect(a.margine).toBeNull();
    expect(b.ricaviCerti).toBeNull();
    expect(b.margine).toBeNull();
    expect(built.totali.costi).toBe(100);
    expect(built.totali.margine).toBeNull();
    expect(built.meta.sharedTerrenoIds).toContain('tShared');
  });

  it('Altro + vigneti = somma costi area vigneto', () => {
    const built = buildVignetoAnnata({
      vigneti: [{ id: 'v1', varieta: 'X', terrenoId: 't1', superficieEttari: 1 }],
      vendemmie: [],
      entrate: [vendita({ importo: 1000 })],
      consegne: [],
      economiciRows: [
        {
          terrenoId: 't1',
          statoAnagrafica: 'attribuito',
          famigliaColtura: 'vigneto',
          costoManodopera: 100,
          costoMacchine: 0,
          costoProdotti: 0,
          costoCarburante: 0
        },
        {
          terrenoId: 'tOrfano',
          statoAnagrafica: 'attribuito',
          famigliaColtura: 'vigneto',
          costoManodopera: 50,
          costoMacchine: 0,
          costoProdotti: 0,
          costoCarburante: 0
        }
      ],
      hasParco: false,
      startIso: '2025-11-11',
      endIso: '2026-11-10'
    });
    expect(built.byVigneto[0].costi.totale).toBe(100);
    expect(built.altro.costi.totale).toBe(50);
    expect(built.totali.costi).toBe(150);
    expect(built.totali.margine).toBe(900);
  });

  it('macchine assente senza parco, presente con parco', () => {
    const rows = [{
      terrenoId: 't1',
      statoAnagrafica: 'attribuito',
      famigliaColtura: 'vigneto',
      costoManodopera: 10,
      costoMacchine: 5,
      costoProdotti: 0,
      costoCarburante: 0
    }];
    const no = buildVignetoAnnata({
      vigneti: [vigneti[0]],
      vendemmie: [],
      entrate: [vendita()],
      consegne: [],
      economiciRows: rows,
      hasParco: false,
      startIso: '2025-11-11',
      endIso: '2026-11-10'
    });
    expect(no.byVigneto[0].costi).not.toHaveProperty('macchine');
    const yes = buildVignetoAnnata({
      vigneti: [vigneti[0]],
      vendemmie: [],
      entrate: [vendita()],
      consegne: [],
      economiciRows: rows,
      hasParco: true,
      startIso: '2025-11-11',
      endIso: '2026-11-10'
    });
    expect(yes.byVigneto[0].costi.macchine).toBe(5);
  });
});

describe('buildVignetoAnnata — produzione confine annata', () => {
  it('include 11/11 e 10/11; esclude fuori', () => {
    const built = buildVignetoAnnata({
      vigneti: [vigneti[0]],
      vendemmie: [
        { id: '1', vignetoId: 'v1', data: '2025-11-11', quantitaQli: 10 },
        { id: '2', vignetoId: 'v1', data: '2026-11-10', quantitaQli: 5 },
        { id: '3', vignetoId: 'v1', data: '2025-11-10', quantitaQli: 99 },
        { id: '4', vignetoId: 'v1', data: '2026-11-11', quantitaQli: 99 }
      ],
      entrate: [],
      consegne: [],
      economiciRows: [],
      hasParco: false,
      startIso: '2025-11-11',
      endIso: '2026-11-10',
      includeCosti: false
    });
    expect(built.byVigneto[0].produzioneQ).toBe(15);
  });
});

describe('buildVignetoAnnata — note e avviso', () => {
  it('vendite non collegate contate una volta; avviso senza vendite', () => {
    const built = buildVignetoAnnata({
      vigneti,
      vendemmie: [],
      entrate: [
        vendita({ importo: 100 }),
        { id: 'x1', tipo: 'vendita_prodotto', importo: 50, data: '2025-12-01' },
        { id: 'x2', tipo: 'vendita_prodotto', importo: 25, data: '2025-12-02' }
      ],
      consegne: [],
      economiciRows: [],
      hasParco: false,
      startIso: '2025-11-11',
      endIso: '2026-11-10',
      includeCosti: false
    });
    const note = built.notes.find((n) => /non collegate/i.test(n));
    expect(note).toMatch(/: 2 /);
    expect(note).toMatch(/€ 75/);
    expect(built.meta.nSenzaVendite).toBe(1);
    expect(built.byVigneto.find((r) => r.id === 'v2').avvisoSenzaVendite).toBeTruthy();
  });

  it('senza registro leggibile: nessun avviso senza vendite, ricavi null', () => {
    const built = buildVignetoAnnata({
      vigneti,
      vendemmie: [],
      entrate: [],
      consegne: [],
      entrateDisponibili: false,
      economiciRows: [],
      hasParco: false,
      startIso: '2025-11-11',
      endIso: '2026-11-10',
      includeCosti: false
    });
    expect(built.byVigneto.every((r) => !r.avvisoSenzaVendite)).toBe(true);
    expect(built.notes.some((n) => /non leggibile/i.test(n))).toBe(true);
  });
});

describe('prepareVignetoExportData', () => {
  it('quota in colonne stima; niente somma ricavi+quota', () => {
    const exp = prepareVignetoExportData({
      hasParco: false,
      kpi: { ricaviCerti: 10, quotaStimata: 5, costi: 3, margine: 7 },
      confronto: {},
      byVigneto: [{
        label: 'V1',
        ricaviCerti: 10,
        quotaStimata: 5,
        costi: { totale: 3, manodopera: 3, prodotti: 0, carburante: 0, partial: false },
        margine: 7,
        deltaRicavi: null
      }],
      notes: [],
      annateConfronto: [],
      vendemmieExport: []
    });
    expect(exp.kpi).toHaveProperty('quotaStimataStima');
    expect(exp.kpi).not.toHaveProperty('totaleConStima');
    expect(exp.perVigneto[0]).toHaveProperty('quotaStimataStima');
    expect(JSON.stringify(exp)).not.toMatch(/ricaviPiuQuota/i);
  });
});

describe('chartRicaviBarValue (ritocco Sintesi b)', () => {
  it('null senza vendite, numero con ricavi', () => {
    expect(chartRicaviBarValue(null)).toBeNull();
    expect(chartRicaviBarValue(undefined)).toBeNull();
    expect(chartRicaviBarValue(120)).toBe(120);
  });
});

describe('filtro vigneto solo visualizzazione', () => {
  const baseOpts = {
    vendemmie: [],
    consegne: [],
    hasParco: false,
    startIso: '2025-11-11',
    endIso: '2026-11-10'
  };

  it('due vigneti terreni diversi: filtro su uno → costi/margine uguali al calcolo completo', () => {
    const list = [
      { id: 'v1', varieta: 'A', terrenoId: 't1', superficieEttari: 2 },
      { id: 'v2', varieta: 'B', terrenoId: 't2', superficieEttari: 1 }
    ];
    const rows = [
      {
        terrenoId: 't1',
        statoAnagrafica: 'attribuito',
        famigliaColtura: 'vigneto',
        costoManodopera: 200,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      },
      {
        terrenoId: 't2',
        statoAnagrafica: 'attribuito',
        famigliaColtura: 'vigneto',
        costoManodopera: 80,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      },
      {
        terrenoId: 'tOrfano',
        statoAnagrafica: 'attribuito',
        famigliaColtura: 'vigneto',
        costoManodopera: 40,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      }
    ];
    const entrate = [
      { id: 'e1', tipo: 'vendita_prodotto', importo: 1000, data: '2025-12-01', vignetoId: 'v1' },
      { id: 'e2', tipo: 'vendita_prodotto', importo: 500, data: '2025-12-01', vignetoId: 'v2' }
    ];
    const full = buildVignetoAnnata({
      ...baseOpts,
      vigneti: list,
      entrate,
      economiciRows: rows
    });
    const rowFull = full.byVigneto.find((r) => r.id === 'v1');
    const view = filterByVignetoForView(
      [...full.byVigneto, { id: '__altro__', isAltro: true, costi: full.altro && full.altro.costi }],
      'v1'
    );
    expect(view).toHaveLength(1);
    expect(view[0].id).toBe('v1');
    expect(view[0].costi.totale).toBe(rowFull.costi.totale);
    expect(view[0].margine).toBe(rowFull.margine);
    expect(view[0].costi.totale).toBe(200);
    expect(view[0].margine).toBe(800);
    // calcolo ristretto PRIMA (bug): «Altro» assorbe t2 e il totale area cambia, ma la riga v1 resta ok se terreno non condiviso;
    // il punto critico è il terreno condiviso (test sotto). Qui verifichiamo anche che le note «Altro» spariscono in vista.
    const notesView = filterNotesForVignetoView(full.notes, 'v1');
    expect(notesView.some((n) => /Altri costi vigneto/i.test(n))).toBe(false);
    expect(full.notes.some((n) => /Altri costi vigneto/i.test(n))).toBe(true);
  });

  it('due vigneti stesso terreno: filtro su uno → costi e margine «—» (condivisione dal calcolo completo)', () => {
    const shared = [
      { id: 'va', varieta: 'A', terrenoId: 'tShared', superficieEttari: 1 },
      { id: 'vb', varieta: 'B', terrenoId: 'tShared', superficieEttari: 1 }
    ];
    const rows = [{
      terrenoId: 'tShared',
      statoAnagrafica: 'attribuito',
      famigliaColtura: 'vigneto',
      costoManodopera: 100,
      costoMacchine: 0,
      costoProdotti: 0,
      costoCarburante: 0
    }];
    const entrate = [
      { id: 'e1', tipo: 'vendita_prodotto', importo: 500, data: '2025-12-01', vignetoId: 'va' }
    ];
    const full = buildVignetoAnnata({
      ...baseOpts,
      vigneti: shared,
      entrate,
      economiciRows: rows
    });
    const view = filterByVignetoForView(full.byVigneto, 'va');
    expect(view).toHaveLength(1);
    expect(view[0].costiCondivisi).toBe(true);
    expect(view[0].costi.totale).toBeNull();
    expect(view[0].margine).toBeNull();

    // Bug da evitare: calcolare solo su va farebbe sparire la condivisione
    const only = buildVignetoAnnata({
      ...baseOpts,
      vigneti: [shared[0]],
      entrate,
      economiciRows: rows
    });
    expect(only.byVigneto[0].costiCondivisi).toBe(false);
    expect(only.byVigneto[0].costi.totale).toBe(100);
    expect(only.byVigneto[0].margine).toBe(400);
  });
});

describe('buildVignetoAnnata — ore senza tariffa escluse', () => {
  const baseOpts = {
    vendemmie: [],
    entrate: [],
    consegne: [],
    hasParco: false,
    startIso: '2025-11-11',
    endIso: '2026-11-10',
    includeCosti: true
  };

  it('solo perimetro vigneto: ignora frutteto e totale aziendale 480', () => {
    const rows = [
      {
        terrenoId: 't1',
        statoAnagrafica: 'attribuito',
        famigliaColtura: 'vigneto',
        oreSenzaTariffa: 248,
        costoManodopera: 0,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      },
      {
        terrenoId: 'tFrutta',
        statoAnagrafica: 'attribuito',
        famigliaColtura: 'frutteto',
        oreSenzaTariffa: 232,
        costoManodopera: 0,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      }
    ];
    const built = buildVignetoAnnata({
      ...baseOpts,
      vigneti,
      economiciRows: rows,
      // se passato, non deve prevalere sul perimetro rowsVigneto
      oreSenzaTariffa: 480
    });
    expect(built.totali.oreSenzaTariffa).toBe(248);
    expect(built.meta.oreSenzaTariffa).toBe(248);
    expect(built.notes.some((n) => /248 h senza tariffa escluse/.test(n))).toBe(true);
    expect(built.notes.some((n) => /480/.test(n))).toBe(false);
    expect(built.byVigneto.find((r) => r.id === 'v1').oreSenzaTariffa).toBe(248);
    expect(built.byVigneto.find((r) => r.id === 'v2').oreSenzaTariffa).toBe(0);
  });

  it('filtro singolo: solo ore del terreno del vigneto', () => {
    const rows = [
      {
        terrenoId: 't1',
        statoAnagrafica: 'attribuito',
        famigliaColtura: 'vigneto',
        oreSenzaTariffa: 100,
        costoManodopera: 0,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      },
      {
        terrenoId: 't2',
        statoAnagrafica: 'attribuito',
        famigliaColtura: 'vigneto',
        oreSenzaTariffa: 148,
        costoManodopera: 0,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      }
    ];
    const full = buildVignetoAnnata({
      ...baseOpts,
      vigneti,
      economiciRows: rows
    });
    expect(full.totali.oreSenzaTariffa).toBe(248);

    const view = filterByVignetoForView(full.byVigneto, 'v1');
    const oreView = oreSenzaTariffaForVignetoView(full, 'v1', view);
    expect(oreView).toBe(100);
    const notesView = filterNotesForVignetoView(full.notes, 'v1', { oreSenzaTariffa: oreView });
    expect(notesView.some((n) => /100 h senza tariffa escluse/.test(n))).toBe(true);
    expect(notesView.some((n) => /248 h senza tariffa/.test(n))).toBe(false);
  });

  it('terreno condiviso: ore non attribuite alla riga (come costi «—»), restano nei totali area', () => {
    const shared = [
      { id: 'va', varieta: 'A', terrenoId: 'tShared', superficieEttari: 1 },
      { id: 'vb', varieta: 'B', terrenoId: 'tShared', superficieEttari: 1 }
    ];
    const rows = [{
      terrenoId: 'tShared',
      statoAnagrafica: 'attribuito',
      famigliaColtura: 'vigneto',
      oreSenzaTariffa: 90,
      costoManodopera: 100,
      costoMacchine: 0,
      costoProdotti: 0,
      costoCarburante: 0
    }];
    const full = buildVignetoAnnata({
      ...baseOpts,
      vigneti: shared,
      economiciRows: rows
    });
    expect(full.totali.oreSenzaTariffa).toBe(90);
    expect(full.byVigneto.every((r) => r.oreSenzaTariffa == null)).toBe(true);
    expect(full.byVigneto.every((r) => r.costiCondivisi)).toBe(true);

    const view = filterByVignetoForView(full.byVigneto, 'va');
    const oreView = oreSenzaTariffaForVignetoView(full, 'va', view);
    expect(oreView).toBe(0);
    const notesView = filterNotesForVignetoView(full.notes, 'va', { oreSenzaTariffa: oreView });
    expect(notesView.some((n) => /senza tariffa escluse/i.test(n))).toBe(false);
  });
});

describe('costi vigneto senza impianto in anagrafica', () => {
  it('attribuisce il terreno senza vigneto e non duplica il terreno con impianto', () => {
    const built = buildVignetoAnnata({
      vigneti: [{ id: 'v1', varieta: 'Sangiovese', terrenoId: 't1', superficieEttari: 2 }],
      terreni: [
        { id: 't1', nome: 'Vigna impianto', famigliaColtura: 'vigneto' },
        { id: 't-solo', nome: 'Vigna Est Trebbiano', coltura: 'Trebbiano', famigliaColtura: 'vigneto' }
      ],
      economiciRows: [
        {
          terrenoId: 't1',
          statoAnagrafica: 'attribuito',
          famigliaColtura: 'vigneto',
          costoProdotti: 10,
          costoManodopera: 0,
          costoMacchine: 0,
          costoCarburante: 0
        },
        {
          terrenoId: 't-solo',
          statoAnagrafica: 'senza_anagrafica',
          famigliaColtura: 'vigneto',
          costoProdotti: 124.7,
          costoManodopera: 0,
          costoMacchine: 0,
          costoCarburante: 0
        }
      ],
      startIso: '2026-01-01',
      endIso: '2026-12-31',
      vendemmie: [],
      entrate: [],
      consegne: []
    });
    const solo = built.byVigneto.find((r) => r.terrenoId === 't-solo');
    const imp = built.byVigneto.find((r) => r.id === 'v1');
    expect(solo.label).toBe('Vigna Est Trebbiano');
    expect(solo.costi.totale).toBe(124.7);
    expect(imp.costi.totale).toBe(10);
    expect(built.totali.costi).toBe(134.7);
  });

  it('terreno cliente e terreno seminativo restano fuori dal report vigneto', () => {
    const built = buildVignetoAnnata({
      vigneti: [],
      terreni: [
        { id: 'tc', nome: 'Cliente', famigliaColtura: 'vigneto', clienteId: 'cli-1' },
        { id: 'ts', nome: 'Grano', famigliaColtura: 'seminativo' }
      ],
      economiciRows: [
        {
          terrenoId: 'tc',
          statoAnagrafica: 'senza_anagrafica',
          famigliaColtura: 'vigneto',
          costoProdotti: 40,
          costoManodopera: 0,
          costoMacchine: 0,
          costoCarburante: 0
        },
        {
          terrenoId: 'ts',
          statoAnagrafica: 'attribuito',
          famigliaColtura: 'seminativo',
          costoProdotti: 15,
          costoManodopera: 0,
          costoMacchine: 0,
          costoCarburante: 0
        }
      ],
      startIso: '2026-01-01',
      endIso: '2026-12-31',
      vendemmie: [],
      entrate: [],
      consegne: []
    });
    expect(built.byVigneto).toHaveLength(0);
    expect(built.totali.costi == null || built.totali.costi === 0).toBe(true);
  });
});

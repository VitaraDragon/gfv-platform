/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  aggregaMacchinePiuUtilizzate,
  aggregaOreMacchinaVsLavoratore,
  aggregaOreMacchinePerMese,
  aggregaOreMacchineTotali,
  collectOreValidateFiltrate,
  lineeSessioneDaOreEDiario,
  lavoroMatchesTerrenoTipo,
  oraMatchesPeriodo,
  rigaHaMezzoMacchina
} from '../core/js/statistiche-macchine-aggregazioni.js';
import { oreSessioneMacchinaFromLines } from '../modules/report/services/report-macchine-aggregate.js';
import {
  bumpOreMacchinaPerMezzo,
  resolveMezzoOreMacchina
} from '../modules/report/services/report-macchine-shared.js';
import {
  invalidateStatisticheMacchineCache,
  loadStatisticheMacchine,
  loadStatisticheMacchineSnapshot
} from '../core/js/statistiche-controller.js';

afterEach(() => {
  invalidateStatisticheMacchineCache();
  vi.restoreAllMocks();
  if (typeof document !== 'undefined' && document.body) {
    document.body.innerHTML = '';
  }
});

describe('statistiche-macchine filtri ora.data', () => {
  test('lavoro dataInizio gennaio + ore validate marzo: filtro marzo le include, gennaio no', () => {
    const lavoro = {
      dataInizio: new Date(2026, 0, 10),
      terrenoId: 't1',
      tipoLavoro: 'potatura'
    };
    const oraMarzo = { data: new Date(2026, 2, 15), oreMacchina: 103.5, stato: 'validate' };
    const oraGennaio = { data: new Date(2026, 0, 12), oreMacchina: 8, stato: 'validate' };

    const bundle = {
      oreByLavoroId: new Map([
        ['L1', {
          lavoroData: lavoro,
          oreDocs: [
            { data: () => oraMarzo },
            { data: () => oraGennaio }
          ]
        }]
      ])
    };

    const marzo = collectOreValidateFiltrate(bundle, { dataDa: '2026-03-01', dataA: '2026-03-31' });
    expect(marzo).toHaveLength(1);
    expect(marzo[0].ora.oreMacchina).toBe(103.5);

    const gennaio = collectOreValidateFiltrate(bundle, { dataDa: '2026-01-01', dataA: '2026-01-31' });
    expect(gennaio).toHaveLength(1);
    expect(gennaio[0].ora.oreMacchina).toBe(8);
  });

  test('terrenoId / tipoLavoro escludono lavori fuori filtro', () => {
    const lavoroOk = { terrenoId: 't1', tipoLavoro: 'potatura' };
    const lavoroNo = { terrenoId: 't2', tipoLavoro: 'potatura' };
    const ora = { data: new Date(2026, 2, 10), oreMacchina: 5, stato: 'validate' };

    expect(lavoroMatchesTerrenoTipo(lavoroOk, { terrenoId: 't1', tipoLavoro: 'potatura' })).toBe(true);
    expect(lavoroMatchesTerrenoTipo(lavoroNo, { terrenoId: 't1' })).toBe(false);
    expect(lavoroMatchesTerrenoTipo(lavoroOk, { tipoLavoro: 'aratura' })).toBe(false);

    const bundle = {
      oreByLavoroId: new Map([
        ['A', { lavoroData: lavoroOk, oreDocs: [{ data: () => ora }] }],
        ['B', { lavoroData: lavoroNo, oreDocs: [{ data: () => ora }] }]
      ])
    };
    const rows = collectOreValidateFiltrate(bundle, { terrenoId: 't1', tipoLavoro: 'potatura' });
    expect(rows).toHaveLength(1);
    expect(rows[0].lavoroId).toBe('A');
  });

  test('dataInizio assente / invalido su un lavoro non azzera il resto (filtro su ora.data)', () => {
    const bundle = {
      oreByLavoroId: new Map([
        ['bad', {
          lavoroData: { dataInizio: 'not-a-date', terrenoId: 't1' },
          oreDocs: [{ data: () => ({ data: new Date(2026, 2, 5), oreMacchina: 2, stato: 'validate' }) }]
        }],
        ['good', {
          lavoroData: { dataInizio: null, terrenoId: 't1' },
          oreDocs: [{ data: () => ({ data: new Date(2026, 2, 6), oreMacchina: 7, stato: 'validate' }) }]
        }],
        ['invalid-ora', {
          lavoroData: { terrenoId: 't1' },
          oreDocs: [{ data: () => ({ data: null, oreMacchina: 99, stato: 'validate' }) }]
        }],
        ['da-val', {
          lavoroData: { terrenoId: 't1' },
          oreDocs: [{ data: () => ({ data: new Date(2026, 2, 7), oreMacchina: 50, stato: 'da_validare' }) }]
        }]
      ])
    };
    const rows = collectOreValidateFiltrate(bundle, { dataDa: '2026-03-01', dataA: '2026-03-31' });
    expect(rows.map((r) => r.ora.oreMacchina).sort()).toEqual([2, 7]);
    expect(oraMatchesPeriodo({ data: null }, { dataDa: '2026-03-01' })).toBe(false);
  });

  test('senza terreno aziendale o annullato: fuori; lavoro aziendale senza dataInizio: dentro', () => {
    const terrenoById = new Map([['t1', { id: 't1', nome: 'Campo' }]]);
    const bundle = {
      oreByLavoroId: new Map([
        ['ok', {
          lavoroData: { terrenoId: 't1', dataInizio: null },
          oreDocs: [{ data: () => ({ data: new Date(2026, 2, 10), oreMacchina: 3.5, stato: 'validate' }) }]
        }],
        ['no-terreno', {
          lavoroData: { terrenoId: 'ghost' },
          oreDocs: [{ data: () => ({ data: new Date(2026, 2, 10), oreMacchina: 9, stato: 'validate' }) }]
        }],
        ['ann', {
          lavoroData: { terrenoId: 't1', stato: 'annullato' },
          oreDocs: [{ data: () => ({ data: new Date(2026, 2, 10), oreMacchina: 4, stato: 'validate' }) }]
        }]
      ])
    };
    const rows = collectOreValidateFiltrate(bundle, { dataDa: '2026-01-01', dataA: '2026-12-31' }, terrenoById);
    expect(rows).toHaveLength(1);
    expect(rows[0].ora.oreMacchina).toBe(3.5);
  });
});

describe('statistiche-macchine ciambella vs KPI', () => {
  test('Diario 26h nette / 0 macchina + Manodopera 103.5h macchina → entrambi > 0, ordine label', () => {
    const attivita = [
      { oreNette: 26, oreMacchina: 0 }
    ];
    const oreRows = [
      { ora: { oreNette: 4, oreMacchina: 103.5, macchinaId: 'm1' } }
    ];
    const vs = aggregaOreMacchinaVsLavoratore(attivita, oreRows);
    expect(vs.oreMacchina).toBe(103.5);
    expect(vs.oreLavoratore).toBe(30);
    expect(vs.oreMacchina).toBeGreaterThan(0);
    expect(vs.oreLavoratore).toBeGreaterThan(0);

    const labels = ['Ore Lavoratore', 'Ore Macchina'];
    const values = [vs.oreLavoratore, vs.oreMacchina];
    expect(labels[0]).toBe('Ore Lavoratore');
    expect(labels[1]).toBe('Ore Macchina');
    expect(values[0]).toBe(30);
    expect(values[1]).toBe(103.5);

    expect(aggregaOreMacchineTotali(attivita, oreRows)).toBe(103.5);
  });

  test('Diario con lavoroId non raddoppia oreMacchina già in ore validate; CT escluso', () => {
    const attivita = [
      { lavoroId: 'L1', oreMacchina: 5, oreNette: 5, data: '2026-03-10', terrenoId: 't1', tipoLavoro: 'potatura', macchinaId: 'm1' },
      { oreMacchina: 2, oreNette: 2, data: '2026-03-11', terrenoId: 't1', tipoLavoro: 'potatura', macchinaId: 'm1' }, // Diario puro
      { oreMacchina: 5, oreNette: 5, data: '2026-03-10', terrenoId: 't1', tipoLavoro: 'potatura', macchinaId: 'm1' }, // gemello validate
      { clienteId: 'cli', oreMacchina: 9, oreNette: 9, data: '2026-03-12', macchinaId: 'm1' } // CT
    ];
    const bundle = {
      oreByLavoroId: new Map([
        ['L1', {
          lavoroData: { terrenoId: 't1', tipoLavoro: 'potatura' },
          oreDocs: [{ data: () => ({ data: new Date(2026, 2, 10), oreMacchina: 5, stato: 'validate', macchinaId: 'm1' }) }]
        }],
        ['CT1', {
          lavoroData: { terrenoId: 't-ct', tipoLavoro: 'aratura', clienteId: 'cli-1' },
          oreDocs: [{ data: () => ({ data: new Date(2026, 2, 12), oreMacchina: 20, stato: 'validate', macchinaId: 'm1' }) }]
        }]
      ])
    };
    const oreRows = collectOreValidateFiltrate(bundle, { dataDa: '2026-03-01', dataA: '2026-03-31' });
    expect(oreRows).toHaveLength(1);
    expect(oreRows[0].lavoroId).toBe('L1');

    // 5 (validate L1) + 2 (Diario puro 11/03) = 7; gemello 10/03 escluso; non +9/+20 CT
    expect(aggregaOreMacchineTotali(attivita, oreRows)).toBe(7);
  });

  test('anti-doppio: Diario stesso giorno/terreno ma ore diverse (sessione genuina) non scartato', () => {
    const attivita = [
      { oreMacchina: 3, oreNette: 3, data: '2026-03-10', terrenoId: 't1', tipoLavoro: 'potatura', macchinaId: 'm2' }
    ];
    const oreRows = [
      {
        lavoro: { terrenoId: 't1', tipoLavoro: 'potatura' },
        ora: { data: new Date(2026, 2, 10), oreMacchina: 5, stato: 'validate', macchinaId: 'm1' }
      }
    ];
    // 5 validate + 3 Diario diverso = 8 (non scarta il 3)
    expect(aggregaOreMacchineTotali(attivita, oreRows)).toBe(8);
  });

  test('scarto 77.5h: ore senza mezzo contate da Stats vecchia, escluse da Report → totale condiviso = 23', () => {
    // Riproduce Uso Reale 2026: Stats 100.5 vs Report card 23 (gap +77.5)
    const oreConMezzo = [
      {
        lavoroId: 'L-sess',
        lavoro: { terrenoId: 't1' },
        ora: {
          id: 'o1',
          data: new Date(2026, 2, 10),
          oreMacchina: 10,
          stato: 'validate',
          macchinaId: 'trattore',
          attrezzoId: 'trincia'
        }
      },
      {
        lavoroId: 'L-solo',
        lavoro: { terrenoId: 't1' },
        ora: {
          id: 'o2',
          data: new Date(2026, 3, 1),
          oreMacchina: 8,
          stato: 'validate',
          macchinaId: 'trattore'
        }
      },
      {
        lavoroId: 'L-a',
        lavoro: { terrenoId: 't1' },
        ora: {
          id: 'o3',
          data: new Date(2026, 4, 1),
          oreMacchina: 5,
          stato: 'validate',
          macchinaId: 'erpice'
        }
      }
    ];
    const oreSenzaMezzo = [
      {
        lavoroId: 'L-ghost',
        lavoro: { terrenoId: 't1' },
        ora: {
          id: 'og1',
          data: new Date(2026, 1, 10),
          oreMacchina: 40,
          stato: 'validate'
          // niente macchinaId/attrezzoId
        }
      },
      {
        lavoroId: 'L-ghost2',
        lavoro: { terrenoId: 't1' },
        ora: {
          id: 'og2',
          data: new Date(2026, 5, 1),
          oreMacchina: 37.5,
          stato: 'validate'
        }
      }
    ];
    const oreRows = [...oreConMezzo, ...oreSenzaMezzo];
    const attivita = [];

    // Totale grezzo (vecchia Stats): 10+8+5+40+37.5 = 100.5
    const grezzo = oreRows.reduce((s, r) => s + (Number(r.ora.oreMacchina) || 0), 0);
    expect(grezzo).toBe(100.5);
    expect(grezzo - 23).toBe(77.5);

    // Senza mezzo → fuori perimetro Report
    expect(rigaHaMezzoMacchina(oreSenzaMezzo[0].ora)).toBe(false);
    expect(rigaHaMezzoMacchina(oreConMezzo[0].ora)).toBe(true);

    // Totale condiviso Stats = Report card (sessioni con mezzo, una volta)
    expect(aggregaOreMacchineTotali(attivita, oreRows)).toBe(23);

    // Linee Report-like: trattore+trincia stessa sessione → 2 linee, totale sessione 10
    const reportLines = [
      { macchinaId: 'trattore', ore: 10, sessionId: 'ora:L-sess:o1' },
      { macchinaId: 'trincia', ore: 10, sessionId: 'ora:L-sess:o1' },
      { macchinaId: 'trattore', ore: 8, sessionId: 'ora:L-solo:o2' },
      { macchinaId: 'erpice', ore: 5, sessionId: 'ora:L-a:o3' }
    ];
    expect(oreSessioneMacchinaFromLines(reportLines)).toBe(23);
    expect(aggregaOreMacchineTotali(attivita, oreRows)).toBe(oreSessioneMacchinaFromLines(reportLines));

    // Per mezzo resta 10+10 sulla sessione trattore+trincia
    const top = aggregaMacchinePiuUtilizzate(attivita, oreRows, [
      { id: 'trattore', nome: 'Trattore' },
      { id: 'trincia', nome: 'Trincia' },
      { id: 'erpice', nome: 'Erpice' }
    ], 12);
    expect(top.find((m) => m.macchinaId === 'trattore')?.ore).toBe(18); // 10+8
    expect(top.find((m) => m.macchinaId === 'trincia')?.ore).toBe(10);
    expect(top.find((m) => m.macchinaId === 'erpice')?.ore).toBe(5);

    // lineeSessione → stessa funzione del Report
    const sessionLines = lineeSessioneDaOreEDiario(oreRows, attivita);
    expect(oreSessioneMacchinaFromLines(sessionLines)).toBe(23);
  });

  test('10h trattore+trincia: totale sessione 10; per mezzo 10+10; Stats = Report sul totale', () => {
    const oreRows = [
      {
        lavoro: { terrenoId: 't1' },
        ora: {
          data: new Date(2026, 2, 10),
          oreMacchina: 10,
          stato: 'validate',
          macchinaId: 'trattore',
          attrezzoId: 'trincia'
        }
      }
    ];
    // Totale = ore di sessione una volta
    expect(aggregaOreMacchineTotali([], oreRows)).toBe(10);
    const top = aggregaMacchinePiuUtilizzate([], oreRows, [
      { id: 'trattore', nome: 'Trattore', tipoMacchina: 'trattore' },
      { id: 'trincia', nome: 'Trincia', tipoMacchina: 'attrezzo' }
    ], 12);
    expect(top.find((m) => m.macchinaId === 'trattore')?.ore).toBe(10);
    expect(top.find((m) => m.macchinaId === 'trincia')?.ore).toBe(10);
    const lines = [
      { macchinaId: 'trattore', ore: 10, sessionId: 'ora:L1:o1', lavoroId: 'L1', dataIso: '2026-03-10' },
      { macchinaId: 'trincia', ore: 10, sessionId: 'ora:L1:o1', lavoroId: 'L1', dataIso: '2026-03-10' }
    ];
    expect(oreSessioneMacchinaFromLines(lines)).toBe(10);
    expect(aggregaOreMacchineTotali([], oreRows)).toBe(oreSessioneMacchinaFromLines(lines));
  });

  test('mese da calendario locale, non UTC toISOString', () => {
    // 1 marzo 2026 00:30 locale → ISO locale 2026-03-01; toISOString può slittare a febbraio in TZ positive
    const ora = { data: new Date(2026, 2, 1, 0, 30), oreMacchina: 3, macchinaId: 'm1' };
    const mesi = aggregaOreMacchinePerMese([], [{ ora }]);
    expect(mesi).toEqual([{ mese: '2026-03', ore: 3 }]);
  });

  test('ore senza mezzo: fuori totale/mensile; Diario con mezzo diverso non scartato', () => {
    const oreRows = [
      {
        lavoro: { terrenoId: 't1', tipoLavoro: 'potatura' },
        ora: { data: new Date(2026, 2, 10), oreMacchina: 50, stato: 'validate' } // no mezzo
      }
    ];
    expect(aggregaOreMacchineTotali([], oreRows)).toBe(0);
    expect(aggregaOreMacchinePerMese([], oreRows)).toEqual([]);
    const diario = [
      {
        id: 'd1',
        oreMacchina: 4,
        data: '2026-03-12',
        terrenoId: 't1',
        tipoLavoro: 'potatura',
        macchinaId: 'm1'
      }
    ];
    expect(aggregaOreMacchineTotali(diario, oreRows)).toBe(4);
  });

  test('eredità mezzo dal lavoro: operaio=operatore → totale 10, per mezzo 10+10; Stats=Report', () => {
    const lavoro = {
      terrenoId: 't1',
      operatoreMacchinaId: 'op1',
      macchinaId: 'trattore',
      attrezzoId: 'trincia'
    };
    const oreRows = [
      {
        lavoroId: 'L1',
        lavoro,
        ora: {
          id: 'o1',
          operaioId: 'op1',
          data: new Date(2026, 2, 10),
          oreMacchina: 10,
          stato: 'validate'
          // niente macchinaId/attrezzoId sulla riga
        }
      }
    ];
    expect(resolveMezzoOreMacchina(oreRows[0].ora, lavoro)).toEqual({
      macchinaId: 'trattore',
      attrezzoId: 'trincia'
    });
    expect(aggregaOreMacchineTotali([], oreRows)).toBe(10);

    const top = aggregaMacchinePiuUtilizzate([], oreRows, [
      { id: 'trattore', nome: 'Trattore' },
      { id: 'trincia', nome: 'Trincia' }
    ], 12);
    expect(top.find((m) => m.macchinaId === 'trattore')?.ore).toBe(10);
    expect(top.find((m) => m.macchinaId === 'trincia')?.ore).toBe(10);

    /** @type {Record<string, number>} */
    const reportMap = {};
    bumpOreMacchinaPerMezzo(reportMap, oreRows[0].ora, lavoro);
    expect(reportMap).toEqual({ trattore: 10, trincia: 10 });
    const reportLines = [
      { macchinaId: 'trattore', ore: 10, sessionId: 'ora:L1:o1' },
      { macchinaId: 'trincia', ore: 10, sessionId: 'ora:L1:o1' }
    ];
    expect(oreSessioneMacchinaFromLines(reportLines)).toBe(10);
    expect(aggregaOreMacchineTotali([], oreRows)).toBe(oreSessioneMacchinaFromLines(reportLines));
    expect(aggregaOreMacchinePerMese([], oreRows)).toEqual([{ mese: '2026-03', ore: 10 }]);
  });

  test('eredità mezzo: operaio ≠ operatore → 0 (come mezzoDaLavoroInValidazione)', () => {
    const lavoro = {
      terrenoId: 't1',
      operatoreMacchinaId: 'op1',
      macchinaId: 'trattore',
      attrezzoId: 'trincia'
    };
    const oreRows = [
      {
        lavoroId: 'L1',
        lavoro,
        ora: {
          id: 'o1',
          operaioId: 'op-altro',
          data: new Date(2026, 2, 10),
          oreMacchina: 10,
          stato: 'validate'
        }
      }
    ];
    expect(rigaHaMezzoMacchina(oreRows[0].ora, lavoro)).toBe(false);
    expect(aggregaOreMacchineTotali([], oreRows)).toBe(0);
    expect(aggregaMacchinePiuUtilizzate([], oreRows, [
      { id: 'trattore', nome: 'Trattore' }
    ], 12)).toEqual([]);
  });

  test('Diario senza mezzo → 0; 10h già con id sulla riga restano 10 / 10+10', () => {
    expect(aggregaOreMacchineTotali([
      { oreMacchina: 8, oreNette: 8, data: '2026-03-10', terrenoId: 't1', tipoLavoro: 'x' }
    ], [])).toBe(0);

    const oreRows = [
      {
        lavoroId: 'L1',
        lavoro: { terrenoId: 't1' },
        ora: {
          id: 'o1',
          data: new Date(2026, 2, 10),
          oreMacchina: 10,
          stato: 'validate',
          macchinaId: 'trattore',
          attrezzoId: 'trincia'
        }
      }
    ];
    expect(aggregaOreMacchineTotali([], oreRows)).toBe(10);
    const top = aggregaMacchinePiuUtilizzate([], oreRows, [
      { id: 'trattore', nome: 'T' },
      { id: 'trincia', nome: 'A' }
    ], 12);
    expect(top.find((m) => m.macchinaId === 'trattore')?.ore).toBe(10);
    expect(top.find((m) => m.macchinaId === 'trincia')?.ore).toBe(10);
  });
});

describe('statistiche-macchine letture snapshot', () => {
  function makeDeps(lavoriCount) {
    const getDocsCalls = [];
    const lavoriDocs = Array.from({ length: lavoriCount }, (_, i) => ({
      id: `L${i}`,
      data: () => ({ terrenoId: 't1', tipoLavoro: 'potatura', dataInizio: new Date(2026, 0, 1) })
    }));

    const deps = {
      db: {},
      collection: (...args) => ({ path: args.join('/') }),
      query: (ref) => ref,
      where: () => ({}),
      doc: (...args) => ({ path: args.join('/') }),
      getDoc: async (ref) => {
        if (String(ref.path || '').includes('tenants/') && !String(ref.path).includes('/terreni')) {
          return {
            exists: () => true,
            data: () => ({ modules: ['manodopera', 'parco-macchine'] })
          };
        }
        return { exists: () => false, data: () => ({}) };
      },
      getDocs: async (ref) => {
        getDocsCalls.push(ref);
        const path = String(ref.path || '');
        if (path.endsWith('/lavori') || path.includes('/lavori') && !path.includes('oreOperai')) {
          return { docs: lavoriDocs };
        }
        if (path.includes('oreOperai')) {
          return {
            docs: [{
              id: 'o1',
              data: () => ({
                data: new Date(2026, 2, 10),
                oreMacchina: 1,
                oreNette: 1,
                stato: 'validate'
              })
            }]
          };
        }
        if (path.includes('terreni')) {
          return {
            docs: [{ id: 't1', data: () => ({ nome: 'Campo A' }) }]
          };
        }
        return { docs: [] };
      }
    };

    return { deps, getDocsCalls, lavoriCount };
  }

  test('un solo carico lavori e N oreOperai in parallelo; secondo load stessi filtri da cache', async () => {
    const { deps, getDocsCalls } = makeDeps(5);
    const getAllAttivita = vi.fn(async () => []);

    const first = await loadStatisticheMacchineSnapshot(
      { dataDa: '2026-03-01', dataA: '2026-03-31' },
      true,
      'tenant-1',
      getAllAttivita,
      deps
    );
    expect(first.fetchStats.fromCache).toBe(false);
    expect(first.fetchStats.lavoriReads).toBe(1);
    expect(first.fetchStats.oreOperaiReads).toBe(5);

    const lavoriGets = getDocsCalls.filter((r) => {
      const p = String(r.path || '');
      return p.includes('lavori') && !p.includes('oreOperai');
    });
    const oreGets = getDocsCalls.filter((r) => String(r.path || '').includes('oreOperai'));
    expect(lavoriGets.length).toBe(1);
    expect(oreGets.length).toBe(5);
    // non 4N (20): una sola passata
    expect(oreGets.length).toBeLessThan(20);

    const callsAfterFirst = getDocsCalls.length;
    const second = await loadStatisticheMacchineSnapshot(
      { dataDa: '2026-03-01', dataA: '2026-03-31' },
      true,
      'tenant-1',
      getAllAttivita,
      deps
    );
    expect(second.fetchStats.fromCache).toBe(true);
    expect(getDocsCalls.length).toBe(callsAfterFirst);
    expect(getAllAttivita).toHaveBeenCalledTimes(1);
  });
});

describe('statistiche-macchine difesa UI', () => {
  test('updateChart che lancia non blocca KPI; mostra Caricamento… prima del valore', async () => {
    document.body.innerHTML = `
      <div id="metric-ore-macchine-totali">-</div>
      <div id="metric-macchine-utilizzate">-</div>
      <div id="metric-utilizzo-medio">-</div>
      <div id="metric-manutenzioni-scadenza">-</div>
      <div class="chart-card"><div class="chart-container"><canvas id="chart-top-macchine"></canvas></div></div>
      <div class="chart-card"><div class="chart-container"><canvas id="chart-ore-macchina-terreno"></canvas></div></div>
      <div class="chart-card"><div class="chart-container"><canvas id="chart-ore-macchina-vs-lavoratore"></canvas></div></div>
      <div class="chart-card"><div class="chart-container"><canvas id="chart-ore-macchine-mese"></canvas></div></div>
    `;

    const loadingSeen = [];
    const oreEl = document.getElementById('metric-ore-macchine-totali');
    const origDesc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(oreEl), 'textContent')
      || Object.getOwnPropertyDescriptor(oreEl, 'textContent');
    Object.defineProperty(oreEl, 'textContent', {
      configurable: true,
      get() {
        return this._tc;
      },
      set(v) {
        this._tc = v;
        loadingSeen.push(v);
      }
    });

    const deps = {
      db: null
    };

    await loadStatisticheMacchine(
      {},
      true,
      't1',
      [{ id: 'm1', stato: 'attivo' }],
      deps,
      {
        getAllAttivita: async () => [{ oreMacchina: 2, oreNette: 1, macchinaId: 'm1', terrenoId: 't1', data: '2026-03-10' }],
        getManutenzioniInScadenza: async () => 0,
        updateChartTopMacchine: () => {
          throw new Error('boom-chart');
        },
        updateChartOreMacchinaTerreno: () => {},
        updateChartOreMacchinaVsLavoratore: () => {},
        updateChartOreMacchineMese: () => {}
      },
      { formatOre: (n) => `${n}h` }
    );

    expect(loadingSeen[0]).toBe('Caricamento…');
    expect(oreEl.textContent).toBe('2h');
    expect(document.getElementById('metric-macchine-utilizzate').textContent).not.toBe('Caricamento…');
    expect(document.querySelector('#chart-top-macchine') || document.querySelector('.chart-container')).toBeTruthy();
    const topContainer = document.querySelector('#chart-top-macchine')?.closest('.chart-card')?.querySelector('.chart-container')
      || document.querySelectorAll('.chart-container')[0];
    expect(topContainer.innerHTML).toContain('Errore caricamento grafico');

    if (origDesc) {
      Object.defineProperty(oreEl, 'textContent', origDesc);
    }
  });
});

/**
 * Punto F PR2: ore senza tariffa filtrate dal periodo (campagna + Intervallo a cavallo d'anno)
 * a livello labour-ore + assemble Vigneto/Terreni.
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

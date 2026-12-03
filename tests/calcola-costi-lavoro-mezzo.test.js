/** @vitest-environment jsdom */
/**
 * Perimetro macchine di calcolaCostiLavoro / Compensi allineato a Economici:
 * riga ore senza macchinaId/attrezzoId → eredità dal lavoro se operaio = operatore.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const state = vi.hoisted(() => ({
  ore: [],
  attivita: [],
  hasManodopera: true,
  hasParcoMacchine: true,
  /** @type {Record<string, object>} */
  macchine: {}
}));

vi.mock('../core/services/firebase-service.js', () => {
  const makeSnap = (rows) => ({
    forEach: (fn) => rows.forEach((r, i) => fn({ data: () => r }, i)),
    docs: rows.map((r) => ({ data: () => r }))
  });
  return {
    getDb: () => ({ fake: true }),
    getDocumentData: vi.fn(async () => ({ tipoOperaio: 'operaio_semplice' })),
    getCollectionData: vi.fn(async () => []),
    createDocument: vi.fn(),
    updateDocument: vi.fn(),
    deleteDocument: vi.fn(),
    dateToTimestamp: (d) => d,
    timestampToDate: (d) => d,
    collection: (_db, path) => ({ path }),
    doc: vi.fn(),
    where: (field, op, value) => ({ field, op, value }),
    query: (ref, ...conds) => ({ ref, conds }),
    getDocs: vi.fn(async (q) =>
      q.ref.path.endsWith('/oreOperai') ? makeSnap(state.ore) : makeSnap(state.attivita)
    )
  };
});
vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: () => 'tenant-1',
  hasModuleAccess: vi.fn(async (m) => {
    if (m === 'manodopera') return state.hasManodopera;
    if (m === 'parcoMacchine') return state.hasParcoMacchine;
    return false;
  })
}));
vi.mock('../core/services/calcolo-compensi-service.js', () => ({
  getTariffaOperaio: vi.fn(async () => 10),
  getTariffaProprietario: vi.fn(async () => 10)
}));
vi.mock('../core/services/lavori-service.js', () => ({ getAllLavori: vi.fn(), getLavoro: vi.fn() }));
vi.mock('../modules/vigneto/services/vigneti-service.js', () => ({
  getVigneto: vi.fn(),
  updateVigneto: vi.fn(),
  getVignetiByTerreno: vi.fn()
}));
vi.mock('../modules/frutteto/services/frutteti-service.js', () => ({
  getFrutteto: vi.fn(),
  updateFrutteto: vi.fn(),
  getAllFrutteti: vi.fn()
}));
vi.mock('../modules/parco-macchine/services/macchine-service.js', () => ({
  getMacchina: vi.fn(async (id) => state.macchine[id] || null)
}));

import { calcolaCostiLavoro as costiVigneto } from '../modules/vigneto/services/lavori-vigneto-service.js';
import { calcolaCostiLavoro as costiFrutteto } from '../modules/frutteto/services/lavori-frutteto-service.js';
import { listMacchineSenzaTariffaIds } from '../modules/report/services/report-economici-aggregate.js';
import {
  bumpOreMacchinaPerMezzo,
  costoOreMacchinaConVoce,
  resolveMezzoOreMacchina
} from '../modules/report/services/report-macchine-shared.js';
import { costoOreMacchinaAllaData } from '../core/services/tariffa-macchina.js';

beforeEach(() => {
  state.ore = [];
  state.attivita = [];
  state.hasManodopera = true;
  state.hasParcoMacchine = true;
  state.macchine = {};
});

const lavoroTrattoreAttrezzo = {
  id: 'lav1',
  macchinaId: 'trattore',
  attrezzoId: 'erpice',
  operatoreMacchinaId: 'op1'
};

describe('calcolaCostiLavoro – eredità mezzo come Economici', () => {
  it('vigneto: ore senza id mezzo, tariffa assente → costo 0 e entrambi in listMacchineSenzaTariffaIds', async () => {
    state.macchine = {
      trattore: { id: 'trattore', costoOra: null, stato: 'disponibile' },
      erpice: { id: 'erpice', costoOra: null, stato: 'disponibile' },
      dismessa: { id: 'dismessa', costoOra: null, stato: 'dismesso' }
    };
    state.ore = [
      {
        operaioId: 'op1',
        oreNette: 1,
        oreMacchina: 5.5,
        stato: 'validate',
        data: '2026-06-01'
        // niente macchinaId/attrezzoId sulla riga
      },
      {
        operaioId: 'op1',
        oreNette: 0,
        oreMacchina: 0,
        macchinaId: 'dismessa',
        stato: 'validate',
        data: '2026-06-01'
      }
    ];

    const out = await costiVigneto('lav1', lavoroTrattoreAttrezzo);
    expect(out.costoMacchine).toBe(0);
    const ids = listMacchineSenzaTariffaIds(out.vociMacchineIncomplete || []);
    expect(ids.sort()).toEqual(['erpice', 'trattore']);
    expect(ids).not.toContain('dismessa');
  });

  it('frutteto: stesso caso eredità → entrambi gli id senza tariffa', async () => {
    state.macchine = {
      trattore: { id: 'trattore', costoOra: null, stato: 'disponibile' },
      erpice: { id: 'erpice', costoOra: null, stato: 'disponibile' }
    };
    state.ore = [
      {
        operaioId: 'op1',
        oreNette: 1,
        oreMacchina: 5.5,
        stato: 'validate',
        data: '2026-06-01'
      }
    ];

    const out = await costiFrutteto('lav1', lavoroTrattoreAttrezzo);
    expect(out.costoMacchine).toBe(0);
    expect(listMacchineSenzaTariffaIds(out.vociMacchineIncomplete || []).sort()).toEqual([
      'erpice',
      'trattore'
    ]);
  });

  it('con tariffa nota: costo tratta + attrezzo = bumpOre + costoOreMacchinaAllaData', async () => {
    state.macchine = {
      trattore: { id: 'trattore', costoOra: 40, stato: 'disponibile' },
      erpice: { id: 'erpice', costoOra: 10, stato: 'disponibile' }
    };
    state.ore = [
      {
        operaioId: 'op1',
        oreNette: 1,
        oreMacchina: 5.5,
        stato: 'validate',
        data: '2026-06-01'
      }
    ];

    const out = await costiVigneto('lav1', lavoroTrattoreAttrezzo);

    /** @type {Record<string, number>} */
    const map = {};
    bumpOreMacchinaPerMezzo(map, state.ore[0], lavoroTrattoreAttrezzo);
    expect(map).toEqual({ trattore: 5.5, erpice: 5.5 });

    const expected =
      costoOreMacchinaAllaData(state.macchine.trattore, 5.5, '2026-06-01') +
      costoOreMacchinaAllaData(state.macchine.erpice, 5.5, '2026-06-01');
    expect(out.costoMacchine).toBe(expected);
    expect(listMacchineSenzaTariffaIds(out.vociMacchineIncomplete || [])).toEqual([]);
  });
});

describe('calcolaCostiLavoro – filtro periodo ora.data (Statistiche/Economici)', () => {
  it('conta solo ore validate con ora.data nel range; esclude da_validare e fuori anno', async () => {
    state.macchine = {
      trattore: { id: 'trattore', costoOra: 40, stato: 'disponibile' },
      erpice: { id: 'erpice', costoOra: 10, stato: 'disponibile' }
    };
    state.ore = [
      {
        operaioId: 'op1',
        oreNette: 2,
        oreMacchina: 2,
        stato: 'validate',
        data: '2026-03-10'
      },
      {
        operaioId: 'op1',
        oreNette: 8,
        oreMacchina: 8,
        stato: 'da_validare',
        data: '2026-03-11'
      },
      {
        operaioId: 'op1',
        oreNette: 5,
        oreMacchina: 5,
        stato: 'validate',
        data: '2025-12-20'
      }
    ];

    const out = await costiVigneto('lav1', lavoroTrattoreAttrezzo, {
      dataDa: '2026-01-01',
      dataA: '2026-12-31'
    });
    expect(out.oreValidate).toBe(2);
    expect(out.costoManodopera).toBe(20); // 2h × 10
    expect(out.dateOreValidate).toEqual(['2026-03-10']);
    const expectedMac =
      costoOreMacchinaAllaData(state.macchine.trattore, 2, '2026-03-10') +
      costoOreMacchinaAllaData(state.macchine.erpice, 2, '2026-03-10');
    expect(out.costoMacchine).toBe(expectedMac);
  });

  it('tariffa assente nel periodo → costo macchine 0 e voci in listMacchineSenzaTariffaIds', async () => {
    state.macchine = {
      trattore: { id: 'trattore', costoOra: null, stato: 'disponibile' },
      erpice: { id: 'erpice', costoOra: null, stato: 'disponibile' }
    };
    state.ore = [
      {
        operaioId: 'op1',
        oreNette: 1,
        oreMacchina: 3,
        stato: 'validate',
        data: '2026-06-01'
      }
    ];
    const out = await costiVigneto('lav1', lavoroTrattoreAttrezzo, {
      dataDa: '2026-01-01',
      dataA: '2026-12-31'
    });
    expect(out.costoMacchine).toBe(0);
    expect(listMacchineSenzaTariffaIds(out.vociMacchineIncomplete || []).sort()).toEqual([
      'erpice',
      'trattore'
    ]);
  });

  it('senza dataDa/dataA resta il comportamento legacy (tutte le ore validate)', async () => {
    state.macchine = {
      trattore: { id: 'trattore', costoOra: 40, stato: 'disponibile' },
      erpice: { id: 'erpice', costoOra: 10, stato: 'disponibile' }
    };
    state.ore = [
      {
        operaioId: 'op1',
        oreNette: 2,
        oreMacchina: 2,
        stato: 'validate',
        data: '2026-03-10'
      },
      {
        operaioId: 'op1',
        oreNette: 5,
        oreMacchina: 5,
        stato: 'validate',
        data: '2025-12-20'
      }
    ];
    const out = await costiVigneto('lav1', lavoroTrattoreAttrezzo);
    expect(out.oreValidate).toBe(7);
    expect(out.costoManodopera).toBe(70);
  });
});

describe('Compensi – stessa risoluzione mezzo di Economici', () => {
  it('in elenco anche l’attrezzo, non solo il trattore', () => {
    const ora = {
      operaioId: 'op1',
      oreMacchina: 5.5,
      stato: 'validate',
      data: '2026-06-01'
    };
    expect(resolveMezzoOreMacchina(ora, lavoroTrattoreAttrezzo)).toEqual({
      macchinaId: 'trattore',
      attrezzoId: 'erpice'
    });

    const macchineMap = {
      trattore: { id: 'trattore', costoOra: null, stato: 'disponibile' },
      erpice: { id: 'erpice', costoOra: null, stato: 'disponibile' }
    };
    const mezzo = resolveMezzoOreMacchina(ora, lavoroTrattoreAttrezzo);
    const ids = [];
    if (mezzo.macchinaId) ids.push(String(mezzo.macchinaId));
    if (mezzo.attrezzoId && String(mezzo.attrezzoId) !== String(mezzo.macchinaId || '')) {
      ids.push(String(mezzo.attrezzoId));
    }
    /** @type {Array<object>} */
    const voci = [];
    for (const mid of ids) {
      const { voce } = costoOreMacchinaConVoce(macchineMap[mid], mid, ora.oreMacchina, ora.data);
      if (voce) voci.push(voce);
    }
    expect(listMacchineSenzaTariffaIds(voci).sort()).toEqual(['erpice', 'trattore']);
  });
});

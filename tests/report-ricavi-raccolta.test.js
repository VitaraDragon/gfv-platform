/**
 * PR6: ricavi certi nel periodo della raccolta collegata.
 * @vitest-environment node
 */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

vi.mock('../core/services/firebase-service.js', () => ({
  getCollectionData: vi.fn(async () => []),
  dateToTimestamp: vi.fn((d) => d)
}));

vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: vi.fn(() => null),
  getCurrentTenant: vi.fn(async () => null)
}));

vi.mock('../core/utils/module-access-resolver.js', () => ({
  resolveEffectiveModules: vi.fn(() => [])
}));

import {
  parseChiaveRaccolta,
  arricchisciEntrateConDataRicavo
} from '../modules/report/services/report-ricavi-raccolta.js';
import {
  aggregaRicaviPerModulo,
  NOTA_RICAVI_RACCOLTA
} from '../modules/report/services/report-ricavi-registro.js';
import { assembleFruttetoReport } from '../modules/report/services/report-frutteto-aggregate.js';
import { buildVignetoAnnata } from '../modules/report/services/report-vigneto-aggregate.js';
import { selectVignetiPerAnnata } from '../modules/report/services/report-vigneto-service.js';
import { buildTerreniCampagna } from '../modules/report/services/report-terreni-aggregate.js';
import { buildSintesiAnnata } from '../modules/report/services/report-sintesi-aggregate.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const AGR26 = { startIso: '2025-11-11', endIso: '2026-11-10' };
const AGR27 = { startIso: '2026-11-11', endIso: '2027-11-10' };
const CAMP2526 = { startIso: '2025-09-01', endIso: '2026-08-31' };
const CAMP2627 = { startIso: '2026-09-01', endIso: '2027-08-31' };
const SOL26 = { startIso: '2026-01-01', endIso: '2026-12-31' };
const SOL27 = { startIso: '2027-01-01', endIso: '2027-12-31' };
const DIC26 = { startIso: '2026-12-01', endIso: '2026-12-31' };

const entrateBase = [
  {
    id: 'e1', tipo: 'vendita_prodotto', importo: 1000, data: '2026-12-20',
    fruttetoId: 'F1', raccoltaId: 'frutteto:F1:R1'
  },
  {
    id: 'e2', tipo: 'vendita_prodotto', importo: 500, data: '2026-03-01',
    vignetoId: 'V1', raccoltaId: 'vendemmia:V1:W1'
  },
  {
    id: 'e3', tipo: 'vendita_prodotto', importo: 300, data: '2026-11-20',
    terrenoId: 'T1', raccoltaId: 'seminativo:S1'
  },
  {
    id: 'e4', tipo: 'vendita_prodotto', importo: 200, data: '2026-12-21',
    fruttetoId: 'F1'
  },
  {
    id: 'e5', tipo: 'vendita_prodotto', importo: 100, data: '2026-12-22',
    fruttetoId: 'F1', raccoltaId: 'frutteto:F1:RX'
  },
  {
    id: 'e6', tipo: 'vendita_prodotto', importo: 50, data: '2026-04-01',
    vignetoId: 'V1', raccoltaId: 'vendemmia:V1:WERR'
  },
  {
    id: 'e7', tipo: 'vendita_prodotto', importo: 40, data: '2026-05-01',
    terrenoId: 'T2', raccoltaId: 'seminativo:S2'
  },
  {
    id: 'e8', tipo: 'vendita_prodotto', importo: 70, data: '2027-01-15',
    terrenoId: 'T3', raccoltaId: 'orticole:O1'
  },
  {
    id: 'e9', tipo: 'acconto', importo: 800, data: '2026-12-23',
    fruttetoId: 'F1', conferimentoId: 'C1', raccoltaId: 'frutteto:F1:R1'
  }
];

function makeLoaders(overrides = {}) {
  return {
    frutteto: async (fid, rid) => {
      if (fid === 'F1' && rid === 'R1') return { id: 'R1', data: '2026-10-05' };
      return null;
    },
    vendemmia: async (vid, rid) => {
      if (rid === 'WERR') throw new Error('boom');
      if (vid === 'V1' && rid === 'W1') return { id: 'W1', data: '2026-09-15' };
      return null;
    },
    seminativo: async () => ([
      { id: 'S1', data: '2026-08-20' },
      { id: 'S2', data: 'boh' }
    ]),
    orticole: async () => ([{ id: 'O1', data: '2026-07-10' }]),
    ...overrides
  };
}

function perIdObj(agg) {
  /** @type {Record<string, number>} */
  const out = {};
  for (const [id, bucket] of agg.perId.entries()) {
    out[id] = bucket.ricavi;
  }
  return out;
}

describe('parseChiaveRaccolta + arricchisciEntrateConDataRicavo', () => {
  it('parse: 3 formati e null su chiavi incomplete/sconosciute', () => {
    expect(parseChiaveRaccolta('frutteto:F1:R1')).toEqual({
      tipo: 'frutteto', parentId: 'F1', raccoltaId: 'R1', key: 'frutteto:F1:R1'
    });
    expect(parseChiaveRaccolta('vendemmia:V1:W1')).toEqual({
      tipo: 'vendemmia', parentId: 'V1', raccoltaId: 'W1', key: 'vendemmia:V1:W1'
    });
    expect(parseChiaveRaccolta('seminativo:S1')).toEqual({
      tipo: 'seminativo', parentId: null, raccoltaId: 'S1', key: 'seminativo:S1'
    });
    expect(parseChiaveRaccolta('orticole:T:O1')).toEqual({
      tipo: 'orticole', parentId: 'T', raccoltaId: 'O1', key: 'orticole:T:O1'
    });
    expect(parseChiaveRaccolta('frutteto:F1')).toBeNull();
    expect(parseChiaveRaccolta('boh:1')).toBeNull();
    expect(parseChiaveRaccolta(null)).toBeNull();
  });

  it('arricchisci: dataRicavo solo dove la raccolta è risolvibile; input non mutato', async () => {
    const entrate = entrateBase.map((e) => ({ ...e }));
    const out = await arricchisciEntrateConDataRicavo(entrate, { loaders: makeLoaders() });
    expect(out.find((e) => e.id === 'e1').dataRicavo).toBe('2026-10-05');
    expect(out.find((e) => e.id === 'e2').dataRicavo).toBe('2026-09-15');
    expect(out.find((e) => e.id === 'e3').dataRicavo).toBe('2026-08-20');
    expect(out.find((e) => e.id === 'e8').dataRicavo).toBe('2026-07-10');
    for (const id of ['e4', 'e5', 'e6', 'e7', 'e9']) {
      expect(out.find((e) => e.id === id).dataRicavo).toBeUndefined();
    }
    expect(entrate[0].dataRicavo).toBeUndefined();
  });

  it('arricchisci: seminativo che lancia → nessuna eccezione; altre date restano', async () => {
    const out = await arricchisciEntrateConDataRicavo(entrateBase, {
      loaders: makeLoaders({
        seminativo: async () => { throw new Error('sem fail'); }
      })
    });
    expect(out.find((e) => e.id === 'e3').dataRicavo).toBeUndefined();
    expect(out.find((e) => e.id === 'e1').dataRicavo).toBe('2026-10-05');
  });
});

describe('aggregaRicaviPerModulo con dataRicavo', () => {
  /** @type {object[]} */
  let enriched;

  it('prepara entrate arricchite', async () => {
    enriched = await arricchisciEntrateConDataRicavo(entrateBase, { loaders: makeLoaders() });
  });

  it('frutteto: AGR26 / AGR27 / DIC26 / SOL26 / SOL27', async () => {
    enriched = enriched || await arricchisciEntrateConDataRicavo(entrateBase, { loaders: makeLoaders() });
    const a26 = aggregaRicaviPerModulo(enriched, { ...AGR26, modulo: 'frutteto' });
    expect(perIdObj(a26)).toEqual({ F1: 1000 });
    expect(a26.perId.get('F1').perRaccolta.get('R1')).toBe(1000);

    const a27 = aggregaRicaviPerModulo(enriched, { ...AGR27, modulo: 'frutteto' });
    expect(perIdObj(a27)).toEqual({ F1: 300 });
    expect(a27.perId.get('F1').nEntrate).toBe(2);

    const dic = aggregaRicaviPerModulo(enriched, { ...DIC26, modulo: 'frutteto' });
    expect(perIdObj(dic)).toEqual({ F1: 300 });

    const s26 = aggregaRicaviPerModulo(enriched, { ...SOL26, modulo: 'frutteto' });
    expect(perIdObj(s26)).toEqual({ F1: 1300 });

    const s27 = aggregaRicaviPerModulo(enriched, { ...SOL27, modulo: 'frutteto' });
    expect(perIdObj(s27)).toEqual({});
  });

  it('vigneto: CAMP / AGR', async () => {
    enriched = enriched || await arricchisciEntrateConDataRicavo(entrateBase, { loaders: makeLoaders() });
    const c1 = aggregaRicaviPerModulo(enriched, { ...CAMP2526, modulo: 'vigneto' });
    expect(perIdObj(c1)).toEqual({ V1: 50 });

    const c2 = aggregaRicaviPerModulo(enriched, { ...CAMP2627, modulo: 'vigneto' });
    expect(perIdObj(c2)).toEqual({ V1: 500 });
    expect(c2.perId.get('V1').perRaccolta.get('W1')).toBe(500);

    const a26 = aggregaRicaviPerModulo(enriched, { ...AGR26, modulo: 'vigneto' });
    expect(perIdObj(a26)).toEqual({ V1: 550 });
  });

  it('terreno: AGR / SOL', async () => {
    enriched = enriched || await arricchisciEntrateConDataRicavo(entrateBase, { loaders: makeLoaders() });
    const a26 = aggregaRicaviPerModulo(enriched, { ...AGR26, modulo: 'terreno' });
    expect(perIdObj(a26)).toEqual({ T1: 300, T2: 40, T3: 70 });

    const a27 = aggregaRicaviPerModulo(enriched, { ...AGR27, modulo: 'terreno' });
    expect(perIdObj(a27)).toEqual({});

    const s26 = aggregaRicaviPerModulo(enriched, { ...SOL26, modulo: 'terreno' });
    expect(perIdObj(s26)).toEqual({ T1: 300, T2: 40, T3: 70 });

    const s27 = aggregaRicaviPerModulo(enriched, { ...SOL27, modulo: 'terreno' });
    expect(perIdObj(s27)).toEqual({});
  });

  it('acconto e9 resta alla data entrata', async () => {
    enriched = enriched || await arricchisciEntrateConDataRicavo(entrateBase, { loaders: makeLoaders() });
    const a26 = aggregaRicaviPerModulo(enriched, { ...AGR26, modulo: 'frutteto' });
    expect(a26.esclusi.nIncassiConferimento).toBe(0);
    const dic = aggregaRicaviPerModulo(enriched, { ...DIC26, modulo: 'frutteto' });
    expect(dic.esclusi.nIncassiConferimento).toBe(1);
  });
});

describe('aggregati veri + nota + select vigneti chiusi', () => {
  it('assembleFruttetoReport con/senza dataRicavo', () => {
    const base = {
      frutteti: [{ id: 'f1', nome: 'Melo Nord', specie: 'Melo' }],
      raccolte: [{
        id: 'r1', fruttetoId: 'f1', data: '2026-09-20',
        specie: 'Melo', varieta: 'Golden', quantitaKg: 1000, quantitaEttari: 1
      }],
      speseByFruttetoId: {
        f1: { costoTotale: 400, speseManodopera: 400 }
      },
      startIso: SOL26.startIso,
      endIso: SOL26.endIso
    };
    const withDr = assembleFruttetoReport({
      ...base,
      entrate: [{
        id: 'e1', tipo: 'vendita_prodotto', importo: 700,
        data: '2027-02-10', fruttetoId: 'f1', raccoltaId: 'frutteto:f1:r1',
        dataRicavo: '2026-09-20'
      }]
    });
    expect(withDr.byFrutteto[0].ricavi).toBe(700);
    expect(withDr.byFrutteto[0].margine).toBe(300);
    expect(withDr.raccolte[0].ricavo).toBe(700);
    expect(withDr.kpi.ricavi).toBe(700);
    expect(withDr.notes).toContain(NOTA_RICAVI_RACCOLTA);

    const without = assembleFruttetoReport({
      ...base,
      entrate: [{
        id: 'e1', tipo: 'vendita_prodotto', importo: 700,
        data: '2027-02-10', fruttetoId: 'f1', raccoltaId: 'frutteto:f1:r1'
      }]
    });
    expect(without.byFrutteto[0].ricavi).toBeNull();
  });

  it('buildVignetoAnnata: CAMP2627 vs CAMP2526 con dataRicavo', () => {
    const vigneti = [{ id: 'v1', terrenoId: 't1', varieta: 'Sangiovese', superficieEttari: 1 }];
    const vendemmie = [{ id: 'w1', vignetoId: 'v1', data: '2026-09-15', quantitaQli: 10 }];
    const entrate = [{
      id: 'e2', tipo: 'vendita_prodotto', importo: 500, data: '2026-03-01',
      vignetoId: 'v1', raccoltaId: 'vendemmia:v1:w1', dataRicavo: '2026-09-15'
    }];
    const c27 = buildVignetoAnnata({
      vigneti, vendemmie, entrate, consegne: [], economiciRows: [],
      hasParco: false, ...CAMP2627, includeCosti: false
    });
    expect(c27.byVigneto.find((r) => r.id === 'v1').ricaviCerti).toBe(500);
    expect(c27.totali.ricaviCerti).toBe(500);

    const c26 = buildVignetoAnnata({
      vigneti, vendemmie, entrate, consegne: [], economiciRows: [],
      hasParco: false, ...CAMP2526, includeCosti: false
    });
    expect(c26.byVigneto.find((r) => r.id === 'v1').ricaviCerti).toBeNull();
  });

  it('selectVignetiPerAnnata: chiuso con ricavo sulla data raccolta', () => {
    const vigneti = [{
      id: 'vc', terrenoId: 't1', varieta: 'Sangiovese',
      superficieEttari: 1, statoImpianto: 'chiuso'
    }];
    const entrate = [{
      id: 'e2', tipo: 'vendita_prodotto', importo: 500, data: '2026-03-01',
      vignetoId: 'vc', raccoltaId: 'vendemmia:vc:w1', dataRicavo: '2026-09-15'
    }];
    const inC27 = selectVignetiPerAnnata(vigneti, {
      ...CAMP2627, vendemmie: [], entrate, economiciRows: []
    });
    expect(inC27.map((v) => v.id)).toEqual(['vc']);

    const inC26 = selectVignetiPerAnnata(vigneti, {
      ...CAMP2526, vendemmie: [], entrate, economiciRows: []
    });
    expect(inC26.map((v) => v.id)).toEqual([]);
  });

  it('buildTerreniCampagna e buildSintesiAnnata: notes con NOTA_RICAVI_RACCOLTA', () => {
    const terreni = buildTerreniCampagna({
      terreni: [],
      impianti: { vigneti: [], frutteti: [] },
      vendemmie: [],
      raccolte: { seminativo: [], orticole: [], frutteto: [] },
      entrate: [],
      consegne: [],
      economiciRows: [],
      hasParco: false,
      ...AGR26
    });
    expect(terreni.notes).toContain(NOTA_RICAVI_RACCOLTA);

    const sintesi = buildSintesiAnnata({
      areeAttive: { frutteto: true, vigneto: true, terreni: true },
      hasParco: false,
      entrate: [],
      consegne: [],
      economiciRows: [],
      ...AGR26
    });
    expect(sintesi.notes).toContain(NOTA_RICAVI_RACCOLTA);
  });
});

describe('guard sorgente', () => {
  it('4 servizi chiamano arricchisciEntrateConDataRicavo(await getAllEntrate()', () => {
    const files = [
      'modules/report/services/report-frutteto-service.js',
      'modules/report/services/report-vigneto-service.js',
      'modules/report/services/report-terreni-service.js',
      'modules/report/services/report-sintesi-service.js'
    ];
    for (const rel of files) {
      const src = readFileSync(join(root, rel), 'utf8');
      expect(src).toContain('arricchisciEntrateConDataRicavo(await getAllEntrate()');
    }
  });

  it('Entrate cf-cat/cf-acq: niente selectedConferimentoId = null; richiama renderConferimentoVista', () => {
    const src = readFileSync(join(root, 'core/admin/entrate-standalone.html'), 'utf8');
    const idx = src.indexOf("['cf-cat', 'cf-acq'].forEach");
    expect(idx).toBeGreaterThan(-1);
    const block = src.slice(idx, idx + 280);
    expect(block).not.toContain('selectedConferimentoId = null');
    expect(block).toContain('renderConferimentoVista()');
  });
});

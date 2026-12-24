/**
 * Coltura dal terreno quando manca la scheda del modulo coltura (Base + Trattamenti).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { colturaSchedaDaTerreno } from '../core/config/registro-trattamenti-specie.js';
import {
  MSG_ETICHETTA_SENZA_COLTURA,
  preparaEtichetta
} from '../shared/js/registro-trattamenti-etichetta.js';

const stato = vi.hoisted(() => ({
  vigneti: [],
  frutteti: [],
  seminativi: [],
  orticole: [],
  terreni: {},
  letture: 0
}));

vi.mock('../modules/vigneto/services/vigneti-service.js', () => ({
  getAllVigneti: async () => stato.vigneti
}));
vi.mock('../modules/vigneto/services/trattamenti-vigneto-service.js', () => ({
  getTrattamenti: async () => []
}));
vi.mock('../modules/frutteto/services/frutteti-service.js', () => ({
  getAllFrutteti: async () => stato.frutteti
}));
vi.mock('../modules/frutteto/services/trattamenti-frutteto-service.js', () => ({
  getTrattamenti: async () => []
}));
vi.mock('../modules/seminativo/services/seminativi-service.js', () => ({
  getAllSeminativi: async () => stato.seminativi
}));
vi.mock('../modules/seminativo/services/trattamenti-service.js', () => ({
  getAllTrattamentiSeminativo: async () => []
}));
vi.mock('../modules/orticole/services/orticole-service.js', () => ({
  getAllOrticole: async () => stato.orticole
}));
vi.mock('../modules/orticole/services/trattamenti-service.js', () => ({
  getAllTrattamentiOrticole: async () => []
}));
vi.mock('../core/services/terreni-service.js', () => ({
  getTerreno: async (id) => {
    stato.letture += 1;
    if (!(id in stato.terreni)) throw new Error('terreno non trovato');
    return stato.terreni[id];
  }
}));

const { contestoRegistroTerreno } = await import('../shared/js/registro-trattamenti-passaggi.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dati = path.join(root, 'shared/data/fitofarmaci-etichette');
const folpan = JSON.parse(readFileSync(path.join(dati, 'per-registrazione/008601.json'), 'utf8'));
const vocabolario = JSON.parse(readFileSync(path.join(dati, 'colture-vocabolario.json'), 'utf8'));

function terreno(id, coltura, colturaCategoria = null) {
  stato.terreni[id] = { id, nome: 'Campo ' + id, coltura, colturaCategoria };
  return stato.terreni[id];
}

beforeEach(() => {
  stato.vigneti = [];
  stato.frutteti = [];
  stato.seminativi = [];
  stato.orticole = [];
  stato.terreni = {};
  stato.letture = 0;
});

describe('colturaSchedaDaTerreno', () => {
  it('legge la coltura precisa del terreno', () => {
    expect(colturaSchedaDaTerreno({ coltura: 'Vite da Vino', colturaCategoria: 'Vite' })).toBe('vite da vino');
    expect(colturaSchedaDaTerreno({ coltura: '  vite   da  vino ' })).toBe('vite da vino');
    expect(colturaSchedaDaTerreno({ coltura: 'Vite' })).toBe('vite da vino');
    expect(colturaSchedaDaTerreno({ coltura: 'Vite da Tavola' })).toBe('vite da tavola');
    expect(colturaSchedaDaTerreno({ coltura: 'Trebbiano', colturaCategoria: 'Vite' })).toBe('vite da vino');
    expect(colturaSchedaDaTerreno({ coltura: 'Sangiovese' })).toBe('vite da vino');
    expect(colturaSchedaDaTerreno({ coltura: 'Pinot' })).toBe('vite da vino');
    expect(colturaSchedaDaTerreno({ coltura: '', varieta: 'Trebbiano', colturaCategoria: 'Vite' })).toBe('vite da vino');
    expect(colturaSchedaDaTerreno({ coltura: 'Melo', colturaCategoria: 'Frutteto' })).toBe('melo');
    expect(colturaSchedaDaTerreno({ coltura: 'Noce', colturaCategoria: 'Frutteto' })).toBe('noce');
    expect(colturaSchedaDaTerreno({ coltura: 'Pesco' })).toBe('pesco');
    expect(colturaSchedaDaTerreno({ coltura: 'Kiwi' })).toBe('actinidia');
    expect(colturaSchedaDaTerreno({ coltura: 'Albicocche' })).toBe('albicocco');
    expect(colturaSchedaDaTerreno({ coltura: 'Olivo', colturaCategoria: 'Olivo' })).toBe('olivo');
    expect(colturaSchedaDaTerreno({ coltura: 'Grano tenero', colturaCategoria: 'Seminativo' })).toBe('frumento');
    expect(colturaSchedaDaTerreno({ coltura: 'Grano' })).toBe('frumento');
    expect(colturaSchedaDaTerreno({ coltura: 'Mais' })).toBe('mais');
    expect(colturaSchedaDaTerreno({ coltura: 'Pomodoro', colturaCategoria: 'Orticole' })).toBe('pomodoro');
    expect(colturaSchedaDaTerreno({ coltura: 'Zucchine' })).toBe('zucchino');
  });

  it('una categoria o una coltura generica non diventano mai una specie', () => {
    expect(colturaSchedaDaTerreno({ coltura: '', colturaCategoria: 'Frutteto' })).toBeNull();
    expect(colturaSchedaDaTerreno({ coltura: 'Frutteto', colturaCategoria: 'Frutteto' })).toBeNull();
    expect(colturaSchedaDaTerreno({ coltura: 'Seminativo', colturaCategoria: 'Seminativo' })).toBeNull();
    expect(colturaSchedaDaTerreno({ coltura: 'Orticole' })).toBeNull();
    expect(colturaSchedaDaTerreno({ coltura: 'Vigneto' })).toBeNull();
    expect(colturaSchedaDaTerreno({ coltura: 'Altro', colturaCategoria: 'Frutteto' })).toBeNull();
    expect(colturaSchedaDaTerreno({ coltura: 'Coltura inventata' })).toBeNull();
    expect(colturaSchedaDaTerreno({ coltura: 'Ciliegio' })).toBe('ciliegio');
    expect(colturaSchedaDaTerreno({ colturaCategoria: 'Vite' })).toBeNull();
    expect(colturaSchedaDaTerreno(null)).toBeNull();
  });
});

describe('contestoRegistroTerreno senza scheda del modulo coltura', () => {
  it('terreno Vite da Vino senza vigneto: coltura, avversità e dose d’etichetta disponibili', async () => {
    terreno('sangiovese', 'Vite da Vino', 'Vite');
    const ctx = await contestoRegistroTerreno('sangiovese');
    expect(ctx.specie).toBe('vite da vino');
    const prima = preparaEtichetta({ scheda: folpan, coltura: ctx.specie, vocabolario });
    expect(prima.stato).toBe('pronto');
    const peronospora = prima.avversita.find((a) => /plasmopara viticola/i.test(a.testo));
    expect(peronospora).toBeTruthy();
    const vista = preparaEtichetta({ scheda: folpan, coltura: ctx.specie, vocabolario, avversitaScelta: peronospora.chiave });
    expect(vista.campi.doseHa.voci.map((v) => v.testo)).toEqual(['da 1,25 a 1,5 kg/ha']);
    expect(vista.campi.carenza.scrivi).toBe('28');
  });

  it('terreno Trebbiano o Sangiovese: legge vite da vino, senza chiedere la coltura', async () => {
    terreno('collina', 'Trebbiano', 'Vite');
    terreno('sangiovese-v', 'Sangiovese', 'Vite');
    for (const id of ['collina', 'sangiovese-v']) {
      const ctx = await contestoRegistroTerreno(id);
      expect(ctx.specie).toBe('vite da vino');
      const prima = preparaEtichetta({ scheda: folpan, coltura: ctx.specie, vocabolario });
      expect(prima.stato).toBe('pronto');
      expect(prima.messaggio).not.toBe(MSG_ETICHETTA_SENZA_COLTURA);
      const peronospora = prima.avversita.find((a) => /plasmopara viticola/i.test(a.testo));
      expect(peronospora).toBeTruthy();
      const vista = preparaEtichetta({ scheda: folpan, coltura: ctx.specie, vocabolario, avversitaScelta: peronospora.chiave });
      expect(vista.campi.doseHa.voci.map((v) => v.testo)).toEqual(['da 1,25 a 1,5 kg/ha']);
      expect(vista.campi.carenza.scrivi).toBe('28');
    }
  });

  it('seminativo, frutteti diversi e olivo danno la coltura esatta', async () => {
    terreno('g', 'Grano tenero', 'Seminativo');
    terreno('m', 'Melo', 'Frutteto');
    terreno('n', 'Noce', 'Frutteto');
    terreno('o', 'Olivo', 'Olivo');
    expect((await contestoRegistroTerreno('g')).specie).toBe('frumento');
    expect((await contestoRegistroTerreno('m')).specie).toBe('melo');
    expect((await contestoRegistroTerreno('n')).specie).toBe('noce');
    expect((await contestoRegistroTerreno('o')).specie).toBe('olivo');
  });

  it('solo la categoria Frutteto: nessuna specie, si chiede la coltura', async () => {
    terreno('vuoto', '', 'Frutteto');
    terreno('generico', 'Frutteto', 'Frutteto');
    for (const id of ['vuoto', 'generico']) {
      const ctx = await contestoRegistroTerreno(id);
      expect(ctx.specie).toBeNull();
      const vista = preparaEtichetta({ scheda: folpan, coltura: ctx.specie, vocabolario });
      expect(vista.stato).toBe('senza-coltura');
    }
  });

  it('usa i terreni già caricati senza rileggere', async () => {
    const ctx = await contestoRegistroTerreno('t9', {
      terreni: [{ id: 't8', coltura: 'Melo' }, { id: 't9', coltura: 'Vite da Vino' }]
    });
    expect(ctx.specie).toBe('vite da vino');
    const dalTerreno = await contestoRegistroTerreno('t7', { terreno: { id: 't7', coltura: 'Pesco' } });
    expect(dalTerreno.specie).toBe('pesco');
    expect(stato.letture).toBe(0);
  });

  it('la scheda del modulo vince sul terreno', async () => {
    terreno('tavola', 'Vite da Vino', 'Vite');
    stato.vigneti = [{ id: 'v1', terrenoId: 'tavola', destinazioneUva: 'vendita_uva' }];
    expect((await contestoRegistroTerreno('tavola')).specie).toBe('vite da tavola');
    stato.vigneti = [];
    terreno('mele', 'Frutteto', 'Frutteto');
    stato.frutteti = [{ id: 'f1', terrenoId: 'mele', specie: 'Pero' }];
    expect((await contestoRegistroTerreno('mele')).specie).toBe('pero');
  });

  it('terreno senza coltura: specie vuota e messaggio di coltura mancante', async () => {
    terreno('nudo', null, null);
    const ctx = await contestoRegistroTerreno('nudo');
    expect(ctx.specie).toBeNull();
    const vista = preparaEtichetta({ scheda: folpan, coltura: ctx.specie, vocabolario });
    expect(vista.messaggio).toBe(MSG_ETICHETTA_SENZA_COLTURA);
  });

  it('terreno che non si legge: nessun errore', async () => {
    await expect(contestoRegistroTerreno('sconosciuto')).resolves.toEqual({ specie: null, passaggi: [] });
  });
});

describe('moduli coltura non attivi', () => {
  it('import dei moduli che falliscono: nessun errore, coltura dal terreno', async () => {
    vi.resetModules();
    const moduli = [
      '../modules/vigneto/services/vigneti-service.js',
      '../modules/vigneto/services/trattamenti-vigneto-service.js',
      '../modules/frutteto/services/frutteti-service.js',
      '../modules/frutteto/services/trattamenti-frutteto-service.js',
      '../modules/seminativo/services/seminativi-service.js',
      '../modules/seminativo/services/trattamenti-service.js',
      '../modules/orticole/services/orticole-service.js',
      '../modules/orticole/services/trattamenti-service.js'
    ];
    moduli.forEach((m) => vi.doMock(m, () => { throw new Error('modulo assente'); }));
    vi.doMock('../core/services/terreni-service.js', () => ({
      getTerreno: async () => ({ id: 'sangiovese', coltura: 'Vite da Vino', colturaCategoria: 'Vite' })
    }));
    const fresco = await import('../shared/js/registro-trattamenti-passaggi.js');
    const ctx = await fresco.contestoRegistroTerreno('sangiovese');
    expect(ctx).toEqual({ specie: 'vite da vino', passaggi: [] });
    moduli.forEach((m) => vi.doUnmock(m));
    vi.doUnmock('../core/services/terreni-service.js');
  });
});

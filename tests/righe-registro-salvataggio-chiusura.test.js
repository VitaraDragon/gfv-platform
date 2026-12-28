/**
 * Upsert per lavoroId, guardie coltura, scheda anche senza magazzino, niente doppio scarico.
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({ docs: new Map(), nextId: 1 }));
const mocks = vi.hoisted(() => ({
  lavoro: null,
  terreno: null,
  attivita: null,
  magazzino: true
}));

vi.mock('../core/services/firebase-service.js', () => ({
  getCollectionData: vi.fn(async (path, options = {}) => {
    const out = [];
    const where = Array.isArray(options.where) ? options.where : [];
    store.docs.forEach((doc, key) => {
      if (!key.startsWith(path + '/')) return;
      const id = key.slice(path.length + 1);
      if (id.includes('/')) return;
      const row = { ...doc, id };
      const ok = where.every(([field, op, value]) => (op !== '==' ? true : String(row[field] ?? '') === String(value ?? '')));
      if (ok) out.push(row);
    });
    return out;
  }),
  getDocumentData: vi.fn(async (path, id) => store.docs.get(path + '/' + id) || null),
  createDocument: vi.fn(async (path, data) => {
    const id = 'doc-' + store.nextId++;
    store.docs.set(path + '/' + id, { ...data });
    return id;
  }),
  updateDocument: vi.fn(async (path, id, data) => {
    const key = path + '/' + id;
    store.docs.set(key, { ...(store.docs.get(key) || {}), ...data });
  }),
  deleteDocument: vi.fn(),
  dateToTimestamp: vi.fn((d) => d),
  timestampToDate: vi.fn((d) => d),
  getDb: vi.fn()
}));
vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: vi.fn(() => 't1'),
  getCurrentUser: vi.fn(() => ({ uid: 'u1' })),
  hasModuleAccess: vi.fn(async (mod) => (mod === 'magazzino' ? mocks.magazzino : true)),
  getCurrentTenant: vi.fn(async () => ({ modules: ['magazzino', 'trattamenti', 'seminativo', 'orticole'], moduleTrials: {} }))
}));
vi.mock('../core/services/lavori-service.js', () => ({
  getLavoro: vi.fn(async () => mocks.lavoro),
  getAllLavori: vi.fn(async () => [])
}));
vi.mock('../core/services/terreni-service.js', () => ({
  getTerreno: vi.fn(async () => mocks.terreno),
  getAllTerreni: vi.fn(async () => (mocks.terreno ? [mocks.terreno] : []))
}));
vi.mock('../core/services/attivita-service.js', () => ({
  getAttivita: vi.fn(async () => mocks.attivita),
  getAllAttivita: vi.fn(async () => [])
}));
vi.mock('../core/services/tipi-lavoro-service.js', () => ({
  getTipoLavoroByNome: vi.fn(async () => null),
  getAllTipiLavoro: vi.fn(async () => [])
}));
vi.mock('../core/services/categorie-service.js', () => ({
  getCategoria: vi.fn(async () => null),
  getAllCategorie: vi.fn(async () => [])
}));
vi.mock('../modules/seminativo/services/seminativi-service.js', () => ({
  getAllSeminativi: vi.fn(async () => []),
  listTerreniSeminativo: vi.fn(async () => (mocks.terreno && String(mocks.terreno.coltura || '').toLowerCase().includes('mais') ? [mocks.terreno] : []))
}));
vi.mock('../modules/orticole/services/orticole-service.js', () => ({
  getAllOrticole: vi.fn(async () => []),
  listTerreniOrticole: vi.fn(async () => (mocks.terreno && String(mocks.terreno.coltura || '').toLowerCase().includes('pomodoro') ? [mocks.terreno] : []))
}));
vi.mock('../modules/magazzino/services/prodotti-service.js', () => ({
  getAllProdotti: vi.fn(async () => []),
  getProdotto: vi.fn(async () => null)
}));
vi.mock('../modules/magazzino/services/movimenti-service.js', () => ({
  setMovimentoConId: vi.fn(async (id) => ({ movimentoId: id })),
  deleteMovimento: vi.fn(async () => undefined),
  getAllMovimenti: vi.fn(async () => [])
}));
vi.mock('../modules/vigneto/services/trattamenti-vigneto-service.js', () => ({
  findTrattamentoByLavoroId: vi.fn(async () => null),
  createTrattamentoFromLavoro: vi.fn(async () => null)
}));
vi.mock('../modules/frutteto/services/trattamenti-frutteto-service.js', () => ({
  findTrattamentoByLavoroId: vi.fn(async () => null),
  createTrattamentoFromLavoro: vi.fn(async () => null)
}));

import { createDocument } from '../core/services/firebase-service.js';
import { setMovimentoConId } from '../modules/magazzino/services/movimenti-service.js';
import * as seminativo from '../modules/seminativo/services/trattamenti-service.js';
import * as orticole from '../modules/orticole/services/trattamenti-service.js';
import { scaricaMagazzinoSeTrattamentoChiuso } from '../core/services/lavoro-trattamento-scarico-chiusura.js';
import { syncScarichiMagazzinoTrattamento } from '../modules/magazzino/services/trattamento-scarico-magazzino-service.js';
import { createTrattamentoFromAttivita as creaSemAtt } from '../modules/seminativo/services/trattamenti-service.js';
import { createTrattamentoFromAttivita as creaOrtoAtt } from '../modules/orticole/services/trattamenti-service.js';

function resetStore() {
  store.docs.clear();
  store.nextId = 1;
}

describe('salvataggio, colture e chiusura', () => {
  beforeEach(() => {
    resetStore();
    vi.clearAllMocks();
    mocks.magazzino = true;
    mocks.terreno = { id: 't-mais', coltura: 'Mais', superficie: 2 };
    mocks.lavoro = {
      id: 'l-mais',
      nome: 'Vita2712 Concimazione Mais',
      tipoLavoro: 'Concimazione minerale',
      terrenoId: 't-mais',
      dataInizio: '2026-10-02',
      stato: 'completato',
      miscelaPrevista: {
        prodotti: [
          { nome: 'Nitrato', dosePerEttaro: 10.5, unita: 'kg/ha', prodottoId: 'p-nitrato' },
          { nome: 'Urea', dosePerEttaro: 4.2, unita: 'kg/ha', prodottoId: 'p-urea' }
        ]
      }
    };
    mocks.attivita = null;
  });

  it('6. Seminativo: salvataggio con campagnaId null riesce e fa upsert per lavoroId', async () => {
    const payload = {
      campagnaId: null,
      lavoroId: 'l-mais',
      terrenoId: 't-mais',
      data: '2026-10-02',
      tipoLavoro: 'Concimazione minerale',
      prodotti: [{ prodotto: 'Nitrato', quantita: 21 }, { prodotto: 'Urea', quantita: 8.4 }],
      superficieTrattata: 2
    };
    const primo = await seminativo.saveTrattamentoSeminativo(payload);
    const secondo = await seminativo.saveTrattamentoSeminativo(payload);
    expect(primo).toBe(secondo);
    const docs = [...store.docs.keys()].filter((k) => k.startsWith('trattamentiSeminativo/'));
    expect(docs).toHaveLength(1);
    expect(store.docs.get(docs[0]).campagnaId).toBeNull();
  });

  it('7. chiusura con magazzino spento: la scheda viene creata comunque', async () => {
    mocks.magazzino = false;
    store.docs.set('lavori/l-mais', { ...mocks.lavoro });
    const esito = await scaricaMagazzinoSeTrattamentoChiuso({ ...mocks.lavoro, id: 'l-mais' });
    expect(esito.motivo).toBe('modulo-magazzino-spento');
    const docs = [...store.docs.keys()].filter((k) => k.startsWith('trattamentiSeminativo/'));
    expect(docs.length).toBeGreaterThan(0);
  });

  it('7b. chiusura con lavoro già scaricato: la scheda viene creata comunque', async () => {
    mocks.lavoro = { ...mocks.lavoro, magazzinoMovimentoIds: ['mov-gia'] };
    store.docs.set('lavori/l-mais', { ...mocks.lavoro });
    store.docs.set('movimentiMagazzino/mov-gia', {
      tipo: 'uscita',
      lavoroId: 'l-mais',
      prodottoId: 'p-nitrato',
      quantita: 21,
      giacenzaApplicata: true
    });
    store.docs.set('movimentiMagazzino/mov-gia-2', {
      tipo: 'uscita',
      lavoroId: 'l-mais',
      prodottoId: 'p-urea',
      quantita: 8.4,
      giacenzaApplicata: true
    });
    mocks.lavoro = { ...mocks.lavoro, magazzinoMovimentoIds: ['mov-gia', 'mov-gia-2'] };
    store.docs.set('lavori/l-mais', { ...mocks.lavoro });
    const esito = await scaricaMagazzinoSeTrattamentoChiuso({ ...mocks.lavoro, id: 'l-mais' });
    expect(esito.motivo).toBe('gia-scaricato');
    const docs = [...store.docs.keys()].filter((k) => k.startsWith('trattamentiSeminativo/'));
    expect(docs.length).toBeGreaterThan(0);
  });

  it('8. lavoro su terreno orticolo senza campagna: Seminativo torna null e la scheda nasce in trattamentiOrticole', async () => {
    mocks.terreno = { id: 't-orto', coltura: 'Pomodoro', superficie: 1 };
    mocks.lavoro = {
      id: 'l-orto',
      nome: 'Concimazione pomodoro',
      tipoLavoro: 'Concimazione organica',
      terrenoId: 't-orto',
      dataInizio: '2026-10-02',
      stato: 'completato'
    };
    expect(await seminativo.createTrattamentoFromLavoro('l-orto')).toBeNull();
    expect(await seminativo.findTrattamentoByLavoroId('l-orto')).toBeNull();
    const id = await orticole.createTrattamentoFromLavoro('l-orto');
    expect(id).toBeTruthy();
    expect(store.docs.get('trattamentiOrticole/' + id).lavoroId).toBe('l-orto');
    expect([...store.docs.keys()].some((k) => k.startsWith('trattamentiSeminativo/'))).toBe(false);
  });

  it('9b. diario standalone Seminativo/Orticole: scheda creata', async () => {
    mocks.attivita = {
      id: 'a-mais',
      tipoLavoro: 'Concimazione minerale',
      terrenoId: 't-mais',
      data: '2026-10-02'
    };
    const idSem = await creaSemAtt('a-mais');
    expect(idSem).toBeTruthy();
    expect(store.docs.get('trattamentiSeminativo/' + idSem).attivitaId).toBe('a-mais');

    mocks.terreno = { id: 't-orto', coltura: 'Pomodoro', superficie: 1 };
    mocks.attivita = {
      id: 'a-orto',
      tipoLavoro: 'Concimazione organica',
      terrenoId: 't-orto',
      data: '2026-10-02'
    };
    const idOrto = await creaOrtoAtt('a-orto');
    expect(idOrto).toBeTruthy();
    expect(store.docs.get('trattamentiOrticole/' + idOrto).attivitaId).toBe('a-orto');
  });

  it('10. salvataggio form con scarico su lavoro già scaricato: 0 nuovi movimenti', async () => {
    store.docs.set('movimentiMagazzino/trattamento_lavoro_t-mais_l-mais_p-nitrato', {
      tipo: 'uscita',
      lavoroId: 'l-mais',
      prodottoId: 'p-nitrato',
      quantita: 21
    });
    setMovimentoConId.mockClear();
    const esito = await syncScarichiMagazzinoTrattamento({
      modulo: 'seminativo',
      colturaId: 'camp1',
      trattamentoId: 'tr-nuovo',
      dataTrattamento: new Date('2026-10-02'),
      lavoroId: 'l-mais',
      prodotti: [{ prodottoId: 'p-nitrato', quantita: 21 }],
      registraScaricoMagazzino: true,
      previousMovimentoIds: []
    });
    expect(setMovimentoConId).not.toHaveBeenCalled();
    expect(esito.movimentoIds).toContain('trattamento_lavoro_t-mais_l-mais_p-nitrato');
    expect(createDocument).not.toHaveBeenCalled();
  });
});

/**
 * Fase 2 — Opzione A dietro interruttore spento.
 * I casi con interruttore spento passano gatingAttivo: false. La costante di produzione è accesa.
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({ docs: new Map(), nextId: 1 }));
const mocks = vi.hoisted(() => ({
  codice: 'trattamenti',
  lavoro: null,
  terreno: null,
  attivita: null,
  campagneSeminativo: [],
  campagneOrticole: [],
  prodotti: []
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
      const ok = where.every(([field, op, value]) => {
        if (op !== '==') return true;
        return String(row[field] ?? '') === String(value ?? '');
      });
      if (ok) out.push(row);
    });
    return out;
  }),
  getDocumentData: vi.fn(async (path, id) => {
    if (path === 'tenants') return { modules: ['magazzino'], moduleTrials: {} };
    return store.docs.get(path + '/' + id) || null;
  }),
  createDocument: vi.fn(async (path, data) => {
    const id = 'trat-' + store.nextId++;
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
  getCurrentTenant: vi.fn(async () => {
    throw new Error('lettura tenant');
  }),
  hasModuleAccess: vi.fn(async () => false)
}));
vi.mock('../core/services/lavori-service.js', () => ({
  getLavoro: vi.fn(async () => mocks.lavoro),
  getAllLavori: vi.fn(async () => []),
  getLavoriByTerreno: vi.fn(async () => [])
}));
vi.mock('../core/services/terreni-service.js', () => ({
  getTerreno: vi.fn(async () => mocks.terreno)
}));
vi.mock('../core/services/tipi-lavoro-service.js', () => ({
  getTipoLavoroByNome: vi.fn(async () => ({ categoriaId: 'cat1' })),
  getAllTipiLavoro: vi.fn(async () => [])
}));
vi.mock('../core/services/categorie-service.js', () => ({
  getCategoria: vi.fn(async () => ({ codice: mocks.codice })),
  getAllCategorie: vi.fn(async () => [])
}));
vi.mock('../core/services/attivita-service.js', () => ({
  getAttivita: vi.fn(async () => mocks.attivita),
  getAllAttivita: vi.fn(async () => []),
  getAttivitaByTerreno: vi.fn(async () => [])
}));
vi.mock('../core/services/storico-guard.js', () => ({
  assertRegistroImpiantoModificabile: vi.fn(async () => undefined)
}));
vi.mock('../core/js/attivita-utils.js', () => ({
  mapColturaToCategoria: vi.fn((nome) => {
    const n = String(nome || '').toLowerCase();
    if (n.includes('vite')) return 'Vite';
    if (n.includes('pesco') || n.includes('melo')) return 'Frutteto';
    return 'Default';
  })
}));
vi.mock('../modules/magazzino/services/prodotti-service.js', () => ({
  getAllProdotti: vi.fn(async () => mocks.prodotti),
  getProdotto: vi.fn(async () => ({ prezzoUnitario: 1 }))
}));
vi.mock('../modules/magazzino/services/movimenti-service.js', () => ({
  setMovimentoConId: vi.fn(async (id) => ({ movimentoId: id })),
  deleteMovimento: vi.fn(async () => undefined),
  createMovimento: vi.fn(async () => 'mov-1'),
  getMovimento: vi.fn(async () => null)
}));
vi.mock('../modules/seminativo/services/seminativi-service.js', () => ({
  getAllSeminativi: vi.fn(async () => mocks.campagneSeminativo),
  listTerreniSeminativo: vi.fn(async () => [])
}));
vi.mock('../modules/orticole/services/orticole-service.js', () => ({
  getAllOrticole: vi.fn(async () => mocks.campagneOrticole),
  listTerreniOrticole: vi.fn(async () => [])
}));
vi.mock('../modules/vigneto/services/vigneti-service.js', () => ({
  getAllVigneti: vi.fn(async () => [{ id: 'v1', terrenoId: 'ter-vite' }]),
  getVigneto: vi.fn(async () => ({ id: 'v1', terrenoId: 'ter-vite' })),
  updateVigneto: vi.fn(async () => undefined)
}));
vi.mock('../modules/frutteto/services/frutteti-service.js', () => ({
  getAllFrutteti: vi.fn(async () => [{ id: 'f1', terrenoId: 'ter-pesco', specie: 'Pesco' }]),
  getFruttetiByTerreno: vi.fn(async () => [{ id: 'f1', terrenoId: 'ter-pesco', specie: 'Pesco' }]),
  getFrutteto: vi.fn(),
  updateFrutteto: vi.fn(async () => undefined)
}));

import { getCurrentTenant } from '../core/services/tenant-service.js';
import { createDocument, updateDocument } from '../core/services/firebase-service.js';
import { deleteMovimento, setMovimentoConId } from '../modules/magazzino/services/movimenti-service.js';
import { syncScarichiMagazzinoTrattamento } from '../modules/magazzino/services/trattamento-scarico-magazzino-service.js';
import * as seminativo from '../modules/seminativo/services/trattamenti-service.js';
import * as orticole from '../modules/orticole/services/trattamenti-service.js';
import * as vigneto from '../modules/vigneto/services/trattamenti-vigneto-service.js';
import * as frutteto from '../modules/frutteto/services/trattamenti-frutteto-service.js';
import { aggiornaSezioneMiscelaLavoro } from '../shared/js/registro-trattamenti-lavoro.js';
import { chiediSemaforoPianificazione } from '../shared/js/registro-trattamenti-lavoro-semaforo.js';
import { miscelaPrevistaPerSalvataggio } from '../core/admin/js/gestione-lavori-events.js';
import {
  aggiornaAvvisoCarenzaDaRiga,
  aggiornaAvvisoCarenzaRaccolta
} from '../shared/js/avviso-carenza-raccolta.js';
import {
  MODULO_TRATTAMENTI_GATING_ATTIVO,
  MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA
} from '../shared/js/modulo-trattamenti-gate.js';
import { BUNDLES } from '../core/config/subscription-plans.js';

/** Import dinamico: sulla base il file esiste; mancano gli export nuovi (asserzione, non 404). */
async function apiFase2() {
  const gate = await import('../shared/js/modulo-trattamenti-gate.js');
  const campo = await import('../shared/js/registro-trattamenti-campo.js');
  expect(typeof gate.isModuloTrattamentiAttivoAsync).toBe('function');
  expect(typeof gate.creaRecordFitosanitarioDaLavoroConsentito).toBe('function');
  expect(typeof gate.valutaAllineamentoTrattamentoCollegato).toBe('function');
  expect(typeof gate.registroFitosanitarioRidotto).toBe('function');
  expect(typeof gate.applicaColonneStoricoBase).toBe('function');
  expect(typeof gate.TESTO_STORICO_BASE_VUOTO).toBe('string');
  expect(typeof campo.mostraMiscelaCampo).toBe('function');
  return {
    isModuloTrattamentiAttivoAsync: gate.isModuloTrattamentiAttivoAsync,
    creaRecordFitosanitarioDaLavoroConsentito: gate.creaRecordFitosanitarioDaLavoroConsentito,
    valutaAllineamentoTrattamentoCollegato: gate.valutaAllineamentoTrattamentoCollegato,
    registroFitosanitarioRidotto: gate.registroFitosanitarioRidotto,
    applicaColonneStoricoBase: gate.applicaColonneStoricoBase,
    TESTO_STORICO_BASE_VUOTO: gate.TESTO_STORICO_BASE_VUOTO,
    mostraMiscelaCampo: campo.mostraMiscelaCampo
  };
}

const spento = { gatingAttivo: false };
const accesoSenza = { gatingAttivo: true, tenant: { modules: [], moduleTrials: {} } };
const accesoCon = { gatingAttivo: true, tenant: { modules: ['trattamenti'], moduleTrials: {} } };
const accesoProva = {
  gatingAttivo: true,
  tenant: {
    modules: [],
    moduleTrials: { trattamenti: { status: 'active', endsAt: new Date('2027-06-01T00:00:00Z') } }
  }
};

function resetStore() {
  store.docs.clear();
  store.nextId = 1;
}

function lavoroBase(overrides = {}) {
  return {
    id: 'lav-1',
    nome: 'Trattamento',
    tipoLavoro: 'Trattamento antiparassitario',
    terrenoId: 'ter-grano',
    dataInizio: new Date('2026-04-15T08:00:00Z'),
    operaioId: 'op1',
    ...overrides
  };
}

describe('helper Fase 2', () => {
  it('interruttore acceso e retrocompatibilità spenta', () => {
    expect(MODULO_TRATTAMENTI_GATING_ATTIVO).toBe(true);
    expect(MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA).toBe(false);
  });

  it('interruttore spento: true senza leggere il tenant', async () => {
    const fase2 = await apiFase2();
    getCurrentTenant.mockClear();
    expect(await fase2.isModuloTrattamentiAttivoAsync(spento)).toBe(true);
    expect(getCurrentTenant).not.toHaveBeenCalled();
    expect(await fase2.creaRecordFitosanitarioDaLavoroConsentito('trattamenti', spento)).toBe(true);
    expect(await fase2.creaRecordFitosanitarioDaLavoroConsentito('concimazione', spento)).toBe(true);
  });

  it('acceso: pagato, prova e assente; errore di lettura → false', async () => {
    const fase2 = await apiFase2();
    expect(await fase2.isModuloTrattamentiAttivoAsync(accesoCon)).toBe(true);
    expect(await fase2.isModuloTrattamentiAttivoAsync(accesoProva)).toBe(true);
    expect(await fase2.isModuloTrattamentiAttivoAsync(accesoSenza)).toBe(false);
    expect(await fase2.isModuloTrattamentiAttivoAsync({ gatingAttivo: true })).toBe(false);
    expect(await fase2.creaRecordFitosanitarioDaLavoroConsentito('trattamenti', accesoSenza)).toBe(false);
    expect(await fase2.creaRecordFitosanitarioDaLavoroConsentito('concimazione', accesoSenza)).toBe(true);
    expect(await fase2.creaRecordFitosanitarioDaLavoroConsentito('altro', accesoSenza)).toBe(true);

    const extra = {
      id: 'bundle-trattamenti-fase2',
      name: 'Test trattamenti',
      modules: ['trattamenti'],
      price: 1,
      description: 'solo test'
    };
    BUNDLES.push(extra);
    try {
      expect(await fase2.isModuloTrattamentiAttivoAsync({
        gatingAttivo: true,
        tenant: { modules: [], activeBundles: ['bundle-trattamenti-fase2'], moduleTrials: {} }
      })).toBe(true);
    } finally {
      const idx = BUNDLES.findIndex((b) => b.id === extra.id);
      if (idx >= 0) BUNDLES.splice(idx, 1);
    }
  });

  it('allineamento: spento non salta e non risolve la categoria; acceso salta solo i fitosanitari', async () => {
    const fase2 = await apiFase2();
    const risolvi = vi.fn(async () => 'trattamenti');
    expect(await fase2.valutaAllineamentoTrattamentoCollegato('x', risolvi, spento)).toEqual({ salta: false });
    expect(risolvi).not.toHaveBeenCalled();
    expect(await fase2.valutaAllineamentoTrattamentoCollegato('x', risolvi, { ...accesoSenza, codiceCategoria: 'trattamenti' })).toEqual({ salta: true });
    expect(await fase2.valutaAllineamentoTrattamentoCollegato('x', risolvi, { ...accesoSenza, codiceCategoria: 'concimazione' })).toEqual({ salta: false });
    expect(await fase2.valutaAllineamentoTrattamentoCollegato('x', risolvi, { ...accesoCon, codiceCategoria: 'trattamenti' })).toEqual({ salta: false });
  });

  it('storico base solo per il registro trattamenti senza modulo', async () => {
    const fase2 = await apiFase2();
    expect(fase2.registroFitosanitarioRidotto('trattamenti', false)).toBe(true);
    expect(fase2.registroFitosanitarioRidotto('trattamenti', true)).toBe(false);
    expect(fase2.registroFitosanitarioRidotto('concimazione', false)).toBe(false);
    expect(fase2.TESTO_STORICO_BASE_VUOTO.toLowerCase()).not.toMatch(/export|csv|xml/);
  });
});

describe('modale lavoro', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <section id="lavoro-prodotti-usati-section" style="display:none">
        <textarea id="lavoro-prodotti-usati"></textarea>
        <small id="lavoro-prodotti-usati-hint"></small>
      </section>
      <section id="lavoro-miscela-section" style="display:block">
        <div id="lavoro-semaforo-banner">banner</div>
        <span id="lavoro-semaforo-riga">pallino</span>
        <button type="button" id="btn-leggi-scheda-miscela">Leggi scheda</button>
        <table><tbody id="tbody-miscela-lavoro"><tr><td><span class="lavoro-semaforo-pallino">●</span></td></tr></tbody></table>
      </section>
      <select id="lavoro-tipo-lavoro"><option selected>Trattamento antiparassitario</option></select>
    `;
  });

  it('interruttore spento: la sezione miscela resta visibile', () => {
    const esito = aggiornaSezioneMiscelaLavoro(spento);
    expect(esito.visibile).toBe(true);
    expect(document.getElementById('lavoro-miscela-section').style.display).toBe('block');
    expect(document.getElementById('btn-leggi-scheda-miscela').hidden).toBe(false);
    expect(document.getElementById('lavoro-prodotti-usati-section').style.display).toBe('none');
  });

  it('acceso senza modulo: miscela nascosta e «Prodotti usati» editabile; il tipo resta in elenco', () => {
    const esito = aggiornaSezioneMiscelaLavoro(accesoSenza);
    expect(esito.visibile).toBe(false);
    expect(esito.prodottiUsatiVisibile).toBe(true);
    expect(document.getElementById('lavoro-miscela-section').style.display).toBe('none');
    expect(document.getElementById('lavoro-prodotti-usati-section').style.display).toBe('block');
    expect(document.getElementById('lavoro-prodotti-usati').readOnly).toBe(false);
    expect(document.getElementById('btn-leggi-scheda-miscela').hidden).toBe(true);
    expect(document.getElementById('lavoro-semaforo-banner').hidden).toBe(true);
    expect(document.getElementById('lavoro-semaforo-riga').textContent).toBe('');
    expect(document.querySelector('.lavoro-semaforo-pallino').textContent).toBe('');
    expect(document.getElementById('lavoro-tipo-lavoro').options.length).toBe(1);
  });

  it('acceso con modulo: miscela visibile e «Prodotti usati» nascosto (salvo testo storico)', () => {
    expect(aggiornaSezioneMiscelaLavoro(accesoCon).visibile).toBe(true);
    expect(document.getElementById('lavoro-prodotti-usati-section').style.display).toBe('none');
    const storico = aggiornaSezioneMiscelaLavoro({ ...accesoCon, prodottiUsatiTesto: 'Rame 300 g/hl' });
    expect(storico.visibile).toBe(true);
    expect(storico.prodottiUsatiVisibile).toBe(true);
    expect(storico.prodottiUsatiSolaLettura).toBe(true);
    expect(document.getElementById('lavoro-prodotti-usati').readOnly).toBe(true);
  });

  it('semaforo: acceso senza modulo non valuta; spento non prende la scorciatoia', async () => {
    await chiediSemaforoPianificazione({ subito: true, ...accesoSenza });
    expect(document.getElementById('lavoro-semaforo-banner').hidden).toBe(true);
    document.body.innerHTML = '<select id="lavoro-tipo-lavoro"><option selected>Potatura</option></select><div id="lavoro-semaforo-banner"></div>';
    const esito = await chiediSemaforoPianificazione({ subito: true, ...spento });
    expect(esito).toBeNull();
  });
});

describe('salvataggio miscela', () => {
  it('spento, tipo che non è un trattamento: nessun conserva', async () => {
    document.body.innerHTML = '<select id="lavoro-tipo-lavoro"><option selected>Potatura</option></select>';
    const esito = await miscelaPrevistaPerSalvataggio({}, 't', '2026-08-01', 'Potatura', null, spento);
    expect(esito.annullato).toBe(false);
    expect(esito.conserva).toBeUndefined();
    expect(esito.miscela).toBeNull();
  });

  it('acceso senza modulo: non chiede conferma e conserva i campi già salvati', async () => {
    const confirmFn = vi.fn(() => false);
    const esito = await miscelaPrevistaPerSalvataggio({}, 't', '2026-08-01', 'Trattamento antiparassitario', null, {
      ...accesoSenza,
      confirmFn
    });
    expect(confirmFn).not.toHaveBeenCalled();
    expect(esito.annullato).toBe(false);
    expect(esito.conserva).toBe(true);
  });

  it('acceso con modulo non marca conserva', async () => {
    document.body.innerHTML = '<select id="lavoro-tipo-lavoro"><option selected>Potatura</option></select>';
    const esito = await miscelaPrevistaPerSalvataggio({}, 't', '2026-08-01', 'Potatura', null, accesoCon);
    expect(esito.conserva).toBeUndefined();
  });
});

describe('creazione record', () => {
  beforeEach(() => {
    resetStore();
    vi.clearAllMocks();
    mocks.codice = 'trattamenti';
    mocks.prodotti = [];
    mocks.campagneSeminativo = [{
      id: 'camp1',
      terrenoId: 'ter-grano',
      campagna: '2025/2026',
      colturaNome: 'Grano'
    }];
    mocks.campagneOrticole = [{
      id: 'orto-c1',
      terrenoId: 'ter-orto',
      campagna: '2025/2026',
      ciclo: 1,
      colturaNome: 'Pomodoro',
      stato: 'in_ciclo'
    }];
    mocks.terreno = { id: 'ter-grano', coltura: 'Grano', superficie: '2' };
    mocks.lavoro = lavoroBase();
    mocks.attivita = null;
  });

  it('spento: seminativo crea ancora il record', async () => {
    const id = await seminativo.createTrattamentoFromLavoro('lav-1', spento);
    expect(id).toBe('trat-1');
    expect(createDocument).toHaveBeenCalledTimes(1);
  });

  it('acceso senza modulo: nessun nuovo fitosanitario; il record già collegato non si tocca', async () => {
    const id = await seminativo.createTrattamentoFromLavoro('lav-1', spento);
    createDocument.mockClear();
    updateDocument.mockClear();
    const diNuovo = await seminativo.createTrattamentoFromLavoro('lav-1', accesoSenza);
    expect(diNuovo).toBe(id);
    expect(createDocument).not.toHaveBeenCalled();
    expect(updateDocument).not.toHaveBeenCalled();

    resetStore();
    const niente = await seminativo.createTrattamentoFromLavoro('lav-1', accesoSenza);
    expect(niente).toBeNull();
    expect(createDocument).not.toHaveBeenCalled();
  });

  it('acceso con modulo o in prova: seminativo crea', async () => {
    expect(await seminativo.createTrattamentoFromLavoro('lav-1', accesoCon)).toBe('trat-1');
    resetStore();
    expect(await seminativo.createTrattamentoFromLavoro('lav-1', accesoProva)).toBe('trat-1');
  });

  it('concimazione, acceso senza modulo: seminativo e orticole creano e risincronizzano', async () => {
    mocks.codice = 'concimazione';
    mocks.lavoro = lavoroBase({ tipoLavoro: 'Concimazione meccanica a pieno campo' });
    const id = await seminativo.createTrattamentoFromLavoro('lav-1', accesoSenza);
    expect(id).toBe('trat-1');
    updateDocument.mockClear();
    const sync = await seminativo.createTrattamentoFromLavoro('lav-1', accesoSenza);
    expect(sync).toBe(id);
    expect(updateDocument).toHaveBeenCalled();

    mocks.lavoro = lavoroBase({
      id: 'lav-orto',
      tipoLavoro: 'Concimazione meccanica a pieno campo',
      terrenoId: 'ter-orto'
    });
    mocks.terreno = { id: 'ter-orto', coltura: 'Pomodoro', superficie: '1' };
    const orto = await orticole.createTrattamentoFromLavoro('lav-orto', accesoSenza);
    expect(orto).toBeTruthy();
    expect(store.docs.get('trattamentiOrticole/' + orto).campagnaId).toBe('orto-c1');
  });

  it('Completa concimazione: il salvataggio diretto resta scrivibile e scarica', async () => {
    setMovimentoConId.mockClear();
    const id = await seminativo.saveTrattamentoSeminativo({
      campagnaId: 'camp1',
      lavoroId: 'lav-completa',
      terrenoId: 'ter-grano',
      data: new Date('2026-04-15T08:00:00Z'),
      tipoLavoro: 'Concimazione meccanica a pieno campo',
      prodotti: [{ prodottoId: 'p1', prodotto: 'Urea', quantita: 10, costo: 20 }],
      operatore: 'op1',
      superficieTrattata: 2
    }, { registraScaricoMagazzino: true, ...accesoSenza });
    expect(id).toBeTruthy();
    expect(setMovimentoConId).toHaveBeenCalled();
    expect(store.docs.get('trattamentiSeminativo/' + id).prodotto).toBe('Urea');
  });

  it('vigneto e frutteto: acceso senza modulo non crea; concimazione sì; attività idem', async () => {
    mocks.terreno = { id: 'ter-vite', coltura: 'Vite', superficie: '1' };
    mocks.lavoro = lavoroBase({ terrenoId: 'ter-vite' });
    expect(await vigneto.createTrattamentoFromLavoro('lav-1', accesoSenza)).toBeNull();
    expect(await vigneto.createTrattamentoFromLavoro('lav-1', accesoCon)).toBeTruthy();

    mocks.codice = 'concimazione';
    mocks.lavoro = lavoroBase({ tipoLavoro: 'Concimazione', terrenoId: 'ter-vite' });
    resetStore();
    expect(await vigneto.createTrattamentoFromLavoro('lav-conc', accesoSenza)).toBeTruthy();

    mocks.codice = 'trattamenti';
    mocks.terreno = { id: 'ter-pesco', coltura: 'Pesco', superficie: '1' };
    mocks.lavoro = lavoroBase({ terrenoId: 'ter-pesco' });
    resetStore();
    expect(await frutteto.createTrattamentoFromLavoro('lav-1', accesoSenza)).toBeNull();
    expect(await frutteto.createTrattamentoFromLavoro('lav-1', spento)).toBeTruthy();

    mocks.attivita = {
      id: 'att-1',
      tipoLavoro: 'Trattamento antiparassitario',
      terrenoId: 'ter-vite',
      data: '2026-04-15',
      descrizione: 'diario'
    };
    mocks.terreno = { id: 'ter-vite', coltura: 'Vite', superficie: '1' };
    expect(await vigneto.createTrattamentoFromAttivita('att-1', accesoSenza)).toBeNull();
    mocks.attivita.tipoLavoro = 'Concimazione';
    mocks.codice = 'concimazione';
    expect(await vigneto.createTrattamentoFromAttivita('att-1', accesoSenza)).toBeTruthy();
  });
});

describe('carenza, campo, pagina, magazzino', () => {
  const ora = new Date('2026-12-12T12:00:00Z');

  it('carenza: spento calcola; acceso senza modulo nasconde e non legge', async () => {
    const box = document.createElement('div');
    box.id = 'avviso-carenza-raccolta';
    const spentoEsito = await aggiornaAvvisoCarenzaRaccolta({
      box,
      dataRaccolta: '2026-09-01',
      coltura: 'vite',
      trattamenti: [],
      terrenoId: 't1',
      lavori: [],
      ...spento
    });
    expect(spentoEsito).toBeTruthy();

    const box2 = document.createElement('div');
    box2.id = 'lavoro-avviso-carenza';
    const esito = await aggiornaAvvisoCarenzaRaccolta({
      box: box2,
      dataRaccolta: '2026-09-01',
      trattamenti: [{ prodotti: [{ nome: 'Rame', prodotto: 'Rame' }] }],
      terrenoId: 't1',
      lavori: [],
      ...accesoSenza
    });
    expect(esito).toBeNull();
    expect(box2.hidden).toBe(true);
    expect(box2.textContent).toBe('');

    const box3 = document.createElement('div');
    const daRiga = await aggiornaAvvisoCarenzaDaRiga({
      box: box3,
      dataRaccolta: '2026-09-01',
      terrenoId: 't1',
      ...accesoSenza
    });
    expect(daRiga).toBeNull();
    expect(box3.hidden).toBe(true);
  });

  it('campo: spento mostra la miscela; acceso senza modulo svuota e nasconde', async () => {
    const fase2 = await apiFase2();
    const host = document.createElement('div');
    const miscela = { prodotti: [{ nome: 'Rame', dosePerEttaro: 1, quantita: 2 }], ettolitriPerEttaro: 3, ettolitriTotali: 6 };
    const traduci = (key) => key;
    const visibile = await fase2.mostraMiscelaCampo(host, miscela, traduci, spento);
    expect(visibile.visibile).toBe(true);
    expect(host.hidden).toBe(false);
    expect(host.innerHTML).toContain('Rame');

    const conProdotti = await fase2.mostraMiscelaCampo(host, miscela, traduci, accesoSenza);
    expect(conProdotti.visibile).toBe(true);
    expect(host.hidden).toBe(false);
    expect(host.innerHTML).toContain('Rame');

    const nascosto = await fase2.mostraMiscelaCampo(host, { prodotti: [] }, traduci, accesoSenza);
    expect(nascosto.visibile).toBe(false);
    expect(host.hidden).toBe(true);
    expect(host.innerHTML).toBe('');
  });

  it('storico base nasconde prodotto, costo, riferimento, avvisi e azioni', async () => {
    const fase2 = await apiFase2();
    const table = document.createElement('table');
    const tr = document.createElement('tr');
    for (let i = 0; i < 10; i += 1) {
      const td = document.createElement('td');
      td.textContent = String(i);
      tr.appendChild(td);
    }
    table.appendChild(tr);
    fase2.applicaColonneStoricoBase(table);
    const celle = [...tr.children];
    expect(celle[0].style.display).toBe('');
    expect(celle[1].style.display).toBe('');
    expect(celle[2].style.display).toBe('');
    expect(celle[3].style.display).toBe('');
    expect(celle[5].style.display).toBe('');
    expect(celle[4].style.display).toBe('');
    [6, 7, 8, 9].forEach((i) => expect(celle[i].style.display).toBe('none'));
  });

  it('scarico: spento scrive; acceso senza modulo non crea e non rimuove; concimazione scrive', async () => {
    const oraMov = ora;
    const base = {
      modulo: 'vigneto',
      colturaId: 'v1',
      trattamentoId: 'tr1',
      dataTrattamento: oraMov,
      prodotti: [{ prodottoId: 'p1', quantita: 2, costo: 4 }],
      registraScaricoMagazzino: true,
      previousMovimentoIds: ['mov-vecchio']
    };
    deleteMovimento.mockClear();
    setMovimentoConId.mockClear();
    const spentoScarico = await syncScarichiMagazzinoTrattamento({ ...base, categoria: 'trattamenti', ...spento });
    expect(spentoScarico.saltato).toBeUndefined();
    expect(spentoScarico.movimentoIds.length).toBeGreaterThan(0);
    expect(setMovimentoConId).toHaveBeenCalled();

    deleteMovimento.mockClear();
    setMovimentoConId.mockClear();
    const fermo = await syncScarichiMagazzinoTrattamento({ ...base, categoria: 'trattamenti', ...accesoSenza });
    expect(fermo.saltato).toBe(true);
    expect(fermo.movimentoIds).toEqual(['mov-vecchio']);
    expect(deleteMovimento).not.toHaveBeenCalled();
    expect(setMovimentoConId).not.toHaveBeenCalled();

    setMovimentoConId.mockClear();
    const concime = await syncScarichiMagazzinoTrattamento({ ...base, categoria: 'concimazione', ...accesoSenza });
    expect(concime.saltato).toBeUndefined();
    expect(setMovimentoConId).toHaveBeenCalled();

    setMovimentoConId.mockClear();
    const pagato = await syncScarichiMagazzinoTrattamento({ ...base, categoria: 'trattamenti', ...accesoCon });
    expect(pagato.saltato).toBeUndefined();
    expect(setMovimentoConId).toHaveBeenCalled();
  });
});

/**
 * Chiusura bloccante, marcatore magazzino, scarico parallelo, repair mirato.
 * Firestore finto in memoria; servizi coltura reali.
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const store = new Map();
const key = (coll, id) => `${coll}/${id}`;
const failOnceProdotto = { id: null, remaining: 0 };
const scritture = [];
const lettureColl = [];

function docMatches(row, where) {
  return (Array.isArray(where) ? where : []).every(([field, op, value]) => {
    if (op === '==') return String(row[field] ?? '') === String(value ?? '');
    return true;
  });
}

vi.mock('../core/services/firebase-service.js', () => ({
  getDocumentData: vi.fn(async (coll, id) => (store.has(key(coll, id)) ? { id, ...store.get(key(coll, id)) } : null)),
  getCollectionData: vi.fn(async (coll, options = {}) => {
    lettureColl.push({ coll, where: options.where || [] });
    const where = Array.isArray(options.where) ? options.where : [];
    const out = [];
    store.forEach((doc, k) => {
      if (!k.startsWith(coll + '/')) return;
      const id = k.slice(coll.length + 1);
      if (!id || id.includes('/')) return;
      const row = { id, ...doc };
      if (docMatches(row, where)) out.push(row);
    });
    return out;
  }),
  updateDocument: vi.fn(async (coll, id, data) => {
    scritture.push({ tipo: 'updateDocument', coll, id, data });
    store.set(key(coll, id), { ...(store.get(key(coll, id)) || {}), ...data });
  }),
  createDocument: vi.fn(async (coll, data) => {
    const id = `auto-${store.size + 1}`;
    scritture.push({ tipo: 'createDocument', coll, id, data });
    store.set(key(coll, id), { ...data });
    return id;
  }),
  getDocument: vi.fn((coll, id) => ({ coll, id })),
  serverTimestamp: vi.fn(() => 'ts'),
  dateToTimestamp: (d) => d,
  timestampToDate: (t) => (t && t.toDate ? t.toDate() : t),
  Timestamp: { now: () => ({ seconds: 1, nanoseconds: 0 }), fromDate: (d) => d },
  doc: vi.fn((...args) => {
    const id = args[args.length - 1];
    const coll = args[args.length - 2];
    return { coll, id, path: args.join('/') };
  }),
  getDoc: vi.fn(async (ref) => {
    const data = store.get(key(ref.coll, ref.id));
    return { exists: () => !!data, data: () => (data ? { ...data } : undefined), id: ref.id };
  }),
  updateDoc: vi.fn(async (ref, data) => {
    scritture.push({ tipo: 'updateDoc', coll: ref.coll, id: ref.id, data });
    store.set(key(ref.coll, ref.id), { ...(store.get(key(ref.coll, ref.id)) || {}), ...data });
  }),
  addDoc: vi.fn(async (_coll, data) => {
    const id = `att-${store.size + 1}`;
    store.set(key('attivita', id), { ...data });
    return { id };
  }),
  collection: vi.fn(() => ({})),
  query: vi.fn(),
  where: vi.fn(),
  getDocs: vi.fn(async () => ({ docs: [], forEach: () => {} })),
  deleteField: vi.fn(() => 'DELETE'),
  deleteDocument: vi.fn(async (coll, id) => {
    store.delete(key(coll, id));
  }),
  getCollection: vi.fn(() => ({})),
  getDb: vi.fn(() => ({})),
  writeBatch: vi.fn(() => ({ set: vi.fn(), update: vi.fn(), delete: vi.fn(), commit: vi.fn(async () => {}) })),
  runFirestoreTransaction: vi.fn(async (fn) => {
    const pending = [];
    const tx = {
      get: async (ref) => {
        const data = store.get(key(ref.coll, ref.id));
        return { exists: () => !!data, data: () => (data ? { ...data } : undefined), id: ref.id };
      },
      set: (ref, data) => pending.push(() => {
        if (ref.coll === 'movimentiMagazzino' && failOnceProdotto.remaining > 0 && data && data.prodottoId === failOnceProdotto.id) {
          failOnceProdotto.remaining -= 1;
          throw new Error('rete scarico');
        }
        scritture.push({ tipo: 'setMovimento', coll: ref.coll, id: ref.id, data });
        store.set(key(ref.coll, ref.id), { ...(store.get(key(ref.coll, ref.id)) || {}), ...data });
      }),
      update: (ref, data) => pending.push(() => {
        store.set(key(ref.coll, ref.id), { ...(store.get(key(ref.coll, ref.id)) || {}), ...data });
      }),
      delete: (ref) => pending.push(() => {
        store.delete(key(ref.coll, ref.id));
      })
    };
    const result = await fn(tx);
    pending.forEach((op) => op());
    return result;
  })
}));

vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: vi.fn(() => 't1'),
  getCurrentUser: vi.fn(() => ({ uid: 'u1' })),
  getCurrentTenant: vi.fn(async () => ({
    id: 't1',
    modules: ['magazzino', 'trattamenti', 'vigneto', 'frutteto', 'seminativo', 'orticole'],
    moduleTrials: {}
  })),
  hasModuleAccess: vi.fn(async () => true)
}));

vi.mock('../core/services/auth-service.js', () => ({
  getCurrentUserData: vi.fn(() => ({ id: 'mgr1', ruoli: ['manager'] }))
}));

vi.mock('../core/services/lavoro-macchine-lifecycle.js', () => ({
  liberaMacchineDaLavoro: vi.fn(async () => undefined)
}));

vi.mock('../core/admin/js/gestione-lavori-utils.js', () => ({
  showAlert: vi.fn(),
  applyLavoroFormContoTerziDaPianificareLock: vi.fn(),
  resetLavoroFormContoTerziLock: vi.fn(),
  syncRequiredConVisibilita: vi.fn(),
  etichettaCampoLavoro: vi.fn(),
  primoCampoVisibileNonValido: vi.fn()
}));

vi.mock('../core/services/plan-limits-service.js', () => ({
  assertCanCreateAttivita: vi.fn(async () => ({ ok: true })),
  assertCanCreateTerreno: vi.fn(async () => ({ ok: true }))
}));

import { chiudiLavoroEScaricaMagazzino } from '../core/services/lavoro-trattamento-scarico-chiusura.js';
import { repairSospesiConRipresaGiaCompletata } from '../core/services/lavori-service.js';
import { resetLockChiusuraPerTest, entraLockChiusura, esciLockChiusura } from '../core/services/chiusura-lavoro-lock.js';
import {
  resetAttesaChiusuraLavoroPerTest,
  beforeUnloadChiusuraLavoroAttivo,
  attesaChiusuraLavoroAttiva,
  MESSAGGIO_ATTESA_CHIUSURA_LAVORO
} from '../shared/js/chiusura-lavoro-attesa.js';
import { findTrattamentoByLavoroId as findVigneto } from '../modules/vigneto/services/trattamenti-vigneto-service.js';
import { findTrattamentoByLavoroId as findFrutteto } from '../modules/frutteto/services/trattamenti-frutteto-service.js';
import { showAlert } from '../core/admin/js/gestione-lavori-utils.js';
import * as magazzinoScarico from '../modules/magazzino/services/trattamento-scarico-magazzino-service.js';

const COLTURE = {
  vigneto: { coltura: 'vite', terrenoId: 'vigneto-1', impiantoColl: 'vigneti', impiantoId: 'v1', schedaColl: 'vigneti/v1/trattamenti' },
  frutteto: { coltura: 'melo', terrenoId: 'frutteto-1', impiantoColl: 'frutteti', impiantoId: 'f1', schedaColl: 'frutteti/f1/trattamenti' },
  seminativo: { coltura: 'grano', terrenoId: 'seminativo-1', impiantoColl: 'seminativi', impiantoId: 's1', schedaColl: 'trattamentiSeminativo' },
  orticole: { coltura: 'zucchina', terrenoId: 'orto-1', impiantoColl: 'campagneOrticole', impiantoId: 'o1', schedaColl: 'trattamentiOrticole' },
  olivo: { coltura: 'olivo', terrenoId: 'olivo-1', impiantoColl: null, impiantoId: null, schedaColl: null }
};

const CATEGORIE = {
  trattamento: { tipoLavoro: 'Trattamento', p1: { id: 'rame', nome: 'Rame', dose: 2 }, p2: { id: 'zolfo', nome: 'Zolfo', dose: 3 } },
  concimazione: { tipoLavoro: 'Concimazione minerale', p1: { id: 'nitrato', nome: 'Nitrato', dose: 10 }, p2: { id: 'urea', nome: 'Urea', dose: 5 } },
  fertirrigazione: { tipoLavoro: 'Fertirrigazione', p1: { id: 'fert1', nome: 'Fert A', dose: 4 }, p2: { id: 'fert2', nome: 'Fert B', dose: 6 } }
};

function movimentiUscita() {
  return [...store.entries()]
    .filter(([k]) => k.startsWith('movimentiMagazzino/'))
    .map(([k, v]) => ({ id: k.slice('movimentiMagazzino/'.length), ...v }))
    .filter((m) => String(m.tipo || '').toLowerCase() === 'uscita');
}

function quantitaLavoroProdotto(lavoroId, prodottoId) {
  return movimentiUscita()
    .filter((m) => m.lavoroId === lavoroId && m.prodottoId === prodottoId)
    .reduce((s, m) => s + Number(m.quantita), 0);
}

function seedBase(colturaKey, categoriaKey, opts = {}) {
  const coltura = COLTURE[colturaKey];
  const cat = CATEGORIE[categoriaKey];
  const padreHa = opts.padreHa != null ? opts.padreHa : 0.85;
  const ripresaHa = opts.ripresaHa != null ? opts.ripresaHa : 1;
  const superficie = opts.superficie != null ? opts.superficie : 1.85;
  store.set(key('tenants', 't1'), {
    modules: ['magazzino', 'trattamenti', 'vigneto', 'frutteto', 'seminativo', 'orticole'],
    moduleTrials: {}
  });
  store.set(key('prodotti', cat.p1.id), { nome: cat.p1.nome, unitaMisura: 'kg', giacenza: 200, attivo: true });
  store.set(key('prodotti', cat.p2.id), { nome: cat.p2.nome, unitaMisura: 'kg', giacenza: 200, attivo: true });
  store.set(key('terreni', coltura.terrenoId), {
    nome: 'Campo prova',
    superficie,
    coltura: coltura.coltura,
    polygonCoords: [
      { lat: 44.10, lng: 11.10 },
      { lat: 44.11, lng: 11.10 },
      { lat: 44.11, lng: 11.11 }
    ]
  });
  if (coltura.impiantoColl) {
    store.set(key(coltura.impiantoColl, coltura.impiantoId), {
      terrenoId: coltura.terrenoId,
      nome: 'Impianto',
      specie: coltura.coltura,
      tipoPalo: 'legno',
      destinazioneUva: 'vino'
    });
  }
  const miscelaPadre = {
    prodotti: [
      { prodottoId: cat.p1.id, nome: cat.p1.nome, dosePerEttaro: cat.p1.dose, unita: 'kg', quantita: cat.p1.dose * superficie },
      { prodottoId: cat.p2.id, nome: cat.p2.nome, dosePerEttaro: cat.p2.dose, unita: 'kg', quantita: cat.p2.dose * superficie }
    ]
  };
  const miscelaRipresa = {
    prodotti: [
      { prodottoId: cat.p1.id, nome: cat.p1.nome, dosePerEttaro: cat.p1.dose, unita: 'kg', quantita: cat.p1.dose * ripresaHa },
      { prodottoId: cat.p2.id, nome: cat.p2.nome, dosePerEttaro: cat.p2.dose, unita: 'kg', quantita: cat.p2.dose * ripresaHa }
    ]
  };
  store.set(key('lavori', 'padre'), {
    nome: cat.tipoLavoro,
    tipoLavoro: cat.tipoLavoro,
    terrenoId: coltura.terrenoId,
    stato: opts.padreStato || 'sospeso',
    dataInizio: '2026-12-20',
    percentualeCompletamento: 46,
    superficieTotaleLavorata: padreHa,
    superficieEseguitaPrimaRipresa: padreHa,
    superficieRimanente: ripresaHa,
    operaioId: 'op1',
    miscelaPrevista: miscelaPadre,
    magazzinoMovimentoIds: opts.padreMovimenti || null,
    chiusuraMagazzino: opts.padreMarcatore || null
  });
  store.set(key('lavori', 'rip'), {
    nome: cat.tipoLavoro + ' (ripresa)',
    tipoLavoro: cat.tipoLavoro,
    terrenoId: coltura.terrenoId,
    stato: opts.ripresaStato || 'in_corso',
    dataInizio: '2026-12-22',
    superficieRipresaHa: ripresaHa,
    superficieRimanente: ripresaHa,
    operaioId: 'op1',
    lavoroRadiceId: 'padre',
    ripresaDaLavoroId: 'padre',
    miscelaPrevista: miscelaRipresa,
    magazzinoMovimentoIds: opts.ripresaMovimenti || null,
    chiusuraMagazzino: opts.ripresaMarcatore || null
  });
  if (opts.conScheda !== false && coltura.schedaColl) {
    store.set(key(coltura.schedaColl, 'sch-padre'), {
      lavoroId: 'padre',
      vignetoId: coltura.impiantoId,
      fruttetoId: coltura.impiantoId,
      campagnaId: coltura.impiantoId,
      data: '2026-12-20',
      prodotti: [
        { prodottoId: cat.p1.id, nome: cat.p1.nome, quantita: cat.p1.dose * padreHa },
        { prodottoId: cat.p2.id, nome: cat.p2.nome, quantita: cat.p2.dose * padreHa }
      ]
    });
    store.set(key(coltura.schedaColl, 'sch-rip'), {
      lavoroId: 'rip',
      vignetoId: coltura.impiantoId,
      fruttetoId: coltura.impiantoId,
      campagnaId: coltura.impiantoId,
      data: '2026-12-22',
      prodotti: [
        { prodottoId: cat.p1.id, nome: cat.p1.nome, quantita: cat.p1.dose * ripresaHa },
        { prodottoId: cat.p2.id, nome: cat.p2.nome, quantita: cat.p2.dose * ripresaHa }
      ]
    });
  }
  return [
    { id: 'padre', ...store.get(key('lavori', 'padre')) },
    { id: 'rip', ...store.get(key('lavori', 'rip')) }
  ];
}

function holdChiusura() {
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  globalThis.__gfvHoldChiusuraPerTest = () => pending;
  return () => release();
}

async function attendi(cond, timeoutMs = 2000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (cond()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error('attesa scaduta');
}

beforeEach(() => {
  store.clear();
  scritture.length = 0;
  lettureColl.length = 0;
  failOnceProdotto.id = null;
  failOnceProdotto.remaining = 0;
  vi.clearAllMocks();
  resetLockChiusuraPerTest();
  resetAttesaChiusuraLavoroPerTest();
  delete globalThis.__gfvHoldChiusuraPerTest;
  window.confirm = vi.fn(() => true);
  window.applyFilters = vi.fn();
  window.renderLavori = vi.fn();
  document.body.innerHTML = '';
});

describe('interruzione dopo il primo prodotto', () => {
  it('lascia il marcatore e il repair completa Zolfo, padre e pulizia', async () => {
    seedBase('vigneto', 'trattamento', { conScheda: true });
    store.set(key('lavori', 'rip'), {
      ...store.get(key('lavori', 'rip')),
      stato: 'completato',
      percentualeCompletamento: 100
    });
    failOnceProdotto.id = 'zolfo';
    failOnceProdotto.remaining = 20;
    await chiudiLavoroEScaricaMagazzino('rip', { origine: 'test-interrotto', tenantId: 't1', isParziale: false });
    expect(store.get(key('lavori', 'rip')).chiusuraMagazzino).toBe('in_corso');
    expect(quantitaLavoroProdotto('rip', 'rame')).toBeCloseTo(2, 5);
    expect(quantitaLavoroProdotto('rip', 'zolfo')).toBe(0);

    failOnceProdotto.remaining = 0;
    const lavoriList = [
      { id: 'padre', ...store.get(key('lavori', 'padre')) },
      { id: 'rip', ...store.get(key('lavori', 'rip')) }
    ];
    await repairSospesiConRipresaGiaCompletata(lavoriList, 't1');
    expect(quantitaLavoroProdotto('rip', 'zolfo')).toBeCloseTo(3, 5);
    expect(store.get(key('lavori', 'padre')).stato).toBe('completato');
    expect(quantitaLavoroProdotto('padre', 'rame')).toBeCloseTo(1.7, 5);
    expect(quantitaLavoroProdotto('padre', 'zolfo')).toBeCloseTo(2.55, 5);
    expect(store.get(key('lavori', 'rip')).chiusuraMagazzino).toBeFalsy();
    expect(store.get(key('lavori', 'padre')).chiusuraMagazzino).toBeFalsy();
  });
});

describe('completaLavoroRapido bloccante', () => {
  it('non dipinge Completato finché lo scarico non finisce, anche in errore', async () => {
    const lavoriList = seedBase('vigneto', 'trattamento', { conScheda: true });
    document.body.innerHTML = `<button type="button" onclick="completaLavoro('rip')">Completa</button>`;
    const btn = document.querySelector('button');
    const release = holdChiusura();
    const { completaLavoroRapido } = await import('../core/admin/js/gestione-lavori-events.js');
    const pending = completaLavoroRapido('rip', lavoriList, 't1', {}, { id: 'mgr1' }, async () => {});
    await attendi(() => attesaChiusuraLavoroAttiva());
    expect(window.applyFilters).not.toHaveBeenCalled();
    expect(showAlert).not.toHaveBeenCalledWith('Lavoro completato.', 'success');
    expect(btn.disabled).toBe(true);
    expect(beforeUnloadChiusuraLavoroAttivo()).toBe(true);
    expect(document.getElementById('gfv-chiusura-lavoro-attesa').textContent).toContain(MESSAGGIO_ATTESA_CHIUSURA_LAVORO);
    expect(lavoriList[1].stato).not.toBe('completato');
    release();
    await pending;
    expect(window.applyFilters).toHaveBeenCalled();
    expect(btn.disabled).toBe(false);
    expect(beforeUnloadChiusuraLavoroAttivo()).toBe(false);
    expect(attesaChiusuraLavoroAttiva()).toBe(false);

    resetAttesaChiusuraLavoroPerTest();
    const lavoriList2 = seedBase('vigneto', 'trattamento', { conScheda: true });
    document.body.innerHTML = `<button type="button" onclick="completaLavoro('rip')">Completa</button>`;
    globalThis.__gfvHoldChiusuraPerTest = async () => { throw new Error('scarico interrotto'); };
    await completaLavoroRapido('rip', lavoriList2, 't1', {}, { id: 'mgr1' }, async () => {});
    expect(beforeUnloadChiusuraLavoroAttivo()).toBe(false);
    expect(document.querySelector('button').disabled).toBe(false);
  });
});

describe('Approva, Modifica e Diario bloccanti', () => {
  it('Approva tiene attesa e beforeunload fino a fine scarico', async () => {
    const lavoriList = seedBase('vigneto', 'trattamento', {
      ripresaStato: 'completato_da_approvare',
      conScheda: true
    });
    document.body.innerHTML = `<button type="button" onclick="approvaLavoro('rip')">Approva</button>`;
    const btn = document.querySelector('button');
    const release = holdChiusura();
    const { approvaLavoro } = await import('../core/admin/js/gestione-lavori-events.js');
    const pending = approvaLavoro('rip', lavoriList, 't1', {}, { id: 'mgr1' }, false, false, null, null, null, async () => {}, null);
    await attendi(() => attesaChiusuraLavoroAttiva());
    expect(btn.disabled).toBe(true);
    expect(beforeUnloadChiusuraLavoroAttivo()).toBe(true);
    release();
    await pending;
    expect(btn.disabled).toBe(false);
    expect(beforeUnloadChiusuraLavoroAttivo()).toBe(false);
  });

  it('Diario tiene attesa e beforeunload fino a fine scarico', async () => {
    const lavoriList = seedBase('vigneto', 'trattamento', { conScheda: true });
    document.body.innerHTML = `
      <input id="rapido-cliente-rip" value="" />
      <input id="rapido-lavoro-rip" value="rip" />
      <input id="rapido-terreno-rip" value="vigneto-1" />
      <input id="rapido-tipo-lavoro-rip" value="Trattamento" />
      <input id="rapido-data-rip" value="2026-12-22" />
      <input id="rapido-ora-inizio-rip" value="08:00" />
      <input id="rapido-ora-fine-rip" value="10:00" />
      <input id="rapido-pause-rip" value="0" />
      <textarea id="rapido-note-rip"></textarea>
      <input id="rapido-lavoro-terminato-rip" type="checkbox" checked />
      <form id="form-rapido-rip"></form>
      <button type="button" onclick="salvaAttivitaRapida('rip')">Salva Attività</button>
    `;
    const btn = document.querySelector('button');
    const release = holdChiusura();
    const { salvaAttivitaRapida } = await import('../core/js/attivita-events.js');
    const pending = salvaAttivitaRapida({
      lavoroId: 'rip',
      currentTenantId: 't1',
      clientiList: [],
      terreni: [{
        id: 'vigneto-1',
        nome: 'Campo prova',
        superficie: 1.85,
        coltura: 'vite',
        polygonCoords: [
          { lat: 44.10, lng: 11.10 },
          { lat: 44.11, lng: 11.10 },
          { lat: 44.11, lng: 11.11 }
        ]
      }],
      hasParcoMacchineModule: false,
      macchineList: [],
      lavoriList,
      hasContoTerziModule: false,
      isContoTerziMode: false,
      attivita: [],
      filteredAttivita: [],
      showAlert: vi.fn(),
      serverTimestamp: () => 'ts',
      getAttivitaCollection: () => ({}),
      addDoc: async (_c, data) => {
        store.set(key('attivita', 'att-1'), data);
        return { id: 'att-1' };
      },
      doc: (...args) => ({ coll: args[args.length - 2], id: args[args.length - 1] }),
      updateDoc: async (ref, data) => {
        store.set(key(ref.coll, ref.id), { ...(store.get(key(ref.coll, ref.id)) || {}), ...data });
      },
      getDoc: async (ref) => {
        const data = store.get(key(ref.coll, ref.id));
        return { exists: () => !!data, data: () => data };
      },
      db: {},
      updateMacchinaStato: async () => {},
      generaVoceDiarioContoTerzi: async () => {},
      loadLavoriContoTerzi: async () => {},
      loadAttivita: async () => {},
      applyContoTerziFilter: () => {},
      renderAttivita: () => {},
      toggleFormRapido: () => {}
    });
    await attendi(() => attesaChiusuraLavoroAttiva());
    expect(btn.disabled).toBe(true);
    expect(beforeUnloadChiusuraLavoroAttivo()).toBe(true);
    release();
    await pending;
    expect(btn.disabled).toBe(false);
    expect(beforeUnloadChiusuraLavoroAttivo()).toBe(false);
  });

  it('Modifica riabilita Salva solo dopo lo scarico', async () => {
    const lavoriList = seedBase('vigneto', 'trattamento', { conScheda: true });
    document.body.innerHTML = `
      <form id="lavoro-form">
        <input id="lavoro-nome" value="Trattamento (ripresa)" />
        <input id="lavoro-terreno" value="vigneto-1" />
        <input id="lavoro-categoria-principale" value="cat-tratt" />
        <input id="lavoro-sottocategoria" value="" />
        <input id="lavoro-tipo-lavoro" value="Trattamento" />
        <input id="lavoro-data-inizio" value="2026-12-22" />
        <input id="lavoro-durata" value="1" />
        <select id="lavoro-stato"><option value="completato" selected>Completato</option></select>
        <textarea id="lavoro-note"></textarea>
        <input type="radio" name="tipo-assegnazione" value="autonomo" checked />
        <input id="lavoro-operaio" value="op1" />
        <input id="lavoro-caposquadra" value="" />
        <button type="submit">Salva</button>
      </form>
    `;
    const btn = document.querySelector('#lavoro-form button[type="submit"]');
    btn.disabled = true;
    const release = holdChiusura();
    const { salvaLavoroCorpo } = await import('../core/admin/js/gestione-lavori-events.js');
    const state = {
      currentLavoroId: 'rip',
      lavoriList,
      hasManodoperaModule: true,
      hasParcoMacchineModule: false,
      terreniList: [{
        id: 'vigneto-1',
        superficie: 1.85,
        coltura: 'vite',
        polygonCoords: [
          { lat: 44.10, lng: 11.10 },
          { lat: 44.11, lng: 11.10 },
          { lat: 44.11, lng: 11.11 }
        ]
      }]
    };
    const pending = salvaLavoroCorpo(
      state,
      () => {},
      't1',
      {},
      { id: 'mgr1' },
      () => {},
      async () => {},
      async () => {},
      async () => {},
      async () => {},
      async () => {},
      async () => {}
    );
    await attendi(() => attesaChiusuraLavoroAttiva());
    expect(btn.disabled).toBe(true);
    release();
    await pending;
    expect(btn.disabled).toBe(false);
  });
});

describe('miscela in parallelo e scarico padre una volta', () => {
  it('scarica entrambi i prodotti della miscela', async () => {
    seedBase('vigneto', 'trattamento', { conScheda: true });
    store.set(key('lavori', 'rip'), {
      ...store.get(key('lavori', 'rip')),
      stato: 'completato',
      percentualeCompletamento: 100
    });
    await chiudiLavoroEScaricaMagazzino('rip', { origine: 'test-parallelo', tenantId: 't1', isParziale: false });
    expect(quantitaLavoroProdotto('rip', 'rame')).toBeCloseTo(2, 5);
    expect(quantitaLavoroProdotto('rip', 'zolfo')).toBeCloseTo(3, 5);
  });

  it('scarica il padre una sola volta per chiusura', async () => {
    seedBase('vigneto', 'trattamento', { conScheda: true });
    store.set(key('lavori', 'rip'), {
      ...store.get(key('lavori', 'rip')),
      stato: 'completato',
      percentualeCompletamento: 100
    });
    const spy = vi.spyOn(magazzinoScarico, 'syncScarichiMagazzinoTrattamento');
    await chiudiLavoroEScaricaMagazzino('rip', { origine: 'test-padre-unico', tenantId: 't1', isParziale: false });
    const chiamatePadre = spy.mock.calls.filter((args) => args[0] && args[0].lavoroId === 'padre');
    expect(chiamatePadre.length).toBe(1);
    spy.mockRestore();
  });
});

describe('repair mirato', () => {
  it('salta 10 catene complete senza scritture e sistema solo quella pendente', async () => {
    const lavoriList = [];
    store.set(key('tenants', 't1'), {
      modules: ['magazzino', 'trattamenti', 'vigneto'],
      moduleTrials: {}
    });
    store.set(key('prodotti', 'rame'), { nome: 'Rame', unitaMisura: 'kg', giacenza: 200, attivo: true });
    store.set(key('prodotti', 'zolfo'), { nome: 'Zolfo', unitaMisura: 'kg', giacenza: 200, attivo: true });
    for (let i = 0; i < 10; i += 1) {
      const padreId = `padre-${i}`;
      const ripId = `rip-${i}`;
      const miscela = {
        prodotti: [
          { prodottoId: 'rame', nome: 'Rame', dosePerEttaro: 2, quantita: 2 },
          { prodottoId: 'zolfo', nome: 'Zolfo', dosePerEttaro: 3, quantita: 3 }
        ]
      };
      store.set(key('lavori', padreId), {
        nome: 'Trattamento',
        tipoLavoro: 'Trattamento',
        stato: 'completato',
        terrenoId: 'vigneto-1',
        miscelaPrevista: miscela,
        magazzinoMovimentoIds: [`mov-${padreId}-rame`, `mov-${padreId}-zolfo`],
        superficieEseguitaPrimaRipresa: 0.85,
        superficieTotaleLavorata: 0.85
      });
      store.set(key('lavori', ripId), {
        nome: 'Trattamento (ripresa)',
        tipoLavoro: 'Trattamento',
        stato: 'completato',
        terrenoId: 'vigneto-1',
        ripresaDaLavoroId: padreId,
        miscelaPrevista: miscela,
        magazzinoMovimentoIds: [`mov-${ripId}-rame`, `mov-${ripId}-zolfo`]
      });
      lavoriList.push({ id: padreId, ...store.get(key('lavori', padreId)) });
      lavoriList.push({ id: ripId, ...store.get(key('lavori', ripId)) });
    }
    const pendenti = seedBase('vigneto', 'trattamento', {
      ripresaStato: 'completato',
      conScheda: true
    });
    store.set(key('lavori', 'rip'), { ...store.get(key('lavori', 'rip')), stato: 'completato', percentualeCompletamento: 100 });
    lavoriList.push({ id: 'padre', ...store.get(key('lavori', 'padre')) });
    lavoriList.push({ id: 'rip', ...store.get(key('lavori', 'rip')), stato: 'completato' });
    scritture.length = 0;
    lettureColl.length = 0;
    await repairSospesiConRipresaGiaCompletata(lavoriList, 't1');
    const scrittureStoriche = scritture.filter((s) => String(s.id || '').includes('padre-') || String(s.id || '').includes('rip-'));
    expect(scrittureStoriche).toHaveLength(0);
    const lettureStoriche = lettureColl.filter((l) => JSON.stringify(l).includes('padre-') || JSON.stringify(l).includes('rip-'));
    expect(lettureStoriche).toHaveLength(0);
    expect(store.get(key('lavori', 'padre')).stato).toBe('completato');
    expect(pendenti).toHaveLength(2);
  });
});

describe('ricerca scheda mirata', () => {
  it('con terreno noto e 10 vigneti legge solo quello del lavoro', async () => {
    store.set(key('lavori', 'rip'), { terrenoId: 't-ok', tipoLavoro: 'Trattamento' });
    for (let i = 0; i < 10; i += 1) {
      const id = i === 0 ? 'v-ok' : `v-${i}`;
      store.set(key('vigneti', id), { terrenoId: i === 0 ? 't-ok' : `t-${i}`, nome: `V${i}` });
      store.set(key(`vigneti/${id}/trattamenti`, `sch-${i}`), {
        lavoroId: i === 0 ? 'rip' : `altro-${i}`,
        prodotti: []
      });
    }
    lettureColl.length = 0;
    const found = await findVigneto('rip');
    expect(found && found.vignetoId).toBe('v-ok');
    const lettureTrattamenti = lettureColl.filter((l) => String(l.coll).startsWith('vigneti/') && String(l.coll).endsWith('/trattamenti'));
    expect(lettureTrattamenti.length).toBe(1);
    expect(lettureTrattamenti[0].coll).toBe('vigneti/v-ok/trattamenti');
  });

  it('con terreno noto e 10 frutteti legge solo quello del lavoro', async () => {
    store.set(key('lavori', 'rip'), { terrenoId: 't-ok', tipoLavoro: 'Trattamento' });
    for (let i = 0; i < 10; i += 1) {
      const id = i === 0 ? 'f-ok' : `f-${i}`;
      store.set(key('frutteti', id), { terrenoId: i === 0 ? 't-ok' : `t-${i}`, nome: `F${i}`, specie: 'melo' });
      store.set(key(`frutteti/${id}/trattamenti`, `sch-${i}`), {
        lavoroId: i === 0 ? 'rip' : `altro-${i}`,
        prodotti: []
      });
    }
    lettureColl.length = 0;
    const found = await findFrutteto('rip');
    expect(found && found.fruttetoId).toBe('f-ok');
    const lettureTrattamenti = lettureColl.filter((l) => String(l.coll).startsWith('frutteti/') && String(l.coll).endsWith('/trattamenti'));
    expect(lettureTrattamenti.length).toBe(1);
    expect(lettureTrattamenti[0].coll).toBe('frutteti/f-ok/trattamenti');
  });
});

describe('matrice colture e tipi lavoro', () => {
  const colture = Object.keys(COLTURE);
  const categorie = Object.keys(CATEGORIE);
  it.each(colture.flatMap((coltura) => categorie.map((categoria) => [coltura, categoria])))(
    '%s / %s chiude ripresa e padre con marcatore pulito',
    async (coltura, categoria) => {
      seedBase(coltura, categoria, { conScheda: coltura !== 'olivo' });
      store.set(key('lavori', 'rip'), {
        ...store.get(key('lavori', 'rip')),
        stato: 'completato',
        percentualeCompletamento: 100
      });
      await chiudiLavoroEScaricaMagazzino('rip', { origine: 'test-matrice', tenantId: 't1', isParziale: false });
      const cat = CATEGORIE[categoria];
      expect(quantitaLavoroProdotto('rip', cat.p1.id)).toBeGreaterThan(0);
      expect(quantitaLavoroProdotto('rip', cat.p2.id)).toBeGreaterThan(0);
      expect(store.get(key('lavori', 'padre')).stato).toBe('completato');
      expect(store.get(key('lavori', 'rip')).chiusuraMagazzino).toBeFalsy();
    }
  );
});

describe('lock anti-concorrenza', () => {
  it('salta un secondo repair mentre una chiusura è in corso', async () => {
    const lavoriList = seedBase('vigneto', 'trattamento', {
      ripresaStato: 'completato',
      conScheda: true
    });
    store.set(key('lavori', 'rip'), { ...store.get(key('lavori', 'rip')), stato: 'completato' });
    entraLockChiusura('t1');
    const esito = await repairSospesiConRipresaGiaCompletata(lavoriList, 't1');
    expect(esito.skipped).toBe(true);
    expect(store.get(key('lavori', 'padre')).stato).toBe('sospeso');
    esciLockChiusura('t1');
    const esito2 = await repairSospesiConRipresaGiaCompletata(lavoriList, 't1');
    expect(esito2.skipped).toBeFalsy();
    expect(store.get(key('lavori', 'padre')).stato).toBe('completato');
  });

  it('salta il repair se un altro repair è già in corso', async () => {
    const lavoriList = seedBase('vigneto', 'trattamento', {
      ripresaStato: 'completato',
      conScheda: true
    });
    store.set(key('lavori', 'rip'), { ...store.get(key('lavori', 'rip')), stato: 'completato' });
    const release = holdChiusura();
    const primo = repairSospesiConRipresaGiaCompletata(
      [
        { id: 'padre', ...store.get(key('lavori', 'padre')) },
        { id: 'rip', ...store.get(key('lavori', 'rip')), stato: 'completato' }
      ],
      't1'
    );
    await attendi(() => store.get(key('lavori', 'rip')) && store.get(key('lavori', 'rip')).chiusuraMagazzino === 'in_corso');
    const secondo = await repairSospesiConRipresaGiaCompletata(lavoriList, 't1');
    expect(secondo.skipped).toBe(true);
    release();
    await primo;
  });
});

/**
 * Completa / Approva / Diario sulla ripresa di Concimazione minerale:
 * scarico padre + ripresa, refresh lista, virgola italiana.
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const store = new Map();
const key = (coll, id) => `${coll}/${id}`;
const { sheetState } = vi.hoisted(() => ({ sheetState: { found: null } }));

vi.mock('../core/services/firebase-service.js', () => ({
  getDocumentData: vi.fn(async (coll, id) => (store.has(key(coll, id)) ? { id, ...store.get(key(coll, id)) } : null)),
  getCollectionData: vi.fn(async (coll, options = {}) => {
    const where = Array.isArray(options.where) ? options.where : [];
    const out = [];
    store.forEach((doc, k) => {
      if (!k.startsWith(coll + '/')) return;
      const id = k.slice(coll.length + 1);
      if (id.includes('/')) return;
      const row = { id, ...doc };
      const ok = where.every(([field, op, value]) => (op === '==' ? String(row[field] ?? '') === String(value ?? '') : true));
      if (ok) out.push(row);
    });
    return out;
  }),
  updateDocument: vi.fn(async (coll, id, data) => {
    store.set(key(coll, id), { ...(store.get(key(coll, id)) || {}), ...data });
  }),
  createDocument: vi.fn(async (coll, data) => {
    const id = `auto-${store.size + 1}`;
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
  runFirestoreTransaction: vi.fn(async (fn) => {
    const pending = [];
    const tx = {
      get: async (ref) => {
        const data = store.get(key(ref.coll, ref.id));
        return { exists: () => !!data, data: () => (data ? { ...data } : undefined), id: ref.id };
      },
      set: (ref, data) => pending.push(() => {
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
  getCurrentTenant: vi.fn(async () => ({ modules: ['magazzino', 'trattamenti', 'orticole'], moduleTrials: {} })),
  hasModuleAccess: vi.fn(async () => true)
}));

vi.mock('../core/services/auth-service.js', () => ({
  getCurrentUserData: vi.fn(() => ({ id: 'mgr1', ruoli: ['manager'] }))
}));

vi.mock('../core/services/terreni-service.js', () => ({
  getTerreno: vi.fn(async () => ({ id: 'orto-zucchine', superficie: 0.65, nome: 'Orto Nord Zucchine' }))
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
  assertCanCreateAttivita: vi.fn(async () => ({ ok: true }))
}));

vi.mock('../modules/vigneto/services/trattamenti-vigneto-service.js', () => ({
  findTrattamentoByLavoroId: vi.fn(async () => null),
  createTrattamentoFromLavoro: vi.fn(async () => null)
}));
vi.mock('../modules/frutteto/services/trattamenti-frutteto-service.js', () => ({
  findTrattamentoByLavoroId: vi.fn(async () => null),
  createTrattamentoFromLavoro: vi.fn(async () => null)
}));
vi.mock('../modules/seminativo/services/trattamenti-service.js', () => ({
  findTrattamentoByLavoroId: vi.fn(async () => null),
  createTrattamentoFromLavoro: vi.fn(async () => null)
}));
vi.mock('../modules/orticole/services/trattamenti-service.js', () => ({
  findTrattamentoByLavoroId: vi.fn(async (lavoroId) => {
    if (!sheetState.found) return null;
    if (sheetState.found.lavoroId && sheetState.found.lavoroId !== lavoroId) return null;
    return sheetState.found;
  }),
  createTrattamentoFromLavoro: vi.fn(async () => null)
}));

import { formattaQuantitaIt } from '../shared/js/formato-quantita.js';
import { chiudiLavoroEScaricaMagazzino } from '../core/services/lavoro-trattamento-scarico-chiusura.js';
import { applicaChiusuraPadreInLista } from '../core/services/lavori-service.js';
import { resetLockChiusuraPerTest } from '../core/services/chiusura-lavoro-lock.js';
import { resetAttesaChiusuraLavoroPerTest } from '../shared/js/chiusura-lavoro-attesa.js';

const miscelaPadre = {
  prodotti: [
    { prodottoId: 'nitrato', nome: 'NITRATO', dosePerEttaro: 10, unita: 'kg', quantita: 6.5 },
    { prodottoId: 'urea', nome: 'UREA', dosePerEttaro: 5, unita: 'kg', quantita: 3.25 }
  ]
};
const miscelaRipresa = {
  prodotti: [
    { prodottoId: 'nitrato', nome: 'NITRATO', dosePerEttaro: 10, unita: 'kg', quantita: 3.5 },
    { prodottoId: 'urea', nome: 'UREA', dosePerEttaro: 5, unita: 'kg', quantita: 1.75 }
  ]
};

function movimentiUscita() {
  return [...store.entries()]
    .filter(([k]) => k.startsWith('movimentiMagazzino/'))
    .map(([k, v]) => ({ id: k.slice('movimentiMagazzino/'.length), ...v }));
}

function quantitaPerLavoro(lavoroId) {
  return movimentiUscita()
    .filter((m) => m.lavoroId === lavoroId)
    .map((m) => Number(m.quantita))
    .sort((a, b) => a - b);
}

function seedScenario({ padrePerc = 46, padreHa = 0.3, ripresaHa = 0.35, senzaQuota = false, tipoLavoro = 'Concimazione minerale', completamentoParziale = false } = {}) {
  store.set(key('tenants', 't1'), { modules: ['magazzino', 'trattamenti', 'orticole'], moduleTrials: {} });
  store.set(key('prodotti', 'nitrato'), { nome: 'NITRATO', unitaMisura: 'kg', giacenza: 200, attivo: true });
  store.set(key('prodotti', 'urea'), { nome: 'UREA', unitaMisura: 'kg', giacenza: 150, attivo: true });
  store.set(key('terreni', 'orto-zucchine'), {
    nome: 'Orto Nord Zucchine',
    superficie: 0.65,
    polygonCoords: [
      { lat: 44.10, lng: 11.10 },
      { lat: 44.11, lng: 11.10 },
      { lat: 44.11, lng: 11.11 }
    ]
  });
  store.set(key('lavori', 'padre'), {
    nome: tipoLavoro,
    tipoLavoro,
    terrenoId: 'orto-zucchine',
    stato: 'sospeso',
    dataInizio: '2026-12-20',
    percentualeCompletamento: padrePerc,
    superficieTotaleLavorata: padreHa,
    superficieRimanente: ripresaHa,
    miscelaPrevista: miscelaPadre
  });
  const ripresa = {
    nome: tipoLavoro + ' (ripresa)',
    tipoLavoro,
    terrenoId: 'orto-zucchine',
    stato: 'in_corso',
    dataInizio: '2026-12-22',
    ripresaDaLavoroId: 'padre',
    superficieRimanente: ripresaHa,
    miscelaPrevista: miscelaRipresa
  };
  if (!senzaQuota) ripresa.superficieRipresaHa = ripresaHa;
  if (completamentoParziale) ripresa.completamentoParziale = true;
  store.set(key('lavori', 'rip'), ripresa);
  return [
    { id: 'padre', ...store.get(key('lavori', 'padre')) },
    { id: 'rip', ...store.get(key('lavori', 'rip')) }
  ];
}

function assertScaricoPadreERipresa() {
  expect(quantitaPerLavoro('rip')).toEqual([1.75, 3.5]);
  expect(quantitaPerLavoro('padre')).toEqual([1.5, 3]);
  const nitrato = movimentiUscita().filter((m) => m.prodottoId === 'nitrato').reduce((s, m) => s + Number(m.quantita), 0);
  const urea = movimentiUscita().filter((m) => m.prodottoId === 'urea').reduce((s, m) => s + Number(m.quantita), 0);
  expect(nitrato).toBeCloseTo(6.5, 5);
  expect(urea).toBeCloseTo(3.25, 5);
  expect(movimentiUscita()).toHaveLength(4);
}

beforeEach(() => {
  store.clear();
  sheetState.found = null;
  vi.clearAllMocks();
  resetLockChiusuraPerTest();
  resetAttesaChiusuraLavoroPerTest();
  delete globalThis.__gfvHoldChiusuraPerTest;
  window.confirm = vi.fn(() => true);
  window.applyFilters = vi.fn();
  window.renderLavori = vi.fn();
});

describe('completaLavoroRapido scenario live Concimazione minerale', () => {
  it('crea 2 movimenti ripresa e 2 padre, totali una sola volta, e aggiorna la riga padre', async () => {
    const lavoriList = seedScenario();
    const { completaLavoroRapido } = await import('../core/admin/js/gestione-lavori-events.js');
    await completaLavoroRapido('rip', lavoriList, 't1', {}, { id: 'mgr1' }, async () => {});
    assertScaricoPadreERipresa();
    const padre = lavoriList.find((l) => l.id === 'padre');
    expect(padre.stato).toBe('completato');
    expect(String(padre.note || '')).toMatch(/Chiuso automaticamente al completamento della ripresa/);
    expect(store.get(key('lavori', 'rip')).superficieTotaleLavorata).toBeCloseTo(0.35, 5);
  });

  it('padre sospeso a 0%: solo i 2 movimenti della ripresa', async () => {
    const lavoriList = seedScenario({ padrePerc: 0, padreHa: 0, ripresaHa: 0.65 });
    store.set(key('lavori', 'rip'), {
      ...store.get(key('lavori', 'rip')),
      superficieRipresaHa: 0.65,
      superficieRimanente: 0.65,
      miscelaPrevista: miscelaPadre
    });
    lavoriList[1] = { id: 'rip', ...store.get(key('lavori', 'rip')) };
    const { completaLavoroRapido } = await import('../core/admin/js/gestione-lavori-events.js');
    await completaLavoroRapido('rip', lavoriList, 't1', {}, { id: 'mgr1' }, async () => {});
    expect(quantitaPerLavoro('rip')).toEqual([3.25, 6.5]);
    expect(quantitaPerLavoro('padre')).toEqual([]);
    expect(movimentiUscita()).toHaveLength(2);
  });

  it('stesso scenario con scheda trattamento orticola presente', async () => {
    const lavoriList = seedScenario();
    sheetState.found = {
      campagnaId: 'ciclo-zucchine',
      trattamentoId: 'sch-rip',
      lavoroId: 'rip',
      trattamento: {
        campagnaId: 'ciclo-zucchine',
        lavoroId: 'rip',
        prodotti: [
          { prodottoId: 'nitrato', prodotto: 'NITRATO', dosaggio: 10, quantita: 6.5 },
          { prodottoId: 'urea', prodotto: 'UREA', dosaggio: 5, quantita: 3.25 }
        ]
      }
    };
    store.set(key('trattamentiOrticole', 'sch-rip'), sheetState.found.trattamento);
    const { completaLavoroRapido } = await import('../core/admin/js/gestione-lavori-events.js');
    await completaLavoroRapido('rip', lavoriList, 't1', {}, { id: 'mgr1' }, async () => {});
    assertScaricoPadreERipresa();
  });

  it('ripresa senza superficieRipresaHa non usa la superficie piena del terreno', async () => {
    const lavoriList = seedScenario({ senzaQuota: true });
    const { completaLavoroRapido } = await import('../core/admin/js/gestione-lavori-events.js');
    await completaLavoroRapido('rip', lavoriList, 't1', {}, { id: 'mgr1' }, async () => {});
    expect(quantitaPerLavoro('rip')).toEqual([1.75, 3.5]);
    expect(store.get(key('lavori', 'rip')).superficieTotaleLavorata).not.toBe(0.65);
  });
});

describe('approvaLavoro e chiusura unificata Modifica/Diario', () => {
  it('approvaLavoro scarica padre e ripresa e aggiorna la lista', async () => {
    const lavoriList = seedScenario();
    lavoriList[1].stato = 'completato_da_approvare';
    store.set(key('lavori', 'rip'), { ...store.get(key('lavori', 'rip')), stato: 'completato_da_approvare' });
    const { approvaLavoro } = await import('../core/admin/js/gestione-lavori-events.js');
    await approvaLavoro(
      'rip',
      lavoriList,
      't1',
      {},
      { id: 'mgr1' },
      false,
      false,
      null,
      null,
      null,
      async () => {},
      null
    );
    assertScaricoPadreERipresa();
    expect(lavoriList.find((l) => l.id === 'padre').stato).toBe('completato');
  });

  it('Modifica: chiudiLavoroEScaricaMagazzino dopo stato completato', async () => {
    const lavoriList = seedScenario();
    store.set(key('lavori', 'rip'), {
      ...store.get(key('lavori', 'rip')),
      stato: 'completato',
      percentualeCompletamento: 100
    });
    const chiusura = await chiudiLavoroEScaricaMagazzino('rip', {
      origine: 'modificaLavoro',
      tenantId: 't1',
      isParziale: false
    });
    assertScaricoPadreERipresa();
    applicaChiusuraPadreInLista(lavoriList.find((l) => l.id === 'padre'), chiusura.chiusuraOrigine.origineAggiornata);
    expect(lavoriList.find((l) => l.id === 'padre').stato).toBe('completato');
    expect(String(lavoriList.find((l) => l.id === 'padre').note || '')).toMatch(/Chiuso automaticamente/);
  });

  it('Diario lavoro terminato scarica e chiude il padre', async () => {
    const lavoriList = seedScenario();
    document.body.innerHTML = `
      <input id="rapido-cliente-rip" value="cli1" />
      <input id="rapido-lavoro-rip" value="rip" />
      <input id="rapido-terreno-rip" value="orto-zucchine" />
      <input id="rapido-tipo-lavoro-rip" value="Concimazione minerale" />
      <input id="rapido-data-rip" value="2026-12-22" />
      <input id="rapido-ora-inizio-rip" value="08:00" />
      <input id="rapido-ora-fine-rip" value="10:00" />
      <input id="rapido-pause-rip" value="0" />
      <textarea id="rapido-note-rip"></textarea>
      <input id="rapido-lavoro-terminato-rip" type="checkbox" checked />
      <form id="form-rapido-rip"></form>
    `;
    const { salvaAttivitaRapida } = await import('../core/js/attivita-events.js');
    await salvaAttivitaRapida({
      lavoroId: 'rip',
      currentTenantId: 't1',
      clientiList: [{ id: 'cli1', nome: 'Cliente' }],
      terreni: [{
        id: 'orto-zucchine',
        nome: 'Orto Nord Zucchine',
        superficie: 0.65,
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
        const id = 'att-1';
        store.set(key('attivita', id), data);
        return { id };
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
    assertScaricoPadreERipresa();
    expect(lavoriList.find((l) => l.id === 'padre').stato).toBe('completato');
  });
});

describe('ripresa con completamentoParziale residuo', () => {
  it.each(['Concimazione minerale', 'Trattamento'])('%s: completaLavoroRapido azzera il flag, chiude il padre e scarica una sola volta', async (tipoLavoro) => {
    const lavoriList = seedScenario({ tipoLavoro, completamentoParziale: true });
    lavoriList[1].completamentoParziale = true;
    const { completaLavoroRapido } = await import('../core/admin/js/gestione-lavori-events.js');
    await completaLavoroRapido('rip', lavoriList, 't1', {}, { id: 'mgr1' }, async () => {});
    expect(store.get(key('lavori', 'rip')).completamentoParziale).toBe(false);
    expect(lavoriList.find((l) => l.id === 'rip').completamentoParziale).toBe(false);
    assertScaricoPadreERipresa();
    const padre = lavoriList.find((l) => l.id === 'padre');
    expect(padre.stato).toBe('completato');
    expect(window.applyFilters).toHaveBeenCalled();
    const movimentiPrima = movimentiUscita().length;
    await completaLavoroRapido('rip', lavoriList, 't1', {}, { id: 'mgr1' }, async () => {});
    expect(movimentiUscita()).toHaveLength(movimentiPrima);
  });
});

describe('formattazione italiana percentuale ed ettari', () => {
  it('46.2 diventa 46,2% e 21.07 diventa 21,07 ha', () => {
    expect(`${formattaQuantitaIt(46.2, 1)}%`).toBe('46,2%');
    expect(`${formattaQuantitaIt(21.07, 2)} ha`).toBe('21,07 ha');
  });
});

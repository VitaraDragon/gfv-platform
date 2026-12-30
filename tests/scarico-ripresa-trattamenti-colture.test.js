/**
 * Scarico e chiusura ripresa: vigneto live, colture reali, retry, repair, lista.
 * Firestore finto in memoria; servizi vigneto/frutteto/seminativo/orticole reali.
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const store = new Map();
const key = (coll, id) => `${coll}/${id}`;
const failOnceProdotto = { id: null, remaining: 0 };

function docMatches(row, where) {
  return (Array.isArray(where) ? where : []).every(([field, op, value]) => {
    if (op === '==') return String(row[field] ?? '') === String(value ?? '');
    return true;
  });
}

vi.mock('../core/services/firebase-service.js', () => ({
  getDocumentData: vi.fn(async (coll, id) => (store.has(key(coll, id)) ? { id, ...store.get(key(coll, id)) } : null)),
  getCollectionData: vi.fn(async (coll, options = {}) => {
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

import { arrotondaQuantita } from '../shared/js/formato-quantita.js';
import { aggregaRigheProdottoConScarti } from '../modules/magazzino/services/trattamento-scarico-magazzino-service.js';
import { chiudiLavoroEScaricaMagazzino, scaricaMagazzinoSeTrattamentoChiuso } from '../core/services/lavoro-trattamento-scarico-chiusura.js';
import { repairSospesiConRipresaGiaCompletata } from '../core/services/lavori-service.js';
import { testoProgressoEttariLista, ettariLavoratiListaLavoro } from '../core/admin/js/gestione-lavori-controller.js';
import { resetLockChiusuraPerTest } from '../core/services/chiusura-lavoro-lock.js';
import { resetAttesaChiusuraLavoroPerTest } from '../shared/js/chiusura-lavoro-attesa.js';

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
      { prodottoId: opts.senzaIdP2 ? null : cat.p1.id, nome: cat.p1.nome, dosePerEttaro: cat.p1.dose, unita: 'kg', quantita: String(cat.p1.dose * ripresaHa).replace('.', ',') },
      {
        prodottoId: opts.senzaIdP2 ? null : cat.p2.id,
        nome: opts.nomeP2 != null ? opts.nomeP2 : cat.p2.nome,
        dosePerEttaro: cat.p2.dose,
        unita: 'kg',
        quantita: String(cat.p2.dose * ripresaHa).replace('.', ',')
      }
    ]
  };
  if (opts.senzaIdP1) miscelaRipresa.prodotti[0].prodottoId = null;
  store.set(key('lavori', 'padre'), {
    nome: cat.tipoLavoro,
    tipoLavoro: cat.tipoLavoro,
    terrenoId: coltura.terrenoId,
    stato: opts.padreStato || 'sospeso',
    dataInizio: '2026-12-20',
    percentualeCompletamento: opts.padrePerc != null ? opts.padrePerc : 46,
    superficieTotaleLavorata: padreHa,
    superficieEseguitaPrimaRipresa: padreHa,
    superficieRimanente: ripresaHa,
    operaioId: 'op1',
    miscelaPrevista: miscelaPadre,
    completatoTramiteRipresaId: opts.padreCompletatoTramite || null
  });
  const ripresa = {
    nome: cat.tipoLavoro + ' (ripresa)',
    tipoLavoro: cat.tipoLavoro,
    terrenoId: coltura.terrenoId,
    stato: opts.ripresaStato || 'in_corso',
    dataInizio: '2026-12-22',
    superficieRipresaHa: ripresaHa,
    superficieRimanente: ripresaHa,
    operaioId: 'op1',
    lavoroRadiceId: 'padre',
    miscelaPrevista: miscelaRipresa,
    completamentoParziale: opts.completamentoParziale === true
  };
  if (!opts.senzaLinkPadre) ripresa.ripresaDaLavoroId = 'padre';
  store.set(key('lavori', 'rip'), ripresa);

  if (opts.conScheda !== false && coltura.schedaColl) {
    const prodottiSchedaPadre = [
      { prodottoId: cat.p1.id, prodotto: cat.p1.nome, nome: cat.p1.nome, dosaggio: cat.p1.dose, quantita: cat.p1.dose * padreHa },
      { prodottoId: cat.p2.id, prodotto: cat.p2.nome, nome: cat.p2.nome, dosaggio: cat.p2.dose, quantita: cat.p2.dose * padreHa }
    ];
    const prodottiSchedaRip = [
      { prodottoId: cat.p1.id, prodotto: cat.p1.nome, nome: cat.p1.nome, dosaggio: cat.p1.dose, quantita: cat.p1.dose * ripresaHa },
      { prodottoId: cat.p2.id, prodotto: cat.p2.nome, nome: cat.p2.nome, dosaggio: cat.p2.dose, quantita: cat.p2.dose * ripresaHa }
    ];
    store.set(key(coltura.schedaColl, 'sch-padre'), {
      lavoroId: 'padre',
      vignetoId: coltura.impiantoId,
      fruttetoId: coltura.impiantoId,
      campagnaId: coltura.impiantoId,
      data: '2026-12-20',
      prodotti: prodottiSchedaPadre
    });
    store.set(key(coltura.schedaColl, 'sch-rip'), {
      lavoroId: 'rip',
      vignetoId: coltura.impiantoId,
      fruttetoId: coltura.impiantoId,
      campagnaId: coltura.impiantoId,
      data: '2026-12-22',
      prodotti: prodottiSchedaRip
    });
  }

  return [
    { id: 'padre', ...store.get(key('lavori', 'padre')) },
    { id: 'rip', ...store.get(key('lavori', 'rip')) }
  ];
}

function assertQuattroMovimenti(cat, padreHa, ripresaHa) {
  expect(quantitaLavoroProdotto('rip', cat.p1.id)).toBeCloseTo(cat.p1.dose * ripresaHa, 5);
  expect(quantitaLavoroProdotto('rip', cat.p2.id)).toBeCloseTo(cat.p2.dose * ripresaHa, 5);
  if (padreHa > 0) {
    expect(quantitaLavoroProdotto('padre', cat.p1.id)).toBeCloseTo(cat.p1.dose * padreHa, 5);
    expect(quantitaLavoroProdotto('padre', cat.p2.id)).toBeCloseTo(cat.p2.dose * padreHa, 5);
    expect(movimentiUscita()).toHaveLength(4);
  } else {
    expect(quantitaLavoroProdotto('padre', cat.p1.id)).toBe(0);
    expect(movimentiUscita()).toHaveLength(2);
  }
}

beforeEach(() => {
  store.clear();
  failOnceProdotto.id = null;
  failOnceProdotto.remaining = 0;
  vi.clearAllMocks();
  resetLockChiusuraPerTest();
  resetAttesaChiusuraLavoroPerTest();
  delete globalThis.__gfvHoldChiusuraPerTest;
  window.confirm = vi.fn(() => true);
  window.applyFilters = vi.fn();
  window.renderLavori = vi.fn();
});

describe('riproduzione live vigneto trattamento', () => {
  it('completaLavoroRapido: 4 movimenti, padre completato, giacenze una sola volta', async () => {
    const lavoriList = seedBase('vigneto', 'trattamento', { conScheda: true });
    const giacenzaRamePrima = store.get(key('prodotti', 'rame')).giacenza;
    const { completaLavoroRapido } = await import('../core/admin/js/gestione-lavori-events.js');
    await completaLavoroRapido('rip', lavoriList, 't1', {}, { id: 'mgr1' }, async () => {});
    assertQuattroMovimenti(CATEGORIE.trattamento, 0.85, 1);
    expect(store.get(key('lavori', 'padre')).stato).toBe('completato');
    expect(store.get(key('prodotti', 'rame')).giacenza).toBeCloseTo(giacenzaRamePrima - 3.7, 5);
    const n = movimentiUscita().length;
    await completaLavoroRapido('rip', lavoriList, 't1', {}, { id: 'mgr1' }, async () => {});
    expect(movimentiUscita()).toHaveLength(n);
  });
});

describe('riga senza prodottoId', () => {
  it('nome univoco: risolta e scaricata', async () => {
    seedBase('vigneto', 'trattamento', { senzaIdP2: true, conScheda: false });
    store.set(key('lavori', 'rip'), {
      ...store.get(key('lavori', 'rip')),
      stato: 'completato',
      percentualeCompletamento: 100
    });
    const esito = await scaricaMagazzinoSeTrattamentoChiuso({ id: 'rip', ...store.get(key('lavori', 'rip')) }, { lavoroId: 'rip' });
    expect(esito.motivo).not.toBe('scarico-parziale');
    expect(quantitaLavoroProdotto('rip', 'zolfo')).toBeCloseTo(3, 5);
  });

  it('nome ambiguo: scarico-parziale con prodotto mancante', async () => {
    seedBase('vigneto', 'trattamento', { senzaIdP2: true, nomeP2: 'Zolfo', conScheda: false });
    store.set(key('prodotti', 'zolfo-2'), { nome: 'Zolfo', unitaMisura: 'kg', giacenza: 50, attivo: true });
    store.set(key('lavori', 'rip'), {
      ...store.get(key('lavori', 'rip')),
      stato: 'completato',
      percentualeCompletamento: 100
    });
    const esito = await scaricaMagazzinoSeTrattamentoChiuso({ id: 'rip', ...store.get(key('lavori', 'rip')) }, { lavoroId: 'rip' });
    expect(esito.motivo).toBe('scarico-parziale');
    expect((esito.prodottiMancanti || []).join(' ')).toMatch(/Zolfo/i);
  });
});

describe('retry secondo prodotto', () => {
  it('scrive solo il mancante senza duplicare il primo', async () => {
    seedBase('vigneto', 'trattamento', { conScheda: true });
    store.set(key('lavori', 'rip'), {
      ...store.get(key('lavori', 'rip')),
      stato: 'completato',
      percentualeCompletamento: 100
    });
    failOnceProdotto.id = 'zolfo';
    failOnceProdotto.remaining = 1;
    const esito = await scaricaMagazzinoSeTrattamentoChiuso({ id: 'rip', ...store.get(key('lavori', 'rip')) }, { lavoroId: 'rip' });
    expect(esito.eseguito === true || esito.motivo === 'gia-scaricato' || !esito.skipped).toBe(true);
    expect(quantitaLavoroProdotto('rip', 'rame')).toBeCloseTo(2, 5);
    expect(quantitaLavoroProdotto('rip', 'zolfo')).toBeCloseTo(3, 5);
    expect(movimentiUscita().filter((m) => m.lavoroId === 'rip')).toHaveLength(2);
  });
});

describe('ripresa senza ripresaDaLavoroId', () => {
  it('padre risolto, chiuso e scaricato', async () => {
    seedBase('vigneto', 'trattamento', { senzaLinkPadre: true, conScheda: true });
    store.set(key('lavori', 'rip'), {
      ...store.get(key('lavori', 'rip')),
      stato: 'completato',
      percentualeCompletamento: 100
    });
    const chiusura = await chiudiLavoroEScaricaMagazzino('rip', {
      origine: 'test',
      tenantId: 't1',
      isParziale: false
    });
    expect(chiusura.chiusuraOrigine && chiusura.chiusuraOrigine.updated).toBe(true);
    expect(store.get(key('lavori', 'padre')).stato).toBe('completato');
    expect(quantitaLavoroProdotto('padre', 'rame')).toBeCloseTo(1.7, 5);
  });

  it('padre non risolvibile: avviso esplicito', async () => {
    seedBase('vigneto', 'trattamento', { senzaLinkPadre: true, conScheda: false });
    store.delete(key('lavori', 'padre'));
    store.set(key('lavori', 'rip'), {
      ...store.get(key('lavori', 'rip')),
      stato: 'completato',
      percentualeCompletamento: 100,
      lavoroRadiceId: null,
      terrenoId: 'altro',
      operaioId: 'nessuno'
    });
    const chiusura = await chiudiLavoroEScaricaMagazzino('rip', {
      origine: 'test',
      tenantId: 't1',
      isParziale: false
    });
    expect(chiusura.chiusuraOrigine && chiusura.chiusuraOrigine.updated).toBeFalsy();
    expect(chiusura.chiusuraOrigine && chiusura.chiusuraOrigine.reason).toBeTruthy();
  });
});

describe('repair al reload', () => {
  it('ripresa completata e padre sospeso: padre chiuso e scaricato', async () => {
    const lavoriList = seedBase('vigneto', 'trattamento', { ripresaStato: 'completato', conScheda: true });
    store.set(key('lavori', 'rip'), { ...store.get(key('lavori', 'rip')), stato: 'completato', percentualeCompletamento: 100 });
    lavoriList[1].stato = 'completato';
    const esito = await repairSospesiConRipresaGiaCompletata(lavoriList, 't1');
    expect(esito.repairedIds).toContain('padre');
    expect(store.get(key('lavori', 'padre')).stato).toBe('completato');
    expect(quantitaLavoroProdotto('padre', 'rame')).toBeCloseTo(1.7, 5);
  });

  it('padre già completato con scarico incompleto: completa una sola volta', async () => {
    const lavoriList = seedBase('vigneto', 'trattamento', {
      ripresaStato: 'completato',
      padreStato: 'completato',
      conScheda: true
    });
    store.set(key('lavori', 'rip'), { ...store.get(key('lavori', 'rip')), stato: 'completato', percentualeCompletamento: 100 });
    store.set(key('lavori', 'padre'), {
      ...store.get(key('lavori', 'padre')),
      stato: 'completato',
      percentualeCompletamento: 100,
      superficieEseguitaPrimaRipresa: 0.85
    });
    lavoriList[0] = { id: 'padre', ...store.get(key('lavori', 'padre')) };
    lavoriList[1] = { id: 'rip', ...store.get(key('lavori', 'rip')) };
    store.set(key('movimentiMagazzino', 'gia-rame-rip'), {
      tipo: 'uscita', prodottoId: 'rame', quantita: 2, lavoroId: 'rip', giacenzaApplicata: true
    });
    await repairSospesiConRipresaGiaCompletata(lavoriList, 't1');
    const dopoPrimo = movimentiUscita().length;
    expect(quantitaLavoroProdotto('padre', 'rame')).toBeCloseTo(1.7, 5);
    expect(quantitaLavoroProdotto('padre', 'zolfo')).toBeCloseTo(2.55, 5);
    await repairSospesiConRipresaGiaCompletata(lavoriList, 't1');
    expect(movimentiUscita()).toHaveLength(dopoPrimo);
  });
});

describe('matrice colture × categorie × rami', () => {
  const colture = Object.keys(COLTURE);
  const categorie = Object.keys(CATEGORIE);

  it.each(colture.flatMap((coltura) => categorie.map((categoria) => [coltura, categoria])))(
    '%s / %s Completa: padre parziale scarica quota snapshot',
    async (coltura, categoria) => {
      const lavoriList = seedBase(coltura, categoria, { conScheda: coltura !== 'olivo' });
      const { completaLavoroRapido } = await import('../core/admin/js/gestione-lavori-events.js');
      await completaLavoroRapido('rip', lavoriList, 't1', {}, { id: 'mgr1' }, async () => {});
      assertQuattroMovimenti(CATEGORIE[categoria], 0.85, 1);
      expect(store.get(key('lavori', 'padre')).stato).toBe('completato');
    }
  );

  it.each(colture)('%s padre a 0%%: solo movimenti ripresa', async (coltura) => {
    const lavoriList = seedBase(coltura, 'trattamento', {
      padreHa: 0,
      padrePerc: 0,
      ripresaHa: 1.85,
      conScheda: coltura !== 'olivo'
    });
    store.set(key('lavori', 'padre'), {
      ...store.get(key('lavori', 'padre')),
      superficieTotaleLavorata: 0,
      superficieEseguitaPrimaRipresa: 0,
      percentualeCompletamento: 0
    });
    lavoriList[0] = { id: 'padre', ...store.get(key('lavori', 'padre')) };
    const { completaLavoroRapido } = await import('../core/admin/js/gestione-lavori-events.js');
    await completaLavoroRapido('rip', lavoriList, 't1', {}, { id: 'mgr1' }, async () => {});
    expect(movimentiUscita().filter((m) => m.lavoroId === 'padre')).toHaveLength(0);
    expect(movimentiUscita().filter((m) => m.lavoroId === 'rip').length).toBeGreaterThanOrEqual(2);
  });

  it.each(colture.flatMap((coltura) => categorie.map((categoria) => [coltura, categoria])))(
    '%s / %s Approva con vecchio completamentoParziale',
    async (coltura, categoria) => {
      const lavoriList = seedBase(coltura, categoria, {
        ripresaStato: 'completato_da_approvare',
        completamentoParziale: true,
        conScheda: coltura !== 'olivo'
      });
      lavoriList[1].stato = 'completato_da_approvare';
      lavoriList[1].completamentoParziale = true;
      lavoriList[1].percentualeCompletamento = 100;
      store.set(key('lavori', 'rip'), {
        ...store.get(key('lavori', 'rip')),
        stato: 'completato_da_approvare',
        completamentoParziale: true,
        percentualeCompletamento: 100
      });
      const { approvaLavoro } = await import('../core/admin/js/gestione-lavori-events.js');
      await approvaLavoro('rip', lavoriList, 't1', {}, { id: 'mgr1' }, false, false, null, null, null, async () => {}, null);
      assertQuattroMovimenti(CATEGORIE[categoria], 0.85, 1);
      expect(store.get(key('lavori', 'padre')).stato).toBe('completato');
    }
  );

  it.each(colture)('%s Modifica e Diario via chiusura unificata', async (coltura) => {
    seedBase(coltura, 'trattamento', { conScheda: coltura !== 'olivo' });
    store.set(key('lavori', 'rip'), {
      ...store.get(key('lavori', 'rip')),
      stato: 'completato',
      percentualeCompletamento: 100
    });
    await chiudiLavoroEScaricaMagazzino('rip', { origine: 'modificaLavoro', tenantId: 't1', isParziale: false });
    assertQuattroMovimenti(CATEGORIE.trattamento, 0.85, 1);
    expect(store.get(key('lavori', 'padre')).stato).toBe('completato');
    const n = movimentiUscita().length;
    await chiudiLavoroEScaricaMagazzino('rip', { origine: 'diario-lavoro-terminato', tenantId: 't1', isParziale: false });
    expect(movimentiUscita()).toHaveLength(n);
  });
});

describe('lista ripresa e aggregazione', () => {
  it('ripresa appena creata mostra 0 sulla quota, non la superficie piena', () => {
    const ripresa = {
      ripresaDaLavoroId: 'padre',
      superficieRipresaHa: 1,
      superficieRimanente: 1,
      superficieTotaleLavorata: 0
    };
    expect(ettariLavoratiListaLavoro(ripresa, 1.85)).toBe(0);
    expect(testoProgressoEttariLista(ripresa, 1.85)).toMatch(/0 \/ 1 ha/);
    expect(testoProgressoEttariLista(ripresa, 1.85)).not.toMatch(/0 \/ 1,85/);
  });

  it('aggregaRigheProdotto segnala le righe scartate e legge la virgola', () => {
    const { perId, scartate } = aggregaRigheProdottoConScarti([
      { prodottoId: 'rame', quantita: '2,00', nome: 'Rame' },
      { nome: 'Zolfo', quantita: '3,00' }
    ]);
    expect(perId.get('rame').quantita).toBe(2);
    expect(scartate.some((r) => r.nome === 'Zolfo')).toBe(true);
    expect(arrotondaQuantita('3,00')).toBe(3);
  });
});

describe('idempotenza doppio repair', () => {
  it('doppio repair non duplica i movimenti', async () => {
    const lavoriList = seedBase('vigneto', 'trattamento', { ripresaStato: 'completato', conScheda: true });
    store.set(key('lavori', 'rip'), { ...store.get(key('lavori', 'rip')), stato: 'completato', percentualeCompletamento: 100 });
    lavoriList[1].stato = 'completato';
    await repairSospesiConRipresaGiaCompletata(lavoriList, 't1');
    const n = movimentiUscita().length;
    await repairSospesiConRipresaGiaCompletata(lavoriList, 't1');
    expect(movimentiUscita()).toHaveLength(n);
  });
});

/**
 * Scarico magazzino atomico multi-prodotto, retry senza doppi scarichi,
 * ripresa con miscela e chiusura del lavoro padre.
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const store = new Map();
const failWriteProdotto = new Set();
const key = (coll, id) => `${coll}/${id}`;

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
  doc: vi.fn(),
  updateDoc: vi.fn(),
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
      update: (ref, data) => {
        if (ref.coll === 'prodotti' && failWriteProdotto.has(ref.id)) {
          throw new Error('rete giacenza');
        }
        pending.push(() => {
          store.set(key(ref.coll, ref.id), { ...(store.get(key(ref.coll, ref.id)) || {}), ...data });
        });
      },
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
  getCurrentTenant: vi.fn(async () => ({ modules: ['magazzino', 'trattamenti'], moduleTrials: {} })),
  hasModuleAccess: vi.fn(async () => true)
}));

vi.mock('../core/services/auth-service.js', () => ({
  getCurrentUserData: vi.fn(() => ({ id: 'mgr1', ruoli: ['manager'] }))
}));

vi.mock('../core/services/terreni-service.js', () => ({
  getTerreno: vi.fn(async () => ({ id: 'ter1', superficie: 10 }))
}));

vi.mock('../core/services/lavoro-macchine-lifecycle.js', () => ({
  liberaMacchineDaLavoro: vi.fn(async () => undefined)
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
  findTrattamentoByLavoroId: vi.fn(async () => null),
  createTrattamentoFromLavoro: vi.fn(async () => null)
}));

import { setMovimentoConId } from '../modules/magazzino/services/movimenti-service.js';
import {
  syncScarichiMagazzinoTrattamento,
  movimentoIdScaricoTrattamento
} from '../modules/magazzino/services/trattamento-scarico-magazzino-service.js';
import { scaricaMagazzinoSeTrattamentoChiuso } from '../core/services/lavoro-trattamento-scarico-chiusura.js';
import {
  creaLavoroRipresa,
  pianoSuperficieRipresa,
  miscelaPrevistaPerRipresa,
  completaLavoroSospesoOrigineDaRipresa
} from '../core/services/lavori-service.js';
import { scaricoMagazzinoDaAvvisare } from '../core/services/scarico-magazzino-avviso.js';

const now = new Date('2026-12-20T10:00:00Z');

function giacenza(id) {
  return store.get(key('prodotti', id)).giacenza;
}

function movimentiUscita() {
  return [...store.entries()]
    .filter(([k]) => k.startsWith('movimentiMagazzino/'))
    .map(([k, v]) => ({ id: k.slice('movimentiMagazzino/'.length), ...v }));
}

function seedProdotti() {
  store.set(key('tenants', 't1'), { modules: ['magazzino', 'trattamenti'], moduleTrials: {} });
  store.set(key('prodotti', 'nitrato'), { nome: 'NITRATO AMMONICO 27%', unitaMisura: 'kg', giacenza: 200 });
  store.set(key('prodotti', 'urea'), { nome: 'UREA 46%', unitaMisura: 'kg', giacenza: 150 });
  store.set(key('prodotti', 'poltiglia'), { nome: 'POLTIGLIA BORDOLESE', unitaMisura: 'kg', giacenza: 80 });
  store.set(key('prodotti', 'karate'), { nome: 'KARATE ZEON 1.5', unitaMisura: 'l', giacenza: 40 });
}

beforeEach(() => {
  store.clear();
  failWriteProdotto.clear();
  vi.clearAllMocks();
  seedProdotti();
});

describe('scarico multi-prodotto atomico', () => {
  it('due fertilizzanti: entrambi i movimenti e entrambe le giacenze', async () => {
    const out = await syncScarichiMagazzinoTrattamento({
      modulo: 'lavoro',
      colturaId: 'ter1',
      trattamentoId: 'lav-conc',
      dataTrattamento: now,
      lavoroId: 'lav-conc',
      prodotti: [
        { prodottoId: 'nitrato', quantita: 20 },
        { prodottoId: 'urea', quantita: 15 }
      ],
      registraScaricoMagazzino: true,
      previousMovimentoIds: [],
      categoria: 'concimazione'
    });
    expect(out.movimentoIds).toHaveLength(2);
    expect(movimentiUscita()).toHaveLength(2);
    expect(giacenza('nitrato')).toBe(180);
    expect(giacenza('urea')).toBe(135);
    expect(movimentiUscita().every((m) => m.giacenzaApplicata === true)).toBe(true);
  });

  it('due fitofarmaci: entrambi i movimenti e entrambe le giacenze', async () => {
    await syncScarichiMagazzinoTrattamento({
      modulo: 'vigneto',
      colturaId: 'v1',
      trattamentoId: 'tr1',
      dataTrattamento: now,
      lavoroId: 'lav-tratt',
      prodotti: [
        { prodottoId: 'poltiglia', quantita: 8 },
        { prodottoId: 'karate', quantita: 2 }
      ],
      registraScaricoMagazzino: true,
      previousMovimentoIds: [],
      categoria: 'trattamenti'
    });
    expect(movimentiUscita()).toHaveLength(2);
    expect(giacenza('poltiglia')).toBe(72);
    expect(giacenza('karate')).toBe(38);
  });
});

describe('errore parziale, niente falso già scaricato, retry idempotente', () => {
  it('se il secondo prodotto fallisce non risulta già scaricato e il retry completa senza doppio scarico', async () => {
    failWriteProdotto.add('urea');
    await expect(syncScarichiMagazzinoTrattamento({
      modulo: 'lavoro',
      colturaId: 'ter1',
      trattamentoId: 'lav-parz',
      dataTrattamento: now,
      lavoroId: 'lav-parz',
      prodotti: [
        { prodottoId: 'nitrato', quantita: 20 },
        { prodottoId: 'urea', quantita: 15 }
      ],
      registraScaricoMagazzino: true,
      previousMovimentoIds: [],
      categoria: 'concimazione'
    })).rejects.toMatchObject({ code: 'SCARICO_PARZIALE' });

    expect(giacenza('nitrato')).toBe(180);
    expect(giacenza('urea')).toBe(150);
    expect(movimentiUscita()).toHaveLength(1);

    store.set(key('lavori', 'lav-parz'), {
      tipoLavoro: 'Concimazione minerale',
      terrenoId: 'ter1',
      superficieTotaleLavorata: 10,
      magazzinoMovimentoIds: [movimentoIdScaricoTrattamento({
        modulo: 'lavoro',
        colturaId: 'ter1',
        trattamentoId: 'lav-parz',
        prodottoId: 'nitrato'
      })],
      miscelaPrevista: {
        prodotti: [
          { prodottoId: 'nitrato', nome: 'NITRATO AMMONICO 27%', dosePerEttaro: 2, unita: 'kg' },
          { prodottoId: 'urea', nome: 'UREA 46%', dosePerEttaro: 1.5, unita: 'kg' }
        ]
      }
    });

    const dopoErrore = await scaricaMagazzinoSeTrattamentoChiuso({ id: 'lav-parz' });
    expect(dopoErrore.motivo).not.toBe('gia-scaricato');
    expect(scaricoMagazzinoDaAvvisare(dopoErrore)).toBe(true);

    failWriteProdotto.delete('urea');
    const retry = await scaricaMagazzinoSeTrattamentoChiuso({
      id: 'lav-parz',
      tipoLavoro: 'Concimazione minerale',
      terrenoId: 'ter1',
      superficieTotaleLavorata: 10,
      miscelaPrevista: store.get(key('lavori', 'lav-parz')).miscelaPrevista
    });
    expect(retry.skipped).toBe(false);
    expect(retry.eseguito).toBe(true);
    expect(giacenza('nitrato')).toBe(180);
    expect(giacenza('urea')).toBe(135);
    expect(movimentiUscita()).toHaveLength(2);
  });

  it('movimento orfano con giacenzaApplicata false viene autoriparato senza doppio scarico', async () => {
    const id = movimentoIdScaricoTrattamento({
      modulo: 'lavoro',
      colturaId: 'ter1',
      trattamentoId: 'lav-orf',
      prodottoId: 'nitrato'
    });
    store.set(key('movimentiMagazzino', id), {
      prodottoId: 'nitrato',
      tipo: 'uscita',
      quantita: 20,
      data: now,
      giacenzaApplicata: false,
      lavoroId: 'lav-orf'
    });
    expect(giacenza('nitrato')).toBe(200);

    const primo = await setMovimentoConId(id, {
      prodottoId: 'nitrato',
      data: now,
      tipo: 'uscita',
      quantita: 20,
      lavoroId: 'lav-orf'
    });
    expect(primo.delta).toBe(-20);
    expect(giacenza('nitrato')).toBe(180);
    expect(store.get(key('movimentiMagazzino', id)).giacenzaApplicata).toBe(true);

    const secondo = await setMovimentoConId(id, {
      prodottoId: 'nitrato',
      data: now,
      tipo: 'uscita',
      quantita: 20,
      lavoroId: 'lav-orf'
    });
    expect(secondo.delta).toBe(0);
    expect(giacenza('nitrato')).toBe(180);
  });
});

describe('creaLavoroRipresa con miscela', () => {
  it('eredita miscela e tipoLavoroId; padre a 0% tiene il 100% sulla ripresa', async () => {
    store.set(key('lavori', 'padre-0'), {
      nome: 'Concimazione vigna',
      stato: 'sospeso',
      terrenoId: 'ter1',
      caposquadraId: 'cap1',
      tipoLavoro: 'Concimazione minerale',
      tipoLavoroId: 'tipo-conc',
      durataPrevista: 1,
      percentualeCompletamento: 0,
      superficieTotaleLavorata: 0,
      miscelaPrevista: {
        prodotti: [
          { prodottoId: 'nitrato', nome: 'NITRATO AMMONICO 27%', dosePerEttaro: 2, unita: 'kg', quantita: 20 },
          { prodottoId: 'urea', nome: 'UREA 46%', dosePerEttaro: 1.5, unita: 'kg', quantita: 15 }
        ]
      },
      magazzinoMovimentoIds: ['mov-non-copiare']
    });

    const id = await creaLavoroRipresa('padre-0', { tenantId: 't1' });
    const creato = [...store.entries()].find(([k]) => k.startsWith('lavori/') && k !== 'lavori/padre-0');
    expect(id).toBeTruthy();
    expect(creato[1].tipoLavoroId).toBe('tipo-conc');
    expect(creato[1].miscelaPrevista.prodotti).toHaveLength(2);
    expect(creato[1].miscelaPrevista.prodotti[0].quantita).toBe(20);
    expect(creato[1].miscelaPrevista.prodotti[1].quantita).toBe(15);
    expect(creato[1].magazzinoMovimentoIds).toBeUndefined();
    expect(creato[1].superficieRipresaHa).toBe(10);
  });

  it('padre al 40% mette il 60% della miscela sulla ripresa, anche per un trattamento', async () => {
    store.set(key('lavori', 'padre-40'), {
      nome: 'Trattamento vigna',
      stato: 'sospeso',
      terrenoId: 'ter1',
      operaioId: 'op1',
      tipoLavoro: 'Trattamento insetticida',
      tipoLavoroId: 'tipo-tratt',
      durataPrevista: 1,
      percentualeCompletamento: 40,
      superficieTotaleLavorata: 4,
      superficieRimanente: 6,
      miscelaPrevista: {
        prodotti: [
          { prodottoId: 'poltiglia', nome: 'POLTIGLIA BORDOLESE', dosePerEttaro: 5, unita: 'kg', quantita: 50 },
          { prodottoId: 'karate', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1.7, unita: 'l', quantita: 17 }
        ]
      }
    });

    await creaLavoroRipresa('padre-40', { tenantId: 't1' });
    const creato = [...store.entries()].find(([k, v]) => k.startsWith('lavori/') && v.ripresaDaLavoroId === 'padre-40');
    expect(creato[1].tipoLavoroId).toBe('tipo-tratt');
    expect(creato[1].superficieRipresaHa).toBe(6);
    expect(creato[1].miscelaPrevista.prodotti[0].quantita).toBe(30);
    expect(creato[1].miscelaPrevista.prodotti[1].quantita).toBe(10.2);
  });

  it('non crea una seconda ripresa se ne esiste già una collegata', async () => {
    store.set(key('lavori', 'padre-dup'), {
      nome: 'Trattamento vigna',
      stato: 'sospeso',
      terrenoId: 'ter1',
      caposquadraId: 'cap1',
      tipoLavoro: 'Trattamento',
      durataPrevista: 1
    });
    await creaLavoroRipresa('padre-dup', { tenantId: 't1' });
    await expect(creaLavoroRipresa('padre-dup', { tenantId: 't1' })).rejects.toThrow(/già un lavoro di ripresa/);
  });

  it('piano e miscela: 0% → quota 1; 40% → quota 0,6', () => {
    const piano0 = pianoSuperficieRipresa(
      { percentualeCompletamento: 0, superficieTotaleLavorata: 0 },
      { superficie: 10 }
    );
    expect(piano0.quota).toBe(1);
    expect(piano0.superficieRimanente).toBe(10);
    const piano40 = pianoSuperficieRipresa(
      { percentualeCompletamento: 40, superficieTotaleLavorata: 4, superficieRimanente: 6 },
      { superficie: 10 }
    );
    expect(piano40.quota).toBeCloseTo(0.6, 5);
    const miscela = miscelaPrevistaPerRipresa({
      prodotti: [{ prodottoId: 'urea', dosePerEttaro: 1.5, quantita: 15 }]
    }, piano40);
    expect(miscela.prodotti[0].quantita).toBe(9);
  });
});

describe('chiusura padre da ripresa senza doppio scarico', () => {
  it('padre sospeso a 0% non scarica; la ripresa scarica tutta la miscela', async () => {
    store.set(key('lavori', 'padre-zero'), {
      tipoLavoro: 'Concimazione minerale',
      terrenoId: 'ter1',
      stato: 'sospeso',
      percentualeCompletamento: 0,
      superficieTotaleLavorata: 0,
      miscelaPrevista: {
        prodotti: [
          { prodottoId: 'nitrato', nome: 'NITRATO AMMONICO 27%', dosePerEttaro: 2 },
          { prodottoId: 'urea', nome: 'UREA 46%', dosePerEttaro: 1.5 }
        ]
      }
    });
    store.set(key('lavori', 'rip-zero'), {
      tipoLavoro: 'Concimazione minerale',
      tipoLavoroId: 'tipo-conc',
      terrenoId: 'ter1',
      stato: 'completato',
      ripresaDaLavoroId: 'padre-zero',
      superficieRipresaHa: 10,
      superficieRimanente: 10,
      miscelaPrevista: {
        prodotti: [
          { prodottoId: 'nitrato', nome: 'NITRATO AMMONICO 27%', dosePerEttaro: 2, quantita: 20 },
          { prodottoId: 'urea', nome: 'UREA 46%', dosePerEttaro: 1.5, quantita: 15 }
        ]
      }
    });

    const scaricoRipresa = await scaricaMagazzinoSeTrattamentoChiuso({
      id: 'rip-zero',
      ...store.get(key('lavori', 'rip-zero'))
    });
    expect(scaricoRipresa.eseguito).toBe(true);
    expect(giacenza('nitrato')).toBe(180);
    expect(giacenza('urea')).toBe(135);

    const chiusura = await completaLavoroSospesoOrigineDaRipresa(
      { id: 'rip-zero', ripresaDaLavoroId: 'padre-zero', stato: 'completato' },
      { tenantId: 't1', ripresaStato: 'completato', isParziale: false }
    );
    expect(chiusura.updated).toBe(true);
    expect(chiusura.scaricoMagazzino.motivo).toBe('niente-superficie-eseguita');
    expect(giacenza('nitrato')).toBe(180);
    expect(giacenza('urea')).toBe(135);
    expect(movimentiUscita()).toHaveLength(2);
  });

  it('padre al 40% scarica la quota eseguita e la ripresa il residuo, una sola volta', async () => {
    store.set(key('lavori', 'padre-40b'), {
      tipoLavoro: 'Trattamento insetticida',
      terrenoId: 'ter1',
      stato: 'sospeso',
      percentualeCompletamento: 40,
      superficieTotaleLavorata: 4,
      superficieRimanente: 6,
      miscelaPrevista: {
        prodotti: [
          { prodottoId: 'poltiglia', nome: 'POLTIGLIA BORDOLESE', dosePerEttaro: 5 },
          { prodottoId: 'karate', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1 }
        ]
      }
    });
    store.set(key('lavori', 'rip-40'), {
      tipoLavoro: 'Trattamento insetticida',
      terrenoId: 'ter1',
      stato: 'completato',
      ripresaDaLavoroId: 'padre-40b',
      superficieRipresaHa: 6,
      miscelaPrevista: {
        prodotti: [
          { prodottoId: 'poltiglia', nome: 'POLTIGLIA BORDOLESE', dosePerEttaro: 5, quantita: 30 },
          { prodottoId: 'karate', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1, quantita: 6 }
        ]
      }
    });

    await scaricaMagazzinoSeTrattamentoChiuso({ id: 'rip-40', ...store.get(key('lavori', 'rip-40')) });
    expect(giacenza('poltiglia')).toBe(50);
    expect(giacenza('karate')).toBe(34);

    await completaLavoroSospesoOrigineDaRipresa(
      { id: 'rip-40', ripresaDaLavoroId: 'padre-40b', stato: 'completato' },
      { tenantId: 't1', ripresaStato: 'completato', isParziale: false }
    );
    expect(giacenza('poltiglia')).toBe(30);
    expect(giacenza('karate')).toBe(30);

    await completaLavoroSospesoOrigineDaRipresa(
      { id: 'rip-40', ripresaDaLavoroId: 'padre-40b', stato: 'completato' },
      { tenantId: 't1', ripresaStato: 'completato', isParziale: false }
    );
    expect(giacenza('poltiglia')).toBe(30);
    expect(giacenza('karate')).toBe(30);
  });
});

describe('chiusura padre anche da completa rapido e Diario', () => {
  it('completaLavoroRapido e il Diario chiudono il lavoro sospeso di origine', () => {
    const rapido = readFileSync(join(process.cwd(), 'core/admin/js/gestione-lavori-events.js'), 'utf8');
    const diario = readFileSync(join(process.cwd(), 'core/js/attivita-events.js'), 'utf8');
    const rapidoFn = rapido.slice(rapido.indexOf('export async function completaLavoroRapido'));
    expect(rapidoFn).toContain('eseguiScaricoMagazzinoLavoro');
    expect(rapido).toContain('chiudiLavoroEScaricaMagazzino');
    expect(diario).toContain('chiudiLavoroEScaricaMagazzino');
    expect(diario).toContain('diario-lavoro-terminato');
  });

  it('approvazione e Modifica chiudono il lavoro sospeso di origine', () => {
    const src = readFileSync(join(process.cwd(), 'core/admin/js/gestione-lavori-events.js'), 'utf8');
    expect(src).toContain('chiudiLavoroEScaricaMagazzino');
    const approvazione = src.slice(src.indexOf('export async function approvaLavoro'));
    expect(approvazione).toContain('approvaLavoro');
    expect(src).toContain("origine: 'approvaLavoro'");
    expect(src).toContain("origine: 'modificaLavoro'");
  });
});

function miscelaDue(prodotti) {
  return { prodotti };
}

async function chiudiRipresaEPadre({ padreId, ripresaId, padre, ripresa }) {
  store.set(key('lavori', padreId), padre);
  store.set(key('lavori', ripresaId), ripresa);
  const scaricoRipresa = await scaricaMagazzinoSeTrattamentoChiuso({
    id: ripresaId,
    ...store.get(key('lavori', ripresaId))
  });
  expect(scaricoRipresa.eseguito).toBe(true);
  const chiusura = await completaLavoroSospesoOrigineDaRipresa(
    { id: ripresaId, ripresaDaLavoroId: padreId, stato: 'completato' },
    { tenantId: 't1', ripresaStato: 'completato', isParziale: false }
  );
  return chiusura;
}

describe('padre come lo salva Lavoro.toFirestore: zeri assenti', () => {
  it('trattamento a 0% senza percentuale né superficie lavorata: solo 2 uscite dalla ripresa', async () => {
    const chiusura = await chiudiRipresaEPadre({
      padreId: 'padre-fs-tratt',
      ripresaId: 'rip-fs-tratt',
      padre: {
        tipoLavoro: 'Trattamento insetticida',
        terrenoId: 'ter1',
        stato: 'sospeso',
        miscelaPrevista: miscelaDue([
          { prodottoId: 'poltiglia', nome: 'POLTIGLIA BORDOLESE', dosePerEttaro: 5 },
          { prodottoId: 'karate', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1 }
        ])
      },
      ripresa: {
        tipoLavoro: 'Trattamento insetticida',
        terrenoId: 'ter1',
        stato: 'completato',
        ripresaDaLavoroId: 'padre-fs-tratt',
        superficieRipresaHa: 10,
        miscelaPrevista: miscelaDue([
          { prodottoId: 'poltiglia', nome: 'POLTIGLIA BORDOLESE', dosePerEttaro: 5, quantita: 50 },
          { prodottoId: 'karate', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1, quantita: 10 }
        ])
      }
    });
    expect(chiusura.updated).toBe(true);
    expect(chiusura.scaricoMagazzino.motivo).toBe('niente-superficie-eseguita');
    expect(store.get(key('lavori', 'padre-fs-tratt')).superficieEseguitaPrimaRipresa).toBe(0);
    expect(giacenza('poltiglia')).toBe(30);
    expect(giacenza('karate')).toBe(30);
    expect(movimentiUscita()).toHaveLength(2);
    expect(movimentiUscita().every((m) => m.lavoroId === 'rip-fs-tratt')).toBe(true);
  });

  it('concimazione a 0% senza percentuale né superficie lavorata: solo 2 uscite dalla ripresa', async () => {
    const chiusura = await chiudiRipresaEPadre({
      padreId: 'padre-fs-conc',
      ripresaId: 'rip-fs-conc',
      padre: {
        tipoLavoro: 'Concimazione minerale',
        terrenoId: 'ter1',
        stato: 'sospeso',
        miscelaPrevista: miscelaDue([
          { prodottoId: 'nitrato', nome: 'NITRATO AMMONICO 27%', dosePerEttaro: 2 },
          { prodottoId: 'urea', nome: 'UREA 46%', dosePerEttaro: 1.5 }
        ])
      },
      ripresa: {
        tipoLavoro: 'Concimazione minerale',
        terrenoId: 'ter1',
        stato: 'completato',
        ripresaDaLavoroId: 'padre-fs-conc',
        superficieRipresaHa: 10,
        miscelaPrevista: miscelaDue([
          { prodottoId: 'nitrato', nome: 'NITRATO AMMONICO 27%', dosePerEttaro: 2, quantita: 20 },
          { prodottoId: 'urea', nome: 'UREA 46%', dosePerEttaro: 1.5, quantita: 15 }
        ])
      }
    });
    expect(chiusura.scaricoMagazzino.motivo).toBe('niente-superficie-eseguita');
    expect(giacenza('nitrato')).toBe(180);
    expect(giacenza('urea')).toBe(135);
    expect(movimentiUscita()).toHaveLength(2);
    expect(movimentiUscita().every((m) => m.lavoroId === 'rip-fs-conc')).toBe(true);
  });

  it('padre parziale con sola percentuale pre-chiusura scarica solo la quota svolta', async () => {
    store.set(key('lavori', 'padre-perc'), {
      tipoLavoro: 'Trattamento insetticida',
      terrenoId: 'ter1',
      stato: 'sospeso',
      percentualeCompletamento: 40,
      miscelaPrevista: miscelaDue([
        { prodottoId: 'poltiglia', nome: 'POLTIGLIA BORDOLESE', dosePerEttaro: 5 },
        { prodottoId: 'karate', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1 }
      ])
    });
    store.set(key('lavori', 'rip-perc'), {
      tipoLavoro: 'Trattamento insetticida',
      terrenoId: 'ter1',
      stato: 'completato',
      ripresaDaLavoroId: 'padre-perc',
      superficieRipresaHa: 6,
      miscelaPrevista: miscelaDue([
        { prodottoId: 'poltiglia', nome: 'POLTIGLIA BORDOLESE', dosePerEttaro: 5, quantita: 30 },
        { prodottoId: 'karate', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1, quantita: 6 }
      ])
    });

    await scaricaMagazzinoSeTrattamentoChiuso({ id: 'rip-perc', ...store.get(key('lavori', 'rip-perc')) });
    expect(giacenza('poltiglia')).toBe(50);
    expect(giacenza('karate')).toBe(34);

    await completaLavoroSospesoOrigineDaRipresa(
      { id: 'rip-perc', ripresaDaLavoroId: 'padre-perc', stato: 'completato' },
      { tenantId: 't1', ripresaStato: 'completato', isParziale: false }
    );
    expect(store.get(key('lavori', 'padre-perc')).superficieEseguitaPrimaRipresa).toBe(4);
    expect(giacenza('poltiglia')).toBe(30);
    expect(giacenza('karate')).toBe(30);
    expect(movimentiUscita()).toHaveLength(4);
  });
});

describe('quota ripresa e quantita salvata', () => {
  it('miscela con quantita salvata e senza dosePerEttaro scarica la quantita', async () => {
    store.set(key('lavori', 'rip-qta'), {
      tipoLavoro: 'Concimazione minerale',
      terrenoId: 'ter1',
      stato: 'completato',
      ripresaDaLavoroId: 'padre-qta',
      superficieRipresaHa: 0.35,
      miscelaPrevista: {
        prodotti: [
          { prodottoId: 'nitrato', nome: 'NITRATO AMMONICO 27%', unita: 'kg', quantita: 3.5 },
          { prodottoId: 'urea', nome: 'UREA 46%', unita: 'kg', quantita: 1.75 }
        ]
      }
    });
    const esito = await scaricaMagazzinoSeTrattamentoChiuso({
      id: 'rip-qta',
      ...store.get(key('lavori', 'rip-qta'))
    });
    expect(esito.eseguito).toBe(true);
    const qta = movimentiUscita().map((m) => m.quantita).sort((a, b) => a - b);
    expect(qta).toEqual([1.75, 3.5]);
  });

  it('ripresa senza superficieRipresaHa non usa rimanenza azzerata né superficie piena', async () => {
    store.set(key('lavori', 'rip-noquota'), {
      tipoLavoro: 'Concimazione minerale',
      terrenoId: 'ter1',
      stato: 'completato',
      ripresaDaLavoroId: 'padre-noquota',
      superficieRimanente: 0,
      superficieTotaleLavorata: 0.65,
      miscelaPrevista: {
        prodotti: [
          { prodottoId: 'nitrato', nome: 'NITRATO AMMONICO 27%', dosePerEttaro: 10, unita: 'kg', quantita: 3.5 },
          { prodottoId: 'urea', nome: 'UREA 46%', dosePerEttaro: 5, unita: 'kg', quantita: 1.75 }
        ]
      }
    });
    const esito = await scaricaMagazzinoSeTrattamentoChiuso({
      id: 'rip-noquota',
      ...store.get(key('lavori', 'rip-noquota')),
      superficieRimanente: 0,
      superficieTotaleLavorata: 0.65
    });
    expect(esito.eseguito).toBe(true);
    const qta = movimentiUscita().map((m) => m.quantita).sort((a, b) => a - b);
    expect(qta).toEqual([1.75, 3.5]);
  });
});

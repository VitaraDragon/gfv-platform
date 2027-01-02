/**
 * Settimana dicembre 2026 PR-B: ore dal campo e approvazione lavoro più rapide.
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const oreState = {
  lavori: [],
  oreByLavoro: new Map(),
  docs: new Map(),
  delayMs: 12,
  failOreLavoroId: null,
  inFlight: 0,
  maxInFlight: 0,
  oreReads: 0,
  writes: [],
  trattieniLetture: false,
  lettureInAttesa: []
};

const lavState = {
  docs: new Map(),
  order: [],
  scaricoCalls: 0,
  scaricoHold: null,
  updateMacchina: [],
  diarioAt: 0,
  trattieniRicariche: false,
  trattieniModuli: false,
  seq: 0,
  passi: {}
};

function keyDoc(coll, id) {
  return `${coll}/${id}`;
}

function attendi(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function creaPassoControllato() {
  let apri;
  const cancello = new Promise((resolve) => { apri = resolve; });
  return { inizio: 0, fine: 0, cancello, apri };
}

function azzeraPassiApprovazione() {
  lavState.passi = {
    trattori: creaPassoControllato(),
    attrezzi: creaPassoControllato(),
    vigneti: creaPassoControllato(),
    piano: creaPassoControllato()
  };
}

function apriTuttiIPassi() {
  Object.values(lavState.passi || {}).forEach((passo) => {
    if (passo && typeof passo.apri === 'function') passo.apri();
  });
}

async function attendiCondizione(condizione, messaggio) {
  for (let i = 0; i < 80; i += 1) {
    if (condizione()) return;
    await new Promise((resolve) => setImmediate(resolve));
  }
  for (let i = 0; i < 400; i += 1) {
    if (condizione()) return;
    await attendi(5);
  }
  throw new Error(messaggio);
}

function liberaLettureOre(quante = Infinity) {
  let liberate = 0;
  while (oreState.lettureInAttesa.length && liberate < quante) {
    oreState.lettureInAttesa.shift().resolve();
    liberate += 1;
  }
  return liberate;
}

async function eseguiPassoApprovazione(nome, trattieni) {
  const passo = lavState.passi[nome];
  passo.inizio = ++lavState.seq;
  if (trattieni) await passo.cancello;
  passo.fine = ++lavState.seq;
}

azzeraPassiApprovazione();

vi.mock('../core/services/firebase-service.js', () => ({
  getDb: vi.fn(() => ({})),
  collection: vi.fn((...args) => {
    const parts = args.slice(1);
    return { path: parts.join('/'), parts };
  }),
  query: vi.fn((ref, ...filters) => ({ path: ref && ref.path, ref, filters })),
  where: vi.fn((field, op, value) => ({ field, op, value })),
  getDocs: vi.fn(async (q) => {
    const pathStr = (q && (q.path || (q.ref && q.ref.path))) || '';
    if (pathStr.endsWith('/lavori') || pathStr === 'tenants/t1/lavori') {
      const docs = oreState.lavori.map((lav) => ({
        id: lav.id,
        data: () => ({ ...lav })
      }));
      return {
        docs,
        forEach(fn) { docs.forEach(fn); }
      };
    }
    const m = String(pathStr).match(/lavori\/([^/]+)\/oreOperai$/);
    if (m) {
      const lavoroId = m[1];
      oreState.oreReads += 1;
      oreState.inFlight += 1;
      oreState.maxInFlight = Math.max(oreState.maxInFlight, oreState.inFlight);
      try {
        if (oreState.failOreLavoroId && oreState.failOreLavoroId === lavoroId) {
          const err = new Error('lettura ore non riuscita');
          err.code = 'unavailable';
          throw err;
        }
        if (oreState.trattieniLetture) {
          await new Promise((resolve, reject) => {
            oreState.lettureInAttesa.push({ lavoroId, resolve, reject });
          });
        } else if (oreState.delayMs) {
          await attendi(oreState.delayMs);
        }
        const filtri = Array.isArray(q.filters) ? q.filters : [];
        let rows = (oreState.oreByLavoro.get(lavoroId) || []).map((r) => ({ ...r }));
        filtri.forEach((f) => {
          if (f && f.op === '==') rows = rows.filter((r) => String(r[f.field] ?? '') === String(f.value ?? ''));
        });
        const docs = rows.map((r) => ({
          id: r.id,
          data: () => {
            const copy = { ...r };
            delete copy.id;
            return copy;
          }
        }));
        return {
          docs,
          forEach(fn) { docs.forEach(fn); }
        };
      } finally {
        oreState.inFlight -= 1;
      }
    }
    return { docs: [], forEach() {} };
  }),
  doc: vi.fn((...args) => {
    const id = args[args.length - 1];
    const coll = args[args.length - 2];
    return { coll, id, path: args.slice(1).join('/') };
  }),
  getDoc: vi.fn(async (ref) => {
    lavState.order.push(`getDoc:${ref.coll}:${ref.id}`);
    if (ref.coll === 'oreOperai' || (ref.path && String(ref.path).includes('oreOperai'))) {
      const lavoroId = ref.path ? String(ref.path).split('/')[3] : '';
      const row = (oreState.oreByLavoro.get(lavoroId) || []).find((r) => r.id === ref.id)
        || oreState.docs.get(keyDoc('oreOperai', ref.id));
      return { exists: () => !!row, data: () => (row ? { ...row } : undefined), id: ref.id, ref };
    }
    const store = lavState.docs.size ? lavState.docs : oreState.docs;
    const data = store.get(keyDoc(ref.coll, ref.id))
      || oreState.docs.get(keyDoc(ref.coll, ref.id))
      || lavState.docs.get(keyDoc(ref.coll, ref.id));
    return { exists: () => !!data, data: () => (data ? { ...data } : undefined), id: ref.id, ref };
  }),
  updateDoc: vi.fn(async (ref, data) => {
    lavState.order.push(`updateDoc:${ref.coll}:${ref.id}:${data && data.stato ? data.stato : 'patch'}`);
    const store = lavState.docs.has(keyDoc(ref.coll, ref.id)) ? lavState.docs : oreState.docs;
    store.set(keyDoc(ref.coll, ref.id), { ...(store.get(keyDoc(ref.coll, ref.id)) || {}), ...data });
    lavState.docs.set(keyDoc(ref.coll, ref.id), { ...(lavState.docs.get(keyDoc(ref.coll, ref.id)) || {}), ...data });
    oreState.writes.push({ tipo: 'update', coll: ref.coll, id: ref.id, data });
  }),
  addDoc: vi.fn(async (coll, data) => {
    const lavoroId = coll && coll.parts ? coll.parts[3] : '';
    const id = `ora-${(oreState.oreByLavoro.get(lavoroId) || []).length + 1}-${lavoroId}`;
    const row = { id, ...data };
    const list = oreState.oreByLavoro.get(lavoroId) || [];
    list.push(row);
    oreState.oreByLavoro.set(lavoroId, list);
    oreState.writes.push({ tipo: 'add', lavoroId, id, data });
    lavState.order.push(`addDoc:${lavoroId}`);
    return { id };
  }),
  deleteDoc: vi.fn(async (ref) => {
    const lavoroId = ref && ref.path ? String(ref.path).split('/')[3] : '';
    const list = (oreState.oreByLavoro.get(lavoroId) || []).filter((r) => r.id !== ref.id);
    oreState.oreByLavoro.set(lavoroId, list);
    oreState.writes.push({ tipo: 'delete', lavoroId, id: ref.id });
  }),
  Timestamp: {
    now: () => ({ seconds: 1, nanoseconds: 0, toDate: () => new Date() }),
    fromDate: (d) => ({ seconds: Math.floor(d.getTime() / 1000), nanoseconds: 0, toDate: () => d })
  },
  serverTimestamp: vi.fn(() => 'ts'),
  getDocumentData: vi.fn(async (coll, id) => {
    const data = lavState.docs.get(keyDoc(coll, id));
    return data ? { id, ...data } : null;
  }),
  getCollectionData: vi.fn(async () => []),
  updateDocument: vi.fn(async () => undefined)
}));

vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: vi.fn(() => 't1'),
  getCurrentUser: vi.fn(() => ({ uid: 'op1' })),
  hasModuleAccess: vi.fn(async (nome) => {
    lavState.order.push(`hasModule:${nome}`);
    return true;
  })
}));

vi.mock('../core/services/auth-service.js', () => ({
  getCurrentUserData: vi.fn(() => ({ id: 'op1', ruoli: ['operaio'] }))
}));

vi.mock('../core/services/manodopera-lavori-scope.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetchLavoriDocumentsForFieldUser: vi.fn(async () => oreState.lavori.map((l) => ({ ...l })))
  };
});

vi.mock('../core/admin/js/gestione-lavori-utils.js', () => ({
  showAlert: vi.fn(),
  applyLavoroFormContoTerziDaPianificareLock: vi.fn(),
  resetLavoroFormContoTerziLock: vi.fn(),
  syncRequiredConVisibilita: vi.fn(),
  etichettaCampoLavoro: vi.fn(),
  primoCampoVisibileNonValido: vi.fn()
}));

vi.mock('../core/services/lavoro-trattamento-scarico-chiusura.js', () => ({
  chiudiLavoroEScaricaMagazzino: vi.fn(async (lavoroId) => {
    lavState.scaricoCalls += 1;
    lavState.order.push(`scarico:${lavoroId}`);
    if (lavState.scaricoHold) await lavState.scaricoHold;
    if (lavState.failScarico) throw new Error('scarico magazzino non riuscito');
    return { esitoScarico: { eseguito: true, skipped: false, motivo: 'eseguito' }, chiusuraOrigine: null };
  }),
  stornaScaricoMagazzinoSeLavoroRiaperto: vi.fn(async () => ({ stornati: 0 }))
}));

vi.mock('../modules/vigneto/services/lavori-vigneto-service.js', () => ({
  aggiornaVignetiDaTerreno: vi.fn(async () => {
    lavState.order.push('vigneti');
    await eseguiPassoApprovazione('vigneti', lavState.trattieniModuli);
  })
}));

vi.mock('../modules/vendemmia-meccanica/services/lavoro-piano-sync-service.js', () => ({
  syncLavoroCompletatoToPianoStagione: vi.fn(async () => {
    lavState.order.push('piano');
    await eseguiPassoApprovazione('piano', lavState.trattieniModuli);
    return { synced: false };
  })
}));

vi.mock('../core/services/lavoro-macchine-lifecycle.js', () => ({
  liberaMacchineDaLavoro: vi.fn(async (lavoro, options) => {
    lavState.order.push('liberaMacchine');
    const occupati = new Set();
    (options.lavoriList || []).forEach((l) => {
      if (l.id === lavoro.id) return;
      if (l.stato === 'in_corso' && l.macchinaId) occupati.add(l.macchinaId);
    });
    if (lavoro.macchinaId && !occupati.has(lavoro.macchinaId)) {
      lavState.updateMacchina.push({ id: lavoro.macchinaId, stato: 'disponibile' });
    }
  })
}));

import {
  caricaOreUtente,
  caricaOreUtenteGiorno,
  salvaNuovaOra,
  modificaOraPropria,
  eliminaOraPropria,
  getOreDaValidare,
  LETTURE_ORE_IN_GRUPPO
} from '../core/services/ore-service.js';
import { showAlert } from '../core/admin/js/gestione-lavori-utils.js';
import { statoMacchinaMostrato } from '../core/services/guasto-ripristino.js';
import { resetAttesaChiusuraLavoroPerTest } from '../shared/js/chiusura-lavoro-attesa.js';
import { resetLockChiusuraPerTest } from '../core/services/chiusura-lavoro-lock.js';

const operaio = { id: 'op1', uid: 'op1', ruoli: ['operaio'] };
const triangolo = [
  { lat: 44.10, lng: 11.10 },
  { lat: 44.11, lng: 11.10 },
  { lat: 44.11, lng: 11.11 }
];

function seedLavoriOre(n, extra = {}) {
  oreState.lavori = [];
  oreState.oreByLavoro = new Map();
  for (let i = 0; i < n; i += 1) {
    const id = `lav-${String(i).padStart(2, '0')}`;
    oreState.lavori.push({
      id,
      nome: extra.contoTerzi ? `Campo cliente ${i + 1}` : `Vigna ${i + 1}`,
      stato: 'in_corso',
      dataInizio: '2026-12-01',
      terrenoId: extra.contoTerzi ? `cli-t-${i}` : `t-${i}`,
      operaioId: 'op1',
      clienteId: extra.contoTerzi ? 'cli1' : null
    });
    if (!extra.senzaOre) {
      oreState.oreByLavoro.set(id, [{
        id: `ora-${id}`,
        operaioId: 'op1',
        data: extra.giorno || '2026-12-22',
        orarioInizio: '07:00',
        orarioFine: '08:00',
        stato: 'da_validare',
        oreNette: 1
      }]);
    }
  }
  oreState.lavori.forEach((lav) => {
    oreState.docs.set(keyDoc('lavori', lav.id), { ...lav });
    oreState.docs.set(keyDoc('terreni', lav.terrenoId), {
      nome: extra.contoTerzi ? 'Campo del cliente' : 'Vigna Est',
      superficie: 1.2,
      clienteId: extra.contoTerzi ? 'cli1' : null,
      polygonCoords: triangolo
    });
  });
}

function seedLavoroApprovazione(partial = {}) {
  lavState.docs.clear();
  const terreno = {
    nome: partial.contoTerzi ? 'Campo del cliente Rossi' : (partial.terrenoNome || 'Vigna Est Sangiovese'),
    superficie: 2,
    polygonCoords: triangolo,
    clienteId: partial.contoTerzi ? 'cli1' : null,
    coltura: partial.coltura || 'vite'
  };
  lavState.docs.set(keyDoc('terreni', partial.terrenoId || 'terr-1'), terreno);
  const lavoro = {
    id: partial.id || 'lav-ok',
    nome: partial.nome || 'Trattamento Vigna Est',
    tipoLavoro: partial.tipoLavoro || 'Trattamento',
    terrenoId: partial.terrenoId || 'terr-1',
    stato: partial.stato || 'completato_da_approvare',
    dataInizio: { toDate: () => new Date(2026, 11, 22) },
    percentualeCompletamento: partial.percentualeCompletamento ?? 100,
    macchinaId: partial.senzaMezzi ? null : (partial.macchinaId || 'trattore-1'),
    attrezzoId: partial.senzaMezzi ? null : (partial.attrezzoId || 'atomizzatore-1'),
    clienteId: partial.contoTerzi ? 'cli1' : null,
    miscelaPrevista: partial.senzaProdotti ? null : { prodotti: [{ prodottoId: 'rame', quantita: 2 }] },
    ...partial.lavoro
  };
  lavState.docs.set(keyDoc('lavori', lavoro.id), { ...lavoro });
  lavState.docs.set(keyDoc('macchine', 'trattore-1'), { stato: 'in_uso', tipo: 'trattore' });
  lavState.docs.set(keyDoc('macchine', 'atomizzatore-1'), { stato: 'in_uso', tipo: 'attrezzo' });
  return lavoro;
}

beforeEach(() => {
  oreState.lavori = [];
  oreState.oreByLavoro = new Map();
  oreState.docs = new Map();
  oreState.delayMs = 12;
  oreState.failOreLavoroId = null;
  oreState.inFlight = 0;
  oreState.maxInFlight = 0;
  oreState.oreReads = 0;
  oreState.writes = [];
  oreState.trattieniLetture = false;
  liberaLettureOre();
  oreState.lettureInAttesa = [];
  lavState.docs = new Map();
  lavState.order = [];
  lavState.scaricoCalls = 0;
  lavState.scaricoHold = null;
  lavState.failScarico = false;
  lavState.updateMacchina = [];
  lavState.diarioAt = 0;
  lavState.trattieniRicariche = false;
  lavState.trattieniModuli = false;
  lavState.seq = 0;
  azzeraPassiApprovazione();
  vi.clearAllMocks();
  resetLockChiusuraPerTest();
  resetAttesaChiusuraLavoroPerTest();
  window.confirm = vi.fn(() => true);
  window.applyFilters = vi.fn();
});

describe('punto 1 — ore dal campo', () => {
  it('su 28 lavori le letture partono insieme, con un tetto, stesso ordine e stesso numero di prima', async () => {
    seedLavoriOre(28);
    oreState.trattieniLetture = true;
    const gruppiMinimi = Math.ceil(28 / LETTURE_ORE_IN_GRUPPO);
    let orePromise;
    try {
      orePromise = caricaOreUtente({}, 't1', 'op1', operaio);
      await attendiCondizione(
        () => oreState.lettureInAttesa.length >= LETTURE_ORE_IN_GRUPPO,
        'L’operaio ha aperto le ore, anche di sabato o domenica, ma le letture sono partite una alla volta invece che insieme.'
      );
      expect(oreState.lettureInAttesa).toHaveLength(LETTURE_ORE_IN_GRUPPO);
      expect(oreState.maxInFlight).toBeGreaterThan(1);
      expect(oreState.maxInFlight).toBe(LETTURE_ORE_IN_GRUPPO);
      expect(oreState.maxInFlight).toBeLessThanOrEqual(LETTURE_ORE_IN_GRUPPO);

      liberaLettureOre(1);
      await attendiCondizione(
        () => oreState.oreReads === LETTURE_ORE_IN_GRUPPO + 1
          && oreState.lettureInAttesa.length === LETTURE_ORE_IN_GRUPPO,
        'Quando una lettura delle ore è finita, non ne è partita un’altra al suo posto.'
      );

      let gruppi = 1;
      liberaLettureOre();
      await attendiCondizione(
        () => oreState.lettureInAttesa.length > 0
          || (oreState.oreReads === 28 && oreState.inFlight === 0),
        'Le letture delle ore si sono fermate prima di arrivare a tutti i 28 lavori.'
      );
      while (oreState.lettureInAttesa.length > 0) {
        gruppi += 1;
        expect(oreState.lettureInAttesa.length).toBeLessThanOrEqual(LETTURE_ORE_IN_GRUPPO);
        liberaLettureOre();
        await attendiCondizione(
          () => oreState.lettureInAttesa.length > 0
            || (oreState.oreReads === 28 && oreState.inFlight === 0),
          'Le letture delle ore si sono fermate prima di arrivare a tutti i 28 lavori.'
        );
      }
      expect(gruppi).toBe(gruppiMinimi);

      const ore = await orePromise;
      expect(ore).toHaveLength(28);
      expect(ore.map((r) => r.lavoroId)).toEqual(oreState.lavori.map((l) => l.id));
      expect(oreState.oreReads).toBe(28);
      expect(oreState.maxInFlight).toBeGreaterThan(1);
      expect(oreState.maxInFlight).toBeLessThanOrEqual(LETTURE_ORE_IN_GRUPPO);
    } finally {
      oreState.trattieniLetture = false;
      liberaLettureOre();
      if (orePromise) await orePromise.catch(() => {});
    }
  });

  it('dopo il salvataggio il riquadro rilegge le ore: il controllo di sovrapposizione resta aggiornato', async () => {
    seedLavoriOre(3, { senzaOre: true });
    await salvaNuovaOra({}, 't1', operaio, {
      lavoroId: 'lav-00',
      data: '2026-12-22',
      orarioInizio: '08:00',
      orarioFine: '12:00',
      pauseMinuti: 0
    });
    const giorno = await caricaOreUtenteGiorno({}, 't1', 'op1', '2026-12-22', operaio);
    expect(giorno).toHaveLength(1);
    expect(giorno[0].orarioInizio).toBe('08:00');
    expect(oreState.oreReads).toBeGreaterThanOrEqual(6);
  });

  it('blocca le ore sovrapposte sullo stesso lavoro e su un altro lavoro dello stesso giorno', async () => {
    seedLavoriOre(2, { senzaOre: true });
    oreState.oreByLavoro.set('lav-00', [{
      id: 'gia',
      operaioId: 'op1',
      data: '2026-12-22',
      orarioInizio: '08:00',
      orarioFine: '12:00',
      stato: 'da_validare'
    }]);
    await expect(salvaNuovaOra({}, 't1', operaio, {
      lavoroId: 'lav-00',
      data: '2026-12-22',
      orarioInizio: '09:00',
      orarioFine: '11:00',
      pauseMinuti: 0
    })).rejects.toMatchObject({ code: 'ORE_SOVRAPPOSTE' });
    await expect(salvaNuovaOra({}, 't1', operaio, {
      lavoroId: 'lav-01',
      data: '2026-12-22',
      orarioInizio: '10:00',
      orarioFine: '13:00',
      pauseMinuti: 0
    })).rejects.toMatchObject({ code: 'ORE_SOVRAPPOSTE' });
    expect(oreState.writes.filter((w) => w.tipo === 'add')).toHaveLength(0);
  });

  it('permette ore che si toccano alle 12:00', async () => {
    seedLavoriOre(1, { senzaOre: true });
    oreState.oreByLavoro.set('lav-00', [{
      id: 'mattina',
      operaioId: 'op1',
      data: '2026-12-22',
      orarioInizio: '08:00',
      orarioFine: '12:00',
      stato: 'da_validare'
    }]);
    const id = await salvaNuovaOra({}, 't1', operaio, {
      lavoroId: 'lav-00',
      data: '2026-12-22',
      orarioInizio: '12:00',
      orarioFine: '16:00',
      pauseMinuti: 0
    });
    expect(id).toBeTruthy();
    expect(oreState.writes.filter((w) => w.tipo === 'add')).toHaveLength(1);
  });

  it('modifica ed elimina un’ora già segnata', async () => {
    seedLavoriOre(1, { senzaOre: true });
    oreState.docs.set(keyDoc('lavori', 'lav-00'), { ...oreState.lavori[0] });
    const oraRef = {
      id: 'ora-mod',
      operaioId: 'op1',
      data: '2026-12-22',
      orarioInizio: '08:00',
      orarioFine: '10:00',
      pauseMinuti: 0,
      stato: 'da_validare',
      note: ''
    };
    oreState.oreByLavoro.set('lav-00', [oraRef]);
    oreState.docs.set(keyDoc('oreOperai', 'ora-mod'), oraRef);
    await modificaOraPropria({}, 't1', operaio, 'lav-00', 'ora-mod', {
      orarioInizio: '08:30',
      orarioFine: '10:30'
    });
    expect(oreState.writes.some((w) => w.tipo === 'update')).toBe(true);
    await eliminaOraPropria({}, 't1', operaio, 'lav-00', 'ora-mod');
    expect((oreState.oreByLavoro.get('lav-00') || []).find((r) => r.id === 'ora-mod')).toBeUndefined();
  });

  it('legge le ore dei campi aziendali e di quelli del cliente', async () => {
    seedLavoriOre(4, { contoTerzi: true });
    const ore = await caricaOreUtente({}, 't1', 'op1', operaio);
    expect(ore).toHaveLength(4);
    expect(ore[0].lavoroNome).toContain('Campo cliente');
  });

  it('operaio senza ore: elenco vuoto, una lettura per lavoro', async () => {
    seedLavoriOre(5, { senzaOre: true });
    const ore = await caricaOreUtente({}, 't1', 'op1', operaio);
    expect(ore).toEqual([]);
    expect(oreState.oreReads).toBe(5);
  });

  it('sabato e domenica si possono segnare come gli altri giorni', async () => {
    seedLavoriOre(2, { senzaOre: true });
    await salvaNuovaOra({}, 't1', operaio, {
      lavoroId: 'lav-00',
      data: '2026-12-26',
      orarioInizio: '08:00',
      orarioFine: '12:00',
      pauseMinuti: 0
    });
    await salvaNuovaOra({}, 't1', operaio, {
      lavoroId: 'lav-01',
      data: '2026-12-27',
      orarioInizio: '08:00',
      orarioFine: '11:00',
      pauseMinuti: 0
    });
    const sabato = await caricaOreUtenteGiorno({}, 't1', 'op1', '2026-12-26', operaio);
    const domenica = await caricaOreUtenteGiorno({}, 't1', 'op1', '2026-12-27', operaio);
    expect(sabato).toHaveLength(1);
    expect(domenica).toHaveLength(1);
  });

  it('se una lettura ore fallisce non salva come se non ci fossero sovrapposizioni', async () => {
    seedLavoriOre(6, { senzaOre: true });
    oreState.failOreLavoroId = 'lav-03';
    await expect(salvaNuovaOra({}, 't1', operaio, {
      lavoroId: 'lav-00',
      data: '2026-12-22',
      orarioInizio: '08:00',
      orarioFine: '12:00',
      pauseMinuti: 0
    })).rejects.toThrow(/lettura ore non riuscita/);
    expect(oreState.writes.filter((w) => w.tipo === 'add')).toHaveLength(0);
  });

  it('coda caposquadra: stesse ore, letture a gruppi', async () => {
    oreState.delayMs = 12;
    oreState.lavori = Array.from({ length: 12 }, (_, i) => ({
      id: `sq-${i}`,
      nome: `Filare ${i + 1}`,
      caposquadraId: 'capo1',
      stato: 'in_corso'
    }));
    oreState.lavori.forEach((lav, i) => {
      oreState.oreByLavoro.set(lav.id, [{
        id: `p-${i}`,
        operaioId: 'op1',
        stato: 'da_validare',
        creatoIl: { toDate: () => new Date(2026, 11, 22, 8, i) },
        data: '2026-12-22'
      }]);
    });
    const rows = await getOreDaValidare('capo1');
    expect(rows).toHaveLength(12);
    expect(oreState.maxInFlight).toBeGreaterThan(1);
    expect(oreState.maxInFlight).toBeLessThanOrEqual(LETTURE_ORE_IN_GRUPPO);
  });

  it('segnatura ore e workspace campo usano lo stesso tetto di letture', () => {
    const segnatura = readFileSync(path.join(root, 'core/segnatura-ore-standalone.html'), 'utf8');
    const campo = readFileSync(path.join(root, 'core/mobile/js/field-workspace-controller.js'), 'utf8');
    expect(segnatura).toContain('eseguiConLimite(lavoriVisibili, LETTURE_ORE_IN_GRUPPO');
    expect(campo).toContain('eseguiConLimite(works, LETTURE_ORE_IN_GRUPPO');
    expect(campo).toContain('caricaOreGiornoLavoro(oreRef, giorno)');
  });
});

describe('punto 2 — approvazione lavoro', () => {
  async function approva(lavoro, extra = {}) {
    const { approvaLavoro } = await import('../core/admin/js/gestione-lavori-events.js');
    const lavoriList = extra.lavoriList || [lavoro];
    const updateMacchina = extra.updateMacchina || (async (id, stato) => {
      lavState.order.push(`mezzo:${id}:${stato}`);
      lavState.updateMacchina.push({ id, stato });
      if (extra.failMezzo) throw new Error('mezzo non aggiornato');
      await attendi(10);
    });
    const loadTrattori = extra.loadTrattori || (async () => {
      lavState.order.push('loadTrattori');
      await eseguiPassoApprovazione('trattori', lavState.trattieniRicariche);
    });
    const loadAttrezzi = extra.loadAttrezzi || (async () => {
      lavState.order.push('loadAttrezzi');
      await eseguiPassoApprovazione('attrezzi', lavState.trattieniRicariche);
    });
    const diario = extra.diario === undefined
      ? async () => {
        lavState.order.push('diario');
        lavState.diarioAt = Date.now();
      }
      : extra.diario;
    await approvaLavoro(
      lavoro.id,
      lavoriList,
      't1',
      {},
      { id: 'mgr1' },
      extra.hasParco !== false,
      extra.hasContoTerzi === true,
      updateMacchina,
      loadTrattori,
      loadAttrezzi,
      extra.loadLavori || (async () => { lavState.order.push('loadLavori'); }),
      diario
    );
  }

  it('approva con prodotti, trattore e attrezzo: scarico unico, mezzi liberati, passi dipendenti in ordine, letture indipendenti insieme', async () => {
    const lavoro = seedLavoroApprovazione();
    lavState.trattieniRicariche = true;
    lavState.trattieniModuli = true;
    let approvazione;
    try {
      approvazione = approva(lavoro);
      await attendiCondizione(
        () => lavState.passi.trattori.inizio > 0 && lavState.passi.attrezzi.inizio > 0,
        'Il titolare ha approvato il trattamento, ma trattori e attrezzi sono stati ricaricati uno dopo l’altro.'
      );
      expect(lavState.passi.trattori.fine).toBe(0);
      expect(lavState.passi.attrezzi.fine).toBe(0);
      expect(lavState.passi.trattori.inizio).toBeGreaterThan(0);
      expect(lavState.passi.attrezzi.inizio).toBeGreaterThan(0);
      lavState.passi.trattori.apri();
      lavState.passi.attrezzi.apri();

      await attendiCondizione(
        () => lavState.passi.vigneti.inizio > 0 && lavState.passi.piano.inizio > 0,
        'Dopo l’approvazione, vigne e piano stagionale sono stati aggiornati uno dopo l’altro.'
      );
      expect(lavState.passi.vigneti.fine).toBe(0);
      expect(lavState.passi.piano.fine).toBe(0);
      expect(lavState.passi.vigneti.inizio).toBeGreaterThan(0);
      expect(lavState.passi.piano.inizio).toBeGreaterThan(0);
      lavState.passi.vigneti.apri();
      lavState.passi.piano.apri();

      await approvazione;
    } finally {
      lavState.trattieniRicariche = false;
      lavState.trattieniModuli = false;
      apriTuttiIPassi();
      if (approvazione) await approvazione.catch(() => {});
    }

    expect(lavState.scaricoCalls).toBe(1);
    expect(lavState.docs.get(keyDoc('lavori', lavoro.id)).stato).toBe('completato');
    expect(lavState.updateMacchina.map((x) => x.id)).toEqual(['trattore-1', 'atomizzatore-1']);
    const iTerreno = lavState.order.findIndex((x) => x.startsWith('getDoc:terreni:'));
    const iUpdate = lavState.order.findIndex((x) => x.startsWith('updateDoc:lavori:'));
    const iScarico = lavState.order.findIndex((x) => x.startsWith('scarico:'));
    const iTrattore = lavState.order.findIndex((x) => x === 'mezzo:trattore-1:disponibile');
    const iAttrezzo = lavState.order.findIndex((x) => x === 'mezzo:atomizzatore-1:disponibile');
    const iLoadT = lavState.order.findIndex((x) => x === 'loadTrattori');
    const iLoadA = lavState.order.findIndex((x) => x === 'loadAttrezzi');
    const iLista = lavState.order.findIndex((x) => x === 'loadLavori');
    expect(iTerreno).toBeGreaterThanOrEqual(0);
    expect(iUpdate).toBeGreaterThan(iTerreno);
    expect(iScarico).toBeGreaterThan(iUpdate);
    expect(iTrattore).toBeGreaterThan(iScarico);
    expect(iAttrezzo).toBeGreaterThan(iTrattore);
    expect(iLoadT).toBeGreaterThan(iAttrezzo);
    expect(iLoadA).toBeGreaterThan(iAttrezzo);
    expect(iLista).toBeGreaterThan(iLoadT);
    expect(iLista).toBeGreaterThan(iLoadA);
    expect(lavState.passi.trattori.inizio).toBeLessThan(lavState.passi.attrezzi.fine);
    expect(lavState.passi.attrezzi.inizio).toBeLessThan(lavState.passi.trattori.fine);
    expect(lavState.order).toContain('vigneti');
    expect(lavState.order).toContain('piano');
    expect(lavState.passi.vigneti.inizio).toBeLessThan(lavState.passi.piano.fine);
    expect(lavState.passi.piano.inizio).toBeLessThan(lavState.passi.vigneti.fine);
    expect(showAlert).toHaveBeenCalledWith('Lavoro approvato con successo!', 'success');
  });

  it('se il titolare annulla la conferma non scrive nulla', async () => {
    const lavoro = seedLavoroApprovazione();
    window.confirm = vi.fn(() => false);
    await approva(lavoro);
    expect(lavState.scaricoCalls).toBe(0);
    expect(lavState.order.filter((x) => x.startsWith('updateDoc:'))).toHaveLength(0);
    expect(lavState.docs.get(keyDoc('lavori', lavoro.id)).stato).toBe('completato_da_approvare');
  });

  it('doppio clic: durante l’approvazione il pulsante resta spento e lo scarico parte una sola volta', async () => {
    const lavoro = seedLavoroApprovazione();
    document.body.innerHTML = `<button type="button" onclick="approvaLavoro('${lavoro.id}')">Approva</button>`;
    let release;
    lavState.scaricoHold = new Promise((resolve) => { release = resolve; });
    const first = approva(lavoro);
    await vi.waitFor(() => {
      expect(document.querySelector('button').disabled).toBe(true);
    });
    expect(lavState.scaricoCalls).toBe(1);
    release();
    await first;
    expect(document.querySelector('button').disabled).toBe(false);
    expect(lavState.scaricoCalls).toBe(1);
  });

  it('lavoro senza prodotti o senza mezzi si approva lo stesso', async () => {
    const senzaProdotti = seedLavoroApprovazione({ senzaProdotti: true, id: 'lav-np' });
    await approva(senzaProdotti);
    expect(lavState.docs.get(keyDoc('lavori', 'lav-np')).stato).toBe('completato');
    lavState.scaricoCalls = 0;
    lavState.updateMacchina = [];
    const senzaMezzi = seedLavoroApprovazione({ senzaMezzi: true, id: 'lav-nm' });
    await approva(senzaMezzi);
    expect(lavState.updateMacchina).toHaveLength(0);
    expect(lavState.docs.get(keyDoc('lavori', 'lav-nm')).stato).toBe('completato');
  });

  it('lavoro parziale e ripresa restano parziali in approvazione', async () => {
    const lavoro = seedLavoroApprovazione({
      id: 'lav-parz',
      percentualeCompletamento: 40,
      lavoro: {
        completamentoParziale: true,
        percentualeCompletamentoTracciata: 40,
        superficieTotaleLavorata: 0.8
      }
    });
    await approva(lavoro);
    const salvato = lavState.docs.get(keyDoc('lavori', 'lav-parz'));
    expect(salvato.stato).toBe('completato');
    expect(salvato.completamentoParziale).toBe(true);
  });

  it('mezzo ancora usato da un altro lavoro in corso resta occupato in elenco', async () => {
    const lavoro = seedLavoroApprovazione();
    const altro = {
      id: 'lav-altro',
      stato: 'in_corso',
      macchinaId: 'trattore-1',
      attrezzoId: null
    };
    await approva(lavoro, { lavoriList: [lavoro, altro] });
    expect(lavState.updateMacchina.some((x) => x.id === 'trattore-1')).toBe(true);
    expect(statoMacchinaMostrato('disponibile', [], 'trattore-1', [altro])).toBe('in_uso');
  });

  it('macchina avviata dal campo: in approvazione si chiede comunque di liberarla', async () => {
    const lavoro = seedLavoroApprovazione({
      lavoro: { macchinaId: 'trattore-campo', avviatoDalCampo: true }
    });
    lavState.docs.set(keyDoc('macchine', 'trattore-campo'), { stato: 'in_uso' });
    await approva(lavoro);
    expect(lavState.updateMacchina[0]).toEqual({ id: 'trattore-campo', stato: 'disponibile' });
  });

  it('errore sullo scarico: avvisa e non finge il successo pieno; errore sul mezzo: messaggio di errore', async () => {
    const lavoro = seedLavoroApprovazione();
    lavState.failScarico = true;
    await approva(lavoro);
    expect(showAlert).toHaveBeenCalled();
    expect(showAlert.mock.calls.some((c) => String(c[0]).includes('approvato con successo'))).toBe(false);

    showAlert.mockClear();
    lavState.failScarico = false;
    const lavoro2 = seedLavoroApprovazione({ id: 'lav-mezzo' });
    await approva(lavoro2, { failMezzo: true });
    expect(showAlert).toHaveBeenCalledWith(expect.stringMatching(/^Errore:/), 'error');
  });

  it.each([
    ['vite', 'Trattamento', 'Vigna Est'],
    ['melo', 'Trattamento', 'Meleto Nord'],
    ['grano', 'Concimazione minerale', 'Campo grano'],
    ['zucchina', 'Semina', 'Orto zucchine'],
    ['vite', 'Trattamento', 'Vigna del cliente']
  ])('%s %s su %s: approvazione completa', async (coltura, tipoLavoro, terrenoNome) => {
    const lavoro = seedLavoroApprovazione({
      id: `lav-${coltura}-${tipoLavoro}`.replace(/\s/g, ''),
      tipoLavoro,
      terrenoNome,
      coltura,
      contoTerzi: terrenoNome.includes('cliente'),
      nome: `${tipoLavoro} ${terrenoNome}`
    });
    await approva(lavoro, { hasContoTerzi: terrenoNome.includes('cliente') });
    expect(lavState.docs.get(keyDoc('lavori', lavoro.id)).stato).toBe('completato');
    expect(lavState.scaricoCalls).toBe(1);
    if (terrenoNome.includes('cliente')) {
      expect(lavState.order).toContain('diario');
    }
  });
});

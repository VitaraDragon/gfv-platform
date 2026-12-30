/**
 * Estate 2026 PR 3: Tony perMese/concimazioni, conto terzi, giacenze,
 * data del pieno e testo notifiche WhatsApp.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateNotificationPrefsForm as validateClient } from '../core/services/notification-policy.js';
import { validateNotificationPrefsForm as validateFunctions } from '../functions/lib/notification-policy.js';

const require = createRequire(import.meta.url);
const {
  buildTrattamentiRiepilogo,
  buildConcimazioniRiepilogo,
  clienteIdDaLavoroETerreno,
  applicaMesiInterventiAlContesto,
} = require('../functions/tony-trattamenti-perimetri-context.js');
const { sliceContextAziendaToTier } = require('../functions/tony-context-tier.js');
const { filterAziendaByModuliAttivi } = require('../functions/tony-module-gate.js');
const {
  getCachedContextAzienda,
  _clearMemoryCacheForTests,
} = require('../functions/tony-context-cache.js');
const {
  formatGiacenzeProdottiReply,
  estraiCandidatiProdottiDaDomanda,
  isDomandaGiacenze,
  isDomandaSottoScorta,
} = require('../functions/tony-giacenze-prodotti.js');
const { tryTonyQuickReplies } = require('../functions/tony-quick-replies.js');
const { tryTonyMultiBlockQuickReply } = require('../functions/tony-multi-block-quick-reply.js');
const {
  validaDataPienoCampo,
  millisMezzogiornoRoma,
  oggiIsoRoma,
  MESSAGGIO_DATA_PIENO,
} = require('../functions/lib/registra-pieno-campo-core.js');
const { handleRegistraPienoCampo } = require('../functions/registra-pieno-campo.js');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');

const root = process.cwd();
const indexSrc = readFileSync(join(root, 'functions/index.js'), 'utf8');

const tipiLavoro = [
  { id: 'tl-trat', nome: 'Trattamento Anticrittogamico Meccanico', categoriaId: 'cat-trat' },
  { id: 'tl-conc', nome: 'Concimazione minerale', categoriaId: 'cat-conc' },
  { id: 'tl-semina', nome: 'Semina meccanica', categoriaId: 'cat-semina' },
];
const categorie = [
  { id: 'cat-trat', nome: 'Trattamenti', codice: 'trattamenti' },
  { id: 'cat-conc', nome: 'Concimazione', codice: 'concimazione' },
  { id: 'cat-semina', nome: 'Semina', codice: 'semina' },
];
const terreni = [
  { id: 't-albana', nome: 'Vigna Collina Albana' },
  { id: 't-melo', nome: 'Meleto Piano' },
  { id: 't-grano', nome: 'Campo Grano Nord' },
  { id: 't-orto', nome: 'Orto Basso' },
];
const terreniClienti = [
  { id: 'tc1', nome: 'Vigna Cliente Sangiovese', clienteId: 'cli-1' },
];

function fontiEstate() {
  return {
    tipiLavoro,
    categorie,
    terreni,
    terreniClienti,
    recordVigneto: [
      {
        impianto: { id: 'v1', terrenoId: 't-albana' },
        trattamento: { id: 'tv-lug', lavoroId: 'lav-lug', data: '2026-07-12', prodotti: [{ prodotto: 'Zolfo' }] },
      },
      {
        impianto: { id: 'v1', terrenoId: 't-albana' },
        trattamento: { id: 'tv-ago', data: '2026-08-04', prodotti: [{ prodotto: 'Rame' }] },
      },
      {
        impianto: { id: 'v1', terrenoId: 't-albana' },
        trattamento: {
          id: 'tv-conc-lug',
          lavoroId: 'lav-conc-lug',
          data: '2026-07-20',
          tipoTrattamento: 'fertilizzante',
          prodotti: [{ prodotto: 'Nitrato' }],
        },
      },
    ],
    recordFrutteto: [
      {
        impianto: { id: 'f1', terrenoId: 't-melo' },
        trattamento: { id: 'tf-set', data: '2026-09-03', prodotti: [{ prodotto: 'Insetticida Melo' }] },
      },
    ],
    recordSeminativo: [
      { id: 'ts-dic', terrenoId: 't-grano', data: '2026-12-02', prodotti: [{ prodotto: 'Diserbante' }] },
    ],
    recordOrticole: [
      { id: 'to-lug', terrenoId: 't-orto', data: '2026-07-08', prodotti: [{ prodotto: 'Rame orto' }] },
    ],
    lavori: [
      {
        id: 'lav-lug',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-albana',
        dataInizio: '2026-07-12',
      },
      {
        id: 'lav-conc-lug',
        stato: 'completato',
        tipoLavoro: 'Concimazione minerale',
        terrenoId: 't-albana',
        dataInizio: '2026-07-20',
      },
      {
        id: 'lav-conc-ago',
        stato: 'completato',
        tipoLavoro: 'Concimazione minerale',
        terrenoId: 't-grano',
        dataInizio: '2026-08-18',
        miscelaPrevista: { prodotti: [{ prodotto: 'Urea' }] },
      },
      {
        id: 'lav-cli',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 'tc1',
        dataInizio: '2026-07-18',
      },
      {
        id: 'lav-annullato',
        stato: 'annullato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-albana',
        dataInizio: '2026-07-22',
      },
      {
        id: 'lav-aperto',
        stato: 'assegnato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-melo',
        dataInizio: '2026-08-01',
      },
      {
        id: 'lav-semina',
        stato: 'completato',
        tipoLavoro: 'Semina meccanica',
        terrenoId: 't-grano',
        dataInizio: '2026-10-10',
        miscelaPrevista: { prodotti: [{ prodotto: 'Semente grano' }] },
      },
    ],
    attivita: [
      {
        id: 'att-conc-set',
        tipoLavoro: 'Concimazione minerale',
        terrenoId: 't-orto',
        data: '2026-09-11',
      },
    ],
  };
}

describe('8a trattamenti e concimazioni per periodo', () => {
  it('una domanda su luglio-settembre riceve solo i dati estivi', () => {
    const fonti = fontiEstate();
    const tratt = buildTrattamentiRiepilogo(fonti);
    const conc = buildConcimazioniRiepilogo(fonti);
    expect(tratt.perAnno.find((a) => a.anno === '2026').totale).toBe(tratt.totale);
    expect(tratt.perMese.map((m) => m.mese)).toEqual(expect.arrayContaining(['2026-07', '2026-08', '2026-09', '2026-12']));
    expect(conc.totale).toBe(3);
    expect(conc.perMese.map((m) => m.mese)).toEqual(expect.arrayContaining(['2026-07', '2026-08', '2026-09']));
    expect(tratt.totale).toBe(5);

    const ctx = applicaMesiInterventiAlContesto(
      { trattamentiRiepilogo: tratt, concimazioniRiepilogo: conc },
      'Quanti trattamenti e concimazioni abbiamo fatto da luglio a settembre 2026?'
    );
    expect(ctx.trattamentiRiepilogo.perMese.map((m) => m.mese).sort()).toEqual(['2026-07', '2026-08', '2026-09']);
    expect(ctx.trattamentiRiepilogo.perMese.some((m) => m.mese === '2026-12')).toBe(false);
    expect(ctx.concimazioniRiepilogo.perMese.map((m) => m.mese).sort()).toEqual(['2026-07', '2026-08', '2026-09']);
    expect(ctx.trattamentiRiepilogo.totale).toBe(tratt.totale);
  });

  it('tonyAsk e tonyAskStream usano lo stesso contesto mesi', () => {
    expect(indexSrc).toContain('applicaMesiInterventiAlContesto');
    expect(indexSrc).toContain('exports.handleTonyAskRequest = handleTonyAskRequest');
    const streamSrc = readFileSync(join(root, 'functions/tony-ask-stream.js'), 'utf8');
    expect(streamSrc).toContain('handleTonyAskRequest');
  });

  it('totali annuali, clienti separati, annullati e duplicati restano invariati', () => {
    const fonti = fontiEstate();
    const tratt = buildTrattamentiRiepilogo(fonti);
    expect(tratt.totale).toBe(5);
    expect(tratt.clienti.totale).toBe(1);
    expect(tratt.perAnno.find((a) => a.anno === '2026').totale).toBe(5);
    const sliced = sliceContextAziendaToTier(
      { trattamentiRiepilogo: tratt, concimazioniRiepilogo: buildConcimazioniRiepilogo(fonti), terreni },
      'T3'
    );
    expect(sliced.trattamentiRiepilogo).toBeTruthy();
    expect(sliced.concimazioniRiepilogo).toBeTruthy();
    const gated = filterAziendaByModuliAttivi(
      { trattamentiRiepilogo: tratt, concimazioniRiepilogo: buildConcimazioniRiepilogo(fonti) },
      ['tony', 'vigneto']
    );
    expect(gated.trattamentiRiepilogo.clienti).toBeUndefined();
    expect(gated.concimazioniRiepilogo.clienti).toBeUndefined();
    expect(gated.concimazioniRiepilogo.totale).toBe(3);
  });
});

describe('8b lavori conto terzi senza preventivo', () => {
  it('usa il cliente del terreno se il lavoro non ha clienteId', () => {
    const byId = new Map(terreniClienti.map((t) => [t.id, t]));
    expect(clienteIdDaLavoroETerreno({ terrenoId: 'tc1' }, byId)).toBe('cli-1');
    expect(clienteIdDaLavoroETerreno({ clienteId: 'cli-2', terrenoId: 'tc1' }, byId)).toBe('cli-2');
    expect(clienteIdDaLavoroETerreno({ terrenoId: 't-albana' }, new Map(terreni.map((t) => [t.id, t])))).toBe('');
    expect(indexSrc).toContain('clienteIdDaLavoroETerreno');
    expect(indexSrc).not.toMatch(/const cid = l\.clienteId;/);
  });
});

describe('8c giacenze KARATE e casi vicini', () => {
  const prodotti = [
    { id: 'k1', nome: 'KARATE', giacenza: 4, unitaMisura: 'L', attivo: true },
    { id: 'd1', nome: 'DECIS', giacenza: 2, unitaMisura: 'L', attivo: true },
    { id: 'u1', nome: 'UREA', giacenza: 40, unitaMisura: 'kg', attivo: true },
    { id: 'g1', nome: 'GASOLIO', giacenza: 120, unitaMisura: 'L', attivo: true },
    { id: 'z1', nome: 'KARATE ZEON 1.5', giacenza: 6.5, unitaMisura: 'L', attivo: true },
  ];

  it('Quali sono le giacenze di KARATE, DECIS, UREA e GASOLIO restituisce tutti e 4', () => {
    const message = 'Quali sono le giacenze di KARATE, DECIS, UREA e GASOLIO?';
    expect(estraiCandidatiProdottiDaDomanda(message)).toEqual(['KARATE', 'DECIS', 'UREA', 'GASOLIO']);
    const text = formatGiacenzeProdottiReply(message, prodotti.slice(0, 4), { prodotti: prodotti.slice(0, 4) });
    expect(text).toMatch(/KARATE: 4 L/);
    expect(text).toMatch(/DECIS: 2 L/);
    expect(text).toMatch(/UREA: 40 kg/);
    expect(text).toMatch(/GASOLIO: 120 L/);
  });

  it('il primo prodotto non si perde in seconda o ultima posizione e KARATE ZEON 1.5 resta intero', () => {
    expect(estraiCandidatiProdottiDaDomanda('Dammi le giacenze di DECIS, KARATE ZEON 1.5 e UREA?')).toEqual([
      'DECIS',
      'KARATE ZEON 1.5',
      'UREA',
    ]);
    const text = formatGiacenzeProdottiReply(
      'Mostrami le giacenze di UREA, GASOLIO e KARATE ZEON 1.5?',
      prodotti,
      { prodotti }
    );
    expect(text).toMatch(/KARATE ZEON 1.5: 6,5 L/);
    expect(text).toMatch(/UREA: 40 kg/);
    expect(text).toMatch(/GASOLIO: 120 L/);
  });

  it('giacenza singola, generali e sotto scorta restano come prima', () => {
    expect(isDomandaGiacenze('Che giacenza ho di DECIS?', prodotti)).toBe(true);
    expect(formatGiacenzeProdottiReply('Che giacenza ho di DECIS?', prodotti, { prodotti })).toBe('DECIS: 2 L.');
    expect(formatGiacenzeProdottiReply('Che giacenze ho in magazzino?', prodotti, { prodotti })).toMatch(/Giacenze in magazzino/);
    expect(isDomandaSottoScorta('Quali prodotti sono sotto scorta?')).toBe(true);
    const hit = tryTonyQuickReplies({
      message: 'Quali prodotti sono sotto scorta?',
      ctx: {
        azienda: { prodotti, summarySottoScorta: 'Nessun prodotto sotto scorta tra quelli con soglia minima impostata (giacenza inferiore alla soglia).', prodottiSottoScorta: [] },
        moduli_attivi: ['magazzino', 'tony'],
        dashboard: { moduli_attivi: ['magazzino', 'tony'] },
      },
    });
    expect(hit.id).toBe('query_scorte');
  });
});

describe('cache contesto non nasconde i nuovi riepiloghi', () => {
  it('un payload vecchio senza perMese viene ricostruito', async () => {
    _clearMemoryCacheForTests();
    const store = new Map();
    const db = {
      collection() {
        return {
          doc() {
            return {
              collection() {
                return {
                  doc() {
                    return {
                      async get() {
                        const data = store.get('latest');
                        return { exists: !!data, data: () => data };
                      },
                      async set(data) {
                        store.set('latest', data);
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
    };
    store.set('latest', {
      payload: { trattamentiRiepilogo: { totale: 1, perAnno: [] } },
      expiresAt: new Date(Date.now() + 60_000),
    });
    let builds = 0;
    const result = await getCachedContextAzienda(
      db,
      't1',
      async () => {
        builds += 1;
        return {
          trattamentiRiepilogo: { totale: 1, perAnno: [], perMese: [] },
          concimazioniRiepilogo: { totale: 0, perAnno: [], perMese: [], perTerreno: [] },
        };
      },
      { tierMax: 'T4' }
    );
    expect(result.cacheHit).toBe(false);
    expect(builds).toBe(1);
    expect(result.azienda.concimazioniRiepilogo).toBeTruthy();
  });
});

describe('domande vicine invariate', () => {
  it('lavori aperti, lavori di oggi e meteo non diventano giacenze', async () => {
    const ctx = {
      azienda: {
        prodotti: [{ id: 'u1', nome: 'UREA', giacenza: 40, unitaMisura: 'kg', attivo: true }],
        lavoriApertiRiepilogo: { totaleAperti: 4, assegnati: 2, sospesiSemplici: 1, rinviati: 1 },
      },
      moduli_attivi: ['tony', 'manodopera', 'magazzino', 'meteo'],
      dashboard: { moduli_attivi: ['tony', 'manodopera', 'magazzino', 'meteo'] },
    };
    expect(isDomandaGiacenze('Quanti lavori sono aperti?', ctx.azienda.prodotti)).toBe(false);
    expect(isDomandaGiacenze('Quanti lavori ci sono oggi?', ctx.azienda.prodotti)).toBe(false);
    const meteo = await tryTonyMultiBlockQuickReply({
      message: 'Che tempo fa oggi?',
      ctx,
    });
    expect(meteo == null || !/KARATE|giacenz/i.test(String(meteo.text || ''))).toBe(true);
  });
});

function isIncrement(value) {
  return !!(value && typeof value === 'object' && value.constructor && value.constructor.name === 'NumericIncrementTransform');
}

function fakeDb(seed) {
  const docs = new Map(Object.entries(seed || {}));
  let auto = 1;
  function ref(path) {
    return {
      path,
      id: path.split('/').pop(),
      async get() {
        if (!docs.has(path)) return { exists: false, data: () => undefined, id: path.split('/').pop() };
        return { exists: true, data: () => docs.get(path), id: path.split('/').pop(), ref: ref(path) };
      },
    };
  }
  function collectionApi(path) {
    return {
      doc(id) {
        const docId = id || `auto-${auto++}`;
        return ref(`${path}/${docId}`);
      },
      async get() {
        const rows = [];
        docs.forEach((data, p) => {
          if (p.startsWith(path + '/') && !p.slice(path.length + 1).includes('/')) {
            rows.push({ id: p.split('/').pop(), data: () => data, ref: ref(p) });
          }
        });
        return { docs: rows, forEach(fn) { rows.forEach(fn); } };
      },
    };
  }
  return {
    docs,
    collection(name) {
      return {
        doc(id) {
          const docId = id;
          const base = `${name}/${docId}`;
          return {
            ...ref(base),
            collection(sub) {
              return collectionApi(`${base}/${sub}`);
            },
          };
        },
      };
    },
    async runTransaction(fn) {
      const tx = {
        async get(docRef) {
          return docRef.get();
        },
        set(docRef, data) {
          docs.set(docRef.path, { ...data });
        },
        update(docRef, data) {
          const cur = Object.assign({}, docs.get(docRef.path) || {});
          Object.keys(data).forEach((key) => {
            if (isIncrement(data[key])) cur[key] = Number(cur[key] || 0) + Number(data[key].operand);
            else cur[key] = data[key];
          });
          docs.set(docRef.path, cur);
        },
      };
      return fn(tx);
    },
  };
}

function seedPieno() {
  return {
    'users/op1': { tenantId: 'az1', ruoli: ['operaio'], stato: 'attivo' },
    'tenants/az1': { modules: ['magazzino'] },
    'tenants/az1/lavori/lav1': { macchinaId: 't5', stato: 'in_corso', operaioId: 'op1', dataInizio: '2026-07-10' },
    'tenants/az1/prodotti/gas': { categoria: 'carburante', giacenza: 800, attivo: true, prezzoUnitario: 1.4 },
    'tenants/az1/macchine/t5': { tipo: 'trattore', stato: 'attivo' },
  };
}

describe('15 data del pieno', () => {
  it('accetta sabato, domenica, oggi e rifiuta date impossibili o future', () => {
    const now = new Date('2026-12-30T10:00:00Z');
    expect(validaDataPienoCampo('2026-07-18', { presente: true, now }).ok).toBe(true);
    expect(validaDataPienoCampo('2026-07-19', { presente: true, now }).ok).toBe(true);
    expect(validaDataPienoCampo(oggiIsoRoma(now), { presente: true, now }).ok).toBe(true);
    expect(validaDataPienoCampo('2026-02-30', { presente: true, now }).error).toBe(MESSAGGIO_DATA_PIENO);
    expect(validaDataPienoCampo('', { presente: true, now }).ok).toBe(false);
    expect(validaDataPienoCampo(null, { presente: true, now }).ok).toBe(false);
    expect(validaDataPienoCampo('2026-12-31', { presente: true, now }).ok).toBe(false);
    expect(validaDataPienoCampo(undefined, { presente: false, now }).assente).toBe(true);
  });

  it('a mezzanotte e al cambio ora legale il giorno di Roma resta stabile', () => {
    expect(oggiIsoRoma(new Date('2026-07-17T22:00:00Z'))).toBe('2026-07-18');
    expect(oggiIsoRoma(new Date('2026-03-29T00:30:00Z'))).toBe('2026-03-29');
    const noon = new Date(millisMezzogiornoRoma('2026-07-18'));
    expect(oggiIsoRoma(noon)).toBe('2026-07-18');
    expect(noon.toLocaleString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', hourCycle: 'h23' })).toMatch(/12/);
    const dst = new Date(millisMezzogiornoRoma('2026-03-29'));
    expect(oggiIsoRoma(dst)).toBe('2026-03-29');
  });

  it('salva il pieno del 18/07/2026 a mezzogiorno e createdAt al momento reale', async () => {
    const db = fakeDb(seedPieno());
    const before = Date.now();
    const res = await handleRegistraPienoCampo(
      {
        auth: { uid: 'op1' },
        data: { tenantId: 'az1', lavoroId: 'lav1', prodottoId: 'gas', quantita: 40, data: '2026-07-18' },
      },
      { db, now: new Date('2026-12-30T10:00:00Z') }
    );
    expect(res.movimentoId).toBeTruthy();
    const mov = [...db.docs.entries()].find(([path]) => path.includes('/movimentiMagazzino/'))[1];
    expect(oggiIsoRoma(mov.data.toDate())).toBe('2026-07-18');
    expect(mov.data.toDate().toLocaleString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', hourCycle: 'h23' })).toMatch(/12/);
    expect(mov.createdAt).toEqual(FieldValue.serverTimestamp());
    expect(db.docs.get('tenants/az1/prodotti/gas').giacenza).toBe(760);
    expect(Date.now()).toBeGreaterThanOrEqual(before);
  });

  it('client vecchio senza data salva Timestamp.now e un solo scarico', async () => {
    const db = fakeDb(seedPieno());
    const before = Timestamp.now();
    await handleRegistraPienoCampo(
      { auth: { uid: 'op1' }, data: { tenantId: 'az1', lavoroId: 'lav1', prodottoId: 'gas', quantita: 10 } },
      { db }
    );
    const movimenti = [...db.docs.keys()].filter((p) => p.includes('/movimentiMagazzino/'));
    expect(movimenti).toHaveLength(1);
    const mov = db.docs.get(movimenti[0]);
    expect(mov.data.toMillis()).toBeGreaterThanOrEqual(before.toMillis() - 1000);
    expect(db.docs.get('tenants/az1/prodotti/gas').giacenza).toBe(790);
  });

  it('data futura o vuota non scrive e lascia la giacenza', async () => {
    const db = fakeDb(seedPieno());
    await expect(
      handleRegistraPienoCampo(
        {
          auth: { uid: 'op1' },
          data: { tenantId: 'az1', lavoroId: 'lav1', prodottoId: 'gas', quantita: 10, data: '2027-01-01' },
        },
        { db, now: new Date('2026-12-30T10:00:00Z') }
      )
    ).rejects.toMatchObject({ code: 'invalid-argument', message: MESSAGGIO_DATA_PIENO });
    expect([...db.docs.keys()].some((p) => p.includes('/movimentiMagazzino/'))).toBe(false);
    expect(db.docs.get('tenants/az1/prodotti/gas').giacenza).toBe(800);
  });

  it('utente di un altra azienda resta permission-denied', async () => {
    const db = fakeDb(seedPieno());
    db.docs.set('users/op1', { tenantId: 'altra', ruoli: ['operaio'], stato: 'attivo' });
    await expect(
      handleRegistraPienoCampo(
        { auth: { uid: 'op1' }, data: { tenantId: 'az1', lavoroId: 'lav1', prodottoId: 'gas', quantita: 10, data: '2026-07-18' } },
        { db }
      )
    ).rejects.toMatchObject({ code: 'permission-denied' });
    expect(db.docs.get('tenants/az1/prodotti/gas').giacenza).toBe(800);
  });
});

describe('allineamento testo notifiche WhatsApp', () => {
  it('le due copie chiedono il telefono nella sezione Account', () => {
    const clientSrc = readFileSync(join(root, 'core/services/notification-policy.js'), 'utf8');
    const fnSrc = readFileSync(join(root, 'functions/lib/notification-policy.js'), 'utf8');
    expect(clientSrc).toContain('Per attivare WhatsApp inserisci un telefono valido nella sezione Account.');
    expect(fnSrc).toContain('Per attivare WhatsApp inserisci un telefono valido nella sezione Account.');
    expect(fnSrc).not.toContain('nel box Account');
  });

  it('WhatsApp senza telefono valido resta errore; numero valido o WhatsApp spento passano', () => {
    const base = { pushWindowStart: '05:00', pushWindowEnd: '21:00', confermaTimeoutHours: 6 };
    [validateClient, validateFunctions].forEach((validate) => {
      const ko = validate({ ...base, whatsappEnabled: true, telefono: '' });
      expect(ko.ok).toBe(false);
      expect(ko.error).toBe('Per attivare WhatsApp inserisci un telefono valido nella sezione Account.');
      expect(validate({ ...base, whatsappEnabled: true, telefono: '3331234567' }).ok).toBe(true);
      expect(validate({ ...base, whatsappEnabled: false, telefono: '' }).ok).toBe(true);
    });
  });
});

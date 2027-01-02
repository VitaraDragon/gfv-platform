/**
 * Audit F-01 — limiti giornalieri e di lunghezza sulle chiamate a pagamento di Tony.
 * Casi quotidiani: titolare e operaio, anche di sabato o domenica.
 *
 * @vitest-environment jsdom
 */
import { createRequire } from 'module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Tony from '../core/services/tony-service.js';
import { parseTonySseStream } from '../core/services/tony-sse-parse.js';
import { mapRecorderErrorToSpeechError } from '../core/js/tony/voice-recorder-stt.js';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

const limiti = require('../functions/tony-limiti-uso.js');
const { handleTonyExtractDocument } = require('../functions/tony-extract-document.js');
const { handleTonyTranscribeAudio } = require('../functions/tony-transcribe-audio.js');

const MSG_DOMANDE = 'Per oggi Tony ha raggiunto il numero massimo di richieste. Riprova domani.';
const MSG_DOCUMENTI = 'Per oggi Tony ha raggiunto il numero massimo di documenti da leggere. Riprova domani.';
const MSG_VOCALI = 'Per oggi Tony ha raggiunto il numero massimo di note vocali. Riprova domani.';
const MSG_LETTURE = 'Per oggi Tony ha raggiunto il numero massimo di letture a voce. Riprova domani.';

const MIN_JPEG_B64 =
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDAREAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGf/AP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEABj8Cf//Z';

const FATTURA_XML = `<?xml version="1.0"?>
<FatturaElettronica>
  <FatturaElettronicaHeader>
    <CedentePrestatore>
      <DatiAnagrafici>
        <Anagrafica><Denominazione>Agri Forniture Srl</Denominazione></Anagrafica>
        <IdFiscaleIVA><IdPaese>IT</IdPaese><IdCodice>01234567890</IdCodice></IdFiscaleIVA>
      </DatiAnagrafici>
    </CedentePrestatore>
  </FatturaElettronicaHeader>
  <FatturaElettronicaBody>
    <DatiGenerali>
      <DatiGeneraliDocumento>
        <TipoDocumento>TD01</TipoDocumento>
        <Numero>88</Numero>
        <Data>2026-12-20</Data>
      </DatiGeneraliDocumento>
    </DatiGenerali>
    <DatiBeniServizi>
      <DettaglioLinee>
        <Descrizione>Concime NPK 12-12-17</Descrizione>
        <Quantita>10.00</Quantita>
        <UnitaMisura>kg</UnitaMisura>
        <PrezzoUnitario>2.50</PrezzoUnitario>
      </DettaglioLinee>
    </DatiBeniServizi>
  </FatturaElettronicaBody>
</FatturaElettronica>`;

function makeDb(opts = {}) {
  const store = new Map();
  const users = opts.users || {};
  const tenants = opts.tenants || {};
  const config = opts.config;
  const failTx = !!opts.failTx;
  const db = {
    collection(c1) {
      return {
        doc(id1) {
          return {
            async get() {
              if (c1 === 'users') {
                const data = users[id1];
                return { exists: data != null, data: () => data };
              }
              if (c1 === 'tenants') {
                const data = tenants[id1];
                return { exists: data != null, data: () => data };
              }
              if (c1 === 'config') {
                if (id1 === 'tonyLimiti' && config) return { exists: true, data: () => config };
                return { exists: false, data: () => ({}) };
              }
              const data = store.get(`${c1}/${id1}`);
              return { exists: !!data, data: () => data };
            },
            collection(c2) {
              return {
                doc(id2) {
                  const p = `${c1}/${id1}/${c2}/${id2}`;
                  return {
                    __path: p,
                    async get() {
                      const data = store.get(p);
                      return { exists: !!data, data: () => data };
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
    async runTransaction(fn) {
      if (failTx) throw new Error('firestore unavailable');
      const tx = {
        async get(ref) {
          const data = store.get(ref.__path);
          return { exists: !!data, data: () => data };
        },
        set(ref, data, setOpts) {
          const prev = (setOpts && setOpts.merge && store.get(ref.__path)) || {};
          store.set(ref.__path, Object.assign({}, prev, data));
        },
      };
      return fn(tx);
    },
  };
  return { db, store };
}

const managerUser = {
  tenantMemberships: {
    az1: { ruoli: ['manager'], stato: 'attivo', tenantIdPredefinito: true },
  },
};

function loadTonyFormatCallableError() {
  const src = read('core/js/tony/main.js');
  const start = src.indexOf('function tonyFormatCallableError(err)');
  const end = src.indexOf('function onError(err)');
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return new Function(src.slice(start, end) + '\nreturn tonyFormatCallableError;')();
}

describe('F-01 — modulo limiti: giornata normale sotto tetto', () => {
  it('sabato: titolare e operaio restano sotto il limite domande', async () => {
    const { db } = makeDb();
    const sabato = new Date('2027-01-02T09:00:00+01:00');
    for (let i = 0; i < 80; i++) {
      const r = await limiti.consumeTonyLimiteUso(db, {
        tenantId: 'podere_faenza_prova_RoHyDyRW',
        uid: 'titolare-1',
        kind: 'domande',
        now: sabato,
      });
      expect(r.allowed).toBe(true);
    }
    for (let i = 0; i < 40; i++) {
      const r = await limiti.consumeTonyLimiteUso(db, {
        tenantId: 'podere_faenza_prova_RoHyDyRW',
        uid: 'operaio-1',
        kind: 'domande',
        now: sabato,
      });
      expect(r.allowed).toBe(true);
    }
  });

  it('domenica: documenti bolla/fattura e note vocali normali restano sotto tetto', async () => {
    const { db } = makeDb();
    const domenica = new Date('2027-01-03T11:00:00+01:00');
    for (let i = 0; i < 6; i++) {
      const d = await limiti.consumeTonyLimiteUso(db, {
        tenantId: 'az1',
        uid: 'titolare-1',
        kind: 'documenti',
        now: domenica,
      });
      expect(d.allowed).toBe(true);
    }
    for (let i = 0; i < 12; i++) {
      const t = await limiti.consumeTonyLimiteUso(db, {
        tenantId: 'az1',
        uid: 'operaio-1',
        kind: 'trascrizioni',
        now: domenica,
      });
      expect(t.allowed).toBe(true);
      const v = await limiti.consumeTonyLimiteUso(db, {
        tenantId: 'az1',
        uid: 'operaio-1',
        kind: 'voce',
        now: domenica,
      });
      expect(v.allowed).toBe(true);
    }
  });
});

describe('F-01 — modulo limiti: superamento, giorno dopo, config', () => {
  it('superato il limite domande, rifiuta con il messaggio agricolo', async () => {
    const { db } = makeDb({ config: { domandeAzienda: 3, domandeUtente: 3 } });
    limiti.resetTonyLimitiCache();
    const now = new Date('2027-01-02T10:00:00+01:00');
    for (let i = 0; i < 3; i++) {
      const ok = await limiti.consumeTonyLimiteUso(db, {
        tenantId: 'az1',
        uid: 'u1',
        kind: 'domande',
        now,
      });
      expect(ok.allowed).toBe(true);
    }
    const denied = await limiti.consumeTonyLimiteUso(db, {
      tenantId: 'az1',
      uid: 'u1',
      kind: 'domande',
      now,
    });
    expect(denied.allowed).toBe(false);
    expect(limiti.messaggioLimiteTony('domande')).toBe(MSG_DOMANDE);
  });

  it('il giorno dopo (Europe/Rome) il limite riparte', async () => {
    const { db } = makeDb({ config: { domandeAzienda: 1, domandeUtente: 1 } });
    limiti.resetTonyLimitiCache();
    const sera = new Date('2027-01-02T22:30:00+01:00');
    expect((await limiti.consumeTonyLimiteUso(db, { tenantId: 'az1', uid: 'u1', kind: 'domande', now: sera })).allowed).toBe(true);
    expect((await limiti.consumeTonyLimiteUso(db, { tenantId: 'az1', uid: 'u1', kind: 'domande', now: sera })).allowed).toBe(false);
    const dopoMezzanotte = new Date('2027-01-02T23:30:00Z');
    const next = await limiti.consumeTonyLimiteUso(db, {
      tenantId: 'az1',
      uid: 'u1',
      kind: 'domande',
      now: dopoMezzanotte,
    });
    expect(next.allowed).toBe(true);
    expect(next.dayKey).toBe('2027-01-03');
  });

  it('valore cambiato nella configurazione viene rispettato', async () => {
    const { db } = makeDb({ config: { documentiAzienda: 2, documentiUtente: 2 } });
    limiti.resetTonyLimitiCache();
    const now = new Date('2027-01-04T08:00:00+01:00');
    expect((await limiti.consumeTonyLimiteUso(db, { tenantId: 'az1', uid: 'u1', kind: 'documenti', now })).allowed).toBe(true);
    expect((await limiti.consumeTonyLimiteUso(db, { tenantId: 'az1', uid: 'u1', kind: 'documenti', now })).allowed).toBe(true);
    expect((await limiti.consumeTonyLimiteUso(db, { tenantId: 'az1', uid: 'u1', kind: 'documenti', now })).allowed).toBe(false);
  });

  it('se il contatore non riesce a leggere o scrivere, lascia passare', async () => {
    const { db } = makeDb({ failTx: true });
    const r = await limiti.consumeTonyLimiteUso(db, {
      tenantId: 'az1',
      uid: 'u1',
      kind: 'domande',
      now: new Date('2027-01-02T10:00:00+01:00'),
    });
    expect(r.allowed).toBe(true);
    expect(r.failOpen).toBe(true);
  });

  it('chiave giorno Europe/Rome, sabato e domenica come gli altri giorni', () => {
    expect(limiti.tonyLimitiDayKey(new Date('2027-01-02T10:00:00+01:00'))).toBe('2027-01-02');
    expect(limiti.tonyLimitiDayKey(new Date('2027-01-02T23:30:00Z'))).toBe('2027-01-03');
  });
});

describe('F-01 — lunghezze e history', () => {
  it('domanda dettata lunga passa; oltre il tetto messaggio semplice', () => {
    const dettata = 'Ho fatto la potatura nel Sangiovese dalle sette a mezzogiorno, poi sono andato al magazzino a prendere il concime e vorrei segnare anche le ore del pomeriggio sul vigneto di sotto, circa tre ore di legatura.';
    expect(() => limiti.assertTonyMessageLength(dettata)).not.toThrow();
    const troppo = 'a'.repeat(limiti.TONY_LIMITI_DEFAULT.messageMaxChars + 1);
    expect(() => limiti.assertTonyMessageLength(troppo)).toThrow(/troppo lunga/i);
  });

  it('history lunga viene tagliata alle ultime battute senza toccare una conversazione normale', () => {
    const normale = [];
    for (let i = 0; i < 8; i++) {
      normale.push({ role: i % 2 === 0 ? 'user' : 'model', parts: [{ text: 'battuta ' + i }] });
    }
    expect(limiti.sliceTonyHistory(normale)).toEqual(normale);

    const lunga = [];
    for (let i = 0; i < 20; i++) {
      lunga.push({ role: i % 2 === 0 ? 'user' : 'model', parts: [{ text: 'turno ' + i + ' ' + 'x'.repeat(50) }] });
    }
    const sliced = limiti.sliceTonyHistory(lunga);
    expect(sliced).toHaveLength(limiti.TONY_LIMITI_DEFAULT.historyMaxTurns);
    expect(sliced[0].parts[0].text).toMatch(/^turno 12 /);
    expect(sliced[sliced.length - 1].parts[0].text).toMatch(/^turno 19 /);
  });

  it('lettura vocale lunga quanto una risposta piena di Tony passa', () => {
    const rispostaLunga = 'Riepilogo lavori. '.repeat(400);
    expect(rispostaLunga.length).toBeGreaterThan(4000);
    expect(() => limiti.assertTonyTtsTextLength(rispostaLunga)).not.toThrow();
    expect(() => limiti.assertTonyTtsTextLength('a'.repeat(limiti.TONY_LIMITI_DEFAULT.ttsMaxChars + 1))).toThrow(/troppo lungo/i);
  });
});

describe('F-01 — cinque funzioni a pagamento', () => {
  const origKey = process.env.GEMINI_API_KEY;
  const origFetch = global.fetch;

  beforeEach(() => {
    limiti.resetTonyLimitiCache();
    process.env.GEMINI_API_KEY = 'test-key';
  });
  afterEach(() => {
    global.fetch = origFetch;
    if (origKey == null) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = origKey;
  });

  it('tonyAsk e tonyAskStream: consume domande solo prima di Gemini, stessa pipeline', () => {
    const indexSrc = read('functions/index.js');
    const streamSrc = read('functions/tony-ask-stream.js');
    const askFn = indexSrc.slice(
      indexSrc.indexOf('async function handleTonyAskRequest'),
      indexSrc.indexOf('exports.tonyAsk')
    );
    expect(askFn).toMatch(/assertTonyMessageLength/);
    expect(askFn).toMatch(/sliceTonyHistory/);
    const consumeAt = askFn.indexOf('enforceTonyLimiteOrThrow');
    const geminiAt = askFn.indexOf('tonyPerf.usedGemini = true');
    expect(consumeAt).toBeGreaterThan(-1);
    expect(geminiAt).toBeGreaterThan(consumeAt);
    expect(askFn.slice(consumeAt, consumeAt + 220)).toMatch(/domande/);
    const lastQuick = askFn.lastIndexOf('finishTonyAskEarly', consumeAt);
    expect(lastQuick).toBeGreaterThan(-1);
    expect(lastQuick).toBeLessThan(consumeAt);
    expect(indexSrc).toMatch(/exports\.tonyAsk[\s\S]*handleTonyAskRequest/);
    expect(streamSrc).toMatch(/handleTonyAskRequest/);
    expect(streamSrc).toMatch(/readJsonBody/);
    expect(streamSrc).toMatch(/MAX_BYTE|streamMaxBytes|maxBytes/);
  });

  it('risposta rapida meteo Guida non è sul percorso di consume', () => {
    const indexSrc = read('functions/index.js');
    const askFn = indexSrc.slice(
      indexSrc.indexOf('async function handleTonyAskRequest'),
      indexSrc.indexOf('exports.tonyAsk')
    );
    const meteoEarly = askFn.indexOf('TONY_GUIDA_METEO_REPLY');
    const consumeAt = askFn.indexOf('enforceTonyLimiteOrThrow');
    expect(meteoEarly).toBeGreaterThan(-1);
    expect(consumeAt).toBeGreaterThan(meteoEarly);
  });

  it('tonyExtractDocument: bolla oltre limite → messaggio documenti; XML fattura non consuma', async () => {
    const { db, store } = makeDb({
      users: { u1: managerUser },
      tenants: { az1: { plan: 'base', modules: ['magazzino'] } },
      config: { documentiAzienda: 1, documentiUtente: 1 },
    });
    global.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"tipoDocumento":"bolla","righe":[{"descrizione":"Gasolio","quantita":100}]}' }] } }],
      }),
      text: async () => '{"tipoDocumento":"bolla","righe":[{"descrizione":"Gasolio"}]}',
    }));

    const xml = await handleTonyExtractDocument(db, {
      auth: { uid: 'u1' },
      data: {
        tenantId: 'az1',
        pages: [{ mimeType: 'application/xml', data: Buffer.from(FATTURA_XML, 'utf8').toString('base64') }],
      },
    });
    expect(xml.fonteEstrazione).toBe('fatturapa');
    expect([...store.keys()].some((k) => k.includes('tonyLimitiUso'))).toBe(false);

    await handleTonyExtractDocument(db, {
      auth: { uid: 'u1' },
      data: {
        tenantId: 'az1',
        pages: [{ mimeType: 'image/jpeg', data: MIN_JPEG_B64 }],
      },
    });
    await expect(
      handleTonyExtractDocument(db, {
        auth: { uid: 'u1' },
        data: {
          tenantId: 'az1',
          pages: [{ mimeType: 'image/jpeg', data: MIN_JPEG_B64 }],
        },
      })
    ).rejects.toMatchObject({ code: 'resource-exhausted', message: MSG_DOCUMENTI });
  });

  it('tonyTranscribeAudio: nota vocale normale passa; oltre limite messaggio vocali', async () => {
    const { db } = makeDb({
      config: { trascrizioniAzienda: 1, trascrizioniUtente: 1 },
    });
    const deps = {
      resolveTenantId: vi.fn(async () => 'az1'),
      resolvePlan: vi.fn(async () => 'base'),
    };
    global.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"hasSpeech":true,"transcript":"Ho fatto otto ore di potatura"}' }] } }],
      }),
    }));
    const req = {
      auth: { uid: 'operaio-1' },
      data: { audio: { mimeType: 'audio/mp4', data: 'QUJD', durationMs: 4000 } },
    };
    const first = await handleTonyTranscribeAudio(db, req, deps);
    expect(first.transcript).toMatch(/potatura/);
    await expect(handleTonyTranscribeAudio(db, req, deps)).rejects.toMatchObject({
      code: 'resource-exhausted',
      message: MSG_VOCALI,
    });
  });

  it('getTonyAudio: lunghezza e limite giornaliero collegati', () => {
    const indexSrc = read('functions/index.js');
    const audioFn = indexSrc.slice(indexSrc.indexOf('exports.getTonyAudio'), indexSrc.indexOf('exports.getPreventivoPubblico'));
    expect(audioFn).toMatch(/assertTonyTtsTextLength/);
    expect(audioFn).toMatch(/enforceTonyLimiteOrThrow/);
    expect(audioFn).toMatch(/voce/);
    expect(limiti.messaggioLimiteTony('voce')).toBe(MSG_LETTURE);
    expect(limiti.messaggioLimiteTony('documenti')).toBe(MSG_DOCUMENTI);
    expect(limiti.messaggioLimiteTony('trascrizioni')).toBe(MSG_VOCALI);
  });
});

describe('F-01 — app: messaggio limite e niente secondo tentativo', () => {
  it('tonyFormatCallableError mostra il messaggio del limite così com’è', () => {
    const format = loadTonyFormatCallableError();
    expect(format({ code: 'functions/resource-exhausted', message: MSG_DOMANDE })).toBe(MSG_DOMANDE);
    expect(format({ code: 'resource-exhausted', message: MSG_DOCUMENTI })).toBe(MSG_DOCUMENTI);
    expect(format({ code: 'resource-exhausted', message: 'Servizio AI al momento sovraccarico' })).toMatch(/sovraccarico/i);
  });

  it('evento errore stream porta il codice e non richiama tonyAsk', async () => {
    const raw = `event: error\ndata: ${JSON.stringify({ code: 'resource-exhausted', message: MSG_DOMANDE })}\n\n`;
    let caught = null;
    try {
      parseTonySseStream(raw);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeTruthy();
    expect(caught.message).toBe(MSG_DOMANDE);
    expect(String(caught.code || '')).toMatch(/resource-exhausted/);

    const original = {
      _ready: Tony._ready,
      _useCallable: Tony._useCallable,
      _tonyAskCallable: Tony._tonyAskCallable,
      _tonyAskStreamUrl: Tony._tonyAskStreamUrl,
      ask: Tony.ask,
      _askStreamViaCallable: Tony._askStreamViaCallable,
      _preferCallableOverStream: Tony._preferCallableOverStream,
    };
    Tony._ready = true;
    Tony._useCallable = true;
    Tony._tonyAskCallable = function () {};
    Tony._tonyAskStreamUrl = 'https://example.test/tonyAskStream';
    Tony._preferCallableOverStream = () => false;
    const askSpy = vi.fn(async () => ({ text: 'fallback' }));
    Tony.ask = askSpy;
    const streamErr = new Error(MSG_DOMANDE);
    streamErr.code = 'resource-exhausted';
    Tony._askStreamViaCallable = vi.fn(async () => { throw streamErr; });
    try {
      await expect(Tony.askStream('Quanti terreni ho?')).rejects.toBe(streamErr);
      expect(askSpy).not.toHaveBeenCalled();
    } finally {
      Object.assign(Tony, original);
    }
  });

  it('documenti e note vocali mostrano il messaggio del limite', () => {
    const capture = read('core/js/tony/document-capture.js');
    expect(capture).toMatch(/Per oggi Tony ha raggiunto/);
    const mapped = mapRecorderErrorToSpeechError({
      code: 'resource-exhausted',
      message: MSG_VOCALI,
    });
    expect(mapped.message).toBe(MSG_VOCALI);
    const mainSrc = read('core/js/tony/main.js');
    expect(mainSrc).toMatch(/Per oggi Tony ha raggiunto/);
  });
});

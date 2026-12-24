/**
 * @vitest-environment jsdom
 * Stream 4xx: niente secondo richiamo a tonyAsk; rete/timeout/5xx restano in ripiego.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Tony from '../core/services/tony-service.js';

const svcSrc = readFileSync(join(process.cwd(), 'core/services/tony-service.js'), 'utf8');
const mainSrc = readFileSync(join(process.cwd(), 'core/js/tony/main.js'), 'utf8');

function makeErr(message, extra = {}) {
  const err = new Error(message);
  Object.assign(err, extra);
  return err;
}

describe('Tony askStream — niente tonyAsk dopo errore 4xx', () => {
  let askSpy;
  let streamSpy;
  const original = {};

  beforeEach(() => {
    original._ready = Tony._ready;
    original._useCallable = Tony._useCallable;
    original._tonyAskCallable = Tony._tonyAskCallable;
    original._tonyAskStreamUrl = Tony._tonyAskStreamUrl;
    original.ask = Tony.ask;
    original._askStreamViaCallable = Tony._askStreamViaCallable;
    original._preferCallableOverStream = Tony._preferCallableOverStream;

    Tony._ready = true;
    Tony._useCallable = true;
    Tony._tonyAskCallable = function () {};
    Tony._tonyAskStreamUrl = 'https://example.test/tonyAskStream';
    Tony._preferCallableOverStream = () => false;
    try { sessionStorage.removeItem('tony_stream_disabled'); } catch (_) { /* ignore */ }

    askSpy = vi.fn(async () => ({ text: 'fallback' }));
    Tony.ask = askSpy;
  });

  afterEach(() => {
    Tony._ready = original._ready;
    Tony._useCallable = original._useCallable;
    Tony._tonyAskCallable = original._tonyAskCallable;
    Tony._tonyAskStreamUrl = original._tonyAskStreamUrl;
    Tony.ask = original.ask;
    Tony._askStreamViaCallable = original._askStreamViaCallable;
    Tony._preferCallableOverStream = original._preferCallableOverStream;
    try { sessionStorage.removeItem('tony_stream_disabled'); } catch (_) { /* ignore */ }
  });

  async function expectNoFallback(streamErr) {
    streamSpy = vi.fn(async () => { throw streamErr; });
    Tony._askStreamViaCallable = streamSpy;
    await expect(Tony.askStream('ciao')).rejects.toBe(streamErr);
    expect(askSpy).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('tony_stream_disabled')).not.toBe('1');
  }

  async function expectFallback(streamErr) {
    streamSpy = vi.fn(async () => { throw streamErr; });
    Tony._askStreamViaCallable = streamSpy;
    const result = await Tony.askStream('ciao');
    expect(askSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ text: 'fallback' });
    expect(sessionStorage.getItem('tony_stream_disabled')).toBe('1');
  }

  it.each([400, 402, 403])('Errore chiamata Gemini: %s rilancia senza ask()', async (status) => {
    await expectNoFallback(makeErr('Errore chiamata Gemini: ' + status));
  });

  it.each([400, 401, 403, 404, 429])('HTTP %s dello stream rilancia senza ask()', async (status) => {
    await expectNoFallback(makeErr('permesso negato', { httpStatus: status }));
  });

  it('tonyAskStream HTTP 4xx nel messaggio rilancia senza ask()', async () => {
    await expectNoFallback(makeErr('tonyAskStream HTTP 401'));
  });

  it('errore di rete resta in ripiego su ask()', async () => {
    await expectFallback(makeErr('Failed to fetch'));
  });

  it('timeout resta in ripiego su ask()', async () => {
    const err = makeErr('Tony: timeout connessione stream (20 s).');
    err.code = 'deadline-exceeded';
    await expectFallback(err);
  });

  it('HTTP 5xx resta in ripiego su ask()', async () => {
    await expectFallback(makeErr('tonyAskStream HTTP 503', { httpStatus: 503 }));
  });

  it('stream senza evento done resta in ripiego su ask()', async () => {
    await expectFallback(makeErr('Stream Tony terminato senza evento done'));
  });

  it('_callTonyAskStream attacca httpStatus senza cambiare il testo', () => {
    expect(svcSrc).toMatch(/httpErr\.httpStatus\s*=\s*res\.status/);
    expect(svcSrc).toMatch(/tonyAskStream HTTP \$\{res\.status\}/);
  });

  it('main.js mostra l\'errore una volta, senza nuovo tentativo automatico', () => {
    expect(mainSrc).toMatch(/window\.Tony\.askStream\([\s\S]*?\)\.then\(onComplete\)\.catch\(onError\)\.finally\(onFinally\)/);
    expect(mainSrc).toMatch(/appendMessage\('Errore: ' \+ tonyFormatCallableError\(err\), 'error'\)/);
    const onErrorBlock = mainSrc.slice(mainSrc.indexOf('function onError(err)'), mainSrc.indexOf('function onFinally()'));
    expect(onErrorBlock).not.toMatch(/askStream\(/);
    expect(onErrorBlock).not.toMatch(/Tony\.ask\(/);
  });
});

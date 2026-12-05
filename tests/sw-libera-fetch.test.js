/**
 * service-worker.js: GFV_LIBERA_FETCH non annulla navigazioni, script/moduli né stili;
 * le altre fetch solo se aperte da più di 3 s.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

const ROOT = resolve(__dirname, '..');
const ORIGINE = 'https://vitaradragon.github.io';
const BASE = ORIGINE + '/gfv-platform';

afterEach(() => {
    vi.useRealTimers();
});

/** Carica service-worker.js in una sandbox con cache vuote e fetch lento. */
function caricaWorker(rispostaDopoMs) {
    const handlers = {};
    const chiamate = [];
    const cacheVuota = { match: async () => undefined, put: async () => {} };
    const sandbox = {
        console: { log() {}, warn() {}, error() {} },
        setTimeout, clearTimeout, URL, AbortController, Promise, Date,
        caches: { keys: async () => [], open: async () => cacheVuota, delete: async () => true },
        fetch: (request, opzioni = {}) => {
            const voce = { url: request.url, opzioni, annullata: false, destination: request.destination || '' };
            chiamate.push(voce);
            return new Promise((ok, ko) => {
                const t = setTimeout(() => ok({
                    status: 200,
                    type: 'basic',
                    clone() { return this; },
                    body: null,
                    url: request.url
                }), rispostaDopoMs);
                if (opzioni.signal) {
                    opzioni.signal.addEventListener('abort', () => {
                        voce.annullata = true;
                        clearTimeout(t);
                        const e = new Error('signal is aborted without reason');
                        e.name = 'AbortError';
                        ko(e);
                    });
                }
            });
        },
    };
    Object.assign(sandbox, {
        location: { href: BASE + '/service-worker.js', origin: ORIGINE },
        addEventListener: (tipo, fn) => { handlers[tipo] = fn; },
        registration: {},
        clients: { claim: async () => {} },
        skipWaiting: async () => {},
    });
    sandbox.self = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.importScripts = () => {
        vm.runInContext(readFileSync(resolve(ROOT, 'sw-strategy.js'), 'utf8'), ctx);
    };
    const ctx = vm.createContext(sandbox);
    vm.runInContext(readFileSync(resolve(ROOT, 'service-worker.js'), 'utf8'), ctx);
    return { handlers, chiamate, sandbox };
}

function eventoFetch(url, { mode = 'cors', accept = '*/*', destination = '' } = {}) {
    let promessa = null;
    return {
        evento: {
            request: {
                method: 'GET',
                url,
                mode,
                destination,
                headers: { get: (h) => (h === 'accept' ? accept : null) }
            },
            respondWith: (p) => { promessa = Promise.resolve(p); },
        },
        risposta: () => promessa,
    };
}

function mandaLiberaFetch(handlers) {
    let ack = null;
    const fonte = { postMessage: (msg) => { ack = msg; } };
    handlers.message({ data: { type: 'GFV_LIBERA_FETCH' }, source: fonte });
    return () => ack;
}

describe('service-worker.js: GFV_LIBERA_FETCH selettivo', () => {
    it('navigazione, modulo e stile restano aperti dopo GFV_LIBERA_FETCH', async () => {
        vi.useFakeTimers();
        const w = caricaWorker(20000);
        const nav = eventoFetch(BASE + '/core/auth/login-standalone.html', {
            mode: 'navigate',
            accept: 'text/html',
            destination: 'document'
        });
        const modulo = eventoFetch(BASE + '/core/js/tony/main.js', {
            mode: 'cors',
            destination: 'script'
        });
        const stile = eventoFetch(BASE + '/core/css/app.css', {
            mode: 'cors',
            destination: 'style'
        });
        w.handlers.fetch(nav.evento);
        w.handlers.fetch(modulo.evento);
        w.handlers.fetch(stile.evento);
        nav.risposta().catch(() => {});
        modulo.risposta().catch(() => {});
        stile.risposta().catch(() => {});
        // reteConTimeout avvia fetch in microtask
        await vi.advanceTimersByTimeAsync(0);
        expect(w.chiamate).toHaveLength(3);

        await vi.advanceTimersByTimeAsync(4000);
        mandaLiberaFetch(w.handlers);
        await vi.advanceTimersByTimeAsync(0);

        expect(w.chiamate.every((c) => c.annullata === false)).toBe(true);
    });

    it('una fetch JSON aperta da più di 3 s viene annullata; una appena aperta no', async () => {
        vi.useFakeTimers();
        const w = caricaWorker(20000);
        const vecchia = eventoFetch(BASE + '/core/config/tony-routes.json', { mode: 'cors', destination: '' });
        w.handlers.fetch(vecchia.evento);
        let esitoVecchia = null;
        vecchia.risposta().then((r) => { esitoVecchia = { ok: r }; }, (e) => { esitoVecchia = { errore: e }; });
        await vi.advanceTimersByTimeAsync(0);
        expect(w.chiamate).toHaveLength(1);

        await vi.advanceTimersByTimeAsync(3100);

        const fresca = eventoFetch(BASE + '/core/config/tony-module-gate.js', { mode: 'cors', destination: '' });
        w.handlers.fetch(fresca.evento);
        fresca.risposta().catch(() => {});
        await vi.advanceTimersByTimeAsync(0);
        expect(w.chiamate).toHaveLength(2);

        mandaLiberaFetch(w.handlers);
        await vi.advanceTimersByTimeAsync(0);

        expect(w.chiamate[0].annullata).toBe(true);
        expect(w.chiamate[1].annullata).toBe(false);
        expect(esitoVecchia && esitoVecchia.errore && esitoVecchia.errore.name).toBe('AbortError');
    });
});

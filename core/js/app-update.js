/**
 * Barra «C'è una nuova versione».
 * Il service worker resta in attesa finché l'utente preme Aggiorna, oppure finché ricarica
 * la pagina senza dati non salvati: in entrambi i casi si manda GFV_SKIP_WAITING e si
 * ricarica una volta, su controllerchange, quando il worker nuovo ha preso il controllo.
 * Non si ricarica prima: un reload servito dal worker vecchio riapriva il banner in loop.
 * Un aggiornamento trovato a pagina già aperta non ricarica da solo se l'utente sta compilando.
 * @module core/js/app-update
 */

import { t, leggiLinguaCampo } from '../services/field-ui-i18n.js';

export const INTERVALLO_AGGIORNAMENTO_MS = 15 * 60 * 1000;
export const VERSIONE_MODULO = '2026-10-21a';
export const EVENTO_FORM_SALVATO = 'gfv:form-salvato';
export const ATTRIBUTO_SENZA_AVVISO = 'data-gfv-senza-avviso';
/** Attesa massima di controllerchange dopo Aggiorna, poi si ricarica a mano. */
export const ATTESA_ATTIVAZIONE_MS = 10 * 1000;
/** Su controllerchange, attesa massima se c'è un salvataggio/login in corso. */
export const MAX_RINVIO_RELOAD_SALVATAGGIO_MS = 10 * 1000;
/** Dopo i primi 10 s senza controllerchange, ripete skipWaiting ogni N ms. */
export const INTERVALLO_RIPROVA_SKIP_MS = 5 * 1000;
/** Quanto a lungo si resta su «Aggiornamento in corso…» riprovando skipWaiting. */
export const MAX_PROLUNGAMENTO_ATTESA_MS = 60 * 1000;

/**
 * In produzione resta ATTESA_ATTIVAZIONE_MS.
 * Su localhost i test possono accorciarla con ?swTestAttesaMs= (tra 400 ms e il valore di produzione).
 * @param {{ hostname?: string, search?: string }|null} [locationLike]
 * @returns {number}
 */
export function attesaAttivazioneMs(locationLike) {
    const loc = locationLike || (typeof location !== 'undefined' ? location : null);
    if (!loc || !hostLocale(loc.hostname)) return ATTESA_ATTIVAZIONE_MS;
    const raw = new URLSearchParams(loc.search || '').get('swTestAttesaMs');
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 400 || n > ATTESA_ATTIVAZIONE_MS) return ATTESA_ATTIVAZIONE_MS;
    return Math.round(n);
}
const INTERVALLO_SKIP_MS = 400;
const RIPROVA_NAVIGAZIONE_MS = 1500;

const formSporchi = new Set();

const TESTO = {
    disponibile: 'update.available',
    azione: 'update.action',
    nonSalvati: 'update.unsaved',
    annulla: 'update.cancel',
    inCorso: 'update.inProgress'
};

/** Se il catalogo in cache è di una build vecchia e non ha ancora la chiave. */
const TESTO_RISERVA = {
    'update.inProgress': 'Aggiornamento in corso…'
};

const controllerAlCaricamentoPagina = (() => {
    try {
        return typeof navigator !== 'undefined' && navigator.serviceWorker
            ? Boolean(navigator.serviceWorker.controller)
            : false;
    } catch (error) {
        return false;
    }
})();

let avvio = null;
/** update() partito mentre questa pagina è già aperta: non è il worker del carico. */
let aggiornamentoTrovatoInPagina = false;
const registrazioniAscoltate = new WeakSet();
let ascoltoPronto = false;
let controllerChangePronto = false;
let aggiornaRichiesto = false;
let ricaricando = false;
let buildInAttesa = '';
let ignoraAttesaCorrente = false;
let workerMostrato = null;
let timerSkip = 0;
/** 'disponibile': messaggio e pulsante Aggiorna. 'inCorso': solo «Aggiornamento in corso…». */
let statoBarra = 'disponibile';
/** Un tentativo è scaduto senza reload (dati non salvati): il prossimo Aggiorna ricarica subito. */
let tentativoScaduto = false;
/** Ultima registration nota: serve a controllerchange per togliere la barra. */
let registrationCorrente = null;

/**
 * @param {string} hostname
 * @returns {boolean}
 */
export function hostLocale(hostname) {
    const host = String(hostname || '');
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

/**
 * In produzione la registrazione resta com'è.
 * Su localhost parte solo con ?swTest=1, per i test.
 * @param {{ hostname?: string, search?: string }} locationLike
 * @returns {boolean}
 */
export function registrazioneConsentita(locationLike) {
    const loc = locationLike || {};
    if (!hostLocale(loc.hostname)) return true;
    return new URLSearchParams(loc.search || '').get('swTest') === '1';
}

/**
 * @param {string} swPath
 * @param {{ hostname?: string, search?: string }} locationLike
 * @returns {string}
 */
export function urlServiceWorker(swPath, locationLike) {
    const path = String(swPath || '');
    if (!registrazioneConsentita(locationLike) || !hostLocale((locationLike || {}).hostname)) return path;
    if (path.indexOf('swTest=') !== -1) return path;
    return path + (path.indexOf('?') === -1 ? '?' : '&') + 'swTest=1';
}

/**
 * @param {{ controllerAlCaricamento?: boolean, waiting?: unknown }} stato
 * @returns {boolean}
 */
export function deveMostrareBarra({ controllerAlCaricamento, waiting } = {}) {
    return Boolean(controllerAlCaricamento) && Boolean(waiting);
}

/**
 * La build in attesa è quella da attivare. I timestamp t… si confrontano;
 * un id diverso (prove e2e) conta come aggiornamento.
 * @param {string} inAttesa
 * @param {string} attiva
 * @returns {boolean}
 */
export function buildPiuNuova(inAttesa, attiva) {
    const nuova = String(inAttesa || '');
    const corrente = String(attiva || '');
    if (!nuova || nuova === corrente) return false;
    const tn = /^t(\d+)$/.exec(nuova);
    const tc = /^t(\d+)$/.exec(corrente);
    if (tn && tc) return Number(tn[1]) > Number(tc[1]);
    return true;
}

/**
 * Al carico della pagina, con worker già in attesa e form pulito, si attiva la build nuova.
 * Un update trovato mentre la pagina è aperta resta in attesa: si mostra la barra.
 * @param {{ waiting?: unknown, formSporco?: boolean, salvataggioInCorso?: boolean, buildPiuNuova?: boolean, giaRicaricatoPerBuild?: boolean, updateTrovatoInPagina?: boolean }} stato
 * @returns {boolean}
 */
export function devePromuovereAlCarico({
    waiting = false,
    formSporco = false,
    salvataggioInCorso = false,
    buildPiuNuova: piuNuova = false,
    giaRicaricatoPerBuild = false,
    updateTrovatoInPagina = false
} = {}) {
    if (updateTrovatoInPagina) return false;
    return Boolean(waiting) && Boolean(piuNuova) && !formSporco && !salvataggioInCorso && !giaRicaricatoPerBuild;
}

/**
 * @param {{ formSporco?: boolean, salvataggioInCorso?: boolean, confermato?: boolean, giaRicaricatoPerBuild?: boolean }} stato
 * @returns {boolean}
 */
export function puoRicaricare({
    formSporco = false,
    salvataggioInCorso = false,
    confermato = false,
    giaRicaricatoPerBuild = false
} = {}) {
    if (giaRicaricatoPerBuild) return false;
    if ((formSporco || salvataggioInCorso) && !confermato) return false;
    return true;
}

/**
 * @param {{ aggiornaRichiesto?: boolean, ricaricando?: boolean, giaRicaricatoPerBuild?: boolean }} stato
 * @returns {boolean}
 */
export function deveRicaricareSuControllerChange({
    aggiornaRichiesto: richiesto = false,
    ricaricando: inCorso = false,
    giaRicaricatoPerBuild = false
} = {}) {
    return Boolean(richiesto) && !inCorso && !giaRicaricatoPerBuild;
}

/**
 * Su controllerchange, rimandare il reload finché c'è un salvataggio/login in corso?
 * Dopo maxMs si ricarica comunque.
 * @param {{ salvataggioInCorso?: boolean, attesoMs?: number, maxMs?: number }} stato
 * @returns {boolean} true = continua ad aspettare
 */
export function deveAttendereFineSalvataggioPrimaDiReload({
    salvataggioInCorso = false,
    attesoMs = 0,
    maxMs = MAX_RINVIO_RELOAD_SALVATAGGIO_MS
} = {}) {
    return Boolean(salvataggioInCorso) && Number(attesoMs) < Number(maxMs);
}

/**
 * Scaduta l'attesa di controllerchange dopo Aggiorna: si ricarica a mano?
 * No se un reload è già partito (flag condiviso con controllerchange), se ci sono
 * dati non salvati o se un salvataggio è in corso.
 * @param {{ ricaricando?: boolean, formSporco?: boolean, salvataggioInCorso?: boolean }} stato
 * @returns {boolean}
 */
export function deveRicaricareDopoAttesa({
    ricaricando: inCorso = false,
    formSporco = false,
    salvataggioInCorso = false
} = {}) {
    return !inCorso && !formSporco && !salvataggioInCorso;
}

/**
 * Dopo i primi 10 s senza controllerchange, col form pulito si resta su
 * «Aggiornamento in corso…» e si ripete skipWaiting invece di rimettere «Aggiorna».
 * @param {{ workerAncoraInAttesa?: boolean, formSporco?: boolean, salvataggioInCorso?: boolean, ricaricando?: boolean }} stato
 * @returns {boolean}
 */
export function deveProlungareAttesaWorker({
    workerAncoraInAttesa = false,
    formSporco = false,
    salvataggioInCorso = false,
    ricaricando: inCorso = false
} = {}) {
    return Boolean(workerAncoraInAttesa) && !formSporco && !salvataggioInCorso && !inCorso;
}

/**
 * Se controllerchange (o un ritorno in foreground) non ricarica e non c'è più
 * un worker in attesa, la barra va tolta.
 * @param {{ waiting?: boolean, staRicaricando?: boolean }} stato
 * @returns {boolean}
 */
export function deveNascondereBarraDopoAttivazione({
    waiting = false,
    staRicaricando = false
} = {}) {
    return !staRicaricando && !waiting;
}

/**
 * @param {string} buildId
 * @returns {string}
 */
export function chiaveReloadBuild(buildId) {
    return 'gfv-sw-reload-' + String(buildId || '');
}

/**
 * Un form con data-gfv-senza-avviso (il login) non conta come dati non salvati.
 * @param {Element|null|undefined} form
 * @returns {boolean}
 */
export function formContaComeSporco(form) {
    if (!form || String(form.nodeName || '').toUpperCase() !== 'FORM') return false;
    if (typeof form.hasAttribute === 'function' && form.hasAttribute(ATTRIBUTO_SENZA_AVVISO)) return false;
    return true;
}

function dimenticaFormSeSegnoSpentoAMano() {
    if (typeof window === 'undefined') return;
    if (formSporchi.size > 0 && !window.__gfvFormSporco) formSporchi.clear();
}

function applicaSegnoFormSporco() {
    if (typeof window === 'undefined') return;
    const sporco = formSporchi.size > 0;
    window.__gfvFormSporco = sporco;
    try {
        if (window.parent && window.parent !== window) window.parent.__gfvFormSporco = sporco;
    } catch (error) {
        /* iframe di un'altra origine */
    }
}

/**
 * Segna un form come modificato dall'utente.
 * @param {HTMLFormElement|null|undefined} form
 */
export function segnaFormSporco(form) {
    dimenticaFormSeSegnoSpentoAMano();
    if (!formContaComeSporco(form)) return;
    formSporchi.add(form);
    applicaSegnoFormSporco();
}

/**
 * Spegne il segno di un form salvato. Senza form spegne tutti.
 * @param {HTMLFormElement|null|undefined} [form]
 */
export function segnaFormSalvato(form) {
    dimenticaFormSeSegnoSpentoAMano();
    if (form) formSporchi.delete(form);
    else formSporchi.clear();
    applicaSegnoFormSporco();
}

export function attivaAscoltoForm() {
    if (ascoltoPronto || typeof document === 'undefined') return;
    ascoltoPronto = true;
    document.addEventListener('input', (event) => {
        if (!event.isTrusted) return;
        const target = event.target;
        if (!target || typeof target.closest !== 'function') return;
        segnaFormSporco(target.closest('form'));
    }, true);
    document.addEventListener('reset', (event) => {
        const form = event.target;
        if (!form || String(form.nodeName || '').toUpperCase() !== 'FORM') return;
        segnaFormSalvato(form);
    }, true);
    document.addEventListener(EVENTO_FORM_SALVATO, (event) => {
        const detail = event && event.detail;
        segnaFormSalvato(detail && detail.form ? detail.form : null);
    });
}

if (typeof document !== 'undefined') attivaAscoltoForm();

/**
 * @param {string} swPath
 * @returns {Promise<ServiceWorkerRegistration|null>}
 */
export function registraServiceWorker(swPath) {
    if (!avvio) avvio = avvia(swPath);
    return avvio;
}

async function avvia(swPath) {
    if (typeof window === 'undefined' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
        return null;
    }
    if (!registrazioneConsentita(window.location)) return null;
    installaControllerChange();
    const path = urlServiceWorker(swPath, window.location);
    const primaOcchiata = navigator.serviceWorker.getRegistration().then((reg) => {
        notaRegistrazione(reg);
    });
    try {
        const registration = await navigator.serviceWorker.register(path);
        await primaOcchiata;
        notaRegistrazione(registration);
        await pubblicaBuildAttiva();
        await promuoviAlCarico(registration);
        registrationCorrente = registration;
        collegaBarra(registration);
        chiediAggiornamento(registration);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState !== 'visible') return;
            togliBarraSeWorkerAttivo(registration);
            chiediAggiornamento(registration);
        });
        window.setInterval(() => chiediAggiornamento(registration), INTERVALLO_AGGIORNAMENTO_MS);
        return registration;
    } catch (error) {
        console.warn('Registrazione Service Worker fallita:', error);
        return null;
    }
}

function chiediAggiornamento(registration) {
    if (!registration || typeof registration.update !== 'function') return;
    registration.update().catch(() => {});
}

async function promuoviAlCarico(registration) {
    const waiting = registration && registration.waiting;
    if (!waiting) return false;
    const build = await leggiBuild(waiting);
    const controller = navigator.serviceWorker && navigator.serviceWorker.controller;
    const attiva = await leggiBuild(controller);
    const promuovi = devePromuovereAlCarico({
        waiting: true,
        formSporco: formSporcoAdesso(),
        salvataggioInCorso: salvataggioInCorsoAdesso(),
        buildPiuNuova: buildPiuNuova(build, attiva),
        giaRicaricatoPerBuild: giaRicaricatoPerBuild(build),
        updateTrovatoInPagina: aggiornamentoTrovatoInPagina
    });
    if (!promuovi) return false;
    await preparaAggiornamento(registration);
    return true;
}

function installaControllerChange() {
    if (controllerChangePronto || !navigator.serviceWorker) return;
    controllerChangePronto = true;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        const build = buildInAttesa || '';
        const gia = giaRicaricatoPerBuild(build);
        const ricarica = deveRicaricareSuControllerChange({
            aggiornaRichiesto,
            ricaricando,
            giaRicaricatoPerBuild: gia
        });
        if (!ricarica) {
            if (aggiornaRichiesto && !ricaricando && gia) {
                console.warn('[app-update] Ricaricamento già fatto per questa versione', build);
            }
            togliBarraSeWorkerAttivo(registrationCorrente);
            return;
        }
        const avviaReload = () => {
            ricaricando = true;
            segnaRicaricato(build);
            if (timerSkip) window.clearInterval(timerSkip);
            timerSkip = 0;
            // Fuori dal turno di controllerchange: nello stesso turno il browser può ignorare il reload.
            const ricaricaPagina = () => {
                window.location.reload();
            };
            window.setTimeout(ricaricaPagina, 0);
            window.setTimeout(ricaricaPagina, 1500);
        };
        const inizioAttesa = Date.now();
        const provaReload = () => {
            const attesoMs = Date.now() - inizioAttesa;
            if (deveAttendereFineSalvataggioPrimaDiReload({
                salvataggioInCorso: salvataggioInCorsoAdesso(),
                attesoMs,
                maxMs: MAX_RINVIO_RELOAD_SALVATAGGIO_MS
            })) {
                window.setTimeout(provaReload, 200);
                return;
            }
            avviaReload();
        };
        provaReload();
    });
}

function togliBarraSeWorkerAttivo(registration) {
    const waiting = Boolean(registration && registration.waiting);
    if (!deveNascondereBarraDopoAttivazione({ waiting, staRicaricando: ricaricando })) return;
    statoBarra = 'disponibile';
    nascondiBarra();
}

function giaRicaricatoPerBuild(build) {
    try {
        return sessionStorage.getItem(chiaveReloadBuild(build)) === '1';
    } catch (error) {
        return false;
    }
}

function segnaRicaricato(build) {
    try {
        sessionStorage.setItem(chiaveReloadBuild(build), '1');
    } catch (error) {
        /* sessione non disponibile */
    }
}

function workerInAttesa(registration, candidato) {
    if (registration && registration.waiting) return registration.waiting;
    if (!candidato || !registration || !registration.active || candidato === registration.active) return null;
    return candidato.state === 'installed' ? candidato : null;
}

function notaRegistrazione(registration) {
    if (!registration || registrazioniAscoltate.has(registration)) return;
    registrazioniAscoltate.add(registration);
    registration.addEventListener('updatefound', () => {
        aggiornamentoTrovatoInPagina = true;
    });
}

function collegaBarra(registration) {
    const controllerAlCaricamento = controllerAlCaricamentoPagina;
    const valuta = (candidato) => {
        if (ignoraAttesaCorrente) return;
        const waiting = workerInAttesa(registration, candidato);
        if (deveMostrareBarra({ controllerAlCaricamento, waiting })) mostraBarra(registration, waiting);
        else nascondiBarra();
    };
    valuta(null);
    const inCorso = registration.installing;
    if (inCorso) {
        inCorso.addEventListener('statechange', () => {
            if (inCorso.state === 'installed') valuta(inCorso);
        });
    }
    registration.addEventListener('updatefound', () => {
        ignoraAttesaCorrente = false;
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
            if (worker.state === 'installed') valuta(worker);
        });
    });
}

function linguaBarra() {
    try {
        return leggiLinguaCampo(window.localStorage);
    } catch (error) {
        return 'it';
    }
}

function testo(chiave) {
    const valore = t(chiave, linguaBarra());
    if (valore === chiave && TESTO_RISERVA[chiave]) return TESTO_RISERVA[chiave];
    return valore;
}

function assicuraStile() {
    if (document.getElementById('gfv-app-update-style')) return;
    const style = document.createElement('style');
    style.id = 'gfv-app-update-style';
    style.textContent = [
        '#gfv-app-update-bar{position:fixed;left:0;right:0;bottom:0;z-index:2147483646;display:flex;align-items:center;justify-content:space-between;gap:12px;box-sizing:border-box;padding:12px 16px calc(12px + env(safe-area-inset-bottom, 0px));background:#1f2937;color:#fff;font:16px/1.4 system-ui,sans-serif}',
        '#gfv-app-update-bar p{margin:0;flex:1 1 auto}',
        '#gfv-app-update-bar button,#gfv-app-update-confirm button{min-height:48px;min-width:48px;padding:10px 16px;font:700 16px/1.2 system-ui,sans-serif;border-radius:8px;cursor:pointer}',
        '#gfv-app-update-btn,#gfv-app-update-conferma{background:#2E8B57;color:#fff;border:0}',
        '#gfv-app-update-annulla{background:#fff;color:#1f2937;border:1px solid #d1d5db}',
        '#gfv-app-update-btn:focus-visible,#gfv-app-update-conferma:focus-visible,#gfv-app-update-annulla:focus-visible{outline:3px solid #fde68a;outline-offset:2px}',
        '#gfv-app-update-confirm{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:flex-end;justify-content:center;padding:16px;background:rgba(15,23,42,.45)}',
        '#gfv-app-update-confirm [role="document"],#gfv-app-update-confirm .gfv-app-update-dialog{background:#fff;color:#1a1a1a;border-radius:12px;padding:16px;width:min(420px,100%);box-shadow:0 8px 28px rgba(0,0,0,.25)}',
        '#gfv-app-update-confirm p{margin:0 0 16px;font:16px/1.4 system-ui,sans-serif}',
        '#gfv-app-update-confirm .gfv-app-update-azioni{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}',
        'html.gfv-update-bar-visibile body{padding-bottom:var(--gfv-update-bar-altezza, 72px)}',
        'html.gfv-update-bar-visibile .field-bottom-nav{bottom:var(--gfv-update-bar-altezza, 72px)}',
        'html.gfv-update-bar-visibile .field-mobile-main{padding-bottom:calc(72px + var(--gfv-update-bar-altezza, 72px))}',
        'html.gfv-update-bar-visibile .modal-content{padding-bottom:calc(24px + var(--gfv-update-bar-altezza, 72px))}',
        'html.gfv-update-bar-visibile .tony-widget-fab{bottom:calc(24px + var(--gfv-update-bar-altezza, 72px) + var(--gfv-mobile-bottom-offset, 0px)) !important}',
        'html.gfv-update-bar-visibile .tony-widget-panel{bottom:calc(92px + var(--gfv-update-bar-altezza, 72px) + var(--tony-keyboard-inset, 0px)) !important}'
    ].join('');
    document.head.appendChild(style);
}

function aggiornaOffset() {
    const bar = document.getElementById('gfv-app-update-bar');
    const altezza = bar ? bar.offsetHeight : 0;
    document.documentElement.style.setProperty('--gfv-update-bar-altezza', altezza + 'px');
    document.documentElement.classList.toggle('gfv-update-bar-visibile', Boolean(bar));
}

function aggiornaTestiBarra() {
    const messaggio = document.getElementById('gfv-app-update-messaggio');
    const bottone = document.getElementById('gfv-app-update-btn');
    const domanda = document.getElementById('gfv-app-update-domanda');
    const annulla = document.getElementById('gfv-app-update-annulla');
    const conferma = document.getElementById('gfv-app-update-conferma');
    const bar = document.getElementById('gfv-app-update-bar');
    const inCorso = statoBarra === 'inCorso';
    const scritta = testo(inCorso ? TESTO.inCorso : TESTO.disponibile);
    if (messaggio) messaggio.textContent = scritta;
    if (bottone) {
        bottone.textContent = testo(TESTO.azione);
        bottone.hidden = inCorso;
        bottone.disabled = inCorso;
    }
    if (bar) {
        bar.setAttribute('aria-label', scritta);
        bar.setAttribute('aria-busy', inCorso ? 'true' : 'false');
    }
    if (domanda) domanda.textContent = testo(TESTO.nonSalvati);
    if (annulla) annulla.textContent = testo(TESTO.annulla);
    if (conferma) conferma.textContent = testo(TESTO.azione);
}

function mostraBarra(registration, worker) {
    workerMostrato = worker || (registration && registration.waiting) || workerMostrato;
    assicuraStile();
    let bar = document.getElementById('gfv-app-update-bar');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'gfv-app-update-bar';
        bar.setAttribute('role', 'region');
        const messaggio = document.createElement('p');
        messaggio.id = 'gfv-app-update-messaggio';
        messaggio.setAttribute('aria-live', 'polite');
        const bottone = document.createElement('button');
        bottone.id = 'gfv-app-update-btn';
        bottone.type = 'button';
        bottone.addEventListener('click', () => {
            preparaAggiornamento(registration).catch(() => {});
        });
        bar.appendChild(messaggio);
        bar.appendChild(bottone);
        document.body.appendChild(bar);
        if (typeof MutationObserver !== 'undefined') {
            const osserva = new MutationObserver(() => aggiornaTestiBarra());
            osserva.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
        }
    }
    aggiornaTestiBarra();
    aggiornaOffset();
}

function mostraAggiornamentoInCorso(registration, worker) {
    statoBarra = 'inCorso';
    mostraBarra(registration, worker);
}

function nascondiBarra() {
    if (statoBarra === 'inCorso') return;
    workerMostrato = null;
    const bar = document.getElementById('gfv-app-update-bar');
    if (bar) bar.remove();
    aggiornaOffset();
}

function formSporcoAdesso() {
    dimenticaFormSeSegnoSpentoAMano();
    return Boolean(window.__gfvFormSporco);
}

function salvataggioInCorsoAdesso() {
    return Boolean(window.__gfvOreSalvataggioInCorso || window.__gfvSalvataggioInCorso);
}

function chiediConferma() {
    assicuraStile();
    return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.id = 'gfv-app-update-confirm';
        const dialog = document.createElement('div');
        dialog.className = 'gfv-app-update-dialog';
        dialog.setAttribute('role', 'alertdialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-labelledby', 'gfv-app-update-domanda');
        const domanda = document.createElement('p');
        domanda.id = 'gfv-app-update-domanda';
        domanda.textContent = testo(TESTO.nonSalvati);
        const azioni = document.createElement('div');
        azioni.className = 'gfv-app-update-azioni';
        const annulla = document.createElement('button');
        annulla.id = 'gfv-app-update-annulla';
        annulla.type = 'button';
        annulla.textContent = testo(TESTO.annulla);
        const conferma = document.createElement('button');
        conferma.id = 'gfv-app-update-conferma';
        conferma.type = 'button';
        conferma.textContent = testo(TESTO.azione);
        const chiudi = (valore) => {
            document.removeEventListener('keydown', suTasto);
            overlay.remove();
            const bottone = document.getElementById('gfv-app-update-btn');
            if (bottone) bottone.focus();
            resolve(valore);
        };
        const suTasto = (event) => {
            if (event.key === 'Escape') chiudi(false);
        };
        annulla.addEventListener('click', () => chiudi(false));
        conferma.addEventListener('click', () => chiudi(true));
        azioni.appendChild(annulla);
        azioni.appendChild(conferma);
        dialog.appendChild(domanda);
        dialog.appendChild(azioni);
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);
        document.addEventListener('keydown', suTasto);
        annulla.focus();
    });
}

function leggiBuild(worker) {
    return new Promise((resolve) => {
        if (!worker) {
            resolve('');
            return;
        }
        const channel = new MessageChannel();
        const timer = window.setTimeout(() => resolve(''), 1500);
        channel.port1.onmessage = (event) => {
            window.clearTimeout(timer);
            const data = event.data || {};
            resolve(data.buildId || '');
        };
        try {
            worker.postMessage({ type: 'GFV_GET_BUILD' }, [channel.port2]);
        } catch (error) {
            window.clearTimeout(timer);
            resolve('');
        }
    });
}

async function preparaAggiornamento(registration) {
    const waiting = (registration && registration.waiting) || workerMostrato;
    if (!waiting) return;
    const formSporco = formSporcoAdesso();
    const salvataggioInCorso = salvataggioInCorsoAdesso();
    const build = await leggiBuild(waiting);
    const gia = giaRicaricatoPerBuild(build);
    let confermato = true;
    if ((formSporco || salvataggioInCorso) && !gia) confermato = await chiediConferma();
    if (!puoRicaricare({ formSporco, salvataggioInCorso, confermato, giaRicaricatoPerBuild: gia })) return;
    if (ricaricando) return;
    ignoraAttesaCorrente = true;
    aggiornaRichiesto = true;
    buildInAttesa = build;
    // La barra resta: «Aggiornamento in corso…» fino al reload.
    mostraAggiornamentoInCorso(registration, waiting);
    // Chrome esegue ActivateWaitingVersionWhenReady solo sul primo skipWaiting
    // ancora in sospeso, e azzera l'idle del worker attivo solo se il thread è
    // già in esecuzione. L'ack di libera prova che lo è. Un solo skip.
    let skipInviato = false;
    const inviaSkip = () => {
        if (skipInviato) return;
        const target = (registration && registration.waiting) || waiting;
        if (!target) return;
        skipInviato = true;
        attendiLiberaFetch(registration, target).then(() => {
            try {
                target.postMessage({ type: 'GFV_SKIP_WAITING', paginaGestisceReload: true });
            } catch (error) {
                /* worker già sostituito */
            }
        });
    };
    inviaSkip();
    if (timerSkip) window.clearInterval(timerSkip);
    timerSkip = 0;
    // Niente reload immediato se un tentativo è già scaduto: ricaricare ora lo farebbe
    // il worker vecchio e il banner tornerebbe. Si rimanda skipWaiting e si aspetta
    // controllerchange.
    tentativoScaduto = false;
    const ancoraInAttesa = () => {
        if (registration && registration.waiting) return true;
        if (!waiting) return false;
        return waiting.state === 'installing' || waiting.state === 'installed';
    };
    const inizio = Date.now();
    const attesaMs = attesaAttivazioneMs();
    timerSkip = window.setInterval(() => {
        if (ricaricando) {
            window.clearInterval(timerSkip);
            timerSkip = 0;
            return;
        }
        if (Date.now() - inizio < attesaMs) {
            if (ancoraInAttesa()) inviaSkip();
            return;
        }
        window.clearInterval(timerSkip);
        timerSkip = 0;
        attesaScaduta(registration, waiting);
    }, INTERVALLO_SKIP_MS);
}

/**
 * Nessun controllerchange entro ATTESA_ATTIVAZIONE_MS.
 * Se il worker nuovo è ancora in attesa non si ricarica: la navigazione resterebbe
 * sul worker vecchio, riaprirebbe fetch e il banner tornerebbe. Col form pulito
 * aggiornaRichiesto resta vero e si ripete skipWaiting, così il reload parte
 * appena il worker nuovo prende il controllo.
 */
function pubblicaBuildAttiva() {
    const controller = navigator.serviceWorker && navigator.serviceWorker.controller;
    return leggiBuild(controller).then((id) => {
        if (document.documentElement) {
            document.documentElement.setAttribute('data-gfv-sw-build', id || '');
        }
    });
}

function attendiLiberaFetch(registration, target) {
    const attivo = registration && registration.active;
    if (!attivo || attivo === target || !navigator.serviceWorker) return Promise.resolve();
    return new Promise((resolve) => {
        let chiuso = false;
        const fine = () => {
            if (chiuso) return;
            chiuso = true;
            try { navigator.serviceWorker.removeEventListener('message', suMessaggio); } catch (error) { /* ignore */ }
            window.clearTimeout(timer);
            resolve();
        };
        const suMessaggio = (event) => {
            const data = event.data || {};
            if (data.type === 'GFV_LIBERA_OK') fine();
        };
        const timer = window.setTimeout(fine, INTERVALLO_SKIP_MS);
        navigator.serviceWorker.addEventListener('message', suMessaggio);
        try {
            attivo.postMessage({ type: 'GFV_LIBERA_FETCH' });
        } catch (error) {
            fine();
        }
    });
}

function attesaScaduta(registration, waiting) {
    const formSporco = formSporcoAdesso();
    const salvataggioInCorso = salvataggioInCorsoAdesso();
    if (ricaricando) return;
    const ancora = workerAncoraInAttesa(registration, waiting);
    if (formSporco || salvataggioInCorso) {
        console.warn('[app-update] Reload rimandato per dati non salvati');
        aggiornaRichiesto = false;
        tentativoScaduto = true;
        ignoraAttesaCorrente = false;
        statoBarra = 'disponibile';
        mostraBarra(registration, (registration && registration.waiting) || waiting);
        return;
    }
    if (deveProlungareAttesaWorker({
        workerAncoraInAttesa: ancora,
        formSporco,
        salvataggioInCorso,
        ricaricando
    })) {
        console.warn('[app-update] Worker nuovo ancora in attesa: niente reload sotto la versione vecchia');
        // aggiornaRichiesto resta true: un controllerchange tardivo deve ancora ricaricare.
        prolungaAttesaWorker(registration, waiting);
        return;
    }
    if (deveRicaricareDopoAttesa({ ricaricando, formSporco, salvataggioInCorso })) {
        ricaricaSenzaControllerChange();
    }
}

/**
 * Resta su «Aggiornamento in corso…» e rimanda GFV_SKIP_WAITING al waiting attuale
 * ogni INTERVALLO_RIPROVA_SKIP_MS, fino a MAX_PROLUNGAMENTO_ATTESA_MS.
 * Solo dopo torna «Aggiorna».
 */
function prolungaAttesaWorker(registration, waiting) {
    mostraAggiornamentoInCorso(registration, (registration && registration.waiting) || waiting);
    if (timerSkip) window.clearInterval(timerSkip);
    const inizio = Date.now();
    const inviaSkip = () => {
        const target = (registration && registration.waiting) || waiting;
        if (!target) return;
        try {
            target.postMessage({ type: 'GFV_SKIP_WAITING', paginaGestisceReload: true });
        } catch (error) {
            /* worker già sostituito */
        }
    };
    inviaSkip();
    timerSkip = window.setInterval(() => {
        if (ricaricando) {
            window.clearInterval(timerSkip);
            timerSkip = 0;
            return;
        }
        if (!workerAncoraInAttesa(registration, waiting)) {
            window.clearInterval(timerSkip);
            timerSkip = 0;
            return;
        }
        if (Date.now() - inizio >= MAX_PROLUNGAMENTO_ATTESA_MS) {
            window.clearInterval(timerSkip);
            timerSkip = 0;
            aggiornaRichiesto = false;
            tentativoScaduto = true;
            ignoraAttesaCorrente = false;
            statoBarra = 'disponibile';
            mostraBarra(registration, (registration && registration.waiting) || waiting);
            return;
        }
        inviaSkip();
    }, INTERVALLO_RIPROVA_SKIP_MS);
}

function workerAncoraInAttesa(registration, waiting) {
    if (registration && registration.waiting) return true;
    if (!waiting) return false;
    return waiting.state === 'installing' || waiting.state === 'installed';
}

function ricaricaSenzaControllerChange() {
    if (ricaricando) return;
    ricaricando = true;
    // Niente chiave in sessionStorage: se dopo il reload il worker è ancora in attesa,
    // la barra torna e Aggiorna funziona di nuovo.
    window.location.reload();
    // Se la pagina è ancora qui dopo RIPROVA_NAVIGAZIONE_MS la navigazione è rimasta appesa:
    // succede quando il worker vecchio viene sostituito mentre la gestisce (reload senza
    // gesto dell'utente). Un secondo reload() viene ignorato; replace() la sostituisce.
    window.setTimeout(navigaDiNuovo, RIPROVA_NAVIGAZIONE_MS);
}

/**
 * Stesso indirizzo senza frammento: con #... replace() farebbe solo uno scroll.
 * @param {{ href?: string, hash?: string }} locationLike
 * @returns {string}
 */
export function urlPerRiprovaNavigazione(locationLike) {
    const loc = locationLike || {};
    const href = String(loc.href || '');
    const i = href.indexOf('#');
    return i === -1 ? href : href.slice(0, i);
}

function navigaDiNuovo() {
    window.location.replace(urlPerRiprovaNavigazione(window.location));
}

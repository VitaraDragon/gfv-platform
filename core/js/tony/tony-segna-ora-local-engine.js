/**
 * Motore locale Segna ore — workspace mobile (#quick-hours-form) e desktop (#ora-form).
 * Parse, readiness DOM, messaggi raggruppati, risoluzione finestra target.
 * @module core/js/tony/tony-segna-ora-local-engine
 */

import { etichettaDataRiepilogoOre, riepilogoSegnaOreAmmesso } from './tony-ora-lavoro-match.js?v=2026-12-04e';

/** Messaggio di fallback quando mancano più campi obbligatori. */
export const SEGNA_ORE_ASK_FALLBACK =
  'Mi servono orario di inizio, orario di fine e minuti di pausa (es. dalle 7 alle 18, pausa 30).';

/** Parole italiane → ore (durata Segna ore). */
var SEGNA_ORE_DURATA_PAROLE = {
  un: 1,
  una: 1,
  uno: 1,
  due: 2,
  tre: 3,
  quattro: 4,
  cinque: 5,
  sei: 6,
  sette: 7,
  otto: 8,
  nove: 9,
  dieci: 10,
  undici: 11,
  dodici: 12,
};

/**
 * Estrae una durata in ore da frasi tipo «2 ore», «due ore e mezza», «ho lavorato 2 ore».
 * Opzionale: pausa nella stessa frase («2 ore pausa 15»).
 * @param {string} blob
 * @returns {{ ore: number, pausaMin: number|null }|null}
 */
export function estraiDurataOreSegnaOre(blob) {
  var s = String(blob || '');
  if (!s.trim()) return null;
  var m = s.match(
    /(\d+(?:[.,]\d+)?|un|una|uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|undici|dodici)\s+ore(?:\s+e\s+(?:mezz[ao]|mezz['’]ora))?/i
  );
  if (!m) return null;
  var raw = String(m[1] || '').toLowerCase().replace(',', '.');
  var ore = Object.prototype.hasOwnProperty.call(SEGNA_ORE_DURATA_PAROLE, raw)
    ? SEGNA_ORE_DURATA_PAROLE[raw]
    : parseFloat(raw);
  if (!Number.isFinite(ore) || ore <= 0 || ore > 24) return null;
  if (/\sore\s+e\s+(?:mezz[ao]|mezz['’]ora)/i.test(m[0])) ore += 0.5;
  var pausaMin = extractSegnaOrePauseMinutesFromUserBlob(s);
  return { ore: ore, pausaMin: pausaMin };
}

/**
 * Fine turno = inizio + durata lavoro + pausa.
 * @param {string} inizio HH:MM o H:MM
 * @param {number} ore
 * @param {number} [pausaMin]
 * @returns {string|null} HH:MM
 */
export function calcolaFineDaDurata(inizio, ore, pausaMin) {
  var raw = String(inizio || '').trim();
  var m = raw.match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (!m) return null;
  var h = parseInt(m[1], 10);
  var mi = m[2] != null ? parseInt(m[2], 10) : 0;
  if (!Number.isFinite(h) || !Number.isFinite(mi) || h < 0 || h > 23 || mi < 0 || mi > 59) return null;
  var oreN = Number(ore);
  if (!Number.isFinite(oreN) || oreN <= 0) return null;
  var pauseN = pausaMin == null || pausaMin === '' ? 0 : parseInt(String(pausaMin), 10);
  if (!Number.isFinite(pauseN) || pauseN < 0) pauseN = 0;
  var totalMin = h * 60 + mi + Math.round(oreN * 60) + pauseN;
  if (totalMin < 0 || totalMin >= 24 * 60) return null;
  var hOut = Math.floor(totalMin / 60);
  var mOut = totalMin % 60;
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  return pad(hOut) + ':' + pad(mOut);
}

/**
 * Etichetta parlata della durata (TTS senza emoji).
 * @param {number} ore
 * @returns {string}
 */
export function etichettaDurataOreSegnaOre(ore) {
  var n = Number(ore);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n === 0.5) return 'mezz\'ora';
  if (n === 1) return '1 ora';
  if (n === Math.floor(n)) return String(n) + ' ore';
  if (n - Math.floor(n) === 0.5) {
    var base = Math.floor(n);
    if (base === 1) return '1 ora e mezza';
    return String(base) + ' ore e mezza';
  }
  return String(n).replace('.', ',') + ' ore';
}

/** Rimuove inizio «fantasma» (autofill browser = ora corrente) se Tony inietta solo fine/pausa. */
export function clearSpuriousQuickHoursAutofill(doc, fd) {
  if (!doc || !fd || typeof fd !== 'object') return;
  var hasStart = fd['ora-inizio'] != null && String(fd['ora-inizio']).trim() !== '';
  var hasEnd = fd['ora-fine'] != null && String(fd['ora-fine']).trim() !== '';
  if (hasStart && hasEnd) return;
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  var now = new Date();
  var nowHm = pad(now.getHours()) + ':' + pad(now.getMinutes());
  var startEl = doc.getElementById('ora-start') || doc.getElementById('ora-inizio');
  if (!startEl) return;
  var curStart = String(startEl.value || '').trim();
  if (!curStart || curStart.substring(0, 5) !== nowHm) return;
  if (!hasStart && (hasEnd || fd['ora-pause'] != null)) {
    startEl.value = '';
    try { startEl.dispatchEvent(new Event('input', { bubbles: true })); } catch (eEv) { /* ignore */ }
  }
}

/**
 * @typedef {'quick-hours'|'ora-modal'} SegnaOreFormKind
 * @typedef {{ window: Window, formKind: SegnaOreFormKind, doc: Document }} SegnaOreTarget
 */

/**
 * @param {SegnaOreFormKind} formKind
 * @returns {{ data: string, start: string, end: string, pause: string, lavoro: string, note: string, form: string }}
 */
export function getSegnaOreDomFieldIds(formKind) {
  if (formKind === 'quick-hours') {
    return {
      data: 'ora-data',
      start: 'ora-start',
      end: 'ora-end',
      pause: 'ora-break',
      lavoro: 'selected-work',
      lavoroAlt: 'quick-work-select',
      note: 'ora-note',
      form: 'quick-hours-form',
    };
  }
  return {
    data: 'ora-data',
    start: 'ora-inizio',
    end: 'ora-fine',
    pause: 'ora-pause',
    lavoro: 'ora-lavoro',
    lavoroAlt: null,
    note: 'ora-note',
    form: 'ora-form',
  };
}

/**
 * @param {Document} doc
 * @param {SegnaOreFormKind} formKind
 * @returns {HTMLElement|null}
 */
export function getSegnaOreLavoroElement(doc, formKind) {
  if (!doc) return null;
  const ids = getSegnaOreDomFieldIds(formKind);
  var el = doc.getElementById(ids.lavoro);
  if (el) return el;
  if (ids.lavoroAlt) {
    el = doc.getElementById(ids.lavoroAlt);
    if (el) return el;
  }
  return null;
}

/**
 * @param {{ targetWindow?: Window }} [opts]
 * @returns {SegnaOreTarget|null}
 */
export function resolveSegnaOreTargetWindow(opts) {
  opts = opts || {};
  if (typeof window === 'undefined') return null;

  if (opts.targetWindow && opts.targetWindow.document) {
    var forced = classifySegnaOreDocument(opts.targetWindow.document);
    if (forced) {
      return { window: opts.targetWindow, formKind: forced, doc: opts.targetWindow.document };
    }
  }

  try {
    if (window.TonyFormInjector && typeof window.TonyFormInjector.resolveQuickHoursTargetWindow === 'function') {
      var tw = window.TonyFormInjector.resolveQuickHoursTargetWindow({});
      if (tw && tw.document) {
        var kindQ = classifySegnaOreDocument(tw.document);
        if (kindQ) return { window: tw, formKind: kindQ, doc: tw.document };
      }
    }
  } catch (e0) { /* ignore */ }

  var direct = classifySegnaOreWindow(window);
  if (direct) return direct;

  try {
    if (window.parent && window.parent !== window) {
      var parentTarget = classifySegnaOreWindow(window.parent);
      if (parentTarget) return parentTarget;
    }
  } catch (e1) { /* cross-origin */ }

  return null;
}

/**
 * @param {Document} doc
 * @returns {SegnaOreFormKind|null}
 */
function classifySegnaOreDocument(doc) {
  if (!doc) return null;
  if (doc.getElementById('quick-hours-form')) return 'quick-hours';
  if (doc.getElementById('ora-form')) return 'ora-modal';
  return null;
}

/**
 * @param {Window} w
 * @returns {SegnaOreTarget|null}
 */
function classifySegnaOreWindow(w) {
  if (!w || !w.document) return null;
  var kind = classifySegnaOreDocument(w.document);
  if (!kind) return null;
  return { window: w, formKind: kind, doc: w.document };
}

/**
 * @param {SegnaOreTarget|null} target
 * @returns {{
 *   formKind: SegnaOreFormKind,
 *   lavoroVal: string,
 *   dateVal: string,
 *   startVal: string,
 *   endVal: string,
 *   pauseVal: string,
 *   noteVal: string,
 *   modalActive: boolean
 * }|null}
 */
export function readSegnaOreDomState(target) {
  if (!target || !target.doc || !target.formKind) return null;
  var doc = target.doc;
  var ids = getSegnaOreDomFieldIds(target.formKind);
  var lavoroEl = getSegnaOreLavoroElement(doc, target.formKind);
  var dateEl = doc.getElementById(ids.data);
  var startEl = doc.getElementById(ids.start);
  var endEl = doc.getElementById(ids.end);
  var pauseEl = doc.getElementById(ids.pause);
  var noteEl = doc.getElementById(ids.note);
  var modal = doc.getElementById('ora-modal');
  return {
    formKind: target.formKind,
    lavoroVal: lavoroEl ? String(lavoroEl.value || '').trim() : '',
    dateVal: dateEl ? String(dateEl.value || '').trim() : '',
    startVal: startEl ? String(startEl.value || '').trim() : '',
    endVal: endEl ? String(endEl.value || '').trim() : '',
    pauseVal: pauseEl ? String(pauseEl.value || '').trim() : '',
    noteVal: noteEl ? String(noteEl.value || '').trim() : '',
    modalActive: !!(modal && modal.classList && modal.classList.contains('active')),
  };
}

/**
 * Elenco campi mancanti per il submit.
 * @param {ReturnType<typeof readSegnaOreDomState>} state
 * @param {{ pauseAcknowledged?: boolean, requireLavoro?: boolean }} [opts]
 * @returns {string[]}
 */
export function listSegnaOreMissingRequired(state, opts) {
  opts = opts || {};
  if (!state) return ['orario di inizio', 'orario di fine', 'minuti di pausa'];
  var missing = [];
  var requireLavoro = opts.requireLavoro !== false;
  if (requireLavoro && !state.lavoroVal) missing.push('lavoro');
  if (!state.dateVal) missing.push('data');
  if (!state.startVal) missing.push('orario di inizio');
  if (!state.endVal) missing.push('orario di fine');
  var pauseKnown = segnaOrePauseConfermata(state, opts);
  if (state.startVal && state.endVal && !pauseKnown) missing.push('minuti di pausa');
  return missing;
}

/**
 * Una sola richiesta Tony con tutti i campi obbligatori ancora mancanti.
 * @param {ReturnType<typeof readSegnaOreDomState>} state
 * @param {{ pauseAcknowledged?: boolean, requireLavoro?: boolean }} [opts]
 * @returns {string}
 */
function testoMezziRiepilogo(opts) {
  var mac = String((opts && opts.macchinaNome) || '').trim();
  var att = String((opts && opts.attrezzoNome) || '').trim();
  if (mac && att) return ', ' + mac + ' e ' + att;
  if (mac) return ', ' + mac;
  if (att) return ', ' + att;
  return '';
}

export function buildSegnaOreMissingFieldsMessage(state, opts) {
  opts = opts || {};
  var missing = listSegnaOreMissingRequired(state, opts);
  if (missing.length === 0) {
    var nome = String((opts && opts.lavoroNome) || (state && state.lavoroNome) || '').trim();
    var domanda = String((opts && opts.domandaLavoro) || '').trim() || 'Su quale lavoro segno le ore?';
    if (!nome) return domanda;
    var dataTxt = etichettaDataRiepilogoOre(state && state.dateVal, (opts && opts.oggiIso) || '');
    var recap = nome;
    if (dataTxt) recap += ', ' + dataTxt;
    if (state && state.startVal && state.endVal) {
      var fascia = 'dalle ' + state.startVal + ' alle ' + state.endVal;
      var pauseN = state.pauseVal !== '' ? parseInt(state.pauseVal, 10) : 0;
      fascia += ', pausa ' + (Number.isFinite(pauseN) ? pauseN : 0) + ' min';
      recap = recap ? (recap + ', ' + fascia) : fascia;
    }
    recap += testoMezziRiepilogo(opts);
    var testoPronto = 'Tutto pronto' + (recap ? ': ' + recap : '') + '. Vuoi salvare? Scrivi «sì» o «salva».';
    var filtro = riepilogoSegnaOreAmmesso({
      esito: { stato: 'unico', lavoro: { nome: nome } },
      nomeLavoro: nome,
      testo: testoPronto,
      domanda: domanda,
      dataTesto: dataTxt,
      startVal: state && state.startVal ? state.startVal : '',
      endVal: state && state.endVal ? state.endVal : ''
    });
    return filtro.testo;
  }
  if (missing.length === 1) {
    var one = missing[0];
    if (one === 'minuti di pausa') {
      return 'Quanti minuti di pausa hai fatto? (es. 30, oppure «nessuna pausa»).';
    }
    if (one === 'orario di inizio' || one === 'orario di fine') {
      return 'Mi servono ' + missing.join(' e ') + ' (es. dalle 7 alle 18).';
    }
    return 'Mi manca: ' + one + '.';
  }
  return 'Mi servono: ' + missing.join(', ') + '. Esempio: «dalle 7 alle 18, pausa 30».';
}

/**
 * La pausa 0 del form è il valore iniziale. Vale come detta solo se l'utente l'ha confermata
 * o se il numero è diverso da zero.
 * @param {ReturnType<typeof readSegnaOreDomState>|null} state
 * @param {{ pauseAcknowledged?: boolean }} [opts]
 * @returns {boolean}
 */
export function segnaOrePauseConfermata(state, opts) {
  opts = opts || {};
  if (opts.pauseAcknowledged) return true;
  if (!state || state.pauseVal === '' || state.pauseVal == null) return false;
  var n = parseInt(String(state.pauseVal), 10);
  if (!Number.isFinite(n)) return false;
  if (n === 0) return false;
  return true;
}

export function extractSegnaOrePauseMinutesFromUserBlob(userBlob) {
  if (!userBlob || typeof userBlob !== 'string') return null;
  var pm = userBlob.match(/(\d+)\s*min(?:uti)?(?:\s+di\s*pausa)?/i);
  if (pm) {
    var n0 = parseInt(pm[1], 10);
    if (Number.isFinite(n0) && n0 >= 0 && n0 <= 600) return n0;
  }
  var pmBare = userBlob.match(/(?:con\s+)?pausa\s+(\d{1,3})\b/i);
  if (pmBare) {
    var n1 = parseInt(pmBare[1], 10);
    if (Number.isFinite(n1) && n1 >= 0 && n1 <= 600) return n1;
  }
  if (/un['']?ora\s+di\s+pausa/i.test(userBlob)) return 60;
  if (/^\s*(nessuna|nessun|niente|nulla)\s*$/i.test(userBlob.trim())) return 0;
  if (/nessun[ao]?\s+pausa|senza\s+pausa|no\s+pausa|zero\s+pausa|non\s+ho\s+fatto\s+pausa/i.test(userBlob)) {
    return 0;
  }
  return null;
}

/**
 * @param {string} userBlob
 * @returns {boolean}
 */
export function userBlobMentionsSegnaOrePause(userBlob) {
  if (extractSegnaOrePauseMinutesFromUserBlob(userBlob) != null) return true;
  if (/un['']?ora\s+di\s+pausa/i.test(userBlob)) return true;
  if (/nessun[ao]?\s+pausa|senza\s+pausa|no\s+pausa|zero\s+pausa|non\s+ho\s+fatto\s+pausa|mai\s+fatto\s+pausa|non\s+ho\s+paus/i.test(userBlob)) {
    return true;
  }
  if (/\bpausa\b/i.test(userBlob) && /\b(nessun|niente|nulla|\b0\b)\b/i.test(userBlob)) return true;
  return false;
}

/**
 * @param {string} userBlob
 * @returns {boolean}
 */
export function userBlobAcknowledgesZeroPause(userBlob) {
  var ub = String(userBlob || '').trim();
  if (!ub) return false;
  if (extractSegnaOrePauseMinutesFromUserBlob(ub) === 0) return true;
  if (/^\s*(\d{1,3})\s*$/.test(ub)) return parseInt(ub, 10) === 0;
  if (/^\s*(nessuna|nessun|niente|nulla)\s*$/i.test(ub)) return true;
  return /nessun[ao]?\s+pausa|senza\s+pausa|no\s+pausa|zero\s+pausa|non\s+ho\s+fatto\s+pausa/i.test(ub);
}

var CAMPI_MEZZO_SEGNA_ORA = [
  'ora-macchina',
  'ora-attrezzo',
  'ora-ore-macchina',
  'attivita-macchina',
  'attivita-attrezzo',
  'attivita-ore-macchina',
];

/**
 * True se nei turni di questa segnatura l'utente ha nominato macchina o attrezzo.
 * @param {string} userBlob
 * @param {object} [formData]
 * @returns {boolean}
 */
export function utenteHaNominatoMezziSegnaOra(userBlob, formData) {
  var blob = String(userBlob || '').toLowerCase();
  if (/\b(macchin[ae]|trattor[ei]|attrezzo|attrezzi|rimorchio|rimorchi)\b/i.test(blob)) return true;
  var fd = formData || {};
  var vals = [fd['ora-macchina'], fd['ora-attrezzo'], fd['attivita-macchina'], fd['attivita-attrezzo']];
  for (var i = 0; i < vals.length; i++) {
    var v = String(vals[i] || '').trim().toLowerCase();
    if (v.length >= 3 && blob.indexOf(v) >= 0) return true;
  }
  return false;
}

/**
 * Scarta macchina e attrezzo se l'utente non li ha nominati in questa segnatura.
 * Dopo l'iniezione del lavoro, la pagina mette i mezzi del lavoro scelto.
 * @param {object} formData
 * @param {string} userBlob
 * @returns {object}
 */
export function filtraCampiMezzoNonNominati(formData, userBlob) {
  var fd = Object.assign({}, formData || {});
  if (utenteHaNominatoMezziSegnaOra(userBlob, fd)) return fd;
  CAMPI_MEZZO_SEGNA_ORA.forEach(function (k) { delete fd[k]; });
  return fd;
}

/**
 * @param {{ forceIfSaveConfirm?: boolean, userBlob?: string }} [opts]
 * @returns {boolean}
 */
export function segnaOreDomReadyForTonySave(opts) {
  opts = opts || {};
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;

  var target = resolveSegnaOreTargetWindow();
  if (!target) return false;
  var state = readSegnaOreDomState(target);
  if (!state) return false;

  if (target.formKind === 'ora-modal' && !state.modalActive) return false;

  var lavoroEl = getSegnaOreLavoroElement(target.doc, target.formKind);
  if (lavoroEl && !String(lavoroEl.value || '').trim()) return false;

  if (!state.dateVal || !state.startVal || !state.endVal) return false;

  if (opts.forceIfSaveConfirm) return true;

  var brNum = 0;
  if (state.pauseVal !== '') {
    var bp = parseInt(state.pauseVal, 10);
    brNum = Number.isFinite(bp) ? bp : 0;
  }
  if (brNum > 0) return true;

  try {
    if (window.__tonyQuickHoursPauseAckAt &&
        (Date.now() - window.__tonyQuickHoursPauseAckAt) < 30 * 60 * 1000) {
      return true;
    }
  } catch (eFl) { /* ignore */ }

  var ub = opts.userBlob != null ? String(opts.userBlob).trim() : '';
  if (!ub) {
    try {
      if (typeof sessionStorage !== 'undefined') {
        ub = String(sessionStorage.getItem('tony_last_user_message') || '').trim();
      }
    } catch (eS) { /* ignore */ }
  }
  if (!ub && typeof window !== 'undefined' && window.__tonyLastUserMessage) {
    ub = String(window.__tonyLastUserMessage).trim();
  }
  return userBlobAcknowledgesZeroPause(ub);
}

/**
 * Apre slide ore (mobile) o modal Segna ora (desktop) se necessario.
 * @param {SegnaOreTarget} target
 * @returns {Promise<boolean>}
 */
export async function ensureSegnaOreUiVisible(target) {
  if (!target || !target.window) return false;
  if (target.formKind === 'quick-hours') {
    try {
      if (typeof target.window.gfvFieldWorkspaceGoToHoursSlide === 'function') {
        target.window.gfvFieldWorkspaceGoToHoursSlide();
      }
    } catch (eSl) { /* ignore */ }
    return !!target.doc.getElementById('quick-hours-form');
  }
  var modal = target.doc.getElementById('ora-modal');
  if (modal && modal.classList.contains('active')) return true;
  if (typeof target.window.openSegnaOraModal === 'function') {
    try {
      await target.window.openSegnaOraModal(null);
      await delayMs(500);
    } catch (eOpen) {
      return false;
    }
    modal = target.doc.getElementById('ora-modal');
    return !!(modal && modal.classList.contains('active'));
  }
  return false;
}

/**
 * Su pagina segnatura desktop: apre il modal se il form esiste ma non è visibile.
 * @returns {Promise<SegnaOreTarget|null>}
 */
export async function resolveOrOpenSegnaOreTarget() {
  var target = resolveSegnaOreTargetWindow();
  if (target && target.formKind === 'ora-modal') {
    var modalEl = target.doc.getElementById('ora-modal');
    if (!modalEl || !modalEl.classList.contains('active')) {
      var ok = await ensureSegnaOreUiVisible(target);
      if (!ok) return null;
      return resolveSegnaOreTargetWindow();
    }
  }
  if (target) return target;
  if (typeof window !== 'undefined' && typeof window.openSegnaOraModal === 'function' &&
      window.document.getElementById('ora-form')) {
    target = { window: window, formKind: 'ora-modal', doc: window.document };
    var opened = await ensureSegnaOreUiVisible(target);
    return opened ? resolveSegnaOreTargetWindow() : null;
  }
  return null;
}

/**
 * @param {number} ms
 * @returns {Promise<void>}
 */
function delayMs(ms) {
  return new Promise(function(resolve) { setTimeout(resolve, ms); });
}

function testiEvento(v) {
  if (Array.isArray(v)) return v.map(function(x) { return String(x || '').trim(); }).filter(Boolean);
  if (v) return [String(v).trim()];
  return [];
}

function eTestoErroreSalvataggio(t) {
  return /errore salvataggio:|^errore:|ORE_SOVRAPPOSTE|già occupato|si sovrappongono|ti sovrapponi/i.test(String(t || ''));
}

/**
 * Esito del salvataggio: prima l'evento, poi il toast o lo stato, altrimenti sconosciuto.
 * @param {{ evento?: object|null, toastTesti?: string[]|string, statusTesto?: string }} [input]
 * @returns {{ esito: 'ok_in_attesa'|'ok_validata'|'errore'|'sconosciuto', messaggio: string, codice: string, chiValida: 'caposquadra'|'manager'|null }}
 */
export function interpretaEsitoSalvataggioOra(input) {
  var evento = input && input.evento;
  if (evento && evento.ok === false) {
    return {
      esito: 'errore',
      messaggio: String(evento.messaggio || 'Errore salvataggio.'),
      codice: String(evento.codice || ''),
      chiValida: null
    };
  }
  if (evento && evento.ok === true) {
    var validata = evento.stato === 'validata';
    var chiEv = evento.chiValida === 'manager' ? 'manager' : 'caposquadra';
    return {
      esito: validata ? 'ok_validata' : 'ok_in_attesa',
      messaggio: '',
      codice: '',
      chiValida: validata ? null : chiEv
    };
  }
  var toasts = testiEvento(input && input.toastTesti);
  var status = String((input && input.statusTesto) || '').trim();
  var errori = toasts.filter(eTestoErroreSalvataggio);
  if (/^Errore salvataggio:/i.test(status)) errori.push(status);
  if (errori.length) {
    return {
      esito: 'errore',
      messaggio: errori[0],
      codice: /ORE_SOVRAPPOSTE/i.test(errori[0]) ? 'ORE_SOVRAPPOSTE' : '',
      chiValida: null
    };
  }
  for (var i = 0; i < toasts.length; i++) {
    var t = toasts[i];
    if (/Ora aggiornata/i.test(t)) {
      return { esito: 'ok_validata', messaggio: '', codice: '', chiValida: null };
    }
    if (/Ora segnata con successo/i.test(t)) {
      if (!/in attesa/i.test(t)) {
        return { esito: 'ok_validata', messaggio: '', codice: '', chiValida: null };
      }
      return {
        esito: 'ok_in_attesa',
        messaggio: '',
        codice: '',
        chiValida: /il manager/i.test(t) ? 'manager' : 'caposquadra'
      };
    }
  }
  if (/^Ore salvate:/i.test(status)) {
    return { esito: 'ok_in_attesa', messaggio: '', codice: '', chiValida: null };
  }
  return { esito: 'sconosciuto', messaggio: '', codice: '', chiValida: null };
}

/**
 * Frase di Tony dopo il salvataggio.
 * @param {{ esito?: string, lavoroNome?: string, dataIso?: string, oggiIso?: string, inizio?: string, fine?: string, chiValida?: string|null, messaggioErrore?: string }} [input]
 * @returns {string}
 */
export function messaggioConfermaSalvataggioOra(input) {
  input = input || {};
  if (input.esito === 'errore') {
    var err = String(input.messaggioErrore || '').trim();
    return err || 'Non sono riuscito a salvare queste ore.';
  }
  if (input.esito === 'sconosciuto') {
    return 'Non riesco a controllare il salvataggio. Guarda l\'elenco delle ore.';
  }
  var nome = String(input.lavoroNome || '').trim() || 'questo lavoro';
  var dataTxt = etichettaDataRiepilogoOre(input.dataIso, input.oggiIso || '');
  var inizio = String(input.inizio || '').trim();
  var fine = String(input.fine || '').trim();
  var frase = 'Fatto: ho segnato ' + nome;
  if (dataTxt) frase += ', ' + dataTxt;
  if (inizio && fine) frase += ', dalle ' + inizio + ' alle ' + fine;
  frase += '.';
  if (input.esito === 'ok_in_attesa') {
    var chi = input.chiValida === 'manager' ? 'il manager' : 'il caposquadra';
    frase += ' Ora la valida ' + chi + '.';
  }
  return frase;
}

function testoTurnoChat(m) {
  if (!m) return '';
  if (m.parts && m.parts[0] && m.parts[0].text) return String(m.parts[0].text);
  if (m.text) return String(m.text);
  return '';
}

/**
 * Una chat ripristinata può mostrare «Vuoi salvare?» senza una conferma in memoria.
 * Segnala che la domanda è scaduta, senza scrivere nulla nella history.
 * @param {Array<object>|null} chatHistory
 * @param {boolean} inAttesa
 * @returns {{ scaduto: boolean, history: Array<object> }}
 */
export function riepilogoRipristinatoScaduto(chatHistory, inAttesa) {
  var history = Array.isArray(chatHistory) ? chatHistory : [];
  if (inAttesa) return { scaduto: false, history: history };
  var idx = -1;
  for (var i = history.length - 1; i >= 0; i--) {
    if (history[i] && history[i].role === 'user') continue;
    idx = i;
    break;
  }
  if (idx < 0) return { scaduto: false, history: history };
  var txt = testoTurnoChat(history[idx]);
  if (/Questa richiesta è scaduta/i.test(txt)) return { scaduto: true, history: history };
  var domanda = /Vuoi salvare\?/i.test(txt) || /scrivi\s+[«"]s[iì][»"]\s+o\s+[«"]salva[»"]/i.test(txt);
  return { scaduto: !!domanda, history: history };
}

function eTurnoConfermaDaTogliere(m) {
  if (!m || m.role === 'user') return false;
  var txt = testoTurnoChat(m);
  if (/questa richiesta è scaduta/i.test(txt)) return true;
  if (/vuoi salvare\?/i.test(txt)) return true;
  if (/scrivi\s+[«"“]s[iì][»"”]\s+o\s+[«"“]salva[»"”]/i.test(txt)) return true;
  return false;
}

function eConfermaUtenteSubito(m) {
  if (!m || m.role !== 'user') return false;
  return /^(s[iì]|salva|ok|confermo)[\s.!?…]*$/i.test(testoTurnoChat(m).trim());
}

/**
 * Pavimento inclusivo per leggere turni Segna ore: max(fence post-restore, start richiesta).
 * @param {number|null|undefined} fenceIndex
 * @param {number|null|undefined} richiestaStartIndex
 * @returns {number}
 */
export function resolveSegnaOreHistoryFloor(fenceIndex, richiestaStartIndex) {
  var fence = typeof fenceIndex === 'number' && fenceIndex > 0 ? fenceIndex : 0;
  var start = typeof richiestaStartIndex === 'number' && richiestaStartIndex > 0 ? richiestaStartIndex : 0;
  return Math.max(0, fence, start);
}

/**
 * Indice in chatHistory dell'ultimo messaggio utente uguale a testoUtente (trim).
 * @param {Array<object>|null|undefined} chatHistory
 * @param {string} testoUtente
 * @returns {number} indice, oppure lunghezza history se assente
 */
export function findLastUserMessageIndex(chatHistory, testoUtente) {
  var hist = Array.isArray(chatHistory) ? chatHistory : [];
  var want = String(testoUtente || '').trim();
  if (!want) return hist.length;
  for (var i = hist.length - 1; i >= 0; i--) {
    var e = hist[i];
    if (!e || e.role !== 'user' || !e.parts || !e.parts.length) continue;
    var t = e.parts[0] && e.parts[0].text ? String(e.parts[0].text).trim() : '';
    if (t === want) return i;
  }
  return hist.length;
}

/**
 * Testi utente da fromIndex (inclusivo) in poi, max N, con eventuale turno corrente in coda.
 * @param {Array<object>|null|undefined} chatHistory
 * @param {number} maxTurns
 * @param {string|null|undefined} optExtraUserText
 * @param {number} [fromIndex]
 * @returns {string[]}
 */
export function getSegnaOraUserTurnTextsFromHistory(chatHistory, maxTurns, optExtraUserText, fromIndex) {
  var n = maxTurns && maxTurns > 0 ? maxTurns : 6;
  var floor = typeof fromIndex === 'number' && fromIndex > 0 ? fromIndex : 0;
  var parts = [];
  try {
    var hist = Array.isArray(chatHistory) ? chatHistory : [];
    for (var i = hist.length - 1; i >= floor && parts.length < n; i--) {
      var e = hist[i];
      if (!e || e.role !== 'user' || !e.parts || !e.parts.length) continue;
      var t = e.parts[0] && e.parts[0].text ? String(e.parts[0].text).trim() : '';
      if (!t) continue;
      parts.unshift(t);
    }
  } catch (eH) { /* ignore */ }
  try {
    if (optExtraUserText && String(optExtraUserText).trim()) {
      var extra = String(optExtraUserText).trim();
      if (!parts.length || parts[parts.length - 1] !== extra) parts.push(extra);
    }
  } catch (eX) { /* ignore */ }
  return parts;
}

/**
 * History da mandare alla CF: da fromIndex, poi taglio agli ultimi maxLen messaggi.
 * @param {Array<object>|null|undefined} chatHistory
 * @param {number} maxLen
 * @param {number} [fromIndex]
 * @returns {Array<object>}
 */
export function sliceChatHistoryForTonyAsk(chatHistory, maxLen, fromIndex) {
  var hist = Array.isArray(chatHistory) ? chatHistory.slice() : [];
  var floor = typeof fromIndex === 'number' && fromIndex > 0 ? fromIndex : 0;
  if (floor > 0) hist = hist.slice(floor);
  var lim = maxLen && maxLen > 0 ? maxLen : 8;
  if (hist.length > lim) hist = hist.slice(hist.length - lim);
  return hist;
}

/**
 * Toglie dalla history le conferme di un salvataggio già chiuso:
 * il turno di Tony con «Vuoi salvare?» o «Scrivi «sì» o «salva»»,
 * la nota «Questa richiesta è scaduta…»,
 * e il «sì» / «si» / «salva» / «ok» / «confermo» subito dopo.
 * Il resto resta nello stesso ordine. Se non c'è niente da togliere, restituisce lo stesso array.
 * @param {Array<object>|null|undefined} history
 * @returns {Array<object>}
 */
export function togliConfermeSalvataggioVecchie(history) {
  var list = Array.isArray(history) ? history : [];
  var out = [];
  var removed = false;
  for (var i = 0; i < list.length; i++) {
    var m = list[i];
    if (eTurnoConfermaDaTogliere(m)) {
      removed = true;
      if (eConfermaUtenteSubito(list[i + 1])) i += 1;
      continue;
    }
    out.push(m);
  }
  return removed ? out : list;
}

/**
 * Compat: finestra che contiene un form segna ore (mobile o desktop).
 * @returns {Window|null}
 */
export function resolveSegnaOreWindowOnly() {
  var t = resolveSegnaOreTargetWindow();
  return t ? t.window : null;
}

if (typeof window !== 'undefined') {
  window.TonySegnaOraLocalEngine = {
    SEGNA_ORE_ASK_FALLBACK,
    resolveSegnaOreTargetWindow,
    resolveSegnaOreWindowOnly,
    readSegnaOreDomState,
    buildSegnaOreMissingFieldsMessage,
    listSegnaOreMissingRequired,
    segnaOreDomReadyForTonySave,
    ensureSegnaOreUiVisible,
    resolveOrOpenSegnaOreTarget,
    getSegnaOreDomFieldIds,
    getSegnaOreLavoroElement,
    userBlobAcknowledgesZeroPause,
    extractSegnaOrePauseMinutesFromUserBlob,
    userBlobMentionsSegnaOrePause,
    segnaOrePauseConfermata,
    estraiDurataOreSegnaOre,
    calcolaFineDaDurata,
    etichettaDurataOreSegnaOre,
    filtraCampiMezzoNonNominati,
    utenteHaNominatoMezziSegnaOra,
    interpretaEsitoSalvataggioOra,
    messaggioConfermaSalvataggioOra,
    riepilogoRipristinatoScaduto,
    togliConfermeSalvataggioVecchie,
    resolveSegnaOreHistoryFloor,
    findLastUserMessageIndex,
    getSegnaOraUserTurnTextsFromHistory,
    sliceChatHistoryForTonyAsk,
  };
}

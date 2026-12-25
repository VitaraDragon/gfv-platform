/**
 * Risposta locale in dashboard: conteggio lavori e ore di oggi.
 * Funzioni pure + lettura Firestore già usata dal resto dell'app (lavori del tenant, poi oreOperai).
 */

import { chiaveGiornoOra, sommaOreNette } from '../../services/ore-operai-logic.js';
import {
  isDashboardMeteoQuestion,
  tonyWantsDashboardRiassunto,
} from './meteo-dashboard-quick-reply-utils.js';

function normalizeIntentMsg(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[''`´’]/g, '')
    .replace(/[?!.,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Giorno locale YYYY-MM-DD. Sabato e domenica restano giorni di lavoro.
 * @param {Date} [now]
 * @returns {string}
 */
export function oggiIsoLocale(now) {
  var d = now instanceof Date ? now : new Date();
  function p(n) { return (n < 10 ? '0' : '') + n; }
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/**
 * Domanda di conteggio su lavori e/o ore di oggi, da servire in locale sulla dashboard.
 * @param {string} text
 * @returns {{ wantsLavori: boolean, wantsOre: boolean }|null}
 */
export function tonyWantsDashboardLavoriOreOggi(text) {
  var raw = String(text || '');
  var m = normalizeIntentMsg(raw);
  if (!m) return null;

  if (isDashboardMeteoQuestion(raw)) return null;
  if (tonyWantsDashboardRiassunto(raw)) return null;

  if (/\b(segna|registra|crea|nuovo|apri|portami|riportami|vai a|vai al|vai alla|naviga|compila|salva|inserisci|aggiungi|modifica|cancella|elimina)\b/.test(m)) {
    return null;
  }
  if (/\b(ieri|domani|dopodomani|settimana|settimanale|mese|mensile|anno|annuale|scorsa|scorso|prossima|prossimo)\b/.test(m)) {
    return null;
  }
  if (/\b\d{1,2}[\/\-]\d{1,2}([\/\-]\d{2,4})?\b/.test(m)) return null;
  if (/\b(lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica)\b/.test(m) && !/\boggi\b/.test(m)) {
    return null;
  }
  if (/\b(chi|nomi|nome|elenco|elenca|dettaglio|dettagli)\b/.test(m)) return null;
  if (/\bquali\s+(lavori|operai|operaio)\b/.test(m)) return null;
  if (/\bvalid/.test(m)) return null;

  var parlaDiOggi = /\boggi\b/.test(m) || /\bgiornata di oggi\b/.test(m);
  if (!parlaDiOggi) return null;

  var wantsLavori = /\blavor/.test(m);
  var wantsOre = /\bore\b/.test(m);
  if (!wantsLavori && !wantsOre) return null;

  var countLike = /\b(quant[ie]|numero|risultano|risulta|ci sono|stato)\b/.test(m);
  if (!countLike) return null;

  return { wantsLavori: wantsLavori, wantsOre: wantsOre };
}

/**
 * @param {object|null|undefined} briefing
 * @returns {{ aperti: number, sospesi: number, completati: number, totale: number }}
 */
export function contaLavoriOggiDaBriefing(briefing) {
  var data = briefing || {};
  var aperti = Number(data.lavoriOggiAperti || 0);
  var sospesi = Number(data.lavoriOggiSospesi || 0);
  var completati = Number(data.lavoriOggiCompletati || 0);
  if (!Number.isFinite(aperti) || aperti < 0) aperti = 0;
  if (!Number.isFinite(sospesi) || sospesi < 0) sospesi = 0;
  if (!Number.isFinite(completati) || completati < 0) completati = 0;
  return {
    aperti: aperti,
    sospesi: sospesi,
    completati: completati,
    totale: aperti + sospesi + completati,
  };
}

/**
 * Ore della giornata: stesso giorno locale, senza le rifiutate, somma netta.
 * @param {Array<object>|null|undefined} righe
 * @param {string} giornoIso
 * @returns {number}
 */
export function sommaOreOggiNette(righe, giornoIso) {
  var giorno = String(giornoIso || '').trim();
  if (!giorno) return 0;
  var attive = (Array.isArray(righe) ? righe : []).filter(function (r) {
    if (!r || r.stato === 'rifiutate') return false;
    return chiaveGiornoOra(r.data) === giorno;
  });
  var ore = sommaOreNette(attive);
  if (!Number.isFinite(ore) || ore <= 0) return 0;
  return ore;
}

function formatOreItaliane(n) {
  var x = Number(n);
  if (!Number.isFinite(x) || x < 0) x = 0;
  var rounded = Math.round((x + Number.EPSILON) * 100) / 100;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-9) return String(Math.round(rounded));
  return String(rounded).replace('.', ',');
}

function joinPartiItaliane(list) {
  if (!list.length) return '';
  if (list.length === 1) return list[0];
  if (list.length === 2) return list[0] + ' e ' + list[1];
  return list.slice(0, -1).join(', ') + ' e ' + list[list.length - 1];
}

function fraseLavoriOggi(conteggio) {
  var c = conteggio || { aperti: 0, sospesi: 0, completati: 0, totale: 0 };
  var tot = Number(c.totale || 0);
  if (tot <= 0) return '0 lavori';
  var parti = [];
  if (c.aperti > 0) parti.push(c.aperti === 1 ? '1 aperto' : c.aperti + ' aperti');
  if (c.sospesi > 0) parti.push(c.sospesi === 1 ? '1 sospeso' : c.sospesi + ' sospesi');
  if (c.completati > 0) parti.push(c.completati === 1 ? '1 completato' : c.completati + ' completati');
  var testa = tot === 1 ? '1 lavoro' : tot + ' lavori';
  if (parti.length === 1 && tot === (c.aperti || c.sospesi || c.completati)) {
    if (c.aperti === tot) return tot === 1 ? '1 lavoro aperto' : tot + ' lavori aperti';
    if (c.sospesi === tot) return tot === 1 ? '1 lavoro sospeso' : tot + ' lavori sospesi';
    if (c.completati === tot) return tot === 1 ? '1 lavoro completato' : tot + ' lavori completati';
  }
  if (!parti.length) return testa;
  return testa + ' (' + joinPartiItaliane(parti) + ')';
}

function fraseOreOggi(ore) {
  var n = Number(ore);
  if (!Number.isFinite(n) || n < 0) n = 0;
  var txt = formatOreItaliane(n);
  if (n === 1) return '1 ora registrata';
  return txt + ' ore registrate';
}

function fraseOreDaValidare(n) {
  var x = Number(n);
  if (!Number.isFinite(x) || x <= 0) return '';
  if (x === 1) return ' C\'è ancora 1 lavoro con ore in attesa di validazione.';
  return ' Ci sono ancora ' + x + ' lavori con ore in attesa di validazione.';
}

/**
 * @param {{
 *   wantsLavori?: boolean,
 *   wantsOre?: boolean,
 *   lavori?: { aperti: number, sospesi: number, completati: number, totale: number },
 *   ore?: number|null,
 *   oreDaValidare?: number
 * }} opts
 * @returns {string}
 */
export function formatDashboardLavoriOreOggiReply(opts) {
  var o = opts || {};
  var wantsLavori = o.wantsLavori === true;
  var wantsOre = o.wantsOre === true;
  if (!wantsLavori && !wantsOre) return '';

  var lavori = o.lavori || { aperti: 0, sospesi: 0, completati: 0, totale: 0 };
  var totLav = Number(lavori.totale || 0);
  var ore = o.ore;
  var oreN = Number(ore);
  if (!Number.isFinite(oreN) || oreN < 0) oreN = 0;

  var corpo = '';
  if (wantsLavori && wantsOre) {
    if (totLav <= 0 && oreN <= 0) {
      corpo = 'Oggi non risultano lavori né ore registrate.';
    } else if (totLav <= 0) {
      corpo = 'Oggi non risultano lavori e risultano ' + fraseOreOggi(oreN) + '.';
    } else if (oreN <= 0) {
      corpo = 'Oggi risultano ' + fraseLavoriOggi(lavori) + ' e 0 ore registrate.';
    } else {
      corpo = 'Oggi risultano ' + fraseLavoriOggi(lavori) + ' e ' + fraseOreOggi(oreN) + '.';
    }
  } else if (wantsLavori) {
    if (totLav <= 0) corpo = 'Oggi non risultano lavori.';
    else corpo = 'Oggi risultano ' + fraseLavoriOggi(lavori) + '.';
  } else if (oreN <= 0) {
    corpo = 'Oggi non risultano ore registrate.';
  } else {
    corpo = 'Oggi risultano ' + fraseOreOggi(oreN) + '.';
  }

  if (wantsOre) corpo += fraseOreDaValidare(o.oreDaValidare);
  return corpo;
}

/**
 * Legge le ore di tutti i lavori del tenant, senza collection group e senza indice nuovo.
 * @param {string} tenantId
 * @param {{ db: object, collection: Function, getDocs: Function }} deps
 * @returns {Promise<Array<object>>}
 */
export async function leggiRigheOreOperaiTenant(tenantId, deps) {
  var d = deps || {};
  var db = d.db;
  var collection = d.collection;
  var getDocs = d.getDocs;
  if (!tenantId || !db || typeof collection !== 'function' || typeof getDocs !== 'function') {
    throw new Error('lettura ore non disponibile');
  }
  var lavoriSnap = await getDocs(collection(db, 'tenants', tenantId, 'lavori'));
  var lavoriDocs = (lavoriSnap && lavoriSnap.docs) ? lavoriSnap.docs : [];
  var blocchi = await Promise.all(lavoriDocs.map(async function (lavoroDoc) {
    var lavoroId = lavoroDoc && lavoroDoc.id ? String(lavoroDoc.id) : '';
    if (!lavoroId) return [];
    var oreSnap = await getDocs(collection(db, 'tenants', tenantId, 'lavori', lavoroId, 'oreOperai'));
    var oreDocs = (oreSnap && oreSnap.docs) ? oreSnap.docs : [];
    return oreDocs.map(function (oraDoc) {
      var data = oraDoc && typeof oraDoc.data === 'function' ? oraDoc.data() : {};
      return Object.assign({ id: oraDoc && oraDoc.id ? oraDoc.id : '' }, data || {});
    });
  }));
  var righe = [];
  blocchi.forEach(function (blocco) {
    (blocco || []).forEach(function (riga) { righe.push(riga); });
  });
  return righe;
}

async function resolveTenantIdDefault() {
  try {
    var mod = await import('../../services/tenant-service.js');
    if (mod.getCurrentTenantId) {
      var id = mod.getCurrentTenantId();
      if (id) return String(id);
    }
  } catch (_) { /* ignore */ }
  try {
    if (typeof window !== 'undefined' && window.currentTenantId) return String(window.currentTenantId);
  } catch (_) { /* ignore */ }
  return '';
}

async function loadFirebaseDepsDefault() {
  var fb = await import('../../services/firebase-service.js');
  return {
    db: typeof fb.getDb === 'function' ? fb.getDb() : null,
    collection: fb.collection,
    getDocs: fb.getDocs,
  };
}

/**
 * @param {string} text
 * @param {{
 *   isDashboard?: boolean,
 *   briefing?: object|null,
 *   tenantId?: string,
 *   now?: Date,
 *   leggiRigheOre?: Function
 * }} [opts]
 * @returns {Promise<{ handled: boolean, text?: string }>}
 */
export async function tryDashboardLavoriOreOggiReply(text, opts) {
  var o = opts || {};
  if (o.isDashboard !== true) return { handled: false };
  var parsed = tonyWantsDashboardLavoriOreOggi(text);
  if (!parsed) return { handled: false };

  var briefing = o.briefing;
  if (!briefing) return { handled: false };

  var lavori = contaLavoriOggiDaBriefing(briefing);
  var ore = null;
  if (parsed.wantsOre) {
    var tenantId = String(o.tenantId || '').trim();
    if (!tenantId) {
      try { tenantId = await resolveTenantIdDefault(); } catch (_) { tenantId = ''; }
    }
    if (!tenantId) return { handled: false };
    var giorno = oggiIsoLocale(o.now);
    try {
      var leggi = typeof o.leggiRigheOre === 'function'
        ? o.leggiRigheOre
        : async function (tid) {
          var deps = await loadFirebaseDepsDefault();
          return leggiRigheOreOperaiTenant(tid, deps);
        };
      var righe = await leggi(tenantId, giorno);
      ore = sommaOreOggiNette(righe, giorno);
    } catch (_) {
      return { handled: false };
    }
  }

  var reply = formatDashboardLavoriOreOggiReply({
    wantsLavori: parsed.wantsLavori,
    wantsOre: parsed.wantsOre,
    lavori: lavori,
    ore: ore,
    oreDaValidare: briefing.oreDaValidare,
  });
  if (!reply) return { handled: false };
  return { handled: true, text: reply };
}

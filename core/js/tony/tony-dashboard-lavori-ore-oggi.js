/**
 * Risposta locale: conteggio lavori e ore di oggi, da qualsiasi pagina.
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

function dataLavoroIso(val) {
  if (val == null || val === '') return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val.trim())) return val.trim().slice(0, 10);
  var d = null;
  if (val && typeof val.toDate === 'function') {
    try { d = val.toDate(); } catch (_) { d = null; }
  } else if (val instanceof Date) {
    d = val;
  } else {
    d = new Date(val);
  }
  if (!d || Number.isNaN(d.getTime())) return '';
  return oggiIsoLocale(d);
}

function parseDataEsplicitaOggi(msg, giornoIso) {
  var giorno = String(giornoIso || '');
  var iso = msg.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3] === giorno;
  var it = msg.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/);
  if (!it) return null;
  var dd = String(it[1]).padStart(2, '0');
  var mm = String(it[2]).padStart(2, '0');
  var yy = it[3] ? String(it[3]) : giorno.slice(0, 4);
  if (yy.length === 2) yy = '20' + yy;
  return yy + '-' + mm + '-' + dd === giorno;
}

/**
 * Domanda di conteggio su lavori e/o ore di oggi, da servire in locale su ogni pagina.
 * @param {string} text
 * @param {Date} [now]
 * @returns {{ wantsLavori: boolean, wantsOre: boolean, wantsValidate: boolean, wantsDaValidare: boolean }|null}
 */
export function tonyWantsDashboardLavoriOreOggi(text, now) {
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
  if (/\b(chi|nomi|nome|elenco|elenca|dettaglio|dettagli)\b/.test(m)) return null;
  if (/\bquali\s+(lavori|operai|operaio)\b/.test(m)) return null;

  var giorno = oggiIsoLocale(now);
  var dataOk = parseDataEsplicitaOggi(m, giorno);
  if (dataOk === false) return null;

  var parlaDiOggi = /\boggi\b/.test(m) || /\bgiornata di oggi\b/.test(m) || dataOk === true;
  if (!parlaDiOggi) return null;

  var wantsLavori = /\blavor/.test(m);
  var wantsOre = /\bore\b/.test(m);
  var wantsDaValidare = /\bda\s+valid/.test(m) || /\bin\s+attesa\s+di\s+valid/.test(m);
  var wantsValidate = /\bvalidat/.test(m);
  if (!wantsLavori && !wantsOre && !wantsValidate && !wantsDaValidare) return null;

  var countLike = /\b(quant[ie]|numero|risultano|risulta|ci sono|stato)\b/.test(m) || wantsValidate || wantsDaValidare;
  if (!countLike) return null;

  return {
    wantsLavori: wantsLavori,
    wantsOre: wantsOre || wantsValidate || wantsDaValidare,
    wantsValidate: wantsValidate,
    wantsDaValidare: wantsDaValidare,
  };
}

/**
 * @param {object|null|undefined} briefing
 * @returns {{ aperti: number, attivi: number, sospesi: number, completati: number, totale: number }}
 */
export function contaLavoriOggiDaBriefing(briefing) {
  var data = briefing || {};
  var aperti = Number(data.lavoriOggiAperti || data.attivi || 0);
  var sospesi = Number(data.lavoriOggiSospesi || data.sospesi || 0);
  var completati = Number(data.lavoriOggiCompletati || data.completati || 0);
  if (!Number.isFinite(aperti) || aperti < 0) aperti = 0;
  if (!Number.isFinite(sospesi) || sospesi < 0) sospesi = 0;
  if (!Number.isFinite(completati) || completati < 0) completati = 0;
  return {
    aperti: aperti,
    attivi: aperti,
    sospesi: sospesi,
    completati: completati,
    totale: aperti + sospesi + completati,
  };
}

/**
 * Stesso criterio della dashboard «Lavori di oggi».
 * @param {Array<object>|null|undefined} lavori
 * @param {string} giornoIso
 */
function tipoSospensioneLavoroClient(lav) {
  var stato = String((lav && lav.stato) || '').toLowerCase();
  var causa = String((lav && (lav.sospensioneCausa || lav.standbyCausa)) || '').toLowerCase();
  var sospesoLike = stato.indexOf('sospeso') === 0 || stato === 'in_standby' || stato === 'rinviato';
  if (!sospesoLike) return null;
  if (stato === 'in_standby' || stato === 'sospeso_per_assenza' || stato.indexOf('assenza') !== -1 || causa.indexOf('assenza') !== -1) {
    return 'assenza';
  }
  if (stato === 'rinviato' || stato === 'sospeso_maltempo' || causa.indexOf('maltempo') === 0) {
    return 'rinviato';
  }
  return 'sospeso';
}

export function contaLavoriOggiDaElenco(lavori, giornoIso) {
  var giorno = String(giornoIso || '').trim();
  var aperti = 0;
  var sospesi = 0;
  var sospesiSemplici = 0;
  var sospesiPerAssenza = 0;
  var rinviati = 0;
  var completati = 0;
  var sospesiAperti = { sospeso: 0, assenza: 0, rinviato: 0, totale: 0 };
  (Array.isArray(lavori) ? lavori : []).forEach(function (lav) {
    if (!lav) return;
    var stato = String(lav.stato || '').toLowerCase();
    var tipoSosp = tipoSospensioneLavoroClient(lav);
    if (tipoSosp) {
      sospesiAperti[tipoSosp] += 1;
      sospesiAperti.totale += 1;
    }
    var inizio = dataLavoroIso(lav.dataInizio);
    var fine = dataLavoroIso(lav.dataFine || lav.completatoIl || lav.approvatoIl);
    var stessoGiorno = !!(giorno && inizio === giorno);
    var chiusoOggi = !!(giorno && fine === giorno);
    if (!stessoGiorno && !chiusoOggi) return;
    if (stato === 'completato' || stato === 'completato_da_approvare') completati += 1;
    else if (tipoSosp === 'assenza') {
      sospesiPerAssenza += 1;
      sospesi += 1;
    } else if (tipoSosp === 'rinviato') {
      rinviati += 1;
      sospesi += 1;
    } else if (tipoSosp === 'sospeso') {
      sospesiSemplici += 1;
      sospesi += 1;
    } else if (stato !== 'annullato') aperti += 1;
  });
  return {
    aperti: aperti,
    attivi: aperti,
    sospesi: sospesi,
    sospesiSemplici: sospesiSemplici,
    sospesiPerAssenza: sospesiPerAssenza,
    rinviati: rinviati,
    completati: completati,
    totale: aperti + sospesi + completati,
    sospesiAperti: sospesiAperti,
  };
}

/**
 * Ore della giornata: stesso giorno locale, senza le rifiutate, somma netta.
 * @param {Array<object>|null|undefined} righe
 * @param {string} giornoIso
 * @returns {number}
 */
export function sommaOreOggiNette(righe, giornoIso) {
  return sommaOreOggiDettaglio(righe, giornoIso).totale;
}

/**
 * @param {Array<object>|null|undefined} righe
 * @param {string} giornoIso
 * @returns {{ validate: number, daValidare: number, totale: number }}
 */
export function sommaOreOggiDettaglio(righe, giornoIso) {
  var giorno = String(giornoIso || '').trim();
  var validate = 0;
  var daValidare = 0;
  (Array.isArray(righe) ? righe : []).forEach(function (r) {
    if (!r || r.stato === 'rifiutate') return;
    if (chiaveGiornoOra(r.data) !== giorno) return;
    var n = Number(r.oreNette);
    if (!Number.isFinite(n)) n = 0;
    if (r.stato === 'validate') validate += n;
    else daValidare += n;
  });
  function round(x) { return Math.round((x + Number.EPSILON) * 100) / 100; }
  validate = round(validate);
  daValidare = round(daValidare);
  return { validate: validate, daValidare: daValidare, totale: round(validate + daValidare) };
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
  var c = conteggio || { aperti: 0, attivi: 0, sospesi: 0, completati: 0, totale: 0 };
  var tot = Number(c.totale || 0);
  var aperti = Number(c.attivi != null ? c.attivi : c.aperti || 0);
  if (tot <= 0) return '0 lavori';
  var parti = [];
  if (aperti > 0) parti.push(aperti === 1 ? '1 attivo' : aperti + ' attivi');
  var semplici = Number(c.sospesiSemplici != null ? c.sospesiSemplici : 0);
  var assenza = Number(c.sospesiPerAssenza != null ? c.sospesiPerAssenza : 0);
  var rinviatiN = Number(c.rinviati != null ? c.rinviati : 0);
  if (semplici > 0) parti.push(semplici === 1 ? '1 sospeso' : semplici + ' sospesi');
  else if (!assenza && !rinviatiN && c.sospesi > 0) parti.push(c.sospesi === 1 ? '1 sospeso' : c.sospesi + ' sospesi');
  if (assenza > 0) parti.push(assenza === 1 ? '1 sospeso per assenza' : assenza + ' sospesi per assenza');
  if (rinviatiN > 0) parti.push(rinviatiN === 1 ? '1 rinviato' : rinviatiN + ' rinviati');
  if (c.completati > 0) parti.push(c.completati === 1 ? '1 completato' : c.completati + ' completati');
  var testa = tot === 1 ? '1 lavoro' : tot + ' lavori';
  if (parti.length === 1 && tot === (aperti || c.sospesi || c.completati)) {
    if (aperti === tot) return tot === 1 ? '1 lavoro attivo' : tot + ' lavori attivi';
    if (c.sospesi === tot) return tot === 1 ? '1 lavoro sospeso' : tot + ' lavori sospesi';
    if (c.completati === tot) return tot === 1 ? '1 lavoro completato' : tot + ' lavori completati';
  }
  if (!parti.length) return testa;
  return testa + ' (' + joinPartiItaliane(parti) + ')';
}

function fraseSospesiGiorniPrecedentiOggi(conteggio) {
  var c = conteggio || {};
  var apertiSosp = c.sospesiAperti || {};
  var extraAperti = Math.max(0, Number(apertiSosp.totale || 0) - Number(c.sospesi || 0));
  if (extraAperti <= 0) return '';
  return ' Restano aperti anche ' + extraAperti + (extraAperti === 1 ? ' lavoro sospeso' : ' lavori sospesi') + ' dei giorni precedenti.';
}

function fraseOreOggi(ore, opts) {
  var o = opts || {};
  var det = ore && typeof ore === 'object' ? ore : { validate: 0, daValidare: 0, totale: Number(ore) || 0 };
  if (det.totale == null) {
    det = { validate: 0, daValidare: 0, totale: Number(ore) || 0 };
  }
  var haSplit = det.validate != null || det.daValidare != null;
  if (o.wantsValidate && !o.wantsDaValidare) {
    var nv = Number(det.validate || 0);
    if (nv === 1) return '1 ora validata';
    return formatOreItaliane(nv) + ' ore validate';
  }
  if (o.wantsDaValidare && !o.wantsValidate) {
    var nd = Number(det.daValidare || 0);
    if (nd === 1) return '1 ora da validare';
    return formatOreItaliane(nd) + ' ore da validare';
  }
  if (o.wantsValidate && o.wantsDaValidare) {
    var nvBoth = Number(det.validate || 0);
    var ndBoth = Number(det.daValidare || 0);
    return formatOreItaliane(nvBoth) + (nvBoth === 1 ? ' ora validata' : ' ore validate') +
      ' e ' + formatOreItaliane(ndBoth) + (ndBoth === 1 ? ' ora da validare' : ' ore da validare');
  }
  var n = Number(det.totale || 0);
  if (!Number.isFinite(n) || n < 0) n = 0;
  var txt = formatOreItaliane(n);
  var base = n === 1 ? '1 ora registrata' : txt + ' ore registrate';
  if (n <= 0 || !haSplit) return base;
  return base + ' (' + formatOreItaliane(det.validate || 0) + ' validate e ' + formatOreItaliane(det.daValidare || 0) + ' da validare)';
}

/**
 * @param {{
 *   wantsLavori?: boolean,
 *   wantsOre?: boolean,
 *   wantsValidate?: boolean,
 *   wantsDaValidare?: boolean,
 *   lavori?: { aperti?: number, attivi?: number, sospesi: number, completati: number, totale: number },
 *   ore?: number|object|null
 * }} opts
 * @returns {string}
 */
export function formatDashboardLavoriOreOggiReply(opts) {
  var o = opts || {};
  var wantsLavori = o.wantsLavori === true;
  var wantsOre = o.wantsOre === true;
  if (!wantsLavori && !wantsOre) return '';

  var lavori = o.lavori || { aperti: 0, attivi: 0, sospesi: 0, completati: 0, totale: 0 };
  var totLav = Number(lavori.totale || 0);
  var oreDet = o.ore && typeof o.ore === 'object'
    ? o.ore
    : { validate: 0, daValidare: 0, totale: Number(o.ore) || 0 };
  if (typeof o.ore === 'number') {
    oreDet = { validate: null, daValidare: null, totale: o.ore };
  }
  var oreN = Number(oreDet.totale || 0);
  if (!Number.isFinite(oreN) || oreN < 0) oreN = 0;

  var corpo = '';
  if (wantsLavori && wantsOre) {
    if (totLav <= 0 && oreN <= 0) {
      corpo = 'Oggi non risultano lavori né ore registrate.';
    } else if (totLav <= 0) {
      corpo = 'Oggi non risultano lavori e risultano ' + fraseOreOggi(oreDet, o) + '.';
    } else if (oreN <= 0) {
      corpo = 'Oggi risultano ' + fraseLavoriOggi(lavori) + ' e 0 ore registrate.';
    } else {
      corpo = 'Oggi risultano ' + fraseLavoriOggi(lavori) + ' e ' + fraseOreOggi(oreDet, o) + '.';
    }
  } else if (wantsLavori) {
    if (totLav <= 0) corpo = 'Oggi non risultano lavori.';
    else corpo = 'Oggi risultano ' + fraseLavoriOggi(lavori) + '.';
  } else if (o.wantsValidate && !o.wantsDaValidare) {
    if (Number(oreDet.validate || 0) <= 0) corpo = 'Oggi non risultano ore validate.';
    else corpo = 'Oggi risultano ' + fraseOreOggi(oreDet, o) + '.';
  } else if (o.wantsDaValidare && !o.wantsValidate) {
    if (Number(oreDet.daValidare || 0) <= 0) corpo = 'Oggi non risultano ore da validare.';
    else corpo = 'Oggi risultano ' + fraseOreOggi(oreDet, o) + '.';
  } else if (oreN <= 0) {
    corpo = 'Oggi non risultano ore registrate.';
  } else {
    corpo = 'Oggi risultano ' + fraseOreOggi(oreDet, o) + '.';
  }
  if (wantsLavori) corpo = (corpo + fraseSospesiGiorniPrecedentiOggi(lavori)).trim();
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

export async function leggiLavoriTenant(tenantId, deps) {
  var d = deps || {};
  var db = d.db;
  var collection = d.collection;
  var getDocs = d.getDocs;
  if (!tenantId || !db || typeof collection !== 'function' || typeof getDocs !== 'function') {
    throw new Error('lettura lavori non disponibile');
  }
  var lavoriSnap = await getDocs(collection(db, 'tenants', tenantId, 'lavori'));
  var lavoriDocs = (lavoriSnap && lavoriSnap.docs) ? lavoriSnap.docs : [];
  return lavoriDocs.map(function (lavoroDoc) {
    var data = lavoroDoc && typeof lavoroDoc.data === 'function' ? lavoroDoc.data() : {};
    return Object.assign({ id: lavoroDoc && lavoroDoc.id ? lavoroDoc.id : '' }, data || {});
  });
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
 *   leggiRigheOre?: Function,
 *   leggiLavori?: Function
 * }} [opts]
 * @returns {Promise<{ handled: boolean, text?: string }>}
 */
export async function tryDashboardLavoriOreOggiReply(text, opts) {
  var o = opts || {};
  var parsed = tonyWantsDashboardLavoriOreOggi(text, o.now);
  if (!parsed) return { handled: false };

  var giorno = oggiIsoLocale(o.now);
  var briefingHaLavori = !!(o.briefing && (
    o.briefing.lavoriOggiAperti != null ||
    o.briefing.lavoriOggiSospesi != null ||
    o.briefing.lavoriOggiCompletati != null
  ));
  var lavori = null;
  if (parsed.wantsLavori) {
    if (typeof o.leggiLavori === 'function' || !briefingHaLavori) {
      var tenantIdLav = String(o.tenantId || '').trim();
      if (!tenantIdLav) {
        try { tenantIdLav = await resolveTenantIdDefault(); } catch (_) { tenantIdLav = ''; }
      }
      if (tenantIdLav) {
        try {
          var leggiLav = typeof o.leggiLavori === 'function'
            ? o.leggiLavori
            : async function (tid) {
              var deps = await loadFirebaseDepsDefault();
              return leggiLavoriTenant(tid, deps);
            };
          lavori = contaLavoriOggiDaElenco(await leggiLav(tenantIdLav, giorno), giorno);
        } catch (_) {
          lavori = null;
        }
      }
    }
    if (!lavori && briefingHaLavori) lavori = contaLavoriOggiDaBriefing(o.briefing);
    if (!lavori) return { handled: false };
  }

  var ore = null;
  if (parsed.wantsOre) {
    var tenantId = String(o.tenantId || '').trim();
    if (!tenantId) {
      try { tenantId = await resolveTenantIdDefault(); } catch (_) { tenantId = ''; }
    }
    if (!tenantId) return { handled: false };
    try {
      var leggi = typeof o.leggiRigheOre === 'function'
        ? o.leggiRigheOre
        : async function (tid) {
          var deps = await loadFirebaseDepsDefault();
          return leggiRigheOreOperaiTenant(tid, deps);
        };
      var righe = await leggi(tenantId, giorno);
      ore = sommaOreOggiDettaglio(righe, giorno);
    } catch (_) {
      return { handled: false };
    }
  }

  var reply = formatDashboardLavoriOreOggiReply({
    wantsLavori: parsed.wantsLavori,
    wantsOre: parsed.wantsOre,
    wantsValidate: parsed.wantsValidate,
    wantsDaValidare: parsed.wantsDaValidare,
    lavori: lavori,
    ore: ore,
  });
  if (!reply) return { handled: false };
  return { handled: true, text: reply };
}

export { sommaOreNette };

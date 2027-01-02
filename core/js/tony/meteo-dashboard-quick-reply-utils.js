/** Pure helpers — testabili senza Firebase. */

import { isTonyMainDashboardPath } from './engine.js';
import {
  filtroStatoGuastiDaMessaggio,
  tonyDashboardPuoRispondereGuastiInLocale,
} from '../../../shared/js/filtro-guasti-tony.js';
import { formatDashboardGuastiReply } from '../dashboard-tony-briefing-text.js';

export function normalizeMeteoMsg(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function isDashboardPeopleOrWorkQuestion(normalized) {
  var m = String(normalized || '');
  if (!m) return false;
  // Stemmi del brief: «potatura», «lavori», «liberi» non sono parole intere uguali allo stem.
  return /\b(chi|operai|operaio|lavor|squadra|liber|spostabil|sostitu|potat|arat|vendemm|trinciat|raccolt|tratt|semin|concim|diserb|guast)/.test(m);
}

export function isDashboardMeteoQuestion(text) {
  var m = normalizeMeteoMsg(text);
  if (!m) return false;
  // «portami al meteo» è navigazione, non una domanda sulle previsioni.
  if (isTonyMeteoModuleNavRequest(text)) return false;
  if (/\b(registrami|registra|registrare|segnami|segna|segno)\b/.test(m) && /\b(trattament|concimaz|lavoro|attivita)\w*/.test(m)) {
    return false;
  }
  if (isDashboardPeopleOrWorkQuestion(m)) return false;
  if (/\b(meteo|tempo|pioggia|piove|piovera|prevision|vento|temperatur|umidit|nuvol|sole|cielo)\b/.test(m)) {
    return true;
  }
  if (/\b(domani|oggi|dopodomani)\b/.test(m) && /\b(com|c'e|che|fa|previst)\b/.test(m)) {
    return true;
  }
  return false;
}

/**
 * Risposta meteo locale solo con Tony Avanzato confermato attivo: con Tony Guida la domanda va al server,
 * così «oggi» e «martedì prossimo» ricevono la stessa risposta.
 * @param {{ isDashboard?: boolean, isMeteoQuestion?: boolean, tonyAdvancedActive?: boolean }} state
 * @returns {boolean}
 */
export function shouldUseDashboardMeteoQuickReply(state) {
  var s = state || {};
  return s.tonyAdvancedActive === true && s.isDashboard === true && s.isMeteoQuestion === true;
}

/**
 * «Apri / portami / torna al meteo» → pagina modulo, non forecast parlato.
 * @param {string} text
 * @returns {boolean}
 */
export function isTonyMeteoModuleNavRequest(text) {
  var m = normalizeMeteoMsg(text);
  if (!m) return false;
  if (!/\b(apri|portami|riportami|torna|vai\s+a|vai\s+al|vai\s+alla|vai\s+alle|vai\s+ai|mandami|mostrami\s+la\s+pagina|naviga)\b/i.test(m)) {
    return false;
  }
  if (/\b(modulo\s+meteo|pagina\s+meteo|previsioni?\s+meteo)\b/i.test(m)) return true;
  if (/\bmeteo\b/i.test(m)) return true;
  if (/\bprevisioni?\b/i.test(m) && !/\b(pioggia|vento|temperatur|umidit|domani|oggi|dopodomani)\b/i.test(m)) {
    return true;
  }
  return false;
}

export function isTonyDashboardPagePath(windowRef) {
  try {
    var w = windowRef || (typeof window !== 'undefined' ? window : null);
    var p = w && w.location && w.location.pathname ? String(w.location.pathname) : '';
    return isTonyMainDashboardPath(p);
  } catch (_) {
    return false;
  }
}

export function wantsMeteoDomani(text) {
  return /\bdomani\b/.test(normalizeMeteoMsg(text));
}

export function wantsMeteoOggi(text) {
  return /\boggi\b/.test(normalizeMeteoMsg(text));
}

function normalizeDashboardIntentMsg(text) {
  return normalizeMeteoMsg(text)
    .replace(/[''`´’]/g, '')
    .replace(/[?!.,;:]+/g, ' ')
    .replace(/([a-z])-([a-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

function tonyDomandaScorteMagazzino(normalized) {
  var m = String(normalized || '');
  if (!m) return false;
  return /\b(sotto scorta|sotto zero|giacenz\w* negativ\w*|scort\w* negativ\w*|esaurit\w*)\b/.test(m);
}

function tonyDomandaLavoriOrePeriodoNonOggi(normalized) {
  var m = String(normalized || '');
  if (!m) return false;
  if (!/\blavor/.test(m) && !/\bore\b/.test(m)) return false;
  return /\b(ieri|altro ieri|avantieri|settimana|settimanale|mese scorso|mese passato|questo mese|ultimi|dal|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b/.test(m);
}

/**
 * Domande di magazzino su un prodotto, una categoria o una scorta specifica.
 * Restano fuori dal riepilogo locale: vanno al backend / giacenze.
 * @param {string} normalized
 * @returns {boolean}
 */
export function tonyDomandaMagazzinoSpecifica(normalized) {
  var m = String(normalized || '');
  if (!m) return false;
  if (/\bquant[oaie]\b/.test(m)) return true;
  if (/\b(giacenz|scort|sotto\s*scorta|sotto\s*zero|negativ|esaurit|finit|rimast|riman|resta|rimasto)\b/.test(m)) return true;
  if (/\b(carburant|gasolio|benzina|diesel|concim|fertilizz|fitofarmac|sement|ricamb)\b/.test(m)) return true;
  if (/\bprodott/.test(m) && !/\b(come siamo|situazione|panoramica|riepilogo)\b/.test(m)) return true;
  return false;
}

function tonyIsDashboardRiassuntoConfirm(normalized) {
  var m = String(normalized || '').trim();
  if (!m) return false;
  if (/^(si|ok|okay|certo|va bene|daccordo|perfetto|procedi)$/.test(m)) return true;
  return /^(si|ok|okay|certo|va bene|daccordo|perfetto|procedi)(\s+(grazie|a posto|va bene|va bene cosi|cosi|prego|dai))+$/.test(m);
}

export function tonyWantsDashboardRiassunto(text, opts) {
  opts = opts || {};
  var m = normalizeDashboardIntentMsg(text);
  if (!m) return false;
  if (tonyWantsDashboardArea(text)) return false;
  if (/\b(fammi|dammi|fai|voglio|dimmi|facci)\s+(un\s+)?(riassunto|riepilogo)\b/.test(m)) return true;
  if (/\b(riassunto|riepilogo|briefing|punto della situazione)\b/.test(m)) return true;
  if (/\b(riassunto|riepilogo)\s+(dettagliato|completo)\b/.test(m)) return true;
  if (/\b(elencami tutto|dimmi tutto|quali sono i problemi|cosa c.?e di nuovo)\b/.test(m)) return true;
  if (/\bcosa (dobbiamo|devo) controllare\b/.test(m)) return true;
  if (/\bcosa devo fare( oggi)?\b/.test(m)) return true;
  if (/\bsituazione\b/.test(m)) return true;
  if (opts.allowShortConfirm && tonyIsDashboardRiassuntoConfirm(m)) return true;
  return false;
}

/**
 * Domanda breve su una sola area del riepilogo. I comandi di navigazione restano fuori.
 * @param {string} text
 * @returns {'magazzino'|'ore'|'lavori'|'scadenze'|'guasti'|'affitti'|'meteo'|'assenze'|'vigneto'|'frutteto'|null}
 */
export function tonyWantsDashboardArea(text) {
  var raw = String(text || '');
  var m = normalizeDashboardIntentMsg(raw);
  if (!m) return null;
  if (/\b(apri|portami|riportami|vai a|vai al|vai alla|vai alle|vai ai|naviga|crea|nuovo|compila|segna|programmare|pianifica)\b/.test(m)) {
    return null;
  }
  // Domande su chi lavora / chi è libero / chi sistema un guasto: vanno a Tony, non al riepilogo dashboard.
  if (/\b(liber|spostabil|sostitu|operai|chi lavora|chi c e|a potar|trattorist)\b/.test(m)) {
    return null;
  }
  if (/\bguast/.test(m) && /\b(chi|qualcuno|liber|risolver|riparar|sistemare)\b/.test(m)) {
    return null;
  }
  if (/\blavor/.test(m) && /\b(oggi|domani|dopodomani|ieri|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|\d{1,2})\b/.test(m)) {
    return null;
  }
  if (tonyDomandaLavoriOrePeriodoNonOggi(m)) return null;
  // Lavori aperti / assegnati / sospesi: il riepilogo locale di oggi non basta, va al backend.
  if (
    /\blavor/.test(m) &&
    /\b(apert[oaie]?|in attesa|da fare|assegnat[oaie]?|sospes[oaie]?|rinviat[oaie]?|da approvare)\b/.test(m) &&
    !/\boggi\b/.test(m)
  ) {
    return null;
  }
  var words = m.split(' ').filter(Boolean);
  if (words.length > 12) return null;
  var looksLikeInfo =
    /\?/.test(raw) ||
    /\b(cosa|dimmi|parlami|come|che|quali|e le|e i|e gli|com e)\b/.test(m) ||
    /^(magazzino|ore|lavori|scadenze|guasti|affitti|meteo|assenze|vigneto|frutteto)$/.test(m);
  if (!looksLikeInfo) return null;

  var hits = [];
  if (/\bmagazzin/.test(m) && !tonyDomandaMagazzinoSpecifica(m)) hits.push('magazzino');
  else if (tonyDomandaScorteMagazzino(m)) hits.push('magazzino');
  if (/\b(ore da validare|validazione ore|le ore|delle ore)\b/.test(m) || /^(e )?le ore$/.test(m) || /\bore\b/.test(m) && /\b(valid|da fare|come|dimmi|cosa)\b/.test(m)) {
    hits.push('ore');
  }
  if (/\blavor/.test(m) && !/\bore\b/.test(m)) hits.push('lavori');
  if (/\bscaden/.test(m)) hits.push('scadenze');
  if (/\bguast/.test(m)) {
    var statoGuasti = filtroStatoGuastiDaMessaggio(raw);
    if (statoGuasti === 'risolti' || statoGuasti === 'tutti') return null;
    hits.push('guasti');
  }
  if (/\baffitt/.test(m)) hits.push('affitti');
  if (/\bmeteo\b/.test(m) && !/\b(apri|portami)\b/.test(m)) hits.push('meteo');
  if (/\bassenz/.test(m)) hits.push('assenze');
  if (/\bvignet/.test(m)) hits.push('vigneto');
  if (/\bfruttet/.test(m)) hits.push('frutteto');
  if (hits.length !== 1) return null;
  if (hits[0] === 'magazzino' && tonyDomandaMagazzinoSpecifica(m)) return null;
  return hits[0];
}

/**
 * Area del riepilogo da servire in locale. Il meteo solo con Tony Avanzato confermato attivo:
 * con Tony Guida la domanda va al server, come tutte le altre domande meteo.
 * @param {string|null} area - esito di tonyWantsDashboardArea
 * @param {{ tonyAdvancedActive?: boolean }} [opts]
 * @returns {string|null}
 */
export function tonyResolveDashboardAreaReply(area, opts) {
  if (!area) return null;
  var o = opts || {};
  if (area === 'meteo' && o.tonyAdvancedActive !== true) return null;
  if (area === 'guasti' && o.message && !tonyDashboardPuoRispondereGuastiInLocale(o.message, o.briefing)) {
    return null;
  }
  return area;
}

function briefingHasMagazzino(data) {
  var mods = Array.isArray(data && data.availableModules) ? data.availableModules : [];
  return data && (data.hasMagazzino === true || (data.hasMagazzino == null && mods.indexOf('magazzino') >= 0));
}

function briefingHasParco(data) {
  var mods = Array.isArray(data && data.availableModules) ? data.availableModules : [];
  return data && (data.hasParcoMacchine === true || (data.hasParcoMacchine == null && mods.indexOf('parcoMacchine') >= 0));
}

function briefingHasManodopera(data) {
  var mods = Array.isArray(data && data.availableModules) ? data.availableModules : [];
  return data && (data.hasManodopera === true || (data.hasManodopera == null && mods.indexOf('manodopera') >= 0));
}

function salutoRiassuntoPerOra(now) {
  var d = now instanceof Date ? now : new Date();
  var h = d.getHours();
  if (h >= 5 && h < 12) return 'Buongiorno';
  if (h >= 12 && h < 18) return 'Buon pomeriggio';
  return 'Buonasera';
}

function joinAreeFamiliari(list) {
  if (!list.length) return '';
  if (list.length === 1) return list[0];
  if (list.length === 2) return list[0] + ' e ' + list[1];
  return list.slice(0, -1).join(', ') + ' e ' + list[list.length - 1];
}

function conteggioAssenzeBriefing(data) {
  if (!data) return null;
  if (data.assenzeImpreviste != null && data.assenzeImpreviste !== '') {
    var n = Number(data.assenzeImpreviste);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Riepilogo breve: solo aree da controllare e urgenze, numeri solo per i guasti.
 * @param {object|null|undefined} briefing
 * @param {{ now?: Date }} [opts]
 * @returns {string}
 */
export function buildDashboardRiassuntoBreve(briefing, opts) {
  opts = opts || {};
  var greeting = salutoRiassuntoPerOra(opts.now);
  var invite = ' Se vuoi, chiedimi il dettaglio di tutto o di una sola cosa.';
  if (!briefing) {
    return greeting + ', oggi è tutto in ordine.' + invite;
  }

  var aree = [];
  var hasMag = briefingHasMagazzino(briefing);
  var hasParco = briefingHasParco(briefing);
  var hasMan = briefingHasManodopera(briefing);
  var magN =
    (hasMag ? Number(briefing.sottoScorta || 0) : 0) +
    (hasMag ? Number(briefing.prodottiDaCompletare || 0) : 0) +
    (hasMag ? Number(briefing.prezziInAttesa || 0) : 0);
  if (magN > 0) aree.push('qualcosa in magazzino');
  if (hasMan && Number(briefing.oreDaValidare || 0) > 0) aree.push('ore da validare');
  var lavoriN =
    (hasMan ? Number(briefing.lavoriDaApprovare || 0) : 0) +
    (hasMan ? Number(briefing.lavoriSospesiDaRiprendere || 0) : 0) +
    (hasMan ? Number(briefing.lavoriDaPianificare || 0) : 0);
  if (lavoriN > 0) aree.push('lavori da sistemare');
  if (hasParco && Number(briefing.scadenzeUrgenti || 0) > 0) aree.push('scadenze dei mezzi');
  if (Number(briefing.affittiUrgenti || 0) > 0) aree.push('affitti in scadenza');
  if (Number(briefing.meteoConsigliCount || 0) > 0) aree.push('un avviso sul meteo');
  var assenze = conteggioAssenzeBriefing(briefing);
  if (assenze != null && assenze > 0) {
    aree.push(assenze === 1 ? 'un\'assenza imprevista' : assenze + ' assenze impreviste');
  }
  if (briefing.vignetoSegnalazioni != null && Number(briefing.vignetoSegnalazioni) > 0) {
    aree.push('qualcosa nel vigneto');
  }
  if (briefing.fruttetoSegnalazioni != null && Number(briefing.fruttetoSegnalazioni) > 0) {
    aree.push('qualcosa nel frutteto');
  }

  var guasti = hasParco ? Number(briefing.guastiAperti || 0) : 0;
  var guastiTxt = '';
  if (guasti === 1) guastiTxt = 'c\'è 1 guasto da risolvere';
  else if (guasti > 1) guastiTxt = 'ci sono ' + guasti + ' guasti da risolvere';

  if (!aree.length && !guastiTxt) {
    return greeting + ', oggi è tutto in ordine.' + invite;
  }
  if (!aree.length) {
    return greeting + ', ' + guastiTxt + '.' + invite;
  }
  var corpo =
    aree.length === 1 && !guastiTxt
      ? 'c\'è da controllare oggi: ' + aree[0]
      : 'ci sono diverse cose da controllare oggi: ' + joinAreeFamiliari(aree);
  if (guastiTxt) corpo += '; inoltre ' + guastiTxt;
  return greeting + ', ' + corpo + '.' + invite;
}

/**
 * Dettaglio di una sola area del briefing.
 * @param {object|null|undefined} briefing
 * @param {string} area
 * @param {string} [message]
 * @returns {string}
 */
export function buildDashboardAreaText(briefing, area, message) {
  var data = briefing || {};
  var a = String(area || '');
  if (a === 'magazzino') {
    if (!briefingHasMagazzino(data)) return 'In magazzino oggi è tutto a posto.';
    var s = Number(data.sottoScorta || 0);
    var p = Number(data.prodottiDaCompletare || 0);
    var pz = Number(data.prezziInAttesa || 0);
    if (s + p + pz <= 0) return 'In magazzino oggi è tutto a posto.';
    var magParts = [];
    var st = data.summarySottoScorta ? String(data.summarySottoScorta).trim() : '';
    if (st) magParts.push(st);
    else if (s > 0) magParts.push(s === 1 ? 'C\'è 1 prodotto sotto scorta' : 'Ci sono ' + s + ' prodotti sotto scorta');
    if (p > 0) magParts.push(p === 1 ? '1 prodotto da completare in anagrafica' : p + ' prodotti da completare in anagrafica');
    if (pz > 0) {
      magParts.push(
        pz === 1
          ? '1 entrata ancora senza prezzo (bolla in attesa di fattura)'
          : pz + ' entrate ancora senza prezzo (bolle in attesa di fattura)'
      );
    }
    var magCleaned = magParts
      .map(function (p) { return String(p || '').replace(/\.+$/g, '').trim(); })
      .filter(Boolean);
    return magCleaned.join('. ') + '.';
  }
  if (a === 'ore') {
    var ore = briefingHasManodopera(data) ? Number(data.oreDaValidare || 0) : 0;
    if (ore <= 0) return 'Sulle ore oggi è tutto a posto.';
    return ore === 1 ? 'C\'è 1 lavoro con ore da validare.' : 'Ci sono ' + ore + ' lavori con ore da validare.';
  }
  if (a === 'lavori') {
    if (!briefingHasManodopera(data)) return 'Sui lavori oggi è tutto a posto.';
    var lavParts = [];
    var appr = Number(data.lavoriDaApprovare || 0);
    var sosp = Number(data.lavoriSospesiDaRiprendere || 0);
    var pian = Number(data.lavoriDaPianificare || 0);
    var corso = Number(data.lavoriInCorso || 0);
    var oggiAperti = Number(data.lavoriOggiAperti || 0);
    var oggiSospesi = Number(data.lavoriOggiSospesi || 0);
    var oggiCompletati = Number(data.lavoriOggiCompletati || 0);
    var oggiTot = oggiAperti + oggiSospesi + oggiCompletati;
    if (oggiTot > 0) {
      var apertiSospesi = oggiAperti + oggiSospesi;
      lavParts.push(
        oggiTot + (oggiTot === 1 ? ' lavoro oggi' : ' lavori oggi') + ': ' +
        apertiSospesi + ' aperti/sospesi e ' + oggiCompletati + (oggiCompletati === 1 ? ' completato' : ' completati')
      );
    }
    if (appr > 0) lavParts.push(appr === 1 ? '1 lavoro da approvare' : appr + ' lavori da approvare');
    if (sosp > 0) lavParts.push(sosp === 1 ? '1 lavoro sospeso da riprendere' : sosp + ' lavori sospesi da riprendere');
    if (pian > 0) lavParts.push(pian === 1 ? '1 lavoro da pianificare' : pian + ' lavori da pianificare');
    if (corso > 0) lavParts.push(corso === 1 ? '1 lavoro in corso' : corso + ' lavori in corso');
    if (!lavParts.length) return 'Sui lavori oggi è tutto a posto.';
    return lavParts.join('. ') + '.';
  }
  if (a === 'scadenze') {
    var scN = briefingHasParco(data) ? Number(data.scadenzeUrgenti || 0) : 0;
    if (scN <= 0) return 'Sulle scadenze dei mezzi oggi è tutto a posto.';
    var sc = data.summaryScadenze ? String(data.summaryScadenze).trim() : '';
    return sc || (scN === 1 ? 'C\'è 1 scadenza dei mezzi da controllare.' : 'Ci sono ' + scN + ' scadenze dei mezzi da controllare.');
  }
  if (a === 'guasti') {
    if (!briefingHasParco(data)) return 'Sui guasti oggi è tutto a posto.';
    return formatDashboardGuastiReply(data, message);
  }
  if (a === 'affitti') {
    var af = Number(data.affittiUrgenti || 0);
    if (af <= 0) return 'Sugli affitti oggi è tutto a posto.';
    return af === 1 ? 'C\'è 1 affitto in scadenza.' : 'Ci sono ' + af + ' affitti in scadenza.';
  }
  if (a === 'meteo') {
    var chunks = [];
    if (data.meteo && data.meteo.weatherSummary) chunks.push(String(data.meteo.weatherSummary).trim());
    if (data.meteo && data.meteo.proactiveText) chunks.push(String(data.meteo.proactiveText).trim());
    if (Number(data.meteoConsigliCount || 0) > 0 && data.meteo && Array.isArray(data.meteo.consigli)) {
      data.meteo.consigli.slice(0, 3).forEach(function (c) {
        if (c && c.motivo) chunks.push(String(c.motivo).trim());
      });
    }
    var meteoTxt = chunks.filter(Boolean).join(' ');
    return meteoTxt || 'Sul meteo oggi non ho un avviso particolare.';
  }
  if (a === 'assenze') {
    var ass = conteggioAssenzeBriefing(data);
    if (ass == null) return 'Sulle assenze in questo riepilogo non ho un conteggio aggiornato.';
    if (ass <= 0) return 'Sulle assenze oggi è tutto a posto.';
    return ass === 1 ? 'C\'è un\'assenza imprevista da gestire.' : 'Ci sono ' + ass + ' assenze impreviste da gestire.';
  }
  if (a === 'vigneto') {
    if (data.vignetoSegnalazioni == null) return 'Sul vigneto in questo riepilogo non ho un conteggio aggiornato.';
    var vg = Number(data.vignetoSegnalazioni || 0);
    if (vg <= 0) return 'Nel vigneto oggi è tutto a posto.';
    return vg === 1 ? 'Nel vigneto c\'è 1 segnalazione aperta.' : 'Nel vigneto ci sono ' + vg + ' segnalazioni aperte.';
  }
  if (a === 'frutteto') {
    if (data.fruttetoSegnalazioni == null) return 'Sul frutteto in questo riepilogo non ho un conteggio aggiornato.';
    var fg = Number(data.fruttetoSegnalazioni || 0);
    if (fg <= 0) return 'Nel frutteto oggi è tutto a posto.';
    return fg === 1 ? 'Nel frutteto c\'è 1 segnalazione aperta.' : 'Nel frutteto ci sono ' + fg + ' segnalazioni aperte.';
  }
  return 'Non ho un dettaglio per questa cosa.';
}

/**
 * Testo riassunto dashboard: criticità operative + meteo (previsioni + alert proattivi).
 * @param {object|null|undefined} briefing - window.tonyGlobalBriefing
 * @param {string} opsText - output formatFriendlyBriefing
 */
export function buildDashboardRiassuntoText(briefing, opsText) {
  var chunks = [];
  var ops = String(opsText || '').trim();
  if (ops) chunks.push(ops);
  var opsHasMeteo = /meteo\s*:/i.test(ops);
  if (!opsHasMeteo && briefing && briefing.meteo) {
    var ws = briefing.meteo.weatherSummary ? String(briefing.meteo.weatherSummary).trim() : '';
    var pt = briefing.meteo.proactiveText ? String(briefing.meteo.proactiveText).trim() : '';
    if (ws) chunks.push(ws);
    else if (pt) chunks.push(pt);
  }
  return chunks.join(' ') || ops || 'Non ho dati aggiornati al momento.';
}

/**
 * Testo ops per RIASSUNTO dashboard: preferisce summary dettagliate (nomi prodotti/guasti/scadenze).
 * @param {object|null|undefined} data - window.tonyGlobalBriefing
 * @returns {string}
 */
export function formatDashboardOpsBriefingText(data) {
  if (!data) return 'Non ho dati aggiornati al momento.';

  var mods = Array.isArray(data.availableModules) ? data.availableModules : [];
  var hasMagazzino =
    data.hasMagazzino === true ||
    (data.hasMagazzino == null && mods.indexOf('magazzino') >= 0);
  var hasParcoMacchine =
    data.hasParcoMacchine === true ||
    (data.hasParcoMacchine == null && mods.indexOf('parcoMacchine') >= 0);
  var hasManodopera =
    data.hasManodopera === true ||
    (data.hasManodopera == null && mods.indexOf('manodopera') >= 0);

  var s = hasMagazzino ? Number(data.sottoScorta || 0) : 0;
  var prodottiInc = hasMagazzino ? Number(data.prodottiDaCompletare || 0) : 0;
  var prezziAtt = hasMagazzino ? Number(data.prezziInAttesa || 0) : 0;
  var ore = hasManodopera ? Number(data.oreDaValidare || 0) : 0;
  var inCorso = hasManodopera ? Number(data.lavoriInCorso || 0) : 0;
  var daPian = hasManodopera ? Number(data.lavoriDaPianificare || 0) : 0;
  var y = hasParcoMacchine ? Number(data.scadenzeUrgenti || 0) : 0;
  var z = hasParcoMacchine ? Number(data.guastiAperti || 0) : 0;

  var meteoParts = [];
  if (data.meteo && Array.isArray(data.meteo.consigli) && data.meteo.consigli.length) {
    var seenMotivo = {};
    var oggiMotivo = '';
    var domaniMotivo = '';
    var altriMotivi = [];
    data.meteo.consigli.forEach(function (c) {
      var motivo = c && c.motivo ? String(c.motivo).trim() : '';
      if (!motivo) return;
      var key = motivo.toLowerCase();
      if (seenMotivo[key]) return;
      seenMotivo[key] = true;
      if (/^oggi\b/i.test(motivo)) {
        if (!oggiMotivo) oggiMotivo = motivo;
        return;
      }
      if (/^domani\b/i.test(motivo)) {
        if (!domaniMotivo) domaniMotivo = motivo;
        return;
      }
      altriMotivi.push(motivo);
    });
    if (oggiMotivo) meteoParts.push(oggiMotivo);
    if (domaniMotivo) meteoParts.push(domaniMotivo);
    if (!oggiMotivo && !domaniMotivo) {
      meteoParts = altriMotivi.slice(0, 2);
    }
  }

  var parts = [];

  if (hasManodopera && ore > 0) {
    parts.push(
      ore === 1
        ? 'C\'è 1 lavoro con ore da validare'
        : 'Ci sono ' + ore + ' lavori con ore da validare'
    );
  }

  var oggiApertiOps = Number(data.lavoriOggiAperti || 0);
  var oggiSospesiOps = Number(data.lavoriOggiSospesi || 0);
  var oggiCompletatiOps = Number(data.lavoriOggiCompletati || 0);
  var oggiTotOps = oggiApertiOps + oggiSospesiOps + oggiCompletatiOps;
  if (hasManodopera && oggiTotOps > 0) {
    parts.push(
      oggiTotOps + (oggiTotOps === 1 ? ' lavoro oggi' : ' lavori oggi') + ': ' +
      (oggiApertiOps + oggiSospesiOps) + ' aperti/sospesi e ' +
      oggiCompletatiOps + (oggiCompletatiOps === 1 ? ' completato' : ' completati')
    );
  }

  if (hasManodopera && inCorso > 0) {
    parts.push(
      inCorso === 1 ? '1 lavoro in corso' : inCorso + ' lavori in corso'
    );
  }

  if (hasManodopera && daPian > 0) {
    parts.push(
      daPian === 1 ? '1 lavoro da pianificare' : daPian + ' lavori da pianificare'
    );
  }

  if (hasManodopera && inCorso <= 0 && daPian <= 0) {
    parts.push('Per oggi non ci sono lavori programmati');
  }

  if (hasMagazzino && prodottiInc > 0) {
    parts.push(
      prodottiInc === 1
        ? '1 prodotto da completare in anagrafica'
        : prodottiInc + ' prodotti da completare in anagrafica'
    );
  }

  if (hasMagazzino && prezziAtt > 0) {
    parts.push(
      prezziAtt === 1
        ? '1 entrata magazzino ancora senza prezzo (bolla in attesa di fattura)'
        : prezziAtt + ' entrate magazzino ancora senza prezzo (bolle in attesa di fattura)'
    );
  }

  if (hasParcoMacchine && z > 0) {
    var gu = data.summaryGuasti ? String(data.summaryGuasti).trim() : '';
    parts.push(
      gu ||
        (z === 1
          ? 'C\'è 1 guasto aperto nel parco macchine'
          : 'Ci sono ' + z + ' guasti aperti nel parco macchine')
    );
  }

  if (hasParcoMacchine && y > 0) {
    var sc = data.summaryScadenze ? String(data.summaryScadenze).trim() : '';
    parts.push(
      sc || ('Occhio alle scadenze dei mezzi' + (y > 1 ? ' (' + y + ')' : ''))
    );
  }

  if (hasMagazzino && s > 0) {
    var st = data.summarySottoScorta ? String(data.summarySottoScorta).trim() : '';
    parts.push(
      st || (s === 1 ? 'un prodotto sotto scorta' : s + ' prodotti sotto scorta')
    );
  }

  if (meteoParts.length) parts.push('Meteo: ' + meteoParts.join('. '));

  if (!parts.length) return 'Siamo in una botte di ferro, non vedo criticità.';
  var cleaned = parts
    .map(function (p) { return String(p || '').replace(/\.+$/g, '').trim(); })
    .filter(Boolean);
  if (!cleaned.length) return 'Siamo in una botte di ferro, non vedo criticità.';
  return cleaned.join('. ') + '.';
}

function stripTempRangeFromMeteoDescription(desc) {
  if (!desc) return '';
  var s = String(desc).trim();
  s = s.replace(/\d+(?:[.,]\d+)?\s*[\u2010-\u2015\-—–]\s*\d+(?:[.,]\d+)?\s*°?\s*C\b/gi, '').trim();
  s = s.replace(/^[,;:\-\s]+|[,;:\-\s]+$/g, '').trim();
  return s;
}

export function formatMeteoDayBlock(label, day, previsioni, index) {
  var d = day;
  if (!d && previsioni && previsioni[index]) {
    var p = previsioni[index];
    d = {
      tempMin: p.tempMin,
      tempMax: p.tempMax,
      pop: p.pop,
      rainMm: p.rainMm,
      description: p.description || '',
      windSpeedKmh: p.windSpeedKmh,
    };
  }
  if (!d) return null;
  var parts = [];
  var descClean = stripTempRangeFromMeteoDescription(d.description);
  if (descClean) parts.push(descClean);
  if (d.tempMin != null && d.tempMax != null) {
    var tMin = Math.round(Number(d.tempMin));
    var tMax = Math.round(Number(d.tempMax));
    parts.push('temperature da ' + tMin + ' a ' + tMax + ' gradi');
  }
  if (d.pop != null) parts.push('probabilità pioggia ' + Math.round(Number(d.pop)) + '%');
  if (d.rainMm != null && Number(d.rainMm) > 0) {
    parts.push('pioggia prevista ' + Number(d.rainMm) + ' mm');
  }
  if (d.windSpeedKmh != null) parts.push('vento fino a ' + Math.round(Number(d.windSpeedKmh)) + ' km/h');
  if (!parts.length) return null;
  return label + ': ' + parts.join(', ') + '.';
}

export function formatSedeMeteoReply(text, sede) {
  if (!sede) return null;
  var where = sede.label || 'sede aziendale';
  if (wantsMeteoDomani(text)) {
    return formatMeteoDayBlock('Domani a ' + where, sede.tomorrow, sede.previsioniGiornaliere, 1);
  }
  if (wantsMeteoOggi(text)) {
    return formatMeteoDayBlock('Oggi a ' + where, sede.today, sede.previsioniGiornaliere, 0);
  }
  var t = sede.tomorrow || (sede.previsioniGiornaliere && sede.previsioniGiornaliere[1]);
  var o = sede.today || (sede.previsioniGiornaliere && sede.previsioniGiornaliere[0]);
  var chunks = [];
  var oggiLine = formatMeteoDayBlock('Oggi a ' + where, o, sede.previsioniGiornaliere, 0);
  var domaniLine = formatMeteoDayBlock('Domani a ' + where, t, sede.previsioniGiornaliere, 1);
  if (oggiLine) chunks.push(oggiLine);
  if (domaniLine) chunks.push(domaniLine);
  if (sede.alertBreve) chunks.push('Attenzione: ' + sede.alertBreve + '.');
  return chunks.length ? chunks.join(' ') : null;
}

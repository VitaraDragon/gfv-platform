/** Pure helpers — testabili senza Firebase. */

import { isTonyMainDashboardPath } from './engine.js?v=2026-12-05a';

export function normalizeMeteoMsg(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function isDashboardMeteoQuestion(text) {
  var m = normalizeMeteoMsg(text);
  if (!m) return false;
  // «portami al meteo» è navigazione, non una domanda sulle previsioni.
  if (isTonyMeteoModuleNavRequest(text)) return false;
  if (/\b(meteo|tempo|pioggia|piove|piovera|prevision|vento|temperatur|umidit|nuvol|sole|cielo)\b/.test(m)) {
    return true;
  }
  if (/\b(domani|oggi|dopodomani)\b/.test(m) && /\b(com|c'e|che|fa|previst)\b/.test(m)) {
    return true;
  }
  return false;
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

export function tonyWantsDashboardRiassunto(text, opts) {
  opts = opts || {};
  var m = normalizeMeteoMsg(text).replace(/'/g, '');
  if (!m) return false;
  if (/\b(fammi|dammi|fai|voglio|dimmi|facci)\s+(un\s+)?riassunto\b/.test(m)) return true;
  if (/\b(riassunto|briefing|punto della situazione|cosa devo fare oggi)\b/.test(m)) return true;
  if (opts.allowShortConfirm && (m === 'si' || m === 'sì' || m === 'ok')) return true;
  return false;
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
  if (briefing && briefing.meteo) {
    var ws = briefing.meteo.weatherSummary ? String(briefing.meteo.weatherSummary).trim() : '';
    if (ws && (!ops || ops.indexOf(ws) === -1)) chunks.push(ws);
    var pt = briefing.meteo.proactiveText ? String(briefing.meteo.proactiveText).trim() : '';
    if (pt && (!ops || ops.indexOf(pt) === -1) && (!ws || pt.indexOf(ws) === -1)) chunks.push(pt);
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
    data.meteo.consigli.slice(0, 3).forEach(function (c) {
      if (c && c.motivo) meteoParts.push(c.motivo);
    });
  }

  var parts = [];

  if (hasManodopera && ore > 0) {
    parts.push(
      ore === 1
        ? 'C\'è 1 lavoro con ore da validare'
        : 'Ci sono ' + ore + ' lavori con ore da validare'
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
        ('C\'è qualche guasto di troppo da sistemare' + (z > 1 ? ' (' + z + ')' : ''))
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
  return parts.join('. ') + '.';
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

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
  var named = parseDataNominataClient(msg, giorno);
  if (named) return named === giorno;
  var it = msg.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/);
  if (!it) return null;
  var dd = String(it[1]).padStart(2, '0');
  var mm = String(it[2]).padStart(2, '0');
  var yy = it[3] ? String(it[3]) : giorno.slice(0, 4);
  if (yy.length === 2) yy = '20' + yy;
  return yy + '-' + mm + '-' + dd === giorno;
}

var MESI_IT_CLIENT = {
  gennaio: '01', febbraio: '02', marzo: '03', aprile: '04',
  maggio: '05', giugno: '06', luglio: '07', agosto: '08',
  settembre: '09', ottobre: '10', novembre: '11', dicembre: '12'
};

var GIORNI_SETTIMANA_CLIENT = {
  lunedi: 1, martedi: 2, mercoledi: 3, giovedi: 4, venerdi: 5, sabato: 6, domenica: 0
};

function parseDataNominataClient(msg, oggiIso) {
  var named = String(msg || '').match(/\b(\d{1,2})\s+(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)(?:\s+(\d{4}))?\b/);
  if (!named) return '';
  var yy = named[3] ? String(named[3]) : String(oggiIso || '').slice(0, 4);
  var mm = MESI_IT_CLIENT[named[2]];
  var dd = String(named[1]).padStart(2, '0');
  if (!yy || !mm) return '';
  return yy + '-' + mm + '-' + dd;
}

function parseDataSingolaClient(msg, oggiIso) {
  var m = String(msg || '');
  var iso = m.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3];
  var named = parseDataNominataClient(m, oggiIso);
  if (named) return named;
  var it = m.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/);
  if (!it) return '';
  var dd = String(it[1]).padStart(2, '0');
  var mm = String(it[2]).padStart(2, '0');
  var yy = it[3] ? String(it[3]) : String(oggiIso || '').slice(0, 4);
  if (yy.length === 2) yy = '20' + yy;
  return yy + '-' + mm + '-' + dd;
}

function isoGiornoSettimanaClient(oggi, targetWd, scorso) {
  var parts = String(oggi || '').split('-');
  if (parts.length !== 3) return oggi;
  var dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  var wd = dt.getDay();
  var delta = targetWd - wd;
  if (scorso) {
    if (delta >= 0) delta -= 7;
  } else if (delta > 0) {
    delta -= 7;
  }
  return addDaysIsoClient(oggi, delta);
}

function etichettaGiornoIsoClient(iso, oggi) {
  if (iso === oggi) return 'Oggi';
  if (iso === addDaysIsoClient(oggi, -1)) return 'Ieri';
  if (iso === addDaysIsoClient(oggi, -2)) return "L'altro ieri";
  var parts = String(iso || '').split('-');
  if (parts.length !== 3) return 'Il giorno';
  return 'Il ' + parts[2] + '/' + parts[1] + '/' + parts[0];
}

function isAltroIeriMsgClient(m) {
  return /\b(?:(?:dell|all|l)?altro ieri|l altro ieri|ieri laltro|ieri l altro|avantieri)\b/.test(m);
}

function periodoIncludeOggiClient(periodo, oggi) {
  if (!periodo || !periodo.from || !periodo.to || !oggi) return true;
  return periodo.from <= oggi && oggi <= periodo.to;
}

function annoIntervalloClient(token, fallback) {
  if (!token) return fallback;
  var yy = String(token);
  if (yy.length === 2) yy = '20' + yy;
  return yy;
}

function isoGiornoMeseClient(dd, mm, yy) {
  return String(yy) + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
}

function chiudiPassaggioAnnoClient(from, to, annoFineEsplicito) {
  if (annoFineEsplicito || !from || !to || to >= from) return to;
  return String(Number(String(to).slice(0, 4)) + 1) + String(to).slice(4);
}

function parseIntervalloPeriodoClient(m, oggi) {
  var mesi = 'gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre';
  var dalAl = m.match(/\bdal\s+(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\s+al\s+(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/);
  if (dalAl) {
    var y1 = annoIntervalloClient(dalAl[3], oggi.slice(0, 4));
    var y2 = annoIntervalloClient(dalAl[6], y1);
    var fromNum = isoGiornoMeseClient(dalAl[1], dalAl[2], y1);
    var toNum = chiudiPassaggioAnnoClient(fromNum, isoGiornoMeseClient(dalAl[4], dalAl[5], y2), !!dalAl[6]);
    return { tipo: 'intervallo', from: fromNum, to: toNum, prefisso: 'Nel periodo' };
  }
  var named = m.match(new RegExp(
    '\\b(?:dal|tra(?:\\s+il)?)\\s+(\\d{1,2})\\s+(' + mesi + ')(?:\\s+(\\d{4}))?\\s+(?:al|e(?:\\s+il)?)\\s+(\\d{1,2})\\s+(' + mesi + ')(?:\\s+(\\d{4}))?\\b'
  ));
  if (!named) return null;
  var y1n = named[3] || oggi.slice(0, 4);
  var y2n = named[6] || y1n;
  var fromNamed = isoGiornoMeseClient(named[1], MESI_IT_CLIENT[named[2]], y1n);
  var toNamed = chiudiPassaggioAnnoClient(fromNamed, isoGiornoMeseClient(named[4], MESI_IT_CLIENT[named[5]], y2n), !!named[6]);
  return { tipo: 'intervallo', from: fromNamed, to: toNamed, prefisso: 'Nel periodo' };
}

function isRichiestaConteggioLavoriOreClient(m, wantsValidate, wantsDaValidare, parlaDiPeriodo) {
  if (wantsValidate || wantsDaValidare) return true;
  if (/\b(quant[ie]|numero|risultano|risulta|ci sono|stato)\b/.test(m)) return true;
  if (/\b(dimmi|dammi|mostrami|fammi sapere|riepilogo|resoconto|totale)\b/.test(m)) return true;
  if (/\blavor/.test(m) && /\bore\b/.test(m)) return true;
  if (parlaDiPeriodo && (/\blavor/.test(m) || /\bore\b/.test(m))) return true;
  return false;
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
  var parlaLavoriOre = /\blavor/.test(m) || /\bore\b/.test(m);
  if (!parlaLavoriOre && tonyWantsDashboardRiassunto(raw)) return null;
  if (/\b(meteo|pioggia|giacenz|sotto\s+scorta|guast)\b/.test(m)) return null;
  if (/\bmagazzino\b/.test(m) && !/\blavor/.test(m)) return null;

  if (/\b(segna|registra|crea|nuovo|apri|portami|riportami|vai a|vai al|vai alla|naviga|compila|salva|inserisci|aggiungi|modifica|cancella|elimina)\b/.test(m)) {
    return null;
  }
  if (/\b(domani|dopodomani|anno|annuale|prossima|prossimo)\b/.test(m)) {
    return null;
  }
  if (/\b(chi|nomi|nome|elenco|elenca|dettaglio|dettagli)\b/.test(m)) return null;
  if (/\bquali\s+(lavori|operai|operaio)\b/.test(m)) return null;

  var giorno = oggiIsoLocale(now);
  var periodo = parsePeriodoRiepilogoClient(m, giorno);
  var dataOk = parseDataEsplicitaOggi(m, giorno);
  if (dataOk === false && periodo.tipo === 'oggi' && !/\b(ieri|altro ieri|avantieri|settimana|settimanale|mese|mensile|dal|tra|ultimi|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica)\b/.test(m)) {
    return null;
  }

  var parlaDiPeriodo =
    periodo.tipo !== 'oggi' ||
    /\boggi\b/.test(m) ||
    /\bgiornata di oggi\b/.test(m) ||
    dataOk === true;
  if (!parlaDiPeriodo) return null;

  var wantsLavori = /\blavor/.test(m);
  var wantsOre = /\bore\b/.test(m);
  var wantsDaValidare = /\bda\s+valid/.test(m) || /\bin\s+attesa\s+di\s+valid/.test(m);
  var wantsValidate = /\bvalidat/.test(m);
  if (!wantsLavori && !wantsOre && !wantsValidate && !wantsDaValidare) return null;

  if (!isRichiestaConteggioLavoriOreClient(m, wantsValidate, wantsDaValidare, parlaDiPeriodo)) return null;

  return {
    wantsLavori: wantsLavori,
    wantsOre: wantsOre || wantsValidate || wantsDaValidare,
    wantsValidate: wantsValidate,
    wantsDaValidare: wantsDaValidare,
    periodo: periodo,
  };
}

function addDaysIsoClient(iso, delta) {
  var raw = String(iso || '').trim();
  var m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Number(delta || 0));
  function p(n) { return (n < 10 ? '0' : '') + n; }
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

export function parsePeriodoRiepilogoClient(msg, oggiIso) {
  var oggi = String(oggiIso || oggiIsoLocale());
  var m = normalizeIntentMsg(msg);
  var intervallo = parseIntervalloPeriodoClient(m, oggi);
  if (intervallo) return intervallo;
  var ultimi = m.match(/\bultimi\s+(\d{1,3})\s+giorni\b/);
  if (ultimi) {
    var nGiorni = Number(ultimi[1]);
    if (nGiorni > 0) {
      return {
        tipo: 'ultimi',
        from: addDaysIsoClient(oggi, 1 - nGiorni),
        to: oggi,
        prefisso: nGiorni === 1 ? 'Oggi' : ('Negli ultimi ' + nGiorni + ' giorni')
      };
    }
  }
  if (isAltroIeriMsgClient(m)) {
    var altroIeri = addDaysIsoClient(oggi, -2);
    return { tipo: 'altro_ieri', from: altroIeri, to: altroIeri, prefisso: "L'altro ieri" };
  }
  if (/\bieri\b/.test(m)) {
    var ieri = addDaysIsoClient(oggi, -1);
    return { tipo: 'ieri', from: ieri, to: ieri, prefisso: 'Ieri' };
  }
  if (/\bsettimana\s+(scorsa|passata)\b|\b(scorsa|passata)\s+settimana\b/.test(m)) {
    var partsPrev = oggi.split('-');
    var dtPrev = new Date(Number(partsPrev[0]), Number(partsPrev[1]) - 1, Number(partsPrev[2]));
    var wdPrev = dtPrev.getDay();
    var deltaPrev = wdPrev === 0 ? -6 : 1 - wdPrev;
    var fromPrev = addDaysIsoClient(oggi, deltaPrev - 7);
    return { tipo: 'settimana_scorsa', from: fromPrev, to: addDaysIsoClient(fromPrev, 6), prefisso: 'La settimana scorsa' };
  }
  if (/\b(questa\s+)?settimana\b|\bsettimanale\b/.test(m)) {
    var parts = oggi.split('-');
    var dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    var wd = dt.getDay();
    var delta = wd === 0 ? -6 : 1 - wd;
    var fromW = addDaysIsoClient(oggi, delta);
    return { tipo: 'settimana', from: fromW, to: addDaysIsoClient(fromW, 6), prefisso: 'Questa settimana' };
  }
  if (/\bmese\s+(scorso|passato)\b|\b(scorso|passato)\s+mese\b/.test(m)) {
    var yPrev = Number(oggi.slice(0, 4));
    var moPrev = Number(oggi.slice(5, 7)) - 1;
    if (moPrev === 0) {
      moPrev = 12;
      yPrev -= 1;
    }
    var fromPrevM = String(yPrev) + '-' + (moPrev < 10 ? '0' : '') + moPrev + '-01';
    var lastPrev = new Date(yPrev, moPrev, 0).getDate();
    var toPrevM = String(yPrev) + '-' + (moPrev < 10 ? '0' : '') + moPrev + '-' + (lastPrev < 10 ? '0' : '') + lastPrev;
    return { tipo: 'mese_scorso', from: fromPrevM, to: toPrevM, prefisso: 'Il mese scorso' };
  }
  if (/\b(questo\s+)?mese\b|\bmensile\b/.test(m)) {
    var fromM = oggi.slice(0, 8) + '01';
    var y = Number(oggi.slice(0, 4));
    var mo = Number(oggi.slice(5, 7));
    var last = new Date(y, mo, 0).getDate();
    var toM = oggi.slice(0, 8) + (last < 10 ? '0' : '') + last;
    return { tipo: 'mese', from: fromM, to: toM, prefisso: 'Questo mese' };
  }
  var weekday = m.match(/\b(lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica)(?:\s+(scorso|passato))?\b/);
  if (weekday) {
    var giornoWd = isoGiornoSettimanaClient(oggi, GIORNI_SETTIMANA_CLIENT[weekday[1]], !!weekday[2]);
    return { tipo: 'giorno', from: giornoWd, to: giornoWd, prefisso: etichettaGiornoIsoClient(giornoWd, oggi) };
  }
  var giornoSingolo = parseDataSingolaClient(m, oggi);
  if (giornoSingolo) {
    return { tipo: giornoSingolo === oggi ? 'oggi' : 'giorno', from: giornoSingolo, to: giornoSingolo, prefisso: etichettaGiornoIsoClient(giornoSingolo, oggi) };
  }
  return { tipo: 'oggi', from: oggi, to: oggi, prefisso: 'Oggi' };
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

function isoInRangeClient(iso, from, to) {
  var d = String(iso || '');
  if (!d || !from || !to) return false;
  return d >= from && d <= to;
}

export function contaLavoriOggiDaElenco(lavori, giornoIso, periodo) {
  var giorno = String(giornoIso || '').trim();
  var usaPeriodo = !!(periodo && periodo.from && periodo.to);
  var from = usaPeriodo ? periodo.from : giorno;
  var to = usaPeriodo ? periodo.to : giorno;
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
    if (usaPeriodo) {
      if (!isoInRangeClient(inizio, from, to) && !isoInRangeClient(fine, from, to)) return;
    } else if (!stessoGiorno && !chiusoOggi) return;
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
export function sommaOreOggiDettaglio(righe, giornoIso, periodo) {
  var giorno = String(giornoIso || '').trim();
  var usaPeriodo = !!(periodo && periodo.from && periodo.to);
  var from = usaPeriodo ? periodo.from : giorno;
  var to = usaPeriodo ? periodo.to : giorno;
  var validate = 0;
  var daValidare = 0;
  (Array.isArray(righe) ? righe : []).forEach(function (r) {
    if (!r || r.stato === 'rifiutate') return;
    var iso = chiaveGiornoOra(r.data);
    if (usaPeriodo) {
      if (!isoInRangeClient(iso, from, to)) return;
    } else if (iso !== (giorno || from)) return;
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
  if (!haSplit) return base;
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

  var prefisso = (o.periodo && o.periodo.prefisso) || 'Oggi';
  var corpo = '';
  if (wantsLavori && wantsOre) {
    if (totLav <= 0) {
      corpo = prefisso + ' non risultano lavori e risultano ' + fraseOreOggi(oreDet, o) + '.';
    } else {
      corpo = prefisso + ' risultano ' + fraseLavoriOggi(lavori) + ' e ' + fraseOreOggi(oreDet, o) + '.';
    }
  } else if (wantsLavori) {
    if (totLav <= 0) corpo = prefisso + ' non risultano lavori.';
    else corpo = prefisso + ' risultano ' + fraseLavoriOggi(lavori) + '.';
  } else if (o.wantsValidate && !o.wantsDaValidare) {
    if (Number(oreDet.validate || 0) <= 0) corpo = prefisso + ' non risultano ore validate.';
    else corpo = prefisso + ' risultano ' + fraseOreOggi(oreDet, o) + '.';
  } else if (o.wantsDaValidare && !o.wantsValidate) {
    if (Number(oreDet.daValidare || 0) <= 0) corpo = prefisso + ' non risultano ore da validare.';
    else corpo = prefisso + ' risultano ' + fraseOreOggi(oreDet, o) + '.';
  } else {
    corpo = prefisso + ' risultano ' + fraseOreOggi(oreDet, o) + '.';
  }
  if (wantsLavori && periodoIncludeOggiClient(o.periodo, o.giorno)) {
    corpo = (corpo + fraseSospesiGiorniPrecedentiOggi(lavori)).trim();
  }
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
      return Object.assign({ id: oraDoc && oraDoc.id ? oraDoc.id : '', lavoroId: lavoroId }, data || {});
    });
  }));
  var righe = [];
  blocchi.forEach(function (blocco) {
    (blocco || []).forEach(function (riga) { righe.push(riga); });
  });
  return righe;
}

function chiaveLavoroGiornoClient(lavoroId, data) {
  return String(lavoroId) + '|' + String(chiaveGiornoOra(data) || '');
}

export function unisciOreOperaiEAttivitaClient(oreOperai, attivita) {
  var righe = [];
  var coperti = {};
  (Array.isArray(oreOperai) ? oreOperai : []).forEach(function (r) {
    if (!r) return;
    righe.push(r);
    if (r.lavoroId) coperti[chiaveLavoroGiornoClient(r.lavoroId, r.data)] = true;
  });
  (Array.isArray(attivita) ? attivita : []).forEach(function (a) {
    if (!a) return;
    var lavoroId = a.lavoroId != null ? String(a.lavoroId) : '';
    if (lavoroId && coperti[chiaveLavoroGiornoClient(lavoroId, a.data)]) return;
    righe.push({
      id: a.id || '',
      data: a.data,
      oreNette: a.oreNette != null ? a.oreNette : a.ore,
      stato: 'validate',
      fonte: 'attivita',
      lavoroId: lavoroId || null,
    });
  });
  return righe;
}

export async function leggiAttivitaTenant(tenantId, deps) {
  var d = deps || {};
  var db = d.db;
  var collection = d.collection;
  var getDocs = d.getDocs;
  if (!tenantId || !db || typeof collection !== 'function' || typeof getDocs !== 'function') {
    throw new Error('lettura attivita non disponibile');
  }
  var snap = await getDocs(collection(db, 'tenants', tenantId, 'attivita'));
  var docs = (snap && snap.docs) ? snap.docs : [];
  return docs.map(function (attDoc) {
    var data = attDoc && typeof attDoc.data === 'function' ? attDoc.data() : {};
    return Object.assign({ id: attDoc && attDoc.id ? attDoc.id : '' }, data || {});
  });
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
  var periodo = parsed.periodo || { tipo: 'oggi', from: giorno, to: giorno, prefisso: 'Oggi' };
  var briefingHaLavori = !!(o.briefing && (
    o.briefing.lavoriOggiAperti != null ||
    o.briefing.lavoriOggiSospesi != null ||
    o.briefing.lavoriOggiCompletati != null
  ));
  var lavori = null;
  if (parsed.wantsLavori) {
    var tenantIdLav = String(o.tenantId || '').trim();
    if (!tenantIdLav) {
      try { tenantIdLav = await resolveTenantIdDefault(); } catch (_) { tenantIdLav = ''; }
    }
    if (typeof o.leggiLavori === 'function' || tenantIdLav) {
      try {
        var leggiLav = typeof o.leggiLavori === 'function'
          ? o.leggiLavori
          : async function (tid) {
            var deps = await loadFirebaseDepsDefault();
            return leggiLavoriTenant(tid, deps);
          };
        lavori = contaLavoriOggiDaElenco(await leggiLav(tenantIdLav, giorno), giorno, periodo);
      } catch (_) {
        lavori = null;
      }
    }
    if (!lavori && briefingHaLavori && periodo.tipo === 'oggi') lavori = contaLavoriOggiDaBriefing(o.briefing);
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
          var oreOperai = await leggiRigheOreOperaiTenant(tid, deps);
          var attivita = [];
          try { attivita = await leggiAttivitaTenant(tid, deps); } catch (_) { attivita = []; }
          return unisciOreOperaiEAttivitaClient(oreOperai, attivita);
        };
      var righe = await leggi(tenantId, giorno);
      ore = sommaOreOggiDettaglio(righe, giorno, periodo);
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
    periodo: periodo,
    giorno: giorno,
  });
  if (!reply) return { handled: false };
  return { handled: true, text: reply };
}

export { sommaOreNette };

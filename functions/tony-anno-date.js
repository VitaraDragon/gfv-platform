"use strict";

/**
 * Regola unica per l'anno delle date dette a Tony.
 * - L'anno scritto vale sempre; in un intervallo vale anche per l'altra data.
 * - Senza anno: la data passata più vicina.
 * - Un intervallo non finisce mai prima di iniziare.
 *
 * Copia client: core/js/tony/tony-anno-date.js (parità verificata da tests/tony-anno-date.test.js).
 */

const MESI_NUM = Object.freeze({
  gennaio: 1,
  febbraio: 2,
  marzo: 3,
  aprile: 4,
  maggio: 5,
  giugno: 6,
  luglio: 7,
  agosto: 8,
  settembre: 9,
  ottobre: 10,
  novembre: 11,
  dicembre: 12,
});

const MESI_RE = Object.keys(MESI_NUM).join("|");

/** Oltre questa durata un intervallo senza anno appena iniziato è quello dell'anno prima. */
const GIORNI_INTERVALLO_LUNGO = 31;
const QUOTA_APPENA_INIZIATO = 0.1;

function annoIntero(token) {
  if (!token) return 0;
  const n = Number(token);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n < 100 ? 2000 + n : n;
}

function giorniNelMese(anno, mese) {
  return new Date(Date.UTC(Number(anno), Number(mese), 0)).getUTCDate();
}

function componiIso(anno, mese, giorno) {
  return String(anno) + "-" + String(mese).padStart(2, "0") + "-" + String(giorno).padStart(2, "0");
}

function numeroGiorno(iso) {
  const p = String(iso || "").split("-");
  return Math.round(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])) / 86400000);
}

/**
 * Anno di un giorno detto senza anno.
 * @param {number|string} giorno
 * @param {number|string} mese
 * @param {string} oggi YYYY-MM-DD
 * @param {"passato"|"vicino"} [modo] passato = mai dopo oggi; vicino = la data più vicina, prima o dopo oggi
 * @returns {number}
 */
function annoGiorno(giorno, mese, oggi, modo) {
  const g = Number(giorno);
  const m = Number(mese);
  const annoOggi = Number(String(oggi || "").slice(0, 4));
  const ultimo = modo === "vicino" ? annoOggi + 1 : annoOggi;
  let scelto = 0;
  let distanza = Infinity;
  // 8 anni bastano per ritrovare un 29 febbraio.
  for (let a = ultimo; a >= annoOggi - 8; a -= 1) {
    if (g < 1 || g > giorniNelMese(a, m)) continue;
    const iso = componiIso(a, m, g);
    if (modo !== "vicino" && iso > oggi) continue;
    const d = Math.abs(numeroGiorno(iso) - numeroGiorno(oggi));
    if (d <= distanza) {
      distanza = d;
      scelto = a;
    }
  }
  if (scelto) return scelto;
  return componiIso(annoOggi, m, g) > oggi ? annoOggi - 1 : annoOggi;
}

/** Anno di un mese detto senza anno: l'ultimo già iniziato. */
function annoMese(mese, oggi) {
  const annoOggi = Number(String(oggi || "").slice(0, 4));
  return Number(mese) <= Number(String(oggi || "").slice(5, 7)) ? annoOggi : annoOggi - 1;
}

function anniIntervallo(p, oggi) {
  let a1 = annoIntero(p.a1);
  let a2 = annoIntero(p.a2);
  const stessoAnno = p.m2 * 100 + p.g2 >= p.m1 * 100 + p.g1;
  if (a1 && a2) return { a1, a2 };
  if (a2) return { a1: stessoAnno ? a2 : a2 - 1, a2 };
  if (a1) return { a1, a2: stessoAnno ? a1 : a1 + 1 };

  const g1 = Math.min(p.g1, giorniNelMese(2023, p.m1));
  a1 = annoGiorno(g1, p.m1, oggi);
  a2 = stessoAnno ? a1 : a1 + 1;
  const inizio = numeroGiorno(componiIso(a1, p.m1, g1));
  const fine = numeroGiorno(componiIso(a2, p.m2, Math.min(p.g2, giorniNelMese(a2, p.m2))));
  const durata = fine - inizio + 1;
  const passati = numeroGiorno(oggi) - inizio + 1;
  // «da gennaio a dicembre» chiesto il 2 gennaio: è l'anno appena finito.
  if (durata > GIORNI_INTERVALLO_LUNGO && passati / durata < QUOTA_APPENA_INIZIATO) {
    a1 -= 1;
    a2 -= 1;
  }
  return { a1, a2 };
}

function mesiValidi(m1, m2) {
  return m1 >= 1 && m1 <= 12 && m2 >= 1 && m2 <= 12;
}

/**
 * «dal g1/m1 al g2/m2». Senza m1 («dal 28 al 31 dicembre») il mese è lo stesso,
 * oppure quello prima quando il primo giorno è più alto («dal 28 al 3 gennaio»).
 * @returns {{from:string,to:string}|null}
 */
function intervalloGiorni(parti, oggi) {
  const p = {
    g1: Number(parti.g1),
    m1: Number(parti.m1 || 0),
    a1: parti.a1,
    g2: Number(parti.g2),
    m2: Number(parti.m2),
    a2: parti.a2,
  };
  if (!p.m1) p.m1 = p.g1 <= p.g2 ? p.m2 : p.m2 === 1 ? 12 : p.m2 - 1;
  if (!mesiValidi(p.m1, p.m2) || p.g1 < 1 || p.g2 < 1) return null;
  const { a1, a2 } = anniIntervallo(p, oggi);
  const from = componiIso(a1, p.m1, Math.min(p.g1, giorniNelMese(a1, p.m1)));
  const to = componiIso(a2, p.m2, Math.min(p.g2, giorniNelMese(a2, p.m2)));
  return from <= to ? { from, to } : { from: to, to: from };
}

/** «da ottobre a dicembre»: dal primo giorno del primo mese all'ultimo del secondo. */
function intervalloMesi(parti, oggi) {
  let m1 = Number(parti.m1);
  let m2 = Number(parti.m2);
  if (!mesiValidi(m1, m2)) return null;
  let { a1, a2 } = anniIntervallo({ g1: 1, m1, a1: parti.a1, g2: 31, m2, a2: parti.a2 }, oggi);
  if (a1 * 100 + m1 > a2 * 100 + m2) {
    [a1, m1, a2, m2] = [a2, m2, a1, m1];
  }
  return { from: componiIso(a1, m1, 1), to: componiIso(a2, m2, giorniNelMese(a2, m2)) };
}

const RE_DATA = "\\b(?:" + MESI_RE + ")\\b|(?:^|[^\\d\\/\\-])\\d{1,2}[\\/\\-]\\d{1,2}";

function attaccaAnno(data, anno) {
  return /\d$/.test(data) ? data + "/" + anno : data + " " + anno;
}

/**
 * Porta accanto alla data l'anno detto in altro modo («dicembre del 2026», «nel 2026 a dicembre»,
 * «novembre e dicembre 2025», «dicembre dell'anno scorso») e i giorni con l'apostrofo («dall'8»).
 * @param {string} testo in minuscolo
 * @param {string} oggi YYYY-MM-DD
 * @returns {string}
 */
function normalizzaDateFrase(testo, oggi) {
  const annoOggi = Number(String(oggi || "").slice(0, 4));
  const meseOggi = Number(String(oggi || "").slice(5, 7));
  let s = String(testo || "");

  const articoli = { dall: "dal ", all: "al ", dell: "del ", l: "il " };
  s = s.replace(/\b(dall|all|dell|l)['’]?(?=\d)/g, (_t, art) => articoli[art]);
  s = s.replace(new RegExp("\\b(?:primo|1\\s*[°º])\\s+(?=(?:" + MESI_RE + "|al\\s+\\d{1,2})\\b)", "g"), "1 ");

  s = s.replace(
    new RegExp("(" + RE_DATA + ")\\s+(?:(?:del|nel|anno|dell\\s*['’]?\\s*anno)\\s+)?(20\\d{2})\\b", "g"),
    (_t, data, anno) => attaccaAnno(data, anno)
  );
  s = s.replace(
    new RegExp(
      "(" +
        RE_DATA +
        ")\\s+(?:(?:dello|dell|del|nello|nell|nel|di|lo|l)\\s*['’]?\\s*)?" +
        "(quest[oe]?\\s*['’]?\\s*anno|anno\\s+(?:scorso|passato)|(?:scorso|passato)\\s+anno)\\b",
      "g"
    ),
    (_t, data, quale) => attaccaAnno(data, /^quest/.test(quale) ? annoOggi : annoOggi - 1)
  );
  // «dicembre scorso» chiesto a dicembre è quello dell'anno prima; «il 20 dicembre scorso» è il più recente.
  s = s.replace(new RegExp("\\b(" + MESI_RE + ")\\s+(?:scorso|passato)\\b", "g"), (_t, mese, pos) => {
    if (/\d\s*$/.test(s.slice(0, pos))) return mese;
    return mese + " " + (MESI_NUM[mese] < meseOggi ? annoOggi : annoOggi - 1);
  });

  // «novembre e dicembre 2025»: l'anno vale per tutto l'elenco.
  const reElenco = new RegExp(
    "\\b(" + MESI_RE + ")(\\s+(?:(?:ed|e|il|di)\\s+)*(?:\\d{1,2}\\s+)?)(" + MESI_RE + ")\\s+(20\\d{2})\\b"
  );
  for (let i = 0; i < 12 && reElenco.test(s); i += 1) {
    s = s.replace(reElenco, (_t, primo, mezzo, secondo, anno) => {
      // «dicembre e gennaio 2027» passa l'anno, «dicembre e novembre 2026» no.
      const annoPrimo = MESI_NUM[primo] - MESI_NUM[secondo] < 6 ? Number(anno) : Number(anno) - 1;
      return primo + " " + annoPrimo + mezzo + secondo + " " + anno;
    });
  }

  // «nel 2025 a novembre e dicembre»: un solo anno, staccato dalle date.
  const sciolti = s.match(/\b(?:nel|del|anno)\s+20\d{2}\b/g) || [];
  const attaccato = new RegExp("\\b(?:" + MESI_RE + ")\\s+20\\d{2}\\b|[\\/\\-]20\\d{2}\\b|\\b20\\d{2}-");
  if (sciolti.length === 1 && !attaccato.test(s)) {
    let anno = Number(sciolti[0].slice(-4));
    let mesePrima = 0;
    s = s.replace(new RegExp(RE_DATA + "(?![\\/\\-\\d])", "g"), (data) => {
      const num = data.match(/[\/\-](\d{1,2})$/);
      const mese = num ? Number(num[1]) : MESI_NUM[data];
      if (mese < mesePrima) anno += 1;
      mesePrima = mese;
      return attaccaAnno(data, anno);
    });
  }
  return s;
}

function oggiIsoRoma(now) {
  const d = now instanceof Date ? now : new Date();
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function meseSposta(anno, mese, delta) {
  let a = Number(anno);
  let m = Number(mese) + Number(delta);
  while (m > 12) {
    m -= 12;
    a += 1;
  }
  while (m < 1) {
    m += 12;
    a -= 1;
  }
  return { anno: a, mese: m };
}

/**
 * Giorno detto senza mese («il 31»).
 * Non costruisce mai una data inesistente: salta i mesi in cui quel giorno non c'è.
 * @param {number|string} giorno
 * @param {string} oggi YYYY-MM-DD
 * @param {"prossimo"|"passato"|"vicino"} [modo]
 *   prossimo = lavoro da programmare, prima data valida dopo oggi
 *   passato = cose già fatte, ultima data valida fino a oggi incluso
 *   vicino = la più vicina a oggi, prima o dopo
 * @returns {string} YYYY-MM-DD oppure ""
 */
function giornoSenzaMese(giorno, oggi, modo) {
  const g = Number(giorno);
  const oggiIso = String(oggi || "");
  if (!Number.isInteger(g) || g < 1 || g > 31 || !/^\d{4}-\d{2}-\d{2}$/.test(oggiIso)) return "";
  const giornoOggi = Number(oggiIso.slice(8, 10));
  let anno = Number(oggiIso.slice(0, 4));
  let mese = Number(oggiIso.slice(5, 7));
  const esiste = (a, m) => g <= giorniNelMese(a, m);

  if (modo === "prossimo") {
    if (g > giornoOggi && esiste(anno, mese)) return componiIso(anno, mese, g);
    for (let i = 0; i < 48; i += 1) {
      ({ anno, mese } = meseSposta(anno, mese, 1));
      if (esiste(anno, mese)) return componiIso(anno, mese, g);
    }
    return "";
  }

  if (modo === "vicino") {
    const passato = giornoSenzaMese(g, oggiIso, "passato");
    let futuro = "";
    if (g >= giornoOggi && esiste(anno, mese)) futuro = componiIso(anno, mese, g);
    if (!futuro) futuro = giornoSenzaMese(g, oggiIso, "prossimo");
    if (!passato) return futuro;
    if (!futuro) return passato;
    const dPass = Math.abs(numeroGiorno(passato) - numeroGiorno(oggiIso));
    const dFut = Math.abs(numeroGiorno(futuro) - numeroGiorno(oggiIso));
    return dFut < dPass ? futuro : passato;
  }

  if (g <= giornoOggi && esiste(anno, mese)) return componiIso(anno, mese, g);
  for (let i = 0; i < 48; i += 1) {
    ({ anno, mese } = meseSposta(anno, mese, -1));
    if (esiste(anno, mese)) return componiIso(anno, mese, g);
  }
  return "";
}

function fraseHaMeseODataNumerica(testo) {
  const s = String(testo || "");
  if (new RegExp("\\b\\d{1,2}\\s+(?:" + MESI_RE + ")\\b").test(s)) return true;
  if (/\b\d{4}-\d{2}-\d{2}\b/.test(s)) return true;
  if (/\b\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?\b/.test(s)) return true;
  return false;
}

/**
 * Numero del giorno detto senza mese. Non legge durate («per 3 giorni»), ore o quantità.
 * @returns {number|null}
 */
function numeroGiornoSenzaMeseDaFrase(testo, oggi) {
  const s = normalizzaDateFrase(String(testo || "").toLowerCase(), oggi);
  if (!s || fraseHaMeseODataNumerica(s)) return null;
  if (/\b\d{1,2}\s+giorn/.test(s)) return null;
  const m = s.match(/\b(?:il|del)\s+(\d{1,2})\b(?!\s*(?:ore|ora|h|litri|kg|quintali)\b)/);
  if (!m) return null;
  const g = Number(m[1]);
  return g >= 1 && g <= 31 ? g : null;
}

function annoGiornoProssimo(giorno, mese, oggi) {
  const g = Number(giorno);
  const m = Number(mese);
  let anno = Number(String(oggi || "").slice(0, 4));
  for (let i = 0; i < 8; i += 1) {
    if (g >= 1 && g <= giorniNelMese(anno, m)) {
      const iso = componiIso(anno, m, g);
      if (iso >= oggi) return anno;
    }
    anno += 1;
  }
  return Number(String(oggi || "").slice(0, 4));
}

/**
 * Primo giorno esplicito della frase («30 dicembre», «30/12», «30/12/26», «2026-12-30»).
 * @param {string} testo
 * @param {string} oggi YYYY-MM-DD
 * @param {"passato"|"vicino"|"prossimo"} [modo]
 * @returns {string} YYYY-MM-DD oppure "" se manca o non esiste
 */
function giornoDaFrase(testo, oggi, modo) {
  const s = normalizzaDateFrase(String(testo || "").toLowerCase(), oggi);
  const iso = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  const nome = s.match(new RegExp("\\b(\\d{1,2})\\s+(" + MESI_RE + ")(?:\\s+(\\d{4}))?\\b"));
  const num =
    s.match(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})\b/) ||
    s.match(/\b(\d{1,2})\/(\d{1,2})\b(?!\/?\d)(?!\s*(?:ore|ora|h)\b)/);
  let g;
  let m;
  let a;
  if (iso) [a, m, g] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (nome) [g, m, a] = [Number(nome[1]), MESI_NUM[nome[2]], annoIntero(nome[3])];
  else if (num) [g, m, a] = [Number(num[1]), Number(num[2]), annoIntero(num[3])];
  else return "";
  if (m < 1 || m > 12 || g < 1) return "";
  if (!a) a = modo === "prossimo" ? annoGiornoProssimo(g, m, oggi) : annoGiorno(g, m, oggi, modo);
  return g <= giorniNelMese(a, m) ? componiIso(a, m, g) : "";
}

/** Data scritta con mese o barre, ma quel giorno non esiste («il 31 febbraio»). */
function dataScrittaInesistente(testo, oggi) {
  const s = normalizzaDateFrase(String(testo || "").toLowerCase(), oggi);
  if (!fraseHaMeseODataNumerica(s)) return false;
  return !giornoDaFrase(s, oggi, "prossimo") && !giornoDaFrase(s, oggi);
}

/**
 * Data detta: mese o anno scritti valgono sempre; altrimenti il solo numero del giorno.
 * @returns {string}
 */
function giornoDettoDaFrase(testo, oggi, modo) {
  if (dataScrittaInesistente(testo, oggi)) return "";
  const scritta = giornoDaFrase(testo, oggi, modo === "prossimo" ? "prossimo" : modo);
  if (scritta) return scritta;
  const g = numeroGiornoSenzaMeseDaFrase(testo, oggi);
  return g ? giornoSenzaMese(g, oggi, modo || "passato") : "";
}

function giornoSenzaMeseVicinoA(giorno, riferimentoIso, direzione) {
  const g = Number(giorno);
  if (!Number.isInteger(g) || g < 1 || g > 31) return "";
  let anno = Number(String(riferimentoIso || "").slice(0, 4));
  let mese = Number(String(riferimentoIso || "").slice(5, 7));
  for (let i = 0; i < 48; i += 1) {
    if (g <= giorniNelMese(anno, mese)) {
      const iso = componiIso(anno, mese, g);
      if (direzione === "avanti" ? iso >= riferimentoIso : iso <= riferimentoIso) return iso;
    }
    ({ anno, mese } = meseSposta(anno, mese, direzione === "avanti" ? 1 : -1));
  }
  return "";
}

/**
 * Intervallo con soli numeri di giorno («dal 28 al 3»). Non finisce mai prima di iniziare.
 * @returns {{from:string,to:string}|null}
 */
function intervalloGiorniSenzaMese(g1, g2, oggi, modo) {
  const regola = modo || "passato";
  let from = giornoSenzaMese(g1, oggi, regola);
  let to = giornoSenzaMese(g2, oggi, regola);
  if (!from || !to) return null;
  if (from > to) {
    if (regola === "prossimo") to = giornoSenzaMeseVicinoA(g2, from, "avanti");
    else from = giornoSenzaMeseVicinoA(g1, to, "indietro");
  }
  if (!from || !to || from > to) return null;
  return { from, to };
}

/** Blocco per Gemini: senza la data di oggi l'anno verrebbe inventato. */
function istruzioneDataOggi(oggi) {
  const esteso = new Intl.DateTimeFormat("it-IT", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(oggi + "T12:00:00Z"));
  return (
    "\n\n**DATA DI OGGI**: " +
    esteso +
    " (" +
    oggi +
    "). Usa questa data per «oggi», «ieri», «la settimana scorsa» e per ogni data senza anno. " +
    "L'anno scritto dall'utente vale sempre; in un intervallo l'anno scritto su una data vale anche per l'altra. " +
    "Senza anno, per cose già fatte (ore, lavori, trattamenti, attività, movimenti) usa la data passata più vicina: " +
    "a gennaio «dicembre» è il dicembre dell'anno prima. Per un lavoro da programmare usa la prossima data utile. " +
    "Un intervallo non può finire prima di iniziare.\n"
  );
}

module.exports = {
  MESI_NUM,
  MESI_RE,
  annoIntero,
  giorniNelMese,
  componiIso,
  annoGiorno,
  annoMese,
  intervalloGiorni,
  intervalloMesi,
  normalizzaDateFrase,
  giornoDaFrase,
  giornoSenzaMese,
  numeroGiornoSenzaMeseDaFrase,
  giornoDettoDaFrase,
  dataScrittaInesistente,
  intervalloGiorniSenzaMese,
  oggiIsoRoma,
  istruzioneDataOggi,
};

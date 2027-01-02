/**
 * Riepilogo lavori e ore del giorno per Tony, allineato a Dashboard/Statistiche.
 * Sabato e domenica restano giorni di lavoro.
 */

const {
  MESI_NUM,
  MESI_RE,
  annoIntero,
  annoGiorno,
  annoMese,
  componiIso,
  giorniNelMese,
  intervalloGiorni,
  intervalloGiorniSenzaMese,
  intervalloMesi,
  giornoSenzaMese,
  normalizzaDateFrase,
} = require("./tony-anno-date");

const TZ_ROMA = "Europe/Rome";

const STATI_SOSPESI_NOTI = Object.freeze([
  "sospeso",
  "in_standby",
  "rinviato",
  "sospeso_per_assenza",
  "sospeso_maltempo",
]);

function oggiIsoRoma(now) {
  const d = now instanceof Date ? now : new Date();
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ_ROMA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function dataAIsoGiorno(val) {
  if (val == null || val === "") return "";
  if (typeof val === "string") {
    const t = val.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  }
  let d = null;
  if (val && typeof val.toDate === "function") {
    try {
      d = val.toDate();
    } catch (_) {
      d = null;
    }
  } else if (val instanceof Date) {
    d = val;
  } else if (typeof val === "object" && val.seconds != null) {
    d = new Date(Number(val.seconds) * 1000);
  } else {
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime())) d = parsed;
  }
  if (!d || Number.isNaN(d.getTime())) return "";
  return oggiIsoRoma(d);
}

function statoLavoroNorm(lav) {
  return String((lav && lav.stato) || "")
    .toLowerCase()
    .trim();
}

function causaSospensioneNorm(lav) {
  return String((lav && (lav.sospensioneCausa || lav.standbyCausa)) || "")
    .toLowerCase()
    .trim();
}

function isStatoSospesoLike(stato) {
  const s = String(stato || "")
    .toLowerCase()
    .trim();
  return s.startsWith("sospeso") || s === "in_standby" || s === "rinviato";
}

/**
 * @returns {"assenza"|"rinviato"|"sospeso"|null}
 */
function tipoSospensioneLavoro(lav) {
  if (!lav) return null;
  const stato = statoLavoroNorm(lav);
  const causa = causaSospensioneNorm(lav);
  if (!isStatoSospesoLike(stato)) return null;
  if (
    stato === "in_standby" ||
    stato === "sospeso_per_assenza" ||
    stato === "sospeso_assenza" ||
    stato.includes("assenza")
  ) {
    return "assenza";
  }
  if (stato === "rinviato" || stato === "sospeso_maltempo" || causa.startsWith("maltempo")) {
    return "rinviato";
  }
  return "sospeso";
}

function lavoroDelGiorno(lav, giorno) {
  const inizio = dataAIsoGiorno(lav.dataInizio);
  const fine = dataAIsoGiorno(lav.dataFine || lav.completatoIl || lav.approvatoIl);
  const stessoGiorno = !!(giorno && inizio === giorno);
  const chiusoOggi = !!(giorno && fine === giorno);
  return stessoGiorno || chiusoOggi;
}

function isoInRange(iso, from, to) {
  const d = String(iso || "");
  if (!d || !from || !to) return false;
  return d >= from && d <= to;
}

function lavoroNelPeriodo(lav, from, to) {
  const inizio = dataAIsoGiorno(lav.dataInizio);
  const fine = dataAIsoGiorno(lav.dataFine || lav.completatoIl || lav.approvatoIl);
  return isoInRange(inizio, from, to) || isoInRange(fine, from, to);
}

function addDaysIso(iso, delta) {
  const raw = String(iso || "").trim();
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Number(delta || 0)));
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, "0");
  const da = String(d.getUTCDate()).padStart(2, "0");
  return y + "-" + mo + "-" + da;
}

function weekdayUtcIso(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
}

function lunediSettimanaIso(iso) {
  const wd = weekdayUtcIso(iso);
  if (wd == null) return iso;
  const delta = wd === 0 ? -6 : 1 - wd;
  return addDaysIso(iso, delta);
}

const GIORNI_SETTIMANA = Object.freeze({
  lunedi: 1,
  martedi: 2,
  mercoledi: 3,
  giovedi: 4,
  venerdi: 5,
  sabato: 6,
  domenica: 0,
});

function isoGiornoSettimana(oggi, targetWd, scorso) {
  const wd = weekdayUtcIso(oggi);
  if (wd == null) return oggi;
  let delta = targetWd - wd;
  if (scorso) {
    if (delta >= 0) delta -= 7;
  } else if (delta > 0) {
    delta -= 7;
  }
  return addDaysIso(oggi, delta);
}

function etichettaGiornoIso(iso, oggi) {
  if (iso === oggi) return "Oggi";
  if (iso === addDaysIso(oggi, -1)) return "Ieri";
  if (iso === addDaysIso(oggi, -2)) return "L'altro ieri";
  const parts = String(iso || "").split("-");
  if (parts.length !== 3) return "Il giorno";
  return "Il " + parts[2] + "/" + parts[1] + "/" + parts[0];
}

function periodoConEtichetta(tipo, from, to, prefisso) {
  return { tipo, from, to, etichetta: prefisso, prefisso };
}

function isAltroIeriMsg(m) {
  return /\b(?:(?:dell|all|l)?altro ieri|l altro ieri|ieri laltro|ieri l altro|avantieri)\b/.test(m);
}

const DA_INTERVALLO_RE = "\\b(?:dal|da|tra(?:\\s+il)?|fra(?:\\s+il)?)\\s+";
const A_INTERVALLO_RE = "\\s+(?:al|a|e(?:\\s+il)?)\\s+";
const GIORNO_NUMERICO_RE = "(\\d{1,2})[\\/\\-](\\d{1,2})(?:[\\/\\-](\\d{2,4}))?";
const GIORNO_NOMINATO_RE = "(\\d{1,2})\\s+(" + MESI_RE + ")(?:\\s+(\\d{4}))?";
const RE_INTERVALLO_NUMERICO = new RegExp(DA_INTERVALLO_RE + GIORNO_NUMERICO_RE + A_INTERVALLO_RE + GIORNO_NUMERICO_RE + "\\b");
const RE_INTERVALLO_NOMINATO = new RegExp(DA_INTERVALLO_RE + GIORNO_NOMINATO_RE + A_INTERVALLO_RE + GIORNO_NOMINATO_RE + "\\b");
const RE_INTERVALLO_STESSO_MESE = new RegExp(DA_INTERVALLO_RE + "(\\d{1,2})" + A_INTERVALLO_RE + GIORNO_NOMINATO_RE + "\\b");
const RE_INTERVALLO_MESI = new RegExp(
  "\\b(?:da(?:l)?(?:\\s+mese\\s+di)?|tra|fra)\\s+(" +
    MESI_RE +
    ")(?:\\s+(\\d{4}))?\\s+(?:a(?:l)?(?:\\s+mese\\s+di)?|e)\\s+(" +
    MESI_RE +
    ")(?:\\s+(\\d{4}))?\\b"
);

function periodoIntervallo(estremi) {
  return estremi ? periodoConEtichetta("intervallo", estremi.from, estremi.to, "Nel periodo") : null;
}

function intervalloDaMatchNumerico(x, oggi) {
  return periodoIntervallo(intervalloGiorni({ g1: x[1], m1: x[2], a1: x[3], g2: x[4], m2: x[5], a2: x[6] }, oggi));
}

function intervalloDaMatchNominato(x, oggi) {
  return periodoIntervallo(
    intervalloGiorni({ g1: x[1], m1: MESI_NUM[x[2]], a1: x[3], g2: x[4], m2: MESI_NUM[x[5]], a2: x[6] }, oggi)
  );
}

function intervalloDaMatchStessoMese(x, oggi) {
  return periodoIntervallo(intervalloGiorni({ g1: x[1], g2: x[2], m2: MESI_NUM[x[3]], a2: x[4] }, oggi));
}

function parseIntervalloPeriodo(msg, oggiIso) {
  const oggi = String(oggiIso || oggiIsoRoma());
  const m = normalizzaDateFrase(normalizeIntentMsg(msg), oggi);
  const numerico = m.match(RE_INTERVALLO_NUMERICO);
  if (numerico) return intervalloDaMatchNumerico(numerico, oggi);
  const stessoMese = m.match(RE_INTERVALLO_STESSO_MESE);
  if (stessoMese) return intervalloDaMatchStessoMese(stessoMese, oggi);
  const nominato = m.match(RE_INTERVALLO_NOMINATO);
  if (nominato) return intervalloDaMatchNominato(nominato, oggi);
  const soloGiorni = m.match(/\b(?:dal|da|tra(?:\s+il)?|fra(?:\s+il)?)\s+(\d{1,2})\s+(?:al|a|e(?:\s+il)?)\s+(\d{1,2})\b(?!\s*(?:\/|[.\-]|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre))/);
  if (!soloGiorni) return null;
  return periodoIntervallo(intervalloGiorniSenzaMese(soloGiorni[1], soloGiorni[2], oggi, "passato"));
}

function periodoIncludeOggi(periodo, oggi) {
  if (!periodo || !periodo.from || !periodo.to || !oggi) return true;
  return periodo.from <= oggi && oggi <= periodo.to;
}

function oggiRiferimentoRiepilogo(giornoIsoOrPeriodo, oggiEsplicito) {
  if (oggiEsplicito) return String(oggiEsplicito).trim();
  if (typeof giornoIsoOrPeriodo === "string" && String(giornoIsoOrPeriodo).trim()) {
    return String(giornoIsoOrPeriodo).trim();
  }
  return oggiIsoRoma();
}

function periodoOggiDefault(oggi) {
  return periodoConEtichetta("oggi", oggi, oggi, "Oggi");
}

function periodoSettimanaScorsa(oggi) {
  const from = addDaysIso(lunediSettimanaIso(oggi), -7);
  return periodoConEtichetta("settimana_scorsa", from, addDaysIso(from, 6), "La settimana scorsa");
}

function periodoQuestaSettimana(oggi) {
  const from = lunediSettimanaIso(oggi);
  return periodoConEtichetta("settimana", from, addDaysIso(from, 6), "Questa settimana");
}

function periodoMeseScorso(oggi) {
  let yPrev = Number(oggi.slice(0, 4));
  let moPrev = Number(oggi.slice(5, 7)) - 1;
  if (moPrev === 0) {
    moPrev = 12;
    yPrev -= 1;
  }
  const from = String(yPrev) + "-" + String(moPrev).padStart(2, "0") + "-01";
  const last = new Date(Date.UTC(yPrev, moPrev, 0)).getUTCDate();
  const to = String(yPrev) + "-" + String(moPrev).padStart(2, "0") + "-" + String(last).padStart(2, "0");
  return periodoConEtichetta("mese_scorso", from, to, "Il mese scorso");
}

function periodoQuestoMese(oggi) {
  const from = oggi.slice(0, 8) + "01";
  const y = Number(oggi.slice(0, 4));
  const mo = Number(oggi.slice(5, 7));
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const to = oggi.slice(0, 8) + String(last).padStart(2, "0");
  return periodoConEtichetta("mese", from, to, "Questo mese");
}

function periodoDaGiornoIso(iso, oggi) {
  return periodoConEtichetta(iso === oggi ? "oggi" : "giorno", iso, iso, etichettaGiornoIso(iso, oggi));
}

/** Giorno detto per mese e numero; senza anno è l'ultimo già passato. */
function periodoGiornoDetto(giorno, mese, anno, oggi) {
  const g = Number(giorno);
  const m = Number(mese);
  if (g < 1 || g > 31 || m < 1 || m > 12) return null;
  return periodoDaGiornoIso(componiIso(annoIntero(anno) || annoGiorno(g, m, oggi), m, g), oggi);
}

function periodoMeseNominato(nomeMese, annoEsplicito, oggi) {
  const mese = MESI_NUM[nomeMese];
  const anno = annoIntero(annoEsplicito) || annoMese(mese, oggi);
  const prefisso = String(anno) === oggi.slice(0, 4) ? "A " + nomeMese : "A " + nomeMese + " " + anno;
  return periodoConEtichetta(
    "mese_nominato",
    componiIso(anno, mese, 1),
    componiIso(anno, mese, giorniNelMese(anno, mese)),
    prefisso
  );
}

/**
 * Estrae tutti i periodi citati, nell'ordine della frase.
 * Non spezza un intervallo «dal … al …» né «l'altro ieri» in periodi falsi.
 * @returns {Array<{tipo:string, from:string, to:string, etichetta:string, prefisso:string}>}
 */
function parsePeriodiRiepilogo(msg, oggiIso) {
  const oggi = String(oggiIso || oggiIsoRoma());
  const m = normalizzaDateFrase(normalizeIntentMsg(msg), oggi);
  if (!m) return [];
  const hits = [];
  const used = [];

  function overlaps(start, end) {
    return used.some((span) => start < span[1] && end > span[0]);
  }

  function take(re, builder) {
    const rx = new RegExp(re.source, re.flags.indexOf("g") >= 0 ? re.flags : re.flags + "g");
    let match;
    while ((match = rx.exec(m))) {
      const start = match.index;
      const end = start + match[0].length;
      if (!match[0]) {
        rx.lastIndex += 1;
        continue;
      }
      if (overlaps(start, end)) continue;
      const periodo = builder(match);
      if (!periodo || !periodo.from || !periodo.to) continue;
      hits.push({ start, periodo });
      used.push([start, end]);
    }
  }

  take(RE_INTERVALLO_NUMERICO, (match) => intervalloDaMatchNumerico(match, oggi));
  take(RE_INTERVALLO_NOMINATO, (match) => intervalloDaMatchNominato(match, oggi));
  take(RE_INTERVALLO_STESSO_MESE, (match) => intervalloDaMatchStessoMese(match, oggi));
  take(RE_INTERVALLO_MESI, (match) =>
    periodoIntervallo(
      intervalloMesi({ m1: MESI_NUM[match[1]], a1: match[2], m2: MESI_NUM[match[3]], a2: match[4] }, oggi)
    )
  );
  take(/\b(?:dal|da|tra(?:\s+il)?|fra(?:\s+il)?)\s+(\d{1,2})\s+(?:al|a|e(?:\s+il)?)\s+(\d{1,2})\b(?!\s*(?:\/|[.\-]|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre))/, (match) =>
    periodoIntervallo(intervalloGiorniSenzaMese(match[1], match[2], oggi, "passato"))
  );
  take(/\bultimi\s+(\d{1,3})\s+giorni\b/, (match) => {
    const nGiorni = Number(match[1]);
    if (!(nGiorni > 0)) return null;
    return periodoConEtichetta(
      "ultimi",
      addDaysIso(oggi, 1 - nGiorni),
      oggi,
      nGiorni === 1 ? "Oggi" : "Negli ultimi " + nGiorni + " giorni"
    );
  });
  take(/\b(?:(?:dell|all|l)?altro ieri|l altro ieri|ieri laltro|ieri l altro|avantieri)\b/, () => {
    const altroIeri = addDaysIso(oggi, -2);
    return periodoConEtichetta("altro_ieri", altroIeri, altroIeri, "L'altro ieri");
  });
  take(/\bsettimana\s+(scorsa|passata)\b|\b(scorsa|passata)\s+settimana\b/, () => periodoSettimanaScorsa(oggi));
  take(/\bmese\s+(scorso|passato)\b|\b(scorso|passato)\s+mese\b/, () => periodoMeseScorso(oggi));
  take(/\bieri\b/, () => {
    const ieri = addDaysIso(oggi, -1);
    return periodoConEtichetta("ieri", ieri, ieri, "Ieri");
  });
  take(/\b(questa\s+)?settimana\b|\bsettimanale\b/, () => periodoQuestaSettimana(oggi));
  take(/\b(questo\s+)?mese\b|\bmensile\b/, () => periodoQuestoMese(oggi));
  take(/\boggi\b|\bgiornata di oggi\b/, () => periodoOggiDefault(oggi));
  take(/\b(lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica)(?:\s+(scorso|passato))?\b/, (match) => {
    const giornoWd = isoGiornoSettimana(oggi, GIORNI_SETTIMANA[match[1]], !!match[2]);
    return periodoDaGiornoIso(giornoWd, oggi);
  });
  take(/\b(\d{4})-(\d{2})-(\d{2})\b/, (match) => periodoDaGiornoIso(match[1] + "-" + match[2] + "-" + match[3], oggi));
  take(new RegExp("\\b" + GIORNO_NOMINATO_RE + "\\b"), (match) =>
    periodoGiornoDetto(match[1], MESI_NUM[match[2]], match[3], oggi)
  );
  take(new RegExp("\\b" + GIORNO_NUMERICO_RE + "\\b"), (match) =>
    periodoGiornoDetto(match[1], match[2], match[3], oggi)
  );
  take(/\b(?:il|del)\s+(\d{1,2})\b(?!\s*(?:\/|[.\-]|\d|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|giorn|ore|ora)\b)/, (match) => {
    const iso = giornoSenzaMese(match[1], oggi, "passato");
    return iso ? periodoDaGiornoIso(iso, oggi) : null;
  });
  take(
    new RegExp(
      "\\b(?:(?:a|di|del|nel|nello)\\s+)?(?:mese\\s+di\\s+)?(" + MESI_RE + ")(?:\\s+(\\d{4}))?\\b"
    ),
    (match) => periodoMeseNominato(match[1], match[2], oggi)
  );

  hits.sort((a, b) => a.start - b.start);
  const out = [];
  const seen = new Set();
  hits.forEach((hit) => {
    const key = hit.periodo.from + ".." + hit.periodo.to;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(hit.periodo);
  });
  return out;
}

function parsePeriodoRiepilogo(msg, oggiIso) {
  const oggi = String(oggiIso || oggiIsoRoma());
  const periodi = parsePeriodiRiepilogo(msg, oggi);
  if (periodi.length) return periodi[0];
  return periodoOggiDefault(oggi);
}

function contaTipiSospensione(list) {
  const out = { sospeso: 0, assenza: 0, rinviato: 0, totale: 0 };
  (Array.isArray(list) ? list : []).forEach((lav) => {
    const tipo = tipoSospensioneLavoro(lav);
    if (!tipo) return;
    out[tipo] += 1;
    out.totale += 1;
  });
  return out;
}

function unisciLavoriPerId(liste) {
  const map = new Map();
  (Array.isArray(liste) ? liste : []).forEach((list) => {
    (Array.isArray(list) ? list : []).forEach((lav) => {
      if (!lav) return;
      const id = lav.id != null ? String(lav.id) : "";
      if (id) {
        map.set(id, Object.assign({}, map.get(id) || {}, lav));
      } else {
        map.set("anon-" + map.size, lav);
      }
    });
  });
  return Array.from(map.values());
}

function statoLavoroApertoNorm(lav) {
  return statoLavoroNorm(lav).replace(/\s+/g, "_");
}

/**
 * Riepilogo globale dei lavori ancora aperti (non completati e non annullati).
 * I lavori `assegnato` / `da_pianificare` entrano in `assegnati` e in `totaleAperti`.
 * @param {object[]} lavori
 * @returns {{
 *   assegnati: number,
 *   inCorso: number,
 *   inAttesaApprovazione: number,
 *   sospesiSemplici: number,
 *   sospesiPerAssenza: number,
 *   rinviati: number,
 *   totaleAperti: number
 * }}
 */
function contaLavoriApertiRiepilogo(lavori) {
  const out = {
    assegnati: 0,
    inCorso: 0,
    inAttesaApprovazione: 0,
    sospesiSemplici: 0,
    sospesiPerAssenza: 0,
    rinviati: 0,
    totaleAperti: 0,
  };
  (Array.isArray(lavori) ? lavori : []).forEach((lav) => {
    if (!lav) return;
    const stato = statoLavoroApertoNorm(lav);
    if (stato === "completato" || stato === "annullato") return;
    const tipoSosp = tipoSospensioneLavoro(lav);
    if (tipoSosp === "assenza") out.sospesiPerAssenza += 1;
    else if (tipoSosp === "rinviato") out.rinviati += 1;
    else if (tipoSosp === "sospeso") out.sospesiSemplici += 1;
    else if (stato === "in_corso") out.inCorso += 1;
    else if (stato === "completato_da_approvare" || stato === "in_attesa_approvazione") {
      out.inAttesaApprovazione += 1;
    } else {
      out.assegnati += 1;
    }
    out.totaleAperti += 1;
  });
  return out;
}

function contaLavoriGiorno(lavori, giornoIso, periodo) {
  const giorno = String(giornoIso || "").trim();
  const usaPeriodo = !!(periodo && periodo.from && periodo.to);
  const from = usaPeriodo ? periodo.from : giorno;
  const to = usaPeriodo ? periodo.to : giorno;
  let attivi = 0;
  let sospesi = 0;
  let sospesiSemplici = 0;
  let sospesiPerAssenza = 0;
  let rinviati = 0;
  let completati = 0;
  const aperti = [];
  (Array.isArray(lavori) ? lavori : []).forEach((lav) => {
    if (!lav) return;
    const tipoSosp = tipoSospensioneLavoro(lav);
    if (tipoSosp) aperti.push(lav);
    if (usaPeriodo ? !lavoroNelPeriodo(lav, from, to) : !lavoroDelGiorno(lav, giorno || from)) return;
    const stato = statoLavoroNorm(lav);
    if (stato === "completato" || stato === "completato_da_approvare") completati += 1;
    else if (tipoSosp === "assenza") {
      sospesiPerAssenza += 1;
      sospesi += 1;
    } else if (tipoSosp === "rinviato") {
      rinviati += 1;
    } else if (tipoSosp === "sospeso") {
      sospesiSemplici += 1;
      sospesi += 1;
    } else if (stato !== "annullato") attivi += 1;
  });
  const sospesiAperti = contaTipiSospensione(aperti);
  return {
    attivi,
    sospesi,
    sospesiSemplici,
    sospesiPerAssenza,
    rinviati,
    completati,
    totale: attivi + sospesi + rinviati + completati,
    sospesiAperti,
  };
}

function conteggioSospesiLikeDelGiorno(conteggio) {
  const c = conteggio || {};
  return Number(c.sospesi || 0) + Number(c.rinviati || 0);
}

function oreNetteRiga(riga) {
  const n = Number(riga && riga.oreNette);
  return Number.isFinite(n) ? n : 0;
}

function sommaOreGiorno(righe, giornoIso, periodo) {
  const giorno = String(giornoIso || "").trim();
  const usaPeriodo = !!(periodo && periodo.from && periodo.to);
  const from = usaPeriodo ? periodo.from : giorno;
  const to = usaPeriodo ? periodo.to : giorno;
  let validate = 0;
  let daValidare = 0;
  (Array.isArray(righe) ? righe : []).forEach((r) => {
    if (!r) return;
    if (String(r.stato || "") === "rifiutate") return;
    const iso = dataAIsoGiorno(r.data);
    if (usaPeriodo) {
      if (!isoInRange(iso, from, to)) return;
    } else if (iso !== (giorno || from)) return;
    const ore = oreNetteRiga(r);
    if (String(r.stato || "") === "validate") validate += ore;
    else daValidare += ore;
  });
  const round = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  validate = round(validate);
  daValidare = round(daValidare);
  return {
    validate,
    daValidare,
    totale: round(validate + daValidare),
  };
}

function nomeLavoroElenco(lav) {
  const nome = String((lav && (lav.nome || lav.titolo || lav.tipoLavoro)) || "").trim();
  if (nome) return nome;
  return lav && lav.id ? "lavoro " + lav.id : "lavoro senza nome";
}

function elencaLavoriSospesiAperti(lavori) {
  return (Array.isArray(lavori) ? lavori : [])
    .map((lav) => {
      const tipo = tipoSospensioneLavoro(lav);
      if (!tipo) return null;
      return {
        id: lav.id || null,
        nome: nomeLavoroElenco(lav),
        stato: lav.stato || "",
        tipoSospensione: tipo,
        sospensioneCausa: lav.sospensioneCausa || lav.standbyCausa || null,
        dataInizio: dataAIsoGiorno(lav.dataInizio) || null,
      };
    })
    .filter(Boolean);
}

function normalizzaPeriodoRiepilogo(giornoIsoOrPeriodo) {
  if (giornoIsoOrPeriodo && typeof giornoIsoOrPeriodo === "object") {
    const from = String(giornoIsoOrPeriodo.from || giornoIsoOrPeriodo.giorno || oggiIsoRoma());
    const to = String(giornoIsoOrPeriodo.to || from);
    return {
      tipo: giornoIsoOrPeriodo.tipo || (from === to ? "oggi" : "intervallo"),
      from,
      to,
      etichetta: giornoIsoOrPeriodo.etichetta || giornoIsoOrPeriodo.prefisso || (from === to ? "Oggi" : "Nel periodo"),
      prefisso: giornoIsoOrPeriodo.prefisso || giornoIsoOrPeriodo.etichetta || (from === to ? "Oggi" : "Nel periodo"),
    };
  }
  const giorno = String(giornoIsoOrPeriodo || oggiIsoRoma()).trim();
  return { tipo: "oggi", from: giorno, to: giorno, etichetta: "Oggi", prefisso: "Oggi" };
}

function buildRiepilogoLavoriOreGiorno(lavori, oreRighe, giornoIsoOrPeriodo, oggiRiferimento) {
  const periodo = normalizzaPeriodoRiepilogo(giornoIsoOrPeriodo);
  const oggi = oggiRiferimentoRiepilogo(giornoIsoOrPeriodo, oggiRiferimento);
  const lista = Array.isArray(lavori) ? lavori : [];
  return {
    giorno: oggi,
    periodo,
    lavoriOggi: contaLavoriGiorno(lista, oggi, periodo),
    oreOggi: sommaOreGiorno(oreRighe, oggi, periodo),
    lavoriSospesiAperti: elencaLavoriSospesiAperti(lista),
    lavoriApertiRiepilogo: contaLavoriApertiRiepilogo(lista),
  };
}

function chiaveLavoroGiorno(lavoroId, data) {
  return String(lavoroId) + "|" + dataAIsoGiorno(data);
}

function unisciOreOperaiEAttivita(oreOperai, attivita) {
  const righe = [];
  const coperti = new Set();
  (Array.isArray(oreOperai) ? oreOperai : []).forEach((r) => {
    if (!r) return;
    righe.push(r);
    if (r.lavoroId) coperti.add(chiaveLavoroGiorno(r.lavoroId, r.data));
  });
  (Array.isArray(attivita) ? attivita : []).forEach((a) => {
    if (!a) return;
    const lavoroId = a.lavoroId != null ? String(a.lavoroId) : "";
    if (lavoroId && coperti.has(chiaveLavoroGiorno(lavoroId, a.data))) return;
    const ore = a.oreNette != null ? a.oreNette : a.ore;
    righe.push({
      id: a.id || null,
      data: a.data,
      oreNette: ore,
      stato: "validate",
      fonte: "attivita",
      lavoroId: lavoroId || null,
    });
  });
  return righe;
}

function formatOreItaliane(n) {
  const x = Number(n);
  if (!Number.isFinite(x) || x < 0) return "0";
  const rounded = Math.round((x + Number.EPSILON) * 100) / 100;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-9) return String(Math.round(rounded));
  return String(rounded).replace(".", ",");
}

function joinPartiItaliane(list) {
  if (!list.length) return "";
  if (list.length === 1) return list[0];
  if (list.length === 2) return list[0] + " e " + list[1];
  return list.slice(0, -1).join(", ") + " e " + list[list.length - 1];
}

function fraseConteggio(n, uno, molti) {
  const x = Number(n || 0);
  if (x <= 0) return "";
  return x === 1 ? "1 " + uno : x + " " + molti;
}

function partiSospesi(conteggio, prefissoAperti) {
  const c = conteggio || {};
  const parti = [];
  const semplici = Number(c.sospesiSemplici != null ? c.sospesiSemplici : c.sospeso || 0);
  const assenza = Number(c.sospesiPerAssenza != null ? c.sospesiPerAssenza : c.assenza || 0);
  const rinviati = Number(c.rinviati != null ? c.rinviati : c.rinviato || 0);
  if (semplici > 0) parti.push(fraseConteggio(semplici, "sospeso", "sospesi"));
  if (assenza > 0) parti.push(fraseConteggio(assenza, "sospeso per assenza", "sospesi per assenza"));
  if (rinviati > 0) parti.push(fraseConteggio(rinviati, "rinviato", "rinviati"));
  if (!parti.length && Number(c.sospesi || c.totale || 0) > 0) {
    const n = Number(c.sospesi || c.totale || 0);
    parti.push(fraseConteggio(n, "sospeso", "sospesi"));
  }
  if (prefissoAperti && parti.length) return parti;
  return parti;
}

function fraseLavori(conteggio) {
  const c = conteggio || { attivi: 0, sospesi: 0, completati: 0, totale: 0 };
  const tot = Number(c.totale || 0);
  const aperti = c.sospesiAperti || {};
  const extraAperti = Math.max(0, Number(aperti.totale || 0) - conteggioSospesiLikeDelGiorno(c));
  if (tot <= 0 && extraAperti <= 0) return "0 lavori";
  const parti = [];
  if (c.attivi > 0) parti.push(c.attivi === 1 ? "1 attivo" : c.attivi + " attivi");
  partiSospesi(c).forEach((p) => parti.push(p));
  if (c.completati > 0) parti.push(c.completati === 1 ? "1 completato" : c.completati + " completati");
  const testa = tot <= 0 ? "0 lavori di oggi" : tot === 1 ? "1 lavoro" : tot + " lavori";
  let text;
  if (tot > 0 && parti.length === 1 && tot === (c.attivi || c.sospesi || c.rinviati || c.completati) && extraAperti <= 0) {
    if (c.attivi === tot) text = tot === 1 ? "1 lavoro attivo" : tot + " lavori attivi";
    else if (c.sospesi === tot && !c.sospesiPerAssenza && !c.rinviati) {
      text = tot === 1 ? "1 lavoro sospeso" : tot + " lavori sospesi";
    } else if (c.rinviati === tot) {
      text = tot === 1 ? "1 lavoro rinviato" : tot + " lavori rinviati";
    } else if (c.completati === tot) text = tot === 1 ? "1 lavoro completato" : tot + " lavori completati";
    else text = testa + " (" + joinPartiItaliane(parti) + ")";
  } else if (!parti.length) {
    text = testa;
  } else if (tot <= 0) {
    text = testa;
  } else {
    text = testa + " (" + joinPartiItaliane(parti) + ")";
  }
  return text;
}

function fraseSospesiGiorniPrecedenti(conteggio) {
  const c = conteggio || {};
  const aperti = c.sospesiAperti || {};
  const extraAperti = Math.max(0, Number(aperti.totale || 0) - conteggioSospesiLikeDelGiorno(c));
  if (extraAperti <= 0) return "";
  const extraAssenza = Math.max(0, Number(aperti.assenza || 0) - Number(c.sospesiPerAssenza || 0));
  const extraSemplici = Math.max(0, Number(aperti.sospeso || 0) - Number(c.sospesiSemplici || 0));
  const extraRinviati = Math.max(0, Number(aperti.rinviato || 0) - Number(c.rinviati || 0));
  const extraSospesi = extraSemplici + extraAssenza;
  const testaParti = [];
  if (extraSospesi > 0) testaParti.push(fraseConteggio(extraSospesi, "lavoro sospeso", "lavori sospesi"));
  if (extraRinviati > 0) testaParti.push(fraseConteggio(extraRinviati, "lavoro rinviato", "lavori rinviati"));
  if (!testaParti.length) testaParti.push(fraseConteggio(extraAperti, "lavoro sospeso", "lavori sospesi"));
  const testaLista = joinPartiItaliane(testaParti);
  const verbo = extraAperti === 1 ? "Resta aperto anche " : "Restano aperti anche ";
  const extraParti = [];
  if (extraSemplici > 0) extraParti.push(fraseConteggio(extraSemplici, "sospeso", "sospesi"));
  if (extraAssenza > 0) extraParti.push(fraseConteggio(extraAssenza, "sospeso per assenza", "sospesi per assenza"));
  if (extraRinviati > 0) extraParti.push(fraseConteggio(extraRinviati, "rinviato", "rinviati"));
  const extraTxt = extraParti.length ? joinPartiItaliane(extraParti) : testaLista;
  return " " + verbo + testaLista + " dei giorni precedenti (" + extraTxt + ").";
}

function fraseOre(oreOggi, opts) {
  const o = oreOggi || { validate: 0, daValidare: 0, totale: 0 };
  const wantsValidate = opts && opts.wantsValidate;
  const wantsDaValidare = opts && opts.wantsDaValidare;
  if (wantsValidate && !wantsDaValidare) {
    const n = Number(o.validate || 0);
    if (n <= 0) return "0 ore validate";
    return formatOreItaliane(n) + (n === 1 ? " ora validata" : " ore validate");
  }
  if (wantsDaValidare && !wantsValidate) {
    const n = Number(o.daValidare || 0);
    if (n <= 0) return "0 ore da validare";
    return formatOreItaliane(n) + (n === 1 ? " ora da validare" : " ore da validare");
  }
  const v = Number(o.validate || 0);
  const d = Number(o.daValidare || 0);
  if (wantsValidate && wantsDaValidare) {
    return (
      formatOreItaliane(v) +
      (v === 1 ? " ora validata" : " ore validate") +
      " e " +
      formatOreItaliane(d) +
      (d === 1 ? " ora da validare" : " ore da validare")
    );
  }
  const tot = Number(o.totale || 0);
  const base = tot === 1 ? "1 ora registrata" : formatOreItaliane(tot) + " ore registrate";
  return (
    base +
    " (" +
    formatOreItaliane(v) +
    (v === 1 ? " validata" : " validate") +
    " e " +
    formatOreItaliane(d) +
    " da validare)"
  );
}

function normalizzaTrattiniTraParole(text) {
  return String(text || "").replace(/([a-z])-([a-z])/g, "$1 $2");
}

function normalizeIntentMsg(text) {
  return normalizzaTrattiniTraParole(
    String(text || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[''`´’]/g, "")
      .replace(/[?!.,;:]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

/** true se il giorno detto è oggi, false se è un altro, null se non c'è. */
function parseDataEsplicitaOggi(msg, giornoIso) {
  const oggi = String(giornoIso || "");
  const m = normalizzaDateFrase(msg, oggi);
  const iso = m.match(/\b\d{4}-\d{2}-\d{2}\b/);
  if (iso) return iso[0] === oggi;
  const nominato = m.match(new RegExp("\\b" + GIORNO_NOMINATO_RE + "\\b"));
  const x = nominato || m.match(new RegExp("\\b" + GIORNO_NUMERICO_RE + "\\b"));
  if (!x) return null;
  const periodo = periodoGiornoDetto(x[1], nominato ? MESI_NUM[x[2]] : x[2], x[3], oggi);
  return !!periodo && periodo.from === oggi;
}

function isRichiestaConteggioLavoriOre(m, wantsValidate, wantsDaValidare, parlaDiPeriodo) {
  if (wantsValidate || wantsDaValidare) return true;
  if (/\b(quant[ie]|numero|risultano|risulta|ci sono|stato)\b/.test(m)) return true;
  if (/\b(dimmi|dammi|mostrami|fammi sapere|riepilogo|resoconto|totale)\b/.test(m)) return true;
  if (/\blavor/.test(m) && /\bore\b/.test(m)) return true;
  if (parlaDiPeriodo && (/\blavor/.test(m) || /\bore\b/.test(m))) return true;
  return false;
}

/**
 * @returns {{ wantsLavori: boolean, wantsOre: boolean, wantsValidate: boolean, wantsDaValidare: boolean }|null}
 */
function tonyWantsRiepilogoLavoriOreOggi(text, giornoIso) {
  const raw = String(text || "");
  const m = normalizeIntentMsg(raw);
  if (!m) return null;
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

  const giorno = String(giornoIso || oggiIsoRoma());
  const periodiTrovati = parsePeriodiRiepilogo(m, giorno);
  const periodi = periodiTrovati.length ? periodiTrovati : [periodoOggiDefault(giorno)];
  const periodo = periodi[0];
  const dataOk = parseDataEsplicitaOggi(m, giorno);
  if (
    dataOk === false &&
    periodo.tipo === "oggi" &&
    periodi.length < 2 &&
    !/\b(ieri|altro ieri|avantieri|settimana|settimanale|mese|mensile|dal|tra|ultimi|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b/.test(m)
  ) {
    return null;
  }

  const parlaDiPeriodo =
    periodi.length >= 2 ||
    periodo.tipo !== "oggi" ||
    /\boggi\b/.test(m) ||
    /\bgiornata di oggi\b/.test(m) ||
    dataOk === true;
  if (!parlaDiPeriodo) return null;

  const wantsLavori = /\blavor/.test(m);
  const wantsOre = /\bore\b/.test(m);
  const wantsDaValidare = /\bda\s+valid/.test(m) || /\bin\s+attesa\s+di\s+valid/.test(m);
  const wantsValidate = /\bvalidat/.test(m);
  if (!wantsLavori && !wantsOre && !wantsValidate && !wantsDaValidare) return null;

  if (!isRichiestaConteggioLavoriOre(m, wantsValidate, wantsDaValidare || /\bvalid/.test(m), parlaDiPeriodo)) return null;

  return {
    wantsLavori,
    wantsOre: wantsOre || wantsValidate || wantsDaValidare,
    wantsValidate,
    wantsDaValidare,
    periodo,
    periodi,
  };
}

function tonyWantsElencoLavoriSospesi(text) {
  const m = normalizeIntentMsg(text);
  if (!m) return false;
  if (/\b(segna|registra|crea|nuovo|apri|portami|riprendi|ripresa)\b/.test(m)) return false;
  const parlaSospesi = /\bsospes/.test(m) || /\bin\s+standby\b/.test(m) || /\brinvi/.test(m);
  if (!parlaSospesi) return false;
  if (/\b(quali|elenco|elenca|lista|quali sono)\b/.test(m)) return true;
  if (/\bsospes[oi]\s+per\s+assenza\b/.test(m) && /\bsospes/.test(m)) return true;
  if (/\bsemplicemente\s+sospes/.test(m)) return true;
  return /\blavor/.test(m) && /\b(quali|elenco|elenca)\b/.test(m);
}

function formatElencoLavoriSospesiReply(elenco, message) {
  const list = Array.isArray(elenco) ? elenco : [];
  const assenza = list.filter((x) => x && x.tipoSospensione === "assenza");
  const semplici = list.filter((x) => x && x.tipoSospensione === "sospeso");
  const rinviati = list.filter((x) => x && x.tipoSospensione === "rinviato");
  const m = normalizeIntentMsg(message);
  const soloAssenza = /\bper\s+assenza\b/.test(m) && !/\bsemplicemente\s+sospes/.test(m) && !/\bquali semplicemente\b/.test(m);
  const soloSemplici = /\bsemplicemente\s+sospes/.test(m) && !/\bper\s+assenza\b/.test(m);

  function nomi(arr) {
    return arr.map((x) => x.nome).filter(Boolean);
  }

  if (!list.length) return "Non risultano lavori sospesi aperti.";

  const parti = [];
  if (!soloSemplici) {
    if (!assenza.length) parti.push("Nessun lavoro è sospeso per assenza.");
    else parti.push("Sospesi per assenza: " + joinPartiItaliane(nomi(assenza)) + ".");
  }
  if (!soloAssenza) {
    if (!semplici.length) parti.push("Nessun lavoro è semplicemente sospeso.");
    else parti.push("Semplicemente sospesi: " + joinPartiItaliane(nomi(semplici)) + ".");
  }
  if (!soloAssenza && !soloSemplici && rinviati.length) {
    parti.push("Rinviati: " + joinPartiItaliane(nomi(rinviati)) + ".");
  }
  return parti.join(" ");
}

function formatRiepilogoLavoriOreOggiReply(parsed, riepilogo) {
  const p = parsed || {};
  const r = riepilogo || {};
  if (Array.isArray(r.periodi) && r.periodi.length >= 2) {
    return r.periodi
      .map((uno) => formatRiepilogoLavoriOreOggiReply(p, uno))
      .filter(Boolean)
      .join(" ");
  }
  const wantsLavori = p.wantsLavori === true;
  const wantsOre = p.wantsOre === true;
  if (!wantsLavori && !wantsOre) return "";
  const lavori = r.lavoriOggi || { attivi: 0, sospesi: 0, completati: 0, totale: 0 };
  const ore = r.oreOggi || { validate: 0, daValidare: 0, totale: 0 };
  const totLav = Number(lavori.totale || 0);
  const totOre = Number(ore.totale || 0);
  const prefisso = (r.periodo && (r.periodo.prefisso || r.periodo.etichetta)) || (p.periodo && (p.periodo.prefisso || p.periodo.etichetta)) || "Oggi";
  const periodoRif = r.periodo || p.periodo;
  const periodoDiOggi = periodoIncludeOggi(periodoRif, r.giorno);
  const extraSospesi = periodoDiOggi
    ? Math.max(
        0,
        Number((lavori.sospesiAperti && lavori.sospesiAperti.totale) || 0) - conteggioSospesiLikeDelGiorno(lavori)
      )
    : 0;
  const extraFrase = wantsLavori && periodoDiOggi ? fraseSospesiGiorniPrecedenti(lavori) : "";
  if (wantsLavori && wantsOre) {
    if (totLav <= 0 && totOre <= 0 && extraSospesi <= 0) {
      return prefisso + " non risultano lavori e risultano " + fraseOre(ore, p) + ".";
    }
    if (totLav <= 0 && extraSospesi <= 0) return prefisso + " non risultano lavori e risultano " + fraseOre(ore, p) + ".";
    return (prefisso + " risultano " + fraseLavori(lavori) + " e " + fraseOre(ore, p) + "." + extraFrase).trim();
  }
  if (wantsLavori) {
    if (totLav <= 0 && extraSospesi <= 0) return prefisso + " non risultano lavori.";
    return (prefisso + " risultano " + fraseLavori(lavori) + "." + extraFrase).trim();
  }
  if (p.wantsValidate && !p.wantsDaValidare) {
    if (Number(ore.validate || 0) <= 0) return prefisso + " non risultano ore validate.";
    return prefisso + " risultano " + fraseOre(ore, p) + ".";
  }
  if (p.wantsDaValidare && !p.wantsValidate) {
    if (Number(ore.daValidare || 0) <= 0) return prefisso + " non risultano ore da validare.";
    return prefisso + " risultano " + fraseOre(ore, p) + ".";
  }
  if (p.wantsValidate && p.wantsDaValidare) {
    return prefisso + " risultano " + fraseOre(ore, p) + ".";
  }
  if (totOre <= 0) return prefisso + " risultano " + fraseOre(ore, p) + ".";
  return prefisso + " risultano " + fraseOre(ore, p) + ".";
}

/**
 * Legge oreOperai di ogni lavoro, senza collection group.
 * @param {FirebaseFirestore.Firestore} db
 * @param {string} tenantId
 * @param {Array<{id:string}>} lavori
 */
async function fetchOreOperaiTenant(db, tenantId, lavori) {
  const ids = (Array.isArray(lavori) ? lavori : [])
    .map((l) => (l && l.id ? String(l.id) : ""))
    .filter(Boolean);
  const blocchi = await Promise.all(
    ids.map(async (lavoroId) => {
      const snap = await db
        .collection("tenants")
        .doc(tenantId)
        .collection("lavori")
        .doc(lavoroId)
        .collection("oreOperai")
        .get();
      return snap.docs.map((d) => Object.assign({ id: d.id, lavoroId }, d.data() || {}));
    })
  );
  const righe = [];
  blocchi.forEach((b) => {
    (b || []).forEach((r) => righe.push(r));
  });
  return righe;
}

async function fetchAttivitaTenant(db, tenantId) {
  if (!db || !tenantId) return [];
  const snap = await db.collection("tenants").doc(tenantId).collection("attivita").limit(500).get();
  return snap.docs.map((d) => Object.assign({ id: d.id }, d.data() || {}));
}

/**
 * Allinea il riepilogo al periodo chiesto. Non riusa le ore di oggi
 * quando il periodo è un altro e manca la fonte.
 * Restituisce una copia: non muta la cache del Context Builder.
 * @param {object|null|undefined} azienda
 * @param {string} message
 * @returns {object|null|undefined}
 */
function applicaPeriodoRiepilogoAlContesto(azienda, message) {
  if (!azienda || typeof azienda !== "object") return azienda;
  const out = Object.assign({}, azienda);
  const giorno =
    (out.riepilogoLavoriOreGiorno && out.riepilogoLavoriOreGiorno.giorno) || oggiIsoRoma();
  const parsed = tonyWantsRiepilogoLavoriOreOggi(message, giorno);
  const m = normalizeIntentMsg(message);
  const parlaLavoriOre = /\blavor/.test(m) || /\bore\b/.test(m);
  if (!parsed && !parlaLavoriOre) return out;
  const periodi =
    (parsed && Array.isArray(parsed.periodi) && parsed.periodi.length
      ? parsed.periodi
      : parsePeriodiRiepilogo(message, giorno));
  const periodo = (parsed && parsed.periodo) || (periodi[0] || parsePeriodoRiepilogo(message, giorno));
  const multi = periodi.length >= 2;
  if (!multi && (!periodo || periodo.tipo === "oggi")) return out;
  const fonte = out.riepilogoLavoriOreFonte;
  if (fonte && Array.isArray(fonte.lavori) && Array.isArray(fonte.oreRighe)) {
    if (multi) {
      const riepiloghi = periodi.map((uno) =>
        buildRiepilogoLavoriOreGiorno(fonte.lavori, fonte.oreRighe, uno, giorno)
      );
      out.riepiloghiLavoriOrePeriodi = riepiloghi;
      out.riepilogoLavoriOreGiorno = {
        giorno,
        periodo: riepiloghi[0] && riepiloghi[0].periodo,
        periodi: riepiloghi,
        lavoriOggi: riepiloghi[0] && riepiloghi[0].lavoriOggi,
        oreOggi: riepiloghi[0] && riepiloghi[0].oreOggi,
        lavoriSospesiAperti: riepiloghi[0] && riepiloghi[0].lavoriSospesiAperti,
        lavoriApertiRiepilogo: contaLavoriApertiRiepilogo(fonte.lavori),
      };
      return out;
    }
    out.riepilogoLavoriOreGiorno = buildRiepilogoLavoriOreGiorno(fonte.lavori, fonte.oreRighe, periodo, giorno);
    return out;
  }
  out.riepilogoLavoriOreGiorno = null;
  if (multi) out.riepiloghiLavoriOrePeriodi = null;
  return out;
}

module.exports = {
  TZ_ROMA,
  STATI_SOSPESI_NOTI,
  oggiIsoRoma,
  dataAIsoGiorno,
  isStatoSospesoLike,
  tipoSospensioneLavoro,
  unisciLavoriPerId,
  contaLavoriGiorno,
  contaLavoriApertiRiepilogo,
  sommaOreGiorno,
  elencaLavoriSospesiAperti,
  buildRiepilogoLavoriOreGiorno,
  tonyWantsRiepilogoLavoriOreOggi,
  tonyWantsElencoLavoriSospesi,
  formatElencoLavoriSospesiReply,
  formatRiepilogoLavoriOreOggiReply,
  fetchOreOperaiTenant,
  fetchAttivitaTenant,
  unisciOreOperaiEAttivita,
  parsePeriodoRiepilogo,
  parsePeriodiRiepilogo,
  parseIntervalloPeriodo,
  applicaPeriodoRiepilogoAlContesto,
};


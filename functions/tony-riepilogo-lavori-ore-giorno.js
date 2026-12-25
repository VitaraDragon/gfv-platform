/**
 * Riepilogo lavori e ore del giorno per Tony, allineato a Dashboard/Statistiche.
 * Sabato e domenica restano giorni di lavoro.
 */

const TZ_ROMA = "Europe/Rome";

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

function contaLavoriGiorno(lavori, giornoIso) {
  const giorno = String(giornoIso || "").trim();
  let attivi = 0;
  let sospesi = 0;
  let completati = 0;
  (Array.isArray(lavori) ? lavori : []).forEach((lav) => {
    if (!lav) return;
    const stato = String(lav.stato || "").toLowerCase();
    const inizio = dataAIsoGiorno(lav.dataInizio);
    const fine = dataAIsoGiorno(lav.dataFine || lav.completatoIl || lav.approvatoIl);
    const stessoGiorno = !!(giorno && inizio === giorno);
    const chiusoOggi = !!(giorno && fine === giorno);
    if (!stessoGiorno && !chiusoOggi) return;
    if (stato === "completato" || stato === "completato_da_approvare") completati += 1;
    else if (stato === "sospeso" || stato === "in_standby" || stato === "rinviato") sospesi += 1;
    else if (stato !== "annullato") attivi += 1;
  });
  return {
    attivi,
    sospesi,
    completati,
    totale: attivi + sospesi + completati,
  };
}

function oreNetteRiga(riga) {
  const n = Number(riga && riga.oreNette);
  return Number.isFinite(n) ? n : 0;
}

function sommaOreGiorno(righe, giornoIso) {
  const giorno = String(giornoIso || "").trim();
  let validate = 0;
  let daValidare = 0;
  (Array.isArray(righe) ? righe : []).forEach((r) => {
    if (!r) return;
    if (String(r.stato || "") === "rifiutate") return;
    if (dataAIsoGiorno(r.data) !== giorno) return;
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

function buildRiepilogoLavoriOreGiorno(lavori, oreRighe, giornoIso) {
  const giorno = String(giornoIso || oggiIsoRoma()).trim();
  return {
    giorno,
    lavoriOggi: contaLavoriGiorno(lavori, giorno),
    oreOggi: sommaOreGiorno(oreRighe, giorno),
  };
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

function fraseLavori(conteggio) {
  const c = conteggio || { attivi: 0, sospesi: 0, completati: 0, totale: 0 };
  const tot = Number(c.totale || 0);
  if (tot <= 0) return "0 lavori";
  const parti = [];
  if (c.attivi > 0) parti.push(c.attivi === 1 ? "1 attivo" : c.attivi + " attivi");
  if (c.sospesi > 0) parti.push(c.sospesi === 1 ? "1 sospeso" : c.sospesi + " sospesi");
  if (c.completati > 0) parti.push(c.completati === 1 ? "1 completato" : c.completati + " completati");
  const testa = tot === 1 ? "1 lavoro" : tot + " lavori";
  if (parti.length === 1 && tot === (c.attivi || c.sospesi || c.completati)) {
    if (c.attivi === tot) return tot === 1 ? "1 lavoro attivo" : tot + " lavori attivi";
    if (c.sospesi === tot) return tot === 1 ? "1 lavoro sospeso" : tot + " lavori sospesi";
    if (c.completati === tot) return tot === 1 ? "1 lavoro completato" : tot + " lavori completati";
  }
  if (!parti.length) return testa;
  return testa + " (" + joinPartiItaliane(parti) + ")";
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
  const tot = Number(o.totale || 0);
  if (tot <= 0) return "0 ore registrate";
  const base = formatOreItaliane(tot) + (tot === 1 ? " ora registrata" : " ore registrate");
  const v = Number(o.validate || 0);
  const d = Number(o.daValidare || 0);
  if (v <= 0 && d <= 0) return base;
  return (
    base +
    " (" +
    formatOreItaliane(v) +
    " validate e " +
    formatOreItaliane(d) +
    " da validare)"
  );
}

function normalizeIntentMsg(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[''`´’]/g, "")
    .replace(/[?!.,;:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseDataEsplicitaOggi(msg, giornoIso) {
  const giorno = String(giornoIso || "");
  const iso = msg.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[1] + "-" + iso[2] + "-" + iso[3] === giorno;
  const it = msg.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/);
  if (!it) return null;
  const dd = String(it[1]).padStart(2, "0");
  const mm = String(it[2]).padStart(2, "0");
  let yy = it[3] ? String(it[3]) : giorno.slice(0, 4);
  if (yy.length === 2) yy = "20" + yy;
  return yy + "-" + mm + "-" + dd === giorno;
}

/**
 * @returns {{ wantsLavori: boolean, wantsOre: boolean, wantsValidate: boolean, wantsDaValidare: boolean }|null}
 */
function tonyWantsRiepilogoLavoriOreOggi(text, giornoIso) {
  const raw = String(text || "");
  const m = normalizeIntentMsg(raw);
  if (!m) return null;
  if (/\b(segna|registra|crea|nuovo|apri|portami|riportami|vai a|vai al|vai alla|naviga|compila|salva|inserisci|aggiungi|modifica|cancella|elimina)\b/.test(m)) {
    return null;
  }
  if (/\b(ieri|domani|dopodomani|settimana|settimanale|mese|mensile|anno|annuale|scorsa|scorso|prossima|prossimo)\b/.test(m)) {
    return null;
  }
  if (/\b(chi|nomi|nome|elenco|elenca|dettaglio|dettagli)\b/.test(m)) return null;
  if (/\bquali\s+(lavori|operai|operaio)\b/.test(m)) return null;

  const giorno = String(giornoIso || oggiIsoRoma());
  const dataOk = parseDataEsplicitaOggi(m, giorno);
  if (dataOk === false) return null;

  const parlaDiOggi = /\boggi\b/.test(m) || /\bgiornata di oggi\b/.test(m) || dataOk === true;
  if (!parlaDiOggi) {
    const weekday = m.match(/\b(lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica)\b/);
    if (weekday) return null;
    return null;
  }

  const wantsLavori = /\blavor/.test(m);
  const wantsOre = /\bore\b/.test(m);
  if (!wantsLavori && !wantsOre) return null;

  const countLike = /\b(quant[ie]|numero|risultano|risulta|ci sono|stato)\b/.test(m) || /\bvalid/.test(m);
  if (!countLike) return null;

  const wantsDaValidare = /\bda\s+valid/.test(m) || /\bin\s+attesa\s+di\s+valid/.test(m);
  const wantsValidate = /\bvalidat/.test(m) && !wantsDaValidare;

  return {
    wantsLavori,
    wantsOre: wantsOre || wantsValidate || wantsDaValidare,
    wantsValidate,
    wantsDaValidare,
  };
}

function formatRiepilogoLavoriOreOggiReply(parsed, riepilogo) {
  const p = parsed || {};
  const r = riepilogo || {};
  const wantsLavori = p.wantsLavori === true;
  const wantsOre = p.wantsOre === true;
  if (!wantsLavori && !wantsOre) return "";
  const lavori = r.lavoriOggi || { attivi: 0, sospesi: 0, completati: 0, totale: 0 };
  const ore = r.oreOggi || { validate: 0, daValidare: 0, totale: 0 };
  const totLav = Number(lavori.totale || 0);
  const totOre = Number(ore.totale || 0);

  if (wantsLavori && wantsOre) {
    if (totLav <= 0 && totOre <= 0) return "Oggi non risultano lavori né ore registrate.";
    if (totLav <= 0) return "Oggi non risultano lavori e risultano " + fraseOre(ore, p) + ".";
    if (totOre <= 0 && !(p.wantsValidate || p.wantsDaValidare)) {
      return "Oggi risultano " + fraseLavori(lavori) + " e 0 ore registrate.";
    }
    return "Oggi risultano " + fraseLavori(lavori) + " e " + fraseOre(ore, p) + ".";
  }
  if (wantsLavori) {
    if (totLav <= 0) return "Oggi non risultano lavori.";
    return "Oggi risultano " + fraseLavori(lavori) + ".";
  }
  if (p.wantsValidate && !p.wantsDaValidare) {
    if (Number(ore.validate || 0) <= 0) return "Oggi non risultano ore validate.";
    return "Oggi risultano " + fraseOre(ore, p) + ".";
  }
  if (p.wantsDaValidare && !p.wantsValidate) {
    if (Number(ore.daValidare || 0) <= 0) return "Oggi non risultano ore da validare.";
    return "Oggi risultano " + fraseOre(ore, p) + ".";
  }
  if (totOre <= 0) return "Oggi non risultano ore registrate.";
  return "Oggi risultano " + fraseOre(ore, p) + ".";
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
      return snap.docs.map((d) => Object.assign({ id: d.id }, d.data() || {}));
    })
  );
  const righe = [];
  blocchi.forEach((b) => {
    (b || []).forEach((r) => righe.push(r));
  });
  return righe;
}

module.exports = {
  TZ_ROMA,
  oggiIsoRoma,
  dataAIsoGiorno,
  contaLavoriGiorno,
  sommaOreGiorno,
  buildRiepilogoLavoriOreGiorno,
  tonyWantsRiepilogoLavoriOreOggi,
  formatRiepilogoLavoriOreOggiReply,
  fetchOreOperaiTenant,
};

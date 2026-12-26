/**
 * Riepilogo lavori e ore del giorno per Tony, allineato a Dashboard/Statistiche.
 * Sabato e domenica restano giorni di lavoro.
 */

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
    stato.includes("assenza") ||
    causa.includes("assenza")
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

function parsePeriodoRiepilogo(msg, oggiIso) {
  const oggi = String(oggiIso || oggiIsoRoma());
  const m = String(msg || "");
  const dalAl = m.match(/\bdal\s+(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\s+al\s+(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/);
  if (dalAl) {
    const y1 = dalAl[3] ? (String(dalAl[3]).length === 2 ? "20" + dalAl[3] : dalAl[3]) : oggi.slice(0, 4);
    const y2 = dalAl[6] ? (String(dalAl[6]).length === 2 ? "20" + dalAl[6] : dalAl[6]) : y1;
    const from = y1 + "-" + String(dalAl[2]).padStart(2, "0") + "-" + String(dalAl[1]).padStart(2, "0");
    const to = y2 + "-" + String(dalAl[5]).padStart(2, "0") + "-" + String(dalAl[4]).padStart(2, "0");
    return { tipo: "intervallo", from, to, etichetta: "Nel periodo", prefisso: "Nel periodo" };
  }
  if (/\bieri\b/.test(m)) {
    const ieri = addDaysIso(oggi, -1);
    return { tipo: "ieri", from: ieri, to: ieri, etichetta: "Ieri", prefisso: "Ieri" };
  }
  if (/\b(questa\s+)?settimana\b|\bsettimanale\b/.test(m)) {
    const from = lunediSettimanaIso(oggi);
    const to = addDaysIso(from, 6);
    return { tipo: "settimana", from, to, etichetta: "Questa settimana", prefisso: "Questa settimana" };
  }
  if (/\b(questo\s+)?mese\b|\bmensile\b/.test(m)) {
    const from = oggi.slice(0, 8) + "01";
    const y = Number(oggi.slice(0, 4));
    const mo = Number(oggi.slice(5, 7));
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const to = oggi.slice(0, 8) + String(last).padStart(2, "0");
    return { tipo: "mese", from, to, etichetta: "Questo mese", prefisso: "Questo mese" };
  }
  return { tipo: "oggi", from: oggi, to: oggi, etichetta: "Oggi", prefisso: "Oggi" };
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

function contaLavoriGiorno(lavori, giornoIso, periodo) {
  const giorno = String(giornoIso || "").trim();
  const from = periodo && periodo.from ? periodo.from : giorno;
  const to = periodo && periodo.to ? periodo.to : giorno;
  const range = !!(from && to && from !== to);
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
    if (range ? !lavoroNelPeriodo(lav, from, to) : !lavoroDelGiorno(lav, giorno || from)) return;
    const stato = statoLavoroNorm(lav);
    if (stato === "completato" || stato === "completato_da_approvare") completati += 1;
    else if (tipoSosp === "assenza") {
      sospesiPerAssenza += 1;
      sospesi += 1;
    } else if (tipoSosp === "rinviato") {
      rinviati += 1;
      sospesi += 1;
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
    totale: attivi + sospesi + completati,
    sospesiAperti,
  };
}

function oreNetteRiga(riga) {
  const n = Number(riga && riga.oreNette);
  return Number.isFinite(n) ? n : 0;
}

function sommaOreGiorno(righe, giornoIso, periodo) {
  const giorno = String(giornoIso || "").trim();
  const from = periodo && periodo.from ? periodo.from : giorno;
  const to = periodo && periodo.to ? periodo.to : giorno;
  let validate = 0;
  let daValidare = 0;
  (Array.isArray(righe) ? righe : []).forEach((r) => {
    if (!r) return;
    if (String(r.stato || "") === "rifiutate") return;
    const iso = dataAIsoGiorno(r.data);
    if (from && to && from !== to) {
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

function buildRiepilogoLavoriOreGiorno(lavori, oreRighe, giornoIsoOrPeriodo) {
  const periodo = normalizzaPeriodoRiepilogo(giornoIsoOrPeriodo);
  const lista = Array.isArray(lavori) ? lavori : [];
  return {
    giorno: periodo.to,
    periodo,
    lavoriOggi: contaLavoriGiorno(lista, periodo.to, periodo),
    oreOggi: sommaOreGiorno(oreRighe, periodo.to, periodo),
    lavoriSospesiAperti: elencaLavoriSospesiAperti(lista),
  };
}

function unisciOreOperaiEAttivita(oreOperai, attivita) {
  const righe = [];
  const coperti = new Set();
  (Array.isArray(oreOperai) ? oreOperai : []).forEach((r) => {
    if (!r) return;
    righe.push(r);
    if (r.lavoroId) coperti.add(String(r.lavoroId));
  });
  (Array.isArray(attivita) ? attivita : []).forEach((a) => {
    if (!a) return;
    const lavoroId = a.lavoroId != null ? String(a.lavoroId) : "";
    if (lavoroId && coperti.has(lavoroId)) return;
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
  const extraAperti = Math.max(0, Number(aperti.totale || 0) - Number(c.sospesi || 0));
  if (tot <= 0 && extraAperti <= 0) return "0 lavori";
  const parti = [];
  if (c.attivi > 0) parti.push(c.attivi === 1 ? "1 attivo" : c.attivi + " attivi");
  partiSospesi(c).forEach((p) => parti.push(p));
  if (c.completati > 0) parti.push(c.completati === 1 ? "1 completato" : c.completati + " completati");
  const testa = tot <= 0 ? "0 lavori di oggi" : tot === 1 ? "1 lavoro" : tot + " lavori";
  let text;
  if (tot > 0 && parti.length === 1 && tot === (c.attivi || c.sospesi || c.completati) && extraAperti <= 0) {
    if (c.attivi === tot) text = tot === 1 ? "1 lavoro attivo" : tot + " lavori attivi";
    else if (c.sospesi === tot && !c.sospesiPerAssenza && !c.rinviati) {
      text = tot === 1 ? "1 lavoro sospeso" : tot + " lavori sospesi";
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
  const extraAperti = Math.max(0, Number(aperti.totale || 0) - Number(c.sospesi || 0));
  if (extraAperti <= 0) return "";
  const extraParti = [];
  const extraAssenza = Math.max(0, Number(aperti.assenza || 0) - Number(c.sospesiPerAssenza || 0));
  const extraSemplici = Math.max(0, Number(aperti.sospeso || 0) - Number(c.sospesiSemplici || 0));
  const extraRinviati = Math.max(0, Number(aperti.rinviato || 0) - Number(c.rinviati || 0));
  if (extraSemplici > 0) extraParti.push(fraseConteggio(extraSemplici, "sospeso", "sospesi"));
  if (extraAssenza > 0) extraParti.push(fraseConteggio(extraAssenza, "sospeso per assenza", "sospesi per assenza"));
  if (extraRinviati > 0) extraParti.push(fraseConteggio(extraRinviati, "rinviato", "rinviati"));
  const extraTxt = extraParti.length ? joinPartiItaliane(extraParti) : extraAperti + " sospesi";
  return (
    " Restano aperti anche " +
    extraAperti +
    (extraAperti === 1 ? " lavoro sospeso" : " lavori sospesi") +
    " dei giorni precedenti (" +
    extraTxt +
    ")."
  );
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
  if (/\b(domani|dopodomani|anno|annuale|prossima|prossimo)\b/.test(m)) {
    return null;
  }
  if (/\b(chi|nomi|nome|elenco|elenca|dettaglio|dettagli)\b/.test(m)) return null;
  if (/\bquali\s+(lavori|operai|operaio)\b/.test(m)) return null;

  const giorno = String(giornoIso || oggiIsoRoma());
  const periodo = parsePeriodoRiepilogo(m, giorno);
  const dataOk = parseDataEsplicitaOggi(m, giorno);
  if (dataOk === false && periodo.tipo === "oggi" && !/\b(ieri|settimana|settimanale|mese|mensile|dal)\b/.test(m)) {
    return null;
  }

  const parlaDiPeriodo =
    periodo.tipo !== "oggi" ||
    /\boggi\b/.test(m) ||
    /\bgiornata di oggi\b/.test(m) ||
    dataOk === true;
  if (!parlaDiPeriodo) {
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
  const wantsValidate = /\bvalidat/.test(m);

  return {
    wantsLavori,
    wantsOre: wantsOre || wantsValidate || wantsDaValidare,
    wantsValidate,
    wantsDaValidare,
    periodo,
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
  const wantsLavori = p.wantsLavori === true;
  const wantsOre = p.wantsOre === true;
  if (!wantsLavori && !wantsOre) return "";
  const lavori = r.lavoriOggi || { attivi: 0, sospesi: 0, completati: 0, totale: 0 };
  const ore = r.oreOggi || { validate: 0, daValidare: 0, totale: 0 };
  const totLav = Number(lavori.totale || 0);
  const totOre = Number(ore.totale || 0);
  const extraSospesi = Math.max(
    0,
    Number((lavori.sospesiAperti && lavori.sospesiAperti.totale) || 0) - Number(lavori.sospesi || 0)
  );

  const prefisso = (r.periodo && (r.periodo.prefisso || r.periodo.etichetta)) || (p.periodo && (p.periodo.prefisso || p.periodo.etichetta)) || "Oggi";
  const extraFrase = wantsLavori ? fraseSospesiGiorniPrecedenti(lavori) : "";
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

module.exports = {
  TZ_ROMA,
  STATI_SOSPESI_NOTI,
  oggiIsoRoma,
  dataAIsoGiorno,
  isStatoSospesoLike,
  tipoSospensioneLavoro,
  unisciLavoriPerId,
  contaLavoriGiorno,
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
};

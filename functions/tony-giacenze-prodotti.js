/**
 * Giacenze magazzino per Tony: prodotti nominati o elenco sintetico.
 * Separato da sotto-scorta / da riordinare; le domande miste riportano entrambi.
 */

const { fraseAltriEccedenti } = require("./plurale-it");

function normalizeItTony(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/([a-z])-([a-z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

const CATEGORIE_PRODOTTO_ALIAS = [
  { keys: ["carburante", "carburanti"], re: /\b(carburant\w*|gasolio|benzina|diesel)\b/ },
  { keys: ["fertilizzanti", "concimi", "concime"], re: /\b(concime|concimi|fertilizz\w*)\b/ },
  { keys: ["fitofarmaci", "fitofarmaco"], re: /\b(fitofarmac\w*|agrofarmac\w*)\b/ },
  { keys: ["sementi", "semente"], re: /\b(sement\w*)\b/ },
  { keys: ["ricambi", "ricambio"], re: /\b(ricamb\w*)\b/ },
  { keys: ["materiale_impianto", "materiale impianto"], re: /\bmateriale\s+(da\s+)?impianto\b/ },
];

function isDomandaSottoScorta(message) {
  const m = normalizeItTony(message);
  if (!m) return false;
  if (/\b(sotto\s*scorta|sotto\s+soglia|scorte\s+basse|scorte\s+minime|da\s+riordin|in\s+esaurimento)\b/.test(m)) {
    return true;
  }
  if (/\bscort\w*\b/.test(m) && /\bbass/.test(m)) return true;
  if (/\b(sotto\s+zero|a\s+zero)\b/.test(m)) return true;
  if (/\bscort\w*\s+negativ/.test(m) || /\bgiacenz\w*\s+negativ/.test(m)) return true;
  if (/\b(esaurit\w*|finit\w*)\b/.test(m) && /\b(prodott|scort|giacenz|magazzin|rimast)\b/.test(m)) {
    return true;
  }
  if (/\b(esaurit\w*|finit\w*)\b/.test(m) && !/\b(lavor|ore|giorn)\b/.test(m)) return true;
  if (/\bnegativ\w*\b/.test(m) && /\b(prodott|scort|giacenz|magazzin)\b/.test(m)) return true;
  return false;
}

const TERMINI_CAMPO_NON_MAGAZZINO_RE =
  /\b(trattament\w*|concimazion\w*|terren\w*|perimetr\w*|mapp\w*|irrigazion\w*|raccolt\w*|vendemmi\w*|potatur\w*|lavorazion\w*|appezzament\w*)\b/;

function messaggioEsclusoDaGiacenze(m) {
  return (
    /\b(lavor\w*|ore|ettar\w*|operai|preventiv\w*|tariff\w*|guast\w*|affitt\w*|scadenz\w*)\b/.test(m) ||
    TERMINI_CAMPO_NON_MAGAZZINO_RE.test(m)
  );
}

function messaggioHaSegnaleGiacenza(m) {
  const abbiamoGiacenza = /\babbiamo\b(?!\s+(?:fatto|eseguito|completato|registrato|dato|finito)\b)/.test(m);
  return (
    /giacenz/.test(m) ||
    abbiamoGiacenza ||
    /\b(ci sono|rimane|resta|restano|rimangono|avanzano|rimasto|rimasti|rimasta|rimaste|in magazzino)\b/.test(m) ||
    /\bscorte\s+(di|del|della|dei|degli|delle)\b/.test(m)
  );
}

function isTermineGenericoNonProdotto(candidato) {
  const key = normalizeItTony(candidato);
  if (!key) return true;
  return TERMINI_CAMPO_NON_MAGAZZINO_RE.test(key);
}

function prodottiAttivi(prodotti) {
  return (Array.isArray(prodotti) ? prodotti : []).filter((p) => p && p.attivo !== false);
}

function nomeProdotto(p) {
  return String((p && (p.nome || p.codice || p.id)) || "").trim();
}

function categoriaProdotto(p) {
  return normalizeItTony((p && (p.categoria || p.categoriaNome)) || "");
}

function trovaProdottiPerCategoria(message, prodotti) {
  const msg = normalizeItTony(message);
  if (!msg) return [];
  const list = prodottiAttivi(prodotti);
  const hits = [];
  const seen = new Set();
  CATEGORIE_PRODOTTO_ALIAS.forEach((alias) => {
    if (!alias.re.test(msg)) return;
    list.forEach((p) => {
      const cat = categoriaProdotto(p);
      const nome = normalizeItTony(nomeProdotto(p));
      const catHit = alias.keys.some((k) => cat === k || cat.indexOf(k) >= 0);
      const nomeHit = alias.re.test(nome);
      if (!catHit && !nomeHit) return;
      const id = p.id || nome;
      if (seen.has(id)) return;
      seen.add(id);
      hits.push(p);
    });
  });
  list.forEach((p) => {
    const cat = categoriaProdotto(p);
    if (!cat || cat.length < 4) return;
    if (msg.indexOf(cat) < 0) return;
    const id = p.id || normalizeItTony(nomeProdotto(p));
    if (seen.has(id)) return;
    seen.add(id);
    hits.push(p);
  });
  return hits;
}

function messaggioNominaCatalogo(message, prodotti) {
  const nominati = trovaProdottiNominati(message, prodotti);
  if (nominati.trovati.length) return true;
  return trovaProdottiPerCategoria(message, prodotti).length > 0;
}

function isDomandaGiacenze(message, prodotti) {
  const m = normalizeItTony(message);
  if (!m) return false;
  if (isDomandaSottoScorta(message) && !/giacenz/.test(m) && !/\bquant[oaie]\b/.test(m)) {
    return false;
  }
  if (/giacenz/.test(m) && !/\bnegativ/.test(m)) return true;
  if (
    /quanto\s+(ne\s+)?(ho|abbiamo|resta|rimane|restano|rimangono)\s+(di|del|della|dei|degli|delle)/.test(m) &&
    !messaggioEsclusoDaGiacenze(m)
  ) {
    return true;
  }
  if (/scorte\s+(di|del|della)\s+\w+/.test(m) && !isDomandaSottoScorta(message) && !messaggioEsclusoDaGiacenze(m)) {
    return true;
  }
  if (/\bquant[oaie]\b/.test(m) && messaggioHaSegnaleGiacenza(m) && !messaggioEsclusoDaGiacenze(m)) {
    return true;
  }
  if (/\bquant[oaie]\b/.test(m) && messaggioNominaCatalogo(message, prodotti) && !messaggioEsclusoDaGiacenze(m)) {
    return true;
  }
  if (
    messaggioNominaCatalogo(message, prodotti) &&
    messaggioHaSegnaleGiacenza(m) &&
    !isDomandaSottoScorta(message) &&
    !messaggioEsclusoDaGiacenze(m)
  ) {
    return true;
  }
  return false;
}

function isDomandaGiacenzeGenerali(message) {
  const m = normalizeItTony(message);
  return /\bgiacenz\w*\s+general/.test(m) || /\b(tutte le giacenze|giacenze in magazzino|giacenze dei prodotti)\b/.test(m);
}

function formatGiacenzaNumero(val) {
  if (val == null || val === "") return "non indicata";
  const n = Number(val);
  if (!Number.isFinite(n)) return String(val);
  let rounded = Math.round(n * 1000) / 1000;
  if (!Number.isFinite(rounded) || Object.is(rounded, -0) || Math.abs(rounded) < 0.0005) rounded = 0;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-9) return String(Math.round(rounded));
  const fixed = rounded.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  return fixed.replace(".", ",");
}

function formatRigaGiacenza(p) {
  const nome = nomeProdotto(p) || "Prodotto";
  const giac = formatGiacenzaNumero(p && p.giacenza);
  const unita = p && p.unitaMisura ? " " + String(p.unitaMisura).trim() : "";
  return `${nome}: ${giac}${unita}`;
}

const CANDIDATI_STOP = new Set([
  "oggi",
  "magazzino",
  "prodotti",
  "prodotto",
  "scorte",
  "scorta",
  "giacenza",
  "giacenze",
  "chili",
  "chilo",
  "kg",
  "litri",
  "litro",
  "disponibili",
  "disponibile",
  "generali",
  "generale",
  "rimasti",
  "rimaste",
  "ancora",
]);

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasWholeWord(hay, needle) {
  const h = String(hay || "");
  const n = String(needle || "");
  if (!h || !n) return false;
  return new RegExp("(^|\\s)" + escapeRegExp(n) + "(\\s|$)").test(h);
}

function isCandidatoCategoria(candidato) {
  const key = normalizeItTony(candidato);
  if (!key) return false;
  return CATEGORIE_PRODOTTO_ALIAS.some((alias) => {
    if (alias.re.test(key)) return true;
    return alias.keys.some((k) => key === k || key.indexOf(k) >= 0);
  });
}

/**
 * Estrae i nomi prodotto candidati da una domanda di giacenza.
 * Toglie prefissi interrogativi e code locative, poi spezza su congiunzioni.
 * @param {string} testo
 * @returns {string[]}
 */
function candidatoSembraFrammentoFrase(candidato) {
  const key = normalizeItTony(candidato);
  if (!key) return true;
  if (/\b(meteo|trattament\w*|concimazion\w*|terren\w*|perimetr\w*|guast|scaden|manutenzion|domani|oggi|dopodomani|prevision|pioggia)\b/.test(key)) {
    return true;
  }
  if (isTermineGenericoNonProdotto(key)) return true;
  if (/\b(ho|hai|abbiamo|che|quali|quale|come|sono|basse|bassi)\b/.test(key)) return true;
  return false;
}

function estraiCandidatiProdottiDaDomanda(testo) {
  const originale = String(testo || "").trim();
  if (!originale) return [];
  const norm = normalizeItTony(originale);
  if (isDomandaGiacenzeGenerali(originale)) return [];
  if (/\bgiacenz\w*\s+(?:ho|abbiamo)?\s*in\s+magazzino\b/.test(norm) && !/\b(?:di|del|della|dei|degli|delle|per)\s+\w+/.test(norm)) {
    return [];
  }

  let m = originale.replace(/[?!.;:]+$/g, "").trim();
  m = m.replace(/\s+e\s+quali\b.*$/i, "").trim();

  const prefixes = [
    /^(?:mi\s+dici|dimmi|sai)\s+/i,
    /^(?:dammi|mostrami|fammi\s+vedere|elencami)\s+(?:le\s+|la\s+)?giacenz\w*\s+(?:di|del|della|dei|degli|delle|per)?\s*/i,
    /^(?:quali|quale)\s+sono\s+(?:le\s+|la\s+)?giacenz\w*\s+(?:di|del|della|dei|degli|delle|per)?\s*/i,
    /^(?:qual(?:e|')?\s*(?:e|è)|qual\s+e)\s+(?:la\s+)?giacenz\w*\s+(?:di|del|della|dei|degli|delle|per)?\s*/i,
    /^(?:quanto)\s+mi\s+resta(?:no)?\s+(?:di|del|della|dei|degli|delle)?\s*/i,
    /^(?:quanti|quante|quanta|quanto)\s+(?:chili|chilo|kg|litri|litro|l)?\s*(?:di|del|della|dei|degli|delle)?\s*/i,
    /^(?:quanto)\s+(?:ne\s+)?(?:ho|abbiamo|resta|rimane|restano|rimangono)?\s*(?:di|del|della|dei|degli|delle)?\s*/i,
    /^(?:che|quale|quali)\s+giacenz\w*\s+(?:ho|abbiamo|ci\s+sono)?\s*(?:di|del|della|dei|degli|delle|per)?\s*/i,
    /^giacenz\w*\s+(?:di|del|della|dei|degli|delle|per)?\s*/i,
    /^scorte\s+(?:di|del|della|dei|degli|delle)\s+/i,
  ];
  prefixes.forEach((re) => {
    m = m.replace(re, "").trim();
  });

  const dopoPreposizione = m.match(
    /^(?:quali\s+sono\s+|qual(?:e|')?\s*(?:e|è)\s+|dammi\s+|mostrami\s+|quanto\s+mi\s+resta(?:no)?\s+)?(?:le\s+|la\s+)?(?:giacenz\w*|scorte)\s+(?:di|del|della|dei|degli|delle|per)\s+(.+)$/i
  );
  if (dopoPreposizione && dopoPreposizione[1]) m = dopoPreposizione[1].trim();

  const tailRe =
    /\s+(?:mi\s+restano|mi\s+rimangono|mi\s+avanzano|restano|rimangono|avanzano|ci\s+sono|abbiamo|ho\s+ancora|ho\s+in\s+magazzino|in\s+magazzino|in\s+scorta|disponibili)\b.*$/i;
  let prev = "";
  while (m && m !== prev) {
    prev = m;
    m = m.replace(tailRe, "").trim();
    m = m.replace(/^(?:in\s+magazzino|in\s+scorta|disponibili)$/i, "").trim();
    m = m.replace(/\s+(?:in\s+magazzino|in\s+scorta|disponibili)$/i, "").trim();
  }

  if (!m) return [];
  if (/^(?:tutte\s+le\s+)?giacenz/i.test(m) || /^magazzino$/i.test(m)) return [];

  return m
    .split(/\s*(?:,|;|\be\b|\bed\b|\bo\b|\boppure\b|\+|&)\s*/i)
    .map((s) => s.replace(/[?!.]+$/g, "").trim())
    .map((s) => s.replace(/^(?:quanto|quanta|quanti|quante)\b\s*/i, "").trim())
    .map((s) => s.replace(/^(?:chili|chilo|kg|litri|litro|l)\b\s*/i, "").trim())
    .map((s) => s.replace(/^(?:di|del|della|dei|degli|delle|il|la|lo|i|gli|le|un|una)\s+/i, "").trim())
    .filter((s) => {
      const key = normalizeItTony(s);
      if (!key || key.length < 2) return false;
      if (CANDIDATI_STOP.has(key)) return false;
      if (/sotto\s*scorta|giacenz/.test(key)) return false;
      if (candidatoSembraFrammentoFrase(s)) return false;
      return true;
    });
}

function indicizzaCatalogo(prodotti) {
  return prodottiAttivi(prodotti)
    .map((p) => ({ p, nome: nomeProdotto(p), key: normalizeItTony(nomeProdotto(p)) }))
    .filter((x) => x.key.length >= 2)
    .sort((a, b) => b.key.length - a.key.length);
}

/**
 * Matching a 3 livelli: nome intero, token parola intera, prefisso ≥ 4.
 * @returns {object[]}
 */
function matchCandidatoCatalogo(candidato, indexed) {
  const key = normalizeItTony(candidato);
  if (!key || key.length < 2) return [];

  const livello1 = indexed.filter((it) => it.key === key || hasWholeWord(key, it.key));
  if (livello1.length) return livello1.map((it) => it.p);

  const candTokens = key.split(/\s+/).filter(Boolean);
  const livello2 = indexed.filter((it) => {
    if (candTokens.length === 1) return hasWholeWord(it.key, candTokens[0]);
    if (hasWholeWord(it.key, key)) return true;
    return candTokens.every((tok) => tok.length >= 2 && hasWholeWord(it.key, tok));
  });
  if (livello2.length) return livello2.map((it) => it.p);

  if (key.length >= 4 && candTokens.length === 1) {
    const livello3 = indexed.filter((it) =>
      it.key.split(/\s+/).some((tok) => tok.length >= 4 && tok.indexOf(key) === 0)
    );
    if (livello3.length) return livello3.map((it) => it.p);
  }
  return [];
}

/**
 * Trova i prodotti citati nel messaggio, dal nome più lungo.
 * @returns {{ trovati: object[], mancanti: string[] }}
 */
function trovaProdottiNominati(message, prodotti) {
  const msg = normalizeItTony(message);
  const indexed = indicizzaCatalogo(prodotti);

  const trovati = [];
  const used = new Set();
  const addHit = (p) => {
    const id = (p && p.id) || normalizeItTony(nomeProdotto(p));
    if (!p || used.has(id)) return;
    used.add(id);
    trovati.push(p);
  };

  let resto = " " + msg + " ";
  for (const item of indexed) {
    const needle = " " + item.key + " ";
    if (resto.includes(needle) || resto.includes(item.key)) {
      addHit(item.p);
      resto = resto.split(item.key).join(" ");
    }
  }

  const msgParole = " " + msg.replace(/[?!.,;:]+/g, " ").replace(/\s+/g, " ").trim() + " ";
  indexed.forEach((item) => {
    const tokens = item.key.split(/\s+/).filter((tok) => tok.length >= 4 && !/^\d/.test(tok));
    if (!tokens.length) return;
    if (tokens.some((tok) => msgParole.indexOf(" " + tok + " ") >= 0)) addHit(item.p);
  });

  const mancanti = [];
  const msgPulito = msg.replace(/[?!.,;:]+/g, " ").replace(/\s+/g, " ").trim();
  const sembraDomandaProdotti = /\b(giacenz\w*|quant[oaie]|restan\w*|rimang\w*|avanz\w*|rimane|resta|in magazzino|scorte\s+di)\b/.test(
    msgPulito
  );
  const candidati = sembraDomandaProdotti ? estraiCandidatiProdottiDaDomanda(message) : [];
  candidati.forEach((candidato) => {
    const hits = matchCandidatoCatalogo(candidato, indexed);
    if (hits.length) {
      hits.forEach(addHit);
      return;
    }
    if (isCandidatoCategoria(candidato)) return;
    const key = normalizeItTony(candidato);
    if (!key || /^(oggi|magazzino)$/.test(key)) return;
    if (isTermineGenericoNonProdotto(candidato) || candidatoSembraFrammentoFrase(candidato)) return;
    mancanti.push(candidato);
  });

  if (!trovati.length) {
    trovaProdottiPerCategoria(message, prodotti).forEach((p) => {
      addHit(p);
    });
  }

  return { trovati, mancanti };
}

function formatElencoGiacenze(list) {
  if (!list.length) return "In magazzino non risultano prodotti.";
  const max = 20;
  const righe = list.slice(0, max).map(formatRigaGiacenza);
  let text = "Giacenze in magazzino: " + righe.join("; ");
  if (list.length > max) text += `; e ${fraseAltriEccedenti(list.length - max)}`;
  return text + ".";
}

function numeroGiacenza(p) {
  const gRaw = p && p.giacenza;
  if (gRaw == null || gRaw === "") return null;
  const g = Number(gRaw);
  return Number.isFinite(g) ? g : null;
}

function sogliaMinimaProdotto(p) {
  const smRaw = p && (p.scortaMinima != null ? p.scortaMinima : p.sogliaMinima);
  if (smRaw == null || smRaw === "") return NaN;
  return Number(smRaw);
}

function isGiacenzaNegativaVal(g) {
  return g != null && Number.isFinite(g) && g < 0;
}

function isSottoScortaMinimaVal(g, sm) {
  if (!Number.isFinite(sm) || sm <= 0) return false;
  return g == null || !Number.isFinite(g) || g < sm;
}

/**
 * Prodotti anomali: giacenza sotto zero (sempre) e sotto scorta minima, senza duplicati.
 * Un prodotto sotto zero compare solo nel gruppo «sotto zero».
 */
function classificaAnomalieScorte(prodotti) {
  const sottoZero = [];
  const sottoScorta = [];
  (Array.isArray(prodotti) ? prodotti : []).forEach((p) => {
    if (!p || p.attivo === false) return;
    const g = numeroGiacenza(p);
    const sm = sogliaMinimaProdotto(p);
    const nome = String(p.nome || p.codice || p.id || "").trim() || String(p.id || "Prodotto");
    const row = {
      id: p.id,
      nome,
      giacenza: g,
      sogliaMinima: Number.isFinite(sm) && sm > 0 ? sm : null,
      unitaMisura: p.unitaMisura != null ? String(p.unitaMisura) : "",
    };
    if (isGiacenzaNegativaVal(g)) {
      row.tipoAnomalia = "sotto_zero";
      sottoZero.push(row);
      return;
    }
    if (isSottoScortaMinimaVal(g, sm)) {
      row.tipoAnomalia = "sotto_scorta";
      sottoScorta.push(row);
    }
  });
  return { sottoZero, sottoScorta, tutti: sottoZero.concat(sottoScorta) };
}

function formatRigaAnomalia(p) {
  const nome = p.nome || "Prodotto";
  const giac = formatGiacenzaNumero(p.giacenza);
  const unita = p.unitaMisura ? " " + String(p.unitaMisura).trim() : "";
  if (p.tipoAnomalia === "sotto_zero" || (p.giacenza != null && Number(p.giacenza) < 0)) {
    return `${nome} (${giac}${unita})`;
  }
  const sog = p.sogliaMinima != null ? formatGiacenzaNumero(p.sogliaMinima) : "—";
  return `${nome} (giacenza ${giac}${unita}, soglia ${sog})`;
}

function buildSummarySottoScortaFromProdotti(prodotti) {
  const { sottoZero, sottoScorta, tutti } = classificaAnomalieScorte(prodotti);
  if (!tutti.length) {
    return {
      summarySottoScorta:
        "Nessun prodotto sotto scorta tra quelli con soglia minima impostata (giacenza inferiore alla soglia).",
      prodottiSottoScorta: [],
    };
  }
  const parti = [];
  if (sottoZero.length) {
    const nomi = sottoZero.slice(0, 12).map(formatRigaAnomalia);
    const more = sottoZero.length > 12 ? ` (+ ${fraseAltriEccedenti(sottoZero.length - 12)})` : "";
    parti.push(
      (sottoZero.length === 1 ? "1 prodotto sotto zero: " : sottoZero.length + " prodotti sotto zero: ") +
        nomi.join(", ") +
        more
    );
  }
  if (sottoScorta.length) {
    const nomi = sottoScorta.slice(0, 12).map((x) => x.nome);
    const more = sottoScorta.length > 12 ? ` (+ ${fraseAltriEccedenti(sottoScorta.length - 12)})` : "";
    parti.push(
      (sottoScorta.length === 1 ? "1 prodotto sotto scorta: " : sottoScorta.length + " prodotti sotto scorta: ") +
        nomi.join(", ") +
        more
    );
  }
  return {
    summarySottoScorta: parti.join(". ") + ".",
    prodottiSottoScorta: tutti,
  };
}

function formatNotaSottoScorta(azienda) {
  const a = azienda || {};
  const summary = typeof a.summarySottoScorta === "string" ? a.summarySottoScorta.trim() : "";
  if (summary) return summary;
  const det = Array.isArray(a.prodottiSottoScorta) ? a.prodottiSottoScorta : [];
  if (!det.length) {
    const rebuilt = Array.isArray(a.prodotti) ? buildSummarySottoScortaFromProdotti(a.prodotti) : null;
    if (rebuilt && rebuilt.prodottiSottoScorta.length) return rebuilt.summarySottoScorta;
    return "Nessun prodotto sotto scorta tra quelli con soglia minima impostata (giacenza inferiore alla soglia).";
  }
  const classified = classificaAnomalieScorte(det);
  if (classified.tutti.length) {
    return buildSummarySottoScortaFromProdotti(
      classified.tutti.map((p) =>
        Object.assign({}, p, {
          scortaMinima: p.sogliaMinima,
          attivo: true,
        })
      )
    ).summarySottoScorta;
  }
  const lines = det.slice(0, 8).map((p) => {
    const nome = p.nome || p.codice || "Prodotto";
    const giac = formatGiacenzaNumero(p.giacenza);
    const sogRaw = p.sogliaMinima != null ? p.sogliaMinima : p.scortaMinima;
    const sog = sogRaw != null ? formatGiacenzaNumero(sogRaw) : "—";
    return `${nome}: giacenza ${giac}, soglia ${sog}`;
  });
  return `${det.length} prodotti sotto scorta: ${lines.join("; ")}${det.length > 8 ? "…" : ""}.`;
}

function formatGiacenzeProdottiReply(message, prodotti, azienda) {
  const soloSottoScorta = isDomandaSottoScorta(message) && !isDomandaGiacenze(message, prodotti);
  if (soloSottoScorta) return null;
  if (!isDomandaGiacenze(message, prodotti) && !isDomandaSottoScorta(message)) return null;

  const list = prodottiAttivi(prodotti);
  const nominati = trovaProdottiNominati(message, list);
  const trovati = nominati.trovati;
  const mancanti = (nominati.mancanti || []).filter((nome) => !isTermineGenericoNonProdotto(nome));
  const parti = [];

  if (trovati.length || mancanti.length) {
    const righe = trovati.map(formatRigaGiacenza);
    mancanti.forEach((nome) => {
      righe.push(`${nome} non è in magazzino`);
    });
    if (righe.length === 1) parti.push(righe[0] + ".");
    else if (righe.length) parti.push(righe.join("; ") + ".");
    if (isDomandaGiacenzeGenerali(message) && list.length) {
      parti.push(formatElencoGiacenze(list));
    }
  } else if (isDomandaGiacenze(message, list)) {
    const candidati = estraiCandidatiProdottiDaDomanda(message).filter(
      (c) => !isTermineGenericoNonProdotto(c) && !candidatoSembraFrammentoFrase(c)
    );
    if (!candidati.length && !isDomandaGiacenzeGenerali(message) && !/\bin magazzino\b/.test(normalizeItTony(message))) {
      return null;
    }
    if (!candidati.length && messaggioEsclusoDaGiacenze(normalizeItTony(message))) {
      return null;
    }
    parti.push(formatElencoGiacenze(list));
  } else {
    return null;
  }

  if (isDomandaSottoScorta(message)) {
    parti.push(formatNotaSottoScorta(azienda || { prodottiSottoScorta: [], summarySottoScorta: "", prodotti: list }));
  }

  const text = parti.filter(Boolean).join(" ").trim();
  return text || null;
}

module.exports = {
  normalizeItTony,
  isDomandaSottoScorta,
  isDomandaGiacenze,
  isDomandaGiacenzeGenerali,
  estraiCandidatiProdottiDaDomanda,
  trovaProdottiNominati,
  trovaProdottiPerCategoria,
  formatGiacenzeProdottiReply,
  formatRigaGiacenza,
  formatNotaSottoScorta,
  formatGiacenzaNumero,
  classificaAnomalieScorte,
  buildSummarySottoScortaFromProdotti,
};

/**
 * Giacenze magazzino per Tony: prodotti nominati o elenco sintetico.
 * Separato da sotto-scorta / da riordinare; le domande miste riportano entrambi.
 */

function normalizeItTony(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isDomandaSottoScorta(message) {
  const m = normalizeItTony(message);
  return /\b(sotto\s*scorta|sotto\s+soglia|scorte\s+basse|scorte\s+minime|da\s+riordin|in\s+esaurimento|esaurit)/.test(m);
}

function isDomandaGiacenze(message) {
  const m = normalizeItTony(message);
  if (!m) return false;
  if (/giacenz/.test(m)) return true;
  if (/quanto\s+(ne\s+)?(ho|abbiamo|resta|rimane)\s+(di|del|della|dei|degli|delle)/.test(m)) return true;
  if (/scorte\s+(di|del|della)\s+\w+/.test(m) && !isDomandaSottoScorta(message)) return true;
  return false;
}

function isDomandaGiacenzeGenerali(message) {
  const m = normalizeItTony(message);
  return /\bgiacenz\w*\s+general/.test(m) || /\b(tutte le giacenze|giacenze in magazzino|giacenze dei prodotti)\b/.test(m);
}

function prodottiAttivi(prodotti) {
  return (Array.isArray(prodotti) ? prodotti : []).filter((p) => p && p.attivo !== false);
}

function nomeProdotto(p) {
  return String((p && (p.nome || p.codice || p.id)) || "").trim();
}

function formatGiacenzaNumero(val) {
  if (val == null || val === "") return "non indicata";
  const n = Number(val);
  if (!Number.isFinite(n)) return String(val);
  const rounded = Math.round((n + Number.EPSILON) * 1000) / 1000;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-9) return String(Math.round(rounded));
  return String(rounded).replace(".", ",");
}

function formatRigaGiacenza(p) {
  const nome = nomeProdotto(p) || "Prodotto";
  const giac = formatGiacenzaNumero(p && p.giacenza);
  const unita = p && p.unitaMisura ? " " + String(p.unitaMisura).trim() : "";
  return `${nome}: ${giac}${unita}`;
}

/**
 * Trova i prodotti citati nel messaggio, dal nome più lungo.
 * @returns {{ trovati: object[], mancanti: string[] }}
 */
function trovaProdottiNominati(message, prodotti) {
  const msg = normalizeItTony(message);
  const list = prodottiAttivi(prodotti)
    .map((p) => ({ p, nome: nomeProdotto(p), key: normalizeItTony(nomeProdotto(p)) }))
    .filter((x) => x.key.length >= 2)
    .sort((a, b) => b.key.length - a.key.length);

  const trovati = [];
  const used = new Set();
  let resto = " " + msg + " ";
  for (const item of list) {
    if (used.has(item.p.id || item.key)) continue;
    const needle = " " + item.key + " ";
    if (resto.includes(needle) || resto.includes(item.key)) {
      trovati.push(item.p);
      used.add(item.p.id || item.key);
      resto = resto.split(item.key).join(" ");
    }
  }

  const mancanti = [];
  const dopoNome = String(message || "").match(/\b(?:di|del|della|dei|degli|delle|per)\s+(.+)$/i);
  if (dopoNome) {
    const pezzi = dopoNome[1]
      .split(/\s*(?:,| e | ed )\s*/i)
      .map((s) => s.replace(/[?!.]+$/g, "").trim())
      .map((s) => s.replace(/\s+e\s+quali\b.*$/i, "").trim())
      .filter((s) => s.length >= 2 && !/^(oggi|magazzino|prodotti|scorte|giacenze?\s+general)/i.test(s));
    pezzi.forEach((pezzo) => {
      const key = normalizeItTony(pezzo);
      if (!key || /sotto\s*scorta|giacenz/.test(key)) return;
      const hit = trovati.some((p) => {
        const nk = normalizeItTony(nomeProdotto(p));
        return nk === key || nk.includes(key) || key.includes(nk);
      });
      if (!hit && !trovati.length && !/^(oggi|magazzino)$/.test(key)) mancanti.push(pezzo);
      else if (!hit && trovati.length && !/^(oggi|magazzino)$/.test(key)) mancanti.push(pezzo);
    });
  }

  return { trovati, mancanti };
}

function formatElencoGiacenze(list) {
  if (!list.length) return "In magazzino non risultano prodotti.";
  const max = 20;
  const righe = list.slice(0, max).map(formatRigaGiacenza);
  let text = "Giacenze in magazzino: " + righe.join("; ");
  if (list.length > max) text += `; e altri ${list.length - max}`;
  return text + ".";
}

function formatNotaSottoScorta(azienda) {
  const a = azienda || {};
  const summary = typeof a.summarySottoScorta === "string" ? a.summarySottoScorta.trim() : "";
  if (summary) return summary;
  const det = Array.isArray(a.prodottiSottoScorta) ? a.prodottiSottoScorta : [];
  if (!det.length) {
    return "Nessun prodotto sotto scorta tra quelli con soglia minima impostata (giacenza inferiore alla soglia).";
  }
  const lines = det.slice(0, 8).map((p) => {
    const nome = p.nome || p.codice || "Prodotto";
    const giac = p.giacenza != null ? p.giacenza : "?";
    const sog = p.sogliaMinima != null ? p.sogliaMinima : p.scortaMinima;
    return `${nome}: giacenza ${giac}, soglia ${sog != null ? sog : "—"}`;
  });
  return `${det.length} prodotti sotto scorta: ${lines.join("; ")}${det.length > 8 ? "…" : ""}.`;
}

function formatGiacenzeProdottiReply(message, prodotti, azienda) {
  const soloSottoScorta = isDomandaSottoScorta(message) && !isDomandaGiacenze(message);
  if (soloSottoScorta) return null;

  const list = prodottiAttivi(prodotti);
  const { trovati, mancanti } = trovaProdottiNominati(message, list);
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
  } else if (isDomandaGiacenze(message) || !isDomandaSottoScorta(message)) {
    parti.push(formatElencoGiacenze(list));
  }

  if (isDomandaSottoScorta(message)) {
    parti.push(formatNotaSottoScorta(azienda || { prodottiSottoScorta: [], summarySottoScorta: "" }));
  }

  const text = parti.filter(Boolean).join(" ").trim();
  return text || null;
}

module.exports = {
  normalizeItTony,
  isDomandaSottoScorta,
  isDomandaGiacenze,
  isDomandaGiacenzeGenerali,
  trovaProdottiNominati,
  formatGiacenzeProdottiReply,
  formatRigaGiacenza,
  formatNotaSottoScorta,
};

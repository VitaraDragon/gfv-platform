/**
 * Giacenze magazzino per Tony: prodotti nominati o elenco sintetico.
 * Separato da sotto-scorta / da riordinare.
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
  if (trovati.length === 0) {
    const dopoDi = String(message || "").match(/\b(?:di|del|della|dei|degli|delle)\s+(.+)$/i);
    if (dopoDi) {
      dopoDi[1]
        .split(/\s*(?:,| e | ed )\s*/i)
        .map((s) => s.replace(/[?!.]+$/g, "").trim())
        .filter((s) => s.length >= 2 && !/^(oggi|magazzino|prodotti|scorte)$/i.test(s))
        .forEach((nome) => mancanti.push(nome));
    }
  } else {
    const dopoDi = String(message || "").match(/\b(?:di|del|della|dei|degli|delle)\s+(.+)$/i);
    if (dopoDi) {
      const pezzi = dopoDi[1]
        .split(/\s*(?:,| e | ed )\s*/i)
        .map((s) => s.replace(/[?!.]+$/g, "").trim())
        .filter((s) => s.length >= 2);
      pezzi.forEach((pezzo) => {
        const key = normalizeItTony(pezzo);
        const hit = trovati.some((p) => {
          const nk = normalizeItTony(nomeProdotto(p));
          return nk === key || nk.includes(key) || key.includes(nk);
        });
        if (!hit && !/^(oggi|magazzino)$/.test(key)) mancanti.push(pezzo);
      });
    }
  }

  return { trovati, mancanti };
}

function formatGiacenzeProdottiReply(message, prodotti) {
  if (isDomandaSottoScorta(message)) return null;
  const list = prodottiAttivi(prodotti);
  const { trovati, mancanti } = trovaProdottiNominati(message, list);

  if (trovati.length || mancanti.length) {
    const parti = trovati.map(formatRigaGiacenza);
    mancanti.forEach((nome) => {
      parti.push(`${nome} non è in magazzino`);
    });
    if (!parti.length) return "Non ho trovato quei prodotti in magazzino.";
    if (parti.length === 1) return parti[0] + ".";
    return parti.join("; ") + ".";
  }

  if (!list.length) return "In magazzino non risultano prodotti.";
  const max = 20;
  const righe = list.slice(0, max).map(formatRigaGiacenza);
  let text = "Giacenze in magazzino: " + righe.join("; ");
  if (list.length > max) text += `; e altri ${list.length - max}`;
  return text + ".";
}

module.exports = {
  normalizeItTony,
  isDomandaSottoScorta,
  trovaProdottiNominati,
  formatGiacenzeProdottiReply,
  formatRigaGiacenza,
};

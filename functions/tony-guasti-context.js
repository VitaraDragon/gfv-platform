/**
 * Guasti aperti per Tony: campi reali, mezzo risolto, stati chiusi allineati all'app.
 * Nessun Firebase: getGuastiAperti in index.js legge Firestore e passa i documenti qui.
 */

const GUASTI_CAMPI_TONY = Object.freeze([
  "macchinaId",
  "attrezzoId",
  "componenteGuasto",
  "tipoGuasto",
  "tipoProblema",
  "ubicazione",
  "gravita",
  "stato",
  "dettagli",
  "segnalatoIl",
]);

const STATI_GUASTO_CHIUSI = Object.freeze(["risolto", "annullato", "riparato", "chiuso"]);

function normalizzaStatoGuasto(stato) {
  const testo = String(stato == null ? "" : stato).trim().toLowerCase();
  return testo || "in-attesa";
}

function etichettaGravitaGuasto(gravita) {
  const g = String(gravita == null ? "" : gravita).trim().toLowerCase();
  if (!g) return "";
  if (g === "non-grave" || g === "non grave") return "non grave";
  if (g === "grave") return "grave";
  return g.replace(/-/g, " ");
}

function isGuastoChiuso(stato) {
  return STATI_GUASTO_CHIUSI.includes(normalizzaStatoGuasto(stato));
}

function isGuastoAperto(stato) {
  return !isGuastoChiuso(stato);
}

function nomeMezzoDaId(macchine, id) {
  const want = String(id || "").trim();
  if (!want) return "";
  const list = Array.isArray(macchine) ? macchine : [];
  const hit = list.find((m) => m && String(m.id) === want);
  if (hit && String(hit.nome || "").trim()) return String(hit.nome).trim();
  return want;
}

function testoGenericoGuasto(guasto) {
  const g = guasto || {};
  const tipo = String(g.tipoProblema || "").trim();
  const luogo = String(g.ubicazione || "").trim();
  if (tipo && luogo) return tipo + " - " + luogo;
  return luogo || tipo || "Segnalazione generica";
}

/**
 * Associa il guasto al mezzo in modo deterministico.
 * @param {object} guasto
 * @param {Array<object>} macchine
 * @returns {{ macchinaNome: string, attrezzoNome: string, mezzoLabel: string }}
 */
function risolviMezzoGuasto(guasto, macchine) {
  const g = guasto || {};
  const tipo = String(g.tipoGuasto || "").trim().toLowerCase();
  const componente = String(g.componenteGuasto || "").trim().toLowerCase();
  const macchinaId = g.macchinaId != null ? String(g.macchinaId).trim() : "";
  const attrezzoId = g.attrezzoId != null ? String(g.attrezzoId).trim() : "";
  const macchinaNome = nomeMezzoDaId(macchine, macchinaId);
  const attrezzoNome = nomeMezzoDaId(macchine, attrezzoId);

  if (tipo === "generico" || componente === "generico") {
    return {
      macchinaNome: "",
      attrezzoNome: "",
      mezzoLabel: testoGenericoGuasto(g),
    };
  }

  const entrambi =
    componente === "entrambi" || (macchinaId && attrezzoId);
  if (entrambi) {
    const parti = [macchinaNome, attrezzoNome].filter(Boolean);
    return {
      macchinaNome,
      attrezzoNome,
      mezzoLabel: parti.join(" + ") || "Mezzo",
    };
  }

  if (componente === "attrezzo" || (!macchinaId && attrezzoId)) {
    return {
      macchinaNome,
      attrezzoNome,
      mezzoLabel: attrezzoNome || macchinaNome || "Attrezzo",
    };
  }

  if (componente === "trattore" || macchinaId) {
    return {
      macchinaNome,
      attrezzoNome,
      mezzoLabel: macchinaNome || "Trattore",
    };
  }

  if (g.macchina) {
    return {
      macchinaNome: String(g.macchina),
      attrezzoNome: "",
      mezzoLabel: String(g.macchina),
    };
  }

  return {
    macchinaNome: "",
    attrezzoNome: "",
    mezzoLabel: testoGenericoGuasto(g),
  };
}

function arricchisciGuastoAperto(guasto, macchine) {
  const g = guasto && typeof guasto === "object" ? guasto : {};
  const mezzo = risolviMezzoGuasto(g, macchine);
  return Object.assign({}, g, mezzo);
}

function arricchisciGuastiAperti(guasti, macchine) {
  return (Array.isArray(guasti) ? guasti : []).map((g) => arricchisciGuastoAperto(g, macchine));
}

function isSegnalazioneGenericaGuasto(guasto) {
  const g = guasto || {};
  const tipo = String(g.tipoGuasto || "").trim().toLowerCase();
  const componente = String(g.componenteGuasto || "").trim().toLowerCase();
  return tipo === "generico" || componente === "generico";
}

function normalizeGuastiMsg(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[''`´’]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Distingue la domanda: macchine/mezzi/attrezzi, segnalazioni generiche di terreno, oppure tutte.
 * @param {string} [message]
 * @returns {"macchine"|"generici"|"tutti"}
 */
function filtroGuastiDaMessaggio(message) {
  const m = normalizeGuastiMsg(message);
  if (!m) return "macchine";
  const chiedeTutte =
    /\b(tutte le segnalazioni|tutti i guasti e le segnalazioni|tutte le segnalazioni aperte)\b/.test(m) ||
    (/\bsegnalazion/.test(m) && /\b(tutte|tutti)\b/.test(m));
  if (chiedeTutte) return "tutti";
  const chiedeGeneriche =
    /\bsegnalazion[ei]\s+generic/.test(m) ||
    /\b(generic[oaie]|di terreno|sul terreno|dei terreni|del terreno)\b/.test(m);
  const chiedeMacchine = /\b(macchin|mezz|attrez|trattor|parco macchine|officina)\b/.test(m);
  if (chiedeGeneriche && !chiedeMacchine) return "generici";
  return "macchine";
}

function selezionaGuastiAperti(guasti, filtro) {
  const modo = filtro === "generici" || filtro === "tutti" ? filtro : "macchine";
  return (Array.isArray(guasti) ? guasti : []).filter((g) => {
    if (!g || !isGuastoAperto(g.stato)) return false;
    const generico = isSegnalazioneGenericaGuasto(g);
    if (modo === "tutti") return true;
    if (modo === "generici") return generico;
    return !generico;
  });
}

function formatGuastiAperti(guasti, message) {
  const filtro = filtroGuastiDaMessaggio(message);
  const list = selezionaGuastiAperti(guasti, filtro);
  if (list.length === 0) {
    if (filtro === "generici") return "Non risultano segnalazioni generiche aperte.";
    if (filtro === "tutti") return "Non risultano segnalazioni aperte.";
    return "Non risultano guasti aperti nel parco macchine.";
  }
  const n = list.length;
  const lines = list.slice(0, 5).map((g) => {
    if (isSegnalazioneGenericaGuasto(g)) {
      return (g && (g.mezzoLabel || testoGenericoGuasto(g))) || "Segnalazione generica";
    }
    const mezzo = (g && (g.mezzoLabel || g.attrezzoNome || g.macchinaNome || g.macchina || g.nome)) || "Mezzo";
    const etichettaGr = etichettaGravitaGuasto(g && g.gravita);
    const gr = etichettaGr ? ` (${etichettaGr})` : "";
    return `${mezzo}${gr}`;
  });
  let text;
  if (filtro === "generici") {
    text = n === 1 ? "C'è 1 segnalazione generica aperta" : `Ci sono ${n} segnalazioni generiche aperte`;
  } else if (filtro === "tutti") {
    text = n === 1 ? "C'è 1 segnalazione aperta" : `Ci sono ${n} segnalazioni aperte`;
  } else {
    text = n === 1 ? "C'è 1 guasto aperto" : `Ci sono ${n} guasti aperti`;
  }
  text += ": " + lines.join("; ");
  if (n > 5) text += `; e altri ${n - 5}.`;
  else text += ".";
  return text;
}

module.exports = {
  GUASTI_CAMPI_TONY,
  STATI_GUASTO_CHIUSI,
  normalizzaStatoGuasto,
  etichettaGravitaGuasto,
  isGuastoChiuso,
  isGuastoAperto,
  nomeMezzoDaId,
  risolviMezzoGuasto,
  arricchisciGuastoAperto,
  arricchisciGuastiAperti,
  isSegnalazioneGenericaGuasto,
  filtroGuastiDaMessaggio,
  selezionaGuastiAperti,
  formatGuastiAperti,
};

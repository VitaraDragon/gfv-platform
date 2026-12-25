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
  if (luogo && tipo) return luogo + " / " + tipo;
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

  if (componente === "attrezzo") {
    return {
      macchinaNome,
      attrezzoNome,
      mezzoLabel: attrezzoNome || "Attrezzo",
    };
  }

  if (componente === "trattore") {
    return {
      macchinaNome,
      attrezzoNome,
      mezzoLabel: macchinaNome || "Trattore",
    };
  }

  const entrambi =
    componente === "entrambi" ||
    (macchinaId && attrezzoId && componente !== "trattore" && componente !== "attrezzo");
  if (entrambi) {
    if (macchinaNome && attrezzoNome) {
      return {
        macchinaNome,
        attrezzoNome,
        mezzoLabel: macchinaNome + " + " + attrezzoNome,
      };
    }
    return {
      macchinaNome,
      attrezzoNome,
      mezzoLabel: macchinaNome || attrezzoNome || "Mezzo",
    };
  }

  if (macchinaNome) {
    return {
      macchinaNome,
      attrezzoNome,
      mezzoLabel: macchinaNome,
    };
  }

  if (attrezzoNome) {
    return {
      macchinaNome,
      attrezzoNome,
      mezzoLabel: attrezzoNome,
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

function selezionaGuastiAperti(guasti) {
  return (Array.isArray(guasti) ? guasti : []).filter((g) => g && isGuastoAperto(g.stato));
}

function formatGuastiAperti(guasti) {
  const list = Array.isArray(guasti) ? guasti : [];
  if (list.length === 0) return "Non risultano guasti aperti nel parco macchine.";
  const n = list.length;
  const lines = list.slice(0, 5).map((g) => {
    const mezzo = (g && (g.mezzoLabel || g.macchinaNome || g.macchina || g.nome)) || "Mezzo";
    const gr = g && g.gravita ? ` (${g.gravita})` : "";
    return `${mezzo}${gr}`;
  });
  let text = n === 1 ? "C'è 1 guasto aperto" : `Ci sono ${n} guasti aperti`;
  text += ": " + lines.join("; ");
  if (n > 5) text += `; e altri ${n - 5}.`;
  else text += ".";
  return text;
}

module.exports = {
  GUASTI_CAMPI_TONY,
  STATI_GUASTO_CHIUSI,
  normalizzaStatoGuasto,
  isGuastoChiuso,
  isGuastoAperto,
  nomeMezzoDaId,
  risolviMezzoGuasto,
  arricchisciGuastoAperto,
  arricchisciGuastiAperti,
  selezionaGuastiAperti,
  formatGuastiAperti,
};

/**
 * Guasti aperti per Tony: campi reali, mezzo risolto, stati chiusi allineati all'app.
 * Nessun Firebase: getGuastiAperti in index.js legge Firestore e passa i documenti qui.
 */

const { fraseAltriEccedenti } = require("./plurale-it");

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
    .replace(/-/g, " ")
    .replace(/[?!.,;:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Allineato a shared/js/filtro-guasti-tony.js.
 * @param {string} [message]
 * @returns {"grave"|"non-grave"|"tutti"}
 */
function filtroGravitaGuastiDaMessaggio(message) {
  const m = normalizeGuastiMsg(message);
  if (!m) return "tutti";
  if (/\bnon\s+grav[ei]\b/.test(m)) return "non-grave";
  if (/\b(liev[ei]|piccol[oi]|non\s+bloccant[ei])\b/.test(m)) return "non-grave";
  if (/\bgrav[ei]\b/.test(m) && !/\bnon\s+grav/.test(m)) return "grave";
  if (/\bbloccant[ei]\b/.test(m) && !/\bnon\s+bloccant/.test(m)) return "grave";
  if (/\bferm[oi]\b/.test(m) && !/\bnon\s+ferm/.test(m)) return "grave";
  return "tutti";
}

/**
 * @param {string} [message]
 * @returns {"aperti"|"risolti"|"tutti"}
 */
function filtroStatoGuastiDaMessaggio(message) {
  const m = normalizeGuastiMsg(message);
  if (!m) return "aperti";
  if (/\b(risolt[oi]|riparat[oi]|chius[oi])\b/.test(m)) return "risolti";
  const haStatoAperto = /\b(apert[oi]|in corso|da riparare|da risolvere|attiv[oi]|adesso|ora)\b/.test(m);
  if (/\btutti i guasti\b/.test(m) && !haStatoAperto) return "tutti";
  return "aperti";
}

function gravitaGuastoSalvata(gravita) {
  const g = String(gravita == null ? "" : gravita).trim().toLowerCase().replace(/_/g, "-");
  if (g === "grave" || g === "alta" || g === "bloccante") return "grave";
  if (g === "non-grave" || g === "non grave" || g === "lieve" || g === "bassa") return "non-grave";
  return "";
}

function isGuastoRisolto(stato) {
  const s = normalizzaStatoGuasto(stato);
  return s === "risolto" || s === "riparato" || s === "chiuso";
}

function filtraGuastiPerGravitaEStato(guasti, filtri) {
  const f = filtri || {};
  const gravita = f.gravita === "grave" || f.gravita === "non-grave" ? f.gravita : "tutti";
  const stato = f.stato === "risolti" || f.stato === "tutti" ? f.stato : "aperti";
  return (Array.isArray(guasti) ? guasti : []).filter((g) => {
    if (!g) return false;
    if (stato === "aperti" && !isGuastoAperto(g.stato)) return false;
    if (stato === "risolti" && !isGuastoRisolto(g.stato)) return false;
    if (stato === "tutti" && normalizzaStatoGuasto(g.stato) === "annullato") return false;
    if (gravita === "tutti") return true;
    return gravitaGuastoSalvata(g.gravita) === gravita;
  });
}

function etichettaFiltroGravita(filtroGravita, plurale) {
  if (filtroGravita === "non-grave") return plurale ? "non gravi" : "non grave";
  if (filtroGravita === "grave") return plurale ? "gravi" : "grave";
  return "";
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

function selezionaGuastiPerTipo(guasti, filtroTipo) {
  const modo = filtroTipo === "generici" || filtroTipo === "tutti" ? filtroTipo : "macchine";
  return (Array.isArray(guasti) ? guasti : []).filter((g) => {
    if (!g) return false;
    const generico = isSegnalazioneGenericaGuasto(g);
    if (modo === "tutti") return true;
    if (modo === "generici") return generico;
    return !generico;
  });
}

function messaggioGuastiVuoto(filtroTipo, filtroGravita, filtroStato) {
  if (filtroStato === "risolti") {
    if (filtroGravita === "non-grave") return "Non risultano guasti non gravi risolti.";
    if (filtroGravita === "grave") return "Non risultano guasti gravi risolti.";
    return "Non risultano guasti risolti.";
  }
  if (filtroGravita === "non-grave") return "Non risultano guasti non gravi aperti.";
  if (filtroGravita === "grave") return "Non risultano guasti gravi aperti.";
  if (filtroTipo === "generici") return "Non risultano segnalazioni generiche aperte.";
  if (filtroTipo === "tutti") return "Non risultano segnalazioni aperte.";
  return "Non risultano guasti aperti nel parco macchine.";
}

function intestazioneGuasti(n, filtroTipo, filtroGravita, filtroStato) {
  const gravS = etichettaFiltroGravita(filtroGravita, false);
  const gravP = etichettaFiltroGravita(filtroGravita, true);
  const gravTxtS = gravS ? " " + gravS : "";
  const gravTxtP = gravP ? " " + gravP : "";
  if (filtroStato === "risolti") {
    return n === 1
      ? "C'è 1 guasto" + gravTxtS + " risolto"
      : "Ci sono " + n + " guasti" + gravTxtP + " risolti";
  }
  if (filtroTipo === "generici") {
    return n === 1 ? "C'è 1 segnalazione generica aperta" : "Ci sono " + n + " segnalazioni generiche aperte";
  }
  if (filtroTipo === "tutti") {
    return n === 1 ? "C'è 1 segnalazione aperta" : "Ci sono " + n + " segnalazioni aperte";
  }
  if (n === 1) return "C'è 1 guasto" + gravTxtS + " aperto";
  return "Ci sono " + n + " guasti" + gravTxtP + " aperti";
}

function formatGuastiAperti(guasti, message, filtriOpt) {
  const filtroTipo = filtroGuastiDaMessaggio(message);
  const filtroGravita =
    (filtriOpt && filtriOpt.filtroGravita) || filtroGravitaGuastiDaMessaggio(message);
  const filtroStato =
    (filtriOpt && filtriOpt.filtroStato) || filtroStatoGuastiDaMessaggio(message);
  const perTipo = selezionaGuastiPerTipo(guasti, filtroTipo);
  const list = filtraGuastiPerGravitaEStato(perTipo, { gravita: filtroGravita, stato: filtroStato });
  if (list.length === 0) {
    return messaggioGuastiVuoto(filtroTipo, filtroGravita, filtroStato);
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
  let text = intestazioneGuasti(n, filtroTipo, filtroGravita, filtroStato);
  text += ": " + lines.join("; ");
  const genereCoda = filtroTipo === "generici" || filtroTipo === "tutti" ? "f" : "m";
  if (n > 5) text += `; e ${fraseAltriEccedenti(n - 5, genereCoda)}.`;
  else text += ".";
  return text;
}

/**
 * Quando la domanda ha un filtro esplicito, riduce l'elenco passato all'LLM.
 * @param {object} azienda
 * @param {string} message
 * @returns {object}
 */
function applicaFiltroGuastiAlContestoLlm(azienda, message) {
  if (!azienda || typeof azienda !== "object") return azienda;
  const gravita = filtroGravitaGuastiDaMessaggio(message);
  const stato = filtroStatoGuastiDaMessaggio(message);
  if (gravita === "tutti" && stato === "aperti") return azienda;
  const fonte =
    stato === "aperti"
      ? azienda.guastiAperti
      : Array.isArray(azienda.guastiTutti)
        ? azienda.guastiTutti
        : azienda.guastiAperti;
  const tipo = filtroGuastiDaMessaggio(message);
  const filtrati = filtraGuastiPerGravitaEStato(selezionaGuastiPerTipo(fonte, tipo), {
    gravita,
    stato,
  });
  return Object.assign({}, azienda, {
    guastiAperti: filtrati,
    filtroGuastiApplicato: { gravita, stato, tipo },
  });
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
  filtroGravitaGuastiDaMessaggio,
  filtroStatoGuastiDaMessaggio,
  gravitaGuastoSalvata,
  isGuastoRisolto,
  filtraGuastiPerGravitaEStato,
  selezionaGuastiAperti,
  selezionaGuastiPerTipo,
  formatGuastiAperti,
  applicaFiltroGuastiAlContestoLlm,
};

"use strict";

const { getModuliAttiviFromCtx, hasActiveModule } = require("./tony-module-gate");
const { isTonySegnaOreIntent } = require("./tony-quick-replies");
const { giornoDaFrase, giornoDettoDaFrase } = require("./tony-anno-date");
const { oggiIsoRoma } = require("./tony-riepilogo-lavori-ore-giorno");

/**
 * Unica fonte del testo manager + Manodopera.
 * Il pattern «ho fatto N ore di X» ci mette davanti il riepilogo; la richiesta generica «segna le ore» usa solo questo corpo.
 */
const MANODOPERA_ORE_MANAGER_INFO_BODY =
  "Con il modulo manodopera le ore le segnano operai e caposquadra dal workspace in campo; tu da manager le validi in Validazione ore e pianifichi in Gestione lavori. " +
  "Segnare ore proprie da qui non è ancora previsto: dimmi se vuoi aprire Gestione lavori o Validazione ore.";

function manodoperaOreManagerInfoText(understoodPrefix) {
  const prefix = understoodPrefix ? String(understoodPrefix).trim() : "";
  if (!prefix) return MANODOPERA_ORE_MANAGER_INFO_BODY;
  return `${prefix} ${MANODOPERA_ORE_MANAGER_INFO_BODY}`;
}

/**
 * Parser deterministico pattern attività/ore (Fase 3).
 * Config-driven — estendibile senza patch per pagina.
 * Senza manodopera: diario attività (attivita-form).
 * Con manodopera: il parser non apre pagine (manager non usa diario né Segna ore; operai/capi hanno profilo campo e altri hook).
 */

const ACTIVITY_VERB_MAP = [
  { re: /\btrinciat[oaie]?/i, tipo: "Trinciatura", keywords: ["trinciatur"] },
  { re: /\bpotat[oaie]?/i, tipo: "Potatura", keywords: ["potatur"] },
  { re: /\berpicat[oaie]?/i, tipo: "Erpicatura", keywords: ["erpicatur"] },
  { re: /\bvendemmiat[oaie]?/i, tipo: "Vendemmia", keywords: ["vendemm"] },
  { re: /\barat[oaie]?/i, tipo: "Aratura", keywords: ["aratur"] },
  { re: /\bdiserbat[oaie]?/i, tipo: "Diserbo", keywords: ["diserb"] },
  { re: /\bseminat[oaie]?/i, tipo: "Semina", keywords: ["semina"] },
];

const RELATIVE_DATE_MAP = [
  // Prima di «ieri», che è contenuto in «l'altro ieri».
  { re: /\b(?:l\s*['’]?\s*)?altro\s*ieri\b|\bieri\s+l\s*['’]?\s*altro\b|\bavantieri\b/i, offsetDays: -2 },
  { re: /\bieri\b/i, offsetDays: -1 },
  { re: /\boggi\b/i, offsetDays: 0 },
  { re: /\bdomani\b/i, offsetDays: 1 },
];

function normText(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/**
 * Giorno del lavoro già fatto, nel fuso italiano. Una data senza anno è l'ultima passata.
 * @param {string} message
 * @param {Date} [now]
 * @returns {string|null}
 */
function resolveRelativeDate(message, now) {
  const m = String(message || "");
  const oggi = oggiIsoRoma(now);
  for (const entry of RELATIVE_DATE_MAP) {
    if (entry.re.test(m)) {
      const d = new Date(oggi + "T12:00:00Z");
      d.setUTCDate(d.getUTCDate() + entry.offsetDays);
      return d.toISOString().slice(0, 10);
    }
  }
  return giornoDettoDaFrase(m, oggi, "passato") || giornoDaFrase(m, oggi) || null;
}

function extractHours(message) {
  const m = String(message || "");
  let match =
    m.match(/(\d+(?:[.,]\d+)?)\s*(?:ore|h)\b/i) ||
    m.match(/\b(?:per|da)\s+(\d+(?:[.,]\d+)?)\s*(?:ore|h)?\b/i);
  if (!match) return null;
  const n = parseFloat(String(match[1]).replace(",", "."));
  if (!Number.isFinite(n) || n <= 0 || n > 24) return null;
  return n;
}

function resolveActivityType(message, tipiLavoro) {
  const msgN = normText(message);
  for (const entry of ACTIVITY_VERB_MAP) {
    if (entry.re.test(message)) {
      const tipi = Array.isArray(tipiLavoro) ? tipiLavoro : [];
      const found = tipi.find((t) => {
        const nome = normText(t.nome || t.label || t.id || "");
        return entry.keywords.some((kw) => nome.includes(kw));
      });
      return (found && (found.nome || found.label)) || entry.tipo;
    }
  }
  return null;
}

function resolveTerreno(message, terreni) {
  const list = Array.isArray(terreni) ? terreni : [];
  if (list.length === 0) return { id: null, ambiguous: false };
  const msgN = normText(message);
  const matches = list.filter((t) => {
    const nome = normText(t.nome || t.label || "");
    return nome.length >= 3 && msgN.includes(nome);
  });
  if (matches.length === 1) {
    return { id: matches[0].id || matches[0].nome, nome: matches[0].nome, ambiguous: false };
  }
  if (matches.length > 1) return { id: null, ambiguous: true, matches };
  return { id: null, ambiguous: false };
}

function isActivityPatternMessage(message) {
  const m = String(message || "").toLowerCase();
  if (!/\b(segna|registra|ho\s+(fatto|trinciato|potato|erpicato|lavorato)|segno|segnare)\b/i.test(m)) {
    if (!/\b(trinciat|potat|erpicat|vendemmiat|arat|diserbat|seminat)\w*\b/i.test(m)) return false;
  }
  return extractHours(message) != null || /\b(trinciat|potat|erpicat|vendemmiat)\w*\b/i.test(m);
}

/**
 * @param {{ message: string, history?: object[], ctx: object }} input
 * @returns {{ id: string, text: string, command: object } | null}
 */
function tryTonyActivityPatterns(input) {
  const message = input && input.message ? String(input.message) : "";
  if (!message.trim() || !isActivityPatternMessage(message)) return null;

  const ctx = (input && input.ctx) || {};
  const azienda = ctx.azienda || {};
  const terreni = azienda.terreni || ctx.attivita?.terreni || [];
  const tipiLavoro = azienda.tipiLavoro || [];

  const ore = extractHours(message);
  const tipoLavoro = resolveActivityType(message, tipiLavoro);
  const terreno = resolveTerreno(message, terreni);
  const dataIso = resolveRelativeDate(message);

  if (!tipoLavoro) return null;
  if (terreno.ambiguous) return null;
  if (ore == null) return null;

  const moduliAttivi = getModuliAttiviFromCtx(ctx);
  const manodoperaAttiva = hasActiveModule(moduliAttivi, "manodopera");

  const terrenoLabel = terreno.nome ? ` nel ${terreno.nome}` : "";
  const dataLabel = dataIso ? ` del ${dataIso}` : "";

  if (manodoperaAttiva) {
    const text = manodoperaOreManagerInfoText(
      `Ho capito: ${tipoLavoro.toLowerCase()}${terrenoLabel}, ${ore} ore${dataLabel}.`
    );

    return {
      id: "activity_pattern_manodopera_info",
      text,
      command: null,
    };
  }

  const formData = {
    "attivita-tipo-lavoro": tipoLavoro,
    "attivita-ore": String(ore),
  };
  if (terreno.id) formData["attivita-terreno"] = terreno.id;
  if (dataIso) formData["attivita-data"] = dataIso;

  const text = `Segno ${tipoLavoro.toLowerCase()}${terrenoLabel}: ${ore} ore${dataLabel}. Controlla il form e conferma se manca qualcosa.`;

  return {
    id: "activity_pattern",
    text,
    command: {
      type: "INJECT_FORM_DATA",
      formId: "attivita-form",
      formData,
    },
  };
}

/**
 * Manager / amministratore (profilo di campo nullo) con Manodopera: «segna le ore» senza tipo e ore già riconosciuti dal pattern attività.
 * Non risponde se tryTonyActivityPatterns ha già un esito (es. «ho fatto 4 ore di potatura»).
 * Operaio, caposquadra e tenant senza Manodopera: null (il flusso di oggi resta).
 * @param {{ message?: string, history?: object[], ctx?: object, fieldProfile?: string|null }} input
 * @returns {{ id: string, text: string, command: null } | null}
 */
function tryTonySegnaOreManagerManodopera(input) {
  const message = input && input.message ? String(input.message) : "";
  const fieldProfile = input && input.fieldProfile ? input.fieldProfile : null;
  if (fieldProfile) return null;
  if (!isTonySegnaOreIntent(message)) return null;

  const ctx = (input && input.ctx) || {};
  const activity = tryTonyActivityPatterns({
    message,
    history: input && input.history,
    ctx,
  });
  if (activity) return null;

  const moduliAttivi = getModuliAttiviFromCtx(ctx);
  if (!hasActiveModule(moduliAttivi, "manodopera")) return null;

  return {
    id: "segna_ore_manager_manodopera_info",
    text: MANODOPERA_ORE_MANAGER_INFO_BODY,
    command: null,
  };
}

module.exports = {
  tryTonyActivityPatterns,
  tryTonySegnaOreManagerManodopera,
  MANODOPERA_ORE_MANAGER_INFO_BODY,
  isActivityPatternMessage,
  extractHours,
  resolveActivityType,
  resolveTerreno,
  resolveRelativeDate,
};

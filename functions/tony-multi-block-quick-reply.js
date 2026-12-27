/**
 * Quick reply multi-blocco (Fase 4.3): più domini noti → concatena risposte A senza Gemini.
 * Fallback Gemini se un blocco manca o serve ragionamento.
 */

const { normalizeItTony, shouldSkipQuickReply, isTonyOperationalCreationIntent, tryTonyQuickReplies } = require("./tony-quick-replies");
const { detectDomains } = require("./tony-intent-router");
const { isTonyMeteoQuestion } = require("./meteo-service");
const { isDomandaGiacenze, isDomandaSottoScorta } = require("./tony-giacenze-prodotti");

const MULTI_DOMAIN_MIN = 2;

/**
 * @param {{ message: string, history?: object[], ctx: object, meteoFns?: object }} input
 * @returns {Promise<{ id: string, text: string, command?: object|null }|null>}
 */
async function tryTonyMultiBlockQuickReply(input) {
  const message = input && input.message;
  const ctx = (input && input.ctx) || {};
  const meteoFns = (input && input.meteoFns) || {};

  if (shouldSkipQuickReply(message, ctx)) return null;
  if (isTonyOperationalCreationIntent(message)) return null;

  const domainHits = detectDomains(message);
  const domains = [...new Set(domainHits.map((h) => h.domain))];
  if (domains.length < MULTI_DOMAIN_MIN) return null;

  const blocks = [];
  const usedDomains = new Set();

  const domandaMeteoVera = isTonyMeteoQuestion(message);
  const needsMeteo = domandaMeteoVera;
  const prodottiCtx = (ctx.azienda && ctx.azienda.prodotti) || [];
  const needsMagazzino =
    domains.includes("magazzino") ||
    isDomandaGiacenze(message, prodottiCtx) ||
    isDomandaSottoScorta(message) ||
    /\b(scort|concime|giacenz|sotto\s+zero|sotto\s+scorta|esaurit|negativ)\b/i.test(normalizeItTony(message));
  const msgNorm = normalizeItTony(message);
  const needsScadenze =
    domains.includes("scadenze") ||
    /\bscaden/i.test(msgNorm) ||
    /\bscad(?:e|ono)\b/i.test(msgNorm) ||
    /manutenzion/i.test(msgNorm);
  const needsGuasti = /\bguast/i.test(msgNorm);

  if (needsMeteo && meteoFns) {
    const tryOperativo = meteoFns.tryMeteoOperativoQuickReply;
    const tryGiorno = meteoFns.tryMeteoGiornoQuickReply;
    const tryCondizioni = meteoFns.tryMeteoCondizioniQuickReply;
    const aziendaMeteo = (ctx.azienda && ctx.azienda.meteo) || null;
    if (aziendaMeteo && aziendaMeteo.disponibile && isTonyMeteoQuestion(message)) {
      const terreniNames = ((ctx.azienda && ctx.azienda.terreni) || [])
        .map((t) => String(t.nome || "").trim())
        .filter(Boolean);
      const opts = {
        terreniNames,
        terreniCatalog: (ctx.azienda.terreni || []).map((t) => ({
          id: t.id,
          nome: t.nome,
          tipoCampo: t.tipoCampo || null,
        })),
        history: input.history,
        db: meteoFns.db,
        tenantId: meteoFns.tenantId,
        tonyContext: ctx,
      };
      const meteoText =
        (typeof tryOperativo === "function"
          ? await tryOperativo(message, aziendaMeteo, opts)
          : null) ||
        (typeof tryGiorno === "function" ? tryGiorno(message, aziendaMeteo, { terreniNames }) : null) ||
        (typeof tryCondizioni === "function"
          ? tryCondizioni(message, aziendaMeteo, { terreniNames })
          : null);
      if (meteoText && String(meteoText).trim()) {
        blocks.push({ domain: "meteo", text: String(meteoText).trim() });
        usedDomains.add("meteo");
      }
    }
    if (!usedDomains.has("meteo")) {
      const meteoAttivo =
        aziendaMeteo && (aziendaMeteo.disponibile === true || aziendaMeteo.moduloMeteoAttivo === true);
      blocks.push({
        domain: "meteo",
        text: meteoAttivo
          ? "Non ho un riepilogo meteo sintetico al momento; controlla le previsioni nel modulo Meteo prima del trattamento."
          : "Il modulo Meteo non è attivo: non posso darti previsioni dettagliate, ma conviene verificare le condizioni locali prima del trattamento.",
      });
      usedDomains.add("meteo");
    }
  }

  if (needsMagazzino) {
    const magHit = tryTonyQuickReplies({
      message,
      ctx,
      history: input.history,
    });
    if (
      magHit &&
      magHit.text &&
      (magHit.id === "query_scorte" || magHit.id === "query_giacenze_prodotti")
    ) {
      blocks.push({ domain: "magazzino", text: magHit.text });
      usedDomains.add("magazzino");
    }
  }

  if (needsScadenze) {
    const scadHit = tryTonyQuickReplies({
      message: "quali scadenze abbiamo?",
      ctx,
      history: input.history,
    });
    if (scadHit && scadHit.id === "query_scadenze" && scadHit.text) {
      blocks.push({ domain: "scadenze", text: scadHit.text });
      usedDomains.add("scadenze");
    }
  }

  if (needsGuasti) {
    const guastiHit = tryTonyQuickReplies({
      message: "quali guasti sono aperti?",
      ctx,
      history: input.history,
    });
    if (guastiHit && String(guastiHit.id || "").indexOf("query_guasti_aperti") === 0 && guastiHit.text) {
      blocks.push({ domain: "guasti", text: guastiHit.text });
      usedDomains.add("guasti");
    }
  }

  const required = [
    needsMeteo && "meteo",
    needsMagazzino && "magazzino",
    needsScadenze && "scadenze",
    needsGuasti && "guasti",
  ].filter(Boolean);
  const gotAll = required.every((d) => usedDomains.has(d));
  if (!gotAll || blocks.length < MULTI_DOMAIN_MIN) return null;

  const intro = "Ecco un riepilogo per i punti che hai chiesto:";
  const body = blocks.map((b) => b.text).join("\n\n");
  return {
    id: "multi_block",
    text: `${intro}\n\n${body}`,
    command: null,
  };
}

module.exports = {
  tryTonyMultiBlockQuickReply,
};

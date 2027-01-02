"use strict";

/**
 * Limiti giornalieri e di lunghezza per le chiamate a pagamento di Tony
 * (Gemini, trascrizione, sintesi vocale).
 *
 * Contatori: tenants/{tenantId}/tonyLimitiUso/{docId} — solo Admin SDK.
 * Configurazione: config/tonyLimiti (letta solo dal server, cache breve).
 * Giorno: Europe/Rome. Sabato e domenica sono giorni normali.
 *
 * Se il contatore non riesce a leggere o scrivere, la richiesta passa
 * e l'errore resta nei log: un problema del limite non ferma il lavoro.
 */

const { HttpsError } = require("firebase-functions/v2/https");

const TONY_LIMITI_TIMEZONE = "Europe/Rome";
const TONY_LIMITI_COLLECTION = "tonyLimitiUso";
const TONY_LIMITI_CONFIG_COLLECTION = "config";
const TONY_LIMITI_CONFIG_DOC = "tonyLimiti";
const TONY_LIMITI_CACHE_MS = 60 * 1000;

/**
 * Valori larghi: una giornata intensa con titolare e operai non deve bloccarsi.
 * Domande: ~8 persone × ~80 domande Gemini = 640, tetto azienda 1200.
 * Documenti: un giorno di bolle/fatture resta sotto 80.
 * Trascrizioni: note vocali da telefono, tetto azienda 600.
 * Voce: ogni risposta può essere letta a pezzi, tetto azienda 2500.
 */
const TONY_LIMITI_DEFAULT = Object.freeze({
  domandeAzienda: 1200,
  domandeUtente: 400,
  documentiAzienda: 80,
  documentiUtente: 50,
  trascrizioniAzienda: 600,
  trascrizioniUtente: 200,
  voceAzienda: 2500,
  voceUtente: 800,
  messageMaxChars: 8000,
  historyMaxTurns: 8,
  historyMaxCharsPerTurn: 4000,
  streamMaxBytes: 512 * 1024,
  ttsMaxChars: 40000,
});

const KIND_LIMIT_KEYS = Object.freeze({
  domande: { azienda: "domandeAzienda", utente: "domandeUtente" },
  documenti: { azienda: "documentiAzienda", utente: "documentiUtente" },
  trascrizioni: { azienda: "trascrizioniAzienda", utente: "trascrizioniUtente" },
  voce: { azienda: "voceAzienda", utente: "voceUtente" },
});

const KIND_MESSAGES = Object.freeze({
  domande: "Per oggi Tony ha raggiunto il numero massimo di richieste. Riprova domani.",
  documenti: "Per oggi Tony ha raggiunto il numero massimo di documenti da leggere. Riprova domani.",
  trascrizioni: "Per oggi Tony ha raggiunto il numero massimo di note vocali. Riprova domani.",
  voce: "Per oggi Tony ha raggiunto il numero massimo di letture a voce. Riprova domani.",
});

let cacheLimiti = { valore: null, lettoA: 0 };

function tonyLimitiDayKey(now = new Date()) {
  try {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: TONY_LIMITI_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch (e) {
    return now.toISOString().slice(0, 10);
  }
}

function messaggioLimiteTony(kind) {
  return KIND_MESSAGES[kind] || KIND_MESSAGES.domande;
}

function positiveInt(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.floor(n);
}

function normalizeTonyLimitiConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const out = {};
  for (const key of Object.keys(TONY_LIMITI_DEFAULT)) {
    out[key] = positiveInt(src[key], TONY_LIMITI_DEFAULT[key]);
  }
  if (out.historyMaxTurns < 8) out.historyMaxTurns = 8;
  return out;
}

function resetTonyLimitiCache() {
  cacheLimiti = { valore: null, lettoA: 0 };
}

async function loadTonyLimitiConfig(db, now = Date.now()) {
  if (cacheLimiti.valore && now - cacheLimiti.lettoA < TONY_LIMITI_CACHE_MS) {
    return cacheLimiti.valore;
  }
  try {
    if (!db || typeof db.collection !== "function") {
      const fallback = normalizeTonyLimitiConfig(null);
      cacheLimiti = { valore: fallback, lettoA: now };
      return fallback;
    }
    const snap = await db.collection(TONY_LIMITI_CONFIG_COLLECTION).doc(TONY_LIMITI_CONFIG_DOC).get();
    const dati = snap && snap.exists ? snap.data() || {} : null;
    const normale = normalizeTonyLimitiConfig(dati);
    cacheLimiti = { valore: normale, lettoA: now };
    return normale;
  } catch (e) {
    console.error("[tonyLimiti] lettura config/tonyLimiti:", e && e.message ? e.message : e);
    const fallback = cacheLimiti.valore || normalizeTonyLimitiConfig(null);
    cacheLimiti = { valore: fallback, lettoA: now };
    return fallback;
  }
}

function sanitizeDocPart(value) {
  return String(value || "")
    .trim()
    .replace(/[\/.#$\[\]]/g, "_")
    .slice(0, 700);
}

function assertTonyMessageLength(message, maxChars) {
  const max = positiveInt(maxChars, TONY_LIMITI_DEFAULT.messageMaxChars);
  if (typeof message === "string" && message.length > max) {
    throw new Error("La domanda è troppo lunga. Accorciala un po' e riprova.");
  }
}

function assertTonyTtsTextLength(text, maxChars) {
  const max = positiveInt(maxChars, TONY_LIMITI_DEFAULT.ttsMaxChars);
  if (typeof text === "string" && text.length > max) {
    throw new Error("Il testo da leggere è troppo lungo. Riprova con una risposta più corta.");
  }
}

function sliceTonyHistory(history, opts) {
  const options = opts && typeof opts === "object" ? opts : {};
  const maxTurns = Math.max(8, positiveInt(options.maxTurns, TONY_LIMITI_DEFAULT.historyMaxTurns));
  const maxChars = positiveInt(options.maxCharsPerTurn, TONY_LIMITI_DEFAULT.historyMaxCharsPerTurn);
  const list = Array.isArray(history) ? history : [];
  const sliced = list.length > maxTurns ? list.slice(-maxTurns) : list.slice();
  return sliced.map((turn) => {
    if (!turn || typeof turn !== "object") return turn;
    const parts = Array.isArray(turn.parts) ? turn.parts : null;
    if (!parts || !parts[0] || typeof parts[0] !== "object") return turn;
    const text = parts[0].text != null ? String(parts[0].text) : "";
    if (text.length <= maxChars) return turn;
    const nextParts = parts.slice();
    nextParts[0] = Object.assign({}, parts[0], { text: text.slice(0, maxChars) });
    return Object.assign({}, turn, { parts: nextParts });
  });
}

/**
 * Consuma una richiesta del tetto giornaliero (azienda + utente).
 * @returns {Promise<{ allowed: boolean, failOpen?: boolean, dayKey: string, countAzienda?: number, countUtente?: number }>}
 */
async function consumeTonyLimiteUso(db, opts) {
  const options = opts && typeof opts === "object" ? opts : {};
  const tenantId = sanitizeDocPart(options.tenantId);
  const uid = sanitizeDocPart(options.uid);
  const kind = KIND_LIMIT_KEYS[options.kind] ? options.kind : "domande";
  const now = options.now instanceof Date ? options.now : new Date();
  const dayKey = tonyLimitiDayKey(now);

  if (!tenantId) {
    return { allowed: true, failOpen: true, dayKey };
  }

  try {
    const limiti = options.limiti || (await loadTonyLimitiConfig(db));
    const keys = KIND_LIMIT_KEYS[kind];
    const maxAzienda = limiti[keys.azienda];
    const maxUtente = limiti[keys.utente];
    const admin = require("firebase-admin");
    const aziendaRef = db
      .collection("tenants")
      .doc(tenantId)
      .collection(TONY_LIMITI_COLLECTION)
      .doc("azienda_" + kind + "_" + dayKey);
    const utenteRef = uid
      ? db
          .collection("tenants")
          .doc(tenantId)
          .collection(TONY_LIMITI_COLLECTION)
          .doc("utente_" + uid + "_" + kind + "_" + dayKey)
      : null;

    return await db.runTransaction(async (tx) => {
      const snapA = await tx.get(aziendaRef);
      const countA = snapA.exists ? Number((snapA.data() || {}).count || 0) : 0;
      let countU = 0;
      if (utenteRef) {
        const snapU = await tx.get(utenteRef);
        countU = snapU.exists ? Number((snapU.data() || {}).count || 0) : 0;
      }
      if (countA >= maxAzienda || (utenteRef && countU >= maxUtente)) {
        return { allowed: false, dayKey, countAzienda: countA, countUtente: countU };
      }
      const nextA = countA + 1;
      tx.set(
        aziendaRef,
        {
          count: nextA,
          limit: maxAzienda,
          kind,
          dayKey,
          scope: "azienda",
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      if (utenteRef) {
        const nextU = countU + 1;
        tx.set(
          utenteRef,
          {
            count: nextU,
            limit: maxUtente,
            kind,
            dayKey,
            scope: "utente",
            uid,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
        return { allowed: true, dayKey, countAzienda: nextA, countUtente: nextU };
      }
      return { allowed: true, dayKey, countAzienda: nextA, countUtente: 0 };
    });
  } catch (e) {
    console.error("[tonyLimiti] conteggio non riuscito:", e && e.message ? e.message : e);
    return { allowed: true, failOpen: true, dayKey };
  }
}

async function enforceTonyLimiteOrThrow(db, opts) {
  const result = await consumeTonyLimiteUso(db, opts);
  if (!result.allowed) {
    throw new HttpsError("resource-exhausted", messaggioLimiteTony(opts && opts.kind));
  }
  return result;
}

module.exports = {
  TONY_LIMITI_DEFAULT,
  TONY_LIMITI_TIMEZONE,
  TONY_LIMITI_COLLECTION,
  TONY_LIMITI_CONFIG_DOC,
  tonyLimitiDayKey,
  messaggioLimiteTony,
  normalizeTonyLimitiConfig,
  resetTonyLimitiCache,
  loadTonyLimitiConfig,
  assertTonyMessageLength,
  assertTonyTtsTextLength,
  sliceTonyHistory,
  consumeTonyLimiteUso,
  enforceTonyLimiteOrThrow,
};

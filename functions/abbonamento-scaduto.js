"use strict";

const { HttpsError } = require("firebase-functions/v2/https");
const { isAbbonamentoScaduto } = require("./tenant-plan");

const MESSAGGIO_ABBONAMENTO_SCADUTO =
  "Il tuo abbonamento è scaduto. I tuoi dati sono al sicuro: puoi consultarli e scaricarli. " +
  "Per tornare a registrare i lavori rinnova l'abbonamento.";

/**
 * Ferma una scrittura o un servizio a pagamento se il piano è scaduto.
 * @param {object|null|undefined} tenantData
 * @param {Date} [now]
 */
function assertAbbonamentoNonScaduto(tenantData, now = new Date()) {
  if (!isAbbonamentoScaduto(tenantData, now)) return;
  throw new HttpsError("failed-precondition", MESSAGGIO_ABBONAMENTO_SCADUTO, {
    reason: "abbonamento_scaduto",
  });
}

/**
 * Legge l'azienda e applica la stessa regola.
 * @param {FirebaseFirestore.Firestore} db
 * @param {string} tenantId
 * @param {Date} [now]
 */
async function assertAziendaNonScaduta(db, tenantId, now = new Date()) {
  if (!db || typeof db.collection !== "function" || !tenantId) return;
  const snap = await db.collection("tenants").doc(String(tenantId)).get();
  if (!snap.exists) return;
  assertAbbonamentoNonScaduto(snap.data() || {}, now);
}

module.exports = {
  MESSAGGIO_ABBONAMENTO_SCADUTO,
  assertAbbonamentoNonScaduto,
  assertAziendaNonScaduta,
};

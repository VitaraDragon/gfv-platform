/**
 * Pieno registrato da operaio o caposquadra.
 * Un'uscita su movimentiMagazzino e un solo increment negativo della giacenza.
 */
const admin = require("firebase-admin");
const { FieldValue, Timestamp } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");
const {
  validaPienoCampo,
  prezzoUnitarioDaProdotto,
  validaDataPienoCampo,
  millisMezzogiornoRoma,
  oggiIsoRoma,
} = require("./lib/registra-pieno-campo-core");
const { resolveEffectiveModules } = require("./module-trial");
const { assertAbbonamentoNonScaduto } = require("./abbonamento-scaduto");

function normId(value) {
  if (value == null) return "";
  return String(value).trim();
}

const {
  belongsToTenant,
  rolesForTenant,
} = require("./lib/tenant-membership-access");

function collectRuoli(userData, tenantId) {
  return rolesForTenant(userData, tenantId);
}

function userBelongsToTenant(userData, tenantId) {
  return belongsToTenant(userData, tenantId);
}

function haModuloMagazzino(tenant) {
  return resolveEffectiveModules(tenant || {}).indexOf("magazzino") >= 0;
}

async function capoIdsSquadraPerUtente(db, tenantId, userIds) {
  const mine = new Set(userIds.map(normId).filter(Boolean));
  const snap = await db.collection("tenants").doc(tenantId).collection("squadre").get();
  const capi = new Set();
  snap.forEach((docSnap) => {
    const squadra = docSnap.data() || {};
    const operai = Array.isArray(squadra.operai) ? squadra.operai : [];
    const hit = operai.some((op) => {
      if (op == null) return false;
      if (typeof op === "string") return mine.has(normId(op));
      return mine.has(normId(op.id || op.uid || op.operaioId || op.userId));
    });
    if (hit && squadra.caposquadraId) capi.add(normId(squadra.caposquadraId));
  });
  return Array.from(capi);
}

async function handleRegistraPienoCampo(request, deps) {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError("unauthenticated", "Accedi per registrare il pieno.");
  }
  const data = request.data || {};
  const tenantId = normId(data.tenantId);
  const lavoroId = normId(data.lavoroId);
  const prodottoId = normId(data.prodottoId);
  const quantita = Number(data.quantita);
  if (!tenantId || !lavoroId || !prodottoId) {
    throw new HttpsError("invalid-argument", "Mancano lavoro o carburante.");
  }

  const db = (deps && deps.db) || admin.firestore();
  const userSnap = await db.collection("users").doc(request.auth.uid).get();
  if (!userSnap.exists) {
    throw new HttpsError("permission-denied", "Utente non trovato.");
  }
  const userData = userSnap.data() || {};
  if (!userBelongsToTenant(userData, tenantId)) {
    throw new HttpsError("permission-denied", "Questa azienda non è la tua.");
  }

  const dataPresente = Object.prototype.hasOwnProperty.call(data, "data");
  const checkData = validaDataPienoCampo(data.data, {
    presente: dataPresente,
    now: deps && deps.now,
  });
  if (!checkData.ok) {
    throw new HttpsError(checkData.code || "invalid-argument", checkData.error);
  }

  const tenantSnap = await db.collection("tenants").doc(tenantId).get();
  const tenant = tenantSnap.exists ? tenantSnap.data() : {};
  assertAbbonamentoNonScaduto(tenant);
  const lavoroSnap = await db.collection("tenants").doc(tenantId).collection("lavori").doc(lavoroId).get();
  const lavoro = lavoroSnap.exists ? Object.assign({ id: lavoroSnap.id }, lavoroSnap.data()) : null;
  const userIds = [request.auth.uid, userData.id, userData.uid].map(normId).filter(Boolean);
  const capoIds = await capoIdsSquadraPerUtente(db, tenantId, userIds);

  const prodottoRef = db.collection("tenants").doc(tenantId).collection("prodotti").doc(prodottoId);
  const macchinaId = lavoro ? normId(lavoro.macchinaId) : "";
  const macchinaRef = macchinaId
    ? db.collection("tenants").doc(tenantId).collection("macchine").doc(macchinaId)
    : null;

  let createdId = null;
  try {
  await db.runTransaction(async (tx) => {
    const prodottoSnap = await tx.get(prodottoRef);
    const prodotto = prodottoSnap.exists ? Object.assign({ id: prodottoSnap.id }, prodottoSnap.data()) : null;
    const macchinaSnap = macchinaRef ? await tx.get(macchinaRef) : null;
    const macchina = macchinaSnap && macchinaSnap.exists
      ? Object.assign({ id: macchinaSnap.id }, macchinaSnap.data())
      : null;
    const check = validaPienoCampo({
      userIds,
      ruoli: collectRuoli(userData, tenantId),
      lavoro,
      prodotto,
      macchina,
      quantita,
      capoIdsSquadra: capoIds,
      haModuloMagazzino: haModuloMagazzino(tenant)
    });
    if (!check.ok) {
      const err = new Error(check.error);
      err.gfvCode = check.code || "failed-precondition";
      throw err;
    }
    const movRef = db.collection("tenants").doc(tenantId).collection("movimentiMagazzino").doc();
    createdId = movRef.id;
    const now = Timestamp.now();
    const oggi = oggiIsoRoma(deps && deps.now);
    const dataMovimento =
      checkData.assente || checkData.giorno === oggi
        ? now
        : Timestamp.fromMillis(millisMezzogiornoRoma(checkData.giorno));
    tx.set(movRef, {
      prodottoId,
      data: dataMovimento,
      tipo: "uscita",
      quantita,
      prezzoUnitario: prezzoUnitarioDaProdotto(prodotto),
      lavoroId,
      attivitaId: null,
      note: "Pieno registrato in campo",
      userId: request.auth.uid,
      macchinaId,
      origineCarburante: "pieno",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.update(prodottoRef, {
      giacenza: FieldValue.increment(-quantita),
      updatedAt: FieldValue.serverTimestamp()
    });
  });
  } catch (err) {
    if (err && err.gfvCode) {
      throw new HttpsError(err.gfvCode, err.message);
    }
    console.error("[registraPienoCampo]", err);
    throw new HttpsError("internal", (err && err.message) ? err.message : "Errore registrazione pieno.");
  }

  return { movimentoId: createdId };
}

module.exports = { handleRegistraPienoCampo };

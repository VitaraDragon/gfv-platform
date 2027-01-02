"use strict";

const { HttpsError } = require("firebase-functions/v2/https");
const { callGeminiWithRetry } = require("./tony-gemini-api");
const {
  validateDocumentPages,
  parseExtractedDocumentJson,
  normalizeExtractionResult,
  buildGeminiDocumentParts,
  buildGeminiTranscribeParts,
  isVisionDocumentPage,
  TONY_DOCUMENT_RESPONSE_SCHEMA,
} = require("./config/tony-document-schemas");
const {
  shouldRunSafetySecondPass,
  buildSafetySecondPassParts,
  mergeSafetySecondPass,
} = require("./config/tony-document-safety");
const { tryExtractFatturaPaFromPages, isXmlMime } = require("./config/tony-fatturapa");
const { enforceTonyLimiteOrThrow } = require("./tony-limiti-uso");

const TONY_GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const TONY_DOCUMENT_GEMINI_MODEL =
  process.env.GEMINI_DOCUMENT_MODEL || process.env.GEMINI_MODEL || "gemini-2.5-flash";

const { isManagerOrAdmin } = require("./lib/tenant-membership-access");
const {
  clientTenantIdHint,
  resolveTonyTenantIdFromUser,
  resolveTonyModulesFromTenant,
  TONY_TENANT_MISSING,
} = require("./tony-tenant-auth");
const { resolveEffectiveModules } = require("./module-trial");
const { resolveTenantPlanId } = require("./tenant-plan");
const { assertAziendaNonScaduta } = require("./abbonamento-scaduto");

async function assertManagerOrAdminForTenant(db, uid, tenantId) {
  if (!tenantId || typeof tenantId !== "string") {
    throw new HttpsError("invalid-argument", "tenantId obbligatorio.");
  }
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists) {
    throw new HttpsError("permission-denied", "Utente non trovato.");
  }
  if (!isManagerOrAdmin(snap.data(), tenantId)) {
    throw new HttpsError(
      "permission-denied",
      "Permessi insufficienti: serve ruolo manager o amministratore per acquisire documenti."
    );
  }
}

/**
 * Piano e moduli solo dal doc tenant (niente fallback / merge col client).
 * Tenant mancante o illeggibile → permission-denied (stesso errore, niente oracolo).
 * @returns {Promise<{ planId: string, moduliAttivi: string[] }>}
 */
async function resolveTenantPlanAndModules(db, tenantIdHint) {
  const tid = tenantIdHint ? String(tenantIdHint).trim() : "";
  if (!tid) {
    throw new HttpsError("permission-denied", TONY_TENANT_MISSING);
  }
  let tSnap;
  try {
    tSnap = await db.collection("tenants").doc(tid).get();
  } catch (e) {
    console.warn("[tonyExtractDocument] resolve plan/modules:", e.message);
    throw new HttpsError("permission-denied", TONY_TENANT_MISSING);
  }
  if (!tSnap.exists) {
    throw new HttpsError("permission-denied", TONY_TENANT_MISSING);
  }
  const td = tSnap.data() || {};
  return {
    planId: resolveTenantPlanId(td),
    moduliAttivi: resolveTonyModulesFromTenant(resolveEffectiveModules(td)),
  };
}

/** @deprecated Usa resolveTenantPlanAndModules; mantenuto per test/compat firma (db, dashboard, ctx, tenantId). */
async function resolveTenantSubscriptionPlan(db, _dashboard, _ctx, tenantIdHint) {
  const { planId } = await resolveTenantPlanAndModules(db, tenantIdHint);
  return planId;
}

/**
 * TenantId per Tony documenti: membership attiva obbligatoria (stessa regola #590).
 * Il tenantId del client vale solo come hint se l'utente ne è membro attivo.
 */
async function resolveTenantIdForTony(db, authUid, dashboard, ctx, explicitTenantId) {
  if (!authUid) {
    throw new HttpsError("permission-denied", TONY_TENANT_MISSING);
  }
  let userSnap;
  try {
    userSnap = await db.collection("users").doc(authUid).get();
  } catch (e) {
    console.warn("[tonyExtractDocument] resolveTenantId:", e.message);
    throw new HttpsError("permission-denied", TONY_TENANT_MISSING);
  }
  if (!userSnap.exists) {
    throw new HttpsError("permission-denied", TONY_TENANT_MISSING);
  }
  const userData = userSnap.data() || {};
  const hint = clientTenantIdHint(dashboard, ctx, explicitTenantId);
  const resolved = resolveTonyTenantIdFromUser(userData, hint);
  if (!resolved.ok) {
    throw new HttpsError(resolved.code || "permission-denied", resolved.message);
  }
  return resolved.tenantId;
}

function tenantHasMagazzinoModule(moduliAttivi) {
  return (moduliAttivi || []).some((m) => String(m).toLowerCase() === "magazzino");
}

function geminiDocumentUrl(apiKey) {
  return `https://generativelanguage.googleapis.com/v1beta/models/${TONY_DOCUMENT_GEMINI_MODEL}:generateContent?key=${apiKey}`;
}

/**
 * Passata OCR: testo verbatim. Se fallisce, l'estrazione vision-only resta valida.
 * @param {string} apiKey
 * @param {Array} pages
 * @param {{ retryCount?: number }} [stats]
 * @returns {Promise<string>}
 */
async function transcribeDocumentWithGemini(apiKey, pages, stats) {
  const parts = buildGeminiTranscribeParts(pages);
  if (parts.length < 3) return "";
  const body = {
    contents: [{ parts }],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 8192,
    },
  };
  const res = await callGeminiWithRetry(geminiDocumentUrl(apiKey), body, "tonyExtractDocument-ocr", stats);
  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  return typeof rawText === "string" ? rawText.trim() : "";
}

async function extractDocumentWithGemini(apiKey, pages, stats, options) {
  options = options || {};
  const label = options.label || "tonyExtractDocument";
  const parts = Array.isArray(options.parts)
    ? options.parts
    : buildGeminiDocumentParts(pages, { transcription: options.transcription });
  const generationConfig = {
    temperature: options.temperature != null ? options.temperature : 0.1,
    // Fatture riepilogative: 4096 tronca spesso il JSON a metà array righe
    maxOutputTokens: 8192,
    responseMimeType: "application/json",
  };
  if (options.useSchema !== false) {
    generationConfig.responseSchema = TONY_DOCUMENT_RESPONSE_SCHEMA;
  }
  const url = geminiDocumentUrl(apiKey);
  const body = {
    contents: [{ parts }],
    generationConfig,
  };
  const res = await callGeminiWithRetry(url, body, label, stats);
  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  const finishReason = data?.candidates?.[0]?.finishReason || "";
  try {
    const parsed = parseExtractedDocumentJson(rawText);
    return normalizeExtractionResult(parsed);
  } catch (parseErr) {
    // Secondo tentativo: chiedi solo riparazione JSON (senza ri-leggere l'immagine)
    if (!rawText || typeof rawText !== "string") throw parseErr;
    console.warn(
      "[tonyExtractDocument] JSON parse fallito (" +
        (parseErr && parseErr.message) +
        "), finishReason=" +
        finishReason +
        " — retry riparazione"
    );
    const repairBody = {
      contents: [
        {
          parts: [
            {
              text:
                "Correggi il testo seguente in un UNICO oggetto JSON valido (schema estrazione documento magazzino). " +
                "Niente markdown, niente commenti. Numeri con punto decimale. Chiudi array/oggetti incompleti se troncati.\n\n" +
                rawText,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 8192,
        responseMimeType: "application/json",
      },
    };
    const repairRes = await callGeminiWithRetry(geminiDocumentUrl(apiKey), repairBody, label + "-repair", stats);
    const repairData = await repairRes.json();
    const repairText = repairData?.candidates?.[0]?.content?.parts?.[0]?.text;
    const parsed = parseExtractedDocumentJson(repairText);
    return normalizeExtractionResult(parsed);
  }
}

/**
 * Level B: seconda passata Flash solo se i controlli post-estrazione lo richiedono.
 * @param {string} apiKey
 * @param {Array} pages
 * @param {object} first
 * @param {{ retryCount?: number }} stats
 * @returns {Promise<{ estrazione: object, safetyPassB: boolean, safetyPassBReasons: string[] }>}
 */
async function maybeRunSafetySecondPass(apiKey, pages, first, stats) {
  const gate = shouldRunSafetySecondPass(first);
  if (!gate.run) {
    return { estrazione: first, safetyPassB: false, safetyPassBReasons: [] };
  }
  console.info("[tonyExtractDocument] Level B seconda passata:", gate.reasons.join(", "));
  try {
    const parts = buildSafetySecondPassParts(pages, first, gate.reasons);
    const second = await extractDocumentWithGemini(apiKey, pages, stats, {
      parts,
      label: "tonyExtractDocument-safetyB",
      temperature: 0.05,
    });
    const merged = mergeSafetySecondPass(first, second, gate.reasons);
    return {
      estrazione: merged,
      safetyPassB: true,
      safetyPassBReasons: gate.reasons,
    };
  } catch (e) {
    console.warn(
      "[tonyExtractDocument] Level B fallita, uso prima passata:",
      e && e.message ? e.message : e
    );
    const fallback = Object.assign({}, first, {
      safetyPassB: false,
      safetyPassBAttempted: true,
      safetyPassBReasons: gate.reasons,
      safetyPassBError: e && e.message ? String(e.message).slice(0, 200) : "error",
    });
    return {
      estrazione: fallback,
      safetyPassB: false,
      safetyPassBReasons: gate.reasons,
    };
  }
}

/**
 * Handler callable tonyExtractDocument (Fase 0 PoC).
 * Body: { pages: [{ mimeType, data }], tenantId?, context? }
 */
async function handleTonyExtractDocument(db, request) {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Utente non autenticato.");
  }

  const reqData = request.data || {};
  const ctx = reqData.context != null ? reqData.context : {};
  const dashboard = ctx.dashboard != null ? ctx.dashboard : {};
  const tenantId = await resolveTenantIdForTony(
    db,
    request.auth.uid,
    dashboard,
    ctx,
    reqData.tenantId
  );

  const { planId, moduliAttivi } = await resolveTenantPlanAndModules(db, tenantId);
  if (planId === "free") {
    throw new HttpsError(
      "permission-denied",
      "Tony non è disponibile sul piano Free. Passa al piano Base per usare l'acquisizione documenti."
    );
  }
  await assertAziendaNonScaduta(db, tenantId);

  await assertManagerOrAdminForTenant(db, request.auth.uid, tenantId);

  if (!tenantHasMagazzinoModule(moduliAttivi)) {
    throw new HttpsError(
      "permission-denied",
      "Il modulo Prodotti e Magazzino non è attivo. Attivalo dalla pagina Abbonamento."
    );
  }

  let pages;
  try {
    pages = validateDocumentPages(reqData.pages);
  } catch (e) {
    throw new HttpsError("invalid-argument", e.message || "Pagine non valide.");
  }

  const started = Date.now();
  const fatturapa = tryExtractFatturaPaFromPages(pages);
  if (fatturapa && Array.isArray(fatturapa.righe) && fatturapa.righe.length) {
    const estrazioneXml = normalizeExtractionResult(fatturapa);
    console.info(
      "[tonyExtractDocument] FatturaPA XML:",
      estrazioneXml.numeroDocumento || "(senza numero)",
      "righe=" + estrazioneXml.righe.length
    );
    return {
      ok: true,
      tenantId,
      model: "fatturapa-xml",
      fonteEstrazione: "fatturapa",
      transcriptionUsed: false,
      pagineRicevute: pages.length,
      geminiMs: Date.now() - started,
      geminiRetryCount: 0,
      safetyPassB: false,
      safetyPassBReasons: [],
      estrazione: estrazioneXml,
    };
  }

  const hasVision = pages.some(isVisionDocumentPage);
  const hasXml = pages.some((p) => isXmlMime(p.mimeType));
  if (!hasVision && hasXml) {
    throw new HttpsError(
      "invalid-argument",
      "Non riesco a leggere questo file. Scatta una foto della bolla o della fattura, oppure carica il PDF."
    );
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new HttpsError(
      "failed-precondition",
      "Chiave Gemini non configurata (GEMINI_API_KEY)."
    );
  }

  await enforceTonyLimiteOrThrow(db, {
    tenantId,
    uid: request.auth.uid,
    kind: "documenti",
  });

  const geminiStats = {};
  let estrazione;
  let safetyPassB = false;
  let safetyPassBReasons = [];
  const fonteEstrazione = "gemini";
  let transcriptionUsed = false;
  try {
    let transcription = "";
    try {
      transcription = await transcribeDocumentWithGemini(apiKey, pages, geminiStats);
      transcriptionUsed = transcription.length > 40;
    } catch (ocrErr) {
      console.warn(
        "[tonyExtractDocument] trascrizione OCR saltata:",
        ocrErr && ocrErr.message ? ocrErr.message : ocrErr
      );
    }
    const first = await extractDocumentWithGemini(apiKey, pages, geminiStats, {
      transcription: transcriptionUsed ? transcription : "",
    });
    const passB = await maybeRunSafetySecondPass(apiKey, pages, first, geminiStats);
    estrazione = passB.estrazione;
    safetyPassB = !!passB.safetyPassB;
    safetyPassBReasons = passB.safetyPassBReasons || [];
    if (estrazione && typeof estrazione === "object") {
      estrazione.fonteEstrazione = "gemini";
    }
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    console.error("[tonyExtractDocument] estrazione fallita:", e);
    throw new HttpsError("internal", "Estrazione documento non riuscita: " + (e.message || "errore Gemini"));
  }

  return {
    ok: true,
    tenantId,
    model: TONY_DOCUMENT_GEMINI_MODEL,
    fonteEstrazione,
    transcriptionUsed,
    pagineRicevute: pages.length,
    geminiMs: Date.now() - started,
    geminiRetryCount: geminiStats.retryCount || 0,
    safetyPassB,
    safetyPassBReasons,
    estrazione,
  };
}

module.exports = {
  handleTonyExtractDocument,
  extractDocumentWithGemini,
  transcribeDocumentWithGemini,
  maybeRunSafetySecondPass,
  assertManagerOrAdminForTenant,
  tenantHasMagazzinoModule,
  resolveTenantIdForTony,
  resolveTenantSubscriptionPlan,
  resolveTenantPlanAndModules,
  TONY_GEMINI_MODEL,
  TONY_DOCUMENT_GEMINI_MODEL,
};

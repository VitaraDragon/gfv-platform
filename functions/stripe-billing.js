"use strict";

// Ogni nuovo campo di billing/accesso scritto sul doc tenant va aggiunto a
// toccaCampiFatturazione() (e, se serve, a tenantCreateIsFreeWithoutBilling()) in firestore.rules.

const { HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const Stripe = require("stripe");
const { assertManagerOrAdminForTenant } = require("./email-resend");

/** Allineare a core/config/subscription-plans.js (STRIPE_PRICE_IDS). */
const STRIPE_PRICE_IDS = require("./config/stripe-prices.json");
const BUNDLES_CATALOG = require("./config/bundles-catalog.json");
const {
  markModuleTrialConverted,
  markBundleTrialsConverted,
  isTrialRecordActive,
  getActiveTrialModuleIds,
} = require("./module-trial");
const { resolveTenantPlanId, isAbbonamentoScaduto } = require("./tenant-plan");
const STRIPE_ENV = process.env.STRIPE_ENV || "test";

/**
 * Dipendenze moduli (allineare a core/config/subscription-plans.js requiresModules).
 * Chiave = modulo dipendente, valore = moduli richiesti.
 */
const MODULE_REQUIRES = {
  vendemmiaMeccanica: ["contoTerzi"],
};

/**
 * @param {string} moduleId
 * @param {string[]} moduliAttivi
 * @returns {string[]}
 */
function moduliDaDisattivareInsiemeServer(moduleId, moduliAttivi) {
  const attivi = Array.isArray(moduliAttivi) ? moduliAttivi : [];
  if (!moduleId) return [];
  const out = [moduleId];
  let changed = true;
  while (changed) {
    changed = false;
    Object.keys(MODULE_REQUIRES).forEach((depId) => {
      if (out.includes(depId) || !attivi.includes(depId)) return;
      const req = MODULE_REQUIRES[depId] || [];
      if (req.some((r) => out.includes(r))) {
        out.push(depId);
        changed = true;
      }
    });
  }
  return out;
}

function getStripeClient(apiKey) {
  const key = typeof apiKey === "string" ? apiKey.trim() : "";
  if (!key) {
    throw new HttpsError("failed-precondition", "Stripe non configurato sul server.");
  }
  if (!/^sk_(test|live)_/.test(key)) {
    throw new HttpsError(
      "failed-precondition",
      "STRIPE_SECRET_KEY non valida sul server (attesa sk_test_… o sk_live_…)."
    );
  }
  return new Stripe(key);
}

function wrapStripeError(err) {
  if (!err || typeof err !== "object") {
    throw new HttpsError("internal", "Errore Stripe imprevisto.");
  }
  const type = err.type || err.rawType || "";
  if (type === "StripeAuthenticationError") {
    throw new HttpsError(
      "failed-precondition",
      "Chiave Stripe non valida sul server. Reimposta STRIPE_SECRET_KEY e ridistribuisci le functions."
    );
  }
  const msg =
    (err.raw && err.raw.message) ||
    err.message ||
    "Errore Stripe durante il checkout.";
  throw new HttpsError("failed-precondition", String(msg));
}

function getPriceIdForCatalog(catalogId) {
  const envMap = STRIPE_PRICE_IDS[STRIPE_ENV] || {};
  const priceId = envMap[catalogId];
  return typeof priceId === "string" && priceId.startsWith("price_") ? priceId : null;
}

/** URL di ritorno Checkout: https in produzione; localhost http ammesso in test Stripe. */
function safeCheckoutReturnUrl(u) {
  if (!u || typeof u !== "string") return null;
  const t = u.trim();
  if (/^https:\/\/.+/i.test(t)) return t;
  if (
    STRIPE_ENV === "test" &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(t)
  ) {
    return t;
  }
  return null;
}

function resolveCheckoutRequest(data) {
  const checkoutType =
    data.checkoutType ||
    (data.moduleId ? "module" : data.bundleId ? "bundle" : "plan");
  const catalogId =
    data.catalogId || data.planId || data.moduleId || data.bundleId || "base";
  return { checkoutType, catalogId: String(catalogId) };
}

/**
 * Regola unica sugli stati dell'abbonamento Stripe, per piano, moduli e bundle:
 * - "full": in regola, accesso normale;
 * - "none": nessun accesso (modulo/bundle tolto, piano scaduto);
 * - "unchanged": past_due, incomplete e stati non previsti. Non si attiva e non si toglie nulla.
 * @param {string} status
 * @returns {"full"|"none"|"unchanged"}
 */
function subscriptionAccess(status) {
  if (status === "active" || status === "trialing") return "full";
  if (status === "unpaid" || status === "canceled" || status === "incomplete_expired") return "none";
  return "unchanged";
}

/**
 * L'abbonamento senza accesso è quello collegato al piano/addon? Un vecchio tentativo di acquisto
 * che scade (incomplete_expired) non deve togliere ciò che è pagato con un altro abbonamento.
 */
function isLinkedSubscription(linkedId, subscriptionId, status) {
  if (linkedId) return String(linkedId) === String(subscriptionId);
  return status !== "incomplete_expired";
}

const PAYMENT_PENDING_MESSAGE = "Il pagamento non risulta ancora completato.";

/** Blocca l'attivazione se l'abbonamento letto da Stripe non è in regola. */
function assertSubscriptionInGoodStanding(status) {
  if (subscriptionAccess(status) === "full") return;
  const closed = status === "canceled" || status === "incomplete_expired";
  throw new HttpsError(
    "failed-precondition",
    closed ? "L'abbonamento collegato a questo pagamento non è più attivo." : PAYMENT_PENDING_MESSAGE,
    { reason: "subscription_not_active", subscriptionStatus: status }
  );
}

function isCheckoutSessionPaid(session) {
  return session.payment_status === "paid" || session.payment_status === "no_payment_required";
}

/**
 * Applica abbonamento piano Base al tenant Firestore, secondo lo stato dell'abbonamento.
 * @returns {Promise<"sync"|"expired"|"unchanged">}
 */
async function applyPlanToTenant(db, tenantId, planId, stripeInfo = {}) {
  const tenantRef = db.collection("tenants").doc(tenantId);
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) {
    throw new HttpsError("not-found", "Tenant non trovato.");
  }
  const existing = tenantSnap.data() || {};
  const { subscriptionId, subscriptionStatus } = stripeInfo;
  const access = subscriptionStatus ? subscriptionAccess(subscriptionStatus) : "full";
  if (access === "none" && isLinkedSubscription(existing.stripeSubscriptionId, subscriptionId, subscriptionStatus)) {
    await tenantRef.update({
      status: "expired",
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return "expired";
  }
  if (access !== "full") return "unchanged";

  const updates = {
    plan: planId,
    status: "active",
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  if (stripeInfo.customerId) updates.stripeCustomerId = stripeInfo.customerId;
  if (stripeInfo.subscriptionId) updates.stripeSubscriptionId = stripeInfo.subscriptionId;
  if (stripeInfo.currentPeriodEnd) {
    updates.expiryDate = admin.firestore.Timestamp.fromMillis(stripeInfo.currentPeriodEnd * 1000);
  }
  if (!existing.startDate) {
    updates.startDate = admin.firestore.FieldValue.serverTimestamp();
  }
  await tenantRef.update(updates);
  return "sync";
}

async function applyModulePurchaseToTenant(db, tenantId, moduleId, stripeInfo = {}) {
  const tenantRef = db.collection("tenants").doc(tenantId);
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) {
    throw new HttpsError("not-found", "Tenant non trovato.");
  }
  const existing = tenantSnap.data() || {};
  const modules = Array.isArray(existing.modules) ? [...existing.modules] : [];
  if (!modules.includes(moduleId)) modules.push(moduleId);

  const stripeAddons = Object.assign({}, existing.stripeAddons || {});
  stripeAddons[moduleId] = {
    type: "module",
    subscriptionId: stripeInfo.subscriptionId || null,
    periodEnd: stripeInfo.currentPeriodEnd || null,
    updatedAt: Date.now(),
  };

  const updates = {
    modules,
    stripeAddons,
    moduleTrials: markModuleTrialConverted(existing.moduleTrials, moduleId),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  if (stripeInfo.customerId && !existing.stripeCustomerId) {
    updates.stripeCustomerId = stripeInfo.customerId;
  }
  await tenantRef.update(updates);
}

async function applyBundlePurchaseToTenant(db, tenantId, bundleId, stripeInfo = {}) {
  const bundle = BUNDLES_CATALOG[bundleId];
  if (!bundle || !Array.isArray(bundle.modules)) {
    throw new HttpsError("failed-precondition", `Bundle "${bundleId}" non configurato sul server.`);
  }
  const tenantRef = db.collection("tenants").doc(tenantId);
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) {
    throw new HttpsError("not-found", "Tenant non trovato.");
  }
  const existing = tenantSnap.data() || {};
  const modules = new Set(Array.isArray(existing.modules) ? existing.modules : []);
  bundle.modules.forEach((m) => modules.add(m));

  const activeBundles = Array.isArray(existing.activeBundles) ? [...existing.activeBundles] : [];
  if (!activeBundles.includes(bundleId)) activeBundles.push(bundleId);

  const stripeAddons = Object.assign({}, existing.stripeAddons || {});
  stripeAddons[bundleId] = {
    type: "bundle",
    subscriptionId: stripeInfo.subscriptionId || null,
    periodEnd: stripeInfo.currentPeriodEnd || null,
    modules: bundle.modules,
    updatedAt: Date.now(),
  };

  const updates = {
    modules: Array.from(modules),
    activeBundles,
    stripeAddons,
    moduleTrials: markBundleTrialsConverted(existing.moduleTrials, bundle.modules),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  if (stripeInfo.customerId && !existing.stripeCustomerId) {
    updates.stripeCustomerId = stripeInfo.customerId;
  }
  await tenantRef.update(updates);
}

async function fetchSubscriptionPeriodEnd(stripe, subscriptionId) {
  if (!subscriptionId) return { currentPeriodEnd: null, subscriptionStatus: null };
  try {
    const sub = await stripe.subscriptions.retrieve(String(subscriptionId));
    let currentPeriodEnd = sub.current_period_end || null;
    if (!currentPeriodEnd && sub.items && Array.isArray(sub.items.data) && sub.items.data[0]) {
      currentPeriodEnd = sub.items.data[0].current_period_end || null;
    }
    return {
      currentPeriodEnd,
      subscriptionStatus: sub.status || null,
    };
  } catch (err) {
    console.error("[fetchSubscriptionPeriodEnd]", err.message || err);
    wrapStripeError(err);
  }
  return { currentPeriodEnd: null, subscriptionStatus: null };
}

async function syncTenantFromStripeSubscription(db, stripeApiKey, tenantId) {
  const tenantSnap = await db.collection("tenants").doc(tenantId).get();
  if (!tenantSnap.exists) {
    throw new HttpsError("not-found", "Tenant non trovato.");
  }
  const tenant = tenantSnap.data() || {};
  const subscriptionId = tenant.stripeSubscriptionId;
  if (!subscriptionId) {
    throw new HttpsError("failed-precondition", "Nessun abbonamento Stripe collegato a questo tenant.");
  }
  const stripe = getStripeClient(stripeApiKey);
  const { currentPeriodEnd, subscriptionStatus } = await fetchSubscriptionPeriodEnd(stripe, subscriptionId);
  if (!currentPeriodEnd) {
    throw new HttpsError("failed-precondition", "Impossibile leggere la scadenza da Stripe.");
  }
  // Un abbonamento Stripe del piano esiste solo per Base: il piano Free non passa da Stripe.
  await applyPlanToTenant(db, tenantId, "base", {
    customerId: tenant.stripeCustomerId,
    subscriptionId,
    currentPeriodEnd,
    subscriptionStatus,
  });
  return {
    ok: true,
    expiryDate: new Date(currentPeriodEnd * 1000).toISOString(),
    subscriptionStatus,
  };
}

/**
 * Callable: crea Stripe Checkout Session (piano / modulo / bundle).
 * Body: { tenantId, checkoutType?, catalogId?, planId?, moduleId?, bundleId?, successUrl, cancelUrl }
 */
async function handleCreateStripeCheckoutSession(db, stripeApiKey, request) {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Autenticazione richiesta.");
  }
  const data = request.data || {};
  const tenantId = data.tenantId;
  const { checkoutType, catalogId } = resolveCheckoutRequest(data);
  const successUrl = safeCheckoutReturnUrl(data.successUrl);
  const cancelUrl = safeCheckoutReturnUrl(data.cancelUrl);

  if (!tenantId) {
    throw new HttpsError("invalid-argument", "tenantId obbligatorio.");
  }
  if (!successUrl || !cancelUrl) {
    throw new HttpsError(
      "invalid-argument",
      "successUrl e cancelUrl devono essere URL https validi (in test anche http://localhost o http://127.0.0.1)."
    );
  }

  const tenantSnap = await db.collection("tenants").doc(tenantId).get();
  if (!tenantSnap.exists) {
    throw new HttpsError("not-found", "Tenant non trovato.");
  }
  const tenantPlan = resolveTenantPlanId(tenantSnap.data() || {});

  if (checkoutType === "plan") {
    if (catalogId === "free") {
      throw new HttpsError("invalid-argument", "Il piano Free non richiede pagamento.");
    }
  } else if (tenantPlan === "free") {
    throw new HttpsError(
      "failed-precondition",
      "Attiva prima il piano Base prima di acquistare moduli o bundle."
    );
  } else if (isAbbonamentoScaduto(tenantSnap.data() || {})) {
    throw new HttpsError("failed-precondition", "Rinnova prima l'abbonamento Base.");
  }

  const priceId = getPriceIdForCatalog(catalogId);
  if (!priceId) {
    throw new HttpsError(
      "failed-precondition",
      `Prezzo Stripe non configurato per "${catalogId}".`
    );
  }

  if (checkoutType === "bundle" && !BUNDLES_CATALOG[catalogId]) {
    throw new HttpsError("failed-precondition", `Bundle "${catalogId}" non riconosciuto.`);
  }

  await assertManagerOrAdminForTenant(db, request.auth.uid, tenantId);

  const stripe = getStripeClient(stripeApiKey);
  const email = request.auth.token && request.auth.token.email ? String(request.auth.token.email) : undefined;

  const successWithSession = successUrl.includes("?")
    ? `${successUrl}&checkout=success&session_id={CHECKOUT_SESSION_ID}`
    : `${successUrl}?checkout=success&session_id={CHECKOUT_SESSION_ID}`;
  const cancelWithFlag = cancelUrl.includes("?")
    ? `${cancelUrl}&checkout=cancelled`
    : `${cancelUrl}?checkout=cancelled`;

  const metadata = {
    tenantId,
    checkoutType,
    catalogId,
    uid: request.auth.uid,
  };
  if (checkoutType === "plan") metadata.planId = catalogId;
  if (checkoutType === "module") metadata.moduleId = catalogId;
  if (checkoutType === "bundle") metadata.bundleId = catalogId;

  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: successWithSession,
      cancel_url: cancelWithFlag,
      client_reference_id: tenantId,
      customer_email: email,
      metadata,
      subscription_data: { metadata },
    });
  } catch (err) {
    console.error("[createStripeCheckoutSession]", err.type || err.message);
    wrapStripeError(err);
  }

  if (!session.url) {
    throw new HttpsError("internal", "Impossibile avviare il checkout Stripe.");
  }

  return { url: session.url, sessionId: session.id, checkoutType, catalogId };
}

/**
 * Tenant a cui appartiene una Checkout Session (metadata o client_reference_id).
 * @param {object} session
 * @returns {string|null}
 */
function tenantIdFromCheckoutSession(session) {
  const meta = (session && session.metadata) || {};
  if (meta.tenantId) return String(meta.tenantId);
  if (session && session.client_reference_id) return String(session.client_reference_id);
  return null;
}

/**
 * Applica al tenant ciò che una Checkout Session pagata ha acquistato (piano / modulo / bundle).
 * Idempotente: richiamabile sia dal client al ritorno da Stripe sia dal webhook
 * `checkout.session.completed` (unico canale affidabile quando il ritorno avviene in un
 * browser diverso, es. web app iOS installata che apre Stripe nel browser in-app).
 * @param {object} db Firestore
 * @param {object} stripe client Stripe
 * @param {object} session Checkout Session (già recuperata o dal payload webhook)
 * @param {string} tenantId tenant atteso
 */
async function applyCheckoutSessionToTenant(db, stripe, session, tenantId) {
  if (!tenantId) {
    throw new HttpsError("invalid-argument", "tenantId obbligatorio.");
  }
  if (session.metadata && session.metadata.tenantId && session.metadata.tenantId !== tenantId) {
    throw new HttpsError("permission-denied", "Sessione non valida per questo tenant.");
  }
  if (session.client_reference_id && session.client_reference_id !== tenantId) {
    throw new HttpsError("permission-denied", "Sessione non valida per questo tenant.");
  }
  if (!isCheckoutSessionPaid(session)) {
    throw new HttpsError("failed-precondition", PAYMENT_PENDING_MESSAGE);
  }

  const meta = session.metadata || {};
  const checkoutType = meta.checkoutType || "plan";
  const catalogId = meta.catalogId || meta.planId || meta.moduleId || meta.bundleId || "base";

  let subscriptionId =
    typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  let currentPeriodEnd = null;
  let subscriptionStatus = null;

  if (subscriptionId) {
    const period = await fetchSubscriptionPeriodEnd(stripe, subscriptionId);
    currentPeriodEnd = period.currentPeriodEnd;
    subscriptionStatus = period.subscriptionStatus;
    assertSubscriptionInGoodStanding(subscriptionStatus);
  }

  const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
  const stripeInfo = { customerId, subscriptionId, currentPeriodEnd, subscriptionStatus };

  if (checkoutType === "module") {
    await applyModulePurchaseToTenant(db, tenantId, catalogId, stripeInfo);
    return { ok: true, checkoutType, catalogId, subscriptionId: subscriptionId || null };
  }
  if (checkoutType === "bundle") {
    await applyBundlePurchaseToTenant(db, tenantId, catalogId, stripeInfo);
    return { ok: true, checkoutType, catalogId, subscriptionId: subscriptionId || null };
  }

  await applyPlanToTenant(db, tenantId, catalogId === "free" ? "base" : catalogId, stripeInfo);
  return { ok: true, checkoutType: "plan", catalogId, subscriptionId: subscriptionId || null, expiryDate: currentPeriodEnd };
}

async function handleFulfillStripeCheckout(db, stripeApiKey, request) {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Autenticazione richiesta.");
  }
  const data = request.data || {};
  const tenantId = data.tenantId;
  const sessionId = data.sessionId;

  if (!tenantId || !sessionId) {
    throw new HttpsError("invalid-argument", "tenantId e sessionId obbligatori.");
  }

  await assertManagerOrAdminForTenant(db, request.auth.uid, tenantId);

  const stripe = getStripeClient(stripeApiKey);
  const session = await stripe.checkout.sessions.retrieve(String(sessionId), {
    expand: ["subscription"],
  });

  return applyCheckoutSessionToTenant(db, stripe, session, tenantId);
}

/**
 * Webhook `checkout.session.completed` e `checkout.session.async_payment_succeeded`: fulfillment
 * server-side, indipendente dal ritorno del client alla pagina Abbonamento.
 * @param {object} db Firestore
 * @param {object} stripe client Stripe
 * @param {object} session payload evento
 */
async function handleStripeCheckoutSessionCompleted(db, stripe, session) {
  if (!session || session.mode !== "subscription") {
    return { ok: false, reason: "not_subscription_checkout" };
  }
  const tenantId = tenantIdFromCheckoutSession(session);
  if (!tenantId) {
    console.warn("[stripe-webhook] checkout.session.completed senza tenantId", session.id);
    return { ok: false, reason: "tenant_not_found" };
  }
  if (!isCheckoutSessionPaid(session)) {
    return { ok: false, reason: "not_paid", tenantId };
  }
  try {
    const result = await applyCheckoutSessionToTenant(db, stripe, session, tenantId);
    return Object.assign({ tenantId, sessionId: session.id || null }, result);
  } catch (err) {
    // Non è un guasto: rispondere con errore farebbe solo ripetere l'evento a Stripe.
    if (err.details && err.details.reason === "subscription_not_active") {
      return Object.assign({ ok: false, tenantId }, err.details);
    }
    throw err;
  }
}

async function handleSyncStripeSubscription(db, stripeApiKey, request) {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Autenticazione richiesta.");
  }
  const tenantId = request.data && request.data.tenantId;
  if (!tenantId) {
    throw new HttpsError("invalid-argument", "tenantId obbligatorio.");
  }
  await assertManagerOrAdminForTenant(db, request.auth.uid, tenantId);
  return syncTenantFromStripeSubscription(db, stripeApiKey, tenantId);
}

function normalizeAddonType(raw) {
  const t = String(raw || "").trim().toLowerCase();
  if (t === "bundle") return "bundle";
  return "module";
}

function expiryTimestampToUnixSeconds(expiryDate) {
  if (!expiryDate) return null;
  if (typeof expiryDate.toDate === "function") {
    return Math.floor(expiryDate.toDate().getTime() / 1000);
  }
  if (typeof expiryDate === "number") {
    return expiryDate > 1e12 ? Math.floor(expiryDate / 1000) : Math.floor(expiryDate);
  }
  const parsed = new Date(expiryDate);
  return Number.isNaN(parsed.getTime()) ? null : Math.floor(parsed.getTime() / 1000);
}

function modulesStillCoveredByOtherAddons(modules, activeBundles, stripeAddons, excludeAddonId) {
  const covered = new Set();
  activeBundles.forEach((bundleId) => {
    const bundle = BUNDLES_CATALOG[bundleId];
    if (bundle && Array.isArray(bundle.modules)) {
      bundle.modules.forEach((m) => covered.add(m));
    }
  });
  Object.entries(stripeAddons || {}).forEach(([id, addon]) => {
    if (id === excludeAddonId) return;
    if (addon && addon.pendingDeactivation) return;
    if (addon && addon.type === "module") covered.add(id);
  });
  return covered;
}

/**
 * Rimuove modulo/bundle da accesso app (modules / activeBundles) senza cancellare stripeAddons.
 * Usato alla disattivazione: accesso off subito, riattivazione possibile fino a periodEnd pagato.
 */
function computeAccessAfterRevokeAddon(existing, addonId, addonType) {
  const stripeAddons = existing.stripeAddons || {};
  let modules = Array.isArray(existing.modules) ? [...existing.modules] : [];
  let activeBundles = Array.isArray(existing.activeBundles) ? [...existing.activeBundles] : [];

  if (addonType === "bundle") {
    activeBundles = activeBundles.filter((id) => id !== addonId);
    const bundle = BUNDLES_CATALOG[addonId];
    if (bundle && Array.isArray(bundle.modules)) {
      const stillCovered = modulesStillCoveredByOtherAddons(modules, activeBundles, stripeAddons, addonId);
      modules = modules.filter((modId) => !bundle.modules.includes(modId) || stillCovered.has(modId));
    }
  } else {
    modules = modules.filter((modId) => modId !== addonId);
    activeBundles = activeBundles.filter((bundleId) => {
      const bundle = BUNDLES_CATALOG[bundleId];
      if (!bundle || !Array.isArray(bundle.modules)) return true;
      return bundle.modules.every((modId) => modId === addonId || modules.includes(modId));
    });
  }

  return { modules, activeBundles };
}

/** Ripristina accesso app per addon ancora pagato (riattivazione prima di scadenza). */
function computeAccessAfterRestoreAddon(existing, addonId, addonType) {
  let modules = Array.isArray(existing.modules) ? [...existing.modules] : [];
  let activeBundles = Array.isArray(existing.activeBundles) ? [...existing.activeBundles] : [];

  if (addonType === "bundle") {
    const bundle = BUNDLES_CATALOG[addonId];
    if (bundle && Array.isArray(bundle.modules)) {
      bundle.modules.forEach((m) => {
        if (!modules.includes(m)) modules.push(m);
      });
    }
    if (!activeBundles.includes(addonId)) activeBundles.push(addonId);
  } else if (!modules.includes(addonId)) {
    modules.push(addonId);
  }

  return { modules, activeBundles };
}

/**
 * Rimuove addon scaduto/cancellato da tenant (modules, activeBundles, stripeAddons).
 */
async function finalizeAddonDeactivation(db, tenantId, addonId, addonType) {
  const tenantRef = db.collection("tenants").doc(tenantId);
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) return { ok: false, reason: "tenant_not_found" };

  const existing = tenantSnap.data() || {};
  const stripeAddons = Object.assign({}, existing.stripeAddons || {});
  delete stripeAddons[addonId];

  let modules = Array.isArray(existing.modules) ? [...existing.modules] : [];
  let activeBundles = Array.isArray(existing.activeBundles) ? [...existing.activeBundles] : [];

  if (addonType === "bundle") {
    activeBundles = activeBundles.filter((id) => id !== addonId);
    const bundle = BUNDLES_CATALOG[addonId];
    if (bundle && Array.isArray(bundle.modules)) {
      const stillCovered = modulesStillCoveredByOtherAddons(modules, activeBundles, stripeAddons, addonId);
      modules = modules.filter((modId) => !bundle.modules.includes(modId) || stillCovered.has(modId));
    }
  } else {
    modules = modules.filter((modId) => modId !== addonId);
    activeBundles = activeBundles.filter((bundleId) => {
      const bundle = BUNDLES_CATALOG[bundleId];
      if (!bundle || !Array.isArray(bundle.modules)) return true;
      return bundle.modules.every((modId) => modId === addonId || modules.includes(modId));
    });
  }

  await tenantRef.update({
    modules,
    activeBundles,
    stripeAddons,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { ok: true, modules, activeBundles };
}

async function markAddonPendingDeactivation(db, tenantId, addonId, addonType, deactivatesAtUnix) {
  const tenantRef = db.collection("tenants").doc(tenantId);
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) {
    throw new HttpsError("not-found", "Tenant non trovato.");
  }
  const existing = tenantSnap.data() || {};
  const stripeAddons = Object.assign({}, existing.stripeAddons || {});
  const prev = stripeAddons[addonId] || { type: addonType };
  stripeAddons[addonId] = Object.assign({}, prev, {
    type: addonType,
    pendingDeactivation: true,
    cancelAtPeriodEnd: true,
    deactivatesAt: deactivatesAtUnix,
    periodEnd: deactivatesAtUnix,
    updatedAt: Date.now(),
  });

  const { modules, activeBundles } = computeAccessAfterRevokeAddon(existing, addonId, addonType);

  await tenantRef.update({
    stripeAddons,
    modules,
    activeBundles,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return {
    ok: true,
    addonId,
    addonType,
    accessRevoked: true,
    modules,
    activeBundles,
    deactivatesAt: deactivatesAtUnix,
    deactivatesAtIso: deactivatesAtUnix ? new Date(deactivatesAtUnix * 1000).toISOString() : null,
  };
}

async function clearAddonPendingDeactivation(db, tenantId, addonId, addonType, periodEndUnix, subscriptionId) {
  const tenantRef = db.collection("tenants").doc(tenantId);
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) {
    throw new HttpsError("not-found", "Tenant non trovato.");
  }
  const existing = tenantSnap.data() || {};
  const stripeAddons = Object.assign({}, existing.stripeAddons || {});
  const prev = stripeAddons[addonId] || { type: addonType };
  stripeAddons[addonId] = Object.assign({}, prev, {
    type: addonType,
    pendingDeactivation: false,
    cancelAtPeriodEnd: false,
    deactivatesAt: null,
    periodEnd: periodEndUnix || prev.periodEnd || null,
    updatedAt: Date.now(),
  });
  // Dopo unpaid il record non c'è più: senza abbonamento collegato una disdetta non arriverebbe a Stripe.
  if (!prev.subscriptionId && subscriptionId) stripeAddons[addonId].subscriptionId = subscriptionId;

  const { modules, activeBundles } = computeAccessAfterRestoreAddon(existing, addonId, addonType);

  await tenantRef.update({
    stripeAddons,
    modules,
    activeBundles,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { ok: true, addonId, accessRestored: true, modules, activeBundles };
}

function resolveAddonStripeRecord(tenant, addonId, addonType) {
  const stripeAddons = tenant.stripeAddons || {};
  if (stripeAddons[addonId]) {
    return { addon: stripeAddons[addonId], billingKey: addonId };
  }
  if (addonType === "module") {
    const activeBundles = Array.isArray(tenant.activeBundles) ? tenant.activeBundles : [];
    for (const bundleId of activeBundles) {
      const bundle = BUNDLES_CATALOG[bundleId];
      if (bundle && bundle.modules.includes(addonId) && stripeAddons[bundleId]) {
        return {
          addon: stripeAddons[bundleId],
          billingKey: bundleId,
          billedViaBundleId: bundleId,
        };
      }
    }
  }
  return { addon: null, billingKey: addonId };
}

function bundleIdCoveringModule(tenant, moduleId) {
  const activeBundles = Array.isArray(tenant.activeBundles) ? tenant.activeBundles : [];
  for (const bundleId of activeBundles) {
    const bundle = BUNDLES_CATALOG[bundleId];
    if (bundle && Array.isArray(bundle.modules) && bundle.modules.includes(moduleId)) {
      return bundleId;
    }
  }
  return null;
}

/** Piano Base o abbonamento di un bundle: non vanno mai annullati da una disattivazione modulo. */
function isBaseOrBundleSubscriptionId(tenant, subscriptionId) {
  if (!subscriptionId) return false;
  const sid = String(subscriptionId);
  if (tenant.stripeSubscriptionId && String(tenant.stripeSubscriptionId) === sid) return true;
  const addons = tenant.stripeAddons || {};
  for (const [id, rec] of Object.entries(addons)) {
    if (!rec || rec.subscriptionId == null) continue;
    if (String(rec.subscriptionId) !== sid) continue;
    if (rec.type === "bundle" || BUNDLES_CATALOG[id]) return true;
  }
  return false;
}

function effectiveModuleIdsForCascade(tenant) {
  const paid = Array.isArray(tenant.modules) ? tenant.modules : [];
  const trials = getActiveTrialModuleIds(tenant.moduleTrials);
  return Array.from(new Set(paid.concat(trials)));
}

async function expireModuleTrialNow(db, tenantId, moduleId) {
  const tenantRef = db.collection("tenants").doc(tenantId);
  const snap = await tenantRef.get();
  if (!snap.exists) return;
  const existing = snap.data() || {};
  const trials = Object.assign({}, existing.moduleTrials || {});
  if (trials[moduleId] && trials[moduleId].status === "active") {
    trials[moduleId] = Object.assign({}, trials[moduleId], {
      status: "expired",
      expiredAt: Date.now(),
    });
  }
  const modules = Array.isArray(existing.modules)
    ? existing.modules.filter((id) => id !== moduleId)
    : [];
  await tenantRef.update({
    moduleTrials: trials,
    modules,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
}

/**
 * Callable: disattiva modulo/bundle a fine periodo (cancel_at_period_end su Stripe).
 * Body: { tenantId, addonId, addonType?: 'module'|'bundle' }
 * Risposta modulo: addonId + deactivatesAt del modulo cliccato, cascaded: [{id, deactivatesAt}].
 * stripeClient opzionale: solo i test iniettano Stripe finto.
 */
async function handleCancelStripeAddon(db, stripeApiKey, request, stripeClient) {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Autenticazione richiesta.");
  }
  const data = request.data || {};
  const tenantId = data.tenantId;
  const addonId = data.addonId || data.moduleId || data.bundleId;
  const addonType = normalizeAddonType(data.addonType || (data.bundleId ? "bundle" : "module"));

  if (!tenantId || !addonId) {
    throw new HttpsError("invalid-argument", "tenantId e addonId obbligatori.");
  }

  await assertManagerOrAdminForTenant(db, request.auth.uid, tenantId);

  const tenantSnap = await db.collection("tenants").doc(tenantId).get();
  if (!tenantSnap.exists) {
    throw new HttpsError("not-found", "Tenant non trovato.");
  }
  const tenant = tenantSnap.data() || {};

  if (addonType === "bundle") {
    if (!Array.isArray(tenant.activeBundles) || !tenant.activeBundles.includes(addonId)) {
      throw new HttpsError("failed-precondition", "Il bundle non è attivo.");
    }
  }

  const { addon, billingKey, billedViaBundleId } = resolveAddonStripeRecord(tenant, addonId, addonType);

  if (addonType === "bundle") {
    if (addon && addon.pendingDeactivation) {
      return {
        ok: true,
        alreadyPending: true,
        addonId: billingKey,
        deactivatesAt: addon.deactivatesAt || addon.periodEnd || null,
      };
    }
    const subscriptionId = addon && addon.subscriptionId ? String(addon.subscriptionId) : null;
    if (
      subscriptionId &&
      tenant.stripeSubscriptionId &&
      String(subscriptionId) === String(tenant.stripeSubscriptionId)
    ) {
      throw new HttpsError(
        "failed-precondition",
        "Questo abbonamento coincide con il piano Base e non viene annullato."
      );
    }
    if (!subscriptionId) {
      await finalizeAddonDeactivation(db, tenantId, billingKey, "bundle");
      return {
        ok: true,
        immediate: true,
        addonId: billingKey,
        deactivatesAt: null,
        cascaded: [],
        message: "Addon senza abbonamento Stripe collegato: disattivazione immediata.",
      };
    }
    const stripe = stripeClient || getStripeClient(stripeApiKey);
    let deactivatesAtUnix = addon.periodEnd || null;
    try {
      const sub = await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true });
      deactivatesAtUnix = sub.current_period_end || deactivatesAtUnix;
      if (!deactivatesAtUnix && sub.items && sub.items.data && sub.items.data[0]) {
        deactivatesAtUnix = sub.items.data[0].current_period_end || null;
      }
    } catch (err) {
      console.error("[cancelStripeAddon]", err.message || err);
      wrapStripeError(err);
    }
    if (!deactivatesAtUnix) {
      deactivatesAtUnix = expiryTimestampToUnixSeconds(tenant.expiryDate);
    }
    const result = await markAddonPendingDeactivation(db, tenantId, billingKey, "bundle", deactivatesAtUnix);
    return Object.assign({ ok: true, immediate: false, accessRevoked: true, cascaded: [] }, result);
  }

  const stillListed = Array.isArray(tenant.modules) && tenant.modules.includes(addonId);
  const ownRecord = (tenant.stripeAddons || {})[addonId] || null;
  if (billedViaBundleId && stillListed && !ownRecord) {
    throw new HttpsError(
      "failed-precondition",
      `Il modulo è incluso nel bundle attivo. Disattiva il bundle "${billedViaBundleId}".`
    );
  }

  const cascadeIds = moduliDaDisattivareInsiemeServer(addonId, effectiveModuleIdsForCascade(tenant));

  async function readTenantFresh() {
    const snap = await db.collection("tenants").doc(tenantId).get();
    if (!snap.exists) throw new HttpsError("not-found", "Tenant non trovato.");
    return snap.data() || {};
  }

  /**
   * Disattiva un modulo usando solo stripeAddons[id].
   * In cascata: bundle o record assente → skipped; prova senza Stripe → spegnimento locale.
   */
  async function cancelOneModule(oneId, cascadeMember) {
    const t = await readTenantFresh();
    const rec = (t.stripeAddons || {})[oneId] || null;
    const inModules = Array.isArray(t.modules) && t.modules.includes(oneId);
    const trialOn = isTrialRecordActive((t.moduleTrials || {})[oneId]);
    const ownSub = rec && rec.subscriptionId ? String(rec.subscriptionId) : "";
    const bundleId = bundleIdCoveringModule(t, oneId);
    const known = !!rec || !!(t.moduleTrials && t.moduleTrials[oneId]);

    if (rec && rec.pendingDeactivation) {
      return {
        outcome: "done",
        id: oneId,
        deactivatesAt: rec.deactivatesAt || rec.periodEnd || null,
        immediate: false,
        alreadyPending: true,
      };
    }

    if (!inModules && !trialOn) {
      if (!known && !cascadeMember) return { outcome: "missing", id: oneId };
      return {
        outcome: "done",
        id: oneId,
        deactivatesAt: null,
        immediate: true,
        alreadyInactive: true,
      };
    }

    if (trialOn && !ownSub) {
      await expireModuleTrialNow(db, tenantId, oneId);
      return { outcome: "done", id: oneId, deactivatesAt: null, immediate: true };
    }

    if (cascadeMember && (bundleId || !rec)) {
      return {
        outcome: "skipped",
        id: oneId,
        reason: bundleId ? "billedViaBundleId" : "no_own_record",
      };
    }

    if (ownSub && isBaseOrBundleSubscriptionId(t, ownSub)) {
      if (!cascadeMember) {
        throw new HttpsError(
          "failed-precondition",
          "Questo abbonamento coincide con il piano Base o con un bundle e non viene annullato."
        );
      }
      return { outcome: "skipped", id: oneId, reason: "protected_subscription" };
    }

    if (!ownSub) {
      await finalizeAddonDeactivation(db, tenantId, oneId, "module");
      if (trialOn) await expireModuleTrialNow(db, tenantId, oneId);
      return { outcome: "done", id: oneId, deactivatesAt: null, immediate: true };
    }

    const stripe = stripeClient || getStripeClient(stripeApiKey);
    let deactivatesAtUnix = rec.periodEnd || null;
    try {
      const sub = await stripe.subscriptions.update(ownSub, { cancel_at_period_end: true });
      deactivatesAtUnix = sub.current_period_end || deactivatesAtUnix;
      if (!deactivatesAtUnix && sub.items && sub.items.data && sub.items.data[0]) {
        deactivatesAtUnix = sub.items.data[0].current_period_end || null;
      }
    } catch (err) {
      console.error("[cancelStripeAddon]", oneId, err.message || err);
      wrapStripeError(err);
    }
    if (!deactivatesAtUnix) {
      deactivatesAtUnix = expiryTimestampToUnixSeconds(t.expiryDate);
    }
    const marked = await markAddonPendingDeactivation(db, tenantId, oneId, "module", deactivatesAtUnix);
    return {
      outcome: "done",
      id: oneId,
      deactivatesAt: marked.deactivatesAt || deactivatesAtUnix,
      immediate: false,
    };
  }

  const primary = await cancelOneModule(addonId, false);
  if (primary.outcome === "missing") {
    const fresh = await readTenantFresh();
    const dependentsLeft = cascadeIds.some((id) => {
      if (id === addonId) return false;
      const mods = Array.isArray(fresh.modules) ? fresh.modules : [];
      return mods.includes(id) || isTrialRecordActive((fresh.moduleTrials || {})[id]);
    });
    if (!dependentsLeft) {
      throw new HttpsError("failed-precondition", "Il modulo non è attivo.");
    }
  }

  const cascaded = [];
  const skipped = [];
  for (const oneId of cascadeIds) {
    if (oneId === addonId) continue;
    const res = await cancelOneModule(oneId, true);
    if (res.outcome === "skipped") {
      skipped.push({ id: res.id, reason: res.reason });
      continue;
    }
    if (res.outcome === "done" && !res.alreadyInactive) {
      cascaded.push({ id: res.id, deactivatesAt: res.deactivatesAt == null ? null : res.deactivatesAt });
    }
  }

  const clicked = primary.outcome === "done" ? primary : { deactivatesAt: null, immediate: false, alreadyPending: false };
  return {
    ok: true,
    immediate: !!clicked.immediate,
    accessRevoked: true,
    alreadyPending: !!clicked.alreadyPending,
    addonId,
    deactivatesAt: clicked.deactivatesAt == null ? null : clicked.deactivatesAt,
    cascaded,
    skipped,
  };
}

/**
 * Callable: annulla disattivazione programmata (cancel_at_period_end = false).
 * Body: { tenantId, addonId, addonType?: 'module'|'bundle' }
 */
async function handleReactivateStripeAddon(db, stripeApiKey, request) {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Autenticazione richiesta.");
  }
  const data = request.data || {};
  const tenantId = data.tenantId;
  const addonId = data.addonId || data.moduleId || data.bundleId;
  const addonType = normalizeAddonType(data.addonType || (data.bundleId ? "bundle" : "module"));

  if (!tenantId || !addonId) {
    throw new HttpsError("invalid-argument", "tenantId e addonId obbligatori.");
  }

  await assertManagerOrAdminForTenant(db, request.auth.uid, tenantId);

  const tenantSnap = await db.collection("tenants").doc(tenantId).get();
  if (!tenantSnap.exists) {
    throw new HttpsError("not-found", "Tenant non trovato.");
  }
  const tenant = tenantSnap.data() || {};
  const { addon, billingKey } = resolveAddonStripeRecord(tenant, addonId, addonType);

  if (!addon || !addon.pendingDeactivation) {
    throw new HttpsError("failed-precondition", "Nessuna disattivazione programmata per questo addon.");
  }

  const subscriptionId = addon.subscriptionId ? String(addon.subscriptionId) : null;
  let periodEndUnix = addon.periodEnd || addon.deactivatesAt || null;

  if (subscriptionId) {
    const stripe = getStripeClient(stripeApiKey);
    const { subscriptionStatus } = await fetchSubscriptionPeriodEnd(stripe, subscriptionId);
    assertSubscriptionInGoodStanding(subscriptionStatus);
    try {
      const sub = await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: false });
      periodEndUnix = sub.current_period_end || periodEndUnix;
    } catch (err) {
      console.error("[reactivateStripeAddon]", err.message || err);
      wrapStripeError(err);
    }
  }

  await clearAddonPendingDeactivation(db, tenantId, billingKey, addonType, periodEndUnix);
  return { ok: true, addonId: billingKey, periodEnd: periodEndUnix };
}

function idStripe(valore) {
  if (!valore) return null;
  if (typeof valore === "string") return valore;
  return valore.id || null;
}

function addonCollegato(tenant, subscriptionId) {
  if (!subscriptionId) return false;
  const sid = String(subscriptionId);
  const addons = (tenant && tenant.stripeAddons) || {};
  return Object.values(addons).some((entry) => entry && String(entry.subscriptionId) === sid);
}

/**
 * L'azienda trovata deve esistere e appartenere a quell'abbonamento o cliente.
 * La prima fattura può arrivare prima che l'acquisto sia registrato: in quel caso
 * si accetta l'azienda indicata dal checkout, se il cliente non è di un'altra azienda.
 */
async function aziendaAppartiene(db, tenantId, tenant, { subscriptionId, customerId, metadata }) {
  if (!tenant) return false;
  if (subscriptionId && String(tenant.stripeSubscriptionId || "") === String(subscriptionId)) return true;
  if (addonCollegato(tenant, subscriptionId)) return true;
  if (customerId && String(tenant.stripeCustomerId || "") === String(customerId)) return true;
  const meta = metadata || {};
  const daCheckout = meta.tenantId && String(meta.tenantId) === String(tenantId) && meta.checkoutType;
  if (!daCheckout) return false;
  if (!customerId) return true;
  const altre = await db.collection("tenants").where("stripeCustomerId", "==", String(customerId)).limit(5).get();
  return altre.docs.every((docSnap) => docSnap.id === tenantId);
}

async function trovaAziendaPerAbbonamento(db, { subscriptionId, metadata, customerId }) {
  const sid = subscriptionId ? String(subscriptionId) : "";
  if (sid) {
    const byBase = await db.collection("tenants").where("stripeSubscriptionId", "==", sid).limit(1).get();
    if (!byBase.empty) return byBase.docs[0].id;
  }

  const meta = metadata || {};
  if (meta.tenantId) {
    const snap = await db.collection("tenants").doc(String(meta.tenantId)).get();
    if (snap.exists) {
      const data = snap.data() || {};
      const ok = await aziendaAppartiene(db, snap.id, data, {
        subscriptionId: sid,
        customerId,
        metadata: meta,
      });
      if (ok) return snap.id;
    }
  }

  if (customerId) {
    const byCustomer = await db.collection("tenants").where("stripeCustomerId", "==", String(customerId)).limit(5).get();
    const candidati = [];
    for (const docSnap of byCustomer.docs) {
      const data = docSnap.data() || {};
      if (!sid || addonCollegato(data, sid) || String(data.stripeSubscriptionId || "") === sid) {
        candidati.push(docSnap.id);
      }
    }
    if (candidati.length === 1) return candidati[0];
    if (byCustomer.docs.length === 1 && !sid) return byCustomer.docs[0].id;
  }

  console.error("[stripe] azienda non trovata per abbonamento", sid || "(senza id)");
  return null;
}

/** Ricerca diretta: prima l'abbonamento Base, poi il cliente. Mai la lettura di tutte le aziende. */
async function findTenantIdBySubscriptionId(db, subscriptionId, extra) {
  const info = extra || {};
  return trovaAziendaPerAbbonamento(db, {
    subscriptionId,
    metadata: info.metadata,
    customerId: info.customerId,
  });
}

const NOMI_MODULO = {
  manodopera: "Manodopera",
  parcoMacchine: "Parco Macchine",
  contoTerzi: "Conto Terzi",
  vendemmiaMeccanica: "Vendemmia Meccanica",
  vigneto: "Vigneto",
  frutteto: "Frutteto",
  seminativo: "Seminativo",
  orticole: "Orticole",
  magazzino: "Prodotti e Magazzino",
  tony: "Tony",
  report: "Report",
  meteo: "Meteo",
  trattamenti: "Trattamenti",
};

function nomeAbbonamento(tipo, catalogId) {
  if (tipo === "plan") return "piano Base";
  if (tipo === "bundle") {
    const bundle = BUNDLES_CATALOG[catalogId];
    return bundle && bundle.label ? "bundle " + bundle.label : "bundle";
  }
  if (tipo === "module") return "modulo " + (NOMI_MODULO[catalogId] || catalogId || "");
  return "abbonamento";
}

function catalogoDaPrezzo(subscription) {
  const priceId =
    subscription &&
    subscription.items &&
    subscription.items.data &&
    subscription.items.data[0] &&
    (subscription.items.data[0].price?.id || subscription.items.data[0].price);
  if (!priceId || typeof priceId !== "string") return null;
  const prezzi = STRIPE_PRICE_IDS[STRIPE_ENV] || {};
  for (const [catalogId, id] of Object.entries(prezzi)) {
    if (id === priceId) return catalogId;
  }
  return null;
}

function riconosciTipoAbbonamento(tenant, subscription) {
  const sid = String(subscription.id || "");
  if (tenant.stripeSubscriptionId && String(tenant.stripeSubscriptionId) === sid) {
    return { checkoutType: "plan", catalogId: "base" };
  }
  const meta = subscription.metadata || {};
  if (meta.checkoutType === "plan" || meta.checkoutType === "module" || meta.checkoutType === "bundle") {
    return {
      checkoutType: meta.checkoutType,
      catalogId: meta.catalogId || meta.planId || meta.moduleId || meta.bundleId || null,
    };
  }
  for (const [id, entry] of Object.entries(tenant.stripeAddons || {})) {
    if (entry && String(entry.subscriptionId) === sid) {
      return { checkoutType: entry.type === "bundle" ? "bundle" : "module", catalogId: id };
    }
  }
  const daPrezzo = catalogoDaPrezzo(subscription);
  if (daPrezzo === "base") return { checkoutType: "plan", catalogId: "base" };
  if (daPrezzo && BUNDLES_CATALOG[daPrezzo]) return { checkoutType: "bundle", catalogId: daPrezzo };
  if (daPrezzo) return { checkoutType: "module", catalogId: daPrezzo };
  return null;
}

function avvisiDi(tenant) {
  const stato = tenant && tenant.subscriptionStatus;
  if (!stato || typeof stato !== "object" || Array.isArray(stato)) return {};
  const mappa = stato.avvisiPagamento;
  if (!mappa || typeof mappa !== "object" || Array.isArray(mappa)) return {};
  return Object.assign({}, mappa);
}

function statoConAvvisi(tenant, avvisi) {
  const precedente = tenant && tenant.subscriptionStatus;
  if (precedente && (typeof precedente !== "object" || Array.isArray(precedente))) {
    return precedente;
  }
  const base = precedente && typeof precedente === "object" ? Object.assign({}, precedente) : {};
  base.avvisiPagamento = avvisi;
  return base;
}

async function scriviAvvisi(tenantRef, tenant, avvisi) {
  const patch = {
    subscriptionStatus: statoConAvvisi(tenant, avvisi),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  if (Object.keys(avvisi).length > 0) {
    if (!tenant.billingPaymentFailedAt) {
      patch.billingPaymentFailedAt = admin.firestore.FieldValue.serverTimestamp();
    }
  } else if (tenant.billingPaymentFailedAt) {
    patch.billingPaymentFailedAt = admin.firestore.FieldValue.delete();
  }
  await tenantRef.update(patch);
}

const STATI_PAGAMENTO_IN_SOSPESO = new Set(["past_due", "unpaid", "incomplete"]);

async function nessunPagamentoInSospeso(stripe, customerId) {
  if (!stripe || !customerId || !stripe.subscriptions || typeof stripe.subscriptions.search !== "function") {
    return false;
  }
  try {
    const esito = await stripe.subscriptions.search({
      query: `customer:"${customerId}"`,
      limit: 100,
    });
    const lista = (esito && esito.data) || [];
    return lista.every((sub) => !STATI_PAGAMENTO_IN_SOSPESO.has(String(sub.status || "")));
  } catch (err) {
    console.error("[stripe] controllo pagamenti in sospeso:", err.message || err);
    return false;
  }
}

async function syncAddonFromStripeSubscription(db, subscription, eventType) {
  const meta = subscription.metadata || {};
  const customerId = idStripe(subscription.customer);
  const tenantId = await trovaAziendaPerAbbonamento(db, {
    subscriptionId: subscription.id,
    metadata: meta,
    customerId,
  });
  if (!tenantId) {
    console.error("[stripe-webhook] tenant non trovato per subscription", subscription.id);
    return { ok: false, reason: "tenant_not_found" };
  }

  const tenantSnapPre = await db.collection("tenants").doc(tenantId).get();
  if (!tenantSnapPre.exists) {
    console.error("[stripe-webhook] tenant non trovato per subscription", subscription.id);
    return { ok: false, reason: "tenant_not_found" };
  }
  const riconosciuto = riconosciTipoAbbonamento(tenantSnapPre.data() || {}, subscription);
  if (!riconosciuto) {
    console.error("[stripe-webhook] tipo abbonamento non riconosciuto", subscription.id);
    return { ok: false, reason: "tipo_sconosciuto" };
  }
  const checkoutType = riconosciuto.checkoutType;
  const catalogId = riconosciuto.catalogId;
  const status = eventType === "customer.subscription.deleted" ? "canceled" : subscription.status || "";
  const access = subscriptionAccess(status);
  const cancelAtPeriodEnd = !!subscription.cancel_at_period_end;
  let periodEnd = subscription.current_period_end || null;
  if (!periodEnd && subscription.items && subscription.items.data && subscription.items.data[0]) {
    periodEnd = subscription.items.data[0].current_period_end || null;
  }

  const tenantSnap = await db.collection("tenants").doc(tenantId).get();
  const tenant = tenantSnap.data() || {};
  const isBaseSubscription = String(tenant.stripeSubscriptionId || "") === String(subscription.id);

  if (isBaseSubscription || checkoutType === "plan") {
    // Subscription del piano attiva ⇒ Base: non propagare mai il `piano: 'free'` scritto alla registrazione.
    const action = await applyPlanToTenant(db, tenantId, "base", {
      customerId: typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id,
      subscriptionId: subscription.id,
      currentPeriodEnd: periodEnd,
      subscriptionStatus: status,
    });
    return { ok: true, tenantId, scope: "plan", action };
  }

  let addonId = catalogId;
  let addonType = checkoutType === "bundle" ? "bundle" : "module";
  if (!addonId) {
    for (const [id, entry] of Object.entries(tenant.stripeAddons || {})) {
      if (entry && String(entry.subscriptionId) === String(subscription.id)) {
        addonId = id;
        addonType = entry.type === "bundle" ? "bundle" : "module";
        break;
      }
    }
  }
  if (!addonId) {
    return { ok: false, reason: "missing_catalog_id" };
  }

  const unchanged = { ok: true, tenantId, addonId, action: "unchanged" };
  if (access === "none") {
    const linkedId = ((tenant.stripeAddons || {})[addonId] || {}).subscriptionId;
    if (!isLinkedSubscription(linkedId, subscription.id, status)) return unchanged;
    await finalizeAddonDeactivation(db, tenantId, addonId, addonType);
    return { ok: true, tenantId, addonId, action: "finalized" };
  }

  if (cancelAtPeriodEnd && status !== "incomplete") {
    await markAddonPendingDeactivation(db, tenantId, addonId, addonType, periodEnd);
    return { ok: true, tenantId, addonId, action: "pending_deactivation" };
  }

  if (access !== "full") return unchanged;
  await clearAddonPendingDeactivation(db, tenantId, addonId, addonType, periodEnd, subscription.id);
  return { ok: true, tenantId, addonId, action: "reactivated" };
}

/**
 * Abbonamento di una fattura: `invoice.subscription` fino alle API 2025-02, poi
 * `invoice.parent.subscription_details.subscription` (da 2025-03-31.basil, usata da stripe 18).
 */
function subscriptionIdFromInvoice(invoice) {
  const sub = invoice.subscription || invoice.parent?.subscription_details?.subscription;
  return (typeof sub === "string" ? sub : sub?.id) || null;
}

/**
 * Webhook `invoice.paid` / `invoice.payment_succeeded`: toglie l'avviso di pagamento fallito e
 * riallinea l'accesso allo stato attuale dell'abbonamento.
 */
function metadataFattura(invoice, subscription) {
  const daFattura = invoice && invoice.parent && invoice.parent.subscription_details
    ? invoice.parent.subscription_details.metadata
    : null;
  if (daFattura && daFattura.tenantId) return daFattura;
  if (subscription && subscription.metadata) return subscription.metadata;
  return daFattura || {};
}

async function handleStripeInvoicePaid(db, stripe, invoice) {
  const subscriptionId = subscriptionIdFromInvoice(invoice);
  if (!subscriptionId) return { ok: false, reason: "no_subscription" };

  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const tenantId = await trovaAziendaPerAbbonamento(db, {
    subscriptionId,
    metadata: metadataFattura(invoice, subscription),
    customerId: idStripe(subscription && subscription.customer) || idStripe(invoice.customer),
  });
  if (!tenantId) return { ok: false, reason: "tenant_not_found" };

  const tenantRef = db.collection("tenants").doc(tenantId);
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) return { ok: false, reason: "tenant_not_found" };
  const tenant = tenantSnap.data() || {};
  const riconosciuto = riconosciTipoAbbonamento(tenant, subscription || { id: subscriptionId, metadata: {} });
  const avvisi = avvisiDi(tenant);
  const avevaGenerico = !!tenant.billingPaymentFailedAt && Object.keys(avvisi).length === 0;
  if (avevaGenerico) {
    avvisi.generico = { tipo: "generico", id: "generico", nome: "abbonamento", quando: tenant.billingPaymentFailedAt };
  }

  for (const [chiave, avviso] of Object.entries(avvisi)) {
    if (!avviso) continue;
    if (chiave === subscriptionId) delete avvisi[chiave];
    else if (
      riconosciuto &&
      avviso.tipo === riconosciuto.checkoutType &&
      avviso.id === riconosciuto.catalogId
    ) {
      delete avvisi[chiave];
    }
  }

  const pagatoIlPiano = riconosciuto && riconosciuto.checkoutType === "plan";
  if (pagatoIlPiano) delete avvisi.generico;
  else if (avvisi.generico) {
    const pulito = await nessunPagamentoInSospeso(stripe, idStripe(subscription && subscription.customer) || tenant.stripeCustomerId);
    if (pulito) delete avvisi.generico;
  }

  if (tenant.billingPaymentFailedAt || Object.keys(avvisiDi(tenant)).length > 0 || avevaGenerico) {
    await scriviAvvisi(tenantRef, tenant, avvisi);
  }
  return syncAddonFromStripeSubscription(db, subscription, "invoice.paid");
}

async function handleStripeInvoicePaymentFailed(db, stripe, invoice) {
  const subscriptionId = subscriptionIdFromInvoice(invoice);
  if (!subscriptionId) return { ok: false, reason: "no_subscription" };

  let subscription = null;
  const metaFattura = metadataFattura(invoice, null);
  if ((!metaFattura || !metaFattura.tenantId) && stripe && stripe.subscriptions) {
    try {
      subscription = await stripe.subscriptions.retrieve(subscriptionId);
    } catch (err) {
      console.error("[stripe] abbonamento non letto per fattura non pagata", subscriptionId, err.message || err);
    }
  }

  const tenantId = await trovaAziendaPerAbbonamento(db, {
    subscriptionId,
    metadata: metadataFattura(invoice, subscription),
    customerId: idStripe(subscription && subscription.customer) || idStripe(invoice.customer),
  });
  if (!tenantId) return { ok: false, reason: "tenant_not_found" };

  if (!subscription && stripe && stripe.subscriptions) {
    try {
      subscription = await stripe.subscriptions.retrieve(subscriptionId);
    } catch (err) {
      console.error("[stripe] abbonamento non letto per avviso", subscriptionId, err.message || err);
    }
  }

  const tenantRef = db.collection("tenants").doc(tenantId);
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) return { ok: false, reason: "tenant_not_found" };
  const tenant = tenantSnap.data() || {};
  const avvisi = avvisiDi(tenant);
  if (tenant.billingPaymentFailedAt && Object.keys(avvisi).length === 0) {
    avvisi.generico = {
      tipo: "generico",
      id: "generico",
      nome: "abbonamento",
      quando: tenant.billingPaymentFailedAt,
    };
  }
  const riconosciuto = subscription
    ? riconosciTipoAbbonamento(tenant, subscription)
    : riconosciTipoAbbonamento(tenant, { id: subscriptionId, metadata: metadataFattura(invoice, null) });
  const tipo = riconosciuto ? riconosciuto.checkoutType : "sconosciuto";
  const catalogId = riconosciuto ? riconosciuto.catalogId : null;
  avvisi[subscriptionId] = {
    tipo,
    id: catalogId,
    nome: riconosciuto ? nomeAbbonamento(tipo, catalogId) : "abbonamento",
    quando: Date.now(),
    subscriptionId,
  };
  await scriviAvvisi(tenantRef, tenant, avvisi);
  return { ok: true, tenantId };
}

module.exports = {
  handleCreateStripeCheckoutSession,
  handleFulfillStripeCheckout,
  handleStripeCheckoutSessionCompleted,
  applyCheckoutSessionToTenant,
  tenantIdFromCheckoutSession,
  handleSyncStripeSubscription,
  handleCancelStripeAddon,
  handleReactivateStripeAddon,
  syncTenantFromStripeSubscription,
  syncAddonFromStripeSubscription,
  handleStripeInvoicePaymentFailed,
  handleStripeInvoicePaid,
  finalizeAddonDeactivation,
  computeAccessAfterRevokeAddon,
  computeAccessAfterRestoreAddon,
  applyPlanToTenant,
  applyModulePurchaseToTenant,
  applyBundlePurchaseToTenant,
  normalizeAddonType,
  expiryTimestampToUnixSeconds,
};

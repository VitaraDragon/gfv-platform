"use strict";

/**
 * Piano abbonamento del tenant — unica regola lato server.
 *
 * Il documento `tenants/{id}` ha due campi storici: la registrazione scrive solo
 * `piano: 'free'`, Stripe (`applyPlanToTenant`) scrive `plan`. Dopo un upgrade il doc
 * contiene entrambi: `plan` deve vincere, altrimenti un tenant Base risulta ancora Free.
 *
 * Il client (`core/js/gfv-tony-loader.js`, widget Tony) mostra Tony anche quando `plan`
 * è rimasto `free` ma esiste un abbonamento Stripe Base attivo; qui applichiamo la stessa
 * regola, così il FAB non compare per poi vedersi rifiutare ogni chiamata dalle CF.
 */

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["active", "trialing", "expiring"]);

/**
 * @param {unknown} raw
 * @returns {'free'|'base'}
 */
function normalizeSubscriptionPlanId(raw) {
  if (raw == null || raw === "") return "base";
  const p = String(raw).trim().toLowerCase();
  if (p === "free" || p === "freemium") return "free";
  return "base";
}

/**
 * Valore grezzo del piano dal doc tenant (`plan` prima di `piano`).
 * @param {object|null|undefined} tenantData
 * @returns {unknown}
 */
function rawPlanFromTenant(tenantData) {
  const td = tenantData || {};
  return td.plan != null && td.plan !== "" ? td.plan : td.piano;
}

/**
 * Abbonamento Stripe del piano Base ancora valido (status assente = attivo, come il client).
 * @param {object|null|undefined} tenantData
 */
function hasActiveStripeBaseSubscription(tenantData) {
  const td = tenantData || {};
  if (!td.stripeSubscriptionId) return false;
  const status = td.status ? String(td.status).trim().toLowerCase() : "active";
  return ACTIVE_SUBSCRIPTION_STATUSES.has(status);
}

/**
 * Piano effettivo del tenant.
 * @param {object|null|undefined} tenantData - dati `tenants/{id}`
 * @param {{ fallbackRaw?: unknown }} [opts] - valore usato se il doc non ha né `plan` né `piano`
 * @returns {'free'|'base'}
 */
function resolveTenantPlanId(tenantData, opts) {
  const td = tenantData || {};
  let raw = rawPlanFromTenant(td);
  if ((raw == null || raw === "") && opts && opts.fallbackRaw != null) {
    raw = opts.fallbackRaw;
  }
  const planId = normalizeSubscriptionPlanId(raw);
  if (planId === "free" && hasActiveStripeBaseSubscription(td)) return "base";
  return planId;
}

/** Stati che chiudono l'abbonamento. `past_due` non c'è: Stripe sta ancora riprovando. */
const STATI_ABBONAMENTO_SCADUTO = new Set(["expired", "unpaid", "canceled"]);
/** Con questi stati un abbonamento Stripe ancora collegato non scade solo perché passa la data. */
const STATI_STRIPE_IN_CORSO = new Set(["active", "trialing", "expiring", "past_due"]);

/**
 * Data in millisecondi. Accetta Timestamp, Date, numero (ms o secondi), stringa,
 * `{ seconds }` / `{ _seconds }`. Null se manca o non è leggibile.
 */
function dataInMillis(valore) {
  if (valore == null || valore === "") return null;
  if (typeof valore.toDate === "function") {
    const d = valore.toDate();
    const ms = d instanceof Date ? d.getTime() : NaN;
    return Number.isFinite(ms) ? ms : null;
  }
  if (valore instanceof Date) {
    const ms = valore.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof valore === "number" && Number.isFinite(valore)) {
    return valore > 1e12 ? valore : valore * 1000;
  }
  if (typeof valore === "string") {
    const ms = Date.parse(valore);
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof valore === "object") {
    const sec = valore.seconds != null ? valore.seconds : valore._seconds;
    if (typeof sec === "number" && Number.isFinite(sec)) return sec * 1000;
  }
  return null;
}

/**
 * Piano a pagamento scaduto: l'app resta in sola lettura, i dati non si toccano.
 * Il piano Free non scade. Un abbonamento Stripe ancora in corso non scade solo
 * perché è passata la data, mentre Stripe rinnova. Un piano senza Stripe scade
 * se la data è passata. Stessa regola di core/config/subscription-plans.js.
 * @param {object|null|undefined} tenantData
 * @param {Date} [now]
 * @returns {boolean}
 */
function isAbbonamentoScaduto(tenantData, now = new Date()) {
  const td = tenantData || {};
  if (resolveTenantPlanId(td) === "free") return false;
  const status = td.status ? String(td.status).trim().toLowerCase() : "active";
  if (STATI_ABBONAMENTO_SCADUTO.has(status)) return true;
  if (status === "paused") return false;
  if (td.stripeSubscriptionId && STATI_STRIPE_IN_CORSO.has(status)) return false;
  const scadenza = dataInMillis(td.expiryDate);
  return scadenza != null && scadenza < now.getTime();
}

module.exports = {
  normalizeSubscriptionPlanId,
  rawPlanFromTenant,
  hasActiveStripeBaseSubscription,
  resolveTenantPlanId,
  isAbbonamentoScaduto,
};

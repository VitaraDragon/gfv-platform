/**
 * Tony: tenant, moduli e ruolo autorevoli dal server (membership + doc tenant).
 * Helper puri testabili — niente Admin SDK qui.
 */

const {
  belongsToTenant,
  rolesForTenant,
  ensureMembershipFromDeprecated,
  isMembershipAttiva,
} = require("./lib/tenant-membership-access");

const TONY_TENANT_DENIED =
  "Non hai accesso a questa azienda o la membership non è attiva.";
const TONY_TENANT_MISSING =
  "Azienda non trovata o non selezionata.";
const TONY_TENANT_AMBIGUOUS =
  "Seleziona un'azienda (più membership attive senza predefinita).";

/**
 * Hint tenant dal client: `explicitTenantId` (es. reqData.tenantId) ha priorità su dashboard/ctx.
 * @param {unknown} dashboard
 * @param {unknown} ctx
 * @param {unknown} [explicitTenantId]
 * @returns {string|null}
 */
function clientTenantIdHint(dashboard, ctx, explicitTenantId) {
  if (explicitTenantId != null && String(explicitTenantId).trim() !== "") {
    return String(explicitTenantId).trim();
  }
  const d = dashboard && typeof dashboard === "object" ? dashboard : {};
  const c = ctx && typeof ctx === "object" ? ctx : {};
  const raw = d.tenantId != null && d.tenantId !== "" ? d.tenantId : c.tenantId;
  if (raw == null || raw === "") return null;
  return String(raw).trim() || null;
}

/**
 * Elenco id tenant con membership attiva (stato assente = attivo, come gestisci-membership).
 * Include legacy `users.tenantId` via ensureMembershipFromDeprecated.
 * @param {object|null|undefined} userData
 * @returns {string[]}
 */
function listActiveTenantIds(userData) {
  const map = ensureMembershipFromDeprecated(userData || {});
  return Object.keys(map).filter((tid) => isMembershipAttiva(map[tid]));
}

/**
 * Risolve il tenantId per Tony da membership (mai fidarsi del solo client).
 * @param {object|null|undefined} userData - doc users/{uid}
 * @param {string|null|undefined} clientTenantId - hint da dashboard/ctx (standalone può essere null)
 * @returns {{ ok: true, tenantId: string } | { ok: false, code: string, message: string }}
 */
function resolveTonyTenantIdFromUser(userData, clientTenantId) {
  const hint =
    clientTenantId != null && String(clientTenantId).trim() !== ""
      ? String(clientTenantId).trim()
      : null;

  if (hint) {
    if (belongsToTenant(userData, hint)) {
      return { ok: true, tenantId: hint };
    }
    return { ok: false, code: "permission-denied", message: TONY_TENANT_DENIED };
  }

  const active = listActiveTenantIds(userData);
  if (active.length === 0) {
    return { ok: false, code: "permission-denied", message: TONY_TENANT_MISSING };
  }

  const map = ensureMembershipFromDeprecated(userData || {});
  const preferred = active.find((tid) => map[tid] && map[tid].tenantIdPredefinito === true);
  if (preferred) {
    return { ok: true, tenantId: preferred };
  }
  if (active.length === 1) {
    return { ok: true, tenantId: active[0] };
  }
  return { ok: false, code: "permission-denied", message: TONY_TENANT_AMBIGUOUS };
}

/**
 * Ruoli dal server per il tenant risolto (ignora payload client).
 * @param {object|null|undefined} userData
 * @param {string} tenantId
 * @returns {string[]}
 */
function resolveTonyRolesFromUser(userData, tenantId) {
  return rolesForTenant(userData, tenantId);
}

/**
 * Moduli effettivi solo dal tenant (pagati + prova + bundle). Mai merge col client.
 * @param {string[]|null|undefined} tenantModules - già da resolveEffectiveModules
 * @returns {string[]}
 */
function resolveTonyModulesFromTenant(tenantModules) {
  if (!Array.isArray(tenantModules)) return [];
  return tenantModules.map((m) => String(m));
}

/**
 * Profilo campo da ruoli server (stessa regola di index.getTonyFieldProfileFromRoles).
 * @param {unknown} ruoli
 * @returns {'operaio'|'caposquadra'|null}
 */
function getTonyFieldProfileFromRoles(ruoli) {
  if (!Array.isArray(ruoli) || ruoli.length === 0) return null;
  const n = ruoli.map((r) => String(r).toLowerCase().trim());
  if (n.includes("manager") || n.includes("amministratore")) return null;
  if (n.includes("caposquadra")) return "caposquadra";
  if (n.includes("operaio")) return "operaio";
  return null;
}

module.exports = {
  TONY_TENANT_DENIED,
  TONY_TENANT_MISSING,
  TONY_TENANT_AMBIGUOUS,
  clientTenantIdHint,
  listActiveTenantIds,
  resolveTonyTenantIdFromUser,
  resolveTonyRolesFromUser,
  resolveTonyModulesFromTenant,
  getTonyFieldProfileFromRoles,
};

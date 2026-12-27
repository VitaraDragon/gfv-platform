/**
 * Lock in memoria per chiusura lavori e repair al caricamento.
 * Evita che pageshow / visibilitychange lancino un secondo repair
 * mentre una chiusura o un altro repair è ancora in corso.
 *
 * @module core/services/chiusura-lavoro-lock
 */

const repairPerTenant = new Set();
const chiusurePerTenant = new Map();

function chiaveTenant(tenantId) {
  return String(tenantId || '').trim();
}

export function chiusuraORepairInCorso(tenantId) {
  const t = chiaveTenant(tenantId);
  if (!t) return false;
  return repairPerTenant.has(t) || (chiusurePerTenant.get(t) || 0) > 0;
}

export function provaLockRepair(tenantId) {
  const t = chiaveTenant(tenantId);
  if (!t) return false;
  if (chiusuraORepairInCorso(t)) return false;
  repairPerTenant.add(t);
  return true;
}

export function rilasciaLockRepair(tenantId) {
  repairPerTenant.delete(chiaveTenant(tenantId));
}

export function entraLockChiusura(tenantId) {
  const t = chiaveTenant(tenantId);
  if (!t) return;
  chiusurePerTenant.set(t, (chiusurePerTenant.get(t) || 0) + 1);
}

export function esciLockChiusura(tenantId) {
  const t = chiaveTenant(tenantId);
  if (!t) return;
  const n = (chiusurePerTenant.get(t) || 1) - 1;
  if (n <= 0) chiusurePerTenant.delete(t);
  else chiusurePerTenant.set(t, n);
}

export function resetLockChiusuraPerTest() {
  repairPerTenant.clear();
  chiusurePerTenant.clear();
}

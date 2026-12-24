/**
 * Scritture tenant solo sull'emulatore Firestore (mai produzione).
 * @module tests/e2e/sim/helpers/emulator-tenant
 */

const FIRESTORE = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const PROJECT = 'gfv-platform';

function assertLocal() {
  const host = String(FIRESTORE).split(':')[0];
  if (host !== '127.0.0.1' && host !== 'localhost') {
    throw new Error('emulator-tenant: host Firestore non locale');
  }
}

function docUrl(tenantId) {
  return `http://${FIRESTORE}/v1/projects/${PROJECT}/databases/(default)/documents/tenants/${tenantId}`;
}

function toValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (typeof value === 'string') return { stringValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toValue) } };
  if (typeof value === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(value)) fields[k] = toValue(v);
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

function fromValue(value) {
  if (!value || typeof value !== 'object') return null;
  if ('stringValue' in value) return value.stringValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('nullValue' in value) return null;
  if (value.arrayValue) return (value.arrayValue.values || []).map(fromValue);
  if (value.mapValue) {
    const out = {};
    for (const [k, v] of Object.entries(value.mapValue.fields || {})) out[k] = fromValue(v);
    return out;
  }
  return null;
}

/**
 * @param {string} tenantId
 */
export async function readTenant(tenantId) {
  assertLocal();
  const res = await fetch(docUrl(tenantId), {
    headers: { Authorization: 'Bearer owner' },
  });
  if (!res.ok) throw new Error(`Lettura tenant emulator fallita (${res.status})`);
  const json = await res.json();
  const data = {};
  for (const [k, v] of Object.entries(json.fields || {})) data[k] = fromValue(v);
  return data;
}

/**
 * @param {string} tenantId
 * @param {Record<string, unknown>} patch
 */
export async function patchTenant(tenantId, patch) {
  assertLocal();
  const fields = {};
  const mask = [];
  for (const [k, v] of Object.entries(patch)) {
    fields[k] = toValue(v);
    mask.push(`updateMask.fieldPaths=${encodeURIComponent(k)}`);
  }
  const url = `${docUrl(tenantId)}?${mask.join('&')}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ fields }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Patch tenant emulator fallita (${res.status}): ${text}`);
  }
  return readTenant(tenantId);
}

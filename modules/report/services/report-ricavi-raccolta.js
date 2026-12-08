/**
 * Data ricavo per periodo Report: vendite collegate a raccolta usano la data della raccolta.
 * Solo in memoria (`dataRicavo` su copie); nessuna persistenza Firestore.
 *
 * @module modules/report/services/report-ricavi-raccolta
 */

import { formatLocalIsoDate } from './report-economici-aggregate.js';

const BATCH_SIZE = 10;

/**
 * Parsing chiave composta raccoltaId (forma Entrate).
 * @param {string|null|undefined} raw
 * @returns {{ tipo: string, parentId: string|null, raccoltaId: string, key: string }|null}
 */
export function parseChiaveRaccolta(raw) {
  const s = raw == null ? '' : String(raw).trim();
  if (!s) return null;
  const parts = s.split(':');
  const tipo = parts[0];
  if (tipo === 'frutteto' || tipo === 'vendemmia') {
    if (parts.length !== 3 || !parts[1] || !parts[2]) return null;
    return { tipo, parentId: parts[1], raccoltaId: parts[2], key: s };
  }
  if (tipo === 'seminativo' || tipo === 'orticole') {
    if (parts.length === 2 && parts[1]) {
      return { tipo, parentId: null, raccoltaId: parts[1], key: s };
    }
    if (parts.length === 3 && parts[1] && parts[2]) {
      return { tipo, parentId: parts[1], raccoltaId: parts[2], key: s };
    }
    return null;
  }
  return null;
}

/**
 * Data raccolta valida → ISO `AAAA-MM-GG`, altrimenti null.
 * Non usa `dataIsoFromAny` (stringhe non-ISO → 1970-01-01).
 * @param {*} val
 * @returns {string|null}
 */
export function isoDataRaccolta(val) {
  if (typeof val === 'string') {
    const s = val.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    return null;
  }
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return null;
    const iso = formatLocalIsoDate(val);
    return iso || null;
  }
  if (val && typeof val.toDate === 'function') {
    try {
      const d = val.toDate();
      if (!(d instanceof Date) || Number.isNaN(d.getTime())) return null;
      const iso = formatLocalIsoDate(d);
      return iso || null;
    } catch (_) {
      return null;
    }
  }
  return null;
}

/**
 * @returns {Promise<{
 *   frutteto: (fid: string, rid: string) => Promise<object|null>,
 *   vendemmia: (vid: string, rid: string) => Promise<object|null>,
 *   seminativo: () => Promise<object[]>,
 *   orticole: () => Promise<object[]>
 * }>}
 */
async function buildDefaultLoaders() {
  return {
    async frutteto(fid, rid) {
      const { getRaccolta } = await import('../../frutteto/services/raccolta-frutta-service.js');
      return getRaccolta(fid, rid);
    },
    async vendemmia(vid, rid) {
      const { getVendemmia } = await import('../../vigneto/services/vendemmia-service.js');
      return getVendemmia(vid, rid);
    },
    async seminativo() {
      const { getAllRaccolteSeminativo } = await import('../../seminativo/services/raccolta-service.js');
      return getAllRaccolteSeminativo();
    },
    async orticole() {
      const { getAllRaccolteOrticole } = await import('../../orticole/services/raccolta-service.js');
      return getAllRaccolteOrticole();
    }
  };
}

/**
 * @param {Array<{ key: string, parentId: string|null, raccoltaId: string }>} items
 * @param {(item: { key: string, parentId: string|null, raccoltaId: string }) => Promise<void>} fn
 */
async function runInBatches(items, fn) {
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const chunk = items.slice(i, i + BATCH_SIZE);
    await Promise.all(chunk.map((item) => fn(item)));
  }
}

/**
 * Risolve chiavi distinta → ISO data raccolta. Mai lancia.
 * @param {Array<object>} entrate
 * @param {object} [loaders]
 * @returns {Promise<Map<string, string>>}
 */
export async function risolviDateRaccolte(entrate, loaders) {
  /** @type {Map<string, string>} */
  const out = new Map();
  try {
    /** @type {Map<string, { tipo: string, parentId: string|null, raccoltaId: string, key: string }>} */
    const byKey = new Map();
    for (const e of entrate || []) {
      if (!e || typeof e !== 'object') continue;
      if (String(e.tipo || '') !== 'vendita_prodotto') continue;
      const importo = Number(e.importo);
      if (!(Number.isFinite(importo) && importo > 0)) continue;
      const parsed = parseChiaveRaccolta(e.raccoltaId);
      if (!parsed || byKey.has(parsed.key)) continue;
      byKey.set(parsed.key, parsed);
    }
    if (byKey.size === 0) return out;

    const resolved = loaders || await buildDefaultLoaders();
    const fruttetoKeys = [];
    const vendemmiaKeys = [];
    let needSeminativo = false;
    let needOrticole = false;
    /** @type {Array<{ tipo: string, parentId: string|null, raccoltaId: string, key: string }>} */
    const seminativoKeys = [];
    /** @type {Array<{ tipo: string, parentId: string|null, raccoltaId: string, key: string }>} */
    const orticoleKeys = [];

    for (const parsed of byKey.values()) {
      if (parsed.tipo === 'frutteto') fruttetoKeys.push(parsed);
      else if (parsed.tipo === 'vendemmia') vendemmiaKeys.push(parsed);
      else if (parsed.tipo === 'seminativo') {
        needSeminativo = true;
        seminativoKeys.push(parsed);
      } else if (parsed.tipo === 'orticole') {
        needOrticole = true;
        orticoleKeys.push(parsed);
      }
    }

    await runInBatches(fruttetoKeys, async (item) => {
      try {
        if (!resolved.frutteto || !item.parentId) return;
        const row = await resolved.frutteto(item.parentId, item.raccoltaId);
        const iso = row ? isoDataRaccolta(row.data) : null;
        if (iso) out.set(item.key, iso);
      } catch (_) {
        /* nessuna data */
      }
    });

    await runInBatches(vendemmiaKeys, async (item) => {
      try {
        if (!resolved.vendemmia || !item.parentId) return;
        const row = await resolved.vendemmia(item.parentId, item.raccoltaId);
        const iso = row ? isoDataRaccolta(row.data) : null;
        if (iso) out.set(item.key, iso);
      } catch (_) {
        /* nessuna data */
      }
    });

    if (needSeminativo && typeof resolved.seminativo === 'function') {
      try {
        const list = await resolved.seminativo();
        /** @type {Map<string, object>} */
        const byId = new Map();
        for (const row of list || []) {
          if (row && row.id != null) byId.set(String(row.id), row);
        }
        for (const item of seminativoKeys) {
          const row = byId.get(String(item.raccoltaId));
          const iso = row ? isoDataRaccolta(row.data) : null;
          if (iso) out.set(item.key, iso);
        }
      } catch (_) {
        /* nessuna data seminativo */
      }
    }

    if (needOrticole && typeof resolved.orticole === 'function') {
      try {
        const list = await resolved.orticole();
        /** @type {Map<string, object>} */
        const byId = new Map();
        for (const row of list || []) {
          if (row && row.id != null) byId.set(String(row.id), row);
        }
        for (const item of orticoleKeys) {
          const row = byId.get(String(item.raccoltaId));
          const iso = row ? isoDataRaccolta(row.data) : null;
          if (iso) out.set(item.key, iso);
        }
      } catch (_) {
        /* nessuna data orticole */
      }
    }
  } catch (_) {
    /* restituisci quanto risolto */
  }
  return out;
}

/**
 * Copia entrate con `dataRicavo` dove la mappa ha una data. Input non mutato.
 * @param {Array<object>} entrate
 * @param {Map<string, string>} map
 * @returns {Array<object>}
 */
export function applicaDataRicavo(entrate, map) {
  const m = map instanceof Map ? map : new Map();
  return (entrate || []).map((e) => {
    if (!e || typeof e !== 'object') return e;
    if (String(e.tipo || '') !== 'vendita_prodotto') return e;
    const importo = Number(e.importo);
    if (!(Number.isFinite(importo) && importo > 0)) return e;
    const parsed = parseChiaveRaccolta(e.raccoltaId);
    if (!parsed) return e;
    const iso = m.get(parsed.key);
    if (!iso || typeof iso !== 'string') return e;
    return { ...e, dataRicavo: iso };
  });
}

/**
 * Arricchisce le entrate con `dataRicavo` (copie). Mai lancia.
 * @param {Array<object>} entrate
 * @param {{ loaders?: object }} [opts]
 * @returns {Promise<Array<object>>}
 */
export async function arricchisciEntrateConDataRicavo(entrate, opts = {}) {
  try {
    const list = Array.isArray(entrate) ? entrate : [];
    const map = await risolviDateRaccolte(list, opts.loaders);
    return applicaDataRicavo(list, map);
  } catch (_) {
    return Array.isArray(entrate) ? entrate : [];
  }
}

export default {
  parseChiaveRaccolta,
  isoDataRaccolta,
  risolviDateRaccolte,
  applicaDataRicavo,
  arricchisciEntrateConDataRicavo
};

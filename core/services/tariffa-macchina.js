/**
 * Tariffa oraria macchina nel tempo (`costoOra` + `storicoCostoOra`).
 * Ogni ora/attività datata usa la tariffa valida in quel giorno.
 *
 * @module core/services/tariffa-macchina
 */

/**
 * @param {unknown} v
 * @returns {string|null} YYYY-MM-DD oppure null («da sempre»)
 */
export function normalizzaDataIso(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'string') {
    const m = v.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : null;
  }
  if (v && typeof v.toDate === 'function') {
    try {
      return normalizzaDataIso(v.toDate().toISOString());
    } catch (_) {
      return null;
    }
  }
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const y = v.getFullYear();
    const mo = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${mo}-${d}`;
  }
  return null;
}

/**
 * @param {unknown} n
 * @returns {number|null}
 */
function toCosto(n) {
  if (n == null || n === '') return null;
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
}

/**
 * Confronta due `validoDal` per scegliere la più recente applicabile.
 * null («da sempre») è la meno recente.
 * @param {string|null} a
 * @param {string|null} b
 * @returns {number} >0 se a è più recente di b
 */
function confrontaValidoDal(a, b) {
  if (a == null && b == null) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  if (a === b) return 0;
  return a > b ? 1 : -1;
}

/**
 * Tariffa valida alla data indicata.
 * Se lo storico manca, restituisce `costoOra` corrente.
 *
 * @param {{ costoOra?: number|null, storicoCostoOra?: Array<{ costoOra?: number|null, validoDal?: string|null }>|null }|null|undefined} macchina
 * @param {string|Date|null|undefined} dataIso
 * @returns {number|null}
 */
export function tariffaMacchinaAllaData(macchina, dataIso) {
  if (!macchina) return null;
  const storico = Array.isArray(macchina.storicoCostoOra) ? macchina.storicoCostoOra : null;
  if (!storico || storico.length === 0) {
    return toCosto(macchina.costoOra);
  }

  const giorno = normalizzaDataIso(dataIso) || '9999-12-31';
  /** @type {{ costo: number, validoDal: string|null }|null} */
  let best = null;

  for (const entry of storico) {
    if (!entry) continue;
    const costo = toCosto(entry.costoOra);
    if (costo == null) continue;
    const dal = normalizzaDataIso(entry.validoDal);
    if (dal != null && dal > giorno) continue;
    if (!best || confrontaValidoDal(dal, best.validoDal) >= 0) {
      best = { costo, validoDal: dal };
    }
  }

  if (best) return best.costo;
  return toCosto(macchina.costoOra);
}

/**
 * Costo = ore × tariffa valida alla data (0 se tariffa assente/≤0).
 * @param {object|null|undefined} macchina
 * @param {number|string|null|undefined} ore
 * @param {string|Date|null|undefined} dataIso
 * @returns {number}
 */
export function costoOreMacchinaAllaData(macchina, ore, dataIso) {
  const tariffa = tariffaMacchinaAllaData(macchina, dataIso);
  if (tariffa == null || tariffa <= 0) return 0;
  return (Number(ore) || 0) * tariffa;
}

/**
 * Costruisce il nuovo `storicoCostoOra` quando cambia la tariffa.
 * Al primo cambio: la tariffa precedente vale «da sempre» (`validoDal: null`).
 *
 * @param {{ costoOra?: number|null, storicoCostoOra?: Array<object>|null }|null|undefined} macchinaPrima
 * @param {number|null} nuovoCostoOra
 * @param {string|null|undefined} validoDalIso data da cui vale la nuova tariffa
 * @returns {Array<{ costoOra: number|null, validoDal: string|null }>|undefined}
 *   `undefined` = nessuno storico da scrivere (nessun cambio rilevante)
 */
export function buildStoricoCostoOraOnChange(macchinaPrima, nuovoCostoOra, validoDalIso) {
  const prev = macchinaPrima || {};
  const oldCosto = toCosto(prev.costoOra);
  const nextCosto = toCosto(nuovoCostoOra);

  if (oldCosto == null && nextCosto == null) return undefined;
  if (oldCosto != null && nextCosto != null && Number(oldCosto) === Number(nextCosto)) {
    return undefined;
  }

  const dal = normalizzaDataIso(validoDalIso);
  /** @type {Array<{ costoOra: number|null, validoDal: string|null }>} */
  let storico = Array.isArray(prev.storicoCostoOra)
    ? prev.storicoCostoOra.map((e) => ({
        costoOra: toCosto(e && e.costoOra),
        validoDal: normalizzaDataIso(e && e.validoDal)
      }))
    : [];

  if (storico.length === 0 && oldCosto != null) {
    storico = [{ costoOra: oldCosto, validoDal: null }];
  }

  if (nextCosto != null) {
    storico = [...storico, { costoOra: nextCosto, validoDal: dal }];
  }

  return storico;
}

/**
 * Funzioni pure profilo manodopera (testabili senza Firebase).
 * @module core/services/profilo-manodopera-normalize
 */

import { isValidManodoperaSkillId } from '../config/manodopera-skills-config.js';

/**
 * @param {string[]} skillIds
 * @returns {string[]}
 */
export function normalizeSkillDichiarateIds(skillIds) {
  if (!Array.isArray(skillIds)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of skillIds) {
    const id = typeof raw === 'string' ? raw.trim() : raw?.skillId;
    if (!id || !isValidManodoperaSkillId(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/**
 * @param {Object|null} data
 * @returns {Object}
 */
export function normalizeProfiloManodopera(data) {
  if (!data) {
    return {
      userId: null,
      skillDichiarate: [],
      skillCalcolate: [],
      notaProfilo: '',
      numeroPatentino: null,
      scadenzaPatentino: null,
      aggiornatoIl: null,
      aggiornatoDa: null
    };
  }
  const skillDichiarate = Array.isArray(data.skillDichiarate)
    ? normalizeSkillDichiarateIds(
        data.skillDichiarate.map((s) => (typeof s === 'string' ? s : s?.skillId))
      )
    : [];
  const skillCalcolate = normalizeSkillCalcolateRows(
    Array.isArray(data.skillCalcolate) ? data.skillCalcolate : []
  );
  return {
    userId: data.userId || data.id || null,
    skillDichiarate,
    skillCalcolate,
    notaProfilo: data.notaProfilo || '',
    numeroPatentino: normalizzaNumeroPatentino(data.numeroPatentino),
    scadenzaPatentino: normalizzaScadenzaPatentino(data.scadenzaPatentino),
    aggiornatoIl: data.aggiornatoIl || null,
    aggiornatoDa: data.aggiornatoDa || null
  };
}

/**
 * Numero patentino opzionale. Vuoto → null. Non inventa un valore.
 * @param {unknown} value
 * @returns {string|null}
 */
export function normalizzaNumeroPatentino(value) {
  if (value == null) return null;
  const testo = String(value).trim();
  return testo || null;
}

/**
 * Scadenza patentino opzionale, data YYYY-MM-DD. Vuota o non valida → null.
 * @param {unknown} value
 * @returns {string|null}
 */
export function normalizzaScadenzaPatentino(value) {
  if (value == null) return null;
  const testo = String(value).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(testo);
  if (!m) return null;
  const anno = Number(m[1]);
  const mese = Number(m[2]);
  const giorno = Number(m[3]);
  const d = new Date(Date.UTC(anno, mese - 1, giorno));
  if (d.getUTCFullYear() !== anno || d.getUTCMonth() !== mese - 1 || d.getUTCDate() !== giorno) return null;
  return testo;
}

/**
 * Vero se la scadenza è prima di oggi (il giorno stesso il patentino vale ancora).
 * @param {unknown} scadenzaPatentino
 * @param {Date} [oggi]
 * @returns {boolean}
 */
export function patentinoScaduto(scadenzaPatentino, oggi = new Date()) {
  const iso = normalizzaScadenzaPatentino(scadenzaPatentino);
  if (!iso) return false;
  const y = oggi.getFullYear();
  const m = String(oggi.getMonth() + 1).padStart(2, '0');
  const d = String(oggi.getDate()).padStart(2, '0');
  return iso < `${y}-${m}-${d}`;
}

/**
 * Patch del solo patentino. Non include skillDichiarate, notaProfilo, skillCalcolate.
 * La scadenza entra nella patch solo se viene passata.
 * @param {string} userId
 * @param {unknown} numeroPatentino
 * @param {string} aggiornatoDa
 * @param {unknown} [scadenzaPatentino]
 * @returns {{ userId: string, numeroPatentino: string|null, aggiornatoDa: string, scadenzaPatentino?: string|null }}
 */
export function patchProfiloPatentino(userId, numeroPatentino, aggiornatoDa, scadenzaPatentino) {
  const patch = {
    userId,
    numeroPatentino: normalizzaNumeroPatentino(numeroPatentino),
    aggiornatoDa
  };
  if (scadenzaPatentino !== undefined) {
    patch.scadenzaPatentino = normalizzaScadenzaPatentino(scadenzaPatentino);
  }
  return patch;
}

/**
 * @param {Array<unknown>} rows
 * @returns {Array<{ skillId: string, orePeriodo: number, oreTotali: number, stelle: number, periodoDa?: string, periodoA?: string, aggiornatoIl?: string }>}
 */
export function normalizeSkillCalcolateRows(rows) {
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const skillId = typeof raw.skillId === 'string' ? raw.skillId.trim() : '';
    if (!skillId || !isValidManodoperaSkillId(skillId)) continue;
    const orePeriodo = Number(raw.orePeriodo);
    const oreTotali = Number(raw.oreTotali);
    const stelle = Math.min(5, Math.max(1, Math.round(Number(raw.stelle) || 1)));
    out.push({
      skillId,
      orePeriodo: Number.isFinite(orePeriodo) ? orePeriodo : 0,
      oreTotali: Number.isFinite(oreTotali) ? oreTotali : 0,
      stelle,
      periodoDa: raw.periodoDa || null,
      periodoA: raw.periodoA || null,
      aggiornatoIl: raw.aggiornatoIl || null
    });
  }
  return out;
}

/**
 * @param {Object|null} profilo
 * @returns {{ dichiarateCount: number, topCalcolata: { skillId: string, stelle: number, orePeriodo?: number }|null }}
 */
export function summarizeProfiloForList(profilo) {
  const p = normalizeProfiloManodopera(profilo);
  let topCalcolata = null;
  for (const row of p.skillCalcolate) {
    if (!row?.skillId) continue;
    if (!topCalcolata || (row.stelle || 0) > (topCalcolata.stelle || 0)) {
      topCalcolata = {
        skillId: row.skillId,
        stelle: row.stelle || 0,
        orePeriodo: row.orePeriodo
      };
    }
  }
  return {
    dichiarateCount: p.skillDichiarate.length,
    topCalcolata
  };
}

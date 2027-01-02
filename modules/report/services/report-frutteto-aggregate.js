/**
 * Aggregati puri Report Frutteto (per frutteto / raccolte / grafici).
 * Nessuna I/O: pensato per unit test.
 *
 * Produzione da raccolte; costi da aggregaSpeseFruttetoAnno (passati già calcolati).
 * Ricavi certi dal registro Vendite ed entrate; quota stimata da acconti/saldi a parte.
 * Costo orario mancante → null / partial + *.
 *
 * @module modules/report/services/report-frutteto-aggregate
 */

import {
  dataIsoFromAny,
  euro,
  sumNullable,
  sumCostsFromRows
} from './report-economici-aggregate.js';
import {
  aggregaRicaviPerModulo,
  quotaStimataConferimenti,
  NOTA_RICAVI_RACCOLTA
} from './report-ricavi-registro.js';
import { formatEuroIt } from '../../../shared/js/formato-quantita.js';
import { terreniSenzaImpianto, righeCostoTerrenoFamiglia } from '../../../shared/js/costi-coltura-senza-impianto.js';

/** 1 quintale = 100 kg */
export const KG_PER_Q = 100;

/**
 * True se [start,end] è un anno solare intero (1 gen – 31 dic dello stesso anno).
 * @param {Date|string} start
 * @param {Date|string} end
 */
export function isFullSolarYearBounds(start, end) {
  const s = start instanceof Date ? start : new Date(start);
  const e = end instanceof Date ? end : new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return false;
  return s.getFullYear() === e.getFullYear()
    && s.getMonth() === 0 && s.getDate() === 1
    && e.getMonth() === 11 && e.getDate() === 31;
}

/**
 * Filtra eventi di costo per periodo (giorno ISO). Senza data → undated.
 * Deduplica per id. Usato dai test e come contratto del service.
 *
 * @param {Array<{ id?: string, fruttetoId?: string, dataIso?: string|null, costo?: number|null, voce?: string }>} eventi
 * @param {string} startIso YYYY-MM-DD
 * @param {string} endIso YYYY-MM-DD
 * @returns {{
 *   totale: number|null,
 *   byFruttetoId: Map<string, number>,
 *   costiMensili: Array<{ ym: string, costi: number }>,
 *   undated: Array<object>,
 *   undatedTotale: number
 * }}
 */
export function aggregateCostiEventiPerPeriodo(eventi, startIso, endIso) {
  const start = String(startIso || '').slice(0, 10);
  const end = String(endIso || '').slice(0, 10);
  /** @type {Set<string>} */
  const seen = new Set();
  /** @type {Map<string, number>} */
  const byFruttetoId = new Map();
  /** @type {Map<string, number>} */
  const mensile = new Map();
  /** @type {object[]} */
  const undated = [];
  let totale = 0;
  let undatedTotale = 0;

  for (const ev of eventi || []) {
    if (!ev) continue;
    const id = ev.id != null ? String(ev.id) : null;
    if (id) {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    const costo = ev.costo == null || Number.isNaN(Number(ev.costo)) ? 0 : Number(ev.costo);
    const giorno = ev.dataIso ? String(ev.dataIso).slice(0, 10) : null;
    if (!giorno || !/^\d{4}-\d{2}-\d{2}$/.test(giorno)) {
      undated.push(ev);
      undatedTotale += costo;
      continue;
    }
    if (giorno < start || giorno > end) continue;
    totale += costo;
    const fid = String(ev.fruttetoId || '');
    byFruttetoId.set(fid, (byFruttetoId.get(fid) || 0) + costo);
    const ym = giorno.slice(0, 7);
    mensile.set(ym, (mensile.get(ym) || 0) + costo);
  }

  return {
    totale: euro(totale) || 0,
    byFruttetoId,
    costiMensili: [...mensile.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([ym, costi]) => ({ ym, costi: euro(costi) || 0 })),
    undated,
    undatedTotale: euro(undatedTotale) || 0
  };
}

/**
 * Somma costi del grafico mensile (ignora null).
 * @param {Array<{ costi?: number|null }>} chartMensile
 * @returns {number|null}
 */
export function sumCostiMensili(chartMensile) {
  let sum = 0;
  let known = 0;
  for (const m of chartMensile || []) {
    if (!m || m.costi == null || Number.isNaN(Number(m.costi))) continue;
    sum += Number(m.costi);
    known += 1;
  }
  if (known === 0) return null;
  return euro(sum);
}

/**
 * Unisce costi mensili di più frutteti (per id in scope).
 * @param {Map<string, object>|Record<string, object>} speseByFruttetoId
 * @param {Iterable<string>} fruttetoIds
 */
export function mergeCostiMensiliForFrutteti(speseByFruttetoId, fruttetoIds) {
  /** @type {Map<string, object>} */
  const speseMap = speseByFruttetoId instanceof Map
    ? speseByFruttetoId
    : new Map(Object.entries(speseByFruttetoId || {}));
  /** @type {Map<string, { costi: number, partial: boolean }>} */
  const map = new Map();
  for (const fid of fruttetoIds || []) {
    const spese = speseMap.get(String(fid)) || {};
    for (const m of spese.costiMensili || []) {
      if (!m || !m.ym) continue;
      const prev = map.get(m.ym) || { costi: 0, partial: false };
      if (m.costi != null) prev.costi += Number(m.costi) || 0;
      if (m.partial) prev.partial = true;
      map.set(m.ym, prev);
    }
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([ym, v]) => ({
      ym,
      costi: euro(v.costi),
      partial: !!v.partial
    }));
}

/**
 * @param {number|null|undefined} kg
 * @returns {number|null}
 */
export function kgToQ(kg) {
  if (kg == null || Number.isNaN(Number(kg))) return null;
  return euro(Number(kg) / KG_PER_Q);
}

/**
 * Resa q/ha da kg e ettari.
 * @param {number|null|undefined} kg
 * @param {number|null|undefined} ettari
 * @returns {number|null}
 */
export function resaQHa(kg, ettari) {
  const ha = Number(ettari);
  if (kg == null || Number.isNaN(Number(kg)) || !ha || ha <= 0 || Number.isNaN(ha)) return null;
  return euro(Number(kg) / KG_PER_Q / ha);
}

/**
 * Scarto % sul raccolto (kg scarto / kg raccolti × 100).
 * @param {number|null|undefined} scartoKg
 * @param {number|null|undefined} produzioneKg
 * @returns {number|null}
 */
export function scartoPct(scartoKg, produzioneKg) {
  const prod = Number(produzioneKg);
  if (!prod || prod <= 0 || Number.isNaN(prod)) return null;
  const s = Number(scartoKg) || 0;
  return euro((s / prod) * 100);
}

/**
 * €/q: costi / produzione in quintali.
 * @param {number|null|undefined} costi
 * @param {number|null|undefined} produzioneQ
 * @returns {number|null}
 */
export function euroPerQ(costi, produzioneQ) {
  if (costi == null || Number.isNaN(Number(costi))) return null;
  const q = Number(produzioneQ);
  if (!q || q <= 0 || Number.isNaN(q)) return null;
  return euro(Number(costi) / q);
}

/**
 * Prezzo medio €/kg da ricavo collegato alla raccolta.
 * @param {number|null|undefined} ricavo
 * @param {number|null|undefined} quantitaKg
 * @returns {number|null}
 */
export function prezzoMedioEuroKg(ricavo, quantitaKg) {
  if (ricavo == null || Number.isNaN(Number(ricavo))) return null;
  const kg = Number(quantitaKg);
  if (!kg || kg <= 0 || Number.isNaN(kg)) return null;
  return euro(Number(ricavo) / kg);
}

/**
 * Combina voci di costo (manodopera / macchine / prodotti / potatura…).
 * missing* → pezzo null; somma parziale con *.
 *
 * @param {{
 *   speseManodopera?: number|null,
 *   missingManodopera?: boolean,
 *   speseMacchine?: number|null,
 *   missingMacchine?: boolean,
 *   speseProdotti?: number|null,
 *   missingProdotti?: boolean,
 *   spesePotatura?: number|null,
 *   speseTrattamenti?: number|null,
 *   speseRaccolta?: number|null,
 *   costoTotale?: number|null,
 *   partial?: boolean
 * }} parts
 * @returns {{ value: number|null, partial: boolean, breakdown: object }}
 */
export function combineSpeseFrutteto(parts = {}) {
  // Manodopera: tiene i valori noti se partial; «—» solo senza alcun valore noto.
  const manoRaw = parts.speseManodopera == null ? null : Number(parts.speseManodopera);
  let mano;
  if (parts.missingManodopera) {
    mano = (manoRaw != null && !Number.isNaN(manoRaw) && manoRaw > 0) ? manoRaw : null;
  } else {
    mano = manoRaw == null || Number.isNaN(manoRaw) ? 0 : manoRaw;
  }
  const mac = parts.missingMacchine ? null : (parts.speseMacchine == null ? 0 : Number(parts.speseMacchine));
  const prod = parts.missingProdotti ? null : (parts.speseProdotti == null ? 0 : Number(parts.speseProdotti));

  // Se il totale anno è già fornito (allineato a aggregaSpeseFruttetoAnno), usalo come base
  // e applica solo i flag partial/missing.
  if (parts.costoTotale != null && !Number.isNaN(Number(parts.costoTotale))) {
    const anyMissing = !!(
      parts.missingManodopera
      || parts.missingMacchine
      || parts.missingProdotti
      || parts.partial
    );
    return {
      value: euro(Number(parts.costoTotale)),
      partial: anyMissing,
      breakdown: {
        speseManodopera: mano,
        speseMacchine: mac,
        speseProdotti: prod,
        spesePotatura: parts.spesePotatura == null ? 0 : Number(parts.spesePotatura),
        speseTrattamenti: parts.speseTrattamenti == null ? 0 : Number(parts.speseTrattamenti),
        speseRaccolta: parts.speseRaccolta == null ? 0 : Number(parts.speseRaccolta)
      }
    };
  }

  const summed = sumNullable([mano, mac, prod], {
    anyMissing: !!(parts.missingManodopera || parts.missingMacchine || parts.missingProdotti || parts.partial)
  });
  return {
    value: summed.value,
    partial: summed.partial,
    breakdown: {
      speseManodopera: mano,
      speseMacchine: mac,
      speseProdotti: prod,
      spesePotatura: parts.spesePotatura == null ? 0 : Number(parts.spesePotatura),
      speseTrattamenti: parts.speseTrattamenti == null ? 0 : Number(parts.speseTrattamenti),
      speseRaccolta: parts.speseRaccolta == null ? 0 : Number(parts.speseRaccolta)
    }
  };
}

/**
 * Arricchisce una raccolta con scarto %, resa e (opzionale) ricavo dal registro.
 * @param {object} raccolta
 * @param {{ fruttetoNome?: string, ricavo?: number|null }} [ctx]
 */
export function enrichRaccolta(raccolta, ctx = {}) {
  if (!raccolta) return null;
  const dataIso = dataIsoFromAny(raccolta.data);
  const kg = raccolta.quantitaKg != null ? Number(raccolta.quantitaKg) : 0;
  const ha = raccolta.quantitaEttari != null ? Number(raccolta.quantitaEttari) : null;
  const scartoKg = raccolta.scartoTotaleKg != null ? Number(raccolta.scartoTotaleKg) : 0;
  const ricavo = ctx.ricavo != null && !Number.isNaN(Number(ctx.ricavo))
    ? euro(Number(ctx.ricavo))
    : null;
  const resaStored = raccolta.resaKgHa != null && !Number.isNaN(Number(raccolta.resaKgHa))
    ? Number(raccolta.resaKgHa)
    : null;
  const resaKgHa = resaStored != null
    ? resaStored
    : (ha && ha > 0 ? euro(kg / ha) : null);

  return {
    id: raccolta.id ? String(raccolta.id) : null,
    fruttetoId: raccolta.fruttetoId ? String(raccolta.fruttetoId) : null,
    fruttetoNome: ctx.fruttetoNome || '',
    dataIso,
    specie: raccolta.specie || '',
    varieta: raccolta.varieta || '',
    quantitaKg: kg,
    quantitaQ: kgToQ(kg) || 0,
    quantitaEttari: ha,
    resaKgHa,
    resaQHa: resaKgHa == null ? null : euro(resaKgHa / KG_PER_Q),
    scartoTotaleKg: scartoKg,
    scartoPct: scartoPct(scartoKg, kg),
    scartoPerCategoria: raccolta.scartoPerCategoria && typeof raccolta.scartoPerCategoria === 'object'
      ? { ...raccolta.scartoPerCategoria }
      : null,
    calibro: raccolta.calibro || null,
    costoTotaleRaccolta: raccolta.costoTotale != null ? euro(Number(raccolta.costoTotale)) : 0,
    prezzoMedioEuroKg: prezzoMedioEuroKg(ricavo, kg),
    ricavo,
    senzaEntrate: ricavo == null,
    note: raccolta.note || ''
  };
}

/**
 * @param {Array<object>} raccolte
 * @param {{ fruttetoId?: string|null, specie?: string|null, varieta?: string|null }} filters
 */
export function filterRaccolte(raccolte, filters = {}) {
  return (raccolte || []).filter((r) => {
    if (!r) return false;
    if (filters.fruttetoId && String(r.fruttetoId || '') !== String(filters.fruttetoId)) return false;
    if (filters.specie && String(r.specie || '') !== String(filters.specie)) return false;
    if (filters.varieta && String(r.varieta || '') !== String(filters.varieta)) return false;
    return true;
  });
}

/**
 * Aggrega per frutteto.
 * Ricavi certi e quota stimata arrivano da Map (registro), non dalle raccolte.
 *
 * @param {Array<object>} raccolte enriched
 * @param {Map<string, object>|Record<string, object>} speseByFruttetoId
 * @param {Map<string, object>|Record<string, object>} fruttetoById
 * @param {{
 *   ricaviByFruttetoId?: Map<string, { ricavi: number, nEntrate?: number }>,
 *   quotaByFruttetoId?: Map<string, { quotaEuro: number|null, senzaIncassi?: boolean }>,
 *   quotaDisabled?: boolean
 * }} [opts]
 */
export function aggregateByFrutteto(raccolte, speseByFruttetoId, fruttetoById, opts = {}) {
  /** @type {Map<string, object>} */
  const speseMap = speseByFruttetoId instanceof Map
    ? speseByFruttetoId
    : new Map(Object.entries(speseByFruttetoId || {}));
  /** @type {Map<string, object>} */
  const fruMap = fruttetoById instanceof Map
    ? fruttetoById
    : new Map(Object.entries(fruttetoById || {}));
  /** @type {Map<string, { ricavi: number, nEntrate?: number }>} */
  const ricaviMap = opts.ricaviByFruttetoId instanceof Map
    ? opts.ricaviByFruttetoId
    : new Map(Object.entries(opts.ricaviByFruttetoId || {}));
  /** @type {Map<string, { quotaEuro: number|null, senzaIncassi?: boolean }>} */
  const quotaMap = opts.quotaByFruttetoId instanceof Map
    ? opts.quotaByFruttetoId
    : new Map(Object.entries(opts.quotaByFruttetoId || {}));
  const quotaDisabled = !!opts.quotaDisabled;

  /** @type {Map<string, object>} */
  const buckets = new Map();

  function ensure(fid) {
    const id = String(fid || '');
    let b = buckets.get(id);
    if (!b) {
      const fru = fruMap.get(id) || {};
      b = {
        fruttetoId: id,
        fruttetoNome: fru.nome || fru.specie || id || '—',
        specie: fru.specie || '',
        varieta: fru.varieta || '',
        ettari: fru.superficieEttari != null ? Number(fru.superficieEttari) : (fru.superficie != null ? Number(fru.superficie) : 0),
        produzioneKg: 0,
        scartoKg: 0,
        nRaccolte: 0,
        specieSet: new Set(),
        varietaSet: new Set()
      };
      buckets.set(id, b);
    }
    return b;
  }

  for (const r of raccolte || []) {
    if (!r || !r.fruttetoId) continue;
    const b = ensure(r.fruttetoId);
    b.nRaccolte += 1;
    b.produzioneKg += Number(r.quantitaKg) || 0;
    b.scartoKg += Number(r.scartoTotaleKg) || 0;
    if (r.specie) b.specieSet.add(String(r.specie));
    if (r.varieta) b.varietaSet.add(String(r.varieta));
  }

  // Frutteti con costi nel periodo ma senza raccolte
  for (const [fid, speseRaw] of speseMap.entries()) {
    if (!fid) continue;
    if (buckets.has(fid)) continue;
    const tot = speseRaw && (speseRaw.costoTotale != null
      ? Number(speseRaw.costoTotale)
      : null);
    if (!(tot > 0) && !(speseRaw && speseRaw.partial)) continue;
    ensure(fid);
  }

  // Frutteti con sole vendite o sola quota stimata
  for (const fid of ricaviMap.keys()) {
    if (fid) ensure(fid);
  }
  if (!quotaDisabled) {
    for (const fid of quotaMap.keys()) {
      if (fid) ensure(fid);
    }
  }

  const out = [];
  for (const b of buckets.values()) {
    const speseRaw = speseMap.get(String(b.fruttetoId)) || {};
    const combined = combineSpeseFrutteto(speseRaw);
    const produzioneQ = kgToQ(b.produzioneKg) || 0;
    const ricBucket = ricaviMap.get(String(b.fruttetoId));
    // Nessuna vendita → null («—»), non 0
    const ricaviVal = ricBucket ? (euro(ricBucket.ricavi) ?? 0) : null;
    const senzaEntrate = ricaviVal == null;
    const costi = combined.value;
    const partialCosti = combined.partial;

    let quotaStimata = null;
    let quotaStimataSenzaIncassi = false;
    if (quotaDisabled) {
      quotaStimata = null;
      quotaStimataSenzaIncassi = false;
    } else {
      const qBucket = quotaMap.get(String(b.fruttetoId));
      if (qBucket) {
        quotaStimataSenzaIncassi = !!qBucket.senzaIncassi && qBucket.quotaEuro == null;
        quotaStimata = qBucket.quotaEuro == null ? null : euro(qBucket.quotaEuro);
      }
    }

    let margine = null;
    let partialMargine = false;
    // Margine = ricavi certi − costi; quota stimata non entra
    if (ricaviVal == null || costi == null || partialCosti) {
      margine = null;
      partialMargine = true;
    } else {
      margine = euro(Number(ricaviVal) - Number(costi));
      partialMargine = false;
    }

    const specieLabel = b.specieSet.size
      ? [...b.specieSet].sort((a, c) => a.localeCompare(c, 'it')).join(', ')
      : (b.specie || '—');
    const varietaLabel = b.varietaSet.size
      ? [...b.varietaSet].sort((a, c) => a.localeCompare(c, 'it')).join(', ')
      : (b.varieta || '—');

    out.push({
      fruttetoId: b.fruttetoId,
      fruttetoNome: b.fruttetoNome,
      specie: specieLabel,
      varieta: varietaLabel,
      specieVarieta: `${specieLabel} / ${varietaLabel}`,
      ettari: euro(b.ettari) || 0,
      produzioneKg: euro(b.produzioneKg) || 0,
      produzioneQ,
      resaQHa: resaQHa(b.produzioneKg, b.ettari),
      scartoPct: scartoPct(b.scartoKg, b.produzioneKg),
      scartoKg: euro(b.scartoKg) || 0,
      costi,
      partialCosti,
      euroPerQ: euroPerQ(costi, produzioneQ),
      ricavi: ricaviVal,
      partialRicavi: false,
      senzaEntrate,
      quotaStimata,
      quotaStimataSenzaIncassi,
      margine,
      partialMargine,
      nRaccolte: b.nRaccolte,
      breakdown: combined.breakdown,
      oreSenzaTariffa: euro(Number(speseRaw.oreSenzaTariffa) || 0) || 0
    });
  }

  return out.sort((a, b) => String(a.fruttetoNome).localeCompare(String(b.fruttetoNome), 'it'));
}

/**
 * Barre: top N per produzione + «Altri».
 * Se un solo frutteto è filtrato, aggrega per specie.
 *
 * @param {Array<object>} byFrutteto
 * @param {Array<object>} raccolte
 * @param {{ fruttetoId?: string|null, topN?: number, mode?: 'frutteto'|'specie' }} [opts]
 */
export function aggregateProduzioneForChart(byFrutteto, raccolte, opts = {}) {
  const topN = opts.topN != null ? opts.topN : 7;
  const mode = opts.mode
    || (opts.fruttetoId ? 'specie' : 'frutteto');

  /** @type {Array<{ id: string, nome: string, valore: number|null }>} */
  let attributed = [];

  if (mode === 'specie') {
    /** @type {Map<string, number>} */
    const map = new Map();
    for (const r of raccolte || []) {
      if (!r) continue;
      if (opts.fruttetoId && String(r.fruttetoId) !== String(opts.fruttetoId)) continue;
      const key = String(r.specie || 'Sconosciuta');
      map.set(key, (map.get(key) || 0) + (Number(r.quantitaKg) || 0));
    }
    attributed = [...map.entries()].map(([nome, kg]) => ({
      id: nome,
      nome,
      valore: kgToQ(kg)
    }));
  } else {
    attributed = (byFrutteto || [])
      .filter((r) => r && (Number(r.produzioneQ) > 0 || Number(r.produzioneKg) > 0))
      .map((r) => ({
        id: r.fruttetoId,
        nome: r.fruttetoNome || r.fruttetoId || '—',
        valore: r.produzioneQ == null ? kgToQ(r.produzioneKg) : Number(r.produzioneQ)
      }));
  }

  attributed.sort((a, b) => (Number(b.valore) || 0) - (Number(a.valore) || 0));
  const n = Math.max(0, topN);
  const top = attributed.slice(0, n);
  const rest = attributed.slice(n);
  const out = top.map((x) => ({
    id: x.id,
    nome: x.nome,
    valore: x.valore == null ? null : euro(x.valore)
  }));
  if (rest.length) {
    const altri = rest.reduce((acc, x) => {
      if (x.valore != null) acc.known += Number(x.valore) || 0;
      else acc.missing = true;
      return acc;
    }, { known: 0, missing: false });
    out.push({
      id: '__altri__',
      nome: 'Altri',
      valore: altri.missing && !(altri.known > 0) ? null : euro(altri.known)
    });
  }
  return out;
}

const MESI_IT_SHORT = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

/**
 * Mensile: produzione (q) e costi (€).
 * Costi mensili da `costiMensili` (ym → { costi, partial }); produzione da raccolte.
 *
 * @param {Array<object>} raccolte enriched
 * @param {Array<{ ym: string, costi: number|null, partial?: boolean }>|Map<string, object>} [costiMensili]
 */
export function aggregateMonthlyProduzioneCosti(raccolte, costiMensili) {
  /** @type {Map<string, { produzioneKg: number, costi: number, missC: boolean, knownC: number }>} */
  const map = new Map();

  for (const r of raccolte || []) {
    if (!r) continue;
    const iso = String(r.dataIso || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(iso)) continue;
    let b = map.get(iso);
    if (!b) {
      b = { produzioneKg: 0, costi: 0, missC: false, knownC: 0 };
      map.set(iso, b);
    }
    b.produzioneKg += Number(r.quantitaKg) || 0;
  }

  /** @type {Map<string, { costi: number|null, partial?: boolean }>} */
  let costiMap;
  if (costiMensili instanceof Map) {
    costiMap = costiMensili;
  } else if (Array.isArray(costiMensili)) {
    costiMap = new Map(
      costiMensili
        .filter((c) => c && c.ym)
        .map((c) => [String(c.ym), c])
    );
  } else {
    costiMap = new Map(Object.entries(costiMensili || {}));
  }

  for (const [ym, c] of costiMap.entries()) {
    if (!/^\d{4}-\d{2}$/.test(ym)) continue;
    let b = map.get(ym);
    if (!b) {
      b = { produzioneKg: 0, costi: 0, missC: false, knownC: 0 };
      map.set(ym, b);
    }
    if (c == null || c.costi == null || Number.isNaN(Number(c.costi))) {
      b.missC = true;
    } else {
      b.costi += Number(c.costi) || 0;
      b.knownC += 1;
      if (c.partial) b.missC = true;
    }
  }

  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([ym, b]) => {
      const [y, mo] = ym.split('-');
      const mi = Number(mo) - 1;
      return {
        ym,
        label: `${MESI_IT_SHORT[mi] || mo} ${y}`,
        produzioneQ: kgToQ(b.produzioneKg) || 0,
        costi: b.knownC === 0 ? (b.missC ? null : 0) : euro(b.costi),
        partialCosti: b.knownC > 0 && b.missC
      };
    });
}

/**
 * @param {Array<object>} byFrutteto
 * @param {Array<object>} raccolte
 */
export function buildFruttetoKpi(byFrutteto, raccolte) {
  let produzioneKg = 0;
  let scartoKg = 0;
  let ettari = 0;
  let costi = 0;
  let knownC = 0;
  let missC = false;
  let ricavi = 0;
  let knownR = 0;
  let quota = 0;
  let knownQ = 0;
  const frutteti = new Set();

  for (const r of byFrutteto || []) {
    if (!r) continue;
    if (r.fruttetoId) frutteti.add(String(r.fruttetoId));
    produzioneKg += Number(r.produzioneKg) || 0;
    scartoKg += Number(r.scartoKg) || 0;
    ettari += Number(r.ettari) || 0;
    if (r.costi == null) {
      if (r.partialCosti || r.nRaccolte > 0) missC = true;
    } else {
      costi += Number(r.costi) || 0;
      knownC += 1;
      if (r.partialCosti) missC = true;
    }
    if (r.ricavi != null && !Number.isNaN(Number(r.ricavi))) {
      ricavi += Number(r.ricavi) || 0;
      knownR += 1;
    }
    if (r.quotaStimata != null && !Number.isNaN(Number(r.quotaStimata))) {
      quota += Number(r.quotaStimata) || 0;
      knownQ += 1;
    }
  }

  const produzioneQ = kgToQ(produzioneKg) || 0;
  const costiVal = knownC === 0 ? (missC ? null : 0) : euro(costi);
  // Tutte nulle → null («—»), non 0
  const ricaviVal = knownR === 0 ? null : euro(ricavi);
  const quotaVal = knownQ === 0 ? null : euro(quota);
  const partialCosti = knownC > 0 && missC;

  return {
    produzioneQ,
    produzioneKg: euro(produzioneKg) || 0,
    resaQHa: resaQHa(produzioneKg, ettari),
    scartoPct: scartoPct(scartoKg, produzioneKg),
    costi: costiVal,
    partialCosti,
    euroPerQ: euroPerQ(costiVal, produzioneQ),
    ricavi: ricaviVal,
    partialRicavi: false,
    quotaStimata: quotaVal,
    ettari: euro(ettari) || 0,
    nFrutteti: frutteti.size,
    nRaccolte: (raccolte || []).length
  };
}

/**
 * Dettaglio raccolte di un frutteto.
 * @param {Array<object>} raccolte
 * @param {string} fruttetoId
 */
export function buildFruttetoDetailRows(raccolte, fruttetoId) {
  const id = String(fruttetoId || '');
  return (raccolte || [])
    .filter((r) => r && String(r.fruttetoId || '') === id)
    .slice()
    .sort((a, b) => String(b.dataIso || '').localeCompare(String(a.dataIso || '')));
}

/**
 * Export Excel: stessi filtri/righe della pagina.
 * @param {{ byFrutteto: Array<object>, kpi: object, raccolte: Array<object>, notes?: string[] }} data
 */
export function prepareFruttetoExportData(data) {
  const kpi = data.kpi || {};
  const byFrutteto = data.byFrutteto || [];
  const raccolte = data.raccolte || [];
  const notes = data.notes || [];
  return {
    kpi: {
      produzioneQ: kpi.produzioneQ,
      resaQHa: kpi.resaQHa,
      scartoPct: kpi.scartoPct,
      costi: kpi.costi,
      euroPerQ: kpi.euroPerQ,
      ricavi: kpi.ricavi,
      quotaStimata: kpi.quotaStimata,
      ettari: kpi.ettari,
      nFrutteti: kpi.nFrutteti,
      nRaccolte: kpi.nRaccolte,
      annotazione: 'Ricavi certi dal registro Vendite ed entrate (imponibile); quota stimata da acconti/saldi separata, non inclusa nei ricavi; costi allineati a Frutteto'
    },
    perFrutteto: byFrutteto.map((r) => ({
      frutteto: r.fruttetoNome,
      specie: r.specie,
      varieta: r.varieta,
      ettari: r.ettari,
      produzioneQ: r.produzioneQ,
      resaQHa: r.resaQHa,
      scartoPct: r.scartoPct,
      costi: r.costi,
      euroPerQ: r.euroPerQ,
      ricavi: r.ricavi,
      quotaStimata: r.quotaStimata,
      margine: r.margine,
      senzaEntrate: !!r.senzaEntrate,
      costiParziali: r.partialCosti,
      oreSenzaTariffa: r.oreSenzaTariffa || 0
    })),
    raccolte: raccolte.map((r) => ({
      data: r.dataIso,
      frutteto: r.fruttetoNome,
      specie: r.specie,
      varieta: r.varieta,
      kg: r.quantitaKg,
      ettari: r.quantitaEttari,
      resaKgHa: r.resaKgHa,
      scartoKg: r.scartoTotaleKg,
      calibro: r.calibro,
      costo: r.costoTotaleRaccolta,
      prezzoMedioEuroKg: r.prezzoMedioEuroKg,
      ricavo: r.ricavo,
      senzaEntrate: !!r.senzaEntrate
    })),
    notes
  };
}

/**
 * Assembla il report completo.
 *
 * @param {{
 *   frutteti?: Array<object>,
 *   raccolte?: Array<object>,
 *   speseByFruttetoId?: Map<string, object>|Record<string, object>,
 *   costiMensili?: Array<object>|Map<string, object>|Record<string, object>,
 *   undatedNotes?: string[],
 *   entrate?: Array<object>,
 *   consegne?: Array<object>,
 *   startIso?: string,
 *   endIso?: string,
 *   entrateDisponibili?: boolean,
 *   consegneDisponibili?: boolean
 * }} input
 * @param {{ fruttetoId?: string|null, specie?: string|null, varieta?: string|null }} [filters]
 */
function aggiungiSpeseTerreniSenzaImpianto(speseMap, fruttetoById, input) {
  const frutteti = Array.from(fruttetoById.values());
  const rows = Array.isArray(input.economiciRows) ? input.economiciRows : [];
  const terreni = Array.isArray(input.terreni) && input.terreni.length
    ? input.terreni
    : rows.filter((r) => r && r.terrenoId).map((r) => ({
      id: r.terrenoId,
      nome: r.terrenoNome || r.terrenoId,
      coltura: r.coltura || '',
      famigliaColtura: r.famigliaColtura || '',
      clienteId: r.clienteId || null,
      superficie: r.superficie
    }));
  terreniSenzaImpianto(terreni, frutteti, 'frutteto').forEach((t) => {
    const fid = 'terreno:' + String(t.id);
    if (speseMap.has(fid) || fruttetoById.has(fid)) return;
    const list = righeCostoTerrenoFamiglia(rows, t.id, 'frutteto');
    const sum = sumCostsFromRows(list);
    speseMap.set(fid, {
      costoTotale: sum.totale,
      speseManodopera: sum.costoManodopera,
      speseMacchine: sum.costoMacchine,
      speseProdotti: sum.costoProdotti,
      partial: !!sum.partialTotale,
      oreSenzaTariffa: 0
    });
    fruttetoById.set(fid, {
      id: fid,
      nome: t.nome || t.coltura || 'Terreno a frutta',
      specie: t.coltura || '',
      varieta: '',
      terrenoId: t.id,
      superficie: t.superficie,
      senzaImpianto: true
    });
  });
}

export function assembleFruttetoReport(input = {}, filters = {}) {
  const frutteti = input.frutteti || [];
  const fruttetoById = new Map(
    frutteti.filter((f) => f && f.id).map((f) => [String(f.id), f])
  );

  /** @type {Map<string, object>} */
  let speseMap;
  if (input.speseByFruttetoId instanceof Map) {
    speseMap = input.speseByFruttetoId;
  } else {
    speseMap = new Map(Object.entries(input.speseByFruttetoId || {}));
  }
  if (filters.fruttetoId) {
    const only = String(filters.fruttetoId);
    speseMap = new Map(
      [...speseMap.entries()].filter(([id]) => id === only)
    );
  }

  const startIso = input.startIso || '';
  const endIso = input.endIso || '';
  const entrateDisponibili = input.entrateDisponibili !== false;
  const consegneDisponibili = input.consegneDisponibili !== false;
  const specieVarietaFilter = !!(filters.specie || filters.varieta);

  const ricaviAgg = entrateDisponibili
    ? aggregaRicaviPerModulo(input.entrate || [], {
      startIso,
      endIso,
      modulo: 'frutteto'
    })
    : {
      perId: new Map(),
      esclusi: {
        nAltriTipi: 0,
        nIncassiConferimento: 0,
        nNonAttribuite: 0,
        importoNonAttribuite: 0
      }
    };

  const quotaAgg = (consegneDisponibili && entrateDisponibili)
    ? quotaStimataConferimenti(input.consegne || [], input.entrate || [], {
      startIso,
      endIso,
      modulo: 'frutteto'
    })
    : {
      perId: new Map(),
      note: {
        nConferimentiSenzaConsegne: 0,
        importoSenzaConsegne: 0,
        nConsegneNonAttribuite: 0,
        quantitaQNonAttribuite: 0,
        quotaEuroNonAttribuita: 0,
        nConsegneSenzaIncassi: 0
      }
    };

  // Ricavi grezzi per raccolta (prima del filtro specie/varietà)
  /** @type {Map<string, Map<string, number>>} */
  const perRaccoltaByFru = new Map();
  for (const [fid, bucket] of ricaviAgg.perId.entries()) {
    perRaccoltaByFru.set(fid, bucket.perRaccolta || new Map());
  }

  const enrichedAll = [];
  for (const raw of input.raccolte || []) {
    if (!raw) continue;
    const fid = raw.fruttetoId ? String(raw.fruttetoId) : null;
    const fru = fid ? fruttetoById.get(fid) : null;
    const rid = raw.id != null ? String(raw.id) : null;
    let ricavoRac = null;
    if (fid && rid) {
      const m = perRaccoltaByFru.get(fid);
      if (m && m.has(rid)) ricavoRac = m.get(rid);
    }
    const row = enrichRaccolta(raw, {
      fruttetoNome: fru
        ? (fru.nome || fru.specie || fid)
        : (fid || ''),
      ricavo: ricavoRac
    });
    if (row) enrichedAll.push(row);
  }

  const raccolte = filterRaccolte(enrichedAll, filters);

  /** @type {Map<string, { ricavi: number, nEntrate: number, perRaccolta: Map<string, number> }>} */
  let ricaviByFruttetoId = new Map(ricaviAgg.perId);
  let nVenditeFuoriFiltroSpecie = 0;

  if (filters.fruttetoId) {
    const only = String(filters.fruttetoId);
    ricaviByFruttetoId = new Map(
      [...ricaviByFruttetoId.entries()].filter(([id]) => id === only)
    );
  }

  if (specieVarietaFilter) {
    /** @type {Set<string>} */
    const ridInView = new Set(
      raccolte.filter((r) => r && r.id).map((r) => String(r.id))
    );
    /** @type {Map<string, { ricavi: number, nEntrate: number, perRaccolta: Map<string, number> }>} */
    const filtered = new Map();
    for (const [fid, bucket] of ricaviByFruttetoId.entries()) {
      let ricavi = 0;
      let nEntrate = 0;
      /** @type {Map<string, number>} */
      const perRac = new Map();
      for (const [rid, val] of (bucket.perRaccolta || new Map()).entries()) {
        if (ridInView.has(String(rid))) {
          ricavi += Number(val) || 0;
          nEntrate += 1;
          perRac.set(rid, val);
        } else {
          nVenditeFuoriFiltroSpecie += 1;
        }
      }
      // Vendite del frutteto senza raccoltaId non sono attribuibili al filtro
      const linkedSum = [...(bucket.perRaccolta || new Map()).values()]
        .reduce((a, v) => a + (Number(v) || 0), 0);
      const unlinked = euro((Number(bucket.ricavi) || 0) - linkedSum) || 0;
      if (unlinked > 0) {
        nVenditeFuoriFiltroSpecie += 1;
      }
      if (nEntrate > 0) {
        filtered.set(fid, {
          ricavi: euro(ricavi) || 0,
          nEntrate,
          perRaccolta: perRac
        });
      }
    }
    ricaviByFruttetoId = filtered;
  }

  /** @type {Map<string, { quotaEuro: number|null, senzaIncassi?: boolean }>} */
  let quotaByFruttetoId = new Map(quotaAgg.perId);
  if (filters.fruttetoId) {
    const only = String(filters.fruttetoId);
    quotaByFruttetoId = new Map(
      [...quotaByFruttetoId.entries()].filter(([id]) => id === only)
    );
  }

  aggiungiSpeseTerreniSenzaImpianto(speseMap, fruttetoById, input);
  const byFrutteto = aggregateByFrutteto(raccolte, speseMap, fruttetoById, {
    ricaviByFruttetoId,
    quotaByFruttetoId,
    quotaDisabled: specieVarietaFilter || !consegneDisponibili || !entrateDisponibili
  });
  const kpi = buildFruttetoKpi(byFrutteto, raccolte);
  const chartProduzione = aggregateProduzioneForChart(byFrutteto, raccolte, {
    fruttetoId: filters.fruttetoId || null,
    topN: 7
  });

  const idsInView = byFrutteto.map((r) => r.fruttetoId);
  const costiMensiliScoped = mergeCostiMensiliForFrutteti(speseMap, idsInView);
  const chartMensile = aggregateMonthlyProduzioneCosti(
    raccolte,
    costiMensiliScoped.length ? costiMensiliScoped : input.costiMensili
  );

  /** @type {string[]} */
  const notes = [
    'Ricavi già registrati in Vendite ed entrate, senza IVA. Le stime sono in una colonna a parte.',
    NOTA_RICAVI_RACCOLTA,
    'Costi del periodo (stesse regole del modulo Frutteto, filtrate per data).'
  ];

  const hasQuotaInView = byFrutteto.some((r) => r.quotaStimata != null)
    || (quotaAgg.note
      && (quotaAgg.note.nConferimentiSenzaConsegne > 0
        || quotaAgg.note.nConsegneNonAttribuite > 0
        || quotaAgg.note.nConsegneSenzaIncassi > 0));
  if (hasQuotaInView || (quotaAgg.perId && quotaAgg.perId.size > 0) || specieVarietaFilter) {
    notes.push(
      'Quota stimata da acconti e saldi: incassi del conferimento (anche di anni successivi) ripartiti sui q netti consegnati; è una stima e non è inclusa nei ricavi; si aggiorna quando arrivano altri incassi.'
    );
  }

  if (!entrateDisponibili) {
    notes.push('Registro entrate non disponibile.');
  }
  if (!consegneDisponibili) {
    notes.push('Consegne non disponibili: quota stimata non calcolata.');
  }

  const es = ricaviAgg.esclusi || {};
  if (es.nNonAttribuite > 0) {
    notes.push(
      `${es.nNonAttribuite} vendit${es.nNonAttribuite === 1 ? 'a' : 'e'} senza collegamento a un frutteto (${euro(es.importoNonAttribuite) || 0} €): registrale collegando una raccolta nel registro.`
    );
  }
  if (es.nAltriTipi > 0) {
    notes.push(
      `${es.nAltriTipi} entrat${es.nAltriTipi === 1 ? 'a' : 'e'} PAC/altro non contat${es.nAltriTipi === 1 ? 'a' : 'e'} nei ricavi.`
    );
  }

  const qn = quotaAgg.note || {};
  if (qn.nConferimentiSenzaConsegne > 0) {
    notes.push(
      `${qn.nConferimentiSenzaConsegne} conferiment${qn.nConferimentiSenzaConsegne === 1 ? 'o' : 'i'} con incassi ma senza consegne: non ripartiti (${euro(qn.importoSenzaConsegne) || 0} €).`
    );
  }
  if (qn.nConsegneSenzaIncassi > 0) {
    notes.push(
      `${qn.nConsegneSenzaIncassi} consegne senza incassi registrati (quota —).`
    );
  }
  if (qn.nConsegneNonAttribuite > 0) {
    notes.push(
      `${qn.nConsegneNonAttribuite} consegne senza frutteto/campo: non attribuite (${qn.quantitaQNonAttribuite} q, ${euro(qn.quotaEuroNonAttribuita) || 0} € di quota).`
    );
  }

  if (specieVarietaFilter) {
    if (nVenditeFuoriFiltroSpecie > 0) {
      notes.push(
        `${nVenditeFuoriFiltroSpecie} vendite del frutteto non attribuibili al filtro specie/varietà.`
      );
    }
    notes.push('Quota stimata non disponibile con filtro specie/varietà.');
  }

  const nSenzaRicavi = byFrutteto.filter((r) => r.senzaEntrate).length;
  if (nSenzaRicavi > 0 && byFrutteto.some((r) => r.senzaEntrate && r.nRaccolte > 0)) {
    notes.push('Nessuna vendita registrata per questo frutteto nel periodo.');
  }

  if (kpi.partialCosti || (kpi.costi == null && byFrutteto.some((r) => r.partialCosti || r.nRaccolte > 0))) {
    notes.push('Alcuni costi orari mancano (mostrati come —; totali con * se parziali).');
  }
  const nPartialC = byFrutteto.filter((r) => r.partialCosti).length;
  if (nPartialC > 0) {
    notes.push(`${nPartialC} fruttet${nPartialC === 1 ? 'o' : 'i'} con costi parziali.`);
  }
  let oreSenzaTot = 0;
  for (const [, sp] of (speseMap || new Map()).entries()) {
    oreSenzaTot += Number(sp && sp.oreSenzaTariffa) || 0;
  }
  if (oreSenzaTot > 0) {
    const rounded = euro(oreSenzaTot) || 0;
    const nLabel = Number.isInteger(rounded) ? String(rounded) : String(rounded).replace('.', ',');
    notes.push(`${nLabel} h senza tariffa escluse`);
  }
  for (const n of input.undatedNotes || []) {
    if (n) notes.push(n);
  }
  const sumM = sumCostiMensili(chartMensile);
  const undatedHint = (input.undatedNotes || []).length > 0;
  if (kpi.costi != null && sumM != null && euro(sumM) !== euro(kpi.costi) && undatedHint) {
    notes.push(
      `Somma costi mensili (${formatEuroIt(sumM)} €) e KPI costi (${formatEuroIt(kpi.costi)} €) differiscono per voci senza data (vedi note sopra).`
    );
  }

  return {
    raccolte,
    byFrutteto,
    kpi,
    chartProduzione,
    chartMensile,
    notes,
    empty: !(raccolte.length || byFrutteto.length),
    ready: true
  };
}

export function formatEuroPrefixCompact(value) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  const n = Number(value);
  if (Math.abs(n) >= 1000) {
    return `${(n / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })}k €`;
  }
  return `${n.toLocaleString('it-IT', { maximumFractionDigits: 0 })} €`;
}

export function isFruttetoDataReady(data) {
  return !!(data && data.ready);
}

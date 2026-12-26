/**
 * Helper condivisi costi macchina (ore × costoOra) per Report Economici e Report Macchine.
 * Stessa regola: oreMacchina validate su macchinaId e, se diverso, su attrezzoId.
 * Mezzo: stessa eredità della validazione (`mezzoDaLavoroInValidazione`).
 *
 * @module modules/report/services/report-macchine-shared
 */

import {
  attribuisciOreMacchinaRigheLavoro,
  mezzoDaLavoroInValidazione,
  oreMacchinaEffettive,
  oreMacchinaEffettiveDiario
} from '../../../core/services/ore-operai-logic.js';
import { tariffaMacchinaAllaData } from '../../../core/services/tariffa-macchina.js';
import { euro } from './report-economici-aggregate.js';

export { oreMacchinaEffettiveDiario };

/**
 * Mezzo effettivo per ore macchina (punto unico Stats + Report).
 * 1) `mezzoDaLavoroInValidazione` (id sulla riga, altrimenti dal lavoro se operaio = operatore)
 * 2) fallback `oreMacchinaContabilizzate` (coerente con `contabilizzaAllaValidazione`)
 *
 * @param {object|null|undefined} ora
 * @param {object|null|undefined} lavoro
 * @returns {{ macchinaId: string|null, attrezzoId: string|null }}
 */
export function resolveMezzoOreMacchina(ora, lavoro) {
  if (ora && ora.oreMacchinaSessioneEsclusa) {
    return { macchinaId: null, attrezzoId: null };
  }
  if (ora && ora.oreMacchinaAttribuzioneRisolta) {
    return {
      macchinaId: ora.macchinaId ? String(ora.macchinaId) : null,
      attrezzoId: ora.attrezzoId ? String(ora.attrezzoId) : null
    };
  }
  const fromValidazione = mezzoDaLavoroInValidazione(ora, lavoro);
  if (fromValidazione.macchinaId || fromValidazione.attrezzoId) {
    return fromValidazione;
  }
  const cont = ora && ora.oreMacchinaContabilizzate;
  if (cont && (cont.macchinaId || cont.attrezzoId)) {
    return {
      macchinaId: cont.macchinaId ? String(cont.macchinaId) : null,
      attrezzoId: cont.attrezzoId ? String(cont.attrezzoId) : null
    };
  }
  return { macchinaId: null, attrezzoId: null };
}

/**
 * Copia della riga ore con macchinaId/attrezzoId risolti.
 * @param {object|null|undefined} ora
 * @param {object|null|undefined} lavoro
 * @returns {object|null|undefined}
 */
export function withMezzoOreMacchina(ora, lavoro) {
  if (!ora) return ora;
  if (ora.oreMacchinaAttribuzioneRisolta) {
    return { ...ora };
  }
  const mezzo = resolveMezzoOreMacchina(ora, lavoro);
  return {
    ...ora,
    macchinaId: mezzo.macchinaId,
    attrezzoId: mezzo.attrezzoId,
    oreMacchina: oreMacchinaEffettive(
      { ...ora, macchinaId: mezzo.macchinaId, attrezzoId: mezzo.attrezzoId },
      lavoro
    )
  };
}

/**
 * Risolve mezzo e ore macchina su tutte le righe validate di un lavoro
 * (una sessione al giorno se squadra senza operatore macchina).
 * @param {object[]} oreList
 * @param {object|null|undefined} lavoro
 * @returns {object[]}
 */
export function risolviOreMacchinaListaLavoro(oreList, lavoro) {
  return attribuisciOreMacchinaRigheLavoro(oreList, lavoro);
}

/**
 * Stessa attribuzione sulle righe `{ lavoroId, lavoro, ora }` di Statistiche.
 * @param {{ lavoroId?: string, lavoro?: object, ora?: object }[]} oreRows
 * @returns {{ lavoroId?: string, lavoro?: object, ora?: object }[]}
 */
export function risolviOreMacchinaSuOreRows(oreRows) {
  const list = Array.isArray(oreRows) ? oreRows : [];
  /** @type {Map<string, number[]>} */
  const byLavoro = new Map();
  list.forEach((row, idx) => {
    const key = row && row.lavoroId != null && row.lavoroId !== ''
      ? String(row.lavoroId)
      : `_row_${idx}`;
    if (!byLavoro.has(key)) byLavoro.set(key, []);
    byLavoro.get(key).push(idx);
  });
  const resolvedOra = new Array(list.length);
  byLavoro.forEach((indices) => {
    const lavoro = (list[indices[0]] && list[indices[0]].lavoro) || {};
    const oreList = indices.map((i) => {
      const ora = (list[i] && (list[i].ora || list[i])) || {};
      return { ...ora, id: ora.id != null ? ora.id : `idx-${i}` };
    });
    const resolved = attribuisciOreMacchinaRigheLavoro(oreList, lavoro);
    indices.forEach((origIdx, j) => {
      resolvedOra[origIdx] = resolved[j];
    });
  });
  return list.map((row, i) => {
    if (row && row.ora) return { ...row, ora: resolvedOra[i] || row.ora };
    return resolvedOra[i] || row;
  });
}

/**
 * Copia della riga con mezzo e ore macchina effettive (fallback ore nette).
 * @param {object|null|undefined} ora
 * @param {object|null|undefined} [lavoro]
 * @returns {object|null|undefined}
 */
export function oraConOreMacchinaEffettive(ora, lavoro) {
  return withMezzoOreMacchina(ora, lavoro);
}

/**
 * Accumula ore macchina da un documento ore (stato già filtrato a monte se serve).
 * Con `lavoro`, eredita il mezzo come in validazione se la riga non ha id.
 * @param {Record<string, number>} oreMacchinaPerId
 * @param {object|null|undefined} ora
 * @param {object|null|undefined} [lavoro]
 */
export function bumpOreMacchinaPerMezzo(oreMacchinaPerId, ora, lavoro) {
  if (!ora || !oreMacchinaPerId) return;
  const resolved = withMezzoOreMacchina(ora, lavoro);
  const oreMac = Number(resolved.oreMacchina) || 0;
  if (oreMac <= 0) return;
  if (resolved.macchinaId) {
    const id = String(resolved.macchinaId);
    oreMacchinaPerId[id] = (oreMacchinaPerId[id] || 0) + oreMac;
  }
  if (resolved.attrezzoId && String(resolved.attrezzoId) !== String(resolved.macchinaId || '')) {
    const id = String(resolved.attrezzoId);
    oreMacchinaPerId[id] = (oreMacchinaPerId[id] || 0) + oreMac;
  }
}

/**
 * Ore macchina da un set di documenti ore (solo validate se `soloValidate`).
 * @param {Array<object>} oreDocs
 * @param {{ soloValidate?: boolean }} [opts]
 * @returns {Record<string, number>}
 */
export function oreMacchinaMapFromOreDocs(oreDocs, opts = {}) {
  /** @type {Record<string, number>} */
  const map = {};
  const soloValidate = opts.soloValidate !== false;
  for (const oraDoc of oreDocs || []) {
    const ora = typeof oraDoc.data === 'function' ? oraDoc.data() : oraDoc;
    if (!ora) continue;
    if (soloValidate && ora.stato !== 'validate') continue;
    bumpOreMacchinaPerMezzo(map, ora);
  }
  return map;
}

/**
 * Normalizza voce mappa anagrafica: numero legacy oppure oggetto macchina.
 * @param {unknown} raw
 * @returns {{ costoOra?: number|null, storicoCostoOra?: Array<object>|null, stato?: string|null }|null}
 */
function asMacchinaTariffa(raw) {
  if (raw == null) return null;
  if (typeof raw === 'number') return { costoOra: raw };
  if (typeof raw === 'object') return /** @type {object} */ (raw);
  const n = Number(raw);
  return Number.isFinite(n) ? { costoOra: n } : { costoOra: null };
}

/**
 * Risolve costo orario da anagrafica (mappa id → numero legacy oppure macchina).
 * Con `dataIso` usa `tariffaMacchinaAllaData` (storico tariffe).
 * @param {Map<string, number|object>|null|undefined} macchineById
 * @param {string} mezzoId
 * @param {string|null|undefined} [dataIso]
 * @returns {{ inAnagrafica: boolean, costoOra: number|null, missing: boolean, dismessa: boolean }}
 */
export function resolveCostoOraMacchina(macchineById, mezzoId, dataIso = null) {
  const id = String(mezzoId || '');
  if (!id || !macchineById || !macchineById.has(id)) {
    return { inAnagrafica: false, costoOra: null, missing: true, dismessa: false };
  }
  const macchina = asMacchinaTariffa(macchineById.get(id));
  const dismessa = !!(macchina && String(macchina.stato || '').toLowerCase() === 'dismesso');
  const costoOra = tariffaMacchinaAllaData(macchina, dataIso);
  if (!costoOra || costoOra <= 0) {
    return { inAnagrafica: true, costoOra: null, missing: true, dismessa };
  }
  return { inAnagrafica: true, costoOra, missing: false, dismessa };
}

/**
 * Costo ore × tariffa (solo valori noti, come `costoOreMacchinaAllaData`) + eventuale
 * voce incompleta per `listMacchineSenzaTariffaIds` (spese/compensi).
 * Non cambia gli importi: tariffa assente → costo 0 e voce con prezzoMancante
 * (escluse dismesse).
 *
 * @param {object|null|undefined} macchina doc anagrafica (o null se non trovata)
 * @param {string} macchinaId
 * @param {number|string|null|undefined} ore
 * @param {string|Date|null|undefined} dataIso
 * @returns {{ costo: number, voce: object|null }}
 */
export function costoOreMacchinaConVoce(macchina, macchinaId, ore, dataIso) {
  const mid = String(macchinaId || '');
  const oreN = Number(ore) || 0;
  if (!mid || oreN <= 0) return { costo: 0, voce: null };

  const resolved = macchina
    ? resolveCostoOraMacchina(new Map([[mid, macchina]]), mid, dataIso)
    : { inAnagrafica: false, costoOra: null, missing: true, dismessa: false };

  if (resolved.missing) {
    if (resolved.dismessa) return { costo: 0, voce: null };
    return {
      costo: 0,
      voce: {
        categoria: 'macchine',
        prezzoMancante: true,
        macchinaId: mid,
        ore: oreN,
        dismessa: false
      }
    };
  }

  return { costo: oreN * resolved.costoOra, voce: null };
}

/**
 * Link Gestione Macchine: 1 mezzo → scheda; più mezzi → elenco filtrato `?ids=`.
 * @param {string[]} ids
 * @param {string} baseHref path a gestione-macchine-standalone.html
 * @returns {string}
 */
export function hrefMacchineSenzaTariffa(ids, baseHref) {
  const list = Array.isArray(ids) ? ids.filter(Boolean).map(String) : [];
  const base = String(baseHref || '');
  if (list.length === 1) {
    return `${base}?macchinaId=${encodeURIComponent(list[0])}`;
  }
  if (list.length > 1) {
    return `${base}?ids=${encodeURIComponent(list.join(','))}`;
  }
  return base;
}

/**
 * Costo macchine da mappa ore×mezzo — stessa logica di Economici (`costiFromOreBundle` / diario).
 * @param {Record<string, number>} oreMacchinaPerId
 * @param {Map<string, number>} macchineById
 * @param {Map<string, string>|null|undefined} macchineNomiById
 * @param {{ tipo?: string, dataIso?: string|null, origine?: string, hasParco?: boolean }} [meta]
 * @returns {{
 *   costoMacchine: number|null,
 *   missingMacchine: boolean,
 *   notes: string[],
 *   voci: Array<object>,
 *   oreMacchinaTotali: number
 * }}
 */
export function costiMacchineFromOreMap(oreMacchinaPerId, macchineById, macchineNomiById, meta = {}) {
  const hasParco = meta.hasParco !== false;
  const tipo = meta.tipo || 'Lavoro';
  const dataIso = meta.dataIso || null;
  const origine = meta.origine || 'lavoro';
  /** @type {string[]} */
  const notes = [];
  /** @type {Array<object>} */
  const voci = [];
  let missingMacchine = false;
  let costoMacchine = 0;
  let oreMacchinaTotali = 0;

  const entries = Object.entries(oreMacchinaPerId || {});
  if (!entries.length) {
    return {
      costoMacchine: 0,
      missingMacchine: false,
      notes,
      voci,
      oreMacchinaTotali: 0
    };
  }

  if (!hasParco) {
    return {
      costoMacchine: 0,
      missingMacchine: false,
      notes,
      voci,
      oreMacchinaTotali: entries.reduce((s, [, o]) => s + (Number(o) || 0), 0)
    };
  }

  for (const [mid, oreMRaw] of entries) {
    const oreM = Number(oreMRaw) || 0;
    if (oreM <= 0) continue;
    oreMacchinaTotali += oreM;
    const label = (macchineNomiById && macchineNomiById.get(String(mid))) || mid;
    const resolved = resolveCostoOraMacchina(macchineById, mid, dataIso);
    if (resolved.missing) {
      // Dismesse senza tariffa: non contano come «mezzi senza tariffa» incompleti.
      if (!resolved.dismessa) {
        missingMacchine = true;
        notes.push(
          resolved.inAnagrafica
            ? 'Costo orario macchina non impostato'
            : 'Macchina non in anagrafica (costo orario mancante)'
        );
      }
      voci.push({
        origine,
        categoria: 'macchine',
        descrizione: `${tipo} — ${label} (${oreM} h)`,
        importo: null,
        prezzoMancante: !resolved.dismessa,
        dataIso,
        macchinaId: String(mid),
        ore: oreM,
        dismessa: resolved.dismessa
      });
      continue;
    }
    const importo = oreM * resolved.costoOra;
    costoMacchine += importo;
    voci.push({
      origine,
      categoria: 'macchine',
      descrizione: `${tipo} — ${label} (${oreM} h × € ${resolved.costoOra}/h)`,
      importo: euro(importo),
      prezzoMancante: false,
      dataIso,
      macchinaId: String(mid),
      ore: oreM,
      costoOra: resolved.costoOra
    });
  }

  return {
    costoMacchine: missingMacchine ? null : euro(costoMacchine),
    missingMacchine,
    notes: [...new Set(notes)],
    voci,
    oreMacchinaTotali: euro(oreMacchinaTotali) || 0
  };
}

/**
 * Ore macchina su un’attività diario: stessa regola Economici (ogni mezzo riceve oreMacchina).
 * @param {object|null|undefined} att
 * @returns {Record<string, number>}
 */
export function oreMacchinaMapFromAttivita(att) {
  /** @type {Record<string, number>} */
  const map = {};
  if (!att) return map;
  const oreMac = oreMacchinaEffettiveDiario(att);
  if (oreMac <= 0) return map;
  const ids = [att.macchinaId, att.attrezzoId].filter(Boolean).map(String);
  for (const mid of [...new Set(ids)]) {
    map[mid] = (map[mid] || 0) + oreMac;
  }
  return map;
}

/**
 * Manutenzione: ore attuali (oreAttuali, fallback oreIniziali) vs soglia.
 * @param {{ oreAttuali?: number|null, oreIniziali?: number|null, oreProssimaManutenzione?: number|null }|null} macchina
 * @returns {{ oreAttuali: number|null, oreProssimaManutenzione: number|null, superata: boolean }}
 */
export function manutenzioneStatus(macchina) {
  if (!macchina) {
    return { oreAttuali: null, oreProssimaManutenzione: null, superata: false };
  }
  let oreAttuali = null;
  if (macchina.oreAttuali != null && macchina.oreAttuali !== '') {
    oreAttuali = Number(macchina.oreAttuali);
  } else if (macchina.oreIniziali != null && macchina.oreIniziali !== '') {
    oreAttuali = Number(macchina.oreIniziali);
  }
  if (oreAttuali != null && Number.isNaN(oreAttuali)) oreAttuali = null;

  let soglia = null;
  if (macchina.oreProssimaManutenzione != null && macchina.oreProssimaManutenzione !== '') {
    soglia = Number(macchina.oreProssimaManutenzione);
  }
  if (soglia != null && Number.isNaN(soglia)) soglia = null;

  const superata = oreAttuali != null && soglia != null && oreAttuali >= soglia;
  return {
    oreAttuali,
    oreProssimaManutenzione: soglia,
    superata
  };
}

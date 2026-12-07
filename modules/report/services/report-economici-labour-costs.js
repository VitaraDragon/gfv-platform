/**
 * Costi manodopera/macchine Economici da ore validate (puro, senza Firebase).
 * Usato da Economici (con periodo) e Conto Terzi (senza periodo, lavoro intero).
 *
 * @module modules/report/services/report-economici-labour-costs
 */

import { dataIsoFromAny, euro } from './report-economici-aggregate.js';
import {
  dataIsoFromOra,
  normalizeOraDoc,
  oraInPeriodoReport
} from './report-labour-ore-periodo.js';
import { resolveTariffaOperaioWithMissing } from './report-labour-tariffe-resolve.js';
import {
  bumpOreMacchinaPerMezzo,
  costiMacchineFromOreMap,
  oreMacchinaMapFromAttivita
} from './report-macchine-shared.js';

/**
 * Ore macchina da attività collegata; se l'attività non ha mezzo, eredita dal lavoro.
 * @param {object|null|undefined} att
 * @param {object|null|undefined} lavoro
 * @returns {Record<string, number>}
 */
export function oreMacchinaMapFromAttivitaOLavoro(att, lavoro) {
  const fromAtt = oreMacchinaMapFromAttivita(att);
  if (Object.keys(fromAtt).length > 0) return fromAtt;
  /** @type {Record<string, number>} */
  const map = {};
  const oreMac = Number(att && att.oreMacchina) || 0;
  if (oreMac <= 0 || !lavoro) return map;
  const ids = [lavoro.macchinaId, lavoro.attrezzoId, lavoro.mezzoId]
    .filter(Boolean)
    .map(String);
  for (const mid of [...new Set(ids)]) {
    map[mid] = (map[mid] || 0) + oreMac;
  }
  return map;
}

/**
 * Costo manodopera/macchine da un bucket di ore plain (già filtrate).
 * @param {object} lavoro
 * @param {object[]} orePlain
 * @param {object} ctx
 * @param {string|null} dataIso
 */
function costiFromOrePlainBucket(lavoro, orePlain, ctx, dataIso) {
  const {
    usersById,
    tariffeOperai,
    macchineById,
    macchineNomiById,
    hasParco,
    tariffaProprietario,
    tariffaProprietarioConfigurata
  } = ctx;

  let ore = 0;
  let costoManodopera = 0;
  let missingManodopera = false;
  let oreSenzaTariffa = 0;
  /** @type {string[]} */
  const notes = [];
  /** @type {Record<string, number>} */
  const orePerOperaio = {};
  /** @type {Record<string, number>} */
  const oreMacchinaPerId = {};
  /** @type {Array<object>} */
  const voci = [];
  const tipo = (lavoro && lavoro.tipoLavoro) || '';

  for (const ora of orePlain || []) {
    if (!ora) continue;
    const oreNette = Number(ora.oreNette) || 0;
    ore += oreNette;
    const operaioId = ora.operaioId;
    if (operaioId) {
      orePerOperaio[operaioId] = (orePerOperaio[operaioId] || 0) + oreNette;
    }
    bumpOreMacchinaPerMezzo(oreMacchinaPerId, ora, lavoro);
  }

  const operaioIds = Object.keys(orePerOperaio);
  if (operaioIds.length > 0) {
    for (const oid of operaioIds) {
      const user = usersById.get(String(oid));
      const oreO = orePerOperaio[oid];
      const nome = user
        ? (`${user.nome || ''} ${user.cognome || ''}`.trim() || user.displayName || oid)
        : oid;
      const resolved = resolveTariffaOperaioWithMissing(tariffeOperai, user || null);
      if (resolved.missing || resolved.tariffa == null) {
        missingManodopera = true;
        oreSenzaTariffa += oreO;
        notes.push(user
          ? 'Tariffa oraria non impostata'
          : 'Operaio non trovato in anagrafica per calcolo tariffa');
        voci.push({
          origine: 'lavoro',
          categoria: 'manodopera',
          descrizione: `${tipo} — ${nome} (${oreO} h senza tariffa escluse)`,
          importo: null,
          prezzoMancante: true,
          dataIso
        });
        continue;
      }
      const tariffa = resolved.tariffa;
      const importo = oreO * tariffa;
      costoManodopera += importo;
      voci.push({
        origine: 'lavoro',
        categoria: 'manodopera',
        descrizione: `${tipo} — ${nome} (${oreO} h × € ${tariffa}/h)`,
        importo: euro(importo),
        prezzoMancante: false,
        dataIso
      });
    }
  }

  const mac = costiMacchineFromOreMap(oreMacchinaPerId, macchineById, macchineNomiById, {
    tipo,
    dataIso,
    origine: 'lavoro',
    hasParco
  });
  for (const v of mac.voci) voci.push(v);
  for (const n of mac.notes) notes.push(n);

  void tariffaProprietario;
  void tariffaProprietarioConfigurata;

  const costoManoOut = missingManodopera && !(costoManodopera > 0)
    ? null
    : euro(costoManodopera);

  return {
    ore: euro(ore) || 0,
    costoManodopera: costoManoOut,
    costoMacchine: mac.costoMacchine,
    missingManodopera,
    missingMacchine: mac.missingMacchine,
    oreSenzaTariffa: euro(oreSenzaTariffa) || 0,
    notes: [...new Set(notes)],
    voci
  };
}

/**
 * Costo manodopera/macchine da oreOperai già caricate (puro rispetto a Firestore).
 * Con `opts.periodo { isoFrom, isoTo }` conta solo ore validate in periodo (data dell'ora)
 * e raggruppa le voci per mese (grafico mensile). Senza periodo: comportamento invariato
 * (Conto Terzi riusa questa funzione sul lavoro intero).
 *
 * @param {object} lavoro
 * @param {Array} oreDocs
 * @param {object} ctx
 * @param {{ periodo?: { isoFrom: string, isoTo: string } }} [opts]
 */
export function costiFromOreBundle(lavoro, oreDocs, ctx, opts = {}) {
  const periodo = opts && opts.periodo;
  const lavoroDataIso = dataIsoFromAny((lavoro && (lavoro.dataInizio || lavoro.data)) || '');

  if (!periodo || !periodo.isoFrom || !periodo.isoTo) {
    /** @type {object[]} */
    const plain = [];
    for (const oraDoc of oreDocs || []) {
      const ora = normalizeOraDoc(oraDoc);
      if (!ora || ora.stato !== 'validate') continue;
      plain.push(ora);
    }
    return costiFromOrePlainBucket(lavoro, plain, ctx, lavoroDataIso);
  }

  /** @type {Map<string, { dataIso: string, ores: object[] }>} */
  const byMonth = new Map();
  for (const oraDoc of oreDocs || []) {
    const ora = normalizeOraDoc(oraDoc);
    if (!oraInPeriodoReport(ora, periodo.isoFrom, periodo.isoTo, {
      campoOre: 'oreNette',
      stati: ['validate']
    })) {
      continue;
    }
    const dataIso = dataIsoFromOra(ora);
    if (!dataIso) continue;
    const monthKey = dataIso.slice(0, 7);
    let bucket = byMonth.get(monthKey);
    if (!bucket) {
      bucket = { dataIso, ores: [] };
      byMonth.set(monthKey, bucket);
    }
    bucket.ores.push(ora);
  }

  let ore = 0;
  let costoManodopera = 0;
  let missingManodopera = false;
  let oreSenzaTariffa = 0;
  let costoMacchine = 0;
  let missingMacchine = false;
  /** @type {string[]} */
  const notes = [];
  /** @type {Array<object>} */
  const voci = [];
  let firstDataIso = null;

  const months = [...byMonth.keys()].sort();
  for (const mk of months) {
    const bucket = byMonth.get(mk);
    if (!bucket) continue;
    if (!firstDataIso) firstDataIso = bucket.dataIso;
    const part = costiFromOrePlainBucket(lavoro, bucket.ores, ctx, bucket.dataIso);
    ore += Number(part.ore) || 0;
    oreSenzaTariffa += Number(part.oreSenzaTariffa) || 0;
    if (part.missingManodopera) missingManodopera = true;
    if (part.costoManodopera != null) costoManodopera += Number(part.costoManodopera) || 0;
    if (part.missingMacchine) missingMacchine = true;
    else if (part.costoMacchine != null) costoMacchine += Number(part.costoMacchine) || 0;
    for (const v of part.voci || []) voci.push(v);
    for (const n of part.notes || []) notes.push(n);
  }

  const costoManoOut = missingManodopera && !(costoManodopera > 0)
    ? null
    : euro(costoManodopera);

  return {
    ore: euro(ore) || 0,
    costoManodopera: costoManoOut,
    costoMacchine: missingMacchine ? null : euro(costoMacchine),
    missingManodopera,
    missingMacchine,
    oreSenzaTariffa: euro(oreSenzaTariffa) || 0,
    notes: [...new Set(notes)],
    voci,
    dataIso: firstDataIso || lavoroDataIso
  };
}

/**
 * Somma ore validate su tutto il lavoro (non filtrate per periodo).
 * @param {{ oreDocs?: Array }|null|undefined} entry
 * @returns {number}
 */
export function oreValidateTotaliSuLavoro(entry) {
  let ore = 0;
  for (const oraDoc of (entry && entry.oreDocs) || []) {
    const ora = normalizeOraDoc(oraDoc);
    if (ora && ora.stato === 'validate') ore += Number(ora.oreNette) || 0;
  }
  return ore;
}

/**
 * Fallback Economici: lavoro senza ore validate ma con attività collegate.
 * @returns {object|null}
 */
export function costiFallbackAttivitaCollegate(lav, linked, tariffe, costCtx) {
  let ore = 0;
  /** @type {Record<string, number>} */
  const oreMacchinaPerId = {};
  for (const a of linked || []) {
    ore += Number(a.oreNette) || 0;
    const map = oreMacchinaMapFromAttivitaOLavoro(a, lav);
    for (const [mid, n] of Object.entries(map)) {
      oreMacchinaPerId[mid] = (oreMacchinaPerId[mid] || 0) + (Number(n) || 0);
    }
  }
  if (ore <= 0 && Object.keys(oreMacchinaPerId).length === 0) return null;

  const dataIso = dataIsoFromAny(lav.dataInizio || lav.data);
  const tipo = lav.tipoLavoro || '';
  /** @type {Array<object>} */
  const voci = [];
  /** @type {string[]} */
  const notes = [];
  let missingManodopera = false;
  let costoManodopera = 0;

  if (ore > 0) {
    if (!tariffe.tariffaProprietarioConfigurata) {
      missingManodopera = true;
      notes.push('Tariffa oraria non impostata');
      voci.push({
        origine: 'lavoro',
        categoria: 'manodopera',
        descrizione: `${tipo || 'Lavoro'} — da attività collegate (${ore} h)`,
        importo: null,
        prezzoMancante: true,
        dataIso
      });
    } else {
      costoManodopera = euro(ore * tariffe.tariffaProprietario);
      voci.push({
        origine: 'lavoro',
        categoria: 'manodopera',
        descrizione: `${tipo || 'Lavoro'} — da attività collegate (${ore} h × € ${tariffe.tariffaProprietario}/h)`,
        importo: costoManodopera,
        prezzoMancante: false,
        dataIso
      });
    }
  }

  const mac = costiMacchineFromOreMap(
    oreMacchinaPerId,
    costCtx.macchineById,
    costCtx.macchineNomiById,
    {
      tipo: tipo || 'Lavoro',
      dataIso,
      origine: 'lavoro',
      hasParco: costCtx.hasParco
    }
  );
  for (const v of mac.voci) voci.push(v);
  for (const n of mac.notes) notes.push(n);

  return {
    id: lav.id,
    terrenoId: lav.terrenoId,
    dataIso,
    tipoLavoro: tipo,
    ore: euro(ore) || 0,
    costoManodopera: missingManodopera ? null : costoManodopera,
    costoMacchine: mac.costoMacchine,
    missingManodopera,
    missingMacchine: mac.missingMacchine,
    oreSenzaTariffa: missingManodopera ? (euro(ore) || 0) : 0,
    notes: [...new Set(notes)],
    voci
  };
}

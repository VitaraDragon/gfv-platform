/**
 * Helper condivisi manodopera/labour per Report Economici e Report Manodopera.
 * Nessuna logica specifica di aggregazione UI: solo tariffe, range lavori/attività.
 *
 * @module modules/report/services/report-labour-shared
 */

import {
  getCollectionData,
  getDb,
  doc,
  getDoc,
  dateToTimestamp
} from '../../../core/services/firebase-service.js';
import {
  dataIsoFromAny,
  dataIsoInRange,
  inRange
} from './report-economici-aggregate.js';
import {
  lavoroInScopeStartedOnOrBeforeEnd,
  mergeLavoriPerOrePeriodo
} from './report-labour-ore-periodo.js';
import {
  TARIFFE_OPERAI_DEFAULT,
  resolveTariffaOperaio,
  resolveTariffaOperaioWithMissing
} from './report-labour-tariffe-resolve.js';

export { lavoroInScopeStartedOnOrBeforeEnd, mergeLavoriPerOrePeriodo };
export {
  TARIFFE_OPERAI_DEFAULT,
  resolveTariffaOperaio,
  resolveTariffaOperaioWithMissing
};

/**
 * Carica tariffe operai + proprietario dal tenant.
 * @param {string} tenantId
 * @returns {Promise<{ tariffeOperai: object|null, tariffaProprietario: number, tariffaProprietarioConfigurata: boolean }>}
 */
export async function loadTariffe(tenantId) {
  const db = getDb();
  let tariffeOperai = null;
  let tariffaProprietario = null;
  let tariffaProprietarioConfigurata = false;
  if (!db || !tenantId) {
    return { tariffeOperai, tariffaProprietario: 15, tariffaProprietarioConfigurata: false };
  }
  try {
    const snap = await getDoc(doc(db, `tenants/${tenantId}/tariffe`, 'operai'));
    if (snap.exists()) tariffeOperai = snap.data() || null;
  } catch (_) { /* ignore */ }
  try {
    const snap = await getDoc(doc(db, `tenants/${tenantId}/tariffe`, 'proprietario'));
    if (snap.exists()) {
      const data = snap.data() || {};
      const t = data.tariffaOraria != null ? data.tariffaOraria : data.tariffa;
      if (t != null && t !== '') {
        tariffaProprietario = Number(t);
        tariffaProprietarioConfigurata = true;
      }
    }
  } catch (_) { /* ignore */ }
  if (tariffaProprietario == null) tariffaProprietario = 15;
  return { tariffeOperai, tariffaProprietario, tariffaProprietarioConfigurata };
}

/**
 * Attività (diario) nel range: campo `data` ISO YYYY-MM-DD.
 * @param {string} tenantId
 * @param {Date} start
 * @param {Date} end
 * @param {{ logPrefix?: string }} [opts]
 * @returns {Promise<object[]>}
 */
export async function loadAttivitaInRange(tenantId, start, end, opts = {}) {
  const logPrefix = opts.logPrefix || '[report-labour]';
  const dataDaStr = dataIsoFromAny(start);
  const dataAStr = dataIsoFromAny(end);
  try {
    const docs = await getCollectionData('attivita', {
      tenantId,
      where: [
        ['data', '>=', dataDaStr],
        ['data', '<=', dataAStr]
      ],
      orderBy: 'data',
      orderDirection: 'desc'
    });
    return docs || [];
  } catch (e) {
    try {
      const raw = await getCollectionData('attivita', {
        tenantId,
        orderBy: 'data',
        orderDirection: 'desc',
        limit: 2000
      });
      return (raw || []).filter((a) => dataIsoInRange(a.data, start, end));
    } catch (e2) {
      console.warn(`${logPrefix} attività`, e2 && e2.message);
      return [];
    }
  }
}

/**
 * Lavori nel range: campo `dataInizio` Timestamp.
 * Default = dataInizio tra start e end (Economici / costi su lavoro).
 * Con `startedOnOrBeforeEnd: true` → dataInizio ≤ end (Manodopera/Macchine ore su ora.data:
 * include lavori iniziati prima del periodo e lavori **senza** dataInizio).
 *
 * @param {string} tenantId
 * @param {Date} start
 * @param {Date} end
 * @param {{ logPrefix?: string, startedOnOrBeforeEnd?: boolean }} [opts]
 * @returns {Promise<object[]>}
 */
export async function loadLavoriInRange(tenantId, start, end, opts = {}) {
  const logPrefix = opts.logPrefix || '[report-labour]';
  const startedOnOrBeforeEnd = !!opts.startedOnOrBeforeEnd;
  const t0 = dateToTimestamp(start);
  const t1 = dateToTimestamp(end);
  const whereClause = startedOnOrBeforeEnd
    ? [['dataInizio', '<=', t1]]
    : [
      ['dataInizio', '>=', t0],
      ['dataInizio', '<=', t1]
    ];

  async function loadMissingDataInizio() {
    if (!startedOnOrBeforeEnd) return [];
    try {
      // Senza orderBy su dataInizio: Firestore esclude i doc senza il campo dalla query indexed.
      const raw = await getCollectionData('lavori', { tenantId });
      return (raw || []).filter((l) => l && !(l.dataInizio || l.data));
    } catch (eMissing) {
      console.warn(`${logPrefix} lavori senza dataInizio`, eMissing && eMissing.message);
      return [];
    }
  }

  try {
    const docs = await getCollectionData('lavori', {
      tenantId,
      where: whereClause,
      orderBy: 'dataInizio',
      orderDirection: 'desc'
    });
    if (!startedOnOrBeforeEnd) return docs || [];
    const missing = await loadMissingDataInizio();
    return mergeLavoriPerOrePeriodo(docs || [], missing);
  } catch (e) {
    try {
      const docs = await getCollectionData('lavori', {
        tenantId,
        orderBy: 'dataInizio',
        orderDirection: 'desc'
      });
      const filtered = (docs || []).filter((l) => {
        if (startedOnOrBeforeEnd) return lavoroInScopeStartedOnOrBeforeEnd(l, end, inRange);
        return inRange(l.dataInizio || l.data, start, end);
      });
      if (!startedOnOrBeforeEnd) return filtered;
      const missing = await loadMissingDataInizio();
      return mergeLavoriPerOrePeriodo(filtered, missing);
    } catch (e2) {
      console.warn(`${logPrefix} lavori`, e2 && e2.message);
      return [];
    }
  }
}

/**
 * Nome display utente.
 * @param {object|null} user
 * @param {string} [fallbackId]
 * @returns {string}
 */
export function displayNameUser(user, fallbackId = '') {
  if (!user) return fallbackId || '—';
  return (`${user.nome || ''} ${user.cognome || ''}`.trim() || user.displayName || fallbackId || '—');
}


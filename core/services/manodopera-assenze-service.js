/**
 * Assenze operai (giornata intera): segnalazione caposquadra / manager, conferma manager.
 * Firestore: tenants/{tenantId}/assenzeOperai/{assenzaId}
 *
 * @module core/services/manodopera-assenze-service
 */

import {
  createDocument,
  updateDocument,
  getDocumentData,
  getCollectionData,
  serverTimestamp
} from './firebase-service.js';
import { getCurrentTenantId } from './tenant-service.js';
import {
  ASSENZA_STATO_SEGNALATA,
  ASSENZA_STATO_CONFERMATA,
  ASSENZA_STATO_ANNULLATA,
  ASSENZA_CANALE_CAPOSQUADRA,
  ASSENZA_CANALE_MANAGER_DIRETTO,
  ASSENZA_CANALE_MANAGER,
  ASSENZA_TIPI,
  toGiornoKey,
  giornoInIntervalloAssenza,
  intervalliGiornoSiSovrappongono,
  getAssenzaTipoLabel
} from '../config/manodopera-assenze-config.js';

export const COLLECTION_NAME = 'assenzeOperai';

const TIPI_VALIDI = new Set(ASSENZA_TIPI.map((t) => t.id));

/**
 * @param {Object} raw
 * @returns {Object}
 */
export function normalizeAssenza(raw = {}) {
  const dataInizioGiorno = raw.dataInizioGiorno || toGiornoKey(raw.dataInizio) || '';
  const dataFineGiorno = raw.dataFineGiorno || toGiornoKey(raw.dataFine) || dataInizioGiorno;
  return {
    id: raw.id,
    operaioId: raw.operaioId || '',
    tipo: TIPI_VALIDI.has(raw.tipo) ? raw.tipo : 'altro',
    stato: raw.stato || ASSENZA_STATO_SEGNALATA,
    dataInizioGiorno,
    dataFineGiorno,
    nota: raw.nota != null ? String(raw.nota).trim() : '',
    lavoroId: raw.lavoroId || null,
    lavoroIds: Array.isArray(raw.lavoroIds)
      ? raw.lavoroIds.map((id) => String(id)).filter((id) => id !== '')
      : [],
    canale: raw.canale || ASSENZA_CANALE_MANAGER,
    segnalatoDa: raw.segnalatoDa || null,
    segnalatoIl: raw.segnalatoIl || null,
    confermatoDa: raw.confermatoDa || null,
    confermatoIl: raw.confermatoIl || null,
    standbyLavoroId: raw.standbyLavoroId || null,
    sostitutoOperaioId: raw.sostitutoOperaioId || null,
    tipoLabel: getAssenzaTipoLabel(raw.tipo)
  };
}

/**
 * @param {string} [tenantId]
 * @returns {Promise<Object[]>}
 */
export async function listAssenzeSegnalate(tenantId = null) {
  const tid = tenantId || getCurrentTenantId();
  const rows = await getCollectionData(COLLECTION_NAME, {
    tenantId: tid,
    where: [['stato', '==', ASSENZA_STATO_SEGNALATA]]
  });
  return (rows || []).map(normalizeAssenza).sort((a, b) =>
    (b.segnalatoIl?.seconds || 0) - (a.segnalatoIl?.seconds || 0)
  );
}

function giornoFiltroAssenza(giornoOrOpts) {
  if (!giornoOrOpts) return '';
  if (typeof giornoOrOpts === 'string') return giornoOrOpts;
  if (typeof giornoOrOpts === 'object') {
    return String(giornoOrOpts.giornoKey || giornoOrOpts.giorno || '').trim();
  }
  return '';
}

function assenzaCopreGiornoSegnalata(assenza, giornoKey) {
  if (!giornoKey) return true;
  return giornoInIntervalloAssenza(
    giornoKey,
    assenza && assenza.dataInizioGiorno,
    assenza && assenza.dataFineGiorno
  );
}

/**
 * Prima segnalazione in attesa collegata a un lavoro (se il caposquadra l'ha indicata).
 * Il terzo argomento (giorno o opzione) filtra per la data del lavoro, senza rompere i chiamanti con due argomenti.
 * @param {string} lavoroId
 * @param {string} [tenantId]
 * @param {string|{giornoKey?: string, giorno?: string}|null} [giornoKey]
 * @returns {Promise<Object|null>}
 */
export async function findAssenzaSegnalataPerLavoro(lavoroId, tenantId = null, giornoKey = null) {
  if (!lavoroId) return null;
  const giorno = giornoFiltroAssenza(giornoKey);
  const rows = await listAssenzeSegnalate(tenantId);
  return rows.find((a) => a.lavoroId === lavoroId && assenzaCopreGiornoSegnalata(a, giorno)) || null;
}

/**
 * Segnalazione in attesa per operaio (es. lavoro di squadra senza lavoroId in segnalazione).
 * Il terzo argomento (giorno o opzione) filtra per la data del lavoro, senza rompere i chiamanti con due argomenti.
 * @param {string} operaioId
 * @param {string} [tenantId]
 * @param {string|{giornoKey?: string, giorno?: string}|null} [giornoKey]
 * @returns {Promise<Object|null>}
 */
export async function findAssenzaSegnalataPerOperaio(operaioId, tenantId = null, giornoKey = null) {
  if (!operaioId) return null;
  const giorno = giornoFiltroAssenza(giornoKey);
  const rows = await listAssenzeSegnalate(tenantId);
  return rows.find((a) => a.operaioId === operaioId && assenzaCopreGiornoSegnalata(a, giorno)) || null;
}

/**
 * @param {string} operaioId
 * @param {string} giornoKey YYYY-MM-DD
 * @param {string} [tenantId]
 * @returns {Promise<Object|null>}
 */
export async function getAssenzaConfermataPerOperaioGiorno(operaioId, giornoKey, tenantId = null) {
  const tid = tenantId || getCurrentTenantId();
  if (!tid || !operaioId || !giornoKey) return null;
  const rows = await getCollectionData(COLLECTION_NAME, {
    tenantId: tid,
    where: [
      ['operaioId', '==', operaioId],
      ['stato', '==', ASSENZA_STATO_CONFERMATA]
    ]
  });
  const hit = (rows || []).find((r) =>
    giornoInIntervalloAssenza(giornoKey, r.dataInizioGiorno, r.dataFineGiorno)
  );
  return hit ? normalizeAssenza(hit) : null;
}

/**
 * Prima assenza confermata dello stesso operaio che copre almeno un giorno dell'intervallo.
 * @param {string} operaioId
 * @param {string} dataInizioGiorno YYYY-MM-DD
 * @param {string} [dataFineGiorno] YYYY-MM-DD (uguale all'inizio se manca)
 * @param {string} [tenantId]
 * @returns {Promise<Object|null>}
 */
export async function findAssenzaConfermataSovrapposta(
  operaioId,
  dataInizioGiorno,
  dataFineGiorno = null,
  tenantId = null
) {
  const tid = tenantId || getCurrentTenantId();
  const inizio = dataInizioGiorno || '';
  const fine = dataFineGiorno || inizio;
  if (!tid || !operaioId || !inizio || !fine) return null;
  const rows = await getCollectionData(COLLECTION_NAME, {
    tenantId: tid,
    where: [
      ['operaioId', '==', operaioId],
      ['stato', '==', ASSENZA_STATO_CONFERMATA]
    ]
  });
  const hit = (rows || []).find((r) =>
    intervalliGiornoSiSovrappongono(
      inizio,
      fine,
      r.dataInizioGiorno,
      r.dataFineGiorno || r.dataInizioGiorno
    )
  );
  return hit ? normalizeAssenza(hit) : null;
}

/**
 * Assenze confermate che coprono un giorno (per esclusioni dure shortlist).
 * @param {string} giornoKey YYYY-MM-DD
 * @param {string} [tenantId]
 * @returns {Promise<Object[]>}
 */
export async function listAssenzeConfermatePerGiorno(giornoKey, tenantId = null) {
  const tid = tenantId || getCurrentTenantId();
  if (!tid || !giornoKey) return [];
  const rows = await getCollectionData(COLLECTION_NAME, {
    tenantId: tid,
    where: [['stato', '==', ASSENZA_STATO_CONFERMATA]]
  });
  return (rows || [])
    .map(normalizeAssenza)
    .filter((a) =>
      giornoInIntervalloAssenza(giornoKey, a.dataInizioGiorno, a.dataFineGiorno)
    );
}

/**
 * @param {string} giornoKey YYYY-MM-DD
 * @param {string} [tenantId]
 * @returns {Promise<Set<string>>}
 */
export async function getOperaioIdsAssentiConfermatiPerGiorno(giornoKey, tenantId = null) {
  const rows = await listAssenzeConfermatePerGiorno(giornoKey, tenantId);
  return new Set(rows.map((a) => a.operaioId).filter(Boolean));
}

/**
 * Inbox giorno: segnalate aperte + confermate che coprono il giorno senza sostituto.
 * @param {string} giornoKey YYYY-MM-DD
 * @param {string} [tenantId]
 * @returns {Promise<Object[]>}
 */
export async function listAssenzeApertePerGiorno(giornoKey, tenantId = null) {
  const tid = tenantId || getCurrentTenantId();
  if (!tid || !giornoKey) return [];
  const [segnalate, confermate] = await Promise.all([
    listAssenzeSegnalate(tid),
    listAssenzeConfermatePerGiorno(giornoKey, tid)
  ]);
  const byId = new Map();
  segnalate.forEach((a) => {
    if (a && a.id) byId.set(a.id, a);
  });
  confermate.forEach((a) => {
    if (!a || !a.id || a.sostitutoOperaioId) return;
    byId.set(a.id, a);
  });
  return Array.from(byId.values());
}

/**
 * Caposquadra (o altro) segnala assenza — in attesa manager.
 * @param {Object} payload
 * @param {string} [tenantId]
 * @returns {Promise<string>} assenzaId
 */
export async function segnalaAssenza(payload, tenantId = null) {
  const tid = tenantId || getCurrentTenantId();
  if (!tid) throw new Error('Tenant non disponibile');
  if (!payload?.operaioId) throw new Error('Operaio obbligatorio');
  if (!payload?.segnalatoDa) throw new Error('segnalatoDa obbligatorio');

  const giorno = toGiornoKey(payload.dataGiorno || new Date());
  if (!giorno) throw new Error('Data non valida');

  const doc = {
    operaioId: payload.operaioId,
    tipo: TIPI_VALIDI.has(payload.tipo) ? payload.tipo : 'malattia',
    stato: ASSENZA_STATO_SEGNALATA,
    dataInizioGiorno: giorno,
    dataFineGiorno: giorno,
    nota: payload.nota != null ? String(payload.nota).trim() : '',
    lavoroId: payload.lavoroId || null,
    lavoroIds: Array.isArray(payload.lavoroIds)
      ? payload.lavoroIds.map((id) => String(id)).filter((id) => id !== '')
      : [],
    canale: payload.canale || ASSENZA_CANALE_CAPOSQUADRA,
    segnalatoDa: payload.segnalatoDa,
    segnalatoIl: serverTimestamp()
  };

  return createDocument(COLLECTION_NAME, doc, tid);
}

/**
 * Manager crea assenza già confermata (es. ferie programmate).
 * @param {Object} payload
 * @param {string} [tenantId]
 * @returns {Promise<string>}
 */
export async function creaAssenzaConfermata(payload, tenantId = null) {
  const tid = tenantId || getCurrentTenantId();
  if (!tid) throw new Error('Tenant non disponibile');
  if (!payload?.operaioId || !payload?.confermatoDa) {
    throw new Error('Operaio e confermatoDa obbligatori');
  }

  const inizio = toGiornoKey(payload.dataInizioGiorno || payload.dataGiorno);
  const fine = toGiornoKey(payload.dataFineGiorno || inizio);
  if (!inizio || !fine) throw new Error('Date non valide');
  if (fine < inizio) throw new Error('Data fine precedente alla data inizio');

  const doc = {
    operaioId: payload.operaioId,
    tipo: TIPI_VALIDI.has(payload.tipo) ? payload.tipo : 'ferie',
    stato: ASSENZA_STATO_CONFERMATA,
    dataInizioGiorno: inizio,
    dataFineGiorno: fine,
    nota: payload.nota != null ? String(payload.nota).trim() : '',
    lavoroId: payload.lavoroId || null,
    canale: payload.canale || ASSENZA_CANALE_MANAGER,
    segnalatoDa: payload.confermatoDa,
    segnalatoIl: serverTimestamp(),
    confermatoDa: payload.confermatoDa,
    confermatoIl: serverTimestamp()
  };

  return createDocument(COLLECTION_NAME, doc, tid);
}

/**
 * @param {string} assenzaId
 * @param {string} confermatoDa
 * @param {string} [tenantId]
 */
export async function confermaAssenza(assenzaId, confermatoDa, tenantId = null) {
  const tid = tenantId || getCurrentTenantId();
  const row = await getDocumentData(COLLECTION_NAME, assenzaId, tid);
  if (!row) throw new Error('Assenza non trovata');
  if (row.stato !== ASSENZA_STATO_SEGNALATA) {
    throw new Error('Assenza già gestita');
  }
  await updateDocument(
    COLLECTION_NAME,
    assenzaId,
    {
      stato: ASSENZA_STATO_CONFERMATA,
      confermatoDa,
      confermatoIl: serverTimestamp()
    },
    tid
  );
}

/**
 * Aggiorna giorno, tipo e nota di una segnalazione ancora aperta.
 * Non tocca un'assenza di un'altra data.
 * @param {string} assenzaId
 * @param {{ tipo?: string, nota?: string, giornoKey?: string }} campi
 * @param {string} [tenantId]
 */
export async function aggiornaSegnalazioneAssenza(assenzaId, campi = {}, tenantId = null) {
  const tid = tenantId || getCurrentTenantId();
  const row = await getDocumentData(COLLECTION_NAME, assenzaId, tid);
  if (!row) throw new Error('Assenza non trovata');
  if (row.stato !== ASSENZA_STATO_SEGNALATA) {
    throw new Error('Assenza già gestita');
  }
  const patch = {};
  if (campi.tipo && TIPI_VALIDI.has(campi.tipo)) patch.tipo = campi.tipo;
  if (campi.nota != null) patch.nota = String(campi.nota).trim();
  if (campi.giornoKey) {
    patch.dataInizioGiorno = campi.giornoKey;
    patch.dataFineGiorno = campi.giornoKey;
  }
  if (!Object.keys(patch).length) return;
  await updateDocument(COLLECTION_NAME, assenzaId, patch, tid);
}

/**
 * @param {string} assenzaId
 * @param {string} lavoroId
 * @param {string} [tenantId]
 */
export async function collegaAssenzaALavoroStandby(assenzaId, lavoroId, tenantId = null) {
  const tid = tenantId || getCurrentTenantId();
  await updateDocument(
    COLLECTION_NAME,
    assenzaId,
    { standbyLavoroId: lavoroId || null },
    tid
  );
}

/**
 * @param {string} assenzaId
 * @param {string} [tenantId]
 * @returns {Promise<Object>}
 */
export async function getAssenza(assenzaId, tenantId = null) {
  const tid = tenantId || getCurrentTenantId();
  const row = await getDocumentData(COLLECTION_NAME, assenzaId, tid);
  return row ? normalizeAssenza(row) : null;
}

/**
 * @param {string} assenzaId
 * @param {string} sostitutoOperaioId
 * @param {string} managerId
 * @param {string} [tenantId]
 */
export async function registraSostitutoSuAssenza(
  assenzaId,
  sostitutoOperaioId,
  managerId,
  tenantId = null
) {
  const tid = tenantId || getCurrentTenantId();
  await updateDocument(
    COLLECTION_NAME,
    assenzaId,
    {
      sostitutoOperaioId,
      sostitutoDa: managerId,
      sostitutoIl: serverTimestamp()
    },
    tid
  );
}

/**
 * Lavori Service - Servizio per gestione lavori
 * Gestisce CRUD lavori con supporto multi-tenant
 * 
 * @module core/services/lavori-service
 */

import { 
  createDocument, 
  getDocumentData, 
  updateDocument,
  deleteDocument,
  getCollectionData,
  serverTimestamp,
  doc,
  updateDoc
} from './firebase-service.js';
import { getCurrentTenantId } from './tenant-service.js';
import { getCurrentUserData } from './auth-service.js';
import { Lavoro } from '../models/Lavoro.js';
import {
  countRelatedLavoroData,
  deleteLavoroCascade,
  purgeOrphanComunicazioni,
  formatLavoroDeleteConfirmMessage,
  formatLavoroDeleteBlockedByRipreseMessage,
  collectLiveLavoroIdSet,
  LAVORO_HAS_RIPRESE_FIGLIE
} from './lavoro-delete-cascade.js';
import {
  buildSospendiLavoroPatch,
  isLavoroStatoSospendibile,
  progressoDaSuperficieSvolta,
  validateSuperficieGiaSvolta
} from './lavoro-sospensione.js';
import {
  quotaEttariRipresa,
  costruisciNoteRipresa,
  mappaPadriConRipresa,
  calcolaProgressoSuperficieLavoro
} from './lavoro-ripresa-criteri.js';
import { provaLockRepair, rilasciaLockRepair } from './chiusura-lavoro-lock.js';

export { quotaEttariRipresa, costruisciNoteRipresa, mappaPadriConRipresa, calcolaProgressoSuperficieLavoro };

export {
  countRelatedLavoroData,
  deleteLavoroCascade,
  purgeOrphanComunicazioni,
  formatLavoroDeleteConfirmMessage,
  formatLavoroDeleteBlockedByRipreseMessage,
  collectLiveLavoroIdSet,
  LAVORO_HAS_RIPRESE_FIGLIE
};

const COLLECTION_NAME = 'lavori';

/**
 * Ottieni i lavori per terreno (solo where terrenoId, senza orderBy, per evitare indice composito Firestore).
 * Filtrare/ordinare per anno e dataInizio in memoria.
 * @param {string} terrenoId - ID terreno
 * @returns {Promise<Array<Lavoro>>}
 */
export async function getLavoriByTerreno(terrenoId) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) return [];
    if (!terrenoId) return [];
    const documents = await getCollectionData(COLLECTION_NAME, {
      tenantId,
      where: [['terrenoId', '==', terrenoId]]
    });
    return documents.map(doc => Lavoro.fromData(doc));
  } catch (error) {
    console.error('Errore getLavoriByTerreno:', error);
    return [];
  }
}

/**
 * Ottieni tutti i lavori del tenant corrente
 * @param {Object} options - Opzioni di query
 * @param {string} options.orderBy - Campo per ordinamento (default: 'dataInizio')
 * @param {string} options.orderDirection - Direzione ordinamento ('asc' | 'desc')
 * @param {string} options.caposquadraId - Filtra per caposquadra (opzionale)
 * @param {string} options.operaioId - Filtra per operaio diretto (opzionale)
 * @param {string} options.stato - Filtra per stato (opzionale)
 * @param {string} options.terrenoId - Filtra per terreno (opzionale)
 * @param {boolean} options.throwOnError - Rilancia anche gli errori di lettura invece di restituire [] (default false)
 * @returns {Promise<Array<Lavoro>>} Array di lavori
 */
export async function getAllLavori(options = {}) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }
    
    const { 
      orderBy = 'dataInizio', 
      orderDirection = 'desc',
      caposquadraId = null,
      operaioId = null,
      stato = null,
      terrenoId = null
    } = options;
    
    // Costruisci filtri where
    const whereFilters = [];
    if (caposquadraId) {
      whereFilters.push(['caposquadraId', '==', caposquadraId]);
    }
    if (operaioId) {
      whereFilters.push(['operaioId', '==', operaioId]);
    }
    if (stato) {
      whereFilters.push(['stato', '==', stato]);
    }
    if (terrenoId) {
      whereFilters.push(['terrenoId', '==', terrenoId]);
    }
    
    const documents = await getCollectionData(COLLECTION_NAME, {
      tenantId,
      orderBy,
      orderDirection,
      where: whereFilters.length > 0 ? whereFilters : undefined
    });
    
    return documents.map(doc => Lavoro.fromData(doc));
  } catch (error) {
    // Errori critici (validazione, autenticazione) -> lancia eccezione
    if (error.message.includes('tenant') || error.message.includes('obbligatorio')) {
      console.error('Errore recupero lavori:', error);
      throw new Error(`Errore recupero lavori: ${error.message}`);
    }
    // Errori non critici (database, rete) -> ritorna array vuoto, salvo chi chiede di distinguerli
    console.error('Errore recupero lavori:', error);
    if (options && options.throwOnError) throw error;
    return [];
  }
}

/**
 * Ottieni un lavoro per ID
 * @param {string} lavoroId - ID lavoro
 * @returns {Promise<Lavoro|null>} Lavoro o null se non trovato
 */
export async function getLavoro(lavoroId) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }
    
    if (!lavoroId) {
      throw new Error('ID lavoro obbligatorio');
    }
    
    const data = await getDocumentData(COLLECTION_NAME, lavoroId, tenantId);
    
    if (!data) {
      return null;
    }
    
    return Lavoro.fromData(data);
  } catch (error) {
    console.error('Errore recupero lavoro:', error);
    throw new Error(`Errore recupero lavoro: ${error.message}`);
  }
}

/**
 * Ottieni lavori assegnati a un caposquadra
 * @param {string} caposquadraId - ID caposquadra
 * @param {Object} options - Opzioni aggiuntive
 * @param {string} options.stato - Filtra per stato (opzionale)
 * @returns {Promise<Array<Lavoro>>} Array di lavori
 */
export async function getLavoriByCaposquadra(caposquadraId, options = {}) {
  try {
    if (!caposquadraId) {
      throw new Error('ID caposquadra obbligatorio');
    }
    
    return getAllLavori({
      ...options,
      caposquadraId
    });
  } catch (error) {
    console.error('Errore recupero lavori per caposquadra:', error);
    throw new Error(`Errore recupero lavori: ${error.message}`);
  }
}

/**
 * Ottieni lavori assegnati direttamente a un operaio (lavori autonomi)
 * @param {string} operaioId - ID operaio
 * @param {Object} options - Opzioni aggiuntive
 * @param {string} options.stato - Filtra per stato (opzionale)
 * @returns {Promise<Array<Lavoro>>} Array di lavori
 */
export async function getLavoriByOperaio(operaioId, options = {}) {
  try {
    if (!operaioId) {
      throw new Error('ID operaio obbligatorio');
    }
    
    return getAllLavori({
      ...options,
      operaioId
    });
  } catch (error) {
    console.error('Errore recupero lavori per operaio:', error);
    throw new Error(`Errore recupero lavori: ${error.message}`);
  }
}

/**
 * Ottieni lavori attivi (non completati e non annullati)
 * @param {Object} options - Opzioni aggiuntive
 * @returns {Promise<Array<Lavoro>>} Array di lavori attivi
 */
export async function getLavoriAttivi(options = {}) {
  try {
    const lavori = await getAllLavori(options);
    return lavori.filter(lavoro => lavoro.isAttivo());
  } catch (error) {
    // Errori critici (validazione, autenticazione) -> lancia eccezione
    if (error.message.includes('tenant') || error.message.includes('obbligatorio')) {
      console.error('Errore recupero lavori attivi:', error);
      throw new Error(`Errore recupero lavori attivi: ${error.message}`);
    }
    // Errori non critici (database, rete) -> ritorna array vuoto
    console.error('Errore recupero lavori attivi:', error);
    return [];
  }
}

/**
 * Crea un nuovo lavoro
 * @param {Object} lavoroData - Dati lavoro
 * @param {string} lavoroData.nome - Nome lavoro (obbligatorio)
 * @param {string} lavoroData.terrenoId - ID terreno (obbligatorio)
 * @param {string} lavoroData.caposquadraId - ID caposquadra (opzionale, per lavori di squadra)
 * @param {string} lavoroData.operaioId - ID operaio (opzionale, per lavori autonomi)
 * @param {Date|string} lavoroData.dataInizio - Data inizio lavoro (obbligatorio)
 * @param {number} lavoroData.durataPrevista - Durata prevista in giorni (obbligatorio)
 * @param {string} lavoroData.stato - Stato lavoro (default: "assegnato")
 * @param {string} lavoroData.note - Note opzionali
 * @param {string} lavoroData.macchinaId - ID macchina assegnata (opzionale, solo se Parco Macchine attivo)
 * @param {string} lavoroData.attrezzoId - ID attrezzo assegnato (opzionale, solo se Parco Macchine attivo)
 * @param {string} lavoroData.operatoreMacchinaId - ID operaio che usa la macchina (opzionale)
 * @returns {Promise<string>} ID lavoro creato
 */
export async function createLavoro(lavoroData) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }
    
    const user = getCurrentUserData();
    if (!user) {
      throw new Error('Utente non autenticato');
    }
    
    // Verifica permessi: solo manager e amministratore possono creare lavori
    if (!user.ruoli || (!user.ruoli.includes('manager') && !user.ruoli.includes('amministratore'))) {
      throw new Error('Non hai i permessi per creare lavori');
    }
    
    const lavoro = new Lavoro({
      ...lavoroData,
      stato: lavoroData.stato || 'assegnato',
      creatoDa: user.id
    });
    
    // Valida
    const validation = lavoro.validate();
    if (!validation.valid) {
      throw new Error(`Validazione fallita: ${validation.errors.join(', ')}`);
    }
    
    // Verifica che terreno esista
    const { getTerreno } = await import('./terreni-service.js');
    const terreno = await getTerreno(lavoroData.terrenoId);
    if (!terreno) {
      throw new Error('Terreno non trovato');
    }
    const { clienteIdPerSalvataggioLavoro } = await import('../../shared/js/lavoro-conto-terzi.js');
    lavoro.clienteId = clienteIdPerSalvataggioLavoro({
      terreno,
      lavoroOriginale: lavoroData,
      preventivoClienteId: lavoroData.clienteId
    });
    
    // Verifica assegnazione: O caposquadra O operaio (non entrambi)
    if (lavoroData.caposquadraId && lavoroData.operaioId) {
      throw new Error('Un lavoro non può essere assegnato sia a un caposquadra che a un operaio diretto');
    }
    
    if (!lavoroData.caposquadraId && !lavoroData.operaioId) {
      throw new Error('Deve essere assegnato almeno un caposquadra o un operaio');
    }
    
    // Se caposquadraId presente, verifica che esista e abbia il ruolo corretto
    if (lavoroData.caposquadraId) {
      const caposquadraDoc = await getDocumentData('users', lavoroData.caposquadraId);
      if (!caposquadraDoc) {
        throw new Error('Caposquadra non trovato');
      }
      if (!caposquadraDoc.ruoli || !caposquadraDoc.ruoli.includes('caposquadra')) {
        throw new Error('L\'utente selezionato non è un caposquadra');
      }
    }
    
    // Se operaioId presente, verifica che esista
    if (lavoroData.operaioId) {
      const operaioDoc = await getDocumentData('users', lavoroData.operaioId);
      if (!operaioDoc) {
        throw new Error('Operaio non trovato');
      }
    }
    
    // Salva
    const lavoroId = await createDocument(COLLECTION_NAME, lavoro.toFirestore(), tenantId);
    
    return lavoroId;
  } catch (error) {
    console.error('Errore creazione lavoro:', error);
    throw new Error(`Errore creazione lavoro: ${error.message}`);
  }
}

/**
 * Aggiorna un lavoro esistente
 * @param {string} lavoroId - ID lavoro
 * @param {Object} updates - Dati da aggiornare
 * @returns {Promise<void>}
 */
export async function updateLavoro(lavoroId, updates) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }
    
    const user = getCurrentUserData();
    if (!user) {
      throw new Error('Utente non autenticato');
    }
    
    if (!lavoroId) {
      throw new Error('ID lavoro obbligatorio');
    }
    
    // Carica lavoro esistente
    const lavoroEsistente = await getLavoro(lavoroId);
    if (!lavoroEsistente) {
      throw new Error('Lavoro non trovato');
    }
    const { assertLavoroModificabile } = await import('./storico-guard.js');
    await assertLavoroModificabile(lavoroEsistente);
    
    // Verifica permessi: solo manager e amministratore possono modificare dati base
    // Caposquadra può modificare solo certi campi (gestito separatamente)
    if (!user.ruoli || (!user.ruoli.includes('manager') && !user.ruoli.includes('amministratore'))) {
      // Se è caposquadra, può modificare solo certi campi
      if (user.ruoli && user.ruoli.includes('caposquadra') && lavoroEsistente.caposquadraId === user.id) {
        const allowedFields = ['stato', 'note', 'sospensioneCausa', 'sospensioneIl'];
        const updatesFiltered = {};
        Object.keys(updates).forEach(key => {
          if (allowedFields.includes(key)) {
            updatesFiltered[key] = updates[key];
          }
        });
        updates = updatesFiltered;
        
        if (Object.keys(updates).length === 0) {
          throw new Error('Non hai i permessi per modificare questi campi');
        }
      } else if (user.ruoli && user.ruoli.includes('operaio') && lavoroEsistente.operaioId === user.id && !lavoroEsistente.caposquadraId) {
        const allowedFields = ['stato', 'note', 'sospensioneCausa', 'sospensioneIl'];
        const updatesFiltered = {};
        Object.keys(updates).forEach(key => {
          if (allowedFields.includes(key)) {
            updatesFiltered[key] = updates[key];
          }
        });
        updates = updatesFiltered;
        if (Object.keys(updates).length === 0) {
          throw new Error('Non hai i permessi per modificare questi campi');
        }
      } else {
        throw new Error('Non hai i permessi per modificare questo lavoro');
      }
    }
    
    // Aggiorna con nuovi dati
    lavoroEsistente.update(updates);
    
    // Valida
    const validation = lavoroEsistente.validate();
    if (!validation.valid) {
      throw new Error(`Validazione fallita: ${validation.errors.join(', ')}`);
    }
    
    // Salva
    await updateDocument(COLLECTION_NAME, lavoroId, lavoroEsistente.toFirestore(), tenantId);
  } catch (error) {
    console.error('Errore aggiornamento lavoro:', error);
    throw new Error(`Errore aggiornamento lavoro: ${error.message}`);
  }
}

/**
 * Elimina un lavoro e i dati collegati (ore, zone, comunicazioni, diario, crop, …).
 * Blocca se esistono lavori di ripresa figlie. La conferma con conteggi è in UI.
 * @param {string} lavoroId
 * @param {{ tenantId?: string, lavoro?: Object, lavoriList?: Array }} [options]
 * @returns {Promise<{ counts: Record<string, number> }>}
 */
export async function deleteLavoro(lavoroId, options = {}) {
  try {
    return await deleteLavoroCascade(lavoroId, options);
  } catch (error) {
    console.error('Errore eliminazione lavoro:', error);
    throw error;
  }
}

/**
 * Ottieni numero lavori per caposquadra
 * @param {string} caposquadraId - ID caposquadra
 * @param {string} stato - Filtra per stato (opzionale)
 * @returns {Promise<number>} Numero lavori
 */
export async function getNumeroLavoriCaposquadra(caposquadraId, stato = null) {
  try {
    const lavori = await getLavoriByCaposquadra(caposquadraId, { stato });
    return lavori.length;
  } catch (error) {
    console.error('Errore conteggio lavori:', error);
    return 0;
  }
}

/**
 * True se l'utente può sospendere questo lavoro (stessi ruoli di updateLavoro).
 * @param {{ id?: string, uid?: string, ruoli?: string[] }|null|undefined} user
 * @param {{ caposquadraId?: string|null, operaioId?: string|null }} lavoro
 * @returns {boolean}
 */
function puoSospendereLavoro(user, lavoro) {
  const ruoli = user?.ruoli || [];
  const userId = user?.id || user?.uid;
  if (!userId) return false;
  if (ruoli.includes('manager') || ruoli.includes('amministratore')) return true;
  if (ruoli.includes('caposquadra') && lavoro.caposquadraId === userId && !lavoro.operaioId) return true;
  if (ruoli.includes('operaio') && lavoro.operaioId === userId && !lavoro.caposquadraId) return true;
  return false;
}

/**
 * Sospende un lavoro assegnato, in corso o attivo.
 * Patch parziale (stato, sospensioneCausa, sospensioneIl, aggiornatoIl):
 * non riscrive il documento e non tocca i campi standby assenza.
 * Stati: assegnato | in_corso | attivo (come il Caposquadra). `attivo` è
 * ammesso qui; il Capo continua a scrivere da solo via updateDoc.
 * @param {string} lavoroId
 * @param {string} [causa] Testo già pronto (es. "Maltempo" o "Altro: …")
 * @param {{ tenantId?: string, userData?: Object, lavoriList?: Array, superficieGiaSvoltaHa?: number|string, superficieLavoroHa?: number }} [options]
 */
export async function sospendiLavoro(lavoroId, causa = '', options = {}) {
  const tenantId = options.tenantId ?? getCurrentTenantId();
  if (!tenantId) throw new Error('Nessun tenant corrente disponibile');

  const lavoro = await getDocumentData(COLLECTION_NAME, lavoroId, tenantId);
  if (!lavoro) throw new Error('Lavoro non trovato');
  if (!isLavoroStatoSospendibile(lavoro.stato)) {
    throw new Error('Solo lavori assegnati, in corso o attivi possono essere sospesi');
  }
  const user = options.userData ?? getCurrentUserData();
  if (!puoSospendereLavoro(user, lavoro)) {
    throw new Error('Non hai i permessi per sospendere questo lavoro');
  }

  let progresso = null;
  if (options.superficieGiaSvoltaHa != null && String(options.superficieGiaSvoltaHa).trim() !== '') {
    let superficieLavoro = Number(options.superficieLavoroHa);
    if (!(superficieLavoro > 0)) {
      superficieLavoro = Number(lavoro.superficie) || Number(lavoro.superficieHa) || 0;
    }
    if (!(superficieLavoro > 0) && lavoro.terrenoId) {
      try {
        const { getTerreno } = await import('./terreni-service.js');
        const terreno = await getTerreno(lavoro.terrenoId);
        superficieLavoro = Number(terreno && terreno.superficie) || 0;
      } catch (terrErr) {
        console.warn('[lavori-service] Superficie terreno per sospensione:', terrErr && terrErr.message);
      }
    }
    const checkSup = validateSuperficieGiaSvolta(options.superficieGiaSvoltaHa, superficieLavoro);
    if (!checkSup.ok) throw new Error(checkSup.error);
    if (!checkSup.vuoto && checkSup.ettari > 0) {
      progresso = progressoDaSuperficieSvolta(checkSup.ettari, superficieLavoro);
    }
  }

  const built = buildSospendiLavoroPatch(causa, new Date(), lavoro.stato, progresso);
  if (!built.ok) throw new Error(built.error);

  await updateDocument(COLLECTION_NAME, lavoroId, {
    ...built.patch,
    sospensioneIl: serverTimestamp(),
    aggiornatoIl: serverTimestamp()
  }, tenantId);

  if (lavoro.macchinaId || lavoro.attrezzoId) {
    try {
      const { liberaMacchineDaLavoro } = await import('./lavoro-macchine-lifecycle.js');
      await liberaMacchineDaLavoro(
        { id: lavoroId, macchinaId: lavoro.macchinaId, attrezzoId: lavoro.attrezzoId },
        { tenantId, lavoriList: options.lavoriList }
      );
    } catch (liberaErr) {
      console.warn('[lavori-service] Liberazione macchine dopo sospensione:', liberaErr);
    }
  }
}

/**
 * Estrae l'id documento lavori da stringa, DocumentReference Firestore o path completo.
 * @param {unknown} ref
 * @returns {string|null}
 */
export function normalizeLavoroFirestoreId(ref) {
  if (ref == null || ref === '') return null;
  if (typeof ref === 'object') {
    if (typeof ref.id === 'string' && ref.id.trim()) return ref.id.trim();
    if (typeof ref.path === 'string' && ref.path.trim()) {
      const parts = ref.path.split('/').filter(Boolean);
      return parts.length ? parts[parts.length - 1] : null;
    }
  }
  const raw = String(ref).trim();
  if (!raw) return null;
  if (raw.includes('/')) {
    const parts = raw.split('/').filter(Boolean);
    return parts.length ? parts[parts.length - 1] : null;
  }
  return raw;
}

/**
 * Trova il lavoro sospeso origine collegato a una ripresa (lookup diretto + fallback radice/lista).
 * @param {{ ripresaDaLavoroId?: unknown, lavoroRadiceId?: unknown, terrenoId?: string, operaioId?: string, caposquadraId?: string }} ripresa
 * @param {Map<string, Record<string, unknown>>} byId
 * @returns {{ id: string, data: Record<string, unknown> }|null}
 */
export function resolveOrigineSospesoForRipresa(ripresa, byId) {
  if (!ripresa || !byId || byId.size === 0) return null;

  const candidates = [
    normalizeLavoroFirestoreId(ripresa.ripresaDaLavoroId),
    normalizeLavoroFirestoreId(ripresa.lavoroRadiceId)
  ].filter(Boolean);

  for (const id of candidates) {
    const lav = byId.get(String(id));
    if (lav && lav.stato === 'sospeso' && !lav.ripresaDaLavoroId) {
      return { id: String(id), data: lav };
    }
  }

  for (const id of candidates) {
    const lav = byId.get(String(id));
    if (lav) return { id: String(id), data: lav };
  }

  for (const [id, lav] of byId.entries()) {
    if (lav.stato !== 'sospeso' || lav.ripresaDaLavoroId) continue;
    if (ripresa.terrenoId && lav.terrenoId !== ripresa.terrenoId) continue;
    const stessoOperaio = ripresa.operaioId && lav.operaioId === ripresa.operaioId;
    const stessoCapo = ripresa.caposquadraId && lav.caposquadraId === ripresa.caposquadraId;
    if (!stessoOperaio && !stessoCapo) continue;
    const radiceRipresa = normalizeLavoroFirestoreId(ripresa.lavoroRadiceId);
    const radiceSosp = normalizeLavoroFirestoreId(lav.lavoroRadiceId) || id;
    if (radiceRipresa && radiceSosp !== radiceRipresa && id !== radiceRipresa) continue;
    const nomeRipresa = String(ripresa.nome || '').replace(/\s*\(ripresa\)\s*$/i, '').trim().toLowerCase();
    const nomeSosp = String(lav.nome || '').trim().toLowerCase();
    if (nomeRipresa && nomeSosp && nomeRipresa !== nomeSosp) continue;
    return { id, data: lav };
  }

  return null;
}

/**
 * True se, completata la ripresa al 100%, va chiuso anche il lavoro sospeso di origine.
 * @param {{ ripresaDaLavoroId?: string|null, completamentoParziale?: boolean }} ripresaLavoro
 * @param {string} [origineStato]
 * @param {{ isParziale?: boolean }} [options]
 * @returns {boolean}
 */
export function shouldCompletaLavoroSospesoOrigineDaRipresa(ripresaLavoro, origineStato, options = {}) {
  const hasLink = Boolean(
    ripresaLavoro?.ripresaDaLavoroId ||
    options.origineId ||
    normalizeLavoroFirestoreId(ripresaLavoro?.ripresaDaLavoroId)
  );
  if (!hasLink) return false;
  const origine = origineStato || '';
  if (origine === 'completato' || origine === 'completato_da_approvare' || origine === 'annullato') {
    return false;
  }
  if (origine !== 'sospeso') return false;

  if (options.isParziale === true) return false;
  if (options.isParziale === false) return true;

  const ripresaStato = options.ripresaStato || ripresaLavoro.stato || '';
  if (ripresaStato === 'completato') return true;

  if (ripresaLavoro.completamentoParziale === true) return false;
  return true;
}

/**
 * Chiude il lavoro sospeso originale quando la ripresa collegata è completata al 100%.
 * @param {{ id?: string, ripresaDaLavoroId?: string|null, completamentoParziale?: boolean, superficieTotaleLavorata?: number, percentualeCompletamento?: number }} ripresaLavoro
 * @param {Object} [options]
 * @param {string} [options.tenantId]
 * @param {boolean} [options.isParziale]
 * @param {Date} [options.completatoIl]
 * @returns {Promise<{ updated: boolean, origineId?: string, reason?: string }>}
 */
export async function completaLavoroSospesoOrigineDaRipresa(ripresaLavoro, options = {}) {
  const tenantId = options.tenantId ?? getCurrentTenantId();
  let origineId = normalizeLavoroFirestoreId(ripresaLavoro?.ripresaDaLavoroId)
    ?? normalizeLavoroFirestoreId(options.origineId);
  if (!origineId && tenantId) {
    try {
      const docs = await getCollectionData(COLLECTION_NAME, { tenantId });
      const byId = new Map((Array.isArray(docs) ? docs : []).map((row) => [String(row.id), row]));
      const resolved = resolveOrigineSospesoForRipresa(ripresaLavoro, byId);
      if (resolved && resolved.id) origineId = String(resolved.id);
    } catch (resolveErr) {
      console.warn('[lavori-service] ricerca origine ripresa:', resolveErr && resolveErr.message);
    }
  }
  if (!tenantId || !origineId) {
    return { updated: false, reason: 'no_ripresa_link' };
  }

  let origineData = options.origineSnapshot || null;
  if (!origineData || origineData.stato == null) {
    origineData = await getDocumentData(COLLECTION_NAME, origineId, tenantId);
  }
  if (!origineData) {
    return {
      updated: false,
      reason: 'origine_not_found',
      origineId,
      ripresaId: ripresaLavoro?.id || null,
      ripresaDaLavoroIdRaw: ripresaLavoro?.ripresaDaLavoroId ?? null
    };
  }

  if (!shouldCompletaLavoroSospesoOrigineDaRipresa(ripresaLavoro, origineData.stato, options)) {
    return {
      updated: false,
      reason: 'origine_non_eligible',
      origineId,
      origineStato: origineData.stato || null
    };
  }

  const ripresaId = ripresaLavoro.id ? String(ripresaLavoro.id) : '';
  const noteExtra = 'Chiuso automaticamente al completamento della ripresa.';
  const note = [origineData.note, noteExtra].filter(Boolean).join(' ').trim();

  let superficieTotaleOrigine = numeroHa(origineData.superficie) || numeroHa(origineData.superficieHa) || 0;
  if (!(superficieTotaleOrigine > 0) && origineData.terrenoId) {
    try {
      const { getTerreno } = await import('./terreni-service.js');
      const terreno = await getTerreno(origineData.terrenoId);
      superficieTotaleOrigine = numeroHa(terreno && terreno.superficie) || 0;
    } catch (terrErr) {
      console.warn('[lavori-service] Superficie terreno per chiusura origine:', terrErr && terrErr.message);
    }
  }
  const snapshotGiaSalvato = origineData.superficieEseguitaPrimaRipresa;
  const superficieEseguitaPrimaRipresa = snapshotGiaSalvato != null && snapshotGiaSalvato !== ''
    ? (numeroHa(snapshotGiaSalvato) || 0)
    : superficieEseguitaPrimaRipresaDaOrigine(origineData, superficieTotaleOrigine);

  const updates = {
    stato: 'completato',
    percentualeCompletamento: 100,
    superficieRimanente: 0,
    completamentoParziale: false,
    completatoTramiteRipresaId: ripresaId || null,
    superficieEseguitaPrimaRipresa,
    completatoIl: options.completatoIl ?? serverTimestamp(),
    aggiornatoIl: serverTimestamp(),
    note
  };
  if (options.db) {
    const origineRef = doc(options.db, 'tenants', tenantId, COLLECTION_NAME, origineId);
    await updateDoc(origineRef, updates);
  } else {
    await updateDocument(COLLECTION_NAME, origineId, updates, tenantId);
  }

  let scaricoMagazzino = null;
  try {
    const { scaricaMagazzinoSeTrattamentoChiuso } = await import('./lavoro-trattamento-scarico-chiusura.js');
    scaricoMagazzino = await scaricaMagazzinoSeTrattamentoChiuso(
      {
        ...origineData,
        id: origineId,
        stato: 'completato',
        completatoTramiteRipresaId: ripresaId || null,
        superficieEseguitaPrimaRipresa,
        superficieTotaleLavorata: origineData.superficieTotaleLavorata,
        percentualeCompletamento: origineData.percentualeCompletamento,
        superficieRimanente: origineData.superficieRimanente
      },
      { lavoroId: origineId }
    );
  } catch (scaricoErr) {
    console.warn('[lavori-service] Scarico magazzino trattamento origine:', scaricoErr && scaricoErr.message);
    scaricoMagazzino = {
      eseguito: false,
      skipped: true,
      motivo: 'errore-scrittura',
      errore: scaricoErr && scaricoErr.message
    };
  }

  let origineAggiornata = null;
  try {
    origineAggiornata = await getDocumentData(COLLECTION_NAME, origineId, tenantId);
    if (origineAggiornata) origineAggiornata = { id: origineId, ...origineAggiornata };
  } catch (readErr) {
    console.warn('[lavori-service] Rilettura origine dopo chiusura:', readErr && readErr.message);
    origineAggiornata = {
      ...origineData,
      id: origineId,
      ...updates
    };
  }

  return { updated: true, origineId, scaricoMagazzino, origineAggiornata };
}

const STATI_ORIGINE_GIA_CHIUSA = new Set(['completato', 'completato_da_approvare', 'annullato']);

function origineGiaChiusa(stato) {
  return STATI_ORIGINE_GIA_CHIUSA.has(String(stato || ''));
}

/** Un'origine già chiusa è allineata: il repair non deve avvisare. */
function repairSkipDaAvvisare(res) {
  if (!res || res.updated || !res.reason) return false;
  if (res.reason === 'origine_non_eligible' && origineGiaChiusa(res.origineStato)) return false;
  return true;
}

/**
 * Ripara lavori sospesi il cui lavoro di ripresa risulta già completato (allineamento retroattivo).
 * Se l'origine è già nell'elenco e chiusa, non richiama la chiusura.
 * @param {Array<{ id: string, stato?: string, ripresaDaLavoroId?: string|null }>} lavoriList
 * @param {string} tenantId
 * @returns {Promise<{ repairedIds: string[], aggiornati: boolean, incoerenze: Array<object> }>}
 */
function lavoroListaSembraRipresa(lav) {
  if (!lav) return false;
  if (lav.ripresaDaLavoroId) return true;
  if (lav.lavoroRadiceId) return true;
  if (Number(lav.superficieRipresaHa) > 0) return true;
  return /\(ripresa\)\s*$/i.test(String(lav.nome || ''));
}

function idsProdottiMiscelaLista(lavoro) {
  const prodotti = lavoro && lavoro.miscelaPrevista && lavoro.miscelaPrevista.prodotti;
  return (Array.isArray(prodotti) ? prodotti : [])
    .map((riga) => (riga && riga.prodottoId ? String(riga.prodottoId).trim() : ''))
    .filter(Boolean);
}

function idsMovimentiLista(lavoro) {
  const daCampo = (campo) => (Array.isArray(campo) ? campo.filter(Boolean).map(String) : []);
  return [
    ...daCampo(lavoro && lavoro.magazzinoMovimentoIds),
    ...daCampo(lavoro && lavoro.movimentiMagazzinoIds)
  ];
}

function movimentiListaCoerenti(lavoro) {
  const attesi = idsProdottiMiscelaLista(lavoro);
  if (!attesi.length) return true;
  const ids = idsMovimentiLista(lavoro);
  if (ids.length < attesi.length) return false;
  return attesi.every((pid) => ids.some((id) => id.includes(pid)));
}

function marcatoreChiusuraAperto(lavoro) {
  return String((lavoro && lavoro.chiusuraMagazzino) || '') === 'in_corso';
}

function padreRichiedeScaricoLista(padre) {
  if (!padre) return false;
  if (!idsProdottiMiscelaLista(padre).length) return false;
  const eseguita = Number(
    padre.superficieEseguitaPrimaRipresa != null
      ? padre.superficieEseguitaPrimaRipresa
      : padre.superficieTotaleLavorata
  );
  return Number.isFinite(eseguita) ? eseguita > 0 : true;
}

function catenaRipresaGiaCoerente(rip, padre) {
  if (!padre || String(padre.stato || '') !== 'completato') return false;
  if (marcatoreChiusuraAperto(rip) || marcatoreChiusuraAperto(padre)) return false;
  if (!movimentiListaCoerenti(rip)) return false;
  if (padreRichiedeScaricoLista(padre) && !movimentiListaCoerenti(padre)) return false;
  return true;
}

export async function repairSospesiConRipresaGiaCompletata(lavoriList, tenantId, db = null) {
  if (!tenantId || !Array.isArray(lavoriList) || lavoriList.length === 0) {
    return { repairedIds: [], aggiornati: false, incoerenze: [] };
  }
  if (!provaLockRepair(tenantId)) {
    return { repairedIds: [], aggiornati: false, incoerenze: [], skipped: true };
  }
  const byId = new Map(lavoriList.map((l) => [String(l.id), l]));
  const repaired = [];
  const incoerenze = [];
  let aggiornati = false;
  try {
    const { chiudiLavoroEScaricaMagazzino, scaricaMagazzinoSeTrattamentoChiuso } = await import('./lavoro-trattamento-scarico-chiusura.js');

    for (const lav of lavoriList) {
      if (!marcatoreChiusuraAperto(lav) || lavoroListaSembraRipresa(lav)) continue;
      if (lav.stato !== 'completato' && lav.stato !== 'completato_da_approvare') continue;
      try {
        const chiusura = await chiudiLavoroEScaricaMagazzino(lav.id, {
          origine: 'repair-marcatore',
          tenantId,
          db,
          isParziale: false,
          lavoroSnapshot: lav
        });
        if (chiusura && chiusura.esitoScarico && chiusura.esitoScarico.eseguito) aggiornati = true;
      } catch (marcErr) {
        console.warn('[lavori-service] repair marcatore chiusura:', marcErr && marcErr.message);
      }
    }

    for (const lav of lavoriList) {
      if (lav.stato !== 'completato' || !lavoroListaSembraRipresa(lav)) continue;

      const origineResolved = resolveOrigineSospesoForRipresa(lav, byId);
      const padre = origineResolved && origineResolved.data ? origineResolved.data : null;
      if (catenaRipresaGiaCoerente(lav, padre)) {
        continue;
      }

      if (origineResolved && padre && origineGiaChiusa(padre.stato)) {
        try {
          const scaricoRipresa = await scaricaMagazzinoSeTrattamentoChiuso({ ...lav, id: lav.id }, { lavoroId: lav.id });
          const scaricoPadre = await scaricaMagazzinoSeTrattamentoChiuso(
            { ...padre, id: origineResolved.id },
            { lavoroId: origineResolved.id }
          );
          if ((scaricoRipresa && scaricoRipresa.eseguito) || (scaricoPadre && scaricoPadre.eseguito)) {
            aggiornati = true;
          }
          if (scaricoPadre && scaricoPadre.motivo === 'scarico-parziale') {
            incoerenze.push({
              ripresaId: lav.id,
              origineId: origineResolved.id,
              motivo: 'scarico-padre-incompleto',
              prodottiMancanti: scaricoPadre.prodottiMancanti || []
            });
          }
          if (!marcatoreChiusuraAperto({ chiusuraMagazzino: lav.chiusuraMagazzino })
            && scaricoRipresa && scaricoRipresa.motivo !== 'scarico-parziale'
            && scaricoPadre && scaricoPadre.motivo !== 'scarico-parziale') {
            try {
              await updateDocument(COLLECTION_NAME, lav.id, { chiusuraMagazzino: null }, tenantId);
              await updateDocument(COLLECTION_NAME, origineResolved.id, { chiusuraMagazzino: null }, tenantId);
            } catch (puliziaErr) {
              console.warn('[lavori-service] pulizia marcatore repair:', puliziaErr && puliziaErr.message);
            }
          } else if (marcatoreChiusuraAperto(lav) || marcatoreChiusuraAperto(padre)) {
            const ripresaOk = scaricoRipresa && scaricoRipresa.motivo !== 'scarico-parziale' && scaricoRipresa.motivo !== 'errore-scrittura';
            const padreOk = scaricoPadre && scaricoPadre.motivo !== 'scarico-parziale' && scaricoPadre.motivo !== 'errore-scrittura';
            if (ripresaOk && padreOk) {
              try {
                await updateDocument(COLLECTION_NAME, lav.id, { chiusuraMagazzino: null }, tenantId);
                await updateDocument(COLLECTION_NAME, origineResolved.id, { chiusuraMagazzino: null }, tenantId);
                lav.chiusuraMagazzino = null;
                padre.chiusuraMagazzino = null;
              } catch (puliziaErr) {
                console.warn('[lavori-service] pulizia marcatore repair:', puliziaErr && puliziaErr.message);
              }
            }
          }
        } catch (scaricoGiaChiusoErr) {
          console.warn('[lavori-service] repair scarico catena già chiusa:', scaricoGiaChiusoErr && scaricoGiaChiusoErr.message);
          incoerenze.push({
            ripresaId: lav.id,
            origineId: origineResolved.id,
            motivo: 'errore-scarico-padre'
          });
        }
        continue;
      }
      const chiusura = await chiudiLavoroEScaricaMagazzino(lav.id, {
        origine: 'repair-lista',
        tenantId,
        db,
        isParziale: false,
        lavoroSnapshot: lav
      });
      const res = chiusura && chiusura.chiusuraOrigine
        ? chiusura.chiusuraOrigine
        : { updated: false, reason: 'origine_non_eligible', origineStato: origineResolved?.data?.stato || null };
      if (res.updated && res.origineId) {
        repaired.push(res.origineId);
        aggiornati = true;
        const origine = byId.get(String(res.origineId));
        if (origine) {
          applicaChiusuraPadreInLista(origine, res.origineAggiornata || {
            stato: 'completato',
            percentualeCompletamento: 100,
            superficieRimanente: 0,
            completatoTramiteRipresaId: lav.id
          });
        }
        if (res.scaricoMagazzino && res.scaricoMagazzino.motivo === 'scarico-parziale') {
          incoerenze.push({
            ripresaId: lav.id,
            origineId: res.origineId,
            motivo: 'scarico-padre-incompleto',
            prodottiMancanti: res.scaricoMagazzino.prodottiMancanti || []
          });
        }
      } else if (repairSkipDaAvvisare(res)) {
        console.warn('[lavori-service] repair ripresa→origine skip:', lav.id, res);
        incoerenze.push({
          ripresaId: lav.id,
          origineId: (res && res.origineId) || (origineResolved && origineResolved.id) || null,
          motivo: (res && res.reason) || 'origine_non_allineata'
        });
      }
    }
    return { repairedIds: repaired, aggiornati: aggiornati || repaired.length > 0, incoerenze };
  } finally {
    rilasciaLockRepair(tenantId);
  }
}

/**
 * Crea un nuovo lavoro di ripresa collegato a un lavoro sospeso (solo manager/amministratore).
 * @param {string} lavoroSospesoId
 * @param {Object} [options]
 * @param {string} [options.tenantId] - Override tenant (es. pagine standalone)
 * @param {Object} [options.userData] - Override profilo utente (se getCurrentUserData() non è sincronizzato)
 * @param {Date|string} [options.dataInizio] - Data inizio del nuovo lavoro (default: oggi)
 * @returns {Promise<string>} ID nuovo lavoro
 */
export async function creaLavoroRipresa(lavoroSospesoId, options = {}) {
  const tenantId = options.tenantId ?? getCurrentTenantId();
  if (!tenantId) throw new Error('Nessun tenant corrente disponibile');
  const user = options.userData ?? getCurrentUserData();
  if (!user || (!user.ruoli?.includes('manager') && !user.ruoli?.includes('amministratore'))) {
    throw new Error('Solo manager o amministratore possono creare il lavoro di ripresa');
  }
  const creatoDaId = user.id || user.uid;
  if (!creatoDaId) {
    throw new Error('Utente senza id: impossibile registrare chi ha creato il lavoro');
  }
  const prev = await getLavoro(lavoroSospesoId);
  if (!prev) throw new Error('Lavoro non trovato');
  if (prev.stato !== 'sospeso') {
    throw new Error('Il lavoro deve essere in stato sospeso per creare una ripresa');
  }
  if (prev.ripresaDaLavoroId) {
    throw new Error('Usa il lavoro originale sospeso, non un lavoro di ripresa');
  }
  const padreId = normalizeLavoroFirestoreId(lavoroSospesoId) || lavoroSospesoId;
  const lavoriTenant = await getCollectionData(COLLECTION_NAME, { tenantId });
  const padriConRipresa = mappaPadriConRipresa(lavoriTenant);
  if (padriConRipresa.has(String(padreId)) || padriConRipresa.has(String(lavoroSospesoId))) {
    throw new Error('Esiste già un lavoro di ripresa collegato a questo lavoro');
  }
  if (prev.macchinaId || prev.attrezzoId) {
    const { liberaMacchineDaLavoro } = await import('./lavoro-macchine-lifecycle.js');
    await liberaMacchineDaLavoro(
      { id: lavoroSospesoId, macchinaId: prev.macchinaId, attrezzoId: prev.attrezzoId },
      { tenantId }
    );
  }
  const radiceId = prev.lavoroRadiceId || lavoroSospesoId;
  const nomeBase = (prev.nome || 'Lavoro').replace(/\s*\(ripresa\)\s*$/i, '').trim();
  const noteRipresa = costruisciNoteRipresa({ ...prev, id: lavoroSospesoId });

  let dataInizioRipresa = options.dataInizio != null ? options.dataInizio : new Date();
  if (typeof dataInizioRipresa === 'string') {
    const s = dataInizioRipresa.trim();
    dataInizioRipresa = new Date(s.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T12:00:00` : s);
  }
  if (!(dataInizioRipresa instanceof Date) || isNaN(dataInizioRipresa.getTime())) {
    throw new Error('Data inizio non valida');
  }

  const isAutonomoRipresa = Boolean(prev.operaioId && !prev.caposquadraId);

  const { getTerreno } = await import('./terreni-service.js');
  const terreno = await getTerreno(prev.terrenoId);
  if (!terreno) throw new Error('Terreno non trovato');
  if (!prev.caposquadraId && !prev.operaioId) {
    throw new Error('Il lavoro sospeso non ha un caposquadra o operaio assegnato');
  }

  const piano = pianoSuperficieRipresa(prev, terreno);
  const miscelaRipresa = prev.miscelaPrevista
    ? miscelaPrevistaPerRipresa(prev.miscelaPrevista, piano)
    : null;

  const nuovo = new Lavoro({
    nome: `${nomeBase || 'Lavoro'} (ripresa)`,
    terrenoId: prev.terrenoId,
    caposquadraId: isAutonomoRipresa ? null : prev.caposquadraId,
    operaioId: prev.operaioId,
    tipoLavoro: prev.tipoLavoro,
    tipoLavoroId: prev.tipoLavoroId,
    dataInizio: dataInizioRipresa,
    durataPrevista: prev.durataPrevista != null ? prev.durataPrevista : 1,
    stato: 'assegnato',
    note: noteRipresa,
    clienteId: prev.clienteId || (terreno && terreno.clienteId) || null,
    preventivoId: prev.preventivoId,
    pianificazioneId: prev.pianificazioneId,
    macchinaId: prev.macchinaId,
    attrezzoId: prev.attrezzoId,
    operatoreMacchinaId: (prev.macchinaId || prev.attrezzoId)
      ? (prev.operatoreMacchinaId || (isAutonomoRipresa ? prev.operaioId : null) || null)
      : null,
    ripresaDaLavoroId: normalizeLavoroFirestoreId(lavoroSospesoId) || lavoroSospesoId,
    lavoroRadiceId: normalizeLavoroFirestoreId(radiceId) || radiceId,
    creatoDa: creatoDaId,
    miscelaPrevista: miscelaRipresa,
    superficieRimanente: piano.superficieRimanente,
    superficieRipresaHa: piano.superficieRimanente
  });
  const validation = nuovo.validate();
  if (!validation.valid) {
    throw new Error(`Validazione fallita: ${validation.errors.join(', ')}`);
  }
  const lavoroId = await createDocument(COLLECTION_NAME, nuovo.toFirestore(), tenantId);
  return lavoroId;
}

function numeroHa(valore) {
  const n = Number(valore);
  return Number.isFinite(n) ? n : null;
}

/**
 * Superficie già svolta sul padre prima di chiuderlo per ripresa.
 * Snapshot immutabile: ettari lavorati se > 0; altrimenti percentuale pre-chiusura
 * tra 0 e 100 esclusi, proporzionale alla superficie del lavoro; altrimenti 0.
 * @param {object} origine
 * @param {number} superficieTotale
 * @returns {number}
 */
export function superficieEseguitaPrimaRipresaDaOrigine(origine, superficieTotale) {
  if (!origine || typeof origine !== 'object') return 0;
  const gia = numeroHa(origine.superficieEseguitaPrimaRipresa);
  if (gia != null) return gia > 0 ? gia : 0;
  const lavorata = numeroHa(origine.superficieTotaleLavorata);
  if (lavorata != null && lavorata > 0) return lavorata;
  const daZone = superficieDaZoneOrigine(origine);
  if (daZone > 0) return daZone;
  const perc = numeroHa(origine.percentualeCompletamento);
  const tot = numeroHa(superficieTotale)
    || numeroHa(origine.superficie)
    || numeroHa(origine.superficieHa)
    || 0;
  if (perc != null && perc > 0 && perc < 100 && tot > 0) {
    return tot * perc / 100;
  }
  return 0;
}

function superficieDaZoneOrigine(origine) {
  const zone = origine && (origine.zone || origine.zoneLavorate);
  if (!Array.isArray(zone) || !zone.length) return 0;
  let somma = 0;
  zone.forEach((zona) => {
    const ha = numeroHa(zona && (zona.superficieHa != null ? zona.superficieHa : zona.superficie));
    if (ha != null && ha > 0) somma += ha;
  });
  return somma;
}

/**
 * Copia sulla riga in lista i campi di chiusura del padre, così lo stato passa
 * subito a Completato senza ricaricare la pagina.
 * @param {object|null|undefined} origineInLista
 * @param {object|null|undefined} origineAggiornata
 */
export function applicaChiusuraPadreInLista(origineInLista, origineAggiornata) {
  if (!origineInLista || !origineAggiornata) return origineInLista;
  const campi = [
    'stato',
    'percentualeCompletamento',
    'superficieTotaleLavorata',
    'superficieRimanente',
    'superficieEseguitaPrimaRipresa',
    'completatoTramiteRipresaId',
    'completamentoParziale',
    'note',
    'completatoIl',
    'magazzinoMovimentoIds'
  ];
  campi.forEach((campo) => {
    if (origineAggiornata[campo] !== undefined) origineInLista[campo] = origineAggiornata[campo];
  });
  return origineInLista;
}

/**
 * Quota di superficie e miscela da assegnare alla ripresa.
 * Padre sospeso a 0% (nessuna superficie lavorata) → 100% sulla ripresa.
 * @param {object} lavoroOrigine
 * @param {{ superficie?: number }|null} terreno
 */
export function pianoSuperficieRipresa(lavoroOrigine, terreno) {
  const totale = numeroHa(terreno && terreno.superficie)
    || numeroHa(lavoroOrigine && lavoroOrigine.superficie)
    || numeroHa(lavoroOrigine && lavoroOrigine.superficieHa)
    || 0;
  const lavorata = numeroHa(lavoroOrigine && lavoroOrigine.superficieTotaleLavorata) || 0;
  const perc = numeroHa(lavoroOrigine && lavoroOrigine.percentualeCompletamento) || 0;
  const rimanenteSalvata = numeroHa(lavoroOrigine && lavoroOrigine.superficieRimanente);
  const sospesoAZero = lavorata <= 0 && perc <= 0;

  let superficieRimanente;
  if (sospesoAZero) {
    superficieRimanente = totale > 0 ? totale : (rimanenteSalvata != null && rimanenteSalvata > 0 ? rimanenteSalvata : 0);
  } else if (rimanenteSalvata != null && rimanenteSalvata >= 0 && totale > 0) {
    superficieRimanente = rimanenteSalvata;
  } else if (totale > 0) {
    superficieRimanente = Math.max(0, totale - lavorata);
  } else if (perc > 0 && perc < 100) {
    superficieRimanente = 0;
  } else {
    superficieRimanente = 0;
  }

  const quota = sospesoAZero
    ? 1
    : (totale > 0 ? Math.max(0, Math.min(1, superficieRimanente / totale)) : (perc > 0 ? Math.max(0, (100 - perc) / 100) : 1));

  return {
    superficieTotale: totale,
    superficieLavorata: sospesoAZero ? 0 : lavorata,
    superficieRimanente,
    quota,
    sospesoAZero
  };
}

/**
 * Copia la miscela del padre ricalcolando le quantità sulla superficie residua.
 * Non copia movimenti o flag di scarico già eseguito.
 * @param {object} miscela
 * @param {{ quota: number, superficieRimanente: number, sospesoAZero: boolean }} piano
 */
export function miscelaPrevistaPerRipresa(miscela, piano) {
  if (!miscela || typeof miscela !== 'object') return null;
  const quota = piano && Number.isFinite(piano.quota) ? piano.quota : 1;
  const superficieRimanente = piano && Number.isFinite(piano.superficieRimanente) ? piano.superficieRimanente : 0;
  const prodotti = (Array.isArray(miscela.prodotti) ? miscela.prodotti : []).map((riga) => {
    if (!riga || typeof riga !== 'object') return riga;
    const copia = { ...riga };
    delete copia.magazzinoMovimentoIds;
    delete copia.movimentoId;
    const dose = Number(copia.dosePerEttaro != null ? copia.dosePerEttaro : copia.dosePerHa);
    if (Number.isFinite(dose) && superficieRimanente > 0) {
      copia.quantita = Math.round((dose * superficieRimanente + Number.EPSILON) * 1000) / 1000;
    } else if (copia.quantita != null && Number.isFinite(Number(copia.quantita))) {
      copia.quantita = Math.round((Number(copia.quantita) * quota + Number.EPSILON) * 1000) / 1000;
    }
    return copia;
  });
  const out = { ...miscela, prodotti };
  delete out.magazzinoMovimentoIds;
  delete out.movimentiMagazzinoIds;
  return out;
}

// Export default
export default {
  getAllLavori,
  getLavoro,
  getLavoriByCaposquadra,
  getLavoriAttivi,
  createLavoro,
  updateLavoro,
  deleteLavoro,
  deleteLavoroCascade,
  countRelatedLavoroData,
  purgeOrphanComunicazioni,
  getNumeroLavoriCaposquadra,
  sospendiLavoro,
  creaLavoroRipresa,
  pianoSuperficieRipresa,
  superficieEseguitaPrimaRipresaDaOrigine,
  quotaEttariRipresa,
  applicaChiusuraPadreInLista,
  miscelaPrevistaPerRipresa,
  normalizeLavoroFirestoreId,
  resolveOrigineSospesoForRipresa,
  shouldCompletaLavoroSospesoOrigineDaRipresa,
  completaLavoroSospesoOrigineDaRipresa,
  repairSospesiConRipresaGiaCompletata
};


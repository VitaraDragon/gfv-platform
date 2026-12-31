/**
 * Trattamenti Vigneto Service - Servizio per gestione trattamenti vigneto
 * Gestisce CRUD trattamenti con calcolo costi e giorni di carenza
 * 
 * @module modules/vigneto/services/trattamenti-vigneto-service
 */

import { 
  getCollectionData,
  getDocumentData,
  createDocument,
  updateDocument,
  deleteDocument,
  dateToTimestamp,
  getDb
} from '../../../core/services/firebase-service.js';
import { getCurrentTenantId } from '../../../core/services/tenant-service.js';
import { TrattamentoVigneto } from '../models/TrattamentoVigneto.js';
import { getVigneto, updateVigneto } from './vigneti-service.js';
import { inferTipoTrattamentoColturaFromTipoLavoroNome } from '../../../core/config/trattamenti-lavoro-defaults.js';
import { costoOreMacchinaAllaData, tariffaMacchinaAllaData } from '../../../core/services/tariffa-macchina.js';

import {
  righeTrattamentoDaMiscela,
  applicaCostiDaAnagrafica,
  righeSenzaCampiVuoti,
  trattamentoHaSoloRigaVuota,
  rigaDelFiltroImpianto,
  arrotonda
} from '../../../shared/js/registro-trattamenti.js';
import { superficieComeScarico } from '../../../shared/js/quantita-come-scarico.js';
import { noteTrattamentoConMiscelaLavoro } from '../../../shared/js/miscela-conferma-operaio.js';
import { creaRecordFitosanitarioDaLavoroConsentito } from '../../../shared/js/modulo-trattamenti-gate.js';
import { macchinePrefillDaLavoro } from '../../../shared/js/trattamenti-form-supporto.js';
import {
  allegaMovimentiLavoroAlleRighe,
  campiLavoroPerRigaRegistro,
  caricaMovimentiUscitaRegistro,
  lavoroAmmessoInVistaEseguita
} from '../../../shared/js/riga-registro-da-lavoro.js';

const SUB_COLLECTION_NAME = 'trattamenti';

/** Anagrafica prodotti per il prezzo. Se il magazzino non risponde, il costo resta vuoto. */
async function caricaAnagraficaProdotti() {
  try {
    const { getAllProdotti } = await import('../../magazzino/services/prodotti-service.js');
    return (await getAllProdotti({ soloAttivi: true })) || [];
  } catch (error) {
    console.warn('[TRATTAMENTI-VIGNETO] anagrafica prodotti non disponibile:', error);
    return [];
  }
}

/**
 * Ottieni path sub-collection trattamenti per un vigneto
 * @param {string} vignetoId - ID vigneto
 * @returns {string} Path sub-collection
 */
function getTrattamentiPath(vignetoId) {
  return `vigneti/${vignetoId}/${SUB_COLLECTION_NAME}`;
}

/**
 * Ottieni tutti i trattamenti di un vigneto
 * @param {string} vignetoId - ID vigneto
 * @param {Object} options - Opzioni di query
 * @param {string} options.orderBy - Campo per ordinamento (default: 'data')
 * @param {string} options.orderDirection - Direzione ordinamento ('asc' | 'desc', default: 'desc')
 * @param {string} options.tipoTrattamento - Filtra per tipo trattamento (opzionale)
 * @param {number} options.anno - Filtra per anno (opzionale)
 * @returns {Promise<Array<TrattamentoVigneto>>} Array di trattamenti
 */
export async function getTrattamenti(vignetoId, options = {}) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }
    
    if (!vignetoId) {
      throw new Error('ID vigneto obbligatorio');
    }
    
    const lavoroIdFiltro = options.lavoroId ? String(options.lavoroId).trim() : '';
    const {
      orderBy = lavoroIdFiltro ? null : 'data',
      orderDirection = 'desc',
      tipoTrattamento = null,
      anno = null
    } = options;

    const collectionPath = getTrattamentiPath(vignetoId);
    const whereFilters = [];

    if (lavoroIdFiltro) {
      whereFilters.push(['lavoroId', '==', lavoroIdFiltro]);
    }

    if (tipoTrattamento) {
      whereFilters.push(['tipoTrattamento', '==', tipoTrattamento]);
    }
    
    if (anno) {
      const inizioAnno = new Date(anno, 0, 1);
      const fineAnno = new Date(anno + 1, 0, 1);
      whereFilters.push(['data', '>=', dateToTimestamp(inizioAnno)]);
      whereFilters.push(['data', '<', dateToTimestamp(fineAnno)]);
    }
    
    const documents = await getCollectionData(collectionPath, {
      tenantId,
      orderBy,
      orderDirection,
      where: whereFilters.length > 0 ? whereFilters : undefined
    });
    
    return documents.map(doc => TrattamentoVigneto.fromData(doc));
  } catch (error) {
    console.error('Errore recupero trattamenti:', error);
    if (error.message.includes('tenant') || error.message.includes('obbligatorio')) {
      throw new Error(`Errore recupero trattamenti: ${error.message}`);
    }
    return [];
  }
}

/**
 * Ottieni un trattamento per ID
 * @param {string} vignetoId - ID vigneto
 * @param {string} trattamentoId - ID trattamento
 * @returns {Promise<TrattamentoVigneto|null>} Trattamento o null se non trovato
 */
export async function getTrattamento(vignetoId, trattamentoId) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }
    
    if (!vignetoId || !trattamentoId) {
      throw new Error('ID vigneto e trattamento obbligatori');
    }
    
    const collectionPath = getTrattamentiPath(vignetoId);
    const data = await getDocumentData(collectionPath, trattamentoId, tenantId);
    
    if (!data) {
      return null;
    }
    
    return TrattamentoVigneto.fromData({ ...data, id: trattamentoId });
  } catch (error) {
    console.error('Errore recupero trattamento:', error);
    throw new Error(`Errore recupero trattamento: ${error.message}`);
  }
}

/**
 * Crea un nuovo trattamento
 * @param {string} vignetoId - ID vigneto
 * @param {Object} trattamentoData - Dati trattamento
 * @returns {Promise<string>} ID trattamento creato
 */
export async function createTrattamento(vignetoId, trattamentoData) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }
    
    if (!vignetoId) {
      throw new Error('ID vigneto obbligatorio');
    }
    
    const vigneto = await getVigneto(vignetoId);
    if (!vigneto) {
      throw new Error('Vigneto non trovato');
    }
    
    const trattamento = new TrattamentoVigneto({
      ...trattamentoData,
      vignetoId
    });
    
    const validation = trattamento.validate();
    if (!validation.valid) {
      throw new Error(`Validazione fallita: ${validation.errors.join(', ')}`);
    }
    
    trattamento.aggiornaCalcoli();
    
    // TODO: Calcola costo manodopera e macchina (da implementare)
    
    if (trattamento.lavoroId) {
      const esistente = await findTrattamentoByLavoroId(trattamento.lavoroId, { terrenoId: vigneto.terrenoId });
      if (esistente && esistente.trattamentoId) {
        await updateTrattamento(vignetoId, esistente.trattamentoId, trattamentoData);
        return esistente.trattamentoId;
      }
    }

    const collectionPath = getTrattamentiPath(vignetoId);
    const trattamentoId = await createDocument(collectionPath, trattamento.toFirestore(), tenantId);
    
    await aggiornaVignetoDaTrattamento(vignetoId, trattamento);
    
    return trattamentoId;
  } catch (error) {
    console.error('Errore creazione trattamento:', error);
    throw new Error(`Errore creazione trattamento: ${error.message}`);
  }
}

/**
 * Aggiorna un trattamento esistente
 * @param {string} vignetoId - ID vigneto
 * @param {string} trattamentoId - ID trattamento
 * @param {Object} updates - Dati da aggiornare
 * @param {Object} [options]
 * @param {boolean} [options.registraScaricoMagazzino] - Se impostato, sincronizza movimenti uscita in magazzino (modulo attivo)
 * @returns {Promise<void>}
 */
export async function updateTrattamento(vignetoId, trattamentoId, updates, options = {}) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }
    
    if (!vignetoId || !trattamentoId) {
      throw new Error('ID vigneto e trattamento obbligatori');
    }
    
    const trattamentoEsistente = await getTrattamento(vignetoId, trattamentoId);
    if (!trattamentoEsistente) {
      throw new Error('Trattamento non trovato');
    }
    const { assertRegistroImpiantoModificabile } = await import('../../../core/services/storico-guard.js');
    await assertRegistroImpiantoModificabile(trattamentoEsistente, 'vigneti', vignetoId);

    const prevMagazzinoIds = Array.isArray(trattamentoEsistente.magazzinoMovimentoIds)
      ? trattamentoEsistente.magazzinoMovimentoIds.filter(Boolean)
      : [];
    
    trattamentoEsistente.update(updates);
    
    const validation = trattamentoEsistente.validate();
    if (!validation.valid) {
      throw new Error(`Validazione fallita: ${validation.errors.join(', ')}`);
    }
    
    trattamentoEsistente.aggiornaCalcoli();
    
    const collectionPath = getTrattamentiPath(vignetoId);
    await updateDocument(collectionPath, trattamentoId, trattamentoEsistente.toFirestore(), tenantId);
    
    await aggiornaVignetoDaTrattamento(vignetoId, trattamentoEsistente);

    const registraOpt = options.registraScaricoMagazzino;
    if (registraOpt !== undefined) {
      const { syncScarichiMagazzinoTrattamento } = await import('../../magazzino/services/trattamento-scarico-magazzino-service.js');
      const merged = await getTrattamento(vignetoId, trattamentoId);
      const esitoScarico = await syncScarichiMagazzinoTrattamento({
        modulo: 'vigneto',
        colturaId: vignetoId,
        trattamentoId,
        dataTrattamento: merged.data,
        lavoroId: merged.lavoroId || options.lavoroId || null,
        attivitaId: merged.attivitaId,
        prodotti: merged.prodotti,
        registraScaricoMagazzino: !!registraOpt,
        previousMovimentoIds: prevMagazzinoIds,
        categoria: options.categoriaRegistro,
        gatingAttivo: options.gatingAttivo,
        tenant: options.tenant
      });
      if (!esitoScarico.saltato) {
      await updateDocument(
        collectionPath,
        trattamentoId,
        {
          magazzinoMovimentoIds: esitoScarico.movimentoIds.length ? esitoScarico.movimentoIds : [],
          ...(esitoScarico.movimentoIds.length ? { magazzinoScaricoStornatoIl: null } : {})
        },
        tenantId
      );
      }
    }
  } catch (error) {
    console.error('Errore aggiornamento trattamento:', error);
    throw new Error(`Errore aggiornamento trattamento: ${error.message}`);
  }
}

/**
 * Elimina un trattamento
 * @param {string} vignetoId - ID vigneto
 * @param {string} trattamentoId - ID trattamento
 * @returns {Promise<void>}
 */
export async function deleteTrattamento(vignetoId, trattamentoId, opzioni = {}) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }
    
    if (!vignetoId || !trattamentoId) {
      throw new Error('ID vigneto e trattamento obbligatori');
    }

    const existing = await getTrattamento(vignetoId, trattamentoId);
    const { valutaCancellazioneRegistro } = await import('../../../shared/js/registro-trattamenti.js');
    const verdict = valutaCancellazioneRegistro(existing, { exportConfermato: opzioni.exportConfermato === true });
    if (!verdict.consentita) {
      const err = new Error(verdict.messaggio);
      err.code = 'REGISTRO_CONSERVAZIONE';
      throw err;
    }
    const { assertRegistroImpiantoModificabile } = await import('../../../core/services/storico-guard.js');
    await assertRegistroImpiantoModificabile(existing, 'vigneti', vignetoId);

    // Prima le uscite di magazzino: se lo storno fallisce il trattamento resta e l'errore arriva all'utente.
    const idsScarico = existing && Array.isArray(existing.magazzinoMovimentoIds) ? existing.magazzinoMovimentoIds : [];
    if (idsScarico.length) {
      const { rimuoviMovimentiTrattamento } = await import('../../magazzino/services/trattamento-scarico-magazzino-service.js');
      await rimuoviMovimentiTrattamento(idsScarico);
    }
    
    const collectionPath = getTrattamentiPath(vignetoId);
    await deleteDocument(collectionPath, trattamentoId, tenantId);
    
    await ricalcolaSpeseTrattamentiVigneto(vignetoId);
  } catch (error) {
    console.error('Errore eliminazione trattamento:', error);
    throw new Error(`Errore eliminazione trattamento: ${error.message}`);
  }
}

/**
 * Aggiorna vigneto basandosi su un trattamento
 * @param {string} vignetoId - ID vigneto
 * @param {TrattamentoVigneto} trattamento - Trattamento
 * @returns {Promise<void>}
 */
async function aggiornaVignetoDaTrattamento(vignetoId, trattamento) {
  try {
    const trattamenti = await getTrattamenti(vignetoId);
    
    const annoCorrente = new Date().getFullYear();
    const trattamentiAnnoCorrente = trattamenti.filter(t => {
      const dataTrattamento = t.data instanceof Date ? t.data : (t.data?.toDate ? t.data.toDate() : new Date(t.data));
      return dataTrattamento.getFullYear() === annoCorrente;
    });
    
    const speseTrattamentiAnno = trattamentiAnnoCorrente.reduce((sum, t) => sum + (t.costoTotale || 0), 0);
    
    const dataTrattamento = trattamento.data instanceof Date ? trattamento.data : (trattamento.data?.toDate ? trattamento.data.toDate() : new Date(trattamento.data));
    const dataUltimoTrattamento = trattamenti.length > 0 
      ? trattamenti.reduce((latest, t) => {
          const tData = t.data instanceof Date ? t.data : (t.data?.toDate ? t.data.toDate() : new Date(t.data));
          return tData > latest ? tData : latest;
        }, dataTrattamento)
      : dataTrattamento;
    
    await updateVigneto(vignetoId, {
      dataUltimoTrattamento: dateToTimestamp(dataUltimoTrattamento),
      speseTrattamentiAnno: parseFloat(speseTrattamentiAnno.toFixed(2))
    });
  } catch (error) {
    console.error('Errore aggiornamento vigneto da trattamento:', error);
  }
}

/**
 * Ricalcola spese trattamenti vigneto
 * @param {string} vignetoId - ID vigneto
 * @returns {Promise<void>}
 */
async function ricalcolaSpeseTrattamentiVigneto(vignetoId) {
  try {
    const trattamenti = await getTrattamenti(vignetoId);
    const annoCorrente = new Date().getFullYear();
    const trattamentiAnnoCorrente = trattamenti.filter(t => {
      const dataTrattamento = t.data instanceof Date ? t.data : (t.data?.toDate ? t.data.toDate() : new Date(t.data));
      return dataTrattamento.getFullYear() === annoCorrente;
    });
    
    const speseTrattamentiAnno = trattamentiAnnoCorrente.reduce((sum, t) => sum + (t.costoTotale || 0), 0);
    
    await updateVigneto(vignetoId, {
      speseTrattamentiAnno: parseFloat(speseTrattamentiAnno.toFixed(2))
    });
  } catch (error) {
    console.error('Errore ricalcolo spese trattamenti:', error);
  }
}

/**
 * Ottieni prossimi trattamenti programmati (con alert giorni carenza)
 * @param {string} vignetoId - ID vigneto
 * @param {Date} dataVendemmiaPrevista - Data vendemmia prevista (opzionale)
 * @returns {Promise<Array<TrattamentoVigneto>>} Array di trattamenti con alert
 */
export async function getProssimiTrattamenti(vignetoId, dataVendemmiaPrevista = null) {
  try {
    const trattamenti = await getTrattamenti(vignetoId, { orderBy: 'data', orderDirection: 'asc' });
    
    if (!dataVendemmiaPrevista) {
      return trattamenti;
    }
    
    // Filtra trattamenti che potrebbero interferire con vendemmia
    return trattamenti.filter(t => {
      if (t.giorniCarenza && t.dataRaccoltaMinima) {
        return t.isTroppoVicinoAVendemmia(dataVendemmiaPrevista);
      }
      return false;
    });
  } catch (error) {
    console.error('Errore recupero prossimi trattamenti:', error);
    return [];
  }
}

/** Categorie lavoro collegate al modulo Trattamenti (fitosanitari) e concimazioni di campo. */
const CODICI_CATEGORIA_MODULO_TRATTAMENTI_COLTURA = ['trattamenti', 'concimazione'];

/**
 * Codice categoria radice per tipi lavoro che aprono il flusso dati coltura (stesso subcollection `trattamenti`).
 * @param {string} tipoLavoroNome
 * @param {Map<string, string|null>|null} [cache] - nome tipo → 'trattamenti' | 'concimazione' | null
 * @returns {Promise<'trattamenti'|'concimazione'|null>}
 */
export async function getCodiceCategoriaModuloTrattamentiColtura(tipoLavoroNome, cache = null) {
  try {
    if (!tipoLavoroNome) return null;
    if (cache && cache.has(tipoLavoroNome)) return cache.get(tipoLavoroNome);
    const { getTipoLavoroByNome } = await import('../../../core/services/tipi-lavoro-service.js');
    const { getCategoria } = await import('../../../core/services/categorie-service.js');
    const tipo = await getTipoLavoroByNome(tipoLavoroNome);
    if (!tipo || !tipo.categoriaId) {
      if (cache) cache.set(tipoLavoroNome, null);
      return null;
    }
    let cat = await getCategoria(tipo.categoriaId);
    if (!cat) {
      if (cache) cache.set(tipoLavoroNome, null);
      return null;
    }
    if (cat.parentId) {
      cat = await getCategoria(cat.parentId);
      if (!cat) {
        if (cache) cache.set(tipoLavoroNome, null);
        return null;
      }
    }
    const cod = (cat.codice || '').toLowerCase();
    const out = CODICI_CATEGORIA_MODULO_TRATTAMENTI_COLTURA.includes(cod) ? cod : null;
    if (cache) cache.set(tipoLavoroNome, out);
    return out;
  } catch (e) {
    return null;
  }
}

/**
 * Verifica se il tipo lavoro appartiene a una categoria che apre il flusso Trattamenti/Concimazioni (Vigneto/Frutteto)
 * @param {string} tipoLavoroNome - Nome tipo lavoro
 * @param {Map<string, string|null>|null} [cache]
 * @returns {Promise<boolean>}
 */
async function isTipoLavoroCategoriaTrattamenti(tipoLavoroNome, cache = null) {
  const c = await getCodiceCategoriaModuloTrattamentiColtura(tipoLavoroNome, cache);
  return c === 'trattamenti' || c === 'concimazione';
}

/**
 * Indice trattamenti per tutti i vigneti sullo stesso terreno (una lettura per vigneto, in parallelo).
 * @param {string} terrenoId
 */
async function buildIndiceTrattamentiPerTerreno(terrenoId) {
  const { getAllVigneti } = await import('./vigneti-service.js');
  const vignetiTerreno = await getAllVigneti({ terrenoId });
  const byLavoro = new Map();
  const byAttivita = new Map();
  if (!vignetiTerreno.length) return { byLavoro, byAttivita, impiantiIds: [] };
  const lists = await Promise.all(vignetiTerreno.map(v => getTrattamenti(v.id)));
  vignetiTerreno.forEach((v, i) => {
    for (const t of lists[i]) {
      if (t.lavoroId && !byLavoro.has(t.lavoroId)) {
        byLavoro.set(t.lavoroId, { vignetoId: v.id, trattamento: t });
      }
      if (t.attivitaId && !byAttivita.has(t.attivitaId)) {
        byAttivita.set(t.attivitaId, { vignetoId: v.id, trattamento: t });
      }
    }
  });
  return { byLavoro, byAttivita, impiantiIds: vignetiTerreno.map((v) => v.id) };
}

/**
 * Lista lavori e attività (categoria Trattamenti o Concimazione) per un vigneto e anno, con eventuale trattamento collegato.
 * Usata dalla pagina Trattamenti / Concimazioni per mostrare solo righe da Gestione lavori / Diario (Fase 1).
 * @param {string} vignetoId - ID vigneto
 * @param {number} anno - Anno (es. 2026)
 * @param {{ filtroCategoria?: 'trattamenti' | 'concimazione' }} [options] - default: solo fitosanitari (`trattamenti`)
 * @returns {Promise<Array<{source: string, lavoroId?: string, attivitaId?: string, data: Date, lavoroLabel: string, terrenoLabel: string, vignetoId: string, trattamento?: TrattamentoVigneto|null}>>}
 */
export async function getLavoriAttivitaTrattamentiPerVigneto(vignetoId, anno, options = {}) {
  try {
    const filtroCategoria = options.filtroCategoria || 'trattamenti';
    const tenantId = getCurrentTenantId();
    if (!tenantId) return [];
    if (!vignetoId || !anno) return [];

    const vigneto = await getVigneto(vignetoId);
    if (!vigneto || !vigneto.terrenoId) return [];

    const { getTerreno } = await import('../../../core/services/terreni-service.js');
    const { getLavoriByTerreno } = await import('../../../core/services/lavori-service.js');
    const { getAttivitaByTerreno } = await import('../../../core/services/attivita-service.js');

    const dataDaStr = `${anno}-01-01`;
    const dataAStr = `${anno}-12-31`;

    const [terreno, lavoriRaw, attivitaRawAll, indiceTrattamenti] = await Promise.all([
      getTerreno(vigneto.terrenoId),
      getLavoriByTerreno(vigneto.terrenoId),
      getAttivitaByTerreno(vigneto.terrenoId),
      buildIndiceTrattamentiPerTerreno(vigneto.terrenoId)
    ]);
    const { byLavoro, byAttivita, impiantiIds } = indiceTrattamenti;
    const nelFiltro = (found) => rigaDelFiltroImpianto(
      vignetoId,
      found && found.vignetoId,
      impiantiIds,
      { tutti: options.vistaTutti === true }
    );
    const { nomeTerrenoPerStorico } = await import('../../../shared/js/terreno-archivio.js');
    const terrenoLabel = terreno
      ? nomeTerrenoPerStorico(terreno, vigneto.terrenoId || '-')
      : (vigneto.terrenoId || '-');

    const attivitaRaw = attivitaRawAll.filter(att => {
      const dataStr = typeof att.data === 'string' ? att.data : (att.data?.toDate ? att.data.toDate().toISOString().slice(0, 10) : '');
      return dataStr >= dataDaStr && dataStr <= dataAStr;
    });

    const tipoLavoroCache = new Map();
    const lavori = [];
    for (const l of lavoriRaw) {
      const dataInizio = l.dataInizio instanceof Date ? l.dataInizio : (l.dataInizio?.toDate ? l.dataInizio.toDate() : new Date(l.dataInizio));
      if (dataInizio.getFullYear() !== anno) continue;
      const codLav = await getCodiceCategoriaModuloTrattamentiColtura(l.tipoLavoro || '', tipoLavoroCache);
      if (codLav === filtroCategoria) lavori.push(l);
    }

    const attivitaFiltrate = [];
    for (const att of attivitaRaw) {
      const codAtt = await getCodiceCategoriaModuloTrattamentiColtura(att.tipoLavoro || '', tipoLavoroCache);
      if (codAtt === filtroCategoria) attivitaFiltrate.push(att);
    }

    const rows = [];

    for (const lavoro of lavori) {
      const dataInizio = lavoro.dataInizio instanceof Date ? lavoro.dataInizio : (lavoro.dataInizio?.toDate ? lavoro.dataInizio.toDate() : new Date(lavoro.dataInizio));
      const found = byLavoro.get(lavoro.id);
      if (!nelFiltro(found)) continue;
      const trattamento = found && found.vignetoId === vignetoId ? found.trattamento : null;
      if (!lavoroAmmessoInVistaEseguita(lavoro, !!trattamento)) continue;
      rows.push({
        source: 'lavoro',
        lavoroId: lavoro.id,
        attivitaId: null,
        data: dataInizio,
        lavoroLabel: lavoro.tipoLavoro || lavoro.nome || lavoro.id,
        tipoLavoro: lavoro.tipoLavoro || '',
        categoria: tipoLavoroCache.get(lavoro.tipoLavoro || '') || filtroCategoria,
        terrenoLabel,
        terrenoStato: terreno && terreno.stato ? terreno.stato : null,
        vignetoId,
        note: lavoro.note || '',
        prodottiUsatiTesto: lavoro.prodottiUsatiTesto || '',
        operatore: lavoro.operatore || lavoro.operaioId || lavoro.caposquadraId || '',
        superficieLavorata: lavoro.superficieTotaleLavorata != null ? lavoro.superficieTotaleLavorata : (lavoro.superficieLavorata != null ? lavoro.superficieLavorata : null),
        ...campiLavoroPerRigaRegistro(lavoro),
        macchinaId: lavoro.macchinaId || '',
        macchinaNome: lavoro.macchinaNome || '',
        trattamento
      });
    }

    for (const att of attivitaFiltrate) {
      const dataAtt = att.data && (typeof att.data.toDate === 'function') ? att.data.toDate() : (att.data ? new Date(att.data) : new Date());
      const found = byAttivita.get(att.id);
      if (!nelFiltro(found)) continue;
      const trattamento = found && found.vignetoId === vignetoId ? found.trattamento : null;
      rows.push({
        source: 'attivita',
        lavoroId: null,
        attivitaId: att.id,
        data: dataAtt,
        lavoroLabel: att.note || att.tipoLavoro || 'Attività',
        tipoLavoro: att.tipoLavoro || '',
        categoria: tipoLavoroCache.get(att.tipoLavoro || '') || filtroCategoria,
        terrenoLabel,
        terrenoStato: terreno && terreno.stato ? terreno.stato : null,
        vignetoId,
        note: att.note || '',
        operatore: att.operatore || att.userId || '',
        superficieLavorata: att.superficieTotaleLavorata != null ? att.superficieTotaleLavorata : (att.superficieLavorata != null ? att.superficieLavorata : null),
        miscelaPrevista: att.miscelaPrevista || null,
        superficieRipresaHa: att.superficieRipresaHa != null ? att.superficieRipresaHa : null,
        superficieTotaleLavorata: att.superficieTotaleLavorata != null ? att.superficieTotaleLavorata : null,
        macchinaId: att.macchinaId || '',
        macchinaNome: att.macchinaNome || '',
        trattamento
      });
    }

    rows.sort((a, b) => (b.data.getTime ? b.data.getTime() : 0) - (a.data.getTime ? a.data.getTime() : 0));
    return allegaMovimentiLavoroAlleRighe(rows, await caricaMovimentiUscitaRegistro());
  } catch (error) {
    console.error('[TRATTAMENTI-VIGNETO] getLavoriAttivitaTrattamentiPerVigneto:', error);
    return [];
  }
}

/**
 * Lista lavori e attività (categoria Trattamenti) per TUTTI i vigneti e anno.
 * Usata quando non è selezionato un vigneto; il vigneto serve poi come filtro in UI.
 * @param {number} anno - Anno (es. 2026)
 * @param {{ filtroCategoria?: 'trattamenti' | 'concimazione' }} [options]
 * @returns {Promise<Array<{source: string, lavoroId?: string, attivitaId?: string, data: Date, lavoroLabel: string, terrenoLabel: string, vignetoId: string, vignetoNome?: string, trattamento?: TrattamentoVigneto|null}>>}
 */
export async function getLavoriAttivitaTrattamentiTuttiVigneti(anno, options = {}) {
  try {
    const { getAllVigneti } = await import('./vigneti-service.js');
    const vigneti = await getAllVigneti();
    const chunks = await Promise.all(
      (vigneti || []).map(async v => {
        const rows = await getLavoriAttivitaTrattamentiPerVigneto(v.id, anno, { ...options, vistaTutti: true });
        const vignetoNome = v.varieta || v.nome || v.id;
        return rows.map(row => ({ ...row, vignetoNome }));
      })
    );
    const { righeRegistroTerreniSenzaAnagrafica } = await import('../../trattamenti/services/registro-terreni-senza-anagrafica.js');
    const gia = chunks.flat();
    const extra = await righeRegistroTerreniSenzaAnagrafica({
      categoria: 'vigneto',
      idKey: 'vignetoId',
      impianti: vigneti || [],
      anno,
      filtroCategoria: options.filtroCategoria || 'trattamenti',
      getCodiceCategoria: getCodiceCategoriaModuloTrattamentiColtura,
      idsGiaPresenti: gia.flatMap((row) => [row.lavoroId, row.attivitaId].filter(Boolean))
    });
    const visti = new Set(gia.map((row) => (row.lavoroId ? 'lavoro:' + row.lavoroId : (row.attivitaId ? 'attivita:' + row.attivitaId : ''))).filter(Boolean));
    const extraUnici = extra.filter((row) => {
      const chiave = row.lavoroId ? 'lavoro:' + row.lavoroId : (row.attivitaId ? 'attivita:' + row.attivitaId : '');
      if (chiave && visti.has(chiave)) return false;
      if (chiave) visti.add(chiave);
      return true;
    });
    const allRows = gia.concat(extraUnici.map((row) => ({ ...row, vignetoNome: row.vignetoNome || row.terrenoLabel })));
    allRows.sort((a, b) => (b.data.getTime ? b.data.getTime() : 0) - (a.data.getTime ? a.data.getTime() : 0));
    return allRows;
  } catch (error) {
    console.error('[TRATTAMENTI-VIGNETO] getLavoriAttivitaTrattamentiTuttiVigneti:', error);
    return [];
  }
}

/**
 * Dati per precompilare il modal trattamento da lavoro/attività: costi (manodopera, macchina) e macchine impiegate.
 * @param {string} vignetoId - ID vigneto (non usato per calcolo, per coerenza API)
 * @param {TrattamentoVigneto|Object} trattamento - Trattamento con lavoroId o attivitaId
 * @returns {Promise<{costoManodopera: number, costoMacchina: number, macchine: Array<{tipo: string, nome: string, ore: number}>}>}
 */
function mergeCostiTrattamentoPrefillDaSnapshotLavoro(out, lavoro) {
  const snap = lavoro && lavoro.costi;
  if (!snap || typeof snap !== 'object') return;
  const cm = snap.costoManodopera;
  const cmac = snap.costoMacchine;
  if (!(out.costoManodopera > 0) && cm != null && !isNaN(parseFloat(cm))) {
    out.costoManodopera = parseFloat(cm);
  }
  if (!(out.costoMacchina > 0) && cmac != null && !isNaN(parseFloat(cmac))) {
    out.costoMacchina = parseFloat(cmac);
  }
}

export async function getDatiPrecompilazioneTrattamento(vignetoId, trattamento) {
  const dati = trattamento || {};
  const out = {
    costoManodopera: dati.costoManodopera ?? 0,
    costoMacchina: dati.costoMacchina ?? 0,
    macchine: []
  };
  const lavoroId = dati.lavoroId || null;
  const attivitaId = dati.attivitaId || null;

  if (lavoroId) {
    let lavoro = null;
    try {
      const { getLavoro } = await import('../../../core/services/lavori-service.js');
      lavoro = await getLavoro(lavoroId);
    } catch (e) {
      console.warn('[TRATTAMENTI-VIGNETO] getDatiPrecompilazioneTrattamento lavoro:', e);
    }
    if (lavoro) {
      try {
        const { calcolaCostiLavoro } = await import('./lavori-vigneto-service.js');
        let costi = await calcolaCostiLavoro(lavoroId, lavoro);
        if (costi && costi.costoManodopera === 0 && costi.costoMacchine === 0) {
          costi = await calcolaCostiLavoro(lavoroId, lavoro, { includeDaValidarePerPrefill: true });
        }
        if (costi) {
          out.costoManodopera = costi.costoManodopera ?? 0;
          out.costoMacchina = costi.costoMacchine ?? 0;
        }
        mergeCostiTrattamentoPrefillDaSnapshotLavoro(out, lavoro);
      } catch (e) {
        console.warn('[TRATTAMENTI-VIGNETO] getDatiPrecompilazioneTrattamento costi:', e);
      }
    }
    const macchineMap = {};
    let oreMacchinaTot = 0;
    let oreLavorateTot = 0;
    try {
      const tenantId = getCurrentTenantId();
      const db = getDb();
      if (tenantId && db) {
        const { collection, getDocs, query, where } = await import('../../../core/services/firebase-service.js');
        const oreRef = collection(db, `tenants/${tenantId}/lavori/${lavoroId}/oreOperai`);
        const q = query(oreRef, where('stato', 'in', ['validate', 'da_validare']));
        const snap = await getDocs(q);
        snap.forEach(oraDoc => {
          const ora = oraDoc.data();
          const oreMac = ora.oreMacchina || 0;
          oreMacchinaTot += Number(oreMac) || 0;
          oreLavorateTot += Number(ora.oreNette != null ? ora.oreNette : ora.oreLavorate) || 0;
          if (ora.macchinaId && oreMac > 0) {
            if (!macchineMap[ora.macchinaId]) macchineMap[ora.macchinaId] = { tipo: 'Trattore', nome: ora.macchinaId, oreTotali: 0 };
            macchineMap[ora.macchinaId].oreTotali += oreMac;
          }
          if (ora.attrezzoId && oreMac > 0) {
            if (!macchineMap[ora.attrezzoId]) macchineMap[ora.attrezzoId] = { tipo: 'Attrezzo', nome: ora.attrezzoId, oreTotali: 0 };
            macchineMap[ora.attrezzoId].oreTotali += oreMac;
          }
        });
      }
    } catch (e) {
      console.warn('[TRATTAMENTI-VIGNETO] getDatiPrecompilazioneTrattamento oreOperai:', e);
    }
    try {
      let getMacchinaFn = null;
      try {
        const { hasModuleAccess } = await import('../../../core/services/tenant-service.js');
        if (await hasModuleAccess('parcoMacchine')) {
          const mod = await import('../../../modules/parco-macchine/services/macchine-service.js');
          getMacchinaFn = mod.getMacchina;
        }
      } catch (_) { /* no parco macchine */ }
      if (getMacchinaFn) {
        for (const [macId, dati] of Object.entries(macchineMap)) {
          try {
            const mac = await getMacchinaFn(macId);
            if (mac) dati.nome = mac.nome || mac.marca || macId;
          } catch (_) { /* keep id as name */ }
        }
      }
      out.macchine = Object.values(macchineMap).map(m => ({ tipo: m.tipo, nome: m.nome, ore: m.oreTotali || 0 }));
      if (!out.macchine.length && lavoro) {
        let nomeMacchina = '';
        let nomeAttrezzo = '';
        if (getMacchinaFn) {
          if (lavoro.macchinaId) {
            const mac = await getMacchinaFn(lavoro.macchinaId).catch(() => null);
            if (mac) nomeMacchina = mac.nome || mac.marca || '';
          }
          if (lavoro.attrezzoId) {
            const att = await getMacchinaFn(lavoro.attrezzoId).catch(() => null);
            if (att) nomeAttrezzo = att.nome || att.marca || '';
          }
        }
        out.macchine = macchinePrefillDaLavoro([], lavoro, {
          oreMacchina: oreMacchinaTot,
          oreLavorate: oreLavorateTot,
          nomeMacchina,
          nomeAttrezzo
        });
      }
    } catch (e) {
      console.warn('[TRATTAMENTI-VIGNETO] getDatiPrecompilazioneTrattamento macchine:', e);
      if (!out.macchine.length && lavoro) {
        out.macchine = macchinePrefillDaLavoro([], lavoro, {
          oreMacchina: oreMacchinaTot,
          oreLavorate: oreLavorateTot
        });
      }
    }
    return out;
  }

  if (attivitaId && !lavoroId) {
    try {
      const { getAttivita } = await import('../../../core/services/attivita-service.js');
      const attivita = await getAttivita(attivitaId);
      if (attivita) {
        const oreNette = attivita.oreNette || 0;
        if (oreNette > 0) {
          const { getTariffaProprietario } = await import('../../../core/services/calcolo-compensi-service.js');
          const tariffa = await getTariffaProprietario(getCurrentTenantId());
          out.costoManodopera = oreNette * tariffa;
        }
        const oreMacchina = attivita.oreMacchina || attivita.oreNette || 0;
        let getMacchinaFn = null;
        try {
          const { hasModuleAccess } = await import('../../../core/services/tenant-service.js');
          if (await hasModuleAccess('parcoMacchine')) {
            const mod = await import('../../../modules/parco-macchine/services/macchine-service.js');
            getMacchinaFn = mod.getMacchina;
          }
        } catch (_) { /* ignore */ }
        if (attivita.macchinaId && oreMacchina > 0) {
          const mac = getMacchinaFn ? await getMacchinaFn(attivita.macchinaId).catch(() => null) : null;
          out.macchine.push({ tipo: 'Trattore', nome: mac ? (mac.nome || mac.marca) : attivita.macchinaId, ore: oreMacchina });
          const dataAtt = attivita.data != null ? attivita.data : null;
          if (mac && tariffaMacchinaAllaData(mac, dataAtt) != null) {
            out.costoMacchina += costoOreMacchinaAllaData(mac, oreMacchina, dataAtt);
          }
        }
        if (attivita.attrezzoId && oreMacchina > 0) {
          const att = getMacchinaFn ? await getMacchinaFn(attivita.attrezzoId).catch(() => null) : null;
          out.macchine.push({ tipo: 'Attrezzo', nome: att ? (att.nome || att.marca) : attivita.attrezzoId, ore: oreMacchina });
          const dataAtt = attivita.data != null ? attivita.data : null;
          if (att && tariffaMacchinaAllaData(att, dataAtt) != null) {
            out.costoMacchina += costoOreMacchinaAllaData(att, oreMacchina, dataAtt);
          }
        }
      }
    } catch (e) {
      console.warn('[TRATTAMENTI-VIGNETO] getDatiPrecompilazioneTrattamento da attività:', e);
    }
    return out;
  }

  return out;
}

/**
 * Trova trattamento collegato a un lavoro
 * @param {string} lavoroId - ID lavoro
 * @returns {Promise<{vignetoId: string, trattamentoId: string, trattamento: TrattamentoVigneto}|null>}
 */
async function cercaTrattamentoSuVigneti(vigneti, lavoroId) {
  for (const vigneto of Array.isArray(vigneti) ? vigneti : []) {
    const trattamenti = await getTrattamenti(vigneto.id, { lavoroId, orderBy: null });
    const trattamento = (trattamenti || []).find((t) => t.lavoroId === lavoroId);
    if (trattamento) {
      return { vignetoId: vigneto.id, trattamentoId: trattamento.id, trattamento };
    }
  }
  return null;
}

export async function findTrattamentoByLavoroId(lavoroId, options = {}) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId || !lavoroId) return null;
    const { getAllVigneti } = await import('./vigneti-service.js');
    let terrenoId = options && options.terrenoId ? String(options.terrenoId).trim() : '';
    if (!terrenoId) {
      try {
        const lavoro = await getDocumentData('lavori', lavoroId, tenantId);
        terrenoId = lavoro && lavoro.terrenoId ? String(lavoro.terrenoId).trim() : '';
      } catch (lavoroErr) {
        console.warn('[TRATTAMENTI-VIGNETO] lettura lavoro per ricerca scheda:', lavoroErr && lavoroErr.message);
      }
    }
    if (terrenoId) {
      const vignetiTerreno = await getAllVigneti({ terrenoId });
      return cercaTrattamentoSuVigneti(vignetiTerreno, lavoroId);
    }
    // Senza terreno sul lavoro: scansione di tutti i vigneti (cambio terreno o dato mancante).
    const vigneti = await getAllVigneti();
    return cercaTrattamentoSuVigneti(vigneti, lavoroId);
  } catch (error) {
    console.error('[TRATTAMENTI-VIGNETO] findTrattamentoByLavoroId:', error);
    return null;
  }
}

/**
 * Trova trattamento collegato a un'attività
 * @param {string} attivitaId - ID attività
 * @returns {Promise<{vignetoId: string, trattamentoId: string, trattamento: TrattamentoVigneto}|null>}
 */
export async function findTrattamentoByAttivitaId(attivitaId) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId || !attivitaId) return null;
    const { getAttivita } = await import('../../../core/services/attivita-service.js');
    const attivita = await getAttivita(attivitaId);
    if (!attivita?.terrenoId) return null;
    const { getAllVigneti } = await import('./vigneti-service.js');
    const vigneti = await getAllVigneti({ terrenoId: attivita.terrenoId });
    if (!vigneti.length) return null;
    const lists = await Promise.all(vigneti.map(v => getTrattamenti(v.id)));
    for (let i = 0; i < vigneti.length; i++) {
      const trattamento = lists[i].find(t => t.attivitaId === attivitaId);
      if (trattamento) {
        return { vignetoId: vigneti[i].id, trattamentoId: trattamento.id, trattamento };
      }
    }
    return null;
  } catch (error) {
    console.error('[TRATTAMENTI-VIGNETO] findTrattamentoByAttivitaId:', error);
    return null;
  }
}

/**
 * Crea un trattamento automaticamente da un lavoro (categoria Trattamenti, terreno con vigneto)
 * @param {string} lavoroId - ID lavoro
 * @returns {Promise<string|null>} ID trattamento creato o null
 */
export async function createTrattamentoFromLavoro(lavoroId, options = {}) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) return null;
    const { getLavoro } = await import('../../../core/services/lavori-service.js');
    const lavoro = await getLavoro(lavoroId);
    if (!lavoro) return null;
    const codice = await getCodiceCategoriaModuloTrattamentiColtura(lavoro.tipoLavoro || '');
    if (codice !== 'trattamenti' && codice !== 'concimazione') return null;
    const { getTerreno } = await import('../../../core/services/terreni-service.js');
    const terreno = await getTerreno(lavoro.terrenoId);
    if (!terreno || !(terreno.coltura || '').toLowerCase().includes('vite')) return null;
    const { getAllVigneti } = await import('./vigneti-service.js');
    const vigneti = await getAllVigneti({ terrenoId: terreno.id });
    const vigneto = vigneti.find(v => v.terrenoId === terreno.id) || vigneti[0];
    if (!vigneto) return null;
    const trattamentiEsistenti = await getTrattamenti(vigneto.id, { lavoroId, orderBy: null });
    const esistente = trattamentiEsistenti.find(t => t.lavoroId === lavoroId);
    if (codice === 'trattamenti' && !(await creaRecordFitosanitarioDaLavoroConsentito(codice, options))) {
      return esistente ? esistente.id : null;
    }
    if (esistente) return esistente.id;
    const dataTrattamento = lavoro.dataInizio instanceof Date ? lavoro.dataInizio : (lavoro.dataInizio?.toDate ? lavoro.dataInizio.toDate() : new Date());
    const operatore = lavoro.caposquadraId || lavoro.operaioId || null;
    const superficiePiena = superficieComeScarico(lavoro, terreno);
    const superficieTrattata = arrotonda(superficiePiena, 2);
    const trattamentoData = {
      vignetoId: vigneto.id,
      lavoroId,
      data: dataTrattamento,
      prodotto: '',
      dosaggio: '',
      tipoTrattamento: inferTipoTrattamentoColturaFromTipoLavoroNome(lavoro.tipoLavoro || ''),
      operatore,
      superficieTrattata,
      superficieDaAnagrafeTerreno: Number.isFinite(superficieTrattata),
      costoProdotto: 0,
      note: noteTrattamentoConMiscelaLavoro(`Trattamento creato da lavoro: ${lavoro.nome || lavoroId}`, lavoro.note)
    };
    if (superficieTrattata == null || !Number.isFinite(superficieTrattata)) delete trattamentoData.superficieTrattata;
    const daMiscela = righeTrattamentoDaMiscela(lavoro.miscelaPrevista, superficiePiena);
    if (daMiscela.prodotti.length) {
      const conCosti = applicaCostiDaAnagrafica(daMiscela.prodotti, await caricaAnagraficaProdotti());
      trattamentoData.prodotti = righeSenzaCampiVuoti(conCosti.prodotti);
      trattamentoData.costoProdotto = conCosti.costoProdotto;
      trattamentoData.acquaEttolitriPerEttaro = daMiscela.acquaEttolitriPerEttaro;
      trattamentoData.acquaEttolitriTotali = daMiscela.acquaEttolitriTotali;
      if (daMiscela.capacitaBotteHl != null) trattamentoData.capacitaBotteHl = daMiscela.capacitaBotteHl;
    }
    const trattamento = new TrattamentoVigneto(trattamentoData);
    trattamento.aggiornaCalcoli();
    const collectionPath = getTrattamentiPath(vigneto.id);
    const trattamentoId = await createDocument(collectionPath, trattamento.toFirestore(), tenantId);
    await aggiornaVignetoDaTrattamento(vigneto.id, trattamento);
    return trattamentoId;
  } catch (error) {
    console.error('[TRATTAMENTI-VIGNETO] createTrattamentoFromLavoro:', error);
    return null;
  }
}

/**
 * Crea un trattamento automaticamente da un'attività (categoria Trattamenti, terreno con vigneto)
 * @param {string} attivitaId - ID attività
 * @returns {Promise<string|null>} ID trattamento creato o null
 */
export async function createTrattamentoFromAttivita(attivitaId, options = {}) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) return null;
    const { getAttivita } = await import('../../../core/services/attivita-service.js');
    const attivita = await getAttivita(attivitaId);
    if (!attivita) return null;
    const codice = await getCodiceCategoriaModuloTrattamentiColtura(attivita.tipoLavoro || '');
    if (codice !== 'trattamenti' && codice !== 'concimazione') return null;
    const { getTerreno } = await import('../../../core/services/terreni-service.js');
    const terreno = await getTerreno(attivita.terrenoId);
    if (!terreno || !(terreno.coltura || '').toLowerCase().includes('vite')) return null;
    const { getAllVigneti } = await import('./vigneti-service.js');
    const vigneti = await getAllVigneti();
    const vigneto = vigneti.find(v => v.terrenoId === terreno.id);
    if (!vigneto) return null;
    const trattamentiEsistenti = await getTrattamenti(vigneto.id);
    const esistente = trattamentiEsistenti.find(t => t.attivitaId === attivitaId);
    if (codice === 'trattamenti' && !(await creaRecordFitosanitarioDaLavoroConsentito(codice, options))) {
      return esistente ? esistente.id : null;
    }
    if (esistente) return esistente.id;
    const dataTrattamento = attivita.data instanceof Date ? attivita.data : (attivita.data ? new Date(attivita.data) : new Date());
    const trattamentoData = {
      vignetoId: vigneto.id,
      attivitaId,
      data: dataTrattamento,
      prodotto: '',
      dosaggio: '',
      tipoTrattamento: inferTipoTrattamentoColturaFromTipoLavoroNome(attivita.tipoLavoro || ''),
      operatore: null,
      superficieTrattata: null,
      costoProdotto: 0,
      note: `Trattamento creato da attività: ${attivita.descrizione || attivitaId}`
    };
    const trattamento = new TrattamentoVigneto(trattamentoData);
    trattamento.aggiornaCalcoli();
    const collectionPath = getTrattamentiPath(vigneto.id);
    const trattamentoId = await createDocument(collectionPath, trattamento.toFirestore(), tenantId);
    await aggiornaVignetoDaTrattamento(vigneto.id, trattamento);
    return trattamentoId;
  } catch (error) {
    console.error('[TRATTAMENTI-VIGNETO] createTrattamentoFromAttivita:', error);
    return null;
  }
}

/**
 * Sincronizza dati base trattamento dal lavoro (data, operatore, superficie)
 * @param {string} lavoroId - ID lavoro
 * @returns {Promise<string|null>} trattamentoId sincronizzato o null
 */
export async function syncTrattamentoFromLavoro(lavoroId) {
  try {
    const found = await findTrattamentoByLavoroId(lavoroId);
    if (!found) return null;
    const { getLavoro } = await import('../../../core/services/lavori-service.js');
    const lavoro = await getLavoro(lavoroId);
    if (!lavoro) return null;
    const operatore = lavoro.caposquadraId || lavoro.operaioId || null;
    const { getTerreno } = await import('../../../core/services/terreni-service.js');
    const terreno = await getTerreno(lavoro.terrenoId);
    const superficiePiena = superficieComeScarico(lavoro, terreno);
    const superficieTrattata = arrotonda(superficiePiena, 2);
    const dataTrattamento = lavoro.dataInizio instanceof Date ? lavoro.dataInizio : (lavoro.dataInizio?.toDate ? lavoro.dataInizio.toDate() : new Date());
    const updates = { data: dataTrattamento, operatore };
    if (found.trattamento.superficieDaAnagrafeTerreno) {
      updates.superficieTrattata = superficieTrattata;
    }
    const noteAggiornate = noteTrattamentoConMiscelaLavoro(found.trattamento.note, lavoro.note);
    if (noteAggiornate !== String(found.trattamento.note || '')) updates.note = noteAggiornate;
    // Miscela del lavoro → righe solo se il trattamento ha ancora la sola riga vuota: i dati reali non si toccano.
    if (trattamentoHaSoloRigaVuota(found.trattamento) && lavoro.miscelaPrevista) {
      const supRighe = found.trattamento.superficieDaAnagrafeTerreno ? superficiePiena : found.trattamento.superficieTrattata;
      const daMiscela = righeTrattamentoDaMiscela(lavoro.miscelaPrevista, Number.isFinite(supRighe) ? supRighe : superficiePiena);
      if (daMiscela.prodotti.length) {
        const conCosti = applicaCostiDaAnagrafica(daMiscela.prodotti, await caricaAnagraficaProdotti());
        updates.prodotti = conCosti.prodotti;
        updates.costoProdotto = conCosti.costoProdotto;
        if (found.trattamento.acquaEttolitriPerEttaro == null) updates.acquaEttolitriPerEttaro = daMiscela.acquaEttolitriPerEttaro;
        if (found.trattamento.acquaEttolitriTotali == null) updates.acquaEttolitriTotali = daMiscela.acquaEttolitriTotali;
        if (found.trattamento.capacitaBotteHl == null && daMiscela.capacitaBotteHl != null) {
          updates.capacitaBotteHl = daMiscela.capacitaBotteHl;
        }
      }
    }
    await updateTrattamento(found.vignetoId, found.trattamentoId, updates);
    return found.trattamentoId;
  } catch (error) {
    console.error('[TRATTAMENTI-VIGNETO] syncTrattamentoFromLavoro:', error);
    return null;
  }
}

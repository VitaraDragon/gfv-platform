/**
 * Trattamenti Frutteto Service - Servizio per gestione trattamenti frutteto
 * Allineato a trattamenti-vigneto-service (fonte: vigneto)
 *
 * @module modules/frutteto/services/trattamenti-frutteto-service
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
import { TrattamentoFrutteto } from '../models/TrattamentoFrutteto.js';
import { getFrutteto, updateFrutteto } from './frutteti-service.js';
import { inferTipoTrattamentoColturaFromTipoLavoroNome } from '../../../core/config/trattamenti-lavoro-defaults.js';
import { costoOreMacchinaAllaData, tariffaMacchinaAllaData } from '../../../core/services/tariffa-macchina.js';
import { TIPO_LAVORO_CATEGORIA_CODICE } from '../../../core/config/app-catalog-seed-data.js';
import {
  righeTrattamentoDaMiscela,
  applicaCostiDaAnagrafica,
  righeSenzaCampiVuoti,
  trattamentoHaSoloRigaVuota,
  arrotonda
} from '../../../shared/js/registro-trattamenti.js';
import { superficieComeScarico } from '../../../shared/js/quantita-come-scarico.js';
import { noteTrattamentoConMiscelaLavoro } from '../../../shared/js/miscela-conferma-operaio.js';
import { creaRecordFitosanitarioDaLavoroConsentito } from '../../../shared/js/modulo-trattamenti-gate.js';
import {
  allegaMovimentiLavoroAlleRighe,
  campiLavoroPerRigaRegistro,
  caricaMovimentiUscitaRegistro,
  lavoroAmmessoInVistaEseguita
} from '../../../shared/js/riga-registro-da-lavoro.js';
import { macchinePrefillDaLavoro } from '../../../shared/js/trattamenti-form-supporto.js';

/** Anagrafica prodotti per il prezzo. Se il magazzino non risponde, il costo resta vuoto. */
async function caricaAnagraficaProdotti() {
  try {
    const { getAllProdotti } = await import('../../magazzino/services/prodotti-service.js');
    return (await getAllProdotti({ soloAttivi: true })) || [];
  } catch (error) {
    console.warn('[TRATTAMENTI-FRUTTETO] anagrafica prodotti non disponibile:', error);
    return [];
  }
}

const SUB_COLLECTION_NAME = 'trattamenti';

function getTrattamentiPath(fruttetoId) {
  return `frutteti/${fruttetoId}/${SUB_COLLECTION_NAME}`;
}

function getYearFromFirestoreDate(raw) {
  if (!raw) return null;
  const d = raw instanceof Date ? raw : (raw.toDate ? raw.toDate() : new Date(raw));
  return Number.isNaN(d.getTime()) ? null : d.getFullYear();
}

function toFirestoreDate(raw) {
  if (!raw) return null;
  const d = raw instanceof Date ? raw : (raw.toDate ? raw.toDate() : new Date(raw));
  return Number.isNaN(d.getTime()) ? null : d;
}

function filterDocumentsByAnno(documents, anno) {
  if (!anno) return documents;
  return documents.filter((doc) => getYearFromFirestoreDate(doc.data) === anno);
}

function sortDocumentsByData(documents, orderDirection = 'desc') {
  const sign = orderDirection === 'asc' ? 1 : -1;
  return [...documents].sort((a, b) => {
    const da = toFirestoreDate(a.data)?.getTime() ?? 0;
    const db = toFirestoreDate(b.data)?.getTime() ?? 0;
    return sign * (da - db);
  });
}

async function fetchSubcollectionDocuments(collectionPath, tenantId, { orderBy, orderDirection, where } = {}) {
  try {
    return await getCollectionData(collectionPath, {
      tenantId,
      orderBy,
      orderDirection,
      where: where?.length ? where : undefined,
    });
  } catch (error) {
    try {
      return await getCollectionData(collectionPath, {
        tenantId,
        where: where?.length ? where : undefined,
      });
    } catch (innerError) {
      return await getCollectionData(collectionPath, { tenantId });
    }
  }
}

export async function getTrattamenti(fruttetoId, options = {}) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) throw new Error('Nessun tenant corrente disponibile');
    if (!fruttetoId) throw new Error('ID frutteto obbligatorio');

    const lavoroIdFiltro = options.lavoroId ? String(options.lavoroId).trim() : '';
    const { orderBy = lavoroIdFiltro ? null : 'data', orderDirection = 'desc', tipoTrattamento = null, anno = null } = options;
    const collectionPath = getTrattamentiPath(fruttetoId);
    const whereFilters = [];
    if (lavoroIdFiltro) whereFilters.push(['lavoroId', '==', lavoroIdFiltro]);
    if (tipoTrattamento) whereFilters.push(['tipoTrattamento', '==', tipoTrattamento]);

    let documents = await fetchSubcollectionDocuments(collectionPath, tenantId, {
      orderBy,
      orderDirection,
      where: whereFilters,
    });
    if (anno) documents = filterDocumentsByAnno(documents, anno);
    documents = sortDocumentsByData(documents, orderDirection);

    return documents.map((doc) =>
      TrattamentoFrutteto.fromData({ ...doc, fruttetoId: doc.fruttetoId || fruttetoId })
    );
  } catch (error) {
    console.error('[TRATTAMENTI-FRUTTETO] Errore recupero trattamenti:', error);
    if (error.message.includes('tenant') || error.message.includes('obbligatorio')) throw new Error(`Errore recupero trattamenti: ${error.message}`);
    return [];
  }
}

export async function getTrattamento(fruttetoId, trattamentoId) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) throw new Error('Nessun tenant corrente disponibile');
    if (!fruttetoId || !trattamentoId) throw new Error('ID frutteto e trattamento obbligatori');

    const collectionPath = getTrattamentiPath(fruttetoId);
    const data = await getDocumentData(collectionPath, trattamentoId, tenantId);
    if (!data) return null;
    return TrattamentoFrutteto.fromData({ ...data, id: trattamentoId });
  } catch (error) {
    console.error('Errore recupero trattamento:', error);
    throw new Error(`Errore recupero trattamento: ${error.message}`);
  }
}

export async function createTrattamento(fruttetoId, trattamentoData) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) throw new Error('Nessun tenant corrente disponibile');
    if (!fruttetoId) throw new Error('ID frutteto obbligatorio');

    const frutteto = await getFrutteto(fruttetoId);
    if (!frutteto) throw new Error('Frutteto non trovato');

    const trattamento = new TrattamentoFrutteto({ ...trattamentoData, fruttetoId });
    const validation = trattamento.validate();
    if (!validation.valid) throw new Error(`Validazione fallita: ${validation.errors.join(', ')}`);
    trattamento.aggiornaCalcoli();

    if (trattamento.lavoroId) {
      const esistente = await findTrattamentoByLavoroId(trattamento.lavoroId, { terrenoId: frutteto.terrenoId });
      if (esistente && esistente.trattamentoId) {
        await updateTrattamento(fruttetoId, esistente.trattamentoId, trattamentoData);
        return esistente.trattamentoId;
      }
    }

    const collectionPath = getTrattamentiPath(fruttetoId);
    const trattamentoId = await createDocument(collectionPath, trattamento.toFirestore(), tenantId);
    await aggiornaFruttetoDaTrattamento(fruttetoId, trattamento);
    return trattamentoId;
  } catch (error) {
    console.error('Errore creazione trattamento:', error);
    throw new Error(`Errore creazione trattamento: ${error.message}`);
  }
}

/**
 * @param {Object} [options]
 * @param {boolean} [options.registraScaricoMagazzino] - Se impostato, sincronizza movimenti uscita in magazzino (modulo attivo)
 */
export async function updateTrattamento(fruttetoId, trattamentoId, updates, options = {}) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) throw new Error('Nessun tenant corrente disponibile');
    if (!fruttetoId || !trattamentoId) throw new Error('ID frutteto e trattamento obbligatori');

    const trattamentoEsistente = await getTrattamento(fruttetoId, trattamentoId);
    if (!trattamentoEsistente) throw new Error('Trattamento non trovato');
    const { assertRegistroImpiantoModificabile } = await import('../../../core/services/storico-guard.js');
    await assertRegistroImpiantoModificabile(trattamentoEsistente, 'frutteti', fruttetoId);

    const prevMagazzinoIds = Array.isArray(trattamentoEsistente.magazzinoMovimentoIds)
      ? trattamentoEsistente.magazzinoMovimentoIds.filter(Boolean)
      : [];

    trattamentoEsistente.update(updates);
    const validation = trattamentoEsistente.validate();
    if (!validation.valid) throw new Error(`Validazione fallita: ${validation.errors.join(', ')}`);
    trattamentoEsistente.aggiornaCalcoli();

    const collectionPath = getTrattamentiPath(fruttetoId);
    await updateDocument(collectionPath, trattamentoId, trattamentoEsistente.toFirestore(), tenantId);
    await aggiornaFruttetoDaTrattamento(fruttetoId, trattamentoEsistente);

    const registraOpt = options.registraScaricoMagazzino;
    if (registraOpt !== undefined) {
      const { syncScarichiMagazzinoTrattamento } = await import('../../magazzino/services/trattamento-scarico-magazzino-service.js');
      const merged = await getTrattamento(fruttetoId, trattamentoId);
      const esitoScarico = await syncScarichiMagazzinoTrattamento({
        modulo: 'frutteto',
        colturaId: fruttetoId,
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

export async function deleteTrattamento(fruttetoId, trattamentoId, opzioni = {}) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) throw new Error('Nessun tenant corrente disponibile');
    if (!fruttetoId || !trattamentoId) throw new Error('ID frutteto e trattamento obbligatori');

    const existing = await getTrattamento(fruttetoId, trattamentoId);
    const { valutaCancellazioneRegistro } = await import('../../../shared/js/registro-trattamenti.js');
    const verdict = valutaCancellazioneRegistro(existing, { exportConfermato: opzioni.exportConfermato === true });
    if (!verdict.consentita) {
      const err = new Error(verdict.messaggio);
      err.code = 'REGISTRO_CONSERVAZIONE';
      throw err;
    }
    const { assertRegistroImpiantoModificabile } = await import('../../../core/services/storico-guard.js');
    await assertRegistroImpiantoModificabile(existing, 'frutteti', fruttetoId);

    // Prima le uscite di magazzino: se lo storno fallisce il trattamento resta e l'errore arriva all'utente.
    const idsScarico = existing && Array.isArray(existing.magazzinoMovimentoIds) ? existing.magazzinoMovimentoIds : [];
    if (idsScarico.length) {
      const { rimuoviMovimentiTrattamento } = await import('../../magazzino/services/trattamento-scarico-magazzino-service.js');
      await rimuoviMovimentiTrattamento(idsScarico);
    }

    const collectionPath = getTrattamentiPath(fruttetoId);
    await deleteDocument(collectionPath, trattamentoId, tenantId);
    await ricalcolaSpeseTrattamentiFrutteto(fruttetoId);
  } catch (error) {
    console.error('Errore eliminazione trattamento:', error);
    throw new Error(`Errore eliminazione trattamento: ${error.message}`);
  }
}

async function aggiornaFruttetoDaTrattamento(fruttetoId, trattamento) {
  try {
    const trattamenti = await getTrattamenti(fruttetoId);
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

    await updateFrutteto(fruttetoId, {
      dataUltimoTrattamento: dateToTimestamp(dataUltimoTrattamento),
      speseTrattamentiAnno: parseFloat(speseTrattamentiAnno.toFixed(2))
    });
  } catch (error) {
    console.error('[TRATTAMENTI-FRUTTETO] Errore aggiornamento frutteto da trattamento:', error);
  }
}

async function ricalcolaSpeseTrattamentiFrutteto(fruttetoId) {
  try {
    const trattamenti = await getTrattamenti(fruttetoId);
    const annoCorrente = new Date().getFullYear();
    const trattamentiAnnoCorrente = trattamenti.filter(t => {
      const dataTrattamento = t.data instanceof Date ? t.data : (t.data?.toDate ? t.data.toDate() : new Date(t.data));
      return dataTrattamento.getFullYear() === annoCorrente;
    });
    const speseTrattamentiAnno = trattamentiAnnoCorrente.reduce((sum, t) => sum + (t.costoTotale || 0), 0);
    await updateFrutteto(fruttetoId, { speseTrattamentiAnno: parseFloat(speseTrattamentiAnno.toFixed(2)) });
  } catch (error) {
    console.error('[TRATTAMENTI-FRUTTETO] Errore ricalcolo spese trattamenti:', error);
  }
}

const CODICI_CATEGORIA_MODULO_TRATTAMENTI_COLTURA = ['trattamenti', 'concimazione'];

function simCodiceCategoriaTrattamentiColtura(tipoLavoroNome) {
  if (!tipoLavoroNome) return null;
  const direct = TIPO_LAVORO_CATEGORIA_CODICE[tipoLavoroNome];
  if (direct && CODICI_CATEGORIA_MODULO_TRATTAMENTI_COLTURA.includes(direct)) return direct;
  const lower = String(tipoLavoroNome).toLowerCase().trim();
  for (const [nome, cod] of Object.entries(TIPO_LAVORO_CATEGORIA_CODICE)) {
    if (nome.toLowerCase() === lower && CODICI_CATEGORIA_MODULO_TRATTAMENTI_COLTURA.includes(cod)) {
      return cod;
    }
  }
  return null;
}

async function getCodiceCategoriaModuloTrattamentiColtura(tipoLavoroNome, cache = null) {
  try {
    if (!tipoLavoroNome) return null;
    if (cache && cache.has(tipoLavoroNome)) return cache.get(tipoLavoroNome);
    const { getTipoLavoroByNome } = await import('../../../core/services/tipi-lavoro-service.js');
    const { getCategoria } = await import('../../../core/services/categorie-service.js');
    const tipo = await getTipoLavoroByNome(tipoLavoroNome);
    if (!tipo || !tipo.categoriaId) {
      const simCod = simCodiceCategoriaTrattamentiColtura(tipoLavoroNome);
      if (cache) cache.set(tipoLavoroNome, simCod);
      return simCod;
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
    const out = CODICI_CATEGORIA_MODULO_TRATTAMENTI_COLTURA.includes(cod)
      ? cod
      : simCodiceCategoriaTrattamentiColtura(tipoLavoroNome);
    if (cache) cache.set(tipoLavoroNome, out);
    return out;
  } catch (e) {
    const simCod = simCodiceCategoriaTrattamentiColtura(tipoLavoroNome);
    if (cache) cache.set(tipoLavoroNome, simCod);
    return simCod;
  }
}

async function isTipoLavoroCategoriaTrattamenti(tipoLavoroNome, cache = null) {
  const c = await getCodiceCategoriaModuloTrattamentiColtura(tipoLavoroNome, cache);
  return c === 'trattamenti' || c === 'concimazione';
}

/**
 * Indice trattamenti per tutti i frutteti sullo stesso terreno.
 * @param {string} terrenoId
 */
async function buildIndiceTrattamentiPerTerreno(terrenoId) {
  const { getAllFrutteti } = await import('./frutteti-service.js');
  const fruttetiTerreno = await getAllFrutteti({ terrenoId });
  const byLavoro = new Map();
  const byAttivita = new Map();
  if (!fruttetiTerreno.length) return { byLavoro, byAttivita };
  const lists = await Promise.all(fruttetiTerreno.map(f => getTrattamenti(f.id)));
  fruttetiTerreno.forEach((f, i) => {
    for (const t of lists[i]) {
      if (t.lavoroId && !byLavoro.has(t.lavoroId)) {
        byLavoro.set(t.lavoroId, { fruttetoId: f.id, trattamento: t });
      }
      if (t.attivitaId && !byAttivita.has(t.attivitaId)) {
        byAttivita.set(t.attivitaId, { fruttetoId: f.id, trattamento: t });
      }
    }
  });
  return { byLavoro, byAttivita };
}

/**
 * Lista lavori e attività (categoria Trattamenti o Concimazione) per un frutteto e anno, con eventuale trattamento collegato.
 * Solo righe da Gestione lavori / Diario; esclude lavori/attività già collegati a un altro frutteto sullo stesso terreno.
 * @param {string} fruttetoId - ID frutteto
 * @param {number} anno - Anno (es. 2026)
 * @param {{ filtroCategoria?: 'trattamenti' | 'concimazione' }} [options] - default: solo fitosanitari (`trattamenti`)
 * @returns {Promise<Array<{source: string, lavoroId?: string, attivitaId?: string, data: Date, lavoroLabel: string, terrenoLabel: string, fruttetoId: string, trattamento?: TrattamentoFrutteto|null}>>}
 */
export async function getLavoriAttivitaTrattamentiPerFrutteto(fruttetoId, anno, options = {}) {
  try {
    const filtroCategoria = options.filtroCategoria || 'trattamenti';
    const tenantId = getCurrentTenantId();
    if (!tenantId) return [];
    if (!fruttetoId || !anno) return [];

    const { getFrutteto } = await import('./frutteti-service.js');
    const frutteto = await getFrutteto(fruttetoId);
    if (!frutteto || !frutteto.terrenoId) return [];

    const { getTerreno } = await import('../../../core/services/terreni-service.js');
    const { getLavoriByTerreno } = await import('../../../core/services/lavori-service.js');
    const { getAttivitaByTerreno } = await import('../../../core/services/attivita-service.js');

    const dataDaStr = `${anno}-01-01`;
    const dataAStr = `${anno}-12-31`;

    const [terreno, lavoriRaw, attivitaRawAll, indiceTrattamenti] = await Promise.all([
      getTerreno(frutteto.terrenoId),
      getLavoriByTerreno(frutteto.terrenoId),
      getAttivitaByTerreno(frutteto.terrenoId),
      buildIndiceTrattamentiPerTerreno(frutteto.terrenoId)
    ]);
    const { byLavoro, byAttivita } = indiceTrattamenti;
    const { nomeTerrenoPerStorico } = await import('../../../shared/js/terreno-archivio.js');
    const terrenoLabel = terreno
      ? nomeTerrenoPerStorico(terreno, frutteto.terrenoId || '-')
      : (frutteto.terrenoId || '-');

    const attivitaRaw = attivitaRawAll.filter(att => {
      const dataStr = typeof att.data === 'string'
        ? att.data
        : (att.data?.toDate ? att.data.toDate().toISOString().slice(0, 10) : '');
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
      const found = byLavoro.get(lavoro.id);
      if (found && found.fruttetoId !== fruttetoId) continue;
      const dataInizio = lavoro.dataInizio instanceof Date ? lavoro.dataInizio : (lavoro.dataInizio?.toDate ? lavoro.dataInizio.toDate() : new Date(lavoro.dataInizio));
      const trattamento = found && found.fruttetoId === fruttetoId ? found.trattamento : null;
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
        fruttetoId,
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
      const found = byAttivita.get(att.id);
      if (found && found.fruttetoId !== fruttetoId) continue;
      const dataAtt = att.data && (typeof att.data.toDate === 'function') ? att.data.toDate() : (att.data ? new Date(att.data) : new Date());
      const trattamento = found && found.fruttetoId === fruttetoId ? found.trattamento : null;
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
        fruttetoId,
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
    console.error('[TRATTAMENTI-FRUTTETO] getLavoriAttivitaTrattamentiPerFrutteto:', error);
    return [];
  }
}

/**
 * Lista lavori e attività (categoria Trattamenti) per TUTTI i frutteti e anno.
 * Usata quando non è selezionato un frutteto; il frutteto serve poi come filtro in UI.
 * @param {number} anno - Anno (es. 2026)
 * @param {{ filtroCategoria?: 'trattamenti' | 'concimazione' }} [options]
 * @returns {Promise<Array<{source: string, lavoroId?: string, attivitaId?: string, data: Date, lavoroLabel: string, terrenoLabel: string, fruttetoId: string, fruttetoNome?: string, trattamento?: TrattamentoFrutteto|null}>>}
 */
export async function getLavoriAttivitaTrattamentiTuttiFrutteti(anno, options = {}) {
  try {
    const { getAllFrutteti } = await import('./frutteti-service.js');
    const frutteti = await getAllFrutteti();
    const chunks = await Promise.all(
      (frutteti || []).map(async f => {
        const rows = await getLavoriAttivitaTrattamentiPerFrutteto(f.id, anno, options);
        const fruttetoNome = f.specie || f.varieta || f.nome || f.id;
        return rows.map(row => ({ ...row, fruttetoNome }));
      })
    );
    const { righeRegistroTerreniSenzaAnagrafica } = await import('../../trattamenti/services/registro-terreni-senza-anagrafica.js');
    const gia = chunks.flat();
    const extra = await righeRegistroTerreniSenzaAnagrafica({
      categoria: 'frutteto',
      idKey: 'fruttetoId',
      impianti: frutteti || [],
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
    const allRows = gia.concat(extraUnici.map((row) => ({ ...row, fruttetoNome: row.fruttetoNome || row.terrenoLabel })));
    allRows.sort((a, b) => (b.data.getTime ? b.data.getTime() : 0) - (a.data.getTime ? a.data.getTime() : 0));
    return allRows;
  } catch (error) {
    console.error('[TRATTAMENTI-FRUTTETO] getLavoriAttivitaTrattamentiTuttiFrutteti:', error);
    return [];
  }
}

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

/**
 * Dati per precompilare il modal trattamento da lavoro/attività: costi (manodopera, macchina) e macchine impiegate.
 * @param {string} fruttetoId - ID frutteto (non usato per calcolo, per coerenza API)
 * @param {TrattamentoFrutteto|Object} trattamento - Trattamento con lavoroId o attivitaId
 * @returns {Promise<{costoManodopera: number, costoMacchina: number, macchine: Array<{tipo: string, nome: string, ore: number}>}>}
 */
export async function getDatiPrecompilazioneTrattamento(fruttetoId, trattamento) {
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
      console.warn('[TRATTAMENTI-FRUTTETO] getDatiPrecompilazioneTrattamento lavoro:', e);
    }
    if (lavoro) {
      try {
        const { calcolaCostiLavoro } = await import('./lavori-frutteto-service.js');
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
        console.warn('[TRATTAMENTI-FRUTTETO] getDatiPrecompilazioneTrattamento costi:', e);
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
      console.warn('[TRATTAMENTI-FRUTTETO] getDatiPrecompilazioneTrattamento oreOperai:', e);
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
      console.warn('[TRATTAMENTI-FRUTTETO] getDatiPrecompilazioneTrattamento macchine:', e);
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
      console.warn('[TRATTAMENTI-FRUTTETO] getDatiPrecompilazioneTrattamento da attività:', e);
    }
    return out;
  }

  return out;
}

async function cercaTrattamentoSuFrutteti(frutteti, lavoroId) {
  for (const frutteto of Array.isArray(frutteti) ? frutteti : []) {
    const trattamenti = await getTrattamenti(frutteto.id, { lavoroId, orderBy: null });
    const trattamento = (trattamenti || []).find((t) => t.lavoroId === lavoroId);
    if (trattamento) {
      return { fruttetoId: frutteto.id, trattamentoId: trattamento.id, trattamento };
    }
  }
  return null;
}

export async function findTrattamentoByLavoroId(lavoroId, options = {}) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId || !lavoroId) return null;
    const { getAllFrutteti } = await import('./frutteti-service.js');
    let terrenoId = options && options.terrenoId ? String(options.terrenoId).trim() : '';
    if (!terrenoId) {
      try {
        const lavoro = await getDocumentData('lavori', lavoroId, tenantId);
        terrenoId = lavoro && lavoro.terrenoId ? String(lavoro.terrenoId).trim() : '';
      } catch (lavoroErr) {
        console.warn('[TRATTAMENTI-FRUTTETO] lettura lavoro per ricerca scheda:', lavoroErr && lavoroErr.message);
      }
    }
    if (terrenoId) {
      const fruttetiTerreno = await getAllFrutteti({ terrenoId });
      return cercaTrattamentoSuFrutteti(fruttetiTerreno, lavoroId);
    }
    const frutteti = await getAllFrutteti();
    return cercaTrattamentoSuFrutteti(frutteti, lavoroId);
  } catch (error) {
    console.error('[TRATTAMENTI-FRUTTETO] findTrattamentoByLavoroId:', error);
    return null;
  }
}

export async function findTrattamentoByAttivitaId(attivitaId) {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId || !attivitaId) return null;
    const { getAttivita } = await import('../../../core/services/attivita-service.js');
    const attivita = await getAttivita(attivitaId);
    if (!attivita?.terrenoId) return null;
    const { getAllFrutteti } = await import('./frutteti-service.js');
    const frutteti = await getAllFrutteti({ terrenoId: attivita.terrenoId });
    if (!frutteti.length) return null;
    const lists = await Promise.all(frutteti.map(f => getTrattamenti(f.id)));
    for (let i = 0; i < frutteti.length; i++) {
      const trattamento = lists[i].find(t => t.attivitaId === attivitaId);
      if (trattamento) {
        return { fruttetoId: frutteti[i].id, trattamentoId: trattamento.id, trattamento };
      }
    }
    return null;
  } catch (error) {
    console.error('[TRATTAMENTI-FRUTTETO] findTrattamentoByAttivitaId:', error);
    return null;
  }
}

function numeroSuRiga(riga) {
  const rif = riga && riga.riferimentoRiga && typeof riga.riferimentoRiga === 'object' ? riga.riferimentoRiga : null;
  return String((riga && riga.numeroRegistrazioneLetto) || (rif && rif.numeroRegistrazione) || '').trim();
}

/** Scheda nata vuota, o senza il numero letto in pianificazione: lo copia dalla miscela. Non tocca una scheda che il numero ce l'ha già. */
async function copiaNumeroDallaMiscelaSeManca(frutteto, trattamento, lavoro) {
  const righe = Array.isArray(trattamento.prodotti) ? trattamento.prodotti : [];
  const vuota = !righe.length || trattamentoHaSoloRigaVuota(trattamento);
  if (!vuota && righe.some((riga) => numeroSuRiga(riga))) return;
  const da = righeTrattamentoDaMiscela(lavoro && lavoro.miscelaPrevista, trattamento.superficieTrattata);
  if (!da.prodotti.some((riga) => numeroSuRiga(riga))) return;
  const conCosti = applicaCostiDaAnagrafica(da.prodotti, await caricaAnagraficaProdotti());
  await updateTrattamento(frutteto.id, trattamento.id, {
    prodotti: righeSenzaCampiVuoti(conCosti.prodotti),
    costoProdotto: conCosti.costoProdotto,
    acquaEttolitriPerEttaro: da.acquaEttolitriPerEttaro,
    acquaEttolitriTotali: da.acquaEttolitriTotali,
    ...(da.capacitaBotteHl != null ? { capacitaBotteHl: da.capacitaBotteHl } : {})
  });
}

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
    if (!terreno) return null;
    const { mapColturaToCategoria } = await import('../../../core/js/attivita-utils.js');
    if (mapColturaToCategoria(terreno.coltura || '') !== 'Frutteto') return null;
    const { getFruttetiByTerreno } = await import('./frutteti-service.js');
    const frutteti = await getFruttetiByTerreno(terreno.id);
    if (!frutteti || frutteti.length === 0) return null;
    const colturaLower = (terreno.coltura || '').toLowerCase();
    const frutteto = frutteti.find(f => (f.specie || '').toLowerCase() === colturaLower) || frutteti[0];
    const trattamentiEsistenti = await getTrattamenti(frutteto.id, { lavoroId, orderBy: null });
    const esistente = trattamentiEsistenti.find(t => t.lavoroId === lavoroId);
    if (codice === 'trattamenti' && !(await creaRecordFitosanitarioDaLavoroConsentito(codice, options))) {
      return esistente ? esistente.id : null;
    }
    if (esistente) {
      try {
        await copiaNumeroDallaMiscelaSeManca(frutteto, esistente, lavoro);
      } catch (error) {
        console.warn('[TRATTAMENTI-FRUTTETO] numero dalla miscela non copiato:', error);
      }
      return esistente.id;
    }
    const dataTrattamento = lavoro.dataInizio instanceof Date ? lavoro.dataInizio : (lavoro.dataInizio?.toDate ? lavoro.dataInizio.toDate() : new Date());
    const operatore = lavoro.caposquadraId || lavoro.operaioId || null;
    const superficiePiena = superficieComeScarico(lavoro, terreno);
    const trattamentoData = {
      fruttetoId: frutteto.id,
      lavoroId,
      data: dataTrattamento,
      prodotto: '',
      dosaggio: '',
      tipoTrattamento: inferTipoTrattamentoColturaFromTipoLavoroNome(lavoro.tipoLavoro || ''),
      operatore,
      superficieTrattata: arrotonda(superficiePiena, 2),
      superficieDaAnagrafeTerreno: superficiePiena != null,
      costoProdotto: 0,
      note: noteTrattamentoConMiscelaLavoro(`Trattamento creato da lavoro: ${lavoro.nome || lavoroId}`, lavoro.note)
    };
    if (trattamentoData.superficieTrattata == null || !Number.isFinite(trattamentoData.superficieTrattata)) {
      delete trattamentoData.superficieTrattata;
    }
    const daMiscela = righeTrattamentoDaMiscela(lavoro.miscelaPrevista, superficiePiena);
    if (daMiscela.prodotti.length) {
      const conCosti = applicaCostiDaAnagrafica(daMiscela.prodotti, await caricaAnagraficaProdotti());
      trattamentoData.prodotti = righeSenzaCampiVuoti(conCosti.prodotti);
      trattamentoData.costoProdotto = conCosti.costoProdotto;
      trattamentoData.acquaEttolitriPerEttaro = daMiscela.acquaEttolitriPerEttaro;
      trattamentoData.acquaEttolitriTotali = daMiscela.acquaEttolitriTotali;
      if (daMiscela.capacitaBotteHl != null) trattamentoData.capacitaBotteHl = daMiscela.capacitaBotteHl;
    }
    const trattamento = new TrattamentoFrutteto(trattamentoData);
    trattamento.aggiornaCalcoli();
    const collectionPath = getTrattamentiPath(frutteto.id);
    const trattamentoId = await createDocument(collectionPath, trattamento.toFirestore(), tenantId);
    await aggiornaFruttetoDaTrattamento(frutteto.id, trattamento);
    return trattamentoId;
  } catch (error) {
    console.error('[TRATTAMENTI-FRUTTETO] createTrattamentoFromLavoro:', error);
    return null;
  }
}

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
    if (!terreno) return null;
    const { mapColturaToCategoria } = await import('../../../core/js/attivita-utils.js');
    if (mapColturaToCategoria(terreno.coltura || '') !== 'Frutteto') return null;
    const { getFruttetiByTerreno } = await import('./frutteti-service.js');
    const frutteti = await getFruttetiByTerreno(terreno.id);
    if (!frutteti || frutteti.length === 0) return null;
    const colturaLower = (terreno.coltura || '').toLowerCase();
    const frutteto = frutteti.find(f => (f.specie || '').toLowerCase() === colturaLower) || frutteti[0];
    const trattamentiEsistenti = await getTrattamenti(frutteto.id);
    const esistente = trattamentiEsistenti.find(t => t.attivitaId === attivitaId);
    if (codice === 'trattamenti' && !(await creaRecordFitosanitarioDaLavoroConsentito(codice, options))) {
      return esistente ? esistente.id : null;
    }
    if (esistente) return esistente.id;
    const dataTrattamento = attivita.data instanceof Date ? attivita.data : (attivita.data ? new Date(attivita.data) : new Date());
    const trattamentoData = {
      fruttetoId: frutteto.id,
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
    const trattamento = new TrattamentoFrutteto(trattamentoData);
    trattamento.aggiornaCalcoli();
    const collectionPath = getTrattamentiPath(frutteto.id);
    const trattamentoId = await createDocument(collectionPath, trattamento.toFirestore(), tenantId);
    await aggiornaFruttetoDaTrattamento(frutteto.id, trattamento);
    return trattamentoId;
  } catch (error) {
    console.error('[TRATTAMENTI-FRUTTETO] createTrattamentoFromAttivita:', error);
    return null;
  }
}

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
    await updateTrattamento(found.fruttetoId, found.trattamentoId, updates);
    return found.trattamentoId;
  } catch (error) {
    console.error('[TRATTAMENTI-FRUTTETO] syncTrattamentoFromLavoro:', error);
    return null;
  }
}

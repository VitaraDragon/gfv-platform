/**
 * Trattamento su collezione piatta (seminativo / orticole) creato dal lavoro,
 * stesso aggancio di createTrattamentoFromLavoro di vigneto/frutteto:
 * lavoroId, data, miscela → prodotti, niente scarico magazzino qui.
 *
 * @module shared/js/trattamento-campo-from-lavoro
 */

import { TIPO_LAVORO_CATEGORIA_CODICE } from '../../core/config/app-catalog-seed-data.js';
import { inferTipoTrattamentoColturaFromTipoLavoroNome } from '../../core/config/trattamenti-lavoro-defaults.js';
import {
  applicaCostiDaAnagrafica,
  arrotonda,
  righeSenzaCampiVuoti,
  righeTrattamentoDaMiscela,
  trattamentoHaSoloRigaVuota
} from './registro-trattamenti.js';
import { superficieComeScarico } from './quantita-come-scarico.js';
import { noteTrattamentoConMiscelaLavoro } from './miscela-conferma-operaio.js';
import { operatoreDaLavoro } from './registro-operatore.js';
import { creaRecordFitosanitarioDaLavoroConsentito } from './modulo-trattamenti-gate.js';

const CODICI_TRATTAMENTI = ['trattamenti', 'concimazione'];

/**
 * Superficie trattata da anagrafe terreno, arrotondata a 2 decimali
 * (compatibile con input step=0.01 del registro).
 * @param {{ superficie?: unknown }|null|undefined} terreno
 * @returns {number|null}
 */
export function superficieTrattataDaTerreno(terreno) {
  const n = terreno && terreno.superficie != null ? parseFloat(terreno.superficie) : NaN;
  if (!Number.isFinite(n)) return null;
  return arrotonda(n, 2);
}

function simCodiceCategoria(tipoLavoroNome) {
  if (!tipoLavoroNome) return null;
  const direct = TIPO_LAVORO_CATEGORIA_CODICE[tipoLavoroNome];
  if (direct && CODICI_TRATTAMENTI.includes(direct)) return direct;
  const lower = String(tipoLavoroNome).toLowerCase().trim();
  for (const [nome, cod] of Object.entries(TIPO_LAVORO_CATEGORIA_CODICE)) {
    if (nome.toLowerCase() === lower && CODICI_TRATTAMENTI.includes(cod)) return cod;
  }
  // Tipi come «Concimazione minerale» non sono nella mappa corta: vale la parola nel nome.
  if (lower.includes('concim') || lower.includes('fertirrig')) return 'concimazione';
  if (lower.includes('trattament') || lower.includes('fitosan')) return 'trattamenti';
  return null;
}

/**
 * @param {string} tipoLavoroNome
 * @returns {Promise<boolean>}
 */
async function codiceCategoriaTrattamentiCampo(tipoLavoroNome) {
  try {
    if (!tipoLavoroNome) return null;
    const { getTipoLavoroByNome } = await import('../../core/services/tipi-lavoro-service.js');
    const { getCategoria } = await import('../../core/services/categorie-service.js');
    const tipo = await getTipoLavoroByNome(tipoLavoroNome);
    if (!tipo || !tipo.categoriaId) return simCodiceCategoria(tipoLavoroNome);
    let cat = await getCategoria(tipo.categoriaId);
    if (!cat) return simCodiceCategoria(tipoLavoroNome);
    if (cat.parentId) {
      cat = await getCategoria(cat.parentId);
      if (!cat) return simCodiceCategoria(tipoLavoroNome);
    }
    const cod = String(cat.codice || '').toLowerCase();
    if (CODICI_TRATTAMENTI.includes(cod)) return cod;
    return simCodiceCategoria(tipoLavoroNome);
  } catch (_) {
    return simCodiceCategoria(tipoLavoroNome);
  }
}

export async function isTipoLavoroCategoriaTrattamentiCampo(tipoLavoroNome) {
  const cod = await codiceCategoriaTrattamentiCampo(tipoLavoroNome);
  return cod === 'trattamenti' || cod === 'concimazione';
}

async function caricaAnagraficaProdotti(logPrefix) {
  try {
    const { getAllProdotti } = await import('../../modules/magazzino/services/prodotti-service.js');
    return (await getAllProdotti({ soloAttivi: true })) || [];
  } catch (error) {
    console.warn(`[${logPrefix}] anagrafica prodotti non disponibile:`, error);
    return [];
  }
}

function dataLavoro(lavoro) {
  const raw = lavoro && (lavoro.dataInizio || lavoro.data);
  if (!raw) return new Date();
  if (raw instanceof Date) return raw;
  if (raw && typeof raw.toDate === 'function') return raw.toDate();
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function campagnaLabelDaData(iso) {
  const d = iso ? new Date(iso + 'T12:00:00') : new Date();
  const quando = Number.isNaN(d.getTime()) ? new Date() : d;
  const y = quando.getFullYear();
  const month = quando.getMonth();
  if (month >= 8) return `${y}/${y + 1}`;
  return `${y - 1}/${y}`;
}

function dataIso(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = value && typeof value.toDate === 'function'
    ? value.toDate()
    : (value instanceof Date ? value : new Date(value));
  if (Number.isNaN(date.getTime())) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * @param {object} opts
 * @param {string} opts.collectionName
 * @param {string} opts.lavoroId
 * @param {string} opts.tenantId
 * @param {(docs: object[]) => object[]} [opts.mapDocs]
 * @returns {Promise<{ trattamentoId: string, campagnaId: string|null, trattamento: object }|null>}
 */
export async function findTrattamentoCampoByLavoroId(opts) {
  const { collectionName, lavoroId, tenantId, mapDocs } = opts;
  if (!tenantId || !lavoroId) return null;
  const { getCollectionData } = await import('../../core/services/firebase-service.js');
  let docs = [];
  try {
    docs = await getCollectionData(collectionName, {
      tenantId,
      where: [['lavoroId', '==', lavoroId]]
    });
  } catch (_) {
    const all = await getCollectionData(collectionName, { tenantId });
    docs = (all || []).filter((d) => d && String(d.lavoroId) === String(lavoroId));
  }
  const list = typeof mapDocs === 'function' ? mapDocs(docs || []) : (docs || []);
  const found = list[0];
  if (!found || !found.id) return null;
  return {
    trattamentoId: found.id,
    campagnaId: found.campagnaId || null,
    trattamento: found
  };
}

/**
 * @param {object} opts
 * @returns {Promise<{ trattamentoId: string, campagnaId: string|null, trattamento: object }|null>}
 */
export async function findTrattamentoCampoByAttivitaId(opts) {
  const { collectionName, attivitaId, tenantId, mapDocs } = opts;
  if (!tenantId || !attivitaId) return null;
  const { getCollectionData } = await import('../../core/services/firebase-service.js');
  let docs = [];
  try {
    docs = await getCollectionData(collectionName, {
      tenantId,
      where: [['attivitaId', '==', attivitaId]]
    });
  } catch (_) {
    const all = await getCollectionData(collectionName, { tenantId });
    docs = (all || []).filter((d) => d && String(d.attivitaId) === String(attivitaId));
  }
  const list = typeof mapDocs === 'function' ? mapDocs(docs || []) : (docs || []);
  const found = list[0];
  if (!found || !found.id) return null;
  return {
    trattamentoId: found.id,
    campagnaId: found.campagnaId || null,
    trattamento: found
  };
}

/**
 * @param {object} opts
 * @param {string} opts.collectionName
 * @param {string} opts.logPrefix
 * @param {string} opts.lavoroId
 * @param {string} opts.tenantId
 * @param {() => Promise<object[]>} opts.loadCampagne
 * @param {(label: string) => ({ inizio: string, fine: string }|null)} opts.intervalloCampagna
 * @param {(ctx: {
 *   campagne: object[],
 *   terrenoId: string,
 *   dataIso: string,
 *   intervalloCampagna: (label: string) => ({ inizio: string, fine: string }|null),
 *   lavoro: object
 * }) => object|null|undefined} [opts.resolveCampagna] override risoluzione campagna (default: primo match terreno+annata)
 * @param {new (data: object) => { toFirestore: () => object, id?: string|null }} opts.Model
 * @param {(docs: object[]) => object[]} [opts.mapDocs]
 * @returns {Promise<string|null>}
 */
export async function createTrattamentoCampoFromLavoro(opts) {
  const {
    collectionName,
    logPrefix,
    lavoroId,
    tenantId,
    loadCampagne,
    intervalloCampagna,
    resolveCampagna,
    Model,
    mapDocs
  } = opts;
  if (!tenantId || !lavoroId) return null;

  const { getLavoro } = await import('../../core/services/lavori-service.js');
  const lavoro = await getLavoro(lavoroId);
  if (!lavoro) return null;
  const codice = await codiceCategoriaTrattamentiCampo(lavoro.tipoLavoro || '');
  if (codice !== 'trattamenti' && codice !== 'concimazione') return null;
  if (!lavoro.terrenoId) return null;

  const esistente = await findTrattamentoCampoByLavoroId({
    collectionName,
    lavoroId,
    tenantId,
    mapDocs
  });
  const gate = opts.gate || {};
  if (codice === 'trattamenti' && !(await creaRecordFitosanitarioDaLavoroConsentito(codice, gate))) {
    return esistente ? esistente.trattamentoId : null;
  }
  if (esistente) {
    await syncTrattamentoCampoFromLavoro({
      collectionName,
      logPrefix,
      lavoroId,
      tenantId,
      Model,
      mapDocs,
      found: esistente
    });
    return esistente.trattamentoId;
  }

  const dataTrattamento = dataLavoro(lavoro);
  const iso = dataIso(dataTrattamento);
  const campagne = await loadCampagne();
  const campagna = typeof resolveCampagna === 'function'
    ? resolveCampagna({
      campagne: campagne || [],
      terrenoId: lavoro.terrenoId,
      dataIso: iso,
      intervalloCampagna,
      lavoro
    })
    : (campagne || []).find((c) => {
      if (String(c.terrenoId || '') !== String(lavoro.terrenoId)) return false;
      const range = intervalloCampagna(c.campagna);
      return !!(range && iso && iso >= range.inizio && iso <= range.fine);
    });
  const campagnaRisolta = campagna && campagna.id
    ? campagna
    : { id: null, campagna: campagnaLabelDaData(iso) };
  if (!campagna || !campagna.id) {
    console.info(`[${logPrefix}] createFromLavoro: nessuna campagna per terreno/data, uso etichetta calcolata`, lavoro.terrenoId, iso);
  }

  const { getTerreno } = await import('../../core/services/terreni-service.js');
  const terreno = await getTerreno(lavoro.terrenoId);
  const superficiePiena = superficieComeScarico(lavoro, terreno);
  const superficieTrattata = arrotonda(superficiePiena, 2);
  const operatore = operatoreDaLavoro(lavoro) || '';

  const trattamentoData = {
    campagnaId: campagnaRisolta.id,
    terrenoId: lavoro.terrenoId,
    lavoroId,
    data: iso || dataTrattamento,
    tipoLavoro: String(lavoro.tipoLavoro || '').trim(),
    tipoTrattamento: inferTipoTrattamentoColturaFromTipoLavoroNome(lavoro.tipoLavoro || ''),
    prodotti: [],
    operatore,
    superficieTrattata: superficieTrattata != null ? superficieTrattata : null,
    superficieDaAnagrafeTerreno: superficieTrattata != null,
    costoProdotto: 0,
    note: noteTrattamentoConMiscelaLavoro(
      codice === 'concimazione'
        ? `Concimazione registrata dal lavoro: ${lavoro.nome || lavoroId}`
        : `Trattamento creato da lavoro: ${lavoro.nome || lavoroId}`,
      lavoro.note
    )
  };
  if (trattamentoData.superficieTrattata == null) delete trattamentoData.superficieTrattata;

  const daMiscela = righeTrattamentoDaMiscela(lavoro.miscelaPrevista, superficiePiena);
  if (daMiscela.prodotti.length) {
    const conCosti = applicaCostiDaAnagrafica(daMiscela.prodotti, await caricaAnagraficaProdotti(logPrefix));
    trattamentoData.prodotti = righeSenzaCampiVuoti(conCosti.prodotti);
    trattamentoData.costoProdotto = conCosti.costoProdotto;
    trattamentoData.acquaEttolitriPerEttaro = daMiscela.acquaEttolitriPerEttaro;
    trattamentoData.acquaEttolitriTotali = daMiscela.acquaEttolitriTotali;
    if (daMiscela.capacitaBotteHl != null) trattamentoData.capacitaBotteHl = daMiscela.capacitaBotteHl;
  }

  const { createDocument } = await import('../../core/services/firebase-service.js');
  // Bypass validate (prodotti obbligatori solo al Completa nel form): come vigneto/frutteto.
  const payload = new Model(trattamentoData).toFirestore();
  return createDocument(collectionName, payload, tenantId);
}

/**
 * @param {object} opts
 * @returns {Promise<string|null>}
 */
export async function syncTrattamentoCampoFromLavoro(opts) {
  const {
    collectionName,
    logPrefix,
    lavoroId,
    tenantId,
    Model,
    mapDocs,
    found: foundIn
  } = opts;
  if (!tenantId || !lavoroId) return null;

  const found = foundIn || await findTrattamentoCampoByLavoroId({
    collectionName,
    lavoroId,
    tenantId,
    mapDocs
  });
  if (!found) return null;

  const { getLavoro } = await import('../../core/services/lavori-service.js');
  const lavoro = await getLavoro(lavoroId);
  if (!lavoro) return null;

  const dataTrattamento = dataLavoro(lavoro);
  const iso = dataIso(dataTrattamento);
  const operatore = operatoreDaLavoro(lavoro) || '';
  const updates = {
    data: iso || dataTrattamento,
    operatore,
    tipoLavoro: String(lavoro.tipoLavoro || '').trim() || (found.trattamento.tipoLavoro || '')
  };

  const { getTerreno } = await import('../../core/services/terreni-service.js');
  const terreno = lavoro.terrenoId ? await getTerreno(lavoro.terrenoId) : null;
  const superficiePiena = superficieComeScarico(lavoro, terreno);
  const superficieTrattata = arrotonda(superficiePiena, 2);
  const noteAggiornate = noteTrattamentoConMiscelaLavoro(found.trattamento.note, lavoro.note);
  if (noteAggiornate !== String(found.trattamento.note || '')) updates.note = noteAggiornate;
  if (found.trattamento.superficieDaAnagrafeTerreno && superficieTrattata != null) {
    updates.superficieTrattata = superficieTrattata;
  } else if (found.trattamento.superficieTrattata != null) {
    const arrot = arrotonda(found.trattamento.superficieTrattata, 2);
    if (arrot != null && arrot !== Number(found.trattamento.superficieTrattata)) {
      updates.superficieTrattata = arrot;
    }
  }
  if (lavoro.terrenoId) updates.terrenoId = lavoro.terrenoId;

  if (trattamentoHaSoloRigaVuota(found.trattamento) && lavoro.miscelaPrevista) {
    const supRighe = updates.superficieTrattata != null
      ? updates.superficieTrattata
      : found.trattamento.superficieTrattata;
    const supPiena = found.trattamento.superficieDaAnagrafeTerreno && superficiePiena != null ? superficiePiena : supRighe;
    const daMiscela = righeTrattamentoDaMiscela(
      lavoro.miscelaPrevista,
      Number.isFinite(Number(supPiena)) ? Number(supPiena) : superficiePiena
    );
    if (daMiscela.prodotti.length) {
      const conCosti = applicaCostiDaAnagrafica(daMiscela.prodotti, await caricaAnagraficaProdotti(logPrefix));
      updates.prodotti = conCosti.prodotti;
      updates.costoProdotto = conCosti.costoProdotto;
      if (found.trattamento.acquaEttolitriPerEttaro == null) {
        updates.acquaEttolitriPerEttaro = daMiscela.acquaEttolitriPerEttaro;
      }
      if (found.trattamento.acquaEttolitriTotali == null) {
        updates.acquaEttolitriTotali = daMiscela.acquaEttolitriTotali;
      }
      if (found.trattamento.capacitaBotteHl == null && daMiscela.capacitaBotteHl != null) {
        updates.capacitaBotteHl = daMiscela.capacitaBotteHl;
      }
    }
  }

  const merged = new Model({ ...found.trattamento, ...updates, id: found.trattamentoId });
  const { updateDocument } = await import('../../core/services/firebase-service.js');
  await updateDocument(collectionName, found.trattamentoId, merged.toFirestore(), tenantId);
  return found.trattamentoId;
}

/**
 * Crea la scheda di campo da un'attività di diario standalone (senza lavoro).
 * @param {object} opts
 * @returns {Promise<string|null>}
 */
export async function createTrattamentoCampoFromAttivita(opts) {
  const {
    collectionName,
    logPrefix,
    attivitaId,
    tenantId,
    loadCampagne,
    intervalloCampagna,
    resolveCampagna,
    Model,
    mapDocs
  } = opts;
  if (!tenantId || !attivitaId) return null;

  const { getAttivita } = await import('../../core/services/attivita-service.js');
  const attivita = await getAttivita(attivitaId);
  if (!attivita || attivita.lavoroId) return null;
  const codice = await codiceCategoriaTrattamentiCampo(attivita.tipoLavoro || '');
  if (codice !== 'trattamenti' && codice !== 'concimazione') return null;
  if (!attivita.terrenoId) return null;

  const esistente = await findTrattamentoCampoByAttivitaId({
    collectionName,
    attivitaId,
    tenantId,
    mapDocs
  });
  const gate = opts.gate || {};
  if (codice === 'trattamenti' && !(await creaRecordFitosanitarioDaLavoroConsentito(codice, gate))) {
    return esistente ? esistente.trattamentoId : null;
  }
  if (esistente) return esistente.trattamentoId;

  const dataTrattamento = dataLavoro(attivita);
  const iso = dataIso(attivita.data || dataTrattamento);
  const campagne = await loadCampagne();
  const campagna = typeof resolveCampagna === 'function'
    ? resolveCampagna({
      campagne: campagne || [],
      terrenoId: attivita.terrenoId,
      dataIso: iso,
      intervalloCampagna,
      lavoro: attivita
    })
    : (campagne || []).find((c) => {
      if (String(c.terrenoId || '') !== String(attivita.terrenoId)) return false;
      const range = intervalloCampagna(c.campagna);
      return !!(range && iso && iso >= range.inizio && iso <= range.fine);
    });
  const campagnaRisolta = campagna && campagna.id
    ? campagna
    : { id: null, campagna: campagnaLabelDaData(iso) };
  if (!campagna || !campagna.id) {
    console.info(`[${logPrefix}] createFromAttivita: nessuna campagna per terreno/data, uso etichetta calcolata`, attivita.terrenoId, iso);
  }

  const { getTerreno } = await import('../../core/services/terreni-service.js');
  const terreno = await getTerreno(attivita.terrenoId);
  const superficiePiena = superficieComeScarico(attivita, terreno);
  const superficieTrattata = arrotonda(superficiePiena, 2);

  const trattamentoData = {
    campagnaId: campagnaRisolta.id,
    terrenoId: attivita.terrenoId,
    attivitaId,
    data: iso || dataTrattamento,
    tipoLavoro: String(attivita.tipoLavoro || '').trim(),
    tipoTrattamento: inferTipoTrattamentoColturaFromTipoLavoroNome(attivita.tipoLavoro || ''),
    prodotti: [],
    operatore: attivita.operatore || attivita.userId || '',
    superficieTrattata: superficieTrattata != null ? superficieTrattata : null,
    superficieDaAnagrafeTerreno: superficieTrattata != null,
    costoProdotto: 0,
    note: noteTrattamentoConMiscelaLavoro(
      codice === 'concimazione'
        ? `Concimazione registrata dal diario: ${attivita.tipoLavoro || attivitaId}`
        : `Trattamento creato da attività: ${attivita.tipoLavoro || attivitaId}`,
      attivita.note
    )
  };
  if (trattamentoData.superficieTrattata == null) delete trattamentoData.superficieTrattata;

  const daMiscela = righeTrattamentoDaMiscela(attivita.miscelaPrevista, superficiePiena);
  if (daMiscela.prodotti.length) {
    const conCosti = applicaCostiDaAnagrafica(daMiscela.prodotti, await caricaAnagraficaProdotti(logPrefix));
    trattamentoData.prodotti = righeSenzaCampiVuoti(conCosti.prodotti);
    trattamentoData.costoProdotto = conCosti.costoProdotto;
    trattamentoData.acquaEttolitriPerEttaro = daMiscela.acquaEttolitriPerEttaro;
    trattamentoData.acquaEttolitriTotali = daMiscela.acquaEttolitriTotali;
    if (daMiscela.capacitaBotteHl != null) trattamentoData.capacitaBotteHl = daMiscela.capacitaBotteHl;
  }

  const { createDocument } = await import('../../core/services/firebase-service.js');
  const payload = new Model(trattamentoData).toFirestore();
  return createDocument(collectionName, payload, tenantId);
}

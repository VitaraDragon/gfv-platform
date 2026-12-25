/**
 * Alla chiusura di un lavoro di trattamento: scarico magazzino una sola volta
 * se il modulo Prodotti e Magazzino è attivo e il trattamento non ha ancora movimenti.
 * I prodotti scritti a mano, senza collegamento al magazzino, restano fuori.
 *
 * @module core/services/lavoro-trattamento-scarico-chiusura
 */

import { hasModuleAccess } from './tenant-service.js';
import { getCurrentTenantId } from './tenant-service.js';
import { getDocumentData, updateDocument } from './firebase-service.js';

function idsMovimenti(trattamento) {
  return Array.isArray(trattamento && trattamento.magazzinoMovimentoIds)
    ? trattamento.magazzinoMovimentoIds.filter(Boolean)
    : [];
}

/** Id movimenti già salvati sul lavoro (nome attuale e alias eventuale). */
function idsMovimentiLavoro(lavoro) {
  const daCampo = (campo) => (Array.isArray(campo) ? campo.filter(Boolean) : []);
  return [
    ...daCampo(lavoro && lavoro.magazzinoMovimentoIds),
    ...daCampo(lavoro && lavoro.movimentiMagazzinoIds)
  ];
}

function quantitaRiga(riga) {
  const q = riga && riga.quantita != null ? parseFloat(riga.quantita) : NaN;
  return Number.isFinite(q) ? q : NaN;
}

/** Riga scaricabile: collegata al magazzino e con quantità positiva. */
function rigaValidaPerScarico(riga) {
  return !!(riga && riga.prodottoId && quantitaRiga(riga) > 0);
}

function prodottiValidiPerScarico(prodotti) {
  return (Array.isArray(prodotti) ? prodotti : []).filter(rigaValidaPerScarico);
}

function esitoSkip(motivo, extra = {}) {
  return { eseguito: false, skipped: true, motivo, ...extra };
}

async function trovaTrattamentoCollegato(lavoroId) {
  const tentativi = [
    async () => {
      const { findTrattamentoByLavoroId } = await import('../../modules/vigneto/services/trattamenti-vigneto-service.js');
      const found = await findTrattamentoByLavoroId(lavoroId);
      if (!found) return null;
      return {
        modulo: 'vigneto',
        colturaId: found.vignetoId,
        trattamentoId: found.trattamentoId,
        trattamento: found.trattamento,
        collectionPath: `vigneti/${found.vignetoId}/trattamenti`
      };
    },
    async () => {
      const { findTrattamentoByLavoroId } = await import('../../modules/frutteto/services/trattamenti-frutteto-service.js');
      const found = await findTrattamentoByLavoroId(lavoroId);
      if (!found) return null;
      return {
        modulo: 'frutteto',
        colturaId: found.fruttetoId,
        trattamentoId: found.trattamentoId,
        trattamento: found.trattamento,
        collectionPath: `frutteti/${found.fruttetoId}/trattamenti`
      };
    },
    async () => {
      const { findTrattamentoByLavoroId } = await import('../../modules/seminativo/services/trattamenti-service.js');
      const found = await findTrattamentoByLavoroId(lavoroId);
      if (!found) return null;
      return {
        modulo: 'seminativo',
        colturaId: found.campagnaId || (found.trattamento && found.trattamento.campagnaId) || '',
        trattamentoId: found.trattamentoId,
        trattamento: found.trattamento,
        collectionPath: 'trattamentiSeminativo'
      };
    },
    async () => {
      const { findTrattamentoByLavoroId } = await import('../../modules/orticole/services/trattamenti-service.js');
      const found = await findTrattamentoByLavoroId(lavoroId);
      if (!found) return null;
      return {
        modulo: 'orticole',
        colturaId: found.campagnaId || (found.trattamento && found.trattamento.campagnaId) || '',
        trattamentoId: found.trattamentoId,
        trattamento: found.trattamento,
        collectionPath: 'trattamentiOrticole'
      };
    }
  ];

  for (const cerca of tentativi) {
    try {
      const found = await cerca();
      if (found && found.trattamentoId) return found;
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] ricerca trattamento:', err && err.message);
    }
  }
  return null;
}

async function creaTrattamentoDaLavoro(lavoroId) {
  const tentativi = [
    async () => {
      const { createTrattamentoFromLavoro } = await import('../../modules/vigneto/services/trattamenti-vigneto-service.js');
      return createTrattamentoFromLavoro(lavoroId);
    },
    async () => {
      const { createTrattamentoFromLavoro } = await import('../../modules/frutteto/services/trattamenti-frutteto-service.js');
      return createTrattamentoFromLavoro(lavoroId);
    },
    async () => {
      const { createTrattamentoFromLavoro } = await import('../../modules/seminativo/services/trattamenti-service.js');
      return createTrattamentoFromLavoro(lavoroId);
    },
    async () => {
      const { createTrattamentoFromLavoro } = await import('../../modules/orticole/services/trattamenti-service.js');
      return createTrattamentoFromLavoro(lavoroId);
    }
  ];

  for (const crea of tentativi) {
    try {
      const id = await crea();
      if (id) return id;
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] creazione trattamento:', err && err.message);
    }
  }
  return null;
}

async function superficiePerMiscela(lavoro) {
  const { superficieRealeLavoro } = await import('../../shared/js/registro-trattamenti.js');
  const daLavoro = superficieRealeLavoro(lavoro, null);
  if (daLavoro != null) return daLavoro;
  const superficieLavoro = Number(lavoro && (lavoro.superficie != null ? lavoro.superficie : lavoro.superficieHa));
  if (Number.isFinite(superficieLavoro) && superficieLavoro > 0) return superficieLavoro;
  if (lavoro && lavoro.terrenoId) {
    try {
      const { getTerreno } = await import('./terreni-service.js');
      const terreno = await getTerreno(lavoro.terrenoId);
      return superficieRealeLavoro(lavoro, terreno);
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] lettura terreno:', err && err.message);
    }
  }
  return null;
}

async function riempiProdottiDaMiscelaSeMancano(found, lavoro) {
  if (prodottiValidiPerScarico(found.trattamento && found.trattamento.prodotti).length) {
    return found;
  }
  const miscela = lavoro && lavoro.miscelaPrevista;
  if (!miscela) return found;

  const { righeTrattamentoDaMiscela } = await import('../../shared/js/registro-trattamenti.js');
  const superficie = await superficiePerMiscela(lavoro);
  const daMiscela = righeTrattamentoDaMiscela(miscela, superficie);
  if (!daMiscela.prodotti.length) return found;

  const prodotti = daMiscela.prodotti;
  const tenantId = getCurrentTenantId();
  if (tenantId && found.collectionPath && found.trattamentoId) {
    await updateDocument(found.collectionPath, found.trattamentoId, { prodotti }, tenantId);
  }
  found.trattamento = { ...(found.trattamento || {}), prodotti };
  return found;
}

function dataScaricoDaLavoro(lavoro) {
  if (!lavoro) return new Date();
  return lavoro.dataInizio || lavoro.dataFine || lavoro.data || new Date();
}

async function lavoroEUnTrattamento(lavoro) {
  const tipo = lavoro && (lavoro.tipoLavoro || lavoro.tipo || '');
  const { tipoLavoroETrattamento } = await import('../../shared/js/registro-trattamenti-lavoro.js');
  if (tipoLavoroETrattamento(tipo)) return true;
  const prodotti = lavoro && lavoro.miscelaPrevista && lavoro.miscelaPrevista.prodotti;
  return Array.isArray(prodotti) && prodotti.length > 0;
}

/**
 * Scarico diretto dalla miscela del lavoro, quando non esiste una scheda
 * Vigneto/Frutteto/Seminativo/Orticole collegata.
 */
async function scaricaDirettoDaLavoro(lavoro, lavoroId) {
  const tenantId = getCurrentTenantId();
  let lavoroLetto = lavoro || {};
  if (tenantId) {
    try {
      const fresco = await getDocumentData('lavori', lavoroId, tenantId);
      if (fresco) lavoroLetto = { ...lavoroLetto, ...fresco, id: lavoroId };
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] rilettura lavoro:', err && err.message);
    }
  }

  const giaScaricato = idsMovimentiLavoro(lavoroLetto);
  if (giaScaricato.length) {
    return { eseguito: false, skipped: true, motivo: 'gia-scaricato', movimentoIds: giaScaricato };
  }

  const { righeTrattamentoDaMiscela } = await import('../../shared/js/registro-trattamenti.js');
  const superficie = await superficiePerMiscela(lavoroLetto);
  const daMiscela = righeTrattamentoDaMiscela(lavoroLetto.miscelaPrevista, superficie);
  const prodotti = prodottiValidiPerScarico(daMiscela.prodotti);
  if (!prodotti.length) {
    return esitoSkip('nessun-prodotto-magazzino');
  }

  const { syncScarichiMagazzinoTrattamento } = await import('../../modules/magazzino/services/trattamento-scarico-magazzino-service.js');
  const esito = await syncScarichiMagazzinoTrattamento({
    modulo: 'lavoro',
    colturaId: lavoroLetto.terrenoId || '',
    trattamentoId: lavoroId,
    dataTrattamento: dataScaricoDaLavoro(lavoroLetto),
    lavoroId,
    attivitaId: null,
    prodotti,
    registraScaricoMagazzino: true,
    previousMovimentoIds: [],
    categoria: 'trattamenti'
  });

  if (esito && esito.saltato) {
    return esitoSkip('scarico-saltato', { movimentoIds: esito.movimentoIds || [] });
  }

  const movimentoIds = (esito && esito.movimentoIds) || [];
  if (!movimentoIds.length) {
    return esitoSkip('scarico-saltato');
  }

  if (tenantId) {
    await updateDocument('lavori', lavoroId, { magazzinoMovimentoIds: movimentoIds }, tenantId);
  }

  return { eseguito: true, skipped: false, movimentoIds };
}

/**
 * @param {object} lavoro
 * @param {{ lavoroId?: string }} [opts]
 * @returns {Promise<{ eseguito: boolean, skipped: boolean, motivo?: string, movimentoIds?: string[] }>}
 */
export async function scaricaMagazzinoSeTrattamentoChiuso(lavoro, opts = {}) {
  try {
    const lavoroId = String((opts && opts.lavoroId) || (lavoro && lavoro.id) || '').trim();
    if (!lavoroId) return esitoSkip('lavoro-mancante');

    const hasMagazzino = await hasModuleAccess('magazzino');
    if (!hasMagazzino) return esitoSkip('modulo-magazzino-spento');

    let found = await trovaTrattamentoCollegato(lavoroId);
    if (!found) {
      await creaTrattamentoDaLavoro(lavoroId);
      found = await trovaTrattamentoCollegato(lavoroId);
    }
    if (!found) {
      if (!(await lavoroEUnTrattamento(lavoro))) return esitoSkip('non-trattamento');
      return scaricaDirettoDaLavoro(lavoro, lavoroId);
    }

    const giaScaricato = idsMovimenti(found.trattamento);
    if (giaScaricato.length) {
      return { eseguito: true, skipped: true, motivo: 'gia-scaricato', movimentoIds: giaScaricato };
    }

    found = await riempiProdottiDaMiscelaSeMancano(found, lavoro);

    const prodotti = prodottiValidiPerScarico(found.trattamento && found.trattamento.prodotti);
    if (!prodotti.length) {
      return esitoSkip('nessun-prodotto-magazzino');
    }

    const { syncScarichiMagazzinoTrattamento } = await import('../../modules/magazzino/services/trattamento-scarico-magazzino-service.js');
    const esito = await syncScarichiMagazzinoTrattamento({
      modulo: found.modulo,
      colturaId: found.colturaId,
      trattamentoId: found.trattamentoId,
      dataTrattamento: found.trattamento.data,
      lavoroId,
      attivitaId: found.trattamento.attivitaId || null,
      prodotti: found.trattamento.prodotti,
      registraScaricoMagazzino: true,
      previousMovimentoIds: [],
      categoria: 'trattamenti'
    });

    if (esito && esito.saltato) {
      return esitoSkip('scarico-saltato', { movimentoIds: esito.movimentoIds || [] });
    }

    const movimentoIds = (esito && esito.movimentoIds) || [];
    if (!movimentoIds.length) {
      return esitoSkip('scarico-saltato');
    }

    const tenantId = getCurrentTenantId();
    if (tenantId) {
      await updateDocument(
        found.collectionPath,
        found.trattamentoId,
        { magazzinoMovimentoIds: movimentoIds, magazzinoScaricoStornatoIl: null },
        tenantId
      );
    }

    return { eseguito: true, skipped: false, movimentoIds };
  } catch (err) {
    console.warn('[scarico-chiusura-lavoro] scarico:', err && err.message);
    return esitoSkip('errore-scrittura');
  }
}

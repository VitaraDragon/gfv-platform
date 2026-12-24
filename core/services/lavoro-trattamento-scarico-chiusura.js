/**
 * Alla chiusura di un lavoro di trattamento: scarico magazzino una sola volta
 * se il modulo Prodotti e Magazzino è attivo e il trattamento non ha ancora movimenti.
 * I prodotti scritti a mano, senza collegamento al magazzino, restano fuori.
 *
 * @module core/services/lavoro-trattamento-scarico-chiusura
 */

import { hasModuleAccess } from './tenant-service.js';
import { getCurrentTenantId } from './tenant-service.js';
import { updateDocument } from './firebase-service.js';

function idsMovimenti(trattamento) {
  return Array.isArray(trattamento && trattamento.magazzinoMovimentoIds)
    ? trattamento.magazzinoMovimentoIds.filter(Boolean)
    : [];
}

function prodottiCollegatiAlMagazzino(prodotti) {
  return (Array.isArray(prodotti) ? prodotti : []).filter((riga) => riga && riga.prodottoId);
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

/**
 * @param {object} lavoro
 * @param {{ lavoroId?: string }} [opts]
 * @returns {Promise<{ skipped: boolean, motivo?: string, movimentoIds?: string[] }>}
 */
export async function scaricaMagazzinoSeTrattamentoChiuso(lavoro, opts = {}) {
  const lavoroId = String((opts && opts.lavoroId) || (lavoro && lavoro.id) || '').trim();
  if (!lavoroId) return { skipped: true, motivo: 'lavoro-mancante' };

  const hasMagazzino = await hasModuleAccess('magazzino');
  if (!hasMagazzino) return { skipped: true, motivo: 'modulo-magazzino-spento' };

  const found = await trovaTrattamentoCollegato(lavoroId);
  if (!found) return { skipped: true, motivo: 'trattamento-assente' };

  const giaScaricato = idsMovimenti(found.trattamento);
  if (giaScaricato.length) {
    return { skipped: true, motivo: 'gia-scaricato', movimentoIds: giaScaricato };
  }

  const prodotti = prodottiCollegatiAlMagazzino(found.trattamento && found.trattamento.prodotti);
  if (!prodotti.length) {
    return { skipped: true, motivo: 'nessun-prodotto-magazzino' };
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
    return { skipped: true, motivo: 'scarico-saltato', movimentoIds: esito.movimentoIds || [] };
  }

  const movimentoIds = (esito && esito.movimentoIds) || [];
  const tenantId = getCurrentTenantId();
  if (movimentoIds.length && tenantId) {
    await updateDocument(
      found.collectionPath,
      found.trattamentoId,
      { magazzinoMovimentoIds: movimentoIds, magazzinoScaricoStornatoIl: null },
      tenantId
    );
  }

  return { skipped: false, movimentoIds };
}

/**
 * Applica le proposte confermate (crea / aggiorna terreni).
 * Nessun salvataggio avviene senza passare da qui dopo conferma esplicita.
 * @module core/services/pcg-import/pcg-apply
 */

import { createTerreno, updateTerreno, getTerreno } from '../terreni-service.js';
import { assertCanCreateTerreno } from '../plan-limits-service.js';
import { getCurrentTenantId } from '../tenant-service.js';
import {
  AZIONE_ABBINA,
  AZIONE_ABBINA_PIU,
  AZIONE_CONTROLLA,
  AZIONE_IGNORA,
  AZIONE_NUOVO
} from './pcg-constants.js';
import { elencoTerrenoIds } from './pcg-propose.js';

/**
 * @param {object} p
 * @returns {boolean}
 */
function isAbbinaSelezionato(p) {
  return (
    p &&
    p.selezionato &&
    (p.azione === AZIONE_ABBINA ||
      p.azione === AZIONE_ABBINA_PIU ||
      p.azione === AZIONE_CONTROLLA) &&
    elencoTerrenoIds(p).length > 0
  );
}

/**
 * @param {Array<object>} proposte - righe con azione/selezione già scelte dall'utente
 * @param {{ dryRun?: boolean }} [opts]
 * @returns {Promise<{ creati: number, abbinati: number, ignorati: number, errori: Array<object>, idsCreati: string[] }>}
 */
export async function applyProposteImport(proposte, opts = {}) {
  const dryRun = !!opts.dryRun;
  const result = {
    creati: 0,
    abbinati: 0,
    ignorati: 0,
    errori: [],
    idsCreati: []
  };

  const daCreare = (proposte || []).filter(
    (p) => p && p.selezionato && p.azione === AZIONE_NUOVO
  );
  const daAbbinare = (proposte || []).filter((p) => isAbbinaSelezionato(p));
  const ignorati = (proposte || []).filter(
    (p) => !p || !p.selezionato || p.azione === AZIONE_IGNORA
  );
  result.ignorati = ignorati.length;

  if (!dryRun && daCreare.length > 0) {
    const tenantId = getCurrentTenantId();
    for (let i = 0; i < daCreare.length; i += 1) {
      const limitCheck = await assertCanCreateTerreno(tenantId);
      if (!limitCheck.ok) {
        result.errori.push({
          tipo: 'limite',
          messaggio: limitCheck.message || 'Hai raggiunto il limite di terreni del piano',
          rimanenti: daCreare.length - i
        });
        break;
      }
      const riga = daCreare[i];
      try {
        const id = await createTerreno(buildNuovoTerrenoPayload(riga));
        result.creati += 1;
        result.idsCreati.push(id);
      } catch (err) {
        result.errori.push({
          tipo: 'create',
          idAppezzamento: riga.idAppezzamento,
          messaggio: err.message || String(err)
        });
      }
    }
  } else if (dryRun) {
    result.creati = daCreare.length;
  }

  for (const riga of daAbbinare) {
    const ids = elencoTerrenoIds(riga);
    if (dryRun) {
      // Conta l'appezzamento, non i singoli terreni
      result.abbinati += 1;
      continue;
    }
    let ok = true;
    for (const terrenoId of ids) {
      try {
        const updates = await buildUpdatePayload({ ...riga, terrenoId });
        if (Object.keys(updates).length > 0) {
          await updateTerreno(terrenoId, updates);
        }
      } catch (err) {
        ok = false;
        result.errori.push({
          tipo: 'update',
          idAppezzamento: riga.idAppezzamento,
          terrenoId,
          messaggio: err.message || String(err)
        });
      }
    }
    if (ok) result.abbinati += 1;
  }

  return result;
}

/**
 * @param {object} riga
 */
export function buildNuovoTerrenoPayload(riga) {
  return {
    nome: (riga.nome || riga.nomeProposto || 'Terreno').trim(),
    superficie: Number(riga.superficieGrafica) > 0 ? Number(riga.superficieGrafica) : null,
    polygonCoords: riga.polygonCoords || null,
    coordinate: riga.coordinate || null,
    coltura: riga.colturaGfv || null,
    comuneCatastale: riga.comuneCatastale || null,
    foglio: riga.foglio ?? null,
    particella: riga.particella ?? null,
    subalterno: riga.subalterno ?? null,
    idPcg: riga.idPcg || null,
    idAppezzamentoPcg: riga.idAppezzamento || null,
    codiceColturaPcg: riga.colturaCodice || null
  };
}

/**
 * Costruisce l'update: di base solo catastali (+ confine se manca).
 * Sovrascritture solo con flag espliciti.
 * @param {object} riga
 * @param {object} [terrenoEsistente] - se omesso, carica da getTerreno
 */
export async function buildUpdatePayload(riga, terrenoEsistente) {
  const esistente = terrenoEsistente || (await getTerreno(riga.terrenoId));
  if (!esistente) {
    throw new Error('Terreno da abbinare non trovato');
  }
  return buildUpdatePayloadFromEsistente(riga, esistente);
}

/**
 * @param {object} riga
 * @param {object} esistente
 */
export function buildUpdatePayloadFromEsistente(riga, esistente) {
  const updates = {};

  if (riga.addCatastali !== false) {
    if (riga.comuneCatastale) updates.comuneCatastale = riga.comuneCatastale;
    if (riga.foglio != null && riga.foglio !== '') updates.foglio = riga.foglio;
    if (riga.particella != null && riga.particella !== '') updates.particella = riga.particella;
    if (riga.subalterno != null && riga.subalterno !== '') updates.subalterno = riga.subalterno;
    if (riga.idPcg) updates.idPcg = riga.idPcg;
    if (riga.idAppezzamento) updates.idAppezzamentoPcg = riga.idAppezzamento;
    if (riga.colturaCodice) updates.codiceColturaPcg = riga.colturaCodice;
  }

  const hasPolygon =
    Array.isArray(esistente.polygonCoords) && esistente.polygonCoords.length >= 3;

  if (riga.overwriteConfine) {
    if (riga.polygonCoords) updates.polygonCoords = riga.polygonCoords;
    if (riga.coordinate) updates.coordinate = riga.coordinate;
  } else if (riga.addConfineSeManca !== false && !hasPolygon && riga.polygonCoords) {
    updates.polygonCoords = riga.polygonCoords;
    if (riga.coordinate) updates.coordinate = riga.coordinate;
  }

  if (riga.overwriteNome && riga.nome) {
    updates.nome = String(riga.nome).trim();
  }
  if (riga.overwriteSuperficie && Number(riga.superficieGrafica) > 0) {
    updates.superficie = Number(riga.superficieGrafica);
  }

  return updates;
}

/**
 * Verifica che nessuna proposta provochi salvataggio se non selezionata / conferma.
 * Utile nei test.
 * @param {Array<object>} proposte
 */
export function contaAzioniSelezionate(proposte) {
  let creati = 0;
  let abbinati = 0;
  let ignorati = 0;
  (proposte || []).forEach((p) => {
    if (!p || !p.selezionato || p.azione === AZIONE_IGNORA) {
      ignorati += 1;
      return;
    }
    if (p.azione === AZIONE_NUOVO) creati += 1;
    else if (isAbbinaSelezionato(p)) abbinati += 1;
    else ignorati += 1;
  });
  return { creati, abbinati, ignorati };
}

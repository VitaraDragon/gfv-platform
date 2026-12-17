/**
 * Proposte di abbinamento / creazione per ogni appezzamento.
 * @module core/services/pcg-import/pcg-propose
 */

import {
  AZIONE_ABBINA,
  AZIONE_CONTROLLA,
  AZIONE_IGNORA,
  AZIONE_NUOVO,
  SOGLIA_SOVRAPPOSIZIONE
} from './pcg-constants.js';
import {
  isColturaDaIgnorare,
  mapColturaCaaToGfv,
  proponiNomeTerreno,
  parseColturaCaa
} from './pcg-colture.js';
import { findTerreniSovrapposti, areaHa } from './pcg-overlap.js';

/**
 * @param {Array<object>} appezzamenti
 * @param {Array<object>} terreniGfv - aziendali attivi
 * @param {{ colture?: Array|string[] }} [opts]
 * @returns {Promise<Array<object>>}
 */
export async function buildProposteImport(appezzamenti, terreniGfv, opts = {}) {
  const colture = opts.colture || [];
  const terreni = (terreniGfv || []).filter(
    (t) => t && !t.clienteId && t.stato !== 'archiviato'
  );

  const proposte = [];
  for (const app of appezzamenti || []) {
    proposte.push(await buildPropostaRiga(app, terreni, colture));
  }
  return proposte;
}

/**
 * @param {object} app
 * @param {Array<object>} terreni
 * @param {Array} colture
 */
export async function buildPropostaRiga(app, terreni, colture) {
  const colturaCodice = app.colturaCodice || parseColturaCaa(app.colturaRaw).codice;
  const colturaGfv = mapColturaCaaToGfv(app.colturaRaw, colture);
  const superficie =
    Number(app.superficieGrafica) > 0
      ? Number(app.superficieGrafica)
      : areaHa(app.polygonCoords);

  const nomeProposto = proponiNomeTerreno({
    colturaGfv,
    colturaRaw: app.colturaRaw,
    comune: app.comuneCatastale,
    foglio: app.foglio,
    particella: app.particella,
    idAppezzamento: app.idAppezzamento
  });

  const base = {
    idAppezzamento: app.idAppezzamento,
    idPcg: app.idPcg || null,
    colturaRaw: app.colturaRaw || '',
    colturaCodice,
    colturaGfv,
    varieta: app.varieta || null,
    superficieGrafica: superficie,
    polygonCoords: app.polygonCoords || null,
    coordinate: app.coordinate || null,
    comuneCatastale: app.comuneCatastale || null,
    foglio: app.foglio ?? null,
    particella: app.particella ?? null,
    subalterno: app.subalterno ?? null,
    nomeProposto,
    nome: nomeProposto,
    candidati: [],
    terrenoId: null,
    terrenoNome: null,
    // Per abbinamenti: di base non si sovrascrive
    overwriteNome: false,
    overwriteSuperficie: false,
    overwriteConfine: false,
    addCatastali: true,
    addConfineSeManca: true
  };

  if (isColturaDaIgnorare(colturaCodice)) {
    return {
      ...base,
      azione: AZIONE_IGNORA,
      selezionato: false,
      etichettaProposta: 'da ignorare'
    };
  }

  const hits = await findTerreniSovrapposti(app, terreni, SOGLIA_SOVRAPPOSIZIONE);
  base.candidati = hits.map((h) => ({
    id: h.terreno.id,
    nome: h.terreno.nome,
    fraction: h.fraction,
    hasPolygon: Array.isArray(h.terreno.polygonCoords) && h.terreno.polygonCoords.length >= 3
  }));

  if (hits.length === 1) {
    const hit = hits[0];
    const hasPolygon =
      Array.isArray(hit.terreno.polygonCoords) && hit.terreno.polygonCoords.length >= 3;
    return {
      ...base,
      azione: AZIONE_ABBINA,
      selezionato: true,
      terrenoId: hit.terreno.id,
      terrenoNome: hit.terreno.nome,
      overwriteConfine: false,
      addConfineSeManca: !hasPolygon,
      etichettaProposta: `già presente: ${hit.terreno.nome}`
    };
  }

  if (hits.length > 1) {
    return {
      ...base,
      azione: AZIONE_CONTROLLA,
      selezionato: false,
      etichettaProposta: 'da controllare'
    };
  }

  return {
    ...base,
    azione: AZIONE_NUOVO,
    selezionato: true,
    etichettaProposta: 'nuovo terreno da creare'
  };
}

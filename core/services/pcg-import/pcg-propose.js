/**
 * Proposte di abbinamento / creazione per ogni appezzamento.
 * @module core/services/pcg-import/pcg-propose
 */

import {
  AZIONE_ABBINA,
  AZIONE_ABBINA_PIU,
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
 * Elenco univoco di id terreno scelti sulla riga (singolo o multiplo).
 * @param {object} p
 * @returns {string[]}
 */
export function elencoTerrenoIds(p) {
  if (!p) return [];
  const fromList = Array.isArray(p.terrenoIds)
    ? p.terrenoIds.map((id) => (id != null ? String(id) : '')).filter(Boolean)
    : [];
  if (fromList.length) {
    const seen = new Set();
    const out = [];
    for (const id of fromList) {
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
    return out;
  }
  if (p.terrenoId) return [String(p.terrenoId)];
  return [];
}

/**
 * Testo «Questo appezzamento copre N tuoi terreni: A e B».
 * @param {string[]} nomi
 * @returns {string}
 */
export function testoAppezzamentoCopreTerreni(nomi) {
  const lista = (nomi || []).map((n) => String(n || '').trim()).filter(Boolean);
  const n = lista.length;
  if (n === 0) return 'abbina a più terreni';
  if (n === 1) return `Questo appezzamento copre 1 tuo terreno: ${lista[0]}`;
  if (n === 2) {
    return `Questo appezzamento copre 2 tuoi terreni: ${lista[0]} e ${lista[1]}`;
  }
  const last = lista[lista.length - 1];
  const rest = lista.slice(0, -1).join(', ');
  return `Questo appezzamento copre ${n} tuoi terreni: ${rest} e ${last}`;
}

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
    idAppezzamento: app.idAppezzamento,
    nomeDaFile: app.nomeDaFile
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
    terrenoIds: [],
    terrenoSlots: [],
    terrenoNome: null,
    terrenoNomi: [],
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
      terrenoIds: [hit.terreno.id],
      terrenoSlots: [hit.terreno.id],
      terrenoNome: hit.terreno.nome,
      terrenoNomi: [hit.terreno.nome],
      overwriteConfine: false,
      addConfineSeManca: !hasPolygon,
      etichettaProposta: `già presente: ${hit.terreno.nome}`
    };
  }

  if (hits.length > 1) {
    const ids = hits.map((h) => h.terreno.id);
    const nomi = hits.map((h) => h.terreno.nome);
    return {
      ...base,
      azione: AZIONE_ABBINA_PIU,
      selezionato: true,
      terrenoId: ids[0],
      terrenoIds: ids,
      terrenoSlots: ids.slice(),
      terrenoNome: nomi[0],
      terrenoNomi: nomi,
      overwriteConfine: false,
      addConfineSeManca: false,
      etichettaProposta: testoAppezzamentoCopreTerreni(nomi)
    };
  }

  return {
    ...base,
    azione: AZIONE_NUOVO,
    selezionato: true,
    etichettaProposta: 'nuovo terreno da creare'
  };
}

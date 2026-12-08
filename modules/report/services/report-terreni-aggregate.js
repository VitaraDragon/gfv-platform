/**
 * Aggregati puri Report Terreni (per terreno / campagna set–ago).
 * Nessuna I/O: pensato per unit test.
 *
 * @module modules/report/services/report-terreni-aggregate
 */

import {
  euro,
  dataIsoFromAny,
  sumCostsFromRows
} from './report-economici-aggregate.js';
import {
  aggregaRicaviPerModulo,
  quotaStimataConferimenti,
  NOTA_RICAVI_RACCOLTA
} from './report-ricavi-registro.js';
import {
  costiAreaFromSum,
  margineDaRicaviECosti,
  confrontoMetrica,
  confrontoAnnate,
  chartRicaviBarValue
} from './report-sintesi-aggregate.js';
import { noteOreSenzaTariffa } from './report-labour-tariffe-resolve.js';
import {
  filterVendemmieInRange,
  produzioneEResa,
  AVVISO_SENZA_VENDITE
} from './report-vigneto-aggregate.js';
import { kgToQ } from './report-frutteto-aggregate.js';
import { buildCampagne } from '../js/report-time-range.js';
import { hrefWithPeriodo } from '../js/report-periodo-stato.js';

export {
  buildCampagne,
  confrontoMetrica,
  confrontoAnnate,
  costiAreaFromSum,
  margineDaRicaviECosti,
  chartRicaviBarValue,
  filterVendemmieInRange,
  produzioneEResa,
  kgToQ,
  AVVISO_SENZA_VENDITE
};

export const FAMIGLIA_SENZA_COLTURA = 'senza_coltura';

export const LABEL_SENZA_COLTURA = 'Senza coltura / altre colture';

export const AVVISO_DIVERSO_SINTESI =
  'Perimetro diverso dalla Sintesi: qui entrano tutti i terreni, anche senza campagna o con altra coltura, che la Sintesi conta in «Altri costi». Il periodo è condiviso con gli altri report.';

export const NOTA_CAMPAGNA_VS_ANNATA =
  'Il periodo è condiviso con Sintesi e Vigneto (stesso selettore). La differenza resta il perimetro: qui entrano tutti i terreni aziendali.';

/** Destinazioni commerciali seminativo/orticole (avviso senza vendite). */
export const DESTINAZIONI_COMMERCIALI = new Set([
  'vendita',
  'industria',
  'mercato'
]);

/**
 * @param {string|null|undefined} famiglia
 * @param {{ vigneto?: boolean, frutteto?: boolean, seminativo?: boolean, orticole?: boolean }} famiglieAttive
 * @returns {string}
 */
export function resolveFamigliaGruppo(famiglia, famiglieAttive = {}) {
  const f = String(famiglia || '').toLowerCase();
  if (f === 'vigneto' && famiglieAttive.vigneto) return 'vigneto';
  if (f === 'frutteto' && famiglieAttive.frutteto) return 'frutteto';
  if (f === 'seminativo' && famiglieAttive.seminativo) return 'seminativo';
  if (f === 'orticole' && famiglieAttive.orticole) return 'orticole';
  return FAMIGLIA_SENZA_COLTURA;
}

/**
 * @param {string|null|undefined} famigliaGruppo
 */
export function labelFamigliaGruppo(famigliaGruppo) {
  const f = String(famigliaGruppo || '').toLowerCase();
  if (f === 'vigneto') return 'Vigneto';
  if (f === 'frutteto') return 'Frutteto';
  if (f === 'seminativo') return 'Seminativo';
  if (f === 'orticole') return 'Orticole';
  return LABEL_SENZA_COLTURA;
}

/**
 * @param {object} t classificazione terreno
 */
export function labelTerreno(t) {
  if (!t) return 'Terreno';
  const base = String(t.terrenoNome || t.nome || t.label || t.podere || '').trim();
  if (base) return base;
  const id = t.terrenoId != null ? String(t.terrenoId) : (t.id != null ? String(t.id) : '');
  return id ? `Terreno ${id.slice(0, 6)}` : 'Terreno';
}

/**
 * @param {object} t
 * @returns {string}
 */
export function terrenoIdOf(t) {
  if (!t) return '';
  if (t.terrenoId != null) return String(t.terrenoId);
  if (t.id != null) return String(t.id);
  return '';
}

/**
 * @param {string|null|undefined} destinazione
 */
export function isDestinazioneCommerciale(destinazione) {
  const d = String(destinazione || '').trim().toLowerCase();
  return DESTINAZIONI_COMMERCIALI.has(d);
}

/**
 * @param {object} t
 * @param {string} famigliaGruppo
 * @returns {string|null}
 */
export function avvisoAnagraficaTerreno(t, famigliaGruppo) {
  if (!t) return null;
  const stato = String(t.stato || t.statoAnagrafica || '').toLowerCase();
  const coltura = String(t.coltura || t.colturaCategoria || 'n/d').trim() || 'n/d';
  if (stato === 'senza_anagrafica') {
    return `Terreno ${coltura} senza campagna in anagrafica: costi e ore entrano nei totali; ricavi, produzione e margine non calcolabili.`;
  }
  if (
    stato === 'coltura_non_riconosciuta'
    || stato === 'modulo_inattivo'
    || famigliaGruppo === FAMIGLIA_SENZA_COLTURA
  ) {
    if (famigliaGruppo === FAMIGLIA_SENZA_COLTURA || stato === 'coltura_non_riconosciuta' || stato === 'modulo_inattivo') {
      return `Coltura non riconosciuta o senza modulo dedicato (${coltura}): costi e ore entrano nei totali; ricavi, produzione e margine non calcolabili.`;
    }
  }
  return null;
}

/**
 * Somma produzione q da elenco raccolte (già in q).
 * @param {object[]} list
 * @param {(r: object) => number|null|undefined} qtyFn
 */
function sumProduzioneQ(list, qtyFn) {
  let prod = 0;
  let any = false;
  for (const r of list || []) {
    const q = Number(qtyFn(r));
    if (!Number.isFinite(q) || q <= 0) continue;
    prod += q;
    any = true;
  }
  return any ? (euro(prod) || 0) : null;
}

/**
 * @param {number|null} produzioneQ
 * @param {number|null|undefined} ettari
 */
export function resaDaProduzioneEEttari(produzioneQ, ettari) {
  const ha = Number(ettari);
  if (produzioneQ == null || !ha || ha <= 0 || Number.isNaN(ha)) return null;
  return euro(Number(produzioneQ) / ha);
}

/**
 * Costruisce i dati Report Terreni per una campagna.
 *
 * @param {object} input
 */
export function buildTerreniCampagna(input = {}) {
  const hasParco = !!input.hasParco;
  const startIso = String(input.startIso || '').slice(0, 10);
  const endIso = String(input.endIso || '').slice(0, 10);
  const includeCosti = input.includeCosti !== false;
  const entrateDisponibili = input.entrateDisponibili !== false;
  const consegneDisponibili = input.consegneDisponibili !== false;
  const economiciDisponibili = input.economiciDisponibili !== false;
  const vendemmieDisponibili = input.vendemmieDisponibili !== false;
  const raccolteDisponibili = input.raccolteDisponibili !== false;
  const famiglieAttive = input.famiglieAttive || {};
  const terreni = Array.isArray(input.terreni) ? input.terreni : [];
  const impianti = input.impianti || {};
  const vigneti = Array.isArray(impianti.vigneti) ? impianti.vigneti : [];
  const frutteti = Array.isArray(impianti.frutteti) ? impianti.frutteti : [];
  const raccolte = input.raccolte || {};
  const raccolteSem = Array.isArray(raccolte.seminativo) ? raccolte.seminativo : [];
  const raccolteOrt = Array.isArray(raccolte.orticole) ? raccolte.orticole : [];
  const raccolteFru = Array.isArray(raccolte.frutteto) ? raccolte.frutteto : [];
  const vendemmieAll = Array.isArray(input.vendemmie) ? input.vendemmie : [];
  const entrate = Array.isArray(input.entrate) ? input.entrate : [];
  const consegne = Array.isArray(input.consegne) ? input.consegne : [];
  const rows = Array.isArray(input.economiciRows) ? input.economiciRows : [];

  /** @type {string[]} */
  const notes = [];

  /** @type {Map<string, object>} */
  const terrenoIndex = new Map();
  for (const t of terreni) {
    const id = terrenoIdOf(t);
    if (id) terrenoIndex.set(id, t);
  }
  const terrenoIds = new Set(terrenoIndex.keys());

  /** vignetoId → terrenoId */
  const vignetoToTerreno = new Map();
  /** fruttetoId → terrenoId */
  const fruttetoToTerreno = new Map();
  /** terrenoId → impianti */
  const impiantiByTerreno = new Map();

  for (const v of vigneti) {
    if (!v || v.id == null) continue;
    const tid = v.terrenoId != null ? String(v.terrenoId) : '';
    vignetoToTerreno.set(String(v.id), tid);
    if (!tid || !terrenoIds.has(tid)) continue;
    const list = impiantiByTerreno.get(tid) || { vigneti: [], frutteti: [] };
    list.vigneti.push(v);
    impiantiByTerreno.set(tid, list);
  }
  for (const f of frutteti) {
    if (!f || f.id == null) continue;
    const tid = f.terrenoId != null ? String(f.terrenoId) : '';
    fruttetoToTerreno.set(String(f.id), tid);
    if (!tid || !terrenoIds.has(tid)) continue;
    const list = impiantiByTerreno.get(tid) || { vigneti: [], frutteti: [] };
    list.frutteti.push(f);
    impiantiByTerreno.set(tid, list);
  }

  // Terreni «senza coltura / altre» (o senza anagrafica): ricavi non nei totali, ma in nota
  /** @type {Set<string>} */
  const terrenoIdsSenza = new Set();
  for (const t of terreni) {
    const id = terrenoIdOf(t);
    if (!id) continue;
    const famigliaClassificata = String(t.famiglia || '').toLowerCase() || null;
    const famigliaGruppo = resolveFamigliaGruppo(famigliaClassificata, famiglieAttive);
    const stato = String(t.stato || t.statoAnagrafica || '').toLowerCase();
    const isSenza = famigliaGruppo === FAMIGLIA_SENZA_COLTURA
      || stato === 'senza_anagrafica'
      || stato === 'coltura_non_riconosciuta'
      || stato === 'modulo_inattivo';
    if (isSenza) terrenoIdsSenza.add(id);
  }

  // —— Ricavi / quota (esclusi da una sola chiamata) ——
  /** @type {Map<string, number>} terrenoId → ricavi */
  const ricaviByTerreno = new Map();
  /** @type {Map<string, number>} terrenoId → quota */
  const quotaByTerreno = new Map();
  /** @type {object|null} */
  let esclusi = null;
  /** Vendite su terreno senza coltura o non in elenco (non nei totali). */
  const venditeFuoriTotali = { n: 0, importo: 0 };
  const quotaNotes = {
    nConferimentiSenzaConsegne: 0,
    importoSenzaConsegne: 0,
    nConsegneSenzaIncassi: 0
  };

  /**
   * @param {string} tid
   * @param {number|null|undefined} amount
   * @param {number} [nEntrate]
   */
  const addRicavo = (tid, amount, nEntrate = 1) => {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return;
    const count = Math.max(1, Number(nEntrate) || 1);
    if (!tid || !terrenoIds.has(tid) || terrenoIdsSenza.has(tid)) {
      venditeFuoriTotali.n += count;
      venditeFuoriTotali.importo = euro((venditeFuoriTotali.importo || 0) + n) || 0;
      return;
    }
    ricaviByTerreno.set(tid, euro((ricaviByTerreno.get(tid) || 0) + n) || 0);
  };
  const addQuota = (tid, amount) => {
    if (!tid || !terrenoIds.has(tid) || terrenoIdsSenza.has(tid)) return;
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return;
    quotaByTerreno.set(tid, euro((quotaByTerreno.get(tid) || 0) + n) || 0);
  };

  if (!entrateDisponibili) {
    notes.push('Registro Vendite ed entrate non leggibile: ricavi certi non disponibili.');
  } else {
    // Una sola chiamata per esclusi (modulo terreno filtra solo sue vendite ma conta nNonAttribuite globali)
    const seed = aggregaRicaviPerModulo(entrate, { startIso, endIso, modulo: 'terreno' });
    esclusi = seed.esclusi;
    for (const [id, bucket] of seed.perId.entries()) {
      addRicavo(String(id), bucket && bucket.ricavi, bucket && bucket.nEntrate);
    }
    if (famiglieAttive.vigneto) {
      const aggV = aggregaRicaviPerModulo(entrate, { startIso, endIso, modulo: 'vigneto' });
      for (const [vid, bucket] of aggV.perId.entries()) {
        addRicavo(
          vignetoToTerreno.get(String(vid)) || '',
          bucket && bucket.ricavi,
          bucket && bucket.nEntrate
        );
      }
    }
    if (famiglieAttive.frutteto) {
      const aggF = aggregaRicaviPerModulo(entrate, { startIso, endIso, modulo: 'frutteto' });
      for (const [fid, bucket] of aggF.perId.entries()) {
        addRicavo(
          fruttetoToTerreno.get(String(fid)) || '',
          bucket && bucket.ricavi,
          bucket && bucket.nEntrate
        );
      }
    }
  }

  if (!consegneDisponibili) {
    notes.push('Consegne non leggibili: quota stimata non disponibile.');
  } else if (entrateDisponibili) {
    const mergeQuota = (modulo, idToTerreno) => {
      const q = quotaStimataConferimenti(consegne, entrate, { startIso, endIso, modulo });
      quotaNotes.nConferimentiSenzaConsegne += q.note.nConferimentiSenzaConsegne || 0;
      quotaNotes.importoSenzaConsegne = euro(
        (quotaNotes.importoSenzaConsegne || 0) + (Number(q.note.importoSenzaConsegne) || 0)
      ) || 0;
      quotaNotes.nConsegneSenzaIncassi += q.note.nConsegneSenzaIncassi || 0;
      for (const [id, qb] of q.perId.entries()) {
        const tid = idToTerreno
          ? (idToTerreno.get(String(id)) || '')
          : String(id);
        if (qb && qb.quotaEuro != null) addQuota(tid, qb.quotaEuro);
      }
    };
    mergeQuota('terreno', null);
    if (famiglieAttive.vigneto) mergeQuota('vigneto', vignetoToTerreno);
    if (famiglieAttive.frutteto) mergeQuota('frutteto', fruttetoToTerreno);
  }

  // —— Produzione per terreno ——
  /** @type {Map<string, object[]>} */
  const vendemmieByTerreno = new Map();
  if (vendemmieDisponibili) {
    const inRange = filterVendemmieInRange(vendemmieAll, startIso, endIso);
    for (const vd of inRange) {
      const vid = vd && vd.vignetoId != null ? String(vd.vignetoId) : '';
      const tid = vignetoToTerreno.get(vid) || '';
      if (!tid || !terrenoIds.has(tid)) continue;
      const list = vendemmieByTerreno.get(tid) || [];
      list.push(vd);
      vendemmieByTerreno.set(tid, list);
    }
  } else if (famiglieAttive.vigneto) {
    notes.push('Vendemmie non leggibili: produzione vigneto non disponibile.');
  }

  /** @type {Map<string, object[]>} */
  const raccolteFruByTerreno = new Map();
  /** @type {Map<string, object[]>} */
  const raccolteSemByTerreno = new Map();
  /** @type {Map<string, object[]>} */
  const raccolteOrtByTerreno = new Map();

  const pushRaccoltaInRange = (list, map, getTid) => {
    for (const r of list || []) {
      if (!r) continue;
      const iso = dataIsoFromAny(r.data);
      if (!iso || iso < startIso || iso > endIso) continue;
      const tid = getTid(r);
      if (!tid || !terrenoIds.has(tid)) continue;
      const arr = map.get(tid) || [];
      arr.push(r);
      map.set(tid, arr);
    }
  };

  if (raccolteDisponibili) {
    pushRaccoltaInRange(raccolteFru, raccolteFruByTerreno, (r) => {
      if (r.terrenoId != null) return String(r.terrenoId);
      const fid = r.fruttetoId != null ? String(r.fruttetoId) : '';
      return fruttetoToTerreno.get(fid) || '';
    });
    pushRaccoltaInRange(raccolteSem, raccolteSemByTerreno, (r) => (
      r.terrenoId != null ? String(r.terrenoId) : ''
    ));
    pushRaccoltaInRange(raccolteOrt, raccolteOrtByTerreno, (r) => (
      r.terrenoId != null ? String(r.terrenoId) : ''
    ));
  } else {
    notes.push('Raccolte non leggibili: produzione seminativo/orticole/frutteto non disponibile.');
  }

  // —— Costi / ore ——
  /** @type {Map<string, object[]>} */
  const rowsByTerreno = new Map();
  /** @type {object[]} */
  const rowsNonAttribuiti = [];
  if (includeCosti && economiciDisponibili) {
    for (const r of rows) {
      if (!r) continue;
      const tid = r.terrenoId != null ? String(r.terrenoId) : '';
      if (!tid || !terrenoIds.has(tid) || r.nonAttribuito) {
        rowsNonAttribuiti.push(r);
        continue;
      }
      const list = rowsByTerreno.get(tid) || [];
      list.push(r);
      rowsByTerreno.set(tid, list);
    }
  }

  let costiNonAttribuitiEuro = null;
  if (includeCosti && economiciDisponibili && rowsNonAttribuiti.length) {
    const sumNa = sumCostsFromRows(rowsNonAttribuiti);
    if (sumNa && sumNa.totale != null && Number(sumNa.totale) > 0) {
      costiNonAttribuitiEuro = euro(sumNa.totale) || 0;
    }
  }

  /** @type {object[]} */
  const byTerreno = [];
  let nSenzaCampagnaOColtura = 0;
  let nConPiuImpianti = 0;
  let nConPiuCicli = 0;

  for (const t of terreni) {
    const id = terrenoIdOf(t);
    if (!id) continue;
    const famigliaClassificata = String(t.famiglia || '').toLowerCase() || null;
    const famigliaGruppo = resolveFamigliaGruppo(famigliaClassificata, famiglieAttive);
    const stato = String(t.stato || t.statoAnagrafica || '').toLowerCase();
    const ettari = t.ettari != null ? Number(t.ettari)
      : (t.superficieEttari != null ? Number(t.superficieEttari)
        : (t.ha != null ? Number(t.ha) : null));
    const coltura = t.coltura || t.colturaCategoria || null;
    const avvisoAna = avvisoAnagraficaTerreno(t, famigliaGruppo);
    const isSenza = famigliaGruppo === FAMIGLIA_SENZA_COLTURA
      || stato === 'senza_anagrafica'
      || stato === 'coltura_non_riconosciuta'
      || stato === 'modulo_inattivo';
    if (isSenza) nSenzaCampagnaOColtura += 1;

    const imp = impiantiByTerreno.get(id) || { vigneti: [], frutteti: [] };
    if ((imp.vigneti.length + imp.frutteti.length) > 1) nConPiuImpianti += 1;

    // Produzione
    let produzioneQ = null;
    /** @type {object[]} */
    let raccolteDettaglio = [];
    if (!isSenza) {
      if (famigliaGruppo === 'vigneto' && vendemmieDisponibili) {
        const vds = vendemmieByTerreno.get(id) || [];
        const pr = produzioneEResa(vds, ettari);
        produzioneQ = pr.produzioneQ;
        raccolteDettaglio = vds.map((vd) => ({
          tipo: 'vendemmia',
          id: vd.id,
          data: dataIsoFromAny(vd.data),
          coltura: 'Uva',
          varieta: vd.varieta || '',
          ciclo: null,
          quantitaQ: vd.quantitaQli != null ? Number(vd.quantitaQli) : null,
          quantitaEttari: vd.quantitaEttari != null ? Number(vd.quantitaEttari) : null,
          resaQHa: (vd.quantitaQli != null && vd.quantitaEttari > 0)
            ? euro(Number(vd.quantitaQli) / Number(vd.quantitaEttari))
            : null,
          destinazione: vd.destinazione || ''
        }));
      } else if (famigliaGruppo === 'frutteto' && raccolteDisponibili) {
        const list = raccolteFruByTerreno.get(id) || [];
        produzioneQ = sumProduzioneQ(list, (r) => kgToQ(r.quantitaKg != null ? r.quantitaKg : r.quantita));
        raccolteDettaglio = list.map((r) => {
          const q = kgToQ(r.quantitaKg != null ? r.quantitaKg : r.quantita);
          const haR = r.quantitaEttari != null ? Number(r.quantitaEttari) : null;
          return {
            tipo: 'raccolta_frutteto',
            id: r.id,
            data: dataIsoFromAny(r.data),
            coltura: r.coltura || r.varieta || '',
            varieta: r.varieta || '',
            ciclo: null,
            quantitaQ: q,
            quantitaEttari: haR,
            resaQHa: (q != null && haR > 0) ? euro(Number(q) / haR) : null,
            destinazione: r.destinazione || ''
          };
        });
      } else if (famigliaGruppo === 'seminativo' && raccolteDisponibili) {
        const list = raccolteSemByTerreno.get(id) || [];
        produzioneQ = sumProduzioneQ(list, (r) => r.quantitaQli);
        raccolteDettaglio = list.map((r) => {
          const q = r.quantitaQli != null ? Number(r.quantitaQli) : null;
          const haR = r.quantitaEttari != null ? Number(r.quantitaEttari) : null;
          return {
            tipo: 'raccolta_seminativo',
            id: r.id,
            data: dataIsoFromAny(r.data),
            coltura: r.coltura || '',
            varieta: r.varieta || '',
            ciclo: null,
            quantitaQ: q,
            quantitaEttari: haR,
            resaQHa: (q != null && haR > 0) ? euro(Number(q) / haR) : null,
            destinazione: r.destinazione || ''
          };
        });
      } else if (famigliaGruppo === 'orticole' && raccolteDisponibili) {
        const list = raccolteOrtByTerreno.get(id) || [];
        produzioneQ = sumProduzioneQ(list, (r) => r.quantitaQli);
        const cicli = new Set();
        raccolteDettaglio = list.map((r) => {
          const q = r.quantitaQli != null ? Number(r.quantitaQli) : null;
          const haR = r.quantitaEttari != null ? Number(r.quantitaEttari) : null;
          const ciclo = r.ciclo != null ? String(r.ciclo) : null;
          if (ciclo) cicli.add(ciclo);
          return {
            tipo: 'raccolta_orticole',
            id: r.id,
            data: dataIsoFromAny(r.data),
            coltura: r.coltura || '',
            varieta: r.varieta || '',
            ciclo,
            quantitaQ: q,
            quantitaEttari: haR,
            resaQHa: (q != null && haR > 0) ? euro(Number(q) / haR) : null,
            destinazione: r.destinazione || ''
          };
        });
        if (cicli.size >= 2) nConPiuCicli += 1;
      }
    }

    const resaQHa = isSenza ? null : resaDaProduzioneEEttari(produzioneQ, ettari);

    let ricaviCerti = null;
    if (entrateDisponibili && !isSenza) {
      const r = ricaviByTerreno.get(id);
      ricaviCerti = r != null && Number(r) > 0 ? (euro(r) || 0) : null;
    }

    let quotaStimata = null;
    if (consegneDisponibili && entrateDisponibili && !isSenza) {
      const q = quotaByTerreno.get(id);
      if (q != null && Number(q) > 0) quotaStimata = euro(q);
    }

    let costi = costiAreaFromSum(null, hasParco);
    let oreSenzaRiga = null;
    /** @type {object[]} */
    let costiPerColtura = [];
    if (includeCosti && economiciDisponibili) {
      const list = rowsByTerreno.get(id) || [];
      costi = costiAreaFromSum(sumCostsFromRows(list), hasParco);
      let oreTid = 0;
      /** @type {Map<string, object[]>} */
      const byColt = new Map();
      for (const r of list) {
        oreTid += Number(r && r.oreSenzaTariffa) || 0;
        const ck = String(r.coltura || r.famigliaColtura || 'n/d');
        const arr = byColt.get(ck) || [];
        arr.push(r);
        byColt.set(ck, arr);
      }
      oreSenzaRiga = euro(oreTid) || 0;
      for (const [ck, arr] of byColt.entries()) {
        const sumC = sumCostsFromRows(arr);
        let oreC = 0;
        for (const r of arr) oreC += Number(r && r.oreSenzaTariffa) || 0;
        costiPerColtura.push({
          coltura: ck,
          costi: costiAreaFromSum(sumC, hasParco),
          oreSenzaTariffa: euro(oreC) || 0
        });
      }
    }

    const margine = (includeCosti && economiciDisponibili && !isSenza)
      ? margineDaRicaviECosti(ricaviCerti, costi)
      : null;

    // Avviso senza vendite
    let senzaVendite = false;
    let avvisoSenzaVendite = null;
    if (entrateDisponibili && !isSenza && ricaviCerti == null) {
      if (famigliaGruppo === 'vigneto' || famigliaGruppo === 'frutteto') {
        if (produzioneQ != null && Number(produzioneQ) > 0) {
          senzaVendite = true;
          avvisoSenzaVendite = AVVISO_SENZA_VENDITE;
        }
      } else if (famigliaGruppo === 'seminativo' || famigliaGruppo === 'orticole') {
        const hasCommercial = raccolteDettaglio.some((r) => (
          r.quantitaQ != null && Number(r.quantitaQ) > 0 && isDestinazioneCommerciale(r.destinazione)
        ));
        if (hasCommercial) {
          senzaVendite = true;
          avvisoSenzaVendite =
            'Produzione con destinazione commerciale senza vendite registrate: ricavi e margine non calcolabili.';
        }
      }
    }

    byTerreno.push({
      id,
      label: labelTerreno(t),
      famiglia: famigliaClassificata,
      famigliaGruppo,
      famigliaLabel: labelFamigliaGruppo(famigliaGruppo),
      coltura,
      statoAnagrafica: stato || null,
      ettari: Number.isFinite(ettari) ? ettari : null,
      produzioneQ: isSenza ? null : produzioneQ,
      resaQHa: isSenza ? null : resaQHa,
      ricaviCerti: isSenza ? null : ricaviCerti,
      quotaStimata: isSenza ? null : quotaStimata,
      costi,
      oreSenzaTariffa: oreSenzaRiga,
      margine: isSenza ? null : margine,
      senzaVendite,
      avviso: avvisoAna,
      avvisoSenzaVendite,
      impianti: {
        vigneti: (imp.vigneti || []).map((v) => ({
          id: v.id,
          label: v.varieta || v.nome || v.nomeVigneto || String(v.id),
          superficieEttari: v.superficieEttari != null ? Number(v.superficieEttari) : null
        })),
        frutteti: (imp.frutteti || []).map((f) => ({
          id: f.id,
          label: f.varieta || f.nome || f.nomeFrutteto || String(f.id),
          superficieEttari: f.superficieEttari != null ? Number(f.superficieEttari) : null
        }))
      },
      raccolte: raccolteDettaglio,
      costiPerColtura,
      hrefReportFamiglia: (() => {
        const base = famigliaGruppo === 'vigneto'
          ? './report-standalone.html'
          : (famigliaGruppo === 'frutteto' ? './report-frutteto-standalone.html' : null);
        return base ? hrefWithPeriodo(base, input.periodoStato || null) : null;
      })()
    });
  }

  // Totali
  let produzioneQTotale = null;
  let ricaviCertiTotali = null;
  let quotaStimataTotale = null;
  let haTot = 0;
  let haAny = false;
  let oreSenzaTariffa = 0;

  for (const row of byTerreno) {
    if (row.produzioneQ != null) {
      produzioneQTotale = euro((produzioneQTotale || 0) + Number(row.produzioneQ));
    }
    if (row.ricaviCerti != null) {
      ricaviCertiTotali = euro((ricaviCertiTotali || 0) + Number(row.ricaviCerti));
    }
    if (row.quotaStimata != null) {
      quotaStimataTotale = euro((quotaStimataTotale || 0) + Number(row.quotaStimata));
    }
    const ha = Number(row.ettari);
    if (ha > 0 && Number.isFinite(ha)) {
      haTot += ha;
      haAny = true;
    }
    if (includeCosti && economiciDisponibili && row.oreSenzaTariffa != null) {
      oreSenzaTariffa += Number(row.oreSenzaTariffa) || 0;
    }
  }
  oreSenzaTariffa = euro(oreSenzaTariffa) || 0;

  const resaQHaTotale = (produzioneQTotale != null && haAny && haTot > 0)
    ? euro(Number(produzioneQTotale) / haTot)
    : null;

  let costiTotali = null;
  let costiPartial = false;
  if (includeCosti && economiciDisponibili) {
    /** @type {object[]} */
    const allAttributed = [];
    for (const list of rowsByTerreno.values()) {
      for (const r of list) allAttributed.push(r);
    }
    const sumAll = sumCostsFromRows(allAttributed);
    costiTotali = sumAll.totale;
    costiPartial = !!sumAll.partialTotale;
  }

  let margineTotale = null;
  if (includeCosti && economiciDisponibili && ricaviCertiTotali != null) {
    let costiPerMargine = 0;
    let ok = true;
    for (const row of byTerreno) {
      if (row.ricaviCerti == null) continue;
      if (!row.costi || row.costi.totale == null || row.costi.partial) {
        ok = false;
        break;
      }
      costiPerMargine += Number(row.costi.totale) || 0;
    }
    if (ok) margineTotale = euro(Number(ricaviCertiTotali) - costiPerMargine);
  }

  // Note standard
  notes.push(AVVISO_DIVERSO_SINTESI);
  notes.push(NOTA_CAMPAGNA_VS_ANNATA);
  notes.push('Ricavi certi = vendite del registro Vendite ed entrate (imponibile, IVA esclusa).');
  notes.push(NOTA_RICAVI_RACCOLTA);
  notes.push('Quota stimata da acconti e saldi: non inclusa nei ricavi certi né nel margine.');
  notes.push('Margine = ricavi certi − costi; non usa la quota stimata.');
  notes.push('Costi allineati al Report Economici (stesse righe terreno × coltura).');
  notes.push('Conto terzi escluso (ha il proprio report).');
  notes.push('Resa = produzione ÷ ettari del terreno (può differire dai report Vigneto/Frutteto, che usano gli ettari dell\'impianto).');

  if (famiglieAttive.orticole) {
    notes.push('Orticole: costi Economici per coltura (senza ciclo); stessa coltura su più cicli = costi uniti.');
  }

  if (!includeCosti) {
    notes.push('Costi e margine non caricati per questo periodo (solo periodo scelto e precedente).');
  } else if (!economiciDisponibili) {
    notes.push('Report Economici non leggibile: costi e margine non disponibili.');
  }

  if (esclusi && esclusi.nNonAttribuite > 0) {
    notes.push(
      `Vendite non collegate a un terreno: ${esclusi.nNonAttribuite} per € ${euro(esclusi.importoNonAttribuite) || 0} (imponibile, IVA esclusa).`
    );
  }
  if (venditeFuoriTotali.n > 0) {
    notes.push(
      `Vendite collegate a terreni senza coltura o non in elenco: ${venditeFuoriTotali.n} per € ${euro(venditeFuoriTotali.importo) || 0}, non nei totali.`
    );
  }
  if (quotaNotes.nConferimentiSenzaConsegne > 0) {
    notes.push(
      `Conferimenti con acconti/saldi senza consegne utili: ${quotaNotes.nConferimentiSenzaConsegne} (€ ${euro(quotaNotes.importoSenzaConsegne) || 0}).`
    );
  }
  if (quotaNotes.nConsegneSenzaIncassi > 0) {
    notes.push(`Consegne senza acconti/saldi collegati: ${quotaNotes.nConsegneSenzaIncassi}.`);
  }
  if (nSenzaCampagnaOColtura > 0) {
    notes.push(
      `Terreni senza campagna o senza coltura dedicata: ${nSenzaCampagnaOColtura} (costi e ore nei totali; ricavi/produzione/margine «—»).`
    );
  }
  if (costiNonAttribuitiEuro != null) {
    notes.push(
      `Costi non attribuiti a un terreno o su terreni archiviati: € ${costiNonAttribuitiEuro} (non nei totali).`
    );
  }
  const nSenzaVendite = byTerreno.filter((r) => r.senzaVendite).length;
  if (nSenzaVendite > 0 && entrateDisponibili) {
    notes.push(
      `${nSenzaVendite} terreno/i senza vendite registrate nel periodo: ricavi e margine non calcolabili.`
    );
  }
  const notaOre = noteOreSenzaTariffa(oreSenzaTariffa);
  if (notaOre) notes.push(notaOre);

  return {
    byTerreno,
    totali: {
      nTerreni: byTerreno.length,
      ettari: haAny ? euro(haTot) : null,
      produzioneQ: produzioneQTotale,
      resaQHa: resaQHaTotale,
      ricaviCerti: ricaviCertiTotali,
      quotaStimata: quotaStimataTotale,
      costi: costiTotali,
      costiPartial,
      margine: margineTotale,
      oreSenzaTariffa
    },
    notes,
    meta: {
      startIso,
      endIso,
      hasParco,
      includeCosti,
      entrateDisponibili,
      consegneDisponibili,
      economiciDisponibili,
      vendemmieDisponibili,
      raccolteDisponibili,
      oreSenzaTariffa,
      nNonAttribuite: esclusi ? esclusi.nNonAttribuite : 0,
      importoNonAttribuite: esclusi ? (euro(esclusi.importoNonAttribuite) || 0) : 0,
      nVenditeFuoriTotali: venditeFuoriTotali.n,
      importoVenditeFuoriTotali: euro(venditeFuoriTotali.importo) || 0,
      nSenzaVendite,
      nSenzaCampagnaOColtura,
      nConPiuImpianti,
      nConPiuCicli,
      costiNonAttribuitiEuro
    },
    exportSnapshot: {
      produzioneQ: produzioneQTotale,
      resaQHa: resaQHaTotale,
      ricaviCerti: ricaviCertiTotali,
      quotaStimataStima: quotaStimataTotale,
      costi: costiTotali,
      margine: margineTotale,
      oreSenzaTariffa,
      byTerreno: byTerreno.map((r) => ({
        terreno: r.label,
        famiglia: r.famigliaLabel,
        coltura: r.coltura,
        produzioneQ: r.produzioneQ,
        resaQHa: r.resaQHa,
        ricaviCerti: r.ricaviCerti,
        quotaStimataStima: r.quotaStimata,
        costi: r.costi && r.costi.totale,
        margine: r.margine,
        oreSenzaTariffa: r.oreSenzaTariffa,
        costiParziali: !!(r.costi && r.costi.partial)
      }))
    }
  };
}

/**
 * Filtro vista famiglia/terreno (solo visualizzazione).
 * @param {object[]} byTerreno
 * @param {{ famiglia?: string|null, terrenoId?: string|null }} filters
 */
export function filterByFamigliaTerrenoForView(byTerreno, filters = {}) {
  const fam = filters.famiglia ? String(filters.famiglia) : '';
  const tid = filters.terrenoId ? String(filters.terrenoId) : '';
  return (byTerreno || []).filter((r) => {
    if (!r) return false;
    if (fam && String(r.famigliaGruppo) !== fam) return false;
    if (tid && String(r.id) !== tid) return false;
    return true;
  });
}

/**
 * Ore senza tariffa dalla sola vista filtrata.
 * @param {object[]} rowsView
 */
export function oreSenzaTariffaForTerreniView(rowsView) {
  let ore = 0;
  for (const r of rowsView || []) {
    ore += Number(r && r.oreSenzaTariffa) || 0;
  }
  return euro(ore) || 0;
}

/**
 * Note con filtro: togli conteggi multi-terreno non pertinenti; ricalcola nota ore.
 * @param {string[]} notes
 * @param {{ famiglia?: string|null, terrenoId?: string|null }} filters
 * @param {{ oreSenzaTariffa?: number|null }} [opts]
 */
export function filterNotesForTerreniView(notes, filters = {}, opts = {}) {
  const hasFilter = !!(filters.famiglia || filters.terrenoId);
  if (!hasFilter) return [...(notes || [])];
  const replaceOre = Object.prototype.hasOwnProperty.call(opts, 'oreSenzaTariffa');
  const out = (notes || []).filter((n) => {
    if (!n) return false;
    if (/Terreni senza campagna o senza coltura/i.test(n) && filters.terrenoId) return false;
    if (/terreno\/i senza vendite/i.test(n) && filters.terrenoId) return false;
    if (replaceOre && /h senza tariffa escluse/i.test(n)) return false;
    return true;
  });
  if (replaceOre) {
    const notaOre = noteOreSenzaTariffa(opts.oreSenzaTariffa);
    if (notaOre) out.push(notaOre);
  }
  return out;
}

/**
 * Totali ricalcolati sulla vista filtrata (KPI/export coerenti).
 * @param {object[]} rowsView
 * @param {{ hasParco?: boolean, includeCosti?: boolean }} [opts]
 */
export function totaliFromTerreniView(rowsView, opts = {}) {
  const hasParco = !!opts.hasParco;
  const includeCosti = opts.includeCosti !== false;
  let produzioneQ = null;
  let ricaviCerti = null;
  let quotaStimata = null;
  let haTot = 0;
  let haAny = false;
  /** @type {object[]} */
  const fakeRowsForCosti = [];
  let costiPartial = false;
  let ore = 0;

  for (const row of rowsView || []) {
    if (!row) continue;
    if (row.produzioneQ != null) produzioneQ = euro((produzioneQ || 0) + Number(row.produzioneQ));
    if (row.ricaviCerti != null) ricaviCerti = euro((ricaviCerti || 0) + Number(row.ricaviCerti));
    if (row.quotaStimata != null) quotaStimata = euro((quotaStimata || 0) + Number(row.quotaStimata));
    const ha = Number(row.ettari);
    if (ha > 0 && Number.isFinite(ha)) {
      haTot += ha;
      haAny = true;
    }
    ore += Number(row.oreSenzaTariffa) || 0;
    if (row.costi && row.costi.partial) costiPartial = true;
    if (row.costi && row.costi.totale != null) {
      fakeRowsForCosti.push({
        // sintetico per somma: usiamo direttamente i totali riga
        _totale: row.costi.totale,
        costi: row.costi
      });
    }
  }

  let costi = null;
  if (includeCosti) {
    let tot = 0;
    let any = false;
    let mano = 0;
    let mac = 0;
    let prod = 0;
    let carb = 0;
    for (const row of rowsView || []) {
      if (!row || !row.costi || row.costi.totale == null) continue;
      any = true;
      tot += Number(row.costi.totale) || 0;
      mano += Number(row.costi.manodopera) || 0;
      if (hasParco) mac += Number(row.costi.macchine) || 0;
      prod += Number(row.costi.prodotti) || 0;
      carb += Number(row.costi.carburante) || 0;
    }
    costi = any ? (euro(tot) || 0) : null;
    void mano;
    void mac;
    void prod;
    void carb;
  }

  let margine = null;
  if (includeCosti && ricaviCerti != null) {
    let costiPerMargine = 0;
    let ok = true;
    for (const row of rowsView || []) {
      if (!row || row.ricaviCerti == null) continue;
      if (!row.costi || row.costi.totale == null || row.costi.partial) {
        ok = false;
        break;
      }
      costiPerMargine += Number(row.costi.totale) || 0;
    }
    if (ok) margine = euro(Number(ricaviCerti) - costiPerMargine);
  }

  return {
    nTerreni: (rowsView || []).length,
    ettari: haAny ? euro(haTot) : null,
    produzioneQ,
    resaQHa: (produzioneQ != null && haAny && haTot > 0) ? euro(Number(produzioneQ) / haTot) : null,
    ricaviCerti,
    quotaStimata,
    costi,
    costiPartial: includeCosti ? costiPartial : false,
    margine,
    oreSenzaTariffa: euro(ore) || 0
  };
}

/**
 * @param {object} report
 */
export function prepareTerreniExportData(report = {}) {
  const hasParco = !!report.hasParco;
  const kpi = report.kpi || {};
  const confronto = report.confronto || {};
  const byTerreno = report.byTerreno || [];
  const notes = report.notes || [];
  const campagne = report.campagneConfronto || [];
  const raccolte = report.raccolteExport || [];
  const costiColtura = report.costiPerColturaExport || [];

  const kpiRow = {
    produzioneQ: kpi.produzioneQ,
    resaQHa: kpi.resaQHa,
    ricaviCerti: kpi.ricaviCerti,
    quotaStimataStima: kpi.quotaStimata,
    costi: kpi.costi,
    margine: kpi.margine,
    nTerreni: kpi.nTerreni,
    ettari: kpi.ettari,
    oreSenzaTariffa: kpi.oreSenzaTariffa,
    deltaProduzione: confronto.produzioneQ && confronto.produzioneQ.delta,
    deltaRicavi: confronto.ricaviCerti && confronto.ricaviCerti.delta,
    deltaQuotaStimata: confronto.quotaStimata && confronto.quotaStimata.delta,
    deltaCosti: confronto.costi && confronto.costi.delta,
    deltaMargine: confronto.margine && confronto.margine.delta,
    annotazione: 'IVA esclusa; quota stimata non inclusa; Conto terzi escluso'
  };

  const perTerreno = byTerreno.map((r) => {
    /** @type {Record<string, unknown>} */
    const row = {
      terreno: r.label,
      famiglia: r.famigliaLabel,
      coltura: r.coltura,
      ettari: r.ettari,
      produzioneQ: r.produzioneQ,
      resaQHa: r.resaQHa,
      ricaviCerti: r.ricaviCerti,
      quotaStimataStima: r.quotaStimata,
      costi: r.costi && r.costi.totale,
      manodopera: r.costi && r.costi.manodopera,
      prodotti: r.costi && r.costi.prodotti,
      carburante: r.costi && r.costi.carburante,
      margine: r.margine,
      deltaRicavi: r.deltaRicavi,
      oreSenzaTariffa: r.oreSenzaTariffa,
      costiParziali: !!(r.costi && r.costi.partial),
      avviso: r.avviso || r.avvisoSenzaVendite || ''
    };
    if (hasParco) row.macchine = r.costi && r.costi.macchine;
    return row;
  });

  return {
    kpi: kpiRow,
    perTerreno,
    confrontoCampagne: (campagne || []).map((a) => ({
      campagna: a.label,
      inCorso: !!a.inCorso,
      produzioneQ: a.produzioneQ,
      ricaviCerti: a.ricaviCerti,
      quotaStimataStima: a.quotaStimata,
      costi: a.costi,
      margine: a.margine
    })),
    raccolte: (raccolte || []).map((v) => ({
      terreno: v.terrenoLabel,
      data: v.data,
      coltura: v.coltura,
      varieta: v.varieta,
      ciclo: v.ciclo,
      quantitaQ: v.quantitaQ,
      ettari: v.quantitaEttari,
      resaQHa: v.resaQHa,
      destinazione: v.destinazione
    })),
    costiPerColtura: (costiColtura || []).map((c) => ({
      terreno: c.terrenoLabel,
      coltura: c.coltura,
      costi: c.costi && c.costi.totale,
      manodopera: c.costi && c.costi.manodopera,
      prodotti: c.costi && c.costi.prodotti,
      carburante: c.costi && c.costi.carburante,
      macchine: hasParco ? (c.costi && c.costi.macchine) : undefined,
      oreSenzaTariffa: c.oreSenzaTariffa,
      costiParziali: !!(c.costi && c.costi.partial)
    })),
    notes: notes.map((n) => (typeof n === 'string' ? n : String(n)))
  };
}

export default {
  buildTerreniCampagna,
  prepareTerreniExportData,
  filterByFamigliaTerrenoForView,
  filterNotesForTerreniView,
  oreSenzaTariffaForTerreniView,
  totaliFromTerreniView,
  AVVISO_DIVERSO_SINTESI,
  NOTA_CAMPAGNA_VS_ANNATA,
  AVVISO_SENZA_VENDITE
};

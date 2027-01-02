/**
 * Aggregati puri Report Vigneto (per vigneto / annata).
 * Nessuna I/O: pensato per unit test.
 *
 * Ricavi certi dal registro (vendita_prodotto → vignetoId); quota stimata a parte;
 * costi da righe Economici (attribuito + famiglia vigneto → terrenoId);
 * produzione/resa dalle vendemmie (dati fisici).
 *
 * @module modules/report/services/report-vigneto-aggregate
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
  chartRicaviBarValue,
  buildAnnate
} from './report-sintesi-aggregate.js';
import { noteOreSenzaTariffa } from './report-labour-tariffe-resolve.js';
import { terreniSenzaImpianto } from '../../../shared/js/costi-coltura-senza-impianto.js';

export {
  buildAnnate,
  confrontoMetrica,
  confrontoAnnate,
  costiAreaFromSum,
  margineDaRicaviECosti,
  chartRicaviBarValue
};

/**
 * @param {object|null|undefined} v
 * @returns {string}
 */
function terreniDaRigheEconomici(rows, famiglia) {
  const map = new Map();
  (rows || []).forEach((r) => {
    if (!r || r.terrenoId == null) return;
    if (r.statoAnagrafica === 'attribuito') return;
    const id = String(r.terrenoId);
    if (map.has(id)) return;
    map.set(id, {
      id,
      nome: r.terrenoNome || id,
      coltura: r.coltura || '',
      famigliaColtura: r.famigliaColtura || famiglia,
      clienteId: r.clienteId || null
    });
  });
  return Array.from(map.values());
}

export function labelVigneto(v) {
  if (!v) return 'Vigneto';
  const base = String(v.varieta || v.nome || v.nomeVigneto || '').trim();
  return base || `Vigneto ${String(v.id || '').slice(0, 6)}`;
}

/**
 * Filtra vendemmie nell'intervallo ISO (giorno incluso).
 * @param {object[]} vendemmie
 * @param {string} startIso
 * @param {string} endIso
 */
export function filterVendemmieInRange(vendemmie, startIso, endIso) {
  const start = String(startIso || '').slice(0, 10);
  const end = String(endIso || '').slice(0, 10);
  return (vendemmie || []).filter((v) => {
    if (!v) return false;
    const iso = dataIsoFromAny(v.data);
    if (!iso) return false;
    return iso >= start && iso <= end;
  });
}

/**
 * Produzione in q e resa q/ha.
 * @param {object[]} vendemmieInRange
 * @param {number|null|undefined} superficieEttari
 */
export function produzioneEResa(vendemmieInRange, superficieEttari) {
  let prod = 0;
  let any = false;
  for (const v of vendemmieInRange || []) {
    const q = Number(v && v.quantitaQli);
    if (!Number.isFinite(q) || q <= 0) continue;
    prod += q;
    any = true;
  }
  const produzioneQ = any ? (euro(prod) || 0) : null;
  const ha = Number(superficieEttari);
  const resaQHa = (produzioneQ == null || !ha || ha <= 0 || Number.isNaN(ha))
    ? null
    : euro(Number(produzioneQ) / ha);
  return { produzioneQ, resaQHa };
}

/**
 * Conta quanti vigneti dell'elenco condividono lo stesso terrenoId.
 * @param {object[]} vigneti
 * @returns {Map<string, string[]>} terrenoId → vignetoIds
 */
export function groupVignetiByTerrenoId(vigneti) {
  /** @type {Map<string, string[]>} */
  const map = new Map();
  for (const v of vigneti || []) {
    if (!v || v.id == null) continue;
    const tid = v.terrenoId != null ? String(v.terrenoId) : '';
    if (!tid) continue;
    const list = map.get(tid) || [];
    list.push(String(v.id));
    map.set(tid, list);
  }
  return map;
}

/**
 * Costi «Altro»: righe vigneto attribuite a terreni senza vigneto in elenco.
 * @param {object[]} rowsVigneto
 * @param {Set<string>} terrenoIdsInElenco
 * @param {boolean} hasParco
 */
export function costiAltroVigneto(rowsVigneto, terrenoIdsInElenco, hasParco) {
  const altri = (rowsVigneto || []).filter((r) => {
    if (!r) return false;
    const tid = r.terrenoId != null ? String(r.terrenoId) : '';
    return !tid || !terrenoIdsInElenco.has(tid);
  });
  const sum = sumCostsFromRows(altri);
  return {
    costi: costiAreaFromSum(sum, hasParco),
    nRighe: altri.length
  };
}

/**
 * Testo avviso vigneto senza vendite (annata scelta).
 */
export const AVVISO_SENZA_VENDITE =
  'Nessuna vendita registrata per questo vigneto nel periodo: ricavi e margine non calcolabili. '
  + 'Se l\'uva va in cantina o in conferimento, registra le vendite o gli acconti in Vendite ed entrate.';

/**
 * Costruisce i dati Report Vigneto per un'annata.
 *
 * @param {{
 *   vigneti?: object[],
 *   vendemmie?: object[],
 *   entrate?: object[],
 *   consegne?: object[],
 *   economiciRows?: object[]|null,
 *   hasParco?: boolean,
 *   startIso: string,
 *   endIso: string,
 *   includeCosti?: boolean,
 *   entrateDisponibili?: boolean,
 *   consegneDisponibili?: boolean,
 *   economiciDisponibili?: boolean,
 *   vendemmieDisponibili?: boolean,
 *   terreni?: object[]
 * }} input
 *
 * Ore senza tariffa: solo dal perimetro vigneto (`rowsVigneto`, «Altro» incluso nei totali area).
 * Non usare il totale Economici aziendale passato dall'esterno.
 */
export function buildVignetoAnnata(input = {}) {
  const hasParco = !!input.hasParco;
  const startIso = String(input.startIso || '').slice(0, 10);
  const endIso = String(input.endIso || '').slice(0, 10);
  const includeCosti = input.includeCosti !== false;
  const entrateDisponibili = input.entrateDisponibili !== false;
  const consegneDisponibili = input.consegneDisponibili !== false;
  const economiciDisponibili = input.economiciDisponibili !== false;
  const vendemmieDisponibili = input.vendemmieDisponibili !== false;
  const vigneti = Array.isArray(input.vigneti) ? input.vigneti : [];
  const rows = Array.isArray(input.economiciRows) ? input.economiciRows : [];
  const terreni = Array.isArray(input.terreni) && input.terreni.length
    ? input.terreni
    : terreniDaRigheEconomici(rows, 'vigneto');
  const vendemmieAll = Array.isArray(input.vendemmie) ? input.vendemmie : [];
  const entrate = Array.isArray(input.entrate) ? input.entrate : [];
  const consegne = Array.isArray(input.consegne) ? input.consegne : [];

  /** @type {string[]} */
  const notes = [];

  /** @type {Map<string, object[]>} */
  const vendemmieByVigneto = new Map();
  for (const v of vigneti) {
    if (v && v.id != null) vendemmieByVigneto.set(String(v.id), []);
  }
  if (vendemmieDisponibili) {
    for (const vd of vendemmieAll) {
      if (!vd) continue;
      const vid = vd.vignetoId != null ? String(vd.vignetoId) : '';
      if (!vid || !vendemmieByVigneto.has(vid)) continue;
      const iso = dataIsoFromAny(vd.data);
      if (!iso || iso < startIso || iso > endIso) continue;
      vendemmieByVigneto.get(vid).push(vd);
    }
  } else {
    notes.push('Vendemmie non leggibili: produzione e resa non disponibili.');
  }

  /** @type {Map<string, { ricavi: number, nEntrate: number }>|null} */
  let ricaviPerId = null;
  /** @type {object|null} */
  let esclusi = null;
  /** @type {Map<string, { quotaEuro?: number|null }>|null} */
  let quotaPerId = null;
  /** @type {{ nConferimentiSenzaConsegne: number, importoSenzaConsegne: number, nConsegneSenzaIncassi: number }} */
  const quotaNotes = {
    nConferimentiSenzaConsegne: 0,
    importoSenzaConsegne: 0,
    nConsegneSenzaIncassi: 0
  };

  if (!entrateDisponibili) {
    notes.push('Registro Vendite ed entrate non leggibile: ricavi certi non disponibili.');
  } else {
    const agg = aggregaRicaviPerModulo(entrate, { startIso, endIso, modulo: 'vigneto' });
    ricaviPerId = agg.perId;
    esclusi = agg.esclusi;
  }

  if (!consegneDisponibili) {
    notes.push('Consegne non leggibili: quota stimata non disponibile.');
  } else if (entrateDisponibili) {
    const q = quotaStimataConferimenti(consegne, entrate, { startIso, endIso, modulo: 'vigneto' });
    quotaPerId = q.perId;
    quotaNotes.nConferimentiSenzaConsegne = q.note.nConferimentiSenzaConsegne || 0;
    quotaNotes.importoSenzaConsegne = Number(q.note.importoSenzaConsegne) || 0;
    quotaNotes.nConsegneSenzaIncassi = q.note.nConsegneSenzaIncassi || 0;
  }

  const byTerreno = groupVignetiByTerrenoId(vigneti);
  /** @type {Set<string>} */
  const terrenoIdsInElenco = new Set(byTerreno.keys());
  const terreniSoloCampo = terreniSenzaImpianto(terreni, vigneti, 'vigneto').filter((t) => {
    const tid = t && t.id != null ? String(t.id) : '';
    if (!tid) return false;
    return !(rows || []).some((r) => r && String(r.terrenoId) === tid && r.statoAnagrafica === 'attribuito');
  });
  terreniSoloCampo.forEach((t) => {
    if (t && t.id != null) terrenoIdsInElenco.add(String(t.id));
  });

  /** @type {object[]} */
  const rowsVigneto = [];
  if (includeCosti && economiciDisponibili) {
    for (const r of rows) {
      if (!r) continue;
      if (String(r.famigliaColtura || '').toLowerCase() !== 'vigneto') continue;
      const tid = r.terrenoId != null ? String(r.terrenoId) : '';
      const attribuito = r.statoAnagrafica === 'attribuito';
      const senzaImpianto = tid && terrenoIdsInElenco.has(tid) && !byTerreno.has(tid);
      if (!attribuito && !senzaImpianto) continue;
      rowsVigneto.push(r);
    }
  }

  /** @type {Map<string, object[]>} */
  const rowsByTerreno = new Map();
  for (const r of rowsVigneto) {
    const tid = r.terrenoId != null ? String(r.terrenoId) : '';
    if (!tid || !terrenoIdsInElenco.has(tid)) continue;
    const list = rowsByTerreno.get(tid) || [];
    list.push(r);
    rowsByTerreno.set(tid, list);
  }

  let costiAltro = null;
  if (includeCosti && economiciDisponibili) {
    costiAltro = costiAltroVigneto(rowsVigneto, terrenoIdsInElenco, hasParco);
  }

  /** Ore senza tariffa: solo rowsVigneto (stesso perimetro dei costi; «Altro» incluso nei totali). */
  let oreSenzaTariffa = 0;
  if (includeCosti && economiciDisponibili) {
    for (const r of rowsVigneto) {
      oreSenzaTariffa += Number(r && r.oreSenzaTariffa) || 0;
    }
    oreSenzaTariffa = euro(oreSenzaTariffa) || 0;
  }

  /** @type {object[]} */
  const byVigneto = [];
  /** @type {string[]} */
  const sharedTerrenoIds = [];

  for (const v of vigneti) {
    if (!v || v.id == null) continue;
    const id = String(v.id);
    const tid = v.terrenoId != null ? String(v.terrenoId) : '';
    const sharing = tid ? (byTerreno.get(tid) || []) : [];
    const shared = sharing.length > 1;
    if (shared && tid && !sharedTerrenoIds.includes(tid)) sharedTerrenoIds.push(tid);

    const vendemmie = vendemmieDisponibili ? (vendemmieByVigneto.get(id) || []) : [];
    const { produzioneQ, resaQHa } = vendemmieDisponibili
      ? produzioneEResa(vendemmie, v.superficieEttari)
      : { produzioneQ: null, resaQHa: null };

    let ricaviCerti = null;
    if (entrateDisponibili && ricaviPerId) {
      const bucket = ricaviPerId.get(id);
      const r = bucket ? Number(bucket.ricavi) : NaN;
      ricaviCerti = Number.isFinite(r) && r > 0 ? (euro(r) || 0) : null;
    }

    let quotaStimata = null;
    if (consegneDisponibili && quotaPerId) {
      const qb = quotaPerId.get(id);
      if (qb && qb.quotaEuro != null && Number.isFinite(Number(qb.quotaEuro))) {
        quotaStimata = euro(Number(qb.quotaEuro));
      }
    }

    let costi = costiAreaFromSum(null, hasParco);
    let costiCondivisi = false;
    /** @type {number|null} */
    let oreSenzaRiga = null;
    if (!includeCosti) {
      // leave null costi / ore
    } else if (!economiciDisponibili) {
      costi = costiAreaFromSum(null, hasParco);
    } else if (shared) {
      costiCondivisi = true;
      costi = costiAreaFromSum(null, hasParco);
      // come i costi «—»: ore del terreno condiviso non attribuite alla riga
      oreSenzaRiga = null;
    } else if (tid) {
      const list = rowsByTerreno.get(tid) || [];
      costi = costiAreaFromSum(sumCostsFromRows(list), hasParco);
      let oreTid = 0;
      for (const r of list) oreTid += Number(r && r.oreSenzaTariffa) || 0;
      oreSenzaRiga = euro(oreTid) || 0;
    } else {
      costi = costiAreaFromSum(sumCostsFromRows([]), hasParco);
      oreSenzaRiga = 0;
    }

    let margine = null;
    if (includeCosti && economiciDisponibili && !costiCondivisi) {
      margine = margineDaRicaviECosti(ricaviCerti, costi);
    }

    const senzaVendite = entrateDisponibili && ricaviCerti == null;

    byVigneto.push({
      id,
      label: labelVigneto(v),
      terrenoId: tid || null,
      superficieEttari: v.superficieEttari != null ? Number(v.superficieEttari) : null,
      statoImpianto: v.statoImpianto || null,
      produzioneQ,
      resaQHa,
      ricaviCerti,
      quotaStimata,
      costi,
      costiCondivisi,
      oreSenzaTariffa: oreSenzaRiga,
      margine,
      senzaVendite,
      avvisoSenzaVendite: senzaVendite ? AVVISO_SENZA_VENDITE : null,
      senzaImpianto: false,
      vendemmie: vendemmie.map((vd) => ({
        id: vd.id,
        data: dataIsoFromAny(vd.data),
        quantitaQli: vd.quantitaQli != null ? Number(vd.quantitaQli) : null,
        quantitaEttari: vd.quantitaEttari != null ? Number(vd.quantitaEttari) : null,
        varieta: vd.varieta || '',
        destinazione: vd.destinazione || '',
        costoVendemmia: vd.costoTotale != null ? Number(vd.costoTotale) : null
      }))
    });
  }

  terreniSoloCampo.forEach((t) => {
    if (!t || t.id == null) return;
    const tid = String(t.id);
    const list = rowsByTerreno.get(tid) || [];
    const costi = includeCosti && economiciDisponibili
      ? costiAreaFromSum(sumCostsFromRows(list), hasParco)
      : costiAreaFromSum(null, hasParco);
    let oreTid = 0;
    for (const r of list) oreTid += Number(r && r.oreSenzaTariffa) || 0;
    byVigneto.push({
      id: 'terreno:' + tid,
      label: String(t.nome || t.coltura || 'Terreno a vite'),
      terrenoId: tid,
      superficieEttari: t.superficie != null ? Number(t.superficie) : null,
      statoImpianto: null,
      produzioneQ: null,
      resaQHa: null,
      ricaviCerti: null,
      quotaStimata: null,
      costi,
      costiCondivisi: false,
      oreSenzaTariffa: includeCosti && economiciDisponibili ? (euro(oreTid) || 0) : null,
      margine: null,
      senzaVendite: false,
      avvisoSenzaVendite: null,
      senzaImpianto: true,
      vendemmie: []
    });
  });

  // Totali
  let produzioneQTotale = null;
  let ricaviCertiTotali = null;
  let quotaStimataTotale = null;
  for (const row of byVigneto) {
    if (row.produzioneQ != null) {
      produzioneQTotale = euro((produzioneQTotale || 0) + Number(row.produzioneQ));
    }
    if (row.ricaviCerti != null) {
      ricaviCertiTotali = euro((ricaviCertiTotali || 0) + Number(row.ricaviCerti));
    }
    if (row.quotaStimata != null) {
      quotaStimataTotale = euro((quotaStimataTotale || 0) + Number(row.quotaStimata));
    }
  }

  let haTot = 0;
  let haAny = false;
  for (const row of byVigneto) {
    const ha = Number(row.superficieEttari);
    if (ha > 0 && Number.isFinite(ha)) {
      haTot += ha;
      haAny = true;
    }
  }
  const resaQHaTotale = (produzioneQTotale != null && haAny && haTot > 0)
    ? euro(Number(produzioneQTotale) / haTot)
    : null;

  let costiTotali = null;
  let costiPartial = false;
  if (includeCosti && economiciDisponibili) {
    const sumAll = sumCostsFromRows(rowsVigneto);
    costiTotali = sumAll.totale;
    costiPartial = !!sumAll.partialTotale;
  }

  // Margine totale: solo vigneti con ricavi certi e costi attribuibili
  let margineTotale = null;
  if (includeCosti && economiciDisponibili && ricaviCertiTotali != null) {
    let costiPerMargine = 0;
    let ok = true;
    for (const row of byVigneto) {
      if (row.ricaviCerti == null) continue;
      if (row.costiCondivisi || !row.costi || row.costi.totale == null || row.costi.partial) {
        ok = false;
        break;
      }
      costiPerMargine += Number(row.costi.totale) || 0;
    }
    if (ok) {
      margineTotale = euro(Number(ricaviCertiTotali) - costiPerMargine);
    }
  }

  // Note standard
  notes.push('Ricavi certi = vendite del registro Vendite ed entrate (imponibile, IVA esclusa).');
  notes.push(NOTA_RICAVI_RACCOLTA);
  notes.push('Quota stimata da acconti e saldi: non inclusa nei ricavi certi né nel margine.');
  notes.push('Margine = ricavi certi − costi; non usa la quota stimata.');
  notes.push('Costi allineati al Report Economici (stesse righe terreno × coltura vigneto).');
  notes.push('Conto terzi escluso (ha il proprio report).');
  notes.push('Il costo della vendemmia non si somma ai costi (è già in Economici).');

  if (!includeCosti) {
    notes.push('Costi e margine non caricati per questo periodo (solo periodo scelto e precedente).');
  } else if (!economiciDisponibili) {
    notes.push('Report Economici non leggibile: costi e margine non disponibili.');
  }

  if (esclusi && esclusi.nNonAttribuite > 0) {
    notes.push(
      `Vendite non collegate a un campo: ${esclusi.nNonAttribuite} per € ${euro(esclusi.importoNonAttribuite) || 0} (imponibile, IVA esclusa).`
    );
  }
  if (quotaNotes.nConferimentiSenzaConsegne > 0) {
    notes.push(
      `Conferimenti con acconti/saldi senza consegne utili: ${quotaNotes.nConferimentiSenzaConsegne} (€ ${euro(quotaNotes.importoSenzaConsegne) || 0}).`
    );
  }
  if (quotaNotes.nConsegneSenzaIncassi > 0) {
    notes.push(
      `Consegne senza acconti/saldi collegati: ${quotaNotes.nConsegneSenzaIncassi}.`
    );
  }
  if (sharedTerrenoIds.length > 0) {
    notes.push(
      `Costi non divisibili su terreni condivisi da più vigneti (${sharedTerrenoIds.length}): sulle relative righe compare «—»; il totale area li include.`
    );
  }
  if (costiAltro && costiAltro.costi && costiAltro.costi.totale != null && Number(costiAltro.costi.totale) > 0) {
    notes.push(
      `Altri costi vigneto su terreni senza vigneto in elenco: € ${costiAltro.costi.totale}.`
    );
  }

  const nSenzaVendite = byVigneto.filter((r) => r.senzaVendite).length;
  if (nSenzaVendite > 0 && entrateDisponibili) {
    notes.push(
      `${nSenzaVendite} vigneto/i senza vendite registrate nel periodo: ricavi e margine non calcolabili.`
    );
  }
  const notaOre = noteOreSenzaTariffa(oreSenzaTariffa);
  if (notaOre) notes.push(notaOre);

  /** Snapshot export: nessuna chiave che sommi ricavi+quota */
  const exportSnapshot = {
    produzioneQ: produzioneQTotale,
    resaQHa: resaQHaTotale,
    ricaviCerti: ricaviCertiTotali,
    quotaStimataStima: quotaStimataTotale,
    costi: costiTotali,
    margine: margineTotale,
    oreSenzaTariffa: euro(oreSenzaTariffa) || 0,
    byVigneto: byVigneto.map((r) => ({
      vigneto: r.label,
      produzioneQ: r.produzioneQ,
      resaQHa: r.resaQHa,
      ricaviCerti: r.ricaviCerti,
      quotaStimataStima: r.quotaStimata,
      costi: r.costi && r.costi.totale,
      margine: r.margine,
      costiCondivisi: r.costiCondivisi
    }))
  };

  return {
    byVigneto,
    altro: costiAltro
      ? { label: 'Altro', costi: costiAltro.costi, margine: null, ricaviCerti: null, quotaStimata: null }
      : null,
    totali: {
      produzioneQ: produzioneQTotale,
      resaQHa: resaQHaTotale,
      ricaviCerti: ricaviCertiTotali,
      quotaStimata: quotaStimataTotale,
      costi: costiTotali,
      costiPartial,
      margine: margineTotale,
      oreSenzaTariffa: euro(oreSenzaTariffa) || 0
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
      oreSenzaTariffa: euro(oreSenzaTariffa) || 0,
      nNonAttribuite: esclusi ? esclusi.nNonAttribuite : 0,
      importoNonAttribuite: esclusi ? (euro(esclusi.importoNonAttribuite) || 0) : 0,
      sharedTerrenoIds,
      nSenzaVendite
    },
    exportSnapshot
  };
}

/**
 * Prepara fogli Excel Report Vigneto.
 * @param {object} report
 */
export function prepareVignetoExportData(report = {}) {
  const hasParco = !!report.hasParco;
  const kpi = report.kpi || {};
  const confronto = report.confronto || {};
  const byVigneto = report.byVigneto || [];
  const notes = report.notes || [];
  const annate = report.annateConfronto || [];
  const vendemmie = report.vendemmieExport || [];

  const kpiRow = {
    produzioneQ: kpi.produzioneQ,
    resaQHa: kpi.resaQHa,
    ricaviCerti: kpi.ricaviCerti,
    quotaStimataStima: kpi.quotaStimata,
    costi: kpi.costi,
    margine: kpi.margine,
    deltaProduzione: confronto.produzioneQ && confronto.produzioneQ.delta,
    deltaRicavi: confronto.ricaviCerti && confronto.ricaviCerti.delta,
    deltaQuotaStimata: confronto.quotaStimata && confronto.quotaStimata.delta,
    deltaCosti: confronto.costi && confronto.costi.delta,
    deltaMargine: confronto.margine && confronto.margine.delta,
    annotazione: 'IVA esclusa; quota stimata non inclusa nei ricavi certi né nel margine; Conto terzi escluso'
  };

  const perVigneto = byVigneto.map((r) => {
    /** @type {Record<string, unknown>} */
    const row = {
      vigneto: r.label,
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
      costiParziali: !!(r.costi && r.costi.partial),
      costiCondivisi: !!r.costiCondivisi
    };
    if (hasParco) row.macchine = r.costi && r.costi.macchine;
    return row;
  });

  const confrontoAnnateRows = (annate || []).map((a) => ({
    annata: a.label,
    inCorso: !!a.inCorso,
    produzioneQ: a.produzioneQ,
    ricaviCerti: a.ricaviCerti,
    quotaStimataStima: a.quotaStimata,
    costi: a.costi,
    margine: a.margine
  }));

  const vendemmieRows = (vendemmie || []).map((v) => ({
    vigneto: v.vignetoLabel,
    data: v.data,
    quantitaQli: v.quantitaQli,
    ettari: v.quantitaEttari,
    varieta: v.varieta,
    destinazione: v.destinazione,
    costoVendemmia: v.costoVendemmia
  }));

  return {
    kpi: kpiRow,
    perVigneto,
    confrontoAnnate: confrontoAnnateRows,
    vendemmie: vendemmieRows,
    notes: notes.map((n) => (typeof n === 'string' ? n : String(n)))
  };
}

/**
 * Decide se un vigneto chiuso resta in elenco per l'annata (ha dati).
 * @param {object} vigneto
 * @param {{ hasVendemmie?: boolean, hasRicavi?: boolean, hasCosti?: boolean }} flags
 */
export function includeVignetoChiusoSeAttivo(vigneto, flags = {}) {
  if (!vigneto) return false;
  if (String(vigneto.statoImpianto || '') !== 'chiuso') return true;
  return !!(flags.hasVendemmie || flags.hasRicavi || flags.hasCosti);
}

/**
 * Filtro «Vigneto» singolo: solo visualizzazione (niente riga «Altro»).
 * I costi/condivisione restano quelli del calcolo sull'elenco completo.
 *
 * @param {Array<object>} byVigneto
 * @param {string} filterId
 */
export function filterByVignetoForView(byVigneto, filterId) {
  const id = filterId ? String(filterId) : '';
  if (!id) return Array.isArray(byVigneto) ? byVigneto : [];
  return (byVigneto || []).filter((r) => r && !r.isAltro && String(r.id) === id);
}

/**
 * Note con filtro singolo: niente «Altro» né conteggi multi-vigneto.
 * Sostituisce la nota ore senza tariffa con quella del perimetro filtrato
 * (ore del terreno del vigneto; 0 / assente se terreno condiviso).
 *
 * @param {string[]} notes
 * @param {string} filterId
 * @param {{ oreSenzaTariffa?: number|null }} [opts]
 */
export function filterNotesForVignetoView(notes, filterId, opts = {}) {
  if (!filterId) return [...(notes || [])];
  const replaceOre = Object.prototype.hasOwnProperty.call(opts, 'oreSenzaTariffa');
  const out = (notes || []).filter((n) => {
    if (!n) return false;
    if (/Altri costi vigneto su terreni senza vigneto/i.test(n)) return false;
    if (/vigneto\/i senza vendite/i.test(n)) return false;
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
 * Ore senza tariffa per la vista (filtro singolo o totale area).
 * Terreno condiviso → 0 (non attribuite, come costi «—»).
 *
 * @param {object|null|undefined} built output buildVignetoAnnata
 * @param {string} [filterId]
 * @param {Array<object>} [byVignetoView] righe già filtrate (opzionale)
 * @returns {number}
 */
export function oreSenzaTariffaForVignetoView(built, filterId, byVignetoView) {
  if (!filterId) {
    return Number(built && built.totali && built.totali.oreSenzaTariffa) || 0;
  }
  const rows = Array.isArray(byVignetoView)
    ? byVignetoView
    : filterByVignetoForView(built && built.byVigneto, filterId);
  if (rows.length !== 1) return 0;
  const row = rows[0];
  if (!row || row.costiCondivisi || row.oreSenzaTariffa == null) return 0;
  return Number(row.oreSenzaTariffa) || 0;
}

export default {
  buildVignetoAnnata,
  prepareVignetoExportData,
  produzioneEResa,
  filterVendemmieInRange,
  chartRicaviBarValue,
  filterByVignetoForView,
  filterNotesForVignetoView,
  oreSenzaTariffaForVignetoView,
  AVVISO_SENZA_VENDITE
};

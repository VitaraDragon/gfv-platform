/**
 * Aggregati puri Report Sintesi (annate, aree, confronti).
 * Nessuna I/O: riusa aggregaRicaviPerModulo / quotaStimataConferimenti / sumCostsFromRows.
 *
 * Regole prodotto (2026-12-06):
 * - ricavi certi = solo vendita_prodotto attribuite (imponibile); mai stimati;
 * - quota stimata sempre separata, mai sommata a ricavi/margine/totali;
 * - margine = ricavi certi − costi; «—» senza ricavi o con costi parziali;
 * - Conto terzi escluso; Macchine categoria solo con Parco Macchine.
 *
 * @module modules/report/services/report-sintesi-aggregate
 */

import {
  getAgrarianBoundsByEndYear,
  getSolarYearBounds,
  labelAnnata
} from '../js/report-time-range.js';
import { hrefWithPeriodo } from '../js/report-periodo-stato.js';
import { noteOreSenzaTariffa } from './report-labour-tariffe-resolve.js';
import {
  aggregaRicaviPerModulo,
  quotaStimataConferimenti,
  NOTA_RICAVI_RACCOLTA
} from './report-ricavi-registro.js';
import {
  euro,
  formatLocalIsoDate,
  sumCostsFromRows,
  companyTotal
} from './report-economici-aggregate.js';

/** @typedef {'frutteto'|'vigneto'|'terreni'|'altri'} SintesiAreaId */

export const SINTESI_AREA_IDS = Object.freeze(['frutteto', 'vigneto', 'terreni', 'altri']);

/**
 * @param {Iterable<string>|Set<string>|Array<string>} activeModules
 * @returns {{ frutteto: boolean, vigneto: boolean, terreni: boolean, hasParco: boolean }}
 */
export function resolveSintesiAreeAttive(activeModules) {
  const mods = new Set(
    [...(activeModules || [])].map((m) => String(m || '').toLowerCase())
  );
  return {
    frutteto: mods.has('frutteto'),
    vigneto: mods.has('vigneto'),
    terreni: mods.has('seminativo') || mods.has('orticole'),
    hasParco: mods.has('parcomacchine') || mods.has('parco-macchine')
  };
}

/**
 * Elenco annate da selezionata indietro (omogenee per confronti).
 *
 * @param {number} anno anno di riferimento (come selettore UI)
 * @param {{ modo?: 'agraria'|'solare', n?: number, now?: Date }} [opts]
 * @returns {Array<{ id: string, label: string, startIso: string, endIso: string, inCorso: boolean, annoRiferimento: number }>}
 */
export function buildAnnate(anno, opts = {}) {
  const modo = opts.modo === 'solare' ? 'solare' : 'agraria';
  const n = Math.max(1, Math.min(20, Number(opts.n) || 4));
  const now = opts.now instanceof Date ? opts.now : new Date();
  const y0 = Number(anno);
  if (!Number.isFinite(y0)) return [];

  /** @type {ReturnType<typeof buildAnnate>} */
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const y = y0 - i;
    let bounds;
    let id;
    let label;
    if (modo === 'solare') {
      bounds = getSolarYearBounds(new Date(y, 6, 1));
      id = String(y);
      label = `Anno solare ${y}`;
    } else {
      bounds = getAgrarianBoundsByEndYear(y);
      const startY = bounds.start.getFullYear();
      id = `${startY}/${startY + 1}`;
      label = `Annata agraria ${labelAnnata(y)}`;
    }
    const startIso = formatLocalIsoDate(bounds.start);
    const endIso = formatLocalIsoDate(bounds.end);
    const inCorso = now.getTime() >= bounds.start.getTime()
      && now.getTime() <= bounds.end.getTime();
    out.push({
      id,
      label,
      startIso,
      endIso,
      inCorso,
      annoRiferimento: y
    });
  }
  return out;
}

/**
 * Valore barra ricavi Chart.js: null = nessuna barra (senza vendite), mai 0 fittizio.
 * @param {number|null|undefined} ricaviCerti
 * @returns {number|null}
 */
export function chartRicaviBarValue(ricaviCerti) {
  if (ricaviCerti == null || Number.isNaN(Number(ricaviCerti))) return null;
  return Number(ricaviCerti);
}

/**
 * @param {number|null|undefined} valore
 * @param {number|null|undefined} precedente
 */
export function confrontoMetrica(valore, precedente) {
  const v = valore == null || Number.isNaN(Number(valore)) ? null : Number(valore);
  const p = precedente == null || Number.isNaN(Number(precedente)) ? null : Number(precedente);
  if (v == null || p == null) {
    return { valore: v, precedente: p, delta: null, deltaPct: null };
  }
  const delta = euro(v - p);
  const deltaPct = p === 0 ? null : euro(((v - p) / p) * 100);
  return { valore: v, precedente: p, delta, deltaPct };
}

/**
 * Confronti per metrica (mai metriche combinate ricavi+quota).
 *
 * @param {Array<{ ricaviCerti?: number|null, quotaStimata?: number|null, costi?: number|null, margine?: number|null }>} serie
 *   serie[0] = corrente, serie[1] = precedente (opzionale)
 */
export function confrontoAnnate(serie) {
  const corrente = (serie && serie[0]) || {};
  const precedente = (serie && serie[1]) || null;
  const hasPrev = !!(serie && serie.length > 1 && precedente);
  if (!hasPrev) {
    return {
      ricaviCerti: confrontoMetrica(corrente.ricaviCerti, null),
      quotaStimata: confrontoMetrica(corrente.quotaStimata, null),
      costi: confrontoMetrica(corrente.costi, null),
      margine: confrontoMetrica(corrente.margine, null),
      messaggioPrecedente: 'Nessun periodo precedente con dati'
    };
  }
  const margineCorr = corrente.margine;
  const marginePrev = precedente.margine;
  return {
    ricaviCerti: confrontoMetrica(corrente.ricaviCerti, precedente.ricaviCerti),
    quotaStimata: confrontoMetrica(corrente.quotaStimata, precedente.quotaStimata),
    costi: confrontoMetrica(corrente.costi, precedente.costi),
    margine: (margineCorr == null || marginePrev == null)
      ? { valore: margineCorr == null ? null : Number(margineCorr), precedente: marginePrev == null ? null : Number(marginePrev), delta: null, deltaPct: null }
      : confrontoMetrica(margineCorr, marginePrev),
    messaggioPrecedente: null
  };
}

/**
 * @param {object} costs output sumCostsFromRows / companyTotal
 * @param {boolean} hasParco
 */
export function costiAreaFromSum(costs, hasParco) {
  const partial = !!(costs && (
    costs.partialTotale
    || costs.partialManodopera
    || costs.partialMacchine
    || costs.partialProdotti
    || costs.partialCarburante
  ));
  /** @type {{ manodopera: number|null, prodotti: number|null, carburante: number|null, totale: number|null, partial: boolean, macchine?: number|null }} */
  const out = {
    manodopera: costs ? costs.costoManodopera : null,
    prodotti: costs ? costs.costoProdotti : null,
    carburante: costs ? costs.costoCarburante : null,
    totale: costs ? costs.totale : null,
    partial
  };
  if (hasParco) {
    out.macchine = costs ? costs.costoMacchine : null;
  }
  return out;
}

/**
 * Famiglia Economici → area Sintesi (solo se area attiva).
 * @param {string|null|undefined} famiglia
 * @param {{ frutteto?: boolean, vigneto?: boolean, terreni?: boolean }} areeAttive
 * @returns {SintesiAreaId}
 */
export function areaIdFromFamiglia(famiglia, areeAttive) {
  const f = String(famiglia || '').toLowerCase();
  if (f === 'frutteto' && areeAttive && areeAttive.frutteto) return 'frutteto';
  if (f === 'vigneto' && areeAttive && areeAttive.vigneto) return 'vigneto';
  if ((f === 'seminativo' || f === 'orticole') && areeAttive && areeAttive.terreni) return 'terreni';
  return 'altri';
}

/**
 * @param {Map<string, object>|Array<object>|null|undefined} classificazioneTerreni
 * @returns {Map<string, object>}
 */
export function classificazioneByTerrenoId(classificazioneTerreni) {
  if (classificazioneTerreni instanceof Map) return classificazioneTerreni;
  const map = new Map();
  for (const c of classificazioneTerreni || []) {
    if (c && c.terrenoId != null) map.set(String(c.terrenoId), c);
  }
  return map;
}

/**
 * Somma ricavi certi per un modulo coltura (tutti gli id).
 * @returns {number|null}
 */
function sumPerIdRicavi(perId) {
  if (!perId || perId.size === 0) return null;
  let tot = 0;
  let any = false;
  for (const bucket of perId.values()) {
    const r = Number(bucket && bucket.ricavi);
    if (Number.isFinite(r) && r > 0) {
      tot += r;
      any = true;
    }
  }
  return any ? (euro(tot) || 0) : null;
}

/**
 * Somma quota stimata perId (null se nessuna quota nota).
 * @returns {number|null}
 */
function sumPerIdQuota(perId) {
  if (!perId || perId.size === 0) return null;
  let tot = 0;
  let any = false;
  for (const bucket of perId.values()) {
    if (bucket && bucket.quotaEuro != null && Number.isFinite(Number(bucket.quotaEuro))) {
      tot += Number(bucket.quotaEuro);
      any = true;
    }
  }
  return any ? (euro(tot) || 0) : null;
}

function emptyArea(hasParco) {
  return {
    ricaviCerti: null,
    quotaStimata: null,
    costi: costiAreaFromSum(null, hasParco),
    margine: null
  };
}

/**
 * Margine area: solo su ricavi certi; null se costi parziali o ricavi assenti.
 * @param {number|null} ricaviCerti
 * @param {{ totale: number|null, partial: boolean }|null} costi
 */
export function margineDaRicaviECosti(ricaviCerti, costi) {
  if (ricaviCerti == null || Number.isNaN(Number(ricaviCerti))) return null;
  if (!costi || costi.totale == null || costi.partial) return null;
  return euro(Number(ricaviCerti) - Number(costi.totale));
}

/**
 * Costruisce la Sintesi di un'annata.
 *
 * @param {{
 *   entrate?: object[],
 *   consegne?: object[],
 *   economiciRows?: object[]|null,
 *   classificazioneTerreni?: Map|Array|null,
 *   areeAttive: { frutteto?: boolean, vigneto?: boolean, terreni?: boolean },
 *   hasParco?: boolean,
 *   startIso: string,
 *   endIso: string,
 *   entrateDisponibili?: boolean,
 *   consegneDisponibili?: boolean,
 *   economiciDisponibili?: boolean,
 *   includeCosti?: boolean,
 *   oreSenzaTariffa?: number
 * }} input
 */
export function buildSintesiAnnata(input = {}) {
  const areeAttive = input.areeAttive || {};
  const hasParco = !!input.hasParco;
  const startIso = String(input.startIso || '').slice(0, 10);
  const endIso = String(input.endIso || '').slice(0, 10);
  const includeCosti = input.includeCosti !== false;
  const entrateDisponibili = input.entrateDisponibili !== false;
  const consegneDisponibili = input.consegneDisponibili !== false;
  const economiciDisponibili = input.economiciDisponibili !== false;
  const oreSenzaTariffa = Number(input.oreSenzaTariffa) || 0;
  const entrate = Array.isArray(input.entrate) ? input.entrate : [];
  const consegne = Array.isArray(input.consegne) ? input.consegne : [];
  const rows = Array.isArray(input.economiciRows) ? input.economiciRows : [];
  const classById = classificazioneByTerrenoId(input.classificazioneTerreni);

  const hasAnyColtura = !!(areeAttive.frutteto || areeAttive.vigneto || areeAttive.terreni);

  /** @type {Record<string, ReturnType<typeof emptyArea>>} */
  const aree = {};
  if (areeAttive.frutteto) aree.frutteto = emptyArea(hasParco);
  if (areeAttive.vigneto) aree.vigneto = emptyArea(hasParco);
  if (areeAttive.terreni) aree.terreni = emptyArea(hasParco);
  aree.altri = emptyArea(hasParco);

  /** @type {string[]} */
  const notes = [];

  // --- Ricavi / quota ---
  /** @type {object|null} */
  let esclusiGlobali = null;
  /** @type {{ n: number, importo: number }} */
  const venditeTerrenoFuori = { n: 0, importo: 0 };
  let quotaNoteMerged = {
    nConferimentiSenzaConsegne: 0,
    importoSenzaConsegne: 0,
    nConsegneSenzaIncassi: 0
  };
  // nConferimentiSenzaConsegne / importoSenzaConsegne non dipendono dal modulo:
  // prenderli da una sola chiamata quota (come nNonAttribuite), non sommando per area.
  let conferimentiSenzaConsegnePresi = false;

  /**
   * @param {{ note: { nConferimentiSenzaConsegne?: number, importoSenzaConsegne?: number, nConsegneSenzaIncassi?: number } }} q
   */
  function mergeQuotaNotes(q) {
    if (!conferimentiSenzaConsegnePresi) {
      quotaNoteMerged.nConferimentiSenzaConsegne = q.note.nConferimentiSenzaConsegne || 0;
      quotaNoteMerged.importoSenzaConsegne = Number(q.note.importoSenzaConsegne) || 0;
      conferimentiSenzaConsegnePresi = true;
    }
    // nConsegneSenzaIncassi è per modulo (solo consegne del prefisso): si somma
    quotaNoteMerged.nConsegneSenzaIncassi += q.note.nConsegneSenzaIncassi || 0;
  }

  if (!hasAnyColtura) {
    notes.push('Nessuna area coltura attiva: registro vendite e consegne non letti.');
  } else if (!entrateDisponibili) {
    notes.push('Registro Vendite ed entrate non leggibile: ricavi certi non disponibili.');
  } else {
    const moduloSeed = areeAttive.frutteto
      ? 'frutteto'
      : (areeAttive.vigneto ? 'vigneto' : 'terreno');
    const seed = aggregaRicaviPerModulo(entrate, { startIso, endIso, modulo: moduloSeed });
    esclusiGlobali = seed.esclusi;

    if (areeAttive.frutteto) {
      const { perId } = moduloSeed === 'frutteto'
        ? seed
        : aggregaRicaviPerModulo(entrate, { startIso, endIso, modulo: 'frutteto' });
      aree.frutteto.ricaviCerti = sumPerIdRicavi(perId);
      if (consegneDisponibili) {
        const q = quotaStimataConferimenti(consegne, entrate, { startIso, endIso, modulo: 'frutteto' });
        aree.frutteto.quotaStimata = sumPerIdQuota(q.perId);
        mergeQuotaNotes(q);
      }
    }
    if (areeAttive.vigneto) {
      const { perId } = moduloSeed === 'vigneto'
        ? seed
        : aggregaRicaviPerModulo(entrate, { startIso, endIso, modulo: 'vigneto' });
      aree.vigneto.ricaviCerti = sumPerIdRicavi(perId);
      if (consegneDisponibili) {
        const q = quotaStimataConferimenti(consegne, entrate, { startIso, endIso, modulo: 'vigneto' });
        aree.vigneto.quotaStimata = sumPerIdQuota(q.perId);
        mergeQuotaNotes(q);
      }
    }
    if (areeAttive.terreni) {
      const { perId } = moduloSeed === 'terreno'
        ? seed
        : aggregaRicaviPerModulo(entrate, { startIso, endIso, modulo: 'terreno' });
      let tot = 0;
      let any = false;
      for (const [id, bucket] of perId.entries()) {
        const cls = classById.get(String(id));
        const fam = cls && cls.famiglia ? String(cls.famiglia).toLowerCase() : '';
        if (fam === 'seminativo' || fam === 'orticole') {
          const r = Number(bucket.ricavi) || 0;
          if (r > 0) {
            tot += r;
            any = true;
          }
        } else {
          const r = Number(bucket.ricavi) || 0;
          const n = Number(bucket.nEntrate) || 0;
          if (r > 0 || n > 0) {
            venditeTerrenoFuori.n += n;
            venditeTerrenoFuori.importo += r;
          }
        }
      }
      aree.terreni.ricaviCerti = any ? (euro(tot) || 0) : null;
      if (consegneDisponibili) {
        const q = quotaStimataConferimenti(consegne, entrate, { startIso, endIso, modulo: 'terreno' });
        let qTot = 0;
        let qAny = false;
        for (const [id, bucket] of q.perId.entries()) {
          const cls = classById.get(String(id));
          const fam = cls && cls.famiglia ? String(cls.famiglia).toLowerCase() : '';
          if (fam !== 'seminativo' && fam !== 'orticole') continue;
          if (bucket.quotaEuro != null && Number.isFinite(Number(bucket.quotaEuro))) {
            qTot += Number(bucket.quotaEuro);
            qAny = true;
          }
        }
        aree.terreni.quotaStimata = qAny ? (euro(qTot) || 0) : null;
        mergeQuotaNotes(q);
      }
    }

    if (!consegneDisponibili) {
      notes.push('Consegne non leggibili: quota stimata non disponibile.');
      for (const key of Object.keys(aree)) {
        if (key !== 'altri') aree[key].quotaStimata = null;
      }
    }
  }

  if (esclusiGlobali) {
    if (esclusiGlobali.nNonAttribuite > 0) {
      notes.push(
        `Vendite non collegate a un campo: ${esclusiGlobali.nNonAttribuite} per € ${euro(esclusiGlobali.importoNonAttribuite) || 0} (imponibile, IVA esclusa).`
      );
    }
    if (esclusiGlobali.nAltriTipi > 0) {
      notes.push(
        `Altre entrate nel periodo (PAC o tipi diversi da vendita prodotto): ${esclusiGlobali.nAltriTipi} (non nei ricavi certi).`
      );
    }
  }
  if (venditeTerrenoFuori.n > 0) {
    notes.push(
      `Vendite collegate a un terreno non Seminativo/Orticole: ${venditeTerrenoFuori.n} per € ${euro(venditeTerrenoFuori.importo) || 0}.`
    );
  }
  if (quotaNoteMerged.nConferimentiSenzaConsegne > 0) {
    notes.push(
      `Conferimenti con acconti/saldi senza consegne utili: ${quotaNoteMerged.nConferimentiSenzaConsegne} (€ ${euro(quotaNoteMerged.importoSenzaConsegne) || 0}).`
    );
  }
  if (quotaNoteMerged.nConsegneSenzaIncassi > 0) {
    notes.push(
      `Consegne senza acconti/saldi collegati: ${quotaNoteMerged.nConsegneSenzaIncassi}.`
    );
  }

  notes.push('Ricavi certi = vendite del registro Vendite ed entrate (imponibile, IVA esclusa).');
  notes.push(NOTA_RICAVI_RACCOLTA);
  notes.push('Quota stimata da acconti e saldi: non inclusa nei ricavi certi né nel margine.');
  notes.push('Margine = ricavi certi − costi; non usa la quota stimata.');
  notes.push('Costi allineati al Report Economici (stesse righe terreno × coltura).');
  if (areeAttive.frutteto) {
    notes.push('I costi del Frutteto qui seguono il Report Economici e possono differire dal Report Frutteto, che usa altre fonti.');
  }
  notes.push('Conto terzi escluso dalla Sintesi (ha il proprio report con i suoi ricavi).');

  // --- Costi ---
  /** @type {Record<string, object[]>} */
  const rowsByArea = { altri: [] };
  if (areeAttive.frutteto) rowsByArea.frutteto = [];
  if (areeAttive.vigneto) rowsByArea.vigneto = [];
  if (areeAttive.terreni) rowsByArea.terreni = [];

  let totaleEconomici = null;
  let costiCaricati = false;

  if (!includeCosti) {
    notes.push('Costi e margine non caricati per questo periodo (solo periodo scelto e precedente).');
  } else if (!economiciDisponibili) {
    notes.push('Report Economici non leggibile: costi e margine non disponibili.');
  } else {
    costiCaricati = true;
    for (const r of rows) {
      if (!r) continue;
      const attribuito = r.statoAnagrafica === 'attribuito';
      const area = attribuito
        ? areaIdFromFamiglia(r.famigliaColtura, areeAttive)
        : 'altri';
      if (!rowsByArea[area]) rowsByArea[area] = [];
      rowsByArea[area].push(r);
    }
    for (const [areaId, list] of Object.entries(rowsByArea)) {
      if (!aree[areaId]) continue;
      const sum = sumCostsFromRows(list);
      aree[areaId].costi = costiAreaFromSum(sum, hasParco);
    }
    const company = companyTotal(rows);
    totaleEconomici = company.totale;
  }

  // Margini per area
  for (const areaId of Object.keys(aree)) {
    const a = aree[areaId];
    if (areaId === 'altri') {
      a.ricaviCerti = null;
      a.quotaStimata = null;
      a.margine = null;
      continue;
    }
    if (!includeCosti || !economiciDisponibili) {
      a.margine = null;
      a.costi = costiAreaFromSum(null, hasParco);
      continue;
    }
    a.margine = margineDaRicaviECosti(a.ricaviCerti, a.costi);
  }

  // Totali
  let ricaviCertiTotali = null;
  let quotaStimataTotale = null;
  for (const areaId of Object.keys(aree)) {
    if (areaId === 'altri') continue;
    const a = aree[areaId];
    if (a.ricaviCerti != null) {
      ricaviCertiTotali = euro((ricaviCertiTotali || 0) + Number(a.ricaviCerti));
    }
    if (a.quotaStimata != null) {
      quotaStimataTotale = euro((quotaStimataTotale || 0) + Number(a.quotaStimata));
    }
  }

  let costiTotali = null;
  let costiPartial = false;
  if (costiCaricati) {
    const allLists = Object.values(rowsByArea).flat();
    const sumAll = sumCostsFromRows(allLists);
    costiTotali = sumAll.totale;
    costiPartial = !!sumAll.partialTotale;
  }

  // Margine totale: solo aree con ricavi certi; — se uno di quei costi è parziale
  let margineTotale = null;
  if (costiCaricati && ricaviCertiTotali != null) {
    let costiPerMargine = 0;
    let ok = true;
    for (const areaId of Object.keys(aree)) {
      if (areaId === 'altri') continue;
      const a = aree[areaId];
      if (a.ricaviCerti == null) continue;
      if (!a.costi || a.costi.totale == null || a.costi.partial) {
        ok = false;
        break;
      }
      costiPerMargine += Number(a.costi.totale) || 0;
    }
    if (ok) {
      margineTotale = euro(Number(ricaviCertiTotali) - costiPerMargine);
    }
  }

  notes.push(
    'Il margine totale usa i costi delle sole aree con ricavi certi; se uno di quei costi è parziale compare «—».'
  );
  const notaOre = noteOreSenzaTariffa(oreSenzaTariffa);
  if (notaOre) notes.push(notaOre);

  // Verifica somma costi = totale Economici (tolleranza centesimo)
  let riconciliazioneCostiOk = null;
  if (costiCaricati && totaleEconomici != null && costiTotali != null) {
    riconciliazioneCostiOk = Math.abs(Number(costiTotali) - Number(totaleEconomici)) < 0.02;
    if (!riconciliazioneCostiOk) {
      notes.push(
        `Attenzione: somma costi aree (€ ${costiTotali}) diversa dal Totale azienda Economici (€ ${totaleEconomici}).`
      );
    }
  }

  /** Oggetto export: nessuna chiave che sommi ricavi+quota */
  const exportSnapshot = {
    ricaviCerti: ricaviCertiTotali,
    quotaStimataStima: quotaStimataTotale,
    costi: costiTotali,
    margine: margineTotale,
    oreSenzaTariffa: euro(oreSenzaTariffa) || 0,
    aree: Object.fromEntries(
      Object.entries(aree).map(([id, a]) => [id, {
        ricaviCerti: a.ricaviCerti,
        quotaStimataStima: a.quotaStimata,
        costi: a.costi && a.costi.totale,
        margine: a.margine,
        costiDettaglio: stripCostiForExport(a.costi, hasParco)
      }])
    )
  };

  return {
    aree,
    totali: {
      ricaviCerti: ricaviCertiTotali,
      quotaStimata: quotaStimataTotale,
      costi: costiTotali,
      costiPartial,
      margine: margineTotale,
      totaleEconomici,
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
      oreSenzaTariffa: euro(oreSenzaTariffa) || 0,
      nNonAttribuite: esclusiGlobali ? esclusiGlobali.nNonAttribuite : 0,
      importoNonAttribuite: esclusiGlobali ? (euro(esclusiGlobali.importoNonAttribuite) || 0) : 0,
      venditeTerrenoNonSeminativoOrticole: {
        n: venditeTerrenoFuori.n,
        importo: euro(venditeTerrenoFuori.importo) || 0
      },
      riconciliazioneCostiOk
    },
    exportSnapshot
  };
}

/**
 * @param {object|null} costi
 * @param {boolean} hasParco
 */
function stripCostiForExport(costi, hasParco) {
  if (!costi) return null;
  /** @type {Record<string, number|null|boolean>} */
  const out = {
    manodopera: costi.manodopera,
    prodotti: costi.prodotti,
    carburante: costi.carburante,
    totale: costi.totale,
    partial: !!costi.partial
  };
  if (hasParco) out.macchine = costi.macchine;
  return out;
}

/**
 * Prepara fogli Excel (KPI, Per area, Confronto annate, Note).
 * @param {object} report output assemble/pagina
 */
export function prepareSintesiExportData(report = {}) {
  const hasParco = !!(report.hasParco);
  const kpi = report.kpi || {};
  const confronto = report.confronto || {};
  const byArea = report.byArea || [];
  const notes = report.notes || [];
  const annate = report.annateConfronto || [];

  const kpiRow = {
    ricaviCerti: kpi.ricaviCerti,
    quotaStimataStima: kpi.quotaStimata,
    costi: kpi.costi,
    margine: kpi.margine,
    deltaRicavi: confronto.ricaviCerti && confronto.ricaviCerti.delta,
    deltaQuotaStimata: confronto.quotaStimata && confronto.quotaStimata.delta,
    deltaCosti: confronto.costi && confronto.costi.delta,
    deltaMargine: confronto.margine && confronto.margine.delta,
    annotazione: 'IVA esclusa; quota stimata non inclusa nei ricavi certi né nel margine; Conto terzi escluso'
  };

  const perArea = byArea.map((r) => {
    /** @type {Record<string, unknown>} */
    const row = {
      area: r.label,
      ricaviCerti: r.ricaviCerti,
      quotaStimataStima: r.quotaStimata,
      costi: r.costi && r.costi.totale,
      manodopera: r.costi && r.costi.manodopera,
      prodotti: r.costi && r.costi.prodotti,
      carburante: r.costi && r.costi.carburante,
      margine: r.margine,
      deltaRicavi: r.deltaRicavi,
      costiParziali: !!(r.costi && r.costi.partial)
    };
    if (hasParco) row.macchine = r.costi && r.costi.macchine;
    return row;
  });

  const confrontoAnnateRows = (annate || []).map((a) => ({
    annata: a.label,
    inCorso: !!a.inCorso,
    ricaviCerti: a.ricaviCerti,
    quotaStimataStima: a.quotaStimata,
    costi: a.costi,
    margine: a.margine
  }));

  return {
    kpi: kpiRow,
    perArea,
    confrontoAnnate: confrontoAnnateRows,
    notes: notes.map((n) => (typeof n === 'string' ? n : String(n)))
  };
}

export function labelAreaSintesi(areaId) {
  const map = {
    frutteto: 'Frutteto',
    vigneto: 'Vigneto',
    terreni: 'Terreni',
    altri: 'Altri costi'
  };
  return map[areaId] || areaId;
}

/**
 * @param {string} areaId
 * @param {{ modo?: string, anno?: number|null, da?: string, a?: string }|null} [stato]
 * @returns {string}
 */
export function hrefReportDedicato(areaId, stato) {
  let href = './report-dashboard-standalone.html';
  if (areaId === 'frutteto') href = './report-frutteto-standalone.html';
  else if (areaId === 'vigneto') href = './report-standalone.html';
  else if (areaId === 'terreni') href = './report-terreni-standalone.html';
  else if (areaId === 'altri') href = './report-economici-standalone.html';
  return hrefWithPeriodo(href, stato);
}

export default {
  buildAnnate,
  buildSintesiAnnata,
  confrontoAnnate,
  confrontoMetrica,
  chartRicaviBarValue,
  resolveSintesiAreeAttive,
  prepareSintesiExportData,
  margineDaRicaviECosti,
  labelAreaSintesi,
  hrefReportDedicato
};

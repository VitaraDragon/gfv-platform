/**
 * Report Vigneto — caricamento fonti + assemblaggio.
 * I/O isolato: errori su registro / consegne / Economici / vendemmie non bloccano la pagina.
 *
 * Strategia carico:
 * - vigneti + vendemmie (range 4 annate) + entrate/consegne una sola volta;
 * - ricavi/quota/produzione per tutte le annate in memoria;
 * - costi Economici solo per annata scelta + precedente (2 caricamenti).
 *
 * @module modules/report/services/report-vigneto-service
 */

import { getCurrentTenant } from '../../../core/services/tenant-service.js';
import { resolveEffectiveModules } from '../../../core/utils/module-access-resolver.js';
import { impiantiAperti } from '../../../shared/js/impianto-aperto.js';
import { dataIsoFromAny, formatLocalIsoDate } from './report-economici-aggregate.js';
import { dataRicavoEntrata } from './report-ricavi-registro.js';
import {
  loadEconomiciPeriodBundle,
  assembleEconomiciFromBundle,
  clearEconomiciPeriodCache
} from './report-economici-service.js';
import {
  buildAnnate,
  confrontoAnnate,
  confrontoMetrica,
  chartRicaviBarValue
} from './report-sintesi-aggregate.js';
import {
  buildVignetoAnnata,
  prepareVignetoExportData,
  includeVignetoChiusoSeAttivo,
  labelVigneto,
  filterByVignetoForView,
  filterNotesForVignetoView,
  oreSenzaTariffaForVignetoView
} from './report-vigneto-aggregate.js';

export { filterByVignetoForView, filterNotesForVignetoView, oreSenzaTariffaForVignetoView };

/**
 * @returns {Promise<{ mods: string[], hasVigneto: boolean, hasParco: boolean }>}
 */
export async function resolveVignetoReportContext() {
  const tenant = await getCurrentTenant().catch(() => null);
  const mods = (resolveEffectiveModules(tenant || {}) || []).map((m) => String(m || '').toLowerCase());
  const set = new Set(mods);
  return {
    mods,
    hasVigneto: set.has('vigneto'),
    hasParco: set.has('parcomacchine') || set.has('parco-macchine')
  };
}

/**
 * Carica registro + consegne una volta (salta se modulo vigneto assente).
 * @param {{ skip?: boolean }} [opts]
 */
export async function loadVignetoRegistroBundle(opts = {}) {
  if (opts.skip) {
    return {
      entrate: [],
      consegne: [],
      entrateDisponibili: true,
      consegneDisponibili: true,
      skipped: true
    };
  }
  /** @type {object[]} */
  let entrate = [];
  let entrateDisponibili = true;
  try {
    const { getAllEntrate } = await import('../../../core/services/entrate-service.js');
    const { arricchisciEntrateConDataRicavo } = await import('./report-ricavi-raccolta.js');
    entrate = await arricchisciEntrateConDataRicavo(await getAllEntrate() || []);
  } catch (e) {
    console.warn('[report-vigneto] entrate', e && e.message);
    entrate = [];
    entrateDisponibili = false;
  }
  /** @type {object[]} */
  let consegne = [];
  let consegneDisponibili = true;
  try {
    const { getAllConsegne } = await import('../../../core/services/consegne-service.js');
    consegne = await getAllConsegne() || [];
  } catch (e) {
    console.warn('[report-vigneto] consegne', e && e.message);
    consegne = [];
    consegneDisponibili = false;
  }
  return {
    entrate,
    consegne,
    entrateDisponibili,
    consegneDisponibili,
    skipped: false
  };
}

/**
 * @param {Date} start
 * @param {Date} end
 * @param {{ activeModules?: string[], forceReload?: boolean }} [opts]
 */
export async function loadVignetoEconomiciSlice(start, end, opts = {}) {
  try {
    const bundle = await loadEconomiciPeriodBundle(start, end, {
      activeModules: opts.activeModules,
      forceReload: opts.forceReload
    });
    const assembled = assembleEconomiciFromBundle(bundle, {});
    return {
      rows: assembled.rows || [],
      classificazioneTerreni: assembled.classificazioneTerreni || [],
      oreSenzaTariffa: Number(assembled.oreSenzaTariffa) || 0,
      disponibili: true,
      startIso: formatLocalIsoDate(start),
      endIso: formatLocalIsoDate(end)
    };
  } catch (e) {
    console.warn('[report-vigneto] economici', e && e.message);
    return {
      rows: [],
      classificazioneTerreni: [],
      oreSenzaTariffa: 0,
      disponibili: false,
      startIso: formatLocalIsoDate(start),
      endIso: formatLocalIsoDate(end),
      error: e && e.message
    };
  }
}

/**
 * Carica vigneti + vendemmie sull'intervallo delle 4 annate.
 * @param {{ startIso: string, endIso: string }} rangeOverall
 */
export async function loadVignetiVendemmieBundle(rangeOverall) {
  /** @type {object[]} */
  let vignetiAll = [];
  let vignetiDisponibili = true;
  try {
    const { getAllVigneti } = await import('../../vigneto/services/vigneti-service.js');
    vignetiAll = await getAllVigneti() || [];
  } catch (e) {
    console.warn('[report-vigneto] vigneti', e && e.message);
    vignetiAll = [];
    vignetiDisponibili = false;
  }

  const startIso = String(rangeOverall.startIso || '').slice(0, 10);
  const endIso = String(rangeOverall.endIso || '').slice(0, 10);
  const annoInizio = Number(startIso.slice(0, 4)) || new Date().getFullYear() - 4;
  const annoFine = Number(endIso.slice(0, 4)) || new Date().getFullYear();

  /** @type {object[]} */
  let vendemmie = [];
  let vendemmieDisponibili = true;

  const ids = (vignetiAll || []).map((v) => v && v.id).filter(Boolean);
  if (ids.length) {
    try {
      const { getVendemmieRange } = await import('../../vigneto/services/vigneto-statistiche-service.js');
      const map = await getVendemmieRange(ids, annoInizio, annoFine);
      for (const [vignetoId, list] of map.entries()) {
        for (const vd of list || []) {
          vendemmie.push({
            ...vd,
            vignetoId: vd.vignetoId || vignetoId,
            id: vd.id
          });
        }
      }
    } catch (e) {
      console.warn('[report-vigneto] vendemmie range', e && e.message);
      vendemmie = [];
      vendemmieDisponibili = false;
    }
  }

  return {
    vignetiAll,
    vignetiDisponibili,
    vendemmie,
    vendemmieDisponibili,
    startIso,
    endIso
  };
}

/**
 * Filtra vigneti aperti + chiusi con attività nell'annata corrente.
 * @param {object[]} vignetiAll
 * @param {object} builtCorrente output buildVignetoAnnata (per flag)
 * @param {object[]} vendemmie
 * @param {string} startIso
 * @param {string} endIso
 * @param {object[]} economiciRows
 */
export function selectVignetiPerAnnata(vignetiAll, opts = {}) {
  const aperti = impiantiAperti(vignetiAll || []);
  const apertiIds = new Set(aperti.map((v) => String(v.id)));
  const chiusi = (vignetiAll || []).filter((v) => v && !apertiIds.has(String(v.id)));

  const startIso = String(opts.startIso || '').slice(0, 10);
  const endIso = String(opts.endIso || '').slice(0, 10);
  const vendemmie = opts.vendemmie || [];
  const entrate = opts.entrate || [];
  const rows = opts.economiciRows || [];
  const entrateDisponibili = opts.entrateDisponibili !== false;

  /** @type {Set<string>} */
  const hasVend = new Set();
  for (const vd of vendemmie) {
    if (!vd || vd.vignetoId == null) continue;
    const iso = dataIsoFromAny(vd.data);
    if (!iso || iso < startIso || iso > endIso) continue;
    hasVend.add(String(vd.vignetoId));
  }

  /** @type {Set<string>} */
  const hasRicavi = new Set();
  if (entrateDisponibili) {
    for (const e of entrate) {
      if (!e || String(e.tipo || '') !== 'vendita_prodotto') continue;
      const iso = dataRicavoEntrata(e);
      if (!iso || iso < startIso || iso > endIso) continue;
      if (e.vignetoId) hasRicavi.add(String(e.vignetoId));
      const rid = String(e.raccoltaId || '');
      if (rid.startsWith('vendemmia:')) {
        const parts = rid.split(':');
        if (parts[1]) hasRicavi.add(parts[1]);
      }
    }
  }

  /** @type {Set<string>} terrenoIds con costi vigneto */
  const terreniConCosti = new Set();
  for (const r of rows) {
    if (!r || r.statoAnagrafica !== 'attribuito') continue;
    if (String(r.famigliaColtura || '').toLowerCase() !== 'vigneto') continue;
    if (r.terrenoId != null) terreniConCosti.add(String(r.terrenoId));
  }

  const chiusiAttivi = chiusi.filter((v) => includeVignetoChiusoSeAttivo(v, {
    hasVendemmie: hasVend.has(String(v.id)),
    hasRicavi: hasRicavi.has(String(v.id)),
    hasCosti: v.terrenoId != null && terreniConCosti.has(String(v.terrenoId))
  }));

  return [...aperti, ...chiusiAttivi];
}

/**
 * Assembla la vista Report Vigneto.
 *
 * @param {{
 *   annate: ReturnType<typeof buildAnnate>,
 *   vigneti: object[],
 *   vendemmie: object[],
 *   registro: Awaited<ReturnType<typeof loadVignetoRegistroBundle>>,
 *   economiciCorrente?: object|null,
 *   economiciPrecedente?: object|null,
 *   hasParco: boolean,
 *   vignetoFilterId?: string|null,
 *   vendemmieDisponibili?: boolean
 * }} input
 */
export function assembleVignetoReport(input = {}) {
  const annate = input.annate || [];
  const registro = input.registro || {
    entrate: [],
    consegne: [],
    entrateDisponibili: true,
    consegneDisponibili: true
  };
  const hasParco = !!input.hasParco;
  const filterId = input.vignetoFilterId ? String(input.vignetoFilterId) : '';
  // Sempre elenco completo: condivisione terreni, «Altro» e totali devono restare coerenti.
  const vigneti = Array.isArray(input.vigneti) ? input.vigneti : [];
  const vendemmie = Array.isArray(input.vendemmie) ? input.vendemmie : [];
  const vendemmieDisponibili = input.vendemmieDisponibili !== false;

  /** @type {Array<object>} */
  const serieAnnate = [];
  /** @type {string[]} */
  const notesExtra = [];

  for (let i = 0; i < annate.length; i += 1) {
    const ann = annate[i];
    const isCorrente = i === 0;
    const isPrecedente = i === 1;
    const includeCosti = isCorrente || isPrecedente;
    let economiciRows = null;
    let economiciDisponibili = true;

    if (isCorrente && input.economiciCorrente) {
      economiciRows = input.economiciCorrente.rows;
      economiciDisponibili = input.economiciCorrente.disponibili !== false;
    } else if (isPrecedente && input.economiciPrecedente) {
      economiciRows = input.economiciPrecedente.rows;
      economiciDisponibili = input.economiciPrecedente.disponibili !== false;
    } else if (includeCosti) {
      economiciDisponibili = false;
    }

    const built = buildVignetoAnnata({
      vigneti,
      vendemmie,
      entrate: registro.entrate,
      consegne: registro.consegne,
      entrateDisponibili: registro.entrateDisponibili,
      consegneDisponibili: registro.consegneDisponibili,
      economiciRows,
      economiciDisponibili: includeCosti ? economiciDisponibili : true,
      includeCosti,
      hasParco,
      startIso: ann.startIso,
      endIso: ann.endIso,
      vendemmieDisponibili
    });

    serieAnnate.push({
      ...ann,
      built,
      produzioneQ: built.totali.produzioneQ,
      resaQHa: built.totali.resaQHa,
      ricaviCerti: built.totali.ricaviCerti,
      quotaStimata: built.totali.quotaStimata,
      costi: built.totali.costi,
      margine: built.totali.margine,
      costiPartial: built.totali.costiPartial
    });

    if (isCorrente) {
      for (const n of built.notes) notesExtra.push(n);
    }
  }

  const corrente = serieAnnate[0] || null;
  const precedente = serieAnnate[1] || null;

  /** @type {Array<object>} */
  let byVigneto = [];
  if (corrente && corrente.built) {
    for (const row of corrente.built.byVigneto) {
      const prevRow = precedente && precedente.built
        ? (precedente.built.byVigneto || []).find((r) => r.id === row.id)
        : null;
      const deltaRicavi = (row.ricaviCerti != null && prevRow && prevRow.ricaviCerti != null)
        ? Math.round((row.ricaviCerti - prevRow.ricaviCerti) * 100) / 100
        : null;
      byVigneto.push({
        ...row,
        deltaRicavi,
        serie: serieAnnate.map((s) => {
          const sa = (s.built && s.built.byVigneto || []).find((r) => r.id === row.id);
          return {
            id: s.id,
            label: s.label,
            inCorso: s.inCorso,
            produzioneQ: sa ? sa.produzioneQ : null,
            resaQHa: sa ? sa.resaQHa : null,
            ricaviCerti: sa ? sa.ricaviCerti : null,
            quotaStimata: sa ? sa.quotaStimata : null,
            costi: sa ? sa.costi : null,
            margine: sa ? sa.margine : null
          };
        })
      });
    }
    if (corrente.built.altro && corrente.built.altro.costi
      && corrente.built.altro.costi.totale != null
      && Number(corrente.built.altro.costi.totale) > 0) {
      byVigneto.push({
        id: '__altro__',
        label: 'Altro',
        isAltro: true,
        produzioneQ: null,
        resaQHa: null,
        ricaviCerti: null,
        quotaStimata: null,
        costi: corrente.built.altro.costi,
        costiCondivisi: false,
        margine: null,
        senzaVendite: false,
        avvisoSenzaVendite: null,
        deltaRicavi: null,
        vendemmie: [],
        serie: []
      });
    }
  }

  if (corrente && corrente.inCorso && precedente) {
    notesExtra.push('Periodo in corso: il confronto è con periodi interi precedenti.');
  }
  if (serieAnnate.length > 2) {
    notesExtra.push('Costi e margine dei periodi più vecchi non sono caricati (solo scelta e precedente).');
  }

  // Filtro solo sulla vista (KPI/grafici/Excel/righe): i numeri del vigneto restano quelli del calcolo completo.
  byVigneto = filterByVignetoForView(byVigneto, filterId);

  /** @type {object} */
  let kpi;
  /** @type {object} */
  let confronto;

  if (filterId && byVigneto.length === 1) {
    const row = byVigneto[0];
    const serie0 = (row.serie && row.serie[0]) || null;
    const serie1 = (row.serie && row.serie[1]) || null;
    kpi = {
      produzioneQ: row.produzioneQ,
      resaQHa: row.resaQHa,
      ricaviCerti: row.ricaviCerti,
      quotaStimata: row.quotaStimata,
      costi: row.costi ? row.costi.totale : null,
      costiPartial: !!(row.costi && row.costi.partial),
      margine: row.margine
    };
    /** @type {Array<object>} */
    const serieConfronto = [{
      ricaviCerti: serie0 ? serie0.ricaviCerti : null,
      quotaStimata: serie0 ? serie0.quotaStimata : null,
      costi: serie0 && serie0.costi ? serie0.costi.totale : null,
      margine: serie0 ? serie0.margine : null
    }];
    if (serie1) {
      serieConfronto.push({
        ricaviCerti: serie1.ricaviCerti,
        quotaStimata: serie1.quotaStimata,
        costi: serie1.costi ? serie1.costi.totale : null,
        margine: serie1.margine
      });
    }
    confronto = {
      ...confrontoAnnate(serieConfronto),
      produzioneQ: confrontoMetrica(
        serie0 ? serie0.produzioneQ : null,
        serie1 ? serie1.produzioneQ : null
      ),
      resaQHa: confrontoMetrica(
        serie0 ? serie0.resaQHa : null,
        serie1 ? serie1.resaQHa : null
      )
    };
  } else {
    confronto = {
      ...confrontoAnnate(
        serieAnnate.map((s) => ({
          ricaviCerti: s.ricaviCerti,
          quotaStimata: s.quotaStimata,
          costi: s.costi,
          margine: s.margine
        }))
      ),
      produzioneQ: confrontoMetrica(
        corrente ? corrente.produzioneQ : null,
        precedente ? precedente.produzioneQ : null
      ),
      resaQHa: confrontoMetrica(
        corrente ? corrente.resaQHa : null,
        precedente ? precedente.resaQHa : null
      )
    };
    kpi = {
      produzioneQ: corrente ? corrente.produzioneQ : null,
      resaQHa: corrente ? corrente.resaQHa : null,
      ricaviCerti: corrente ? corrente.ricaviCerti : null,
      quotaStimata: corrente ? corrente.quotaStimata : null,
      costi: corrente ? corrente.costi : null,
      costiPartial: corrente ? !!corrente.costiPartial : false,
      margine: corrente ? corrente.margine : null
    };
  }

  if (corrente && corrente.senzaConfronto && confronto) {
    confronto.messaggioPrecedente = 'Nessun confronto in modalità Intervallo';
  }

  // Produzione per annata (cronologico) — con filtro: solo il vigneto scelto
  const chartProduzione = serieAnnate.map((s) => {
    let produzioneQ = s.produzioneQ;
    if (filterId) {
      const row = (s.built && s.built.byVigneto || []).find((r) => String(r.id) === filterId);
      produzioneQ = row ? row.produzioneQ : null;
    }
    return {
      id: s.id,
      label: s.label,
      inCorso: s.inCorso,
      produzioneQ
    };
  }).reverse();

  // Ricavi certi per annata, barre impilate per vigneto (primi 6 + Altri); senza vendite → null
  const TOP_N = 6;
  const chartRicavi = serieAnnate.map((s) => {
    let rows = (s.built && s.built.byVigneto) || [];
    if (filterId) {
      rows = rows.filter((r) => String(r.id) === filterId);
    }
    const ranked = [...rows]
      .filter((r) => r.ricaviCerti != null)
      .sort((a, b) => Number(b.ricaviCerti) - Number(a.ricaviCerti));
    const top = ranked.slice(0, TOP_N);
    const rest = filterId ? [] : ranked.slice(TOP_N);
    /** @type {Record<string, number|null>} */
    const perVigneto = {};
    for (const r of top) {
      perVigneto[r.id] = chartRicaviBarValue(r.ricaviCerti);
    }
    let altri = null;
    if (rest.length) {
      altri = euroSum(rest.map((r) => r.ricaviCerti));
    }
    const totale = filterId
      ? (top[0] ? top[0].ricaviCerti : null)
      : s.ricaviCerti;
    return {
      id: s.id,
      label: s.label,
      inCorso: s.inCorso,
      totale,
      perVigneto,
      altri: altri == null ? null : chartRicaviBarValue(altri),
      topIds: top.map((r) => ({ id: r.id, label: r.label }))
    };
  }).reverse();

  const chartCosti = [];
  if (corrente && corrente.built && precedente && precedente.built) {
    const cats = hasParco
      ? ['manodopera', 'macchine', 'prodotti', 'carburante']
      : ['manodopera', 'prodotti', 'carburante'];
    for (const cat of cats) {
      const add = (built) => {
        let sum = 0;
        const rows = filterId
          ? (built.byVigneto || []).filter((r) => String(r.id) === filterId)
          : (built.byVigneto || []);
        for (const row of rows) {
          if (row.costi && row.costi[cat] != null) sum += Number(row.costi[cat]) || 0;
        }
        // Con filtro singolo non includere «Altro»
        if (!filterId && built.altro && built.altro.costi && built.altro.costi[cat] != null) {
          sum += Number(built.altro.costi[cat]) || 0;
        }
        return sum;
      };
      const v0 = add(corrente.built);
      const v1 = add(precedente.built);
      chartCosti.push({
        categoria: cat,
        label: cat === 'manodopera' ? 'Manodopera'
          : cat === 'macchine' ? 'Macchine'
            : cat === 'prodotti' ? 'Prodotti' : 'Carburante',
        corrente: Math.round(v0 * 100) / 100,
        precedente: Math.round(v1 * 100) / 100
      });
    }
  }

  /** Vendemmie export (annata corrente) — rispettano il filtro vista */
  const vendemmieExport = [];
  for (const row of byVigneto) {
    if (row.isAltro) continue;
    for (const vd of row.vendemmie || []) {
      vendemmieExport.push({
        vignetoLabel: row.label,
        ...vd
      });
    }
  }

  const oreSenzaVista = oreSenzaTariffaForVignetoView(
    corrente && corrente.built,
    filterId,
    byVigneto
  );
  const uniqueNotes = [...new Set(
    filterNotesForVignetoView(
      notesExtra,
      filterId,
      filterId ? { oreSenzaTariffa: oreSenzaVista } : {}
    ).filter(Boolean)
  )];

  return {
    ready: true,
    hasParco,
    annataCorrente: corrente,
    annataPrecedente: precedente,
    serieAnnate,
    kpi,
    confronto,
    byVigneto,
    chartProduzione,
    chartRicavi,
    chartCosti,
    notes: uniqueNotes,
    oreSenzaTariffa: oreSenzaVista,
    vendemmieExport,
    exportData: null
  };
}

function euroSum(vals) {
  let tot = 0;
  let any = false;
  for (const v of vals) {
    if (v == null || Number.isNaN(Number(v))) continue;
    tot += Number(v);
    any = true;
  }
  return any ? Math.round(tot * 100) / 100 : null;
}

/**
 * @param {ReturnType<typeof assembleVignetoReport>} report
 */
export function withVignetoExport(report) {
  if (!report) return report;
  const exportData = prepareVignetoExportData({
    hasParco: report.hasParco,
    kpi: report.kpi,
    confronto: report.confronto,
    byVigneto: report.byVigneto,
    notes: report.notes,
    vendemmieExport: report.vendemmieExport,
    annateConfronto: (report.serieAnnate || []).map((s) => ({
      label: s.label,
      inCorso: s.inCorso,
      produzioneQ: s.produzioneQ,
      ricaviCerti: s.ricaviCerti,
      quotaStimata: s.quotaStimata,
      costi: s.costi,
      margine: s.margine
    }))
  });
  return { ...report, exportData };
}

export {
  buildAnnate,
  prepareVignetoExportData,
  clearEconomiciPeriodCache,
  labelVigneto
};

export default {
  resolveVignetoReportContext,
  loadVignetoRegistroBundle,
  loadVignetoEconomiciSlice,
  loadVignetiVendemmieBundle,
  selectVignetiPerAnnata,
  assembleVignetoReport,
  withVignetoExport,
  buildAnnate
};

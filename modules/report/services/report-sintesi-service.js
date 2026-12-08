/**
 * Report Sintesi — caricamento fonti + assemblaggio.
 * I/O isolato: errori su registro / consegne / Economici non bloccano la pagina.
 *
 * Strategia carico:
 * - entrate + consegne una sola volta (se almeno un'area coltura attiva);
 * - ricavi/quota per tutte le annate in memoria;
 * - costi Economici solo per annata scelta + precedente (2 caricamenti).
 *
 * @module modules/report/services/report-sintesi-service
 */

import { getCurrentTenant } from '../../../core/services/tenant-service.js';
import { resolveEffectiveModules } from '../../../core/utils/module-access-resolver.js';
import {
  loadEconomiciPeriodBundle,
  assembleEconomiciFromBundle,
  clearEconomiciPeriodCache
} from './report-economici-service.js';
import { formatLocalIsoDate } from './report-economici-aggregate.js';
import {
  buildAnnate,
  buildSintesiAnnata,
  confrontoAnnate,
  chartRicaviBarValue,
  resolveSintesiAreeAttive,
  prepareSintesiExportData,
  labelAreaSintesi,
  hrefReportDedicato
} from './report-sintesi-aggregate.js';

/**
 * @returns {Promise<{ mods: string[], areeAttive: ReturnType<typeof resolveSintesiAreeAttive> }>}
 */
export async function resolveSintesiContext() {
  const tenant = await getCurrentTenant().catch(() => null);
  const mods = (resolveEffectiveModules(tenant || {}) || []).map((m) => String(m || '').toLowerCase());
  return {
    mods,
    areeAttive: resolveSintesiAreeAttive(mods)
  };
}

/**
 * Carica registro + consegne una volta (o salta se nessuna area coltura).
 * @param {{ skip?: boolean }} [opts]
 */
export async function loadRegistroConsegneBundle(opts = {}) {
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
    console.warn('[report-sintesi] entrate', e && e.message);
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
    console.warn('[report-sintesi] consegne', e && e.message);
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
 * Carica Economici per un intervallo (righe + classificazione).
 * @param {Date} start
 * @param {Date} end
 * @param {{ activeModules?: string[], forceReload?: boolean }} [opts]
 */
export async function loadSintesiEconomiciSlice(start, end, opts = {}) {
  try {
    const bundle = await loadEconomiciPeriodBundle(start, end, {
      activeModules: opts.activeModules,
      forceReload: opts.forceReload
    });
    const assembled = assembleEconomiciFromBundle(bundle, {});
    return {
      rows: assembled.rows || [],
      classificazioneTerreni: assembled.classificazioneTerreni || [],
      totaleAzienda: assembled.totaleAzienda || null,
      oreSenzaTariffa: Number(assembled.oreSenzaTariffa) || 0,
      disponibili: true,
      startIso: formatLocalIsoDate(start),
      endIso: formatLocalIsoDate(end)
    };
  } catch (e) {
    console.warn('[report-sintesi] economici', e && e.message);
    return {
      rows: [],
      classificazioneTerreni: [],
      totaleAzienda: null,
      oreSenzaTariffa: 0,
      disponibili: false,
      startIso: formatLocalIsoDate(start),
      endIso: formatLocalIsoDate(end),
      error: e && e.message
    };
  }
}

/**
 * Assembla la vista Sintesi per l'annata selezionata + serie confronto.
 *
 * @param {{
 *   annate: ReturnType<typeof buildAnnate>,
 *   registro: Awaited<ReturnType<typeof loadRegistroConsegneBundle>>,
 *   economiciCorrente?: Awaited<ReturnType<typeof loadSintesiEconomiciSlice>>|null,
 *   economiciPrecedente?: Awaited<ReturnType<typeof loadSintesiEconomiciSlice>>|null,
 *   areeAttive: ReturnType<typeof resolveSintesiAreeAttive>,
 *   classificazioneTerreni?: Array|Map|null
 * }} input
 */
export function assembleSintesiReport(input = {}) {
  const annate = input.annate || [];
  const registro = input.registro || {
    entrate: [],
    consegne: [],
    entrateDisponibili: true,
    consegneDisponibili: true
  };
  const areeAttive = input.areeAttive || resolveSintesiAreeAttive([]);
  const hasParco = !!areeAttive.hasParco;
  const classificazione = input.classificazioneTerreni
    || (input.economiciCorrente && input.economiciCorrente.classificazioneTerreni)
    || [];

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
    let oreSenzaTariffa = 0;

    if (isCorrente && input.economiciCorrente) {
      economiciRows = input.economiciCorrente.rows;
      economiciDisponibili = input.economiciCorrente.disponibili !== false;
      oreSenzaTariffa = Number(input.economiciCorrente.oreSenzaTariffa) || 0;
    } else if (isPrecedente && input.economiciPrecedente) {
      economiciRows = input.economiciPrecedente.rows;
      economiciDisponibili = input.economiciPrecedente.disponibili !== false;
      oreSenzaTariffa = Number(input.economiciPrecedente.oreSenzaTariffa) || 0;
    } else if (includeCosti) {
      economiciDisponibili = false;
    }

    const built = buildSintesiAnnata({
      entrate: registro.entrate,
      consegne: registro.consegne,
      entrateDisponibili: registro.entrateDisponibili,
      consegneDisponibili: registro.consegneDisponibili,
      economiciRows,
      economiciDisponibili: includeCosti ? economiciDisponibili : true,
      includeCosti,
      classificazioneTerreni: classificazione,
      areeAttive,
      hasParco,
      startIso: ann.startIso,
      endIso: ann.endIso,
      oreSenzaTariffa: includeCosti ? oreSenzaTariffa : 0
    });

    serieAnnate.push({
      ...ann,
      built,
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
  const confronto = confrontoAnnate(
    serieAnnate.map((s) => ({
      ricaviCerti: s.ricaviCerti,
      quotaStimata: s.quotaStimata,
      costi: s.costi,
      margine: s.margine
    }))
  );

  /** @type {Array<object>} */
  const byArea = [];
  if (corrente && corrente.built) {
    const order = ['frutteto', 'vigneto', 'terreni', 'altri'];
    for (const id of order) {
      const a = corrente.built.aree[id];
      if (!a) continue;
      const prevArea = precedente && precedente.built && precedente.built.aree[id]
        ? precedente.built.aree[id]
        : null;
      const deltaRicavi = (a.ricaviCerti != null && prevArea && prevArea.ricaviCerti != null)
        ? (a.ricaviCerti - prevArea.ricaviCerti)
        : null;
      byArea.push({
        id,
        label: labelAreaSintesi(id),
        hrefDedicato: hrefReportDedicato(id, input.periodoStato || null),
        ricaviCerti: a.ricaviCerti,
        quotaStimata: a.quotaStimata,
        costi: a.costi,
        margine: a.margine,
        deltaRicavi: deltaRicavi == null ? null : Math.round(deltaRicavi * 100) / 100,
        serie: serieAnnate.map((s) => {
          const sa = s.built && s.built.aree[id];
          return {
            id: s.id,
            label: s.label,
            inCorso: s.inCorso,
            ricaviCerti: sa ? sa.ricaviCerti : null,
            quotaStimata: sa ? sa.quotaStimata : null,
            costi: sa ? sa.costi : null,
            margine: sa ? sa.margine : null
          };
        })
      });
    }
  }

  if (corrente && corrente.inCorso && precedente) {
    notesExtra.push('Periodo in corso: il confronto è con periodi interi precedenti.');
  }
  if (serieAnnate.length > 2) {
    notesExtra.push('Costi e margine dei periodi più vecchi non sono caricati (solo scelta e precedente).');
  }
  if (corrente && corrente.senzaConfronto) {
    confronto.messaggioPrecedente = 'Nessun confronto in modalità Intervallo';
  }

  const kpi = {
    ricaviCerti: corrente ? corrente.ricaviCerti : null,
    quotaStimata: corrente ? corrente.quotaStimata : null,
    costi: corrente ? corrente.costi : null,
    costiPartial: corrente ? !!corrente.costiPartial : false,
    margine: corrente ? corrente.margine : null
  };

  const chartRicavi = serieAnnate.map((s) => {
    /** @type {Record<string, number|null>} */
    const perAreaVals = {};
    for (const id of ['frutteto', 'vigneto', 'terreni']) {
      const a = s.built && s.built.aree[id];
      if (!a) continue;
      // null = nessuna barra (senza vendite); mai 0 fittizio
      perAreaVals[id] = chartRicaviBarValue(a.ricaviCerti);
    }
    return {
      id: s.id,
      label: s.label,
      inCorso: s.inCorso,
      totale: s.ricaviCerti,
      perArea: perAreaVals
    };
  }).reverse(); // cronologico per grafico

  const chartCosti = [];
  if (corrente && corrente.built && precedente && precedente.built) {
    const cats = hasParco
      ? ['manodopera', 'macchine', 'prodotti', 'carburante']
      : ['manodopera', 'prodotti', 'carburante'];
    for (const cat of cats) {
      let v0 = 0;
      let v1 = 0;
      for (const area of Object.values(corrente.built.aree)) {
        if (area.costi && area.costi[cat] != null) v0 += Number(area.costi[cat]) || 0;
      }
      for (const area of Object.values(precedente.built.aree)) {
        if (area.costi && area.costi[cat] != null) v1 += Number(area.costi[cat]) || 0;
      }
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

  const uniqueNotes = [...new Set(notesExtra.filter(Boolean))];

  return {
    ready: true,
    hasParco,
    areeAttive,
    annataCorrente: corrente,
    annataPrecedente: precedente,
    serieAnnate,
    kpi,
    confronto,
    byArea,
    chartRicavi,
    chartCosti,
    notes: uniqueNotes,
    exportData: null
  };
}

/**
 * Aggancia prepareSintesiExportData al report assemblato.
 * @param {ReturnType<typeof assembleSintesiReport>} report
 */
export function withSintesiExport(report) {
  if (!report) return report;
  const exportData = prepareSintesiExportData({
    hasParco: report.hasParco,
    kpi: report.kpi,
    confronto: report.confronto,
    byArea: report.byArea,
    notes: report.notes,
    annateConfronto: (report.serieAnnate || []).map((s) => ({
      label: s.label,
      inCorso: s.inCorso,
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
  prepareSintesiExportData,
  clearEconomiciPeriodCache,
  labelAreaSintesi,
  hrefReportDedicato
};

export default {
  resolveSintesiContext,
  loadRegistroConsegneBundle,
  loadSintesiEconomiciSlice,
  assembleSintesiReport,
  withSintesiExport,
  buildAnnate
};

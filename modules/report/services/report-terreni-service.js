/**
 * Report Terreni — caricamento fonti + assemblaggio (campagna set–ago).
 * I/O isolato: errori su registro / consegne / Economici / produzione non bloccano la pagina.
 *
 * @module modules/report/services/report-terreni-service
 */

import { getCurrentTenant } from '../../../core/services/tenant-service.js';
import { resolveEffectiveModules } from '../../../core/utils/module-access-resolver.js';
import { formatLocalIsoDate } from './report-economici-aggregate.js';
import {
  loadEconomiciPeriodBundle,
  assembleEconomiciFromBundle,
  clearEconomiciPeriodCache
} from './report-economici-service.js';
import {
  loadVignetiVendemmieBundle
} from './report-vigneto-service.js';
import {
  buildTerreniCampagna,
  prepareTerreniExportData,
  filterByFamigliaTerrenoForView,
  filterNotesForTerreniView,
  oreSenzaTariffaForTerreniView,
  totaliFromTerreniView,
  buildCampagne,
  confrontoAnnate,
  confrontoMetrica,
  chartRicaviBarValue,
  labelFamigliaGruppo,
  FAMIGLIA_SENZA_COLTURA
} from './report-terreni-aggregate.js';

export {
  filterByFamigliaTerrenoForView,
  filterNotesForTerreniView,
  oreSenzaTariffaForTerreniView,
  totaliFromTerreniView,
  buildCampagne,
  labelFamigliaGruppo,
  FAMIGLIA_SENZA_COLTURA
};

/**
 * @returns {Promise<{
 *   mods: string[],
 *   hasParco: boolean,
 *   famiglieAttive: { vigneto: boolean, frutteto: boolean, seminativo: boolean, orticole: boolean }
 * }>}
 */
export async function resolveTerreniReportContext() {
  const tenant = await getCurrentTenant().catch(() => null);
  const mods = (resolveEffectiveModules(tenant || {}) || []).map((m) => String(m || '').toLowerCase());
  const set = new Set(mods);
  return {
    mods,
    hasParco: set.has('parcomacchine') || set.has('parco-macchine'),
    famiglieAttive: {
      vigneto: set.has('vigneto'),
      frutteto: set.has('frutteto'),
      seminativo: set.has('seminativo') || set.has('seminativi'),
      orticole: set.has('orticole')
    }
  };
}

/**
 * @param {{ skip?: boolean }} [opts]
 */
export async function loadTerreniRegistroBundle(opts = {}) {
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
    console.warn('[report-terreni] entrate', e && e.message);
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
    console.warn('[report-terreni] consegne', e && e.message);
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
export async function loadTerreniEconomiciSlice(start, end, opts = {}) {
  try {
    const bundle = await loadEconomiciPeriodBundle(start, end, {
      activeModules: opts.activeModules,
      forceReload: opts.forceReload
    });
    const assembled = assembleEconomiciFromBundle(bundle, {});
    return {
      rows: assembled.rows || [],
      classificazioneTerreni: assembled.classificazioneTerreni || [],
      disponibili: true,
      startIso: formatLocalIsoDate(start),
      endIso: formatLocalIsoDate(end)
    };
  } catch (e) {
    console.warn('[report-terreni] economici', e && e.message);
    return {
      rows: [],
      classificazioneTerreni: [],
      disponibili: false,
      startIso: formatLocalIsoDate(start),
      endIso: formatLocalIsoDate(end),
      error: e && e.message
    };
  }
}

/**
 * Carica impianti + produzione sull'intervallo delle 4 campagne (solo moduli attivi).
 * @param {{ startIso: string, endIso: string }} rangeOverall
 * @param {{ famiglieAttive?: object }} [opts]
 */
export async function loadTerreniProduzioneBundle(rangeOverall, opts = {}) {
  const famiglieAttive = opts.famiglieAttive || {};
  const startIso = String(rangeOverall.startIso || '').slice(0, 10);
  const endIso = String(rangeOverall.endIso || '').slice(0, 10);

  /** @type {object[]} */
  let vigneti = [];
  /** @type {object[]} */
  let vendemmie = [];
  let vendemmieDisponibili = true;

  if (famiglieAttive.vigneto) {
    try {
      const bundle = await loadVignetiVendemmieBundle({ startIso, endIso });
      vigneti = bundle.vignetiAll || [];
      vendemmie = bundle.vendemmie || [];
      vendemmieDisponibili = bundle.vendemmieDisponibili !== false && bundle.vignetiDisponibili !== false;
    } catch (e) {
      console.warn('[report-terreni] vigneti/vendemmie', e && e.message);
      vigneti = [];
      vendemmie = [];
      vendemmieDisponibili = false;
    }
  }

  /** @type {object[]} */
  let frutteti = [];
  /** @type {object[]} */
  let raccolteFrutteto = [];
  let raccolteFruttetoDisponibili = true;

  if (famiglieAttive.frutteto) {
    try {
      const { getAllFrutteti } = await import('../../frutteto/services/frutteti-service.js');
      frutteti = await getAllFrutteti().catch(() => []) || [];
    } catch (e) {
      console.warn('[report-terreni] frutteti', e && e.message);
      frutteti = [];
      raccolteFruttetoDisponibili = false;
    }
    if (raccolteFruttetoDisponibili && frutteti.length) {
      try {
        const { getRaccolte } = await import('../../frutteto/services/raccolta-frutta-service.js');
        const y0 = Number(startIso.slice(0, 4)) || new Date().getFullYear() - 4;
        const y1 = Number(endIso.slice(0, 4)) || new Date().getFullYear();
        const years = [];
        for (let y = y0; y <= y1; y += 1) years.push(y);
        await Promise.all(
          frutteti.map(async (f) => {
            if (!f || !f.id) return;
            for (const anno of years) {
              try {
                const list = await getRaccolte(f.id, { anno, orderBy: 'data', orderDirection: 'desc' });
                for (const r of list || []) {
                  raccolteFrutteto.push({
                    ...r,
                    fruttetoId: r.fruttetoId || f.id,
                    terrenoId: r.terrenoId || f.terrenoId,
                    id: r.id
                  });
                }
              } catch (e) {
                console.warn('[report-terreni] raccolte frutteto', f.id, anno, e && e.message);
              }
            }
          })
        );
      } catch (e) {
        console.warn('[report-terreni] raccolte frutteto load', e && e.message);
        raccolteFrutteto = [];
        raccolteFruttetoDisponibili = false;
      }
    }
  }

  /** @type {object[]} */
  let raccolteSeminativo = [];
  let raccolteSeminativoDisponibili = true;
  if (famiglieAttive.seminativo) {
    try {
      const { getAllRaccolteSeminativo } = await import('../../seminativo/services/raccolta-service.js');
      raccolteSeminativo = await getAllRaccolteSeminativo().catch(() => []) || [];
    } catch (e) {
      console.warn('[report-terreni] raccolte seminativo', e && e.message);
      raccolteSeminativo = [];
      raccolteSeminativoDisponibili = false;
    }
  }

  /** @type {object[]} */
  let raccolteOrticole = [];
  let raccolteOrticoleDisponibili = true;
  if (famiglieAttive.orticole) {
    try {
      const { getAllRaccolteOrticole } = await import('../../orticole/services/raccolta-service.js');
      raccolteOrticole = await getAllRaccolteOrticole().catch(() => []) || [];
    } catch (e) {
      console.warn('[report-terreni] raccolte orticole', e && e.message);
      raccolteOrticole = [];
      raccolteOrticoleDisponibili = false;
    }
  }

  const raccolteDisponibili = (!famiglieAttive.frutteto || raccolteFruttetoDisponibili)
    && (!famiglieAttive.seminativo || raccolteSeminativoDisponibili)
    && (!famiglieAttive.orticole || raccolteOrticoleDisponibili);

  return {
    impianti: { vigneti, frutteti },
    vendemmie,
    vendemmieDisponibili,
    raccolte: {
      seminativo: raccolteSeminativo,
      orticole: raccolteOrticole,
      frutteto: raccolteFrutteto
    },
    raccolteDisponibili,
    startIso,
    endIso
  };
}

/**
 * Assembla la vista Report Terreni.
 *
 * @param {{
 *   campagne: ReturnType<typeof buildCampagne>,
 *   terreni?: object[],
 *   produzione?: object,
 *   registro?: object,
 *   economiciCorrente?: object|null,
 *   economiciPrecedente?: object|null,
 *   hasParco: boolean,
 *   famiglieAttive: object,
 *   famigliaFilter?: string|null,
 *   terrenoFilterId?: string|null
 * }} input
 */
export function assembleTerreniReport(input = {}) {
  const campagne = input.campagne || [];
  const registro = input.registro || {
    entrate: [],
    consegne: [],
    entrateDisponibili: true,
    consegneDisponibili: true
  };
  const hasParco = !!input.hasParco;
  const famiglieAttive = input.famiglieAttive || {};
  const famigliaFilter = input.famigliaFilter ? String(input.famigliaFilter) : '';
  const terrenoFilterId = input.terrenoFilterId ? String(input.terrenoFilterId) : '';
  const produzione = input.produzione || {
    impianti: { vigneti: [], frutteti: [] },
    vendemmie: [],
    vendemmieDisponibili: true,
    raccolte: { seminativo: [], orticole: [], frutteto: [] },
    raccolteDisponibili: true
  };

  /** Classificazione: preferisci quella Economici corrente (completa), altrimenti input.terreni */
  const terreniCorrente = (input.economiciCorrente && input.economiciCorrente.classificazioneTerreni)
    || input.terreni
    || [];

  /** @type {Array<object>} */
  const serieCampagne = [];
  /** @type {string[]} */
  const notesExtra = [];

  for (let i = 0; i < campagne.length; i += 1) {
    const camp = campagne[i];
    const isCorrente = i === 0;
    const isPrecedente = i === 1;
    const includeCosti = isCorrente || isPrecedente;
    let economiciRows = null;
    let economiciDisponibili = true;
    let terreni = terreniCorrente;

    if (isCorrente && input.economiciCorrente) {
      economiciRows = input.economiciCorrente.rows;
      economiciDisponibili = input.economiciCorrente.disponibili !== false;
      if (input.economiciCorrente.classificazioneTerreni) {
        terreni = input.economiciCorrente.classificazioneTerreni;
      }
    } else if (isPrecedente && input.economiciPrecedente) {
      economiciRows = input.economiciPrecedente.rows;
      economiciDisponibili = input.economiciPrecedente.disponibili !== false;
    } else if (includeCosti) {
      economiciDisponibili = false;
    }

    const built = buildTerreniCampagna({
      terreni,
      impianti: produzione.impianti,
      raccolte: produzione.raccolte,
      vendemmie: produzione.vendemmie,
      entrate: registro.entrate,
      consegne: registro.consegne,
      entrateDisponibili: registro.entrateDisponibili,
      consegneDisponibili: registro.consegneDisponibili,
      economiciRows,
      economiciDisponibili: includeCosti ? economiciDisponibili : true,
      includeCosti,
      hasParco,
      famiglieAttive,
      startIso: camp.startIso,
      endIso: camp.endIso,
      vendemmieDisponibili: produzione.vendemmieDisponibili,
      raccolteDisponibili: produzione.raccolteDisponibili,
      periodoStato: input.periodoStato || null
    });

    serieCampagne.push({
      ...camp,
      built,
      produzioneQ: built.totali.produzioneQ,
      resaQHa: built.totali.resaQHa,
      ricaviCerti: built.totali.ricaviCerti,
      quotaStimata: built.totali.quotaStimata,
      costi: built.totali.costi,
      margine: built.totali.margine,
      costiPartial: built.totali.costiPartial,
      nTerreni: built.totali.nTerreni,
      ettari: built.totali.ettari,
      oreSenzaTariffa: built.totali.oreSenzaTariffa
    });

    if (isCorrente) {
      for (const n of built.notes) notesExtra.push(n);
    }
  }

  const corrente = serieCampagne[0] || null;
  const precedente = serieCampagne[1] || null;

  /** @type {Array<object>} */
  let byTerreno = [];
  if (corrente && corrente.built) {
    for (const row of corrente.built.byTerreno) {
      const prevRow = precedente && precedente.built
        ? (precedente.built.byTerreno || []).find((r) => r.id === row.id)
        : null;
      const deltaRicavi = (row.ricaviCerti != null && prevRow && prevRow.ricaviCerti != null)
        ? Math.round((row.ricaviCerti - prevRow.ricaviCerti) * 100) / 100
        : null;
      byTerreno.push({
        ...row,
        deltaRicavi,
        serie: serieCampagne.map((s) => {
          const sa = (s.built && s.built.byTerreno || []).find((r) => r.id === row.id);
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
  }

  if (corrente && corrente.inCorso && precedente) {
    notesExtra.push('Periodo in corso: il confronto è con periodi interi precedenti.');
  }
  if (serieCampagne.length > 2) {
    notesExtra.push('Costi e margine dei periodi più vecchi non sono caricati (solo scelta e precedente).');
  }

  // Filtro solo vista
  byTerreno = filterByFamigliaTerrenoForView(byTerreno, {
    famiglia: famigliaFilter || null,
    terrenoId: terrenoFilterId || null
  });

  const hasViewFilter = !!(famigliaFilter || terrenoFilterId);
  const totaliVista = hasViewFilter
    ? totaliFromTerreniView(byTerreno, { hasParco, includeCosti: true })
    : (corrente ? corrente.built.totali : null);

  /** @type {object} */
  let kpi;
  /** @type {object} */
  let confronto;

  if (hasViewFilter && totaliVista) {
    const serie0 = byTerreno.length === 1 && byTerreno[0].serie ? byTerreno[0].serie[0] : null;
    const serie1 = byTerreno.length === 1 && byTerreno[0].serie ? byTerreno[0].serie[1] : null;
    if (byTerreno.length === 1 && serie0) {
      kpi = {
        produzioneQ: byTerreno[0].produzioneQ,
        resaQHa: byTerreno[0].resaQHa,
        ricaviCerti: byTerreno[0].ricaviCerti,
        quotaStimata: byTerreno[0].quotaStimata,
        costi: byTerreno[0].costi ? byTerreno[0].costi.totale : null,
        costiPartial: !!(byTerreno[0].costi && byTerreno[0].costi.partial),
        margine: byTerreno[0].margine,
        nTerreni: 1,
        ettari: byTerreno[0].ettari,
        oreSenzaTariffa: byTerreno[0].oreSenzaTariffa
      };
      const serieConfronto = [{
        ricaviCerti: serie0.ricaviCerti,
        quotaStimata: serie0.quotaStimata,
        costi: serie0.costi ? serie0.costi.totale : null,
        margine: serie0.margine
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
        produzioneQ: confrontoMetrica(serie0.produzioneQ, serie1 ? serie1.produzioneQ : null),
        resaQHa: confrontoMetrica(serie0.resaQHa, serie1 ? serie1.resaQHa : null)
      };
    } else {
      // Filtro famiglia: ricalcola KPI sulla vista; confronti da serie filtrate
      const serieFiltrata = serieCampagne.map((s) => {
        const rows = filterByFamigliaTerrenoForView(
          (s.built && s.built.byTerreno) || [],
          { famiglia: famigliaFilter || null, terrenoId: terrenoFilterId || null }
        );
        const tot = totaliFromTerreniView(rows, { hasParco, includeCosti: s.built && s.built.meta && s.built.meta.includeCosti });
        return { ...s, ...tot, rows };
      });
      const c0 = serieFiltrata[0];
      const c1 = serieFiltrata[1];
      kpi = {
        produzioneQ: c0 ? c0.produzioneQ : null,
        resaQHa: c0 ? c0.resaQHa : null,
        ricaviCerti: c0 ? c0.ricaviCerti : null,
        quotaStimata: c0 ? c0.quotaStimata : null,
        costi: c0 ? c0.costi : null,
        costiPartial: c0 ? !!c0.costiPartial : false,
        margine: c0 ? c0.margine : null,
        nTerreni: c0 ? c0.nTerreni : 0,
        ettari: c0 ? c0.ettari : null,
        oreSenzaTariffa: c0 ? c0.oreSenzaTariffa : 0
      };
      confronto = {
        ...confrontoAnnate(serieFiltrata.map((s) => ({
          ricaviCerti: s.ricaviCerti,
          quotaStimata: s.quotaStimata,
          costi: s.costi,
          margine: s.margine
        }))),
        produzioneQ: confrontoMetrica(c0 ? c0.produzioneQ : null, c1 ? c1.produzioneQ : null),
        resaQHa: confrontoMetrica(c0 ? c0.resaQHa : null, c1 ? c1.resaQHa : null)
      };
    }
  } else {
    confronto = {
      ...confrontoAnnate(
        serieCampagne.map((s) => ({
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
      margine: corrente ? corrente.margine : null,
      nTerreni: corrente ? corrente.nTerreni : 0,
      ettari: corrente ? corrente.ettari : null,
      oreSenzaTariffa: corrente ? corrente.oreSenzaTariffa : 0
    };
  }

  if (corrente && corrente.senzaConfronto && confronto) {
    confronto.messaggioPrecedente = 'Nessun confronto in modalità Intervallo';
  }

  // Chart produzione: stacked per famiglia
  const chartProduzione = serieCampagne.map((s) => {
    const rows = filterByFamigliaTerrenoForView(
      (s.built && s.built.byTerreno) || [],
      { famiglia: famigliaFilter || null, terrenoId: terrenoFilterId || null }
    );
    /** @type {Record<string, number>} */
    const perFamiglia = {};
    for (const r of rows) {
      const key = r.famigliaGruppo || FAMIGLIA_SENZA_COLTURA;
      if (r.produzioneQ == null) continue;
      perFamiglia[key] = Math.round(((perFamiglia[key] || 0) + Number(r.produzioneQ)) * 100) / 100;
    }
    return {
      id: s.id,
      label: s.label,
      inCorso: s.inCorso,
      produzioneQ: rows.reduce((acc, r) => (
        r.produzioneQ == null ? acc : Math.round(((acc || 0) + Number(r.produzioneQ)) * 100) / 100
      ), null),
      perFamiglia
    };
  }).reverse();

  // Chart ricavi: stacked per terreno (top 6 + Altri); senza vendite → nessuna barra
  const TOP_N = 6;
  const chartRicavi = serieCampagne.map((s) => {
    let rows = filterByFamigliaTerrenoForView(
      (s.built && s.built.byTerreno) || [],
      { famiglia: famigliaFilter || null, terrenoId: terrenoFilterId || null }
    );
    const ranked = [...rows]
      .filter((r) => r.ricaviCerti != null)
      .sort((a, b) => Number(b.ricaviCerti) - Number(a.ricaviCerti));
    const top = ranked.slice(0, TOP_N);
    const rest = terrenoFilterId ? [] : ranked.slice(TOP_N);
    /** @type {Record<string, number|null>} */
    const perTerreno = {};
    for (const r of top) {
      perTerreno[r.id] = chartRicaviBarValue(r.ricaviCerti);
    }
    let altri = null;
    if (rest.length) {
      altri = euroSum(rest.map((r) => r.ricaviCerti));
    }
    return {
      id: s.id,
      label: s.label,
      inCorso: s.inCorso,
      perTerreno,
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
        const rows = filterByFamigliaTerrenoForView(
          built.byTerreno || [],
          { famiglia: famigliaFilter || null, terrenoId: terrenoFilterId || null }
        );
        for (const row of rows) {
          if (row.costi && row.costi[cat] != null) sum += Number(row.costi[cat]) || 0;
        }
        return sum;
      };
      chartCosti.push({
        categoria: cat,
        label: cat === 'manodopera' ? 'Manodopera'
          : cat === 'macchine' ? 'Macchine'
            : cat === 'prodotti' ? 'Prodotti' : 'Carburante',
        corrente: Math.round(add(corrente.built) * 100) / 100,
        precedente: Math.round(add(precedente.built) * 100) / 100
      });
    }
  }

  /** @type {object[]} */
  const raccolteExport = [];
  /** @type {object[]} */
  const costiPerColturaExport = [];
  for (const row of byTerreno) {
    for (const rc of row.raccolte || []) {
      raccolteExport.push({
        terrenoLabel: row.label,
        ...rc
      });
    }
    for (const c of row.costiPerColtura || []) {
      costiPerColturaExport.push({
        terrenoLabel: row.label,
        ...c
      });
    }
  }

  const oreSenzaVista = oreSenzaTariffaForTerreniView(byTerreno);
  if (hasViewFilter && kpi) {
    kpi.oreSenzaTariffa = oreSenzaVista;
  }

  const uniqueNotes = [...new Set(
    filterNotesForTerreniView(
      notesExtra,
      { famiglia: famigliaFilter || null, terrenoId: terrenoFilterId || null },
      hasViewFilter ? { oreSenzaTariffa: oreSenzaVista } : {}
    ).filter(Boolean)
  )];

  /** Opzioni filtro famiglia presenti nei dati */
  const famigliePresenti = [];
  const seenFam = new Set();
  if (corrente && corrente.built) {
    for (const r of corrente.built.byTerreno || []) {
      const g = r.famigliaGruppo;
      if (!g || seenFam.has(g)) continue;
      seenFam.add(g);
      famigliePresenti.push({ value: g, label: labelFamigliaGruppo(g) });
    }
  }

  return {
    ready: true,
    hasParco,
    famiglieAttive,
    campagnaCorrente: corrente,
    campagnaPrecedente: precedente,
    serieCampagne,
    kpi,
    confronto,
    byTerreno,
    chartProduzione,
    chartRicavi,
    chartCosti,
    notes: uniqueNotes,
    oreSenzaTariffa: oreSenzaVista,
    raccolteExport,
    costiPerColturaExport,
    famigliePresenti,
    terreniOptions: (corrente && corrente.built
      ? corrente.built.byTerreno
      : []).map((r) => ({ id: r.id, label: r.label, famigliaGruppo: r.famigliaGruppo })),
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
 * @param {ReturnType<typeof assembleTerreniReport>} report
 */
export function withTerreniExport(report) {
  if (!report) return report;
  const exportData = prepareTerreniExportData({
    hasParco: report.hasParco,
    kpi: report.kpi,
    confronto: report.confronto,
    byTerreno: report.byTerreno,
    notes: report.notes,
    raccolteExport: report.raccolteExport,
    costiPerColturaExport: report.costiPerColturaExport,
    campagneConfronto: (report.serieCampagne || []).map((s) => ({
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
  prepareTerreniExportData,
  clearEconomiciPeriodCache
};

export default {
  resolveTerreniReportContext,
  loadTerreniRegistroBundle,
  loadTerreniEconomiciSlice,
  loadTerreniProduzioneBundle,
  assembleTerreniReport,
  withTerreniExport,
  buildCampagne
};

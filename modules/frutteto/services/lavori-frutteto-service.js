/**
 * Lavori Frutteto Service - Servizio per integrazione Sistema Lavori/Diario con Modulo Frutteto
 * Aggrega automaticamente le spese dai lavori registrati e aggiorna i dati del frutteto
 * 
 * @module modules/frutteto/services/lavori-frutteto-service
 */

import { getCurrentTenantId } from '../../../core/services/tenant-service.js';
import { getAllLavori, getLavoro } from '../../../core/services/lavori-service.js';
import { getFrutteto, updateFrutteto, getAllFrutteti } from './frutteti-service.js';
import {
  getTariffaOperaio,
  getTariffaOperaioConfigurata,
  getTariffaProprietario,
  getTariffaProprietarioConfigurata
} from '../../../core/services/calcolo-compensi-service.js';
import {
  getCollectionData,
  getDb,
  getDocumentData
} from '../../../core/services/firebase-service.js';
import { costoOreMacchinaAllaData, normalizzaDataIso, tariffaMacchinaAllaData } from '../../../core/services/tariffa-macchina.js';
import { costoOreMacchinaConVoce, resolveMezzoOreMacchina } from '../../report/services/report-macchine-shared.js';
import { formatEuroIt } from '../../../shared/js/formato-quantita.js';

/**
 * Normalizza tipo lavoro per mappatura (lowercase, rimuovi spazi)
 * @param {string} tipoLavoro - Tipo lavoro
 * @returns {string} Tipo lavoro normalizzato
 */
function normalizzaTipoLavoro(tipoLavoro) {
  if (!tipoLavoro) return 'default';
  return tipoLavoro.toLowerCase().trim().replace(/\s+/g, '_');
}

/**
 * Ottieni categoria manodopera per tipo lavoro (fallback keyword, allineato a vigneto)
 * Usato per aggregare spese per categoria (potatura, trattamenti, raccolta, lavorazione terreno, altro).
 * @param {string} tipoLavoro - Tipo lavoro (es. "Potatura Manuale", "Raccolta Frutta")
 * @param {string} sottocategoriaCodice - Codice sottocategoria (opzionale, non usato)
 * @param {Object} lavoro - Dati lavoro (opzionale)
 * @returns {Promise<{ categoriaNome: string, categoriaCodice: string }>}
 */
async function getCategoriaManodoperaPerTipoLavoro(tipoLavoro, sottocategoriaCodice = null, lavoro = null) {
  try {
    const tipoNormalizzato = (tipoLavoro || '').toLowerCase();
    let categoriaNome = 'Altro';
    let categoriaCodice = 'altro';

    if (tipoNormalizzato.includes('potatura') || tipoNormalizzato.includes('spollonatura')) {
      categoriaNome = 'Potatura';
      categoriaCodice = 'potatura';
    } else if (tipoNormalizzato.includes('trattamento') || tipoNormalizzato.includes('antifungino') || tipoNormalizzato.includes('insetticida') || tipoNormalizzato.includes('fertilizzante')) {
      categoriaNome = 'Trattamenti';
      categoriaCodice = 'trattamenti';
    } else if (tipoNormalizzato.includes('raccolta') || tipoNormalizzato.includes('vendemmia') || tipoNormalizzato.includes('frutta')) {
      categoriaNome = 'Raccolta';
      categoriaCodice = 'raccolta';
    } else if (tipoNormalizzato.includes('lavorazione') || tipoNormalizzato.includes('aratura') || tipoNormalizzato.includes('erpicatura') || tipoNormalizzato.includes('fresatura') || tipoNormalizzato.includes('vangatura')) {
      categoriaNome = 'Lavorazione del Terreno';
      categoriaCodice = 'lavorazione_terreno';
    } else if (tipoNormalizzato.includes('diserbo')) {
      categoriaNome = 'Diserbo';
      categoriaCodice = 'diserbo';
    } else if (tipoNormalizzato.includes('semina') || tipoNormalizzato.includes('piantagione') || tipoNormalizzato.includes('trapianto')) {
      categoriaNome = 'Semina e Piantagione';
      categoriaCodice = 'semina_piantagione';
    } else if ((tipoNormalizzato.includes('gestione') && tipoNormalizzato.includes('verde')) || tipoNormalizzato.includes('falciatura') || tipoNormalizzato.includes('taglio')) {
      categoriaNome = 'Gestione del Verde';
      categoriaCodice = 'gestione_verde';
    } else if (tipoNormalizzato.includes('trasporto')) {
      categoriaNome = 'Trasporto';
      categoriaCodice = 'trasporto';
    } else if (tipoNormalizzato.includes('manutenzione') || tipoNormalizzato.includes('riparazione')) {
      categoriaNome = 'Manutenzione';
      categoriaCodice = 'manutenzione';
    }

    return { categoriaNome, categoriaCodice };
  } catch (error) {
    console.warn('[LAVORI-FRUTTETO] Errore recupero categoria manodopera:', error);
    return { categoriaNome: 'Altro', categoriaCodice: 'altro' };
  }
}

/**
 * Ottieni tutti i lavori collegati a un terreno (e quindi potenzialmente a un frutteto)
 * @param {string} terrenoId - ID terreno
 * @param {Object} options - Opzioni
 * @param {number} options.anno - Filtra per anno (opzionale)
 * @param {string} options.stato - Filtra per stato (opzionale, default: 'completato')
 * @returns {Promise<Array>} Array di lavori con costi calcolati
 */
export async function getLavoriPerTerreno(terrenoId, options = {}) {
  try {
    const { anno = null, stato = 'completato' } = options;
    
    // Recupera TUTTI i lavori (senza filtri e senza orderBy) per evitare indice composito
    // Poi filtra lato client per terrenoId, stato e anno
    const tenantId = getCurrentTenantId();
    const { getCollectionData } = await import('../../../core/services/firebase-service.js');
    const documentsRaw = await getCollectionData('lavori', {
      tenantId,
      orderBy: null,
      orderDirection: null
    });
    
    // Converti in oggetti Lavoro ma preserva dati raw per accesso ai Timestamp
    const lavori = documentsRaw
      .filter(doc => {
        // Filtra per terrenoId
        if (doc.terrenoId !== terrenoId) return false;
        
        // Filtra per stato
        if (stato && doc.stato !== stato) return false;
        
        // Filtra per anno se specificato
        if (anno) {
          const dataInizio = doc.dataInizio?.toDate ? doc.dataInizio.toDate() : (doc.dataInizio ? new Date(doc.dataInizio) : null);
          if (!dataInizio || dataInizio.getFullYear() !== anno) return false;
        }
        
        return true;
      })
      .map(doc => ({
        id: doc.id,
        ...doc,
        // Preserva Timestamp originali per calcoli
        dataInizioRaw: doc.dataInizio,
        dataFineRaw: doc.dataFine
      }));
    
    // Ordina per data (più recente prima)
    lavori.sort((a, b) => {
      const dataA = a.dataInizioRaw?.toDate ? a.dataInizioRaw.toDate() : (a.dataInizio ? new Date(a.dataInizio) : new Date(0));
      const dataB = b.dataInizioRaw?.toDate ? b.dataInizioRaw.toDate() : (b.dataInizio ? new Date(b.dataInizio) : new Date(0));
      return dataB - dataA;
    });
    
    return lavori;
  } catch (error) {
    console.error('[LAVORI-FRUTTETO] Errore recupero lavori per terreno:', error);
    return [];
  }
}

/**
 * Giorno ISO locale YYYY-MM-DD da Date / Timestamp / stringa.
 * @param {Date|object|string|null|undefined} val
 * @returns {string|null}
 */
function toIsoDayLocal(val) {
  if (!val) return null;
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
  const d = val instanceof Date
    ? val
    : (typeof val.toDate === 'function' ? val.toDate() : new Date(val));
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * @param {Date|string} start
 * @param {Date|string} end
 * @returns {{ startIso: string, endIso: string }}
 */
function periodBoundsIso(start, end) {
  const startIso = toIsoDayLocal(start) || '1970-01-01';
  const endIso = toIsoDayLocal(end) || '9999-12-31';
  return { startIso, endIso };
}

/**
 * Spese vuote (stesso shape di aggregaSpeseFruttetoAnno).
 * @returns {object}
 */
function emptySpeseFrutteto() {
  return {
    speseManodoperaAnno: 0,
    speseMacchineAnno: 0,
    speseProdottiAnno: 0,
    spesePotaturaAnno: 0,
    speseTrattamentiAnno: 0,
    speseRaccoltaAnno: 0,
    speseTotaleAnno: 0,
    costoTotaleAnno: 0,
    costiMensili: [],
    undatedNotes: [],
    vociMacchineIncomplete: [],
    oreSenzaTariffa: 0,
    missingManodopera: false
  };
}

/**
 * Aggrega spese frutteto nel periodo [start, end] (inclusive, giorno locale).
 * Manodopera/macchine da ore validate per ora.data nel periodo (come Economici);
 * prodotti/trattamenti e diario diretto per la loro data. Deduplica i lavori per id.
 *
 * @param {string} fruttetoId
 * @param {Date|string} start
 * @param {Date|string} end
 * @param {{ soloTariffeConfigurate?: boolean }} [opts]
 * @returns {Promise<object>} Spese + costiMensili [{ym,costi}] + undatedNotes
 */
async function aggregaSpeseFruttetoPeriodoImpl(fruttetoId, start, end, opts = {}) {
  const soloTariffeConfigurate = !!(opts && opts.soloTariffeConfigurate);
  try {
    const frutteto = await getFrutteto(fruttetoId);
    if (!frutteto) {
      throw new Error('Frutteto non trovato');
    }

    const { startIso, endIso } = periodBoundsIso(start, end);

    // Tutti i lavori aziendali sul terreno; costi filtrati su ora.data nel periodo
    const lavoriRaw = frutteto.terrenoId
      ? await getLavoriPerTerreno(frutteto.terrenoId, { stato: null })
      : [];
    /** @type {Map<string, object>} */
    const lavoriById = new Map();
    for (const l of lavoriRaw || []) {
      if (!l || !l.id || !isLavoroAziendalePerSpese(l)) continue;
      const id = String(l.id);
      if (lavoriById.has(id)) continue;
      lavoriById.set(id, l);
    }

    const spese = {
      speseManodoperaAnno: 0,
      speseMacchineAnno: 0,
      speseProdottiAnno: 0,
      spesePotaturaAnno: 0,
      speseTrattamentiAnno: 0,
      speseRaccoltaAnno: 0,
      speseTotaleAnno: 0,
      oreSenzaTariffa: 0,
      missingManodopera: false,
      /** @type {Array<object>} */
      vociMacchineIncomplete: []
    };

    /** @type {Map<string, number>} */
    const costiMensiliMap = new Map();
    /** @type {string[]} */
    const undatedNotes = [];
    /** @type {Set<string>} */
    const chiaviDiarioDaOre = new Set();
    /** @type {Array<object>} */
    const lavori = [];

    function addMensile(giornoIso, importo) {
      if (!importo || !(Number(importo) > 0)) return;
      if (!giornoIso || !/^\d{4}-\d{2}-\d{2}$/.test(giornoIso)) {
        undatedNotes.push(
          `Voce di costo € ${formatEuroIt(importo)} senza data (nel totale KPI, assente dal grafico mensile).`
        );
        return;
      }
      const ym = giornoIso.slice(0, 7);
      costiMensiliMap.set(ym, (costiMensiliMap.get(ym) || 0) + Number(importo));
    }

    /**
     * @param {Object} speseObj
     * @param {string} categoriaCodice
     * @param {string} categoriaNome
     * @param {number} importo
     */
    function aggiungiManodoperaPerCategoria(speseObj, categoriaCodice, categoriaNome, importo) {
      if (!importo || importo <= 0) return;
      const categoriaCamelCase = categoriaCodice.split('_').map((part, index) =>
        index === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1)
      ).join('');
      const chiaveCategoria = `manodopera${categoriaCamelCase.charAt(0).toUpperCase() + categoriaCamelCase.slice(1)}`;
      if (!Object.prototype.hasOwnProperty.call(speseObj, chiaveCategoria)) {
        speseObj[chiaveCategoria] = 0;
        speseObj[`${chiaveCategoria}_nome`] = categoriaNome;
      }
      speseObj[chiaveCategoria] = (speseObj[chiaveCategoria] || 0) + importo;
      speseObj.speseManodoperaAnno += importo;
    }

    for (const lavoro of lavoriById.values()) {
      const costi = await calcolaCostiLavoro(lavoro.id, lavoro, {
        dataDa: startIso,
        dataA: endIso,
        soloTariffeConfigurate
      });
      if (!costiPeriodoRilevanti(costi)) continue;
      lavori.push(lavoro);

      if (costi.missingManodopera) spese.missingManodopera = true;
      spese.oreSenzaTariffa += Number(costi.oreSenzaTariffa) || 0;

      const risultato = await getCategoriaManodoperaPerTipoLavoro(
        lavoro.tipoLavoro,
        lavoro.sottocategoriaCodice,
        lavoro
      );
      aggiungiManodoperaPerCategoria(spese, risultato.categoriaCodice, risultato.categoriaNome, costi.costoManodopera || 0);

      spese.speseMacchineAnno += costi.costoMacchine || 0;
      // Prodotti: solo da trattamenti (sotto), non dal campo lavoro
      spese.speseTotaleAnno += (costi.costoManodopera || 0) + (costi.costoMacchine || 0);
      if (Array.isArray(costi.vociMacchineIncomplete) && costi.vociMacchineIncomplete.length) {
        spese.vociMacchineIncomplete.push(...costi.vociMacchineIncomplete);
      }
      const tipoKey = String(lavoro.tipoLavoro || '').trim().toLowerCase();
      const dates = costi.dateOreValidate || [];
      for (const d of dates) {
        if (d && tipoKey) chiaviDiarioDaOre.add(`${d}|${tipoKey}`);
        addMensile(d, ((costi.costoManodopera || 0) + (costi.costoMacchine || 0)) / Math.max(dates.length, 1));
      }
      if (dates.length === 0) {
        addMensile(toIsoDayLocal(lavoro.dataInizioRaw || lavoro.dataInizio), (costi.costoManodopera || 0) + (costi.costoMacchine || 0));
      }
    }

    const tenantId = getCurrentTenantId();
    const db = getDb();

    if (!db || !tenantId) {
      console.warn('[LAVORI-FRUTTETO] Database o tenantId non disponibili per caricare attività dirette');
    } else if (frutteto.terrenoId) {
      try {
        const { collection, getDocs, query, where } = await import('../../../core/services/firebase-service.js');
        const attivitaRef = collection(db, `tenants/${tenantId}/attivita`);
        const attivitaQuery = query(
          attivitaRef,
          where('terrenoId', '==', frutteto.terrenoId)
        );
        const attivitaSnapshot = await getDocs(attivitaQuery);

        const attivitaValide = [];
        /** @type {Record<string, { macchinaId: string, oreTotali: number, giorni: string[] }>} */
        const macchineMap = {};

        attivitaSnapshot.forEach((attivitaDoc) => {
          const attivita = attivitaDoc.data();
          if (attivita.lavoroId && attivita.lavoroId !== '') return;
          if (attivita.clienteId && attivita.clienteId !== '') return;
          if (!attivita.data) return;
          if (!attivita.tipoLavoro) return;

          const giornoAtt = typeof attivita.data === 'string'
            ? attivita.data.slice(0, 10)
            : toIsoDayLocal(attivita.data);
          if (!giornoAtt || giornoAtt < startIso || giornoAtt > endIso) return;

          const tipoAtt = String(attivita.tipoLavoro || '').trim().toLowerCase();
          if (chiaviDiarioDaOre.has(`${giornoAtt}|${tipoAtt}`)) return;

          attivitaValide.push({ ...attivita, _giorno: giornoAtt });

          const oreMacchina = attivita.oreMacchina || 0;
          const macchinaId = attivita.macchinaId;
          const attrezzoId = attivita.attrezzoId;

          if (macchinaId && oreMacchina > 0) {
            if (!macchineMap[macchinaId]) {
              macchineMap[macchinaId] = { macchinaId, oreTotali: 0, giorni: [] };
            }
            macchineMap[macchinaId].oreTotali += oreMacchina;
            macchineMap[macchinaId].giorni.push(giornoAtt);
          }
          if (attrezzoId && oreMacchina > 0) {
            if (!macchineMap[attrezzoId]) {
              macchineMap[attrezzoId] = { macchinaId: attrezzoId, oreTotali: 0, giorni: [] };
            }
            macchineMap[attrezzoId].oreTotali += oreMacchina;
            macchineMap[attrezzoId].giorni.push(giornoAtt);
          }
        });

        if (attivitaValide.length > 0) {
          const tariffaProprietario = soloTariffeConfigurate
            ? await getTariffaProprietarioConfigurata(tenantId)
            : await getTariffaProprietario(tenantId);
          for (const attivita of attivitaValide) {
            const oreNette = attivita.oreNette || 0;
            if (oreNette > 0) {
              if (soloTariffeConfigurate && (tariffaProprietario == null || Number.isNaN(Number(tariffaProprietario)))) {
                spese.missingManodopera = true;
                spese.oreSenzaTariffa += oreNette;
                continue;
              }
              const costoManodopera = oreNette * Number(tariffaProprietario || 0);
              const risultato = await getCategoriaManodoperaPerTipoLavoro(
                attivita.tipoLavoro,
                attivita.sottocategoriaCodice,
                attivita
              );
              aggiungiManodoperaPerCategoria(spese, risultato.categoriaCodice, risultato.categoriaNome, costoManodopera);
              addMensile(attivita._giorno, costoManodopera);
            }
          }
        }

        let hasParcoMacchineModule = false;
        try {
          const { hasModuleAccess } = await import('../../../core/services/tenant-service.js');
          hasParcoMacchineModule = await hasModuleAccess('parcoMacchine');
        } catch (_) { /* ignore */ }

        if (hasParcoMacchineModule && Object.keys(macchineMap).length > 0) {
          const { getMacchina } = await import('../../../modules/parco-macchine/services/macchine-service.js');
          for (const [macchinaId, datiMacchina] of Object.entries(macchineMap)) {
            try {
              let macchina = null;
              try {
                macchina = await getMacchina(macchinaId);
              } catch (_) {
                macchina = null;
              }
              const giorni = datiMacchina.giorni || [];
              let costoMacchina = 0;
              if (giorni.length === 0) {
                const { costo, voce } = costoOreMacchinaConVoce(
                  macchina, macchinaId, datiMacchina.oreTotali, null
                );
                if (costo > 0) costoMacchina += costo;
                if (voce) spese.vociMacchineIncomplete.push(voce);
              } else {
                const orePerGiorno = datiMacchina.oreTotali / giorni.length;
                for (const g of giorni) {
                  const { costo, voce } = costoOreMacchinaConVoce(macchina, macchinaId, orePerGiorno, g);
                  if (costo > 0) costoMacchina += costo;
                  if (voce) spese.vociMacchineIncomplete.push(voce);
                }
              }
              if (costoMacchina > 0) {
                spese.speseMacchineAnno += costoMacchina;
                // Ripartisci il costo macchina sui giorni delle attività (parti uguali per ora è ok:
                // usiamo il primo giorno come bucket se non c’è dettaglio ore/giorno)
                if (giorni.length === 0) {
                  addMensile(null, costoMacchina);
                } else {
                  const perGiorno = costoMacchina / giorni.length;
                  for (const g of giorni) addMensile(g, perGiorno);
                }
              }
            } catch (error) {
              console.warn(`[LAVORI-FRUTTETO] Errore calcolo costo macchina ${macchinaId} da attività dirette:`, error);
            }
          }
        }
      } catch (error) {
        console.warn('[LAVORI-FRUTTETO] Errore caricamento attività dirette del diario:', error);
      }
    }

    // Prodotti da trattamenti nel periodo
    try {
      const { getTrattamenti } = await import('./trattamenti-frutteto-service.js');
      const y0 = Number(startIso.slice(0, 4));
      const y1 = Number(endIso.slice(0, 4));
      /** @type {Map<string, object>} */
      const trattamentiById = new Map();
      for (let y = y0; y <= y1; y += 1) {
        const list = await getTrattamenti(fruttetoId, { anno: y });
        for (const t of list || []) {
          if (!t) continue;
          const id = t.id ? String(t.id) : `${toIsoDayLocal(t.data)}|${t.prodotto || ''}`;
          if (trattamentiById.has(id)) continue;
          const giorno = toIsoDayLocal(t.data);
          if (!giorno || giorno < startIso || giorno > endIso) continue;
          trattamentiById.set(id, t);
        }
      }
      for (const t of trattamentiById.values()) {
        const costoProdotti = (t.prodotti && t.prodotti.length)
          ? t.prodotti.reduce((s, r) => s + (Number(r.costo) || 0), 0)
          : (Number(t.costoProdotto) || 0);
        spese.speseProdottiAnno += costoProdotti;
        addMensile(toIsoDayLocal(t.data), costoProdotti);
      }
    } catch (error) {
      console.warn('[LAVORI-FRUTTETO] Errore caricamento costi prodotti da trattamenti:', error);
    }

    spese.speseTotaleAnno = spese.speseManodoperaAnno + spese.speseMacchineAnno + spese.speseProdottiAnno;
    spese.spesePotaturaAnno = spese.manodoperaPotatura || 0;
    spese.speseTrattamentiAnno = spese.manodoperaTrattamenti || 0;
    spese.speseRaccoltaAnno = spese.manodoperaRaccolta || 0;
    spese.costoTotaleAnno = spese.speseTotaleAnno;

    Object.keys(spese).forEach((key) => {
      if (key.endsWith('_nome') || key === 'vociMacchineIncomplete') return;
      const valore = spese[key];
      if (typeof valore === 'number' && !Number.isNaN(valore)) {
        spese[key] = parseFloat(valore.toFixed(2));
      }
    });

    const costiMensili = [...costiMensiliMap.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([ym, costi]) => ({
        ym,
        costi: parseFloat(Number(costi).toFixed(2))
      }));

    return {
      ...spese,
      costiMensili,
      undatedNotes
    };
  } catch (error) {
    console.error('[LAVORI-FRUTTETO] Errore aggregazione spese frutteto (periodo):', error);
    return emptySpeseFrutteto();
  }
}

/**
 * Aggrega spese frutteto nel periodo (dedupe in-flight).
 * @param {string} fruttetoId
 * @param {Date|string} start
 * @param {Date|string} end
 * @param {{ soloTariffeConfigurate?: boolean }} [opts]
 */
export async function aggregaSpeseFruttetoPeriodo(fruttetoId, start, end, opts = {}) {
  const solo = !!(opts && opts.soloTariffeConfigurate);
  const { startIso, endIso } = periodBoundsIso(start, end);
  const key = `${String(fruttetoId)}|${startIso}|${endIso}|soloCfg:${solo ? 1 : 0}`;
  const existing = aggregaSpeseFruttetoInflight.get(key);
  if (existing) return existing;
  const pending = aggregaSpeseFruttetoPeriodoImpl(fruttetoId, start, end, opts).finally(() => {
    aggregaSpeseFruttetoInflight.delete(key);
  });
  aggregaSpeseFruttetoInflight.set(key, pending);
  return pending;
}

/**
 * Aggrega spese annuali per frutteto (wrapper: 1 gen – 31 dic dell’anno).
 * @param {string} fruttetoId - ID frutteto
 * @param {number} anno - Anno (opzionale, default: anno corrente)
 * @returns {Promise<Object>} Spese aggregate per categoria
 */
export async function aggregaSpeseFruttetoAnno(fruttetoId, anno = null) {
  const annoTarget = anno || new Date().getFullYear();
  const start = new Date(annoTarget, 0, 1, 0, 0, 0, 0);
  const end = new Date(annoTarget, 11, 31, 23, 59, 59, 999);
  return aggregaSpeseFruttetoPeriodo(fruttetoId, start, end);
}

/**
 * Restituisce le attività dirette del diario (senza lavoroId) per un terreno/anno, con costo calcolato.
 * Usata dalla dashboard per mostrare sia i lavori che le attività da diario nell'elenco.
 * @param {string} terrenoId - ID terreno
 * @param {number} anno - Anno
 * @param {Array} lavori - Lista lavori già caricati per lo stesso terreno/anno (per escludere duplicati)
 * @returns {Promise<Array>} Array di { id, data, tipoLavoro, costoTotale }
 */
export async function getAttivitaDirettePerTerreno(terrenoId, anno, lavori = []) {
  try {
    const tenantId = getCurrentTenantId();
    const db = getDb();
    if (!db || !tenantId) return [];

    const annoInizio = `${anno}-01-01`;
    const annoFine = `${anno}-12-31`;
    let dataPrimoLavoro = null;
    if (lavori.length > 0) {
      const dateInizio = lavori
        .map(l => {
          const d = l.dataInizioRaw?.toDate ? l.dataInizioRaw.toDate() : (l.dataInizio ? new Date(l.dataInizio) : null);
          return d && !isNaN(d.getTime()) ? d : null;
        })
        .filter(d => d !== null);
      if (dateInizio.length > 0) {
        dataPrimoLavoro = new Date(Math.min(...dateInizio.map(d => d.getTime())));
      }
    }
    const dataLimite = dataPrimoLavoro ? dataPrimoLavoro.toISOString().split('T')[0] : annoFine;

    const { collection, getDocs, query, where } = await import('../../../core/services/firebase-service.js');
    const attivitaRef = collection(db, `tenants/${tenantId}/attivita`);
    const attivitaQuery = query(attivitaRef, where('terrenoId', '==', terrenoId));
    const attivitaSnapshot = await getDocs(attivitaQuery);

    const tariffaProprietario = await getTariffaProprietario(tenantId);
    const risultati = [];

    for (const attivitaDoc of attivitaSnapshot.docs) {
      const attivita = attivitaDoc.data();
      if (attivita.lavoroId && attivita.lavoroId !== '') continue;
      if (attivita.clienteId && attivita.clienteId !== '') continue;
      if (!attivita.data || !attivita.tipoLavoro) continue;
      if (attivita.data < annoInizio || attivita.data > annoFine) continue;

      if (dataPrimoLavoro && attivita.data >= dataLimite) {
        const lavoroDuplicato = lavori.find(l => {
          const dataInizio = l.dataInizioRaw?.toDate ? l.dataInizioRaw.toDate() : (l.dataInizio ? new Date(l.dataInizio) : null);
          if (!dataInizio || isNaN(dataInizio.getTime())) return false;
          const lavoroData = dataInizio.toISOString().split('T')[0];
          return lavoroData === attivita.data && l.tipoLavoro === attivita.tipoLavoro;
        });
        if (lavoroDuplicato) continue;
      }

      const oreNette = attivita.oreNette || 0;
      const costoManodopera = oreNette * tariffaProprietario;

      risultati.push({
        id: attivitaDoc.id,
        data: attivita.data,
        tipoLavoro: attivita.tipoLavoro,
        oreNette,
        costoManodopera
      });
    }

    // costoTotale = costo manodopera (per la lista dashboard; le macchine sono incluse in aggregaSpeseFruttetoAnno)
    risultati.forEach(r => {
      r.costoTotale = parseFloat((r.costoManodopera || 0).toFixed(2));
    });

    const out = risultati.map(({ id, data, tipoLavoro, costoTotale }) => ({ id, data, tipoLavoro, costoTotale: costoTotale || 0 }));
    console.log('[LAVORI-FRUTTETO] getAttivitaDirettePerTerreno', terrenoId, anno, ':', out.length, 'attività dirette');
    return out;
  } catch (error) {
    console.warn('[LAVORI-FRUTTETO] Errore getAttivitaDirettePerTerreno:', error);
    return [];
  }
}

/**
 * Calcola costi di un lavoro (manodopera + macchine + prodotti)
 * @param {string} lavoroId - ID lavoro
 * @param {Object} lavoro - Dati lavoro (opzionale, se non passato viene caricato)
 * @param {{ includeDaValidarePerPrefill?: boolean }} [options] - Se true, include anche ore `da_validare` per prefill registro trattamenti/concimazioni
 * @returns {Promise<Object>} { costoManodopera, costoMacchine, costoProdotti, costoTotale }
 */
function oraDataNelPeriodo(dataOra, dataDa, dataA) {
  if (!dataDa && !dataA) return true;
  const iso = normalizzaDataIso(dataOra);
  if (!iso) return false;
  if (dataDa && iso < String(dataDa)) return false;
  if (dataA && iso > String(dataA)) return false;
  return true;
}

function isLavoroAziendalePerSpese(lavoro) {
  if (!lavoro) return false;
  if (lavoro.clienteId && String(lavoro.clienteId).trim()) return false;
  const stato = String(lavoro.stato || '').toLowerCase();
  if (stato === 'annullato') return false;
  return true;
}

function costiPeriodoRilevanti(costi) {
  if (!costi) return false;
  if ((Number(costi.oreValidate) || 0) > 0) return true;
  if ((Number(costi.costoManodopera) || 0) > 0) return true;
  if ((Number(costi.costoMacchine) || 0) > 0) return true;
  if (Array.isArray(costi.vociMacchineIncomplete) && costi.vociMacchineIncomplete.length) return true;
  if (Array.isArray(costi.dateOreValidate) && costi.dateOreValidate.length) return true;
  return false;
}

/** @type {Map<string, Promise<object>>} */
const aggregaSpeseFruttetoInflight = new Map();

export async function calcolaCostiLavoro(lavoroId, lavoro = null, options = {}) {
  const {
    includeDaValidarePerPrefill = false,
    dataDa = null,
    dataA = null,
    soloTariffeConfigurate = false
  } = options || {};
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) {
      throw new Error('Nessun tenant corrente disponibile');
    }
    
    const db = getDb();
    if (!db) {
      throw new Error('Database non disponibile');
    }
    
    if (!lavoro) {
      lavoro = await getLavoro(lavoroId);
    }
    
    if (!lavoro) {
      return {
        costoManodopera: 0,
        costoMacchine: 0,
        costoProdotti: 0,
        costoTotale: 0,
        oreValidate: 0,
        dateOreValidate: [],
        vociMacchineIncomplete: [],
        oreSenzaTariffa: 0,
        missingManodopera: false
      };
    }
    
    let costoManodopera = 0;
    let costoMacchine = 0;
    let costoProdotti = 0;
    let oreValidate = 0;
    let oreSenzaTariffa = 0;
    let missingManodopera = false;
    /** @type {Array<object>} */
    const vociMacchineIncomplete = [];
    /** @type {Set<string>} */
    const dateOreValidateSet = new Set();
    
    // Carica ore per questo lavoro
    const { collection, getDocs, query, where, doc } = await import('../../../core/services/firebase-service.js');
    const { getDocumentData } = await import('../../../core/services/firebase-service.js');
    const oreRef = collection(db, `tenants/${tenantId}/lavori/${lavoroId}/oreOperai`);
    const oreQuery = includeDaValidarePerPrefill
      ? query(oreRef, where('stato', 'in', ['validate', 'da_validare']))
      : query(oreRef, where('stato', '==', 'validate'));
    const oreSnapshot = await getDocs(oreQuery);
    
    // Mappa per aggregare ore per operaio
    const orePerOperaio = {};
    /** @type {Record<string, { macchinaId: string, orePerData: Record<string, number> }>} */
    const macchineMap = {};
    const dataIsoLavoroFallback = normalizzaDataIso(lavoro?.dataFine || lavoro?.dataInizio || null) || '_';
    const filtraPeriodo = !!(dataDa || dataA);

    function bumpMacchinaOre(mid, ore, dataKey) {
      if (!mid || !(ore > 0)) return;
      if (!macchineMap[mid]) {
        macchineMap[mid] = { macchinaId: mid, orePerData: {} };
      }
      const k = dataKey || '_';
      macchineMap[mid].orePerData[k] = (macchineMap[mid].orePerData[k] || 0) + ore;
    }
    
    oreSnapshot.forEach((oraDoc) => {
      const ora = oraDoc.data();
      const operaioId = ora.operaioId;
      
      if (!operaioId) {
        return;
      }

      if (!includeDaValidarePerPrefill && ora.stato === 'da_validare') {
        return;
      }

      if (filtraPeriodo && !oraDataNelPeriodo(ora.data, dataDa, dataA)) {
        return;
      }
      
      // Aggrega ore manodopera
      const oreNette = ora.oreNette || 0;
      const dataKeyOra = normalizzaDataIso(ora.data);
      if (ora.stato !== 'da_validare') {
        oreValidate += Number(oreNette) || 0;
        if (dataKeyOra) dateOreValidateSet.add(dataKeyOra);
      }
      if (!orePerOperaio[operaioId]) {
        orePerOperaio[operaioId] = {
          operaioId: operaioId,
          oreTotali: 0
        };
      }
      orePerOperaio[operaioId].oreTotali += oreNette;
      
      // Aggrega ore macchina (trattore + attrezzo): stesso perimetro di Economici
      const oreMacchina = ora.oreMacchina || 0;
      const mezzo = resolveMezzoOreMacchina(ora, lavoro);
      const dataKey = dataKeyOra || dataIsoLavoroFallback;
      bumpMacchinaOre(mezzo.macchinaId, oreMacchina, dataKey);
      if (mezzo.attrezzoId && String(mezzo.attrezzoId) !== String(mezzo.macchinaId || '')) {
        bumpMacchinaOre(mezzo.attrezzoId, oreMacchina, dataKey);
      }
    });
    
    // Calcola costo manodopera da ore operai (se modulo Manodopera attivo)
    for (const [operaioId, datiOre] of Object.entries(orePerOperaio)) {
      try {
        // Carica dati operaio
        const operaioData = await getDocumentData('users', operaioId);
        if (!operaioData) {
          if (soloTariffeConfigurate) {
            missingManodopera = true;
            oreSenzaTariffa += Number(datiOre.oreTotali) || 0;
          }
          continue;
        }

        const operaioPayload = {
          tipoOperaio: operaioData.tipoOperaio || null,
          tariffaPersonalizzata: operaioData.tariffaPersonalizzata || null
        };
        if (soloTariffeConfigurate) {
          const tariffa = await getTariffaOperaioConfigurata(tenantId, operaioPayload);
          if (tariffa == null) {
            missingManodopera = true;
            oreSenzaTariffa += Number(datiOre.oreTotali) || 0;
            continue;
          }
          costoManodopera += datiOre.oreTotali * tariffa;
        } else {
          const tariffa = await getTariffaOperaio(tenantId, operaioPayload);
          costoManodopera += datiOre.oreTotali * tariffa;
        }
      } catch (error) {
        console.warn(`[LAVORI-FRUTTETO] Errore calcolo costo operaio ${operaioId}:`, error);
        if (soloTariffeConfigurate) {
          missingManodopera = true;
          oreSenzaTariffa += Number(datiOre.oreTotali) || 0;
        }
      }
    }
    
    // Se non ci sono ore da operai, cerca nelle attività del Diario (proprietario)
    // Questo gestisce il caso in cui il modulo Manodopera non è attivo
    if (Object.keys(orePerOperaio).length === 0) {
      try {
        // Verifica se modulo Manodopera è attivo
        let hasManodoperaModule = false;
        try {
          const { hasModuleAccess } = await import('../../../core/services/tenant-service.js');
          hasManodoperaModule = await hasModuleAccess('manodopera');
        } catch (error) {
          // Modulo non disponibile, ignora
        }
        
        // Se modulo Manodopera non attivo, cerca nelle attività del Diario
        if (!hasManodoperaModule) {
          const attivitaRef = collection(db, `tenants/${tenantId}/attivita`);
          const attivitaQuery = query(attivitaRef, where('lavoroId', '==', lavoroId));
          const attivitaSnapshot = await getDocs(attivitaQuery);
          
          let oreTotaliProprietario = 0;
          
          attivitaSnapshot.forEach(attivitaDoc => {
            const attivita = attivitaDoc.data();
            if (filtraPeriodo && !oraDataNelPeriodo(attivita.data, dataDa, dataA)) {
              return;
            }
            const oreNette = attivita.oreNette || 0;
            oreTotaliProprietario += oreNette;
            oreValidate += Number(oreNette) || 0;
            const dataKeyAtt = normalizzaDataIso(attivita.data);
            if (dataKeyAtt) dateOreValidateSet.add(dataKeyAtt);
            
            const oreMacchina = attivita.oreMacchina || 0;
            const dataKey = dataKeyAtt || dataIsoLavoroFallback;
            bumpMacchinaOre(attivita.macchinaId, oreMacchina, dataKey);
            bumpMacchinaOre(attivita.attrezzoId, oreMacchina, dataKey);
          });
          
          // Calcola costo manodopera proprietario
          if (oreTotaliProprietario > 0) {
            if (soloTariffeConfigurate) {
              const tariffaProprietario = await getTariffaProprietarioConfigurata(tenantId);
              if (tariffaProprietario == null) {
                missingManodopera = true;
                oreSenzaTariffa += oreTotaliProprietario;
              } else {
                costoManodopera += oreTotaliProprietario * tariffaProprietario;
              }
            } else {
              const tariffaProprietario = await getTariffaProprietario(tenantId);
              costoManodopera += oreTotaliProprietario * tariffaProprietario;
            }
          }
        }
      } catch (error) {
        console.warn('[LAVORI-FRUTTETO] Errore calcolo costo da attività Diario:', error);
      }
    }
    
    // Calcola costo macchine (trattori + attrezzi)
    let hasParcoMacchineModule = false;
    try {
      const { hasModuleAccess } = await import('../../../core/services/tenant-service.js');
      hasParcoMacchineModule = await hasModuleAccess('parcoMacchine');
    } catch (error) {
      // Modulo non disponibile, ignora
    }
    
    if (hasParcoMacchineModule) {
      const { getMacchina } = await import('../../../modules/parco-macchine/services/macchine-service.js');
      
      for (const [macchinaId, datiMacchina] of Object.entries(macchineMap)) {
        try {
          let macchina = null;
          try {
            macchina = await getMacchina(macchinaId);
          } catch (_) {
            macchina = null;
          }
          for (const [dataKey, ore] of Object.entries(datiMacchina.orePerData || {})) {
            const dataIso = dataKey === '_' ? null : dataKey;
            const { costo, voce } = costoOreMacchinaConVoce(macchina, macchinaId, ore, dataIso);
            if (costo > 0) costoMacchine += costo;
            if (voce) vociMacchineIncomplete.push(voce);
          }
        } catch (error) {
          console.warn(`[LAVORI-FRUTTETO] Errore calcolo costo macchina ${macchinaId}:`, error);
        }
      }
    }
    
    // Calcola costo prodotti (se presente nel lavoro) — solo senza filtro periodo
    // (i prodotti aggregati restano sui trattamenti per data in aggregaSpese*)
    if (!filtraPeriodo && lavoro.costoProdotti) {
      costoProdotti = parseFloat(lavoro.costoProdotti) || 0;
    }
    
    const costoTotale = parseFloat((costoManodopera + costoMacchine + costoProdotti).toFixed(2));
    const dateOreValidate = [...dateOreValidateSet].sort();
    
    return {
      costoManodopera: parseFloat(costoManodopera.toFixed(2)),
      costoMacchine: parseFloat(costoMacchine.toFixed(2)),
      costoProdotti: parseFloat(costoProdotti.toFixed(2)),
      costoTotale: costoTotale,
      oreValidate: parseFloat(oreValidate.toFixed(2)),
      dateOreValidate,
      vociMacchineIncomplete,
      oreSenzaTariffa: parseFloat(oreSenzaTariffa.toFixed(2)),
      missingManodopera
    };
  } catch (error) {
    console.error('[LAVORI-FRUTTETO] Errore calcolo costi lavoro:', error);
    console.error('[LAVORI-FRUTTETO] Stack:', error.stack);
    return {
      costoManodopera: 0,
      costoMacchine: 0,
      costoProdotti: 0,
      costoTotale: 0,
      oreValidate: 0,
      dateOreValidate: [],
      vociMacchineIncomplete: [],
      oreSenzaTariffa: 0,
      missingManodopera: false
    };
  }
}

/**
 * Ricalcola e aggiorna le spese di un frutteto per un anno specifico
 * @param {string} fruttetoId - ID frutteto
 * @param {number} anno - Anno (opzionale, default: anno corrente)
 * @returns {Promise<void>}
 */
export async function ricalcolaSpeseFruttetoAnno(fruttetoId, anno = null) {
  try {
    const spese = await aggregaSpeseFruttetoAnno(fruttetoId, anno);
    const frutteto = await getFrutteto(fruttetoId);
    
    if (!frutteto) {
      throw new Error('Frutteto non trovato');
    }
    
    // Aggiorna spese nel frutteto
    // Nota: speseProdottiAnno viene salvato come speseAltroAnno per compatibilità con BaseColtura
    await updateFrutteto(fruttetoId, {
      speseManodoperaAnno: spese.speseManodoperaAnno,
      speseMacchineAnno: spese.speseMacchineAnno,
      speseAltroAnno: spese.speseProdottiAnno, // Usa speseAltroAnno per prodotti
      speseRaccoltaAnno: spese.speseRaccoltaAnno,
      speseTotaleAnno: spese.speseTotaleAnno,
      costoTotaleAnno: spese.speseTotaleAnno // Salva anche costoTotaleAnno per compatibilità con BaseColtura
    });

    // Aggiorna statistiche aggregate in background (non blocca la risposta)
    const annoTarget = anno || new Date().getFullYear();
    import('./frutteto-statistiche-aggregate-service.js').then(({ calcolaEAggiornaStatistiche }) => {
      calcolaEAggiornaStatistiche(fruttetoId, annoTarget).catch(err => {
        console.warn('[LAVORI-FRUTTETO] Errore aggiornamento statistiche aggregate (non critico):', err);
      });
    });
  } catch (error) {
    console.error('[LAVORI-FRUTTETO] Errore ricalcolo spese frutteto:', error);
    throw error;
  }
}

export default {
  getLavoriPerTerreno,
  aggregaSpeseFruttetoAnno,
  aggregaSpeseFruttetoPeriodo,
  getAttivitaDirettePerTerreno,
  calcolaCostiLavoro,
  ricalcolaSpeseFruttetoAnno
};

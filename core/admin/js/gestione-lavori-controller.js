/**
 * Gestione Lavori Controller - Logica principale gestione lavori
 * 
 * @module core/admin/js/gestione-lavori-controller
 */

// ============================================
// IMPORTS
// ============================================
// Le importazioni Firebase verranno fatte nel file HTML principale
// Questo modulo assume che db, auth, currentTenantId siano disponibili globalmente

import {
    DEFAULT_TIPO_LAVORO_TRATTAMENTO_GENERICO,
    filterTipiLavoroNascondiTipiGenericiTrattamenti,
    isCategoriaTrattamentiFitosanitari
} from '../../config/trattamenti-lavoro-defaults.js';
import {
    chiaveNomeTipoLavoro,
    notificaSezioneMiscelaSeVisibile
} from '../../../shared/js/registro-trattamenti-lavoro.js';
import { htmlRiepilogoMiscela } from '../../../shared/js/riepilogo-miscela.js';
import { miscelaConQuantitaComeScarico } from '../../../shared/js/quantita-come-scarico.js';

import {
    dateLikeToIsoDateString,
    formatIsoDateToItalianLong,
    formatDateLikeToItalianLongLocal
} from '../../js/date-format-it.js';

import { filterAttrezziDropdownCompatibili } from '../../js/macchine-cv-compat.js';
import { fraseConteggio } from '../../../shared/js/plurale-it.js';
import { pulisciNoteDaIdTecnici } from '../../../shared/js/note-agricole.js';
import { formattaQuantitaIt, formatHaIt } from '../../../shared/js/formato-quantita.js';
import {
    calcolaProgressoSuperficieLavoro,
    mappaPadriConRipresa
} from '../../services/lavoro-ripresa-criteri.js';
import { messaggioCatenaRipresaIncompleta } from '../../services/scarico-magazzino-avviso.js';

function testoEttariNumeroIt(valore) {
    return formattaQuantitaIt(valore, 2) || '0';
}

function testoEttariIt(valore) {
    return `${testoEttariNumeroIt(valore)} ha`;
}

/** Ettari lavorati da mostrare in lista: sulla ripresa la quota è l'obiettivo, non il già fatto. */
export function ettariLavoratiListaLavoro(lavoro, superficieTotaleTerreno) {
    return calcolaProgressoSuperficieLavoro(lavoro, superficieTotaleTerreno).superficieLavorata;
}

export function testoProgressoEttariLista(lavoro, superficieTotaleTerreno) {
    const progresso = calcolaProgressoSuperficieLavoro(lavoro, superficieTotaleTerreno);
    if (progresso.superficieObiettivo > 0) {
        return `${testoEttariNumeroIt(progresso.superficieLavorata)} / ${testoEttariIt(progresso.superficieObiettivo)}`;
    }
    if (progresso.superficieLavorata > 0) return `Superficie lavorata: ${testoEttariIt(progresso.superficieLavorata)}`;
    return '';
}

function testoPercentualeIt(valore) {
    return `${formattaQuantitaIt(valore, 1) || '0'}%`;
}
import { macchinaSelezionabile, suffissoMacchinaNonSelezionabile } from '../../js/macchina-selezionabile.js';
import {
    etichettaOpzioneMezzo,
    isMezzoInUso,
    mezzoGiaDellEntitaInModifica,
    trovaUtilizzoMezzo,
    trovaLavoroPrevistoMezzo,
    aggiornaAvvisoSottoTendina,
    confermaSalvataggioMezzoInUso
} from '../../js/mezzo-in-uso-avviso.js';
import { computeWorkedAreaHaAsync } from '../../services/zone-lavorate-area.js';
import {
    ETICHETTA_COMPLETATO_SENZA_ZONE,
    lavoroCompletatoSenzaZone
} from '../../js/lavoro-progresso-display.js';
import {
    allCategorieFlat,
    applyFiltriTipiPerColtura,
    buildLavoroCategorieIndex,
    filterTipiLavoroByCategoria,
    getSottocategorieForParent,
    resolvePreserveCascadeSelection,
} from '../../js/lavoro-cascade-filters.js';
import { resolveRequiredSkillsForLavoro } from '../../config/manodopera-skills-config.js';
import { calcolaGiorniEffettiviLavoro, testoGiorniPrevistiLavoro, statoProgressoCoerenteConCalendario } from './lavoro-giorni-effettivi.js';
import {
    evaluateEquipaggioMinimo,
    resolvePrevistiOperaioIds
} from '../../services/manodopera-sostituti-shortlist-logic.js';
import { toGiornoKey } from '../../config/manodopera-assenze-config.js';
import { isLavoroStatoSospendibile } from '../../services/lavoro-sospensione.js';
import {
    resolveLavoroManodoperaSeverita,
    renderSemaforoHtml
} from '../../services/manodopera-problema-severita-logic.js';
import { syncRequiredConVisibilita, calcolaStatoProgresso } from './gestione-lavori-utils.js';
import { formattaOreMinuti } from '../../services/ore-operai-logic.js';

// ============================================
// FUNZIONI HELPER
// ============================================

/**
 * Attende che le configurazioni Firebase siano caricate
 * @returns {Promise<Object>} Firebase config
 */
export function waitForConfig() {
    return new Promise((resolve, reject) => {
        if (typeof window.firebaseConfig !== 'undefined') {
            resolve(window.firebaseConfig);
            return;
        }
        
        let attempts = 0;
        const maxAttempts = 50; // 5 secondi
        
        const checkInterval = setInterval(() => {
            attempts++;
            if (typeof window.firebaseConfig !== 'undefined') {
                clearInterval(checkInterval);
                resolve(window.firebaseConfig);
            } else if (attempts >= maxAttempts) {
                clearInterval(checkInterval);
                reject(new Error('Firebase config not loaded after 5 seconds'));
            }
        }, 100);
    });
}

/**
 * Configura visibilità elementi Manodopera
 * @param {boolean} hasManodoperaModule - Se il modulo Manodopera è attivo
 */
export function setupManodoperaVisibility(hasManodoperaModule) {
    const impegniLink = document.getElementById('impegni-giorno-link');
    if (impegniLink) {
        impegniLink.style.display = hasManodoperaModule ? '' : 'none';
    }

    // Statistica ore validate
    const statOreValidate = document.getElementById('stat-ore-validate')?.closest('.stat-card');
    if (statOreValidate) {
        statOreValidate.style.display = hasManodoperaModule ? 'block' : 'none';
    }
    
    // Filtro caposquadra
    const filterCaposquadra = document.getElementById('filter-caposquadra')?.closest('.filter-group');
    if (filterCaposquadra) {
        filterCaposquadra.style.display = hasManodoperaModule ? 'flex' : 'none';
    }
    // Filtro operaio
    const filterOperaio = document.getElementById('filter-operaio')?.closest('.filter-group');
    if (filterOperaio) {
        filterOperaio.style.display = hasManodoperaModule ? 'flex' : 'none';
    }
    
    // Tab Ore nel modal dettaglio
    const tabOre = document.querySelector('button.modal-tab[onclick*="switchTab(\'ore\')"]');
    if (tabOre) {
        tabOre.style.display = hasManodoperaModule ? 'inline-block' : 'none';
    }
    const tabOreContent = document.getElementById('tab-ore');
    if (tabOreContent) {
        tabOreContent.style.display = hasManodoperaModule ? 'block' : 'none';
    }
    
    // Sezione tipo assegnazione nel form
    const tipoAssegnazioneGroup = document.querySelector('input[name="tipo-assegnazione"]')?.closest('.form-group');
    if (tipoAssegnazioneGroup) {
        tipoAssegnazioneGroup.style.display = hasManodoperaModule ? 'block' : 'none';
    }

    // Sezione stato lavoro
    const statoGroup = document.getElementById('lavoro-stato')?.closest('.form-group');
    if (statoGroup) {
        statoGroup.style.display = hasManodoperaModule ? 'block' : 'none';
    }
    
    // Campi caposquadra e operaio
    const caposquadraGroup = document.getElementById('caposquadra-group');
    if (caposquadraGroup) {
        caposquadraGroup.style.display = hasManodoperaModule ? 'block' : 'none';
    }
    const operaioGroup = document.getElementById('operaio-group');
    if (operaioGroup) {
        operaioGroup.style.display = hasManodoperaModule ? 'block' : 'none';
    }
    
    // Operatore macchina (solo se Manodopera attivo, altrimenti non ha senso)
    const operatoreMacchinaGroup = document.getElementById('operatore-macchina-group');
    if (operatoreMacchinaGroup) {
        operatoreMacchinaGroup.style.display = hasManodoperaModule ? 'block' : 'none';
    }
    
    // required di caposquadra/operaio lo decide updateVisibility (solo il campo visibile).
    // Qui non assegnare required = hasManodoperaModule: il select nascosto resterebbe obbligatorio.
    const statoSelect = document.getElementById('lavoro-stato');
    if (!hasManodoperaModule) {
        const caposquadraSelect = document.getElementById('lavoro-caposquadra');
        const operaioSelect = document.getElementById('lavoro-operaio');
        if (caposquadraSelect) {
            caposquadraSelect.required = false;
            caposquadraSelect.removeAttribute('data-required-orig');
        }
        if (operaioSelect) {
            operaioSelect.required = false;
            operaioSelect.removeAttribute('data-required-orig');
        }
        if (statoSelect) statoSelect.value = 'in_corso';
    }

    syncRequiredConVisibilita(document.getElementById('lavoro-form'));
    
    // Rimuovi asterisco dai label quando Manodopera non è attivo
    const labelCaposquadra = document.getElementById('label-caposquadra');
    const labelOperaio = document.getElementById('label-operaio');
    if (labelCaposquadra) {
        labelCaposquadra.textContent = hasManodoperaModule ? 'Caposquadra *' : 'Caposquadra';
    }
    if (labelOperaio) {
        labelOperaio.textContent = hasManodoperaModule ? 'Operaio Responsabile *' : 'Operaio Responsabile';
    }
}

// ============================================
// FUNZIONI CARICAMENTO DATI
// ============================================

import { isTerrenoArchiviato, nomeTerrenoPerStorico } from '../../../shared/js/terreno-archivio.js';
import { htmlAzioniRegistro, isLavoroSolaLettura } from '../../../shared/js/storico-sola-lettura.js';

let terreniPerIdLookup = new Map();

/**
 * Lista visibile (filtro e dropdown) e insieme completo per il lookup per id.
 * In vista normale la lista resta solo aziendale; in conto terzi solo i clienti.
 * @param {Array} tutti
 * @param {boolean} isContoTerzi
 * @returns {{ perLista: Array, perId: Array }}
 */
export function dividiTerreniPerVista(tutti, isContoTerzi) {
    const lista = Array.isArray(tutti) ? tutti : [];
    const perLista = lista.filter((terreno) => {
        if (isTerrenoArchiviato(terreno)) return false;
        const haCliente = terreno && terreno.clienteId != null && String(terreno.clienteId) !== '';
        return isContoTerzi ? haCliente : !haCliente;
    });
    return { perLista, perId: lista };
}

function ricordaTerreniPerId(tutti) {
    const mappa = new Map();
    (Array.isArray(tutti) ? tutti : []).forEach((terreno) => {
        if (terreno && terreno.id != null && String(terreno.id) !== '') {
            mappa.set(String(terreno.id), terreno);
        }
    });
    terreniPerIdLookup = mappa;
}

/**
 * Prima la lista della vista, poi la mappa con anche i terreni dell'altra vista.
 * @param {Array} lista
 * @param {string} id
 * @param {Map} [perId]
 * @returns {Object|undefined}
 */
export function trovaTerrenoPerId(lista, id, perId = terreniPerIdLookup) {
    if (id == null || String(id) === '') return undefined;
    const sid = String(id);
    const dallaLista = (Array.isArray(lista) ? lista : []).find((terreno) => terreno && String(terreno.id) === sid);
    if (dallaLista) return dallaLista;
    if (perId && typeof perId.get === 'function') return perId.get(sid);
    return undefined;
}

/**
 * Carica lista terreni da Firestore
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Array} terreniList - Array terreni (modificato in place)
 * @param {Function} populateTerrenoFilter - Callback per popolare filtro terreni
 * @param {Function} populateTerrenoDropdown - Callback per popolare dropdown terreni
 */
/**
 * Carica lista terreni usando servizio centralizzato
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Object} app - Istanza Firebase App
 * @param {Object} auth - Istanza Firebase Auth
 * @param {Array} terreniList - Array terreni (modificato in place)
 * @param {Function} populateTerrenoFilter - Callback per popolare filtro terreni
 * @param {Function} populateTerrenoDropdown - Callback per popolare dropdown terreni
 */
export async function loadTerreni(currentTenantId, db, app, auth, terreniList, populateTerrenoFilter, populateTerrenoDropdown, isContoTerziMode = false) {
    try {
        if (!currentTenantId) {
            console.warn('loadTerreni: currentTenantId non disponibile');
            return;
        }
        
        // Tutti i terreni (anche clienti): la lista della vista si divide dopo.
        const { loadTerreniViaService } = await import('../../services/service-helper.js');
        const tutti = await loadTerreniViaService({
            tenantId: currentTenantId,
            firebaseInstances: { app, db, auth },
            options: {
                orderBy: 'nome',
                orderDirection: 'asc',
                clienteId: null,
                includeTerreniClienti: true,
                includiArchiviati: true
            }
        });
        const { perLista, perId } = dividiTerreniPerVista(tutti, isContoTerziMode);
        ricordaTerreniPerId(perId);

        terreniList.length = 0;
        terreniList.push(...perLista);

        if (populateTerrenoFilter) populateTerrenoFilter();
        if (populateTerrenoDropdown) populateTerrenoDropdown();
        if (typeof window !== 'undefined' && typeof window.applyFilters === 'function') {
            window.applyFilters();
        }
    } catch (error) {
        console.error('Errore caricamento terreni:', error);
        terreniList.length = 0;
        terreniPerIdLookup = new Map();
    }
}

/**
 * Carica lista caposquadra disponibili
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Array} caposquadraList - Array caposquadra (modificato in place)
 * @param {Function} populateCaposquadraFilter - Callback per popolare filtro caposquadra
 * @param {Function} populateCaposquadraDropdown - Callback per popolare dropdown caposquadra
 */
export async function loadCaposquadra(currentTenantId, db, caposquadraList, populateCaposquadraFilter, populateCaposquadraDropdown) {
    try {
        const { collection, query, getDocs, where } = await import('../../services/firebase-service.js');
        const usersRef = collection(db, 'users');
        const q = query(
            usersRef,
            where('tenantId', '==', currentTenantId),
            where('ruoli', 'array-contains', 'caposquadra'),
            where('stato', '==', 'attivo')
        );
        const snapshot = await getDocs(q);
        
        caposquadraList.length = 0; // Pulisci array
        snapshot.forEach(doc => {
            caposquadraList.push({ id: doc.id, ...doc.data() });
        });

        // Popola dropdown filtri
        if (populateCaposquadraFilter) populateCaposquadraFilter();
        if (populateCaposquadraDropdown) populateCaposquadraDropdown();
    } catch (error) {
        console.error('Errore caricamento caposquadra:', error);
        caposquadraList.length = 0;
    }
}

/**
 * Carica lista operai disponibili
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Array} operaiList - Array operai (modificato in place)
 * @param {Function} populateOperaiDropdown - Callback per popolare dropdown operai
 * @param {Function} populateOperaioFilter - Callback per popolare filtro operai (opzionale)
 */
export async function loadOperai(currentTenantId, db, operaiList, populateOperaiDropdown, populateOperaioFilter) {
    try {
        const { collection, query, getDocs, where } = await import('../../services/firebase-service.js');
        const usersRef = collection(db, 'users');
        const q = query(
            usersRef,
            where('tenantId', '==', currentTenantId),
            where('ruoli', 'array-contains', 'operaio'),
            where('stato', '==', 'attivo')
        );
        const snapshot = await getDocs(q);
        
        operaiList.length = 0; // Pulisci array
        snapshot.forEach(doc => {
            operaiList.push({ id: doc.id, ...doc.data() });
        });

        // Popola dropdown operai nel form
        if (populateOperaiDropdown) populateOperaiDropdown();
        // Popola filtro operai
        if (populateOperaioFilter) populateOperaioFilter(operaiList);
    } catch (error) {
        console.error('Errore caricamento operai:', error);
        operaiList.length = 0;
    }
}

/**
 * Carica lista squadre
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Array} squadreList - Array squadre (modificato in place)
 */
export async function loadSquadre(currentTenantId, db, squadreList) {
    try {
        if (!currentTenantId) {
            console.warn('loadSquadre: currentTenantId non disponibile');
            return;
        }
        const { collection, query, getDocs, orderBy } = await import('../../services/firebase-service.js');
        const squadreRef = collection(db, 'tenants', currentTenantId, 'squadre');
        const q = query(squadreRef, orderBy('nome', 'asc'));
        const snapshot = await getDocs(q);
        
        squadreList.length = 0; // Pulisci array
        snapshot.forEach(doc => {
            squadreList.push({ id: doc.id, ...doc.data() });
        });
    } catch (error) {
        console.error('Errore caricamento squadre:', error);
        squadreList.length = 0;
    }
}

/**
 * Carica progressi per un singolo lavoro
 * @param {string} lavoroId - ID lavoro
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @returns {Promise<Object>} Progressi lavoro { superficieLavorata: number }
 */
export async function loadProgressiLavoro(lavoroId, currentTenantId, db) {
    try {
        const { doc, getDoc, collection, getDocs } = await import('../../services/firebase-service.js');
        // Prima prova a usare il campo del documento lavoro (più veloce)
        const lavoroDoc = await getDoc(doc(db, 'tenants', currentTenantId, 'lavori', lavoroId));
        if (lavoroDoc.exists()) {
            const lavoroData = lavoroDoc.data();
            if (lavoroData.superficieTotaleLavorata) {
                return { superficieLavorata: lavoroData.superficieTotaleLavorata };
            }
        }
        
        // Fallback: unione delle zone, ritagliata sul terreno. In errore non si somma.
        const zoneRef = collection(db, 'tenants', currentTenantId, 'lavori', lavoroId, 'zoneLavorate');
        const zoneSnapshot = await getDocs(zoneRef);
        const zone = [];
        zoneSnapshot.forEach(zonaDoc => {
            zone.push({ id: zonaDoc.id, ...zonaDoc.data() });
        });

        let superficieLavorata = null;
        try {
            let terrenoCoords = null;
            const terrenoId = lavoroDoc.exists() ? lavoroDoc.data().terrenoId : null;
            if (terrenoId) {
                const terrenoDoc = await getDoc(doc(db, 'tenants', currentTenantId, 'terreni', terrenoId));
                if (terrenoDoc.exists()) {
                    const terreno = terrenoDoc.data();
                    terrenoCoords = terreno.polygonCoords || terreno.poligonoCoords || terreno.coordinates || null;
                }
            }
            superficieLavorata = await computeWorkedAreaHaAsync(zone, terrenoCoords);
        } catch (areaError) {
            console.error('Errore unione zone:', areaError);
            superficieLavorata = null;
        }

        return { superficieLavorata: superficieLavorata == null ? 0 : superficieLavorata };
    } catch (error) {
        console.error('Errore caricamento progressi:', error);
        return { superficieLavorata: 0 };
    }
}

/**
 * Carica lista lavori da Firestore
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Array} lavoriList - Array lavori (modificato in place)
 * @param {boolean} hasParcoMacchineModule - Se il modulo Parco Macchine è attivo
 * @param {Function} correggiMacchineLavoriCompletati - Callback per correggere macchine
 * @param {Function} applyFilters - Callback per applicare filtri
 * @param {Function} showAlert - Callback per mostrare alert
 */
export async function loadLavori(currentTenantId, db, lavoriList, hasParcoMacchineModule, correggiMacchineLavoriCompletati, applyFilters, showAlert) {
    const container = document.getElementById('lavori-container');
    if (container) {
        container.innerHTML = '<div class="loading">Caricamento lavori...</div>';
    }

    try {
        const { collection, query, getDocs, orderBy } = await import('../../services/firebase-service.js');
        const lavoriRef = collection(db, 'tenants', currentTenantId, 'lavori');
        let snapshot;
        
        // Prova prima con orderBy, se fallisce carica senza orderBy e ordina in memoria
        try {
            const q = query(lavoriRef, orderBy('dataInizio', 'desc'));
            snapshot = await getDocs(q);
        } catch (orderByError) {
            // Se fallisce per mancanza di indice o altri errori, carica senza orderBy
            console.warn('⚠️ Errore query con orderBy, carico senza orderBy:', orderByError);
            snapshot = await getDocs(lavoriRef);
        }
        
        lavoriList.length = 0; // Pulisci array
        snapshot.forEach(doc => {
            const data = doc.data();
            lavoriList.push({ 
                id: doc.id, 
                ...data,
                dataInizio: data.dataInizio?.toDate ? data.dataInizio.toDate() : (data.dataInizio ? new Date(data.dataInizio) : null)
            });
        });

        // Ordina in memoria: data inizio (più recente prima), poi createdAt (più nuovo prima) così le riprese appena create non “affondano” solo per data inizio antica
        const createdSec = (lav) => {
            const c = lav.createdAt;
            if (!c) return 0;
            if (typeof c.seconds === 'number') return c.seconds;
            if (typeof c._seconds === 'number') return c._seconds;
            if (c.toDate && typeof c.toDate === 'function') return Math.floor(c.toDate().getTime() / 1000);
            return 0;
        };
        lavoriList.sort((a, b) => {
            const ta = a.dataInizio ? new Date(a.dataInizio).getTime() : 0;
            const tb = b.dataInizio ? new Date(b.dataInizio).getTime() : 0;
            if (tb !== ta) return tb - ta;
            return createdSec(b) - createdSec(a);
        });

        if (typeof window !== 'undefined' && lavoriList.length > 0) {
            window.__tonyLavoriListaCompleta = lavoriList;
            const items = lavoriList.map((lav) => ({
                id: lav.id,
                nome: lav.nome || '-',
                stato: lav.stato || '-',
                tipoLavoro: lav.tipoLavoro || lav.tipoLavoroNome || '-',
                sospensioneCausa: lav.sospensioneCausa || lav.standbyCausa || null,
                standbyCausa: lav.standbyCausa || null
            }));
            window.currentTableData = Object.assign({}, window.currentTableData || {}, {
                pageType: 'lavori',
                summary: (lavoriList.length === 1 ? 'C\'è ' : 'Ci sono ') + fraseConteggio(lavoriList.length, 'lavoro', 'lavori') + ' in elenco.',
                items: items
            });
            try {
                window.dispatchEvent(new CustomEvent('table-data-ready', {
                    detail: { currentTableData: window.currentTableData }
                }));
            } catch (e) { /* ignore */ }
        }

        // Conteggio visibile appena c'è la lista: le altre card arrivano da loadStatistics.
        aggiornaCardDaLista(lavoriList);

        // Primo paint subito: repair/macchine non devono tenere #lavori-container su «Caricamento».
        if (applyFilters) applyFilters();

        void (async () => {
            try {
                const { chiusuraORepairInCorso } = await import('../../services/chiusura-lavoro-lock.js');
                const chiusuraInCorso = chiusuraORepairInCorso(currentTenantId)
                    || (typeof window !== 'undefined' && window.__gfvChiusuraLavoroInCorso);
                if (!chiusuraInCorso) {
                const { repairSospesiConRipresaGiaCompletata } = await import('../../services/lavori-service.js');
                const esitoRepair = await repairSospesiConRipresaGiaCompletata(lavoriList, currentTenantId, db);
                const repairedIds = Array.isArray(esitoRepair)
                    ? esitoRepair
                    : ((esitoRepair && esitoRepair.repairedIds) || []);
                const aggiornati = Array.isArray(esitoRepair)
                    ? repairedIds.length > 0
                    : !!(esitoRepair && esitoRepair.aggiornati);
                if (repairedIds.length > 0) {
                    console.log('[GESTIONE-LAVORI] Allineati lavori sospesi con ripresa già completata:', repairedIds);
                }
                if (aggiornati && applyFilters) applyFilters();
                const incoerenze = esitoRepair && Array.isArray(esitoRepair.incoerenze) ? esitoRepair.incoerenze : [];
                if (incoerenze.length && showAlert) {
                    showAlert(messaggioCatenaRipresaIncompleta(incoerenze), 'warning');
                }
                }
            } catch (repairErr) {
                console.warn('[GESTIONE-LAVORI] Repair catena ripresa (non critico):', repairErr);
            }
        })();
    } catch (error) {
        console.error('Errore caricamento lavori:', error);
        if (container) {
            container.innerHTML = '<div class="empty-state">Errore caricamento lavori</div>';
        }
        if (showAlert) showAlert('Errore caricamento lavori', 'error');
    }
}

/**
 * Carica categorie lavori principali e sottocategorie
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Array} categorieLavoriPrincipali - Array categorie principali (modificato in place)
 * @param {Map} sottocategorieLavoriMap - Map sottocategorie (modificato in place)
 * @param {Function} populateCategoriaLavoroDropdown - Callback per popolare dropdown categorie
 */
export async function loadCategorieLavori(currentTenantId, db, categorieLavoriPrincipali, sottocategorieLavoriMap, populateCategoriaLavoroDropdown) {
    try {
        if (!currentTenantId) return;
        
        const { collection, query, getDocs, orderBy } = await import('../../services/firebase-service.js');
        const categorieRef = collection(db, `tenants/${currentTenantId}/categorie`);
        
        // Carica tutte le categorie
        const snapshot = await getDocs(query(categorieRef, orderBy('ordine', 'asc')));
        const tutteCategorie = [];
        snapshot.forEach((docSnap) => {
            const catData = { id: docSnap.id, ...docSnap.data() };
            const nomeCategoria = (catData.nome || '').toLowerCase();
            if (nomeCategoria.includes('test')) return;
            tutteCategorie.push(catData);
        });

        const indexed = buildLavoroCategorieIndex(tutteCategorie);
        categorieLavoriPrincipali.length = 0;
        indexed.principali.forEach((cat) => categorieLavoriPrincipali.push(cat));
        sottocategorieLavoriMap.clear();
        indexed.map.forEach((list, parentId) => sottocategorieLavoriMap.set(parentId, list));
        
        if (populateCategoriaLavoroDropdown) populateCategoriaLavoroDropdown();
    } catch (error) {
        console.error('Errore caricamento categorie lavori:', error);
        categorieLavoriPrincipali.length = 0;
    }
}

/**
 * Inizializza categorie lavori predefinite usando il servizio centralizzato
 * @param {string} currentTenantId - ID tenant corrente
 */
export async function initializeCategorieLavori(currentTenantId) {
    try {
        if (!currentTenantId) return;
        
        // Usa il servizio centralizzato che contiene la lista completa e aggiornata
        // con tutte le categorie principali, sottocategorie e gestione delle obsolete
        const { initializeCategoriePredefinite } = await import('../../services/categorie-service.js');
        await initializeCategoriePredefinite();
    } catch (error) {
        console.error('Errore inizializzazione categorie lavori:', error);
    }
}

/**
 * Inizializza tipi lavoro predefiniti usando il servizio centralizzato
 * @param {string} currentTenantId - ID tenant corrente
 */
export async function initializeTipiLavoroPredefiniti(currentTenantId) {
    try {
        if (!currentTenantId) return;
        
        // Usa il servizio centralizzato che contiene la lista completa e aggiornata
        const { initializeTipiLavoroPredefiniti: initTipiLavoro } = await import('../../services/tipi-lavoro-service.js');
        await initTipiLavoro();
    } catch (error) {
        console.error('Errore inizializzazione tipi lavoro predefiniti:', error);
    }
}

/**
 * Carica tipi lavoro (filtrati per categoria se specificata)
 * @param {string} categoriaId - ID categoria (opzionale)
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Object} app - Istanza Firebase App
 * @param {Object} auth - Istanza Firebase Auth
 * @param {Array} tipiLavoroList - Array tipi lavoro (modificato in place)
 * @param {Array} categorieLavoriPrincipali - Array categorie principali
 * @param {Map} sottocategorieLavoriMap - Map sottocategorie
 * @param {Function} populateTipoLavoroDropdownCallback - Callback per popolare dropdown tipi lavoro
 * @param {Function} populateTipoLavoroFilterCallback - Callback per popolare filtro tipo lavoro (opzionale)
 */
/** Solo l'ultimo loadTipiLavoro in volo aggiorna la UI (evita wipe da risposte tardive). */
let loadTipiLavoroGeneration = 0;

/**
 * @returns {number} generazione corrente (test / debug)
 */
export function getLoadTipiLavoroGeneration() {
    return loadTipiLavoroGeneration;
}

export async function loadTipiLavoro(
    categoriaId,
    currentTenantId,
    db,
    app,
    auth,
    tipiLavoroList,
    categorieLavoriPrincipali,
    sottocategorieLavoriMap,
    populateTipoLavoroDropdownCallback,
    populateTipoLavoroFilterCallback
) {
    const generation = ++loadTipiLavoroGeneration;
    try {
        if (!currentTenantId) return;
        
        const isFileProtocol = window.location.protocol === 'file:';
        
        if (isFileProtocol) {
            // Fallback per ambiente file://: carica direttamente da Firestore
            console.warn('Ambiente file:// rilevato, uso fallback diretto da Firestore');
            const { collection, query, getDocs, orderBy } = await import('../../services/firebase-service.js');
            const tipiRef = collection(db, `tenants/${currentTenantId}/tipiLavoro`);
            const snapshot = await getDocs(query(tipiRef, orderBy('nome', 'asc')));
            if (generation !== loadTipiLavoroGeneration) return;
            tipiLavoroList.length = 0; // Pulisci array
            
            snapshot.forEach(doc => {
                tipiLavoroList.push({ id: doc.id, ...doc.data() });
            });
        } else {
            // Usa servizio centralizzato
            try {
                // Assicura che Firebase sia inizializzato nel servizio
                const { setFirebaseInstances } = await import('../../services/firebase-service.js');
                setFirebaseInstances({ app, db, auth });
            } catch (error) {
                console.warn('Impossibile impostare Firebase instances nel servizio:', error);
            }
            
            // Assicura che il tenantId sia impostato nel servizio
            try {
                const { setCurrentTenantId } = await import('../../services/tenant-service.js');
                if (currentTenantId) {
                    setCurrentTenantId(currentTenantId);
                }
            } catch (error) {
                console.warn('Impossibile impostare tenantId nel servizio:', error);
            }
            
            // Usa tipi-lavoro-service per ottenere tutti i tipi lavoro
            const { getAllTipiLavoro } = await import('../../services/tipi-lavoro-service.js');
            const tipiLavoro = await getAllTipiLavoro({
                orderBy: 'nome',
                orderDirection: 'asc'
            });

            if (generation !== loadTipiLavoroGeneration) return;

            // Converti in formato compatibile con il codice esistente
            tipiLavoroList.length = 0; // Pulisci array
            tipiLavoro.forEach(tipo => {
                tipiLavoroList.push({
                    id: tipo.id,
                    nome: tipo.nome,
                    categoriaId: tipo.categoriaId,
                    sottocategoriaId: tipo.sottocategoriaId,
                    descrizione: tipo.descrizione,
                    predefinito: tipo.predefinito || false,
                    ...tipo
                });
            });
            
            // Completa tipi predefiniti mancanti (ripresa seed interrotto; no-op se già complete)
            try {
                const { initializeTipiLavoroPredefiniti: initTipiLavoro } = await import('../../services/tipi-lavoro-service.js');
                await initTipiLavoro();
                if (generation !== loadTipiLavoroGeneration) return;
                const tipiLavoroReload = await getAllTipiLavoro({
                    orderBy: 'nome',
                    orderDirection: 'asc'
                });
                if (generation !== loadTipiLavoroGeneration) return;
                tipiLavoroList.length = 0;
                tipiLavoroReload.forEach(tipo => {
                    tipiLavoroList.push({
                        id: tipo.id,
                        nome: tipo.nome,
                        categoriaId: tipo.categoriaId,
                        sottocategoriaId: tipo.sottocategoriaId,
                        descrizione: tipo.descrizione,
                        predefinito: tipo.predefinito || false,
                        ...tipo
                    });
                });
            } catch (initError) {
                console.warn('Impossibile inizializzare tipi lavoro predefiniti:', initError);
            }
        }

        if (generation !== loadTipiLavoroGeneration) return;
        
        // Se è specificata una categoria, filtra per quella categoria o le sue sottocategorie
        const tipiLavoroFiltrati = categoriaId
            ? filterTipiLavoroByCategoria(
                categoriaId,
                tipiLavoroList,
                categorieLavoriPrincipali,
                sottocategorieLavoriMap
            )
            : tipiLavoroList;
        
        // Reload globale (senza categoria): aggiorna solo il filtro lista, non il form.
        // Altrimenti un loadTipiLavoro() di init che finisce dopo Modifica azzera tipo/miscela.
        if (populateTipoLavoroDropdownCallback && categoriaId) {
            const tipoSelect = typeof document !== 'undefined'
                ? document.getElementById('lavoro-tipo-lavoro')
                : null;
            const preserveNome = tipoSelect && tipoSelect.value
                ? tipoSelect.value
                : (tipoSelect && tipoSelect.selectedIndex > 0
                    ? (tipoSelect.options[tipoSelect.selectedIndex]?.text || null)
                    : null);
            populateTipoLavoroDropdownCallback(categoriaId, preserveNome || null, tipiLavoroFiltrati);
        }
        // Popola filtro tipo lavoro (usa lista completa, non filtrata)
        if (populateTipoLavoroFilterCallback) {
            populateTipoLavoroFilterCallback(tipiLavoroList);
        }
    } catch (error) {
        if (generation !== loadTipiLavoroGeneration) return;
        console.error('Errore caricamento tipi lavoro:', error);
        tipiLavoroList.length = 0;
    }
}

const BLOCCO_LAVORI_STATISTICHE = 8;

/** Una chiamata più recente vince: la precedente non riscrive le card. */
let statisticsGeneration = 0;

const ID_CARD_CALCOLATE = [
    'stat-ore-validate',
    'stat-superficie-lavorata',
    'stat-lavori-ritardo',
    'stat-lavori-tempo',
    'stat-lavori-anticipo'
];

function elementoStat(id) {
    if (typeof document === 'undefined') return null;
    return document.getElementById(id);
}

/**
 * Lavori Totali e In Corso, appena la lista è in memoria.
 * Ore, superficie e scostamento restano sul segnaposto finché loadStatistics non finisce.
 * @param {Array} lavoriList
 */
export function aggiornaCardDaLista(lavoriList) {
    const lista = Array.isArray(lavoriList) ? lavoriList : [];
    const totale = elementoStat('stat-totale-lavori');
    const inCorso = elementoStat('stat-lavori-corso');
    if (totale) totale.textContent = String(lista.length);
    if (inCorso) inCorso.textContent = String(lista.filter((lavoro) => lavoro.stato === 'in_corso').length);
}

function segnaCardCalcolateInAttesa() {
    ID_CARD_CALCOLATE.forEach((id) => {
        const el = elementoStat(id);
        if (el) el.setAttribute('aria-busy', 'true');
    });
}

function togliAttesaCardCalcolate() {
    ID_CARD_CALCOLATE.forEach((id) => {
        const el = elementoStat(id);
        if (el) el.removeAttribute('aria-busy');
    });
}

function scriviValoreStat(id, testo, mancanti) {
    const el = elementoStat(id);
    if (!el) return;
    const parziale = mancanti > 0;
    el.textContent = parziale ? `${testo}*` : String(testo);
    if (parziale) el.title = `Dato parziale: ${fraseConteggio(mancanti, 'lavoro non letto', 'lavori non letti')}`;
    else el.removeAttribute('title');
    el.removeAttribute('aria-busy');
}

/**
 * Copia del giorno, a mezzanotte locale. Non modifica l'oggetto in lista.
 * @param {*} value
 * @returns {Date|null}
 */
const CELLA_VUOTA = '—';

function giornoLocale(value) {
    const data = value instanceof Date
        ? new Date(value.getTime())
        : (value && typeof value.toDate === 'function' ? value.toDate() : new Date(value));
    if (Number.isNaN(data.getTime())) return null;
    data.setHours(0, 0, 0, 0);
    return data;
}

function classificaProgresso(lavoro, superficieLavorataLavoro, superficieTotale) {
    if (!lavoro.dataInizio || !lavoro.durataPrevista || lavoro.stato === 'completato' || lavoro.stato === 'annullato') {
        return null;
    }
    const giorniEffettivi = calcolaGiorniEffettiviLavoro(lavoro);
    if (giorniEffettivi == null) return null;
    const percentualeCompletamento = superficieTotale > 0 ? (superficieLavorataLavoro / superficieTotale * 100) : 0;
    const percentualeTempo = ((giorniEffettivi - 1) / lavoro.durataPrevista) * 100;
    const tolleranza = 10;
    let stato;
    if (percentualeCompletamento > percentualeTempo + tolleranza) stato = 'anticipo';
    else if (percentualeCompletamento < percentualeTempo - tolleranza) stato = 'ritardo';
    else stato = 'tempo';
    if (statoProgressoCoerenteConCalendario('in_' + stato, giorniEffettivi, lavoro.durataPrevista) === 'in_ritardo') {
        return 'ritardo';
    }
    return stato;
}

async function leggiTerrenoConCache(db, getDoc, doc, currentTenantId, terrenoId, cache) {
    if (!terrenoId) return null;
    const chiave = String(terrenoId);
    if (!cache.has(chiave)) {
        cache.set(chiave, (async () => {
            const terrenoDoc = await getDoc(doc(db, 'tenants', currentTenantId, 'terreni', terrenoId));
            return typeof terrenoDoc.exists === 'function'
                ? (terrenoDoc.exists() ? terrenoDoc.data() : null)
                : (terrenoDoc.exists ? terrenoDoc.data() : null);
        })());
    }
    return cache.get(chiave);
}

async function leggiStatisticheLavoro(lavoro, db, currentTenantId, api, cacheTerreni) {
    const { collection, getDocs, doc, getDoc } = api;
    const [oreSnapshot, zoneSnapshot, terreno] = await Promise.all([
        getDocs(collection(db, 'tenants', currentTenantId, 'lavori', lavoro.id, 'oreOperai')),
        getDocs(collection(db, 'tenants', currentTenantId, 'lavori', lavoro.id, 'zoneLavorate')),
        leggiTerrenoConCache(db, getDoc, doc, currentTenantId, lavoro.terrenoId, cacheTerreni)
    ]);

    let ore = 0;
    oreSnapshot.forEach((oraDoc) => {
        const oraData = oraDoc.data();
        if (oraData.stato === 'validate') ore += oraData.oreNette || 0;
    });

    const zoneLavoro = [];
    zoneSnapshot.forEach((zonaDoc) => {
        zoneLavoro.push({ id: zonaDoc.id, ...zonaDoc.data() });
    });

    const superficieTotale = terreno?.superficie || 0;
    let superficieLavorataLavoro = 0;
    try {
        const unione = await computeWorkedAreaHaAsync(
            zoneLavoro,
            terreno?.polygonCoords || terreno?.poligonoCoords || terreno?.coordinates || null
        );
        if (unione != null) superficieLavorataLavoro = unione;
    } catch (areaError) {
        console.error('Errore unione zone:', areaError);
    }

    return {
        ok: true,
        ore,
        superficie: superficieLavorataLavoro,
        progresso: classificaProgresso(lavoro, superficieLavorataLavoro, superficieTotale)
    };
}

/**
 * Ore, superficie (unione zone) e scostamento.
 * Le letture vanno a blocchi di 8 lavori; ore e zone di uno stesso lavoro partono insieme.
 * Il terreno si legge una volta per id. Un lavoro illeggibile non azzera le card.
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Array} lavoriList - Array lavori
 */
export async function loadStatistics(currentTenantId, db, lavoriList) {
    if (!currentTenantId) {
        console.warn('loadStatistics: currentTenantId non disponibile');
        return;
    }

    const generation = ++statisticsGeneration;
    const lista = Array.isArray(lavoriList) ? lavoriList : [];
    segnaCardCalcolateInAttesa();

    try {
        const api = await import('../../services/firebase-service.js');
        if (generation !== statisticsGeneration) return;

        let totaleOreValidate = 0;
        let totaleSuperficieLavorata = 0;
        let lavoriInRitardo = 0;
        let lavoriInTempo = 0;
        let lavoriInAnticipo = 0;
        let mancanti = 0;
        const cacheTerreni = new Map();

        for (let i = 0; i < lista.length; i += BLOCCO_LAVORI_STATISTICHE) {
            if (generation !== statisticsGeneration) return;
            const blocco = lista.slice(i, i + BLOCCO_LAVORI_STATISTICHE);
            const esiti = await Promise.all(blocco.map(async (lavoro) => {
                try {
                    return await leggiStatisticheLavoro(lavoro, db, currentTenantId, api, cacheTerreni);
                } catch (error) {
                    console.error('Errore statistiche lavoro:', lavoro && lavoro.id, error);
                    return { ok: false };
                }
            }));
            esiti.forEach((esito) => {
                if (!esito.ok) {
                    mancanti += 1;
                    return;
                }
                totaleOreValidate += esito.ore;
                totaleSuperficieLavorata += esito.superficie;
                if (esito.progresso === 'ritardo') lavoriInRitardo += 1;
                else if (esito.progresso === 'tempo') lavoriInTempo += 1;
                else if (esito.progresso === 'anticipo') lavoriInAnticipo += 1;
            });
        }

        if (generation !== statisticsGeneration) return;

        aggiornaCardDaLista(lista);
        scriviValoreStat('stat-ore-validate', formattaOreMinuti(totaleOreValidate), mancanti);
        scriviValoreStat('stat-superficie-lavorata', testoEttariIt(totaleSuperficieLavorata), mancanti);
        scriviValoreStat('stat-lavori-ritardo', lavoriInRitardo, mancanti);
        scriviValoreStat('stat-lavori-tempo', lavoriInTempo, mancanti);
        scriviValoreStat('stat-lavori-anticipo', lavoriInAnticipo, mancanti);
    } catch (error) {
        if (generation !== statisticsGeneration) return;
        console.error('Errore caricamento statistiche:', error);
        togliAttesaCardCalcolate();
    }
}

/**
 * Ottiene il nome di una categoria (attrezzi o lavori)
 * @param {string} categoriaId - ID categoria
 * @param {Array} categorieAttrezziList - Array categorie attrezzi
 * @param {Array} categorieLavoriPrincipali - Array categorie lavori principali
 * @param {Map} sottocategorieLavoriMap - Map sottocategorie lavori
 * @returns {string} Nome categoria
 */
/** Nomi noti per codice (fallback se categorieAttrezzi non ancora caricate). */
const CODICE_NOME_CATEGORIA_ATTREZZO = {
  lavorazione_terreno: 'Lavorazione del Terreno',
  gestione_verde: 'Gestione del Verde',
  potatura_meccanica: 'Potatura Meccanica',
  trattamenti: 'Trattamenti',
  diserbo: 'Diserbo',
  raccolta: 'Raccolta',
  trasporto: 'Trasporto',
  semina_piantagione: 'Semina e Piantagione',
};

function findCategoriaAttrezzo(categoriaId, categorieAttrezziList) {
    if (!categoriaId) return null;
    const key = String(categoriaId).toLowerCase();

    if (Array.isArray(categorieAttrezziList) && categorieAttrezziList.length) {
        const fromList =
            categorieAttrezziList.find((c) => c.id === categoriaId) ||
            categorieAttrezziList.find(
                (c) => c.codice && String(c.codice).toLowerCase() === key
            );
        if (fromList) return fromList;
    }

    const nomeFallback = CODICE_NOME_CATEGORIA_ATTREZZO[key];
    if (nomeFallback) return { id: categoriaId, nome: nomeFallback, codice: key };

    return null;
}

export function getNomeCategoria(categoriaId, categorieAttrezziList, categorieLavoriPrincipali, sottocategorieLavoriMap) {
    if (!categoriaId) return 'Senza categoria';
    
    // Cerca in categorie attrezzi (id Firestore o codice legacy / seed sim)
    const categoriaAttrezzo = findCategoriaAttrezzo(categoriaId, categorieAttrezziList);
    if (categoriaAttrezzo) {
        // Se è una sottocategoria, mostra anche il parent
        if (categoriaAttrezzo.parentId) {
            const parent = categorieAttrezziList.find(c => c.id === categoriaAttrezzo.parentId);
            return parent ? `${parent.nome} - ${categoriaAttrezzo.nome}` : categoriaAttrezzo.nome;
        }
        return categoriaAttrezzo.nome;
    }
    
    // Cerca in categorie lavori
    const categoriaLavoro = categorieLavoriPrincipali.find(c => c.id === categoriaId);
    if (categoriaLavoro) return categoriaLavoro.nome;
    
    // Cerca in sottocategorie lavori
    for (const [parentId, sottocat] of sottocategorieLavoriMap.entries()) {
        const sottocategoria = sottocat.find(sc => sc.id === categoriaId);
        if (sottocategoria) {
            const parent = categorieLavoriPrincipali.find(c => c.id === parentId);
            return parent ? `${parent.nome} - ${sottocategoria.nome}` : sottocategoria.nome;
        }
    }
    
    return 'Categoria sconosciuta';
}

/**
 * Aggiorna stato macchina
 * @param {string} macchinaId - ID macchina
 * @param {string} nuovoStato - Nuovo stato
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 */
export async function updateMacchinaStato(macchinaId, nuovoStato, currentTenantId, db) {
    try {
        if (!macchinaId) {
            console.warn('⚠️ updateMacchinaStato chiamata senza macchinaId');
            return;
        }

        const { doc, getDoc, updateDoc, serverTimestamp } = await import('../../services/firebase-service.js');
        const macchinaRef = doc(db, 'tenants', currentTenantId, 'macchine', macchinaId);
        
        // Verifica stato attuale prima di aggiornare
        const macchinaDoc = await getDoc(macchinaRef);
        if (!macchinaDoc.exists()) {
            console.warn(`  ⚠️ Macchina ${macchinaId} non trovata nel database`);
            return;
        }
        
        if (nuovoStato === 'disponibile') {
            const { macchinaBloccataDaGuastoOStato } = await import('../../services/guasto-ripristino.js');
            const { getCollectionData } = await import('../../services/firebase-service.js');
            let guasti = [];
            try {
                guasti = (await getCollectionData('guasti', { tenantId: currentTenantId })) || [];
            } catch (errGuasti) {
                console.warn('Guasti non letti in updateMacchinaStato:', errGuasti);
            }
            if (macchinaBloccataDaGuastoOStato(macchinaDoc.data()?.stato, guasti, macchinaId)) {
                return;
            }
        }

        await updateDoc(macchinaRef, {
            stato: nuovoStato,
            updatedAt: serverTimestamp()
        });
        
    } catch (error) {
        console.error(`❌ Errore aggiornamento stato macchina ${macchinaId}:`, error);
        // Non bloccare il salvataggio del lavoro se c'è un errore con la macchina
    }
}

/**
 * Corregge macchine ancora in uso per lavori completati
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Array} lavoriList - Array lavori
 * @param {Function} updateMacchinaStatoCallback - Callback per aggiornare stato macchina
 */
export async function correggiMacchineLavoriCompletati(currentTenantId, db, lavoriList, updateMacchinaStatoCallback) {
    try {
        if (!currentTenantId) {
            console.warn('correggiMacchineLavoriCompletati: currentTenantId non disponibile');
            return;
        }
        
        const { doc, getDoc, updateDoc, serverTimestamp } = await import('../../services/firebase-service.js');
        const { lavoroStatoRiservaMacchine, correggiMacchineLavoriSospesiOStandby } = await import('../../services/lavoro-macchine-lifecycle.js');

        const sospesiCorretti = await correggiMacchineLavoriSospesiOStandby(currentTenantId, lavoriList);
        if (sospesiCorretti > 0) {
            console.info(`[GESTIONE-LAVORI] Liberate ${sospesiCorretti} macchine da lavori sospesi/standby`);
        }

        const lavoriCompletati = lavoriList.filter(l =>
            (l.stato === 'completato' || l.stato === 'completato_da_approvare') &&
            (l.macchinaId || l.attrezzoId)
        );

        if (lavoriCompletati.length === 0) {
            return;
        }

        // Solo lavori che riservano macchine (sospeso/in_standby/completato no)
        const lavoriAttivi = lavoriList.filter(l =>
            lavoroStatoRiservaMacchine(l.stato) &&
            (l.macchinaId || l.attrezzoId)
        );

        // Crea mappa delle macchine/attrezzi in uso per lavori attivi
        const macchineInUsoAttive = new Set();
        const attrezziInUsoAttivi = new Set();
        lavoriAttivi.forEach(l => {
            if (l.macchinaId) macchineInUsoAttive.add(l.macchinaId);
            if (l.attrezzoId) attrezziInUsoAttivi.add(l.attrezzoId);
        });

        let macchineCorrette = 0;
        for (const lavoro of lavoriCompletati) {
            if (lavoro.macchinaId) {
                // Verifica se la macchina è ancora in uso per altri lavori attivi
                if (macchineInUsoAttive.has(lavoro.macchinaId)) {
                    continue;
                }
                
                try {
                    const macchinaDoc = await getDoc(doc(db, 'tenants', currentTenantId, 'macchine', lavoro.macchinaId));
                    if (macchinaDoc.exists()) {
                        const macchinaData = macchinaDoc.data();

                        if (macchinaData.stato === 'in_uso') {
                            if (updateMacchinaStatoCallback) {
                                await updateMacchinaStatoCallback(lavoro.macchinaId, 'disponibile', currentTenantId, db);
                            } else {
                                await updateMacchinaStato(lavoro.macchinaId, 'disponibile', currentTenantId, db);
                            }
                            macchineCorrette++;
                        }
                    }
                } catch (error) {
                    console.error(`  ❌ Errore verifica trattore:`, error);
                }
            }
            
            if (lavoro.attrezzoId) {
                // Verifica se l'attrezzo è ancora in uso per altri lavori attivi
                if (attrezziInUsoAttivi.has(lavoro.attrezzoId)) {
                    continue;
                }
                
                try {
                    const attrezzoDoc = await getDoc(doc(db, 'tenants', currentTenantId, 'macchine', lavoro.attrezzoId));
                    if (attrezzoDoc.exists()) {
                        const attrezzoData = attrezzoDoc.data();

                        if (attrezzoData.stato === 'in_uso') {
                            const { macchinaBloccataDaGuastoOStato } = await import('../../services/guasto-ripristino.js');
                            const { getCollectionData } = await import('../../services/firebase-service.js');
                            let guasti = [];
                            try {
                                guasti = (await getCollectionData('guasti', { tenantId: currentTenantId })) || [];
                            } catch (errGuasti) {
                                console.warn('Guasti non letti in correzione attrezzo:', errGuasti);
                            }
                            if (!macchinaBloccataDaGuastoOStato(attrezzoData.stato, guasti, lavoro.attrezzoId)) {
                                await updateDoc(doc(db, 'tenants', currentTenantId, 'macchine', lavoro.attrezzoId), {
                                    stato: 'disponibile',
                                    updatedAt: serverTimestamp()
                                });
                            }
                        }
                    }
                } catch (error) {
                    console.error(`  ❌ Errore verifica attrezzo:`, error);
                }
            }
        }

        // Macchine corrette automaticamente
    } catch (error) {
        console.error('Errore correzione macchine lavori completati:', error);
    }
}

/**
 * Carica trattori disponibili usando servizio centralizzato
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Object} app - Istanza Firebase App
 * @param {Object} auth - Istanza Firebase Auth
 * @param {Array} trattoriList - Array trattori (modificato in place)
 * @param {Function} populateTrattoriDropdown - Callback per popolare dropdown trattori
 */
export async function loadTrattori(currentTenantId, db, app, auth, trattoriList, populateTrattoriDropdown) {
    try {
        if (!currentTenantId) {
            console.warn('loadTrattori: currentTenantId non disponibile');
            return;
        }
        
        // Usa servizio centralizzato tramite helper
        const { loadMacchineViaService } = await import('../../services/service-helper.js');
        const macchine = await loadMacchineViaService({
            tenantId: currentTenantId,
            firebaseInstances: { app, db, auth },
            options: {
                orderBy: 'nome',
                orderDirection: 'asc'
            }
        });
        
        // Filtra in memoria: solo trattori non dismessi
        const trattori = macchine.filter(m => {
            const tipoMacchina = m.tipoMacchina || m.tipo;
            const isTrattore = tipoMacchina === 'trattore' || tipoMacchina === 'Trattore';
            const isNotDismesso = m.stato !== 'dismesso';
            return isTrattore && isNotDismesso;
        });
        
        trattoriList.length = 0; // Pulisci array
        trattoriList.push(...trattori);
        
        // Senza un id esplicito il dropdown terrebbe «nessun trattore» e cancellerebbe la scelta in modifica.
        if (populateTrattoriDropdown) {
            populateTrattoriDropdown(trattoriList, idMacchinaDaMantenere('lavoro-trattore', 'macchinaId'));
        }
    } catch (error) {
        console.error('Errore caricamento trattori:', error);
        console.error('Stack:', error.stack);
        trattoriList.length = 0;
    }
}

/**
 * Carica attrezzi disponibili
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Object} app - Istanza Firebase App
 * @param {Object} auth - Istanza Firebase Auth
 * @param {Array} attrezziList - Array attrezzi (modificato in place)
 */
/**
 * Carica attrezzi disponibili usando servizio centralizzato
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Object} app - Istanza Firebase App
 * @param {Object} auth - Istanza Firebase Auth
 * @param {Array} attrezziList - Array attrezzi (modificato in place)
 */
export async function loadAttrezzi(currentTenantId, db, app, auth, attrezziList) {
    if (!currentTenantId) return;
    
    try {
        // Usa servizio centralizzato tramite helper
        const { loadMacchineViaService } = await import('../../services/service-helper.js');
        const macchine = await loadMacchineViaService({
            tenantId: currentTenantId,
            firebaseInstances: { app, db, auth },
            options: {
                orderBy: 'nome',
                orderDirection: 'asc'
            }
        });
        
        // Filtra lato client: solo attrezzi non dismessi
        const attrezzi = macchine.filter(m => {
            const tipoMacchina = m.tipoMacchina || m.tipo;
            return tipoMacchina === 'attrezzo' && m.stato !== 'dismesso';
        });
        
        attrezziList.length = 0; // Pulisci array
        attrezziList.push(...attrezzi);
        const trattoreId = idMacchinaDaMantenere('lavoro-trattore', 'macchinaId');
        const attrezzoId = idMacchinaDaMantenere('lavoro-attrezzo', 'attrezzoId');
        if (trattoreId && typeof document !== 'undefined' && document.getElementById('lavoro-attrezzo')) {
            // Il ripopolamento vero è nel wrapper della pagina, che ha le liste e il nome categoria.
            // Qui si annota l'id da non perdere se un reload azzera il select prima del wrapper.
            const select = document.getElementById('lavoro-attrezzo');
            if (select && attrezzoId && select.dataset.userTouched === '1') {
                select.dataset.gfvUserValue = attrezzoId;
            }
        }
    } catch (error) {
        console.error('Errore caricamento attrezzi:', error);
        attrezziList.length = 0;
    }
}

/**
 * Carica categorie attrezzi (da collezione unificata)
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Array} categorieAttrezziList - Array categorie attrezzi (modificato in place)
 */
export async function loadCategorieAttrezzi(currentTenantId, db, categorieAttrezziList) {
    try {
        const { collection, query, getDocs, orderBy } = await import('../../services/firebase-service.js');
        categorieAttrezziList.length = 0;

        const pushUnique = (catData) => {
            if (!catData?.id) return;
            if (categorieAttrezziList.some((c) => c.id === catData.id)) return;
            categorieAttrezziList.push(catData);
        };

        const categorieRef = collection(db, `tenants/${currentTenantId}/categorie`);
        let unifiedSnap;
        try {
            unifiedSnap = await getDocs(query(categorieRef, orderBy('ordine', 'asc')));
        } catch (_) {
            unifiedSnap = await getDocs(categorieRef);
        }
        unifiedSnap.forEach((docSnap) => {
            const catData = { id: docSnap.id, ...docSnap.data() };
            if (catData.applicabileA === 'attrezzi' || catData.applicabileA === 'entrambi') {
                pushUnique(catData);
            }
        });

        // Merge categorieAttrezzi (sim / tenant legacy): gli id su macchine.attrezzo puntano spesso lì,
        // non alle categorie lavori in `categorie` (applicabileA entrambi ≠ stessi documenti).
        const legacyRef = collection(db, `tenants/${currentTenantId}/categorieAttrezzi`);
        const legacySnap = await getDocs(legacyRef);
        legacySnap.forEach((docSnap) => {
            pushUnique({ id: docSnap.id, ...docSnap.data() });
        });
    } catch (error) {
        console.error('Errore caricamento categorie attrezzi:', error);
        categorieAttrezziList.length = 0;
    }
}

// ============================================
// FUNZIONI POPOLAMENTO DROPDOWN
// ============================================

/**
 * Popola dropdown filtri terreni
 * @param {Array} terreniList - Array terreni
 */
export function populateTerrenoFilter(terreniList) {
    const select = document.getElementById('filter-terreno');
    if (!select) return;
    select.innerHTML = '<option value="">Tutti i terreni</option>';
    terreniList.forEach(terreno => {
        const option = document.createElement('option');
        option.value = terreno.id;
        option.textContent = terreno.nome || '—';
        select.appendChild(option);
    });
}

/**
 * Popola dropdown filtri caposquadra
 * @param {Array} caposquadraList - Array caposquadra
 */
export function populateCaposquadraFilter(caposquadraList) {
    const select = document.getElementById('filter-caposquadra');
    if (!select) return; // Se elemento non esiste (Manodopera non attivo), esci
    select.innerHTML = '<option value="">Tutti i caposquadra</option>';
    caposquadraList.forEach(capo => {
        const option = document.createElement('option');
        option.value = capo.id;
        const nomeCompleto = `${capo.nome || ''} ${capo.cognome || ''}`.trim() || capo.email || '—';
        option.textContent = nomeCompleto;
        select.appendChild(option);
    });
}

/**
 * Popola dropdown filtri tipo lavoro (vendemmia, erpicatura, potatura, ecc.)
 * @param {Array} tipiLavoroList - Array tipi lavoro
 */
export function populateTipoLavoroFilter(tipiLavoroList) {
    const select = document.getElementById('filter-tipo-lavoro');
    if (!select) return;
    select.innerHTML = '<option value="">Tutti i tipi</option>';
    (tipiLavoroList || []).forEach(tipo => {
        const nome = tipo.nome || '—';
        const option = document.createElement('option');
        option.value = nome;
        option.textContent = nome;
        select.appendChild(option);
    });
}

/**
 * Popola dropdown filtri operaio
 * @param {Array} operaiList - Array operai
 */
export function populateOperaioFilter(operaiList) {
    const select = document.getElementById('filter-operaio');
    if (!select) return;
    select.innerHTML = '<option value="">Tutti gli operai</option>';
    (operaiList || []).forEach(operaio => {
        const option = document.createElement('option');
        option.value = operaio.id;
        const nomeCompleto = `${operaio.nome || ''} ${operaio.cognome || ''}`.trim() || operaio.email || '—';
        option.textContent = nomeCompleto;
        select.appendChild(option);
    });
}

/**
 * Popola dropdown terreni nel form
 * @param {Array} terreniList - Array terreni
 * @param {string} selectedId - ID terreno selezionato (opzionale)
 */
export function populateTerrenoDropdown(terreniList, selectedId = null, options = {}) {
    const select = document.getElementById('lavoro-terreno');
    if (!select) return;
    select.innerHTML = '<option value="">Seleziona terreno...</option>';

    let list = Array.isArray(terreniList) ? [...terreniList] : [];
    if (options.clienteId) {
        list = list.filter((t) => t.clienteId === options.clienteId);
    }
    if (selectedId && options.extraTerreno && !list.some((t) => t.id === selectedId)) {
        list.unshift(options.extraTerreno);
    }
    
    if (list.length === 0) {
        select.innerHTML = '<option value="">Nessun terreno disponibile</option>';
        if (!options.preserveDisabled) {
            select.disabled = true;
        }
        return;
    }
    
    if (!options.preserveDisabled) {
        select.disabled = false;
    }
    list.forEach(terreno => {
        const option = document.createElement('option');
        option.value = terreno.id;
        // Formatta superficie con 2 decimali e virgola (formato italiano)
        const superficieFormattata = terreno.superficie 
            ? ` (${formatHaIt(terreno.superficie)} Ha)` 
            : '';
        option.textContent = `${terreno.nome || '—'}${superficieFormattata}`;
        if (selectedId === terreno.id) {
            option.selected = true;
        }
        select.appendChild(option);
    });
}

/**
 * Popola dropdown caposquadra nel form
 * @param {Array} caposquadraList - Array caposquadra
 * @param {Array} squadreList - Array squadre
 * @param {string} selectedId - ID caposquadra selezionato (opzionale)
 */
export function populateCaposquadraDropdown(caposquadraList, squadreList, selectedId = null) {
    const select = document.getElementById('lavoro-caposquadra');
    if (!select) {
        console.error('Elemento lavoro-caposquadra non trovato');
        return;
    }
    
    const squadraInfo = document.getElementById('squadra-info');
    select.innerHTML = '<option value="">Seleziona caposquadra...</option>';
    
    if (!caposquadraList || caposquadraList.length === 0) {
        select.innerHTML = '<option value="">Nessun caposquadra disponibile</option>';
        select.disabled = true;
        if (squadraInfo) {
            squadraInfo.textContent = 'Crea prima una squadra con un caposquadra.';
        }
        return;
    }
    
    select.disabled = false;
    if (squadraInfo) {
        squadraInfo.textContent = '';
    }
    
    // Listener per mostrare info squadra quando si seleziona caposquadra
    select.onchange = function() {
        if (this.value && squadraInfo) {
            const squadra = squadreList.find(s => s.caposquadraId === this.value);
            if (squadra) {
                const operaiCount = squadra.operai ? squadra.operai.length : 0;
                squadraInfo.textContent = `Squadra: ${squadra.nome} (${operaiCount} operai)`;
                squadraInfo.style.color = '#2E8B57';
            } else {
                squadraInfo.textContent = '⚠️ Nessuna squadra assegnata a questo caposquadra';
                squadraInfo.style.color = '#856404';
            }
        } else if (squadraInfo) {
            squadraInfo.textContent = '';
        }
    };
    
    caposquadraList.forEach(capo => {
        const nomeCompleto = `${capo.nome || ''} ${capo.cognome || ''}`.trim() || capo.email || '—';
        const option = document.createElement('option');
        option.value = capo.id;
        option.textContent = nomeCompleto;
        if (manodoperaUserMatchesId(capo, selectedId)) {
            option.selected = true;
        }
        select.appendChild(option);
    });

    if (selectedId) {
        ensureManodoperaOptionInSelect(select, selectedId, caposquadraList, 'Caposquadra assegnato');
        select.value = resolveManodoperaOptionValue(caposquadraList, selectedId);
        select.onchange();
    }
}

/**
 * @param {Object} user
 * @param {string|null} selectedId
 * @returns {boolean}
 */
export function manodoperaUserMatchesId(user, selectedId) {
    if (!user || selectedId == null || selectedId === '') return false;
    const sid = String(selectedId);
    if (String(user.id) === sid) return true;
    if (user.uid && String(user.uid) === sid) return true;
    return false;
}

/**
 * @param {Array} usersList
 * @param {string|null} selectedId
 * @returns {string|null}
 */
export function resolveManodoperaOptionValue(usersList, selectedId) {
    if (selectedId == null || selectedId === '') return null;
    if (!Array.isArray(usersList)) return String(selectedId);
    const found = usersList.find((u) => manodoperaUserMatchesId(u, selectedId));
    return found ? String(found.id) : String(selectedId);
}

/**
 * @param {HTMLSelectElement} select
 * @param {string|null} selectedId
 * @param {Array} usersList
 * @param {string} fallbackLabel
 */
export function ensureManodoperaOptionInSelect(select, selectedId, usersList, fallbackLabel) {
    if (!select || selectedId == null || selectedId === '') return;
    const resolved = resolveManodoperaOptionValue(usersList, selectedId);
    if (Array.from(select.options).some((o) => String(o.value) === resolved)) return;
    const item = Array.isArray(usersList)
        ? usersList.find((u) => manodoperaUserMatchesId(u, selectedId))
        : null;
    const option = document.createElement('option');
    option.value = resolved;
    const nome = item
        ? `${item.nome || ''} ${item.cognome || ''}`.trim() || item.email
        : fallbackLabel;
    option.textContent = nome || `${fallbackLabel} (${resolved})`;
    select.appendChild(option);
}

/**
 * Imposta tipo assegnazione e dropdown operaio/caposquadra in modifica (lavoro autonomo o squadra).
 * @param {Object} lavoro
 * @param {Function} populateCaposquadraDropdown
 * @param {Function} populateOperaiDropdown
 */
export function applyAssegnazioneToLavoroForm(lavoro, populateCaposquadraDropdown, populateOperaiDropdown) {
    if (!lavoro) return;
    const isAutonomo = Boolean(lavoro.operaioId && !lavoro.caposquadraId);
    const tipoAutonomo = document.getElementById('tipo-autonomo');
    const tipoSquadra = document.getElementById('tipo-squadra');
    const caposquadraGroup = document.getElementById('caposquadra-group');
    const operaioGroup = document.getElementById('operaio-group');

    if (isAutonomo) {
        if (tipoAutonomo) tipoAutonomo.checked = true;
        if (tipoSquadra) tipoSquadra.checked = false;
        if (populateOperaiDropdown) populateOperaiDropdown(lavoro.operaioId || null);
        if (caposquadraGroup) caposquadraGroup.style.display = 'none';
        if (operaioGroup) operaioGroup.style.display = 'block';
    } else {
        if (tipoSquadra) tipoSquadra.checked = true;
        if (tipoAutonomo) tipoAutonomo.checked = false;
        if (populateCaposquadraDropdown) populateCaposquadraDropdown(lavoro.caposquadraId || null);
        if (caposquadraGroup) caposquadraGroup.style.display = 'block';
        if (operaioGroup) operaioGroup.style.display = 'none';
    }
}

/**
 * Popola dropdown operai nel form
 * @param {Array} operaiList - Array operai
 * @param {string} selectedId - ID operaio selezionato (opzionale)
 */
export function populateOperaiDropdown(operaiList, selectedId = null) {
    const select = document.getElementById('lavoro-operaio');
    if (!select) {
        console.error('Elemento lavoro-operaio non trovato');
        return;
    }
    
    select.innerHTML = '<option value="">Seleziona operaio...</option>';
    
    if (!operaiList || operaiList.length === 0) {
        select.innerHTML = '<option value="">Nessun operaio disponibile</option>';
        select.disabled = true;
        return;
    }
    
    select.disabled = false;
    
    // Ordina operai per nome
    const operaiOrdinati = [...operaiList].sort((a, b) => {
        const nomeA = `${a.nome || ''} ${a.cognome || ''}`.trim() || a.email || '';
        const nomeB = `${b.nome || ''} ${b.cognome || ''}`.trim() || b.email || '';
        return nomeA.localeCompare(nomeB);
    });
    
    operaiOrdinati.forEach(operaio => {
        const nomeCompleto = `${operaio.nome || ''} ${operaio.cognome || ''}`.trim() || operaio.email || '—';
        const tipoOperaio = operaio.tipoOperaio ? ` (${operaio.tipoOperaio})` : '';
        const option = document.createElement('option');
        option.value = operaio.id;
        option.textContent = `${nomeCompleto}${tipoOperaio}`;
        if (manodoperaUserMatchesId(operaio, selectedId)) {
            option.selected = true;
        }
        select.appendChild(option);
    });

    if (selectedId) {
        ensureManodoperaOptionInSelect(select, selectedId, operaiList, 'Operaio assegnato');
        select.value = resolveManodoperaOptionValue(operaiList, selectedId);
    }
}

/**
 * Aggiunge un'opzione mancante al select (es. macchina già assegnata al lavoro ma filtrata dal dropdown).
 * @param {HTMLSelectElement} select
 * @param {string} id
 * @param {Array} itemsList
 * @param {string} fallbackLabel
 */
export function ensureMacchinaOptionInSelect(select, id, itemsList, fallbackLabel) {
    if (!select || !id) return;
    const idStr = String(id);
    if (Array.from(select.options).some((o) => String(o.value) === idStr)) return;
    const item = Array.isArray(itemsList) ? itemsList.find((x) => String(x.id) === idStr) : null;
    const option = document.createElement('option');
    option.value = idStr;
    const nome = item?.nome || fallbackLabel;
    option.textContent = item ? `🔄 ${nome} (assegnato al lavoro)` : `${fallbackLabel} (${idStr})`;
    option.disabled = false;
    select.appendChild(option);
}

/**
 * Popola dropdown trattori
 * @param {Array} trattoriList - Array trattori
 * @param {string|null} [selectedMacchinaId] - Trattore già assegnato al lavoro in modifica (sempre selezionabile)
 */
/**
 * Id da rimettere nel select dopo un reload: la scelta dell'utente, altrimenti il valore
 * ancora nel select, altrimenti la macchina del lavoro aperto.
 * @param {string} selectId
 * @param {string} campoLavoro
 * @returns {string|null}
 */
function idMacchinaDaMantenere(selectId, campoLavoro) {
    if (typeof document === 'undefined') return null;
    const select = document.getElementById(selectId);
    if (select && select.dataset.userTouched === '1') {
        if (Object.prototype.hasOwnProperty.call(select.dataset, 'gfvUserValue')) {
            return select.dataset.gfvUserValue || null;
        }
        return select.value || null;
    }
    if (select && select.value) return select.value;
    const lavoroId = document.getElementById('lavoro-id')?.value || '';
    const list = (typeof window !== 'undefined' && window.lavoriState && window.lavoriState.lavoriList) || [];
    const lav = lavoroId ? list.find((l) => l.id === lavoroId) : null;
    return (lav && lav[campoLavoro]) || null;
}

export function populateTrattoriDropdown(trattoriList, selectedMacchinaId) {
    const select = document.getElementById('lavoro-trattore');
    if (!select) {
        return;
    }

    // selectedId omesso: tieni il valore corrente se l'option c'è ancora.
    // null esplicito non ripristina una scelta precedente.
    if (selectedMacchinaId === undefined) {
        selectedMacchinaId = select.value || null;
    }
    
    select.innerHTML = '<option value="">-- Nessun trattore --</option>';
    
    if (!trattoriList || trattoriList.length === 0) {
        if (selectedMacchinaId) {
            ensureMacchinaOptionInSelect(select, selectedMacchinaId, trattoriList, 'Trattore assegnato');
            select.value = String(selectedMacchinaId);
        }
        return;
    }
    
    trattoriList.forEach(trattore => {
        const option = document.createElement('option');
        option.value = trattore.id;
        const nome = trattore.nome || 'Trattore senza nome';
        const cavalli = trattore.cavalli ? ` (${trattore.cavalli} CV)` : '';
        const isCurrent = selectedMacchinaId && String(trattore.id) === String(selectedMacchinaId);
        const sel = macchinaSelezionabile(trattore, {
            contesto: 'nuovo-lavoro',
            giaAssegnataAlLavoro: !!isCurrent
        });
        // B6 (decisione Pier): mezzo in_uso resta selezionabile — etichetta «— in uso», non disabled.
        const base = `${nome}${cavalli}${suffissoMacchinaNonSelezionabile(sel)}`;
        option.textContent = etichettaOpzioneMezzo(base, trattore, (typeof window !== 'undefined' && window.lavoriState && window.lavoriState.lavoriList) || null);
        option.disabled = !isCurrent && !sel.ok;
        select.appendChild(option);
    });

    if (selectedMacchinaId) {
        ensureMacchinaOptionInSelect(select, selectedMacchinaId, trattoriList, 'Trattore assegnato');
        select.value = String(selectedMacchinaId);
    }
}

/**
 * Popola dropdown categoria principale lavoro
 * @param {Array} categorieLavoriPrincipali - Array categorie principali
 * @param {string} selectedValue - ID categoria selezionata (opzionale)
 */
export function populateCategoriaLavoroDropdown(categorieLavoriPrincipali, selectedValue = null) {
    const select = document.getElementById('lavoro-categoria-principale');
    if (!select) return;

    const previousValue = select.value || '';
    const previousText = select.selectedIndex > 0
        ? (select.options[select.selectedIndex]?.text || '')
        : '';
    
    select.innerHTML = '<option value="">-- Seleziona categoria principale --</option>';
    
    (categorieLavoriPrincipali || []).forEach(categoria => {
        const option = document.createElement('option');
        option.value = categoria.id;
        option.textContent = categoria.nome;
        select.appendChild(option);
    });

    const preferito = selectedValue || previousValue;
    if (preferito && Array.from(select.options).some((opt) => opt.value === String(preferito))) {
        select.value = String(preferito);
        return;
    }
    if (previousText) {
        const search = previousText.trim().toLowerCase();
        const opt = Array.from(select.options).find(
            (o) => o.value && (o.text || '').trim().toLowerCase() === search
        );
        if (opt) select.value = opt.value;
    }
}

/**
 * Popola sottocategorie quando cambia categoria principale
 * @param {string} parentId - ID categoria principale
 * @param {Map} sottocategorieLavoriMap - Map sottocategorie
 * @param {string} selectedValue - ID sottocategoria selezionata (opzionale)
 */
export function populateSottocategorieLavoro(parentId, sottocategorieLavoriMap, selectedValue = null) {
    const sottocategoriaSelect = document.getElementById('lavoro-sottocategoria');
    const sottocategoriaGroup = document.getElementById('lavoro-sottocategoria-group');
    
    if (!sottocategoriaSelect || !sottocategoriaGroup) {
        syncRequiredConVisibilita(document.getElementById('lavoro-form'));
        return;
    }

    const previousValue = sottocategoriaSelect.value || null;
    const sottocat = getSottocategorieForParent(parentId, sottocategorieLavoriMap);
    const preserveId = selectedValue
        || resolvePreserveCascadeSelection(previousValue, sottocat);
    
    sottocategoriaSelect.innerHTML = '<option value="">-- Nessuna sottocategoria --</option>';
    
    if (!parentId) {
        sottocategoriaGroup.style.display = 'none';
        syncRequiredConVisibilita(document.getElementById('lavoro-form'));
        return;
    }
    
    if (sottocat.length > 0) {
        sottocategoriaGroup.style.display = 'block';
        sottocat.forEach(subcat => {
            const option = document.createElement('option');
            option.value = subcat.id;
            option.textContent = subcat.nome;
            if (preserveId === subcat.id) {
                option.selected = true;
            }
            sottocategoriaSelect.appendChild(option);
        });
    } else {
        sottocategoriaGroup.style.display = 'none';
    }
    syncRequiredConVisibilita(document.getElementById('lavoro-form'));
}

/**
 * Popola dropdown tipo lavoro nel form (filtrato per categoria)
 * @param {string} categoriaId - ID categoria (opzionale)
 * @param {string} selectedValue - Nome tipo lavoro selezionato (opzionale)
 * @param {Array} tipiFiltratiPassati - Array tipi lavoro filtrati (opzionale, se non passato filtra dalla lista completa)
 * @param {Array} tipiLavoroList - Array completo tipi lavoro
 * @param {Array} categorieLavoriPrincipali - Array categorie principali
 * @param {Map} sottocategorieLavoriMap - Map sottocategorie
 */
export function populateTipoLavoroDropdown(
    categoriaId = null,
    selectedValue = null,
    tipiFiltratiPassati = null,
    tipiLavoroList = [],
    categorieLavoriPrincipali = [],
    sottocategorieLavoriMap = new Map()
) {
    const select = document.getElementById('lavoro-tipo-lavoro');
    const tipoLavoroGroup = document.getElementById('tipo-lavoro-group');
    
    if (!select || !tipoLavoroGroup) {
        syncRequiredConVisibilita(document.getElementById('lavoro-form'));
        notificaSezioneMiscelaSeVisibile();
        return;
    }

    // Senza categoria non smontare il select: un reload globale tardivo non deve
    // nascondere tipo/miscela già compilati in Crea/Modifica.
    if (!categoriaId) {
        syncRequiredConVisibilita(document.getElementById('lavoro-form'));
        notificaSezioneMiscelaSeVisibile();
        return;
    }

    const previousTipo = select.value || null;
    
    select.innerHTML = '<option value="">-- Seleziona tipo lavoro --</option>';
    
    tipoLavoroGroup.style.display = 'block';

    // Usa i tipi filtrati passati come parametro, oppure filtra dalla lista completa
    let tipiFiltrati = tipiFiltratiPassati;
    
    // FILTRO DINAMICO VENDEMMIA: Se categoria è RACCOLTA e terreno è VITE, mostra solo tipi vendemmia
    const terrenoSelect = document.getElementById('lavoro-terreno');
    const terrenoId = terrenoSelect ? terrenoSelect.value : null;
    
    console.log('[GESTIONE-LAVORI] populateTipoLavoroDropdown - categoriaId:', categoriaId, 'terrenoId:', terrenoId);
    
    // Verifica se categoria è RACCOLTA (può essere categoria principale o sottocategoria)
    const categoriaTrovata = allCategorieFlat(categorieLavoriPrincipali, sottocategorieLavoriMap).find(c => c.id === categoriaId);
    const categoriaNome = categoriaTrovata ? (categoriaTrovata.nome || '').toLowerCase() : '';
    const categoriaParent = categoriaTrovata && categoriaTrovata.parentId 
        ? categorieLavoriPrincipali.find(c => c.id === categoriaTrovata.parentId)
        : null;
    const categoriaParentNome = categoriaParent ? (categoriaParent.nome || '').toLowerCase() : '';
    
    // Verifica se è RACCOLTA: può essere categoria principale "Raccolta" o sottocategoria "Raccolta Manuale/Meccanica"
    const isRaccolta = categoriaNome.includes('raccolta') || categoriaParentNome.includes('raccolta');
    
    console.log('[GESTIONE-LAVORI] Verifica categoria RACCOLTA:', {
        categoriaId,
        categoriaNome,
        categoriaParentNome,
        isRaccolta,
        categoriaTrovata: categoriaTrovata ? categoriaTrovata.nome : 'non trovata'
    });
    
    // Verifica se terreno è VITE (carica terreno se necessario)
    let isTerrenoVite = false;
    if (terrenoId && isRaccolta) {
        try {
            // Prova a recuperare terreno da terreniList se disponibile globalmente
            let terreno = null;
            if (typeof window.lavoriState !== 'undefined' && window.lavoriState.terreniList) {
                terreno = trovaTerrenoPerId(window.lavoriState.terreniList, terrenoId);
                console.log('[GESTIONE-LAVORI] Terreno trovato in lavoriState:', terreno ? terreno.nome : 'non trovato');
            }
            
            // Se non trovato, carica direttamente dal servizio (async, ma non possiamo usare await qui)
            // Per ora, se non trovato nella lista, non filtriamo (comportamento normale)
            // Il filtro verrà applicato quando la lista terreni sarà disponibile
            if (terreno && terreno.coltura) {
                const colturaLower = terreno.coltura.toLowerCase();
                // Verifica se la coltura contiene "vite" (può essere "Vite", "Vite da Vino", "Vite da Tavola", etc.)
                if (colturaLower.includes('vite')) {
                    isTerrenoVite = true;
                    console.log('[GESTIONE-LAVORI] ✓ Terreno VITE rilevato (coltura:', terreno.coltura, '), applico filtro tipi vendemmia');
                } else {
                    console.log('[GESTIONE-LAVORI] Terreno non è VITE, coltura:', terreno.coltura);
                }
            }
        } catch (error) {
            console.warn('[GESTIONE-LAVORI] Errore verifica terreno VITE:', error);
        }
    }
    if (!tipiFiltrati) {
        // Fallback: filtra dalla lista completa (per retrocompatibilità)
        // Verifica se categoriaId è una sottocategoria o categoria principale
        const categoriaTrovata = allCategorieFlat(categorieLavoriPrincipali, sottocategorieLavoriMap).find(c => c.id === categoriaId);
        
        if (categoriaTrovata && categoriaTrovata.parentId) {
            // È una sottocategoria: cerca per sottocategoriaId O categoriaId
            // Includi anche tipi della categoria principale senza sottocategoria
            const parentId = categoriaTrovata.parentId;
            tipiFiltrati = tipiLavoroList.filter(tipo => 
                tipo.sottocategoriaId === categoriaId || 
                tipo.categoriaId === categoriaId ||
                (tipo.categoriaId === parentId && !tipo.sottocategoriaId)
            );
        } else {
            // È una categoria principale: cerca per categoriaId
            tipiFiltrati = tipiLavoroList.filter(tipo => tipo.categoriaId === categoriaId);
        }
    }
    
    // Se non ci sono tipi per questa categoria specifica, verifica se è una categoria principale
    // e cerca anche nelle sue sottocategorie
    if (tipiFiltrati.length === 0) {
        // Verifica se categoriaId è una sottocategoria
        const categoriaTrovata = allCategorieFlat(categorieLavoriPrincipali, sottocategorieLavoriMap).find(c => c.id === categoriaId);
        
        if (categoriaTrovata && categoriaTrovata.parentId) {
            // È una sottocategoria: cerca anche per categoriaId (per retrocompatibilità)
            // e include i tipi della categoria principale senza sottocategoria
            const parentId = categoriaTrovata.parentId;
            tipiFiltrati = tipiLavoroList.filter(tipo => 
                tipo.categoriaId === categoriaId || 
                tipo.sottocategoriaId === categoriaId ||
                (tipo.categoriaId === parentId && !tipo.sottocategoriaId)
            );
        } else {
            // È una categoria principale: cerca nelle sottocategorie
            const sottocat = getSottocategorieForParent(categoriaId, sottocategorieLavoriMap);
            if (sottocat && sottocat.length > 0) {
                // Cerca tipi lavoro associati alle sottocategorie
                const sottocatIds = sottocat.map(sc => sc.id);
                tipiFiltrati = tipiLavoroList.filter(tipo => 
                    sottocatIds.includes(tipo.categoriaId) || 
                    (tipo.sottocategoriaId && sottocatIds.includes(tipo.sottocategoriaId)) ||
                    (tipo.categoriaId === categoriaId && !tipo.sottocategoriaId)
                );
            }
        }
    }
    
    // Fallback: se categoria = Lavorazione del Terreno / sottocategoria = Generale,
    // aggiungi i tipi predefiniti mancanti (senza scrivere su Firestore)
    const tutteSottocategorie = allCategorieFlat([], sottocategorieLavoriMap);
    const sottocategoriaObj = tutteSottocategorie.find(sc => sc.id === categoriaId);
    if (sottocategoriaObj && (sottocategoriaObj.nome || '').toLowerCase() === 'generale') {
        const categoriaParent = categorieLavoriPrincipali.find(cat => cat.id === sottocategoriaObj.parentId);
        if (categoriaParent && (categoriaParent.nome || '').toLowerCase() === 'lavorazione del terreno') {
            const defaultTipi = ['Erpicatura', 'Fresatura', 'Vangatura', 'Ripuntatura', 'Estirpatura', 'Rullatura'];
            defaultTipi.forEach(nomeDefault => {
                const exists = tipiFiltrati.some(t => (t.nome || '').toLowerCase() === nomeDefault.toLowerCase());
                if (!exists) {
                    tipiFiltrati.push({ nome: nomeDefault });
                }
            });
        }
    }
    
    // Filtro per coltura del terreno (vendemmia solo vigneto, scuotitore/frutteto, ecc.)
    {
        let terrenoCorrente = null;
        if (terrenoId && typeof window.lavoriState !== 'undefined' && window.lavoriState.terreniList) {
            terrenoCorrente = trovaTerrenoPerId(window.lavoriState.terreniList, terrenoId);
        }
        const keepNome = selectedValue || previousTipo || null;
        tipiFiltrati = applyFiltriTipiPerColtura(tipiFiltrati, {
            isRaccolta,
            terreno: terrenoCorrente,
            keepNome
        });
        if (isRaccolta && !terrenoId) {
            console.log('[GESTIONE-LAVORI] Categoria RACCOLTA ma terreno non selezionato, mostro tipi filtrati senza terreno');
        }
    }

    tipiFiltrati = filterTipiLavoroNascondiTipiGenericiTrattamenti(
        tipiFiltrati,
        categoriaId,
        categorieLavoriPrincipali,
        sottocategorieLavoriMap
    );
    
    if (tipiFiltrati.length === 0) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = '-- Nessun tipo disponibile --';
        option.disabled = true;
        select.appendChild(option);
        syncRequiredConVisibilita(document.getElementById('lavoro-form'));
        notificaSezioneMiscelaSeVisibile();
        return;
    }

    const matchNomeInLista = (nome) => {
        const chiave = chiaveNomeTipoLavoro(nome);
        if (!chiave) return null;
        const trovato = tipiFiltrati.find((t) => chiaveNomeTipoLavoro(t && t.nome) === chiave);
        return trovato ? trovato.nome : null;
    };
    let effectiveSelectedValue = matchNomeInLista(selectedValue)
        || matchNomeInLista(previousTipo)
        || null;
    if (!effectiveSelectedValue && isCategoriaTrattamentiFitosanitari(categoriaId, categorieLavoriPrincipali, sottocategorieLavoriMap)) {
        // Predefinito catalogo, se presente nella lista filtrata; altrimenti resta il placeholder.
        effectiveSelectedValue = matchNomeInLista(DEFAULT_TIPO_LAVORO_TRATTAMENTO_GENERICO);
    }
    // Se non c'è un ripristino né un predefinito: resta sul placeholder, mai sulla prima voce.
    
    tipiFiltrati.forEach(tipo => {
        const option = document.createElement('option');
        option.value = tipo.nome; // Usa nome per retrocompatibilità con lavori esistenti
        option.textContent = tipo.nome;
        if (effectiveSelectedValue && chiaveNomeTipoLavoro(effectiveSelectedValue) === chiaveNomeTipoLavoro(tipo.nome)) {
            option.selected = true;
        }
        select.appendChild(option);
    });
    if (!effectiveSelectedValue) {
        select.value = '';
    }
    syncRequiredConVisibilita(document.getElementById('lavoro-form'));
    notificaSezioneMiscelaSeVisibile();
}

/**
 * Renderizza la lista lavori nella UI
 * @param {Array} filteredLavoriList - Lista lavori filtrati da renderizzare
 * @param {Array} terreniList - Lista terreni
 * @param {Array} caposquadraList - Lista caposquadra
 * @param {Array} squadreList - Lista squadre
 * @param {Array} trattoriList - Lista trattori
 * @param {Array} attrezziList - Lista attrezzi
 * @param {boolean} hasManodoperaModule - Se il modulo Manodopera è attivo
 * @param {boolean} hasParcoMacchineModule - Se il modulo Parco Macchine è attivo
 * @param {Function} loadProgressiLavoro - Funzione per caricare progressi lavoro
 * @param {Function} escapeHtml - Funzione per escape HTML
 * @param {Function} getStatoFormattato - Funzione per formattare stato
 * @param {Function} getStatoProgressoFormattato - Funzione per formattare stato progresso
 * @param {Function} maybeAutoStartLavoriTour - Callback per avviare tour automatico
 */
export async function renderLavori(
    filteredLavoriList,
    terreniList,
    caposquadraList,
    squadreList,
    trattoriList,
    attrezziList,
    hasManodoperaModule,
    hasParcoMacchineModule,
    loadProgressiLavoro,
    escapeHtml,
    getStatoFormattato,
    getStatoProgressoFormattato,
    maybeAutoStartLavoriTour,
    operaiList = [],
    currentTenantId = null,
    db = null,
    hasVendemmiaMeccanicaModule = false
) {
    const container = document.getElementById('lavori-container');
    const countEl = document.getElementById('lavori-count');

    let vmShortcut = (typeof window !== 'undefined' && window.__gfvVmShortcut) || null;

    function renderCalcolatoreVmLink(lavoro) {
        if (!vmShortcut || !vmShortcut.isEligible(lavoro, { hasVmModule: true })) return '';
        const href = vmShortcut.buildUrl(lavoro);
        return '<a class="btn btn-primary btn-sm" href="' + escapeHtml(href) + '" target="_blank" rel="noopener" title="Apri calcolatore compenso">🧮 Calcolatore</a>';
    }

    function getManodoperaProblemContext(lavoro) {
        const giornoKey =
            lavoro.standbyGiornoKey ||
            (lavoro.dataInizio ? toGiornoKey(lavoro.dataInizio) : toGiornoKey(new Date()));
        const slice = (lavoro.equipaggioGiorno && lavoro.equipaggioGiorno[giornoKey]) || {};
        const assentiIds = [
            ...new Set(
                [
                    lavoro.standbyOperaioId,
                    lavoro.assenzaOperaioAssenteId,
                    ...(slice.assenti || [])
                ].filter(Boolean)
            )
        ];
        const sostitutiIds = [
            ...new Set(
                [
                    lavoro.assenzaSostitutoOperaioId,
                    ...((slice.sostituzioni || []).map((s) => s.sostitutoOperaioId))
                ].filter(Boolean)
            )
        ];
        const attrezzo =
            (lavoro.attrezzoId && (attrezziList || []).find((a) => a.id === lavoro.attrezzoId)) ||
            lavoro.attrezzo ||
            null;
        const req = resolveRequiredSkillsForLavoro({
            tipoLavoroNome: lavoro.tipoLavoro,
            sottocategoriaCodice: lavoro.sottocategoriaCodice,
            categoriaCodice: lavoro.categoriaCodice,
            attrezzo,
            macchinaId: lavoro.macchinaId,
            operatoreMacchinaId: lavoro.operatoreMacchinaId
        });
        const check =
            req.equipaggioMinimo != null
                ? evaluateEquipaggioMinimo({
                    minPersone: req.equipaggioMinimo,
                    previstiIds: resolvePrevistiOperaioIds(lavoro, squadreList || [], giornoKey),
                    assentiIds,
                    sostitutiIds
                })
                : { applicabile: false, incompleto: false, attivi: 0, minPersone: null };
        const shortlistVuota =
            lavoro.stato === 'in_standby' &&
            Array.isArray(slice.shortlistCandidati) &&
            slice.shortlistCandidati.length === 0 &&
            !!slice.shortlistAggiornataIl;
        const severitaInfo = resolveLavoroManodoperaSeverita({
            stato: lavoro.stato,
            standbyCausa: lavoro.standbyCausa || null,
            sostitutiIds,
            equipaggioIncompleto: !!(check.applicabile && check.incompleto),
            shortlistVuota
        });
        return { check, severitaInfo };
    }

    function renderEquipaggioMinimoHint(lavoro) {
        if (!hasManodoperaModule) return '';
        const { check } = getManodoperaProblemContext(lavoro);
        if (!check.applicabile || !check.incompleto || check.minPersone == null) return '';
        return `<span class="equipaggio-row-warn" title="Equipaggio sotto il minimo operativo">⚠️ Equipaggio ${check.attivi}/${check.minPersone}</span>`;
    }

    function renderManodoperaSemaforo(lavoro) {
        if (!hasManodoperaModule) return { html: '', rowClass: '' };
        const { severitaInfo } = getManodoperaProblemContext(lavoro);
        const html = renderSemaforoHtml(severitaInfo, escapeHtml);
        const rowClass =
            severitaInfo.severita === 'rosso'
                ? ' gfv-row-alert--red'
                : severitaInfo.severita === 'giallo'
                    ? ' gfv-row-alert--yellow'
                    : '';
        return { html, rowClass };
    }

    if (!container || !countEl) {
        console.error('renderLavori: Container o countEl non trovati');
        return;
    }

    // --- currentTableData per Tony (domande informative sulla lista) ---
    const terreniListToUse = terreniList || [];
    const caposquadraListToUse = caposquadraList || [];
    const operaiListToUse = operaiList || [];
    const itemsForTony = filteredLavoriList.map((lav) => {
        const terreno = trovaTerrenoPerId(terreniListToUse, lav.terrenoId);
        const caposquadra = caposquadraListToUse.find(c => c.id === lav.caposquadraId);
        const operaio = operaiListToUse.find(o => o.id === lav.operaioId);
        const tipoLavoroNome = lav.tipoLavoro || lav.tipoLavoroNome || lav.categoriaLavoroNome || '-';
        const diIso = dateLikeToIsoDateString(lav.dataInizio);
        const sev = hasManodoperaModule
            ? getManodoperaProblemContext(lav).severitaInfo
            : { severita: null, motivo: null };
        return {
            id: lav.id,
            nome: lav.nome || '-',
            terreno: nomeTerrenoPerStorico(terreno, '-'),
            stato: lav.stato || '-',
            tipo: lav.clienteId ? 'conto_terzi' : 'interno',
            tipoLavoro: tipoLavoroNome,
            dataInizio: diIso || '-',
            dataInizioItaliana: diIso ? formatIsoDateToItalianLong(diIso) : '-',
            caposquadra: caposquadra ? `${(caposquadra.nome || '').trim()} ${(caposquadra.cognome || '').trim()}`.trim() || '-' : '-',
            operaio: operaio ? `${(operaio.nome || '').trim()} ${(operaio.cognome || '').trim()}`.trim() || '-' : '-',
            sospensioneCausa: lav.sospensioneCausa || lav.standbyCausa || null,
            standbyCausa: lav.standbyCausa || null,
            severitaManodopera: sev.severita || null,
            problemaManodopera: sev.motivo || null
        };
    });
    const idsTony = new Set(itemsForTony.map((i) => i.id));
    const listaCompletaTony = (typeof window !== 'undefined' && Array.isArray(window.__tonyLavoriListaCompleta))
        ? window.__tonyLavoriListaCompleta
        : [];
    listaCompletaTony.forEach((lav) => {
        if (!lav || idsTony.has(lav.id)) return;
        const stato = String(lav.stato || '').toLowerCase();
        const sospesoLike = stato.indexOf('sospeso') === 0 || stato === 'in_standby' || stato === 'rinviato';
        if (!sospesoLike) return;
        const terreno = trovaTerrenoPerId(terreniListToUse, lav.terrenoId);
        const diIso = dateLikeToIsoDateString(lav.dataInizio);
        itemsForTony.push({
            id: lav.id,
            nome: lav.nome || '-',
            terreno: nomeTerrenoPerStorico(terreno, '-'),
            stato: lav.stato || '-',
            tipo: lav.clienteId ? 'conto_terzi' : 'interno',
            tipoLavoro: lav.tipoLavoro || lav.tipoLavoroNome || lav.categoriaLavoroNome || '-',
            dataInizio: diIso || '-',
            dataInizioItaliana: diIso ? formatIsoDateToItalianLong(diIso) : '-',
            caposquadra: '-',
            operaio: '-',
            sospensioneCausa: lav.sospensioneCausa || lav.standbyCausa || null,
            standbyCausa: lav.standbyCausa || null,
            severitaManodopera: null,
            problemaManodopera: null
        });
        idsTony.add(lav.id);
    });
    const summaryParts = [];
    if (filteredLavoriList.length === 0) {
        summaryParts.push('Nessun lavoro in elenco.');
    } else {
        summaryParts.push((filteredLavoriList.length === 1 ? 'C\'è ' : 'Ci sono ') + fraseConteggio(filteredLavoriList.length, 'lavoro', 'lavori') + ' in elenco.');
        if (hasManodoperaModule) {
            const nRossi = itemsForTony.filter((i) => i.severitaManodopera === 'rosso').length;
            const nGialli = itemsForTony.filter((i) => i.severitaManodopera === 'giallo').length;
            if (nRossi) summaryParts.push(nRossi + ' allarmi rossi manodopera');
            if (nGialli) summaryParts.push(nGialli + ' attenzioni manodopera');
        }
    }
    const summaryStr = summaryParts.join(' ') + (summaryParts.length ? '.' : '');
    if (typeof window !== 'undefined') {
        if (!window.currentTableData) window.currentTableData = { pageType: 'lavori', summary: '', items: [] };
        window.currentTableData.pageType = 'lavori';
        window.currentTableData.summary = summaryStr;
        window.currentTableData.items = itemsForTony;
        if (window.Tony && typeof window.Tony.setContext === 'function') {
            const page = (window.Tony.context && window.Tony.context.page) || {};
            window.Tony.setContext('page', Object.assign({}, page, { tableDataSummary: window.currentTableData.summary, currentTableData: window.currentTableData }));
        }
        try {
            window.__tonyTableDataBuffer = window.currentTableData;
            window.dispatchEvent(new CustomEvent('table-data-ready', { detail: window.currentTableData }));
        } catch (e) {}
    }
    // --- Fine currentTableData per Tony ---

    if (filteredLavoriList.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">📋</div>
                <p>Nessun lavoro trovato</p>
                <p style="font-size: 14px; margin-top: 10px;">Clicca su "Crea Nuovo Lavoro" per iniziare</p>
            </div>
        `;
        countEl.textContent = '0 lavori';
        if (maybeAutoStartLavoriTour) maybeAutoStartLavoriTour();
        return;
    }

    // Carica dati terreno, caposquadra e operaio per ogni lavoro (terreniListToUse, caposquadraListToUse già dichiarati sopra)
    const squadreListToUse = squadreList || [];
    const trattoriListToUse = trattoriList || [];
    const attrezziListToUse = attrezziList || [];
    const listaCompletaPerRipresa = (typeof window !== 'undefined' && Array.isArray(window.__tonyLavoriListaCompleta))
        ? window.__tonyLavoriListaCompleta
        : filteredLavoriList;
    const padriConRipresa = mappaPadriConRipresa(listaCompletaPerRipresa);
    // operaiListToUse già dichiarato sopra per currentTableData

    // Debug: verifica che i terreni siano caricati
    if (terreniListToUse.length === 0) {
    }
    
    const lavoriConDettagli = filteredLavoriList.map((lavoro) => {
            const terreno = trovaTerrenoPerId(terreniListToUse, lavoro.terrenoId);
            const caposquadra = caposquadraListToUse.find(c => c.id === lavoro.caposquadraId);
            const squadra = squadreListToUse.find(s => s.caposquadraId === lavoro.caposquadraId);
            const operaio = operaiListToUse.find(o => o.id === lavoro.operaioId);
            return {
                ...lavoro,
                terreno,
                caposquadra,
                squadra,
                operaio
            };
        });

    // Progressi dal documento già in lista (niente getDoc/zone N+1 prima del primo paint).
    const lavoriConProgressi = lavoriConDettagli.map((lavoro) => {
            const lavoroConProgressi = {
                ...lavoro,
                superficieLavorata: lavoro.superficieTotaleLavorata || lavoro.superficieLavorata || 0
            };
            
            // Ricalcola sempre alla data odierna: il valore salvato può essere rimasto «in tempo».
            if (lavoroConProgressi.dataInizio && lavoroConProgressi.durataPrevista) {
                const giorniEffettivi = calcolaGiorniEffettiviLavoro(lavoroConProgressi);
                const giorniRimanenti = giorniEffettivi != null
                    ? Math.max(0, lavoroConProgressi.durataPrevista - giorniEffettivi)
                    : null;

                lavoroConProgressi.statoProgresso = calcolaStatoProgresso(
                    lavoroConProgressi,
                    lavoroConProgressi.terreno
                );

                if (giorniEffettivi != null) {
                    lavoroConProgressi.giorniEffettivi = giorniEffettivi;
                    lavoroConProgressi.giorniRimanenti = giorniRimanenti;
                }
            }
            
            return lavoroConProgressi;
        });

    // Applica filtro stato progresso se presente (dopo il calcolo)
    const progressoFilter = document.getElementById('filter-progresso')?.value || '';
    let lavoriFiltratiPerProgresso = lavoriConProgressi;
    if (progressoFilter) {
        // Include lavori senza statoProgresso (N/A), altrimenti i nuovi (es. ripresa) spariscono con filtri attivi
        lavoriFiltratiPerProgresso = lavoriConProgressi.filter(
            (l) => !l.statoProgresso || l.statoProgresso === progressoFilter
        );
    }
    
    // Separa lavori in attesa di approvazione dagli altri
    const lavoriInAttesa = lavoriFiltratiPerProgresso.filter(l => l.stato === 'completato_da_approvare');
    const altriLavori = lavoriFiltratiPerProgresso.filter(l => l.stato !== 'completato_da_approvare');

    let html = '';

    // Sezione lavori in attesa di approvazione
    if (lavoriInAttesa.length > 0) {
        html += `
            <div style="background: #fff3cd; padding: 20px; border-radius: 12px; margin-bottom: 30px; border-left: 5px solid #ffc107;" data-tour-section="lavori-approvazione">
                <h2 style="color: #856404; margin-bottom: 15px; font-size: 20px;">
                    ⏳ Lavori in attesa di approvazione (${lavoriInAttesa.length})
                </h2>
                <table class="lavori-table">
                    <thead>
                        <tr>
                            <th>Nome</th>
                            <th>Terreno</th>
                            ${hasManodoperaModule ? '<th>Caposquadra</th>' : ''}
                            <th>Progressi Tracciati</th>
                            <th>Azioni</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        lavoriInAttesa.forEach(lavoro => {
            const terrenoNome = nomeTerrenoPerStorico(lavoro.terreno, CELLA_VUOTA);
            
            // Determina responsabile: caposquadra (lavoro squadra) o operaio autonomo
            let responsabileHtml = CELLA_VUOTA;
            if (lavoro.caposquadra) {
                // Lavoro di squadra: mostra caposquadra con icona e colore blu
                const caposquadraNome = `${lavoro.caposquadra.nome || ''} ${lavoro.caposquadra.cognome || ''}`.trim() || CELLA_VUOTA;
                responsabileHtml = `<span class="caposquadra-name" style="color: #1976D2; font-weight: 500;">👥 ${escapeHtml(caposquadraNome)}</span>`;
            } else if (lavoro.operaio) {
                // Lavoro autonomo: mostra operaio con icona normale
                const operaioNome = `${lavoro.operaio.nome || ''} ${lavoro.operaio.cognome || ''}`.trim() || CELLA_VUOTA;
                responsabileHtml = `👤 ${escapeHtml(operaioNome)}`;
            }
            
            const progressoListaAttesa = calcolaProgressoSuperficieLavoro(lavoro, lavoro.terreno?.superficie || 0);
            const superficieTotale = progressoListaAttesa.superficieObiettivo;
            const superficieLavorata = progressoListaAttesa.superficieLavorata;
            const percentualeTracciata = lavoro.percentualeCompletamentoTracciata || progressoListaAttesa.percentuale;
            
            // Applica stile conto terzi se presente clienteId
            const isContoTerzi = !!lavoro.clienteId;
            const rowClass = isContoTerzi ? 'lavoro-conto-terzi' : '';
            const rowStyle = isContoTerzi ? '' : 'background: #fffbf0;';
            
            html += `
                <tr class="${rowClass}" style="${rowStyle}">
                    <td><strong>${escapeHtml(lavoro.nome || CELLA_VUOTA)}</strong></td>
                    <td>${escapeHtml(terrenoNome)}</td>
                    ${hasManodoperaModule ? `<td>${responsabileHtml}</td>` : ''}
                    <td>
                        <div class="progress-bar-inline">
                            <div class="progress-fill-inline" style="width: ${Math.min(percentualeTracciata, 100)}%; background: #ffc107;">
                                ${testoPercentualeIt(percentualeTracciata)}
                            </div>
                        </div>
                        <div class="progress-text">Superficie tracciata: ${testoPercentualeIt(percentualeTracciata)}</div>
                    </td>
                    <td>
                        <div class="action-buttons">
                            <button class="btn btn-primary btn-sm" onclick="approvaLavoro('${lavoro.id}')">
                                ✅ Approva
                            </button>
                            <button class="btn btn-danger btn-sm" onclick="rifiutaLavoro('${lavoro.id}')">
                                ❌ Rifiuta
                            </button>
                            <button class="btn btn-info btn-sm" onclick="openDettaglioModal('${lavoro.id}')">
                                👁️ Dettagli
                            </button>
                            ${renderCalcolatoreVmLink(lavoro)}
                        </div>
                    </td>
                </tr>
            `;
        });

        html += `
                    </tbody>
                </table>
            </div>
        `;
    }

    // Tabella lavori normali
    html += `
        <table class="lavori-table">
            <thead>
                <tr>
                    <th>Nome</th>
                    <th>Terreno</th>
                    ${hasManodoperaModule ? '<th>Caposquadra</th>' : ''}
                    <th>Data Inizio</th>
                    <th>Durata</th>
                    <th>Progressi</th>
                    <th>Rispetto ai tempi</th>
                    <th>Stato</th>
                    <th>Azioni</th>
                </tr>
            </thead>
            <tbody>
    `;

    altriLavori.forEach(lavoro => {
        const terrenoNome = nomeTerrenoPerStorico(lavoro.terreno, CELLA_VUOTA);
        
        // Determina responsabile: caposquadra (lavoro squadra) o operaio autonomo
        let responsabileHtml = CELLA_VUOTA;
        if (lavoro.caposquadra) {
            // Lavoro di squadra: mostra caposquadra con icona e colore blu
            const caposquadraNome = `${lavoro.caposquadra.nome || ''} ${lavoro.caposquadra.cognome || ''}`.trim() || CELLA_VUOTA;
            responsabileHtml = `<span class="caposquadra-name" style="color: #1976D2; font-weight: 500;">👥 ${escapeHtml(caposquadraNome)}</span>`;
        } else if (lavoro.operaio) {
            // Lavoro autonomo: mostra operaio con icona normale
            const operaioNome = `${lavoro.operaio.nome || ''} ${lavoro.operaio.cognome || ''}`.trim() || CELLA_VUOTA;
            responsabileHtml = `👤 ${escapeHtml(operaioNome)}`;
        }
        
        const dataInizioFormatted = lavoro.dataInizio
            ? formatDateLikeToItalianLongLocal(lavoro.dataInizio)
            : CELLA_VUOTA;
        const durata = lavoro.durataPrevista ? fraseConteggio(lavoro.durataPrevista, 'giorno', 'giorni') : CELLA_VUOTA;
        const semaforo = renderManodoperaSemaforo(lavoro);
        const statoBadge = `${semaforo.html}<span class="badge badge-${lavoro.stato || 'assegnato'}">${getStatoFormattato(lavoro.stato, lavoro.sospensioneCausa)}</span>${renderEquipaggioMinimoHint(lavoro)}`;
        
        // Calcola progressi
        const progressoLista = calcolaProgressoSuperficieLavoro(lavoro, lavoro.terreno?.superficie || 0);
        const superficieTotale = progressoLista.superficieObiettivo;
        const superficieLavorata = progressoLista.superficieLavorata;
        const senzaZone = lavoroCompletatoSenzaZone(lavoro);
        let percentuale = lavoro.ripresaDaLavoroId
            ? progressoLista.percentuale
            : (lavoro.percentualeCompletamento || 0);
        
        if (!lavoro.ripresaDaLavoroId && !senzaZone && (lavoro.stato === 'completato' || lavoro.stato === 'completato_da_approvare') && (!percentuale || percentuale === 0)) {
            percentuale = 100;
        } else if (!lavoro.ripresaDaLavoroId && !percentuale && superficieTotale > 0) {
            // Calcola percentuale da superficie lavorata / superficie totale
            percentuale = Math.round((superficieLavorata / superficieTotale) * 100);
        } else if (!lavoro.ripresaDaLavoroId && !percentuale && superficieLavorata > 0) {
            // Se abbiamo superficie lavorata ma non superficie totale, mostra almeno la superficie lavorata
            percentuale = 0; // Non possiamo calcolare la percentuale senza superficie totale
        }
        
        // Mostra barra di progresso se abbiamo dati, altrimenti mostra messaggio
        const testoEttariRiga = testoProgressoEttariLista(lavoro, lavoro.terreno?.superficie || 0);
        const progressBar = senzaZone ? `
            <div class="progress-text">${ETICHETTA_COMPLETATO_SENZA_ZONE}</div>
        ` : lavoro.ripresaDaLavoroId && testoEttariRiga ? `
            <div class="progress-bar-inline">
                <div class="progress-fill-inline" style="width: ${Math.min(percentuale, 100)}%">${testoPercentualeIt(percentuale)}</div>
            </div>
            <div class="progress-text">${testoEttariRiga}</div>
        ` : superficieTotale > 0 ? `
            <div class="progress-bar-inline">
                <div class="progress-fill-inline" style="width: ${Math.min(percentuale, 100)}%">${testoPercentualeIt(percentuale)}</div>
            </div>
            <div class="progress-text">${testoEttariNumeroIt(superficieLavorata)} / ${testoEttariIt(superficieTotale)}</div>
        ` : superficieLavorata > 0 ? `
            <div class="progress-text" style="color: #666;">Superficie lavorata: ${testoEttariIt(superficieLavorata)}</div>
        ` : '<div class="progress-text" style="color: #999;">Nessun progresso</div>';

        // Badge stato progresso
        let statoProgressoBadge = '';
        if (lavoro.statoProgresso && lavoro.durataPrevista && lavoro.dataInizio) {
            const testoGiorni = testoGiorniPrevistiLavoro(lavoro.giorniEffettivi, lavoro.durataPrevista);
            statoProgressoBadge = `
                <span class="badge badge-progresso-${lavoro.statoProgresso}" style="display: inline-block; margin-bottom: 5px;">
                    ${getStatoProgressoFormattato(lavoro.statoProgresso, { statoLavoro: lavoro.stato })}
                </span>
                ${testoGiorni ? `<div style="font-size: 11px; color: #666; margin-top: 3px;">${testoGiorni}</div>` : ''}
            `;
        } else {
            statoProgressoBadge = `<span style="color: #999; font-size: 12px;">${CELLA_VUOTA}</span>`;
        }

        // Info macchine (solo se modulo Parco Macchine attivo)
        let macchineInfo = '';
        if (hasParcoMacchineModule && (lavoro.macchinaId || lavoro.attrezzoId)) {
            const macchineParts = [];
            if (lavoro.macchinaId) {
                const trattore = trattoriListToUse.find(t => t.id === lavoro.macchinaId);
                if (trattore) {
                    macchineParts.push(`🚜 ${trattore.nome || 'Trattore'}`);
                }
            }
            if (lavoro.attrezzoId) {
                const attrezzo = attrezziListToUse.find(a => a.id === lavoro.attrezzoId);
                if (attrezzo) {
                    macchineParts.push(`⚙️ ${attrezzo.nome || 'Attrezzo'}`);
                }
            }
            if (macchineParts.length > 0) {
                macchineInfo = `<div style="font-size: 11px; color: #666; margin-top: 3px;">${macchineParts.join(' + ')}</div>`;
            }
        }

        // Verifica se è lavoro conto terzi
        const isContoTerzi = !!lavoro.clienteId;
        const contoTerziBadge = isContoTerzi ? '<span class="badge" style="background: #1976D2; color: white; margin-left: 5px; font-size: 10px;">💼 Conto Terzi</span>' : '';
        
        html += `
            <tr id="lavoro-row-${lavoro.id}" class="${isContoTerzi ? 'lavoro-conto-terzi' : ''}${semaforo.rowClass}" data-lavoro-id="${lavoro.id}">
                <td><strong>${escapeHtml(lavoro.nome || CELLA_VUOTA)}</strong>${contoTerziBadge}${macchineInfo}</td>
                <td>${escapeHtml(terrenoNome)}</td>
                ${hasManodoperaModule ? `<td>${responsabileHtml}</td>` : ''}
                <td>${dataInizioFormatted}</td>
                <td>${durata}</td>
                <td class="progress-cell">${progressBar}</td>
                <td style="min-width: 120px;">${statoProgressoBadge}</td>
                <td>${statoBadge}</td>
                <td>
                    <div class="action-buttons">
                        ${(() => {
                            const solaLettura = isLavoroSolaLettura(lavoro, lavoro.terreno);
                            if (solaLettura) {
                                return `<button class="btn btn-info btn-sm" onclick="openDettaglioModal('${lavoro.id}')">👁️ Dettagli</button>${htmlAzioniRegistro(true, '')}`;
                            }
                            return `
                        <button class="btn btn-info btn-sm" onclick="openDettaglioModal('${lavoro.id}')">👁️ Dettagli</button>
                        ${renderCalcolatoreVmLink(lavoro)}
                        <button class="btn btn-info btn-sm" onclick="openModificaModal('${lavoro.id}')">✏️ Modifica</button>
                        ${lavoro.stato !== 'completato' && lavoro.stato !== 'annullato' && lavoro.stato !== 'completato_da_approvare' && lavoro.stato !== 'sospeso' && lavoro.stato !== 'in_standby' ? `<button type="button" class="btn btn-success btn-sm" onclick="completaLavoro('${lavoro.id}')" title="Segna il lavoro come completato">✅ Completa</button>` : ''}
                        ${isLavoroStatoSospendibile(lavoro.stato) ? `<button type="button" class="btn btn-secondary btn-sm" onclick="openSospendiRinviaModal('${lavoro.id}', 'sospendi')" title="Ferma il lavoro per guasto o altro motivo. Non è un'assenza del personale.">⏳ Sospendi</button><button type="button" class="btn btn-secondary btn-sm" onclick="openSospendiRinviaModal('${lavoro.id}', 'rinvia')" title="Rimanda il lavoro a un altro giorno, per esempio per la pioggia.">🌧️ Rinvia</button>` : ''}
                        ${hasManodoperaModule && lavoro.stato === 'in_standby' ? `<button type="button" class="btn btn-success btn-sm" onclick="openSostitutoAssenzaModal('${lavoro.id}')" title="Scegli sostituto dalla shortlist">👤 Assegna sostituto</button><button type="button" class="btn btn-primary btn-sm" onclick="openStandbyAssenzaModal('${lavoro.id}')" title="Ripristina senza sostituto">▶️ Ripristina</button>` : ''}
                        ${hasManodoperaModule && lavoro.stato !== 'completato' && lavoro.stato !== 'annullato' && lavoro.stato !== 'sospeso' && lavoro.stato !== 'in_standby' ? `<button type="button" class="btn btn-warning btn-sm" onclick="openStandbyAssenzaModal('${lavoro.id}')" title="Assenza operaio: sospendi il lavoro per assenza">⏸️ Sospendi per assenza</button>` : ''}
                        ${lavoro.stato === 'sospeso' && !padriConRipresa.has(String(lavoro.id)) ? `<button type="button" class="btn btn-primary btn-sm" onclick="creaLavoroRipresa('${lavoro.id}')" title="Nuovo lavoro collegato per completare dopo la sospensione">🔁 Crea ripresa</button>` : ''}
                        <button class="btn btn-danger btn-sm" onclick="openEliminaModal('${lavoro.id}')">🗑️ Elimina</button>`;
                        })()}
                    </div>
                </td>
            </tr>
        `;
    });

    html += `
            </tbody>
        </table>
    `;

    container.innerHTML = html;
    countEl.textContent = `${filteredLavoriList.length} lavor${filteredLavoriList.length !== 1 ? 'i' : 'o'}`;
    if (maybeAutoStartLavoriTour) maybeAutoStartLavoriTour();

    if (hasVendemmiaMeccanicaModule && typeof window !== 'undefined' && window.__gfvVmShortcut == null) {
        try {
            const [lavoroVmUtils, pianoUtils] = await Promise.all([
                import('../../../modules/vendemmia-meccanica/services/lavoro-vm-utils.js'),
                import('../../../modules/vendemmia-meccanica/services/piano-stagione-utils.js')
            ]);
            window.__gfvVmShortcut = {
                isEligible: lavoroVmUtils.isLavoroEligibleForCalcolatoreShortcut,
                buildUrl: (lavoro) => pianoUtils.buildCalcolatoreVmUrlFromLavoro(lavoro, {
                    basePath: pianoUtils.CALCOLATORE_VM_ADMIN_BASE
                })
            };
        } catch (err) {
            window.__gfvVmShortcut = false;
            console.warn('[GESTIONE-LAVORI] Modulo VM shortcut non disponibile:', err.message);
        }
    }
}

/**
 * Popola dropdown attrezzi compatibili con trattore selezionato
 * @param {string} trattoreId - ID trattore selezionato
 * @param {Array} trattoriList - Lista trattori
 * @param {Array} attrezziList - Lista attrezzi
 * @param {Function} getNomeCategoria - Funzione per ottenere nome categoria
 * @param {string|null} [selectedAttrezzoId] - Attrezzo già assegnato al lavoro (sempre incluso)
 */
export function populateAttrezziDropdown(trattoreId, trattoriList, attrezziList, getNomeCategoria, selectedAttrezzoId) {
    const select = document.getElementById('lavoro-attrezzo');
    const attrezzoGroup = document.getElementById('attrezzo-group');
    
    if (!select || !attrezzoGroup) {
        return;
    }

    if (selectedAttrezzoId === undefined) {
        selectedAttrezzoId = select.value || null;
    }
    
    select.innerHTML = '<option value="">-- Nessun attrezzo --</option>';
    
    if (!trattoreId) {
        attrezzoGroup.style.display = 'none';
        return;
    }
    
    if (!trattoriList || trattoriList.length === 0) {
        attrezzoGroup.style.display = 'none';
        return;
    }
    
    const trattore = trattoriList.find(t => String(t.id) === String(trattoreId));
    if (!trattore) {
        if (selectedAttrezzoId) {
            attrezzoGroup.style.display = 'block';
            ensureMacchinaOptionInSelect(select, selectedAttrezzoId, attrezziList, 'Attrezzo assegnato');
            select.value = String(selectedAttrezzoId);
        } else {
            attrezzoGroup.style.display = 'none';
        }
        return;
    }

    // Sempre visibile con trattore valido (anche senza CV in anagrafica): altrimenti l’utente/Tony non può scegliere l’attrezzo.
    attrezzoGroup.style.display = 'block';
    
    if (!attrezziList || attrezziList.length === 0) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = '-- Caricamento attrezzi... --';
        option.disabled = true;
        select.appendChild(option);
        return;
    }
    
    let attrezziCompatibili = filterAttrezziDropdownCompatibili(trattore, attrezziList);
    if (selectedAttrezzoId) {
        const assigned = attrezziList.find((a) => String(a.id) === String(selectedAttrezzoId));
        if (assigned && !attrezziCompatibili.some((a) => String(a.id) === String(selectedAttrezzoId))) {
            attrezziCompatibili = [assigned, ...attrezziCompatibili];
        }
    }

    if (attrezziCompatibili.length === 0) {
        if (selectedAttrezzoId) {
            ensureMacchinaOptionInSelect(select, selectedAttrezzoId, attrezziList, 'Attrezzo assegnato');
            select.value = String(selectedAttrezzoId);
            return;
        }
        const option = document.createElement('option');
        option.value = '';
        option.textContent = '-- Nessun attrezzo compatibile --';
        option.disabled = true;
        select.appendChild(option);
        return;
    }
    
    attrezziCompatibili.forEach(attrezzo => {
        const option = document.createElement('option');
        option.value = attrezzo.id;
        const nome = attrezzo.nome || 'Attrezzo senza nome';
        const categoriaRef = attrezzo.categoriaId || attrezzo.categoriaFunzione;
        const categoriaNome = getNomeCategoria ? getNomeCategoria(categoriaRef) : 'Senza categoria';
        const cvMin = attrezzo.cavalliMinimiRichiesti ? ` (min ${attrezzo.cavalliMinimiRichiesti} CV)` : '';
        const isCurrentAttrezzo = selectedAttrezzoId && String(attrezzo.id) === String(selectedAttrezzoId);
        const selAttrezzo = macchinaSelezionabile(attrezzo, {
            contesto: 'nuovo-lavoro',
            giaAssegnataAlLavoro: !!isCurrentAttrezzo
        });
        // B6: in uso selezionabile, etichetta «— in uso»
        option.textContent = etichettaOpzioneMezzo(
            `${nome} - ${categoriaNome}${cvMin}${suffissoMacchinaNonSelezionabile(selAttrezzo)}`,
            attrezzo,
            (typeof window !== 'undefined' && window.lavoriState && window.lavoriState.lavoriList) || null
        );
        option.disabled = !isCurrentAttrezzo && !selAttrezzo.ok;
        select.appendChild(option);
    });

    if (selectedAttrezzoId) {
        ensureMacchinaOptionInSelect(select, selectedAttrezzoId, attrezziList, 'Attrezzo assegnato');
        select.value = String(selectedAttrezzoId);
    }
}

/**
 * Avviso sotto tendina trattore/attrezzo in Gestione lavori (B6).
 */
export function refreshAvvisoMezzoInUsoLavoro(tipoMezzo, mezzoId, macchineList = [], ctx = {}) {
    const selectId = tipoMezzo === 'attrezzo' ? 'lavoro-attrezzo' : 'lavoro-trattore';
    const select = typeof document !== 'undefined' ? document.getElementById(selectId) : null;
    const macchina = (macchineList || []).find((x) => String(x.id) === String(mezzoId || ''));
    const lavoriInCorso = ctx.lavori || ((typeof window !== 'undefined' && window.lavoriState && window.lavoriState.lavoriList) || []);
    const silenzioso = !mezzoId || mezzoGiaDellEntitaInModifica(mezzoId, ctx);
    const inUso = !silenzioso && isMezzoInUso(macchina, lavoriInCorso);
    const utilizzo = inUso ? trovaUtilizzoMezzo(mezzoId, ctx) : null;
    const previsto = (!silenzioso && !inUso)
        ? (typeof trovaLavoroPrevistoMezzo === 'function' ? trovaLavoroPrevistoMezzo(mezzoId, {
            ...ctx,
            giorno: ctx.giorno || (typeof document !== 'undefined' && document.getElementById('lavoro-data-inizio') && document.getElementById('lavoro-data-inizio').value) || ''
        }) : null)
        : null;
    aggiornaAvvisoSottoTendina(select, macchina, {
        utilizzo,
        previsto,
        tipoMezzo,
        silenzioso: silenzioso || (!inUso && !previsto),
        lavoriInCorso,
        avvisoId: `${selectId}-in-uso-avviso`
    });
}

/**
 * Conferma salvataggio lavoro se mezzo in uso altrove.
 * @returns {boolean}
 */
export function confermaMezziInUsoAlSalvataggioLavoro({
    macchinaId,
    attrezzoId,
    macchineList = [],
    ctx = {},
    confirmFn
} = {}) {
    const list = macchineList || [];
    const check = (id, tipoMezzo) => {
        if (!id) return true;
        if (mezzoGiaDellEntitaInModifica(id, ctx)) return true;
        const macchina = list.find((x) => String(x.id) === String(id));
        return confermaSalvataggioMezzoInUso(macchina, {
            tipoMezzo,
            confirmFn,
            lavoriInCorso: ctx.lavori || []
        });
    };
    if (!check(macchinaId, 'trattore')) return false;
    if (!check(attrezzoId, 'attrezzo')) return false;
    return true;
}

/**
 * Applica trattore, attrezzo e operatore macchina al form lavoro (modifica / ripresa).
 * @param {Object} lavoro
 * @param {Array} trattoriList
 * @param {Array} attrezziList
 * @param {Function} getNomeCategoria
 * @param {Array} [operaiList]
 */
export function applyMacchineToLavoroForm(lavoro, trattoriList, attrezziList, getNomeCategoria, operaiList = []) {
    if (!lavoro) return;
    const trattoreSelect = document.getElementById('lavoro-trattore');
    const attrezzoSelect = document.getElementById('lavoro-attrezzo');
    const trattoreToccato = trattoreSelect?.dataset.userTouched === '1';
    const attrezzoToccato = attrezzoSelect?.dataset.userTouched === '1';
    const macchinaId = trattoreToccato
        ? (trattoreSelect.dataset.gfvUserValue || trattoreSelect.value || null)
        : (lavoro.macchinaId || null);
    const attrezzoId = attrezzoToccato
        ? (attrezzoSelect.dataset.gfvUserValue || attrezzoSelect.value || null)
        : (lavoro.attrezzoId || null);
    const operatoreMacchinaId = lavoro.operatoreMacchinaId || null;

    if (!trattoreToccato) {
        populateTrattoriDropdown(trattoriList, macchinaId);
    }

    const attrezzoGroup = document.getElementById('attrezzo-group');
    if (!attrezzoToccato) {
        if (macchinaId) {
            populateAttrezziDropdown(macchinaId, trattoriList, attrezziList, getNomeCategoria, attrezzoId);
            if (attrezzoGroup) attrezzoGroup.style.display = 'block';
        } else if (attrezzoGroup) {
            attrezzoGroup.style.display = 'none';
        }
    }

    const operatoreSelect = document.getElementById('lavoro-operatore-macchina');
    const operatoreToccato = operatoreSelect?.dataset.userTouched === '1';
    if (!operatoreToccato) {
        populateOperatoreMacchinaDropdown(operaiList);
    }

    if (!operatoreToccato && operatoreMacchinaId && operatoreSelect) {
        operatoreSelect.value = operatoreMacchinaId;
    }
}

/**
 * Popola dropdown operatore macchina
 * @param {Array} operaiList - Lista operai
 */
export function populateOperatoreMacchinaDropdown(operaiList) {
    const select = document.getElementById('lavoro-operatore-macchina');
    const operatoreGroup = document.getElementById('operatore-macchina-group');
    
    if (!select || !operatoreGroup) return;
    
    // Mostra solo se trattore o attrezzo selezionato
    const trattoreId = document.getElementById('lavoro-trattore')?.value;
    const attrezzoId = document.getElementById('lavoro-attrezzo')?.value;
    
    if (!trattoreId && !attrezzoId) {
        operatoreGroup.style.display = 'none';
        select.innerHTML = '<option value="">-- Nessun operatore --</option>';
        // Rimuovi suggerimento se presente
        const suggerimento = operatoreGroup.querySelector('.suggerimento-operatore');
        if (suggerimento) suggerimento.remove();
        return;
    }
    
    operatoreGroup.style.display = 'block';
    
    // Ottieni operaio responsabile del lavoro (se presente)
    const tipoAssegnazione = document.querySelector('input[name="tipo-assegnazione"]:checked')?.value;
    const operaioResponsabileId = tipoAssegnazione === 'autonomo' 
        ? document.getElementById('lavoro-operaio')?.value 
        : null;
    
    select.innerHTML = '<option value="">-- Usa operaio responsabile --</option>';
    
    // Mostra tutti gli operai attivi, evidenziando quello responsabile
    operaiList.forEach(operaio => {
        const option = document.createElement('option');
        option.value = operaio.id;
        const nomeCompleto = `${operaio.nome || ''} ${operaio.cognome || ''}`.trim() || operaio.email || 'Operaio senza nome';
        
        if (operaio.id === operaioResponsabileId) {
            option.textContent = `${nomeCompleto} (responsabile lavoro)`;
            option.style.fontWeight = 'bold';
        } else {
            option.textContent = nomeCompleto;
        }
        
        select.appendChild(option);
    });
    
    // Rimuovi suggerimento precedente se presente
    const suggerimentoPrecedente = operatoreGroup.querySelector('.suggerimento-operatore');
    if (suggerimentoPrecedente) {
        suggerimentoPrecedente.remove();
    }
    
    // Se c'è un operaio responsabile, mostra suggerimento
    if (operaioResponsabileId) {
        const operaioResponsabile = operaiList.find(o => o.id === operaioResponsabileId);
        if (operaioResponsabile) {
            const nomeOp = `${operaioResponsabile.nome || ''} ${operaioResponsabile.cognome || ''}`.trim() || operaioResponsabile.email;
            const suggerimentoDiv = document.createElement('div');
            suggerimentoDiv.className = 'suggerimento-operatore';
            suggerimentoDiv.style.cssText = 'margin-top: 5px; padding: 8px; background: #e7f3ff; border-left: 3px solid #2196F3; border-radius: 4px; font-size: 12px; color: #1976D2;';
            suggerimentoDiv.innerHTML = `💡 <strong>Suggerimento:</strong> L'operaio responsabile "<strong>${nomeOp}</strong>" sarà usato come operatore macchina se non ne selezioni uno specifico.`;
            operatoreGroup.appendChild(suggerimentoDiv);
        }
    }
}

// Flag per evitare chiamate multiple simultanee
let isLoadingOverview = false;

/**
 * Voce «Miscela prevista» nel dettaglio lavoro. Vuota se non c'è anteprima.
 * @param {Object} lavoro
 * @param {Function} escapeHtml
 * @returns {string}
 */
export function htmlMiscelaPrevistaDettaglio(lavoro, escapeHtml, terreno) {
    const miscela = lavoro && lavoro.miscelaPrevista;
    const html = htmlRiepilogoMiscela(miscelaConQuantitaComeScarico(miscela, {
        lavoro,
        terreno: terreno || (lavoro && lavoro.terreno) || null,
        movimenti: (lavoro && lavoro.movimentiLavoro) || []
    }));
    if (!html) return '';
    return `<div style="margin-top: 20px;"><strong>Miscela prevista</strong>${html}</div>`;
}

/**
 * Carica dettaglio overview di un lavoro
 * @param {string} lavoroId - ID lavoro
 * @param {Array} lavoriList - Lista lavori
 * @param {Array} terreniList - Lista terreni
 * @param {Array} caposquadraList - Lista caposquadra
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Function} loadProgressiLavoro - Funzione per caricare progressi lavoro
 * @param {Function} escapeHtml - Funzione per escape HTML
 * @param {Function} getStatoFormattato - Funzione per formattare stato
 * @param {boolean} [hasVendemmiaMeccanicaModule=false]
 */
export async function loadDettaglioOverview(
    lavoroId,
    lavoriList,
    terreniList,
    caposquadraList,
    currentTenantId,
    db,
    loadProgressiLavoro,
    escapeHtml,
    getStatoFormattato,
    hasVendemmiaMeccanicaModule = false
) {
    const container = document.getElementById('dettaglio-overview-content');
    if (!container) {
        console.error('loadDettaglioOverview: Container non trovato');
        return;
    }
    
    // Evita chiamate multiple simultanee
    if (isLoadingOverview) {
        return;
    }
    
    isLoadingOverview = true;
    
    // Pulisci completamente il container per evitare duplicazioni
    // Rimuovi tutti i figli prima di aggiungere nuovo contenuto
    while (container.firstChild) {
        container.removeChild(container.firstChild);
    }
    container.innerHTML = '<div class="loading">Caricamento dettagli...</div>';

    try {
        const { collection, getDocs, doc, getDoc } = await import('../../services/firebase-service.js');
        
        const lavoro = lavoriList.find(l => l.id === lavoroId);
        if (!lavoro) {
            container.innerHTML = '<div class="empty-state">Lavoro non trovato</div>';
            return;
        }

        const terreno = trovaTerrenoPerId(terreniList, lavoro.terrenoId);
        const caposquadra = caposquadraList.find(c => c.id === lavoro.caposquadraId);
        const progressi = loadProgressiLavoro ? await loadProgressiLavoro(lavoroId, currentTenantId, db) : { superficieLavorata: 0 };
        
        // Carica ore e raggruppa per operaio
        const oreRef = collection(db, 'tenants', currentTenantId, 'lavori', lavoroId, 'oreOperai');
        const oreSnapshot = await getDocs(oreRef);
        let totaleOreValidate = 0;
        let totaleOreDaValidare = 0;
        let totaleOreRifiutate = 0;
        let orePerOperaio = {};
        
        oreSnapshot.forEach(oraDoc => {
            const oraData = oraDoc.data();
            const oreNette = oraData.oreNette || 0;
            const operaioId = oraData.operaioId;
            
            if (oraData.stato === 'validate') {
                totaleOreValidate += oreNette;
            } else if (oraData.stato === 'da_validare') {
                totaleOreDaValidare += oreNette;
            } else if (oraData.stato === 'rifiutate') {
                totaleOreRifiutate += oreNette;
            }
            
            // Raggruppa per operaio
            if (operaioId) {
                if (!orePerOperaio[operaioId]) {
                    orePerOperaio[operaioId] = { validate: 0, daValidare: 0, rifiutate: 0 };
                }
                
                if (oraData.stato === 'validate') {
                    orePerOperaio[operaioId].validate += oreNette;
                } else if (oraData.stato === 'da_validare') {
                    orePerOperaio[operaioId].daValidare += oreNette;
                } else if (oraData.stato === 'rifiutate') {
                    orePerOperaio[operaioId].rifiutate += oreNette;
                }
            }
        });
        
        // Carica nomi operai
        const operaiMap = {};
        for (const operaioId of Object.keys(orePerOperaio)) {
            try {
                const operaioDoc = await getDoc(doc(db, 'users', operaioId));
                if (operaioDoc.exists()) {
                    const operaioData = operaioDoc.data();
                    operaiMap[operaioId] = `${operaioData.nome || ''} ${operaioData.cognome || ''}`.trim() || operaioData.email || '—';
                }
            } catch (error) {
                console.error('Errore caricamento operaio:', error);
                operaiMap[operaioId] = '—';
            }
        }

        const progressoDettaglio = calcolaProgressoSuperficieLavoro(
            { ...lavoro, superficieTotaleLavorata: progressi.superficieLavorata || lavoro.superficieTotaleLavorata || 0 },
            terreno?.superficie || 0
        );
        const superficieTotale = progressoDettaglio.superficieObiettivo;
        const superficieLavorata = progressoDettaglio.superficieLavorata;
        const percentuale = progressoDettaglio.percentuale;

        let calcolatoreVmHtml = '';
        if (hasVendemmiaMeccanicaModule) {
            try {
                const [lavoroVmUtils, pianoUtils] = await Promise.all([
                    import('../../../modules/vendemmia-meccanica/services/lavoro-vm-utils.js'),
                    import('../../../modules/vendemmia-meccanica/services/piano-stagione-utils.js')
                ]);
                if (lavoroVmUtils.isLavoroEligibleForCalcolatoreShortcut(lavoro, { hasVmModule: true })) {
                    const href = pianoUtils.buildCalcolatoreVmUrlFromLavoro(lavoro, {
                        basePath: pianoUtils.CALCOLATORE_VM_ADMIN_BASE
                    });
                    calcolatoreVmHtml = '<div style="margin-top:16px;"><a class="btn btn-primary btn-sm" href="' + escapeHtml(href) + '" target="_blank" rel="noopener">🧮 Apri calcolatore compenso</a></div>';
                }
            } catch (err) {
                console.warn('[GESTIONE-LAVORI] Link calcolatore VM:', err.message);
            }
        }

        container.innerHTML = `
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 20px; margin-bottom: 20px;">
                <div class="ore-stat-card">
                    <div class="ore-stat-value">${testoEttariNumeroIt(superficieLavorata)} / ${testoEttariIt(superficieTotale)}</div>
                    <div class="ore-stat-label">Superficie Lavorata</div>
                </div>
                <div class="ore-stat-card">
                    <div class="ore-stat-value">${testoPercentualeIt(percentuale)}</div>
                    <div class="ore-stat-label">Percentuale Completamento</div>
                </div>
                <div class="ore-stat-card">
                    <div class="ore-stat-value">${formattaOreMinuti(totaleOreValidate)}</div>
                    <div class="ore-stat-label">Ore Validate</div>
                </div>
                <div class="ore-stat-card">
                    <div class="ore-stat-value">${formattaOreMinuti(totaleOreDaValidare)}</div>
                    <div class="ore-stat-label">Ore da Validare</div>
                </div>
            </div>
            
            <div style="margin-bottom: 20px;">
                <h4 style="margin-bottom: 10px;">Progressi</h4>
                <div class="progress-bar-inline" style="height: 30px;">
                    <div class="progress-fill-inline" style="width: ${Math.min(percentuale, 100)}%; height: 30px; font-size: 14px;">${testoPercentualeIt(percentuale)}</div>
                </div>
            </div>
            
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px;">
                <div>
                    <strong>Terreno:</strong> ${nomeTerrenoPerStorico(terreno, CELLA_VUOTA)}
                </div>
                <div>
                    <strong>Caposquadra:</strong> ${caposquadra ? `${caposquadra.nome || ''} ${caposquadra.cognome || ''}`.trim() : CELLA_VUOTA}
                </div>
                <div>
                    <strong>Data Inizio:</strong> ${lavoro.dataInizio ? formatDateLikeToItalianLongLocal(lavoro.dataInizio) : CELLA_VUOTA}
                </div>
                <div>
                    <strong>Durata Prevista:</strong> ${fraseConteggio(lavoro.durataPrevista || 0, 'giorno', 'giorni')}
                </div>
                <div>
                    <strong>Stato:</strong> <span class="badge badge-${lavoro.stato || 'assegnato'}">${getStatoFormattato(lavoro.stato, lavoro.sospensioneCausa)}</span>
                </div>
            </div>
            
            ${pulisciNoteDaIdTecnici(lavoro.note) ? `<div style="margin-top: 20px; white-space: pre-line;"><strong>Note:</strong><br>${escapeHtml(pulisciNoteDaIdTecnici(lavoro.note))}</div>` : ''}
            ${htmlMiscelaPrevistaDettaglio(lavoro, escapeHtml, terreno)}
            ${lavoro.prodottiUsatiTesto ? `<div style="margin-top: 20px;"><strong>Prodotti usati:</strong><br>${escapeHtml(lavoro.prodottiUsatiTesto)}</div>` : ''}
            ${calcolatoreVmHtml}
            
            <div style="margin-top: 30px;">
                <h4 style="margin-bottom: 15px;">Ore per Operaio</h4>
                ${Object.keys(orePerOperaio).length > 0 ? `
                    <div style="display: grid; gap: 10px;">
                        ${Object.keys(orePerOperaio).map(operaioId => {
                            const ore = orePerOperaio[operaioId];
                            const nomeOperaio = operaiMap[operaioId] || CELLA_VUOTA;
                            return `
                                <div style="padding: 15px; background: #f8f9fa; border-radius: 8px;">
                                    <strong>${escapeHtml(nomeOperaio)}</strong>
                                    <div style="margin-top: 10px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;">
                                        <div><span style="color: #2E8B57;">✅ ${formattaOreMinuti(ore.validate)}</span> validate</div>
                                        <div><span style="color: #ffc107;">⏳ ${formattaOreMinuti(ore.daValidare)}</span> da validare</div>
                                        <div><span style="color: #dc3545;">❌ ${formattaOreMinuti(ore.rifiutate)}</span> rifiutate</div>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                ` : `
                    <div style="padding: 20px; text-align: center; color: #999; background: #f8f9fa; border-radius: 8px;">
                        Nessuna ora registrata per questo lavoro
                    </div>
                `}
            </div>
        `;
        
        // Assicurati che il container contenga solo il contenuto appena generato
        // Rimuovi eventuali elementi residui
        const currentContent = container.innerHTML;
        container.innerHTML = '';
        container.innerHTML = currentContent;
        
        // Reset flag dopo il caricamento completato
        isLoadingOverview = false;
    } catch (error) {
        console.error('Errore caricamento dettaglio:', error);
        const container = document.getElementById('dettaglio-overview-content');
        if (container) {
            container.innerHTML = '<div class="empty-state">Errore caricamento dettagli</div>';
        }
        // Reset flag anche in caso di errore
        isLoadingOverview = false;
    }
}

/**
 * Carica dettaglio ore di un lavoro
 * @param {string} lavoroId - ID lavoro
 * @param {Array} lavoriList - Lista lavori
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Function} escapeHtml - Funzione per escape HTML
 */
export async function loadDettaglioOre(
    lavoroId,
    lavoriList,
    currentTenantId,
    db,
    escapeHtml
) {
    const container = document.getElementById('dettaglio-ore-content');
    if (!container) {
        console.error('loadDettaglioOre: Container non trovato');
        return;
    }
    
    container.innerHTML = '<div class="loading">Caricamento statistiche ore...</div>';

    try {
        const { collection, getDocs, doc, getDoc } = await import('../../services/firebase-service.js');
        
        const lavoro = lavoriList.find(l => l.id === lavoroId);
        if (!lavoro) {
            container.innerHTML = '<div class="empty-state">Lavoro non trovato</div>';
            return;
        }

        // Carica ore
        const oreRef = collection(db, 'tenants', currentTenantId, 'lavori', lavoroId, 'oreOperai');
        const oreSnapshot = await getDocs(oreRef);
        
        let oreList = [];
        let totaleValidate = 0;
        let totaleDaValidare = 0;
        let totaleRifiutate = 0;
        let orePerOperaio = {};

        oreSnapshot.forEach(oraDoc => {
            const oraData = oraDoc.data();
            oreList.push({ id: oraDoc.id, ...oraData });
            
            const oreNette = oraData.oreNette || 0;
            const operaioId = oraData.operaioId;
            
            if (oraData.stato === 'validate') {
                totaleValidate += oreNette;
            } else if (oraData.stato === 'da_validare') {
                totaleDaValidare += oreNette;
            } else if (oraData.stato === 'rifiutate') {
                totaleRifiutate += oreNette;
            }
            
            if (!orePerOperaio[operaioId]) {
                orePerOperaio[operaioId] = { validate: 0, daValidare: 0, rifiutate: 0 };
            }
            
            if (oraData.stato === 'validate') {
                orePerOperaio[operaioId].validate += oreNette;
            } else if (oraData.stato === 'da_validare') {
                orePerOperaio[operaioId].daValidare += oreNette;
            } else if (oraData.stato === 'rifiutate') {
                orePerOperaio[operaioId].rifiutate += oreNette;
            }
        });

        // Carica nomi operai
        const operaiMap = {};
        for (const operaioId of Object.keys(orePerOperaio)) {
            try {
                const operaioDoc = await getDoc(doc(db, 'users', operaioId));
                if (operaioDoc.exists()) {
                    const operaioData = operaioDoc.data();
                    operaiMap[operaioId] = `${operaioData.nome || ''} ${operaioData.cognome || ''}`.trim() || operaioData.email || '—';
                }
            } catch (error) {
                console.error('Errore caricamento operaio:', error);
                operaiMap[operaioId] = '—';
            }
        }

        container.innerHTML = `
            <div class="ore-stats-grid">
                <div class="ore-stat-card">
                    <div class="ore-stat-value">${formattaOreMinuti(totaleValidate)}</div>
                    <div class="ore-stat-label">Ore Validate</div>
                </div>
                <div class="ore-stat-card">
                    <div class="ore-stat-value">${formattaOreMinuti(totaleDaValidare)}</div>
                    <div class="ore-stat-label">Ore da Validare</div>
                </div>
                <div class="ore-stat-card">
                    <div class="ore-stat-value">${formattaOreMinuti(totaleRifiutate)}</div>
                    <div class="ore-stat-label">Ore Rifiutate</div>
                </div>
            </div>
            
            <h4 style="margin-bottom: 15px;">Ore per Operaio</h4>
            <div style="display: grid; gap: 10px;">
                ${Object.keys(orePerOperaio).map(operaioId => {
                    const ore = orePerOperaio[operaioId];
                    const nomeOperaio = operaiMap[operaioId] || CELLA_VUOTA;
                    return `
                        <div style="padding: 15px; background: #f8f9fa; border-radius: 8px;">
                            <strong>${escapeHtml(nomeOperaio)}</strong>
                            <div style="margin-top: 10px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;">
                                <div><span style="color: #2E8B57;">✅ ${formattaOreMinuti(ore.validate)}</span> validate</div>
                                <div><span style="color: #ffc107;">⏳ ${formattaOreMinuti(ore.daValidare)}</span> da validare</div>
                                <div><span style="color: #dc3545;">❌ ${formattaOreMinuti(ore.rifiutate)}</span> rifiutate</div>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    } catch (error) {
        console.error('Errore caricamento statistiche ore:', error);
        const container = document.getElementById('dettaglio-ore-content');
        if (container) {
            container.innerHTML = '<div class="empty-state">Errore caricamento statistiche ore</div>';
        }
    }
}


/**
 * Pagina Statistiche vigneto.
 * L'HTML in views/ resta la struttura; qui c'è il comportamento.
 * Gli import dinamici via resolvePath restano relativi all'URL della pagina.
 * @module modules/vigneto/js/vigneto-statistiche-page
 */

import { showAlert } from '../../../core/js/gfv-page-utils.js';
import { formatEuroIt, formatDecimaleIt } from '../../../shared/js/formato-quantita.js';
import { resolveAuthUser, loginPageUrl } from '../../../core/js/simulator-standalone-page.js';
import { resolveEffectiveModules } from '../../../core/utils/module-access-resolver.js';
import { richiediModulo } from '../../../core/js/module-page-guard.js';
import {
    chartColorsForItems,
    readReportChartColors,
    seriesColorAt
} from '../../report/js/report-chart-colors.js';
import { listMacchineSenzaTariffaIds } from '../../report/services/report-economici-aggregate.js';
import { hrefMacchineSenzaTariffa } from '../../report/services/report-macchine-shared.js';
import { resolvePath } from '../../../core/js/gfv-path.js';
import { bindReportPeriodo } from '../../report/js/report-periodo-binder.js';
import { periodoIsoDaStato } from '../../../core/js/statistiche-periodo.js';
import {
    isPeriodoSolare,
    chiaveCachePeriodo,
    serieMensilePeriodo
} from '../../../shared/js/statistiche-impianti-periodo.js';

const HREF_GESTIONE_MACCHINE = resolvePath('../../../core/admin/gestione-macchine-standalone.html');

function reportPalette() {
    return readReportChartColors();
}

function renderMacchineIncomplete(voci) {
    const el = document.getElementById('macchine-incomplete-links');
    if (!el) return;
    const ids = listMacchineSenzaTariffaIds(voci || []);
    if (!ids.length) {
        el.style.display = 'none';
        el.innerHTML = '';
        return;
    }
    const href = hrefMacchineSenzaTariffa(ids, HREF_GESTIONE_MACCHINE);
    el.style.display = 'block';
    el.innerHTML = `Costi macchine incompleti: ${ids.length} mezzi senza tariffa oraria — <a href="${href}">Parco Macchine</a>`;
}

function hexWithAlpha(hex, alpha) {
    const raw = String(hex || '').replace('#', '');
    if (raw.length !== 6) return hex;
    const r = parseInt(raw.slice(0, 2), 16);
    const g = parseInt(raw.slice(2, 4), 16);
    const b = parseInt(raw.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

try {
    await window.GFVStandaloneReady;
} catch (err) {
    console.error('[vigneto-statistiche] Bootstrap failed:', err);
    throw err;
}

const { getAuthInstance, getDb, onAuthStateChanged, getDoc, doc } = await import('../../../core/services/firebase-service.js');
const { getCurrentTenantId, getCurrentTenant, initializeTenantService } = await import('../../../core/services/tenant-service.js');

const auth = getAuthInstance();
const db = getDb();
initializeTenantService();

let currentUser = null;
let currentTenantId = null;
let uid = null;
let currentVignetoId = null;
let periodoBinder = null;
let charts = {}; // Oggetto per memorizzare i grafici
let debounceTimer = null; // Timer per debounce filtri
const CACHE_TTL = 5 * 60 * 1000; // 5 minuti in millisecondi
const CACHE_PREFIX = 'vigneto_stats_'; // Prefisso per chiavi cache
/** @type {string} SW_CACHE_BUILD_ID (GFV_BUILD) — invalida costi cache dopo deploy */
let cacheBuildId = '';

async function ensureCacheBuildId() {
    if (cacheBuildId) return cacheBuildId;
    try {
        const reg = await navigator.serviceWorker?.ready;
        const worker = reg && (reg.active || reg.waiting || reg.installing);
        if (!worker) return cacheBuildId;
        cacheBuildId = await new Promise((resolve) => {
            const channel = new MessageChannel();
            const timer = window.setTimeout(() => resolve(''), 800);
            channel.port1.onmessage = (event) => {
                window.clearTimeout(timer);
                resolve((event.data && event.data.buildId) || '');
            };
            try {
                worker.postMessage({ type: 'GFV_GET_BUILD' }, [channel.port2]);
            } catch (_) {
                window.clearTimeout(timer);
                resolve('');
            }
        });
    } catch (_) {
        cacheBuildId = '';
    }
    return cacheBuildId;
}

function statoPeriodo() {
    return periodoBinder
        ? periodoBinder.readStato()
        : { modo: 'agrarian', anno: null, da: '', a: '' };
}

periodoBinder = bindReportPeriodo({
    pageId: 'statistiche',
    els: {
        selMode: document.getElementById('filter-modo-periodo'),
        selYear: document.getElementById('filter-anno-moduli'),
        groupYear: document.getElementById('group-year'),
        groupFrom: document.getElementById('group-from'),
        groupTo: document.getElementById('group-to'),
        dateFrom: document.getElementById('date-from'),
        dateTo: document.getElementById('date-to'),
        periodLabel: document.getElementById('period-label')
    },
    getAuthIds: () => ({ tenantId: currentTenantId, uid }),
    onPeriodChange: () => debouncedLoadCharts(),
    formatLabel: (b) => b.label
});

// Verifica autenticazione
onAuthStateChanged(auth, async (user) => {
    if (!user) user = await resolveAuthUser(auth);
    if (user) {
        currentUser = user;
        try {
            const userDoc = await getDoc(doc(db, 'users', user.uid));
            if (userDoc.exists()) {
                const userData = userDoc.data();
                
                // Verifica permessi (solo Manager o Amministratore)
                const ruoli = userData.ruoli || [];
                const isManager = ruoli.some(r => {
                    const roleLower = r.toLowerCase();
                    return roleLower.includes('manager') || roleLower.includes('amministratore');
                });

                if (!isManager) {
                    showAlert('Non hai i permessi per accedere a questa pagina', 'error');
                    setTimeout(() => {
                        window.location.href = '../../../core/dashboard-standalone.html';
                    }, 2000);
                    return;
                }

                // Verifica accesso modulo vigneto
                let tenantId = getCurrentTenantId();
                
                if (!tenantId && userData.tenantId) {
                    tenantId = userData.tenantId;
                }
                
                if (!tenantId) {
                    for (let i = 0; i < 10; i++) {
                        await new Promise(resolve => setTimeout(resolve, 100));
                        tenantId = getCurrentTenantId();
                        if (tenantId) break;
                    }
                }
                
                currentTenantId = tenantId;
                
                if (tenantId) {
                    const tenant = await getCurrentTenant();
                    
                    if (!tenant) {
                        showAlert('Errore: tenant non trovato', 'error');
                        setTimeout(() => {
                            window.location.href = '../../../core/dashboard-standalone.html';
                        }, 2000);
                        return;
                    }
                    
                    if (!richiediModulo(tenant, 'vigneto')) return;
                    const modules = resolveEffectiveModules(tenant);
                } else {
                    showAlert('Nessun tenant disponibile', 'error');
                    setTimeout(() => {
                        window.location.href = '../../../core/dashboard-standalone.html';
                    }, 2000);
                    return;
                }

                // Inizializza filtri
                await initFilters();
                uid = user.uid;
                periodoBinder.applyStorageAfterAuth();

                // Carica grafici iniziali
                await loadCharts();
                
                // Esponi funzione invalidazione cache globalmente
                window.invalidateVignetoStatsCache = invalidateCache;
                
                // Invalida cache quando la pagina diventa visibile (dati potrebbero essere cambiati)
                document.addEventListener('visibilitychange', () => {
                    if (!document.hidden) {
                        // Invalida cache quando si torna alla pagina (dati potrebbero essere cambiati)
                        // Nota: potremmo anche usare un timestamp più intelligente, ma per ora invalidiamo
                        invalidateCache();
                    }
                });
            } else {
                window.location.href = await loginPageUrl('../../../core/auth/login-standalone.html');
            }
        } catch (error) {
            showAlert('Errore caricamento dati: ' + error.message, 'error');
        }
    } else {
        window.location.href = await loginPageUrl('../../../core/auth/login-standalone.html');
    }
});

// Inizializza filtri
async function initFilters() {
    try {
        // Popola dropdown vigneti
        const { getAllVigneti } = await import('../services/vigneti-service.js');
        const vigneti = await getAllVigneti();
        
        const vignetoSelect = document.getElementById('filtro-vigneto');
        vignetoSelect.innerHTML = '<option value="">Tutti i vigneti</option>';
        
        vigneti.forEach(vigneto => {
            const option = document.createElement('option');
            option.value = vigneto.id;
            option.textContent = vigneto.varieta || 'Vigneto';
            vignetoSelect.appendChild(option);
        });

        vignetoSelect.addEventListener('change', (e) => {
            currentVignetoId = e.target.value || null;
            debouncedLoadCharts();
        });
    } catch (error) {
        showAlert('Errore caricamento filtri: ' + error.message, 'error');
    }
}

// Funzione debounce per filtri
function debouncedLoadCharts() {
    if (debounceTimer) {
        clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(() => {
        loadCharts();
    }, 400); // 400ms di attesa dopo ultimo cambio
}

// Funzioni per gestione cache
function getCacheKey(vignetoId, dataType) {
    const build = cacheBuildId || 'nobuild';
    return `${CACHE_PREFIX}${build}_${vignetoId || 'all'}_${chiaveCachePeriodo(statoPeriodo())}_${dataType}`;
}

function getCachedData(key) {
    try {
        const cached = sessionStorage.getItem(key);
        if (!cached) return null;
        
        const { data, timestamp } = JSON.parse(cached);
        const now = Date.now();
        
        // Verifica se la cache è ancora valida
        if (now - timestamp > CACHE_TTL) {
            sessionStorage.removeItem(key);
            return null;
        }
        
        return data;
    } catch (error) {
        return null;
    }
}

function setCachedData(key, data) {
    try {
        const cacheEntry = {
            data: data,
            timestamp: Date.now()
        };
        sessionStorage.setItem(key, JSON.stringify(cacheEntry));
    } catch (error) {
        // Se sessionStorage è pieno, ignora (non critico)
    }
}

function invalidateCache() {
    try {
        const keys = Object.keys(sessionStorage);
        keys.forEach(key => {
            if (key.startsWith(CACHE_PREFIX)) {
                sessionStorage.removeItem(key);
            }
        });
    } catch (error) {
        // Ignora errori
    }
}

// Carica tutti i grafici con cache e loading progressivo
async function loadCharts() {
    try {
        // Mostra loading iniziale
        showLoadingState();
        await ensureCacheBuildId();
        
        const { 
            getStatisticheVigneto,
            getStatisticheVignetoPeriodo,
            getProduzioneTemporale,
            getQualitaUva,
            getQualitaUvaPeriodo,
            getCostiTemporale
        } = await import('../services/vigneto-statistiche-service.js');

        const stato = statoPeriodo();
        const periodo = periodoIsoDaStato(stato);
        const solare = isPeriodoSolare(stato);
        
        // Genera chiavi cache
        const cacheKeyStats = getCacheKey(currentVignetoId, 'stats');
        const cacheKeyProduzione = getCacheKey(currentVignetoId, 'produzione');
        const cacheKeyQualita = getCacheKey(currentVignetoId, 'qualita');
        const cacheKeyCosti = getCacheKey(currentVignetoId, 'costi');
        
        // Prova a recuperare dalla cache
        let stats = getCachedData(cacheKeyStats);
        let produzioneTemporale = getCachedData(cacheKeyProduzione);
        let qualitaUva = getCachedData(cacheKeyQualita);
        let costiTemporale = getCachedData(cacheKeyCosti);
        
        // Carica dati mancanti in parallelo
        const promises = [];
        
        if (!stats) {
            const richiestaStats = solare
                ? getStatisticheVigneto(currentVignetoId, stato.anno)
                : getStatisticheVignetoPeriodo(currentVignetoId, periodo);
            promises.push(
                richiestaStats
                    .then(data => {
                        stats = data;
                        setCachedData(cacheKeyStats, data);
                        return 'stats';
                    })
                    .catch(err => {
                        throw err;
                    })
            );
        }
        
        if (!produzioneTemporale) {
            promises.push(
                getProduzioneTemporale(currentVignetoId, 3)
                    .then(data => {
                        produzioneTemporale = data;
                        setCachedData(cacheKeyProduzione, data);
                        return 'produzione';
                    })
                    .catch(err => {
                        throw err;
                    })
            );
        }
        
        if (!qualitaUva) {
            const richiestaQualita = solare
                ? getQualitaUva(currentVignetoId, stato.anno)
                : getQualitaUvaPeriodo(currentVignetoId, periodo);
            promises.push(
                richiestaQualita
                    .then(data => {
                        qualitaUva = data;
                        setCachedData(cacheKeyQualita, data);
                        return 'qualita';
                    })
                    .catch(err => {
                        throw err;
                    })
            );
        }
        
        if (!costiTemporale) {
            promises.push(
                getCostiTemporale(currentVignetoId, 3)
                    .then(data => {
                        costiTemporale = data;
                        setCachedData(cacheKeyCosti, data);
                        return 'costi';
                    })
                    .catch(err => {
                        throw err;
                    })
            );
        }
        
        // Attendi caricamento dati mancanti
        if (promises.length > 0) {
            await Promise.all(promises);
        }
        
        // Aggiorna grafici progressivamente (mostra quelli pronti subito)
        try {
            if (produzioneTemporale) {
                updateChartProduzioneTempo(produzioneTemporale);
            }
        } catch (err) {
            // Ignora errori di rendering grafici
        }
        
        try {
            if (stats) {
                updateChartResaVarieta(stats.resaPerVarieta);
                updateChartProduzioneMensile(serieMensilePeriodo(stats.produzionePerMese, periodo));
                updateChartSpeseCategoria(stats);
                updateChartSpeseMensili(serieMensilePeriodo(stats.spesePerMese, periodo));
            }
        } catch (err) {
            // Ignora errori di rendering grafici
        }
        
        try {
            if (qualitaUva) {
                updateChartGradazione(qualitaUva);
                updateChartAcidita(qualitaUva);
                updateChartPH(qualitaUva);
            }
        } catch (err) {
            // Ignora errori di rendering grafici
        }
        
        try {
            if (costiTemporale) {
                updateChartCostiTempo(costiTemporale);
                renderMacchineIncomplete(costiTemporale.vociMacchineIncomplete || []);
            }
        } catch (err) {
            // Ignora errori di rendering grafici
        }
        
    } catch (error) {
        showAlert('Errore caricamento grafici: ' + error.message, 'error');
    }
}

// Mostra stato di loading
function showLoadingState() {
    const chartCards = document.querySelectorAll('.chart-card');
    chartCards.forEach(card => {
        const container = card.querySelector('.chart-container');
        if (container && !container.querySelector('canvas')) {
            container.innerHTML = '<div class="loading">Caricamento...</div>';
        }
    });
}

// Funzioni helper per gestire canvas - VERSIONE SEMPLIFICATA E SICURA
function ensureCanvas(chartId, icon, message) {
    // Mapping diretto chartId -> posizione nell'HTML (basato sull'ordine dei chart-card)
    const chartOrder = [
        'chart-produzione-tempo',
        'chart-resa-varieta', 
        'chart-produzione-mensile',
        'chart-gradazione',
        'chart-acidita',
        'chart-ph',
        'chart-costi-tempo',
        'chart-spese-categoria',
        'chart-spese-mensili'
    ];
    
    const index = chartOrder.indexOf(chartId);
    if (index < 0) {
        return null;
    }
    
    // Trova il container usando l'indice (metodo affidabile)
    const chartCards = document.querySelectorAll('.chart-card');
    if (index >= chartCards.length) {
        return null;
    }
    
    const card = chartCards[index];
    const container = card.querySelector('.chart-container');
    
    if (!container) {
        return null;
    }
    
    // Distruggi grafico esistente se presente
    const existingChartKey = Object.keys(charts).find(key => {
        const chart = charts[key];
        return chart && chart.canvas && chart.canvas.id === chartId;
    });
    
    if (existingChartKey && charts[existingChartKey]) {
        try {
            charts[existingChartKey].destroy();
        } catch (e) {
            // Ignora errori di distruzione
        }
        delete charts[existingChartKey];
    }
    
    // Verifica se esiste già un canvas con questo ID
    let canvas = document.getElementById(chartId);
    
    // Se il canvas esiste ma non è nel container corretto, rimuovilo
    if (canvas && !container.contains(canvas)) {
        canvas.remove();
        canvas = null;
    }
    
    // Se il container contiene empty-state o loading, puliscilo
    if (container.innerHTML.includes('empty-state') || 
        container.innerHTML.includes('loading') ||
        container.innerHTML.includes('Caricamento')) {
        container.innerHTML = '';
    }
    
    // Crea canvas se non esiste
    if (!canvas || canvas.tagName !== 'CANVAS') {
        container.innerHTML = `<canvas id="${chartId}"></canvas>`;
        canvas = document.getElementById(chartId);
        if (!canvas) {
            return null;
        }
    }
    
    return canvas;
}

// Funzioni per aggiornare i grafici
function updateChartProduzioneTempo(data) {
    // Distruggi grafico esistente PRIMA di cercare il canvas
    if (charts.produzioneTempo) {
        try {
            charts.produzioneTempo.destroy();
        } catch (e) {
            // Ignora errori
        }
        charts.produzioneTempo = null;
    }
    
    const canvas = ensureCanvas('chart-produzione-tempo', '📊', 'Nessun dato disponibile');
    if (!canvas) {
        return;
    }
    
    if (!data || data.anni.length === 0 || (data.produzione && data.produzione.every(v => v === 0))) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📊</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    const ctx = canvas.getContext('2d');
    
    
    charts.produzioneTempo = new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.anni.map(a => a.toString()),
            datasets: [{
                label: 'Produzione (Qli)',
                data: data.produzione,
                borderColor: '#6A1B9A',
                backgroundColor: 'rgba(106, 27, 154, 0.1)',
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return formatDecimaleIt(value, 0) + ' Qli';
                        }
                    }
                }
            }
        }
    });
}

function updateChartResaVarieta(data) {
    // Distruggi grafico esistente PRIMA
    if (charts.resaVarieta) {
        try {
            charts.resaVarieta.destroy();
        } catch (e) {
            // Ignora errori
        }
        charts.resaVarieta = null;
    }
    
    const canvas = ensureCanvas('chart-resa-varieta', '🍇', 'Nessun dato disponibile');
    if (!canvas) {
        return;
    }
    
    if (!data || typeof data !== 'object') {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🍇</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    const ctx = canvas.getContext('2d');
    
    const varieta = Object.keys(data);
    if (varieta.length === 0) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🍇</div><p>Nessun dato disponibile</p></div>';
        charts.resaVarieta = null;
        return;
    }
    
    
    const palette = reportPalette();
    charts.resaVarieta = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: varieta,
            datasets: [{
                label: 'Resa (q.li/ha)',
                data: varieta.map(v => data[v].resaQliHa || 0),
                backgroundColor: chartColorsForItems(varieta, palette),
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return formatDecimaleIt(value, 1) + ' q.li/ha';
                        }
                    }
                }
            }
        }
    });
}

function updateChartProduzioneMensile(serie) {
    // Distruggi grafico esistente PRIMA
    if (charts.produzioneMensile) {
        try {
            charts.produzioneMensile.destroy();
        } catch (e) {
            // Ignora errori
        }
        charts.produzioneMensile = null;
    }
    
    const canvas = ensureCanvas('chart-produzione-mensile', '📅', 'Nessun dato disponibile');
    if (!canvas) return;
    
    const mesi = (serie && serie.labels) || [];
    const datiMensili = (serie && serie.valori) || [];
    
    if (datiMensili.every(v => v === 0)) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📅</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    const ctx = canvas.getContext('2d');
    
    const palette = reportPalette();
    charts.produzioneMensile = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: mesi,
            datasets: [{
                label: 'Produzione (Qli)',
                data: datiMensili,
                backgroundColor: chartColorsForItems(mesi, palette),
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return formatDecimaleIt(value, 0) + ' Qli';
                        }
                    }
                }
            }
        }
    });
}

function updateChartGradazione(data) {
    // Distruggi grafico esistente PRIMA
    if (charts.gradazione) {
        try {
            charts.gradazione.destroy();
        } catch (e) {
            // Ignora errori
        }
        charts.gradazione = null;
    }
    
    const canvas = ensureCanvas('chart-gradazione', '🍷', 'Nessun dato disponibile');
    if (!canvas) return;
    
    if (!data || typeof data !== 'object') {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🍷</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    const varieta = Object.keys(data).filter(v => data[v] && data[v].gradazioneMedia !== null);
    if (varieta.length === 0) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🍷</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    const ctx = canvas.getContext('2d');
    
    charts.gradazione = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: varieta,
            datasets: [{
                label: 'Gradazione (°Brix)',
                data: varieta.map(v => data[v].gradazioneMedia),
                backgroundColor: '#9C27B0',
                borderColor: '#7B1FA2',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    ticks: {
                        callback: function(value) {
                            return formatDecimaleIt(value, 1) + ' °Brix';
                        }
                    }
                }
            }
        }
    });
}

function updateChartAcidita(data) {
    // Distruggi grafico esistente PRIMA
    if (charts.acidita) {
        try {
            charts.acidita.destroy();
        } catch (e) {
            // Ignora errori
        }
        charts.acidita = null;
    }
    
    const canvas = ensureCanvas('chart-acidita', '🧪', 'Nessun dato disponibile');
    if (!canvas) return;
    
    if (!data || typeof data !== 'object') {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🧪</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    const varieta = Object.keys(data).filter(v => data[v] && data[v].aciditaMedia !== null);
    if (varieta.length === 0) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🧪</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    const ctx = canvas.getContext('2d');
    
    charts.acidita = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: varieta,
            datasets: [{
                label: 'Acidità (g/L)',
                data: varieta.map(v => data[v].aciditaMedia),
                backgroundColor: '#E91E63',
                borderColor: '#C2185B',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    ticks: {
                        callback: function(value) {
                            return formatDecimaleIt(value, 2) + ' g/L';
                        }
                    }
                }
            }
        }
    });
}

function updateChartPH(data) {
    // Distruggi grafico esistente PRIMA
    if (charts.ph) {
        try {
            charts.ph.destroy();
        } catch (e) {
            // Ignora errori
        }
        charts.ph = null;
    }
    
    const canvas = ensureCanvas('chart-ph', '⚗️', 'Nessun dato disponibile');
    if (!canvas) return;
    
    if (!data || typeof data !== 'object') {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">⚗️</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    const varieta = Object.keys(data).filter(v => data[v] && data[v].pHMedio !== null);
    if (varieta.length === 0) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">⚗️</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    const ctx = canvas.getContext('2d');
    
    charts.ph = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: varieta,
            datasets: [{
                label: 'pH',
                data: varieta.map(v => data[v].pHMedio),
                backgroundColor: '#00BCD4',
                borderColor: '#0097A7',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    ticks: {
                        callback: function(value) {
                            return formatDecimaleIt(value, 2);
                        }
                    }
                }
            }
        }
    });
}

function updateChartCostiTempo(data) {
    // Distruggi grafico esistente PRIMA
    if (charts.costiTempo) {
        try {
            charts.costiTempo.destroy();
        } catch (e) {
            // Ignora errori
        }
        charts.costiTempo = null;
    }
    
    const canvas = ensureCanvas('chart-costi-tempo', '💰', 'Nessun dato disponibile');
    if (!canvas) {
        return;
    }
    
    if (!data || !data.anni || data.anni.length === 0) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">💰</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    const ctx = canvas.getContext('2d');
    
    // Verifica se ci sono dati non zero in qualsiasi categoria
    const hasData = (data.totale && data.totale.some(v => v > 0)) ||
                   (data.manodopera && data.manodopera.some(v => v > 0)) ||
                   (data.macchine && data.macchine.some(v => v > 0)) ||
                   (data.prodotti && data.prodotti.some(v => v > 0)) ||
                   (data.cantina && data.cantina.some(v => v > 0)) ||
                   (data.altro && data.altro.some(v => v > 0));
    
    if (!hasData) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">💰</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    try {
        const palette = reportPalette();
        // Allineati a Economici: mano/mac/prod (+ series per Cantina; Altri = grigio)
        const c0 = palette.mano;
        const c1 = palette.mac;
        const c2 = palette.prod;
        const c3 = seriesColorAt(3, palette);
        const cAltri = palette.altri;
        const chartConfig = {
            type: 'line',
            data: {
                labels: data.anni.map(a => a.toString()),
                datasets: [
                    {
                        label: 'Manodopera',
                        data: data.manodopera,
                    borderColor: c0,
                    backgroundColor: hexWithAlpha(c0, 0.1),
                    tension: 0.4,
                    fill: false
                },
                {
                    label: 'Macchine',
                    data: data.macchine,
                    borderColor: c1,
                    backgroundColor: hexWithAlpha(c1, 0.1),
                    tension: 0.4,
                    fill: false
                },
                {
                    label: 'Prodotti',
                    data: data.prodotti,
                    borderColor: c2,
                    backgroundColor: hexWithAlpha(c2, 0.1),
                    tension: 0.4,
                    fill: false
                },
                {
                    label: 'Cantina',
                    data: data.cantina,
                    borderColor: c3,
                    backgroundColor: hexWithAlpha(c3, 0.1),
                    tension: 0.4,
                    fill: false
                },
                {
                    label: 'Altri',
                    data: data.altro,
                    borderColor: cAltri,
                    backgroundColor: hexWithAlpha(cAltri, 0.1),
                    tension: 0.4,
                    fill: false
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return '€' + formatDecimaleIt(value, 0);
                        }
                    }
                }
            }
        }
    };
    
    charts.costiTempo = new Chart(ctx, chartConfig);
    } catch (error) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">💰</div><p>Errore nel caricamento del grafico</p></div>';
    }
}

function updateChartSpeseCategoria(stats) {
    // Distruggi grafico esistente PRIMA
    if (charts.speseCategoria) {
        try {
            charts.speseCategoria.destroy();
        } catch (e) {
            // Ignora errori
        }
        charts.speseCategoria = null;
    }
    
    const canvas = ensureCanvas('chart-spese-categoria', '💳', 'Nessun dato disponibile');
    if (!canvas) return;
    
    if (!stats || typeof stats !== 'object') {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">💳</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    const ctx = canvas.getContext('2d');
    
    // Calcola spese totali per categoria (dall'anno corrente)
    // Nota: per ora usiamo solo spese vendemmia, in futuro possiamo estendere
    const speseVendemmia = stats.speseVendemmiaAnno || 0;
    
    if (speseVendemmia === 0) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">💳</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    const palette = reportPalette();
    const labels = ['Spese Vendemmia'];
    charts.speseCategoria = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: [speseVendemmia],
                backgroundColor: chartColorsForItems(labels, palette),
                borderColor: '#fff',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'bottom'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return context.label + ': €' + formatEuroIt(context.parsed);
                        }
                    }
                }
            }
        }
    });
}

function updateChartSpeseMensili(serie) {
    // Distruggi grafico esistente PRIMA
    if (charts.speseMensili) {
        try {
            charts.speseMensili.destroy();
        } catch (e) {
            // Ignora errori
        }
        charts.speseMensili = null;
    }
    
    const canvas = ensureCanvas('chart-spese-mensili', '📊', 'Nessun dato disponibile');
    if (!canvas) return;
    
    if (!serie || !Array.isArray(serie.labels)) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📊</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    const mesi = serie.labels;
    const datiMensili = serie.valori || [];
    
    if (datiMensili.every(v => v === 0)) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📊</div><p>Nessun dato disponibile</p></div>';
        return;
    }
    
    const ctx = canvas.getContext('2d');
    
    charts.speseMensili = new Chart(ctx, {
        type: 'line',
        data: {
            labels: mesi,
            datasets: [{
                label: 'Spese Vendemmia (€)',
                data: datiMensili,
                borderColor: '#6A1B9A',
                backgroundColor: 'rgba(106, 27, 154, 0.1)',
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return '€' + formatDecimaleIt(value, 0);
                        }
                    }
                }
            }
        }
    });
}

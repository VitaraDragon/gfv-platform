/**
 * Pagina Statistiche frutteto.
 * L'HTML in views/ resta la struttura; qui c'è il comportamento.
 * Gli import dinamici via resolvePath restano relativi all'URL della pagina.
 * @module modules/frutteto/js/frutteto-statistiche-page
 */

import { showAlert } from '../../../core/js/gfv-page-utils.js';
import { formatEuroIt, formatDecimaleIt } from '../../../shared/js/formato-quantita.js';
import { resolveEffectiveModules } from '../../../core/utils/module-access-resolver.js';
import { richiediModulo } from '../../../core/js/module-page-guard.js';
import { resolveAuthUser, loginPageUrl } from '../../../core/js/simulator-standalone-page.js';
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
    console.error('[frutteto-statistiche] Bootstrap failed:', err);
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
let currentFruttetoId = null;
let periodoBinder = null;
let charts = {};
let debounceTimer = null;
const CACHE_TTL = 5 * 60 * 1000;
const CACHE_PREFIX = 'frutteto_stats_';
/** @type {string} SW_CACHE_BUILD_ID (GFV_BUILD) */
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

const chartOrder = [
    'chart-produzione-tempo', 'chart-resa-specie', 'chart-produzione-mensile',
    'chart-calibro', 'chart-maturazione', 'chart-colore',
    'chart-scarto-tempo', 'chart-scarto-categoria',
    'chart-costi-tempo', 'chart-spese-categoria', 'chart-spese-mensili'
];

function ensureCanvas(chartId) {
    const index = chartOrder.indexOf(chartId);
    if (index < 0) return null;
    const cards = document.querySelectorAll('.chart-card');
    if (index >= cards.length) return null;
    const card = cards[index];
    const container = card.querySelector('.chart-container');
    if (!container) return null;
    const existingKey = Object.keys(charts).find(k => charts[k] && charts[k].canvas && charts[k].canvas.id === chartId);
    if (existingKey && charts[existingKey]) {
        try { charts[existingKey].destroy(); } catch (e) {}
        delete charts[existingKey];
    }
    let canvas = document.getElementById(chartId);
    if (canvas && !container.contains(canvas)) { canvas.remove(); canvas = null; }
    if (container.innerHTML.includes('empty-state') || container.innerHTML.includes('Caricamento')) {
        container.innerHTML = '';
    }
    if (!canvas || canvas.tagName !== 'CANVAS') {
        container.innerHTML = `<canvas id="${chartId}"></canvas>`;
        canvas = document.getElementById(chartId);
    }
    return canvas;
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
    onPeriodChange: () => loadCharts(),
    formatLabel: (b) => b.label
});

onAuthStateChanged(auth, async (user) => {
    if (!user) user = await resolveAuthUser(auth);
    if (!user) {
        window.location.href = await loginPageUrl('../../../core/auth/login-standalone.html');
        return;
    }
    try {
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        if (!userDoc.exists()) {
            window.location.href = await loginPageUrl('../../../core/auth/login-standalone.html');
            return;
        }
        const userData = userDoc.data();
        const ruoli = userData.ruoli || [];
        const isManager = ruoli.some(r => {
            const l = (r || '').toLowerCase();
            return l.includes('manager') || l.includes('amministratore');
        });
        if (!isManager) {
            showAlert('Permessi insufficienti', 'error');
            setTimeout(() => { window.location.href = '../../../core/dashboard-standalone.html'; }, 2000);
            return;
        }
        let tenantId = getCurrentTenantId() || userData.tenantId;
        if (!tenantId) {
            for (let i = 0; i < 10; i++) {
                await new Promise(r => setTimeout(r, 100));
                tenantId = getCurrentTenantId();
                if (tenantId) break;
            }
        }
        currentTenantId = tenantId;
        if (!tenantId) {
            showAlert('Nessun tenant disponibile', 'error');
            setTimeout(() => { window.location.href = '../../../core/dashboard-standalone.html'; }, 2000);
            return;
        }
        const tenant = await getCurrentTenant();
        if (!tenant) {
            showAlert('Tenant non trovato', 'error');
            setTimeout(() => { window.location.href = '../../../core/dashboard-standalone.html'; }, 2000);
            return;
        }
        if (!richiediModulo(tenant, 'frutteto')) return;
        const modules = resolveEffectiveModules(tenant);
        uid = user.uid;
        await initFilters();
        periodoBinder.applyStorageAfterAuth();
        await loadCharts();
    } catch (err) {
        showAlert('Errore: ' + err.message, 'error');
    }
});

async function initFilters() {
    const { getAllFrutteti } = await import('../services/frutteti-service.js');
    const frutteti = await getAllFrutteti();
    const sel = document.getElementById('filtro-frutteto');
    sel.innerHTML = '<option value="">Tutti i frutteti</option>';
    frutteti.forEach(f => {
        const opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = f.specie || f.varieta || 'Frutteto';
        sel.appendChild(opt);
    });
    sel.addEventListener('change', (e) => {
        currentFruttetoId = e.target.value || null;
        debouncedLoadCharts();
    });
}

function debouncedLoadCharts() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => loadCharts(), 400);
}

function getCacheKey(fruttetoId, type) {
    const build = cacheBuildId || 'nobuild';
    return `${CACHE_PREFIX}${build}_${fruttetoId || 'all'}_${chiaveCachePeriodo(statoPeriodo())}_${type}`;
}
function getCached(key) {
    try {
        const s = sessionStorage.getItem(key);
        if (!s) return null;
        const { data, timestamp } = JSON.parse(s);
        if (Date.now() - timestamp > CACHE_TTL) {
            sessionStorage.removeItem(key);
            return null;
        }
        return data;
    } catch (e) { return null; }
}
function setCached(key, data) {
    try {
        sessionStorage.setItem(key, JSON.stringify({ data, timestamp: Date.now() }));
    } catch (e) {}
}

async function loadCharts() {
    await ensureCacheBuildId();
    try {
        document.querySelectorAll('.chart-container').forEach(c => {
            if (!c.querySelector('canvas')) c.innerHTML = '<div class="loading">Caricamento...</div>';
        });
        const {
            getStatisticheFrutteto,
            getStatisticheFruttetoPeriodo,
            getProduzioneTemporale,
            getQualitaFrutta,
            getQualitaFruttaPeriodo,
            getCostiTemporale,
            getScartoTemporale
        } = await import('../services/frutteto-statistiche-service.js');

        const stato = statoPeriodo();
        const periodo = periodoIsoDaStato(stato);
        const solare = isPeriodoSolare(stato);

        const kStats = getCacheKey(currentFruttetoId, 'stats');
        const kProd = getCacheKey(currentFruttetoId, 'produzione');
        const kQual = getCacheKey(currentFruttetoId, 'qualita');
        const kCosti = getCacheKey(currentFruttetoId, 'costi');
        const kScarto = getCacheKey(currentFruttetoId, 'scarto');

        let stats = getCached(kStats);
        let produzioneTemporale = getCached(kProd);
        let qualitaFrutta = getCached(kQual);
        let costiTemporale = getCached(kCosti);
        let scartoTemporale = getCached(kScarto);

        function hasQualitaData(qf) {
            if (!qf || typeof qf !== 'object') return false;
            return Object.values(qf).some(q => {
                if (!q || typeof q !== 'object') return false;
                return Object.keys(q.calibro || {}).length > 0 || Object.keys(q.gradoMaturazione || {}).length > 0 || Object.keys(q.colore || {}).length > 0;
            });
        }
        if (qualitaFrutta && !hasQualitaData(qualitaFrutta)) qualitaFrutta = null;

        const promises = [];
        if (!stats) {
            const richiestaStats = solare
                ? getStatisticheFrutteto(currentFruttetoId, stato.anno)
                : getStatisticheFruttetoPeriodo(currentFruttetoId, periodo);
            promises.push(richiestaStats.then(d => { stats = d; setCached(kStats, d); }));
        }
        if (!produzioneTemporale) promises.push(getProduzioneTemporale(currentFruttetoId, 3).then(d => { produzioneTemporale = d; setCached(kProd, d); }));
        if (!qualitaFrutta) {
            const richiestaQualita = solare
                ? getQualitaFrutta(currentFruttetoId, stato.anno)
                : getQualitaFruttaPeriodo(currentFruttetoId, periodo);
            promises.push(richiestaQualita.then(d => { qualitaFrutta = d; setCached(kQual, d); }));
        }
        if (!costiTemporale) promises.push(getCostiTemporale(currentFruttetoId, 3).then(d => { costiTemporale = d; setCached(kCosti, d); }));
        if (!scartoTemporale) promises.push(getScartoTemporale(currentFruttetoId, 3).then(d => { scartoTemporale = d; setCached(kScarto, d); }));
        if (promises.length) await Promise.all(promises);

        if (produzioneTemporale) updateChartProduzioneTempo(produzioneTemporale);
        if (stats) {
            updateChartResaSpecie(stats.resaPerSpecie);
            updateChartProduzioneMensile(serieMensilePeriodo(stats.produzionePerMese, periodo));
            updateChartSpeseCategoria(stats);
            updateChartSpeseMensili(serieMensilePeriodo(stats.spesePerMese, periodo));
            updateChartScartoCategoria(stats.scartoPerCategoria || {});
        }
        if (scartoTemporale) updateChartScartoTempo(scartoTemporale);
        if (qualitaFrutta) {
            updateChartCalibro(qualitaFrutta);
            updateChartMaturazione(qualitaFrutta);
            updateChartColore(qualitaFrutta);
        }
        if (costiTemporale) {
            updateChartCostiTempo(costiTemporale);
            renderMacchineIncomplete(costiTemporale.vociMacchineIncomplete || []);
        }
    } catch (err) {
        showAlert('Errore caricamento grafici: ' + err.message, 'error');
    }
}

function updateChartProduzioneTempo(data) {
    if (charts.produzioneTempo) { try { charts.produzioneTempo.destroy(); } catch (e) {} charts.produzioneTempo = null; }
    const canvas = ensureCanvas('chart-produzione-tempo');
    if (!canvas) return;
    if (!data || !data.anni || data.anni.length === 0 || (data.produzione && data.produzione.every(v => v === 0))) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📊</div><p>Nessun dato</p></div>';
        return;
    }
    const line = seriesColorAt(0, reportPalette());
    charts.produzioneTempo = new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: {
            labels: data.anni.map(a => a.toString()),
            datasets: [{
                label: 'Produzione (kg)',
                data: data.produzione,
                borderColor: line,
                backgroundColor: hexWithAlpha(line, 0.1),
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, ticks: { callback: v => formatDecimaleIt(v, 0) + ' kg' } } }
        }
    });
}

function updateChartResaSpecie(data) {
    if (charts.resaSpecie) { try { charts.resaSpecie.destroy(); } catch (e) {} charts.resaSpecie = null; }
    const canvas = ensureCanvas('chart-resa-specie');
    if (!canvas) return;
    if (!data || typeof data !== 'object') {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🍎</div><p>Nessun dato</p></div>';
        return;
    }
    const specie = Object.keys(data);
    if (specie.length === 0) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🍎</div><p>Nessun dato</p></div>';
        return;
    }
    const palette = reportPalette();
    charts.resaSpecie = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
            labels: specie,
            datasets: [{
                label: 'Resa (kg/ha)',
                data: specie.map(s => data[s].resaKgHa || 0),
                backgroundColor: chartColorsForItems(specie, palette),
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, ticks: { callback: v => formatDecimaleIt(v, 1) + ' kg/ha' } } }
        }
    });
}

function updateChartProduzioneMensile(serie) {
    if (charts.produzioneMensile) { try { charts.produzioneMensile.destroy(); } catch (e) {} charts.produzioneMensile = null; }
    const canvas = ensureCanvas('chart-produzione-mensile');
    if (!canvas) return;
    const mesi = (serie && serie.labels) || [];
    const valori = (serie && serie.valori) || [];
    if (valori.every(v => v === 0)) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📅</div><p>Nessun dato</p></div>';
        return;
    }
    const palette = reportPalette();
    charts.produzioneMensile = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
            labels: mesi,
            datasets: [{
                label: 'Produzione (kg)',
                data: valori,
                backgroundColor: chartColorsForItems(mesi, palette),
                borderWidth: 1
            }]
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });
}

function flattenQualita(qualitaFrutta, key) {
    const out = {};
    if (!qualitaFrutta || typeof qualitaFrutta !== 'object') return out;
    Object.values(qualitaFrutta).forEach(q => {
        const obj = q[key];
        if (obj && typeof obj === 'object') {
            Object.keys(obj).forEach(k => { out[k] = (out[k] || 0) + (obj[k] || 0); });
        }
    });
    return out;
}

function updateChartCalibro(qualitaFrutta) {
    if (charts.calibro) { try { charts.calibro.destroy(); } catch (e) {} charts.calibro = null; }
    const canvas = ensureCanvas('chart-calibro');
    if (!canvas) return;
    const flat = flattenQualita(qualitaFrutta, 'calibro');
    const labels = Object.keys(flat);
    if (labels.length === 0) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📏</div><p>Nessun dato</p></div>';
        return;
    }
    const palette = reportPalette();
    charts.calibro = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'kg',
                data: labels.map(l => flat[l]),
                backgroundColor: chartColorsForItems(labels, palette),
                borderWidth: 1
            }]
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });
}

function updateChartMaturazione(qualitaFrutta) {
    if (charts.maturazione) { try { charts.maturazione.destroy(); } catch (e) {} charts.maturazione = null; }
    const canvas = ensureCanvas('chart-maturazione');
    if (!canvas) return;
    const flat = flattenQualita(qualitaFrutta, 'gradoMaturazione');
    const labels = Object.keys(flat);
    if (labels.length === 0) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🍎</div><p>Nessun dato</p></div>';
        return;
    }
    const palette = reportPalette();
    charts.maturazione = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'kg',
                data: labels.map(l => flat[l]),
                backgroundColor: chartColorsForItems(labels, palette),
                borderWidth: 1
            }]
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });
}

function updateChartColore(qualitaFrutta) {
    if (charts.colore) { try { charts.colore.destroy(); } catch (e) {} charts.colore = null; }
    const canvas = ensureCanvas('chart-colore');
    if (!canvas) return;
    const flat = flattenQualita(qualitaFrutta, 'colore');
    const labels = Object.keys(flat);
    if (labels.length === 0) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🎨</div><p>Nessun dato</p></div>';
        return;
    }
    const palette = reportPalette();
    charts.colore = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'kg',
                data: labels.map(l => flat[l]),
                backgroundColor: chartColorsForItems(labels, palette),
                borderWidth: 1
            }]
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });
}

const SCARTO_CATEGORIE_LABELS = {
    dannoFisico: 'Danno fisico',
    calibroFuoriNorma: 'Calibro fuori norma',
    marciume: 'Marciume',
    maturazioneNonIdonea: 'Maturazione non idonea',
    altro: 'Altro'
};

function updateChartScartoTempo(data) {
    if (charts.scartoTempo) { try { charts.scartoTempo.destroy(); } catch (e) {} charts.scartoTempo = null; }
    const canvas = ensureCanvas('chart-scarto-tempo');
    if (!canvas) return;
    if (!data || !data.anni || data.anni.length === 0 || (data.scarto && data.scarto.every(v => v === 0))) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📦</div><p>Nessun dato</p></div>';
        return;
    }
    charts.scartoTempo = new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: {
            labels: data.anni.map(a => a.toString()),
            datasets: [{
                label: 'Scarto (kg)',
                data: data.scarto || [],
                borderColor: '#FF6F00',
                backgroundColor: 'rgba(255, 111, 0, 0.1)',
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, ticks: { callback: v => formatDecimaleIt(v, 0) + ' kg' } } }
        }
    });
}

function updateChartScartoCategoria(scartoPerCategoria) {
    if (charts.scartoCategoria) { try { charts.scartoCategoria.destroy(); } catch (e) {} charts.scartoCategoria = null; }
    const canvas = ensureCanvas('chart-scarto-categoria');
    if (!canvas) return;
    if (!scartoPerCategoria || typeof scartoPerCategoria !== 'object') {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📦</div><p>Nessun dato</p></div>';
        return;
    }
    const labels = [];
    const values = [];
    Object.keys(scartoPerCategoria).forEach(key => {
        const v = parseFloat(scartoPerCategoria[key]) || 0;
        if (v > 0) {
            labels.push(SCARTO_CATEGORIE_LABELS[key] || key);
            values.push(v);
        }
    });
    if (labels.length === 0) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📦</div><p>Nessun dato</p></div>';
        return;
    }
    const palette = reportPalette();
    charts.scartoCategoria = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'kg',
                data: values,
                backgroundColor: chartColorsForItems(labels, palette),
                borderWidth: 1
            }]
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { callback: v => formatDecimaleIt(v, 0) + ' kg' } } } }
    });
}

function updateChartCostiTempo(data) {
    if (charts.costiTempo) { try { charts.costiTempo.destroy(); } catch (e) {} charts.costiTempo = null; }
    const canvas = ensureCanvas('chart-costi-tempo');
    if (!canvas) return;
    if (!data || !data.anni || data.anni.length === 0) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">💰</div><p>Nessun dato</p></div>';
        return;
    }
    const hasData = (data.totale && data.totale.some(v => v > 0)) || (data.manodopera && data.manodopera.some(v => v > 0)) || (data.macchine && data.macchine.some(v => v > 0)) || (data.prodotti && data.prodotti.some(v => v > 0));
    if (!hasData) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">💰</div><p>Nessun dato</p></div>';
        return;
    }
    const palette = reportPalette();
    charts.costiTempo = new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: {
            labels: data.anni.map(a => a.toString()),
            datasets: [
                { label: 'Manodopera', data: data.manodopera || [], borderColor: palette.mano, tension: 0.4, fill: false },
                { label: 'Macchine', data: data.macchine || [], borderColor: palette.mac, tension: 0.4, fill: false },
                { label: 'Prodotti', data: data.prodotti || [], borderColor: palette.prod, tension: 0.4, fill: false },
                { label: 'Totale', data: data.totale || [], borderColor: seriesColorAt(3, palette), tension: 0.4, fill: false }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: true, position: 'top' } },
            scales: { y: { beginAtZero: true, ticks: { callback: v => '€' + formatDecimaleIt(v, 0) } } }
        }
    });
}

function updateChartSpeseCategoria(stats) {
    if (charts.speseCategoria) { try { charts.speseCategoria.destroy(); } catch (e) {} charts.speseCategoria = null; }
    const canvas = ensureCanvas('chart-spese-categoria');
    if (!canvas) return;
    const raccolta = stats.speseRaccoltaAnno || 0;
    const totale = stats.costoTotaleAnno ?? stats.speseTotaleAnno ?? 0;
    const altri = Math.max(0, totale - raccolta);
    if (totale === 0 && raccolta === 0) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">💳</div><p>Nessun dato</p></div>';
        return;
    }
    const labels = [];
    const values = [];
    if (raccolta > 0) { labels.push('Raccolta'); values.push(raccolta); }
    if (altri > 0) { labels.push('Altri'); values.push(altri); }
    if (labels.length === 0) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">💳</div><p>Nessun dato</p></div>';
        return;
    }
    const palette = reportPalette();
    charts.speseCategoria = new Chart(canvas.getContext('2d'), {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: chartColorsForItems(labels, palette),
                borderColor: '#fff',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: true, position: 'bottom' },
                tooltip: { callbacks: { label: ctx => ctx.label + ': €' + formatEuroIt(ctx.parsed) } }
            }
        }
    });
}

function updateChartSpeseMensili(serie) {
    if (charts.speseMensili) { try { charts.speseMensili.destroy(); } catch (e) {} charts.speseMensili = null; }
    const canvas = ensureCanvas('chart-spese-mensili');
    if (!canvas) return;
    if (!serie || !Array.isArray(serie.labels)) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📊</div><p>Nessun dato</p></div>';
        return;
    }
    const mesi = serie.labels;
    const valori = serie.valori || [];
    if (valori.every(v => v === 0)) {
        canvas.parentElement.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📊</div><p>Nessun dato</p></div>';
        return;
    }
    const line = seriesColorAt(1, reportPalette());
    charts.speseMensili = new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: {
            labels: mesi,
            datasets: [{
                label: 'Spese (€)',
                data: valori,
                borderColor: line,
                backgroundColor: hexWithAlpha(line, 0.1),
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, ticks: { callback: v => '€' + formatDecimaleIt(v, 0) } } }
        }
    });
}

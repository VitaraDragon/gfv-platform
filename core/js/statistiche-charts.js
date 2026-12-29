/**
 * Statistiche Charts - Gestione grafici Chart.js
 * Palette: modules/report (chartColorsForItems / seriesColorAt).
 *
 * @module core/js/statistiche-charts
 */

import {
    chartColorsForItems,
    readReportChartColors,
    seriesColorAt
} from '../../modules/report/js/report-chart-colors.js';
import { formattaQuantitaIt } from '../../shared/js/formato-quantita.js';

function palette() {
    return readReportChartColors();
}

/**
 * Abbrevia etichette lunghe sui grafici a barre orizzontali (mobile).
 * @param {string} label
 * @param {number} [max=18]
 * @returns {string}
 */
export function truncateChartLabel(label, max = 18) {
    const s = String(label || '');
    const limit = Number(max) > 0 ? Number(max) : 18;
    if (s.length <= limit) return s;
    return `${s.slice(0, Math.max(1, limit - 1))}…`;
}

/**
 * @param {string} hex
 * @param {number} alpha 0..1
 * @returns {string}
 */
function hexWithAlpha(hex, alpha) {
    const raw = String(hex || '').replace('#', '');
    if (raw.length !== 6) return hex;
    const r = parseInt(raw.slice(0, 2), 16);
    const g = parseInt(raw.slice(2, 4), 16);
    const b = parseInt(raw.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Etichette asse Y a capo (max ~18 caratteri/riga) per barre orizzontali su mobile.
 * @param {string} label
 * @param {number} [lineMax=18]
 * @returns {string|string[]}
 */
export function wrapChartAxisLabel(label, lineMax = 18) {
    const s = String(label || '');
    const max = Number(lineMax) > 0 ? Number(lineMax) : 18;
    if (s.length <= max) return s;
    /** @type {string[]} */
    const lines = [];
    let rest = s;
    while (rest.length > max) {
        let cut = rest.lastIndexOf(' ', max);
        if (cut < Math.floor(max / 2)) cut = max;
        lines.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
        if (lines.length >= 3) {
            lines.push(rest.length > max ? `${rest.slice(0, max - 1)}…` : rest);
            return lines;
        }
    }
    if (rest) lines.push(rest);
    return lines;
}

function yTickWrapOptions() {
    return {
        autoSkip: false,
        callback: function (value) {
            const label = this.getLabelForValue
                ? this.getLabelForValue(value)
                : String(value ?? '');
            return wrapChartAxisLabel(label, 18);
        }
    };
}

/** @deprecated Prefer yTickWrapOptions — tenuto per grafici legacy non in scope. */
function yTickTruncateOptions() {
    return {
        callback: function (value) {
            const label = this.getLabelForValue
                ? this.getLabelForValue(value)
                : String(value ?? '');
            return truncateChartLabel(label, 16);
        }
    };
}

/**
 * @returns {boolean}
 */
export function isStatisticheChartsMobile() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return false;
    }
    return window.matchMedia('(max-width: 768px)').matches;
}

/**
 * Trova il `.chart-container` stabile per un grafico (data-chart-id o canvas/id residuo).
 * L'empty-state non deve rimuovere questo ancoraggio.
 * @param {string} chartId
 * @param {number} [fallbackCardIndex]
 * @returns {HTMLElement|null}
 */
export function resolveChartMount(chartId, fallbackCardIndex) {
    let mount = document.querySelector(`.chart-container[data-chart-id="${chartId}"]`);
    if (mount) return mount;

    const byId = document.getElementById(chartId);
    if (byId) {
        if (byId.classList && byId.classList.contains('chart-container')) {
            if (!byId.dataset.chartId) byId.dataset.chartId = chartId;
            return byId;
        }
        mount = byId.closest('.chart-container');
        if (mount) {
            if (!mount.dataset.chartId) mount.dataset.chartId = chartId;
            return mount;
        }
        const card = byId.closest('.chart-card');
        mount = card?.querySelector('.chart-container') || null;
        if (mount) {
            if (!mount.dataset.chartId) mount.dataset.chartId = chartId;
            return mount;
        }
    }

    if (typeof fallbackCardIndex === 'number') {
        const cards = document.querySelectorAll('.charts-grid .chart-card, .chart-card');
        const card = cards[fallbackCardIndex];
        mount = card?.querySelector('.chart-container') || null;
        if (mount && !mount.dataset.chartId) mount.dataset.chartId = chartId;
        return mount;
    }

    return null;
}

/**
 * Assicura un canvas con id stabile dentro il mount.
 * @param {HTMLElement} mount
 * @param {string} chartId
 * @returns {HTMLCanvasElement|null}
 */
export function ensureChartCanvas(mount, chartId) {
    if (!mount) return null;
    let canvas = mount.querySelector(`canvas[id="${chartId}"]`) || mount.querySelector('canvas');
    if (!canvas || canvas.tagName !== 'CANVAS') {
        mount.innerHTML = `<canvas id="${chartId}"></canvas>`;
        canvas = mount.querySelector('canvas');
    } else if (canvas.id !== chartId) {
        canvas.id = chartId;
    }
    return canvas;
}

/**
 * Sostituisce solo il contenuto del mount con empty-state (l'id/data-chart-id resta sul container).
 * @param {HTMLElement} mount
 * @param {string} [icon='📊']
 */
export function renderChartEmpty(mount, icon = '📊') {
    if (!mount) return;
    mount.innerHTML = `<div class="empty-state"><div class="empty-state-icon">${icon}</div><p>Nessun dato disponibile</p></div>`;
}

// ============================================
// FUNZIONI AGGIORNAMENTO GRAFICI BASE
// ============================================

/**
 * Aggiorna grafico ore per tipo lavoro
 * @param {Array} data - Array con tipoLavoro e ore
 * @param {Object} state - State object (chartOreTipo)
 * @param {Function} updateState - Funzione per aggiornare state
 * @param {Function} formatOre - Funzione per formattare ore
 */
export function updateChartOreTipo(data, state, updateState, formatOre) {
    const mount = resolveChartMount('chart-ore-tipo', 0);
    if (!mount) {
        console.error('Container per chart-ore-tipo non trovato');
        return;
    }

    if (state.chartOreTipo) {
        state.chartOreTipo.destroy();
    }

    if (!data || data.length === 0) {
        renderChartEmpty(mount, '📊');
        updateState({ chartOreTipo: null });
        return;
    }

    const canvas = ensureChartCanvas(mount, 'chart-ore-tipo');
    if (!canvas) return;

    const colors = palette();
    const labels = data.map(d => d.tipoLavoro);
    const ctx = canvas.getContext('2d');
    const chart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: data.map(d => d.ore),
                backgroundColor: chartColorsForItems(labels, colors)
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        boxWidth: 12,
                        padding: 10,
                        font: { size: 11 }
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.label}: ${formatOre(context.parsed)}`;
                        }
                    }
                }
            }
        }
    });

    updateState({ chartOreTipo: chart });
}

/**
 * Aggiorna grafico attività per terreno
 * @param {Array} data - Array con terrenoNome, numeroAttivita e oreTotali
 * @param {Object} state - State object (chartAttivitaTerreno)
 * @param {Function} updateState - Funzione per aggiornare state
 */
export function updateChartAttivitaTerreno(data, state, updateState) {
    const mount = resolveChartMount('chart-attivita-terreno', 1);
    if (!mount) {
        console.error('Container per chart-attivita-terreno non trovato');
        return;
    }

    if (state.chartAttivitaTerreno) {
        state.chartAttivitaTerreno.destroy();
    }

    if (!data || data.length === 0) {
        renderChartEmpty(mount, '📊');
        updateState({ chartAttivitaTerreno: null });
        return;
    }

    const canvas = ensureChartCanvas(mount, 'chart-attivita-terreno');
    if (!canvas) return;

    const colors = palette();
    const labels = data.map(d => d.terrenoNome);
    const ctx = canvas.getContext('2d');
    const chart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Numero Attività',
                data: data.map(d => d.numeroAttivita),
                backgroundColor: chartColorsForItems(labels, colors)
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
                        stepSize: 1
                    }
                }
            }
        }
    });

    updateState({ chartAttivitaTerreno: chart });
}

/**
 * Aggiorna grafico ore per mese
 * @param {Array} data - Array con mese e ore
 * @param {Object} state - State object (chartOreMese)
 * @param {Function} updateState - Funzione per aggiornare state
 * @param {Function} formatOre - Funzione per formattare ore
 * @param {Function} formatMese - Funzione per formattare mese
 */
export function updateChartOreMese(data, state, updateState, formatOre, formatMese) {
    const mount = resolveChartMount('chart-ore-mese', 2);
    if (!mount) {
        console.error('Container per chart-ore-mese non trovato');
        return;
    }

    if (state.chartOreMese) {
        state.chartOreMese.destroy();
    }

    if (!data || data.length === 0) {
        renderChartEmpty(mount, '📊');
        updateState({ chartOreMese: null });
        return;
    }

    const canvas = ensureChartCanvas(mount, 'chart-ore-mese');
    if (!canvas) return;

    const colors = palette();
    const line = seriesColorAt(0, colors);
    const ctx = canvas.getContext('2d');
    const chart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.map(d => formatMese(d.mese)),
            datasets: [{
                label: 'Ore Lavorate',
                data: data.map(d => d.ore),
                borderColor: line,
                backgroundColor: hexWithAlpha(line, 0.12),
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${formatOre(context.parsed.y)}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return formatOre(value);
                        }
                    }
                }
            }
        }
    });

    updateState({ chartOreMese: chart });
}

/**
 * Aggiorna grafico top lavori
 * @param {Array} data - Array con tipoLavoro e frequenza
 * @param {Object} state - State object (chartTopLavori)
 * @param {Function} updateState - Funzione per aggiornare state
 */
export function updateChartTopLavori(data, state, updateState) {
    const mount = resolveChartMount('chart-top-lavori', 3);
    if (!mount) {
        console.error('Container per chart-top-lavori non trovato');
        return;
    }

    if (state.chartTopLavori) {
        state.chartTopLavori.destroy();
    }

    if (!data || data.length === 0) {
        renderChartEmpty(mount, '📊');
        updateState({ chartTopLavori: null });
        return;
    }

    const canvas = ensureChartCanvas(mount, 'chart-top-lavori');
    if (!canvas) return;

    const colors = palette();
    const labels = data.map(d => d.tipoLavoro);
    const ctx = canvas.getContext('2d');
    const chart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Frequenza',
                data: data.map(d => d.frequenza),
                backgroundColor: chartColorsForItems(labels, colors)
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y',
            layout: {
                padding: { left: 4, right: 8 }
            },
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                x: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1
                    }
                },
                y: {
                    ticks: yTickTruncateOptions()
                }
            }
        }
    });

    updateState({ chartTopLavori: chart });
}

// ============================================
// FUNZIONI AGGIORNAMENTO GRAFICI MACCHINE
// ============================================

/**
 * Aggiorna grafico top macchine
 * @param {Array} data - Array con macchinaId, nome, tipo e ore
 * @param {Object} state - State object (chartTopMacchine)
 * @param {Function} updateState - Funzione per aggiornare state
 * @param {Function} formatOre - Funzione per formattare ore
 */
export function updateChartTopMacchine(data, state, updateState, formatOre) {
    const mount = resolveChartMount('chart-top-macchine');
    if (!mount) return;

    if (state.chartTopMacchine) state.chartTopMacchine.destroy();

    if (!data || data.length === 0) {
        renderChartEmpty(mount, '🚜');
        updateState({ chartTopMacchine: null });
        return;
    }

    const canvas = ensureChartCanvas(mount, 'chart-top-macchine');
    if (!canvas) return;

    const colors = palette();
    const labels = data.map(d => d.nome);
    const ctx = canvas.getContext('2d');
    const chart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Ore Utilizzate',
                data: data.map(d => d.ore),
                backgroundColor: chartColorsForItems(labels, colors)
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y',
            layout: {
                padding: { left: 4, right: 8 }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.label}: ${formatOre(context.parsed.x)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return formatOre(value);
                        }
                    }
                },
                y: {
                    ticks: yTickTruncateOptions()
                }
            }
        }
    });

    updateState({ chartTopMacchine: chart });
}

/**
 * Aggiorna grafico ore macchina per terreno
 * @param {Array} data - Array con terrenoNome e ore
 * @param {Object} state - State object (chartOreMacchinaTerreno)
 * @param {Function} updateState - Funzione per aggiornare state
 * @param {Function} formatOre - Funzione per formattare ore
 */
export function updateChartOreMacchinaTerreno(data, state, updateState, formatOre) {
    const mount = resolveChartMount('chart-ore-macchina-terreno');
    if (!mount) return;

    if (state.chartOreMacchinaTerreno) state.chartOreMacchinaTerreno.destroy();

    if (!data || data.length === 0) {
        renderChartEmpty(mount, '🚜');
        updateState({ chartOreMacchinaTerreno: null });
        return;
    }

    const canvas = ensureChartCanvas(mount, 'chart-ore-macchina-terreno');
    if (!canvas) return;

    const colors = palette();
    const labels = data.map(d => d.terrenoNome);
    const ctx = canvas.getContext('2d');
    const chart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Ore Macchina',
                data: data.map(d => d.ore),
                backgroundColor: chartColorsForItems(labels, colors)
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.label}: ${formatOre(context.parsed.y)}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return formatOre(value);
                        }
                    }
                }
            }
        }
    });

    updateState({ chartOreMacchinaTerreno: chart });
}

/**
 * Aggiorna grafico ore macchina vs lavoratore
 * @param {Object} data - Oggetto con oreLavoratore e oreMacchina
 * @param {Object} state - State object (chartOreMacchinaVsLavoratore)
 * @param {Function} updateState - Funzione per aggiornare state
 * @param {Function} formatOre - Funzione per formattare ore
 */
export function updateChartOreMacchinaVsLavoratore(data, state, updateState, formatOre) {
    const mount = resolveChartMount('chart-ore-macchina-vs-lavoratore');
    if (!mount) return;

    if (state.chartOreMacchinaVsLavoratore) state.chartOreMacchinaVsLavoratore.destroy();

    if (!data || (data.oreLavoratore === 0 && data.oreMacchina === 0)) {
        renderChartEmpty(mount, '🚜');
        updateState({ chartOreMacchinaVsLavoratore: null });
        return;
    }

    const canvas = ensureChartCanvas(mount, 'chart-ore-macchina-vs-lavoratore');
    if (!canvas) return;

    const colors = palette();
    const labels = ['Ore Lavoratore', 'Ore Macchina'];
    const ctx = canvas.getContext('2d');
    const chart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: [data.oreLavoratore, data.oreMacchina],
                backgroundColor: chartColorsForItems(labels, colors)
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        boxWidth: 12,
                        padding: 10,
                        font: { size: 11 }
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.label}: ${formatOre(context.parsed)}`;
                        }
                    }
                }
            }
        }
    });

    updateState({ chartOreMacchinaVsLavoratore: chart });
}

/**
 * Aggiorna grafico ore macchine per mese
 * @param {Array} data - Array con mese e ore
 * @param {Object} state - State object (chartOreMacchineMese)
 * @param {Function} updateState - Funzione per aggiornare state
 * @param {Function} formatOre - Funzione per formattare ore
 * @param {Function} formatMese - Funzione per formattare mese
 */
export function updateChartOreMacchineMese(data, state, updateState, formatOre, formatMese) {
    const mount = resolveChartMount('chart-ore-macchine-mese');
    if (!mount) return;

    if (state.chartOreMacchineMese) state.chartOreMacchineMese.destroy();

    if (!data || data.length === 0) {
        renderChartEmpty(mount, '🚜');
        updateState({ chartOreMacchineMese: null });
        return;
    }

    const canvas = ensureChartCanvas(mount, 'chart-ore-macchine-mese');
    if (!canvas) return;

    const colors = palette();
    const line = seriesColorAt(2, colors);
    const ctx = canvas.getContext('2d');
    const chart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.map(d => formatMese(d.mese)),
            datasets: [{
                label: 'Ore Macchine',
                data: data.map(d => d.ore),
                borderColor: line,
                backgroundColor: hexWithAlpha(line, 0.12),
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: true },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${formatOre(context.parsed.y)}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return formatOre(value);
                        }
                    }
                }
            }
        }
    });

    updateState({ chartOreMacchineMese: chart });
}

// ============================================
// FUNZIONI AGGIORNAMENTO GRAFICI TERRENI
// ============================================

/**
 * Aggiorna grafico distribuzione terreni
 * @param {number} proprieta - Numero terreni di proprietà
 * @param {number} affitto - Numero terreni in affitto
 */
export function updateChartDistribuzioneTerreni(proprieta, affitto) {
    const ctx = document.getElementById('chart-distribuzione-terreni');
    if (!ctx) return;

    if (window.chartDistribuzioneTerreni) {
        window.chartDistribuzioneTerreni.destroy();
    }

    const colors = palette();
    const labels = ['Proprietà', 'Affitto'];
    window.chartDistribuzioneTerreni = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: [proprieta, affitto],
                backgroundColor: chartColorsForItems(labels, colors),
                borderWidth: 2,
                borderColor: '#fff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: { position: 'bottom' },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const percentage = total > 0 ? ((context.parsed / total) * 100) : 0;
                            return `${context.label}: ${context.parsed} (${formattaQuantitaIt(percentage, 1) || '0'}%)`;
                        }
                    }
                }
            }
        }
    });
}

/**
 * Aggiorna grafico distribuzione superficie
 * @param {number} proprieta - Superficie terreni di proprietà
 * @param {number} affitto - Superficie terreni in affitto
 */
export function updateChartDistribuzioneSuperficie(proprieta, affitto) {
    const ctx = document.getElementById('chart-distribuzione-superficie');
    if (!ctx) return;

    if (window.chartDistribuzioneSuperficie) {
        window.chartDistribuzioneSuperficie.destroy();
    }

    const colors = palette();
    const labels = ['Proprietà', 'Affitto'];
    window.chartDistribuzioneSuperficie = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: [proprieta, affitto],
                backgroundColor: chartColorsForItems(labels, colors),
                borderWidth: 2,
                borderColor: '#fff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: { position: 'bottom' },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const percentage = total > 0 ? ((context.parsed / total) * 100) : 0;
                            return `${context.label}: ${formattaQuantitaIt(context.parsed, 2) || '0'} ha (${formattaQuantitaIt(percentage, 1) || '0'}%)`;
                        }
                    }
                }
            }
        }
    });
}

/**
 * Etichette asse X mesi.
 * Desktop: tutti i mesi. Mobile: almeno i mesi con ore (i vuoti restano senza label).
 *
 * @param {{ mese?: number, label?: string, ore?: number }[]|null|undefined} rows
 * @param {{ mobile?: boolean }|null|undefined} [options]
 * @returns {string[]}
 */
export function monthTickLabelsForOreMese(rows, options = {}) {
    const list = Array.isArray(rows) ? rows : [];
    const mobile = options && options.mobile === true;
    return list.map((d) => {
        if (!d) return '';
        const label = d.label || String(d.mese || '');
        if (!mobile) return label;
        if (!(Number(d.ore) > 0)) return '';
        return label;
    });
}

/**
 * Grafico ore validate per mese (blocco Manodopera).
 * @param {{ mese: number, label: string, ore: number }[]} data
 * @param {Object} state
 * @param {Function} updateState
 * @param {Function} formatOre
 */
export function updateChartManodoperaOreMese(data, state, updateState, formatOre) {
    const mount = resolveChartMount('chart-manodopera-ore-mese', 0);
    if (!mount) {
        console.error('Container per chart-manodopera-ore-mese non trovato');
        return;
    }

    if (state.chartManodoperaOreMese) {
        state.chartManodoperaOreMese.destroy();
    }

    const rows = Array.isArray(data) ? data : [];
    const hasOre = rows.some((d) => Number(d && d.ore) > 0);
    if (!hasOre) {
        renderChartEmpty(mount, '👷');
        updateState({ chartManodoperaOreMese: null });
        return;
    }

    const canvas = ensureChartCanvas(mount, 'chart-manodopera-ore-mese');
    if (!canvas) return;

    const colors = palette();
    const line = colors.validate || seriesColorAt(0, colors);
    const tickLabels = monthTickLabelsForOreMese(rows, { mobile: isStatisticheChartsMobile() });
    const ctx = canvas.getContext('2d');
    const chart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: rows.map((d) => d.label || String(d.mese)),
            datasets: [{
                label: 'Ore validate',
                data: rows.map((d) => Number(d.ore) || 0),
                backgroundColor: hexWithAlpha(line, 0.75),
                borderColor: line,
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title(items) {
                            const idx = items && items[0] ? items[0].dataIndex : -1;
                            const row = rows[idx];
                            return (row && row.label) || '';
                        },
                        label(context) {
                            const fmt = typeof formatOre === 'function' ? formatOre : (v) => String(v);
                            return fmt(context.parsed.y);
                        }
                    }
                }
            },
            scales: {
                x: {
                    ticks: {
                        autoSkip: false,
                        maxRotation: isStatisticheChartsMobile() ? 0 : 45,
                        minRotation: 0,
                        callback(_value, index) {
                            return tickLabels[index] || '';
                        }
                    }
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback(value) {
                            const fmt = typeof formatOre === 'function' ? formatOre : (v) => String(v);
                            return fmt(value);
                        }
                    }
                }
            }
        }
    });

    updateState({ chartManodoperaOreMese: chart });
}

/**
 * Barre orizzontali: riparto lavori CT per cliente (con «Altri» grigio).
 * @param {{ nome?: string, valore?: number }[]} data
 * @param {Object} state
 * @param {Function} updateState
 */
export function updateChartContoTerziLavoriCliente(data, state, updateState) {
    const mount = resolveChartMount('chart-conto-terzi-lavori-cliente', 0);
    if (!mount) {
        console.error('Container per chart-conto-terzi-lavori-cliente non trovato');
        return;
    }

    if (state.chartContoTerziLavoriCliente) {
        state.chartContoTerziLavoriCliente.destroy();
    }

    const rows = Array.isArray(data) ? data : [];
    const hasData = rows.some((d) => Number(d && d.valore) > 0);
    if (!hasData) {
        renderChartEmpty(mount, '🤝');
        updateState({ chartContoTerziLavoriCliente: null });
        return;
    }

    const canvas = ensureChartCanvas(mount, 'chart-conto-terzi-lavori-cliente');
    if (!canvas) return;

    const colors = palette();
    const labels = rows.map((d) => d.nome || '—');
    const bg = chartColorsForItems(labels, colors);
    const ctx = canvas.getContext('2d');
    const chart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Lavori',
                data: rows.map((d) => Number(d.valore) || 0),
                backgroundColor: bg.map((c) => hexWithAlpha(c, 0.8)),
                borderColor: bg,
                borderWidth: 1
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: { beginAtZero: true, ticks: { precision: 0 }, grace: '8%' },
                y: { ticks: yTickWrapOptions() }
            }
        }
    });

    updateState({ chartContoTerziLavoriCliente: chart });
}

/**
 * Barre orizzontali: riparto quantità movimenti magazzino per prodotto.
 * Etichette intere (a capo) + tooltip; barre piccole comunque visibili.
 * @param {{ nome?: string, valore?: number }[]} data
 * @param {Object} state
 * @param {Function} updateState
 */
export function updateChartMagazzinoMovimentiProdotto(data, state, updateState) {
    const mount = resolveChartMount('chart-magazzino-movimenti-prodotto', 0);
    if (!mount) {
        console.error('Container per chart-magazzino-movimenti-prodotto non trovato');
        return;
    }

    if (state.chartMagazzinoMovimentiProdotto) {
        state.chartMagazzinoMovimentiProdotto.destroy();
    }

    const rows = Array.isArray(data) ? data : [];
    const hasData = rows.some((d) => Number(d && d.valore) > 0);
    if (!hasData) {
        renderChartEmpty(mount, '📦');
        updateState({ chartMagazzinoMovimentiProdotto: null });
        return;
    }

    const canvas = ensureChartCanvas(mount, 'chart-magazzino-movimenti-prodotto');
    if (!canvas) return;

    const colors = palette();
    const labels = rows.map((d) => d.nome || '—');
    const values = rows.map((d) => Number(d.valore) || 0);
    const bg = chartColorsForItems(labels, colors);
    const ctx = canvas.getContext('2d');
    const chart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Quantità',
                data: values,
                backgroundColor: bg.map((c) => hexWithAlpha(c, 0.8)),
                borderColor: bg,
                borderWidth: 1,
                minBarLength: 8
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { right: 28 } },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title(items) {
                            const idx = items && items[0] ? items[0].dataIndex : -1;
                            return labels[idx] || '';
                        },
                        label(context) {
                            return String(context.parsed.x ?? context.parsed.y ?? '');
                        }
                    }
                }
            },
            scales: {
                x: {
                    beginAtZero: true,
                    grace: '8%'
                },
                y: { ticks: yTickWrapOptions() }
            }
        }
    });

    updateState({ chartMagazzinoMovimentiProdotto: chart });
}

/**
 * @param {string} chartId
 * @param {string} stateKey
 * @param {string} emptyIcon
 * @param {{ nome?: string, valore?: number }[]} data
 * @param {Object} state
 * @param {Function} updateState
 * @param {string} [datasetLabel]
 */
function updateHorizontalRipartoChart(chartId, stateKey, emptyIcon, data, state, updateState, datasetLabel = 'Quantità') {
    const mount = resolveChartMount(chartId, 0);
    if (!mount) {
        console.error(`Container per ${chartId} non trovato`);
        return;
    }

    if (state[stateKey]) {
        state[stateKey].destroy();
    }

    const rows = Array.isArray(data) ? data : [];
    const hasData = rows.some((d) => Number(d && d.valore) > 0);
    if (!hasData) {
        renderChartEmpty(mount, emptyIcon);
        updateState({ [stateKey]: null });
        return;
    }

    const canvas = ensureChartCanvas(mount, chartId);
    if (!canvas) return;

    const colors = palette();
    const labels = rows.map((d) => d.nome || '—');
    const bg = chartColorsForItems(labels, colors);
    const ctx = canvas.getContext('2d');
    const chart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: datasetLabel,
                data: rows.map((d) => Number(d.valore) || 0),
                backgroundColor: bg.map((c) => hexWithAlpha(c, 0.8)),
                borderColor: bg,
                borderWidth: 1,
                minBarLength: 8
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { right: 28 } },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title(items) {
                            const idx = items && items[0] ? items[0].dataIndex : -1;
                            return labels[idx] || '';
                        }
                    }
                }
            },
            scales: {
                x: { beginAtZero: true, grace: '8%' },
                y: { ticks: yTickWrapOptions() }
            }
        }
    });

    updateState({ [stateKey]: chart });
}

/**
 * Produzione vigneto per varietà (q.li).
 * @param {{ nome?: string, valore?: number }[]} data
 * @param {Object} state
 * @param {Function} updateState
 */
export function updateChartVignetoProduzioneVarieta(data, state, updateState) {
    updateHorizontalRipartoChart(
        'chart-vigneto-produzione-varieta',
        'chartVignetoProduzioneVarieta',
        '🍇',
        data,
        state,
        updateState,
        'q.li'
    );
}

/**
 * Produzione frutteto per specie (kg).
 * @param {{ nome?: string, valore?: number }[]} data
 * @param {Object} state
 * @param {Function} updateState
 */
export function updateChartFruttetoProduzioneSpecie(data, state, updateState) {
    updateHorizontalRipartoChart(
        'chart-frutteto-produzione-specie',
        'chartFruttetoProduzioneSpecie',
        '🌳',
        data,
        state,
        updateState,
        'kg'
    );
}

/**
 * Produzione seminativo per coltura (q.li).
 * @param {{ nome?: string, valore?: number }[]} data
 * @param {Object} state
 * @param {Function} updateState
 */
export function updateChartSeminativoProduzioneColtura(data, state, updateState) {
    updateHorizontalRipartoChart(
        'chart-seminativo-produzione-coltura',
        'chartSeminativoProduzioneColtura',
        '🌾',
        data,
        state,
        updateState,
        'q.li'
    );
}

/**
 * Produzione orticole per coltura (q.li).
 * @param {{ nome?: string, valore?: number }[]} data
 * @param {Object} state
 * @param {Function} updateState
 */
export function updateChartOrticoleProduzioneColtura(data, state, updateState) {
    updateHorizontalRipartoChart(
        'chart-orticole-produzione-coltura',
        'chartOrticoleProduzioneColtura',
        '🥬',
        data,
        state,
        updateState,
        'q.li'
    );
}

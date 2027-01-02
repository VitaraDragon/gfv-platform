/**
 * Gestione Lavori Utils - Funzioni utility per gestione lavori
 * 
 * @module core/admin/js/gestione-lavori-utils
 */

import { showStandaloneAlert } from '../../js/standalone-alert.js';
import { calcolaGiorniEffettiviLavoro, statoProgressoCoerenteConCalendario } from './lavoro-giorni-effettivi.js';

export { calcolaGiorniEffettiviLavoro, testoGiorniPrevistiLavoro, statoProgressoCoerenteConCalendario } from './lavoro-giorni-effettivi.js';

// ============================================
// FUNZIONI UTILITY GENERICHE
// ============================================

/**
 * Mostra alert temporaneo all'utente
 * @param {string} message - Messaggio da mostrare
 * @param {string} type - Tipo alert: 'success', 'error', 'warning', 'info' (default: 'info')
 */
export function showAlert(message, type = 'info') {
    showStandaloneAlert(message, type);
}

/**
 * Escape caratteri HTML per sicurezza
 * @param {string} text - Testo da escapare
 * @returns {string} Testo escapato
 */
export function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

const TIPI_ESCLUSI_SYNC_REQUIRED = new Set([
    'hidden', 'button', 'submit', 'reset', 'image', 'radio', 'checkbox', 'file'
]);

/**
 * True se il campo è nel layout (nessun antenato con display:none / hidden).
 * Il modale lavori ha .modal { display:none } finché non è .active: syncRequired
 * va chiamato dopo l'apertura, altrimenti anche i campi da compilare risultano nascosti.
 * offsetParent non basta: in jsdom è spesso null anche per i campi visibili.
 * @param {Element} el
 * @returns {boolean}
 */
export function campoLavoroVisibile(el) {
    if (!el || el.nodeType !== 1) return false;
    let node = el;
    while (node && node.nodeType === 1) {
        if (node.hidden) return false;
        if (node.style && node.style.display === 'none') return false;
        const view = node.ownerDocument && node.ownerDocument.defaultView;
        if (view && typeof view.getComputedStyle === 'function') {
            try {
                if (view.getComputedStyle(node).display === 'none') return false;
            } catch (err) {
                // nodo non attaccato al documento
            }
        }
        node = node.parentElement;
    }
    // Nessun antenato nascosto: il campo è visibile.
    // offsetParent === null da solo non basta (jsdom e position:fixed).
    return true;
}

function campoSyncGestito(el) {
    if (!el || !el.tagName) return false;
    const tag = el.tagName;
    if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') return false;
    const type = (el.type || '').toLowerCase();
    return !TIPI_ESCLUSI_SYNC_REQUIRED.has(type);
}

function installaBloccoValidazioneNativa(form) {
    if (!form || form.dataset.bloccoValidazioneNativa === '1') return;
    form.dataset.bloccoValidazioneNativa = '1';
    form.setAttribute('novalidate', 'novalidate');
    form.addEventListener('invalid', (event) => {
        event.preventDefault();
    }, true);
}

/**
 * required (e disabled, se serve a tenerlo fuori dalla validazione nativa)
 * solo sui campi visibili che erano stati marcati obbligatori.
 * Il marchio è data-required-orig="1", messo la prima volta che il campo è required.
 * @param {HTMLFormElement|null} form
 */
export function syncRequiredConVisibilita(form) {
    if (!form || typeof form.querySelectorAll !== 'function') return;
    installaBloccoValidazioneNativa(form);
    form.querySelectorAll('input, select, textarea').forEach((el) => {
        if (!campoSyncGestito(el)) return;
        if (el.required || el.hasAttribute('required')) {
            el.setAttribute('data-required-orig', '1');
        }
        if (el.getAttribute('data-required-orig') !== '1') return;

        if (campoLavoroVisibile(el)) {
            el.required = true;
            if (el.getAttribute('data-sync-disabled') === '1') {
                el.disabled = false;
                el.removeAttribute('data-sync-disabled');
            }
            return;
        }

        el.required = false;
        el.removeAttribute('required');
        if (!el.disabled) {
            el.disabled = true;
            el.setAttribute('data-sync-disabled', '1');
        }
    });
}

/**
 * Etichetta leggibile del campo, senza l'asterisco di obbligatorietà.
 * @param {Element|null} el
 * @returns {string}
 */
export function etichettaCampoLavoro(el) {
    if (!el) return 'campo obbligatorio';
    const id = el.id;
    if (id && el.ownerDocument) {
        try {
            const safe = typeof CSS !== 'undefined' && CSS.escape
                ? CSS.escape(id)
                : id.replace(/"/g, '\\"');
            const label = el.ownerDocument.querySelector(`label[for="${safe}"]`);
            if (label && label.textContent) {
                const testo = label.textContent.replace(/\*/g, '').replace(/\s+/g, ' ').trim();
                if (testo) return testo;
            }
        } catch (err) {
            // id non usabile in un selettore
        }
    }
    const aria = el.getAttribute && el.getAttribute('aria-label');
    if (aria && aria.trim()) return aria.trim();
    return 'campo obbligatorio';
}

/**
 * Primo controllo visibile che non passa la validazione.
 * I campi nascosti non contano: non devono bloccare il salvataggio.
 * @param {HTMLFormElement|null} form
 * @returns {Element|null}
 */
export function primoCampoVisibileNonValido(form) {
    if (!form || typeof form.querySelectorAll !== 'function') return null;
    const controls = form.querySelectorAll('input, select, textarea');
    for (const el of controls) {
        if (!campoSyncGestito(el) || el.disabled) continue;
        if (!campoLavoroVisibile(el)) continue;
        if (typeof el.checkValidity === 'function' && !el.checkValidity()) return el;
    }
    return null;
}

// ============================================
// FUNZIONI UTILITY STATO LAVORO
// ============================================

function sospensionePerMaltempo(sospensioneCausa) {
    return String(sospensioneCausa || '').trim().toLowerCase().startsWith('maltempo');
}

/**
 * Formatta stato lavoro per visualizzazione
 * @param {string} stato - Stato lavoro
 * @param {string} [sospensioneCausa] - Causa sospensione (opzionale, per etichetta maltempo)
 * @returns {string} Stato formattato con emoji
 */
export function getStatoFormattato(stato, sospensioneCausa) {
    if (stato === 'sospeso') {
        return sospensionePerMaltempo(sospensioneCausa) ? '🌧️ Rinviato' : '⏸️ Sospeso';
    }
    const stati = {
        'da_pianificare': '📝 Da pianificare',
        'assegnato': '📋 Assegnato',
        'in_corso': '🔄 In corso',
        'in_standby': '⏸️ Sospeso per assenza',
        'completato': '✅ Completato',
        'completato_da_approvare': '⏳ In attesa approvazione',
        'annullato': '❌ Annullato',
        'attivo': '🔄 In corso'
    };
    return stati[stato] || stato;
}

/**
 * Ottieni stato progresso formattato
 * @param {string} statoProgresso - Stato progresso lavoro
 * @param {{ statoLavoro?: string }} [options]
 * @returns {string} Stato progresso formattato con emoji
 */
export function getStatoProgressoFormattato(statoProgresso, options) {
    const statoLavoro = options && options.statoLavoro;
    const completato = statoLavoro === 'completato' || statoLavoro === 'completato_da_approvare';
    if (statoProgresso === 'in_ritardo' && completato) {
        return 'Completato in ritardo';
    }
    const stati = {
        'in_ritardo': '🔴 In ritardo',
        'in_tempo': '🟢 In tempo',
        'in_anticipo': '🚀 In anticipo'
    };
    return stati[statoProgresso] || statoProgresso || '';
}

/**
 * Calcola stato progresso lavoro (in_anticipo/in_tempo/in_ritardo)
 * @param {Object} lavoro - Oggetto lavoro con dataInizio, durataPrevista, superficieTotaleLavorata
 * @param {Object} terreno - Oggetto terreno con superficie
 * @returns {string|null} Stato progresso: 'in_anticipo', 'in_tempo', 'in_ritardo', o null se non calcolabile
 */
export function calcolaStatoProgresso(lavoro, terreno) {
    if (!lavoro || ['sospeso', 'sospeso_assenza', 'in_standby', 'annullato', 'completato'].includes(lavoro.stato)) {
        return null;
    }
    if (!lavoro.dataInizio || !lavoro.durataPrevista) {
        return null;
    }

    const giorniEffettivi = calcolaGiorniEffettiviLavoro(lavoro);

    if (giorniEffettivi == null || giorniEffettivi === 0) {
        return null; // Lavoro non ancora iniziato o date mancanti
    }
    
    const superficieTotale = terreno?.superficie || 0;
    const superficieLavorata = lavoro.superficieTotaleLavorata || lavoro.superficieLavorata || 0;
    const percentualeCompletamento = superficieTotale > 0 ? (superficieLavorata / superficieTotale * 100) : 0;
    // Giorni già conclusi: oggi conta nel «giorno X di N» ma non è ancora consumato.
    const percentualeTempo = ((giorniEffettivi - 1) / lavoro.durataPrevista) * 100;
    const tolleranza = 10; // Tolleranza del 10%
    
    let stato;
    if (percentualeCompletamento > percentualeTempo + tolleranza) {
        stato = 'in_anticipo';
    } else if (percentualeCompletamento < percentualeTempo - tolleranza) {
        stato = 'in_ritardo';
    } else {
        stato = 'in_tempo';
    }
    return statoProgressoCoerenteConCalendario(stato, giorniEffettivi, lavoro.durataPrevista);
}

// ============================================
// FUNZIONI UTILITY CONTO TERZI
// ============================================

/**
 * Titolo header Gestione Lavori in modalità Conto Terzi, in base a `?stato=` dell'URL.
 * @param {string|URLSearchParams|null} [statoOrSearch] stato (es. 'in_corso') oppure query string/URLSearchParams
 * @returns {string}
 */
export function getTitoloLavoriContoTerzi(statoOrSearch) {
    let stato = statoOrSearch;
    if (statoOrSearch && typeof statoOrSearch === 'object' && typeof statoOrSearch.get === 'function') {
        stato = statoOrSearch.get('stato');
    } else if (typeof statoOrSearch === 'string' && statoOrSearch.indexOf('stato=') !== -1) {
        stato = new URLSearchParams(statoOrSearch.charAt(0) === '?' ? statoOrSearch.slice(1) : statoOrSearch).get('stato');
    }
    switch (stato) {
        case 'in_corso':
            return '📋 Lavori in corso – Conto Terzi';
        case 'completato':
            return '📋 Lavori completati – Conto Terzi';
        case 'da_pianificare':
        default:
            return '📋 Lavori da pianificare – Conto Terzi';
    }
}

/**
 * Applica stili per modalità Conto Terzi
 */
export function applyContoTerziStyles() {
    const header = document.querySelector('.header');
    if (header) {
        header.classList.add('conto-terzi-mode');
        header.style.background = 'linear-gradient(135deg, #1976D2 0%, #1565C0 100%)';
    }
    
    const container = document.querySelector('.container');
    if (container) {
        container.classList.add('conto-terzi-mode');
    }
    
    // Aggiorna titolo se necessario
    const headerTitle = header?.querySelector('h1');
    if (headerTitle && headerTitle.textContent.includes('Gestione Lavori')) {
        headerTitle.textContent = getTitoloLavoriContoTerzi(typeof window !== 'undefined' ? window.location.search : null);
    }
    
    // Aggiorna stili bottoni primari
    const primaryButtons = document.querySelectorAll('.btn-primary');
    primaryButtons.forEach(btn => {
        if (!btn.closest('.modal')) {
            btn.style.background = 'rgba(255,255,255,0.2)';
        }
    });
    
    // Aggiorna stili modal
    const modalPrimaryButtons = document.querySelectorAll('.modal .btn-primary');
    modalPrimaryButtons.forEach(btn => {
        btn.style.background = '#1976D2';
    });
    
    // Aggiorna stat cards principali
    const statCards = document.querySelectorAll('.stat-card:not(.secondary):not(.warning):not(.danger)');
    statCards.forEach(card => {
        if (!card.closest('.stats-header')) {
            card.style.background = 'linear-gradient(135deg, #1976D2 0%, #1565C0 100%)';
        }
    });
}/**
 * Aggiorna link dashboard per modalità Conto Terzi
 */
export function updateDashboardLink() {
    const dashboardLink = document.getElementById('dashboard-link');
    if (dashboardLink) {
        dashboardLink.href = '../../modules/conto-terzi/views/conto-terzi-home-standalone.html';
    }
}

const LAVORO_CT_LOCK_FIELD_IDS = [
    'lavoro-nome',
    'lavoro-terreno',
    'lavoro-categoria-principale',
    'lavoro-sottocategoria',
    'lavoro-tipo-lavoro'
];

/**
 * Blocca campi già noti dal preventivo CT (da_pianificare).
 * @param {Object} lavoro
 */
export function applyLavoroFormContoTerziDaPianificareLock(lavoro) {
    if (!lavoro || lavoro.stato !== 'da_pianificare' || !lavoro.clienteId || !lavoro.preventivoId) {
        resetLavoroFormContoTerziLock();
        return;
    }

    LAVORO_CT_LOCK_FIELD_IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        if (el.tagName === 'SELECT') {
            el.disabled = true;
        } else {
            el.readOnly = true;
        }
    });

    let hint = document.getElementById('lavoro-ct-preventivo-hint');
    if (!hint) {
        hint = document.createElement('p');
        hint.id = 'lavoro-ct-preventivo-hint';
        hint.style.cssText = 'color:#1565C0;font-size:12px;margin:0 0 12px 0;padding:8px 10px;background:#E3F2FD;border-radius:6px;';
        const form = document.getElementById('lavoro-form');
        if (form && form.firstChild) {
            form.insertBefore(hint, form.firstChild);
        }
    }
    hint.textContent = 'Dati da preventivo conto terzi: completa data, assegnazione e macchine.';
    hint.style.display = 'block';
}

/**
 * Ripristina editabilità campi form lavoro dopo chiusura modal CT.
 */
export function resetLavoroFormContoTerziLock() {
    LAVORO_CT_LOCK_FIELD_IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.disabled = false;
        el.readOnly = false;
    });
    const hint = document.getElementById('lavoro-ct-preventivo-hint');
    if (hint) hint.style.display = 'none';
}
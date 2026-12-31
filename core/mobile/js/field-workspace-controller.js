import {
    getAuthInstance,
    getDb,
    onAuthStateChanged,
    getDoc,
    doc,
    collection,
    getDocs,
    addDoc,
    updateDoc,
    query,
    where,
    serverTimestamp,
    Timestamp,
    signOut
} from '../../services/firebase-service.js';
import { resolveAuthUserWithRetry, loginPageUrl, waitForStandaloneReady } from '../../js/simulator-standalone-page.js';
import { formatOreNette } from '../../js/attivita-utils.js';
import { showAlert } from '../../js/gfv-page-utils.js';
import {
    voceCambiaAziendaVisibile,
    menuCampoAbilitato,
} from './field-menu-visibility.js';
import { urlDettaglioLavoroIncorporato } from './field-lavori-embed.js';
import { pulisciNoteDaIdTecnici } from '../../../shared/js/note-agricole.js';
import {
    creaSegnalatoreRiquadroOre,
    esitoRiquadroOreSuErrore,
    giornoRiquadroOre,
    testoRiquadroOreNonDisponibile,
    vistaOreGiornoInAttesa
} from './field-ore-riquadro.js';
import { scegliSuggerimentoRapido } from '../../js/field-suggerimento-lavoro.js';
import { eLavoroSospeso } from '../../js/tony/tony-ora-lavoro-match.js';
import { CHIAVE_RIMBALZI_INGRESSO, scriviIndizioIngresso, pulisciIndizioIngresso, decidiGuardiaWorkspace } from '../../js/tony/tony-ingresso-login.js';
import { conTimeout, prossimaAttesaRiprova } from '../../js/tony/tony-attesa-riprova.js';
import {
    righeGiornoDopoEliminazione,
    righeGiornoDopoSalvataggio
} from '../../js/tony/tony-riepilogo-giorno.js';
import {
    salvaNuovaOra,
    modificaOraPropria,
    eliminaOraPropria,
    caricaOreUtenteGiorno,
    validaOraContesto,
    rifiutaOraContesto,
    LETTURE_ORE_IN_GRUPPO
} from '../../services/ore-service.js';
import { eseguiConLimite } from '../../services/esegui-con-limite.js';
import {
    permessiOra,
    formattaOreMinuti,
    sommaOreNette,
    chiaveGiornoOra,
    dataMezzanotteLocale,
    trovaSovrapposizioni,
    etichettaStatoAttualeOra,
    formatTracciaOra,
    formattaGiornoBreve,
    testoErroreSalvataggioOre,
    esitoControlloSovrapposizione,
    chiValidaOra,
    messaggioOraSegnataConSuccesso,
    calcolaOreNette,
    mezzoDaLavoroPerSegnaturaOre,
    oreMacchinaDaSalvare
} from '../../services/ore-operai-logic.js';

import { registraServiceWorker } from '../../js/app-update.js';
import { scegliLavoroPredefinitoGuasto } from '../../js/field-guasti-access.js';
import {
    fetchLavoriDocumentsForFieldUser,
    resolveCaposquadraIdsForOperaio,
    isLavoroSegnabileOperaio,
    isLavoroVisibileOperaioCampo,
    resolveSegnaturaOreRoleFlags,
    resolveFieldWorkspaceLavoriRoleFlags,
    sliceOperaioLavoriWindow,
} from '../../services/manodopera-lavori-scope.js';
import {
    lavoroSelezionabilePerOre,
    componiEtichettaLavoroOre
} from '../../services/ore-lavoro-selezionabile.js';
import { fetchOperaioIdsForCaposquadraSquadre } from '../../services/comunicazioni-squadra-service.js';
import { segnalaAssenza } from '../../services/manodopera-assenze-service.js';
import { lavoriCandidatiAssenza } from '../../services/assenza-lavori-giorno-logic.js';
import { toGiornoKey } from '../../config/manodopera-assenze-config.js';
import {
    lavoroHaSostitutoAttivo,
    resolveAssenzaSostitutoDisplay
} from '../../services/lavoro-sostituto-context.js';
import {
    confermeIncludesUser,
    isComunicazioneAttivaPerData,
    formatComunicazioneLuogo,
    formatComunicazioneTesto,
    caposquadraIdsForQuery,
    primaryManodoperaUserId,
    comunicazioneVisibilePerOperaio,
    normalizeDestinatariIds,
    partitionComunicazioniRicevuteOperaio,
    partitionComunicazioniInviateCapo,
    countConfermePendentiInvio,
    buildComunicazioneConfermeRicezioneRows,
    indexManodoperaUserInMap,
} from '../../services/comunicazioni-squadra-utils.js';
import {
    collectLiveLavoroIdSet,
    comunicazioneRiferisceLavoroInesistente
} from '../../services/lavoro-delete-cascade.js';
import { isOraDelCaposquadraSuLavoroSquadra } from '../../services/manodopera-ore-validazione-scope.js';
import { syncMezziLavoroCampo, syncPienoCampoSection, testoSegnapostoPieno } from './pieno-campo-ui.js';
import { mostraMiscelaCampo } from '../../../shared/js/registro-trattamenti-campo.js';
import { fraseConteggio } from '../../../shared/js/plurale-it.js';
import { isLavoroSolaLettura, MESSAGGIO_ORE_SOLA_LETTURA } from '../../../shared/js/storico-sola-lettura.js';
import { applicaLingua } from './field-ui-i18n-dom.js';
import {
    t,
    leggiLinguaCampo,
    salvaLinguaCampo,
    normalizzaLingua,
    FIELD_UI_LANG_OPTIONS
} from '../../services/field-ui-i18n.js';

registraServiceWorker('../../service-worker.js');

const {
    normalizeRoles,
    hasAnyRole
} = window.GFVDashboardUtils || {};

const statusEl = document.getElementById('field-mobile-status');
const swiperEl = document.getElementById('field-swiper');
const dotsEl = document.getElementById('slide-dots');
const btnPrevEl = document.getElementById('btn-prev-slide');
const btnNextEl = document.getElementById('btn-next-slide');
const selectedWorkEl = document.getElementById('selected-work');
const quickWorkSelectEl = document.getElementById('quick-work-select');
const gpsSuggestionEl = document.getElementById('gps-suggestion');
const quickFormEl = document.getElementById('quick-communication-form');
const quickStatusEl = document.getElementById('quick-comm-status');
const refreshWorksBtnEl = document.getElementById('btn-refresh-works');
const quickHoursFormEl = document.getElementById('quick-hours-form');
const hoursStatusEl = document.getElementById('hours-save-status');
const oreGiornoBoxEl = document.getElementById('ore-giorno-riepilogo');
const oreSovrapposizioneEl = document.getElementById('ore-sovrapposizione-msg');
const oreAnnullaModificaEl = document.getElementById('ore-annulla-modifica');
const hoursValueEl = document.getElementById('ora-net-hours');
const oraDataEl = document.getElementById('ora-data');
const oraFuoriFinestraEl = document.getElementById('ora-fuori-finestra');
const oraStartEl = document.getElementById('ora-start');
const oraEndEl = document.getElementById('ora-end');
const oraBreakEl = document.getElementById('ora-break');
const oraNoteEl = document.getElementById('ora-note');
const lavoriDetailFrameEl = document.getElementById('lavori-detail-frame');
const statsEmbedFrameEl = document.getElementById('stats-embed-frame');
const guastoEmbedFrameEl = document.getElementById('guasto-embed-frame');
const btnIngrandisciLavoroEl = document.getElementById('btn-ingrandisci-lavoro');
const segnalaRiquadroOreNonLeggibile = creaSegnalatoreRiquadroOre((messaggio, passo, codice) => {
    console.warn(messaggio, passo, codice);
});
const squadListEl = document.getElementById('squad-members-list');
const inlineTeamSectionEl = document.getElementById('inline-team-section');
const inlineValidateHoursSectionEl = document.getElementById('inline-validate-hours-section');
const inlineSegnalaAssenzaSectionEl = document.getElementById('inline-segnala-assenza-section');
const segnalaAssenzaFormEl = document.getElementById('segnala-assenza-form');
const assenzaSegnalaOperaioEl = document.getElementById('assenza-segnala-operaio');
const assenzaSegnalaGiornoEl = document.getElementById('assenza-segnala-giorno');
const assenzaSegnalaStatusEl = document.getElementById('assenza-segnala-status');
const lavoroSostitutoBannerEl = document.getElementById('lavoro-sostituto-banner');
const lavoroNoteBannerEl = document.getElementById('lavoro-note-banner');
const pendingHoursListEl = document.getElementById('pending-hours-list');
const pendingHoursAllListEl = document.getElementById('pending-hours-all-list');
const btnRefreshPendingHoursEl = document.getElementById('btn-refresh-pending-hours');
const fieldSwitchTenantButtonEl = document.getElementById('field-switch-tenant-button');
const fieldLogoutButtonEl = document.getElementById('field-logout-button');
const sentCommunicationsListEl = document.getElementById('sent-communications-list');
const receivedCommunicationsListEl = document.getElementById('received-communications-list');
const sentCommunicationsHistoryEl = document.getElementById('sent-communications-history');
const receivedCommunicationsHistoryEl = document.getElementById('received-communications-history');
const toggleSentCommunicationsHistoryEl = document.getElementById('toggle-sent-communications-history');
const toggleReceivedCommunicationsHistoryEl = document.getElementById('toggle-received-communications-history');
const operaioModalEl = document.getElementById('operaio-contact-modal');
const operaioContactNameEl = document.getElementById('operaio-contact-name');
const operaioContactSubEl = document.getElementById('operaio-contact-sub');
const operaioContactCallEl = document.getElementById('operaio-contact-call');
const operaioContactMailEl = document.getElementById('operaio-contact-mail');
const btnOpenOptionsEl = document.getElementById('btn-open-options');
const optionsMenuEl = document.getElementById('field-options-menu');
const fieldToolbarUserEl = document.getElementById('field-toolbar-user');
const fieldToolbarUserNameEl = document.getElementById('field-toolbar-user-name');
const fieldToolbarUserRolesEl = document.getElementById('field-toolbar-user-roles');

let currentUserData = null;
let currentUser = null;
let currentTenantId = null;
let activeSlides = [];
let currentSlideIndex = 0;
/** Finché lo scroll di goToSlide è in corso, syncSlideFromScroll non deve annullare Segna ore. */
let ignoreSlideSyncFromScrollUntil = 0;
let cachedWorks = [];
let cachedWorksForTony = [];
/** Tutti i lavori caricati (anche sola lettura), con terreno agganciato — per permessi ore del giorno. */
let cachedLavoriById = new Map();
let fieldWorkspaceInitializedForUid = null;
let selectedWork = null;
let userIsCaposquadra = false;
let lastSquadMembers = [];
let lastSquadLabel = 'Squadra';
let lastSquadMeta = null;
let lastSquadDisegnati = [];
let lastSquadDocs = [];

function etichettaSquadraBase() {
    if (!lastSquadMeta) return t('squad.fallbackName', linguaCorrente());
    if (lastSquadMeta.count <= 1) return lastSquadMeta.nome || t('squad.fallbackName', linguaCorrente());
    return t('squad.many', linguaCorrente(), { n: lastSquadMeta.count });
}

function etichettaSquadraVisibile() {
    const base = etichettaSquadraBase();
    const raw = selectedWork && selectedWork.raw;
    if (raw && lavoroHaSostitutoAttivo(raw)) {
        return t('squad.withSubstitute', linguaCorrente(), { label: base });
    }
    return base;
}
let userIsOperaio = false;
let workspacePronto = false;
let menuNumeroAziende = 0;
let statsEmbedTimer = null;
let editingOraId = '';
let editingOraLavoroId = '';
let oreGiornoRows = [];
let oreGiornoRowsGiorno = '';
let oreCompagneCapo = [];
let currentPendingHours = [];
let currentAllPendingHours = [];
let pullTouchStartY = 0;
let pullTouchStartX = 0;
let pendingFocusLavoroIdFromUrl = null;
let pendingOpenSlideFromUrl = null;

function selectedWorkStorageKey() {
    const uid = currentUser && currentUser.uid;
    return uid ? `gfv_mobile_selected_work_id:${uid}` : '';
}

function readSavedSelectedWorkId() {
    try {
        const key = selectedWorkStorageKey();
        return key ? (localStorage.getItem(key) || '') : '';
    } catch (e) {
        return '';
    }
}

function writeSavedSelectedWorkId(value) {
    try {
        const key = selectedWorkStorageKey();
        if (!key || !value) return;
        localStorage.setItem(key, value);
        localStorage.removeItem('gfv_mobile_selected_work_id');
    } catch (e) {
        // ignore
    }
}
let receivedCommunicationsHistoryExpanded = false;
let sentCommunicationsHistoryExpanded = false;

function setStatus(text, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.style.color = isError ? '#fecaca' : 'rgba(255, 255, 255, 0.92)';
    const readyText = t('status.ready', linguaCorrente());
    const isReady = !isError && String(text || '') === readyText;
    statusEl.dataset.ready = isReady ? '1' : '0';
    const desktop = typeof window !== 'undefined'
        && window.matchMedia
        && window.matchMedia('(min-width: 769px)').matches;
    statusEl.hidden = !!(isReady && desktop);
}

/** Link guida: solo capitolo Operaio o Caposquadra (nessun tab Manager / intro condivisa). */
function updateFieldDocumentationGuideLink() {
    const a = document.getElementById('field-documentation-guide-link');
    if (!a) return;
    const ruolo = userIsCaposquadra ? 'caposquadra' : 'operaio';
    const qs = new URLSearchParams();
    qs.set('ruolo', ruolo);
    qs.set('soloRuolo', '1');
    a.href = `../../documentazione-utente/guida-manodopera-utente.html?${qs.toString()}`;
}

function storageCampo() {
    try {
        return localStorage;
    } catch (error) {
        return null;
    }
}

function linguaCorrente() {
    return leggiLinguaCampo(storageCampo());
}

function disegnaElencoLingue() {
    const list = document.getElementById('field-lang-list');
    if (!list || list.dataset.pronto === '1') return;
    list.dataset.pronto = '1';
    FIELD_UI_LANG_OPTIONS.forEach((voce) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-field-lang', voce.code);
        btn.style.cssText = 'display:flex;align-items:center;gap:12px;width:100%;min-height:48px;padding:12px 16px;font-size:18px;text-align:left;border:0;border-radius:8px;background:transparent;cursor:pointer;';
        const flag = document.createElement('span');
        flag.textContent = voce.flag;
        flag.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span');
        name.textContent = voce.name;
        const mark = document.createElement('span');
        mark.className = 'field-lang-check';
        mark.style.marginLeft = 'auto';
        btn.append(flag, name, mark);
        btn.addEventListener('click', () => {
            impostaLinguaCampo(voce.code);
            chiudiDialogoLingua();
        });
        list.appendChild(btn);
    });
    aggiornaPulsantiLingua(linguaCorrente());
}

function apriDialogoLingua() {
    const dlg = document.getElementById('field-lang-dialog');
    if (!dlg) return;
    disegnaElencoLingue();
    aggiornaPulsantiLingua(linguaCorrente());
    dlg.hidden = false;
    dlg.style.display = 'flex';
}

function chiudiDialogoLingua() {
    const dlg = document.getElementById('field-lang-dialog');
    if (!dlg) return;
    dlg.hidden = true;
    dlg.style.display = '';
}

function aggiornaPulsantiLingua(lang) {
    const list = document.getElementById('field-lang-list');
    if (!list) return;
    const lingua = normalizzaLingua(lang);
    list.querySelectorAll('[data-field-lang]').forEach((btn) => {
        const attivo = btn.getAttribute('data-field-lang') === lingua;
        btn.setAttribute('aria-pressed', attivo ? 'true' : 'false');
        const mark = btn.querySelector('.field-lang-check');
        if (mark) mark.textContent = attivo ? '✓' : '';
    });
}

function impostaLinguaCampo(lang) {
    const lingua = salvaLinguaCampo(lang, storageCampo());
    applicaLingua(lingua);
    aggiornaPulsantiLingua(lingua);
    updateNavButtons();
    if (currentUserData) {
        const displayName = `${currentUserData.nome || ''} ${currentUserData.cognome || ''}`.trim()
            || (currentUser && currentUser.email) || '';
        updateFieldHeaderUser(displayName, currentUserData.ruoli, nomeAziendaWorkspace);
    }
    ridisegnaTestiInMemoria();
    avvisaIframeGuasto(lingua);
}

function avvisaIframeGuasto(lingua) {
    const frame = document.getElementById('guasto-embed-frame');
    if (!frame || !frame.contentWindow) return;
    try {
        frame.contentWindow.postMessage({ type: 'gfv-field-lang', lang: lingua }, window.location.origin);
    } catch (error) {
        /* iframe non ancora pronto */
    }
}

function ridisegnaTestiInMemoria() {
    const retry = document.getElementById('btn-retry-lavori');
    if (retry) retry.textContent = t('lavoro.retry', linguaCorrente());
    const wrap = document.getElementById('field-lavori-detail-wrap');
    const ingrandisci = document.getElementById('btn-ingrandisci-lavoro');
    if (ingrandisci && wrap && wrap.classList.contains('ingrandito')) {
        ingrandisci.textContent = t('lavoro.shrink', linguaCorrente());
    }
    if (cachedWorks.length) {
        populateWorkSelectors(cachedWorks);
        pickGpsSuggestion(cachedWorks);
    }
    if (lastSquadDisegnati.length || lastSquadMembers.length) {
        const disegnati = lastSquadDisegnati.length ? lastSquadDisegnati : lastSquadMembers;
        renderSquadList(etichettaSquadraVisibile(), disegnati);
        populateAssenzaSegnalaOperaiSelect(lastSquadMembers);
    }
    renderPendingHours();
    renderAllPendingHours();
    if (oreGiornoBoxEl && oreGiornoBoxEl.getAttribute('data-pronto') === '1' && oreGiornoBoxEl.getAttribute('data-state') !== 'loading') {
        dipingiOreGiorno(oreGiornoRows, 'ready', oreGiornoRowsGiorno);
    }
    setOreSubmitMode(Boolean(editingOraId));
    const pienoSel = document.getElementById('pieno-prodotto');
    if (pienoSel && pienoSel.options[0] && !pienoSel.options[0].value) {
        pienoSel.options[0].textContent = testoSegnapostoPieno(pienoSel.dataset.pienoPlaceholder || 'pieno.loading');
    }
}

function formatRoleLabelsItalian(roles) {
    if (!Array.isArray(roles) || roles.length === 0) return '';
    const lingua = linguaCorrente();
    const map = {
        operaio: t('ruolo.operaio', lingua),
        caposquadra: t('ruolo.caposquadra', lingua),
        manager: t('ruolo.manager', lingua),
        amministratore: t('ruolo.amministratore', lingua)
    };
    return roles.map((r) => {
        const key = String(r || '').toLowerCase();
        if (map[key]) return map[key];
        const s = String(r || '').trim();
        if (!s) return '';
        return s.charAt(0).toUpperCase() + s.slice(1);
    }).filter(Boolean).join(' · ');
}

function updateFieldHeaderUser(displayName, roles, nomeAzienda) {
    if (!fieldToolbarUserEl || !fieldToolbarUserNameEl || !fieldToolbarUserRolesEl) return;
    const name = (displayName || '').trim() || t('ruolo.account', linguaCorrente());
    fieldToolbarUserNameEl.textContent = name;
    const rolesText = formatRoleLabelsItalian(roles);
    const azienda = String(nomeAzienda || '').trim();
    const ruolo = rolesText || t('ruolo.fieldUser', linguaCorrente());
    fieldToolbarUserRolesEl.textContent = azienda ? `${azienda} · ${ruolo}` : ruolo;
    fieldToolbarUserEl.hidden = false;
}

function readBootParamsFromUrl() {
    try {
        const params = new URLSearchParams(window.location.search || '');
        pendingFocusLavoroIdFromUrl = params.get('focusLavoroId') || null;
        pendingOpenSlideFromUrl = params.get('openSlide') || null;
    } catch (error) {
        pendingFocusLavoroIdFromUrl = null;
        pendingOpenSlideFromUrl = null;
    }
}

function getTodayIsoDate() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function pulisciPreferenzaClassicCampo() {
    try {
        const key = (window.GFVDashboardUtils && window.GFVDashboardUtils.FIELD_WORKSPACE_PREF_KEY) || 'gfv_field_workspace_pref';
        if (localStorage.getItem(key) === 'classic') localStorage.removeItem(key);
    } catch (error) { /* ignore */ }
}

async function resolveCurrentTenantId(userData) {
    if (!userData) return null;
    const { resolveTenantIdForUser } = await import('../../services/tenant-service.js');
    return resolveTenantIdForUser(userData);
}

function setupSlidesForRole(isCaposquadra) {
    const allSlides = Array.from(swiperEl.querySelectorAll('.field-slide'));
    allSlides.forEach((slide) => {
        const isCapoOnly = slide.classList.contains('capo-only');
        const isOperaioOnly = slide.classList.contains('operaio-only');
        if (isCapoOnly && !isCaposquadra) {
            slide.hidden = true;
        } else if (isOperaioOnly && isCaposquadra) {
            slide.hidden = true;
        } else {
            slide.hidden = false;
        }
    });
    activeSlides = allSlides.filter((slide) => !slide.hidden);
}

function renderDots() {
    if (!dotsEl) return;
    dotsEl.innerHTML = activeSlides.map((_, idx) => (
        `<span class="slide-dot${idx === currentSlideIndex ? ' active' : ''}" data-dot-index="${idx}"></span>`
    )).join('');
}

function updateNavButtons() {
    if (btnPrevEl) btnPrevEl.disabled = currentSlideIndex <= 0;
    if (btnNextEl) {
        const isLast = currentSlideIndex >= activeSlides.length - 1;
        btnNextEl.textContent = isLast ? t('nav.done', linguaCorrente()) : t('nav.next', linguaCorrente());
    }
}

function nascondiAvanzamentoStatistiche() {
    const el = document.getElementById('stats-avanzamento');
    if (el) el.hidden = true;
}

function mostraAvanzamentoStatistiche() {
    const el = document.getElementById('stats-avanzamento');
    if (el) el.hidden = false;
}

function annullaTimerStatistiche() {
    if (statsEmbedTimer) {
        clearTimeout(statsEmbedTimer);
        statsEmbedTimer = null;
    }
}

function mostraFallbackStatistiche() {
    const box = document.getElementById('stats-embed-fallback');
    if (box) box.hidden = false;
    nascondiAvanzamentoStatistiche();
}

function nascondiFallbackStatistiche() {
    const box = document.getElementById('stats-embed-fallback');
    if (box) box.hidden = true;
}

function ensureStatsEmbedLoaded() {
    if (!statsEmbedFrameEl || statsEmbedFrameEl.dataset.loaded === '1') return;
    statsEmbedFrameEl.dataset.loaded = '1';
    delete statsEmbedFrameEl.dataset.ready;
    nascondiFallbackStatistiche();
    mostraAvanzamentoStatistiche();
    annullaTimerStatistiche();
    const riprova = statsEmbedFrameEl.dataset.retry || '';
    const extra = riprova ? `&riprova=${encodeURIComponent(riprova)}` : '';
    statsEmbedFrameEl.src = `statistiche-lavoratore-standalone.html?embed=mobile${extra}`;
    statsEmbedTimer = setTimeout(() => {
        statsEmbedTimer = null;
        if (!statsEmbedFrameEl || statsEmbedFrameEl.dataset.ready === '1') return;
        mostraFallbackStatistiche();
    }, 15000);
}

function ricaricaStatistiche() {
    if (!statsEmbedFrameEl) return;
    delete statsEmbedFrameEl.dataset.loaded;
    delete statsEmbedFrameEl.dataset.ready;
    statsEmbedFrameEl.dataset.retry = String(Date.now());
    ensureStatsEmbedLoaded();
}

function onMessaggioStatistiche(event) {
    if (event.origin !== window.location.origin) return;
    if (!statsEmbedFrameEl || event.source !== statsEmbedFrameEl.contentWindow) return;
    const tipo = event.data && event.data.type;
    if (tipo === 'gfv-stats-ready') {
        statsEmbedFrameEl.dataset.ready = '1';
        annullaTimerStatistiche();
        nascondiFallbackStatistiche();
        nascondiAvanzamentoStatistiche();
    } else if (tipo === 'gfv-stats-failed') {
        annullaTimerStatistiche();
        mostraFallbackStatistiche();
    }
}

function urlSchedaGuastoCampo(lavoroId) {
    const base = '../admin/segnalazione-guasti-standalone.html?from=field&embed=1';
    const id = String(lavoroId || '').trim();
    if (!id) return base;
    return base + '&lavoroId=' + encodeURIComponent(id);
}

function bozzaGuastoAperta(frame) {
    try {
        return Boolean(frame && frame.contentWindow && frame.contentWindow.__gfvFormSporco);
    } catch (error) {
        return false;
    }
}

function mostraFallbackGuasto() {
    const box = document.getElementById('guasto-embed-fallback');
    if (box) box.hidden = false;
}

function nascondiFallbackGuasto() {
    const box = document.getElementById('guasto-embed-fallback');
    if (box) box.hidden = true;
}

function ensureGuastoEmbedLoaded() {
    if (!guastoEmbedFrameEl) return;
    const lavoroId = String(idLavoroSelezionatoOSalvato() || '').trim();
    const giaCaricato = guastoEmbedFrameEl.dataset.loaded === '1';
    const srcAttuale = String(guastoEmbedFrameEl.getAttribute('src') || guastoEmbedFrameEl.src || '');
    if (giaCaricato && srcAttuale && srcAttuale !== 'about:blank' && bozzaGuastoAperta(guastoEmbedFrameEl)) return;
    const giaQuesto = giaCaricato
        && srcAttuale
        && srcAttuale !== 'about:blank'
        && (guastoEmbedFrameEl.dataset.lavoroId || '') === lavoroId;
    if (giaQuesto) return;
    nascondiFallbackGuasto();
    guastoEmbedFrameEl.dataset.loaded = '1';
    guastoEmbedFrameEl.dataset.lavoroId = lavoroId;
    guastoEmbedFrameEl.src = urlSchedaGuastoCampo(lavoroId);
    if (guastoEmbedTimer) clearTimeout(guastoEmbedTimer);
    guastoEmbedTimer = setTimeout(() => {
        guastoEmbedTimer = null;
        try {
            const href = guastoEmbedFrameEl && guastoEmbedFrameEl.contentWindow
                ? String(guastoEmbedFrameEl.contentWindow.location.href || '')
                : '';
            if (!href || href === 'about:blank') mostraFallbackGuasto();
        } catch (error) {
            /* cross-origin: la scheda è partita */
        }
    }, 8000);
}

function ricaricaGuastoEmbed() {
    if (!guastoEmbedFrameEl) return;
    delete guastoEmbedFrameEl.dataset.loaded;
    guastoEmbedFrameEl.src = '';
    ensureGuastoEmbedLoaded();
}

function osservaSlideGuasto() {
    const slide = document.querySelector('.field-slide[data-slide-title="Guasto"]');
    if (!slide || typeof IntersectionObserver !== 'function') {
        const attiva = document.querySelector('.field-slide[data-slide-title="Guasto"]');
        if (attiva) ensureGuastoEmbedLoaded();
        return;
    }
    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) ensureGuastoEmbedLoaded();
        });
    }, { threshold: 0.35 });
    observer.observe(slide);
}

function osservaSlideStatistiche() {
    const slide = document.querySelector('.field-slide[data-slide-title="Statistiche"]');
    if (!slide || typeof IntersectionObserver !== 'function') {
        const attiva = document.querySelector('.field-slide[data-slide-title="Statistiche"]');
        if (attiva) ensureStatsEmbedLoaded();
        return;
    }
    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) ensureStatsEmbedLoaded();
        });
    }, { threshold: 0.35 });
    observer.observe(slide);
}

function slideStatisticheVisibileOAttiva() {
    const slideAttiva = activeSlides[currentSlideIndex];
    if (slideAttiva && String(slideAttiva.dataset.slideTitle || '').trim() === 'Statistiche') {
        return true;
    }
    const slide = document.querySelector('.field-slide[data-slide-title="Statistiche"]');
    if (!slide || slide.hidden) return false;
    const rect = slide.getBoundingClientRect();
    const larghezzaVista = window.innerWidth || 0;
    return rect.width > 0 && rect.right > 0 && rect.left < larghezzaVista;
}

function lavoroPredefinitoCampo(works) {
    const lista = Array.isArray(works) ? works : [];
    if (!lista.length) return null;
    const scelto = scegliLavoroPredefinitoGuasto(lista.map((w) => (w && w.raw) || w));
    if (!scelto || scelto.id == null) return lista[0];
    return lista.find((w) => w && String(w.id) === String(scelto.id)) || lista[0];
}

function maybeLoadEmbedsForSlide(slideTitle) {
    const title = String(slideTitle || '').trim();
    if (title === 'Statistiche') {
        ensureStatsEmbedLoaded();
    }
    if (title === 'Guasto') {
        ensureGuastoEmbedLoaded();
    }
    if (title === 'Ore') {
        updateLavoriDetailEmbed(true);
    }
}

function avvisaTonySeEsceDalleOre(prevTitle, nextTitle) {
    const prima = String(prevTitle || '').trim().toLowerCase();
    const dopo = String(nextTitle || '').trim().toLowerCase();
    if (prima === 'ore' && dopo !== 'ore' && typeof window.__tonySegnaOreAnnulla === 'function') {
        window.__tonySegnaOreAnnulla('cambio-pagina');
    }
}

function goToSlide(index) {
    const bounded = Math.max(0, Math.min(index, activeSlides.length - 1));
    const slide = activeSlides[bounded];
    if (!slide || !swiperEl) return;
    const titoloPrima = activeSlides[currentSlideIndex]?.dataset?.slideTitle;
    currentSlideIndex = bounded;
    avvisaTonySeEsceDalleOre(titoloPrima, slide.dataset.slideTitle);
    // Ignora syncSlideFromScroll durante lo scroll fluido: altrimenti la posizione
    // intermedia riporta la slide di partenza e azzera la durata in sospeso (cambio-pagina).
    ignoreSlideSyncFromScrollUntil = Date.now() + 900;
    swiperEl.scrollTo({ left: slide.offsetLeft, behavior: 'smooth' });
    renderDots();
    updateNavButtons();
    maybeLoadEmbedsForSlide(slide.dataset.slideTitle);
}

function findSlideIndexByToken(token) {
    if (!token || activeSlides.length === 0) return -1;
    const normalized = String(token).trim().toLowerCase();
    return activeSlides.findIndex((slide) => {
        const title = String(slide.dataset.slideTitle || '').trim().toLowerCase();
        if (normalized === 'dettaglio-lavoro' || normalized === 'lavoro-selezionato') {
            return title === 'ore';
        }
        if (normalized === 'ore' || normalized === 'segna-ore') {
            return title === 'ore';
        }
        if (normalized === 'lavoro') {
            return title === 'lavoro';
        }
        if (normalized === 'comunicazioni') {
            return title === 'comunicazioni';
        }
        if (normalized === 'valida-ore' || normalized === 'validazione-ore' || normalized === 'validazione') {
            return title === 'valida ore';
        }
        if (normalized === 'statistiche' || normalized === 'statistiche-lavoratore' || normalized === 'statistiche lavoratore') {
            return title === 'statistiche';
        }
        if (normalized === 'guasto' || normalized === 'segnala-guasto' || normalized === 'segnalazione-guasti' || normalized === 'segnalazione guasti') {
            return title === 'guasto';
        }
        return title === normalized;
    });
}

function syncSlideFromScroll() {
    if (!swiperEl || activeSlides.length === 0) return;
    if (Date.now() < ignoreSlideSyncFromScrollUntil) return;
    const center = swiperEl.scrollLeft + (swiperEl.clientWidth / 2);
    let bestIdx = 0;
    let bestDelta = Number.POSITIVE_INFINITY;
    activeSlides.forEach((slide, idx) => {
        const slideCenter = slide.offsetLeft + (slide.clientWidth / 2);
        const delta = Math.abs(center - slideCenter);
        if (delta < bestDelta) {
            bestDelta = delta;
            bestIdx = idx;
        }
    });
    if (bestIdx !== currentSlideIndex) {
        const titoloPrima = activeSlides[currentSlideIndex]?.dataset?.slideTitle;
        const titoloDopo = activeSlides[bestIdx]?.dataset?.slideTitle;
        currentSlideIndex = bestIdx;
        avvisaTonySeEsceDalleOre(titoloPrima, titoloDopo);
        renderDots();
        updateNavButtons();
        maybeLoadEmbedsForSlide(activeSlides[bestIdx]?.dataset?.slideTitle);
    }
}

/** Tony / automazione: vai alla slide «Segna ore» (form inline quick-hours-form). */
function goToHoursSlideForTony() {
    const idx = findSlideIndexByToken('ore');
    if (idx >= 0) goToSlide(idx);
}

/**
 * Tony: apri una slide del workspace per token (es. comunicazioni, ore, valida-ore).
 * @param {string} token
 * @returns {boolean}
 */
function goToSlideByTokenForTony(token) {
    const idx = findSlideIndexByToken(token);
    if (idx < 0) return false;
    goToSlide(idx);
    const tok = String(token || '').trim().toLowerCase();
    if (tok === 'comunicazioni' || tok === 'comunicazioni-squadra') {
        // Ricarica elenco (anche se già sulla slide) e porta in vista la lista.
        Promise.resolve(loadReceivedCommunications()).then(() => {
            try {
                if (receivedCommunicationsListEl && typeof receivedCommunicationsListEl.scrollIntoView === 'function') {
                    receivedCommunicationsListEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            } catch (eScroll) { /* ignore */ }
        }).catch(() => { /* ignore */ });
    }
    return true;
}

/**
 * Tony: seleziona lavoro per id opzione o match sul testo visibile.
 * @param {string} rawId
 * @returns {Promise<boolean>}
 */
function selectLavoroByIdOrLabelForTony(rawId) {
    return (async () => {
        const raw = String(rawId || '').trim();
        if (!raw || !selectedWorkEl) return false;

        function attempt() {
            const opts = Array.from(selectedWorkEl.options || []).filter((o) => o.value && String(o.value).trim());
            const hitVal = opts.find((o) => o.value === raw);
            if (hitVal) {
                selectedWorkEl.value = raw;
                if (quickWorkSelectEl) quickWorkSelectEl.value = raw;
                selectedWorkEl.dispatchEvent(new Event('change', { bubbles: true }));
                return true;
            }
            const low = raw.toLowerCase();
            const byLabel = opts.find((o) => (o.textContent || '').toLowerCase().includes(low));
            if (byLabel && byLabel.value) {
                selectedWorkEl.value = byLabel.value;
                if (quickWorkSelectEl) quickWorkSelectEl.value = byLabel.value;
                selectedWorkEl.dispatchEvent(new Event('change', { bubbles: true }));
                return true;
            }
            return false;
        }

        if (attempt()) return true;
        try {
            if (typeof sessionStorage !== 'undefined') {
                sessionStorage.setItem('gfv_tony_expand_lavoro_for_select', raw);
            }
            await loadWorksForSelection();
        } catch (eReload) {
            console.warn('[FIELD-WORKSPACE] selectLavoroByIdOrLabelForTony reload:', eReload);
        } finally {
            try {
                if (typeof sessionStorage !== 'undefined') {
                    sessionStorage.removeItem('gfv_tony_expand_lavoro_for_select');
                }
            } catch (eRm) { /* ignore */ }
        }
        return attempt();
    })();
}

function bindSwiperNavigation() {
    if (btnPrevEl) {
        btnPrevEl.addEventListener('click', () => goToSlide(currentSlideIndex - 1));
    }
    if (btnNextEl) {
        btnNextEl.addEventListener('click', () => {
            if (currentSlideIndex < activeSlides.length - 1) {
                goToSlide(currentSlideIndex + 1);
            }
        });
    }
    if (swiperEl) {
        swiperEl.addEventListener('scroll', syncSlideFromScroll, { passive: true });
    }
    if (dotsEl) {
        dotsEl.addEventListener('click', (event) => {
            const target = event.target;
            if (!(target instanceof HTMLElement)) return;
            const raw = target.getAttribute('data-dot-index');
            if (raw == null) return;
            const idx = parseInt(raw, 10);
            if (!Number.isNaN(idx)) goToSlide(idx);
        });
    }
}

function populateWorkSelectors(works) {
    const options = ['<option value="">' + escapeHtmlUnsafe(t('lavoro.pick', linguaCorrente())) + '</option>']
        .concat(works.map((work) => `<option value="${work.id}">${work.label}</option>`))
        .join('');
    if (selectedWorkEl) {
        selectedWorkEl.innerHTML = options;
    }
    if (quickWorkSelectEl) {
        quickWorkSelectEl.innerHTML = options;
    }
    try {
        const saved = readSavedSelectedWorkId();
        if (saved) {
            if (selectedWorkEl) selectedWorkEl.value = saved;
            if (quickWorkSelectEl) quickWorkSelectEl.value = saved;
        }
        if (pendingFocusLavoroIdFromUrl) {
            if (selectedWorkEl) selectedWorkEl.value = pendingFocusLavoroIdFromUrl;
            if (quickWorkSelectEl) quickWorkSelectEl.value = pendingFocusLavoroIdFromUrl;
        }
    } catch (error) {
        // ignore
    }
}

function syncTonyFieldWorkspaceTableData() {
    try {
        var ruolo = userIsCaposquadra ? 'caposquadra' : 'operaio';
        var list = (Array.isArray(cachedWorksForTony) && cachedWorksForTony.length)
            ? cachedWorksForTony
            : (Array.isArray(cachedWorks) ? cachedWorks : []);
        var items = list.map(function (w) {
            var raw = w.raw || {};
            return {
                id: w.id,
                label: w.label,
                nome: raw.nome || w.label || '',
                stato: raw.stato || '',
                sospensioneCausa: raw.sospensioneCausa || '',
                tipoLavoro: raw.tipoLavoro || '',
                dataInizio: raw.dataInizio || raw.data || raw.dataLavoro || raw.dataInizioGiorno || '',
                ripresaDaLavoroId: raw.ripresaDaLavoroId || ''
            };
        });
        var summary = 'Workspace mobile campo: ' + fraseConteggio(items.length, 'lavoro', 'lavori') + ' in elenco. Ruolo: ' + ruolo + '.';
        if (!window.currentTableData) window.currentTableData = { pageType: 'field_workspace', summary: '', items: [] };
        window.currentTableData.pageType = 'field_workspace';
        window.currentTableData.summary = summary;
        window.currentTableData.items = items;
        window.currentTableData.fieldRole = ruolo;
        var selLavoroId = '';
        try {
            if (selectedWorkEl && selectedWorkEl.value) selLavoroId = selectedWorkEl.value;
            else if (selectedWork && selectedWork.id) selLavoroId = selectedWork.id;
        } catch (eSel) { /* ignore */ }
        var page = (window.Tony && window.Tony.context && window.Tony.context.page) || {};
        if (window.Tony && typeof window.Tony.setContext === 'function') {
            window.Tony.setContext('page', Object.assign({}, page, {
                tableDataSummary: window.currentTableData.summary,
                currentTableData: window.currentTableData,
                /** Lavoro scelto nella prima schermata — Tony usa come ora-lavoro in inject */
                selectedLavoroId: selLavoroId || null
            }));
        }
        window.dispatchEvent(new CustomEvent('table-data-ready', { detail: { currentTableData: window.currentTableData } }));
    } catch (e) {
        console.warn('[FIELD-WORKSPACE] syncTonyFieldWorkspaceTableData', e);
    }
}

function idLavoroSelezionatoOSalvato() {
    if (selectedWork && selectedWork.id) return selectedWork.id;
    try {
        if (selectedWorkEl && selectedWorkEl.value) return selectedWorkEl.value;
    } catch (error) {
        /* ignore */
    }
    return readSavedSelectedWorkId();
}

function pickGpsSuggestion(works) {
    if (!gpsSuggestionEl) return;
    const scelto = scegliSuggerimentoRapido(works, { selezionatoId: idLavoroSelezionatoOSalvato() });
    if (!scelto || !scelto.label) {
        gpsSuggestionEl.textContent = t('lavoro.gpsNone', linguaCorrente());
        return;
    }
    gpsSuggestionEl.textContent = t('lavoro.gpsHint', linguaCorrente(), { label: scelto.label });
}

function normalizeWorkLabel(work) {
    return componiEtichettaLavoroOre(work);
}

let lavoriCaricamentoGenerazione = 0;
let lavoriAttesaTimer = null;

function annullaAttesaLavori() {
    if (lavoriAttesaTimer) {
        clearTimeout(lavoriAttesaTimer);
        lavoriAttesaTimer = null;
    }
}

function attendiMsLavori(ms) {
    annullaAttesaLavori();
    return new Promise((resolve) => {
        lavoriAttesaTimer = setTimeout(() => {
            lavoriAttesaTimer = null;
            resolve();
        }, ms);
    });
}

function scriviCaricamentoLavori() {
    if (selectedWorkEl) {
        selectedWorkEl.innerHTML = '<option value="">' + escapeHtmlUnsafe(t('lavoro.loading', linguaCorrente())) + '</option>';
    }
}

function togliPulsanteRiprovaLavori() {
    const btn = document.getElementById('btn-retry-lavori');
    if (btn) btn.remove();
}

function mostraLavoriNonCaricati() {
    annullaAttesaLavori();
    if (selectedWorkEl) {
        selectedWorkEl.innerHTML = '<option value="">' + escapeHtmlUnsafe(t('lavoro.loadError', linguaCorrente())) + '</option>';
    }
    if (gpsSuggestionEl) {
        gpsSuggestionEl.textContent = '';
    }
    if (!selectedWorkEl || document.getElementById('btn-retry-lavori')) return;
    const btn = document.createElement('button');
    btn.id = 'btn-retry-lavori';
    btn.type = 'button';
    btn.textContent = t('lavoro.retry', linguaCorrente());
    btn.addEventListener('click', () => {
        loadWorksForSelection().catch(() => {});
    });
    selectedWorkEl.insertAdjacentElement('afterend', btn);
    try {
        if (!window.currentTableData) window.currentTableData = { pageType: 'field_workspace', summary: '', items: [] };
        window.currentTableData.pageType = 'field_workspace';
        window.currentTableData.summary = 'Workspace campo: non riesco a caricare i lavori.';
        window.currentTableData.items = [];
        window.dispatchEvent(new CustomEvent('table-data-ready', { detail: { currentTableData: window.currentTableData } }));
    } catch (eTab) { /* ignore */ }
}

async function attendiContestoLavori(token) {
    const scadenza = Date.now() + 8000;
    while (!currentTenantId || !currentUser) {
        if (token !== lavoriCaricamentoGenerazione) return false;
        const resta = scadenza - Date.now();
        if (resta <= 0) return false;
        await attendiMsLavori(Math.min(200, resta));
    }
    return token === lavoriCaricamentoGenerazione;
}

async function loadWorksForSelection(tentativo) {
    const giro = tentativo || 1;
    const token = ++lavoriCaricamentoGenerazione;
    annullaAttesaLavori();
    togliPulsanteRiprovaLavori();
    scriviCaricamentoLavori();
    try {
        const pronto = await attendiContestoLavori(token);
        if (token !== lavoriCaricamentoGenerazione) return;
        if (!pronto || !currentTenantId || !currentUser) {
            throw new Error('contesto lavori non pronto');
        }
        const userId = (currentUserData && (currentUserData.id || currentUserData.uid)) || currentUser.uid;
        // Capo (anche dual-role): priorità lavori di squadra assegnati dal manager — non usare
        // resolveSegnaturaOreRoleFlags (che preferisce operaio e nasconde i lavori capo).
        const roleFlags = userIsCaposquadra
            ? resolveFieldWorkspaceLavoriRoleFlags(currentUserData || { ruoli: ['caposquadra'] })
            : resolveSegnaturaOreRoleFlags(currentUserData || {});
        const rawList = await conTimeout(fetchLavoriDocumentsForFieldUser(
            getDb(),
            currentTenantId,
            userId,
            roleFlags,
            currentUserData || null
        ), 15000);
        if (token !== lavoriCaricamentoGenerazione) return;

        try {
            const terreniSnap = await getDocs(collection(getDb(), 'tenants', currentTenantId, 'terreni'));
            const terreniPerId = new Map();
            terreniSnap.forEach((d) => terreniPerId.set(d.id, { id: d.id, ...d.data() }));
            rawList.forEach((w) => {
                if (w && w.terrenoId && terreniPerId.has(w.terrenoId)) w.terreno = terreniPerId.get(w.terrenoId);
            });
            cachedLavoriById = new Map(rawList.filter((w) => w && w.id).map((w) => [w.id, w]));
        } catch (errTerreni) {
            console.warn('[FIELD-WORKSPACE] terreni per le ore:', errTerreni);
            cachedLavoriById = new Map(rawList.filter((w) => w && w.id).map((w) => [w.id, w]));
        }

        // Capo: elenco operativo completo (no taglio «max 14 giorni futuri» del dropdown Segna ore).
        // Operaio: resta il filtro segnabile ore. Un lavoro in sola lettura non si segna.
        const eligible = rawList.filter((w) => {
            if (isLavoroSolaLettura(w, w && w.terreno)) return false;
            if (!userIsCaposquadra) return isLavoroSegnabileOperaio(w);
            if (isLavoroVisibileOperaioCampo(w)) return true;
            const stato = (w && w.stato) || '';
            if (stato !== 'completato' && stato !== 'completato_da_approvare') return false;
            return lavoroSelezionabilePerOre({ lavoro: w, ruolo: 'caposquadra', terreno: w.terreno }).ok;
        });
        const perMenu = eligible.filter((w) => !eLavoroSospeso(w));
        const sospesiTony = rawList.filter((w) => eLavoroSospeso(w) && isLavoroVisibileOperaioCampo(w));

        let narrowed = perMenu;
        // Finestra ridotta SOLO per operaio (sliceOperaioLavoriWindow è vietata per caposquadra).
        if (!userIsCaposquadra && narrowed.length > 12) {
            narrowed = sliceOperaioLavoriWindow(narrowed, {
                focusLavoroId: pendingFocusLavoroIdFromUrl,
                maxNeighbors: 3,
            });
        }

        const works = narrowed.map((work) => ({
            id: work.id,
            label: normalizeWorkLabel(work),
            raw: work
        }));

        works.sort((a, b) => a.label.localeCompare(b.label, 'it'));
        const giaNelMenu = new Set(works.map((w) => w.id));
        const extraSospesi = sospesiTony
            .filter((work) => !giaNelMenu.has(work.id))
            .map((work) => ({
                id: work.id,
                label: normalizeWorkLabel(work),
                raw: work
            }));
        cachedWorks = works;
        cachedWorksForTony = works.concat(extraSospesi);
        populateWorkSelectors(works);
        const chosenFromUi = (selectedWorkEl && selectedWorkEl.value) || '';
        if (chosenFromUi) {
            const match = cachedWorks.find((w) => w.id === chosenFromUi);
            if (match) selectedWork = match;
        }
        if (works.length > 0 && !selectedWork) {
            selectedWork = lavoroPredefinitoCampo(works);
            if (selectedWork && selectedWorkEl) selectedWorkEl.value = selectedWork.id;
            if (selectedWork && quickWorkSelectEl) quickWorkSelectEl.value = selectedWork.id;
        }
        pickGpsSuggestion(works);
        syncLavoroOperativoEmbeds();
        syncTonyFieldWorkspaceTableData();
        annullaAttesaLavori();
    } catch (error) {
        if (token !== lavoriCaricamentoGenerazione) return;
        console.error('[FIELD-WORKSPACE] Errore caricamento lavori:', error);
        const attesa = prossimaAttesaRiprova(giro);
        if (attesa > 0) {
            await attendiMsLavori(attesa);
            if (token !== lavoriCaricamentoGenerazione) return;
            return loadWorksForSelection(giro + 1);
        }
        mostraLavoriNonCaricati();
    }
}

function updateLavoriDetailEmbed(loadIframe = false) {
    if (!lavoriDetailFrameEl) return;
    if (!selectedWork) {
        lavoriDetailFrameEl.removeAttribute('src');
        lavoriDetailFrameEl.removeAttribute('data-embed-loaded');
        return;
    }
    const activeTitle = activeSlides[currentSlideIndex]?.dataset?.slideTitle;
    if (!loadIframe && activeTitle !== 'Ore') return;
    const compactUrl = urlDettaglioLavoroIncorporato({ lavoroId: selectedWork.id });
    if (lavoriDetailFrameEl.dataset.embedLoaded === selectedWork.id) return;
    lavoriDetailFrameEl.src = compactUrl;
    lavoriDetailFrameEl.dataset.embedLoaded = selectedWork.id;
}

function toggleIngrandisciLavoro() {
    const wrap = document.getElementById('field-lavori-detail-wrap');
    const btn = document.getElementById('btn-ingrandisci-lavoro');
    if (!wrap || !btn) return;
    const acceso = !wrap.classList.contains('ingrandito');
    wrap.classList.toggle('ingrandito', acceso);
    btn.textContent = acceso ? t('lavoro.shrink', linguaCorrente()) : t('lavoro.expand', linguaCorrente());
    btn.setAttribute('aria-pressed', acceso ? 'true' : 'false');
}

async function refreshLavoroSostitutoBanner() {
    if (!lavoroSostitutoBannerEl) return;
    const raw = selectedWork?.raw;
    if (!userIsCaposquadra || !raw || !lavoroHaSostitutoAttivo(raw)) {
        lavoroSostitutoBannerEl.hidden = true;
        lavoroSostitutoBannerEl.innerHTML = '';
        return;
    }
    try {
        const info = await resolveAssenzaSostitutoDisplay(getDb(), raw);
        lavoroSostitutoBannerEl.hidden = false;
        const assente = info.assenteNome || '—';
        const sostituto = info.sostitutoNome || info.sostitutoId;
        lavoroSostitutoBannerEl.innerHTML = `
            <strong>👤 ${escapeHtmlUnsafe(t('lavoro.subActive', linguaCorrente()))}</strong><br>
            <span style="font-size:13px;">${escapeHtmlUnsafe(t('lavoro.absentLine', linguaCorrente(), { name: assente }))} · 
            <strong>${escapeHtmlUnsafe(t('lavoro.substituteLine', linguaCorrente(), { name: sostituto }))}</strong></span><br>
            <span style="font-size:12px;">${escapeHtmlUnsafe(t('lavoro.subHint', linguaCorrente()))}</span>
        `;
    } catch (e) {
        console.warn('[FIELD-WORKSPACE] banner sostituto:', e);
        lavoroSostitutoBannerEl.hidden = true;
    }
}

async function refreshSquadraConSostituto() {
    if (!userIsCaposquadra || !squadListEl || !lastSquadMembers.length) return;
    let members = lastSquadMembers.slice();
    let label = etichettaSquadraBase();
    const raw = selectedWork?.raw;
    if (raw && lavoroHaSostitutoAttivo(raw)) {
        const info = await resolveAssenzaSostitutoDisplay(getDb(), raw);
        if (info.sostitutoId && !members.some((m) => (m.id || m.uid) === info.sostitutoId)) {
            const udoc = await getDoc(doc(getDb(), 'users', info.sostitutoId));
            if (udoc.exists()) {
                members.push({ id: info.sostitutoId, ...udoc.data(), _isSostituto: true });
            }
        }
        label = t('squad.withSubstitute', linguaCorrente(), { label: etichettaSquadraBase() });
    }
    lastSquadDisegnati = members;
    renderSquadList(label, members);
}

function syncLavoroNoteBanner() {
    if (!lavoroNoteBannerEl) return;
    const note = pulisciNoteDaIdTecnici(selectedWork && selectedWork.raw ? selectedWork.raw.note : '');
    if (!note) {
        lavoroNoteBannerEl.hidden = true;
        lavoroNoteBannerEl.innerHTML = '';
        return;
    }
    lavoroNoteBannerEl.hidden = false;
    lavoroNoteBannerEl.innerHTML = '<strong>Note del lavoro</strong><div style="white-space: pre-line; margin-top: 4px;">'
        + escapeHtmlUnsafe(note) + '</div>';
}

function syncMiscelaCampo() {
    const host = document.getElementById('miscela-lavoro-campo');
    if (!host) return;
    const raw = selectedWork && selectedWork.raw ? selectedWork.raw : null;
    const miscela = raw ? raw.miscelaPrevista : null;
    const tipoLavoro = raw ? (raw.tipoLavoro || raw.tipo || raw.tipoLavoroNome || '') : '';
    void mostraMiscelaCampo(host, miscela, (key, params) => t(key, linguaCorrente(), params), {
        tipoLavoro,
        lavoro: raw,
        terreno: raw && raw.terreno ? raw.terreno : null
    });
}

let lastEmbedWorkId = '';

function syncLavoroOperativoEmbeds() {
    const workId = selectedWork && selectedWork.id ? String(selectedWork.id) : '';
    if (workId !== lastEmbedWorkId) {
        nascondiSovrapposizioneOre();
        const pienoStatusEl = document.getElementById('pieno-status');
        if (pienoStatusEl) pienoStatusEl.textContent = '';
        const mezziBoxEl = document.getElementById('mezzi-lavoro-campo');
        if (mezziBoxEl) {
            mezziBoxEl.hidden = true;
            mezziBoxEl.innerHTML = '';
        }
        lastEmbedWorkId = workId;
    }
    syncLavoroNoteBanner();
    syncMiscelaCampo();
    syncMezziLavoroCampo({
        db: getDb(),
        tenantId: currentTenantId,
        selectedWork,
        getSelectedWork: () => selectedWork
    }).catch((err) => console.warn('[FIELD-WORKSPACE] mezzi lavoro', err));
    syncPienoCampoSection({
        db: getDb(),
        tenantId: currentTenantId,
        selectedWork,
        getSelectedWork: () => selectedWork
    }).catch((err) => console.warn('[FIELD-WORKSPACE] pieno', err));
    updateLavoriDetailEmbed();
    if (userIsCaposquadra) {
        loadPendingHoursForSelectedWork().catch(() => {});
        refreshLavoroSostitutoBanner().catch(() => {});
        refreshSquadraConSostituto().catch(() => {});
    } else if (lavoroSostitutoBannerEl) {
        lavoroSostitutoBannerEl.hidden = true;
    }
}

function formatDateShort(dateLike) {
    if (!dateLike) return '';
    const d = dateLike.toDate ? dateLike.toDate() : new Date(dateLike);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(localeCampo());
}

function escapeHtmlUnsafe(raw) {
    return String(raw || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function vuoto(testo) {
    return '<div class="empty-state-inline">' + escapeHtmlUnsafe(testo) + '</div>';
}

function localeCampo() {
    const lang = linguaCorrente();
    if (lang === 'ro') return 'ro-RO';
    if (lang === 'en') return 'en-GB';
    if (lang === 'sq') return 'sq-AL';
    if (lang === 'fr') return 'fr-FR';
    return 'it-IT';
}

function renderSquadList(squadLabel, members) {
    if (!squadListEl) return;
    squadListEl.innerHTML = '';
    const sub = document.createElement('div');
    sub.className = 'squad-squadra-name';
    sub.textContent = squadLabel;
    squadListEl.appendChild(sub);
    members.forEach((m) => {
        const fullName = `${m.nome || ''} ${m.cognome || ''}`.trim() || m.email || m.id;
        const label = m._isSostituto
            ? t('squad.substituteTag', linguaCorrente(), { name: fullName })
            : fullName;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'squad-member-row';
        if (m._isSostituto) btn.style.borderLeft = '3px solid #4caf50';
        btn.textContent = label;
        btn.addEventListener('click', () => openOperaioContactModal(m, label));
        squadListEl.appendChild(btn);
    });
}

function openOperaioContactModal(userRow, displayName) {
    if (!operaioModalEl || !operaioContactNameEl || !operaioContactSubEl) return;
    const email = String(userRow.email || '').trim();
    const cell = String(userRow.cellulare || userRow.telefono || userRow.cell || '').trim();
    operaioContactNameEl.textContent = displayName;
    const subParts = [email, cell].filter(Boolean);
    operaioContactSubEl.textContent = subParts.length ? subParts.join(' · ') : t('squad.noContacts', linguaCorrente());

    const telCompact = cell.replace(/[\s()-]/g, '');
    if (operaioContactCallEl) {
        if (telCompact) {
            operaioContactCallEl.href = `tel:${telCompact}`;
            operaioContactCallEl.classList.remove('is-disabled');
        } else {
            operaioContactCallEl.href = '#';
            operaioContactCallEl.classList.add('is-disabled');
        }
    }
    if (operaioContactMailEl) {
        if (email) {
            operaioContactMailEl.href = `mailto:${email}`;
            operaioContactMailEl.classList.remove('is-disabled');
        } else {
            operaioContactMailEl.href = '#';
            operaioContactMailEl.classList.add('is-disabled');
        }
    }

    operaioModalEl.hidden = false;
    operaioModalEl.setAttribute('aria-hidden', 'false');
}

function closeOperaioContactModal() {
    if (!operaioModalEl) return;
    operaioModalEl.hidden = true;
    operaioModalEl.setAttribute('aria-hidden', 'true');
}

function populateAssenzaSegnalaOperaiSelect(members) {
    if (!assenzaSegnalaOperaioEl) return;
    const list = members || lastSquadMembers || [];
    assenzaSegnalaOperaioEl.innerHTML =
        '<option value="">' + escapeHtmlUnsafe(t('squad.pick', linguaCorrente())) + '</option>' +
        list
            .map((m) => {
                const id = m.id || m.uid;
                const nome = `${m.nome || ''} ${m.cognome || ''}`.trim() || m.email || id;
                return `<option value="${escapeHtmlUnsafe(id)}">${escapeHtmlUnsafe(nome)}</option>`;
            })
            .join('');
}

function documentoLavoroCampo(work) {
    if (!work) return null;
    const raw = work.raw && typeof work.raw === 'object' ? work.raw : work;
    const id = raw.id || work.id;
    if (id == null || String(id) === '') return null;
    return raw.id != null ? raw : Object.assign({}, raw, { id });
}

async function lavoriDelGiornoPerAssenza(operaioId, giornoKey) {
    const dalCapo = (Array.isArray(cachedWorks) ? cachedWorks : [])
        .map(documentoLavoroCampo)
        .filter(Boolean);
    const perId = new Map();
    dalCapo.forEach((lavoro) => perId.set(String(lavoro.id), lavoro));
    try {
        const lavoriRef = collection(getDb(), `tenants/${currentTenantId}/lavori`);
        const snapshot = await getDocs(query(lavoriRef, where('operaioId', '==', operaioId)));
        snapshot.forEach((docSnap) => {
            perId.set(String(docSnap.id), { id: docSnap.id, ...docSnap.data() });
        });
    } catch (error) {
        console.warn('[FIELD-WORKSPACE] lavori autonomi assente:', error);
    }
    return lavoriCandidatiAssenza({
        operaioId,
        giornoKey,
        lavori: Array.from(perId.values()),
        squadre: lastSquadDocs
    });
}

async function submitSegnalaAssenza(event) {
    event.preventDefault();
    if (!currentUser || !currentTenantId) return;
    const operaioId = assenzaSegnalaOperaioEl?.value;
    const tipo = document.getElementById('assenza-segnala-tipo')?.value || 'malattia';
    const giorno = assenzaSegnalaGiornoEl?.value || toGiornoKey(new Date());
    const nota = document.getElementById('assenza-segnala-nota')?.value || '';
    const segnalatoDa = currentUserData?.id || currentUser.uid;
    if (!operaioId) {
        if (assenzaSegnalaStatusEl) assenzaSegnalaStatusEl.textContent = t('squad.pickWorker', linguaCorrente());
        return;
    }
    try {
        if (assenzaSegnalaStatusEl) assenzaSegnalaStatusEl.textContent = t('squad.sending', linguaCorrente());
        const lavoriAssente = await lavoriDelGiornoPerAssenza(operaioId, giorno);
        const lavoroIds = lavoriAssente.map((lavoro) => lavoro.id);
        const ammessi = new Set(lavoroIds.map((id) => String(id)));
        const lavoroContesto = selectedWork && ammessi.has(String(selectedWork.id))
            ? selectedWork.id
            : null;
        await segnalaAssenza({
            operaioId,
            tipo,
            dataGiorno: giorno,
            nota,
            lavoroId: lavoroContesto,
            lavoroIds,
            segnalatoDa
        }, currentTenantId);
        if (assenzaSegnalaStatusEl) {
            assenzaSegnalaStatusEl.textContent = t('squad.sent', linguaCorrente());
        }
        if (segnalaAssenzaFormEl) segnalaAssenzaFormEl.reset();
        if (assenzaSegnalaGiornoEl) assenzaSegnalaGiornoEl.value = toGiornoKey(new Date());
    } catch (error) {
        console.error('[FIELD-WORKSPACE] segnala assenza:', error);
        if (assenzaSegnalaStatusEl) {
            assenzaSegnalaStatusEl.textContent = error.message || t('squad.sendError', linguaCorrente());
        }
    }
}

async function loadSquadMembersForCapo() {
    if (!squadListEl || !currentTenantId || !currentUser) return;
    squadListEl.innerHTML = vuoto(t('squad.loading', linguaCorrente()));
    try {
        const squadreRef = collection(getDb(), `tenants/${currentTenantId}/squadre`);
        let snapshot = await getDocs(query(squadreRef, where('caposquadraId', '==', currentUser.uid)));
        const altId = currentUserData && (currentUserData.id || currentUserData.uid);
        if (snapshot.empty && altId && altId !== currentUser.uid) {
            snapshot = await getDocs(query(squadreRef, where('caposquadraId', '==', altId)));
        }
        if (snapshot.empty) {
            lastSquadMeta = null;
            lastSquadDocs = [];
            lastSquadDisegnati = [];
            lastSquadMembers = [];
            squadListEl.innerHTML = vuoto(t('squad.none', linguaCorrente()));
            return;
        }
        const squadDocs = [];
        snapshot.forEach((d) => {
            squadDocs.push({ id: d.id, ...d.data() });
        });
        squadDocs.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'it'));
        lastSquadDocs = squadDocs;
        const operaioIdSet = new Set();
        squadDocs.forEach((s) => {
            (s.operai || []).forEach((oid) => {
                if (oid) operaioIdSet.add(oid);
            });
        });
        lastSquadMeta = {
            nome: squadDocs.length === 1 ? String(squadDocs[0].nome || '') : '',
            count: squadDocs.length
        };
        const squadLabel = etichettaSquadraBase();
        lastSquadLabel = squadLabel;
        if (operaioIdSet.size === 0) {
            lastSquadDisegnati = [];
            lastSquadMembers = [];
            squadListEl.innerHTML = vuoto(t('squad.noWorkers', linguaCorrente()));
            return;
        }
        const members = [];
        for (const oid of operaioIdSet) {
            const udoc = await getDoc(doc(getDb(), 'users', oid));
            if (udoc.exists()) {
                members.push({ id: udoc.id, ...udoc.data() });
            }
        }
        members.sort((a, b) => {
            const na = `${a.nome || ''} ${a.cognome || ''}`.trim() || a.email || '';
            const nb = `${b.nome || ''} ${b.cognome || ''}`.trim() || b.email || '';
            return na.localeCompare(nb, 'it');
        });
        lastSquadMembers = members;
        lastSquadDisegnati = members;
        renderSquadList(squadLabel, members);
        populateAssenzaSegnalaOperaiSelect(members);
    } catch (error) {
        console.error('[FIELD-WORKSPACE] Errore caricamento squadra:', error);
        squadListEl.innerHTML = vuoto(t('squad.error', linguaCorrente()));
    }
}

function renderPendingHours() {
    if (!pendingHoursListEl) return;
    if (!selectedWork) {
        pendingHoursListEl.innerHTML = vuoto(t('valida.pickWork', linguaCorrente()));
        return;
    }
    if (!currentPendingHours.length) {
        pendingHoursListEl.innerHTML = vuoto(t('valida.none', linguaCorrente()));
        return;
    }
    pendingHoursListEl.innerHTML = currentPendingHours.map((row) => renderPendingHourRowHtml(row, false)).join('');
}

function renderPendingHourRowHtml(row, showLavoro) {
    const who = escapeHtmlUnsafe(row.operaioNome || row.operaioId || t('ruolo.operaio', linguaCorrente()));
    const ore = Number(row.oreNette || 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const time = `${escapeHtmlUnsafe(row.orarioInizio || '--:--')} - ${escapeHtmlUnsafe(row.orarioFine || '--:--')}`;
    const pausa = escapeHtmlUnsafe(t('valida.pauseMin', linguaCorrente(), { n: Number(row.pauseMinuti) || 0 }));
    const notaRaw = String(row.note || '').replace(/\s+/g, ' ').trim();
    const nota = notaRaw.length > 120 ? `${notaRaw.slice(0, 119).trim()}…` : notaRaw;
    const notaHtml = nota ? `<div class="inline-item-sub">${escapeHtmlUnsafe(nota)}</div>` : '';
    const macchinaNome = row.macchinaNome || row.nomeMacchina || '';
    const macchinaHtml = macchinaNome
        ? `<div class="inline-item-sub">${escapeHtmlUnsafe(t('valida.machineLine', linguaCorrente(), { name: macchinaNome }))}</div>`
        : (row.macchinaId ? '<div class="inline-item-sub">' + escapeHtmlUnsafe(t('valida.withMachine', linguaCorrente())) + '</div>' : '');
    const lavoroLine = showLavoro && row.lavoroNome
        ? `<div class="inline-item-sub" style="font-weight:600;color:#2E8B57;">${escapeHtmlUnsafe(row.lavoroNome)}</div>`
        : '';
    const lavAttr = row.lavoroId ? ` data-lavoro-id="${escapeHtmlUnsafe(row.lavoroId)}"` : '';
    const hits = trovaSovrapposizioni(
        { ...row, data: row.data, operaioId: row.operaioId },
        oreCompagneCapo,
        { escludiId: row.id }
    );
    const warn = hits.length
        ? `<div class="inline-item-sub">${escapeHtmlUnsafe(hits[0].lavoroNome
            ? t('valida.overlapWork', linguaCorrente(), {
                start: hits[0].orarioInizio || '',
                end: hits[0].orarioFine || '',
                work: hits[0].lavoroNome
            })
            : t('valida.overlap', linguaCorrente(), {
                start: hits[0].orarioInizio || '',
                end: hits[0].orarioFine || ''
            }))}</div>`
        : '';
    return `
        <div class="inline-item">
            <div class="inline-item-head">
                <div class="inline-item-title">${who}</div>
                <div class="inline-item-sub">${formatDateShort(row.data) || escapeHtmlUnsafe(t('valida.dateMissing', linguaCorrente()))}</div>
            </div>
            ${lavoroLine}
            <div class="inline-item-sub">${time} • ${pausa} • ${ore} h</div>
            ${notaHtml}
            ${macchinaHtml}
            ${warn}
            <div class="inline-item-actions">
                <button type="button" class="mini-btn approve" data-approve-hour-id="${escapeHtmlUnsafe(row.id)}"${lavAttr}>${escapeHtmlUnsafe(t('valida.approve', linguaCorrente()))}</button>
                <button type="button" class="mini-btn reject" data-reject-hour-id="${escapeHtmlUnsafe(row.id)}"${lavAttr}>${escapeHtmlUnsafe(t('valida.reject', linguaCorrente()))}</button>
            </div>
        </div>
    `;
}

function renderAllPendingHours() {
    if (!pendingHoursAllListEl) return;
    if (!currentAllPendingHours.length) {
        pendingHoursAllListEl.innerHTML = vuoto(t('valida.none', linguaCorrente()));
        return;
    }
    pendingHoursAllListEl.innerHTML = currentAllPendingHours.map((row) => renderPendingHourRowHtml(row, true)).join('');
}

async function caricaOreGiornoLavoro(oreRef, giornoKey) {
    const inizio = dataMezzanotteLocale(giornoKey);
    if (!inizio) return [];
    const fine = new Date(inizio.getTime());
    fine.setDate(fine.getDate() + 1);
    const snap = await getDocs(query(
        oreRef,
        where('data', '>=', Timestamp.fromDate(inizio)),
        where('data', '<', Timestamp.fromDate(fine))
    ));
    return snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
}

async function loadAllPendingHoursForCapo() {
    if (!pendingHoursAllListEl || !currentTenantId || !currentUser || !userIsCaposquadra) return;
    pendingHoursAllListEl.innerHTML = vuoto(t('valida.loading', linguaCorrente()));
    try {
        const userId = primaryManodoperaUserId(currentUser, currentUserData);
        const works = await fetchLavoriDocumentsForFieldUser(getDb(), currentTenantId, userId, {
            isCaposquadra: true,
            isOperaio: false
        });
        const rows = [];
        const compagne = [];
        const userNameCache = new Map();
        const lettureOre = await eseguiConLimite(works, LETTURE_ORE_IN_GRUPPO, async (lav) => {
            const oreRef = collection(getDb(), `tenants/${currentTenantId}/lavori/${lav.id}/oreOperai`);
            const snap = await getDocs(query(oreRef, where('stato', '==', 'da_validare')));
            return { lav, oreRef, snap };
        });
        for (const { lav, oreRef, snap } of lettureOre) {
            const lavoroData = {
                caposquadraId: lav.caposquadraId || lav.raw?.caposquadraId || userId,
                operaioId: lav.operaioId || lav.raw?.operaioId || null
            };
            const giorni = new Set();
            for (const docSnap of snap.docs) {
                const data = docSnap.data();
                const giorno = chiaveGiornoOra(data.data);
                if (giorno) giorni.add(giorno);
                if (isOraDelCaposquadraSuLavoroSquadra(data, lavoroData)) continue;
                let operaioNome = '';
                if (data.operaioId) {
                    if (userNameCache.has(data.operaioId)) {
                        operaioNome = userNameCache.get(data.operaioId);
                    } else {
                        const userDoc = await getDoc(doc(getDb(), 'users', data.operaioId));
                        if (userDoc.exists()) {
                            const u = userDoc.data();
                            operaioNome = `${u.nome || ''} ${u.cognome || ''}`.trim() || u.email || '';
                            userNameCache.set(data.operaioId, operaioNome);
                        }
                    }
                }
                rows.push({
                    id: docSnap.id,
                    lavoroId: lav.id,
                    lavoroNome: lav.nome || t('ore.workFallback', linguaCorrente()),
                    ...data,
                    operaioNome
                });
            }
            const visti = new Set();
            for (const giorno of giorni) {
                const delGiorno = await caricaOreGiornoLavoro(oreRef, giorno);
                delGiorno.forEach((data) => {
                    if (data.stato === 'rifiutate' || visti.has(data.id)) return;
                    visti.add(data.id);
                    compagne.push({
                        ...data,
                        lavoroId: lav.id,
                        lavoroNome: lav.nome || 'Lavoro'
                    });
                });
            }
        }
        oreCompagneCapo = compagne;
        rows.sort((a, b) => {
            const ad = (a.creatoIl && a.creatoIl.toDate) ? a.creatoIl.toDate().getTime() : 0;
            const bd = (b.creatoIl && b.creatoIl.toDate) ? b.creatoIl.toDate().getTime() : 0;
            return bd - ad;
        });
        currentAllPendingHours = rows;
        renderAllPendingHours();
    } catch (error) {
        console.error('[FIELD-WORKSPACE] Errore caricamento ore da validare (tutti i lavori):', error);
        pendingHoursAllListEl.innerHTML = vuoto(t('valida.error', linguaCorrente()));
    }
}

async function loadPendingHoursForSelectedWork() {
    if (!pendingHoursListEl) return;
    if (!selectedWork || !currentTenantId) {
        renderPendingHours();
        return;
    }
    pendingHoursListEl.innerHTML = vuoto(t('valida.loading', linguaCorrente()));
    try {
        const oreRef = collection(getDb(), `tenants/${currentTenantId}/lavori/${selectedWork.id}/oreOperai`);
        const snap = await getDocs(query(oreRef, where('stato', '==', 'da_validare')));
        const capoUserId = primaryManodoperaUserId(currentUser, currentUserData);
        const lavoroData = {
            caposquadraId: selectedWork.caposquadraId || selectedWork.raw?.caposquadraId || capoUserId,
            operaioId: selectedWork.operaioId || selectedWork.raw?.operaioId || null
        };
        const rows = [];
        for (const docSnap of snap.docs) {
            const data = docSnap.data();
            if (isOraDelCaposquadraSuLavoroSquadra(data, lavoroData)) continue;
            let operaioNome = '';
            if (data.operaioId) {
                const userDoc = await getDoc(doc(getDb(), 'users', data.operaioId));
                if (userDoc.exists()) {
                    const u = userDoc.data();
                    operaioNome = `${u.nome || ''} ${u.cognome || ''}`.trim() || u.email || '';
                }
            }
            rows.push({ id: docSnap.id, ...data, operaioNome });
        }
        rows.sort((a, b) => {
            const ad = (a.creatoIl && a.creatoIl.toDate) ? a.creatoIl.toDate().getTime() : 0;
            const bd = (b.creatoIl && b.creatoIl.toDate) ? b.creatoIl.toDate().getTime() : 0;
            return bd - ad;
        });
        currentPendingHours = rows;
        renderPendingHours();
    } catch (error) {
        console.error('[FIELD-WORKSPACE] Errore ore da validare:', error);
        pendingHoursListEl.innerHTML = vuoto(t('valida.error', linguaCorrente()));
    }
}

async function updateHourValidationStatus(hourId, status, lavoroIdOpt, motivo = '') {
    const lavoroId = lavoroIdOpt || selectedWork?.id;
    if (!lavoroId || !currentTenantId || !currentUser || !hourId) return false;
    const pendingRow = currentPendingHours.find((r) => r.id === hourId)
        || currentAllPendingHours.find((r) => r.id === hourId);
    const capoUserId = primaryManodoperaUserId(currentUser, currentUserData);
    if (pendingRow && String(pendingRow.operaioId) === String(capoUserId)) {
        console.warn('[FIELD-WORKSPACE] Le ore del caposquadra sono validate dal manager');
        return false;
    }
    if (status === 'validate') {
        const esito = await validaOraContesto(getDb(), currentTenantId, {
            id: currentUser.uid,
            uid: currentUser.uid,
            ruoli: (currentUserData && currentUserData.ruoli) || []
        }, lavoroId, hourId);
        if (esito && esito.avvisi && esito.avvisi.length) {
            showAlert(esito.avvisi[0], 'warning');
        }
        return true;
    }
    const motivoPulito = String(motivo || '').trim();
    if (!motivoPulito) {
        showAlert(t('valida.reasonRequired', linguaCorrente()), 'warning');
        return false;
    }
    await rifiutaOraContesto(getDb(), currentTenantId, {
        id: currentUser.uid,
        uid: currentUser.uid,
        ruoli: (currentUserData && currentUserData.ruoli) || []
    }, lavoroId, hourId, motivoPulito);
    return true;
}

async function resolveDestinatariIdsForSend() {
    const fromSquadra = await fetchOperaioIdsForCaposquadraSquadre(
        getDb(),
        currentTenantId,
        currentUser,
        currentUserData
    );
    if (fromSquadra.length > 0) return fromSquadra;
    if (squadListEl) await loadSquadMembersForCapo();
    const fallback = new Set();
    (lastSquadMembers || []).forEach((m) => {
        const id = m.id || m.uid;
        if (id) fallback.add(String(id));
    });
    caposquadraIdsForQuery(currentUser, currentUserData).forEach((id) => fallback.delete(String(id)));
    return Array.from(fallback);
}

async function fetchReceivedCommunicationRows() {
    const operaioUserId = primaryManodoperaUserId(currentUser, currentUserData);
    const capoIdsOperaio = await resolveCaposquadraIdsForOperaio(getDb(), currentTenantId, operaioUserId);
    // Elenco lavori completo (non la finestra ridotta di cachedWorks): serve per visibilità legacy senza destinatari.
    const lavoriDocs = await fetchLavoriDocumentsForFieldUser(
        getDb(),
        currentTenantId,
        operaioUserId,
        userIsCaposquadra
            ? resolveFieldWorkspaceLavoriRoleFlags(currentUserData || { ruoli: ['caposquadra'] })
            : resolveSegnaturaOreRoleFlags(currentUserData || {}),
        currentUserData || null
    );
    const operaioLavoroIds = lavoriDocs.map((l) => String(l.id));
    const cachedIds = (Array.isArray(cachedWorks) ? cachedWorks : []).map((w) => String(w.id));
    const lavoroIdsForVisibility = Array.from(new Set([...operaioLavoroIds, ...cachedIds]));
    const commRef = collection(getDb(), `tenants/${currentTenantId}/comunicazioni`);
    const snap = await getDocs(query(commRef, where('stato', '==', 'attiva')));
    const candidateLavoroIds = [];
    snap.forEach((d) => {
        const lid = d.data()?.lavoroId;
        if (lid) candidateLavoroIds.push(lid);
    });
    const liveLavoroIds = await collectLiveLavoroIdSet(
        currentTenantId,
        lavoroIdsForVisibility,
        candidateLavoroIds
    );
    const rows = [];
    snap.forEach((d) => {
        const data = d.data();
        const rawData = data.data;
        const dataCom = rawData && typeof rawData.toDate === 'function'
            ? rawData.toDate()
            : (rawData ? new Date(rawData) : null);
        if (!comunicazioneVisibilePerOperaio(data, currentUser, currentUserData, capoIdsOperaio, lavoroIdsForVisibility, liveLavoroIds)) return;
        if (!isComunicazioneAttivaPerData(dataCom)) return;
        rows.push({
            id: d.id,
            ...data,
            dataCom: dataCom && !Number.isNaN(dataCom.getTime()) ? dataCom : new Date(),
            haConfermato: confermeIncludesUser(data.conferme, currentUser, currentUserData)
        });
    });
    return rows;
}

function renderReceivedCommunicationCard(row, { readOnly = false } = {}) {
    const luogo = formatComunicazioneLuogo(row);
    const testo = formatComunicazioneTesto(row);
    const dataLabel = row.dataCom
        ? row.dataCom.toLocaleDateString(localeCampo(), { weekday: 'long', day: 'numeric', month: 'long' })
        : '-';
    const confermaBtn = row.haConfermato || readOnly
        ? '<span class="inline-item-badge">' + escapeHtmlUnsafe(t('comm.confirmedBadge', linguaCorrente())) + '</span>'
        : `<button type="button" class="field-mobile-btn primary" data-confirm-comm-id="${escapeHtmlUnsafe(row.id)}" style="margin-top:8px;">${escapeHtmlUnsafe(t('comm.confirmBtn', linguaCorrente()))}</button>`;
    return `
        <div class="inline-item" style="border-left: 3px solid ${row.haConfermato ? '#28a745' : '#ffc107'};">
            <div class="inline-item-head">
                <div class="inline-item-title">${escapeHtmlUnsafe(luogo)}</div>
                <div class="inline-item-sub">${escapeHtmlUnsafe(row.orario || '--:--')} • ${escapeHtmlUnsafe(dataLabel)}</div>
            </div>
            ${testo ? `<div class="inline-item-sub">${escapeHtmlUnsafe(testo)}</div>` : ''}
            <div class="inline-item-sub">${escapeHtmlUnsafe(t('comm.fromLine', linguaCorrente(), { name: row.caposquadraNome || t('ruolo.caposquadra', linguaCorrente()) }))}</div>
            ${confermaBtn}
        </div>
    `;
}

function setCommunicationsHistoryToggle(toggleEl, historyEl, count, expanded) {
    if (!toggleEl || !historyEl) return;
    if (count <= 0) {
        toggleEl.hidden = true;
        historyEl.hidden = true;
        return;
    }
    toggleEl.hidden = false;
    toggleEl.textContent = expanded
        ? t('comm.hidePrevious', linguaCorrente())
        : t('comm.previousCount', linguaCorrente(), { count: count });
    historyEl.hidden = !expanded;
}

function buildOperaioNameMapFromSquadCache() {
    const map = new Map();
    (lastSquadMembers || []).forEach((m) => {
        if (!m) return;
        const docId = m.id || m.uid;
        if (!docId) return;
        indexManodoperaUserInMap(map, String(docId), m);
    });
    return map;
}

async function ensureOperaioNamesForCommunications(rows) {
    const map = buildOperaioNameMapFromSquadCache();
    const missing = new Set();
    (rows || []).forEach((row) => {
        normalizeDestinatariIds(row.destinatari).forEach((id) => {
            if (id && !map.has(String(id))) missing.add(String(id));
        });
        (Array.isArray(row.conferme) ? row.conferme : []).forEach((c) => {
            const uid = c && typeof c === 'object' ? c.userId : c;
            if (uid && !map.has(String(uid))) missing.add(String(uid));
        });
    });
    for (const oid of missing) {
        try {
            const udoc = await getDoc(doc(getDb(), 'users', oid));
            if (udoc.exists()) indexManodoperaUserInMap(map, udoc.id, udoc.data());
        } catch (_) { /* ignore singolo fetch */ }
    }
    return map;
}

function renderSentCommunicationReceiptsHtml(row, nameByUserId) {
    const receiptRows = buildComunicazioneConfermeRicezioneRows(row, nameByUserId);
    if (!receiptRows.length) {
        return '<div class="inline-item-sub" style="margin-top:6px;">' + escapeHtmlUnsafe(t('comm.noRecipients', linguaCorrente())) + '</div>';
    }
    const pending = countConfermePendentiInvio(row);
    const confermeCount = receiptRows.filter((r) => r.confermato).length;
    const destCount = receiptRows.length;
    const items = receiptRows.map((r) => `
        <li class="comm-receipt-row ${r.confermato ? 'is-ok' : 'is-wait'}">
            <span class="comm-receipt-mark" aria-hidden="true">${r.confermato ? '👍' : '⏳'}</span>
            <span class="comm-receipt-name">${escapeHtmlUnsafe(r.nome)}</span>
            <span class="comm-receipt-state">${r.confermato ? escapeHtmlUnsafe(t('comm.confirmed', linguaCorrente())) : escapeHtmlUnsafe(t('comm.waiting', linguaCorrente()))}</span>
        </li>
    `).join('');
    return `
        <details class="comm-receipts" ${pending > 0 ? 'open' : ''}>
            <summary class="comm-receipts-summary">
                ${escapeHtmlUnsafe(t('comm.whoConfirmed', linguaCorrente()))}
                <span class="inline-item-badge" style="margin-left:6px;">${confermeCount}/${destCount}</span>
            </summary>
            <ul class="comm-receipt-list">${items}</ul>
        </details>
    `;
}

function renderSentCommunicationCard(row, { readOnly = false, nameByUserId = null } = {}) {
    const destCount = normalizeDestinatariIds(row.destinatari).length;
    const confermeCount = Array.isArray(row.conferme) ? row.conferme.length : 0;
    const pending = countConfermePendentiInvio(row);
    const badge = pending > 0
        ? `<span class="inline-item-badge" style="background:#fef3c7;color:#92400e;">${escapeHtmlUnsafe(t('comm.pendingBadge', linguaCorrente(), { n: pending }))}</span>`
        : `<span class="inline-item-badge">👍 ${confermeCount}/${destCount || '0'}</span>`;
    const statoLabel = row.stato && row.stato !== 'attiva'
        ? `<span class="inline-item-badge">${escapeHtmlUnsafe(String(row.stato))}</span>`
        : '';
    const nameMap = nameByUserId || buildOperaioNameMapFromSquadCache();
    const receiptsHtml = destCount > 0
        ? renderSentCommunicationReceiptsHtml(row, nameMap)
        : '';
    return `
        <div class="inline-item"${readOnly ? ' style="opacity:0.92;"' : ''}>
            <div class="inline-item-head">
                <div class="inline-item-title">${escapeHtmlUnsafe(row.lavoroNome || t('ore.workFallback', linguaCorrente()))}</div>
                <div class="inline-item-sub">${escapeHtmlUnsafe(row.orario || '--:--')} • ${formatDateShort(row.data) || '-'}</div>
            </div>
            <div class="inline-item-sub">${escapeHtmlUnsafe((row.messaggio || '').slice(0, 120))}</div>
            <div class="inline-item-head" style="margin-top: 6px; margin-bottom: 0;">
                <div class="inline-item-sub">${escapeHtmlUnsafe(t('comm.receiptsTitle', linguaCorrente()))}</div>
                ${statoLabel || badge}
            </div>
            ${receiptsHtml}
        </div>
    `;
}

async function loadReceivedCommunications() {
    if (!receivedCommunicationsListEl || !currentTenantId || !currentUser) return;
    receivedCommunicationsListEl.innerHTML = vuoto(t('comm.loading', linguaCorrente()));
    if (receivedCommunicationsHistoryEl) receivedCommunicationsHistoryEl.innerHTML = '';
    setCommunicationsHistoryToggle(
        toggleReceivedCommunicationsHistoryEl,
        receivedCommunicationsHistoryEl,
        0,
        false
    );
    try {
        const rows = await filterComunicazioniWithExistingLavoro(await fetchReceivedCommunicationRows());
        const { pending, history } = partitionComunicazioniRicevuteOperaio(rows);
        if (!pending.length && !history.length) {
            receivedCommunicationsListEl.innerHTML = vuoto(t('comm.noneRecent', linguaCorrente()));
            return;
        }
        // Mostra TUTTO in lista principale (da confermare + già lette): lo storico collassabile restava invisibile su mobile/Tony.
        const mainParts = [];
        if (pending.length) {
            mainParts.push(...pending.map((row) => renderReceivedCommunicationCard(row)));
        }
        if (history.length) {
            mainParts.push(...history.map((row) => renderReceivedCommunicationCard(row, { readOnly: true })));
        }
        receivedCommunicationsListEl.innerHTML = mainParts.join('');
        // Pannello storico opzionale (duplicato) nascosto di default — tutto è già in lista.
        if (receivedCommunicationsHistoryEl) receivedCommunicationsHistoryEl.innerHTML = '';
        setCommunicationsHistoryToggle(
            toggleReceivedCommunicationsHistoryEl,
            receivedCommunicationsHistoryEl,
            0,
            false
        );
    } catch (error) {
        console.error('[FIELD-WORKSPACE] Errore comunicazioni ricevute:', error);
        receivedCommunicationsListEl.innerHTML = vuoto(t('comm.loadError', linguaCorrente()));
    }
}

async function confirmReceivedCommunication(communicationId) {
    if (!communicationId || !currentTenantId || !currentUser) return;
    try {
        const commRef = doc(getDb(), `tenants/${currentTenantId}/comunicazioni`, communicationId);
        const commDoc = await getDoc(commRef);
        if (!commDoc.exists()) return;
        const comm = commDoc.data();
        const conferme = Array.isArray(comm.conferme) ? comm.conferme.slice() : [];
        if (confermeIncludesUser(conferme, currentUser, currentUserData)) {
            setStatus(t('comm.already', linguaCorrente()));
            return;
        }
        conferme.push({
            userId: primaryManodoperaUserId(currentUser, currentUserData),
            timestamp: Timestamp.now()
        });
        await updateDoc(commRef, { conferme });
        setStatus(t('comm.confirmSent', linguaCorrente()));
        await loadReceivedCommunications();
    } catch (error) {
        console.error('[FIELD-WORKSPACE] Errore conferma comunicazione:', error);
        setStatus(t('comm.confirmError', linguaCorrente(), { message: error.message }), true);
    }
}

/**
 * Nasconde comunicazioni legate a lavori già eliminati (orfani pre-cascata).
 * @param {Array<Record<string, unknown>>} rows
 * @returns {Promise<Array<Record<string, unknown>>>}
 */
async function filterComunicazioniWithExistingLavoro(rows) {
    if (!Array.isArray(rows) || !rows.length || !currentTenantId) return rows || [];
    const db = getDb();
    if (!db) return rows;
    const ids = Array.from(new Set(
        rows
            .map((r) => (r && r.lavoroId != null ? String(r.lavoroId).trim() : ''))
            .filter(Boolean)
    ));
    if (!ids.length) return rows;
    const existing = new Set();
    await Promise.all(ids.map(async (lavoroId) => {
        try {
            const snap = await getDoc(doc(db, 'tenants', currentTenantId, 'lavori', lavoroId));
            if (snap.exists()) existing.add(lavoroId);
        } catch (_) { /* ignore */ }
    }));
    return rows.filter((r) => {
        const lid = r && r.lavoroId != null ? String(r.lavoroId).trim() : '';
        if (!lid) return true;
        return existing.has(lid);
    });
}

async function loadSentCommunications() {
    if (!sentCommunicationsListEl || !currentTenantId || !currentUser) return;
    sentCommunicationsListEl.innerHTML = vuoto(t('comm.loadingSent', linguaCorrente()));
    if (sentCommunicationsHistoryEl) sentCommunicationsHistoryEl.innerHTML = '';
    setCommunicationsHistoryToggle(
        toggleSentCommunicationsHistoryEl,
        sentCommunicationsHistoryEl,
        0,
        sentCommunicationsHistoryExpanded
    );
    try {
        const commRef = collection(getDb(), `tenants/${currentTenantId}/comunicazioni`);
        const byId = new Map();
        const capoIds = caposquadraIdsForQuery(currentUser, currentUserData);
        for (const capoId of capoIds) {
            const snap = await getDocs(query(commRef, where('caposquadraId', '==', capoId)));
            snap.forEach((d) => byId.set(d.id, { id: d.id, ...d.data() }));
        }
        const { inEvidenza, storico } = partitionComunicazioniInviateCapo(Array.from(byId.values()));
        const candidateIds = Array.from(byId.values()).map((r) => r.lavoroId).filter(Boolean);
        const liveLavoroIds = await collectLiveLavoroIdSet(currentTenantId, [], candidateIds);
        const visibiliEvidenza = inEvidenza.filter((row) => !comunicazioneRiferisceLavoroInesistente(row, liveLavoroIds));
        const visibiliStorico = storico.filter((row) => !comunicazioneRiferisceLavoroInesistente(row, liveLavoroIds));
        if (!visibiliEvidenza.length && !visibiliStorico.length) {
            sentCommunicationsListEl.innerHTML = vuoto(t('comm.noneSent', linguaCorrente()));
            return;
        }
        const nameByUserId = await ensureOperaioNamesForCommunications([...visibiliEvidenza, ...visibiliStorico]);
        if (!visibiliEvidenza.length && visibiliStorico.length) {
            sentCommunicationsHistoryExpanded = true;
        }
        if (!visibiliEvidenza.length) {
            sentCommunicationsListEl.innerHTML = vuoto(t('comm.noneHighlight', linguaCorrente()));
        } else {
            sentCommunicationsListEl.innerHTML = visibiliEvidenza
                .map((row) => renderSentCommunicationCard(row, { nameByUserId }))
                .join('');
        }
        if (sentCommunicationsHistoryEl && visibiliStorico.length) {
            sentCommunicationsHistoryEl.innerHTML = visibiliStorico
                .map((row) => renderSentCommunicationCard(row, { readOnly: true, nameByUserId }))
                .join('');
        }
        setCommunicationsHistoryToggle(
            toggleSentCommunicationsHistoryEl,
            sentCommunicationsHistoryEl,
            visibiliStorico.length,
            sentCommunicationsHistoryExpanded
        );
    } catch (error) {
        console.error('[FIELD-WORKSPACE] Errore comunicazioni inviate:', error);
        sentCommunicationsListEl.innerHTML = vuoto(t('comm.loadError', linguaCorrente()));
    }
}

async function refreshWorkspaceData() {
    await loadWorksForSelection();
    if (userIsCaposquadra) {
        await loadSquadMembersForCapo();
        await loadPendingHoursForSelectedWork();
        await loadAllPendingHoursForCapo();
        await loadSentCommunications();
        if (quickStatusEl) {
            const n = await resolveDestinatariIdsForSend();
            if (n.length > 0) {
                quickStatusEl.textContent = t('squad.ready', linguaCorrente(), { n: n.length });
                quickStatusEl.style.color = '#166534';
            } else {
                quickStatusEl.textContent = t('squad.configure', linguaCorrente());
                quickStatusEl.style.color = '#b91c1c';
            }
        }
    } else if (userIsOperaio) {
        await loadReceivedCommunications();
    }
}

/** Dopo salvataggio riuscito: svuota orari/note. La data resta sul giorno salvato se mantieniData. */
function resetQuickHoursFormFieldsForNextEntry(opzioni) {
    const mantieniData = Boolean(opzioni && opzioni.mantieniData);
    if (!mantieniData) {
        const today = getTodayIsoDate();
        if (oraDataEl) oraDataEl.value = today;
    }
    if (oraStartEl) oraStartEl.value = '';
    if (oraEndEl) oraEndEl.value = '';
    if (oraBreakEl) oraBreakEl.value = '0';
    if (oraNoteEl) oraNoteEl.value = '';
    calculateNetHours();
}

function calculateNetHours() {
    if (!hoursValueEl || !oraStartEl || !oraEndEl || !oraBreakEl) return 0;
    const start = oraStartEl.value;
    const end = oraEndEl.value;
    const breakMin = Math.max(0, parseInt(oraBreakEl.value || '0', 10) || 0);

    if (!start || !end) {
        hoursValueEl.textContent = formatOreNette(0);
        return 0;
    }

    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    const startMinutes = (sh * 60) + sm;
    const endMinutes = (eh * 60) + em;
    if (endMinutes <= startMinutes) {
        hoursValueEl.textContent = formatOreNette(0);
        return 0;
    }
    const netMinutes = Math.max(0, endMinutes - startMinutes - breakMin);
    const netHours = netMinutes / 60;
    hoursValueEl.textContent = formatOreNette(netHours);
    return netHours;
}

window.gfvFieldWorkspaceGoToHoursSlide = goToHoursSlideForTony;
window.gfvFieldWorkspaceGoToSlide = goToSlideByTokenForTony;
window.gfvFieldWorkspaceRecalcHours = calculateNetHours;
window.gfvFieldWorkspaceSelectLavoroById = selectLavoroByIdOrLabelForTony;
window.gfvFieldWorkspaceGetSelectedLavoroId = function () {
    try {
        if (selectedWorkEl && selectedWorkEl.value) return selectedWorkEl.value;
        if (selectedWork && selectedWork.id) return selectedWork.id;
        return readSavedSelectedWorkId();
    } catch (e) {
        return '';
    }
};

window.gfvOreIdInModifica = function() {
    return editingOraId ? String(editingOraId) : '';
};

window.gfvOreControllaSovrapposizione = async function(args) {
    const data = args && args.data;
    const orarioInizio = args && args.orarioInizio;
    const orarioFine = args && args.orarioFine;
    const userId = currentUser && currentUser.uid;
    if (!userId || !currentTenantId || !data || !orarioInizio || !orarioFine) {
        return { conflitti: [], messaggio: '' };
    }
    const esistenti = await caricaOreUtenteGiorno(getDb(), currentTenantId, userId, data, utenteWorkspace());
    const nuova = { data, orarioInizio, orarioFine, operaioId: userId };
    const escludiId = (args && args.escludiId) || window.gfvOreIdInModifica();
    return esitoControlloSovrapposizione(nuova, esistenti, { escludiId });
};

function utenteWorkspace() {
    return {
        id: currentUser.uid,
        uid: currentUser.uid,
        ruoli: (currentUserData && currentUserData.ruoli) || [],
        nome: currentUserData && currentUserData.nome,
        cognome: currentUserData && currentUserData.cognome
    };
}

function lavoroPerPermessi(lavoroId) {
    const fromCache = cachedLavoriById && cachedLavoriById.get(lavoroId);
    const found = (cachedWorks || []).find((w) => w.id === lavoroId);
    const raw = fromCache || (found && found.raw) || found || {};
    return {
        id: lavoroId,
        nome: (found && (found.label || found.nome)) || raw.nome || '',
        caposquadraId: raw.caposquadraId || null,
        operaioId: raw.operaioId || null,
        terreno: raw.terreno && typeof raw.terreno === 'object' ? raw.terreno : null
    };
}

function setOreSubmitMode(modifica) {
    const btn = quickHoursFormEl && quickHoursFormEl.querySelector('button[type="submit"]');
    if (btn) btn.textContent = modifica ? t('ore.saveEdit', linguaCorrente()) : t('ore.submit', linguaCorrente());
    if (oreAnnullaModificaEl) oreAnnullaModificaEl.hidden = !modifica;
}

function resetModificaOra() {
    editingOraId = '';
    editingOraLavoroId = '';
    setOreSubmitMode(false);
}

function nascondiSovrapposizioneOre() {
    if (!oreSovrapposizioneEl) return;
    oreSovrapposizioneEl.hidden = true;
    oreSovrapposizioneEl.innerHTML = '';
}

function mostraSovrapposizioneOre(error) {
    const msg = (error && error.message) || t('ore.overlapFallback', linguaCorrente());
    const testoStato = testoErroreSalvataggioOre(error);
    if (hoursStatusEl) {
        hoursStatusEl.textContent = testoStato;
        hoursStatusEl.style.color = '#b91c1c';
    }
    showAlert(msg, 'error');
    if (!oreSovrapposizioneEl) return;
    const conflitto = error && error.conflitti && error.conflitti[0];
    let bottone = '';
    if (conflitto) {
        const perm = permessiOra({
            ora: conflitto,
            lavoro: lavoroPerPermessi(conflitto.lavoroId),
            userId: currentUser.uid,
            isCaposquadra: userIsCaposquadra,
            isManager: false
        });
        if (perm.puoModificare) {
            bottone = ` <button type="button" class="field-mobile-btn" data-modifica-ora="${escapeHtmlUnsafe(conflitto.id)}" data-lavoro-id="${escapeHtmlUnsafe(conflitto.lavoroId || '')}">${escapeHtmlUnsafe(t('ore.editRow', linguaCorrente()))}</button>`;
        }
    }
    oreSovrapposizioneEl.innerHTML = `${escapeHtmlUnsafe(msg)}${bottone}`;
    oreSovrapposizioneEl.hidden = false;
}

function dipingiOreGiorno(righe, stato, giornoForzato) {
    if (!oreGiornoBoxEl) return;
    const giorno = giornoForzato || ((oraDataEl && oraDataEl.value) ? oraDataEl.value : getTodayIsoDate());
    const label = formattaGiornoBreve(giorno) || giorno;
    const lavoroId = selectedWork && selectedWork.id;
    const list = Array.isArray(righe) ? righe : [];
    if (!list.length) {
        oreGiornoBoxEl.innerHTML = `<strong>${escapeHtmlUnsafe(t('ore.dayTitle', linguaCorrente(), { giorno: label }))}</strong><div class="inline-item-sub">${escapeHtmlUnsafe(t('ore.dayEmpty', linguaCorrente()))}</div>`;
    } else {
        const voci = list.map((ora) => {
            const evidenza = lavoroId && ora.lavoroId === lavoroId;
            const lavoroRiga = lavoroPerPermessi(ora.lavoroId);
            const perm = permessiOra({
                ora,
                lavoro: lavoroRiga,
                userId: currentUser.uid,
                isCaposquadra: userIsCaposquadra,
                isManager: false,
                terreno: lavoroRiga.terreno || null
            });
            let azioni = '';
            if (perm.puoModificare) {
                azioni += `<button type="button" data-modifica-ora="${escapeHtmlUnsafe(ora.id)}" data-lavoro-id="${escapeHtmlUnsafe(ora.lavoroId || '')}">✏️</button> `;
            }
            if (perm.puoEliminare) {
                azioni += `<button type="button" data-elimina-ora="${escapeHtmlUnsafe(ora.id)}" data-lavoro-id="${escapeHtmlUnsafe(ora.lavoroId || '')}">🗑️</button>`;
            }
            if (!perm.puoModificare && !perm.puoEliminare && perm.motivoBlocco) {
                azioni = `<span title="${escapeHtmlUnsafe(perm.motivoBlocco)}">${ora.stato === 'validate' ? '🔒' : 'Solo consultazione'}</span>`;
            }
            const chiRiga = chiValidaOra({ ora, lavoro: lavoroPerPermessi(ora.lavoroId) });
            const tracciaGiorno = formatTracciaOra(ora, () => '');
            return `<div style="padding:6px 0;${evidenza ? 'background:#e7f6ec;border-radius:6px;padding:6px;' : ''}">
                <div>${escapeHtmlUnsafe(ora.lavoroNome || t('ore.workFallback', linguaCorrente()))} · ${escapeHtmlUnsafe(ora.orarioInizio || '')}–${escapeHtmlUnsafe(ora.orarioFine || '')} · ${escapeHtmlUnsafe(t('valida.pauseMin', linguaCorrente(), { n: Number(ora.pauseMinuti) || 0 }))} · ${formattaOreMinuti(ora.oreNette || 0)} · ${escapeHtmlUnsafe(etichettaStatoAttualeOra(ora, chiRiga))}</div>
                ${tracciaGiorno ? `<div class="inline-item-sub">${escapeHtmlUnsafe(tracciaGiorno)}</div>` : ''}
                <div>${azioni}</div>
            </div>`;
        }).join('');
        const totale = sommaOreNette(list.filter((r) => r.stato !== 'rifiutate'));
        oreGiornoBoxEl.innerHTML = `<strong>${escapeHtmlUnsafe(t('ore.dayTitle', linguaCorrente(), { giorno: label }))}</strong>${voci}<div style="margin-top:6px;"><strong>${escapeHtmlUnsafe(t('ore.dayTotal', linguaCorrente(), { ore: formattaOreMinuti(totale) }))}</strong></div>`;
    }
    const loading = stato === 'loading';
    oreGiornoBoxEl.setAttribute('data-state', stato || 'ready');
    oreGiornoBoxEl.setAttribute('data-pronto', '1');
    oreGiornoBoxEl.classList.toggle('ore-giorno-loading', loading);
}

async function attendiRitardoLetturaOre() {
    const ms = Number(window.__gfvRitardaLetturaOreMs) || 0;
    if (ms > 0) await new Promise((resolve) => setTimeout(resolve, ms));
}

let letturaOreSeq = 0;

function dipingiRiquadroOreNonDisponibile(giorno) {
    if (!oreGiornoBoxEl) return;
    const label = formattaGiornoBreve(giorno) || giorno;
    const testo = testoRiquadroOreNonDisponibile(label);
    oreGiornoBoxEl.innerHTML = `<span class="ore-giorno-non-disponibile">${escapeHtmlUnsafe(testo)}</span>`;
    oreGiornoBoxEl.setAttribute('data-state', 'ready');
    oreGiornoBoxEl.setAttribute('data-pronto', '1');
    oreGiornoBoxEl.classList.remove('ore-giorno-loading');
}

function memorizzaOreGiorno(righe, giorno) {
    oreGiornoRows = righe;
    oreGiornoRowsGiorno = giorno || '';
}

function dipingiOreGiornoInCaricamento(giorno) {
    if (!oreGiornoBoxEl) return;
    const label = formattaGiornoBreve(giorno) || giorno;
    const vista = vistaOreGiornoInAttesa(
        t('ore.dayTitle', linguaCorrente(), { giorno: label }),
        t('ore.loadingDay', linguaCorrente())
    );
    oreGiornoBoxEl.innerHTML = `<strong>${escapeHtmlUnsafe(vista.titolo)}</strong><div class="inline-item-sub">${escapeHtmlUnsafe(vista.corpo)}</div>`;
    oreGiornoBoxEl.setAttribute('data-state', 'loading');
    oreGiornoBoxEl.setAttribute('data-pronto', '1');
    oreGiornoBoxEl.classList.add('ore-giorno-loading');
}

function esitoFinestraOreCompletate(lavoro, giorno) {
    if (!lavoro || !giorno) return { ok: true, motivo: '' };
    if (isLavoroSolaLettura(lavoro, lavoro.terreno)) {
        return { ok: false, motivo: MESSAGGIO_ORE_SOLA_LETTURA };
    }
    return lavoroSelezionabilePerOre({
        lavoro,
        ruolo: ruoloCampoPerOre(),
        oggi: new Date(),
        giorno,
        terreno: lavoro.terreno || null
    });
}

function aggiornaAvvisoFinestraOre() {
    if (!oraFuoriFinestraEl) return;
    const btn = quickHoursFormEl && quickHoursFormEl.querySelector('button[type="submit"]');
    if (salvataggioOreInCorso || window.__gfvOreSalvataggioInCorso) return;
    const giorno = oraDataEl && oraDataEl.value ? oraDataEl.value.trim() : '';
    const esito = esitoFinestraOreCompletate(lavoroRawSelezionatoPerOre(), giorno);
    if (!esito.ok) {
        oraFuoriFinestraEl.textContent = esito.motivo || '';
        oraFuoriFinestraEl.hidden = false;
        if (btn) btn.disabled = true;
        return;
    }
    oraFuoriFinestraEl.hidden = true;
    oraFuoriFinestraEl.textContent = '';
    if (btn) btn.disabled = false;
}

async function aggiornaRiquadroOreGiorno(giornoForzato) {
    if (!oreGiornoBoxEl || !currentTenantId || !currentUser) return { ok: false, codice: '' };
    const giorno = giornoRiquadroOre(
        giornoForzato,
        oraDataEl && oraDataEl.value,
        getTodayIsoDate()
    );
    const seq = ++letturaOreSeq;
    dipingiOreGiornoInCaricamento(giorno);
    try {
        await attendiRitardoLetturaOre();
        if (seq !== letturaOreSeq) return { ok: true, codice: '' };
        const righe = await caricaOreUtenteGiorno(getDb(), currentTenantId, currentUser.uid, giorno, utenteWorkspace());
        if (seq !== letturaOreSeq) return { ok: true, codice: '' };
        memorizzaOreGiorno(righe, giorno);
        dipingiOreGiorno(righe, 'ready', giorno);
        return { ok: true, codice: '' };
    } catch (error) {
        if (seq !== letturaOreSeq) return { ok: true, codice: '' };
        const codice = error && error.code ? String(error.code) : '';
        const passo = error && error.passoLetturaOre ? String(error.passoLetturaOre) : 'ore';
        segnalaRiquadroOreNonLeggibile(passo, codice);
        dipingiRiquadroOreNonDisponibile(giorno);
        return { ok: false, codice };
    }
}

async function riallineaRiquadroOreGiorno(precedente, giorno) {
    const esito = await aggiornaRiquadroOreGiorno(giorno);
    if (!esito || esito.ok) return;
    const vista = esitoRiquadroOreSuErrore({
        codice: esito.codice,
        etichettaGiorno: formattaGiornoBreve(giorno) || giorno,
        dopoSalvataggio: true
    });
    memorizzaOreGiorno(precedente, giorno);
    dipingiOreGiorno(precedente, 'ready', giorno);
    if (vista.avviso) showAlert(vista.avviso, 'warning');
}

async function avviaModificaOraGiorno(oraId, lavoroId) {
    const ora = oreGiornoRows.find((r) => r.id === oraId && (!lavoroId || r.lavoroId === lavoroId));
    if (!ora) return;
    if (lavoroId && (!selectedWork || selectedWork.id !== lavoroId)) {
        await selectLavoroByIdOrLabelForTony(lavoroId);
    }
    editingOraId = ora.id;
    editingOraLavoroId = ora.lavoroId;
    if (oraDataEl) oraDataEl.value = chiaveGiornoOra(ora.data);
    if (oraStartEl) oraStartEl.value = ora.orarioInizio || '';
    if (oraEndEl) oraEndEl.value = ora.orarioFine || '';
    if (oraBreakEl) oraBreakEl.value = String(ora.pauseMinuti || 0);
    if (oraNoteEl) oraNoteEl.value = ora.note || '';
    calculateNetHours();
    aggiornaAvvisoFinestraOre();
    aggiornaRiquadroOreGiorno().catch(() => {});
    setOreSubmitMode(true);
    nascondiSovrapposizioneOre();
    if (quickHoursFormEl && typeof quickHoursFormEl.scrollIntoView === 'function') {
        quickHoursFormEl.scrollIntoView({ block: 'nearest' });
    }
}

async function eliminaOraGiorno(oraId, lavoroId) {
    if (!confirm(t('ore.deleteConfirm', linguaCorrente()))) return;
    try {
        await eliminaOraPropria(getDb(), currentTenantId, utenteWorkspace(), lavoroId, oraId);
        showAlert(t('ore.deleted', linguaCorrente()), 'success');
        if (editingOraId === oraId) {
            resetModificaOra();
            resetQuickHoursFormFieldsForNextEntry();
        }
        const precedenteOre = oreGiornoRows.slice();
        const giornoOre = (oraDataEl && oraDataEl.value) ? oraDataEl.value : getTodayIsoDate();
        const dopoElimina = righeGiornoDopoEliminazione(oreGiornoRows, oraId);
        memorizzaOreGiorno(dopoElimina, giornoOre);
        dipingiOreGiorno(dopoElimina, 'loading', giornoOre);
        await riallineaRiquadroOreGiorno(precedenteOre, giornoOre);
    } catch (error) {
        showAlert(error.message || t('ore.deleteError', linguaCorrente()), 'error');
    }
}

let salvataggioOreInCorso = false;
let moduliEffettiviWorkspace = [];
let guastoEmbedTimer = null;
let nomeAziendaWorkspace = '';

function emettiEsitoOra(nome, detail) {
    const ev = new CustomEvent(nome, { detail });
    window.dispatchEvent(ev);
    try {
        if (window.parent && window.parent !== window) {
            window.parent.dispatchEvent(new CustomEvent(nome, { detail }));
        }
    } catch (eEv) { /* ignore */ }
}

function ruoloCampoPerOre() {
    const ruoli = Array.isArray(currentUserData && currentUserData.ruoli)
        ? currentUserData.ruoli.map((r) => String(r || '').toLowerCase().trim())
        : [];
    if (ruoli.includes('manager')) return 'manager';
    if (userIsCaposquadra || ruoli.includes('caposquadra')) return 'caposquadra';
    return 'operaio';
}

function lavoroRawSelezionatoPerOre() {
    const idModifica = editingOraId ? (editingOraLavoroId || '') : '';
    if (selectedWork && selectedWork.raw && (!idModifica || selectedWork.id === idModifica)) {
        return selectedWork.raw;
    }
    const id = idModifica || (selectedWork && selectedWork.id) || '';
    const found = Array.isArray(cachedWorks) ? cachedWorks.find((w) => w.id === id) : null;
    if (found && found.raw) return found.raw;
    return (selectedWork && selectedWork.raw) || null;
}

const CHIAVE_BOZZA_ORE = 'gfv_bozza_ore_workspace';

function leggiBozzaOreWorkspace() {
    try {
        const raw = sessionStorage.getItem(CHIAVE_BOZZA_ORE);
        return raw ? JSON.parse(raw) : null;
    } catch (error) {
        return null;
    }
}

function salvaBozzaOreWorkspace() {
    if (!quickHoursFormEl) return;
    try {
        sessionStorage.setItem(CHIAVE_BOZZA_ORE, JSON.stringify({
            data: oraDataEl ? oraDataEl.value : '',
            inizio: oraStartEl ? oraStartEl.value : '',
            fine: oraEndEl ? oraEndEl.value : '',
            pausa: oraBreakEl ? oraBreakEl.value : '0',
            note: oraNoteEl ? oraNoteEl.value : '',
            lavoroId: (selectedWork && selectedWork.id) || ''
        }));
    } catch (error) { /* ignore */ }
}

function cancellaBozzaOreWorkspace() {
    try { sessionStorage.removeItem(CHIAVE_BOZZA_ORE); } catch (error) { /* ignore */ }
}

function ripristinaBozzaOreWorkspace() {
    const bozza = leggiBozzaOreWorkspace();
    if (!bozza) return;
    if (oraDataEl && bozza.data) oraDataEl.value = bozza.data;
    if (oraStartEl && bozza.inizio) oraStartEl.value = bozza.inizio;
    if (oraEndEl && bozza.fine) oraEndEl.value = bozza.fine;
    if (oraBreakEl && bozza.pausa != null && bozza.pausa !== '') oraBreakEl.value = String(bozza.pausa);
    if (oraNoteEl && bozza.note) oraNoteEl.value = bozza.note;
    calculateNetHours();
}

function collegaBozzaOreWorkspace() {
    if (!quickHoursFormEl || quickHoursFormEl.dataset.bozzaBound === '1') return;
    quickHoursFormEl.dataset.bozzaBound = '1';
    ['input', 'change'].forEach((tipo) => {
        quickHoursFormEl.addEventListener(tipo, () => salvaBozzaOreWorkspace());
    });
}

async function saveQuickHours(event) {
    event.preventDefault();
    if (salvataggioOreInCorso || window.__gfvOreSalvataggioInCorso) {
        if (hoursStatusEl) {
            hoursStatusEl.textContent = 'Sto già salvando le ore. Aspetta un attimo.';
            hoursStatusEl.style.color = '#b45309';
        }
        return;
    }
    if (!hoursStatusEl) return;
    nascondiSovrapposizioneOre();
    if (!selectedWork || !currentTenantId || !currentUser) {
        hoursStatusEl.textContent = t('ore.needWork', linguaCorrente());
        hoursStatusEl.style.color = '#b91c1c';
        return;
    }
    const dateIso = (oraDataEl && oraDataEl.value) ? oraDataEl.value.trim() : '';
    const start = oraStartEl ? oraStartEl.value : '';
    const end = oraEndEl ? oraEndEl.value : '';
    if (!dateIso) {
        hoursStatusEl.textContent = t('ore.needDate', linguaCorrente());
        hoursStatusEl.style.color = '#b91c1c';
        return;
    }
    if (!start || !end) {
        hoursStatusEl.textContent = t('ore.needTimes', linguaCorrente());
        hoursStatusEl.style.color = '#b91c1c';
        return;
    }
    const netHours = calculateNetHours();
    if (netHours <= 0) {
        hoursStatusEl.textContent = t('ore.needPositive', linguaCorrente());
        hoursStatusEl.style.color = '#b91c1c';
        return;
    }
    const lavoroOre = lavoroRawSelezionatoPerOre();
    if (lavoroOre) {
        const esitoOre = lavoroSelezionabilePerOre({
            lavoro: lavoroOre,
            ruolo: ruoloCampoPerOre(),
            oggi: new Date(),
            giorno: dateIso,
            terreno: lavoroOre.terreno || null
        });
        if (!esitoOre.ok) {
            hoursStatusEl.textContent = esitoOre.motivo || t('ore.notSelectable', linguaCorrente());
            hoursStatusEl.style.color = '#b91c1c';
            return;
        }
    }

    const btnSalvaOre = quickHoursFormEl && quickHoursFormEl.querySelector('button[type="submit"]');
    const testoBtnSalvaOre = btnSalvaOre ? btnSalvaOre.textContent : t('ore.submit', linguaCorrente());
    salvataggioOreInCorso = true;
    window.__gfvOreSalvataggioInCorso = true;
    hoursStatusEl.textContent = t('ore.saving', linguaCorrente());
    hoursStatusEl.style.color = '#b45309';
    if (btnSalvaOre) {
        btnSalvaOre.disabled = true;
        btnSalvaOre.textContent = t('ore.saving', linguaCorrente());
    }

    try {
        const pauseMin = Math.max(0, parseInt((oraBreakEl && oraBreakEl.value) || '0', 10) || 0);
        const patch = {
            data: dateIso,
            orarioInizio: start,
            orarioFine: end,
            pauseMinuti: pauseMin,
            note: (oraNoteEl && oraNoteEl.value) ? oraNoteEl.value.trim() : ''
        };
        const mezzoLavoro = mezzoDaLavoroPerSegnaturaOre({
            lavoro: selectedWork && selectedWork.raw,
            operaioId: currentUser && currentUser.uid,
            moduli: moduliEffettiviWorkspace
        });
        if (mezzoLavoro) {
            patch.macchinaId = mezzoLavoro.macchinaId;
            patch.attrezzoId = mezzoLavoro.attrezzoId;
            patch.oreMacchina = oreMacchinaDaSalvare(patch, netHours);
        }
        let idSalvata = editingOraId || '';
        if (editingOraId) {
            await modificaOraPropria(
                getDb(),
                currentTenantId,
                utenteWorkspace(),
                editingOraLavoroId || selectedWork.id,
                editingOraId,
                patch
            );
        } else {
            idSalvata = await salvaNuovaOra(getDb(), currentTenantId, utenteWorkspace(), {
                ...patch,
                lavoroId: selectedWork.id,
                terrenoId: selectedWork.raw?.terrenoId || null,
                operaioId: currentUser.uid
            });
        }
        const chiOre = chiValidaOra({
            ora: { operaioId: currentUser.uid },
            lavoro: lavoroPerPermessi(selectedWork.id)
        });
        emettiEsitoOra('gfv-ora-salvata', {
            ok: true,
            id: idSalvata || '',
            lavoroId: editingOraLavoroId || selectedWork.id,
            lavoroNome: selectedWork.label || '',
            data: dateIso,
            inizio: start,
            fine: end,
            pausa: pauseMin,
            stato: 'in_attesa',
            chiValida: chiOre
        });
        hoursStatusEl.textContent = t('ore.saved', linguaCorrente(), { ore: formatOreNette(netHours) });
        hoursStatusEl.style.color = '#166534';
        if (!editingOraId) {
            const chi = chiValidaOra({
                ora: { operaioId: currentUser.uid },
                lavoro: lavoroPerPermessi(selectedWork.id)
            });
            showAlert(messaggioOraSegnataConSuccesso(chi), 'success', 8000);
        } else {
            showAlert(t('ore.updated', linguaCorrente()), 'success', 8000);
        }
        const precedenteOre = oreGiornoRows.slice();
        const lavoroIdSalvato = editingOraLavoroId || selectedWork.id;
        const rigaSalvata = {
            id: idSalvata,
            lavoroId: lavoroIdSalvato,
            lavoroNome: selectedWork.label || '',
            orarioInizio: start,
            orarioFine: end,
            pauseMinuti: pauseMin,
            oreNette: calcolaOreNette(start, end, pauseMin),
            stato: 'da_validare',
            data: dateIso
        };
        const dopoSalva = righeGiornoDopoSalvataggio(oreGiornoRows, rigaSalvata);
        memorizzaOreGiorno(dopoSalva, dateIso);
        dipingiOreGiorno(dopoSalva, 'loading', dateIso);
        resetModificaOra();
        resetQuickHoursFormFieldsForNextEntry({ mantieniData: true });
        cancellaBozzaOreWorkspace();
        await riallineaRiquadroOreGiorno(precedenteOre, dateIso);
        window.__gfvFormSporco = false;
    } catch (error) {
        console.error('[FIELD-WORKSPACE] Errore salvataggio ore:', error);
        if (error && error.code === 'ORE_SOVRAPPOSTE') {
            emettiEsitoOra('gfv-ora-salvataggio-errore', {
                ok: false,
                codice: 'ORE_SOVRAPPOSTE',
                messaggio: error.message || ''
            });
            mostraSovrapposizioneOre(error);
            return;
        }
        hoursStatusEl.textContent = t('ore.saveError', linguaCorrente(), { message: error.message });
        hoursStatusEl.style.color = '#b91c1c';
        emettiEsitoOra('gfv-ora-salvataggio-errore', {
            ok: false,
            codice: (error && error.code) || '',
            messaggio: hoursStatusEl.textContent
        });
        showAlert(hoursStatusEl.textContent, 'error');
    }     finally {
        salvataggioOreInCorso = false;
        window.__gfvOreSalvataggioInCorso = false;
        if (btnSalvaOre && btnSalvaOre.textContent === t('ore.saving', linguaCorrente())) btnSalvaOre.textContent = testoBtnSalvaOre;
        aggiornaAvvisoFinestraOre();
    }
}

function bindWorkSelection() {
    const onChange = (value) => {
        if (!value) return;
        const found = cachedWorks.find((w) => w.id === value);
        if (found) {
            selectedWork = found;
            syncLavoroOperativoEmbeds();
        }
        if (selectedWorkEl && selectedWorkEl.value !== value) selectedWorkEl.value = value;
        if (quickWorkSelectEl && quickWorkSelectEl.value !== value) quickWorkSelectEl.value = value;
        try {
            writeSavedSelectedWorkId(value);
        } catch (error) {
            // ignore
        }
        syncTonyFieldWorkspaceTableData();
        aggiornaAvvisoFinestraOre();
        aggiornaRiquadroOreGiorno().catch(() => {});
    };
    if (selectedWorkEl) {
        selectedWorkEl.addEventListener('change', (e) => onChange(e.target.value));
    }
    if (quickWorkSelectEl) {
        quickWorkSelectEl.addEventListener('change', (e) => onChange(e.target.value));
    }
    if (refreshWorksBtnEl) {
        refreshWorksBtnEl.addEventListener('click', async () => {
            await refreshWorkspaceData();
            setStatus(t('lavoro.worksUpdated', linguaCorrente()));
        });
    }
}

async function sendQuickCommunication(event) {
    event.preventDefault();
    if (!quickStatusEl) return;
    if (!currentTenantId || !currentUser) {
        quickStatusEl.textContent = t('comm.session', linguaCorrente());
        quickStatusEl.style.color = '#b91c1c';
        return;
    }

    const workId = quickWorkSelectEl ? quickWorkSelectEl.value : '';
    const dateIso = document.getElementById('quick-comm-date')?.value || getTodayIsoDate();
    const timeValue = document.getElementById('quick-comm-time')?.value || '07:00';
    const message = (document.getElementById('quick-comm-message')?.value || '').trim();

    if (!workId || !message) {
        quickStatusEl.textContent = t('comm.needWorkMessage', linguaCorrente());
        quickStatusEl.style.color = '#b91c1c';
        return;
    }

    const selected = cachedWorks.find((w) => w.id === workId);
    const destinatari = await resolveDestinatariIdsForSend();
    if (!destinatari.length) {
        quickStatusEl.textContent = t('squad.noneToNotify', linguaCorrente());
        quickStatusEl.style.color = '#b91c1c';
        return;
    }
    const caposquadraNome = `${currentUserData?.nome || ''} ${currentUserData?.cognome || ''}`.trim();
    try {
        const [y, m, d] = dateIso.split('-').map(Number);
        const dataDate = new Date(y, (m || 1) - 1, d || 1);
        await addDoc(collection(getDb(), `tenants/${currentTenantId}/comunicazioni`), {
            caposquadraId: primaryManodoperaUserId(currentUser, currentUserData),
            caposquadraNome: caposquadraNome || undefined,
            lavoroId: workId,
            lavoroNome: selected?.label || 'Lavoro',
            messaggio: message,
            data: Timestamp.fromDate(dataDate),
            orario: timeValue,
            stato: 'attiva',
            conferme: [],
            destinatari,
            createdAt: serverTimestamp(),
            source: 'mobile_field_workspace'
        });
        quickStatusEl.textContent = t('comm.sentCount', linguaCorrente(), { n: destinatari.length });
        quickStatusEl.style.color = '#166534';
        const msgInput = document.getElementById('quick-comm-message');
        if (msgInput) msgInput.value = '';
        await loadSentCommunications();
    } catch (error) {
        console.error('[FIELD-WORKSPACE] Errore invio comunicazione:', error);
        quickStatusEl.textContent = t('comm.sendError', linguaCorrente(), { message: error.message });
        quickStatusEl.style.color = '#b91c1c';
    }
}

function bindOperaioModal() {
    if (!operaioModalEl) return;
    operaioModalEl.addEventListener('click', (event) => {
        const t = event.target;
        if (t instanceof HTMLElement && t.getAttribute('data-close-modal') != null) {
            closeOperaioContactModal();
        }
    });
    const blockDisabled = (event) => {
        const a = event.currentTarget;
        if (a instanceof HTMLAnchorElement && a.classList.contains('is-disabled')) {
            event.preventDefault();
        }
    };
    if (operaioContactCallEl) operaioContactCallEl.addEventListener('click', blockDisabled);
    if (operaioContactMailEl) operaioContactMailEl.addEventListener('click', blockDisabled);
}

function bindInlineSectionsActions() {
    if (btnIngrandisciLavoroEl) {
        btnIngrandisciLavoroEl.addEventListener('click', toggleIngrandisciLavoro);
    }
    if (receivedCommunicationsListEl) {
        receivedCommunicationsListEl.addEventListener('click', async (event) => {
            const target = event.target;
            if (!(target instanceof HTMLElement)) return;
            const commId = target.getAttribute('data-confirm-comm-id');
            if (!commId) return;
            await confirmReceivedCommunication(commId);
        });
    }
    if (toggleReceivedCommunicationsHistoryEl) {
        toggleReceivedCommunicationsHistoryEl.addEventListener('click', () => {
            receivedCommunicationsHistoryExpanded = !receivedCommunicationsHistoryExpanded;
            const count = receivedCommunicationsHistoryEl
                ? receivedCommunicationsHistoryEl.querySelectorAll('.inline-item').length
                : 0;
            setCommunicationsHistoryToggle(
                toggleReceivedCommunicationsHistoryEl,
                receivedCommunicationsHistoryEl,
                count,
                receivedCommunicationsHistoryExpanded
            );
        });
    }
    if (toggleSentCommunicationsHistoryEl) {
        toggleSentCommunicationsHistoryEl.addEventListener('click', () => {
            sentCommunicationsHistoryExpanded = !sentCommunicationsHistoryExpanded;
            const count = sentCommunicationsHistoryEl
                ? sentCommunicationsHistoryEl.querySelectorAll('.inline-item').length
                : 0;
            setCommunicationsHistoryToggle(
                toggleSentCommunicationsHistoryEl,
                sentCommunicationsHistoryEl,
                count,
                sentCommunicationsHistoryExpanded
            );
        });
    }
    const onPendingHoursClick = async (event) => {
        const target = event.target;
        if (!(target instanceof HTMLElement)) return;
        const approveId = target.getAttribute('data-approve-hour-id');
        const rejectId = target.getAttribute('data-reject-hour-id');
        if (!approveId && !rejectId) return;
        const lavoroId = target.getAttribute('data-lavoro-id') || selectedWork?.id;
        try {
            if (approveId) {
                await updateHourValidationStatus(approveId, 'validate', lavoroId);
            } else if (rejectId) {
                const motivo = window.prompt(t('valida.reasonPrompt', linguaCorrente()));
                if (motivo == null || !String(motivo).trim()) {
                    showAlert(t('valida.reasonAlert', linguaCorrente()), 'error', 8000);
                    return;
                }
                const rifiutata = await updateHourValidationStatus(rejectId, 'rifiutate', lavoroId, motivo.trim());
                if (rifiutata) showAlert(t('valida.rejected', linguaCorrente()), 'success', 8000);
            }
            await loadPendingHoursForSelectedWork();
            await loadAllPendingHoursForCapo();
        } catch (error) {
            console.error('[FIELD-WORKSPACE] Errore aggiornamento validazione ore:', error);
            showAlert((error && error.message) || t('valida.updateError', linguaCorrente()), 'error');
        }
    };
    if (pendingHoursListEl) pendingHoursListEl.addEventListener('click', onPendingHoursClick);
    if (pendingHoursAllListEl) pendingHoursAllListEl.addEventListener('click', onPendingHoursClick);
    if (btnRefreshPendingHoursEl) {
        btnRefreshPendingHoursEl.addEventListener('click', () => {
            loadAllPendingHoursForCapo().catch(() => {});
        });
    }
}

function bindPullToRefresh() {
    if (!swiperEl) return;
    swiperEl.addEventListener('touchstart', (event) => {
        const t = event.touches && event.touches[0];
        if (!t) return;
        pullTouchStartY = t.clientY;
        pullTouchStartX = t.clientX;
    }, { passive: true });

    swiperEl.addEventListener('touchend', async (event) => {
        const t = event.changedTouches && event.changedTouches[0];
        if (!t) return;
        const deltaY = t.clientY - pullTouchStartY;
        const deltaX = Math.abs(t.clientX - pullTouchStartX);
        const onFirstSlide = currentSlideIndex === 0;
        const pageOnTop = (window.scrollY || document.documentElement.scrollTop || 0) <= 4;
        if (onFirstSlide && pageOnTop && deltaY > 80 && deltaX < 45) {
            setStatus(t('status.refreshing', linguaCorrente()));
            try {
                await refreshWorkspaceData();
                setStatus(t('status.refreshed', linguaCorrente()));
            } catch (error) {
                console.error('[FIELD-WORKSPACE] Errore pull-to-refresh:', error);
                setStatus(t('status.refreshError', linguaCorrente()), true);
            }
        }
    }, { passive: true });
}

function aggiornaVociMenuCampo() {
    if (fieldSwitchTenantButtonEl) {
        fieldSwitchTenantButtonEl.hidden = !voceCambiaAziendaVisibile(menuNumeroAziende);
    }
}

function applicaStatoMenuCampo(pronto) {
    workspacePronto = pronto === true;
    const abilitato = menuCampoAbilitato(workspacePronto);
    if (optionsMenuEl) optionsMenuEl.dataset.pronto = abilitato ? '1' : '0';
    const preparing = document.getElementById('field-options-preparing');
    if (preparing) preparing.hidden = abilitato;
    if (!optionsMenuEl) return;
    optionsMenuEl.querySelectorAll('.field-options-link').forEach((el) => {
        if (el.id === 'field-logout-button' || el.id === 'field-lang-open') {
            el.removeAttribute('aria-disabled');
            return;
        }
        if (abilitato) el.removeAttribute('aria-disabled');
        else el.setAttribute('aria-disabled', 'true');
    });
}

async function logoutFieldWorkspace() {
    try {
        const auth = getAuthInstance();
        const user = auth && auth.currentUser;
        if (user) {
            try {
                await updateDoc(doc(getDb(), 'users', user.uid), { isOnline: false });
            } catch (error) {
                console.warn('[FIELD-WORKSPACE] stato offline prima del logout:', error);
            }
        }
        try {
            sessionStorage.removeItem('gfv_expected_user_id');
            sessionStorage.removeItem('gfv_user_just_registered');
        } catch (error) {
            /* ignore */
        }
        pulisciIndizioIngresso();
        try {
            const { segnaLogoutVolontario } = await import('../../js/login-motivo-helpers.js');
            segnaLogoutVolontario();
        } catch (error) {
            /* ignore */
        }
        await signOut(auth);
        window.location.href = await loginPageUrl('../auth/login-standalone.html');
    } catch (error) {
        console.error('[FIELD-WORKSPACE] Errore logout:', error);
        showAlert(t('status.logoutError', linguaCorrente()), 'error');
    }
}

async function setupFieldTenantSwitch(userId) {
    if (!fieldSwitchTenantButtonEl || !userId) return;
    try {
        const { getUserTenants } = await import('../../services/tenant-service.js');
        const tenants = await getUserTenants(userId);
        menuNumeroAziende = Array.isArray(tenants) ? tenants.length : 0;
        aggiornaVociMenuCampo();
        if (!voceCambiaAziendaVisibile(menuNumeroAziende)) {
            fieldSwitchTenantButtonEl.onclick = null;
            return;
        }
        fieldSwitchTenantButtonEl.onclick = async () => {
            if (!menuCampoAbilitato(workspacePronto)) return;
            try {
                const { showTenantSelector, handleTenantSelection } = await import('../../services/tenant-selection-service.js');
                await showTenantSelector(tenants, async (tenantId) => {
                    try {
                        await handleTenantSelection(tenantId);
                        window.location.reload();
                    } catch (error) {
                        console.error('[FIELD-WORKSPACE] cambio azienda:', error);
                        showAlert(t('status.tenantError', linguaCorrente()), 'error');
                    }
                });
            } catch (error) {
                console.error('[FIELD-WORKSPACE] selettore azienda:', error);
                showAlert(t('status.tenantError', linguaCorrente()), 'error');
            }
        };
    } catch (error) {
        console.warn('[FIELD-WORKSPACE] setup cambio azienda:', error);
        menuNumeroAziende = 0;
        aggiornaVociMenuCampo();
        fieldSwitchTenantButtonEl.onclick = null;
    }
}

function bindToolbar() {
    const langOpenEl = document.getElementById('field-lang-open');
    const langDialogEl = document.getElementById('field-lang-dialog');
    disegnaElencoLingue();
    if (langOpenEl) {
        langOpenEl.addEventListener('click', (event) => {
            event.preventDefault();
            apriDialogoLingua();
        });
    }
    if (langDialogEl) {
        langDialogEl.addEventListener('click', (event) => {
            event.stopPropagation();
            if (event.target === langDialogEl) chiudiDialogoLingua();
        });
        const langCloseEl = langDialogEl.querySelector('[data-field-lang-close]');
        if (langCloseEl) {
            langCloseEl.addEventListener('click', () => chiudiDialogoLingua());
        }
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !langDialogEl.hidden) chiudiDialogoLingua();
        });
    }
    if (fieldLogoutButtonEl) {
        fieldLogoutButtonEl.addEventListener('click', () => {
            logoutFieldWorkspace().catch(() => {});
        });
    }

    if (btnOpenOptionsEl && optionsMenuEl) {
        btnOpenOptionsEl.addEventListener('click', (event) => {
            event.stopPropagation();
            optionsMenuEl.hidden = !optionsMenuEl.hidden;
        });
        optionsMenuEl.addEventListener('click', (event) => {
            const target = event.target instanceof Element
                ? event.target.closest('.field-options-link')
                : null;
            if (!target || target.id === 'field-logout-button' || target.id === 'field-lang-open') return;
            if (!menuCampoAbilitato(workspacePronto)) {
                event.preventDefault();
                event.stopPropagation();
            }
        });
        document.addEventListener('click', (event) => {
            if (!optionsMenuEl.hidden) {
                const target = event.target;
                if (!(target instanceof Node)) return;
                const wrap = btnOpenOptionsEl.closest('.field-options-wrap');
                if (wrap && !wrap.contains(target)) {
                    optionsMenuEl.hidden = true;
                }
            }
        });
    }

    const btnRetryStatistiche = document.getElementById('btn-retry-statistiche');
    if (btnRetryStatistiche) {
        btnRetryStatistiche.addEventListener('click', () => {
            ricaricaStatistiche();
        });
    }

    if (quickFormEl) {
        quickFormEl.addEventListener('submit', sendQuickCommunication);
    }
    if (quickHoursFormEl) {
        quickHoursFormEl.addEventListener('submit', saveQuickHours);
        collegaBozzaOreWorkspace();
        ripristinaBozzaOreWorkspace();
    }
    const btnRetryGuasto = document.getElementById('btn-retry-guasto');
    if (btnRetryGuasto) {
        btnRetryGuasto.addEventListener('click', () => ricaricaGuastoEmbed());
    }
    osservaSlideGuasto();
    osservaSlideStatistiche();
    if (segnalaAssenzaFormEl) {
        segnalaAssenzaFormEl.addEventListener('submit', submitSegnalaAssenza);
    }
    if (assenzaSegnalaGiornoEl && !assenzaSegnalaGiornoEl.value) {
        assenzaSegnalaGiornoEl.value = toGiornoKey(new Date());
    }
    if (oraStartEl) oraStartEl.addEventListener('input', calculateNetHours);
    if (oraEndEl) oraEndEl.addEventListener('input', calculateNetHours);
    if (oraBreakEl) oraBreakEl.addEventListener('input', calculateNetHours);
    if (oraDataEl) oraDataEl.addEventListener('change', () => {
        aggiornaAvvisoFinestraOre();
        aggiornaRiquadroOreGiorno().catch(() => {});
    });
    if (oreAnnullaModificaEl) {
        oreAnnullaModificaEl.addEventListener('click', () => {
            resetModificaOra();
            resetQuickHoursFormFieldsForNextEntry();
            nascondiSovrapposizioneOre();
            aggiornaAvvisoFinestraOre();
            aggiornaRiquadroOreGiorno().catch(() => {});
            if (typeof window.__tonySegnaOreAnnulla === 'function') window.__tonySegnaOreAnnulla('annulla');
        });
    }
    const onOreGiornoClick = async (event) => {
        const target = event.target;
        if (!(target instanceof HTMLElement)) return;
        const modificaId = target.getAttribute('data-modifica-ora');
        const eliminaId = target.getAttribute('data-elimina-ora');
        const lavoroId = target.getAttribute('data-lavoro-id') || '';
        if (modificaId) await avviaModificaOraGiorno(modificaId, lavoroId);
        else if (eliminaId) await eliminaOraGiorno(eliminaId, lavoroId);
    };
    if (oreGiornoBoxEl) oreGiornoBoxEl.addEventListener('click', onOreGiornoClick);
    if (oreSovrapposizioneEl) oreSovrapposizioneEl.addEventListener('click', onOreGiornoClick);
}

function roleListHas(roles, names) {
    const set = new Set((Array.isArray(roles) ? roles : []).map((r) => String(r).toLowerCase()));
    return names.some((n) => set.has(String(n).toLowerCase()));
}

function fieldWorkspaceUtils() {
    return window.GFVDashboardUtils || {};
}

function leggiRimbalziIngresso() {
    try {
        return Number(sessionStorage.getItem(CHIAVE_RIMBALZI_INGRESSO) || '0') || 0;
    } catch (error) {
        return 0;
    }
}

function aumentaRimbalzoIngresso() {
    const n = leggiRimbalziIngresso() + 1;
    try { sessionStorage.setItem(CHIAVE_RIMBALZI_INGRESSO, String(n)); } catch (error) { /* ignore */ }
    return n;
}

function azzeraRimbalziIngresso() {
    try { sessionStorage.removeItem(CHIAVE_RIMBALZI_INGRESSO); } catch (error) { /* ignore */ }
}

function mostraErroreAvvioWorkspace(messaggio) {
    setStatus(messaggio || t('status.openError', linguaCorrente()), true);
    if (document.getElementById('btn-riprova-ingresso')) return;
    const btn = document.createElement('button');
    btn.id = 'btn-riprova-ingresso';
    btn.type = 'button';
    btn.textContent = t('lavoro.retry', linguaCorrente());
    btn.addEventListener('click', () => {
        try { sessionStorage.removeItem(CHIAVE_RIMBALZI_INGRESSO); } catch (error) { /* ignore */ }
        window.location.reload();
    });
    if (statusEl && statusEl.parentNode) statusEl.parentNode.appendChild(btn);
}

function rimandaDashboardTemporanea(motivo) {
    console.info('[workspace] rimando dashboard, motivo:', motivo || 'sconosciuto');
    aumentaRimbalzoIngresso();
    window.location.href = '../dashboard-standalone.html?una_volta=1';
}

async function initFieldWorkspace() {
    const linguaAvvio = leggiLinguaCampo(storageCampo());
    applicaLingua(linguaAvvio);
    aggiornaPulsantiLingua(linguaAvvio);
    setStatus(t('status.loading', linguaCorrente()));
    applicaStatoMenuCampo(false);
    readBootParamsFromUrl();
    bindToolbar();
    bindOperaioModal();
    bindInlineSectionsActions();
    bindPullToRefresh();

    try {
        await waitForStandaloneReady();
        const auth = getAuthInstance();
        const db = getDb();

        onAuthStateChanged(auth, async (user) => {
            if (!user) user = await resolveAuthUserWithRetry(auth);
            if (!user) {
                window.location.href = await loginPageUrl('../auth/login-standalone.html');
                return;
            }
            if (fieldWorkspaceInitializedForUid === user.uid) return;

            try {
                const userDoc = await getDoc(doc(db, 'users', user.uid));
                if (!userDoc.exists()) {
                    rimandaDashboardTemporanea('utente assente');
                    return;
                }

                const userData = userDoc.data();
                const tenantId = await resolveCurrentTenantId(userData);
                const { getUserRolesForTenant } = await import('../../services/tenant-service.js');
                const { resolveEffectiveModules } = await import('../../utils/module-access-resolver.js');
                let availableModules = [];
                let tenantData = null;
                if (tenantId) {
                    const tenantDoc = await getDoc(doc(db, 'tenants', tenantId));
                    if (tenantDoc.exists()) {
                        tenantData = tenantDoc.data();
                        availableModules = resolveEffectiveModules(tenantData);
                    }
                }
                moduliEffettiviWorkspace = availableModules;
                nomeAziendaWorkspace = (tenantData && tenantData.nome) ? String(tenantData.nome).trim() : '';

                let roles = [];
                if (tenantId) {
                    roles = await getUserRolesForTenant(tenantId, user.uid);
                }
                if (!Array.isArray(roles) || roles.length === 0) {
                    roles = Array.isArray(userData.ruoli) ? userData.ruoli : [];
                }
                const utils = fieldWorkspaceUtils();
                const normalizeRolesFn = utils.normalizeRoles || normalizeRoles;
                const hasAnyRoleFn = utils.hasAnyRole || hasAnyRole;
                const normalizedRoles = normalizeRolesFn ? normalizeRolesFn(roles) : roles;
                // Conserva eventuale id documento users diverso da auth.uid (match destinatari comunicazioni).
                currentUserData = {
                    ...userData,
                    id: userData.id || userDoc.id || user.uid,
                    uid: user.uid,
                    ruoli: normalizedRoles
                };
                currentUser = user;
                currentTenantId = tenantId;

                try {
                    const assenzaId = new URLSearchParams(window.location.search || '').get('assenzaId');
                    if (assenzaId) {
                        const { markAssenzaNotificationsSeen } = await import('../../services/notification-events-client.js');
                        await markAssenzaNotificationsSeen(assenzaId, tenantId);
                    }
                } catch (seenErr) {
                    console.warn('[workspace] mark assenza seen:', seenErr);
                }

                const guardia = decidiGuardiaWorkspace({
                    tenantData,
                    ruoli: normalizedRoles,
                    moduliEffettivi: availableModules
                });
                if (!guardia.entra) {
                    rimandaDashboardTemporanea(guardia.motivo);
                    return;
                }
                // Ultimo accesso anche per chi entra solo dal workspace (dopo la guardia: niente scrittura se rimbalza).
                updateDoc(doc(db, 'users', user.uid), {
                    ultimoAccesso: serverTimestamp(),
                    isOnline: true,
                    lastSeen: serverTimestamp()
                }).catch((accessoErr) => {
                    console.warn('[workspace] ultimo accesso:', accessoErr);
                });
                pulisciPreferenzaClassicCampo();
                scriviIndizioIngresso('workspace');
                azzeraRimbalziIngresso();
                try {
                    const deciso = Number(sessionStorage.getItem('gfv_ingresso_deciso_at') || '0');
                    // Si legge una volta sola: F5 o Ctrl+Shift+R non sono un ingresso dalla dashboard.
                    sessionStorage.removeItem('gfv_ingresso_deciso_at');
                    if (deciso) {
                        console.log('[ingresso] dalla decisione all\'apertura del workspace: ' + (Date.now() - deciso) + ' ms');
                    }
                } catch (error) { /* ignore */ }

                try {
                    const { startNotificationFcmBackground } = await import('../../js/notification-fcm-client.js');
                    startNotificationFcmBackground({
                        userData: currentUserData,
                        firebaseConfig: window.firebaseConfig,
                    });
                } catch (pushErr) {
                    console.warn('[push] bootstrap workspace:', pushErr);
                }

                const isCaposquadra = hasAnyRoleFn
                    ? hasAnyRoleFn({ ruoli: normalizedRoles }, ['caposquadra'])
                    : roleListHas(normalizedRoles, ['caposquadra']);
                const isOperaio = hasAnyRoleFn
                    ? hasAnyRoleFn({ ruoli: normalizedRoles }, ['operaio'])
                    : roleListHas(normalizedRoles, ['operaio']);
                userIsCaposquadra = isCaposquadra;
                updateFieldDocumentationGuideLink();
                userIsOperaio = isOperaio;
                if (inlineTeamSectionEl) {
                    inlineTeamSectionEl.hidden = !isCaposquadra;
                }
                if (inlineValidateHoursSectionEl) {
                    inlineValidateHoursSectionEl.hidden = !isCaposquadra;
                }
                if (inlineSegnalaAssenzaSectionEl) {
                    inlineSegnalaAssenzaSectionEl.hidden = !isCaposquadra;
                }
                setupSlidesForRole(isCaposquadra);
                // Ordine: Lavoro, Comunicazioni, (Valida ore se capo), Segna ore, Guasto, Statistiche.
                aggiornaVociMenuCampo();
                await setupFieldTenantSwitch(user.uid);
                applicaStatoMenuCampo(true);
                if (isCaposquadra || isOperaio) {
                    const order = isCaposquadra
                        ? ['Lavoro', 'Comunicazioni', 'Valida ore', 'Ore', 'Guasto', 'Statistiche']
                        : ['Lavoro', 'Comunicazioni', 'Ore', 'Guasto', 'Statistiche'];
                    activeSlides.sort((a, b) => order.indexOf(a.dataset.slideTitle) - order.indexOf(b.dataset.slideTitle));
                    activeSlides.forEach((slide) => swiperEl.appendChild(slide));
                    if (slideStatisticheVisibileOAttiva()) ensureStatsEmbedLoaded();
                }
                bindSwiperNavigation();
                renderDots();
                updateNavButtons();
                const requestedSlideIdx = findSlideIndexByToken(pendingOpenSlideFromUrl);
                goToSlide(requestedSlideIdx >= 0 ? requestedSlideIdx : 0);
                bindWorkSelection();
                await refreshWorkspaceData();

                const displayName = `${currentUserData.nome || ''} ${currentUserData.cognome || ''}`.trim()
                    || (user && user.email) || '';
                updateFieldHeaderUser(displayName, normalizedRoles, nomeAziendaWorkspace);
                updateFieldDocumentationGuideLink();

                try {
                    const fieldDashboardPayload = {
                        tenantId: tenantId,
                        moduli_attivi: availableModules,
                        utente_corrente: {
                            nome: displayName,
                            ruoli: normalizedRoles
                        },
                        info_azienda: { moduli_attivi: availableModules }
                    };
                    function applyFieldTonyDashboard() {
                        if (typeof window.setTonyContext === 'function') {
                            window.setTonyContext(fieldDashboardPayload);
                            return true;
                        }
                        if (window.Tony && typeof window.Tony.setContext === 'function') {
                            const d = (window.Tony.context && window.Tony.context.dashboard) || {};
                            window.Tony.setContext('dashboard', Object.assign({}, d, fieldDashboardPayload));
                            return true;
                        }
                        return false;
                    }
                    if (!applyFieldTonyDashboard()) {
                        let tonyAttempts = 0;
                        const tonyIv = setInterval(function() {
                            tonyAttempts += 1;
                            if (applyFieldTonyDashboard() || tonyAttempts >= 30) {
                                clearInterval(tonyIv);
                            }
                        }, 400);
                    }
                    if (typeof window.syncTonyModules === 'function') {
                        window.syncTonyModules(availableModules);
                    }
                } catch (tonyErr) {
                    console.warn('[Field workspace] Tony context:', tonyErr);
                }
                const dateInput = document.getElementById('quick-comm-date');
                if (dateInput) dateInput.value = getTodayIsoDate();
                if (oraDataEl) oraDataEl.value = getTodayIsoDate();
                collegaBozzaOreWorkspace();
                ripristinaBozzaOreWorkspace();
                aggiornaRiquadroOreGiorno().catch(() => {});

                fieldWorkspaceInitializedForUid = user.uid;
                setStatus(t('status.ready', linguaCorrente()));
            } catch (error) {
                console.error('[FIELD-WORKSPACE] Errore inizializzazione utente:', error);
                mostraErroreAvvioWorkspace(t('status.openError', linguaCorrente()));
            }
        });
    } catch (error) {
        console.error('[FIELD-WORKSPACE] Errore avvio:', error);
        mostraErroreAvvioWorkspace(t('status.openError', linguaCorrente()));
    }
}

window.addEventListener('resize', function onRidimensionaBannerCampo() {
    if (!statusEl || statusEl.dataset.ready !== '1') return;
    const desktop = window.matchMedia && window.matchMedia('(min-width: 769px)').matches;
    statusEl.hidden = !!desktop;
});
window.addEventListener('message', onMessaggioStatistiche);
window.addEventListener('message', function onMessaggioStatoLavoro(event) {
    if (event.origin !== window.location.origin) return;
    if (!event.data || event.data.type !== 'gfv-lavoro-stato-aggiornato') return;
    refreshWorkspaceData().catch(function () { /* elenco lavori si ricarica al prossimo giro */ });
    if (lavoriDetailFrameEl) {
        lavoriDetailFrameEl.removeAttribute('data-embed-loaded');
        updateLavoriDetailEmbed(true);
    }
});

initFieldWorkspace();

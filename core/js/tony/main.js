/**
 * Tony Widget – Main: orchestra ui, voice, engine.
 * @module core/js/tony/main
 */

import { tonyDebugLog } from './debug.js';
import { formatDecimaleIt } from '../../../shared/js/formato-quantita.js';
import { injectWidget, formatTonyChatHtml } from './ui.js';
import { initTonyVoice } from './voice.js';
import { TONY_PAGE_MAP, TONY_LABEL_MAP, resolveTarget, getUrlForTarget, isTonyMainDashboardPath, isTonyMainDashboardNavRequest, isTonyMeteoModulePath, cleanTextFromJsonResidue, normalizeTonyTextWhitespace, applyItalianVoiceQuestionPunctuation, normalizeItalianSttTranscript, collapseDuplicateVoiceTranscript, scoreItalianSttLexicon, extractTonyResponseFromString, normalizeTonyCommand, resolveTonyUserVisibleText, dropStaleJobCarryover, matchSegnaOraTimeRangeFromBlob, matchSegnaOraSingleTimeFromBlob, matchSegnaOraExplicitEndTimeFromBlob, matchSegnaOraBareHourFromBlob, matchSegnaOraTimeRangeFromUserTexts, collectSegnaOraAlleTimesFromUserTexts, matchSegnaOraIncompleteDallePausaFromBlob, normalizeSegnaOraSttBlob, isSegnaOraUntrustedPartialStart, repairSegnaOraVoiceTranscript, isTonySegnaOreIntent, TONY_MANODOPERA_SEGNA_ORE_MANAGER_TEXT, rewriteDiarioNavSpeechForGestioneLavori, alignApriPaginaSpeechToTarget } from './engine.js';
import { resolveLavoroFattoNav, mapDiarioFieldsToLavoro, alignLavoroFattoSpeech } from './tony-lavoro-fatto-nav.js';
import { hasActiveModule, getModuliAttiviFromTonyContext, isApriPaginaTargetAllowed, isApriPaginaTargetRoleAllowed, getTonyUtenteRuoliForGate, tonyNotifyModuleInactive, tonyNotifyHubTrattamentiRoleBlocked } from '../../config/tony-module-gate.js';
import { decidiNavigazioneTonyLocale, moduliAttiviPerTonyLocale, tonyPersistiTurnoLocale } from '../tony-nav-moduli.js';
import { getTonyGuidaOnboardingFromWindow, tonyGuidaOnboardingWelcomeMessage } from '../../config/tony-guida-onboarding.js';
import { decidiSalutoLanding, costruisciMessaggioSaluto, leggiStatoPercorsoLocale, salvaStatoPercorsoLocale, messaggioRiprendi, haPinSede, attendiPinSedeAutoPin, costruisciMessaggioPinTardivo } from './tony-landing-saluto.js';
import {
    getTonyFieldProfileFromContext,
    isRawTonyApriPaginaAllowed,
    isTonyOpenModalBlockedForFieldProfile,
    remapTonyApriPaginaTargetForFieldProfile
} from './field-role-guard.js';
import {
    resolveSegnaOreTargetWindow,
    readSegnaOreDomState,
    buildSegnaOreMissingFieldsMessage,
    ensureSegnaOreUiVisible,
    resolveOrOpenSegnaOreTarget,
    getSegnaOreDomFieldIds,
    SEGNA_ORE_ASK_FALLBACK,
    extractSegnaOrePauseMinutesFromUserBlob,
    userBlobMentionsSegnaOrePause,
    clearSpuriousQuickHoursAutofill,
    filtraCampiMezzoNonNominati,
    utenteHaNominatoMezziSegnaOra,
    interpretaEsitoSalvataggioOra,
    messaggioConfermaSalvataggioOra,
    togliConfermeSalvataggioVecchie,
    estraiDurataOreSegnaOre,
    calcolaFineDaDurata,
    etichettaDurataOreSegnaOre,
    resolveSegnaOreHistoryFloor,
    findLastUserMessageIndex,
    getSegnaOraUserTurnTextsFromHistory,
    sliceChatHistoryForTonyAsk,
} from './tony-segna-ora-local-engine.js';
import { formattaDataItaliana } from '../../services/ore-operai-logic.js';
import {
    isAccontoUtterance,
    resolveAccontoIntent,
    isConfermaAffermativa,
    isConfermaNegativa
} from './tony-acconto-intent.js';
import {
    risolviLavoroDaTesto,
    messaggioSceltaLavoroOre,
    nomeLavoroVisibile,
    testoRiepilogoHaLavoro,
    unisciAvvisoSovrapposizioneELavoro,
    arricchisciLavoriDaOpzioni,
    normalizzaLavoroMatchOra,
    unisciLavoriSegnabiliESospesi,
    lavoroDaSceltaUi,
    riepilogoSegnaOreAmmesso,
    decidiUscitaSegnaOre,
    risolviDataSegnaOre,
    etichettaDataRiepilogoOre,
    inserisciDataNelRiepilogo,
    eRichiestaOreNuova,
} from './tony-ora-lavoro-match.js';
import {
    accodaInvio,
    prossimoDaInviare,
    testoDaRimettereNelCampo,
    unisciChatRipristinata,
    LIMITE_ATTESA_MS,
} from './tony-invio-coda.js';
import {
    formReadyForTonySave,
    magazzinoFormReadyForTonySave,
    magazzinoProactiveReadyForSave,
    getActiveMagazzinoFormIdForSave,
    isTonySaveConfirmText,
    isTonyMagazzinoCfFakeSaveText,
    executeTonyMagazzinoSaveLocal,
    isAnyTonyFormSaveConfirmPending,
    promptTonyFormSaveLocal,
    tryInterceptTonyFormSaveConfirm,
    tryInterceptTerrenoSaveBeforeCf,
    terrenoFormReadyForTonySave,
    terrenoProactiveReadyForSave,
    tryInterceptMagazzinoSaveBeforeCf,
    tryInterceptLavoroSaveBeforeCf,
    tryInterceptPreventivoSaveBeforeCf,
    tryInterceptQuickHoursSaveBeforeCf,
    quickHoursFormReadyForTonySave,
    isTonyQuickHoursCfFakeSaveText,
} from '../tony-form-save-local.js';
import {
    tryInterceptMovimentoCreateBeforeCf,
    tryRecoverMovimentoCfFakeSave,
    mergeMagazzinoInject,
    clearStaleMovimentoDom,
    clearMovimentoGestureState,
} from '../tony-movimento-create-local.js';
import {
    tryInterceptProdottoCreateBeforeCf,
    tryRecoverProdottoCfFakeSave,
} from '../tony-prodotto-create-local.js';
import { enrichMovimentoFormDataFromCatalog } from '../movimento-prezzo-catalogo.js';
import { applyStreamingTtsChunks, consumeCompleteStreamingSentences, getStreamingTtsRemainder, resolveVoiceTtsRemainder, reconcileUnspokenVoiceSegments, batchSentencesForTts, joinSentencesForItalianTts, speakTextInSentenceChunks } from './stream-tts-chunk.js';
import { tonyWantsDashboardRiassunto, tonyWantsDashboardArea, tonyResolveDashboardAreaReply, buildDashboardRiassuntoText, buildDashboardAreaText, formatDashboardOpsBriefingText, isTonyMeteoModuleNavRequest, isTonyDashboardPagePath, shouldUseDashboardMeteoQuickReply } from './meteo-dashboard-quick-reply-utils.js';
import { tonyWantsDashboardLavoriOreOggi, tryDashboardLavoriOreOggiReply } from './tony-dashboard-lavori-ore-oggi.js';
import { checkFarewellIntent, getFarewellReplyText, tonyIsConfirmOrCourtesyConfirm } from './tony-congedo.js';
import {
    tonyComputeTonyOffriva as tonyComputeTonyOffrivaPure,
    tonyLastTonyTextOffersRiassunto,
    tonyResolveConfirmTurn,
} from './tony-confirm-routing.js';
import {
    tonyWantsProactiveOpenPage,
    isProactiveOpenOfferFresh,
    formatProactiveOpenAck,
    buildHubProactiveRiassuntoReply,
    getProactiveHub,
} from '../../config/tony-proactive-signals.js';
import {
    marcaChatHistoryProattivi,
    marcaMessaggioProattivo,
    filtraProattiviAltrePagine,
    chatHistoryHaRispostaReale,
    isPaginaNonHubModulo,
} from './tony-session-page-context.js';
import { initTonyDocumentCapture } from './document-capture.js';
import { chooseSttEngine, createRecorderSpeechRecognition, isIosLikeDevice, isStandaloneDisplayMode } from './voice-recorder-stt.js';

    /** Bump con tony-widget-standalone.js TONY_LOADER_BUILD — verifica in console: [Tony] Client build */
    export const TONY_CLIENT_BUILD = '2027-01-02b';
    /** Kill switch: false = come prima, il messaggio prima del pronto viene scartato. */
    var TONY_QUEUE_ENABLED = true;
if (typeof window !== 'undefined') {
    window.__TONY_CLIENT_BUILD = TONY_CLIENT_BUILD;
    if (typeof console !== 'undefined' && console.log) console.log('[Tony] Client build', TONY_CLIENT_BUILD);
}

(function() {
    'use strict';

    window.__tonyAudioQueue = window.__tonyAudioQueue || [];
    window.__tonyIsSpeaking = window.__tonyIsSpeaking || false;

    var scriptBase = window.__tonyScriptBase || (typeof import.meta !== 'undefined' && import.meta.url) || (document.currentScript && document.currentScript.src) || '';

    var _lastModalOpenTime = 0;
    var _tonyCommandQueue = [];
    var _isProcessingTonyCommand = false;
    var _isSendingMessage = false; // Anti-flood: blocca invii concorrenti

    /** Flag E2E Tony (`?tonyE2e=1` o localStorage `gfv_tony_e2e=1`) — hook metriche generici. */
    function tonyE2eModeEnabled() {
        try {
            if (typeof URLSearchParams !== 'undefined') {
                var sp = new URLSearchParams(window.location.search || '');
                if (sp.get('tonyE2e') === '1') return true;
            }
            return localStorage.getItem('gfv_tony_e2e') === '1';
        } catch (e) { return false; }
    }
    var _tonyE2eMode = tonyE2eModeEnabled();
    var _tonyE2eTurnStartMs = 0;
    var _tonyE2eCfCalled = false;
    var _tonyE2eTurnEndAttempts = 0;
    function tonyE2eRecordCommand(data) {
        if (!_tonyE2eMode || !data || !data.type) return;
        try {
            window.__tonyLastCommands = window.__tonyLastCommands || [];
            var entry = String(data.type).toUpperCase();
            if (data.id) entry += ':' + data.id;
            else if (data.field) entry += ':' + data.field;
            else if (data.target) entry += ':' + data.target;
            window.__tonyLastCommands.push(entry);
        } catch (eRec) { /* ignore */ }
    }
    function tonyE2eTurnStart() {
        if (!_tonyE2eMode) return;
        _tonyE2eTurnStartMs = Date.now();
        _tonyE2eCfCalled = false;
        _tonyE2eTurnEndAttempts = 0;
        try { window.__tonyLastCommands = []; } catch (eTs) { /* ignore */ }
    }
    function tonyE2eCfActuallyCalled() {
        if (!_tonyE2eCfCalled) return false;
        try {
            return !(window.__GFV_TONY_E2E_MOCK_CF);
        } catch (e) { return true; }
    }
    function tonyResponseCommandAlreadyHandledByService(rawData) {
        if (!rawData || typeof rawData !== 'object' || !rawData.command) return false;
        try {
            if (window.__GFV_TONY_E2E_MOCK_CF) return false;
        } catch (eMock) { /* ignore */ }
        return true;
    }
    function tonyE2ePersistLastPerf(perf) {
        if (!perf || typeof perf.latencyMs !== 'number') return;
        try {
            sessionStorage.setItem('__tonyLastPerf', JSON.stringify(perf));
        } catch (eStore) { /* ignore */ }
    }
    function tonyE2eRestoreLastPerf() {
        try {
            if (window.__tonyLastPerf && typeof window.__tonyLastPerf.latencyMs === 'number') return;
            var raw = sessionStorage.getItem('__tonyLastPerf');
            if (!raw) return;
            var parsed = JSON.parse(raw);
            if (parsed && typeof parsed.latencyMs === 'number') {
                window.__tonyLastPerf = parsed;
            }
        } catch (eRest) { /* ignore */ }
    }
    function tonyE2eTurnEnd(extra) {
        if (!_tonyE2eMode || !_tonyE2eTurnStartMs) return;
        try {
            window.__tonyLastPerf = Object.assign({
                latencyMs: Date.now() - _tonyE2eTurnStartMs,
                cfCalled: tonyE2eCfActuallyCalled(),
                usedGemini: tonyE2eCfActuallyCalled(),
                mockCf: !!(window.__GFV_TONY_E2E_MOCK_CF),
                at: new Date().toISOString()
            }, extra || {});
            tonyE2ePersistLastPerf(window.__tonyLastPerf);
        } catch (eTe) { /* ignore */ }
        _tonyE2eTurnStartMs = 0;
    }
    function tonyE2eScheduleTurnEnd() {
        if (!_tonyE2eMode || !_tonyE2eTurnStartMs) return;
        if (window.__tonyE2eTurnEndTimer) clearTimeout(window.__tonyE2eTurnEndTimer);
        window.__tonyE2eTurnEndTimer = setTimeout(function() {
            var busy = typeof window.__tonyE2eIsBusy === 'function' && window.__tonyE2eIsBusy();
            if (busy) {
                _tonyE2eTurnEndAttempts += 1;
                var hasTonyReply = false;
                try {
                    hasTonyReply = !!document.querySelector('#tony-messages .tony-msg.tony');
                } catch (eReply) { /* ignore */ }
                var confirmOpen = false;
                try {
                    var ov = document.getElementById('tony-confirm-overlay');
                    confirmOpen = !!(ov && ov.offsetParent !== null && ov.style.display !== 'none');
                } catch (eOv) { /* ignore */ }
                if (
                    _tonyE2eTurnEndAttempts < 12 &&
                    !(hasTonyReply && (confirmOpen || _tonyE2eTurnEndAttempts >= 2))
                ) {
                    tonyE2eScheduleTurnEnd();
                    return;
                }
            }
            _tonyE2eTurnEndAttempts = 0;
            tonyE2eTurnEnd();
        }, 500);
    }
    function tonyE2eFinishLocalInterceptTurn() {
        if (!_tonyE2eMode) return;
        tonyE2eTurnEnd({ localIntercept: true, cfCalled: false, usedGemini: false });
    }
    if (_tonyE2eMode) {
        window.__tonyE2eMode = true;
        window.__tonyLastCommands = window.__tonyLastCommands || [];
        window.__tonyLastPerf = window.__tonyLastPerf || null;
        tonyE2eRestoreLastPerf();
        window.__tonyE2eIsBusy = function() {
            var typing = document.querySelector('#tony-messages .tony-msg.typing');
            return !!_isSendingMessage || !!typing;
        };
        try {
            window.addEventListener('pagehide', function() {
                tonyE2ePersistLastPerf(window.__tonyLastPerf);
            });
        } catch (ePh) { /* ignore */ }
    }

    // Timer proattivo form: delay post-inject (stabilizzazione) poi check; timer inattività parte dopo il check
    var POST_INJECT_CHECK_DELAY_MS = 2800;
    var POST_INJECT_CHECK_DELAY_LAVORO_MS = 450;
    var IDLE_REMINDER_MS = 7000;
    var MACCHINE_ONLY_ASK_DELAY_MS = 400;

    /** True se l'ultima risposta CF/chat di Tony contiene già una domanda all'utente. */
    function tonyCfReplyAlreadyAsksUser(text) {
        if (!text || typeof text !== 'string') return false;
        var t = String(text).trim();
        if (!t) return false;
        if (t.indexOf('?') >= 0) return true;
        return /\b(quali|quante|quale|che ora|cosa|come|quando|dove|confermi|mi manca|devo sapere|indica|scegli|dimmi)\b/i.test(t);
    }

    /** Domanda generica («controlla il form») — non blocca ask client-side su trattore/attrezzo. */
    function tonyCfReplyAlreadyAsksAboutMacchine(text) {
        if (!text || typeof text !== 'string') return false;
        var t = String(text).toLowerCase();
        if (t.indexOf('?') < 0 && !/\b(quale|quali)\b/.test(t)) return false;
        return /\b(trattor|attrezz|macchin|erpice|trincia|fresa|vanga)\w*/.test(t);
    }

    function tonyShouldArmProactiveMissingFieldsAsk() {
        return !tonyCfReplyAlreadyAsksUser(window.__tonyLastCfAssistantText || '');
    }

    function tonyShouldArmProactiveMacchineAsk() {
        if (tonyCfReplyAlreadyAsksAboutMacchine(window.__tonyLastCfAssistantText || '')) return false;
        return true;
    }

    /** True se il messaggio utente sembra già indicare trattore e/o attrezzo (Gestione Lavori). */
    function tonyUserMentionedLavoroMacchine(userText) {
        if (!userText) return false;
        var t = String(userText).toLowerCase();
        if (/\bcon\s+[^\n,]{1,48}\s+e\s+[^\n,]{1,48}/.test(t)) return true;
        if (/\b(trattrice|trattor)\b/.test(t)) return true;
        if (/\b(agrifull|erpice|nebulizz|atomizz|irrorat|spand|zappat|spread)\w*\b/.test(t)) return true;
        return false;
    }

    /** True se il messaggio utente assegna già il lavoro a una persona ("per Luca", "assegna a Marco"). */
    function tonyUserMentionedLavoroAssignee(userText) {
        if (!userText) return false;
        var t = String(userText);
        if (/\bassegn\w*\s+(a|ad|al|alla|allo)\s+/i.test(t)) return true;
        if (/\bper\s+(un|una|il|lo|la|l'|domani|oggi|esempio|favore|conto)\b/i.test(t)) return false;
        if (/\bper\s+[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'`\-\s]{0,35}?\s+(nel|nella|nello|in|sul|sulla|al|alla)\b/i.test(t)) return true;
        if (/\bper\s+[A-Za-zÀ-ÿ]{2,}\b/.test(t)) return true;
        return false;
    }

    /** Rimuove "A chi assegni?" se l'utente aveva già indicato il destinatario (per Luca, ecc.). */
    function tonySanitizeLavoroOperaioQuestionInReply(displayText, userText) {
        if (!displayText || !userText || !tonyUserMentionedLavoroAssignee(userText)) return displayText;
        var s = String(displayText);
        s = s.replace(/\bA\s+chi\s+(lo\s+)?assegni\s*\??\s*/gi, '');
        s = s.replace(/\bA\s+chi\s+lo\s+assegno\s*\??\s*/gi, '');
        s = s.replace(/\s{2,}/g, ' ').trim();
        return s.length ? s : displayText;
    }

    /** True se il messaggio utente indica già inizio e/o durata (Gestione Lavori). */
    function tonyUserMentionedLavoroDataDurata(userText) {
        if (!userText) return false;
        var t = String(userText).toLowerCase();
        if (/\b(domani|oggi|ieri|dopodomani|luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)\b/.test(t)) return true;
        if (/\b(inizio|inizia|parte|partenza)\s+(domani|oggi|luned)/.test(t)) return true;
        if (/\b(durata|giornat[ae]|giorn[oi])\b/.test(t) && /\b(un|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|\d+)\b/.test(t)) return true;
        if (/\b(per|di)\s+(un|due|tre|\d+)\s+giorn/.test(t)) return true;
        return false;
    }

    /** Messaggio entity-dense crea lavoro (operaio + mezzi + data/durata nel testo iniziale). */
    function tonyUserMessageEntityDenseForLavoro(userText) {
        if (!userText) return false;
        return tonyUserMentionedLavoroAssignee(userText) &&
            tonyUserMentionedLavoroMacchine(userText) &&
            tonyUserMentionedLavoroDataDurata(userText);
    }

    function tonyOnGestioneLavoriPage() {
        var p = (window.location && window.location.pathname ? String(window.location.pathname).toLowerCase() : '');
        return p.indexOf('gestione-lavori') >= 0;
    }

    function tonyIsBareCreaLavoroIntent(userText) {
        var t = String(userText || '').trim();
        return /^(crea(\s+un)?\s+lavoro|nuovo\s+lavoro)\s*$/i.test(t);
    }

    /** Avvio locale: «crea lavoro …» con eventuali hint (tipo/terreno/persona), escluso messaggio entity-dense CF cross-page. */
    function tonyIsLocalLavoroCreationIntent(userText) {
        var t = String(userText || '').trim();
        if (!t) return false;
        if (!/^(crea(\s+un)?\s+lavoro|nuovo\s+lavoro)\b/i.test(t)) return false;
        if (tonyUserMessageEntityDenseForLavoro(userText) && !tonyOnGestioneLavoriPage()) return false;
        return true;
    }

    function tonyFormSaveLocalDeps() {
        return {
            appendMessage: appendMessage,
            speak: (window.Tony && typeof window.Tony.speak === 'function') ? window.Tony.speak.bind(window.Tony) : null,
        };
    }

    function tonyTryPromptLavoroSaveIfComplete() {
        if (window.__tonyAwaitingLavoroSaveConfirm) return;
        if (window.TonyFormInjector && typeof window.TonyFormInjector.lavoroInterviewReadyForSave === 'function' &&
            window.TonyFormInjector.lavoroInterviewReadyForSave() &&
            typeof window.__tonyPromptLavoroSaveLocal === 'function') {
            setTimeout(function () { window.__tonyPromptLavoroSaveLocal(); }, 600);
        }
    }

    function tonyMaybePromptLavoroSaveAfterReady(res) {
        if (!res || !res.readyForSave) {
            tonyTryPromptLavoroSaveIfComplete();
            return;
        }
        // Flag già armato da markLavoroInterviewReadyForSave: non ridoppiare «Vuoi che salvi?».
        if (window.__tonyAwaitingLavoroSaveConfirm) return;
        if (typeof window.__tonyPromptLavoroSaveLocal === 'function') {
            setTimeout(function () { window.__tonyPromptLavoroSaveLocal(); }, 600);
        }
    }

    function tonyEnsureLavoroModalForInterview() {
        return new Promise(function (resolve) {
            var modal = document.getElementById('lavoro-modal');
            if (modal && modal.classList.contains('active')) {
                resolve(true);
                return;
            }
            if (typeof window.openCreaModal !== 'function') {
                resolve(false);
                return;
            }
            if (window.TonyFormInjector && typeof window.TonyFormInjector.resetLavoroInterviewSessionState === 'function') {
                window.TonyFormInjector.resetLavoroInterviewSessionState();
            }
            window.__tonyNuovaCreazioneLavoro = true;
            var openResult = window.openCreaModal();
            function waitModalActive() {
                var tries = 0;
                var iv = setInterval(function () {
                    tries++;
                    var m = document.getElementById('lavoro-modal');
                    if (m && m.classList.contains('active')) {
                        clearInterval(iv);
                        resolve(true);
                    } else if (tries > 50) {
                        clearInterval(iv);
                        resolve(false);
                    }
                }, 100);
            }
            if (openResult && typeof openResult.then === 'function') {
                openResult.then(function () { waitModalActive(); }).catch(function () { waitModalActive(); });
            } else {
                waitModalActive();
            }
        });
    }

    function tonyFinishLavoroInterviewTurn(resIv, opts, userText) {
        removeTyping();
        if (resIv && resIv.handled) {
            if (resIv.message) {
                appendMessage(resIv.message, 'tony');
                if (window.Tony && typeof window.Tony.speak === 'function' && resIv.voiceText) {
                    window.Tony.speak(resIv.voiceText);
                }
            }
            tonyMaybePromptLavoroSaveAfterReady(resIv);
        } else if (isTonySaveConfirmText(userText) && window.TonyFormInjector &&
            typeof window.TonyFormInjector.lavoroInterviewReadyForSave === 'function' &&
            window.TonyFormInjector.lavoroInterviewReadyForSave()) {
            // «salva» durante creation flow senza flag: salva invece di «Non ho capito».
            var lavSaveLate = tryInterceptLavoroSaveBeforeCf(userText, {
                appendMessage: appendMessage,
                processTonyCommand: processTonyCommand,
            });
            if (!lavSaveLate.handled) {
                appendMessage('Vuoi che salvi il lavoro?', 'tony');
                window.__tonyAwaitingLavoroSaveConfirm = true;
            }
        } else {
            appendMessage('Non ho capito. Ripeti con squadra/persona, terreno, tipo lavoro, data o durata (es. martedì, domani, 3).', 'tony');
        }
        if (opts && opts.fromVoice) isWaitingForTonyResponse = false;
    }

    /** Rimuove domande ridondanti su data/durata se l'utente le aveva già nel messaggio. */
    function tonySanitizeLavoroDataDurataQuestionInReply(displayText, userText) {
        if (!displayText || !userText || !tonyUserMentionedLavoroDataDurata(userText)) return displayText;
        var s = String(displayText);
        s = s.replace(/\b[Qq]uando\s+vuoi\s+iniziare\s*\??\s*/gi, '');
        s = s.replace(/\b[Ee]\s+per\s+quanti\s+giorni\s+dura\s*\??\s*/gi, '');
        s = s.replace(/\b[Qq]uando\s+inizi\b[^?.!]*[?.!]/gi, '');
        s = s.replace(/\bper\s+quanti\s+giorni\b[^?.!]*[?.!]/gi, '');
        s = s.replace(/\s{2,}/g, ' ').replace(/^\s*[.,;]+\s*/g, '').replace(/\s+[.,;]+$/g, '').trim();
        return s.length ? s : displayText;
    }

    /** Rimuove domande ridondanti su trattore/attrezzo se l'utente li aveva già nel messaggio. */
    function tonySanitizeLavoroMacchineQuestionInReply(displayText, userText) {
        if (!displayText || !userText || !tonyUserMentionedLavoroMacchine(userText)) return displayText;
        var s = String(displayText);
        var patterns = [
            /\b[Qq]uale\s+trattor[ei]?\s+e\s+attrezzo\b[^?]*\?/gi,
            /\b[Qq]uale\s+trattor[ei]\b[^?]*\?/gi,
            /\b[Cc]he\s+trattor[ei]\b[^?]*\?/gi
        ];
        for (var pi = 0; pi < patterns.length; pi++) {
            s = s.replace(patterns[pi], '');
        }
        s = s.replace(/\s{2,}/g, ' ').replace(/\s+([.!?])/g, '$1').trim();
        s = s.replace(/^[\s.,;]+|[\s.,;]+$/g, '').trim();
        return s.length ? s : displayText;
    }

    /** True se il tenant ha modulo Manodopera (Segna ore vs Diario attività). */
    function tonyModuliAttiviIncludeManodopera() {
        try {
            var mods = getModuliAttiviFromTonyContext();
            if (!Array.isArray(mods) || mods.length === 0) {
                if (Array.isArray(window.__gfvModuliAttivi) && window.__gfvModuliAttivi.length) {
                    mods = window.__gfvModuliAttivi;
                }
            }
            if (!Array.isArray(mods) || mods.length === 0) {
                try {
                    var st = sessionStorage.getItem('tony_moduli_attivi');
                    if (st) mods = JSON.parse(st);
                } catch (e0) { /* ignore */ }
            }
            if (!Array.isArray(mods)) return false;
            return mods.some(function (m) { return String(m).toLowerCase() === 'manodopera'; });
        } catch (e) { return false; }
    }
    try { window.__tonyModuliAttiviIncludeManodopera = tonyModuliAttiviIncludeManodopera; } catch (eManHook) { /* ignore */ }

    /** Mappa campi diario (attivita-*) su form Segna ora (ora-*) quando la CF emette ancora attivita-modal. */
    function tonyMapAttivitaFieldsToSegnaOra(fields) {
        if (!fields || typeof fields !== 'object') return fields;
        var out = Object.assign({}, fields);
        var map = {
            'attivita-data': 'ora-data',
            'attivita-orario-inizio': 'ora-inizio',
            'attivita-orario-fine': 'ora-fine',
            'attivita-pause': 'ora-pause',
            'attivita-note': 'ora-note',
            'attivita-macchina': 'ora-macchina',
            'attivita-attrezzo': 'ora-attrezzo',
            'attivita-ore-macchina': 'ora-ore-macchina'
        };
        Object.keys(map).forEach(function (ak) {
            if (out[ak] != null && String(out[ak]).trim() !== '' && (out[map[ak]] == null || String(out[map[ak]]).trim() === '')) {
                out[map[ak]] = out[ak];
            }
        });
        return out;
    }

    /** Finestra che contiene form Segna ore (mobile #quick-hours-form o desktop #ora-form). */
    function tonyResolveQuickHoursWindow() {
        var t = resolveSegnaOreTargetWindow();
        return t ? t.window : null;
    }

    function tonyGetSegnaOreTarget() {
        return resolveSegnaOreTargetWindow();
    }

    function tonyReadSegnaOreDomFromWindow(qhWin) {
        if (!qhWin) return null;
        var kind = qhWin.document.getElementById('quick-hours-form') ? 'quick-hours' : 'ora-modal';
        return readSegnaOreDomState({ window: qhWin, formKind: kind, doc: qhWin.document });
    }

    function tonyInjectSegnaOreFields(formData, targetWin) {
        if (!window.TonyFormInjector) return Promise.resolve(false);
        var blobMezzi = '';
        try { blobMezzi = tonyBuildSegnaOraUserBlobLastNUserTurns(8); } catch (eBlob) { blobMezzi = ''; }
        formData = filtraCampiMezzoNonNominati(formData, blobMezzi);
        var tw = targetWin || tonyResolveQuickHoursWindow();
        if (!tw || !tw.document) return Promise.resolve(false);
        if (tw.document.getElementById('quick-hours-form') &&
            typeof window.TonyFormInjector.injectFieldWorkspaceQuickHoursForm === 'function') {
            return Promise.resolve(window.TonyFormInjector.injectFieldWorkspaceQuickHoursForm(
                formData, window.Tony && window.Tony.context, { targetWindow: tw }
            ));
        }
        if (tw.document.getElementById('ora-form') &&
            typeof window.TonyFormInjector.injectSegnaOraForm === 'function') {
            return Promise.resolve(window.TonyFormInjector.injectSegnaOraForm(
                formData, window.Tony && window.Tony.context
            ));
        }
        return Promise.resolve(false);
    }

    /** Se manca ora-lavoro: focus URL, lavoro selezionato sul workspace mobile, o un solo item in lista. */
    function tonyTryOraLavoroFromPageContext(fields) {
        var out = fields && typeof fields === 'object' ? Object.assign({}, fields) : {};
        if (out['ora-lavoro'] != null && String(out['ora-lavoro']).trim() !== '') return out;
        try {
            var sp = new URLSearchParams(window.location.search || '');
            var fid = sp.get('focusLavoroId');
            if (fid) out['ora-lavoro'] = fid;
        } catch (e) {}
        try {
            var pageTony = window.Tony && window.Tony.context && window.Tony.context.page;
            if (!out['ora-lavoro'] && pageTony && pageTony.selectedLavoroId) {
                out['ora-lavoro'] = String(pageTony.selectedLavoroId);
            }
        } catch (e1b) {}
        try {
            if (!out['ora-lavoro'] && window.parent && window.parent !== window) {
                var psp = new URLSearchParams(window.parent.location.search || '');
                var pfid = psp.get('focusLavoroId');
                if (pfid) out['ora-lavoro'] = pfid;
            }
        } catch (e1d) {}
        try {
            if (!out['ora-lavoro'] && window.parent && window.parent !== window && window.parent.Tony && window.parent.Tony.context && window.parent.Tony.context.page && window.parent.Tony.context.page.selectedLavoroId) {
                out['ora-lavoro'] = String(window.parent.Tony.context.page.selectedLavoroId);
            }
        } catch (e1e) {}
        try {
            if (!out['ora-lavoro'] && typeof window.gfvFieldWorkspaceGetSelectedLavoroId === 'function') {
                var gfvId = window.gfvFieldWorkspaceGetSelectedLavoroId();
                if (gfvId && String(gfvId).trim()) out['ora-lavoro'] = String(gfvId).trim();
            }
        } catch (e1c) {}
        try {
            if (!out['ora-lavoro'] && window.parent && window.parent !== window && typeof window.parent.gfvFieldWorkspaceGetSelectedLavoroId === 'function') {
                var gfvIdP = window.parent.gfvFieldWorkspaceGetSelectedLavoroId();
                if (gfvIdP && String(gfvIdP).trim()) out['ora-lavoro'] = String(gfvIdP).trim();
            }
        } catch (e1f) {}
        if (!out['ora-lavoro']) {
            var sceltoUtente = '';
            try { sceltoUtente = String(window.__tonySegnaOreLavoroSceltoUtente || '').trim(); } catch (eScelto) { sceltoUtente = ''; }
            if (sceltoUtente) out['ora-lavoro'] = sceltoUtente;
        }
        return out;
    }

    /**
     * Lavoro già scelto dall'utente prima di questo messaggio.
     * Non rilegge il select dopo che Tony ha aperto il modal.
     */
    function tonyFotoLavoroSceltoUtente() {
        var id = '';
        function daSelectGiaAperto(doc) {
            if (!doc) return '';
            var modal = doc.getElementById('ora-modal');
            var modalAperto = !!(modal && modal.classList && modal.classList.contains('active'));
            if (modalAperto) {
                var ora = doc.getElementById('ora-lavoro');
                if (ora && String(ora.value || '').trim()) return String(ora.value).trim();
            }
            var sw = doc.getElementById('selected-work');
            if (sw && String(sw.value || '').trim()) return String(sw.value).trim();
            return '';
        }
        try { id = daSelectGiaAperto(document); } catch (eDoc) { id = ''; }
        try {
            if (!id && window.parent && window.parent !== window && window.parent.document) {
                id = daSelectGiaAperto(window.parent.document);
            }
        } catch (ePar) { /* cross-origin */ }
        if (!id) {
            try {
                var sp = new URLSearchParams(window.location.search || '');
                id = String(sp.get('focusLavoroId') || '').trim();
            } catch (eUrl) { id = ''; }
        }
        if (!id) {
            try {
                var pageTony = window.Tony && window.Tony.context && window.Tony.context.page;
                if (pageTony && pageTony.selectedLavoroId) id = String(pageTony.selectedLavoroId).trim();
            } catch (ePg) { /* ignore */ }
        }
        try { window.__tonySegnaOreLavoroSceltoUtente = id; } catch (eMem) { /* ignore */ }
        try { window.__tonySegnaOreModalApertoDaTony = false; } catch (eFlag) { /* ignore */ }
    }

    /** Items lavori campo per abbinare il nome nel messaggio utente a ora-lavoro (evita solo il lavoro già selezionato in UI). */
    function tonyGetFieldWorkspaceTableItemsForOraLavoroMatch() {
        try {
            var pg = window.Tony && window.Tony.context && window.Tony.context.page;
            var ctd = pg && pg.currentTableData;
            if (ctd && Array.isArray(ctd.items) && ctd.items.length && (ctd.pageType === 'field_workspace' || ctd.pageType === 'lavori_caposquadra')) {
                return ctd.items;
            }
        } catch (e0) {}
        try {
            if (window.parent && window.parent !== window) {
                var pctd = window.parent.currentTableData;
                if (pctd && Array.isArray(pctd.items) && pctd.items.length && (pctd.pageType === 'field_workspace' || pctd.pageType === 'lavori_caposquadra')) {
                    return pctd.items;
                }
            }
        } catch (e1) {}
        try {
            if (window.currentTableData && Array.isArray(window.currentTableData.items) && window.currentTableData.items.length) {
                var wpt = window.currentTableData.pageType;
                if (wpt === 'field_workspace' || wpt === 'lavori_caposquadra') return window.currentTableData.items;
            }
        } catch (e2) {}
        return [];
    }

    function tonyOggiIsoLocale() {
        var d = new Date();
        function p(n) { return (n < 10 ? '0' : '') + n; }
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }

    function tonyFinestreSegnaOre() {
        var wins = [window];
        try {
            if (window.parent && window.parent !== window) wins.push(window.parent);
        } catch (eW) { /* cross-origin */ }
        return wins;
    }

    function tonyNormalizzaElencoMatch(list) {
        var out = [];
        var src = Array.isArray(list) ? list : [];
        for (var i = 0; i < src.length; i++) {
            var n = normalizzaLavoroMatchOra(src[i]);
            if (n) out.push(n);
        }
        return out;
    }

    function tonyLoaderLavoriSegnatura() {
        var wins = tonyFinestreSegnaOre();
        for (var i = 0; i < wins.length; i++) {
            var w = wins[i];
            try {
                if (w && typeof w.gfvSegnaturaOreLavoriPerTony === 'function') {
                    var segn = w.gfvSegnaturaOreLavoriPerTony();
                    var sosp = [];
                    if (typeof w.gfvSegnaturaOreLavoriSospesiPerTony === 'function') {
                        sosp = w.gfvSegnaturaOreLavoriSospesiPerTony();
                    }
                    return {
                        presente: true,
                        list: unisciLavoriSegnabiliESospesi(
                            Array.isArray(segn) ? segn : [],
                            Array.isArray(sosp) ? sosp : []
                        )
                    };
                }
            } catch (eList) { /* ignore */ }
        }
        return { presente: false, list: [] };
    }

    function tonyOpzioniSelectLavoroOra() {
        var wins = tonyFinestreSegnaOre();
        var daSelect = [];
        for (var j = 0; j < wins.length; j++) {
            try {
                var doc = wins[j] && wins[j].document;
                var sel = doc && doc.getElementById('ora-lavoro');
                if (!sel || !sel.options) continue;
                for (var k = 0; k < sel.options.length; k++) {
                    var opt = sel.options[k];
                    if (!opt || !String(opt.value || '').trim()) continue;
                    daSelect.push({ value: String(opt.value), text: opt.text || '' });
                }
                if (daSelect.length) break;
            } catch (eSel) { /* ignore */ }
        }
        return daSelect;
    }

    /**
     * Lavori su cui abbinare il nome detto.
     * Se il caricamento desktop esiste ma è ancora vuoto, non usa le option senza data.
     */
    function tonyElencoLavoriPerMatchOra() {
        var field = tonyGetFieldWorkspaceTableItemsForOraLavoroMatch();
        if (field && field.length) return tonyNormalizzaElencoMatch(field);
        var loader = tonyLoaderLavoriSegnatura();
        if (loader.presente) {
            if (loader.list.length) return tonyNormalizzaElencoMatch(loader.list);
            return [];
        }
        var opzioni = tonyOpzioniSelectLavoroOra();
        if (!opzioni.length) return [];
        return tonyNormalizzaElencoMatch(arricchisciLavoriDaOpzioni(opzioni, []));
    }

    function tonyAttendiElencoLavoriMatch(maxMs) {
        var limite = typeof maxMs === 'number' ? maxMs : 2000;
        var inizio = Date.now();
        return new Promise(function(resolve) {
            function tick() {
                var loader = tonyLoaderLavoriSegnatura();
                var field = tonyGetFieldWorkspaceTableItemsForOraLavoroMatch();
                if ((field && field.length) || (loader.presente && loader.list.length) || !loader.presente || (Date.now() - inizio) >= limite) {
                    resolve(tonyElencoLavoriPerMatchOra());
                    return;
                }
                setTimeout(tick, 200);
            }
            tick();
        });
    }

    function tonyE2eSaltaMotoreLocaleSegnaOre() {
        try {
            return !!(window.__GFV_TONY_E2E_MOCK_CF && window.__GFV_TONY_E2E_SKIP_SEGNA_ORE_LOCAL);
        } catch (eSkip) { return false; }
    }

    function tonyNomeOptionLavoroSelezionata(lavoroId) {
        var id = String(lavoroId || '');
        if (!id) return '';
        var wins = tonyFinestreSegnaOre();
        for (var i = 0; i < wins.length; i++) {
            try {
                var doc = wins[i] && wins[i].document;
                if (!doc) continue;
                var ids = ['ora-lavoro', 'selected-work', 'quick-work-select'];
                for (var s = 0; s < ids.length; s++) {
                    var sel = doc.getElementById(ids[s]);
                    if (!sel || String(sel.value || '') !== id) continue;
                    var opt = sel.selectedOptions && sel.selectedOptions[0];
                    var testo = opt ? String(opt.text || '').trim() : '';
                    if (testo) return testo;
                }
            } catch (eOpt) { /* ignore */ }
        }
        return '';
    }

    function tonyDecidiLavoroSegnaOre(userBlob) {
        var esito = risolviLavoroDaTesto(userBlob || '', tonyElencoLavoriPerMatchOra(), { oggiIso: tonyOggiIsoLocale() });
        var domanda = messaggioSceltaLavoroOre(esito);
        if (esito.stato !== 'unico' && !domanda) domanda = 'Su quale lavoro segno le ore?';
        if (esito.stato === 'unico') {
            var nomeUnico = nomeLavoroVisibile(esito.lavoro);
            if (!nomeUnico) {
                return { stato: 'nessuno', lavoro: null, domanda: 'Su quale lavoro segno le ore?', esito: esito };
            }
            return { stato: 'unico', lavoro: esito.lavoro, domanda: '', esito: esito };
        }
        if (esito.stato === 'sospeso') {
            return { stato: 'sospeso', lavoro: null, domanda: domanda, esito: esito };
        }
        var scelto = '';
        try { scelto = String(window.__tonySegnaOreLavoroSceltoUtente || '').trim(); } catch (eSc) { scelto = ''; }
        if (scelto && esito.stato === 'nessuno' && !esito.nominato) {
            var det = tonyDettaglioLavoroSegnaOre(scelto);
            var lavoroUi = lavoroDaSceltaUi(scelto, det, tonyNomeOptionLavoroSelezionata(scelto));
            if (!lavoroUi) {
                return { stato: 'nessuno', lavoro: null, domanda: 'Su quale lavoro segno le ore?', esito: esito };
            }
            return {
                stato: 'unico',
                lavoro: lavoroUi,
                domanda: '',
                esito: esito,
                daUi: true
            };
        }
        return { stato: esito.stato, lavoro: null, domanda: domanda, esito: esito };
    }

    function tonyRisolviLavoroDalTesto(userBlob) {
        return risolviLavoroDaTesto(userBlob || '', tonyElencoLavoriPerMatchOra(), { oggiIso: tonyOggiIsoLocale() });
    }

    function tonyDettaglioLavoroSegnaOre(lavoroId) {
        var id = String(lavoroId || '');
        var list = tonyElencoLavoriPerMatchOra();
        for (var i = 0; i < list.length; i++) {
            if (list[i] && String(list[i].id) === id) return list[i];
        }
        return null;
    }

    /**
     * Il testo dell'utente vince sul valore mandato dal modello.
     * Se il testo non nomina un lavoro, resta quello già scelto nella pagina.
     */
    function tonyTogliOrariDaCampi(out) {
        delete out['ora-inizio'];
        delete out['ora-fine'];
        delete out['ora-start'];
        delete out['ora-end'];
        delete out['attivita-orario-inizio'];
        delete out['attivita-orario-fine'];
    }

    function tonyResolveOraLavoroForQuickHours(fields, userBlob) {
        var out = fields && typeof fields === 'object' ? Object.assign({}, fields) : {};
        var ub = userBlob != null ? String(userBlob) : '';
        var decisione = ub ? tonyDecidiLavoroSegnaOre(ub) : null;
        if (decisione && decisione.stato === 'unico' && decisione.lavoro && decisione.lavoro.id) {
            out['ora-lavoro'] = String(decisione.lavoro.id);
            return out;
        }
        if (decisione && decisione.stato !== 'unico') {
            delete out['ora-lavoro'];
            var haNominato = decisione.esito && (decisione.esito.stato === 'ambiguo' || decisione.esito.nominato);
            if (haNominato) tonyTogliOrariDaCampi(out);
            return out;
        }
        delete out['ora-lavoro'];
        return tonyTryOraLavoroFromPageContext(out);
    }

    /**
     * Su field-workspace-standalone: non navigare alla segnatura desktop — l'utente ha già il form inline (slide 2).
     */
    function tonyBlockApriSegnaturaIfOnFieldWorkspace(rawTarget, dataOrParams) {
        try {
            var path = (window.location.pathname || '').toLowerCase();
            var onFieldWs =
                path.indexOf('field-workspace-standalone') >= 0 ||
                (window.currentTableData && window.currentTableData.pageType === 'field_workspace');
            if (!onFieldWs) {
                try {
                    if (window.parent && window.parent !== window) {
                        var ppath = (window.parent.location.pathname || '').toLowerCase();
                        if (ppath.indexOf('field-workspace-standalone') >= 0) onFieldWs = true;
                        else if (window.parent.currentTableData && window.parent.currentTableData.pageType === 'field_workspace') onFieldWs = true;
                    }
                } catch (ePw) { /* cross-origin */ }
            }
            if (!onFieldWs) return false;
            var resolved = resolveTarget(rawTarget) || rawTarget;
            var r = String(resolved).toLowerCase();
            if (r.indexOf('segnatura') < 0 && r.indexOf('segnare ore') < 0) return false;
        } catch (e) { return false; }
        // Non andare alla segnatura desktop: apri la slide Ore, poi eventuale inject.
        try { tonyTryOpenFieldWorkspaceSlideForApriPagina(rawTarget); } catch (eSlideOre) { /* ignore */ }
        tonyDebugLog('[Tony] APRI_PAGINA segnatura ore → slide Ore workspace (no desktop).');
        try {
            var flds = null;
            if (dataOrParams && typeof dataOrParams === 'object') {
                flds = dataOrParams._tonyPendingFields || dataOrParams.fields || (dataOrParams.params && dataOrParams.params.fields);
            }
            if (tonyResolveQuickHoursWindow()) {
                if (flds && typeof flds === 'object' && Object.keys(flds).length > 0) {
                    var fdM = tonyMapAttivitaFieldsToSegnaOra(Object.assign({}, flds));
                    fdM = tonyResolveOraLavoroForQuickHours(fdM, tonyBuildSegnaOraUserBlobLastNUserTurns(6));
                    fdM = tonySanitizeCfWorkspaceOraFormData(fdM);
                    enqueueTonyCommand({ type: 'INJECT_FORM_DATA', formId: 'field-workspace-ore-form', formData: fdM }, { source: 'block-segnatura-inject', delayMs: 400 });
                } else {
                    // La CF spesso manda solo APRI_PAGINA senza fields: compila comunque dalla chat («dalle 7 alle 18», …).
                    setTimeout(function() {
                        Promise.resolve(tonyRecoverSegnaOraFromChatHistory()).then(function(okRec) {
                            if (!okRec) {
                                tonyDebugLog('[Tony] Blocco segnatura: nessun orario ricavato dalla chat (es. «dalle 7 alle 18» o «iniziato alle 7 e finito alle 18»).');
                            }
                        });
                    }, 380);
                }
            } else {
                console.warn('[Tony] Blocco segnatura: contesto workspace ma #quick-hours-form non trovato (né nel parent). Scorri alla slide Segna ore o apri il workspace campo.');
            }
        } catch (eInj) { /* ignore */ }
        return true;
    }

    /** Target che aprono slide del workspace campo: niente dialog «Aprire la pagina…?». */
    function tonyShouldSkipApriPaginaConfirm(rawTarget, extra) {
        if (extra && extra._tonySkipConfirm) return true;
        try {
            var r = String(resolveTarget(rawTarget) || rawTarget || '').toLowerCase().trim();
            if (!r) return false;
            if (r === 'comunicazioni' || r.indexOf('comunicazioni') === 0) return true;
            if (r === 'workspace campo' || r === 'field workspace') return true;
            if (getTonyFieldProfileFromContext()) {
                if (r.indexOf('segnatura') >= 0 || r.indexOf('segnare ore') >= 0) return true;
                if (r === 'validazione ore' || r === 'validare ore') return true;
                if (r === 'statistiche' || r === 'statistiche lavoratore' || r === 'statistiche campo') return true;
                if (r === 'lavoro campo' || r === 'lavoro') return true;
                if (r === 'lavori' || r === 'gestione lavori') return true;
                if (r === 'lavori caposquadra' || r === 'i miei lavori') return true;
                if (r === 'impostazioni') return true;
            }
        } catch (eSkip) { /* ignore */ }
        return false;
    }

    /**
     * Se già sul workspace campo mobile e il target è una slide (es. comunicazioni),
     * apri la slide senza reload / dialog di conferma.
     * @returns {boolean} true se gestito localmente
     */
    function tonyTryOpenFieldWorkspaceSlideForApriPagina(rawTarget) {
        try {
            var resolved = resolveTarget(rawTarget) || String(rawTarget || '').toLowerCase().trim();
            var r = String(resolved).toLowerCase();
            var path = (window.location.pathname || '').toLowerCase();
            var onFieldWs =
                path.indexOf('field-workspace-standalone') >= 0 ||
                (window.currentTableData && window.currentTableData.pageType === 'field_workspace');
            var goFn = typeof window.gfvFieldWorkspaceGoToSlide === 'function'
                ? window.gfvFieldWorkspaceGoToSlide
                : null;
            var targetWin = window;
            if (!onFieldWs || !goFn) {
                try {
                    if (window.parent && window.parent !== window) {
                        var ppath = (window.parent.location.pathname || '').toLowerCase();
                        if (ppath.indexOf('field-workspace-standalone') >= 0) onFieldWs = true;
                        else if (window.parent.currentTableData && window.parent.currentTableData.pageType === 'field_workspace') onFieldWs = true;
                        if (typeof window.parent.gfvFieldWorkspaceGoToSlide === 'function') {
                            goFn = window.parent.gfvFieldWorkspaceGoToSlide.bind(window.parent);
                            targetWin = window.parent;
                        }
                    }
                } catch (ePw) { /* cross-origin */ }
            }
            if (!onFieldWs) return false;

            var slideToken = null;
            if (r === 'comunicazioni' || r.indexOf('comunicazioni') === 0) slideToken = 'comunicazioni';
            else if (r === 'validazione ore' || r === 'validare ore') slideToken = 'valida-ore';
            else if (r.indexOf('segnatura') >= 0 || r.indexOf('segnare ore') >= 0) slideToken = 'ore';
            else if (r === 'statistiche' || r === 'statistiche lavoratore' || r === 'statistiche campo') slideToken = 'statistiche';
            else if (r === 'lavoro campo' || r === 'lavoro') slideToken = 'lavoro';
            else if (
                r === 'lavori' || r === 'gestione lavori' ||
                r === 'lavori caposquadra' || r === 'i miei lavori'
            ) {
                // Sul workspace mobile: slide Lavoro (non Gestione Lavori desktop).
                slideToken = 'lavoro';
            }
            if (!slideToken) return false;
            if (typeof goFn === 'function') {
                var ok = goFn(slideToken);
                if (ok) {
                    tonyDebugLog('[Tony] APRI_PAGINA slide workspace locale:', slideToken);
                    return true;
                }
            }
            // Fallback: URL con openSlide (stessa pagina, no confirm).
            try {
                var loc = targetWin.location;
                var u = new URL(loc.href);
                u.searchParams.set('openSlide', slideToken);
                tonyDebugLog('[Tony] APRI_PAGINA slide workspace via reload openSlide:', slideToken);
                loc.href = u.toString();
                return true;
            } catch (eRel) { /* ignore */ }
            return false;
        } catch (e) {
            return false;
        }
    }

    /**
     * Estrae fascia oraria da testo libero (alias export engine per test e recovery).
     */
    function tonyMatchSegnaOraTimeRangeFromBlob(blob) {
        return matchSegnaOraTimeRangeFromBlob(blob);
    }

    /** Testo utente + sessionStorage + ultimi turni chat (stesso ordine della recovery inject). */
    function tonyBuildSegnaOraChatBlobForMatch(optExtraUserText) {
        var blob = '';
        try {
            if (optExtraUserText && String(optExtraUserText).trim()) {
                blob += ' ' + String(optExtraUserText).trim();
            }
        } catch (e0) { /* ignore */ }
        try {
            var lastU = tonyGetLastUserMessage();
            if (lastU && String(lastU).trim()) blob += ' ' + String(lastU).trim();
        } catch (e1) { /* ignore */ }
        try {
            var hist = (window.Tony && window.Tony.chatHistory) ? window.Tony.chatHistory : [];
            for (var i = Math.max(0, hist.length - 16); i < hist.length; i++) {
                var e = hist[i];
                if (!e || !e.parts || !e.parts.length) continue;
                var t = e.parts[0] && e.parts[0].text ? String(e.parts[0].text) : '';
                blob += ' ' + t;
            }
        } catch (e2) { /* ignore */ }
        return blob;
    }

    /** Solo messaggi utente (no Tony): evita pausa/note estratte dalle risposte del modello. */
    function tonyBuildSegnaOraUserOnlyBlobForMatch(optExtraUserText) {
        var blob = '';
        try {
            if (optExtraUserText && String(optExtraUserText).trim()) {
                blob += ' ' + String(optExtraUserText).trim();
            }
        } catch (e0) { /* ignore */ }
        try {
            var lastU = tonyGetLastUserMessage();
            if (lastU && String(lastU).trim()) blob += ' ' + String(lastU).trim();
        } catch (e1) { /* ignore */ }
        try {
            var hist = (window.Tony && window.Tony.chatHistory) ? window.Tony.chatHistory : [];
            for (var i = Math.max(0, hist.length - 16); i < hist.length; i++) {
                var e = hist[i];
                if (!e || e.role !== 'user' || !e.parts || !e.parts.length) continue;
                var t = e.parts[0] && e.parts[0].text ? String(e.parts[0].text) : '';
                blob += ' ' + t;
            }
        } catch (e2) { /* ignore */ }
        return blob;
    }

    /** Pavimento chatHistory: fence post-F5 + inizio richiesta Segna ore corrente. */
    function tonySegnaOreHistoryFloor() {
        var fence = 0;
        var start = 0;
        try { fence = window.__tonySegnaOreHistoryFenceIndex; } catch (eF) { fence = 0; }
        try { start = window.__tonySegnaOreRichiestaStartIndex; } catch (eS) { start = 0; }
        return resolveSegnaOreHistoryFloor(fence, start);
    }

    /** Segna l'indice del messaggio utente che apre la richiesta ore corrente. */
    function tonySegnaPuntoPartenzaRichiestaOre(testoUtente) {
        try {
            var hist = (window.Tony && window.Tony.chatHistory) ? window.Tony.chatHistory : [];
            var idx = findLastUserMessageIndex(hist, testoUtente);
            window.__tonySegnaOreRichiestaStartIndex = idx;
        } catch (eStart) { /* ignore */ }
    }

    /**
     * Ultimi N messaggi utente (cronologici) + prefisso come UserOnlyBlob (turno corrente opzionale, sessionStorage).
     * Solo turni dalla richiesta corrente (e dopo eventuale fence post-restore).
     */
    function tonyBuildSegnaOraUserBlobLastNUserTurns(maxTurns, optExtraUserText) {
        var n = maxTurns && maxTurns > 0 ? maxTurns : 6;
        var prefix = '';
        try {
            if (optExtraUserText && String(optExtraUserText).trim()) {
                prefix += ' ' + String(optExtraUserText).trim();
            }
        } catch (e0) { /* ignore */ }
        try {
            var lastUss = tonyGetLastUserMessage();
            if (lastUss && String(lastUss).trim()) prefix += ' ' + String(lastUss).trim();
        } catch (e1) { /* ignore */ }
        var hist = (window.Tony && window.Tony.chatHistory) ? window.Tony.chatHistory : [];
        var parts = getSegnaOraUserTurnTextsFromHistory(hist, n, null, tonySegnaOreHistoryFloor());
        return String(prefix + ' ' + parts.join(' ')).trim();
    }

    try {
        window.__tonyBuildSegnaOraUserBlob = function () {
            return tonyBuildSegnaOraUserBlobLastNUserTurns(8);
        };
    } catch (eBlobHook) { /* ignore */ }

    /** Ultimi N messaggi utente dalla richiesta corrente; opzionale turno corrente in coda. */
    function tonyGetSegnaOraUserTurnTexts(maxTurns, optExtraUserText) {
        var n = maxTurns && maxTurns > 0 ? maxTurns : 6;
        var hist = (window.Tony && window.Tony.chatHistory) ? window.Tony.chatHistory : [];
        return getSegnaOraUserTurnTextsFromHistory(hist, n, optExtraUserText, tonySegnaOreHistoryFloor());
    }

    function tonyMatchSegnaOraTimeRangeFromUserHistory(maxTurns, optExtraUserText) {
        var turns = tonyGetSegnaOraUserTurnTexts(maxTurns, optExtraUserText);
        if (!turns.length) return null;
        return matchSegnaOraTimeRangeFromUserTexts(turns);
    }

    function tonyMatchSegnaOraSingleTimeFromBlob(blob) {
        return matchSegnaOraSingleTimeFromBlob(blob);
    }

    function tonyMatchSegnaOraSingleTimeForQuickHoursForm(blob, formHint) {
        var single = matchSegnaOraSingleTimeFromBlob(blob);
        if (single) return single;
        return matchSegnaOraBareHourFromBlob(blob, formHint);
    }

    function tonySegnaOraUnrecognizedTurnMessage(text) {
        var ub = String(text || '').trim();
        var qhWin = tonyResolveQuickHoursWindow();
        var state = tonyReadSegnaOreDomFromWindow(qhWin);
        if (state && state.startVal && !state.endVal) {
            return 'Non ho capito l\'orario di fine. Scrivi ad esempio «alle 18», «18:30», «18,30» o «18 30».';
        }
        if (state && !state.startVal) {
            return 'Non ho capito l\'orario di inizio. Scrivi ad esempio «alle 7», «7:30» o solo «7».';
        }
        if (state && state.startVal && state.endVal && /^\s*(\d{1,3})\s*$/.test(ub)) {
            return 'Quanti minuti di pausa hai fatto? (es. 45, oppure «nessuna pausa»).';
        }
        return SEGNA_ORE_ASK_FALLBACK;
    }

    var TONY_SEGNA_ORE_LOCAL_INTERVIEW_MS = 30 * 60 * 1000;
    var TONY_SEGNA_ORE_MODEL_INTERVIEW_RE =
        /iniziato|inizio alle|ok,?\s*inizio alle|fino a che ora|a che ora hai iniziato|su quale lavoro|minuti di pausa|orari nel form|impostato la pausa|impostato orari|segn.*ore/i;

    function tonyMarkSegnaOraLocalInterview() {
        try {
            if (typeof window !== 'undefined') window.__tonySegnaOraLocalInterviewAt = Date.now();
        } catch (eMark) { /* ignore */ }
    }

    function tonySegnaOraLocalInterviewRecent() {
        try {
            return !!(window.__tonySegnaOraLocalInterviewAt &&
                (Date.now() - window.__tonySegnaOraLocalInterviewAt) < TONY_SEGNA_ORE_LOCAL_INTERVIEW_MS);
        } catch (eRec) {
            return false;
        }
    }

    /** Evita buchi in chatHistory: appendMessage UI non aggiorna Tony.chatHistory (solo CF / intercettazioni locali). */
    function tonyEnsureUserTurnInChatHistory(userText) {
        try {
            var t = String(userText || '').trim();
            if (!t || !window.Tony || !Array.isArray(window.Tony.chatHistory)) return;
            var hist = window.Tony.chatHistory;
            for (var i = hist.length - 1; i >= 0; i--) {
                var e = hist[i];
                if (!e || e.role !== 'user' || !e.parts || !e.parts.length) continue;
                var prev = e.parts[0] && e.parts[0].text ? String(e.parts[0].text).trim() : '';
                if (prev === t) return;
                break;
            }
            tonyPushLocalChatTurn(t, null, { skipModelPush: true });
        } catch (eEns) { /* ignore */ }
    }

    /** Intervista Segna ore già avviata (intent, form parziale o ultima domanda Tony su orari/pausa). */
    function tonyIsActiveSegnaOraInterview() {
        try {
            if (tonySegnaOraLocalInterviewRecent()) return true;
            var recentUb = tonyBuildSegnaOraUserBlobLastNUserTurns(4);
            if (tonyUserMessageSuggestsSegnaOre(recentUb)) return true;
            var qhWin = tonyResolveQuickHoursWindow();
            if (qhWin && qhWin.document) {
                var st = qhWin.document.getElementById('ora-start');
                var en = qhWin.document.getElementById('ora-end');
                if (st && String(st.value || '').trim()) return true;
                if (en && String(en.value || '').trim()) return true;
            }
            var hist = (window.Tony && window.Tony.chatHistory) ? window.Tony.chatHistory : [];
            var modelScanned = 0;
            for (var i = hist.length - 1; i >= 0 && modelScanned < 4; i--) {
                var e = hist[i];
                if (!e || e.role !== 'model' || !e.parts || !e.parts.length) continue;
                modelScanned++;
                var t = e.parts[0] && e.parts[0].text ? String(e.parts[0].text) : '';
                if (TONY_SEGNA_ORE_MODEL_INTERVIEW_RE.test(t)) return true;
            }
        } catch (eInt) { /* ignore */ }
        return false;
    }

    function tonyPadQuickHoursTime(val) {
        if (val == null || String(val).trim() === '') return null;
        var hm = String(val).trim().match(/^(\d{1,2})(?::(\d{2}))?/);
        if (!hm) return null;
        var h = parseInt(hm[1], 10);
        var mi = hm[2] ? parseInt(hm[2], 10) : 0;
        if (!Number.isFinite(h) || h < 0 || h > 23 || !Number.isFinite(mi) || mi < 0 || mi > 59) return null;
        function pad(n) { return (n < 10 ? '0' : '') + n; }
        return pad(h) + ':' + pad(mi);
    }

    function tonyUserBlobContainsHour(ub, hour) {
        if (hour == null || !ub) return false;
        var re = new RegExp('(?:^|\\D)' + hour + '(?:\\D|$)');
        if (re.test(ub)) return true;
        if (hour < 10) {
            re = new RegExp('(?:^|\\D)0' + hour + '(?:\\D|$)');
            if (re.test(ub)) return true;
        }
        return false;
    }

    /** Orari CF plausibili se l'utente ha citato quelle ore (es. «6» e «18» in «daklle 6 aslle 18»). */
    function tonyCfTimesPlausibleForUserBlob(fd, ub, optUserTurns) {
        if (!fd || !ub) return false;
        var ni = tonyPadQuickHoursTime(fd['ora-inizio'] || fd['ora-start'] || fd['attivita-orario-inizio']);
        var nf = tonyPadQuickHoursTime(fd['ora-fine'] || fd['ora-end'] || fd['attivita-orario-fine']);
        if (!ni || !nf) return false;
        var h1 = parseInt(ni.split(':')[0], 10);
        var h2 = parseInt(nf.split(':')[0], 10);
        if (!Number.isFinite(h1) || !Number.isFinite(h2) || h1 === h2) return false;
        var turns = Array.isArray(optUserTurns) ? optUserTurns : tonyGetSegnaOraUserTurnTexts(6);
        var ordered = matchSegnaOraTimeRangeFromUserTexts(turns);
        if (ordered) {
            return parseInt(ordered[1], 10) === h1 && parseInt(ordered[3], 10) === h2;
        }
        return tonyUserBlobContainsHour(ub, h1) && tonyUserBlobContainsHour(ub, h2) && h1 < h2;
    }

    function tonyApplySegnaOraTimeRangeMatchToFields(fd, m) {
        if (!m || !fd) return;
        function pad(n) { return (n < 10 ? '0' : '') + n; }
        var h1 = parseInt(m[1], 10);
        var mi1 = m[2] ? parseInt(m[2], 10) : 0;
        var h2 = parseInt(m[3], 10);
        var mi2 = m[4] ? parseInt(m[4], 10) : 0;
        fd['ora-inizio'] = pad(h1) + ':' + pad(mi1);
        fd['ora-fine'] = pad(h2) + ':' + pad(mi2);
    }

    /** Corregge inversione inizio/fine se i turni utente citano due «alle H» in ordine cronologico. */
    function tonyFixSegnaOraFieldsOrderFromUserTurns(fd, userTurns) {
        if (!fd || typeof fd !== 'object') return fd;
        var ni = tonyPadQuickHoursTime(fd['ora-inizio'] || fd['ora-start'] || fd['attivita-orario-inizio']);
        var nf = tonyPadQuickHoursTime(fd['ora-fine'] || fd['ora-end'] || fd['attivita-orario-fine']);
        if (!ni || !nf) return fd;
        var turns = Array.isArray(userTurns) ? userTurns : [];
        var ordered = matchSegnaOraTimeRangeFromUserTexts(turns);
        if (ordered) {
            tonyApplySegnaOraTimeRangeMatchToFields(fd, ordered);
            return fd;
        }
        var hStart = parseInt(ni.split(':')[0], 10);
        var hEnd = parseInt(nf.split(':')[0], 10);
        if (!Number.isFinite(hStart) || !Number.isFinite(hEnd) || hStart < hEnd) return fd;
        var alle = collectSegnaOraAlleTimesFromUserTexts(turns);
        if (alle.length >= 2) {
            var a0 = alle[0];
            var a1 = alle[alle.length - 1];
            if (a0.h < a1.h || (a0.h === a1.h && a0.mi < a1.mi)) {
                tonyApplySegnaOraTimeRangeMatchToFields(fd, [
                    turns.join(' '),
                    String(a0.h),
                    a0.mi ? String(a0.mi) : '',
                    String(a1.h),
                    a1.mi ? String(a1.mi) : '',
                ]);
            }
        }
        return fd;
    }

    /** True se in chat l'utente ha già parlato di pausa (anche «0» o «nessuna pausa»). */
    function tonyQuickHoursUserAcknowledgedPause(blob) {
        if (!blob || typeof blob !== 'string') blob = '';
        if (userBlobMentionsSegnaOrePause(blob)) return true;
        try {
            if (window.__tonyQuickHoursPauseAckAt &&
                (Date.now() - window.__tonyQuickHoursPauseAckAt) < TONY_SEGNA_ORE_LOCAL_INTERVIEW_MS) {
                return true;
            }
        } catch (eFl) { /* ignore */ }
        try {
            var turns = tonyGetSegnaOraUserTurnTexts(8);
            for (var i = 0; i < turns.length; i++) {
                var t = String(turns[i] || '').trim();
                if (!t) continue;
                var loneNum = t.match(/^\s*(\d{1,3})\s*$/);
                if (loneNum) {
                    var n = parseInt(loneNum[1], 10);
                    if (Number.isFinite(n) && n >= 0 && n <= 600) return true;
                }
                if (/^\s*(nessuna|nessun|niente|nulla)\s*$/i.test(t)) return true;
                if (/nessun[ao]?\s+pausa|senza\s+pausa|no\s+pausa|zero\s+pausa/i.test(t)) return true;
            }
        } catch (eT) { /* ignore */ }
        return false;
    }

    /**
     * Minuti pausa solo da testo utente (blob da tonyBuildSegnaOraUserOnlyBlobForMatch).
     * Non usare cronologia mista utente+Tony: il modello può ripetere «60 minuti» e far matchare il primo numero.
     */
    function tonyExtractPauseMinutesFromUserBlob(userBlob) {
        var base = extractSegnaOrePauseMinutesFromUserBlob(userBlob);
        if (base != null) return base;
        try {
            var lastU2 = tonyGetLastUserMessage();
            if (lastU2 && /^\s*(\d{1,3})\s*$/.test(String(lastU2).trim())) {
                var lone = parseInt(RegExp.$1, 10);
                if (Number.isFinite(lone) && lone >= 0 && lone <= 600) return lone;
            }
        } catch (e2) { /* ignore */ }
        return null;
    }

    /** @deprecated Preferisci user-only: passa il risultato di tonyBuildSegnaOraUserOnlyBlobForMatch(). */
    function tonyExtractQuickHoursPauseMinutesFromBlob(blob) {
        return tonyExtractPauseMinutesFromUserBlob(blob);
    }

    /**
     * Note da prefissi «note/nota/annotazione: …» nel blob solo-utente.
     * Il blob è spesso una sola riga (turni concatenati): cercare «note» ovunque, non solo a inizio riga.
     */
    function tonyExtractQuickHoursNoteFromUserBlob(userBlob) {
        if (!userBlob || typeof userBlob !== 'string') userBlob = '';
        var s = userBlob.replace(/\s+/g, ' ').trim();
        if (!s) return null;
        try {
            var re = /\b(note|nota|annotazioni?)\s*[:\.](.+?)(?=\s+(?:note|nota|annotazioni?)\s*[:\.]|\s*$)/gi;
            var lastChunk = null;
            var m;
            while ((m = re.exec(s)) !== null) {
                var chunk = (m[2] || '').trim();
                if (chunk) lastChunk = chunk;
            }
            if (lastChunk != null && lastChunk !== '') {
                lastChunk = lastChunk.replace(/\s+(si|sì|ok|yes|salva)\s*$/i, '').trim();
                if (lastChunk) return tonySanitizeQuickHoursNoteText(lastChunk) || lastChunk;
            }
        } catch (eL) { /* ignore */ }
        try {
            var lastU = tonyGetLastUserMessage();
            if (lastU) {
                var nu = lastU.match(/^\s*(note|nota|annotazioni?)\s*[:\.]?\s*(.+)$/i);
                if (nu && nu[2]) {
                    var o = tonySanitizeQuickHoursNoteText(nu[2].trim());
                    return o || nu[2].trim();
                }
            }
        } catch (eU) { /* ignore */ }
        try {
            var lines = s.split(/\n/).map(function (x) { return String(x || '').trim(); }).filter(Boolean);
            for (var i = lines.length - 1; i >= 0; i--) {
                var lm = lines[i].match(/^(note|nota|annotazioni?)\s*[:\.]?\s*(.+)$/i);
                if (lm && lm[2]) {
                    var o2 = tonySanitizeQuickHoursNoteText(lm[2].trim());
                    return o2 || lm[2].trim();
                }
            }
        } catch (eL2) { /* ignore */ }
        return null;
    }

    function tonyExtractQuickHoursNoteFromBlob(blob) {
        return tonyExtractQuickHoursNoteFromUserBlob(blob);
    }

    /** Taglia parti di intento («segniamo le ore…», fascia oraria) incollate dopo «note:». */
    function tonySanitizeQuickHoursNoteText(note) {
        if (!note || typeof note !== 'string') return note;
        var t = note.trim();
        t = t.replace(/\s+(segniamo|segna)\s+(le\s+)?ore\b[\s\S]*$/i, '').trim();
        t = t.replace(/\s+dalle\s+\d{1,2}(?:[:.]\d{2})?\s+alle\s+\d{1,2}(?:[:.]\d{2})?[\s\S]*$/i, '').trim();
        t = t.replace(/\s+ore\s+di\s+(ieri|oggi)[\s\S]*$/i, '').trim();
        return t || null;
    }

    /**
     * INJECT dalla CF: non accettare pausa/note inventate dal modello se l’utente non le ha dette.
     * La pausa/nota restano solo se ricavabili dal blob solo-utente (stesse regole della recovery).
     */
    function tonySanitizeCfWorkspaceOraFormData(formDataIn) {
        var fd = formDataIn && typeof formDataIn === 'object' ? Object.assign({}, formDataIn) : {};
        var lastU = tonyGetLastUserMessage();
        var userTurns = tonyGetSegnaOraUserTurnTexts(6, lastU || null);
        var ub = tonyBuildSegnaOraUserBlobLastNUserTurns(6, lastU || null);
        var m = matchSegnaOraTimeRangeFromUserTexts(userTurns);
        if (!m && lastU) m = tonyMatchSegnaOraTimeRangeFromBlob(lastU);
        if (m) {
            tonyApplySegnaOraTimeRangeMatchToFields(fd, m);
        } else if (tonyCfTimesPlausibleForUserBlob(fd, ub, userTurns)) {
            var ni = tonyPadQuickHoursTime(fd['ora-inizio'] || fd['ora-start'] || fd['attivita-orario-inizio']);
            var nf = tonyPadQuickHoursTime(fd['ora-fine'] || fd['ora-end'] || fd['attivita-orario-fine']);
            if (ni) fd['ora-inizio'] = ni;
            if (nf) fd['ora-fine'] = nf;
        } else {
            delete fd['ora-inizio'];
            delete fd['ora-fine'];
            delete fd['ora-start'];
            delete fd['ora-end'];
            delete fd['attivita-orario-inizio'];
            delete fd['attivita-orario-fine'];
        }
        tonyFixSegnaOraFieldsOrderFromUserTurns(fd, userTurns);
        delete fd['ora-pause'];
        delete fd['attivita-pause'];
        var pu = tonyExtractPauseMinutesFromUserBlob(ub);
        if (pu != null) fd['ora-pause'] = String(pu);
        else if (/nessun[ao]?\s+pausa|senza\s+pausa|no\s+pausa|zero\s+pausa|non\s+ho\s+fatto\s+pausa/i.test(ub)) fd['ora-pause'] = '0';
        delete fd['ora-data'];
        delete fd['attivita-data'];
        var risoltaCf = tonyDataDelTurnoCorrente(lastU || '');
        if (risoltaCf && risoltaCf.iso) {
            fd['ora-data'] = risoltaCf.iso;
            tonyMemorizzaDataRichiesta(risoltaCf);
        }
        delete fd['ora-note'];
        delete fd['attivita-note'];
        var nu = tonyExtractQuickHoursNoteFromUserBlob(ub);
        nu = nu ? tonySanitizeQuickHoursNoteText(nu) : null;
        if (nu && String(nu).trim()) fd['ora-note'] = String(nu).trim();
        return filtraCampiMezzoNonNominati(fd, ub);
    }

    function tonyTrackQuickHoursCfInterviewFromSpeech(speech) {
        try {
            if (!speech || typeof speech !== 'string') return;
            var s = speech.toLowerCase();
            if (/minut[io].*pausa|pausa.*minut|quanti minuti|nessuna pausa|per quanti minuti/i.test(s)) {
                window.__tonyQuickHoursCfAskedPauseAt = Date.now();
            }
            if (/vuoi salvare|confermi|salvo\?|ok salva|scrivi «sì»|scrivi "sì"/i.test(s)) {
                window.__tonyQuickHoursCfAskedSaveAt = Date.now();
            }
        } catch (eTr) { /* ignore */ }
    }

    function tonyCfSpeechCoversQuickHoursInterview(speech) {
        if (!speech || typeof speech !== 'string') return false;
        var s = speech.toLowerCase();
        if (/minut[io].*pausa|pausa.*minut|quanti minuti|nessuna pausa|per quanti minuti/i.test(s)) return true;
        if (/vuoi salvare|confermi|salvo\?|ok salva|scrivi «sì»|scrivi "sì"/i.test(s)) return true;
        return false;
    }

    function tonyPushLocalChatTurn(userText, assistantText, opts) {
        opts = opts || {};
        try {
            if (!window.Tony || !Array.isArray(window.Tony.chatHistory)) return;
            if (!opts.skipUserPush && userText && String(userText).trim()) {
                window.Tony.chatHistory.push({ role: 'user', parts: [{ text: String(userText).trim() }] });
            }
            if (!opts.skipModelPush && assistantText && String(assistantText).trim()) {
                window.Tony.chatHistory.push({ role: 'model', parts: [{ text: String(assistantText).trim() }] });
            }
            while (window.Tony.chatHistory.length > 80) window.Tony.chatHistory.shift();
        } catch (ePush) { /* ignore */ }
    }

    function tonyFinishSegnaOreLocalIntercept(userText, msg, handlers) {
        handlers = handlers || {};
        msg = tonyTestoUscitaSegnaOre(msg);
        if (typeof handlers.clearEarlyTyping === 'function') handlers.clearEarlyTyping();
        if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
        tonyMarkSegnaOraLocalInterview();
        tonyPushLocalChatTurn(userText, msg, { skipUserPush: true });
        window.__tonyLastCfAssistantText = msg;
        // Ogni messaggio locale Segna ore annulla i timer proattivi (niente domanda doppia su fine/pausa).
        if (/vuoi\s+salvare|scrivi\s+«?s[iì]»?\s+o\s+«?salva/i.test(String(msg || ''))) {
            window.__tonyQuickHoursCfAskedSaveAt = Date.now();
        }
        try {
            if (window.__tonyProactiveAskTimerId) {
                clearTimeout(window.__tonyProactiveAskTimerId);
                window.__tonyProactiveAskTimerId = null;
            }
            if (window.__tonyIdleReminderTimerId) {
                clearTimeout(window.__tonyIdleReminderTimerId);
                window.__tonyIdleReminderTimerId = null;
            }
            window.__tonyProactiveFormState = null;
        } catch (eClr) { /* ignore */ }
        if (typeof handlers.appendMessage === 'function') handlers.appendMessage(msg, 'tony');
        if (typeof handlers.speak === 'function') handlers.speak(msg);
        if (typeof handlers.saveState === 'function') handlers.saveState();
    }

    /** Intent salva già nel messaggio denso («vorrei salvare le ore…»), non solo «salva»/«sì» isolati. */
    function tonyUserBlobImpliesSegnaOreSaveIntent(userBlob) {
        var ub = String(userBlob || '').trim();
        if (!ub) return false;
        if (isTonySaveConfirmText(ub)) return true;
        return /\b(vorrei\s+salvare|voglio\s+salvare|salva(?:re)?\s+le\s+ore|salva(?:re)?\s+il\s+turno)\b/i.test(ub);
    }

    /** Messaggio utente appartenente al flusso Segna ore workspace (intercettabile senza CF). */
    function tonyMessageIsFieldWorkspaceSegnaOreTurn(text) {
        var ub = String(text || '').trim();
        if (!ub) return false;
        if (isTonySaveConfirmText(ub)) return true;
        if (tonyUserMessageSuggestsSegnaOre(ub)) return true;
        if (tonyMatchSegnaOraTimeRangeFromBlob(ub)) return true;
        if (matchSegnaOraIncompleteDallePausaFromBlob(ub)) return true;
        if (tonyExtractPauseMinutesFromUserBlob(ub) != null && !tonyMatchSegnaOraTimeRangeFromBlob(ub)) return true;
        if (tonyIsActiveSegnaOraInterview() || tonySegnaOraLocalInterviewRecent()) {
            var qhWin = tonyResolveQuickHoursWindow();
            if (qhWin && qhWin.document) {
                var stateTurn = tonyReadSegnaOreDomFromWindow(qhWin);
                var formHint = {
                    hasStart: !!(stateTurn && stateTurn.startVal),
                    hasEnd: !!(stateTurn && stateTurn.endVal),
                };
                if (tonyMatchSegnaOraSingleTimeForQuickHoursForm(ub, formHint)) return true;
                if (formHint.hasStart && formHint.hasEnd && /^\s*(\d{1,3})\s*$/.test(ub)) return true;
            }
        }
        if (/nessun[ao]?\s+pausa|senza\s+pausa|no\s+pausa|zero\s+pausa/i.test(ub)) return true;
        return false;
    }

    /**
     * @returns {{ handled: boolean }}
     */
    function tryInterceptSegnaOreIntentBeforeCf(text, handlers) {
        handlers = handlers || {};
        if (tonyE2eSaltaMotoreLocaleSegnaOre()) return { handled: false };
        if (!tonyIsCampoLikeWorkspaceForTony()) return { handled: false };
        var ub = String(text || '').trim();
        if (!ub || isTonySaveConfirmText(ub)) return { handled: false };
        if (!tonyUserMessageSuggestsSegnaOre(ub)) return { handled: false };
        if (tonyMatchSegnaOraTimeRangeFromBlob(ub)) return { handled: false };
        if (/^\s*(\d{1,3})\s*$/.test(ub)) return { handled: false };
        if (eRichiestaOreNuova(ub)) {
            tonyChiudiRichiestaOrePrecedente('nuova-richiesta-intent');
            tonySegnaPuntoPartenzaRichiestaOre(ub);
        }
        if (typeof handlers.clearEarlyTyping === 'function') handlers.clearEarlyTyping();
        if (typeof handlers.appendTyping === 'function') handlers.appendTyping();
        Promise.resolve(tonyAttendiElencoLavoriMatch()).then(function() {
            var decIntent = tonyDecidiLavoroSegnaOre(ub);
            var intentSenzaNome = decIntent.esito && decIntent.esito.stato === 'nessuno' && !decIntent.esito.nominato;
            if (decIntent.stato !== 'unico' && !intentSenzaNome) {
                var durataAmb = estraiDurataOreSegnaOre(ub);
                if (durataAmb) tonySalvaPendingDurataSegnaOre(durataAmb);
                try {
                    window.__tonySegnaOreCandidatiAttesi = (decIntent.esito && Array.isArray(decIntent.esito.candidati))
                        ? decIntent.esito.candidati.slice()
                        : [];
                } catch (eCand) { /* ignore */ }
                tonyMarkSegnaOraLocalInterview();
                if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
                tonyFinishSegnaOreLocalIntercept(ub, decIntent.domanda || 'Su quale lavoro segno le ore?', handlers);
                return null;
            }
            if (decIntent.stato !== 'unico') {
                return resolveOrOpenSegnaOreTarget();
            }
            if (typeof window.openSegnaOraModal === 'function' && decIntent.lavoro && decIntent.lavoro.id) {
                try { window.__tonySegnaOreModalApertoDaTony = true; } catch (eFlagI) { /* ignore */ }
                return Promise.resolve(window.openSegnaOraModal(decIntent.lavoro.id)).then(function() {
                    return resolveOrOpenSegnaOreTarget();
                });
            }
            return resolveOrOpenSegnaOreTarget();
        }).then(function(target) {
            if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
            if (!target) return;
            var qhWin = target.window;
            try {
                if (target.formKind === 'quick-hours' && typeof qhWin.gfvFieldWorkspaceGoToHoursSlide === 'function') {
                    qhWin.gfvFieldWorkspaceGoToHoursSlide();
                }
            } catch (eSl) { /* ignore */ }
            tonyMarkSegnaOraLocalInterview();
            var pauseMin = tonyExtractPauseMinutesFromUserBlob(ub);
            var durataIntent = estraiDurataOreSegnaOre(ub);
            var endExplicit = matchSegnaOraExplicitEndTimeFromBlob(ub) ||
                (function() {
                    var s = matchSegnaOraSingleTimeFromBlob(ub);
                    return (s && s[3] === 'end') ? s : null;
                })();
            var fdIntent = {};
            if (pauseMin != null) fdIntent['ora-pause'] = String(pauseMin);
            if (endExplicit && endExplicit[1] != null) {
                var endHmIntent = tonyPadQuickHoursTime(endExplicit[1] + ':' + (endExplicit[2] || '00'));
                if (endHmIntent) fdIntent['ora-fine'] = endHmIntent;
            }
            var afterInject = function() {
                var state = readSegnaOreDomState(target);
                if (durataIntent) {
                    tonySalvaPendingDurataSegnaOre(durataIntent);
                    if (state && state.startVal && !state.endVal) {
                        var fdDurIntent = tonyCampiDaDurataEInizio(state.startVal, durataIntent);
                        if (fdDurIntent) {
                            Promise.resolve(tonyInjectSegnaOreFields(fdDurIntent, qhWin)).then(function(okDur) {
                                if (!okDur) return;
                                try { window.__tonySegnaOrePendingDurata = null; } catch (eClrI) { /* ignore */ }
                                if (durataIntent.pausaMin != null) {
                                    try { window.__tonyQuickHoursPauseAckAt = Date.now(); } catch (eAckI) { /* ignore */ }
                                }
                                var stateDur = readSegnaOreDomState(target);
                                Promise.resolve(tonyMessaggioSegnaOre(target, stateDur || {}, {
                                    pauseAcknowledged: durataIntent.pausaMin != null
                                })).then(function(msgDur) {
                                    tonyFinishSegnaOreLocalIntercept(ub, msgDur, handlers);
                                    tonyDebugLog('[Tony] Segna ore: durata in intent, fine calcolata.');
                                });
                            });
                            return;
                        }
                    }
                    if (!state || !state.startVal) {
                        var labelIntent = etichettaDurataOreSegnaOre(durataIntent.ore) || (String(durataIntent.ore) + ' ore');
                        tonyFinishSegnaOreLocalIntercept(ub, 'Ho capito ' + labelIntent + '. A che ora hai iniziato?', handlers);
                        tonyDebugLog('[Tony] Segna ore: durata in intent, chiedo inizio.');
                        return;
                    }
                }
                if (state && state.endVal && !state.startVal) {
                    tonyFinishSegnaOreLocalIntercept(ub, 'Ok, fine alle ' + state.endVal + '. A che ora hai iniziato?', handlers);
                    tonyDebugLog('[Tony] Segna ore: fine esplicita in intent, chiedo inizio.');
                    return;
                }
                var pauseAck = pauseMin != null;
                var msgPromise;
                if (quickHoursFormReadyForTonySave({ userBlob: ub })) {
                    msgPromise = tonyMessaggioSegnaOre(target, state, { pauseAcknowledged: true });
                } else if (state && state.startVal && state.endVal) {
                    msgPromise = tonyMessaggioSegnaOre(target, state, { pauseAcknowledged: pauseAck });
                } else if (pauseAck) {
                    msgPromise = Promise.resolve('Ho capito pausa ' + pauseMin + ' min. Dimmi la fascia oraria, ad esempio «dalle 7 alle 18».');
                } else {
                    msgPromise = tonyMessaggioSegnaOre(target, state || {}, {});
                }
                Promise.resolve(msgPromise).then(function(msg) {
                    tonyFinishSegnaOreLocalIntercept(ub, msg, handlers);
                    tonyDebugLog('[Tony] Segna ore: intervista locale avvio (0 CF).');
                });
            };
            if (Object.keys(fdIntent).length) {
                Promise.resolve(tonyInjectSegnaOreFields(fdIntent, qhWin)).then(afterInject);
            } else {
                afterInject();
            }
        }).catch(function() {
            if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
        });
        return { handled: true };
    }

    /**
     * Primo messaggio con fascia oraria su workspace campo: inject locale + domanda pausa, 0 CF.
     * @returns {{ handled: boolean }}
     */
    function tryInterceptSegnaOreTurnBeforeCf(text, handlers) {
        handlers = handlers || {};
        if (tonyE2eSaltaMotoreLocaleSegnaOre()) return { handled: false };
        if (!tonyIsCampoLikeWorkspaceForTony()) return { handled: false };
        var ub = String(text || '').trim();
        if (!ub || isTonySaveConfirmText(ub)) return { handled: false };
        var rangeInMsg = tonyMatchSegnaOraTimeRangeFromBlob(ub);
        // Nuova richiesta senza fascia nel messaggio: chiude la precedente e lascia Intent/Duration.
        if (eRichiestaOreNuova(ub)) {
            tonyChiudiRichiestaOrePrecedente('nuova-richiesta-turn');
            tonySegnaPuntoPartenzaRichiestaOre(ub);
            if (!rangeInMsg) return { handled: false };
        }
        // Solo fine esplicita («fino/finito alle H»): lascia all'intercept Intent.
        if (matchSegnaOraExplicitEndTimeFromBlob(ub) && !rangeInMsg) {
            return { handled: false };
        }
        var hasRange = !!(rangeInMsg || tonyMatchSegnaOraTimeRangeFromUserHistory(6, ub));
        if (!hasRange) return { handled: false };
        if (!tonyUserMessageSuggestsSegnaOre(ub) && !rangeInMsg) return { handled: false };
        tonyMarkSegnaOraLocalInterview();
        if (typeof handlers.clearEarlyTyping === 'function') handlers.clearEarlyTyping();
        if (typeof handlers.appendTyping === 'function') handlers.appendTyping();
        Promise.resolve(tonyAttendiElencoLavoriMatch()).then(function() {
            var decTurno = tonyDecidiLavoroSegnaOre(ub);
            if (decTurno.stato !== 'unico') {
                var senzaNome = decTurno.esito && decTurno.esito.stato === 'nessuno' && !decTurno.esito.nominato;
                if (!senzaNome) {
                    return tonyMessaggioLavoroOSovrapposizione(ub, decTurno).then(function(msgNo) {
                        if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
                        tonyFinishSegnaOreLocalIntercept(ub, msgNo, handlers);
                        tonyDebugLog('[Tony] Segna ore: lavoro non univoco, non apro il form.');
                    });
                }
                return resolveOrOpenSegnaOreTarget();
            }
            var apri = Promise.resolve();
            if (typeof window.openSegnaOraModal === 'function' && decTurno.lavoro && decTurno.lavoro.id) {
                try { window.__tonySegnaOreModalApertoDaTony = true; } catch (eFlag) { /* ignore */ }
                apri = Promise.resolve(window.openSegnaOraModal(decTurno.lavoro.id));
            }
            return apri.then(function() {
                return resolveOrOpenSegnaOreTarget();
            });
        }).then(function(target) {
            if (!target) {
                if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
                return;
            }
            return Promise.resolve(tonyRecoverSegnaOraFromChatHistory({
                userText: ub,
                maxTurns: 6,
                targetWindow: target.window,
                skipSavePrompt: true
            })).then(function(ok) {
                if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
                var risoltaTurno = tonyDataDelTurnoCorrente(ub);
                tonyApplicaDataNelTarget(target, risoltaTurno);
                if (!ok) {
                    var msgRipiego = tonySegnaOraUnrecognizedTurnMessage(ub) ||
                        'Mi servono orario di inizio e di fine. Scrivi ad esempio «dalle 8 alle 12».';
                    tonyFinishSegnaOreLocalIntercept(ub, msgRipiego, handlers);
                    tonyDebugLog('[Tony] Segna ore: recover cronologia fallito, messaggio di ripiego.');
                    return;
                }
                var state = readSegnaOreDomState(target);
                var recentUb = tonyBuildSegnaOraUserBlobLastNUserTurns(6, ub);
                var pauseInMsg = tonyExtractPauseMinutesFromUserBlob(recentUb) != null ||
                    tonyExtractPauseMinutesFromUserBlob(ub) != null ||
                    /nessun[ao]?\s+pausa|senza\s+pausa|no\s+pausa|zero\s+pausa/i.test(ub);
                var formReady = !!(quickHoursFormReadyForTonySave({ userBlob: ub }) ||
                    (state && state.startVal && state.endVal && pauseInMsg));
                if (formReady && tonyUserBlobImpliesSegnaOreSaveIntent(ub)) {
                    tonyMemorizzaRiepilogoSegnaOre(state, Object.assign({ oggiIso: tonyOggiIsoLocale() }, tonyOpzioniRiepilogoSegnaOre(target, state, ub)));
                    tonyFinishSegnaOreLocalIntercept(ub, 'Ok, salvo le ore.', handlers);
                    tonySalvaQuickHoursWorkspace({ skipRecover: true });
                    tonyDebugLog('[Tony] Segna ore: inject+salva in un turno (senza tonyAsk / senza doppia conferma).');
                    return;
                }
                Promise.resolve(tonyMessaggioSegnaOre(target, state || {}, { pauseAcknowledged: pauseInMsg })).then(function(msg) {
                    tonyFinishSegnaOreLocalIntercept(ub, msg, handlers);
                    tonyDebugLog('[Tony] Segna ore: inject locale da fascia oraria (senza tonyAsk).');
                });
            });
        }).catch(function() {
            if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
        });
        return { handled: true };
    }

    /** Pulisce inizio/fine (e opzionalmente pausa) nel form ore. */
    function tonyClearQuickHoursStartEnd(qhWin, opts) {
        if (!qhWin || !qhWin.document) return;
        opts = opts || {};
        var doc = qhWin.document;
        var st = doc.getElementById('ora-start') || doc.getElementById('ora-inizio');
        var en = doc.getElementById('ora-end') || doc.getElementById('ora-fine');
        if (st) {
            st.value = '';
            try { st.dispatchEvent(new Event('input', { bubbles: true })); } catch (eS) { /* ignore */ }
        }
        if (en) {
            en.value = '';
            try { en.dispatchEvent(new Event('input', { bubbles: true })); } catch (eE) { /* ignore */ }
        }
        if (opts.clearPause) {
            var br = doc.getElementById('ora-break') || doc.getElementById('ora-pause');
            if (br) {
                br.value = '';
                try { br.dispatchEvent(new Event('input', { bubbles: true })); } catch (eP) { /* ignore */ }
                try { br.dispatchEvent(new Event('change', { bubbles: true })); } catch (ePc) { /* ignore */ }
            }
        }
        try {
            if (typeof qhWin.gfvFieldWorkspaceRecalcHours === 'function') qhWin.gfvFieldWorkspaceRecalcHours();
            else if (typeof qhWin.gfvFieldWorkspaceClearHoursStartEnd === 'function') qhWin.gfvFieldWorkspaceClearHoursStartEnd();
        } catch (eR) { /* ignore */ }
    }

    /**
     * Nuova richiesta «segna … ore su …»: chiude la precedente lasciata a metà
     * (RAM + form inizio/fine/pausa). La chat visibile resta.
     */
    function tonyChiudiRichiestaOrePrecedente(motivo) {
        tonyAzzeraSegnaOreInAttesa(motivo || 'nuova-richiesta');
        try {
            var target = tonyGetSegnaOreTarget();
            var qhWin = (target && target.window) || tonyResolveQuickHoursWindow();
            if (qhWin) tonyClearQuickHoursStartEnd(qhWin, { clearPause: true });
        } catch (eClr) { /* ignore */ }
    }

    function tonyClearSpuriousQuickHoursAutofill(qhWin, fd) {
        if (!qhWin || !qhWin.document || !fd) return;
        clearSpuriousQuickHoursAutofill(qhWin.document, fd);
    }

    /**
     * «dalle 17:53 con 45 min di pausa» senza fine → locale, non inietta inizio spurio.
     * @returns {{ handled: boolean }}
     */
    function tryInterceptSegnaOrePartialFromBlobBeforeCf(text, handlers) {
        handlers = handlers || {};
        if (tonyE2eSaltaMotoreLocaleSegnaOre()) return { handled: false };
        if (!tonyIsCampoLikeWorkspaceForTony()) return { handled: false };
        var ub = String(text || '').trim();
        if (!ub || isTonySaveConfirmText(ub)) return { handled: false };
        if (tonyMatchSegnaOraTimeRangeFromBlob(ub)) return { handled: false };
        var partial = matchSegnaOraIncompleteDallePausaFromBlob(ub);
        if (!partial) return { handled: false };
        if (typeof handlers.clearEarlyTyping === 'function') handlers.clearEarlyTyping();
        if (typeof handlers.appendTyping === 'function') handlers.appendTyping();
        Promise.resolve(resolveOrOpenSegnaOreTarget()).then(function(target) {
            if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
            if (!target) return;
            try {
                if (target.formKind === 'quick-hours' && typeof target.window.gfvFieldWorkspaceGoToHoursSlide === 'function') {
                    target.window.gfvFieldWorkspaceGoToHoursSlide();
                }
            } catch (eSl) { /* ignore */ }
            tonyClearQuickHoursStartEnd(target.window);
            var fd = {};
            if (partial.pauseMin != null) fd['ora-pause'] = String(partial.pauseMin);
            if (!partial.untrustedStart) {
                var padH = function(n) { return (n < 10 ? '0' : '') + n; };
                fd['ora-inizio'] = padH(partial.startH) + ':' + padH(partial.startMi);
            }
            tonyClearSpuriousQuickHoursAutofill(target.window, fd);
            var msg;
            if (partial.untrustedStart) {
                msg = 'Ho capito pausa ' + (partial.pauseMin != null ? partial.pauseMin : '0') +
                    ' min. Non ho registrato l\'inizio (il riconoscimento vocale a volte confonde gli orari). ' +
                    'Dimmi «dalle 7 alle 17» oppure «orario inizio 7, orario fine 18».';
            } else if (partial.pauseMin != null) {
                msg = 'Ho capito inizio alle ' + partial.startH + ' e pausa ' + partial.pauseMin +
                    ' min. Dimmi l\'orario di fine (es. «alle 18»).';
            } else {
                msg = 'Dimmi orario di inizio e fine (es. dalle 7 alle 18).';
            }
            Promise.resolve(tonyInjectSegnaOreFields(fd, target.window)).then(function() {
                if (partial.untrustedStart) tonyClearQuickHoursStartEnd(target.window);
                var state = readSegnaOreDomState(target);
                var msgPromise = Promise.resolve(msg);
                if (state && (partial.pauseMin != null || (!partial.untrustedStart && state.startVal))) {
                    msgPromise = tonyMessaggioSegnaOre(target, state, { pauseAcknowledged: partial.pauseMin != null });
                }
                Promise.resolve(msgPromise).then(function(msgFin) {
                    tonyFinishSegnaOreLocalIntercept(ub, msgFin, handlers);
                    tonyDebugLog('[Tony] Segna ore: fascia incompleta (dalle+pausa), percorso locale.');
                });
            });
        }).catch(function() {
            if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
        });
        return { handled: true };
    }

    /**
     * Solo pausa nel messaggio (dopo repair STT) — inject pausa, non tocca inizio/fine.
     * @returns {{ handled: boolean }}
     */
    function tryInterceptSegnaOrePausaIntentBeforeCf(text, handlers) {
        handlers = handlers || {};
        if (tonyE2eSaltaMotoreLocaleSegnaOre()) return { handled: false };
        if (!tonyIsCampoLikeWorkspaceForTony()) return { handled: false };
        var ub = String(text || '').trim();
        if (!ub || isTonySaveConfirmText(ub)) return { handled: false };
        if (tonyMatchSegnaOraTimeRangeFromBlob(ub) || matchSegnaOraIncompleteDallePausaFromBlob(ub)) {
            return { handled: false };
        }
        if (/\bsegna\b/i.test(ub)) return { handled: false };
        if (tonyUserMessageSuggestsSegnaOre(ub) || tonyIsActiveSegnaOraInterview() || tonySegnaOraLocalInterviewRecent()) {
            return { handled: false };
        }
        if (tonyMatchSegnaOraTimeRangeFromUserHistory(6, ub)) {
            return tryInterceptSegnaOreTurnBeforeCf(text, handlers);
        }
        var pauseMin = tonyExtractPauseMinutesFromUserBlob(ub);
        if (pauseMin == null) return { handled: false };
        var targetEarly = tonyGetSegnaOreTarget();
        var stateEarly = targetEarly ? readSegnaOreDomState(targetEarly) : null;
        if (stateEarly && stateEarly.startVal && stateEarly.endVal) {
            return { handled: false };
        }
        if (typeof handlers.clearEarlyTyping === 'function') handlers.clearEarlyTyping();
        if (typeof handlers.appendTyping === 'function') handlers.appendTyping();
        Promise.resolve(resolveOrOpenSegnaOreTarget()).then(function(target) {
            if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
            if (!target) return;
            try {
                if (target.formKind === 'quick-hours' && typeof target.window.gfvFieldWorkspaceGoToHoursSlide === 'function') {
                    target.window.gfvFieldWorkspaceGoToHoursSlide();
                }
            } catch (eSl) { /* ignore */ }
            tonyClearQuickHoursStartEnd(target.window);
            var msg = 'Ho sentito solo la pausa (' + pauseMin + ' min), non gli orari. ' +
                'Dimmi la fascia con «dalle 7 alle 18» oppure «ho iniziato alle 7, finito alle 18».';
            tonyFinishSegnaOreLocalIntercept(ub, msg, handlers);
            tonyDebugLog('[Tony] Segna ore: solo pausa nel messaggio (STT troncato su dalle/alle), nessun inject.');
        }).catch(function() {
            if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
        });
        return { handled: true };
    }

    function tonyLeggiPendingDurataSegnaOre() {
        try {
            var p = window.__tonySegnaOrePendingDurata;
            if (!p || !Number.isFinite(Number(p.ore)) || Number(p.ore) <= 0) return null;
            return {
                ore: Number(p.ore),
                pausaMin: p.pausaMin == null ? null : p.pausaMin,
                at: p.at || 0
            };
        } catch (ePend) {
            return null;
        }
    }

    function tonySalvaPendingDurataSegnaOre(durata) {
        try {
            if (!durata || !Number.isFinite(Number(durata.ore)) || Number(durata.ore) <= 0) {
                window.__tonySegnaOrePendingDurata = null;
                return;
            }
            window.__tonySegnaOrePendingDurata = {
                ore: Number(durata.ore),
                pausaMin: durata.pausaMin == null ? null : durata.pausaMin,
                at: Date.now()
            };
        } catch (eSaveP) { /* ignore */ }
    }

    function tonyCampiDaDurataEInizio(inizioHm, durata) {
        if (!inizioHm || !durata) return null;
        var pauseN = durata.pausaMin == null ? 0 : durata.pausaMin;
        var fine = calcolaFineDaDurata(inizioHm, durata.ore, pauseN);
        if (!fine) return null;
        var fd = { 'ora-inizio': inizioHm, 'ora-fine': fine };
        if (durata.pausaMin != null) fd['ora-pause'] = String(durata.pausaMin);
        return fd;
    }

    function tonyUltimaDomandaChiedeLavoroSegnaOre() {
        try {
            var last = String(window.__tonyLastCfAssistantText || '').trim();
            if (/su quale lavoro/i.test(last)) return true;
        } catch (eLast) { /* ignore */ }
        try {
            var hist = (window.Tony && window.Tony.chatHistory) ? window.Tony.chatHistory : [];
            for (var i = hist.length - 1; i >= 0; i--) {
                var e = hist[i];
                if (!e || e.role !== 'model' || !e.parts || !e.parts.length) continue;
                var t = e.parts[0] && e.parts[0].text ? String(e.parts[0].text) : '';
                return /su quale lavoro/i.test(t);
            }
        } catch (eHist) { /* ignore */ }
        return false;
    }

    /**
     * Risposta al «Su quale lavoro?» con nome o #numero: locale, 0 CF.
     * Con durata in sospeso chiede solo l'inizio.
     * @returns {{ handled: boolean }}
     */
    function tryInterceptSegnaOreSceltaLavoroBeforeCf(text, handlers) {
        handlers = handlers || {};
        if (tonyE2eSaltaMotoreLocaleSegnaOre()) return { handled: false };
        if (!tonyIsCampoLikeWorkspaceForTony()) return { handled: false };
        var ub = String(text || '').trim();
        if (!ub || isTonySaveConfirmText(ub)) return { handled: false };
        if (eRichiestaOreNuova(ub)) return { handled: false };
        if (tonyUserMessageSuggestsSegnaOre(ub)) return { handled: false };
        if (tonyMatchSegnaOraTimeRangeFromBlob(ub)) return { handled: false };
        if (!tonyIsActiveSegnaOraInterview() && !tonySegnaOraLocalInterviewRecent()) return { handled: false };
        if (!tonyUltimaDomandaChiedeLavoroSegnaOre()) return { handled: false };

        var candidati = null;
        try {
            if (Array.isArray(window.__tonySegnaOreCandidatiAttesi) && window.__tonySegnaOreCandidatiAttesi.length) {
                candidati = window.__tonySegnaOreCandidatiAttesi;
            }
        } catch (eC) { candidati = null; }
        var lista = candidati && candidati.length ? candidati : tonyElencoLavoriPerMatchOra();
        var esito = risolviLavoroDaTesto(ub, lista, { oggiIso: tonyOggiIsoLocale() });
        if (esito.stato !== 'unico' || !esito.lavoro || !esito.lavoro.id) return { handled: false };

        if (typeof handlers.clearEarlyTyping === 'function') handlers.clearEarlyTyping();
        if (typeof handlers.appendTyping === 'function') handlers.appendTyping();
        var lavoroId = String(esito.lavoro.id);
        try { window.__tonySegnaOreLavoroSceltoUtente = lavoroId; } catch (eSc) { /* ignore */ }
        try { window.__tonySegnaOreCandidatiAttesi = null; } catch (eClrC) { /* ignore */ }

        var apri = Promise.resolve();
        if (typeof window.openSegnaOraModal === 'function') {
            try { window.__tonySegnaOreModalApertoDaTony = true; } catch (eFlagS) { /* ignore */ }
            apri = Promise.resolve(window.openSegnaOraModal(lavoroId));
        }
        apri.then(function() {
            return resolveOrOpenSegnaOreTarget();
        }).then(function(target) {
            if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
            if (!target) return;
            try {
                if (target.formKind === 'quick-hours' && typeof target.window.gfvFieldWorkspaceGoToHoursSlide === 'function') {
                    target.window.gfvFieldWorkspaceGoToHoursSlide();
                }
            } catch (eSlS) { /* ignore */ }
            tonyMarkSegnaOraLocalInterview();
            var fdLav = { 'ora-lavoro': lavoroId };
            return Promise.resolve(tonyInjectSegnaOreFields(fdLav, target.window)).then(function() {
                var pending = tonyLeggiPendingDurataSegnaOre();
                var msg;
                if (pending) {
                    msg = 'A che ora hai iniziato?';
                } else {
                    msg = 'Ok, lavoro impostato. A che ora hai iniziato?';
                }
                tonyFinishSegnaOreLocalIntercept(ub, msg, handlers);
                tonyDebugLog('[Tony] Segna ore: scelta lavoro dopo ambiguo (locale, senza tonyAsk).');
            });
        }).catch(function() {
            if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
        });
        return { handled: true };
    }

    /**
     * «N ore» / «ho lavorato 2 ore»: memorizza durata, chiede l'inizio, calcola la fine.
     * @returns {{ handled: boolean }}
     */
    function tryInterceptSegnaOreDurationBeforeCf(text, handlers) {
        handlers = handlers || {};
        if (!tonyIsCampoLikeWorkspaceForTony()) return { handled: false };
        var ub = String(text || '').trim();
        if (!ub || isTonySaveConfirmText(ub)) return { handled: false };
        if (tonyMatchSegnaOraTimeRangeFromBlob(ub)) return { handled: false };
        var durata = estraiDurataOreSegnaOre(ub);
        if (!durata) return { handled: false };
        if (!tonyIsActiveSegnaOraInterview() && !tonyUserMessageSuggestsSegnaOre(ub) && !tonySegnaOraLocalInterviewRecent()) {
            return { handled: false };
        }
        tonyMarkSegnaOraLocalInterview();
        var target = tonyGetSegnaOreTarget();
        if (!target) return { handled: false };
        var state = readSegnaOreDomState(target);
        if (!state) return { handled: false };
        if (state.startVal && state.endVal) return { handled: false };

        tonySalvaPendingDurataSegnaOre(durata);
        var label = etichettaDurataOreSegnaOre(durata.ore) || (String(durata.ore) + ' ore');

        if (state.startVal && !state.endVal) {
            var fdFromStart = tonyCampiDaDurataEInizio(state.startVal, durata);
            if (!fdFromStart) return { handled: false };
            if (typeof handlers.clearEarlyTyping === 'function') handlers.clearEarlyTyping();
            if (typeof handlers.appendTyping === 'function') handlers.appendTyping();
            Promise.resolve(tonyInjectSegnaOreFields(fdFromStart, target.window)).then(function(ok) {
                if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
                if (!ok) return;
                try { window.__tonySegnaOrePendingDurata = null; } catch (eClr) { /* ignore */ }
                if (durata.pausaMin != null) {
                    try { window.__tonyQuickHoursPauseAckAt = Date.now(); } catch (eAckD) { /* ignore */ }
                }
                var stateAfter = readSegnaOreDomState(target);
                Promise.resolve(tonyMessaggioSegnaOre(target, stateAfter || {}, {
                    pauseAcknowledged: durata.pausaMin != null
                })).then(function(msg) {
                    tonyFinishSegnaOreLocalIntercept(ub, msg, handlers);
                    tonyDebugLog('[Tony] Segna ore: fine da durata su inizio già nel form.');
                });
            }).catch(function() {
                if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
            });
            return { handled: true };
        }

        var msgAsk = 'Ho capito ' + label + '. A che ora hai iniziato?';
        if (typeof handlers.clearEarlyTyping === 'function') handlers.clearEarlyTyping();
        if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
        tonyFinishSegnaOreLocalIntercept(ub, msgAsk, handlers);
        tonyDebugLog('[Tony] Segna ore: durata ricevuta, chiedo inizio.');
        return { handled: true };
    }

    /**
     * Un solo orario per messaggio (es. «alle 7» poi «alle 18»): inject locale campo per campo, 0 CF.
     * Con durata in sospeso, l'inizio calcola anche la fine.
     * @returns {{ handled: boolean }}
     */
    function tryInterceptSegnaOreSingleTimeBeforeCf(text, handlers) {
        handlers = handlers || {};
        if (!tonyIsCampoLikeWorkspaceForTony()) return { handled: false };
        var ub = String(text || '').trim();
        if (!ub || isTonySaveConfirmText(ub)) return { handled: false };
        if (tonyMatchSegnaOraTimeRangeFromBlob(ub)) return { handled: false };
        if (!tonyIsActiveSegnaOraInterview()) return { handled: false };
        tonyMarkSegnaOraLocalInterview();
        var target = tonyGetSegnaOreTarget();
        if (!target) return { handled: false };
        var state = readSegnaOreDomState(target);
        if (!state) return { handled: false };
        var single = tonyMatchSegnaOraSingleTimeForQuickHoursForm(ub, {
            hasStart: !!state.startVal,
            hasEnd: !!state.endVal,
        });
        if (!single) return { handled: false };
        var kind = single[3] || 'unknown';
        var time = tonyPadQuickHoursTime(single[1] + ':' + (single[2] || '00'));
        if (!time) return { handled: false };
        var pendingDurata = tonyLeggiPendingDurataSegnaOre();
        var fd = {};
        var appliedDurata = false;
        if (pendingDurata && (!state.startVal || kind === 'start') && kind !== 'end') {
            var fdDur = tonyCampiDaDurataEInizio(time, pendingDurata);
            if (fdDur) {
                fd = fdDur;
                appliedDurata = true;
            }
        }
        if (!appliedDurata) {
            if (kind === 'end' || (state.startVal && !state.endVal)) {
                fd['ora-fine'] = time;
            } else if (!state.startVal || kind === 'start') {
                fd['ora-inizio'] = time;
            } else {
                fd['ora-fine'] = time;
            }
        }
        if (typeof handlers.clearEarlyTyping === 'function') handlers.clearEarlyTyping();
        if (typeof handlers.appendTyping === 'function') handlers.appendTyping();
        Promise.resolve(tonyInjectSegnaOreFields(fd, target.window)).then(function(ok) {
            if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
            if (!ok) return;
            if (appliedDurata) {
                try { window.__tonySegnaOrePendingDurata = null; } catch (eClr2) { /* ignore */ }
                if (pendingDurata && pendingDurata.pausaMin != null) {
                    try { window.__tonyQuickHoursPauseAckAt = Date.now(); } catch (eAckS) { /* ignore */ }
                }
            }
            var stateAfter = readSegnaOreDomState(target);
            Promise.resolve(tonyMessaggioSegnaOre(target, stateAfter || {}, {
                pauseAcknowledged: appliedDurata && pendingDurata && pendingDurata.pausaMin != null
            })).then(function(msg) {
                tonyFinishSegnaOreLocalIntercept(ub, msg, handlers);
                tonyDebugLog('[Tony] Segna ore: inject locale singolo orario' + (appliedDurata ? ' + durata' : '') + ' (senza tonyAsk).');
            });
        }).catch(function() {
            if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
        });
        return { handled: true };
    }

    /**
     * Risposta solo minuti pausa (es. «60») con orari già nel form: inject pausa + domanda salva, 0 CF.
     * @returns {{ handled: boolean }}
     */
    function tryInterceptSegnaOrePauseBeforeCf(text, handlers) {
        handlers = handlers || {};
        if (!tonyIsCampoLikeWorkspaceForTony()) return { handled: false };
        var ub = String(text || '').trim();
        if (!ub || isTonySaveConfirmText(ub)) return { handled: false };
        if (tonyMatchSegnaOraTimeRangeFromBlob(ub)) {
            return tryInterceptSegnaOreTurnBeforeCf(text, handlers);
        }
        var pauseMin = tonyExtractPauseMinutesFromUserBlob(ub);
        if (pauseMin == null) return { handled: false };
        var target = tonyGetSegnaOreTarget();
        if (!target) return { handled: false };
        var state = readSegnaOreDomState(target);
        if (!state || !state.startVal || !state.endVal) return { handled: false };
        if (typeof handlers.clearEarlyTyping === 'function') handlers.clearEarlyTyping();
        if (typeof handlers.appendTyping === 'function') handlers.appendTyping();
        var fdPause = { 'ora-pause': String(pauseMin) };
        Promise.resolve(tonyInjectSegnaOreFields(fdPause, target.window)).then(function(ok) {
            if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
            if (!ok) return;
            try { window.__tonyQuickHoursPauseAckAt = Date.now(); } catch (eAck) { /* ignore */ }
            var stateAfter = readSegnaOreDomState(target);
            Promise.resolve(tonyMessaggioSegnaOre(target, stateAfter || {}, { pauseAcknowledged: true })).then(function(msg) {
                tonyFinishSegnaOreLocalIntercept(ub, msg, handlers);
                tonyDebugLog('[Tony] Segna ore: inject pausa locale (senza tonyAsk).');
            });
        }).catch(function() {
            if (typeof handlers.removeTyping === 'function') handlers.removeTyping();
        });
        return { handled: true };
    }

    /** Ultimo messaggio utente chiede esplicitamente di salvare / confermare (no solo orari, pausa o «note:»). */
    function tonyLastUserMessageExplicitSegnaOraSubmitIntent() {
        try {
            var lastU = tonyGetLastUserMessage();
            if (!lastU) return false;
            if (/^\s*\d{1,3}\s*$/.test(lastU)) return false;
            if (/^\s*(note|nota|annotazioni?)\s*[:\.]/i.test(lastU)) return false;
            if (/dalle\s+\d|^(ho\s+)?iniziat/i.test(lastU) && lastU.length < 140 && !/\b(salva|s[iì1]\b|ok\b|confermo|procedi)\b/i.test(lastU)) return false;
            if (/^\s*s[iì1]\s*[!.,]*\s*$/i.test(lastU)) return true;
            if (/^\s*(ok|va\s*bene)\s*[!.,]*\s*$/i.test(lastU)) return true;
            if (/\bsalva\b/i.test(lastU)) return true;
            if (/\b(confermo|procedi|conferma)\b/i.test(lastU)) return true;
            return false;
        } catch (eLu) { return false; }
    }

    /** blob deve essere solo messaggi utente per confronto affidabile con #ora-break. */
    function tonyQuickHoursPauseInjectNeeded(blob, doc) {
        if (!doc) return false;
        var brEl = doc.getElementById('ora-break');
        var cur = 0;
        if (brEl && String(brEl.value || '').trim() !== '') {
            var bp = parseInt(String(brEl.value).trim(), 10);
            cur = Number.isFinite(bp) ? bp : 0;
        }
        var fromBlob = tonyExtractPauseMinutesFromUserBlob(blob);
        if (fromBlob == null) return false;
        return String(fromBlob) !== String(cur);
    }

    function tonyLocalDateToIsoYmd(d) {
        if (!d || typeof d.getFullYear !== 'function') return null;
        function p(n) { return (n < 10 ? '0' : '') + n; }
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }

    /**
     * Involucro: solo il testo passato, mai i turni precedenti uniti.
     * @returns {string|null}
     */
    function tonyGuessOraDataIsoFromBlob(blob) {
        var r = risolviDataSegnaOre({
            testoNuovo: String(blob || ''),
            turniPrecedenti: [],
            oggiIso: tonyOggiIsoLocale(),
            inAttesaDi: null
        });
        if (!r || r.fonte !== 'esplicita') return null;
        return r.iso || null;
    }

    function tonyInAttesaSegnaOre() {
        var riep = null;
        var data = '';
        var interview = false;
        var saveAsk = false;
        var pauseAsk = false;
        try { riep = window.__tonySegnaOreRiepilogo; } catch (eR) { riep = null; }
        try { data = String((riep && riep.data) || window.__tonySegnaOreDataRichiesta || ''); } catch (eD) { data = ''; }
        try {
            interview = !!(window.__tonySegnaOraLocalInterviewAt &&
                (Date.now() - window.__tonySegnaOraLocalInterviewAt) < TONY_SEGNA_ORE_LOCAL_INTERVIEW_MS);
        } catch (eI) { interview = false; }
        try {
            saveAsk = !!(window.__tonyQuickHoursCfAskedSaveAt &&
                (Date.now() - window.__tonyQuickHoursCfAskedSaveAt) < TONY_SEGNA_ORE_LOCAL_INTERVIEW_MS);
        } catch (eS) { saveAsk = false; }
        try {
            pauseAsk = !!(window.__tonyQuickHoursCfAskedPauseAt &&
                (Date.now() - window.__tonyQuickHoursCfAskedPauseAt) < TONY_SEGNA_ORE_LOCAL_INTERVIEW_MS);
        } catch (eP) { pauseAsk = false; }
        if (!(riep || interview || saveAsk || pauseAsk)) return null;
        return { dataIso: data, tipo: riep ? 'salva' : (pauseAsk ? 'pausa' : 'intervista') };
    }

    function tonyMemorizzaDataRichiesta(risolta) {
        if (!risolta || !risolta.iso) return;
        try {
            if (risolta.fonte === 'continua' && window.__tonySegnaOreDataRichiesta) return;
            window.__tonySegnaOreDataRichiesta = risolta.iso;
        } catch (eMemD) { /* ignore */ }
    }

    function tonyDataDelTurnoCorrente(testo) {
        var testoNuovo = testo != null ? String(testo) : '';
        if (!testoNuovo) testoNuovo = String(tonyGetLastUserMessage() || '');
        var precedenti = [];
        try {
            var tutti = tonyGetSegnaOraUserTurnTexts(6, null);
            if (tutti.length && tutti[tutti.length - 1] === testoNuovo) precedenti = tutti.slice(0, -1);
            else precedenti = tutti;
        } catch (eTurni) { precedenti = []; }
        return risolviDataSegnaOre({
            testoNuovo: testoNuovo,
            turniPrecedenti: precedenti,
            oggiIso: tonyOggiIsoLocale(),
            inAttesaDi: tonyInAttesaSegnaOre()
        });
    }

    function tonyApplicaDataNelTarget(target, risolta) {
        if (!target || !target.doc || !risolta || !risolta.iso) return;
        tonyMemorizzaDataRichiesta(risolta);
        var ids = getSegnaOreDomFieldIds(target.formKind);
        var el = target.doc.getElementById(ids.data);
        if (!el) return;
        el.value = risolta.iso;
        if (el.max && risolta.iso > el.max) el.max = tonyOggiIsoLocale();
        try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (eIn) { /* ignore */ }
        try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (eCh) { /* ignore */ }
    }

    /**
     * Annulla, chiusura e cambio pagina: il «sì» non salva più.
     * La proposta di orario libero resta: la sovrapposizione chiude il form e chiede conferma su un'altra fascia.
     */
    function tonyAzzeraSegnaOreInAttesa(motivo) {
        try {
            if (window.__tonySegnaOreRiepilogo) {
                window.__tonySegnaOreUltimoRiepilogo = window.__tonySegnaOreRiepilogo;
            }
            window.__tonySegnaOreRiepilogo = null;
            window.__tonyQuickHoursCfAskedSaveAt = 0;
            window.__tonySegnaOraLocalInterviewAt = 0;
            window.__tonyQuickHoursPauseAckAt = 0;
            window.__tonyQuickHoursCfAskedPauseAt = 0;
            window.__tonySegnaOreDataRichiesta = '';
            window.__tonySegnaOrePendingDurata = null;
            window.__tonySegnaOreCandidatiAttesi = null;
            window.__tonySegnaOreAnnullaMotivo = motivo || '';
        } catch (eAz) { /* ignore */ }
    }

    try {
        window.__tonySegnaOreAnnulla = tonyAzzeraSegnaOreInAttesa;
        window.addEventListener('pagehide', function () {
            // La conferma in attesa non si ripristina dopo un cambio pagina: vive solo in memoria.
            // La chat può tornare da sessionStorage, ma senza riepilogo una domanda «Vuoi salvare?» è scaduta.
            tonyAzzeraSegnaOreInAttesa('pagehide');
        });
    } catch (eHookAnn) { /* ignore */ }

    /** Pagina o contesto tabella tipici di operaio/caposquadra sul workspace mobile. */
    function tonyIsCampoLikeWorkspaceForTony() {
        try {
            if (window.__GFV_TONY_E2E_CAMPO_LIKE === false) return false;
            if (getTonyFieldProfileFromContext()) return true;
            var pg = window.Tony && window.Tony.context && window.Tony.context.page;
            var ctd = pg && pg.currentTableData;
            if (ctd && (ctd.pageType === 'field_workspace' || ctd.pageType === 'lavori_caposquadra' || ctd.pageType === 'segnatura_ore')) return true;
            var path = (window.location.pathname || '').toLowerCase();
            if (path.indexOf('field-workspace-standalone') >= 0) return true;
            if (path.indexOf('lavori-caposquadra-standalone') >= 0) return true;
            if (path.indexOf('segnatura-ore-standalone') >= 0) return true;
            if (window.currentTableData && (window.currentTableData.pageType === 'field_workspace' || window.currentTableData.pageType === 'lavori_caposquadra' || window.currentTableData.pageType === 'segnatura_ore')) return true;
            if (window.parent && window.parent !== window) {
                var pp = (window.parent.location.pathname || '').toLowerCase();
                if (pp.indexOf('field-workspace-standalone') >= 0) return true;
                if (pp.indexOf('lavori-caposquadra-standalone') >= 0) return true;
                if (pp.indexOf('segnatura-ore-standalone') >= 0) return true;
                try {
                    if (window.parent.currentTableData && (window.parent.currentTableData.pageType === 'field_workspace' || window.parent.currentTableData.pageType === 'lavori_caposquadra' || window.parent.currentTableData.pageType === 'segnatura_ore')) return true;
                } catch (eP) { /* ignore */ }
            }
        } catch (e) { /* ignore */ }
        return false;
    }

    function tonyUserMessageSuggestsSegnaOre(userBlob) {
        if (!userBlob || typeof userBlob !== 'string') return false;
        if (/segn\w*\s+le\s+ore|registr\w*\s+le\s+ore|ore\s+di\s+(ieri|oggi)|segnatura\s+ore|segna\s+ore/i.test(userBlob)) return true;
        // «segna 2 ore», «segnami due ore», «ho lavorato 2 ore» anche senza intervista aperta
        if (/\bsegn\w*\s+(?:\d+(?:[.,]\d+)?|un|una|uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|undici|dodici)\s+ore\b/i.test(userBlob)) return true;
        if (/\bho\s+lavorato\s+(?:\d+(?:[.,]\d+)?|un|una|uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|undici|dodici)\s+ore\b/i.test(userBlob)) return true;
        var u = userBlob.toLowerCase();
        if (/\bdalle\s+\d{1,2}\b/.test(u) && /\balle\s+\d{1,2}\b/.test(u)) return true;
        if (/\b(?:fino|finito|finisco|fine)\s+alle\s+\d{1,2}\b/.test(u) && /\bsegn\w*/i.test(u)) return true;
        if (/\b(ore|orari)\b/.test(u) && /\b(lavoro|lavorato|turno|ieri|oggi|pausa|inizio|fine)\b/.test(u)) return true;
        if (/\b(ho\s+lavorato|ho\s+iniziat|iniziat\w*\s+alle\s+\d|ore\s+lavorate|finito\s+il\s+turno|inizio\s+turno|registr\w*\s+il\s+tempo)\b/.test(u)) return true;
        if (tonyMatchSegnaOraTimeRangeFromBlob(userBlob)) return true;
        return false;
    }

    var TONY_SEGNA_ORE_ASK_FALLBACK = SEGNA_ORE_ASK_FALLBACK;

    /** Fallback RAM quando Tracking Prevention blocca sessionStorage. */
    function tonyGetLastUserMessage() {
        try {
            if (typeof sessionStorage !== 'undefined') {
                var stored = sessionStorage.getItem('tony_last_user_message');
                if (stored && String(stored).trim()) return String(stored).trim();
            }
        } catch (_) { /* ignore */ }
        try {
            if (typeof window !== 'undefined' && window.__tonyLastUserMessage) {
                return String(window.__tonyLastUserMessage).trim();
            }
        } catch (_) { /* ignore */ }
        return '';
    }

    function tonySetLastUserMessage(text) {
        var t = String(text || '').trim();
        if (!t) return;
        try {
            if (typeof window !== 'undefined') window.__tonyLastUserMessage = t;
        } catch (_) { /* ignore */ }
        try {
            if (typeof sessionStorage !== 'undefined') sessionStorage.setItem('tony_last_user_message', t);
        } catch (_) { /* ignore */ }
    }

    function tonyDateIsoInItaliano(testo) {
        return String(testo || '').replace(/\b(\d{4}-\d{2}-\d{2})\b/g, function(iso) {
            var it = formattaDataItaliana(iso);
            return it || iso;
        });
    }

    function tonyPaginaSegnaturaOre() {
        try {
            var path = (window.location.pathname || '').toLowerCase();
            if (path.indexOf('segnatura-ore') >= 0) return true;
            var pg = window.Tony && window.Tony.context && window.Tony.context.page;
            var ctd = (pg && pg.currentTableData) || window.currentTableData;
            if (ctd && ctd.pageType === 'segnatura_ore') return true;
            if (window.parent && window.parent !== window) {
                var pp = (window.parent.location.pathname || '').toLowerCase();
                if (pp.indexOf('segnatura-ore') >= 0) return true;
                if (window.parent.currentTableData && window.parent.currentTableData.pageType === 'segnatura_ore') return true;
            }
        } catch (ePag) { /* ignore */ }
        return false;
    }

    /** Form Segna ore presente, oppure pagina segnatura: non dipende solo dal profilo campo. */
    function tonyGuardiaRiepilogoSegnaOreAttiva() {
        if (resolveSegnaOreTargetWindow()) return true;
        if (tonyPaginaSegnaturaOre()) return true;
        return false;
    }

    /**
     * Unica uscita di «Tutto pronto» / «Vuoi salvare»: chat, voce, streaming e motore locale passano di qui.
     * Lavoro non risolto (sospeso/ambiguo/nominato) prima dello slot-filling DOM.
     * Senza orari nel DOM, con lavoro unico/scelto, non chiede di salvare.
     */
    function tonyTestoUscitaSegnaOre(testo) {
        var t = String(testo || '');
        var haUscita = /tutto\s+pronto|vuoi\s+salvare/i.test(t);
        if (!haUscita) return t;
        if (!tonyGuardiaRiepilogoSegnaOreAttiva()) return t;
        var targetUscita = null;
        try { targetUscita = tonyGetSegnaOreTarget() || resolveSegnaOreTargetWindow(); } catch (eTgU) { targetUscita = null; }
        var stateUscita = targetUscita ? readSegnaOreDomState(targetUscita) : null;
        var ub = '';
        try { ub = tonyBuildSegnaOraUserBlobLastNUserTurns(6); } catch (eUb) { ub = ''; }
        var ultimoUscita = '';
        try { ultimoUscita = String(tonyGetLastUserMessage() || ''); } catch (eUlt) { ultimoUscita = ''; }
        if (ultimoUscita && eRichiestaOreNuova(ultimoUscita)) ub = ultimoUscita;
        var dec = null;
        try { dec = tonyDecidiLavoroSegnaOre(ub); } catch (eDec) { dec = null; }
        var esito = dec && dec.esito ? dec.esito : null;
        var domanda = (dec && dec.domanda) || messaggioSceltaLavoroOre(esito) || 'Su quale lavoro segno le ore?';
        var decisioneUscita = decidiUscitaSegnaOre({
            testo: t,
            state: stateUscita,
            stato: dec && dec.stato,
            esito: esito,
            domanda: domanda
        });
        if (decisioneUscita.azione === 'passa' || decisioneUscita.azione === 'domanda-lavoro') {
            return decisioneUscita.testo;
        }
        if (decisioneUscita.azione === 'mancano-campi') {
            var optsMiss = { oggiIso: tonyOggiIsoLocale(), requireLavoro: !!(stateUscita && stateUscita.lavoroVal) };
            try {
                Object.assign(optsMiss, tonyOpzioniRiepilogoSegnaOre(targetUscita, stateUscita, ub));
            } catch (eOptsM) { /* ignore */ }
            return buildSegnaOreMissingFieldsMessage(stateUscita, optsMiss);
        }
        var nome = '';
        if (dec && dec.stato === 'unico' && dec.lavoro) {
            nome = nomeLavoroVisibile(dec.lavoro) || '';
            if (!nome && dec.lavoro.id) {
                var detNome = tonyDettaglioLavoroSegnaOre(dec.lavoro.id);
                nome = detNome ? nomeLavoroVisibile(detNome) : '';
            }
        }
        if (dec && dec.stato === 'unico' && nome && testoRiepilogoHaLavoro(t, nome)) {
            esito = { stato: 'unico', lavoro: dec.lavoro };
        }
        var dataUscita = tonyDataDelTurnoCorrente(ultimoUscita);
        var dataLabel = '';
        var startValUscita = stateUscita && stateUscita.startVal ? stateUscita.startVal : '';
        var endValUscita = stateUscita && stateUscita.endVal ? stateUscita.endVal : '';
        try {
            var targetData = targetUscita || resolveSegnaOreTargetWindow();
            var stateData = targetData ? readSegnaOreDomState(targetData) : null;
            var isoLabel = (stateData && stateData.dateVal) || (dataUscita && dataUscita.iso) || '';
            dataLabel = etichettaDataRiepilogoOre(isoLabel, tonyOggiIsoLocale());
            if (stateData) {
                startValUscita = stateData.startVal || startValUscita;
                endValUscita = stateData.endVal || endValUscita;
            }
        } catch (eDataLbl) { dataLabel = ''; }
        if (nome && dataLabel) t = inserisciDataNelRiepilogo(t, dataLabel);
        var filtro = riepilogoSegnaOreAmmesso({
            esito: esito,
            nomeLavoro: nome,
            testo: t,
            domanda: domanda,
            dataTesto: dataLabel,
            oggiIso: tonyOggiIsoLocale(),
            startVal: startValUscita,
            endVal: endValUscita
        });
        return filtro.testo;
    }

    function tonyCorreggiTestoTuttoPronto(testo) {
        return tonyTestoUscitaSegnaOre(testo);
    }

    function tonyEnsureSegnaOraAssistantVisible(text) {
        var t = String(text || '').trim();
        if (t) return t;
        if (!tonyIsCampoLikeWorkspaceForTony()) return '';
        var ub = String(tonyBuildSegnaOraUserBlobLastNUserTurns(6) || '').trim();
        if (!tonyUserMessageSuggestsSegnaOre(ub)) return '';
        return TONY_SEGNA_ORE_ASK_FALLBACK;
    }

    function tonyStripRedundantSegnaOraOpener(speech) {
        var s = String(speech || '').trim();
        if (!s) return '';
        if (/apri(re)?\s+(la\s+)?pagin|vai\s+alla\s+segnatur|vado\s+alla\s+pagin|inserisc(i|ite)\s+.{0,40}dati|compila(re)?\s+(il\s+)?form\s+a\s+mano|porto\s+.{0,30}segnatur|ok,?\s*apri\s+la\s+pagin/i.test(s)) {
            return '';
        }
        var out = s.replace(/\b(?:ok\.?\s*,?\s*)?(?:certo\.?\s*,?\s*)?(?:vuoi\s+(?:segnare|registrare)\s+le\s+ore(?:\s+per\s+oggi)?\??)\s*/gi, ' ').trim();
        out = out.replace(/^ok\.?\s*,?\s*vuoi\b[^.?!]*[.?!]?\s*/i, '').trim();
        if (/^ok\.?!?$/i.test(out) || /^va\s*bene\.?!?$/i.test(out) || /^certo\.?!?$/i.test(out)) return '';
        if (/cambio\s+(la\s+)?data\b/i.test(out) && !/\b(orario|dalle\s+\d|alle\s+\d|inizio|fine)\b/i.test(out)) return '';
        return out;
    }

    /**
     * Su workspace campo: evita il primo bubble fuorviante («apri la pagina…») quando il client esegue già INJECT / navigazione.
     */
    function tonySanitizeFieldWorkspaceSegnaOraAssistantText(userMsg, cmd, speech) {
        if (!tonyIsCampoLikeWorkspaceForTony()) return speech;
        var segnaOreBlob = String(tonyBuildSegnaOraUserBlobLastNUserTurns(6, userMsg || '') || '').trim();
        if (!tonyUserMessageSuggestsSegnaOre(segnaOreBlob)) return speech;
        var qhGuard = tonyResolveQuickHoursWindow();
        if (qhGuard) {
            var stG = qhGuard.document.getElementById('ora-start');
            var enG = qhGuard.document.getElementById('ora-end');
            var domTimesOk = stG && enG && String(stG.value || '').trim() && String(enG.value || '').trim();
            var rangeOk = !!tonyMatchSegnaOraTimeRangeFromBlob(segnaOreBlob);
            var sG = String(speech || '');
            var claimsSaved = /ore\s+segnate\b|salvat[ao]\b|registrat[ei]\s+.{0,20}ore|perfetto\s*[,.]?\s*(tutto|ore)|tutto\s+chiaro\s*[.!]*\s*perfetto|perfetto\s*[,.]?\s*tutto\s+chiaro|(?:^|[.!?\s])segna(?:te|to)\s+le\s+ore\b/i.test(sG);
            if (claimsSaved && (!rangeOk || !domTimesOk)) {
                if (!rangeOk) {
                    return 'Indica fascia oraria e pausa (es. «dalle 7 alle 18» o «iniziato alle 7 e finito alle 18»), così compilo il form.';
                }
                return 'Ok, imposto gli orari nel form. Poi ti chiedo la pausa e la conferma per salvare.';
            }
        }
        var ct = cmd && cmd.type ? String(cmd.type).toUpperCase() : '';
        var isOraFlow = false;
        if (ct === 'INJECT_FORM_DATA') {
            var fid = cmd.formId || '';
            if (fid === 'field-workspace-ore-form' || fid === 'ora-form') isOraFlow = true;
        }
        if (ct === 'APRI_PAGINA' || ct === 'APRI_MODULO') {
            var tgt = (cmd.params && cmd.params.target) || cmd.target || cmd.modulo || '';
            var ts = String(tgt).toLowerCase();
            if (ts.indexOf('segnatura') >= 0 || ts.indexOf('segnare') >= 0 || ts.indexOf('workspace') >= 0 || ts.indexOf('campo') >= 0) isOraFlow = true;
        }
        if (ct === 'SALVA' || ct === 'SAVE') isOraFlow = true;
        if (ct === 'SUBMIT_FORM' || ct === 'QUICK_SAVE') {
            var sid = String((cmd && (cmd.formId || cmd.id)) || '').toLowerCase();
            if (sid === 'quick-hours-form' || sid === 'field-workspace-ore-form' || ct === 'QUICK_SAVE') isOraFlow = true;
        }
        if (ct === 'OPEN_MODAL') {
            var oid = String(cmd.id || cmd.target || '').toLowerCase();
            if (oid.indexOf('ora') >= 0) isOraFlow = true;
        }
        if (!isOraFlow) return speech;
        var s = (speech || '').trim();
        if (!s) return s;
        var cleaned = tonyStripRedundantSegnaOraOpener(s);
        if (cleaned) return cleaned;
        if (/[?]/.test(s) || /\b(a che ora|quanti minuti|orari|pausa|iniziato|finito)\b/i.test(s)) return s;
        return TONY_SEGNA_ORE_ASK_FALLBACK;
    }

    /**
     * La CF profilo campo può emettere «non ho accesso» anche su segnatura ore lecita; evita contrasto con recovery/proattivo.
     */
    function tonyReplaceFieldSegnaOreSpuriousRefusal(finalSpeech, turnUserText) {
        try {
            if (!tonyIsCampoLikeWorkspaceForTony()) return finalSpeech;
            var ub = String(tonyBuildSegnaOraUserBlobLastNUserTurns(6, turnUserText || '') || '').trim();
            if (!tonyUserMessageSuggestsSegnaOre(ub)) return finalSpeech;
            var s = String(finalSpeech || '').trim();
            if (!/non ho accesso|chiedi al manager|chiedi al titolare|dal tuo account/i.test(s)) return finalSpeech;
            if (tonyMatchSegnaOraTimeRangeFromBlob(ub)) return '';
            return 'Ok. A che ora hai iniziato e finito? (es. dalle 7 alle 18)';
        } catch (eR) {
            return finalSpeech;
        }
    }

    /**
     * Se la CF chiede orari/pausa ma #quick-hours-form ha già inizio, fine e pausa valorizzati, sostituisci con conferma breve
     * (evita doppi bubble rispetto alla recovery che compila subito dopo).
     */
    function tonySanitizeQuickHoursSpeechVsFormDom(speech, turnUserText) {
        try {
            if (!speech || !tonyIsCampoLikeWorkspaceForTony()) return speech;
            var qhWin = tonyResolveQuickHoursWindow();
            if (!qhWin || !qhWin.document) return speech;
            var doc = qhWin.document;
            var st = doc.getElementById('ora-start');
            var en = doc.getElementById('ora-end');
            var brEl = doc.getElementById('ora-break');
            var hasTimes = st && en && String(st.value || '').trim() && String(en.value || '').trim();
            if (!hasTimes) return speech;
            var brNum = 0;
            if (brEl && String(brEl.value || '').trim() !== '') {
                var bp = parseInt(String(brEl.value).trim(), 10);
                brNum = Number.isFinite(bp) ? bp : 0;
            }
            var ub = tonyBuildSegnaOraUserBlobLastNUserTurns(6, turnUserText || '');
            var pauseOk = brNum > 0 || tonyQuickHoursUserAcknowledgedPause(ub);
            if (!pauseOk) return speech;
            var s = String(speech || '').trim();
            if (!s) return speech;
            var soundsLikeNeedData =
                /a che ora (hai )?inizi|iniziato e finito|quanti minuti (di )?pausa|minuti di pausa|non posso salvare finché|finché non mi dai|orari?\b[\s\S]{0,40}\bpausa/i.test(s);
            if (!soundsLikeNeedData) return speech;
            return 'Ho impostato data, orari e pausa nel form. Controlla e premi «Salva ore lavorate» se va bene.';
        } catch (eS) {
            return speech;
        }
    }

    /**
     * Se la CF risponde solo a parole (nessun INJECT) ma il blob utente ha fascia/pausa: compila #quick-hours-form prima del messaggio in chat.
     * @returns {Promise<boolean>} true se inject eseguito con successo
     */
    function tonyQuickHoursRecoveryAfterCfReply(commandToExecute, userMessagePlain) {
        return new Promise(function(resolve) {
            try {
                var qhWin = tonyResolveQuickHoursWindow();
                if (!qhWin) {
                    resolve(false);
                    return;
                }
                var doc = qhWin.document;
                var st = doc.getElementById('ora-start');
                var en = doc.getElementById('ora-end');
                var recentUb = tonyBuildSegnaOraUserBlobLastNUserTurns(6, userMessagePlain || '');
                var curMsg = String(userMessagePlain || '').trim();
                if (tonyIsCampoLikeWorkspaceForTony()) {
                    var curRange = !!tonyMatchSegnaOraTimeRangeFromBlob(curMsg);
                    var curPause = /^\s*(\d{1,3})\s*$/.test(curMsg) ||
                        (tonyExtractPauseMinutesFromUserBlob(curMsg) != null && !curRange);
                    if (!curRange && !curPause) {
                        resolve(false);
                        return;
                    }
                }
                var hasTimeRange = !!tonyMatchSegnaOraTimeRangeFromBlob(curMsg) ||
                    !!tonyMatchSegnaOraTimeRangeFromBlob(recentUb);
                if (st && en && String(st.value || '').trim() && String(en.value || '').trim()) {
                    if (!tonyQuickHoursPauseInjectNeeded(recentUb, doc)) {
                        resolve(false);
                        return;
                    }
                } else if (!hasTimeRange) {
                    resolve(false);
                    return;
                }
                var fieldLike = false;
                try {
                    if (window.currentTableData && window.currentTableData.pageType === 'field_workspace') fieldLike = true;
                    if (!fieldLike && window.parent && window.parent !== window && window.parent.currentTableData && window.parent.currentTableData.pageType === 'field_workspace') fieldLike = true;
                } catch (e0) { /* ignore */ }
                var pathL = (window.location.pathname || '').toLowerCase();
                if (!fieldLike && pathL.indexOf('field-workspace-standalone') >= 0) fieldLike = true;
                try {
                    if (!fieldLike && window.parent && window.parent !== window && String(window.parent.location.pathname || '').toLowerCase().indexOf('field-workspace-standalone') >= 0) fieldLike = true;
                } catch (e0b) { /* ignore */ }
                if (!fieldLike && qhWin && tonyIsCampoLikeWorkspaceForTony()) fieldLike = true;
                if (!fieldLike) {
                    resolve(false);
                    return;
                }
                var ctype = commandToExecute && commandToExecute.type ? String(commandToExecute.type).toUpperCase() : '';
                if (ctype === 'INJECT' || ctype === 'INJECT_FORM_DATA') {
                    var fid = commandToExecute.formId || commandToExecute.target || '';
                    if (fid === 'field-workspace-ore-form' || fid === 'ora-form' ||
                        String(fid).toLowerCase() === 'quick-hours-form') {
                        resolve(false);
                        return;
                    }
                }
                if (ctype === 'APRI_PAGINA' || ctype === 'APRI_MODULO') {
                    var tgt = (commandToExecute.params && commandToExecute.params.target) || commandToExecute.target || commandToExecute.modulo || '';
                    if (String(tgt).toLowerCase().indexOf('segnatura') >= 0 || String(tgt).toLowerCase().indexOf('segnare') >= 0) {
                        resolve(false);
                        return;
                    }
                }
                Promise.resolve(tonyRecoverSegnaOraFromChatHistory({ userText: userMessagePlain, maxTurns: 2 })).then(function(ok) {
                    if (ok) tonyDebugLog('[Tony] Fallback post-CF: ore compilate sul workspace (risposta senza inject affidabile).');
                    resolve(!!ok);
                }).catch(function() {
                    resolve(false);
                });
            } catch (eR) {
                resolve(false);
            }
        });
    }

    /**
     * Dopo una risposta CF senza INJECT affidabile (o testo-only): se l'utente parla di ore e il form inline è incompleto,
     * avvia il timer proattivo domande/salva — altrimenti senza inject il timer post-inject non partiva mai.
     */
    function tonyMaybeScheduleQuickHoursInterviewAfterCfReply(commandToExecute, userMessagePlain, opts, cfSpeech) {
        try {
            if (opts && opts.proactive) return;
            if (!tonyResolveQuickHoursWindow()) return;
            if (!tonyIsCampoLikeWorkspaceForTony()) return;
            var ctype = commandToExecute && commandToExecute.type ? String(commandToExecute.type).toUpperCase() : '';
            if (ctype === 'INJECT' || ctype === 'INJECT_FORM_DATA') {
                var fid = commandToExecute.formId || commandToExecute.target || '';
                if (fid === 'field-workspace-ore-form' || fid === 'ora-form' ||
                    String(fid).toLowerCase() === 'quick-hours-form') return;
            }
            if (ctype === 'QUICK_SAVE' || ctype === 'SUBMIT' || ctype === 'SUBMIT_FORM' || ctype === 'SALVA' || ctype === 'SAVE') return;
            var speech = cfSpeech || window.__tonyLastCfAssistantText || '';
            if (tonyCfSpeechCoversQuickHoursInterview(speech)) return;
            if (quickHoursFormReadyForTonySave()) return;
            var userBlob = String(tonyBuildSegnaOraUserBlobLastNUserTurns(6) || '').trim();
            if (!userBlob || !tonyUserMessageSuggestsSegnaOre(userBlob)) return;
            var schedWin = tonyResolveQuickHoursProactiveScheduleWindow();
            if (!schedWin) return;
            if (typeof schedWin.__tonyScheduleQuickHoursProactiveAfterUserTurn === 'function') {
                schedWin.__tonyScheduleQuickHoursProactiveAfterUserTurn();
            } else if (typeof schedWin.__tonyScheduleQuickHoursProactiveAfterInject === 'function') {
                schedWin.__tonyScheduleQuickHoursProactiveAfterInject();
            }
        } catch (eR) { /* ignore */ }
    }

    /**
     * Finestra su cui gira il widget Tony con handler proattivo quick-hours (preferisci il documento che contiene #quick-hours-form).
     * Così da iframe lavori-caposquadra il timer e sendMessage proattivo usano il parent field-workspace.
     */
    function tonyResolveQuickHoursProactiveScheduleWindow() {
        var qh = tonyResolveQuickHoursWindow();
        try {
            if (qh && typeof qh.__tonyScheduleQuickHoursProactiveAfterInject === 'function') {
                return qh;
            }
        } catch (eQ) { /* cross-origin */ }
        if (typeof window.__tonyScheduleQuickHoursProactiveAfterInject === 'function') return window;
        try {
            if (window.parent && window.parent !== window && typeof window.parent.__tonyScheduleQuickHoursProactiveAfterInject === 'function') {
                return window.parent;
            }
        } catch (eP) { /* cross-origin */ }
        return null;
    }

    /** Dopo inject su #quick-hours-form: timer proattivo (campi mancanti vs conferma salvataggio), se il widget ha già inizializzato il blocco invio. */
    function tonyPromptSaveAfterQuickHoursInject() {
        try {
            if (quickHoursFormReadyForTonySave()) {
                if (window.__tonyQuickHoursCfAskedSaveAt &&
                    (Date.now() - window.__tonyQuickHoursCfAskedSaveAt) < 15000) {
                    return;
                }
            } else {
                var fcPause = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                var intPause = (fcPause && fcPause.interviewEmpty) ? fcPause.interviewEmpty : [];
                if (intPause.length === 1 && intPause[0] === 'ora-break' &&
                    window.__tonyQuickHoursCfAskedPauseAt &&
                    (Date.now() - window.__tonyQuickHoursCfAskedPauseAt) < 15000) {
                    return;
                }
            }
            var schedWin = tonyResolveQuickHoursProactiveScheduleWindow();
            if (schedWin && typeof schedWin.__tonyScheduleQuickHoursProactiveAfterInject === 'function') {
                schedWin.__tonyScheduleQuickHoursProactiveAfterInject();
                return;
            }
            if (typeof showMessageInChat !== 'function') return;
            setTimeout(function() {
                showMessageInChat('Ho impostato data e orari nel form. Vuoi salvare? Scrivi «sì» o «salva».', 'tony');
            }, 200);
        } catch (eP) { /* ignore */ }
    }

    /**
     * Se la CF emette ancora complete_task (non gestito), prova a compilare #quick-hours-form
     * estraendo "dalle X alle Y" e pausa dalla cronologia chat.
     * @param {{ skipSavePrompt?: boolean }} [opts] — se skipSavePrompt, non mostrare la richiesta salva (es. ramo SALVA che fa submit subito).
     */
    function tonyRecoverSegnaOraFromChatHistory(opts) {
        opts = opts || {};
        try {
            var qhWin = opts.targetWindow || tonyResolveQuickHoursWindow();
            if (!qhWin) return Promise.resolve(false);
            var userText = opts.userText != null ? String(opts.userText).trim() : '';
            var maxTurns = typeof opts.maxTurns === 'number' ? opts.maxTurns : (userText ? 2 : 6);
            var userTurns = tonyGetSegnaOraUserTurnTexts(maxTurns, userText || null);
            var recentUb = userTurns.join(' ');
            var m = userText ? tonyMatchSegnaOraTimeRangeFromBlob(userText) : null;
            if (!m) m = matchSegnaOraTimeRangeFromUserTexts(userTurns);
            if (userText && tonyUserMessageSuggestsSegnaOre(userText) &&
                !tonyMatchSegnaOraTimeRangeFromBlob(userText) &&
                !/^\s*(\d{1,3})\s*$/.test(userText) &&
                !/nessun[ao]?\s+pausa|senza\s+pausa|no\s+pausa|zero\s+pausa/i.test(userText)) {
                m = null;
            }
            var state0 = tonyReadSegnaOreDomFromWindow(qhWin);
            var domHasTimes = state0 && state0.startVal && state0.endVal;
            var noteTxt = tonyExtractQuickHoursNoteFromUserBlob(recentUb);
            if (!m && !domHasTimes && (!noteTxt || !String(noteTxt).trim())) return Promise.resolve(false);
            var fd = {};
            if (m) {
                tonyApplySegnaOraTimeRangeMatchToFields(fd, m);
            }
            var pauseMin = tonyExtractPauseMinutesFromUserBlob(recentUb);
            if (pauseMin != null) fd['ora-pause'] = String(pauseMin);
            if (noteTxt && String(noteTxt).trim()) fd['ora-note'] = String(noteTxt).trim();
            var hasPayload = Object.keys(fd).length > 0;
            if (!hasPayload) return Promise.resolve(false);
            var testoData = userText || tonyGetLastUserMessage();
            var risoltaData = tonyDataDelTurnoCorrente(testoData);
            if (risoltaData && risoltaData.iso) {
                fd['ora-data'] = risoltaData.iso;
                tonyMemorizzaDataRichiesta(risoltaData);
            }
            var testoLavoro = (userText && eRichiestaOreNuova(userText)) ? userText : recentUb;
            fd = tonyResolveOraLavoroForQuickHours(fd, testoLavoro);
            return Promise.resolve(tonyInjectSegnaOreFields(fd, qhWin)).then(function (ok) {
                if (ok) {
                    tonyDebugLog('[Tony] Segna ore: compilazione da chat / ultimo messaggio utente (sessionStorage).');
                    if (!opts.skipSavePrompt) tonyPromptSaveAfterQuickHoursInject();
                }
                return ok;
            });
        } catch (eR) { console.warn('[Tony] tonyRecoverSegnaOraFromChatHistory:', eR); }
        return Promise.resolve(false);
    }

    function tonyIdOraInModifica(target) {
        if (!target || !target.doc) return '';
        var hid = target.doc.getElementById('ora-id-modifica');
        if (hid && String(hid.value || '').trim()) return String(hid.value).trim();
        try {
            if (typeof target.window.gfvOreIdInModifica === 'function') {
                return String(target.window.gfvOreIdInModifica() || '').trim();
            }
        } catch (eId) { /* ignore */ }
        return '';
    }

    function tonyControllaSovrapposizioneTarget(target, state) {
        if (!target || !state || !state.dateVal || !state.startVal || !state.endVal) {
            return Promise.resolve(null);
        }
        var win = target.window;
        if (!win || typeof win.gfvOreControllaSovrapposizione !== 'function') {
            return Promise.resolve(null);
        }
        return Promise.resolve(win.gfvOreControllaSovrapposizione({
            data: state.dateVal,
            orarioInizio: state.startVal,
            orarioFine: state.endVal,
            escludiId: tonyIdOraInModifica(target)
        })).catch(function() { return null; });
    }

    function tonySvuotaOrariSegnaOre(target) {
        if (!target || !target.doc) return;
        var ids = getSegnaOreDomFieldIds(target.formKind);
        [ids.start, ids.end].forEach(function(id) {
            var el = target.doc.getElementById(id);
            if (!el) return;
            el.value = '';
            try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (eIn) { /* ignore */ }
            try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (eCh) { /* ignore */ }
        });
    }

    function tonyMemorizzaPropostaLibera(check) {
        var alt = check && check.alternativa;
        try {
            if (alt && alt.inizio && alt.fine) {
                window.__tonySegnaOrePropostaLibera = { inizio: String(alt.inizio), fine: String(alt.fine) };
            } else {
                window.__tonySegnaOrePropostaLibera = null;
            }
        } catch (eProp) { /* ignore */ }
    }

    function tonyMessaggioSovrapposizione(check, esito) {
        if (!check || !check.conflitti || !check.conflitti.length || !check.messaggio) return '';
        tonyMemorizzaPropostaLibera(check);
        if (esito && esito.stato && esito.stato !== 'unico') {
            return unisciAvvisoSovrapposizioneELavoro(check.messaggio, esito);
        }
        return check.messaggio;
    }

    function tonyControllaSovrapposizioneDaTesto(userBlob) {
        var ub = String(userBlob || '');
        var m = tonyMatchSegnaOraTimeRangeFromBlob(ub);
        if (!m) return Promise.resolve(null);
        var fd = {};
        tonyApplySegnaOraTimeRangeMatchToFields(fd, m);
        var risoltaSov = risolviDataSegnaOre({
            testoNuovo: ub,
            turniPrecedenti: [],
            oggiIso: tonyOggiIsoLocale(),
            inAttesaDi: tonyInAttesaSegnaOre()
        });
        var data = (risoltaSov && risoltaSov.iso) || tonyOggiIsoLocale();
        if (!fd['ora-inizio'] || !fd['ora-fine'] || typeof window.gfvOreControllaSovrapposizione !== 'function') {
            return Promise.resolve(null);
        }
        return Promise.resolve(window.gfvOreControllaSovrapposizione({
            data: data,
            orarioInizio: fd['ora-inizio'],
            orarioFine: fd['ora-fine']
        })).catch(function() { return null; });
    }

    function tonyMessaggioLavoroOSovrapposizione(userBlob, decisione) {
        var domanda = (decisione && decisione.domanda) || 'Su quale lavoro segno le ore?';
        return tonyControllaSovrapposizioneDaTesto(userBlob).then(function(check) {
            var avviso = tonyMessaggioSovrapposizione(check, decisione && decisione.esito);
            return avviso || domanda;
        });
    }

    function tonyImpostaLavoroSelezionato(target, lavoroId) {
        if (!target || !target.doc || !lavoroId) return;
        var ids = getSegnaOreDomFieldIds(target.formKind);
        var sel = target.doc.getElementById(ids.lavoro);
        if (!sel && ids.lavoroAlt) sel = target.doc.getElementById(ids.lavoroAlt);
        if (!sel) return;
        var id = String(lavoroId);
        var has = Array.from(sel.options || []).some(function(o) { return String(o.value || '') === id; });
        if (!has || String(sel.value || '') === id) return;
        sel.value = id;
        try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (eSet) { /* ignore */ }
        if (typeof target.window.gfvSegnaturaOreRefreshMacchineFromSelect === 'function') {
            try { target.window.gfvSegnaturaOreRefreshMacchineFromSelect(); } catch (eRf) { /* ignore */ }
        }
    }

    function tonyNomiMezziDalForm(target) {
        if (!target || !target.doc) return { macchinaNome: '', attrezzoNome: '' };
        function testo(id) {
            var el = target.doc.getElementById(id);
            if (!el || !String(el.value || '').trim()) return '';
            var opt = el.selectedOptions && el.selectedOptions[0];
            var t = opt ? String(opt.text || '').trim() : '';
            if (!t || /nessun/i.test(t)) return '';
            return t;
        }
        return { macchinaNome: testo('ora-macchina'), attrezzoNome: testo('ora-attrezzo') };
    }

    function tonyOpzioniRiepilogoSegnaOre(target, state, userBlob) {
        var lavoroId = state && state.lavoroVal ? String(state.lavoroVal) : '';
        var det = lavoroId ? tonyDettaglioLavoroSegnaOre(lavoroId) : null;
        var nome = det ? nomeLavoroVisibile(det) : '';
        if (!nome && target && target.doc && state && state.lavoroVal) {
            var ids = getSegnaOreDomFieldIds(target.formKind);
            var sel = target.doc.getElementById(ids.lavoro);
            if (sel && sel.selectedOptions && sel.selectedOptions[0]) {
                nome = String(sel.selectedOptions[0].text || '').trim();
            }
        }
        var mezzi = { macchinaNome: det && det.macchinaNome ? det.macchinaNome : '', attrezzoNome: det && det.attrezzoNome ? det.attrezzoNome : '' };
        if (utenteHaNominatoMezziSegnaOra(userBlob || '')) {
            var dalForm = tonyNomiMezziDalForm(target);
            if (dalForm.macchinaNome) mezzi.macchinaNome = dalForm.macchinaNome;
            if (dalForm.attrezzoNome) mezzi.attrezzoNome = dalForm.attrezzoNome;
        }
        return {
            lavoroNome: nome,
            macchinaNome: mezzi.macchinaNome || '',
            attrezzoNome: mezzi.attrezzoNome || ''
        };
    }

    function tonyMemorizzaRiepilogoSegnaOre(state, optsRiepilogo) {
        try {
            window.__tonySegnaOreRiepilogo = {
                lavoroId: state && state.lavoroVal ? String(state.lavoroVal) : '',
                lavoroNome: (optsRiepilogo && optsRiepilogo.lavoroNome) || '',
                data: state && state.dateVal ? String(state.dateVal) : '',
                inizio: state && state.startVal ? state.startVal : '',
                fine: state && state.endVal ? state.endVal : '',
                pausa: state && state.pauseVal !== '' && state.pauseVal != null ? String(state.pauseVal) : '0'
            };
        } catch (eMem) { /* ignore */ }
    }

    function tonyMessaggioFattoSegnaOre() {
        var riep = window.__tonySegnaOreRiepilogo || window.__tonySegnaOreUltimoRiepilogo || {};
        var nome = riep.lavoroNome || 'questo lavoro';
        var fascia = (riep.inizio && riep.fine) ? (' (' + riep.inizio + '–' + riep.fine + ')') : '';
        return 'Fatto: ora segnata su ' + nome + fascia + '.';
    }

    /**
     * Appena ci sono data, inizio e fine controlla la sovrapposizione, anche se manca la pausa.
     * Il lavoro si chiede prima, se il testo non ne indica uno solo.
     * @returns {Promise<string>}
     */
    function tonyMessaggioSegnaOre(target, state, opts) {
        opts = opts || {};
        var ub = '';
        var ultimoMsg = '';
        try { ultimoMsg = String(tonyGetLastUserMessage() || ''); } catch (eUltMsg) { ultimoMsg = ''; }
        if (ultimoMsg && eRichiestaOreNuova(ultimoMsg)) ub = ultimoMsg;
        else {
            try { ub = tonyBuildSegnaOraUserBlobLastNUserTurns(6); } catch (eUb) { ub = ''; }
        }
        var decisione = ub ? tonyDecidiLavoroSegnaOre(ub) : null;
        var esito = decisione && decisione.esito ? decisione.esito : (ub ? tonyRisolviLavoroDalTesto(ub) : null);
        var domanda = decisione && decisione.stato !== 'unico' ? (decisione.domanda || messaggioSceltaLavoroOre(esito)) : '';
        if (domanda) {
            if (state && state.dateVal && state.startVal && state.endVal) {
                return tonyControllaSovrapposizioneTarget(target, state).then(function(check) {
                    var conLavoro = tonyMessaggioSovrapposizione(check, esito);
                    if (conLavoro) {
                        tonySvuotaOrariSegnaOre(target);
                        if (window.__tonySegnaOreModalApertoDaTony && target && target.window && typeof target.window.closeOraModal === 'function') {
                            try { target.window.closeOraModal({ daTony: true }); } catch (eClose) { /* ignore */ }
                        }
                        return conLavoro;
                    }
                    return domanda;
                });
            }
            return Promise.resolve(domanda);
        }
        if (decisione && decisione.stato === 'unico' && decisione.lavoro && state) {
            esito = { stato: 'unico', lavoro: decisione.lavoro, nominato: !(decisione.daUi) };
        }
        if (esito && esito.stato === 'unico' && esito.lavoro && state) {
            tonyImpostaLavoroSelezionato(target, esito.lavoro.id);
            var riletto = target ? readSegnaOreDomState(target) : null;
            if (riletto) state = riletto;
            state.lavoroVal = String(esito.lavoro.id);
            state.lavoroNome = nomeLavoroVisibile(esito.lavoro);
        } else if (state && !state.lavoroVal) {
            if (esito) {
                var domandaEsito = messaggioSceltaLavoroOre(esito);
                if (domandaEsito) return Promise.resolve(domandaEsito);
            }
            return Promise.resolve('Su quale lavoro segno le ore?');
        }
        // Durata in sospeso + inizio già nel form (es. dopo il nome del lavoro): calcola la fine.
        var pendingDurMsg = tonyLeggiPendingDurataSegnaOre();
        if (pendingDurMsg && state && state.startVal && !state.endVal && target) {
            var fdPendMsg = tonyCampiDaDurataEInizio(state.startVal, pendingDurMsg);
            if (fdPendMsg) {
                return Promise.resolve(tonyInjectSegnaOreFields(fdPendMsg, target.window)).then(function(okPend) {
                    var statePend = state;
                    var optsPend = opts;
                    if (okPend) {
                        try { window.__tonySegnaOrePendingDurata = null; } catch (eClrP) { /* ignore */ }
                        if (pendingDurMsg.pausaMin != null) {
                            try { window.__tonyQuickHoursPauseAckAt = Date.now(); } catch (eAckP) { /* ignore */ }
                            optsPend = Object.assign({}, opts, { pauseAcknowledged: true });
                        }
                        statePend = readSegnaOreDomState(target) || state;
                        if (!statePend.endVal && fdPendMsg['ora-fine']) {
                            statePend = Object.assign({}, statePend, {
                                endVal: fdPendMsg['ora-fine'],
                                pauseVal: fdPendMsg['ora-pause'] != null ? fdPendMsg['ora-pause'] : statePend.pauseVal
                            });
                        }
                    }
                    return tonyMessaggioSegnaOreDopoDurata(target, statePend, optsPend, ub);
                });
            }
        }
        return tonyMessaggioSegnaOreDopoDurata(target, state, opts, ub);
    }

    function tonyMessaggioSegnaOreDopoDurata(target, state, opts, ub) {
        opts = opts || {};
        var optsMsg = Object.assign({ oggiIso: tonyOggiIsoLocale() }, opts, tonyOpzioniRiepilogoSegnaOre(target, state, ub));
        function messaggioSeLibero() {
            var msg = buildSegnaOreMissingFieldsMessage(state, optsMsg);
            if (/^Tutto pronto/i.test(msg)) tonyMemorizzaRiepilogoSegnaOre(state, optsMsg);
            return msg;
        }
        if (state && state.dateVal && state.startVal && state.endVal) {
            return tonyControllaSovrapposizioneTarget(target, state).then(function(check) {
                var avviso = tonyMessaggioSovrapposizione(check, { stato: 'unico' });
                if (avviso) return avviso;
                try { window.__tonySegnaOrePropostaLibera = null; } catch (eClr) { /* ignore */ }
                return messaggioSeLibero();
            });
        }
        return Promise.resolve(messaggioSeLibero());
    }

    /**
     * Se il select è vuoto, mette l'id del riepilogo. Se è un altro lavoro, non salva.
     * @returns {{ state: object|null, blocco: string }}
     */
    function tonyAllineaLavoroRiepilogoNelForm(target, state) {
        var riep = window.__tonySegnaOreRiepilogo;
        if (!riep || !riep.lavoroId || !target || !target.doc) return { state: state, blocco: '' };
        var ids = getSegnaOreDomFieldIds(target.formKind);
        var sel = target.doc.getElementById(ids.lavoro);
        if (!sel && ids.lavoroAlt) sel = target.doc.getElementById(ids.lavoroAlt);
        var attuale = state && state.lavoroVal ? String(state.lavoroVal) : '';
        if (!attuale && sel) {
            var has = Array.from(sel.options || []).some(function(o) { return String(o.value || '') === String(riep.lavoroId); });
            if (has) {
                sel.value = String(riep.lavoroId);
                try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (eCh) { /* ignore */ }
                if (typeof target.window.gfvSegnaturaOreRefreshMacchineFromSelect === 'function') {
                    try { target.window.gfvSegnaturaOreRefreshMacchineFromSelect(); } catch (eRf) { /* ignore */ }
                }
                state = readSegnaOreDomState(target) || state;
                attuale = state && state.lavoroVal ? String(state.lavoroVal) : '';
            }
        }
        if (String(attuale) !== String(riep.lavoroId)) {
            return { state: state, blocco: 'Il lavoro nel modulo non è quello che mi hai detto. Lo correggo?' };
        }
        if (riep.data && state && state.dateVal && String(state.dateVal) !== String(riep.data)) {
            return { state: state, blocco: 'La data nel modulo non è quella che mi hai detto. La correggo?' };
        }
        return { state: state, blocco: '' };
    }

    /** Il «sì» dopo il riepilogo con la pausa conferma anche la pausa mostrata. */
    function tonyAckPauseSeRiepilogoConfermato() {
        try {
            var last = String(window.__tonyLastCfAssistantText || '');
            if (!/tutto pronto/i.test(last) || !/pausa\s+\d+\s*min/i.test(last)) return;
            var user = '';
            try { user = String(sessionStorage.getItem('tony_last_user_message') || ''); } catch (eS) { user = ''; }
            if (!user && window.__tonyLastUserMessage) user = String(window.__tonyLastUserMessage);
            if (!isTonySaveConfirmText(user)) return;
            window.__tonyQuickHoursPauseAckAt = Date.now();
        } catch (eAck) { /* ignore */ }
    }

    function tonyLeggiToastSalvataggio(doc) {
        if (!doc || !doc.querySelectorAll) return [];
        var nodes = doc.querySelectorAll('#gfv-standalone-toast-layer .alert, #alert-container .alert, #alert-container .alert-success');
        return Array.from(nodes).map(function(t) { return String(t.textContent || '').trim(); }).filter(Boolean);
    }

    /**
     * Aspetta gfv-ora-salvata o gfv-ora-salvataggio-errore. Il toast è solo il ripiego.
     */
    function tonyAttendiEsitoSalvataggioOra(target, timeoutMs) {
        return new Promise(function(resolve) {
            var chiuso = false;
            var wins = [];
            function aggiungi(w) {
                if (!w || wins.indexOf(w) >= 0) return;
                wins.push(w);
            }
            aggiungi(typeof window !== 'undefined' ? window : null);
            try { if (window.parent && window.parent !== window) aggiungi(window.parent); } catch (eP) { /* ignore */ }
            if (target && target.window) aggiungi(target.window);
            function fine(payload) {
                if (chiuso) return;
                chiuso = true;
                wins.forEach(function(w) {
                    try { w.removeEventListener('gfv-ora-salvata', onOk); } catch (e1) { /* ignore */ }
                    try { w.removeEventListener('gfv-ora-salvataggio-errore', onErr); } catch (e2) { /* ignore */ }
                });
                clearTimeout(timer);
                resolve(payload);
            }
            function snapshot() {
                return window.__tonySegnaOreRiepilogo || window.__tonySegnaOreUltimoRiepilogo || null;
            }
            function onOk(ev) {
                fine({ evento: ev && ev.detail, riepilogo: snapshot(), timeout: false });
            }
            function onErr(ev) {
                fine({ evento: ev && ev.detail, riepilogo: snapshot(), timeout: false });
            }
            wins.forEach(function(w) {
                w.addEventListener('gfv-ora-salvata', onOk);
                w.addEventListener('gfv-ora-salvataggio-errore', onErr);
            });
            var timer = setTimeout(function() {
                var doc = target && target.doc;
                var statusEl = doc && doc.getElementById('hours-save-status');
                fine({
                    evento: null,
                    riepilogo: snapshot(),
                    timeout: true,
                    toastTesti: tonyLeggiToastSalvataggio(doc),
                    statusTesto: statusEl ? String(statusEl.textContent || '').trim() : ''
                });
            }, timeoutMs || 15000);
        });
    }

    function tonyScriviConfermaSalvataggio(ris) {
        var letto = interpretaEsitoSalvataggioOra({
            evento: ris && ris.evento,
            toastTesti: (ris && ris.toastTesti) || [],
            statusTesto: (ris && ris.statusTesto) || ''
        });
        var riep = (ris && ris.riepilogo) || window.__tonySegnaOreUltimoRiepilogo || {};
        var ev = (ris && ris.evento) || {};
        var msg = messaggioConfermaSalvataggioOra({
            esito: letto.esito,
            lavoroNome: ev.lavoroNome || riep.lavoroNome,
            dataIso: ev.data || riep.data,
            oggiIso: tonyOggiIsoLocale(),
            inizio: ev.inizio || riep.inizio,
            fine: ev.fine || riep.fine,
            chiValida: letto.chiValida || ev.chiValida || null,
            messaggioErrore: letto.messaggio
        });
        if (typeof showMessageInChat === 'function' && msg) {
            showMessageInChat(msg, letto.esito === 'errore' ? 'error' : 'tony');
        }
        if (letto.esito === 'ok_in_attesa' || letto.esito === 'ok_validata') {
            tonyAzzeraSegnaOreInAttesa('salvato');
        }
    }

    /**
     * Comando modello "salva" su workspace mobile: prima compila da chat, poi submit su #quick-hours-form.
     * Stesso flusso dati della segnatura desktop (ora-*), DOM diverso — niente duplicazione mapping iniettivo.
     */
    function tonySalvaQuickHoursWorkspace(opts) {
        opts = opts || {};
        var target = resolveSegnaOreTargetWindow();
        if (!target) return;
        var qhWin = target.window;
        var formKind = target.formKind;
        var form = target.doc.getElementById(formKind === 'quick-hours' ? 'quick-hours-form' : 'ora-form');
        if (!form) return;
        function runSubmitAfterMs(ms) {
            setTimeout(function() {
                tonyAckPauseSeRiepilogoConfermato();
                if (target.window && target.window.__gfvOreSalvataggioInCorso) return;
                var stateGate = readSegnaOreDomState(target);
                var modalDesktop = formKind === 'ora-modal';
                var modalAperto = !!(stateGate && stateGate.modalActive);
                if (modalDesktop && !modalAperto) {
                    if (typeof showMessageInChat === 'function') {
                        showMessageInChat('Non c\'è niente da salvare. Dimmi giorno, orario e lavoro.', 'tony');
                    }
                    return;
                }
                if (!window.__tonySegnaOreRiepilogo && modalDesktop && modalAperto &&
                    stateGate.dateVal && stateGate.startVal && stateGate.endVal && stateGate.lavoroVal) {
                    tonyMemorizzaRiepilogoSegnaOre(stateGate, Object.assign(
                        { oggiIso: tonyOggiIsoLocale() },
                        tonyOpzioniRiepilogoSegnaOre(target, stateGate, tonyGetLastUserMessage())
                    ));
                }
                if (!window.__tonySegnaOreRiepilogo) {
                    if (typeof showMessageInChat === 'function') {
                        showMessageInChat('Non c\'è niente da salvare. Dimmi giorno, orario e lavoro.', 'tony');
                    }
                    return;
                }
                var decSalva = tonyDecidiLavoroSegnaOre(tonyBuildSegnaOraUserBlobLastNUserTurns(6));
                if (decSalva.stato !== 'unico' || !decSalva.lavoro || !decSalva.lavoro.id) {
                    if (typeof showMessageInChat === 'function') {
                        showMessageInChat(decSalva.domanda || 'Su quale lavoro segno le ore?', 'tony');
                    }
                    return;
                }
                tonyImpostaLavoroSelezionato(target, decSalva.lavoro.id);
                var state = readSegnaOreDomState(target);
                var allineato = tonyAllineaLavoroRiepilogoNelForm(target, state);
                state = allineato.state;
                if (allineato.blocco) {
                    if (typeof showMessageInChat === 'function') showMessageInChat(allineato.blocco, 'tony');
                    return;
                }
                if (!state || !state.dateVal || !state.startVal || !state.endVal) {
                    if (typeof showMessageInChat === 'function') {
                        showMessageInChat('Indica data, orario inizio e fine (es. «dalle 7 alle 18») così compilo e salvo.', 'error');
                    }
                    return;
                }
                var brNum = 0;
                if (state.pauseVal !== '') {
                    var bp = parseInt(state.pauseVal, 10);
                    brNum = Number.isFinite(bp) ? bp : 0;
                }
                if (brNum === 0 && !tonyQuickHoursUserAcknowledgedPause(tonyBuildSegnaOraUserBlobLastNUserTurns(6))) {
                    if (typeof showMessageInChat === 'function') {
                        showMessageInChat('Prima di salvare indica i minuti di pausa (es. «30») oppure scrivi «nessuna pausa».', 'tony');
                    }
                    return;
                }
                tonyControllaSovrapposizioneTarget(target, state).then(function(check) {
                if (check && check.conflitti && check.conflitti.length) {
                    if (typeof showMessageInChat === 'function') {
                        showMessageInChat(check.messaggio || 'Questo orario è già occupato. Dimmi un altro orario.', 'tony');
                    }
                    return;
                }
                var attesaEsito = tonyAttendiEsitoSalvataggioOra(target, 15000);
                try {
                    form.requestSubmit();
                    tonyDebugLog('[Tony] SALVA: submit su ' + (formKind === 'quick-hours' ? 'quick-hours-form' : 'ora-form'));
                } catch (eSub) {
                    var btn = form.querySelector('button[type="submit"]');
                    if (btn) btn.click();
                }
                attesaEsito.then(tonyScriviConfermaSalvataggio);
                });
            }, ms);
        }
        if (opts.skipRecover) {
            var delayMs = typeof opts.submitDelayMs === 'number' ? opts.submitDelayMs : 80;
            var ub = tonyBuildSegnaOraUserBlobLastNUserTurns(6);
            var noteOnly = tonyExtractQuickHoursNoteFromUserBlob(ub);
            if (noteOnly) {
                Promise.resolve(tonyInjectSegnaOreFields({ 'ora-note': noteOnly }, qhWin)).then(function() {
                    runSubmitAfterMs(delayMs);
                }).catch(function() {
                    runSubmitAfterMs(delayMs);
                });
            } else {
                runSubmitAfterMs(delayMs);
            }
            return;
        }
        Promise.resolve(tonyRecoverSegnaOraFromChatHistory({ skipSavePrompt: true, targetWindow: qhWin })).then(function() {
            runSubmitAfterMs(550);
        });
    }

    function getTonyCommandPriority(command) {
        var type = command && command.type ? String(command.type).toUpperCase() : '';
        if (type === 'OPEN_MODAL') return 10;
        if (type === '_WAIT_MODAL_READY') return 15;
        if (type === 'INJECT_FORM_DATA') return 18;
        if (type === 'SET_FIELD' || type === 'SET_VALUE' || type === 'QUICK_FORM_FILL') return 20;
        if (type === 'CLICK_BUTTON' || type === 'SAVE_ACTIVITY' || type === 'SALVA' || type === 'SAVE' || type === 'SUBMIT_FORM' || type === 'QUICK_SAVE') return 30;
        return 40;
    }

    function getTonyQueueDelayByType(command) {
        var type = command && command.type ? String(command.type).toUpperCase() : '';
        if (type === 'OPEN_MODAL') return 700;
        if (type === 'INJECT_FORM_DATA') return 400;
        if (type === 'SET_FIELD' || type === 'SET_VALUE' || type === 'QUICK_FORM_FILL') return 350;
        if (type === 'CLICK_BUTTON' || type === 'SAVE_ACTIVITY') return 300;
        return 120;
    }

    function drainTonyCommandQueue() {
        if (_isProcessingTonyCommand) return;
        if (_tonyCommandQueue.length === 0) return;

        _isProcessingTonyCommand = true;
        var queued = _tonyCommandQueue.shift();
        var command = queued.command;
        var delay = typeof queued.delayMs === 'number' ? queued.delayMs : getTonyQueueDelayByType(command);
        var source = queued.source || 'unknown';

        setTimeout(function() {
            try {
                tonyDebugLog('[Tony Queue] Eseguo comando da coda:', source, command && command.type ? command.type : 'UNKNOWN');
                processTonyCommand(command);
            } finally {
                _isProcessingTonyCommand = false;
                drainTonyCommandQueue();
            }
        }, Math.max(0, delay));
    }

    function enqueueTonyCommand(command, options) {
        command = normalizeTonyCommand(command);
        if (!command || !command.type) return;
        options = options || {};

        command._queuedAt = Date.now();
        var entry = {
            command: command,
            source: options.source || 'unknown',
            delayMs: options.delayMs,
            priority: getTonyCommandPriority(command)
        };

        // Evita duplicati consecutivi identici (tipico caso di parse ridondante).
        var lastEntry = _tonyCommandQueue.length ? _tonyCommandQueue[_tonyCommandQueue.length - 1] : null;
        if (lastEntry && JSON.stringify(lastEntry.command) === JSON.stringify(command)) {
            return;
        }

        _tonyCommandQueue.push(entry);
        _tonyCommandQueue.sort(function(a, b) { return a.priority - b.priority; });
        drainTonyCommandQueue();
    }

    function isSmartFillerEligibleField(fieldId) {
        if (!fieldId) return false;
        return fieldId.indexOf('attivita-') === 0 ||
               fieldId.indexOf('ora-') === 0 ||
               fieldId.indexOf('lavoro-') === 0;
    }

    /** Mappa ID alternativi → ID corretti (es. modal-attivita → attivita-modal) */
    var MODAL_ID_FALLBACK = {
        'modal-attivita': 'attivita-modal',
        'attivita': 'attivita-modal',
        'diario': 'attivita-modal',
        'modulo-ore': 'attivita-modal',
        'modulo_ore': 'attivita-modal',
        'ore': 'attivita-modal',
        'modal-ora': 'ora-modal',
        'ora': 'ora-modal',
        'modal-lavoro': 'lavoro-modal',
        'lavoro': 'lavoro-modal'
    };

    /**
     * True se l'oggetto fields/formData ha chiavi tipiche del Nuovo Preventivo, non del diario attività / modal Gestione Lavori.
     * Nota: il preventivo usa anche lavoro-categoria-principale / lavoro-sottocategoria — non vanno contati come modal lavoro.
     */
    function tonyPayloadLooksLikePreventivoFormData(obj) {
        if (!obj || typeof obj !== 'object') return false;
        var keys = Object.keys(obj);
        if (!keys.length) return false;
        var prevHints = ['tipo-lavoro', 'terreno-id', 'cliente-id', 'coltura-categoria', 'coltura', 'tipo-campo', 'superficie', 'lavoro-categoria-principale', 'lavoro-sottocategoria', 'iva', 'giorni-scadenza', 'data-prevista', 'note'];
        var looks = keys.some(function (k) { return prevHints.indexOf(k) >= 0; });
        var hasAttivita = keys.some(function (k) { return k.indexOf('attivita-') === 0; });
        var preventivoLavoroKeys = { 'lavoro-categoria-principale': 1, 'lavoro-sottocategoria': 1 };
        var hasLavoroModal = keys.some(function (k) {
            if (k === 'tipo-assegnazione') return true;
            if (k.indexOf('lavoro-') !== 0) return false;
            return !preventivoLavoroKeys[k];
        });
        return looks && !hasAttivita && !hasLavoroModal;
    }

    /** Ultimo messaggio utente in Tony.chatHistory (persiste finché non si ricarica senza restore). */
    function tonyGetLastUserMessageText() {
        var hist = (window.Tony && window.Tony.chatHistory) ? window.Tony.chatHistory : [];
        for (var i = hist.length - 1; i >= 0; i--) {
            var entry = hist[i];
            if (!entry || entry.role !== 'user' || !entry.parts || !entry.parts.length) continue;
            var p = entry.parts[0];
            var text = String((p && p.text) != null ? p.text : '');
            if (text.trim()) return text.trim();
        }
        return '';
    }

    /** Prompt utente per pending dopo navigazione: chatHistory può non essere ancora aggiornata al click «Apri pagina» (triggerAction prima di _pushChatTurn nel service). */
    function tonyGetUserPromptForPendingNav() {
        var fromHist = tonyGetLastUserMessageText();
        if (fromHist) return fromHist;
        return tonyGetLastUserMessage();
    }

    /**
     * Ultimo turno utente in chatHistory: intento Nuovo Preventivo (il modello a volte emette OPEN_MODAL lavoro/attività senza fields).
     * Evitare match su sole parole tipo "trinciatura" (gestione lavori) — richiedere lessico preventivo esplicito.
     */
    function tonyLastUserMessageSuggestsPreventivo() {
        var text = tonyGetLastUserMessageText();
        if (!text) return false;
        var low = text.toLowerCase();
        if (/\bpreventiv[a-z]*\b/i.test(text)) return true;
        if (/nuovo\s+preventivo/i.test(low)) return true;
        if (/conto\s+terzi/i.test(low)) return true;
        if (/\b(fare|creare|aprire|serve)\s+(un\s+)?preventivo\b/i.test(low)) return true;
        return false;
    }

    function tonyOpenModalShouldRouteToPreventivo(dataFields) {
        return tonyPayloadLooksLikePreventivoFormData(dataFields) || tonyLastUserMessageSuggestsPreventivo();
    }

    var PREVENTIVO_LAVORAZIONE_FIELD_IDS = ['tipo-lavoro', 'lavoro-categoria-principale', 'lavoro-sottocategoria'];

    /** True se #tipo-lavoro non ha ancora un valore reale (placeholder o option vuota). */
    function tonyIsPreventivoTipoLavoroUnset(tipoEl) {
        if (!tipoEl || !tipoEl.options || tipoEl.selectedIndex < 0) return true;
        var opt = tipoEl.options[tipoEl.selectedIndex];
        if (!opt) return true;
        var val = String(opt.value != null ? opt.value : '').trim();
        if (!val) return true;
        var txt = String(opt.text || '').trim();
        if (/^--/.test(txt)) return true;
        if (/seleziona\s+tipo\s*lavoro/i.test(txt)) return true;
        return false;
    }

    /**
     * La CF può emettere un secondo INJECT_FORM_DATA che sovrascrive categoria/sottocategoria/tipo-lavoro
     * con valori incoerenti rispetto al primo inject (es. Diserbo al posto di Trinciatura), lasciando
     * la sottocategoria vuota e rompendo validazione/salvataggio. Se il DOM ha già un tipo-lavoro
     * selezionato e il payload propone un'altra lavorazione, ignoriamo le chiavi gerarchiche.
     * Opzionale: formData._tonyAllowLavorazioneOverride per forzare l'override.
     */
    function tonyStripConflictingPreventivoLavorazione(formData) {
        if (!formData || typeof formData !== 'object') return formData;
        if (formData._tonyAllowLavorazioneOverride) return formData;
        var tipoEl = document.getElementById('tipo-lavoro');
        if (tonyIsPreventivoTipoLavoroUnset(tipoEl)) return formData;
        var curText = '';
        if (tipoEl && tipoEl.options && tipoEl.selectedIndex >= 0) {
            var opt = tipoEl.options[tipoEl.selectedIndex];
            curText = String((opt && (opt.text || opt.value)) || '').trim();
        }
        function normTipo(s) {
            return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
        }
        function tipoLavoroCompatibile(domText, incoming) {
            var a = normTipo(domText);
            var b = normTipo(incoming);
            if (!a || !b) return false;
            if (a === b) return true;
            if (a.indexOf(b) >= 0 || b.indexOf(a) >= 0) return true;
            return false;
        }
        function tipoLavoroIncomingMoreSpecific(domText, incoming) {
            var a = normTipo(domText);
            var b = normTipo(incoming);
            if (!a || !b || a === b) return false;
            if (b.length > a.length + 2 && (b.indexOf(a) >= 0 || a.indexOf(b) >= 0)) return true;
            return false;
        }
        function preventivoSubIncomingDowngradesDom(domSubText, incomingSub) {
            var ds = normTipo(domSubText);
            var inc = normTipo(incomingSub);
            if (!ds || !inc || ds === inc) return false;
            if (ds === 'tra le file' && inc === 'generale') return true;
            if (ds === 'sulla fila' && inc === 'generale') return true;
            return false;
        }
        var hasHierarchyPayload = PREVENTIVO_LAVORAZIONE_FIELD_IDS.some(function (k) {
            return formData[k] != null && String(formData[k]).trim() !== '';
        });
        if (!hasHierarchyPayload) return formData;
        if (!curText) return formData;
        var incTipo = formData['tipo-lavoro'] != null ? String(formData['tipo-lavoro']).trim() : '';
        var conflict = false;
        if (incTipo) {
            if (tipoLavoroIncomingMoreSpecific(curText, incTipo)) {
                return formData;
            }
            if (!tipoLavoroCompatibile(curText, incTipo)) conflict = true;
        } else {
            var incSubOnly = String(formData['lavoro-sottocategoria'] || '').trim();
            if (incSubOnly && !formData['lavoro-categoria-principale']) {
                return formData;
            }
            conflict = !!(formData['lavoro-categoria-principale'] || formData['lavoro-sottocategoria']);
        }
        if (!conflict) return formData;
        if (incTipo && tipoLavoroCompatibile(curText, incTipo) && formData['lavoro-sottocategoria']) {
            var subEl = document.getElementById('lavoro-sottocategoria');
            var curSubText = '';
            if (subEl && subEl.options && subEl.selectedIndex >= 0) {
                var subOpt = subEl.options[subEl.selectedIndex];
                curSubText = String((subOpt && (subOpt.text || subOpt.value)) || '').trim();
            }
            var outPartial = Object.assign({}, formData);
            delete outPartial['tipo-lavoro'];
            delete outPartial['lavoro-categoria-principale'];
            if (preventivoSubIncomingDowngradesDom(curSubText, formData['lavoro-sottocategoria'])) {
                delete outPartial['lavoro-sottocategoria'];
                tonyDebugLog('[Tony] Preventivo: ignorata sottocategoria downgrade (DOM già: "' + curSubText + '")');
            }
            return outPartial;
        }
        var out = Object.assign({}, formData);
        PREVENTIVO_LAVORAZIONE_FIELD_IDS.forEach(function (k) { delete out[k]; });
        tonyDebugLog('[Tony] Preventivo: ignorata sovrascrittura lavorazione (DOM già: "' + curText + '")');
        return out;
    }

    /** Mappa nomi campo alternativi → ID reali nel DOM (attivita-standalone.html) */
    var FIELD_ID_FALLBACK = {
        'terreno': 'attivita-terreno',
        'id_terreno': 'attivita-terreno',
        'data': 'attivita-data',
        'inizio': 'attivita-orario-inizio',
        'ora_inizio': 'attivita-orario-inizio',
        'orario_inizio': 'attivita-orario-inizio',
        'fine': 'attivita-orario-fine',
        'ora_fine': 'attivita-orario-fine',
        'orario_fine': 'attivita-orario-fine',
        'lavoro': 'attivita-tipo-lavoro',
        'tipo_lavoro': 'attivita-tipo-lavoro',
        'tipo lavoro': 'attivita-tipo-lavoro',
        'pause': 'attivita-pause',
        'note': 'attivita-note',
        'coltura': 'attivita-coltura'
    };

    /**
     * Helper: Gestisce la deduzione automatica di categoria e sottocategoria quando viene impostato il tipo lavoro.
     * Implementa il flusso bottom-up: tipo lavoro → categoria automatica → preselezione sottocategoria.
     * @param {string} tipoLavoroValue - Valore (ID) del tipo lavoro selezionato
     * @param {string} tipoLavoroText - Testo del tipo lavoro selezionato
     */
    function handleSmartTipoLavoroSet(tipoLavoroValue, tipoLavoroText) {
        tonyDebugLog('[Tony Smart SET_FIELD] Deduzione automatica per tipo lavoro:', tipoLavoroValue, tipoLavoroText);
        
        // Verifica se SmartFormFiller è disponibile (caricato dinamicamente)
        if (window.SmartFormFiller) {
             const filler = new SmartFormFiller();
             const context = window.Tony ? window.Tony.context : {};
             
             // Il filler si occupa ora di TUTTO: Categoria -> Tipo Lavoro -> Sottocategoria
             // Non serve più chiamare handleSmartSottocategoriaSet manualmente qui
             filler.fillField('attivita-tipo-lavoro-gerarchico', tipoLavoroValue, context).then(() => {
                 tonyDebugLog('[Tony Smart SET_FIELD] Filler completato per:', tipoLavoroValue);
             });
             return;
        }

        // --- FALLBACK: VECCHIA LOGICA (se SmartFormFiller non è caricato) ---
        
        // Cerca il tipo lavoro nei dati disponibili
        var tipoLavoroObj = null;
        
        // Prova 1: Cerca in window.attivitaState (se disponibile)
        if (window.attivitaState && window.attivitaState.tipiLavoroList) {
            tipoLavoroObj = window.attivitaState.tipiLavoroList.find(function(t) {
                return t.id === tipoLavoroValue || t.nome === tipoLavoroText || 
                       (tipoLavoroText && t.nome && t.nome.toLowerCase() === tipoLavoroText.toLowerCase());
            });
        }
        
        // Prova 2: Cerca nel context di Tony (se disponibile)
        if (!tipoLavoroObj && window.Tony && window.Tony.context && window.Tony.context.attivita) {
            var tipiLavoro = window.Tony.context.attivita.tipi_lavoro || [];
            tipoLavoroObj = tipiLavoro.find(function(t) {
                return t.id === tipoLavoroValue || t.nome === tipoLavoroText ||
                       (tipoLavoroText && t.nome && t.nome.toLowerCase() === tipoLavoroText.toLowerCase());
            });
        }
        
        // MAPPAZIONE INVERSA INTEGRATA: Se non trovato per ID/nome, cerca per testo parziale
        if (!tipoLavoroObj && tipoLavoroText) {
            var searchText = tipoLavoroText.toLowerCase();
            if (window.attivitaState && window.attivitaState.tipiLavoroList) {
                tipoLavoroObj = window.attivitaState.tipiLavoroList.find(function(t) {
                    return t.nome && t.nome.toLowerCase().indexOf(searchText) !== -1;
                });
            }
            if (!tipoLavoroObj && window.Tony && window.Tony.context && window.Tony.context.attivita) {
                var tipiLavoro = window.Tony.context.attivita.tipi_lavoro || [];
                tipoLavoroObj = tipiLavoro.find(function(t) {
                    return t.nome && t.nome.toLowerCase().indexOf(searchText) !== -1;
                });
            }
        }
        
        if (!tipoLavoroObj) {
            console.warn('[Tony Smart SET_FIELD] Tipo lavoro non trovato nei dati disponibili');
            return;
        }
        
        tonyDebugLog('[Tony Smart SET_FIELD] Tipo lavoro trovato:', tipoLavoroObj);
        
        // Deduzione categoria principale
        var categoriaId = tipoLavoroObj.categoriaId;
        if (categoriaId) {
            var categoriaSelect = document.getElementById('attivita-categoria-principale');
            if (categoriaSelect) {
                // MAPPAZIONE INVERSA: Verifica se la categoria è una sottocategoria (ha parentId)
                // Se è una sottocategoria, trova la categoria principale
                var categoriaFound = false;
                if (window.attivitaState && window.attivitaState.sottocategorieLavoriMap) {
                    var sottocatMap = window.attivitaState.sottocategorieLavoriMap;
                    for (var parentId in sottocatMap) {
                        if (sottocatMap[parentId].some(function(sc) { return sc.id === categoriaId; })) {
                            categoriaId = parentId;
                            categoriaFound = true;
                            tonyDebugLog('[Tony Smart SET_FIELD] Categoria trovata come sottocategoria, uso parent:', categoriaId);
                            break;
                        }
                    }
                }
                
                // MAPPAZIONE INVERSA: Se categoriaId non corrisponde a nessuna opzione, cerca per nome categoria
                var categoriaOpt = Array.from(categoriaSelect.options).find(function(o) {
                    return o.value === categoriaId;
                });
                
                if (!categoriaOpt && window.Tony && window.Tony.context && window.Tony.context.attivita) {
                    // Cerca la categoria per nome nel context
                    var categorie = window.Tony.context.attivita.categorie_lavoro || [];
                    var categoriaObj = categorie.find(function(c) {
                        return c.id === categoriaId;
                    });
                    
                    if (categoriaObj) {
                        // Cerca l'opzione nel dropdown per nome
                        categoriaOpt = Array.from(categoriaSelect.options).find(function(o) {
                            return o.text && o.text.toLowerCase() === categoriaObj.nome.toLowerCase();
                        });
                        if (categoriaOpt) {
                            categoriaId = categoriaOpt.value;
                            tonyDebugLog('[Tony Smart SET_FIELD] Mappatura inversa categoria: trovato per nome, uso ID:', categoriaId);
                        }
                    }
                }
                
                // Imposta categoria principale
                var categoriaOpt = Array.from(categoriaSelect.options).find(function(o) {
                    return o.value === categoriaId;
                });
                if (categoriaOpt) {
                    categoriaSelect.value = categoriaId;
                    
                    // TRIGGER DELLA CASCATA: Scatena tutti gli eventi per attivare la logica gerarchica
                    categoriaSelect.dispatchEvent(new Event('input', { bubbles: true }));
                    categoriaSelect.dispatchEvent(new Event('change', { bubbles: true }));
                    if (window.jQuery || window.$) {
                        var $cat = (window.jQuery || window.$)(categoriaSelect);
                        $cat.trigger('change');
                        tonyDebugLog('[Tony Smart SET_FIELD] Trigger jQuery change per categoria');
                    }
                    tonyDebugLog('[Tony Smart SET_FIELD] Categoria principale impostata con trigger cascata:', categoriaId);
                    
                    // MONITORAGGIO CASCATA: Attendi che il dropdown tipo-lavoro-gerarchico si popoli
                    var tipoLavoroSelect = document.getElementById('attivita-tipo-lavoro-gerarchico');
                    if (tipoLavoroSelect) {
                        var initialOptionsCount = tipoLavoroSelect.options.length;
                        tonyDebugLog('[Tony Smart SET_FIELD] Opzioni tipo lavoro iniziali:', initialOptionsCount);
                        
                        // Monitora fino a quando il dropdown non si popola (da 1 opzione a molte)
                        var checkInterval = setInterval(function() {
                            var currentOptionsCount = tipoLavoroSelect.options.length;
                            if (currentOptionsCount > initialOptionsCount) {
                                clearInterval(checkInterval);
                                tonyDebugLog('[Tony Smart SET_FIELD] Dropdown tipo lavoro popolato! Opzioni:', currentOptionsCount);
                                
                                // Ora procedi con sottocategoria e tipo lavoro
                                setTimeout(function() {
                                    handleSmartSottocategoriaSet(tipoLavoroObj, categoriaId, tipoLavoroValue);
                                }, 200);
                            }
                        }, 100);
                        
                        // Timeout di sicurezza: dopo 2 secondi procedi comunque
                        setTimeout(function() {
                            clearInterval(checkInterval);
                            console.warn('[Tony Smart SET_FIELD] Timeout monitoraggio cascata, procedo comunque');
                            handleSmartSottocategoriaSet(tipoLavoroObj, categoriaId, tipoLavoroValue);
                        }, 2000);
                    } else {
                        // Fallback: se il dropdown non esiste ancora, aspetta e riprova
                        setTimeout(function() {
                            handleSmartSottocategoriaSet(tipoLavoroObj, categoriaId, tipoLavoroValue);
                        }, 400);
                    }
                } else {
                    console.warn('[Tony Smart SET_FIELD] Categoria principale non trovata nel dropdown:', categoriaId);
                }
            }
        } else {
            console.warn('[Tony Smart SET_FIELD] Tipo lavoro non ha categoriaId');
        }
    }
    
    /**
     * Helper: Gestisce la preselezione della sottocategoria basata sul tipo lavoro e terreno.
     * @param {Object} tipoLavoroObj - Oggetto tipo lavoro con categoriaId e sottocategoriaId
     * @param {string} categoriaPrincipaleId - ID categoria principale
     * @param {string} tipoLavoroValue - Valore (ID) del tipo lavoro da ri-impostare dopo la sincronizzazione
     */
    function handleSmartSottocategoriaSet(tipoLavoroObj, categoriaPrincipaleId, tipoLavoroValue) {
        var sottocategoriaSelect = document.getElementById('attivita-sottocategoria');
        if (!sottocategoriaSelect || sottocategoriaSelect.style.display === 'none') {
            tonyDebugLog('[Tony Smart SET_FIELD] Sottocategoria non visibile o non disponibile');
            return;
        }
        
        var sottocategoriaId = null;
        
        // Priorità 1: Se il tipo lavoro ha già una sottocategoriaId predefinita, usala
        if (tipoLavoroObj.sottocategoriaId) {
            sottocategoriaId = tipoLavoroObj.sottocategoriaId;
            tonyDebugLog('[Tony Smart SET_FIELD] Usando sottocategoriaId predefinita:', sottocategoriaId);
        } else {
            // Priorità 2: Preselezione basata sul terreno
            var terrenoSelect = document.getElementById('attivita-terreno');
            var terrenoId = terrenoSelect ? terrenoSelect.value : null;
            
            if (terrenoId) {
                // Cerca il terreno nei dati disponibili
                var terreno = null;
                if (window.attivitaState && window.attivitaState.terreniList) {
                    terreno = window.attivitaState.terreniList.find(function(t) { return t.id === terrenoId; });
                } else if (window.Tony && window.Tony.context && window.Tony.context.attivita) {
                    var terreni = window.Tony.context.attivita.terreni || [];
                    terreno = terreni.find(function(t) { return t.id === terrenoId; });
                }
                
                if (terreno && terreno.coltura) {
                    var coltura = terreno.coltura.toLowerCase();
                    var tipoLavoroNome = (tipoLavoroObj.nome || '').toLowerCase();
                    
                    // Preselezione per Vite/Frutteto → "Tra le File"
                    if ((coltura === 'vite' || coltura === 'frutteto')) {
                        var lavoriTraLeFile = ['erpicatura', 'trinciatura', 'fresatura', 'ripasso'];
                        if (lavoriTraLeFile.some(function(l) { return tipoLavoroNome.indexOf(l) !== -1; })) {
                            // Cerca ID "Tra le File" nel dropdown
                            var traLeFileOpt = Array.from(sottocategoriaSelect.options).find(function(o) {
                                return o.text && o.text.toLowerCase().indexOf('tra le file') !== -1;
                            });
                            if (traLeFileOpt) {
                                sottocategoriaId = traLeFileOpt.value;
                                tonyDebugLog('[Tony Smart SET_FIELD] Preselezione "Tra le File" per terreno Vite/Frutteto');
                            }
                        }
                    }
                    
                    // Preselezione per Seminativo → "Generale"
                    if (!sottocategoriaId && coltura === 'seminativo') {
                        var generaleOpt = Array.from(sottocategoriaSelect.options).find(function(o) {
                            return o.text && o.text.toLowerCase().indexOf('generale') !== -1;
                        });
                        if (generaleOpt) {
                            sottocategoriaId = generaleOpt.value;
                            tonyDebugLog('[Tony Smart SET_FIELD] Preselezione "Generale" per terreno Seminativo');
                        }
                    }
                }
            }
        }
        
        // Imposta sottocategoria se trovata
        if (sottocategoriaId) {
            var sottocatOpt = Array.from(sottocategoriaSelect.options).find(function(o) {
                return o.value === sottocategoriaId;
            });
            if (sottocatOpt) {
                sottocategoriaSelect.value = sottocategoriaId;
                
                // TRIGGER DELLA CASCATA: Scatena tutti gli eventi per attivare la logica gerarchica
                sottocategoriaSelect.dispatchEvent(new Event('input', { bubbles: true }));
                sottocategoriaSelect.dispatchEvent(new Event('change', { bubbles: true }));
                if (window.jQuery || window.$) {
                    var $subcat = (window.jQuery || window.$)(sottocategoriaSelect);
                    $subcat.trigger('change');
                    tonyDebugLog('[Tony Smart SET_FIELD] Trigger jQuery change per sottocategoria');
                }
                tonyDebugLog('[Tony Smart SET_FIELD] Sottocategoria impostata con trigger cascata:', sottocategoriaId);
                
                // Attendi che il dropdown tipo lavoro si aggiorni dopo il cambio sottocategoria
                setTimeout(function() {
                    // Ri-imposta il tipo lavoro selezionato (potrebbe essere stato deselezionato dal ricaricamento dropdown)
                    if (tipoLavoroValue) {
                        var tipoLavoroSelect = document.getElementById('attivita-tipo-lavoro-gerarchico');
                        if (tipoLavoroSelect) {
                            var tipoLavoroOpt = Array.from(tipoLavoroSelect.options).find(function(o) {
                                return o.value === tipoLavoroValue;
                            });
                            if (tipoLavoroOpt) {
                                tipoLavoroSelect.value = tipoLavoroValue;
                                
                                // TRIGGER DELLA CASCATA per tipo lavoro
                                tipoLavoroSelect.dispatchEvent(new Event('input', { bubbles: true }));
                                tipoLavoroSelect.dispatchEvent(new Event('change', { bubbles: true }));
                                if (window.jQuery || window.$) {
                                    var $tl = (window.jQuery || window.$)(tipoLavoroSelect);
                                    $tl.trigger('change');
                                }
                                tonyDebugLog('[Tony Smart SET_FIELD] Tipo lavoro ri-impostato dopo sincronizzazione:', tipoLavoroValue);
                            } else {
                                console.warn('[Tony Smart SET_FIELD] Tipo lavoro non più disponibile dopo cambio sottocategoria:', tipoLavoroValue);
                            }
                        }
                    }
                }, 300);
            } else {
                console.warn('[Tony Smart SET_FIELD] Sottocategoria non trovata nel dropdown:', sottocategoriaId);
            }
        } else {
            tonyDebugLog('[Tony Smart SET_FIELD] Nessuna preselezione sottocategoria disponibile');
            // Anche se non c'è sottocategoria, ri-imposta il tipo lavoro dopo un breve delay
            if (tipoLavoroValue) {
                setTimeout(function() {
                    var tipoLavoroSelect = document.getElementById('attivita-tipo-lavoro-gerarchico');
                    if (tipoLavoroSelect) {
                        var tipoLavoroOpt = Array.from(tipoLavoroSelect.options).find(function(o) {
                            return o.value === tipoLavoroValue;
                        });
                        if (tipoLavoroOpt) {
                            tipoLavoroSelect.value = tipoLavoroValue;
                            
                            // TRIGGER DELLA CASCATA per tipo lavoro
                            tipoLavoroSelect.dispatchEvent(new Event('input', { bubbles: true }));
                            tipoLavoroSelect.dispatchEvent(new Event('change', { bubbles: true }));
                            if (window.jQuery || window.$) {
                                var $tl = (window.jQuery || window.$)(tipoLavoroSelect);
                                $tl.trigger('change');
                            }
                            tonyDebugLog('[Tony Smart SET_FIELD] Tipo lavoro ri-impostato dopo sincronizzazione (senza sottocategoria):', tipoLavoroValue);
                        }
                    }
                }, 300);
            }
        }
    }

    /**
     * checkFormCompleteness è definita dentro if (sendBtn); processTonyCommand vive nello scope IIFE.
     * Bridge via window impostato quando il widget inizializza il blocco sendBtn.
     */
    function tonyCheckFormCompletenessSafe(formCtx) {
        if (typeof window.__tonyCheckFormCompleteness === 'function') {
            return window.__tonyCheckFormCompleteness(formCtx);
        }
        return { isComplete: false, missingFields: ['Contesto form Tony non ancora disponibile'] };
    }

    /** Normalizza testo per confronto hint terreno (nome/coltura) vs messaggio utente. Scope IIFE: usato da processTonyCommand. */
    function normTxtPreventivoTerrenoHint(str) {
        if (str == null || str === '') return '';
        try {
            return String(str).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9\s]/gi, ' ').replace(/\s+/g, ' ').trim();
        } catch (e) {
            return String(str).toLowerCase().replace(/[^a-z0-9\s]/gi, ' ').replace(/\s+/g, ' ').trim();
        }
    }

    var PREVENTIVO_TERRENO_HINT_STOP = {
        dobbiamo: 1, preventivo: 1, per: 1, con: 1, dalla: 1, del: 1, della: 1, delle: 1, degli: 1, deve: 1, devo: 1, essere: 1,
        fare: 1, fatto: 1, sono: 1, stato: 1, questa: 1, questo: 1, quale: 1, quelli: 1, anche: 1, solo: 1, tipo: 1, lavoro: 1,
        trinciare: 1, trinciatura: 1, trincia: 1, nostro: 1, nostri: 1, cliente: 1, conto: 1, terzi: 1, avere: 1, bisogno: 1,
        campo: 1, campi: 1, ecco: 1, qua: 1, qui: 1, nome: 1, indicami: 1, indicare: 1, quando: 1, dove: 1, come: 1, cosa: 1,
        signor: 1, signora: 1, luca: 1, marco: 1, paolo: 1, andrea: 1, giuseppe: 1,
        allora: 1, facciamo: 1, imposta: 1, procediamo: 1, salva: 1, bozza: 1, data: 1, prevista: 1, bene: 1, va: 1,
        oggi: 1, domani: 1, dopodomani: 1,
        lunedi: 1, martedi: 1, mercoledi: 1, giovedi: 1, venerdi: 1, sabato: 1, domenica: 1
    };

    function userMessageIsPreventivoScheduleHint(text) {
        if (!text || typeof text !== 'string') return false;
        var m = normTxtPreventivoTerrenoHint(text);
        if (!m) return false;
        var hasDay = /\b(lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|oggi|domani|dopodomani)\b/.test(m);
        if (!hasDay) return false;
        return /\b(allora|facciamo|imposta|procediamo|ok|salva|bozza|data|prevista)\b/.test(m) ||
            m.split(/\s+/).filter(Boolean).length <= 4;
    }

    function userMessageIsPreventivoCreateIntent(text) {
        if (!text || typeof text !== 'string') return false;
        var low = String(text).toLowerCase();
        if (/\b(crea|creare|nuovo|fare|aprire|apri)\b/.test(low) && /\bpreventiv/.test(low)) return true;
        if (/\bpreventiv\b/.test(low) && /\b(crea|creare|nuovo|fare)\b/.test(low)) return true;
        return false;
    }

    function userMessageIsShortAffirmative(text) {
        if (!text || typeof text !== 'string') return false;
        var m = normTxtPreventivoTerrenoHint(text).trim();
        if (!m || m.length > 40) return false;
        return /^(si|sì|ok|va bene|confermo|esatto|perfetto|certo)(\s|$|[,.!])/.test(m) ||
            /^(si|sì),?\s*(ok|va bene)/.test(m);
    }

    function injectPreventivoIsDateOnlyUpdate(fd) {
        if (!fd || typeof fd !== 'object') return false;
        var keys = Object.keys(fd).filter(function(k) {
            return k.indexOf('_') !== 0 && fd[k] != null && String(fd[k]).trim() !== '';
        });
        if (keys.indexOf('data-prevista') < 0) return false;
        var substantive = keys.filter(function(k) {
            return k !== 'cliente-id' && k !== 'iva' && k !== 'giorni-scadenza';
        });
        return substantive.length <= 1;
    }

    function terrenoClienteNormBlob(t) {
        if (!t || typeof t !== 'object') return '';
        return normTxtPreventivoTerrenoHint([
            t.nome, t.descrizione, t.note, t.podere,
            t.coltura, t.colturaSottocategoria, t.colturaSottoCategoria, t.colturaNome, t.nomeColtura, t.colturaCategoria
        ].join(' '));
    }

    function tokenMatchesTerrenoClienteBlob(tok, blob) {
        if (!tok || !blob) return false;
        if (blob.indexOf(tok) >= 0) return true;
        if (tok.length >= 5) {
            var pref = tok.slice(0, Math.min(6, tok.length));
            if (pref.length >= 5 && blob.indexOf(pref) >= 0) return true;
        }
        if (tok.indexOf('trebb') === 0 && /trebb/i.test(blob)) return true;
        return false;
    }

    /** Hint da campi preventivo (coltura, ecc.) + ultimo messaggio utente in chatHistory. */
    function getPreventivoTerrenoHintString(fdPrev) {
        var parts = [];
        if (fdPrev && typeof fdPrev === 'object') {
            ['coltura', 'coltura-categoria', 'lavoro-terreno'].forEach(function(k) {
                var v = fdPrev[k];
                if (v == null || v === '') return;
                var s = String(v).trim();
                if (!s) return;
                if (k === 'lavoro-terreno' && /^[a-zA-Z0-9_-]{15,}$/.test(s)) return;
                parts.push(s);
            });
            var tid = fdPrev['terreno-id'];
            if (tid != null && String(tid).trim() !== '') {
                var ts = String(tid).trim();
                if (!/^[a-zA-Z0-9_-]{15,}$/.test(ts)) parts.push(ts);
            }
        }
        var hist = (window.Tony && window.Tony.chatHistory) ? window.Tony.chatHistory : [];
        for (var i = hist.length - 1; i >= 0; i--) {
            var m = hist[i];
            if (m.role === 'user' && m.parts && m.parts[0] && m.parts[0].text) {
                var lastUserText = m.parts[0].text;
                if (!userMessageIsPreventivoScheduleHint(lastUserText) && !userMessageIsShortAffirmative(lastUserText)) {
                    parts.push(lastUserText);
                }
                break;
            }
        }
        return parts.join(' ');
    }

    /**
     * Restringe i terreni del cliente a quelli con match parziale su hint (messaggio / coltura).
     * @returns {{ listForAsk: Array, intro: string, hintTokens: string }}
     */
    function filterPreventivoTerreniForDisambiguation(listRaw, hintStr) {
        if (!listRaw || !listRaw.length) return { listForAsk: listRaw || [], intro: '', hintTokens: '' };
        var hintNorm = normTxtPreventivoTerrenoHint(hintStr);
        var toks = hintNorm.split(/\s+/).filter(function(t) {
            return t.length >= 4 && !PREVENTIVO_TERRENO_HINT_STOP[t];
        });
        var hintTokens = toks.slice(0, 4).join(', ');
        if (!toks.length) {
            return { listForAsk: listRaw, intro: '', hintTokens: '' };
        }
        var filtered = listRaw.filter(function(ter) {
            var b = terrenoClienteNormBlob(ter);
            return toks.some(function(tok) { return tokenMatchesTerrenoClienteBlob(tok, b); });
        });
        if (filtered.length >= 2) {
            return {
                listForAsk: filtered,
                intro: hintTokens ? ('Tra i terreni del cliente, questi richiamano «' + hintTokens + '»:\n') : '',
                hintTokens: hintTokens
            };
        }
        if (filtered.length === 1) {
            return {
                listForAsk: filtered,
                intro: hintTokens
                    ? ('Risulta un solo terreno compatibile con «' + hintTokens + '»:\n')
                    : 'Risulta un solo terreno compatibile con la tua richiesta:\n',
                hintTokens: hintTokens
            };
        }
        return {
            listForAsk: listRaw,
            intro: hintTokens
                ? ('Non ho trovato terreni con nome o coltura che richiamino «' + hintTokens + '»; ecco tutti i terreni del cliente:\n')
                : '',
            hintTokens: hintTokens
        };
    }

    /** Nome terreno per messaggi disambiguazione (evita coltura/ha in elenco breve). */
    function preventivoTerrenoNomeDisplay(t) {
        if (!t || typeof t !== 'object') return '';
        return String(t.nome || t.id || '').trim();
    }

    /** Una frase discorsiva adatta a chat e TTS (es. «Dobbiamo lavorare su A o B?»). */
    function buildPreventivoTerrenoChoiceQuestion(names) {
        var n = (names || []).map(function (s) { return String(s || '').trim(); }).filter(Boolean);
        if (n.length === 0) return '';
        if (n.length === 1) return 'Dobbiamo lavorare su ' + n[0] + '?';
        if (n.length === 2) return 'Dobbiamo lavorare su ' + n[0] + ' o ' + n[1] + '?';
        var last = n.pop();
        return 'Dobbiamo lavorare su ' + n.join(', ') + ' o ' + last + '?';
    }

    /**
     * Campi magazzino ancora da chiedere (da TONY_FORM_MAPPING.tonyInterviewFieldIds). Non sostituisce i required HTML per SAVE_ACTIVITY.
     */
    function tonyGetMagazzinoInterviewEmpty(formCtx, formId) {
        if (!formCtx || !formCtx.fields || !formId) return [];
        var getMap = (typeof window !== 'undefined' && window.TONY_FORM_MAPPING && window.TONY_FORM_MAPPING.getFormMap);
        var map = getMap ? window.TONY_FORM_MAPPING.getFormMap(formId) : null;
        var ids = map && map.tonyInterviewFieldIds;
        if (!ids || !ids.length) return [];
        var byId = {};
        formCtx.fields.forEach(function(f) { byId[f.id] = f; });
        if (formId === 'prodotto-form' && map.prodottoCategoriaRichiedeGiorniCarenza && map.prodottoCategoriaRichiedeGiorniCarenza.length) {
            var catF = byId['prodotto-categoria'];
            var catVal = catF && catF.value != null ? String(catF.value).trim().toLowerCase() : '';
            if (!catVal || map.prodottoCategoriaRichiedeGiorniCarenza.indexOf(catVal) < 0) {
                ids = ids.filter(function(id) { return id !== 'prodotto-giorni-carenza'; });
            }
        }
        if (formId === 'prodotto-form' && map.prodottoCategoriaRichiedeDosaggio && map.prodottoCategoriaRichiedeDosaggio.length) {
            var catD = byId['prodotto-categoria'];
            var catValD = catD && catD.value != null ? String(catD.value).trim().toLowerCase() : '';
            if (!catValD || map.prodottoCategoriaRichiedeDosaggio.indexOf(catValD) < 0) {
                ids = ids.filter(function(id) {
                    return id !== 'prodotto-dosaggio-min' && id !== 'prodotto-dosaggio-max';
                });
            }
        }
        var placeholderRe = /^(seleziona|--\s*seleziona|--\s*nessun|scegli\.\.\.|select\.\.\.)/i;
        var empty = [];
        ids.forEach(function(id) {
            var f = byId[id];
            if (!f) return;
            var v = f.value;
            var isEmpty = v == null || v === '' || String(v).trim() === '';
            var t = (f.type || '').toLowerCase();
            if (!isEmpty && (t === 'select-one' || t === 'select' || /^select/.test(t))) {
                var vl = f.valueLabel || '';
                if (vl && placeholderRe.test(String(vl).trim())) isEmpty = true;
            }
            if (isEmpty) empty.push(id);
        });
        return empty;
    }
    window.__tonyGetMagazzinoInterviewEmpty = tonyGetMagazzinoInterviewEmpty;
    window.__tonyEnrichMovimentoFormDataFromCatalog = enrichMovimentoFormDataFromCatalog;

    function tonyGetTerrenoInterviewEmpty(formCtx, formId) {
        if (!formCtx || !formCtx.fields || formId !== 'terreno-form') return [];
        var getMap = (typeof window !== 'undefined' && window.TONY_FORM_MAPPING && window.TONY_FORM_MAPPING.getFormMap);
        var map = getMap ? window.TONY_FORM_MAPPING.getFormMap(formId) : null;
        var ids = map && map.tonyInterviewFieldIds;
        if (!ids || !ids.length) return [];
        var byId = {};
        formCtx.fields.forEach(function (f) { byId[f.id] = f; });
        var placeholderRe = /^(seleziona|--\s*seleziona|--\s*nessun|scegli\.\.\.|select\.\.\.)/i;
        var empty = [];
        ids.forEach(function (id) {
            var f = byId[id];
            if (!f) return;
            var v = f.value;
            var isEmpty = v == null || v === '' || String(v).trim() === '';
            var t = (f.type || '').toLowerCase();
            if (!isEmpty && (t === 'select-one' || t === 'select' || /^select/.test(t))) {
                var vl = f.valueLabel || '';
                if (vl && placeholderRe.test(String(vl).trim())) isEmpty = true;
            }
            if (isEmpty) empty.push(id);
        });
        return empty;
    }
    window.__tonyGetTerrenoInterviewEmpty = tonyGetTerrenoInterviewEmpty;

    function tonyTerrenoInterviewLabels(formCtx, ids) {
        if (!ids || !ids.length || !formCtx || !formCtx.fields) return ids.join(', ');
        var byId = {};
        formCtx.fields.forEach(function (f) { byId[f.id] = f; });
        return ids.map(function (id) {
            var f = byId[id];
            return f ? String(f.label || id).replace(/\s*\*?\s*$/, '') : id;
        }).join(', ');
    }

    function tonyTerrenoProactiveMissingPrompt(formCtx) {
        if (!formCtx) return;
        var reqT = formCtx.requiredEmpty && formCtx.requiredEmpty.length ? formCtx.requiredEmpty : [];
        var intT = (formCtx.interviewEmpty && formCtx.interviewEmpty.length)
            ? formCtx.interviewEmpty
            : (typeof tonyGetTerrenoInterviewEmpty === 'function' ? tonyGetTerrenoInterviewEmpty(formCtx, 'terreno-form') : []);
        var missMsg;
        if (reqT.indexOf('terreno-data-scadenza-affitto') >= 0) {
            missMsg = 'Per l\'affitto serve la data di scadenza del contratto (es. 2026-12-31).';
        } else if (reqT.length) {
            missMsg = 'Mi mancano ancora: ' + tonyTerrenoInterviewLabels(formCtx, reqT) + '.';
        } else if (intT.length) {
            missMsg = 'Per completare il terreno mi servono: ' + tonyTerrenoInterviewLabels(formCtx, intT) + '.';
        } else {
            missMsg = 'Come vuoi chiamare il terreno?';
        }
        appendMessage(missMsg, 'tony');
        if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(missMsg);
    }

    function tonyScheduleTerrenoProactiveAfterInject() {
        if (window.__tonyProactiveAskTimerId) clearTimeout(window.__tonyProactiveAskTimerId);
        if (window.__tonyIdleReminderTimerId) { clearTimeout(window.__tonyIdleReminderTimerId); window.__tonyIdleReminderTimerId = null; }
        window.__tonyProactiveAskTimerId = setTimeout(function () {
            window.__tonyProactiveAskTimerId = null;
            var formCtx = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
            var modalEl = document.getElementById('terreno-modal');
            if (!formCtx || formCtx.formId !== 'terreno-form' || !modalEl || !modalEl.classList.contains('active')) return;
            var hasRequiredEmpty = formCtx.requiredEmpty && formCtx.requiredEmpty.length > 0;
            var formComplete = terrenoProactiveReadyForSave('terreno-form', !!hasRequiredEmpty);
            window.__tonyProactiveFormState = { active: true, type: formComplete ? 'ready_for_save' : 'missing_fields', formId: 'terreno-form', modalId: 'terreno-modal' };
            var idleDelayTerreno = formComplete ? 800 : IDLE_REMINDER_MS;
            window.__tonyIdleReminderTimerId = setTimeout(function () {
                window.__tonyIdleReminderTimerId = null;
                if (window.__tonyInjectionInProgress) return;
                if (isAnyTonyFormSaveConfirmPending()) return;
                var state = window.__tonyProactiveFormState;
                if (!state || !state.active) return;
                var el = document.getElementById(state.modalId);
                if (!el || !el.classList.contains('active')) { window.__tonyProactiveFormState = null; return; }
                if (state.type === 'ready_for_save' && typeof window.__tonyTriggerAskForSaveConfirmation === 'function') {
                    window.__tonyTriggerAskForSaveConfirmation();
                } else if (state.type === 'missing_fields') {
                    var fcT = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                    tonyTerrenoProactiveMissingPrompt(fcT);
                }
                window.__tonyProactiveFormState = null;
            }, idleDelayTerreno);
        }, POST_INJECT_CHECK_DELAY_MS);
    }

    function tonyScheduleMagazzinoSavePromptIfReady(formId, delayMs) {
        delayMs = typeof delayMs === 'number' ? delayMs : 800;
        setTimeout(function() {
            if (window.__tonyInjectionInProgress) return;
            if (isAnyTonyFormSaveConfirmPending()) return;
            if (!magazzinoFormReadyForTonySave(formId)) return;
            var mid = formId === 'prodotto-form' ? 'prodotto-modal' : 'movimento-modal';
            var mel = document.getElementById(mid);
            if (!mel || !mel.classList.contains('active')) return;
            if (typeof window.__tonyTriggerAskForSaveConfirmation === 'function') {
                window.__tonyTriggerAskForSaveConfirmation();
            }
        }, delayMs);
    }

    function tonyMagazzinoInterviewLabels(formCtx, ids) {
        if (!ids || !ids.length || !formCtx || !formCtx.fields) return ids.join(', ');
        var byId = {};
        formCtx.fields.forEach(function(f) { byId[f.id] = f; });
        return ids.map(function(id) {
            var f = byId[id];
            return f ? String(f.label || id).replace(/\s*\*?\s*$/, '') : id;
        }).join(', ');
    }

    /** Messaggio proattivo campi mancanti magazzino: prodotto in chat locale (no CF), movimento via CF se opzionali. */
    function tonyMagazzinoProactiveMissingPrompt(formId, fc) {
        if (!fc || !formId) return;
        var reqP = fc.requiredEmpty && fc.requiredEmpty.length ? fc.requiredEmpty : [];
        var intP = (fc.interviewEmpty && fc.interviewEmpty.length) ? fc.interviewEmpty : (typeof tonyGetMagazzinoInterviewEmpty === 'function' ? tonyGetMagazzinoInterviewEmpty(fc, formId) : []);
        var missMsg;
        if (formId === 'prodotto-form') {
            if (reqP.indexOf('prodotto-dosaggio-min') >= 0 || reqP.indexOf('prodotto-dosaggio-max') >= 0) {
                missMsg = 'Indica il dosaggio minimo e massimo per ettaro (es. dosaggio 0.5-1).';
            } else if (reqP.indexOf('prodotto-giorni-carenza') >= 0) {
                missMsg = 'Quanti giorni di carenza ha il fitofarmaco? (es. carenza 30)';
            } else {
                missMsg = reqP.length
                    ? ('Mi mancano ancora: ' + tonyMagazzinoInterviewLabels(fc, reqP) + '.')
                    : (intP.length ? ('Indica ancora ' + tonyMagazzinoInterviewLabels(fc, intP) + '.') : undefined);
            }
            if (missMsg && typeof appendMessage === 'function') {
                appendMessage(missMsg, 'tony');
                return;
            }
            if (missMsg && typeof window !== 'undefined' && typeof window.appendMessage === 'function') {
                window.appendMessage(missMsg, 'tony');
                return;
            }
        } else {
            missMsg = reqP.length
                ? ('Form movimento: obbligatori mancanti: ' + tonyMagazzinoInterviewLabels(fc, reqP) + '.')
                : (intP.length ? ('Form movimento: indica ancora ' + tonyMagazzinoInterviewLabels(fc, intP) + '.') : undefined);
        }
        if (missMsg && typeof window.__tonyTriggerAskForMissingFields === 'function') {
            window.__tonyTriggerAskForMissingFields(missMsg);
        }
    }

    /** Dopo SET_FIELD su prodotto/movimento la CF spesso non rimanda subito un turno: schedula lo stesso check proattivo di post-INJECT (debounced). */
    var MAGAZZINO_POST_SETFIELD_DEBOUNCE_MS = 2000;
    var MAGAZZINO_IDLE_AFTER_SETFIELD_SAVE_MS = 2200;

    function scheduleTonyMagazzinoProactiveAfterSetField() {
        if (window.__tonyMagazzinoSetFieldDebounceTimer) {
            clearTimeout(window.__tonyMagazzinoSetFieldDebounceTimer);
        }
        window.__tonyMagazzinoSetFieldDebounceTimer = setTimeout(function() {
            window.__tonyMagazzinoSetFieldDebounceTimer = null;
            runTonyMagazzinoProactiveFromSetField(0);
        }, MAGAZZINO_POST_SETFIELD_DEBOUNCE_MS);
    }

    function runTonyMagazzinoProactiveFromSetField(retryCount) {
        retryCount = retryCount || 0;
        if (window.__tonyInjectionInProgress) {
            if (retryCount < 10) {
                setTimeout(function() { runTonyMagazzinoProactiveFromSetField(retryCount + 1); }, 400);
            }
            return;
        }
        var fc = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
        if (!fc || (fc.formId !== 'prodotto-form' && fc.formId !== 'movimento-form')) return;
        var mid = fc.formId === 'prodotto-form' ? 'prodotto-modal' : 'movimento-modal';
        var mel = document.getElementById(mid);
        if (!mel || !mel.classList.contains('active')) return;
        if (window.__tonyProactiveAskTimerId) { clearTimeout(window.__tonyProactiveAskTimerId); window.__tonyProactiveAskTimerId = null; }
        if (window.__tonyIdleReminderTimerId) { clearTimeout(window.__tonyIdleReminderTimerId); window.__tonyIdleReminderTimerId = null; }
        var hasReq = fc.requiredEmpty && fc.requiredEmpty.length > 0;
        var complete = magazzinoProactiveReadyForSave(fc.formId, !!hasReq);
        window.__tonyProactiveFormState = { active: true, type: complete ? 'ready_for_save' : 'missing_fields', formId: fc.formId, modalId: mid };
        var idleDelay = complete ? MAGAZZINO_IDLE_AFTER_SETFIELD_SAVE_MS : IDLE_REMINDER_MS;
        window.__tonyIdleReminderTimerId = setTimeout(function() {
            window.__tonyIdleReminderTimerId = null;
            if (window.__tonyInjectionInProgress) return;
            var state = window.__tonyProactiveFormState;
            if (!state || !state.active) return;
            var el = document.getElementById(state.modalId);
            if (!el || !el.classList.contains('active')) { window.__tonyProactiveFormState = null; return; }
            var fc2 = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
            if (!fc2 || fc2.formId !== state.formId) { window.__tonyProactiveFormState = null; return; }
            var hasReq2 = fc2.requiredEmpty && fc2.requiredEmpty.length > 0;
            var complete2 = magazzinoProactiveReadyForSave(fc2.formId, !!hasReq2);
            if (complete2 && typeof window.__tonyTriggerAskForSaveConfirmation === 'function') {
                window.__tonyTriggerAskForSaveConfirmation();
            } else if (!complete2) {
                tonyMagazzinoProactiveMissingPrompt(state.formId, fc2);
            }
            window.__tonyProactiveFormState = null;
        }, idleDelay);
    }

    /**
     * Messaggio in chat + stessa domanda letta ad alta voce (Tony.speak → TTS), come SUM_COLUMN/RIASSUNTO.
     */
    function appendPreventivoTerrenoAskAndSpeak(chatText, voiceText) {
        try {
            appendMessage(String(chatText || ''), 'tony');
        } catch (_) {}
        var v = (voiceText != null && String(voiceText).trim() !== '')
            ? String(voiceText).trim()
            : String(chatText || '').replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
        if (v) {
            try {
                if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(v);
            } catch (_) {}
        }
    }

    function tonyPaintExistingTonyBubble(nextText) {
        var t = String(nextText || '').trim();
        if (!t) return;
        try {
            var root = document.getElementById('tony-messages');
            if (!root) return;
            var el = root.querySelector('.tony-msg.tony.streaming');
            if (!el) return;
            el.innerHTML = formatTonyChatHtml(t);
        } catch (ePaint) { /* ignore */ }
    }

    function tonySyncLastModelSpeech(nextText) {
        var t = String(nextText || '').trim();
        if (!t || !window.Tony || !Array.isArray(window.Tony.chatHistory)) return;
        var hist = window.Tony.chatHistory;
        for (var i = hist.length - 1; i >= 0; i--) {
            var entry = hist[i];
            if (!entry || entry.role !== 'model' || !entry.parts || !entry.parts.length) continue;
            entry.parts[0].text = t;
            return;
        }
    }

    /**
     * Elabora i comandi operativi inviati da Tony.
     * Gestisce OPEN_MODAL, SET_FIELD (input/textarea e select), CLICK_BUTTON.
     * IMPORTANTE: non chiamare mai sendMessage da qui; dopo OPEN_MODAL/SET_FIELD il widget si ferma e aspetta input utente.
     * @param {Object} data - L'oggetto comando (es. { type: 'OPEN_MODAL', id: '...' })
     */
    function processTonyCommand(data) {
        data = normalizeTonyCommand(data);
        tonyE2eRecordCommand(data);
        // tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Chiamata ricevuta');
        // tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Dati comando:', JSON.stringify(data, null, 2));
        tonyDebugLog('[Tony] Esecuzione comando:', data && data.type, data && (data.field || data.id || ''));

        if (!data || !data.type) {
            console.warn('[Tony] Comando malformato o vuoto.');
            return;
        }

        if (!isTonyAdvancedActive) {
            console.warn('[Tony] Comando bloccato: modulo Tony Avanzato non attivo.');
            showMessageInChat('Questa funzionalità richiede il modulo Tony Avanzato. Attivalo dalla pagina Abbonamento per navigare, compilare form e automatizzare operazioni. Posso spiegarti come procedere a mano.', 'tony');
            return;
        }

        var $ = window.$ || window.jQuery;
        try {
            switch (String(data.type).toUpperCase()) {
                case '_WAIT_MODAL_READY':
                    tonyDebugLog('[Tony] Attesa popolamento modal completata, proseguo con i SET_FIELD');
                    break;
                case 'INJECT_FORM_DATA':
                    // CF / modello possono usare "fields" o "fieldValues" (come OPEN_MODAL) invece di "formData"
                    (function normalizeInjectPayload(d) {
                        var alt = d.fieldValues || d.fields || (d.params && typeof d.params === 'object' && (d.params.formData || d.params.fields));
                        if (!alt || typeof alt !== 'object' || Array.isArray(alt)) return;
                        if (!d.formData || typeof d.formData !== 'object' || Array.isArray(d.formData)) {
                            d.formData = alt;
                            return;
                        }
                        var keysAlt = Object.keys(alt).filter(function(k) { return alt[k] != null && String(alt[k]).trim() !== ''; });
                        if (keysAlt.length > 0 && Object.keys(d.formData).length === 0) {
                            d.formData = alt;
                        }
                    })(data);
                    if (data.formId === 'attivita-form' || data.formId === 'lavoro-form' || data.formId === 'attivita-modal' || data.formId === 'lavoro-modal') {
                        clearMovimentoGestureState();
                    }
                    if (data.formId === 'movimento-form' && window.__tonyMovimentoIgnoreInjectBefore && data._queuedAt && data._queuedAt < window.__tonyMovimentoIgnoreInjectBefore) {
                        tonyDebugLog('[Tony] INJECT movimento scartato: appartiene al gesto precedente');
                        break;
                    }
                    if ((data.formId === 'prodotto-form' || data.formId === 'movimento-form') && data.formData && typeof data.formData === 'object') {
                        var lastMagInj = window.__tonyMagazzinoLastInject;
                        var prevMagData = (lastMagInj && lastMagInj.formData && typeof lastMagInj.formData === 'object') ? lastMagInj.formData : null;
                        if (lastMagInj && lastMagInj.formId === data.formId && (Date.now() - lastMagInj.t) < 15000 && prevMagData) {
                            data.formData = mergeMagazzinoInject(prevMagData, data.formData);
                            if (data.formId === 'movimento-form') clearStaleMovimentoDom(prevMagData, data.formData);
                            tonyDebugLog('[Tony] INJECT_FORM_DATA magazzino: merge con inject precedente (<15s)');
                        }
                        window.__tonyMagazzinoLastInject = { formId: data.formId, formData: Object.assign({}, data.formData), t: Date.now() };
                    }
                    if (data.formData && !window.TonyFormInjector) {
                        var injectRetryN = (typeof data._injectRetryCount === 'number' ? data._injectRetryCount : 0) + 1;
                        if (injectRetryN <= 10) {
                            var injectRetryCmd = Object.assign({}, data, { _injectRetryCount: injectRetryN });
                            console.warn('[Tony] INJECT_FORM_DATA: injector non pronto, retry', injectRetryN, '/10');
                            enqueueTonyCommand(injectRetryCmd, { source: 'inject-wait-injector', delayMs: 400 });
                            break;
                        }
                        console.warn('[Tony] INJECT_FORM_DATA: TonyFormInjector assente dopo retry — compilazione saltata');
                        break;
                    }
                    if (data.formData && window.TonyFormInjector) {
                        // Muto durante iniezione: disabilita timer proattivi e resetta a ogni avvio INJECT
                        if (window.__tonyProactiveAskTimerId) { clearTimeout(window.__tonyProactiveAskTimerId); window.__tonyProactiveAskTimerId = null; }
                        if (window.__tonyIdleReminderTimerId) { clearTimeout(window.__tonyIdleReminderTimerId); window.__tonyIdleReminderTimerId = null; }
                        if (window.__tonyProactiveFormState) window.__tonyProactiveFormState = null;
                        window.__tonyInjectionInProgress = true;
                        var ctx = window.Tony ? window.Tony.context : {};
                        if (data.formId === 'preventivo-form' && !document.getElementById('preventivo-form')) {
                            window.__tonyInjectionInProgress = false;
                            if (window.Tony && typeof window.Tony.triggerAction === 'function') {
                                tonyDebugLog('[Tony] INJECT_FORM_DATA: form preventivo assente, apro Nuovo Preventivo con intent pendente');
                                window.Tony.triggerAction('APRI_PAGINA', {
                                    target: 'nuovo preventivo',
                                    _tonyPendingModal: 'preventivo-form',
                                    _tonyPendingFields: (data.formData && typeof data.formData === 'object') ? data.formData : null
                                });
                            }
                            break;
                        }
                        var modalTrattamentoInjectGuard = (function() {
                            var m = document.getElementById('modal-trattamento');
                            return m && m.classList.contains('active');
                        })();
                        if (modalTrattamentoInjectGuard && (data.formId === 'attivita-form' || data.formId === 'attivita-modal')) {
                            window.__tonyInjectionInProgress = false;
                            console.warn('[Tony] INJECT attivita-form ignorato: modal Completa trattamento/concimazione attivo (evita comando errato dalla CF).');
                            break;
                        }
                        if (data.formData && typeof data.formData === 'object') {
                            var fdInj = data.formData;
                            if (data.formId === 'attivita-form' && tonyPayloadLooksLikePreventivoFormData(fdInj)) {
                                tonyDebugLog('[Tony] INJECT_FORM_DATA: attivita-form con chiavi preventivo → uso preventivo-form (anche cross-page)');
                                data.formId = 'preventivo-form';
                            }
                        }
                        if (document.getElementById('preventivo-form') && data.formData && typeof data.formData === 'object') {
                            var fdInj = data.formData;
                            if ((fdInj['data-prevista'] == null || String(fdInj['data-prevista']).trim() === '') &&
                                (fdInj['attivita-data'] != null && String(fdInj['attivita-data']).trim() !== '' ||
                                 fdInj['dataPrevista'] != null && String(fdInj['dataPrevista']).trim() !== '' ||
                                 fdInj['data_prevista'] != null && String(fdInj['data_prevista']).trim() !== '')) {
                                data.formData = Object.assign({}, fdInj);
                                if (data.formData['attivita-data'] != null && String(data.formData['attivita-data']).trim() !== '') {
                                    data.formData['data-prevista'] = data.formData['attivita-data'];
                                    delete data.formData['attivita-data'];
                                } else if (data.formData['dataPrevista'] != null && String(data.formData['dataPrevista']).trim() !== '') {
                                    data.formData['data-prevista'] = data.formData['dataPrevista'];
                                    delete data.formData['dataPrevista'];
                                } else {
                                    data.formData['data-prevista'] = data.formData['data_prevista'];
                                    delete data.formData['data_prevista'];
                                }
                                tonyDebugLog('[Tony] INJECT_FORM_DATA: alias data → data-prevista (Nuovo Preventivo)');
                                fdInj = data.formData;
                            }
                        }
                        if (data.formId === 'attivita-form' && tonyModuliAttiviIncludeManodopera() && !document.getElementById('attivita-modal')) {
                            window.__tonyInjectionInProgress = false;
                            if (getTonyFieldProfileFromContext()) {
                                var fdOraFromAtt = tonyMapAttivitaFieldsToSegnaOra(Object.assign({}, data.formData || {}));
                                if (data.formData && data.formData['attivita-tipo-lavoro'] && !fdOraFromAtt['ora-note']) {
                                    var noteAtt = String(data.formData['attivita-tipo-lavoro']);
                                    if (data.formData['attivita-ore']) noteAtt += ' — ' + data.formData['attivita-ore'] + ' ore';
                                    fdOraFromAtt['ora-note'] = noteAtt;
                                }
                                fdOraFromAtt = tonyResolveOraLavoroForQuickHours(fdOraFromAtt, tonyBuildSegnaOraUserBlobLastNUserTurns(6));
                                tonyDebugLog('[Tony] INJECT attivita-form con manodopera: profilo campo → workspace Segna ore');
                                window.Tony.triggerAction('APRI_PAGINA', {
                                    target: 'workspace campo',
                                    _tonyPendingModal: 'quick-hours-form',
                                    _tonyPendingFields: Object.keys(fdOraFromAtt).length > 0 ? fdOraFromAtt : null
                                });
                            } else {
                                tonyDebugLog('[Tony] INJECT attivita-form ignorato: manodopera attivo, profilo manager (né diario né Segna ore)');
                            }
                            break;
                        }
                        var mappedInject = (typeof TONY_FORM_MAPPING !== 'undefined' && TONY_FORM_MAPPING.getFormMap)
                            ? TONY_FORM_MAPPING.getFormMap(data.formId)
                            : null;
                        var targetModalId = (mappedInject && mappedInject.modalId)
                            ? mappedInject.modalId
                            : ((data.formId === 'lavoro-form' || data.formId === 'lavoro-modal') ? 'lavoro-modal' : (data.formId === 'attivita-form' ? 'attivita-modal' : (data.formId === 'prodotto-form' ? 'prodotto-modal' : (data.formId === 'movimento-form' ? 'movimento-modal' : (data.formId === 'terreno-form' ? 'terreno-modal' : (data.formId === 'zona-form' ? 'zona-modal' : (data.formId === 'ora-form' ? 'ora-modal' : null)))))));
                        var modalEl = targetModalId ? document.getElementById(targetModalId) : null;
                        var isModalOpen = modalEl && modalEl.classList.contains('active');
                        if (data.formId === 'terreno-form' && !document.getElementById('terreno-form')) {
                            window.__tonyInjectionInProgress = false;
                            if (window.Tony && typeof window.Tony.triggerAction === 'function') {
                                tonyDebugLog('[Tony] INJECT_FORM_DATA: form terreno assente, apro pagina Terreni con intent pendente');
                                window.Tony.triggerAction('APRI_PAGINA', {
                                    target: 'terreni',
                                    _tonyPendingModal: 'terreno-modal',
                                    _tonyPendingFields: (data.formData && typeof data.formData === 'object') ? data.formData : null
                                });
                            }
                            break;
                        }
                        if (targetModalId && !isModalOpen && data.formData && Object.keys(data.formData).length > 0) {
                            tonyDebugLog('[Tony] INJECT_FORM_DATA: modal non aperto, apro prima ' + targetModalId + ' e poi inietto');
                            window.__tonyInjectionInProgress = false;
                            enqueueTonyCommand({ type: 'OPEN_MODAL', id: targetModalId, fields: data.formData }, { source: 'inject-guard-open-first' });
                            break;
                        }
                        if (data.formId === 'lavoro-form' || data.formId === 'lavoro-modal') {
                            tonyDebugLog('[Tony] INJECT_FORM_DATA: iniezione formData lavoro');
                            if (window.Tony && typeof window.Tony.setContext === 'function') {
                                window.Tony.setContext('lavori', ctx.lavori || {});
                            }
                            var formDataToInject = data.formData;
                            var formCtxMerge = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                            var patchOnlyLavoro = false;
                            if (formCtxMerge && formCtxMerge.fields && formCtxMerge.fields.length > 0) {
                                var merged = Object.assign({}, formDataToInject);
                                formCtxMerge.fields.forEach(function(f) {
                                    var hasVal = f.value != null && (f.value === 0 || f.value !== '');
                                    if (f.id && hasVal && !(f.id in formDataToInject)) {
                                        merged[f.id] = f.value;
                                    }
                                    if (f.id && hasVal) patchOnlyLavoro = true;
                                });
                                if (Object.keys(merged).length > Object.keys(formDataToInject).length) {
                                    formDataToInject = merged;
                                    tonyDebugLog('[Tony] INJECT_FORM_DATA: merge con valori esistenti, campi totali:', Object.keys(formDataToInject).length);
                                }
                            }
                            window.TonyFormInjector.injectLavoroForm(formDataToInject, ctx, patchOnlyLavoro ? { patchOnly: true } : undefined).then(function(ok) {
                                window.__tonyInjectionInProgress = false;
                                if (ok) {
                                    tonyDebugLog('[Tony] Form lavoro iniettato con successo');
                                    window.__tonyLavoroCreationFlow = true;
                                    if (window.__tonyLavoroPersonDisambCandidates && window.__tonyLavoroPersonDisambCandidates.length > 1 &&
                                        window.TonyFormInjector && typeof window.TonyFormInjector.promptLavoroInterviewMissing === 'function') {
                                        window.TonyFormInjector.promptLavoroInterviewMissing().then(function(locDis) {
                                            if (locDis && locDis.message) {
                                                appendMessage(locDis.message, 'tony');
                                                if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(locDis.message);
                                            }
                                        });
                                    } else if (window.__tonyLavoroTerrenoDisambCandidates && window.__tonyLavoroTerrenoDisambCandidates.length > 1 &&
                                        window.TonyFormInjector && typeof window.TonyFormInjector.promptLavoroInterviewMissing === 'function') {
                                        window.TonyFormInjector.promptLavoroInterviewMissing().then(function(locDisT) {
                                            if (locDisT && locDisT.message) {
                                                appendMessage(locDisT.message, 'tony');
                                                if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(locDisT.message);
                                            }
                                        });
                                    }
                                    var formCtxAfterInj = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                                    window.__tonyLavoroInterviewPending = !!(formCtxAfterInj && formCtxAfterInj.requiredEmpty && formCtxAfterInj.requiredEmpty.length > 0);
                                    if (window.__tonyProactiveAskTimerId) clearTimeout(window.__tonyProactiveAskTimerId);
                                    if (window.__tonyIdleReminderTimerId) { clearTimeout(window.__tonyIdleReminderTimerId); window.__tonyIdleReminderTimerId = null; }
                                    function runProactiveCheckLavoro(retryCount) {
                                        retryCount = retryCount || 0;
                                        if (window.__tonyInjectionInProgress) return;
                                        var formCtx = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                                        var modalEl = document.getElementById('lavoro-modal');
                                        if (!modalEl || !modalEl.classList.contains('active')) {
                                            if (retryCount === 0) tonyDebugLog('[Tony] Timer proattivo lavoro: modal non aperto, skip');
                                            return;
                                        }
                                        if (!formCtx || !formCtx.formId) {
                                            if (retryCount < 2) {
                                                window.__tonyProactiveAskTimerId = setTimeout(function() { window.__tonyProactiveAskTimerId = null; runProactiveCheckLavoro(retryCount + 1); }, 1500);
                                                return;
                                            }
                                            tonyDebugLog('[Tony] Timer proattivo lavoro: formCtx non disponibile dopo retry, uso solo DOM per needsMacchine');
                                        }
                                        var hasRequiredEmpty = (formCtx && formCtx.requiredEmpty && formCtx.requiredEmpty.length > 0);
                                        var needsMacchine = false;
                                        var tipoEl = document.getElementById('lavoro-tipo-lavoro');
                                        var tipoVal = (tipoEl && tipoEl.options && tipoEl.options[tipoEl.selectedIndex]) ? (tipoEl.options[tipoEl.selectedIndex].text || '').toLowerCase() : '';
                                        var isMeccanico = /erpicatur|trinciatur|fresatur|pre-potatur|potatur\s+meccanica|vendemmia\s+meccanica|vangatur|raccolta\s+meccanica/.test(tipoVal)
                                            || /\bmeccanic[oa]\b/.test(tipoVal);
                                        if (isMeccanico) {
                                            var trEl = document.getElementById('lavoro-trattore');
                                            var atEl = document.getElementById('lavoro-attrezzo');
                                            needsMacchine = !trEl || !trEl.value || !atEl || !atEl.value;
                                        }
                                        var formComplete = !hasRequiredEmpty && !needsMacchine;
                                        var needsMacchineOnly = !hasRequiredEmpty && needsMacchine;
                                        var lastUpDense = tonyGetLastUserMessage();
                                        if (lastUpDense && tonyUserMessageEntityDenseForLavoro(lastUpDense) && (hasRequiredEmpty || needsMacchine)) {
                                            tonyDebugLog('[Tony] Timer proattivo lavoro: skip (messaggio entity-dense, attendo inject completo)');
                                            window.__tonyProactiveFormState = null;
                                            return;
                                        }
                                        if (!tonyShouldArmProactiveMissingFieldsAsk() && (hasRequiredEmpty || needsMacchine)) {
                                            if (!(needsMacchineOnly && tonyShouldArmProactiveMacchineAsk())) {
                                                tonyDebugLog('[Tony] Timer proattivo lavoro: skip (CF chiede già all\'utente)');
                                                window.__tonyProactiveFormState = null;
                                                return;
                                            }
                                        }
                                        window.__tonyProactiveFormState = { active: true, type: formComplete ? 'ready_for_save' : 'missing_fields', formId: 'lavoro-form', modalId: 'lavoro-modal', needsMacchineOnly: !!needsMacchineOnly };
                                        tonyDebugLog('[Tony] Timer proattivo lavoro: check eseguito, type=', window.__tonyProactiveFormState.type, 'hasRequiredEmpty=', hasRequiredEmpty, 'needsMacchine=', needsMacchine);
                                        var idleDelayLavoro = needsMacchineOnly ? MACCHINE_ONLY_ASK_DELAY_MS : (formComplete ? 800 : IDLE_REMINDER_MS);
                                        window.__tonyIdleReminderTimerId = setTimeout(function() {
                                            window.__tonyIdleReminderTimerId = null;
                                            if (window.__tonyInjectionInProgress) return;
                                            var state = window.__tonyProactiveFormState;
                                            if (!state || !state.active) return;
                                            var el = document.getElementById(state.modalId);
                                            if (!el || !el.classList.contains('active')) { window.__tonyProactiveFormState = null; return; }
                                            if (window.__tonyMacchineDisambAskedAt && Date.now() - window.__tonyMacchineDisambAskedAt < 120000) {
                                                window.__tonyProactiveFormState = null;
                                                return;
                                            }
                                            if (state.type === 'ready_for_save' && typeof window.__tonyTriggerAskForSaveConfirmation === 'function') {
                                                window.__tonyTriggerAskForSaveConfirmation();
                                            } else if (state.type === 'missing_fields') {
                                                var lastUpM = tonyGetLastUserMessage();
                                                if (state.needsMacchineOnly && lastUpM && tonyUserMentionedLavoroMacchine(lastUpM)) {
                                                    window.__tonyProactiveFormState = null;
                                                    return;
                                                }
                                                if (state.formId === 'lavoro-form' && lastUpM && tonyUserMentionedLavoroAssignee(lastUpM) && !state.needsMacchineOnly) {
                                                    var opElPro = document.getElementById('lavoro-operaio');
                                                    var capElPro = document.getElementById('lavoro-caposquadra');
                                                    var assigneeSet = (opElPro && String(opElPro.value || '').trim()) ||
                                                        (capElPro && String(capElPro.value || '').trim());
                                                    if (assigneeSet && !(window.__tonyLavoroPersonDisambCandidates &&
                                                        window.__tonyLavoroPersonDisambCandidates.length > 1)) {
                                                        window.__tonyProactiveFormState = null;
                                                        return;
                                                    }
                                                }
                                                if (window.__tonyLavoroPersonDisambCandidates && window.__tonyLavoroPersonDisambCandidates.length > 1 &&
                                                    window.TonyFormInjector && typeof window.TonyFormInjector.promptLavoroInterviewMissing === 'function') {
                                                    window.TonyFormInjector.promptLavoroInterviewMissing().then(function(locPd) {
                                                        if (locPd && locPd.message) {
                                                            appendMessage(locPd.message, 'tony');
                                                            if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(locPd.message);
                                                        }
                                                    });
                                                    window.__tonyProactiveFormState = null;
                                                    return;
                                                }
                                                if (window.__tonyLavoroTerrenoDisambCandidates && window.__tonyLavoroTerrenoDisambCandidates.length > 1 &&
                                                    window.TonyFormInjector && typeof window.TonyFormInjector.promptLavoroInterviewMissing === 'function') {
                                                    window.TonyFormInjector.promptLavoroInterviewMissing().then(function(locPt) {
                                                        if (locPt && locPt.message) {
                                                            appendMessage(locPt.message, 'tony');
                                                            if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(locPt.message);
                                                        }
                                                    });
                                                    window.__tonyProactiveFormState = null;
                                                    return;
                                                }
                                                if (state.needsMacchineOnly && window.TonyFormInjector && typeof window.TonyFormInjector.promptLavoroMacchineMissing === 'function') {
                                                    if (window.__tonyMacchineDisambAskedAt && Date.now() - window.__tonyMacchineDisambAskedAt < 12000) {
                                                        return;
                                                    }
                                                    window.TonyFormInjector.promptLavoroMacchineMissing().then(function(res) {
                                                        if (res && (res.asked || res.resolved)) return;
                                                        if (window.__tonyMacchineDisambAskedAt && Date.now() - window.__tonyMacchineDisambAskedAt < 12000) return;
                                                        if (window.TonyFormInjector && typeof window.TonyFormInjector.promptLavoroInterviewMissing === 'function') {
                                                            window.TonyFormInjector.promptLavoroInterviewMissing().then(function(loc) {
                                                                if (loc && loc.asked && loc.message) {
                                                                    appendMessage(loc.message, 'tony');
                                                                    if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(loc.message);
                                                                    return;
                                                                }
                                                                if (tonyShouldArmProactiveMacchineAsk() && typeof window.__tonyTriggerAskForMissingFields === 'function') {
                                                                    window.__tonyTriggerAskForMissingFields('Mancano solo trattore e attrezzo per questo lavoro meccanico. Quale trattore e attrezzo vuoi usare?');
                                                                }
                                                            });
                                                            return;
                                                        }
                                                        if (tonyShouldArmProactiveMacchineAsk() && typeof window.__tonyTriggerAskForMissingFields === 'function') {
                                                            window.__tonyTriggerAskForMissingFields('Mancano solo trattore e attrezzo per questo lavoro meccanico. Quale trattore e attrezzo vuoi usare?');
                                                        }
                                                    });
                                                } else if (window.TonyFormInjector && typeof window.TonyFormInjector.promptLavoroInterviewMissing === 'function') {
                                                    window.TonyFormInjector.promptLavoroInterviewMissing().then(function(loc) {
                                                        if (loc && loc.asked && loc.message) {
                                                            appendMessage(loc.message, 'tony');
                                                            if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(loc.message);
                                                            return;
                                                        }
                                                        if (typeof window.__tonyTriggerAskForMissingFields === 'function' && tonyShouldArmProactiveMissingFieldsAsk()) {
                                                            var msg = (state.needsMacchineOnly) ? 'Mancano solo trattore e attrezzo per questo lavoro meccanico. Quale trattore e attrezzo vuoi usare?' : null;
                                                            window.__tonyTriggerAskForMissingFields(msg);
                                                        }
                                                    });
                                                } else if (typeof window.__tonyTriggerAskForMissingFields === 'function' && tonyShouldArmProactiveMissingFieldsAsk()) {
                                                    var msg = (state.needsMacchineOnly) ? 'Mancano solo trattore e attrezzo per questo lavoro meccanico. Quale trattore e attrezzo vuoi usare?' : null;
                                                    window.__tonyTriggerAskForMissingFields(msg);
                                                }
                                            }
                                            window.__tonyProactiveFormState = null;
                                        }, idleDelayLavoro);
                                    }
                                    window.__tonyProactiveAskTimerId = setTimeout(function() {
                                        window.__tonyProactiveAskTimerId = null;
                                        runProactiveCheckLavoro(0);
                                    }, POST_INJECT_CHECK_DELAY_LAVORO_MS);
                                } else {
                                    console.warn('[Tony] Iniezione form lavoro fallita');
                                }
                            });
                        } else if (data.formId === 'preventivo-form') {
                            tonyDebugLog('[Tony] INJECT_FORM_DATA: iniezione formData Nuovo Preventivo');
                            var formDataPrev = data.formData;
                            var formCtxPrev = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                            if (formCtxPrev && formCtxPrev.fields && formCtxPrev.fields.length > 0) {
                                var mergedPrev = Object.assign({}, formDataPrev);
                                formCtxPrev.fields.forEach(function(f) {
                                    var hasVal = f.value != null && (f.value === 0 || f.value !== '');
                                    if (f.id && hasVal && !(f.id in formDataPrev)) {
                                        mergedPrev[f.id] = f.value;
                                    }
                                });
                                if (Object.keys(mergedPrev).length > Object.keys(formDataPrev).length) {
                                    formDataPrev = mergedPrev;
                                }
                            }
                            formDataPrev = tonyStripConflictingPreventivoLavorazione(formDataPrev);
                            window.TonyFormInjector.injectPreventivoForm(formDataPrev, ctx).then(function(ok) {
                                window.__tonyInjectionInProgress = false;
                                var dis = window.__tonyPreventivoTerrenoDisambiguation;
                                if (dis && Array.isArray(dis.options) && dis.options.length > 1) {
                                    var namesDis = dis.options.map(function (o) { return (o.nome || o.id || '').toString().trim(); }).filter(Boolean);
                                    var qDis = buildPreventivoTerrenoChoiceQuestion(namesDis);
                                    var chatDis = qDis ? qDis : 'Su quale terreno vuoi calcolare il preventivo?';
                                    appendPreventivoTerrenoAskAndSpeak(chatDis, qDis || null);
                                    // Fallback: fermati qui e attendi scelta utente, evita reminder fuorvianti.
                                    window.__tonyPreventivoTerrenoDisambiguation = null;
                                    return;
                                }
                                var fdPrev = formDataPrev;
                                function proceedPreventivoInjectRest() {
                                    window.__tonyPreventivoTerrenoDisambiguation = null;
                                    if (!ok) {
                                        console.warn('[Tony] Iniezione form preventivo fallita');
                                        return;
                                    }
                                    tonyDebugLog('[Tony] Form preventivo iniettato con successo');
                                    if (window.__tonyProactiveAskTimerId) clearTimeout(window.__tonyProactiveAskTimerId);
                                    if (window.__tonyIdleReminderTimerId) { clearTimeout(window.__tonyIdleReminderTimerId); window.__tonyIdleReminderTimerId = null; }
                                    function runProactiveCheckPreventivo(retryCount) {
                                        retryCount = retryCount || 0;
                                        var formPreventivo = document.getElementById('preventivo-form');
                                        if (!formPreventivo) {
                                            if (retryCount < 4) {
                                                window.__tonyProactiveAskTimerId = setTimeout(function() {
                                                    window.__tonyProactiveAskTimerId = null;
                                                    runProactiveCheckPreventivo(retryCount + 1);
                                                }, 1200);
                                                return;
                                            }
                                            tonyDebugLog('[Tony] Timer proattivo preventivo: #preventivo-form assente, skip');
                                            return;
                                        }
                                        var buildPrev = window.__tonyBuildTonyFormContext;
                                        var formCtxP = (buildPrev && formPreventivo)
                                            ? buildPrev(formPreventivo, formPreventivo, '', 'preventivo proactive')
                                            : (typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null);
                                        if (!formCtxP || formCtxP.formId !== 'preventivo-form') {
                                            if (retryCount < 4) {
                                                window.__tonyProactiveAskTimerId = setTimeout(function() {
                                                    window.__tonyProactiveAskTimerId = null;
                                                    runProactiveCheckPreventivo(retryCount + 1);
                                                }, 1200);
                                                return;
                                            }
                                            tonyDebugLog('[Tony] Timer proattivo preventivo: formCtx non disponibile dopo retry');
                                            return;
                                        }
                                        var reqEmpty = (formCtxP.requiredEmpty && formCtxP.requiredEmpty.slice) ? formCtxP.requiredEmpty.slice() : [];
                                        var formCompleteP = reqEmpty.length === 0;
                                        var proactiveMissingMsg = null;
                                        if (!formCompleteP) {
                                            if (reqEmpty.length === 1 && reqEmpty[0] === 'data-prevista') {
                                                proactiveMissingMsg = 'Prima di salvare serve la data prevista del lavoro. Indicala nel campo "Data prevista lavoro" o scrivila qui (es. 15 aprile 2026).';
                                            } else if (reqEmpty.indexOf('data-prevista') >= 0) {
                                                proactiveMissingMsg = 'Nel preventivo manca ancora la data prevista del lavoro; compilala nel form o indicamela nel messaggio.';
                                            }
                                        }
                                        window.__tonyProactiveFormState = {
                                            active: true,
                                            type: formCompleteP ? 'ready_for_save' : 'missing_fields',
                                            formId: 'preventivo-form',
                                            modalId: 'preventivo-form',
                                            proactiveMissingMessage: proactiveMissingMsg
                                        };
                                        tonyDebugLog('[Tony] Timer proattivo preventivo: check eseguito, type=', window.__tonyProactiveFormState.type, 'requiredEmpty=', reqEmpty);
                                        window.__tonyIdleReminderTimerId = setTimeout(function() {
                                            window.__tonyIdleReminderTimerId = null;
                                            if (window.__tonyInjectionInProgress) return;
                                            if (isAnyTonyFormSaveConfirmPending()) return;
                                            var stateP = window.__tonyProactiveFormState;
                                            if (!stateP || !stateP.active || stateP.formId !== 'preventivo-form') return;
                                            if (!document.getElementById('preventivo-form')) {
                                                window.__tonyProactiveFormState = null;
                                                return;
                                            }
                                            if (stateP.type === 'ready_for_save' && typeof window.__tonyTriggerAskForSaveConfirmation === 'function') {
                                                window.__tonyTriggerAskForSaveConfirmation();
                                            } else if (stateP.type === 'missing_fields' && typeof window.__tonyTriggerAskForMissingFields === 'function') {
                                                if (tonyShouldArmProactiveMissingFieldsAsk()) {
                                                    window.__tonyTriggerAskForMissingFields(stateP.proactiveMissingMessage);
                                                }
                                            }
                                            window.__tonyProactiveFormState = null;
                                        }, formCompleteP ? 800 : IDLE_REMINDER_MS);
                                    }
                                    window.__tonyProactiveAskTimerId = setTimeout(function() {
                                        window.__tonyProactiveAskTimerId = null;
                                        runProactiveCheckPreventivo(0);
                                    }, POST_INJECT_CHECK_DELAY_MS);
                                }
                                var cidPrev = fdPrev && fdPrev['cliente-id'];
                                var hadTerrenoPayload = fdPrev && String(fdPrev['terreno-id'] || '').trim() !== '';
                                var terElNow = document.getElementById('terreno-id');
                                var terrenoGiaSelezionato = terElNow && String(terElNow.value || '').trim() !== '';
                                if (ok && cidPrev && !hadTerrenoPayload && !terrenoGiaSelezionato && !injectPreventivoIsDateOnlyUpdate(fdPrev)) {
                                    var checkMultiTerrenoCliente = function(attempt) {
                                        attempt = attempt || 0;
                                        var ps = window.preventivoState;
                                        var listRaw = ps && Array.isArray(ps.terreni) ? ps.terreni : [];
                                        var terEl = document.getElementById('terreno-id');
                                        var terEmpty = !terEl || !String(terEl.value || '').trim();
                                        var hintStr = getPreventivoTerrenoHintString(fdPrev);
                                        var filt = filterPreventivoTerreniForDisambiguation(listRaw, hintStr);
                                        var list = filt.listForAsk;

                                        if (listRaw.length > 1 && terEmpty && list.length > 1) {
                                            var namesM = list.map(preventivoTerrenoNomeDisplay).filter(Boolean);
                                            var fullListFallback = !!(filt.intro && filt.intro.indexOf('Non ho trovato') === 0);
                                            var shortLimit = 5;
                                            if (namesM.length <= shortLimit) {
                                                var qM = buildPreventivoTerrenoChoiceQuestion(namesM);
                                                var chatM = qM;
                                                if (fullListFallback) {
                                                    chatM = filt.intro.replace(/\n/g, ' ').trim() + '\n' + qM;
                                                }
                                                appendPreventivoTerrenoAskAndSpeak(chatM, qM);
                                            } else {
                                                var elencoNomi = namesM.map(function (n) { return '- ' + n; }).join('\n');
                                                var chatLong = (filt.intro ? filt.intro : 'Per questo cliente ci sono molti terreni.\n') + elencoNomi + '\n\n' + 'Indica il nome del terreno che preferisci.';
                                                var voiceLong = 'Ci sono molti terreni per questo cliente. Leggi l\'elenco nella chat e dimmi il nome che preferisci.';
                                                appendPreventivoTerrenoAskAndSpeak(chatLong, voiceLong);
                                            }
                                            window.__tonyPreventivoTerrenoDisambiguation = null;
                                            return;
                                        }
                                        if (listRaw.length > 1 && terEmpty && list.length === 1) {
                                            var nSolo = preventivoTerrenoNomeDisplay(list[0]);
                                            var askOne = (filt.hintTokens ? ('Per «' + filt.hintTokens + '» ho trovato solo ' + nSolo + '. ') : ('Ho trovato solo ' + nSolo + '. ')) + 'Va bene? Selezionalo nel modulo Terreno o scrivilo qui.';
                                            appendPreventivoTerrenoAskAndSpeak(askOne, askOne);
                                            window.__tonyPreventivoTerrenoDisambiguation = null;
                                            return;
                                        }
                                        if (terEmpty && listRaw.length <= 1 && attempt < 10) {
                                            setTimeout(function() { checkMultiTerrenoCliente(attempt + 1); }, 400);
                                            return;
                                        }
                                        proceedPreventivoInjectRest();
                                    };
                                    checkMultiTerrenoCliente(0);
                                    return;
                                }
                                proceedPreventivoInjectRest();
                            });
                        } else if (data.formId === 'attivita-form') {
                            tonyDebugLog('[Tony] INJECT_FORM_DATA: iniezione formData attività');
                            var formDataAttivita = data.formData;
                            var formCtxAttivita = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                            if (formCtxAttivita && formCtxAttivita.fields && formCtxAttivita.fields.length > 0) {
                                var mergedAtt = Object.assign({}, formDataAttivita);
                                formCtxAttivita.fields.forEach(function(f) {
                                    var hasVal = f.value != null && (f.value === 0 || f.value !== '');
                                    if (f.id && hasVal && !(f.id in formDataAttivita)) {
                                        mergedAtt[f.id] = f.value;
                                    }
                                });
                                if (Object.keys(mergedAtt).length > Object.keys(formDataAttivita).length) {
                                    formDataAttivita = mergedAtt;
                                }
                            }
                            window.TonyFormInjector.injectAttivitaForm(formDataAttivita, ctx).then(function(ok) {
                                window.__tonyInjectionInProgress = false;
                                if (ok) {
                                    tonyDebugLog('[Tony] Form data iniettato con successo');
                                    if (window.__tonyProactiveAskTimerId) clearTimeout(window.__tonyProactiveAskTimerId);
                                    if (window.__tonyIdleReminderTimerId) { clearTimeout(window.__tonyIdleReminderTimerId); window.__tonyIdleReminderTimerId = null; }
                                    window.__tonyProactiveAskTimerId = setTimeout(function() {
                                        window.__tonyProactiveAskTimerId = null;
                                        var formCtx = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                                        var modalEl = document.getElementById('attivita-modal');
                                        if (!formCtx || !formCtx.formId || !modalEl || !modalEl.classList.contains('active')) return;
                                        var hasRequiredEmpty = formCtx.requiredEmpty && formCtx.requiredEmpty.length > 0;
                                        var formComplete = !hasRequiredEmpty;
                                        window.__tonyProactiveFormState = { active: true, type: formComplete ? 'ready_for_save' : 'missing_fields', formId: 'attivita-form', modalId: 'attivita-modal' };
                                        window.__tonyIdleReminderTimerId = setTimeout(function() {
                                            window.__tonyIdleReminderTimerId = null;
                                            if (window.__tonyInjectionInProgress) return;
                                            var state = window.__tonyProactiveFormState;
                                            if (!state || !state.active) return;
                                            var el = document.getElementById(state.modalId);
                                            if (!el || !el.classList.contains('active')) { window.__tonyProactiveFormState = null; return; }
                                            if (state.type === 'ready_for_save' && typeof window.__tonyTriggerAskForSaveConfirmation === 'function') {
                                                window.__tonyTriggerAskForSaveConfirmation();
                                            } else if (state.type === 'missing_fields' && typeof window.__tonyTriggerAskForMissingFields === 'function') {
                                                if (tonyShouldArmProactiveMissingFieldsAsk()) {
                                                    window.__tonyTriggerAskForMissingFields();
                                                }
                                            }
                                            window.__tonyProactiveFormState = null;
                                        }, IDLE_REMINDER_MS);
                                    }, POST_INJECT_CHECK_DELAY_MS);
                                } else {
                                    console.warn('[Tony] Iniezione formData fallita');
                                }
                            });
                        } else if (data.formId === 'prodotto-form') {
                            tonyDebugLog('[Tony] INJECT_FORM_DATA: iniezione formData prodotto');
                            var formDataProdotto = data.formData;
                            var formCtxProdotto = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                            if (formCtxProdotto && formCtxProdotto.fields && formCtxProdotto.fields.length > 0) {
                                var mergedPro = Object.assign({}, formDataProdotto);
                                formCtxProdotto.fields.forEach(function(f) {
                                    var hasVal = f.value != null && (f.value === 0 || f.value !== '');
                                    if (f.id && hasVal && !(f.id in formDataProdotto)) {
                                        mergedPro[f.id] = f.value;
                                    }
                                });
                                if (Object.keys(mergedPro).length > Object.keys(formDataProdotto).length) {
                                    formDataProdotto = mergedPro;
                                }
                            }
                            window.TonyFormInjector.injectProdottoForm(formDataProdotto, ctx).then(function(ok) {
                                window.__tonyInjectionInProgress = false;
                                if (ok) {
                                    tonyDebugLog('[Tony] Form prodotto iniettato con successo');
                                    if (typeof window.__tonySyncProdottoDosaggioCarenzaRequired === 'function') {
                                        window.__tonySyncProdottoDosaggioCarenzaRequired();
                                    }
                                    if (window.__tonyProactiveAskTimerId) clearTimeout(window.__tonyProactiveAskTimerId);
                                    if (window.__tonyIdleReminderTimerId) { clearTimeout(window.__tonyIdleReminderTimerId); window.__tonyIdleReminderTimerId = null; }
                                    window.__tonyProactiveAskTimerId = setTimeout(function() {
                                        window.__tonyProactiveAskTimerId = null;
                                        var formCtx = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                                        var modalEl = document.getElementById('prodotto-modal');
                                        if (!formCtx || formCtx.formId !== 'prodotto-form' || !modalEl || !modalEl.classList.contains('active')) return;
                                        var hasRequiredEmpty = formCtx.requiredEmpty && formCtx.requiredEmpty.length > 0;
                                        var formComplete = magazzinoProactiveReadyForSave('prodotto-form', !!hasRequiredEmpty);
                                        window.__tonyProactiveFormState = { active: true, type: formComplete ? 'ready_for_save' : 'missing_fields', formId: 'prodotto-form', modalId: 'prodotto-modal' };
                                        var idleDelayProdotto = formComplete ? 800 : IDLE_REMINDER_MS;
                                        window.__tonyIdleReminderTimerId = setTimeout(function() {
                                            window.__tonyIdleReminderTimerId = null;
                                            if (window.__tonyInjectionInProgress) return;
                                            if (isAnyTonyFormSaveConfirmPending()) return;
                                            var state = window.__tonyProactiveFormState;
                                            if (!state || !state.active) return;
                                            var el = document.getElementById(state.modalId);
                                            if (!el || !el.classList.contains('active')) { window.__tonyProactiveFormState = null; return; }
                                            if (state.type === 'ready_for_save' && typeof window.__tonyTriggerAskForSaveConfirmation === 'function') {
                                                window.__tonyTriggerAskForSaveConfirmation();
                                            } else if (state.type === 'missing_fields') {
                                                var fcP = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                                                tonyMagazzinoProactiveMissingPrompt('prodotto-form', fcP);
                                            }
                                            window.__tonyProactiveFormState = null;
                                        }, idleDelayProdotto);
                                    }, POST_INJECT_CHECK_DELAY_MS);
                                } else {
                                    console.warn('[Tony] Iniezione form prodotto fallita');
                                }
                            });
                        } else if (data.formId === 'movimento-form') {
                            tonyDebugLog('[Tony] INJECT_FORM_DATA: iniezione formData movimento');
                            var formDataMov = data.formData;
                            var formCtxMov = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                            if (formCtxMov && formCtxMov.fields && formCtxMov.fields.length > 0) {
                                var mergedMov = Object.assign({}, formDataMov);
                                formCtxMov.fields.forEach(function(f) {
                                    var hasVal = f.value != null && (f.value === 0 || f.value !== '');
                                    if (f.id && hasVal && !(f.id in formDataMov)) {
                                        mergedMov[f.id] = f.value;
                                    }
                                });
                                if (Object.keys(mergedMov).length > Object.keys(formDataMov).length) {
                                    formDataMov = mergedMov;
                                }
                            }
                            window.TonyFormInjector.injectMovimentoForm(formDataMov, ctx).then(function(ok) {
                                window.__tonyInjectionInProgress = false;
                                if (ok) {
                                    tonyDebugLog('[Tony] Form movimento iniettato con successo');
                                    if (window.__tonyProactiveAskTimerId) clearTimeout(window.__tonyProactiveAskTimerId);
                                    if (window.__tonyIdleReminderTimerId) { clearTimeout(window.__tonyIdleReminderTimerId); window.__tonyIdleReminderTimerId = null; }
                                    window.__tonyProactiveAskTimerId = setTimeout(function() {
                                        window.__tonyProactiveAskTimerId = null;
                                        var formCtxM = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                                        var modalMov = document.getElementById('movimento-modal');
                                        if (!formCtxM || formCtxM.formId !== 'movimento-form' || !modalMov || !modalMov.classList.contains('active')) return;
                                        var hasReqM = formCtxM.requiredEmpty && formCtxM.requiredEmpty.length > 0;
                                        var completeM = magazzinoProactiveReadyForSave('movimento-form', !!hasReqM);
                                        window.__tonyProactiveFormState = { active: true, type: completeM ? 'ready_for_save' : 'missing_fields', formId: 'movimento-form', modalId: 'movimento-modal' };
                                        var idleDelayMov = completeM ? 800 : IDLE_REMINDER_MS;
                                        window.__tonyIdleReminderTimerId = setTimeout(function() {
                                            window.__tonyIdleReminderTimerId = null;
                                            if (window.__tonyInjectionInProgress) return;
                                            if (isAnyTonyFormSaveConfirmPending()) return;
                                            var stateM = window.__tonyProactiveFormState;
                                            if (!stateM || !stateM.active) return;
                                            var elM = document.getElementById(stateM.modalId);
                                            if (!elM || !elM.classList.contains('active')) { window.__tonyProactiveFormState = null; return; }
                                            if (stateM.type === 'ready_for_save' && typeof window.__tonyTriggerAskForSaveConfirmation === 'function') {
                                                window.__tonyTriggerAskForSaveConfirmation();
                                            } else if (stateM.type === 'missing_fields' && typeof window.__tonyTriggerAskForMissingFields === 'function') {
                                                var fcMv = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                                                var reqMv = fcMv && fcMv.requiredEmpty && fcMv.requiredEmpty.length ? fcMv.requiredEmpty : [];
                                                var intMv = fcMv && fcMv.interviewEmpty && fcMv.interviewEmpty.length ? fcMv.interviewEmpty : (fcMv && typeof tonyGetMagazzinoInterviewEmpty === 'function' ? tonyGetMagazzinoInterviewEmpty(fcMv, 'movimento-form') : []);
                                                var msgM = reqMv.length
                                                    ? ('Form movimento: obbligatori mancanti: ' + tonyMagazzinoInterviewLabels(fcMv, reqMv) + '.')
                                                    : (intMv.length ? ('Form movimento: opzionali ancora da completare: ' + tonyMagazzinoInterviewLabels(fcMv, intMv) + '.') : undefined);
                                                window.__tonyTriggerAskForMissingFields(msgM);
                                            }
                                            window.__tonyProactiveFormState = null;
                                        }, idleDelayMov);
                                    }, POST_INJECT_CHECK_DELAY_MS);
                                } else {
                                    console.warn('[Tony] Iniezione form movimento fallita');
                                }
                            });
                        } else if (data.formId === 'terreno-form' || data.formId === 'terreno-modal') {
                            tonyDebugLog('[Tony] INJECT_FORM_DATA: iniezione formData terreno');
                            var formDataTerreno = data.formData;
                            var formCtxTerreno = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                            if (formCtxTerreno && formCtxTerreno.fields && formCtxTerreno.fields.length > 0) {
                                var mergedTer = Object.assign({}, formDataTerreno);
                                formCtxTerreno.fields.forEach(function (f) {
                                    var hasVal = f.value != null && (f.value === 0 || f.value !== '');
                                    if (f.id && hasVal && !(f.id in formDataTerreno)) {
                                        mergedTer[f.id] = f.value;
                                    }
                                });
                                if (Object.keys(mergedTer).length > Object.keys(formDataTerreno).length) {
                                    formDataTerreno = mergedTer;
                                }
                            }
                            if (!window.TonyFormInjector || typeof window.TonyFormInjector.injectTerrenoForm !== 'function') {
                                window.__tonyInjectionInProgress = false;
                                console.warn('[Tony] INJECT terreno-form: injector assente');
                                break;
                            }
                            window.TonyFormInjector.injectTerrenoForm(formDataTerreno, ctx).then(function (ok) {
                                window.__tonyInjectionInProgress = false;
                                if (ok) {
                                    tonyDebugLog('[Tony] Form terreno iniettato con successo');
                                    tonyScheduleTerrenoProactiveAfterInject();
                                } else {
                                    console.warn('[Tony] Iniezione form terreno fallita');
                                }
                            });
                        } else if (data.formId === 'zona-form') {
                            tonyDebugLog('[Tony] INJECT_FORM_DATA: zona-form (traccia segmento lavorato)');
                            var formDataZona = data.formData;
                            if (!document.getElementById('zona-form')) {
                                window.__tonyInjectionInProgress = false;
                                console.warn('[Tony] INJECT zona-form: form assente (apri Traccia segmento da I miei lavori).');
                                break;
                            }
                            window.TonyFormInjector.injectZonaSegmentoForm(formDataZona, ctx).then(function (ok) {
                                window.__tonyInjectionInProgress = false;
                                if (ok) tonyDebugLog('[Tony] Form zona segmento iniettato');
                                else console.warn('[Tony] Iniezione zona-form fallita');
                            });
                        } else if (data.formId === 'ora-form' || data.formId === 'field-workspace-ore-form') {
                            tonyDebugLog('[Tony] INJECT_FORM_DATA: ora-form / workspace mobile ore');
                            var formDataOra = tonySanitizeCfWorkspaceOraFormData(data.formData);
                            formDataOra = tonyResolveOraLavoroForQuickHours(formDataOra, tonyBuildSegnaOraUserBlobLastNUserTurns(6));
                            formDataOra = filtraCampiMezzoNonNominati(formDataOra, tonyBuildSegnaOraUserBlobLastNUserTurns(8));
                            if (!document.getElementById('ora-form') && !tonyResolveQuickHoursWindow()) {
                                if (getTonyFieldProfileFromContext() && tonyModuliAttiviIncludeManodopera() && window.Tony && typeof window.Tony.triggerAction === 'function') {
                                    var fdNav = (formDataOra && typeof formDataOra === 'object') ? Object.assign({}, formDataOra) : {};
                                    fdNav = tonyMapAttivitaFieldsToSegnaOra(fdNav);
                                    fdNav = tonyResolveOraLavoroForQuickHours(fdNav, tonyBuildSegnaOraUserBlobLastNUserTurns(6));
                                    window.__tonyInjectionInProgress = false;
                                    tonyDebugLog('[Tony] INJECT ora-form: form assente — navigo a workspace campo (Segna ore inline)');
                                    window.Tony.triggerAction('APRI_PAGINA', {
                                        target: 'workspace campo',
                                        _tonyPendingModal: 'quick-hours-form',
                                        _tonyPendingFields: Object.keys(fdNav).length > 0 ? fdNav : null
                                    });
                                    break;
                                }
                                if (tonyModuliAttiviIncludeManodopera() && !getTonyFieldProfileFromContext()) {
                                    window.__tonyInjectionInProgress = false;
                                    tonyDebugLog('[Tony] INJECT ora-form ignorato: Segna ore riservato a operai/caposquadra');
                                    break;
                                }
                                if (window.Tony && typeof window.Tony.triggerAction === 'function') {
                                    window.__tonyInjectionInProgress = false;
                                    tonyDebugLog('[Tony] INJECT ora-form: form assente — navigo a Segna ore standalone');
                                    window.Tony.triggerAction('APRI_PAGINA', {
                                        target: 'segnatura ore',
                                        _tonyPendingModal: 'ora-modal',
                                        _tonyPendingFields: (formDataOra && typeof formDataOra === 'object' && Object.keys(formDataOra).length > 0) ? formDataOra : null
                                    });
                                    break;
                                }
                                window.__tonyInjectionInProgress = false;
                                console.warn('[Tony] INJECT ora-form: nessun form ore nel DOM (Segna ore standalone o workspace mobile).');
                                break;
                            }
                            var qhWinOraInj = tonyResolveQuickHoursWindow();
                            var injectOraPromise;
                            if (qhWinOraInj && window.TonyFormInjector &&
                                typeof window.TonyFormInjector.injectFieldWorkspaceQuickHoursForm === 'function') {
                                injectOraPromise = window.TonyFormInjector.injectFieldWorkspaceQuickHoursForm(
                                    formDataOra, ctx, { targetWindow: qhWinOraInj }
                                );
                            } else if (window.TonyFormInjector &&
                                typeof window.TonyFormInjector.injectSegnaOraForm === 'function') {
                                injectOraPromise = window.TonyFormInjector.injectSegnaOraForm(formDataOra, ctx);
                            } else {
                                window.__tonyInjectionInProgress = false;
                                console.warn('[Tony] INJECT ora-form: injector assente');
                                break;
                            }
                            Promise.resolve(injectOraPromise).then(function (ok) {
                                window.__tonyInjectionInProgress = false;
                                if (ok) {
                                    tonyDebugLog('[Tony] Form segna ora iniettato');
                                    var cfSaveAsk = window.__tonyQuickHoursCfAskedSaveAt &&
                                        (Date.now() - window.__tonyQuickHoursCfAskedSaveAt) < 15000;
                                    if (!cfSaveAsk) tonyPromptSaveAfterQuickHoursInject();
                                } else {
                                    console.warn('[Tony] Iniezione ora-form fallita');
                                    try {
                                        var _schedFail = tonyResolveQuickHoursProactiveScheduleWindow();
                                        if (_schedFail && typeof _schedFail.__tonyScheduleQuickHoursProactiveAfterUserTurn === 'function') {
                                            _schedFail.__tonyScheduleQuickHoursProactiveAfterUserTurn();
                                        }
                                    } catch (eQh) { /* ignore */ }
                                }
                            });
                        } else if (data.formId === 'form-trattamento' || data.formId === 'trattamento-concimazione-form') {
                            var fdTratt0 = data.formData;
                            var ctxTratt0 = ctx;
                            var tryInjectTrattamento = function(attempt) {
                                attempt = attempt || 0;
                                var formTratt = document.getElementById('form-trattamento');
                                var modalTratt = document.getElementById('modal-trattamento');
                                var active = modalTratt && modalTratt.classList.contains('active');
                                if (formTratt && modalTratt && !active && attempt < 15) {
                                    setTimeout(function() { tryInjectTrattamento(attempt + 1); }, 100);
                                    return;
                                }
                                if (!formTratt || !modalTratt || !active) {
                                    window.__tonyInjectionInProgress = false;
                                    console.warn('[Tony] INJECT form-trattamento: apri prima «Completa» dalla lista concimazioni/trattamenti.');
                                    return;
                                }
                                var fdTratt = fdTratt0;
                                var formCtxTratt = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                                if (formCtxTratt && formCtxTratt.fields && fdTratt) {
                                    var mergedTratt = Object.assign({}, fdTratt);
                                    formCtxTratt.fields.forEach(function(f) {
                                        if (!f || !f.id) return;
                                        // Non copiare checkbox dal DOM se il comando Cloud Function non le ha incluse:
                                        // nel contesto `value` è spesso `false` (non spuntato) ma `hasVal` risulta true,
                                        // e si reiniettava sempre false sovrascrivendo un eventuale true dal modello.
                                        var skipCheckboxMerge =
                                            (f.id === 'trattamento-superficie-anagrafe' ||
                                                f.id === 'trattamento-prosegue-precedente' ||
                                                f.id === 'trattamento-registra-scarico-magazzino') &&
                                            !(f.id in fdTratt);
                                        if (skipCheckboxMerge) return;
                                        var hasVal = f.value != null && (f.value === 0 || f.value !== '');
                                        if (hasVal && !(f.id in fdTratt)) mergedTratt[f.id] = f.value;
                                    });
                                    if (Object.keys(mergedTratt).length > Object.keys(fdTratt).length) fdTratt = mergedTratt;
                                }
                                window.TonyFormInjector.injectTrattamentoCampoForm(fdTratt, ctxTratt0).then(function(ok) {
                                    window.__tonyInjectionInProgress = false;
                                    if (ok) tonyDebugLog('[Tony] Form trattamento campo iniettato');
                                    else console.warn('[Tony] Iniezione form trattamento campo fallita');
                                    // Nessun timer proattivo «Form completo, confermi salvataggio?» qui: dopo ~10s inviava un secondo
                                    // messaggio alla CF mentre l’utente stava ancora leggendo / rispondendo alla domanda su
                                    // anagrafe/scarico, causava inject duplicati o comandi errati (es. attivita-form). La CF
                                    // già invita a «ok salva» nel replyText; l’utente conferma quando vuole.
                                });
                            };
                            if (!document.getElementById('form-trattamento')) {
                                window.__tonyInjectionInProgress = false;
                                console.warn('[Tony] INJECT form-trattamento: form assente dalla pagina.');
                                break;
                            }
                            tryInjectTrattamento(0);
                        } else if (mappedInject && window.TonyFormInjector && typeof window.TonyFormInjector.injectForm === 'function') {
                            tonyDebugLog('[Tony] INJECT_FORM_DATA: form mappato', data.formId);
                            window.TonyFormInjector.injectForm(data.formData, mappedInject, ctx).then(function(ok) {
                                window.__tonyInjectionInProgress = false;
                                if (ok) tonyDebugLog('[Tony] Form mappato iniettato:', data.formId);
                                else console.warn('[Tony] Iniezione form mappato fallita:', data.formId);
                            });
                        } else {
                            window.__tonyInjectionInProgress = false;
                            console.warn('[Tony] INJECT_FORM_DATA: formId non supportato:', data.formId);
                        }
                    } else {
                        window.__tonyInjectionInProgress = false;
                        console.warn('[Tony] INJECT_FORM_DATA: formData vuoto o injector non caricato');
                    }
                    break;
                case 'OPEN_MODAL':
                    tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Caso OPEN_MODAL');
                    var modalId = data.id || data.target;
                    if (modalId === 'attivita-modal' || modalId === 'lavoro-modal' || modalId === 'attivita-form' || modalId === 'lavoro-form') {
                        clearMovimentoGestureState();
                    }
                    tonyDebugLog('[DEBUG CURSOR] processTonyCommand: modalId originale:', modalId);
                    
                    if (modalId && isTonyOpenModalBlockedForFieldProfile(modalId)) {
                        console.warn('[Tony] OPEN_MODAL bloccato per profilo campo:', modalId);
                        tonyNotifyFieldProfileBlocked('modal', modalId);
                        break;
                    }

                    var _mkQuick = (modalId || '').toString().toLowerCase().replace(/\s+/g, '-').replace(/_/g, '-');
                    var _isOraModalQuick = modalId === 'ora-modal' || _mkQuick === 'ora-modal' || MODAL_ID_FALLBACK[modalId] === 'ora-modal' || MODAL_ID_FALLBACK[_mkQuick] === 'ora-modal';
                    if (modalId && _isOraModalQuick && tonyResolveQuickHoursWindow()) {
                        var _oraWsFlds = (data.fields && typeof data.fields === 'object') ? tonySanitizeCfWorkspaceOraFormData(data.fields) : null;
                        if (_oraWsFlds && typeof _oraWsFlds === 'object') {
                            _oraWsFlds = tonyResolveOraLavoroForQuickHours(_oraWsFlds, tonyBuildSegnaOraUserBlobLastNUserTurns(6));
                        }
                        var _qhTwOra = tonyResolveQuickHoursWindow();
                        if (window.TonyFormInjector && typeof window.TonyFormInjector.injectFieldWorkspaceQuickHoursForm === 'function' && _qhTwOra) {
                            window.TonyFormInjector.injectFieldWorkspaceQuickHoursForm(_oraWsFlds || {}, window.Tony && window.Tony.context, { targetWindow: _qhTwOra }).then(function (okOraWs) {
                                if (okOraWs) tonyDebugLog('[Tony] Ore compilate sul form inline workspace mobile (stessa schermata Segna ore).');
                            });
                        }
                        break;
                    }
                    // Su pagine senza quick-hours (es. lavori-caposquadra embed): non usare fallback «segnatura ore» se profilo campo + manodopera — stesso meccanismo APRI_PAGINA + pending quick-hours-form del workspace mobile.
                    if (modalId) {
                        var _mkPre = (modalId || '').toString().toLowerCase().replace(/\s+/g, '-').replace(/_/g, '-');
                        var _resolvedOraEarly = MODAL_ID_FALLBACK[modalId] || MODAL_ID_FALLBACK[_mkPre] || modalId;
                        if (_resolvedOraEarly === 'ora-modal' && !tonyResolveQuickHoursWindow() && getTonyFieldProfileFromContext() && tonyModuliAttiviIncludeManodopera() && window.Tony && typeof window.Tony.triggerAction === 'function') {
                            var _oraNavFlds = (data.fields && typeof data.fields === 'object') ? Object.assign({}, data.fields) : {};
                            _oraNavFlds = tonyMapAttivitaFieldsToSegnaOra(_oraNavFlds);
                            _oraNavFlds = tonyResolveOraLavoroForQuickHours(_oraNavFlds, tonyBuildSegnaOraUserBlobLastNUserTurns(6));
                            tonyDebugLog('[Tony] OPEN_MODAL ora-modal senza form inline: navigo a workspace campo (quick-hours-form)');
                            window.Tony.triggerAction('APRI_PAGINA', {
                                target: 'workspace campo',
                                _tonyPendingModal: 'quick-hours-form',
                                _tonyPendingFields: Object.keys(_oraNavFlds).length > 0 ? _oraNavFlds : null
                            });
                            break;
                        }
                    }

                    if (modalId) {
                        var resolvedId = modalId;
                        var modalKey = (modalId || '').toString().toLowerCase().replace(/\s+/g, '-').replace(/_/g, '-');
                        tonyDebugLog('[DEBUG CURSOR] processTonyCommand: modalKey normalizzato:', modalKey);
                        
                        // Verifica se l'ID esiste nel DOM
                        var originalExists = !!document.getElementById(modalId);
                        tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Modal con ID originale esiste nel DOM:', originalExists);
                        
                        // Se attivita-modal richiesto ma non esiste (es. dashboard): Diario — salvo che i campi siano chiaramente Nuovo Preventivo (errore comune del modello).
                        if ((modalId === 'attivita-modal' || (modalKey && modalKey.indexOf('attivita') >= 0)) && !document.getElementById('attivita-modal')) {
                            var modalTrattamentoAttivo = (function() {
                                var m = document.getElementById('modal-trattamento');
                                return m && m.classList.contains('active');
                            })();
                            if (modalTrattamentoAttivo) {
                                tonyDebugLog('[Tony] OPEN_MODAL attivita-modal ignorato: aperto modal Completa trattamento/concimazione campo (usa INJECT su form-trattamento).');
                                break;
                            }
                            if (tonyOpenModalShouldRouteToPreventivo(data.fields) && window.Tony && typeof window.Tony.triggerAction === 'function') {
                                tonyDebugLog('[Tony] OPEN_MODAL attivita-modal → Nuovo Preventivo (campi preventivo o ultimo messaggio utente)');
                                window.Tony.triggerAction('APRI_PAGINA', {
                                    target: 'nuovo preventivo',
                                    _tonyPendingModal: 'preventivo-form',
                                    _tonyPendingFields: (data.fields && typeof data.fields === 'object') ? data.fields : null
                                });
                                break;
                            }
                            if (window.Tony && typeof window.Tony.triggerAction === 'function') {
                                var _fpAtt = getTonyFieldProfileFromContext();
                                var _man = tonyModuliAttiviIncludeManodopera();
                                var _pendingFields = (data.fields && typeof data.fields === 'object') ? data.fields : null;
                                if (_fpAtt && _man) {
                                    _pendingFields = tonyMapAttivitaFieldsToSegnaOra(_pendingFields || {});
                                    if (_pendingFields && _pendingFields['attivita-tipo-lavoro'] && !_pendingFields['ora-note']) {
                                        var _noteAtt = String(_pendingFields['attivita-tipo-lavoro']);
                                        if (_pendingFields['attivita-ore']) _noteAtt += ' — ' + _pendingFields['attivita-ore'] + ' ore';
                                        _pendingFields['ora-note'] = _noteAtt;
                                    }
                                    _pendingFields = tonyResolveOraLavoroForQuickHours(_pendingFields, tonyBuildSegnaOraUserBlobLastNUserTurns(6));
                                }
                                if (_man && !_fpAtt) {
                                    var _segnaOreUtente = tonyGetLastUserMessage() || tonyGetUserPromptForPendingNav();
                                    if (isTonySegnaOreIntent(_segnaOreUtente)) {
                                        tonyDebugLog('[Tony] OPEN_MODAL attivita-modal: segna ore generico, niente lavoro nuovo');
                                        window.__tonySegnaOreManagerManodoperaReply = TONY_MANODOPERA_SEGNA_ORE_MANAGER_TEXT;
                                        tonyPaintExistingTonyBubble(TONY_MANODOPERA_SEGNA_ORE_MANAGER_TEXT);
                                        break;
                                    }
                                    var _lavFields = mapDiarioFieldsToLavoro(_pendingFields);
                                    tonyDebugLog('[Tony] OPEN_MODAL attivita-modal: manodopera attivo, apro Gestione lavori');
                                    window.__tonyRewriteDiarioSpeechToGestioneLavori = true;
                                    try {
                                        var _bubbleDiario = document.querySelector('#tony-messages .tony-msg.tony.streaming');
                                        if (_bubbleDiario && /ti porto al diario/i.test(_bubbleDiario.textContent || '')) {
                                            tonyPaintExistingTonyBubble(rewriteDiarioNavSpeechForGestioneLavori(_bubbleDiario.textContent || ''));
                                        }
                                    } catch (eDiarioBubble) { /* ignore */ }
                                    window.Tony.triggerAction('APRI_PAGINA', {
                                        target: 'gestione lavori',
                                        _tonyPendingModal: 'lavoro-modal',
                                        _tonyPendingFields: _lavFields,
                                        _tonySkipConfirm: true
                                    });
                                    break;
                                }
                                var _attNavTarget = _fpAtt ? 'workspace campo' : 'attivita';
                                var _pendModal = _fpAtt ? (_man ? 'quick-hours-form' : null) : 'attivita-modal';
                                tonyDebugLog('[Tony] Modal attività non presente in questa pagina, apro', _attNavTarget);
                                window.Tony.triggerAction('APRI_PAGINA', {
                                    target: _attNavTarget,
                                    _tonyPendingModal: _pendModal,
                                    _tonyPendingFields: _pendingFields && typeof _pendingFields === 'object' && Object.keys(_pendingFields).length > 0 ? _pendingFields : null,
                                    _tonySkipConfirm: true
                                });
                                break;
                            }
                        }

                        if (modalId === 'lavoro-modal' && !document.getElementById('lavoro-modal')) {
                            if (tonyOpenModalShouldRouteToPreventivo(data.fields) && window.Tony && typeof window.Tony.triggerAction === 'function') {
                                tonyDebugLog('[Tony] OPEN_MODAL lavoro-modal → Nuovo Preventivo (campi preventivo o ultimo messaggio utente, non Gestione Lavori)');
                                window.Tony.triggerAction('APRI_PAGINA', {
                                    target: 'nuovo preventivo',
                                    _tonyPendingModal: 'preventivo-form',
                                    _tonyPendingFields: (data.fields && typeof data.fields === 'object') ? data.fields : null
                                });
                                break;
                            }
                        }

                        var wantsPreventivoPage = (
                            modalId === 'preventivo-form' ||
                            modalKey === 'preventivo-form' ||
                            modalKey === 'nuovo-preventivo' ||
                            modalKey === 'preventivo' ||
                            (modalKey.indexOf('nuovo') >= 0 && modalKey.indexOf('preventivo') >= 0)
                        );
                        if (wantsPreventivoPage) {
                            var pfOpen = document.getElementById('preventivo-form');
                            if (pfOpen) {
                                if (data.fields && typeof data.fields === 'object' && Object.keys(data.fields).length > 0 && window.TonyFormInjector) {
                                    enqueueTonyCommand({ type: 'INJECT_FORM_DATA', formId: 'preventivo-form', formData: data.fields }, { source: 'open-preventivo-on-page', delayMs: 900 });
                                }
                                break;
                            }
                            if (window.Tony && typeof window.Tony.triggerAction === 'function') {
                                tonyDebugLog('[Tony] Form preventivo non in pagina, apro Nuovo Preventivo');
                                window.Tony.triggerAction('APRI_PAGINA', {
                                    target: 'nuovo preventivo',
                                    _tonyPendingModal: 'preventivo-form',
                                    _tonyPendingFields: (data.fields && typeof data.fields === 'object') ? data.fields : null
                                });
                                break;
                            }
                        }
                        
                        if (!originalExists && (MODAL_ID_FALLBACK[modalId] || MODAL_ID_FALLBACK[modalKey])) {
                            resolvedId = MODAL_ID_FALLBACK[modalId] || MODAL_ID_FALLBACK[modalKey];
                            tonyDebugLog('[DEBUG CURSOR] processTonyCommand: ID non trovato, fallback da', modalId, '→', resolvedId);
                            tonyDebugLog('[Tony] OPEN_MODAL: ID non trovato, fallback da', modalId, '→', resolvedId);
                        }
                        
                        tonyDebugLog('[DEBUG CURSOR] processTonyCommand: resolvedId finale:', resolvedId);
                        tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Verifica esistenza modal nel DOM...');
                        var modalExists = !!document.getElementById(resolvedId);
                        tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Modal con resolvedId esiste:', modalExists);
                        
                        // Lista tutti i modal presenti nel DOM per debug
                        var allModals = document.querySelectorAll('.modal, [id*="modal"], [id*="Modal"]');
                        tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Tutti i modal trovati nel DOM:', Array.from(allModals).map(function(m) { return m.id || '(senza id)'; }));
                        
                        if (resolvedId === 'ora-modal') {
                            var decAperturaOra = tonyDecidiLavoroSegnaOre(tonyBuildSegnaOraUserBlobLastNUserTurns(6));
                            if (decAperturaOra.stato !== 'unico' || !decAperturaOra.lavoro || !decAperturaOra.lavoro.id) {
                                tonyDebugLog('[Tony] OPEN_MODAL ora-modal: lavoro non univoco, non apro il form.');
                                if (data.fields && typeof data.fields === 'object') {
                                    delete data.fields['ora-lavoro'];
                                    tonyTogliOrariDaCampi(data.fields);
                                }
                                break;
                            }
                            try { window.__tonyOraLavoroIdTurno = String(decAperturaOra.lavoro.id); } catch (eIdTurno) { /* ignore */ }
                        }
                        tonyDebugLog('[Tony] Apertura modal:', resolvedId);
                        var opened = false;
                        if (resolvedId === 'prodotto-modal') {
                            var btnNuovoProd = document.getElementById('btn-nuovo-prodotto');
                            if (btnNuovoProd) {
                                btnNuovoProd.click();
                                opened = true;
                                tonyDebugLog('[Tony] Apertura prodotto-modal via btn-nuovo-prodotto (form reset)');
                            }
                        } else if (resolvedId === 'movimento-modal') {
                            var btnNuovoMov = document.getElementById('btn-nuovo-movimento');
                            if (btnNuovoMov) {
                                btnNuovoMov.click();
                                opened = true;
                                tonyDebugLog('[Tony] Apertura movimento-modal via btn-nuovo-movimento (form reset)');
                            }
                        }
                        if (!opened && $ && $.fn && $.fn.modal) {
                            tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Uso jQuery per aprire modal');
                            var $modal = $('#' + resolvedId);
                            tonyDebugLog('[DEBUG CURSOR] processTonyCommand: jQuery selector trovato:', $modal.length, 'elementi');
                            if ($modal.length) {
                                $modal.modal('show');
                                opened = true;
                                tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Modal aperto con jQuery');
                            } else {
                                console.warn('[DEBUG CURSOR] processTonyCommand: jQuery selector non ha trovato elementi');
                            }
                        } else if (!opened) {
                            tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Uso metodo nativo per aprire modal');
                            var modalEl = document.getElementById(resolvedId);
                            tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Elemento trovato:', !!modalEl);
                            if (modalEl) {
                                modalEl.classList.add('active');
                                opened = true;
                                tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Classe "active" aggiunta al modal');
                            } else {
                                console.warn('[DEBUG CURSOR] processTonyCommand: Elemento modal non trovato con getElementById');
                            }
                        }
                        if (opened) {
                            _lastModalOpenTime = Date.now();
                            tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Modal aperto con successo, _lastModalOpenTime aggiornato');
                            if (resolvedId === 'attivita-modal') {
                                function tryOpenAttivitaModal(retries) {
                                    retries = retries || 0;
                                    if (typeof window.openAttivitaModal === 'function') {
                                        tonyDebugLog('[Tony] Inizializzo modal attività (popolamento dropdown categoria/tipi)');
                                        window.openAttivitaModal().catch(function(e) {
                                            console.warn('[Tony] openAttivitaModal fallito:', e);
                                        });
                                        enqueueTonyCommand({ type: '_WAIT_MODAL_READY' }, { source: 'post-open-attivita', delayMs: 1200 });
                                    } else if (retries < 5) {
                                        setTimeout(function() { tryOpenAttivitaModal(retries + 1); }, 300);
                                    }
                                }
                                tryOpenAttivitaModal();
                            } else if (resolvedId === 'lavoro-modal') {
                                if (typeof window.openCreaModal === 'function') {
                                    tonyDebugLog('[Tony] Inizializzo modal lavoro (popolamento dropdown)');
                                    window.__tonyLavoroCreationFlow = true;
                                    if (window.TonyFormInjector && typeof window.TonyFormInjector.resetLavoroInterviewSessionState === 'function') {
                                        window.TonyFormInjector.resetLavoroInterviewSessionState();
                                    } else {
                                        window.__tonyLavoroAssignModeConfirmed = false;
                                    }
                                    window.openCreaModal();
                                    enqueueTonyCommand({ type: '_WAIT_MODAL_READY' }, { source: 'post-open-lavoro', delayMs: 800 });
                                }
                            } else if (resolvedId === 'terreno-modal') {
                                if (typeof window.openTerrenoModal === 'function') {
                                    tonyDebugLog('[Tony] Inizializzo modal terreno (popolamento poderi/colture)');
                                    window.openTerrenoModal(null).catch(function(e) {
                                        console.warn('[Tony] openTerrenoModal fallito:', e);
                                    });
                                    enqueueTonyCommand({ type: '_WAIT_MODAL_READY' }, { source: 'post-open-terreno', delayMs: 1500 });
                                }
                            } else if (resolvedId === 'ora-modal') {
                                if (typeof window.openSegnaOraModal === 'function') {
                                    tonyDebugLog('[Tony] Inizializzo modal Segna ora (dropdown lavori)');
                                    var idOraAperto = '';
                                    try { idOraAperto = String(window.__tonyOraLavoroIdTurno || ''); } catch (eIdA) { idOraAperto = ''; }
                                    try { window.__tonySegnaOreModalApertoDaTony = true; } catch (eFlagA) { /* ignore */ }
                                    window.openSegnaOraModal(idOraAperto || null);
                                    enqueueTonyCommand({ type: '_WAIT_MODAL_READY' }, { source: 'post-open-ora', delayMs: 900 });
                                }
                            } else {
                                var openMap = (typeof TONY_FORM_MAPPING !== 'undefined' && TONY_FORM_MAPPING.getFormMap)
                                    ? TONY_FORM_MAPPING.getFormMap(resolvedId)
                                    : null;
                                if (openMap && openMap.openFn && typeof window[openMap.openFn] === 'function') {
                                    try {
                                        window[openMap.openFn](null);
                                        enqueueTonyCommand({ type: '_WAIT_MODAL_READY' }, { source: 'post-open-mapped', delayMs: 600 });
                                    } catch (eOpenMapped) {
                                        console.warn('[Tony] openFn mapping fallito:', openMap.openFn, eOpenMapped);
                                    }
                                }
                            }
                            // Supporto fields: INJECT_FORM_DATA atomico per attivita/lavoro/magazzino (evita perdita compilazione)
                            if (data.fields && typeof data.fields === 'object' && Object.keys(data.fields).length > 0) {
                                var fieldsObj = data.fields;
                                if ((resolvedId === 'attivita-modal' || resolvedId === 'lavoro-modal' || resolvedId === 'prodotto-modal' || resolvedId === 'movimento-modal' || resolvedId === 'terreno-modal' || resolvedId === 'ora-modal') && window.TonyFormInjector) {
                                    var formId = resolvedId === 'attivita-modal' ? 'attivita-form' : resolvedId === 'lavoro-modal' ? 'lavoro-form' : resolvedId === 'prodotto-modal' ? 'prodotto-form' : resolvedId === 'ora-modal' ? 'ora-form' : resolvedId === 'terreno-modal' ? 'terreno-form' : 'movimento-form';
                                    var delayMag = (resolvedId === 'prodotto-modal' || resolvedId === 'movimento-modal') ? 1200 : (resolvedId === 'terreno-modal' ? 1500 : (resolvedId === 'ora-modal' ? 1400 : (resolvedId === 'lavoro-modal' ? 350 : 1800)));
                                    enqueueTonyCommand({ type: 'INJECT_FORM_DATA', formId: formId, formData: fieldsObj }, { source: 'open-modal-fields', delayMs: delayMag });
                                } else {
                                    var formMap = (typeof TONY_FORM_MAPPING !== 'undefined' && TONY_FORM_MAPPING.getFormMap) ? TONY_FORM_MAPPING.getFormMap(resolvedId) : null;
                                    var fieldOrder = (formMap && formMap.injectionOrder) ? formMap.injectionOrder : (resolvedId === 'terreno-modal' ? ['terreno-nome', 'terreno-superficie', 'terreno-coltura-categoria', 'terreno-coltura', 'terreno-podere', 'terreno-tipo-possesso', 'terreno-data-scadenza-affitto', 'terreno-canone-affitto', 'terreno-note'] : Object.keys(fieldsObj));
                                    var idx = 0;
                                    for (var i = 0; i < fieldOrder.length; i++) {
                                        var fk = fieldOrder[i];
                                        if (fieldsObj[fk] != null && fieldsObj[fk] !== '') {
                                            enqueueTonyCommand({ type: 'SET_FIELD', field: fk, value: String(fieldsObj[fk]) }, { source: 'open-modal-fields', delayMs: 1600 + (idx * 250) });
                                            idx++;
                                        }
                                    }
                                }
                            }
                            // Magazzino: OPEN_MODAL senza campi compilabili → stessi timer del post-INJECT (Tony deve chiedere nome, ecc.)
                            var magOpenFields = data.fields && typeof data.fields === 'object' ? data.fields : null;
                            var hasMagazzinoOpenPayload = magOpenFields && Object.keys(magOpenFields).some(function(k) {
                                var vv = magOpenFields[k];
                                return vv != null && String(vv).trim() !== '';
                            });
                            if ((resolvedId === 'prodotto-modal' || resolvedId === 'movimento-modal') && !hasMagazzinoOpenPayload) {
                                var fidMagOpen = resolvedId === 'prodotto-modal' ? 'prodotto-form' : 'movimento-form';
                                var midMagOpen = resolvedId;
                                if (window.__tonyProactiveAskTimerId) clearTimeout(window.__tonyProactiveAskTimerId);
                                if (window.__tonyIdleReminderTimerId) { clearTimeout(window.__tonyIdleReminderTimerId); window.__tonyIdleReminderTimerId = null; }
                                window.__tonyProactiveAskTimerId = setTimeout(function() {
                                    window.__tonyProactiveAskTimerId = null;
                                    if (window.__tonyInjectionInProgress) return;
                                    var gcfMag = window.__tonyGetCurrentFormContext;
                                    var fcMagOpen = typeof gcfMag === 'function' ? gcfMag() : null;
                                    var mElMagOpen = document.getElementById(midMagOpen);
                                    if (!fcMagOpen || fcMagOpen.formId !== fidMagOpen || !mElMagOpen || !mElMagOpen.classList.contains('active')) return;
                                    var hasReqMagOpen = fcMagOpen.requiredEmpty && fcMagOpen.requiredEmpty.length > 0;
                                    var doneMagOpen = magazzinoProactiveReadyForSave(fidMagOpen, !!hasReqMagOpen);
                                    window.__tonyProactiveFormState = { active: true, type: doneMagOpen ? 'ready_for_save' : 'missing_fields', formId: fidMagOpen, modalId: midMagOpen };
                                    window.__tonyIdleReminderTimerId = setTimeout(function() {
                                        window.__tonyIdleReminderTimerId = null;
                                        if (window.__tonyInjectionInProgress) return;
                                        var stMagOpen = window.__tonyProactiveFormState;
                                        if (!stMagOpen || !stMagOpen.active) return;
                                        var elMagOpen2 = document.getElementById(stMagOpen.modalId);
                                        if (!elMagOpen2 || !elMagOpen2.classList.contains('active')) { window.__tonyProactiveFormState = null; return; }
                                        var gcfMag2 = window.__tonyGetCurrentFormContext;
                                        var fcMag2 = typeof gcfMag2 === 'function' ? gcfMag2() : null;
                                        var reqMag2 = fcMag2 && fcMag2.requiredEmpty && fcMag2.requiredEmpty.length ? fcMag2.requiredEmpty : [];
                                        var intMag2 = fcMag2 && fcMag2.interviewEmpty && fcMag2.interviewEmpty.length ? fcMag2.interviewEmpty : (fcMag2 && typeof tonyGetMagazzinoInterviewEmpty === 'function' ? tonyGetMagazzinoInterviewEmpty(fcMag2, fidMagOpen) : []);
                                        if (stMagOpen.type === 'ready_for_save' && typeof window.__tonyTriggerAskForSaveConfirmation === 'function') {
                                            window.__tonyTriggerAskForSaveConfirmation();
                                        } else if (stMagOpen.type === 'missing_fields' && typeof window.__tonyTriggerAskForMissingFields === 'function') {
                                            var prefMag = fidMagOpen === 'prodotto-form' ? 'Form prodotto: ' : 'Form movimento: ';
                                            var msgMagOpen = reqMag2.length
                                                ? (prefMag + 'obbligatori mancanti: ' + tonyMagazzinoInterviewLabels(fcMag2, reqMag2) + '.')
                                                : (intMag2.length ? (prefMag + (fidMagOpen === 'prodotto-form' ? 'indica ancora ' : 'opzionali: ') + tonyMagazzinoInterviewLabels(fcMag2, intMag2) + '.') : undefined);
                                            window.__tonyTriggerAskForMissingFields(msgMagOpen);
                                        }
                                        window.__tonyProactiveFormState = null;
                                    }, IDLE_REMINDER_MS);
                                }, POST_INJECT_CHECK_DELAY_MS);
                            }
                            var terOpenFields = data.fields && typeof data.fields === 'object' ? data.fields : null;
                            var hasTerrenoOpenPayload = terOpenFields && Object.keys(terOpenFields).some(function (k) {
                                var vv = terOpenFields[k];
                                return vv != null && String(vv).trim() !== '';
                            });
                            if (resolvedId === 'terreno-modal' && !hasTerrenoOpenPayload) {
                                if (window.__tonyProactiveAskTimerId) clearTimeout(window.__tonyProactiveAskTimerId);
                                if (window.__tonyIdleReminderTimerId) { clearTimeout(window.__tonyIdleReminderTimerId); window.__tonyIdleReminderTimerId = null; }
                                window.__tonyProactiveAskTimerId = setTimeout(function () {
                                    window.__tonyProactiveAskTimerId = null;
                                    if (window.__tonyInjectionInProgress) return;
                                    var gcfTer = window.__tonyGetCurrentFormContext;
                                    var fcTerOpen = typeof gcfTer === 'function' ? gcfTer() : null;
                                    var mElTerOpen = document.getElementById('terreno-modal');
                                    if (!fcTerOpen || fcTerOpen.formId !== 'terreno-form' || !mElTerOpen || !mElTerOpen.classList.contains('active')) return;
                                    var hasReqTerOpen = fcTerOpen.requiredEmpty && fcTerOpen.requiredEmpty.length > 0;
                                    var doneTerOpen = terrenoProactiveReadyForSave('terreno-form', !!hasReqTerOpen);
                                    window.__tonyProactiveFormState = { active: true, type: doneTerOpen ? 'ready_for_save' : 'missing_fields', formId: 'terreno-form', modalId: 'terreno-modal' };
                                    window.__tonyIdleReminderTimerId = setTimeout(function () {
                                        window.__tonyIdleReminderTimerId = null;
                                        if (window.__tonyInjectionInProgress) return;
                                        var stTerOpen = window.__tonyProactiveFormState;
                                        if (!stTerOpen || !stTerOpen.active) return;
                                        var elTerOpen2 = document.getElementById(stTerOpen.modalId);
                                        if (!elTerOpen2 || !elTerOpen2.classList.contains('active')) { window.__tonyProactiveFormState = null; return; }
                                        if (stTerOpen.type === 'ready_for_save' && typeof window.__tonyTriggerAskForSaveConfirmation === 'function') {
                                            window.__tonyTriggerAskForSaveConfirmation();
                                        } else if (stTerOpen.type === 'missing_fields') {
                                            var fcTer2 = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                                            tonyTerrenoProactiveMissingPrompt(fcTer2);
                                        }
                                        window.__tonyProactiveFormState = null;
                                    }, IDLE_REMINDER_MS);
                                }, POST_INJECT_CHECK_DELAY_MS);
                            }
                            setTimeout(function() {
                                tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Timeout 500ms scaduto, modal dovrebbe essere visibile');
                                tonyDebugLog('[Tony] Modal pronto, ora i campi dovrebbero essere rilevabili.');
                            }, 500);
                        } else {
                            console.error('[DEBUG CURSOR] processTonyCommand: ERRORE - Modal NON aperto!');
                            console.error('[DEBUG CURSOR] processTonyCommand: ID provati:', modalId, resolvedId);
                            console.error('[DEBUG CURSOR] processTonyCommand: Elementi .modal presenti:', document.querySelectorAll('.modal').length);
                            console.error('[Tony] OPEN_MODAL FALLITO: modal non trovato nel DOM. ID provati:', modalId, resolvedId, 'Elementi .modal presenti:', document.querySelectorAll('.modal').length);
                            
                            // FALLBACK: Se il modal non esiste, prova ad aprire la pagina corrispondente
                            var pageMap = {
                                'attivita-modal': 'attivita',
                                'ora-modal': 'segnatura ore',
                                'lavoro-modal': 'lavori',
                                'terreno-modal': 'terreni',
                                'prodotto-modal': 'prodotti',
                                'movimento-modal': 'movimenti',
                                'cliente-modal': 'clienti',
                                'vigneto-modal': 'vigneti',
                                'frutteto-modal': 'frutteti',
                                'preventivo-form': 'nuovo preventivo'
                            };
                            
                            var pageTarget = pageMap[resolvedId] || pageMap[modalId];
                            if (pageTarget && window.Tony && typeof window.Tony.triggerAction === 'function') {
                                var pendingModalId = resolvedId;
                                var pendingTarget = pageTarget;
                                if (tonyOpenModalShouldRouteToPreventivo(data.fields) && (resolvedId === 'attivita-modal' || modalId === 'attivita-modal' || resolvedId === 'lavoro-modal' || modalId === 'lavoro-modal')) {
                                    pendingModalId = 'preventivo-form';
                                    pendingTarget = 'nuovo preventivo';
                                }
                                if (resolvedId === 'preventivo-form' || modalKey === 'preventivo-form' || modalKey === 'nuovo-preventivo') {
                                    pendingModalId = 'preventivo-form';
                                    pendingTarget = 'nuovo preventivo';
                                }
                                if ((resolvedId === 'ora-modal' || modalId === 'ora-modal') && getTonyFieldProfileFromContext() && tonyModuliAttiviIncludeManodopera()) {
                                    pendingModalId = 'quick-hours-form';
                                    pendingTarget = 'workspace campo';
                                    var _oraFbFlds = (data.fields && typeof data.fields === 'object') ? Object.assign({}, data.fields) : {};
                                    _oraFbFlds = tonyMapAttivitaFieldsToSegnaOra(_oraFbFlds);
                                    _oraFbFlds = tonyResolveOraLavoroForQuickHours(_oraFbFlds, tonyBuildSegnaOraUserBlobLastNUserTurns(6));
                                    data = Object.assign({}, data, { fields: _oraFbFlds });
                                }
                                tonyDebugLog('[Tony] Fallback: Modal non trovato, apro pagina:', pendingTarget);
                                window.Tony.triggerAction('APRI_PAGINA', {
                                    target: pendingTarget,
                                    _tonyPendingModal: pendingModalId,
                                    _tonyPendingFields: (data.fields && typeof data.fields === 'object') ? data.fields : null
                                });
                            } else {
                                console.warn('[Tony] Fallback non disponibile per modal:', resolvedId);
                            }
                        }
                    } else {
                        console.warn('[DEBUG CURSOR] processTonyCommand: OPEN_MODAL senza id o target');
                        console.warn('[Tony] OPEN_MODAL: nessun id o target fornito.');
                    }
                    break;

                case 'SET_FIELD':
                    if (data._queuedAt && window.__tonyMovimentoIgnoreInjectBefore && data._queuedAt < window.__tonyMovimentoIgnoreInjectBefore && String(data.field || '').indexOf('mov-') === 0) {
                        tonyDebugLog('[Tony] SET_FIELD movimento scartato: gesto precedente');
                        break;
                    }
                    tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Caso SET_FIELD');
                    var fieldId = data.field || data.id;
                    var value = data.value;
                    
                    // INTERCETTAZIONE SMART FILLER (Prioritaria)
                    // Se stiamo impostando il tipo lavoro gerarchico, deleghiamo SUBITO al SmartFormFiller
                    // e impediamo l'esecuzione standard che fallirebbe su un dropdown vuoto.
                    if (fieldId === 'attivita-tipo-lavoro-gerarchico' && window.SmartFormFiller) {
                        tonyDebugLog('[Tony] Intercettato SET_FIELD per SmartFormFiller:', fieldId, value);
                        var filler = new SmartFormFiller();
                        var context = window.Tony ? window.Tony.context : {};
                        
                        // Esegui in background (non blocchiamo il thread UI)
                        filler.fillField(fieldId, value, context).then(function(success) {
                            tonyDebugLog('[Tony] SmartFormFiller completato:', success);
                            if (success) {
                                // Opzionale: feedback visivo o log
                            } else {
                                console.warn('[Tony] SmartFormFiller non è riuscito a compilare il campo');
                            }
                        });
                        
                        // Interrompiamo qui il case SET_FIELD standard per questo campo
                        return; 
                    }

                    tonyDebugLog('[DEBUG CURSOR] processTonyCommand: fieldId originale:', fieldId);
                    tonyDebugLog('[DEBUG CURSOR] processTonyCommand: value:', value);
                    
                    if (fieldId) {
                        // AUTO-OPEN MODAL: Se il modal non è aperto, aprilo prima di impostare il campo
                        var targetModalId = null;
                        if (fieldId.indexOf('attivita-') === 0) targetModalId = 'attivita-modal';
                        else if (fieldId.indexOf('lavoro-') === 0) targetModalId = 'lavoro-modal';
                        else if (fieldId.indexOf('ora-') === 0) targetModalId = 'ora-modal';
                        else if (fieldId.indexOf('terreno-') === 0) targetModalId = 'terreno-modal';
                        else if (fieldId.indexOf('prodotto-') === 0) targetModalId = 'prodotto-modal';
                        else if (fieldId.indexOf('mov-') === 0) targetModalId = 'movimento-modal';
                        
                        if (targetModalId) {
                            var modal = document.getElementById(targetModalId);
                            var isModalActive = modal && (modal.classList.contains('active') || modal.style.display === 'block' || (window.jQuery && window.jQuery(modal).is(':visible')));
                            
                            if (modal && !isModalActive) {
                                tonyDebugLog('[Tony] Auto-opening modal ' + targetModalId + ' per campo ' + fieldId);
                                enqueueTonyCommand({ type: 'OPEN_MODAL', id: targetModalId }, { source: 'auto-open-modal' });
                                enqueueTonyCommand(data, { source: 'auto-retry-set-field', delayMs: 1000 });
                                return;
                            }
                            // Modal non esiste nel DOM (es. da Dashboard): naviga alla pagina e applica i campi (fallback cross-page)
                            if (!modal && targetModalId === 'attivita-modal' && window.Tony && typeof window.Tony.triggerAction === 'function') {
                                var pendingFields = {};
                                if (fieldId && value != null) pendingFields[fieldId] = value;
                                var _attNavTarget2 = getTonyFieldProfileFromContext() ? 'workspace campo' : 'attivita';
                                tonyDebugLog('[Tony] SET_FIELD su modal assente, navigo a', _attNavTarget2, 'con campi pendenti');
                                window.Tony.triggerAction('APRI_PAGINA', {
                                    target: _attNavTarget2,
                                    _tonyPendingModal: getTonyFieldProfileFromContext() ? null : 'attivita-modal',
                                    _tonyPendingFields: Object.keys(pendingFields).length > 0 ? pendingFields : null
                                });
                                return;
                            }
                            if (!modal && targetModalId === 'prodotto-modal' && window.Tony && typeof window.Tony.triggerAction === 'function') {
                                var pendingFieldsP = {};
                                if (fieldId && value != null) pendingFieldsP[fieldId] = value;
                                tonyDebugLog('[Tony] SET_FIELD su modal assente, navigo a Prodotti con campi pendenti');
                                window.Tony.triggerAction('APRI_PAGINA', {
                                    target: 'prodotti',
                                    _tonyPendingModal: 'prodotto-modal',
                                    _tonyPendingFields: Object.keys(pendingFieldsP).length > 0 ? pendingFieldsP : null
                                });
                                return;
                            }
                            if (!modal && targetModalId === 'movimento-modal' && window.Tony && typeof window.Tony.triggerAction === 'function') {
                                var pendingFieldsM = {};
                                if (fieldId && value != null) pendingFieldsM[fieldId] = value;
                                tonyDebugLog('[Tony] SET_FIELD su modal assente, navigo a Movimenti con campi pendenti');
                                window.Tony.triggerAction('APRI_PAGINA', {
                                    target: 'movimenti',
                                    _tonyPendingModal: 'movimento-modal',
                                    _tonyPendingFields: Object.keys(pendingFieldsM).length > 0 ? pendingFieldsM : null
                                });
                                return;
                            }
                            if (!modal && targetModalId === 'ora-modal' && window.Tony && typeof window.Tony.triggerAction === 'function') {
                                var pendingFieldsOra = {};
                                if (fieldId && value != null) pendingFieldsOra[fieldId] = value;
                                pendingFieldsOra = tonyMapAttivitaFieldsToSegnaOra(pendingFieldsOra);
                                pendingFieldsOra = tonyResolveOraLavoroForQuickHours(pendingFieldsOra, tonyBuildSegnaOraUserBlobLastNUserTurns(6));
                                if (getTonyFieldProfileFromContext() && tonyModuliAttiviIncludeManodopera()) {
                                    tonyDebugLog('[Tony] SET_FIELD ora-* senza modal: navigo a workspace campo (Segna ore inline)');
                                    window.Tony.triggerAction('APRI_PAGINA', {
                                        target: 'workspace campo',
                                        _tonyPendingModal: 'quick-hours-form',
                                        _tonyPendingFields: Object.keys(pendingFieldsOra).length > 0 ? pendingFieldsOra : null
                                    });
                                } else {
                                    tonyDebugLog('[Tony] SET_FIELD ora-* senza modal: navigo a Segna ore (standalone)');
                                    window.Tony.triggerAction('APRI_PAGINA', {
                                        target: 'segnatura ore',
                                        _tonyPendingModal: 'ora-modal',
                                        _tonyPendingFields: Object.keys(pendingFieldsOra).length > 0 ? pendingFieldsOra : null
                                    });
                                }
                                return;
                            }
                        }

                        if (fieldId === 'operaio' || fieldId === 'manodopera') {
                            console.warn('[DEBUG CURSOR] processTonyCommand: Campo operaio/manodopera rilevato, sposto in Note');
                            console.warn('[Tony] Tentativo di impostare operaio in modulo attività. Sposto in Note.');
                            fieldId = 'attivita-note';
                            value = (value ? 'Operaio citato: ' + value : '');
                        }
                        
                        var fieldExists = !!document.getElementById(fieldId);
                        tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Campo con ID originale esiste:', fieldExists);
                        
                        if (!fieldExists) {
                            var fieldKey = (fieldId || '').toString().toLowerCase().trim().replace(/\s+/g, '_');
                            var resolvedField = FIELD_ID_FALLBACK[fieldId] || FIELD_ID_FALLBACK[fieldKey];
                            tonyDebugLog('[DEBUG CURSOR] processTonyCommand: fieldKey normalizzato:', fieldKey);
                            tonyDebugLog('[DEBUG CURSOR] processTonyCommand: resolvedField da fallback:', resolvedField);
                            
                            if (resolvedField) {
                                tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Fallback applicato:', fieldId, '→', resolvedField);
                                tonyDebugLog('[Tony] SET_FIELD: fallback da', fieldId, '→', resolvedField);
                                fieldId = resolvedField;
                            } else {
                                console.warn('[DEBUG CURSOR] processTonyCommand: Nessun fallback trovato per fieldId:', fieldId);
                            }
                        }

                        // Delega al Form Engine quando il campo è supportato e presente nel DOM.
                        // In questo modo riduciamo i fallback hardcoded del widget.
                        if (window.SmartFormFiller && isSmartFillerEligibleField(fieldId) && document.getElementById(fieldId)) {
                            tonyDebugLog('[Tony] SET_FIELD delegato a SmartFormFiller:', fieldId, value);
                            var smartFiller = new SmartFormFiller();
                            var smartContext = window.Tony ? window.Tony.context : {};
                            smartFiller.fillField(fieldId, value, smartContext).then(function(success) {
                                if (!success) {
                                    console.warn('[Tony] SmartFormFiller fallback necessario per campo:', fieldId);
                                }
                            }).catch(function(err) {
                                console.warn('[Tony] Errore SmartFormFiller, fallback standard:', err);
                            });
                            return;
                        }
                        
                        var runSetField = function() {
                            tonyDebugLog('[DEBUG CURSOR] processTonyCommand: runSetField eseguita');
                            var el = document.getElementById(fieldId);
                            tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Elemento campo trovato:', !!el);
                            
                            if (el) {
                                tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Tipo elemento:', el.tagName, 'Tipo input:', el.type || 'N/A');
                                tonyDebugLog('[Tony] Imposto campo ' + fieldId + ' = ' + value);
                                var val = value != null ? String(value) : '';
                                
                                if (el.tagName === 'SELECT') {
                                    tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Campo è SELECT, cerco opzione...');
                                    var valLower = val.toLowerCase().trim();
                                    var opt = null;
                                    var targetValue = val; // Default: usa il valore fornito
                                    
                                    // Prima prova: match esatto per value
                                    opt = Array.from(el.options).find(function(o) {
                                        return o.value === val;
                                    });
                                    
                                    // Seconda prova: match esatto per text (MAPPA FORZATA: ID vs Testo)
                                    if (!opt) {
                                        opt = Array.from(el.options).find(function(o) {
                                            return String(o.text).trim().toLowerCase() === valLower;
                                        });
                                        if (opt) {
                                            targetValue = opt.value; // Usa l'ID corrispondente al testo trovato
                                            tonyDebugLog('[Tony SET_FIELD] Mappatura testo→ID:', val, '→', targetValue);
                                        }
                                    }
                                    
                                    // Terza prova: match parziale nel testo (es. "erpicatura" matcha "Erpicatura Tra le File")
                                    if (!opt && valLower.length >= 3) {
                                        opt = Array.from(el.options).find(function(o) {
                                            var textLower = String(o.text).trim().toLowerCase();
                                            return textLower.indexOf(valLower) !== -1 || valLower.indexOf(textLower) !== -1;
                                        });
                                        if (opt) {
                                            targetValue = opt.value; // Usa l'ID corrispondente
                                        }
                                    }
                                    
                                    // Quarta prova: match per parole chiave (es. "erpicatura" matcha qualsiasi opzione che contiene "erpicatura")
                                    if (!opt && valLower.length >= 3) {
                                        var keywords = valLower.split(/\s+/).filter(function(w) { return w.length >= 3; });
                                        if (keywords.length > 0) {
                                            opt = Array.from(el.options).find(function(o) {
                                                var textLower = String(o.text).trim().toLowerCase();
                                                return keywords.every(function(kw) {
                                                    return textLower.indexOf(kw) !== -1;
                                                });
                                            });
                                            if (opt) {
                                                targetValue = opt.value; // Usa l'ID corrispondente
                                            }
                                        }
                                    }
                                    
                                    if (opt) {
                                        tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Opzione trovata:', targetValue, opt.text);
                                        
                                        // Imposta il valore
                                        el.value = targetValue;
                                        
                                        // AGGIORNAMENTO VISIVO: Forza il browser a riconoscere il cambio valore
                                        // Alcuni browser richiedono focus/blur per aggiornare la visualizzazione del SELECT
                                        var wasFocused = document.activeElement === el;
                                        if (!wasFocused) {
                                            el.focus();
                                        }
                                        
                                        // TRIGGER DELLA CASCATA: Scatena tutti gli eventi necessari per attivare la logica gerarchica
                                        // Usa Event con cancelable: true per compatibilità con alcuni framework
                                        el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
                                        el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
                                        
                                        // Trigger anche per eventi specifici di alcuni framework UI
                                        if (window.jQuery || window.$) {
                                            var $el = (window.jQuery || window.$)(el);
                                            $el.trigger('input');
                                            $el.trigger('change');
                                            tonyDebugLog('[Tony SET_FIELD] Trigger jQuery input+change eseguito');
                                        }
                                        
                                        // AGGIORNAMENTO VISIVO: Se non era già focalizzato, rimuovi il focus per forzare refresh
                                        if (!wasFocused) {
                                            setTimeout(function() {
                                                el.blur();
                                                // VERIFICA: Controlla che il valore sia stato effettivamente impostato
                                                if (el.value === targetValue) {
                                                    tonyDebugLog('[Tony SET_FIELD] ✓ Valore SELECT verificato:', el.value, '=', opt.text);
                                                } else {
                                                    console.warn('[Tony SET_FIELD] ⚠ Valore SELECT non corrisponde! Atteso:', targetValue, 'Trovato:', el.value);
                                                }
                                            }, 10);
                                        } else {
                                            // VERIFICA immediata se già focalizzato
                                            if (el.value === targetValue) {
                                                tonyDebugLog('[Tony SET_FIELD] ✓ Valore SELECT verificato:', el.value, '=', opt.text);
                                            } else {
                                                console.warn('[Tony SET_FIELD] ⚠ Valore SELECT non corrisponde! Atteso:', targetValue, 'Trovato:', el.value);
                                            }
                                        }
                                        
                                        tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Eventi input+change+jQuery dispatchati per SELECT, valore:', targetValue);
                                        
                                        // SMART SET_FIELD: Se è il campo tipo-lavoro-gerarchico, deduci categoria e sottocategoria
                                        if (fieldId === 'attivita-tipo-lavoro-gerarchico') {
                                            setTimeout(function() {
                                                handleSmartTipoLavoroSet(targetValue, opt.text);
                                            }, 150); // Delay per permettere al DOM di aggiornarsi dopo i trigger
                                        }
                                    } else {
                                        console.warn('[DEBUG CURSOR] processTonyCommand: Opzione non trovata, imposto valore diretto:', val);
                                        
                                        // Imposta il valore
                                        el.value = targetValue;
                                        
                                        // AGGIORNAMENTO VISIVO: Forza il browser a riconoscere il cambio valore
                                        var wasFocused = document.activeElement === el;
                                        if (!wasFocused) {
                                            el.focus();
                                        }
                                        
                                        // TRIGGER DELLA CASCATA anche se non trovato
                                        el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
                                        el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
                                        
                                        if (window.jQuery || window.$) {
                                            var $el = (window.jQuery || window.$)(el);
                                            $el.trigger('input');
                                            $el.trigger('change');
                                        }
                                        
                                        // AGGIORNAMENTO VISIVO: Se non era già focalizzato, rimuovi il focus per forzare refresh
                                        if (!wasFocused) {
                                            setTimeout(function() {
                                                el.blur();
                                                // VERIFICA: Controlla che il valore sia stato effettivamente impostato
                                                if (el.value === targetValue) {
                                                    tonyDebugLog('[Tony SET_FIELD] ✓ Valore SELECT verificato (valore diretto):', el.value);
                                                } else {
                                                    console.warn('[Tony SET_FIELD] ⚠ Valore SELECT non corrisponde! Atteso:', targetValue, 'Trovato:', el.value);
                                                }
                                            }, 10);
                                        } else {
                                            // VERIFICA immediata se già focalizzato
                                            if (el.value === targetValue) {
                                                tonyDebugLog('[Tony SET_FIELD] ✓ Valore SELECT verificato (valore diretto):', el.value);
                                            } else {
                                                console.warn('[Tony SET_FIELD] ⚠ Valore SELECT non corrisponde! Atteso:', targetValue, 'Trovato:', el.value);
                                            }
                                        }
                                        
                                        // SMART SET_FIELD: Anche se non trovato, prova comunque la deduzione
                                        if (fieldId === 'attivita-tipo-lavoro-gerarchico') {
                                            setTimeout(function() {
                                                handleSmartTipoLavoroSet(targetValue, val);
                                            }, 150);
                                        }
                                    }
                                } else {
                                    tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Campo è INPUT/TEXTAREA, imposto valore:', val);
                                    el.value = val;
                                    
                                    // TRIGGER DELLA CASCATA anche per input/textarea
                                    el.dispatchEvent(new Event('input', { bubbles: true }));
                                    el.dispatchEvent(new Event('change', { bubbles: true }));
                                    if (window.jQuery || window.$) {
                                        var $el = (window.jQuery || window.$)(el);
                                        $el.trigger('change');
                                    }
                                    tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Eventi input+change+jQuery dispatchati per INPUT/TEXTAREA');
                                }
                                tonyDebugLog('[DEBUG CURSOR] processTonyCommand: SET_FIELD completato con successo');
                                if (fieldId.indexOf('prodotto-') === 0 || fieldId.indexOf('mov-') === 0) {
                                    scheduleTonyMagazzinoProactiveAfterSetField();
                                }
                            } else {
                                console.error('[DEBUG CURSOR] processTonyCommand: ERRORE - Campo non trovato nel DOM!');
                                console.error('[DEBUG CURSOR] processTonyCommand: fieldId cercato:', fieldId);
                                var allFields = document.querySelectorAll('input:not([type="hidden"]), select, textarea');
                                console.error('[DEBUG CURSOR] processTonyCommand: Campi INPUT/SELECT/TEXTAREA presenti:', allFields.length);
                                console.error('[DEBUG CURSOR] processTonyCommand: ID dei campi presenti:', Array.from(allFields).slice(0, 10).map(function(f) { return f.id || f.name || '(senza id)'; }));
                                console.error('[Tony] SET_FIELD FALLITO: campo ' + fieldId + ' non trovato nel DOM. Campi INPUT/SELECT visibili:', allFields.length);
                            }
                        };
                        
                        var timeSinceModalOpen = Date.now() - _lastModalOpenTime;
                        var delay = (timeSinceModalOpen < 600) ? 500 : 0;
                        tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Tempo da apertura modal:', timeSinceModalOpen, 'ms');
                        tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Delay applicato:', delay, 'ms');
                        
                        if (delay > 0) {
                            tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Esecuzione ritardata di', delay, 'ms');
                            setTimeout(runSetField, delay);
                        } else {
                            tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Esecuzione immediata');
                            runSetField();
                        }
                    } else {
                        console.warn('[DEBUG CURSOR] processTonyCommand: SET_FIELD senza field o id');
                        console.warn('[Tony] SET_FIELD: nessun field o id fornito.');
                    }
                    break;

                case 'SAVE_ACTIVITY':
                    tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Caso SAVE_ACTIVITY');
                    var preventivoFormEl = document.getElementById('preventivo-form');
                    var modalTrattamentoAct = (function() {
                        var m = document.getElementById('modal-trattamento');
                        return m && m.classList.contains('active');
                    })();
                    var saveValidation = null;
                    /** Modal concimazioni/trattamenti: niente schema TONY_FORM_SCHEMAS — SmartFormFiller confondeva .btn-primary «Traccia» col Salva. */
                    if (modalTrattamentoAct) {
                        saveValidation = tonyCheckFormCompletenessSafe();
                    } else if (preventivoFormEl) {
                        saveValidation = tonyCheckFormCompletenessSafe();
                    } else if (window.SmartFormFiller) {
                        try {
                            saveValidation = new SmartFormFiller().validateBeforeSave();
                        } catch (validationError) {
                            console.warn('[Tony] Save guard SmartFormFiller non disponibile, fallback al controllo widget:', validationError);
                        }
                    }

                    if (!saveValidation) {
                        saveValidation = tonyCheckFormCompletenessSafe();
                    }

                    if (!saveValidation.isComplete) {
                        console.error('[Tony] SAVE_ACTIVITY BLOCCATO: Campi obbligatori mancanti o form non pronto:', saveValidation.missingFields);
                        var isModalClosed = (saveValidation.missingFields || []).some(function(m) { return String(m).indexOf('Nessun modal') >= 0 || String(m).indexOf('Form context') >= 0; });
                        if (isModalClosed && !preventivoFormEl) {
                            var path = (window.location.pathname || '').toLowerCase();
                            var isLavoriPage = path.indexOf('lavori') >= 0 || path.indexOf('gestione-lavori') >= 0;
                            var confirmMsg = 'Attività salvata!';
                            if (isLavoriPage) confirmMsg = 'Lavoro salvato!';
                            else if (path.indexOf('prodotti') >= 0) confirmMsg = 'Prodotto salvato!';
                            else if (path.indexOf('movimenti') >= 0) confirmMsg = 'Movimento registrato!';
                            showMessageInChat(confirmMsg, 'tony');
                        } else {
                            showMessageInChat('Attenzione: non posso salvare perché ci sono campi obbligatori vuoti o non pronti: ' + saveValidation.missingFields.join(', '), 'error');
                        }
                        return;
                    }

                    // Cerca il bottone di salvataggio nel form attivo (preferisci submit reale, non primi .btn-primary tipo «Traccia»)
                    var saveBtn = null;
                    if (modalTrattamentoAct) {
                        var ftSave = document.getElementById('form-trattamento');
                        if (ftSave) saveBtn = ftSave.querySelector('button[type="submit"], .form-actions button[type="submit"]');
                    }
                    if (preventivoFormEl && !saveBtn) {
                        saveBtn = preventivoFormEl.querySelector('button[type="submit"]');
                    }
                    if (!saveBtn) saveBtn = document.querySelector('.modal.active button[type="submit"], .modal.show button[type="submit"]');
                    if (!saveBtn) saveBtn = document.querySelector('.modal.active .form-actions button[type="submit"]');
                    // Fallback specifico per moduli noti
                    if (!saveBtn) saveBtn = document.getElementById('attivita-form');
                    if (!saveBtn) saveBtn = document.getElementById('ora-form');
                    if (!saveBtn) saveBtn = document.getElementById('lavoro-form');
                    
                    if (saveBtn) {
                        tonyDebugLog('[Tony] SAVE_ACTIVITY: Clicco bottone salvataggio', saveBtn);
                        saveBtn.click();
                        // Rimuovi eventuali SAVE_ACTIVITY duplicati dalla coda (evita doppio salvataggio)
                        _tonyCommandQueue = _tonyCommandQueue.filter(function(e) { return e.command.type !== 'SAVE_ACTIVITY'; });
                    } else {
                        console.error('[Tony] SAVE_ACTIVITY: Bottone salvataggio non trovato');
                        showMessageInChat('Non trovo il tasto per salvare. Prova a cliccarlo tu.', 'tony');
                    }
                    break;

                case 'CLICK_BUTTON':
                    var btnId = data.id || data.target;
                    if (btnId) {
                        // BLOCCO DI SICUREZZA: Verifica campi required prima di salvare
                        var completeness = tonyCheckFormCompletenessSafe();
                        
                        if (!completeness.isComplete) {
                            console.error('[Tony] CLICK_BUTTON BLOCCATO: Campi required vuoti:', completeness.missingFields);
                            showMessageInChat('Attenzione: non posso salvare perché ci sono campi obbligatori vuoti: ' + completeness.missingFields.join(', '), 'error');
                            
                            // BLOCCO SPECIFICO: Se tipo-lavoro-gerarchico è vuoto, invia messaggio specifico
                            var tipoLavoroSelect = document.getElementById('attivita-tipo-lavoro-gerarchico');
                            if (tipoLavoroSelect && (!tipoLavoroSelect.value || tipoLavoroSelect.value === '')) {
                                console.error('[Tony] BLOCCO SICUREZZA CRITICO: Tipo lavoro vuoto, salvataggio impedito!');
                                
                                // Invia messaggio di errore interno a Tony (non visibile all'utente)
                                if (window.Tony && typeof window.Tony.ask === 'function') {
                                    setTimeout(function() {
                                        window.Tony.ask('ERRORE_INTERNO_WIDGET: Il campo tipo-lavoro-gerarchico è vuoto. Non posso salvare. Devo prima impostare la categoria principale e attendere che le opzioni del tipo lavoro vengano caricate dinamicamente dal form.').catch(function(err) {
                                            console.error('[Tony] Errore invio messaggio errore:', err);
                                        });
                                    }, 100);
                                }
                            }
                            
                            return; // NON eseguire il click
                        }
                        
                        var btnEl = document.getElementById(btnId);
                        if (btnEl) {
                            if (btnEl.tagName === 'FORM') {
                                var submitBtn = btnEl.querySelector('button[type="submit"], input[type="submit"]');
                                if (submitBtn) {
                                    var requiredEmpty = [];
                                    btnEl.querySelectorAll('[required]').forEach(function(f) {
                                        if (!f.value || (f.value && String(f.value).trim() === '')) {
                                            requiredEmpty.push(f.id || f.name || f.placeholder || '(senza id)');
                                        }
                                    });
                                    if (requiredEmpty.length > 0) {
                                        console.warn('[Tony] CLICK_BUTTON: campi required vuoti prima del submit:', requiredEmpty);
                                        showMessageInChat('Attenzione: non posso salvare perché ci sono campi obbligatori vuoti: ' + requiredEmpty.join(', '), 'error');
                                        return; // NON eseguire il click
                                    }
                                    if (typeof btnEl.validateForm === 'function') {
                                        btnEl.validateForm();
                                    } else if (typeof window.validateForm === 'function') {
                                        window.validateForm(btnEl);
                                    }
                                    tonyDebugLog('[Tony] Click pulsante submit:', btnId);
                                    submitBtn.click();
                                }
                            } else {
                                tonyDebugLog('[Tony] Click pulsante:', btnId);
                                btnEl.click();
                            }
                        } else if ($ && $('#' + btnId).length) {
                            var $btn = $('#' + btnId);
                            if ($btn.is('form')) {
                                $btn.find('button[type="submit"], input[type="submit"]').first().click();
                            } else {
                                $btn.click();
                            }
                        } else {
                            console.error('[Tony] CLICK_BUTTON FALLITO: pulsante/form ' + btnId + ' non trovato nel DOM. Form presenti:', document.querySelectorAll('form').length);
                        }
                    } else {
                        console.warn('[Tony] CLICK_BUTTON: nessun id o target fornito.');
                    }
                    break;

                case 'PREVENTIVO_LIST_ACTION':
                    (function () {
                        var p = data.params || data;
                        var pathPrev = (window.location.pathname || '').toLowerCase();
                        var onPrev = pathPrev.indexOf('preventivi') !== -1;
                        function notifyRes(res) {
                            if (!res || !res.message) return;
                            if (typeof window.appendMessage === 'function') {
                                window.appendMessage(res.message, res.ok ? 'tony' : 'error');
                            }
                        }
                        function run() {
                            if (typeof window.tonyPreventivoListAction !== 'function') {
                                showMessageInChat('Apri la pagina Gestione preventivi per inviare o accettare un preventivo.', 'error');
                                return;
                            }
                            window.tonyPreventivoListAction(p).then(function (res) {
                                notifyRes(res);
                            }).catch(function (e) {
                                showMessageInChat((e && e.message) ? e.message : 'Errore durante l\'azione sul preventivo.', 'error');
                            });
                        }
                        if (onPrev) {
                            run();
                            return;
                        }
                        try {
                            sessionStorage.setItem('tony_pending_preventivi_action', JSON.stringify(p));
                        } catch (e) {}
                        var urlP = getUrlForTarget('preventivi');
                        if (!urlP) {
                            showMessageInChat('Non trovo la pagina Gestione preventivi.', 'error');
                            return;
                        }
                        var labP = TONY_LABEL_MAP.preventivi || 'Gestione preventivi';
                        window.showTonyConfirmDialog('Aprire "' + labP + '" per eseguire l\'invio o l\'accettazione?').then(function (ok) {
                            if (ok) {
                                window.location.href = urlP + (urlP.indexOf('?') >= 0 ? '&' : '?') + 'tnyNotify=' + encodeURIComponent('preventivi');
                            } else {
                                try {
                                    sessionStorage.removeItem('tony_pending_preventivi_action');
                                } catch (e2) {}
                            }
                        });
                    })();
                    break;

                case 'APRI_PAGINA':
                    tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Caso APRI_PAGINA');
                    var target = (data.target || (data.params && data.params.target) || '').toString().trim();
                    target = remapTonyApriPaginaTargetForFieldProfile(target);
                    tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Target per APRI_PAGINA:', target);
                    if (target && !isRawTonyApriPaginaAllowed(target)) {
                        console.warn('[Tony] APRI_PAGINA bloccato per profilo campo:', target);
                        tonyNotifyFieldProfileBlocked('page', target);
                        break;
                    }
                    if (target && !isApriPaginaTargetAllowed(target, getModuliAttiviFromTonyContext())) {
                        console.warn('[Tony] APRI_PAGINA bloccato: modulo non attivo per target', target);
                        tonyNotifyModuleInactive(target, showMessageInChat);
                        break;
                    }
                    if (target && !isApriPaginaTargetRoleAllowed(target, getTonyUtenteRuoliForGate())) {
                        console.warn('[Tony] APRI_PAGINA bloccato: ruolo non consentito per hub trattamenti', target);
                        tonyNotifyHubTrattamentiRoleBlocked(showMessageInChat);
                        break;
                    }
                    if (target && tonyBlockApriSegnaturaIfOnFieldWorkspace(target, Object.assign({}, data, data.params && typeof data.params === 'object' ? data.params : {}))) {
                        break;
                    }
                    if (target && tonyTryOpenFieldWorkspaceSlideForApriPagina(target)) {
                        break;
                    }
                    if (target) {
                        var resolved = resolveTarget(target) || target;
                        var url = getUrlForTarget(target);
                        if (url) {
                            var label = TONY_LABEL_MAP[resolved] || resolved;
                            var urlWithNotify = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'tnyNotify=' + encodeURIComponent(resolved);
                            var apParamsNavEarly = (data.params && typeof data.params === 'object') ? Object.assign({}, data, data.params) : data;
                            if (apParamsNavEarly.clienteId) {
                                urlWithNotify += '&clienteId=' + encodeURIComponent(String(apParamsNavEarly.clienteId));
                            }
                            var extraQuery = data.query || apParamsNavEarly.query || '';
                            if (extraQuery) {
                                urlWithNotify += '&' + String(extraQuery).replace(/^\?/, '').replace(/^&/, '');
                            }
                            tonyDebugLog('[DEBUG CURSOR] processTonyCommand: URL trovato per', target, '→', urlWithNotify);
                            var runApriPaginaNavPc = function () {
                                _tonyCommandQueue.length = 0;
                                tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Navigazione, target:', resolved);
                                var apParams = (data.params && typeof data.params === 'object') ? Object.assign({}, data, data.params) : data;
                                var pendingModalPc = apParams._tonyPendingModal;
                                var pendingFieldsPc = apParams._tonyPendingFields || apParams.fields;
                                var rawTPc = (target || '').toLowerCase();
                                if (!pendingModalPc && pendingFieldsPc && typeof pendingFieldsPc === 'object' && Object.keys(pendingFieldsPc).length > 0) {
                                    if (rawTPc.indexOf('nuovo') >= 0 && rawTPc.indexOf('preventivo') >= 0) pendingModalPc = 'preventivo-form';
                                }
                                if (!pendingModalPc && rawTPc.indexOf('nuovo') >= 0 && rawTPc.indexOf('preventivo') >= 0) {
                                    pendingModalPc = 'preventivo-form';
                                }
                                if (pendingModalPc && target) {
                                    try {
                                        var rawTNavPc = (target || '').toLowerCase();
                                        var isNuovoPrevNavPc = pendingModalPc === 'preventivo-form' || (rawTNavPc.indexOf('nuovo') >= 0 && rawTNavPc.indexOf('preventivo') >= 0);
                                        var userPromptForPendingPc = isNuovoPrevNavPc ? tonyGetUserPromptForPendingNav() : '';
                                        sessionStorage.setItem('tony_pending_intent', JSON.stringify({
                                            target: target,
                                            modalId: pendingModalPc,
                                            fields: (pendingFieldsPc && typeof pendingFieldsPc === 'object') ? pendingFieldsPc : null,
                                            userPromptForPending: userPromptForPendingPc || null
                                        }));
                                        tonyDebugLog('[Tony] tony_pending_intent salvato (processTonyCommand):', pendingModalPc, target);
                                    } catch (e) { console.warn('[Tony] Impossibile salvare pending intent:', e); }
                                }
                                window.location.hash = '#' + resolved;
                                try {
                                    window.dispatchEvent(new CustomEvent('tony-navigate', { detail: { target: resolved, hash: '#' + resolved, url: urlWithNotify } }));
                                } catch (e) {}
                                window.location.href = urlWithNotify;
                            };
                            if (tonyShouldSkipApriPaginaConfirm(target, data)) {
                                runApriPaginaNavPc();
                            } else {
                                window.__tonyPendingApriPagina = { target: target, label: label };
                                window.showTonyConfirmDialog('Aprire la pagina "' + label + '"?').then(function(ok) {
                                    window.__tonyPendingApriPagina = null;
                                    window.__tonyConfirmDialogOpen = false;
                                    if (ok) runApriPaginaNavPc();
                                    else tonyDebugLog('[DEBUG CURSOR] processTonyCommand: Navigazione annullata dall\'utente');
                                });
                            }
                        } else {
                            console.warn('[DEBUG CURSOR] processTonyCommand: URL non trovato per target:', target);
                        }
                    } else {
                        console.warn('[DEBUG CURSOR] processTonyCommand: APRI_PAGINA senza target');
                    }
                    break;

                case 'SHOW_TABLE':
                    tonyDebugLog('[Tony] SHOW_TABLE: già sulla pagina lista, tabella visibile.');
                    try {
                        var tableEl = document.querySelector('.prodotti-table, .movimenti-table, .mezzi-table, .guasti-table, .scadenze-table');
                        if (tableEl) {
                            tableEl.style.animation = 'none';
                            tableEl.offsetHeight;
                            tableEl.style.animation = 'tony-highlight 0.6s ease';
                        }
                    } catch (e) {}
                    break;

                case 'FILTER_TABLE':
                    (function() {
                        var params = data.params || {};
                        if (window.currentTableData && window.currentTableData.pageType === 'lavori_caposquadra' && typeof window.applyTonyLavoriCaposquadraFilter === 'function') {
                            window.applyTonyLavoriCaposquadraFilter(params);
                            return;
                        }
                        if (window.currentTableData && window.currentTableData.pageType === 'segnatura_ore' && typeof window.applyTonySegnaturaOreFilter === 'function') {
                            window.applyTonySegnaturaOreFilter(params);
                            return;
                        }
                        if (window.currentTableData && window.currentTableData.pageType === 'field_workspace') {
                            if (typeof window.applyTonyFieldWorkspaceFilter === 'function') {
                                window.applyTonyFieldWorkspaceFilter(params);
                            } else {
                                tonyDebugLog('[Tony] FILTER_TABLE: field_workspace — filtri lista opzionali non attivi; usa il contesto items.');
                            }
                            return;
                        }
                        var pathStr = (window.location.pathname || '');
                        var pageType = (window.currentTableData && window.currentTableData.pageType) ||
                            (pathStr.indexOf('piano-stagione') !== -1 ? 'piano-stagione-vm' : pathStr.indexOf('terreni-clienti') !== -1 ? 'terreniClienti' : pathStr.indexOf('tracciabilita-consumi') !== -1 ? 'tracciabilita_consumi' : pathStr.indexOf('carburante-home') !== -1 ? 'carburante_hub' : pathStr.indexOf('vendemmia-standalone') !== -1 ? 'vendemmia' : (pathStr.indexOf('modules/vigneto') !== -1 || pathStr.indexOf('/vigneto/') !== -1) && pathStr.indexOf('concimazioni') !== -1 ? 'concimazioni_vigneto' : (pathStr.indexOf('modules/frutteto') !== -1 || pathStr.indexOf('/frutteto/') !== -1) && pathStr.indexOf('concimazioni') !== -1 ? 'concimazioni_frutteto' : pathStr.indexOf('clienti') !== -1 ? 'clienti' : pathStr.indexOf('preventivi') !== -1 ? 'preventivi' : pathStr.indexOf('tariffe') !== -1 ? 'tariffe' : pathStr.indexOf('prodotti') !== -1 ? 'prodotti' : pathStr.indexOf('movimenti') !== -1 ? 'movimenti' : pathStr.indexOf('attivita') !== -1 ? 'attivita' : (pathStr.indexOf('gestione-lavori') !== -1 || pathStr.indexOf('lavori') !== -1) ? 'lavori' : 'terreni');
                        var FILTER_KEY_MAP = {
                            attivita: { terreno: 'filter-terreno', tipoLavoro: 'filter-tipo-lavoro', coltura: 'filter-coltura', origine: 'filter-origine', dataDa: 'filter-data-da', dataA: 'filter-data-a', data: 'filter-data-da', ricerca: 'filter-ricerca' },
                            terreni: { podere: 'filter-podere', possesso: 'filter-tipo-possesso', alert: 'filter-alert', coltura: 'filter-coltura', categoria: 'filter-categoria' },
                            lavori: { stato: 'filter-stato', progresso: 'filter-progresso', caposquadra: 'filter-caposquadra', terreno: 'filter-terreno', tipo: 'filter-tipo', tipoLavoro: 'filter-tipo-lavoro', operaio: 'filter-operaio' },
                            clienti: { stato: 'filter-stato', ricerca: 'filter-search' },
                            preventivi: { stato: 'filter-stato', cliente: 'filter-cliente', categoriaLavoro: 'filter-categoria-lavoro', tipoLavoro: 'filter-tipo-lavoro', categoriaColtura: 'filter-categoria-coltura', ricerca: 'filter-search' },
                            terreniClienti: { cliente: 'filter-cliente' },
                            'piano-stagione-vm': { stato: 'filter-stato', cliente: 'filter-cliente', anno: 'filter-anno' },
                            tariffe: { tipoLavoro: 'filter-tipo-lavoro', coltura: 'filter-coltura', tipoCampo: 'filter-tipo-campo', attiva: 'filter-attiva' },
                            prodotti: { attivo: 'filter-attivo', categoria: 'filter-categoria', ricerca: 'filter-search' },
                            movimenti: { tipo: 'filter-tipo', prodotto: 'filter-prodotto' },
                            concimazioni_vigneto: { vigneto: 'filter-vigneto', anno: 'filter-anno' },
                            concimazioni_frutteto: { frutteto: 'filter-frutteto', anno: 'filter-anno' },
                            tracciabilita_consumi: { categoria: 'filter-categoria', terreno: 'filter-terreno', vista: 'filter-vista' },
                            vendemmia: { vigneto: 'filter-vigneto', varieta: 'filter-varieta', anno: 'filter-anno' },
                            seminativi: { terreno: 'filter-terreno', campagna: 'filter-campagna', coltura: 'filter-coltura', stato: 'filter-stato', ricerca: 'filter-ricerca' },
                            semina_seminativo: { campagna: 'filter-campagna', ricerca: 'filter-ricerca' },
                            lavorazioni_seminativo: { terreno: 'filter-terreno', tipo: 'filter-tipo', origine: 'filter-origine', ricerca: 'filter-ricerca' },
                            trattamenti_seminativo: { terreno: 'filter-terreno', campagna: 'filter-campagna', ricerca: 'filter-ricerca' },
                            concimazioni_seminativo: { terreno: 'filter-terreno', campagna: 'filter-campagna', ricerca: 'filter-ricerca' },
                            raccolta_seminativo: { terreno: 'filter-terreno', campagna: 'filter-campagna', ricerca: 'filter-ricerca' },
                            statistiche_seminativo: { terreno: 'filter-terreno', campagna: 'filter-campagna' },
                            piano_colturale_seminativo: { terreno: 'filter-terreno', ricerca: 'filter-ricerca' },
                            carburante_hub: {}
                        };
                        var keyToId = FILTER_KEY_MAP[pageType] || FILTER_KEY_MAP.terreni;
                        var isAttivita = pageType === 'attivita';

                        /** Allinea testo libero / CF ai value reali di #filter-categoria (prodotti-standalone). */
                        function normalizeTonyProdottiCategoriaValue(raw) {
                            if (raw == null || raw === '') return raw;
                            var s = String(raw).toLowerCase().trim();
                            try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
                            var aliases = {
                                fertilizzante: 'fertilizzanti', fertilizzanti: 'fertilizzanti',
                                concime: 'fertilizzanti', concimi: 'fertilizzanti',
                                fitofarmaco: 'fitofarmaci', fitofarmaci: 'fitofarmaci',
                                pesticida: 'fitofarmaci', pesticidi: 'fitofarmaci',
                                'materiale impianto': 'materiale_impianto', materiale_impianto: 'materiale_impianto',
                                impianto: 'materiale_impianto', ricambi: 'ricambi', ricambio: 'ricambi',
                                sementi: 'sementi', seme: 'sementi',
                                carburante: 'carburante', carburanti: 'carburante',
                                gasolio: 'carburante', diesel: 'carburante', benzina: 'carburante',
                                adblue: 'carburante', 'ad blue': 'carburante',
                                altro: 'altro'
                            };
                            if (aliases[s]) return aliases[s];
                            if (s.indexOf('carbur') >= 0 || s.indexOf('gasolio') >= 0 || s.indexOf('diesel') >= 0
                                || s.indexOf('benzina') >= 0 || s.indexOf('adblue') >= 0) return 'carburante';
                            if (s.indexOf('fertil') >= 0 || s.indexOf('concim') >= 0) return 'fertilizzanti';
                            if (s.indexOf('fitofarm') >= 0 || s === 'fito' || s.indexOf('pestic') >= 0) return 'fitofarmaci';
                            if (s.indexOf('ricamb') >= 0) return 'ricambi';
                            if (s.indexOf('sement') >= 0 || /^sem[eie]/i.test(s)) return 'sementi';
                            if (s.indexOf('materiale') >= 0 && s.indexOf('impiant') >= 0) return 'materiale_impianto';
                            return raw;
                        }

                        function setFilterValue(el, value, matchByText) {
                            var valToSet = (value != null && value !== '') ? String(value) : '';
                            if (valToSet && el.options && el.options.length > 0) {
                                var normVal = valToSet.toLowerCase().trim();
                                var opt = Array.from(el.options).find(function(o) { return (o.value || '').toLowerCase() === normVal; });
                                if (!opt && matchByText) {
                                    opt = Array.from(el.options).find(function(o) { return (o.textContent || o.text || '').toLowerCase().trim() === normVal; });
                                }
                                if (!opt && matchByText && el.id === 'filter-categoria') {
                                    opt = Array.from(el.options).find(function(o) {
                                        if (!o.value) return false;
                                        var t = (o.textContent || o.text || '').toLowerCase();
                                        var v = (o.value || '').toLowerCase();
                                        return t.indexOf(normVal) >= 0 || v.indexOf(normVal) >= 0 || normVal.indexOf(v) >= 0;
                                    });
                                }
                                if (opt) valToSet = opt.value;
                            }
                            el.value = valToSet;
                            return valToSet;
                        }

                        if (params.filterType === 'reset' || params.reset === true) {
                            var resetSel = (pageType === 'attivita' || pageType === 'clienti' || pageType === 'preventivi' || pageType === 'tariffe' || pageType === 'terreniClienti' || pageType === 'prodotti' || pageType === 'movimenti' || pageType === 'concimazioni_vigneto' || pageType === 'concimazioni_frutteto' || pageType === 'tracciabilita_consumi' || pageType === 'vendemmia' || pageType === 'piano-stagione-vm' || pageType === 'seminativi' || pageType === 'semina_seminativo' || pageType === 'lavorazioni_seminativo' || pageType === 'trattamenti_seminativo' || pageType === 'concimazioni_seminativo' || pageType === 'raccolta_seminativo' || pageType === 'statistiche_seminativo' || pageType === 'piano_colturale_seminativo') ? 'select[id^="filter-"], input[id^="filter-"]' : 'select[id^="filter-"]';
                            document.querySelectorAll(resetSel).forEach(function(el) {
                                el.value = '';
                                try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
                                // Pagine tipo prodotti: filter-search usa oninput, non onchange — serve anche input per aggiornare la lista.
                                if (el.tagName === 'INPUT') {
                                    try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) {}
                                }
                            });
                            tonyDebugLog('[Tony] FILTER_TABLE: tutti i filtri resettati (' + pageType + ')');
                            return;
                        }

                        var modified = [];
                        if (pageType === 'terreni' && params.categoria && params.categoria !== '') {
                            var catEl = document.getElementById('filter-categoria');
                            if (catEl) {
                                setFilterValue(catEl, params.categoria);
                                modified.push(catEl);
                                try { catEl.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
                            }
                        }
                        for (var key in keyToId) {
                            if ((pageType === 'terreni' && key === 'categoria') || (key === 'data')) continue;
                            if (Object.prototype.hasOwnProperty.call(params, key) && params[key] != null && params[key] !== '') {
                                var realId = keyToId[key];
                                var el = document.getElementById(realId);
                                if (el && (el.tagName === 'SELECT' || 'value' in el)) {
                                    if (isAttivita && key === 'tipoLavoro' && params[key] === 'Vendemmia') {
                                        var hasOpt = Array.from(el.options).some(function(o) { return (o.value || '').toLowerCase() === 'vendemmia'; });
                                        if (!hasOpt) {
                                            var opt = document.createElement('option');
                                            opt.value = 'Vendemmia';
                                            opt.textContent = 'Vendemmia';
                                            el.appendChild(opt);
                                        }
                                    }
                                    var matchByText = (isAttivita && (key === 'terreno' || key === 'origine')) || (pageType === 'lavori' && (key === 'terreno' || key === 'caposquadra' || key === 'operaio' || key === 'tipoLavoro')) || (pageType === 'preventivi' && (key === 'cliente' || key === 'categoriaLavoro' || key === 'categoriaColtura')) || (pageType === 'terreniClienti' && key === 'cliente') || (pageType === 'piano-stagione-vm' && key === 'cliente') || (pageType === 'movimenti' && key === 'prodotto') || (pageType === 'prodotti' && key === 'categoria') || (pageType === 'concimazioni_vigneto' && key === 'vigneto') || (pageType === 'concimazioni_frutteto' && key === 'frutteto') || (pageType === 'tracciabilita_consumi' && (key === 'categoria' || key === 'terreno')) || (pageType === 'vendemmia' && (key === 'varieta' || key === 'vigneto')) || (pageType === 'seminativi' && (key === 'terreno' || key === 'coltura' || key === 'stato' || key === 'campagna')) || (pageType === 'semina_seminativo' && (key === 'campagna' || key === 'ricerca')) || (pageType === 'lavorazioni_seminativo' && (key === 'terreno' || key === 'tipo' || key === 'origine' || key === 'ricerca')) || (pageType === 'trattamenti_seminativo' && (key === 'terreno' || key === 'campagna' || key === 'ricerca')) || (pageType === 'concimazioni_seminativo' && (key === 'terreno' || key === 'campagna' || key === 'ricerca')) || (pageType === 'raccolta_seminativo' && (key === 'terreno' || key === 'campagna' || key === 'ricerca')) || (pageType === 'statistiche_seminativo' && (key === 'terreno' || key === 'campagna')) || (pageType === 'piano_colturale_seminativo' && (key === 'terreno' || key === 'ricerca'));
                                    var paramVal = params[key];
                                    if (pageType === 'prodotti' && key === 'categoria' && realId === 'filter-categoria') {
                                        paramVal = normalizeTonyProdottiCategoriaValue(paramVal);
                                    }
                                    if (pageType === 'tracciabilita_consumi' && key === 'categoria' && realId === 'filter-categoria') {
                                        paramVal = normalizeTonyProdottiCategoriaValue(paramVal);
                                    }
                                    setFilterValue(el, paramVal, matchByText);
                                    modified.push(el);
                                }
                            }
                        }
                        if (params.data && params.data !== '' && pageType === 'attivita') {
                            var dataVal = String(params.data);
                            var daEl = document.getElementById('filter-data-da');
                            var aEl = document.getElementById('filter-data-a');
                            if (daEl) { daEl.value = dataVal; modified.push(daEl); }
                            if (aEl) { aEl.value = dataVal; modified.push(aEl); }
                        }
                        if (modified.length > 0) {
                            // Terreni: categoria è già gestita sopra con dispatch dedicato — evitare doppio change su #filter-categoria.
                            // Prodotti (e altre pagine con omonimo id): qui serve il change per aggiornare la lista (es. renderProdotti).
                            modified.filter(function(el) {
                                if (el.id === 'filter-categoria' && pageType === 'terreni') return false;
                                return true;
                            }).forEach(function(el) {
                                try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
                                if (el.tagName === 'INPUT') { try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) {} }
                            });
                            if (isAttivita && params.tipoLavoro) {
                                var sel = document.getElementById('filter-tipo-lavoro');
                                tonyDebugLog('[Tony] FILTER_TABLE attivita tipoLavoro:', params.tipoLavoro, '-> select.value:', sel ? sel.value : 'N/A');
                            }
                            tonyDebugLog('[Tony] FILTER_TABLE: applicati', modified.length, 'filtri (' + pageType + ')');
                        } else {
                            var filterType = (params.filterType || '').toString().toLowerCase();
                            var value = params.value;
                            if (filterType && (value != null && value !== '')) {
                                var realId = keyToId[filterType] || ('filter-' + filterType);
                                var el = document.getElementById(realId);
                                if (el && (el.tagName === 'SELECT' || 'value' in el)) {
                                    var matchByTextRetro = (pageType === 'attivita' && (filterType === 'terreno' || filterType === 'origine')) || (pageType === 'lavori' && (filterType === 'terreno' || filterType === 'caposquadra' || filterType === 'operaio' || filterType === 'tipoLavoro')) || (pageType === 'preventivi' && (filterType === 'cliente' || filterType === 'categoriaLavoro' || filterType === 'categoriaColtura')) || (pageType === 'terreniClienti' && filterType === 'cliente') || (pageType === 'piano-stagione-vm' && (filterType === 'cliente' || filterType === 'stato')) || (pageType === 'movimenti' && (filterType === 'prodotto' || filterType === 'tipo')) || (pageType === 'prodotti' && filterType === 'categoria') || (pageType === 'concimazioni_vigneto' && filterType === 'vigneto') || (pageType === 'concimazioni_frutteto' && filterType === 'frutteto') || (pageType === 'tracciabilita_consumi' && (filterType === 'categoria' || filterType === 'terreno')) || (pageType === 'vendemmia' && (filterType === 'varieta' || filterType === 'vigneto' || filterType === 'anno')) || (pageType === 'seminativi' && (filterType === 'terreno' || filterType === 'coltura' || filterType === 'stato' || filterType === 'campagna')) || (pageType === 'semina_seminativo' && (filterType === 'campagna' || filterType === 'ricerca')) || (pageType === 'lavorazioni_seminativo' && (filterType === 'terreno' || filterType === 'tipo' || filterType === 'origine' || filterType === 'ricerca')) || (pageType === 'trattamenti_seminativo' && (filterType === 'terreno' || filterType === 'campagna' || filterType === 'ricerca')) || (pageType === 'concimazioni_seminativo' && (filterType === 'terreno' || filterType === 'campagna' || filterType === 'ricerca')) || (pageType === 'raccolta_seminativo' && (filterType === 'terreno' || filterType === 'campagna' || filterType === 'ricerca')) || (pageType === 'statistiche_seminativo' && (filterType === 'terreno' || filterType === 'campagna')) || (pageType === 'piano_colturale_seminativo' && (filterType === 'terreno' || filterType === 'ricerca'));
                                    var retroVal = value;
                                    if (pageType === 'prodotti' && filterType === 'categoria' && el.id === 'filter-categoria') {
                                        retroVal = normalizeTonyProdottiCategoriaValue(retroVal);
                                    }
                                    if (pageType === 'tracciabilita_consumi' && filterType === 'categoria' && el.id === 'filter-categoria') {
                                        retroVal = normalizeTonyProdottiCategoriaValue(retroVal);
                                    }
                                    setFilterValue(el, retroVal, matchByTextRetro);
                                    try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
                                    tonyDebugLog('[Tony] FILTER_TABLE (retrocompat):', realId, '=', el.value);
                                } else {
                                    console.warn('[Tony] FILTER_TABLE: elemento non trovato per', filterType, '(ID:', realId + ')');
                                }
                            }
                        }
                    })();
                    break;

                case 'SUM_COLUMN':
                    (function() {
                        var params = data.params || {};
                        var keyToId = { podere: 'filter-podere', possesso: 'filter-tipo-possesso', alert: 'filter-alert', coltura: 'filter-coltura', categoria: 'filter-categoria' };
                        var column = (data.column || 'Ha').toString().trim() || 'Ha';
                        var messageTemplate = data.messageTemplate || 'Totale superficie: __TOTAL__ ettari';
                        var includeNeri = params.includeNeri === true || params.includeExpired === true || params.tuttoStorico === true;
                        var hasFilters = Object.keys(params).some(function(k) { return k !== 'includeNeri' && k !== 'includeExpired' && k !== 'tuttoStorico' && k !== 'resetFilters' && params[k] != null && params[k] !== ''; });
                        var doResetFilters = !hasFilters || params.resetFilters === true;
                        var filterIds = ['filter-podere', 'filter-categoria', 'filter-coltura', 'filter-tipo-possesso', 'filter-alert'];

                        function setFilterValue(el, value) {
                            var valToSet = (value != null && value !== '') ? String(value) : '';
                            if (valToSet && el.options && el.options.length > 0) {
                                var normVal = valToSet.toLowerCase().trim();
                                var opt = Array.from(el.options).find(function(o) { return (o.value || '').toLowerCase() === normVal; });
                                if (opt) valToSet = opt.value;
                            }
                            el.value = valToSet;
                            return valToSet;
                        }

                        function resetAllFilters() {
                            filterIds.forEach(function(id) {
                                var el = document.getElementById(id);
                                if (el && (el.tagName === 'SELECT' || 'value' in el)) {
                                    el.value = '';
                                    try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
                                }
                            });
                            tonyDebugLog('[Tony] SUM_COLUMN: filtri resettati per calcolo globale');
                        }

                        function applyFiltersFromParams() {
                            if (params.filterType === 'reset' || params.reset === true) return;
                            if (doResetFilters) return;
                            if (params.categoria && params.categoria !== '') {
                                var catEl = document.getElementById('filter-categoria');
                                if (catEl) { setFilterValue(catEl, params.categoria); try { catEl.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {} }
                            }
                            for (var key in keyToId) {
                                if (key === 'categoria') continue;
                                if (Object.prototype.hasOwnProperty.call(params, key) && params[key] != null && params[key] !== '') {
                                    var realId = keyToId[key];
                                    var el = document.getElementById(realId);
                                    if (el && (el.tagName === 'SELECT' || 'value' in el)) {
                                        setFilterValue(el, params[key]);
                                        try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
                                    }
                                }
                            }
                        }

                        function parseHaValue(str) {
                            if (str == null || str === '') return 0;
                            var s = String(str).replace(/\s/g, '').replace(',', '.');
                            var m = s.match(/(-?\d+(?:\.\d+)?)/);
                            return m ? parseFloat(m[1]) : 0;
                        }

                        function isItemNero(item) {
                            if ((item.tipoPossesso || '') !== 'affitto') return false;
                            if (item.statoContratto === 'Scaduto') return true;
                            var ds = item.dataScadenzaAffitto;
                            if (!ds) return false;
                            try {
                                var scad = new Date(ds);
                                return !isNaN(scad.getTime()) && scad < new Date();
                            } catch (e) { return false; }
                        }

                        function isRowNero(row) {
                            var possesso = row.querySelector('.col-possesso');
                            if (!possesso) return false;
                            return !!(possesso.querySelector('.alert-dot-grey') || possesso.querySelector('.alert-dot-black'));
                        }

                        function computeSumFromTable() {
                            var total = 0;
                            var rows = document.querySelectorAll('.terreno-row');
                            rows.forEach(function(row) {
                                if (!includeNeri && isRowNero(row)) return;
                                var haCell = row.querySelector('.col-ettari .terreno-ettari') || row.querySelector('.col-ettari');
                                if (haCell) {
                                    var txt = (haCell.textContent || haCell.innerText || '').trim();
                                    total += parseHaValue(txt);
                                }
                            });
                            return Math.round(total * 100) / 100;
                        }

                        function computeSumFromContext() {
                            var table = window.currentTableData;
                            if (!table || !Array.isArray(table.items)) return null;
                            var total = 0;
                            table.items.forEach(function(item) {
                                if (!includeNeri && isItemNero(item)) return;
                                var v = item.superficie;
                                if (v != null) total += parseFloat(String(v).replace(',', '.')) || 0;
                            });
                            return Math.round(total * 100) / 100;
                        }

                        if (doResetFilters) resetAllFilters();
                        else applyFiltersFromParams();

                        setTimeout(function() {
                            var total = computeSumFromContext();
                            if (total == null) total = computeSumFromTable();
                            var totalStr = (total != null && !isNaN(total)) ? formatDecimaleIt(total, 2) : '0,00';
                            var msg = messageTemplate.replace(/__TOTAL__/g, totalStr);
                            if (typeof showMessageInChat === 'function') showMessageInChat(msg, 'tony');
                            if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(msg);
                            tonyDebugLog('[Tony] SUM_COLUMN: totale Ha =', total, 'msg=', msg);
                        }, 100);
                    })();
                    break;

                case 'COMPLETE_TASK':
                case 'TASK_COMPLETE':
                    console.warn('[Tony] Comando modello non eseguibile (complete_task); provo Segna ore dalla conversazione.');
                    tonyRecoverSegnaOraFromChatHistory();
                    break;

                case 'SALVA':
                case 'SAVE':
                    if (tonyResolveQuickHoursWindow()) {
                        if (!tonyLastUserMessageExplicitSegnaOraSubmitIntent()) {
                            console.warn('[Tony] SALVA dalla CF ignorato: conferma salvataggio non nell’ultimo messaggio utente (es. «sì», «salva»).');
                            break;
                        }
                        tonyDebugLog('[Tony] SALVA: workspace mobile — inject da chat + submit form.');
                        tonySalvaQuickHoursWorkspace();
                    } else {
                        enqueueTonyCommand({ type: 'SAVE_ACTIVITY' }, { source: 'salva-delegates-save_activity', delayMs: 120 });
                    }
                    break;

                /** Emesso da alcune risposte CF (sinonimo di SALVA sul form inline Segna ore). */
                case 'SUBMIT_FORM':
                case 'QUICK_SAVE': {
                    var subFormId = (data.formId || data.id || '').toString().trim().toLowerCase();
                    var qhSub = tonyResolveQuickHoursWindow();
                    if (subFormId === 'quick-hours-form' || subFormId === 'field-workspace-ore-form' || subFormId === 'ora-form' ||
                        (qhSub && (!subFormId || subFormId === 'quick-hours-form'))) {
                        if (!tonyLastUserMessageExplicitSegnaOraSubmitIntent()) {
                            console.warn('[Tony] ' + String(data.type).toUpperCase() + ' ignorato: nessuna conferma esplicita nell’ultimo messaggio utente.');
                            break;
                        }
                        tonyDebugLog('[Tony] ' + String(data.type).toUpperCase() + ': Segna ore workspace — stesso flusso di SALVA.');
                        tonySalvaQuickHoursWorkspace();
                    } else {
                        console.warn('[Tony] ' + String(data.type).toUpperCase() + ': formId non supportato sul client:', subFormId || '(vuoto)');
                    }
                    break;
                }

                /** Alias CF verso campi quick-hours (widget in iframe → elementi nel parent). */
                case 'QUICK_FORM_FILL':
                case 'SET_VALUE': {
                    var rawId = data.fieldId || data.field || data.id;
                    var sval = data.value !== undefined && data.value !== null ? data.value : data.fieldValue;
                    if (rawId == null || sval === undefined || sval === null) {
                        console.warn('[Tony] SET_VALUE / QUICK_FORM_FILL: mancano fieldId o value/fieldValue');
                        break;
                    }
                    var qhSv = tonyResolveQuickHoursWindow();
                    if (!qhSv) {
                        console.warn('[Tony] SET_VALUE: nessuna finestra con #quick-hours-form');
                        break;
                    }
                    var idLower = String(rawId).toLowerCase().replace(/_/g, '-');
                    var injectKv = {};
                    if (idLower === 'ora-data') injectKv['ora-data'] = String(sval);
                    else if (idLower === 'ora-start' || idLower === 'ora-inizio') injectKv['ora-inizio'] = String(sval);
                    else if (idLower === 'ora-end' || idLower === 'ora-fine') injectKv['ora-fine'] = String(sval);
                    else if (idLower === 'ora-break' || idLower === 'ora-pause') injectKv['ora-pause'] = String(sval);
                    else {
                        console.warn('[Tony] SET_VALUE: fieldId non mappato su quick-hours:', rawId);
                        break;
                    }
                    if (window.TonyFormInjector && typeof window.TonyFormInjector.injectFieldWorkspaceQuickHoursForm === 'function') {
                        Promise.resolve(window.TonyFormInjector.injectFieldWorkspaceQuickHoursForm(injectKv, window.Tony && window.Tony.context, { targetWindow: qhSv })).then(function (okSv) {
                            if (okSv) tonyDebugLog('[Tony] SET_VALUE/QUICK_FORM_FILL → inject quick-hours:', rawId, sval);
                        });
                    }
                    break;
                }

                case 'RIASSUNTO':
                    try {
                        var briefing = window.tonyGlobalBriefing;
                        if (briefing && window.Tony && window.Tony.speak) {
                            var opsRiass = typeof window.formatFriendlyBriefing === 'function'
                                ? window.formatFriendlyBriefing(briefing)
                                : '';
                            var friendlyText = buildDashboardRiassuntoText(briefing, opsRiass);
                            window.Tony.speak(friendlyText);
                        }
                        var toHighlight = document.querySelectorAll('[data-tony-briefing]');
                        toHighlight.forEach(function(el) {
                            el.classList.add('tony-highlight');
                            setTimeout(function() { el.classList.remove('tony-highlight'); }, 5000);
                        });
                    } catch (e) { console.warn('[Tony] RIASSUNTO:', e); }
                    break;

                default: {
                    var fbCmd = normalizeTonyCommand(Object.assign({}, data));
                    if (fbCmd && fbCmd.type && String(fbCmd.type).toUpperCase() !== String(data.type).toUpperCase()) {
                        processTonyCommand(fbCmd);
                        break;
                    }
                    console.warn('[Tony] Tipo comando sconosciuto:', data.type);
                }
            }
        } catch (err) {
            console.error('[Tony] Errore durante l\'esecuzione del comando:', err, data);
        }
    }
    window.processTonyCommand = processTonyCommand;

    // Variabile globale per tracciare se il modulo Tony Avanzato è attivo
    var isTonyAdvancedActive = false;

    function resolvePlanForWidgetGate() {
        var fromWindow = null;
        var fromTenant = null;
        try {
            if (window.__gfvSubscriptionPlanId != null && window.__gfvSubscriptionPlanId !== '') {
                fromWindow = normalizeTonyPlanClient(window.__gfvSubscriptionPlanId);
            }
            var td = window.__gfvTenantData;
            if (td && (td.plan || td.piano)) {
                fromTenant = normalizeTonyPlanClient(td.plan || td.piano);
            }
            if (fromTenant !== 'base' && fromWindow !== 'base' && td && td.stripeSubscriptionId) {
                var st = td.status ? String(td.status).toLowerCase() : 'active';
                if (st === 'active' || st === 'trialing' || st === 'expiring') {
                    return 'base';
                }
            }
        } catch (eGate) {}
        if (fromTenant === 'base' || fromWindow === 'base') return 'base';
        if (fromTenant === 'free' || fromWindow === 'free') return 'free';
        return fromWindow || fromTenant || null;
    }

    var _tonyNoopUi = {
        appendMessage: function() {},
        removeTyping: function() {},
        showMessageInChat: function() {},
        setSendHandler: function() {},
        setCloseHandler: function() {},
        getMessagesEl: function() { return null; },
        getInputEl: function() { return null; }
    };

    /**
     * Piano Free bloccato salvo periodo Tony Guida onboarding (nuovo tenant, `tonyGuidaOnboardingEndsAt`).
     * @param {string|null} plan
     */
    function isTonyBlockedForPlan(plan) {
        if (window.__gfvAbbonamentoScaduto === true) return true;
        if (plan !== 'free') return false;
        return !getTonyGuidaOnboardingFromWindow().active;
    }

    var _initialPlanGate = resolvePlanForWidgetGate();
    var uiApi = injectWidget(scriptBase);
    var appendMessage = uiApi.appendMessage, removeTyping = uiApi.removeTyping, showMessageInChat = uiApi.showMessageInChat;
    function tonyChatTextForBubble(text, type) {
        if ((type || 'tony') !== 'tony') return text;
        var out = cleanTextFromJsonResidue(text == null ? '' : String(text));
        return tonyTestoUscitaSegnaOre(out);
    }
    var appendMessageRaw = appendMessage;
    appendMessage = function(text, type) {
        var out = tonyChatTextForBubble(text, type);
        if ((type || 'tony') === 'tony' && !String(out || '').trim()) return;
        appendMessageRaw(out, type);
    };
    var showMessageInChatRaw = showMessageInChat;
    showMessageInChat = function(text, type) {
        var out = tonyChatTextForBubble(text, type);
        if ((type || 'tony') === 'tony' && !String(out || '').trim()) return;
        showMessageInChatRaw(out, type);
    };
    if (_tonyE2eMode) {
        var appendMessageBase = appendMessage;
        appendMessage = function(text, type) {
            appendMessageBase(text, type);
            if ((type === 'tony' || type === 'error') && _tonyE2eTurnStartMs) tonyE2eScheduleTurnEnd();
        };
        var showMessageInChatBase = showMessageInChat;
        showMessageInChat = function(text, type) {
            showMessageInChatBase(text, type);
            if ((type || 'tony') === 'tony' && _tonyE2eTurnStartMs) tonyE2eScheduleTurnEnd();
        };
    }
    window.__tonyFreemiumBlocked = isTonyBlockedForPlan(_initialPlanGate);
    if (window.__tonyFreemiumBlocked) {
        var _fabHideInit = document.getElementById('tony-fab');
        var _panelHideInit = document.getElementById('tony-panel');
        if (_fabHideInit) _fabHideInit.style.display = 'none';
        if (_panelHideInit) _panelHideInit.style.display = 'none';
    }

    /**
     * Profilo campo: blocco APRI_PAGINA / OPEN_MODAL — messaggio in chat (e TTS), senza alert nativo.
     * @param {'page'|'modal'} kind
     * @param {string} [rawTarget] - target grezzo per etichetta (solo kind page)
     */
    function tonyNotifyFieldProfileBlocked(kind, rawTarget) {
        window.__tonyFieldGuardNotifiedThisTurn = true;
        var label = '';
        try {
            if (rawTarget) {
                var r = resolveTarget(String(rawTarget).trim());
                label = (r && TONY_LABEL_MAP[r]) ? String(TONY_LABEL_MAP[r]) : '';
            }
        } catch (e) { /* ignore */ }
        var msg;
        if (kind === 'modal') {
            msg = 'Dal tuo profilo campo non posso aprire questa scheda o il modulo richiesto. Per anagrafiche generali e magazzino serve un account del titolare.';
        } else if (label) {
            msg = 'Non posso aprire «' + label + '» con il tuo profilo. Ti aiuto con workspace campo, comunicazioni, ore, lavori assegnati o impostazioni account; per il resto chiedi al titolare.';
        } else {
            msg = 'Non posso aprire questa pagina con il tuo profilo. Usa il workspace campo (comunicazioni, ore) e le sezioni manodopera, oppure chiedi al titolare.';
        }
        try { if (typeof removeTyping === 'function') removeTyping(); } catch (e0) {}
        try {
            if (typeof showMessageInChat === 'function') showMessageInChat(msg, 'tony');
            else if (typeof appendMessage === 'function') appendMessage(msg, 'tony');
        } catch (e) {}
        try {
            if (window.Tony && typeof window.Tony.speak === 'function') {
                var v = msg.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
                if (v.length > 420) v = v.slice(0, 420) + '…';
                window.Tony.speak(v);
            }
        } catch (e2) {}
    }

    window.addEventListener('tony-macchine-disambiguation', function(ev) {
        try {
            var d = ev && ev.detail ? ev.detail : {};
            var msg = d.message;
            if (!msg || typeof msg !== 'string') return;
            if (typeof appendMessage === 'function') appendMessage(msg, 'tony');
            var voice = d.voiceText != null && String(d.voiceText).trim() !== ''
                ? String(d.voiceText).trim()
                : String(msg).replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
            if (voice.length > 420) voice = voice.slice(0, 420) + '…';
            if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(voice);
        } catch (e) { console.warn('[Tony] tony-macchine-disambiguation:', e); }
    });

    var fab = document.getElementById('tony-fab');
    var panel = document.getElementById('tony-panel');
    var messagesEl = document.getElementById('tony-messages');
    var inputEl = document.getElementById('tony-input');
    var sendBtn = document.getElementById('tony-send');
    var closeBtn = document.getElementById('tony-close');

    var tonyDocCaptureApi = initTonyDocumentCapture({
        appendMessage: appendMessage,
        showMessageInChat: showMessageInChat,
        getTonyService: function () { return window.Tony || window.TonyService || null; },
        freemiumBlocked: window.__tonyFreemiumBlocked === true,
    });
    window.__tonyDocCaptureRefresh = tonyDocCaptureApi && tonyDocCaptureApi.refreshVisibility
        ? tonyDocCaptureApi.refreshVisibility
        : function () {};

    if (sendBtn) {
        function nascondiJsonDaStreaming(testo) {
            return cleanTextFromJsonResidue(testo || '');
        }

        /**
         * Parser JSON ultra-robusto che estrae qualsiasi JSON da una stringa, anche mescolato con testo discorsivo.
         * Gestisce formati: { "text": "...", "command": {...} }, { "command": {...} }, { "type": "..." }, ecc.
         * Il testo restituito viene pulito da residui JSON (graffe, apici).
         * @param {string} str - Stringa che può contenere testo + JSON in qualsiasi formato
         * @returns {{ text: string, command: object|null }|null}
         */
        function parseRobustTonyResponse(str) {
            function clearQueueIfUnrepairable() {
                try { _tonyCommandQueue.length = 0; } catch (e) {}
            }
            function clean(t) { return cleanTextFromJsonResidue(t || ''); }
            if (!str || typeof str !== 'string') {
                tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: input non valido (non stringa o vuoto)');
                clearQueueIfUnrepairable();
                return null;
            }
            
            tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: input ricevuto, lunghezza:', str.length);
            tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: preview:', str.substring(0, 200) + (str.length > 200 ? '...' : ''));
            
            var jsonMatch = str.match(/\{[\s\S]*\}/);
            
            if (!jsonMatch) {
                tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Nessun JSON completo trovato, cerco JSON troncato...');
                var startIdx = str.indexOf('{');
                if (startIdx >= 0) {
                    var incompleteJson = str.substring(startIdx);
                    var openBraces = (incompleteJson.match(/\{/g) || []).length;
                    var closeBraces = (incompleteJson.match(/\}/g) || []).length;
                    var missingBraces = openBraces - closeBraces;
                    tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Trovato JSON incompleto, parentesi aperte:', openBraces, 'chiuse:', closeBraces, 'mancanti:', missingBraces);
                    if (missingBraces > 0 && missingBraces <= 10) {
                        var completedJson = incompleteJson + '}'.repeat(missingBraces);
                        jsonMatch = [completedJson];
                        jsonMatch.index = startIdx;
                    }
                }
                if (!jsonMatch) {
                    var incompleteMatch = str.match(/\{[^{}]*["']?(?:text|command|type|action)["']?\s*:/);
                    if (incompleteMatch) {
                        startIdx = str.indexOf('{');
                        incompleteJson = str.substring(startIdx);
                        openBraces = (incompleteJson.match(/\{/g) || []).length;
                        closeBraces = (incompleteJson.match(/\}/g) || []).length;
                        missingBraces = openBraces - closeBraces;
                        if (missingBraces > 0 && missingBraces <= 10) {
                            completedJson = incompleteJson + '}'.repeat(missingBraces);
                            jsonMatch = [completedJson];
                            jsonMatch.index = startIdx;
                        }
                    }
                }
            }
            
            if (!jsonMatch) {
                tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Nessun JSON trovato o non riparabile');
                clearQueueIfUnrepairable();
                return null;
            }
            
            var jsonStr = jsonMatch[0];
            tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: JSON estratto (primo tentativo):', jsonStr.substring(0, 300) + (jsonStr.length > 300 ? '...' : ''));
            
            // Prova a parsare il JSON completo
            try {
                var parsed = JSON.parse(jsonStr);
                tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: JSON parsato con successo:', parsed);
                
                if (parsed && typeof parsed === 'object') {
                    // Caso 1: { "text": "...", "command": {...} }
                    if (parsed.command && typeof parsed.command === 'object') {
                        var text = (parsed.text != null ? String(parsed.text).trim() : '') || '';
                        tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Trovato formato text+command. Text:', text, 'Command:', parsed.command);
                        return { text: clean(text) || 'Ok.', command: parsed.command };
                    }
                    // Caso 1b: { "text": "...", "action": "...", "params": {...} } (formato alternativo)
                    if (parsed.action) {
                        var text = (parsed.text != null ? String(parsed.text).trim() : '') || '';
                        var actionCommand = {
                            type: parsed.action,
                            ...(parsed.params || {})
                        };
                        tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Trovato formato text+action. Text:', text, 'Action:', parsed.action, 'Params:', parsed.params);
                        return { text: clean(text) || 'Ok.', command: actionCommand };
                    }
                    // Caso 2: { "type": "OPEN_MODAL", ... } (comando standalone)
                    if (parsed.type && (parsed.type === 'OPEN_MODAL' || parsed.type === 'SET_FIELD' || parsed.type === 'CLICK_BUTTON' || parsed.type === 'APRI_PAGINA' || parsed.type === 'SAVE_ACTIVITY')) {
                        tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Trovato comando standalone:', parsed);
                        var textBefore = str.substring(0, jsonMatch.index).trim();
                        return { text: clean(textBefore) || 'Ok.', command: parsed };
                    }
                    // Caso 2b: { "action": "APRI_PAGINA", "params": {...} } (formato alternativo standalone)
                    if (parsed.action && !parsed.text) {
                        var textBefore = str.substring(0, jsonMatch.index).trim();
                        var actionCommand = {
                            type: parsed.action,
                            ...(parsed.params || {})
                        };
                        tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Trovato action standalone:', parsed.action, 'Params:', parsed.params);
                        return { text: clean(textBefore) || 'Ok.', command: actionCommand };
                    }
                    // Caso 3: Solo { "text": "..." } senza command
                    if (parsed.text != null) {
                        tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Trovato solo text, nessun command');
                        return { text: clean(String(parsed.text).trim()) || 'Ok.', command: null };
                    }
                }
            } catch (e) {
                console.warn('[DEBUG CURSOR] parseRobustTonyResponse: Errore parsing JSON completo:', e.message);
                tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Tentativo con completamento e trimming progressivo...');
                
                // Prima prova a completare il JSON aggiungendo parentesi mancanti
                var openBraces = (jsonStr.match(/\{/g) || []).length;
                var closeBraces = (jsonStr.match(/\}/g) || []).length;
                var missingBraces = openBraces - closeBraces;
                tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Parentesi nel JSON estratto - aperte:', openBraces, 'chiuse:', closeBraces, 'mancanti:', missingBraces);
                
                if (missingBraces > 0) {
                    var completedJson = jsonStr + '}'.repeat(missingBraces);
                    tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Tentativo con JSON completato:', completedJson.substring(0, 300) + (completedJson.length > 300 ? '...' : ''));
                    try {
                        var parsedCompleted = JSON.parse(completedJson);
                        tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: JSON completato parsato con successo:', parsedCompleted);
                        
                        if (parsedCompleted && typeof parsedCompleted === 'object') {
                            if (parsedCompleted.command && typeof parsedCompleted.command === 'object') {
                                var textCompleted = (parsedCompleted.text != null ? String(parsedCompleted.text).trim() : '') || '';
                                tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Trovato formato text+command dopo completamento');
                                return { text: clean(textCompleted) || 'Ok.', command: parsedCompleted.command };
                            }
                            if (parsedCompleted.action) {
                                var textCompleted = (parsedCompleted.text != null ? String(parsedCompleted.text).trim() : '') || '';
                                var actionCommand = {
                                    type: parsedCompleted.action,
                                    ...(parsedCompleted.params || {})
                                };
                                tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Trovato formato text+action dopo completamento');
                                return { text: clean(textCompleted) || 'Ok.', command: actionCommand };
                            }
                            if (parsedCompleted.type && (parsedCompleted.type === 'OPEN_MODAL' || parsedCompleted.type === 'SET_FIELD' || parsedCompleted.type === 'CLICK_BUTTON' || parsedCompleted.type === 'APRI_PAGINA' || parsedCompleted.type === 'SAVE_ACTIVITY')) {
                                var textBeforeCompleted = str.substring(0, jsonMatch.index).trim();
                                tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Trovato comando standalone dopo completamento');
                                return { text: clean(textBeforeCompleted) || 'Ok.', command: parsedCompleted };
                            }
                        }
                    } catch (e2) {
                        console.warn('[DEBUG CURSOR] parseRobustTonyResponse: Completamento fallito:', e2.message);
                    }
                }
                
                // Se il completamento fallisce, prova trimming progressivo
                var trimmed = jsonStr;
                for (var tries = 0; tries < 50 && trimmed.length > 10; tries++) {
                    trimmed = trimmed.slice(0, -1).trim();
                    // Rimuovi eventuali caratteri finali non validi
                    while (trimmed.length > 0 && !trimmed.endsWith('}')) {
                        trimmed = trimmed.slice(0, -1);
                    }
                    if (trimmed.length === 0) break;
                    
                    try {
                        var parsedTrimmed = JSON.parse(trimmed);
                        tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: JSON parsato dopo trimming (tentativo', tries + 1, '):', parsedTrimmed);
                        
                        if (parsedTrimmed && typeof parsedTrimmed === 'object') {
                            if (parsedTrimmed.command && typeof parsedTrimmed.command === 'object') {
                                var textTrimmed = (parsedTrimmed.text != null ? String(parsedTrimmed.text).trim() : '') || '';
                                tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Trovato formato text+command dopo trimming');
                                return { text: clean(textTrimmed) || 'Ok.', command: parsedTrimmed.command };
                            }
                            if (parsedTrimmed.action) {
                                var textTrimmed = (parsedTrimmed.text != null ? String(parsedTrimmed.text).trim() : '') || '';
                                var actionCommand = {
                                    type: parsedTrimmed.action,
                                    ...(parsedTrimmed.params || {})
                                };
                                tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Trovato formato text+action dopo trimming');
                                return { text: clean(textTrimmed) || 'Ok.', command: actionCommand };
                            }
                            if (parsedTrimmed.type && (parsedTrimmed.type === 'OPEN_MODAL' || parsedTrimmed.type === 'SET_FIELD' || parsedTrimmed.type === 'CLICK_BUTTON' || parsedTrimmed.type === 'APRI_PAGINA' || parsedTrimmed.type === 'SAVE_ACTIVITY')) {
                                var textBeforeTrimmed = str.substring(0, jsonMatch.index).trim();
                                tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Trovato comando standalone dopo trimming');
                                return { text: clean(textBeforeTrimmed) || 'Ok.', command: parsedTrimmed };
                            }
                        }
                    } catch (_) {
                        // Continua il loop
                    }
                }
                
                console.error('[DEBUG CURSOR] parseRobustTonyResponse: Impossibile parsare JSON dopo', tries, 'tentativi di trimming');
            }
            
            tonyDebugLog('[DEBUG CURSOR] parseRobustTonyResponse: Nessun formato riconosciuto, ritorno null e svuoto coda');
            clearQueueIfUnrepairable();
            return null;
        }

        /**
         * Verifica se il form è completo (tutti i campi required hanno valori)
         * @param {Object} formCtx - Context del form (opzionale, se non fornito usa getCurrentFormContext)
         * @returns {{isComplete: boolean, missingFields: Array<string>}}
         */
        function checkFormCompleteness(formCtx) {
            formCtx = formCtx || getCurrentFormContext();
            var missingFields = [];
            var isComplete = true;
            
            if (!formCtx || !formCtx.fields) {
                return { isComplete: false, missingFields: ['Nessun modal attivo'] };
            }
            
            formCtx.fields.forEach(function(field) {
                if (field.required) {
                    var isEmpty = !field.value || field.value === '' || field.value === null;
                    if (isEmpty) {
                        isComplete = false;
                        missingFields.push(field.id + ' (' + field.label + ')');
                    }
                }
            });
            
            // Verifica anche direttamente nel DOM per sicurezza extra
            var modal = document.querySelector('.modal.active');
            if (modal) {
                var form = modal.querySelector('form');
                if (form) {
                    form.querySelectorAll('[required]').forEach(function(f) {
                        if (!f.value || String(f.value).trim() === '') {
                            var fieldId = f.id || f.name || '(senza id)';
                            if (missingFields.indexOf(fieldId) === -1) {
                                missingFields.push(fieldId);
                                isComplete = false;
                            }
                        }
                    });
                }
            }
            
            return { isComplete: isComplete, missingFields: missingFields };
        }

        try {
            window.__tonyCheckFormCompleteness = checkFormCompleteness;
        } catch (e) {}

        /**
         * Estrae il contesto del form attivo dal DOM (modal aperto).
         * Tony usa questi dati per guidare l'interrogatorio senza mappature statiche.
         * @returns {{ formId: string, modalId: string, fields: Array, submitId?: string }|null}
         */
        /**
         * Genera riepilogo testuale leggibile dello stato del form per Gemini.
         * Es: "- Terreno: Sangiovese ✓" se compilato, "- Terreno: (vuoto)" se mancante.
         */
        function generateFormSummary(fields) {
            if (!fields || !Array.isArray(fields)) return '';
            var placeholderPatterns = /^(seleziona|--\s*seleziona|--\s*nessun|--\s*nessuna|--\s*nessun[oa]\s|scegli\.\.\.|select\.\.\.)/i;
            var lines = [];
            for (var i = 0; i < fields.length; i++) {
                var f = fields[i];
                var lbl = (f.label || f.id || 'Campo').trim();
                var val = f.value || '';
                var displayVal = '';
                if (f.valueLabel && String(f.valueLabel).trim()) {
                    displayVal = String(f.valueLabel).trim();
                } else if (val && val.length > 0 && val.length < 80 && !/^[a-zA-Z0-9_-]{20,}$/.test(val)) {
                    displayVal = val;
                } else if (val && val.length > 0) {
                    displayVal = '(compilato)';
                }
                var line = '- ' + lbl + ': ' + (displayVal || '(vuoto)');
                // attivita-sottocategoria con placeholder "-- Nessuna sottocategoria --" e value vuoto = non ancora scelto
                var isSottocategoriaPlaceholder = (f.id === 'attivita-sottocategoria' && (!val || val === '') && (displayVal === '-- Nessuna sottocategoria --' || !displayVal));
                // lavoro-sottocategoria: stesso caso (placeholder "-- Nessuna sottocategoria --" con value vuoto = non scelto)
                var isLavoroSottocategoriaPlaceholder = (f.id === 'lavoro-sottocategoria' && (!val || val === '') && (displayVal === '-- Nessuna sottocategoria --' || !displayVal));
                // attivita-pause con valore 0 = default, non ancora chiesto all'utente
                var isPauseDefault = (f.id === 'attivita-pause' && (val === '0' || val === 0 || String(val).trim() === '0'));
                // SELECT con placeholder: "-- Nessuna --", "Seleziona...", ecc. non considerare compilato
                var isSelectPlaceholder = (/^select/.test(f.type || '')) && (!val || val === '') && displayVal && placeholderPatterns.test(displayVal);
                if (displayVal && displayVal !== '(vuoto)' && displayVal !== '(compilato)' && !isSottocategoriaPlaceholder && !isLavoroSottocategoriaPlaceholder && !isPauseDefault && !isSelectPlaceholder) {
                    line += ' ✓';
                }
                lines.push(line);
            }
            return lines.join('\n');
        }

        /**
         * Costruisce contesto form Tony da un elemento form e un root per query label/contains (modal o lo stesso form).
         * @param {Window} [ownerWindow] - Documento del form (es. parent workspace quando il widget è in iframe).
         */
        function buildTonyFormContext(form, scopeRoot, modalIdForContext, logLabel, ownerWindow) {
            if (!form || !form.id || !scopeRoot) return null;
            var win = ownerWindow || window;
            var fields = [];
            var fieldTags = ['INPUT', 'SELECT', 'TEXTAREA'];
            var elements = form.querySelectorAll(fieldTags.join(','));
            for (var i = 0; i < elements.length; i++) {
                var el = elements[i];
                if (!el.id) continue;
                if (el.type === 'hidden' || el.disabled) continue;
                if (!scopeRoot.contains(el)) continue;
                var computedStyle = win.getComputedStyle(el);
                var isElementVisible = computedStyle.display !== 'none' && computedStyle.visibility !== 'hidden';
                var parentGroup = el.closest('[id$="-group"]');
                var isParentGroupVisible = true;
                if (parentGroup) {
                    var parentStyle = win.getComputedStyle(parentGroup);
                    isParentGroupVisible = parentStyle.display !== 'none' && parentStyle.visibility !== 'hidden';
                }
                var isVisible = isElementVisible && isParentGroupVisible;
                var rect = el.getBoundingClientRect();
                var hasDimensions = rect.width > 0 || rect.height > 0;
                var isFieldVisible = isVisible && hasDimensions;
                var isRequired = el.required || el.hasAttribute('required');
                if (!isFieldVisible && !isRequired) continue;
                var label = '';
                var labelEl = scopeRoot.querySelector('label[for="' + CSS.escape(el.id) + '"]');
                if (labelEl) label = labelEl.textContent.trim().replace(/\s*\*?\s*$/, '');
                else if (el.placeholder) label = el.placeholder;
                else if (el.getAttribute('aria-label')) label = el.getAttribute('aria-label');
                var options = [];
                var valueLabel = '';
                if (el.tagName === 'SELECT') {
                    for (var j = 0; j < el.options.length; j++) {
                        var opt = el.options[j];
                        if (opt.value || opt.text.trim()) {
                            options.push({ value: opt.value || '', text: opt.text.trim() });
                        }
                        if (opt.value === el.value && (opt.text || '').trim()) {
                            valueLabel = opt.text.trim();
                        }
                    }
                }
                var isRelevant = (form.id === 'preventivo-form') || !!label || /^(attivita|lavoro|ora|terreno|vigneto|frutteto|cliente|prodotto|movimento|macchina|trattamento)-/.test(el.id) || el.id === 'lavoro-id';
                if (!isRelevant) continue;
                var rawFieldVal = el.value || '';
                if (el.tagName === 'INPUT' && (el.type || '').toLowerCase() === 'checkbox') {
                    rawFieldVal = el.checked ? 'true' : 'false';
                }
                var fieldInfo = {
                    id: el.id,
                    label: label || el.id,
                    type: (el.type || el.tagName).toLowerCase(),
                    required: isRequired,
                    value: rawFieldVal,
                    valueLabel: valueLabel || undefined,
                    options: options.length > 0 ? options : undefined,
                    isVisible: isFieldVisible
                };
                fields.push(fieldInfo);
            }
            var submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');
            var formSummary = generateFormSummary(fields);
            var requiredEmpty = fields.filter(function(f) { return f.required && (!f.value || f.value === ''); }).map(function(f) { return f.id; });
            var interviewEmpty = [];
            if ((form.id === 'prodotto-form' || form.id === 'movimento-form') && typeof tonyGetMagazzinoInterviewEmpty === 'function') {
                interviewEmpty = tonyGetMagazzinoInterviewEmpty({ formId: form.id, fields: fields }, form.id);
            }
            if (form.id === 'terreno-form' && typeof tonyGetTerrenoInterviewEmpty === 'function') {
                interviewEmpty = tonyGetTerrenoInterviewEmpty({ formId: form.id, fields: fields }, 'terreno-form');
            }
            var context = {
                formId: form.id,
                modalId: modalIdForContext || '',
                fields: fields,
                formSummary: formSummary,
                requiredEmpty: requiredEmpty,
                interviewEmpty: interviewEmpty,
                submitId: submitBtn ? submitBtn.id || form.id : form.id
            };
            return context;
        }

        /** Esposto per timer/async fuori dal blocco sendBtn (es. runProactiveCheckPreventivo dopo INJECT). */
        window.__tonyBuildTonyFormContext = buildTonyFormContext;

        function getTrattamentoCampoFormContextIfActive() {
            var mt = document.getElementById('modal-trattamento');
            if (!mt || !mt.classList.contains('active')) return null;
            var ft = document.getElementById('form-trattamento');
            if (ft && ft.id) {
                return buildTonyFormContext(ft, mt, 'modal-trattamento', 'modal-trattamento attivo');
            }
            return {
                formId: 'form-trattamento',
                modalId: 'modal-trattamento',
                fields: [],
                formSummary: '',
                requiredEmpty: [],
                interviewEmpty: []
            };
        }

        /**
         * Contesto «Segna ore» inline: `#quick-hours-form` nel documento workspace (locale o parent).
         * formId logico `field-workspace-ore-form` per allineamento CF; include lavoro da `#selected-work`.
         */
        function getFieldWorkspaceQuickHoursFormContext() {
            var qhWin = tonyResolveQuickHoursWindow();
            if (!qhWin || !qhWin.document) return null;
            var form = qhWin.document.getElementById('quick-hours-form');
            if (!form) return null;
            var ctx = buildTonyFormContext(form, form, 'quick-hours-form', 'quick-hours inline', qhWin);
            if (!ctx) return null;
            ctx.formId = 'field-workspace-ore-form';
            ctx.modalId = 'quick-hours-form';
            var selEl = qhWin.document.getElementById('selected-work');
            var lavoroVal = selEl && selEl.value ? String(selEl.value).trim() : '';
            var lavoroLabel = '';
            if (selEl && selEl.tagName === 'SELECT' && selEl.selectedIndex >= 0) {
                var opt = selEl.options[selEl.selectedIndex];
                lavoroLabel = opt ? String(opt.text || '').trim() : '';
            }
            var placeholderRe = /^(caricamento|seleziona\s+lavoro)/i;
            var lavoroLooksPlaceholder = !lavoroVal || (lavoroLabel && placeholderRe.test(String(lavoroLabel).trim()));
            var lavoroField = {
                id: 'ora-lavoro',
                label: 'Lavoro',
                type: 'select-one',
                required: true,
                value: lavoroLooksPlaceholder ? '' : lavoroVal,
                valueLabel: lavoroLooksPlaceholder ? undefined : (lavoroLabel || undefined),
                isVisible: true
            };
            ctx.fields = [lavoroField].concat(ctx.fields.filter(function(f) { return f.id !== 'ora-lavoro'; }));
            ctx.formSummary = generateFormSummary(ctx.fields);
            ctx.requiredEmpty = ctx.fields.filter(function(f) { return f.required && (!f.value || f.value === ''); }).map(function(f) { return f.id; });
            ctx.interviewEmpty = [];
            try {
                var breakEl = qhWin.document.getElementById('ora-break');
                var breakVal = 0;
                if (breakEl && String(breakEl.value || '').trim() !== '') {
                    var bp = parseInt(String(breakEl.value).trim(), 10);
                    breakVal = Number.isFinite(bp) ? bp : 0;
                }
                var startEl = qhWin.document.getElementById('ora-start');
                var endEl = qhWin.document.getElementById('ora-end');
                var hasTimes = startEl && endEl && String(startEl.value || '').trim() && String(endEl.value || '').trim();
                var chatBlobPause = tonyBuildSegnaOraUserBlobLastNUserTurns(6);
                if (hasTimes && breakVal === 0 && !tonyQuickHoursUserAcknowledgedPause(chatBlobPause)) {
                    ctx.interviewEmpty = ['ora-break'];
                }
            } catch (ePause) { /* ignore */ }
            return ctx;
        }

        function scheduleTonyQuickHoursProactiveAfterInject() {
            if (window.__tonyProactiveAskTimerId) clearTimeout(window.__tonyProactiveAskTimerId);
            if (window.__tonyIdleReminderTimerId) {
                clearTimeout(window.__tonyIdleReminderTimerId);
                window.__tonyIdleReminderTimerId = null;
            }
            if (window.__tonyProactiveFormState) window.__tonyProactiveFormState = null;
            window.__tonyProactiveAskTimerId = setTimeout(function() {
                window.__tonyProactiveAskTimerId = null;
                runTonyQuickHoursProactiveCheck(0);
            }, POST_INJECT_CHECK_DELAY_MS);
        }

        /** Dopo turno utente (CF senza inject / solo testo): attende coda inject+recovery poi stesso check proattivo. */
        var POST_USER_TURN_QH_CHECK_MS = 3800;
        function scheduleTonyQuickHoursProactiveAfterUserTurn() {
            if (window.__tonyProactiveAskTimerId) clearTimeout(window.__tonyProactiveAskTimerId);
            if (window.__tonyIdleReminderTimerId) {
                clearTimeout(window.__tonyIdleReminderTimerId);
                window.__tonyIdleReminderTimerId = null;
            }
            if (window.__tonyProactiveFormState) window.__tonyProactiveFormState = null;
            window.__tonyProactiveAskTimerId = setTimeout(function() {
                window.__tonyProactiveAskTimerId = null;
                runTonyQuickHoursProactiveCheck(0);
            }, POST_USER_TURN_QH_CHECK_MS);
        }

        function runTonyQuickHoursProactiveCheck(retryCount) {
            retryCount = retryCount || 0;
            if (window.__tonyInjectionInProgress) {
                if (retryCount < 8) {
                    window.__tonyProactiveAskTimerId = setTimeout(function() {
                        window.__tonyProactiveAskTimerId = null;
                        runTonyQuickHoursProactiveCheck(retryCount + 1);
                    }, 400);
                }
                return;
            }
            var qhWin = tonyResolveQuickHoursWindow();
            if (!qhWin || !qhWin.document || !qhWin.document.getElementById('quick-hours-form')) {
                window.__tonyProactiveFormState = null;
                return;
            }
            var fc = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
            if (!fc || fc.formId !== 'field-workspace-ore-form') {
                if (retryCount < 6) {
                    window.__tonyProactiveAskTimerId = setTimeout(function() {
                        window.__tonyProactiveAskTimerId = null;
                        runTonyQuickHoursProactiveCheck(retryCount + 1);
                    }, 350);
                }
                return;
            }
            var hasReq = fc.requiredEmpty && fc.requiredEmpty.length > 0;
            var intE = (fc.interviewEmpty && fc.interviewEmpty.length) ? fc.interviewEmpty : [];
            var complete = !hasReq && intE.length === 0;
            window.__tonyProactiveFormState = { active: true, type: complete ? 'ready_for_save' : 'missing_fields', formId: 'field-workspace-ore-form', modalId: 'quick-hours-form' };
            window.__tonyIdleReminderTimerId = setTimeout(function() {
                window.__tonyIdleReminderTimerId = null;
                if (window.__tonyInjectionInProgress) return;
                var state = window.__tonyProactiveFormState;
                if (!state || !state.active || state.formId !== 'field-workspace-ore-form') return;
                if (!tonyResolveQuickHoursWindow()) { window.__tonyProactiveFormState = null; return; }
                var fc2 = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                if (!fc2 || fc2.formId !== 'field-workspace-ore-form') { window.__tonyProactiveFormState = null; return; }
                var hasReq2 = fc2.requiredEmpty && fc2.requiredEmpty.length > 0;
                var intE2 = (fc2.interviewEmpty && fc2.interviewEmpty.length) ? fc2.interviewEmpty : [];
                var complete2 = !hasReq2 && intE2.length === 0;
                var pauseAskRecent = window.__tonyQuickHoursCfAskedPauseAt && (Date.now() - window.__tonyQuickHoursCfAskedPauseAt) < 15000;
                var saveAskRecent = window.__tonyQuickHoursCfAskedSaveAt && (Date.now() - window.__tonyQuickHoursCfAskedSaveAt) < 15000;
                if (complete2 && saveAskRecent) {
                    window.__tonyProactiveFormState = null;
                    return;
                }
                if (!complete2 && intE2.length === 1 && intE2[0] === 'ora-break' && pauseAskRecent) {
                    window.__tonyProactiveFormState = null;
                    return;
                }
                if (complete2 && typeof window.__tonyTriggerAskForSaveConfirmation === 'function') {
                    window.__tonyTriggerAskForSaveConfirmation();
                } else if (!complete2 && typeof window.__tonyTriggerAskForMissingFields === 'function') {
                    var reqP = fc2.requiredEmpty && fc2.requiredEmpty.length ? fc2.requiredEmpty : [];
                    var intP = intE2;
                    var missMsg;
                    if (reqP.length) {
                        missMsg = 'Segna ore: servono ' + tonyMagazzinoInterviewLabels(fc2, reqP) + '.';
                    } else if (intP.length) {
                        var onlyBreak = intP.length === 1 && intP[0] === 'ora-break';
                        missMsg = onlyBreak
                            ? 'Segna ore: quanti minuti di pausa hai fatto? (rispondi con un numero, es. 30, oppure «nessuna pausa»).'
                            : ('Segna ore: indica ' + tonyMagazzinoInterviewLabels(fc2, intP) + '.');
                    }
                    if (missMsg) window.__tonyTriggerAskForMissingFields(missMsg);
                }
                window.__tonyProactiveFormState = null;
            }, IDLE_REMINDER_MS);
        }

        function getCurrentFormContext() {
            var preventivoFormEl = document.getElementById('preventivo-form');
            // Un solo preventivo-form nel progetto (nuovo-preventivo-standalone): niente dipendenza da pathname/rewrite.
            if (preventivoFormEl) {
                return buildTonyFormContext(preventivoFormEl, preventivoFormEl, '', 'pagina Nuovo Preventivo');
            }
            var qhCtx = getFieldWorkspaceQuickHoursFormContext();
            if (qhCtx) return qhCtx;
            var modal = document.querySelector('.modal.active');
            if (!modal) {
                return getTrattamentoCampoFormContextIfActive();
            }
            var modalStyle = window.getComputedStyle(modal);
            if (modalStyle.display === 'none' || modalStyle.visibility === 'hidden') {
                return getTrattamentoCampoFormContextIfActive();
            }
            var form = modal.querySelector('form');
            if (!form || !form.id) {
                return getTrattamentoCampoFormContextIfActive();
            }
            return buildTonyFormContext(form, modal, modal.id || '', 'modal attivo');
        }

        /** Usare da `processTonyCommand` (scope esterno a questo blocco) per contesto form dopo inject/open modal. */
        window.__tonyGetCurrentFormContext = getCurrentFormContext;
        window.__tonyScheduleQuickHoursProactiveAfterInject = scheduleTonyQuickHoursProactiveAfterInject;
        window.__tonyScheduleQuickHoursProactiveAfterUserTurn = scheduleTonyQuickHoursProactiveAfterUserTurn;

        fab.addEventListener('click', function() {
            panel.classList.add('is-open');
            try { if (typeof window.__tonyUnlockHtmlAudio === 'function') window.__tonyUnlockHtmlAudio(); } catch (eUnlock) {}
            try { if (typeof window.__tonyDocCaptureRefresh === 'function') window.__tonyDocCaptureRefresh(); } catch (eCapOpen) {}
            if (messagesEl.children.length === 0) {
                var welcomeMessage;
                var onboardingWelcome = resolvePlanForWidgetGate() === 'free' ? getTonyGuidaOnboardingFromWindow() : null;
                if (tonyIsCampoLikeWorkspaceForTony()) {
                    welcomeMessage = 'Sono Tony, il tuo assistente personale per questa app.';
                } else if (onboardingWelcome && onboardingWelcome.active) {
                    welcomeMessage = tonyGuidaOnboardingWelcomeMessage(onboardingWelcome);
                } else if (isTonyAdvancedActive) {
                    welcomeMessage = 'Ciao! Sono Tony, il tuo assistente. Posso rispondere a domande, aprire pagine, compilare form e molto altro. Prova ad esempio: "Apri il modulo attività" o "Portami ai terreni".';
                } else {
                    welcomeMessage = 'Ciao! Sono Tony, la guida dell\'app. Posso rispondere a domande su come funziona l\'app e dove trovare le cose.';
                }
                appendMessage(welcomeMessage, 'tony');
            }
            inputEl.focus();
            try { if (typeof window.__tonySyncKeyboardInset === 'function') window.__tonySyncKeyboardInset(); } catch (eKb) {}
        });

        function repairSttVoiceConcatenation(t) {
            var s = String(t || '').trim();
            if (s.length < 60) return s;
            var compact = s.replace(/\s+/g, '');
            if (!/segnasegna|oresegna|orecon|creaunlavoro|crealavoro/i.test(compact)) return s;
            var dotted = s.split(/\.\s+/).map(function (x) { return String(x || '').trim(); }).filter(Boolean);
            for (var di = dotted.length - 1; di >= 0; di--) {
                var cand = dotted[di];
                if (cand.length >= 12 && cand.length <= 200 && /\s/.test(cand)) return cand;
            }
            var tailSegna = s.match(/(Segna\s+le\s+ore[\s\S]{8,160})$/i);
            if (tailSegna && tailSegna[1]) return tailSegna[1].replace(/\s+/g, ' ').trim();
            var tailCrea = s.match(/(crea(?:\s+un)?\s+lavoro[\s\S]{12,220})$/i);
            if (tailCrea && tailCrea[1]) return tailCrea[1].replace(/\s+/g, ' ').trim();
            return s;
        }

        function finalizeVoiceUserTranscript(raw) {
            var rawIn = String(raw || '').trim();
            // raw → concat → lexicon IT/GFV → ? domande → collapse duplicati → (campo) segna-ore
            var t = collapseDuplicateVoiceTranscript(
                applyItalianVoiceQuestionPunctuation(
                    normalizeItalianSttTranscript(repairSttVoiceConcatenation(rawIn))
                )
            );
            try {
                if (tonyIsCampoLikeWorkspaceForTony()) {
                    t = repairSegnaOraVoiceTranscript(t);
                }
            } catch (eFv) { /* ignore */ }
            return t;
        }

        var pendingVoiceText = null;
        var isAutoMode = false;
        var isWaitingForTonyResponse = false; // Blocca mic fino a risposta (Protocollo Silenzio)
        var startListeningRef = null;
        var stopListeningRef = null;
        var autoModeTimeout = null;
        var AUTO_MODE_SILENCE_MS = 30000; // 30 secondi (inattività prima di spegnere microfono)
        var VOICE_SPEECH_END_COMMIT_MS = 450;
        var VOICE_SPEECH_END_COMMIT_FINAL_MS = 220;
        var VOICE_SPEECH_END_COMMIT_SEGNA_ORE_MS = 1200;

        function getVoiceSpeechEndCommitDelay(hasFinalText) {
            try {
                if (tonyIsCampoLikeWorkspaceForTony()) {
                    var pending = pendingVoiceText ? String(pendingVoiceText).trim() : '';
                    if (pending && (/\b(dalle|alle|iniziato|inizio|finito)\b/i.test(pending) ||
                        tonyExtractPauseMinutesFromUserBlob(pending) != null)) {
                        return VOICE_SPEECH_END_COMMIT_SEGNA_ORE_MS;
                    }
                }
            } catch (eDly) { /* ignore */ }
            return hasFinalText ? VOICE_SPEECH_END_COMMIT_FINAL_MS : VOICE_SPEECH_END_COMMIT_MS;
        }
        var VOICE_MIC_REOPEN_DELAY_MS = 100;
        var VOICE_RECOGNITION_RESTART_MS = 350;
        var VOICE_REOPEN_IDLE_DEFAULT_MS = 60;
        var voiceAutoSendTimer = null;
        var voiceMicReopenTimer = null;
        var voiceMicSuppressOnendUntil = 0;
        var voiceMicReopenDeferred = false;
        var voiceLastSendAt = 0;
        var TONY_SESSION_MAX_AGE_MS = 600000;
        var TONY_SESSION_STATE_KEY = 'tony_session_state';

        /** UID atteso della sessione (login / switcher). Serve a non ripristinare la chat di un altro utente. */
        function tonySessionOwnerUid() {
            try {
                var expected = sessionStorage.getItem('gfv_expected_user_id');
                if (expected) return String(expected);
            } catch (e0) { /* ignore */ }
            return '';
        }

        function clearTonyChatSessionStorage() {
            try {
                sessionStorage.removeItem(TONY_SESSION_STATE_KEY);
                sessionStorage.removeItem('gfv_tony_utente_ruoli');
            } catch (eClr) { /* ignore */ }
        }

        function clearTonyChatUi() {
            try {
                if (window.Tony && Array.isArray(window.Tony.chatHistory)) {
                    window.Tony.chatHistory = [];
                }
                if (messagesEl) {
                    while (messagesEl.firstChild) messagesEl.removeChild(messagesEl.firstChild);
                }
            } catch (eUi) { /* ignore */ }
        }

        /** Copia immutabile opts TTS — mai passare l'oggetto sendMessage per riferimento. */
        function copyVoiceTtsOpts(sendOpts, extra) {
            var o = sendOpts || {};
            var out = { fromVoice: !!o.fromVoice };
            if (extra && typeof extra === 'object') {
                Object.keys(extra).forEach(function (k) { out[k] = extra[k]; });
            }
            return out;
        }

        function playMicTurnCue() {
            try {
                var Ctx = window.AudioContext || window.webkitAudioContext;
                if (!Ctx) return;
                var ctx = window.__tonyMicCueCtx;
                if (!ctx) ctx = window.__tonyMicCueCtx = new Ctx();
                if (ctx.state === 'suspended') {
                    ctx.resume().catch(function () { /* ignore */ });
                }
                var osc = ctx.createOscillator();
                var gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.value = 880;
                gain.gain.value = 0.07;
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start();
                osc.stop(ctx.currentTime + 0.11);
            } catch (eCue) { /* ignore */ }
        }

        function clearVoiceMicReopenTimer() {
            if (voiceMicReopenTimer) {
                clearTimeout(voiceMicReopenTimer);
                voiceMicReopenTimer = null;
            }
        }

        function logVoiceAuto(msg, detail) {
            if (typeof console !== 'undefined' && console.log) {
                tonyDebugLog('[Tony Voice Auto]', msg, detail != null ? detail : '');
            }
        }

        /** Coda TTS o elemento audio in riproduzione (esclude solo il flag __tonyIsSpeaking). */
        function tonyAudioPipelineHasPendingAudio() {
            return !!((window.__tonyAudioQueue && window.__tonyAudioQueue.length > 0) ||
                tonyAudioElementPlaying());
        }

        /** Un solo punto di riapertura mic in auto-mode (evita loop onend + TTS + speechend vuoto). */
        function scheduleMicReopenInAutoMode(delayMs) {
            if (!isAutoMode) {
                logVoiceAuto('reopen skip: auto-mode off');
                return;
            }
            var delay = typeof delayMs === 'number' ? delayMs : VOICE_RECOGNITION_RESTART_MS;
            clearVoiceMicReopenTimer();
            voiceMicSuppressOnendUntil = Date.now() + delay + 80;
            logVoiceAuto('reopen scheduled', delay + 'ms');
            voiceMicReopenTimer = setTimeout(function () {
                voiceMicReopenTimer = null;
                if (!isAutoMode) {
                    logVoiceAuto('reopen aborted: auto-mode off');
                    return;
                }
                if (isWaitingForTonyResponse) {
                    logVoiceAuto('reopen aborted: waiting CF/TTS');
                    return;
                }
                if (_isSendingMessage) {
                    logVoiceAuto('reopen aborted: sending message');
                    return;
                }
                if (tonyAudioPipelineActive()) {
                    logVoiceAuto('reopen aborted: pipeline active');
                    return;
                }
                logVoiceAuto('reopen mic now');
                resetAutoModeTimeout();
                if (startListeningRef) startListeningRef();
            }, delay);
        }

        function clearVoiceAutoSendTimer() {
            if (voiceAutoSendTimer) {
                clearTimeout(voiceAutoSendTimer);
                voiceAutoSendTimer = null;
            }
        }

        function saveTonyState() {
            try {
                var chatHistory = marcaChatHistoryProattivi(
                    togliConfermeSalvataggioVecchie(
                        (window.Tony && window.Tony.chatHistory) ? window.Tony.chatHistory : []
                    ),
                    window.location.pathname
                );
                var state = {
                    uid: tonySessionOwnerUid(),
                    chatHistory: chatHistory,
                    lastPath: window.location.pathname,
                    timestamp: Date.now()
                };
                sessionStorage.setItem(TONY_SESSION_STATE_KEY, JSON.stringify(state));
                var moduli = window.Tony && window.Tony.context && (window.Tony.context.dashboard && window.Tony.context.dashboard.moduli_attivi || window.Tony.context.moduli_attivi);
                if (Array.isArray(moduli) && moduli.length > 0) {
                    sessionStorage.setItem(TONY_MODULI_STORAGE_KEY, JSON.stringify(moduli));
                }
            } catch (e) { console.warn('[Tony] saveTonyState:', e); }
        }
        try { window.__tonySaveTonyState = saveTonyState; } catch (eSaveHook) { /* ignore */ }

        function restoreTonyState() {
            try {
                var savedModuli = sessionStorage.getItem(TONY_MODULI_STORAGE_KEY);
                if (savedModuli && window.Tony && typeof window.Tony.setContext === 'function') {
                    try {
                        var moduli = JSON.parse(savedModuli);
                        if (Array.isArray(moduli) && moduli.length > 0) {
                            window.Tony.setContext('dashboard', { info_azienda: { moduli_attivi: moduli }, moduli_attivi: moduli });
                            try { window.dispatchEvent(new CustomEvent('tony-module-updated', { detail: { modules: moduli } })); } catch (ev) {}
                        }
                    } catch (e) {}
                }
                if (isPaginaNonHubModulo(window.location.pathname) && window.Tony && typeof window.Tony.setContext === 'function') {
                    try { window.Tony.setContext('hubStatus', null); } catch (eHubClr0) { /* ignore */ }
                }
                var saved = sessionStorage.getItem(TONY_SESSION_STATE_KEY);
                if (!saved) return;
                var state = JSON.parse(saved);
                if (Date.now() - state.timestamp > TONY_SESSION_MAX_AGE_MS) {
                    clearTonyChatSessionStorage();
                    return;
                }
                var owner = tonySessionOwnerUid();
                if ((state.uid && owner && state.uid !== owner) || (!state.uid && owner)) {
                    clearTonyChatSessionStorage();
                    return;
                }

                if (state.chatHistory && state.chatHistory.length && window.Tony) {
                    // Collapse user turns duplicati consecutivi (regressione ensure+CF _pushChatTurn).
                    var filtrata = filtraProattiviAltrePagine(
                        state.chatHistory,
                        state.lastPath,
                        window.location.pathname
                    );
                    var deduped = [];
                    for (var di = 0; di < filtrata.length; di++) {
                        var dm = filtrata[di];
                        if (!dm) continue;
                        var dTxt = (dm.parts && dm.parts[0]) ? String(dm.parts[0].text || '').trim() : '';
                        var prev = deduped.length ? deduped[deduped.length - 1] : null;
                        var prevTxt = prev && prev.parts && prev.parts[0]
                            ? String(prev.parts[0].text || '').trim()
                            : '';
                        if (prev && prev.role === 'user' && dm.role === 'user' && dTxt && dTxt === prevTxt) {
                            continue;
                        }
                        deduped.push(dm);
                    }
                    deduped = togliConfermeSalvataggioVecchie(deduped);
                    var corrente = Array.isArray(window.Tony.chatHistory) ? window.Tony.chatHistory.slice() : [];
                    var merged = unisciChatRipristinata(deduped, corrente);
                    window.Tony.chatHistory = merged;
                    // Dopo F5 i turni ripristinati non forniscono orari/pausa (fence solo parse ore).
                    try {
                        window.__tonySegnaOreHistoryFenceIndex = merged.length;
                        window.__tonySegnaOreRichiestaStartIndex = null;
                    } catch (eFence) { /* ignore */ }
                    var chatVuota = !messagesEl || !messagesEl.firstChild;
                    if (chatVuota && messagesEl) {
                        for (var i = 0; i < merged.length; i++) {
                            var m = merged[i];
                            var txt = (m.parts && m.parts[0]) ? m.parts[0].text : '';
                            if (!txt) continue;
                            var role = m.role === 'user' ? 'user' : 'tony';
                            appendMessage(txt, role);
                        }
                    }
                }

                /* Modalità vocale continua: non ripristinare al reload (serve tap mic = gesto utente). */
            } catch (e) { console.warn('[Tony] restoreTonyState:', e); }
        }

        function tonyHasAlreadyRespondedInSession() {
            try {
                var hist = (window.Tony && window.Tony.chatHistory) ? window.Tony.chatHistory : [];
                return chatHistoryHaRispostaReale(hist, window.location.pathname);
            } catch (eHist) { /* ignore */ }
            return false;
        }

        function resetAutoModeTimeout() {
            if (autoModeTimeout) clearTimeout(autoModeTimeout);
            if (!isAutoMode) return;
            autoModeTimeout = setTimeout(function() {
                tonyDebugLog('[Tony] Inattività raggiunta. Spengo tutto.');
                toggleAutoMode(false, 'inactivity');
                appendMessage('Sessione vocale scaduta per inattività.', 'tony');
            }, AUTO_MODE_SILENCE_MS);
        }

        var AUTO_MODE_OFF_REASONS = { 'user-mic': 1, 'panel-close': 1, inactivity: 1, 'voice-farewell': 1, 'mic-error': 1 };

        function toggleAutoMode(active, reason) {
            if (!active) {
                if (!isAutoMode) return;
                if (!reason || !AUTO_MODE_OFF_REASONS[reason]) {
                    console.warn('[Tony] Auto-mode off ignorato (motivo non autorizzato):', reason || '(vuoto)');
                    return;
                }
            }
            isAutoMode = active;
            voiceMicReopenDeferred = false;
            if (autoModeTimeout) {
                clearTimeout(autoModeTimeout);
                autoModeTimeout = null;
            }
            if (active) {
                isWaitingForTonyResponse = false;
                panel.classList.add('is-auto-mode');
                tonyDebugLog('[Tony] Modalità continua attivata.');
                try { if (typeof window.__tonyUnlockHtmlAudio === 'function') window.__tonyUnlockHtmlAudio(); } catch (eUnlockAm) {}
                if (startListeningRef) startListeningRef();
                resetAutoModeTimeout();
            } else {
                isWaitingForTonyResponse = false;
                clearVoiceAutoSendTimer();
                clearVoiceMicReopenTimer();
                if (clearTonyAudioPipelineCore) {
                    clearTonyAudioPipelineCore({ bump: false, reason: 'auto_mode_off' });
                }
                if (stopListeningRef) stopListeningRef();
                panel.classList.remove('is-auto-mode');
                micBtn.classList.remove('tony-mic-active', 'is-auto-mode', 'tony-mic-transcribing');
                // Motore registratore: rilascia il microfono (spegne l'indicatore rosso di iOS).
                try {
                    if (window.recognition && typeof window.recognition.release === 'function') window.recognition.release();
                } catch (eRel) { /* ignore */ }
                tonyDebugLog('[Tony] Modalità continua disattivata.', reason ? '(' + reason + ')' : '');
            }
            saveTonyState();
        }

        function reopenMicIfAutoMode() {
            scheduleMicReopenInAutoMode(VOICE_MIC_REOPEN_DELAY_MS);
        }

        function scheduleReopenMicIfIdle(delayMs) {
            scheduleMicReopenInAutoMode(typeof delayMs === 'number' ? delayMs : VOICE_REOPEN_IDLE_DEFAULT_MS);
        }

        var voiceApi = initTonyVoice({
            onPlayEnd: function(opts) {
                if (opts && opts.voiceFarewellEnd === true) {
                    isWaitingForTonyResponse = false;
                    voiceMicReopenDeferred = false;
                    logVoiceAuto('TTS end → voice farewell');
                    if (isAutoMode) toggleAutoMode(false, 'voice-farewell');
                    return;
                }
                if (_isSendingMessage) {
                    voiceMicReopenDeferred = true;
                    logVoiceAuto('TTS end deferred: CF still sending');
                    return;
                }
                if (tonyAudioPipelineHasPendingAudio()) {
                    logVoiceAuto('TTS end deferred: audio pending');
                    return;
                }
                voiceMicReopenDeferred = false;
                isWaitingForTonyResponse = false;
                logVoiceAuto('TTS pipeline idle', isAutoMode ? '→ reopen mic' : 'auto-mode off');
                if (isAutoMode) scheduleReopenMicIfIdle(50);
            },
            onPlayStart: function() {
                if (autoModeTimeout) { clearTimeout(autoModeTimeout); autoModeTimeout = null; }
                if (typeof stopListeningRef === 'function') stopListeningRef();
            },
            onTtsError: function(err) {
                var ttsMsg = err && err.message ? String(err.message) : '';
                if (/Per oggi Tony ha raggiunto/i.test(ttsMsg)) {
                    appendMessage(ttsMsg, 'error');
                }
            }
        });
        function getTonyPendingQueueTexts() {
            var q = window.__tonyAudioQueue || [];
            return q.map(function(item) {
                return item && item.text ? String(item.text) : '';
            }).filter(function(t) { return !!t; });
        }

        function speakUnspokenVoiceSegments(segments, speakOpts, genOverride) {
            if (!segments || !segments.length) return;
            var voiceGen = genOverride != null ? genOverride : (typeof window.__tonyGeneration === 'number' ? window.__tonyGeneration : undefined);
            batchSentencesForTts(segments).forEach(function(batch) {
                var ttsText = joinSentencesForItalianTts(batch);
                if (!ttsText || ttsText.length < 2) return;
                if (prefetchTonyTTS) {
                    try { prefetchTonyTTS(ttsText, voiceGen); } catch (ePfUnspoken) { /* ignore */ }
                }
                speakWithTTS(ttsText, copyVoiceTtsOpts(speakOpts, voiceGen != null ? { gen: voiceGen } : null));
            });
        }

        var speakWithTTS = voiceApi.speakWithTTS;
        var prefetchTonyTTS = voiceApi.prefetchTonyTTS;
        var clearTonyAudioPipelineCore = voiceApi.clearTonyAudioPipeline;

        function syncVoiceSessionAfterPipelineIdle() {
            if (tonyAudioPipelineActive() || _isSendingMessage) return;
            if (!isWaitingForTonyResponse) return;
            isWaitingForTonyResponse = false;
            if (isAutoMode) scheduleReopenMicIfIdle(VOICE_MIC_REOPEN_DELAY_MS);
        }

        function clearTonyAudioPipeline(options) {
            options = options || {};
            if (clearTonyAudioPipelineCore) clearTonyAudioPipelineCore(options);
            if (options.reason === 'auto_mode_off' || options.reason === 'panel_close') return;
            syncVoiceSessionAfterPipelineIdle();
        }

        function tonyAudioElementPlaying() {
            var a = window.currentTonyAudio;
            if (!a) return false;
            try {
                if (a.error) return false;
                return !a.paused && !a.ended;
            } catch (_) {
                return false;
            }
        }

        function tonyAudioPipelineActive() {
            return !!(window.__tonyIsSpeaking ||
                (window.__tonyAudioQueue && window.__tonyAudioQueue.length > 0) ||
                tonyAudioElementPlaying());
        }

        closeBtn.addEventListener('click', function() {
            isWaitingForTonyResponse = false;
            if (clearTonyAudioPipeline) clearTonyAudioPipeline({ bump: false, reason: 'panel_close' });
            if (window.TonyFormInjector && typeof window.TonyFormInjector.stopLavoroCreationFlow === 'function') {
                window.TonyFormInjector.stopLavoroCreationFlow();
            } else {
                window.__tonyLavoroCreationFlow = false;
            }
            panel.classList.remove('is-open');
            pendingVoiceText = null;
            toggleAutoMode(false, 'panel-close');
            var vc = document.getElementById('tony-voice-confirm');
            if (vc) vc.style.display = 'none';
        });

        function tonyIsCoarsePointerOrMobile() {
            try {
                if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
                if (/Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent || '')) return true;
            } catch (e) { /* ignore */ }
            return false;
        }

        function openTonyChatPanel() {
            if (!panel) return;
            panel.classList.add('is-open');
            if (inputEl && typeof inputEl.focus === 'function') {
                try { inputEl.focus({ preventScroll: true }); } catch (eFocus) { inputEl.focus(); }
            }
        }
        window.__tonyOpenChatPanel = openTonyChatPanel;

        function getFriendlyGreeting() {
            var greetings = [
                'Ehilà!',
                'Buongiorno! Tutto bene?',
                'Ciao! Facciamo il punto?',
                'Salve! Come va?',
                'Ehi! Pronto a dare un\'occhiata?'
            ];
            return greetings[Math.floor(Math.random() * greetings.length)];
        }
        function formatFriendlyBriefing(data) {
            return formatDashboardOpsBriefingText(data);
        }
        window.getFriendlyGreeting = getFriendlyGreeting;
        window.formatFriendlyBriefing = formatFriendlyBriefing;
        window.buildDashboardRiassuntoText = function(b) {
            return buildDashboardRiassuntoText(b, formatFriendlyBriefing(b));
        };
        window.__tonySayGreeting = function(t) { speakWithTTS(t || getFriendlyGreeting(), {}); };

        var _codaInvioTony = [];
        var _timerScadenzaCodaInvio = null;
        var _codaInvioInstallata = false;
        var _svuotaCodaInCorso = false;
        var _codaTurnoInCorso = false;
        var _codaRispostaInArrivo = false;

        function statoCodaInvio() {
            var typing = false;
            try {
                typing = !!(messagesEl && messagesEl.querySelector('.tony-msg.typing'));
            } catch (eTyp) { typing = false; }
            return {
                pronto: !!(window.Tony && typeof window.Tony.isReady === 'function' && window.Tony.isReady()),
                inInvio: !!_isSendingMessage,
                rispostaInCorso: !!(isWaitingForTonyResponse || typing)
            };
        }

        function togliBollaInAttesa(id) {
            if (!messagesEl || !id) return;
            var el = messagesEl.querySelector('[data-coda-id="' + String(id).replace(/"/g, '') + '"]');
            if (el) el.remove();
        }

        function togliBolleERigaAttesa() {
            if (messagesEl) {
                var bolle = messagesEl.querySelectorAll('[data-stato="in-attesa"]');
                for (var bi = 0; bi < bolle.length; bi++) bolle[bi].remove();
            }
            var stato = document.getElementById('tony-stato-preparazione');
            if (stato) stato.remove();
        }

        function disegnaBollaInAttesa(voce) {
            if (!messagesEl || !voce) return;
            var div = document.createElement('div');
            div.className = 'tony-msg user tony-in-attesa';
            div.setAttribute('data-stato', 'in-attesa');
            div.setAttribute('data-coda-id', voce.id);
            div.textContent = voce.text;
            messagesEl.appendChild(div);
            var stato = document.getElementById('tony-stato-preparazione');
            if (!stato) {
                stato = document.createElement('div');
                stato.id = 'tony-stato-preparazione';
                stato.className = 'tony-stato-preparazione';
                stato.textContent = 'In attesa che Tony sia pronto…';
            }
            messagesEl.appendChild(stato);
            messagesEl.scrollTop = messagesEl.scrollHeight;
        }

        function annullaTimerScadenzaCoda() {
            if (_timerScadenzaCodaInvio) {
                clearTimeout(_timerScadenzaCodaInvio);
                _timerScadenzaCodaInvio = null;
            }
        }

        function mettiInCodaInvioTony(text) {
            var esito = accodaInvio(_codaInvioTony, { text: text, ts: Date.now() }, { max: 3 });
            _codaInvioTony = esito.coda;
            if (inputEl) inputEl.value = '';
            if (esito.duplicata) return;
            if (esito.scartata) togliBollaInAttesa(esito.scartata.id);
            var voce = _codaInvioTony.length ? _codaInvioTony[_codaInvioTony.length - 1] : null;
            if (voce) disegnaBollaInAttesa(voce);
            if (esito.scartata) appendMessage('Ho tenuto solo gli ultimi messaggi.', 'tony');
            if (!_timerScadenzaCodaInvio) {
                _timerScadenzaCodaInvio = setTimeout(scadeCodaInvioTony, LIMITE_ATTESA_MS);
            }
        }

        function scadeCodaInvioTony() {
            _timerScadenzaCodaInvio = null;
            if (!_codaInvioTony.length) return;
            if (window.Tony && typeof window.Tony.isReady === 'function' && window.Tony.isReady()) {
                svuotaCodaInvioTony();
                return;
            }
            var testo = testoDaRimettereNelCampo(_codaInvioTony);
            _codaInvioTony = [];
            togliBolleERigaAttesa();
            appendMessage('Tony non è pronto. Riprova tra poco.', 'error');
            if (inputEl && testo) inputEl.value = testo;
        }

        function chiudiTurnoCodaInvio() {
            _codaRispostaInArrivo = false;
            if (!_codaTurnoInCorso) return;
            _codaTurnoInCorso = false;
            svuotaCodaInvioTony();
        }

        function svuotaCodaInvioTony() {
            if (!TONY_QUEUE_ENABLED) return;
            if (_codaTurnoInCorso || _svuotaCodaInCorso) return;
            _svuotaCodaInCorso = true;
            var inviato = false;
            try {
                var esito = prossimoDaInviare(_codaInvioTony, statoCodaInvio());
                if (!esito.voce) return;
                _codaInvioTony = esito.coda;
                togliBollaInAttesa(esito.voce.id);
                if (!_codaInvioTony.length) {
                    var riga = document.getElementById('tony-stato-preparazione');
                    if (riga) riga.remove();
                    annullaTimerScadenzaCoda();
                }
                _codaTurnoInCorso = true;
                _codaRispostaInArrivo = false;
                inviato = true;
                sendMessage(esito.voce.text, { _dallaCoda: true });
            } finally {
                _svuotaCodaInCorso = false;
            }
            if (!inviato || _codaRispostaInArrivo || _isSendingMessage) return;
            _codaTurnoInCorso = false;
            svuotaCodaInvioTony();
        }

        function installaCodaInvioTony() {
            if (!TONY_QUEUE_ENABLED || _codaInvioInstallata) return;
            _codaInvioInstallata = true;
            window.addEventListener('tony-widget-ready', function () {
                svuotaCodaInvioTony();
            });
            window.addEventListener('pagehide', function () {
                annullaTimerScadenzaCoda();
                _codaInvioTony = [];
            });
        }

        function sendMessage(overrideText, opts) {
            opts = opts || {};
            var isRealCfTurn = !opts.proactive && !opts._displayOnly;
            if (isRealCfTurn && _isSendingMessage && !opts.fromVoice) {
                console.warn('[Tony] sendMessage ignorato: richiesta già in corso (anti-flood).');
                return;
            }
            var voiceTurnGuardId = null;
            function clearVoiceTurnGuard() {
                if (voiceTurnGuardId) {
                    clearTimeout(voiceTurnGuardId);
                    voiceTurnGuardId = null;
                }
            }
            function scheduleVoiceTurnGuard() {
                if (!opts.fromVoice) return;
                clearVoiceTurnGuard();
                voiceTurnGuardId = setTimeout(function() {
                    voiceTurnGuardId = null;
                    if (!isWaitingForTonyResponse || _isSendingMessage) return;
                    console.warn('[Tony] Turno vocale bloccato senza invio al server — sblocco microfono');
                    isWaitingForTonyResponse = false;
                    removeTyping();
                    reopenMicIfAutoMode();
                    appendMessage('Non sono riuscito a inviare la domanda. Riprova.', 'error');
                }, 3500);
            }
            function releaseVoiceTurnFromIntercept() {
                clearVoiceTurnGuard();
                if (opts.fromVoice) {
                    isWaitingForTonyResponse = false;
                    reopenMicIfAutoMode();
                }
            }
            if (window.__tonyProactiveAskTimerId) {
                clearTimeout(window.__tonyProactiveAskTimerId);
                window.__tonyProactiveAskTimerId = null;
            }
            if (window.__tonyIdleReminderTimerId) {
                clearTimeout(window.__tonyIdleReminderTimerId);
                window.__tonyIdleReminderTimerId = null;
            }
            if (window.__tonyProactiveFormState) window.__tonyProactiveFormState = null;
            var text = (overrideText != null ? String(overrideText).trim() : (inputEl.value || '').trim());
            if (!text) return;
            var rawUserBubbleText = text;
            if (!opts.proactive && tonyIsCampoLikeWorkspaceForTony()) {
                text = repairSegnaOraVoiceTranscript(text);
                if (text !== String(rawUserBubbleText).trim()) {
                    tonyDebugLog('[Tony] Segna ore: testo vocale ripulito STT →', text);
                }
            }
            try {
            if (opts.fromVoice && _isSendingMessage) {
                if (tonyIsLocalLavoroCreationIntent(text) || window.__tonyLavoroCreationFlow ||
                    window.__tonyLavoroCreationTurnBusy) {
                    console.warn('[Tony] Voice: ignoro crea lavoro duplicato (turno già in corso).');
                    return;
                }
                var voiceRetryEarly = typeof opts._voiceRetry === 'number' ? opts._voiceRetry : 0;
                if (voiceRetryEarly < 20) {
                    console.warn('[Tony] Voice: coda CF occupata, riprovo tra 400 ms (' + (voiceRetryEarly + 1) + '/20)');
                    setTimeout(function() {
                        sendMessage(overrideText, Object.assign({}, opts, { _voiceRetry: voiceRetryEarly + 1 }));
                    }, 400);
                    return;
                }
                console.warn('[Tony] Voice: coda CF bloccata — reset forzato');
                _isSendingMessage = false;
                if (window.__tonySendWatchdogId) {
                    clearTimeout(window.__tonySendWatchdogId);
                    window.__tonySendWatchdogId = null;
                }
            }
            if (!opts.proactive && clearTonyAudioPipeline) {
                clearTonyAudioPipeline({ bump: true, reason: 'user_turn' });
            }
            if (opts.fromVoice) {
                clearVoiceAutoSendTimer();
                isWaitingForTonyResponse = true;
                pendingVoiceText = null;
                if (typeof stopListeningRef === 'function') stopListeningRef();
                tonyDebugLog('[Tony] Voice turn avviato (build ' + (window.__TONY_CLIENT_BUILD || '?') + '):', text.slice(0, 80));
            }
            if (!opts.proactive && !opts._displayOnly) tonyE2eTurnStart();
            if (!window.Tony || !window.Tony.isReady()) {
                if (TONY_QUEUE_ENABLED && !opts._dallaCoda && !opts.proactive && !opts.fromVoice) {
                    mettiInCodaInvioTony(text);
                    return;
                }
                if (TONY_QUEUE_ENABLED && opts._dallaCoda) {
                    return;
                }
                releaseVoiceTurnFromIntercept();
                appendMessage('Tony non è ancora pronto. Attendi qualche secondo e riprova.', 'error');
                return;
            }
            if (window.__tonyFreemiumBlocked || window.__GFV_TONY_E2E_FORCE_FREEMIUM) {
                releaseVoiceTurnFromIntercept();
                appendMessage('Tony non è disponibile sul piano Free. Passa al piano Base dalla pagina Abbonamento.', 'error');
                return;
            }
            if (opts.proactive && opts._displayOnly) {
                appendMessage(text, 'tony');
                if (window.Tony && Array.isArray(window.Tony.chatHistory)) {
                    window.Tony.chatHistory.push(marcaMessaggioProattivo(
                        { role: 'model', parts: [{ text: text }] },
                        window.location.pathname
                    ));
                }
                var shouldOpenPanel = opts.openPanel === true ||
                    (opts.openPanel !== false && tonyIsCoarsePointerOrMobile() && opts.speak === false);
                if (shouldOpenPanel) openTonyChatPanel();
                saveTonyState();
                if (opts.speak === true && typeof speakWithTTS === 'function') {
                    speakWithTTS(text, { dashboardBriefing: true });
                } else if (opts.speak !== false && typeof speakWithTTS === 'function') {
                    speakWithTTS(text, {});
                } else if (opts.speak === true && window.Tony && typeof window.Tony.speak === 'function') {
                    window.Tony.speak(text);
                }
                if (opts.fromVoice) isWaitingForTonyResponse = false;
                return;
            }
            if (!opts.proactive && !opts._suppressUserBubble) {
                // Bolla e last-message: testo originale digitato (non la riparazione STT «segna ore»→«segna le ore»).
                tonySetLastUserMessage(rawUserBubbleText);
                try { tonyFotoLavoroSceltoUtente(); } catch (eFoto) { /* ignore */ }
            }
            var tonyHaGiaRispostoPrimaTurno = tonyHasAlreadyRespondedInSession();
            if (checkFarewellIntent(text, { tonyHaGiaRisposto: tonyHaGiaRispostoPrimaTurno, tonyOffriva: tonyComputeTonyOffriva() })) opts.isClosingSession = true;
            if (window.speechSynthesis) window.speechSynthesis.cancel();
            var userBubbleWritten = false;
            if (!opts.proactive && !opts._suppressUserBubble) {
                inputEl.value = '';
                appendMessage(rawUserBubbleText, 'user');
                tonyEnsureUserTurnInChatHistory(rawUserBubbleText);
                userBubbleWritten = true;
            }
            var tonyEarlyTypingTimer = null;
            var tonyEarlyTypingNode = null;
            function cancelTonyEarlyTyping() {
                if (tonyEarlyTypingTimer) {
                    clearTimeout(tonyEarlyTypingTimer);
                    tonyEarlyTypingTimer = null;
                }
                if (tonyEarlyTypingNode && tonyEarlyTypingNode.parentNode) {
                    tonyEarlyTypingNode.remove();
                }
                tonyEarlyTypingNode = null;
            }
            if (!opts.proactive) {
                tonyEarlyTypingTimer = setTimeout(function() {
                    tonyEarlyTypingTimer = null;
                    appendMessage('Sto controllando...', 'typing');
                    try {
                        var typingBox = document.getElementById('tony-messages');
                        var typingNodes = typingBox ? typingBox.querySelectorAll('.tony-msg.typing') : [];
                        tonyEarlyTypingNode = typingNodes.length ? typingNodes[typingNodes.length - 1] : null;
                    } catch (eTypingNode) {
                        tonyEarlyTypingNode = null;
                    }
                    if (typeof window.__tonyWarmTTS === 'function') {
                        try { window.__tonyWarmTTS(); } catch (eWarm) { /* ignore */ }
                    }
                }, 150);
            }
            saveTonyState();

            // Acconto cantina/cooperativa: intent locale (niente CF). Salva solo dopo conferma esplicita.
            if (!opts.proactive && !opts._skipAccontoIntent) {
                try {
                    var accontoHandled = false;
                    var pendingAcconto = null;
                    try { pendingAcconto = window.__tonyPendingAcconto; } catch (ePendA) { pendingAcconto = null; }
                    if (pendingAcconto && isConfermaNegativa(text)) {
                        cancelTonyEarlyTyping();
                        try { window.__tonyPendingAcconto = null; } catch (eClrA) { /* ignore */ }
                        appendMessage('Ok, non registro l’acconto.', 'tony');
                        if (window.Tony && Array.isArray(window.Tony.chatHistory)) {
                            window.Tony.chatHistory.push({ role: 'model', parts: [{ text: 'Ok, non registro l’acconto.' }] });
                        }
                        saveTonyState();
                        releaseVoiceTurnFromIntercept();
                        accontoHandled = true;
                    } else if (pendingAcconto && isConfermaAffermativa(text)) {
                        cancelTonyEarlyTyping();
                        accontoHandled = true;
                        (async function() {
                            try {
                                var entrateMod = await import('../../services/entrate-service.js');
                                var ivaFields = {};
                                try {
                                    var ivaMod = await import('../../models/IvaConfig.js');
                                    var sug = ivaMod.suggerisciAliquotaPerTipo({
                                        tipo: pendingAcconto.tipo || 'acconto',
                                        categoriaProdotto: pendingAcconto.categoriaProdotto || null
                                    });
                                    if (sug) {
                                        ivaFields = {
                                            categoriaIva: sug.categoriaIva,
                                            aliquotaIva: sug.aliquotaIva,
                                            naturaIva: sug.naturaIva
                                        };
                                    }
                                } catch (eIvaA) { /* default silenzioso opzionale */ }
                                await entrateMod.createEntrata({
                                    data: pendingAcconto.data,
                                    tipo: pendingAcconto.tipo || 'acconto',
                                    importo: pendingAcconto.importo,
                                    acquirenteId: pendingAcconto.acquirenteId,
                                    conferimentoId: pendingAcconto.conferimentoId,
                                    descrizione: pendingAcconto.tipo === 'saldo' ? 'Saldo conferimento' : 'Acconto conferimento',
                                    incassato: true,
                                    dataIncasso: pendingAcconto.data,
                                    categoriaIva: ivaFields.categoriaIva || null,
                                    aliquotaIva: ivaFields.aliquotaIva != null ? ivaFields.aliquotaIva : null,
                                    naturaIva: ivaFields.naturaIva || null
                                });
                                try { window.__tonyPendingAcconto = null; } catch (eClrB) { /* ignore */ }
                                var okMsg = 'Registrato. Lo trovi in Vendite ed entrate.';
                                appendMessage(okMsg, 'tony');
                                if (window.Tony && Array.isArray(window.Tony.chatHistory)) {
                                    window.Tony.chatHistory.push({ role: 'model', parts: [{ text: okMsg }] });
                                }
                                if (typeof speakWithTTS === 'function') speakWithTTS(okMsg, {});
                                saveTonyState();
                            } catch (eSaveA) {
                                var errMsg = 'Non sono riuscito a salvare l’acconto: ' + (eSaveA && eSaveA.message ? eSaveA.message : 'errore');
                                appendMessage(errMsg, 'error');
                            } finally {
                                releaseVoiceTurnFromIntercept();
                            }
                        })();
                    } else if (isAccontoUtterance(text)) {
                        cancelTonyEarlyTyping();
                        accontoHandled = true;
                        (async function() {
                            try {
                                var acqMod = await import('../../services/acquirenti-service.js');
                                var confMod = await import('../../services/conferimenti-service.js');
                                var acquirenti = await acqMod.getAllAcquirenti().catch(function() { return []; });
                                var conferimenti = await confMod.getAllConferimenti({ stato: 'aperto' }).catch(function() { return []; });
                                var todayIso = typeof tonyOggiIsoLocale === 'function'
                                    ? tonyOggiIsoLocale()
                                    : (function() {
                                        var d = new Date();
                                        function p(n) { return (n < 10 ? '0' : '') + n; }
                                        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
                                    })();
                                var resolved = resolveAccontoIntent(text, {
                                    acquirenti: acquirenti,
                                    conferimenti: conferimenti,
                                    todayIso: todayIso
                                });
                                if (!resolved.handled) {
                                    sendMessage(text, Object.assign({}, opts, { _skipAccontoIntent: true, _suppressUserBubble: true }));
                                    return;
                                }
                                if (resolved.stato === 'conferma' && resolved.pending) {
                                    try { window.__tonyPendingAcconto = resolved.pending; } catch (eSetP) { /* ignore */ }
                                } else {
                                    try { window.__tonyPendingAcconto = null; } catch (eClrC) { /* ignore */ }
                                }
                                appendMessage(resolved.replyText, 'tony');
                                if (window.Tony && Array.isArray(window.Tony.chatHistory)) {
                                    window.Tony.chatHistory.push({ role: 'model', parts: [{ text: resolved.replyText }] });
                                }
                                if (typeof speakWithTTS === 'function') speakWithTTS(resolved.replyText, {});
                                saveTonyState();
                            } catch (eAcc) {
                                console.warn('[Tony] Intent acconto fallito, passo alla CF', eAcc);
                                sendMessage(text, Object.assign({}, opts, { _skipAccontoIntent: true, _suppressUserBubble: true }));
                                return;
                            } finally {
                                releaseVoiceTurnFromIntercept();
                            }
                        })();
                    }
                    if (accontoHandled) return;
                } catch (eAccOuter) {
                    console.warn('[Tony] Acconto intercept', eAccOuter);
                }
            }

            // «Va bene» sulla fascia libera proposta: mette quegli orari, non salva il turno in conflitto.
            if (!opts.proactive && isTonySaveConfirmText(text)) {
                var propostaLibera = null;
                try { propostaLibera = window.__tonySegnaOrePropostaLibera; } catch (eProp0) { propostaLibera = null; }
                if (propostaLibera && propostaLibera.inizio && propostaLibera.fine) {
                    cancelTonyEarlyTyping();
                    try { window.__tonySegnaOrePropostaLibera = null; } catch (eProp1) { /* ignore */ }
                    var targetProp = resolveSegnaOreTargetWindow();
                    if (targetProp && targetProp.doc) {
                        var idsProp = getSegnaOreDomFieldIds(targetProp.formKind);
                        function scriviOra(idCampo, valore) {
                            var elOra = targetProp.doc.getElementById(idCampo);
                            if (!elOra) return;
                            elOra.value = valore;
                            try { elOra.dispatchEvent(new Event('input', { bubbles: true })); } catch (eInP) { /* ignore */ }
                            try { elOra.dispatchEvent(new Event('change', { bubbles: true })); } catch (eChP) { /* ignore */ }
                        }
                        scriviOra(idsProp.start, propostaLibera.inizio);
                        scriviOra(idsProp.end, propostaLibera.fine);
                        var modalProp = targetProp.doc.getElementById('ora-modal');
                        if (modalProp) modalProp.classList.add('active');
                        var stateProp = readSegnaOreDomState(targetProp);
                        Promise.resolve(tonyMessaggioSegnaOre(targetProp, stateProp, { pauseAcknowledged: true })).then(function(msgProp) {
                            tonyFinishSegnaOreLocalIntercept(text, msgProp, {
                                appendMessage: appendMessage,
                                removeTyping: removeTyping,
                                speak: (window.Tony && typeof window.Tony.speak === 'function') ? window.Tony.speak.bind(window.Tony) : null,
                                saveState: saveTonyState
                            });
                        });
                    }
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
            }

            // Conferma salvataggio su «Segna ore» workspace: submit locale senza CF.
            if (!opts.proactive) {
                var qhSaveIntercept = tryInterceptQuickHoursSaveBeforeCf(text, {
                    clearEarlyTyping: function () {
                        cancelTonyEarlyTyping();
                    },
                    salvaQuickHours: tonySalvaQuickHoursWorkspace,
                    processTonyCommand: processTonyCommand,
                });
                if (qhSaveIntercept.handled) {
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
            }

            var segnaOreLocalHandlers = {
                appendMessage: appendMessage,
                appendTyping: function () { appendMessage('Un attimo…', 'typing'); },
                removeTyping: removeTyping,
                speak: (window.Tony && typeof window.Tony.speak === 'function') ? window.Tony.speak.bind(window.Tony) : null,
                clearEarlyTyping: function () {
                    cancelTonyEarlyTyping();
                },
                saveState: saveTonyState,
            };

            // Home ERP: da dashboard di modulo (meteo/vigneto/…) «portami alla dashboard» non è «già lì».
            if (!opts.proactive && !getTonyFieldProfileFromContext() &&
                isTonyMainDashboardNavRequest(text) && !isTonyMainDashboardPath()) {
                cancelTonyEarlyTyping();
                try { if (typeof removeTyping === 'function') removeTyping(); } catch (eRmDash) { /* ignore */ }
                var dashNavText = 'Ti porto alla dashboard.';
                try {
                    if (typeof showMessageInChat === 'function') showMessageInChat(dashNavText, 'tony');
                    else if (typeof appendMessage === 'function') appendMessage(dashNavText, 'tony');
                    if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(dashNavText);
                } catch (eDashSpeak) { /* ignore */ }
                processTonyCommand({ type: 'APRI_PAGINA', target: 'dashboard' });
                if (opts.fromVoice) isWaitingForTonyResponse = false;
                _isSendingMessage = false;
                return;
            }

            // Da dashboard (o altra pagina): «portami al meteo» apre il modulo, non legge le previsioni.
            if (!opts.proactive && !getTonyFieldProfileFromContext() &&
                isTonyMeteoModuleNavRequest(text) && !isTonyMeteoModulePath()) {
                cancelTonyEarlyTyping();
                try { if (typeof removeTyping === 'function') removeTyping(); } catch (eRmMeteo) { /* ignore */ }
                var meteoNavText = 'Ti porto al modulo meteo.';
                try {
                    if (typeof showMessageInChat === 'function') showMessageInChat(meteoNavText, 'tony');
                    else if (typeof appendMessage === 'function') appendMessage(meteoNavText, 'tony');
                    if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(meteoNavText);
                } catch (eMeteoSpeak) { /* ignore */ }
                processTonyCommand({ type: 'APRI_PAGINA', target: 'meteo' });
                if (opts.fromVoice) isWaitingForTonyResponse = false;
                _isSendingMessage = false;
                return;
            }

            // «o' fatto la vigna» / equivalenti: naviga subito. Manodopera off → Diario, on → Gestione lavori.
            if (!opts.proactive && !getTonyFieldProfileFromContext()) {
                var lavoroFattoNav = resolveLavoroFattoNav(text, { hasManodopera: tonyModuliAttiviIncludeManodopera() });
                var registroGiaAperto = (function() {
                    function aperto(id) {
                        var el = document.getElementById(id);
                        return !!(el && el.classList.contains('active'));
                    }
                    return aperto('attivita-modal') || aperto('lavoro-modal');
                })();
                if (lavoroFattoNav && !registroGiaAperto) {
                    cancelTonyEarlyTyping();
                    try { if (typeof removeTyping === 'function') removeTyping(); } catch (eRmFatto) { /* ignore */ }
                    var fattoPath = (window.location.pathname || '').toLowerCase();
                    var fattoTarget = String(lavoroFattoNav.target || '').toLowerCase();
                    var giaSullaDestinazione = (fattoTarget === 'attivita' && fattoPath.indexOf('attivita-standalone') >= 0) ||
                        ((fattoTarget === 'gestione lavori' || fattoTarget === 'lavori') && fattoPath.indexOf('gestione-lavori') >= 0);
                    try { tonyPushLocalChatTurn(text, lavoroFattoNav.text, { skipUserPush: true }); } catch (eFattoHist) { /* ignore */ }
                    try {
                        if (typeof appendMessage === 'function') appendMessage(lavoroFattoNav.text, 'tony');
                        if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(lavoroFattoNav.text);
                        if (typeof saveTonyState === 'function') saveTonyState();
                    } catch (eFattoSpeak) { /* ignore */ }
                    tonyE2eFinishLocalInterceptTurn();
                    if (giaSullaDestinazione) {
                        processTonyCommand({ type: 'OPEN_MODAL', id: lavoroFattoNav.pendingModal });
                    } else {
                        processTonyCommand({
                            type: 'APRI_PAGINA',
                            target: lavoroFattoNav.target,
                            _tonyPendingModal: lavoroFattoNav.pendingModal,
                            _tonySkipConfirm: true
                        });
                    }
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    _isSendingMessage = false;
                    return;
                }
            }

            // Profilo campo: tutte le slide workspace in locale (0 CF) — evita Gemini «sei già su segna ore».
            if (!opts.proactive && getTonyFieldProfileFromContext()) {
                var fieldNavMsg = String(text || '').toLowerCase();
                var fieldNavVerb = /\b(apri|portami|vai\s+a|vai\s+al|vai\s+alla|vai\s+alle|vai\s+ai|mandami|mostrami\s+la\s+pagina|naviga)\b/i.test(fieldNavMsg);
                var fieldNavTarget = null;
                var navFieldText = null;
                if (fieldNavVerb) {
                    if (/\bcomunicazion/i.test(fieldNavMsg) ||
                        /\bmessagg\w*\s+(del\s+)?(capo|caposquadra|squadra)\b/i.test(fieldNavMsg)) {
                        fieldNavTarget = 'comunicazioni';
                        navFieldText = 'Ti porto alle comunicazioni.';
                    } else if (/\bstatistiche\b/i.test(fieldNavMsg) &&
                        !/\b(vigneto|frutteto|manodopera)\b/i.test(fieldNavMsg)) {
                        fieldNavTarget = 'statistiche lavoratore';
                        navFieldText = 'Ti porto alle tue statistiche.';
                    } else if (/\b(validazion\w*\s+ore|valida\s+ore)\b/i.test(fieldNavMsg)) {
                        fieldNavTarget = 'validazione ore';
                        navFieldText = 'Ti porto alla validazione ore.';
                    } else if (
                        (/\b(segnatur|segnare\s+ore|segna\s+(le\s+)?ore|alle\s+ore)\b/i.test(fieldNavMsg) ||
                            (/\bore\b/i.test(fieldNavMsg) && !/\b(valid|statist)/i.test(fieldNavMsg))) &&
                        !/\bvalidaz/i.test(fieldNavMsg)
                    ) {
                        fieldNavTarget = 'segnatura ore';
                        navFieldText = 'Ti porto alla segnatura ore.';
                    } else if (
                        (/\b(ai\s+)?lavori\b/i.test(fieldNavMsg) || /\bal\s+lavoro\b/i.test(fieldNavMsg) ||
                            /\bcosa\s+devo\s+fare\b/i.test(fieldNavMsg)) &&
                        !/\b(crea|nuovo|aggiungi|apri\s+gestione)\b/i.test(fieldNavMsg)
                    ) {
                        fieldNavTarget = 'lavoro campo';
                        navFieldText = 'Ti porto al lavoro.';
                    }
                }
                if (fieldNavTarget) {
                    cancelTonyEarlyTyping();
                    try { if (typeof removeTyping === 'function') removeTyping(); } catch (eRmNav) { /* ignore */ }
                    var openedLocal = tonyTryOpenFieldWorkspaceSlideForApriPagina(fieldNavTarget);
                    if (!openedLocal) {
                        processTonyCommand({ type: 'APRI_PAGINA', target: fieldNavTarget });
                    }
                    try {
                        if (typeof showMessageInChat === 'function') showMessageInChat(navFieldText, 'tony');
                        else if (typeof appendMessage === 'function') appendMessage(navFieldText, 'tony');
                        if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(navFieldText);
                    } catch (eNavSpeak) { /* ignore */ }
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
            }

            // Fascia oraria completa (anche da cronologia turni): inject locale, 0 CF.
            if (!opts.proactive) {
                var segnaOreTurnIntercept = tryInterceptSegnaOreTurnBeforeCf(text, segnaOreLocalHandlers);
                if (segnaOreTurnIntercept.handled) {
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
                var segnaOrePartialIntercept = tryInterceptSegnaOrePartialFromBlobBeforeCf(text, segnaOreLocalHandlers);
                if (segnaOrePartialIntercept.handled) {
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
            }

            // «segniamo le ore» (anche con sola pausa): intervista locale prima del ramo pausa isolata.
            if (!opts.proactive) {
                var segnaOreIntentIntercept = tryInterceptSegnaOreIntentBeforeCf(text, segnaOreLocalHandlers);
                if (segnaOreIntentIntercept.handled) {
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
            }

            // Risposta a «Su quale lavoro?» (nome / #numero): locale, tiene la durata in sospeso.
            if (!opts.proactive) {
                var segnaOreSceltaLavoroIntercept = tryInterceptSegnaOreSceltaLavoroBeforeCf(text, segnaOreLocalHandlers);
                if (segnaOreSceltaLavoroIntercept.handled) {
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
            }

            if (!opts.proactive) {
                var segnaOrePausaFragmentIntercept = tryInterceptSegnaOrePausaIntentBeforeCf(text, segnaOreLocalHandlers);
                if (segnaOrePausaFragmentIntercept.handled) {
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
            }

            // Durata «N ore» / «ho lavorato 2 ore»: chiede inizio e calcola fine, 0 CF.
            if (!opts.proactive) {
                var segnaOreDurationIntercept = tryInterceptSegnaOreDurationBeforeCf(text, segnaOreLocalHandlers);
                if (segnaOreDurationIntercept.handled) {
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
            }

            // Singolo orario per messaggio (es. «alle 7» / «alle 18»): inject locale, 0 CF.
            if (!opts.proactive) {
                var segnaOreSingleIntercept = tryInterceptSegnaOreSingleTimeBeforeCf(text, segnaOreLocalHandlers);
                if (segnaOreSingleIntercept.handled) {
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
            }

            // Minuti pausa (es. «60») con orari già nel form: inject pausa + domanda salva, 0 CF.
            if (!opts.proactive) {
                var qhPauseIntercept = tryInterceptSegnaOrePauseBeforeCf(text, segnaOreLocalHandlers);
                if (qhPauseIntercept.handled) {
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
            }

            // Preventivo: disambiguazione terreno — client-side, no CF (stile lavoro macchine).
            if (!opts.proactive && document.getElementById('preventivo-form') && window.TonyFormInjector &&
                typeof window.TonyFormInjector.applyPreventivoTerrenoFromUserReply === 'function') {
                var clientePrevMk = document.getElementById('cliente-id');
                var terPrevMk = document.getElementById('terreno-id');
                var shortPrevReply = text && String(text).trim().length <= 32 && text.split(/\s+/).length <= 3;
                if (clientePrevMk && String(clientePrevMk.value || '').trim() &&
                    terPrevMk && !String(terPrevMk.value || '').trim() &&
                    shortPrevReply && !isTonySaveConfirmText(text) &&
                    !userMessageIsPreventivoScheduleHint(text) && !userMessageIsPreventivoCreateIntent(text)) {
                    var disPrevMk = window.__tonyPreventivoTerrenoDisambiguation;
                    var lastTonyPrevMk = '';
                    try {
                        var nodesPrevMk = document.querySelectorAll('#tony-messages .tony-msg.tony');
                        if (nodesPrevMk.length) {
                            lastTonyPrevMk = String(nodesPrevMk[nodesPrevMk.length - 1].textContent || '').toLowerCase();
                        }
                    } catch (ePrevMk) { /* ignore */ }
                    var disambPrevAsked = (disPrevMk && disPrevMk.options && disPrevMk.options.length > 1) ||
                        /su quale terren|molti terreni|dobbiamo lavorare su|indica il nome del terreno/i.test(lastTonyPrevMk);
                    if (disambPrevAsked) {
                        cancelTonyEarlyTyping();
                        appendMessage('Un attimo…', 'typing');
                        window.TonyFormInjector.applyPreventivoTerrenoFromUserReply(text).then(function(resPrevTer) {
                            removeTyping();
                            if (resPrevTer && resPrevTer.handled && resPrevTer.message) {
                                appendMessage(resPrevTer.message, 'tony');
                            } else {
                                appendMessage('Non ho capito quale terreno. Rispondi con il nome come in elenco.', 'tony');
                            }
                            tonyE2eFinishLocalInterceptTurn();
                        }).catch(function(errPrevTer) {
                            removeTyping();
                            console.warn('[Tony] applyPreventivoTerrenoFromUserReply:', errPrevTer);
                            tonyE2eFinishLocalInterceptTurn();
                        });
                        if (opts.fromVoice) isWaitingForTonyResponse = false;
                        return;
                    }
                }
            }

            // Preventivo: data prevista (domani, lunedì, …) — client-side, no CF.
            if (!opts.proactive && document.getElementById('preventivo-form') && window.TonyFormInjector &&
                typeof window.TonyFormInjector.applyPreventivoScheduleFromUserReply === 'function' &&
                userMessageIsPreventivoScheduleHint(text)) {
                var terSchedMk = document.getElementById('terreno-id');
                if (terSchedMk && String(terSchedMk.value || '').trim()) {
                    cancelTonyEarlyTyping();
                    appendMessage('Un attimo…', 'typing');
                    window.TonyFormInjector.applyPreventivoScheduleFromUserReply(text).then(function(resPrevDt) {
                        removeTyping();
                        if (resPrevDt && resPrevDt.handled && resPrevDt.message) {
                            appendMessage(resPrevDt.message, 'tony');
                        }
                        tonyE2eFinishLocalInterceptTurn();
                    }).catch(function(errPrevDt) {
                        removeTyping();
                        console.warn('[Tony] applyPreventivoScheduleFromUserReply:', errPrevDt);
                        tonyE2eFinishLocalInterceptTurn();
                    });
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
            }

            // Risposta breve a disambiguazione trattore/attrezzo (client-side, no CF) — prima dell'intervista creazione.
            if (!opts.proactive && !opts._skipMacchineReplyIntercept) {
                var pathLavMk = (window.location && window.location.pathname ? String(window.location.pathname).toLowerCase() : '');
                var modalLavMk = document.getElementById('lavoro-modal');
                var trSelMk = document.getElementById('lavoro-trattore');
                var atSelMk = document.getElementById('lavoro-attrezzo');
                var disambFieldMk = window.__tonyLastMacchineDisambField;
                var tipoCorrectionMk = window.TonyFormInjector &&
                    typeof window.TonyFormInjector.isLavoroTipoCorrectionText === 'function' &&
                    window.TonyFormInjector.isLavoroTipoCorrectionText(text);
                var routeToInterviewMk = window.TonyFormInjector &&
                    typeof window.TonyFormInjector.userTextShouldGoToLavoroInterviewNotMacchine === 'function' &&
                    window.TonyFormInjector.userTextShouldGoToLavoroInterviewNotMacchine(text);
                var macchineDisambPending = !tipoCorrectionMk && !routeToInterviewMk &&
                    pathLavMk.indexOf('gestione-lavori') >= 0 &&
                    modalLavMk && modalLavMk.classList.contains('active') &&
                    window.__tonyMacchineDisambAskedAt && Date.now() - window.__tonyMacchineDisambAskedAt < 120000 &&
                    disambFieldMk &&
                    (!window.__tonyLavoroCreationFlow || (window.TonyFormInjector.lavoroInterviewCanAskMacchine &&
                        window.TonyFormInjector.lavoroInterviewCanAskMacchine())) &&
                    ((disambFieldMk === 'lavoro-trattore' && trSelMk && !String(trSelMk.value || '').trim()) ||
                     (disambFieldMk === 'lavoro-attrezzo' && atSelMk && !String(atSelMk.value || '').trim())) &&
                    text && text.split(/\s+/).length <= 4 && String(text).trim().length <= 24;
                if (pathLavMk.indexOf('gestione-lavori') >= 0 && window.TonyFormInjector &&
                    typeof window.TonyFormInjector.userCanReplyToMacchineDisamb === 'function' &&
                    typeof window.TonyFormInjector.applyLavoroMacchineFromUserReply === 'function' &&
                    !tipoCorrectionMk && !routeToInterviewMk &&
                    (window.TonyFormInjector.userCanReplyToMacchineDisamb(text) || macchineDisambPending)) {
                    tonyDebugLog('[Tony] Intercept macchine reply client-side:', text);
                    cancelTonyEarlyTyping();
                    appendMessage('Un attimo…', 'typing');
                    var disambFieldErrMk = disambFieldMk === 'lavoro-attrezzo' ? 'attrezzo' : 'trattore';
                    var disambExamplesMk = disambFieldErrMk === 'attrezzo'
                        ? '(es. Erpice 200 o Erpice a denti)'
                        : '(es. Agrifull o Nuovo T5)';
                    window.TonyFormInjector.applyLavoroMacchineFromUserReply(text).then(function(res) {
                        removeTyping();
                        if (res && res.handled) {
                            if (res.message) {
                                appendMessage(res.message, 'tony');
                                if (window.Tony && typeof window.Tony.speak === 'function' && res.voiceText) {
                                    window.Tony.speak(res.voiceText);
                                }
                            }
                            tonyMaybePromptLavoroSaveAfterReady(res);
                        } else {
                            var errFieldMk = (res && res.field === 'lavoro-attrezzo') ? 'attrezzo' : disambFieldErrMk;
                            var errExamplesMk = errFieldMk === 'attrezzo'
                                ? '(es. Erpice 200 o Erpice a denti)'
                                : '(es. Agrifull o Nuovo T5)';
                            appendMessage('Non ho capito quale ' + errFieldMk + '. Rispondi con il nome come in elenco ' + errExamplesMk + '.', 'tony');
                            if (window.Tony && typeof window.Tony.speak === 'function') {
                                window.Tony.speak('Non ho capito quale ' + errFieldMk + '. Rispondi con il nome come in elenco.');
                            }
                        }
                    }).catch(function(errMk) {
                        removeTyping();
                        console.warn('[Tony] applyLavoroMacchineFromUserReply:', errMk);
                        appendMessage('Non ho capito quale ' + disambFieldErrMk + '. Rispondi con il nome come in elenco ' + disambExamplesMk + '.', 'tony');
                    });
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
            }

            // Conferma salvataggio form (lavoro, preventivo, …) — prima di intervista/tonyAsk.
            if (!opts.proactive && !opts._skipLavoroSaveIntercept) {
                var saveIntercept = tryInterceptTonyFormSaveConfirm(text, {
                    appendMessage: appendMessage,
                    processTonyCommand: processTonyCommand,
                    clearEarlyTyping: function () {
                        cancelTonyEarlyTyping();
                    },
                });
                if (saveIntercept.handled) {
                    tonyE2eFinishLocalInterceptTurn();
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
                var lavSaveIntercept = tryInterceptLavoroSaveBeforeCf(text, {
                    appendMessage: appendMessage,
                    processTonyCommand: processTonyCommand,
                    clearEarlyTyping: function () {
                        cancelTonyEarlyTyping();
                    },
                });
                if (lavSaveIntercept.handled) {
                    tonyE2eFinishLocalInterceptTurn();
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
                var prevSaveIntercept = tryInterceptPreventivoSaveBeforeCf(text, {
                    appendMessage: appendMessage,
                    speak: (window.Tony && typeof window.Tony.speak === 'function') ? window.Tony.speak.bind(window.Tony) : null,
                    processTonyCommand: processTonyCommand,
                    clearEarlyTyping: function () {
                        cancelTonyEarlyTyping();
                    },
                });
                if (prevSaveIntercept.handled) {
                    tonyE2eFinishLocalInterceptTurn();
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
                var magSaveIntercept = tryInterceptMagazzinoSaveBeforeCf(text, {
                    appendMessage: appendMessage,
                    speak: (window.Tony && typeof window.Tony.speak === 'function') ? window.Tony.speak.bind(window.Tony) : null,
                    processTonyCommand: processTonyCommand,
                    clearEarlyTyping: function () {
                        cancelTonyEarlyTyping();
                    },
                });
                if (magSaveIntercept.handled) {
                    tonyE2eFinishLocalInterceptTurn();
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
                var terSaveIntercept = tryInterceptTerrenoSaveBeforeCf(text, {
                    appendMessage: appendMessage,
                    speak: (window.Tony && typeof window.Tony.speak === 'function') ? window.Tony.speak.bind(window.Tony) : null,
                    processTonyCommand: processTonyCommand,
                    clearEarlyTyping: function () {
                        cancelTonyEarlyTyping();
                    },
                });
                if (terSaveIntercept.handled) {
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
                var movCreateIntercept = tryInterceptMovimentoCreateBeforeCf(text, {
                    appendMessage: appendMessage,
                    processTonyCommand: processTonyCommand,
                    getUrlForTarget: getUrlForTarget,
                    tonyAvanzato: isTonyAdvancedActive,
                    moduliAttivi: moduliAttiviPerTonyLocale(),
                    saveState: saveTonyState,
                    clearEarlyTyping: function () {
                        cancelTonyEarlyTyping();
                    },
                });
                if (movCreateIntercept.handled) {
                    tonyE2eFinishLocalInterceptTurn();
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
                var prodCreateIntercept = tryInterceptProdottoCreateBeforeCf(text, {
                    appendMessage: appendMessage,
                    processTonyCommand: processTonyCommand,
                    getUrlForTarget: getUrlForTarget,
                    tonyAvanzato: isTonyAdvancedActive,
                    moduliAttivi: moduliAttiviPerTonyLocale(),
                    saveState: saveTonyState,
                    clearEarlyTyping: function () {
                        cancelTonyEarlyTyping();
                    },
                });
                if (prodCreateIntercept.handled) {
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
            }

            // Creazione lavoro locale — no CF (crea lavoro + risposte intervista). Anche cross-page.
            if (!opts.proactive && !opts._skipLavoroLocalCreation && window.TonyFormInjector &&
                (tonyIsLocalLavoroCreationIntent(text) || window.__tonyLavoroCreationFlow) &&
                window.__tonyLavoroCreationTurnBusy) {
                console.warn('[Tony] Creazione lavoro: ignoro messaggio duplicato (turno già in corso).');
                cancelTonyEarlyTyping();
                try { removeTyping(); } catch (eDupType) { /* ignore */ }
                if (opts.fromVoice) isWaitingForTonyResponse = false;
                return;
            }
            if (!opts.proactive && !opts._skipLavoroLocalCreation && window.TonyFormInjector &&
                tonyIsLocalLavoroCreationIntent(text) && !window.__tonyLavoroCreationFlow) {
                var navLavoroLocale = decidiNavigazioneTonyLocale({
                    tonyAvanzato: isTonyAdvancedActive,
                    moduliAttivi: moduliAttiviPerTonyLocale(),
                    target: 'gestione lavori',
                    messaggioUtente: text
                });
                if (!navLavoroLocale.naviga) {
                    cancelTonyEarlyTyping();
                    try { removeTyping(); } catch (eLavGate) { /* ignore */ }
                    appendMessage(navLavoroLocale.testo, 'tony');
                    try { tonyPushLocalChatTurn(text, navLavoroLocale.testo); } catch (eLavHist) { /* ignore */ }
                    try { if (typeof saveTonyState === 'function') saveTonyState(); } catch (eLavSave) { /* ignore */ }
                    tonyE2eFinishLocalInterceptTurn();
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
                if (!tonyOnGestioneLavoriPage()) {
                    window.__tonyLavoroCreationFlow = true;
                    tonyDebugLog('[Tony] Creazione lavoro cross-page: flusso locale (no CF).');
                    cancelTonyEarlyTyping();
                    try {
                        sessionStorage.setItem('tony_pending_lavoro_local_intent', JSON.stringify({
                            text: String(text || '').trim(),
                            ts: Date.now()
                        }));
                        sessionStorage.setItem('tony_pending_intent', JSON.stringify({
                            target: 'gestione lavori',
                            modalId: 'lavoro-modal',
                            fields: null,
                            lavoroLocalIntent: true
                        }));
                    } catch (eCrossLav) {}
                    var urlCrossLav = getUrlForTarget('gestione lavori') || getUrlForTarget('lavori');
                    appendMessage('Ti porto a gestione lavori.', 'tony');
                    try { tonyPushLocalChatTurn(text, 'Ti porto a gestione lavori.'); } catch (eLavNavHist) { /* ignore */ }
                    try { if (typeof saveTonyState === 'function') saveTonyState(); } catch (eLavNavSave) { /* ignore */ }
                    if (urlCrossLav) {
                        window.location.href = urlCrossLav + (urlCrossLav.indexOf('?') >= 0 ? '&' : '?') + 'tnyNotify=lavori';
                    }
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
                window.__tonyLavoroCreationFlow = true;
                window.__tonyLavoroCreationTurnBusy = true;
                tonyDebugLog('[Tony] Creazione lavoro: flusso locale (no CF).');
                cancelTonyEarlyTyping();
                appendMessage('Un attimo…', 'typing');
                _isSendingMessage = true;
                var startText = String(text || '').trim();
                tonyEnsureLavoroModalForInterview().then(function () {
                    var waitReady = window.TonyFormInjector.waitForLavoriFormDataReady
                        ? window.TonyFormInjector.waitForLavoriFormDataReady(8000)
                        : Promise.resolve(true);
                    return waitReady.then(function () {
                        if (tonyIsBareCreaLavoroIntent(startText)) {
                            return window.TonyFormInjector.promptLavoroInterviewMissing();
                        }
                        var waitManodopera = window.TonyFormInjector.waitForLavoriManodoperaReady
                            ? window.TonyFormInjector.waitForLavoriManodoperaReady(6000)
                            : Promise.resolve(true);
                        return waitManodopera.then(function () {
                            return window.TonyFormInjector.applyLavoroInterviewFromUserReply(startText).then(function (resStart) {
                                if (resStart && resStart.handled) return resStart;
                                return window.TonyFormInjector.promptLavoroInterviewMissing().then(function (loc) {
                                    return { handled: true, message: (loc && loc.message) || '', voiceText: (loc && loc.message) || '' };
                                });
                            });
                        });
                    });
                }).then(function (loc) {
                    removeTyping();
                    var msg = (loc && loc.message) || 'È un lavoro di squadra o lo assegno a una persona?';
                    if (msg) {
                        appendMessage(msg, 'tony');
                        if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(loc && loc.voiceText ? loc.voiceText : msg);
                    }
                    tonyMaybePromptLavoroSaveAfterReady(loc);
                }).catch(function (err) {
                    removeTyping();
                    console.warn('[Tony] avvio locale crea lavoro:', err);
                }).finally(function () {
                    window.__tonyLavoroCreationTurnBusy = false;
                    _isSendingMessage = false;
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    if (TONY_QUEUE_ENABLED) {
                        try { chiudiTurnoCodaInvio(); } catch (eCodaLav) { /* ignore */ }
                    }
                });
                return;
            }
            if (!opts.proactive && !opts._skipLavoroLocalCreation && window.TonyFormInjector &&
                window.__tonyLavoroCreationFlow && !isAnyTonyFormSaveConfirmPending() &&
                (String(text).trim().length >= 2 || /^\d{1,3}$/.test(String(text).trim()))) {
                    cancelTonyEarlyTyping();
                    appendMessage('Un attimo…', 'typing');
                    _isSendingMessage = true;
                    window.__tonyLavoroCreationTurnBusy = true;
                    tonyEnsureLavoroModalForInterview().then(function () {
                        var waitReady = window.TonyFormInjector.waitForLavoriFormDataReady
                            ? window.TonyFormInjector.waitForLavoriFormDataReady(8000)
                            : Promise.resolve(true);
                        return waitReady.then(function () {
                            if (window.TonyFormInjector.applyLavoroCreationTurn) {
                                return window.TonyFormInjector.applyLavoroCreationTurn(text);
                            }
                            return window.TonyFormInjector.applyLavoroInterviewFromUserReply(text);
                        });
                    }).then(function (resIv) {
                        tonyFinishLavoroInterviewTurn(resIv, opts, text);
                    }).catch(function (errIv) {
                        removeTyping();
                        console.warn('[Tony] intervista lavoro locale:', errIv);
                    }).finally(function () {
                        window.__tonyLavoroCreationTurnBusy = false;
                        _isSendingMessage = false;
                        if (TONY_QUEUE_ENABLED) {
                            try { chiudiTurnoCodaInvio(); } catch (eCodaIv) { /* ignore */ }
                        }
                    });
                    return;
            }

            // Risposta breve intervista lavoro (fallback se modal già aperto senza creation flow).
            if (!opts.proactive && !opts._skipLavoroInterviewIntercept && !window.__tonyLavoroCreationFlow) {
                var pathLavIv = (window.location && window.location.pathname ? String(window.location.pathname).toLowerCase() : '');
                var modalLavIv = document.getElementById('lavoro-modal');
                if (pathLavIv.indexOf('gestione-lavori') >= 0 && modalLavIv && modalLavIv.classList.contains('active') &&
                    window.TonyFormInjector &&
                    typeof window.TonyFormInjector.userCanReplyToLavoroInterview === 'function' &&
                    typeof window.TonyFormInjector.applyLavoroInterviewFromUserReply === 'function' &&
                    window.TonyFormInjector.userCanReplyToLavoroInterview(text)) {
                    tonyDebugLog('[Tony] Intercept intervista lavoro client-side:', text);
                    cancelTonyEarlyTyping();
                    appendMessage('Un attimo…', 'typing');
                    var waitIv = window.TonyFormInjector.waitForLavoriFormDataReady
                        ? window.TonyFormInjector.waitForLavoriFormDataReady(8000)
                        : Promise.resolve(true);
                    waitIv.then(function () {
                        var waitManIv = window.TonyFormInjector.waitForLavoriManodoperaReady
                            ? window.TonyFormInjector.waitForLavoriManodoperaReady(6000)
                            : Promise.resolve(true);
                        return waitManIv;
                    }).then(function () {
                        return window.TonyFormInjector.applyLavoroInterviewFromUserReply(text);
                    }).then(function(resIv) {
                        removeTyping();
                        if (resIv && resIv.handled) {
                            appendMessage(resIv.message || 'Ok.', 'tony');
                            if (window.Tony && typeof window.Tony.speak === 'function' && resIv.voiceText) {
                                window.Tony.speak(resIv.voiceText);
                            }
                            tonyMaybePromptLavoroSaveAfterReady(resIv);
                        } else if (isTonySaveConfirmText(text) && window.TonyFormInjector &&
                            typeof window.TonyFormInjector.lavoroInterviewReadyForSave === 'function' &&
                            window.TonyFormInjector.lavoroInterviewReadyForSave()) {
                            var lavSaveIv = tryInterceptLavoroSaveBeforeCf(text, {
                                appendMessage: appendMessage,
                                processTonyCommand: processTonyCommand,
                            });
                            if (!lavSaveIv.handled) {
                                appendMessage('Vuoi che salvi il lavoro?', 'tony');
                                window.__tonyAwaitingLavoroSaveConfirm = true;
                            }
                        } else {
                            appendMessage('Non ho capito. Ripeti con squadra/persona, terreno, tipo lavoro, data o durata (es. martedì, domani, 3).', 'tony');
                        }
                    }).catch(function(errIv) {
                        removeTyping();
                        console.warn('[Tony] applyLavoroInterviewFromUserReply:', errIv);
                    });
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
            }

            // Domanda sui caposquadra a scheda chiusa: elenco del tenant già in pagina, senza modello.
            if (!opts.proactive && !window.__tonyLavoroCreationFlow && window.TonyFormInjector &&
                typeof window.TonyFormInjector.localCaposquadraRosterReply === 'function') {
                var rosterProbe = window.TonyFormInjector.localCaposquadraRosterReply(text);
                if (rosterProbe && rosterProbe.handled) {
                    tonyDebugLog('[Tony] Elenco caposquadra locale:', text);
                    cancelTonyEarlyTyping();
                    var deliverRoster = function (reply) {
                        removeTyping();
                        appendMessage((reply && reply.message) || 'In questa azienda non risultano caposquadra attivi.', 'tony');
                        if (window.Tony && typeof window.Tony.speak === 'function' && reply && reply.voiceText) {
                            window.Tony.speak(reply.voiceText);
                        }
                        if (opts.fromVoice) isWaitingForTonyResponse = false;
                        _isSendingMessage = false;
                    };
                    if (rosterProbe.needsTenantRoster &&
                        typeof window.TonyFormInjector.answerCaposquadraRosterOffPage === 'function') {
                        appendMessage('Un attimo…', 'typing');
                        window.TonyFormInjector.answerCaposquadraRosterOffPage(text).then(function (reply) {
                            deliverRoster(reply);
                        }).catch(function () {
                            deliverRoster({ message: 'In questa azienda non riesco a leggere l\'elenco dei caposquadra.' });
                        });
                    } else if (rosterProbe.rosterReady) {
                        deliverRoster(rosterProbe);
                    } else {
                        appendMessage('Un attimo…', 'typing');
                        var waitRoster = window.TonyFormInjector.waitForLavoriFormDataReady
                            ? window.TonyFormInjector.waitForLavoriFormDataReady(2000)
                            : Promise.resolve(true);
                        waitRoster.then(function () {
                            deliverRoster(window.TonyFormInjector.localCaposquadraRosterReply(text));
                        }).catch(function () {
                            deliverRoster(rosterProbe);
                        });
                    }
                    return;
                }
            }

            function shouldForceLavoroStructuredReply(userText) {
                if (!userText) return false;
                var p = (window.location && window.location.pathname ? String(window.location.pathname).toLowerCase() : '');
                var onGestioneLavori = p.indexOf('gestione-lavori') >= 0;
                if (!onGestioneLavori) return false;
                var t = String(userText).toLowerCase().trim();
                if (/\bquanto\s+costa\b|\bquante\s+tariffe\b|\bquanti\s+clienti\b|\bquanti\s+preventiv|\beuro\s+per\s+ettaro\b|€\s*\/\s*ha|\blistino\b/.test(t)) {
                    return false;
                }
                if (/\b(meteo|pioggia|previsioni?|vento|tempo)\b/.test(t) ||
                    /\b(posso|conviene|riesco)\b/.test(t) && /\b(domani|oggi|trattare|erpicare|trinciare|lavorare)\b/.test(t)) {
                    return false;
                }
                var modalLav = document.getElementById('lavoro-modal');
                if (modalLav && modalLav.classList.contains('active') &&
                    /^(crea\s+un?\s+lavoro|nuovo\s+lavoro)\s*$/i.test(t)) {
                    return false;
                }
                if (window.__tonyLavoroCreationFlow) return false;
                if (/\b(portami|porta\s+in|portaci|aprimi|vai\s+(a|al|alla|allo|all\')|porta\s+a|mostrami|indirizzami|naviga)\b/i.test(t)) {
                    return false;
                }
                if (/\bapri\s+(il\s+|la\s+|l\')?(pagina|modulo|moduli|form|menu|menù|sezione)\b/i.test(t)) {
                    return false;
                }
                var hasCreateIntent = /crea\s+un?\s+lavor|nuovo\s+lavor|pianifica\s+lavor|assegna\s+lavor/.test(t);
                var hasWorkKeywords = /trattament|potatur|trinciatur|fresatur|erpicatur|\bconcimazione\b|\bconcima\b|\bconcimiamo\b|raccolt|vendemmi/.test(t);
                return hasCreateIntent || hasWorkKeywords;
            }

            function buildForcedLavoroPrompt(userText) {
                var extra = '\n\n[ISTRUZIONE CLIENT OBBLIGATORIA]\n' +
                    'Se la richiesta riguarda creazione/compilazione lavoro in Gestione Lavori, rispondi SOLO con comando strutturato, non testo libero.\n' +
                    'Output ammessi:\n' +
                    '1) OPEN_MODAL con id "lavoro-modal" e fields popolati, oppure\n' +
                    '2) INJECT_FORM_DATA con formId "lavoro-form" e formData popolato.\n' +
                    'Usa default trattamenti quando l\'utente dice solo "trattamento":\n' +
                    '- lavoro-categoria-principale = "Trattamenti"\n' +
                    '- lavoro-sottocategoria = "Meccanico"\n' +
                    '- lavoro-tipo-lavoro = "Trattamento Anticrittogamico Meccanico"\n' +
                    'Macchine: se l\'utente indica trattore e attrezzo (es. "con Agrifull e nebulizzatore"), includi nel primo formData le chiavi lavoro-trattore e lavoro-attrezzo (nome o id dal contesto parco macchine). ' +
                    'Data/durata: se il messaggio contiene "domani", "oggi", "durata un giorno", "un giorno", "per X giorni", ecc., imposta lavoro-data-inizio e lavoro-durata nel formData e NON chiedere in chat quando inizi o per quanti giorni.\n' +
                    'Assegnazione: se c\'è "per Luca", "a Marco", "assegna a…" nel messaggio, includi subito tipo-assegnazione e lavoro-operaio (o caposquadra) e NON chiedere "A chi assegni?". Lavoro pianificato: per trattore/attrezzo usa "vuoi usare" / "userai", MAI "hai usato".\n' +
                    'Nel campo "text" NON chiedere trattore o attrezzo se sono già nel messaggio utente; testo breve ok (es. conferma o salva).\n' +
                    'Non rispondere con sola domanda se i dati sono già presenti nel messaggio utente.[/ISTRUZIONE CLIENT OBBLIGATORIA]';
                return String(userText || '') + extra;
            }

            // Intercetta richiesta riassunto briefing (Dashboard) — non rubare «sì»/«ok» a interviste meteo (praticabilità trattore)
            function tonyIsPendingMeteoInterviewReply() {
                try {
                    var hist = (window.Tony && window.Tony.chatHistory) ? window.Tony.chatHistory : [];
                    for (var i = hist.length - 1; i >= 0; i--) {
                        var e = hist[i];
                        if (!e || (e.role !== 'model' && e.role !== 'assistant' && e.role !== 'tony')) continue;
                        var t = e.parts && e.parts[0] && e.parts[0].text ? String(e.parts[0].text) : '';
                        if (/riesci a passare con il trattore|riesci a lavorare il terreno/i.test(t)) return true;
                        if (/morfologia del terreno|in pianura, collina o montagna/i.test(t)) return true;
                        if (/vuoi che cerchi un.altra data|cerchi un.altra data adatt|rimandiamo l.erpicatura|posticipare la lavorazione/i.test(t)) return true;
                        return false;
                    }
                } catch (eMet) { /* ignore */ }
                return false;
            }
            function tonyLastTonyMessageText() {
                try {
                    var histOffer = (window.Tony && window.Tony.chatHistory) ? window.Tony.chatHistory : [];
                    for (var j = histOffer.length - 1; j >= 0; j--) {
                        var entry = histOffer[j];
                        if (!entry || (entry.role !== 'model' && entry.role !== 'assistant' && entry.role !== 'tony')) continue;
                        return entry.parts && entry.parts[0] && entry.parts[0].text ? String(entry.parts[0].text) : '';
                    }
                } catch (_) { /* ignore */ }
                return '';
            }
            function tonyLastTonyMessageOfferedRiassunto() {
                return tonyLastTonyTextOffersRiassunto(tonyLastTonyMessageText());
            }
            function tonyConfirmRoutingOpts() {
                var lastTonyText = tonyLastTonyMessageText();
                var confirmOpen = false;
                try {
                    confirmOpen = window.__tonyConfirmDialogOpen === true;
                    var overlay = document.getElementById('tony-confirm-overlay');
                    if (overlay && overlay.style && overlay.style.display && overlay.style.display !== 'none') {
                        confirmOpen = true;
                    }
                } catch (_) { /* ignore */ }
                var pendingNav = window.__tonyPendingApriPagina || null;
                var proactiveFresh = false;
                try {
                    proactiveFresh = isProactiveOpenOfferFresh(window.__tonyProactiveOpenOffer || null);
                } catch (_) { /* ignore */ }
                return {
                    lastTonyText: lastTonyText,
                    offeredRiassunto: tonyLastTonyMessageOfferedRiassunto(),
                    proactiveOfferFresh: proactiveFresh,
                    confirmDialogOpen: confirmOpen,
                    pendingNavigation: pendingNav,
                    tonyHaGiaRisposto: tonyHaGiaRispostoPrimaTurno,
                    tonyAdvancedActive: isTonyAdvancedActive
                };
            }
            function tonyComputeTonyOffriva() {
                return tonyComputeTonyOffrivaPure(tonyConfirmRoutingOpts());
            }
            function tonyDeliverDashboardRiassunto(replyText, voiceOpts) {
                voiceOpts = voiceOpts || {};
                cancelTonyEarlyTyping();
                removeTyping();
                var reply = String(replyText || '').trim();
                if (!reply) return;
                appendMessage(reply, 'tony');
                if (typeof speakWithTTS === 'function') {
                    var ttsOpts = copyVoiceTtsOpts(voiceOpts, null);
                    speakWithTTS(reply, ttsOpts);
                } else if (window.Tony && typeof window.Tony.speak === 'function') {
                    window.Tony.speak(reply);
                }
                document.querySelectorAll('[data-tony-briefing]').forEach(function(el) {
                    el.classList.add('tony-highlight');
                    setTimeout(function() { el.classList.remove('tony-highlight'); }, 5000);
                });
                saveTonyState();
                clearVoiceTurnGuard();
                _isSendingMessage = false;
                sendBtn.disabled = false;
                inputEl.disabled = false;
                if (voiceOpts.fromVoice) {
                    isWaitingForTonyResponse = false;
                    if (voiceOpts.isClosingSession) {
                        voiceMicReopenDeferred = false;
                        if (isAutoMode) toggleAutoMode(false, 'voice-farewell');
                    } else {
                        scheduleReopenMicIfIdle(120);
                    }
                }
            }
            var hubBriefIdEarly = window.tonyGlobalBriefing && window.tonyGlobalBriefing.hubId
                ? String(window.tonyGlobalBriefing.hubId).trim()
                : '';
            var onDashboardBriefing = !hubBriefIdEarly || hubBriefIdEarly === 'dashboard';
            var onDashboardPage = false;
            try { onDashboardPage = isTonyDashboardPagePath(); } catch (_) { onDashboardPage = false; }
            var lavoriOreOggiChiesta = (!opts.proactive)
                ? tonyWantsDashboardLavoriOreOggi(text)
                : null;
            var areaChiesta = (!opts.proactive && onDashboardPage && onDashboardBriefing && !lavoriOreOggiChiesta)
                ? tonyResolveDashboardAreaReply(tonyWantsDashboardArea(text), {
                    tonyAdvancedActive: isTonyAdvancedActive,
                    message: text,
                    briefing: window.tonyGlobalBriefing
                })
                : null;
            if (areaChiesta) {
                if (!window.tonyGlobalBriefing) {
                    tonyDeliverDashboardRiassunto('Sto ancora caricando il riepilogo dashboard. Riprova tra qualche secondo.', { fromVoice: opts.fromVoice });
                    return;
                }
                tonyDeliverDashboardRiassunto(buildDashboardAreaText(window.tonyGlobalBriefing, areaChiesta, text), { fromVoice: opts.fromVoice });
                return;
            }
            var confirmRoute = (!opts.proactive) ? tonyResolveConfirmTurn(text, tonyConfirmRoutingOpts()) : { kind: 'none' };
            if (confirmRoute.kind === 'execute_pending') {
                cancelTonyEarlyTyping();
                removeTyping();
                try {
                    if (typeof window.__tonyAcceptConfirmDialog === 'function') {
                        window.__tonyAcceptConfirmDialog();
                    }
                } catch (ePend) {
                    console.warn('[Tony] conferma pagina in sospeso:', ePend);
                }
                saveTonyState();
                clearVoiceTurnGuard();
                _isSendingMessage = false;
                sendBtn.disabled = false;
                inputEl.disabled = false;
                return;
            }
            if (confirmRoute.kind === 'courtesy_ack') {
                tonyDeliverDashboardRiassunto('Perfetto! Se ti serve altro, sono qui.', { fromVoice: opts.fromVoice });
                return;
            }
            if (confirmRoute.kind === 'open_meteo') {
                var meteoAck = 'Ti porto al modulo Meteo.';
                cancelTonyEarlyTyping();
                removeTyping();
                appendMessage(meteoAck, 'tony');
                if (typeof speakWithTTS === 'function') {
                    speakWithTTS(meteoAck, copyVoiceTtsOpts({ fromVoice: opts.fromVoice }));
                }
                saveTonyState();
                clearVoiceTurnGuard();
                _isSendingMessage = false;
                sendBtn.disabled = false;
                inputEl.disabled = false;
                try {
                    processTonyCommand({ type: 'APRI_PAGINA', target: 'meteo', _tonySkipConfirm: true });
                } catch (eMeteoNav) {
                    console.warn('[Tony] APRI_PAGINA meteo da conferma:', eMeteoNav);
                }
                return;
            }
            // §15.6 Step 3: dopo briefing, «apri» → APRI_PAGINA sul target del catalogo (no auto-open).
            var proactiveOpenOffer = window.__tonyProactiveOpenOffer || null;
            var wantsOpenConfirm =
                tonyWantsProactiveOpenPage(text, { offer: proactiveOpenOffer }) ||
                tonyIsConfirmOrCourtesyConfirm(text);
            if (
                !opts.proactive &&
                isProactiveOpenOfferFresh(proactiveOpenOffer) &&
                wantsOpenConfirm
            ) {
                var openTarget = String(proactiveOpenOffer.openPageTarget || '').trim();
                var openAck = formatProactiveOpenAck(proactiveOpenOffer);
                window.__tonyProactiveOpenOffer = null;
                cancelTonyEarlyTyping();
                removeTyping();
                appendMessage(openAck, 'tony');
                if (typeof speakWithTTS === 'function') {
                    speakWithTTS(openAck, copyVoiceTtsOpts({ fromVoice: opts.fromVoice }));
                }
                saveTonyState();
                clearVoiceTurnGuard();
                _isSendingMessage = false;
                sendBtn.disabled = false;
                inputEl.disabled = false;
                if (openTarget) {
                    try {
                        var openCmd = { type: 'APRI_PAGINA', target: openTarget };
                        if (proactiveOpenOffer.openPageQuery) {
                            openCmd.query = String(proactiveOpenOffer.openPageQuery).trim();
                        }
                        processTonyCommand(openCmd);
                    } catch (eOpen) {
                        console.warn('[Tony] proactive open APRI_PAGINA:', eOpen);
                    }
                }
                return;
            }
            if (!opts.proactive && checkFarewellIntent(text, { tonyHaGiaRisposto: tonyHaGiaRispostoPrimaTurno, tonyOffriva: tonyComputeTonyOffriva() })) {
                tonyDeliverDashboardRiassunto(getFarewellReplyText(text), {
                    fromVoice: opts.fromVoice,
                    isClosingSession: true
                });
                return;
            }
            var lastTonyForRiassunto = tonyLastTonyMessageText();
            var wantsRiassunto = tonyWantsDashboardRiassunto(text, {
                allowShortConfirm:
                    !tonyIsPendingMeteoInterviewReply() &&
                    tonyLastTonyMessageOfferedRiassunto() &&
                    confirmRoute.kind !== 'open_meteo' &&
                    confirmRoute.kind !== 'execute_pending'
            });
            if (
                tonyIsConfirmOrCourtesyConfirm(text) &&
                /vuoi aprire il modulo meteo|modulo meteo/i.test(lastTonyForRiassunto)
            ) {
                wantsRiassunto = false;
            }
            if (wantsRiassunto) {
                if (!window.tonyGlobalBriefing) {
                    tonyDeliverDashboardRiassunto('Sto ancora caricando il riepilogo dashboard. Riprova tra qualche secondo.', { fromVoice: opts.fromVoice });
                    return;
                }
                // Hub: il reminder è già il riepilogo utile — non ripetere i soli conteggi.
                var hubBriefId = window.tonyGlobalBriefing.hubId
                    ? String(window.tonyGlobalBriefing.hubId).trim()
                    : '';
                if (hubBriefId && hubBriefId !== 'dashboard') {
                    var hubDef = getProactiveHub(hubBriefId);
                    var hubReply = buildHubProactiveRiassuntoReply(
                        window.tonyGlobalBriefing,
                        window.__tonyProactiveOpenOffer || null,
                        hubDef
                    );
                    tonyDeliverDashboardRiassunto(hubReply, { fromVoice: opts.fromVoice });
                    return;
                }
                var fullReply = buildDashboardRiassuntoText(window.tonyGlobalBriefing, formatFriendlyBriefing(window.tonyGlobalBriefing));
                tonyDeliverDashboardRiassunto(fullReply, { fromVoice: opts.fromVoice });
                return;
            }
            // Rileva intenti di apertura modulo
            var textLower = text.toLowerCase();
            var openModalIntents = ['apri il modulo', 'apri modulo', 'apri il form', 'apri form', 
                                   'apri attività', 'apri attivita', 'apri il modal', 'apri modal',
                                   'apri diario', 'apri segnatura', 'apri ore'];
            var hasOpenModalIntent = openModalIntents.some(function(intent) { return textLower.includes(intent); });
            
            // WIDGET SYNC: Rileva parole chiave che indicano attività lavorative
            var keywords = ['erpicato', 'trattamento', 'fatto', 'lavorato', 'trinciato', 'fresato', 'potato', 
                           'raccolto', 'semato', 'concimato', 'diserbato', 'erpicatura', 'trinciatura', 
                           'fresatura', 'potatura', 'raccolta', 'semina', 'concimazione', 'diserbo'];
            var hasKeyword = keywords.some(function(kw) { return textLower.includes(kw); });
            if (hasKeyword && document.getElementById('preventivo-form')) {
                var preventivoFieldCorrection = /\b(sottocategor|tipo\s+lavoro|tra\s+le\s+file|sulla\s+fila|è\s+trinciatur|è\s+erpicatur|la\s+lavorazione)\b/.test(textLower);
                if (preventivoFieldCorrection) hasKeyword = false;
            }
            
            // Funzione per attendere che il modal sia nel DOM e attivo - SINCRONIZZAZIONE ANTI-NULL
            var waitForModalAndGetContext = function(callback, maxAttempts, attempt) {
                attempt = attempt || 0;
                maxAttempts = maxAttempts || 10; // Max 1000ms (10 * 100ms) per dare tempo al modal di aprirsi
                
                var modal = document.querySelector('.modal.active');
                if (modal) {
                    // Verifica che il modal abbia un form con campi - AGNOSTICO: qualsiasi form
                    var form = modal.querySelector('form');
                    if (form && form.querySelectorAll('input, select, textarea').length > 0) {
                        tonyDebugLog('[Tony Widget Sync] Modal trovato e attivo dopo', attempt * 100, 'ms');
                        var formCtx = getCurrentFormContext();
                        callback(formCtx);
                        return;
                    }
                }
                
                if (attempt < maxAttempts) {
                    setTimeout(function() {
                        waitForModalAndGetContext(callback, maxAttempts, attempt + 1);
                    }, 100);
                } else {
                    // SINCRONIZZAZIONE ANTI-NULL: Se il modal non appare, procedi comunque con il contesto globale
                    var maxMs = (maxAttempts || 10) * 100;
                    console.debug('[Tony Widget Sync] Timeout attesa modal (' + maxMs + 'ms), procedo con contesto corrente o globale');
                    var formCtx = getCurrentFormContext();
                    // Se formCtx è null, passa un oggetto vuoto invece di null per evitare errori
                    callback(formCtx || { fields: [] });
                }
            };
            
            // Funzione per inviare la richiesta con il contesto aggiornato. NON chiamare sendMessage dopo OPEN_MODAL/SET_FIELD.
            var sendRequestWithContext = function(formCtx, _ctxRetry) {
                _ctxRetry = typeof _ctxRetry === 'number' ? _ctxRetry : 0;
                if (_isSendingMessage) {
                    if (_ctxRetry < 20) {
                        setTimeout(function() { sendRequestWithContext(formCtx, _ctxRetry + 1); }, 300);
                    } else {
                        console.warn('[Tony] sendRequestWithContext: timeout attesa coda invio');
                        cancelTonyEarlyTyping();
                        removeTyping();
                        releaseVoiceTurnFromIntercept();
                        appendMessage('Tony è ancora occupato con la richiesta precedente. Attendi qualche secondo e riprova.', 'error');
                    }
                    return;
                }
                var ctx = window.Tony && window.Tony.context;
                var moduli = ctx && (ctx.dashboard && ctx.dashboard.moduli_attivi || ctx.moduli_attivi);
                var needRetry = !Array.isArray(moduli) || moduli.length === 0;
                if (needRetry) {
                    var discovered = getModuliFromDiscovery();
                    if (Array.isArray(discovered) && window.Tony && typeof window.Tony.setContext === 'function') {
                        window.Tony.setContext('dashboard', { info_azienda: { moduli_attivi: discovered }, moduli_attivi: discovered });
                        saveModuliToStorage(discovered);
                        if (typeof window.__tonyCheckModuleStatus === 'function') window.__tonyCheckModuleStatus(true);
                        if (_isSendingMessage) {
                            setTimeout(function() { sendRequestWithContext(formCtx, _ctxRetry + 1); }, 250);
                            return;
                        }
                        _isSendingMessage = true;
                        setTimeout(function() {
                            _isSendingMessage = false;
                            doActualSend(formCtx);
                        }, 150);
                        return;
                    }
                }
                doActualSend(formCtx);
            };

            function doActualSend(formCtx, _doRetry) {
                _doRetry = typeof _doRetry === 'number' ? _doRetry : 0;
                if (_isSendingMessage) {
                    if (_doRetry < 25) {
                        setTimeout(function() { doActualSend(formCtx, _doRetry + 1); }, 250);
                    } else {
                        console.warn('[Tony] doActualSend: coda invio bloccata');
                        cancelTonyEarlyTyping();
                        removeTyping();
                        releaseVoiceTurnFromIntercept();
                        appendMessage('Tony è occupato. Riprova tra poco.', 'error');
                    }
                    return;
                }
                if (!opts.proactive && !tonyE2eSaltaMotoreLocaleSegnaOre() &&
                    tonyResolveQuickHoursWindow() && tonyIsCampoLikeWorkspaceForTony() &&
                    tonyMessageIsFieldWorkspaceSegnaOreTurn(text)) {
                    _isSendingMessage = false;
                    tonyDebugLog('[Tony] Segna ore workspace: percorso locale (CF non usata).');
                    var hSave = tryInterceptQuickHoursSaveBeforeCf(text, {
                        clearEarlyTyping: function () {
                            cancelTonyEarlyTyping();
                        },
                        salvaQuickHours: tonySalvaQuickHoursWorkspace,
                        processTonyCommand: processTonyCommand,
                    });
                    if (hSave.handled) {
                        if (opts.fromVoice) isWaitingForTonyResponse = false;
                        return;
                    }
                    if (isTonySaveConfirmText(text)) {
                        if (typeof segnaOreLocalHandlers.clearEarlyTyping === 'function') {
                            segnaOreLocalHandlers.clearEarlyTyping();
                        }
                        removeTyping();
                        var targetConferma = resolveSegnaOreTargetWindow();
                        var stateConferma = targetConferma ? readSegnaOreDomState(targetConferma) : null;
                        var desktopChiuso = !!(targetConferma && targetConferma.formKind === 'ora-modal' &&
                            (!stateConferma || !stateConferma.modalActive));
                        var nienteInAttesa = desktopChiuso ||
                            (!window.__tonySegnaOreRiepilogo && !tonyInAttesaSegnaOre());
                        tonyFinishSegnaOreLocalIntercept(
                            text,
                            nienteInAttesa
                                ? 'Non c\'è niente da salvare. Dimmi giorno, orario e lavoro.'
                                : 'Completa data, orari e pausa nel form, poi scrivi «sì», «ok» o «salva».',
                            segnaOreLocalHandlers
                        );
                        if (opts.fromVoice) isWaitingForTonyResponse = false;
                        return;
                    }
                    if (tryInterceptSegnaOreTurnBeforeCf(text, segnaOreLocalHandlers).handled ||
                        tryInterceptSegnaOrePartialFromBlobBeforeCf(text, segnaOreLocalHandlers).handled ||
                        tryInterceptSegnaOreIntentBeforeCf(text, segnaOreLocalHandlers).handled ||
                        tryInterceptSegnaOreSceltaLavoroBeforeCf(text, segnaOreLocalHandlers).handled ||
                        tryInterceptSegnaOrePausaIntentBeforeCf(text, segnaOreLocalHandlers).handled ||
                        tryInterceptSegnaOreDurationBeforeCf(text, segnaOreLocalHandlers).handled ||
                        tryInterceptSegnaOreSingleTimeBeforeCf(text, segnaOreLocalHandlers).handled ||
                        tryInterceptSegnaOrePauseBeforeCf(text, segnaOreLocalHandlers).handled) {
                        if (opts.fromVoice) isWaitingForTonyResponse = false;
                        return;
                    }
                    if (typeof segnaOreLocalHandlers.clearEarlyTyping === 'function') {
                        segnaOreLocalHandlers.clearEarlyTyping();
                    }
                    removeTyping();
                    tonyFinishSegnaOreLocalIntercept(text, tonySegnaOraUnrecognizedTurnMessage(text), segnaOreLocalHandlers);
                    if (opts.fromVoice) isWaitingForTonyResponse = false;
                    return;
                }
                _isSendingMessage = true;
                window.__tonyFieldGuardNotifiedThisTurn = false;
                if (window.__tonySendWatchdogId) {
                    clearTimeout(window.__tonySendWatchdogId);
                    window.__tonySendWatchdogId = null;
                }
                window.__tonySendWatchdogId = setTimeout(function() {
                    if (!_isSendingMessage) return;
                    console.error('[Tony] Timeout risposta (>95s): sblocco invio');
                    _isSendingMessage = false;
                    cancelTonyEarlyTyping();
                    removeTyping();
                    if (streamingMsgEl) streamingMsgEl.remove();
                    appendMessage('La risposta sta impiegando troppo tempo. Controlla la connessione e riprova.', 'error');
                    sendBtn.disabled = false;
                    inputEl.disabled = false;
                    var micWd = document.getElementById('tony-mic');
                    if (micWd) micWd.disabled = false;
                    isWaitingForTonyResponse = false;
                    reopenMicIfAutoMode();
                }, 95000);
                if (opts.fromVoice) {
                    tonyDebugLog('[Tony] Voice: preparazione contesto CF…');
                }
                if (window.Tony.setContext) {
                    window.Tony.setContext('form', formCtx || {});
                    var pagePath = (typeof window !== 'undefined' && window.location && window.location.pathname) ? window.location.pathname : '';
                    var pageCtx = {
                        pagePath: pagePath,
                        availableTargets: Object.keys(TONY_PAGE_MAP || {}),
                        availableRoutes: (typeof window !== 'undefined' && window.__tonyAvailableRoutes) ? window.__tonyAvailableRoutes : []
                    };
                    // Lettura dinamica: leggere window.currentTableData (o top/frame) nel momento esatto in cui l'utente preme invio
                    var pathStr = (typeof window !== 'undefined' && window.location && window.location.pathname) ? window.location.pathname : '';
                    var freshTable = null;
                    if (typeof window !== 'undefined') {
                        var w = window.currentTableData;
                        var t = (window.top && window.top !== window) ? window.top.currentTableData : null;
                        var buf = window.__tonyTableDataBuffer;
                        // Preferisci sempre la finestra CORRENTE se ha dati tabella (così su Clienti non si invia per sbaglio dati di un'altra pagina)
                        if (w && (w.pageType || w.summary != null || w.items !== undefined)) {
                            freshTable = w;
                            if (freshTable && freshTable.pageType === 'lavori_caposquadra' && window.parent && window.parent !== window) {
                                try {
                                    var pwData = window.parent.currentTableData;
                                    if (pwData && pwData.pageType === 'field_workspace') freshTable = pwData;
                                } catch (eIf) { /* ignore */ }
                            }
                        } else if (t && (t.pageType || t.summary != null || t.items !== undefined)) {
                            freshTable = t;
                        } else if (buf && (buf.pageType || buf.summary != null || buf.items !== undefined)) {
                            freshTable = buf;
                        } else if (window.currentTableData) {
                            freshTable = window.currentTableData;
                        }
                        if (!freshTable && window.frames && window.frames.length > 0) {
                            try {
                                for (var f = 0; f < window.frames.length; f++) {
                                    var fw = window.frames[f];
                                    try {
                                        if (fw.currentTableData && fw.location && String(fw.location.pathname || '').indexOf('macchine') >= 0) {
                                            freshTable = fw.currentTableData;
                                            break;
                                        }
                                    } catch (err) { }
                                }
                            } catch (e) { }
                        }
                        if (!freshTable && window.top !== window && window.top.currentTableData) {
                            freshTable = window.top.currentTableData;
                        }
                    }
                    pageCtx.tableDataSummary = (freshTable && freshTable.summary) ? String(freshTable.summary) : 'Dati non disponibili';
                    pageCtx.currentTableData = freshTable ? Object.assign({}, freshTable, {
                        items: (freshTable.items && Array.isArray(freshTable.items)) ? freshTable.items : (freshTable.items != null ? [].concat(freshTable.items) : [])
                    }) : null;
                    if (freshTable) {
                        tonyDebugLog('[Tony] Contesto tabella inviato alla CF:', freshTable.pageType || '(no pageType)', (freshTable.items && freshTable.items.length) || 0, 'righe, summary:', (freshTable.summary || '').substring(0, 50));
                    }
                    if (pathStr.indexOf('terreni') !== -1 && freshTable && freshTable.items && Array.isArray(freshTable.items)) {
                        var _seenP = {}, _seenC = {};
                        var _poderi = [], _colture = [];
                        freshTable.items.forEach(function(it) {
                            if (it.podere && !_seenP[it.podere]) { _seenP[it.podere] = 1; _poderi.push(it.podere); }
                            if (it.coltura && !_seenC[it.coltura]) { _seenC[it.coltura] = 1; _colture.push(it.coltura); }
                        });
                        pageCtx.terreni = { poderi: _poderi, colture: _colture };
                    }
                    if (pathStr.indexOf('attivita') !== -1 && freshTable && freshTable.items && Array.isArray(freshTable.items)) {
                        var _seenT = {}, _seenL = {}, _seenCol = {};
                        var _terreni = [], _tipiLavoro = [], _colture = [];
                        freshTable.items.forEach(function(it) {
                            if (it.terreno && it.terreno !== '-' && !_seenT[it.terreno]) { _seenT[it.terreno] = 1; _terreni.push(it.terreno); }
                            if (it.tipoLavoro && it.tipoLavoro !== '-' && !_seenL[it.tipoLavoro]) { _seenL[it.tipoLavoro] = 1; _tipiLavoro.push(it.tipoLavoro); }
                            if (it.coltura && it.coltura !== '-' && !_seenCol[it.coltura]) { _seenCol[it.coltura] = 1; _colture.push(it.coltura); }
                        });
                        pageCtx.attivita = { terreni: _terreni, tipiLavoro: _tipiLavoro, colture: _colture };
                    }
                    if (freshTable && freshTable.pageType === 'field_workspace' && pathStr.indexOf('lavori-caposquadra') >= 0 && window.parent && window.parent !== window) {
                        try {
                            var pphW = window.parent.location && window.parent.location.pathname ? String(window.parent.location.pathname) : '';
                            if (pphW) pageCtx.pagePath = pphW;
                            if (window.parent.Tony && window.parent.Tony.context && window.parent.Tony.context.page && window.parent.Tony.context.page.selectedLavoroId) {
                                pageCtx.selectedLavoroId = window.parent.Tony.context.page.selectedLavoroId;
                            }
                        } catch (ePpW) { /* ignore */ }
                    }
                    window.Tony.setContext('page', pageCtx);
                }
                sendBtn.disabled = true;
                inputEl.disabled = true;
                if (document.getElementById('tony-mic')) document.getElementById('tony-mic').disabled = true;

                var useStream = typeof window.Tony.askStream === 'function';
                var streamingMsgEl = null;
                var streamTtsState = {
                    consumedLength: 0,
                    active: false,
                    spokenTtsTexts: [],
                    gen: typeof window.__tonyGeneration === 'number' ? window.__tonyGeneration : 0
                };

                function voiceStreamSpeak(ttsText, ttsOpts) {
                    if (ttsText && streamTtsState) {
                        if (!streamTtsState.spokenTtsTexts) streamTtsState.spokenTtsTexts = [];
                        streamTtsState.spokenTtsTexts.push(String(ttsText));
                    }
                    speakWithTTS(ttsText, ttsOpts);
                }

                function tonySpeakAssistantText(out, speakOpts) {
                    out = tonyTestoUscitaSegnaOre(out);
                    speakOpts = speakOpts || opts;
                    var ttsGen = typeof window.__tonyGeneration === 'number' ? window.__tonyGeneration : undefined;
                    if (speakOpts.fromVoice && out && String(out).trim().length >= 2) {
                        var normalizedOut = normalizeTonyTextWhitespace(out);
                        if (streamTtsState && streamTtsState.earlyVoiceSpoken) {
                            streamTtsState.lastCleanText = normalizedOut;
                            var coveredTts = (streamTtsState.spokenTtsTexts || []).concat(getTonyPendingQueueTexts());
                            var unspokenSegments = reconcileUnspokenVoiceSegments(normalizedOut, streamTtsState, coveredTts);
                            streamTtsState.active = false;
                            if (unspokenSegments.length) {
                                var voiceRemGen = streamTtsState.gen != null ? streamTtsState.gen : ttsGen;
                                speakUnspokenVoiceSegments(unspokenSegments, speakOpts, voiceRemGen);
                            }
                            return;
                        }
                        if (streamTtsState) streamTtsState.active = false;
                        speakWithTTS(normalizedOut, copyVoiceTtsOpts(speakOpts));
                        return;
                    }
                    if (streamTtsState && streamTtsState.active) {
                        var ttsSource =
                            streamTtsState.lastCleanText && String(streamTtsState.lastCleanText).trim()
                                ? String(streamTtsState.lastCleanText)
                                : String(out || '');
                        var remainder = getStreamingTtsRemainder(ttsSource, streamTtsState);
                        var spokeDuringStream =
                            (streamTtsState.spokeCount || 0) > 0 ||
                            (typeof streamTtsState.consumedLength === 'number' && streamTtsState.consumedLength > 0);
                        streamTtsState.active = false;
                        if (remainder && remainder.length >= 2) {
                            var remGen = streamTtsState.gen != null ? streamTtsState.gen : ttsGen;
                            if (prefetchTonyTTS) {
                                try { prefetchTonyTTS(remainder, remGen); } catch (ePf) { /* ignore */ }
                            }
                            speakWithTTS(remainder, copyVoiceTtsOpts(speakOpts, remGen != null ? { gen: remGen } : null));
                        } else if (!spokeDuringStream && out && String(out).trim().length >= 2) {
                            var chunkPrefetchFallback = prefetchTonyTTS;
                            if (!chunkPrefetchFallback && typeof window.__tonyPrefetchTTS === 'function') {
                                chunkPrefetchFallback = window.__tonyPrefetchTTS;
                            }
                            speakTextInSentenceChunks(out, {
                                gen: ttsGen,
                                opts: copyVoiceTtsOpts(speakOpts),
                                prefetch: chunkPrefetchFallback,
                                speak: speakWithTTS
                            });
                        }
                        return;
                    }
                    var chunkPrefetch = prefetchTonyTTS;
                    if (!chunkPrefetch && typeof window.__tonyPrefetchTTS === 'function') {
                        chunkPrefetch = window.__tonyPrefetchTTS;
                    }
                    speakTextInSentenceChunks(out, {
                        gen: ttsGen,
                        opts: copyVoiceTtsOpts(speakOpts),
                        prefetch: chunkPrefetch,
                        speak: speakWithTTS
                    });
                }

                function onComplete(response) {
                try {
                cancelTonyEarlyTyping();
                removeTyping();
                var rawData = response;
                
                var parsedData = {};
                try {
                    if (typeof rawData === 'object' && rawData !== null) {
                        var cmd = rawData.command && typeof rawData.command === 'object' ? rawData.command : null;
                        if (!cmd && rawData.action) {
                            cmd = { type: rawData.action, ...(rawData.params || {}) };
                        }
                        // Normalizza: la CF può restituire command: { action: 'APRI_PAGINA', params: { target } } senza .type
                        if (cmd && cmd.action && !cmd.type) {
                            cmd = { type: cmd.action, ...(cmd.params || {}), params: cmd.params };
                        }
                        cmd = normalizeTonyCommand(cmd);
                        parsedData = {
                            text: rawData.text != null ? String(rawData.text).trim() : '',
                            command: cmd
                        };
                        if (!parsedData.text && rawData.text == null) parsedData.text = 'Ok.';
                    } else if (typeof rawData === 'string') {
                        tonyDebugLog('[DEBUG CURSOR] onComplete: Dati sono stringa, avvio parsing robusto...');
                        
                        // Se modulo attivo, usa parsing ultra-robusto con regex match(/\{[\s\S]*\}/)
                        if (isTonyAdvancedActive) {
                            // Parsing ultra-robusto per modulo attivo
                            var jsonMatch = rawData.match(/\{[\s\S]*\}/);
                            if (jsonMatch) {
                                try {
                                    var jsonStr = jsonMatch[0];
                                    // Corregge chiavi non quotate
                                    jsonStr = jsonStr.replace(/\b(text|command|type|action|params|field|value|id|target)\s*:/g, '"$1":');
                                    
                                    // Fix encoding prima del parse
                                    try {
                                        // Corregge encoding errati comuni (es. \xE8 -> è)
                                        // Usa una funzione di decode sicura
                                        jsonStr = jsonStr.replace(/\\x([0-9A-Fa-f]{2})/g, function(match, hex) {
                                            return String.fromCharCode(parseInt(hex, 16));
                                        });
                                    } catch (e_enc) {
                                        console.warn('[DEBUG CURSOR] Errore fix encoding:', e_enc);
                                    }

                                    var parsed = JSON.parse(jsonStr);
                                    if (parsed && typeof parsed === 'object') {
                                        // Formato { "text": "...", "command": {...} }
                                        if (parsed.command && typeof parsed.command === 'object') {
                                            parsedData = {
                                                text: (parsed.text || '').trim() || 'Ok.',
                                                command: parsed.command
                                            };
                                        }
                                        // Formato { "action": "...", "params": {...} }
                                        else if (parsed.action) {
                                            var commandObj = { type: parsed.action };
                                            if (parsed.params && typeof parsed.params === 'object') {
                                                for (var k in parsed.params) {
                                                    if (parsed.params.hasOwnProperty(k)) {
                                                        commandObj[k] = parsed.params[k];
                                                    }
                                                }
                                            }
                                            parsedData = {
                                                text: (parsed.text || '').trim() || 'Ok.',
                                                command: commandObj
                                            };
                                        }
                                        // Formato { "type": "OPEN_MODAL", ... }
                                        else if (parsed.type) {
                                            var textBefore = rawData.substring(0, jsonMatch.index).trim();
                                            parsedData = {
                                                text: textBefore || 'Ok.',
                                                command: parsed
                                            };
                                        }
                                        // Solo text
                                        else if (parsed.text) {
                                            parsedData = { text: String(parsed.text).trim(), command: null };
                                        }
                                        else {
                                            parsedData = { text: rawData, command: null };
                                        }
                                    } else {
                                        parsedData = { text: rawData, command: null };
                                    }
                                    tonyDebugLog('[DEBUG CURSOR] onComplete: Parsing ultra-robusto riuscito:', parsedData);
                                } catch (e) {
                                    console.warn('[DEBUG CURSOR] onComplete: Parsing ultra-robusto fallito, provo parser robusto:', e.message);
                                    // Fallback al parser robusto esistente
                                    var extracted = parseRobustTonyResponse(rawData);
                                    if (extracted) {
                                        parsedData = extracted;
                                    } else {
                                        parsedData = { text: rawData, command: null };
                                    }
                                }
                            } else {
                                // Nessun JSON trovato, usa parser robusto come fallback
                                var extracted = parseRobustTonyResponse(rawData);
                                parsedData = extracted || { text: rawData, command: null };
                            }
                        } else {
                            // Modulo non attivo: rimuovi qualsiasi comando JSON
                            var cleanedText = rawData.replace(/\{[\s\S]*?\}/g, '').trim();
                            parsedData = { text: cleanedText || rawData, command: null };
                            tonyDebugLog('[DEBUG CURSOR] onComplete: Modulo non attivo, comandi rimossi');
                        }
                    } else {
                        console.warn('[DEBUG CURSOR] onComplete: Tipo dati sconosciuto:', typeof rawData);
                        parsedData = { text: 'Nessuna risposta.' };
                    }
                } catch (e) {
                    console.error('[DEBUG CURSOR] onComplete: ERRORE CRITICO durante parsing:', e);
                    console.error('[DEBUG CURSOR] onComplete: Stack:', e.stack);
                    parsedData = { text: typeof rawData === 'string' ? rawData : 'Nessuna risposta.' };
                }

                var resolvedUi = resolveTonyUserVisibleText(parsedData.text, parsedData.command);
                parsedData.text = resolvedUi.text;
                parsedData.command = normalizeTonyCommand(resolvedUi.command || parsedData.command);
                if (!opts.proactive) {
                    var slotUi = dropStaleJobCarryover(
                        parsedData.text,
                        parsedData.command,
                        (window.Tony && window.Tony.chatHistory) ? window.Tony.chatHistory : [],
                        text
                    );
                    parsedData.text = slotUi.text;
                    if (slotUi.command) parsedData.command = normalizeTonyCommand(slotUi.command);
                }

                // Verifica e esegui comando (solo se modulo attivo)
                // Gestisci sia command che action (formato alternativo)
                var commandToExecute = parsedData.command;
                if (!commandToExecute && parsedData.action) {
                    // Converti action in command per compatibilità
                    commandToExecute = {
                        type: parsedData.action,
                        ...(parsedData.params || {})
                    };
                    tonyDebugLog('[DEBUG CURSOR] onComplete: Convertito action in command:', commandToExecute);
                }
                // Fallback: testo "salvata/salvato" senza command → SAVE_ACTIVITY se form completo. NON attivare su domande (es. "Quali orari hai fatto?").
                if (!commandToExecute && parsedData.text) {
                    var txt = (parsedData.text || '').toLowerCase();
                    var isQuestion = txt.indexOf('?') >= 0 || /^(quali|quante|quale|che|cosa|come|quando|dove)\s/i.test(txt);
                    if (!isQuestion && /salvat[ao](?:\s|!|\.|$)|confermato!|ok\s*salvo|perfetto\s*salvo|attività\s*salvata|prodotto\s*salvato|movimento\s*salvato/i.test(txt)) {
                        var formCtxFb = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                        var isCompleteForSave = formCtxFb && (!formCtxFb.requiredEmpty || formCtxFb.requiredEmpty.length === 0);
                        var isSaveableTonyForm = formCtxFb && (
                            formCtxFb.formId === 'attivita-form' || formCtxFb.modalId === 'attivita-modal' ||
                            formCtxFb.formId === 'prodotto-form' || formCtxFb.modalId === 'prodotto-modal' ||
                            formCtxFb.formId === 'movimento-form' || formCtxFb.modalId === 'movimento-modal'
                        );
                        if (isCompleteForSave && isSaveableTonyForm) {
                            var pathMagFb = (typeof window !== 'undefined' && window.location && window.location.pathname) ? String(window.location.pathname).toLowerCase() : '';
                            var magAnagraficaFb = (formCtxFb.formId === 'prodotto-form' || formCtxFb.formId === 'movimento-form') &&
                                (pathMagFb.indexOf('prodotti') >= 0 || pathMagFb.indexOf('movimenti') >= 0);
                            if (magAnagraficaFb) {
                                var lastUserMag = tonyGetLastUserMessage();
                                var lastLooksOkSalva = lastUserMag && isTonySaveConfirmText(lastUserMag);
                                if (lastLooksOkSalva) {
                                    var fidMagFb = formCtxFb.formId === 'movimento-form' ? 'movimento-form' : 'prodotto-form';
                                    if (magazzinoFormReadyForTonySave(fidMagFb)) {
                                        window.__tonyMagazzinoExecuteSaveAfterCf = fidMagFb;
                                        tonyDebugLog('[Tony] Fallback magazzino: ultimo messaggio utente conferma → save locale (no testo CF)');
                                    } else {
                                        commandToExecute = { type: 'SAVE_ACTIVITY' };
                                        tonyDebugLog('[Tony] Fallback SAVE magazzino: ultimo messaggio utente è conferma esplicita');
                                    }
                                } else {
                                    tonyDebugLog('[Tony] Fallback testo→SAVE disattivato su prodotti/movimenti: niente click Salva da solo testo modello');
                                }
                            } else {
                                commandToExecute = { type: 'SAVE_ACTIVITY' };
                                tonyDebugLog('[Tony] Fallback: testo conferma salvataggio senza command → SAVE_ACTIVITY');
                            }
                        }
                    }
                }

                if (commandToExecute && opts.proactive) {
                    var proactivePt = (text || '').trim();
                    if (/confermi\s+salvataggio/i.test(proactivePt) || /^form\s+completo,?\s*confermi/i.test(proactivePt)) {
                        var proactiveCmdT = String(commandToExecute.type || '').toUpperCase();
                        if (
                            proactiveCmdT === 'SAVE_ACTIVITY' ||
                            proactiveCmdT === 'QUICK_SAVE' ||
                            proactiveCmdT === 'SUBMIT_FORM' ||
                            proactiveCmdT === 'SALVA' ||
                            proactiveCmdT === 'SAVE'
                        ) {
                            tonyDebugLog('[Tony] Comando salvataggio annullato: promemoria proattivo non è conferma utente (' + proactiveCmdT + ')');
                            commandToExecute = null;
                            parsedData.command = null;
                        }
                    }
                }
                
                if (commandToExecute && typeof commandToExecute === 'object' && commandToExecute.type) {
                    
                    var allowExecute = isTonyAdvancedActive;
                    if (!allowExecute) {
                        console.warn('[Tony] Comando bloccato: modulo Tony Avanzato non attivo');
                        appendMessage('Questa funzionalità richiede il modulo Tony Avanzato. Attivalo dalla pagina Abbonamento per navigare e automatizzare operazioni.', 'tony');
                        parsedData.command = null;
                    } else {
                        // Gestisci APRI_PAGINA tramite onAction callback (come da service)
                        if (commandToExecute.type === 'APRI_PAGINA' || commandToExecute.type === 'apri_modulo') {
                            var target = (commandToExecute.params && commandToExecute.params.target) || 
                                        commandToExecute.target || 
                                        commandToExecute.modulo || 
                                        '';
                            // Il service (ask/CF) ha già chiamato triggerAction → onAction: non ripetere (evita doppio messaggio guard profilo campo)
                            var apriPaginaAlreadyHandledByService = tonyResponseCommandAlreadyHandledByService(rawData);
                            // Evita doppia esecuzione: se siamo già su terreni e target è terreni, il service ha già gestito (guard -> FILTER_TABLE)
                            var _isOnTerreni = (typeof window !== 'undefined' && (
                                (window.location.pathname || '').indexOf('terreni') >= 0 ||
                                (window.currentTableData && window.currentTableData.pageType === 'terreni')
                            ));
                            if (apriPaginaAlreadyHandledByService) {
                                tonyDebugLog('[Tony] onComplete: APRI_PAGINA già eseguito via triggerAction nel service, skip seconda invocazione');
                            } else if (_isOnTerreni && (target === 'terreni' || target === 'terreni-test-bootstrap')) {
                                tonyDebugLog('[Tony] onComplete: APRI_PAGINA terreni già gestito dalla guard, skip');
                            } else if (window.Tony && typeof window.Tony.triggerAction === 'function') {
                                tonyDebugLog('[DEBUG CURSOR] onComplete: Gestione APRI_PAGINA tramite onAction, target:', target);
                                if (target) {
                                    var navPayload = { target: target };
                                    var pOn = (commandToExecute.params && typeof commandToExecute.params === 'object') ? commandToExecute.params : {};
                                    if (pOn._tonyPendingModal || commandToExecute._tonyPendingModal) {
                                        navPayload._tonyPendingModal = pOn._tonyPendingModal || commandToExecute._tonyPendingModal;
                                    }
                                    if (pOn._tonyPendingFields || commandToExecute._tonyPendingFields) {
                                        navPayload._tonyPendingFields = pOn._tonyPendingFields || commandToExecute._tonyPendingFields;
                                    }
                                    var fldOn = pOn.fields || commandToExecute.fields;
                                    if (fldOn && typeof fldOn === 'object' && Object.keys(fldOn).length > 0) {
                                        navPayload._tonyPendingFields = navPayload._tonyPendingFields || fldOn;
                                    }
                                    window.Tony.triggerAction('APRI_PAGINA', navPayload);
                                } else {
                                    console.warn('[DEBUG CURSOR] onComplete: Target non trovato nel comando APRI_PAGINA');
                                }
                            } else {
                                console.warn('[DEBUG CURSOR] onComplete: Tony.triggerAction non disponibile, uso processTonyCommand');
                                if (typeof processTonyCommand === 'function') {
                                    processTonyCommand(commandToExecute);
                                }
                            }
                        } else {
                            tonyDebugLog('[Tony] ESEGUO COMANDO:', commandToExecute);
                            
                            // Evita doppio enqueue: tony-service chiama triggerAction prima di restituire { text, command },
                            // quindi onAction callback ha già accodato. Non enqueueare di nuovo.
                            var responseFromService = tonyResponseCommandAlreadyHandledByService(rawData);
                            var skipEnqueueForSumColumn = (commandToExecute.type === 'SUM_COLUMN');
                            if (responseFromService) {
                                // Comando già gestito da triggerAction -> onAction-callback
                            } else if (!skipEnqueueForSumColumn && typeof window.processTonyCommand === 'function') {
                                try {
                                    enqueueTonyCommand(commandToExecute, { source: 'response-direct' });
                                } catch (e) {
                                    console.error('[Tony] onComplete: ERRORE durante enqueue:', e);
                                }
                            } else if (!skipEnqueueForSumColumn && typeof processTonyCommand === 'function') {
                                try {
                                    enqueueTonyCommand(commandToExecute, { source: 'response-local' });
                                } catch (e) {
                                    console.error('[Tony] onComplete: ERRORE durante enqueue:', e);
                                }
                            } else if (!skipEnqueueForSumColumn) {
                                console.error('[Tony] ERRORE - processTonyCommand non disponibile');
                            }
                        }
                        
                        // DOPO aver eseguito SET_FIELD, aggiorna il contesto del form per la prossima richiesta
                        if (commandToExecute && commandToExecute.type === 'SET_FIELD') {
                            setTimeout(function() {
                                var updatedCtx = getCurrentFormContext();
                                if (updatedCtx && window.Tony && window.Tony.setContext) {
                                    tonyDebugLog('[DEBUG CURSOR] onComplete: Aggiornamento contesto form dopo SET_FIELD');
                                    window.Tony.setContext('form', updatedCtx);
                                }
                            }, 300);
                        }
                    }
                    
                    if (opts.fromVoice && isAutoMode) {
                        resetAutoModeTimeout();
                    }
                }
                
                var finalSpeech = parsedData.text || (typeof rawData === 'string' ? rawData : 'Ok');
                finalSpeech = (typeof cleanTextFromJsonResidue === 'function' ? cleanTextFromJsonResidue(finalSpeech) : (finalSpeech || 'Ok').trim()) || 'Ok';
                if (commandToExecute && String(commandToExecute.type || '').toUpperCase() === 'APRI_PAGINA') {
                    var finalNavTarget = (commandToExecute.params && commandToExecute.params.target) || commandToExecute.target || commandToExecute.modulo || '';
                    if (finalNavTarget) {
                        finalSpeech = alignApriPaginaSpeechToTarget(finalSpeech, finalNavTarget) || finalSpeech;
                    }
                }
                finalSpeech = alignLavoroFattoSpeech(
                    finalSpeech,
                    text,
                    commandToExecute,
                    tonyModuliAttiviIncludeManodopera(),
                    !!getTonyFieldProfileFromContext()
                );
                var cmdForSaveNorm = commandToExecute && commandToExecute.type ? String(commandToExecute.type).toUpperCase() : '';
                if (cmdForSaveNorm === 'SAVE_ACTIVITY' && finalSpeech && /attivit/i.test(finalSpeech)) {
                    var pathSave = (window.location.pathname || '').toLowerCase();
                    if (pathSave.indexOf('prodotti') >= 0) {
                        finalSpeech = finalSpeech.replace(/\battivit[àa]\s+salvat[ao][^.\n!?]*/gi, 'Prodotto salvato correttamente');
                    } else if (pathSave.indexOf('movimenti') >= 0) {
                        finalSpeech = finalSpeech.replace(/\battivit[àa]\s+salvat[ao][^.\n!?]*/gi, 'Movimento registrato correttamente');
                    }
                }
                var cmdForDisplay = parsedData.command || (typeof rawData === 'object' && rawData && rawData.command);
                var isSumColumnCmd = cmdForDisplay && cmdForDisplay.type === 'SUM_COLUMN';
                // Fallback: se il testo è JSON troncato (solo parentesi/virgole) e c'è un comando terreni, usa messaggio sensato
                if (finalSpeech && (finalSpeech.length < 4 || /^[\s{}\[\],":]+$/i.test(finalSpeech))) {
                    var isTerreniCmd = cmdForDisplay && ((cmdForDisplay.type === 'APRI_PAGINA' && (cmdForDisplay.target === 'terreni' || cmdForDisplay.params?.target === 'terreni')) || cmdForDisplay.type === 'FILTER_TABLE');
                    if (isTerreniCmd) finalSpeech = 'Ecco i terreni.';
                    else if (isSumColumnCmd) finalSpeech = '';
                    else finalSpeech = finalSpeech || 'Ok';
                }
                if (!opts.proactive) {
                    var pathGestLavSan = (window.location && window.location.pathname) ? String(window.location.pathname).toLowerCase() : '';
                    if (pathGestLavSan.indexOf('gestione-lavori') >= 0) {
                        finalSpeech = tonySanitizeLavoroOperaioQuestionInReply(finalSpeech, text);
                        finalSpeech = tonySanitizeLavoroDataDurataQuestionInReply(finalSpeech, text);
                        finalSpeech = tonySanitizeLavoroMacchineQuestionInReply(finalSpeech, text);
                    }
                }
                finalSpeech = tonyReplaceFieldSegnaOreSpuriousRefusal(finalSpeech, text);
                finalSpeech = tonySanitizeFieldWorkspaceSegnaOraAssistantText(text, commandToExecute, finalSpeech);
                tonyTrackQuickHoursCfInterviewFromSpeech(finalSpeech);
                var magFormSan = getActiveMagazzinoFormIdForSave();
                if (magFormSan && isTonyMagazzinoCfFakeSaveText(finalSpeech)) {
                    finalSpeech = '';
                    if (window.__tonyMagazzinoExecuteSaveAfterCf === magFormSan) {
                        window.__tonyMagazzinoExecuteSaveAfterCf = null;
                    } else if (!isTonySaveConfirmText(String(text || '').trim())) {
                        tonyScheduleMagazzinoSavePromptIfReady(magFormSan, 500);
                    }
                } else if (!magFormSan && tryRecoverMovimentoCfFakeSave(finalSpeech, {
                    appendMessage: appendMessage,
                    processTonyCommand: processTonyCommand,
                })) {
                    finalSpeech = '';
                } else if (!magFormSan && tryRecoverProdottoCfFakeSave(finalSpeech, {
                    appendMessage: appendMessage,
                    processTonyCommand: processTonyCommand,
                })) {
                    finalSpeech = '';
                } else if (tonyResolveQuickHoursWindow() && tonyIsCampoLikeWorkspaceForTony() &&
                    isTonyQuickHoursCfFakeSaveText(finalSpeech)) {
                    var qhSaveCmd = cmdForSaveNorm === 'QUICK_SAVE' || cmdForSaveNorm === 'SUBMIT_FORM' ||
                        cmdForSaveNorm === 'SUBMIT' || cmdForSaveNorm === 'SALVA' || cmdForSaveNorm === 'SAVE';
                    var qhUserConfirmed = tonyLastUserMessageExplicitSegnaOraSubmitIntent();
                    if (!qhUserConfirmed) {
                        commandToExecute = null;
                        parsedData.command = null;
                        var qhWinFake = tonyResolveQuickHoursWindow();
                        var docFake = qhWinFake && qhWinFake.document;
                        var stFake = docFake && docFake.getElementById('ora-start');
                        var enFake = docFake && docFake.getElementById('ora-end');
                        var hasTimesFake = stFake && enFake &&
                            String(stFake.value || '').trim() && String(enFake.value || '').trim();
                        if (quickHoursFormReadyForTonySave()) {
                            finalSpeech = 'Per salvare scrivi «sì» o «salva», oppure tocca «Salva ore lavorate».';
                        } else if (hasTimesFake) {
                            finalSpeech = 'Ho gli orari nel form. Quanti minuti di pausa? (es. 30, oppure «nessuna pausa»).';
                        } else {
                            finalSpeech = TONY_SEGNA_ORE_ASK_FALLBACK;
                        }
                    } else if (!qhSaveCmd) {
                        finalSpeech = '';
                    }
                }
                if (window.__tonyMagazzinoExecuteSaveAfterCf) {
                    var fidExec = window.__tonyMagazzinoExecuteSaveAfterCf;
                    window.__tonyMagazzinoExecuteSaveAfterCf = null;
                    executeTonyMagazzinoSaveLocal(fidExec, {
                        appendMessage: appendMessage,
                        speak: (window.Tony && typeof window.Tony.speak === 'function') ? window.Tony.speak.bind(window.Tony) : null,
                        processTonyCommand: processTonyCommand,
                        logSuffix: 'post-CF conferma utente',
                    });
                    finalSpeech = '';
                }
                // Profilo campo: APRI_PAGINA / OPEN_MODAL bloccati — un solo messaggio da tonyNotifyFieldProfileBlocked; no testo modello ("ti porto a…")
                var suppressAssistantTextFieldGuard = false;
                if (commandToExecute && commandToExecute.type) {
                    var ctNav = String(commandToExecute.type).toUpperCase();
                    if (ctNav === 'APRI_PAGINA' || ctNav === 'APRI_MODULO') {
                        var navTg = (commandToExecute.params && commandToExecute.params.target) || commandToExecute.target || commandToExecute.modulo || '';
                        if (navTg && typeof isRawTonyApriPaginaAllowed === 'function' && !isRawTonyApriPaginaAllowed(navTg)) {
                            suppressAssistantTextFieldGuard = true;
                            finalSpeech = '';
                        }
                    } else if (ctNav === 'OPEN_MODAL') {
                        var modalTg = commandToExecute.id || commandToExecute.target || '';
                        if (modalTg && typeof isTonyOpenModalBlockedForFieldProfile === 'function' && isTonyOpenModalBlockedForFieldProfile(modalTg)) {
                            suppressAssistantTextFieldGuard = true;
                            finalSpeech = '';
                        }
                    }
                }
                var tonyReplyShownThisTurn = false;
                function doDisplay(txt) {
                    var out = (txt != null && String(txt).trim()) ? String(txt).trim() : finalSpeech;
                    out = (out != null && String(out).trim()) ? String(out).trim() : '';
                    var tonySpeechOverride = false;
                    if (window.__tonySegnaOreManagerManodoperaReply) {
                        out = String(window.__tonySegnaOreManagerManodoperaReply).trim();
                        window.__tonySegnaOreManagerManodoperaReply = '';
                        tonySpeechOverride = true;
                    } else if (window.__tonyRewriteDiarioSpeechToGestioneLavori) {
                        out = rewriteDiarioNavSpeechForGestioneLavori(out);
                        window.__tonyRewriteDiarioSpeechToGestioneLavori = false;
                        tonySpeechOverride = true;
                    }
                    if (commandToExecute && String(commandToExecute.type || '').toUpperCase() === 'APRI_PAGINA') {
                        var navSpeechTarget = (commandToExecute.params && commandToExecute.params.target) || commandToExecute.target || commandToExecute.modulo || '';
                        if (navSpeechTarget) {
                            var alignedNavSpeech = alignApriPaginaSpeechToTarget(out, navSpeechTarget);
                            if (alignedNavSpeech && alignedNavSpeech !== out) {
                                out = alignedNavSpeech;
                                tonySpeechOverride = true;
                            }
                        }
                    }
                    out = cleanTextFromJsonResidue(out);
                    out = tonyCorreggiTestoTuttoPronto(out);
                    out = tonyDateIsoInItaliano(out);
                    out = tonyEnsureSegnaOraAssistantVisible(out) || out;
                    out = cleanTextFromJsonResidue(out);
                    if (!out) return;
                    if (tonySpeechOverride) tonySyncLastModelSpeech(out);
                    tonyReplyShownThisTurn = true;
                    window.__tonyLastCfAssistantText = out;
                    if (streamingMsgEl && streamingMsgEl.parentNode) {
                        streamingMsgEl.innerHTML = formatTonyChatHtml(out);
                        streamingMsgEl.classList.remove('streaming');
                        streamingMsgEl = null;
                        messagesEl.scrollTop = messagesEl.scrollHeight;
                        if (_tonyE2eTurnStartMs) tonyE2eScheduleTurnEnd();
                    } else {
                        appendMessage(out, 'tony');
                    }
                    tonySpeakAssistantText(out, opts);
                }
                // SUM_COLUMN: silenzia testo intermedio; il risultato viene mostrato da processTonyCommand
                if (isSumColumnCmd) {
                } else if (suppressAssistantTextFieldGuard) {
                    if (!window.__tonyFieldGuardNotifiedThisTurn) {
                        var _fgKind = 'page';
                        var _fgTg = '';
                        if (commandToExecute && commandToExecute.type) {
                            var _fgCt = String(commandToExecute.type).toUpperCase();
                            if (_fgCt === 'OPEN_MODAL') {
                                _fgKind = 'modal';
                                _fgTg = commandToExecute.id || commandToExecute.target || '';
                            } else if (_fgCt === 'APRI_PAGINA' || _fgCt === 'APRI_MODULO') {
                                _fgTg = (commandToExecute.params && commandToExecute.params.target) || commandToExecute.target || commandToExecute.modulo || '';
                            }
                        }
                        tonyNotifyFieldProfileBlocked(_fgKind, _fgTg);
                    }
                } else {
                    var formCtxForInject = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                    var isAttivitaForm = formCtxForInject && (formCtxForInject.formId === 'attivita-form' || formCtxForInject.modalId === 'attivita-modal');
                    var isLavoroForm = formCtxForInject && (formCtxForInject.formId === 'lavoro-form' || formCtxForInject.modalId === 'lavoro-modal');
                    var shouldTryExtract = formCtxForInject && (isAttivitaForm || isLavoroForm) && !parsedData.command && finalSpeech.indexOf('```json') >= 0 && window.TonyFormInjector && window.TonyFormInjector.extractAndInjectFromResponse;
                    if (shouldTryExtract) {
                        if (isLavoroForm && window.Tony && typeof window.Tony.setContext === 'function') {
                            window.Tony.setContext('lavori', (window.Tony.context && window.Tony.context.lavori) || {});
                        }
                        window.TonyFormInjector.extractAndInjectFromResponse(finalSpeech, window.Tony ? window.Tony.context : {}, formCtxForInject).then(function(res) {
                            var toShow = res.injected ? res.cleanedText : finalSpeech;
                            if (!opts.proactive) {
                                var pathExtract = (window.location && window.location.pathname) ? String(window.location.pathname).toLowerCase() : '';
                                if (pathExtract.indexOf('gestione-lavori') >= 0) {
                                    toShow = tonySanitizeLavoroOperaioQuestionInReply(toShow, text);
                                    toShow = tonySanitizeLavoroDataDurataQuestionInReply(toShow, text);
                                    toShow = tonySanitizeLavoroMacchineQuestionInReply(toShow, text);
                                }
                            }
                            toShow = tonySanitizeFieldWorkspaceSegnaOraAssistantText(text, commandToExecute, toShow);
                            toShow = tonySanitizeQuickHoursSpeechVsFormDom(toShow, text);
                            doDisplay(toShow);
                            tonyQuickHoursRecoveryAfterCfReply(commandToExecute, text).then(function(recOk) {
                                if (!recOk) tonyMaybeScheduleQuickHoursInterviewAfterCfReply(commandToExecute, text, opts, toShow);
                            });
                        });
                    } else {
                        var qhCampoWs = tonyResolveQuickHoursWindow() && tonyIsCampoLikeWorkspaceForTony() && !opts.proactive;
                        var fsCampoShow = qhCampoWs
                            ? tonySanitizeQuickHoursSpeechVsFormDom(finalSpeech, text)
                            : finalSpeech;
                        doDisplay(fsCampoShow);
                        tonyQuickHoursRecoveryAfterCfReply(commandToExecute, text).then(function(recOk) {
                            if (!recOk) {
                                tonyMaybeScheduleQuickHoursInterviewAfterCfReply(
                                    commandToExecute, text, opts, fsCampoShow || finalSpeech
                                );
                            }
                        }).catch(function(eRec) {
                            console.warn('[Tony] Recovery ore post-CF fallita:', eRec);
                        });
                    }
                }
                if (isSumColumnCmd || suppressAssistantTextFieldGuard) {
                    tonyQuickHoursRecoveryAfterCfReply(commandToExecute, text).then(function(recOk) {
                        if (!recOk) tonyMaybeScheduleQuickHoursInterviewAfterCfReply(commandToExecute, text, opts, finalSpeech);
                    }).catch(function() { /* ignore */ });
                }
                if (!tonyReplyShownThisTurn && !isSumColumnCmd && !opts.proactive) {
                    if (suppressAssistantTextFieldGuard && !window.__tonyFieldGuardNotifiedThisTurn) {
                        tonyNotifyFieldProfileBlocked('page', '');
                    } else if (!suppressAssistantTextFieldGuard) {
                        doDisplay(tonyEnsureSegnaOraAssistantVisible(finalSpeech) || (finalSpeech && String(finalSpeech).trim()) || 'Ok.');
                    }
                }
                if (streamingMsgEl) {
                    streamingMsgEl.remove();
                    streamingMsgEl = null;
                }
                saveTonyState();
                } catch (e) {
                    console.error('[Tony] onComplete: errore non gestito', e);
                    _isSendingMessage = false;
                    removeTyping();
                    if (streamingMsgEl) streamingMsgEl.remove();
                    appendMessage('Errore durante la risposta di Tony. Riprova.', 'error');
                }
            }

            function tonyFormatCallableError(err) {
                var code = err && err.code ? String(err.code) : '';
                var msg = err && err.message ? String(err.message) : '';
                // Messaggi di piano/quota del server (Tony Guida onboarding) mostrati così come sono.
                if (/periodo di prova di Tony Guida|piano Free/i.test(msg)) {
                    return msg;
                }
                if (/Per oggi Tony ha raggiunto/i.test(msg)) {
                    return msg;
                }
                if (code.indexOf('resource-exhausted') >= 0 ||
                    /429|RESOURCE_EXHAUSTED|limite di richieste|sovraccarico|Troppe richieste/i.test(msg)) {
                    return 'Servizio AI al momento sovraccarico (limite richieste). Attendi 30–60 secondi e riprova.';
                }
                if (code.indexOf('unauthenticated') >= 0) {
                    return 'Sessione scaduta. Effettua di nuovo l\'accesso.';
                }
                if (code.indexOf('failed-precondition') >= 0 && /Gemini|chiave|GEMINI_API_KEY/i.test(msg)) {
                    return 'Servizio AI non configurato sul server (manca GEMINI_API_KEY). L\'amministratore deve eseguire: firebase functions:secrets:set GEMINI_API_KEY e poi npm run deploy:functions.';
                }
                if (code.indexOf('deadline-exceeded') >= 0 || /timeout attesa risposta/i.test(msg)) {
                    return 'La risposta del server ha impiegato troppo tempo (contesto molto grande o servizio AI lento). Riprova con un messaggio breve; se persiste, riduci i filtri in elenco o attendi un minuto.';
                }
                return msg || 'Riprova più tardi.';
            }

            function onError(err) {
                clearVoiceTurnGuard();
                _isSendingMessage = false;
                if (window.__tonySendWatchdogId) {
                    clearTimeout(window.__tonySendWatchdogId);
                    window.__tonySendWatchdogId = null;
                }
                cancelTonyEarlyTyping();
                removeTyping();
                if (streamingMsgEl) streamingMsgEl.remove();
                appendMessage('Errore: ' + tonyFormatCallableError(err), 'error');
                isWaitingForTonyResponse = false;
                reopenMicIfAutoMode();
            }

            function onFinally() {
                cancelTonyEarlyTyping();
                try { removeTyping(); } catch (eFinType) { /* ignore */ }
                clearVoiceTurnGuard();
                _isSendingMessage = false;
                if (window.__tonySendWatchdogId) {
                    clearTimeout(window.__tonySendWatchdogId);
                    window.__tonySendWatchdogId = null;
                }
                if (opts.fromVoice) {
                    if (tonyAudioPipelineHasPendingAudio() || window.__tonyIsSpeaking) {
                        isWaitingForTonyResponse = true;
                        logVoiceAuto('CF done, wait TTS', {
                            queue: (window.__tonyAudioQueue && window.__tonyAudioQueue.length) || 0,
                            speaking: !!window.__tonyIsSpeaking
                        });
                    } else {
                        isWaitingForTonyResponse = false;
                        if (voiceMicReopenDeferred || isAutoMode) {
                            voiceMicReopenDeferred = false;
                            logVoiceAuto('CF done, no TTS → reopen');
                            if (isAutoMode) scheduleReopenMicIfIdle(VOICE_MIC_REOPEN_DELAY_MS);
                        }
                    }
                } else {
                    isWaitingForTonyResponse = false;
                    scheduleReopenMicIfIdle(80);
                }
                sendBtn.disabled = false;
                inputEl.disabled = false;
                var micBtn = document.getElementById('tony-mic');
                if (micBtn) micBtn.disabled = false;
                inputEl.focus();
                if (TONY_QUEUE_ENABLED) {
                    try { chiudiTurnoCodaInvio(); } catch (eCodaFine) { /* ignore */ }
                }
            }

                var textForTony = text;
                if (!opts.proactive && shouldForceLavoroStructuredReply(text)) {
                    textForTony = buildForcedLavoroPrompt(text);
                }

                // User già in chatHistory via tonyEnsureUserTurnInChatHistory: evita doppia bolla al restore post-nav.
                var tonyAskOpts = {
                    skipUserHistory: !!opts.proactive || userBubbleWritten || !!opts.skipUserHistory,
                    proactive: !!opts.proactive,
                    forceStream: !!opts.fromVoice
                };
                if (!opts.proactive && text && String(textForTony) !== String(text)) {
                    tonyAskOpts.historyUserMessage = text;
                }

                if (useStream) {
                    var streamingAccum = '';
                    streamTtsState = {
                        consumedLength: 0,
                        active: false,
                        spokeCount: 0,
                        sentencesSpokenCount: 0,
                        earlyVoiceSpoken: false,
                        lastCleanText: '',
                        spokenTtsTexts: [],
                        gen: typeof window.__tonyGeneration === 'number' ? window.__tonyGeneration : 0
                    };
                    if (opts.fromVoice) {
                        tonyDebugLog('[Tony] Voice: tonyAskStream avviato');
                    }
                    window.Tony.askStream(textForTony, Object.assign({}, tonyAskOpts, {
                        onChunk: function(chunk) {
                            try {
                                streamingAccum += chunk;
                                var daMostrare = tonyTestoUscitaSegnaOre(normalizeTonyTextWhitespace(nascondiJsonDaStreaming(streamingAccum)));
                                var daMostrareVoice = tonyTestoUscitaSegnaOre(normalizeTonyTextWhitespace(cleanTextFromJsonResidue(daMostrare)));
                                if (!streamingMsgEl) {
                                    cancelTonyEarlyTyping();
                                    removeTyping();
                                    streamingMsgEl = document.createElement('div');
                                    streamingMsgEl.className = 'tony-msg tony streaming';
                                    messagesEl.appendChild(streamingMsgEl);
                                    messagesEl.scrollTop = messagesEl.scrollHeight;
                                }
                                streamingMsgEl.innerHTML = formatTonyChatHtml(daMostrare);
                                messagesEl.scrollTop = messagesEl.scrollHeight;
                                if (opts.fromVoice) {
                                    if (!streamTtsState.earlyVoiceSpoken) {
                                        var earlyVoiceParse = consumeCompleteStreamingSentences(daMostrareVoice, streamTtsState);
                                        if (earlyVoiceParse.sentences.length >= 1) {
                                            var firstVoiceSentence = earlyVoiceParse.sentences[0];
                                            if (prefetchTonyTTS) {
                                                try { prefetchTonyTTS(firstVoiceSentence, streamTtsState.gen); } catch (ePfFirst) { /* ignore */ }
                                            }
                                            voiceStreamSpeak(firstVoiceSentence, copyVoiceTtsOpts(opts, { gen: streamTtsState.gen }));
                                            streamTtsState = Object.assign({}, earlyVoiceParse.state, {
                                                active: true,
                                                earlyVoiceSpoken: true,
                                                spokeCount: 1,
                                                sentencesSpokenCount: 1,
                                                spokenTtsTexts: streamTtsState.spokenTtsTexts || [],
                                                gen: streamTtsState.gen
                                            });
                                            var voiceSameChunk = applyStreamingTtsChunks(daMostrareVoice, streamTtsState, {
                                                gen: streamTtsState.gen,
                                                opts: copyVoiceTtsOpts(opts, { gen: streamTtsState.gen }),
                                                prefetch: prefetchTonyTTS,
                                                speak: voiceStreamSpeak
                                            });
                                            streamTtsState = Object.assign({}, voiceSameChunk.state, {
                                                active: true,
                                                earlyVoiceSpoken: true,
                                                spokeCount: 1 + voiceSameChunk.spokeCount,
                                                sentencesSpokenCount: 1 + (voiceSameChunk.sentencesQueued || 0),
                                                spokenTtsTexts: streamTtsState.spokenTtsTexts || [],
                                                gen: streamTtsState.gen
                                            });
                                        }
                                    } else {
                                        var voiceStreamChunks = applyStreamingTtsChunks(daMostrareVoice, streamTtsState, {
                                            gen: streamTtsState.gen,
                                            opts: copyVoiceTtsOpts(opts, { gen: streamTtsState.gen }),
                                            prefetch: prefetchTonyTTS,
                                            speak: voiceStreamSpeak
                                        });
                                        streamTtsState = Object.assign({}, voiceStreamChunks.state, {
                                            active: true,
                                            earlyVoiceSpoken: true,
                                            spokeCount: (streamTtsState.spokeCount || 0) + voiceStreamChunks.spokeCount,
                                            sentencesSpokenCount: (streamTtsState.sentencesSpokenCount || 0) + (voiceStreamChunks.sentencesQueued || 0),
                                            spokenTtsTexts: streamTtsState.spokenTtsTexts || [],
                                            gen: streamTtsState.gen
                                        });
                                    }
                                } else {
                                    var ttsChunkResult = applyStreamingTtsChunks(daMostrare, streamTtsState, {
                                        gen: streamTtsState.gen,
                                        opts: opts,
                                        prefetch: prefetchTonyTTS,
                                        speak: speakWithTTS
                                    });
                                    streamTtsState = ttsChunkResult.state;
                                    streamTtsState.spokeCount = (streamTtsState.spokeCount || 0) + ttsChunkResult.spokeCount;
                                }
                            } catch (eChunk) {
                                console.warn('[Tony] onChunk stream/TTS:', eChunk);
                            }
                        }
                    })).then(onComplete).catch(onError).finally(onFinally);
                } else {
                    if (opts.fromVoice) {
                        tonyDebugLog('[Tony] Voice: tonyAsk avviato');
                    }
                    window.Tony.ask(textForTony, tonyAskOpts).then(onComplete).catch(onError).finally(onFinally);
                }
            };

            function tonyFinishLocalVoiceReply(replyText) {
                cancelTonyEarlyTyping();
                removeTyping();
                var out = String(replyText || '').trim();
                if (!out) return;
                appendMessage(out, 'tony');
                speakTextInSentenceChunks(out, {
                    opts: copyVoiceTtsOpts(opts),
                    prefetch: prefetchTonyTTS,
                    speak: speakWithTTS
                });
                saveTonyState();
                clearVoiceTurnGuard();
                _isSendingMessage = false;
                if (opts.fromVoice) {
                    isWaitingForTonyResponse = false;
                    if (isAutoMode) scheduleReopenMicIfIdle(120);
                }
                sendBtn.disabled = false;
                inputEl.disabled = false;
                var micUnlock = document.getElementById('tony-mic');
                if (micUnlock) micUnlock.disabled = false;
                if (TONY_QUEUE_ENABLED) {
                    try { chiudiTurnoCodaInvio(); } catch (eCodaLocale) { /* ignore */ }
                }
            }

            function tonyFinalizeSendToCf() {
            if (_tonyE2eMode && !window.__GFV_TONY_E2E_MOCK_CF) _tonyE2eCfCalled = true;
            scheduleVoiceTurnGuard();
            if (opts.fromVoice) {
                tonyDebugLog('[Tony] Voice: dispatch verso CF…');
            }
            // Se rilevato intento di apertura modulo, attendi che il modal sia nel DOM
            if (hasOpenModalIntent) {
                tonyDebugLog('[Tony Widget Sync] Intent apertura modulo rilevato, attendo che modal sia nel DOM (max 1000ms)');
                waitForModalAndGetContext(function(formCtx) {
                    tonyDebugLog('[Tony Widget Sync] Contesto estratto dopo attesa modal:', formCtx ? JSON.stringify(formCtx, null, 2) : '{}');
                    // FIX CODA ESECUZIONE: Garantisce che formCtx non sia null
                    sendRequestWithContext(formCtx || { fields: [] });
                });
            } else if (hasKeyword) {
                // Keyword (potatura, erpicatura, ecc.): verifica subito se modal già aperto, altrimenti breve poll (300ms)
                // Il modal si apre solo dopo la risposta di Tony, quindi evitiamo attese lunghe inutili
                var formCtxNow = getCurrentFormContext();
                if (formCtxNow && formCtxNow.fields && formCtxNow.fields.length > 0) {
                    tonyDebugLog('[Tony Widget Sync] Parola chiave: modal già aperto, invio contesto immediato');
                    sendRequestWithContext(formCtxNow);
                } else {
                    tonyDebugLog('[Tony Widget Sync] Parola chiave: breve attesa modal (max 300ms)');
                    waitForModalAndGetContext(function(formCtx) {
                        sendRequestWithContext(formCtx || { fields: [] });
                    }, 3);
                }
            } else {
                // Nessuna keyword: usa contesto immediato
                var formCtx = getCurrentFormContext();
                // FIX CODA ESECUZIONE: Garantisce che formCtx non sia null
                sendRequestWithContext(formCtx || { fields: [] });
            }
            }

            if (!opts.proactive && !opts._displayOnly && lavoriOreOggiChiesta) {
                _codaRispostaInArrivo = true;
                tryDashboardLavoriOreOggiReply(text, {
                    briefing: window.tonyGlobalBriefing || null
                }).then(function(localLavOre) {
                    if (localLavOre && localLavOre.handled && localLavOre.text) {
                        tonyFinishLocalVoiceReply(localLavOre.text);
                        return;
                    }
                    tonyFinalizeSendToCf();
                }).catch(function(eLavOre) {
                    console.warn('[Tony] Lavori e ore di oggi:', eLavOre);
                    tonyFinalizeSendToCf();
                });
                return;
            }
            if (!opts.proactive && !opts._displayOnly && isTonyAdvancedActive === true) {
                _codaRispostaInArrivo = true;
                import('./meteo-dashboard-quick-reply.js').then(function(meteoMod) {
                    var useMeteoQuick = shouldUseDashboardMeteoQuickReply({
                        isDashboard: !!(meteoMod.isTonyDashboardPagePath && meteoMod.isTonyDashboardPagePath()),
                        isMeteoQuestion: !!(meteoMod.isDashboardMeteoQuestion && meteoMod.isDashboardMeteoQuestion(text)),
                        tonyAdvancedActive: isTonyAdvancedActive
                    });
                    if (!useMeteoQuick) {
                        tonyFinalizeSendToCf();
                        return;
                    }
                    tonyDebugLog('[Tony] Meteo dashboard: risposta locale (cache client)');
                    return meteoMod.tryDashboardMeteoQuickReply(text, { tonyAdvancedActive: isTonyAdvancedActive }).then(function(localMeteo) {
                        if (localMeteo && localMeteo.handled && localMeteo.text) {
                            tonyFinishLocalVoiceReply(localMeteo.text);
                            return;
                        }
                        tonyFinalizeSendToCf();
                    });
                }).catch(function(eMeteoLocal) {
                    console.warn('[Tony] Meteo dashboard locale:', eMeteoLocal);
                    tonyFinalizeSendToCf();
                });
            } else {
                tonyFinalizeSendToCf();
            }
            } catch (eSendMsg) {
                console.error('[Tony] sendMessage errore sincrono:', eSendMsg);
                cancelTonyEarlyTyping();
                removeTyping();
                releaseVoiceTurnFromIntercept();
                _isSendingMessage = false;
                appendMessage('Errore durante l\'invio. Riprova.', 'error');
            }
        }

        if (uiApi && uiApi.setSendHandler) uiApi.setSendHandler(function() { sendMessage(); });
        /** Attende che finisca il turno CF così il messaggio proattivo non viene scartato da _isSendingMessage. */
        function tonySendProactiveWhenUnlocked(text, maxAttempts) {
            maxAttempts = typeof maxAttempts === 'number' ? maxAttempts : 24;
            var msg = String(text || '').trim();
            if (!msg) return;
            if (isAnyTonyFormSaveConfirmPending()) {
                tonyDebugLog('[Tony] Proattivo omesso: in attesa conferma salvataggio locale.');
                return;
            }
            var n = 0;
            function tick() {
                if (typeof sendMessage !== 'function') return;
                if (!_isSendingMessage) {
                    sendMessage(msg, { proactive: true });
                    return;
                }
                n++;
                if (n >= maxAttempts) {
                    console.warn('[Tony] Proattivo: timeout attesa invio libero, messaggio omesso:', msg.slice(0, 72));
                    return;
                }
                setTimeout(tick, 300);
            }
            tick();
        }
        window.__tonySendProactiveWhenUnlocked = tonySendProactiveWhenUnlocked;
        window.__tonyDisplayProactive = function(text, options) {
            options = options || {};
            var proactiveOpts = {
                proactive: true,
                _displayOnly: true,
                speak: options.speak !== false
            };
            if (options.openPanel === true) proactiveOpts.openPanel = true;
            if (options.dashboardBriefing === true) proactiveOpts.dashboardBriefing = true;
            if (options.proactiveOpenOffer) {
                window.__tonyProactiveOpenOffer = options.proactiveOpenOffer;
            }
            sendMessage(String(text || '').trim(), proactiveOpts);
        };
        /**
         * Saluto del percorso 7 giorni dopo setup da landing (una volta sola).
         * Niente pulsanti e niente «riprendi»: un tipo diverso da «saluto» non mostra nulla.
         * Solo locale: nessuna CF, nessun conteggio domanda giornaliera (come proactive `_displayOnly`).
         * Apre il pannello senza focus sull'input su schermi stretti / touch (niente tastiera addosso).
         * @param {{ tipo: 'saluto'|'riprendi', tenantId: string, stato: object, nome?: string, pinSede?: boolean }} args
         */
        window.__tonyLandingSalutoShow = function(args) {
            args = args || {};
            var tenantId = String(args.tenantId || '').trim();
            if (!tenantId || !messagesEl) return false;
            if (args.tipo !== 'saluto') return false;
            var stato = Object.assign({ salutoFatto: false, percorsoChiuso: false, passiVisti: {}, ultimoRiprendiGiorno: '' }, args.stato || {});
            stato.passiVisti = Object.assign({}, stato.passiVisti || {});
            var d = new Date();
            var oggi = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
            // Persistenza PRIMA della UI: nessuna ripetizione anche se il rendering fallisce.
            stato.salutoFatto = true;
            stato.ultimoRiprendiGiorno = oggi;
            salvaStatoPercorsoLocale(tenantId, stato);

            var built = costruisciMessaggioSaluto({ nome: args.nome || '', haPinSede: args.pinSede === true });
            var testo = built.testo;

            appendMessage(testo, 'tony');
            if (window.Tony && Array.isArray(window.Tony.chatHistory)) {
                window.Tony.chatHistory.push({ role: 'model', parts: [{ text: testo }] });
            }
            messagesEl.scrollTop = messagesEl.scrollHeight;

            var stretto = tonyIsCoarsePointerOrMobile() || (window.innerWidth && window.innerWidth <= 768);
            if (stretto) {
                // Apertura compatta: nessun focus sull'input (non far salire la tastiera).
                if (panel) panel.classList.add('is-open');
            } else {
                openTonyChatPanel();
            }
            try { if (typeof window.__tonyDocCaptureRefresh === 'function') window.__tonyDocCaptureRefresh(); } catch (eCapLs) { /* ignore */ }
            saveTonyState();
            return true;
        };
        /**
         * Pin sede arrivato DOPO il saluto: al massimo UNA riga locale («Ho messo il pin della sede…»).
         * @param {string} testo
         */
        window.__tonyLandingPinTardivoShow = function(testo) {
            if (window.__tonyLandingPinTardivoDetto) return false;
            testo = String(testo || '').trim();
            if (!testo || !messagesEl) return false;
            window.__tonyLandingPinTardivoDetto = true;
            appendMessage(testo, 'tony');
            if (window.Tony && Array.isArray(window.Tony.chatHistory)) {
                window.Tony.chatHistory.push({ role: 'model', parts: [{ text: testo }] });
            }
            saveTonyState();
            return true;
        };
        window.__tonyPromptLavoroSaveLocal = function() {
            promptTonyFormSaveLocal('lavoro-form', tonyFormSaveLocalDeps());
        };
        window.__tonyPromptPreventivoSaveLocal = function() {
            promptTonyFormSaveLocal('preventivo-form', tonyFormSaveLocalDeps());
        };
        window.__tonyPromptProdottoSaveLocal = function() {
            promptTonyFormSaveLocal('prodotto-form', tonyFormSaveLocalDeps());
        };
        window.__tonyPromptMovimentoSaveLocal = function() {
            promptTonyFormSaveLocal('movimento-form', tonyFormSaveLocalDeps());
        };
        window.__tonyPromptTerrenoSaveLocal = function() {
            promptTonyFormSaveLocal('terreno-form', tonyFormSaveLocalDeps());
        };
        window.__tonyTriggerAskForMissingFields = function(optionalMessage) {
            var defMsg = optionalMessage && String(optionalMessage).trim() ? String(optionalMessage).trim() : 'Form aperto con campi mancanti da compilare';
            tonySendProactiveWhenUnlocked(defMsg);
        };
        window.__tonyTriggerAskForSaveConfirmation = function() {
            if (isAnyTonyFormSaveConfirmPending()) return;
            var modalSave = document.getElementById('lavoro-modal');
            if (modalSave && modalSave.classList.contains('active')) {
                window.__tonyPromptLavoroSaveLocal();
                return;
            }
            if (document.getElementById('preventivo-form') && formReadyForTonySave('preventivo-form')) {
                window.__tonyPromptPreventivoSaveLocal();
                return;
            }
            var modalTerrenoSave = document.getElementById('terreno-modal');
            if (modalTerrenoSave && modalTerrenoSave.classList.contains('active') &&
                terrenoFormReadyForTonySave('terreno-form')) {
                window.__tonyPromptTerrenoSaveLocal();
                return;
            }
            var modalProdotto = document.getElementById('prodotto-modal');
            if (modalProdotto && modalProdotto.classList.contains('active') &&
                magazzinoFormReadyForTonySave('prodotto-form')) {
                window.__tonyPromptProdottoSaveLocal();
                return;
            }
            var modalMovimento = document.getElementById('movimento-modal');
            if (modalMovimento && modalMovimento.classList.contains('active') &&
                magazzinoFormReadyForTonySave('movimento-form')) {
                window.__tonyPromptMovimentoSaveLocal();
                return;
            }
            tonySendProactiveWhenUnlocked('Form completo, confermi salvataggio?');
        };
        inputEl.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
            }
        });

        var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        var voiceConfirmEl = document.getElementById('tony-voice-confirm');
        var voiceTranscriptEl = document.getElementById('tony-voice-transcript');
        var voiceCancelBtn = document.getElementById('tony-voice-cancel');
        var voiceOkBtn = document.getElementById('tony-voice-ok');
        var micBtn = document.getElementById('tony-mic');

        /**
         * Motore STT: Web Speech dove funziona; «registratore» (getUserMedia + MediaRecorder + CF
         * tonyTranscribeAudio) su iPhone/iPad (Safari e web app da Home: Web Speech muta o
         * dipende dalla dettatura di sistema). Stessa interfaccia SpeechRecognition.
         */
        var tonySttEngine = chooseSttEngine(window);
        window.__tonySttEngine = tonySttEngine;
        function tonyCreateSpeechRecognition() {
            if (tonySttEngine === 'recorder') {
                return createRecorderSpeechRecognition({
                    transcribe: function(payload) {
                        var svc = window.Tony || window.TonyService;
                        if (!svc || typeof svc.transcribeAudio !== 'function') {
                            return Promise.reject({ name: 'failed-precondition', message: 'Servizio Tony non pronto.' });
                        }
                        return svc.transcribeAudio(payload);
                    },
                    log: function(msg, detail) { logVoiceAuto('[recorder] ' + msg, detail); }
                });
            }
            if (SpeechRecognition) return new SpeechRecognition();
            return null;
        }

        var recognition = (micBtn && voiceConfirmEl) ? tonyCreateSpeechRecognition() : null;
        if (recognition) {
            console.log('[Tony] Motore STT:', tonySttEngine);
            window.recognition = recognition; // Esposto per debug
            recognition.continuous = false; // Resta false, onspeechend + delay gestiscono la pausa
            recognition.interimResults = true;
            recognition.maxAlternatives = 5;
            recognition.lang = 'it-IT';
            var VOICE_FATAL_ERRORS = { 'not-allowed': 1, 'service-not-allowed': 1, 'audio-capture': 1, 'language-not-supported': 1 };
            var voiceFatalErrorAt = 0;
            var voiceSessionBestFinal = '';
            var voiceSessionBestInterim = '';

            function scoreVoiceSegnaOraTranscript(t, confidence) {
                var s = String(t || '').trim();
                if (!s) return 0;
                var score = 0;
                try {
                    if (tonyIsCampoLikeWorkspaceForTony()) {
                        if (matchSegnaOraTimeRangeFromBlob(s)) return 100;
                        var norm = normalizeSegnaOraSttBlob(s);
                        if (matchSegnaOraTimeRangeFromBlob(norm)) return 95;
                        if (/\bdalle\b/i.test(s) && /\balle\s+\d{1,2}\b/i.test(s)) return 60;
                        var clockOnly = s.match(/\bdalle\s+(\d{1,2})[:.,](\d{2})\b/i);
                        if (clockOnly && !/\balle\s+\d{1,2}\b/i.test(s)) {
                            var now = new Date();
                            var ch = parseInt(clockOnly[1], 10);
                            var cmi = parseInt(clockOnly[2], 10);
                            if (ch === now.getHours() && Math.abs(cmi - now.getMinutes()) <= 3) return 3;
                        }
                        if (/\b(dalle|alle|iniziato|finito|inizio)\b/i.test(s)) score = 20;
                    }
                } catch (eSc) { /* ignore */ }
                // Lessico GFV / penalità spurî (allah, …) anche fuori da segna ore
                score += scoreItalianSttLexicon(s);
                score += Math.min(s.length, 15);
                if (typeof confidence === 'number' && Number.isFinite(confidence)) {
                    score += confidence * 10;
                }
                return score;
            }

            function collectVoiceResultAlternatives(res) {
                var alts = [];
                for (var ai = 0; ai < res.length; ai++) {
                    var alt = String(res[ai].transcript || '').trim();
                    if (!alt) continue;
                    var conf = typeof res[ai].confidence === 'number' ? res[ai].confidence : undefined;
                    alts.push({ text: alt, score: scoreVoiceSegnaOraTranscript(alt, conf), confidence: conf });
                }
                return alts;
            }

            function pickBestVoiceResultSegment(res) {
                var best = String(res[0].transcript || '').trim();
                var bestConf = typeof res[0].confidence === 'number' ? res[0].confidence : undefined;
                var bestScore = scoreVoiceSegnaOraTranscript(best, bestConf);
                for (var ai = 1; ai < res.length; ai++) {
                    var alt = String(res[ai].transcript || '').trim();
                    if (!alt) continue;
                    var conf = typeof res[ai].confidence === 'number' ? res[ai].confidence : undefined;
                    var sc = scoreVoiceSegnaOraTranscript(alt, conf);
                    if (sc > bestScore || (sc === bestScore && alt.length > best.length)) {
                        best = alt;
                        bestScore = sc;
                    }
                }
                return best;
            }

            function updateVoiceBestFinal(seg) {
                seg = String(seg || '').trim();
                if (!seg) return;
                var prev = voiceSessionBestFinal;
                if (!prev) {
                    voiceSessionBestFinal = seg;
                    return;
                }
                if (seg === prev || prev.indexOf(seg) >= 0) return;
                if (seg.indexOf(prev) === 0) {
                    voiceSessionBestFinal = seg;
                    return;
                }
                var prevScore = scoreVoiceSegnaOraTranscript(prev);
                var segScore = scoreVoiceSegnaOraTranscript(seg);
                if (segScore > prevScore || (segScore === prevScore && seg.length > prev.length)) {
                    voiceSessionBestFinal = seg;
                }
            }

            function updateVoiceBestInterim(interim) {
                var t = String(interim || '').trim();
                if (!t) return;
                var curScore = scoreVoiceSegnaOraTranscript(voiceSessionBestInterim);
                var newScore = scoreVoiceSegnaOraTranscript(t);
                if (newScore > curScore || (newScore === curScore && t.length > voiceSessionBestInterim.length)) {
                    voiceSessionBestInterim = t;
                }
            }

            function mergeVoiceInterimWithFinals(interim, finalsJoined) {
                var iNorm = String(interim || '').trim();
                var fNorm = String(finalsJoined || '').trim();
                if (!iNorm) return fNorm;
                if (!fNorm) return iNorm;
                var merged = (iNorm + ' ' + fNorm).replace(/\s+/g, ' ').trim();
                if (matchSegnaOraTimeRangeFromBlob(merged)) return merged;
                if (!matchSegnaOraTimeRangeFromBlob(fNorm) &&
                    /\b(dalle|alle|iniziato|finito|inizio)\b/i.test(iNorm) &&
                    !/\b(dalle|alle)\b/i.test(fNorm)) {
                    return merged;
                }
                return fNorm;
            }

            function rebuildVoicePendingText() {
                var best = voiceSessionBestFinal || '';
                if (voiceSessionBestInterim) {
                    best = mergeVoiceInterimWithFinals(voiceSessionBestInterim, best);
                }
                pendingVoiceText = best ? String(best).trim() : null;
                return pendingVoiceText;
            }

            recognition.onsoundstart = function() {
                clearVoiceAutoSendTimer();
                if (isAutoMode) resetAutoModeTimeout();
            };
            recognition.onresult = function(e) {
                if (tonyAudioPipelineActive() || isWaitingForTonyResponse || _isSendingMessage) return;
                if (isAutoMode) resetAutoModeTimeout();
                var latestInterim = '';
                for (var i = e.resultIndex; i < e.results.length; i++) {
                    var res = e.results[i];
                    if (res.isFinal) {
                        var seg = pickBestVoiceResultSegment(res);
                        var alts = collectVoiceResultAlternatives(res);
                        var now = new Date();
                        tonyDebugLog('[Tony] STT alternative:', alts, 'orologio browser:', now.getHours() + ':' + now.getMinutes(), 'scelto:', seg);
                        if (seg) {
                            updateVoiceBestFinal(seg);
                            rebuildVoicePendingText();
                            tonyDebugLog('[Tony] Ho sentito (finale):', pendingVoiceText);
                        }
                    } else {
                        latestInterim = res[0].transcript;
                    }
                }
                if (latestInterim) {
                    updateVoiceBestInterim(String(latestInterim).trim());
                }
                var displayTxt = rebuildVoicePendingText();
                if (displayTxt) {
                    displayTxt = finalizeVoiceUserTranscript(displayTxt);
                } else if (latestInterim) {
                    displayTxt = finalizeVoiceUserTranscript(String(latestInterim).trim());
                }
                if (displayTxt) {
                    voiceTranscriptEl.textContent = displayTxt;
                    if (!isAutoMode) {
                        voiceConfirmEl.style.display = 'flex';
                    }
                }
            };
            recognition.onerror = function(e) {
                var code = e && e.error ? String(e.error) : '';
                if (code === 'aborted' || code === 'no-speech') return;
                micBtn.classList.remove('tony-mic-transcribing');
                if (VOICE_FATAL_ERRORS[code]) {
                    // Permesso negato / mic assente: spegni il dialogo continuo, altrimenti il
                    // ciclo onend → riapertura ogni 350 ms ripete l'errore all'infinito.
                    var wasAuto = isAutoMode;
                    if (wasAuto) toggleAutoMode(false, 'mic-error');
                    if (Date.now() - voiceFatalErrorAt > 5000) {
                        voiceFatalErrorAt = Date.now();
                        appendMessage(tonyVoiceErrorMessage(code, e && e.message), 'error');
                    }
                    return;
                }
                var voiceErrMsg = e && e.message ? String(e.message) : '';
                if (/Per oggi Tony ha raggiunto/i.test(voiceErrMsg)) {
                    appendMessage(voiceErrMsg, 'error');
                } else {
                    appendMessage('Microfono: ' + (voiceErrMsg || code), 'error');
                }
            };
            recognition.onaudioend = function() {
                if (tonySttEngine === 'recorder' && isAutoMode) micBtn.classList.add('tony-mic-transcribing');
            };

            function tonyVoiceErrorMessage(code, detail) {
                if (code === 'not-allowed' || code === 'service-not-allowed') {
                    var base = 'Microfono: permesso negato.';
                    if (tonySttEngine === 'recorder' || isIosLikeDevice(navigator)) {
                        var iosHint = isStandaloneDisplayMode(window)
                            ? ' Su iPhone, nell\'app dalla schermata Home, il permesso microfono va ridato a ogni avvio.'
                            : ' Su iPhone: Impostazioni → Safari (o l\'app GFV) → Microfono → Consenti.';
                        return base + (isIosLikeDevice(navigator) ? iosHint : ' Consenti l\'accesso al microfono quando l\'app lo chiede.');
                    }
                    return base + ' Controlla i permessi del sito nel browser.';
                }
                if (code === 'audio-capture') return 'Microfono non disponibile: ' + (detail || 'nessun dispositivo di ingresso trovato.');
                return 'Microfono: ' + (detail || code);
            }

            function startListening() {
                if (!window.Tony || !window.Tony.isReady()) return;
                clearVoiceAutoSendTimer();
                pendingVoiceText = null;
                voiceSessionBestFinal = '';
                voiceSessionBestInterim = '';
                voiceConfirmEl.style.display = 'none';
                try {
                    recognition.start();
                    micBtn.classList.add('tony-mic-active');
                    if (isAutoMode) {
                        panel.classList.add('is-auto-mode');
                        micBtn.classList.add('is-auto-mode');
                        playMicTurnCue();
                    }
                } catch (err) { /* già in esecuzione */ }
            }
            function stopListening() {
                try { recognition.stop(); } catch (err) {}
                micBtn.classList.remove('tony-mic-active');
                if (!isAutoMode) {
                    micBtn.classList.remove('is-auto-mode');
                    panel.classList.remove('is-auto-mode');
                }
            }

            startListeningRef = startListening;
            stopListeningRef = stopListening;

            function scheduleAutoVoiceSend(reason) {
                if (!isAutoMode || tonyAudioPipelineActive() || isWaitingForTonyResponse || _isSendingMessage) return;
                clearVoiceAutoSendTimer();
                rebuildVoicePendingText();
                var hasFinalText = !!(pendingVoiceText && String(pendingVoiceText).trim());
                var delay = getVoiceSpeechEndCommitDelay(hasFinalText);
                voiceAutoSendTimer = setTimeout(function() {
                    voiceAutoSendTimer = null;
                    if (!isAutoMode || tonyAudioPipelineActive() || isWaitingForTonyResponse || _isSendingMessage) return;
                    stopListening();
                    var pendingRaw = pendingVoiceText ? String(pendingVoiceText).trim() : '';
                    var textToSend = pendingRaw ? finalizeVoiceUserTranscript(pendingRaw) : '';
                    pendingVoiceText = null;
                    if (textToSend) {
                        voiceLastSendAt = Date.now();
                        tonyDebugLog('[Tony] Invio testo vocale (' + (reason || 'auto') + '):', textToSend);
                        resetAutoModeTimeout();
                        sendMessage(textToSend, { fromVoice: true });
                    } else {
                        if (Date.now() - voiceLastSendAt < 700) return;
                        console.warn('[Tony] Auto-send senza testo (' + (reason || 'auto') + ') — ignorato.');
                        scheduleMicReopenInAutoMode(VOICE_MIC_REOPEN_DELAY_MS);
                    }
                }, delay);
            }

            recognition.onspeechend = function() {
                if (tonyAudioPipelineActive() || isWaitingForTonyResponse || _isSendingMessage) {
                    tonyDebugLog('[Tony] Speechend ignorato: Tony in risposta o TTS attivo.');
                    try { recognition.stop(); } catch (err) {}
                    clearVoiceAutoSendTimer();
                    pendingVoiceText = null;
                    return;
                }
                tonyDebugLog('[Tony] Fine rilevamento voce, attendo processamento...');
                rebuildVoicePendingText();
                scheduleAutoVoiceSend('speechend');
            };
            recognition.onspeechstart = function() {
                clearVoiceAutoSendTimer();
                /* Barge-in solo dal click sul microfono (evita eco TTS → troncamento in auto-mode). */
            };

            recognition.onend = function() {
                micBtn.classList.remove('tony-mic-transcribing');
                if (tonyAudioPipelineActive()) {
                    tonyDebugLog('[Tony] TTS in corso, microfono resta spento.');
                    return;
                }
                if (isWaitingForTonyResponse || _isSendingMessage) {
                    tonyDebugLog('[Tony] In attesa risposta Tony, microfono non riaccendo.');
                    return;
                }
                if (isAutoMode) {
                    if (Date.now() < voiceMicSuppressOnendUntil) return;
                    if (pendingVoiceText && String(pendingVoiceText).trim()) {
                        scheduleAutoVoiceSend('onend');
                        return;
                    }
                    tonyDebugLog('[Tony] Fine sessione naturale, riaccendo tra ' + VOICE_RECOGNITION_RESTART_MS + ' ms...');
                    scheduleMicReopenInAutoMode(VOICE_RECOGNITION_RESTART_MS);
                } else {
                    micBtn.classList.remove('tony-mic-active');
                }
            };

            var speakWithTTSCore = speakWithTTS;
            speakWithTTS = function(text, opts) {
                clearVoiceAutoSendTimer();
                clearVoiceMicReopenTimer();
                voiceMicSuppressOnendUntil = Date.now() + 1200;
                pendingVoiceText = null;
                voiceSessionBestFinal = '';
                voiceSessionBestInterim = '';
                if (typeof stopListeningRef === 'function') stopListeningRef();
                return speakWithTTSCore(text, opts);
            };

            micBtn.addEventListener('click', function() {
                try { if (typeof window.__tonyUnlockHtmlAudio === 'function') window.__tonyUnlockHtmlAudio(); } catch (eUnlockMic) {}
                if (tonyAudioPipelineActive()) {
                    if (clearTonyAudioPipeline) clearTonyAudioPipeline({ bump: true, reason: 'barge_in_mic' });
                    if (isAutoMode && startListeningRef) {
                        startListeningRef();
                        resetAutoModeTimeout();
                    }
                    return;
                }
                toggleAutoMode(!isAutoMode, isAutoMode ? 'user-mic' : undefined);
            });

            voiceCancelBtn.addEventListener('click', function() {
                pendingVoiceText = null;
                voiceConfirmEl.style.display = 'none';
            });
            voiceOkBtn.addEventListener('click', function() {
                if (pendingVoiceText) {
                    var t = finalizeVoiceUserTranscript(pendingVoiceText);
                    pendingVoiceText = null;
                    voiceConfirmEl.style.display = 'none';
                    sendMessage(t, { fromVoice: true });
                }
            });
        } else if (micBtn) {
            micBtn.style.display = 'none';
            console.log('[Tony] Nessun motore STT disponibile: microfono nascosto.');
        }

        var tonyConfirmOverlay = document.getElementById('tony-confirm-overlay');
        var tonyConfirmMessage = document.getElementById('tony-confirm-message');
        var tonyConfirmCancel = document.getElementById('tony-confirm-cancel');
        var tonyConfirmOk = document.getElementById('tony-confirm-ok');
        var tonyConfirmResolve = null;

        function tonyCloseConfirmDialog(ok) {
            if (tonyConfirmResolve) {
                tonyConfirmResolve(!!ok);
                tonyConfirmResolve = null;
            }
            if (tonyConfirmOverlay) tonyConfirmOverlay.style.display = 'none';
            window.__tonyConfirmDialogOpen = false;
        }
        tonyConfirmCancel.addEventListener('click', function() {
            tonyCloseConfirmDialog(false);
        });
        tonyConfirmOk.addEventListener('click', function() {
            tonyCloseConfirmDialog(true);
        });
        tonyConfirmOverlay.addEventListener('click', function(e) {
            if (e.target === tonyConfirmOverlay) tonyCloseConfirmDialog(false);
        });

        window.__tonyAcceptConfirmDialog = function() {
            tonyCloseConfirmDialog(true);
        };

        window.showTonyConfirmDialog = function(message) {
            return new Promise(function(resolve) {
                tonyConfirmResolve = resolve;
                tonyConfirmMessage.textContent = message;
                tonyConfirmOverlay.style.display = 'flex';
                window.__tonyConfirmDialogOpen = true;
            });
        };

        window.addEventListener('beforeunload', saveTonyState);
        window.addEventListener('tony-auth-user-changed', function () {
            clearTonyChatSessionStorage();
            clearTonyChatUi();
        });
        window.__tonyRestoreSession = restoreTonyState;
        installaCodaInvioTony();
    }

    var TONY_MODULI_STORAGE_KEY = 'tony_moduli_attivi';

    /**
     * Auto-discovery: recupera moduli_attivi da sessionStorage, window.userModules o window.tenantConfig/tenant.
     * Usato quando la pagina non ha chiamato syncTonyModules (es. prodotti-standalone, sottopagine moduli).
     * @returns {string[]|null} Array moduli o null se non trovato
     */
    /**
     * Moduli effettivi per Tony: pagati + prova attiva + bundle (mai `tenant.modules` grezzo).
     * Preferisce `__gfvModuliAttivi` (loader/bootstrap); altrimenti resolveEffectiveModules sul tenant.
     */
    function getEffectiveModuliAttiviForTony() {
        try {
            if (Array.isArray(window.__gfvModuliAttivi)) {
                return window.__gfvModuliAttivi.slice();
            }
        } catch (ePref) { /* ignore */ }
        try {
            var td = window.__gfvTenantData;
            if (td && typeof td === 'object') {
                if (typeof window.__gfvResolveEffectiveModules === 'function') {
                    var resolved = window.__gfvResolveEffectiveModules(td);
                    if (Array.isArray(resolved)) return resolved.slice();
                }
            }
        } catch (eRes) { /* ignore */ }
        return null;
    }

    function getModuliFromDiscovery() {
        try {
            var effective = getEffectiveModuliAttiviForTony();
            if (effective) return effective;
        } catch (e) {}
        try {
            var fromStorage = sessionStorage.getItem(TONY_MODULI_STORAGE_KEY);
            if (fromStorage) {
                var parsed = JSON.parse(fromStorage);
                if (Array.isArray(parsed)) return parsed.slice();
            }
        } catch (e) {}
        try {
            if (Array.isArray(window.userModules) && window.userModules.length > 0) return window.userModules;
        } catch (e) {}
        try {
            var tc = window.tenantConfig || window.tenant;
            var mods = tc && tc.moduli_attivi;
            if (Array.isArray(mods) && mods.length > 0) return mods;
        } catch (e) {}
        return null;
    }

    /**
     * Salva moduli in sessionStorage (persistenza tra navigazioni).
     */
    function saveModuliToStorage(arr) {
        try {
            if (Array.isArray(arr)) {
                sessionStorage.setItem(TONY_MODULI_STORAGE_KEY, JSON.stringify(arr));
            }
        } catch (e) {}
    }

    /**
     * Helper globale: sincronizza i moduli attivi con Tony. Richiamabile da qualsiasi pagina standalone
     * dopo il caricamento dati tenant. Se Tony non è ancora pronto, riprova automaticamente (fino a ~10s).
     * @param {string[]} modules - Array id moduli (es. ['frutteto','tony','vigneto'])
     * @param {{ retry?: boolean }} options - options.retry = false disabilita il retry
     */
    window.syncTonyModules = function(modules, options) {
        var arr = Array.isArray(modules) ? modules : [];
        tonyDebugLog('[Tony Sync] Ricevuti moduli:', arr.length ? arr : '(vuoto)');
        var doRetry = options && options.retry === false ? false : true;
        var maxRetries = 25;
        var attempt = 0;
        function apply() {
            if (typeof window.setTonyContext === 'function') {
                window.setTonyContext({ moduli_attivi: arr });
                saveModuliToStorage(arr);
                return true;
            }
            if (window.Tony && typeof window.Tony.setContext === 'function') {
                window.Tony.setContext('dashboard', { info_azienda: { moduli_attivi: arr }, moduli_attivi: arr });
                saveModuliToStorage(arr);
                try { window.dispatchEvent(new CustomEvent('tony-module-updated', { detail: { modules: arr } })); } catch (e) {}
                return true;
            }
            return false;
        }
        if (apply()) return;
        if (!doRetry) return;
        var t = setInterval(function() {
            attempt++;
            if (apply() || attempt >= maxRetries) clearInterval(t);
        }, 400);
    };

    async function initTonyWhenReady() {
        var maxWaitMs = 15000;
        var interval = 250;
        var maxAttempts = Math.max(40, Math.ceil(maxWaitMs / interval));
        if (typeof window !== 'undefined' && !window.__firebaseReady) {
            try {
                await new Promise(function(resolve, reject) {
                    var t = setTimeout(function() { resolve(); }, Math.min(12000, maxWaitMs));
                    function onReady() {
                        clearTimeout(t);
                        if (typeof window !== 'undefined') {
                            window.removeEventListener('gfv-firebase-ready', onReady);
                        }
                        resolve();
                    }
                    if (typeof window !== 'undefined') {
                        window.addEventListener('gfv-firebase-ready', onReady);
                        if (window.__firebaseReady) { onReady(); return; }
                    }
                });
            } catch (e) { /* continue to poll */ }
        }
        for (var i = 0; i < maxAttempts; i++) {
            try {
                var firebaseService = await import('../../services/firebase-service.js');
                var app = null;
                if (firebaseService.getAppInstanceIfReady) {
                    app = firebaseService.getAppInstanceIfReady();
                } else if (firebaseService.getAppInstance) {
                    try { app = firebaseService.getAppInstance(); } catch (e) { app = null; }
                }
                if (app) {
                    var Tony = (await import('../../services/tony-service.js')).Tony;
                    window.Tony = Tony;
                    Tony.speak = function(text) { if (typeof window.__tonySayGreeting === 'function') window.__tonySayGreeting(text); };
                    await Tony.init(app);
                    Tony.setContext('session', {
                        current_page: {
                            path: window.location.pathname,
                            title: document.title,
                            timestamp: new Date().toISOString()
                        }
                    });
                    var _tonyWidgetInitTime = Date.now();

    function normalizeTonyPlanClient(raw) {
        if (raw == null || raw === '') return null;
        var p = String(raw).trim().toLowerCase();
        if (p === 'free' || p === 'freemium') return 'free';
        if (p === 'starter' || p === 'professional' || p === 'enterprise') return 'base';
        return p === 'base' ? 'base' : 'base';
    }
                    function getTonyResolvedPlanId() {
                        try {
                            var fromGate = resolvePlanForWidgetGate();
                            var fromDash = null;
                            var d = Tony.context && Tony.context.dashboard;
                            if (d && (d.plan || d.piano)) fromDash = normalizeTonyPlanClient(d.plan || d.piano);
                            if (fromGate === 'base' || fromDash === 'base') return 'base';
                            if (fromGate === 'free' || fromDash === 'free') return 'free';
                            return fromGate || fromDash || null;
                        } catch (e) {}
                        return null;
                    }
                    function applyTonyFreemiumGate() {
                        var plan = getTonyResolvedPlanId();
                        var fabEl = document.getElementById('tony-fab');
                        var panelEl = document.getElementById('tony-panel');
                        if (isTonyBlockedForPlan(plan)) {
                            window.__tonyFreemiumBlocked = true;
                            if (fabEl) fabEl.style.display = 'none';
                            if (panelEl) panelEl.style.display = 'none';
                            try { if (typeof window.__tonyDocCaptureRefresh === 'function') window.__tonyDocCaptureRefresh(); } catch (eCapFree) {}
                            return;
                        }
                        window.__tonyFreemiumBlocked = false;
                        if (fabEl) fabEl.style.display = '';
                        if (panelEl && panelEl.classList.contains('open')) panelEl.style.display = '';
                        try { if (typeof window.__tonyDocCaptureRefresh === 'function') window.__tonyDocCaptureRefresh(); } catch (eCapBase) {}
                    }

                    window.setTonyContext = function(payload) {
                        if (!window.Tony || typeof window.Tony.setContext !== 'function') return;
                        var d = (window.Tony.context && window.Tony.context.dashboard) || {};
                        window.Tony.setContext('dashboard', Object.assign({}, d, payload));
                        try {
                            if (payload && payload.utente_corrente && Array.isArray(payload.utente_corrente.ruoli) && payload.utente_corrente.ruoli.length > 0) {
                                sessionStorage.setItem('gfv_tony_utente_ruoli', JSON.stringify(payload.utente_corrente.ruoli));
                            }
                        } catch (e) { /* ignore */ }
                        if (payload && (payload.plan != null || payload.piano != null)) {
                            window.__gfvSubscriptionPlanId = normalizeTonyPlanClient(payload.plan || payload.piano);
                            try {
                                applyTonyFreemiumGate();
                            } catch (ePl) {}
                        }
                        if (payload && payload.moduli_attivi) {
                            saveModuliToStorage(payload.moduli_attivi);
                            try { window.dispatchEvent(new CustomEvent('tony-module-updated', { detail: { modules: payload.moduli_attivi } })); } catch (err) {}
                        }
                        try { if (typeof window.__tonyDocCaptureRefresh === 'function') window.__tonyDocCaptureRefresh(); } catch (eCap) {}
                    };
                    // syncTonyModules è definito a livello script (sopra) per essere disponibile prima dell'init di Tony
                    // Recupera stato modulo Tony dal context o dal database
                    var lastStatusCheck = 0;
                    var STATUS_CHECK_THROTTLE_MS = 1000; // Throttle: max 1 chiamata al secondo
                    var _tonyProntoLogged = false;
                    
                    // Ultimo controllo forzato sui dati tenant forniti dal standalone-bootstrap (moduli_attivi + piano)
                    (function applyBootstrapTenantContext() {
                        try {
                            var td = window.__gfvTenantData;
                            if (td && window.Tony && typeof window.Tony.setContext === 'function') {
                                var pid = (td.plan || td.piano) ? normalizeTonyPlanClient(td.plan || td.piano) : null;
                                if (pid) {
                                    window.__gfvSubscriptionPlanId = pid;
                                    window.Tony.setContext('dashboard', { plan: pid, piano: pid });
                                    applyTonyFreemiumGate();
                                }
                            }
                            var moduliBoot = getEffectiveModuliAttiviForTony();
                            if (moduliBoot != null && window.Tony && typeof window.Tony.setContext === 'function') {
                                window.Tony.setContext('dashboard', { info_azienda: { moduli_attivi: moduliBoot }, moduli_attivi: moduliBoot });
                                saveModuliToStorage(moduliBoot);
                                if (typeof console !== 'undefined' && console.log) {
                                    tonyDebugLog('[Tony] Moduli impostati da bootstrap:', moduliBoot.length);
                                }
                            }
                            try { if (typeof window.__tonyDocCaptureRefresh === 'function') window.__tonyDocCaptureRefresh(); } catch (eCapBoot) {}
                        } catch (e) {}
                    })();
                    try { applyTonyFreemiumGate(); } catch (eGateInit) {}

                    var checkTonyModuleStatus = function(force) {
                        var now = Date.now();
                        if (!force && (now - lastStatusCheck) < STATUS_CHECK_THROTTLE_MS) {
                            return;
                        }
                        lastStatusCheck = now;
                        
                        try {
                            var context = Tony.context || {};
                            var dashModsRaw = context.dashboard ? context.dashboard.moduli_attivi : undefined;
                            var moduliAttivi;
                            if (Array.isArray(dashModsRaw)) {
                                moduliAttivi = dashModsRaw;
                            } else if (Array.isArray(context.info_azienda && context.info_azienda.moduli_attivi)) {
                                moduliAttivi = context.info_azienda.moduli_attivi;
                            } else if (Array.isArray(context.moduli_attivi)) {
                                moduliAttivi = context.moduli_attivi;
                            } else {
                                moduliAttivi = [];
                            }
                            // Solo se il tenant non ha ancora valorizzato dashboard.moduli_attivi: evita loop infinito quando la lista autoritativa è [] (zero moduli attivi).
                            if (!Array.isArray(dashModsRaw)) {
                                var discovered = getModuliFromDiscovery();
                                if (Array.isArray(discovered) && window.Tony && typeof window.Tony.setContext === 'function') {
                                    window.Tony.setContext('dashboard', { info_azienda: { moduli_attivi: discovered }, moduli_attivi: discovered });
                                    saveModuliToStorage(discovered);
                                    moduliAttivi = discovered;
                                    tonyDebugLog('[Tony] Moduli ripristinati da auto-discovery (tenant/bootstrap/storage):', moduliAttivi.length);
                                }
                            }
                            
                            var wasActive = isTonyAdvancedActive;
                            isTonyAdvancedActive =
                                Array.isArray(moduliAttivi) &&
                                moduliAttivi.some(function(m) { return String(m).toLowerCase() === 'tony'; });
                            
                            if (wasActive !== isTonyAdvancedActive || force) {
                                tonyDebugLog('[Tony] Stato modulo avanzato:', isTonyAdvancedActive ? 'ATTIVO' : 'NON ATTIVO', 'Moduli:', moduliAttivi);
                            }
                            try {
                                applyTonyFreemiumGate();
                            } catch (eFg) {}
                            try { if (typeof window.__tonyDocCaptureRefresh === 'function') window.__tonyDocCaptureRefresh(); } catch (eCapMod) {}
                            
                            var elapsedSinceInit = now - _tonyWidgetInitTime;
                            if (!Array.isArray(dashModsRaw) && elapsedSinceInit > 5000) {
                                // Non è un bug della dashboard: su pagine lente / senza modulo il contesto arriva dopo i 5s.
                                // Solo diagnostica (tonyDebugLog), niente rumore in console utente.
                                tonyDebugLog('[Tony] moduli_attivi non ancora nel contesto dashboard (pagina ancora in init o senza modulo).');
                            }
                        } catch (e) {
                            console.warn('[Tony] Errore recupero stato modulo:', e);
                            isTonyAdvancedActive = false;
                        }
                    };
                    
                    checkTonyModuleStatus(true);
                    try {
                        applyTonyFreemiumGate();
                    } catch (eInitFg) {}
                    window.__tonyCheckModuleStatus = checkTonyModuleStatus;
                    window.__tonyIsAdvancedActive = function() { return isTonyAdvancedActive; };
                    // Dopo il flag del modulo: un await qui (rotte) cede il turno al test E2E,
                    // che altrimenti inietta il preventivo mentre isTonyAdvancedActive è ancora false.
                    try {
                        var configUrl = (scriptBase ? new URL('../config/tony-routes.json', scriptBase).href : (window.location.pathname.replace(/\/[^/]*$/, '') + '/../config/tony-routes.json'));
                        var routesRes = await fetch(configUrl, { cache: 'no-store' });
                        if (routesRes.ok) {
                            var routesData = await routesRes.json();
                            window.__tonyAvailableRoutes = (routesData && routesData.routes) || [];
                            tonyDebugLog('[Tony] Rotte disponibili caricate:', window.__tonyAvailableRoutes.length);
                        }
                    } catch (e) {
                        window.__tonyAvailableRoutes = [];
                    }
                    
                    var statusCheckCount = 0;
                    var statusCheckInterval = setInterval(function() {
                        statusCheckCount++;
                        if (statusCheckCount <= 3) {
                            checkTonyModuleStatus();
                        } else {
                            clearInterval(statusCheckInterval);
                        }
                    }, 3000);
                    setTimeout(function() {
                        clearInterval(statusCheckInterval);
                    }, 10000);
                    
                    function logProntoIfNeeded() {
                        if (_tonyProntoLogged) return;
                        if (!window.Tony || typeof window.Tony.isReady !== 'function' || !window.Tony.isReady()) return;
                        if (typeof window.__tonyDisplayProactive !== 'function') return;
                        _tonyProntoLogged = true;
                        tonyDebugLog('[Tony] Pronto (widget standalone). Modulo avanzato:', isTonyAdvancedActive ? 'ATTIVO' : 'NON ATTIVO', 'build:', window.__TONY_CLIENT_BUILD || '?');
                        try {
                            window.dispatchEvent(new CustomEvent('tony-widget-ready'));
                        } catch (eReady) { /* ignore */ }
                    }
                    
window.addEventListener('tony-module-updated', function(e) {
                        var newModules = e.detail && e.detail.modules;
                        if (newModules && Array.isArray(newModules)) {
                            tonyDebugLog('[Tony] Evento aggiornamento modulo ricevuto:', newModules);
                            saveModuliToStorage(newModules);
                            if (window.Tony && window.Tony.setContext) {
                                window.Tony.setContext('dashboard', {
                                    info_azienda: { moduli_attivi: newModules },
                                    moduli_attivi: newModules
                                });
                            }
                            checkTonyModuleStatus(true);
                            logProntoIfNeeded();
                        }
                    });
                    window.addEventListener('gfv-abbonamento-stato', function() {
                        try { applyTonyFreemiumGate(); } catch (eAbb) {}
                    });
                    window.addEventListener('gfv-subscription-plan', function(ev) {
                        try {
                            var pid = ev.detail && ev.detail.planId != null ? ev.detail.planId : null;
                            if (pid == null) return;
                            window.__gfvSubscriptionPlanId = pid;
                            if (window.Tony && typeof window.Tony.setContext === 'function') {
                                var n = normalizeTonyPlanClient(pid);
                                window.Tony.setContext('dashboard', { plan: n, piano: n });
                            }
                            applyTonyFreemiumGate();
                            checkTonyModuleStatus(true);
                        } catch (e) {}
                    });

                    function applyTableDataToContext(data) {
                        if (!data || !window.Tony || typeof window.Tony.setContext !== 'function') return;
                        window.currentTableData = data;
                        var page = (window.Tony.context && window.Tony.context.page) || {};
                        window.Tony.setContext('page', Object.assign({}, page, {
                            tableDataSummary: data.summary || '',
                            currentTableData: data
                        }));
                    }
                    // Buffer globale: se table-data-ready è stato emesso prima che il listener fosse attivo, recupera i dati al bootstrap
                    if (typeof window !== 'undefined' && window.__tonyTableDataBuffer && (window.__tonyTableDataBuffer.summary != null || window.__tonyTableDataBuffer.items != null || window.__tonyTableDataBuffer.pageType != null)) {
                        applyTableDataToContext(window.__tonyTableDataBuffer);
                        window.__tonyTableDataBuffer = null;
                    }
                    window.addEventListener('table-data-ready', function(e) {
                        var data = (e.detail && e.detail.currentTableData) || (e.detail && e.detail.data && e.detail.data.currentTableData) || e.detail;
                        if (data && (data.summary != null || data.items != null || data.pageType != null)) applyTableDataToContext(data);
                    });
                    if (window.currentTableData && (window.currentTableData.summary != null || window.currentTableData.items != null)) {
                        applyTableDataToContext(window.currentTableData);
                    }

                    Tony.onAction(function(actionName, params) {
                        
                        if (actionName === 'APRI_PAGINA' || actionName === 'apri_modulo') {
                            if (!isTonyAdvancedActive) {
                                console.warn('[Tony] APRI_PAGINA bloccato: modulo Tony Avanzato non attivo');
                                appendMessage('Per aprire pagine con Tony attiva il modulo Tony Avanzato dalla pagina Abbonamento. Nel frattempo puoi usare il menu dell\'app.', 'tony');
                                return;
                            }
                            tonyDebugLog('[DEBUG CURSOR] onAction callback: Caso APRI_PAGINA');
                            var actualParams = params.params && typeof params.params === 'object' ? params.params : params;
                            var rawTarget = (actualParams.target || actualParams.modulo || '').toString().trim();
                            rawTarget = remapTonyApriPaginaTargetForFieldProfile(rawTarget);
                            
                            if (!rawTarget) {
                                console.warn('[DEBUG CURSOR] onAction callback: Target non trovato nei params');
                                console.warn('[Tony] Target non trovato. Params ricevuti:', params);
                                return;
                            }
                            
                            if (!isRawTonyApriPaginaAllowed(rawTarget)) {
                                console.warn('[Tony] onAction APRI_PAGINA bloccato per profilo campo:', rawTarget);
                                tonyNotifyFieldProfileBlocked('page', rawTarget);
                                return;
                            }
                            if (!isApriPaginaTargetAllowed(rawTarget, getModuliAttiviFromTonyContext())) {
                                console.warn('[Tony] onAction APRI_PAGINA bloccato: modulo non attivo', rawTarget);
                                tonyNotifyModuleInactive(rawTarget, appendMessage);
                                return;
                            }
                            if (!isApriPaginaTargetRoleAllowed(rawTarget, getTonyUtenteRuoliForGate())) {
                                console.warn('[Tony] onAction APRI_PAGINA bloccato: ruolo non consentito per hub trattamenti', rawTarget);
                                tonyNotifyHubTrattamentiRoleBlocked(appendMessage);
                                return;
                            }
                            
                            // Guardia: se siamo già sulla pagina terreni e il target è terreni, non navigare (filtra invece)
                            var isOnTerreniPage = (typeof window !== 'undefined' && (
                                (window.location.pathname || '').indexOf('terreni') >= 0 ||
                                (window.currentTableData && window.currentTableData.pageType === 'terreni')
                            ));
                            if (isOnTerreniPage && (rawTarget === 'terreni' || rawTarget === 'terreni-test-bootstrap')) {
                                tonyDebugLog('[Tony] Già sulla pagina terreni: ignoro APRI_PAGINA, eseguo FILTER_TABLE reset');
                                enqueueTonyCommand({ type: 'FILTER_TABLE', params: { filterType: 'reset', value: '' } }, { source: 'apri-pagina-guard' });
                                return;
                            }
                            // Guardia: se siamo già sulla pagina attivita e il target è attivita/diario, non navigare (filtra invece)
                            var isOnAttivitaPage = (typeof window !== 'undefined' && (
                                (window.location.pathname || '').indexOf('attivita') >= 0 ||
                                (window.currentTableData && window.currentTableData.pageType === 'attivita')
                            ));
                            if (isOnAttivitaPage && (rawTarget === 'attivita' || rawTarget === 'diario' || rawTarget === 'attivita-standalone')) {
                                tonyDebugLog('[Tony] Già sulla pagina attivita: ignoro APRI_PAGINA, eseguo FILTER_TABLE reset');
                                enqueueTonyCommand({ type: 'FILTER_TABLE', params: { filterType: 'reset', value: '' } }, { source: 'apri-pagina-guard' });
                                return;
                            }
                            if (tonyBlockApriSegnaturaIfOnFieldWorkspace(rawTarget, actualParams)) {
                                return;
                            }
                            if (tonyTryOpenFieldWorkspaceSlideForApriPagina(rawTarget)) {
                                return;
                            }

                            var url = getUrlForTarget(rawTarget);
                            if (!url) {
                                console.warn('[DEBUG CURSOR] onAction callback: Pagina non mappata');
                                console.warn('[Tony] Pagina non mappata per target:', rawTarget, 'Params:', params);
                                return;
                            }
                            var resolved = resolveTarget(rawTarget) || rawTarget;
                            if (resolved === 'meteo' && actualParams.fields && actualParams.fields.terrenoId) {
                                url += (url.indexOf('?') >= 0 ? '&' : '?') + 'terrenoId=' + encodeURIComponent(String(actualParams.fields.terrenoId));
                            }
                            var label = TONY_LABEL_MAP[resolved] || resolved;
                            var urlWithNotify = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'tnyNotify=' + encodeURIComponent(resolved);
                            if (actualParams.clienteId) {
                                urlWithNotify += '&clienteId=' + encodeURIComponent(String(actualParams.clienteId));
                            }
                            var runApriPaginaNavOn = function () {
                                _tonyCommandQueue.length = 0;
                                var pendingModal = actualParams._tonyPendingModal;
                                var pendingFields = actualParams._tonyPendingFields || actualParams.fields;
                                var rawT = (rawTarget || '').toLowerCase();
                                if (!pendingModal && pendingFields && typeof pendingFields === 'object' && Object.keys(pendingFields).length > 0) {
                                    if (rawT.indexOf('nuovo') >= 0 && rawT.indexOf('preventivo') >= 0) pendingModal = 'preventivo-form';
                                }
                                // Cross-page: CF / onComplete possono passare solo target senza _tonyPendingModal né fields → serve comunque modal per checkTonyPendingAfterNav.
                                if (!pendingModal && rawT.indexOf('nuovo') >= 0 && rawT.indexOf('preventivo') >= 0) {
                                    pendingModal = 'preventivo-form';
                                }
                                if (pendingModal && rawTarget) {
                                    try {
                                        var rawTNav = (rawTarget || '').toLowerCase();
                                        var isNuovoPrevNav = pendingModal === 'preventivo-form' || (rawTNav.indexOf('nuovo') >= 0 && rawTNav.indexOf('preventivo') >= 0);
                                        var userPromptForPending = isNuovoPrevNav ? tonyGetUserPromptForPendingNav() : '';
                                        sessionStorage.setItem('tony_pending_intent', JSON.stringify({
                                            target: rawTarget,
                                            modalId: pendingModal,
                                            fields: (pendingFields && typeof pendingFields === 'object') ? pendingFields : null,
                                            userPromptForPending: userPromptForPending || null
                                        }));
                                        tonyDebugLog('[Tony] tony_pending_intent salvato (APRI_PAGINA):', pendingModal, rawTarget);
                                    } catch (e) { console.warn('[Tony] Impossibile salvare pending intent:', e); }
                                }
                                window.location.hash = '#' + resolved;
                                try {
                                    window.dispatchEvent(new CustomEvent('tony-navigate', { detail: { target: resolved, hash: '#' + resolved, url: urlWithNotify } }));
                                } catch (e) {}
                                window.location.href = urlWithNotify;
                            };
                            if (tonyShouldSkipApriPaginaConfirm(rawTarget, actualParams)) {
                                runApriPaginaNavOn();
                            } else {
                                window.__tonyPendingApriPagina = { target: rawTarget, label: label };
                                window.showTonyConfirmDialog('Aprire la pagina "' + label + '"?').then(function(ok) {
                                    window.__tonyPendingApriPagina = null;
                                    window.__tonyConfirmDialogOpen = false;
                                    if (ok) runApriPaginaNavOn();
                                });
                            }
                            return;
                        }
                        
                        // SICUREZZA: per le altre azioni blocca se modulo non attivo
                        if (!isTonyAdvancedActive) {
                            console.warn('[Tony] Azione bloccata: modulo Tony Avanzato non attivo');
                            appendMessage('Questa funzionalità richiede il modulo Tony Avanzato. Attivalo dalla pagina Abbonamento per automatizzare operazioni.', 'tony');
                            return;
                        }
                        var command = { type: actionName };
                        if (params && typeof params === 'object') {
                            for (var k in params) if (params.hasOwnProperty(k)) command[k] = params[k];
                        }
                        var qOpts = { source: 'onAction-callback' };
                        // Su pagina Nuovo Preventivo il form è già nel DOM: niente attesa artificiale in coda (prima c'erano 400ms).
                        if (actionName === 'INJECT_FORM_DATA' && command.formId === 'preventivo-form' && document.getElementById('preventivo-form')) {
                            qOpts.delayMs = 0;
                        }
                        enqueueTonyCommand(command, qOpts);
                    });
                    
                    // Aggiorna stato modulo quando context dashboard viene settato (con debounce)
                    var setContextTimeout = null;
                    var originalSetContext = Tony.setContext;
                    if (originalSetContext) {
                        Tony.setContext = function(moduleName, data) {
                            originalSetContext.call(this, moduleName, data);
                            if (moduleName === 'dashboard' || moduleName === 'session') {
                                if (setContextTimeout) clearTimeout(setContextTimeout);
                                setContextTimeout = setTimeout(function() {
                                    checkTonyModuleStatus(true);
                                    logProntoIfNeeded();
                                }, 300);
                            }
                        };
                    }
                    
                    // Pronto: dopo init Tony + API proattiva widget (evento) o fallback
                    logProntoIfNeeded();
                    setTimeout(function() { logProntoIfNeeded(); }, 2500);
                    if (typeof window.__tonyRestoreSession === 'function') window.__tonyRestoreSession();
                    // Saluto landing (percorso 7 giorni): messaggio locale, zero CF, solo il primo «saluto». «riprendi» non si mostra.
                    (function scheduleTonyLandingSaluto() {
                        if (window.__tonyLandingSalutoScheduled) return;
                        window.__tonyLandingSalutoScheduled = true;
                        var tentativi = 0;
                        async function tentaSaluto() {
                            tentativi++;
                            try {
                                if (window.__tonyFreemiumBlocked) return;
                                var td = window.__gfvTenantData;
                                if (!td || typeof td !== 'object') {
                                    if (tentativi < 30) setTimeout(tentaSaluto, 500);
                                    return;
                                }
                                if (!td.tonyLandingSetupCompletatoIl) return;
                                if (getTonyFieldProfileFromContext()) return;
                                if (typeof window.__tonyLandingSalutoShow !== 'function') {
                                    if (tentativi < 30) setTimeout(tentaSaluto, 500);
                                    return;
                                }
                                var tenantId = td.id || td.tenantId || '';
                                if (!tenantId) {
                                    try {
                                        var tsMod = await import('../../services/tenant-service.js');
                                        tenantId = tsMod.getCurrentTenantId ? tsMod.getCurrentTenantId() : '';
                                    } catch (eTs) { tenantId = ''; }
                                }
                                if (!tenantId) return;
                                var stato = leggiStatoPercorsoLocale(tenantId);
                                var dec = decidiSalutoLanding({
                                    tonyLandingSetupCompletatoIl: td.tonyLandingSetupCompletatoIl,
                                    tonyGuidaOnboardingEndsAt: td.tonyGuidaOnboardingEndsAt,
                                    sedeCoordinate: td.sedeCoordinate || null,
                                    statoLocale: stato
                                });
                                if (dec.tipo !== 'saluto') return;
                                // G1: pin mancante → attende l'auto-pin (max ~3,5 s) prima di scegliere la frase.
                                var attesaPin = await attendiPinSedeAutoPin(
                                    function() { return window.__gfvTenantData; },
                                    function() { return window.__gfvSedeAutoPinPromise; }
                                );
                                td = window.__gfvTenantData || td;
                                var nomeSaluto = String(td.titolareNome || td.nomeTitolare || td.ownerName || '').trim().split(/\s+/)[0] || '';
                                var pinAlSaluto = haPinSede(td.sedeCoordinate);
                                window.__tonyLandingSalutoShow({
                                    tipo: dec.tipo,
                                    tenantId: tenantId,
                                    stato: stato,
                                    nome: nomeSaluto,
                                    pinSede: pinAlSaluto
                                });
                                // Pin arrivato dopo il saluto: al massimo una riga.
                                if (!pinAlSaluto && attesaPin.promessa) {
                                    attesaPin.promessa.then(function(esito) {
                                        var tdDopo = window.__gfvTenantData || {};
                                        if (!haPinSede(tdDopo.sedeCoordinate)) return;
                                        window.__tonyLandingPinTardivoShow(
                                            costruisciMessaggioPinTardivo(esito && esito.mode)
                                        );
                                    }).catch(function() { /* ignore */ });
                                }
                            } catch (eLs) {
                                console.warn('[Tony] saluto landing non mostrato:', eLs);
                            }
                        }
                        // Saluto locale: subito (niente attesa fissa 1200 ms); le guide restano in background.
                        if (typeof performance !== 'undefined' && performance.mark) {
                            try { performance.mark('tony-saluto-tentato'); } catch (eMark) { /* ignore */ }
                        }
                        tentaSaluto();
                    })();
                    (function checkTnyNotifyGreeting() {
                        var tny = null;
                        try {
                            tny = sessionStorage.getItem('gfv_tny_notify_saluto');
                            if (tny) sessionStorage.removeItem('gfv_tny_notify_saluto');
                        } catch (eSs) { /* ignore */ }
                        if (!tny) {
                            var params = new URLSearchParams(window.location.search);
                            tny = params.get('tnyNotify');
                        }
                        if (!tny) return;
                        var params = new URLSearchParams(window.location.search);
                        var label = TONY_LABEL_MAP[tny] || (tny.charAt(0).toUpperCase() + tny.slice(1).replace(/-/g, ' '));
                        var search = (window.location.search || '').replace(/([?&])tnyNotify=[^&]+&?|&tnyNotify=[^&]+/, '$1').replace(/[?&]$/, '') || '';
                        if (search === '?') search = '';
                        var urlClean = window.location.pathname + search;
                        try { history.replaceState(null, '', urlClean || window.location.pathname); } catch (e) {}
                        setTimeout(function() {
                            if (typeof window.__tonySayGreeting === 'function') {
                                window.__tonySayGreeting('Eccoci nella sezione ' + label + '!');
                            }
                        }, 800);
                    })();

                    (function checkTonyPendingAfterNav() {
                        try {
                            if (window.__tonyFreemiumBlocked) {
                                try { sessionStorage.removeItem('tony_pending_intent'); } catch (eR) {}
                                return;
                            }
                            var raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('tony_pending_intent') : null;
                            if (!raw) return;
                            var intent = null;
                            try { intent = JSON.parse(raw); } catch (e) { return; }
                            if (!intent || !intent.modalId || !intent.target) return;
                            var modPending =
                                (window.Tony && window.Tony.context && window.Tony.context.dashboard && window.Tony.context.dashboard.moduli_attivi) ||
                                window.__gfvModuliAttivi ||
                                [];
                            if (
                                !Array.isArray(modPending) ||
                                !modPending.some(function(m) { return String(m).toLowerCase() === 'tony'; })
                            ) {
                                try { sessionStorage.removeItem('tony_pending_intent'); } catch (eRm) {}
                                return;
                            }
                            var path = (window.location.pathname || '').toLowerCase();
                            var targetSlug = (intent.target || '').replace(/\s+/g, '-').toLowerCase();
                            var pendingPreventivo = intent.modalId === 'preventivo-form';
                            var onNuovoPreventivoPath =
                                path.indexOf('nuovo-preventivo') >= 0 ||
                                path.indexOf('nuovo_preventivo') >= 0 ||
                                path.indexOf('preventivo-standalone') >= 0;
                            var preventivoFormPresent = !!document.getElementById('preventivo-form');
                            if (pendingPreventivo) {
                                var pathOk = !targetSlug || path.indexOf(targetSlug) >= 0 || onNuovoPreventivoPath;
                                if (!pathOk && !preventivoFormPresent) return;
                            } else {
                                var _pendingQh = intent.modalId === 'quick-hours-form';
                                var _onFieldWsPath = path.indexOf('field-workspace') >= 0;
                                if (!(_pendingQh && _onFieldWsPath) && (!targetSlug || path.indexOf(targetSlug) < 0)) return;
                            }
                            sessionStorage.removeItem('tony_pending_intent');
                            var modalId = intent.modalId;
                            var fields = (intent.fields && typeof intent.fields === 'object') ? intent.fields : null;
                            function openAndInject() {
                                if (modalId === 'attivita-modal' && typeof window.openAttivitaModal === 'function') {
                                    window.openAttivitaModal().catch(function(e) { console.warn('[Tony] openAttivitaModal fallito:', e); });
                                    var jq = (typeof window.$ === 'function' && window.$.fn && window.$.fn.modal) ? window.$ : null;
                                    if (jq) { jq('#' + modalId).modal('show'); } else { var el = document.getElementById(modalId); if (el) el.classList.add('active'); }
                                    if (fields && Object.keys(fields).length > 0 && window.TonyFormInjector) {
                                        enqueueTonyCommand({ type: 'INJECT_FORM_DATA', formId: 'attivita-form', formData: fields }, { source: 'pending-after-nav', delayMs: 1800 });
                                    }
                                } else if (modalId === 'lavoro-modal' && typeof window.openCreaModal === 'function') {
                                    window.openCreaModal();
                                    var jq = (typeof window.$ === 'function' && window.$.fn && window.$.fn.modal) ? window.$ : null;
                                    if (jq) { jq('#' + modalId).modal('show'); } else { var el = document.getElementById(modalId); if (el) el.classList.add('active'); }
                                    var localLavoroText = null;
                                    try {
                                        var rawLl = sessionStorage.getItem('tony_pending_lavoro_local_intent');
                                        if (rawLl) {
                                            var parsedLl = JSON.parse(rawLl);
                                            localLavoroText = parsedLl && parsedLl.text ? String(parsedLl.text).trim() : null;
                                            sessionStorage.removeItem('tony_pending_lavoro_local_intent');
                                        }
                                    } catch (eLl) {}
                                    if (localLavoroText && window.TonyFormInjector) {
                                        window.__tonyLavoroCreationFlow = true;
                                        if (typeof window.TonyFormInjector.resetLavoroInterviewSessionState === 'function') {
                                            window.TonyFormInjector.resetLavoroInterviewSessionState();
                                        }
                                        setTimeout(function() {
                                            var wReady = window.TonyFormInjector.waitForLavoriFormDataReady
                                                ? window.TonyFormInjector.waitForLavoriFormDataReady(8000)
                                                : Promise.resolve(true);
                                            var wMan = window.TonyFormInjector.waitForLavoriManodoperaReady
                                                ? window.TonyFormInjector.waitForLavoriManodoperaReady(6000)
                                                : Promise.resolve(true);
                                            Promise.all([wReady, wMan]).then(function() {
                                                if (window.TonyFormInjector.applyLavoroInterviewFromUserReply) {
                                                    return window.TonyFormInjector.applyLavoroInterviewFromUserReply(localLavoroText);
                                                }
                                                return null;
                                            }).then(function(resLl) {
                                                var msgLl = (resLl && resLl.message) || '';
                                                if (!msgLl && window.TonyFormInjector.promptLavoroInterviewMissing) {
                                                    return window.TonyFormInjector.promptLavoroInterviewMissing().then(function(locLl) {
                                                        return locLl && locLl.message ? locLl.message : '';
                                                    });
                                                }
                                                return msgLl;
                                            }).then(function(msgOut) {
                                                if (msgOut && typeof appendMessage === 'function') {
                                                    appendMessage(msgOut, 'tony');
                                                    if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(msgOut);
                                                }
                                            }).catch(function(errLl) {
                                                console.warn('[Tony] pending lavoro local intent:', errLl);
                                            });
                                        }, 500);
                                    } else if (fields && Object.keys(fields).length > 0 && window.TonyFormInjector) {
                                        enqueueTonyCommand({ type: 'INJECT_FORM_DATA', formId: 'lavoro-form', formData: fields }, { source: 'pending-after-nav', delayMs: 350 });
                                    }
                                } else if (modalId === 'preventivo-form') {
                                    if (fields && Object.keys(fields).length > 0 && window.TonyFormInjector) {
                                        enqueueTonyCommand({ type: 'INJECT_FORM_DATA', formId: 'preventivo-form', formData: fields }, { source: 'pending-after-nav', delayMs: 2200 });
                                    }
                                    var userPromptNav = (intent.userPromptForPending && String(intent.userPromptForPending).trim()) ? String(intent.userPromptForPending).trim() : '';
                                    if (!userPromptNav) userPromptNav = tonyGetLastUserMessage();
                                    if (!userPromptNav) {
                                        userPromptNav = tonyGetUserPromptForPendingNav();
                                    }
                                    var hadPendingFieldsInject = fields && typeof fields === 'object' && Object.keys(fields).length > 0;
                                    if (userPromptNav && window.Tony && typeof window.Tony.ask === 'function') {
                                        var enrichDelayMs = hadPendingFieldsInject ? 14000 : 4000;
                                        setTimeout(function() {
                                            if (window.__tonyPreventivoPostNavEnrichDone) return;
                                            var formPrev = document.getElementById('preventivo-form');
                                            if (!formPrev) return;
                                            if (hadPendingFieldsInject) {
                                                var ctxNav = typeof window.__tonyGetCurrentFormContext === 'function' ? window.__tonyGetCurrentFormContext() : null;
                                                var reqNav = (ctxNav && ctxNav.requiredEmpty) ? ctxNav.requiredEmpty : [];
                                                if (reqNav.length === 0) return;
                                                if (reqNav.length === 1 && reqNav[0] === 'data-prevista') return;
                                                if (reqNav.indexOf('cliente-id') < 0 && reqNav.length < 4) return;
                                                if (ctxNav && Array.isArray(ctxNav.fields)) {
                                                    var hasTerrenoNav = ctxNav.fields.some(function(f) {
                                                        return f.id === 'terreno-id' && f.value != null && String(f.value).trim() !== '';
                                                    });
                                                    var hasTipoNav = ctxNav.fields.some(function(f) {
                                                        return f.id === 'tipo-lavoro' && f.value != null && String(f.value).trim() !== '';
                                                    });
                                                    if (hasTerrenoNav && hasTipoNav) return;
                                                }
                                            }
                                            window.__tonyPreventivoPostNavEnrichDone = true;
                                            var enrichSuffix = '\n\n[Contesto: pagina Nuovo Preventivo già aperta nel browser. Rispondi con un solo comando JSON INJECT_FORM_DATA con formId "preventivo-form" e formData completo (cliente-id, tipo-lavoro, terreno-id se noto, colture, data-prevista, ecc.) dedotto dal messaggio.]';
                                            tonyDebugLog('[Tony] Post-nav: richiesta completamento preventivo a Tony (skipUserHistory), delay era', enrichDelayMs + 'ms');
                                            window.Tony.ask(userPromptNav + enrichSuffix, { skipUserHistory: true }).catch(function(err) {
                                                console.warn('[Tony] ask post-nav preventivo:', err);
                                            });
                                        }, enrichDelayMs);
                                    }
                                } else if (modalId === 'prodotto-modal') {
                                    var btnPendP = document.getElementById('btn-nuovo-prodotto');
                                    if (btnPendP) btnPendP.click();
                                    else { var elPendP = document.getElementById('prodotto-modal'); if (elPendP) elPendP.classList.add('active'); }
                                    if (fields && Object.keys(fields).length > 0) {
                                        window.__tonyProdottoPendingDraft = Object.assign({}, fields);
                                        try { sessionStorage.removeItem('tony_pending_prodotto_local_intent'); } catch (ePp) {}
                                    }
                                    if (fields && Object.keys(fields).length > 0 && window.TonyFormInjector) {
                                        enqueueTonyCommand({ type: 'INJECT_FORM_DATA', formId: 'prodotto-form', formData: fields }, { source: 'pending-after-nav', delayMs: 1200 });
                                    }
                                } else if (modalId === 'movimento-modal') {
                                    var btnPendM = document.getElementById('btn-nuovo-movimento');
                                    if (btnPendM) btnPendM.click();
                                    else { var elPendM = document.getElementById('movimento-modal'); if (elPendM) elPendM.classList.add('active'); }
                                    if (fields && Object.keys(fields).length > 0) {
                                        window.__tonyMovimentoPendingDraft = Object.assign({}, fields);
                                        try { sessionStorage.removeItem('tony_pending_movimento_local_intent'); } catch (ePm) {}
                                    }
                                    if (fields && Object.keys(fields).length > 0 && window.TonyFormInjector) {
                                        enqueueTonyCommand({ type: 'INJECT_FORM_DATA', formId: 'movimento-form', formData: fields }, { source: 'pending-after-nav', delayMs: 1200 });
                                    }
                                } else if (modalId === 'terreno-modal' && typeof window.openTerrenoModal === 'function') {
                                    window.openTerrenoModal(null).catch(function (e) { console.warn('[Tony] openTerrenoModal fallito:', e); });
                                    var jqTer = (typeof window.$ === 'function' && window.$.fn && window.$.fn.modal) ? window.$ : null;
                                    if (jqTer) { jqTer('#' + modalId).modal('show'); } else { var elTer = document.getElementById(modalId); if (elTer) elTer.classList.add('active'); }
                                    if (fields && Object.keys(fields).length > 0 && window.TonyFormInjector) {
                                        enqueueTonyCommand({ type: 'INJECT_FORM_DATA', formId: 'terreno-form', formData: fields }, { source: 'pending-after-nav', delayMs: 1500 });
                                    } else if (!fields || !Object.keys(fields).length) {
                                        setTimeout(function () { tonyScheduleTerrenoProactiveAfterInject(); }, POST_INJECT_CHECK_DELAY_MS + 200);
                                    }
                                } else if (modalId === 'quick-hours-form' && window.TonyFormInjector && typeof window.TonyFormInjector.injectFieldWorkspaceQuickHoursForm === 'function') {
                                    var _qhTwPend = tonyResolveQuickHoursWindow();
                                    var _pendQhFields = (fields && typeof fields === 'object') ? tonySanitizeCfWorkspaceOraFormData(Object.assign({}, fields)) : {};
                                    _pendQhFields = tonyResolveOraLavoroForQuickHours(_pendQhFields, tonyBuildSegnaOraUserBlobLastNUserTurns(6));
                                    Promise.resolve(window.TonyFormInjector.injectFieldWorkspaceQuickHoursForm(_pendQhFields, window.Tony && window.Tony.context, _qhTwPend ? { targetWindow: _qhTwPend } : {})).catch(function (eQh) {
                                        console.warn('[Tony] injectFieldWorkspaceQuickHoursForm post-nav:', eQh);
                                    });
                                } else if (modalId === 'ora-modal' && typeof window.openSegnaOraModal === 'function') {
                                    var fieldsOra = (fields && typeof fields === 'object') ? tonyResolveOraLavoroForQuickHours(Object.assign({}, fields), tonyBuildSegnaOraUserBlobLastNUserTurns(6)) : {};
                                    var idOraNav = fieldsOra && fieldsOra['ora-lavoro'] ? String(fieldsOra['ora-lavoro']) : '';
                                    if (!idOraNav) {
                                        tonyDebugLog('[Tony] pending ora-modal: lavoro non univoco, non apro.');
                                        if (typeof appendMessage === 'function') {
                                            var decNavOra = tonyDecidiLavoroSegnaOre(tonyBuildSegnaOraUserBlobLastNUserTurns(6));
                                            appendMessage(decNavOra.domanda || 'Su quale lavoro segno le ore?', 'tony');
                                        }
                                    } else {
                                    try { window.__tonySegnaOreModalApertoDaTony = true; } catch (eFlagN) { /* ignore */ }
                                    Promise.resolve(window.openSegnaOraModal(idOraNav)).then(function () {
                                        if (fieldsOra && Object.keys(fieldsOra).length > 0 && window.TonyFormInjector) {
                                            enqueueTonyCommand({ type: 'INJECT_FORM_DATA', formId: 'ora-form', formData: fieldsOra }, { source: 'pending-after-nav-ora', delayMs: 1600 });
                                        }
                                    }).catch(function (eOra) {
                                        console.warn('[Tony] openSegnaOraModal post-nav:', eOra);
                                    });
                                    }
                                } else {
                                    var mEl = document.getElementById(modalId);
                                    if (mEl) {
                                        var jq = (typeof window.$ === 'function' && window.$.fn && window.$.fn.modal) ? window.$ : null;
                                        if (jq) { jq('#' + modalId).modal('show'); } else { mEl.classList.add('active'); }
                                        if (fields && Object.keys(fields).length > 0) {
                                            Object.keys(fields).forEach(function(fk, i) {
                                                if (fields[fk] != null && fields[fk] !== '') {
                                                    enqueueTonyCommand({ type: 'SET_FIELD', field: fk, value: String(fields[fk]) }, { source: 'pending-after-nav', delayMs: 1200 + (i * 250) });
                                                }
                                            });
                                        }
                                    }
                                }
                            }
                            var waitElId = (modalId === 'preventivo-form') ? 'preventivo-form' : modalId;
                            if (document.getElementById(waitElId)) {
                                setTimeout(openAndInject, 400);
                            } else {
                                var attempts = 0;
                                var iv = setInterval(function() {
                                    attempts++;
                                    if (document.getElementById(waitElId)) { clearInterval(iv); setTimeout(openAndInject, 400); } else if (attempts >= 35) { clearInterval(iv); }
                                }, 200);
                            }
                        } catch (e) { console.warn('[Tony] checkTonyPendingAfterNav:', e); }
                    })();

                    return;
                }
            } catch (e) {
                if (i === maxAttempts - 1) console.warn('[Tony] Init non disponibile (Firebase non pronto o assente).', e);
            }
            await new Promise(function(r) { setTimeout(r, interval); });
        }
    }    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function() { initTonyWhenReady(); });
    } else {
        initTonyWhenReady();
    }
})();

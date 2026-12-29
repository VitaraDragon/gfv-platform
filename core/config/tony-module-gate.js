/**
 * Gate moduli tenant per Tony (client). Mirror di functions/tony-module-gate.js.
 * @module core/config/tony-module-gate
 */

const MODULE_LABELS = {
  magazzino: 'Prodotti e Magazzino',
  contoTerzi: 'Conto Terzi',
  vendemmiaMeccanica: 'Vendemmia Meccanica',
  parcoMacchine: 'Parco Macchine',
  manodopera: 'Manodopera',
  vigneto: 'Vigneto',
  frutteto: 'Frutteto',
  seminativo: 'Seminativo',
  orticole: 'Orticole',
  report: 'Report',
  meteo: 'Meteo',
  trattamenti: 'Trattamenti'
};

const TARGET_REQUIRES_MODULE = {
  'conto terzi': 'contoTerzi',
  contoterzi: 'contoTerzi',
  clienti: 'contoTerzi',
  preventivi: 'contoTerzi',
  tariffe: 'contoTerzi',
  'terreni clienti': 'contoTerzi',
  'mappa clienti': 'contoTerzi',
  'nuovo preventivo': 'contoTerzi',
  'accetta preventivo': 'contoTerzi',
  'vendemmia meccanica': 'vendemmiaMeccanica',
  vendemmiameccanica: 'vendemmiaMeccanica',
  'vendemmia meccanizzata': 'vendemmiaMeccanica',
  magazzino: 'magazzino',
  scorte: 'magazzino',
  carburante: 'magazzino',
  'hub carburante': 'magazzino',
  'home carburante': 'magazzino',
  gasolio: 'magazzino',
  prodotti: 'magazzino',
  'anagrafica prodotti': 'magazzino',
  movimenti: 'magazzino',
  'movimenti magazzino': 'magazzino',
  'tracciabilità consumi': 'magazzino',
  'tracciabilita consumi': 'magazzino',
  'consumi magazzino': 'magazzino',
  macchine: 'parcoMacchine',
  parcoMacchine: 'parcoMacchine',
  'parco macchine': 'parcoMacchine',
  trattori: 'parcoMacchine',
  mezzi: 'parcoMacchine',
  scadenze: 'parcoMacchine',
  guasti: 'parcoMacchine',
  'gestione guasti': 'parcoMacchine',
  'elenco guasti': 'parcoMacchine',
  'segnalazione guasti': 'parcoMacchine',
  'segnala guasto': 'parcoMacchine',
  'segnalazione guasto': 'parcoMacchine',
  lavori: 'manodopera',
  'gestione lavori': 'manodopera',
  'segnatura ore': 'manodopera',
  'workspace campo': 'manodopera',
  comunicazioni: 'manodopera',
  'comunicazioni squadra': 'manodopera',
  'comunicazioni caposquadra': 'manodopera',
  manodopera: 'manodopera',
  'impegni giornalieri': 'manodopera',
  'impegni giorno': 'manodopera',
  vigneto: 'vigneto',
  frutteto: 'frutteto',
  seminativo: 'seminativo',
  seminativi: 'seminativo',
  'piano colturale': 'seminativo',
  'semina seminativo': 'seminativo',
  'lavorazioni seminativo': 'seminativo',
  'trattamenti seminativo': 'seminativo',
  'concimazioni seminativo': 'seminativo',
  'concimazione seminativo': 'seminativo',
  'raccolta seminativo': 'seminativo',
  'statistiche seminativo': 'seminativo',
  'seminativo statistiche': 'seminativo',
  orticole: 'orticole',
  'orticole anagrafica': 'orticole',
  'campagne orticole': 'orticole',
  'semina orticole': 'orticole',
  'trapianto orticole': 'orticole',
  'lavorazioni orticole': 'orticole',
  'irrigazione orticole': 'orticole',
  'trattamenti orticole': 'orticole',
  'concimazioni orticole': 'orticole',
  'concimazione orticole': 'orticole',
  'raccolta orticole': 'orticole',
  'statistiche orticole': 'orticole',
  'orticole statistiche': 'orticole',
  report: 'report',
  'report terreni': 'report',
  'report vigneto': 'report',
  'vm home': 'vendemmiaMeccanica',
  'piano stagione': 'vendemmiaMeccanica',
  'piano stagione vm': 'vendemmiaMeccanica',
  calcolatore: 'vendemmiaMeccanica',
  'calcolatore vendemmia meccanica': 'vendemmiaMeccanica',
  'calcolatore vendemmia': 'vendemmiaMeccanica',
  'calcoli salvati': 'vendemmiaMeccanica',
  'tariffe vm': 'vendemmiaMeccanica',
  'bilancio vm': 'vendemmiaMeccanica',
  meteo: 'meteo',
  trattamenti: 'trattamenti',
  'registro trattamenti': 'trattamenti',
  'hub trattamenti': 'trattamenti',
  'home trattamenti': 'trattamenti'
};

function normalizeTargetKey(raw) {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[àáâãä]/g, 'a')
    .replace(/[èéêë]/g, 'e')
    .replace(/[ìíîï]/g, 'i')
    .replace(/[òóôõö]/g, 'o')
    .replace(/[ùúûü]/g, 'u');
}

export function hasActiveModule(moduliAttivi, moduleId) {
  if (!moduleId) return true;
  var list = Array.isArray(moduliAttivi) ? moduliAttivi : [];
  var want = String(moduleId).toLowerCase();
  return list.some(function(m) { return String(m).toLowerCase() === want; });
}

export function getModuliAttiviFromTonyContext() {
  try {
    if (typeof window !== 'undefined' && Array.isArray(window.__gfvModuliAttiviE2eOverride)) {
      return window.__gfvModuliAttiviE2eOverride;
    }
    var ctx = window.Tony && window.Tony.context;
    if (!ctx) {
      if (window.__gfvTenantData && Array.isArray(window.__gfvTenantData.modules)) {
        return window.__gfvTenantData.modules;
      }
      return [];
    }
    if (ctx.dashboard && Array.isArray(ctx.dashboard.moduli_attivi)) return ctx.dashboard.moduli_attivi;
    if (ctx.info_azienda && Array.isArray(ctx.info_azienda.moduli_attivi)) return ctx.info_azienda.moduli_attivi;
    if (Array.isArray(ctx.moduli_attivi)) return ctx.moduli_attivi;
    if (window.__gfvTenantData && Array.isArray(window.__gfvTenantData.modules)) return window.__gfvTenantData.modules;
  } catch (e) { /* ignore */ }
  return [];
}

export function moduleLabel(moduleId) {
  return MODULE_LABELS[moduleId] || moduleId || 'modulo';
}

export function moduleInactiveMessage(moduleIds) {
  var ids = Array.isArray(moduleIds) ? moduleIds : [moduleIds];
  var labels = ids.filter(Boolean).map(moduleLabel);
  if (labels.length === 0) {
    return 'Questa funzione richiede un modulo non attivo sul tuo abbonamento. Puoi attivarlo dalla pagina Abbonamento.';
  }
  if (labels.length === 1) {
    return 'Il modulo ' + labels[0] + ' non è attivo sul tuo abbonamento. Attivalo dalla pagina Abbonamento per usare questa funzione.';
  }
  return 'Servono i moduli ' + labels.join(' e ') + ' attivi sul tuo abbonamento. Puoi attivarli dalla pagina Abbonamento.';
}

export function getRequiredModuleForTarget(rawTarget) {
  var t = normalizeTargetKey(rawTarget);
  if (!t) return null;
  if (Object.prototype.hasOwnProperty.call(TARGET_REQUIRES_MODULE, t)) {
    return TARGET_REQUIRES_MODULE[t];
  }
  for (var key in TARGET_REQUIRES_MODULE) {
    if (!Object.prototype.hasOwnProperty.call(TARGET_REQUIRES_MODULE, key)) continue;
    if (key.length >= 4 && t.indexOf(key) !== -1) return TARGET_REQUIRES_MODULE[key];
  }
  return null;
}

export function isApriPaginaTargetAllowed(rawTarget, moduliAttivi) {
  var mod = getRequiredModuleForTarget(rawTarget);
  if (!mod) return true;
  return hasActiveModule(moduliAttivi, mod);
}

/** Target hub registro trattamenti (non le pagine coltura). */
var TARGET_REQUIRES_MANAGER_OR_ADMIN = {
  trattamenti: true,
  'registro trattamenti': true,
  'hub trattamenti': true,
  'home trattamenti': true,
  'dashboard trattamenti': true,
  'registro unico trattamenti': true
};

export var TESTO_HUB_TRATTAMENTI_TONY_RISERVATO =
  'Il registro trattamenti è riservato al titolare e all\'amministratore.';

export function isHubTrattamentiApriPaginaTarget(rawTarget) {
  var t = normalizeTargetKey(rawTarget);
  if (!t) return false;
  if (Object.prototype.hasOwnProperty.call(TARGET_REQUIRES_MANAGER_OR_ADMIN, t)) return true;
  return false;
}

export function getTonyUtenteRuoliForGate() {
  try {
    if (typeof window === 'undefined') return [];
    var ctx = window.Tony && window.Tony.context;
    var dash = ctx && ctx.dashboard;
    var ruoli = (dash && dash.utente_corrente && dash.utente_corrente.ruoli) ||
      (ctx && ctx.utente_corrente && ctx.utente_corrente.ruoli) ||
      [];
    if (Array.isArray(ruoli) && ruoli.length > 0) return ruoli.slice();
    var stored = sessionStorage.getItem('gfv_tony_utente_ruoli');
    if (stored) {
      var parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) { /* ignore */ }
  return [];
}

export function isManagerOrAdminRuoli(ruoli) {
  var list = Array.isArray(ruoli) ? ruoli : [];
  return list.some(function (r) {
    var n = String(r || '').toLowerCase().trim();
    return n === 'manager' || n === 'amministratore' || n.indexOf('manager') >= 0 || n.indexOf('amministratore') >= 0;
  });
}

/** False solo per hub trattamenti se l'utente non è manager/amministratore. */
export function isApriPaginaTargetRoleAllowed(rawTarget, ruoli) {
  if (!isHubTrattamentiApriPaginaTarget(rawTarget)) return true;
  return isManagerOrAdminRuoli(ruoli != null ? ruoli : getTonyUtenteRuoliForGate());
}

export function tonyNotifyModuleInactive(rawTarget, showMessageInChat, speakFn) {
  var mod = getRequiredModuleForTarget(rawTarget);
  var msg = moduleInactiveMessage(mod || []);
  try {
    if (typeof showMessageInChat === 'function') showMessageInChat(msg, 'tony');
  } catch (e) { /* ignore */ }
  try {
    if (typeof speakFn === 'function') speakFn(msg);
    else if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(msg);
  } catch (e2) { /* ignore */ }
}

export function tonyNotifyHubTrattamentiRoleBlocked(showMessageInChat, speakFn) {
  var msg = TESTO_HUB_TRATTAMENTI_TONY_RISERVATO;
  try {
    if (typeof showMessageInChat === 'function') showMessageInChat(msg, 'tony');
  } catch (e) { /* ignore */ }
  try {
    if (typeof speakFn === 'function') speakFn(msg);
    else if (window.Tony && typeof window.Tony.speak === 'function') window.Tony.speak(msg);
  } catch (e2) { /* ignore */ }
}

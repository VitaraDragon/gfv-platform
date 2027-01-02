/**
 * Piano scaduto: l'app resta in sola lettura. I dati non si cancellano.
 * Lo stato arriva dal documento dell'azienda e si aggiorna da solo al rinnovo.
 * @module core/services/abbonamento-sola-lettura
 */

import { isAbbonamentoScaduto } from '../config/subscription-plans.js';

export const MESSAGGIO_ABBONAMENTO_SCADUTO =
  'Il tuo abbonamento è scaduto. I tuoi dati sono al sicuro: puoi consultarli e scaricarli. ' +
  'Per tornare a registrare i lavori rinnova l\'abbonamento.';

const ATTESA_STATO_MS = 1500;
const stati = new Map();
let tenantOsservato = null;
let stopOsservazione = null;

function tenantCorrente() {
  try {
    return sessionStorage.getItem('gfv_current_tenant_id') || tenantOsservato;
  } catch (e) {
    return tenantOsservato;
  }
}

function uidCorrente() {
  try {
    const auth = typeof window !== 'undefined' && window.__gfvAuthUid;
    return auth || null;
  } catch (e) {
    return null;
  }
}

export function erroreAbbonamentoScaduto() {
  const err = new Error(MESSAGGIO_ABBONAMENTO_SCADUTO);
  err.code = 'abbonamento-scaduto';
  return err;
}

export function eErroreAbbonamentoScaduto(error) {
  return !!(error && (error.code === 'abbonamento-scaduto' || error.message === MESSAGGIO_ABBONAMENTO_SCADUTO));
}

function percorsoDaRef(ref) {
  if (!ref) return '';
  if (typeof ref.path === 'string') return ref.path;
  if (ref._path && Array.isArray(ref._path.segments)) return ref._path.segments.join('/');
  return '';
}

function scritturaEsente(path) {
  if (!path) return false;
  const parti = path.split('/');
  if (parti[0] === 'users' && parti[1] && (!uidCorrente() || parti[1] === uidCorrente())) return true;
  if (parti[0] === 'notificationEvents') return true;
  if (parti.indexOf('statistiche_vigneto') >= 0 || parti.indexOf('statistiche_frutteto') >= 0) return true;
  return false;
}

function tenantDaPercorso(path) {
  const parti = String(path || '').split('/');
  if (parti[0] === 'tenants' && parti[1]) return parti[1];
  return tenantCorrente();
}

function pubblica(tenantId, tenantData) {
  const scaduto = isAbbonamentoScaduto(tenantData || {});
  stati.set(tenantId, { pronto: true, scaduto: scaduto, dati: tenantData || {} });
  if (typeof window === 'undefined') return;
  window.__gfvAbbonamentoScaduto = scaduto;
  window.__gfvTenantAbbonamento = tenantData || {};
  try {
    window.dispatchEvent(new CustomEvent('gfv-abbonamento-stato', {
      detail: { tenantId: tenantId, scaduto: scaduto, tenantData: tenantData || {} }
    }));
  } catch (e) { /* ignore */ }
}

/**
 * @param {string} tenantId
 * @param {object} tenantData
 */
export function registraStatoAbbonamento(tenantId, tenantData) {
  if (!tenantId) return;
  tenantOsservato = tenantId;
  pubblica(tenantId, tenantData);
}

export function statoAbbonamentoPronto(tenantId) {
  const id = tenantId || tenantCorrente();
  const stato = id ? stati.get(id) : null;
  return !!(stato && stato.pronto);
}

export function abbonamentoCorrenteScaduto(tenantId) {
  const id = tenantId || tenantCorrente();
  const stato = id ? stati.get(id) : null;
  return !!(stato && stato.pronto && stato.scaduto);
}

function attendi(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

/**
 * Se lo stato non è ancora noto, aspetta un attimo. Se non arriva, non blocca.
 * @param {object} ref
 */
export async function attendiControlloScrittura(ref) {
  const path = percorsoDaRef(ref);
  if (scritturaEsente(path)) return;
  const tenantId = tenantDaPercorso(path);
  if (!tenantId) return;
  if (!statoAbbonamentoPronto(tenantId)) {
    const inizio = Date.now();
    while (!statoAbbonamentoPronto(tenantId) && Date.now() - inizio < ATTESA_STATO_MS) {
      await attendi(50);
    }
  }
  if (!statoAbbonamentoPronto(tenantId)) return;
  if (abbonamentoCorrenteScaduto(tenantId)) throw erroreAbbonamentoScaduto();
}

export function controllaScritturaSubito(ref) {
  const path = percorsoDaRef(ref);
  if (scritturaEsente(path)) return;
  const tenantId = tenantDaPercorso(path);
  if (!tenantId || !statoAbbonamentoPronto(tenantId)) return;
  if (abbonamentoCorrenteScaduto(tenantId)) throw erroreAbbonamentoScaduto();
}

export async function controllaArchivioScrittura() {
  await attendiControlloScrittura({ path: 'tenants/' + (tenantCorrente() || '') + '/archivio' });
}

/**
 * Ascolta l'azienda così il rinnovo riapre le scritture senza altri passaggi.
 * @param {string} tenantId
 * @param {function} onSnapshot
 * @param {object} docRef
 */
export function avviaOsservazioneAbbonamento(tenantId, onSnapshot, docRef) {
  if (!tenantId || typeof onSnapshot !== 'function' || !docRef) return;
  if (stopOsservazione) {
    try { stopOsservazione(); } catch (e) { /* ignore */ }
    stopOsservazione = null;
  }
  tenantOsservato = tenantId;
  stopOsservazione = onSnapshot(docRef, function (snap) {
    if (!snap || (snap.metadata && snap.metadata.fromCache && !snap.exists())) return;
    if (!snap.exists()) return;
    registraStatoAbbonamento(tenantId, snap.data() || {});
  }, function () {
    /* lettura non riuscita: non bloccare le scritture */
  });
}

export function testoAvvisoPagamento(avviso) {
  if (!avviso) return '';
  if (avviso.tipo === 'generico') {
    return 'Un pagamento non è riuscito. Controlla il metodo di pagamento.';
  }
  const nome = avviso.nome || 'abbonamento';
  if (avviso.tipo === 'plan') {
    return 'Il pagamento del piano Base non è riuscito. Controlla il metodo di pagamento.';
  }
  return 'Il pagamento del ' + nome + ' non è riuscito. Controlla il metodo di pagamento.';
}

export function elencoAvvisiPagamento(tenantData) {
  const td = tenantData || {};
  const stato = td.subscriptionStatus;
  const mappa = stato && typeof stato === 'object' && stato.avvisiPagamento && typeof stato.avvisiPagamento === 'object'
    ? stato.avvisiPagamento
    : null;
  const voci = [];
  if (mappa) {
    Object.keys(mappa).forEach(function (chiave) {
      const avviso = mappa[chiave];
      if (avviso) voci.push(testoAvvisoPagamento(avviso));
    });
  }
  if (voci.length === 0 && td.billingPaymentFailedAt) {
    voci.push('Un pagamento non è riuscito. Controlla il metodo di pagamento.');
  }
  return voci;
}

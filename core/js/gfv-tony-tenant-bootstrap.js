/**
 * Dopo initializeFirebase: pubblica piano/moduli tenant per il FAB Tony.
 * Copre pagine legacy (preventivi, clienti CT, …) che non chiamano tenant-service in auth.
 * @module core/js/gfv-tony-tenant-bootstrap
 */

import { onAuthStateChanged, getDocumentData, getAuthInstance, onSnapshot, doc, getDb } from '../services/firebase-service.js';
import { avviaOsservazioneAbbonamento, registraStatoAbbonamento } from '../services/abbonamento-sola-lettura.js';
import { avviaBannerAbbonamento } from './abbonamento-scaduto-banner.js';
import {
  prefetchTenantForTony,
  getUserRolesForTenant,
  resolveTenantIdForUser as resolveTenantIdFromUserData
} from '../services/tenant-service.js';

function publishTonyUserRolesForCapture(tenantId, userId) {
  if (!tenantId || !userId) return Promise.resolve();
  return getUserRolesForTenant(tenantId, userId).then(function (ruoli) {
    if (!Array.isArray(ruoli) || ruoli.length === 0) return;
    try {
      sessionStorage.setItem('gfv_tony_utente_ruoli', JSON.stringify(ruoli));
    } catch (e) { /* ignore */ }
    var payload = { utente_corrente: { ruoli: ruoli } };
    if (typeof window.setTonyContext === 'function') {
      window.setTonyContext(payload);
    } else if (window.Tony && typeof window.Tony.setContext === 'function') {
      var d = (window.Tony.context && window.Tony.context.dashboard) || {};
      window.Tony.setContext('dashboard', Object.assign({}, d, payload));
      try { if (typeof window.__tonyDocCaptureRefresh === 'function') window.__tonyDocCaptureRefresh(); } catch (e2) { /* ignore */ }
    }
  }).catch(function () { /* ignore */ });
}

let authListenerRegistered = false;
let lastTonyAuthUid = null;

function resolveCoreBaseForShell() {
  const path = (window.location.pathname || '').replace(/\\/g, '/');
  const isGH = path.indexOf('/gfv-platform/') >= 0;
  if (isGH) return `${window.location.origin}/gfv-platform/core`;
  if (path.indexOf('/core/dev/') >= 0) return '../';
  if (path.indexOf('/core/admin/') >= 0) return '../';
  if (path.indexOf('/core/auth/') >= 0) return '../';
  if (path.indexOf('/core/mobile/') >= 0) return '../';
  if (path.indexOf('/modules/') >= 0) return '../../../core/';
  return '';
}

function ensureTonyLoaderShell() {
  const base = resolveCoreBaseForShell();
  const sep = base && !base.endsWith('/') ? '/' : '';
  const loaderSrc = `${base ? base + sep : ''}js/gfv-tony-loader.js?v=2027-01-02b`;

  if (!window.__gfvTonyLoaderRequested && !document.querySelector('script[src*="gfv-tony-loader"]')) {
    window.__gfvTonyLoaderRequested = true;
    const loader = document.createElement('script');
    loader.src = loaderSrc;
    document.head.appendChild(loader);
  }

  if (typeof window.gfvEnsureStandaloneShell === 'function') {
    window.gfvEnsureStandaloneShell();
    return;
  }
  if (window.__gfvStandaloneShellRequested) return;
  if (document.querySelector('script[src*="gfv-standalone-shell"]')) {
    window.__gfvStandaloneShellRequested = true;
    return;
  }
  window.__gfvStandaloneShellRequested = true;
  const s = document.createElement('script');
  s.src = `${base ? base + sep : ''}js/gfv-standalone-shell.js?v=2027-01-02b`;
  document.body.appendChild(s);
}

async function resolveTenantIdForUser(user) {
  const userData = await getDocumentData('users', user.uid);
  if (!userData) return null;
  return resolveTenantIdFromUserData(userData);
}

/**
 * Registra listener auth e pubblica contesto tenant → gfv-tony-loader.
 */
export function bootstrapTonyTenantFromAuth() {
  if (authListenerRegistered || typeof window === 'undefined') return;
  authListenerRegistered = true;

  ensureTonyLoaderShell();

  try {
    const auth = getAuthInstance();
    onAuthStateChanged(auth, async (user) => {
      if (!user) {
        lastTonyAuthUid = null;
        return;
      }
      if (lastTonyAuthUid && lastTonyAuthUid !== user.uid) {
        try {
          sessionStorage.removeItem('tony_session_state');
          sessionStorage.removeItem('gfv_tony_utente_ruoli');
        } catch (eClr) { /* ignore */ }
        try {
          window.dispatchEvent(new CustomEvent('tony-auth-user-changed', { detail: { uid: user.uid } }));
        } catch (eEv) { /* ignore */ }
      }
      lastTonyAuthUid = user.uid;
      try {
        window.__gfvAuthUid = user.uid;
        const tid = await resolveTenantIdForUser(user);
        if (!tid) return;
        await prefetchTenantForTony(tid);
        await publishTonyUserRolesForCapture(tid, user.uid);
        try {
          const dati = await getDocumentData('tenants', tid);
          if (dati) registraStatoAbbonamento(tid, dati);
          avviaOsservazioneAbbonamento(tid, onSnapshot, doc(getDb(), 'tenants', tid));
          avviaBannerAbbonamento();
        } catch (eAbb) {
          console.warn('[Tony bootstrap] abbonamento:', eAbb.message || eAbb);
        }
      } catch (err) {
        console.warn('[Tony bootstrap] publish tenant:', err.message || err);
      }
    });
  } catch (err) {
    console.warn('[Tony bootstrap] auth listener:', err.message || err);
  }
}

export default { bootstrapTonyTenantFromAuth };

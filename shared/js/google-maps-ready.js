/**
 * Attende Google Maps davvero pronto (Map + MapTypeId), anche con loading=async.
 * Con loading=async lo stub bootstrap esegue onload/callback prima delle classi.
 *
 * @module shared/js/google-maps-ready
 */

const DEFAULT_LIBRARIES = ['maps', 'geometry'];
const DEFAULT_TIMEOUT_MS = 15000;
const POLL_MS = 50;

let inFlight = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mapsNs() {
  return typeof google !== 'undefined' ? google.maps : null;
}

function librerieRichieste(libraries) {
  const list = Array.isArray(libraries) && libraries.length ? libraries : DEFAULT_LIBRARIES;
  const out = [];
  list.forEach((nome) => {
    const n = String(nome || '').trim();
    if (n && !out.includes(n)) out.push(n);
  });
  if (!out.includes('maps')) out.unshift('maps');
  return out;
}

function geometryRichiesta(libraries) {
  return libraries.includes('geometry');
}

/**
 * @param {string[]} libraries
 * @returns {boolean}
 */
export function googleMapsClassiPronte(libraries = DEFAULT_LIBRARIES) {
  const libs = librerieRichieste(libraries);
  const maps = mapsNs();
  if (!maps || !maps.Map || !maps.MapTypeId || !maps.MapTypeId.SATELLITE) return false;
  if (geometryRichiesta(libs) && !(maps.geometry && maps.geometry.spherical)) return false;
  return true;
}

async function importaLibrerie(libraries) {
  const maps = mapsNs();
  if (!maps || typeof maps.importLibrary !== 'function') return;
  for (let i = 0; i < libraries.length; i += 1) {
    await maps.importLibrary(libraries[i]);
  }
}

function chiaveApi(apiKey) {
  if (apiKey) return String(apiKey);
  if (typeof window === 'undefined') return '';
  if (window.GOOGLE_MAPS_API_KEY) return String(window.GOOGLE_MAPS_API_KEY);
  if (window.googleMapsConfig && window.googleMapsConfig.apiKey) {
    return String(window.googleMapsConfig.apiKey);
  }
  return '';
}

function librariesQuery(libraries) {
  const extra = libraries.filter((nome) => nome !== 'maps');
  return extra.length ? extra.join(',') : 'geometry';
}

function iniettaScriptMaps(libraries, apiKey) {
  if (typeof document === 'undefined') return Promise.resolve();
  const esistente = document.querySelector('script[src*="maps.googleapis.com/maps/api/js"]');
  if (esistente) return Promise.resolve();
  if (!apiKey || apiKey === 'YOUR_GOOGLE_MAPS_API_KEY_HERE') {
    return Promise.reject(new Error('Chiave Google Maps non configurata'));
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(apiKey)
      + '&libraries=' + encodeURIComponent(librariesQuery(libraries))
      + '&loading=async&language=it&region=IT';
    script.async = true;
    script.defer = true;
    // onload scatta sullo stub: non basta, il chiamante continua il polling.
    script.onload = function () { resolve(); };
    script.onerror = function () { reject(new Error('Google Maps non disponibile')); };
    document.head.appendChild(script);
  });
}

async function attendiPronto(libraries, timeoutMs, apiKey) {
  const started = Date.now();
  let scriptChiesto = false;
  while (Date.now() - started < timeoutMs) {
    if (googleMapsClassiPronte(libraries)) return true;
    const maps = mapsNs();
    if (maps) {
      try {
        await importaLibrerie(libraries);
      } catch (err) {
        console.warn('[Maps] importLibrary', err);
      }
      if (googleMapsClassiPronte(libraries)) return true;
    } else if (!scriptChiesto && typeof document !== 'undefined') {
      scriptChiesto = true;
      try {
        await iniettaScriptMaps(libraries, chiaveApi(apiKey));
      } catch (err) {
        if (!document.querySelector('script[src*="maps.googleapis.com/maps/api/js"]')) {
          throw err;
        }
      }
    }
    await sleep(POLL_MS);
  }
  throw new Error('Google Maps non pronto entro il tempo previsto');
}

/**
 * @param {{ libraries?: string[], timeoutMs?: number, apiKey?: string }} [opts]
 * @returns {Promise<boolean>}
 */
export function ensureGoogleMapsReady(opts = {}) {
  const libraries = librerieRichieste(opts.libraries);
  const timeoutMs = typeof opts.timeoutMs === 'number' && opts.timeoutMs > 0
    ? opts.timeoutMs
    : DEFAULT_TIMEOUT_MS;
  if (googleMapsClassiPronte(libraries)) return Promise.resolve(true);
  if (inFlight) return inFlight;
  inFlight = attendiPronto(libraries, timeoutMs, opts.apiKey)
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

export function resetGoogleMapsReadyForTest() {
  inFlight = null;
}

if (typeof window !== 'undefined') {
  window.ensureGoogleMapsReady = ensureGoogleMapsReady;
  window.googleMapsClassiPronte = googleMapsClassiPronte;
}

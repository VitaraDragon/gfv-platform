/**
 * Caricamento lazy delle librerie per leggere il piano colturale (browser).
 * In Node usa i pacchetti npm.
 * @module core/services/pcg-import/pcg-vendor
 */

export const PROJ4_VENDOR_PATH = '../../../vendor/proj4-2.23.0.js';
export const SHPJS_VENDOR_PATH = '../../../vendor/shpjs-6.2.0.min.js';
export const XLSX_VENDOR_PATH = '../../../vendor/xlsx-0.20.3.mini.min.js';
export const JSZIP_VENDOR_PATH = '../../../vendor/jszip-3.10.1.min.js';

let proj4Promise = null;
let shpPromise = null;
let xlsxPromise = null;
let jszipPromise = null;

/**
 * @param {string} src
 * @param {string} dataAttr - es. data-gfv-proj4
 * @param {string} globalName
 */
function injectScript(src, dataAttr, globalName) {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('Script non disponibile fuori dal browser'));
      return;
    }
    const existing = document.querySelector(`script[${dataAttr}="1"]`);
    if (existing) {
      if (window[globalName]) {
        resolve(window[globalName]);
        return;
      }
      existing.addEventListener('load', () => resolve(window[globalName]));
      existing.addEventListener('error', () => reject(new Error(`Caricamento ${globalName} fallito`)));
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.setAttribute(dataAttr, '1');
    script.onload = () => resolve(window[globalName]);
    script.onerror = () => reject(new Error(`Caricamento ${globalName} fallito`));
    document.head.appendChild(script);
  });
}

/**
 * @returns {Promise<Function>}
 */
export function loadProj4() {
  if (!proj4Promise) {
    proj4Promise = (async () => {
      if (typeof window !== 'undefined' && window.proj4) return window.proj4;
      if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        const href = new URL(PROJ4_VENDOR_PATH, import.meta.url).href;
        const lib = await injectScript(href, 'data-gfv-proj4', 'proj4');
        if (lib) return lib;
      }
      const mod = await import('proj4');
      return mod.default || mod;
    })().catch((err) => {
      proj4Promise = null;
      throw err;
    });
  }
  return proj4Promise;
}

/**
 * @returns {Promise<Function>}
 */
export function loadShpjs() {
  if (!shpPromise) {
    shpPromise = (async () => {
      if (typeof window !== 'undefined' && window.shp) return window.shp;
      if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        const href = new URL(SHPJS_VENDOR_PATH, import.meta.url).href;
        const lib = await injectScript(href, 'data-gfv-shpjs', 'shp');
        if (lib) return lib;
      }
      const mod = await import('shpjs');
      return mod.default || mod;
    })().catch((err) => {
      shpPromise = null;
      throw err;
    });
  }
  return shpPromise;
}

/**
 * @returns {Promise<object>}
 */
export function loadXlsx() {
  if (!xlsxPromise) {
    xlsxPromise = (async () => {
      if (typeof window !== 'undefined' && window.XLSX) return window.XLSX;
      if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        const href = new URL(XLSX_VENDOR_PATH, import.meta.url).href;
        const lib = await injectScript(href, 'data-gfv-xlsx', 'XLSX');
        if (lib) return lib;
      }
      const mod = await import('xlsx');
      return mod.default || mod;
    })().catch((err) => {
      xlsxPromise = null;
      throw err;
    });
  }
  return xlsxPromise;
}

/**
 * @returns {Promise<object>}
 */
export function loadJszip() {
  if (!jszipPromise) {
    jszipPromise = (async () => {
      if (typeof window !== 'undefined' && window.JSZip) return window.JSZip;
      if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        const href = new URL(JSZIP_VENDOR_PATH, import.meta.url).href;
        const lib = await injectScript(href, 'data-gfv-jszip', 'JSZip');
        if (lib) return lib;
      }
      const mod = await import('jszip');
      return mod.default || mod;
    })().catch((err) => {
      jszipPromise = null;
      throw err;
    });
  }
  return jszipPromise;
}

/** Solo per test: reset cache lazy. */
export function resetPcgVendorCache() {
  proj4Promise = null;
  shpPromise = null;
  xlsxPromise = null;
  jszipPromise = null;
}

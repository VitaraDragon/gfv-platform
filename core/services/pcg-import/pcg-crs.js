/**
 * Riconoscimento CRS e conversione in WGS84 ({lat, lng}).
 * @module core/services/pcg-import/pcg-crs
 */

import { CRS_DEFS, CRS_DEFAULT } from './pcg-constants.js';
import { loadProj4 } from './pcg-vendor.js';

const EPSG_RE = /EPSG[:\s]*([0-9]+)/i;
const MONTE_MARIO_ZONE1_RE = /Monte Mario.*Italy zone 1|Monte_Mario.*zone 1|IT_TM1|gauss.?boaga.?ovest/i;
const MONTE_MARIO_ZONE2_RE = /Monte Mario.*Italy zone 2|Monte_Mario.*zone 2|IT_TM2|gauss.?boaga.?est/i;
const UTM32_RE = /UTM zone 32|WGS.?84.*32N|32632/i;
const UTM33_RE = /UTM zone 33|WGS.?84.*33N|32633/i;
const ETRS89_RE = /ETRS89|6706|GRS80.*longlat|Rete Dinamica/i;
const WGS84_RE = /WGS.?84|CRS84|4326/i;

/**
 * @param {string|object|null|undefined} crsHint - crs GeoJSON, .prj, o codice EPSG
 * @returns {string} es. 'EPSG:3003'
 */
export function detectCrs(crsHint) {
  if (!crsHint) return CRS_DEFAULT;
  if (typeof crsHint === 'object') {
    const name =
      crsHint.properties?.name ||
      crsHint.name ||
      crsHint.properties?.href ||
      '';
    return detectCrs(String(name));
  }
  const text = String(crsHint).trim();
  if (!text) return CRS_DEFAULT;

  const epsg = text.match(EPSG_RE);
  if (epsg) {
    const code = `EPSG:${epsg[1]}`;
    if (CRS_DEFS[code]) return code;
  }

  if (WGS84_RE.test(text) && !UTM32_RE.test(text) && !UTM33_RE.test(text)) {
    return 'EPSG:4326';
  }
  if (MONTE_MARIO_ZONE1_RE.test(text)) return 'EPSG:3003';
  if (MONTE_MARIO_ZONE2_RE.test(text)) return 'EPSG:3004';
  if (UTM32_RE.test(text)) return 'EPSG:32632';
  if (UTM33_RE.test(text)) return 'EPSG:32633';
  if (ETRS89_RE.test(text)) return 'EPSG:6706';

  return CRS_DEFAULT;
}

/**
 * @param {Function} proj4
 * @param {string} crsCode
 */
export function ensureCrsDefs(proj4, crsCode) {
  Object.entries(CRS_DEFS).forEach(([code, def]) => {
    try {
      proj4.defs(code, def);
    } catch (_) {
      /* già definito */
    }
  });
  if (crsCode && CRS_DEFS[crsCode]) {
    try {
      proj4.defs(crsCode, CRS_DEFS[crsCode]);
    } catch (_) {
      /* già definito */
    }
  }
}

/**
 * @param {number} x
 * @param {number} y
 * @param {string} fromCrs
 * @param {Function} [proj4Lib]
 * @returns {Promise<{lat: number, lng: number}>}
 */
export async function toWgs84(x, y, fromCrs, proj4Lib) {
  const proj4 = proj4Lib || (await loadProj4());
  const crs = fromCrs || CRS_DEFAULT;
  ensureCrsDefs(proj4, crs);

  if (crs === 'EPSG:4326' || crs === 'EPSG:6706') {
    // GeoJSON / longlat: x=lng, y=lat
    const lng = Number(x);
    const lat = Number(y);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new Error('Coordinate non valide nel file del piano colturale');
    }
    return { lat, lng };
  }

  const [lng, lat] = proj4(crs, 'EPSG:4326', [Number(x), Number(y)]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error('Non riesco a convertire i confini del piano colturale');
  }
  return { lat, lng };
}

/**
 * @param {Array<[number, number]>} ring - [x,y] nel CRS di origine
 * @param {string} fromCrs
 * @param {Function} [proj4Lib]
 * @returns {Promise<Array<{lat: number, lng: number}>>}
 */
export async function ringToWgs84(ring, fromCrs, proj4Lib) {
  if (!Array.isArray(ring) || ring.length === 0) return [];
  const out = [];
  for (const pt of ring) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    out.push(await toWgs84(pt[0], pt[1], fromCrs, proj4Lib));
  }
  return out;
}

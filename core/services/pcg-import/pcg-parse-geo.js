/**
 * Lettura GeoJSON / shapefile (file compresso) del Piano Colturale Grafico.
 * @module core/services/pcg-import/pcg-parse-geo
 */

import { CRS_DEFAULT } from './pcg-constants.js';
import { detectCrs, ringToWgs84, ensureCrsDefs } from './pcg-crs.js';
import { loadProj4, loadShpjs, loadJszip } from './pcg-vendor.js';
import { parseColturaCaa } from './pcg-colture.js';

/**
 * @param {File|Blob|ArrayBuffer|string} input
 * @param {{ fileName?: string }} [opts]
 * @returns {Promise<{ appezzamenti: Array<object>, crs: string, source: string }>}
 */
export async function parsePianoColturaleFile(input, opts = {}) {
  const fileName = (opts.fileName || guessFileName(input) || '').toLowerCase();
  const buffer = await toArrayBuffer(input);

  if (!buffer || buffer.byteLength === 0) {
    throw new Error('Il file del piano colturale è vuoto o non si apre');
  }

  if (fileName.endsWith('.zip') || looksLikeZip(buffer)) {
    return parseShapefileZip(buffer);
  }

  if (
    fileName.endsWith('.geojson') ||
    fileName.endsWith('.json') ||
    looksLikeJson(buffer)
  ) {
    return parseGeoJsonBuffer(buffer);
  }

  throw new Error(
    'Questo file non sembra il piano colturale del CAA. Serve il file della mappa oppure il file compresso che ti ha dato il CAA.'
  );
}

/**
 * @param {ArrayBuffer} buffer
 */
export async function parseGeoJsonBuffer(buffer) {
  let text;
  try {
    text = new TextDecoder('utf-8').decode(buffer);
  } catch (_) {
    throw new Error('Non riesco a leggere il file del piano colturale');
  }

  let geo;
  try {
    geo = JSON.parse(text);
  } catch (_) {
    throw new Error('Il file del piano colturale è rovinato o non è una mappa valida');
  }

  return normalizeFeatureCollection(geo, detectCrs(geo.crs), 'geojson');
}

/**
 * Shapefile: shpjs senza .prj lascia i metri; noi leggiamo il .prj e
 * riconvertiamo con proj4 + towgs84 (Monte Mario), altrimenti i confini
 * restano spostati di ~70–80 m.
 * @param {ArrayBuffer} buffer
 */
export async function parseShapefileZip(buffer) {
  const JSZip = await loadJszip();
  let zip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch (_) {
    throw new Error(
      'Il file compresso non si apre come piano colturale. Controlla di aver scelto il file che ti ha dato il CAA.'
    );
  }

  let prjText = null;
  const toRemove = [];
  Object.keys(zip.files).forEach((name) => {
    if (zip.files[name].dir) return;
    if (/\.prj$/i.test(name)) {
      toRemove.push(name);
    }
  });

  for (const name of toRemove) {
    if (!prjText) {
      try {
        prjText = await zip.file(name).async('string');
      } catch (_) {
        prjText = null;
      }
    }
    zip.remove(name);
  }

  let stripped;
  try {
    stripped = await zip.generateAsync({ type: 'arraybuffer' });
  } catch (_) {
    throw new Error(
      'Il file compresso non si apre come piano colturale. Controlla di aver scelto il file che ti ha dato il CAA.'
    );
  }

  const shp = await loadShpjs();
  let geo;
  try {
    geo = await shp(stripped);
  } catch (_) {
    throw new Error(
      'Il file compresso non si apre come piano colturale. Controlla di aver scelto il file che ti ha dato il CAA.'
    );
  }

  const fc = pickFeatureCollection(geo);
  if (!fc) {
    throw new Error('Nel file compresso non trovo gli appezzamenti del piano colturale');
  }

  let crs;
  if (prjText) {
    crs = detectCrs(prjText);
  } else if (coordsLookLikeDegrees(fc)) {
    crs = 'EPSG:4326';
  } else {
    crs = CRS_DEFAULT;
  }

  return normalizeFeatureCollection(fc, crs, 'shapefile');
}

/**
 * @param {object} geo
 * @param {string} crs
 * @param {string} source
 */
export async function normalizeFeatureCollection(geo, crs, source) {
  const features = Array.isArray(geo?.features) ? geo.features : [];
  if (features.length === 0) {
    throw new Error('Nel file del piano colturale non ci sono appezzamenti');
  }

  const proj4 = await loadProj4();
  ensureCrsDefs(proj4, crs);

  const appezzamenti = [];
  for (const feature of features) {
    const app = await featureToAppezzamento(feature, crs, proj4);
    if (app) appezzamenti.push(app);
  }

  if (appezzamenti.length === 0) {
    throw new Error('Nel file del piano colturale non ci sono appezzamenti con confini validi');
  }

  return { appezzamenti, crs, source };
}

/**
 * @param {object} feature
 * @param {string} crs
 * @param {Function} proj4
 */
async function featureToAppezzamento(feature, crs, proj4) {
  const props = feature?.properties || {};
  const geom = feature?.geometry;
  if (!geom) return null;

  const ringsSrc = extractOuterAndHoles(geom);
  if (!ringsSrc || ringsSrc.outer.length < 3) return null;

  const outer = await ringToWgs84(ringsSrc.outer, crs, proj4);
  if (outer.length < 3) return null;

  const polygonCoords = closeRing(outer);

  const colturaRaw =
    props.coltura ??
    props.COLTURA ??
    props.COD_COLTUR ??
    props.Cod_Coltura ??
    props.codColtura ??
    '';
  const parsed = parseColturaCaa(colturaRaw);
  const superficie = Number(
    props.superficieGrafica ??
      props.SUPERFICIEGRAFICA ??
      props.SUP_APPE ??
      props.superficie ?? // dbf max 10 caratteri
      props.SUPERFICIE ??
      NaN
  );

  const idAppezzamento =
    props.idAppezzamento ??
    props.ID_APPEZZ ??
    props.idAppezzam ?? // dbf truncato
    props.IDAPPEZZAMENTO ??
    props.id_appezzamento ??
    props.OBJECTID ??
    props.FID ??
    null;

  const idPcg = props.idPcg ?? props.ID_PCG ?? props.idpcg ?? null;
  const varieta = props.varieta ?? props.VARIETA ?? props.Varieta ?? null;

  return {
    idAppezzamento: idAppezzamento != null ? String(idAppezzamento) : null,
    idPcg: idPcg != null ? String(idPcg) : null,
    colturaRaw: parsed.etichetta || String(colturaRaw || ''),
    colturaCodice: parsed.codice,
    colturaTesto: parsed.testo,
    varieta: varieta != null ? String(varieta) : null,
    superficieGrafica: Number.isFinite(superficie) ? superficie : null,
    polygonCoords,
    coordinate: centroid(polygonCoords)
  };
}

function extractOuterAndHoles(geom) {
  const type = geom.type;
  const coords = geom.coordinates;
  if (!coords) return null;

  if (type === 'Polygon') {
    return { outer: coords[0] || [], holes: coords.slice(1) };
  }
  if (type === 'MultiPolygon') {
    let best = null;
    let bestLen = 0;
    for (const poly of coords) {
      const outer = poly[0] || [];
      if (outer.length > bestLen) {
        bestLen = outer.length;
        best = { outer, holes: poly.slice(1) };
      }
    }
    return best;
  }
  return null;
}

function closeRing(ring) {
  if (!ring.length) return ring;
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first.lat === last.lat && first.lng === last.lng) return ring.slice();
  return ring.concat([{ lat: first.lat, lng: first.lng }]);
}

function centroid(coords) {
  const pts = coords.slice();
  if (pts.length > 1) {
    const a = pts[0];
    const b = pts[pts.length - 1];
    if (a.lat === b.lat && a.lng === b.lng) pts.pop();
  }
  if (!pts.length) return null;
  let lat = 0;
  let lng = 0;
  pts.forEach((p) => {
    lat += p.lat;
    lng += p.lng;
  });
  return { lat: lat / pts.length, lng: lng / pts.length };
}

function pickFeatureCollection(geo) {
  if (!geo) return null;
  if (Array.isArray(geo.features)) return geo;
  if (typeof geo === 'object') {
    for (const k of Object.keys(geo)) {
      if (geo[k] && Array.isArray(geo[k].features)) return geo[k];
    }
  }
  return null;
}

function coordsLookLikeDegrees(fc) {
  const feat = fc?.features?.[0];
  const geom = feat?.geometry;
  if (!geom) return false;
  let pt = null;
  if (geom.type === 'Polygon') pt = geom.coordinates?.[0]?.[0];
  else if (geom.type === 'MultiPolygon') pt = geom.coordinates?.[0]?.[0]?.[0];
  if (!pt || pt.length < 2) return false;
  const x = Number(pt[0]);
  const y = Number(pt[1]);
  return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) <= 180 && Math.abs(y) <= 90;
}

function guessFileName(input) {
  if (input && typeof input === 'object' && input.name) return input.name;
  return '';
}

async function toArrayBuffer(input) {
  if (!input) return null;
  if (input instanceof ArrayBuffer) return input;
  if (ArrayBuffer.isView(input)) {
    return input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength);
  }
  if (typeof Blob !== 'undefined' && input instanceof Blob) {
    return input.arrayBuffer();
  }
  if (typeof input === 'string') {
    return new TextEncoder().encode(input).buffer;
  }
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(input)) {
    return input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength);
  }
  return null;
}

function looksLikeZip(buffer) {
  const u8 = new Uint8Array(buffer);
  return u8.length >= 4 && u8[0] === 0x50 && u8[1] === 0x4b;
}

function looksLikeJson(buffer) {
  const u8 = new Uint8Array(buffer);
  let i = 0;
  while (i < u8.length && (u8[i] === 0x20 || u8[i] === 0x0a || u8[i] === 0x0d || u8[i] === 0x09)) {
    i += 1;
  }
  return u8[i] === 0x7b || u8[i] === 0x5b;
}

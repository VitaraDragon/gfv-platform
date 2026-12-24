/**
 * Lettura mappa Piano Colturale Grafico (GeoJSON, shapefile, KML/KMZ, GML).
 * Riconoscimento dal contenuto, non solo dall'estensione.
 * @module core/services/pcg-import/pcg-parse-geo
 */

import { CRS_DEFAULT } from './pcg-constants.js';
import { detectCrs, ringToWgs84, ensureCrsDefs } from './pcg-crs.js';
import { loadProj4, loadShpjs, loadJszip } from './pcg-vendor.js';
import { parseColturaCaa } from './pcg-colture.js';
import {
  parseKmlToGeoJson,
  parseGmlToGeoJson,
  looksLikeGmlText,
  looksLikeKmlText
} from './pcg-parse-xml.js';

export const MSG_PDF =
  'Il PDF della domanda non contiene i confini sulla mappa. Chiedi al CAA il file della mappa del piano colturale.';
export const MSG_NON_RICONOSCIUTO =
  'Non riconosco questo file. Chiedi al CAA la mappa del piano colturale oppure l\'elenco delle particelle.';

const SHAPE_EXTS = /\.(shp|shx|dbf|cpg|sbn|sbx|qix|fbn|fbx|ain|aih|ixs|mxs|prj|shp\.xml)$/i;
const PARTICELLE_EXTS = /\.(csv|xls|xlsx|ods)$/i;

const FIELD_ID_APPEZZ = [
  'id_appezz',
  'id_appezzamento',
  'idappezzamento',
  'id_app',
  'cod_appezz',
  'appezzamento',
  'id_isola',
  'id_parcella',
  'fid',
  'id',
  'name',
  'objectid',
  'idappezzam'
];
const FIELD_COLTURA = [
  'cod_coltur',
  'cod_coltura',
  'codice_coltura',
  'coltura',
  'desc_colt',
  'descrizione_coltura',
  'macrouso',
  'uso_suolo',
  'cod_uso',
  'destinazione'
];
const FIELD_VARIETA = ['varieta', 'varietà', 'cod_variet', 'desc_var', 'cultivar'];
const FIELD_SUPERFICIE = [
  'sup_appe',
  'superficie_grafica',
  'superficiegrafica',
  'superficie',
  'sup_ha',
  'sup_dich',
  'area_ha',
  'area'
];
const FIELD_ID_PCG = ['id_pcg', 'idpcg'];

/**
 * @param {File|Blob|ArrayBuffer|string} input
 * @param {{ fileName?: string, skipEmbeddedParticelle?: boolean }} [opts]
 * @returns {Promise<{ appezzamenti: Array<object>, crs: string, source: string, particelle?: Array<object> }>}
 */
export async function parsePianoColturaleFile(input, opts = {}) {
  const fileName = (opts.fileName || guessFileName(input) || '').toLowerCase();
  const buffer = await toArrayBuffer(input);

  if (!buffer || buffer.byteLength === 0) {
    throw new Error('Il file del piano colturale è vuoto o non si apre');
  }

  if (looksLikePdf(buffer) || fileName.endsWith('.pdf')) {
    throw new Error(MSG_PDF);
  }

  if (
    fileName.endsWith('.kmz') ||
    fileName.endsWith('.zip') ||
    looksLikeZip(buffer)
  ) {
    return parseArchiveBuffer(buffer, opts);
  }

  if (fileName.endsWith('.kml') || looksLikeKmlText(decodeHead(buffer, 2000))) {
    return parseKmlBuffer(buffer);
  }

  if (
    fileName.endsWith('.gml') ||
    ((fileName.endsWith('.xml') || looksLikeXml(buffer)) &&
      looksLikeGmlText(decodeHead(buffer, 4000)))
  ) {
    return parseGmlBuffer(buffer);
  }

  if (
    fileName.endsWith('.geojson') ||
    fileName.endsWith('.json') ||
    looksLikeJson(buffer)
  ) {
    return parseGeoJsonBuffer(buffer);
  }

  if (looksLikeXml(buffer)) {
    const head = decodeHead(buffer, 4000);
    if (looksLikeKmlText(head)) return parseKmlBuffer(buffer);
    if (looksLikeGmlText(head)) return parseGmlBuffer(buffer);
  }

  throw new Error(MSG_NON_RICONOSCIUTO);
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
 * @param {ArrayBuffer} buffer
 */
export async function parseKmlBuffer(buffer) {
  const geo = await parseKmlToGeoJson(buffer);
  return normalizeFeatureCollection(geo, 'EPSG:4326', 'kml');
}

/**
 * @param {ArrayBuffer} buffer
 */
export async function parseGmlBuffer(buffer) {
  const geo = await parseGmlToGeoJson(buffer);
  let crs = geo.crs || CRS_DEFAULT;
  if (!coordsLookLikeDegrees(geo) && crs === 'EPSG:4326') {
    crs = CRS_DEFAULT;
  } else if (coordsLookLikeDegrees(geo) && (crs === CRS_DEFAULT || !crs)) {
    crs = 'EPSG:4326';
  }
  return normalizeFeatureCollection(geo, crs, 'gml');
}

/**
 * Archivio .zip / .kmz: shapefile, GeoJSON, KML, GML; eventuale foglio particelle.
 * @param {ArrayBuffer} buffer
 * @param {{ skipEmbeddedParticelle?: boolean }} [opts]
 */
export async function parseArchiveBuffer(buffer, opts = {}) {
  const JSZip = await loadJszip();
  let zip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch (_) {
    throw new Error(
      'Il file compresso non si apre come piano colturale. Controlla di aver scelto il file che ti ha dato il CAA.'
    );
  }

  const entries = listUsefulZipEntries(zip);
  if (!entries.length) {
    throw new Error(MSG_NON_RICONOSCIUTO);
  }

  const shpNames = entries.filter((n) => /\.shp$/i.test(n));
  const geojsonNames = entries.filter((n) => /\.(geojson|json)$/i.test(n));
  const kmlNames = entries.filter((n) => /\.kml$/i.test(n));
  const gmlNames = entries.filter((n) => /\.(gml|xml)$/i.test(n));
  const particelleNames = entries.filter((n) => PARTICELLE_EXTS.test(n));

  let result = null;

  if (shpNames.length) {
    result = await parseShapefileFromZip(zip, entries);
  } else if (geojsonNames.length) {
    const buf = await zip.file(geojsonNames[0]).async('arraybuffer');
    result = await parseGeoJsonBuffer(buf);
  } else if (kmlNames.length) {
    const buf = await zip.file(kmlNames[0]).async('arraybuffer');
    result = await parseKmlBuffer(buf);
    result = { ...result, source: result.source === 'kml' ? 'kmz' : result.source };
  } else if (gmlNames.length) {
    for (const name of gmlNames) {
      const text = await zip.file(name).async('string');
      if (looksLikeKmlText(text)) {
        const geo = await parseKmlToGeoJson(text);
        result = await normalizeFeatureCollection(geo, 'EPSG:4326', 'kml');
        break;
      }
      if (looksLikeGmlText(text)) {
        const geo = await parseGmlToGeoJson(text);
        let crs = geo.crs || CRS_DEFAULT;
        if (coordsLookLikeDegrees(geo) && (crs === CRS_DEFAULT || !crs)) crs = 'EPSG:4326';
        result = await normalizeFeatureCollection(geo, crs, 'gml');
        break;
      }
    }
    if (!result && gmlNames.length) {
      const buf = await zip.file(gmlNames[0]).async('arraybuffer');
      const head = decodeHead(buf, 4000);
      if (looksLikeKmlText(head)) result = await parseKmlBuffer(buf);
      else result = await parseGmlBuffer(buf);
    }
  }

  if (!result) {
    throw new Error(MSG_NON_RICONOSCIUTO);
  }

  if (!opts.skipEmbeddedParticelle && particelleNames.length) {
    try {
      const { parseElencoParticelle } = await import('./pcg-parse-particelle.js');
      const partName = particelleNames[0];
      const partBuf = await zip.file(partName).async('arraybuffer');
      result.particelle = await parseElencoParticelle(partBuf, { fileName: partName });
    } catch (_) {
      /* foglio opzionale: se non si legge, resta solo la mappa */
    }
  }

  return result;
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
  return parseShapefileFromZip(zip, listUsefulZipEntries(zip));
}

/**
 * @param {object} zip - istanza JSZip
 * @param {string[]} entries
 */
async function parseShapefileFromZip(zip, entries) {
  let prjText = null;
  const shapeRelated = entries.filter((n) => SHAPE_EXTS.test(n));
  if (!shapeRelated.some((n) => /\.shp$/i.test(n))) {
    throw new Error('Nel file compresso non trovo gli appezzamenti del piano colturale');
  }

  const slim = new (await loadJszip())();
  for (const name of shapeRelated) {
    if (/\.prj$/i.test(name)) {
      if (!prjText) {
        try {
          prjText = await zip.file(name).async('string');
        } catch (_) {
          prjText = null;
        }
      }
      continue;
    }
    const data = await zip.file(name).async('arraybuffer');
    const base = name.split('/').pop();
    slim.file(base, data);
  }

  let stripped;
  try {
    stripped = await slim.generateAsync({ type: 'arraybuffer' });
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
 * Confronta chiavi proprietà ignorando maiuscole, spazi, punti e trattini.
 * @param {string} key
 */
export function normalizePropKey(key) {
  return String(key || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s._-]+/g, '');
}

/**
 * @param {object} props
 * @param {string[]} synonyms
 */
export function pickProp(props, synonyms) {
  if (!props || typeof props !== 'object') return null;
  const map = {};
  Object.keys(props).forEach((k) => {
    map[normalizePropKey(k)] = props[k];
  });
  for (const syn of synonyms) {
    const n = normalizePropKey(syn);
    if (Object.prototype.hasOwnProperty.call(map, n)) {
      const v = map[n];
      if (v != null && v !== '') return v;
    }
  }
  return null;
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

  const colturaRaw = pickProp(props, FIELD_COLTURA) ?? '';
  const parsed = parseColturaCaa(colturaRaw);
  const superficieRaw = pickProp(props, FIELD_SUPERFICIE);
  let superficieGrafica = null;
  if (superficieRaw != null && String(superficieRaw).trim() !== '') {
    const superficie = Number(superficieRaw);
    if (Number.isFinite(superficie)) superficieGrafica = superficie;
  }

  const idAppezzamento = pickProp(props, FIELD_ID_APPEZZ);
  const idPcg = pickProp(props, FIELD_ID_PCG);
  const varieta = pickProp(props, FIELD_VARIETA);
  const nomeDaFileRaw = props && props.name != null ? String(props.name).trim() : '';

  return {
    idAppezzamento: idAppezzamento != null ? String(idAppezzamento) : null,
    idPcg: idPcg != null ? String(idPcg) : null,
    colturaRaw: parsed.etichetta || String(colturaRaw || ''),
    colturaCodice: parsed.codice,
    colturaTesto: parsed.testo,
    varieta: varieta != null ? String(varieta) : null,
    nomeDaFile: nomeDaFileRaw || null,
    superficieGrafica,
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

export function coordsLookLikeDegrees(fc) {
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

function listUsefulZipEntries(zip) {
  return Object.keys(zip.files).filter((name) => {
    const f = zip.files[name];
    if (!f || f.dir) return false;
    const n = name.replace(/\\/g, '/');
    if (n.split('/').some((p) => p === '__MACOSX' || p.startsWith('._'))) return false;
    return true;
  });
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

function looksLikePdf(buffer) {
  const u8 = new Uint8Array(buffer);
  return (
    u8.length >= 4 &&
    u8[0] === 0x25 &&
    u8[1] === 0x50 &&
    u8[2] === 0x44 &&
    u8[3] === 0x46
  );
}

function looksLikeJson(buffer) {
  const u8 = new Uint8Array(buffer);
  let i = 0;
  while (i < u8.length && (u8[i] === 0x20 || u8[i] === 0x0a || u8[i] === 0x0d || u8[i] === 0x09)) {
    i += 1;
  }
  return u8[i] === 0x7b || u8[i] === 0x5b;
}

function looksLikeXml(buffer) {
  const head = decodeHead(buffer, 200).trimStart();
  return head.startsWith('<?xml') || head.startsWith('<');
}

function decodeHead(buffer, maxLen) {
  try {
    return new TextDecoder('utf-8').decode(buffer.slice(0, maxLen));
  } catch (_) {
    return '';
  }
}

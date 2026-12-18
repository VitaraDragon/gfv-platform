/**
 * Lettura KML / GML (scambio SIAN e altri gestionali) → FeatureCollection.
 * Usa DOMParser in browser; in test si può iniettare un parser.
 * @module core/services/pcg-import/pcg-parse-xml
 */

import { detectCrs } from './pcg-crs.js';
import { CRS_DEFAULT } from './pcg-constants.js';

/** @type {null|((text: string) => Document)} */
let xmlParserOverride = null;

/**
 * Parser XML iniettabile (es. jsdom nei test Node).
 * @param {null|((text: string) => Document)} fn
 */
export function setXmlParser(fn) {
  xmlParserOverride = typeof fn === 'function' ? fn : null;
}

export function resetXmlParser() {
  xmlParserOverride = null;
}

/**
 * @param {string} text
 * @returns {Promise<Document>}
 */
export async function parseXmlString(text) {
  if (xmlParserOverride) {
    return xmlParserOverride(text);
  }
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(String(text || ''), 'application/xml');
    const err = doc.querySelector('parsererror');
    if (err) {
      throw new Error('Il file della mappa del piano colturale è rovinato o non si legge');
    }
    return doc;
  }
  try {
    const { JSDOM } = await import('jsdom');
    const dom = new JSDOM('');
    const doc = new dom.window.DOMParser().parseFromString(
      String(text || ''),
      'application/xml'
    );
    const err = doc.querySelector('parsererror');
    if (err) {
      throw new Error('Il file della mappa del piano colturale è rovinato o non si legge');
    }
    return doc;
  } catch (e) {
    if (e && e.message && /rovinato|non si legge/i.test(e.message)) throw e;
    throw new Error('Non riesco a leggere il file della mappa del piano colturale');
  }
}

/**
 * @param {string|ArrayBuffer|Uint8Array} input
 * @returns {Promise<{ type: string, features: object[], crs: string }>}
 */
export async function parseKmlToGeoJson(input) {
  const text = await toText(input);
  const doc = await parseXmlString(text);
  const features = [];
  const placemarks = Array.from(doc.getElementsByTagNameNS('*', 'Placemark'));
  const list = placemarks.length
    ? placemarks
    : Array.from(doc.getElementsByTagName('Placemark'));

  for (const pm of list) {
    const geometry = extractKmlGeometry(pm);
    if (!geometry) continue;
    const properties = {
      ...extractKmlExtendedData(pm),
      name: textOfFirst(pm, 'name'),
      description: textOfFirst(pm, 'description')
    };
    features.push({
      type: 'Feature',
      properties,
      geometry
    });
  }

  if (!features.length) {
    throw new Error('Nel file del piano colturale non ci sono appezzamenti');
  }

  return {
    type: 'FeatureCollection',
    features,
    crs: 'EPSG:4326'
  };
}

/**
 * @param {string|ArrayBuffer|Uint8Array} input
 * @returns {Promise<{ type: string, features: object[], crs: string }>}
 */
export async function parseGmlToGeoJson(input) {
  const text = await toText(input);
  const doc = await parseXmlString(text);
  const crs = detectCrsFromGml(doc, text);
  const features = [];

  const members = collectGmlFeatureNodes(doc);
  for (const node of members) {
    const geometry = extractGmlGeometry(node, crs);
    if (!geometry) continue;
    const properties = extractGmlProperties(node);
    features.push({
      type: 'Feature',
      properties,
      geometry
    });
  }

  if (!features.length) {
    throw new Error('Nel file del piano colturale non ci sono appezzamenti');
  }

  return {
    type: 'FeatureCollection',
    features,
    crs
  };
}

/**
 * Heuristica: testo XML che sembra GML (non KML).
 * @param {string} text
 */
export function looksLikeGmlText(text) {
  const s = String(text || '').slice(0, 4000).toLowerCase();
  if (!s.includes('<')) return false;
  if (s.includes('<kml') || s.includes('xmlns="http://www.opengis.net/kml')) return false;
  return (
    s.includes('gml:') ||
    s.includes('opengis.net/gml') ||
    s.includes('<polygon') ||
    s.includes('poslist') ||
    s.includes('multisurface') ||
    s.includes('featuremember') ||
    s.includes('featurecollection')
  );
}

/**
 * @param {string} text
 */
export function looksLikeKmlText(text) {
  const s = String(text || '').slice(0, 2000).toLowerCase();
  return s.includes('<kml') || s.includes('opengis.net/kml') || s.includes('<placemark');
}

function extractKmlExtendedData(pm) {
  const props = {};
  const extended = firstByLocalName(pm, 'ExtendedData');
  if (!extended) return props;

  Array.from(extended.getElementsByTagNameNS('*', 'Data')).forEach((el) => {
    const name = el.getAttribute('name');
    if (!name) return;
    const valueEl = firstByLocalName(el, 'value');
    props[name] = valueEl ? (valueEl.textContent || '').trim() : (el.textContent || '').trim();
  });
  Array.from(extended.getElementsByTagName('Data')).forEach((el) => {
    const name = el.getAttribute('name');
    if (!name || props[name] != null) return;
    const valueEl = firstByLocalName(el, 'value');
    props[name] = valueEl ? (valueEl.textContent || '').trim() : (el.textContent || '').trim();
  });

  Array.from(extended.getElementsByTagNameNS('*', 'SimpleData')).forEach((el) => {
    const name = el.getAttribute('name');
    if (!name) return;
    props[name] = (el.textContent || '').trim();
  });
  Array.from(extended.getElementsByTagName('SimpleData')).forEach((el) => {
    const name = el.getAttribute('name');
    if (!name || props[name] != null) return;
    props[name] = (el.textContent || '').trim();
  });

  return props;
}

function extractKmlGeometry(node) {
  const multi = firstByLocalName(node, 'MultiGeometry');
  if (multi) {
    const polys = [];
    Array.from(multi.getElementsByTagNameNS('*', 'Polygon'))
      .concat(Array.from(multi.getElementsByTagName('Polygon')))
      .forEach((polyEl) => {
        const poly = kmlPolygonCoords(polyEl);
        if (poly) polys.push(poly);
      });
    // dedupe (NS + no-NS)
    const unique = dedupePolygons(polys);
    if (unique.length === 1) return { type: 'Polygon', coordinates: unique[0] };
    if (unique.length > 1) return { type: 'MultiPolygon', coordinates: unique };
    return null;
  }

  const polyEl = firstByLocalName(node, 'Polygon');
  if (polyEl) {
    const poly = kmlPolygonCoords(polyEl);
    return poly ? { type: 'Polygon', coordinates: poly } : null;
  }
  return null;
}

function kmlPolygonCoords(polyEl) {
  const outerEl =
    firstByLocalName(polyEl, 'outerBoundaryIs') || firstByLocalName(polyEl, 'OuterBoundaryIs');
  const outerRingEl = outerEl ? firstByLocalName(outerEl, 'LinearRing') : firstByLocalName(polyEl, 'LinearRing');
  const outer = parseKmlCoordinates(textOfFirst(outerRingEl || polyEl, 'coordinates'));
  if (outer.length < 3) return null;

  const holes = [];
  const inners = Array.from(polyEl.getElementsByTagNameNS('*', 'innerBoundaryIs')).concat(
    Array.from(polyEl.getElementsByTagName('innerBoundaryIs'))
  );
  const seen = new Set();
  inners.forEach((inner) => {
    if (seen.has(inner)) return;
    seen.add(inner);
    const ringEl = firstByLocalName(inner, 'LinearRing');
    const ring = parseKmlCoordinates(textOfFirst(ringEl || inner, 'coordinates'));
    if (ring.length >= 3) holes.push(ring);
  });

  return [outer, ...holes];
}

function parseKmlCoordinates(raw) {
  const text = String(raw || '').trim();
  if (!text) return [];
  return text
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((pair) => {
      const parts = pair.split(',').map(Number);
      if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return null;
      return [parts[0], parts[1]];
    })
    .filter(Boolean);
}

function collectGmlFeatureNodes(doc) {
  const out = [];
  const memberTags = ['featureMember', 'member', 'featureMembers'];
  for (const tag of memberTags) {
    const nodes = Array.from(doc.getElementsByTagNameNS('*', tag)).concat(
      Array.from(doc.getElementsByTagName(tag))
    );
    nodes.forEach((m) => {
      Array.from(m.children || []).forEach((child) => {
        if (localName(child).toLowerCase() === 'featurecollection') return;
        out.push(child);
      });
    });
  }

  if (out.length) return uniqueNodes(out);

  // FeatureCollection diretta: figli che contengono geometria
  const root =
    firstByLocalName(doc.documentElement, 'FeatureCollection') || doc.documentElement;
  Array.from(root.children || []).forEach((child) => {
    const ln = localName(child).toLowerCase();
    if (ln === 'boundedby' || ln === 'featuremember' || ln === 'member') return;
    if (hasGmlGeometry(child)) out.push(child);
  });

  if (out.length) return uniqueNodes(out);

  // Un solo Polygon / MultiSurface a radice
  if (hasGmlGeometry(doc.documentElement)) return [doc.documentElement];
  return [];
}

function hasGmlGeometry(node) {
  if (!node) return false;
  return !!(
    firstByLocalName(node, 'Polygon') ||
    firstByLocalName(node, 'MultiSurface') ||
    firstByLocalName(node, 'MultiPolygon') ||
    firstByLocalName(node, 'Surface') ||
    firstByLocalName(node, 'posList') ||
    firstByLocalName(node, 'coordinates')
  );
}

function extractGmlGeometry(node, crs) {
  const multi =
    firstByLocalName(node, 'MultiSurface') ||
    firstByLocalName(node, 'MultiPolygon') ||
    firstByLocalName(node, 'MultiGeometry');
  if (multi) {
    const polys = [];
    collectPolygonElements(multi).forEach((polyEl) => {
      const poly = gmlPolygonCoords(polyEl, crs);
      if (poly) polys.push(poly);
    });
    if (polys.length === 1) return { type: 'Polygon', coordinates: polys[0] };
    if (polys.length > 1) return { type: 'MultiPolygon', coordinates: polys };
  }

  const polyEl = firstByLocalName(node, 'Polygon') || firstByLocalName(node, 'Surface');
  if (polyEl) {
    const poly = gmlPolygonCoords(polyEl, crs);
    return poly ? { type: 'Polygon', coordinates: poly } : null;
  }

  // posList diretto sulla feature
  const direct = parseGmlPosList(
    textOfFirst(node, 'posList') || textOfFirst(node, 'coordinates'),
    crs,
    firstByLocalName(node, 'posList') || firstByLocalName(node, 'coordinates')
  );
  if (direct.length >= 3) return { type: 'Polygon', coordinates: [direct] };
  return null;
}

function collectPolygonElements(root) {
  const list = Array.from(root.getElementsByTagNameNS('*', 'Polygon')).concat(
    Array.from(root.getElementsByTagName('Polygon'))
  );
  return uniqueNodes(list);
}

function gmlPolygonCoords(polyEl, crs) {
  const exterior =
    firstByLocalName(polyEl, 'exterior') ||
    firstByLocalName(polyEl, 'outerBoundaryIs') ||
    polyEl;
  const outer = ringFromGmlContainer(exterior, crs);
  if (outer.length < 3) return null;

  const holes = [];
  const interiors = Array.from(polyEl.getElementsByTagNameNS('*', 'interior')).concat(
    Array.from(polyEl.getElementsByTagName('interior')),
    Array.from(polyEl.getElementsByTagNameNS('*', 'innerBoundaryIs')),
    Array.from(polyEl.getElementsByTagName('innerBoundaryIs'))
  );
  uniqueNodes(interiors).forEach((inner) => {
    const ring = ringFromGmlContainer(inner, crs);
    if (ring.length >= 3) holes.push(ring);
  });

  return [outer, ...holes];
}

function ringFromGmlContainer(container, crs) {
  const posListEl = firstByLocalName(container, 'posList');
  if (posListEl) {
    return parseGmlPosList(posListEl.textContent || '', crs, posListEl);
  }
  const coordsEl = firstByLocalName(container, 'coordinates');
  if (coordsEl) {
    return parseGmlPosList(coordsEl.textContent || '', crs, coordsEl);
  }
  const posNodes = Array.from(container.getElementsByTagNameNS('*', 'pos')).concat(
    Array.from(container.getElementsByTagName('pos'))
  );
  if (posNodes.length) {
    const ring = [];
    uniqueNodes(posNodes).forEach((el) => {
      const pt = parseGmlPosPair((el.textContent || '').trim(), crs);
      if (pt) ring.push(pt);
    });
    return ring;
  }
  return [];
}

function parseGmlPosList(raw, crs, el) {
  const text = String(raw || '').trim();
  if (!text) return [];
  const nums = text
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isFinite(n));
  const ring = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    ring.push(orderLonLat(nums[i], nums[i + 1], crs, el));
  }
  return ring;
}

function parseGmlPosPair(raw, crs) {
  const nums = String(raw || '')
    .trim()
    .split(/[\s,]+/)
    .map(Number)
    .filter((n) => Number.isFinite(n));
  if (nums.length < 2) return null;
  return orderLonLat(nums[0], nums[1], crs, null);
}

/**
 * In gradi, se sembra lat/lon Italia invertito → [lon, lat].
 */
function orderLonLat(a, b, crs, el) {
  const srs = (el && el.getAttribute && el.getAttribute('srsName')) || '';
  const code = detectCrs(srs || crs);
  const isDegrees = code === 'EPSG:4326' || code === 'EPSG:6706';
  if (isDegrees && a >= 35 && a <= 48 && b >= 6 && b <= 19) {
    return [b, a];
  }
  return [a, b];
}

function extractGmlProperties(node) {
  const props = {};
  Array.from(node.children || []).forEach((child) => {
    const name = localName(child);
    const lower = name.toLowerCase();
    if (
      lower === 'polygon' ||
      lower === 'multisurface' ||
      lower === 'multipolygon' ||
      lower === 'surface' ||
      lower === 'boundedby' ||
      lower === 'geometry' ||
      lower === 'geom' ||
      lower === 'shape' ||
      lower === 'exterior' ||
      lower === 'interior' ||
      lower === 'poslist' ||
      lower === 'pos' ||
      lower === 'coordinates'
    ) {
      return;
    }
    if (hasGmlGeometry(child) && Array.from(child.children || []).length === 0) return;
    if (hasGmlGeometry(child)) return;
    const val = (child.textContent || '').trim();
    if (val) props[name] = val;
  });
  return props;
}

function detectCrsFromGml(doc, text) {
  const candidates = [];
  const walk = (el) => {
    if (!el || !el.getAttribute) return;
    const srs = el.getAttribute('srsName');
    if (srs) candidates.push(srs);
  };
  walk(doc.documentElement);
  ['Polygon', 'MultiSurface', 'Envelope', 'posList', 'pos', 'Surface'].forEach((tag) => {
    Array.from(doc.getElementsByTagNameNS('*', tag)).forEach(walk);
    Array.from(doc.getElementsByTagName(tag)).forEach(walk);
  });

  for (const c of candidates) {
    const code = detectCrs(c);
    if (code && code !== CRS_DEFAULT) return code;
    if (/4326|CRS84|WGS.?84/i.test(c)) return 'EPSG:4326';
    if (/3003/i.test(c)) return 'EPSG:3003';
    if (/3004/i.test(c)) return 'EPSG:3004';
    if (/32632/i.test(c)) return 'EPSG:32632';
    if (/32633/i.test(c)) return 'EPSG:32633';
    if (/6706/i.test(c)) return 'EPSG:6706';
  }

  const fromText = detectCrs(text);
  if (fromText) return fromText;
  return CRS_DEFAULT;
}

function textOfFirst(node, local) {
  if (!node) return '';
  const el = firstByLocalName(node, local);
  return el ? (el.textContent || '').trim() : '';
}

function firstByLocalName(node, name) {
  if (!node) return null;
  const wanted = String(name).toLowerCase();
  if (node.getElementsByTagNameNS) {
    const list = node.getElementsByTagNameNS('*', name);
    if (list && list.length) return list[0];
  }
  if (node.getElementsByTagName) {
    const list = node.getElementsByTagName(name);
    if (list && list.length) return list[0];
  }
  // fallback walk
  const all = node.getElementsByTagName ? node.getElementsByTagName('*') : [];
  for (let i = 0; i < all.length; i += 1) {
    if (localName(all[i]).toLowerCase() === wanted) return all[i];
  }
  return null;
}

function localName(el) {
  if (!el) return '';
  if (el.localName) return el.localName;
  const n = el.nodeName || el.tagName || '';
  const parts = String(n).split(':');
  return parts[parts.length - 1];
}

function uniqueNodes(arr) {
  const seen = new Set();
  const out = [];
  (arr || []).forEach((n) => {
    if (!n || seen.has(n)) return;
    seen.add(n);
    out.push(n);
  });
  return out;
}

function dedupePolygons(polys) {
  const out = [];
  const keys = new Set();
  (polys || []).forEach((p) => {
    const key = JSON.stringify(p);
    if (keys.has(key)) return;
    keys.add(key);
    out.push(p);
  });
  return out;
}

async function toText(input) {
  if (typeof input === 'string') return input;
  if (input instanceof ArrayBuffer) {
    return new TextDecoder('utf-8').decode(input);
  }
  if (ArrayBuffer.isView(input)) {
    return new TextDecoder('utf-8').decode(
      input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength)
    );
  }
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(input)) {
    return input.toString('utf8');
  }
  return String(input || '');
}

/**
 * Taglio di un poligono terreno con una linea da bordo a bordo.
 * Usa polygon-clipping (già in vendor): la linea diventa una striscia sottile
 * e si fa la differenza rispetto al poligono.
 * @module core/services/terreno-dividi
 */

import { loadPolygonClipping } from './zone-lavorate-area.js?v=2026-10-20a';
import { areaHa, anelloClipLngLat, areaAnelloM2 } from './pcg-import/pcg-overlap.js';
import { aggiornaStoricoColture } from '../../shared/js/effetti-salvataggio-terreno.js';

export const MESSAGGIO_LINEA_NON_TAGLIA =
  "La linea deve attraversare tutto il terreno, da un bordo all'altro";

export const MESSAGGIO_CONFERMA_DIVIDI =
  'Il terreno resterà con i suoi lavori e il suo storico. La parte nuova partirà senza storico. Confermi?';

/** Larghezza metà-striscia di taglio (metri). Abbastanza sottile da non mangiare area. */
const HALF_STRIP_M = 0.08;
/** Area minima accettata per una parte (ha): solo sopra lo zero. */
const MIN_AREA_HA = 1e-8;
/** Scarto massimo accettato sulla somma superfici rispetto all'originale. */
export const MAX_AREA_REL_ERR = 0.005;

const METERS_PER_DEG_LAT = 111320;

/**
 * @param {{lat:number,lng:number}} p
 * @param {{lat:number,lng:number}} origin
 */
function toXY(p, origin) {
  const mLng = METERS_PER_DEG_LAT * Math.cos((origin.lat * Math.PI) / 180);
  return {
    x: (p.lng - origin.lng) * mLng,
    y: (p.lat - origin.lat) * METERS_PER_DEG_LAT
  };
}

/**
 * @param {{x:number,y:number}} xy
 * @param {{lat:number,lng:number}} origin
 */
function fromXY(xy, origin) {
  const mLng = METERS_PER_DEG_LAT * Math.cos((origin.lat * Math.PI) / 180);
  return {
    lat: origin.lat + xy.y / METERS_PER_DEG_LAT,
    lng: origin.lng + xy.x / mLng
  };
}

/**
 * @param {Array<{lat:number,lng:number}>} pts
 * @returns {Array<{lat:number,lng:number}>}
 */
function normalizeRing(pts) {
  const out = (pts || [])
    .map((p) => ({ lat: Number(p.lat), lng: Number(p.lng) }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  if (out.length < 3) return [];
  const first = out[0];
  const last = out[out.length - 1];
  if (first.lat !== last.lat || first.lng !== last.lng) out.push({ ...first });
  return out;
}

/**
 * Estende i capi della linea oltre il bounding box del poligono.
 * @param {Array<{lat:number,lng:number}>} line
 * @param {Array<{lat:number,lng:number}>} poly
 * @param {number} [extraM]
 */
export function estendiLineaOltrePoligono(line, poly, extraM = 80) {
  if (!Array.isArray(line) || line.length < 2) return [];
  const pts = line.map((p) => ({ lat: Number(p.lat), lng: Number(p.lng) }));
  const origin = pts[0];
  const xy = pts.map((p) => toXY(p, origin));

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of poly || []) {
    const q = toXY(p, origin);
    minX = Math.min(minX, q.x);
    maxX = Math.max(maxX, q.x);
    minY = Math.min(minY, q.y);
    maxY = Math.max(maxY, q.y);
  }
  const diag = Math.hypot(maxX - minX, maxY - minY) + extraM;

  const first = xy[0];
  const second = xy[1];
  const d0x = first.x - second.x;
  const d0y = first.y - second.y;
  const len0 = Math.hypot(d0x, d0y) || 1;
  const start = {
    x: first.x + (d0x / len0) * diag,
    y: first.y + (d0y / len0) * diag
  };

  const last = xy[xy.length - 1];
  const prev = xy[xy.length - 2];
  const d1x = last.x - prev.x;
  const d1y = last.y - prev.y;
  const len1 = Math.hypot(d1x, d1y) || 1;
  const end = {
    x: last.x + (d1x / len1) * diag,
    y: last.y + (d1y / len1) * diag
  };

  return [fromXY(start, origin), ...pts, fromXY(end, origin)];
}

/**
 * Trasforma la polilinea in una striscia sottile (poligono chiuso [lng,lat]).
 * @param {Array<{lat:number,lng:number}>} line
 * @param {number} halfWidthM
 * @returns {Array<[number,number]>|null}
 */
export function lineaComeStriscia(line, halfWidthM = HALF_STRIP_M) {
  if (!Array.isArray(line) || line.length < 2) return null;
  const origin = line[0];
  const xy = line.map((p) => toXY(p, origin));
  const left = [];
  const right = [];

  for (let i = 0; i < xy.length; i += 1) {
    let dx;
    let dy;
    if (i === 0) {
      dx = xy[1].x - xy[0].x;
      dy = xy[1].y - xy[0].y;
    } else if (i === xy.length - 1) {
      dx = xy[i].x - xy[i - 1].x;
      dy = xy[i].y - xy[i - 1].y;
    } else {
      dx = xy[i + 1].x - xy[i - 1].x;
      dy = xy[i + 1].y - xy[i - 1].y;
    }
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * halfWidthM;
    const ny = (dx / len) * halfWidthM;
    left.push({ x: xy[i].x + nx, y: xy[i].y + ny });
    right.push({ x: xy[i].x - nx, y: xy[i].y - ny });
  }

  const ringXy = left.concat(right.reverse());
  const ring = ringXy.map((p) => {
    const ll = fromXY(p, origin);
    return [ll.lng, ll.lat];
  });
  const first = ring[0];
  ring.push([first[0], first[1]]);
  if (ring.length < 4) return null;
  return ring;
}

/**
 * Converte MultiPolygon polygon-clipping → elenco anelli {lat,lng} (solo esterni).
 * @param {*} multi
 * @returns {Array<Array<{lat:number,lng:number}>>}
 */
export function multiToRings(multi) {
  if (!Array.isArray(multi)) return [];
  const rings = [];
  for (const poly of multi) {
    if (!Array.isArray(poly) || !poly[0] || poly[0].length < 4) continue;
    const ring = poly[0].map(([lng, lat]) => ({ lat: Number(lat), lng: Number(lng) }));
    const norm = normalizeRing(ring);
    if (norm.length >= 4 && areaAnelloM2(norm) > 0) rings.push(norm);
  }
  return rings;
}

/**
 * Centroide grezzo (media vertici, senza chiusura duplicata).
 * @param {Array<{lat:number,lng:number}>} coords
 */
export function centroideCoords(coords) {
  const pts = (coords || []).slice();
  if (pts.length > 1) {
    const a = pts[0];
    const b = pts[pts.length - 1];
    if (a.lat === b.lat && a.lng === b.lng) pts.pop();
  }
  if (!pts.length) return null;
  let lat = 0;
  let lng = 0;
  for (const p of pts) {
    lat += p.lat;
    lng += p.lng;
  }
  return { lat: lat / pts.length, lng: lng / pts.length };
}

/**
 * Taglia il poligono con una linea (≥2 punti).
 * @param {Array<{lat:number,lng:number}>} polygonCoords
 * @param {Array<{lat:number,lng:number}>} linePoints
 * @param {object} [pcLib]
 * @returns {Promise<{ ok: true, parti: Array<{polygonCoords,superficieHa,coordinate}>, areaOriginaleHa: number }|{ ok: false, error: string }>}
 */
export async function dividiPoligonoConLinea(polygonCoords, linePoints, pcLib) {
  const poly = normalizeRing(polygonCoords);
  if (poly.length < 4) {
    return { ok: false, error: MESSAGGIO_LINEA_NON_TAGLIA };
  }
  if (!Array.isArray(linePoints) || linePoints.length < 2) {
    return { ok: false, error: MESSAGGIO_LINEA_NON_TAGLIA };
  }

  const areaOriginaleHa = areaHa(poly);
  if (!(areaOriginaleHa > MIN_AREA_HA)) {
    return { ok: false, error: MESSAGGIO_LINEA_NON_TAGLIA };
  }

  const pc = pcLib || (await loadPolygonClipping());
  if (!pc || typeof pc.difference !== 'function') {
    return { ok: false, error: 'Calcolo del taglio non disponibile' };
  }

  const extended = estendiLineaOltrePoligono(linePoints, poly);
  const strip = lineaComeStriscia(extended, HALF_STRIP_M);
  const polyRing = anelloClipLngLat(poly);
  if (!strip || !polyRing) {
    return { ok: false, error: MESSAGGIO_LINEA_NON_TAGLIA };
  }

  // La striscia deve davvero tagliare il poligono (intersezione non vuota)
  let stripHit;
  try {
    stripHit = pc.intersection([[polyRing]], [[strip]]);
  } catch (_) {
    return { ok: false, error: MESSAGGIO_LINEA_NON_TAGLIA };
  }
  if (!multiToRings(stripHit).length) {
    return { ok: false, error: MESSAGGIO_LINEA_NON_TAGLIA };
  }

  let diff;
  try {
    diff = pc.difference([[polyRing]], [[strip]]);
  } catch (_) {
    return { ok: false, error: MESSAGGIO_LINEA_NON_TAGLIA };
  }

  const rings = multiToRings(diff);
  if (rings.length < 2) {
    return { ok: false, error: MESSAGGIO_LINEA_NON_TAGLIA };
  }

  // Se il taglio produce più di 2 pezzi (poligoni concavi), tieni i due più grandi
  const parti = rings
    .map((ring) => {
      const superficieHa = areaHa(ring);
      return {
        polygonCoords: ring,
        superficieHa,
        coordinate: centroideCoords(ring)
      };
    })
    .filter((p) => p.superficieHa > MIN_AREA_HA)
    .sort((a, b) => b.superficieHa - a.superficieHa);

  if (parti.length < 2) {
    return { ok: false, error: MESSAGGIO_LINEA_NON_TAGLIA };
  }

  const due = parti.slice(0, 2);
  // Un taglio vero lascia due pezzi entrambi nettamente più piccoli dell'originale
  if (
    due[0].superficieHa > areaOriginaleHa * 0.98 ||
    due[1].superficieHa > areaOriginaleHa * 0.98
  ) {
    return { ok: false, error: MESSAGGIO_LINEA_NON_TAGLIA };
  }
  const somma = due[0].superficieHa + due[1].superficieHa;
  const relErr = Math.abs(somma - areaOriginaleHa) / areaOriginaleHa;
  // La striscia toglie un filo d'erba: tolleranza un po' più larga del test di somma
  if (relErr > 0.05) {
    return { ok: false, error: MESSAGGIO_LINEA_NON_TAGLIA };
  }

  return { ok: true, parti: due, areaOriginaleHa };
}

/**
 * Costruisce update del terreno originale (parte più grande) e payload del nuovo.
 * @param {object} terreno - terreno originale
 * @param {{ polygonCoords, superficieHa, coordinate }} parteGrande
 * @param {{ polygonCoords, superficieHa, coordinate }} parteNuova
 * @param {{ nomeGrande?: string, colturaGrande?: string|null, nomeNuovo: string, colturaNuova?: string|null, colturaCategoriaGrande?: string|null, colturaCategoriaNuova?: string|null, now?: Date|string }} meta
 */
export function buildPayloadsDividiTerreno(terreno, parteGrande, parteNuova, meta = {}) {
  const now = meta.now || new Date().toISOString();
  const nomeOriginale = (terreno && terreno.nome) || 'Terreno';
  const nomeGrande =
    meta.nomeGrande != null && String(meta.nomeGrande).trim()
      ? String(meta.nomeGrande).trim()
      : nomeOriginale;
  const nomeNuovo = String(meta.nomeNuovo || '').trim();
  if (!nomeNuovo) {
    throw new Error('Serve un nome per la parte nuova');
  }

  const updatesOriginale = {
    polygonCoords: parteGrande.polygonCoords,
    superficie: Number(parteGrande.superficieHa.toFixed(4)),
    coordinate: parteGrande.coordinate,
    nome: nomeGrande
  };

  const colturaPrima = terreno.coltura || null;
  const colturaGrande =
    meta.colturaGrande !== undefined ? meta.colturaGrande || null : colturaPrima;
  if (colturaGrande !== colturaPrima) {
    const storico = aggiornaStoricoColture(
      terreno,
      {
        coltura: colturaGrande,
        colturaCategoria:
          meta.colturaCategoriaGrande !== undefined
            ? meta.colturaCategoriaGrande
            : terreno.colturaCategoria || null
      },
      now
    );
    updatesOriginale.coltura = storico.coltura;
    updatesOriginale.colturaCategoria = storico.colturaCategoria;
    updatesOriginale.colturaDal = storico.colturaDal;
    updatesOriginale.storicoColture = storico.storicoColture;
  } else if (meta.colturaGrande !== undefined) {
    updatesOriginale.coltura = colturaGrande;
  }

  const dataLabel = formatDataBreve(now);
  const nuovo = {
    nome: nomeNuovo,
    superficie: Number(parteNuova.superficieHa.toFixed(4)),
    polygonCoords: parteNuova.polygonCoords,
    coordinate: parteNuova.coordinate,
    coltura: meta.colturaNuova !== undefined ? meta.colturaNuova : null,
    colturaCategoria:
      meta.colturaCategoriaNuova !== undefined ? meta.colturaCategoriaNuova : null,
    colturaDal: now,
    storicoColture: [],
    podere: terreno.podere || null,
    tipoPossesso: terreno.tipoPossesso || 'proprieta',
    dataScadenzaAffitto: terreno.dataScadenzaAffitto || null,
    tipoCampo: terreno.tipoCampo || null,
    comuneCatastale: terreno.comuneCatastale || null,
    foglio: terreno.foglio ?? null,
    particella: terreno.particella ?? null,
    subalterno: terreno.subalterno ?? null,
    idPcg: terreno.idPcg || null,
    idAppezzamentoPcg: terreno.idAppezzamentoPcg || null,
    note: `Diviso da “${nomeOriginale}” il ${dataLabel}`,
    stato: 'attivo'
  };

  return { updatesOriginale, nuovo };
}

/**
 * @param {Date|string} value
 */
function formatDataBreve(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value || '');
  const gg = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${gg}/${mm}/${yyyy}`;
}

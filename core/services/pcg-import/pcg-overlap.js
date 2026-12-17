/**
 * Sovrapposizione aree appezzamento PCG ↔ terreno GFV.
 * @module core/services/pcg-import/pcg-overlap
 */

import { loadPolygonClipping } from '../zone-lavorate-area.js?v=2026-10-20a';
import { SOGLIA_SOVRAPPOSIZIONE } from './pcg-constants.js';

const EARTH_RADIUS_M = 6378137;

/**
 * @param {Array<{lat:number,lng:number}>} ring
 * @returns {number} m²
 */
export function areaAnelloM2(ring) {
  const pts = (ring || []).slice();
  if (pts.length > 1) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (first.lat === last.lat && first.lng === last.lng) pts.pop();
  }
  if (pts.length < 3) return 0;
  let total = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    total +=
      toRad(p2.lng - p1.lng) *
      (2 + Math.sin(toRad(p1.lat)) + Math.sin(toRad(p2.lat)));
  }
  return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

/**
 * @param {Array<{lat:number,lng:number}>} coords
 * @returns {number} ettari
 */
export function areaHa(coords) {
  return areaAnelloM2(coords) / 10000;
}

/**
 * @param {Array<{lat:number,lng:number}>} coords
 * @returns {Array<[number,number]>|null} anello [lng,lat] chiuso
 */
export function anelloClipLngLat(coords) {
  if (!Array.isArray(coords) || coords.length < 3) return null;
  const ring = coords.map((c) => [Number(c.lng), Number(c.lat)]);
  if (ring.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return null;
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) ring.push([first[0], first[1]]);
  if (ring.length < 4) return null;
  return ring;
}

/**
 * Quota della superficie di `coordsA` che cade dentro `coordsB` (0..1).
 * @param {Array<{lat:number,lng:number}>} coordsA
 * @param {Array<{lat:number,lng:number}>} coordsB
 * @param {object} [pc]
 * @returns {Promise<number>}
 */
export async function overlapFractionAInsideB(coordsA, coordsB, pc) {
  const polyA = anelloClipLngLat(coordsA);
  const polyB = anelloClipLngLat(coordsB);
  if (!polyA || !polyB) return 0;

  const areaA = areaAnelloM2(coordsA);
  if (areaA <= 0) return 0;

  const lib = pc || (await loadPolygonClipping());
  if (!lib || typeof lib.intersection !== 'function') {
    throw new Error('Calcolo sovrapposizione non disponibile');
  }

  let inter;
  try {
    inter = lib.intersection([[polyA]], [[polyB]]);
  } catch (_) {
    return 0;
  }

  const interHa = areaMultiHa(inter);
  const fraction = (interHa * 10000) / areaA;
  if (!Number.isFinite(fraction) || fraction <= 0) return 0;
  return Math.min(1, fraction);
}

/**
 * Terreni GFV con ≥ soglia della loro area dentro l'appezzamento.
 * @param {object} appezzamento
 * @param {Array<object>} terreni - { id, nome, polygonCoords, superficie?, clienteId?, stato? }
 * @param {number} [soglia]
 * @returns {Promise<Array<{ terreno: object, fraction: number }>>}
 */
export async function findTerreniSovrapposti(appezzamento, terreni, soglia = SOGLIA_SOVRAPPOSIZIONE) {
  const appCoords = appezzamento?.polygonCoords;
  if (!appCoords || appCoords.length < 3) return [];

  const pc = await loadPolygonClipping();
  const hits = [];

  for (const terreno of terreni || []) {
    if (!terreno || terreno.clienteId) continue;
    if (terreno.stato === 'archiviato') continue;
    const coords = terreno.polygonCoords;
    if (!coords || coords.length < 3) continue;

    const fraction = await overlapFractionAInsideB(coords, appCoords, pc);
    if (fraction >= soglia) {
      hits.push({ terreno, fraction });
    }
  }

  hits.sort((a, b) => b.fraction - a.fraction);
  return hits;
}

function areaMultiHa(multi) {
  if (!Array.isArray(multi)) return 0;
  let m2 = 0;
  multi.forEach((poly) => {
    if (!Array.isArray(poly) || poly.length === 0) return;
    const esterno = (poly[0] || []).map(([lng, lat]) => ({ lat: Number(lat), lng: Number(lng) }));
    m2 += areaAnelloM2(esterno);
    for (let i = 1; i < poly.length; i += 1) {
      const buco = (poly[i] || []).map(([lng, lat]) => ({ lat: Number(lat), lng: Number(lng) }));
      m2 -= areaAnelloM2(buco);
    }
  });
  return Math.max(0, m2) / 10000;
}

function toRad(degrees) {
  return (Number(degrees) * Math.PI) / 180;
}

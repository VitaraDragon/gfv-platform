/**
 * @vitest-environment node
 * Taglio poligono «Dividi terreno».
 */

import { describe, test, expect } from 'vitest';
import polygonClipping from 'polygon-clipping';
import {
  dividiPoligonoConLinea,
  buildPayloadsDividiTerreno,
  MESSAGGIO_LINEA_NON_TAGLIA,
  MESSAGGIO_TAGLIO_PIU_DI_DUE,
  MAX_AREA_REL_ERR
} from '../core/services/terreno-dividi.js';

function shiftMeters(origin, eastM, northM) {
  const mLng = 111320 * Math.cos((origin.lat * Math.PI) / 180);
  return {
    lat: origin.lat + northM / 111320,
    lng: origin.lng + eastM / mLng
  };
}

function squareAround(center, halfM) {
  const corners = [
    shiftMeters(center, -halfM, -halfM),
    shiftMeters(center, halfM, -halfM),
    shiftMeters(center, halfM, halfM),
    shiftMeters(center, -halfM, halfM)
  ];
  return corners.concat([corners[0]]);
}

/**
 * Terreno a U (metri relativi al centro): due bracci e base.
 * Taglio orizzontale attraverso i bracci → 3 pezzi; verticale al centro → 2.
 */
function uShapeAround(center) {
  const pts = [
    shiftMeters(center, -50, -50),
    shiftMeters(center, 50, -50),
    shiftMeters(center, 50, 50),
    shiftMeters(center, 30, 50),
    shiftMeters(center, 30, -10),
    shiftMeters(center, -30, -10),
    shiftMeters(center, -30, 50),
    shiftMeters(center, -50, 50)
  ];
  return pts.concat([pts[0]]);
}

describe('Dividi terreno — geometria', () => {
  const center = { lat: 44.2768, lng: 11.7891 };
  const half = 50; // ~1 ha
  const square = squareAround(center, half);

  test('taglio di un quadrato: due parti, somma ≈ originale (<0,5%)', async () => {
    const line = [
      shiftMeters(center, -half - 10, 0),
      shiftMeters(center, half + 10, 0)
    ];
    const result = await dividiPoligonoConLinea(square, line, polygonClipping);
    expect(result.ok).toBe(true);
    expect(result.parti).toHaveLength(2);
    const somma = result.parti[0].superficieHa + result.parti[1].superficieHa;
    const rel = Math.abs(somma - result.areaOriginaleHa) / result.areaOriginaleHa;
    expect(rel).toBeLessThan(MAX_AREA_REL_ERR);
    expect(result.parti[0].superficieHa).toBeGreaterThanOrEqual(result.parti[1].superficieHa);
  });

  test('linea che non attraversa il terreno viene rifiutata', async () => {
    // Segmento corto tutto fuori, lontano dal bordo (niente estensione che rientri)
    const line = [
      shiftMeters(center, half + 200, half + 200),
      shiftMeters(center, half + 210, half + 200)
    ];
    const result = await dividiPoligonoConLinea(square, line, polygonClipping);
    expect(result.ok).toBe(false);
    expect(result.error).toBe(MESSAGGIO_LINEA_NON_TAGLIA);
  });

  test('parte più grande tiene l’id originale (payload)', async () => {
    const line = [
      shiftMeters(center, -half - 10, 10),
      shiftMeters(center, half + 10, 10)
    ];
    const result = await dividiPoligonoConLinea(square, line, polygonClipping);
    expect(result.ok).toBe(true);
    const [grande, nuova] = result.parti;
    const terreno = {
      id: 'orig-1',
      nome: 'sangiovese casetti',
      coltura: 'Vite da Vino',
      podere: 'Casetti',
      tipoPossesso: 'proprieta',
      comuneCatastale: 'Brisighella',
      foglio: '5',
      particella: '7',
      idPcg: 'pcg',
      idAppezzamentoPcg: '71',
      canoneAffitto: 100,
      storicoColture: [{ coltura: 'vecchia' }],
      vendemmiaMeccanica: { 2025: { inPiano: true } }
    };
    const { updatesOriginale, nuovo } = buildPayloadsDividiTerreno(terreno, grande, nuova, {
      nomeNuovo: 'trebbiano',
      colturaNuova: 'Vite da Vino',
      now: '2026-12-17T10:00:00.000Z'
    });
    expect(updatesOriginale.polygonCoords).toBe(grande.polygonCoords);
    expect(nuovo.nome).toBe('trebbiano');
    expect(nuovo.comuneCatastale).toBe('Brisighella');
    expect(nuovo.foglio).toBe('5');
    expect(nuovo.particella).toBe('7');
    expect(nuovo.idAppezzamentoPcg).toBe('71');
    expect(nuovo.canoneAffitto).toBeUndefined();
    expect(nuovo.storicoColture).toEqual([]);
    expect(nuovo.vendemmiaMeccanica).toBeUndefined();
    expect(nuovo.note).toContain('Diviso da “sangiovese casetti”');
    expect(nuovo.note).toContain('17/12/2026');
    // L'id originale non cambia: il service aggiorna lo stesso doc
    expect(terreno.id).toBe('orig-1');
  });

  test('divisione ripetuta: somma delle tre superfici ≈ originale', async () => {
    const line1 = [
      shiftMeters(center, -half - 10, 0),
      shiftMeters(center, half + 10, 0)
    ];
    const first = await dividiPoligonoConLinea(square, line1, polygonClipping);
    expect(first.ok).toBe(true);
    const [g1, p1] = first.parti;

    // Taglia di nuovo la parte più grande
    const c2 = g1.coordinate;
    const bboxHalf = Math.sqrt(g1.superficieHa * 10000) / 2 + 20;
    const line2b = [
      shiftMeters(c2, 0, -bboxHalf),
      shiftMeters(c2, 0, bboxHalf)
    ];
    const second = await dividiPoligonoConLinea(g1.polygonCoords, line2b, polygonClipping);
    expect(second.ok).toBe(true);
    const [g2, p2] = second.parti;
    const somma3 = g2.superficieHa + p2.superficieHa + p1.superficieHa;
    const orig = first.areaOriginaleHa;
    const rel = Math.abs(somma3 - orig) / orig;
    expect(rel).toBeLessThan(0.02);
  });

  test('striscia stretta (~3% area) si può separare', async () => {
    // Taglio vicino al bordo sud: pezzo piccolo ~3%
    const y = -half + half * 0.06; // ~3% della altezza dal bordo
    const line = [
      shiftMeters(center, -half - 10, y),
      shiftMeters(center, half + 10, y)
    ];
    const result = await dividiPoligonoConLinea(square, line, polygonClipping);
    expect(result.ok).toBe(true);
    const piccola = result.parti[1];
    const quota = piccola.superficieHa / result.areaOriginaleHa;
    expect(quota).toBeGreaterThan(0.01);
    expect(quota).toBeLessThan(0.08);
  });

  test('terreno a U tagliato in 3 pezzi: rifiutato con messaggio dedicato', async () => {
    const u = uShapeAround(center);
    // Orizzontale attraverso i due bracci → tre pezzi
    const line = [
      shiftMeters(center, -60, 20),
      shiftMeters(center, 60, 20)
    ];
    const result = await dividiPoligonoConLinea(u, line, polygonClipping);
    expect(result.ok).toBe(false);
    expect(result.error).toBe(MESSAGGIO_TAGLIO_PIU_DI_DUE);
  });

  test('terreno a U tagliato in 2 pezzi: accettato, somma ≈ originale', async () => {
    const u = uShapeAround(center);
    // Verticale al centro: separa i due bracci lasciando la base su un lato → 2 pezzi
    const line = [
      shiftMeters(center, 0, -60),
      shiftMeters(center, 0, 60)
    ];
    const result = await dividiPoligonoConLinea(u, line, polygonClipping);
    expect(result.ok).toBe(true);
    expect(result.parti).toHaveLength(2);
    const somma = result.parti[0].superficieHa + result.parti[1].superficieHa;
    const rel = Math.abs(somma - result.areaOriginaleHa) / result.areaOriginaleHa;
    expect(rel).toBeLessThan(MAX_AREA_REL_ERR);
  });
});

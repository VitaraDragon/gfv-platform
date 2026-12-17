/**
 * @vitest-environment node
 * Import Piano Colturale Grafico (CAA) — test mirati.
 */

import { describe, test, expect, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

vi.mock('../core/services/firebase-service.js', () => ({
  getCollectionData: vi.fn(),
  getDocumentData: vi.fn(),
  createDocument: vi.fn(),
  updateDocument: vi.fn(),
  deleteDocument: vi.fn(),
  timestampToDate: (t) => (t?.toDate ? t.toDate() : t ? new Date(t) : null),
  dateToTimestamp: (d) => d
}));

vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: vi.fn(() => 'tenant-test'),
  getCurrentUser: vi.fn(() => ({ uid: 'u1' }))
}));

vi.mock('../core/services/plan-limits-service.js', () => ({
  assertCanCreateTerreno: vi.fn(async () => ({ ok: true }))
}));

vi.mock('../core/services/terreni-service.js', () => ({
  getTerreno: vi.fn(),
  createTerreno: vi.fn(),
  updateTerreno: vi.fn(),
  getAllTerreni: vi.fn()
}));

import { Terreno } from '../core/models/Terreno.js';
import {
  detectCrs,
  toWgs84,
  parsePianoColturaleFile,
  parseElencoParticelle,
  abbinaParticelleAdAppezzamenti,
  buildProposteImport,
  buildNuovoTerrenoPayload,
  buildUpdatePayloadFromEsistente,
  contaAzioniSelezionate,
  mapColturaCaaToGfv,
  proponiNomeTerreno,
  AZIONE_NUOVO,
  AZIONE_ABBINA,
  AZIONE_IGNORA,
  AZIONE_CONTROLLA
} from '../core/services/pcg-import/index.js';
import { overlapFractionAInsideB, areaHa } from '../core/services/pcg-import/pcg-overlap.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(__dirname, 'fixtures', 'pcg');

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

describe('PCG CRS', () => {
  test('riconosce EPSG:3003 da crs GeoJSON', () => {
    expect(detectCrs({ type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::3003' } })).toBe(
      'EPSG:3003'
    );
  });

  test('conversione 3003 → WGS84: centro piano ≈ 44.2768 / 11.7891', async () => {
    // Punto Monte Mario zone 1 corrispondente al centro del fixture
    const { lat, lng } = await toWgs84(1722605.1260253028, 4906417.39079318, 'EPSG:3003');
    expect(lat).toBeCloseTo(44.2768, 3);
    expect(lng).toBeCloseTo(11.7891, 3);
  });
});

describe('PCG lettura file mappa', () => {
  test('legge GeoJSON e produce appezzamenti WGS84', async () => {
    const buf = fs.readFileSync(path.join(FIX, 'piano-anonimo.geojson'));
    const result = await parsePianoColturaleFile(buf, { fileName: 'piano-anonimo.geojson' });
    expect(result.source).toBe('geojson');
    expect(result.crs).toBe('EPSG:3003');
    expect(result.appezzamenti.length).toBe(4);
    const a74 = result.appezzamenti.find((a) => a.idAppezzamento === '74');
    expect(a74).toBeTruthy();
    expect(a74.colturaCodice).toBe('1521');
    expect(a74.superficieGrafica).toBeCloseTo(1.0941, 4);
    expect(a74.coordinate.lat).toBeCloseTo(44.2768, 2);
    expect(a74.coordinate.lng).toBeCloseTo(11.7891, 2);
    expect(a74.polygonCoords.length).toBeGreaterThanOrEqual(4);
  });

  test('legge lo zip e ottiene gli stessi appezzamenti del file di testo', async () => {
    const geo = await parsePianoColturaleFile(
      fs.readFileSync(path.join(FIX, 'piano-anonimo.geojson')),
      { fileName: 'piano-anonimo.geojson' }
    );
    const zip = await parsePianoColturaleFile(
      fs.readFileSync(path.join(FIX, 'piano-anonimo.zip')),
      { fileName: 'piano-anonimo.zip' }
    );
    expect(zip.source).toBe('shapefile');
    const idsGeo = geo.appezzamenti.map((a) => a.idAppezzamento).sort();
    const idsZip = zip.appezzamenti.map((a) => a.idAppezzamento).sort();
    expect(idsZip).toEqual(idsGeo);
    for (const id of idsGeo) {
      const a = geo.appezzamenti.find((x) => x.idAppezzamento === id);
      const b = zip.appezzamenti.find((x) => x.idAppezzamento === id);
      expect(b.coordinate.lat).toBeCloseTo(a.coordinate.lat, 3);
      expect(b.coordinate.lng).toBeCloseTo(a.coordinate.lng, 3);
      expect(b.colturaCodice).toBe(a.colturaCodice);
    }
  });

  test('file sbagliato: messaggio chiaro, niente crash', async () => {
    await expect(
      parsePianoColturaleFile(Buffer.from('ciao questo non è una mappa'), {
        fileName: 'note.txt'
      })
    ).rejects.toThrow(/non sembra il piano colturale/i);
  });
});

describe('PCG particelle', () => {
  test('legge csv e abbina per coltura + superficie', async () => {
    const geo = await parsePianoColturaleFile(
      fs.readFileSync(path.join(FIX, 'piano-anonimo.geojson')),
      { fileName: 'piano.geojson' }
    );
    const particelle = await parseElencoParticelle(
      fs.readFileSync(path.join(FIX, 'particelle-anonime.csv')),
      { fileName: 'particelle.csv' }
    );
    expect(particelle.length).toBe(4);
    const apps = abbinaParticelleAdAppezzamenti(geo.appezzamenti, particelle);
    const a74 = apps.find((a) => a.idAppezzamento === '74');
    expect(a74.comuneCatastale).toBe('Faenza');
    expect(String(a74.foglio)).toBe('183');
    expect(String(a74.particella)).toBe('44');

    // 95 = somma 0.9+0.6
    const a95 = apps.find((a) => a.idAppezzamento === '95');
    expect(a95.comuneCatastale).toBe('Faenza');
    expect(String(a95.foglio)).toBe('184');
    expect(Array.isArray(a95.particella) ? a95.particella.sort() : [a95.particella]).toEqual([
      '10',
      '11'
    ]);
  });
});

describe('PCG colture e nomi', () => {
  test('1521 VITE → Vite da Vino; 2161 → Prato', () => {
    expect(mapColturaCaaToGfv('1521 VITE', ['Vite da Vino', 'Prato'])).toBe('Vite da Vino');
    expect(mapColturaCaaToGfv('2161 PRATO POLIFITA', ['Vite da Vino', 'Prato'])).toBe('Prato');
  });

  test('nome proposto con comune e particelle', () => {
    expect(
      proponiNomeTerreno({
        colturaGfv: 'Vite da Vino',
        comune: 'Faenza',
        foglio: '183',
        particella: '44'
      })
    ).toBe('Vite Faenza fg. 183 part. 44');
  });
});

describe('PCG sovrapposizione e proposte', () => {
  test('già presente / nuovo / da ignorare / da controllare', async () => {
    const center74 = { lat: 44.2768, lng: 11.7891 };
    const center73 = shiftMeters(center74, 250, 0);
    const half74 = Math.sqrt(1.0941 * 10000) / 2;
    const half73 = Math.sqrt(0.85 * 10000) / 2;

    const appezzamenti = [
      {
        idAppezzamento: '74',
        colturaRaw: '1521 VITE',
        colturaCodice: '1521',
        superficieGrafica: 1.0941,
        polygonCoords: squareAround(center74, half74),
        coordinate: center74
      },
      {
        idAppezzamento: '73',
        colturaRaw: '1521 VITE',
        colturaCodice: '1521',
        superficieGrafica: 0.85,
        polygonCoords: squareAround(center73, half73),
        coordinate: center73
      },
      {
        idAppezzamento: '99',
        colturaRaw: '1524 MARGINI',
        colturaCodice: '1524',
        superficieGrafica: 0.12,
        polygonCoords: squareAround(shiftMeters(center74, 0, 250), 20),
        coordinate: shiftMeters(center74, 0, 250)
      },
      {
        idAppezzamento: '71',
        colturaRaw: '1521 VITE',
        colturaCodice: '1521',
        superficieGrafica: 2.0,
        polygonCoords: squareAround(shiftMeters(center74, -400, 0), 80),
        coordinate: shiftMeters(center74, -400, 0)
      }
    ];

    const terreni = [
      {
        id: 't-pinot',
        nome: 'pinot',
        polygonCoords: squareAround(center73, half73 * 0.9)
      },
      {
        id: 't-cas',
        nome: 'sangiovese casetti',
        polygonCoords: squareAround(shiftMeters(center74, -420, -30), 40)
      },
      {
        id: 't-treb',
        nome: 'trebbiano',
        polygonCoords: squareAround(shiftMeters(center74, -380, 30), 40)
      }
    ];

    // Entrambi casetti e trebbiano ≥60% dentro 71
    const fCas = await overlapFractionAInsideB(
      terreni[1].polygonCoords,
      appezzamenti[3].polygonCoords
    );
    const fTreb = await overlapFractionAInsideB(
      terreni[2].polygonCoords,
      appezzamenti[3].polygonCoords
    );
    expect(fCas).toBeGreaterThanOrEqual(0.6);
    expect(fTreb).toBeGreaterThanOrEqual(0.6);

    const proposte = await buildProposteImport(appezzamenti, terreni, {
      colture: ['Vite da Vino']
    });

    const p74 = proposte.find((p) => p.idAppezzamento === '74');
    const p73 = proposte.find((p) => p.idAppezzamento === '73');
    const p99 = proposte.find((p) => p.idAppezzamento === '99');
    const p71 = proposte.find((p) => p.idAppezzamento === '71');

    expect(p74.azione).toBe(AZIONE_NUOVO);
    expect(p74.etichettaProposta).toMatch(/nuovo terreno/i);

    expect(p73.azione).toBe(AZIONE_ABBINA);
    expect(p73.terrenoNome).toBe('pinot');
    expect(p73.etichettaProposta).toMatch(/già presente: pinot/i);

    expect(p99.azione).toBe(AZIONE_IGNORA);
    expect(p99.selezionato).toBe(false);

    expect(p71.azione).toBe(AZIONE_CONTROLLA);
    expect(p71.candidati.length).toBeGreaterThanOrEqual(2);
  });

  test('terreni cliente e archiviati esclusi dal match', async () => {
    const center = { lat: 44.2768, lng: 11.7891 };
    const poly = squareAround(center, 50);
    const proposte = await buildProposteImport(
      [
        {
          idAppezzamento: '1',
          colturaRaw: '1521 VITE',
          colturaCodice: '1521',
          superficieGrafica: 1,
          polygonCoords: poly
        }
      ],
      [
        { id: 'c1', nome: 'cliente', clienteId: 'cli', polygonCoords: poly },
        { id: 'a1', nome: 'archivio', stato: 'archiviato', polygonCoords: poly }
      ]
    );
    expect(proposte[0].azione).toBe(AZIONE_NUOVO);
  });
});

describe('PCG salvataggio / modello', () => {
  test('campi nuovi sul Terreno restano in update; vecchi senza campi restano validi', () => {
    const vecchio = new Terreno({ id: '1', nome: 'pinot', superficie: 1 });
    expect(vecchio.validate().valid).toBe(true);
    expect(vecchio.comuneCatastale).toBeNull();

    const nuovo = new Terreno({
      id: '2',
      nome: 'Vite Faenza',
      superficie: 1.09,
      comuneCatastale: 'Faenza',
      foglio: '183',
      particella: '44',
      idAppezzamentoPcg: '74'
    });
    expect(nuovo.validate().valid).toBe(true);

    vecchio.update({
      comuneCatastale: 'Faenza',
      foglio: '183',
      particella: '44',
      idAppezzamentoPcg: '74',
      idPcg: null,
      subalterno: null
    });
    expect(vecchio.comuneCatastale).toBe('Faenza');
    expect(vecchio.foglio).toBe('183');
    expect(vecchio.particella).toBe('44');
    expect(vecchio.idAppezzamentoPcg).toBe('74');
  });

  test('payload nuovo terreno include confini e catastali', () => {
    const payload = buildNuovoTerrenoPayload({
      nome: 'Vite Faenza fg. 183 part. 44',
      superficieGrafica: 1.0941,
      polygonCoords: [{ lat: 1, lng: 2 }],
      coordinate: { lat: 1, lng: 2 },
      colturaGfv: 'Vite da Vino',
      comuneCatastale: 'Faenza',
      foglio: '183',
      particella: '44',
      idAppezzamento: '74'
    });
    expect(payload.nome).toContain('Vite');
    expect(payload.idAppezzamentoPcg).toBe('74');
    expect(payload.polygonCoords).toHaveLength(1);
  });

  test('update di base non sovrascrive nome/superficie/confine esistenti', () => {
    const esistente = new Terreno({
      id: 't1',
      nome: 'pinot',
      superficie: 0.9,
      polygonCoords: squareAround({ lat: 44.27, lng: 11.78 }, 40)
    });
    const updates = buildUpdatePayloadFromEsistente(
      {
        terrenoId: 't1',
        comuneCatastale: 'Faenza',
        foglio: '183',
        particella: '50',
        idAppezzamento: '73',
        nome: 'altro nome',
        superficieGrafica: 9,
        polygonCoords: squareAround({ lat: 44.28, lng: 11.79 }, 50),
        overwriteNome: false,
        overwriteSuperficie: false,
        overwriteConfine: false,
        addCatastali: true,
        addConfineSeManca: true
      },
      esistente
    );

    expect(updates.comuneCatastale).toBe('Faenza');
    expect(updates.foglio).toBe('183');
    expect(updates.nome).toBeUndefined();
    expect(updates.superficie).toBeUndefined();
    expect(updates.polygonCoords).toBeUndefined();
  });

  test('nessuna azione di salvataggio se tutte deselezionate', () => {
    const c = contaAzioniSelezionate([
      { selezionato: false, azione: AZIONE_NUOVO },
      { selezionato: false, azione: AZIONE_ABBINA, terrenoId: 'x' }
    ]);
    expect(c.creati).toBe(0);
    expect(c.abbinati).toBe(0);
  });
});

describe('area helper', () => {
  test('areaHa di un quadrato ~1 ha', () => {
    const poly = squareAround({ lat: 44.2768, lng: 11.7891 }, 50);
    expect(areaHa(poly)).toBeCloseTo(1.0, 1);
  });
});

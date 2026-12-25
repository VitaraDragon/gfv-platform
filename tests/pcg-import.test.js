/**
 * @vitest-environment node
 * Import Piano Colturale Grafico (CAA) — test mirati.
 */

import { describe, test, expect, vi, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { JSDOM } from 'jsdom';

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
import JSZip from 'jszip';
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
  parseColturaCaa,
  proponiNomeTerreno,
  AZIONE_NUOVO,
  AZIONE_ABBINA,
  AZIONE_ABBINA_PIU,
  AZIONE_IGNORA,
  AZIONE_CONTROLLA,
  contaRiepilogoProposte,
  testoRiepilogoProposte,
  testoConteggioAbbinati,
  messaggioAppezzamentiSenzaTerreno,
  messaggioSuggerimentoDividiTerreno,
  elencoTerrenoIds,
  applyProposteImport,
  pickProp,
  normalizePropKey,
  MSG_PDF,
  MSG_NON_RICONOSCIUTO,
  preparaImportPcg,
  setXmlParser,
  resetXmlParser
} from '../core/services/pcg-import/index.js';
import { getTerreno, updateTerreno } from '../core/services/terreni-service.js';
import {
  togliZeriIniziali,
  capitalizzaComune,
  normalizeHeaderKey
} from '../core/services/pcg-import/pcg-parse-particelle.js';
import { overlapFractionAInsideB, areaHa } from '../core/services/pcg-import/pcg-overlap.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(__dirname, 'fixtures', 'pcg');

beforeAll(() => {
  const dom = new JSDOM('');
  setXmlParser((text) =>
    new dom.window.DOMParser().parseFromString(String(text || ''), 'application/xml')
  );
});

afterAll(() => {
  resetXmlParser();
});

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
  test('riconosce EPSG:3003 da crs GeoJSON e da .prj Monte Mario', () => {
    expect(detectCrs({ type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::3003' } })).toBe(
      'EPSG:3003'
    );
    expect(
      detectCrs('PROJCS["Monte Mario / Italy zone 1",GEOGCS["Monte Mario"...')
    ).toBe('EPSG:3003');
  });

  test('conversione 3003 → WGS84: centro piano ≈ 44.2768 / 11.7891', async () => {
    const { lat, lng } = await toWgs84(1722605.1260253028, 4906417.39079318, 'EPSG:3003');
    expect(lat).toBeCloseTo(44.2768, 3);
    expect(lng).toBeCloseTo(11.7891, 3);
  });
});

describe('PCG lettura file mappa (campi CAA reali)', () => {
  test('legge GeoJSON (ID_APPEZZ / COD_COLTUR / SUP_APPE) → 80 appezzamenti WGS84', async () => {
    const buf = fs.readFileSync(path.join(FIX, 'piano-anonimo.geojson'));
    const result = await parsePianoColturaleFile(buf, { fileName: 'piano-anonimo.geojson' });
    expect(result.source).toBe('geojson');
    expect(result.crs).toBe('EPSG:3003');
    expect(result.appezzamenti.length).toBe(80);
    const a1 = result.appezzamenti.find((a) => a.idAppezzamento === '1');
    expect(a1).toBeTruthy();
    expect(a1.colturaCodice).toBe('1524');
    expect(a1.coordinate.lat).toBeCloseTo(44.2768, 2);
    expect(a1.coordinate.lng).toBeCloseTo(11.7891, 2);
  });

  test('file compresso e file di testo: stessi 80 appezzamenti e stessi confini', async () => {
    const geo = await parsePianoColturaleFile(
      fs.readFileSync(path.join(FIX, 'piano-anonimo.geojson')),
      { fileName: 'piano-anonimo.geojson' }
    );
    const zip = await parsePianoColturaleFile(
      fs.readFileSync(path.join(FIX, 'piano-anonimo.zip')),
      { fileName: 'piano-anonimo.zip' }
    );
    expect(zip.source).toBe('shapefile');
    expect(zip.crs).toBe('EPSG:3003');
    expect(zip.appezzamenti.length).toBe(80);
    expect(geo.appezzamenti.length).toBe(80);

    const idsGeo = geo.appezzamenti.map((a) => a.idAppezzamento).sort((a, b) => Number(a) - Number(b));
    const idsZip = zip.appezzamenti.map((a) => a.idAppezzamento).sort((a, b) => Number(a) - Number(b));
    expect(idsZip).toEqual(idsGeo);

    for (const id of idsGeo) {
      const a = geo.appezzamenti.find((x) => x.idAppezzamento === id);
      const b = zip.appezzamenti.find((x) => x.idAppezzamento === id);
      expect(b.colturaCodice).toBe(a.colturaCodice);
      expect(b.superficieGrafica).toBeCloseTo(a.superficieGrafica, 4);
      expect(b.coordinate.lat).toBeCloseTo(a.coordinate.lat, 5);
      expect(b.coordinate.lng).toBeCloseTo(a.coordinate.lng, 5);
      expect(b.polygonCoords[0].lat).toBeCloseTo(a.polygonCoords[0].lat, 5);
      expect(b.polygonCoords[0].lng).toBeCloseTo(a.polygonCoords[0].lng, 5);
    }
  });

  test('file sbagliato: messaggio chiaro senza termini tecnici', async () => {
    await expect(
      parsePianoColturaleFile(Buffer.from('ciao questo non è una mappa'), {
        fileName: 'note.txt'
      })
    ).rejects.toThrow(MSG_NON_RICONOSCIUTO);
    await expect(
      parsePianoColturaleFile(Buffer.from('ciao questo non è una mappa'), {
        fileName: 'note.txt'
      })
    ).rejects.not.toThrow(/zip|kml|gml|geojson|crs/i);
  });

  test('PDF: messaggio dedicato senza sigle tecniche', async () => {
    const pdf = Buffer.from('%PDF-1.4 fake domanda');
    await expect(parsePianoColturaleFile(pdf, { fileName: 'domanda.pdf' })).rejects.toThrow(
      MSG_PDF
    );
    await expect(parsePianoColturaleFile(pdf, { fileName: 'domanda.bin' })).rejects.toThrow(
      MSG_PDF
    );
  });
});

describe('PCG KML / KMZ / GML', () => {
  const SAMPLE_RING =
    '11.7890,44.2767,0 11.7892,44.2767,0 11.7892,44.2769,0 11.7890,44.2769,0 11.7890,44.2767,0';

  function sampleKml({ extended = true, simpleData = false } = {}) {
    const dataBlock = simpleData
      ? `<ExtendedData><SchemaData>
          <SimpleData name="ID_APPEZZ">74</SimpleData>
          <SimpleData name="COD_COLTUR">1521 VITE</SimpleData>
          <SimpleData name="SUP_APPE">1.0941</SimpleData>
          <SimpleData name="VARIETA">Sangiovese</SimpleData>
        </SchemaData></ExtendedData>`
      : extended
        ? `<ExtendedData>
          <Data name="id_appezzamento"><value>74</value></Data>
          <Data name="cod_coltura"><value>1521 VITE</value></Data>
          <Data name="superficie_grafica"><value>1.0941</value></Data>
          <Data name="varieta"><value>Sangiovese</value></Data>
        </ExtendedData>`
        : '';
    return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <Placemark>
      <name>Appezzamento 74</name>
      ${dataBlock}
      <Polygon>
        <outerBoundaryIs><LinearRing><coordinates>${SAMPLE_RING}</coordinates></LinearRing></outerBoundaryIs>
      </Polygon>
    </Placemark>
  </Document>
</kml>`;
  }

  test('KML con ExtendedData: stesso risultato concettuale di GeoJSON', async () => {
    const result = await parsePianoColturaleFile(Buffer.from(sampleKml()), {
      fileName: 'piano.kml'
    });
    expect(result.source).toBe('kml');
    expect(result.crs).toBe('EPSG:4326');
    expect(result.appezzamenti.length).toBe(1);
    const a = result.appezzamenti[0];
    expect(a.idAppezzamento).toBe('74');
    expect(a.colturaCodice).toBe('1521');
    expect(a.superficieGrafica).toBeCloseTo(1.0941, 4);
    expect(a.varieta).toBe('Sangiovese');
    expect(a.coordinate.lat).toBeCloseTo(44.2768, 3);
    expect(a.coordinate.lng).toBeCloseTo(11.7891, 3);
  });

  test('KML con SimpleData', async () => {
    const result = await parsePianoColturaleFile(
      Buffer.from(sampleKml({ simpleData: true })),
      { fileName: 'piano.kml' }
    );
    expect(result.appezzamenti[0].idAppezzamento).toBe('74');
    expect(result.appezzamenti[0].colturaCodice).toBe('1521');
  });

  test('KMZ (archivio con doc.kml) → stesso appezzamento', async () => {
    const zip = new JSZip();
    zip.file('doc.kml', sampleKml());
    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    const result = await parsePianoColturaleFile(buf, { fileName: 'piano.kmz' });
    expect(result.source).toBe('kmz');
    expect(result.appezzamenti[0].idAppezzamento).toBe('74');
    expect(result.appezzamenti[0].colturaCodice).toBe('1521');
  });

  test('GML Polygon posList EPSG:3003', async () => {
    const gml = `<?xml version="1.0" encoding="UTF-8"?>
<gml:FeatureCollection xmlns:gml="http://www.opengis.net/gml/3.2"
  xmlns:f="http://example.it/pcg">
  <gml:featureMember>
    <f:Appezzamento>
      <f:id_appezz>74</f:id_appezz>
      <f:cod_coltura>1521 VITE</f:cod_coltura>
      <f:sup_appe>1.0941</f:sup_appe>
      <gml:Polygon srsName="urn:ogc:def:crs:EPSG::3003">
        <gml:exterior>
          <gml:LinearRing>
            <gml:posList>1722600 4906410 1722610 4906410 1722610 4906420 1722600 4906420 1722600 4906410</gml:posList>
          </gml:LinearRing>
        </gml:exterior>
      </gml:Polygon>
    </f:Appezzamento>
  </gml:featureMember>
</gml:FeatureCollection>`;
    const result = await parsePianoColturaleFile(Buffer.from(gml), { fileName: 'piano.gml' });
    expect(result.source).toBe('gml');
    expect(result.crs).toBe('EPSG:3003');
    expect(result.appezzamenti[0].idAppezzamento).toBe('74');
    expect(result.appezzamenti[0].colturaCodice).toBe('1521');
    expect(result.appezzamenti[0].coordinate.lat).toBeCloseTo(44.2768, 2);
    expect(result.appezzamenti[0].coordinate.lng).toBeCloseTo(11.7891, 2);
  });

  test('GML EPSG:4326 con lat/lon invertite (Italia)', async () => {
    const gml = `<?xml version="1.0" encoding="UTF-8"?>
<FeatureCollection xmlns:gml="http://www.opengis.net/gml">
  <featureMember>
    <Appezzamento>
      <id_parcella>10</id_parcella>
      <macrouso>1521 VITE</macrouso>
      <area_ha>0.5</area_ha>
      <gml:Polygon srsName="EPSG:4326">
        <gml:exterior>
          <gml:LinearRing>
            <gml:posList>44.2767 11.7890 44.2767 11.7892 44.2769 11.7892 44.2769 11.7890 44.2767 11.7890</gml:posList>
          </gml:LinearRing>
        </gml:exterior>
      </gml:Polygon>
    </Appezzamento>
  </featureMember>
</FeatureCollection>`;
    const result = await parsePianoColturaleFile(Buffer.from(gml), { fileName: 'sian.xml' });
    expect(result.crs).toBe('EPSG:4326');
    const a = result.appezzamenti[0];
    expect(a.idAppezzamento).toBe('10');
    expect(a.colturaCodice).toBe('1521');
    expect(a.coordinate.lat).toBeCloseTo(44.2768, 3);
    expect(a.coordinate.lng).toBeCloseTo(11.7891, 3);
  });
});

describe('PCG zip misto e campi elastici', () => {
  test('zip misto: mappa in sottocartella + elenco particelle automatico', async () => {
    const geo = {
      type: 'FeatureCollection',
      crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::4326' } },
      features: [
        {
          type: 'Feature',
          properties: {
            ID_APPEZZ: '74',
            COD_COLTUR: '1521 VITE',
            SUP_APPE: 1.0941
          },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [11.7890, 44.2767],
                [11.7892, 44.2767],
                [11.7892, 44.2769],
                [11.7890, 44.2769],
                [11.7890, 44.2767]
              ]
            ]
          }
        }
      ]
    };
    const csv = `Provincia;Comune;Foglio;Particella;Cod. Coltura;Superficie (ha)
RA;faenza;183;44;1521;1.0941
`;
    const zip = new JSZip();
    zip.file('export/mappa/piano.geojson', JSON.stringify(geo));
    zip.file('export/particelle.csv', csv);
    zip.folder('__MACOSX')?.file('._junk', 'x');
    const buf = await zip.generateAsync({ type: 'nodebuffer' });

    const prepared = await preparaImportPcg({
      pianoFile: buf,
      pianoFileName: 'pacco-caa.zip',
      terreniGfv: [],
      colture: ['Vite da Vino']
    });
    expect(prepared.appezzamenti.length).toBe(1);
    expect(prepared.appezzamenti[0].comuneCatastale).toBe('Faenza');
    expect(String(prepared.appezzamenti[0].foglio)).toBe('183');
    expect(String(prepared.appezzamenti[0].particella)).toBe('44');
  });

  test('nomi campi con maiuscole/minuscole e sinonimi SIAN/regionali', () => {
    expect(normalizePropKey('ID_Appezzamento')).toBe('idappezzamento');
    expect(normalizePropKey('cod-coltur')).toBe('codcoltur');
    expect(pickProp({ COD_COLTUR: '1521' }, ['cod_coltura', 'cod_coltur'])).toBe('1521');
    expect(pickProp({ Id_Isola: '9' }, ['id_appezz', 'id_isola', 'fid'])).toBe('9');
    expect(pickProp({ Macrouso: '2161 PRATO' }, ['coltura', 'macrouso'])).toBe('2161 PRATO');
    expect(pickProp({ 'Area_Ha': '2.1' }, ['sup_appe', 'area_ha', 'area'])).toBe('2.1');
    expect(normalizeHeaderKey('Cod. Coltura')).toBe('codcoltura');
    expect(normalizeHeaderKey('superficie_ha')).toBe('superficieha');
  });

  test('particelle: intestazioni elastiche (punti e maiuscole)', async () => {
    const csv = `FOGLIO;PART.;COD_COLTURA;SUPERFICIE_HA;COMUNE
183;44;1521;1.1;brisighella
`;
    const rows = await parseElencoParticelle(Buffer.from(csv), { fileName: 'part.csv' });
    expect(rows[0].foglio).toBe('183');
    expect(rows[0].particella).toBe('44');
    expect(rows[0].codColtura).toBe('1521');
    expect(rows[0].comune).toBe('Brisighella');
  });
});

describe('PCG particelle', () => {
  test('togli zeri e capitalizza comune (anche più parole)', () => {
    expect(togliZeriIniziali('00044')).toBe('44');
    expect(togliZeriIniziali('183')).toBe('183');
    expect(capitalizzaComune('faenza')).toBe('Faenza');
    expect(capitalizzaComune('BRISIGHELLA')).toBe('Brisighella');
    expect(capitalizzaComune('castel bolognese')).toBe('Castel Bolognese');
    expect(capitalizzaComune('RIOLO TERME')).toBe('Riolo Terme');
  });

  test('csv: zeri tolti, comune capitalizzato, nome 74', async () => {
    const particelle = await parseElencoParticelle(
      fs.readFileSync(path.join(FIX, 'particelle-anonime.csv')),
      { fileName: 'particelle.csv' }
    );
    const r44 = particelle.find((p) => p.particella === '44');
    expect(r44).toBeTruthy();
    expect(r44.comune).toBe('Faenza');
    expect(r44.foglio).toBe('183');

    const apps = abbinaParticelleAdAppezzamenti(
      [
        {
          idAppezzamento: '74',
          colturaRaw: '1521 VITE',
          colturaCodice: '1521',
          superficieGrafica: 1.0941
        }
      ],
      particelle
    );
    expect(apps[0].comuneCatastale).toBe('Faenza');
    expect(String(apps[0].foglio)).toBe('183');
    expect(String(apps[0].particella)).toBe('44');
    expect(
      proponiNomeTerreno({
        colturaGfv: 'Vite da Vino',
        comune: apps[0].comuneCatastale,
        foglio: apps[0].foglio,
        particella: apps[0].particella
      })
    ).toBe('Vite Faenza fg. 183 part. 44');
  });

  test('una particella → più appezzamenti (somma superfici)', () => {
    const apps = abbinaParticelleAdAppezzamenti(
      [
        { idAppezzamento: '70', colturaCodice: '1521', superficieGrafica: 0.8 },
        { idAppezzamento: '71', colturaCodice: '1521', superficieGrafica: 0.9 },
        { idAppezzamento: '73', colturaCodice: '1521', superficieGrafica: 0.85 }
      ],
      [
        {
          comune: 'Brisighella',
          foglio: '5',
          particella: '7',
          codColtura: '1521',
          superficie: 2.55
        }
      ]
    );
    for (const id of ['70', '71', '73']) {
      const a = apps.find((x) => x.idAppezzamento === id);
      expect(a.comuneCatastale).toBe('Brisighella');
      expect(String(a.foglio)).toBe('5');
      expect(String(a.particella)).toBe('7');
    }
  });

  test('somma di più particelle → un appezzamento', async () => {
    const particelle = await parseElencoParticelle(
      fs.readFileSync(path.join(FIX, 'particelle-anonime.csv')),
      { fileName: 'particelle.csv' }
    );
    const apps = abbinaParticelleAdAppezzamenti(
      [
        {
          idAppezzamento: '95',
          colturaCodice: '1521',
          superficieGrafica: 1.5
        }
      ],
      particelle
    );
    expect(apps[0].comuneCatastale).toBe('Faenza');
    expect(String(apps[0].foglio)).toBe('184');
    expect(Array.isArray(apps[0].particella) ? apps[0].particella.sort() : [apps[0].particella]).toEqual([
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

  test('001 - FRUMENTO TENERO: niente trattino, codice 001, coltura Grano', () => {
    expect(parseColturaCaa('001 - FRUMENTO TENERO')).toEqual({
      codice: '001',
      testo: 'FRUMENTO TENERO',
      etichetta: '001 - FRUMENTO TENERO'
    });
    expect(mapColturaCaaToGfv('001 - FRUMENTO TENERO')).toBe('Grano');
    const payload = buildNuovoTerrenoPayload({
      nome: 'Campo prova',
      colturaGfv: 'Grano',
      colturaCodice: '001',
      idPcg: 'PCG-1',
      superficieGrafica: 1.2
    });
    expect(payload.codiceColturaPcg).toBe('001');
    expect(payload.idPcg).toBe('PCG-1');
    expect(payload.coltura).toBe('Grano');
  });

  test('properties.name del GeoJSON diventa il nome proposto', async () => {
    const geo = {
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        properties: {
          name: 'Campo del Pozzo',
          ID_APPEZZ: '9',
          COD_COLTUR: '001 - FRUMENTO TENERO',
          SUP_APPE: 1.1
        },
        geometry: {
          type: 'Polygon',
          coordinates: [[
            [11.78, 44.27],
            [11.79, 44.27],
            [11.79, 44.28],
            [11.78, 44.28],
            [11.78, 44.27]
          ]]
        }
      }]
    };
    const result = await parsePianoColturaleFile(Buffer.from(JSON.stringify(geo)), { fileName: 'piano.geojson' });
    expect(result.appezzamenti[0].nomeDaFile).toBe('Campo del Pozzo');
    expect(proponiNomeTerreno({
      colturaGfv: 'Grano',
      colturaRaw: '001 - FRUMENTO TENERO',
      nomeDaFile: result.appezzamenti[0].nomeDaFile
    })).toBe('Campo del Pozzo');
  });

  test('anteprima: 001 - FRUMENTO TENERO espone Grano e lo mostra accanto al testo CAA', async () => {
    const proposte = await buildProposteImport(
      [{
        idAppezzamento: '1',
        colturaRaw: '001 - FRUMENTO TENERO',
        superficieGrafica: 1.2,
        polygonCoords: squareAround({ lat: 44.27, lng: 11.78 }, 50)
      }],
      [],
      { colture: ['Grano'] }
    );
    expect(proposte[0].colturaGfv).toBe('Grano');
    expect(proposte[0].colturaRaw).toBe('001 - FRUMENTO TENERO');
    const { testoColturaAnteprimaPcg } = await import('../core/js/terreni-pcg-import.js');
    const testo = testoColturaAnteprimaPcg(proposte[0]);
    expect(testo).toContain('001 - FRUMENTO TENERO');
    expect(testo).toContain('Grano');
    expect(testoColturaAnteprimaPcg({ colturaRaw: 'Grano', colturaGfv: 'Grano' })).toBe('Grano');
  });
});

describe('PCG sovrapposizione e proposte', () => {
  test('già presente / nuovo / da ignorare / abbina a più terreni', async () => {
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

    expect(proposte.find((p) => p.idAppezzamento === '74').azione).toBe(AZIONE_NUOVO);
    expect(proposte.find((p) => p.idAppezzamento === '73').terrenoNome).toBe('pinot');
    expect(proposte.find((p) => p.idAppezzamento === '99').azione).toBe(AZIONE_IGNORA);
    const p71 = proposte.find((p) => p.idAppezzamento === '71');
    expect(p71.azione).toBe(AZIONE_ABBINA_PIU);
    expect(p71.selezionato).toBe(true);
    expect(elencoTerrenoIds(p71).sort()).toEqual(['t-cas', 't-treb'].sort());
    expect(p71.etichettaProposta).toBe(
      'Questo appezzamento copre 2 tuoi terreni: sangiovese casetti e trebbiano'
    );
  });

  test('riepilogo conta a parte le righe spuntate senza terreno (anche abbina a più)', () => {
    const c = contaRiepilogoProposte([
      { selezionato: true, azione: AZIONE_NUOVO },
      { selezionato: true, azione: AZIONE_ABBINA, terrenoId: 't1' },
      {
        selezionato: true,
        azione: AZIONE_ABBINA_PIU,
        terrenoIds: ['a', 'b'],
        idAppezzamento: '71'
      },
      {
        selezionato: true,
        azione: AZIONE_ABBINA_PIU,
        terrenoIds: [],
        terrenoId: null,
        idAppezzamento: '72'
      },
      {
        selezionato: true,
        azione: AZIONE_CONTROLLA,
        terrenoId: null,
        idAppezzamento: '73'
      },
      { selezionato: false, azione: AZIONE_CONTROLLA, idAppezzamento: '70' },
      { selezionato: false, azione: AZIONE_IGNORA }
    ]);
    expect(c.creati).toBe(1);
    expect(c.abbinati).toBe(2);
    expect(c.aspettanoTerreno).toBe(2);
    expect(c.ignorati).toBe(2);
    expect(c.multiSuTerreni).toEqual([2]);
    expect(testoConteggioAbbinati(6, [2])).toBe('6 da abbinare (uno su 2 terreni)');
    expect(testoRiepilogoProposte(c)).toContain('2 da abbinare (uno su 2 terreni)');
    expect(testoRiepilogoProposte(c)).toContain(
      '2 appezzamenti aspettano che tu scelga il terreno'
    );
    expect(messaggioAppezzamentiSenzaTerreno([{ idAppezzamento: '71' }])).toBe(
      "L'appezzamento 71 è spuntato, ma non hai ancora scelto a quale terreno abbinarlo. Scegli il terreno, oppure togli la spunta se non vuoi portarlo dentro."
    );
    expect(
      messaggioAppezzamentiSenzaTerreno([
        { idAppezzamento: '71' },
        { idAppezzamento: '72' }
      ])
    ).toContain('Gli appezzamenti 71 e 72 sono spuntati');
    expect(messaggioSuggerimentoDividiTerreno()).toBe(
      'Se in un appezzamento hai più varietà, apri il terreno e usa Dividi terreno'
    );
  });

  test('salvataggio multi-terreno scrive catastali su ognuno', async () => {
    getTerreno.mockReset();
    updateTerreno.mockReset();
    getTerreno.mockImplementation(async (id) => ({
      id,
      nome: id,
      polygonCoords: squareAround({ lat: 44.27, lng: 11.78 }, 40)
    }));
    updateTerreno.mockResolvedValue(undefined);

    const riga = {
      selezionato: true,
      azione: AZIONE_ABBINA_PIU,
      terrenoIds: ['t-cas', 't-treb'],
      idAppezzamento: '71',
      comuneCatastale: 'Brisighella',
      foglio: '5',
      particella: '7',
      idPcg: 'pcg-1',
      addCatastali: true,
      addConfineSeManca: false,
      overwriteConfine: false,
      overwriteNome: false,
      overwriteSuperficie: false
    };

    const result = await applyProposteImport([riga]);
    expect(result.abbinati).toBe(1);
    expect(updateTerreno).toHaveBeenCalledTimes(2);
    const ids = updateTerreno.mock.calls.map((c) => c[0]).sort();
    expect(ids).toEqual(['t-cas', 't-treb']);
    for (const call of updateTerreno.mock.calls) {
      expect(call[1].comuneCatastale).toBe('Brisighella');
      expect(call[1].foglio).toBe('5');
      expect(call[1].particella).toBe('7');
      expect(call[1].idAppezzamentoPcg).toBe('71');
      expect(call[1].nome).toBeUndefined();
      expect(call[1].polygonCoords).toBeUndefined();
    }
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

    vecchio.update({
      comuneCatastale: 'Faenza',
      foglio: '183',
      particella: '44',
      idAppezzamentoPcg: '74'
    });
    expect(vecchio.comuneCatastale).toBe('Faenza');
    expect(vecchio.foglio).toBe('183');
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
    expect(payload.nome).toBe('Vite Faenza fg. 183 part. 44');
    expect(payload.idAppezzamentoPcg).toBe('74');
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

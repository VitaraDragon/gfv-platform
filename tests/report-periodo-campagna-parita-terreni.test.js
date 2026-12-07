/**
 * Terreni: stesso input con buildCampagne vs periodoSerie(campagna) → output assemble identico (#648).
 * Messaggio Intervallo sui 3 servizi.
 * @vitest-environment node
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../core/services/firebase-service.js', () => ({
  getCollectionData: vi.fn(async () => []),
  dateToTimestamp: vi.fn((d) => d)
}));

vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: vi.fn(() => null),
  getCurrentTenant: vi.fn(async () => null)
}));

vi.mock('../core/utils/module-access-resolver.js', () => ({
  resolveEffectiveModules: vi.fn(() => [])
}));

import { buildCampagne } from '../modules/report/js/report-time-range.js';
import { periodoSerie } from '../modules/report/js/report-periodo.js';
import { assembleTerreniReport, withTerreniExport } from '../modules/report/services/report-terreni-service.js';
import { assembleSintesiReport } from '../modules/report/services/report-sintesi-service.js';
import { assembleVignetoReport } from '../modules/report/services/report-vigneto-service.js';

function noonLocal(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

function stripVolatile(report) {
  return JSON.parse(JSON.stringify(report));
}

describe('Terreni campagna = #648 (periodoSerie vs buildCampagne)', () => {
  const now = noonLocal('2026-12-07');

  it('assembleTerreniReport: output identico salvo testi già dichiarati', () => {
    const anno = 2026;
    const campagneLegacy = buildCampagne(anno, { n: 4, now });
    const campagneSerie = periodoSerie('terreni', { modo: 'campagna', anno }, { n: 4, now });
    expect(campagneSerie).toEqual(campagneLegacy);

    const classificazioneTerreni = [
      {
        terrenoId: 't-vig', terrenoNome: 'Vig', famiglia: 'vigneto',
        stato: 'attribuito', ettari: 2, coltura: 'Uva'
      },
      {
        terrenoId: 't-senza', terrenoNome: 'Olivo', famiglia: 'altro',
        stato: 'coltura_non_riconosciuta', ettari: 1, coltura: 'Olivo'
      },
      {
        terrenoId: 't-nocamp', terrenoNome: 'Vuoto', famiglia: 'seminativo',
        stato: 'senza_anagrafica', ettari: 1, coltura: 'Grano'
      }
    ];
    const baseInput = {
      produzione: {
        impianti: {
          vigneti: [{ id: 'v1', terrenoId: 't-vig', varieta: 'Sangiovese', superficieEttari: 2 }],
          frutteti: []
        },
        vendemmie: [{
          id: 'vd1', vignetoId: 'v1', terrenoId: 't-vig', data: '2026-09-20',
          quantitaQli: 12, quantitaEttari: 2
        }],
        vendemmieDisponibili: true,
        raccolte: { seminativo: [], orticole: [], frutteto: [] },
        raccolteDisponibili: true
      },
      registro: {
        entrate: [{
          id: 'e1', tipo: 'vendita_prodotto', terrenoId: 't-vig',
          data: '2026-10-01', importo: 200
        }],
        consegne: [],
        entrateDisponibili: true,
        consegneDisponibili: true
      },
      economiciCorrente: {
        rows: [{
          terrenoId: 't-vig',
          famigliaColtura: 'vigneto',
          statoAnagrafica: 'attribuito',
          costoManodopera: 40,
          costoMacchine: 0,
          costoProdotti: 10,
          costoCarburante: 0,
          totale: 50,
          oreSenzaTariffa: 3,
          partialTotale: false,
          partialManodopera: false
        }],
        disponibili: true,
        classificazioneTerreni
      },
      economiciPrecedente: null,
      hasParco: false,
      famiglieAttive: { vigneto: true, seminativo: true }
    };

    const a = withTerreniExport(assembleTerreniReport({
      ...baseInput,
      campagne: campagneLegacy
    }));
    const b = withTerreniExport(assembleTerreniReport({
      ...baseInput,
      campagne: campagneSerie
    }));

    expect(stripVolatile(b)).toEqual(stripVolatile(a));
    expect(a.kpi.oreSenzaTariffa).toBe(3);
    expect(a.notes.some((n) => /3 h senza tariffa escluse/.test(n))).toBe(true);
    expect(a.byTerreno.some((r) => /senza campagna/i.test(r.avviso || ''))).toBe(true);
  });
});

describe('messaggio Intervallo sui 3 servizi', () => {
  it('Sintesi / Vigneto / Terreni: Nessun confronto in modalità Intervallo', () => {
    const customSerie = periodoSerie('sintesi', {
      modo: 'custom',
      da: '2026-01-01',
      a: '2026-01-31'
    }, { n: 4, now: noonLocal('2026-12-07') });
    expect(customSerie).toHaveLength(1);
    expect(customSerie[0].senzaConfronto).toBe(true);

    const sintesi = assembleSintesiReport({
      annate: customSerie,
      registro: { entrate: [], consegne: [], entrateDisponibili: true, consegneDisponibili: true },
      economiciCorrente: { rows: [], disponibili: true, oreSenzaTariffa: 0 },
      areeAttive: { frutteto: false, vigneto: false, terreni: false, hasParco: false }
    });
    expect(sintesi.confronto.messaggioPrecedente).toBe('Nessun confronto in modalità Intervallo');

    const vigneto = assembleVignetoReport({
      annate: customSerie,
      vigneti: [],
      vendemmie: [],
      registro: { entrate: [], consegne: [], entrateDisponibili: true, consegneDisponibili: true },
      economiciCorrente: { rows: [], disponibili: true },
      hasParco: false
    });
    expect(vigneto.confronto.messaggioPrecedente).toBe('Nessun confronto in modalità Intervallo');

    const serieTerreni = periodoSerie('terreni', {
      modo: 'custom',
      da: '2026-01-01',
      a: '2026-01-31'
    }, { n: 4, now: noonLocal('2026-12-07') });
    const terreni = assembleTerreniReport({
      campagne: serieTerreni,
      produzione: {
        impianti: { vigneti: [], frutteti: [] },
        vendemmie: [],
        raccolte: { seminativo: [], orticole: [], frutteto: [] }
      },
      registro: { entrate: [], consegne: [], entrateDisponibili: true, consegneDisponibili: true },
      economiciCorrente: { rows: [], disponibili: true, classificazioneTerreni: [] },
      hasParco: false,
      famiglieAttive: {}
    });
    expect(terreni.confronto.messaggioPrecedente).toBe('Nessun confronto in modalità Intervallo');
  });
});

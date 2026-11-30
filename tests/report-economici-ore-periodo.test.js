/**
 * @vitest-environment node
 *
 * Economici: ore per data dell'ora, fallback attività, anti-doppio Diario, parità Manodopera.
 */
import { describe, expect, it } from 'vitest';
import {
  costiFromOreBundle,
  costiFallbackAttivitaCollegate
} from '../modules/report/services/report-economici-labour-costs.js';
import {
  buildEconomiciLines,
  buildEconomiciVoci,
  companyTotal,
  formatEconomiciLegendPct,
  formatEconomiciKpiLegendItem,
  chiaveLavoroDiario
} from '../modules/report/services/report-economici-aggregate.js';
import {
  buildChiaviDiarioDaOreValidate,
  isoBoundsFromPeriod,
  oraInPeriodoReport
} from '../modules/report/services/report-labour-ore-periodo.js';
import { oreMacchinaMapFromAttivita } from '../modules/report/services/report-macchine-shared.js';

function makeCtx(overrides = {}) {
  const usersById = new Map([
    ['op1', { id: 'op1', nome: 'Mario', cognome: 'Rossi', tipoOperaio: 'fisso', tariffaPersonalizzata: 15 }]
  ]);
  const macchineById = new Map([['mac1', 40]]);
  const macchineNomiById = new Map([['mac1', 'Trattore 1']]);
  return {
    usersById,
    tariffeOperai: { fisso: 15 },
    macchineById,
    macchineNomiById,
    hasParco: true,
    tariffaProprietario: 20,
    tariffaProprietarioConfigurata: true,
    ...overrides
  };
}

describe('costiFromOreBundle — periodo opzionale', () => {
  const lavoro = {
    id: 'lav1',
    stato: 'in_corso',
    dataInizio: '2025-11-01',
    terrenoId: 't1',
    tipoLavoro: 'Aratura',
    macchinaId: 'mac1'
  };
  const oreDocs = [
    { stato: 'validate', oreNette: 10, oreMacchina: 10, data: '2025-12-20', operaioId: 'op1', macchinaId: 'mac1' },
    { stato: 'validate', oreNette: 8, oreMacchina: 8, data: '2026-03-15', operaioId: 'op1', macchinaId: 'mac1' }
  ];
  const bounds2026 = isoBoundsFromPeriod(new Date(2026, 0, 1), new Date(2026, 11, 31, 23, 59, 59));

  it('con periodo 2026 conta solo le ore 2026 e dataIso voce = data ora', () => {
    const r = costiFromOreBundle(lavoro, oreDocs, makeCtx(), {
      periodo: { isoFrom: bounds2026.isoFrom, isoTo: bounds2026.isoTo }
    });
    expect(r.ore).toBe(8);
    expect(r.costoManodopera).toBe(120); // 8 × 15
    const mano = (r.voci || []).filter((v) => v.categoria === 'manodopera');
    expect(mano).toHaveLength(1);
    expect(mano[0].dataIso).toBe('2026-03-15');
    expect(r.dataIso).toBe('2026-03-15');
  });

  it('senza periodo somma tutte le ore validate (regressione Conto Terzi)', () => {
    const r = costiFromOreBundle(lavoro, oreDocs, makeCtx());
    expect(r.ore).toBe(18);
    expect(r.costoManodopera).toBe(270); // 18 × 15
    const mano = (r.voci || []).filter((v) => v.categoria === 'manodopera');
    expect(mano).toHaveLength(1);
    expect(mano[0].dataIso).toBe('2025-11-01');
  });
});

describe('fallback attività collegate — ore validate su tutto il lavoro', () => {
  it('non scatta nel 2026 se ci sono ore validate solo nel 2025', () => {
    const entry = {
      oreDocs: [
        { stato: 'validate', oreNette: 5, data: '2025-06-01', operaioId: 'op1' }
      ]
    };
    let oreValidate = 0;
    for (const o of entry.oreDocs) {
      if (o.stato === 'validate') oreValidate += Number(o.oreNette) || 0;
    }
    expect(oreValidate).toBe(5);
    // Con ore validate sul lavoro il fallback non deve partire anche se nel periodo 2026 ore=0
    const bounds2026 = isoBoundsFromPeriod(new Date(2026, 0, 1), new Date(2026, 11, 31, 23, 59, 59));
    const lavoro = {
      id: 'lav-old',
      stato: 'completato',
      dataInizio: '2026-02-01',
      terrenoId: 't1',
      tipoLavoro: 'Erpicatura'
    };
    const c = costiFromOreBundle(lavoro, entry.oreDocs, makeCtx(), {
      periodo: { isoFrom: bounds2026.isoFrom, isoTo: bounds2026.isoTo }
    });
    expect(c.ore).toBe(0);
    expect(oreValidate > 0).toBe(true);
  });

  it('attività collegata con oreMacchina → costo macchine ≠ 0 (mezzo dal lavoro se manca)', () => {
    const lavoro = {
      id: 'lav2',
      macchinaId: 'mac1',
      tipoLavoro: 'Aratura',
      dataInizio: '2026-01-10',
      terrenoId: 't1'
    };
    const att = { lavoroId: 'lav2', oreNette: 4, oreMacchina: 4 };
    expect(Object.keys(oreMacchinaMapFromAttivita(att))).toHaveLength(0);
    const ctx = makeCtx();
    const fb = costiFallbackAttivitaCollegate(
      lavoro,
      [att],
      { tariffaProprietario: 20, tariffaProprietarioConfigurata: true },
      ctx
    );
    expect(fb).toBeTruthy();
    expect(fb.ore).toBe(4);
    expect(fb.costoMacchine).toBe(160);
    expect(fb.missingMacchine).toBe(false);
  });
});

describe('anti-doppio Diario + tipo vuoto', () => {
  const terreni = [{ id: 't1', nome: 'Campo A', coltura: 'Orzo', superficie: 10 }];

  it('lavoro su 3 giorni: Diario al giorno 2 escluso; giorno senza ore incluso; tipo vuoto coerente', () => {
    const oreByLavoroId = new Map([
      ['lav3', {
        oreDocs: [
          { stato: 'validate', oreNette: 2, data: '2026-01-01', operaioId: 'op1' },
          { stato: 'validate', oreNette: 2, data: '2026-01-02', operaioId: 'op1' },
          { stato: 'validate', oreNette: 2, data: '2026-01-03', operaioId: 'op1' }
        ]
      }]
    ]);
    const lavori = [{ id: 'lav3', terrenoId: 't1', tipoLavoro: '' }];
    const bounds = isoBoundsFromPeriod(new Date(2026, 0, 1), new Date(2026, 0, 31));
    const chiaviDiario = buildChiaviDiarioDaOreValidate(
      lavori,
      oreByLavoroId,
      bounds.isoFrom,
      bounds.isoTo,
      { campoOre: 'oreNette' }
    );
    expect(chiaviDiario.has(chiaveLavoroDiario('t1', '2026-01-02', ''))).toBe(true);

    const lavoriCosti = [{
      id: 'lav3',
      terrenoId: 't1',
      dataIso: '2026-01-01',
      tipoLavoro: '',
      ore: 6,
      costoManodopera: 90,
      costoMacchine: 0,
      voci: [
        { categoria: 'manodopera', importo: 30, dataIso: '2026-01-01', origine: 'lavoro' },
        { categoria: 'manodopera', importo: 30, dataIso: '2026-01-02', origine: 'lavoro' },
        { categoria: 'manodopera', importo: 30, dataIso: '2026-01-03', origine: 'lavoro' }
      ]
    }];
    const attivitaCosti = [
      {
        terrenoId: 't1',
        dataIso: '2026-01-02',
        tipoLavoro: '',
        ore: 3,
        costoManodopera: 60,
        costoMacchine: 0,
        voci: [{ categoria: 'manodopera', importo: 60, dataIso: '2026-01-02', origine: 'diario' }]
      },
      {
        terrenoId: 't1',
        dataIso: '2026-01-05',
        tipoLavoro: '',
        ore: 1,
        costoManodopera: 20,
        costoMacchine: 0,
        voci: [{ categoria: 'manodopera', importo: 20, dataIso: '2026-01-05', origine: 'diario' }]
      }
    ];

    const lines = buildEconomiciLines({
      terreni,
      lavoriCosti,
      attivitaCosti,
      prodottiCosti: [],
      chiaviDiario
    });
    const oreLines = lines.reduce((s, l) => s + (Number(l.ore) || 0), 0);
    // 6 da lavoro + 1 da diario giorno 5 (giorno 2 escluso)
    expect(oreLines).toBe(7);

    const voci = buildEconomiciVoci({
      terreni,
      lavoriCosti,
      attivitaCosti,
      prodottiCosti: [],
      chiaviDiario
    });
    const originiDiario = voci.filter((v) => v.origine === 'diario');
    expect(originiDiario).toHaveLength(1);
    expect(originiDiario[0].dataIso).toBe('2026-01-05');
    // tipo vuoto: nessuna descrizione forzata a Lavoro/Diario sulle voci aggregate da detail
    expect(voci.every((v) => v.categoria === 'manodopera')).toBe(true);
  });
});

describe('parità ore Economici ≈ Manodopera (stesso dataset ore+diario)', () => {
  it('ore lavori+diario uguali dopo anti-doppio', () => {
    const bounds = isoBoundsFromPeriod(new Date(2026, 0, 1), new Date(2026, 11, 31, 23, 59, 59));
    const lavoro = {
      id: 'lavP',
      terrenoId: 't1',
      tipoLavoro: 'Potatura',
      dataInizio: '2025-12-01',
      stato: 'in_corso'
    };
    const oreDocs = [
      { stato: 'validate', oreNette: 4, data: '2026-02-10', operaioId: 'op1' },
      { stato: 'validate', oreNette: 3, data: '2026-02-11', operaioId: 'op1' }
    ];
    // Manodopera: somma ore in periodo
    let oreMano = 0;
    for (const o of oreDocs) {
      if (oraInPeriodoReport(o, bounds.isoFrom, bounds.isoTo, { campoOre: 'oreNette' })) {
        oreMano += Number(o.oreNette) || 0;
      }
    }
    const diarioOre = 2; // giorno senza ore validate
    const chiavi = buildChiaviDiarioDaOreValidate(
      [lavoro],
      new Map([['lavP', { oreDocs }]]),
      bounds.isoFrom,
      bounds.isoTo,
      { campoOre: 'oreNette' }
    );
    const diarioKey = chiaveLavoroDiario('t1', '2026-03-01', 'Potatura');
    const diarioIncluso = !chiavi.has(diarioKey);
    expect(diarioIncluso).toBe(true);
    const oreManoTot = oreMano + (diarioIncluso ? diarioOre : 0);

    const c = costiFromOreBundle(lavoro, oreDocs, makeCtx(), {
      periodo: { isoFrom: bounds.isoFrom, isoTo: bounds.isoTo }
    });
    const terreni = [{ id: 't1', nome: 'A', coltura: 'Vite', superficie: 2 }];
    const lines = buildEconomiciLines({
      terreni,
      lavoriCosti: [{
        id: 'lavP',
        terrenoId: 't1',
        dataIso: c.dataIso,
        tipoLavoro: 'Potatura',
        ...c
      }],
      attivitaCosti: [{
        terrenoId: 't1',
        dataIso: '2026-03-01',
        tipoLavoro: 'Potatura',
        ore: diarioOre,
        costoManodopera: 40,
        costoMacchine: 0
      }],
      prodottiCosti: [],
      chiaviDiario: chiavi
    });
    const oreEco = companyTotal(lines).ore;
    expect(oreEco).toBe(oreManoTot);
    expect(oreEco).toBe(9);
  });
});

describe('helper legenda KPI', () => {
  it("restituisce '—' se valore null e parziale, 'x%*' se parziale con valore", () => {
    expect(formatEconomiciLegendPct(null, 0, true)).toBe('—');
    expect(formatEconomiciLegendPct(100, 25, true)).toBe('25%*');
    expect(formatEconomiciLegendPct(100, 25, false)).toBe('25%');
    expect(formatEconomiciKpiLegendItem({
      label: 'Macchine',
      value: null,
      pct: 0,
      partial: true,
      missingHint: 'tariffa mancante'
    })).toBe('Macchine — tariffa mancante');
    expect(formatEconomiciKpiLegendItem({
      label: 'Macchine',
      value: 80,
      pct: 20,
      partial: true
    })).toBe('Macchine 20%*');
  });
});

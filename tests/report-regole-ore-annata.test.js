/**
 * @vitest-environment node
 *
 * Correzioni PR #644: stessa annata Economici/Sintesi, costi parziali, Frutteto soloTariffeConfigurate.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getAgrarianBoundsByEndYear,
  labelAnnata
} from '../modules/report/js/report-time-range.js';
import { buildAnnate, buildSintesiAnnata, margineDaRicaviECosti } from '../modules/report/services/report-sintesi-aggregate.js';
import {
  combineCostiLavoro,
  assembleContoTerziReport,
  prepareContoTerziExportData,
  costiCtFromOreBundleResult,
  costiCtFallbackAttivita
} from '../modules/report/services/report-conto-terzi-aggregate.js';
import { costiFromOreBundle } from '../modules/report/services/report-economici-labour-costs.js';
import { assembleManodoperaReport } from '../modules/report/services/report-manodopera-aggregate.js';
import { combineSpeseFrutteto } from '../modules/report/services/report-frutteto-aggregate.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('stessa annata Economici / Sintesi', () => {
  it('anno 2026 → stessi confini 11/11/2025–10/11/2026 e label 2025/26', () => {
    const b = getAgrarianBoundsByEndYear(2026);
    const ann = buildAnnate(2026, { modo: 'agraria', n: 1, now: new Date(2026, 5, 1) })[0];
    expect(ann.startIso).toBe('2025-11-11');
    expect(ann.endIso).toBe('2026-11-10');
    expect(b.start.getFullYear()).toBe(2025);
    expect(b.start.getDate()).toBe(11);
    expect(b.end.getFullYear()).toBe(2026);
    expect(b.end.getDate()).toBe(10);
    expect(labelAnnata(2026)).toBe('2025/26');
    expect(b.label).toContain('2025/26');
  });
});

describe('costi parziali → margine —', () => {
  it('Sintesi: costi partial → margine null', () => {
    expect(margineDaRicaviECosti(100, { totale: 40, partial: true })).toBeNull();
    expect(margineDaRicaviECosti(100, { totale: 40, partial: false })).toBe(60);
  });

  it('Sintesi annata: oreSenzaTariffa in note e totali', () => {
    const built = buildSintesiAnnata({
      areeAttive: { frutteto: true },
      hasParco: false,
      startIso: '2025-11-11',
      endIso: '2026-11-10',
      entrate: [],
      consegne: [],
      economiciRows: [],
      includeCosti: true,
      oreSenzaTariffa: 6
    });
    expect(built.totali.oreSenzaTariffa).toBe(6);
    expect(built.notes.some((n) => /6 h senza tariffa escluse/.test(n))).toBe(true);
  });

  it('Conto terzi: operaio senza tariffa → ore escluse > 0 in lavoro e totali', () => {
    const lavoro = {
      id: 'L1',
      clienteId: 'c1',
      terrenoId: 't1',
      tipoLavoro: 'Aratura',
      dataInizio: '2026-01-10'
    };
    const oreDocs = [
      { stato: 'validate', oreNette: 4, data: '2026-01-10', operaioId: 'opNo' }
    ];
    const bundle = costiFromOreBundle(lavoro, oreDocs, {
      usersById: new Map([
        ['opNo', { id: 'opNo', nome: 'B', cognome: 'No', tipoOperaio: 'semplice' }]
      ]),
      tariffeOperai: null,
      macchineById: new Map(),
      macchineNomiById: new Map(),
      hasParco: false,
      tariffaProprietario: 15,
      tariffaProprietarioConfigurata: false
    });
    expect(bundle.oreSenzaTariffa).toBe(4);
    expect(bundle.missingManodopera).toBe(true);

    const entry = costiCtFromOreBundleResult(bundle);
    expect(entry.oreSenzaTariffa).toBe(4);

    const report = assembleContoTerziReport({
      lavori: [{ ...lavoro, _kind: 'lavoro' }],
      costiByLavoroId: { L1: entry },
      preventivi: [],
      clienti: [{ id: 'c1', ragioneSociale: 'Cliente' }],
      terreni: [{ id: 't1', nome: 'Campo', superficie: 2 }]
    });
    expect(report.lavori[0].oreSenzaTariffa).toBe(4);
    expect(report.oreSenzaTariffa).toBe(4);
    expect(report.kpi.oreSenzaTariffa).toBe(4);
    expect(report.notes.some((n) => /4 h senza tariffa escluse/.test(n))).toBe(true);

    const exp = prepareContoTerziExportData(report);
    expect(exp.lavori[0].oreSenzaTariffa).toBe(4);

    const fb = costiCtFallbackAttivita(3, { costoMacchine: 0 }, { tariffaProprietarioConfigurata: false });
    expect(fb.oreSenzaTariffa).toBe(3);
    expect(fb.missingManodopera).toBe(true);
  });

  it('Conto terzi: combine partial manodopera tiene costi noti', () => {
    const c = combineCostiLavoro({
      costoManodopera: 50,
      missingManodopera: true,
      costoMacchine: 10,
      missingMacchine: false,
      costoProdotti: 0
    });
    expect(c.partial).toBe(true);
    expect(c.value).toBe(60);
  });

  it('Manodopera: tariffa missing → partialCosto e nota ore escluse', () => {
    const report = assembleManodoperaReport({
      lines: [{
        operaioId: 'op1',
        nome: 'Mario',
        tipo: 'semplice',
        ore: 3,
        tariffa: null,
        tariffaMissing: true,
        costo: null,
        terrenoId: 't1',
        terrenoNome: 'Campo',
        dataIso: '2026-01-10',
        tipoLavoro: 'Potatura'
      }, {
        operaioId: 'op2',
        nome: 'Luigi',
        tipo: 'semplice',
        ore: 2,
        tariffa: 15,
        tariffaMissing: false,
        costo: 30,
        terrenoId: 't1',
        terrenoNome: 'Campo',
        dataIso: '2026-01-10',
        tipoLavoro: 'Potatura'
      }],
      linesDaValidare: []
    });
    expect(report.kpi.partialCosto).toBe(true);
    expect(report.notes.some((n) => /3 h senza tariffa escluse/.test(n))).toBe(true);
  });
});

describe('Frutteto soloTariffeConfigurate', () => {
  it('combineSpese: missing manodopera con costo noto → partial, non azzera', () => {
    const c = combineSpeseFrutteto({
      speseManodopera: 80,
      missingManodopera: true,
      speseMacchine: 0,
      speseProdotti: 0
    });
    expect(c.partial).toBe(true);
    expect(c.value).toBe(80);
    expect(c.breakdown.speseManodopera).toBe(80);
  });

  it('lavori-frutteto-service: chiave in-flight include soloCfg', () => {
    const src = readFileSync(
      join(root, 'modules/frutteto/services/lavori-frutteto-service.js'),
      'utf8'
    );
    expect(src).toMatch(/soloCfg:/);
    expect(src).toMatch(/soloTariffeConfigurate/);
    expect(src).toMatch(/getTariffaOperaioConfigurata/);
  });

  it('report-frutteto-service passa soloTariffeConfigurate: true', () => {
    const src = readFileSync(
      join(root, 'modules/report/services/report-frutteto-service.js'),
      'utf8'
    );
    expect(src).toMatch(/soloTariffeConfigurate:\s*true/);
  });
});

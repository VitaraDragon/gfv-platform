/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  buildChiaviDiarioDaOreValidate,
  dataIsoFromOra,
  isLavoroAziendalePerOreReport,
  isoBoundsFromPeriod,
  lavoroInScopeStartedOnOrBeforeEnd,
  mergeLavoriPerOrePeriodo,
  oraInPeriodoReport
} from '../modules/report/services/report-labour-ore-periodo.js';
import { chiaveLavoroDiario } from '../modules/report/services/report-economici-aggregate.js';

describe('report-labour-ore-periodo', () => {
  const terrenoById = new Map([
    ['t1', { id: 't1', nome: 'Campo A', superficie: 10 }]
  ]);
  const bounds2026 = isoBoundsFromPeriod(new Date(2026, 0, 1), new Date(2026, 11, 31, 23, 59, 59));

  it('include ora validate 2026 su lavoro 2025 / in_corso; esclude ora 2025 su lavoro 2026', () => {
    const lavoro2025InCorso = {
      id: 'l-old',
      stato: 'in_corso',
      dataInizio: new Date(2025, 10, 1),
      terrenoId: 't1'
    };
    expect(isLavoroAziendalePerOreReport(lavoro2025InCorso, terrenoById)).toBe(true);

    const ora2026 = { stato: 'validate', oreNette: 8, oreMacchina: 4, data: '2026-03-15' };
    expect(oraInPeriodoReport(ora2026, bounds2026.isoFrom, bounds2026.isoTo)).toBe(true);
    expect(oraInPeriodoReport(ora2026, bounds2026.isoFrom, bounds2026.isoTo, {
      campoOre: 'oreMacchina'
    })).toBe(true);

    const lavoro2026 = {
      id: 'l-new',
      stato: 'completato',
      dataInizio: new Date(2026, 1, 1),
      terrenoId: 't1'
    };
    expect(isLavoroAziendalePerOreReport(lavoro2026, terrenoById)).toBe(true);
    const ora2025 = { stato: 'validate', oreNette: 8, data: '2025-12-20' };
    expect(oraInPeriodoReport(ora2025, bounds2026.isoFrom, bounds2026.isoTo)).toBe(false);
  });

  it('non scarta le ore del caposquadra per ruolo (solo periodo + stato)', () => {
    const oraCapo = {
      stato: 'validate',
      oreNette: 5.5,
      data: '2026-06-01',
      operaioId: 'capo-1',
      ruolo: 'caposquadra'
    };
    expect(oraInPeriodoReport(oraCapo, bounds2026.isoFrom, bounds2026.isoTo)).toBe(true);
    expect(dataIsoFromOra(oraCapo)).toBe('2026-06-01');
  });

  it('esclude CT e lavori annullati', () => {
    expect(isLavoroAziendalePerOreReport({
      stato: 'in_corso',
      terrenoId: 't1',
      clienteId: 'c1'
    }, terrenoById)).toBe(false);
    expect(isLavoroAziendalePerOreReport({
      stato: 'annullato',
      terrenoId: 't1'
    }, terrenoById)).toBe(false);
  });

  it('esclude lavoro su terreno cliente anche senza clienteId sul lavoro', () => {
    const mapConCliente = new Map([
      ['t1', { id: 't1' }],
      ['t-ct', { id: 't-ct', clienteId: 'cli-1' }]
    ]);
    expect(isLavoroAziendalePerOreReport({
      stato: 'completato',
      terrenoId: 't-ct'
    }, mapConCliente)).toBe(false);
    expect(isLavoroAziendalePerOreReport({
      stato: 'completato',
      terrenoId: 't1'
    }, mapConCliente)).toBe(true);
  });

  it('merge include lavori senza dataInizio; scope startedOnOrBeforeEnd li tiene', () => {
    const primary = [{ id: 'a', dataInizio: new Date(2026, 0, 1), terrenoId: 't1' }];
    const missing = [{ id: 'b', terrenoId: 't1' }, { id: 'c', dataInizio: new Date(2025, 0, 1) }];
    const merged = mergeLavoriPerOrePeriodo(primary, missing);
    expect(merged.map((l) => l.id).sort()).toEqual(['a', 'b']);
    expect(lavoroInScopeStartedOnOrBeforeEnd({ terrenoId: 't1' }, new Date(2026, 11, 31))).toBe(true);
    expect(lavoroInScopeStartedOnOrBeforeEnd({
      dataInizio: new Date(2027, 0, 1)
    }, new Date(2026, 11, 31))).toBe(false);
  });

  it('chiavi diario da ora.data validate, non dataInizio; anti-doppio senza completato', () => {
    const lavori = [
      { id: 'l1', terrenoId: 't1', tipoLavoro: 'Aratura', stato: 'in_corso', dataInizio: new Date(2025, 0, 1) }
    ];
    const oreByLavoroId = new Map([
      ['l1', {
        oreDocs: [
          { data: () => ({ stato: 'validate', oreNette: 3.5, data: '2026-03-10' }) },
          { data: () => ({ stato: 'da_validare', oreNette: 9, data: '2026-03-11' }) }
        ]
      }]
    ]);
    const chiavi = buildChiaviDiarioDaOreValidate(
      lavori,
      oreByLavoroId,
      bounds2026.isoFrom,
      bounds2026.isoTo
    );
    expect(chiavi.has(chiaveLavoroDiario('t1', '2026-03-10', 'Aratura'))).toBe(true);
    expect(chiavi.has(chiaveLavoroDiario('t1', '2026-03-11', 'Aratura'))).toBe(false);
    expect(chiavi.has(chiaveLavoroDiario('t1', '2025-01-01', 'Aratura'))).toBe(false);
  });
});

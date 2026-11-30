/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  dataIsoFromOra,
  isLavoroAziendalePerOreReport,
  isoBoundsFromPeriod,
  oraInPeriodoReport
} from '../modules/report/services/report-labour-ore-periodo.js';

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
});

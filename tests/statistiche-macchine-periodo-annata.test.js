/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { resolvePeriodoMacchineAnnata } from '../core/js/statistiche-ore-report.js';

describe('resolvePeriodoMacchineAnnata', () => {
  it('con solo #filter-anno-moduli (date core vuote) usa l’annata, non il totale storico', () => {
    const periodo = resolvePeriodoMacchineAnnata(
      {},
      { annoModuli: 2026, getAnnoFromDom: false }
    );
    expect(periodo.dataDa).toBe('2026-01-01');
    expect(periodo.dataA).toBe('2026-12-31');
  });

  it('senza annata lascia i filtri core (anche vuoti → tutti i periodi a valle)', () => {
    const periodo = resolvePeriodoMacchineAnnata(
      { dataDa: '2026-03-01', dataA: '2026-03-31' },
      { annoModuli: null, getAnnoFromDom: false }
    );
    expect(periodo.dataDa).toBe('2026-03-01');
    expect(periodo.dataA).toBe('2026-03-31');

    const vuoto = resolvePeriodoMacchineAnnata(
      {},
      { annoModuli: '', getAnnoFromDom: false }
    );
    expect(vuoto.dataDa).toBeUndefined();
    expect(vuoto.dataA).toBeUndefined();
  });
});

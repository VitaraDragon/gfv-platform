/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { buildReportSectionCards } from '../modules/report/js/report-hub-cards.js';

describe('report-hub-cards', () => {
  it('con manodopera senza parcoMacchine non compare Macchine', () => {
    const ids = buildReportSectionCards(['manodopera']).map((c) => c.id);
    expect(ids).toContain('manodopera');
    expect(ids).not.toContain('macchine');
  });

  it('con parcoMacchine senza manodopera compare Macchine', () => {
    const ids = buildReportSectionCards(['parcoMacchine']).map((c) => c.id);
    expect(ids).toContain('macchine');
    expect(ids).not.toContain('manodopera');
  });

  it('accetta alias parco-macchine; ordine Manodopera poi Macchine', () => {
    const ids = buildReportSectionCards(['manodopera', 'parco-macchine']).map((c) => c.id);
    expect(ids.indexOf('manodopera')).toBeLessThan(ids.indexOf('macchine'));
  });

  it('card Frutteto menziona ricavi dal registro', () => {
    const fru = buildReportSectionCards(['frutteto']).find((c) => c.id === 'frutteto');
    expect(fru.desc).toMatch(/ricavi dal registro/i);
  });
});

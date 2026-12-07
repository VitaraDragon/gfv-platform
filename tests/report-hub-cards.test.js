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

  it('card Vigneto non è più MVP e menziona ricavi dal registro', () => {
    const vig = buildReportSectionCards(['vigneto']).find((c) => c.id === 'vigneto');
    expect(vig.href).toBe('./report-standalone.html');
    expect(vig.desc).toMatch(/ricavi dal registro/i);
    expect(vig.desc).not.toMatch(/MVP/i);
  });

  it('card Sintesi attiva con href alla pagina (non soon)', () => {
    const syn = buildReportSectionCards([]).find((c) => c.id === 'sintesi');
    expect(syn).toBeTruthy();
    expect(syn.soon).toBeFalsy();
    expect(syn.href).toBe('./report-sintesi-standalone.html');
    expect(syn.desc).toMatch(/ricavi dal registro/i);
  });

  it('Macchine ancora solo con parcomacchine (non regredire)', () => {
    const ids = buildReportSectionCards(['manodopera']).map((c) => c.id);
    expect(ids).not.toContain('macchine');
    expect(buildReportSectionCards(['parcomacchine']).map((c) => c.id)).toContain('macchine');
  });

  it('card Terreni sempre presente (zero moduli e tutti) con testo periodi', () => {
    const empty = buildReportSectionCards([]).find((c) => c.id === 'terreni');
    expect(empty).toBeTruthy();
    expect(empty.href).toBe('./report-terreni-standalone.html');
    expect(empty.featured).toBe(true);
    expect(empty.desc).toMatch(/periodi/i);
    expect(empty.desc).toMatch(/ricavi dal registro/i);
    expect(empty.desc).toMatch(/export Excel/i);

    const all = buildReportSectionCards([
      'vigneto', 'frutteto', 'seminativo', 'orticole', 'magazzino', 'manodopera', 'parcomacchine', 'contoterzi'
    ]).find((c) => c.id === 'terreni');
    expect(all).toBeTruthy();
    expect(all.desc).toBe(empty.desc);
  });

  it('senza periodo gli href restano identici; con periodo aggiunge query', () => {
    const bare = buildReportSectionCards(['vigneto']).find((c) => c.id === 'vigneto');
    expect(bare.href).toBe('./report-standalone.html');
    const withP = buildReportSectionCards(['vigneto'], {
      periodo: { modo: 'agrarian', anno: 2026, da: '', a: '' }
    }).find((c) => c.id === 'vigneto');
    expect(withP.href).toBe('./report-standalone.html?modo=agrarian&anno=2026');
  });
});

/**
 * Intestazioni PDF: a capo solo tra parole; min larghezza = parola più lunga.
 */
import { describe, expect, it } from 'vitest';
import {
  INTESTAZIONI_PDF_BREVI,
  minLarghezzaIntestazionePdf,
  spezzaSoloParole
} from '../modules/trattamenti/js/registro-export-file.js';
import { hubTrattamentiConsentitoRuolo, TESTO_HUB_TRATTAMENTI_RISERVATO } from '../shared/js/modulo-trattamenti-gate.js';

describe('intestazioni PDF senza spezzare le parole', () => {
  it('spezzaSoloParole mette intere le parole su righe separate', () => {
    const misura = { getTextWidth: (s) => String(s).length };
    const lines = spezzaSoloParole('N. registrazione', 8, misura);
    expect(lines).toEqual(['N.', 'registrazione']);
    expect(lines.every((line) => !line.includes('registrazi') || line === 'registrazione')).toBe(true);
  });

  it('minLarghezzaIntestazionePdf usa la parola più lunga', () => {
    const misura = { getTextWidth: (s) => String(s).length };
    const min = minLarghezzaIntestazionePdf('N. registrazione', misura, 0);
    expect(min).toBe('registrazione'.length);
  });

  it('ha abbreviazioni PDF per le etichette lunghe', () => {
    expect(INTESTAZIONI_PDF_BREVI['N. registrazione']).toBe('N. reg.');
    expect(INTESTAZIONI_PDF_BREVI.Patentino).toBe('Patentino');
    expect(INTESTAZIONI_PDF_BREVI['Dose/ha']).toBe('Dose/ha');
  });
});

describe('hub trattamenti riservato a manager/admin', () => {
  it('consente solo manager e amministratore', () => {
    expect(hubTrattamentiConsentitoRuolo(['manager'])).toBe(true);
    expect(hubTrattamentiConsentitoRuolo(['amministratore'])).toBe(true);
    expect(hubTrattamentiConsentitoRuolo(['operaio'])).toBe(false);
    expect(hubTrattamentiConsentitoRuolo(['caposquadra'])).toBe(false);
    expect(TESTO_HUB_TRATTAMENTI_RISERVATO).toMatch(/titolare e all'amministratore/i);
  });
});

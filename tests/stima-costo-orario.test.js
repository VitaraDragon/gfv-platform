/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { arrotondaMezzoEuro, stimaCostoOrario } from '../core/services/stima-costo-orario.js';

describe('stimaCostoOrario', () => {
  it('trattore con gasolio', () => {
    // (80000/10 + 1000) / 500 + 8*1.5 = 18 + 12 = 30
    const r = stimaCostoOrario({
      prezzo: 80000,
      anniUso: 10,
      oreAnno: 500,
      manutenzioneAnno: 1000,
      litriOra: 8,
      prezzoLitro: 1.5
    });
    expect(r).toEqual({ ok: true, stima: 30 });
  });

  it('attrezzo senza gasolio', () => {
    // (12000/8 + 0) / 200 = 7.5
    const r = stimaCostoOrario({
      prezzo: 12000,
      anniUso: 8,
      oreAnno: 200
    });
    expect(r).toEqual({ ok: true, stima: 7.5 });
  });

  it('campi facoltativi vuoti = zero manutenzione e niente gasolio', () => {
    // (10000/5 + 0) / 400 = 5
    const r = stimaCostoOrario({
      prezzo: 10000,
      anniUso: 5,
      oreAnno: 400,
      manutenzioneAnno: '',
      litriOra: '',
      prezzoLitro: null
    });
    expect(r).toEqual({ ok: true, stima: 5 });
  });

  it('arrotonda a 0,50 €', () => {
    expect(arrotondaMezzoEuro(12.24)).toBe(12);
    expect(arrotondaMezzoEuro(12.25)).toBe(12.5);
    expect(arrotondaMezzoEuro(12.74)).toBe(12.5);
    expect(arrotondaMezzoEuro(12.75)).toBe(13);
    // (9000/10 + 0) / 700 ≈ 1.2857 → 1.5
    const r = stimaCostoOrario({ prezzo: 9000, anniUso: 10, oreAnno: 700 });
    expect(r.ok).toBe(true);
    expect(r.stima).toBe(1.5);
  });

  it('input non validi (0 o negativi)', () => {
    expect(stimaCostoOrario({ prezzo: 0, anniUso: 5, oreAnno: 100 }).ok).toBe(false);
    expect(stimaCostoOrario({ prezzo: 1000, anniUso: -1, oreAnno: 100 }).ok).toBe(false);
    expect(stimaCostoOrario({ prezzo: 1000, anniUso: 5, oreAnno: 0 }).ok).toBe(false);
    expect(stimaCostoOrario({ prezzo: 1000, anniUso: 5, oreAnno: 100, litriOra: 5 }).ok).toBe(false);
  });
});

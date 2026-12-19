import { describe, expect, it } from 'vitest';
import { checkFarewellIntent } from '../../core/js/tony/tony-congedo.js';

describe('checkFarewellIntent', () => {
  it('«ciao» primo messaggio (tonyHaGiaRisposto=false) → no', () => {
    expect(checkFarewellIntent('ciao', { tonyHaGiaRisposto: false })).toBe(false);
  });

  it('«ciao» dopo risposta Tony → sì', () => {
    expect(checkFarewellIntent('ciao', { tonyHaGiaRisposto: true })).toBe(true);
  });

  it('congedo esplicito e insulti → sì', () => {
    expect(checkFarewellIntent('vattene', { tonyHaGiaRisposto: false })).toBe(true);
    expect(checkFarewellIntent('vai via', { tonyHaGiaRisposto: false })).toBe(true);
    expect(checkFarewellIntent('fermati', { tonyHaGiaRisposto: false })).toBe(true);
    expect(checkFarewellIntent('basta', { tonyHaGiaRisposto: false })).toBe(true);
    expect(checkFarewellIntent('sei stupido', { tonyHaGiaRisposto: false })).toBe(true);
  });

  it('«ciao, mi segni le ore?» → no', () => {
    expect(checkFarewellIntent('ciao, mi segni le ore?', { tonyHaGiaRisposto: true })).toBe(false);
  });

  it('conferma con cortesia non è congedo', () => {
    expect(checkFarewellIntent('sì grazie', { tonyHaGiaRisposto: true })).toBe(false);
    expect(checkFarewellIntent('sì va bene così', { tonyHaGiaRisposto: true })).toBe(false);
    expect(checkFarewellIntent('sì, a posto', { tonyHaGiaRisposto: true })).toBe(false);
    expect(checkFarewellIntent('ok grazie', { tonyHaGiaRisposto: true })).toBe(false);
    expect(checkFarewellIntent('vai grazie', { tonyHaGiaRisposto: true })).toBe(false);
    expect(checkFarewellIntent('apri grazie', { tonyHaGiaRisposto: true })).toBe(false);
    expect(checkFarewellIntent('sì', { tonyHaGiaRisposto: true, tonyOffriva: true })).toBe(false);
    expect(checkFarewellIntent('ok', { tonyHaGiaRisposto: true, tonyOffriva: true })).toBe(false);
  });

  it('congedi espliciti restano congedi', () => {
    expect(checkFarewellIntent('grazie ciao', { tonyHaGiaRisposto: true })).toBe(true);
    expect(checkFarewellIntent('basta così', { tonyHaGiaRisposto: true })).toBe(true);
    expect(checkFarewellIntent('a posto così', { tonyHaGiaRisposto: true })).toBe(true);
  });
});

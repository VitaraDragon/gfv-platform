import { afterEach, describe, expect, it, vi } from 'vitest';
import { calcolaGiorniEffettiviLavoro } from '../../core/admin/js/lavoro-giorni-effettivi.js';

const giorno = (a, m, g) => new Date(a, m - 1, g);

function mockOggi(y, m, g) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(y, m - 1, g, 12, 0, 0));
}

describe('calcolaGiorniEffettiviLavoro', () => {
  afterEach(() => vi.useRealTimers());

  it('in_corso: conta fino a oggi (inclusivo)', () => {
    mockOggi(2026, 10, 21);
    const lavoro = {
      stato: 'in_corso',
      dataInizio: giorno(2026, 10, 20)
    };
    expect(calcolaGiorniEffettiviLavoro(lavoro)).toBe(2);
  });

  it('completato: si ferma a completatoIl', () => {
    mockOggi(2026, 10, 25);
    const lavoro = {
      stato: 'completato',
      dataInizio: giorno(2026, 10, 10),
      completatoIl: giorno(2026, 10, 12)
    };
    expect(calcolaGiorniEffettiviLavoro(lavoro)).toBe(3);
  });

  it('completato senza completatoIl né approvatoIl: null', () => {
    mockOggi(2026, 10, 21);
    expect(
      calcolaGiorniEffettiviLavoro({
        stato: 'completato',
        dataInizio: giorno(2026, 10, 1)
      })
    ).toBe(null);
  });

  it('completato_da_approvare: usa approvatoIl se manca completatoIl', () => {
    mockOggi(2026, 10, 30);
    expect(
      calcolaGiorniEffettiviLavoro({
        stato: 'completato_da_approvare',
        dataInizio: giorno(2026, 10, 5),
        approvatoIl: giorno(2026, 10, 7)
      })
    ).toBe(3);
  });

  it('Firestore Timestamp via toDate()', () => {
    mockOggi(2026, 10, 21);
    const dataInizio = giorno(2026, 10, 21);
    expect(
      calcolaGiorniEffettiviLavoro({
        stato: 'in_corso',
        dataInizio: { toDate: () => new Date(dataInizio.getTime()) }
      })
    ).toBe(1);
  });

  it('senza dataInizio: null', () => {
    expect(calcolaGiorniEffettiviLavoro({ stato: 'in_corso' })).toBe(null);
  });
});
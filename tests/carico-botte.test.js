/**
 * Carico botte, concentrazione g/hl e ml/hl, riquadri di riepilogo.
 */
import { describe, expect, it } from 'vitest';
import {
  calcolaCaricoBotte,
  concentrazioneMiscela,
  testoRipartizioneBotti
} from '../shared/js/carico-botte.js';
import { htmlRiepilogoMiscela } from '../shared/js/riepilogo-miscela.js';
import { calcolaMiscela, righeTrattamentoDaMiscela } from '../shared/js/registro-trattamenti.js';
import { titoloModaleRegistro, noteModaleDaLavoro } from '../shared/js/integra-modale-registro.js';

const PRODOTTI = [
  { nome: 'Rame', doseHa: 2, unita: 'kg' },
  { nome: 'Bagnante', doseHa: 0.2, unita: 'L' }
];

describe('calcolaCaricoBotte', () => {
  it('campo minore di 1 botte: 2,19 hl su botte 4 hl', () => {
    const carico = calcolaCaricoBotte({
      superficieHa: 1,
      acquaHlHa: 2.19,
      capacitaBotteHl: 4,
      prodotti: PRODOTTI
    });
    expect(carico.ok).toBe(true);
    expect(carico.acquaTotaleHl).toBeCloseTo(2.19, 4);
    expect(carico.bottiPiene).toBe(0);
    expect(carico.acquaBotteParzialeHl).toBeCloseTo(2.19, 4);
    expect(testoRipartizioneBotti(carico)).toBe('1 botte parziale da 2,19 hl');
    expect(carico.prodottiTotaleCampo[0].quantita).toBeCloseTo(2, 4);
    expect(carico.prodottiBottePiena[0].quantita).toBeCloseTo(2 * 4 / 2.19, 3);
    expect(carico.prodottiBotteParziale[0].quantita).toBeCloseTo(2, 4);
  });

  it('multiplo esatto 8 hl su botte 4 hl: 2 botti piene, nessun resto', () => {
    const carico = calcolaCaricoBotte({
      superficieHa: 2,
      acquaHlHa: 4,
      capacitaBotteHl: 4,
      prodotti: PRODOTTI
    });
    expect(carico.acquaTotaleHl).toBe(8);
    expect(carico.bottiPiene).toBe(2);
    expect(carico.acquaBotteParzialeHl).toBe(0);
    expect(testoRipartizioneBotti(carico)).toBe('2 botti piene da 4 hl');
    expect(carico.prodottiBottePiena[0].quantita).toBeCloseTo(2, 4);
  });

  it('campo con resto: 10 hl su botte 4 hl, somma = totale campo', () => {
    const carico = calcolaCaricoBotte({
      superficieHa: 2.5,
      acquaHlHa: 4,
      capacitaBotteHl: 4,
      prodotti: PRODOTTI
    });
    expect(carico.acquaTotaleHl).toBe(10);
    expect(carico.bottiPiene).toBe(2);
    expect(carico.acquaBotteParzialeHl).toBe(2);
    expect(testoRipartizioneBotti(carico)).toBe('2 botti piene da 4 hl + 1 botte finale da 2 hl');
    const piena = carico.prodottiBottePiena[0].quantita;
    const finale = carico.prodottiBotteParziale[0].quantita;
    expect(piena).toBeCloseTo(2, 4);
    expect(finale).toBeCloseTo(1, 4);
    expect(2 * piena + finale).toBeCloseTo(carico.prodottiTotaleCampo[0].quantita, 4);
  });

  it('acqua, capacità o superficie mancanti: niente NaN, totale campo integro', () => {
    const senzaAcqua = calcolaCaricoBotte({
      superficieHa: 2,
      capacitaBotteHl: 4,
      prodotti: PRODOTTI
    });
    expect(senzaAcqua.ok).toBe(false);
    expect(senzaAcqua.prodottiTotaleCampo[0].quantita).toBe(4);
    expect(Number.isNaN(senzaAcqua.acquaTotaleHl)).toBe(false);

    const senzaBotte = calcolaCaricoBotte({
      superficieHa: 2,
      acquaHlHa: 4,
      prodotti: PRODOTTI
    });
    expect(senzaBotte.ok).toBe(false);
    expect(senzaBotte.mancaCapacita).toBe(true);
    expect(senzaBotte.prodottiTotaleCampo[0].quantita).toBe(4);

    const senzaHa = calcolaCaricoBotte({
      superficieHa: 0,
      acquaHlHa: 4,
      capacitaBotteHl: 4,
      prodotti: PRODOTTI
    });
    expect(senzaHa.ok).toBe(false);
    expect(senzaHa.bottiPiene).toBeNull();
    expect(JSON.stringify(senzaHa)).not.toMatch(/NaN|Infinity/);
  });
});

describe('concentrazione dose/hl', () => {
  it('kg/ha e L/ha con acqua diventano g/hl e ml/hl', () => {
    expect(concentrazioneMiscela({ doseHa: 1, unita: 'kg', acquaHlHa: 1 }).testo).toBe('1000 g/hl');
    expect(concentrazioneMiscela({ doseHa: 1.2, unita: 'L', acquaHlHa: 10 }).testo).toBe('120 ml/hl');
    expect(concentrazioneMiscela({ doseHa: 1.5, unita: 'kg', acquaHlHa: 4 }).testo).toBe('375 g/hl');
  });

  it('calcolaMiscela riempie dose/hl quando c\'è l\'acqua', () => {
    const miscela = calcolaMiscela({
      ettari: 2,
      ettolitriPerEttaro: 4,
      prodotti: [{ nome: 'Rame', dosePerEttaro: 1.5, unita: 'kg' }]
    });
    expect(miscela.prodotti[0].dosePerEttolitro).toBeCloseTo(0.375, 4);
    expect(miscela.capacitaBotteHl).toBeNull();
  });

  it('la miscela salvata porta la capacità botte sul trattamento', () => {
    const miscela = calcolaMiscela({
      ettari: 2,
      ettolitriPerEttaro: 4,
      capacitaBotteHl: 4,
      prodotti: [{ nome: 'Rame', dosePerEttaro: 1.5, unita: 'kg' }]
    });
    expect(miscela.capacitaBotteHl).toBe(4);
    expect(righeTrattamentoDaMiscela(miscela, 2).capacitaBotteHl).toBe(4);
  });
});

describe('riquadro Totale per il campo', () => {
  it('mostra titolo, ettari, acqua e totale in evidenza', () => {
    const html = htmlRiepilogoMiscela({
      ettolitriPerEttaro: 4,
      ettolitriTotali: 8,
      superficieHa: 2,
      capacitaBotteHl: 4,
      prodotti: [{ nome: 'Rame', dosePerEttaro: 1.094, unita: 'kg', quantita: 2.188 }]
    });
    expect(html).toContain('Totale per il campo');
    expect(html).toContain('2 ha');
    expect(html).toContain('2,188 kg');
    expect(html).toContain('Carico botte');
    expect(html).toContain('2 botti piene da 4 hl');
    expect(html).toMatch(/Dose per ettaro:.* · Concentrazione:/);
  });

  it('arrotonda g/hl e ml/hl a un decimale in visualizzazione', () => {
    expect(concentrazioneMiscela({ doseHa: 1, unita: 'kg', acquaHlHa: 3 }).testo).toBe('333,3 g/hl');
    expect(concentrazioneMiscela({ doseHa: 0.48, unita: 'L', acquaHlHa: 10 }).testo).toBe('48 ml/hl');
    expect(concentrazioneMiscela({ doseHa: 1, unita: 'kg', acquaHlHa: 3 }).valore).toBeCloseTo(333.333, 3);
  });
});

describe('modale Integra', () => {
  it('titolo Integra vs Completa vs Modifica', () => {
    expect(titoloModaleRegistro({ azione: 'integra', categoria: 'concimazione' })).toBe('Integra concimazione');
    expect(titoloModaleRegistro({ azione: 'integra', categoria: 'trattamenti' })).toBe('Integra trattamento');
    expect(titoloModaleRegistro({ azione: 'completa', categoria: 'concimazioni' })).toBe('Completa concimazione');
    expect(titoloModaleRegistro({ azione: 'completa', categoria: 'trattamento' })).toBe('Completa trattamento');
    expect(titoloModaleRegistro({ azione: 'modifica', categoria: 'trattamenti' })).toBe('Modifica trattamento');
  });

  it('precompila le Note dal lavoro se il record è vuoto', () => {
    expect(noteModaleDaLavoro('', { note: 'Miscela usata quella prevista (Mario, 12/12/2026)' }))
      .toBe('Miscela usata quella prevista (Mario, 12/12/2026)');
    expect(noteModaleDaLavoro('già scritta', { note: 'dal lavoro' })).toBe('già scritta');
    expect(noteModaleDaLavoro('', { note: '' })).toBe('');
  });
});

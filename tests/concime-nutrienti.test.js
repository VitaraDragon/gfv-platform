/**
 * Quaderno di campagna — concimi organici/minerali e titoli N, P, K.
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../core/services/firebase-service.js', () => ({
  timestampToDate: (value) => (value && value.toDate ? value.toDate() : value),
  dateToTimestamp: (value) => value
}));
import { Prodotto } from '../modules/magazzino/models/Prodotto.js';
import {
  CHIAVI_CONCIME,
  campiConcimePerSalvataggio,
  kgAzotoPerEttaro,
  normalizzaTipoConcime,
  normalizzaTitolo
} from '../modules/magazzino/services/concime-nutrienti.js';

const UREA = {
  nome: 'Urea 46',
  categoria: 'fertilizzanti',
  unitaMisura: 'kg',
  dosaggioMin: 100,
  dosaggioMax: 200
};

describe('concime-nutrienti', () => {
  it('normalizza il tipo di concime', () => {
    expect(normalizzaTipoConcime('organico')).toBe('organico');
    expect(normalizzaTipoConcime(' Minerale ')).toBe('minerale');
    expect(normalizzaTipoConcime('fogliare')).toBeNull();
    expect(normalizzaTipoConcime('')).toBeNull();
    expect(normalizzaTipoConcime(null)).toBeNull();
  });

  it('normalizza i titoli tra 0 e 100', () => {
    expect(normalizzaTitolo('46')).toBe(46);
    expect(normalizzaTitolo('18,5')).toBe(18.5);
    expect(normalizzaTitolo(0)).toBe(0);
    expect(normalizzaTitolo(101)).toBeNull();
    expect(normalizzaTitolo(-1)).toBeNull();
    expect(normalizzaTitolo('')).toBeNull();
    expect(normalizzaTitolo('abc')).toBeNull();
  });

  it('kg di azoto per ettaro: 100 kg al 46 % su 2 ha → 23', () => {
    expect(kgAzotoPerEttaro({ quantita: 100, unita: 'kg', titoloN: 46, superficieHa: 2 })).toBe(23);
    expect(kgAzotoPerEttaro({ quantita: 1, unita: 'q', titoloN: 46, superficieHa: 2 })).toBe(23);
    expect(kgAzotoPerEttaro({ quantita: 0.1, unita: 't', titoloN: 46, superficieHa: 2 })).toBe(23);
  });

  it('kg di azoto per ettaro: litri o dati mancanti → null', () => {
    expect(kgAzotoPerEttaro({ quantita: 100, unita: 'L', titoloN: 46, superficieHa: 2 })).toBeNull();
    expect(kgAzotoPerEttaro({ quantita: 100, unita: 'pezzi', titoloN: 46, superficieHa: 2 })).toBeNull();
    expect(kgAzotoPerEttaro({ quantita: 100, unita: 'kg', titoloN: null, superficieHa: 2 })).toBeNull();
    expect(kgAzotoPerEttaro({ quantita: 100, unita: 'kg', titoloN: 46, superficieHa: 0 })).toBeNull();
    expect(kgAzotoPerEttaro({ unita: 'kg', titoloN: 46, superficieHa: 2 })).toBeNull();
    expect(kgAzotoPerEttaro()).toBeNull();
  });

  it('salvataggio: solo i campi compilati su un concime nuovo', () => {
    expect(campiConcimePerSalvataggio({ tipoConcime: 'minerale', titoloN: '46', titoloP2O5: '', titoloK2O: '' }, null, 'fertilizzanti'))
      .toEqual({ tipoConcime: 'minerale', titoloN: 46 });
    expect(campiConcimePerSalvataggio({}, { nome: 'vecchio' }, 'fertilizzanti')).toEqual({});
  });

  it('salvataggio: svuotare un campo già presente lo azzera', () => {
    expect(campiConcimePerSalvataggio({ tipoConcime: 'organico' }, { tipoConcime: 'organico', titoloN: 3 }, 'fertilizzanti'))
      .toEqual({ tipoConcime: 'organico', titoloN: null });
  });

  it('salvataggio: un prodotto non fertilizzante non riceve campi', () => {
    expect(campiConcimePerSalvataggio({ tipoConcime: 'minerale', titoloN: '46' }, null, 'fitofarmaci')).toEqual({});
    expect(campiConcimePerSalvataggio({ tipoConcime: 'minerale' }, { titoloN: 46 }, 'altro')).toEqual({ titoloN: null });
  });
});

describe('Prodotto — tipo e titoli', () => {
  it('un concime salva tipo e titoli normalizzati', () => {
    const p = new Prodotto({ ...UREA, tipoConcime: ' Minerale ', titoloN: '46', titoloP2O5: 0, titoloK2O: '150' });
    const out = p.toFirestore();
    expect(out.tipoConcime).toBe('minerale');
    expect(out.titoloN).toBe(46);
    expect(out.titoloP2O5).toBe(0);
    expect(out.titoloK2O).toBeNull();
  });

  it('un concime vecchio senza campi non riceve chiavi nuove', () => {
    const p = new Prodotto({ ...UREA });
    p.update({ note: 'aggiornato' });
    const out = p.toFirestore();
    for (const chiave of CHIAVI_CONCIME) expect(out).not.toHaveProperty(chiave);
  });

  it('update applica i campi concime su un prodotto che li aveva', () => {
    const p = new Prodotto({ ...UREA, titoloN: 20 });
    p.update({ titoloN: 46 });
    expect(p.toFirestore().titoloN).toBe(46);
  });

  it('un prodotto non fertilizzante non salva i campi', () => {
    const p = new Prodotto({
      nome: 'Rame', categoria: 'fitofarmaci', unitaMisura: 'kg',
      tipoConcime: 'minerale', titoloN: 10, titoloP2O5: 5, titoloK2O: 5
    });
    const out = p.toFirestore();
    for (const chiave of CHIAVI_CONCIME) expect(out).not.toHaveProperty(chiave);
  });

  it('il form ha il riquadro concime nascosto, in pagina e nel bootstrap di test', () => {
    for (const file of ['modules/magazzino/views/prodotti-standalone.html', 'modules/magazzino/views/prodotti-test-bootstrap.html']) {
      const html = readFileSync(join(process.cwd(), file), 'utf8');
      expect(html).toContain('id="prodotto-concime-group" hidden');
      expect(html).toContain('Organico (letame, liquame, digestato, compost)');
      expect(html).toContain('Minerale (chimico, compresi i fogliari)');
      expect(html).toContain('Azoto N %');
      expect(html).toContain('Fosforo P₂O₅ %');
      expect(html).toContain('Potassio K₂O %');
      expect(html).toContain('await collegaConcimeAlForm()');
    }
    const form = readFileSync(join(process.cwd(), 'modules/magazzino/js/prodotto-concime-form.js'), 'utf8');
    expect(form).toContain('campiFase3TrattamentiVisibiliAsync');
  });
});

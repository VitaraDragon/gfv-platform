/**
 * Quaderno di campagna — dati catastali del terreno nel form.
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  catastoDaForm,
  catastoPerForm,
  chiaviCatastoSvuotate
} from '../core/js/terreno-catasto-form.js';

const leggi = (rel) => readFileSync(join(process.cwd(), rel), 'utf8');

describe('terreno-catasto-form', () => {
  it('andata e ritorno di un valore singolo', () => {
    const terreno = { foglio: '12', particella: '345', subalterno: '2', idPcg: 'PCG-1' };
    const form = catastoPerForm(terreno);
    expect(form).toEqual({ foglio: '12', particella: '345', subalterno: '2', idPcg: 'PCG-1' });
    expect(catastoDaForm(form)).toEqual(terreno);
  });

  it('andata e ritorno di un elenco, come lo scrive l\'import PCG', () => {
    const terreno = { foglio: ['12', '13'], particella: ['345', '346', '400'], subalterno: null, idPcg: 'PCG-2' };
    const form = catastoPerForm(terreno);
    expect(form.foglio).toBe('12, 13');
    expect(form.particella).toBe('345, 346, 400');
    expect(form.subalterno).toBe('');
    expect(catastoDaForm(form)).toEqual({
      foglio: ['12', '13'],
      particella: ['345', '346', '400'],
      idPcg: 'PCG-2'
    });
  });

  it('numeri dal PCG si mostrano come testo', () => {
    expect(catastoPerForm({ foglio: 7, particella: [10, 11] })).toMatchObject({ foglio: '7', particella: '10, 11' });
  });

  it('campi vuoti non producono chiavi', () => {
    expect(catastoDaForm({ foglio: '', particella: '  ', subalterno: ' , ,', idPcg: '' })).toEqual({});
    expect(catastoDaForm({})).toEqual({});
    expect(catastoDaForm(null)).toEqual({});
  });

  it('spazi e doppioni si puliscono; un solo elemento resta valore singolo', () => {
    expect(catastoDaForm({ foglio: ' 12 , 12 ,', particella: '5,6' })).toEqual({ foglio: '12', particella: ['5', '6'] });
  });

  it('in modifica segnala solo le chiavi svuotate che prima c\'erano', () => {
    const esistente = { foglio: '12', particella: ['1', '2'], subalterno: null };
    expect(chiaviCatastoSvuotate(esistente, { particella: '1' })).toEqual(['foglio']);
    expect(chiaviCatastoSvuotate({ nome: 'vecchio' }, {})).toEqual([]);
    expect(chiaviCatastoSvuotate(null, {})).toEqual([]);
  });

  it('la sezione «Dati catastali» è nel form e nel bootstrap di test', () => {
    for (const file of ['core/terreni-standalone.html', 'core/terreni-test-bootstrap.html']) {
      const html = leggi(file);
      expect(html).toContain('id="terreno-catasto-section"');
      expect(html).toContain('Dati catastali');
      for (const id of ['terreno-foglio', 'terreno-particella', 'terreno-subalterno', 'terreno-id-pcg']) {
        expect(html).toContain(`id="${id}"`);
      }
    }
  });
});

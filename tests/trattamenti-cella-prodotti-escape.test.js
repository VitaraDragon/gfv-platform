/**
 * Escape HTML della colonna prodotti in lista trattamenti (coltura).
 */
import { describe, expect, it } from 'vitest';
import { htmlCellaProdottiLista } from '../shared/js/trattamenti-coltura-page.js';

const XSS = '<img src=x onerror=alert(1)>';

describe('htmlCellaProdottiLista', () => {
  it('escapa il testo libero Prodotti usati (Opzione A)', () => {
    const html = htmlCellaProdottiLista({ prodottiUsatiTesto: XSS }, true);
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).toBe('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('escapa i nomi prodotto della miscela', () => {
    const daLista = htmlCellaProdottiLista({
      trattamento: { prodotti: [{ prodotto: XSS }, { prodotto: 'Rame' }] }
    }, false);
    expect(daLista).not.toContain('<img');
    expect(daLista).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(daLista).toContain('Rame');

    const singolo = htmlCellaProdottiLista({
      trattamento: { prodotto: XSS }
    }, false);
    expect(singolo).toBe('&lt;img src=x onerror=alert(1)&gt;');
  });
});

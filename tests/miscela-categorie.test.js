/**
 * Quaderno di campagna — miscela con fitofarmaci e concime fogliare.
 * @vitest-environment jsdom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { separaMiscelaDifesaNutrizione } from '../shared/js/miscela-categorie.js';
import { riempiSelectProdottiMiscela } from '../shared/js/registro-trattamenti-lavoro.js';

const PRODOTTI = [
  { id: 'rame', nome: 'Poltiglia bordolese', categoria: 'fitofarmaci', unitaMisura: 'kg', attivo: true },
  { id: 'fogliare', nome: 'Concime fogliare NPK', categoria: 'fertilizzanti', unitaMisura: 'L', attivo: true },
  { id: 'zolfo', nome: 'Zolfo bagnabile', categoria: 'Fitofarmaco', unitaMisura: 'kg', attivo: true }
];

afterEach(() => {
  document.body.innerHTML = '';
});

describe('tendina della miscela', () => {
  it('un fertilizzante resta tra le opzioni insieme ai fitofarmaci', async () => {
    document.body.innerHTML = '<select id="lavoro-miscela-prodotto"></select>';
    await riempiSelectProdottiMiscela(PRODOTTI, null);
    const valori = Array.from(document.querySelectorAll('#lavoro-miscela-prodotto option')).map((o) => o.value);
    expect(valori).toContain('rame');
    expect(valori).toContain('fogliare');
  });

  it('Gestione lavori legge tutti i prodotti attivi, senza filtro di categoria', () => {
    const src = readFileSync(join(process.cwd(), 'core/admin/js/gestione-lavori-events.js'), 'utf8');
    expect(src).toContain('getAllProdotti({ soloAttivi: true })');
    expect(src).not.toMatch(/getAllProdotti\(\{[^}]*categoria/);
  });
});

describe('separaMiscelaDifesaNutrizione', () => {
  const righe = [
    { prodottoId: 'rame', nome: 'Poltiglia bordolese', dose: 3, unita: 'kg' },
    { prodottoId: 'fogliare', nome: 'Concime fogliare NPK', dose: 2, unita: 'L' },
    { prodottoId: 'zolfo', nome: 'Zolfo bagnabile', dose: 4, unita: 'kg' },
    { prodottoId: null, nome: 'Prodotto scritto a mano', dose: 1, unita: 'L' },
    { prodottoId: 'sconosciuto', nome: 'Non più in magazzino', dose: 1, unita: 'kg' }
  ];

  it('miscela mista fitofarmaco + fogliare divisa correttamente (con Map)', () => {
    const byId = new Map(PRODOTTI.map((p) => [p.id, p]));
    const { difesa, nutrizione } = separaMiscelaDifesaNutrizione(righe, byId);
    expect(nutrizione.map((r) => r.prodottoId)).toEqual(['fogliare']);
    expect(difesa.map((r) => r.nome)).toEqual([
      'Poltiglia bordolese',
      'Zolfo bagnabile',
      'Prodotto scritto a mano',
      'Non più in magazzino'
    ]);
  });

  it('accetta anche un oggetto indicizzato per id', () => {
    const byId = Object.fromEntries(PRODOTTI.map((p) => [p.id, p]));
    expect(separaMiscelaDifesaNutrizione(righe, byId).nutrizione).toHaveLength(1);
  });

  it('righe mancanti o vuote', () => {
    expect(separaMiscelaDifesaNutrizione(null, null)).toEqual({ difesa: [], nutrizione: [] });
    expect(separaMiscelaDifesaNutrizione([null], {})).toEqual({ difesa: [], nutrizione: [] });
  });
});

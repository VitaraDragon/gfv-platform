/**
 * Audit sistemico PR 3: routing giacenze Tony e conteggio lavori aperti.
 * Prefisso tony- così la suite sim:tony:vitest esegue questi casi in CI.
 */
import { createRequire } from 'module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const {
  isDomandaGiacenze,
  formatGiacenzeProdottiReply,
} = require('../functions/tony-giacenze-prodotti.js');
const { tryTonyQuickReplies } = require('../functions/tony-quick-replies.js');
const {
  contaLavoriApertiRiepilogo,
  buildRiepilogoLavoriOreGiorno,
} = require('../functions/tony-riepilogo-lavori-ore-giorno.js');

const prodotti = [
  { id: 'r1', nome: 'Rame ossicloruro 50', categoria: 'fitofarmaci', giacenza: 44, unitaMisura: 'kg', attivo: true },
  { id: 'n1', nome: 'Nitrato ammonico', categoria: 'fertilizzanti', giacenza: 120, unitaMisura: 'kg', attivo: true },
  { id: 'z1', nome: 'Zolfo bagnabile 80', categoria: 'fitofarmaci', giacenza: 71, unitaMisura: 'kg', attivo: true },
  { id: 'c1', nome: 'Urea 46%', categoria: 'fertilizzanti', giacenza: 40, unitaMisura: 'kg', attivo: true },
];

const ctxMagazzino = {
  azienda: { prodotti },
  moduli_attivi: ['magazzino', 'tony'],
  dashboard: { moduli_attivi: ['magazzino', 'tony'] },
};

function lavoriRipetuti(n, stato, prefix) {
  return Array.from({ length: n }, (_, i) => ({
    id: `${prefix}-${i + 1}`,
    stato,
    dataInizio: '2026-12-01',
  }));
}

describe('audit PR3 — giacenze vs trattamenti/terreni', () => {
  it('non tratta i trattamenti e i perimetri come domanda di magazzino', () => {
    const message =
      'Quanti trattamenti abbiamo fatto nel 2026 su Vigna Collina Albana e quali terreni non hanno ancora il perimetro disegnato?';
    expect(isDomandaGiacenze(message, prodotti)).toBe(false);
    expect(formatGiacenzeProdottiReply(message, prodotti, { prodotti })).toBeNull();
    const hit = tryTonyQuickReplies({ message, ctx: ctxMagazzino });
    expect(hit == null || hit.id !== 'query_giacenze_prodotti').toBe(true);
    expect(hit == null || !/trattamenti non è in magazzino/i.test(String(hit.text || ''))).toBe(true);
  });

  it('non tratta le concimazioni eseguite come giacenza di concime', () => {
    const message = 'Quante concimazioni abbiamo eseguito su Campo Sud?';
    expect(isDomandaGiacenze(message, prodotti)).toBe(false);
    expect(formatGiacenzeProdottiReply(message, prodotti, { prodotti })).toBeNull();
    const hit = tryTonyQuickReplies({ message, ctx: ctxMagazzino });
    expect(hit == null || hit.id !== 'query_giacenze_prodotti').toBe(true);
  });

  it('mantiene il fast-path delle vere domande di giacenza', () => {
    expect(isDomandaGiacenze('Quanto nitrato ammonico abbiamo in magazzino?', prodotti)).toBe(true);
    expect(isDomandaGiacenze('Quanti kg di rame abbiamo in magazzino?', prodotti)).toBe(true);
    expect(isDomandaGiacenze('Quanti kg di zolfo abbiamo in magazzino?', prodotti)).toBe(true);
    expect(isDomandaGiacenze('Quali prodotti sono sotto scorta?', prodotti)).toBe(false);

    const hit = tryTonyQuickReplies({
      message: 'Quanto nitrato ammonico abbiamo in magazzino?',
      ctx: ctxMagazzino,
    });
    expect(hit).not.toBeNull();
    expect(hit.id).toBe('query_giacenze_prodotti');
    expect(hit.text).toMatch(/Nitrato ammonico: 120 kg/);
  });
});

describe('audit PR3 — lavori aperti completi', () => {
  it('conta assegnati, rinviati e sospesi nel totale aperto', () => {
    const lavori = [
      ...lavoriRipetuti(17, 'assegnato', 'ass'),
      ...lavoriRipetuti(8, 'rinviato', 'rin'),
      ...lavoriRipetuti(9, 'sospeso', 'sos'),
      ...lavoriRipetuti(3, 'sospeso per assenza', 'spa'),
      ...lavoriRipetuti(5, 'completato', 'cmp'),
      ...lavoriRipetuti(2, 'annullato', 'ann'),
    ];
    const riepilogo = contaLavoriApertiRiepilogo(lavori);
    expect(riepilogo.totaleAperti).toBe(37);
    expect(riepilogo.assegnati).toBe(17);
    expect(riepilogo.rinviati).toBe(8);
    expect(riepilogo.sospesiSemplici).toBe(9);
    expect(riepilogo.sospesiPerAssenza).toBe(3);

    const giorno = buildRiepilogoLavoriOreGiorno(lavori, [], '2026-12-28');
    expect(giorno.lavoriApertiRiepilogo).toEqual(riepilogo);
  });
});

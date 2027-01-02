import { describe, it, expect } from 'vitest';
import {
  buildSottoScortaBriefingFromProdotti,
  buildGuastiApertiBriefingFromGuasti,
  buildScadenzeUrgentiBriefingFromMacchine,
} from '../core/js/dashboard-tony-briefing-text.js';

describe('dashboard-tony-briefing-text', () => {
  it('buildSottoScortaBriefingFromProdotti — nomi prodotti', () => {
    var r = buildSottoScortaBriefingFromProdotti([
      { id: 'p1', nome: 'Urea', scortaMinima: 10, giacenza: 2, attivo: true },
      { id: 'p2', nome: 'Glifosate', scortaMinima: 5, giacenza: 0, attivo: true },
      { id: 'p3', nome: 'Ok', scortaMinima: 5, giacenza: 20, attivo: true },
    ]);
    expect(r.count).toBe(2);
    expect(r.summarySottoScorta).toContain('Urea');
    expect(r.summarySottoScorta).toContain('Glifosate');
  });

  it('include i prodotti sotto zero anche con scorta minima assente o a zero', () => {
    var r = buildSottoScortaBriefingFromProdotti([
      { id: 'g1', nome: 'Gasolio Agricolo', scortaMinima: 0, giacenza: -3.699999999999997, attivo: true },
      { id: 'c1', nome: 'Urea', scortaMinima: 10, giacenza: 2, attivo: true },
      { id: 'ok', nome: 'Semente', scortaMinima: 0, giacenza: 12, attivo: true },
    ]);
    expect(r.count).toBe(2);
    expect(r.summarySottoScorta).toMatch(/sotto zero/);
    expect(r.summarySottoScorta).toContain('Gasolio Agricolo');
    expect(r.summarySottoScorta).toContain('-3,7');
    expect(r.summarySottoScorta).toContain('Urea');
    expect(r.summarySottoScorta).not.toContain('Semente');
  });

  it('buildGuastiApertiBriefingFromGuasti — macchina e generico', () => {
    var macchine = [{ id: 'm1', nome: 'Trattore T5' }];
    var r = buildGuastiApertiBriefingFromGuasti(
      [
        { macchinaId: 'm1', gravita: 'alta', stato: 'aperto' },
        { tipoGuasto: 'generico', tipoProblema: 'Frana', ubicazione: 'Vigna nord', stato: 'in attesa' },
      ],
      macchine
    );
    expect(r.count).toBe(1);
    expect(r.summaryGuasti).toContain('Trattore T5');
    expect(r.summaryGuasti).not.toContain('Frana');
  });

  it('buildScadenzeUrgentiBriefingFromMacchine usa il singolare con una sola scadenza', () => {
    var oggi = new Date();
    var r = buildScadenzeUrgentiBriefingFromMacchine([
      { id: 'm1', nome: 'Trattore T5', prossimaManutenzione: oggi.toISOString() },
    ]);
    expect(r.count).toBe(1);
    expect(r.summaryScadenze).toMatch(/^1 scadenza urgente sui mezzi:/);
    expect(r.summaryScadenze).not.toMatch(/1 scadenze/);
  });
});

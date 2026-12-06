/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  attribuzioneEntrata,
  isEntrataRicavoColtura,
  aggregaRicaviPerModulo,
  quotaStimataConferimenti
} from '../modules/report/services/report-ricavi-registro.js';
import { ripartoProvvisorioPerCampo } from '../core/services/conferimenti-riparto.js';
import { assembleFruttetoReport } from '../modules/report/services/report-frutteto-aggregate.js';

describe('report-ricavi-registro — attribuzione', () => {
  it('attribuisce da fruttetoId e da chiave frutteto:F:R', () => {
    expect(attribuzioneEntrata({ fruttetoId: 'F1', raccoltaId: 'frutteto:F1:R9' })).toEqual({
      modulo: 'frutteto',
      id: 'F1',
      raccoltaId: 'R9'
    });
    expect(attribuzioneEntrata({ raccoltaId: 'frutteto:F2:R1' })).toEqual({
      modulo: 'frutteto',
      id: 'F2',
      raccoltaId: 'R1'
    });
  });

  it('gestisce vendemmia / seminativo / orticole e record vuoto senza eccezioni', () => {
    expect(attribuzioneEntrata({ raccoltaId: 'vendemmia:V1:VD2' })).toEqual({
      modulo: 'vigneto',
      id: 'V1',
      raccoltaId: 'VD2'
    });
    expect(attribuzioneEntrata({ vignetoId: 'V9' }).modulo).toBe('vigneto');
    expect(attribuzioneEntrata({ raccoltaId: 'seminativo:T1:C1' }).modulo).toBe('terreno');
    expect(attribuzioneEntrata({ raccoltaId: 'orticole:T2:C2' }).modulo).toBe('terreno');
    expect(attribuzioneEntrata(null)).toEqual({ modulo: null, id: null, raccoltaId: null });
    expect(attribuzioneEntrata({})).toEqual({ modulo: null, id: null, raccoltaId: null });
    expect(attribuzioneEntrata({ tipo: 'vendita_prodotto', coltura: 'melo' }).modulo).toBeNull();
  });
});

describe('report-ricavi-registro — ricavi certi', () => {
  const base = { startIso: '2026-01-01', endIso: '2026-12-31', modulo: 'frutteto' };

  it('solo vendita_prodotto con importo > 0 conta; altri tipi esclusi', () => {
    const entrate = [
      { id: '1', tipo: 'vendita_prodotto', importo: 100, data: '2026-06-01', fruttetoId: 'F1' },
      { id: '2', tipo: 'acconto', importo: 50, data: '2026-06-02', conferimentoId: 'C1' },
      { id: '3', tipo: 'saldo', importo: 80, data: '2026-06-03', conferimentoId: 'C1' },
      { id: '4', tipo: 'pac_contributo', importo: 200, data: '2026-06-04' },
      { id: '5', tipo: 'altro', importo: 10, data: '2026-06-05' },
      { id: '6', tipo: 'vendita_prodotto', importo: 0, data: '2026-06-06', fruttetoId: 'F1' },
      { id: '7', tipo: 'vendita_prodotto', importo: -5, data: '2026-06-07', fruttetoId: 'F1' },
      { id: '8', tipo: 'vendita_prodotto', importo: 'x', data: '2026-06-08', fruttetoId: 'F1' }
    ];
    const r = aggregaRicaviPerModulo(entrate, base);
    expect(r.perId.get('F1').ricavi).toBe(100);
    expect(r.perId.get('F1').nEntrate).toBe(1);
    expect(r.esclusi.nIncassiConferimento).toBe(2);
    expect(r.esclusi.nAltriTipi).toBe(2);
  });

  it('periodo a cavallo (ISO inclusivo) e nessun doppio conteggio', () => {
    const entrate = [
      { id: 'a', tipo: 'vendita_prodotto', importo: 10, data: '2025-12-31', fruttetoId: 'F1' },
      { id: 'b', tipo: 'vendita_prodotto', importo: 20, data: '2026-01-01', fruttetoId: 'F1' },
      { id: 'c', tipo: 'vendita_prodotto', importo: 30, data: '2026-12-31', fruttetoId: 'F1' },
      { id: 'd', tipo: 'vendita_prodotto', importo: 40, data: '2027-01-01', fruttetoId: 'F1' },
      { id: 'b', tipo: 'vendita_prodotto', importo: 20, data: '2026-01-01', fruttetoId: 'F1' }
    ];
    const r = aggregaRicaviPerModulo(entrate, {
      startIso: '2026-01-01',
      endIso: '2026-12-31',
      modulo: 'frutteto'
    });
    expect(r.perId.get('F1').ricavi).toBe(50);
    expect(r.perId.get('F1').nEntrate).toBe(2);
  });

  it('non attribuite contate; arrotondamento a 2 decimali; mai eccezioni', () => {
    const entrate = [
      { id: '1', tipo: 'vendita_prodotto', importo: 10.005, data: '2026-05-01', fruttetoId: 'F1' },
      { id: '2', tipo: 'vendita_prodotto', importo: 10.004, data: '2026-05-02', fruttetoId: 'F1' },
      { id: '3', tipo: 'vendita_prodotto', importo: 99, data: '2026-05-03', coltura: 'melo' }
    ];
    const r = aggregaRicaviPerModulo(entrate, base);
    expect(r.perId.get('F1').ricavi).toBe(20.01);
    expect(r.esclusi.nNonAttribuite).toBe(1);
    expect(r.esclusi.importoNonAttribuite).toBe(99);
    expect(isEntrataRicavoColtura(null)).toBe(false);
    expect(() => aggregaRicaviPerModulo([null, undefined, {}], base)).not.toThrow();
  });

  it('lega ricavo a raccolta pura via chiave composta', () => {
    const r = aggregaRicaviPerModulo([
      {
        id: '1',
        tipo: 'vendita_prodotto',
        importo: 150,
        data: '2026-09-01',
        fruttetoId: 'F1',
        raccoltaId: 'frutteto:F1:R7'
      }
    ], base);
    expect(r.perId.get('F1').perRaccolta.get('R7')).toBe(150);
  });

  it('vendita con vignetoId ignorata in silenzio dal Frutteto (niente nota senza collegamento)', () => {
    const entrate = [
      {
        id: 'v1',
        tipo: 'vendita_prodotto',
        importo: 500,
        data: '2026-06-10',
        vignetoId: 'V1'
      },
      {
        id: 'free',
        tipo: 'vendita_prodotto',
        importo: 99,
        data: '2026-06-11',
        coltura: 'melo'
      },
      {
        id: 'f1',
        tipo: 'vendita_prodotto',
        importo: 80,
        data: '2026-06-12',
        fruttetoId: 'F1'
      }
    ];
    const agg = aggregaRicaviPerModulo(entrate, base);
    expect(agg.perId.has('F1')).toBe(true);
    expect(agg.perId.get('F1').ricavi).toBe(80);
    expect(agg.perId.has('V1')).toBe(false);
    expect(agg.esclusi.nNonAttribuite).toBe(1);
    expect(agg.esclusi.importoNonAttribuite).toBe(99);

    const report = assembleFruttetoReport({
      frutteti: [{ id: 'F1', nome: 'Melo', superficieEttari: 1 }],
      raccolte: [],
      speseByFruttetoId: {},
      entrate,
      startIso: '2026-01-01',
      endIso: '2026-12-31'
    });
    expect(report.kpi.ricavi).toBe(80);
    expect(report.notes.some((n) => /senza collegamento/i.test(n))).toBe(true);
    expect(report.notes.filter((n) => /senza collegamento/i.test(n)).join(' '))
      .toMatch(/1 vendit/);
    expect(report.notes.some((n) => /500/.test(n) && /senza collegamento/i.test(n))).toBe(false);
  });
});



describe('report-ricavi-registro — quotaStimataConferimenti', () => {
  const periodo = { startIso: '2026-01-01', endIso: '2026-12-31', modulo: 'frutteto' };

  it('(a) riparto proporzionale ai q netti (anche kg/q misti)', () => {
    const consegne = [
      { conferimentoId: 'C1', data: '2026-09-01', quantitaNetta: 30, unita: 'q', fruttetoId: 'FA' },
      { conferimentoId: 'C1', data: '2026-09-02', quantitaNetta: 7000, unita: 'kg', fruttetoId: 'FB' }
    ];
    const entrate = [
      { tipo: 'acconto', importo: 400, conferimentoId: 'C1', data: '2026-10-01' },
      { tipo: 'saldo', importo: 600, conferimentoId: 'C1', data: '2026-11-01' }
    ];
    const r = quotaStimataConferimenti(consegne, entrate, periodo);
    expect(r.perId.get('FA').quotaEuro).toBe(300);
    expect(r.perId.get('FB').quotaEuro).toBe(700);
  });

  it('(b) saldo anno dopo resta sulla consegna; nuovo saldo aumenta la quota', () => {
    const consegne = [
      { conferimentoId: 'C1', data: '2026-09-15', quantitaNetta: 10, unita: 'q', fruttetoId: 'F1' }
    ];
    const entrate1 = [
      { tipo: 'acconto', importo: 200, conferimentoId: 'C1', data: '2026-10-01' },
      { tipo: 'saldo', importo: 300, conferimentoId: 'C1', data: '2027-03-10' }
    ];
    const r1 = quotaStimataConferimenti(consegne, entrate1, periodo);
    expect(r1.perId.get('F1').quotaEuro).toBe(500);

    const entrate2 = [
      ...entrate1,
      { tipo: 'saldo', importo: 100, conferimentoId: 'C1', data: '2027-06-01' }
    ];
    const r2 = quotaStimataConferimenti(consegne, entrate2, periodo);
    expect(r2.perId.get('F1').quotaEuro).toBe(600);
  });

  it('(c) denominatore = tutte le consegne (anche fuori periodo)', () => {
    const consegne = [
      { conferimentoId: 'C1', data: '2026-09-01', quantitaNetta: 40, unita: 'q', fruttetoId: 'F1' },
      { conferimentoId: 'C1', data: '2025-09-01', quantitaNetta: 60, unita: 'q', fruttetoId: 'F1' }
    ];
    const entrate = [
      { tipo: 'saldo', importo: 1000, conferimentoId: 'C1', data: '2026-12-01' }
    ];
    const r = quotaStimataConferimenti(consegne, entrate, periodo);
    // Solo la consegna 2026 in periodo: 1000 × 40/100 = 400
    expect(r.perId.get('F1').quotaEuro).toBe(400);
  });

  it('(d) consegne senza incassi → quota null e senzaIncassi', () => {
    const consegne = [
      { conferimentoId: 'C1', data: '2026-09-01', quantitaNetta: 10, unita: 'q', fruttetoId: 'F1' }
    ];
    const r = quotaStimataConferimenti(consegne, [], periodo);
    expect(r.perId.get('F1').quotaEuro).toBeNull();
    expect(r.perId.get('F1').senzaIncassi).toBe(true);
    expect(r.note.nConsegneSenzaIncassi).toBe(1);
  });

  it('(e) conferimento con incassi senza consegne → solo note', () => {
    const entrate = [
      { tipo: 'acconto', importo: 250, conferimentoId: 'CX', data: '2026-06-01' }
    ];
    const r = quotaStimataConferimenti([], entrate, periodo);
    expect(r.perId.size).toBe(0);
    expect(r.note.nConferimentiSenzaConsegne).toBe(1);
    expect(r.note.importoSenzaConsegne).toBe(250);
  });

  it('(f) non_attribuito in note; vigneto/terreno ignorati per frutteto', () => {
    const consegne = [
      { conferimentoId: 'C1', data: '2026-09-01', quantitaNetta: 50, unita: 'q' },
      { conferimentoId: 'C1', data: '2026-09-02', quantitaNetta: 50, unita: 'q', vignetoId: 'V1' },
      { conferimentoId: 'C1', data: '2026-09-03', quantitaNetta: 50, unita: 'q', fruttetoId: 'F1' }
    ];
    const entrate = [
      { tipo: 'saldo', importo: 900, conferimentoId: 'C1', data: '2026-10-01' }
    ];
    const r = quotaStimataConferimenti(consegne, entrate, periodo);
    expect(r.perId.get('F1').quotaEuro).toBe(300);
    expect(r.note.nConsegneNonAttribuite).toBe(1);
    expect(r.note.quotaEuroNonAttribuita).toBe(300);
    expect(r.perId.has('V1')).toBe(false);
  });

  it('(g) coerenza con ripartoProvvisorioPerCampo a periodo pieno (±0,01)', () => {
    const consegne = [
      { conferimentoId: 'C1', data: '2026-08-01', quantitaNetta: 33.3, unita: 'q', fruttetoId: 'FA' },
      { conferimentoId: 'C1', data: '2026-08-02', quantitaNetta: 66.7, unita: 'q', fruttetoId: 'FB' }
    ];
    const entrate = [
      { tipo: 'acconto', importo: 123.45, conferimentoId: 'C1', data: '2026-09-01' },
      { tipo: 'saldo', importo: 876.55, conferimentoId: 'C1', data: '2026-10-01' }
    ];
    const stima = quotaStimataConferimenti(consegne, entrate, periodo);
    const riparto = ripartoProvvisorioPerCampo(consegne, entrate, 'C1');
    const sumStima = (stima.perId.get('FA')?.quotaEuro || 0)
      + (stima.perId.get('FB')?.quotaEuro || 0);
    const sumRiparto = riparto.perCampo
      .filter((p) => p.key.startsWith('frutteto:'))
      .reduce((a, p) => a + Number(p.quotaEuro), 0);
    expect(Math.abs(sumStima - sumRiparto)).toBeLessThanOrEqual(0.01);
  });

  it('(h) q ≤ 0 ignorate; nessuna eccezione su incompleti', () => {
    expect(() => quotaStimataConferimenti(
      [null, { conferimentoId: 'C1', data: '2026-01-01', quantitaNetta: 0, fruttetoId: 'F1' }],
      [null, {}],
      periodo
    )).not.toThrow();
  });
});

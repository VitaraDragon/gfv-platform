/**
 * @vitest-environment node
 * PR 3: gasolio, report, panoramica, ore macchina, KPI ore da validare.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import {
  formatPrezzoTotaleCell,
  formatPrezzoCell
} from '../modules/magazzino/lib/movimento-prezzo-celle.js';
import { assembleMacchineReport } from '../modules/report/services/report-macchine-aggregate.js';
import { filterUsciteMagazzinoPerEconomici } from '../modules/report/services/report-economici-aggregate.js';
import {
  mergeDiarioEOreValidate,
  totaleOrePanoramica
} from '../core/js/statistiche-panoramica-ore.js';
import {
  contaOreManagerDaValidareSuLavoro,
  contaOreCodaValidazioneSuLavoro,
  oreVisibileInCodaValidazione
} from '../core/services/manodopera-ore-validazione-scope.js';
import { calcolaContatoriOreValidazione } from '../core/services/ore-operai-logic.js';
import {
  oreMacchinaEffettive,
  mezzoDaLavoroInValidazione,
  operaioEreditaMezzoDelLavoro
} from '../core/services/ore-operai-logic.js';
import { withMezzoOreMacchina } from '../modules/report/services/report-macchine-shared.js';

const require = createRequire(import.meta.url);
const { prezzoUnitarioDaProdotto } = require('../functions/lib/registra-pieno-campo-core.js');

describe('Gasolio: prezzo pieno campo e celle Movimenti', () => {
  it('registraPienoCampo eredita il prezzo unitario del prodotto', () => {
    expect(prezzoUnitarioDaProdotto({ prezzoUnitario: 1.35 })).toBe(1.35);
  });

  it('formatPrezzoTotaleCell non mostra 0,00 € se il prezzo è null', () => {
    expect(formatPrezzoTotaleCell(null, 40)).toBe('—');
    expect(formatPrezzoTotaleCell(null, 40)).not.toBe('0.00');
    expect(formatPrezzoCell(null)).toBe('—');
  });

  it('formatPrezzoTotaleCell usa il prezzo di anagrafica se il movimento non ce l\'ha', () => {
    expect(formatPrezzoTotaleCell(null, 40, { prezzoUnitario: 1.35 })).toBe('54.00');
  });
});

describe('Report Macchine: pieni visibili anche senza ore validate', () => {
  it('non è vuoto se ci sono litri/costo carburante e oreTotali === 0', () => {
    const carburanteByMacchinaId = new Map([
      ['t5', { litri: 40, costo: 54, costoMissing: false, movimenti: [] }]
    ]);
    const macchineMetaById = new Map([
      ['t5', { nome: 'T5', tipoMacchina: 'trattore' }]
    ]);
    const report = assembleMacchineReport({
      lines: [],
      linesDaValidare: [],
      carburanteByMacchinaId,
      macchineMetaById
    });
    expect(report.kpi.oreTotali).toBe(0);
    expect(report.empty).toBe(false);
    expect(report.byMezzo).toHaveLength(1);
    expect(report.byMezzo[0].litri).toBe(40);
    expect(report.byMezzo[0].costoCarburante).toBe(54);
    expect(report.kpi.litriTotali).toBe(40);
  });
});

describe('Report Economici: scarichi diretti da lavoro', () => {
  it('include origineTrattamentoModulo lavoro e esclude trattamenti coltura e pieni', () => {
    const uscite = filterUsciteMagazzinoPerEconomici(
      [
        { id: 'lav', tipo: 'uscita', origineTrattamentoId: 'lav1', origineTrattamentoModulo: 'lavoro' },
        { id: 'colt', tipo: 'uscita', origineTrattamentoId: 'tr1', origineTrattamentoModulo: 'vigneto' },
        { id: 'fuel', tipo: 'uscita', origineCarburante: 'pieno' },
        { id: 'man', tipo: 'uscita' }
      ],
      []
    );
    expect(uscite.map((m) => m.id)).toEqual(['lav', 'man']);
  });
});

describe('Statistiche Panoramica: ore validate Gestione Lavori', () => {
  it('somma Diario e ore validate senza doppio conteggio', () => {
    const diario = [
      { id: 'a1', data: '2026-03-10', oreNette: 2, tipoLavoro: 'Potatura', terrenoId: 't1', terrenoNome: 'Vigna' },
      { id: 'a2', data: '2026-03-10', oreNette: 8, tipoLavoro: 'Aratura', terrenoId: 't1', lavoroId: 'L1' }
    ];
    const oreRows = [
      {
        lavoroId: 'L1',
        lavoro: { tipoLavoro: 'Aratura', terrenoId: 't1', terrenoNome: 'Vigna' },
        ora: { stato: 'validate', data: '2026-03-10', oreNette: 8, operaioId: 'op1' }
      }
    ];
    const righe = mergeDiarioEOreValidate(diario, oreRows, {});
    expect(totaleOrePanoramica(righe)).toBe(10);
    expect(righe).toHaveLength(2);
  });
});

describe('Ore macchina: fallback da lavoro e ore nette', () => {
  it('eredita mezzo e ore nette se oreMacchina manca', () => {
    const lavoro = { macchinaId: 'tr1', attrezzoId: 'at1', operaioId: 'op1' };
    expect(operaioEreditaMezzoDelLavoro('op1', lavoro)).toBe(true);
    expect(mezzoDaLavoroInValidazione({ operaioId: 'op1' }, lavoro)).toEqual({
      macchinaId: 'tr1',
      attrezzoId: 'at1'
    });
    expect(oreMacchinaEffettive({ operaioId: 'op1', oreNette: 4 }, lavoro)).toBe(4);
    const resolved = withMezzoOreMacchina({ operaioId: 'op1', oreNette: 4 }, lavoro);
    expect(resolved.oreMacchina).toBe(4);
    expect(resolved.macchinaId).toBe('tr1');
  });

  it('con mezzo, oreMacchina 0 ripiega sulle ore nette', () => {
    expect(oreMacchinaEffettive({ macchinaId: 'tr1', oreMacchina: 0, oreNette: 4 })).toBe(4);
  });
});

describe('KPI Dashboard Ore da validare = coda Validazione Ore', () => {
  it('contaOreManagerDaValidareSuLavoro coincide con la coda manager', () => {
    const lavoroAutonomo = { operaioId: 'op1', caposquadraId: null };
    const lavoroSquadra = { operaioId: null, caposquadraId: 'capo1' };
    const oreAuto = [{ stato: 'da_validare', operaioId: 'op1', oreNette: 0.5 }];
    const oreSquadra = [
      { stato: 'da_validare', operaioId: 'capo1', oreNette: 0.5 },
      { stato: 'da_validare', operaioId: 'op2', oreNette: 3 }
    ];
    expect(contaOreManagerDaValidareSuLavoro(lavoroAutonomo, oreAuto)).toBe(1);
    expect(contaOreManagerDaValidareSuLavoro(lavoroSquadra, oreSquadra)).toBe(1);

    const righe = [
      { ...oreAuto[0], lavoro: lavoroAutonomo },
      { ...oreSquadra[0], lavoro: lavoroSquadra },
      { ...oreSquadra[1], lavoro: lavoroSquadra }
    ];
    const coda = calcolaContatoriOreValidazione(righe, {
      userId: 'mgr1',
      isCaposquadra: false,
      isManager: true
    });
    expect(coda.daValidare).toHaveLength(2);
    expect(
      contaOreCodaValidazioneSuLavoro(lavoroAutonomo, oreAuto, { isManager: true })
      + contaOreCodaValidazioneSuLavoro(lavoroSquadra, oreSquadra, { isManager: true })
    ).toBe(coda.daValidare.length);

    expect(oreVisibileInCodaValidazione({
      oraData: oreSquadra[1],
      lavoroData: lavoroSquadra,
      userId: 'mgr1',
      isCaposquadra: false,
      isManager: true
    })).toBe(false);
  });
});

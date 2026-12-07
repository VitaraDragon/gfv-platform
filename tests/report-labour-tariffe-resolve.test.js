/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  resolveTariffaOperaio,
  resolveTariffaOperaioWithMissing,
  noteOreSenzaTariffa
} from '../modules/report/services/report-labour-tariffe-resolve.js';
import { costiFromOreBundle } from '../modules/report/services/report-economici-labour-costs.js';

describe('resolveTariffaOperaio — senza default Report', () => {
  it('personalizzata o config tipo; altrimenti null (niente 10/12/15); 0 = mancante', () => {
    expect(resolveTariffaOperaio(null, { tariffaPersonalizzata: 18 })).toEqual({
      tariffa: 18,
      fromConfig: true
    });
    expect(resolveTariffaOperaio({ semplice: 11 }, { tipoOperaio: 'semplice' })).toEqual({
      tariffa: 11,
      fromConfig: true
    });
    expect(resolveTariffaOperaio(null, { tariffaPersonalizzata: 0 }).tariffa).toBeNull();
    const missing = resolveTariffaOperaio(null, { tipoOperaio: 'semplice' });
    expect(missing.fromConfig).toBe(false);
    expect(missing.tariffa).toBeNull();
    expect(noteOreSenzaTariffa(3.5)).toBe('3,5 h senza tariffa escluse');
  });

  it('withMissing: tipo senza config → missing (non più default 10)', () => {
    const r = resolveTariffaOperaioWithMissing(null, { tipoOperaio: 'specializzato' });
    expect(r.missing).toBe(true);
    expect(r.tariffa).toBeNull();
  });
});

describe('costiFromOreBundle — ore senza tariffa escluse, altre sommate', () => {
  it('operaio con tipo ma senza config escluso; altro con tariffa sommato; partial', () => {
    const lavoro = {
      id: 'lav1',
      tipoLavoro: 'Potatura',
      dataInizio: '2026-01-10',
      terrenoId: 't1'
    };
    const oreDocs = [
      { stato: 'validate', oreNette: 4, data: '2026-01-10', operaioId: 'opOk' },
      { stato: 'validate', oreNette: 3, data: '2026-01-10', operaioId: 'opNo' }
    ];
    const ctx = {
      usersById: new Map([
        ['opOk', { id: 'opOk', nome: 'A', cognome: 'Ok', tariffaPersonalizzata: 20 }],
        ['opNo', { id: 'opNo', nome: 'B', cognome: 'No', tipoOperaio: 'semplice' }]
      ]),
      tariffeOperai: null,
      macchineById: new Map(),
      macchineNomiById: new Map(),
      hasParco: false,
      tariffaProprietario: 15,
      tariffaProprietarioConfigurata: false
    };
    const r = costiFromOreBundle(lavoro, oreDocs, ctx);
    expect(r.ore).toBe(7);
    expect(r.costoManodopera).toBe(80); // solo 4×20
    expect(r.missingManodopera).toBe(true);
    expect(r.oreSenzaTariffa).toBe(3);
  });
});

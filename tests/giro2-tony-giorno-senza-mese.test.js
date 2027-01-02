/**
 * Giorno detto senza mese («il 31»): prossima data valida per un lavoro,
 * ultima data valida per ore e trattamenti. Codice reale, date fisse.
 *
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const { resolveWeekdayDate } = require('../functions/tony-lavoro-entity-parser.js');
const { resolveRelativeDate } = require('../functions/tony-activity-patterns.js');
const { parsePeriodoRiepilogo, parseIntervalloPeriodo } = require('../functions/tony-riepilogo-lavori-ore-giorno.js');
const { parseGiornoRichiesto } = require('../functions/tony-manodopera-giorno-context.js');
const { tryMeteoGiornoQuickReply, enrichPrevisioniGiornaliereForTony } = require('../functions/meteo-service.js');
const annoServer = require('../functions/tony-anno-date.js');

import * as annoClient from '../core/js/tony/tony-anno-date.js';
import { parsePeriodoRiepilogoClient } from '../core/js/tony/tony-dashboard-lavori-ore-oggi.js';
import { risolviDataSegnaOre } from '../core/js/tony/tony-ora-lavoro-match.js';
import { parseMovimentoDateFromText } from '../core/js/tony-movimento-create-local.js';

function fissaOggiRoma(iso) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(iso + 'T12:00:00+01:00'));
}

function loadInjector() {
  const mapping = readFileSync(resolve(process.cwd(), 'core/config/tony-form-mapping.js'), 'utf8');
  const code = readFileSync(resolve(process.cwd(), 'core/js/tony-form-injector.js'), 'utf8');
  vm.runInThisContext(mapping);
  vm.runInThisContext(code);
  return globalThis.TonyFormInjector;
}

function preparaDataLavoroVuota() {
  document.body.innerHTML = [
    '<input id="lavoro-nome" value="Potatura" />',
    '<input id="lavoro-terreno" value="Vigna" />',
    '<input id="lavoro-categoria-principale" value="Potatura" />',
    '<input id="lavoro-sottocategoria" value="Manuale" />',
    '<select id="lavoro-tipo-lavoro"><option value="Potatura" selected>Potatura</option></select>',
    '<input id="lavoro-operaio" value="Luca" />',
    '<input id="lavoro-data-inizio" />',
    '<input id="lavoro-durata" value="1" />',
  ].join('');
  window.__tonyLastLavoroInterviewQuestion = 'Quando vuoi iniziare?';
  window.__tonyLavoroInterviewAssignMode = 'autonomo';
}

afterEach(() => {
  vi.useRealTimers();
});

describe('lavoro da programmare: «il 31» e giorni vicini', () => {
  it('domenica 31 gennaio 2027, potatura «il 31» → 31 marzo 2027', () => {
    fissaOggiRoma('2027-01-31');
    expect(resolveWeekdayDate('programma la potatura il 31')).toBe('2027-03-31');
    preparaDataLavoroVuota();
    const api = loadInjector();
    expect(api.buildLavoroInterviewPatch('il 31')['lavoro-data-inizio']).toBe('2027-03-31');
  });

  it('31 gennaio, concimazione «il 30» → 30 marzo', () => {
    fissaOggiRoma('2027-01-31');
    expect(resolveWeekdayDate('concimazione il 30')).toBe('2027-03-30');
    preparaDataLavoroVuota();
    const api = loadInjector();
    expect(api.buildLavoroInterviewPatch('il 30')['lavoro-data-inizio']).toBe('2027-03-30');
  });

  it('10 febbraio «il 31» → 31 marzo', () => {
    fissaOggiRoma('2027-02-10');
    expect(resolveWeekdayDate('il 31')).toBe('2027-03-31');
    preparaDataLavoroVuota();
    const api = loadInjector();
    expect(api.buildLavoroInterviewPatch('il 31')['lavoro-data-inizio']).toBe('2027-03-31');
  });

  it('31 marzo «il 31» → 31 maggio', () => {
    fissaOggiRoma('2027-03-31');
    expect(resolveWeekdayDate('il 31')).toBe('2027-05-31');
    preparaDataLavoroVuota();
    const api = loadInjector();
    expect(api.buildLavoroInterviewPatch('il 31')['lavoro-data-inizio']).toBe('2027-05-31');
  });

  it('30 aprile «il 15» → 15 maggio', () => {
    fissaOggiRoma('2027-04-30');
    expect(resolveWeekdayDate('il 15')).toBe('2027-05-15');
    preparaDataLavoroVuota();
    const api = loadInjector();
    expect(api.buildLavoroInterviewPatch('il 15')['lavoro-data-inizio']).toBe('2027-05-15');
  });

  it('31 dicembre 2026 «il 3» → 3 gennaio 2027', () => {
    fissaOggiRoma('2026-12-31');
    expect(resolveWeekdayDate('il 3')).toBe('2027-01-03');
    preparaDataLavoroVuota();
    const api = loadInjector();
    expect(api.buildLavoroInterviewPatch('il 3')['lavoro-data-inizio']).toBe('2027-01-03');
  });

  it('fine gennaio 2028 «il 29» → 29 febbraio 2028', () => {
    fissaOggiRoma('2028-01-31');
    expect(resolveWeekdayDate('il 29')).toBe('2028-02-29');
    preparaDataLavoroVuota();
    const api = loadInjector();
    expect(api.buildLavoroInterviewPatch('il 29')['lavoro-data-inizio']).toBe('2028-02-29');
  });

  it('fine gennaio 2027 «il 29» → 29 marzo 2027', () => {
    fissaOggiRoma('2027-01-31');
    expect(resolveWeekdayDate('il 29')).toBe('2027-03-29');
    preparaDataLavoroVuota();
    const api = loadInjector();
    expect(api.buildLavoroInterviewPatch('il 29')['lavoro-data-inizio']).toBe('2027-03-29');
  });

  it('il 20 gennaio «il 15 marzo 2028» tiene la data scritta', () => {
    fissaOggiRoma('2027-01-20');
    preparaDataLavoroVuota();
    const api = loadInjector();
    expect(api.buildLavoroInterviewPatch('il 15 marzo 2028')['lavoro-data-inizio']).toBe('2028-03-15');
    expect(api.buildLavoroInterviewPatch('il 15 marzo')['lavoro-data-inizio']).toBe('2027-03-15');
    expect(api.buildLavoroInterviewPatch('il 15/03')['lavoro-data-inizio']).toBe('2027-03-15');
  });

  it('«il 31 febbraio» non inventa un altro giorno', async () => {
    fissaOggiRoma('2027-01-20');
    preparaDataLavoroVuota();
    const api = loadInjector();
    const patch = api.buildLavoroInterviewPatch('il 31 febbraio');
    expect(patch['lavoro-data-inizio']).toBeUndefined();
    expect(window.__tonyLavoroDataInesistente).toBe(true);
    const chiesto = await api.promptLavoroInterviewMissing();
    expect(chiesto.message).toMatch(/quale giorno intendi/i);
  });

  it('oggi, domani, dopodomani, sabato e domenica restano quelli di prima', () => {
    fissaOggiRoma('2027-01-31');
    preparaDataLavoroVuota();
    const api = loadInjector();
    expect(api.buildLavoroInterviewPatch('oggi')['lavoro-data-inizio']).toBe('2027-01-31');
    expect(api.buildLavoroInterviewPatch('domani')['lavoro-data-inizio']).toBe('2027-02-01');
    expect(api.buildLavoroInterviewPatch('dopodomani')['lavoro-data-inizio']).toBe('2027-02-02');
    expect(api.buildLavoroInterviewPatch('sabato')['lavoro-data-inizio']).toBe('2027-02-06');
    expect(api.buildLavoroInterviewPatch('domenica')['lavoro-data-inizio']).toBe('2027-02-07');
    expect(resolveWeekdayDate('oggi')).toBe('2027-01-31');
    expect(resolveWeekdayDate('domani')).toBe('2027-02-01');
    expect(resolveWeekdayDate('sabato')).toBe('2027-02-06');
    expect(resolveWeekdayDate('domenica')).toBe('2027-02-07');
  });

  it('sabato e domenica si possono programmare come gli altri giorni', () => {
    fissaOggiRoma('2027-01-28');
    expect(resolveWeekdayDate('sabato')).toBe('2027-01-30');
    expect(resolveWeekdayDate('domenica')).toBe('2027-01-31');
    preparaDataLavoroVuota();
    const api = loadInjector();
    expect(api.buildLavoroInterviewPatch('sabato')['lavoro-data-inizio']).toBe('2027-01-30');
    expect(api.buildLavoroInterviewPatch('domenica')['lavoro-data-inizio']).toBe('2027-01-31');
  });

  it('«per 3 giorni» resta una durata, non il giorno 3', () => {
    fissaOggiRoma('2027-01-15');
    preparaDataLavoroVuota();
    const api = loadInjector();
    const patch = api.buildLavoroInterviewPatch('per 3 giorni');
    expect(patch['lavoro-data-inizio']).toBeUndefined();
  });
});

describe('cose già fatte: ore, diario, movimenti, trattamenti', () => {
  it('il 2 febbraio «il 31» è il 31 gennaio', () => {
    fissaOggiRoma('2027-02-02');
    expect(resolveRelativeDate('ho potato il 31', new Date('2027-02-02T12:00:00+01:00'))).toBe('2027-01-31');
    expect(parseMovimentoDateFromText('scarico gasolio il 31')).toBe('2027-01-31');
    expect(risolviDataSegnaOre({ testoNuovo: 'segnami le ore il 31 sulla potatura', oggiIso: '2027-02-02' })).toEqual({
      iso: '2027-01-31',
      fonte: 'esplicita',
    });
    expect(parsePeriodoRiepilogo('quante ore il 31?', '2027-02-02')).toMatchObject({
      from: '2027-01-31',
      to: '2027-01-31',
    });
    expect(parsePeriodoRiepilogoClient('che trattamenti il 31?', '2027-02-02')).toMatchObject({
      from: '2027-01-31',
      to: '2027-01-31',
    });
  });

  it('a gennaio «il 31» torna a dicembre', () => {
    expect(parsePeriodoRiepilogo('ore il 31', '2027-01-02').from).toBe('2026-12-31');
    expect(resolveRelativeDate('ho potato il 31', new Date('2027-01-02T12:00:00+01:00'))).toBe('2026-12-31');
  });

  it('un intervallo con soli numeri di giorno non finisce prima di iniziare', () => {
    const periodo = parseIntervalloPeriodo('dal 28 al 3', '2027-01-10');
    expect(periodo).toMatchObject({ from: '2026-12-28', to: '2027-01-03' });
    expect(periodo.from <= periodo.to).toBe(true);
  });
});

describe('manodopera, meteo e parità', () => {
  it('manodopera tiene la data più vicina a oggi', () => {
    expect(parseGiornoRichiesto('chi lavorava il 31?', new Date('2027-02-02T10:00:00+01:00'))).toBe('2027-01-31');
    expect(parseGiornoRichiesto('chi è libero il 15?', new Date('2027-01-10T10:00:00+01:00'))).toBe('2027-01-15');
  });

  it('il meteo del «31» detto il 31 gennaio non resta sul 31 gennaio', () => {
    fissaOggiRoma('2027-01-31');
    const meteo = {
      disponibile: true,
      moduloMeteoAttivo: true,
      sede: {
        label: 'Faenza',
        previsioniGiornaliere: enrichPrevisioniGiornaliereForTony([
          { dt: '2027-01-31', pop: 90, rainMm: 8 },
          { dt: '2027-02-01', pop: 5 },
          { dt: '2027-02-02', pop: 5 },
        ]),
      },
    };
    const reply = tryMeteoGiornoQuickReply('il 31 pioverà?', meteo);
    expect(reply).not.toMatch(/31 gennaio/i);
  });

  it('server e app usano la stessa regola del giorno senza mese', () => {
    expect(typeof annoServer.giornoSenzaMese).toBe('function');
    expect(typeof annoClient.giornoSenzaMese).toBe('function');
    const casi = [
      [31, '2027-01-31', 'prossimo', '2027-03-31'],
      [30, '2027-01-31', 'prossimo', '2027-03-30'],
      [31, '2027-02-10', 'prossimo', '2027-03-31'],
      [31, '2027-03-31', 'prossimo', '2027-05-31'],
      [15, '2027-04-30', 'prossimo', '2027-05-15'],
      [3, '2026-12-31', 'prossimo', '2027-01-03'],
      [29, '2028-01-31', 'prossimo', '2028-02-29'],
      [29, '2027-01-31', 'prossimo', '2027-03-29'],
      [31, '2027-02-02', 'passato', '2027-01-31'],
      [31, '2027-01-02', 'passato', '2026-12-31'],
      [31, '2027-01-31', 'passato', '2027-01-31'],
    ];
    casi.forEach(([giorno, oggi, modo, atteso]) => {
      expect(annoServer.giornoSenzaMese(giorno, oggi, modo)).toBe(atteso);
      expect(annoClient.giornoSenzaMese(giorno, oggi, modo)).toBe(atteso);
    });
  });
});

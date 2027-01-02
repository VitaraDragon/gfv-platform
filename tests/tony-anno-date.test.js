/**
 * Anno delle date dette a Tony, con «oggi» finto al 31 dicembre, 1 gennaio e 2 gennaio.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as annoServer from '../functions/tony-anno-date.js';
import * as annoClient from '../core/js/tony/tony-anno-date.js';
import {
  applicaPeriodoRiepilogoAlContesto,
  buildRiepilogoLavoriOreGiorno,
  formatRiepilogoLavoriOreOggiReply,
  parseIntervalloPeriodo,
  parsePeriodiRiepilogo,
  parsePeriodoRiepilogo,
  tonyWantsRiepilogoLavoriOreOggi,
} from '../functions/tony-riepilogo-lavori-ore-giorno.js';
import {
  applicaMesiInterventiAlContesto,
  formatRispostaInterventiPeriodo,
  mesiChiestiDaDomanda,
  periodoInterventiDaDomanda,
} from '../functions/tony-trattamenti-perimetri-context.js';
import { parseGiornoRichiesto } from '../functions/tony-manodopera-giorno-context.js';
import { resolveRelativeDate, tryTonyActivityPatterns } from '../functions/tony-activity-patterns.js';
import {
  parsePeriodiRiepilogoClient,
  parsePeriodoRiepilogoClient,
  tonyWantsDashboardLavoriOreOggi,
} from '../core/js/tony/tony-dashboard-lavori-ore-oggi.js';
import { risolviDataSegnaOre } from '../core/js/tony/tony-ora-lavoro-match.js';
import { mergeMovimentoDraft, parseMovimentoDateFromText } from '../core/js/tony-movimento-create-local.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIC31 = '2026-12-31';
const GEN1 = '2027-01-01';
const GEN2 = '2027-01-02';
const GIORNI = [DIC31, GEN1, GEN2];

function fissaOggi(iso) {
  vi.useFakeTimers({ toFake: ['Date'] });
  const [y, m, d] = iso.split('-').map(Number);
  vi.setSystemTime(new Date(y, m - 1, d, 11, 0, 0));
}

afterEach(() => {
  vi.useRealTimers();
});

/** Stesso esito nei tre giorni. */
const SEMPRE_UGUALI = [
  ['dal 28 novembre al 3 dicembre 2026', '2026-11-28', '2026-12-03'],
  ['dal 28 novembre 2026 al 3 dicembre', '2026-11-28', '2026-12-03'],
  ['dal 28 novembre al 3 dicembre', '2026-11-28', '2026-12-03'],
  ['dal 28 novembre al 3 dicembre del 2026', '2026-11-28', '2026-12-03'],
  ['dal 28/11 al 3/12/2026', '2026-11-28', '2026-12-03'],
  ['dal 28/11/26 al 3/12', '2026-11-28', '2026-12-03'],
  ['dal 28/11 al 3/12', '2026-11-28', '2026-12-03'],
  ['tra il 28/12 e il 3/1', '2026-12-28', '2027-01-03'],
  ['dal 28 dicembre al 3 gennaio', '2026-12-28', '2027-01-03'],
  ['dal 28 dicembre al 3 gennaio 2027', '2026-12-28', '2027-01-03'],
  ['dal 28 dicembre 2026 al 3 gennaio', '2026-12-28', '2027-01-03'],
  ['dal 28 dicembre 2025 al 3 gennaio', '2025-12-28', '2026-01-03'],
  ['dal 28 al 31 dicembre', '2026-12-28', '2026-12-31'],
  ['dal 28 al 31 dicembre 2025', '2025-12-28', '2025-12-31'],
  ['dal 28 al 3 gennaio', '2026-12-28', '2027-01-03'],
  ["dall'8 all'11 dicembre", '2026-12-08', '2026-12-11'],
  ['dal primo al 10 dicembre', '2026-12-01', '2026-12-10'],
  ['dal 3 dicembre 2026 al 28 novembre 2026', '2026-11-28', '2026-12-03'],
  ['il 30 dicembre', '2026-12-30', '2026-12-30'],
  ['30/12', '2026-12-30', '2026-12-30'],
  ['il 30 dicembre 2025', '2025-12-30', '2025-12-30'],
  ['30/12/25', '2025-12-30', '2025-12-30'],
  ['il 5 gennaio', '2026-01-05', '2026-01-05'],
  ['dicembre', '2026-12-01', '2026-12-31'],
  ['novembre', '2026-11-01', '2026-11-30'],
  ['dicembre 2025', '2025-12-01', '2025-12-31'],
  ['dicembre del 2025', '2025-12-01', '2025-12-31'],
  ['nel 2025 a dicembre', '2025-12-01', '2025-12-31'],
  ['da ottobre a dicembre', '2026-10-01', '2026-12-31'],
  ['da ottobre a dicembre 2025', '2025-10-01', '2025-12-31'],
  ['da novembre a gennaio', '2026-11-01', '2027-01-31'],
  ['da novembre a gennaio 2027', '2026-11-01', '2027-01-31'],
  ['da gennaio a dicembre', '2026-01-01', '2026-12-31'],
  ['la settimana scorsa', '2026-12-21', '2026-12-27'],
];

/** Esito che cambia con il giorno: 31 dicembre, 1 gennaio, 2 gennaio. */
const SECONDO_IL_GIORNO = [
  ['ieri', ['2026-12-30', '2026-12-31', '2027-01-01']],
  ["l'altro ieri", ['2026-12-29', '2026-12-30', '2026-12-31']],
  ['il 31 dicembre', ['2026-12-31', '2026-12-31', '2026-12-31']],
  ['il 1 gennaio', ['2026-01-01', '2027-01-01', '2027-01-01']],
  ['il primo gennaio', ['2026-01-01', '2027-01-01', '2027-01-01']],
  ['il 2 gennaio', ['2026-01-02', '2026-01-02', '2027-01-02']],
  ['il mese scorso', ['2026-11-01', '2026-12-01', '2026-12-01']],
  ['gennaio', ['2026-01-01', '2027-01-01', '2027-01-01']],
  ["dicembre dell'anno scorso", ['2025-12-01', '2026-12-01', '2026-12-01']],
  ['dicembre scorso', ['2025-12-01', '2026-12-01', '2026-12-01']],
];

describe('ore e lavori: periodo chiesto a cavallo di Capodanno, server e client', () => {
  it.each(SEMPRE_UGUALI)('«%s» → %s / %s in tutti e tre i giorni', (frase, from, to) => {
    GIORNI.forEach((oggi) => {
      expect({ oggi, ...parsePeriodoRiepilogo(frase, oggi) }).toMatchObject({ oggi, from, to });
      expect({ oggi, ...parsePeriodoRiepilogoClient(frase, oggi) }).toMatchObject({ oggi, from, to });
    });
  });

  it.each(SECONDO_IL_GIORNO)('«%s» segue il giorno in cui lo chiedo', (frase, attesi) => {
    GIORNI.forEach((oggi, i) => {
      expect({ oggi, from: parsePeriodoRiepilogo(frase, oggi).from }).toEqual({ oggi, from: attesi[i] });
      expect({ oggi, from: parsePeriodoRiepilogoClient(frase, oggi).from }).toEqual({ oggi, from: attesi[i] });
    });
  });

  it('in un elenco di mesi l anno finale vale per tutti', () => {
    [parsePeriodiRiepilogo, parsePeriodiRiepilogoClient].forEach((parse) => {
      expect(parse('ore di ottobre, novembre e dicembre 2025', GEN2).map((p) => p.from)).toEqual([
        '2025-10-01',
        '2025-11-01',
        '2025-12-01',
      ]);
      expect(parse('ore di dicembre e gennaio', GEN2).map((p) => p.from)).toEqual(['2026-12-01', '2027-01-01']);
    });
  });

  it('per ogni giorno di due anni nessun periodo finisce prima di iniziare e client e server coincidono', () => {
    const frasi = SEMPRE_UGUALI.concat(SECONDO_IL_GIORNO).map(([frase]) => frase);
    for (let i = 0; i < 731; i += 1) {
      const oggi = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      frasi.forEach((frase) => {
        const s = parsePeriodoRiepilogo(frase, oggi);
        const c = parsePeriodoRiepilogoClient(frase, oggi);
        if (s.from > s.to || c.from !== s.from || c.to !== s.to) {
          throw new Error(`${oggi} «${frase}»: server ${s.from}/${s.to}, client ${c.from}/${c.to}`);
        }
      });
    }
  });
});

describe('caso reale: ore di fine anno chieste a inizio anno', () => {
  const lavori = [
    { id: 'potatura', nome: 'Potatura Albana', stato: 'completato', dataInizio: '2026-12-28', dataFine: '2026-12-30' },
    { id: 'vecchia', nome: 'Potatura 2025', stato: 'completato', dataInizio: '2025-12-29', dataFine: '2025-12-30' },
  ];
  const oreRighe = [
    { data: '2025-12-30', oreNette: 99, stato: 'validate' },
    { data: '2026-11-28', oreNette: 2, stato: 'validate' },
    { data: '2026-12-03', oreNette: 3, stato: 'da_validare' },
    { data: '2026-12-28', oreNette: 8, stato: 'validate' },
    { data: '2026-12-30', oreNette: 6, stato: 'validate' },
  ];

  function oreTotali(frase, oggi) {
    const azienda = {
      riepilogoLavoriOreGiorno: buildRiepilogoLavoriOreGiorno(lavori, oreRighe, oggi),
      riepilogoLavoriOreFonte: { lavori, oreRighe },
    };
    return applicaPeriodoRiepilogoAlContesto(azienda, frase).riepilogoLavoriOreGiorno.oreOggi.totale;
  }

  it.each([GEN1, GEN2])('il %s conta le ore di dicembre appena passato', (oggi) => {
    expect(oreTotali('Quante ore hanno fatto gli operai a dicembre?', oggi)).toBe(17);
    expect(oreTotali('Quante ore hanno fatto gli operai dal 28 al 31 dicembre?', oggi)).toBe(14);
    expect(oreTotali('Quante ore hanno fatto gli operai dal 28 novembre al 3 dicembre 2026?', oggi)).toBe(5);
    expect(oreTotali('Quante ore hanno fatto gli operai il 30 dicembre?', oggi)).toBe(6);
    expect(oreTotali('Quante ore hanno fatto gli operai il 30 dicembre 2025?', oggi)).toBe(99);
  });

  it('la risposta cita il giorno giusto', () => {
    const parsed = tonyWantsRiepilogoLavoriOreOggi('Quanti lavori e quante ore il 30 dicembre?', GEN2);
    const testo = formatRiepilogoLavoriOreOggiReply(
      parsed,
      buildRiepilogoLavoriOreGiorno(lavori, oreRighe, parsed.periodo, GEN2)
    );
    expect(testo).toMatch(/Il 30\/12\/2026/);
    expect(testo).toMatch(/6 ore/);
    const client = tonyWantsDashboardLavoriOreOggi('Quanti lavori e quante ore il 30 dicembre?', new Date(2027, 0, 2, 9));
    expect(client.periodo).toMatchObject({ from: '2026-12-30', to: '2026-12-30' });
  });
});

describe('caso reale: trattamenti e concimazioni', () => {
  const voce = (data) => ({ data, terreno: 'Vigna Collina Albana', prodotti: ['ZOLFO'] });
  function azienda() {
    return {
      trattamentiRiepilogo: {
        totale: 5,
        perAnno: [],
        perMese: ['2025-12', '2026-07', '2026-11', '2026-12', '2027-01'].map((mese) => ({ mese, totale: 1 })),
        elenco: ['2025-12-29', '2026-07-10', '2026-11-29', '2026-12-29', '2027-01-01'].map(voce),
      },
    };
  }
  const date = (ctx) => ctx.trattamentiRiepilogo.elenco.map((v) => v.data);
  const mesi = (ctx) => ctx.trattamentiRiepilogo.perMese.map((v) => v.mese);

  it.each([
    ['Che trattamenti abbiamo fatto a dicembre?', ['2026-12-29'], ['2026-12']],
    ['Che trattamenti abbiamo fatto dal 28 al 31 dicembre?', ['2026-12-29'], ['2026-12']],
    ['Che trattamenti abbiamo fatto dal 28 novembre al 3 dicembre 2026?', ['2026-11-29'], ['2026-11', '2026-12']],
    [
      'Che trattamenti abbiamo fatto da novembre a gennaio?',
      ['2026-11-29', '2026-12-29', '2027-01-01'],
      ['2026-11', '2026-12', '2027-01'],
    ],
    [
      'Che trattamenti abbiamo fatto dal 28 novembre 2026 al 3 gennaio 2027?',
      ['2026-11-29', '2026-12-29', '2027-01-01'],
      ['2026-11', '2026-12', '2027-01'],
    ],
    ["Che trattamenti abbiamo fatto d'estate?", ['2026-07-10'], ['2026-07']],
    ['Che trattamenti abbiamo fatto a dicembre del 2025?', ['2025-12-29'], ['2025-12']],
  ])('il 1 e il 2 gennaio: «%s»', (frase, attese, mesiAttesi) => {
    [GEN1, GEN2].forEach((oggi) => {
      fissaOggi(oggi);
      const ctx = applicaMesiInterventiAlContesto(azienda(), frase);
      expect(date(ctx)).toEqual(attese);
      expect(mesi(ctx)).toEqual(mesiAttesi);
      const testo = formatRispostaInterventiPeriodo(frase, ctx);
      attese.forEach((iso) => expect(testo).toContain(iso.split('-').reverse().join('/')));
      vi.useRealTimers();
    });
  });

  it('mesi e periodo restano coerenti anche il 31 dicembre', () => {
    expect(mesiChiestiDaDomanda('trattamenti da novembre a gennaio', DIC31)).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(periodoInterventiDaDomanda('trattamenti da novembre a gennaio', DIC31)).toEqual({
      from: '2026-11-01',
      to: '2027-01-31',
    });
    expect(mesiChiestiDaDomanda('trattamenti dal mese di novembre al mese di gennaio', GEN2)).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
    ]);
    expect(mesiChiestiDaDomanda('trattamenti di dicembre e novembre', GEN2)).toEqual(['2026-11', '2026-12']);
    expect(periodoInterventiDaDomanda('trattamenti luglio-settembre', GEN2)).toEqual({
      from: '2026-07-01',
      to: '2026-09-30',
    });
    expect(parseIntervalloPeriodo('dal 28 dicembre al 3 gennaio', DIC31)).toMatchObject({
      from: '2026-12-28',
      to: '2027-01-03',
    });
  });
});

describe('Segna ore: le ore non finiscono sul giorno sbagliato', () => {
  it.each([
    ['segnami dalle 7 alle 12 del 31/12 sulla potatura', ['2026-12-31', '2026-12-31', '2026-12-31']],
    ['segnami dalle 7 alle 12 del 31 dicembre sulla potatura', ['2026-12-31', '2026-12-31', '2026-12-31']],
    ['segnami dalle 7 alle 12 del 30/12/26 sulla potatura', ['2026-12-30', '2026-12-30', '2026-12-30']],
    ['segnami dalle 7 alle 12 del 30 dicembre 2026 sulla potatura', ['2026-12-30', '2026-12-30', '2026-12-30']],
    ["segnami dalle 7 alle 12 dell'altro ieri sulla potatura", ['2026-12-29', '2026-12-30', '2026-12-31']],
    ['segnami dalle 7 alle 12 di ieri sulla potatura', ['2026-12-30', '2026-12-31', '2027-01-01']],
  ])('«%s»', (testoNuovo, attesi) => {
    GIORNI.forEach((oggiIso, i) => {
      expect(risolviDataSegnaOre({ testoNuovo, oggiIso })).toEqual({ iso: attesi[i], fonte: 'esplicita' });
    });
  });

  it('una data ancora da venire resta scartata', () => {
    expect(risolviDataSegnaOre({ testoNuovo: '5/1', oggiIso: GEN2 })).toEqual({ iso: GEN2, fonte: 'oggi_default' });
  });
});

describe('manodopera, diario attività e movimenti', () => {
  const alle10 = (iso) => new Date(iso + 'T10:00:00+01:00');

  it('chi lavorava: a inizio anno «30 dicembre» è appena passato, a fine anno «5 gennaio» è vicino', () => {
    expect(parseGiornoRichiesto('chi lavorava il 30 dicembre?', alle10(GEN2))).toBe('2026-12-30');
    expect(parseGiornoRichiesto('chi lavorava il 30/12?', alle10(GEN1))).toBe('2026-12-30');
    expect(parseGiornoRichiesto('chi è libero il 5 gennaio?', alle10(DIC31))).toBe('2027-01-05');
    expect(parseGiornoRichiesto('chi lavorava il 30 dicembre del 2025?', alle10(GEN2))).toBe('2025-12-30');
    expect(parseGiornoRichiesto("chi lavorava l'altro ieri?", alle10(GEN1))).toBe('2026-12-30');
    expect(parseGiornoRichiesto('chi lavorava ieri?', alle10(GEN1))).toBe('2026-12-31');
  });

  it('il diario prende la data detta, nel fuso italiano', () => {
    expect(resolveRelativeDate("l'altro ieri ho potato 4 ore", alle10(GEN1))).toBe('2026-12-30');
    expect(resolveRelativeDate('ieri ho potato 4 ore', new Date('2026-12-31T23:30:00Z'))).toBe('2026-12-31');
    expect(resolveRelativeDate('ho potato 4 ore il 30 dicembre', alle10(GEN2))).toBe('2026-12-30');
    expect(resolveRelativeDate('ho potato 1/2 ore', alle10(GEN2))).toBe(null);
    fissaOggi(GEN2);
    const hit = tryTonyActivityPatterns({
      message: 'ho potato 4 ore il 30/12',
      ctx: { moduli_attivi: ['tony'], azienda: { terreni: [], tipiLavoro: [] } },
    });
    expect(hit.command.formData['attivita-data']).toBe('2026-12-30');
  });

  it('il movimento di magazzino prende la data detta', () => {
    fissaOggi(GEN2);
    expect(parseMovimentoDateFromText('scarico 50 litri gasolio del 30/12')).toBe('2026-12-30');
    expect(parseMovimentoDateFromText('scarico 50 litri gasolio del 30 dicembre')).toBe('2026-12-30');
    expect(parseMovimentoDateFromText("scarico 50 litri gasolio l'altro ieri")).toBe('2026-12-31');
    expect(parseMovimentoDateFromText('scarico 50 litri gasolio ieri')).toBe('2027-01-01');
    expect(parseMovimentoDateFromText('il 30/12')).toBe('2026-12-30');
    expect(parseMovimentoDateFromText('scarico 1/2 sacco concime')).toBe(null);
  });

  it('una domanda qualsiasi con «ieri» non cambia la data del movimento in sospeso', () => {
    fissaOggi(GEN2);
    const draft = { 'mov-data': '2027-01-02', 'mov-tipo': 'uscita' };
    expect(mergeMovimentoDraft(draft, 'quanto gasolio abbiamo usato ieri?')['mov-data']).toBe('2027-01-02');
  });
});

describe('regola condivisa', () => {
  it('29 febbraio senza anno: l ultimo esistito', () => {
    expect(annoServer.giornoDaFrase('il 29 febbraio', GEN2)).toBe('2024-02-29');
    expect(annoServer.giornoDaFrase('il 31 novembre', GEN2)).toBe('');
  });

  it('client e server applicano la stessa regola', () => {
    const frasi = SEMPRE_UGUALI.concat(SECONDO_IL_GIORNO).map(([frase]) => frase);
    GIORNI.forEach((oggi) => {
      frasi.forEach((frase) => {
        expect(annoClient.normalizzaDateFrase(frase, oggi)).toBe(annoServer.normalizzaDateFrase(frase, oggi));
        expect(annoClient.giornoDaFrase(frase, oggi, 'vicino')).toBe(annoServer.giornoDaFrase(frase, oggi, 'vicino'));
      });
    });
  });

  it('Gemini riceve la data di oggi e la regola dell anno', () => {
    const blocco = annoServer.istruzioneDataOggi(GEN2);
    expect(blocco).toContain('sabato 2 gennaio 2027 (2027-01-02)');
    expect(blocco).toMatch(/data passata più vicina/);
    const indexSrc = readFileSync(join(root, 'functions/index.js'), 'utf8');
    expect(indexSrc).toContain('systemInstructionToUse + istruzioneDataOggi(oggiIsoRoma())');
  });
});

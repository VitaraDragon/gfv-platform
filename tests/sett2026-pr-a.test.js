/**
 * PR-A settimana dicembre 2026: periodi Tony, elenco trattamenti/concimazioni, giacenze.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const {
  parsePeriodoRiepilogo,
  parseIntervalloPeriodo,
  buildRiepilogoLavoriOreGiorno,
  formatRiepilogoLavoriOreOggiReply,
  tonyWantsRiepilogoLavoriOreOggi,
} = require('../functions/tony-riepilogo-lavori-ore-giorno.js');
const {
  aggregaTrattamentiEseguiti,
  aggregaConcimazioniEseguite,
  buildTrattamentiRiepilogo,
  buildConcimazioniRiepilogo,
  applicaMesiInterventiAlContesto,
  periodoInterventiDaDomanda,
  formatRispostaInterventiPeriodo,
  isPadreChiusoSenzaLavoro,
} = require('../functions/tony-trattamenti-perimetri-context.js');
const { sliceContextAziendaToTier } = require('../functions/tony-context-tier.js');
const { filterAziendaByModuliAttivi } = require('../functions/tony-module-gate.js');
const {
  getCachedContextAzienda,
  _clearMemoryCacheForTests,
} = require('../functions/tony-context-cache.js');
const {
  formatGiacenzeProdottiReply,
  estraiCandidatiProdottiDaDomanda,
  isDomandaGiacenze,
  isDomandaSottoScorta,
} = require('../functions/tony-giacenze-prodotti.js');
const { tryTonyQuickReplies } = require('../functions/tony-quick-replies.js');
const { classifyTonyIntentShadow } = require('../functions/tony-intent-router.js');
const { resolveEffectiveTierMax } = require('../functions/tony-context-tier.js');

const root = process.cwd();
const indexSrc = readFileSync(join(root, 'functions/index.js'), 'utf8');
const streamSrc = readFileSync(join(root, 'functions/tony-ask-stream.js'), 'utf8');

const OGGI = '2026-12-30';
const DOMANDA_DIC = 'Che trattamenti e concimazioni abbiamo fatto dal 28 al 31 dicembre 2026?';
const DOMANDA_EST = 'Quali trattamenti e concimazioni abbiamo fatto tra luglio e settembre 2026?';
const MODULI = ['tony', 'trattamenti', 'vigneto', 'frutteto', 'seminativo', 'orticole', 'manodopera', 'magazzino', 'contoTerzi'];

const tipiLavoro = [
  { id: 'tl-trat', nome: 'Trattamento Anticrittogamico Meccanico', categoriaId: 'cat-trat' },
  { id: 'tl-ins', nome: 'Trattamento Insetticida Manuale', categoriaId: 'cat-trat' },
  { id: 'tl-conc', nome: 'Concimazione minerale', categoriaId: 'cat-conc' },
  { id: 'tl-conc-mec', nome: 'Concimazione meccanica a pieno campo', categoriaId: 'cat-conc' },
  { id: 'tl-semina', nome: 'Semina meccanica', categoriaId: 'cat-semina' },
  { id: 'tl-irr', nome: 'Irrigazione', categoriaId: 'cat-irr' },
  { id: 'tl-pul', nome: 'Pulizia', categoriaId: 'cat-pul' },
  { id: 'tl-pot', nome: 'Potatura', categoriaId: 'cat-pot' },
  { id: 'tl-siepi', nome: 'Taglio Siepi', categoriaId: 'cat-pul' },
  { id: 'tl-sarm', nome: 'Raccolta sarmenti', categoriaId: 'cat-pul' },
];
const categorie = [
  { id: 'cat-trat', nome: 'Trattamenti', codice: 'trattamenti' },
  { id: 'cat-conc', nome: 'Concimazione', codice: 'concimazione' },
  { id: 'cat-semina', nome: 'Semina', codice: 'semina' },
  { id: 'cat-irr', nome: 'Irrigazione', codice: 'irrigazione' },
  { id: 'cat-pul', nome: 'Pulizia', codice: 'pulizia' },
  { id: 'cat-pot', nome: 'Potatura', codice: 'potatura' },
];
const terreni = [
  { id: 't-albana', nome: 'Vigna Collina Albana' },
  { id: 't-orto-sud', nome: 'Orto Sud Pomodori' },
  { id: 't-pesche', nome: 'Frutteto Ovest Pesche' },
  { id: 't-grano', nome: 'Campo Grande Grano' },
  { id: 't-vigna-est', nome: 'Vigna Est Trebbiano' },
  { id: 't-orto-nord', nome: 'Orto Nord Zucchine' },
  { id: 't-mais', nome: 'Campo Sud Mais' },
];
const terreniClienti = [{ id: 'tc-pot', nome: 'Vigna Cliente', clienteId: 'cli-1' }];

function fontiAzienda(opts = {}) {
  const padreVigna = {
    id: 'lav-vigna-padre',
    nome: 'Giro2812 Trattamento Vigna Collina',
    stato: 'completato',
    tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
    terrenoId: 't-albana',
    dataInizio: '2026-12-28',
    completatoTramiteRipresaId: 'lav-vigna-rip',
    superficieEseguitaPrimaRipresa: 0.9,
    miscelaPrevista: {
      prodotti: [{ prodotto: 'KARATE ZEON 1.5' }, { prodotto: 'RAME OSSICLORURO 50' }],
    },
  };
  if (opts.padreHaDicAssente) delete padreVigna.superficieEseguitaPrimaRipresa;

  const padreGranoEst = {
    id: 'lav-grano-est-padre',
    nome: 'Est2 Concimazione Grano',
    stato: 'completato',
    tipoLavoro: 'Concimazione minerale',
    terrenoId: 't-grano',
    dataInizio: '2026-08-08',
    completatoTramiteRipresaId: 'lav-grano-est-rip',
    superficieEseguitaPrimaRipresa: 1.899,
    miscelaPrevista: { prodotti: [] },
  };
  if (opts.padreHaEstAssente) delete padreGranoEst.superficieEseguitaPrimaRipresa;

  return {
    tipiLavoro,
    categorie,
    terreni,
    terreniClienti,
    prodotti: [
      { id: 'karate', nome: 'KARATE ZEON 1.5', categoria: 'fitofarmaci' },
      { id: 'rame', nome: 'RAME OSSICLORURO 50', categoria: 'fitofarmaci' },
      { id: 'zolfo', nome: 'ZOLFO BAGNABILE 80', categoria: 'fitofarmaci' },
      { id: 'polt', nome: 'POLTIGLIA BORDOLESE', categoria: 'fitofarmaci' },
      { id: 'nitrato', nome: 'NITRATO AMMONICO 27%', categoria: 'fertilizzanti' },
      { id: 'urea', nome: 'UREA 46%', categoria: 'fertilizzanti' },
      { id: 'decis', nome: 'DECIS EVO', categoria: 'fitofarmaci' },
      { id: 'gas', nome: 'GASOLIO AGRICOLO', categoria: 'carburante' },
      { id: 'seme', nome: 'SEME FAVINO', categoria: 'sementi' },
    ],
    movimenti: [
      { id: 'mov-gas', lavoroId: 'lav-gas', tipo: 'uscita', origineCarburante: 'pieno', prodottoId: 'gas', prodotto: 'GASOLIO AGRICOLO', quantita: 40 },
    ],
    movimentiCaricati: true,
    recordVigneto: [
      {
        impianto: { id: 'v-albana', terrenoId: 't-albana' },
        trattamento: {
          id: 'sch-vigna-padre',
          lavoroId: 'lav-vigna-padre',
          data: '2026-12-28',
          prodotti: [{ prodotto: 'KARATE ZEON 1.5' }, { prodotto: 'RAME OSSICLORURO 50' }],
        },
      },
      {
        impianto: { id: 'v-albana', terrenoId: 't-albana' },
        trattamento: {
          id: 'sch-vigna-rip',
          lavoroId: 'lav-vigna-rip',
          data: '2026-12-28',
          prodotti: [{ prodotto: 'KARATE ZEON 1.5' }, { prodotto: 'RAME OSSICLORURO 50' }],
        },
      },
      {
        impianto: { id: 'v-est', terrenoId: 't-vigna-est' },
        trattamento: {
          id: 'sch-est1',
          lavoroId: 'lav-est1',
          data: '2026-07-04',
          prodotti: [{ prodotto: 'KARATE ZEON 1.5' }],
        },
      },
    ],
    recordFrutteto: [
      {
        impianto: { id: 'f-pesche', terrenoId: 't-pesche' },
        trattamento: {
          id: 'sch-pesche-dic',
          lavoroId: 'lav-pesche-dic',
          data: '2026-12-29',
          prodotti: [{ prodotto: 'POLTIGLIA BORDOLESE' }],
        },
      },
      {
        impianto: { id: 'f-pesche', terrenoId: 't-pesche' },
        trattamento: {
          id: 'sch-pesche-padre',
          lavoroId: 'lav-pesche-padre',
          data: '2026-09-13',
          tipoTrattamento: 'fertilizzante',
          prodotti: [{ prodotto: 'UREA 46%' }],
        },
      },
      {
        impianto: { id: 'f-pesche', terrenoId: 't-pesche' },
        trattamento: {
          id: 'sch-pesche-rip',
          lavoroId: 'lav-pesche-rip',
          data: '2026-09-14',
          tipoTrattamento: 'fertilizzante',
          prodotti: [{ prodotto: 'UREA 46%' }],
        },
      },
    ],
    recordSeminativo: [
      {
        id: 'sch-conc-dic-1',
        lavoroId: 'lav-conc-dic-1',
        terrenoId: 't-grano',
        data: '2026-12-28',
        tipoTrattamento: 'fertilizzante',
        prodotti: [{ prodotto: 'NITRATO AMMONICO 27%' }, { prodotto: 'UREA 46%' }],
      },
      {
        id: 'sch-conc-dic-2',
        lavoroId: 'lav-conc-dic-2',
        terrenoId: 't-grano',
        data: '2026-12-28',
        tipoTrattamento: 'fertilizzante',
        prodotti: [{ prodotto: 'UREA 46%' }],
      },
      {
        id: 'sch-grano-est-padre',
        lavoroId: 'lav-grano-est-padre',
        terrenoId: 't-grano',
        data: '2026-08-08',
        tipoTrattamento: 'fertilizzante',
        prodotti: [],
      },
      {
        id: 'sch-grano-est-rip',
        lavoroId: 'lav-grano-est-rip',
        terrenoId: 't-grano',
        data: '2026-08-10',
        tipoTrattamento: 'fertilizzante',
        prodotti: [],
      },
      {
        id: 'sch-irr-padre',
        lavoroId: 'lav-irr-padre',
        terrenoId: 't-mais',
        data: '2026-08-13',
        prodotti: [],
      },
      {
        id: 'sch-irr-rip',
        lavoroId: 'lav-irr-rip',
        terrenoId: 't-mais',
        data: '2026-08-14',
        prodotti: [],
      },
    ],
    recordOrticole: [
      {
        id: 'sch-pomo',
        lavoroId: 'lav-pomo',
        terrenoId: 't-orto-sud',
        data: '2026-12-28',
        prodotti: [{ prodotto: 'ZOLFO BAGNABILE 80' }, { prodotto: 'RAME OSSICLORURO 50' }],
      },
      {
        id: 'sch-zucc',
        lavoroId: 'lav-zucc',
        terrenoId: 't-orto-nord',
        data: '2026-08-09',
        prodotti: [{ prodotto: 'DECIS EVO' }],
      },
    ],
    lavori: [
      padreVigna,
      {
        id: 'lav-vigna-rip',
        nome: 'Giro2812 Trattamento Vigna Collina',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-albana',
        dataInizio: '2026-12-28',
        ripresaDaLavoroId: 'lav-vigna-padre',
        miscelaPrevista: padreVigna.miscelaPrevista,
      },
      {
        id: 'lav-pomo',
        nome: 'Giro2812 Trattamento Pomodori',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-orto-sud',
        dataInizio: '2026-12-28',
      },
      {
        id: 'lav-pesche-dic',
        nome: 'Sett Trattamento Pesche',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-pesche',
        dataInizio: '2026-12-29',
      },
      {
        id: 'lav-conc-dic-1',
        nome: 'Giro2812 Concimazione Grano',
        stato: 'completato',
        tipoLavoro: 'Concimazione minerale',
        terrenoId: 't-grano',
        dataInizio: '2026-12-28',
      },
      {
        id: 'lav-conc-dic-2',
        nome: 'Sett Concimazione Grano',
        stato: 'completato',
        tipoLavoro: 'Concimazione meccanica a pieno campo',
        terrenoId: 't-grano',
        dataInizio: '2026-12-28',
      },
      { id: 'lav-semina-28', stato: 'completato', tipoLavoro: 'Semina meccanica', terrenoId: 't-grano', dataInizio: '2026-12-28' },
      {
        id: 'lav-semina-30',
        stato: 'completato',
        tipoLavoro: 'Semina meccanica',
        terrenoId: 't-grano',
        dataInizio: '2026-12-30',
        miscelaPrevista: { prodotti: [{ prodotto: 'SEME FAVINO' }] },
      },
      { id: 'lav-pulizia', stato: 'completato', tipoLavoro: 'Pulizia', terrenoId: 't-orto-sud', dataInizio: '2026-12-28' },
      { id: 'lav-sarmenti', stato: 'completato', tipoLavoro: 'Raccolta sarmenti', terrenoId: 't-albana', dataInizio: '2026-12-28' },
      { id: 'lav-gas', stato: 'completato', tipoLavoro: 'Rifornimento', terrenoId: 't-grano', dataInizio: '2026-12-28' },
      {
        id: 'lav-pot-cli',
        nome: 'Potatura Cliente',
        stato: 'completato',
        tipoLavoro: 'Potatura',
        terrenoId: 'tc-pot',
        clienteId: 'cli-1',
        dataInizio: '2026-12-28',
      },
      { id: 'lav-siepi', nome: 'Taglio Siepi', stato: 'annullato', tipoLavoro: 'Taglio Siepi', terrenoId: 't-albana', dataInizio: '2026-12-28' },
      {
        id: 'lav-pul-orto-padre',
        nome: 'Pulizia Orto',
        stato: 'completato',
        tipoLavoro: 'Pulizia',
        terrenoId: 't-orto-sud',
        dataInizio: '2026-12-28',
        completatoTramiteRipresaId: 'lav-pul-orto-rip',
        superficieEseguitaPrimaRipresa: 0,
      },
      {
        id: 'lav-pul-orto-rip',
        stato: 'completato',
        tipoLavoro: 'Pulizia',
        terrenoId: 't-orto-sud',
        dataInizio: '2026-12-29',
        ripresaDaLavoroId: 'lav-pul-orto-padre',
      },
      {
        id: 'lav-pot-vigna',
        nome: 'Potatura Vigna',
        stato: 'sospeso_per_assenza',
        tipoLavoro: 'Potatura',
        terrenoId: 't-albana',
        dataInizio: '2026-12-28',
      },
      {
        id: 'lav-est1',
        nome: 'Est1 Trattamento Trebbiano',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-vigna-est',
        dataInizio: '2026-07-04',
      },
      padreGranoEst,
      {
        id: 'lav-grano-est-rip',
        nome: 'Est2 Concimazione Grano',
        stato: 'completato',
        tipoLavoro: 'Concimazione minerale',
        terrenoId: 't-grano',
        dataInizio: '2026-08-10',
        ripresaDaLavoroId: 'lav-grano-est-padre',
        miscelaPrevista: { prodotti: [] },
      },
      {
        id: 'lav-zucc',
        nome: 'Est2 Trattamento Zucchine',
        stato: 'completato',
        tipoLavoro: 'Trattamento Insetticida Manuale',
        terrenoId: 't-orto-nord',
        dataInizio: '2026-08-09',
      },
      {
        id: 'lav-irr-padre',
        nome: 'Est2 Irrigazione Mais',
        stato: 'completato',
        tipoLavoro: 'Irrigazione',
        terrenoId: 't-mais',
        dataInizio: '2026-08-13',
        completatoTramiteRipresaId: 'lav-irr-rip',
        superficieEseguitaPrimaRipresa: 1.5,
      },
      {
        id: 'lav-irr-rip',
        nome: 'Est2 Irrigazione Mais',
        stato: 'completato',
        tipoLavoro: 'Irrigazione',
        terrenoId: 't-mais',
        dataInizio: '2026-08-14',
        ripresaDaLavoroId: 'lav-irr-padre',
      },
      {
        id: 'lav-pesche-padre',
        nome: 'Est3 Concimazione Pesche',
        stato: 'completato',
        tipoLavoro: 'Concimazione minerale',
        terrenoId: 't-pesche',
        dataInizio: '2026-09-13',
        completatoTramiteRipresaId: 'lav-pesche-rip',
        superficieEseguitaPrimaRipresa: 1.2,
      },
      {
        id: 'lav-pesche-rip',
        nome: 'Est3 Concimazione Pesche',
        stato: 'completato',
        tipoLavoro: 'Concimazione minerale',
        terrenoId: 't-pesche',
        dataInizio: '2026-09-14',
        ripresaDaLavoroId: 'lav-pesche-padre',
      },
      {
        id: 'lav-ann-est',
        stato: 'annullato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-vigna-est',
        dataInizio: '2026-09-20',
      },
      {
        id: 'lav-padre-campo-1',
        stato: 'completato',
        tipoLavoro: 'Erpicatura',
        terrenoId: 't-grano',
        dataInizio: '2026-09-15',
        completatoTramiteRipresaId: 'lav-rip-campo-1',
        superficieEseguitaPrimaRipresa: 0,
      },
      {
        id: 'lav-rip-campo-1',
        stato: 'completato',
        tipoLavoro: 'Erpicatura',
        terrenoId: 't-grano',
        dataInizio: '2026-09-16',
      },
      {
        id: 'lav-ct-1',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 'tc-pot',
        clienteId: 'cli-1',
        dataInizio: '2026-07-08',
      },
      {
        id: 'lav-ct-2',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 'tc-pot',
        clienteId: 'cli-1',
        dataInizio: '2026-08-12',
      },
      {
        id: 'lav-fuori',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-albana',
        dataInizio: '2026-12-20',
      },
    ],
    attivita: [],
  };
}

function contestoDomanda(message, moduli = MODULI, fonti = fontiAzienda()) {
  const azienda = {
    trattamentiRiepilogo: buildTrattamentiRiepilogo(fonti),
    concimazioniRiepilogo: buildConcimazioniRiepilogo(fonti),
    lavoriApertiRiepilogo: { totaleAperti: 3, sospesiSemplici: 1, sospesiPerAssenza: 1, rinviati: 1 },
  };
  const intent = classifyTonyIntentShadow({
    message,
    ctx: { moduli_attivi: moduli, dashboard: { moduli_attivi: moduli } },
  });
  const tier = resolveEffectiveTierMax(intent);
  const sliced = sliceContextAziendaToTier(azienda, tier);
  const gated = filterAziendaByModuliAttivi(sliced, moduli);
  return applicaMesiInterventiAlContesto(gated, message);
}

function qr(message, azienda, moduli = MODULI) {
  return tryTonyQuickReplies({
    message,
    ctx: { azienda, moduli_attivi: moduli, dashboard: { moduli_attivi: moduli } },
  });
}

describe('punto 1 intervallo stesso mese', () => {
  const atteso = { tipo: 'intervallo', from: '2026-12-28', to: '2026-12-31' };
  const frasi = [
    'Quante ore hanno lavorato i miei operai dal 28 al 31 dicembre 2026?',
    'dal 28 al 31 dicembre',
    'tra il 28 e il 31 dicembre 2026',
    'fra il 28 e il 31 dicembre 2026',
    'da 28 a 31 dicembre 2026',
  ];

  it('riconosce tutte le formulazioni dal 28/12/2026 al 31/12/2026', () => {
    frasi.forEach((frase) => {
      expect(parsePeriodoRiepilogo(frase, OGGI)).toMatchObject(atteso);
      expect(parseIntervalloPeriodo(frase, OGGI)).toMatchObject(atteso);
    });
  });

  it('un intervallo con sabato e domenica include quei giorni', () => {
    const periodo = parsePeriodoRiepilogo('ore dal 26 al 28 dicembre 2026', OGGI);
    expect(periodo).toMatchObject({ tipo: 'intervallo', from: '2026-12-26', to: '2026-12-28' });
    const riepilogo = buildRiepilogoLavoriOreGiorno(
      [],
      [
        { data: '2026-12-26', oreNette: 4, stato: 'validate' },
        { data: '2026-12-27', oreNette: 3, stato: 'validate' },
        { data: '2026-12-28', oreNette: 5, stato: 'validate' },
      ],
      periodo,
      OGGI
    );
    expect(riepilogo.oreOggi.totale).toBe(12);
    const parsed = tonyWantsRiepilogoLavoriOreOggi('Quante ore hanno lavorato i miei operai dal 26 al 28 dicembre 2026?', OGGI);
    expect(parsed.periodo).toMatchObject({ from: '2026-12-26', to: '2026-12-28' });
    const text = formatRiepilogoLavoriOreOggiReply(parsed, riepilogo);
    expect(text).toMatch(/12/);
  });

  it('i parser già funzionanti restano invariati', () => {
    expect(parsePeriodoRiepilogo('il 31 dicembre 2026', OGGI)).toMatchObject({
      tipo: 'giorno',
      from: '2026-12-31',
      to: '2026-12-31',
    });
    expect(parsePeriodoRiepilogo('dal 28 novembre al 3 dicembre 2026', OGGI)).toMatchObject({
      tipo: 'intervallo',
      from: '2026-11-28',
      to: '2026-12-03',
    });
    expect(parsePeriodoRiepilogo('dal 28 dicembre al 3 gennaio', OGGI)).toMatchObject({
      tipo: 'intervallo',
      from: '2026-12-28',
      to: '2027-01-03',
    });
    expect(parsePeriodoRiepilogo('dal 28/12 al 31/12/2026', OGGI)).toMatchObject({
      tipo: 'intervallo',
      from: '2026-12-28',
      to: '2026-12-31',
    });
    expect(parsePeriodoRiepilogo('dicembre 2026', OGGI)).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(periodoInterventiDaDomanda('tra luglio e settembre 2026', OGGI)).toEqual({
      from: '2026-07-01',
      to: '2026-09-30',
    });
  });
});

describe('punto 2 elenco trattamenti e concimazioni', () => {
  it('dicembre: 4 trattamenti e 2 concimazioni, anche nel percorso tonyAsk/tonyAskStream', () => {
    const fonti = fontiAzienda();
    expect(aggregaTrattamentiEseguiti(fonti).filter((r) => !r.cliente && r.data >= '2026-12-28' && r.data <= '2026-12-31')).toHaveLength(4);
    expect(aggregaConcimazioniEseguite(fonti).filter((r) => !r.cliente && r.data >= '2026-12-28' && r.data <= '2026-12-31')).toHaveLength(2);

    const ctxAsk = contestoDomanda(DOMANDA_DIC);
    const ctxStream = contestoDomanda(DOMANDA_DIC);
    [ctxAsk, ctxStream].forEach((ctx) => {
      expect(ctx.trattamentiRiepilogo.elenco).toHaveLength(4);
      expect(ctx.concimazioniRiepilogo.elenco).toHaveLength(2);
      expect(ctx.trattamentiRiepilogo.elenco.map((v) => v.terreno).sort()).toEqual([
        'Frutteto Ovest Pesche',
        'Orto Sud Pomodori',
        'Vigna Collina Albana',
        'Vigna Collina Albana',
      ]);
    });
    const hit = qr(DOMANDA_DIC, ctxAsk);
    expect(hit.id).toBe('query_interventi_periodo');
    expect(hit.text).toMatch(/4 trattamenti/);
    expect(hit.text).toMatch(/Vigna Collina Albana/);
    expect(hit.text).toMatch(/Orto Sud Pomodori/);
    expect(hit.text).toMatch(/Frutteto Ovest Pesche/);
    expect(hit.text).toMatch(/2 concimazioni/);
    expect(hit.text).toMatch(/Campo Grande Grano/);
    expect(hit.text).toMatch(/28\/12\/2026/);
    expect(hit.text).toMatch(/29\/12\/2026/);
    expect(hit.text).not.toMatch(/SEM E FAVINO|SEME FAVINO|GASOLIO|Semina/i);

    expect(indexSrc).toContain('applicaMesiInterventiAlContesto');
    expect(indexSrc).toContain('exports.handleTonyAskRequest = handleTonyAskRequest');
    expect(streamSrc).toContain('handleTonyAskRequest');
    expect(qr(DOMANDA_DIC, ctxStream).text).toBe(hit.text);
  });

  it('estate: elenca i trattamenti e le concimazioni chiesti, irrigazioni come oggi', () => {
    const ctx = contestoDomanda(DOMANDA_EST);
    const tratt = ctx.trattamentiRiepilogo.elenco;
    const conc = ctx.concimazioniRiepilogo.elenco;
    expect(tratt.some((v) => v.data === '2026-07-04' && v.terreno === 'Vigna Est Trebbiano')).toBe(true);
    expect(tratt.some((v) => v.data === '2026-08-09' && v.terreno === 'Orto Nord Zucchine' && v.prodotti.includes('DECIS EVO'))).toBe(true);
    expect(conc.filter((v) => v.terreno === 'Campo Grande Grano').map((v) => v.data).sort()).toEqual(['2026-08-08', '2026-08-10']);
    expect(conc.filter((v) => v.terreno === 'Campo Grande Grano').every((v) => v.prodotti.includes('prodotto non indicato'))).toBe(true);
    expect(conc.filter((v) => v.terreno === 'Frutteto Ovest Pesche').map((v) => v.data).sort()).toEqual(['2026-09-13', '2026-09-14']);
    const irr = tratt.filter((v) => v.terreno === 'Campo Sud Mais');
    expect(irr.map((v) => v.data).sort()).toEqual(['2026-08-13', '2026-08-14']);
    const hit = qr(DOMANDA_EST, ctx);
    expect(hit.text).toMatch(/Vigna Est Trebbiano/);
    expect(hit.text).toMatch(/Orto Nord Zucchine/);
    expect(hit.text).toMatch(/DECIS EVO/);
    expect(hit.text).toMatch(/prodotto non indicato/);
    expect(hit.text).toMatch(/Frutteto Ovest Pesche/);
    expect(hit.text).not.toMatch(/20\/09\/2026/);
  });

  it('domande separate, un solo giorno e le 4 colture', () => {
    const ctxT = contestoDomanda('Quali trattamenti abbiamo fatto dal 28 al 31 dicembre 2026?');
    const hitT = qr('Quali trattamenti abbiamo fatto dal 28 al 31 dicembre 2026?', ctxT);
    expect(hitT.text).toMatch(/4 trattamenti/);
    expect(hitT.text).not.toMatch(/concimazion/i);

    const ctxC = contestoDomanda('Quali concimazioni abbiamo fatto dal 28 al 31 dicembre 2026?');
    const hitC = qr('Quali concimazioni abbiamo fatto dal 28 al 31 dicembre 2026?', ctxC);
    expect(hitC.text).toMatch(/2 concimazioni/);
    expect(hitC.text).not.toMatch(/KARATE|POLTIGLIA|ZOLFO/);

    const ctxG = contestoDomanda('Che trattamenti abbiamo fatto il 29/12/2026?');
    expect(ctxG.trattamentiRiepilogo.elenco).toHaveLength(1);
    expect(ctxG.trattamentiRiepilogo.elenco[0].terreno).toBe('Frutteto Ovest Pesche');

    const fonti = fontiAzienda();
    const tratt = aggregaTrattamentiEseguiti(fonti).filter((r) => !r.cliente);
    expect(tratt.some((r) => r.fonte === 'vigneto')).toBe(true);
    expect(tratt.some((r) => r.fonte === 'frutteto')).toBe(true);
    expect(tratt.some((r) => r.fonte === 'orticole')).toBe(true);
    expect(aggregaConcimazioniEseguite(fonti).some((r) => r.fonte === 'seminativo')).toBe(true);
  });

  it('casi vicini invariati: fuori periodo, duplicati, esclusi, clienti, moduli, totali', () => {
    const fonti = fontiAzienda();
    const tratt = buildTrattamentiRiepilogo(fonti);
    const conc = buildConcimazioniRiepilogo(fonti);
    expect(tratt.elenco.some((v) => v.data === '2026-12-20')).toBe(true);
    const ctx = contestoDomanda(DOMANDA_DIC);
    expect(ctx.trattamentiRiepilogo.elenco.some((v) => v.data === '2026-12-20')).toBe(false);
    expect(tratt.totale).toBe(aggregaTrattamentiEseguiti(fonti).filter((r) => !r.cliente).length);
    expect(tratt.clienti.totale).toBe(2);
    expect(conc.elenco.some((v) => /SEM|GASOLIO/i.test((v.prodotti || []).join(' ')))).toBe(false);

    const senzaCt = filterAziendaByModuliAttivi(
      { trattamentiRiepilogo: tratt, concimazioniRiepilogo: conc },
      ['tony', 'vigneto']
    );
    expect(senzaCt.trattamentiRiepilogo.clienti).toBeUndefined();
    expect(senzaCt.concimazioniRiepilogo.clienti).toBeUndefined();

    const senzaModuloTratt = filterAziendaByModuliAttivi(
      { trattamentiRiepilogo: tratt, concimazioniRiepilogo: conc },
      ['tony', 'vigneto', 'seminativo']
    );
    expect(senzaModuloTratt.concimazioniRiepilogo.totale).toBe(conc.totale);

    const annuale = applicaMesiInterventiAlContesto(
      { trattamentiRiepilogo: tratt, concimazioniRiepilogo: conc },
      'Quanti trattamenti abbiamo fatto nel 2026?'
    );
    expect(annuale.trattamentiRiepilogo.totale).toBe(tratt.totale);
    expect(formatRispostaInterventiPeriodo('Quanti trattamenti abbiamo fatto nel 2026?', annuale)).toBe(null);

    expect(isPadreChiusoSenzaLavoro(fonti.lavori.find((l) => l.id === 'lav-vigna-padre'), fonti)).toBe(false);
    expect(isPadreChiusoSenzaLavoro(fonti.lavori.find((l) => l.id === 'lav-grano-est-padre'), fonti)).toBe(false);

    const padreSenzaHa = fontiAzienda({ padreHaEstAssente: true });
    expect(isPadreChiusoSenzaLavoro(padreSenzaHa.lavori.find((l) => l.id === 'lav-grano-est-padre'), padreSenzaHa)).toBe(true);
    expect(aggregaConcimazioniEseguite(padreSenzaHa).some((r) => r.data === '2026-08-10')).toBe(true);

    const ore = tonyWantsRiepilogoLavoriOreOggi('Quante ore hanno lavorato i miei operai dal 28 al 31 dicembre 2026?', OGGI);
    expect(ore.periodo).toMatchObject({ from: '2026-12-28', to: '2026-12-31' });
    expect(qr('Quanti lavori sono aperti?', { lavoriApertiRiepilogo: { totaleAperti: 3 } }, MODULI)?.id).not.toBe(
      'query_interventi_periodo'
    );
  });

  it('la cache vecchia senza elenco si ricostruisce e il filtro resta della domanda', async () => {
    _clearMemoryCacheForTests();
    const store = new Map();
    const db = {
      collection() {
        return {
          doc() {
            return {
              collection() {
                return {
                  doc() {
                    return {
                      async get() {
                        const data = store.get('latest');
                        return { exists: !!data, data: () => data };
                      },
                      async set(data) {
                        store.set('latest', data);
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
    };
    store.set('latest', {
      payload: {
        trattamentiRiepilogo: { totale: 1, perAnno: [], perMese: [] },
        concimazioniRiepilogo: { totale: 0, perAnno: [], perMese: [], perTerreno: [] },
      },
      expiresAt: new Date(Date.now() + 60_000),
    });
    let builds = 0;
    const fonti = fontiAzienda();
    const result = await getCachedContextAzienda(
      db,
      't-pr-a',
      async () => {
        builds += 1;
        return {
          trattamentiRiepilogo: buildTrattamentiRiepilogo(fonti),
          concimazioniRiepilogo: buildConcimazioniRiepilogo(fonti),
        };
      },
      { tierMax: 'T4' }
    );
    expect(result.cacheHit).toBe(false);
    expect(builds).toBe(1);
    expect(Array.isArray(result.azienda.trattamentiRiepilogo.elenco)).toBe(true);

    const cached = await getCachedContextAzienda(db, 't-pr-a', async () => {
      throw new Error('non deve ricostruire');
    }, { tierMax: 'T4' });
    expect(cached.cacheHit).toBe(true);
    const dic = applicaMesiInterventiAlContesto(cached.azienda, DOMANDA_DIC);
    const est = applicaMesiInterventiAlContesto(cached.azienda, DOMANDA_EST);
    expect(dic.trattamentiRiepilogo.elenco.every((v) => v.data >= '2026-12-28' && v.data <= '2026-12-31')).toBe(true);
    expect(est.trattamentiRiepilogo.elenco.some((v) => v.data === '2026-07-04')).toBe(true);
    expect(cached.azienda.trattamentiRiepilogo.elenco.some((v) => v.data === '2026-07-04')).toBe(true);
  });
});

describe('correzione intervalli tra mesi diversi', () => {
  const OGGI_31 = '2026-12-31';

  it('dal 28 novembre al 3 dicembre tiene i giorni detti, anche di sabato e domenica', () => {
    const frase = 'Quali trattamenti abbiamo fatto dal 28 novembre al 3 dicembre 2026?';
    expect(parsePeriodoRiepilogo(frase, OGGI_31)).toMatchObject({
      tipo: 'intervallo',
      from: '2026-11-28',
      to: '2026-12-03',
    });
    expect(periodoInterventiDaDomanda(frase, OGGI_31)).toEqual({
      from: '2026-11-28',
      to: '2026-12-03',
    });
    expect(periodoInterventiDaDomanda('Quali concimazioni abbiamo fatto dal 28 novembre al 3 dicembre 2026?', OGGI_31)).toEqual({
      from: '2026-11-28',
      to: '2026-12-03',
    });
  });

  it('dal 28 dicembre al 3 gennaio passa all anno nuovo e tiene la domenica 3 gennaio', () => {
    const frase = 'Quali trattamenti abbiamo fatto dal 28 dicembre al 3 gennaio?';
    expect(parsePeriodoRiepilogo(frase, OGGI_31)).toMatchObject({
      from: '2026-12-28',
      to: '2027-01-03',
    });
    expect(periodoInterventiDaDomanda(frase, OGGI_31)).toEqual({
      from: '2026-12-28',
      to: '2027-01-03',
    });
    expect(periodoInterventiDaDomanda('Quali concimazioni abbiamo fatto dal 28 dicembre al 3 gennaio?', OGGI_31)).toEqual({
      from: '2026-12-28',
      to: '2027-01-03',
    });
  });

  it('dal 28 novembre 2026 al 3 gennaio 2027 tiene entrambe le date', () => {
    expect(periodoInterventiDaDomanda('dal 28 novembre 2026 al 3 gennaio 2027', OGGI_31)).toEqual({
      from: '2026-11-28',
      to: '2027-01-03',
    });
    expect(parsePeriodoRiepilogo('dal 28 novembre 2026 al 3 gennaio 2027', OGGI_31)).toMatchObject({
      from: '2026-11-28',
      to: '2027-01-03',
    });
  });

  it('il contesto e la risposta rapida usano lo stesso intervallo, anche nel percorso tonyAsk/tonyAskStream', () => {
    const fonti = fontiAzienda();
    fonti.recordVigneto.push({
      impianto: { id: 'v-albana', terrenoId: 't-albana' },
      trattamento: {
        id: 'sch-vigna-sabato',
        lavoroId: 'lav-vigna-sabato',
        data: '2026-11-28',
        prodotti: [{ prodotto: 'ZOLFO BAGNABILE 80' }],
      },
    });
    fonti.recordFrutteto.push({
      impianto: { id: 'f-pesche', terrenoId: 't-pesche' },
      trattamento: {
        id: 'sch-pesche-dic2',
        lavoroId: 'lav-pesche-dic2',
        data: '2026-12-02',
        prodotti: [{ prodotto: 'POLTIGLIA BORDOLESE' }],
      },
    });
    fonti.recordSeminativo.push({
      id: 'sch-conc-domenica',
      lavoroId: 'lav-conc-domenica',
      terrenoId: 't-grano',
      data: '2027-01-03',
      tipoTrattamento: 'fertilizzante',
      prodotti: [{ prodotto: 'UREA 46%' }],
    });
    fonti.lavori.push(
      {
        id: 'lav-vigna-sabato',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-albana',
        dataInizio: '2026-11-28',
      },
      {
        id: 'lav-pesche-dic2',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-pesche',
        dataInizio: '2026-12-02',
      },
      {
        id: 'lav-conc-domenica',
        stato: 'completato',
        tipoLavoro: 'Concimazione minerale',
        terrenoId: 't-grano',
        dataInizio: '2027-01-03',
      }
    );
    const fraseNov = 'Quali trattamenti abbiamo fatto dal 28 novembre al 3 dicembre 2026?';
    const ctxNov = applicaMesiInterventiAlContesto(
      {
        trattamentiRiepilogo: buildTrattamentiRiepilogo(fonti),
        concimazioniRiepilogo: buildConcimazioniRiepilogo(fonti),
      },
      fraseNov
    );
    expect(ctxNov.trattamentiRiepilogo.elenco.every((v) => v.data >= '2026-11-28' && v.data <= '2026-12-03')).toBe(true);
    expect(ctxNov.trattamentiRiepilogo.elenco.some((v) => v.data === '2026-11-28')).toBe(true);
    expect(ctxNov.trattamentiRiepilogo.elenco.some((v) => v.data === '2026-12-02')).toBe(true);
    expect(ctxNov.trattamentiRiepilogo.elenco.some((v) => v.data === '2026-12-20')).toBe(false);
    const hitNov = qr(fraseNov, ctxNov);
    expect(hitNov.id).toBe('query_interventi_periodo');
    expect(hitNov.text).toMatch(/28\/11\/2026/);
    expect(hitNov.text).toMatch(/02\/12\/2026/);
    expect(hitNov.text).toMatch(/Vigna Collina Albana/);
    expect(hitNov.text).not.toMatch(/20\/12\/2026/);
    expect(indexSrc).toContain('applicaMesiInterventiAlContesto');
    expect(streamSrc).toContain('handleTonyAskRequest');

    const fraseCapodanno = 'Quali concimazioni abbiamo fatto dal 28 dicembre al 3 gennaio?';
    const ctxCapodanno = applicaMesiInterventiAlContesto(
      {
        trattamentiRiepilogo: buildTrattamentiRiepilogo(fonti),
        concimazioniRiepilogo: buildConcimazioniRiepilogo(fonti),
      },
      fraseCapodanno
    );
    expect(ctxCapodanno.concimazioniRiepilogo.elenco.some((v) => v.data === '2027-01-03')).toBe(true);
    expect(ctxCapodanno.concimazioniRiepilogo.elenco.every((v) => v.data >= '2026-12-28' && v.data <= '2027-01-03')).toBe(true);
    const hitCapodanno = formatRispostaInterventiPeriodo(fraseCapodanno, ctxCapodanno);
    expect(hitCapodanno).toMatch(/03\/01\/2027/);
    expect(hitCapodanno).toMatch(/Campo Grande Grano/);
    expect(hitCapodanno).not.toMatch(/trattament/i);
  });

  it('i periodi gia corretti restano: stesso mese, giorno singolo, date numeriche, mese intero, estate', () => {
    expect(periodoInterventiDaDomanda('dal 28 al 31 dicembre 2026', OGGI_31)).toEqual({
      from: '2026-12-28',
      to: '2026-12-31',
    });
    expect(periodoInterventiDaDomanda('il 29 dicembre 2026', OGGI_31)).toEqual({
      from: '2026-12-29',
      to: '2026-12-29',
    });
    expect(periodoInterventiDaDomanda('dal 28/12 al 31/12/2026', OGGI_31)).toEqual({
      from: '2026-12-28',
      to: '2026-12-31',
    });
    expect(periodoInterventiDaDomanda('dicembre 2026', OGGI_31)).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(periodoInterventiDaDomanda('tra luglio e settembre 2026', OGGI_31)).toEqual({
      from: '2026-07-01',
      to: '2026-09-30',
    });
    expect(periodoInterventiDaDomanda('Quali trattamenti abbiamo fatto dal 26 al 28 dicembre 2026?', OGGI_31)).toEqual({
      from: '2026-12-26',
      to: '2026-12-28',
    });
  });
});

describe('correzione filtri risposta rapida interventi', () => {
  function aziendaFiltri() {
    const fonti = fontiAzienda();
    fonti.terreni = [
      { id: 't-albana', nome: 'Vigna Collina Albana', coltura: 'Albana', coltura_categoria: 'Vite' },
      { id: 't-orto-sud', nome: 'Orto Sud Pomodori', coltura: 'Pomodoro', coltura_categoria: 'Orticole' },
      { id: 't-pesche', nome: 'Frutteto Ovest Pesche', coltura: 'Pesche', coltura_categoria: 'Frutteto' },
      { id: 't-grano', nome: 'Campo Grande Grano', coltura: 'Grano', coltura_categoria: 'Seminativo' },
      { id: 't-vigna-est', nome: 'Vigna Est Trebbiano', coltura: 'Trebbiano', coltura_categoria: 'Vite' },
      { id: 't-orto-nord', nome: 'Orto Nord Zucchine', coltura: 'Zucchine', coltura_categoria: 'Orticole' },
      { id: 't-mais', nome: 'Campo Sud Mais', coltura: 'Mais', coltura_categoria: 'Seminativo' },
    ];
    fonti.terreniClienti = [{ id: 'tc-pot', nome: 'Vigna Cliente', clienteId: 'cli-1', coltura: 'Sangiovese' }];
    fonti.recordVigneto.push({
      impianto: { id: 'v-cli', terrenoId: 'tc-pot' },
      trattamento: {
        id: 'sch-cli-dic',
        lavoroId: 'lav-cli-dic',
        data: '2026-12-27',
        prodotti: [{ prodotto: 'ZOLFO BAGNABILE 80' }],
      },
    });
    fonti.recordSeminativo.push({
      id: 'sch-conc-cli-dic',
      lavoroId: 'lav-conc-cli-dic',
      terrenoId: 'tc-pot',
      data: '2026-12-27',
      tipoTrattamento: 'fertilizzante',
      prodotti: [{ prodotto: 'NITRATO AMMONICO 27%' }],
    });
    fonti.lavori.push(
      {
        id: 'lav-cli-dic',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 'tc-pot',
        clienteId: 'cli-1',
        dataInizio: '2026-12-27',
      },
      {
        id: 'lav-conc-cli-dic',
        stato: 'completato',
        tipoLavoro: 'Concimazione minerale',
        terrenoId: 'tc-pot',
        clienteId: 'cli-1',
        dataInizio: '2026-12-27',
      }
    );
    return {
      terreni: fonti.terreni,
      terreniClienti: fonti.terreniClienti,
      colture: [
        { id: 'c-albana', nome: 'Albana' },
        { id: 'c-pesche', nome: 'Pesche' },
        { id: 'c-grano', nome: 'Grano' },
        { id: 'c-pomo', nome: 'Pomodoro' },
      ],
      trattamentiRiepilogo: buildTrattamentiRiepilogo(fonti),
      concimazioniRiepilogo: buildConcimazioniRiepilogo(fonti),
    };
  }

  it('sulla Vigna Collina Albana elenca solo quel campo, non le pesche ne i clienti', () => {
    const azienda = aziendaFiltri();
    const frase = 'Quali trattamenti abbiamo fatto sulla Vigna Collina Albana in dicembre 2026?';
    const ctx = applicaMesiInterventiAlContesto(azienda, frase);
    const hit = qr(frase, ctx);
    expect(hit.id).toBe('query_interventi_periodo');
    expect(hit.text).toMatch(/Vigna Collina Albana/);
    expect(hit.text).not.toMatch(/Frutteto Ovest Pesche/);
    expect(hit.text).not.toMatch(/Orto Sud Pomodori/);
    expect(hit.text).not.toMatch(/Vigna Cliente/);
    expect(hit.text).not.toMatch(/campi dei clienti/);
  });

  it('sui campi dei clienti risponde solo con le concimazioni dei clienti', () => {
    const azienda = aziendaFiltri();
    const frase = 'Quali concimazioni abbiamo fatto in dicembre 2026 sui campi dei clienti?';
    const ctx = applicaMesiInterventiAlContesto(azienda, frase);
    const hit = qr(frase, ctx);
    expect(hit.id).toBe('query_interventi_periodo');
    expect(hit.text).toMatch(/Vigna Cliente/);
    expect(hit.text).toMatch(/NITRATO AMMONICO/);
    expect(hit.text).not.toMatch(/Campo Grande Grano/);
    expect(hit.text).not.toMatch(/UREA 46%/);
    expect(hit.text).not.toMatch(/KARATE|POLTIGLIA|ZOLFO/);
  });

  it('coltura, prodotto e campo cliente restano filtrati su tutte le colture', () => {
    const azienda = aziendaFiltri();
    const pesche = qr(
      'Quali trattamenti abbiamo fatto sulle pesche in dicembre 2026?',
      applicaMesiInterventiAlContesto(azienda, 'Quali trattamenti abbiamo fatto sulle pesche in dicembre 2026?')
    );
    expect(pesche.text).toMatch(/Frutteto Ovest Pesche/);
    expect(pesche.text).not.toMatch(/Vigna Collina Albana/);

    const grano = qr(
      'Quali concimazioni abbiamo fatto sul grano in dicembre 2026?',
      applicaMesiInterventiAlContesto(azienda, 'Quali concimazioni abbiamo fatto sul grano in dicembre 2026?')
    );
    expect(grano.text).toMatch(/Campo Grande Grano/);
    expect(grano.text).not.toMatch(/Vigna Cliente/);

    const pomodori = qr(
      'Quali trattamenti abbiamo fatto sui pomodori in dicembre 2026?',
      applicaMesiInterventiAlContesto(azienda, 'Quali trattamenti abbiamo fatto sui pomodori in dicembre 2026?')
    );
    expect(pomodori.text).toMatch(/Orto Sud Pomodori/);
    expect(pomodori.text).not.toMatch(/Frutteto Ovest Pesche/);

    const karate = qr(
      'Quali trattamenti abbiamo fatto con il KARATE in dicembre 2026?',
      applicaMesiInterventiAlContesto(azienda, 'Quali trattamenti abbiamo fatto con il KARATE in dicembre 2026?')
    );
    expect(karate.text).toMatch(/KARATE ZEON/);
    expect(karate.text).not.toMatch(/POLTIGLIA BORDOLESE/);
    expect(karate.text).not.toMatch(/ZOLFO BAGNABILE/);

    const cliente = qr(
      'Quali trattamenti abbiamo fatto sulla Vigna Cliente in dicembre 2026?',
      applicaMesiInterventiAlContesto(azienda, 'Quali trattamenti abbiamo fatto sulla Vigna Cliente in dicembre 2026?')
    );
    expect(cliente.text).toMatch(/Vigna Cliente/);
    expect(cliente.text).not.toMatch(/Vigna Collina Albana/);
  });

  it('domande composte, operaio o campo sconosciuto tornano al percorso normale', () => {
    const azienda = aziendaFiltri();
    const ctx = applicaMesiInterventiAlContesto(azienda, 'Quali trattamenti abbiamo fatto in dicembre 2026?');
    expect(formatRispostaInterventiPeriodo('Quali trattamenti abbiamo fatto in dicembre 2026 e che tempo fara?', ctx)).toBe(null);
    expect(qr('Quali trattamenti abbiamo fatto in dicembre 2026 e che tempo fara?', ctx)?.id).not.toBe(
      'query_interventi_periodo'
    );
    expect(formatRispostaInterventiPeriodo('Quali trattamenti ha fatto l operaio in dicembre 2026?', ctx)).toBe(null);
    expect(formatRispostaInterventiPeriodo('Quali trattamenti abbiamo fatto sul Podere Fantasma in dicembre 2026?', ctx)).toBe(null);
  });

  it('le domande generali sul periodo restano complete e vicine invariate', () => {
    const ctx = contestoDomanda('Quali trattamenti abbiamo fatto in dicembre 2026?');
    const hit = qr('Quali trattamenti abbiamo fatto in dicembre 2026?', ctx);
    expect(hit.id).toBe('query_interventi_periodo');
    expect(hit.text).toMatch(/Vigna Collina Albana/);
    expect(hit.text).toMatch(/Frutteto Ovest Pesche/);
    expect(hit.text).toMatch(/Orto Sud Pomodori/);
    expect(hit.text).not.toMatch(/concimazion/i);

    const generale = qr(DOMANDA_DIC, contestoDomanda(DOMANDA_DIC));
    expect(generale.text).toMatch(/4 trattamenti/);
    expect(generale.text).toMatch(/2 concimazioni/);

    const senzaModuloTratt = ['tony', 'vigneto', 'seminativo'];
    const conc = qr(
      'Quali concimazioni abbiamo fatto dal 28 al 31 dicembre 2026?',
      contestoDomanda('Quali concimazioni abbiamo fatto dal 28 al 31 dicembre 2026?', senzaModuloTratt),
      senzaModuloTratt
    );
    expect(conc.id).toBe('query_interventi_periodo');
    expect(conc.text).toMatch(/2 concimazioni/);
    expect(conc.text).not.toMatch(/KARATE|POLTIGLIA|ZOLFO/);
  });
});

describe('punto 3 giacenze quanta urea e gasolio', () => {
  const prodotti = [
    { id: 'u1', nome: 'UREA 46%', giacenza: 158.699, unitaMisura: 'kg', attivo: true },
    { id: 'g1', nome: 'GASOLIO AGRICOLO', giacenza: 667, unitaMisura: 'L', attivo: true },
    { id: 'k1', nome: 'KARATE ZEON 1.5', giacenza: 6.5, unitaMisura: 'L', attivo: true },
    { id: 'd1', nome: 'DECIS', giacenza: 2, unitaMisura: 'L', attivo: true },
  ];

  it('quanta e quanto insieme mostrano solo le due giacenze', () => {
    const frasi = [
      'Quanta urea e quanto gasolio mi restano?',
      'Quanto gasolio e quanta urea mi restano?',
      'Quanta urea mi resta?',
      'Quanti litri di KARATE e quanta urea mi restano?',
      'Quanto urea e gasolio mi restano?',
      'Mi restano urea e quanta? ',
    ];
    const t1 = formatGiacenzeProdottiReply('Quanta urea e quanto gasolio mi restano?', prodotti, { prodotti });
    expect(t1).toMatch(/UREA 46%: 158,699 kg/);
    expect(t1).toMatch(/GASOLIO AGRICOLO: 667 L/);
    expect(t1).not.toMatch(/non è in magazzino/);
    expect(formatGiacenzeProdottiReply('Quanto gasolio e quanta urea mi restano?', prodotti, { prodotti })).not.toMatch(
      /non è in magazzino/
    );
    expect(formatGiacenzeProdottiReply('Quanta urea mi resta?', prodotti, { prodotti })).toMatch(/UREA 46%: 158,699 kg/);
    const tLitri = formatGiacenzeProdottiReply('Quanti litri di KARATE e quanta urea mi restano?', prodotti, { prodotti });
    expect(tLitri).toMatch(/KARATE ZEON 1.5: 6,5 L/);
    expect(tLitri).toMatch(/UREA 46%: 158,699 kg/);
    expect(tLitri).not.toMatch(/non è in magazzino/);

    expect(estraiCandidatiProdottiDaDomanda('Quanta urea e quanto gasolio mi restano?').map((s) => s.toLowerCase())).toEqual(
      expect.arrayContaining(['urea', 'gasolio'])
    );
    expect(estraiCandidatiProdottiDaDomanda('urea e quanta gasolio mi restano?').join(' ').toLowerCase()).not.toMatch(
      /\bquanta\b/
    );
    expect(estraiCandidatiProdottiDaDomanda('urea, gasolio e quanto karate mi restano?').join(' ').toLowerCase()).not.toMatch(
      /\bquanto\b/
    );
    frasi.forEach((frase) => {
      if (frase.includes('?')) expect(isDomandaGiacenze(frase, prodotti)).toBe(true);
    });
  });

  it('prodotto assente, elenco, nomi con numeri, generali e sotto scorta restano', () => {
    expect(formatGiacenzeProdottiReply('Quanta poltiglia mi resta?', prodotti, { prodotti })).toMatch(/non è in magazzino/);
    expect(estraiCandidatiProdottiDaDomanda('Quali sono le giacenze di KARATE, DECIS, UREA e GASOLIO?')).toEqual([
      'KARATE',
      'DECIS',
      'UREA',
      'GASOLIO',
    ]);
    expect(estraiCandidatiProdottiDaDomanda('Dammi le giacenze di KARATE ZEON 1.5 e UREA?')).toEqual([
      'KARATE ZEON 1.5',
      'UREA',
    ]);
    expect(formatGiacenzeProdottiReply('Che giacenze ho in magazzino?', prodotti, { prodotti })).toMatch(/Giacenze in magazzino/);
    expect(isDomandaSottoScorta('Quali prodotti sono sotto scorta?')).toBe(true);
  });
});

import { createRequire } from 'module';
import { describe, it, expect } from 'vitest';

const require = createRequire(import.meta.url);
const {
  GUASTI_CAMPI_TONY,
  selezionaGuastiAperti,
  arricchisciGuastiAperti,
  risolviMezzoGuasto,
  formatGuastiAperti,
  isGuastoAperto,
} = require('../functions/tony-guasti-context.js');
const { tryTonyQuickReplies } = require('../functions/tony-quick-replies.js');
const { tryTonyMultiBlockQuickReply } = require('../functions/tony-multi-block-quick-reply.js');
const {
  contaLavoriGiorno,
  sommaOreGiorno,
  buildRiepilogoLavoriOreGiorno,
  tonyWantsRiepilogoLavoriOreOggi,
  formatRiepilogoLavoriOreOggiReply,
  tonyWantsElencoLavoriSospesi,
  formatElencoLavoriSospesiReply,
  elencaLavoriSospesiAperti,
  oggiIsoRoma,
  unisciOreOperaiEAttivita,
} = require('../functions/tony-riepilogo-lavori-ore-giorno.js');
const {
  isDomandaGiacenze,
  isDomandaSottoScorta,
  formatGiacenzaNumero,
  formatGiacenzeProdottiReply,
  estraiCandidatiProdottiDaDomanda,
  buildSummarySottoScortaFromProdotti,
} = require('../functions/tony-giacenze-prodotti.js');

const macchine = [
  { id: 'tr1', nome: 'Fiat 880', tipoMacchina: 'trattore' },
  { id: 'tr2', nome: 'T5', tipoMacchina: 'trattore' },
  { id: 'at1', nome: 'Trincia 2m', tipoMacchina: 'attrezzo' },
  { id: 'at2', nome: 'Erpice', tipoMacchina: 'attrezzo' },
];

describe('getGuastiAperti e formatGuastiAperti', () => {
  it('legge i campi reali del guasto, non il campo macchina inesistente', () => {
    expect(GUASTI_CAMPI_TONY).toEqual([
      'macchinaId',
      'attrezzoId',
      'componenteGuasto',
      'tipoGuasto',
      'tipoProblema',
      'ubicazione',
      'gravita',
      'stato',
      'dettagli',
      'segnalatoIl',
    ]);
    expect(GUASTI_CAMPI_TONY).not.toContain('macchina');
  });

  it('esclude risolto, riparato, chiuso e annullato', () => {
    const aperti = selezionaGuastiAperti([
      { id: 'g1', stato: 'in-attesa', macchinaId: 'tr1' },
      { id: 'g2', stato: 'annullato', macchinaId: 'tr2' },
      { id: 'g3', stato: 'risolto', macchinaId: 'tr1' },
      { id: 'g4', stato: 'sospeso', attrezzoId: 'at1' },
      { id: 'g5', stato: 'riparato' },
      { id: 'g6', stato: 'chiuso' },
    ]);
    expect(aperti.map((g) => g.id)).toEqual(['g1', 'g4']);
    expect(isGuastoAperto('annullato')).toBe(false);
    expect(isGuastoAperto('')).toBe(true);
  });

  it('associa trattore, attrezzo, entrambi e generico senza invertire i mezzi', () => {
    expect(risolviMezzoGuasto({
      tipoGuasto: 'macchina',
      componenteGuasto: 'trattore',
      macchinaId: 'tr1',
    }, macchine).mezzoLabel).toBe('Fiat 880');

    expect(risolviMezzoGuasto({
      tipoGuasto: 'macchina',
      componenteGuasto: 'attrezzo',
      attrezzoId: 'at1',
    }, macchine).mezzoLabel).toBe('Trincia 2m');

    expect(risolviMezzoGuasto({
      tipoGuasto: 'macchina',
      componenteGuasto: 'attrezzo',
      macchinaId: 'tr1',
      attrezzoId: 'at1',
    }, macchine).mezzoLabel).toBe('Trincia 2m');

    expect(risolviMezzoGuasto({
      tipoGuasto: 'macchina',
      componenteGuasto: 'entrambi',
      macchinaId: 'tr1',
      attrezzoId: 'at2',
    }, macchine).mezzoLabel).toBe('Fiat 880 + Erpice');

    expect(risolviMezzoGuasto({
      tipoGuasto: 'macchina',
      macchinaId: 'tr2',
      attrezzoId: 'at1',
    }, macchine).mezzoLabel).toBe('T5 + Trincia 2m');

    expect(risolviMezzoGuasto({
      tipoGuasto: 'generico',
      tipoProblema: 'Perdita acqua',
      ubicazione: 'Capannone',
    }, macchine).mezzoLabel).toBe('Capannone / Perdita acqua');

    const arricchiti = arricchisciGuastiAperti([
      { id: 'g-tr', tipoGuasto: 'macchina', componenteGuasto: 'trattore', macchinaId: 'tr1', gravita: 'grave' },
      { id: 'g-at', tipoGuasto: 'macchina', componenteGuasto: 'attrezzo', attrezzoId: 'at1', gravita: 'non-grave' },
    ], macchine);
    expect(arricchiti[0].mezzoLabel).toBe('Fiat 880');
    expect(arricchiti[1].mezzoLabel).toBe('Trincia 2m');
    expect(arricchiti[0].mezzoLabel).not.toBe(arricchiti[1].mezzoLabel);

    const testo = formatGuastiAperti(arricchiti);
    expect(testo).toMatch(/Fiat 880/);
    expect(testo).toMatch(/Trincia 2m/);
    expect(testo.indexOf('Fiat 880')).toBeLessThan(testo.indexOf('Trincia 2m'));
  });
});

describe('tony-quick-replies giacenze e sotto scorta', () => {
  const ctx = {
    azienda: {
      summarySottoScorta: 'Nessun prodotto sotto scorta tra quelli con soglia minima impostata (giacenza inferiore alla soglia).',
      prodottiSottoScorta: [],
      prodotti: [
        { id: 'p1', nome: 'Zolfo Bagnabile 80', giacenza: 12, unitaMisura: 'kg', attivo: true },
        { id: 'p2', nome: 'Decis Evo', giacenza: 3.5, unitaMisura: 'L', attivo: true },
        { id: 'p3', nome: 'Urea 46%', giacenza: 40, unitaMisura: 'kg', attivo: true },
        { id: 'p4', nome: 'Rame', giacenza: 8, unitaMisura: 'kg', attivo: true },
      ],
    },
    moduli_attivi: ['magazzino', 'tony'],
    dashboard: { moduli_attivi: ['magazzino', 'tony'] },
  };

  it('la domanda su prodotti specifici legge le giacenze, non il sotto scorta', () => {
    const hit = tryTonyQuickReplies({
      message: 'Che giacenza ho di Zolfo Bagnabile 80, Decis Evo e Urea 46%?',
      ctx,
    });
    expect(hit).not.toBeNull();
    expect(hit.id).toBe('query_giacenze_prodotti');
    expect(hit.text).toMatch(/Zolfo Bagnabile 80: 12 kg/);
    expect(hit.text).toMatch(/Decis Evo: 3,5 L/);
    expect(hit.text).toMatch(/Urea 46%: 40 kg/);
    expect(hit.text).not.toMatch(/sotto scorta/i);
  });

  it('un solo prodotto nominato', () => {
    const hit = tryTonyQuickReplies({
      message: 'Che giacenza ho di Decis Evo?',
      ctx,
    });
    expect(hit.id).toBe('query_giacenze_prodotti');
    expect(hit.text).toBe('Decis Evo: 3,5 L.');
  });

  it('segnala il prodotto chiesto che non è in magazzino', () => {
    const hit = tryTonyQuickReplies({
      message: 'Che giacenza ho di Zolfo Bagnabile 80 e Folpan Gold?',
      ctx,
    });
    expect(hit.id).toBe('query_giacenze_prodotti');
    expect(hit.text).toMatch(/Zolfo Bagnabile 80: 12 kg/);
    expect(hit.text).toMatch(/Folpan Gold non è in magazzino/);
  });

  it('Quali sono le giacenze di KARATE, DECIS, UREA e GASOLIO riporta tutti e 4', () => {
    const prodottiKarate = [
      { id: 'k1', nome: 'KARATE', giacenza: 4, unitaMisura: 'L', attivo: true },
      { id: 'd1', nome: 'DECIS', giacenza: 2, unitaMisura: 'L', attivo: true },
      { id: 'u1', nome: 'UREA', giacenza: 40, unitaMisura: 'kg', attivo: true },
      { id: 'g1', nome: 'GASOLIO', giacenza: 120, unitaMisura: 'L', attivo: true },
    ];
    const message = 'Quali sono le giacenze di KARATE, DECIS, UREA e GASOLIO?';
    expect(estraiCandidatiProdottiDaDomanda(message).map((s) => s.toUpperCase())).toEqual([
      'KARATE',
      'DECIS',
      'UREA',
      'GASOLIO',
    ]);
    const text = formatGiacenzeProdottiReply(message, prodottiKarate, { prodotti: prodottiKarate });
    expect(text).toMatch(/KARATE: 4 L/);
    expect(text).toMatch(/DECIS: 2 L/);
    expect(text).toMatch(/UREA: 40 kg/);
    expect(text).toMatch(/GASOLIO: 120 L/);
  });

  it('giacenze generali elencano i prodotti', () => {
    const hit = tryTonyQuickReplies({
      message: 'Che giacenze ho in magazzino?',
      ctx,
    });
    expect(hit.id).toBe('query_giacenze_prodotti');
    expect(hit.text).toMatch(/Giacenze in magazzino/);
    expect(hit.text).toMatch(/Urea 46%: 40 kg/);
  });

  it('sotto scorta resta separato', () => {
    const hit = tryTonyQuickReplies({
      message: 'Quali prodotti sono sotto scorta?',
      ctx,
    });
    expect(hit.id).toBe('query_scorte');
    expect(hit.text).toMatch(/Nessun prodotto sotto scorta/);
  });

  it('nomi corti Rame e Zolfo trovano le varianti in anagrafica, senza residui di frase', () => {
    const ctxMp = {
      azienda: {
        summarySottoScorta: 'Nessun prodotto sotto scorta tra quelli con soglia minima impostata (giacenza inferiore alla soglia).',
        prodottiSottoScorta: [],
        prodotti: [
          { id: 'r1', nome: 'Rame ossicloruro 50', giacenza: 44.52, unitaMisura: 'kg', attivo: true },
          { id: 'z1', nome: 'Zolfo bagnabile 80', giacenza: 71.42, unitaMisura: 'kg', attivo: true },
        ],
      },
      moduli_attivi: ['magazzino', 'tony'],
      dashboard: { moduli_attivi: ['magazzino', 'tony'] },
    };
    const hit = tryTonyQuickReplies({
      message: 'Quanti chili di Rame e Zolfo mi restano in magazzino?',
      ctx: ctxMp,
    });
    expect(hit).not.toBeNull();
    expect(hit.id).toBe('query_giacenze_prodotti');
    expect(hit.text).toMatch(/Rame ossicloruro 50: 44,52 kg/);
    expect(hit.text).toMatch(/Zolfo bagnabile 80: 71,42 kg/);
    expect(hit.text).not.toMatch(/non è in magazzino/i);
    expect(hit.text).not.toMatch(/mi restano/i);
  });

  it('un prodotto presente e uno assente: mancanti solo il nome pulito', () => {
    const ctxMp = {
      azienda: {
        prodotti: [
          { id: 'r1', nome: 'Rame ossicloruro 50', giacenza: 44.52, unitaMisura: 'kg', attivo: true },
        ],
      },
      moduli_attivi: ['magazzino', 'tony'],
      dashboard: { moduli_attivi: ['magazzino', 'tony'] },
    };
    const hit = tryTonyQuickReplies({
      message: 'Quanti chili di Rame e Zolfo mi restano in magazzino?',
      ctx: ctxMp,
    });
    expect(hit.id).toBe('query_giacenze_prodotti');
    expect(hit.text).toMatch(/Rame ossicloruro 50: 44,52 kg/);
    expect(hit.text).toMatch(/Zolfo non è in magazzino/);
    expect(hit.text).not.toMatch(/Zolfo mi restano/i);
    expect(hit.text).not.toMatch(/in magazzino non è in magazzino/i);
  });

  it('domanda con tre prodotti riporta tutte le giacenze', () => {
    const ctxMp = {
      azienda: {
        prodotti: [
          { id: 'r1', nome: 'Rame ossicloruro 50', giacenza: 44.52, unitaMisura: 'kg', attivo: true },
          { id: 'z1', nome: 'Zolfo bagnabile 80', giacenza: 71.42, unitaMisura: 'kg', attivo: true },
          { id: 'u1', nome: 'Urea 46%', giacenza: 40, unitaMisura: 'kg', attivo: true },
        ],
      },
      moduli_attivi: ['magazzino', 'tony'],
      dashboard: { moduli_attivi: ['magazzino', 'tony'] },
    };
    const hit = tryTonyQuickReplies({
      message: 'Quanti chili di Rame, Zolfo e Urea mi restano in magazzino?',
      ctx: ctxMp,
    });
    expect(hit.id).toBe('query_giacenze_prodotti');
    expect(hit.text).toMatch(/Rame ossicloruro 50: 44,52 kg/);
    expect(hit.text).toMatch(/Zolfo bagnabile 80: 71,42 kg/);
    expect(hit.text).toMatch(/Urea 46%: 40 kg/);
  });

  it('domanda mista giacenze specifiche e sotto scorta riporta entrambi, senza meteo', async () => {
    const ctxMisto = {
      moduli_attivi: ['magazzino', 'tony'],
      dashboard: { moduli_attivi: ['magazzino', 'tony'] },
      azienda: {
        summarySottoScorta: 'Nessun prodotto sotto scorta tra quelli con soglia minima impostata (giacenza inferiore alla soglia).',
        prodottiSottoScorta: [],
        prodotti: [
          { id: 'g1', nome: 'Gasolio Agricolo', giacenza: 120, unitaMisura: 'L', attivo: true },
          { id: 'g2', nome: 'Rame Ossicloruro 50', giacenza: 8, unitaMisura: 'kg', attivo: true },
          { id: 'g3', nome: 'Movento 48 SC', giacenza: 2.5, unitaMisura: 'L', attivo: true },
        ],
        meteo: { disponibile: false, moduloMeteoAttivo: false },
      },
    };
    const message = 'Che giacenza ho per Gasolio Agricolo, Rame Ossicloruro 50 e Movento 48 SC, e quali sono le giacenze generali rispetto ai prodotti sotto scorta?';
    const multi = await tryTonyMultiBlockQuickReply({
      message,
      ctx: ctxMisto,
      meteoFns: {},
    });
    expect(multi).toBeNull();

    const hit = tryTonyQuickReplies({ message, ctx: ctxMisto });
    expect(hit).not.toBeNull();
    expect(hit.id).toBe('query_giacenze_prodotti');
    expect(hit.text).toMatch(/Gasolio Agricolo: 120 L/);
    expect(hit.text).toMatch(/Rame Ossicloruro 50: 8 kg/);
    expect(hit.text).toMatch(/Movento 48 SC: 2,5 L/);
    expect(hit.text).toMatch(/Nessun prodotto sotto scorta/);
    expect(hit.text).not.toMatch(/meteo/i);
    expect(hit.text).not.toMatch(/modulo Meteo/i);
  });
});

describe('riepilogo lavori e ore di oggi lato server', () => {
  const giorno = '2026-12-25';
  const lavori = [
    { id: 'l1', stato: 'in_corso', dataInizio: '2026-12-25' },
    { id: 'l2', stato: 'sospeso', dataInizio: '2026-12-25' },
    { id: 'l3', stato: 'completato', dataInizio: '2026-12-24', dataFine: '2026-12-25' },
    { id: 'l4', stato: 'annullato', dataInizio: '2026-12-25' },
    { id: 'l5', stato: 'assegnato', dataInizio: '2026-12-24' },
  ];
  const ore = [
    { data: '2026-12-25', oreNette: 4.5, stato: 'validate' },
    { data: '2026-12-25', oreNette: 3, stato: 'da_validare' },
    { data: '2026-12-25', oreNette: 8, stato: 'rifiutate' },
    { data: '2026-12-24', oreNette: 6, stato: 'validate' },
  ];

  it('conta lavori e ore validate / da validare, anche di sabato', () => {
    expect(contaLavoriGiorno(lavori, giorno)).toMatchObject({
      attivi: 1,
      sospesi: 1,
      sospesiSemplici: 1,
      completati: 1,
      totale: 3,
    });
    expect(sommaOreGiorno(ore, giorno)).toEqual({
      validate: 4.5,
      daValidare: 3,
      totale: 7.5,
    });

    const sabato = '2026-12-26';
    expect(contaLavoriGiorno([
      { stato: 'in_corso', dataInizio: sabato },
    ], sabato).totale).toBe(1);
    expect(sommaOreGiorno([
      { data: sabato, oreNette: 5, stato: 'validate' },
    ], sabato).validate).toBe(5);
  });

  it('accetta data esplicita di oggi e la parola validate', () => {
    expect(tonyWantsRiepilogoLavoriOreOggi('Quanti lavori e quante ore risultano oggi?', giorno)).toMatchObject({
      wantsLavori: true,
      wantsOre: true,
      wantsValidate: false,
      wantsDaValidare: false,
    });
    expect(tonyWantsRiepilogoLavoriOreOggi('Quante ore validate oggi?', giorno)).toMatchObject({
      wantsOre: true,
      wantsValidate: true,
    });
    expect(tonyWantsRiepilogoLavoriOreOggi('Quante ore risultano il 25/12/2026?', giorno)).toMatchObject({
      wantsOre: true,
    });
    expect(tonyWantsRiepilogoLavoriOreOggi('Quante ore risultano il 24/12/2026?', giorno)).toMatchObject({
      wantsOre: true,
      periodo: { tipo: 'giorno', from: '2026-12-24', to: '2026-12-24' },
    });
    expect(tonyWantsRiepilogoLavoriOreOggi('Quante ore questa settimana?', giorno)).toMatchObject({
      wantsOre: true,
      periodo: { tipo: 'settimana' },
    });
  });

  it('formatta validate e da validare e la quick reply usa il riepilogo', () => {
    const riepilogo = buildRiepilogoLavoriOreGiorno(lavori, ore, giorno);
    const parsed = tonyWantsRiepilogoLavoriOreOggi('Quanti lavori e quante ore risultano oggi?', giorno);
    expect(formatRiepilogoLavoriOreOggiReply(parsed, riepilogo)).toBe(
      'Oggi risultano 3 lavori (1 attivo, 1 sospeso e 1 completato) e 7,5 ore registrate (4,5 validate e 3 da validare).'
    );
    expect(formatRiepilogoLavoriOreOggiReply(
      tonyWantsRiepilogoLavoriOreOggi('Quante ore validate oggi?', giorno),
      riepilogo
    )).toBe('Oggi risultano 4,5 ore validate.');

    const hit = tryTonyQuickReplies({
      message: 'Quanti lavori e quante ore risultano oggi?',
      ctx: {
        azienda: { riepilogoLavoriOreGiorno: riepilogo },
        moduli_attivi: ['manodopera', 'tony'],
        dashboard: { moduli_attivi: ['manodopera', 'tony'] },
      },
    });
    expect(hit).not.toBeNull();
    expect(hit.id).toBe('query_lavori_ore_oggi');
    expect(hit.text).toMatch(/7,5 ore registrate/);
    expect(hit.text).toMatch(/4,5 validate/);
    expect(hit.text).toMatch(/3 da validare/);
  });

  it('oggiIsoRoma non salta il weekend', () => {
    const sabato = new Date('2026-12-26T10:00:00+01:00');
    const domenica = new Date('2026-12-27T18:00:00+01:00');
    expect(oggiIsoRoma(sabato)).toBe('2026-12-26');
    expect(oggiIsoRoma(domenica)).toBe('2026-12-27');
  });

  it('riporta ore validate e da validare insieme, distingue i sospesi e non perde quelli dei giorni precedenti', () => {
    const lavoriMisti = [
      { id: 'l1', nome: 'Potatura Casetti', stato: 'in_corso', dataInizio: '2026-12-25' },
      { id: 'l2', nome: 'Trinciatura Olmo', stato: 'sospeso', dataInizio: '2026-12-25' },
      { id: 'l3', nome: 'Raccolta Lago', stato: 'in_standby', dataInizio: '2026-12-25', standbyCausa: 'assenza_personale' },
      { id: 'l4', nome: 'Erpicatura Poggio', stato: 'sospeso_per_assenza', dataInizio: '2026-12-25' },
      { id: 'l5', nome: 'Concimazione Riva', stato: 'sospeso', dataInizio: '2026-12-22' },
      { id: 'l6', nome: 'Trattamento Vigna', stato: 'in_standby', dataInizio: '2026-12-20', standbyCausa: 'assenza_personale' },
      { id: 'l7', nome: 'Chiuso ieri', stato: 'completato', dataInizio: '2026-12-24', dataFine: '2026-12-25' },
    ];
    const oreMiste = [
      { data: '2026-12-25', oreNette: 4.5, stato: 'validate' },
      { data: '2026-12-25', oreNette: 3, stato: 'da_validare' },
    ];
    const conteggio = contaLavoriGiorno(lavoriMisti, giorno);
    expect(conteggio.attivi).toBe(1);
    expect(conteggio.sospesiPerAssenza).toBe(2);
    expect(conteggio.sospesiSemplici).toBe(1);
    expect(conteggio.sospesiAperti.totale).toBe(5);
    expect(conteggio.sospesiAperti.assenza).toBe(3);
    expect(conteggio.sospesiAperti.sospeso).toBe(2);

    const parsed = tonyWantsRiepilogoLavoriOreOggi(
      'Quanti lavori ci sono oggi 25 dicembre 2026 e quante ore risultano validate e da validare?',
      giorno
    );
    expect(parsed).toMatchObject({
      wantsLavori: true,
      wantsOre: true,
      wantsValidate: true,
      wantsDaValidare: true,
    });
    const reply = formatRiepilogoLavoriOreOggiReply(
      parsed,
      buildRiepilogoLavoriOreGiorno(lavoriMisti, oreMiste, giorno)
    );
    expect(reply).toMatch(/4,5 ore validate/);
    expect(reply).toMatch(/3 ore da validare/);
    expect(reply).toMatch(/sospeso per assenza/);
    expect(reply).toMatch(/sospes/);
    expect(reply).toMatch(/giorni precedenti/);
    expect(reply).not.toMatch(/3 attivi/);
  });
});

describe('elenco lavori sospesi per assenza e semplicemente sospesi', () => {
  const lavori = [
    { id: 'a1', nome: 'Potatura Nord', stato: 'in_standby', standbyCausa: 'assenza_personale', dataInizio: '2026-12-20' },
    { id: 'a2', nome: 'Raccolta Sud', stato: 'sospeso_per_assenza', dataInizio: '2026-12-24' },
    { id: 's1', nome: 'Trinciatura Est', stato: 'sospeso', dataInizio: '2026-12-21' },
    { id: 's2', nome: 'Erpicatura Ovest', stato: 'sospeso', dataInizio: '2026-12-25' },
    { id: 'r1', nome: 'Trattamento Collina', stato: 'sospeso', sospensioneCausa: 'maltempo', dataInizio: '2026-12-23' },
    { id: 'x1', nome: 'Lavoro attivo', stato: 'in_corso', dataInizio: '2026-12-25' },
  ];

  it('riconosce la domanda di elenco e non salta nessun lavoro', () => {
    const message = 'Quali lavori risultano sospesi per assenza e quali semplicemente sospesi?';
    expect(tonyWantsElencoLavoriSospesi(message)).toBe(true);
    const elenco = elencaLavoriSospesiAperti(lavori);
    expect(elenco.map((x) => x.nome).sort()).toEqual([
      'Erpicatura Ovest',
      'Potatura Nord',
      'Raccolta Sud',
      'Trattamento Collina',
      'Trinciatura Est',
    ]);
    const text = formatElencoLavoriSospesiReply(elenco, message);
    expect(text).toMatch(/Potatura Nord/);
    expect(text).toMatch(/Raccolta Sud/);
    expect(text).toMatch(/Trinciatura Est/);
    expect(text).toMatch(/Erpicatura Ovest/);
    expect(text).not.toMatch(/Lavoro attivo/);

    const hit = tryTonyQuickReplies({
      message,
      ctx: {
        azienda: { lavoriSospesiAperti: elenco },
        moduli_attivi: ['manodopera', 'tony'],
        dashboard: { moduli_attivi: ['manodopera', 'tony'] },
      },
    });
    expect(hit).not.toBeNull();
    expect(hit.id).toBe('query_lavori_sospesi');
    expect(hit.text).toMatch(/Potatura Nord/);
    expect(hit.text).toMatch(/Raccolta Sud/);
    expect(hit.text).toMatch(/Trinciatura Est/);
    expect(hit.text).toMatch(/Erpicatura Ovest/);
  });
});

describe('giacenze, sotto zero e formattazione', () => {
  const prodotti = [
    { id: 'g1', nome: 'Gasolio Agricolo', categoria: 'carburante', giacenza: -3.699999999999997, unitaMisura: 'L', scortaMinima: 0, attivo: true },
    { id: 'c1', nome: 'Urea 46%', categoria: 'fertilizzanti', giacenza: 2, unitaMisura: 'kg', scortaMinima: 10, attivo: true },
    { id: 'f1', nome: 'Decis Evo', categoria: 'fitofarmaci', giacenza: 3.5, unitaMisura: 'L', scortaMinima: 1, attivo: true },
    { id: 's1', nome: 'Semente grano', categoria: 'sementi', giacenza: 40, unitaMisura: 'kg', scortaMinima: 0, attivo: true },
  ];

  it('riconosce quanto + prodotto e le scorte negative, senza casi legati a un solo nome', () => {
    expect(isDomandaGiacenze('Quanto gasolio agricolo abbiamo in magazzino?', prodotti)).toBe(true);
    expect(isDomandaGiacenze('Quanti concimi ci sono?', prodotti)).toBe(true);
    expect(isDomandaGiacenze('Quanti fitofarmaci rimangono?', prodotti)).toBe(true);
    expect(isDomandaSottoScorta('Che prodotti abbiamo con scorta negativa o sotto scorta?')).toBe(true);
    expect(isDomandaSottoScorta('Ci sono giacenze negative o prodotti sotto zero?')).toBe(true);
    expect(isDomandaSottoScorta('Quali prodotti sono esauriti o a zero?')).toBe(true);
  });

  it('formatta i float IEEE-754 con virgola italiana', () => {
    expect(formatGiacenzaNumero(-3.699999999999997)).toBe('-3,7');
    expect(formatGiacenzaNumero(-0)).toBe('0');
    expect(formatGiacenzaNumero(3.5)).toBe('3,5');
    expect(formatGiacenzaNumero(12)).toBe('12');
  });

  it('include i prodotti sotto zero anche con scortaMinima 0 e li distingue dal sotto scorta', () => {
    const summary = buildSummarySottoScortaFromProdotti(prodotti);
    expect(summary.prodottiSottoScorta).toHaveLength(2);
    expect(summary.summarySottoScorta).toMatch(/sotto zero/);
    expect(summary.summarySottoScorta).toMatch(/Gasolio Agricolo/);
    expect(summary.summarySottoScorta).toMatch(/-3,7/);
    expect(summary.summarySottoScorta).toMatch(/sotto scorta/);
    expect(summary.summarySottoScorta).toMatch(/Urea 46%/);
    expect(summary.summarySottoScorta).not.toMatch(/-3\.699999/);

    const hitQ = tryTonyQuickReplies({
      message: 'Quanto gasolio agricolo abbiamo in magazzino?',
      ctx: {
        azienda: { prodotti, summarySottoScorta: summary.summarySottoScorta, prodottiSottoScorta: summary.prodottiSottoScorta },
        moduli_attivi: ['magazzino', 'tony'],
        dashboard: { moduli_attivi: ['magazzino', 'tony'] },
      },
    });
    expect(hitQ).not.toBeNull();
    expect(hitQ.id).toBe('query_giacenze_prodotti');
    expect(hitQ.text).toMatch(/Gasolio Agricolo: -3,7 L/);

    const hitS = tryTonyQuickReplies({
      message: 'Che prodotti abbiamo con scorta negativa o sotto scorta?',
      ctx: {
        azienda: { prodotti, summarySottoScorta: summary.summarySottoScorta, prodottiSottoScorta: summary.prodottiSottoScorta },
        moduli_attivi: ['magazzino', 'tony'],
        dashboard: { moduli_attivi: ['magazzino', 'tony'] },
      },
    });
    expect(hitS).not.toBeNull();
    expect(hitS.id).toBe('query_scorte');
    expect(hitS.text).toMatch(/sotto zero/);
    expect(hitS.text).toMatch(/-3,7/);
  });
});

describe('riepilogo ore Diario e periodo', () => {
  it('unisce le ore del Diario e salta quelle già coperte da oreOperai dello stesso lavoro', () => {
    const merged = unisciOreOperaiEAttivita(
      [{ lavoroId: 'l1', data: '2026-12-25', oreNette: 4, stato: 'validate' }],
      [
        { id: 'a1', lavoroId: 'l1', data: '2026-12-25', oreNette: 4 },
        { id: 'a2', lavoroId: 'l2', data: '2026-12-25', oreNette: 2.5 },
        { id: 'a3', data: '2026-12-25', oreNette: 1.5 },
      ]
    );
    expect(sommaOreGiorno(merged, '2026-12-25')).toEqual({
      validate: 8,
      daValidare: 0,
      totale: 8,
    });
  });

  it('aggrega la settimana e tiene distinti sospesi, sospesi per assenza e rinviati', () => {
    const lavori = [
      { id: 'l1', stato: 'in_corso', dataInizio: '2026-12-22' },
      { id: 'l2', stato: 'sospeso', dataInizio: '2026-12-23' },
      { id: 'l3', stato: 'sospeso_per_assenza', dataInizio: '2026-12-24' },
      { id: 'l4', stato: 'rinviato', dataInizio: '2026-12-25' },
      { id: 'l5', stato: 'completato', dataInizio: '2026-12-21', dataFine: '2026-12-26' },
    ];
    const ore = [
      { data: '2026-12-22', oreNette: 3, stato: 'validate' },
      { data: '2026-12-26', oreNette: 2, stato: 'da_validare' },
    ];
    const periodo = { tipo: 'settimana', from: '2026-12-21', to: '2026-12-27', prefisso: 'Questa settimana' };
    const riepilogo = buildRiepilogoLavoriOreGiorno(lavori, ore, periodo);
    expect(riepilogo.lavoriOggi.sospesiSemplici).toBe(1);
    expect(riepilogo.lavoriOggi.sospesiPerAssenza).toBe(1);
    expect(riepilogo.lavoriOggi.rinviati).toBe(1);
    const parsed = tonyWantsRiepilogoLavoriOreOggi('Quanti lavori e quante ore risultano questa settimana?', '2026-12-26');
    const text = formatRiepilogoLavoriOreOggiReply(parsed, riepilogo);
    expect(text).toMatch(/Questa settimana/);
    expect(text).toMatch(/sospeso/);
    expect(text).toMatch(/sospeso per assenza/);
    expect(text).toMatch(/rinviato/);
    expect(text).toMatch(/3 validate/);
    expect(text).toMatch(/2 da validare/);
  });

  it('con 0 ore esplicita comunque validate e da validare', () => {
    const riepilogo = buildRiepilogoLavoriOreGiorno(
      [{ stato: 'in_corso', dataInizio: '2026-12-25' }],
      [],
      '2026-12-25'
    );
    const parsed = tonyWantsRiepilogoLavoriOreOggi('Quanti lavori e quante ore risultano oggi?', '2026-12-25');
    expect(formatRiepilogoLavoriOreOggiReply(parsed, riepilogo)).toMatch(/0 ore registrate \(0 validate e 0 da validare\)/);
  });
});

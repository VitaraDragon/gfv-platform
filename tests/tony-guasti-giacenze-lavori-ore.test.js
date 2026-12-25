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
const {
  contaLavoriGiorno,
  sommaOreGiorno,
  buildRiepilogoLavoriOreGiorno,
  tonyWantsRiepilogoLavoriOreOggi,
  formatRiepilogoLavoriOreOggiReply,
  oggiIsoRoma,
} = require('../functions/tony-riepilogo-lavori-ore-giorno.js');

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
    expect(contaLavoriGiorno(lavori, giorno)).toEqual({
      attivi: 1,
      sospesi: 1,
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
    expect(tonyWantsRiepilogoLavoriOreOggi('Quanti lavori e quante ore risultano oggi?', giorno)).toEqual({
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
    expect(tonyWantsRiepilogoLavoriOreOggi('Quante ore risultano il 24/12/2026?', giorno)).toBe(null);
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
});

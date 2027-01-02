import { createRequire } from 'module';
import { describe, it, expect } from 'vitest';
import {
  tonyWantsDashboardLavoriOreOggi,
  parsePeriodoRiepilogoClient,
  unisciOreOperaiEAttivitaClient,
  sommaOreOggiDettaglio,
  tryDashboardLavoriOreOggiReply,
} from '../core/js/tony/tony-dashboard-lavori-ore-oggi.js';
import { aggiornaOpzioniDaGuasti, macchinaSelezionabile, suffissoMacchinaNonSelezionabile } from '../core/js/macchina-selezionabile.js';

const require = createRequire(import.meta.url);
const {
  tonyWantsRiepilogoLavoriOreOggi,
  parsePeriodoRiepilogo,
  unisciOreOperaiEAttivita,
  sommaOreGiorno,
  buildRiepilogoLavoriOreGiorno,
  formatRiepilogoLavoriOreOggiReply,
  applicaPeriodoRiepilogoAlContesto,
} = require('../functions/tony-riepilogo-lavori-ore-giorno.js');
const { tryTonyQuickReplies } = require('../functions/tony-quick-replies.js');

const OGGI = '2026-12-26';
const NOW = new Date(2026, 11, 26, 10, 0, 0);

describe('parser periodi client e server', () => {
  it('allinea settimana scorsa, mese scorso, ieri, altro ieri, ultimi 7 giorni e date singole', () => {
    const casi = [
      ['questa settimana', { tipo: 'settimana', from: '2026-12-21', to: '2026-12-27' }],
      ['settimana scorsa', { tipo: 'settimana_scorsa', from: '2026-12-14', to: '2026-12-20' }],
      ['settimana passata', { tipo: 'settimana_scorsa', from: '2026-12-14', to: '2026-12-20' }],
      ['questo mese', { tipo: 'mese', from: '2026-12-01', to: '2026-12-31' }],
      ['mese scorso', { tipo: 'mese_scorso', from: '2026-11-01', to: '2026-11-30' }],
      ['ieri', { tipo: 'ieri', from: '2026-12-25', to: '2026-12-25' }],
      ["l'altro ieri", { tipo: 'altro_ieri', from: '2026-12-24', to: '2026-12-24' }],
      ['ultimi 7 giorni', { tipo: 'ultimi', from: '2026-12-20', to: '2026-12-26' }],
      ['25/12', { tipo: 'giorno', from: '2026-12-25', to: '2026-12-25' }],
      ['25 dicembre', { tipo: 'giorno', from: '2026-12-25', to: '2026-12-25' }],
      ['2026-12-25', { tipo: 'giorno', from: '2026-12-25', to: '2026-12-25' }],
      ['venerdi scorso', { tipo: 'giorno', from: '2026-12-25', to: '2026-12-25' }],
      ["dell'altro ieri", { tipo: 'altro_ieri', from: '2026-12-24', to: '2026-12-24' }],
      ["all'altro ieri", { tipo: 'altro_ieri', from: '2026-12-24', to: '2026-12-24' }],
      ["ieri l'altro", { tipo: 'altro_ieri', from: '2026-12-24', to: '2026-12-24' }],
      ['avantieri', { tipo: 'altro_ieri', from: '2026-12-24', to: '2026-12-24' }],
      ['dal 24/12 al 25/12', { tipo: 'intervallo', from: '2026-12-24', to: '2026-12-25' }],
      ['dal 20 dicembre al 25 dicembre', { tipo: 'intervallo', from: '2026-12-20', to: '2026-12-25' }],
      ['dal 20 dicembre 2026 al 25 dicembre 2026', { tipo: 'intervallo', from: '2026-12-20', to: '2026-12-25' }],
      ['tra il 20 dicembre e il 25 dicembre', { tipo: 'intervallo', from: '2026-12-20', to: '2026-12-25' }],
    ];
    casi.forEach(([frase, atteso]) => {
      expect(parsePeriodoRiepilogoClient(frase, OGGI)).toMatchObject(atteso);
      expect(parsePeriodoRiepilogo(frase, OGGI)).toMatchObject(atteso);
    });
  });
});

describe('formulazioni naturali su lavori e ore', () => {
  it('riconosce dimmi, riepilogo e resoconto su tutti i periodi', () => {
    const frasi = [
      'Dimmi i lavori e le ore di questa settimana',
      'Riepilogo ore e lavori del mese scorso',
      'Dammi i lavori e le ore della settimana scorsa',
      'Mostrami i lavori e le ore di ieri',
      'Fammi sapere i lavori e le ore del 25/12',
      'Totale lavori e ore degli ultimi 7 giorni',
      'Resoconto lavori e ore del 25 dicembre',
    ];
    frasi.forEach((frase) => {
      expect(tonyWantsDashboardLavoriOreOggi(frase, NOW)).toMatchObject({
        wantsLavori: true,
        wantsOre: true,
      });
      expect(tonyWantsRiepilogoLavoriOreOggi(frase, OGGI)).toMatchObject({
        wantsLavori: true,
        wantsOre: true,
      });
    });
    expect(tonyWantsDashboardLavoriOreOggi('Dimmi i lavori e le ore di questa settimana', NOW).periodo).toMatchObject({
      tipo: 'settimana',
      from: '2026-12-21',
      to: '2026-12-27',
    });
    expect(tonyWantsRiepilogoLavoriOreOggi('Riepilogo ore e lavori del mese scorso', OGGI).periodo).toMatchObject({
      tipo: 'mese_scorso',
      from: '2026-11-01',
      to: '2026-11-30',
    });
  });

  it('tiene le esclusioni su scrittura, elenco e riassunto dashboard', () => {
    expect(tonyWantsDashboardLavoriOreOggi('Segna 4 ore questa settimana', NOW)).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Quali lavori ci sono questa settimana?', NOW)).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Fammi un riassunto', NOW)).toBe(null);
    expect(tonyWantsRiepilogoLavoriOreOggi('Segna 4 ore questa settimana', OGGI)).toBe(null);
    expect(tonyWantsRiepilogoLavoriOreOggi('Quali lavori ci sono questa settimana?', OGGI)).toBe(null);
  });

  it('accetta formulazioni dirette senza quanti o dimmi', () => {
    const frasi = [
      'ore degli ultimi 7 giorni',
      'ore di ieri',
      'ore di questa settimana',
      'ore del 25 dicembre',
      'lavori di ieri',
      'lavori e ore di venerdì',
      'riepilogo ore settimana scorsa',
    ];
    frasi.forEach((frase) => {
      expect(tonyWantsDashboardLavoriOreOggi(frase, NOW)).not.toBe(null);
      expect(tonyWantsRiepilogoLavoriOreOggi(frase, OGGI)).not.toBe(null);
    });
    expect(tonyWantsDashboardLavoriOreOggi('ore di ieri', NOW)).toMatchObject({ wantsOre: true, periodo: { tipo: 'ieri' } });
    expect(tonyWantsRiepilogoLavoriOreOggi('lavori di ieri', OGGI)).toMatchObject({ wantsLavori: true, periodo: { tipo: 'ieri' } });
  });

  it('non intercetta meteo, magazzino, guasti o inserimento ore', () => {
    expect(tonyWantsDashboardLavoriOreOggi('Che tempo fa ieri?', NOW)).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('ore di pioggia ieri', NOW)).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('giacenze di ieri', NOW)).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('guasti aperti di ieri', NOW)).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Segna le ore di ieri', NOW)).toBe(null);
    expect(tonyWantsRiepilogoLavoriOreOggi('Che tempo fa ieri?', OGGI)).toBe(null);
    expect(tonyWantsRiepilogoLavoriOreOggi('ore di pioggia ieri', OGGI)).toBe(null);
    expect(tonyWantsRiepilogoLavoriOreOggi('giacenze di ieri', OGGI)).toBe(null);
    expect(tonyWantsRiepilogoLavoriOreOggi('guasti aperti di ieri', OGGI)).toBe(null);
    expect(tonyWantsRiepilogoLavoriOreOggi('Segna le ore di ieri', OGGI)).toBe(null);
  });
});

describe('ore Diario e oreOperai su giorni diversi', () => {
  const oreOperai = [
    { lavoroId: 'l1', data: '2026-12-26', oreNette: 2, stato: 'da_validare' },
  ];
  const diario = [
    { lavoroId: 'l1', data: '2026-12-25', oreNette: 4.5, stato: 'validate' },
    { lavoroId: 'l1', data: '2026-12-26', oreNette: 2 },
    { lavoroId: 'l2', data: '2026-12-25', oreNette: 3 },
  ];

  it('deduplica per lavoro e giorno, e il 26/12 tiene le ore del 25/12', () => {
    const mergedClient = unisciOreOperaiEAttivitaClient(oreOperai, diario);
    const mergedServer = unisciOreOperaiEAttivita(oreOperai, diario);
    const periodo = { tipo: 'settimana', from: '2026-12-21', to: '2026-12-27' };
    expect(sommaOreOggiDettaglio(mergedClient, OGGI, periodo)).toEqual({
      validate: 7.5,
      daValidare: 2,
      totale: 9.5,
    });
    expect(sommaOreGiorno(mergedServer, OGGI, periodo)).toEqual({
      validate: 7.5,
      daValidare: 2,
      totale: 9.5,
    });
  });

  it('la risposta locale della settimana include le ore del 25/12 anche il 26/12', async () => {
    const reply = await tryDashboardLavoriOreOggiReply('Dimmi i lavori e le ore di questa settimana', {
      tenantId: 't1',
      now: NOW,
      leggiLavori: async () => ([
        { stato: 'in_corso', dataInizio: '2026-12-25' },
        { stato: 'completato', dataInizio: '2026-12-26', dataFine: '2026-12-26' },
      ]),
      leggiRigheOre: async () => unisciOreOperaiEAttivitaClient(oreOperai, diario),
    });
    expect(reply.handled).toBe(true);
    expect(reply.text).toMatch(/Questa settimana/);
    expect(reply.text).toMatch(/7,5 validate/);
    expect(reply.text).toMatch(/2 da validare/);
  });
});

describe('quick reply senza falso fallback alle ore di oggi', () => {
  const fonte = {
    lavori: [
      { id: 'l1', stato: 'in_corso', dataInizio: '2026-12-25' },
    ],
    oreRighe: [
      { lavoroId: 'l1', data: '2026-12-25', oreNette: 6, stato: 'validate' },
      { lavoroId: 'l1', data: '2026-12-26', oreNette: 1, stato: 'da_validare' },
    ],
  };
  const oggiRiepilogo = buildRiepilogoLavoriOreGiorno(fonte.lavori, fonte.oreRighe, OGGI);

  it('ricalcola il periodo dalla fonte anche con formulazione naturale', () => {
    const hit = tryTonyQuickReplies({
      message: 'Dimmi i lavori e le ore di questa settimana',
      ctx: {
        azienda: {
          riepilogoLavoriOreGiorno: oggiRiepilogo,
          riepilogoLavoriOreFonte: fonte,
        },
        moduli_attivi: ['manodopera', 'tony'],
        dashboard: { moduli_attivi: ['manodopera', 'tony'] },
      },
    });
    expect(hit).not.toBeNull();
    expect(hit.id).toBe('query_lavori_ore_oggi');
    expect(hit.text).toMatch(/Questa settimana/);
    expect(hit.text).toMatch(/6 validate/);
    expect(hit.text).toMatch(/1 da validare/);
    expect(hit.text).not.toMatch(/^Oggi /);
  });

  it('se manca la fonte per un periodo diverso da oggi non usa le ore di oggi', () => {
    const hit = tryTonyQuickReplies({
      message: 'Dimmi i lavori e le ore di questa settimana',
      ctx: {
        azienda: {
          riepilogoLavoriOreGiorno: oggiRiepilogo,
        },
        moduli_attivi: ['manodopera', 'tony'],
        dashboard: { moduli_attivi: ['manodopera', 'tony'] },
      },
    });
    expect(hit).toBeNull();

    const allineato = applicaPeriodoRiepilogoAlContesto({
      riepilogoLavoriOreGiorno: oggiRiepilogo,
    }, 'Dimmi i lavori e le ore di questa settimana');
    expect(allineato.riepilogoLavoriOreGiorno).toBe(null);
  });

  it('con la fonte allinea il contesto LLM al periodo chiesto', () => {
    const allineato = applicaPeriodoRiepilogoAlContesto({
      riepilogoLavoriOreGiorno: oggiRiepilogo,
      riepilogoLavoriOreFonte: fonte,
    }, 'Riepilogo ore e lavori del mese scorso');
    expect(allineato.riepilogoLavoriOreGiorno.periodo).toMatchObject({
      tipo: 'mese_scorso',
      from: '2026-11-01',
      to: '2026-11-30',
    });
    const parsed = tonyWantsRiepilogoLavoriOreOggi('Quante ore ieri?', OGGI);
    const testo = formatRiepilogoLavoriOreOggiReply(
      parsed,
      buildRiepilogoLavoriOreGiorno(fonte.lavori, fonte.oreRighe, parsed.periodo)
    );
    expect(testo).toMatch(/Ieri/);
    expect(testo).toMatch(/6 ore/);
  });
});

describe('singoli giorni e periodi: numeri ed etichette distinti', () => {
  const lavori = [
    { id: 'l22', stato: 'sospeso', dataInizio: '2026-12-22' },
    { id: 'l24', stato: 'in_corso', dataInizio: '2026-12-24' },
    { id: 'l25a', stato: 'in_corso', dataInizio: '2026-12-25' },
    { id: 'l25b', stato: 'completato', dataInizio: '2026-12-25', dataFine: '2026-12-25' },
    { id: 'l26', stato: 'in_corso', dataInizio: '2026-12-26' },
  ];
  const oreOperai = [
    { lavoroId: 'l24', data: '2026-12-24', oreNette: 3, stato: 'validate' },
    { lavoroId: 'l25a', data: '2026-12-25', oreNette: 2, stato: 'da_validare' },
  ];
  const diario = [
    { lavoroId: 'l25b', data: '2026-12-25', oreNette: 4.5 },
  ];
  const oreClient = unisciOreOperaiEAttivitaClient(oreOperai, diario);
  const oreServer = unisciOreOperaiEAttivita(oreOperai, diario);
  const fonte = { lavori, oreRighe: oreServer };
  const oggiRiepilogo = buildRiepilogoLavoriOreGiorno(lavori, oreServer, OGGI);

  const casi = [
    { frase: 'oggi', prefisso: 'Oggi', lavori: '1 lavoro', ore: '0 ore', vietatoOggi: false },
    { frase: 'ieri', prefisso: 'Ieri', lavori: '2 lavori', ore: '6,5 ore', validate: '4,5 validate', daValidare: '2 da validare', vietatoOggi: true },
    { frase: 'dimmi i lavori e le ore di ieri', prefisso: 'Ieri', lavori: '2 lavori', ore: '6,5 ore', vietatoOggi: true },
    { frase: "l'altro ieri", prefisso: "L'altro ieri", lavori: '1 lavoro', ore: '3 ore', vietatoOggi: true },
    { frase: "dell'altro ieri", prefisso: "L'altro ieri", lavori: '1 lavoro', ore: '3 ore', vietatoOggi: true },
    { frase: "ieri l'altro", prefisso: "L'altro ieri", lavori: '1 lavoro', ore: '3 ore', vietatoOggi: true },
    { frase: 'avantieri', prefisso: "L'altro ieri", lavori: '1 lavoro', ore: '3 ore', vietatoOggi: true },
    { frase: '25/12', prefisso: 'Ieri', lavori: '2 lavori', ore: '6,5 ore', vietatoOggi: true },
    { frase: '25 dicembre', prefisso: 'Ieri', lavori: '2 lavori', ore: '6,5 ore', vietatoOggi: true },
    { frase: '2026-12-25', prefisso: 'Ieri', lavori: '2 lavori', ore: '6,5 ore', vietatoOggi: true },
    { frase: 'venerdì', prefisso: 'Ieri', lavori: '2 lavori', ore: '6,5 ore', vietatoOggi: true },
    { frase: 'lunedì scorso', prefisso: 'Il 21/12/2026', lavori: '0 lavori', ore: '0 ore', vietatoOggi: true },
    { frase: 'questa settimana', prefisso: 'Questa settimana', lavori: '5 lavori', ore: '9,5 ore', vietatoOggi: true },
    { frase: 'settimana scorsa', prefisso: 'La settimana scorsa', lavori: '0 lavori', ore: '0 ore', vietatoOggi: true },
    { frase: 'questo mese', prefisso: 'Questo mese', lavori: '5 lavori', ore: '9,5 ore', vietatoOggi: true },
    { frase: 'mese scorso', prefisso: 'Il mese scorso', lavori: '0 lavori', ore: '0 ore', vietatoOggi: true },
    { frase: 'ultimi 7 giorni', prefisso: 'Negli ultimi 7 giorni', lavori: '5 lavori', ore: '9,5 ore', vietatoOggi: true },
    { frase: 'ore degli ultimi 7 giorni', prefisso: 'Negli ultimi 7 giorni', ore: '9,5 ore', soloOre: true, vietatoOggi: true },
    { frase: 'dal 24/12 al 25/12', prefisso: 'Nel periodo', lavori: '3 lavori', ore: '9,5 ore', vietatoOggi: true },
    { frase: 'dal 20 dicembre al 25 dicembre', prefisso: 'Nel periodo', lavori: '4 lavori', ore: '9,5 ore', vietatoOggi: true },
  ];

  function domanda(caso) {
    if (caso.soloOre) return caso.frase;
    if (/lavori e ore/i.test(caso.frase)) return caso.frase;
    if (/^(dal|tra)\b/i.test(caso.frase)) return 'lavori e ore ' + caso.frase;
    return 'lavori e ore di ' + caso.frase;
  }

  function assertRisposta(text, caso) {
    expect(text).toBeTruthy();
    expect(text).toMatch(new RegExp('^' + caso.prefisso.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    if (caso.vietatoOggi) expect(text).not.toMatch(/^Oggi\b/);
    if (caso.lavori === '0 lavori') expect(text).toMatch(/non risultano lavori|0 lavori/);
    else if (caso.lavori) expect(text).toMatch(caso.lavori);
    if (caso.ore) expect(text).toMatch(caso.ore);
    if (caso.validate) expect(text).toMatch(caso.validate);
    if (caso.daValidare) expect(text).toMatch(caso.daValidare);
    if (caso.prefisso !== 'Oggi' && caso.ore !== '0 ore') {
      expect(text).not.toMatch(/0 ore registrate/);
    }
  }

  it('il client filtra ieri e gli altri giorni singoli sui numeri di quel giorno', async () => {
    for (const caso of casi) {
      const reply = await tryDashboardLavoriOreOggiReply(domanda(caso), {
        tenantId: 't1',
        now: NOW,
        leggiLavori: async () => lavori,
        leggiRigheOre: async () => oreClient,
      });
      expect(reply.handled).toBe(true);
      assertRisposta(reply.text, caso);
    }
  });

  it('il server, dopo applicaPeriodoRiepilogoAlContesto, non slitta la data e non etichetta Oggi un giorno passato', () => {
    expect(oggiRiepilogo.giorno).toBe(OGGI);
    for (const caso of casi) {
      const message = domanda(caso);
      const azienda = applicaPeriodoRiepilogoAlContesto({
        riepilogoLavoriOreGiorno: oggiRiepilogo,
        riepilogoLavoriOreFonte: fonte,
      }, message);
      if (caso.prefisso !== 'Oggi') {
        expect(azienda.riepilogoLavoriOreGiorno.giorno).toBe(OGGI);
      }
      const hit = tryTonyQuickReplies({
        message,
        ctx: {
          azienda,
          moduli_attivi: ['manodopera', 'tony'],
          dashboard: { moduli_attivi: ['manodopera', 'tony'] },
        },
      });
      expect(hit).not.toBeNull();
      expect(hit.id).toBe('query_lavori_ore_oggi');
      assertRisposta(hit.text, caso);
    }
  });
});

describe('segnalazione guasti: mezzo gia in guasto da un altro utente', () => {
  it('blocca trattore e attrezzo con haGuastoAperto e stato disponibile', () => {
    const trattore = { id: 't1', nome: 'Same Dorado 90', stato: 'disponibile', tipoMacchina: 'trattore', haGuastoAperto: true };
    const attrezzo = { id: 'a1', nome: 'Trincia 2m', stato: 'disponibile', tipoMacchina: 'attrezzo', haGuastoAperto: true };
    expect(macchinaSelezionabile(trattore, { contesto: 'nuovo-guasto' }).ok).toBe(false);
    expect(macchinaSelezionabile(attrezzo, { contesto: 'nuovo-guasto' }).ok).toBe(false);
    expect(suffissoMacchinaNonSelezionabile(macchinaSelezionabile(trattore, { contesto: 'nuovo-guasto' }))).toBe(' (già in guasto)');
    expect(suffissoMacchinaNonSelezionabile(macchinaSelezionabile(attrezzo, { contesto: 'nuovo-guasto' }))).toBe(' (già in guasto)');
  });

  it('aggiornaOpzioniDaGuasti rivaluta anche le opzioni non ancora marcate', () => {
    const opzioni = [
      {
        value: 't1',
        disabled: false,
        textContent: '🚜 Same Dorado 90',
        dataset: { etichettaBase: '🚜 Same Dorado 90', suffisso: '', giaGuasto: '' },
      },
      {
        value: 'a1',
        disabled: false,
        textContent: '⚙️ Trincia 2m',
        dataset: { etichettaBase: '⚙️ Trincia 2m', suffisso: '', giaGuasto: '' },
      },
    ];
    const out = aggiornaOpzioniDaGuasti(
      opzioni,
      [
        { stato: 'in-attesa', componenteGuasto: 'trattore', macchinaId: 't1', segnalatoDa: 'altro-utente' },
        { stato: 'in-attesa', componenteGuasto: 'attrezzo', attrezzoId: 'a1', segnalatoDa: 'altro-utente' },
      ],
      {
        t1: { id: 't1', nome: 'Same Dorado 90', stato: 'disponibile', tipoMacchina: 'trattore' },
        a1: { id: 'a1', nome: 'Trincia 2m', stato: 'disponibile', tipoMacchina: 'attrezzo' },
      }
    );
    expect(out[0].disabled).toBe(true);
    expect(out[0].suffisso).toBe(' (già in guasto)');
    expect(out[1].disabled).toBe(true);
    expect(out[1].suffisso).toBe(' (già in guasto)');
  });
});

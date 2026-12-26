import { createRequire } from 'module';
import { describe, it, expect } from 'vitest';
import {
  parsePeriodiRiepilogoClient,
  parsePeriodoRiepilogoClient,
  tryDashboardLavoriOreOggiReply,
  unisciOreOperaiEAttivitaClient,
} from '../core/js/tony/tony-dashboard-lavori-ore-oggi.js';
import { buildGuastiApertiBriefingFromGuasti, buildScadenzeUrgentiBriefingFromMacchine } from '../core/js/dashboard-tony-briefing-text.js';
import { fraseConteggio as fraseConteggioClient } from '../shared/js/plurale-it.js';

const require = createRequire(import.meta.url);
const {
  parsePeriodiRiepilogo,
  parsePeriodoRiepilogo,
  tonyWantsRiepilogoLavoriOreOggi,
  applicaPeriodoRiepilogoAlContesto,
  buildRiepilogoLavoriOreGiorno,
  unisciOreOperaiEAttivita,
} = require('../functions/tony-riepilogo-lavori-ore-giorno.js');
const {
  selezionaGuastiAperti,
  arricchisciGuastiAperti,
  formatGuastiAperti,
  risolviMezzoGuasto,
} = require('../functions/tony-guasti-context.js');
const { tryTonyQuickReplies } = require('../functions/tony-quick-replies.js');
const { fraseConteggio } = require('../functions/plurale-it.js');

const OGGI = '2026-12-26';
const NOW = new Date(2026, 11, 26, 10, 0, 0);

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

const macchine = [
  { id: 'tr1', nome: 'Fiat 880', tipoMacchina: 'trattore' },
  { id: 'at-nobili', nome: 'Atomizzatore Nobili 800 L', tipoMacchina: 'attrezzo' },
  { id: 'at-pellenc', nome: 'Vendemmiatrice Pellenc', tipoMacchina: 'attrezzo' },
];

const guastiAperti = [
  { id: 'g-kiwi', stato: 'in-attesa', tipoGuasto: 'generico', tipoProblema: 'Frana', ubicazione: 'Frutteto Est Kiwi', gravita: 'non-grave' },
  { id: 'g-zucchine', stato: 'aperto', tipoGuasto: 'generico', tipoProblema: 'Allagamento', ubicazione: 'Orto Nord Zucchine', gravita: 'grave' },
  { id: 'g-nobili', stato: 'in-attesa', tipoGuasto: 'macchina', componenteGuasto: 'attrezzo', attrezzoId: 'at-nobili', gravita: 'non-grave' },
  { id: 'g-pellenc', stato: 'in-attesa', tipoGuasto: 'macchina', componenteGuasto: 'attrezzo', attrezzoId: 'at-pellenc', gravita: 'non-grave' },
  { id: 'g-tr', stato: 'in-attesa', tipoGuasto: 'macchina', componenteGuasto: 'trattore', macchinaId: 'tr1', gravita: 'grave' },
];

describe('Tony multi-periodo client e server', () => {
  it('estrae ieri e l\'altro ieri come due giorni distinti', () => {
    const client = parsePeriodiRiepilogoClient('lavori e ore di ieri e l\'altro ieri', OGGI);
    const server = parsePeriodiRiepilogo('lavori e ore di ieri e l\'altro ieri', OGGI);
    expect(client).toHaveLength(2);
    expect(server).toHaveLength(2);
    expect(client[0]).toMatchObject({ tipo: 'ieri', from: '2026-12-25', to: '2026-12-25' });
    expect(client[1]).toMatchObject({ tipo: 'altro_ieri', from: '2026-12-24', to: '2026-12-24' });
    expect(server[0]).toMatchObject({ tipo: 'ieri', from: '2026-12-25', to: '2026-12-25' });
    expect(server[1]).toMatchObject({ tipo: 'altro_ieri', from: '2026-12-24', to: '2026-12-24' });
  });

  it('estrae questa settimana e settimana scorsa', () => {
    const frase = 'lavori e ore di questa settimana e settimana scorsa';
    expect(parsePeriodiRiepilogoClient(frase, OGGI).map((p) => p.tipo)).toEqual(['settimana', 'settimana_scorsa']);
    expect(parsePeriodiRiepilogo(frase, OGGI).map((p) => p.tipo)).toEqual(['settimana', 'settimana_scorsa']);
  });

  it('estrae ultimi 7 giorni e questo mese', () => {
    const frase = 'lavori e ore degli ultimi 7 giorni e questo mese';
    expect(parsePeriodiRiepilogoClient(frase, OGGI).map((p) => p.tipo)).toEqual(['ultimi', 'mese']);
    expect(parsePeriodiRiepilogo(frase, OGGI).map((p) => p.tipo)).toEqual(['ultimi', 'mese']);
  });

  it('non spezza un intervallo né l\'altro ieri in due periodi falsi', () => {
    expect(parsePeriodiRiepilogoClient('dal 20 dicembre al 25 dicembre', OGGI)).toHaveLength(1);
    expect(parsePeriodiRiepilogo('dal 20 dicembre al 25 dicembre', OGGI)).toHaveLength(1);
    expect(parsePeriodoRiepilogoClient('dal 20 dicembre al 25 dicembre', OGGI)).toMatchObject({
      tipo: 'intervallo',
      from: '2026-12-20',
      to: '2026-12-25',
    });
    expect(parsePeriodoRiepilogo('dal 20 dicembre al 25 dicembre', OGGI)).toMatchObject({
      tipo: 'intervallo',
      from: '2026-12-20',
      to: '2026-12-25',
    });
    expect(parsePeriodiRiepilogoClient('lavori e ore dell\'altro ieri', OGGI)).toHaveLength(1);
    expect(parsePeriodiRiepilogo('lavori e ore dell\'altro ieri', OGGI)).toHaveLength(1);
    expect(parsePeriodoRiepilogoClient('dell\'altro ieri', OGGI)).toMatchObject({ tipo: 'altro_ieri' });
    expect(parsePeriodoRiepilogo('dell\'altro ieri', OGGI)).toMatchObject({ tipo: 'altro_ieri' });
  });

  it('il client riporta entrambi i giorni con numeri ed etichette corretti', async () => {
    const reply = await tryDashboardLavoriOreOggiReply('Dimmi i lavori e le ore di ieri e l\'altro ieri', {
      tenantId: 't1',
      now: NOW,
      leggiLavori: async () => lavori,
      leggiRigheOre: async () => oreClient,
    });
    expect(reply.handled).toBe(true);
    expect(reply.text).toMatch(/Ieri/);
    expect(reply.text).toMatch(/L'altro ieri/);
    expect(reply.text).toMatch(/2 lavori/);
    expect(reply.text).toMatch(/6,5 ore/);
    expect(reply.text).toMatch(/1 lavoro/);
    expect(reply.text).toMatch(/3 ore/);
    expect(reply.text.indexOf('Ieri')).toBeLessThan(reply.text.indexOf("L'altro ieri"));
  });

  it('il client riporta settimana corrente e settimana scorsa', async () => {
    const reply = await tryDashboardLavoriOreOggiReply(
      'Dimmi i lavori e le ore di questa settimana e settimana scorsa',
      {
        tenantId: 't1',
        now: NOW,
        leggiLavori: async () => lavori,
        leggiRigheOre: async () => oreClient,
      }
    );
    expect(reply.handled).toBe(true);
    expect(reply.text).toMatch(/Questa settimana/);
    expect(reply.text).toMatch(/La settimana scorsa/);
  });

  it('il client riporta ultimi 7 giorni e questo mese', async () => {
    const reply = await tryDashboardLavoriOreOggiReply(
      'Dimmi i lavori e le ore degli ultimi 7 giorni e questo mese',
      {
        tenantId: 't1',
        now: NOW,
        leggiLavori: async () => lavori,
        leggiRigheOre: async () => oreClient,
      }
    );
    expect(reply.handled).toBe(true);
    expect(reply.text).toMatch(/Negli ultimi 7 giorni/);
    expect(reply.text).toMatch(/Questo mese/);
  });

  it('il server, dopo applicaPeriodoRiepilogoAlContesto, riporta entrambi i periodi e tiene giorno = oggi', () => {
    const casi = [
      {
        message: 'Dimmi i lavori e le ore di ieri e l\'altro ieri',
        etichette: [/Ieri/, /L'altro ieri/],
        numeri: [/2 lavori/, /6,5 ore/, /1 lavoro/, /3 ore/],
      },
      {
        message: 'Dimmi i lavori e le ore di questa settimana e settimana scorsa',
        etichette: [/Questa settimana/, /La settimana scorsa/],
        numeri: [],
      },
      {
        message: 'Dimmi i lavori e le ore degli ultimi 7 giorni e questo mese',
        etichette: [/Negli ultimi 7 giorni/, /Questo mese/],
        numeri: [],
      },
    ];
    casi.forEach((caso) => {
      const azienda = applicaPeriodoRiepilogoAlContesto({
        riepilogoLavoriOreGiorno: oggiRiepilogo,
        riepilogoLavoriOreFonte: fonte,
      }, caso.message);
      expect(azienda.riepilogoLavoriOreGiorno.giorno).toBe(OGGI);
      expect(azienda.riepiloghiLavoriOrePeriodi).toHaveLength(2);
      expect(tonyWantsRiepilogoLavoriOreOggi(caso.message, OGGI).periodi).toHaveLength(2);
      const hit = tryTonyQuickReplies({
        message: caso.message,
        ctx: {
          azienda,
          moduli_attivi: ['manodopera', 'tony'],
          dashboard: { moduli_attivi: ['manodopera', 'tony'] },
        },
      });
      expect(hit).not.toBeNull();
      expect(hit.id).toBe('query_lavori_ore_oggi');
      caso.etichette.forEach((re) => expect(hit.text).toMatch(re));
      caso.numeri.forEach((re) => expect(hit.text).toMatch(re));
    });
  });
});

describe('guasti macchine client e server', () => {
  it('esclude le segnalazioni generiche di terreno dai guasti macchine', () => {
    const apertiMacchine = selezionaGuastiAperti(guastiAperti);
    expect(apertiMacchine.map((g) => g.id)).toEqual(['g-nobili', 'g-pellenc', 'g-tr']);
    expect(selezionaGuastiAperti(guastiAperti, 'tutti')).toHaveLength(5);
    expect(selezionaGuastiAperti(guastiAperti, 'generici').map((g) => g.ubicazione)).toEqual([
      'Frutteto Est Kiwi',
      'Orto Nord Zucchine',
    ]);

    const briefing = buildGuastiApertiBriefingFromGuasti(guastiAperti, macchine);
    expect(briefing.count).toBe(3);
    expect(briefing.summaryGuasti).not.toMatch(/Frutteto Est Kiwi|Orto Nord Zucchine/);
    expect(briefing.summaryGuasti).toMatch(/Atomizzatore Nobili 800 L/);
    expect(briefing.summaryGuasti).toMatch(/Vendemmiatrice Pellenc/);
    expect(briefing.summaryGuasti).toMatch(/Fiat 880/);
  });

  it('risolve i nomi reali degli attrezzi e non stampa Macchina (non-grave)', () => {
    expect(risolviMezzoGuasto(guastiAperti[2], macchine).mezzoLabel).toBe('Atomizzatore Nobili 800 L');
    expect(risolviMezzoGuasto(guastiAperti[3], macchine).mezzoLabel).toBe('Vendemmiatrice Pellenc');

    const arricchiti = arricchisciGuastiAperti(guastiAperti, macchine);
    const testo = formatGuastiAperti(arricchiti, 'Quali guasti aperti ci sono sulle macchine?');
    expect(testo).toMatch(/Atomizzatore Nobili 800 L/);
    expect(testo).toMatch(/Vendemmiatrice Pellenc/);
    expect(testo).not.toMatch(/Macchina \(non-grave\)/);
    expect(testo).not.toMatch(/Frutteto Est Kiwi|Orto Nord Zucchine/);

    const briefing = buildGuastiApertiBriefingFromGuasti(guastiAperti, macchine);
    expect(briefing.summaryGuasti).not.toMatch(/Macchina \(non-grave\)/);
    expect(briefing.summaryGuasti).toMatch(/Atomizzatore Nobili 800 L \(non-grave\)/);
    expect(briefing.summaryGuasti).toMatch(/Vendemmiatrice Pellenc \(non-grave\)/);
  });

  it('elenca le segnalazioni generiche solo se chieste', () => {
    const arricchiti = arricchisciGuastiAperti(guastiAperti, macchine);
    const generiche = formatGuastiAperti(arricchiti, 'Quali segnalazioni generiche di terreno sono aperte?');
    expect(generiche).toMatch(/Frutteto Est Kiwi|Frana/);
    expect(generiche).toMatch(/Orto Nord Zucchine|Allagamento/);
    expect(generiche).not.toMatch(/Atomizzatore Nobili/);

    const tutte = formatGuastiAperti(arricchiti, 'Elenca tutte le segnalazioni aperte');
    expect(tutte).toMatch(/Atomizzatore Nobili 800 L/);
    expect(tutte).toMatch(/Frutteto Est Kiwi|Frana/);
  });
});

describe('plurali italiani', () => {
  it('usa il singolare con 1 e il plurale con 2', () => {
    expect(fraseConteggio(1, 'scadenza urgente sui mezzi', 'scadenze urgenti sui mezzi')).toBe('1 scadenza urgente sui mezzi');
    expect(fraseConteggio(2, 'scadenza urgente sui mezzi', 'scadenze urgenti sui mezzi')).toBe('2 scadenze urgenti sui mezzi');
    expect(fraseConteggio(1, 'affitto in scadenza', 'affitti in scadenza')).toBe('1 affitto in scadenza');
    expect(fraseConteggio(2, 'affitto in scadenza', 'affitti in scadenza')).toBe('2 affitti in scadenza');
    expect(fraseConteggio(1, 'mezzo con scadenze', 'mezzi con scadenze')).toBe('1 mezzo con scadenze');
    expect(fraseConteggio(2, 'mezzo con scadenze', 'mezzi con scadenze')).toBe('2 mezzi con scadenze');
    expect(fraseConteggio(1, 'lavoro', 'lavori')).toBe('1 lavoro');
    expect(fraseConteggio(2, 'lavoro', 'lavori')).toBe('2 lavori');
    expect(fraseConteggioClient(1, 'lavoro', 'lavori')).toBe('1 lavoro');
    expect(fraseConteggioClient(2, 'lavoro', 'lavori')).toBe('2 lavori');
  });

  it('il briefing scadenze usa 1 scadenza e 2 scadenze', () => {
    const oggi = new Date();
    const una = buildScadenzeUrgentiBriefingFromMacchine([
      { id: 'm1', nome: 'T5', prossimaManutenzione: oggi.toISOString() },
    ]);
    expect(una.summaryScadenze).toMatch(/^1 scadenza urgente sui mezzi:/);
    const due = buildScadenzeUrgentiBriefingFromMacchine([
      { id: 'm1', nome: 'T5', prossimaManutenzione: oggi.toISOString() },
      { id: 'm2', nome: 'T6', prossimaManutenzione: oggi.toISOString() },
    ]);
    expect(due.summaryScadenze).toMatch(/^2 scadenze urgenti sui mezzi:/);
  });
});

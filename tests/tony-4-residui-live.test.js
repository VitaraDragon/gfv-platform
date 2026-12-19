/**
 * Residui ritest live Uso Reale 19/12: conferma dopo riepilogo, magazzino senza prezzo,
 * sostituzioni/stelle/spostabili, meteo una sola volta.
 * @vitest-environment node
 */

import { createRequire } from 'module';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkFarewellIntent } from '../core/js/tony/tony-congedo.js';
import { tonyResolveConfirmTurn } from '../core/js/tony/tony-confirm-routing.js';
import {
  countMovimentiPrezzoInAttesa,
} from '../core/js/tony/document-register.js';
import {
  buildDashboardAreaText,
  buildDashboardRiassuntoText,
  formatDashboardOpsBriefingText,
} from '../core/js/tony/meteo-dashboard-quick-reply-utils.js';

const require = createRequire(import.meta.url);
const {
  buildManodoperaGiornoSnapshot,
  enrichManodoperaGiornoForMessage,
  formatManodoperaGiornoQuickReply,
} = require('../functions/tony-manodopera-giorno-context.js');
const { tryTonyQuickReplies } = require('../functions/tony-quick-replies.js');

const NOW = new Date('2026-12-19T10:00:00+01:00');
const RIEPILOGO =
  'Per oggi non ci sono lavori programmati. Meteo: Oggi alla sede pioggia. Domani alla sede nuvole.';

describe('1 — sì/ok + va bene così dopo il riepilogo non è congedo', () => {
  const frasi = ['sì, va bene così', 'sì va bene così.', 'ok, va bene così'];

  frasi.forEach((frase) => {
    it(`«${frase}» dopo il riepilogo: nessun congedo, risposta breve in chat`, () => {
      expect(checkFarewellIntent(frase, { tonyHaGiaRisposto: true, tonyOffriva: false })).toBe(false);
      const route = tonyResolveConfirmTurn(frase, {
        lastTonyText: RIEPILOGO,
        tonyHaGiaRisposto: true,
      });
      expect(route.kind).not.toBe('farewell');
      expect(route.kind).toBe('courtesy_ack');
    });
  });

  it('«basta così» e «grazie ciao» restano congedo', () => {
    expect(checkFarewellIntent('basta così', { tonyHaGiaRisposto: true })).toBe(true);
    expect(checkFarewellIntent('grazie ciao', { tonyHaGiaRisposto: true })).toBe(true);
    expect(tonyResolveConfirmTurn('basta così', { lastTonyText: RIEPILOGO, tonyHaGiaRisposto: true }).kind).toBe('farewell');
    expect(tonyResolveConfirmTurn('grazie ciao', { lastTonyText: RIEPILOGO, tonyHaGiaRisposto: true }).kind).toBe('farewell');
  });

  it('il prompt dice che sì/ok + va bene così dopo un riepilogo è conferma, non saluto', () => {
    const src = readFileSync('functions/index.js', 'utf8');
    expect(src).toMatch(/s[iì].*va bene così/i);
    expect(src).toMatch(/conferma, non salutare/i);
  });
});

describe('2 — magazzino: entrate senza prezzo anche senza flag', () => {
  it('conta 3 entrate senza prezzo, con e senza flag prezzoInAttesa', () => {
    const movimenti = [
      { tipo: 'entrata', prezzoInAttesa: true, prezzoUnitario: null },
      { tipo: 'entrata', prezzoUnitario: null },
      { tipo: 'entrata', prezzoUnitario: '' },
      { tipo: 'entrata', prezzoUnitario: 12 },
      { tipo: 'uscita', prezzoUnitario: null },
    ];
    expect(countMovimentiPrezzoInAttesa(movimenti)).toBe(3);
  });

  it('lo snapshot dashboard non limita la query al solo flag prezzoInAttesa', () => {
    const src = readFileSync('core/js/dashboard-counts-snapshot.js', 'utf8');
    expect(src).not.toMatch(/where\(\s*['"]prezzoInAttesa['"]\s*,\s*['"]==['"]\s*,\s*true\s*\)/);
    expect(src).toMatch(/countMovimentiPrezzoInAttesa/);
  });

  it('briefing prezziInAttesa:3 → area magazzino e riepilogo dettagliato citano le 3 entrate', () => {
    const briefing = {
      hasMagazzino: true,
      availableModules: ['magazzino'],
      prezziInAttesa: 3,
    };
    expect(buildDashboardAreaText(briefing, 'magazzino')).toMatch(
      /3 entrate ancora senza prezzo \(bolle in attesa di fattura\)/
    );
    expect(formatDashboardOpsBriefingText(briefing)).toMatch(/3 entrate/);
    expect(formatDashboardOpsBriefingText(briefing)).toMatch(/senza prezzo/);
  });

  it('quando lo snapshot arriva dopo, aggiorna prezziInAttesa nel briefing', async () => {
    const mod = await import('../core/js/tony-proactive-hub-briefing.js');
    expect(typeof mod.syncTonyGlobalBriefingFromCounts).toBe('function');
    globalThis.window = globalThis.window || {};
    window.tonyGlobalBriefing = {
      prezziInAttesa: 0,
      sottoScorta: 0,
      prodottiDaCompletare: 0,
    };
    mod.syncTonyGlobalBriefingFromCounts({
      prezziInAttesa: 3,
      sottoScorta: 1,
      prodottiDaCompletare: 2,
    });
    expect(window.tonyGlobalBriefing.prezziInAttesa).toBe(3);
    expect(window.tonyGlobalBriefing.sottoScorta).toBe(1);
    expect(window.tonyGlobalBriefing.prodottiDaCompletare).toBe(2);
  });
});

describe('3 — sostituzioni, stelle vere, spostabili', () => {
  function snapSenzaStelle() {
    return buildManodoperaGiornoSnapshot({
      now: NOW,
      giornoKey: '2026-12-19',
      operai: [
        { id: 'mb', nome: 'Marco', cognome: 'Bianchi', tipoOperaio: 'semplice' },
        { id: 'o1', nome: 'Anna', cognome: 'Verdi', tipoOperaio: 'semplice' },
        { id: 'o2', nome: 'Luca', cognome: 'Neri', tipoOperaio: 'semplice' },
        { id: 'o3', nome: 'Paolo', cognome: 'Blu', tipoOperaio: 'semplice' },
      ],
      profili: [
        { userId: 'mb', skillDichiarate: ['potatura_manuale'] },
        { userId: 'o1', skillDichiarate: ['potatura_manuale'] },
        { userId: 'o2', skillDichiarate: ['potatura_manuale'] },
        { userId: 'o3', skillDichiarate: ['lavorazione_terreno_generale'] },
      ],
      squadre: [],
      assenze: [],
      lavori: [
        {
          id: 'L-MB',
          nome: 'Potatura Sangiovese',
          tipoLavoro: 'Potatura',
          stato: 'in_corso',
          operaioId: 'mb',
          dataInizio: new Date('2026-12-19T08:00:00+01:00'),
          durataPrevista: 1,
          prioritaOperativa: 'normale',
        },
        {
          id: 'L-N',
          nome: 'Zappatura',
          tipoLavoro: 'Zappatura',
          stato: 'in_corso',
          operaioId: 'o3',
          dataInizio: new Date('2026-12-19T08:00:00+01:00'),
          durataPrevista: 1,
          prioritaOperativa: 'normale',
        },
      ],
    });
  }

  it('operaio senza valutazioni → nessuna stella mostrata', () => {
    const snap = snapSenzaStelle();
    const msg = 'chi è libero o spostabile oggi?';
    const enriched = enrichManodoperaGiornoForMessage(snap, msg);
    const text = formatManodoperaGiornoQuickReply(enriched, msg);
    expect(text).toMatch(/Anna|Luca/);
    expect(text).not.toMatch(/★/);
  });

  it('«chi può sostituire Marco Bianchi?» → elenco nomi, mai solo conteggi', () => {
    const snap = snapSenzaStelle();
    const msg = 'chi può sostituire Marco Bianchi?';
    const qr = tryTonyQuickReplies({
      message: msg,
      ctx: {
        moduli_attivi: ['tony', 'manodopera'],
        azienda: { manodoperaGiorno: snap },
      },
    });
    expect(qr && qr.text).toBeTruthy();
    expect(qr.text).toMatch(/Anna|Luca/);
    expect(qr.text).not.toMatch(/^Manodopera oggi: \d+ liberi/);
    const enriched = enrichManodoperaGiornoForMessage(snap, msg);
    const text = formatManodoperaGiornoQuickReply(enriched, msg);
    expect(text).toMatch(/Anna|Luca/);
    expect(text).not.toMatch(/Manodopera oggi: \d+ liberi/);
  });

  it('«chi è libero o spostabile oggi?» → liberi poi spostabili, anche da lavoro a priorità normale', () => {
    const snap = snapSenzaStelle();
    const msg = 'chi è libero o spostabile oggi?';
    const enriched = enrichManodoperaGiornoForMessage(snap, msg);
    const text = formatManodoperaGiornoQuickReply(enriched, msg);
    expect(text.toLowerCase()).toMatch(/liber/);
    expect(text.toLowerCase()).toMatch(/spostabil/);
    expect(text).toMatch(/Paolo/);
    expect(text).toMatch(/ora su Zappatura/);
    const idxLibero = text.toLowerCase().indexOf('liber');
    const idxSpost = text.toLowerCase().indexOf('spostabil');
    expect(idxLibero).toBeGreaterThanOrEqual(0);
    expect(idxSpost).toBeGreaterThan(idxLibero);
  });
});

describe('4 — meteo una sola volta nel riepilogo dettagliato', () => {
  it('consigli + weatherSummary + proactiveText: Oggi e Domani una volta sola', () => {
    const briefing = {
      hasManodopera: true,
      hasMagazzino: true,
      lavoriInCorso: 0,
      lavoriDaPianificare: 0,
      meteo: {
        consigli: [
          { motivo: 'Oggi alla sede: probabilità pioggia 90%, circa 8 mm previsti' },
          { motivo: 'Domani alla sede: probabilità pioggia 85%, circa 6 mm previsti' },
        ],
        weatherSummary: 'Meteo sede: Oggi pioggia. Domani nuvole.',
        proactiveText: 'Meteo sede: Oggi alla sede pioggia forte. Domani schiarite.',
      },
    };
    const ops = formatDashboardOpsBriefingText(briefing);
    const text = buildDashboardRiassuntoText(briefing, ops);
    const oggi = text.split(/\bOggi\b/).length - 1;
    const domani = text.split(/\bDomani\b/).length - 1;
    expect(oggi).toBe(1);
    expect(domani).toBe(1);
  });
});

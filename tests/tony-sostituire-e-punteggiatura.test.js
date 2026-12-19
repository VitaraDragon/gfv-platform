/**
 * Ritest live 19/12: «chi può sostituire <caposquadra>» e doppio punto magazzino.
 * @vitest-environment node
 */

import { createRequire } from 'module';
import { describe, expect, it } from 'vitest';
import { buildDashboardAreaText } from '../core/js/tony/meteo-dashboard-quick-reply-utils.js';

const require = createRequire(import.meta.url);
const {
  buildManodoperaGiornoSnapshot,
  enrichManodoperaGiornoForMessage,
  formatManodoperaGiornoQuickReply,
} = require('../functions/tony-manodopera-giorno-context.js');
const { tryTonyQuickReplies } = require('../functions/tony-quick-replies.js');

const NOW = new Date('2026-12-19T10:00:00+01:00');

function snapCaposquadraFuoriPerOperaio() {
  return buildManodoperaGiornoSnapshot({
    now: NOW,
    giornoKey: '2026-12-19',
    operai: [
      { id: 'mb', nome: 'Marco', cognome: 'Bianchi', ruoli: ['caposquadra'] },
      { id: 'lf', nome: 'Luca', cognome: 'Ferri', ruoli: ['caposquadra'] },
      { id: 'o1', nome: 'Anna', cognome: 'Verdi', tipoOperaio: 'semplice' },
      { id: 'o2', nome: 'Sara', cognome: 'Neri', tipoOperaio: 'semplice' },
      { id: 'o3', nome: 'Paolo', cognome: 'Blu', tipoOperaio: 'semplice' },
    ],
    profili: [
      { userId: 'o1', skillDichiarate: ['potatura_manuale'] },
      { userId: 'o2', skillDichiarate: ['potatura_manuale'] },
      { userId: 'o3', skillDichiarate: ['lavorazione_terreno_generale'] },
    ],
    squadre: [{ caposquadraId: 'mb', operai: ['o3'] }],
    assenze: [],
    lavori: [
      {
        id: 'L-MB',
        nome: 'Potatura Sangiovese',
        tipoLavoro: 'Potatura',
        sottocategoriaCodice: 'potatura_manuale',
        stato: 'in_corso',
        caposquadraId: 'mb',
        dataInizio: new Date('2026-12-19T08:00:00+01:00'),
        durataPrevista: 1,
        prioritaOperativa: 'normale',
      },
    ],
  });
}

function testoSostituzione(snap, msg) {
  const qr = tryTonyQuickReplies({
    message: msg,
    ctx: {
      moduli_attivi: ['tony', 'manodopera'],
      azienda: { manodoperaGiorno: snap },
    },
  });
  if (qr && qr.text) return qr.text;
  const enriched = enrichManodoperaGiornoForMessage(snap, msg);
  return formatManodoperaGiornoQuickReply(enriched, msg);
}

describe('1 — chi può sostituire un caposquadra o un nome non trovato', () => {
  it('lo snapshot del caposquadra non lo mette in perOperaio', () => {
    const snap = snapCaposquadraFuoriPerOperaio();
    expect((snap.perOperaio || []).some((r) => r.operaioId === 'mb')).toBe(false);
    expect(snap.perLavoro[0].caposquadraNome).toMatch(/Marco Bianchi/);
  });

  it('«chi può sostituire Marco Bianchi?» elenca nomi, mai solo il conteggio', () => {
    const snap = snapCaposquadraFuoriPerOperaio();
    const msg = 'chi può sostituire Marco Bianchi?';
    const text = testoSostituzione(snap, msg);
    expect(text).toMatch(/Anna|Sara/);
    expect(text).not.toMatch(/Manodopera oggi: \d+ liberi/);
    const idxLibero = text.toLowerCase().indexOf('liber');
    const idxSpost = text.toLowerCase().indexOf('spostabil');
    expect(idxLibero).toBeGreaterThanOrEqual(0);
    if (idxSpost >= 0) expect(idxLibero).toBeLessThan(idxSpost);
  });

  it('«chi può sostituire <nome non trovato>?» elenca comunque liberi e spostabili', () => {
    const snap = snapCaposquadraFuoriPerOperaio();
    const msg = 'chi può sostituire Pippo Inesistente?';
    const text = testoSostituzione(snap, msg);
    expect(text).toMatch(/Anna|Sara|Paolo/);
    expect(text.toLowerCase()).toMatch(/liber/);
    expect(text).not.toMatch(/Manodopera oggi: \d+ liberi/);
  });
});

describe('2 — area magazzino senza doppio punto', () => {
  it('summary già puntato + entrate senza prezzo non produce «..»', () => {
    const text = buildDashboardAreaText(
      {
        hasMagazzino: true,
        summarySottoScorta:
          'Nessun prodotto sotto scorta tra quelli con soglia minima impostata.',
        prezziInAttesa: 3,
      },
      'magazzino'
    );
    expect(text).not.toContain('..');
    expect(text).toMatch(/impostata\./);
    expect(text).toMatch(/3 entrate ancora senza prezzo/);
  });
});

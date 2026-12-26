import { createRequire } from 'module';
import { describe, it, expect } from 'vitest';
import { fraseAltriEccedenti as fraseAltriClient } from '../shared/js/plurale-it.js';
import {
  buildGuastiApertiBriefingFromGuasti,
  buildSottoScortaBriefingFromProdotti,
  buildScadenzeUrgentiBriefingFromMacchine,
  formatDashboardGuastiReply,
} from '../core/js/dashboard-tony-briefing-text.js';
import { buildProdottoCompletamentoReminderMessage } from '../core/js/tony/document-prodotto-reminder.js';

const require = createRequire(import.meta.url);
const { fraseAltriEccedenti } = require('../functions/plurale-it.js');
const { formatGuastiAperti, arricchisciGuastiAperti } = require('../functions/tony-guasti-context.js');
const {
  formatGiacenzeProdottiReply,
  buildSummarySottoScortaFromProdotti,
} = require('../functions/tony-giacenze-prodotti.js');

function guastiMacchina(n, stato) {
  return Array.from({ length: n }, (_, i) => ({
    id: 'g' + (i + 1),
    stato: stato || 'aperto',
    tipoGuasto: 'macchina',
    componenteGuasto: 'trattore',
    macchinaId: 'm' + (i + 1),
    gravita: 'non-grave',
  }));
}

function macchineN(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: 'm' + (i + 1),
    nome: 'Trattore ' + (i + 1),
    tipoMacchina: 'trattore',
  }));
}

function prodottiN(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: 'p' + (i + 1),
    nome: 'Prodotto ' + (i + 1),
    giacenza: 10,
    unitaMisura: 'kg',
    attivo: true,
  }));
}

describe('fraseAltriEccedenti', () => {
  it('accorda singolare e plurale, maschile e femminile', () => {
    expect(fraseAltriEccedenti(1)).toBe('1 altro');
    expect(fraseAltriEccedenti(2)).toBe('altri 2');
    expect(fraseAltriEccedenti(1, 'f')).toBe('1 altra');
    expect(fraseAltriEccedenti(2, 'f')).toBe('altre 2');
    expect(fraseAltriClient(1)).toBe('1 altro');
    expect(fraseAltriClient(2)).toBe('altri 2');
    expect(fraseAltriClient(1, 'f')).toBe('1 altra');
  });
});

describe('concordanza e 1 altro negli elenchi guasti', () => {
  it('con 6 guasti aperti (5 mostrati + 1) dice e 1 altro, mai e altri 1', () => {
    const macchine = macchineN(6);
    const testo = formatGuastiAperti(
      arricchisciGuastiAperti(guastiMacchina(6, 'aperto'), macchine),
      'quali guasti sono aperti?'
    );
    expect(testo).toContain('e 1 altro');
    expect(testo).not.toContain('e altri 1');
  });

  it('con 7 guasti aperti (5 mostrati + 2) dice e altri 2', () => {
    const macchine = macchineN(7);
    const testo = formatGuastiAperti(
      arricchisciGuastiAperti(guastiMacchina(7, 'aperto'), macchine),
      'quali guasti sono aperti?'
    );
    expect(testo).toContain('e altri 2');
    expect(testo).not.toContain('e 1 altro');
  });

  it('con 6 guasti risolti (5 mostrati + 1) dice e 1 altro, mai e altri 1', () => {
    const macchine = macchineN(6);
    const testo = formatGuastiAperti(
      arricchisciGuastiAperti(guastiMacchina(6, 'risolto'), macchine),
      'quali guasti sono stati risolti?'
    );
    expect(testo).toContain('e 1 altro');
    expect(testo).not.toContain('e altri 1');
    expect(testo).toMatch(/risolt/);
  });

  it('con 7 guasti risolti (5 mostrati + 2) dice e altri 2', () => {
    const macchine = macchineN(7);
    const testo = formatGuastiAperti(
      arricchisciGuastiAperti(guastiMacchina(7, 'risolto'), macchine),
      'quali guasti sono stati risolti?'
    );
    expect(testo).toContain('e altri 2');
  });
});

describe('concordanza e 1 altro nel briefing Dashboard', () => {
  it('con 7 guasti aperti (6 mostrati + 1) dice e 1 altro, mai e altri 1', () => {
    const brief = buildGuastiApertiBriefingFromGuasti(guastiMacchina(7), macchineN(7));
    expect(brief.summaryGuasti).toContain('e 1 altro');
    expect(brief.summaryGuasti).not.toContain('e altri 1');
    const locale = formatDashboardGuastiReply(
      {
        guastiAperti: brief.count,
        summaryGuasti: brief.summaryGuasti,
        guastiApertiElenco: brief.elenco,
      },
      'quali guasti non gravi sono aperti?'
    );
    expect(locale).toContain('e 1 altro');
    expect(locale).not.toContain('e altri 1');
  });

  it('con 8 guasti aperti (6 mostrati + 2) dice e altri 2', () => {
    const brief = buildGuastiApertiBriefingFromGuasti(guastiMacchina(8), macchineN(8));
    expect(brief.summaryGuasti).toContain('e altri 2');
    expect(brief.summaryGuasti).not.toContain('e 1 altro');
  });
});

describe('concordanza e 1 altro nelle giacenze', () => {
  it('con 21 prodotti (20 mostrati + 1) dice e 1 altro, mai e altri 1', () => {
    const testo = formatGiacenzeProdottiReply(
      'quali sono le giacenze in magazzino?',
      prodottiN(21),
      {}
    );
    expect(testo).toContain('e 1 altro');
    expect(testo).not.toContain('e altri 1');
  });

  it('con 22 prodotti (20 mostrati + 2) dice e altri 2', () => {
    const testo = formatGiacenzeProdottiReply(
      'quali sono le giacenze in magazzino?',
      prodottiN(22),
      {}
    );
    expect(testo).toContain('e altri 2');
    expect(testo).not.toContain('e 1 altro');
  });
});

describe('concordanza negli altri troncamenti Tony', () => {
  it('il reminder prodotti con 4 nomi dice e 1 altro', () => {
    const msg = buildProdottoCompletamentoReminderMessage([
      { nome: 'A' },
      { nome: 'B' },
      { nome: 'C' },
      { nome: 'D' },
    ]);
    expect(msg).toContain('e 1 altro');
    expect(msg).not.toContain('e altri 1');
  });

  it('sotto scorta server e Dashboard con 1 eccedente dicono 1 altro', () => {
    const prodotti = Array.from({ length: 13 }, (_, i) => ({
      id: 's' + (i + 1),
      nome: 'Scorta ' + (i + 1),
      giacenza: 1,
      scortaMinima: 5,
      sogliaMinima: 5,
      attivo: true,
    }));
    const server = buildSummarySottoScortaFromProdotti(prodotti);
    expect(server.summarySottoScorta).toContain('1 altro');
    expect(server.summarySottoScorta).not.toMatch(/1 altri|altri 1/);
    const client = buildSottoScortaBriefingFromProdotti(prodotti);
    expect(client.summarySottoScorta).toContain('1 altro');
    expect(client.summarySottoScorta).not.toMatch(/altri 1/);
  });

  it('le scadenze Dashboard con 1 eccedente dicono 1 altra', () => {
    const oggi = new Date().toISOString();
    const macchine = Array.from({ length: 9 }, (_, i) => ({
      id: 'sc' + (i + 1),
      nome: 'Mezzo ' + (i + 1),
      prossimaManutenzione: oggi,
    }));
    const brief = buildScadenzeUrgentiBriefingFromMacchine(macchine);
    expect(brief.summaryScadenze).toContain('1 altra');
    expect(brief.summaryScadenze).not.toMatch(/altri 1|1 altro/);
  });
});

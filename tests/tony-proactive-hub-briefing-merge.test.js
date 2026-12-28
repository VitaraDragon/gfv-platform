import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { mergeTonyGlobalBriefingFromHub } from '../core/js/tony-proactive-hub-briefing.js';
import {
  buildDashboardAreaText,
  formatDashboardOpsBriefingText,
} from '../core/js/tony/meteo-dashboard-quick-reply-utils.js';
import {
  filtraProattiviAltrePagine,
  chatHistoryHaRispostaReale,
  marcaChatHistoryProattivi,
  marcaMessaggioProattivo,
} from '../core/js/tony/tony-session-page-context.js';

describe('merge briefing hub — non azzera prezziInAttesa', () => {
  it('dopo merge hub, area magazzino e riepilogo citano le 3 entrate', () => {
    const dashboard = {
      hasMagazzino: true,
      hasParcoMacchine: true,
      hasManodopera: true,
      availableModules: ['magazzino', 'tony', 'manodopera', 'parcoMacchine'],
      prezziInAttesa: 3,
      sottoScorta: 0,
      prodottiDaCompletare: 0,
      summaryGuasti: '',
    };
    const fingerprintHub = {
      prezziInAttesa: 0,
      sottoScorta: 0,
      prodottiDaCompletare: 0,
      oreDaValidare: 0,
    };
    const merged = mergeTonyGlobalBriefingFromHub(dashboard, fingerprintHub, {
      availableModules: ['magazzino', 'tony'],
      hubId: 'magazzino',
    });
    expect(merged.prezziInAttesa).toBe(3);
    expect(merged.hasMagazzino).toBe(true);

    const area = buildDashboardAreaText(merged, 'magazzino');
    expect(area).toMatch(/3 entrate ancora senza prezzo/);
    expect(area).toMatch(/bolle in attesa di fattura/);
    expect(area).not.toMatch(/tutto a posto/);

    const ops = formatDashboardOpsBriefingText(merged);
    expect(ops).toMatch(/3 entrate/);
    expect(ops).toMatch(/senza prezzo/);
  });

  it('fingerprint hub con conteggio positivo aggiorna il briefing', () => {
    const merged = mergeTonyGlobalBriefingFromHub(
      { prezziInAttesa: 1, hasMagazzino: true, availableModules: ['magazzino'] },
      { prezziInAttesa: 3, sottoScorta: 2 },
      { availableModules: ['magazzino'], hubId: 'magazzino' }
    );
    expect(merged.prezziInAttesa).toBe(3);
    expect(merged.sottoScorta).toBe(2);
  });
});

describe('restoreTonyState — briefing hub non resta sulla Home', () => {
  const pathHub = '/modules/macchine/views/macchine-dashboard-standalone.html';
  const pathHome = '/core/dashboard-standalone.html';
  const briefingHub = 'Qui in Parco macchine: c\'è da considerare 1 guasto aperto.';

  function turno(role, text, extra) {
    return Object.assign({ role, parts: [{ text }] }, extra || {});
  }

  it('cambio pagina da Parco macchine a Home scarta il briefing hub e tiene i turni reali', () => {
    const history = marcaChatHistoryProattivi(
      [
        turno('user', 'Quanti trattori abbiamo?'),
        turno('model', 'In parco ci sono 4 trattori.'),
        marcaMessaggioProattivo(turno('model', briefingHub), pathHub),
      ],
      pathHub
    );
    const restored = filtraProattiviAltrePagine(history, pathHub, pathHome);
    const testi = restored.map((m) => m.parts[0].text);
    expect(testi).toEqual(['Quanti trattori abbiamo?', 'In parco ci sono 4 trattori.']);
    expect(testi.join(' ')).not.toMatch(/Qui in Parco macchine/);
    expect(chatHistoryHaRispostaReale(restored, pathHome)).toBe(true);
  });

  it('solo briefing hub di un\'altra pagina non sopprime il saluto Home', () => {
    const history = [
      turno('model', briefingHub),
    ];
    const restored = filtraProattiviAltrePagine(history, pathHub, pathHome);
    expect(restored).toEqual([]);
    expect(chatHistoryHaRispostaReale(restored, pathHome)).toBe(false);
    expect(chatHistoryHaRispostaReale(history, pathHome)).toBe(false);
  });

  it('main.js collega restore, save e hubStatus al pathname', () => {
    const src = readFileSync('core/js/tony/main.js', 'utf8');
    expect(src).toMatch(/filtraProattiviAltrePagine/);
    expect(src).toMatch(/marcaChatHistoryProattivi/);
    expect(src).toMatch(/marcaMessaggioProattivo/);
    expect(src).toMatch(/chatHistoryHaRispostaReale/);
    expect(src).toMatch(/setContext\('hubStatus', null\)/);
    expect(src).toMatch(/isPaginaNonHubModulo/);
  });
});

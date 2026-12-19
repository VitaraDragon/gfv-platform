import { describe, expect, it } from 'vitest';
import { mergeTonyGlobalBriefingFromHub } from '../core/js/tony-proactive-hub-briefing.js';
import {
  buildDashboardAreaText,
  formatDashboardOpsBriefingText,
} from '../core/js/tony/meteo-dashboard-quick-reply-utils.js';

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

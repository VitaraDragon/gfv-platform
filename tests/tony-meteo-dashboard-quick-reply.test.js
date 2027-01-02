import { describe, it, expect } from 'vitest';
import {
  isDashboardMeteoQuestion,
  isTonyDashboardPagePath,
  formatSedeMeteoReply,
  tonyWantsDashboardRiassunto,
  tonyWantsDashboardArea,
  buildDashboardRiassuntoText,
  buildDashboardRiassuntoBreve,
  buildDashboardAreaText,
  formatDashboardOpsBriefingText,
  shouldUseDashboardMeteoQuickReply,
  tonyResolveDashboardAreaReply,
} from '../core/js/tony/meteo-dashboard-quick-reply-utils.js';
import { pulisciTestoPerVoce } from '../core/js/tony/voice.js';

describe('meteo-dashboard-quick-reply', () => {
  it('risposta meteo locale solo con Tony Avanzato attivo', () => {
    var base = { isDashboard: true, isMeteoQuestion: true };
    expect(shouldUseDashboardMeteoQuickReply(Object.assign({}, base, { tonyAdvancedActive: true }))).toBe(true);
    expect(shouldUseDashboardMeteoQuickReply(Object.assign({}, base, { tonyAdvancedActive: false }))).toBe(false);
    // stato moduli non ancora caricato
    expect(shouldUseDashboardMeteoQuickReply(base)).toBe(false);
    expect(shouldUseDashboardMeteoQuickReply(undefined)).toBe(false);
    expect(shouldUseDashboardMeteoQuickReply({ isDashboard: false, isMeteoQuestion: true, tonyAdvancedActive: true })).toBe(false);
    expect(shouldUseDashboardMeteoQuickReply({ isDashboard: true, isMeteoQuestion: false, tonyAdvancedActive: true })).toBe(false);
  });

  it('area meteo del riepilogo solo con Tony Avanzato attivo; altre aree sempre', () => {
    var domanda = 'Com\'è il meteo oggi è martedì prossimo';
    expect(tonyWantsDashboardArea(domanda)).toBe('meteo');
    expect(tonyResolveDashboardAreaReply(tonyWantsDashboardArea(domanda), { tonyAdvancedActive: false })).toBe(null);
    expect(tonyResolveDashboardAreaReply('meteo', {})).toBe(null);
    expect(tonyResolveDashboardAreaReply('meteo', undefined)).toBe(null);
    expect(tonyResolveDashboardAreaReply('meteo', { tonyAdvancedActive: true })).toBe('meteo');
    ['magazzino', 'ore', 'lavori', 'scadenze', 'guasti', 'affitti', 'assenze', 'vigneto', 'frutteto'].forEach(function (area) {
      expect(tonyResolveDashboardAreaReply(area, { tonyAdvancedActive: false })).toBe(area);
      expect(tonyResolveDashboardAreaReply(area, { tonyAdvancedActive: true })).toBe(area);
    });
    expect(tonyResolveDashboardAreaReply(null, { tonyAdvancedActive: true })).toBe(null);
  });

  it('riconosce domanda meteo domani, non la navigazione al modulo', () => {
    expect(isDashboardMeteoQuestion("Com'è il meteo domani")).toBe(true);
    expect(isDashboardMeteoQuestion('previsioni pioggia')).toBe(true);
    expect(isDashboardMeteoQuestion('apri il modulo attività')).toBe(false);
    expect(isDashboardMeteoQuestion('portami al meteo')).toBe(false);
    expect(isDashboardMeteoQuestion('torna al meteo')).toBe(false);
    expect(isDashboardMeteoQuestion('apri il modulo meteo')).toBe(false);
  });

  it('«chi c\'è oggi a potatura/aratura» non è meteo; «che tempo fa oggi» sì', () => {
    expect(isDashboardMeteoQuestion('chi c\'è oggi a potatura?')).toBe(false);
    expect(isDashboardMeteoQuestion('chi c\'è oggi ad aratura?')).toBe(false);
    expect(isDashboardMeteoQuestion('chi c\'è oggi a potare?')).toBe(false);
    expect(isDashboardMeteoQuestion('com\'è oggi la potatura?')).toBe(false);
    expect(isDashboardMeteoQuestion('quali lavori ci sono oggi?')).toBe(false);
    expect(isDashboardMeteoQuestion('operai liberi oggi?')).toBe(false);
    expect(isDashboardMeteoQuestion('che tempo fa oggi?')).toBe(true);
    expect(isDashboardMeteoQuestion('com\'è oggi?')).toBe(true);
  });

  it('isTonyDashboardPagePath è solo la home ERP, non meteo/vigneto', () => {
    expect(isTonyDashboardPagePath({ location: { pathname: '/core/dashboard-standalone.html' } })).toBe(true);
    expect(isTonyDashboardPagePath({ location: { pathname: '/gfv-platform/core/dashboard-standalone.html' } })).toBe(true);
    expect(isTonyDashboardPagePath({ location: { pathname: '/core/terreni-standalone.html' } })).toBe(false);
    expect(isTonyDashboardPagePath({ location: { pathname: '/modules/meteo/views/meteo-dashboard-standalone.html' } })).toBe(false);
    expect(isTonyDashboardPagePath({ location: { pathname: '/modules/vigneto/views/vigneto-dashboard-standalone.html' } })).toBe(false);
  });

  it('formatSedeMeteoReply domani — testo adatto al TTS (no 19–29°C)', () => {
    var reply = formatSedeMeteoReply('Com\'è il meteo domani', {
      label: 'Sede',
      tomorrow: { tempMin: 19, tempMax: 29, pop: 40, description: 'Nuvoloso' },
    });
    expect(reply).toContain('Domani');
    expect(reply).toContain('da 19 a 29 gradi');
    expect(reply).not.toMatch(/°C/);
    expect(reply).not.toMatch(/19–29/);
  });

  it('pulisciTestoPerVoce: range °C non diventa 1929 gradi', () => {
    var spoken = pulisciTestoPerVoce('temperature 19–29°C, probabilità pioggia 40%');
    expect(spoken).toContain('da 19 a 29 gradi');
    expect(spoken).not.toMatch(/1929/);
    expect(spoken).toContain('40 percento');
  });

  it('formatSedeMeteoReply + pulisciTestoPerVoce: descrizione con en-dash non corrompe TTS', () => {
    var reply = formatSedeMeteoReply('Com\'è il meteo domani', {
      label: 'Sede',
      tomorrow: { tempMin: 19, tempMax: 29, pop: 40, description: '19–29°C, nuvoloso' },
    });
    var spoken = pulisciTestoPerVoce(reply);
    expect(spoken).toContain('da 19 a 29 gradi');
    expect(spoken).not.toMatch(/1929/);
    expect(spoken).toMatch(/nuvoloso/i);
  });

  it('tonyWantsDashboardRiassunto — esplicito sì, anche ok grazie dopo l\'offerta', () => {
    expect(tonyWantsDashboardRiassunto('fammi un riassunto')).toBe(true);
    expect(tonyWantsDashboardRiassunto('sì', { allowShortConfirm: true })).toBe(true);
    expect(tonyWantsDashboardRiassunto('ok grazie', { allowShortConfirm: true })).toBe(true);
    expect(tonyWantsDashboardRiassunto('riepilogo dettagliato')).toBe(true);
    expect(tonyWantsDashboardRiassunto('elencami tutto')).toBe(true);
    expect(tonyWantsDashboardRiassunto('dimmi tutto')).toBe(true);
    expect(tonyWantsDashboardRiassunto('quali sono i problemi')).toBe(true);
    expect(tonyWantsDashboardRiassunto('cosa c\'è di nuovo')).toBe(true);
    expect(tonyWantsDashboardRiassunto('cosa dobbiamo controllare')).toBe(true);
    expect(tonyWantsDashboardRiassunto('cosa devo fare oggi?')).toBe(true);
  });

  it('buildDashboardRiassuntoBreve — aree, solo guasti, tutto a zero', () => {
    var mattina = new Date(2026, 11, 19, 8, 0, 0);
    var tutte = buildDashboardRiassuntoBreve({
      hasMagazzino: true,
      hasParcoMacchine: true,
      hasManodopera: true,
      sottoScorta: 2,
      oreDaValidare: 3,
      scadenzeUrgenti: 1,
      guastiAperti: 2,
    }, { now: mattina });
    expect(tutte).toContain('Buongiorno');
    expect(tutte).toContain('qualcosa in magazzino');
    expect(tutte).toContain('ore da validare');
    expect(tutte).toContain('scadenze dei mezzi');
    expect(tutte).toContain('2 guasti da risolvere');
    expect(tutte).not.toMatch(/\b2 prodotti\b/);
    expect(tutte).toContain('chiedimi il dettaglio');

    var soloGuasti = buildDashboardRiassuntoBreve({
      hasParcoMacchine: true,
      guastiAperti: 2,
    }, { now: mattina });
    expect(soloGuasti).toContain('2 guasti da risolvere');
    expect(soloGuasti).not.toContain('magazzino');

    var zero = buildDashboardRiassuntoBreve({
      hasMagazzino: true,
      hasParcoMacchine: true,
      hasManodopera: true,
    }, { now: mattina });
    expect(zero).toBe('Buongiorno, oggi è tutto in ordine. Se vuoi, chiedimi il dettaglio di tutto o di una sola cosa.');
  });

  it('tonyWantsDashboardArea — magazzino e guasti sì, apri magazzino no', () => {
    expect(tonyWantsDashboardArea('cosa mi dici del magazzino?')).toBe('magazzino');
    expect(tonyWantsDashboardArea('dimmi dei guasti')).toBe('guasti');
    expect(tonyWantsDashboardArea('apri il magazzino')).toBe(null);
    expect(tonyWantsDashboardArea('quali lavori ci sono domani')).toBe(null);
    expect(tonyWantsDashboardArea('chi è libero per il guasto?')).toBe(null);
    expect(tonyWantsDashboardArea('chi lavora lunedì')).toBe(null);
  });

  it('tonyWantsDashboardArea — panoramica magazzino sì, giacenze e scorte specifiche no', () => {
    expect(tonyWantsDashboardArea('Come siamo messi in magazzino?')).toBe('magazzino');
    expect(tonyWantsDashboardArea('Situazione magazzino?')).toBe('magazzino');
    expect(tonyWantsDashboardArea('Quanto gasolio agricolo abbiamo in magazzino?')).toBe(null);
    expect(tonyWantsDashboardArea('Che prodotti abbiamo con scorta negativa o sotto scorta?')).toBe(null);
    expect(tonyWantsDashboardArea('Che prodotti abbiamo in magazzino con scorta negativa o sotto scorta?')).toBe(null);
    expect(tonyWantsDashboardArea('Quanto concime resta in magazzino?')).toBe(null);
  });

  it('buildDashboardAreaText — summary magazzino e area a zero', () => {
    expect(buildDashboardAreaText({
      hasMagazzino: true,
      sottoScorta: 2,
      summarySottoScorta: '2 prodotti sotto scorta: Urea, Glifosate.',
    }, 'magazzino')).toContain('Urea');
    expect(buildDashboardAreaText({ hasMagazzino: true, sottoScorta: 0 }, 'magazzino'))
      .toBe('In magazzino oggi è tutto a posto.');
  });

  it('buildDashboardRiassuntoText unisce ops + meteo', () => {
    var text = buildDashboardRiassuntoText({
      meteo: {
        weatherSummary: 'Domani a Sede: Nuvoloso, temperature da 19 a 29 gradi.',
        proactiveText: 'Domani pioggia forte prevista.',
      },
    }, 'Siamo in una botte di ferro, non vedo criticità.');
    expect(text).toContain('botte di ferro');
    expect(text).toContain('Domani a Sede');
    expect(text).not.toContain('pioggia forte');
  });

  it('formatDashboardOpsBriefingText elenca prodotti e guasti per nome', () => {
    var ops = formatDashboardOpsBriefingText({
      availableModules: ['magazzino', 'parcoMacchine'],
      hasMagazzino: true,
      hasParcoMacchine: true,
      sottoScorta: 2,
      guastiAperti: 1,
      scadenzeUrgenti: 0,
      summarySottoScorta: '2 prodotti sotto scorta: Urea, Glifosate.',
      summaryGuasti: 'C\'è 1 guasto aperto: Trattore T5 (alta).',
    });
    expect(ops).toContain('Urea');
    expect(ops).toContain('Trattore T5');
    expect(ops).not.toContain('qualche guasto di troppo');
  });

  it('riepilogo dettagliato senza «..» e senza frasi meteo duplicate', () => {
    var ops = formatDashboardOpsBriefingText({
      hasManodopera: true,
      hasMagazzino: true,
      hasParcoMacchine: true,
      lavoriInCorso: 0,
      lavoriDaPianificare: 0,
      prezziInAttesa: 3,
      guastiAperti: 1,
      summaryGuasti: 'C\'è 1 guasto aperto: Trattore T5 (grave).',
      meteo: {
        consigli: [
          { motivo: 'Oggi alla sede: probabilità pioggia 90%, circa 8 mm previsti' },
          { motivo: 'Oggi alla sede: probabilità pioggia 90%, circa 8 mm previsti' },
          { motivo: 'Domani alla sede: probabilità pioggia 85%, circa 6 mm previsti' },
        ],
      },
    });
    expect(ops).not.toMatch(/\.\./);
    expect(ops).toContain('grave');
    var oggiHits = ops.split('Oggi alla sede: probabilità pioggia 90%').length - 1;
    expect(oggiHits).toBe(1);
    expect(ops).toMatch(/Domani alla sede/);
    expect(ops).toMatch(/Per oggi non ci sono lavori programmati/);
    expect(ops).toMatch(/3 entrate/);
  });

  it('area magazzino cita le entrate senza prezzo con le bolle', () => {
    expect(buildDashboardAreaText({
      hasMagazzino: true,
      prezziInAttesa: 3,
    }, 'magazzino')).toMatch(/3 entrate ancora senza prezzo \(bolle in attesa di fattura\)/);
  });
});

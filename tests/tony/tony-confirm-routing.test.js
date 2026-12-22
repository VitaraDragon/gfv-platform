import { describe, expect, it } from 'vitest';
import { checkFarewellIntent } from '../../core/js/tony/tony-congedo.js';
import {
  tonyComputeTonyOffriva,
  tonyLastTonyTextOffersMeteoModule,
  tonyLastTonyTextOffersOpen,
  tonyResolveConfirmTurn,
} from '../../core/js/tony/tony-confirm-routing.js';

const FRASI_CONFERMA = ['ok grazie', 'sì, va bene così', 'Ok, grazie.', 'sì grazie'];

describe('tony-confirm-routing — conferme cortesi', () => {
  it('riconosce offerta «Vuoi aprire il modulo Meteo» e finestra «Aprire la pagina»', () => {
    expect(tonyLastTonyTextOffersOpen('Vuoi aprire il modulo Meteo o approfondire in chat?')).toBe(true);
    expect(tonyLastTonyTextOffersMeteoModule('Vuoi aprire il modulo Meteo o approfondire in chat?')).toBe(true);
    expect(tonyLastTonyTextOffersOpen('Aprire la pagina "Elenco Guasti"?')).toBe(true);
    expect(tonyLastTonyTextOffersOpen('Vuoi che ti apra il magazzino?')).toBe(true);
  });

  it('«dal menu puoi aprire il modulo Meteo» è un\'istruzione, non un\'offerta di apertura', () => {
    expect(tonyLastTonyTextOffersMeteoModule('Dal menu puoi aprire il modulo Meteo.')).toBe(false);
    expect(tonyLastTonyTextOffersMeteoModule('Se vuoi, dal menu apri il modulo Meteo.')).toBe(false);
    expect(tonyLastTonyTextOffersMeteoModule('Vuoi che apra il modulo Meteo?')).toBe(true);
    expect(tonyLastTonyTextOffersMeteoModule('Preferisci il modulo Meteo?')).toBe(true);
    expect(tonyResolveConfirmTurn('ok grazie', {
      lastTonyText: 'Dal menu puoi aprire il modulo Meteo.',
      tonyAdvancedActive: true,
    }).kind).not.toBe('open_meteo');
  });

  it('tonyComputeTonyOffriva vede offerta, conferma aperta e follow-up proattivo', () => {
    expect(tonyComputeTonyOffriva({
      lastTonyText: 'Vuoi aprire il modulo Meteo o approfondire in chat?',
    })).toBe(true);
    expect(tonyComputeTonyOffriva({
      lastTonyText: 'Aprire la pagina "Elenco Guasti"?',
      confirmDialogOpen: true,
    })).toBe(true);
    expect(tonyComputeTonyOffriva({
      pendingNavigation: { target: 'guasti' },
    })).toBe(true);
    expect(tonyComputeTonyOffriva({
      proactiveOfferFresh: true,
    })).toBe(true);
  });

  FRASI_CONFERMA.forEach((frase) => {
    it(`«${frase}» con offerta Meteo e Tony Avanzato → apre il modulo, non congedo né riepilogo`, () => {
      const last = 'Meteo sede: Oggi pioggia. Vuoi aprire il modulo Meteo o approfondire in chat?';
      const offriva = tonyComputeTonyOffriva({ lastTonyText: last });
      expect(offriva).toBe(true);
      expect(checkFarewellIntent(frase, { tonyHaGiaRisposto: true, tonyOffriva: offriva })).toBe(false);
      const route = tonyResolveConfirmTurn(frase, {
        lastTonyText: last,
        offeredRiassunto: true,
        tonyAdvancedActive: true,
      });
      expect(route.kind).toBe('open_meteo');
      expect(route.kind).not.toBe('farewell');
      expect(route.kind).not.toBe('riassunto');
    });

    it(`«${frase}» dopo il modulo Meteo con Tony Guida → solo cortesia, mai apertura`, () => {
      const testi = [
        'Meteo sede: Oggi pioggia. Vuoi aprire il modulo Meteo o approfondire in chat?',
        'Dal menu puoi aprire il modulo Meteo per vedere le previsioni dei prossimi giorni.',
        'Ti porto al modulo Meteo.',
        'Per le previsioni meteo usa il riquadro Meteo in dashboard: lì trovi temperatura e previsioni per la sede aziendale.',
      ];
      testi.forEach((last) => {
        expect(tonyResolveConfirmTurn(frase, { lastTonyText: last }).kind).toBe('courtesy_ack');
        expect(tonyResolveConfirmTurn(frase, { lastTonyText: last, tonyAdvancedActive: false }).kind).toBe('courtesy_ack');
      });
    });

    it(`«${frase}» con finestra conferma aperta → esegue APRI_PAGINA`, () => {
      const route = tonyResolveConfirmTurn(frase, {
        lastTonyText: 'Aprire la pagina "Elenco Guasti"?',
        confirmDialogOpen: true,
        pendingNavigation: { target: 'guasti', label: 'Elenco Guasti' },
      });
      expect(route.kind).toBe('execute_pending');
    });

    it(`«${frase}» senza proposta aperta non è un congedo`, () => {
      expect(checkFarewellIntent(frase, { tonyHaGiaRisposto: true, tonyOffriva: false })).toBe(false);
    });
  });

  it('«grazie ciao» e «basta così» restano congedo senza proposte aperte', () => {
    expect(checkFarewellIntent('grazie ciao', { tonyHaGiaRisposto: true })).toBe(true);
    expect(checkFarewellIntent('basta così', { tonyHaGiaRisposto: true })).toBe(true);
    expect(tonyResolveConfirmTurn('grazie ciao', { lastTonyText: 'Oggi è tutto in ordine.' }).kind).toBe('farewell');
    expect(tonyResolveConfirmTurn('basta così', { lastTonyText: 'Fatto.' }).kind).toBe('farewell');
    expect(tonyResolveConfirmTurn('ciao', { lastTonyText: 'Fatto.', tonyHaGiaRisposto: true }).kind).toBe('farewell');
  });

  it('con proposta aperta «ciao» da solo non chiude se c\'è conferma in sospeso', () => {
    const route = tonyResolveConfirmTurn('sì grazie', {
      confirmDialogOpen: true,
      pendingNavigation: { target: 'guasti' },
      lastTonyText: 'Aprire la pagina "Elenco Guasti"?',
    });
    expect(route.kind).toBe('execute_pending');
  });
});

import { createRequire } from 'module';
import { describe, it, expect } from 'vitest';

const require = createRequire(import.meta.url);
const { tryTonyMultiBlockQuickReply } = require('../functions/tony-multi-block-quick-reply.js');

const ctxMulti = {
  moduli_attivi: ['tony', 'magazzino', 'meteo', 'parcoMacchine'],
  dashboard: { moduli_attivi: ['tony', 'magazzino', 'meteo', 'parcoMacchine'] },
  azienda: {
    summarySottoScorta: '2 prodotti sotto scorta: Concime A.',
    prodottiSottoScorta: [{ nome: 'Concime A', giacenza: 1, sogliaMinima: 10 }],
    meteo: {
      disponibile: true,
      moduloMeteoAttivo: true,
      summaryMeteo: 'Domani pioggia leggera.',
      giorni: [{ data: '2026-06-04', pioggiaMm: 2 }],
    },
    terreni: [{ id: 't1', nome: 'Casetti' }],
  },
};

describe('tryTonyMultiBlockQuickReply', () => {
  it('scenario #8: meteo + scorte → multi_block quando meteo sync disponibile', async () => {
    const msg = "domani trattamento, ho scorte di concime basse e che meteo c'è?";
    const hit = await tryTonyMultiBlockQuickReply({
      message: msg,
      ctx: ctxMulti,
      meteoFns: {
        tryMeteoGiornoQuickReply: (m, meteo) => {
          if (/meteo/.test(m)) return meteo.summaryMeteo;
          return null;
        },
      },
    });
    expect(hit).not.toBeNull();
    expect(hit.id).toBe('multi_block');
    expect(hit.text).toMatch(/riepilogo/i);
    expect(hit.text).toMatch(/scorta|Concime/i);
  });

  it('meteo non attivo + scorte → multi_block con placeholder meteo', async () => {
    const ctxNoMeteo = {
      ...ctxMulti,
      azienda: {
        ...ctxMulti.azienda,
        meteo: { disponibile: false, moduloMeteoAttivo: false },
      },
    };
    const hit = await tryTonyMultiBlockQuickReply({
      message: "domani trattamento, ho scorte di concime basse e che meteo c'è?",
      ctx: ctxNoMeteo,
      meteoFns: {},
    });
    expect(hit).not.toBeNull();
    expect(hit.id).toBe('multi_block');
    expect(hit.text).toMatch(/modulo meteo|meteo/i);
    expect(hit.text).toMatch(/scort|Concime/i);
  });

  it('giacenze e sotto scorta non attivano il blocco meteo', async () => {
    const hit = await tryTonyMultiBlockQuickReply({
      message: 'Che giacenza ho per Gasolio Agricolo e quali prodotti sono sotto scorta?',
      ctx: {
        ...ctxMulti,
        azienda: {
          ...ctxMulti.azienda,
          meteo: { disponibile: false, moduloMeteoAttivo: false },
          prodotti: [{ id: 'p1', nome: 'Gasolio Agricolo', giacenza: 40, unitaMisura: 'L', attivo: true }],
        },
      },
      meteoFns: {},
    });
    if (hit) {
      expect(hit.text).not.toMatch(/modulo Meteo/i);
      expect(hit.text).toMatch(/Gasolio Agricolo|giacenz|scorta/i);
    } else {
      expect(hit).toBeNull();
    }
  });

  it('singolo dominio → null', async () => {
    const hit = await tryTonyMultiBlockQuickReply({
      message: 'quanto costa trinciatura?',
      ctx: ctxMulti,
      meteoFns: {},
    });
    expect(hit).toBeNull();
  });
});

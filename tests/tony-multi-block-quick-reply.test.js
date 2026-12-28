import { createRequire } from 'module';
import { describe, it, expect } from 'vitest';

const require = createRequire(import.meta.url);
const { tryTonyMultiBlockQuickReply } = require('../functions/tony-multi-block-quick-reply.js');
const { tryTonyQuickReplies } = require('../functions/tony-quick-replies.js');
const { buildSummaryScadenze } = require('../functions/tony-summary-scadenze.js');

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

  it('buildSummaryScadenze include prossimaManutenzione e oreProssimaManutenzione', () => {
    const oggi = new Date();
    oggi.setHours(0, 0, 0, 0);
    const traDieci = new Date(oggi.getTime() + 10 * 24 * 60 * 60 * 1000);
    const summary = buildSummaryScadenze(
      [],
      [
        {
          nome: 'Same Dorado 90',
          prossimaManutenzione: traDieci.toISOString().slice(0, 10),
          oreAttuali: 980,
          oreProssimaManutenzione: 1000,
        },
      ]
    );
    expect(summary).toMatch(/Same Dorado 90/);
    expect(summary).toMatch(/manutenzione/);
    expect(summary).toMatch(/1000 h/);
  });

  it('guasti aperti e manutenzioni in scadenza rispondono su entrambi', async () => {
    const ctx = {
      moduli_attivi: ['tony', 'parcoMacchine'],
      dashboard: { moduli_attivi: ['tony', 'parcoMacchine'] },
      azienda: {
        summaryScadenze: '1 mezzo con scadenze imminenti o da monitorare: Same Dorado 90 (manutenzione 28 dicembre 2026)',
        guastiAperti: [{ mezzoLabel: 'Fiat 880', gravita: 'alta', stato: 'in-attesa', macchinaNome: 'Fiat 880' }],
      },
    };
    const message = 'Quali guasti sono aperti e quali manutenzioni scadono a breve?';
    const early = tryTonyQuickReplies({ message, ctx });
    expect(early).toBeNull();

    const hit = await tryTonyMultiBlockQuickReply({
      message,
      ctx,
      meteoFns: {},
    });
    expect(hit).not.toBeNull();
    expect(hit.id).toBe('multi_block');
    expect(hit.text).toMatch(/Fiat 880|guast/i);
    expect(hit.text).toMatch(/Same Dorado 90|manutenzione/i);
  });
});

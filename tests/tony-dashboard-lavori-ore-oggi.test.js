import { describe, it, expect } from 'vitest';
import {
  tonyWantsDashboardLavoriOreOggi,
  contaLavoriOggiDaBriefing,
  sommaOreOggiNette,
  formatDashboardLavoriOreOggiReply,
  oggiIsoLocale,
  leggiRigheOreOperaiTenant,
  tryDashboardLavoriOreOggiReply,
} from '../core/js/tony/tony-dashboard-lavori-ore-oggi.js';

describe('tony dashboard lavori e ore di oggi', () => {
  it('riconosce le domande di conteggio su oggi', () => {
    expect(tonyWantsDashboardLavoriOreOggi('Quanti lavori e quante ore risultano oggi?')).toEqual({
      wantsLavori: true,
      wantsOre: true,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quanti lavori ci sono oggi e quante ore?')).toEqual({
      wantsLavori: true,
      wantsOre: true,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore e quanti lavori oggi?')).toEqual({
      wantsLavori: true,
      wantsOre: true,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore risultano oggi?')).toEqual({
      wantsLavori: false,
      wantsOre: true,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quanti lavori risultano oggi?')).toEqual({
      wantsLavori: true,
      wantsOre: false,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quanti lavori ci sono oggi?')).toEqual({
      wantsLavori: true,
      wantsOre: false,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Stato lavori oggi')).toEqual({
      wantsLavori: true,
      wantsOre: false,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore nella giornata di oggi?')).toEqual({
      wantsLavori: false,
      wantsOre: true,
    });
  });

  it('non ruba periodi diversi, comandi, meteo o elenchi', () => {
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore questa settimana?')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Segna 4 ore oggi')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Che tempo fa oggi?')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Quanti lavori ieri?')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Quanti lavori domani?')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore questo mese?')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Registra ore oggi')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Crea lavoro oggi')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Apri lavori')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Quali lavori ci sono oggi?')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Chi ha fatto le ore oggi?')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Fammi un riassunto')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore da validare oggi?')).toBe(null);
  });

  it('somma i lavori di oggi dal briefing, come il riepilogo dashboard', () => {
    expect(contaLavoriOggiDaBriefing({
      lavoriOggiAperti: 2,
      lavoriOggiSospesi: 1,
      lavoriOggiCompletati: 1,
    })).toEqual({ aperti: 2, sospesi: 1, completati: 1, totale: 4 });
    expect(contaLavoriOggiDaBriefing(null)).toEqual({
      aperti: 0, sospesi: 0, completati: 0, totale: 0,
    });
  });

  it('somma le ore nette di oggi, anche decimali, e ignora le rifiutate', () => {
    var oggi = '2026-12-25';
    var righe = [
      { data: '2026-12-25', oreNette: 4.5, stato: 'da_validare' },
      { data: '2026-12-25', oreNette: 3, stato: 'validate' },
      { data: '2026-12-25', oreNette: 8, stato: 'rifiutate' },
      { data: '2026-12-24', oreNette: 6, stato: 'validate' },
      { data: { toDate: function () { return new Date(2026, 11, 25, 8, 0, 0); } }, oreNette: 2, stato: 'validate' },
    ];
    expect(sommaOreOggiNette(righe, oggi)).toBe(9.5);
  });

  it('formatta la risposta con lavori, ore decimali e zeri', () => {
    var lavori = { aperti: 2, sospesi: 0, completati: 1, totale: 3 };
    expect(formatDashboardLavoriOreOggiReply({
      wantsLavori: true,
      wantsOre: true,
      lavori: lavori,
      ore: 14.5,
    })).toBe('Oggi risultano 3 lavori (2 aperti e 1 completato) e 14,5 ore registrate.');

    expect(formatDashboardLavoriOreOggiReply({
      wantsLavori: true,
      wantsOre: true,
      lavori: { aperti: 0, sospesi: 0, completati: 0, totale: 0 },
      ore: 0,
    })).toBe('Oggi non risultano lavori né ore registrate.');

    expect(formatDashboardLavoriOreOggiReply({
      wantsLavori: true,
      wantsOre: true,
      lavori: { aperti: 2, sospesi: 0, completati: 0, totale: 2 },
      ore: 0,
    })).toBe('Oggi risultano 2 lavori aperti e 0 ore registrate.');

    expect(formatDashboardLavoriOreOggiReply({
      wantsLavori: false,
      wantsOre: true,
      lavori: lavori,
      ore: 7,
      oreDaValidare: 2,
    })).toBe('Oggi risultano 7 ore registrate. Ci sono ancora 2 lavori con ore in attesa di validazione.');
  });

  it('nel fine settimana conta comunque il giorno locale, senza saltare sabato o domenica', () => {
    var sabato = new Date(2026, 11, 26, 10, 0, 0);
    var domenica = new Date(2026, 11, 27, 18, 0, 0);
    expect(sabato.getDay()).toBe(6);
    expect(domenica.getDay()).toBe(0);
    expect(oggiIsoLocale(sabato)).toBe('2026-12-26');
    expect(oggiIsoLocale(domenica)).toBe('2026-12-27');

    var righeSabato = [
      { data: '2026-12-26', oreNette: 5.5, stato: 'validate' },
      { data: '2026-12-25', oreNette: 8, stato: 'validate' },
    ];
    expect(sommaOreOggiNette(righeSabato, oggiIsoLocale(sabato))).toBe(5.5);

    var reply = formatDashboardLavoriOreOggiReply({
      wantsLavori: true,
      wantsOre: true,
      lavori: contaLavoriOggiDaBriefing({
        lavoriOggiAperti: 1,
        lavoriOggiSospesi: 0,
        lavoriOggiCompletati: 0,
      }),
      ore: sommaOreOggiNette(righeSabato, oggiIsoLocale(sabato)),
    });
    expect(reply).toBe('Oggi risultano 1 lavoro aperto e 5,5 ore registrate.');
  });

  it('legge oreOperai per lavoro del tenant, senza collection group', async () => {
    var chiamate = [];
    var deps = {
      db: { nome: 'db' },
      collection: function (db, ...path) {
        chiamate.push(path.join('/'));
        return { path: path.join('/') };
      },
      getDocs: async function (ref) {
        if (ref.path === 'tenants/t1/lavori') {
          return {
            docs: [
              { id: 'lav-a' },
              { id: 'lav-b' },
            ],
          };
        }
        if (ref.path === 'tenants/t1/lavori/lav-a/oreOperai') {
          return {
            docs: [
              { id: 'o1', data: function () { return { data: '2026-12-25', oreNette: 4, stato: 'validate' }; } },
            ],
          };
        }
        if (ref.path === 'tenants/t1/lavori/lav-b/oreOperai') {
          return {
            docs: [
              { id: 'o2', data: function () { return { data: '2026-12-25', oreNette: 1.5, stato: 'da_validare' }; } },
            ],
          };
        }
        return { docs: [] };
      },
    };
    var righe = await leggiRigheOreOperaiTenant('t1', deps);
    expect(chiamate).toEqual([
      'tenants/t1/lavori',
      'tenants/t1/lavori/lav-a/oreOperai',
      'tenants/t1/lavori/lav-b/oreOperai',
    ]);
    expect(sommaOreOggiNette(righe, '2026-12-25')).toBe(5.5);
  });

  it('se manca il briefing o la lettura ore fallisce, non inventa numeri', async () => {
    var senzaBriefing = await tryDashboardLavoriOreOggiReply('Quante ore risultano oggi?', {
      isDashboard: true,
      briefing: null,
      tenantId: 't1',
    });
    expect(senzaBriefing.handled).toBe(false);

    var letturaFallita = await tryDashboardLavoriOreOggiReply('Quante ore risultano oggi?', {
      isDashboard: true,
      briefing: { lavoriOggiAperti: 1, oreDaValidare: 0 },
      tenantId: 't1',
      now: new Date(2026, 11, 25),
      leggiRigheOre: async function () { throw new Error('rete'); },
    });
    expect(letturaFallita.handled).toBe(false);

    var ok = await tryDashboardLavoriOreOggiReply('Quanti lavori e quante ore risultano oggi?', {
      isDashboard: true,
      briefing: { lavoriOggiAperti: 2, lavoriOggiSospesi: 0, lavoriOggiCompletati: 1, oreDaValidare: 0 },
      tenantId: 't1',
      now: new Date(2026, 11, 26),
      leggiRigheOre: async function () {
        return [
          { data: '2026-12-26', oreNette: 6.5, stato: 'validate' },
          { data: '2026-12-25', oreNette: 3, stato: 'validate' },
        ];
      },
    });
    expect(ok.handled).toBe(true);
    expect(ok.text).toBe('Oggi risultano 3 lavori (2 aperti e 1 completato) e 6,5 ore registrate.');
  });
});

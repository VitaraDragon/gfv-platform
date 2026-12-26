import { describe, it, expect } from 'vitest';
import {
  tonyWantsDashboardLavoriOreOggi,
  contaLavoriOggiDaBriefing,
  sommaOreOggiNette,
  sommaOreOggiDettaglio,
  contaLavoriOggiDaElenco,
  formatDashboardLavoriOreOggiReply,
  oggiIsoLocale,
  leggiRigheOreOperaiTenant,
  tryDashboardLavoriOreOggiReply,
  unisciOreOperaiEAttivitaClient,
} from '../core/js/tony/tony-dashboard-lavori-ore-oggi.js';

describe('tony dashboard lavori e ore di oggi', () => {
  it('riconosce le domande di conteggio su oggi', () => {
    expect(tonyWantsDashboardLavoriOreOggi('Quanti lavori e quante ore risultano oggi?')).toMatchObject({
      wantsLavori: true,
      wantsOre: true,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quanti lavori ci sono oggi e quante ore?')).toMatchObject({
      wantsLavori: true,
      wantsOre: true,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore e quanti lavori oggi?')).toMatchObject({
      wantsLavori: true,
      wantsOre: true,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore risultano oggi?')).toMatchObject({
      wantsLavori: false,
      wantsOre: true,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quanti lavori risultano oggi?')).toMatchObject({
      wantsLavori: true,
      wantsOre: false,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quanti lavori ci sono oggi?')).toMatchObject({
      wantsLavori: true,
      wantsOre: false,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Stato lavori oggi')).toMatchObject({
      wantsLavori: true,
      wantsOre: false,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore nella giornata di oggi?')).toMatchObject({
      wantsLavori: false,
      wantsOre: true,
      wantsValidate: false,
      wantsDaValidare: false,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore validate oggi?')).toMatchObject({
      wantsOre: true,
      wantsValidate: true,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore da validare oggi?')).toMatchObject({
      wantsOre: true,
      wantsDaValidare: true,
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore risultano validate e da validare oggi?')).toMatchObject({
      wantsOre: true,
      wantsValidate: true,
      wantsDaValidare: true,
    });
    expect(tonyWantsDashboardLavoriOreOggi(
      'Quanti lavori e quante ore risultano il 25/12/2026?',
      new Date(2026, 11, 25)
    )).toMatchObject({ wantsLavori: true, wantsOre: true });
  });

  it('riconosce anche ieri, settimana e mese', () => {
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore questa settimana?', new Date(2026, 11, 26))).toMatchObject({
      wantsOre: true,
      periodo: { tipo: 'settimana' },
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quanti lavori ieri?', new Date(2026, 11, 26))).toMatchObject({
      wantsLavori: true,
      periodo: { tipo: 'ieri', from: '2026-12-25' },
    });
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore questo mese?', new Date(2026, 11, 26))).toMatchObject({
      wantsOre: true,
      periodo: { tipo: 'mese' },
    });
  });

  it('non ruba comandi, meteo o elenchi', () => {
    expect(tonyWantsDashboardLavoriOreOggi('Segna 4 ore oggi')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Che tempo fa oggi?')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Quanti lavori domani?')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Registra ore oggi')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Crea lavoro oggi')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Apri lavori')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Quali lavori ci sono oggi?')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Chi ha fatto le ore oggi?')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Fammi un riassunto')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Quante ore il 24/12/2026?', new Date(2026, 11, 25))).toMatchObject({
      wantsOre: true,
      periodo: { tipo: 'giorno', from: '2026-12-24', to: '2026-12-24' },
    });
  });

  it('somma i lavori di oggi dal briefing, come il riepilogo dashboard', () => {
    expect(contaLavoriOggiDaBriefing({
      lavoriOggiAperti: 2,
      lavoriOggiSospesi: 1,
      lavoriOggiCompletati: 1,
    })).toEqual({ aperti: 2, attivi: 2, sospesi: 1, completati: 1, totale: 4 });
    expect(contaLavoriOggiDaBriefing(null)).toEqual({
      aperti: 0, attivi: 0, sospesi: 0, completati: 0, totale: 0,
    });
    expect(contaLavoriOggiDaElenco([
      { stato: 'in_corso', dataInizio: '2026-12-25' },
      { stato: 'sospeso', dataInizio: '2026-12-25' },
      { stato: 'completato', dataInizio: '2026-12-24', dataFine: '2026-12-25' },
      { stato: 'annullato', dataInizio: '2026-12-25' },
    ], '2026-12-25')).toMatchObject({ aperti: 1, attivi: 1, sospesi: 1, completati: 1, totale: 3 });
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
    expect(sommaOreOggiDettaglio(righe, oggi)).toEqual({
      validate: 5,
      daValidare: 4.5,
      totale: 9.5,
    });
  });

  it('formatta la risposta con lavori, ore decimali e zeri', () => {
    var lavori = { aperti: 2, sospesi: 0, completati: 1, totale: 3 };
    expect(formatDashboardLavoriOreOggiReply({
      wantsLavori: true,
      wantsOre: true,
      lavori: lavori,
      ore: 14.5,
    })).toBe('Oggi risultano 3 lavori (2 attivi e 1 completato) e 14,5 ore registrate.');

    expect(formatDashboardLavoriOreOggiReply({
      wantsLavori: true,
      wantsOre: true,
      lavori: { aperti: 0, sospesi: 0, completati: 0, totale: 0 },
      ore: { validate: 0, daValidare: 0, totale: 0 },
    })).toBe('Oggi non risultano lavori e risultano 0 ore registrate (0 validate e 0 da validare).');

    expect(formatDashboardLavoriOreOggiReply({
      wantsLavori: true,
      wantsOre: true,
      lavori: { aperti: 2, sospesi: 0, completati: 0, totale: 2 },
      ore: { validate: 0, daValidare: 0, totale: 0 },
    })).toBe('Oggi risultano 2 lavori attivi e 0 ore registrate (0 validate e 0 da validare).');

    expect(formatDashboardLavoriOreOggiReply({
      wantsLavori: false,
      wantsOre: true,
      lavori: lavori,
      ore: { validate: 4, daValidare: 3, totale: 7 },
    })).toBe('Oggi risultano 7 ore registrate (4 validate e 3 da validare).');

    expect(formatDashboardLavoriOreOggiReply({
      wantsLavori: false,
      wantsOre: true,
      wantsValidate: true,
      ore: { validate: 4, daValidare: 3, totale: 7 },
    })).toBe('Oggi risultano 4 ore validate.');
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
    expect(reply).toBe('Oggi risultano 1 lavoro attivo e 5,5 ore registrate.');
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
    expect(ok.text).toBe('Oggi risultano 3 lavori (2 attivi e 1 completato) e 6,5 ore registrate (6,5 validate e 0 da validare).');

    var fuoriDashboard = await tryDashboardLavoriOreOggiReply('Quanti lavori e quante ore risultano oggi?', {
      briefing: null,
      tenantId: 't1',
      now: new Date(2026, 11, 25),
      leggiLavori: async function () {
        return [
          { stato: 'in_corso', dataInizio: '2026-12-25' },
          { stato: 'completato', dataInizio: '2026-12-25' },
        ];
      },
      leggiRigheOre: async function () {
        return [
          { data: '2026-12-25', oreNette: 4, stato: 'validate' },
          { data: '2026-12-25', oreNette: 2, stato: 'da_validare' },
        ];
      },
    });
    expect(fuoriDashboard.handled).toBe(true);
    expect(fuoriDashboard.text).toBe(
      'Oggi risultano 2 lavori (1 attivo e 1 completato) e 6 ore registrate (4 validate e 2 da validare).'
    );
  });

  it('legge lo stato completo anche in dashboard e distingue sospesi, assenza e rinviati', async () => {
    var reply = await tryDashboardLavoriOreOggiReply('Quanti lavori e quante ore risultano oggi?', {
      isDashboard: true,
      briefing: { lavoriOggiAperti: 1, lavoriOggiSospesi: 1, lavoriOggiCompletati: 0 },
      tenantId: 't1',
      now: new Date(2026, 11, 25),
      leggiLavori: async function () {
        return [
          { stato: 'in_corso', dataInizio: '2026-12-25' },
          { stato: 'sospeso', dataInizio: '2026-12-25' },
          { stato: 'sospeso_per_assenza', dataInizio: '2026-12-25' },
          { stato: 'rinviato', dataInizio: '2026-12-25' },
          { stato: 'sospeso', dataInizio: '2026-12-20' },
        ];
      },
      leggiRigheOre: async function () {
        return [];
      },
    });
    expect(reply.handled).toBe(true);
    expect(reply.text).toMatch(/1 sospeso/);
    expect(reply.text).toMatch(/sospeso per assenza/);
    expect(reply.text).toMatch(/rinviato/);
    expect(reply.text).toMatch(/giorni precedenti/);
    expect(reply.text).toMatch(/0 validate e 0 da validare/);
  });

  it('include le ore del Diario e non duplica quelle già in oreOperai', () => {
    var merged = unisciOreOperaiEAttivitaClient(
      [{ lavoroId: 'l1', data: '2026-12-25', oreNette: 4, stato: 'da_validare' }],
      [
        { lavoroId: 'l1', data: '2026-12-25', oreNette: 4 },
        { lavoroId: 'l2', data: '2026-12-25', oreNette: 3 },
      ]
    );
    expect(sommaOreOggiDettaglio(merged, '2026-12-25')).toEqual({
      validate: 3,
      daValidare: 4,
      totale: 7,
    });
  });

  it('conta lavori e ore della settimana, sabato e domenica compresi', () => {
    var periodo = { tipo: 'settimana', from: '2026-12-21', to: '2026-12-27', prefisso: 'Questa settimana' };
    var lavori = contaLavoriOggiDaElenco([
      { stato: 'in_corso', dataInizio: '2026-12-22' },
      { stato: 'completato', dataInizio: '2026-12-26', dataFine: '2026-12-26' },
    ], '2026-12-26', periodo);
    expect(lavori.totale).toBe(2);
    var ore = sommaOreOggiDettaglio([
      { data: '2026-12-26', oreNette: 5, stato: 'validate' },
      { data: '2026-12-27', oreNette: 2, stato: 'da_validare' },
      { data: '2026-12-20', oreNette: 8, stato: 'validate' },
    ], '2026-12-26', periodo);
    expect(ore).toEqual({ validate: 5, daValidare: 2, totale: 7 });
    expect(formatDashboardLavoriOreOggiReply({
      wantsLavori: true,
      wantsOre: true,
      lavori: lavori,
      ore: ore,
      periodo: periodo,
    })).toMatch(/Questa settimana risultano/);
  });
});

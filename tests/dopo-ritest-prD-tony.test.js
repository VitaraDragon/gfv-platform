/**
 * PR D dopo ritest 29/12: terreni clienti separati, sospesi per assenza,
 * sospesi/rinviati distinti, traduzione zone meteo.
 */
import { createRequire } from 'module';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const {
  terrenoConHaPerimetro,
  buildTerreniSenzaPerimetro,
  buildTrattamentiRiepilogo,
  buildConcimazioniRiepilogo,
} = require('../functions/tony-trattamenti-perimetri-context.js');
const {
  tipoSospensioneLavoro,
  contaLavoriGiorno,
  contaLavoriApertiRiepilogo,
  buildRiepilogoLavoriOreGiorno,
  formatRiepilogoLavoriOreOggiReply,
  tonyWantsRiepilogoLavoriOreOggi,
} = require('../functions/tony-riepilogo-lavori-ore-giorno.js');
const { translateRegionName } = require('../functions/meteo-alert-i18n.js');
const { isDomandaGiacenze, formatGiacenzeProdottiReply } = require('../functions/tony-giacenze-prodotti.js');
const { tryTonyQuickReplies } = require('../functions/tony-quick-replies.js');
const { filterAziendaByModuliAttivi } = require('../functions/tony-module-gate.js');

const root = process.cwd();
const indexSrc = readFileSync(join(root, 'functions/index.js'), 'utf8');

const TRIANGOLO = [
  { lat: 44.1, lng: 11.1 },
  { lat: 44.2, lng: 11.1 },
  { lat: 44.15, lng: 11.2 },
];

describe('terreni dei clienti tenuti separati', () => {
  const terreniAzienda = [
    terrenoConHaPerimetro({ id: 't1', nome: 'Vigna Collina Albana', polygonCoords: TRIANGOLO }),
    terrenoConHaPerimetro({ id: 't2', nome: 'Campo Grano Nord' }),
    terrenoConHaPerimetro({ id: 't3', nome: 'Meleto Piano' }),
  ];
  const terreniClienti = [
    terrenoConHaPerimetro({
      id: 'tc1',
      nome: 'Vigna Cliente Sangiovese',
      clienteId: 'cli-1',
    }),
    terrenoConHaPerimetro({
      id: 'tc2',
      nome: 'Oliveto Cliente',
      clienteId: 'cli-1',
      polygonCoords: TRIANGOLO,
    }),
  ];

  it('terreniSenzaPerimetro conta solo i terreni aziendali e tiene i clienti a parte', () => {
    const riepilogo = buildTerreniSenzaPerimetro(terreniAzienda, terreniClienti);
    expect(riepilogo.totale).toBe(2);
    expect(riepilogo.nomi).toEqual(['Campo Grano Nord', 'Meleto Piano']);
    expect(riepilogo.clienti).toEqual({
      totale: 1,
      nomi: ['Vigna Cliente Sangiovese'],
    });
    expect(indexSrc).toContain('buildTerreniSenzaPerimetro(terreni, terreniClienti)');
    expect(indexSrc).not.toContain('buildTerreniSenzaPerimetro([].concat(terreni, terreniClienti))');
    expect(indexSrc).toContain('azienda.terreniSenzaPerimetro.clienti');
  });

  it('il riepilogo trattamenti tiene a parte quelli sui campi dei clienti', () => {
    const riepilogo = buildTrattamentiRiepilogo({
      tipiLavoro: [{ id: 'tl-trat', nome: 'Trattamento Anticrittogamico Meccanico', categoriaId: 'cat-trat' }],
      categorie: [{ id: 'cat-trat', nome: 'Trattamenti', codice: 'trattamenti' }],
      terreni: terreniAzienda,
      terreniClienti,
      lavori: [
        {
          id: 'lav-az',
          stato: 'completato',
          tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
          terrenoId: 't1',
          dataInizio: '2026-06-10',
          miscelaPrevista: { prodotti: [{ prodotto: 'Zolfo bagnabile 80' }] },
        },
        {
          id: 'lav-cli',
          stato: 'completato',
          tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
          terrenoId: 'tc1',
          dataInizio: '2026-06-11',
          miscelaPrevista: { prodotti: [{ prodotto: 'Rame ossicloruro 50' }] },
        },
      ],
    });
    expect(riepilogo.totale).toBe(1);
    expect(riepilogo.perAnno[0].perTerreno.map((t) => t.nome)).toEqual(['Vigna Collina Albana']);
    expect(riepilogo.clienti.totale).toBe(1);
    expect(riepilogo.clienti.perAnno[0].perTerreno.map((t) => t.nome)).toEqual(['Vigna Cliente Sangiovese']);
    expect(indexSrc).toContain('azienda.trattamentiRiepilogo.clienti');
  });

  it('un lavoro senza clienteId sul terreno cliente resta tra i clienti', () => {
    const riepilogo = buildTrattamentiRiepilogo({
      tipiLavoro: [{ id: 'tl-trat', nome: 'Trattamento Anticrittogamico Meccanico', categoriaId: 'cat-trat' }],
      categorie: [{ id: 'cat-trat', nome: 'Trattamenti', codice: 'trattamenti' }],
      terreni: terreniAzienda,
      terreniClienti,
      lavori: [
        {
          id: 'lav-cli-terreno',
          stato: 'completato',
          tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
          terrenoId: 'tc1',
          dataInizio: '2026-07-18',
        },
      ],
    });
    expect(riepilogo.totale).toBe(0);
    expect(riepilogo.clienti.totale).toBe(1);
    const conc = buildConcimazioniRiepilogo({
      tipiLavoro: [{ id: 'tl-conc', nome: 'Concimazione minerale', categoriaId: 'cat-conc' }],
      categorie: [{ id: 'cat-conc', nome: 'Concimazione', codice: 'concimazione' }],
      terreni: terreniAzienda,
      terreniClienti,
      lavori: [
        {
          id: 'lav-conc-cli',
          stato: 'completato',
          tipoLavoro: 'Concimazione minerale',
          terrenoId: 'tc1',
          dataInizio: '2026-08-02',
        },
      ],
    });
    expect(conc.totale).toBe(0);
    expect(conc.clienti.totale).toBe(1);
  });

  it('senza modulo conto terzi il gate toglie i campi clienti dai riepiloghi', () => {
    const out = filterAziendaByModuliAttivi(
      {
        terreni: terreniAzienda,
        terreniClienti,
        terreniSenzaPerimetro: buildTerreniSenzaPerimetro(terreniAzienda, terreniClienti),
        trattamentiRiepilogo: {
          totale: 1,
          perAnno: [],
          perMese: [],
          clienti: { totale: 1, perAnno: [], perMese: [] },
        },
        concimazioniRiepilogo: {
          totale: 2,
          perAnno: [],
          perMese: [],
          perTerreno: [],
          clienti: { totale: 1, perAnno: [], perMese: [], perTerreno: [] },
        },
      },
      ['tony', 'vigneto']
    );
    expect(out.terreniClienti).toEqual([]);
    expect(out.terreniSenzaPerimetro).toEqual({
      totale: 2,
      nomi: ['Campo Grano Nord', 'Meleto Piano'],
      clienti: { totale: 0, nomi: [] },
    });
    expect(out.trattamentiRiepilogo.clienti).toBeUndefined();
    expect(out.trattamentiRiepilogo.totale).toBe(1);
    expect(out.concimazioniRiepilogo.clienti).toBeUndefined();
    expect(out.concimazioniRiepilogo.totale).toBe(2);
  });
});

describe('sospesi per assenza solo da in_standby', () => {
  it('un vecchio standbyCausa con assenza non classifica più il lavoro come sospeso per assenza', () => {
    expect(
      tipoSospensioneLavoro({
        stato: 'sospeso',
        standbyCausa: 'assenza_personale',
      })
    ).toBe('sospeso');
    expect(
      tipoSospensioneLavoro({
        stato: 'sospeso',
        sospensioneCausa: 'assenza operaio',
      })
    ).toBe('sospeso');
    expect(tipoSospensioneLavoro({ stato: 'in_standby', standbyCausa: 'altro' })).toBe('assenza');
    expect(tipoSospensioneLavoro({ stato: 'in_standby' })).toBe('assenza');
    expect(tipoSospensioneLavoro({ stato: 'sospeso per assenza' })).toBe('assenza');
  });

  it('sul tenant di prova restano 17 assegnati, 8 rinviati, 9 sospesi e 3 sospesi per assenza', () => {
    const lavori = [];
    for (let i = 0; i < 17; i += 1) lavori.push({ id: 'asg-' + i, stato: 'assegnato' });
    for (let i = 0; i < 8; i += 1) lavori.push({ id: 'rin-' + i, stato: 'rinviato' });
    for (let i = 0; i < 7; i += 1) lavori.push({ id: 'sos-' + i, stato: 'sospeso' });
    lavori.push({ id: 'sos-old-1', stato: 'sospeso', standbyCausa: 'assenza_personale' });
    lavori.push({ id: 'sos-old-2', stato: 'sospeso', sospensioneCausa: 'assenza' });
    lavori.push({ id: 'stb-1', stato: 'in_standby', standbyCausa: 'assenza_personale' });
    lavori.push({ id: 'stb-2', stato: 'in_standby' });
    lavori.push({ id: 'stb-3', stato: 'in_standby', standbyCausa: 'assenza' });

    const riepilogo = contaLavoriApertiRiepilogo(lavori);
    expect(riepilogo.assegnati).toBe(17);
    expect(riepilogo.rinviati).toBe(8);
    expect(riepilogo.sospesiSemplici).toBe(9);
    expect(riepilogo.sospesiPerAssenza).toBe(3);
    expect(riepilogo.totaleAperti).toBe(37);
  });
});

describe('sospesi e rinviati separati', () => {
  const giorno = '2026-12-29';

  it('contaLavoriGiorno non somma i rinviati dentro i sospesi', () => {
    const lavori = [
      { id: 'a', stato: 'in_corso', dataInizio: giorno },
      { id: 's', stato: 'sospeso', dataInizio: giorno },
      { id: 'r', stato: 'rinviato', dataInizio: giorno },
      { id: 'p', stato: 'in_standby', dataInizio: giorno },
    ];
    expect(contaLavoriGiorno(lavori, giorno)).toMatchObject({
      attivi: 1,
      sospesi: 2,
      sospesiSemplici: 1,
      sospesiPerAssenza: 1,
      rinviati: 1,
      totale: 4,
    });
  });

  it('la frase dei giorni precedenti distingue sospesi e rinviati', () => {
    const lavori = [{ id: 'oggi', stato: 'in_corso', dataInizio: giorno }];
    for (let i = 0; i < 12; i += 1) {
      lavori.push({ id: 's-' + i, stato: 'sospeso', dataInizio: '2026-12-20' });
    }
    for (let i = 0; i < 8; i += 1) {
      lavori.push({ id: 'r-' + i, stato: 'rinviato', dataInizio: '2026-12-21' });
    }
    const parsed = tonyWantsRiepilogoLavoriOreOggi('quanti lavori ci sono oggi?', giorno);
    const reply = formatRiepilogoLavoriOreOggiReply(
      parsed,
      buildRiepilogoLavoriOreGiorno(lavori, [], giorno)
    );
    expect(reply).toMatch(/12 lavori sospesi e 8 lavori rinviati dei giorni precedenti/);
    expect(reply).not.toMatch(/20 lavori sospesi dei giorni precedenti/);
  });
});

describe('traduzione zone meteo', () => {
  it('traduce Plains e le altre parole generiche delle zone', () => {
    expect(translateRegionName('Plains')).toBe('Pianura');
    expect(translateRegionName('PLAINS')).toBe('Pianura');
    expect(translateRegionName('Hills')).toBe('Colline');
    expect(translateRegionName('Mountains')).toBe('Montagne');
    expect(translateRegionName('Coast')).toBe('Costa');
    expect(translateRegionName('Emilian Plains')).toBe('Emilian Pianura');
    expect(translateRegionName('Tuscan Hills')).toBe('Tuscan Colline');
    expect(translateRegionName('Ligurian Coast')).toBe('Ligurian Costa');
    expect(translateRegionName('Central Mountains')).toBe('Centrale Montagne');
    expect(translateRegionName('Emilian Apennines')).toBe('Appennino emiliano');
  });
});

describe('regressione magazzino e lavoriApertiRiepilogo', () => {
  const prodotti = [
    { id: 'n1', nome: 'Nitrato ammonico', categoria: 'fertilizzanti', giacenza: 120, unitaMisura: 'kg', attivo: true },
    { id: 'r1', nome: 'Rame ossicloruro 50', categoria: 'fitofarmaci', giacenza: 44, unitaMisura: 'kg', attivo: true },
  ];
  const ctxMagazzino = {
    azienda: { prodotti },
    moduli_attivi: ['magazzino', 'tony'],
    dashboard: { moduli_attivi: ['magazzino', 'tony'] },
  };

  it('le domande di magazzino restano sul fast-path giacenze', () => {
    expect(isDomandaGiacenze('Quanto nitrato ammonico abbiamo in magazzino?', prodotti)).toBe(true);
    const hit = tryTonyQuickReplies({
      message: 'Quanto nitrato ammonico abbiamo in magazzino?',
      ctx: ctxMagazzino,
    });
    expect(hit).not.toBeNull();
    expect(hit.id).toBe('query_giacenze_prodotti');
    expect(hit.text).toMatch(/Nitrato ammonico: 120 kg/);
    expect(formatGiacenzeProdottiReply('Quanto nitrato ammonico abbiamo in magazzino?', prodotti, { prodotti })).toMatch(
      /Nitrato ammonico: 120 kg/
    );
  });

  it('lavoriApertiRiepilogo resta il conteggio completo', () => {
    const lavori = [
      { id: 'a1', stato: 'assegnato' },
      { id: 'a2', stato: 'assegnato' },
      { id: 'r1', stato: 'rinviato' },
      { id: 's1', stato: 'sospeso' },
      { id: 'c1', stato: 'completato' },
    ];
    const riepilogo = contaLavoriApertiRiepilogo(lavori);
    expect(riepilogo.totaleAperti).toBe(4);
    expect(riepilogo.assegnati).toBe(2);
    expect(riepilogo.rinviati).toBe(1);
    expect(riepilogo.sospesiSemplici).toBe(1);
    expect(indexSrc).toContain('azienda.lavoriApertiRiepilogo.totaleAperti');
  });
});

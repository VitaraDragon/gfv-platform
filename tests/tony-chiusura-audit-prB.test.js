/**
 * Chiusura audit PR B: Tony trattamenti eseguiti e terreni senza perimetro.
 * Prefisso tony- così la suite sim:tony:vitest esegue questi casi in CI.
 */
import { createRequire } from 'module';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const {
  haPerimetroDaCoords,
  terrenoConHaPerimetro,
  buildTerreniSenzaPerimetro,
  buildTrattamentiRiepilogo,
  buildConcimazioniRiepilogo,
} = require('../functions/tony-trattamenti-perimetri-context.js');
const { sliceContextAziendaToTier } = require('../functions/tony-context-tier.js');
const { classifyTonyIntentShadow } = require('../functions/tony-intent-router.js');
const { isDomandaGiacenze, formatGiacenzeProdottiReply } = require('../functions/tony-giacenze-prodotti.js');
const { tryTonyQuickReplies } = require('../functions/tony-quick-replies.js');
const { contaLavoriApertiRiepilogo } = require('../functions/tony-riepilogo-lavori-ore-giorno.js');
const { filterAziendaByModuliAttivi } = require('../functions/tony-module-gate.js');

const root = process.cwd();
const indexSrc = readFileSync(join(root, 'functions/index.js'), 'utf8');

const TRIANGOLO = [
  { lat: 44.1, lng: 11.1 },
  { lat: 44.2, lng: 11.1 },
  { lat: 44.15, lng: 11.2 },
];

const tipiLavoro = [
  { id: 'tl-trat', nome: 'Trattamento Anticrittogamico Meccanico', categoriaId: 'cat-trat' },
  { id: 'tl-conc', nome: 'Concimazione minerale', categoriaId: 'cat-conc' },
];
const categorie = [
  { id: 'cat-trat', nome: 'Trattamenti', codice: 'trattamenti' },
  { id: 'cat-conc', nome: 'Concimazione', codice: 'concimazione' },
];

const terreni = [
  { id: 't-albana', nome: 'Vigna Collina Albana', polygonCoords: TRIANGOLO },
  { id: 't-melo', nome: 'Meleto Piano', polygonCoords: TRIANGOLO },
  { id: 't-grano', nome: 'Campo Grano Nord' },
  { id: 't-orto', nome: 'Orto Basso', polygonCoords: [{ lat: 1, lng: 1 }, { lat: 2, lng: 2 }] },
  { id: 't-senza', nome: 'Podere Senza Mappa', polygonCoords: [] },
];

function riepilogoFixture() {
  return buildTrattamentiRiepilogo({
    tipiLavoro,
    categorie,
    terreni,
    recordVigneto: [
      {
        impianto: { id: 'v1', terrenoId: 't-albana', nome: 'Albana' },
        trattamento: {
          id: 'tv1',
          lavoroId: 'lav-v1',
          data: '2026-05-10',
          prodotti: [{ prodotto: 'Zolfo bagnabile 80' }],
        },
      },
      {
        impianto: { id: 'v1', terrenoId: 't-albana' },
        trattamento: {
          id: 'tv2',
          data: '2026-06-02',
          prodotti: [{ prodotto: 'Rame ossicloruro 50' }],
        },
      },
      {
        impianto: { id: 'v1', terrenoId: 't-albana' },
        trattamento: {
          id: 'tv-conc',
          data: '2026-04-01',
          tipoTrattamento: 'fertilizzante',
          prodotti: [{ prodotto: 'Nitrato ammonico' }],
        },
      },
      {
        impianto: { id: 'v1', terrenoId: 't-albana' },
        trattamento: {
          id: 'tv-old',
          data: '2025-07-01',
          prodotti: [{ prodotto: 'Zolfo bagnabile 80' }],
        },
      },
    ],
    recordFrutteto: [
      {
        impianto: { id: 'f1', terrenoId: 't-melo' },
        trattamento: {
          id: 'tf1',
          lavoroId: 'lav-f1',
          data: '2026-05-20',
          prodotti: [{ prodotto: 'Insetticida Melo' }],
        },
      },
    ],
    recordSeminativo: [
      {
        id: 'ts1',
        terrenoId: 't-grano',
        lavoroId: 'lav-s1',
        data: '2026-04-18',
        prodotti: [{ prodotto: 'Diserbante Grano' }],
      },
      {
        id: 'ts-conc',
        terrenoId: 't-grano',
        lavoroId: 'lav-s-conc',
        tipoLavoro: 'Concimazione minerale',
        data: '2026-03-10',
        prodotti: [{ prodotto: 'Urea 46%' }],
      },
    ],
    recordOrticole: [
      {
        id: 'to1',
        terrenoId: 't-orto',
        data: '2026-07-04',
        prodotti: [{ prodotto: 'Rame orto' }],
      },
    ],
    lavori: [
      {
        id: 'lav-v1',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-albana',
        dataInizio: '2026-05-10',
      },
      {
        id: 'lav-f1',
        stato: 'completato_da_approvare',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-melo',
        dataInizio: '2026-05-20',
      },
      {
        id: 'lav-s1',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-grano',
        dataInizio: '2026-04-18',
      },
      {
        id: 'lav-s-conc',
        stato: 'completato',
        tipoLavoro: 'Concimazione minerale',
        terrenoId: 't-grano',
        dataInizio: '2026-03-10',
      },
      {
        id: 'lav-aperto',
        stato: 'assegnato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-albana',
        dataInizio: '2026-08-01',
      },
      {
        id: 'lav-solo',
        stato: 'completato',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-albana',
        terrenoNome: 'Vigna Collina Albana',
        dataInizio: '2026-08-12',
        miscelaPrevista: { prodotti: [{ prodotto: 'Zolfo bagnabile 80' }] },
      },
    ],
    attivita: [
      {
        id: 'att-orto',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-orto',
        data: '2026-07-20',
      },
    ],
  });
}

describe('haPerimetro e terreniSenzaPerimetro', () => {
  it('segna haPerimetro false senza polygonCoords o con meno di 3 punti', () => {
    expect(haPerimetroDaCoords(undefined)).toBe(false);
    expect(haPerimetroDaCoords([])).toBe(false);
    expect(haPerimetroDaCoords([{ lat: 1, lng: 1 }, { lat: 2, lng: 2 }])).toBe(false);
    expect(haPerimetroDaCoords(TRIANGOLO)).toBe(true);

    const senza = terrenoConHaPerimetro({ id: 'a', nome: 'Campo Grano Nord' });
    expect(senza.haPerimetro).toBe(false);
    expect(senza.polygonCoords).toBeUndefined();

    const corto = terrenoConHaPerimetro({
      id: 'b',
      nome: 'Orto Basso',
      polygonCoords: [{ lat: 1, lng: 1 }, { lat: 2, lng: 2 }],
    });
    expect(corto.haPerimetro).toBe(false);
    expect(corto.polygonCoords).toBeUndefined();

    const ok = terrenoConHaPerimetro({ id: 'c', nome: 'Vigna Collina Albana', polygonCoords: TRIANGOLO });
    expect(ok.haPerimetro).toBe(true);
    expect(ok.polygonCoords).toBeUndefined();
  });

  it('espone terreniSenzaPerimetro con totale e nomi esatti', () => {
    const mapped = terreni.map((t) => terrenoConHaPerimetro(t));
    const riepilogo = buildTerreniSenzaPerimetro(mapped);
    expect(riepilogo.totale).toBe(3);
    expect(riepilogo.nomi).toEqual(['Campo Grano Nord', 'Orto Basso', 'Podere Senza Mappa']);
  });
});

describe('trattamentiRiepilogo sulle 4 colture', () => {
  it('conta il 2026 per terreno, solo eseguiti, senza duplicati e senza concimazioni', () => {
    const riepilogo = riepilogoFixture();
    const anno2026 = riepilogo.perAnno.find((a) => a.anno === '2026');
    expect(anno2026).toBeTruthy();

    const albana = anno2026.perTerreno.find((t) => t.nome === 'Vigna Collina Albana');
    expect(albana).toBeTruthy();
    // 2 schede vigneto 2026 + 1 lavoro eseguito senza scheda; esclusi concime, 2025, lavoro assegnato, duplicato lav-v1
    expect(albana.totale).toBe(3);
    expect(albana.ultimoTrattamento.data).toBe('2026-08-12');
    expect(albana.prodottiPrincipali).toEqual(expect.arrayContaining(['Zolfo bagnabile 80', 'Rame ossicloruro 50']));

    const melo = anno2026.perTerreno.find((t) => t.nome === 'Meleto Piano');
    expect(melo.totale).toBe(1);

    const grano = anno2026.perTerreno.find((t) => t.nome === 'Campo Grano Nord');
    expect(grano.totale).toBe(1);

    const orto = anno2026.perTerreno.find((t) => t.nome === 'Orto Basso');
    // scheda orticola + attività eseguita senza scheda
    expect(orto.totale).toBe(2);

    expect(anno2026.perTerreno.some((t) => (t.prodottiPrincipali || []).includes('Nitrato ammonico'))).toBe(false);
    expect(anno2026.perTerreno.some((t) => (t.prodottiPrincipali || []).includes('Urea 46%'))).toBe(false);

    const anno2025 = riepilogo.perAnno.find((a) => a.anno === '2025');
    expect(anno2025.perTerreno.find((t) => t.nome === 'Vigna Collina Albana').totale).toBe(1);
  });

  it('espone perMese e tiene le concimazioni separate dai trattamenti', () => {
    const tratt = riepilogoFixture();
    expect(Array.isArray(tratt.perMese)).toBe(true);
    expect(tratt.perMese.some((m) => m.mese === '2026-08')).toBe(true);
    const conc = buildConcimazioniRiepilogo({
      tipiLavoro,
      categorie,
      terreni,
      recordVigneto: [
        {
          impianto: { id: 'v1', terrenoId: 't-albana' },
          trattamento: {
            id: 'tv-conc',
            data: '2026-04-01',
            tipoTrattamento: 'fertilizzante',
            prodotti: [{ prodotto: 'Nitrato ammonico' }],
          },
        },
      ],
      lavori: [
        {
          id: 'lav-s-conc',
          stato: 'completato',
          tipoLavoro: 'Concimazione minerale',
          terrenoId: 't-grano',
          dataInizio: '2026-03-10',
        },
      ],
    });
    expect(conc.totale).toBe(2);
    expect(tratt.perAnno.find((a) => a.anno === '2026').perTerreno.some((t) => (t.prodottiPrincipali || []).includes('Nitrato ammonico'))).toBe(false);
  });
});

describe('contesto Tony domanda mista', () => {
  it('nel contesto T3 restano trattamentiRiepilogo e terreniSenzaPerimetro', () => {
    const mapped = terreni.map((t) => terrenoConHaPerimetro(t));
    const azienda = {
      terreni: mapped.filter((t) => t.haPerimetro || t.nome),
      terreniSenzaPerimetro: buildTerreniSenzaPerimetro(mapped),
      trattamentiRiepilogo: riepilogoFixture(),
      lavoriApertiRiepilogo: { totaleAperti: 4 },
    };
    const sliced = sliceContextAziendaToTier(azienda, 'T3');
    expect(sliced.trattamentiRiepilogo).toBeTruthy();
    expect(sliced.concimazioniRiepilogo).toBeUndefined();
    expect(sliced.terreniSenzaPerimetro).toEqual({
      totale: 3,
      nomi: ['Campo Grano Nord', 'Orto Basso', 'Podere Senza Mappa'],
      clienti: { totale: 0, nomi: [] },
    });
    expect(sliced.lavoriApertiRiepilogo).toEqual({ totaleAperti: 4 });

    const t2 = sliceContextAziendaToTier(azienda, 'T2');
    expect(t2.lavoriApertiRiepilogo).toEqual({ totaleAperti: 4 });
    expect(t2.trattamentiRiepilogo).toBeUndefined();
    expect(t2.terreniSenzaPerimetro).toBeUndefined();

    const domanda =
      'Quanti trattamenti abbiamo fatto nel 2026 su Vigna Collina Albana e quali terreni non hanno ancora il perimetro disegnato?';
    const intent = classifyTonyIntentShadow({
      message: domanda,
      ctx: { moduli_attivi: ['tony', 'vigneto'], dashboard: { moduli_attivi: ['tony', 'vigneto'] } },
    });
    expect(['T3', 'T4']).toContain(intent.tierUsed);
  });

  it('le istruzioni di sistema citano i campi reali e vietano risposte generiche', () => {
    expect(indexSrc).toContain('azienda.trattamentiRiepilogo');
    expect(indexSrc).toContain('azienda.trattamentiRiepilogo.perMese');
    expect(indexSrc).toContain('azienda.concimazioniRiepilogo');
    expect(indexSrc).toContain('azienda.terreniSenzaPerimetro');
    expect(indexSrc).toMatch(/Non rispondere in modo generico/);
    expect(indexSrc).toContain('polygonCoords');
    expect(indexSrc).toContain('terrenoId');
  });
});

describe('regressione magazzino e lavori aperti', () => {
  const prodotti = [
    { id: 'n1', nome: 'Nitrato ammonico', categoria: 'fertilizzanti', giacenza: 120, unitaMisura: 'kg', attivo: true },
    { id: 'r1', nome: 'Rame ossicloruro 50', categoria: 'fitofarmaci', giacenza: 44, unitaMisura: 'kg', attivo: true },
  ];
  const ctxMagazzino = {
    azienda: { prodotti },
    moduli_attivi: ['magazzino', 'tony'],
    dashboard: { moduli_attivi: ['magazzino', 'tony'] },
  };

  it('mantiene il fast-path delle vere domande di giacenza', () => {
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

  it('non tratta i trattamenti come domanda di magazzino', () => {
    const message =
      'Quanti trattamenti abbiamo fatto nel 2026 su Vigna Collina Albana e quali terreni non hanno ancora il perimetro disegnato?';
    expect(isDomandaGiacenze(message, prodotti)).toBe(false);
    const hit = tryTonyQuickReplies({ message, ctx: ctxMagazzino });
    expect(hit == null || hit.id !== 'query_giacenze_prodotti').toBe(true);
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
    expect(indexSrc).toContain('azienda.lavoriApertiRiepilogo.totaleAperti');
  });

  it('il gate moduli non toglie i riepiloghi trattamenti e perimetri aziendali', () => {
    const mapped = terreni.map((t) => terrenoConHaPerimetro(t));
    const out = filterAziendaByModuliAttivi(
      {
        terreni: mapped,
        terreniSenzaPerimetro: buildTerreniSenzaPerimetro(mapped),
        trattamentiRiepilogo: riepilogoFixture(),
        prodotti,
      },
      ['tony', 'vigneto']
    );
    expect(out.trattamentiRiepilogo).toBeTruthy();
    expect(out.terreniSenzaPerimetro.totale).toBe(3);
    expect(out.prodotti).toEqual([]);
  });
});

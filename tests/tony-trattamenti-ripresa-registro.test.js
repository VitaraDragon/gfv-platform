/**
 * Tony: padri chiusi dalla ripresa, semine e prodotti del riepilogo trattamenti/concimazioni.
 * Prefisso tony- così la suite sim:tony:vitest esegue questi casi in CI.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const {
  aggregaTrattamentiEseguiti,
  aggregaConcimazioniEseguite,
  buildTrattamentiRiepilogo,
  buildConcimazioniRiepilogo,
  isPadreChiusoSenzaLavoro,
  fetchScarichiPerPadriChiusi,
} = require('../functions/tony-trattamenti-perimetri-context.js');

const root = process.cwd();
const indexSrc = readFileSync(join(root, 'functions/index.js'), 'utf8');

const tipiLavoro = [
  { id: 'tl-trat', nome: 'Trattamento Anticrittogamico Meccanico', categoriaId: 'cat-trat' },
  { id: 'tl-trat-sem', nome: 'Trattamento seminativo', categoriaId: 'cat-trat' },
  { id: 'tl-conc', nome: 'Concimazione minerale', categoriaId: 'cat-conc' },
  { id: 'tl-conc-sem', nome: 'Concimazione seminativo', categoriaId: 'cat-conc' },
  { id: 'tl-conc-mec', nome: 'Concimazione meccanica a pieno campo', categoriaId: 'cat-conc' },
  { id: 'tl-semina', nome: 'Semina mais', categoriaId: 'cat-semina' },
  { id: 'tl-semina-conc', nome: 'Semina e concimazione', categoriaId: 'cat-semina' },
];
const categorie = [
  { id: 'cat-trat', nome: 'Trattamenti', codice: 'trattamenti' },
  { id: 'cat-conc', nome: 'Concimazione', codice: 'concimazione' },
  { id: 'cat-semina', nome: 'Semina e Piantagione', codice: 'semina_piantagione' },
];
const terreni = [
  { id: 't-albana', nome: 'Vigna Collina Albana' },
  { id: 't-melo', nome: 'Meleto Piano' },
  { id: 't-grano', nome: 'Campo Grano Nord' },
  { id: 't-orto', nome: 'Orto Basso' },
];
const terreniClienti = [{ id: 'tc1', nome: 'Vigna Cliente Sangiovese', clienteId: 'cli-1' }];

function baseFonti(extra = {}) {
  return {
    tipiLavoro,
    categorie,
    terreni,
    terreniClienti,
    recordVigneto: [],
    recordFrutteto: [],
    recordSeminativo: [],
    recordOrticole: [],
    lavori: [],
    attivita: [],
    prodotti: [
      { id: 'urea', nome: 'UREA 46%', categoria: 'fertilizzanti' },
      { id: 'zolfo', nome: 'Zolfo bagnabile 80', categoria: 'fitofarmaci' },
      { id: 'gas', nome: 'GASOLIO AGRICOLO', categoria: 'carburante' },
      { id: 'seme', nome: 'Semente mais', categoria: 'sementi' },
    ],
    movimenti: [],
    movimentiCaricati: true,
    ...extra,
  };
}

function padreRipresa(opts) {
  const padreId = opts.padreId || 'padre-1';
  const ripresaId = opts.ripresaId || 'rip-1';
  return {
    padre: {
      id: padreId,
      stato: 'completato',
      tipoLavoro: opts.tipoLavoro || 'Trattamento Anticrittogamico Meccanico',
      terrenoId: opts.terrenoId || 't-albana',
      dataInizio: opts.dataPadre || '2026-07-10',
      completatoTramiteRipresaId: ripresaId,
      superficieEseguitaPrimaRipresa: opts.haPadre,
      magazzinoMovimentoIds: opts.movIds || [],
      miscelaPrevista: opts.miscelaPadre,
    },
    ripresa: {
      id: ripresaId,
      stato: 'completato',
      tipoLavoro: opts.tipoLavoro || 'Trattamento Anticrittogamico Meccanico',
      terrenoId: opts.terrenoId || 't-albana',
      dataInizio: opts.dataRipresa || '2026-07-18',
      ripresaDaLavoroId: padreId,
      miscelaPrevista: opts.miscelaRipresa || { prodotti: [{ prodotto: 'Zolfo bagnabile 80' }] },
    },
  };
}

describe('padri chiusi dalla ripresa', () => {
  it('padre a 0 ha + ripresa conta 1, sulle 4 colture e sui campi clienti', () => {
    const coppie = [
      { fonte: 'vigneto', terrenoId: 't-albana', padreId: 'p-v', ripresaId: 'r-v' },
      { fonte: 'frutteto', terrenoId: 't-melo', padreId: 'p-f', ripresaId: 'r-f' },
      { fonte: 'seminativo', terrenoId: 't-grano', padreId: 'p-s', ripresaId: 'r-s' },
      { fonte: 'orticole', terrenoId: 't-orto', padreId: 'p-o', ripresaId: 'r-o' },
      { fonte: 'vigneto', terrenoId: 'tc1', padreId: 'p-c', ripresaId: 'r-c' },
    ];
    coppie.forEach((caso) => {
      const { padre, ripresa } = padreRipresa({
        padreId: caso.padreId,
        ripresaId: caso.ripresaId,
        terrenoId: caso.terrenoId,
        haPadre: 0,
      });
      const scheda = {
        id: 'sch-' + caso.padreId,
        lavoroId: caso.padreId,
        terrenoId: caso.terrenoId,
        data: '2026-07-10',
        prodotti: [{ prodotto: 'Zolfo bagnabile 80' }],
      };
      const fonti = baseFonti({
        lavori: [padre, ripresa],
        recordVigneto:
          caso.fonte === 'vigneto'
            ? [{ impianto: { id: 'v1', terrenoId: caso.terrenoId }, trattamento: scheda }]
            : [],
        recordFrutteto:
          caso.fonte === 'frutteto'
            ? [{ impianto: { id: 'f1', terrenoId: caso.terrenoId }, trattamento: scheda }]
            : [],
        recordSeminativo: caso.fonte === 'seminativo' ? [scheda] : [],
        recordOrticole: caso.fonte === 'orticole' ? [scheda] : [],
      });
      const righe = aggregaTrattamentiEseguiti(fonti);
      expect(righe).toHaveLength(1);
      expect(righe[0].data).toBe('2026-07-18');
      const riepilogo = buildTrattamentiRiepilogo(fonti);
      if (caso.terrenoId === 'tc1') {
        expect(riepilogo.totale).toBe(0);
        expect(riepilogo.clienti.totale).toBe(1);
      } else {
        expect(riepilogo.totale).toBe(1);
        expect(riepilogo.clienti.totale).toBe(0);
      }
    });
  });

  it('padre a 1,9 ha + ripresa restano entrambi', () => {
    const { padre, ripresa } = padreRipresa({ haPadre: 1.9 });
    const fonti = baseFonti({ lavori: [padre, ripresa] });
    expect(aggregaTrattamentiEseguiti(fonti)).toHaveLength(2);
    expect(buildTrattamentiRiepilogo(fonti).totale).toBe(2);
  });

  it('padre a 0 ha con scarico reale resta; solo gasolio resta fuori', () => {
    const reale = padreRipresa({ padreId: 'p-urea', ripresaId: 'r-urea', haPadre: 0, movIds: ['mov-urea'] });
    const fontiReale = baseFonti({
      lavori: [reale.padre, reale.ripresa],
      movimenti: [
        { id: 'mov-urea', lavoroId: 'p-urea', tipo: 'uscita', prodottoId: 'urea', prodotto: 'UREA 46%', quantita: 20 },
      ],
    });
    expect(isPadreChiusoSenzaLavoro(reale.padre, fontiReale)).toBe(false);
    expect(aggregaTrattamentiEseguiti(fontiReale)).toHaveLength(2);

    const gasolio = padreRipresa({ padreId: 'p-gas', ripresaId: 'r-gas', haPadre: 0, movIds: ['mov-gas'] });
    const fontiGas = baseFonti({
      lavori: [gasolio.padre, gasolio.ripresa],
      movimenti: [
        {
          id: 'mov-gas',
          lavoroId: 'p-gas',
          tipo: 'uscita',
          origineCarburante: 'pieno',
          prodottoId: 'gas',
          prodotto: 'GASOLIO AGRICOLO',
          quantita: 12,
        },
      ],
    });
    expect(isPadreChiusoSenzaLavoro(gasolio.padre, fontiGas)).toBe(true);
    const righeGas = aggregaTrattamentiEseguiti(fontiGas);
    expect(righeGas).toHaveLength(1);
    expect(righeGas[0].data).toBe('2026-07-18');
  });

  it('superficie assente equivale a 0 ha; la concimazione segue la stessa regola', () => {
    const { padre, ripresa } = padreRipresa({
      tipoLavoro: 'Concimazione minerale',
      haPadre: undefined,
      miscelaRipresa: { prodotti: [{ prodotto: 'UREA 46%' }] },
    });
    delete padre.superficieEseguitaPrimaRipresa;
    const fonti = baseFonti({
      lavori: [padre, ripresa],
      recordVigneto: [
        {
          impianto: { id: 'v1', terrenoId: 't-albana' },
          trattamento: {
            id: 'sch-conc',
            lavoroId: padre.id,
            data: '2026-07-10',
            tipoTrattamento: 'fertilizzante',
            prodotti: [{ prodotto: 'UREA 46%' }],
          },
        },
      ],
    });
    expect(aggregaConcimazioniEseguite(fonti)).toHaveLength(1);
    expect(buildConcimazioniRiepilogo(fonti).totale).toBe(1);
    expect(aggregaTrattamentiEseguiti(fonti)).toHaveLength(0);
  });

  it('lavoro annullato resta assente anche con scheda', () => {
    const fonti = baseFonti({
      lavori: [
        {
          id: 'lav-annullato',
          stato: 'annullato',
          tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
          terrenoId: 't-albana',
          dataInizio: '2026-07-22',
        },
      ],
      recordVigneto: [
        {
          impianto: { id: 'v1', terrenoId: 't-albana' },
          trattamento: {
            id: 'sch-ann',
            lavoroId: 'lav-annullato',
            data: '2026-07-22',
            prodotti: [{ prodotto: 'Rame' }],
          },
        },
      ],
    });
    expect(aggregaTrattamentiEseguiti(fonti)).toHaveLength(0);
  });

  it('un trattamento completato senza ripresa resta contato', () => {
    const fonti = baseFonti({
      lavori: [
        {
          id: 'lav-ok',
          stato: 'completato',
          tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
          terrenoId: 't-albana',
          dataInizio: '2026-08-12',
          miscelaPrevista: { prodotti: [{ prodotto: 'Zolfo bagnabile 80' }] },
        },
      ],
    });
    expect(aggregaTrattamentiEseguiti(fonti)).toHaveLength(1);
  });
});

describe('semine e tipi sul seminativo', () => {
  it('Semina mais resta esclusa; concimazioni sul seminativo restano', () => {
    const fonti = baseFonti({
      lavori: [
        {
          id: 'lav-semina',
          stato: 'completato',
          tipoLavoro: 'Semina mais',
          terrenoId: 't-grano',
          dataInizio: '2026-04-10',
          miscelaPrevista: { prodotti: [{ prodotto: 'Semente mais' }] },
        },
        {
          id: 'lav-conc-sem',
          stato: 'completato',
          tipoLavoro: 'Concimazione seminativo',
          terrenoId: 't-grano',
          dataInizio: '2026-04-12',
          miscelaPrevista: { prodotti: [{ prodotto: 'UREA 46%' }] },
        },
        {
          id: 'lav-conc-mec',
          stato: 'completato',
          tipoLavoro: 'Concimazione meccanica a pieno campo',
          terrenoId: 't-grano',
          dataInizio: '2026-04-14',
          miscelaPrevista: { prodotti: [{ prodotto: 'UREA 46%' }] },
        },
        {
          id: 'lav-trat-sem',
          stato: 'completato',
          tipoLavoro: 'Trattamento seminativo',
          terrenoId: 't-grano',
          dataInizio: '2026-05-02',
          miscelaPrevista: { prodotti: [{ prodotto: 'Zolfo bagnabile 80' }] },
        },
      ],
    });
    expect(aggregaTrattamentiEseguiti(fonti).map((r) => r.data)).toEqual(['2026-05-02']);
    const conc = aggregaConcimazioniEseguite(fonti);
    expect(conc).toHaveLength(2);
    expect(conc.map((r) => r.data).sort()).toEqual(['2026-04-12', '2026-04-14']);
  });

  it('Semina e concimazione conta una volta tra le concimazioni', () => {
    const fonti = baseFonti({
      lavori: [
        {
          id: 'lav-combo',
          stato: 'completato',
          tipoLavoro: 'Semina e concimazione',
          terrenoId: 't-grano',
          dataInizio: '2026-04-20',
          miscelaPrevista: { prodotti: [{ prodotto: 'Semente mais' }, { prodotto: 'UREA 46%' }] },
        },
      ],
    });
    expect(aggregaTrattamentiEseguiti(fonti)).toHaveLength(0);
    const conc = aggregaConcimazioniEseguite(fonti);
    expect(conc).toHaveLength(1);
    expect(conc[0].prodotti).toEqual(['UREA 46%']);
  });
});

describe('prodotti elencati senza gasolio e sementi', () => {
  it('toglie gasolio, carburanti e sementi e tiene fitofarmaci e concimi', () => {
    const fonti = baseFonti({
      lavori: [
        {
          id: 'lav-mix',
          stato: 'completato',
          tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
          terrenoId: 't-albana',
          dataInizio: '2026-06-01',
          miscelaPrevista: {
            prodotti: [
              { prodotto: 'GASOLIO AGRICOLO' },
              { prodotto: 'Zolfo bagnabile 80' },
              { prodotto: 'Semente mais' },
            ],
          },
        },
        {
          id: 'lav-conc-mix',
          stato: 'completato',
          tipoLavoro: 'Concimazione minerale',
          terrenoId: 't-grano',
          dataInizio: '2026-06-02',
          miscelaPrevista: {
            prodotti: [{ prodotto: 'UREA 46%' }, { prodotto: 'GASOLIO AGRICOLO' }],
          },
        },
      ],
      recordSeminativo: [
        {
          id: 'ts-mix',
          terrenoId: 't-grano',
          data: '2026-06-03',
          prodotti: [{ prodotto: 'Diserbante' }, { prodotto: 'Gasolio' }, { prodotto: 'Sementi grano' }],
        },
      ],
    });
    const tratt = aggregaTrattamentiEseguiti(fonti);
    const prodottiTratt = tratt.flatMap((r) => r.prodotti);
    expect(prodottiTratt).toEqual(expect.arrayContaining(['Zolfo bagnabile 80', 'Diserbante']));
    expect(prodottiTratt.some((p) => /gasolio|sement/i.test(p))).toBe(false);
    const conc = aggregaConcimazioniEseguite(fonti);
    expect(conc[0].prodotti).toEqual(['UREA 46%']);
  });
});

describe('lettura magazzino solo per padri candidati', () => {
  it('index.js carica i campi ripresa e fetchScarichiPerPadriChiusi', () => {
    expect(indexSrc).toContain('completatoTramiteRipresaId');
    expect(indexSrc).toContain('superficieEseguitaPrimaRipresa');
    expect(indexSrc).toContain('fetchScarichiPerPadriChiusi');
    expect(indexSrc).toContain('movimentiCaricati');
  });

  it('senza padri a 0 ha non legge movimentiMagazzino', async () => {
    const calls = [];
    const db = {
      collection(name) {
        calls.push(name);
        throw new Error('non deve leggere');
      },
    };
    const out = await fetchScarichiPerPadriChiusi(db, 'az1', [
      { id: 'lav-ok', stato: 'completato', tipoLavoro: 'Trattamento' },
    ]);
    expect(out).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('legge solo il tenant e i movimenti del padre candidato', async () => {
    const docs = {
      'mov-urea': { lavoroId: 'p-urea', tipo: 'uscita', prodotto: 'UREA 46%', prodottoId: 'urea' },
    };
    const paths = [];
    const db = {
      collection(name) {
        paths.push(name);
        return {
          doc(tenantId) {
            paths.push(tenantId);
            return {
              collection(sub) {
                paths.push(sub);
                return {
                  doc(id) {
                    return {
                      async get() {
                        const data = docs[id];
                        return { exists: !!data, id, data: () => data };
                      },
                    };
                  },
                  where(field, _op, value) {
                    return {
                      async get() {
                        const rows = Object.entries(docs)
                          .filter(([, data]) => data[field] === value)
                          .map(([id, data]) => ({ id, data: () => data }));
                        return { docs: rows };
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
    };
    const out = await fetchScarichiPerPadriChiusi(db, 'az1', [
      {
        id: 'p-urea',
        stato: 'completato',
        completatoTramiteRipresaId: 'r1',
        superficieEseguitaPrimaRipresa: 0,
        magazzinoMovimentoIds: ['mov-urea'],
      },
      {
        id: 'p-ha',
        stato: 'completato',
        completatoTramiteRipresaId: 'r2',
        superficieEseguitaPrimaRipresa: 1.9,
      },
    ]);
    expect(paths.every((p) => p === 'tenants' || p === 'az1' || p === 'movimentiMagazzino')).toBe(true);
    expect(paths).toContain('az1');
    expect(out).toHaveLength(1);
    expect(out[0].prodotto).toBe('UREA 46%');
  });
});

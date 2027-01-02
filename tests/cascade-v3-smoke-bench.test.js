/**
 * Smoke v3: filtri cascata, semafori dashboard, CV attrezzi.
 * Dataset dimensioni demo-max plausibili; verifica risultati e lavoro svolto.
 * I tempi restano in benchmarks/cascade-v3.bench.js (npm run bench:cascade).
 */
import { describe, it, expect, vi } from 'vitest';
import {
  filterTipiLavoroByCategoria,
  filterTipiLavoroVendemmia,
  extractColtureUnicheFromTerreni,
  coltureDisponibiliPerCategoria,
  getSottocategorieForParent,
  isCategoriaRaccolta,
  terrenoHaColturaVite,
} from '../core/js/lavoro-cascade-filters.js';
import {
  attrezziCompatibiliConTrattoreCv,
  filterAttrezziDropdownCompatibili,
} from '../core/js/macchine-cv-compat.js';
import { localizeMeteoAlert } from '../core/config/meteo-alert-i18n.js';
import { addDaysFromToday } from '../simulator/lib/seed-parco-macchine-details.js';

vi.mock('../core/js/dashboard-data.js', () => {
  function calcolaAlertAffitto(dataScadenza) {
    if (!dataScadenza) return { colore: null, testo: '', giorni: null };
    const oggi = new Date();
    oggi.setHours(0, 0, 0, 0);
    const scadenza = dataScadenza instanceof Date ? dataScadenza : new Date(dataScadenza);
    scadenza.setHours(0, 0, 0, 0);
    const giorniRimanenti = Math.ceil((scadenza - oggi) / (1000 * 60 * 60 * 24));
    const mesiRimanenti = giorniRimanenti / 30;
    if (giorniRimanenti < 0) {
      return { colore: 'grey', testo: 'Scaduto', giorni: giorniRimanenti, mesi: null };
    }
    if (giorniRimanenti <= 30) {
      return { colore: 'red', testo: `${giorniRimanenti} giorni`, giorni: giorniRimanenti, mesi: mesiRimanenti };
    }
    if (giorniRimanenti <= 180) {
      return { colore: 'yellow', testo: `~${Math.floor(mesiRimanenti)} mesi`, giorni: giorniRimanenti, mesi: mesiRimanenti };
    }
    return { colore: 'green', testo: `~${Math.floor(mesiRimanenti)} mesi`, giorni: giorniRimanenti, mesi: mesiRimanenti };
  }
  return {
    calcolaAlertAffitto,
    formattaDataScadenza: (d) => new Date(d).toLocaleDateString('it-IT'),
    loadLavoriDaPianificareCount: async () => 0,
    countOreDaValidareManager: async () => 0,
  };
});

vi.mock('../core/js/dashboard-counts-snapshot.js', () => ({
  getDashboardCountsSnapshot: () => null,
  ORE_READY_EVENT: 'dashboard-ore-ready',
}));

vi.mock('../core/js/dashboard-perf.js', () => ({
  dashboardPerfAsync: async (_label, fn) => fn(),
}));

import {
  calcolaUrgenzaData,
  fetchInArrivoItems,
  fetchScadenzeAmministrazioneItems,
} from '../core/js/dashboard-deadlines.js';

const COLTURE = ['Grano tenero', 'Mais', 'Vite da Vino', 'Vite da Tavola', 'Olivo', 'Soia'];

function buildDemoDataset() {
  const categorie = [
    { id: 'cat-lav', nome: 'Lavorazione del Terreno' },
    { id: 'cat-rac', nome: 'Raccolta' },
    { id: 'cat-tratt', nome: 'Trattamenti' },
  ];
  const sottoMap = new Map([
    ['cat-lav', [
      { id: 'sub-gen', nome: 'Generale', parentId: 'cat-lav' },
      { id: 'sub-file', nome: 'Tra le File', parentId: 'cat-lav' },
    ]],
    ['cat-rac', [
      { id: 'sub-rman', nome: 'Raccolta Manuale', parentId: 'cat-rac' },
      { id: 'sub-rmec', nome: 'Raccolta Meccanica', parentId: 'cat-rac' },
    ]],
    ['cat-tratt', [{ id: 'sub-fit', nome: 'Fitosanitari', parentId: 'cat-tratt' }]],
  ]);

  const tipi = [];
  for (let i = 0; i < 120; i++) {
    const subKeys = ['sub-gen', 'sub-file', 'sub-rman', 'sub-rmec', 'sub-fit'];
    const subId = subKeys[i % subKeys.length];
    const isVendemmia = (subId === 'sub-rman' || subId === 'sub-rmec') && i % 3 === 0;
    tipi.push({
      id: `tipo-${i}`,
      nome: isVendemmia
        ? `Vendemmia ${subId === 'sub-rman' ? 'Manuale' : 'Meccanica'}`
        : `Lavoro demo ${i}`,
      categoriaId: subId,
      sottocategoriaId: subId,
    });
  }

  const terreni = Array.from({ length: 48 }, (_, i) => ({
    id: `t-${i}`,
    nome: `Campo ${i}`,
    coltura: COLTURE[i % COLTURE.length],
    tipoPossesso: i % 7 === 0 ? 'affitto' : 'proprieta',
    dataScadenzaAffitto: i % 7 === 0 ? addDaysFromToday((i % 4) * 60 - 10) : null,
  }));

  const trattori = Array.from({ length: 8 }, (_, i) => ({
    id: `tr-${i}`,
    nome: `Trattore ${50 + i * 10}`,
    cavalli: 50 + i * 10,
    tipoMacchina: 'trattore',
    oreAttuali: 1200 + i * 20,
    oreProssimaManutenzione: 1230 + i * 15,
    prossimaManutenzione: addDaysFromToday(10 + i * 5),
  }));

  const attrezzi = Array.from({ length: 35 }, (_, i) => ({
    id: `at-${i}`,
    nome: `Attrezzo ${i}`,
    cavalliMinimiRichiesti: 30 + (i % 5) * 15,
    stato: i % 11 === 0 ? 'dismesso' : 'disponibile',
  }));

  const kmBase = 45000;
  const flotta = Array.from({ length: 6 }, (_, i) => ({
    id: `fl-${i}`,
    nome: `Furgone ${i}`,
    tipoMacchina: 'furgone',
    kmAttuali: kmBase + i * 2000,
    kmProssimaManutenzione: kmBase + i * 2000 + (i === 1 ? -500 : 800),
    prossimaManutenzione: addDaysFromToday(i === 2 ? -2 : 20 + i),
    prossimaRevisione: addDaysFromToday(i === 0 ? -5 : 30 + i * 10),
    prossimaAssicurazione: addDaysFromToday(i === 3 ? 5 : 90 + i * 20),
  }));

  return { categorie, sottoMap, tipi, terreni, trattori, attrezzi, flotta, kmBase };
}

function makeMockDeps(collections) {
  const stato = { getDocs: 0, percorsi: [], righeLette: 0 };
  const deps = {
    db: {},
    collection: (_db, path) => ({ path }),
    getDocs: async (ref) => {
      stato.getDocs += 1;
      stato.percorsi.push(ref.path);
      return {
        forEach: (fn) => {
          (collections[ref.path] || []).forEach((row) => {
            fn({
              id: row.id,
              data: () => {
                stato.righeLette += 1;
                return row.data;
              },
            });
          });
        },
      };
    },
    stato,
  };
  return deps;
}

function avvolgiElenco(elenco) {
  const stato = { letture: 0 };
  const wrapped = new Proxy(elenco, {
    get(target, prop, receiver) {
      if (typeof prop === 'string' && /^[0-9]+$/.test(prop)) stato.letture += 1;
      return Reflect.get(target, prop, receiver);
    },
  });
  return { wrapped, stato };
}

function avvolgiMappa(mappa) {
  const stato = { letture: 0 };
  const wrapped = new Proxy(mappa, {
    get(target, prop, receiver) {
      if (prop === 'get') {
        return (chiave) => {
          stato.letture += 1;
          return target.get(chiave);
        };
      }
      if (prop === 'entries' || prop === Symbol.iterator) {
        return () => {
          stato.letture += target.size;
          return prop === 'entries' ? target.entries() : target[Symbol.iterator]();
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  return { wrapped, stato };
}

function tipiLavoroDemo(quanti) {
  const tipi = [];
  for (let i = 0; i < quanti; i++) {
    const subKeys = ['sub-gen', 'sub-file', 'sub-rman', 'sub-rmec', 'sub-fit'];
    const subId = subKeys[i % subKeys.length];
    const isVendemmia = (subId === 'sub-rman' || subId === 'sub-rmec') && i % 3 === 0;
    tipi.push({
      id: `tipo-${i}`,
      nome: isVendemmia
        ? `Vendemmia ${subId === 'sub-rman' ? 'Manuale' : 'Meccanica'}`
        : `Lavoro demo ${i}`,
      categoriaId: subId,
      sottocategoriaId: subId,
    });
  }
  return tipi;
}

function attrezziDemo(quanti) {
  return Array.from({ length: quanti }, (_, i) => ({
    id: `at-${i}`,
    nome: `Attrezzo ${i}`,
    cavalliMinimiRichiesti: 30 + (i % 5) * 15,
    stato: i % 11 === 0 ? 'dismesso' : 'disponibile',
  }));
}

function terreniDemo(quanti) {
  return Array.from({ length: quanti }, (_, i) => ({
    id: `t-${i}`,
    nome: `Campo ${i}`,
    coltura: COLTURE[i % COLTURE.length],
    tipoPossesso: i % 7 === 0 ? 'affitto' : 'proprieta',
    dataScadenzaAffitto: i % 7 === 0 ? addDaysFromToday((i % 4) * 60 - 10) : null,
  }));
}

function expectCrescitaProporzionale(base, doppio, quadruplo, etichetta) {
  expect(base, etichetta).toBeGreaterThan(0);
  expect(doppio, `${etichetta}: con dati doppi il lavoro deve restare proporzionale`).toBeGreaterThan(base);
  expect(quadruplo, `${etichetta}: con dati quadrupli il lavoro deve restare proporzionale`).toBeGreaterThan(doppio);
  expect(doppio, `${etichetta}: scansione ripetuta sui dati doppi`).toBeLessThan(base * 3);
  expect(quadruplo, `${etichetta}: scansione ripetuta sui dati quadrupli`).toBeLessThan(base * 6);
}

describe('cascade v3 smoke — catena integrata demo-max', () => {
  const ds = buildDemoDataset();

  it('terreni → colture → filtro categoria coltura coerente', () => {
    const colture = extractColtureUnicheFromTerreni(ds.terreni);
    expect(colture.length).toBe(COLTURE.length);

    const perCat = {
      'cat-vite': [{ nome: 'Vite da Vino' }, { nome: 'Vite da Tavola' }],
      'cat-cereali': [{ nome: 'Grano tenero' }, { nome: 'Mais' }, { nome: 'Soia' }],
    };
    const vite = coltureDisponibiliPerCategoria('cat-vite', perCat);
    expect(vite.every((c) => c.includes('Vite'))).toBe(true);
    expect(colture.filter((c) => c.includes('Vite')).sort()).toEqual(vite);
  });

  it('categoria lavoro → tipi → vendemmia su terreno vite', () => {
    const terrenoVite = ds.terreni.find((t) => t.coltura === 'Vite da Vino');
    expect(terrenoHaColturaVite(terrenoVite)).toBe(true);
    expect(isCategoriaRaccolta('cat-rac', ds.categorie, ds.sottoMap)).toBe(true);

    const tipiRaccolta = filterTipiLavoroByCategoria(
      'cat-rac',
      ds.tipi,
      ds.categorie,
      ds.sottoMap
    );
    expect(tipiRaccolta.length).toBeGreaterThan(0);

    const vendemmia = filterTipiLavoroVendemmia(tipiRaccolta, {
      isRaccolta: true,
      isTerrenoVite: true,
    });
    expect(vendemmia.length).toBeGreaterThan(0);
    expect(vendemmia.every((t) => /vendemmia/i.test(t.nome))).toBe(true);
  });

  it('trattore CV → attrezzi dropdown (8 trattori × 35 attrezzi)', () => {
    for (const tr of ds.trattori) {
      const compat = filterAttrezziDropdownCompatibili(tr, ds.attrezzi);
      expect(compat.every((a) => a.stato !== 'dismesso')).toBe(true);
      const cv = Number(tr.cavalli);
      expect(compat.every((a) => cv >= (Number(a.cavalliMinimiRichiesti) || 0))).toBe(true);
    }
    const tr50 = ds.trattori[0];
    const tr100 = ds.trattori[5];
    expect(
      filterAttrezziDropdownCompatibili(tr50, ds.attrezzi).length
    ).toBeLessThan(filterAttrezziDropdownCompatibili(tr100, ds.attrezzi).length);
  });

  it('semafori dashboard — fetch parco + affitti senza errori e colori attesi', async () => {
    const affitti = ds.terreni.filter((t) => t.tipoPossesso === 'affitto');
    const deps = makeMockDeps({
      'tenants/sim_smoke/terreni': affitti.map((t) => ({ id: t.id, data: t })),
      'tenants/sim_smoke/macchine': [...ds.trattori, ...ds.flotta].map((m) => ({
        id: m.id,
        data: m,
      })),
    });

    const inArrivo = await fetchInArrivoItems(
      'sim_smoke',
      { hasManodopera: false, hasContoTerzi: false, availableModules: ['parcoMacchine'] },
      deps
    );
    const scadenze = await fetchScadenzeAmministrazioneItems(
      'sim_smoke',
      ['parcoMacchine'],
      deps
    );

    expect(inArrivo.length).toBeGreaterThan(0);
    expect(scadenze.length).toBeGreaterThan(0);

    const coloriInArrivo = new Set(inArrivo.map((it) => it.colore));
    expect(coloriInArrivo.has('black') || coloriInArrivo.has('red')).toBe(true);

    const affittoItems = scadenze.filter((it) => it.tipoLabel === 'Affitto');
    expect(affittoItems.length).toBe(affitti.length);
    expect(new Set(affittoItems.map((it) => it.colore)).size).toBeGreaterThan(1);

    expect(calcolaUrgenzaData(addDaysFromToday(-1)).colore).toBe('black');
    expect(calcolaUrgenzaData(addDaysFromToday(3)).colore).toBe('red');
  });

  it('meteo i18n — campione alert non in inglese', () => {
    const samples = [
      { event: 'Extreme high temperature', sender_name: 'MeteoAlarm Italy' },
      { event: 'Wind', description: 'Strong wind gusts expected' },
    ];
    for (const s of samples) {
      const out = localizeMeteoAlert(s);
      expect(out.event).toBeTruthy();
      expect(out.event.toLowerCase()).not.toMatch(/^extreme high temperature$/);
    }
  });
});

describe('cascade v3 — lavoro dei filtri e della dashboard', () => {
  const ds = buildDemoDataset();

  it('l’agricoltore sceglie la raccolta: il filtro dei tipi legge i lavori in modo proporzionale', () => {
    const misura = (quanti) => {
      const { wrapped, stato } = avvolgiElenco(tipiLavoroDemo(quanti));
      const last = filterTipiLavoroByCategoria('cat-rac', wrapped, ds.categorie, ds.sottoMap);
      return { last, letture: stato.letture };
    };
    const base = misura(120);
    const doppio = misura(240);
    const quadruplo = misura(480);
    expect(base.last.length).toBeGreaterThan(0);
    expectCrescitaProporzionale(base.letture, doppio.letture, quadruplo.letture, 'tipi di lavoro per la vendemmia');
  });

  it('scelta dell’attrezzo per la vendemmia: il filtro CV legge gli attrezzi in modo proporzionale', () => {
    const tr = ds.trattori[3];
    const misura = (quanti) => {
      const { wrapped, stato } = avvolgiElenco(attrezziDemo(quanti));
      const last = filterAttrezziDropdownCompatibili(tr, wrapped);
      return { last, letture: stato.letture };
    };
    const base = misura(35);
    const doppio = misura(70);
    const quadruplo = misura(140);
    expect(base.last.length).toBeGreaterThan(0);
    expect(base.last.every((a) => a.stato !== 'dismesso')).toBe(true);
    expectCrescitaProporzionale(base.letture, doppio.letture, quadruplo.letture, 'attrezzi compatibili');
  });

  it('colture dai campi: ogni terreno viene letto una volta, anche raddoppiando i campi', () => {
    const misura = (quanti) => {
      const { wrapped, stato } = avvolgiElenco(terreniDemo(quanti));
      const last = extractColtureUnicheFromTerreni(wrapped);
      return { last, letture: stato.letture };
    };
    const base = misura(48);
    const doppio = misura(96);
    const quadruplo = misura(192);
    expect(base.last.length).toBe(COLTURE.length);
    expectCrescitaProporzionale(base.letture, doppio.letture, quadruplo.letture, 'colture dai terreni');
  });

  it('sottocategorie della lavorazione: la lettura resta fissa anche con più categorie', () => {
    const misura = (extra) => {
      const mappa = new Map(ds.sottoMap);
      for (let i = 0; i < extra; i += 1) {
        mappa.set(`cat-extra-${i}`, [{ id: `sub-extra-${i}`, nome: `Altra ${i}`, parentId: `cat-extra-${i}` }]);
      }
      const { wrapped, stato } = avvolgiMappa(mappa);
      const last = getSottocategorieForParent('cat-lav', wrapped);
      return { last, letture: stato.letture };
    };
    const base = misura(0);
    const doppio = misura(ds.sottoMap.size);
    const quadruplo = misura(ds.sottoMap.size * 3);
    expect(base.last.length).toBe(2);
    expect(doppio.last.length).toBe(2);
    expect(quadruplo.last.length).toBe(2);
    expect(base.letture).toBeGreaterThan(0);
    expect(doppio.letture).toBe(base.letture);
    expect(quadruplo.letture).toBe(base.letture);
  });

  it('scadenze della dashboard: letture fisse per ciclo e dati restituiti', async () => {
    const ciclo = async (fattore) => {
      const terreni = terreniDemo(48 * fattore);
      const affitti = terreni.filter((t) => t.tipoPossesso === 'affitto');
      const macchine = [
        ...Array.from({ length: 8 * fattore }, (_, i) => ({
          id: `tr-${i}`,
          nome: `Trattore ${50 + (i % 8) * 10}`,
          cavalli: 50 + (i % 8) * 10,
          tipoMacchina: 'trattore',
          oreAttuali: 1200 + i * 20,
          oreProssimaManutenzione: 1230 + i * 15,
          prossimaManutenzione: addDaysFromToday(10 + (i % 8) * 5),
        })),
        ...Array.from({ length: 6 * fattore }, (_, i) => ({
          id: `fl-${i}`,
          nome: `Furgone ${i}`,
          tipoMacchina: 'furgone',
          kmAttuali: 45000 + i * 2000,
          kmProssimaManutenzione: 45000 + i * 2000 + (i % 6 === 1 ? -500 : 800),
          prossimaManutenzione: addDaysFromToday(i % 6 === 2 ? -2 : 20 + (i % 6)),
          prossimaRevisione: addDaysFromToday(i % 6 === 0 ? -5 : 30 + (i % 6) * 10),
          prossimaAssicurazione: addDaysFromToday(i % 6 === 3 ? 5 : 90 + (i % 6) * 20),
        })),
      ];
      const deps = makeMockDeps({
        'tenants/sim_smoke/terreni': affitti.map((t) => ({ id: t.id, data: t })),
        'tenants/sim_smoke/macchine': macchine.map((m) => ({ id: m.id, data: m })),
      });
      const inArrivo = await fetchInArrivoItems(
        'sim_smoke',
        { hasManodopera: false, hasContoTerzi: false, availableModules: ['parcoMacchine'] },
        deps
      );
      const dopoInArrivo = deps.stato.getDocs;
      const scadenze = await fetchScadenzeAmministrazioneItems('sim_smoke', ['parcoMacchine'], deps);
      return {
        inArrivo,
        scadenze,
        affitti,
        getDocs: deps.stato.getDocs,
        getDocsDopoInArrivo: dopoInArrivo,
        righeLette: deps.stato.righeLette,
        percorsi: deps.stato.percorsi.slice(),
      };
    };

    const base = await ciclo(1);
    const secondo = await ciclo(1);
    const doppio = await ciclo(2);
    const quadruplo = await ciclo(4);

    expect(base.getDocs).toBe(2);
    expect(base.getDocsDopoInArrivo).toBe(1);
    expect(secondo.getDocs).toBe(base.getDocs);
    expect(doppio.getDocs).toBe(base.getDocs);
    expect(quadruplo.getDocs).toBe(base.getDocs);
    expect(base.percorsi).toEqual([
      'tenants/sim_smoke/macchine',
      'tenants/sim_smoke/terreni',
    ]);

    expect(base.inArrivo.length).toBeGreaterThan(0);
    expect(base.scadenze.length).toBeGreaterThan(0);
    expect(base.inArrivo.every((it) => it.titolo && it.tipoLabel && it.colore)).toBe(true);
    expect(base.scadenze.every((it) => it.titolo && it.tipoLabel && it.colore)).toBe(true);
    const affittoItems = base.scadenze.filter((it) => it.tipoLabel === 'Affitto');
    expect(affittoItems.length).toBe(base.affitti.length);
    expect(new Set(affittoItems.map((it) => it.colore)).size).toBeGreaterThan(1);
    expect(base.inArrivo.some((it) => it.tipoLabel === 'Manutenzione' || it.tipoLabel === 'Manutenzione ore' || it.tipoLabel === 'Tagliando km')).toBe(true);

    expectCrescitaProporzionale(base.righeLette, doppio.righeLette, quadruplo.righeLette, 'righe lette dalla dashboard');
  });

  it('catena vendemmia: sottocategoria, tipo lavoro e attrezzo restano proporzionali ai dati', () => {
    const misura = (fattore) => {
      const tipi = avvolgiElenco(tipiLavoroDemo(120 * fattore));
      const attrezzi = avvolgiElenco(attrezziDemo(35 * fattore));
      const terreni = terreniDemo(48 * fattore);
      const terreno = terreni.find((t) => t.coltura.includes('Vite'));
      const trattore = ds.trattori[4];
      getSottocategorieForParent('cat-rac', ds.sottoMap);
      const tipiRaccolta = filterTipiLavoroByCategoria('cat-rac', tipi.wrapped, ds.categorie, ds.sottoMap);
      const vendemmia = filterTipiLavoroVendemmia(tipiRaccolta, {
        isRaccolta: true,
        isTerrenoVite: terrenoHaColturaVite(terreno),
      });
      const compat = filterAttrezziDropdownCompatibili(trattore, attrezzi.wrapped);
      attrezziCompatibiliConTrattoreCv(trattore, attrezzi.wrapped);
      return {
        vendemmia,
        compat,
        lavoro: tipi.stato.letture + attrezzi.stato.letture,
      };
    };
    const base = misura(1);
    const doppio = misura(2);
    const quadruplo = misura(4);
    expect(base.vendemmia.length).toBeGreaterThan(0);
    expect(base.vendemmia.every((t) => /vendemmia/i.test(t.nome))).toBe(true);
    expect(base.compat.length).toBeGreaterThan(0);
    expectCrescitaProporzionale(base.lavoro, doppio.lavoro, quadruplo.lavoro, 'catena vendemmia');
  });
});

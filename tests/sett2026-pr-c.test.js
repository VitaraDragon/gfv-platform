/**
 * PR-C settimana dicembre 2026: Statistiche, Impegni, messaggi campo, link conto terzi.
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

vi.mock('../core/services/firebase-service.js', () => ({
  getDoc: vi.fn(async () => ({ exists: () => false, data: () => ({}) })),
  doc: vi.fn((...args) => ({ path: args.filter((x) => typeof x === 'string').join('/') })),
  getDocs: vi.fn(async () => ({ docs: [], forEach() {} })),
  collection: vi.fn((...args) => ({ path: args.filter((x) => typeof x === 'string').join('/') })),
  getAppInstance: () => ({}),
  getAuthInstance: () => ({ currentUser: null }),
  getDb: () => ({})
}));

vi.mock('../core/js/firebase-emulator-dev.js', () => ({
  shouldUseFirebaseEmulator: () => false
}));

import {
  invalidateStatisticheMacchineCache,
  loadRighePanoramica,
  loadStatistiche,
  loadStatisticheMacchineSnapshot
} from '../core/js/statistiche-controller.js';
import { totaleOrePanoramica } from '../core/js/statistiche-panoramica-ore.js';
import {
  buildImpegniGiornoSnapshot,
  IMPEGNO_STATO_ASSENTE,
  IMPEGNO_STATO_IMPEGNATO,
  IMPEGNO_STATO_LIBERO,
  IMPEGNO_STATO_PRESTATO,
  IMPEGNO_STATO_SOSTITUTO
} from '../core/services/manodopera-impegni-giorno-logic.js';
import { syncMezziLavoroCampo, syncPienoCampoSection } from '../core/mobile/js/pieno-campo-ui.js';
import { getDoc } from '../core/services/firebase-service.js';
import {
  applyRegistroLavoriLinks,
  collegaClickRegistroLavoriInAttesa,
  registroLavoriHref
} from '../core/config/manodopera-diario-gate.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const PERIODO_ESTATE = { dataDa: '2026-07-01', dataA: '2026-09-30' };
const PERIODO_AGOSTO = { dataDa: '2026-08-01', dataA: '2026-08-31' };

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function oreDoc(id, dataIso, oreNette, extra = {}) {
  return {
    id,
    data: () => ({
      data: dataIso,
      oreNette,
      stato: 'validate',
      ...extra
    })
  };
}

function makeStatisticheDeps({
  hasManodopera = true,
  oreByLavoro = null,
  holdGetDocs = null
} = {}) {
  const getDocsCalls = [];
  const lavoriDocs = [
    {
      id: 'L-potatura',
      data: () => ({
        terrenoId: 't-sangiovese',
        tipoLavoro: 'potatura',
        dataInizio: new Date(2026, 6, 10)
      })
    },
    {
      id: 'L-trinciatura',
      data: () => ({
        terrenoId: 't-oliveto',
        tipoLavoro: 'trinciatura',
        dataInizio: new Date(2026, 7, 8)
      })
    }
  ];
  const oreMap = oreByLavoro || {
    'L-potatura': [
      oreDoc('o-luglio', '2026-07-18', 10),
      oreDoc('o-agosto', '2026-08-12', 8)
    ],
    'L-trinciatura': [
      oreDoc('o-agosto-trincia', '2026-08-20', 4),
      oreDoc('o-settembre', '2026-09-05', 6)
    ]
  };

  const deps = {
    db: {},
    collection: (...args) => ({ path: args.join('/') }),
    query: (ref) => ref,
    where: () => ({}),
    doc: (...args) => ({ path: args.join('/') }),
    getDoc: async () => ({
      exists: () => true,
      data: () => ({ modules: hasManodopera ? ['manodopera'] : ['vigneto'] })
    }),
    getDocs: async (ref) => {
      getDocsCalls.push(ref);
      if (holdGetDocs) await holdGetDocs(ref, getDocsCalls.length);
      const path = String(ref.path || '');
      if (path.includes('/lavori') && !path.includes('oreOperai')) {
        return { docs: lavoriDocs };
      }
      if (path.includes('oreOperai')) {
        const lavoroId = path.split('/lavori/')[1]?.split('/')[0];
        return { docs: oreMap[lavoroId] || [] };
      }
      if (path.includes('terreni')) {
        return {
          docs: [
            { id: 't-sangiovese', data: () => ({ nome: 'Sangiovese' }) },
            { id: 't-oliveto', data: () => ({ nome: 'Oliveto' }) },
            { id: 't-cliente', data: () => ({ nome: 'Campo cliente', clienteId: 'c1' }) }
          ]
        };
      }
      return { docs: [] };
    }
  };
  return { deps, getDocsCalls };
}

function oreNette(righe) {
  return totaleOrePanoramica(righe);
}

function htmlCampo() {
  document.body.innerHTML = `
    <p id="mezzi-lavoro-campo" hidden></p>
    <section id="inline-pieno-section" hidden>
      <p id="pieno-mezzo-label"></p>
      <select id="pieno-prodotto"><option value=""></option></select>
      <input id="pieno-data" type="date">
      <small id="pieno-status"></small>
    </section>
    <div id="ore-sovrapposizione-msg" hidden></div>
  `;
}

beforeEach(() => {
  invalidateStatisticheMacchineCache();
  htmlCampo();
});

afterEach(() => {
  invalidateStatisticheMacchineCache();
  vi.restoreAllMocks();
});

describe('punto 1 — Statistiche riquadri ore e attività', () => {
  test('cambio da 01/07–30/09/2026 ad agosto: la risposta estate arrivata per ultima non copre agosto', async () => {
    const holdEstate = deferred();
    let wave = 0;
    const { deps, getDocsCalls } = makeStatisticheDeps({
      holdGetDocs: async () => {
        if (wave === 1) await holdEstate.promise;
      }
    });
    const diario = vi.fn(async () => []);

    wave = 1;
    const estateP = loadRighePanoramica(PERIODO_ESTATE, diario, 'az-poderi', deps);
    for (let i = 0; i < 20 && getDocsCalls.length === 0; i += 1) {
      await Promise.resolve();
    }
    wave = 2;
    const agostoP = loadRighePanoramica(PERIODO_AGOSTO, diario, 'az-poderi', deps);
    const agostoSubito = await agostoP;
    expect(oreNette(agostoSubito)).toBe(12);

    holdEstate.resolve();
    const estate = await estateP;
    expect(oreNette(estate)).toBe(28);

    const agostoDopo = await loadRighePanoramica(PERIODO_AGOSTO, diario, 'az-poderi', deps);
    expect(oreNette(agostoDopo)).toBe(12);
    expect(agostoDopo.every((r) => String(r.data).startsWith('2026-08'))).toBe(true);
  });

  test('due richieste dello stesso periodo condividono la lettura', async () => {
    const { deps, getDocsCalls } = makeStatisticheDeps();
    const diario = vi.fn(async () => []);
    const [a, b] = await Promise.all([
      loadRighePanoramica(PERIODO_AGOSTO, diario, 'az-poderi', deps),
      loadRighePanoramica(PERIODO_AGOSTO, diario, 'az-poderi', deps)
    ]);
    expect(oreNette(a)).toBe(12);
    expect(oreNette(b)).toBe(12);
    const lavoriGets = getDocsCalls.filter((r) => {
      const p = String(r.path || '');
      return p.includes('/lavori') && !p.includes('oreOperai');
    });
    expect(lavoriGets.length).toBe(1);
  });

  test('caricamento di un solo periodo agosto resta 12 ore', async () => {
    const { deps } = makeStatisticheDeps();
    const righe = await loadRighePanoramica(PERIODO_AGOSTO, async () => [], 'az-poderi', deps);
    expect(oreNette(righe)).toBe(12);
    expect(righe).toHaveLength(2);
  });

  test('niente doppio conteggio se il diario è già coperto dal lavoro', async () => {
    const { deps } = makeStatisticheDeps();
    const diario = async () => ([
      { id: 'd1', data: '2026-08-12', oreNette: 8, lavoroId: 'L-potatura', tipoLavoro: 'potatura', terrenoId: 't-sangiovese' },
      { id: 'd2', data: '2026-08-15', oreNette: 3, tipoLavoro: 'zappatura', terrenoId: 't-sangiovese' }
    ]);
    const righe = await loadRighePanoramica(PERIODO_AGOSTO, diario, 'az-poderi', deps);
    expect(oreNette(righe)).toBe(15);
    expect(righe.filter((r) => r.id === 'd1')).toHaveLength(0);
    expect(righe.some((r) => r.id === 'd2')).toBe(true);
  });

  test('filtro terreno e tipo lavoro restano applicati', async () => {
    const { deps } = makeStatisticheDeps();
    const diario = async () => ([
      { id: 'd-olivo', data: '2026-08-15', oreNette: 2, tipoLavoro: 'trinciatura', terrenoId: 't-oliveto' }
    ]);
    const soloSangiovese = await loadRighePanoramica(
      { ...PERIODO_AGOSTO, terrenoId: 't-sangiovese' },
      diario,
      'az-poderi',
      deps
    );
    expect(soloSangiovese.every((r) => r.terrenoId === 't-sangiovese')).toBe(true);
    expect(oreNette(soloSangiovese)).toBe(8);

    const soloTrincia = await loadRighePanoramica(
      { ...PERIODO_AGOSTO, tipoLavoro: 'trinciatura' },
      diario,
      'az-poderi',
      deps
    );
    expect(soloTrincia.every((r) => r.tipoLavoro === 'trinciatura')).toBe(true);
    expect(oreNette(soloTrincia)).toBe(6);
  });

  test('senza Manodopera restano solo le ore del Diario e la scritta resta quella del Diario', async () => {
    const { deps } = makeStatisticheDeps({ hasManodopera: false });
    document.body.innerHTML = `
      <div id="metric-terreni">-</div>
      <div id="metric-ore">-</div>
      <div id="metric-attivita">-</div>
      <div id="metric-ore-mese">-</div>
      <div id="metric-ore-subtitle"></div>
      <div id="metric-attivita-subtitle"></div>
      <div id="metric-ore-mese-subtitle"></div>
      <div id="metric-ore-fonte">Dati dal Diario attività</div>
      <div id="metric-attivita-fonte">Dati dal Diario attività</div>
    `;
    const diario = async () => ([
      { id: 'd1', data: '2026-08-12', oreNette: 5, tipoLavoro: 'potatura', terrenoId: 't-sangiovese' }
    ]);
    const righe = await loadRighePanoramica(PERIODO_AGOSTO, diario, 'az-poderi', deps);
    expect(oreNette(righe)).toBe(5);

    await loadStatistiche(
      'az-poderi',
      deps,
      {
        getAllAttivita: diario,
        getTotaleTerreni: async () => 2
      },
      {
        getPeriodoIso: () => ({ dataDa: '2026-08-01', dataA: '2026-08-31' }),
        formatOre: (n) => String(n).replace('.', ',')
      },
      false
    );
    expect(document.getElementById('metric-ore-fonte').textContent).toBe('Dati dal Diario attività');
    expect(document.getElementById('metric-attivita-fonte').textContent).toBe('Dati dal Diario attività');
  });

  test('con Manodopera i riquadri dicono Diario attività + ore validate', async () => {
    const { deps } = makeStatisticheDeps({ hasManodopera: true });
    document.body.innerHTML = `
      <div id="metric-terreni">-</div>
      <div id="metric-ore">-</div>
      <div id="metric-attivita">-</div>
      <div id="metric-ore-mese">-</div>
      <div id="metric-ore-subtitle"></div>
      <div id="metric-attivita-subtitle"></div>
      <div id="metric-ore-mese-subtitle"></div>
      <div id="metric-ore-fonte">Dati dal Diario attività</div>
      <div id="metric-attivita-fonte">Dati dal Diario attività</div>
    `;
    await loadStatistiche(
      'az-poderi',
      deps,
      {
        getAllAttivita: async () => [],
        getTotaleTerreni: async () => 2
      },
      {
        getPeriodoIso: () => ({ dataDa: '2026-08-01', dataA: '2026-08-31' }),
        formatOre: (n) => String(n).replace('.', ',')
      },
      false
    );
    expect(document.getElementById('metric-ore').textContent).toBe('12');
    expect(document.getElementById('metric-ore-fonte').textContent).toBe('Diario attività + ore validate');
    expect(document.getElementById('metric-attivita-fonte').textContent).toBe('Diario attività + ore validate');
  });

  test('cache Macchine: periodo precedente arrivato per ultimo non copre il periodo nuovo', async () => {
    const holdEstate = deferred();
    let wave = 0;
    const { deps, getDocsCalls } = makeStatisticheDeps({
      holdGetDocs: async () => {
        if (wave === 1) await holdEstate.promise;
      }
    });
    const diario = vi.fn(async () => []);
    wave = 1;
    const estateP = loadStatisticheMacchineSnapshot(PERIODO_ESTATE, true, 'az-poderi', diario, deps);
    for (let i = 0; i < 20 && getDocsCalls.length === 0; i += 1) {
      await Promise.resolve();
    }
    wave = 2;
    const agostoP = loadStatisticheMacchineSnapshot(PERIODO_AGOSTO, true, 'az-poderi', diario, deps);
    const agosto = await agostoP;
    expect(agosto.oreRows).toHaveLength(2);
    holdEstate.resolve();
    await estateP;
    const agostoDopo = await loadStatisticheMacchineSnapshot(PERIODO_AGOSTO, true, 'az-poderi', diario, deps);
    expect(agostoDopo.oreRows).toHaveLength(2);
    expect(agostoDopo.fetchStats.fromCache).toBe(true);
  });
});

describe('punto 2 — Impegni giornalieri', () => {
  const GIORNO_VUOTO = '2026-12-31';

  function op(id, nome = id) {
    return { id, nome, cognome: '' };
  }

  test('giorno senza lavori, con lavori aperti in altri giorni: nessun operaio impegnato', () => {
    const snap = buildImpegniGiornoSnapshot({
      giornoKey: GIORNO_VUOTO,
      operaiList: [op('mario', 'Mario'), op('lucia', 'Lucia')],
      squadreList: [{ id: 'sq1', caposquadraId: 'cap1', operai: ['mario', 'lucia'] }],
      lavoriList: [
        {
          id: 'L-aperto',
          nome: 'Potatura dicembre',
          stato: 'assegnato',
          caposquadraId: 'cap1',
          dataInizio: new Date('2026-12-20T08:00:00'),
          durataPrevista: 5
        }
      ],
      assenzeConfermate: []
    });
    expect(snap.kpi.lavoriGiorno).toBe(0);
    expect(snap.perOperaio.every((r) => r.statoDisponibilita === IMPEGNO_STATO_LIBERO)).toBe(true);
    expect(snap.kpi.impegnati).toBe(0);
  });

  test('giorno senza lavori, squadra o singoli solo in altre date: nessuno impegnato', () => {
    const snap = buildImpegniGiornoSnapshot({
      giornoKey: '2026-12-27',
      operaiList: [op('mario', 'Mario'), op('anna', 'Anna')],
      squadreList: [{ id: 'sq1', caposquadraId: 'cap1', operai: ['mario'] }],
      lavoriList: [
        {
          id: 'L-squadra',
          nome: 'Legatura',
          stato: 'assegnato',
          caposquadraId: 'cap1',
          dataInizio: new Date('2026-12-28T08:00:00'),
          durataPrevista: 1
        },
        {
          id: 'L-singolo',
          nome: 'Zappatura',
          stato: 'assegnato',
          operaioId: 'anna',
          dataInizio: new Date('2026-12-29T08:00:00'),
          durataPrevista: 1
        }
      ],
      assenzeConfermate: []
    });
    expect(snap.kpi.lavoriGiorno).toBe(0);
    expect(snap.perOperaio.map((r) => r.statoDisponibilita)).toEqual([
      IMPEGNO_STATO_LIBERO,
      IMPEGNO_STATO_LIBERO
    ]);
  });

  test('giorno con lavori in_corso o assegnato che coprono la data: operai impegnati', () => {
    const snap = buildImpegniGiornoSnapshot({
      giornoKey: '2026-12-31',
      operaiList: [op('mario', 'Mario'), op('anna', 'Anna')],
      squadreList: [{ id: 'sq1', caposquadraId: 'cap1', operai: ['mario'] }],
      lavoriList: [
        {
          id: 'L-corso',
          nome: 'Potatura',
          stato: 'in_corso',
          caposquadraId: 'cap1',
          dataInizio: new Date('2026-12-30T08:00:00'),
          durataPrevista: 1
        },
        {
          id: 'L-assegnato',
          nome: 'Zappatura',
          stato: 'assegnato',
          operaioId: 'anna',
          dataInizio: new Date('2026-12-31T08:00:00'),
          durataPrevista: 1
        }
      ],
      assenzeConfermate: []
    });
    const byId = Object.fromEntries(snap.perOperaio.map((r) => [r.operaioId, r]));
    expect(byId.mario.statoDisponibilita).toBe(IMPEGNO_STATO_IMPEGNATO);
    expect(byId.anna.statoDisponibilita).toBe(IMPEGNO_STATO_IMPEGNATO);
  });

  test('lavoro su più giorni e lavoro conto terzi restano impegni del giorno coperto', () => {
    const snap = buildImpegniGiornoSnapshot({
      giornoKey: '2026-12-26',
      operaiList: [op('mario', 'Mario'), op('paolo', 'Paolo')],
      squadreList: [{ id: 'sq1', caposquadraId: 'cap1', operai: ['mario'] }],
      lavoriList: [
        {
          id: 'L-multi',
          nome: 'Raccolta',
          stato: 'assegnato',
          caposquadraId: 'cap1',
          dataInizio: new Date('2026-12-25T08:00:00'),
          durataPrevista: 3
        },
        {
          id: 'L-ct',
          nome: 'Potatura cliente',
          stato: 'in_corso',
          operaioId: 'paolo',
          clienteId: 'cli-1',
          terrenoId: 't-cliente',
          dataInizio: new Date('2026-12-26T08:00:00'),
          durataPrevista: 1
        }
      ],
      assenzeConfermate: []
    });
    const byId = Object.fromEntries(snap.perOperaio.map((r) => [r.operaioId, r]));
    expect(byId.mario.statoDisponibilita).toBe(IMPEGNO_STATO_IMPEGNATO);
    expect(byId.paolo.statoDisponibilita).toBe(IMPEGNO_STATO_IMPEGNATO);
    expect(byId.paolo.lavoroId).toBe('L-ct');
  });

  test('operaio assente, prestato o sostituto resta distinto; i liberi restano liberi', () => {
    const giorno = '2026-07-22';
    const snap = buildImpegniGiornoSnapshot({
      giornoKey: giorno,
      operaiList: [op('assente'), op('sost'), op('prest'), op('libero')],
      squadreList: [
        { id: 'sqA', caposquadraId: 'capA', operai: ['assente', 'prest'] },
        { id: 'sqB', caposquadraId: 'capB', operai: [] }
      ],
      lavoriList: [
        {
          id: 'L-orig',
          nome: 'Origine',
          stato: 'in_corso',
          caposquadraId: 'capA',
          dataInizio: new Date(`${giorno}T08:00:00`),
          durataPrevista: 1,
          equipaggioGiorno: {
            [giorno]: {
              assenti: ['assente'],
              sostituzioni: [],
              prestitiUscita: [{ operaioId: 'prest', versoLavoroId: 'L-dest' }]
            }
          }
        },
        {
          id: 'L-dest',
          nome: 'Destinazione',
          stato: 'in_corso',
          caposquadraId: 'capB',
          dataInizio: new Date(`${giorno}T08:00:00`),
          durataPrevista: 1,
          equipaggioGiorno: {
            [giorno]: {
              assenti: [],
              sostituzioni: [{ assenteOperaioId: 'assente', sostitutoOperaioId: 'sost' }],
              prestitiUscita: []
            }
          }
        }
      ],
      assenzeConfermate: [{ operaioId: 'assente', tipo: 'ferie' }]
    });
    const byId = Object.fromEntries(snap.perOperaio.map((r) => [r.operaioId, r]));
    expect(byId.assente.statoDisponibilita).toBe(IMPEGNO_STATO_ASSENTE);
    expect(byId.sost.statoDisponibilita).toBe(IMPEGNO_STATO_SOSTITUTO);
    expect(byId.prest.statoDisponibilita).toBe(IMPEGNO_STATO_PRESTATO);
    expect(byId.libero.statoDisponibilita).toBe(IMPEGNO_STATO_LIBERO);
  });
});

describe('punto 3 — messaggi residui al cambio lavoro', () => {
  const lavoroA = {
    id: 'LA',
    raw: { id: 'LA', macchinaId: 'trattore-a', attrezzoId: 'attrezzo-a', stato: 'in_corso' }
  };
  const lavoroBVuoto = {
    id: 'LB',
    raw: { id: 'LB', stato: 'in_corso' }
  };
  const lavoroBMezzi = {
    id: 'LB2',
    raw: { id: 'LB2', macchinaId: 'trattore-b', attrezzoId: 'attrezzo-b', stato: 'in_corso' }
  };

  test('passando da A a B spariscono pieno, attrezzo e B senza mezzi resta vuoto', async () => {
    getDoc.mockImplementation(async (ref) => {
      const path = String(ref.path || '');
      if (path.includes('/tenants/') && !path.includes('/macchine/') && !path.includes('/prodotti')) {
        return { exists: () => true, data: () => ({ modules: ['magazzino', 'manodopera'] }) };
      }
      if (path.includes('attrezzo-a') || path.includes('trattore-a')) {
        return { exists: () => true, data: () => ({ nome: path.includes('attrezzo') ? 'Atomizzatore' : 'T5' }) };
      }
      return { exists: () => false, data: () => ({}) };
    });

    let selected = lavoroA;
    const ctxA = {
      db: {},
      tenantId: 'az-poderi',
      selectedWork: lavoroA,
      getSelectedWork: () => selected
    };
    await syncMezziLavoroCampo(ctxA);
    await syncPienoCampoSection(ctxA);
    document.getElementById('pieno-status').textContent = 'Pieno registrato. La cisterna è aggiornata.';
    document.getElementById('ore-sovrapposizione-msg').hidden = false;
    document.getElementById('ore-sovrapposizione-msg').textContent = 'Ore già segnate in questa fascia.';
    expect(document.getElementById('mezzi-lavoro-campo').textContent).toContain('Atomizzatore');

    selected = lavoroBVuoto;
    await syncMezziLavoroCampo({
      db: {},
      tenantId: 'az-poderi',
      selectedWork: lavoroBVuoto,
      getSelectedWork: () => selected
    });
    await syncPienoCampoSection({
      db: {},
      tenantId: 'az-poderi',
      selectedWork: lavoroBVuoto,
      getSelectedWork: () => selected
    });

    expect(document.getElementById('pieno-status').textContent).toBe('');
    expect(document.getElementById('mezzi-lavoro-campo').hidden).toBe(true);
    expect(document.getElementById('mezzi-lavoro-campo').textContent).toBe('');
  });

  test('sync mezzi svuota il riquadro prima di leggere i nomi del lavoro nuovo', async () => {
    const hold = deferred();
    getDoc.mockImplementation(async (ref) => {
      const path = String(ref.path || '');
      if (path.includes('attrezzo-a') || path.includes('trattore-a')) {
        return { exists: () => true, data: () => ({ nome: path.includes('attrezzo') ? 'Atomizzatore' : 'T5' }) };
      }
      await hold.promise;
      if (path.includes('attrezzo-b')) return { exists: () => true, data: () => ({ nome: 'Trincia' }) };
      if (path.includes('trattore-b')) return { exists: () => true, data: () => ({ nome: 'T4' }) };
      return { exists: () => false, data: () => ({}) };
    });

    let selected = lavoroA;
    await syncMezziLavoroCampo({
      db: {},
      tenantId: 'az-poderi',
      selectedWork: lavoroA,
      getSelectedWork: () => selected
    });
    expect(document.getElementById('mezzi-lavoro-campo').textContent).toContain('Atomizzatore');

    selected = lavoroBMezzi;
    const pendingB = syncMezziLavoroCampo({
      db: {},
      tenantId: 'az-poderi',
      selectedWork: lavoroBMezzi,
      getSelectedWork: () => selected
    });
    await Promise.resolve();
    expect(document.getElementById('mezzi-lavoro-campo').textContent).not.toContain('Atomizzatore');
    hold.resolve();
    await pendingB;
    expect(document.getElementById('mezzi-lavoro-campo').textContent).toContain('Trincia');
  });

  test('la lettura lenta del lavoro A non riscrive mezzi e pieno del lavoro B', async () => {
    const holdA = deferred();
    getDoc.mockImplementation(async (ref) => {
      const path = String(ref.path || '');
      if (path.includes('/tenants/') && !path.includes('/macchine/') && !path.includes('/prodotti')) {
        return { exists: () => true, data: () => ({ modules: ['magazzino'] }) };
      }
      if (path.includes('trattore-a') || path.includes('attrezzo-a')) {
        await holdA.promise;
        return { exists: () => true, data: () => ({ nome: path.includes('attrezzo') ? 'Atomizzatore' : 'T5' }) };
      }
      if (path.includes('trattore-b') || path.includes('attrezzo-b')) {
        return { exists: () => true, data: () => ({ nome: path.includes('attrezzo') ? 'Trincia' : 'T4' }) };
      }
      return { exists: () => true, data: () => ({ modules: ['magazzino'] }) };
    });

    let selected = lavoroA;
    const pendingA = syncMezziLavoroCampo({
      db: {},
      tenantId: 'az-poderi',
      selectedWork: lavoroA,
      getSelectedWork: () => selected
    });
    selected = lavoroBMezzi;
    await syncMezziLavoroCampo({
      db: {},
      tenantId: 'az-poderi',
      selectedWork: lavoroBMezzi,
      getSelectedWork: () => selected
    });
    holdA.resolve();
    await pendingA;
    expect(document.getElementById('mezzi-lavoro-campo').textContent).toContain('Trincia');
    expect(document.getElementById('mezzi-lavoro-campo').textContent).not.toContain('Atomizzatore');
  });

  test('aggiornare lo stesso lavoro dopo il pieno tiene «Pieno registrato»', async () => {
    getDoc.mockImplementation(async (ref) => {
      const path = String(ref.path || '');
      if (path.includes('/macchine/')) {
        return { exists: () => true, data: () => ({ nome: 'T5' }) };
      }
      return { exists: () => true, data: () => ({ modules: ['magazzino'] }) };
    });
    const selected = lavoroA;
    const ctx = {
      db: {},
      tenantId: 'az-poderi',
      selectedWork: lavoroA,
      getSelectedWork: () => selected
    };
    await syncPienoCampoSection(ctx);
    document.getElementById('pieno-status').textContent = 'Pieno registrato. La cisterna è aggiornata.';
    await syncPienoCampoSection(ctx);
    expect(document.getElementById('pieno-status').textContent).toContain('Pieno registrato');
  });

  test('il workspace di campo azzera sovrapposizione e messaggi solo al cambio lavoro', () => {
    const src = readFileSync(join(root, 'core/mobile/js/field-workspace-controller.js'), 'utf8');
    const fn = src.slice(src.indexOf('function syncLavoroOperativoEmbeds()'));
    const body = fn.slice(0, fn.indexOf('\nfunction '));
    expect(body).toContain('nascondiSovrapposizioneOre()');
    expect(src).toContain("error.code === 'ORE_SOVRAPPOSTE'");
    expect(src).toContain('mostraSovrapposizioneOre(error)');
  });
});

describe('punto 4 — link conto terzi prima del caricamento moduli', () => {
  test('la home conto terzi e i link registro usano la stessa regola dei moduli', () => {
    const html = readFileSync(join(root, 'modules/conto-terzi/views/conto-terzi-home-standalone.html'), 'utf8');
    expect(html).toContain('data-gfv-registro="in_corso"');
    expect(html).toContain('applyRegistroLavoriLinks');
    expect(html).toContain('collegaClickRegistroLavoriInAttesa');
    expect(registroLavoriHref({ hasManodopera: true, stato: 'in_corso', from: 'module' }))
      .toContain('gestione-lavori-standalone.html?contoTerzi=true&stato=in_corso');
    expect(registroLavoriHref({ hasManodopera: false, stato: 'in_corso', from: 'module' }))
      .toContain('attivita-standalone.html?contoTerzi=true&stato=in_corso');
  });

  test('dopo il caricamento i link restano quelli della regola Manodopera', () => {
    document.body.innerHTML = `
      <a data-gfv-registro="in_corso" href="../../../core/attivita-standalone.html?contoTerzi=true&stato=in_corso">Lavori in Corso</a>
      <a data-gfv-registro="completato" href="../../../core/attivita-standalone.html?contoTerzi=true&stato=completato">Completati</a>
      <a data-gfv-registro="da_pianificare" href="../../../core/admin/gestione-lavori-standalone.html?stato=da_pianificare">Da pianificare</a>
    `;
    applyRegistroLavoriLinks(document, true);
    expect(document.querySelector('[data-gfv-registro="in_corso"]').getAttribute('href'))
      .toBe(registroLavoriHref({ hasManodopera: true, stato: 'in_corso', from: 'module' }));
    applyRegistroLavoriLinks(document, false);
    expect(document.querySelector('[data-gfv-registro="in_corso"]').getAttribute('href'))
      .toBe(registroLavoriHref({ hasManodopera: false, stato: 'in_corso', from: 'module' }));
    expect(document.querySelector('[data-gfv-registro="da_pianificare"]').hidden).toBe(true);
  });

  test('clic prima del caricamento con Manodopera apre Gestione lavori con i filtri', async () => {
    document.body.innerHTML = `
      <a id="in-corso" data-gfv-registro="in_corso" href="../../../core/attivita-standalone.html?contoTerzi=true&stato=in_corso">Lavori in Corso</a>
      <a id="completato" data-gfv-registro="completato" href="../../../core/attivita-standalone.html?contoTerzi=true&stato=completato">Completati</a>
      <a id="pianificare" data-gfv-registro="da_pianificare" href="../../../core/admin/gestione-lavori-standalone.html?stato=da_pianificare">Da pianificare</a>
    `;
    const hold = deferred();
    const opened = [];
    const loc = { href: 'https://example.test/conto-terzi' };
    Object.defineProperty(document, 'defaultView', { configurable: true, value: { location: loc } });
    collegaClickRegistroLavoriInAttesa(document, hold.promise.then(() => true));

    const click = (id) => {
      const el = document.getElementById(id);
      const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
      return ev;
    };
    const evInCorso = click('in-corso');
    expect(evInCorso.defaultPrevented).toBe(true);
    hold.resolve();
    await hold.promise;
    await new Promise((r) => setTimeout(r, 0));
    expect(loc.href).toBe(registroLavoriHref({ hasManodopera: true, stato: 'in_corso', from: 'module' }));

    loc.href = 'https://example.test/conto-terzi';
    click('completato');
    await Promise.resolve();
    expect(document.getElementById('completato').getAttribute('href'))
      .toBe(registroLavoriHref({ hasManodopera: true, stato: 'completato', from: 'module' }));
    click('pianificare');
    await Promise.resolve();
    expect(document.getElementById('pianificare').getAttribute('href'))
      .toBe(registroLavoriHref({ hasManodopera: true, stato: 'da_pianificare', from: 'module' }));
    expect(opened).toEqual([]);
  });

  test('dopo il caricamento il clic resta nativo; senza Manodopera resta il Diario', async () => {
    document.body.innerHTML = `
      <a id="in-corso" data-gfv-registro="in_corso" href="../../../core/attivita-standalone.html?contoTerzi=true&stato=in_corso">Lavori in Corso</a>
    `;
    const hold = deferred();
    collegaClickRegistroLavoriInAttesa(document, hold.promise.then(() => false));
    hold.resolve();
    await hold.promise;
    await Promise.resolve();
    const el = document.getElementById('in-corso');
    expect(el.getAttribute('href')).toBe(
      registroLavoriHref({ hasManodopera: false, stato: 'in_corso', from: 'module' })
    );
    el.addEventListener('click', (event) => event.preventDefault());
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
    expect(el.getAttribute('href')).toContain('attivita-standalone.html');
  });
});

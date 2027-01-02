/**
 * Audit sistemico PR 1: 10 fix funzionali lato client.
 * @vitest-environment jsdom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map();
const key = (coll, id) => `${coll}/${id}`;

vi.mock('../core/services/firebase-service.js', () => ({
  getDocumentData: vi.fn(async (coll, id) => (store.has(key(coll, id)) ? { id, ...store.get(key(coll, id)) } : null)),
  getCollectionData: vi.fn(async (coll, options = {}) => {
    const where = Array.isArray(options.where) ? options.where : [];
    const out = [];
    store.forEach((doc, k) => {
      if (!k.startsWith(coll + '/')) return;
      const id = k.slice(coll.length + 1);
      if (id.includes('/')) return;
      const row = { id, ...doc };
      const ok = where.every(([field, op, value]) => (op === '==' ? String(row[field] ?? '') === String(value ?? '') : true));
      if (ok) out.push(row);
    });
    return out;
  }),
  updateDocument: vi.fn(async (coll, id, data) => {
    store.set(key(coll, id), { ...(store.get(key(coll, id)) || {}), ...data });
  }),
  createDocument: vi.fn(async (coll, data) => {
    const id = `auto-${store.size + 1}`;
    store.set(key(coll, id), { ...data });
    return id;
  }),
  getDocument: vi.fn((coll, id) => ({ coll, id })),
  deleteDocument: vi.fn(),
  incrementDocumentField: vi.fn(),
  serverTimestamp: vi.fn(() => 'ts'),
  dateToTimestamp: (d) => d,
  timestampToDate: (t) => (t && t.toDate ? t.toDate() : t),
  runFirestoreTransaction: vi.fn(async (fn) => {
    const pending = [];
    const tx = {
      get: async (ref) => {
        const data = store.get(key(ref.coll, ref.id));
        return { exists: () => !!data, data: () => (data ? { ...data } : undefined), id: ref.id };
      },
      update: (ref, data) => pending.push(() => {
        store.set(key(ref.coll, ref.id), { ...(store.get(key(ref.coll, ref.id)) || {}), ...data });
      }),
      delete: (ref) => pending.push(() => {
        store.delete(key(ref.coll, ref.id));
      })
    };
    const result = await fn(tx);
    pending.forEach((op) => op());
    return result;
  })
}));

vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: vi.fn(() => 't1'),
  getCurrentUser: vi.fn(() => ({ uid: 'u1' })),
  getCurrentTenant: vi.fn(async () => ({ modules: ['magazzino', 'trattamenti'], moduleTrials: {} })),
  hasModuleAccess: vi.fn(async () => true)
}));

const fetchLavoriWithOreOperai = vi.fn();
const fetchUsersByIds = vi.fn(async () => ({}));
const forEachOraInBundle = vi.fn();

vi.mock('../core/services/manodopera-lavori-ore-loader.js', () => ({
  fetchLavoriWithOreOperai: (...args) => fetchLavoriWithOreOperai(...args),
  fetchUsersByIds: (...args) => fetchUsersByIds(...args),
  forEachOraInBundle: (...args) => forEachOraInBundle(...args)
}));

import {
  isLavoroEseguitoPerRegistro,
  lavoroAmmessoInVistaEseguita
} from '../shared/js/riga-registro-da-lavoro.js';
import { aggregaRegistroUnico } from '../modules/trattamenti/services/registro-unico.js';
import { concimazioniDaFonti } from '../modules/trattamenti/services/quaderno-completo-lettura.js';
import { costruisciQuadernoCompleto } from '../modules/trattamenti/services/quaderno-completo-export.js';
import { selezionaRigheTrattamento as selezionaSeminativo } from '../modules/seminativo/models/SeminativoTrattamento.js';
import { selezionaRigheTrattamento as selezionaOrticole } from '../modules/orticole/models/OrticolaTrattamento.js';
import {
  calcolaGiacenzaDaMovimenti,
  rilevaScartoGiacenza
} from '../modules/magazzino/services/giacenza-utils.js';
import { riconciliaGiacenzaProdotto } from '../modules/magazzino/services/movimenti-service.js';
import { statoMacchinaMostrato } from '../core/services/guasto-ripristino.js';
import { calcolaBloccoManodoperaAnnata } from '../core/js/statistiche-manodopera-blocco.js';
import { loadStatistiche } from '../core/js/statistiche-controller.js';
import { renderManodoperaBlocco } from '../core/js/statistiche-manodopera-section.js';
import { pulisciNoteDaIdTecnici } from '../shared/js/note-agricole.js';
import { scriviMiscelaNelForm, usaFormMiscela } from '../shared/js/registro-trattamenti-lavoro.js';
import { righePdfQuaderno, applicaNumFmtQuadernoExcel, NUMFMT_EXCEL_QUADERNO } from '../modules/trattamenti/js/registro-export-file.js';

const root = process.cwd();
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const STATI_NON_ESEGUITI = [
  'assegnato',
  'da_pianificare',
  'rinviato',
  'in_corso',
  'sospeso',
  'sospeso_per_assenza',
  'annullato'
];

describe('1. lavori non eseguiti fuori da Quaderno, Registro e viste coltura', () => {
  it('isLavoroEseguitoPerRegistro esclude gli stati non eseguiti e include completato', () => {
    STATI_NON_ESEGUITI.forEach((stato) => {
      expect(isLavoroEseguitoPerRegistro({ stato })).toBe(false);
    });
    expect(isLavoroEseguitoPerRegistro({ stato: 'completato' })).toBe(true);
    expect(lavoroAmmessoInVistaEseguita({ stato: 'assegnato' }, true)).toBe(true);
    expect(lavoroAmmessoInVistaEseguita({ stato: 'assegnato' }, false)).toBe(false);
  });

  it('Registro unico: lavoro assegnato senza scheda non entra; scheda già registrata resta', () => {
    const base = {
      categoriaPerNomeTipo: { trattamento: 'trattamenti' },
      terreni: [{ id: 't1', nome: 'Nord', coltura: 'Mais' }],
      lavori: [
        { id: 'l-ass', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-05-02', stato: 'assegnato' },
        { id: 'l-ok', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-05-03', stato: 'completato' }
      ]
    };
    const senzaScheda = aggregaRegistroUnico(base);
    expect(senzaScheda.map((r) => r.lavoroId)).toEqual(['l-ok']);

    const conScheda = aggregaRegistroUnico({
      ...base,
      recordSeminativo: [{
        id: 'ts1',
        lavoroId: 'l-ass',
        terrenoId: 't1',
        data: '2026-05-02',
        tipoLavoro: 'Trattamento',
        prodotti: [{ prodotto: 'Zolfo' }]
      }]
    });
    expect(conScheda.some((r) => r.lavoroId === 'l-ass' && r.haRecord)).toBe(true);
  });

  it('viste Seminativo e Orticole: lavoro assegnato senza scheda escluso', () => {
    const input = {
      terreni: [{ id: 't1', nome: 'Campo' }],
      nomiTipi: ['Trattamento'],
      lavori: [
        { id: 'l-ass', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-05-02', stato: 'assegnato' },
        { id: 'l-ok', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-05-03', stato: 'completato' }
      ],
      trattamenti: [],
      campagne: []
    };
    expect(selezionaSeminativo(input).map((r) => r.lavoroId)).toEqual(['l-ok']);
    expect(selezionaOrticole(input).map((r) => r.lavoroId)).toEqual(['l-ok']);
  });

  it('Quaderno: Lavorazioni di campo escludono il lavoro assegnato', () => {
    const q = costruisciQuadernoCompleto({
      terreni: [{ id: 't1', nome: 'Campo', coltura: 'Mais' }],
      categoriaPerNomeTipo: { potatura: 'altro' },
      lavori: [
        { id: 'l-ass', tipoLavoro: 'Potatura', terrenoId: 't1', dataInizio: '2026-05-02', stato: 'assegnato' },
        { id: 'l-ok', tipoLavoro: 'Potatura', terrenoId: 't1', dataInizio: '2026-05-03', stato: 'completato' }
      ]
    }, { periodo: { inizio: '2026-01-01', fine: '2026-12-31', etichetta: 'Anno 2026' }, oggi: new Date(2026, 5, 1) });
    const foglio = (q.fogli || []).find((f) => /Lavorazioni/i.test(f.titolo || ''));
    const testoFoglio = JSON.stringify(foglio || {});
    expect(testoFoglio).toContain('Potatura');
    expect((foglio && foglio.righe) || []).toHaveLength(1);
  });
});

describe('2. fallback Coltura su concimazioni e lavorazioni', () => {
  it('concimazioniDaFonti risolve la coltura dal terreno se manca sul lavoro', () => {
    const out = concimazioniDaFonti({
      lavori: [{
        id: 'l-conc',
        tipoLavoro: 'Concimazione minerale',
        terrenoId: 't1',
        dataInizio: '2026-04-02',
        stato: 'completato'
      }],
      terreni: [{ id: 't1', nome: 'Campo', coltura: 'Mais' }],
      categoriaPerNomeTipo: { 'concimazione minerale': 'concimazione' }
    });
    expect(out).toHaveLength(1);
    expect(out[0].coltura).toBe('Mais');
  });

  it('Lavorazioni di campo: coltura dal terreno se il lavoro non la porta', () => {
    const q = costruisciQuadernoCompleto({
      terreni: [{ id: 't1', nome: 'Campo', coltura: 'Frumento' }],
      categoriaPerNomeTipo: { erpicatura: 'altro' },
      lavori: [{
        id: 'l1',
        tipoLavoro: 'Erpicatura',
        terrenoId: 't1',
        dataInizio: '2026-03-10',
        stato: 'completato'
      }]
    }, { periodo: { inizio: '2026-01-01', fine: '2026-12-31', etichetta: 'Anno 2026' }, oggi: new Date(2026, 5, 1) });
    const foglio = (q.fogli || []).find((f) => /Lavorazioni/i.test(f.titolo || ''));
    expect(JSON.stringify(foglio || {})).toContain('Frumento');
  });

  it('PDF in italiano e Excel con formato numerico', () => {
    const pdf = righePdfQuaderno(
      [{ id: 'superficieHa' }, { id: 'quantita' }, { id: 'doseHa' }],
      [[1.5, 278.04, 2.25]]
    );
    expect(String(pdf[0][1])).toMatch(/278,04/);
    const celle = [];
    const ws = {
      getRow: () => ({
        getCell: () => {
          const cell = { value: 12.5, numFmt: '' };
          celle.push(cell);
          return cell;
        }
      })
    };
    applicaNumFmtQuadernoExcel(ws, [{ id: 'quantita' }], 1, 1);
    expect(celle[0].numFmt).toBe(NUMFMT_EXCEL_QUADERNO);
    expect(celle[0].value).toBe(12.5);
  });
});

describe('3. giacenza da movimenti e riconciliazione', () => {
  beforeEach(() => {
    store.clear();
  });

  it('400 − 278,04 = 121,96 e scarto +42', () => {
    const movimenti = [
      { prodottoId: 'p1', tipo: 'entrata', quantita: 400 },
      { prodottoId: 'p1', tipo: 'uscita', quantita: 278.04 },
      { prodottoId: 'altro', tipo: 'uscita', quantita: 10 }
    ];
    expect(calcolaGiacenzaDaMovimenti(movimenti, 'p1')).toBe(121.96);
    const scarto = rilevaScartoGiacenza(163.96, 121.96);
    expect(scarto.scarto).toBe(42);
    expect(scarto.allineato).toBe(false);
  });

  it('riconciliaGiacenzaProdotto riallinea in transazione', async () => {
    store.set(key('prodotti', 'p1'), { nome: 'Rame', giacenza: 163.96, attivo: true });
    store.set(key('movimentiMagazzino', 'm1'), { prodottoId: 'p1', tipo: 'entrata', quantita: 400, data: '2026-01-01' });
    store.set(key('movimentiMagazzino', 'm2'), { prodottoId: 'p1', tipo: 'uscita', quantita: 278.04, data: '2026-02-01' });
    const esito = await riconciliaGiacenzaProdotto('p1');
    expect(esito.aggiornato).toBe(true);
    expect(esito.giacenza).toBe(121.96);
    expect(esito.scarto).toBe(42);
    expect(store.get(key('prodotti', 'p1')).giacenza).toBe(121.96);
  });

  it('scarico trattamento: conforme solo se giacenzaApplicata === true', () => {
    const src = read('modules/magazzino/services/trattamento-scarico-magazzino-service.js');
    expect(src).toContain('esistente.giacenzaApplicata !== true');
    expect(src).not.toMatch(/giacenzaApplicata !== false/);
    const prodotti = read('modules/magazzino/views/prodotti-standalone.html');
    expect(prodotti).toContain('Da riallineare');
    expect(prodotti).toContain('Riallinea giacenze da movimenti');
    const movimenti = read('modules/magazzino/views/movimenti-standalone.html');
    expect(movimenti).toContain('deleteMovimento');
    expect(movimenti).not.toMatch(/await deleteDoc\(/);
  });
});

describe('4. mappa mobile e FAB Tony', () => {
  it('banner perimetro in flusso e controlli sotto; FAB nascosto a mappa aperta', () => {
    const html = read('core/admin/lavori-caposquadra-standalone.html');
    expect(html).toContain('id="zona-perimetro-banner"');
    expect(html).toMatch(/#zona-perimetro-banner\.active[\s\S]*position:\s*relative/);
    expect(html).toMatch(/map-fullscreen[\s\S]*map-group[\s\S]*flex-direction:\s*column/);
    expect(html).not.toMatch(/#zona-perimetro-banner\.active\s*\{[^}]*top:\s*54px/);
    const css = read('core/styles/tony-widget.css');
    expect(css).toContain('body.map-fullscreen .tony-widget-fab');
    expect(css).toMatch(/body\.map-fullscreen \.tony-widget-fab\s*\{[^}]*display:\s*none\s*!important/);
  });
});

describe('5. stati Parco Macchine', () => {
  it('in_uso senza lavori in corso torna disponibile; guasto non grave senza lavoro non dice lavoro in corso', () => {
    expect(statoMacchinaMostrato('in_uso', [], 'T1', [])).toBe('disponibile');
    const guastoLieve = [{
      id: 'g1',
      macchinaId: 'T1',
      gravita: 'non-grave',
      stato: 'in-attesa'
    }];
    expect(statoMacchinaMostrato('disponibile', guastoLieve, 'T1', [])).toBe('guasto');
    expect(statoMacchinaMostrato('disponibile', guastoLieve, 'T1', [])).not.toBe('guasto-lavoro-in-corso');
    expect(statoMacchinaMostrato('in_uso', guastoLieve, 'T1', [{ id: 'l1', stato: 'in_corso', macchinaId: 'T1' }]))
      .toBe('guasto-lavoro-in-corso');
    expect(statoMacchinaMostrato('disponibile', [], 'T1', [{ id: 'l1', stato: 'in_corso', macchinaId: 'T1' }]))
      .toBe('in_uso');
    expect(statoMacchinaMostrato('disponibile', [], 'T1', [{ id: 'l1', stato: 'assegnato', macchinaId: 'T1' }]))
      .toBe('disponibile');
  });

  it('modale Modifica usa lo stato mostrato e blocca Disponibile con guasto aperto', () => {
    const events = read('core/admin/js/gestione-macchine-events.js');
    expect(events).toContain('statoMacchinaMostrato(');
    expect(events).toContain('chiudilo prima di rimetterlo disponibile');
    const controller = read('core/admin/js/gestione-macchine-controller.js');
    expect(controller).toContain('lavoriInCorso');
  });
});

describe('6. Statistiche manodopera: ore validate', () => {
  it('somma orePerTipo = oreValidate 75,25; da_validare 24,5 resta separata', () => {
    const oggi = new Date(2026, 10, 15);
    const result = calcolaBloccoManodoperaAnnata({
      anno: 2026,
      oggi,
      oreRows: [
        { operaioId: 'a', lavoroId: 'l1', oreNette: 50, stato: 'validate', data: new Date(2026, 2, 10) },
        { operaioId: 'b', lavoroId: 'l1', oreNette: 25.25, stato: 'validate', data: new Date(2026, 10, 5) },
        { operaioId: 'a', lavoroId: 'l1', oreNette: 24.5, stato: 'da_validare', data: new Date(2026, 10, 6) }
      ],
      lavori: [{ id: 'l1', stato: 'completato', dataInizio: new Date(2026, 2, 1), terrenoId: 't1' }],
      terreniById: { t1: { nome: 'Campo' } },
      usersById: {
        a: { nome: 'Mario', cognome: 'Rossi', tipoOperaio: '', ruoli: ['operaio'] },
        b: { nome: 'Luigi', cognome: 'Verdi', tipoOperaio: 'trattorista', ruoli: ['operaio'] }
      }
    });
    expect(result.oreValidateAnno).toBe(75.25);
    expect(result.oreDaValidare).toBe(24.5);
    const sommaTipo = (result.orePerTipo || []).reduce((acc, t) => acc + t.ore, 0);
    expect(sommaTipo).toBe(75.25);
    expect(result.topOperai[0].oreValidate).toBe(50);
    const tipoConfermare = (result.orePerTipo || []).find((t) => t.oreDaValidare > 0);
    expect(tipoConfermare && tipoConfermare.oreDaValidare).toBe(24.5);
  });
});

describe('7. Statistiche: niente valori vecchi al cambio filtro', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('richiesta 1 più lenta della 2 non sovrascrive i dati della 2', async () => {
    document.body.innerHTML = `
      <div id="metric-terreni">0</div>
      <div id="metric-ore">0h</div>
      <div id="metric-attivita">0</div>
      <div id="metric-ore-mese">0h</div>
    `;
    let giro = 0;
    const callbacks = {
      getAllAttivita: async () => {
        giro += 1;
        const n = giro;
        await new Promise((r) => setTimeout(r, n === 1 ? 80 : 10));
        return [{ tipoLavoro: n === 1 ? 'Lento' : 'Veloce', oreNette: n === 1 ? 99 : 3 }];
      },
      getTotaleTerreni: async () => 1
    };
    const utils = {
      getPeriodoIso: () => ({}),
      formatOre: (n) => String(n)
    };
    const p1 = loadStatistiche('t1', {}, callbacks, utils, false);
    const p2 = loadStatistiche('t1', {}, callbacks, utils, false);
    await Promise.all([p1, p2]);
    expect(document.getElementById('metric-attivita').textContent).toBe('1');
    expect(document.getElementById('metric-ore').textContent).toBe('3');
  });

  it('all’avvio i KPI Panoramica mostrano Caricamento…', async () => {
    document.body.innerHTML = `
      <div id="metric-terreni">12</div>
      <div id="metric-ore">75h</div>
      <div id="metric-attivita">9</div>
      <div id="metric-ore-mese">4h</div>
    `;
    let visto = '';
    const callbacks = {
      getAllAttivita: async () => {
        visto = document.getElementById('metric-ore').textContent;
        return [];
      },
      getTotaleTerreni: async () => 0
    };
    await loadStatistiche('t1', {}, callbacks, { getPeriodoIso: () => ({}), formatOre: (n) => String(n) }, false);
    expect(visto).toBe('Caricamento…');
  });

  it('blocco manodopera: la richiesta lenta non sovrascrive la più recente', async () => {
    document.body.innerHTML = `
      <div id="statistiche-manodopera-section"></div>
      <div id="manodopera-blocco-loading"></div>
      <div id="kpi-mano-ore-validate"></div>
      <div id="kpi-mano-ore-da-validare"></div>
      <div id="kpi-mano-ore-da-validare-sub"></div>
      <div id="kpi-mano-lavori-attivi"></div>
      <div id="kpi-mano-lavori-completati"></div>
      <div id="kpi-mano-media-giorno"></div>
      <div id="kpi-mano-media-giorno-sub"></div>
      <div id="kpi-mano-annullati"></div>
      <div id="manodopera-ore-per-tipo"></div>
      <tbody id="manodopera-top-operai-body"></tbody>
      <div id="manodopera-top-operai-cards"></div>
    `;
    let giro = 0;
    fetchLavoriWithOreOperai.mockImplementation(async () => {
      giro += 1;
      const n = giro;
      await new Promise((r) => setTimeout(r, n === 1 ? 80 : 10));
      return { lavoriDocs: [] };
    });
    fetchUsersByIds.mockResolvedValue({});
    forEachOraInBundle.mockImplementation(() => {});
    const deps = {
      db: {},
      collection: () => ({}),
      getDocs: async () => ({ docs: [] }),
      query: () => ({}),
      where: () => ({}),
      doc: () => ({}),
      getDoc: async () => ({})
    };
    const p1 = renderManodoperaBlocco('tenant-lento', 2026, deps, { oggi: new Date(2026, 10, 15) });
    const p2 = renderManodoperaBlocco('tenant-veloce', 2026, deps, { oggi: new Date(2026, 10, 15) });
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBeNull();
    expect(r2).toBeTruthy();
  });
});

describe('8. Seminativo e Orticole allineati', () => {
  it('righe senza ciclo in sola lettura, date italiane, filtro anno sulle 4 viste', () => {
    [
      'modules/seminativo/js/trattamenti-page.js',
      'modules/orticole/js/trattamenti-page.js'
    ].forEach((rel) => {
      const src = read(rel);
      expect(src).toContain('const solaLetturaSenzaCiclo = !row.campagnaId');
      expect(src).toContain('formatDateLikeToItalianLongLocal(row.data)');
      expect(src).toContain("filter-anno");
    });
    [
      'modules/seminativo/views/trattamenti-standalone.html',
      'modules/seminativo/views/concimazioni-standalone.html',
      'modules/orticole/views/trattamenti-standalone.html',
      'modules/orticole/views/concimazioni-standalone.html'
    ].forEach((rel) => {
      expect(read(rel)).toContain('id="filter-anno"');
    });
  });
});

describe('9. zero ID interni nelle note', () => {
  it('toglie i 3 pattern Firestore senza toccare lotti e numeri agricoli', () => {
    const pulita = pulisciNoteDaIdTecnici(
      'Scarico da trattamento vigneto (AbCdEfGhIjKlMnOpQrSt) lotto AB12 (abcd1234…) codice 012878 del 12/03/2026 dose 1,25 kg/ha (ZxYwVuTsRqPoNmLkJiHgFeDcBa12).'
    );
    expect(pulita).not.toMatch(/AbCdEfGhIjKlMnOpQrSt/);
    expect(pulita).not.toMatch(/abcd1234/);
    expect(pulita).not.toMatch(/ZxYwVuTsRqPoNmLkJiHgFeDcBa12/);
    expect(pulita).toContain('lotto AB12');
    expect(pulita).toContain('012878');
    expect(pulita).toContain('12/03/2026');
    expect(pulita).toContain('1,25 kg/ha');
  });

  it('nuove scritture senza ID; viste ed export ripuliscono le note storiche', () => {
    expect(read('core/services/lavori-service.js')).toContain('Chiuso automaticamente al completamento della ripresa.');
    expect(read('core/services/lavori-service.js')).not.toMatch(/completamento della ripresa\. \$\{/);
    expect(read('modules/magazzino/services/trattamento-scarico-magazzino-service.js'))
      .toContain('Scarico da trattamento ${modulo}`');
    expect(read('modules/trattamenti/services/quaderno-completo-export.js')).toContain('pulisciNoteDaIdTecnici');
    expect(read('modules/trattamenti/services/registro-unico-export.js')).toContain('pulisciNoteDaIdTecnici');
    expect(read('modules/magazzino/views/movimenti-standalone.html')).toContain('pulisciNoteDaIdTecnici');
  });
});

describe('10. avviso RAME, service worker e timeout Tony', () => {
  it('scriviMiscelaNelForm(null) pulisce il banner semaforo', () => {
    usaFormMiscela(null);
    document.body.innerHTML = `
      <div id="lavoro-semaforo-banner">RAME residuo</div>
      <div id="attivita-semaforo-banner">RAME residuo</div>
    `;
    scriviMiscelaNelForm(null);
    const lavoro = document.getElementById('lavoro-semaforo-banner');
    const attivita = document.getElementById('attivita-semaforo-banner');
    expect(lavoro.hidden).toBe(true);
    expect(lavoro.textContent).toBe('');
    expect(attivita.hidden).toBe(true);
    expect(attivita.textContent).toBe('');
  });

  it('apertura lavoro attende la miscela prima degli avvisi', () => {
    const src = read('core/admin/js/gestione-lavori-events.js');
    expect(src).toMatch(/await preparaMiscelaNelForm\(miscela, sessione\);[\s\S]*avvisiLavoroAllApertura\(sessione\)/);
  });

  it('daRete: timeout + annulla non produce AbortError non gestito', async () => {
    const sw = read('service-worker.js');
    expect(sw).toContain('let annullata = false');
    expect(sw).toContain('risposta.catch(() => {})');
    expect(sw).toContain('if (annullata) return undefined');
    expect(sw).toContain('TIMEOUT_RETE_JS_MS');
    expect(read('core/js/tony/main.js')).toContain("console.debug('[Tony Widget Sync] Timeout attesa modal");

    const unhandled = [];
    const onUnhandled = (reason) => { unhandled.push(reason); };
    process.on('unhandledRejection', onUnhandled);
    try {
      let annullata = false;
      let abortisci;
      const rete = new Promise((_, reject) => {
        abortisci = () => {
          const err = new Error('The operation was aborted.');
          err.name = 'AbortError';
          reject(err);
        };
      }).then((response) => response, (errore) => {
        if (annullata) return undefined;
        throw errore;
      });
      rete.annulla = () => {
        annullata = true;
        rete.catch(() => {});
        abortisci();
      };
      rete.annulla();
      await new Promise((r) => setTimeout(r, 20));
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });
});

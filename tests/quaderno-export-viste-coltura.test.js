/**
 * Export Quaderno UE con prodotto nullo e viste «Tutti» Vigneto/Frutteto.
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { famigliaColtura } from '../shared/js/coltura-terreno.js';
import { righeExportRegistroUe, preparaDocumentoExport } from '../modules/trattamenti/services/registro-unico-export.js';
import { costruisciQuadernoCompleto } from '../modules/trattamenti/services/quaderno-completo-export.js';
import { valoriEffettiviRigaRegistro } from '../shared/js/riga-registro-da-lavoro.js';
import { htmlCellaProdottiLista } from '../shared/js/trattamenti-coltura-page.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const stato = vi.hoisted(() => ({
  terreni: [],
  lavoriByTerreno: {},
  attivitaByTerreno: {},
  vigneti: [],
  frutteti: [],
  categorie: []
}));

vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: vi.fn(() => 't1'),
  getCurrentUser: vi.fn(() => ({ uid: 'u1' })),
  hasModuleAccess: vi.fn(async () => false),
  getCurrentTenant: vi.fn(async () => ({ modules: ['trattamenti'], moduleTrials: {} }))
}));

vi.mock('../core/services/terreni-service.js', () => ({
  getAllTerreni: vi.fn(async () => stato.terreni),
  getTerreno: vi.fn(async (id) => stato.terreni.find((t) => String(t.id) === String(id)) || null)
}));

vi.mock('../core/services/lavori-service.js', () => ({
  getLavoriByTerreno: vi.fn(async (id) => stato.lavoriByTerreno[id] || []),
  getLavoro: vi.fn(async () => null),
  getAllLavori: vi.fn(async () => [])
}));

vi.mock('../core/services/attivita-service.js', () => ({
  getAttivitaByTerreno: vi.fn(async (id) => stato.attivitaByTerreno[id] || []),
  getAttivita: vi.fn(async () => null),
  getAllAttivita: vi.fn(async () => [])
}));

vi.mock('../core/services/tipi-lavoro-service.js', () => ({
  getTipoLavoroByNome: vi.fn(async (nome) => {
    const n = String(nome || '').toLowerCase();
    if (n.includes('concim')) return { id: 'tl-conc', nome, categoriaId: 'cat-conc' };
    return { id: 'tl-tratt', nome, categoriaId: 'cat-tratt' };
  }),
  getAllTipiLavoro: vi.fn(async () => [])
}));

vi.mock('../core/services/categorie-service.js', () => ({
  getCategoria: vi.fn(async (id) => {
    if (id === 'cat-conc') return { id, codice: 'concimazione' };
    if (id === 'cat-tratt') return { id, codice: 'trattamenti' };
    return stato.categorie.find((c) => String(c.id) === String(id)) || null;
  }),
  getAllCategorie: vi.fn(async () => stato.categorie)
}));

vi.mock('../modules/vigneto/services/vigneti-service.js', () => ({
  getAllVigneti: vi.fn(async (opts = {}) => {
    if (opts && opts.terrenoId) {
      return stato.vigneti.filter((v) => String(v.terrenoId) === String(opts.terrenoId));
    }
    return stato.vigneti;
  }),
  getVigneto: vi.fn(async (id) => stato.vigneti.find((v) => String(v.id) === String(id)) || null)
}));

vi.mock('../modules/frutteto/services/frutteti-service.js', () => ({
  getAllFrutteti: vi.fn(async (opts = {}) => {
    if (opts && opts.terrenoId) {
      return stato.frutteti.filter((f) => String(f.terrenoId) === String(opts.terrenoId));
    }
    return stato.frutteti;
  }),
  getFrutteto: vi.fn(async (id) => stato.frutteti.find((f) => String(f.id) === String(id)) || null)
}));

vi.mock('../core/services/firebase-service.js', () => ({
  getCollectionData: vi.fn(async () => []),
  getDocumentData: vi.fn(async () => null),
  createDocument: vi.fn(),
  updateDocument: vi.fn(),
  deleteDocument: vi.fn(),
  dateToTimestamp: vi.fn((d) => d),
  timestampToDate: vi.fn((d) => d),
  getDb: vi.fn()
}));

vi.mock('../modules/magazzino/services/movimenti-service.js', () => ({
  getAllMovimenti: vi.fn(async () => [])
}));

const MISCELA = {
  prodotti: [{ nome: 'Zolfo', dosePerEttaro: 4, unita: 'kg', prodottoId: 'p-zolfo' }]
};

function lavoro(id, terrenoId, extra = {}) {
  return {
    id,
    terrenoId,
    stato: 'completato',
    tipoLavoro: extra.tipoLavoro || 'Trattamento',
    dataInizio: extra.dataInizio || '2026-06-10',
    superficieTotaleLavorata: extra.superficieTotaleLavorata != null ? extra.superficieTotaleLavorata : 2,
    miscelaPrevista: extra.miscelaPrevista !== undefined ? extra.miscelaPrevista : MISCELA,
    ...extra
  };
}

function resetStato() {
  stato.terreni = [];
  stato.lavoriByTerreno = {};
  stato.attivitaByTerreno = {};
  stato.vigneti = [];
  stato.frutteti = [];
  stato.categorie = [
    { id: 'cat-vite-1', codice: 'vite', nome: 'Vite' },
    { id: 'cat-frutt-1', codice: 'frutteto', nome: 'Frutteto' }
  ];
}

describe('1-2. righeExportRegistroUe con prodotto nullo o scheda', () => {
  it('haRecord false, prodotti [] e prodotti [null]: nessuna eccezione, Avversità da riga.avversitaPianificata', () => {
    const base = {
      data: '2026-11-12',
      avversitaPianificata: 'Oidio',
      terreno: 'Vigna Nord'
    };
    expect(() => righeExportRegistroUe([{ ...base, haRecord: false, prodotti: [] }])).not.toThrow();
    expect(() => righeExportRegistroUe([{ ...base, haRecord: true, prodotti: [] }])).not.toThrow();
    expect(() => righeExportRegistroUe([{ ...base, haRecord: true, prodotti: [null] }])).not.toThrow();
    expect(righeExportRegistroUe([{ ...base, haRecord: false, prodotti: [] }])[0].avversita).toBe('Oidio');
    expect(righeExportRegistroUe([{ ...base, haRecord: true, prodotti: [] }])[0].avversita).toBe('Oidio');
    expect(righeExportRegistroUe([{ ...base, haRecord: true, prodotti: [null] }])[0].avversita).toBe('Oidio');
  });

  it('con scheda usa avversita del prodotto e il fallback avversitaPianificata', () => {
    const [conAvversita] = righeExportRegistroUe([{
      haRecord: true,
      data: '2026-11-12',
      prodotti: [{ prodotto: 'Zolfo', avversita: 'Peronospora', avversitaPianificata: 'Oidio' }]
    }]);
    expect(conAvversita.avversita).toBe('Peronospora');
    const [fallback] = righeExportRegistroUe([{
      haRecord: true,
      data: '2026-11-12',
      prodotti: [{ prodotto: 'KESTREL', avversitaPianificata: 'Oidio' }]
    }]);
    expect(fallback.avversita).toBe('Oidio');
  });
});

describe('3. costruisciQuadernoCompleto misto', () => {
  it('lavoro senza miscela + righe con scheda: Excel e PDF senza errori', () => {
    const dati = {
      righeRegistro: [
        {
          id: 'lavoro:l-vuoto',
          haRecord: false,
          data: '2026-05-01',
          tipoLavoro: 'Trattamento',
          terreno: 'Vigna Nord',
          coltura: 'Sangiovese',
          prodotti: [],
          avversitaPianificata: 'Oidio'
        },
        {
          id: 'lavoro:l-scheda',
          haRecord: true,
          data: '2026-05-02',
          tipoLavoro: 'Trattamento',
          terreno: 'Vigna Est',
          coltura: 'Trebbiano',
          prodotti: [{ prodotto: 'Zolfo', avversita: 'Oidio', quantita: 8, unita: 'kg' }]
        }
      ]
    };
    const meta = {
      periodo: { inizio: '2026-01-01', fine: '2026-12-31', etichetta: 'Anno 2026' },
      dataGenerazione: new Date(2026, 11, 1),
      oggi: new Date(2026, 11, 1)
    };
    let quaderno;
    expect(() => { quaderno = costruisciQuadernoCompleto(dati, meta); }).not.toThrow();
    expect(quaderno.fogli.length).toBeGreaterThan(0);
    const oggetti = righeExportRegistroUe(dati.righeRegistro);
    expect(() => preparaDocumentoExport('registro', oggetti, { periodo: 'Anno 2026' })).not.toThrow();
    const documento = preparaDocumentoExport('registro', oggetti, { periodo: 'Anno 2026' });
    expect(documento.csv).toContain('Oidio');
    expect(documento.righe.length).toBe(2);
  });
});

describe('4. famigliaColtura', () => {
  it('vitigni, frutta, mais e pomodoro anche con categoria o id', () => {
    expect(famigliaColtura('Albana')).toBe('vigneto');
    expect(famigliaColtura('Sangiovese')).toBe('vigneto');
    expect(famigliaColtura('Trebbiano')).toBe('vigneto');
    expect(famigliaColtura({ coltura: 'Albana', colturaCategoria: 'Vite' })).toBe('vigneto');
    expect(famigliaColtura({ coltura: 'Sangiovese', colturaCategoria: 'Vite' })).toBe('vigneto');
    expect(famigliaColtura({ coltura: 'Trebbiano', colturaCategoria: 'Vite' })).toBe('vigneto');
    expect(famigliaColtura('Kiwi')).toBe('frutteto');
    expect(famigliaColtura('Pesco')).toBe('frutteto');
    expect(famigliaColtura({ coltura: 'Kiwi', colturaCategoria: 'Frutteto' })).toBe('frutteto');
    expect(famigliaColtura({ coltura: 'Pesco', colturaCategoria: 'Frutteto' })).toBe('frutteto');
    const ctx = {
      categoriaIds: {
        vigneto: new Set(['cat-vite-1']),
        frutteto: new Set(['cat-frutt-1'])
      }
    };
    expect(famigliaColtura({ coltura: 'Kiwi', colturaCategoria: 'cat-frutt-1' }, ctx)).toBe('frutteto');
    expect(famigliaColtura({ coltura: '', colturaCategoria: 'cat-frutt-1' }, ctx)).toBe('frutteto');
    expect(famigliaColtura({ coltura: '', colturaCategoria: 'cat-vite-1' }, ctx)).toBe('vigneto');
    expect(famigliaColtura('Mais')).toBe('seminativo');
    expect(famigliaColtura('Pomodoro')).toBe('orticole');
  });
});

describe('5-7. viste Tutti Vigneto e Frutteto', () => {
  beforeEach(() => {
    resetStato();
  });

  it('Vigneto Trattamenti Tutti 2026: Sangiovese, Trebbiano e Albana, senza duplicati', async () => {
    stato.terreni = [
      { id: 't-nord', nome: 'Vigna Nord Sangiovese', coltura: 'Sangiovese' },
      { id: 't-est', nome: 'Vigna Est Trebbiano', coltura: 'Trebbiano' },
      { id: 't-collina', nome: 'Vigna Collina Albana', coltura: 'Albana' }
    ];
    stato.lavoriByTerreno = {
      't-nord': [lavoro('l-nord', 't-nord')],
      't-est': [lavoro('l-est', 't-est')],
      't-collina': [lavoro('l-collina', 't-collina')]
    };
    stato.vigneti = [{ id: 'v-nord', terrenoId: 't-nord', varieta: 'Sangiovese' }];

    const { getLavoriAttivitaTrattamentiTuttiVigneti } = await import('../modules/vigneto/services/trattamenti-vigneto-service.js');
    const rows = await getLavoriAttivitaTrattamentiTuttiVigneti(2026, { filtroCategoria: 'trattamenti' });
    const nomi = rows.map((r) => r.terrenoLabel);
    expect(nomi).toEqual(expect.arrayContaining([
      'Vigna Nord Sangiovese',
      'Vigna Est Trebbiano',
      'Vigna Collina Albana'
    ]));
    expect(rows.filter((r) => r.lavoroId === 'l-nord')).toHaveLength(1);
    expect(rows.filter((r) => r.terrenoLabel === 'Vigna Nord Sangiovese')).toHaveLength(1);
  });

  it('Frutteto Trattamenti Tutti 2026: Kiwi e Pesche anche senza anagrafica frutteti', async () => {
    stato.terreni = [
      { id: 't-kiwi', nome: 'Kiwi', coltura: 'Kiwi' },
      { id: 't-pesche', nome: 'Pesche', coltura: 'Pesche' }
    ];
    stato.lavoriByTerreno = {
      't-kiwi': [lavoro('l-kiwi', 't-kiwi')],
      't-pesche': [lavoro('l-pesche', 't-pesche')]
    };
    stato.frutteti = [];

    const { getLavoriAttivitaTrattamentiTuttiFrutteti } = await import('../modules/frutteto/services/trattamenti-frutteto-service.js');
    const rows = await getLavoriAttivitaTrattamentiTuttiFrutteti(2026, { filtroCategoria: 'trattamenti' });
    const nomi = rows.map((r) => r.terrenoLabel);
    expect(nomi).toEqual(expect.arrayContaining(['Kiwi', 'Pesche']));
  });

  it('stessi casi per Concimazioni Tutti Vigneto e Frutteto', async () => {
    stato.terreni = [
      { id: 't-nord', nome: 'Vigna Nord Sangiovese', coltura: 'Sangiovese' },
      { id: 't-est', nome: 'Vigna Est Trebbiano', coltura: 'Trebbiano' },
      { id: 't-collina', nome: 'Vigna Collina Albana', coltura: 'Albana' },
      { id: 't-kiwi', nome: 'Kiwi', coltura: 'Kiwi' },
      { id: 't-pesche', nome: 'Pesche', coltura: 'Pesche' }
    ];
    stato.lavoriByTerreno = {
      't-nord': [lavoro('c-nord', 't-nord', { tipoLavoro: 'Concimazione' })],
      't-est': [lavoro('c-est', 't-est', { tipoLavoro: 'Concimazione' })],
      't-collina': [lavoro('c-collina', 't-collina', { tipoLavoro: 'Concimazione' })],
      't-kiwi': [lavoro('c-kiwi', 't-kiwi', { tipoLavoro: 'Concimazione' })],
      't-pesche': [lavoro('c-pesche', 't-pesche', { tipoLavoro: 'Concimazione' })]
    };

    const { getLavoriAttivitaTrattamentiTuttiVigneti } = await import('../modules/vigneto/services/trattamenti-vigneto-service.js');
    const { getLavoriAttivitaTrattamentiTuttiFrutteti } = await import('../modules/frutteto/services/trattamenti-frutteto-service.js');
    const vig = await getLavoriAttivitaTrattamentiTuttiVigneti(2026, { filtroCategoria: 'concimazione' });
    const fru = await getLavoriAttivitaTrattamentiTuttiFrutteti(2026, { filtroCategoria: 'concimazione' });
    expect(vig.map((r) => r.terrenoLabel)).toEqual(expect.arrayContaining([
      'Vigna Nord Sangiovese',
      'Vigna Est Trebbiano',
      'Vigna Collina Albana'
    ]));
    expect(fru.map((r) => r.terrenoLabel)).toEqual(expect.arrayContaining(['Kiwi', 'Pesche']));
  });
});

describe('8. righe senza anagrafica complete e in sola lettura', () => {
  beforeEach(() => {
    resetStato();
  });

  it('prodotti e quantità da miscela, niente Modifica/Elimina/Completa, annullato escluso', async () => {
    stato.terreni = [{ id: 't-est', nome: 'Vigna Est Trebbiano', coltura: 'Trebbiano', superficie: 2 }];
    stato.lavoriByTerreno = {
      't-est': [
        lavoro('l-ok', 't-est'),
        lavoro('l-ann', 't-est', { stato: 'annullato' })
      ]
    };

    const { getLavoriAttivitaTrattamentiTuttiVigneti } = await import('../modules/vigneto/services/trattamenti-vigneto-service.js');
    const rows = await getLavoriAttivitaTrattamentiTuttiVigneti(2026);
    expect(rows.map((r) => r.lavoroId)).toEqual(['l-ok']);
    const row = rows[0];
    expect(row.solaLetturaSenzaAnagrafica).toBe(true);
    expect(row.miscelaPrevista).toBeTruthy();
    const valori = valoriEffettiviRigaRegistro(row, { terreno: stato.terreni[0] });
    expect(valori.prodottoTesto).toContain('Zolfo');
    expect(valori.prodotti[0].quantita).toBe(8);
    expect(htmlCellaProdottiLista(row, false)).toContain('Zolfo');

    const pagina = readFileSync(path.join(root, 'shared/js/trattamenti-coltura-page.js'), 'utf8');
    const concV = readFileSync(path.join(root, 'modules/vigneto/js/concimazioni-page.js'), 'utf8');
    const concF = readFileSync(path.join(root, 'modules/frutteto/js/concimazioni-page.js'), 'utf8');
    expect(pagina).toContain('row.solaLetturaSenzaAnagrafica) ? \'\'');
    expect(concV).toContain('row.solaLetturaSenzaAnagrafica ? \'\'');
    expect(concF).toContain('row.solaLetturaSenzaAnagrafica ? \'\'');
  });

  it('fallback prodotti da movimenti magazzino se manca la miscela', async () => {
    stato.terreni = [{ id: 't-kiwi', nome: 'Kiwi', coltura: 'Kiwi', superficie: 2 }];
    stato.lavoriByTerreno = {
      't-kiwi': [lavoro('l-mov', 't-kiwi', { miscelaPrevista: null })]
    };
    const { righeRegistroTerreniSenzaAnagrafica } = await import('../modules/trattamenti/services/registro-terreni-senza-anagrafica.js');
    const rows = await righeRegistroTerreniSenzaAnagrafica({
      categoria: 'frutteto',
      idKey: 'fruttetoId',
      impianti: [],
      anno: 2026,
      filtroCategoria: 'trattamenti',
      getCodiceCategoria: async () => 'trattamenti'
    });
    const row = {
      ...rows[0],
      movimentiLavoro: [
        { lavoroId: 'l-mov', tipo: 'uscita', prodottoId: 'p-zolfo', prodotto: 'Zolfo', quantita: 8, prezzoUnitario: 1 }
      ]
    };
    const valori = valoriEffettiviRigaRegistro(row, { terreno: stato.terreni[0] });
    expect(valori.prodottoTesto).toContain('Zolfo');
    expect(valori.prodotti[0].quantita).toBe(8);
  });
});

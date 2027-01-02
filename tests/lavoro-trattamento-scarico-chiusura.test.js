/**
 * Scarico magazzino alla chiusura di un lavoro di trattamento: una sola volta.
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const syncScarichiMagazzinoTrattamento = vi.fn();
const updateDocument = vi.fn();
const getDocumentData = vi.fn();
const getCollectionData = vi.fn();
const hasModuleAccess = vi.fn();
const findVigneto = vi.fn();
const createVigneto = vi.fn();
const getTerreno = vi.fn();
const getAllProdotti = vi.fn();
const movimentiEsistenti = new Set();
let lavoroRiletto = null;

vi.mock('../core/services/tenant-service.js', () => ({
  hasModuleAccess: (...args) => hasModuleAccess(...args),
  getCurrentTenantId: () => 'tenant-faenza'
}));

vi.mock('../core/services/firebase-service.js', () => ({
  updateDocument: (...args) => updateDocument(...args),
  getDocumentData: (...args) => getDocumentData(...args),
  getCollectionData: (...args) => getCollectionData(...args)
}));

vi.mock('../core/services/terreni-service.js', () => ({
  getTerreno: (...args) => getTerreno(...args)
}));

vi.mock('../modules/vigneto/services/trattamenti-vigneto-service.js', () => ({
  findTrattamentoByLavoroId: (...args) => findVigneto(...args),
  createTrattamentoFromLavoro: (...args) => createVigneto(...args)
}));

vi.mock('../modules/frutteto/services/trattamenti-frutteto-service.js', () => ({
  findTrattamentoByLavoroId: async () => null,
  createTrattamentoFromLavoro: async () => null
}));

vi.mock('../modules/seminativo/services/trattamenti-service.js', () => ({
  findTrattamentoByLavoroId: async () => null,
  createTrattamentoFromLavoro: async () => null
}));

vi.mock('../modules/orticole/services/trattamenti-service.js', () => ({
  findTrattamentoByLavoroId: async () => null,
  createTrattamentoFromLavoro: async () => null
}));

const rimuoviMovimentiTrattamento = vi.fn();

vi.mock('../modules/magazzino/services/trattamento-scarico-magazzino-service.js', () => ({
  syncScarichiMagazzinoTrattamento: (...args) => syncScarichiMagazzinoTrattamento(...args),
  rimuoviMovimentiTrattamento: (...args) => rimuoviMovimentiTrattamento(...args)
}));

vi.mock('../modules/magazzino/services/prodotti-service.js', () => ({
  getAllProdotti: (...args) => getAllProdotti(...args)
}));

import {
  scaricaMagazzinoSeTrattamentoChiuso,
  scaricaMagazzinoSeAttivitaStandalone,
  stornaScaricoMagazzinoSeAttivitaStandalone,
  stornaScaricoMagazzinoSeLavoroRiaperto
} from '../core/services/lavoro-trattamento-scarico-chiusura.js';

const MISCELA = {
  prodotti: [{ prodottoId: 'p1', nome: 'Rame', dosePerEttaro: 2, unita: 'kg' }]
};

const MISCELA_DUE_PRODOTTI = {
  prodotti: [
    { prodottoId: 'poltiglia', nome: 'POLTIGLIA BORDOLESE', dosePerEttaro: 5, unita: 'kg' },
    { prodottoId: 'karate-zeon', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1.7, unita: 'l' }
  ]
};

function trattamentoVigneto(prodotti, movimentoIds = []) {
  return {
    vignetoId: 'v1',
    trattamentoId: 'tr1',
    trattamento: {
      data: '2026-06-10',
      prodotti,
      magazzinoMovimentoIds: movimentoIds
    }
  };
}

describe('scaricaMagazzinoSeTrattamentoChiuso', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    movimentiEsistenti.clear();
    movimentiEsistenti.add('mov-1');
    movimentiEsistenti.add('mov-2');
    movimentiEsistenti.add('mov-scheda');
    lavoroRiletto = null;
    hasModuleAccess.mockResolvedValue(true);
    updateDocument.mockResolvedValue(undefined);
    getCollectionData.mockResolvedValue([]);
    getDocumentData.mockImplementation(async (collection, id) => {
      if (collection === 'movimentiMagazzino') {
        return movimentiEsistenti.has(id) ? { id, tipo: 'uscita' } : null;
      }
      if (collection === 'lavori') return lavoroRiletto;
      return null;
    });
    syncScarichiMagazzinoTrattamento.mockImplementation(async (params) => {
      const prodotti = Array.isArray(params && params.prodotti) ? params.prodotti : [];
      const movimentoIds = prodotti.length > 1 ? ['mov-1', 'mov-2'] : ['mov-1'];
      movimentoIds.forEach((id) => movimentiEsistenti.add(id));
      return { movimentoIds };
    });
    createVigneto.mockResolvedValue(null);
    getTerreno.mockResolvedValue(null);
    findVigneto.mockResolvedValue(null);
    getAllProdotti.mockResolvedValue([]);
  });

  it('scarica una sola volta se il trattamento non ha ancora movimenti', async () => {
    findVigneto.mockResolvedValue(trattamentoVigneto([{ prodottoId: 'p1', quantita: 2 }]));

    const primo = await scaricaMagazzinoSeTrattamentoChiuso({ id: 'lav-1' });
    expect(primo.skipped).toBe(false);
    expect(primo.eseguito).toBe(true);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    expect(updateDocument).toHaveBeenCalledTimes(2);
    expect(updateDocument).toHaveBeenCalledWith(
      'lavori',
      'lav-1',
      expect.objectContaining({ magazzinoMovimentoIds: ['mov-1'] }),
      'tenant-faenza'
    );

    findVigneto.mockResolvedValue(trattamentoVigneto([{ prodottoId: 'p1', quantita: 2 }], ['mov-1']));
    const secondo = await scaricaMagazzinoSeTrattamentoChiuso({ id: 'lav-1' });
    expect(secondo.skipped).toBe(true);
    expect(secondo.motivo).toBe('gia-scaricato');
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
  });

  it('non scarica prodotti scritti a mano senza collegamento al magazzino', async () => {
    findVigneto.mockResolvedValue(trattamentoVigneto([{ prodotto: 'Rame a mano' }]));
    const esito = await scaricaMagazzinoSeTrattamentoChiuso({ id: 'lav-2' });
    expect(esito.skipped).toBe(true);
    expect(esito.eseguito).toBe(false);
    expect(esito.motivo).toBe('nessun-prodotto-magazzino');
    expect(syncScarichiMagazzinoTrattamento).not.toHaveBeenCalled();
  });

  it('se manca il trattamento lo crea dalla miscela e scarica dose × superficie una sola volta', async () => {
    findVigneto
      .mockResolvedValueOnce(null)
      .mockResolvedValue(trattamentoVigneto([]));
    createVigneto.mockResolvedValue('tr1');

    const lavoro = {
      id: 'lav-3',
      terrenoId: 't1',
      superficieTotaleLavorata: 1.63,
      miscelaPrevista: MISCELA
    };
    const primo = await scaricaMagazzinoSeTrattamentoChiuso(lavoro);
    expect(createVigneto).toHaveBeenCalledWith('lav-3');
    expect(primo.eseguito).toBe(true);
    expect(primo.skipped).toBe(false);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    const prodottiScarico = syncScarichiMagazzinoTrattamento.mock.calls[0][0].prodotti;
    expect(prodottiScarico[0].prodottoId).toBe('p1');
    expect(prodottiScarico[0].quantita).toBeCloseTo(3.26, 4);

    findVigneto.mockResolvedValue(trattamentoVigneto(prodottiScarico, ['mov-1']));
    const secondo = await scaricaMagazzinoSeTrattamentoChiuso(lavoro);
    expect(secondo.motivo).toBe('gia-scaricato');
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
  });

  it('se il trattamento ha solo righe vuote ricostruisce dalla miscela e scarica una sola volta', async () => {
    findVigneto.mockResolvedValue(trattamentoVigneto([{ prodottoId: null, prodotto: '', quantita: null }]));

    const lavoro = {
      id: 'lav-4',
      superficie: 1.63,
      miscelaPrevista: MISCELA
    };
    const primo = await scaricaMagazzinoSeTrattamentoChiuso(lavoro);
    expect(primo.eseguito).toBe(true);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    const prodottiScarico = syncScarichiMagazzinoTrattamento.mock.calls[0][0].prodotti;
    expect(prodottiScarico[0].quantita).toBeCloseTo(3.26, 4);
    expect(updateDocument).toHaveBeenCalled();

    findVigneto.mockResolvedValue(trattamentoVigneto(prodottiScarico, ['mov-1']));
    const secondo = await scaricaMagazzinoSeTrattamentoChiuso(lavoro);
    expect(secondo.skipped).toBe(true);
    expect(secondo.motivo).toBe('gia-scaricato');
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
  });

  it('senza prodotti validi restituisce eseguito false con motivo', async () => {
    findVigneto.mockResolvedValue(trattamentoVigneto([]));
    const esito = await scaricaMagazzinoSeTrattamentoChiuso({
      id: 'lav-5',
      miscelaPrevista: { prodotti: [] }
    });
    expect(esito.eseguito).toBe(false);
    expect(esito.skipped).toBe(true);
    expect(esito.motivo).toBe('nessun-prodotto-previsto');
    expect(syncScarichiMagazzinoTrattamento).not.toHaveBeenCalled();
  });

  it('senza scheda coltura scarica dalla miscela del lavoro e salva i movimenti sul lavoro', async () => {
    const lavoro = {
      id: 'lav-6',
      tipoLavoro: 'Trattamento Insetticida Meccanico',
      terrenoId: 't-faenza',
      dataInizio: '2026-12-20',
      superficieTotaleLavorata: 1.63,
      miscelaPrevista: {
        prodotti: [{ prodottoId: 'karate-zeon', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1.7, unita: 'l' }]
      }
    };

    const primo = await scaricaMagazzinoSeTrattamentoChiuso(lavoro);
    expect(createVigneto).toHaveBeenCalledWith('lav-6');
    expect(primo.eseguito).toBe(true);
    expect(primo.skipped).toBe(false);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    const chiamata = syncScarichiMagazzinoTrattamento.mock.calls[0][0];
    expect(chiamata.trattamentoId).toBe('lav-6');
    expect(chiamata.colturaId).toBe('t-faenza');
    expect(chiamata.prodotti[0].prodottoId).toBe('karate-zeon');
    expect(chiamata.prodotti[0].quantita).toBeCloseTo(2.771, 3);
    expect(updateDocument).toHaveBeenCalledWith(
      'lavori',
      'lav-6',
      { magazzinoMovimentoIds: ['mov-1'] },
      'tenant-faenza'
    );

    const secondo = await scaricaMagazzinoSeTrattamentoChiuso({
      ...lavoro,
      magazzinoMovimentoIds: ['mov-1']
    });
    expect(secondo.skipped).toBe(true);
    expect(secondo.motivo).toBe('gia-scaricato');
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
  });

  it('seconda chiamata su lavoro già scaricato non duplica i movimenti', async () => {
    lavoroRiletto = {
      id: 'lav-7',
      magazzinoMovimentoIds: ['mov-1']
    };
    const esito = await scaricaMagazzinoSeTrattamentoChiuso({
      id: 'lav-7',
      tipoLavoro: 'Trattamento Insetticida Meccanico',
      terrenoId: 't-faenza',
      superficieTotaleLavorata: 1.63,
      miscelaPrevista: {
        prodotti: [{ prodottoId: 'karate-zeon', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1.7, unita: 'l' }]
      }
    });
    expect(esito.skipped).toBe(true);
    expect(esito.motivo).toBe('gia-scaricato');
    expect(syncScarichiMagazzinoTrattamento).not.toHaveBeenCalled();
    expect(updateDocument).not.toHaveBeenCalled();
  });

  it('lavoro senza scheda coltura con tipo trattamento e miscela scarica prodotto e dose', async () => {
    const lavoro = {
      id: 'lav-8',
      tipoLavoro: 'Trattamento Insetticida Meccanico',
      terrenoId: 't-faenza',
      dataInizio: '2026-12-20',
      superficieTotaleLavorata: 1.63,
      miscelaPrevista: {
        prodotti: [{ prodottoId: 'karate-zeon', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1.7, unita: 'l' }]
      }
    };

    const esito = await scaricaMagazzinoSeTrattamentoChiuso(lavoro);
    expect(esito.eseguito).toBe(true);
    expect(esito.skipped).toBe(false);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    const chiamata = syncScarichiMagazzinoTrattamento.mock.calls[0][0];
    expect(chiamata.prodotti[0].prodottoId).toBe('karate-zeon');
    expect(chiamata.prodotti[0].quantita).toBeCloseTo(2.771, 3);
  });

  it('scheda collegata con righe vuote fa fallback allo scarico diretto senza doppi movimenti', async () => {
    findVigneto.mockResolvedValue(trattamentoVigneto([{ prodottoId: null, prodotto: '', quantita: null }]));
    syncScarichiMagazzinoTrattamento
      .mockResolvedValueOnce({ saltato: true, movimentoIds: [] })
      .mockResolvedValueOnce({ movimentoIds: ['mov-1'] });

    const lavoro = {
      id: 'lav-9',
      tipoLavoro: 'Trattamento Insetticida Meccanico',
      terrenoId: 't-faenza',
      superficieTotaleLavorata: 1.63,
      miscelaPrevista: {
        prodotti: [{ prodottoId: 'karate-zeon', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1.7, unita: 'l' }]
      }
    };

    const primo = await scaricaMagazzinoSeTrattamentoChiuso(lavoro);
    expect(primo.eseguito).toBe(true);
    expect(primo.skipped).toBe(false);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(2);
    expect(syncScarichiMagazzinoTrattamento.mock.calls[1][0].modulo).toBe('lavoro');
    expect(updateDocument).toHaveBeenCalledWith(
      'lavori',
      'lav-9',
      { magazzinoMovimentoIds: ['mov-1'] },
      'tenant-faenza'
    );

    lavoroRiletto = {
      id: 'lav-9',
      magazzinoMovimentoIds: ['mov-1']
    };
    const secondo = await scaricaMagazzinoSeTrattamentoChiuso(lavoro);
    expect(secondo.skipped).toBe(true);
    expect(secondo.motivo).toBe('gia-scaricato');
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(2);
  });

  it('rilegge il lavoro da Firestore se in memoria manca tipoLavoro ma c’è la miscela sul documento', async () => {
    lavoroRiletto = {
      id: 'lav-10',
      tipoLavoro: 'Trattamento Insetticida Meccanico',
      terrenoId: 't-faenza',
      superficieTotaleLavorata: 1.63,
      miscelaPrevista: {
        prodotti: [{ prodottoId: 'karate-zeon', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1.7, unita: 'l' }]
      }
    };

    const esito = await scaricaMagazzinoSeTrattamentoChiuso({ id: 'lav-10' });
    expect(getDocumentData).toHaveBeenCalledWith('lavori', 'lav-10', 'tenant-faenza');
    expect(esito.eseguito).toBe(true);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    expect(syncScarichiMagazzinoTrattamento.mock.calls[0][0].prodotti[0].prodottoId).toBe('karate-zeon');
  });

  it('risolve per nome univoco una riga miscela senza prodottoId e scarica', async () => {
    getAllProdotti.mockResolvedValue([
      { id: 'karate-zeon', nome: 'KARATE ZEON 1.5' }
    ]);

    const esito = await scaricaMagazzinoSeTrattamentoChiuso({
      id: 'lav-11',
      tipoLavoro: 'Trattamento Insetticida Meccanico',
      terrenoId: 't-faenza',
      superficieTotaleLavorata: 1.63,
      miscelaPrevista: {
        prodotti: [{ nome: '  karate zeon 1.5  ', dosePerEttaro: 1.7, unita: 'l' }]
      }
    });

    expect(esito.eseguito).toBe(true);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    expect(syncScarichiMagazzinoTrattamento.mock.calls[0][0].prodotti[0].prodottoId).toBe('karate-zeon');
  });

  it('non indovina il prodotto se il nome è ambiguo o assente in magazzino', async () => {
    getAllProdotti.mockResolvedValue([
      { id: 'k1', nome: 'KARATE ZEON 1.5' },
      { id: 'k2', nome: 'Karate Zeon 1.5' }
    ]);

    const ambiguo = await scaricaMagazzinoSeTrattamentoChiuso({
      id: 'lav-12',
      tipoLavoro: 'Trattamento Insetticida Meccanico',
      terrenoId: 't-faenza',
      superficieTotaleLavorata: 1.63,
      miscelaPrevista: {
        prodotti: [{ nome: 'KARATE ZEON 1.5', dosePerEttaro: 1.7, unita: 'l' }]
      }
    });
    expect(ambiguo.skipped).toBe(true);
    expect(ambiguo.motivo).toBe('nessun-prodotto-magazzino');
    expect(syncScarichiMagazzinoTrattamento).not.toHaveBeenCalled();

    getAllProdotti.mockResolvedValue([{ id: 'altro', nome: 'Rame' }]);
    const assente = await scaricaMagazzinoSeTrattamentoChiuso({
      id: 'lav-13',
      tipoLavoro: 'Trattamento Insetticida Meccanico',
      terrenoId: 't-faenza',
      superficieTotaleLavorata: 1.63,
      miscelaPrevista: {
        prodotti: [{ nome: 'KARATE ZEON 1.5', dosePerEttaro: 1.7, unita: 'l' }]
      }
    });
    expect(assente.skipped).toBe(true);
    expect(assente.motivo).toBe('nessun-prodotto-magazzino');
    expect(syncScarichiMagazzinoTrattamento).not.toHaveBeenCalled();
  });

  it('scheda vigneto con un solo prodotto unisce il secondo della miscela e scarica entrambi', async () => {
    findVigneto.mockResolvedValue(trattamentoVigneto([
      { prodottoId: 'poltiglia', prodotto: 'POLTIGLIA BORDOLESE', quantita: 8.15 }
    ]));
    syncScarichiMagazzinoTrattamento.mockResolvedValue({ movimentoIds: ['mov-1', 'mov-2'] });

    const lavoro = {
      id: 'lav-14',
      tipoLavoro: 'Trattamento Insetticida Meccanico',
      terrenoId: 't-faenza',
      superficieTotaleLavorata: 1.63,
      miscelaPrevista: MISCELA_DUE_PRODOTTI
    };

    const esito = await scaricaMagazzinoSeTrattamentoChiuso(lavoro);
    expect(esito.eseguito).toBe(true);
    expect(esito.skipped).toBe(false);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    const prodottiScarico = syncScarichiMagazzinoTrattamento.mock.calls[0][0].prodotti;
    const ids = prodottiScarico.map((riga) => riga.prodottoId).sort();
    expect(ids).toEqual(['karate-zeon', 'poltiglia']);
    const karate = prodottiScarico.find((riga) => riga.prodottoId === 'karate-zeon');
    expect(karate.quantita).toBeCloseTo(2.771, 3);
  });

  it('scheda con riga incompleta unisce i prodotti mancanti della miscela a due voci', async () => {
    findVigneto.mockResolvedValue(trattamentoVigneto([
      { prodottoId: 'poltiglia', prodotto: 'POLTIGLIA BORDOLESE', quantita: 8.15 },
      { prodottoId: null, prodotto: '', quantita: null }
    ]));
    getAllProdotti.mockResolvedValue([
      { id: 'karate-zeon', nome: 'KARATE ZEON 1.5' }
    ]);
    syncScarichiMagazzinoTrattamento.mockResolvedValue({ movimentoIds: ['mov-1', 'mov-2'] });

    const esito = await scaricaMagazzinoSeTrattamentoChiuso({
      id: 'lav-15',
      tipoLavoro: 'Trattamento Insetticida Meccanico',
      superficieTotaleLavorata: 1.63,
      miscelaPrevista: {
        prodotti: [
          { prodottoId: 'poltiglia', nome: 'POLTIGLIA BORDOLESE', dosePerEttaro: 5, unita: 'kg' },
          { nome: 'KARATE ZEON 1.5', dosePerEttaro: 1.7, unita: 'l' }
        ]
      }
    });

    expect(esito.eseguito).toBe(true);
    const prodottiScarico = syncScarichiMagazzinoTrattamento.mock.calls[0][0].prodotti;
    expect(prodottiScarico.some((riga) => riga.prodottoId === 'karate-zeon')).toBe(true);
    expect(prodottiScarico.some((riga) => riga.prodottoId === 'poltiglia')).toBe(true);
  });

  it('se la scrittura sulla scheda collegata fallisce scarica dalla miscela senza doppi movimenti', async () => {
    findVigneto.mockResolvedValue(trattamentoVigneto([
      { prodottoId: 'poltiglia', prodotto: 'POLTIGLIA BORDOLESE', quantita: 8.15 },
      { prodottoId: 'karate-zeon', prodotto: 'KARATE ZEON 1.5', quantita: 2.771 }
    ]));
    updateDocument.mockImplementation(async (path) => {
      if (String(path).includes('trattamenti')) {
        throw new Error('scrittura scheda non riuscita');
      }
    });
    syncScarichiMagazzinoTrattamento
      .mockResolvedValueOnce({ movimentoIds: ['mov-scheda'] })
      .mockResolvedValueOnce({ movimentoIds: ['mov-1', 'mov-2'] });

    const lavoro = {
      id: 'lav-16',
      tipoLavoro: 'Trattamento Insetticida Meccanico',
      terrenoId: 't-faenza',
      superficieTotaleLavorata: 1.63,
      miscelaPrevista: MISCELA_DUE_PRODOTTI
    };

    const primo = await scaricaMagazzinoSeTrattamentoChiuso(lavoro);
    expect(primo.eseguito).toBe(true);
    expect(primo.skipped).toBe(false);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(2);
    expect(syncScarichiMagazzinoTrattamento.mock.calls[0][0].modulo).toBe('vigneto');
    expect(syncScarichiMagazzinoTrattamento.mock.calls[1][0].modulo).toBe('vigneto');
    expect(updateDocument).toHaveBeenCalledWith(
      'lavori',
      'lav-16',
      { magazzinoMovimentoIds: ['mov-1', 'mov-2'] },
      'tenant-faenza'
    );

    movimentiEsistenti.add('mov-2');
    lavoroRiletto = { id: 'lav-16', magazzinoMovimentoIds: ['mov-1', 'mov-2'] };
    const secondo = await scaricaMagazzinoSeTrattamentoChiuso(lavoro);
    expect(secondo.skipped).toBe(true);
    expect(secondo.motivo).toBe('gia-scaricato');
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(2);
  });

  it('se i movimenti della scheda esistono già dopo errore di scrittura non rifà lo scarico', async () => {
    findVigneto.mockResolvedValue(trattamentoVigneto([
      { prodottoId: 'karate-zeon', prodotto: 'KARATE ZEON 1.5', quantita: 2.771 }
    ]));
    updateDocument.mockImplementation(async (path) => {
      if (String(path).includes('trattamenti')) {
        throw new Error('scrittura scheda non riuscita');
      }
    });
    syncScarichiMagazzinoTrattamento.mockResolvedValue({ movimentoIds: ['mov-scheda'] });
    getCollectionData.mockResolvedValue([
      { id: 'mov-scheda', tipo: 'uscita', lavoroId: 'lav-17' }
    ]);

    const esito = await scaricaMagazzinoSeTrattamentoChiuso({
      id: 'lav-17',
      tipoLavoro: 'Trattamento Insetticida Meccanico',
      terrenoId: 't-faenza',
      superficieTotaleLavorata: 1.63,
      miscelaPrevista: {
        prodotti: [{ prodottoId: 'karate-zeon', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1.7, unita: 'l' }]
      }
    });

    expect(esito.eseguito).toBe(true);
    expect(esito.skipped).toBe(false);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    expect(updateDocument).toHaveBeenCalledWith(
      'lavori',
      'lav-17',
      { magazzinoMovimentoIds: ['mov-scheda'] },
      'tenant-faenza'
    );
  });

  it('ID movimento orfani sul lavoro non bloccano con un falso già scaricato', async () => {
    movimentiEsistenti.clear();
    lavoroRiletto = {
      id: 'lav-18',
      tipoLavoro: 'Trattamento Insetticida Meccanico',
      terrenoId: 't-faenza',
      superficieTotaleLavorata: 1.63,
      magazzinoMovimentoIds: ['mov-orfano'],
      miscelaPrevista: {
        prodotti: [{ prodottoId: 'karate-zeon', nome: 'KARATE ZEON 1.5', dosePerEttaro: 1.7, unita: 'l' }]
      }
    };

    const esito = await scaricaMagazzinoSeTrattamentoChiuso({ id: 'lav-18' });
    expect(esito.eseguito).toBe(true);
    expect(esito.skipped).toBe(false);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    expect(updateDocument).toHaveBeenCalledWith(
      'lavori',
      'lav-18',
      { magazzinoMovimentoIds: ['mov-1'] },
      'tenant-faenza'
    );
  });

  it('ID movimento orfani sulla scheda collegata non bloccano con un falso già scaricato', async () => {
    movimentiEsistenti.clear();
    findVigneto.mockResolvedValue(trattamentoVigneto(
      [{ prodottoId: 'p1', quantita: 2 }],
      ['mov-orfano']
    ));

    const esito = await scaricaMagazzinoSeTrattamentoChiuso({
      id: 'lav-19',
      superficieTotaleLavorata: 1.63,
      miscelaPrevista: MISCELA
    });
    expect(esito.eseguito).toBe(true);
    expect(esito.skipped).toBe(false);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
  });

  it('fertirrigazione, semina e tipo creato in azienda con prodotti scaricano il magazzino', async () => {
    const casi = [
      { id: 'lav-fert', tipoLavoro: 'Fertirrigazione' },
      { id: 'lav-sem', tipoLavoro: 'Semina mais' },
      { id: 'lav-custom', tipoLavoro: 'Passaggio speciale azienda' }
    ];
    for (const caso of casi) {
      vi.clearAllMocks();
      hasModuleAccess.mockResolvedValue(true);
      updateDocument.mockResolvedValue(undefined);
      getCollectionData.mockResolvedValue([]);
      getDocumentData.mockImplementation(async (collection, id) => {
        if (collection === 'movimentiMagazzino') {
          return movimentiEsistenti.has(id) ? { id, tipo: 'uscita' } : null;
        }
        return null;
      });
      syncScarichiMagazzinoTrattamento.mockResolvedValue({ movimentoIds: ['mov-1'] });
      createVigneto.mockResolvedValue(null);
      getTerreno.mockResolvedValue(null);
      findVigneto.mockResolvedValue(null);
      getAllProdotti.mockResolvedValue([]);

      const esito = await scaricaMagazzinoSeTrattamentoChiuso({
        id: caso.id,
        tipoLavoro: caso.tipoLavoro,
        terrenoId: 't-faenza',
        superficieTotaleLavorata: 1.63,
        miscelaPrevista: MISCELA
      });
      expect(esito.eseguito).toBe(true);
      expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    }
  });
});

describe('scarico e storno attività standalone del Diario', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    movimentiEsistenti.clear();
    movimentiEsistenti.add('mov-att-1');
    lavoroRiletto = null;
    hasModuleAccess.mockResolvedValue(true);
    updateDocument.mockResolvedValue(undefined);
    getCollectionData.mockResolvedValue([]);
    getDocumentData.mockImplementation(async (collection, id) => {
      if (collection === 'movimentiMagazzino') {
        return movimentiEsistenti.has(id) ? { id, tipo: 'uscita' } : null;
      }
      if (collection === 'attivita') return lavoroRiletto;
      return null;
    });
    movimentiEsistenti.add('mov-att-1');
    syncScarichiMagazzinoTrattamento.mockResolvedValue({ movimentoIds: ['mov-att-1'] });
    rimuoviMovimentiTrattamento.mockResolvedValue(undefined);
    getAllProdotti.mockResolvedValue([]);
  });

  it('scarica una sola volta un’attività senza lavoro collegato con prodotti in miscela', async () => {
    const attivita = {
      id: 'att-1',
      tipoLavoro: 'Concimazione minerale',
      terrenoId: 't1',
      superficie: 2,
      miscelaPrevista: MISCELA
    };
    const primo = await scaricaMagazzinoSeAttivitaStandalone(attivita, { attivitaId: 'att-1' });
    expect(primo.eseguito).toBe(true);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    expect(syncScarichiMagazzinoTrattamento.mock.calls[0][0].modulo).toBe('attivita');
    expect(updateDocument).toHaveBeenCalledWith(
      'attivita',
      'att-1',
      expect.objectContaining({ magazzinoMovimentoIds: ['mov-att-1'] }),
      'tenant-faenza'
    );

    lavoroRiletto = { ...attivita, magazzinoMovimentoIds: ['mov-att-1'] };
    const secondo = await scaricaMagazzinoSeAttivitaStandalone(attivita, { attivitaId: 'att-1' });
    expect(secondo.skipped).toBe(true);
    expect(secondo.motivo).toBe('gia-scaricato');
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
  });

  it('non scarica un’attività collegata a un lavoro', async () => {
    const esito = await scaricaMagazzinoSeAttivitaStandalone({
      id: 'att-2',
      lavoroId: 'lav-1',
      miscelaPrevista: MISCELA
    }, { attivitaId: 'att-2' });
    expect(esito.skipped).toBe(true);
    expect(syncScarichiMagazzinoTrattamento).not.toHaveBeenCalled();
  });

  it('storna i movimenti dell’attività standalone e azzera i riferimenti', async () => {
    lavoroRiletto = {
      id: 'att-3',
      magazzinoMovimentoIds: ['mov-att-1']
    };
    const esito = await stornaScaricoMagazzinoSeAttivitaStandalone('att-3', lavoroRiletto);
    expect(esito.stornati).toBe(1);
    expect(updateDocument).toHaveBeenCalledWith(
      'attivita',
      'att-3',
      expect.objectContaining({ magazzinoMovimentoIds: [] }),
      'tenant-faenza'
    );
  });

  it('alla riapertura del lavoro storna anche i movimenti scritti sul documento lavoro', async () => {
    getDocumentData.mockImplementation(async (collection, id) => {
      if (collection === 'lavori') {
        return { id, magazzinoMovimentoIds: ['mov-1'] };
      }
      if (collection === 'movimentiMagazzino') return { id, tipo: 'uscita' };
      return null;
    });
    const esito = await stornaScaricoMagazzinoSeLavoroRiaperto('lav-1', {
      id: 'lav-1',
      magazzinoMovimentoIds: ['mov-1']
    });
    expect(esito.stornati).toBeGreaterThan(0);
  });
});

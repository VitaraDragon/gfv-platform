/**
 * Scarico magazzino alla chiusura di un lavoro di trattamento: una sola volta.
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const syncScarichiMagazzinoTrattamento = vi.fn();
const updateDocument = vi.fn();
const getDocumentData = vi.fn();
const hasModuleAccess = vi.fn();
const findVigneto = vi.fn();
const createVigneto = vi.fn();
const getTerreno = vi.fn();

vi.mock('../core/services/tenant-service.js', () => ({
  hasModuleAccess: (...args) => hasModuleAccess(...args),
  getCurrentTenantId: () => 'tenant-faenza'
}));

vi.mock('../core/services/firebase-service.js', () => ({
  updateDocument: (...args) => updateDocument(...args),
  getDocumentData: (...args) => getDocumentData(...args)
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

vi.mock('../modules/magazzino/services/trattamento-scarico-magazzino-service.js', () => ({
  syncScarichiMagazzinoTrattamento: (...args) => syncScarichiMagazzinoTrattamento(...args)
}));

import { scaricaMagazzinoSeTrattamentoChiuso } from '../core/services/lavoro-trattamento-scarico-chiusura.js';

const MISCELA = {
  prodotti: [{ prodottoId: 'p1', nome: 'Rame', dosePerEttaro: 2, unita: 'kg' }]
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
    hasModuleAccess.mockResolvedValue(true);
    updateDocument.mockResolvedValue(undefined);
    getDocumentData.mockResolvedValue(null);
    syncScarichiMagazzinoTrattamento.mockResolvedValue({ movimentoIds: ['mov-1'] });
    createVigneto.mockResolvedValue(null);
    getTerreno.mockResolvedValue(null);
    findVigneto.mockResolvedValue(null);
  });

  it('scarica una sola volta se il trattamento non ha ancora movimenti', async () => {
    findVigneto.mockResolvedValue(trattamentoVigneto([{ prodottoId: 'p1', quantita: 2 }]));

    const primo = await scaricaMagazzinoSeTrattamentoChiuso({ id: 'lav-1' });
    expect(primo.skipped).toBe(false);
    expect(primo.eseguito).toBe(true);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    expect(updateDocument).toHaveBeenCalledTimes(1);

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
    expect(esito.motivo).toBeTruthy();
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
    getDocumentData.mockResolvedValue({
      id: 'lav-7',
      magazzinoMovimentoIds: ['mov-1']
    });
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
});

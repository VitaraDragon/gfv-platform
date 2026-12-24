/**
 * Scarico magazzino alla chiusura di un lavoro di trattamento: una sola volta.
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const syncScarichiMagazzinoTrattamento = vi.fn();
const updateDocument = vi.fn();
const hasModuleAccess = vi.fn();
const findVigneto = vi.fn();

vi.mock('../core/services/tenant-service.js', () => ({
  hasModuleAccess: (...args) => hasModuleAccess(...args),
  getCurrentTenantId: () => 'tenant-faenza'
}));

vi.mock('../core/services/firebase-service.js', () => ({
  updateDocument: (...args) => updateDocument(...args)
}));

vi.mock('../modules/vigneto/services/trattamenti-vigneto-service.js', () => ({
  findTrattamentoByLavoroId: (...args) => findVigneto(...args)
}));

vi.mock('../modules/frutteto/services/trattamenti-frutteto-service.js', () => ({
  findTrattamentoByLavoroId: async () => null
}));

vi.mock('../modules/seminativo/services/trattamenti-service.js', () => ({
  findTrattamentoByLavoroId: async () => null
}));

vi.mock('../modules/orticole/services/trattamenti-service.js', () => ({
  findTrattamentoByLavoroId: async () => null
}));

vi.mock('../modules/magazzino/services/trattamento-scarico-magazzino-service.js', () => ({
  syncScarichiMagazzinoTrattamento: (...args) => syncScarichiMagazzinoTrattamento(...args)
}));

import { scaricaMagazzinoSeTrattamentoChiuso } from '../core/services/lavoro-trattamento-scarico-chiusura.js';

describe('scaricaMagazzinoSeTrattamentoChiuso', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hasModuleAccess.mockResolvedValue(true);
    updateDocument.mockResolvedValue(undefined);
    syncScarichiMagazzinoTrattamento.mockResolvedValue({ movimentoIds: ['mov-1'] });
  });

  it('scarica una sola volta se il trattamento non ha ancora movimenti', async () => {
    findVigneto.mockResolvedValue({
      vignetoId: 'v1',
      trattamentoId: 'tr1',
      trattamento: {
        data: '2026-06-10',
        prodotti: [{ prodottoId: 'p1', quantita: 2 }],
        magazzinoMovimentoIds: []
      }
    });

    const primo = await scaricaMagazzinoSeTrattamentoChiuso({ id: 'lav-1' });
    expect(primo.skipped).toBe(false);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    expect(updateDocument).toHaveBeenCalledTimes(1);

    findVigneto.mockResolvedValue({
      vignetoId: 'v1',
      trattamentoId: 'tr1',
      trattamento: {
        data: '2026-06-10',
        prodotti: [{ prodottoId: 'p1', quantita: 2 }],
        magazzinoMovimentoIds: ['mov-1']
      }
    });
    const secondo = await scaricaMagazzinoSeTrattamentoChiuso({ id: 'lav-1' });
    expect(secondo.skipped).toBe(true);
    expect(secondo.motivo).toBe('gia-scaricato');
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
  });

  it('non scarica prodotti scritti a mano senza collegamento al magazzino', async () => {
    findVigneto.mockResolvedValue({
      vignetoId: 'v1',
      trattamentoId: 'tr1',
      trattamento: {
        prodotti: [{ prodotto: 'Rame a mano' }],
        magazzinoMovimentoIds: []
      }
    });
    const esito = await scaricaMagazzinoSeTrattamentoChiuso({ id: 'lav-2' });
    expect(esito.skipped).toBe(true);
    expect(esito.motivo).toBe('nessun-prodotto-magazzino');
    expect(syncScarichiMagazzinoTrattamento).not.toHaveBeenCalled();
  });
});

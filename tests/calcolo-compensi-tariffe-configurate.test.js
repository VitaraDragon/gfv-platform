/**
 * @vitest-environment node
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';

const getDoc = vi.fn();
const doc = vi.fn((...args) => ({ path: args.join('/') }));
const getDb = vi.fn(() => ({}));

vi.mock('../core/services/firebase-service.js', () => ({
  getDb: (...a) => getDb(...a),
  doc: (...a) => doc(...a),
  getDoc: (...a) => getDoc(...a)
}));

describe('getTariffaOperaio vs getTariffaOperaioConfigurata', () => {
  beforeEach(() => {
    vi.resetModules();
    getDoc.mockReset();
    getDb.mockClear();
  });

  it('getTariffaOperaio continua a dare default 10/12/15 (compensi invariati)', async () => {
    getDoc.mockResolvedValue({ exists: () => false });
    const { getTariffaOperaio } = await import('../core/services/calcolo-compensi-service.js');
    const t = await getTariffaOperaio('t1', { tipoOperaio: 'semplice' });
    expect(t).toBe(10);
    const t2 = await getTariffaOperaio('t1', { tipoOperaio: 'specializzato' });
    expect(t2).toBe(12);
    const t3 = await getTariffaOperaio('t1', { tipoOperaio: 'trattorista' });
    expect(t3).toBe(15);
  });

  it('getTariffaOperaioConfigurata → null senza config; numero se presente', async () => {
    getDoc.mockResolvedValue({ exists: () => false });
    const mod = await import('../core/services/calcolo-compensi-service.js');
    const missing = await mod.getTariffaOperaioConfigurata('t1', { tipoOperaio: 'semplice' });
    expect(missing).toBeNull();

    getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ speciale: 22 })
    });
    const ok = await mod.getTariffaOperaioConfigurata('t1', { tipoOperaio: 'speciale' });
    expect(ok).toBe(22);

    const personalizzata = await mod.getTariffaOperaioConfigurata('t1', {
      tariffaPersonalizzata: 19
    });
    expect(personalizzata).toBe(19);

    const zero = await mod.getTariffaOperaioConfigurata('t1', {
      tariffaPersonalizzata: 0
    });
    expect(zero).toBeNull();
  });
});

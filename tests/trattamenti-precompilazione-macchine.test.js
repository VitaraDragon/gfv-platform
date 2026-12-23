/**
 * Prefill macchine del trattamento: se le ore non hanno ore macchina, usa quelle del lavoro.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  lavoro: null,
  ore: [],
  oreError: null,
  costiError: null
}));

vi.mock('../core/services/firebase-service.js', () => ({
  getCollectionData: vi.fn(async () => []),
  getDocumentData: vi.fn(async () => null),
  createDocument: vi.fn(),
  updateDocument: vi.fn(),
  deleteDocument: vi.fn(),
  dateToTimestamp: vi.fn((d) => d),
  getDb: vi.fn(() => ({})),
  collection: vi.fn(() => ({})),
  query: vi.fn(() => ({})),
  where: vi.fn(() => ({})),
  getDocs: vi.fn(async () => {
    if (mocks.oreError) throw mocks.oreError;
    return {
      forEach: (fn) => mocks.ore.forEach((row) => fn({ data: () => row }))
    };
  })
}));
vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: vi.fn(() => 't1'),
  hasModuleAccess: vi.fn(async (nome) => nome === 'parcoMacchine')
}));
vi.mock('../core/services/lavori-service.js', () => ({
  getLavoro: vi.fn(async () => mocks.lavoro)
}));
vi.mock('../modules/vigneto/services/lavori-vigneto-service.js', () => ({
  calcolaCostiLavoro: vi.fn(async () => {
    if (mocks.costiError) throw mocks.costiError;
    return { costoManodopera: 22, costoMacchine: 0 };
  })
}));
vi.mock('../modules/frutteto/services/lavori-frutteto-service.js', () => ({
  calcolaCostiLavoro: vi.fn(async () => {
    if (mocks.costiError) throw mocks.costiError;
    return { costoManodopera: 22, costoMacchine: 0 };
  })
}));
vi.mock('../modules/parco-macchine/services/macchine-service.js', () => ({
  getMacchina: vi.fn(async (id) => {
    if (id === 'mac1') return { id, nome: 'Trattore New Holland T5.110 (blu)' };
    if (id === 'att1') return { id, nome: 'Atomizzatore Martignani 1000 L' };
    return null;
  })
}));
vi.mock('../modules/magazzino/services/prodotti-service.js', () => ({
  getAllProdotti: vi.fn(async () => [])
}));
vi.mock('../modules/vigneto/services/vigneti-service.js', () => ({
  getVigneto: vi.fn(),
  updateVigneto: vi.fn()
}));
vi.mock('../modules/frutteto/services/frutteti-service.js', () => ({
  getFrutteto: vi.fn(),
  updateFrutteto: vi.fn()
}));

import { getDatiPrecompilazioneTrattamento as prefillVigneto } from '../modules/vigneto/services/trattamenti-vigneto-service.js';
import { getDatiPrecompilazioneTrattamento as prefillFrutteto } from '../modules/frutteto/services/trattamenti-frutteto-service.js';

const lavoro = {
  id: 'lv1',
  macchinaId: 'mac1',
  attrezzoId: 'att1'
};

describe('precompilazione macchine da lavoro', () => {
  beforeEach(() => {
    mocks.lavoro = { ...lavoro };
    mocks.ore = [];
    mocks.oreError = null;
    mocks.costiError = null;
  });

  it('vigneto: senza ore macchina usa macchina e attrezzo del lavoro', async () => {
    mocks.ore = [{ stato: 'validate', oreNette: 2, oreMacchina: 0 }];
    const out = await prefillVigneto('v1', { lavoroId: 'lv1' });
    expect(out.macchine).toHaveLength(2);
    expect(out.macchine.map((m) => m.nome)).toEqual([
      'Trattore New Holland T5.110 (blu)',
      'Atomizzatore Martignani 1000 L'
    ]);
    expect(out.macchine[0].ore).toBe(2);
  });

  it('vigneto: con ore macchina non duplica i mezzi', async () => {
    mocks.ore = [{ stato: 'validate', oreNette: 2, oreMacchina: 2, macchinaId: 'mac1', attrezzoId: 'att1' }];
    const out = await prefillVigneto('v1', { lavoroId: 'lv1' });
    expect(out.macchine).toHaveLength(2);
    expect(out.macchine.filter((m) => m.tipo === 'Trattore')).toHaveLength(1);
    expect(out.macchine.filter((m) => m.tipo === 'Attrezzo')).toHaveLength(1);
  });

  it('frutteto: senza ore macchina usa macchina e attrezzo del lavoro', async () => {
    mocks.ore = [{ stato: 'validate', oreNette: 3, oreMacchina: 0 }];
    const out = await prefillFrutteto('f1', { lavoroId: 'lv1' });
    expect(out.macchine).toHaveLength(2);
    expect(out.macchine[1].nome).toBe('Atomizzatore Martignani 1000 L');
  });

  it('frutteto: con ore macchina non duplica i mezzi', async () => {
    mocks.ore = [{ stato: 'validate', oreNette: 2, oreMacchina: 2, macchinaId: 'mac1', attrezzoId: 'att1' }];
    const out = await prefillFrutteto('f1', { lavoroId: 'lv1' });
    expect(out.macchine).toHaveLength(2);
  });

  it('vigneto Uso Reale: ore validate con 2 h macchina mostrano trattore e atomizzatore', async () => {
    mocks.lavoro = {
      id: 'tpIh7dFDzPkwywoqtHx1',
      macchinaId: 'mac1',
      attrezzoId: 'att1'
    };
    mocks.ore = [{
      stato: 'validate',
      oreNette: 2,
      oreMacchina: 2,
      macchinaId: 'mac1',
      attrezzoId: 'att1'
    }];
    const out = await prefillVigneto('n3T7bS3AfETLhP7nAev0', {
      id: 'alCnONQKeeJtWnV6ORL8',
      lavoroId: 'tpIh7dFDzPkwywoqtHx1'
    });
    expect(out.macchine.map((m) => m.nome)).toEqual([
      'Trattore New Holland T5.110 (blu)',
      'Atomizzatore Martignani 1000 L'
    ]);
  });

  it('vigneto: se la query oreOperai fallisce usa comunque macchina e attrezzo del lavoro', async () => {
    mocks.oreError = new Error('oreOperai non disponibili');
    const out = await prefillVigneto('v1', { lavoroId: 'lv1' });
    expect(out.macchine.map((m) => m.nome)).toEqual([
      'Trattore New Holland T5.110 (blu)',
      'Atomizzatore Martignani 1000 L'
    ]);
  });

  it('vigneto: se il calcolo costi fallisce restano trattore e atomizzatore', async () => {
    mocks.costiError = new Error('costi non disponibili');
    mocks.ore = [{ stato: 'validate', oreNette: 2, oreMacchina: 0 }];
    const out = await prefillVigneto('v1', { lavoroId: 'lv1' });
    expect(out.macchine).toHaveLength(2);
    expect(out.macchine[0].nome).toBe('Trattore New Holland T5.110 (blu)');
    expect(out.macchine[1].nome).toBe('Atomizzatore Martignani 1000 L');
  });

  it('frutteto: se la query oreOperai fallisce usa comunque macchina e attrezzo del lavoro', async () => {
    mocks.oreError = new Error('oreOperai non disponibili');
    const out = await prefillFrutteto('f1', { lavoroId: 'lv1' });
    expect(out.macchine.map((m) => m.nome)).toEqual([
      'Trattore New Holland T5.110 (blu)',
      'Atomizzatore Martignani 1000 L'
    ]);
  });

  it('Modifica e Completa passano lavoroId anche se sta solo sulla riga', () => {
    const src = readFileSync(join(process.cwd(), 'shared/js/trattamenti-coltura-page.js'), 'utf8');
    expect(src).toContain('lavoroId: trPrefill.lavoroId || row.lavoroId || null');
    expect(src).toContain('lavoroId: t.lavoroId || row.lavoroId || null');
  });
});

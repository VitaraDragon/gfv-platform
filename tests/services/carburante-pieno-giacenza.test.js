/**
 * Carico e pieno aggiornano la giacenza una sola volta, nella stessa transazione del movimento.
 * Le quote litri per lavoro non sono un secondo movimento.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const store = new Map();
const key = (coll, id) => `${coll}/${id}`;

vi.mock('../../core/services/firebase-service.js', () => ({
  getDocumentData: vi.fn(async (coll, id) => (store.has(key(coll, id)) ? { id, ...store.get(key(coll, id)) } : null)),
  updateDocument: vi.fn(),
  incrementDocumentField: vi.fn(),
  createDocument: vi.fn(),
  getCollectionData: vi.fn(),
  deleteDocument: vi.fn(),
  getDocument: vi.fn((coll, id) => ({ coll, id })),
  serverTimestamp: vi.fn(() => 'ts'),
  runFirestoreTransaction: vi.fn(async (fn) => {
    const tx = {
      get: async (ref) => {
        const data = store.get(key(ref.coll, ref.id));
        return { exists: () => !!data, data: () => (data ? { ...data } : undefined), id: ref.id };
      },
      set: (ref, data) => {
        store.set(key(ref.coll, ref.id), { ...(store.get(key(ref.coll, ref.id)) || {}), ...data });
      },
      update: (ref, data) => {
        store.set(key(ref.coll, ref.id), { ...(store.get(key(ref.coll, ref.id)) || {}), ...data });
      },
      delete: (ref) => {
        store.delete(key(ref.coll, ref.id));
      }
    };
    return fn(tx);
  }),
  timestampToDate: (t) => (t instanceof Date ? t : (t ? new Date(t) : null)),
  dateToTimestamp: (d) => d,
}));
vi.mock('../../core/services/tenant-service.js', () => ({
  getCurrentTenantId: vi.fn(),
}));

import { getCurrentTenantId } from '../../core/services/tenant-service.js';
import { createMovimento } from '../../modules/magazzino/services/movimenti-service.js';

describe('createMovimento carburante — movimento e giacenza insieme', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.clear();
    getCurrentTenantId.mockReturnValue('t1');
    store.set(key('prodotti', 'gas'), { id: 'gas', nome: 'Gasolio', giacenza: 100, categoria: 'carburante' });
  });

  it('pieno senza macchinaId non scrive e non tocca la giacenza', async () => {
    await expect(createMovimento({
      prodottoId: 'gas',
      data: new Date('2026-10-02'),
      tipo: 'uscita',
      quantita: 80,
      origineCarburante: 'pieno',
    })).rejects.toThrow(/Mezzo obbligatorio/);
    expect(store.get(key('prodotti', 'gas')).giacenza).toBe(100);
    expect([...store.keys()].filter((k) => k.startsWith('movimentiMagazzino/'))).toHaveLength(0);
  });

  it('carico +100 e pieno −80 aggiornano la giacenza in transazione', async () => {
    await createMovimento({
      prodottoId: 'gas',
      data: new Date('2026-10-02'),
      tipo: 'entrata',
      quantita: 100,
      origineCarburante: 'carico_cisterna',
    });
    await createMovimento({
      prodottoId: 'gas',
      data: new Date('2026-10-02'),
      tipo: 'uscita',
      quantita: 80,
      origineCarburante: 'pieno',
      macchinaId: 'mac-t5',
    });
    expect(store.get(key('prodotti', 'gas')).giacenza).toBe(120);
    const movimenti = [...store.entries()].filter(([k]) => k.startsWith('movimentiMagazzino/')).map(([, v]) => v);
    expect(movimenti).toHaveLength(2);
    expect(movimenti[0].origineCarburante).toBe('carico_cisterna');
    expect(movimenti[1].origineCarburante).toBe('pieno');
    expect(movimenti[1].macchinaId).toBe('mac-t5');
    expect(movimenti[1].tipo).toBe('uscita');
    expect(movimenti.every((m) => m.giacenzaApplicata === true)).toBe(true);
  });
});

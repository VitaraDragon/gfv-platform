/**
 * D6: lavoro nel periodo + preventivo accettato con tutte le 5 date fuori → ricavo.
 * Percorso reale: loadContoTerziPeriodBundle + assembleContoTerziFromBundle.
 * Su 4f7e8647 fallisce: senzaPreventivo true, ricavo null (solo preventivoInRange).
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const prevOut = {
  id: 'prev1',
  numero: 'PREV-OUT',
  clienteId: 'c1',
  lavoroId: 'lav1',
  stato: 'accettato_manager',
  totale: 800,
  dataAccettazione: '2025-10-15',
  dataInvio: '2025-10-01',
  dataPrevista: '2025-10-20',
  createdAt: '2025-09-01',
  data: '2025-10-01',
  tipoLavoro: 'Aratura'
};
const prevInAttesa = {
  id: 'prev2',
  numero: 'PREV-WAIT',
  clienteId: 'c1',
  stato: 'inviato',
  totale: 100,
  dataInvio: '2026-12-01',
  tipoLavoro: 'Potatura'
};
const lav = {
  id: 'lav1',
  clienteId: 'c1',
  terrenoId: 't1',
  tipoLavoro: 'Aratura',
  dataInizio: '2026-12-01',
  preventivoId: 'prev1',
  stato: 'completato',
  superficieTotaleLavorata: 2
};

const labourMocks = vi.hoisted(() => ({
  loadLavoriInRange: vi.fn(async () => [lav]),
  loadAttivitaInRange: vi.fn(async () => []),
  loadTariffe: vi.fn(async () => ({
    tariffeOperai: {},
    tariffaProprietario: null,
    tariffaProprietarioConfigurata: false
  }))
}));

vi.mock('../core/services/firebase-service.js', () => ({
  getCollectionData: vi.fn(async (col) => {
    if (col === 'preventivi') return [prevOut, prevInAttesa];
    if (col === 'terreni') return [{ id: 't1', nome: 'Campo', superficie: 2 }];
    if (col === 'clienti') return [{ id: 'c1', ragioneSociale: 'CT' }];
    return [];
  }),
  getDb: vi.fn(() => null),
  collection: vi.fn(),
  getDocs: vi.fn(),
  doc: vi.fn(),
  getDoc: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  dateToTimestamp: vi.fn((d) => d)
}));

vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: vi.fn(() => 't1'),
  getCurrentTenant: vi.fn(async () => ({ modules: ['contoterzi'] }))
}));

vi.mock('../core/utils/module-access-resolver.js', () => ({
  resolveEffectiveModules: vi.fn(() => ['contoterzi'])
}));

vi.mock('../core/services/manodopera-lavori-ore-loader.js', () => ({
  fetchOreOperaiForLavori: vi.fn(async () => new Map()),
  fetchUsersByIds: vi.fn(async () => new Map())
}));

vi.mock('../modules/report/services/report-labour-shared.js', () => ({
  loadAttivitaInRange: labourMocks.loadAttivitaInRange,
  loadLavoriInRange: labourMocks.loadLavoriInRange,
  loadTariffe: labourMocks.loadTariffe
}));

vi.mock('../modules/conto-terzi/services/preventivi-service.js', () => ({
  getAllPreventivi: vi.fn(async () => [prevOut, prevInAttesa])
}));

vi.mock('../modules/conto-terzi/services/clienti-service.js', () => ({
  getAllClienti: vi.fn(async () => [{ id: 'c1', ragioneSociale: 'CT' }])
}));

import {
  selectPreventiviForPeriodBundle,
  loadContoTerziPeriodBundle,
  assembleContoTerziFromBundle
} from '../modules/report/services/report-conto-terzi-service.js';

describe('D6 Conto terzi — preventivi collegati fuori periodo', () => {
  const start = new Date(2026, 10, 11, 0, 0, 0, 0);
  const end = new Date(2027, 10, 10, 23, 59, 59, 999);

  beforeEach(() => {
    labourMocks.loadLavoriInRange.mockResolvedValue([lav]);
    labourMocks.loadAttivitaInRange.mockResolvedValue([]);
  });

  it('selectPreventiviForPeriodBundle include il collegato; inRange solo prev2', () => {
    const { preventivi, preventiviInRange } = selectPreventiviForPeriodBundle(
      [prevOut, prevInAttesa],
      [lav],
      start,
      end
    );
    expect(preventiviInRange.map((p) => p.id)).toEqual(['prev2']);
    expect(preventivi.map((p) => p.id).sort()).toEqual(['prev1', 'prev2']);
  });

  it('load + assemble: ricavo 800; KPI in attesa 1, accettati 0, rifiutati 0', async () => {
    const bundle = await loadContoTerziPeriodBundle(start, end, { forceReload: true });
    const report = assembleContoTerziFromBundle(bundle);
    const row = report.lavori.find((l) => l.id === 'lav1');
    // Su 4f7e8647: senzaPreventivo true, ricavo null (preventivo fuori date escluso dal bundle)
    expect(row).toBeTruthy();
    expect(row.senzaPreventivo).toBe(false);
    expect(row.ricavo).toBe(800);
    expect(report.kpi.preventiviInAttesa).toBe(1);
    expect(report.kpi.preventiviAccettati).toBe(0);
    expect(report.kpi.preventiviRifiutatiOScaduti).toBe(0);
    expect(bundle.preventiviInRange.map((p) => p.id)).toEqual(['prev2']);
    expect(bundle.preventivi.map((p) => p.id).sort()).toEqual(['prev1', 'prev2']);
  });
});


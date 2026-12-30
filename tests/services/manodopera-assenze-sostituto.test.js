/**
 * @vitest-environment node
 *
 * normalizeAssenza tiene sostitutoOperaioId: un'assenza con sostituto già scelto
 * esce da listAssenzeApertePerGiorno (inbox del giorno e banner Impegni).
 */

import { describe, test, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getCollectionData: vi.fn()
}));

vi.mock('../../core/services/firebase-service.js', () => ({
  createDocument: vi.fn(),
  updateDocument: vi.fn(),
  getDocumentData: vi.fn(),
  getCollectionData: mocks.getCollectionData,
  serverTimestamp: () => ({ __ts: true })
}));

vi.mock('../../core/services/tenant-service.js', () => ({
  getCurrentTenantId: vi.fn(() => 'tenant-test')
}));

import {
  normalizeAssenza,
  listAssenzeApertePerGiorno,
  findAssenzaSegnalataPerOperaio,
  findAssenzaSegnalataPerLavoro
} from '../../core/services/manodopera-assenze-service.js';

const GIORNO = '2026-10-21';

describe('manodopera-assenze-service: sostituto sull\'assenza', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('normalizeAssenza copia sostitutoOperaioId, null se manca', () => {
    expect(normalizeAssenza({ id: 'A1', sostitutoOperaioId: 'marco' }).sostitutoOperaioId).toBe('marco');
    expect(normalizeAssenza({ id: 'A2' }).sostitutoOperaioId).toBeNull();
  });

  test('listAssenzeApertePerGiorno toglie la confermata con sostituto e tiene quella senza', async () => {
    mocks.getCollectionData.mockImplementation(async (_col, opts) => {
      const stato = opts.where[0][2];
      if (stato === 'segnalata') return [];
      return [
        {
          id: 'A-sost',
          operaioId: 'ion',
          stato: 'confermata',
          dataInizioGiorno: GIORNO,
          dataFineGiorno: GIORNO,
          standbyLavoroId: 'L239',
          sostitutoOperaioId: 'marco'
        },
        {
          id: 'A-aperta',
          operaioId: 'ana',
          stato: 'confermata',
          dataInizioGiorno: GIORNO,
          dataFineGiorno: GIORNO,
          standbyLavoroId: 'L240'
        }
      ];
    });
    const rows = await listAssenzeApertePerGiorno(GIORNO, 'tenant-test');
    expect(rows.map((a) => a.id)).toEqual(['A-aperta']);
  });
});

describe('segnalazioni filtrate per giorno del lavoro', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCollectionData.mockResolvedValue([
      {
        id: 'A-set',
        operaioId: 'giulia',
        lavoroId: 'L16',
        stato: 'segnalata',
        dataInizioGiorno: '2026-09-16',
        dataFineGiorno: '2026-09-16'
      },
      {
        id: 'A-dic',
        operaioId: 'giulia',
        lavoroId: 'L25',
        stato: 'segnalata',
        dataInizioGiorno: '2026-12-25',
        dataFineGiorno: '2026-12-25'
      }
    ]);
  });

  test('lavoro del 16/09 prende solo la segnalazione del 16/09', async () => {
    const hit = await findAssenzaSegnalataPerOperaio('giulia', 'tenant-test', '2026-09-16');
    expect(hit && hit.id).toBe('A-set');
    const perLavoro = await findAssenzaSegnalataPerLavoro('L16', 'tenant-test', '2026-09-16');
    expect(perLavoro && perLavoro.id).toBe('A-set');
  });

  test('solo assenza del 25/12: nessuna associazione al lavoro del 16/09', async () => {
    mocks.getCollectionData.mockResolvedValue([
      {
        id: 'A-dic',
        operaioId: 'giulia',
        lavoroId: 'L16',
        stato: 'segnalata',
        dataInizioGiorno: '2026-12-25',
        dataFineGiorno: '2026-12-25'
      }
    ]);
    expect(await findAssenzaSegnalataPerOperaio('giulia', 'tenant-test', '2026-09-16')).toBeNull();
    expect(await findAssenzaSegnalataPerLavoro('L16', 'tenant-test', '2026-09-16')).toBeNull();
  });

  test('chiamata con solo operaio e tenant resta valida', async () => {
    const hit = await findAssenzaSegnalataPerOperaio('giulia', 'tenant-test');
    expect(hit && hit.operaioId).toBe('giulia');
  });
});   

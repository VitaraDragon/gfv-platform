/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  cicliAttiviPerTerrenoData,
  etichettaCicloCampagna,
  MESSAGGIO_NESSUN_CICLO_ATTIVO
} from '../modules/orticole/models/OrticolaCampagna.js';
import { selezionaRigheTrattamento } from '../modules/orticole/models/OrticolaTrattamento.js';

const CAMPAGNE = [
  {
    id: 'c1',
    terrenoId: 't1',
    campagna: '2025/2026',
    ciclo: 1,
    colturaNome: 'Pomodoro',
    stato: 'in_ciclo'
  },
  {
    id: 'c2',
    terrenoId: 't1',
    campagna: '2025/2026',
    ciclo: 2,
    colturaNome: 'Lattuga',
    stato: 'pianificato'
  },
  {
    id: 'c-chiuso',
    terrenoId: 't1',
    campagna: '2025/2026',
    ciclo: 1,
    colturaNome: 'Vecchio',
    stato: 'chiuso'
  },
  {
    id: 'c-altro',
    terrenoId: 't2',
    campagna: '2025/2026',
    ciclo: 1,
    colturaNome: 'Zucchina',
    stato: 'in_ciclo'
  }
];

describe('Orticole — cicli candidati per Completa', () => {
  it('0 cicli: data fuori annata → lista vuota e messaggio Anagrafica', () => {
    expect(cicliAttiviPerTerrenoData('t1', '2024-06-01', CAMPAGNE)).toEqual([]);
    expect(MESSAGGIO_NESSUN_CICLO_ATTIVO).toContain('Anagrafica campagne');
  });

  it('0 cicli: solo chiusi esclusi', () => {
    const soloChiuso = CAMPAGNE.filter((c) => c.id === 'c-chiuso');
    expect(cicliAttiviPerTerrenoData('t1', '2026-05-01', soloChiuso)).toEqual([]);
  });

  it('1 ciclo attivo: precompilabile (unico candidato)', () => {
    const soloUno = CAMPAGNE.filter((c) => c.id === 'c1');
    const candidati = cicliAttiviPerTerrenoData('t1', '2026-05-01', soloUno);
    expect(candidati).toHaveLength(1);
    expect(candidati[0].id).toBe('c1');
    expect(etichettaCicloCampagna(candidati[0])).toBe('2025/2026 · Ciclo 1 · Pomodoro');
  });

  it('2 cicli stessa annata: entrambi, ordinati per ciclo', () => {
    const candidati = cicliAttiviPerTerrenoData('t1', '2026-05-01', CAMPAGNE);
    expect(candidati.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(candidati.every((c) => c.stato !== 'chiuso')).toBe(true);
  });

  it('lista: con 0 cicli la riga resta visibile senza campagnaId', () => {
    const righe = selezionaRigheTrattamento({
      terreni: [{ id: 't1' }],
      nomiTipi: ['irrigazione a goccia'],
      campagne: [],
      lavori: [
        {
          id: 'l1',
          terrenoId: 't1',
          stato: 'completato',
          tipoLavoro: 'Irrigazione a goccia',
          dataInizio: '2026-05-04'
        }
      ],
      attivita: [],
      trattamenti: []
    });
    expect(righe).toHaveLength(1);
    expect(righe[0].campagnaId).toBeNull();
    expect(righe[0].lavoroId).toBe('l1');
  });

  it('lista: con 2 cicli la scelta salvata sul record vince', () => {
    const righe = selezionaRigheTrattamento({
      terreni: [{ id: 't1' }],
      nomiTipi: ['irrigazione a goccia'],
      campagne: CAMPAGNE.filter((c) => c.terrenoId === 't1' && c.stato !== 'chiuso'),
      lavori: [
        {
          id: 'l1',
          terrenoId: 't1',
          stato: 'completato',
          tipoLavoro: 'Irrigazione a goccia',
          dataInizio: '2026-05-04'
        }
      ],
      attivita: [],
      trattamenti: [{ id: 'irr1', lavoroId: 'l1', campagnaId: 'c2' }]
    });
    expect(righe).toHaveLength(1);
    expect(righe[0].campagnaId).toBe('c2');
    expect(righe[0].colturaNome).toBe('Lattuga');
  });
});

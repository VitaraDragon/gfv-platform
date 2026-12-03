/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  cicliAttiviPerTerrenoData,
  etichettaCicloCampagna,
  opzioniFiltroCicliCampagna,
  MESSAGGIO_NESSUN_CICLO_ATTIVO
} from '../modules/orticole/models/OrticolaCampagna.js';
import { syncCicloCampagnaForm } from '../modules/orticole/js/ciclo-campagna-form.js';
import { selezionaRigheTrattamento } from '../modules/orticole/models/OrticolaTrattamento.js';

const CAMPAGNE = [
  {
    id: 'c1',
    terrenoId: 't1',
    campagna: '2025/2026',
    ciclo: 1,
    colturaNome: 'Pomodoro',
    dataImpiantoPrevista: '2026-03-01',
    stato: 'in_ciclo'
  },
  {
    id: 'c2',
    terrenoId: 't1',
    campagna: '2025/2026',
    ciclo: 2,
    colturaNome: 'Pomodoro',
    dataImpiantoPrevista: '2026-05-15',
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
    colturaNome: 'Pomodoro',
    dataImpiantoPrevista: '2026-04-01',
    stato: 'in_ciclo'
  }
];

function fakeSelect() {
  return {
    innerHTML: '',
    value: '',
    required: false,
    hidden: false,
    disabled: false
  };
}

function fakeGroup() {
  return { hidden: true };
}

function fakeAvviso() {
  return { hidden: true, textContent: '' };
}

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
    expect(etichettaCicloCampagna(candidati[0], { campagne: soloUno })).toBe('Pomodoro · 2025/2026');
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
    expect(righe[0].colturaNome).toBe('Pomodoro');
  });
});

describe('Orticole — etichetta unica ciclo campagna', () => {
  it('1 ciclo sullo stesso terreno/annata: Coltura · annata', () => {
    const solo = CAMPAGNE.filter((c) => c.id === 'c-altro');
    expect(etichettaCicloCampagna(solo[0], { campagne: solo })).toBe('Pomodoro · 2025/2026');
  });

  it('2 cicli stessa coltura/annata: Coltura · Ciclo N · dal gg/mm/aaaa', () => {
    expect(etichettaCicloCampagna(CAMPAGNE[0], { campagne: CAMPAGNE }))
      .toBe('Pomodoro · Ciclo 1 · dal 01/03/2026');
    expect(etichettaCicloCampagna(CAMPAGNE[1], { campagne: CAMPAGNE }))
      .toBe('Pomodoro · Ciclo 2 · dal 15/05/2026');
  });

  it('variante con terreno davanti', () => {
    expect(etichettaCicloCampagna(CAMPAGNE[0], {
      campagne: CAMPAGNE,
      terrenoLabel: 'PROVA 579 A'
    })).toBe('PROVA 579 A · Pomodoro · Ciclo 1 · dal 01/03/2026');
    expect(etichettaCicloCampagna(CAMPAGNE[3], {
      campagne: CAMPAGNE.filter((c) => c.id === 'c-altro'),
      terrenoLabel: 'Campo Nord'
    })).toBe('Campo Nord · Pomodoro · 2025/2026');
  });

  it('filtro: una voce per ciclo, Tutti i cicli, ordine terreno poi data', () => {
    const labels = new Map([
      ['t1', 'PROVA 579 A'],
      ['t2', 'Campo Nord']
    ]);
    const opzioni = opzioniFiltroCicliCampagna({
      righe: [
        { campagnaId: 'c2', terrenoId: 't1' },
        { campagnaId: 'c1', terrenoId: 't1' },
        { campagnaId: 'c-altro', terrenoId: 't2' },
        { campagnaId: 'c1', terrenoId: 't1' }
      ],
      campagne: CAMPAGNE,
      getTerrenoLabel: (id) => labels.get(id) || id
    });
    expect(opzioni.map((o) => o.value)).toEqual(['c-altro', 'c1', 'c2']);
    expect(opzioni[0].label).toBe('Campo Nord · Pomodoro · 2025/2026');
    expect(opzioni[1].label).toBe('PROVA 579 A · Pomodoro · Ciclo 1 · dal 01/03/2026');
    expect(opzioni[2].label).toBe('PROVA 579 A · Pomodoro · Ciclo 2 · dal 15/05/2026');
  });

  it('Completa 2+ cicli: etichette senza terreno, select vuoto di default', () => {
    const selectEl = fakeSelect();
    const groupEl = fakeGroup();
    const result = syncCicloCampagnaForm({
      groupEl,
      selectEl,
      avvisoEl: fakeAvviso(),
      terrenoId: 't1',
      dataIso: '2026-05-20',
      campagne: CAMPAGNE,
      locked: false
    });
    expect(groupEl.hidden).toBe(false);
    expect(selectEl.required).toBe(true);
    expect(selectEl.value).toBe('');
    expect(selectEl.innerHTML).toContain('Seleziona ciclo');
    expect(selectEl.innerHTML).toContain('Pomodoro · Ciclo 1 · dal 01/03/2026');
    expect(selectEl.innerHTML).toContain('Pomodoro · Ciclo 2 · dal 15/05/2026');
    expect(selectEl.innerHTML).not.toContain('PROVA');
    expect(result.ok).toBe(false);
  });

  it('Modifica con campagnaId: sola lettura con etichetta', () => {
    const selectEl = fakeSelect();
    const groupEl = fakeGroup();
    const result = syncCicloCampagnaForm({
      groupEl,
      selectEl,
      avvisoEl: fakeAvviso(),
      terrenoId: 't1',
      dataIso: '2026-05-20',
      campagne: CAMPAGNE,
      preferredId: 'c2',
      locked: true
    });
    expect(groupEl.hidden).toBe(false);
    expect(selectEl.disabled).toBe(true);
    expect(selectEl.required).toBe(false);
    expect(selectEl.innerHTML).toContain('Pomodoro · Ciclo 2 · dal 15/05/2026');
    expect(result.ok).toBe(true);
    expect(result.campagnaId).toBe('c2');
  });

  it('Modifica senza ciclo: sola lettura «—»', () => {
    const selectEl = fakeSelect();
    const groupEl = fakeGroup();
    const result = syncCicloCampagnaForm({
      groupEl,
      selectEl,
      avvisoEl: fakeAvviso(),
      terrenoId: 't1',
      dataIso: '2026-05-20',
      campagne: CAMPAGNE,
      preferredId: null,
      locked: true
    });
    expect(groupEl.hidden).toBe(false);
    expect(selectEl.disabled).toBe(true);
    expect(selectEl.innerHTML).toContain('—');
    expect(result.ok).toBe(true);
    expect(result.campagnaId).toBeNull();
  });
});

/**
 * Contratto unico: scarico magazzino, mezzo del guasto, stati macchina, ordinamento liste.
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const syncScarichiMagazzinoTrattamento = vi.fn();
const updateDocument = vi.fn();
const getDocumentData = vi.fn();
const getCollectionData = vi.fn();
const hasModuleAccess = vi.fn();
const findVigneto = vi.fn();
const createVigneto = vi.fn();
const getAllProdotti = vi.fn();

vi.mock('../core/services/tenant-service.js', () => ({
  hasModuleAccess: (...args) => hasModuleAccess(...args),
  getCurrentTenantId: () => 'tenant-faenza',
  getCurrentUser: () => ({ uid: 'u1' }),
  getCurrentTenant: async () => ({ modules: ['magazzino', 'trattamenti'] })
}));

vi.mock('../core/services/firebase-service.js', () => ({
  updateDocument: (...args) => updateDocument(...args),
  getDocumentData: (...args) => getDocumentData(...args),
  getCollectionData: (...args) => getCollectionData(...args),
  timestampToDate: (timestamp) => {
    if (!timestamp) return null;
    if (timestamp.toDate) return timestamp.toDate();
    if (timestamp.seconds) return new Date(timestamp.seconds * 1000);
    return new Date(timestamp);
  },
  dateToTimestamp: (date) => date
}));

vi.mock('../core/services/terreni-service.js', () => ({
  getTerreno: async () => null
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

vi.mock('../modules/magazzino/services/trattamento-scarico-magazzino-service.js', async () => {
  const actual = await vi.importActual('../modules/magazzino/services/trattamento-scarico-magazzino-service.js');
  return {
    ...actual,
    syncScarichiMagazzinoTrattamento: (...args) => syncScarichiMagazzinoTrattamento(...args)
  };
});

vi.mock('../modules/magazzino/services/prodotti-service.js', () => ({
  getAllProdotti: (...args) => getAllProdotti(...args),
  getProdotto: async () => null
}));

vi.mock('../modules/magazzino/services/movimenti-service.js', () => ({
  setMovimentoConId: vi.fn(async (id) => ({ movimentoId: id })),
  deleteMovimento: vi.fn(async () => undefined)
}));

import {
  scaricaMagazzinoSeTrattamentoChiuso,
  chiaveNomeProdottoMagazzino
} from '../core/services/lavoro-trattamento-scarico-chiusura.js';
import {
  aggiornaTrattamentoDopoStornoMovimento
} from '../modules/magazzino/services/trattamento-scarico-magazzino-service.js';
import {
  messaggioScaricoMagazzinoNonRiuscito,
  scaricoMagazzinoDaAvvisare
} from '../core/services/scarico-magazzino-avviso.js';
import {
  formatMezzoGuasto,
  ordinaGuastiPerSegnalazione,
  statoRipristinoMezzoDaGuastiResidui,
  statoDaGuastiAttiviResidui
} from '../core/services/guasto-ripristino.js';
import {
  etichettaStatoMacchina,
  statoMacchinaDopoSegnalazione,
  statoMacchinaBloccaLiberazione
} from '../core/services/macchina-stati.js';
import { Macchina } from '../modules/parco-macchine/models/Macchina.js';
import { tipoLavoroEConcimazione } from '../shared/js/registro-trattamenti-lavoro.js';

const ROOT = process.cwd();

describe('Scarico magazzino: nome prodotto, concimazione, data, storno lavoro', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hasModuleAccess.mockResolvedValue(true);
    updateDocument.mockResolvedValue(undefined);
    getCollectionData.mockResolvedValue([]);
    getDocumentData.mockImplementation(async (collection, id) => {
      if (collection === 'lavori') {
        return {
          id,
          tipoLavoro: 'Concimazione minerale',
          terrenoId: 't1',
          superficieTotaleLavorata: 2,
          miscelaPrevista: {
            prodotti: [{ nome: '  urea   agricola  ', dosePerEttaro: 10, unita: 'kg' }]
          }
        };
      }
      if (collection === 'movimentiMagazzino') return { id, tipo: 'uscita' };
      return null;
    });
    syncScarichiMagazzinoTrattamento.mockResolvedValue({ movimentoIds: ['mov-1'] });
    createVigneto.mockResolvedValue(null);
    findVigneto.mockResolvedValue(null);
    getAllProdotti.mockResolvedValue([{ id: 'urea-1', nome: 'Urea Agricola' }]);
  });

  it('normalizza spazi, trim e maiuscole sul nome prodotto', () => {
    expect(chiaveNomeProdottoMagazzino('  Urea   Agricola ')).toBe('urea agricola');
    expect(chiaveNomeProdottoMagazzino('urea agricola')).toBe('urea agricola');
  });

  it('riconosce la concimazione e scarica con categoria concimazione', async () => {
    expect(tipoLavoroEConcimazione('Concimazione minerale')).toBe(true);
    const esito = await scaricaMagazzinoSeTrattamentoChiuso({
      id: 'lav-conc',
      tipoLavoro: 'Concimazione minerale',
      terrenoId: 't1',
      superficieTotaleLavorata: 2,
      miscelaPrevista: {
        prodotti: [{ nome: '  urea   agricola  ', dosePerEttaro: 10, unita: 'kg' }]
      }
    });
    expect(esito.eseguito).toBe(true);
    expect(syncScarichiMagazzinoTrattamento).toHaveBeenCalledTimes(1);
    const chiamata = syncScarichiMagazzinoTrattamento.mock.calls[0][0];
    expect(chiamata.categoria).toBe('concimazione');
    expect(chiamata.prodotti[0].prodottoId).toBe('urea-1');
    expect(chiamata.dataTrattamento).toBeInstanceOf(Date);
  });

  it('storno modulo lavoro aggiorna il documento lavori', async () => {
    getDocumentData.mockResolvedValue({
      magazzinoMovimentoIds: ['mov-lavoro', 'altro']
    });
    const esito = await aggiornaTrattamentoDopoStornoMovimento({
      id: 'mov-lavoro',
      origineTrattamentoModulo: 'lavoro',
      origineTrattamentoColturaId: '',
      origineTrattamentoId: 'lav-conc'
    });
    expect(esito.aggiornato).toBe(true);
    expect(updateDocument).toHaveBeenCalledWith(
      'lavori',
      'lav-conc',
      expect.objectContaining({
        magazzinoMovimentoIds: ['altro']
      }),
      'tenant-faenza'
    );
  });

  it('il toast dice la causa concreta', () => {
    expect(scaricoMagazzinoDaAvvisare({ skipped: true, motivo: 'nessun-prodotto-magazzino' })).toBe(true);
    expect(messaggioScaricoMagazzinoNonRiuscito({ motivo: 'nessun-prodotto-magazzino' }))
      .toContain('prodotto non collegato al magazzino');
    expect(messaggioScaricoMagazzinoNonRiuscito({ motivo: 'modulo-magazzino-spento' }))
      .toContain('modulo Magazzino non attivo');
    expect(messaggioScaricoMagazzinoNonRiuscito(null, new Error('rete')))
      .toContain('errore di salvataggio');
    expect(messaggioScaricoMagazzinoNonRiuscito({ motivo: 'nessun-prodotto-magazzino' }))
      .not.toContain('guasto-lavoro-in-corso');
  });
});

describe('formatMezzoGuasto: quattro casi', () => {
  const macchine = [
    { id: 'tr1', nome: 'Trattore New Holland T4.90' },
    { id: 'at1', nome: 'Spandiconcime Amazone ZA-M' }
  ];

  it('generico mostra ubicazione e tipo problema', () => {
    expect(formatMezzoGuasto({
      tipoGuasto: 'generico',
      ubicazione: 'Capannone',
      tipoProblema: 'Perdita acqua'
    }, macchine)).toBe('Capannone / Perdita acqua');
  });

  it('trattore mostra il nome della macchina', () => {
    expect(formatMezzoGuasto({
      tipoGuasto: 'macchina',
      componenteGuasto: 'trattore',
      macchinaId: 'tr1'
    }, macchine)).toBe('Trattore New Holland T4.90');
  });

  it('attrezzo mostra l\'attrezzo anche se macchinaId è presente', () => {
    expect(formatMezzoGuasto({
      tipoGuasto: 'macchina',
      componenteGuasto: 'attrezzo',
      macchinaId: 'tr1',
      attrezzoId: 'at1'
    }, macchine)).toBe('Spandiconcime Amazone ZA-M');
  });

  it('entrambi mostra i due nomi', () => {
    expect(formatMezzoGuasto({
      tipoGuasto: 'macchina',
      componenteGuasto: 'entrambi',
      macchinaId: 'tr1',
      attrezzoId: 'at1'
    }, macchine)).toBe('Trattore New Holland T4.90 + Spandiconcime Amazone ZA-M');
  });
});

describe('Catalogo stati macchina e coerenza guasti', () => {
  it('traduce guasto-lavoro-in-corso e accetta in-uso legacy', () => {
    expect(etichettaStatoMacchina('guasto-lavoro-in-corso')).toBe('Guasto (lavoro in corso)');
    expect(etichettaStatoMacchina('in-uso')).toBe('In uso');
    expect(etichettaStatoMacchina('guasto-lavoro-in-corso')).not.toBe('guasto-lavoro-in-corso');
  });

  it('Macchina.validate accetta guasto-lavoro-in-corso', () => {
    const macchina = new Macchina({
      nome: 'T4 New Holland',
      tipoMacchina: 'trattore',
      cavalli: 90,
      stato: 'guasto-lavoro-in-corso'
    });
    const check = macchina.validate();
    expect(check.valid).toBe(true);
    expect(macchina.getStatoFormattato()).toContain('Guasto (lavoro in corso)');
  });

  it('chiudere un lavoro non libera un mezzo in guasto-lavoro-in-corso', () => {
    expect(statoMacchinaBloccaLiberazione('guasto-lavoro-in-corso')).toBe(true);
    expect(statoMacchinaBloccaLiberazione('guasto')).toBe(true);
    expect(statoMacchinaBloccaLiberazione('in_manutenzione')).toBe(true);
    expect(statoMacchinaBloccaLiberazione('in_uso')).toBe(false);
    const src = readFileSync(join(ROOT, 'core/services/lavoro-macchine-lifecycle.js'), 'utf8');
    expect(src).toContain('statoMacchinaBloccaLiberazione');
  });

  it('un secondo guasto non grave non declassa un mezzo già in guasto', () => {
    expect(statoMacchinaDopoSegnalazione({
      statoAttuale: 'guasto',
      gravita: 'non-grave'
    })).toBe('guasto');
    expect(statoMacchinaDopoSegnalazione({
      statoAttuale: 'disponibile',
      gravita: 'non-grave'
    })).toBe('guasto-lavoro-in-corso');
  });

  it('alla risoluzione ricalcola dal peggior guasto rimasto', () => {
    const guasti = [
      { id: 'g1', stato: 'risolto', gravita: 'grave', componenteGuasto: 'trattore', macchinaId: 'T' },
      { id: 'g2', stato: 'in-attesa', gravita: 'non-grave', componenteGuasto: 'trattore', macchinaId: 'T' }
    ];
    expect(statoDaGuastiAttiviResidui(guasti, 'T', 'g1')).toBe('guasto-lavoro-in-corso');
    const decisione = statoRipristinoMezzoDaGuastiResidui({
      statoAttuale: 'guasto',
      statoPrima: 'disponibile',
      guasti,
      mezzoId: 'T',
      guastoId: 'g1'
    });
    expect(decisione.scrivi).toBe(true);
    expect(decisione.stato).toBe('guasto-lavoro-in-corso');

    const soloGrave = [
      { id: 'g1', stato: 'risolto', gravita: 'non-grave', componenteGuasto: 'trattore', macchinaId: 'T' },
      { id: 'g3', stato: 'in-attesa', gravita: 'grave', componenteGuasto: 'trattore', macchinaId: 'T' }
    ];
    expect(statoRipristinoMezzoDaGuastiResidui({
      statoAttuale: 'guasto-lavoro-in-corso',
      statoPrima: 'in_uso',
      guasti: soloGrave,
      mezzoId: 'T',
      guastoId: 'g1'
    }).stato).toBe('guasto');
  });
});

describe('Ordine liste guasti con segnalatoIl nullo', () => {
  it('una scrittura pendente senza data sta in cima', () => {
    const now = Date.parse('2026-12-25T18:00:00Z');
    const ordinati = ordinaGuastiPerSegnalazione([
      { id: 'vecchio', segnalatoIl: '2026-12-20T10:00:00Z' },
      { id: 'nuovo', segnalatoIl: null, _pendingWrite: true },
      { id: 'medio', segnalatoIl: '2026-12-24T10:00:00Z' }
    ], now);
    expect(ordinati.map((g) => g.id)).toEqual(['nuovo', 'medio', 'vecchio']);
  });
});

describe('Statistiche: data non tagliata', () => {
  it('i campi data hanno min-width 155px', () => {
    const html = readFileSync(join(ROOT, 'core/statistiche-standalone.html'), 'utf8');
    expect(html).toContain('.filters input[type="date"]');
    expect(html).toContain('min-width: 155px');
    expect(html).toContain('flex: 1 1 155px');
    expect(html).toContain('padding: 8px 10px');
  });
});

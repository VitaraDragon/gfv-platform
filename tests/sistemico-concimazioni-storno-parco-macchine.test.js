/**
 * Contratto: miscela concimazioni, storno riapertura, ultima botte, stati parco macchine.
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const updateDocument = vi.fn();
const getDocumentData = vi.fn();
const getCollectionData = vi.fn();
const deleteMovimento = vi.fn();
const getMacchinaDoc = vi.fn();

vi.mock('../core/services/tenant-service.js', () => ({
  hasModuleAccess: async () => true,
  getCurrentTenantId: () => 'tenant-faenza',
  getCurrentUser: () => ({ uid: 'u1' }),
  getCurrentTenant: async () => ({ modules: ['magazzino'] })
}));

vi.mock('../core/services/firebase-service.js', () => ({
  updateDocument: (...args) => updateDocument(...args),
  getDocumentData: (...args) => getDocumentData(...args),
  getCollectionData: (...args) => getCollectionData(...args),
  timestampToDate: (timestamp) => timestamp,
  dateToTimestamp: (date) => date
}));

vi.mock('../modules/magazzino/services/movimenti-service.js', () => ({
  setMovimentoConId: vi.fn(async (id) => ({ movimentoId: id })),
  deleteMovimento: (...args) => deleteMovimento(...args)
}));

vi.mock('../modules/vigneto/services/trattamenti-vigneto-service.js', () => ({
  findTrattamentoByLavoroId: async () => null,
  createTrattamentoFromLavoro: async () => null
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

import {
  tipoLavoroConMiscela,
  tipoLavoroConSeme,
  tipoLavoroETrattamento,
  tipoLavoroEConcimazione,
  tipoLavoroMostraProdotti
} from '../shared/js/registro-trattamenti-lavoro.js';
import { calcolaMiscela } from '../shared/js/registro-trattamenti.js';
import { stornaScaricoMagazzinoSeLavoroRiaperto } from '../core/services/lavoro-trattamento-scarico-chiusura.js';
import {
  messaggioGiacenzaDopoScaricoAutomatico,
  messaggioStornoScaricoRiapertura
} from '../core/services/scarico-magazzino-avviso.js';
import {
  etichettaStatoMacchina,
  htmlBadgeStatoMacchina
} from '../core/services/macchina-stati.js';
import {
  statoMacchinaMostrato,
  macchinaBloccataDaGuastoOStato
} from '../core/services/guasto-ripristino.js';
import { liberaMacchina } from '../modules/parco-macchine/services/macchine-service.js';

const ROOT = process.cwd();

function leggi(rel) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

describe('tipoLavoroConMiscela', () => {
  it('riconosce trattamento e concimazione, non la potatura', () => {
    expect(tipoLavoroConMiscela('Trattamento fitosanitario')).toBe(true);
    expect(tipoLavoroConMiscela('Concimazione minerale')).toBe(true);
    expect(tipoLavoroETrattamento('Concimazione organica')).toBe(false);
    expect(tipoLavoroEConcimazione('Concimazione fogliare')).toBe(true);
    expect(tipoLavoroConMiscela('Potatura')).toBe(false);
    expect(tipoLavoroConMiscela('Fertirrigazione')).toBe(true);
    expect(tipoLavoroConMiscela('Spandimento letame')).toBe(true);
    expect(tipoLavoroConMiscela('Semina mais')).toBe(false);
    expect(tipoLavoroConSeme('Semina mais')).toBe(true);
    expect(tipoLavoroMostraProdotti('Semina mais')).toBe(true);
    expect(tipoLavoroConMiscela('Trapianto pomodoro')).toBe(false);
    expect(tipoLavoroConSeme('Trapianto pomodoro')).toBe(true);
    expect(tipoLavoroConMiscela('Lavorazione speciale', { categoria: 'semina_piantagione' })).toBe(false);
    expect(tipoLavoroConSeme('Lavorazione speciale', { categoria: 'semina_piantagione' })).toBe(true);
    expect(tipoLavoroConSeme('Fresatura seminativo')).toBe(false);
    expect(tipoLavoroConMiscela('Tipo creato in azienda', {
      miscelaPrevista: { prodotti: [{ prodottoId: 'p1', nome: 'Urea' }] }
    })).toBe(true);
  });

  it('Gestione lavori e Diario salvano la miscela anche a modulo Trattamenti spento', () => {
    const lavori = leggi('core/admin/js/gestione-lavori-events.js');
    const diario = leggi('core/js/attivita-miscela.js');
    expect(lavori).toContain('tipoLavoroMostraProdotti');
    expect(lavori).toContain('prodottiSenzaRegistro');
    expect(lavori).toContain('!moduloTrattamentiAttivo && !prodottiSenzaRegistro');
    expect(diario).toContain('tipoLavoroMostraProdotti');
    expect(diario).toContain('prodottiSenzaRegistro');
    const campo = leggi('shared/js/registro-trattamenti-campo.js');
    expect(campo).toContain('tipoLavoroEConcimazione');
    expect(campo).toContain('haProdotti');
  });
});

describe('storno riapertura e giacenza negativa', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateDocument.mockResolvedValue(undefined);
    deleteMovimento.mockResolvedValue(undefined);
    getCollectionData.mockResolvedValue([]);
    getDocumentData.mockImplementation(async (collection, id) => {
      if (collection === 'lavori') {
        return {
          id,
          stato: 'completato',
          magazzinoMovimentoIds: ['mov-urea', 'mov-rame']
        };
      }
      return null;
    });
  });

  it('alla riapertura storna i movimenti del lavoro e azzera i riferimenti', async () => {
    const esito = await stornaScaricoMagazzinoSeLavoroRiaperto('lav-1', {
      id: 'lav-1',
      magazzinoMovimentoIds: ['mov-urea']
    });
    expect(esito.stornati).toBe(2);
    expect(deleteMovimento).toHaveBeenCalledWith('mov-urea');
    expect(deleteMovimento).toHaveBeenCalledWith('mov-rame');
    expect(updateDocument).toHaveBeenCalledWith(
      'lavori',
      'lav-1',
      expect.objectContaining({ magazzinoMovimentoIds: [] }),
      'tenant-faenza'
    );
    expect(messaggioStornoScaricoRiapertura(2)).toContain('2 movimenti');
  });

  it('il toast di giacenza dice quali prodotti sono sotto zero', () => {
    const testo = messaggioGiacenzaDopoScaricoAutomatico([
      { nome: 'Urea', giacenza: -4, unita: 'kg', sottoZero: true }
    ]);
    expect(testo).toContain('Urea');
    expect(testo).toContain('sotto zero');
    expect(testo).toContain('-4 kg');
  });

  it('il toast di giacenza arrotonda i residui IEEE-754', () => {
    const testo = messaggioGiacenzaDopoScaricoAutomatico([
      { nome: 'Urea', giacenza: -3.699999999999997, unita: 'kg', sottoZero: true }
    ]);
    expect(testo).toContain('-3,7 kg');
    expect(testo).not.toContain('3.699999999999997');
  });
});

describe('calcolaMiscela senza dose/hl', () => {
  it('ripartisce botte piena e ultima botte dalla quantità totale', () => {
    const miscela = calcolaMiscela({
      ettari: 2,
      ettolitriTotali: 6,
      capacitaBotteQuintali: 4,
      prodotti: [{ nome: 'Urea', dosePerEttaro: 10, unita: 'kg' }]
    });
    expect(miscela.prodotti[0].quantita).toBe(20);
    expect(miscela.prodotti[0].dosePerEttolitro).toBeCloseTo(10 / 3, 3);
    expect(miscela.prodotti[0].doseBottePiena).toBeCloseTo(13.3333, 3);
    expect(miscela.ultimaBotte.ettolitri).toBe(2);
    expect(miscela.ultimaBotte.prodotti[0].quantita).toBeCloseTo(6.6667, 3);
  });
});

describe('Parco Macchine: etichette, seed, liberazione, riconciliazione', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateDocument.mockResolvedValue(undefined);
    getCollectionData.mockResolvedValue([]);
    getDocumentData.mockImplementation(async (collection, id) => {
      if (collection === 'macchine') {
        return getMacchinaDoc(id) || { id, nome: 'T4 New Holland', tipoMacchina: 'trattore', stato: 'in_uso', cavalli: 90 };
      }
      return null;
    });
  });

  it('etichetta italiana e badge senza chiave grezza', () => {
    expect(etichettaStatoMacchina('guasto-lavoro-in-corso')).toBe('Guasto (lavoro in corso)');
    expect(htmlBadgeStatoMacchina('guasto-lavoro-in-corso')).toContain('Guasto (lavoro in corso)');
    expect(htmlBadgeStatoMacchina('guasto-lavoro-in-corso')).not.toContain('guasto-lavoro-in-corso');
    expect(leggi('modules/macchine/views/trattori-list-standalone.html')).toContain('htmlBadgeStatoMacchina');
    expect(leggi('modules/macchine/views/attrezzi-list-standalone.html')).toContain('htmlBadgeStatoMacchina');
    expect(leggi('modules/macchine/views/flotta-list-standalone.html')).toContain('htmlBadgeStatoMacchina');
    expect(leggi('modules/macchine/views/trattori-list-standalone.html')).not.toContain("return escapeHtml(s || '-')");
  });

  it('la mappa categorie include le sottocategorie seed_*', () => {
    const src = leggi('modules/macchine/views/attrezzi-list-standalone.html');
    expect(src).toContain('categorieTutte');
    expect(src).toContain('categorieTutte.filter(c => !c.parentId)');
    expect(src).not.toContain('catMap.get(m.categoriaId) || m.categoriaId');
  });

  it('un mezzo con guasto aperto non risulta disponibile e non si libera', async () => {
    const guasti = [{
      id: 'g1',
      stato: 'in-attesa',
      gravita: 'grave',
      componenteGuasto: 'trattore',
      macchinaId: 'T1'
    }];
    expect(statoMacchinaMostrato('disponibile', guasti, 'T1')).toBe('guasto');
    expect(macchinaBloccataDaGuastoOStato('in_uso', guasti, 'T1')).toBe(true);
    expect(macchinaBloccataDaGuastoOStato('in_uso', [], 'T1')).toBe(false);

    getMacchinaDoc.mockReturnValue({ id: 'T1', nome: 'T4 New Holland', tipoMacchina: 'trattore', stato: 'in_uso', cavalli: 90 });
    getCollectionData.mockResolvedValue(guasti);
    await liberaMacchina('T1');
    expect(updateDocument).toHaveBeenCalled();
    const payload = updateDocument.mock.calls[0][2] || updateDocument.mock.calls[0][1];
    const scritto = updateDocument.mock.calls.find((c) => c[0] === 'macchine' || c[1] === 'T1');
    expect(JSON.stringify(scritto || updateDocument.mock.calls)).not.toContain('"stato":"disponibile"');
    expect(payload).toBeTruthy();
  });

  it('i punti di liberazione leggono stato e guasti prima di scrivere disponibile', () => {
    expect(leggi('core/admin/lavori-caposquadra-standalone.html')).toContain('macchinaBloccataDaGuastoOStato');
    expect(leggi('modules/parco-macchine/services/macchine-service.js')).toContain('macchinaBloccataDaGuastoOStato');
    expect(leggi('core/admin/js/gestione-lavori-controller.js')).toContain('macchinaBloccataDaGuastoOStato');
    expect(leggi('core/services/lavoro-macchine-lifecycle.js')).toContain('macchinaBloccataDaGuastoOStato');
    expect(leggi('core/admin/segnalazione-guasti-standalone.html')).toContain('Mezzo non trovato');
  });
});

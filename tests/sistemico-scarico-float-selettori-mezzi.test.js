/**
 * Contratto PR: scarico atteso, miscela non ancora pronta, float, selettori mezzi guasti.
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const getCollectionData = vi.fn();
const getDocumentData = vi.fn();

vi.mock('../core/services/tenant-service.js', () => ({
  hasModuleAccess: async () => true,
  getCurrentTenantId: () => 'tenant-faenza',
  getCurrentUser: () => ({ uid: 'u1' }),
  getCurrentTenant: async () => ({ modules: ['magazzino', 'parcoMacchine'] })
}));

vi.mock('../core/services/firebase-service.js', () => ({
  updateDocument: vi.fn(),
  getDocumentData: (...args) => getDocumentData(...args),
  getCollectionData: (...args) => getCollectionData(...args),
  createDocument: vi.fn(),
  deleteDocument: vi.fn(),
  incrementDocumentField: vi.fn(),
  timestampToDate: (timestamp) => {
    if (!timestamp) return null;
    if (timestamp.toDate) return timestamp.toDate();
    if (timestamp.seconds) return new Date(timestamp.seconds * 1000);
    return new Date(timestamp);
  },
  dateToTimestamp: (date) => date
}));

import { getAllMacchine } from '../modules/parco-macchine/services/macchine-service.js';
import { miscelaPrevistaPerSalvataggio } from '../core/admin/js/gestione-lavori-events.js';
import { Macchina } from '../modules/parco-macchine/models/Macchina.js';

const ROOT = process.cwd();

function leggi(rel) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

describe('Gestione lavori: scarico atteso e miscela non pronta', () => {
  it('crea, modifica, approva e completa aspettano lo scarico prima del toast verde', () => {
    const src = leggi('core/admin/js/gestione-lavori-events.js');
    expect(src).toContain('await eseguiScaricoMagazzinoLavoro({ ...lavoroData, id: nuovoLavoroId }, nuovoLavoroId)');
    expect(src).toContain('await eseguiScaricoMagazzinoLavoro({ ...lavoroOriginale, ...lavoroData }, lavoroIdSalvataggio, {');
    expect(src).toContain('await eseguiScaricoMagazzinoLavoro({ ...lavoro, ...lavoroCompletatoData }, lavoroId, {');
    expect(src).toContain('if (!scaricoAvvisatoCreazione) showAlert(\'Lavoro creato con successo!\', \'success\')');
    expect(src).toContain('if (!scaricoAvvisato) showAlert(\'Lavoro approvato con successo!\', \'success\')');
    expect(src).not.toMatch(/void \(async \(\) => \{\s*try \{\s*const \{ scaricaMagazzinoSeTrattamentoChiuso \}/);
  });

  it('Diario standalone scarica e storna con await', () => {
    const src = leggi('core/js/attivita-events.js');
    expect(src).toContain('scaricaMagazzinoSeAttivitaStandalone');
    expect(src).toContain('stornaScaricoMagazzinoSeAttivitaStandalone');
    expect(src).toContain('await scaricoOStornoAttivitaStandalone');
  });

  it('se la miscela non è ancora pronta conserva i prodotti già salvati', async () => {
    document.body.innerHTML = `
      <form id="lavoro-form" data-miscela-pronta="0" data-miscela-toccata="0">
        <select id="lavoro-tipo-lavoro"><option selected>Concimazione minerale</option></select>
        <select id="lavoro-categoria-principale"><option selected value="concimazione">Concimazione</option></select>
        <select id="lavoro-sottocategoria"><option value=""></option></select>
      </form>
    `;
    const originale = {
      tipoLavoro: 'Concimazione minerale',
      miscelaPrevista: { prodotti: [{ prodottoId: 'urea-1', nome: 'Urea', dosePerEttaro: 10 }] }
    };
    const esito = await miscelaPrevistaPerSalvataggio(
      { terreniList: [], attrezziList: [] },
      't1',
      '2026-12-20',
      'Concimazione minerale',
      null,
      { lavoroOriginale: originale, lavoroId: 'lav-1' }
    );
    expect(esito.conserva).toBe(true);
    expect(esito.miscela).toBeUndefined();
  });
});

describe('getAllMacchine incrocia i guasti aperti', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getDocumentData.mockResolvedValue(null);
  });

  it('segna haGuastoAperto su trattore, attrezzo e entrambi', async () => {
    getCollectionData.mockImplementation(async (collection) => {
      if (collection === 'macchine') {
        return [
          { id: 'T1', nome: 'Trattore A', tipoMacchina: 'trattore', stato: 'disponibile' },
          { id: 'A1', nome: 'Botte', tipoMacchina: 'attrezzo', stato: 'disponibile' },
          { id: 'T2', nome: 'Trattore B', tipoMacchina: 'trattore', stato: 'disponibile' }
        ];
      }
      if (collection === 'guasti') {
        return [
          { id: 'g1', stato: 'in-attesa', componenteGuasto: 'entrambi', macchinaId: 'T1', attrezzoId: 'A1' }
        ];
      }
      return [];
    });
    const lista = await getAllMacchine();
    const perId = Object.fromEntries(lista.map((m) => [m.id, m]));
    expect(perId.T1.haGuastoAperto).toBe(true);
    expect(perId.A1.haGuastoAperto).toBe(true);
    expect(perId.T2.haGuastoAperto).toBe(false);
  });

  it('se la lettura guasti fallisce carica comunque le macchine', async () => {
    getCollectionData.mockImplementation(async (collection) => {
      if (collection === 'macchine') {
        return [{ id: 'T1', nome: 'Trattore A', tipoMacchina: 'trattore', stato: 'disponibile' }];
      }
      throw new Error('permesso negato');
    });
    const lista = await getAllMacchine();
    expect(lista).toHaveLength(1);
    expect(lista[0].haGuastoAperto).toBe(false);
  });

  it('toFirestore non scrive haGuastoAperto sul documento macchina', () => {
    const macchina = Macchina.fromData({
      id: 'T1',
      nome: 'Trattore A',
      tipoMacchina: 'trattore',
      stato: 'disponibile'
    });
    macchina.haGuastoAperto = true;
    expect(macchina.toFirestore().haGuastoAperto).toBeUndefined();
  });
});

describe('selettori operativi usano macchinaSelezionabile', () => {
  it('Gestione lavori, Diario, Segna ore e pieno carburante bloccano i mezzi in guasto', () => {
    expect(leggi('core/admin/js/gestione-lavori-controller.js')).toContain('macchinaSelezionabile');
    expect(leggi('core/js/attivita-controller.js')).toContain('macchinaSelezionabile');
    expect(leggi('core/segnatura-ore-standalone.html')).toContain('macchinaSelezionabile');
    expect(leggi('core/attivita-standalone.html')).toContain('macchinaSelezionabile');
    expect(leggi('modules/magazzino/views/movimenti-standalone.html')).toContain('macchinaSelezionabile');
    expect(leggi('core/services/service-helper.js')).toContain('haGuastoAperto');
    expect(leggi('modules/parco-macchine/services/macchine-service.js')).toContain('idMezziCoinvolti');
  });
});

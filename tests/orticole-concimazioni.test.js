/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from 'vitest';
import { ORTICOLE_HUB_CARDS } from '../modules/orticole/config/orticole-hub.js';
import { nomiSeedCategoriaCampo, selezionaRigheTrattamento, OrticolaTrattamento } from '../modules/orticole/models/OrticolaTrattamento.js';
import { createTrattamentoCampoFromLavoro } from '../shared/js/trattamento-campo-from-lavoro.js';
import { intervalloCampagna } from '../modules/orticole/models/OrticolaSpese.js';
import { cicliAttiviPerTerrenoData } from '../modules/orticole/models/OrticolaCampagna.js';

const created = vi.hoisted(() => ({ payload: null }));
vi.mock('../core/services/lavori-service.js', () => ({
  getLavoro: async () => ({
    id: 'l-orto',
    nome: 'Concimazione pomodoro',
    tipoLavoro: 'Concimazione organica',
    terrenoId: 't-orto',
    dataInizio: '2026-10-02',
    stato: 'completato'
  })
}));
vi.mock('../core/services/firebase-service.js', () => ({
  getCollectionData: async () => [],
  createDocument: async (_col, payload) => {
    created.payload = payload;
    return 'tratt-orto';
  }
}));
vi.mock('../core/services/terreni-service.js', () => ({
  getTerreno: async () => ({ id: 't-orto', superficie: 1 })
}));
vi.mock('../core/services/tipi-lavoro-service.js', () => ({
  getTipoLavoroByNome: async () => null
}));
vi.mock('../core/services/categorie-service.js', () => ({
  getCategoria: async () => null
}));

describe('Orticole — concimazioni', () => {
  it('hub concimazioni distinto dai trattamenti', () => {
    const card = ORTICOLE_HUB_CARDS.find((item) => item.id === 'concimazioni');
    expect(card).toBeTruthy();
    expect(card.placeholder).toBe(false);
    expect(card.pageType).toBe('concimazioni_orticole');
    expect(card.href).toBe('concimazioni-standalone.html');
  });

  it('il catalogo tiene minerale, organica e sulla fila', () => {
    const nomi = nomiSeedCategoriaCampo('concimazione');
    expect(nomi).toContain('concimazione organica');
    expect(nomi).toContain('concimazione minerale');
    expect(nomi).toContain('concimazione meccanica sulla fila');
    expect(nomi).toContain('concimazione manuale a pieno campo');
  });

  it('mostra la concimazione anche senza record campagna', () => {
    const nomi = nomiSeedCategoriaCampo('concimazione');
    const righe = selezionaRigheTrattamento({
      terreni: [{ id: 't-orto' }],
      nomiTipi: nomi,
      campagne: [],
      lavori: [
        { id: 'l-orto', terrenoId: 't-orto', stato: 'completato', tipoLavoro: 'Concimazione organica', dataInizio: '2026-10-02' }
      ],
      attivita: [],
      trattamenti: []
    });
    expect(righe).toHaveLength(1);
    expect(righe[0].lavoroId).toBe('l-orto');
    expect(righe[0].campagnaId).toBeNull();
    expect(righe[0].campagna).toBe('2026/2027');
  });

  it('crea il trattamento dal lavoro anche senza campagna', async () => {
    created.payload = null;
    const id = await createTrattamentoCampoFromLavoro({
      collectionName: 'trattamentiOrticole',
      logPrefix: 'TEST',
      lavoroId: 'l-orto',
      tenantId: 'tenant-1',
      loadCampagne: async () => [],
      intervalloCampagna,
      resolveCampagna: ({ campagne, terrenoId, dataIso }) => {
        const attivi = cicliAttiviPerTerrenoData(terrenoId, dataIso, campagne);
        return attivi.length === 1 ? attivi[0] : null;
      },
      Model: OrticolaTrattamento
    });
    expect(id).toBe('tratt-orto');
    expect(created.payload.campagnaId).toBeNull();
    expect(created.payload.lavoroId).toBe('l-orto');
  });
});

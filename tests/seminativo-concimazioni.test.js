/**
 * @vitest-environment node
 */
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it, vi } from 'vitest';
import { SEMINATIVO_HUB_CARDS } from '../modules/seminativo/config/seminativo-hub.js';
import { nomiSeedCategoriaCampo, selezionaRigheTrattamento, SeminativoTrattamento } from '../modules/seminativo/models/SeminativoTrattamento.js';
import { createTrattamentoCampoFromLavoro } from '../shared/js/trattamento-campo-from-lavoro.js';
import { intervalloCampagna } from '../modules/seminativo/models/SeminativoSpese.js';

const created = vi.hoisted(() => ({ payload: null }));
vi.mock('../core/services/lavori-service.js', () => ({
  getLavoro: async () => ({
    id: 'l-mais',
    nome: 'Vita2712 Concimazione Mais',
    tipoLavoro: 'Concimazione minerale',
    terrenoId: 't-mais',
    dataInizio: '2026-10-02',
    stato: 'completato'
  })
}));
vi.mock('../core/services/firebase-service.js', () => ({
  getCollectionData: async () => [],
  createDocument: async (_col, payload) => {
    created.payload = payload;
    return 'tratt-mais';
  }
}));
vi.mock('../core/services/terreni-service.js', () => ({
  getTerreno: async () => ({ id: 't-mais', superficie: 2 })
}));
vi.mock('../core/services/tipi-lavoro-service.js', () => ({
  getTipoLavoroByNome: async () => null
}));
vi.mock('../core/services/categorie-service.js', () => ({
  getCategoria: async () => null
}));

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('Seminativo — concimazioni a pieno campo', () => {
  it('hub concimazioni non è più placeholder', () => {
    const card = SEMINATIVO_HUB_CARDS.find((item) => item.id === 'concimazioni');
    expect(card.placeholder).toBe(false);
    expect(card.pageType).toBe('concimazioni_seminativo');
  });

  it('il catalogo tiene pieno campo, fila, organica e minerale', () => {
    const nomi = nomiSeedCategoriaCampo('concimazione');
    expect(nomi).toContain('concimazione meccanica a pieno campo');
    expect(nomi).toContain('concimazione manuale a pieno campo');
    expect(nomi).toContain('concimazione meccanica sulla fila');
    expect(nomi).toContain('concimazione organica');
    expect(nomi).toContain('concimazione minerale');
    expect(nomi.some((nome) => nome.includes('trattamento'))).toBe(false);
  });

  it('la lista segue la campagna e ignora trattamenti ed erpicature', () => {
    const nomi = nomiSeedCategoriaCampo('concimazione');
    const righe = selezionaRigheTrattamento({
      terreni: [{ id: 't-grano' }],
      nomiTipi: nomi,
      campagne: [{ id: 'c1', terrenoId: 't-grano', campagna: '2026/2027', colturaNome: 'Grano' }],
      lavori: [
        { id: 'l1', terrenoId: 't-grano', stato: 'completato', tipoLavoro: 'Concimazione meccanica a pieno campo', dataInizio: '2026-10-02' },
        { id: 'l2', terrenoId: 't-grano', stato: 'completato', tipoLavoro: 'Trattamento Meccanico', dataInizio: '2026-10-02' },
        { id: 'l3', terrenoId: 't-grano', stato: 'completato', tipoLavoro: 'Erpicatura', dataInizio: '2026-10-02' }
      ],
      attivita: [
        { id: 'a1', terrenoId: 't-grano', tipoLavoro: 'Concimazione manuale a pieno campo', data: '2026-11-04' }
      ],
      trattamenti: []
    });
    expect(righe.map((row) => row.lavoroId || row.attivitaId)).toEqual(['a1', 'l1']);
    expect(righe[0].campagna).toBe('2026/2027');
  });

  it('mostra la concimazione anche senza record campagna', () => {
    const nomi = nomiSeedCategoriaCampo('concimazione');
    const righe = selezionaRigheTrattamento({
      terreni: [{ id: 't-mais' }],
      nomiTipi: nomi,
      campagne: [],
      lavori: [
        { id: 'l-mais', terrenoId: 't-mais', stato: 'completato', tipoLavoro: 'Concimazione minerale', dataInizio: '2026-10-02' }
      ],
      attivita: [],
      trattamenti: []
    });
    expect(righe).toHaveLength(1);
    expect(righe[0].lavoroId).toBe('l-mais');
    expect(righe[0].campagnaId).toBeNull();
    expect(righe[0].campagna).toBe('2026/2027');
  });

  it('la pagina riusa il form trattamento', () => {
    const page = readFileSync(join(root, 'modules/seminativo/views/concimazioni-standalone.html'), 'utf8');
    expect(page).toContain('initConcimazioniPage');
    expect(page).toContain('id="form-trattamento"');
    expect(page).toContain('concimazioni_seminativo');
    expect(page).not.toContain('initSeminativoPlaceholderPage');
  });

  it('crea il trattamento dal lavoro anche senza campagna', async () => {
    created.payload = null;
    const id = await createTrattamentoCampoFromLavoro({
      collectionName: 'trattamentiSeminativo',
      logPrefix: 'TEST',
      lavoroId: 'l-mais',
      tenantId: 'tenant-1',
      loadCampagne: async () => [],
      intervalloCampagna,
      Model: SeminativoTrattamento
    });
    expect(id).toBe('tratt-mais');
    expect(created.payload.campagnaId).toBeNull();
    expect(created.payload.lavoroId).toBe('l-mais');
    expect(String(created.payload.note || '')).toContain('Concimazione registrata dal lavoro');
  });
});

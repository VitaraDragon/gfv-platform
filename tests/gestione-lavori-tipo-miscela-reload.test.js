/**
 * @vitest-environment jsdom
 *
 * Dopo una ricarica, un loadTipiLavoro() globale (senza categoria) non deve
 * smontare Tipo Lavoro Specifico / Miscela già compilati in Modifica.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../shared/js/registro-trattamenti-lavoro.js', async () => {
  const actual = await vi.importActual('../shared/js/registro-trattamenti-lavoro.js');
  return {
    ...actual,
    notificaSezioneMiscelaSeVisibile: vi.fn(() => ({ visibile: true }))
  };
});

import { populateTipoLavoroDropdown } from '../core/admin/js/gestione-lavori-controller.js';
import {
  scriviMiscelaNelForm,
  aggiornaSezioneMiscelaLavoro
} from '../shared/js/registro-trattamenti-lavoro.js';

function formTrattamento() {
  document.body.innerHTML = `
    <form id="lavoro-form">
      <select id="lavoro-categoria-principale">
        <option value="">—</option>
        <option value="cat-tratt" selected>Trattamenti</option>
      </select>
      <select id="lavoro-sottocategoria"><option value=""></option></select>
      <div id="lavoro-sottocategoria-group" style="display:none"></div>
      <div id="tipo-lavoro-group" style="display:block">
        <select id="lavoro-tipo-lavoro">
          <option value="">—</option>
        </select>
      </div>
      <select id="lavoro-terreno">
        <option value="">—</option>
        <option value="t1" selected>Grano</option>
      </select>
      <div id="lavoro-miscela-section" style="display:none">
        <select id="lavoro-miscela-prodotto">
          <option value="">—</option>
          <option value="p1">KARATE ZEON</option>
        </select>
        <input id="lavoro-miscela-nome">
        <input id="lavoro-miscela-dose-ha">
        <select id="lavoro-miscela-avversita"><option value="">—</option></select>
        <input id="lavoro-acqua-hl-ha">
        <input id="lavoro-acqua-hl-tot">
        <table><tbody id="tbody-miscela-lavoro"></tbody></table>
        <div id="lavoro-miscela-anteprima"></div>
      </div>
    </form>
  `;
}

describe('tipo/miscela dopo caricamento tipi tardivo', () => {
  beforeEach(() => {
    formTrattamento();
    window.lavoriState = { terreniList: [{ id: 't1', coltura: 'Grano' }] };
  });

  it('populateTipoLavoroDropdown senza categoria non azzera tipo e miscela già compilati', () => {
    const tipi = [
      { id: 'tipo1', nome: 'Trattamento Insetticida Manuale', categoriaId: 'cat-tratt' },
      { id: 'tipo2', nome: 'Trattamento Fungicida Manuale', categoriaId: 'cat-tratt' }
    ];
    const categorie = [{ id: 'cat-tratt', nome: 'Trattamenti fitosanitari' }];

    populateTipoLavoroDropdown(
      'cat-tratt',
      'Trattamento Insetticida Manuale',
      tipi,
      tipi,
      categorie,
      new Map()
    );
    expect(document.getElementById('lavoro-tipo-lavoro').value).toBe('Trattamento Insetticida Manuale');
    const conModulo = { tenant: { modules: ['trattamenti'], moduleTrials: {} } };
    aggiornaSezioneMiscelaLavoro(conModulo);
    expect(document.getElementById('lavoro-miscela-section').style.display).toBe('block');

    scriviMiscelaNelForm({
      prodotti: [{ prodottoId: 'p1', nome: 'KARATE ZEON', dosePerEttaro: 1.5 }],
      ettolitriPerEttaro: 4
    });
    expect(document.getElementById('lavoro-miscela-prodotto').value).toBe('');
    expect(document.getElementById('lavoro-miscela-dose-ha').value).toBe('');
    expect(document.querySelector('#tbody-miscela-lavoro tr[data-extra]').getAttribute('data-prodotto-id')).toBe('p1');
    expect(document.querySelector('#tbody-miscela-lavoro .miscela-dose-extra').value).toBe('1.5');

    // Simula loadTipiLavoro() di init che finisce dopo Modifica (categoriaId null).
    populateTipoLavoroDropdown(null, null, tipi, tipi, categorie, new Map());

    expect(document.getElementById('lavoro-tipo-lavoro').value).toBe('Trattamento Insetticida Manuale');
    expect(document.getElementById('tipo-lavoro-group').style.display).not.toBe('none');
    expect(document.getElementById('lavoro-miscela-prodotto').value).toBe('');
    expect(document.querySelector('#tbody-miscela-lavoro tr[data-extra]').getAttribute('data-prodotto-id')).toBe('p1');
    expect(document.querySelector('#tbody-miscela-lavoro .miscela-dose-extra').value).toBe('1.5');
    aggiornaSezioneMiscelaLavoro(conModulo);
    expect(document.getElementById('lavoro-miscela-section').style.display).toBe('block');
  });

  it('un reload con la stessa categoria conserva il tipo selezionato (selectedValue null)', () => {
    const tipi = [
      { id: 'tipo1', nome: 'Trattamento Insetticida Manuale', categoriaId: 'cat-tratt' },
      { id: 'tipo2', nome: 'Trattamento Fungicida Manuale', categoriaId: 'cat-tratt' }
    ];
    const categorie = [{ id: 'cat-tratt', nome: 'Trattamenti fitosanitari' }];

    populateTipoLavoroDropdown(
      'cat-tratt',
      'Trattamento Insetticida Manuale',
      tipi,
      tipi,
      categorie,
      new Map()
    );
    populateTipoLavoroDropdown('cat-tratt', null, tipi, tipi, categorie, new Map());

    expect(document.getElementById('lavoro-tipo-lavoro').value).toBe('Trattamento Insetticida Manuale');
  });

  it('se il tipo non è più in lista resta sul placeholder, non sulla prima voce', () => {
    const tipiMeccanico = [
      { id: 'tipo1', nome: 'Trattamento Insetticida Meccanico', categoriaId: 'cat-mec' },
      { id: 'tipo2', nome: 'Trattamento Fungicida Meccanico', categoriaId: 'cat-mec' }
    ];
    const categorie = [
      { id: 'cat-tratt', nome: 'Trattamenti fitosanitari', codice: 'trattamenti' },
      { id: 'cat-mec', nome: 'Meccanico', parentId: 'cat-tratt', codice: 'meccanico' }
    ];
    const mappa = new Map([['cat-tratt', [categorie[1]]]]);

    populateTipoLavoroDropdown(
      'cat-mec',
      'Trattamento Anticrittogamico Manuale',
      tipiMeccanico,
      tipiMeccanico,
      categorie,
      mappa
    );
    const sel = document.getElementById('lavoro-tipo-lavoro');
    // Nessun default «Anticrittogamico Meccanico» in lista → placeholder, non Insetticida.
    expect(sel.value).toBe('');
    expect(sel.options[0].textContent).toMatch(/Seleziona tipo lavoro/i);
  });
});

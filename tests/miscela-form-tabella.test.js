/**
 * In Modifica, tutti i prodotti della miscela vanno in tabella.
 * I campi di inserimento restano vuoti, pronti per un altro prodotto.
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  componiMiscelaDalForm,
  installaMiscelaLavoro,
  leggiProdottiMiscelaDalForm,
  scriviMiscelaNelForm
} from '../shared/js/registro-trattamenti-lavoro.js';

function formLavoro() {
  document.body.innerHTML = `
    <form id="lavoro-form">
      <select id="lavoro-tipo-lavoro">
        <option value="Trattamento Insetticida Manuale" selected>Trattamento Insetticida Manuale</option>
      </select>
      <select id="lavoro-terreno"><option value="t1" selected>Vigna</option></select>
      <input id="lavoro-data-inizio" value="2026-06-01">
      <input id="lavoro-id" value="lav-1">
      <div id="lavoro-miscela-section" style="display:block">
        <select id="lavoro-miscela-prodotto">
          <option value="">— Nessun prodotto —</option>
          <option value="p3">ZOLFO</option>
        </select>
        <input id="lavoro-miscela-nome">
        <input id="lavoro-miscela-dose-ha">
        <select id="lavoro-miscela-avversita"><option value="">— da scegliere —</option></select>
        <button type="button" id="btn-miscela-aggiungi">Aggiungi prodotto</button>
        <input id="lavoro-acqua-hl-ha">
        <input id="lavoro-acqua-hl-tot">
        <table><tbody id="tbody-miscela-lavoro"></tbody></table>
      </div>
    </form>
  `;
}

function prodottiN(n) {
  const tutti = [
    { prodottoId: 'p1', nome: 'POLTIGLIA', dosePerEttaro: 5 },
    { prodottoId: 'p2', nome: 'KARATE', dosePerEttaro: 1.5 },
    { prodottoId: 'p3', nome: 'ZOLFO', dosePerEttaro: 2 }
  ];
  return tutti.slice(0, n);
}

describe('miscela in tabella, campi di inserimento vuoti', () => {
  beforeEach(() => {
    formLavoro();
    installaMiscelaLavoro();
  });

  it.each([1, 2, 3])('con %s prodotti tutti vanno in tabella e i campi restano vuoti', (n) => {
    scriviMiscelaNelForm({ prodotti: prodottiN(n), ettolitriPerEttaro: 4 });
    expect(document.getElementById('lavoro-miscela-nome').value).toBe('');
    expect(document.getElementById('lavoro-miscela-prodotto').value).toBe('');
    expect(document.getElementById('lavoro-miscela-dose-ha').value).toBe('');
    expect(document.querySelectorAll('#tbody-miscela-lavoro tr[data-extra]')).toHaveLength(n);
    expect(leggiProdottiMiscelaDalForm()).toHaveLength(n);
    expect(componiMiscelaDalForm(1, null).prodotti.map((p) => p.nome)).toEqual(
      prodottiN(n).map((p) => p.nome)
    );
  });

  it('salvare senza modifiche conserva tutti i prodotti', () => {
    scriviMiscelaNelForm({ prodotti: prodottiN(2) });
    const salvati = leggiProdottiMiscelaDalForm();
    expect(salvati.map((p) => p.prodottoId)).toEqual(['p1', 'p2']);
    expect(salvati.map((p) => Number(p.dosePerEttaro))).toEqual([5, 1.5]);
  });

  it('aggiungere un altro prodotto non sovrascrive il primo e non duplica quelli già in tabella', () => {
    scriviMiscelaNelForm({ prodotti: prodottiN(2) });
    document.getElementById('lavoro-miscela-nome').value = 'RAME';
    document.getElementById('lavoro-miscela-dose-ha').value = '0.8';
    document.getElementById('btn-miscela-aggiungi').click();
    expect(leggiProdottiMiscelaDalForm().map((p) => p.nome)).toEqual(['POLTIGLIA', 'KARATE', 'RAME']);

    document.getElementById('lavoro-miscela-prodotto').value = 'p3';
    document.getElementById('lavoro-miscela-dose-ha').value = '2';
    document.getElementById('btn-miscela-aggiungi').click();
    const dopoZolfo = leggiProdottiMiscelaDalForm();
    expect(dopoZolfo.map((p) => p.nome)).toEqual(['POLTIGLIA', 'KARATE', 'RAME', 'ZOLFO']);

    document.getElementById('lavoro-miscela-nome').value = 'POLTIGLIA';
    document.getElementById('lavoro-miscela-dose-ha').value = '5';
    document.getElementById('btn-miscela-aggiungi').click();
    expect(leggiProdottiMiscelaDalForm()).toHaveLength(4);
    expect(document.querySelectorAll('#tbody-miscela-lavoro tr[data-extra]')).toHaveLength(4);
  });
});

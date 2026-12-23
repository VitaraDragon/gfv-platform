/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import {
  htmlCellaUnitaDose,
  mostraOperatoreNelFormTrattamento,
  operatoreDaSalvareTrattamento,
  selezionaImpiantoNelForm
} from '../shared/js/trattamenti-form-supporto.js';
import { leggiUnitaRigaDom } from '../shared/js/registro-trattamenti-form.js';

describe('operatore nel form trattamento', () => {
  it('mostra il gruppo se Manodopera è attiva, se c\'è un operatore o se viene da un lavoro', () => {
    expect(mostraOperatoreNelFormTrattamento({ manodoperaAttiva: true })).toBe(true);
    expect(mostraOperatoreNelFormTrattamento({ manodoperaAttiva: false, operatore: 'Matteo Lombardi' })).toBe(true);
    expect(mostraOperatoreNelFormTrattamento({ manodoperaAttiva: false, lavoroId: 'lv-1' })).toBe(true);
    expect(mostraOperatoreNelFormTrattamento({ manodoperaAttiva: false })).toBe(false);
  });

  it('con gruppo nascosto conserva l\'operatore già salvato', () => {
    expect(operatoreDaSalvareTrattamento({
      gruppoVisibile: false,
      valoreForm: '',
      operatoreEsistente: 'Matteo Lombardi'
    })).toBe('Matteo Lombardi');
    expect(operatoreDaSalvareTrattamento({
      gruppoVisibile: true,
      valoreForm: 'Lucia Bianchi',
      operatoreEsistente: 'Matteo Lombardi'
    })).toBe('Lucia Bianchi');
  });
});

describe('unità e vigneto nel form', () => {
  it('il render preseleziona L anche se la riga è scritta Lt.', () => {
    document.body.innerHTML = '<table><tbody><tr><td>' + htmlCellaUnitaDose(0, 'Lt.') + '</td></tr></tbody></table>';
    const scelta = document.querySelector('.prodotto-unita-scelta');
    expect(scelta.value).toBe('L');
    expect(document.querySelector('.prodotto-unita').textContent).toBe('L');
    expect(leggiUnitaRigaDom(document.querySelector('tr'), '')).toBe('L');
  });

  it('in Modifica seleziona il vigneto e aggiunge l\'opzione se manca', () => {
    document.body.innerHTML = '<select id="trattamento-vigneto"><option value="">Seleziona vigneto</option><option value="v1">Sangiovese</option></select>';
    const sel = document.getElementById('trattamento-vigneto');
    selezionaImpiantoNelForm(sel, 'v1', 'Sangiovese');
    expect(sel.value).toBe('v1');
    selezionaImpiantoNelForm(sel, 'v-archivio', 'Trebbiano archiviato');
    expect(sel.value).toBe('v-archivio');
    expect([...sel.options].some((opt) => opt.value === 'v-archivio' && opt.textContent === 'Trebbiano archiviato')).toBe(true);
  });
});

/**
 * Vista operaio della miscela, unità dalla scheda, un clic su Aggiungi prodotto.
 * @vitest-environment jsdom
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { htmlMiscelaCampo } from '../shared/js/registro-trattamenti-campo.js';
import { t } from '../core/services/field-ui-i18n.js';
import { svuotaCacheEtichette } from '../shared/js/registro-trattamenti-etichetta.js';
import {
  chiediConfermaMiscela,
  noteConMiscela,
  noteTrattamentoConMiscelaLavoro,
  testoNotaMiscela
} from '../shared/js/miscela-conferma-operaio.js';
import { htmlOpzioniProdottoRiga } from '../shared/js/prodotto-select-riga.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dati = path.join(root, 'shared/data/fitofarmaci-etichette');
const indice = JSON.parse(readFileSync(path.join(dati, 'indice.json'), 'utf8'));
const elenco = JSON.parse(readFileSync(path.join(dati, 'elenco-prodotti.json'), 'utf8'));
const folpanGold = JSON.parse(readFileSync(path.join(dati, 'per-registrazione/012878.json'), 'utf8'));
const colture = JSON.parse(readFileSync(path.join(dati, 'colture-prodotti.json'), 'utf8'));
const vocabolario = JSON.parse(readFileSync(path.join(dati, 'colture-vocabolario.json'), 'utf8'));

function traduci(key, params) {
  return t(key, 'it', params);
}

function fetchMock(url) {
  const u = String(url);
  let json = null;
  if (u.includes('indice.json')) json = indice;
  else if (u.includes('elenco-prodotti')) json = elenco;
  else if (u.includes('colture-prodotti')) json = colture;
  else if (u.includes('colture-vocabolario')) json = vocabolario;
  else if (u.includes('012878')) json = folpanGold;
  if (!json) return Promise.resolve({ ok: false, json: async () => null });
  return Promise.resolve({ ok: true, json: async () => json });
}

describe('htmlMiscelaCampo', () => {
  it('mostra dose e quantità con unità, acqua, senza carenza né avversità', () => {
    const html = htmlMiscelaCampo({
      ettolitriPerEttaro: 8,
      ettolitriTotali: 30.72,
      prodotti: [
        {
          nome: 'FOLPAN® GOLD',
          unita: 'kg',
          dosePerEttaro: 2,
          quantita: 7.6826,
          dosePerEttolitro: null,
          giorniCarenza: 28,
          avversitaPianificata: 'Peronospora'
        },
        {
          nome: 'KARATE ZEON 1.5',
          unita: 'L',
          dosePerEttaro: 1.7,
          quantita: 6.5302,
          dosePerEttolitro: 200,
          unitaDosePerEttolitro: 'g'
        }
      ]
    }, traduci);
    expect(html).toContain('2 kg/ha');
    expect(html).toContain('7,683 kg');
    expect(html).toContain('1,7 L/ha');
    expect(html).toContain('6,53 L');
    expect(html).toContain('Dose per ettaro');
    expect(html).toContain('Totale per il campo');
    expect(html).toContain('8');
    expect(html).toContain('30,72');
    expect(html).toContain('250 g/hl');
    expect(html).not.toMatch(/non confermata/i);
    expect(html).not.toMatch(/Carenza/i);
    expect(html).not.toMatch(/avversit/i);
  });

  it('senza unità della dose per ettolitro non mostra quella voce', () => {
    const html = htmlMiscelaCampo({
      prodotti: [{ nome: 'Folpan', unita: 'kg', dosePerEttaro: 2, quantita: 4, dosePerEttolitro: 200 }]
    }, traduci);
    expect(html).not.toMatch(/g\/hl|ml\/hl/i);
    expect(html).not.toMatch(/non confermata/i);
  });
});

describe('raccolta miscela dal catalogo', () => {
  beforeEach(() => {
    svuotaCacheEtichette();
    globalThis.fetch = fetchMock;
    document.body.innerHTML = `
      <form id="lavoro-form">
        <select id="lavoro-terreno"><option value="t1" selected>Vigna</option></select>
        <div id="lavoro-miscela-section">
          <select id="lavoro-miscela-prodotto"><option value="">—</option></select>
          <input id="lavoro-miscela-nome" value="" autocomplete="off">
          <div id="lavoro-miscela-nome-suggerimenti" style="display:none"></div>
          <button type="button" class="btn-leggi-scheda" id="btn-leggi-scheda-miscela">Leggi scheda</button>
          <input id="lavoro-miscela-dose-ha">
          <select id="lavoro-miscela-avversita"><option value="">—</option></select>
          <button type="button" id="btn-miscela-aggiungi">Aggiungi</button>
          <table><tbody id="tbody-miscela-lavoro"></tbody></table>
          <div id="lavoro-scheda-esito"></div>
        </div>
      </form>`;
    window.lavoriState = { terreniList: [{ id: 't1', coltura: 'Vite da vino', superficie: 3.8413 }] };
    delete document.getElementById('lavoro-miscela-section').dataset.leggiScheda;
    delete document.getElementById('lavoro-form').dataset.miscelaRegistro;
  });

  afterEach(() => {
    document.body.innerHTML = '';
    svuotaCacheEtichette();
  });

  it('prodotto da catalogo con scheda in kg: un clic aggiunge la riga con unità kg', async () => {
    const { attaccaLeggiSchedaLavoro, installaMiscelaLavoro, componiMiscelaDalForm } = await import('../shared/js/registro-trattamenti-lavoro.js');
    attaccaLeggiSchedaLavoro();
    installaMiscelaLavoro();
    const nome = document.getElementById('lavoro-miscela-nome');
    nome.value = 'folpan gold';
    nome.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => {
      expect(document.querySelector('#lavoro-miscela-nome-suggerimenti [data-scegli-suggerimento]')).toBeTruthy();
    }, { timeout: 5000 });
    const btn = Array.from(document.querySelectorAll('#lavoro-miscela-nome-suggerimenti [data-scegli-suggerimento]'))
      .find((b) => /FOLPAN/i.test(b.textContent || ''))
      || document.querySelector('#lavoro-miscela-nome-suggerimenti [data-scegli-suggerimento]');
    const ev = new Event('pointerdown', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'button', { value: 0 });
    btn.dispatchEvent(ev);
    await vi.waitFor(() => {
      expect(nome.getAttribute('data-numero-registrazione')).toBe('012878');
    });
    document.getElementById('lavoro-miscela-dose-ha').value = '2';
    document.getElementById('btn-miscela-aggiungi').click();
    expect(document.querySelectorAll('#tbody-miscela-lavoro tr[data-extra]')).toHaveLength(1);
    await vi.waitFor(() => {
      const miscela = componiMiscelaDalForm(3.8413, null);
      expect(miscela.prodotti[0].unita).toBe('kg');
    });
  });
});

describe('conferma miscela operaio', () => {
  it('scrive la riga nelle note e la riporta sul trattamento', () => {
    const riga = testoNotaMiscela({
      conforme: true,
      nome: 'Matteo Lombardi',
      data: new Date(2026, 11, 23)
    });
    expect(riga).toContain('Miscela: usata quella prevista');
    expect(riga).toContain('23/12/2026');
    const note = noteConMiscela('Zona nord', riga);
    expect(note).toContain('Zona nord');
    expect(noteTrattamentoConMiscelaLavoro('Trattamento creato da lavoro: prova', note)).toContain(riga);
  });

  it('due bottoni, il secondo apre la nota', async () => {
    const promessa = chiediConfermaMiscela({ traduci, documento: document });
    expect(document.querySelector('[data-miscela-conforme]').textContent).toBe('Ho usato la miscela prevista');
    document.querySelector('[data-miscela-cambiata]').click();
    document.querySelector('[data-miscela-nota]').value = 'meno acqua';
    document.querySelector('[data-miscela-salva]').click();
    await expect(promessa).resolves.toEqual({ conforme: false, nota: 'meno acqua' });
  });
});

describe('menu prodotto in Modifica', () => {
  it('riga senza prodottoId mostra il nome selezionato', () => {
    document.body.innerHTML = '<select id="s">' + htmlOpzioniProdottoRiga({
      prodottoId: null,
      prodotto: 'FOLPAN® GOLD',
      riferimentoRiga: { nomeProdotto: 'FOLPAN® GOLD', numeroRegistrazione: '012878' }
    }, [{ id: 'p1', nome: 'Rame' }]) + '</select>';
    const sel = document.getElementById('s');
    expect(sel.options[sel.selectedIndex].textContent).toContain('FOLPAN® GOLD');
    expect(sel.options[sel.selectedIndex].textContent).toContain('da etichetta');
  });
});

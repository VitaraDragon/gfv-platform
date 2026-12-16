/**
 * @vitest-environment jsdom
 *
 * Dose/ha decide il verde; elenco «Leggi scheda» si toglie su scelta o cambio testo.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  attaccaLeggiSchedaLavoro,
  togliElencoSceltaScheda
} from '../shared/js/registro-trattamenti-lavoro.js';
import { svuotaCacheEtichette } from '../shared/js/registro-trattamenti-etichetta.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dati = path.join(root, 'shared/data/fitofarmaci-etichette');
const indice = JSON.parse(readFileSync(path.join(dati, 'indice.json'), 'utf8'));
const elenco = JSON.parse(readFileSync(path.join(dati, 'elenco-prodotti.json'), 'utf8'));
const folpan = JSON.parse(readFileSync(path.join(dati, 'per-registrazione/008601.json'), 'utf8'));
const colture = JSON.parse(readFileSync(path.join(dati, 'colture-prodotti.json'), 'utf8'));

function fetchMock(url) {
  const u = String(url);
  let json = null;
  if (u.includes('indice.json')) json = indice;
  else if (u.includes('elenco-prodotti')) json = elenco;
  else if (u.includes('colture-prodotti')) json = colture;
  else if (u.includes('008601')) json = folpan;
  else if (u.includes('colture-vocabolario')) json = { sinonimi: {}, padre: {} };
  if (!json) return Promise.resolve({ ok: false, json: async () => null });
  return Promise.resolve({ ok: true, json: async () => json });
}

function montaMiscela() {
  document.body.innerHTML = `
    <form id="lavoro-form">
      <select id="lavoro-terreno"><option value="t1" selected>Sabbie</option></select>
      <div id="lavoro-miscela-section">
        <input id="lavoro-miscela-nome" value="folpan" autocomplete="off">
        <div id="lavoro-miscela-nome-suggerimenti" style="display:none"></div>
        <button type="button" class="btn-leggi-scheda" id="btn-leggi-scheda-miscela">Leggi scheda</button>
        <div id="lavoro-scheda-esito"></div>
      </div>
    </form>
  `;
  window.lavoriState = { terreniList: [{ id: 't1', coltura: 'Vite da vino', superficie: 1 }] };
  delete document.getElementById('lavoro-miscela-section').dataset.leggiScheda;
}

describe('togli elenco Leggi scheda', () => {
  beforeEach(() => {
    svuotaCacheEtichette();
    globalThis.fetch = fetchMock;
    montaMiscela();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    svuotaCacheEtichette();
  });

  it('togliElencoSceltaScheda svuota solo se c\'è la lista di scelta', () => {
    const esito = document.getElementById('lavoro-scheda-esito');
    esito.innerHTML = '<p>Card prodotto</p>';
    expect(togliElencoSceltaScheda()).toBe(false);
    expect(esito.innerHTML).toContain('Card prodotto');

    esito.innerHTML = '<ul><li><button type="button" data-scegli-prodotto="0">Scegli</button> FOLPAN</li></ul>';
    expect(togliElencoSceltaScheda()).toBe(true);
    expect(esito.innerHTML).toBe('');
  });

  it('cambiando il testo si toglie l\'elenco di «Leggi scheda»', () => {
    attaccaLeggiSchedaLavoro();
    const esito = document.getElementById('lavoro-scheda-esito');
    esito.innerHTML = '<ul><li><button type="button" data-scegli-prodotto="0">Scegli</button> FOLPAN 80 WDG</li>'
      + '<li><button type="button" data-scegli-prodotto="1">Scegli</button> FOLPAN GOLD</li></ul>';
    const nome = document.getElementById('lavoro-miscela-nome');
    nome.value = 'vivando';
    nome.dispatchEvent(new Event('input', { bubbles: true }));
    expect(esito.querySelector('[data-scegli-prodotto]')).toBeNull();
    expect(esito.innerHTML).toBe('');
  });

  it('Scegli toglie l\'elenco (non resta a schermo)', async () => {
    attaccaLeggiSchedaLavoro();
    document.getElementById('btn-leggi-scheda-miscela').click();
    await vi.waitFor(() => {
      expect(document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]')).toBeTruthy();
    });
    expect(document.getElementById('lavoro-scheda-esito').textContent).toMatch(/FOLPAN/i);
    document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]').click();
    await vi.waitFor(() => {
      expect(document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]')).toBeNull();
    });
    expect(document.getElementById('lavoro-miscela-nome').getAttribute('data-numero-registrazione')).toBeTruthy();
  });
});

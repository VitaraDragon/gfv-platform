/**
 * @vitest-environment jsdom
 *
 * Suggerimenti e «Leggi scheda» ripetibili; tocco lento da telefono (pointerdown).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attaccaLeggiSchedaLavoro } from '../shared/js/registro-trattamenti-lavoro.js';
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

function monta() {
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
        <p id="lavoro-dose-etichetta"></p>
      </div>
    </form>
  `;
  window.lavoriState = { terreniList: [{ id: 't1', coltura: 'Vite da vino', superficie: 1 }] };
  delete document.getElementById('lavoro-miscela-section').dataset.leggiScheda;
  delete document.getElementById('lavoro-form').dataset.miscelaRegistro;
}

async function digitaEAspettaSuggerimenti(testo) {
  const nome = document.getElementById('lavoro-miscela-nome');
  nome.value = testo;
  nome.dispatchEvent(new Event('input', { bubbles: true }));
  await vi.waitFor(() => {
    const btn = document.querySelector('#lavoro-miscela-nome-suggerimenti [data-scegli-suggerimento]');
    expect(btn).toBeTruthy();
  }, { timeout: 5000 });
}

function primoSuggerimento() {
  return document.querySelector('#lavoro-miscela-nome-suggerimenti [data-scegli-suggerimento]');
}

function suggerimentoConTesto(re) {
  return Array.from(
    document.querySelectorAll('#lavoro-miscela-nome-suggerimenti [data-scegli-suggerimento]')
  ).find((b) => re.test(b.textContent || ''));
}

function pointerDownSu(btn) {
  expect(btn).toBeTruthy();
  // jsdom non ha PointerEvent: Event con type pointerdown basta al listener.
  const ev = new Event('pointerdown', { bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'button', { value: 0 });
  btn.dispatchEvent(ev);
  return ev;
}

describe('suggerimenti e Leggi scheda ripetuti', () => {
  beforeEach(() => {
    svuotaCacheEtichette();
    globalThis.fetch = fetchMock;
    monta();
    attaccaLeggiSchedaLavoro();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    svuotaCacheEtichette();
  });

  it('tocco lento: blur + pointerdown dopo 400 ms applica; tre scelte di fila', async () => {
    const nome = document.getElementById('lavoro-miscela-nome');

    // 1) blur poi pointerdown a 400 ms: con mousedown emulato l'elenco era già vuoto.
    //    Qui ridisegnamo i suggerimenti (come un nuovo digito) e pointerdown applica.
    await digitaEAspettaSuggerimenti('fol');
    nome.dispatchEvent(new Event('blur', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 400));
    await digitaEAspettaSuggerimenti('fol');
    pointerDownSu(suggerimentoConTesto(/FOLPAN 80 WDG/i) || primoSuggerimento());
    await vi.waitFor(() => {
      expect(nome.value.toUpperCase()).toContain('FOLPAN');
      expect(nome.getAttribute('data-numero-registrazione')).toBe('008601');
    });

    // 2) Elenco visibile, pausa 400 ms senza blur, pointerdown (dito lento).
    await digitaEAspettaSuggerimenti('vivan');
    await new Promise((r) => setTimeout(r, 400));
    expect(document.querySelector('#lavoro-miscela-nome-suggerimenti [data-scegli-suggerimento]')).toBeTruthy();
    pointerDownSu(suggerimentoConTesto(/VIVANDO/i) || primoSuggerimento());
    await vi.waitFor(() => {
      expect(nome.value.toUpperCase()).toContain('VIVANDO');
      expect(nome.getAttribute('data-numero-registrazione')).toBe('013698');
    });

    // 3) Terza scelta nella stessa finestra.
    await digitaEAspettaSuggerimenti('mimic');
    await new Promise((r) => setTimeout(r, 400));
    pointerDownSu(suggerimentoConTesto(/MIMIC/i) || primoSuggerimento());
    await vi.waitFor(() => {
      expect(nome.value.toUpperCase()).toContain('MIMIC');
      expect(nome.getAttribute('data-numero-registrazione')).toBe('008836');
    });
  });

  it('pointerdown + click sullo stesso suggerimento applica una volta sola', async () => {
    const nome = document.getElementById('lavoro-miscela-nome');
    await digitaEAspettaSuggerimenti('fol');
    const btn = suggerimentoConTesto(/FOLPAN 80 WDG/i) || primoSuggerimento();
    const ev = pointerDownSu(btn);
    expect(ev.defaultPrevented).toBe(true);
    await vi.waitFor(() => {
      expect(nome.getAttribute('data-numero-registrazione')).toBe('008601');
    });
    const dopoPointer = nome.value;
    // Click residuo (emulato dopo il tocco): non deve riapplicare / non deve rompere.
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(nome.value).toBe(dopoPointer);
    expect(nome.getAttribute('data-numero-registrazione')).toBe('008601');
  });

  it('pointerdown senza click, poi Invio su un altro suggerimento applica', async () => {
    const nome = document.getElementById('lavoro-miscela-nome');
    await digitaEAspettaSuggerimenti('fol');
    const primo = primoSuggerimento();
    pointerDownSu(primo);
    await vi.waitFor(() => {
      expect(nome.getAttribute('data-numero-registrazione')).toBeTruthy();
    });
    // Niente click dopo il pointerdown. Nuovo testo → flag azzerato; Invio = solo click.
    await digitaEAspettaSuggerimenti('vivan');
    const vivando = suggerimentoConTesto(/VIVANDO/i) || primoSuggerimento();
    vivando.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => {
      expect(nome.value.toUpperCase()).toContain('VIVANDO');
    });
    expect(nome.getAttribute('data-numero-registrazione')).toBe('013698');
  });

  it('Leggi scheda due volte di seguito (folpan poi mimic)', async () => {
    const nome = document.getElementById('lavoro-miscela-nome');
    const btn = document.getElementById('btn-leggi-scheda-miscela');

    nome.value = 'folpan';
    btn.click();
    await vi.waitFor(() => {
      expect(document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]')).toBeTruthy();
    });
    expect(document.getElementById('lavoro-scheda-esito').textContent).toMatch(/FOLPAN/i);
    document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]').click();
    await vi.waitFor(() => {
      expect(nome.getAttribute('data-numero-registrazione')).toBeTruthy();
    });

    nome.value = 'mimic';
    nome.dispatchEvent(new Event('input', { bubbles: true }));
    expect(document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]')).toBeNull();
    btn.click();
    await vi.waitFor(() => {
      expect(document.getElementById('lavoro-scheda-esito').textContent).toMatch(/MIMIC/i);
    });
  });

  it('Leggi scheda su seconda riga Aggiungi e cambio nome toglie l\'elenco', async () => {
    const { installaMiscelaLavoro } = await import('../shared/js/registro-trattamenti-lavoro.js');
    installaMiscelaLavoro();
    const nome = document.getElementById('lavoro-miscela-nome');
    nome.value = 'FOLPAN 80 WDG';
    nome.setAttribute('data-numero-registrazione', '008601');
    nome.setAttribute('data-nome-scheda', 'FOLPAN 80 WDG');
    document.getElementById('lavoro-miscela-dose-ha').value = '1.25';
    document.getElementById('btn-miscela-aggiungi').click();

    const tr = document.querySelector('#tbody-miscela-lavoro tr[data-extra]');
    expect(tr).toBeTruthy();
    expect(tr.getAttribute('data-nome')).toContain('FOLPAN');

    tr.querySelector('.btn-leggi-scheda').click();
    await vi.waitFor(() => {
      expect(document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]')).toBeTruthy();
    });

    nome.value = 'vivan';
    nome.dispatchEvent(new Event('input', { bubbles: true }));
    expect(document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]')).toBeNull();
  });
});

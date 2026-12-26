/**
 * @vitest-environment jsdom
 *
 * In Modifica, miscelaPrevista (prodotto/dose/avversità) deve comparire subito,
 * senza aspettare magazzino o pacchetto etichetta (~16 s nel ritest).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assicuratiOpzioneSelect,
  scriviMiscelaNelForm
} from '../shared/js/registro-trattamenti-lavoro.js';
import { aggiornaSemaforoPianificazione } from '../shared/js/registro-trattamenti-lavoro-semaforo.js';
import { svuotaCacheEtichette } from '../shared/js/registro-trattamenti-etichetta.js';

function formMiscela() {
  document.body.innerHTML = `
    <form id="lavoro-form">
      <select id="lavoro-tipo-lavoro">
        <option value="Trattamento Insetticida Manuale" selected>Trattamento Insetticida Manuale</option>
      </select>
      <select id="lavoro-terreno"><option value="t1" selected>Grano</option></select>
      <input id="lavoro-data-inizio" value="2026-06-01">
      <input id="lavoro-id" value="lav-1">
      <div id="lavoro-miscela-section" style="display:block">
        <select id="lavoro-miscela-prodotto"><option value="">— Nessun prodotto —</option></select>
        <input id="lavoro-miscela-nome">
        <input id="lavoro-miscela-dose-ha">
        <select id="lavoro-miscela-avversita"><option value="">— da scegliere —</option></select>
        <input id="lavoro-acqua-hl-ha">
        <input id="lavoro-acqua-hl-tot">
        <table><tbody id="tbody-miscela-lavoro"></tbody></table>
        <div id="lavoro-miscela-anteprima"></div>
        <div id="lavoro-semaforo-banner" hidden></div>
        <div id="lavoro-semaforo-riga"></div>
        <div id="lavoro-dose-etichetta"></div>
        <div id="lavoro-nota-passaggio" hidden></div>
      </div>
    </form>
  `;
}

describe('miscela/avversità subito in Modifica', () => {
  beforeEach(() => {
    formMiscela();
  });

  it('scriviMiscelaNelForm seleziona avversità e prodotto senza opzioni precaricate', () => {
    scriviMiscelaNelForm({
      prodotti: [{
        prodottoId: 'prod-karate',
        nome: 'KARATE ZEON 1.5',
        dosePerEttaro: 1.5,
        avversitaPianificata: 'Afidi'
      }],
      ettolitriPerEttaro: 4
    });

    const riga = document.querySelector('#tbody-miscela-lavoro tr[data-extra]');
    const avversita = riga.querySelector('.miscela-avversita-extra');
    const prodotto = document.getElementById('lavoro-miscela-prodotto');
    const dose = document.getElementById('lavoro-miscela-dose-ha');

    expect(document.getElementById('lavoro-miscela-nome').value).toBe('');
    expect(avversita.value).toBe('Afidi');
    expect(avversita.getAttribute('data-avversita')).toBe('Afidi');
    expect(prodotto.value).toBe('');
    expect(dose.value).toBe('');
    expect(riga.getAttribute('data-prodotto-id')).toBe('prod-karate');
    expect(riga.querySelector('.miscela-dose-extra').value).toBe('1.5');
  });

  it('assicuratiOpzioneSelect non duplica e seleziona', () => {
    const sel = document.getElementById('lavoro-miscela-avversita');
    assicuratiOpzioneSelect(sel, 'Oidio');
    assicuratiOpzioneSelect(sel, 'Oidio');
    expect(Array.from(sel.options).filter((o) => o.value === 'Oidio')).toHaveLength(1);
    expect(sel.value).toBe('Oidio');
  });

  it('con etichetta assente il semaforo non azzera l\'avversità già scritta', async () => {
    scriviMiscelaNelForm({
      prodotti: [{
        nome: 'CIDELY',
        dosePerEttaro: 0.2,
        avversitaPianificata: 'Oidio (Sphaerotheca pannosa)'
      }]
    });
    expect(document.querySelector('#tbody-miscela-lavoro .miscela-avversita-extra').value).toBe('Oidio (Sphaerotheca pannosa)');

    await aggiornaSemaforoPianificazione({
      specie: 'pesco',
      terrenoId: 't1',
      data: '2026-06-01',
      precedenti: [],
      prodotti: [],
      terreni: [{ id: 't1', superficie: 1 }]
    });

    expect(document.querySelector('#tbody-miscela-lavoro .miscela-avversita-extra').value).toBe('Oidio (Sphaerotheca pannosa)');
  });
});

describe('dose scelta vuota: dose d\'etichetta sotto il campo', () => {
  function schedaProva(doseHa, doseHl) {
    return {
      numero_registrazione: '999998',
      nome_prodotto: 'PROVA DOSE',
      righe: [{
        id: '999998-00001',
        coltura: 'FRUMENTO',
        colture: ['frumento'],
        avversita: 'Septoria',
        dose_ha: doseHa,
        dose_hl: doseHl || [],
        carenza: [{ giorni: 30 }]
      }]
    };
  }

  function stubFetch(scheda) {
    vi.stubGlobal('fetch', (url) => {
      const u = String(url);
      let json = null;
      if (u.includes('indice.json')) json = { prodotti: [{ numero_registrazione: '999998', nome_prodotto: 'PROVA DOSE' }] };
      else if (u.includes('colture-vocabolario')) json = {};
      else if (u.includes('999998')) json = scheda;
      if (!json) return Promise.resolve({ ok: false, json: async () => null });
      return Promise.resolve({ ok: true, json: async () => json });
    });
  }

  const ctx = {
    specie: 'frumento',
    terrenoId: 't1',
    data: '2026-06-01',
    precedenti: [],
    prodotti: [],
    terreni: [{ id: 't1', superficie: 1 }]
  };

  function prodottoScelto() {
    const nome = document.getElementById('lavoro-miscela-nome');
    nome.value = 'PROVA DOSE';
    nome.setAttribute('data-numero-registrazione', '999998');
    nome.setAttribute('data-nome-scheda', 'PROVA DOSE');
    nome.setAttribute('data-nome-legato', 'PROVA DOSE');
  }

  beforeEach(() => {
    svuotaCacheEtichette();
    formMiscela();
    prodottoScelto();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('con dose vuota mostra «In etichetta: 1,6 l/ha»; scritta la dose resta la nota discreta', async () => {
    stubFetch(schedaProva([{ min: 1.6, max: 1.6, unita: 'l/ha' }]));
    const grigio = await aggiornaSemaforoPianificazione(ctx);
    expect(document.getElementById('lavoro-miscela-avversita').value).toBe('Septoria');
    expect(grigio.colore).toBe('grigio');
    expect(document.getElementById('lavoro-dose-etichetta').textContent).toBe('In etichetta: 1,6 l/ha');
    expect(document.getElementById('lavoro-semaforo-banner').textContent)
      .toContain('Dose per ettaro non indicata, non verificabile. In etichetta: 1,6 l/ha');
    expect(document.getElementById('lavoro-miscela-dose-ha').value).toBe('');

    document.getElementById('lavoro-miscela-dose-ha').value = '1.6';
    const verde = await aggiornaSemaforoPianificazione(ctx);
    expect(verde.colore).toBe('verde');
    expect(document.getElementById('lavoro-dose-etichetta').textContent).toBe('Da etichetta: 1,6 l/ha');
    expect(document.getElementById('lavoro-semaforo-banner').textContent).not.toContain('In etichetta:');
  });

  it('intervallo l/ha e sola dose per ettolitro', async () => {
    stubFetch(schedaProva([{ min: 20, max: 35, unita: 'l/ha' }]));
    await aggiornaSemaforoPianificazione(ctx);
    expect(document.getElementById('lavoro-dose-etichetta').textContent).toBe('In etichetta: da 20 a 35 l/ha');

    svuotaCacheEtichette();
    stubFetch(schedaProva([], [{ min: 250, max: 300, unita: 'g/hl' }]));
    await aggiornaSemaforoPianificazione(ctx);
    expect(document.getElementById('lavoro-dose-etichetta').textContent).toBe('In etichetta: da 250 a 300 g/hl');
  });

  it('senza prodotto la nota sparisce', async () => {
    stubFetch(schedaProva([{ min: 1.6, max: 1.6, unita: 'l/ha' }]));
    await aggiornaSemaforoPianificazione(ctx);
    expect(document.getElementById('lavoro-dose-etichetta').textContent).toBe('In etichetta: 1,6 l/ha');
    const nome = document.getElementById('lavoro-miscela-nome');
    nome.value = '';
    ['data-numero-registrazione', 'data-nome-scheda', 'data-nome-legato'].forEach((a) => nome.removeAttribute(a));
    await aggiornaSemaforoPianificazione(ctx);
    expect(document.getElementById('lavoro-dose-etichetta').textContent).toBe('');
  });
});

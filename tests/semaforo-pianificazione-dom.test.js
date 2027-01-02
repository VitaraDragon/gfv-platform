/**
 * @vitest-environment jsdom
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: () => 't1',
  getCurrentTenant: async () => ({ modules: ['trattamenti'], moduleTrials: {} })
}));

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dati = path.join(root, 'shared/data/fitofarmaci-etichette');
const folpan = JSON.parse(readFileSync(path.join(dati, 'per-registrazione/008601.json'), 'utf8'));
const karate = JSON.parse(readFileSync(path.join(dati, 'per-registrazione/012940.json'), 'utf8'));
const cidely = JSON.parse(readFileSync(path.join(dati, 'per-registrazione/015449.json'), 'utf8'));
const indice = JSON.parse(readFileSync(path.join(dati, 'indice.json'), 'utf8'));
const vocabolario = JSON.parse(readFileSync(path.join(dati, 'colture-vocabolario.json'), 'utf8'));

vi.mock('../shared/js/registro-trattamenti-passaggi.js', async () => {
  const actual = await vi.importActual('../shared/js/registro-trattamenti-passaggi.js');
  return {
    ...actual,
    contestoRegistroTerreno: async () => ({ specie: 'vite da vino', passaggi: [] })
  };
});

vi.mock('../modules/magazzino/services/prodotti-service.js', () => ({
  getAllProdotti: async () => []
}));

function fetchMock(url) {
  const u = String(url);
  let json = null;
  if (u.includes('indice.json')) json = indice;
  else if (u.includes('colture-vocabolario')) json = vocabolario;
  else if (u.includes('008601')) json = folpan;
  else if (u.includes('012940')) json = karate;
  else if (u.includes('015449')) json = cidely;
  if (!json) return Promise.resolve({ ok: false, json: async () => null });
  return Promise.resolve({ ok: true, json: async () => json });
}

function formLavoro(tipo = 'Trattamento fitosanitario') {
  document.body.innerHTML = `
    <form id="lavoro-form">
      <input id="lavoro-id" value="">
      <select id="lavoro-tipo-lavoro"><option value="${tipo}">${tipo}</option></select>
      <select id="lavoro-terreno"><option value="t1">Vigna</option></select>
      <input id="lavoro-data-inizio" value="2026-08-01">
      <div id="lavoro-avviso-carenza" hidden></div>
      <div id="lavoro-miscela-section">
        <div id="lavoro-semaforo-banner" hidden></div>
        <p id="lavoro-nota-passaggio" hidden></p>
        <select id="lavoro-miscela-prodotto"><option value="">— Nessun prodotto —</option></select>
        <input id="lavoro-miscela-nome" value="FOLPAN 80 WDG">
        <button type="button" class="btn btn-sm btn-secondary btn-leggi-scheda" id="btn-leggi-scheda-miscela">Leggi scheda</button>
        <button type="button" id="btn-miscela-aggiungi">Aggiungi</button>
        <div id="lavoro-scheda-esito"></div>
        <select id="lavoro-miscela-avversita"><option value="">— da scegliere —</option></select>
        <input id="lavoro-miscela-dose-ha" value="">
        <span id="lavoro-semaforo-riga"></span>
        <p id="lavoro-dose-etichetta"></p>
        <p id="lavoro-miscela-anteprima"></p>
        <p id="lavoro-registro-avviso"></p>
        <table><tbody id="tbody-miscela-lavoro"></tbody></table>
      </div>
    </form>`;
  document.getElementById('lavoro-tipo-lavoro').selectedIndex = 0;
  document.getElementById('lavoro-terreno').value = 't1';
}

describe('semaforo nel modale lavoro', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    formLavoro();
  });

  it('il banner compare solo con un tipo trattamento e la dose non si precompila', async () => {
    const { aggiornaSemaforoPianificazione } = await import('../shared/js/registro-trattamenti-lavoro-semaforo.js');
    document.getElementById('lavoro-miscela-dose-ha').value = '';
    await aggiornaSemaforoPianificazione({
      specie: 'vite da vino',
      terrenoId: 't1',
      data: '2026-08-01',
      precedenti: [],
      prodotti: []
    });
    const banner = document.getElementById('lavoro-semaforo-banner');
    expect(banner.hidden).toBe(false);
    expect(banner.innerHTML).toContain('gfv-semaforo-banner');
    expect(document.getElementById('lavoro-miscela-dose-ha').value).toBe('');
    const select = document.getElementById('lavoro-miscela-avversita');
    expect(select.innerHTML).toContain('Peronospora');
    formLavoro('Potatura');
    await aggiornaSemaforoPianificazione({ specie: 'vite da vino' });
    expect(document.getElementById('lavoro-semaforo-banner').hidden).toBe(true);
  });
});

describe('miscelaPrevistaPerSalvataggio', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    formLavoro();
    document.getElementById('lavoro-miscela-dose-ha').value = '3';
    const select = document.getElementById('lavoro-miscela-avversita');
    const opt = document.createElement('option');
    opt.value = 'Peronospora (Plasmopara viticola)';
    opt.textContent = 'Peronospora (Plasmopara viticola)';
    select.appendChild(opt);
    select.value = opt.value;
  });

  it('con esito rosso chiede conferma e salva l\'avversità solo se si accetta', async () => {
    const { miscelaPrevistaPerSalvataggio } = await import('../core/admin/js/gestione-lavori-events.js');
    const state = { terreniList: [{ id: 't1', superficie: 1 }], attrezziList: [], lavoriList: [] };
    const rifiuto = await miscelaPrevistaPerSalvataggio(state, 't1', '2026-08-01', 'Trattamento fitosanitario', null, {
      confirmFn: (testo) => {
        expect(testo.startsWith('Il trattamento pianificato non è conforme all\'etichetta:')).toBe(true);
        expect(testo).not.toContain('trattamento di ieri');
        return false;
      }
    });
    expect(rifiuto.annullato).toBe(true);
    const accetto = await miscelaPrevistaPerSalvataggio(state, 't1', '2026-08-01', 'Trattamento fitosanitario', null, {
      confirmFn: () => true
    });
    expect(accetto.annullato).toBe(false);
    expect(accetto.miscela.prodotti[0].avversitaPianificata).toBe('Peronospora (Plasmopara viticola)');
    expect(accetto.miscela.prodotti[0].avversita).toBeUndefined();
    expect(accetto.miscela.prodotti[0].dosePerEttaro).toBe(3);
  });

  it('in modifica conserva l\'avversità anche se la tendina non ha ancora le voci', async () => {
    const { miscelaPrevistaPerSalvataggio } = await import('../core/admin/js/gestione-lavori-events.js');
    const select = document.getElementById('lavoro-miscela-avversita');
    select.innerHTML = '<option value="">— da scegliere —</option>';
    select.value = '';
    select.setAttribute('data-avversita', 'Peronospora (Plasmopara viticola)');
    document.getElementById('lavoro-miscela-dose-ha').value = '3';
    const form = document.getElementById('lavoro-form');
    form.dataset.miscelaPronta = '1';
    form.dataset.miscelaToccata = '1';
    let chiesto = false;
    const esito = await miscelaPrevistaPerSalvataggio(
      { terreniList: [{ id: 't1', superficie: 1 }], attrezziList: [], lavoriList: [] },
      't1',
      '2026-08-01',
      'Trattamento fitosanitario',
      null,
      {
        stato: 'assegnato',
        lavoroOriginale: {
          terrenoId: 't1',
          dataInizio: '2026-08-01',
          stato: 'assegnato',
          miscelaPrevista: {
            prodotti: [{
              nome: 'FOLPAN 80 WDG',
              dosePerEttaro: 3,
              avversitaPianificata: 'Peronospora (Plasmopara viticola)'
            }]
          },
          conformitaPianificazione: { colore: 'rosso', confermatoIl: '2026-08-01T00:00:00.000Z' }
        },
        confirmFn: () => {
          chiesto = true;
          return false;
        }
      }
    );
    expect(chiesto).toBe(false);
    expect(esito.annullato).toBe(false);
    expect(esito.miscela.prodotti[0].avversitaPianificata).toBe('Peronospora (Plasmopara viticola)');
    expect(esito.miscela.prodotti[0].avversita).toBeUndefined();
  });
});

describe('letture e apertura', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  it('più eventi ravvicinati fanno una sola lettura e un lavoro non trattamento non legge', async () => {
    const {
      chiudiSemaforoPianificazione,
      collegaSemaforoPianificazione
    } = await import('../shared/js/registro-trattamenti-lavoro-semaforo.js');
    chiudiSemaforoPianificazione();
    formLavoro();
    const nome = document.createElement('input');
    nome.id = 'lavoro-nome';
    document.getElementById('lavoro-form').appendChild(nome);
    const leggi = vi.fn(async () => ({ specie: 'vite da vino', prodotti: [], precedenti: [], terreni: [] }));
    collegaSemaforoPianificazione(leggi);
    vi.useFakeTimers();
    nome.value = 'nota libera';
    nome.dispatchEvent(new Event('input', { bubbles: true }));
    const dose = document.getElementById('lavoro-miscela-dose-ha');
    dose.value = '1';
    dose.dispatchEvent(new Event('input', { bubbles: true }));
    dose.value = '2';
    dose.dispatchEvent(new Event('input', { bubbles: true }));
    dose.value = '3';
    dose.dispatchEvent(new Event('input', { bubbles: true }));
    expect(leggi).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(400);
    expect(leggi).toHaveBeenCalledTimes(1);
    vi.useRealTimers();

    chiudiSemaforoPianificazione();
    formLavoro('Potatura');
    const leggiPotatura = vi.fn(async () => ({}));
    collegaSemaforoPianificazione(leggiPotatura);
    vi.useFakeTimers();
    document.getElementById('lavoro-miscela-dose-ha').dispatchEvent(new Event('input', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(400);
    expect(leggiPotatura).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('una lettura della data precedente non sovrascrive il conteggio della data nuova', async () => {
    const {
      chiudiSemaforoPianificazione,
      collegaSemaforoPianificazione
    } = await import('../shared/js/registro-trattamenti-lavoro-semaforo.js');
    chiudiSemaforoPianificazione();
    formLavoro();
    const attese = [];
    const leggi = vi.fn(() => new Promise((resolve) => { attese.push(resolve); }));
    collegaSemaforoPianificazione(leggi);
    vi.useFakeTimers();
    const data = document.getElementById('lavoro-data-inizio');
    data.value = '2026-08-01';
    data.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(400);
    data.value = '2026-09-01';
    data.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(400);
    expect(leggi).toHaveBeenCalledTimes(2);
    const ctx = (giorno) => ({
      specie: 'vite da vino',
      prodotti: [],
      precedenti: [],
      terreni: [{ id: 't1', superficie: 1 }],
      data: giorno
    });
    attese[1](ctx('2026-09-01'));
    await Promise.resolve();
    const dopo = document.getElementById('lavoro-semaforo-banner').innerHTML;
    attese[0](ctx('2026-08-01'));
    await Promise.resolve();
    expect(document.getElementById('lavoro-semaforo-banner').innerHTML).toBe(dopo);
    const dose = document.getElementById('lavoro-miscela-dose-ha');
    dose.value = '1.4';
    dose.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(400);
    expect(leggi).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('all\'apertura il banner compare subito e si azzera alla chiusura', async () => {
    const {
      chiudiSemaforoPianificazione,
      chiediSemaforoPianificazione,
      collegaSemaforoPianificazione
    } = await import('../shared/js/registro-trattamenti-lavoro-semaforo.js');
    const { aggiornaAvvisoCarenzaRaccolta, azzeraBoxCarenza, scriviBoxCarenza } = await import('../shared/js/avviso-carenza-raccolta.js');
    chiudiSemaforoPianificazione();
    formLavoro();
    document.getElementById('lavoro-miscela-dose-ha').value = '3';
    const leggi = vi.fn(async () => ({
      specie: 'vite da vino',
      prodotti: [],
      precedenti: [],
      terreni: [{ id: 't1', superficie: 1 }],
      terrenoId: 't1',
      data: '2026-08-01'
    }));
    collegaSemaforoPianificazione(leggi);
    await chiediSemaforoPianificazione({
      subito: true,
      tenant: { modules: ['trattamenti'], moduleTrials: {} }
    });
    const banner = document.getElementById('lavoro-semaforo-banner');
    expect(leggi).toHaveBeenCalledTimes(1);
    expect(banner.hidden).toBe(false);
    expect(banner.innerHTML).toMatch(/fuori dall'intervallo|data-colore="rosso"/);
    const nota = document.getElementById('lavoro-nota-passaggio');
    expect(nota.hidden).toBe(false);
    expect(nota.textContent).toContain('trattamento di ieri');
    const box = document.getElementById('lavoro-avviso-carenza');
    scriviBoxCarenza(box, { testo: 'avviso vecchio' });
    azzeraBoxCarenza(box);
    expect(box.hidden).toBe(true);
    expect(box.textContent).toBe('');
    await aggiornaAvvisoCarenzaRaccolta({
      box,
      dataRaccolta: '2026-08-20',
      coltura: 'vite da vino',
      verbo: 'vendemmiare',
      trattamenti: [{
        data: '2026-08-15',
        prodotti: [{ prodotto: 'FOLPAN 80 WDG', avversita: 'Peronospora (Plasmopara viticola)', dosaggio: 1.4 }]
      }],
      lavori: []
    });
    expect(box.textContent).toContain('12/09/2026');
    await aggiornaAvvisoCarenzaRaccolta({
      box,
      dataRaccolta: '2026-09-01',
      coltura: 'vite da vino',
      verbo: 'vendemmiare',
      trattamenti: [{
        data: '2026-08-15',
        prodotti: [{ prodotto: 'Folpan', dosaggio: 1.4, avversitaPianificata: 'Peronospora (Plasmopara viticola)' }]
      }],
      lavori: []
    });
    expect(box.textContent).toBe('');
    await aggiornaAvvisoCarenzaRaccolta({
      box,
      dataRaccolta: '2026-09-01',
      coltura: 'vite da vino',
      verbo: 'vendemmiare',
      trattamenti: [{
        data: '2026-08-15',
        prodotti: [{
          prodotto: 'Folpan',
          dosaggio: 1.4,
          avversitaPianificata: 'Peronospora (Plasmopara viticola)',
          numeroRegistrazioneLetto: '008601',
          riferimentoRiga: {
            nomeProdotto: 'FOLPAN 80 WDG',
            numeroRegistrazione: '008601',
            colturaScheda: 'vite da vino'
          }
        }]
      }],
      lavori: []
    });
    expect(box.textContent).toContain('Non si può vendemmiare');
    expect(box.textContent).toContain('12/09/2026');
    chiudiSemaforoPianificazione();
    azzeraBoxCarenza(box);
    expect(banner.hidden).toBe(true);
    expect(banner.innerHTML).toBe('');
    expect(nota.hidden).toBe(true);
    expect(box.textContent).toBe('');

    formLavoro('Potatura');
    const leggiSeconda = vi.fn(async () => ({}));
    collegaSemaforoPianificazione(leggiSeconda);
    await chiediSemaforoPianificazione({ subito: true });
    expect(leggiSeconda).not.toHaveBeenCalled();
    expect(document.getElementById('lavoro-semaforo-banner').hidden).toBe(true);
  });
});

describe('diario carenza', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    document.body.innerHTML = `
      <form id="attivita-form">
        <input id="attivita-data" value="2026-09-01">
        <div id="avviso-carenza-attivita" hidden></div>
        <select id="attivita-terreno"><option value="t1">Vigna</option></select>
        <select id="attivita-tipo-lavoro"><option value="Vendemmia manuale">Vendemmia manuale</option></select>
        <select id="attivita-tipo-lavoro-gerarchico"></select>
      </form>`;
  });

  it('mostra la data in gg/mm/aaaa e non chiede conferma', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { scriviBoxCarenza } = await import('../shared/js/avviso-carenza-raccolta.js');
    const { avvisoCarenzaRaccolta } = await import('../shared/js/semaforo-etichetta-pianificazione.js');
    const esito = avvisoCarenzaRaccolta({
      dataRaccolta: '2026-09-01',
      coltura: 'vite da vino',
      verbo: 'vendemmiare',
      trattamenti: [{
        id: 't',
        data: '2026-08-15',
        prodotti: [{ prodotto: 'FOLPAN 80 WDG', avversita: 'Peronospora (Plasmopara viticola)' }]
      }],
      vocabolario,
      schedaPerRiga: () => folpan
    });
    const box = document.getElementById('avviso-carenza-attivita');
    scriviBoxCarenza(box, esito);
    expect(box.hidden).toBe(false);
    expect(box.textContent).toContain('12/09/2026');
    scriviBoxCarenza(box, avvisoCarenzaRaccolta({ trattamenti: [], verbo: 'raccogliere' }));
    document.getElementById('attivita-tipo-lavoro').innerHTML = '<option value="Potatura">Potatura</option>';
    const { tipoLavoroRaccolta } = await import('../shared/js/semaforo-etichetta-pianificazione.js');
    if (!tipoLavoroRaccolta(document.getElementById('attivita-tipo-lavoro').value).eRaccolta) {
      scriviBoxCarenza(box, null);
    }
    expect(box.hidden).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('nome libero: Leggi scheda aggancia Folpan, semaforo e riapertura senza conferma', async () => {
    const { attaccaLeggiSchedaLavoro, componiMiscelaDalForm, scriviMiscelaNelForm } = await import('../shared/js/registro-trattamenti-lavoro.js');
    const { aggiornaSemaforoPianificazione } = await import('../shared/js/registro-trattamenti-lavoro-semaforo.js');
    const { rigaHaConferma, righeTrattamentoDaMiscela } = await import('../shared/js/registro-trattamenti.js');
    const { cercaProdottiEtichetta } = await import('../shared/js/registro-trattamenti-conformita.js');
    formLavoro();
    document.getElementById('lavoro-miscela-nome').value = 'Folpan';
    document.getElementById('lavoro-miscela-dose-ha').value = '3';
    attaccaLeggiSchedaLavoro();
    const ctx = {
      specie: 'vite da vino',
      terrenoId: 't1',
      data: '2026-08-01',
      precedenti: [],
      prodotti: [],
      terreni: [{ id: 't1', superficie: 1 }]
    };
    const prima = await aggiornaSemaforoPianificazione(ctx);
    expect(prima.colore).toBe('grigio');
    expect(document.getElementById('lavoro-semaforo-banner').textContent).toContain('Leggi scheda');
    expect(document.getElementById('btn-leggi-scheda-miscela').textContent).toContain('Leggi scheda');
    expect(cercaProdottiEtichetta('Folpan', indice).map((p) => p.numero_registrazione)).toContain('008601');

    document.getElementById('btn-leggi-scheda-miscela').click();
    await vi.waitFor(() => {
      expect(document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]')).toBeTruthy();
    });
    expect(document.getElementById('lavoro-scheda-esito').textContent).toContain('FOLPAN 80 WDG');
    expect(document.getElementById('lavoro-scheda-esito').textContent).toContain('008601');
    document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]').click();
    await vi.waitFor(() => {
      expect(document.getElementById('lavoro-miscela-nome').getAttribute('data-numero-registrazione')).toBe('008601');
    });
    expect(document.getElementById('lavoro-miscela-nome').value).toBe('FOLPAN 80 WDG');
    expect(document.getElementById('lavoro-miscela-dose-ha').value).toBe('3');

    const rosso = await aggiornaSemaforoPianificazione(ctx);
    expect(rosso.colore).toBe('rosso');
    expect(document.getElementById('lavoro-miscela-dose-ha').value).toBe('3');
    const select = document.getElementById('lavoro-miscela-avversita');
    expect(select.innerHTML).toContain('Peronospora');
    const voce = Array.from(select.options).find((opt) => /peronospora/i.test(opt.textContent));
    select.value = voce.value;
    select.setAttribute('data-avversita', voce.value);
    document.getElementById('lavoro-miscela-dose-ha').value = '1.4';
    const verde = await aggiornaSemaforoPianificazione(ctx);
    expect(verde.colore).toBe('verde');
    expect(document.getElementById('lavoro-dose-etichetta').textContent).toContain('Da etichetta');
    expect(document.getElementById('lavoro-miscela-dose-ha').value).toBe('1.4');

    const miscela = componiMiscelaDalForm(1, null);
    const nata = righeTrattamentoDaMiscela(miscela, 1).prodotti[0];
    expect(nata.numeroRegistrazioneLetto).toBe('008601');
    expect(nata.riferimentoRiga.nomeProdotto).toBe('FOLPAN 80 WDG');
    expect(nata.avversitaPianificata).toContain('Peronospora');
    expect(nata.avversita).toContain('Peronospora');
    expect(rigaHaConferma(nata)).toBe(true);

    formLavoro();
    document.getElementById('lavoro-miscela-nome').value = '';
    scriviMiscelaNelForm(miscela);
    const rigaRiaperta = document.querySelector('#tbody-miscela-lavoro tr[data-extra]');
    expect(document.getElementById('lavoro-miscela-nome').value).toBe('');
    expect(document.getElementById('lavoro-miscela-dose-ha').value).toBe('');
    expect(rigaRiaperta.getAttribute('data-nome')).toBe('FOLPAN 80 WDG');
    expect(rigaRiaperta.getAttribute('data-numero-registrazione')).toBe('008601');
    expect(rigaRiaperta.getAttribute('data-nome-scheda')).toBe('FOLPAN 80 WDG');
    expect(rigaRiaperta.getAttribute('data-avversita')).toContain('Peronospora');
    const riaperto = await aggiornaSemaforoPianificazione(ctx);
    expect(rigaRiaperta.querySelector('.miscela-avversita-extra').value).toContain('Peronospora');
    expect(document.querySelector('.lavoro-avversita-suggerita')).toBeNull();
    expect(riaperto.colore).toBe('verde');
    expect(rigaRiaperta.querySelector('.miscela-dose-extra').value).toBe('1.4');

    scriviMiscelaNelForm({
      prodotti: [
        miscela.prodotti[0],
        {
          nome: 'Rame libero',
          dosePerEttaro: 1,
          riferimentoRiga: { nomeProdotto: 'POLTIGLIA DISPERSS', numeroRegistrazione: '000123' }
        }
      ]
    });
    const extra = document.querySelector('#tbody-miscela-lavoro .btn-leggi-scheda');
    expect(extra).toBeTruthy();
    expect(extra.textContent).toContain('Leggi scheda');
    expect(document.querySelector('#tbody-miscela-lavoro').textContent).toContain('POLTIGLIA DISPERSS');
    expect(document.querySelector('#tbody-miscela-lavoro').textContent).toContain('FOLPAN 80 WDG');

    const sel = document.getElementById('lavoro-miscela-prodotto');
    sel.innerHTML = '<option value="">— Nessun prodotto —</option><option value="p1">Prodotto a magazzino</option>';
    sel.value = 'p1';
    document.getElementById('lavoro-miscela-nome').setAttribute('data-numero-registrazione', '008601');
    document.getElementById('lavoro-miscela-nome').setAttribute('data-nome-scheda', 'FOLPAN 80 WDG');
    const daMagazzino = componiMiscelaDalForm(1, null).prodotti[0];
    expect(daMagazzino.prodottoId).toBe('p1');
    // Anche sul magazzino il numero scelto con «Leggi scheda» resta sulla riga.
    expect(daMagazzino.numeroRegistrazioneLetto).toBe('008601');
  });

  it('dopo Scegli, Leggi scheda riapre la ricerca anche sulla riga già agganciata', async () => {
    const { attaccaLeggiSchedaLavoro } = await import('../shared/js/registro-trattamenti-lavoro.js');
    formLavoro();
    document.getElementById('lavoro-miscela-nome').value = 'Folpan';
    attaccaLeggiSchedaLavoro();
    const btn = document.getElementById('btn-leggi-scheda-miscela');
    btn.click();
    await vi.waitFor(() => {
      expect(document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]')).toBeTruthy();
    });
    document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]').click();
    await vi.waitFor(() => {
      expect(document.getElementById('lavoro-miscela-nome').getAttribute('data-numero-registrazione')).toBe('008601');
    });
    btn.click();
    await vi.waitFor(() => {
      expect(document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]')).toBeTruthy();
    });

    const tbody = document.getElementById('tbody-miscela-lavoro');
    tbody.innerHTML = '<tr data-extra="1" data-prodotto-id="mag-1" data-nome="FOLPAN 80 WDG" data-numero-registrazione="008601" data-nome-scheda="FOLPAN 80 WDG"><td><button type="button" class="btn btn-sm btn-secondary btn-leggi-scheda">Leggi scheda</button></td></tr>';
    tbody.querySelector('.btn-leggi-scheda').click();
    await vi.waitFor(() => {
      expect(document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]')).toBeTruthy();
    });
    expect(document.getElementById('lavoro-scheda-esito').textContent).not.toContain('arriva dal magazzino');

    tbody.innerHTML = '<tr data-extra="1" data-prodotto-id="mag-1" data-nome="Prodotto a magazzino"><td><button type="button" class="btn btn-sm btn-secondary btn-leggi-scheda">Leggi scheda</button></td></tr>';
    tbody.querySelector('.btn-leggi-scheda').click();
    await vi.waitFor(() => {
      expect(document.getElementById('lavoro-scheda-esito').textContent).toMatch(/Cerco|indice|Scegli|non si legge|Indica/i);
    });
    expect(document.getElementById('lavoro-scheda-esito').textContent).not.toContain('arriva dal magazzino');
  });

  it('cambiare il nome a mano stacca il legame e il semaforo torna grigio', async () => {
    const { attaccaLeggiSchedaLavoro, componiMiscelaDalForm, scriviMiscelaNelForm } = await import('../shared/js/registro-trattamenti-lavoro.js');
    const { aggiornaSemaforoPianificazione } = await import('../shared/js/registro-trattamenti-lavoro-semaforo.js');
    formLavoro();
    const nome = document.getElementById('lavoro-miscela-nome');
    nome.value = 'Folpan';
    document.getElementById('lavoro-miscela-dose-ha').value = '1.4';
    attaccaLeggiSchedaLavoro();
    const ctx = {
      specie: 'vite da vino',
      terrenoId: 't1',
      data: '2026-08-01',
      precedenti: [],
      prodotti: [],
      terreni: [{ id: 't1', superficie: 1 }]
    };
    document.getElementById('btn-leggi-scheda-miscela').click();
    await vi.waitFor(() => {
      expect(document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]')).toBeTruthy();
    });
    document.querySelector('#lavoro-scheda-esito [data-scegli-prodotto]').click();
    await vi.waitFor(() => {
      expect(nome.getAttribute('data-numero-registrazione')).toBe('008601');
    });
    expect(nome.value).toBe('FOLPAN 80 WDG');
    expect(nome.getAttribute('data-nome-legato')).toBe('FOLPAN 80 WDG');
    const select = document.getElementById('lavoro-miscela-avversita');
    await aggiornaSemaforoPianificazione(ctx);
    const voce = Array.from(select.options).find((opt) => /peronospora/i.test(opt.textContent));
    select.value = voce.value;
    select.setAttribute('data-avversita', voce.value);
    const verde = await aggiornaSemaforoPianificazione(ctx);
    expect(verde.colore).toBe('verde');
    expect(document.getElementById('lavoro-dose-etichetta').textContent).toContain('Da etichetta');
    const agganciata = componiMiscelaDalForm(1, null);

    nome.value = '  folpan 80 wdg  ';
    nome.dispatchEvent(new Event('input', { bubbles: true }));
    expect(nome.getAttribute('data-numero-registrazione')).toBe('008601');
    expect(document.getElementById('lavoro-scheda-esito').textContent).toContain('FOLPAN 80 WDG');
    nome.value = 'Folpan';
    nome.dispatchEvent(new Event('input', { bubbles: true }));
    expect(nome.getAttribute('data-numero-registrazione')).toBeNull();
    nome.value = 'FOLPAN 80 WDG';
    nome.dispatchEvent(new Event('input', { bubbles: true }));
    expect(nome.getAttribute('data-numero-registrazione')).toBeNull();
    nome.value = 'FOLPAN 80 WDG';
    nome.setAttribute('data-numero-registrazione', '008601');
    nome.setAttribute('data-nome-scheda', 'FOLPAN 80 WDG');
    nome.setAttribute('data-nome-legato', 'FOLPAN 80 WDG');
    nome.value = '  FOLPAN   80   WDG ';
    nome.dispatchEvent(new Event('input', { bubbles: true }));
    expect(nome.getAttribute('data-numero-registrazione')).toBe('008601');
    expect(nome.getAttribute('data-nome-scheda')).toBe('FOLPAN 80 WDG');
    expect(componiMiscelaDalForm(1, null).prodotti[0].numeroRegistrazioneLetto).toBe('008601');

    nome.value = 'Rame';
    nome.dispatchEvent(new Event('input', { bubbles: true }));
    expect(nome.getAttribute('data-numero-registrazione')).toBeNull();
    expect(nome.getAttribute('data-nome-scheda')).toBeNull();
    expect(nome.getAttribute('data-nome-legato')).toBeNull();
    expect(document.getElementById('lavoro-scheda-esito').innerHTML).toBe('');
    expect(document.getElementById('lavoro-dose-etichetta').textContent).toBe('');
    expect(document.getElementById('lavoro-miscela-dose-ha').value).toBe('1.4');
    const staccata = componiMiscelaDalForm(1, null).prodotti[0];
    expect(staccata.nome).toBe('Rame');
    expect(staccata.numeroRegistrazioneLetto).toBeUndefined();
    expect(staccata.riferimentoRiga).toBeUndefined();
    const grigio = await aggiornaSemaforoPianificazione(ctx);
    expect(grigio.colore).toBe('grigio');
    expect(document.getElementById('lavoro-semaforo-banner').textContent).toContain('Leggi scheda');
    expect(document.getElementById('lavoro-miscela-dose-ha').value).toBe('1.4');

    nome.value = 'Folpan';
    nome.dispatchEvent(new Event('input', { bubbles: true }));
    expect(nome.getAttribute('data-numero-registrazione')).toBeNull();
    expect(componiMiscelaDalForm(1, null).prodotti[0].numeroRegistrazioneLetto).toBeUndefined();
    const ancoraGrigio = await aggiornaSemaforoPianificazione(ctx);
    expect(ancoraGrigio.colore).toBe('grigio');

    formLavoro();
    attaccaLeggiSchedaLavoro();
    scriviMiscelaNelForm(agganciata);
    expect(document.getElementById('lavoro-miscela-nome').value).toBe('');
    const rigaRiaperta = document.querySelector('#tbody-miscela-lavoro tr[data-extra]');
    expect(rigaRiaperta.getAttribute('data-nome')).toBe('FOLPAN 80 WDG');
    expect(rigaRiaperta.getAttribute('data-numero-registrazione')).toBe('008601');
    expect(componiMiscelaDalForm(1, null).prodotti[0].numeroRegistrazioneLetto).toBe('008601');
  });

  it('scegliere un prodotto di magazzino toglie il legame libero', async () => {
    const { installaMiscelaLavoro } = await import('../shared/js/registro-trattamenti-lavoro.js');
    formLavoro();
    installaMiscelaLavoro();
    const nome = document.getElementById('lavoro-miscela-nome');
    nome.value = 'Folpan';
    nome.setAttribute('data-numero-registrazione', '008601');
    nome.setAttribute('data-nome-scheda', 'FOLPAN 80 WDG');
    nome.setAttribute('data-nome-legato', 'Folpan');
    const sel = document.getElementById('lavoro-miscela-prodotto');
    sel.innerHTML = '<option value="">— Nessun prodotto —</option><option value="p1">Prodotto a magazzino</option>';
    sel.value = 'p1';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    expect(nome.getAttribute('data-numero-registrazione')).toBeNull();
    expect(nome.getAttribute('data-nome-scheda')).toBeNull();
    expect(nome.getAttribute('data-nome-legato')).toBeNull();

    nome.setAttribute('data-numero-registrazione', '008601');
    nome.setAttribute('data-nome-scheda', 'FOLPAN 80 WDG');
    nome.setAttribute('data-nome-legato', 'Folpan');
    document.getElementById('lavoro-miscela-dose-ha').value = '1';
    document.getElementById('btn-miscela-aggiungi').click();
    const extra = document.querySelector('#tbody-miscela-lavoro tr[data-extra]');
    expect(extra.getAttribute('data-prodotto-id')).toBe('p1');
    expect(extra.getAttribute('data-nome')).toBe('Prodotto a magazzino');
    // Il legame scelto con «Leggi scheda» passa sulla riga di magazzino.
    expect(extra.getAttribute('data-numero-registrazione')).toBe('008601');
    expect(extra.getAttribute('data-nome-scheda')).toBe('FOLPAN 80 WDG');
    expect(nome.getAttribute('data-numero-registrazione')).toBeNull();
  });

  it('in Conto Terzi il box non compare', async () => {
    const { installaAvvisoCarenzaAttivita } = await import('../shared/js/avviso-carenza-raccolta.js');
    installaAvvisoCarenzaAttivita({ contoTerzi: () => true });
    document.getElementById('attivita-data').dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));
    expect(document.getElementById('avviso-carenza-attivita').hidden).toBe(true);
  });
});

describe('riapertura Modifica ripristina l\'avversità salvata', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    formLavoro();
  });

  it('KARATE ZEON 1.5 012940 con Afidi resta selezionata senza avviso', async () => {
    const { scriviMiscelaNelForm, componiMiscelaDalForm } = await import('../shared/js/registro-trattamenti-lavoro.js');
    const { aggiornaSemaforoPianificazione } = await import('../shared/js/registro-trattamenti-lavoro-semaforo.js');
    scriviMiscelaNelForm({
      prodotti: [{
        nome: 'KARATE ZEON 1.5',
        dosePerEttaro: 1.25,
        avversitaPianificata: 'Afidi',
        numeroRegistrazioneLetto: '012940',
        riferimentoRiga: {
          nomeProdotto: 'KARATE ZEON 1.5',
          numeroRegistrazione: '012940',
          colturaScheda: 'frumento'
        }
      }]
    });
    const esito = await aggiornaSemaforoPianificazione({
      specie: 'frumento',
      terrenoId: 't1',
      data: '2026-06-01',
      precedenti: [],
      prodotti: [],
      terreni: [{ id: 't1', superficie: 1 }]
    });
    const select = document.querySelector('#tbody-miscela-lavoro .miscela-avversita-extra');
    expect(select.value).toBe('Afidi');
    expect(document.querySelector('.lavoro-avversita-suggerita')).toBeNull();
    expect(String(document.getElementById('lavoro-semaforo-banner').textContent || '')).not.toMatch(/scegli l'avversit/i);
    expect(esito.colore).not.toBe('grigio');
    expect(componiMiscelaDalForm(1, null).prodotti[0].avversitaPianificata).toBe('Afidi');
  });

  it('CIDELY 015449 con Oidio (Sphaerotheca pannosa) resta selezionata senza avviso', async () => {
    const { scriviMiscelaNelForm, componiMiscelaDalForm } = await import('../shared/js/registro-trattamenti-lavoro.js');
    const { aggiornaSemaforoPianificazione } = await import('../shared/js/registro-trattamenti-lavoro-semaforo.js');
    scriviMiscelaNelForm({
      prodotti: [{
        nome: 'CIDELY',
        dosePerEttaro: 0.2,
        avversitaPianificata: 'Oidio (Sphaerotheca pannosa)',
        numeroRegistrazioneLetto: '015449',
        riferimentoRiga: {
          nomeProdotto: 'CIDELY',
          numeroRegistrazione: '015449',
          colturaScheda: 'pesco'
        }
      }]
    });
    const esito = await aggiornaSemaforoPianificazione({
      specie: 'pesco',
      terrenoId: 't1',
      data: '2026-06-01',
      precedenti: [],
      prodotti: [],
      terreni: [{ id: 't1', superficie: 1 }]
    });
    const select = document.querySelector('#tbody-miscela-lavoro .miscela-avversita-extra');
    expect(select.value).toBe('Oidio (Sphaerotheca pannosa)');
    expect(document.querySelector('.lavoro-avversita-suggerita')).toBeNull();
    expect(String(document.getElementById('lavoro-semaforo-banner').textContent || '')).not.toMatch(/scegli l'avversit/i);
    expect(esito.colore).not.toBe('grigio');
    expect(componiMiscelaDalForm(1, null).prodotti[0].avversitaPianificata).toBe('Oidio (Sphaerotheca pannosa)');
  });
});

describe('conteggio al cambio data e avviso compatto', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    formLavoro();
  });

  it('input e change ricalcolano il testo con la data scelta', async () => {
    vi.useFakeTimers();
    try {
      const {
        chiudiSemaforoPianificazione,
        collegaSemaforoPianificazione
      } = await import('../shared/js/registro-trattamenti-lavoro-semaforo.js');
      chiudiSemaforoPianificazione();
      formLavoro();
      const data = document.getElementById('lavoro-data-inizio');
      data.value = '2026-11-15';
      document.getElementById('lavoro-miscela-dose-ha').value = '1.4';
      const select = document.getElementById('lavoro-miscela-avversita');
      const opt = document.createElement('option');
      opt.value = 'Peronospora (Plasmopara viticola)';
      opt.textContent = opt.value;
      select.appendChild(opt);
      select.value = opt.value;
      const precedenti = [{
        id: 'err',
        data: '2026-11-20',
        terrenoId: 't1',
        prodottoId: 'altro',
        nome: 'Folpan',
        numeroRegistrazioneLetto: '8601',
        stato: 'errore'
      }];
      collegaSemaforoPianificazione(async () => ({
        specie: 'vite da vino',
        prodotti: [],
        precedenti,
        terreni: [{ id: 't1', superficie: 1 }],
        terrenoId: 't1',
        oggi: new Date(2026, 10, 22)
      }), { attesaMs: 0 });
      data.dispatchEvent(new Event('input', { bubbles: true }));
      await vi.runAllTimersAsync();
      const banner = document.getElementById('lavoro-semaforo-banner');
      expect(banner.textContent).toContain('sarebbe il 1°');
      expect(banner.textContent).toContain('ne restano 9');
      data.value = '2026-11-21';
      data.dispatchEvent(new Event('change', { bubbles: true }));
      await vi.runAllTimersAsync();
      expect(banner.textContent).toContain('sarebbe il 2°');
      expect(banner.textContent).toContain('ne restano 8');
      expect(document.getElementById('lavoro-nota-passaggio').hidden).toBe(false);
      banner.hidden = true;
      expect(document.getElementById('lavoro-nota-passaggio').hidden).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('il box di carenza resta una frase anche in riapertura', async () => {
    const { avvisoCarenzaRaccolta } = await import('../shared/js/semaforo-etichetta-pianificazione.js');
    const { azzeraBoxCarenza, scriviBoxCarenza } = await import('../shared/js/avviso-carenza-raccolta.js');
    const esito = avvisoCarenzaRaccolta({
      dataRaccolta: '2026-08-20',
      coltura: 'vite da vino',
      verbo: 'vendemmiare',
      trattamenti: [1, 2, 3].map((n) => ({
        id: 't' + n,
        data: '2026-08-0' + n,
        prodotti: [{ prodotto: 'FOLPAN 80 WDG', avversita: 'Peronospora (Plasmopara viticola)', dosaggio: 1.4 }]
      })),
      vocabolario,
      schedaPerRiga: () => folpan
    });
    const box = document.createElement('div');
    box.id = 'avviso-carenza-raccolta';
    document.body.appendChild(box);
    scriviBoxCarenza(box, esito);
    expect(box.hidden).toBe(false);
    expect((box.textContent.match(/Non si può/g) || []).length).toBe(1);
    expect(box.querySelector('details').open).toBe(false);
    azzeraBoxCarenza(box);
    expect(box.hidden).toBe(true);
    scriviBoxCarenza(box, esito);
    expect(box.hidden).toBe(false);
    expect(box.textContent).toContain('e altri 2 trattamenti ancora in carenza');
  });
});

describe('avviso registro KARATE non resta nei moduli successivi', () => {
  it('scriviMiscelaNelForm(null) e azzeraAvvisoRegistroForm svuotano l\'avviso precedente', async () => {
    const { scriviMiscelaNelForm, azzeraAvvisoRegistroForm, mostraAvvisoRegistroForm } = await import('../shared/js/registro-trattamenti-lavoro.js');
    const avviso = document.getElementById('lavoro-registro-avviso');
    mostraAvvisoRegistroForm(['KARATE']);
    expect(avviso.textContent).toContain('KARATE');
    scriviMiscelaNelForm(null);
    expect(avviso.textContent).toBe('');
    mostraAvvisoRegistroForm(['KARATE']);
    azzeraAvvisoRegistroForm();
    expect(avviso.textContent).toBe('');
  });

  it('un avviso valido del lavoro corrente resta finché non si cambia modulo', async () => {
    const { mostraAvvisoRegistroForm, scriviMiscelaNelForm } = await import('../shared/js/registro-trattamenti-lavoro.js');
    mostraAvvisoRegistroForm(['KARATE ZEON resta in carenza']);
    scriviMiscelaNelForm({ prodotti: [{ prodotto: 'KARATE ZEON' }] });
    expect(document.getElementById('lavoro-registro-avviso').textContent).toContain('KARATE ZEON');
  });
});

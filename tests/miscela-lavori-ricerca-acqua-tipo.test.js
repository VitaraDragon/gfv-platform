/**
 * @vitest-environment jsdom
 *
 * Fix miscela lavori: ricerca tollerante, acqua sul form, tipo trattamento.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cercaProdottiEtichetta,
  distanzaBattitura,
  normalizzaNomeProdottoScheda,
  parolaCoincideNelNome,
  trovaRegistrazionePerNome
} from '../shared/js/registro-trattamenti-conformita.js';
import {
  aggiornaSezioneMiscelaLavoro,
  bindAcquaCampiLavoro,
  chiaveNomeTipoLavoro,
  deveConfermareSostituzioneNumero,
  messaggioConfermaSostituzioneNumero,
  ricalcolaAcquaCampiLavoro,
  scriviMiscelaNelForm,
  tipoLavoroETrattamento,
  utentePuoSalvareAnagraficaMagazzino,
  valoreTipoLavoroDaOpzioni,
  volumeAcquaEtichettaInHlHa
} from '../shared/js/registro-trattamenti-lavoro.js';

const indice = {
  prodotti: [
    { numero_registrazione: '008601', nome_prodotto: 'FOLPAN 80 WDG' },
    { numero_registrazione: '012940', nome_prodotto: 'KARATHANE STAR' },
    { numero_registrazione: '001583', nome_prodotto: 'MICROTHIOL DISPERSS' },
    { numero_registrazione: '009999', nome_prodotto: 'FOLPAN GOLD EXTRA' }
  ]
};

describe('ricerca tollerante etichette', () => {
  it('normalizza accenti, maiuscole e spazi', () => {
    expect(normalizzaNomeProdottoScheda('  Karàthane   Star ')).toBe('karathane star');
  });

  it('Leggi scheda: folpan gold non propone FOLPAN 80 WDG (manca gold); FOLPAN GOLD EXTRA sì', () => {
    const hits = cercaProdottiEtichetta('folpan gold', indice);
    const numeri = hits.map((p) => p.numero_registrazione);
    expect(numeri).not.toContain('008601');
    expect(numeri).toContain('009999');
  });

  it('Leggi scheda: folpan 80 trova FOLPAN 80 WDG', () => {
    const hits = cercaProdottiEtichetta('folpan 80', indice);
    expect(hits.map((p) => p.numero_registrazione)).toContain('008601');
  });

  it('Leggi scheda: kerathane trova Karathane (battitura)', () => {
    expect(distanzaBattitura('kerathane', 'karathane')).toBeLessThanOrEqual(1);
    expect(parolaCoincideNelNome('kerathane', 'karathane star')).toBe(true);
    const hits = cercaProdottiEtichetta('kerathane', indice);
    expect(hits.map((p) => p.numero_registrazione)).toContain('012940');
  });

  it('aggancio automatico solo con nome esatto univoco, non con nome solo simile', () => {
    expect(trovaRegistrazionePerNome('FOLPAN 80 WDG', indice)).toEqual({
      numero: '008601',
      esito: 'unica'
    });
    expect(trovaRegistrazionePerNome('folpan gold', indice).esito).toBe('assente');
    expect(trovaRegistrazionePerNome('kerathane', indice).esito).toBe('assente');
  });
});

describe('acqua form lavoro', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <select id="lavoro-terreno">
        <option value="t1" selected>Trebbiano</option>
      </select>
      <input id="lavoro-acqua-hl-ha">
      <input id="lavoro-acqua-hl-tot">
    `;
    window.lavoriState = { terreniList: [{ id: 't1', superficie: 0.98, coltura: 'Vite da vino' }] };
  });

  it('scrivere hl/ha riempie il totale (2 decimali); scrivere il totale riempie hl/ha', () => {
    bindAcquaCampiLavoro();
    const perHa = document.getElementById('lavoro-acqua-hl-ha');
    const tot = document.getElementById('lavoro-acqua-hl-tot');
    perHa.value = '10';
    ricalcolaAcquaCampiLavoro('ha', 0.98);
    expect(Number(tot.value)).toBeCloseTo(9.8, 2);

    tot.value = '4.9';
    ricalcolaAcquaCampiLavoro('tot', 0.98);
    expect(Number(perHa.value)).toBeCloseTo(5, 2);
  });

  it('volume etichetta in l/ha diventa hl/ha solo per la coltura del terreno', () => {
    const scheda = {
      righe: [{
        coltura: 'Vite da vino',
        colture: ['vite da vino'],
        volume_acqua: [{ min: 1000, max: 1000, unita: 'l/ha' }]
      }]
    };
    expect(volumeAcquaEtichettaInHlHa(scheda, 'Vite da vino', null)).toBe(10);
    expect(volumeAcquaEtichettaInHlHa(scheda, 'Mais', null)).toBeNull();
    expect(volumeAcquaEtichettaInHlHa(scheda, '', null)).toBeNull();
  });
});

describe('tipo lavoro trattamento e ripristino', () => {
  it('riconosce insetticida, anticrittogamico, fungicida, diserbo senza «trattamento»', () => {
    expect(tipoLavoroETrattamento('Insetticida')).toBe(true);
    expect(tipoLavoroETrattamento('Anticrittogamico Meccanico')).toBe(true);
    expect(tipoLavoroETrattamento('Fungicida')).toBe(true);
    expect(tipoLavoroETrattamento('Acaricida')).toBe(true);
    expect(tipoLavoroETrattamento('Diserbo')).toBe(true);
    expect(tipoLavoroETrattamento('Erbicida')).toBe(true);
    expect(tipoLavoroETrattamento('Potatura')).toBe(false);
  });

  it('ripristina il tipo ignorando maiuscole e spazi', () => {
    expect(chiaveNomeTipoLavoro('Trattamento  Anticrittogamico Meccanico'))
      .toBe(chiaveNomeTipoLavoro('trattamento anticrittogamico meccanico'));
    document.body.innerHTML = `
      <select id="lavoro-tipo-lavoro">
        <option value="">-- Seleziona tipo lavoro --</option>
        <option value="Trattamento Anticrittogamico Meccanico">Trattamento Anticrittogamico Meccanico</option>
        <option value="Trattamento Insetticida Meccanico">Trattamento Insetticida Meccanico</option>
      </select>
    `;
    const sel = document.getElementById('lavoro-tipo-lavoro');
    const v = valoreTipoLavoroDaOpzioni(
      sel.options,
      'trattamentoanticrittogamicomeccanico',
      'Trattamento Anticrittogamico Meccanico'
    );
    expect(v).toBe('Trattamento Anticrittogamico Meccanico');
    expect(valoreTipoLavoroDaOpzioni(sel.options, 'Assente', 'Tipo inesistente')).toBeNull();
  });
});

describe('Leggi scheda anche su riga magazzino', () => {
  it('legameDalNodo non scarta più le righe con prodottoId (via attributi DOM)', async () => {
    document.body.innerHTML = `
      <form id="lavoro-form">
        <div id="lavoro-miscela-section">
          <select id="lavoro-miscela-prodotto">
            <option value="p1" selected>Folpan Gold</option>
          </select>
          <input id="lavoro-miscela-nome">
          <button type="button" class="btn-leggi-scheda" id="btn-leggi-scheda-miscela">Leggi scheda</button>
          <div id="lavoro-scheda-esito"></div>
          <table>
            <tbody id="tbody-miscela-lavoro">
              <tr data-extra="1" data-prodotto-id="p2" data-nome="Karathane Star"
                  data-numero-registrazione="012940" data-nome-scheda="KARATHANE STAR">
                <td>Karathane Star</td>
                <td><input class="miscela-dose-extra" value="0.5"></td>
                <td><button type="button" class="btn-leggi-scheda">Leggi scheda</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </form>
    `;
    vi.resetModules();
    const { componiMiscelaDalForm } = await import('../shared/js/registro-trattamenti-lavoro.js');
    const miscela = componiMiscelaDalForm(1, null);
    const karathane = miscela.prodotti.find((p) => p.prodottoId === 'p2');
    expect(karathane).toBeTruthy();
    expect(karathane.numeroRegistrazioneLetto).toBe('012940');
    expect(karathane.riferimentoRiga.nomeProdotto).toBe('KARATHANE STAR');
  });

  it('riapertura: scriviMiscelaNelForm ripristina il legame anche sul primo prodotto di magazzino', () => {
    document.body.innerHTML = `
      <select id="lavoro-miscela-prodotto"><option value="">—</option></select>
      <input id="lavoro-miscela-nome">
      <input id="lavoro-miscela-dose-ha">
      <select id="lavoro-miscela-avversita"><option value="">—</option></select>
      <input id="lavoro-acqua-hl-ha">
      <input id="lavoro-acqua-hl-tot">
      <table><tbody id="tbody-miscela-lavoro"></tbody></table>
    `;
    scriviMiscelaNelForm({
      prodotti: [{
        prodottoId: 'p1',
        nome: 'Folpan Gold',
        dosePerEttaro: 1.2,
        numeroRegistrazioneLetto: '008601',
        riferimentoRiga: { nomeProdotto: 'FOLPAN 80 WDG', numeroRegistrazione: '008601', colturaScheda: '' }
      }]
    });
    const riga = document.querySelector('#tbody-miscela-lavoro tr[data-extra]');
    expect(document.getElementById('lavoro-miscela-prodotto').value).toBe('');
    expect(document.getElementById('lavoro-miscela-nome').value).toBe('');
    expect(riga.getAttribute('data-prodotto-id')).toBe('p1');
    expect(riga.getAttribute('data-numero-registrazione')).toBe('008601');
    expect(riga.getAttribute('data-nome-scheda')).toBe('FOLPAN 80 WDG');
  });
});

describe('permessi e prodotti usati a modulo spento', () => {
  it('utentePuoSalvareAnagraficaMagazzino solo manager/admin', () => {
    expect(utentePuoSalvareAnagraficaMagazzino(['manager'])).toBe(true);
    expect(utentePuoSalvareAnagraficaMagazzino(['amministratore'])).toBe(true);
    expect(utentePuoSalvareAnagraficaMagazzino(['operaio'])).toBe(false);
    expect(utentePuoSalvareAnagraficaMagazzino([])).toBe(false);
    expect(utentePuoSalvareAnagraficaMagazzino(null)).toBe(false);
  });

  it('legge i ruoli da Tony.context.dashboard.utente_corrente (struttura Gestione lavori)', () => {
    window.Tony = {
      context: {
        dashboard: { utente_corrente: { ruoli: ['manager'] } },
        utente_corrente: { ruoli: ['operaio'] }
      }
    };
    expect(utentePuoSalvareAnagraficaMagazzino()).toBe(true);

    window.Tony = {
      context: {
        dashboard: { utente_corrente: { ruoli: ['caposquadra'] } }
      }
    };
    expect(utentePuoSalvareAnagraficaMagazzino()).toBe(false);

    window.Tony = { context: { dashboard: { utente_corrente: { ruoli: ['sconosciuto'] } } } };
    expect(utentePuoSalvareAnagraficaMagazzino()).toBe(false);

    delete window.Tony;
  });

  it('chiede conferma se si sostituisce un numero già presente sul prodotto', () => {
    expect(deveConfermareSostituzioneNumero('008601', '012940')).toBe(true);
    expect(deveConfermareSostituzioneNumero('008601', '008601')).toBe(false);
    expect(deveConfermareSostituzioneNumero('', '012940')).toBe(false);
    const msg = messaggioConfermaSostituzioneNumero('008601', '012940', 'KARATHANE STAR');
    expect(msg).toContain('008601');
    expect(msg).toContain('012940');
    expect(msg).toContain('KARATHANE STAR');
    expect(msg).toMatch(/sostituirlo/i);
  });

  it('a modulo Trattamenti spento «Prodotti usati» resta solo su tipi con «trattament»', () => {
    document.body.innerHTML = `
      <select id="lavoro-tipo-lavoro">
        <option value="Insetticida" selected>Insetticida</option>
      </select>
      <div id="lavoro-miscela-section" style="display:none"></div>
      <div id="lavoro-prodotti-usati-section" style="display:none">
        <textarea id="lavoro-prodotti-usati"></textarea>
        <small id="lavoro-prodotti-usati-hint"></small>
      </div>
    `;
    const spento = { gatingAttivo: true, tenant: { modules: [], moduleTrials: {} } };
    let esito = aggiornaSezioneMiscelaLavoro(spento);
    expect(esito.prodottiUsatiVisibile).toBe(false);

    document.getElementById('lavoro-tipo-lavoro').innerHTML =
      '<option value="Trattamento Insetticida" selected>Trattamento Insetticida</option>';
    esito = aggiornaSezioneMiscelaLavoro(spento);
    expect(esito.prodottiUsatiVisibile).toBe(true);
    expect(document.getElementById('lavoro-prodotti-usati-section').style.display).toBe('block');
  });
});

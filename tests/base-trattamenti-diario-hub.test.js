/**
 * Base + Trattamenti: miscela nel Diario e stesso Hub per Diario e lavori.
 * @vitest-environment jsdom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../core/services/firebase-service.js', () => ({
  timestampToDate: (v) => v,
  dateToTimestamp: (v) => v,
  getDoc: vi.fn(),
  doc: vi.fn(),
  collection: vi.fn(),
  query: vi.fn(),
  getDocs: vi.fn(),
  orderBy: vi.fn(),
  where: vi.fn(),
  addDoc: vi.fn(),
  updateDoc: vi.fn(),
  deleteField: vi.fn(),
  serverTimestamp: vi.fn(),
  setFirebaseInstances: vi.fn()
}));

import { populateTipoLavoroDropdown } from '../core/js/attivita-controller.js';
import { Attivita } from '../core/models/Attivita.js';
import {
  aggregaRegistroUnico,
  kpiRegistroUnico
} from '../modules/trattamenti/services/registro-unico.js';
import {
  htmlAzioneCompila,
  htmlDettaglioRiga,
  htmlRiga,
  htmlScheda,
  hrefCompilaRiga
} from '../modules/trattamenti/js/hub-trattamenti-page.js';
import { parolaConformita, PAROLA_DA_COMPILARE, PAROLA_SENZA_SCHEDA } from '../shared/js/registro-trattamenti-conformita.js';
import {
  aggiornaSezioneMiscelaLavoro,
  colturaMiscelaDalForm,
  ID_FORM_MISCELA_ATTIVITA,
  scriviMiscelaNelForm,
  usaFormMiscela
} from '../shared/js/registro-trattamenti-lavoro.js';
import { colturaSchedaDaTerreno } from '../core/config/registro-trattamenti-specie.js';

const root = process.cwd();
const acceso = { gatingAttivo: true, tenant: { modules: ['trattamenti'], moduleTrials: {} } };
const spento = { gatingAttivo: true, tenant: { modules: [], moduleTrials: {} } };

function leggi(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

const CATEGORIE = [
  { id: 'cat-tratt', nome: 'Trattamenti', codice: 'trattamenti' },
  { id: 'cat-pota', nome: 'Potatura', codice: 'potatura' }
];
const SOTTO = new Map([
  ['cat-tratt', [{ id: 'sub-mecc', nome: 'Meccanico', codice: 'meccanico', parentId: 'cat-tratt' }]]
]);
const TIPI = [
  { id: 't1', nome: 'Trattamento', categoriaId: 'cat-tratt' },
  { id: 't2', nome: 'Trattamento Manuale', categoriaId: 'cat-tratt' },
  { id: 't3', nome: 'Trattamento Meccanico', categoriaId: 'cat-tratt' },
  { id: 't4', nome: 'Trattamento Anticrittogamico Meccanico', categoriaId: 'cat-tratt' },
  { id: 't4b', nome: 'Trattamento Anticrittogamico Meccanico', categoriaId: 'sub-mecc' },
  { id: 't5', nome: 'Trattamento Insetticida Meccanico', categoriaId: 'sub-mecc' },
  { id: 't6', nome: 'Potatura secca', categoriaId: 'cat-pota' }
];

function formDiario() {
  document.body.innerHTML = `
    <form id="attivita-form">
      <select id="attivita-categoria-principale">
        <option value="">—</option>
        <option value="cat-tratt" selected>Trattamenti</option>
      </select>
      <select id="attivita-sottocategoria">
        <option value="">—</option>
        <option value="sub-mecc" selected>Meccanico</option>
      </select>
      <div id="attivita-tipo-lavoro-gerarchico-group" style="display:none">
        <select id="attivita-tipo-lavoro-gerarchico">
          <option value="">-- Seleziona tipo lavoro --</option>
        </select>
      </div>
      <select id="attivita-terreno">
        <option value="">—</option>
        <option value="t-melo" selected>Melo</option>
      </select>
      <div id="attivita-miscela-section" style="display:none">
        <select id="attivita-miscela-prodotto"><option value="">—</option></select>
        <input id="attivita-miscela-nome">
        <input id="attivita-miscela-dose-ha">
        <select id="attivita-miscela-avversita"><option value="">—</option></select>
        <input id="attivita-acqua-hl-ha">
        <input id="attivita-acqua-hl-tot">
        <table><tbody id="tbody-miscela-attivita"></tbody></table>
      </div>
    </form>
  `;
}

const MISCELA = {
  ettolitriPerEttaro: 4,
  ettolitriTotali: 8,
  prodotti: [{
    nome: 'FOLPAN 80 WDG',
    dosePerEttaro: 1.5,
    unita: 'kg',
    numeroRegistrazioneLetto: '008601',
    riferimentoRiga: { nomeProdotto: 'FOLPAN 80 WDG', numeroRegistrazione: '008601', colturaScheda: 'melo' }
  }]
};

describe('Diario: tipo trattamento', () => {
  beforeEach(() => {
    formDiario();
    window.attivitaState = { terreniList: [{ id: 't-melo', coltura: 'Melo', superficie: 2 }] };
  });

  it('in Trattamenti nasconde i tipi generici e preseleziona l’anticrittogamico meccanico', () => {
    populateTipoLavoroDropdown('cat-tratt', TIPI, SOTTO, null, null, CATEGORIE);
    const sel = document.getElementById('attivita-tipo-lavoro-gerarchico');
    const nomi = Array.from(sel.options).map((o) => o.value).filter(Boolean);
    expect(nomi).toContain('Trattamento Anticrittogamico Meccanico');
    expect(nomi).not.toContain('Trattamento');
    expect(nomi).not.toContain('Trattamento Manuale');
    expect(nomi).not.toContain('Trattamento Meccanico');
    expect(sel.value).toBe('Trattamento Anticrittogamico Meccanico');
  });

  it('in Modifica resta il tipo salvato', () => {
    populateTipoLavoroDropdown(
      'sub-mecc',
      TIPI,
      SOTTO,
      'Trattamento Insetticida Meccanico',
      null,
      CATEGORIE
    );
    expect(document.getElementById('attivita-tipo-lavoro-gerarchico').value)
      .toBe('Trattamento Insetticida Meccanico');
  });

  it('le altre categorie restano invariate', () => {
    populateTipoLavoroDropdown('cat-pota', TIPI, SOTTO, null, null, CATEGORIE);
    const sel = document.getElementById('attivita-tipo-lavoro-gerarchico');
    expect(Array.from(sel.options).map((o) => o.value)).toContain('Potatura secca');
    expect(sel.value).toBe('');
  });
});

describe('Diario: sezione miscela', () => {
  beforeEach(() => {
    formDiario();
    usaFormMiscela(ID_FORM_MISCELA_ATTIVITA);
    document.getElementById('attivita-tipo-lavoro-gerarchico').innerHTML =
      '<option value="Trattamento Anticrittogamico Meccanico" selected>Trattamento Anticrittogamico Meccanico</option>';
  });

  afterEach(() => {
    usaFormMiscela();
  });

  it('si vede solo con modulo Trattamenti, tipo trattamento e senza lavoro collegato', () => {
    const visibile = aggiornaSezioneMiscelaLavoro(acceso);
    expect(visibile.visibile).toBe(true);
    expect(document.getElementById('attivita-miscela-section').style.display).toBe('block');
  });

  it('resta nascosta con modulo spento', () => {
    const esito = aggiornaSezioneMiscelaLavoro(spento);
    expect(esito.visibile).toBe(false);
    expect(document.getElementById('attivita-miscela-section').style.display).toBe('none');
  });

  it('resta nascosta se l’attività è collegata a un lavoro', () => {
    document.getElementById('attivita-form').dataset.lavoroCollegato = 'lav-1';
    const esito = aggiornaSezioneMiscelaLavoro(acceso);
    expect(esito.visibile).toBe(false);
  });
});

describe('coltura precisa del terreno', () => {
  it('usa Melo, Noce e Grano tenero, non la categoria Frutteto', async () => {
    expect(colturaSchedaDaTerreno({ coltura: 'Melo' })).toBe('melo');
    expect(colturaSchedaDaTerreno({ coltura: 'Noce' })).toBe('noce');
    expect(colturaSchedaDaTerreno({ coltura: 'Grano tenero' })).toBeTruthy();
    expect(colturaSchedaDaTerreno({ coltura: 'Trebbiano' })).toBe('vite da vino');
    expect(colturaSchedaDaTerreno({ coltura: 'Frutteto' })).toBeNull();

    formDiario();
    usaFormMiscela(Object.assign({}, ID_FORM_MISCELA_ATTIVITA, {
      risolviColtura: async () => colturaSchedaDaTerreno({ coltura: 'Melo' })
    }));
    expect(await colturaMiscelaDalForm()).toBe('melo');
    usaFormMiscela();
  });
});

describe('miscela salvata sull’attività', () => {
  it('il modello, fromData e update conservano miscelaPrevista', () => {
    const attivita = Attivita.fromData({
      id: 'a1',
      data: '2026-05-02',
      terrenoId: 't1',
      terrenoNome: 'Nord',
      tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
      coltura: 'Melo',
      orarioInizio: '08:00',
      orarioFine: '10:00',
      pauseMinuti: 0,
      miscelaPrevista: MISCELA,
      registroAvvisi: ['ok'],
      conformitaPianificazione: { colore: 'verde', confermatoIl: '2026-05-02T08:00:00.000Z' }
    });
    expect(attivita.miscelaPrevista.prodotti[0].nome).toBe('FOLPAN 80 WDG');
    attivita.update({ miscelaPrevista: { prodotti: [] } });
    expect(attivita.miscelaPrevista.prodotti).toEqual([]);
    expect(attivita.toFirestore().miscelaPrevista).toEqual({ prodotti: [] });
  });

  it('l’elenco del Diario per la Modifica copia miscelaPrevista', () => {
    const src = leggi('core/js/attivita-controller.js');
    expect(src).toContain('miscelaPrevista: data.miscelaPrevista');
    expect(leggi('core/services/attivita-service.js')).toContain('Attivita.fromData');
    expect(leggi('core/js/attivita-events.js')).toContain('miscelaAttivitaPerSalvataggio');
    expect(leggi('core/js/attivita-events.js')).toContain('deleteField()');
  });

  it('riapre la miscela salvata nel form del Diario', () => {
    formDiario();
    usaFormMiscela(ID_FORM_MISCELA_ATTIVITA);
    scriviMiscelaNelForm(MISCELA);
    expect(document.getElementById('attivita-miscela-nome').value).toBe('');
    expect(document.getElementById('attivita-miscela-dose-ha').value).toBe('');
    expect(document.querySelector('#tbody-miscela-attivita tr[data-extra]').getAttribute('data-nome')).toBe('FOLPAN 80 WDG');
    expect(document.querySelector('#tbody-miscela-attivita .miscela-dose-extra').value).toBe('1.5');
    expect(document.getElementById('attivita-acqua-hl-ha').value).toBe('4');
    usaFormMiscela();
  });
});

describe('Hub: stessa miscela da Diario e da lavoro', () => {
  const datiBase = {
    categoriaPerNomeTipo: { 'trattamento anticrittogamico meccanico': 'trattamenti' },
    terreni: [
      { id: 't1', nome: 'Nord', coltura: 'Melo', superficie: 2 },
      { id: 't2', nome: 'Sud', coltura: 'Noce', superficie: 1 }
    ]
  };

  it('con miscela piena Diario e lavoro danno la stessa riga compilata', () => {
    const attivita = {
      id: 'a1',
      tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
      terrenoId: 't1',
      data: '2026-05-02',
      miscelaPrevista: MISCELA
    };
    const lavoro = {
      id: 'l1',
      tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
      terrenoId: 't1',
      dataInizio: '2026-05-02',
      stato: 'completato',
      miscelaPrevista: MISCELA
    };
    const rigaA = aggregaRegistroUnico({ ...datiBase, attivita: [attivita], lavori: [] })[0];
    const rigaL = aggregaRegistroUnico({ ...datiBase, attivita: [], lavori: [lavoro] })[0];
    expect(rigaA.haRecord).toBe(true);
    expect(rigaL.haRecord).toBe(true);
    expect(rigaA.prodotti.map((p) => p.prodotto)).toEqual(rigaL.prodotti.map((p) => p.prodotto));
    expect(rigaA.prodotti[0].dosaggio).toBe(rigaL.prodotti[0].dosaggio);
    expect(rigaA.acquaEttolitriPerEttaro).toBe(4);
    expect(rigaL.acquaEttolitriPerEttaro).toBe(4);
    expect(rigaA.colturaScheda).toBe(rigaL.colturaScheda);
    expect(kpiRegistroUnico([rigaA]).conScheda).toBe(1);
  });

  it('senza miscela resta da compilare', () => {
    const righe = aggregaRegistroUnico({
      ...datiBase,
      attivita: [{ id: 'a2', tipoLavoro: 'Trattamento Anticrittogamico Meccanico', terrenoId: 't1', data: '2026-05-03' }],
      lavori: [{ id: 'l2', tipoLavoro: 'Trattamento Anticrittogamico Meccanico', terrenoId: 't2', dataInizio: '2026-05-03', stato: 'completato' }]
    });
    expect(righe).toHaveLength(2);
    righe.forEach((riga) => {
      expect(riga.prodotti).toEqual([]);
      expect(riga.haRecord).toBe(false);
      expect(parolaConformita(riga.conformita)).toBe(PAROLA_DA_COMPILARE);
      expect(parolaConformita(riga.conformita)).not.toBe(PAROLA_SENZA_SCHEDA);
      expect(htmlRiga(riga)).toContain('Da compilare');
      expect(htmlRiga(riga)).not.toContain('Scheda etichetta non disponibile');
      expect(htmlDettaglioRiga(riga)).toContain('Da compilare');
      expect(htmlDettaglioRiga(riga)).not.toContain('Scheda etichetta non disponibile');
    });
  });

  it('superficie e note del Diario arrivano nel Dettaglio anche senza ettari sull’attività', () => {
    const [riga] = aggregaRegistroUnico({
      ...datiBase,
      attivita: [{
        id: 'a-note',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't1',
        data: '2026-05-04',
        note: 'Passata al mattino <dopo> la rugiada'
      }],
      lavori: []
    });
    expect(riga.superficieTrattata).toBe(2);
    expect(riga.note).toBe('Passata al mattino <dopo> la rugiada');
    const html = htmlDettaglioRiga(riga);
    expect(html).toContain('<dt>Superficie trattata</dt><dd>2 ha</dd>');
    expect(html).toContain('<dt>Note</dt><dd>Passata al mattino &lt;dopo&gt; la rugiada</dd>');
  });

  it('terreno Trebbiano: la riga Hub legge vite da vino', () => {
    const [riga] = aggregaRegistroUnico({
      categoriaPerNomeTipo: { 'trattamento anticrittogamico meccanico': 'trattamenti' },
      terreni: [{ id: 't-collina', nome: 'Collina', coltura: 'Trebbiano', colturaCategoria: 'Vite', superficie: 3 }],
      attivita: [{
        id: 'a-trebb',
        tipoLavoro: 'Trattamento Anticrittogamico Meccanico',
        terrenoId: 't-collina',
        data: '2026-12-24',
        miscelaPrevista: MISCELA
      }],
      lavori: []
    });
    expect(riga.colturaScheda).toBe('vite da vino');
    expect(riga.superficieTrattata).toBe(3);
  });

  it('le righe con record coltura restano sul record', () => {
    const righe = aggregaRegistroUnico({
      categoriaPerNomeTipo: { trattamento: 'trattamenti' },
      terreni: [{ id: 't1', nome: 'Nord' }],
      recordVigneto: [{
        impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1' },
        trattamento: { id: 'tv1', lavoroId: 'lv', data: '2026-05-02', prodotti: [{ prodotto: 'Rame' }] }
      }],
      lavori: [{
        id: 'lv',
        tipoLavoro: 'Trattamento',
        terrenoId: 't1',
        dataInizio: '2026-05-02',
        stato: 'completato',
        miscelaPrevista: MISCELA
      }]
    });
    expect(righe).toHaveLength(1);
    expect(righe[0].fonte).toBe('vigneto');
    expect(righe[0].prodotti[0].prodotto).toBe('Rame');
    expect(righe[0].haRecord).toBe(true);
  });
});

describe('Hub: Compila e Modifica', () => {
  const daCompilareDiario = {
    id: 'attivita:a1',
    fonte: 'attivita',
    attivitaId: 'a1',
    haRecord: false,
    data: '2026-05-02',
    coltura: 'Melo',
    terrenoNome: 'Nord'
  };
  const daCompilareLavoro = {
    id: 'lavoro:l1',
    fonte: 'lavoro',
    lavoroId: 'l1',
    haRecord: false,
    data: '2026-05-02',
    coltura: 'Melo',
    terrenoNome: 'Nord'
  };
  const vigneto = {
    id: 'vigneto:tv1',
    fonte: 'vigneto',
    lavoroId: 'lv',
    recordId: 'tv1',
    impiantoId: 'v1',
    haRecord: true,
    data: '2026-05-02'
  };

  it('Compila porta al Diario o a Gestione lavori, uguale in tabella, scheda e dettaglio', () => {
    expect(hrefCompilaRiga(daCompilareDiario)).toBe('../../../core/attivita-standalone.html?modificaAttivita=a1');
    expect(hrefCompilaRiga(daCompilareLavoro)).toBe('../../../core/admin/gestione-lavori-standalone.html?modificaLavoro=l1');
    expect(htmlRiga(daCompilareDiario)).toContain('Compila');
    expect(htmlScheda(daCompilareDiario)).toContain('?modificaAttivita=a1');
    expect(htmlDettaglioRiga(daCompilareLavoro)).toContain('?modificaLavoro=l1');
    expect(htmlAzioneCompila({ ...daCompilareDiario, haRecord: true })).toContain('Modifica');
    expect(htmlAzioneCompila({ ...daCompilareLavoro, haRecord: true })).toContain('Modifica');
  });

  it('sulle righe delle colture già compilate c’è Modifica, senza Compila', () => {
    expect(hrefCompilaRiga(vigneto)).toContain('modificaTrattamento=tv1');
    expect(hrefCompilaRiga(vigneto)).toContain('vignetoId=v1');
    expect(htmlRiga(vigneto)).toContain('>Modifica<');
    expect(htmlRiga(vigneto)).not.toContain('Compila');
    expect(htmlScheda(vigneto)).toContain('>Modifica<');
    expect(htmlDettaglioRiga(vigneto)).toContain('modificaTrattamento=tv1');
    expect(hrefCompilaRiga({ ...vigneto, recordId: '' })).toBe('');
    expect(htmlRiga({ ...vigneto, recordId: '', impiantoId: '' })).not.toContain('>Modifica<');
  });
});

describe('indirizzi di modifica', () => {
  it('il Diario apre modificaAttivita e Gestione lavori apre modificaLavoro senza cambiare lavoroId', () => {
    const diario = leggi('core/attivita-standalone.html');
    expect(diario).toContain("urlParams.get('modificaAttivita')");
    expect(diario).toContain('openAttivitaModal(modificaAttivitaId)');
    expect(diario).toContain('styles/manodopera-semaforo.css');
    expect(diario).toContain('id="attivita-semaforo-banner"');
    expect(diario).toContain('id="attivita-miscela-section"');
    const cssSemaforo = leggi('core/styles/manodopera-semaforo.css');
    expect(cssSemaforo).toContain('#attivita-semaforo-banner');
    expect(cssSemaforo).toContain('#lavoro-semaforo-banner');
    expect(cssSemaforo).toContain('#attivita-miscela-section');
    expect(cssSemaforo).toContain('#lavoro-miscela-section');
    const lavori = leggi('core/admin/gestione-lavori-standalone.html');
    expect(lavori).toContain("urlParams.get('modificaLavoro')");
    expect(lavori).toContain('openModificaModalWrapper(modificaLavoroFromUrl)');
    expect(lavori).toContain("urlParams.get('lavoroId')");
    expect(lavori).toContain('openDettaglioModalWrapper(lavoroIdFromUrl)');
    expect(leggi('modules/trattamenti/views/trattamenti-hub-standalone.html'))
      .toContain('Compilati: hanno i prodotti registrati. Da compilare: manca ancora la miscela.');
  });
});

/**
 * Hub del registro unico trattamenti.
 * Con interruttore spento mostra solo il messaggio e non carica dati.
 * @module modules/trattamenti/js/hub-trattamenti-page
 */

import { mostraModuloDisattivo } from '../../../core/js/module-page-guard.js';
import { bindReportPeriodo } from '../../report/js/report-periodo-binder.js';
import { periodoBounds } from '../../report/js/report-periodo.js';
import { caricaPacchettoPerRighe, htmlCellaAvvisi, legamiScheda, PAROLA_DA_COMPILARE } from '../../../shared/js/registro-trattamenti-conformita.js';
import { dosePerEttaroConUnita, numeroItaliano, quantitaConUnita } from '../../../shared/js/registro-trattamenti.js';
import { hasModuleAccessFromTenant, resolveEffectiveModules } from '../../../core/utils/module-access-resolver.js';
import {
  campiFase3TrattamentiVisibili,
  esitoHubTrattamenti,
  exportRegistroUeVisibile,
  schedeEtichettaVisibili,
  TESTO_HUB_TRATTAMENTI_NON_DISPONIBILE,
  TESTO_HUB_TRATTAMENTI_RISERVATO
} from '../../../shared/js/modulo-trattamenti-gate.js';
import {
  etichettaOperatoreLista,
  risolviNomeUtente,
  risolviNomiOperatoriExport
} from '../../../shared/js/registro-operatore.js';
import {
  filtraRegistroUnico,
  kpiRegistroUnico,
  opzioniFiltroRegistro,
  ricalcolaConformitaRegistro
} from '../services/registro-unico.js';
import { leggiRegistroUnico } from '../services/registro-unico-lettura.js';
import { formatIsoDateToItalianShort } from '../../../core/js/date-format-it.js';

const PAGE_ID = 'trattamenti';
const PAGE_TYPE = 'trattamenti_hub';

const ETICHETTE_FONTE = {
  vigneto: 'Vigneto',
  frutteto: 'Frutteto',
  seminativo: 'Seminativo',
  orticole: 'Orticole',
  lavoro: 'Gestione lavori',
  attivita: 'Diario attività'
};

const ETICHETTE_FASE3 = [
  ['patentinoOperatore', 'Patentino operatore'],
  ['numeroPatentino', 'Patentino in anagrafica'],
  ['oraTrattamento', 'Ora'],
  ['parcella', 'Parcella / appezzamento'],
  ['codiceColturaEppo', 'Codice coltura EPPO'],
  ['stadioFenologicoBbch', 'Stadio BBCH'],
  ['dataControlloFunzionale', 'Controllo funzionale macchina']
];

let tutteLeRighe = [];
let binder = null;
let moduloExport = null;
let vistaSoloConcimazioni = false;
let moduliHubCorrenti = null;

const MODULO_PER_FONTE = {
  vigneto: 'vigneto',
  frutteto: 'frutteto',
  seminativo: 'seminativo',
  orticole: 'orticole',
  lavoro: 'manodopera'
};

const NOME_FONTE = {
  vigneto: 'Vigneto',
  frutteto: 'Frutteto',
  seminativo: 'Seminativo',
  orticole: 'Orticole',
  lavoro: 'Manodopera'
};

function moduliPerLink(moduliAttivi) {
  if (Array.isArray(moduliAttivi)) return moduliAttivi;
  if (Array.isArray(moduliHubCorrenti)) return moduliHubCorrenti;
  return null;
}

function moduloFonteSpento(riga, moduliAttivi) {
  const moduli = moduliPerLink(moduliAttivi);
  if (!moduli || !riga) return false;
  const modulo = MODULO_PER_FONTE[riga.fonte];
  if (!modulo) return false;
  return !moduli.some((m) => String(m || '').toLowerCase() === modulo);
}

function messaggioModuloFonteSpento(riga) {
  const nome = NOME_FONTE[riga && riga.fonte] || 'modulo';
  const cosa = riga && riga.fonte === 'lavoro' ? 'lavoro' : 'trattamento';
  return 'Questo ' + cosa + ' è stato registrato in ' + nome + ', che non è attivo. Puoi consultarlo qui; per modificarlo riattiva ' + nome + ' da Abbonamento.';
}

/**
 * In modalità solo concimazioni restano solo quelle righe, anche se il menu Tipo è aggirato.
 * @param {object[]} righe
 * @param {boolean} soloConcimazioni
 * @returns {object[]}
 */
export function righeDisponibiliHub(righe, soloConcimazioni) {
  const lista = Array.isArray(righe) ? righe.filter(Boolean) : [];
  if (!soloConcimazioni) return lista;
  return lista.filter((riga) => String(riga.tipoRiga || '').trim() === 'concimazione');
}

/** Imposta la vista hub (test e avvio pagina). */
export function impostaVistaSoloConcimazioni(valore) {
  vistaSoloConcimazioni = valore === true;
}

/**
 * Attesa della lettura del registro: si risolve sempre, con l'esito (`true` se letto).
 * @returns {{ promessa: Promise<boolean>, risolvi: (letto: boolean) => void }}
 */
function creaAttesaRegistro() {
  let risolvi = () => {};
  const promessa = new Promise((resolve) => { risolvi = resolve; });
  return { promessa, risolvi };
}

let registroPronto = creaAttesaRegistro();

/** Per gli export: aspetta il registro; se la lettura è fallita, errore (niente quaderno vuoto). */
export async function attendiRegistro() {
  const letto = await registroPronto.promessa;
  if (!letto) throw new Error('Registro non disponibile');
}

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isoGiorno(data) {
  if (!(data instanceof Date) || Number.isNaN(data.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}`;
}

function etichettaFonte(fonte) {
  return ETICHETTE_FONTE[fonte] || fonte || '';
}

function testoOTrattino(value) {
  const pulito = String(value || '').trim();
  return pulito || '—';
}

function dataVisibile(value) {
  const iso = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(iso)) {
    const it = formatIsoDateToItalianShort(iso.slice(0, 10));
    if (it) return it;
  }
  return testoOTrattino(value);
}

/**
 * Risolve gli uid in nome (stessa logica export). Mai uid in tabella: senza nome → «—».
 * @param {object[]} righe
 * @returns {Promise<object[]>}
 */
export async function risolviOperatoriHub(righe) {
  const lista = Array.isArray(righe) ? righe : [];
  const grezzi = lista.map((riga) => (riga && riga.operatore) || '');
  const nomi = await risolviNomiOperatoriExport(grezzi, risolviNomeUtente);
  return lista.map((riga) => {
    if (!riga) return riga;
    const etichetta = etichettaOperatoreLista(riga.operatore, nomi);
    return Object.assign({}, riga, {
      operatore: etichetta === '—' ? '' : etichetta
    });
  });
}

/**
 * Dettaglio riga. I campi Fase 3 compaiono solo se il valore c'è.
 * @param {object} riga
 * @returns {string}
 */
export function htmlDettaglioRiga(riga) {
  if (!riga) return '';
  const fase3 = vistaSoloConcimazioni ? {} : (riga.fase3 || {});
  const campi = ETICHETTE_FASE3
    .filter(([chiave]) => String(fase3[chiave] || '').trim())
    .map(([chiave, etichetta]) => '<dt>' + esc(etichetta) + '</dt><dd>' + esc(fase3[chiave]) + '</dd>')
    .join('');
  const cella = vistaSoloConcimazioni ? null : htmlCellaConformitaRiga(riga);
  const nomeLavoro = String(riga.lavoroNome || '').trim();
  const collegamento = riga.lavoroId
    ? '<p>Collegato al lavoro: ' + esc(nomeLavoro || riga.tipoLavoro || 'un lavoro') + '</p>'
    : (riga.attivitaId
      ? '<p>Collegato a un\'attività del Diario attività</p>'
      : '<p>Nessun lavoro collegato.</p>');
  const titolo = [String(riga.coltura || '').trim(), nomeLavoro].filter(Boolean).join(' · ') || testoOTrattino(riga.coltura);
  const prodotti = (riga.prodotti || []).map(htmlProdottoDettaglio).filter(Boolean);
  const fatti = [];
  const acquaHa = numeroItaliano(riga.acquaEttolitriPerEttaro);
  const acquaTot = numeroItaliano(riga.acquaEttolitriTotali);
  const superficie = numeroItaliano(riga.superficieTrattata);
  if (acquaHa) fatti.push('<dt>Acqua per ettaro</dt><dd>' + esc(acquaHa) + ' hl/ha</dd>');
  if (acquaTot) fatti.push('<dt>Acqua totale</dt><dd>' + esc(acquaTot) + ' hl</dd>');
  if (superficie) fatti.push('<dt>Superficie trattata</dt><dd>' + esc(superficie) + ' ha</dd>');
  if (!vistaSoloConcimazioni && riga.giorniCarenza != null && riga.giorniCarenza !== '') {
    const giorni = numeroItaliano(riga.giorniCarenza, 0);
    if (giorni) {
      const fino = riga.fineCarenza ? dataVisibile(riga.fineCarenza) : '';
      fatti.push('<dt>Carenza</dt><dd>' + esc(giorni) + ' giorni' + (fino ? ' · fino al ' + esc(fino) : '') + '</dd>');
    }
  }
  const note = String(riga.note || '').trim();
  if (note) fatti.push('<dt>Note</dt><dd>' + esc(note) + '</dd>');
  return '<h3>' + esc(titolo) + '</h3>'
    + (vistaSoloConcimazioni ? '' : ('<p>' + (cella && cella.html ? cella.html : '') + '</p>'))
    + '<dl class="registro-dettaglio-fatti">'
    + '<dt>Data</dt><dd>' + esc(dataVisibile(riga.data)) + '</dd>'
    + '<dt>Registrato in</dt><dd>' + esc(etichettaFonte(riga.fonte)) + (riga.haRecord ? '' : ' · da compilare') + '</dd>'
    + '<dt>Terreno</dt><dd>' + esc(testoOTrattino(riga.terrenoNome)) + '</dd>'
    + '<dt>Operatore</dt><dd>' + esc(testoOTrattino(riga.operatore)) + '</dd>'
    + '<dt>Macchina</dt><dd>' + esc(testoOTrattino(riga.macchinaNome)) + '</dd>'
    + fatti.join('')
    + '</dl>'
    + collegamento
    + (prodotti.length ? '<p>Prodotti:</p><ul>' + prodotti.join('') + '</ul>' : '')
    + (campi ? '<h4>Dati di registro</h4><dl class="registro-dettaglio-fase3">' + campi + '</dl>' : '')
    + htmlAzioneCompila(riga);
}

function htmlProdottoDettaglio(prodotto) {
  if (!prodotto) return '';
  const nome = String(prodotto.prodotto || prodotto.nome || '').trim();
  if (!nome) return '';
  const unita = prodotto.unitaDosaggio || prodotto.unita || '';
  const doseVal = prodotto.dosaggio != null ? prodotto.dosaggio : prodotto.dosePerEttaro;
  const pezzi = [esc(nome)];
  const dose = dosePerEttaroConUnita(doseVal, unita);
  if (dose) pezzi.push('dose ' + esc(dose));
  const qta = quantitaConUnita(prodotto.quantita, unita);
  if (qta) pezzi.push('quantità ' + esc(qta));
  return '<li>' + pezzi.join(' · ') + '</li>';
}

/** Una sola lettura delle schede per tutti i numeri del registro, poi conformità con gli stessi legami del Registro. */
async function conformitaConSchede(righe) {
  const prodotti = [];
  (righe || []).forEach((riga) => {
    (riga && Array.isArray(riga.prodotti) ? riga.prodotti : []).forEach((prodotto) => {
      if (prodotto) prodotti.push(prodotto);
    });
  });
  if (!prodotti.length) return righe;
  const anagraficaDi = (prodotto) => prodotto;
  const pacchetto = await caricaPacchettoPerRighe(prodotti, anagraficaDi);
  return ricalcolaConformitaRegistro(righe, legamiScheda(pacchetto, anagraficaDi));
}

function htmlNomeLavoroSotto(riga) {
  const nome = String((riga && riga.lavoroNome) || '').trim();
  return nome ? '<div class="registro-lavoro-nome" style="font-size:12px;color:#666;margin-top:2px;">' + esc(nome) + '</div>' : '';
}

const PAGINE_MODIFICA_COLTURA = {
  vigneto: { href: '../../vigneto/views/trattamenti-standalone.html', impiantoParam: 'vignetoId' },
  frutteto: { href: '../../frutteto/views/trattamenti-standalone.html', impiantoParam: 'fruttetoId' },
  seminativo: { href: '../../seminativo/views/trattamenti-standalone.html' },
  orticole: { href: '../../orticole/views/trattamenti-standalone.html' }
};

function hrefModificaColtura(riga) {
  const pagina = riga && PAGINE_MODIFICA_COLTURA[riga.fonte];
  const recordId = String((riga && riga.recordId) || '').trim();
  if (!pagina || !recordId) return '';
  const params = new URLSearchParams();
  params.set('modificaTrattamento', recordId);
  if (pagina.impiantoParam) {
    const impiantoId = String((riga && riga.impiantoId) || '').trim();
    if (!impiantoId) return '';
    params.set(pagina.impiantoParam, impiantoId);
    const anno = String((riga && riga.data) || '').slice(0, 4);
    if (/^\d{4}$/.test(anno)) params.set('anno', anno);
  }
  return pagina.href + '?' + params.toString();
}

export function hrefCompilaRiga(riga, moduliAttivi) {
  if (!riga) return '';
  if (moduloFonteSpento(riga, moduliAttivi)) return '';
  if (riga.fonte === 'attivita' && riga.attivitaId) {
    return '../../../core/attivita-standalone.html?modificaAttivita=' + encodeURIComponent(riga.attivitaId);
  }
  if (riga.fonte === 'lavoro' && riga.lavoroId) {
    return '../../../core/admin/gestione-lavori-standalone.html?modificaLavoro=' + encodeURIComponent(riga.lavoroId);
  }
  if (vistaSoloConcimazioni) return '';
  return hrefModificaColtura(riga);
}

export function htmlAzioneCompila(riga, moduliAttivi) {
  if (moduloFonteSpento(riga, moduliAttivi)) {
    return '<p class="registro-modulo-spento">' + esc(messaggioModuloFonteSpento(riga)) + '</p>';
  }
  const href = hrefCompilaRiga(riga, moduliAttivi);
  if (!href) return '';
  const testo = riga.haRecord ? 'Modifica' : 'Compila';
  return '<a class="btn btn-secondary" href="' + esc(href) + '">' + testo + '</a>';
}

function htmlAzioniRiga(riga) {
  return '<button type="button" class="btn btn-secondary" data-riga-id="' + esc(riga.id) + '">Dettaglio</button>'
    + htmlAzioneCompila(riga);
}

function rigaHubDaCompilare(riga) {
  if (!riga) return false;
  if (riga.fonte !== 'attivita' && riga.fonte !== 'lavoro') return false;
  if (riga.haRecord === true) return false;
  const prodotti = Array.isArray(riga.prodotti) ? riga.prodotti.filter(Boolean) : [];
  return prodotti.length === 0;
}

function htmlCellaConformitaRiga(riga) {
  if (rigaHubDaCompilare(riga)) {
    return htmlCellaAvvisi({
      colore: 'grigio',
      motivi: [{ codice: 'da_compilare', colore: 'grigio', testo: PAROLA_DA_COMPILARE }]
    });
  }
  return htmlCellaAvvisi(riga && riga.conformita);
}

export function htmlRiga(riga) {
  const cella = vistaSoloConcimazioni ? null : htmlCellaConformitaRiga(riga);
  const classe = cella && cella.rowClass ? ' class="' + esc(cella.rowClass) + '"' : '';
  return '<tr' + classe + '>'
    + '<td>' + esc(dataVisibile(riga.data)) + '</td>'
    + '<td>' + esc(testoOTrattino(riga.coltura)) + '</td>'
    + '<td>' + esc(testoOTrattino(riga.terrenoNome)) + htmlNomeLavoroSotto(riga) + '</td>'
    + '<td>' + esc(testoOTrattino(riga.operatore)) + '</td>'
    + '<td>' + esc(testoOTrattino(riga.macchinaNome)) + '</td>'
    + '<td>' + esc(riga.tipoRiga === 'concimazione' ? 'Concimazione' : 'Trattamento') + '</td>'
    + '<td>' + esc(etichettaFonte(riga.fonte)) + '</td>'
    + (vistaSoloConcimazioni ? '' : ('<td>' + (cella && cella.html ? cella.html : '') + '</td>'))
    + '<td>' + htmlAzioniRiga(riga) + '</td>'
    + '</tr>';
}

export function htmlScheda(riga) {
  const cella = vistaSoloConcimazioni ? null : htmlCellaConformitaRiga(riga);
  return '<article class="registro-scheda">'
    + '<header><strong>' + esc(dataVisibile(riga.data)) + '</strong> · ' + esc(testoOTrattino(riga.coltura)) + '</header>'
    + '<p>' + esc(testoOTrattino(riga.terrenoNome)) + htmlNomeLavoroSotto(riga) + '</p>'
    + '<p>' + esc(riga.tipoRiga === 'concimazione' ? 'Concimazione' : 'Trattamento') + ' · ' + esc(etichettaFonte(riga.fonte)) + (riga.operatore ? ' · ' + esc(riga.operatore) : '') + '</p>'
    + (vistaSoloConcimazioni ? '' : ('<p>' + (cella && cella.html ? cella.html : '') + '</p>'))
    + htmlAzioniRiga(riga)
    + '</article>';
}

function pubblicaTabella(righe, summary) {
  const items = (righe || []).map((riga) => ({
    fonte: riga.fonte,
    coltura: riga.coltura,
    terreno: riga.terrenoNome,
    data: riga.data,
    operatore: riga.operatore || '',
    macchina: riga.macchinaNome || '',
    lavoroId: riga.lavoroId || '',
    haRecord: riga.haRecord === true
  }));
  window.currentTableData = {
    pageType: PAGE_TYPE,
    summary: summary,
    items
  };
  const page = (window.Tony && window.Tony.context && window.Tony.context.page) || {};
  if (window.Tony && typeof window.Tony.setContext === 'function') {
    window.Tony.setContext('page', Object.assign({}, page, {
      tableDataSummary: window.currentTableData.summary,
      currentTableData: window.currentTableData
    }));
  }
  window.dispatchEvent(new CustomEvent('table-data-ready', {
    detail: { currentTableData: window.currentTableData }
  }));
}

function periodoAttivo() {
  if (!binder) return { dal: '', al: '' };
  const bounds = periodoBounds(PAGE_ID, binder.readStato());
  return { dal: isoGiorno(bounds.start), al: isoGiorno(bounds.end) };
}

function righeNelPeriodo() {
  const periodo = periodoAttivo();
  return filtraRegistroUnico(tutteLeRighe, periodo);
}

function valoreSelect(id) {
  const el = document.getElementById(id);
  return el ? el.value : '';
}

function righeMostrate() {
  return filtraRegistroUnico(righeNelPeriodo(), {
    coltura: valoreSelect('filtro-coltura'),
    terrenoId: valoreSelect('filtro-terreno'),
    tipoRiga: vistaSoloConcimazioni ? 'concimazioni' : valoreSelect('filtro-tipo')
  });
}

function riempiSelect(id, html, valorePrecedente) {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = html;
  if (valorePrecedente && Array.from(el.options).some((opt) => opt.value === valorePrecedente)) {
    el.value = valorePrecedente;
  }
}

function aggiornaFiltri() {
  const base = righeNelPeriodo();
  const opzioni = opzioniFiltroRegistro(base);
  const colturaHtml = '<option value="">Tutte le colture</option>'
    + opzioni.colture.map((nome) => '<option value="' + esc(nome) + '">' + esc(nome) + '</option>').join('')
    + (opzioni.haSenzaColtura ? '<option value="__nessuna__">Senza coltura</option>' : '');
  const terrenoHtml = '<option value="">Tutti i terreni</option>'
    + opzioni.terreni.map((terreno) => '<option value="' + esc(terreno.id) + '">' + esc(terreno.nome) + '</option>').join('');
  riempiSelect('filtro-coltura', colturaHtml, valoreSelect('filtro-coltura'));
  riempiSelect('filtro-terreno', terrenoHtml, valoreSelect('filtro-terreno'));
}

function disegna() {
  const righe = righeMostrate();
  const kpi = kpiRegistroUnico(righe);
  const set = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(value);
  };
  set('kpi-totale', kpi.totale);
  set('kpi-scheda', kpi.conScheda);
  set('kpi-senza', kpi.senzaScheda);
  set('kpi-colture', kpi.colture);

  const corpo = document.getElementById('registro-corpo');
  const schede = document.getElementById('registro-schede');
  const vuoto = document.getElementById('registro-vuoto');
  if (corpo) corpo.innerHTML = righe.map(htmlRiga).join('');
  if (schede) schede.innerHTML = righe.map(htmlScheda).join('');
  if (vuoto) vuoto.hidden = righe.length > 0;
  pubblicaTabella(
    righe,
    righe.length
      ? (righe.length + (vistaSoloConcimazioni ? ' concimazioni nel registro' : ' trattamenti nel registro'))
      : (vistaSoloConcimazioni ? 'Nessuna concimazione nel periodo' : 'Nessun trattamento nel periodo')
  );
}

function apriDettaglio(riga) {
  const corpo = document.getElementById('registro-dettaglio-corpo');
  const dialog = document.getElementById('registro-dettaglio');
  if (corpo) corpo.innerHTML = htmlDettaglioRiga(riga);
  if (!dialog) return;
  if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
  else dialog.hidden = false;
}

function chiudiDettaglio() {
  const dialog = document.getElementById('registro-dettaglio');
  if (!dialog) return;
  if (typeof dialog.close === 'function' && dialog.open) dialog.close();
  else dialog.hidden = true;
}

function testoFiltro(id) {
  const el = document.getElementById(id);
  if (!el || !el.value) return '';
  const opt = el.options && el.selectedIndex >= 0 ? el.options[el.selectedIndex] : null;
  return opt ? String(opt.textContent || '').trim() : '';
}

function metaExportHub(tenant) {
  const periodo = document.getElementById('period-label');
  const parti = [];
  const coltura = testoFiltro('filtro-coltura');
  const terreno = testoFiltro('filtro-terreno');
  if (coltura) parti.push('Coltura: ' + coltura);
  if (terreno) parti.push('Terreno: ' + terreno);
  return {
    tenant,
    periodo: periodo ? String(periodo.textContent || '').trim() : '',
    filtri: parti.join('; ')
  };
}

function metaQuadernoHub(tenant) {
  const etichetta = document.getElementById('period-label');
  const periodo = periodoAttivo();
  return {
    tenant,
    periodo: {
      inizio: periodo.dal,
      fine: periodo.al,
      etichetta: etichetta ? String(etichetta.textContent || '').trim() : ''
    }
  };
}

async function collegaExportSeVisibile(tenant) {
  if (!exportRegistroUeVisibile(tenant)) return;
  moduloExport = await import('./registro-export-file.js');
  const { collegaExportRegistro, collegaExportQuadernoCompleto, impostaAttesaPulsantiExport } = moduloExport;
  // Prima di renderli visibili: mai cliccabili con i contatori ancora a «—».
  impostaAttesaPulsantiExport(document, true);
  await collegaExportRegistro(document, {
    leggiRighe: () => righeMostrate(),
    leggiMeta: () => metaExportHub(tenant)
  });
  await collegaExportQuadernoCompleto(document, {
    leggiRighe: () => righeNelPeriodo(),
    leggiMeta: () => metaQuadernoHub(tenant),
    attendiDati: attendiRegistro,
    fase3Visibile: campiFase3TrattamentiVisibili(tenant),
    magazzinoAttivo: hasModuleAccessFromTenant(tenant, 'magazzino')
  });
}

function fineAttesaExport() {
  if (moduloExport) moduloExport.impostaAttesaPulsantiExport(document, false);
}

async function collegaSchedeSeVisibili(tenant) {
  if (!schedeEtichettaVisibili(tenant)) return;
  try {
    const { montaSchedeEtichetta } = await import('./schede-etichetta-pagina.js');
    await montaSchedeEtichetta(document, { tenant });
  } catch (err) {
    console.error('[trattamenti-hub] schede etichetta', err);
  }
}

function collegaDettaglio() {
  const root = document.getElementById('hub-app');
  if (!root || root.dataset.dettaglioCollegato === '1') return;
  root.dataset.dettaglioCollegato = '1';
  root.addEventListener('click', (ev) => {
    const bottone = ev.target && ev.target.closest ? ev.target.closest('[data-riga-id]') : null;
    if (!bottone) return;
    const id = bottone.getAttribute('data-riga-id');
    const riga = tutteLeRighe.find((item) => item.id === id);
    if (riga) apriDettaglio(riga);
  });
  const chiudi = document.getElementById('registro-dettaglio-chiudi');
  if (chiudi) chiudi.addEventListener('click', chiudiDettaglio);
}

function mostraRegistro() {
  const stato = document.getElementById('hub-stato');
  const app = document.getElementById('hub-app');
  if (stato) stato.hidden = true;
  if (app) app.hidden = false;
}

function mostraNonDisponibile(messaggio) {
  const stato = document.getElementById('hub-stato');
  const app = document.getElementById('hub-app');
  if (app) app.hidden = true;
  if (stato) {
    stato.hidden = false;
    stato.textContent = messaggio || TESTO_HUB_TRATTAMENTI_NON_DISPONIBILE;
  }
}

function mostraRiservato() {
  mostraNonDisponibile(TESTO_HUB_TRATTAMENTI_RISERVATO);
}

function nascondiFunzioniModuloTrattamenti() {
  const exportBox = document.querySelector('.hub-export');
  if (exportBox) exportBox.hidden = true;
  ['btn-export-registro-ue-excel', 'btn-export-registro-ue-pdf', 'btn-export-quaderno-excel', 'btn-export-quaderno-pdf'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = true;
    el.style.display = 'none';
  });
  const kpiHelp = document.querySelector('.hub-kpi-help');
  if (kpiHelp) kpiHelp.hidden = true;
  const tabella = document.querySelector('.registro-tabella');
  if (tabella) {
    tabella.querySelectorAll('th').forEach((th) => {
      if (String(th.textContent || '').trim() === 'Conformità') th.hidden = true;
    });
  }
  const schede = document.getElementById('schede-etichetta');
  if (schede) schede.hidden = true;
}

function applicaVistaSoloConcimazioni() {
  impostaVistaSoloConcimazioni(true);
  const filtroTipo = document.getElementById('filtro-tipo');
  if (filtroTipo) {
    filtroTipo.value = 'concimazioni';
    filtroTipo.disabled = true;
  }
  const titolo = document.querySelector('.header h1');
  if (titolo) titolo.textContent = 'Registro concimazioni';
  const sottotitolo = document.querySelector('.header p');
  if (sottotitolo) sottotitolo.textContent = 'Elenco delle concimazioni aziendali.';
  const vuoto = document.getElementById('registro-vuoto');
  if (vuoto) vuoto.textContent = 'Nessuna concimazione nel periodo selezionato.';
  nascondiFunzioniModuloTrattamenti();
}

/**
 * Avvio pagina. L'interruttore spento esce prima di qualsiasi lettura del registro.
 */
export async function avviaHubTrattamenti() {
  const stato = document.getElementById('hub-stato');
  try {
    await window.GFVStandaloneReady;
  } catch (err) {
    console.error('[trattamenti-hub] bootstrap', err);
    if (stato) stato.textContent = 'Accesso non disponibile.';
    return;
  }

  if (esitoHubTrattamenti(null) === 'spento') {
    mostraNonDisponibile();
    return;
  }

  const { getAuthInstance, onAuthStateChanged } = await import('../../../core/services/firebase-service.js');
  const {
    getCurrentTenant,
    getCurrentTenantId,
    getUserRolesForTenant,
    initializeTenantService
  } = await import('../../../core/services/tenant-service.js');
  const { resolveAuthUser, loginPageUrl } = await import('../../../core/js/simulator-standalone-page.js');
  const { resolvePath } = await import('../../../core/js/gfv-path.js');

  const auth = getAuthInstance();
  initializeTenantService();

  onAuthStateChanged(auth, async (user) => {
    if (!user) user = await resolveAuthUser(auth);
    if (!user) {
      window.location.href = await loginPageUrl(resolvePath('../../../core/auth/login-standalone.html'));
      return;
    }
    const tenant = await getCurrentTenant().catch(() => null);
    moduliHubCorrenti = resolveEffectiveModules(tenant);
    let tenantId = '';
    try {
      tenantId = getCurrentTenantId() || '';
    } catch (_) {
      tenantId = '';
    }
    const ruoli = tenantId ? await getUserRolesForTenant(tenantId, user.uid).catch(() => []) : [];
    const esito = esitoHubTrattamenti(tenant, new Date(), { ruoli });
    if (esito === 'spento') {
      mostraNonDisponibile();
      return;
    }
    if (esito === 'riservato') {
      mostraRiservato();
      return;
    }
    const soloConcimazioni = esito === 'senza-modulo';
    if (esito !== 'visibile' && !soloConcimazioni) {
      mostraModuloDisattivo('trattamenti');
      return;
    }
    impostaVistaSoloConcimazioni(soloConcimazioni);
    if (soloConcimazioni) applicaVistaSoloConcimazioni();

    const nome = document.getElementById('user-name');
    if (nome) nome.textContent = user.email || user.uid;
    mostraRegistro();
    pubblicaTabella([], 'Caricamento dati in corso...');
    registroPronto = creaAttesaRegistro();
    collegaDettaglio();
    const lettura = leggiRegistroUnico();
    lettura.catch(() => {});
    const montaggi = soloConcimazioni
      ? Promise.resolve()
      : Promise.all([
        collegaExportSeVisibile(tenant),
        collegaSchedeSeVisibili(tenant)
      ]).catch((err) => console.error('[trattamenti-hub] export e schede', err));

    if (!binder) {
      binder = bindReportPeriodo({
        pageId: PAGE_ID,
        els: {
          selMode: document.getElementById('filter-modo-periodo'),
          selYear: document.getElementById('filter-anno'),
          groupYear: document.getElementById('group-year'),
          groupFrom: document.getElementById('group-from'),
          groupTo: document.getElementById('group-to'),
          dateFrom: document.getElementById('date-from'),
          dateTo: document.getElementById('date-to'),
          periodLabel: document.getElementById('period-label')
        },
        getAuthIds: () => ({ tenantId, uid: user.uid }),
        onPeriodChange: () => {
          aggiornaFiltri();
          disegna();
        }
      });
      ['filtro-coltura', 'filtro-terreno', 'filtro-tipo'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('change', disegna);
      });
    }

    let letto = false;
    try {
      const [righeLette] = await Promise.all([
        lettura.then((righe) => risolviOperatoriHub(righe)),
        montaggi
      ]);
      tutteLeRighe = righeDisponibiliHub(righeLette, soloConcimazioni);
      if (!soloConcimazioni) {
        try {
          tutteLeRighe = await conformitaConSchede(tutteLeRighe);
        } catch (errSchede) {
          console.error('[trattamenti-hub] schede etichetta del registro', errSchede);
        }
      }
      letto = true;
    } catch (err) {
      console.error('[trattamenti-hub] lettura registro', err);
      tutteLeRighe = [];
      if (stato) {
        stato.hidden = false;
        stato.textContent = 'Il registro non è disponibile in questo momento.';
      }
    }
    aggiornaFiltri();
    disegna();
    registroPronto.risolvi(letto);
    fineAttesaExport();
  });
}

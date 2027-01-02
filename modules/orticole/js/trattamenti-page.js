/**
 * Pagina Trattamenti: lavori e diario di categoria Trattamenti, dati prodotto sulla campagna.
 * @module modules/orticole/js/trattamenti-page
 */

import { resolvePath } from '../../../core/js/gfv-path.js';
import { formatDateLikeToItalianLongLocal } from '../../../core/js/date-format-it.js';
import { formatEuroIt, formatHaIt } from '../../../shared/js/formato-quantita.js';
import { resolveEffectiveModules } from '../../../core/utils/module-access-resolver.js';
import { resolveAuthUser, loginPageUrl } from '../../../core/js/simulator-standalone-page.js';
import { publishOrticoleTableData } from './orticole-page-context.js';
import {
  deleteTrattamentoOrticole,
  listRigheTrattamento,
  saveTrattamentoOrticole
} from '../services/trattamenti-service.js';
import { avvisoDosaggioProdotti } from '../models/OrticolaTrattamento.js';
import { applyDiarioVsLavoroCta } from '../../../core/config/manodopera-diario-gate.js';
import { etichettaTerrenoStorico } from '../../../shared/js/terreno-archivio.js';
import { apriConAvviso, bindAzioniLista, mostraArchiviatiSelezionato, terreniPerFiltro } from '../../../shared/js/filtri-storico.js';
import {
  eseguiAperturaModificaDaUrl,
  leggiIdModificaTrattamento,
  pulisciParametriModificaTrattamento,
  rigaPerTrattamentoId
} from '../../../shared/js/trattamenti-modifica-url.js';
import { htmlAzioniRegistro, isRegistroSolaLettura } from '../../../shared/js/storico-sola-lettura.js';
import {
  applicaColonneStoricoBase,
  applicaSottotitoloPaginaTrattamenti,
  campiFase3TrattamentiVisibiliAsync,
  esitoExportTrattamentiAsync,
  isModuloTrattamentiAttivoAsync,
  nascondiExportRegistro,
  registroFitosanitarioRidotto,
  TESTO_STORICO_BASE_VUOTO
} from '../../../shared/js/modulo-trattamenti-gate.js';
import {
  campiFase3DaInviare,
  collegaPatentinoOperatore,
  preparaCampiFase3NelForm
} from '../../../shared/js/trattamenti-campi-fase3.js';
import { etichettaCicloDaRiga, opzioniFiltroCicliCampagna } from '../models/OrticolaCampagna.js';
import { leggiCampagnaIdDalForm, syncCicloCampagnaForm } from './ciclo-campagna-form.js';
import { aliasColturaScheda, colturaSchedaRegistro } from '../../../core/config/registro-trattamenti-specie.js';
import {
  aziendaDaTenant,
  registroToCsv,
  registroToXml,
  righeExportRegistro,
  unisciConfermaSpecie,
  prodottiSchedaDaMiscelaLavoro,
  testoStatoVuotoRegistro,
  messaggiUnici,
  valutaCancellazioneRegistro,
  arrotonda
} from '../../../shared/js/registro-trattamenti.js';
import {
  caricaPacchettoPerRighe,
  htmlCellaAvvisi,
  chiediSalvaComunque,
  legamiScheda,
  primaDataRaccoltaDopo,
  testiSegnalati,
  valutaConformitaTrattamento
} from '../../../shared/js/registro-trattamenti-conformita.js';
import {
  leggiOperatoreDalForm,
  mostraOperatoreNelForm,
  operatoreDaLavoro,
  risolviNomiOperatoriExport,
  risolviNomeUtente
} from '../../../shared/js/registro-operatore.js';
import {
  attaccaLetturaScheda,
  bindAcquaCampi,
  collegaBannerConformita,
  htmlMetaRegistro,
  leggiAcquaDalForm,
  leggiRegistroRiga,
  leggiUnitaRigaDom,
  messaggiAvvisoForm,
  notaRegistroTesto,
  scriviAcquaNelForm,
  scriviEsitoScheda,
  ripristinaCardProdottoSalvato
} from '../../../shared/js/registro-trattamenti-form.js';
import { leggiSchedaRegistroTrattamento } from '../../../shared/js/registro-trattamenti-scheda-client.js';
import { htmlOpzioniProdottoRiga, nomeOpzioneProdotto } from '../../../shared/js/prodotto-select-riga.js';
import { formatQuantita, valoreQuantitaGrezzo } from '../../../shared/js/formato-quantita.js';
import {
  applicaVisibilitaOperatoreForm,
  htmlCellaUnitaDose,
  aggiornaTestoUnitaCella,
  leggiManodoperaAttiva,
  operatoreDaSalvareTrattamento
} from '../../../shared/js/trattamenti-form-supporto.js';
import { valoriEffettiviRigaRegistro } from '../../../shared/js/riga-registro-da-lavoro.js';
import { titoloModaleRegistro, noteModaleDaLavoro } from '../../../shared/js/integra-modale-registro.js';
import {
  collegaRiepilogoFormTrattamento,
  aggiornaRiepilogoFormTrattamento,
  capacitaBotteHlDalFormTrattamento,
  scriviCapacitaBotteNelFormTrattamento,
  capacitaBotteHlPerAperturaTrattamento
} from '../../../shared/js/riepilogo-miscela.js';
import { applyScaricoMagazzinoUi } from '../../../shared/js/scarico-magazzino-ui.js';

const DIARIO_HREF = '../../../core/attivita-standalone.html';
const LAVORI_HREF = '../../../core/admin/gestione-lavori-standalone.html';

const REGISTRI = {
  trattamenti: {
    pageType: 'trattamenti_orticole',
    categoria: 'trattamenti',
    log: 'trattamenti',
    completa: 'Completa trattamento',
    modifica: 'Modifica trattamento',
    summary(count) {
      if (!count) return 'Nessun trattamento orticole';
      return `${count} trattament${count === 1 ? 'o' : 'i'} orticole`;
    }
  },
  concimazioni: {
    pageType: 'concimazioni_orticole',
    categoria: 'concimazione',
    log: 'concimazioni',
    completa: 'Completa concimazione',
    modifica: 'Modifica concimazione',
    summary(count) {
      if (!count) return 'Nessuna concimazione orticole';
      return `${count} concimazion${count === 1 ? 'e' : 'i'} orticole`;
    }
  }
};

let registro = REGISTRI.trattamenti;
let utenteRegistroNome = '';

let terreni = [];
let campagne = [];
let righe = [];
let visible = [];
let hasManodopera = false;
let hasMagazzino = false;
let moduloTrattamentiAttivo = true;
let campiFase3Visibili = false;

async function caricaPatentinoOperatore(userId) {
  try {
    const { getProfiloManodopera } = await import(resolvePath('../../../core/services/profilo-manodopera-service.js'));
    return await getProfiloManodopera(userId);
  } catch (err) {
    console.warn('[trattamenti] patentino:', err);
    return null;
  }
}
let editingRow = null;
let cicloSync = null;
let listProdottiAnagrafica = [];

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getTerrenoLabel(id) {
  const terreno = terreni.find((item) => item.id === id);
  if (!terreno) return '—';
  return etichettaTerrenoStorico(terreno, 'Terreno senza nome');
}

function testoSelectFiltro(id) {
  const el = document.getElementById(id);
  if (!el || !el.value) return '';
  const opt = el.options && el.selectedIndex >= 0 ? el.options[el.selectedIndex] : null;
  const label = opt ? String(opt.textContent || '').trim() : '';
  if (!label || /^tutti\b/i.test(label) || /^tutte\b/i.test(label)) return '';
  return label;
}

function metaExportBase() {
  const parti = [];
  const terreno = testoSelectFiltro('filter-terreno');
  const campagna = testoSelectFiltro('filter-campagna');
  if (terreno) parti.push('Terreno: ' + terreno);
  if (campagna) parti.push('Campagna: ' + campagna);
  return { filtri: parti.join('; ') };
}

function campagnaLabel(row) {
  return etichettaCicloDaRiga(row, campagne);
}

function syncTonyModules(modules) {
  if (window.Tony && typeof window.Tony.initContextWithModules === 'function') {
    window.Tony.initContextWithModules(modules);
    return;
  }
  if (typeof window.syncTonyModules === 'function') {
    window.syncTonyModules(modules);
  }
}

function fillSelect(el, options, placeholder) {
  if (!el) return;
  const current = el.value;
  el.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>` +
    options.map((opt) => `<option value="${escapeHtml(opt.value)}">${escapeHtml(opt.label)}</option>`).join('');
  if (current && Array.from(el.options).some((option) => option.value === current)) el.value = current;
}

function euro(value) {
  return value == null || value === '' ? '—' : formatEuroIt(value);
}

function buildTableData(rows) {
  const items = rows.map((row) => {
    const trattamento = row.trattamento;
    const ridotto = registroFitosanitarioRidotto(registro.categoria, moduloTrattamentiAttivo);
    return {
      id: trattamento ? trattamento.id : (row.lavoroId || row.attivitaId),
      source: row.source,
      data: row.data,
      campagna: campagnaLabel(row),
      campagnaId: row.campagnaId,
      terreno: getTerrenoLabel(row.terrenoId),
      tipoLavoro: row.tipoLavoro,
      prodotto: ridotto ? '' : (valoriEffettiviRigaRegistro(row, {
        anagrafica: listProdottiAnagrafica,
        terreno: terreni.find((item) => item.id === row.terrenoId)
      }).prodottoTesto || ''),
      costoTotale: ridotto ? null : valoriEffettiviRigaRegistro(row, {
        anagrafica: listProdottiAnagrafica,
        terreno: terreni.find((item) => item.id === row.terrenoId)
      }).costo
    };
  });
  return {
    pageType: registro.pageType,
    summary: registro.summary(items.length),
    items
  };
}

function applyFilters() {
  const terrenoId = document.getElementById('filter-terreno')?.value || '';
  const campagnaId = document.getElementById('filter-campagna')?.value || '';
  const anno = document.getElementById('filter-anno')?.value || '';
  const ricerca = (document.getElementById('filter-ricerca')?.value || '').trim().toLowerCase();
  visible = righe.filter((row) => {
    if (terrenoId && row.terrenoId !== terrenoId) return false;
    if (campagnaId && row.campagnaId !== campagnaId) return false;
    if (anno && String(row.data || '').slice(0, 4) !== anno) return false;
    if (ricerca) {
      const blob = [
        getTerrenoLabel(row.terrenoId),
        campagnaLabel(row),
        row.tipoLavoro,
        row.data,
        registroFitosanitarioRidotto(registro.categoria, moduloTrattamentiAttivo) ? '' : (valoriEffettiviRigaRegistro(row, {
          anagrafica: listProdottiAnagrafica,
          terreno: terreni.find((item) => item.id === row.terrenoId)
        }).prodottoTesto || '')
      ].join(' ').toLowerCase();
      if (!blob.includes(ricerca)) return false;
    }
    return true;
  });
  renderTable();
}

async function renderTable() {
  const seq = ++renderSeq;
  const tbody = document.getElementById('trattamenti-table-body');
  const emptyState = document.getElementById('empty-state');
  const loadingDiv = document.getElementById('loading');
  const table = document.getElementById('trattamenti-table');
  if (loadingDiv) loadingDiv.style.display = 'none';
  if (!visible.length) {
    if (tbody) tbody.innerHTML = '';
    if (table) table.style.display = 'none';
    aggiornaTestoStatoVuoto();
    if (emptyState) emptyState.style.display = 'block';
    publishOrticoleTableData(buildTableData([]));
    return;
  }
  if (emptyState) emptyState.style.display = 'none';
  if (table) table.style.display = 'table';
  const ridotto = registroFitosanitarioRidotto(registro.categoria, moduloTrattamentiAttivo);
  let pacchetto = null;
  if (registro.categoria === 'trattamenti' && !ridotto) {
    const righeEtichetta = [];
    visible.forEach((row) => {
      const prodotti = row.trattamento && row.trattamento.prodotti;
      (prodotti || []).forEach((p) => righeEtichetta.push(p));
    });
    try {
      await dateRaccolte();
      pacchetto = await caricaPacchettoPerRighe(righeEtichetta, anagraficaDi);
    } catch (e) {
      pacchetto = { schede: new Map(), vocabolario: null, indice: { prodotti: [] } };
    }
  }
  if (seq !== renderSeq) return;
  tbody.innerHTML = visible.map((row, index) => {
    const trattamento = row.trattamento;
    const terrenoRiga = terreni.find((item) => item.id === row.terrenoId);
    const valori = valoriEffettiviRigaRegistro(row, { anagrafica: listProdottiAnagrafica, terreno: terrenoRiga });
    const ref = row.source === 'lavoro'
      ? `<a class="btn btn-sm btn-secondary" href="${LAVORI_HREF}?lavoroId=${encodeURIComponent(row.lavoroId)}">🔗 Vedi Lavoro</a>`
      : `<a class="btn btn-sm btn-secondary" href="${DIARIO_HREF}?attivitaId=${encodeURIComponent(row.attivitaId || '')}">🔗 Vedi Attività</a>`;
    const solaLetturaSenzaCiclo = !row.campagnaId;
    const azioni = (ridotto || solaLetturaSenzaCiclo) ? '' : htmlAzioniRegistro(
      isRegistroSolaLettura({
        registro: trattamento || row,
        terreno: terrenoRiga
      }),
      trattamento
        ? `<button type="button" class="btn btn-sm btn-secondary" data-edit-row="${index}">Modifica</button>
         <button type="button" class="btn btn-sm btn-danger" data-delete-row="${index}">Elimina</button>`
        : `<button type="button" class="btn btn-sm btn-success" data-completa-row="${index}">${escapeHtml(valori.etichettaAzione)}</button>`
    );
    const cella = ridotto ? { html: '—', rowClass: '' } : avvisoHtml(row, pacchetto);
    const prodottiCell = ridotto
      ? (String(row.prodottiUsatiTesto || '').trim() || '—')
      : (trattamento ? (trattamento.prodotto || '—') : (valori.prodottoTesto || '—'));
    const superficieCell = trattamento && trattamento.superficieTrattata != null
      ? formatSuperficieLista(trattamento.superficieTrattata)
      : (valori.superficieHa != null ? formatSuperficieLista(valori.superficieHa) : '—');
    const costoCell = trattamento ? euro(trattamento.costoTotale) : euro(valori.costo);
    return `<tr class="${cella.rowClass}">
      <td>${escapeHtml(formatDateLikeToItalianLongLocal(row.data) || row.data || '—')}</td>
      <td>${escapeHtml(campagnaLabel(row) || '—')}</td>
      <td><strong>${escapeHtml(row.tipoLavoro || '—')}</strong></td>
      <td>${escapeHtml(getTerrenoLabel(row.terrenoId))}</td>
      <td>${escapeHtml(prodottiCell)}</td>
      <td>${escapeHtml(superficieCell)}</td>
      <td>${costoCell}</td>
      <td>${ref}</td>
      <td>${cella.html}</td>
      <td class="actions-cell">${azioni}</td>
    </tr>`;
  }).join('');
  if (ridotto) {
    applicaColonneStoricoBase(table);
    nascondiExportRegistro(document);
  }
  publishOrticoleTableData(buildTableData(visible));
}

function aggiornaTestoStatoVuoto() {
  const emptyState = document.getElementById('empty-state');
  const p = emptyState && emptyState.querySelector('p:not([data-load-error])');
  if (!p) return;
  if (registroFitosanitarioRidotto(registro.categoria, moduloTrattamentiAttivo)) {
    p.textContent = TESTO_STORICO_BASE_VUOTO;
    nascondiExportRegistro(document);
    return;
  }
  p.textContent = testoStatoVuotoRegistro({
    coltura: 'ortive',
    categoria: registro.categoria,
    hasManodopera
  });
}

function populateFilters() {
  const opzioniCicli = opzioniFiltroCicliCampagna({
    righe,
    campagne,
    getTerrenoLabel
  });
  fillSelect(document.getElementById('filter-terreno'), terreniPerFiltro(terreni, mostraArchiviatiSelezionato()).map((t) => ({
    value: t.id,
    label: getTerrenoLabel(t.id)
  })), 'Tutti i terreni');
  fillSelect(document.getElementById('filter-campagna'), opzioniCicli, 'Tutti i cicli');
  const anni = [];
  const anniVisti = new Set();
  righe.forEach((row) => {
    const iso = String(row.data || '');
    const anno = iso.slice(0, 4);
    if (!/^\d{4}$/.test(anno) || anniVisti.has(anno)) return;
    anniVisti.add(anno);
    anni.push({ value: anno, label: anno });
  });
  anni.sort((a, b) => b.value.localeCompare(a.value));
  fillSelect(document.getElementById('filter-anno'), anni, 'Tutti gli anni');
  applyDiarioVsLavoroCta(document, hasManodopera);
}

let renderSeq = 0;
let raccolteCache = null;

function anagraficaDi(riga) {
  return riga && riga.prodottoId ? listProdottiAnagrafica.find((p) => p.id === riga.prodottoId) : null;
}

async function dateRaccolte() {
  if (raccolteCache) return raccolteCache;
  try {
    const mod = await import(resolvePath('../services/raccolta-service.js'));
    raccolteCache = await mod.getAllRaccolteOrticole();
  } catch (e) {
    raccolteCache = [];
  }
  return raccolteCache;
}

function dataRaccoltaRiga(row, raccolte, dataForzata) {
  const data = dataForzata || (row.trattamento && row.trattamento.data) || row.data;
  const candidati = (raccolte || []).filter((voce) => {
    if (row.campagnaId && voce.campagnaId && String(voce.campagnaId) === String(row.campagnaId)) return true;
    if (row.terrenoId && voce.terrenoId && String(voce.terrenoId) === String(row.terrenoId)) return true;
    return false;
  }).map((voce) => voce.data);
  return primaDataRaccoltaDopo(data, candidati);
}

function avvisoHtml(row, pacchetto) {
  const trattamento = row && row.trattamento;
  if (!trattamento) return { html: '-', rowClass: '' };
  const avviso = avvisoDosaggioProdotti(trattamento.prodotti, listProdottiAnagrafica, pacchetto);
  if (!pacchetto) {
    if (!avviso.hasWarning) return { html: '—', rowClass: '' };
    return { html: `<span title="${escapeHtml(avviso.tooltip)}">⚠️</span>`, rowClass: '' };
  }
  const esito = valutaConformitaTrattamento({
    trattamento: {
      id: trattamento.id,
      data: trattamento.data || row.data,
      terrenoId: row.terrenoId,
      specieUsata: trattamento.specieUsata,
      acquaEttolitriPerEttaro: trattamento.acquaEttolitriPerEttaro
    },
    righe: trattamento.prodotti || [],
    precedenti: passaggiOrticole(trattamento.id),
    dataRaccolta: dataRaccoltaRiga(row, raccolteCache),
    oggi: new Date(),
    ...legamiScheda(pacchetto, anagraficaDi)
  });
  return htmlCellaAvvisi(esito, avviso.hasWarning ? avviso.tooltip : '');
}

function formatSuperficieLista(value) {
  const n = arrotonda(value, 2);
  return n == null ? '—' : formatHaIt(n);
}

function superficieDefault(row) {
  const trattamento = row.trattamento;
  if (trattamento && trattamento.superficieTrattata != null && !Number.isNaN(Number(trattamento.superficieTrattata))) {
    const n = arrotonda(trattamento.superficieTrattata, 2);
    return n == null ? '' : String(n);
  }
  const valori = valoriEffettiviRigaRegistro(row, {
    anagrafica: listProdottiAnagrafica,
    terreno: terreni.find((item) => item.id === row.terrenoId)
  });
  if (valori.superficieHa != null) {
    const n = arrotonda(valori.superficieHa, 2);
    return n == null ? '' : String(n);
  }
  if (row.superficieEttari != null && row.superficieEttari !== '') {
    const n = arrotonda(row.superficieEttari, 2);
    return n == null ? '' : String(n);
  }
  const terreno = terreni.find((item) => item.id === row.terrenoId);
  if (terreno && terreno.superficie != null) {
    const n = arrotonda(terreno.superficie, 2);
    return n == null ? '' : String(n);
  }
  return '';
}

function applySuperficieAnagrafe() {
  if (!editingRow) return;
  const terreno = terreni.find((item) => item.id === editingRow.terrenoId);
  const input = document.getElementById('trattamento-superficie');
  const n = terreno && terreno.superficie != null ? parseFloat(terreno.superficie) : NaN;
  if (input && Number.isFinite(n) && n > 0) {
    input.value = String(Math.round(n * 100) / 100);
    ricalcolaQuantitaCostoProdotti();
  }
}

function renderProdottiTrattamento(rows) {
  const tbody = document.getElementById('tbody-prodotti-trattamento');
  if (!tbody) return;
  const superficie = parseFloat(document.getElementById('trattamento-superficie')?.value) || 0;
  const source = rows && rows.length ? rows : [{ prodottoId: null, prodotto: '', dosaggio: null, costo: 0 }];
  tbody.innerHTML = source.map((row, idx) => {
    const dose = row.dosaggio != null && !Number.isNaN(Number(row.dosaggio)) ? Number(row.dosaggio) : null;
    const anag = listProdottiAnagrafica.find((item) => item.id === row.prodottoId);
    const qta = dose != null && superficie > 0 ? dose * superficie : (row.quantita != null ? Number(row.quantita) : null);
    const prezzo = anag && anag.prezzoUnitario != null ? Number(anag.prezzoUnitario) : null;
    const costo = qta != null && prezzo > 0 ? qta * prezzo : (Number(row.costo) || 0);
    const unita = row.unitaDosaggio || (anag && anag.unitaMisura) || '—';
    const altro = !row.prodottoId && row.prodotto;
    const grezzo = valoreQuantitaGrezzo(qta);
    return `<tr data-idx="${idx}">
      <td>
        <select class="prodotto-select" data-idx="${idx}">
          ${htmlOpzioniProdottoRiga(row, listProdottiAnagrafica)}
        </select>
        <input type="text" class="prodotto-nome-altro" data-idx="${idx}" placeholder="Nome se Altro" value="${altro ? escapeHtml(row.prodotto) : ''}" style="margin-top:4px;display:${altro ? 'block' : 'none'};width:100%">
        ${registro.categoria === 'trattamenti' ? htmlMetaRegistro(row, { moduloAttivo: moduloTrattamentiAttivo }) : ''}
      </td>
      <td><input type="number" class="prodotto-dosaggio" data-idx="${idx}" min="0" step="0.001" value="${dose != null ? dose : ''}" style="min-width:5.75rem;width:6.25rem;box-sizing:border-box;padding:6px 8px"><span class="registro-pallino-riga" data-idx="${idx}"></span></td>
      <td>${htmlCellaUnitaDose(idx, unita)}</td>
      <td><span class="prodotto-quantita"${grezzo !== '' ? ` data-valore="${grezzo}"` : ''}>${formatQuantita(qta, '', '—')}</span></td>
      <td><input type="number" class="prodotto-costo" data-idx="${idx}" min="0" step="0.01" value="${(Number(costo) || 0).toFixed(2)}" ${row.prodottoId && prezzo > 0 ? 'readonly' : ''} style="width:100px"></td>
      <td><button type="button" class="btn btn-sm btn-danger rimuovi-prodotto" data-idx="${idx}">🗑️</button></td>
    </tr>`;
  }).join('');
  tbody.querySelectorAll('.prodotto-select').forEach((sel) => {
    sel.addEventListener('change', () => {
      const idx = sel.getAttribute('data-idx');
      const nome = tbody.querySelector(`.prodotto-nome-altro[data-idx="${idx}"]`);
      if (nome) nome.style.display = sel.value ? 'none' : 'block';
      const opt = listProdottiAnagrafica.find((item) => item.id === sel.value);
      const doseInput = tbody.querySelector(`.prodotto-dosaggio[data-idx="${idx}"]`);
      if (opt && doseInput && (opt.dosaggioMin != null || opt.dosaggioMax != null)) {
        doseInput.value = opt.dosaggioMin != null ? opt.dosaggioMin : opt.dosaggioMax;
      }
      ricalcolaQuantitaCostoProdotti();
    });
  });
  tbody.querySelectorAll('.prodotto-dosaggio, .prodotto-costo').forEach((input) => {
    input.addEventListener('input', () => ricalcolaQuantitaCostoProdotti());
  });
  tbody.querySelectorAll('.rimuovi-prodotto').forEach((btn) => {
    btn.addEventListener('click', () => {
      const current = getProdottiRowsFromTable();
      current.splice(Number(btn.getAttribute('data-idx')), 1);
      renderProdottiTrattamento(current);
    });
  });
  if (registro.categoria === 'trattamenti') {
    attaccaLetturaScheda({
      tbody,
      specie: specieSchedaCorrente,
      alias: () => aliasColturaScheda(specieSchedaCorrente() || ''),
      nomeProdotto: (idx) => {
        const rowsNow = getProdottiRowsFromTable();
        return rowsNow[Number(idx)] ? rowsNow[Number(idx)].prodotto : '';
      },
      prodotto: (idx) => {
        const rowsNow = getProdottiRowsFromTable();
        const row = rowsNow[Number(idx)];
        return row && row.prodottoId ? listProdottiAnagrafica.find((item) => item.id === row.prodottoId) : null;
      },
      leggiScheda: leggiSchedaRegistroTrattamento,
      precedenti: () => passaggiOrticole(document.getElementById('trattamento-id')?.value || null),
      terrenoId: () => (editingRow && editingRow.terrenoId) || null,
      dataRaccolta: (data) => dataRaccoltaRiga(editingRow || {}, raccolteCache, data),
      utente: () => utenteRegistroNome,
      salvaSuProdotto: salvaConfermaProdottoOrticole,
      onConferma: (idx, pacchetto) => {
        const rowsNow = getProdottiRowsFromTable();
        const i = Number(idx);
        if (!rowsNow[i]) return;
        Object.assign(rowsNow[i], pacchetto);
        renderProdottiTrattamento(rowsNow);
      }
    });
  }
  aggiornaTotaleCostoProdotti();
  aggiornaGiorniCarenzaDaProdotti();
  if (registro.categoria === 'trattamenti') {
    collegaBannerConformita({
      anagrafica: (id) => listProdottiAnagrafica.find((item) => item.id === id) || null,
      specie: specieSchedaCorrente,
      terrenoId: () => (editingRow && editingRow.terrenoId) || null,
      precedenti: () => passaggiOrticole(document.getElementById('trattamento-id')?.value || null),
      dataRaccolta: (data) => dataRaccoltaRiga(editingRow || {}, raccolteCache, data)
    });
  }
}

function getProdottiRowsFromTable() {
  const tbody = document.getElementById('tbody-prodotti-trattamento');
  if (!tbody) return [];
  const superficie = parseFloat(document.getElementById('trattamento-superficie')?.value) || 0;
  return Array.from(tbody.querySelectorAll('tr[data-idx]')).map((tr) => {
    const sel = tr.querySelector('.prodotto-select');
    const nomeAltro = tr.querySelector('.prodotto-nome-altro');
    const dosaggioInp = tr.querySelector('.prodotto-dosaggio');
    const costoInp = tr.querySelector('.prodotto-costo');
    const prodottoId = sel && sel.value ? sel.value : null;
    const anag = listProdottiAnagrafica.find((item) => item.id === prodottoId);
    const prodotto = prodottoId
      ? (anag && (anag.nome || anag.codice)) || nomeOpzioneProdotto(sel) || prodottoId
      : (nomeAltro && nomeAltro.value.trim()) || '';
    const dosaggio = dosaggioInp && dosaggioInp.value !== '' ? parseFloat(dosaggioInp.value) : null;
    const costo = costoInp && costoInp.value !== '' ? parseFloat(costoInp.value) : 0;
    const quantita = dosaggio != null && superficie > 0 ? Math.round(dosaggio * superficie * 100) / 100 : null;
    return {
      prodottoId,
      prodotto,
      dosaggio,
      quantita,
      costo,
      ...leggiRegistroRiga(tr),
      unitaDosaggio: leggiUnitaRigaDom(tr, anag && anag.unitaMisura)
    };
  });
}

function ricalcolaQuantitaCostoProdotti() {
  const tbody = document.getElementById('tbody-prodotti-trattamento');
  if (!tbody) return;
  const superficie = parseFloat(document.getElementById('trattamento-superficie')?.value) || 0;
  tbody.querySelectorAll('tr[data-idx]').forEach((tr) => {
    const sel = tr.querySelector('.prodotto-select');
    const doseInput = tr.querySelector('.prodotto-dosaggio');
    const costoInput = tr.querySelector('.prodotto-costo');
    const prodottoId = sel && sel.value ? sel.value : null;
    const anag = listProdottiAnagrafica.find((item) => item.id === prodottoId);
    const dosaggio = doseInput && doseInput.value !== '' ? parseFloat(doseInput.value) : null;
    const qta = dosaggio != null && superficie > 0 ? dosaggio * superficie : null;
    const prezzo = anag && anag.prezzoUnitario != null ? Number(anag.prezzoUnitario) : null;
    const unita = tr.querySelector('.prodotto-unita');
    const quantita = tr.querySelector('.prodotto-quantita');
    if (unita) aggiornaTestoUnitaCella(unita, anag && anag.unitaMisura, '—');
    if (quantita) {
      quantita.textContent = formatQuantita(qta, '', '—');
      const grezzo = valoreQuantitaGrezzo(qta);
      if (grezzo !== '') quantita.setAttribute('data-valore', grezzo);
      else quantita.removeAttribute('data-valore');
    }
    if (costoInput && prodottoId && prezzo > 0 && qta != null) {
      costoInput.value = (qta * prezzo).toFixed(2);
      costoInput.readOnly = true;
    } else if (costoInput) {
      costoInput.readOnly = false;
    }
  });
  aggiornaTotaleCostoProdotti();
  aggiornaGiorniCarenzaDaProdotti();
}

function aggiornaTotaleCostoProdotti() {
  const totale = getProdottiRowsFromTable().reduce((sum, row) => sum + (Number(row.costo) || 0), 0);
  const el = document.getElementById('totale-costo-prodotti-trattamento');
  if (el) el.textContent = 'Totale costo prodotti: ' + formatEuroIt(totale) + ' €';
}

function aggiornaGiorniCarenzaDaProdotti() {
  let maxCarenza = null;
  getProdottiRowsFromTable().forEach((row) => {
    const confermata = row.giorniCarenzaConfermata != null && row.giorniCarenzaConfermata !== ''
      ? Number(row.giorniCarenzaConfermata) : null;
    if (Number.isFinite(confermata) && confermata > (maxCarenza || 0)) maxCarenza = confermata;
    const prod = listProdottiAnagrafica.find((item) => item.id === row.prodottoId);
    if (confermata == null && prod && prod.giorniCarenza != null && Number(prod.giorniCarenza) > (maxCarenza || 0)) {
      maxCarenza = Number(prod.giorniCarenza);
    }
  });
  const input = document.getElementById('trattamento-giorni-carenza');
  if (input && maxCarenza != null) input.value = String(maxCarenza);
}

function specieSchedaCorrente() {
  if (!editingRow || registro.categoria !== 'trattamenti') return null;
  return colturaSchedaRegistro({ modulo: 'orticole', colturaNome: editingRow.colturaNome });
}

async function salvaConfermaProdottoOrticole(anag, specie, registroRiga) {
  if (!anag || !anag.id) return;
  const { getDb, doc, updateDoc } = await import(resolvePath('../../../core/services/firebase-service.js'));
  const { getCurrentTenantId } = await import(resolvePath('../../../core/services/tenant-service.js'));
  const tenantId = getCurrentTenantId();
  if (!tenantId) return;
  const payload = unisciConfermaSpecie(anag, specie, registroRiga);
  await updateDoc(doc(getDb(), 'tenants', tenantId, 'prodotti', anag.id), payload);
  Object.assign(anag, payload);
}

async function esportaRegistroOrticole(formato) {
  if (registroFitosanitarioRidotto(registro.categoria, moduloTrattamentiAttivo)) return;
  const { getCurrentTenant } = await import(resolvePath('../../../core/services/tenant-service.js'));
  const tenant = await getCurrentTenant().catch(() => null);
  const azienda = aziendaDaTenant(tenant || {});
  const nomiMacchine = new Map();
  try {
    const { getAllMacchine } = await import(resolvePath('../../../modules/parco-macchine/services/macchine-service.js'));
    const lista = (await getAllMacchine()) || [];
    lista.forEach((m) => {
      if (m && m.id) nomiMacchine.set(String(m.id), String(m.nome || m.marca || '').trim());
    });
  } catch (_) { /* anagrafica macchine opzionale */ }
  const interventi = visible.filter((row) => row.trattamento).map((row) => {
    const t = row.trattamento;
    const specie = colturaSchedaRegistro({ modulo: 'orticole', colturaNome: row.colturaNome });
    const macchinaId = t.macchinaId || '';
    return {
      ...azienda,
      data: t.data || row.data,
      terreno: getTerrenoLabel(row.terrenoId),
      coltura: specie || row.colturaNome || '',
      ettari: t.superficieTrattata != null ? t.superficieTrattata : row.superficieEttari,
      operatore: t.operatore || '',
      macchinaId,
      macchina: macchinaId,
      macchinaNome: macchinaId ? (nomiMacchine.get(String(macchinaId)) || '') : '',
      acquaEttolitriTotali: t.acquaEttolitriTotali,
      acquaEttolitriPerEttaro: t.acquaEttolitriPerEttaro,
      giorniCarenza: t.giorniCarenza,
      specie: t.specieUsata || specie || '',
      tipoLavoro: row.tipoLavoro || t.tipoLavoro || '',
      categoria: row.categoria || t.categoria || '',
      tipoTrattamento: t.tipoTrattamento || '',
      tipoRiga: row.tipoRiga || t.tipoRiga || '',
      prodotti: t.prodotti || []
    };
  });
  const nomiOperatori = await risolviNomiOperatoriExport(
    interventi.map((i) => i.operatore),
    risolviNomeUtente
  );
  const righe = righeExportRegistro(interventi, { nomiOperatori });
  const testo = formato === 'xml' ? registroToXml(righe) : registroToCsv(righe);
  const blob = new Blob([testo], { type: formato === 'xml' ? 'application/xml' : 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'registro-trattamenti.' + (formato === 'xml' ? 'xml' : 'csv');
  a.click();
  URL.revokeObjectURL(a.href);
  alert('Export del registro privato scaricato. GFV non lo invia al SIAN.');
}

function validaDosaggiProdotti(rows, pacchetto) {
  const avviso = avvisoDosaggioProdotti(rows, listProdottiAnagrafica, pacchetto);
  return avviso.hasWarning ? { valid: false, message: avviso.tooltip } : { valid: true };
}

async function loadProdottiAnagrafica() {
  try {
    const { getAllProdotti } = await import(resolvePath('../../../modules/magazzino/services/prodotti-service.js'));
    listProdottiAnagrafica = await getAllProdotti({ soloAttivi: true }) || [];
  } catch (err) {
    console.warn('[trattamenti] Anagrafica prodotti non disponibile:', err);
    listProdottiAnagrafica = [];
  }
}

async function openModal(row) {
  if (registroFitosanitarioRidotto(registro.categoria, moduloTrattamentiAttivo)) return;
  await apriConAvviso(() => compilaModuloTrattamento(row), (messaggio) => alert(messaggio));
}

function syncCicloModal(row, trattamento) {
  const locked = !!trattamento;
  const preferredId = trattamento ? (trattamento.campagnaId || null) : null;
  const submitEl = document.querySelector('#form-trattamento button[type="submit"]');
  cicloSync = syncCicloCampagnaForm({
    groupEl: document.getElementById('trattamento-ciclo-group'),
    selectEl: document.getElementById('trattamento-ciclo'),
    avvisoEl: document.getElementById('trattamento-ciclo-avviso'),
    submitEl,
    terrenoId: row.terrenoId,
    dataIso: row.data,
    campagne,
    preferredId,
    locked
  });
}

async function compilaModuloTrattamento(row) {
  editingRow = row;
  const trattamento = row.trattamento;
  document.getElementById('trattamento-id').value = trattamento ? trattamento.id || '' : '';
  syncCicloModal(row, trattamento);
  const superficie = document.getElementById('trattamento-superficie');
  if (superficie) {
    superficie.value = superficieDefault(row);
    // Righe già salvate con troppi decimali: allinea allo step 0.01 prima del Salva.
    if (superficie.value && !superficie.checkValidity()) {
      const n = arrotonda(superficie.value, 2);
      if (n != null) superficie.value = String(n);
    }
  }
  const anagrafe = document.getElementById('trattamento-superficie-anagrafe');
  if (anagrafe) anagrafe.checked = !!(trattamento && trattamento.superficieDaAnagrafeTerreno);
  const note = document.getElementById('trattamento-note');
  if (note) note.value = trattamento ? trattamento.note || '' : '';
  const meteo = document.getElementById('trattamento-condizioni-meteo');
  if (meteo) meteo.value = trattamento && trattamento.condizioniMeteo ? trattamento.condizioniMeteo : '';
  const copertura = document.getElementById('trattamento-copertura-terreno');
  if (copertura) copertura.value = trattamento && trattamento.coperturaTerreno ? trattamento.coperturaTerreno : 'non_dichiarata';
  const carenza = document.getElementById('trattamento-giorni-carenza');
  if (carenza) carenza.value = trattamento && trattamento.giorniCarenza != null ? trattamento.giorniCarenza : '';
  scriviEsitoScheda('');
  applicaVisibilitaOperatoreForm(document, {
    manodoperaAttiva: hasManodopera,
    operatore: trattamento && trattamento.operatore,
    lavoroId: row.lavoroId
  });
  await applyScaricoMagazzinoUi(
    { ...(trattamento || {}), lavoroId: row.lavoroId || (trattamento && trattamento.lavoroId) },
    {
      hasMagazzinoModule: hasMagazzino,
      categoria: registro.categoria,
      moduloTrattamentiAttivo
    }
  );
  let lavoroScheda = null;
  if (row.lavoroId) {
    try {
      const { getLavoro } = await import(resolvePath('../../../core/services/lavori-service.js'));
      lavoroScheda = await getLavoro(row.lavoroId);
    } catch (err) {
      console.warn('[trattamenti] lavoro per scheda:', err);
    }
  }
  const scheda = prodottiSchedaDaMiscelaLavoro(
    lavoroScheda,
    trattamento,
    superficieDefault(row),
    listProdottiAnagrafica,
    {
      terreno: terreni.find((item) => item.id === row.terrenoId) || null,
      movimenti: row.movimentiLavoro || []
    }
  );
  scriviAcquaNelForm({
    acquaEttolitriPerEttaro: scheda.acquaEttolitriPerEttaro,
    acquaEttolitriTotali: scheda.acquaEttolitriTotali
  });
  const noteCampo = document.getElementById('trattamento-note');
  if (noteCampo) {
    noteCampo.value = trattamento
      ? (trattamento.note || '')
      : noteModaleDaLavoro('', lavoroScheda);
  }
  scriviCapacitaBotteNelFormTrattamento(
    await capacitaBotteHlPerAperturaTrattamento(trattamento, lavoroScheda)
  );
  renderProdottiTrattamento(scheda.prodotti);
  collegaRiepilogoFormTrattamento();
  aggiornaRiepilogoFormTrattamento();
  await ripristinaCardProdottoSalvato(scheda.prodotti, { coltura: specieSchedaCorrente() || '' });
  const operatoreGia = trattamento && String(trattamento.operatore || '').trim();
  const operatoreValore = operatoreGia || (operatoreDaLavoro(lavoroScheda) || '');
  try {
    await mostraOperatoreNelForm(operatoreValore);
  } catch (err) {
    console.warn('[trattamenti] operatore:', err);
  }
  if (registro.categoria === 'trattamenti') {
    await preparaCampiFase3NelForm(document, {
      visibile: campiFase3Visibili,
      dati: trattamento,
      specie: specieSchedaCorrente(),
      caricaProfilo: caricaPatentinoOperatore
    });
  }
  try {
    const { getDatiPrecompilazioneTrattamento } = await import(resolvePath('../../vigneto/services/trattamenti-vigneto-service.js'));
    const prefill = await getDatiPrecompilazioneTrattamento(null, trattamento || {
      lavoroId: row.lavoroId,
      attivitaId: row.attivitaId
    });
    const mano = document.getElementById('trattamento-costo-mano');
    const macchina = document.getElementById('trattamento-costo-macchina');
    if (mano) mano.value = (Number(prefill.costoManodopera) || 0).toFixed(2);
    if (macchina) macchina.value = (Number(prefill.costoMacchina) || 0).toFixed(2);
  } catch (err) {
    console.warn('[trattamenti] prefill costi:', err);
  }
  const title = document.getElementById('modal-trattamento-title');
  if (title) {
    const valori = valoriEffettiviRigaRegistro(row);
    title.textContent = titoloModaleRegistro({
      azione: trattamento ? 'modifica' : valori.azione,
      categoria: registro.categoria,
      modifica: !!trattamento
    });
  }
  const info = document.getElementById('trattamento-contesto');
  if (info) {
    info.textContent = `${row.data || ''} · ${row.tipoLavoro || ''} · ${getTerrenoLabel(row.terrenoId)} · ${campagnaLabel(row)}`;
  }
  document.getElementById('modal-trattamento').classList.add('active');
}

function closeModal() {
  editingRow = null;
  cicloSync = null;
  const modal = document.getElementById('modal-trattamento');
  if (modal) modal.classList.remove('active');
}

export function openOrticolaTrattamentoModal() {
  if (!editingRow && visible.length === 1 && !visible[0].trattamento) {
    openModal(visible[0]);
    return;
  }
  if (!editingRow) {
    alert('Scegli Completa sulla riga del lavoro o dell\'attività da integrare.');
  }
}

async function onSubmit(event) {
  event.preventDefault();
  if (!editingRow) return;
  const rowsProdotti = getProdottiRowsFromTable().filter((row) => String(row.prodotto || '').trim());
  if (!rowsProdotti.length) {
    alert('Aggiungi almeno una riga prodotto con nome.');
    return;
  }
  let pacchettoSalva = null;
  if (registro.categoria === 'trattamenti') {
    try {
      pacchettoSalva = await caricaPacchettoPerRighe(rowsProdotti, anagraficaDi);
    } catch (e) {
      pacchettoSalva = null;
    }
  }
  const checkDose = validaDosaggiProdotti(rowsProdotti, pacchettoSalva);
  if (!checkDose.valid && !window.confirm('Attenzione: ' + checkDose.message + ' Salvare comunque?')) return;
  const acquaUsata = registro.categoria === 'trattamenti' ? leggiAcquaDalForm() : { ettolitriPerEttaro: null, ettolitriTotali: null };
  if (registro.categoria === 'trattamenti') {
    const avvisiRegistro = messaggiAvvisoForm({
      data: editingRow.data,
      terrenoId: editingRow.terrenoId,
      prodotti: rowsProdotti,
      ettolitriTotali: acquaUsata.ettolitriTotali,
      precedenti: passaggiOrticole(editingRow.trattamento && editingRow.trattamento.id),
      escludiId: editingRow.trattamento && editingRow.trattamento.id
    });
    await dateRaccolte();
    const conformitaSalva = valutaConformitaTrattamento({
      trattamento: {
        id: editingRow.trattamento && editingRow.trattamento.id,
        data: editingRow.data,
        terrenoId: editingRow.terrenoId,
        specieUsata: specieSchedaCorrente(),
        acquaEttolitriPerEttaro: acquaUsata.ettolitriPerEttaro
      },
      righe: rowsProdotti,
      precedenti: passaggiOrticole(editingRow.trattamento && editingRow.trattamento.id),
      dataRaccolta: dataRaccoltaRiga(editingRow, raccolteCache, editingRow.data),
      oggi: new Date(),
      ...legamiScheda(pacchettoSalva, anagraficaDi)
    });
    const avvisiUniti = messaggiUnici(avvisiRegistro.concat(testiSegnalati(conformitaSalva)));
    if (!chiediSalvaComunque(avvisiUniti, (testo) => window.confirm(testo))) return;
  }
  const anagrafe = document.getElementById('trattamento-superficie-anagrafe');
  const usaAnagrafe = !!(anagrafe && anagrafe.checked);
  if (usaAnagrafe) applySuperficieAnagrafe();
  const superficie = parseFloat(document.getElementById('trattamento-superficie').value);
  const { inferTipoTrattamentoColturaFromTipoLavoroNome } = await import(resolvePath('../../../core/config/trattamenti-lavoro-defaults.js'));
  const tipoEsistente = editingRow.trattamento && editingRow.trattamento.tipoTrattamento;
  const scaricoGroup = document.getElementById('trattamento-scarico-magazzino-group');
  const registra = scaricoGroup && scaricoGroup.style.display !== 'none'
    ? !!document.getElementById('trattamento-registra-scarico-magazzino')?.checked
    : undefined;
  const scelta = leggiCampagnaIdDalForm(document.getElementById('trattamento-ciclo'), cicloSync);
  if (!scelta.ok || !scelta.campagnaId) {
    alert(scelta.messaggio || 'Seleziona il ciclo campagna.');
    return;
  }
  try {
    await saveTrattamentoOrticole({
      id: document.getElementById('trattamento-id').value || null,
      campagnaId: scelta.campagnaId,
      terrenoId: editingRow.terrenoId,
      lavoroId: editingRow.lavoroId,
      attivitaId: editingRow.attivitaId,
      data: editingRow.data,
      tipoLavoro: editingRow.tipoLavoro,
      tipoTrattamento: tipoEsistente || inferTipoTrattamentoColturaFromTipoLavoroNome(editingRow.tipoLavoro),
      prodotti: rowsProdotti,
      superficieTrattata: Number.isFinite(superficie) ? arrotonda(superficie, 2) : null,
      superficieDaAnagrafeTerreno: usaAnagrafe,
      giorniCarenza: document.getElementById('trattamento-giorni-carenza').value,
      acquaEttolitriPerEttaro: acquaUsata.ettolitriPerEttaro,
      acquaEttolitriTotali: acquaUsata.ettolitriTotali,
      capacitaBotteHl: capacitaBotteHlDalFormTrattamento(),
      specieUsata: specieSchedaCorrente(),
      costoManodopera: document.getElementById('trattamento-costo-mano').value,
      costoMacchina: document.getElementById('trattamento-costo-macchina').value,
      note: document.getElementById('trattamento-note').value,
      condizioniMeteo: document.getElementById('trattamento-condizioni-meteo').value || null,
      coperturaTerreno: document.getElementById('trattamento-copertura-terreno').value,
      operatore: operatoreDaSalvareTrattamento({
        gruppoVisibile: !!(document.getElementById('trattamento-operatore-group') && document.getElementById('trattamento-operatore-group').style.display !== 'none'),
        valoreForm: leggiOperatoreDalForm(),
        operatoreEsistente: editingRow && editingRow.trattamento ? editingRow.trattamento.operatore : ''
      }),
      magazzinoMovimentoIds: editingRow.trattamento ? editingRow.trattamento.magazzinoMovimentoIds : [],
      ...campiFase3DaInviare(document, registro.categoria, campiFase3Visibili)
    }, Object.assign(
      registra === undefined ? {} : { registraScaricoMagazzino: registra },
      { categoriaRegistro: registro.categoria, lavoroId: editingRow.lavoroId || null }
    ));
    closeModal();
    await loadRighe();
  } catch (err) {
    console.error('[trattamenti]', err);
    alert(err.message || 'Errore nel salvataggio');
  }
}

function passaggiOrticole(escludiId) {
  return righe.filter((row) => row.trattamento && row.trattamento.id !== escludiId).flatMap((row) => {
    const t = row.trattamento;
    return (t.prodotti || []).map((p) => ({
      id: t.id,
      data: t.data || row.data,
      terrenoId: row.terrenoId,
      prodottoId: p.prodottoId,
      nome: p.prodotto
    }));
  });
}

async function confirmDelete(index) {
  if (registroFitosanitarioRidotto(registro.categoria, moduloTrattamentiAttivo)) return;
  const row = visible[index];
  if (!row || !row.trattamento || !row.trattamento.id) return;
  const verdict = registro.categoria === 'trattamenti'
    ? valutaCancellazioneRegistro(row.trattamento)
    : { consentita: true, messaggio: 'I movimenti di magazzino collegati restano.' };
  const domanda = verdict.messaggio + '\n\nEliminare i dati prodotto? Il lavoro o l\'attività nel diario restano.';
  if (!verdict.consentita) {
    if (!window.confirm(domanda + '\n\nConfermo di avere già esportato il registro.')) return;
  } else if (!window.confirm(domanda)) return;
  await deleteTrattamentoOrticole(row.trattamento.id, { exportConfermato: !verdict.consentita });
  await loadRighe();
}

async function loadRighe() {
  const loadingDiv = document.getElementById('loading');
  if (loadingDiv) loadingDiv.style.display = 'block';
  try {
    const data = await listRigheTrattamento({
      includeLavori: hasManodopera,
      categoria: registro.categoria
    });
    await loadProdottiAnagrafica();
    terreni = data.terreni || [];
    campagne = data.campagne || [];
    righe = data.righe || [];
    const emptyState = document.getElementById('empty-state');
    const avviso = emptyState && emptyState.querySelector('[data-load-error]');
    if (avviso) avviso.remove();
    populateFilters();
    applyFilters();
  } catch (err) {
    console.error(err);
    if (loadingDiv) loadingDiv.style.display = 'none';
    const emptyState = document.getElementById('empty-state');
    const table = document.getElementById('trattamenti-table');
    if (table) table.style.display = 'none';
    if (emptyState) {
      emptyState.style.display = 'block';
      let avviso = emptyState.querySelector('[data-load-error]');
      if (!avviso) {
        avviso = document.createElement('p');
        avviso.setAttribute('data-load-error', '');
        emptyState.appendChild(avviso);
      }
      avviso.textContent = 'Non riesco a caricare i dati. Ricarica la pagina.';
    }
  }
}

function setupEventListeners() {
  ['filter-terreno', 'filter-campagna', 'filter-anno'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', applyFilters);
  });
  const search = document.getElementById('filter-ricerca');
  if (search) search.addEventListener('input', applyFilters);
  const mostraArchiviati = document.getElementById('filter-mostra-archiviati');
  if (mostraArchiviati) {
    mostraArchiviati.addEventListener('change', () => {
      populateFilters();
      applyFilters();
    });
  }
  const resetBtn = document.getElementById('btn-reset-filtri');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      ['filter-terreno', 'filter-campagna', 'filter-anno', 'filter-ricerca'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
      applyFilters();
    });
  }
  bindAzioniLista(document.querySelector('.table-container'), {
    onEdit: (idx) => openModal(visible[idx]),
    onCompleta: (idx) => openModal(visible[idx]),
    onDelete: (idx) => confirmDelete(idx),
    onError: (err) => alert((err && err.message) || 'Non riesco ad aprire il trattamento.')
  });
  const form = document.getElementById('form-trattamento');
  if (form) form.addEventListener('submit', onSubmit);
  collegaRiepilogoFormTrattamento();
  const closeBtn = document.getElementById('btn-close-trattamento-modal');
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  const cancelBtn = document.getElementById('cancel-btn');
  if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
  bindAcquaCampi();
  const notaRegistro = document.getElementById('registro-nota');
  if (notaRegistro) notaRegistro.textContent = notaRegistroTesto();
  const btnCsv = document.getElementById('btn-export-registro-csv');
  const btnXml = document.getElementById('btn-export-registro-xml');
  if (btnCsv) btnCsv.addEventListener('click', () => esportaRegistroOrticole('csv'));
  if (btnXml) btnXml.addEventListener('click', () => esportaRegistroOrticole('xml'));
  const addProdotto = document.getElementById('btn-aggiungi-prodotto-trattamento');
  if (addProdotto) {
    addProdotto.addEventListener('click', () => {
      const rows = getProdottiRowsFromTable();
      rows.push({ prodottoId: null, prodotto: '', dosaggio: null, costo: 0 });
      renderProdottiTrattamento(rows);
    });
  }
  const superficie = document.getElementById('trattamento-superficie');
  if (superficie) superficie.addEventListener('input', () => ricalcolaQuantitaCostoProdotti());
  const anagrafe = document.getElementById('trattamento-superficie-anagrafe');
  if (anagrafe) {
    anagrafe.addEventListener('change', () => {
      if (anagrafe.checked) applySuperficieAnagrafe();
    });
  }
  window.__tonyTrattamentoCampoApi = {
    renderProdotti: renderProdottiTrattamento,
    getProdottiAnagrafica: () => listProdottiAnagrafica,
    syncSuperficieAnagrafeAfterTonyInject: async () => {
      const box = document.getElementById('trattamento-superficie-anagrafe');
      if (box) box.checked = true;
      applySuperficieAnagrafe();
    }
  };
}

async function bootRegistro() {
  publishOrticoleTableData({
    pageType: registro.pageType,
    summary: 'Caricamento dati in corso...',
    items: []
  });
  try {
    await window.GFVStandaloneReady;
  } catch (err) {
    console.error('[' + registro.log + '] Bootstrap failed:', err);
    throw err;
  }
  const firebaseServiceModule = await import(resolvePath('../../../core/services/firebase-service.js'));
  const tenantServiceModule = await import(resolvePath('../../../core/services/tenant-service.js'));
  const { getAuthInstance, getDb, onAuthStateChanged, getDoc, doc } = firebaseServiceModule;
    const { getCurrentTenantId, getCurrentTenant, initializeTenantService, hasModuleAccess } = tenantServiceModule;
  initializeTenantService();
  setupEventListeners();
  window.openOrticolaTrattamentoModal = openOrticolaTrattamentoModal;
  window.applyFilters = applyFilters;

  const auth = getAuthInstance();
  onAuthStateChanged(auth, async (user) => {
    if (!user) user = await resolveAuthUser(auth);
    utenteRegistroNome = user ? (user.displayName || user.email || user.uid) : '';
    if (!user) {
      window.location.href = await loginPageUrl(resolvePath('../../../core/auth/login-standalone.html'));
      return;
    }
    const db = getDb();
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    if (!userDoc.exists()) {
      window.location.href = await loginPageUrl(resolvePath('../../../core/auth/login-standalone.html'));
      return;
    }
    const tenantId = getCurrentTenantId();
    if (!tenantId) return;
    const tenant = await getCurrentTenant().catch(() => null);
    const modules = resolveEffectiveModules(tenant);
    hasManodopera = modules.some((item) => String(item || '').toLowerCase() === 'manodopera');
    if (!hasManodopera) {
      hasManodopera = await leggiManodoperaAttiva({
        hasModuleAccess,
        getCurrentTenant,
        getCurrentTenantId
      });
    }
    hasMagazzino = await hasModuleAccess('magazzino');
    if (registro.categoria === 'trattamenti') {
      moduloTrattamentiAttivo = await isModuloTrattamentiAttivoAsync();
      applicaSottotitoloPaginaTrattamenti(document, moduloTrattamentiAttivo);
      campiFase3Visibili = await campiFase3TrattamentiVisibiliAsync();
      await preparaCampiFase3NelForm(document, { visibile: campiFase3Visibili });
      collegaPatentinoOperatore(document, caricaPatentinoOperatore);
      if (!moduloTrattamentiAttivo) nascondiExportRegistro(document);
      const esitoExport = await esitoExportTrattamentiAsync();
      if (esitoExport === 'base' || esitoExport === 'registro') {
        const exportApi = {
          leggiRighe: () => visible,
          colturaDi: (row) => campagnaLabel(row),
          leggiMeta: () => metaExportBase(),
          onAvviso: (msg) => alert(msg)
        };
        const mod = await import('../../trattamenti/js/registro-export-file.js');
        if (esitoExport === 'base') await mod.collegaExportLavori(document, exportApi);
        else await mod.collegaExportRegistroSuPulsantiBase(document, exportApi);
      }
    }
    if (!modules.some((item) => String(item || '').toLowerCase() === 'orticole')) modules.push('orticole');
    if (!modules.some((item) => String(item || '').toLowerCase() === 'tony')) modules.push('tony');
    syncTonyModules(modules);
    await loadRighe();
    await apriModificaTrattamentoDaUrl();
  });
}

async function apriModificaTrattamentoDaUrl() {
  if (registro.categoria !== 'trattamenti') return;
  const recordId = leggiIdModificaTrattamento(window.location.search);
  if (!recordId) return;
  await eseguiAperturaModificaDaUrl({
    search: window.location.search,
    trovaIndice: (id) => (rigaPerTrattamentoId(righe, id) ? 0 : -1),
    apri: () => {
      const row = rigaPerTrattamentoId(righe, recordId);
      return row ? openModal(row) : undefined;
    },
    avvisa: (messaggio) => alert(messaggio),
    pulisci: () => pulisciParametriModificaTrattamento(window)
  });
}

export function initTrattamentiPage() {
  registro = REGISTRI.trattamenti;
  return bootRegistro();
}

export function initConcimazioniPage() {
  registro = REGISTRI.concimazioni;
  return bootRegistro();
}

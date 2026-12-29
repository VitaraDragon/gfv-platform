/**
 * Pagina statistiche orticole: sola lettura, per campagna.
 * @module modules/orticole/js/statistiche-page
 */

import { resolvePath } from '../../../core/js/gfv-path.js';
import { formatEuroIt, formatDecimaleIt } from '../../../shared/js/formato-quantita.js';
import { resolveEffectiveModules } from '../../../core/utils/module-access-resolver.js';
import { resolveAuthUser, loginPageUrl } from '../../../core/js/simulator-standalone-page.js';
import { publishOrticoleTableData } from './orticole-page-context.js';
import { caricaStatisticheOrticole } from '../services/statistiche-service.js';
import { totaliStatistiche } from '../models/OrticolaStatistiche.js';
import {
  etichettaCicloCampagna,
  opzioniFiltroCicliCampagna
} from '../models/OrticolaCampagna.js';
import { etichettaTerrenoStorico, terreniOperativi } from '../../../shared/js/terreno-archivio.js';
import { listMacchineSenzaTariffaIds } from '../../report/services/report-economici-aggregate.js';
import { hrefMacchineSenzaTariffa } from '../../report/services/report-macchine-shared.js';
import { readReportChartColors } from '../../report/js/report-chart-colors.js';
import { bindReportPeriodo } from '../../report/js/report-periodo-binder.js';
import { periodoIsoDaStato } from '../../../core/js/statistiche-periodo.js';
import { righeCampagneNelPeriodo } from '../../../shared/js/statistiche-campagne-periodo.js';

const HREF_GESTIONE_MACCHINE = resolvePath('../../../core/admin/gestione-macchine-standalone.html');

let terreni = [];
let righe = [];
let charts = {};
let tenantId = null;
let uid = null;
let periodoBinder = null;

function periodoCorrente() {
  const stato = periodoBinder ? periodoBinder.readStato() : { modo: 'agrarian' };
  return periodoIsoDaStato(stato);
}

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

function campagnaLabel(row) {
  if (!row) return '';
  return etichettaCicloCampagna(row);
}

function euro(value, partial = false) {
  if (value == null) return '—';
  const n = formatEuroIt(value);
  return partial ? `${n}*` : n;
}

function renderMacchineIncomplete(voci) {
  const el = document.getElementById('macchine-incomplete-links');
  if (!el) return;
  const ids = listMacchineSenzaTariffaIds(voci || []);
  if (!ids.length) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }
  const href = hrefMacchineSenzaTariffa(ids, HREF_GESTIONE_MACCHINE);
  el.style.display = 'block';
  el.innerHTML = `Costi macchine incompleti: ${ids.length} mezzi senza tariffa oraria — <a href="${href}">Parco Macchine</a>`;
}

function qli(value) {
  return value == null ? '—' : formatDecimaleIt(value, 2);
}

function syncTonyModules(modules) {
  if (window.Tony && typeof window.Tony.initContextWithModules === 'function') {
    window.Tony.initContextWithModules(modules);
    return;
  }
  if (typeof window.syncTonyModules === 'function') window.syncTonyModules(modules);
}

function fillSelect(el, options, placeholder) {
  if (!el) return;
  const current = el.value;
  el.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>` +
    options.map((opt) => `<option value="${escapeHtml(opt.value)}">${escapeHtml(opt.label)}</option>`).join('');
  if (current && Array.from(el.options).some((option) => option.value === current)) el.value = current;
}

function visibleRows() {
  const terrenoId = document.getElementById('filter-terreno')?.value || '';
  const campagnaId = document.getElementById('filter-campagna')?.value || '';
  return righeCampagneNelPeriodo(righe, periodoCorrente()).filter((row) => {
    if (terrenoId && row.terrenoId !== terrenoId) return false;
    if (campagnaId && row.id !== campagnaId) return false;
    return true;
  });
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function renderKpi(rows) {
  const tot = totaliStatistiche(rows);
  const macIds = listMacchineSenzaTariffaIds(tot.vociMacchineIncomplete || []);
  const partialMac = macIds.length > 0;
  setText('kpi-produzione', qli(tot.produzioneQli));
  setText('kpi-resa-effettiva', qli(tot.resaEffettivaQliHa));
  setText('kpi-resa-prevista', qli(tot.resaPrevistaMediaQliHa));
  setText('kpi-acqua', qli(tot.acquaM3));
  setText('kpi-costo', euro(tot.costoTotale, partialMac));
  setText('kpi-prodotti', euro(tot.costoProdotti));
  setText('kpi-lavori', euro((Number(tot.costoManodopera) || 0) + (Number(tot.costoMacchine) || 0), partialMac));
  renderMacchineIncomplete(tot.vociMacchineIncomplete || []);
}

function renderTable(rows) {
  const tbody = document.getElementById('statistiche-table-body');
  const emptyState = document.getElementById('empty-state');
  const loadingDiv = document.getElementById('loading');
  const table = document.getElementById('statistiche-table');
  if (loadingDiv) loadingDiv.style.display = 'none';
  const items = rows.map((row) => ({
    id: row.id,
    campagna: campagnaLabel(row),
    terreno: getTerrenoLabel(row.terrenoId),
    varieta: row.varieta || '',
    superficieEttari: row.superficieEttari,
    produzioneQli: row.produzioneQli,
    resaPrevistaQliHa: row.resaPrevistaQliHa,
    resaEffettivaQliHa: row.resaEffettivaQliHa,
    costoManodopera: row.costoManodopera,
    costoMacchine: row.costoMacchine,
    costoProdotti: row.costoProdotti,
    costoTotale: row.costoTotale,
    acquaM3: row.acquaM3
  }));
  publishOrticoleTableData({
    pageType: 'statistiche_orticole',
    summary: items.length
      ? `${items.length} campagne in statistica`
      : 'Nessuna campagna orticole',
    items
  });
  if (!rows.length) {
    if (tbody) tbody.innerHTML = '';
    if (table) table.style.display = 'none';
    if (emptyState) emptyState.style.display = 'block';
    return;
  }
  if (emptyState) emptyState.style.display = 'none';
  if (table) table.style.display = 'table';
  tbody.innerHTML = rows.map((row) => `<tr>
    <td>${escapeHtml(campagnaLabel(row) || '—')}</td>
    <td>${escapeHtml(getTerrenoLabel(row.terrenoId))}</td>
    <td>${qli(row.produzioneQli)}</td>
    <td>${qli(row.resaPrevistaQliHa)}</td>
    <td>${qli(row.resaEffettivaQliHa)}</td>
    <td>${qli(row.acquaM3)}</td>
    <td>${euro(row.costoManodopera)}</td>
    <td>${euro(row.costoMacchine, listMacchineSenzaTariffaIds(row.vociMacchineIncomplete || []).length > 0)}</td>
    <td>${euro(row.costoProdotti)}</td>
    <td>${euro(row.costoTotale, listMacchineSenzaTariffaIds(row.vociMacchineIncomplete || []).length > 0)}</td>
  </tr>`).join('');
}

function destroyCharts() {
  Object.keys(charts).forEach((key) => {
    if (charts[key] && typeof charts[key].destroy === 'function') charts[key].destroy();
  });
  charts = {};
}

function renderCharts(rows) {
  destroyCharts();
  if (typeof window.Chart !== 'function') return;
  const palette = readReportChartColors();
  const labels = rows.map((row) => campagnaLabel(row) || '—');
  const produzione = document.getElementById('chart-produzione');
  const rese = document.getElementById('chart-rese');
  const costi = document.getElementById('chart-costi');
  if (produzione) {
    charts.produzione = new window.Chart(produzione, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Quintali raccolti',
          data: rows.map((row) => row.produzioneQli || 0),
          backgroundColor: palette.prod
        }]
      },
      options: { responsive: true, plugins: { legend: { display: false } } }
    });
  }
  if (rese) {
    charts.rese = new window.Chart(rese, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Prevista', data: rows.map((row) => row.resaPrevistaQliHa || 0), backgroundColor: palette.mano },
          { label: 'Effettiva', data: rows.map((row) => row.resaEffettivaQliHa || 0), backgroundColor: palette.mac }
        ]
      },
      options: { responsive: true }
    });
  }
  if (costi) {
    const tot = totaliStatistiche(rows);
    charts.costi = new window.Chart(costi, {
      type: 'doughnut',
      data: {
        labels: ['Manodopera', 'Macchine', 'Prodotti'],
        datasets: [{
          data: [tot.costoManodopera, tot.costoMacchine, tot.costoProdotti],
          backgroundColor: [palette.mano, palette.mac, palette.prod]
        }]
      },
      options: { responsive: true }
    });
  }
}

function render() {
  const rows = visibleRows();
  renderKpi(rows);
  renderTable(rows);
  renderCharts(rows);
}

function populateFilters() {
  fillSelect(document.getElementById('filter-terreno'), terreniOperativi(terreni).map((t) => ({
    value: t.id,
    label: getTerrenoLabel(t.id)
  })), 'Tutti i terreni');
  const nelPeriodo = righeCampagneNelPeriodo(righe, periodoCorrente());
  const opzioniCicli = opzioniFiltroCicliCampagna({
    righe: nelPeriodo,
    campagne: nelPeriodo,
    getTerrenoLabel
  });
  fillSelect(document.getElementById('filter-campagna'), opzioniCicli, 'Tutti i cicli');
}

async function load() {
  const loadingDiv = document.getElementById('loading');
  if (loadingDiv) loadingDiv.style.display = 'block';
  const data = await caricaStatisticheOrticole();
  terreni = data.terreni || [];
  righe = data.righe || [];
  populateFilters();
  render();
}

export async function initStatistichePage() {
  publishOrticoleTableData({
    pageType: 'statistiche_orticole',
    summary: 'Caricamento dati in corso...',
    items: []
  });
  try {
    await window.GFVStandaloneReady;
  } catch (err) {
    console.error('[statistiche] Bootstrap failed:', err);
    throw err;
  }
  const firebaseServiceModule = await import(resolvePath('../../../core/services/firebase-service.js'));
  const tenantServiceModule = await import(resolvePath('../../../core/services/tenant-service.js'));
  const { getAuthInstance, getDb, onAuthStateChanged, getDoc, doc } = firebaseServiceModule;
  const { getCurrentTenantId, getCurrentTenant, initializeTenantService } = tenantServiceModule;
  initializeTenantService();
  periodoBinder = bindReportPeriodo({
    pageId: 'statistiche',
    els: {
      selMode: document.getElementById('filter-modo-periodo'),
      selYear: document.getElementById('filter-anno-moduli'),
      groupYear: document.getElementById('group-year'),
      groupFrom: document.getElementById('group-from'),
      groupTo: document.getElementById('group-to'),
      dateFrom: document.getElementById('date-from'),
      dateTo: document.getElementById('date-to'),
      periodLabel: document.getElementById('period-label')
    },
    getAuthIds: () => ({ tenantId, uid }),
    onPeriodChange: () => {
      populateFilters();
      render();
    },
    formatLabel: (b) => b.label
  });
  ['filter-terreno', 'filter-campagna'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', render);
  });
  const resetBtn = document.getElementById('btn-reset-filtri');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      ['filter-terreno', 'filter-campagna'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
      render();
    });
  }
  window.applyFilters = render;

  const auth = getAuthInstance();
  onAuthStateChanged(auth, async (user) => {
    if (!user) user = await resolveAuthUser(auth);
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
    if (!getCurrentTenantId()) return;
    const tenant = await getCurrentTenant().catch(() => null);
    const modules = resolveEffectiveModules(tenant);
    if (!modules.some((item) => String(item || '').toLowerCase() === 'orticole')) modules.push('orticole');
    if (!modules.some((item) => String(item || '').toLowerCase() === 'tony')) modules.push('tony');
    syncTonyModules(modules);
    tenantId = getCurrentTenantId();
    uid = user.uid;
    periodoBinder.applyStorageAfterAuth();
    await load();
  });
}

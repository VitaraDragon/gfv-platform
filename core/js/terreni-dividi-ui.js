/**
 * UI «Dividi terreno» sulla scheda mappa Terreni.
 * @module core/js/terreni-dividi-ui
 */

import {
  dividiPoligonoConLinea,
  MESSAGGIO_LINEA_NON_TAGLIA,
  MESSAGGIO_CONFERMA_DIVIDI
} from '../services/terreno-dividi.js';
import { dividiTerreno } from '../services/terreni-service.js';
import { formatDecimaleIt } from '../../shared/js/formato-quantita.js';

let deps = {
  getState: () => ({}),
  canManage: false,
  showAlert: () => {},
  reloadTerreni: async () => {},
  closeModal: () => {},
  getColtureOptionsHtml: () => '<option value="">—</option>'
};

let mode = {
  active: false,
  line: [],
  linePolyline: null,
  previewPolys: [],
  clickListener: null,
  parti: null,
  busy: false
};

/**
 * @param {object} options
 */
export function initDividiTerrenoUi(options = {}) {
  deps = { ...deps, ...options };
  const btn = document.getElementById('btn-dividi-terreno');
  const annulla = document.getElementById('btn-dividi-annulla');
  const rifai = document.getElementById('btn-dividi-rifai');
  if (btn) btn.addEventListener('click', () => startDividi());
  if (annulla) annulla.addEventListener('click', () => stopDividi({ silent: true }));
  if (rifai) rifai.addEventListener('click', () => rifaiLinea());
}

/**
 * Mostra/nasconde il pulsante in base al terreno aperto.
 * @param {object|null} terreno
 */
export function updateDividiButtonVisibility(terreno) {
  const btn = document.getElementById('btn-dividi-terreno');
  if (!btn) return;
  const ok =
    deps.canManage &&
    terreno &&
    !terreno.clienteId &&
    terreno.stato !== 'archiviato' &&
    Array.isArray(terreno.polygonCoords) &&
    terreno.polygonCoords.length >= 3;
  btn.style.display = ok ? '' : 'none';
  if (!ok && mode.active) stopDividi({ silent: true });
}

function getTerrenoCorrente() {
  const state = deps.getState() || {};
  const id = state.currentTerrenoId;
  if (!id) return null;
  return (state.terreni || []).find((t) => t.id === id) || null;
}

function startDividi() {
  const terreno = getTerrenoCorrente();
  if (!terreno) {
    deps.showAlert('Apri prima un terreno con la mappa disegnata.', 'warning');
    return;
  }
  const state = deps.getState() || {};
  if (!state.map || typeof google === 'undefined' || !google.maps) {
    deps.showAlert('La mappa non è pronta.', 'warning');
    return;
  }

  stopDividi({ silent: true });
  mode.active = true;
  mode.line = [];
  mode.parti = null;
  setDividiControls(true);
  setInfo(
    "Tocca la mappa per tracciare una linea che attraversa tutto il terreno, da un bordo all'altro. Servono almeno due punti."
  );

  mode.clickListener = state.map.addListener('click', (e) => {
    if (!mode.active || mode.busy) return;
    const lat = e.latLng.lat();
    const lng = e.latLng.lng();
    mode.line.push({ lat, lng });
    drawLine();
    if (mode.line.length >= 2) {
      trySplit(terreno);
    }
  });
}

function rifaiLinea() {
  clearPreview();
  mode.line = [];
  mode.parti = null;
  drawLine();
  setInfo(
    "Tocca la mappa per tracciare una linea che attraversa tutto il terreno, da un bordo all'altro. Servono almeno due punti."
  );
}

/**
 * @param {{ silent?: boolean }} [opts]
 */
export function stopDividi(opts = {}) {
  mode.active = false;
  mode.busy = false;
  mode.parti = null;
  mode.line = [];
  if (mode.clickListener) {
    try {
      google.maps.event.removeListener(mode.clickListener);
    } catch (_) {}
    mode.clickListener = null;
  }
  clearPreview();
  drawLine();
  setDividiControls(false);
  if (!opts.silent) setInfo('');
  else {
    const el = document.getElementById('dividi-preview-info');
    if (el) {
      el.style.display = 'none';
      el.innerHTML = '';
    }
  }
}

function setDividiControls(on) {
  const annulla = document.getElementById('btn-dividi-annulla');
  const rifai = document.getElementById('btn-dividi-rifai');
  const draw = document.getElementById('btn-draw');
  const dividi = document.getElementById('btn-dividi-terreno');
  if (annulla) annulla.style.display = on ? '' : 'none';
  if (rifai) rifai.style.display = on ? '' : 'none';
  if (draw) draw.style.display = on ? 'none' : '';
  if (dividi && on) dividi.style.display = 'none';
  if (dividi && !on) updateDividiButtonVisibility(getTerrenoCorrente());
}

function setInfo(htmlOrText) {
  const el = document.getElementById('dividi-preview-info');
  if (!el) return;
  if (!htmlOrText) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }
  el.style.display = 'block';
  el.innerHTML = htmlOrText;
}

function drawLine() {
  const state = deps.getState() || {};
  if (mode.linePolyline) {
    try {
      mode.linePolyline.setMap(null);
    } catch (_) {}
    mode.linePolyline = null;
  }
  if (!state.map || mode.line.length < 1 || typeof google === 'undefined') return;
  mode.linePolyline = new google.maps.Polyline({
    path: mode.line,
    strokeColor: '#ffffff',
    strokeOpacity: 1,
    strokeWeight: 3,
    map: state.map,
    zIndex: 50
  });
}

function clearPreview() {
  mode.previewPolys.forEach((p) => {
    try {
      p.setMap(null);
    } catch (_) {}
  });
  mode.previewPolys = [];
}

async function trySplit(terreno) {
  mode.busy = true;
  try {
    const result = await dividiPoligonoConLinea(terreno.polygonCoords, mode.line);
    if (!result.ok) {
      mode.parti = null;
      clearPreview();
      setInfo(
        `<p style="color:#b00020;margin:0 0 8px;">${escapeHtml(result.error || MESSAGGIO_LINEA_NON_TAGLIA)}</p>` +
          '<p style="margin:0;font-size:13px;">Aggiungi punti o usa «Rifai la linea».</p>'
      );
      return;
    }
    mode.parti = result.parti;
    showPartiPreview(result.parti);
    renderConfirmForm(terreno, result.parti);
  } catch (err) {
    console.error('Dividi terreno preview:', err);
    setInfo(`<p style="color:#b00020;">${escapeHtml(err.message || MESSAGGIO_LINEA_NON_TAGLIA)}</p>`);
  } finally {
    mode.busy = false;
  }
}

function showPartiPreview(parti) {
  clearPreview();
  const state = deps.getState() || {};
  if (!state.map || typeof google === 'undefined') return;
  const colors = ['#2E8B57', '#1E90FF'];
  parti.forEach((parte, i) => {
    const poly = new google.maps.Polygon({
      paths: parte.polygonCoords.map((c) => ({ lat: c.lat, lng: c.lng })),
      strokeColor: colors[i % 2],
      strokeWeight: 2,
      fillColor: colors[i % 2],
      fillOpacity: 0.35,
      map: state.map,
      zIndex: 40
    });
    mode.previewPolys.push(poly);
  });
}

function renderConfirmForm(terreno, parti) {
  const [grande, nuova] = parti;
  const coltureOpts = deps.getColtureOptionsHtml
    ? deps.getColtureOptionsHtml(terreno.coltura || '')
    : `<option value="${escapeAttr(terreno.coltura || '')}" selected>${escapeHtml(terreno.coltura || '—')}</option>`;

  setInfo(`
    <p style="margin:0 0 8px;"><strong>Due parti:</strong>
      ${formatDecimaleIt(grande.superficieHa, 4)} ha e ${formatDecimaleIt(nuova.superficieHa, 4)} ha
    </p>
    <div class="pcg-row-controls" style="display:flex;flex-wrap:wrap;gap:12px;margin-bottom:8px;">
      <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">Parte che resta (la più grande)
        <input type="text" id="dividi-nome-grande" value="${escapeAttr(terreno.nome || '')}">
      </label>
      <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">Coltura / varietà
        <select id="dividi-coltura-grande">${coltureOpts}</select>
      </label>
      <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">Parte nuova — nome
        <input type="text" id="dividi-nome-nuovo" value="" placeholder="Nome della parte nuova">
      </label>
      <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">Coltura / varietà
        <select id="dividi-coltura-nuova">${coltureOpts}</select>
      </label>
    </div>
    <button type="button" class="btn btn-success" id="dividi-conferma-btn">Conferma divisione</button>
  `);

  const colNuova = document.getElementById('dividi-coltura-nuova');
  if (colNuova) colNuova.value = '';

  const confirmBtn = document.getElementById('dividi-conferma-btn');
  if (confirmBtn) {
    confirmBtn.addEventListener('click', () => confirmDividi(terreno));
  }
}

async function confirmDividi(terreno) {
  if (mode.busy || !mode.parti || mode.parti.length < 2) return;
  const nomeGrande = (document.getElementById('dividi-nome-grande') || {}).value || '';
  const nomeNuovo = ((document.getElementById('dividi-nome-nuovo') || {}).value || '').trim();
  const colturaGrande = (document.getElementById('dividi-coltura-grande') || {}).value || null;
  const colturaNuova = (document.getElementById('dividi-coltura-nuova') || {}).value || null;

  if (!nomeNuovo) {
    deps.showAlert('Dai un nome alla parte nuova.', 'warning');
    return;
  }

  const { showConfirmDialog } = await import('../../shared/js/confirm-dialog.js');
  const ok = await showConfirmDialog({
    title: 'Dividi terreno',
    message: MESSAGGIO_CONFERMA_DIVIDI,
    confirmLabel: 'Conferma',
    cancelLabel: 'Annulla'
  });
  if (!ok) return;

  mode.busy = true;
  try {
    await dividiTerreno(terreno.id, {
      linePoints: mode.line.slice(),
      nomeGrande: nomeGrande.trim() || terreno.nome,
      colturaGrande: colturaGrande || null,
      nomeNuovo,
      colturaNuova: colturaNuova || null
    });
    deps.showAlert('Terreno diviso. La parte nuova è pronta in elenco.', 'success');
    stopDividi({ silent: true });
    if (deps.closeModal) deps.closeModal();
    if (deps.reloadTerreni) await deps.reloadTerreni();
  } catch (err) {
    console.error('Dividi terreno save:', err);
    deps.showAlert(err.message || 'Divisione non riuscita.', 'error');
  } finally {
    mode.busy = false;
  }
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(s) {
  return escapeHtml(s).replace(/'/g, '&#39;');
}

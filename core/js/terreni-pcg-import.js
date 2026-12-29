/**
 * UI: porta dentro il piano colturale del CAA (pagina Terreni).
 * @module core/js/terreni-pcg-import
 */

import {
  preparaImportPcg,
  applyProposteImport,
  AZIONE_NUOVO,
  AZIONE_ABBINA,
  AZIONE_ABBINA_PIU,
  AZIONE_IGNORA,
  AZIONE_CONTROLLA,
  trovaIncompletiSenzaTerreno,
  contaRiepilogoProposte,
  testoRiepilogoProposte,
  messaggioAppezzamentiSenzaTerreno,
  messaggioSuggerimentoDividiTerreno,
  elencoTerrenoIds,
  testoAppezzamentoCopreTerreni,
  isAzioneAbbina
} from '../services/pcg-import/index.js';
import { formatDecimaleIt } from '../../shared/js/formato-quantita.js';

let state = {
  proposte: [],
  appezzamenti: [],
  previewMap: null,
  previewPolygons: [],
  busy: false
};

/**
 * @param {object} deps
 * @param {() => Array} deps.getTerreni
 * @param {() => Array} [deps.getColture]
 * @param {() => Promise<void>} [deps.reloadTerreni]
 * @param {(msg: string, type?: string) => void} [deps.showAlert]
 * @param {boolean} [deps.canManage]
 */
export function initPcgImportUi(deps = {}) {
  const btn = document.getElementById('pcg-import-button');
  const modal = document.getElementById('pcg-import-modal');
  if (!btn || !modal) return;

  if (deps.canManage === false) {
    btn.style.display = 'none';
    return;
  }
  btn.style.display = '';

  btn.addEventListener('click', () => openModal(deps));
  modal.querySelectorAll('[data-pcg-close]').forEach((el) => {
    el.addEventListener('click', () => closeModal());
  });

  const pianoInput = document.getElementById('pcg-piano-file');
  const partInput = document.getElementById('pcg-particelle-file');
  const analyzeBtn = document.getElementById('pcg-analyze-button');
  const confirmBtn = document.getElementById('pcg-confirm-button');

  if (analyzeBtn) {
    analyzeBtn.addEventListener('click', () => analyzeFiles(deps, pianoInput, partInput));
  }
  if (confirmBtn) {
    confirmBtn.addEventListener('click', () => confirmImport(deps));
  }
}

function openModal(deps) {
  const modal = document.getElementById('pcg-import-modal');
  if (!modal) return;
  resetUi();
  modal.classList.add('active');
  modal.style.display = 'flex';
  // Prefetch lib in background
  import('../services/pcg-import/pcg-vendor.js')
    .then((m) => Promise.all([m.loadProj4(), m.loadShpjs()]))
    .catch(() => {});
}

function closeModal() {
  const modal = document.getElementById('pcg-import-modal');
  if (modal) {
    modal.classList.remove('active');
    modal.style.display = 'none';
  }
  clearPreviewMap();
}

function resetUi() {
  state.proposte = [];
  state.appezzamenti = [];
  state.busy = false;
  const list = document.getElementById('pcg-rows');
  if (list) list.innerHTML = '';
  const summary = document.getElementById('pcg-summary');
  if (summary) summary.textContent = '';
  const err = document.getElementById('pcg-error');
  if (err) {
    err.textContent = '';
    err.style.display = 'none';
  }
  const confirmBtn = document.getElementById('pcg-confirm-button');
  if (confirmBtn) confirmBtn.disabled = true;
  const pianoInput = document.getElementById('pcg-piano-file');
  const partInput = document.getElementById('pcg-particelle-file');
  if (pianoInput) pianoInput.value = '';
  if (partInput) partInput.value = '';
  clearPreviewMap();
}

function setError(msg) {
  const err = document.getElementById('pcg-error');
  if (!err) return;
  err.textContent = msg || '';
  err.style.display = msg ? 'block' : 'none';
}

async function analyzeFiles(deps, pianoInput, partInput) {
  if (state.busy) return;
  setError('');
  const pianoFile = pianoInput && pianoInput.files && pianoInput.files[0];
  if (!pianoFile) {
    setError('Scegli prima il file del piano colturale che ti ha dato il CAA.');
    return;
  }

  state.busy = true;
  const analyzeBtn = document.getElementById('pcg-analyze-button');
  if (analyzeBtn) {
    analyzeBtn.disabled = true;
    analyzeBtn.textContent = 'Sto leggendo il piano…';
  }

  try {
    const terreni = (deps.getTerreni && deps.getTerreni()) || [];
    const colture = (deps.getColture && deps.getColture()) || [];
    const partFile = partInput && partInput.files && partInput.files[0];

    const result = await preparaImportPcg({
      pianoFile,
      pianoFileName: pianoFile.name,
      particelleFile: partFile || null,
      particelleFileName: partFile ? partFile.name : undefined,
      terreniGfv: terreni,
      colture
    });

    state.appezzamenti = result.appezzamenti;
    state.proposte = result.proposte;
    renderRows(deps);
    renderPreviewMap(deps);
    const confirmBtn = document.getElementById('pcg-confirm-button');
    if (confirmBtn) confirmBtn.disabled = false;
    updateSummary();
  } catch (err) {
    console.error('PCG import analyze:', err);
    setError(err.message || 'Non riesco a leggere il file del piano colturale.');
    state.proposte = [];
    const confirmBtn = document.getElementById('pcg-confirm-button');
    if (confirmBtn) confirmBtn.disabled = true;
  } finally {
    state.busy = false;
    if (analyzeBtn) {
      analyzeBtn.disabled = false;
      analyzeBtn.textContent = 'Prepara l’elenco';
    }
  }
}

function terreniAziendali(deps) {
  return ((deps.getTerreni && deps.getTerreni()) || []).filter(
    (t) => t && !t.clienteId && t.stato !== 'archiviato'
  );
}

function optionsAzione(azione) {
  const abbinaSelected =
    azione === AZIONE_ABBINA ||
    azione === AZIONE_ABBINA_PIU ||
    azione === AZIONE_CONTROLLA;
  const labelAbbina =
    azione === AZIONE_ABBINA_PIU ? 'abbina a più terreni' : 'abbina a un terreno';
  return [
    `<option value="${AZIONE_NUOVO}" ${azione === AZIONE_NUOVO ? 'selected' : ''}>nuovo terreno da creare</option>`,
    `<option value="${azione === AZIONE_ABBINA_PIU ? AZIONE_ABBINA_PIU : AZIONE_ABBINA}" ${abbinaSelected ? 'selected' : ''}>${labelAbbina}</option>`,
    `<option value="${AZIONE_IGNORA}" ${azione === AZIONE_IGNORA ? 'selected' : ''}>da ignorare</option>`
  ].join('');
}

/**
 * Caselle UI (anche vuote) per scegliere i terreni della riga.
 * @param {object} p
 * @returns {string[]}
 */
function getTerrenoSlots(p) {
  if (Array.isArray(p.terrenoSlots) && p.terrenoSlots.length > 0) {
    return p.terrenoSlots.map((id) => (id ? String(id) : ''));
  }
  const ids = elencoTerrenoIds(p);
  return ids.length > 0 ? ids.slice() : [''];
}

function renderTerrenoSelects(p, terreni) {
  const slots = getTerrenoSlots(p);
  const rows = slots
    .map((selectedId, slotIdx) => {
      const usedElsewhere = new Set(slots.filter((id, i) => i !== slotIdx && id));
      const opts = [
        `<option value="">— scegli —</option>`,
        ...terreni.map((t) => {
          const id = String(t.id);
          if (usedElsewhere.has(id) && id !== String(selectedId || '')) {
            return '';
          }
          const sel = String(selectedId || '') === id ? 'selected' : '';
          return `<option value="${escapeAttr(id)}" ${sel}>${escapeHtml(t.nome || id)}</option>`;
        })
      ]
        .filter(Boolean)
        .join('');
      const removeBtn =
        slots.length > 1
          ? `<button type="button" class="btn btn-secondary pcg-remove-terreno" data-pcg-slot="${slotIdx}" title="Togli questo terreno">×</button>`
          : '';
      return `<div class="pcg-terreno-slot" data-pcg-slot="${slotIdx}">
        <select data-pcg-field="terrenoId" data-pcg-slot="${slotIdx}">${opts}</select>
        ${removeBtn}
      </div>`;
    })
    .join('');

  return `
    <div class="pcg-abbina-list">
      ${rows}
      <button type="button" class="btn btn-secondary pcg-add-terreno">+ aggiungi un altro terreno</button>
    </div>`;
}

function renderRows(deps) {
  const container = document.getElementById('pcg-rows');
  if (!container) return;
  const terreni = terreniAziendali(deps);

  container.innerHTML = state.proposte
    .map((p, idx) => {
      const checked = p.selezionato ? 'checked' : '';
      const azione = p.azione || AZIONE_NUOVO;
      const showAbbina = isAzioneAbbina(p);
      const showNuovo = azione === AZIONE_NUOVO;
      const badge = escapeHtml(p.etichettaProposta || '');

      return `
        <div class="pcg-row" data-pcg-idx="${idx}">
          <label class="pcg-check">
            <input type="checkbox" data-pcg-field="selezionato" ${checked}>
          </label>
          <div class="pcg-row-main">
            <div class="pcg-row-title">
              <strong>Appezzamento ${escapeHtml(p.idAppezzamento || String(idx + 1))}</strong>
              <span class="pcg-badge">${badge}</span>
            </div>
            <div class="pcg-row-meta">
              ${escapeHtml(testoColturaAnteprimaPcg(p))}
              · ${formatDecimaleIt(Number(p.superficieGrafica) || 0, 4)} ha
              ${p.comuneCatastale ? ` · ${escapeHtml(String(p.comuneCatastale))}` : ''}
              ${p.foglio != null ? ` · fg. ${escapeHtml(formatCatasto(p.foglio))}` : ''}
              ${p.particella != null ? ` part. ${escapeHtml(formatCatasto(p.particella))}` : ''}
            </div>
            <div class="pcg-row-controls">
              <label>Cosa fare
                <select data-pcg-field="azione">${optionsAzione(azione)}</select>
              </label>
              <div class="pcg-abbina" style="display:${showAbbina ? 'flex' : 'none'}">
                <span class="pcg-abbina-label">Terreno</span>
                ${renderTerrenoSelects(p, terreni)}
              </div>
              <label class="pcg-nuovo" style="display:${showNuovo ? 'flex' : 'none'}">Nome
                <input type="text" data-pcg-field="nome" value="${escapeAttr(p.nome || p.nomeProposto || '')}">
              </label>
            </div>
            <div class="pcg-overwrite" style="display:${showAbbina ? 'flex' : 'none'}">
              <label><input type="checkbox" data-pcg-field="overwriteNome" ${p.overwriteNome ? 'checked' : ''}> sostituisci anche il nome</label>
              <label class="pcg-overwrite-superficie" style="display:${getTerrenoSlots(p).length > 1 ? 'none' : 'flex'}"><input type="checkbox" data-pcg-field="overwriteSuperficie" ${p.overwriteSuperficie ? 'checked' : ''}> sostituisci anche la superficie</label>
              <label><input type="checkbox" data-pcg-field="overwriteConfine" ${p.overwriteConfine ? 'checked' : ''}> sostituisci anche i confini</label>
            </div>
          </div>
        </div>`;
    })
    .join('');

  container.querySelectorAll('.pcg-row').forEach((row) => {
    bindRowEvents(row, deps);
  });
}

function bindRowEvents(row, deps) {
  row.querySelectorAll('[data-pcg-field]').forEach((el) => {
    el.addEventListener('change', () => onRowChange(row, deps));
    if (el.tagName === 'INPUT' && el.type === 'text') {
      el.addEventListener('input', () => onRowChange(row, deps));
    }
  });
  const addBtn = row.querySelector('.pcg-add-terreno');
  if (addBtn) {
    addBtn.addEventListener('click', () => {
      const idx = Number(row.getAttribute('data-pcg-idx'));
      const p = state.proposte[idx];
      if (!p) return;
      const slots = getTerrenoSlots(p);
      slots.push('');
      syncTerrenoIds(p, slots, deps);
      renderRows(deps);
      updateSummary();
    });
  }
  row.querySelectorAll('.pcg-remove-terreno').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(row.getAttribute('data-pcg-idx'));
      const p = state.proposte[idx];
      if (!p) return;
      const slot = Number(btn.getAttribute('data-pcg-slot'));
      const slots = getTerrenoSlots(p);
      if (slots.length <= 1) return;
      slots.splice(slot, 1);
      syncTerrenoIds(p, slots, deps);
      renderRows(deps);
      updateSummary();
    });
  });
}

/**
 * Aggiorna slot UI (anche vuoti) e terrenoIds (solo scelti).
 * @param {object} p
 * @param {string[]} ids
 * @param {object} deps
 */
function syncTerrenoIds(p, ids, deps) {
  const terreni = terreniAziendali(deps);
  const byId = new Map(terreni.map((t) => [String(t.id), t]));
  const slots = [];
  const seen = new Set();
  for (const raw of ids) {
    const id = raw ? String(raw) : '';
    if (!id) {
      slots.push('');
      continue;
    }
    if (seen.has(id)) continue;
    seen.add(id);
    slots.push(id);
  }
  if (slots.length === 0) slots.push('');
  p.terrenoSlots = slots;
  const filled = slots.filter(Boolean);
  p.terrenoIds = filled;
  p.terrenoId = filled[0] || null;
  p.terrenoNomi = filled.map((id) => (byId.get(id) && byId.get(id).nome) || id);
  p.terrenoNome = p.terrenoNomi[0] || null;
  if (slots.length > 1) {
    p.overwriteSuperficie = false;
  }
  if (filled.length > 1) {
    p.azione = AZIONE_ABBINA_PIU;
    p.etichettaProposta = testoAppezzamentoCopreTerreni(p.terrenoNomi);
  } else if (filled.length === 1) {
    if (p.azione === AZIONE_ABBINA_PIU || p.azione === AZIONE_CONTROLLA) {
      p.azione = AZIONE_ABBINA;
    }
    p.etichettaProposta = `già presente: ${p.terrenoNome}`;
  } else if (isAzioneAbbina(p)) {
    p.etichettaProposta =
      p.azione === AZIONE_ABBINA_PIU || slots.length > 1
        ? 'abbina a più terreni'
        : 'da controllare';
  }
}

function onRowChange(row, deps) {
  const idx = Number(row.getAttribute('data-pcg-idx'));
  const p = state.proposte[idx];
  if (!p) return;

  const get = (field) => row.querySelector(`[data-pcg-field="${field}"]`);
  const sel = get('selezionato');
  const azioneEl = get('azione');
  const nomeEl = get('nome');

  p.selezionato = !!(sel && sel.checked);
  const prevAzione = p.azione;
  p.azione = azioneEl ? azioneEl.value : p.azione;
  if (p.azione === AZIONE_IGNORA) p.selezionato = false;
  if (sel && p.azione === AZIONE_IGNORA) sel.checked = false;

  if (
    (p.azione === AZIONE_ABBINA || p.azione === AZIONE_ABBINA_PIU) &&
    prevAzione !== p.azione &&
    elencoTerrenoIds(p).length === 0
  ) {
    // lascia slots vuoti
  }

  const slotSelects = row.querySelectorAll('select[data-pcg-field="terrenoId"]');
  if (slotSelects.length) {
    const ids = Array.from(slotSelects).map((el) => el.value || '');
    syncTerrenoIds(p, ids, deps);
  }

  if (nomeEl) p.nome = nomeEl.value;

  const owN = get('overwriteNome');
  const owS = get('overwriteSuperficie');
  const owC = get('overwriteConfine');
  if (owN) p.overwriteNome = !!owN.checked;
  if (owS) p.overwriteSuperficie = !!owS.checked;
  if (owC) p.overwriteConfine = !!owC.checked;

  const showAbbina = isAzioneAbbina(p);
  const showNuovo = p.azione === AZIONE_NUOVO;
  const multiSlot = getTerrenoSlots(p).length > 1;
  if (multiSlot) {
    p.overwriteSuperficie = false;
    if (owS) owS.checked = false;
  }
  const abbina = row.querySelector('.pcg-abbina');
  const nuovo = row.querySelector('.pcg-nuovo');
  const overwrite = row.querySelector('.pcg-overwrite');
  const owSupLabel = row.querySelector('.pcg-overwrite-superficie');
  if (abbina) abbina.style.display = showAbbina ? 'flex' : 'none';
  if (nuovo) nuovo.style.display = showNuovo ? 'flex' : 'none';
  if (overwrite) overwrite.style.display = showAbbina ? 'flex' : 'none';
  if (owSupLabel) owSupLabel.style.display = multiSlot ? 'none' : 'flex';

  // Aggiorna badge
  const badge = row.querySelector('.pcg-badge');
  if (badge) {
    if (p.azione === AZIONE_IGNORA) badge.textContent = 'da ignorare';
    else if (p.azione === AZIONE_NUOVO) badge.textContent = 'nuovo terreno da creare';
    else if (elencoTerrenoIds(p).length > 1) {
      badge.textContent = testoAppezzamentoCopreTerreni(p.terrenoNomi);
    } else if (p.terrenoNome) badge.textContent = `già presente: ${p.terrenoNome}`;
    else if (p.azione === AZIONE_ABBINA_PIU) badge.textContent = 'abbina a più terreni';
    else badge.textContent = 'da controllare';
  }

  // Se è cambiata l'azione verso/da abbina, ricostruisci i select (evita slot stale)
  if (prevAzione !== p.azione) {
    renderRows(deps);
    updateSummary();
    return;
  }

  if (!isRigaIncompleta(p)) {
    row.classList.remove('pcg-row-incomplete');
  }

  updateSummary();
}

function updateSummary() {
  const summary = document.getElementById('pcg-summary');
  if (!summary) return;
  summary.textContent = testoRiepilogoProposte(contaRiepilogoProposte(state.proposte));
}

/**
 * Avviso a comparsa (sopra tutto), un solo pulsante «Ho capito».
 * Usa il dialogo di conferma dell'app nascondendo Annulla solo per questo passaggio.
 * @param {string} message
 */
async function showBlockAlert(message) {
  const { showConfirmDialog } = await import('../../shared/js/confirm-dialog.js');
  let cancelBtn = null;
  let prevDisplay = '';
  try {
    await showConfirmDialog({
      title: 'Non posso ancora salvare',
      message,
      confirmLabel: 'Ho capito',
      icon: '⚠️',
      prepare: () => {
        cancelBtn = document.getElementById('gfv-confirm-cancel');
        if (cancelBtn) {
          prevDisplay = cancelBtn.style.display;
          cancelBtn.style.display = 'none';
        }
        const ok = document.getElementById('gfv-confirm-ok');
        if (ok) ok.focus();
      }
    });
  } finally {
    cancelBtn = document.getElementById('gfv-confirm-cancel');
    if (cancelBtn) cancelBtn.style.display = prevDisplay || '';
  }
}

function clearIncompleteHighlights() {
  document.querySelectorAll('#pcg-rows .pcg-row.pcg-row-incomplete').forEach((el) => {
    el.classList.remove('pcg-row-incomplete');
  });
}

/**
 * Evidenzia le righe incomplete e scorri sulla prima.
 * @param {Array<object>} incompleti
 */
function highlightIncompleteRows(incompleti) {
  clearIncompleteHighlights();
  const ids = new Set(
    (incompleti || []).map((p) => state.proposte.indexOf(p)).filter((i) => i >= 0)
  );
  let firstEl = null;
  document.querySelectorAll('#pcg-rows .pcg-row').forEach((row) => {
    const idx = Number(row.getAttribute('data-pcg-idx'));
    if (!ids.has(idx)) return;
    row.classList.add('pcg-row-incomplete');
    if (!firstEl) firstEl = row;
  });
  if (firstEl && typeof firstEl.scrollIntoView === 'function') {
    firstEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function isRigaIncompleta(p) {
  return p && p.selezionato && isAzioneAbbina(p) && elencoTerrenoIds(p).length === 0;
}

async function confirmImport(deps) {
  if (state.busy || !state.proposte.length) return;

  const incompleti = trovaIncompletiSenzaTerreno(state.proposte);
  if (incompleti.length) {
    setError('');
    const msg = messaggioAppezzamentiSenzaTerreno(incompleti);
    await showBlockAlert(msg);
    highlightIncompleteRows(incompleti);
    return;
  }

  state.busy = true;
  const confirmBtn = document.getElementById('pcg-confirm-button');
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Sto salvando…';
  }
  setError('');
  clearIncompleteHighlights();

  try {
    const avevaNuovi = state.proposte.some(
      (p) => p && p.selezionato && p.azione === AZIONE_NUOVO
    );
    const result = await applyProposteImport(state.proposte);
    if (deps.reloadTerreni) await deps.reloadTerreni();

    const parti = [];
    parti.push(`${result.creati} terreni creati`);
    parti.push(`${result.abbinati} abbinati`);
    parti.push(`${result.ignorati} lasciati stare`);
    let msg = `Fatto: ${parti.join(', ')}.`;
    if (avevaNuovi && result.creati > 0) {
      msg += ` ${messaggioSuggerimentoDividiTerreno()}`;
    }
    if (result.errori && result.errori.length) {
      const errMsg =
        result.errori[0].messaggio ||
        'Qualche riga non è stata salvata. Controlla e riprova.';
      await showBlockAlert(`Il salvataggio si è fermato: ${errMsg}`);
      if (deps.showAlert) deps.showAlert(msg, 'warning');
      return;
    }
    if (deps.showAlert) deps.showAlert(msg, 'success');
    closeModal();
  } catch (err) {
    console.error('PCG import confirm:', err);
    const msg = err.message || 'Salvataggio non riuscito.';
    setError(msg);
    await showBlockAlert(msg);
  } finally {
    state.busy = false;
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Conferma e porta dentro';
    }
  }
}

function renderPreviewMap(deps) {
  clearPreviewMap();
  const el = document.getElementById('pcg-preview-map');
  if (!el || typeof google === 'undefined' || !google.maps) return;

  const bounds = new google.maps.LatLngBounds();
  let hasPoint = false;

  state.previewMap = new google.maps.Map(el, {
    mapTypeId: 'hybrid',
    disableDefaultUI: true,
    zoomControl: true,
    gestureHandling: 'cooperative'
  });

  state.proposte.forEach((p) => {
    if (!p.polygonCoords || p.polygonCoords.length < 3) return;
    const path = p.polygonCoords.map((c) => ({ lat: c.lat, lng: c.lng }));
    path.forEach((pt) => {
      bounds.extend(pt);
      hasPoint = true;
    });
    const color =
      p.azione === AZIONE_IGNORA
        ? '#999999'
        : p.azione === AZIONE_NUOVO
          ? '#2E8B57'
          : '#1E90FF';
    const poly = new google.maps.Polygon({
      paths: path,
      strokeColor: color,
      strokeOpacity: 0.9,
      strokeWeight: 2,
      fillColor: color,
      fillOpacity: 0.25,
      map: state.previewMap
    });
    state.previewPolygons.push(poly);
  });

  const terreni = (deps.getTerreni && deps.getTerreni()) || [];
  terreni.forEach((t) => {
    if (!t || t.clienteId || t.stato === 'archiviato') return;
    if (!t.polygonCoords || t.polygonCoords.length < 3) return;
    const path = t.polygonCoords.map((c) => ({ lat: c.lat, lng: c.lng }));
    path.forEach((pt) => {
      bounds.extend(pt);
      hasPoint = true;
    });
    const poly = new google.maps.Polygon({
      paths: path,
      strokeColor: '#FFD700',
      strokeOpacity: 0.85,
      strokeWeight: 2,
      fillColor: '#FFD700',
      fillOpacity: 0.12,
      map: state.previewMap
    });
    state.previewPolygons.push(poly);
  });

  if (hasPoint) {
    state.previewMap.fitBounds(bounds, 24);
  } else {
    state.previewMap.setCenter({ lat: 44.28, lng: 11.79 });
    state.previewMap.setZoom(12);
  }
}

function clearPreviewMap() {
  state.previewPolygons.forEach((p) => {
    try {
      p.setMap(null);
    } catch (_) {}
  });
  state.previewPolygons = [];
  state.previewMap = null;
}

function formatCatasto(val) {
  if (Array.isArray(val)) return val.join('+');
  return String(val);
}

/**
 * Testo coltura in anteprima: codice CAA e, se diversa, la coltura riconosciuta.
 * @param {{ colturaRaw?: string, colturaGfv?: string|null }} p
 * @returns {string}
 */
export function testoColturaAnteprimaPcg(p) {
  const raw = String((p && p.colturaRaw) || '').trim();
  const gfv = String((p && p.colturaGfv) || '').trim();
  if (!raw && !gfv) return '—';
  if (!gfv) return raw;
  if (!raw) return gfv;
  if (raw.toLowerCase() === gfv.toLowerCase()) return raw;
  return `${raw} → ${gfv}`;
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

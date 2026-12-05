/**
 * Menu ciclo campagna nel form Completa (Irrigazione / Trattamenti / Raccolta).
 * Un solo punto di riuso: elenca i candidati e aggiorna select + avviso.
 *
 * @module modules/orticole/js/ciclo-campagna-form
 */

import {
  cicliAttiviPerTerrenoData,
  etichettaCicloCampagna,
  MESSAGGIO_NESSUN_CICLO_ATTIVO
} from '../models/OrticolaCampagna.js';

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function etichettaCandidato(campagna) {
  return etichettaCicloCampagna(campagna);
}

/**
 * @param {object} opts
 * @param {HTMLElement|null} opts.groupEl
 * @param {HTMLSelectElement|null} opts.selectEl
 * @param {HTMLElement|null} opts.avvisoEl
 * @param {HTMLButtonElement|null} [opts.submitEl]
 * @param {string} opts.terrenoId
 * @param {string} opts.dataIso
 * @param {Array} opts.campagne
 * @param {string|null} [opts.preferredId] campagna già salvata (Modifica)
 * @param {boolean} [opts.locked] true in Modifica: non chiedere scelta
 * @returns {{ ok: boolean, campagnaId: string|null, candidati: Array, messaggio: string, locked: boolean }}
 */
export function syncCicloCampagnaForm(opts = {}) {
  const {
    groupEl,
    selectEl,
    avvisoEl,
    submitEl = null,
    terrenoId,
    dataIso,
    campagne,
    preferredId = null,
    locked = false
  } = opts;

  const candidati = cicliAttiviPerTerrenoData(terrenoId, dataIso, campagne);
  const preferred = preferredId != null && preferredId !== ''
    ? String(preferredId)
    : '';

  if (locked) {
    const found = preferred
      ? (campagne || []).find((c) => c && String(c.id) === preferred)
      : null;
    const label = found
      ? etichettaCicloCampagna(found)
      : '—';
    if (groupEl) groupEl.hidden = false;
    if (selectEl) {
      selectEl.innerHTML = `<option value="${escapeHtml(preferred)}">${escapeHtml(label)}</option>`;
      selectEl.value = preferred;
      selectEl.required = false;
      selectEl.hidden = false;
      selectEl.disabled = true;
    }
    if (avvisoEl) {
      avvisoEl.hidden = true;
      avvisoEl.textContent = '';
    }
    if (submitEl) submitEl.disabled = false;
    return {
      ok: true,
      campagnaId: preferred || null,
      candidati,
      messaggio: '',
      locked: true
    };
  }

  if (candidati.length === 0) {
    if (groupEl) groupEl.hidden = false;
    if (selectEl) {
      selectEl.innerHTML = '<option value="">—</option>';
      selectEl.value = '';
      selectEl.required = false;
      selectEl.hidden = true;
      selectEl.disabled = true;
    }
    if (avvisoEl) {
      avvisoEl.hidden = false;
      avvisoEl.textContent = MESSAGGIO_NESSUN_CICLO_ATTIVO;
    }
    if (submitEl) submitEl.disabled = true;
    return {
      ok: false,
      campagnaId: null,
      candidati,
      messaggio: MESSAGGIO_NESSUN_CICLO_ATTIVO,
      locked: false
    };
  }

  if (candidati.length === 1) {
    const only = candidati[0];
    const id = String(only.id || '');
    if (groupEl) groupEl.hidden = true;
    if (selectEl) {
      selectEl.innerHTML = `<option value="${escapeHtml(id)}">${escapeHtml(etichettaCandidato(only))}</option>`;
      selectEl.value = id;
      selectEl.required = false;
      selectEl.hidden = false;
      selectEl.disabled = false;
    }
    if (avvisoEl) {
      avvisoEl.hidden = true;
      avvisoEl.textContent = '';
    }
    if (submitEl) submitEl.disabled = false;
    return { ok: true, campagnaId: id, candidati, messaggio: '', locked: false };
  }

  const options = ['<option value="">Seleziona ciclo</option>']
    .concat(candidati.map((c) => {
      const id = String(c.id || '');
      return `<option value="${escapeHtml(id)}">${escapeHtml(etichettaCandidato(c))}</option>`;
    }));
  if (groupEl) groupEl.hidden = false;
  if (selectEl) {
    selectEl.innerHTML = options.join('');
    selectEl.hidden = false;
    selectEl.disabled = false;
    selectEl.required = true;
    if (preferred && candidati.some((c) => String(c.id) === preferred)) {
      selectEl.value = preferred;
    } else {
      selectEl.value = '';
    }
  }
  if (avvisoEl) {
    avvisoEl.hidden = true;
    avvisoEl.textContent = '';
  }
  if (submitEl) submitEl.disabled = false;
  const chosen = selectEl && selectEl.value ? String(selectEl.value) : null;
  return {
    ok: !!chosen,
    campagnaId: chosen,
    candidati,
    messaggio: chosen ? '' : 'Seleziona il ciclo campagna.',
    locked: false
  };
}

/**
 * Legge la campagna scelta dal select (o il fallback a 1 ciclo / preferred).
 * @param {HTMLSelectElement|null} selectEl
 * @param {{ campagnaId?: string|null, locked?: boolean, candidati?: Array, ok?: boolean, messaggio?: string }} syncResult
 * @returns {{ ok: boolean, campagnaId: string|null, messaggio: string }}
 */
export function leggiCampagnaIdDalForm(selectEl, syncResult = {}) {
  if (syncResult && syncResult.locked) {
    return { ok: true, campagnaId: syncResult.campagnaId || null, messaggio: '' };
  }
  const candidati = (syncResult && syncResult.candidati) || [];
  // Con 2+ cicli la scelta vive nel select (può cambiare dopo sync).
  if (candidati.length > 1) {
    const fromSelect = selectEl && selectEl.value ? String(selectEl.value) : '';
    if (fromSelect) return { ok: true, campagnaId: fromSelect, messaggio: '' };
    return { ok: false, campagnaId: null, messaggio: 'Seleziona il ciclo campagna.' };
  }
  // Modifica già salvata o ciclo unico già risolto in sync.
  if (syncResult && syncResult.ok && syncResult.campagnaId) {
    return { ok: true, campagnaId: String(syncResult.campagnaId), messaggio: '' };
  }
  if (candidati.length === 0) {
    return {
      ok: false,
      campagnaId: null,
      messaggio: (syncResult && syncResult.messaggio) || MESSAGGIO_NESSUN_CICLO_ATTIVO
    };
  }
  const id = String(candidati[0].id || '');
  return { ok: !!id, campagnaId: id || null, messaggio: id ? '' : MESSAGGIO_NESSUN_CICLO_ATTIVO };
}

export { cicliAttiviPerTerrenoData, etichettaCicloCampagna, MESSAGGIO_NESSUN_CICLO_ATTIVO };

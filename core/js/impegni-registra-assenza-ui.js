/**
 * Registrazione assenza del titolare da Impegni giornalieri, senza sospendere un lavoro.
 * @module core/js/impegni-registra-assenza-ui
 */

import { ASSENZA_TIPI, ASSENZA_CANALE_MANAGER, toGiornoKey } from '../config/manodopera-assenze-config.js';
import {
  creaAssenzaConfermata,
  findAssenzaConfermataSovrapposta
} from '../services/manodopera-assenze-service.js';
import { formatIsoDateToItalianShort } from './date-format-it.js';
import { escapeHtml } from './gfv-page-utils.js';

export const MSG_PERSONA_ASSENTE = 'Scegli la persona assente.';
export const MSG_DATE_INVERTITE = 'Il giorno di fine non può essere prima del giorno di inizio.';
export const MSG_ASSENZA_GIA = 'Questa persona ha già un\'assenza in quei giorni.';
export const MSG_SALVATA = 'Assenza registrata.';
export const MSG_ERRORE_SALVA = 'Non riesco a registrare l\'assenza. Riprova.';

let registraUiDeps = null;
let salvataggioInCorso = false;

/**
 * Titolare = manager o amministratore, con Manodopera attiva.
 * @param {{ ruoli?: string[], hasManodopera?: boolean }} input
 * @returns {boolean}
 */
export function puoRegistrareAssenzaTitolare(input = {}) {
  if (!input.hasManodopera) return false;
  return (input.ruoli || []).some((r) => {
    const x = String(r || '').toLowerCase();
    return x.includes('manager') || x.includes('amministratore');
  });
}

/**
 * Data già YYYY-MM-DD, altrimenti giorno locale.
 * @param {*} value
 * @returns {string}
 */
export function giornoAssenzaDaCampo(value) {
  const testo = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(testo)) return testo;
  return toGiornoKey(value);
}

/**
 * @param {{ giornoInizio?: string, giornoFine?: string, giornoVista?: string }} input
 * @returns {{ ok: true, inizio: string, fine: string } | { ok: false, messaggio: string }}
 */
export function normalizzaIntervalloAssenza(input = {}) {
  const inizio = giornoAssenzaDaCampo(input.giornoInizio || input.giornoVista || new Date());
  const fineRaw = String(input.giornoFine || '').trim();
  const fine = fineRaw ? giornoAssenzaDaCampo(fineRaw) : inizio;
  if (!inizio || !fine) {
    return { ok: false, messaggio: 'Controlla i giorni dell\'assenza.' };
  }
  if (fine < inizio) {
    return { ok: false, messaggio: MSG_DATE_INVERTITE };
  }
  return { ok: true, inizio, fine };
}

function nomeOperaio(op) {
  if (!op) return '';
  return [op.nome, op.cognome].filter(Boolean).join(' ') || op.email || op.id || op.uid || '';
}

function populateTipi() {
  const sel = document.getElementById('registra-assenza-tipo');
  if (!sel) return;
  sel.innerHTML = ASSENZA_TIPI.map(
    (t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.label)}</option>`
  ).join('');
}

function populateOperai(selectedId) {
  const sel = document.getElementById('registra-assenza-operaio');
  if (!sel) return;
  const operai = registraUiDeps?.getOperaiList?.() || [];
  sel.innerHTML =
    '<option value="">-- Scegli la persona --</option>' +
    operai
      .map((o) => {
        const id = o.id || o.uid;
        const selected = id === selectedId ? ' selected' : '';
        return `<option value="${escapeHtml(id)}"${selected}>${escapeHtml(nomeOperaio(o) || id)}</option>`;
      })
      .join('');
}

function giornoVistaCorrente() {
  const daCampo = document.getElementById('impegni-giorno')?.value;
  return giornoAssenzaDaCampo(daCampo) || toGiornoKey(new Date());
}

function mostraAvviso(testo, tipo) {
  if (typeof registraUiDeps?.showAlert === 'function') {
    registraUiDeps.showAlert(testo, tipo);
    return;
  }
  const el = document.getElementById('registra-assenza-avviso');
  if (!el) return;
  el.hidden = !testo;
  el.textContent = testo || '';
}

/**
 * @param {Object} deps
 * @param {Function} deps.getCurrentUserData
 * @param {Function} deps.getOperaiList
 * @param {Function} [deps.refresh]
 * @param {Function} [deps.showAlert]
 */
export function initImpegniRegistraAssenzaUi(deps) {
  registraUiDeps = deps;
  populateTipi();
}

export function mostraPulsanteRegistraAssenza(visibile) {
  const btn = document.getElementById('impegni-registra-assenza-btn');
  if (!btn) return;
  btn.hidden = !visibile;
}

export function openRegistraAssenzaModal() {
  const modal = document.getElementById('registra-assenza-modal');
  if (!modal) return;
  populateTipi();
  populateOperai('');
  const giorno = giornoVistaCorrente();
  const inizioEl = document.getElementById('registra-assenza-inizio');
  const fineEl = document.getElementById('registra-assenza-fine');
  const notaEl = document.getElementById('registra-assenza-nota');
  const tipoEl = document.getElementById('registra-assenza-tipo');
  if (inizioEl) inizioEl.value = giorno;
  if (fineEl) fineEl.value = '';
  if (notaEl) notaEl.value = '';
  if (tipoEl && !tipoEl.value) tipoEl.value = 'ferie';
  mostraAvviso('', 'info');
  const avviso = document.getElementById('registra-assenza-avviso');
  if (avviso) {
    avviso.hidden = true;
    avviso.textContent = '';
  }
  modal.classList.add('active');
}

export function closeRegistraAssenzaModal() {
  document.getElementById('registra-assenza-modal')?.classList.remove('active');
}

/**
 * Salva un'assenza confermata senza toccare lavori né ore.
 * @returns {Promise<{ ok: boolean, assenzaId?: string, messaggio?: string }>}
 */
export async function submitRegistraAssenzaModal() {
  if (salvataggioInCorso) {
    return { ok: false, messaggio: 'Salvataggio già in corso.' };
  }
  salvataggioInCorso = true;
  const submitBtn = document.getElementById('registra-assenza-submit-btn');
  if (submitBtn) submitBtn.disabled = true;
  try {
    const user = registraUiDeps?.getCurrentUserData?.();
    const managerId = user?.id || user?.uid;
    if (!managerId) {
      mostraAvviso('Utente non autenticato', 'error');
      return { ok: false, messaggio: 'Utente non autenticato' };
    }

    const operaioId = document.getElementById('registra-assenza-operaio')?.value || '';
    const tipo = document.getElementById('registra-assenza-tipo')?.value || 'ferie';
    const nota = document.getElementById('registra-assenza-nota')?.value || '';
    if (!operaioId) {
      mostraAvviso(MSG_PERSONA_ASSENTE, 'warning');
      return { ok: false, messaggio: MSG_PERSONA_ASSENTE };
    }

    const intervallo = normalizzaIntervalloAssenza({
      giornoInizio: document.getElementById('registra-assenza-inizio')?.value,
      giornoFine: document.getElementById('registra-assenza-fine')?.value,
      giornoVista: giornoVistaCorrente()
    });
    if (!intervallo.ok) {
      mostraAvviso(intervallo.messaggio, 'warning');
      return { ok: false, messaggio: intervallo.messaggio };
    }

    const gia = await findAssenzaConfermataSovrapposta(operaioId, intervallo.inizio, intervallo.fine);
    if (gia) {
      const da = formatIsoDateToItalianShort(gia.dataInizioGiorno) || gia.dataInizioGiorno;
      const a = formatIsoDateToItalianShort(gia.dataFineGiorno) || gia.dataFineGiorno;
      const messaggio = da && a && da !== a
        ? `Questa persona ha già un'assenza dal ${da} al ${a}.`
        : `Questa persona ha già un'assenza il ${da || a}.`;
      mostraAvviso(messaggio, 'warning');
      return { ok: false, messaggio };
    }

    const assenzaId = await creaAssenzaConfermata({
      operaioId,
      tipo,
      dataInizioGiorno: intervallo.inizio,
      dataFineGiorno: intervallo.fine,
      nota,
      confermatoDa: managerId,
      canale: ASSENZA_CANALE_MANAGER
    });
    closeRegistraAssenzaModal();
    mostraAvviso(MSG_SALVATA, 'success');
    if (typeof registraUiDeps?.refresh === 'function') {
      await registraUiDeps.refresh();
    }
    return { ok: true, assenzaId };
  } catch (e) {
    const messaggio = e?.message || MSG_ERRORE_SALVA;
    mostraAvviso(messaggio, 'error');
    return { ok: false, messaggio };
  } finally {
    salvataggioInCorso = false;
    if (submitBtn) submitBtn.disabled = false;
  }
}

/**
 * UI assenze + standby lavoro (Gestione lavori — manager).
 * @module core/admin/js/gestione-lavori-assenze-ui
 */

import { showAlert, escapeHtml } from './gestione-lavori-utils.js';
import { formatIsoDateToItalianShort } from '../../js/date-format-it.js';
import { ASSENZA_TIPI, toGiornoKey } from '../../config/manodopera-assenze-config.js';
import {
  getAssenza,
  findAssenzaSegnalataPerLavoro,
  findAssenzaSegnalataPerOperaio
} from '../../services/manodopera-assenze-service.js';
import { markAssenzaNotificationsSeen } from '../../services/notification-events-client.js';
import {
  mettiLavoroInStandbyPerAssenza,
  riportaLavoroDaStandbyAssenza,
  confermaSegnalazioneEStandby,
  confermaAssenzaConStandbyLavori
} from '../../services/lavoro-standby-assenza-service.js';
import { getLavoro, getAllLavori } from '../../services/lavori-service.js';
import {
  assenzaDaGestireNelBanner,
  lavoriStandbyPerAssenza,
  lavoroDaAprireDaDeepLink,
  MSG_STANDBY_NON_VERIFICATO
} from '../../services/assenze-banner-logic.js';
import { caricaAssenzeDaGestire, leggiLavoriStandbyPerAssenza } from '../../services/assenze-banner-service.js';

export { assenzaDaGestireNelBanner, lavoriStandbyPerAssenza };
import {
  lavoriCandidatiAssenza,
  lavoroIdsPreselezionatiStandby
} from '../../services/assenza-lavori-giorno-logic.js';

let assenzeUiDeps = null;
let sceltaStandbyAttiva = false;

/**
 * @param {Object} deps
 * @param {Function} deps.getCurrentUserData
 * @param {Function} deps.getOperaiList
 * @param {Function} deps.renderLavori
 */
export function initGestioneLavoriAssenzeUi(deps) {
  assenzeUiDeps = deps;
  populateAssenzaTipoSelect();
}

function populateAssenzaTipoSelect() {
  const sel = document.getElementById('assenza-tipo');
  if (!sel) return;
  sel.innerHTML = ASSENZA_TIPI.map(
    (t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.label)}</option>`
  ).join('');
}

function populateOperaiSelect(selectedId) {
  const sel = document.getElementById('assenza-operaio');
  if (!sel || !assenzeUiDeps?.getOperaiList) return;
  const operai = assenzeUiDeps.getOperaiList() || [];
  sel.innerHTML =
    '<option value="">-- Seleziona operaio --</option>' +
    operai
      .map((o) => {
        const id = o.id || o.uid;
        const nome = [o.nome, o.cognome].filter(Boolean).join(' ') || o.email || id;
        const selected = id === selectedId ? ' selected' : '';
        return `<option value="${escapeHtml(id)}"${selected}>${escapeHtml(nome)}</option>`;
      })
      .join('');
}

/**
 * @param {Object} assenza
 */
function applyAssenzaSegnalataToForm(assenza) {
  if (!assenza) return;
  populateOperaiSelect(assenza.operaioId || '');
  const tipoSel = document.getElementById('assenza-tipo');
  if (tipoSel && assenza.tipo) tipoSel.value = assenza.tipo;
  const giornoEl = document.getElementById('assenza-giorno');
  if (giornoEl) {
    giornoEl.value = assenza.dataInizioGiorno || toGiornoKey(new Date());
  }
  const notaEl = document.getElementById('assenza-nota');
  if (notaEl) notaEl.value = assenza.nota || '';
}

function nomeOperaioFromList(operaioId) {
  const operai = assenzeUiDeps?.getOperaiList?.() || [];
  const o = operai.find((x) => (x.id || x.uid) === operaioId);
  if (!o) return operaioId || 'Operaio';
  return [o.nome, o.cognome].filter(Boolean).join(' ') || o.email || operaioId;
}

export async function refreshAssenzeSegnalateBanner() {
  const el = document.getElementById('assenze-segnalate-banner');
  if (!el) return;
  try {
    const today = toGiornoKey(new Date());
    // Segnalate, confermate di oggi e assenze (anche passate) con lavori ancora in standby
    const { rows, standbyVerificato } = await caricaAssenzeDaGestire(today);
    const avviso = standbyVerificato
      ? ''
      : `<p style="margin:6px 0 0;color:#c62828;font-weight:600;">${escapeHtml(MSG_STANDBY_NON_VERIFICATO)}</p>`;
    if (!rows.length && !avviso) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    el.hidden = false;
    const items = rows
      .map((a) => {
        const nome = escapeHtml(nomeOperaioFromList(a.operaioId));
        const tipo = escapeHtml(a.tipoLabel || a.tipo || '');
        const giorno = escapeHtml(formatIsoDateToItalianShort(a.dataInizioGiorno || '') || a.dataInizioGiorno || '');
        const nota = a.nota ? ` · ${escapeHtml(a.nota)}` : '';
        const inStandby = a.lavoriInStandby || [];
        let azione = '';
        if (a.stato === 'segnalata') {
          azione = `<button type="button" class="btn btn-warning btn-sm" style="margin-top:8px;" onclick="confermaSegnalazioneStandby('${escapeHtml(a.id)}')">Conferma e sospendi</button>`;
        } else if (inStandby.length && typeof window.openSostitutoAssenzaModal === 'function') {
          azione = inStandby
            .map((l) => {
              const etichetta = inStandby.length > 1 && l.nome ? `Scegli sostituto — ${escapeHtml(l.nome)}` : 'Scegli sostituto';
              return `<button type="button" class="btn btn-warning btn-sm" style="margin-top:8px;margin-right:6px;" onclick="openSostitutoAssenzaModal('${escapeHtml(l.id)}')">${etichetta}</button>`;
            })
            .join('');
        } else {
          azione = '<span style="display:block;margin-top:6px;font-size:12px;">Apri il lavoro e usa «Sospendi per assenza» o «Scegli sostituto».</span>';
        }
        return `<li style="margin-top:10px;"><strong>${nome}</strong> — ${tipo} (${giorno})${nota}${azione}</li>`;
      })
      .join('');
    el.innerHTML = `
      <strong>📩 ${rows.length} assenz${rows.length === 1 ? 'a' : 'e'} da gestire oggi</strong>${avviso}
      ${rows.length ? `<ul style="margin:8px 0 0;padding-left:18px;">${items}</ul>` : ''}
    `;
  } catch (e) {
    console.warn('[Gestione Lavori] assenze segnalate:', e);
    el.hidden = true;
  }
}

/**
 * Deep link push assenza: marca seen e apre standby/sostituto se c'è un lavoro.
 * @param {string} assenzaId
 * @param {string} [lavoroId] lavoro scelto dal banner di Impegni (se ancora in standby)
 */
export async function openAssenzaFromDeepLink(assenzaId, lavoroId = null) {
  if (!assenzaId) return;
  try {
    await markAssenzaNotificationsSeen(assenzaId);
  } catch (e) {
    console.warn('[Gestione Lavori] mark seen:', e);
  }
  const assenza = await getAssenza(assenzaId);
  if (!assenza) return;
  const banner = document.getElementById('assenze-segnalate-banner');
  if (banner) {
    banner.hidden = false;
    banner.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  if (assenza.stato === 'segnalata') {
    await confermaSegnalazioneStandby(assenza.id || assenzaId);
    return;
  }
  if (assenza.stato === 'confermata' && typeof window.openSostitutoAssenzaModal === 'function') {
    let inStandby = null;
    try {
      inStandby = (await leggiLavoriStandbyPerAssenza()).get(assenza.id || assenzaId) || [];
    } catch (e) {
      console.warn('[Gestione Lavori] lavori in standby:', e);
      showAlert(MSG_STANDBY_NON_VERIFICATO, 'error');
    }
    const daAprire = lavoroDaAprireDaDeepLink(inStandby, lavoroId);
    if (daAprire) await window.openSostitutoAssenzaModal(daAprire);
  }
}

/**
 * @param {string} lavoroId
 * @param {{ assenzaId?: string, assenza?: Object }} [options]
 */
export async function openStandbyAssenzaModal(lavoroId, options = {}) {
  const modal = document.getElementById('standby-assenza-modal');
  if (!modal) return;
  sceltaStandbyAttiva = false;
  const sceltaBox = document.getElementById('standby-assenza-lavori');
  if (sceltaBox) {
    sceltaBox.hidden = true;
    sceltaBox.innerHTML = '';
  }

  const lavoro = await getLavoro(lavoroId);
  if (!lavoro) {
    showAlert('Lavoro non trovato', 'error');
    return;
  }

  let assenzaId = options.assenzaId || '';
  let assenza = options.assenza || null;
  if (assenzaId && !assenza) {
    assenza = await getAssenza(assenzaId);
  }
  const giornoLavoro = toGiornoKey(lavoro.dataInizio) || '';
  if (!assenzaId && !assenza) {
    assenza = await findAssenzaSegnalataPerLavoro(lavoroId, null, giornoLavoro);
    if (!assenza && lavoro.operaioId) {
      assenza = await findAssenzaSegnalataPerOperaio(lavoro.operaioId, null, giornoLavoro);
    }
    if (assenza) assenzaId = assenza.id || '';
  }

  document.getElementById('standby-assenza-lavoro-id').value = lavoroId;
  document.getElementById('standby-assenza-assenza-id').value = assenzaId;

  const titolo = document.getElementById('standby-assenza-modal-title');
  if (titolo) {
    titolo.textContent =
      lavoro.stato === 'in_standby'
        ? 'Sospensione per assenza — ripristino'
        : assenzaId
          ? 'Sospensione per assenza — conferma segnalazione'
          : 'Sospensione per assenza — conferma manager';
  }

  const formWrap = document.getElementById('standby-assenza-form-wrap');
  const ripristinaBtn = document.getElementById('standby-assenza-ripristina-btn');
  const submitBtn = document.getElementById('standby-assenza-submit-btn');
  const info = document.getElementById('standby-assenza-info');

  if (lavoro.stato === 'in_standby') {
    if (formWrap) formWrap.style.display = 'none';
    if (submitBtn) submitBtn.style.display = 'none';
    if (ripristinaBtn) ripristinaBtn.style.display = 'inline-flex';
    if (info) {
      info.hidden = false;
      info.textContent = `Lavoro sospeso per assenza dal ${lavoro.standbyGiornoKey || '—'}. ${
        lavoro.standbyNota ? `Nota: ${lavoro.standbyNota}` : ''
      }`;
    }
  } else {
    if (formWrap) formWrap.style.display = 'block';
    if (submitBtn) submitBtn.style.display = 'inline-flex';
    if (ripristinaBtn) ripristinaBtn.style.display = 'none';

    if (assenza) {
      applyAssenzaSegnalataToForm(assenza);
      if (info) {
        info.hidden = false;
        const nome = nomeOperaioFromList(assenza.operaioId);
        info.textContent = `Segnalazione dal caposquadra: ${nome} — ${assenza.tipoLabel || assenza.tipo}${
          assenza.nota ? `. Nota: ${assenza.nota}` : ''
        }. Verifica i campi e conferma.`;
      }
    } else {
      document.getElementById('assenza-giorno').value = giornoLavoro || toGiornoKey(new Date());
      document.getElementById('assenza-nota').value = '';
      populateOperaiSelect(lavoro.operaioId || lavoro.standbyOperaioId || '');
      if (info) {
        info.hidden = false;
        info.textContent = `Lavoro: ${lavoro.nome || lavoroId}. Lo stato passerà a «Sospeso per assenza»; potrai cercare un sostituto in un secondo momento.`;
      }
    }
  }

  modal.classList.add('active');
}

export function closeStandbyAssenzaModal() {
  document.getElementById('standby-assenza-modal')?.classList.remove('active');
}

export async function submitStandbyAssenzaModal() {
  const user = assenzeUiDeps?.getCurrentUserData?.();
  const managerId = user?.id || user?.uid;
  if (!managerId) {
    showAlert('Utente non autenticato', 'error');
    return;
  }

  const lavoroId = document.getElementById('standby-assenza-lavoro-id')?.value;
  const assenzaId = document.getElementById('standby-assenza-assenza-id')?.value;
  const operaioId = document.getElementById('assenza-operaio')?.value;
  const tipo = document.getElementById('assenza-tipo')?.value || 'malattia';
  const giorno = document.getElementById('assenza-giorno')?.value || toGiornoKey(new Date());
  const nota = document.getElementById('assenza-nota')?.value || '';

  if (sceltaStandbyAttiva) {
    if (!assenzaId) {
      showAlert('Segnalazione assenza non valida', 'warning');
      return;
    }
  } else if (!lavoroId) {
    showAlert('Lavoro non valido', 'warning');
    return;
  } else if (!assenzaId && !operaioId) {
    showAlert('Seleziona la persona assente', 'warning');
    return;
  }

  try {
    if (sceltaStandbyAttiva && assenzaId) {
      const lavoroIds = leggiLavoriStandbySelezionati();
      await confermaAssenzaConStandbyLavori({
        assenzaId,
        lavoroIds,
        managerId
      });
      sceltaStandbyAttiva = false;
      showAlert(
        lavoroIds.length
          ? 'Assenza confermata. Sospesi per assenza solo i lavori selezionati.'
          : 'Assenza confermata. Nessun lavoro sospeso per assenza.',
        'success'
      );
      closeStandbyAssenzaModal();
      await refreshAssenzeSegnalateBanner();
      if (typeof assenzeUiDeps?.reloadLavori === 'function') {
        await assenzeUiDeps.reloadLavori();
      } else {
        assenzeUiDeps?.renderLavori?.();
      }
      return;
    }
    if (assenzaId) {
      await confermaSegnalazioneEStandby({
        assenzaId,
        lavoroId,
        managerId,
        giornoKey: giorno,
        tipoAssenza: tipo,
        nota
      });
    } else {
      await mettiLavoroInStandbyPerAssenza({
        lavoroId,
        operaioId,
        tipoAssenza: tipo,
        nota,
        managerId,
        giornoKey: giorno
      });
    }
    showAlert('Lavoro sospeso per assenza. Scegli il sostituto.', 'success');
    closeStandbyAssenzaModal();
    await refreshAssenzeSegnalateBanner();
    if (typeof assenzeUiDeps?.reloadLavori === 'function') {
      await assenzeUiDeps.reloadLavori();
    } else {
      assenzeUiDeps?.renderLavori?.();
    }
    if (typeof window.openSostitutoAssenzaModal === 'function') {
      setTimeout(() => window.openSostitutoAssenzaModal(lavoroId), 350);
    }
  } catch (e) {
    console.error('[Gestione Lavori] standby assenza:', e);
    showAlert(e.message || 'Errore sospensione per assenza', 'error');
  }
}

export async function ripristinaDaStandbyModal() {
  const user = assenzeUiDeps?.getCurrentUserData?.();
  const managerId = user?.id || user?.uid;
  const lavoroId = document.getElementById('standby-assenza-lavoro-id')?.value;
  if (!lavoroId || !managerId) return;
  try {
    await riportaLavoroDaStandbyAssenza(lavoroId, managerId);
    showAlert('Lavoro ripristinato dalla sospensione per assenza', 'success');
    closeStandbyAssenzaModal();
    if (typeof assenzeUiDeps?.reloadLavori === 'function') {
      await assenzeUiDeps.reloadLavori();
    } else {
      assenzeUiDeps?.renderLavori?.();
    }
  } catch (e) {
    showAlert(e.message || 'Errore ripristino', 'error');
  }
}

function leggiLavoriStandbySelezionati() {
  const box = document.getElementById('standby-assenza-lavori');
  if (!box) return [];
  return Array.from(box.querySelectorAll('input[type="checkbox"]:checked'))
    .map((input) => input.value)
    .filter(Boolean);
}

function nomeLavoroAssenza(lavoro) {
  return (lavoro && (lavoro.nome || lavoro.label)) || (lavoro && lavoro.id) || 'Lavoro';
}

function eLavoroSquadraAssenza(lavoro) {
  return !(lavoro && lavoro.operaioId && !lavoro.caposquadraId);
}

/**
 * Modale con le caselle dei lavori del giorno. L'autonomo è già spuntato, la squadra no.
 * @param {string} assenzaId
 */
export async function apriSceltaStandbyAssenza(assenzaId) {
  const modal = document.getElementById('standby-assenza-modal');
  if (!modal || !assenzaId) return;
  const assenza = await getAssenza(assenzaId);
  if (!assenza) {
    showAlert('Segnalazione assenza non trovata', 'error');
    return;
  }
  const lavori = await getAllLavori();
  const squadre = assenzeUiDeps?.getSquadreList?.() || [];
  const giorno = assenza.dataInizioGiorno || toGiornoKey(new Date());
  const candidati = lavoriCandidatiAssenza({
    operaioId: assenza.operaioId,
    giornoKey: giorno,
    lavori: lavori || [],
    squadre
  });
  const preselezionati = new Set(lavoroIdsPreselezionatiStandby(candidati));
  sceltaStandbyAttiva = true;

  document.getElementById('standby-assenza-lavoro-id').value = '';
  document.getElementById('standby-assenza-assenza-id').value = assenzaId;

  const titolo = document.getElementById('standby-assenza-modal-title');
  if (titolo) titolo.textContent = 'Lavori da sospendere per assenza';
  const formWrap = document.getElementById('standby-assenza-form-wrap');
  const ripristinaBtn = document.getElementById('standby-assenza-ripristina-btn');
  const submitBtn = document.getElementById('standby-assenza-submit-btn');
  if (formWrap) formWrap.style.display = 'none';
  if (ripristinaBtn) ripristinaBtn.style.display = 'none';
  if (submitBtn) {
    submitBtn.style.display = 'inline-flex';
    submitBtn.textContent = 'Conferma assenza e sospendi';
  }

  const info = document.getElementById('standby-assenza-info');
  if (info) {
    info.hidden = false;
    const nome = nomeOperaioFromList(assenza.operaioId);
    info.textContent = `Assenza di ${nome}. La squadra prosegue senza questa persona se non la selezioni.`;
  }

  const box = document.getElementById('standby-assenza-lavori');
  if (box) {
    box.hidden = false;
    const righe = candidati.map((lavoro) => {
      const checked = preselezionati.has(String(lavoro.id)) ? ' checked' : '';
      const nota = eLavoroSquadraAssenza(lavoro)
        ? ' <span class="assenza-standby-nota">prosegue senza questa persona se non lo selezioni</span>'
        : '';
      return `<label style="display:block;margin:6px 0;"><input type="checkbox" name="standby-lavoro" value="${escapeHtml(lavoro.id)}"${checked}> ${escapeHtml(nomeLavoroAssenza(lavoro))}${nota}</label>`;
    }).join('');
    box.innerHTML = `<p style="margin:0 0 8px;"><strong>Lavori da sospendere per assenza</strong></p>${righe || '<p>Nessun lavoro del giorno da sospendere per assenza.</p>'}`;
  }

  modal.classList.add('active');
}

/**
 * Dal banner: apre la scelta dei lavori, anche se la segnalazione non ha un lavoroId.
 * @param {string} assenzaId
 */
export async function confermaSegnalazioneStandby(assenzaId) {
  if (!assenzaId) return;
  await apriSceltaStandbyAssenza(assenzaId);
}

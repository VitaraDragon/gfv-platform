/**
 * UI shortlist sostituti (Gestione lavori — manager).
 * @module core/admin/js/gestione-lavori-sostituti-ui
 */

import { showAlert, escapeHtml } from './gestione-lavori-utils.js';
import {
  buildShortlistSostitutiPerLavoroStandby,
  DISPONIBILITA_IMPEGNATO,
  DISPONIBILITA_SPOSTABILE,
  DISPONIBILITA_LIBERO
} from '../../services/manodopera-sostituti-shortlist-service.js';
import { getManodoperaSkillLabel } from '../../config/manodopera-skills-config.js';
import { assegnaSostitutoDaStandby } from '../../services/lavoro-sostituzione-assenza-service.js';
import { refreshAssenzeSegnalateBanner } from './gestione-lavori-assenze-ui.js';
import { openRosterEditModal } from '../../js/manodopera-roster-edit-ui.js';
import { toGiornoKey } from '../../config/manodopera-assenze-config.js';

let sostitutiUiDeps = null;
let sostitutiModalState = null;

/**
 * @param {Object} deps
 */
export function initGestioneLavoriSostitutiUi(deps) {
  sostitutiUiDeps = deps;
}

function nomeOperaioAssente(assenteId) {
  const operai = sostitutiUiDeps?.getOperaiList?.() || [];
  const o = operai.find((x) => (x.id || x.uid) === assenteId);
  if (!o) return assenteId || 'Operaio';
  return [o.nome, o.cognome].filter(Boolean).join(' ') || o.email || assenteId;
}

function badgeForDisponibilita(disponibilita) {
  if (disponibilita === DISPONIBILITA_SPOSTABILE) {
    return { className: 'sostituto-card-spostabile', label: '🔄 Spostabile con conferma' };
  }
  if (disponibilita === DISPONIBILITA_IMPEGNATO) {
    return { className: 'sostituto-card-impegnato', label: '⚠️ Non disponibile (scelta manager)' };
  }
  return { className: 'sostituto-card-libero', label: '✅ Disponibile' };
}

/**
 * @param {Object} equipaggioCheck
 * @returns {string}
 */
function renderEquipaggioBanner(equipaggioCheck) {
  if (!equipaggioCheck?.applicabile) return '';
  if (equipaggioCheck.incompleto) {
    return `
      <div class="equipaggio-minimo-banner equipaggio-minimo-incompleto" role="alert">
        <strong>Equipaggio incompleto</strong> —
        ${equipaggioCheck.attivi}/${equipaggioCheck.minPersone} persone attive
        (mancano ${equipaggioCheck.mancanti}). Assegna un sostituto per coprire il minimo.
      </div>
    `;
  }
  return `
    <div class="equipaggio-minimo-banner equipaggio-minimo-ok">
      Equipaggio minimo soddisfatto: ${equipaggioCheck.attivi}/${equipaggioCheck.minPersone}.
    </div>
  `;
}

/**
 * @param {string} lavoroId
 */
export async function openSostitutoAssenzaModal(lavoroId) {
  const modal = document.getElementById('sostituto-assenza-modal');
  const listEl = document.getElementById('sostituto-shortlist');
  const infoEl = document.getElementById('sostituto-assenza-info');
  const bannerEl = document.getElementById('sostituto-equipaggio-banner');
  if (!modal || !listEl) return;

  document.getElementById('sostituto-assenza-lavoro-id').value = lavoroId;
  listEl.innerHTML = '<div class="loading">Caricamento candidati...</div>';
  if (infoEl) infoEl.textContent = '';
  if (bannerEl) bannerEl.innerHTML = '';
  modal.classList.add('active');

  try {
    const result = await buildShortlistSostitutiPerLavoroStandby({
      lavoroId,
      operaiList: sostitutiUiDeps?.getOperaiList?.() || [],
      squadreList: sostitutiUiDeps?.getSquadreList?.() || [],
      attrezziList: sostitutiUiDeps?.getAttrezziList?.() || []
    });

    sostitutiModalState = result;

    const assenteNome = nomeOperaioAssente(result.assenteOperaioId);
    if (infoEl) {
      const skillTxt =
        result.requiredSkillIds?.length > 0
          ? `Skill richieste: ${result.requiredSkillIds.map((id) => escapeHtml(getManodoperaSkillLabel(id))).join(', ')}`
          : 'Nessuna skill specifica richiesta per questo lavoro';
      const eqTxt =
        result.equipaggioMinimo != null
          ? ` · Equipaggio minimo: ${result.equipaggioMinimo} persone`
          : '';
      const tipoTxt = result.isLavoroSquadra ? ' · Lavoro di squadra' : ' · Lavoro autonomo';
      infoEl.innerHTML = `
        <strong>${escapeHtml(result.lavoroNome)}</strong> — assente: <strong>${escapeHtml(assenteNome)}</strong> (${escapeHtml(result.giornoKey)})${tipoTxt}.<br>
        <span style="font-size:13px;">${skillTxt}${eqTxt}</span>
      `;
    }

    if (bannerEl) {
      bannerEl.innerHTML = renderEquipaggioBanner(result.equipaggioCheck);
    }

    wireScegliManualemente(lavoroId, result);

    if (!result.shortlist.length) {
      listEl.innerHTML = `
        <div class="empty-state-inline" style="padding:16px;">
          Nessun candidato qualificato in shortlist.
          ${result.tuttiQualificati > 0 ? ` (${result.tuttiQualificati} operai esclusi per ranking/impegno/assenze)` : ''}
          Verifica le skill in scheda operaio oppure usa <strong>Scegli manualmente…</strong> sotto (percorso avanzato).
        </div>
      `;
      return;
    }

    listEl.innerHTML = result.shortlist
      .map((c) => {
        const badge = badgeForDisponibilita(c.disponibilita);
        const sottoSoglia = c.origineSottoSogliaDopoPrestito
          ? '<div class="sostituto-card-warn">Attenzione: prestito lascia l\'origine sotto equipaggio minimo</div>'
          : '';
        return `
          <button type="button" class="sostituto-card ${badge.className}" data-operaio-id="${escapeHtml(c.operaioId)}">
            <div class="sostituto-card-head">
              <strong>${escapeHtml(c.nome)}</strong>
              <span class="sostituto-badge">${badge.label}</span>
            </div>
            <div class="sostituto-card-meta">${escapeHtml(c.stelleDisplay)} · ${escapeHtml(c.motivo)}${c.prossimitaLabel ? ` · ${escapeHtml(c.prossimitaLabel)}` : ''}</div>
            ${sottoSoglia}
          </button>
        `;
      })
      .join('');

    listEl.querySelectorAll('.sostituto-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-operaio-id');
        const cand = result.shortlist.find((x) => x.operaioId === id);
        if (cand) confermaSostituto(cand);
      });
    });

    if (result.tuttiQualificati > result.shortlist.length) {
      listEl.insertAdjacentHTML(
        'beforeend',
        `<p style="font-size:12px;color:#666;margin-top:12px;">Mostrati i migliori ${result.shortlist.length} su ${result.tuttiQualificati} qualificati (assenti confermati esclusi).</p>`
      );
    }
  } catch (e) {
    console.error('[Gestione Lavori] shortlist sostituti:', e);
    listEl.innerHTML = `<div class="empty-state-inline" style="color:#c62828;">${escapeHtml(e.message || 'Errore caricamento')}</div>`;
    wireScegliManualemente(lavoroId, null);
  }
}

/**
 * Link secondario → roster A2 (non è il percorso sostituzione).
 * @param {string} lavoroId
 * @param {Object|null} shortlistResult
 */
function wireScegliManualemente(lavoroId, shortlistResult) {
  const btn = document.getElementById('sostituto-scegli-manualmente');
  if (!btn) return;
  btn.onclick = async () => {
    const giornoKey =
      shortlistResult?.giornoKey ||
      toGiornoKey(new Date());
    const lavoroNome = shortlistResult?.lavoroNome || '';
    const user = sostitutiUiDeps?.getCurrentUserData?.();
    const managerId =
      user?.id ||
      user?.uid ||
      (typeof sostitutiUiDeps?.getAuthUid === 'function' ? sostitutiUiDeps.getAuthUid() : null);
    btn.disabled = true;
    try {
      closeSostitutoAssenzaModal();
      await openRosterEditModal({
        lavoroId,
        giornoKey,
        lavoroNome,
        managerId,
        operaiList: sostitutiUiDeps?.getOperaiList?.() || [],
        onChanged: async () => {
          if (typeof sostitutiUiDeps?.reloadLavori === 'function') {
            await sostitutiUiDeps.reloadLavori();
          } else if (typeof sostitutiUiDeps?.renderLavori === 'function') {
            await sostitutiUiDeps.renderLavori();
          }
        }
      });
    } catch (e) {
      console.error('[Gestione Lavori] scegli manualmente:', e);
      showAlert(e.message || 'Errore apertura scelta manuale', 'error');
    } finally {
      btn.disabled = false;
    }
  };
}

export function closeSostitutoAssenzaModal() {
  document.getElementById('sostituto-assenza-modal')?.classList.remove('active');
  sostitutiModalState = null;
}

/**
 * @param {Object} candidato
 */
async function confermaSostituto(candidato) {
  const user = sostitutiUiDeps?.getCurrentUserData?.();
  const managerId =
    user?.id ||
    user?.uid ||
    (typeof sostitutiUiDeps?.getAuthUid === 'function' ? sostitutiUiDeps.getAuthUid() : null);
  const lavoroId = document.getElementById('sostituto-assenza-lavoro-id')?.value;
  if (!candidato?.operaioId) {
    showAlert('Candidato non valido', 'error');
    return;
  }
  if (!lavoroId) {
    showAlert('Lavoro non selezionato. Chiudi e riapri Assegna sostituto.', 'error');
    return;
  }
  if (!managerId) {
    showAlert(
      'Utente manager non riconosciuto (manca id sessione). Ricarica la pagina e riprova.',
      'error'
    );
    return;
  }

  const needsSpostamento =
    candidato.disponibilita === DISPONIBILITA_SPOSTABILE ||
    candidato.disponibilita === DISPONIBILITA_IMPEGNATO ||
    Boolean(candidato.impegnoLavoroId);

  if (needsSpostamento && candidato.impegnoLavoroId) {
    const tipo =
      candidato.disponibilita === DISPONIBILITA_SPOSTABILE
        ? 'spostabile con conferma'
        : 'impegnato (override manager)';
    const sotto = candidato.origineSottoSogliaDopoPrestito
      ? '\n\nAttenzione: il lavoro di origine rischia di restare sotto equipaggio minimo.'
      : '';
    const ok = window.confirm(
      `${candidato.nome} risulta ${tipo}${candidato.impegnoLavoroNome ? ` su «${candidato.impegnoLavoroNome}»` : ''}.\n\nConfermi lo spostamento? Verrà registrato un doppio movimento (sostituzione qui + buco/sospensione per assenza sul lavoro di origine).${sotto}`
    );
    if (!ok) return;
  } else if (candidato.disponibilita === DISPONIBILITA_LIBERO) {
    const ok = window.confirm(`Assegnare ${candidato.nome} come sostituto e riattivare il lavoro?`);
    if (!ok) return;
  } else {
    const ok = window.confirm(`Assegnare ${candidato.nome} come sostituto e riattivare il lavoro?`);
    if (!ok) return;
  }

  try {
    const result = await assegnaSostitutoDaStandby({
      lavoroId,
      sostitutoOperaioId: candidato.operaioId,
      managerId,
      confermaSpostamento: Boolean(candidato.impegnoLavoroId),
      impegnoLavoroId: candidato.impegnoLavoroId || null
    });
    const extra = result.doppioMovimento
      ? ' Doppio movimento registrato sul lavoro di origine.'
      : '';
    const squadra = result.isLavoroSquadra
      ? ' Sostituzione registrata sull\'equipaggio del giorno (squadra anagrafica invariata).'
      : '';
    showAlert(`Sostituto assegnato: ${candidato.nome}. Lavoro riattivato.${extra}${squadra}`, 'success');
    closeSostitutoAssenzaModal();
    await refreshAssenzeSegnalateBanner();
    if (typeof sostitutiUiDeps?.reloadLavori === 'function') {
      await sostitutiUiDeps.reloadLavori();
    } else if (typeof sostitutiUiDeps?.renderLavori === 'function') {
      await sostitutiUiDeps.renderLavori();
    }
  } catch (e) {
    console.error('[Gestione Lavori] assegna sostituto:', e);
    showAlert(e.message || 'Errore assegnazione sostituto', 'error');
  }
}

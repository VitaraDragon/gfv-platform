/**
 * Voce dashboard dell'hub Trattamenti.
 * Con l'interruttore spento non aggiunge nulla al DOM.
 * @module modules/trattamenti/js/voce-dashboard-trattamenti
 */

import { hubTrattamentiVisibileAsync } from '../../../shared/js/modulo-trattamenti-gate.js';

export const HREF_HUB_TRATTAMENTI = '../modules/trattamenti/views/trattamenti-hub-standalone.html';

function creaCard() {
  const section = document.createElement('div');
  section.className = 'dashboard-section dashboard-section--module-tile';
  section.innerHTML =
    '<a href="' + HREF_HUB_TRATTAMENTI + '" class="dashboard-module-tile" data-module="trattamenti" data-gfv-voce-trattamenti="1" style="--module-accent:#2E7D32;">' +
    '<span class="dashboard-module-tile__icon" aria-hidden="true">🌿</span>' +
    '<span class="dashboard-module-tile__body">' +
    '<span class="dashboard-module-tile__title">Trattamenti</span>' +
    '<span class="dashboard-module-tile__desc">Registro unico aziendale: colture, lavori e conformità.</span>' +
    '</span></a>';
  return section;
}

/**
 * Inserisce la voce solo se l'hub è visibile (modulo + manager/admin).
 * @param {ParentNode|null|undefined} container
 * @param {{ gatingAttivo?: boolean, tenant?: object|null, now?: Date, ruoli?: string[]|null }} [options]
 * @returns {Promise<boolean>}
 */
export async function applicaVoceDashboardTrattamenti(container, options = {}) {
  if (!container || typeof container.querySelector !== 'function') return false;
  // Già presente (es. da createTrattamentiCard su availableModules): niente duplicati.
  if (container.querySelector('[data-gfv-voce-trattamenti]')) return true;
  const visibile = await hubTrattamentiVisibileAsync(options);
  if (!visibile) return false;

  const nav = container.querySelector('.dashboard-module-menu__nav');
  const grid = container.querySelector('.dashboard-module-entry-grid');
  if (nav) {
    const nelMenu = creaCard();
    nelMenu.classList.add('dashboard-section--in-menu');
    nav.appendChild(nelMenu);
    const countEl = container.querySelector('.dashboard-module-menu__trigger-count');
    if (countEl) {
      countEl.textContent = String(nav.children.length);
      countEl.setAttribute('aria-label', nav.children.length + ' moduli attivi');
    }
  }
  if (grid) {
    const shell = document.createElement('div');
    shell.className = 'dashboard-module-tile-shell';
    shell.appendChild(creaCard());
    grid.appendChild(shell);
  }
  if (!nav && !grid) container.appendChild(creaCard());
  return true;
}

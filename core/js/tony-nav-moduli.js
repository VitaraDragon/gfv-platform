/**
 * Navigazione locale di Tony: prima Tony Avanzato, poi il modulo della pagina di arrivo.
 * Una sola lista: moduli effettivi (pagati, prova, bundle).
 * @module core/js/tony-nav-moduli
 */

import {
  getRequiredModuleForTarget,
  hasActiveModule,
  moduleLabel
} from '../config/tony-module-gate.js';

export const TESTO_MENU_MODULI = 'menu dei moduli (pulsante in alto a sinistra)';

/**
 * @param {string[]|null|undefined} moduliAttivi
 * @returns {boolean}
 */
export function tonyAvanzatoDaModuli(moduliAttivi) {
  return hasActiveModule(moduliAttivi, 'tony');
}

/**
 * @param {{
 *   tonyAvanzato?: boolean,
 *   moduliAttivi?: string[],
 *   target?: string,
 *   messaggioUtente?: string
 * }} opts
 * @returns {{ naviga: boolean, testo: string }}
 */
export function decidiNavigazioneTonyLocale(opts) {
  const o = opts || {};
  const moduli = Array.isArray(o.moduliAttivi) ? o.moduliAttivi : [];
  const avanzato = o.tonyAvanzato === true || (o.tonyAvanzato !== false && tonyAvanzatoDaModuli(moduli));
  const target = String(o.target || '').trim();
  const modulo = getRequiredModuleForTarget(target);
  const manodopera = hasActiveModule(moduli, 'manodopera');
  const msg = String(o.messaggioUtente || '');
  const creaLavoro = /\b(crea(\s+un)?\s+lavoro|nuovo\s+lavoro)\b/i.test(msg);

  if (!avanzato) {
    if (creaLavoro || modulo === 'manodopera' || /lavor/i.test(target)) {
      if (!manodopera) {
        return {
          naviga: false,
          testo: 'Con il tuo piano i lavori si registrano nel Diario attività: apri il ' + TESTO_MENU_MODULI + ' e scegli Diario attività.'
        };
      }
      return {
        naviga: false,
        testo: 'Per creare o aprire i lavori serve il modulo Tony Avanzato. Intanto puoi usare Gestione lavori dal ' + TESTO_MENU_MODULI + '.'
      };
    }
    if (modulo && !hasActiveModule(moduli, modulo)) {
      return {
        naviga: false,
        testo: 'Il modulo ' + moduleLabel(modulo) + ' non è attivo sul tuo piano. Puoi attivarlo dalla pagina Abbonamento.'
      };
    }
    return {
      naviga: false,
      testo: 'Senza Tony Avanzato ti spiego i passi a mano: apri il ' + TESTO_MENU_MODULI + ' e scegli la pagina che ti serve.'
    };
  }

  if (modulo && !hasActiveModule(moduli, modulo)) {
    if (modulo === 'manodopera') {
      return {
        naviga: false,
        testo: 'Per creare lavori serve il modulo Manodopera, che non è attivo. Puoi attivarlo dalla pagina Abbonamento. Con il tuo piano i lavori si registrano nel Diario attività: apri il ' + TESTO_MENU_MODULI + ' e scegli Diario attività.'
      };
    }
    return {
      naviga: false,
      testo: 'Il modulo ' + moduleLabel(modulo) + ' non è attivo sul tuo piano. Puoi attivarlo dalla pagina Abbonamento.'
    };
  }

  return { naviga: true, testo: '' };
}

/**
 * Legge i moduli effettivi già pubblicati in pagina.
 * @returns {string[]}
 */
export function tonyPersistiTurnoLocale(userText, assistantText) {
  try {
    if (typeof window === 'undefined' || !window.Tony || !Array.isArray(window.Tony.chatHistory)) return;
    if (userText && String(userText).trim()) {
      window.Tony.chatHistory.push({ role: 'user', parts: [{ text: String(userText).trim() }] });
    }
    if (assistantText && String(assistantText).trim()) {
      window.Tony.chatHistory.push({ role: 'model', parts: [{ text: String(assistantText).trim() }] });
    }
    while (window.Tony.chatHistory.length > 80) window.Tony.chatHistory.shift();
    if (typeof window.__tonySaveTonyState === 'function') window.__tonySaveTonyState();
  } catch (e) { /* ignore */ }
}

export function moduliAttiviPerTonyLocale() {
  try {
    if (typeof window === 'undefined') return [];
    if (Array.isArray(window.__gfvModuliAttiviE2eOverride)) return window.__gfvModuliAttiviE2eOverride.slice();
    if (Array.isArray(window.__gfvModuliAttivi)) return window.__gfvModuliAttivi.slice();
    const ctx = window.Tony && window.Tony.context;
    if (ctx && ctx.dashboard && Array.isArray(ctx.dashboard.moduli_attivi)) return ctx.dashboard.moduli_attivi.slice();
    if (ctx && Array.isArray(ctx.moduli_attivi)) return ctx.moduli_attivi.slice();
    if (window.__gfvTenantData && typeof window.__gfvResolveEffectiveModules === 'function') {
      const resolved = window.__gfvResolveEffectiveModules(window.__gfvTenantData);
      if (Array.isArray(resolved)) return resolved.slice();
    }
  } catch (e) { /* ignore */ }
  return [];
}

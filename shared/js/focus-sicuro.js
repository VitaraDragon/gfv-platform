/**
 * Nasconde un riquadro senza lasciare il focus su un discendente.
 * Prima di aria-hidden e inert, se il focus è dentro, lo sposta sul trigger
 * oppure toglie il focus. All'apertura toglie inert e aria-hidden.
 *
 * @module shared/js/focus-sicuro
 */

function elementoVisibileFocalizzabile(el) {
  if (!el || typeof el.focus !== 'function') return false;
  if (el.disabled) return false;
  if (el.getAttribute && el.getAttribute('aria-hidden') === 'true') return false;
  if (el.inert) return false;
  if (typeof el.closest === 'function' && el.closest('[inert], [aria-hidden="true"]')) return false;
  if (el.hidden) return false;
  const style = typeof window !== 'undefined' && window.getComputedStyle
    ? window.getComputedStyle(el)
    : null;
  if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
  return true;
}

/**
 * @param {Element|null|undefined} el
 * @param {Element|null|undefined} trigger
 */
export function nascondiConFocusSicuro(el, trigger) {
  if (!el) return;
  const attivo = typeof document !== 'undefined' ? document.activeElement : null;
  if (attivo && typeof el.contains === 'function' && el.contains(attivo)) {
    if (elementoVisibileFocalizzabile(trigger)) {
      trigger.focus();
    } else if (typeof attivo.blur === 'function') {
      attivo.blur();
    }
  }
  el.setAttribute('aria-hidden', 'true');
  el.inert = true;
}

/**
 * @param {Element|null|undefined} el
 */
export function mostraConFocusSicuro(el) {
  if (!el) return;
  el.inert = false;
  el.setAttribute('aria-hidden', 'false');
}

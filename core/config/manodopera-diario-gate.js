/**
 * Gate Manodopera ↔ Diario.
 * Manodopera spenta: solo Diario. Accesa: Gestione lavori; il Diario non crea attività.
 * @module core/config/manodopera-diario-gate
 */

/**
 * @param {string[]|null|undefined} modules
 * @returns {boolean}
 */
export function tenantHasManodopera(modules) {
  if (!Array.isArray(modules)) return false;
  return modules.some((id) => String(id || '').toLowerCase() === 'manodopera');
}

/**
 * Destinazione elenco lavori / attività conto terzi.
 * `da_pianificare` esiste solo in Gestione lavori: senza Manodopera non c'è href.
 * @param {{ hasManodopera?: boolean, stato?: string, from?: 'core'|'module' }} opts
 * @returns {string} href relativo, oppure '' se la voce va nascosta
 */
export function registroLavoriHref(opts) {
  const hasManodopera = !!(opts && opts.hasManodopera);
  const stato = opts && opts.stato ? String(opts.stato) : '';
  const fromModule = opts && opts.from === 'module';
  const core = fromModule ? '../../../core/' : '';

  if (stato === 'da_pianificare') {
    if (!hasManodopera) return '';
    return core + 'admin/gestione-lavori-standalone.html?stato=da_pianificare';
  }

  const params = new URLSearchParams();
  params.set('contoTerzi', 'true');
  if (stato) params.set('stato', stato);
  const query = params.toString();

  if (hasManodopera) {
    return core + 'admin/gestione-lavori-standalone.html?' + query;
  }
  return core + 'attivita-standalone.html?' + query;
}

/**
 * Riscrive i link con `data-gfv-registro` (in_corso, completato, da_pianificare, conto_terzi).
 * @param {ParentNode|null|undefined} root
 * @param {boolean} hasManodopera
 */
export function applyRegistroLavoriLinks(root, hasManodopera) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  root.querySelectorAll('[data-gfv-registro]').forEach((el) => {
    const kind = el.getAttribute('data-gfv-registro') || '';
    const from = el.getAttribute('data-gfv-registro-from') === 'core' ? 'core' : 'module';
    const stato = kind === 'conto_terzi' ? '' : kind;
    const href = registroLavoriHref({ hasManodopera, stato, from });
    if (!href) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.setAttribute('href', href);
  });
}

/**
 * Clic sui link registro prima che i moduli siano noti: aspetta la stessa lettura
 * e poi apre la destinazione già scritta da applyRegistroLavoriLinks.
 * Dopo il caricamento il clic resta quello nativo del link.
 * @param {ParentNode|Document|null|undefined} root
 * @param {Promise<boolean>|boolean} moduliPromise
 * @returns {Promise<boolean>}
 */
export function collegaClickRegistroLavoriInAttesa(root, moduliPromise) {
  let pronto = false;
  const pending = Promise.resolve(moduliPromise).then((hasManodopera) => {
    applyRegistroLavoriLinks(root, !!hasManodopera);
    pronto = true;
    return !!hasManodopera;
  }).catch(() => {
    applyRegistroLavoriLinks(root, false);
    pronto = true;
    return false;
  });

  if (!root || typeof root.addEventListener !== 'function') {
    return pending;
  }

  root.addEventListener('click', (event) => {
    if (pronto) return;
    const target = event.target;
    const el = target && typeof target.closest === 'function'
      ? target.closest('[data-gfv-registro]')
      : null;
    if (!el) return;
    if (typeof root.contains === 'function' && !root.contains(el) && root !== el) {
      return;
    }
    event.preventDefault();
    pending.then(() => {
      if (el.hidden) return;
      const href = el.getAttribute('href');
      if (!href) return;
      const view = root.defaultView || (typeof window !== 'undefined' ? window : null);
      if (view && view.location) view.location.href = href;
    });
  });

  return pending;
}

/**
 * «Registra nel diario» vs «Nuovo lavoro» (seminativo e pagine simili).
 * @param {ParentNode|null|undefined} root
 * @param {boolean} hasManodopera
 */
export function applyDiarioVsLavoroCta(root, hasManodopera) {
  if (!root || typeof root.getElementById !== 'function') return;
  const diario = root.getElementById('link-diario');
  const lavoro = root.getElementById('link-nuovo-lavoro');
  if (diario) diario.hidden = !!hasManodopera;
  if (lavoro) lavoro.hidden = !hasManodopera;
}

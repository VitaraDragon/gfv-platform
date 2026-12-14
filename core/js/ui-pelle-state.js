/**
 * Stato pelle Proposta: funzioni pure (niente DOM, niente catalogo copiato).
 * Il catalogo moduli resta `MODULE_CATALOG` in dashboard-hub.js.
 * @module core/js/ui-pelle-state
 */

export const PELLE_FLAG_ID = 'uiPelleProposta';
export const PELLE_DESKTOP_MQ = '(min-width: 1024px)';

/** Accento solo bordo. Chiave = data-gfv-module (o contoTerzi se body già in quella modalità). */
export const PELLE_ACCENT = {
  home: '#1c1917',
  frutteto: '#FF6F00',
  vigneto: '#6A1B9A',
  seminativo: '#C9A227',
  orticole: '#E65100',
  manodopera: '#1f6b3a',
  parcoMacchine: '#1565C0',
  contoTerzi: '#EF6C00',
  meteo: '#0288D1',
  oliveto: '#2E7D32',
  trattamenti: '#2E7D32',
  lavori: '#2E8B57',
  terreni: '#1f6b3a',
  report: '#1c1917',
  entrate: '#0F766E',
  magazzino: '#2E7D32'
};

/** Pagine che non prendono la pelle. Il campo e il login restano com’erano. */
export const PELLE_SKIP_FRAGMENTS = [
  'field-workspace',
  '/mobile/',
  'login-standalone',
  'registrazione-standalone',
  'registrazione-invito',
  'reset-password',
  'simulator-dev',
  'prodotti-test',
  'terreni-test',
  '/dev/'
];

/** Primo frammento che compare nel path vince. `dashboard-standalone.html` è il nome file esatto, non gli hub. */
export const PELLE_PATH_MODULES = [
  ['/modules/magazzino/', 'magazzino'],
  ['/modules/frutteto/', 'frutteto'],
  ['/modules/vigneto/', 'vigneto'],
  ['/modules/seminativo/', 'seminativo'],
  ['/modules/orticole/', 'orticole'],
  ['/modules/manodopera/', 'manodopera'],
  ['/modules/macchine/', 'parcoMacchine'],
  ['/modules/conto-terzi/', 'contoTerzi'],
  ['/modules/meteo/', 'meteo'],
  ['/modules/report/', 'report'],
  ['/modules/trattamenti/', 'trattamenti'],
  ['/modules/vendemmia-meccanica/', 'contoTerzi'],
  ['gestione-lavori', 'lavori'],
  ['validazione-ore', 'manodopera'],
  ['impegni-giornalieri', 'manodopera'],
  ['terreni-standalone', 'terreni'],
  ['mappa-aziendale', 'terreni'],
  ['entrate-standalone', 'entrate'],
  ['attivita-standalone', 'diarioAttivita']
];

/**
 * Voci shell. `catalogId` legge etichetta e href da MODULE_CATALOG.
 * Home e Impostazioni non sono moduli a pagamento.
 * Gestione lavori segue Manodopera (`requireManodopera`): senza modulo non sta nel menu.
 * `optional` si nasconde se `moduliAttivi` è già noto e non contiene l'id.
 */
export const PELLE_SHELL_ORDER = [
  { id: 'home', label: 'Home', hint: 'Tony e oggi', href: 'dashboard-standalone.html' },
  { catalogId: 'terreni', hint: 'Anagrafica e mappa' },
  { id: 'lavori', label: 'Gestione lavori', hint: 'Lista e dettaglio', href: 'admin/gestione-lavori-standalone.html', requireManodopera: true },
  // Prima delle colture: con molti moduli attivi le Azioni rapide (max 6) non lo tagliano.
  { catalogId: 'trattamenti', hint: 'Registro unico e conformità', optional: true, requireManagerOrAdmin: true },
  { catalogId: 'vigneto', hint: 'Anagrafica e vendemmia', optional: true },
  { catalogId: 'frutteto', hint: 'Anagrafica e raccolta', optional: true },
  { catalogId: 'seminativo', hint: 'Campagne e raccolta', optional: true },
  { catalogId: 'orticole', hint: 'Campagne e raccolta', optional: true },
  { catalogId: 'manodopera', hint: 'Squadre e ore', optional: true },
  { catalogId: 'magazzino', hint: 'Prodotti e movimenti', optional: true },
  { catalogId: 'parcoMacchine', hint: 'Trattori e scadenze', optional: true },
  { catalogId: 'contoTerzi', hint: 'Clienti e preventivi', optional: true },
  { catalogId: 'meteo', hint: 'Sede e campi', optional: true },
  { catalogId: 'report', hint: 'Bilancio per area', optional: true },
  {
    id: 'entrate',
    label: 'Vendite ed entrate',
    hint: 'Incassi e vendite',
    href: 'admin/entrate-standalone.html',
    requireManagerOrAdmin: true
  },
  { catalogId: 'diarioAttivita', hint: 'Diario', hideWhenManodopera: true },
  { catalogId: 'abbonamento', hint: 'Piano e moduli', menu: 'opzioni' },
  { catalogId: 'statistiche', hint: 'Numeri' },
  { id: 'impostazioni', label: 'Impostazioni', hint: 'Azienda e account', href: 'admin/impostazioni-standalone.html' }
];

const HOME_SKIP = {
  home: true,
  impostazioni: true,
  abbonamento: true,
  statistiche: true,
  diarioAttivita: true
};

/**
 * @param {{ host?: boolean, fieldWorkspace?: boolean, flagOn?: boolean, desktop?: boolean, surface?: string }} input
 */
export function computePelleState(input) {
  const host = !!(input && input.host);
  const field = !!(input && input.fieldWorkspace);
  if (!host || field) {
    return {
      apply: false,
      pelle: 'oggi',
      shell: 'phone',
      mountShell: false,
      mountCards: false,
      mountHome: false
    };
  }
  const flagOn = !!(input && input.flagOn);
  const desktop = !!(input && input.desktop);
  return {
    apply: true,
    pelle: flagOn ? 'proposta' : 'oggi',
    shell: desktop ? 'desktop' : 'phone',
    mountShell: flagOn,
    mountCards: flagOn && !desktop,
    mountHome: flagOn && input.surface === 'home'
  };
}

/**
 * @param {string} pathname
 * @returns {boolean}
 */
export function isFieldWorkspacePath(pathname) {
  return String(pathname || '').replace(/\\/g, '/').indexOf('field-workspace') >= 0;
}

/**
 * Operaio e caposquadra non vedono la barra moduli (graffetta, mappa, ingranaggio).
 * L’ultimo ingresso «workspace» basta. «dashboard» lascia la barra: è il manager,
 * anche se sullo stesso account c’è il ruolo caposquadra.
 * Senza ingresso, contano i ruoli in sessione. Il manager o l’amministratore tengono la barra.
 * @param {{ ultimo?: string, ruoli?: string[] }} [input]
 * @returns {boolean}
 */
export function nascondiShellPerProfiloCampo(input) {
  const src = input || {};
  const ultimo = String(src.ultimo || '');
  if (ultimo === 'dashboard') return false;
  if (ultimo === 'workspace') return true;
  const ruoli = Array.isArray(src.ruoli) ? src.ruoli : [];
  const low = ruoli.map((r) => String(r || '').toLowerCase());
  const manager = low.indexOf('manager') >= 0 || low.indexOf('amministratore') >= 0;
  const campo = low.indexOf('operaio') >= 0 || low.indexOf('caposquadra') >= 0;
  return !manager && campo;
}

/**
 * @param {string} pathname
 * @returns {boolean}
 */
export function isPelleSkippedPath(pathname) {
  const p = String(pathname || '').replace(/\\/g, '/').toLowerCase();
  return PELLE_SKIP_FRAGMENTS.some((fragment) => p.indexOf(fragment) >= 0);
}

/**
 * @param {string} pathname
 * @returns {string}
 */
export function moduleFromPath(pathname) {
  const p = String(pathname || '').replace(/\\/g, '/');
  const file = p.split('/').pop() || '';
  if (file === 'dashboard-standalone.html') return 'home';
  for (let i = 0; i < PELLE_PATH_MODULES.length; i += 1) {
    const frag = PELLE_PATH_MODULES[i][0];
    const mod = PELLE_PATH_MODULES[i][1];
    if (p.indexOf(frag) >= 0) return mod;
  }
  return '';
}

/** Pagine impianto condivise: il file sta nel vigneto, il colore segue ?coltura=. */
const SHARED_COLTURA_FILES = {
  'calcolo-materiali-standalone.html': true,
  'pianifica-impianto-standalone.html': true
};

const COLTURA_TO_MODULE = {
  frutteto: 'frutteto',
  vigneto: 'vigneto',
  oliveto: 'oliveto'
};

export function moduleFromLocation(pathname, search) {
  const file = String(pathname || '').replace(/\\/g, '/').split('/').pop() || '';
  if (SHARED_COLTURA_FILES[file]) {
    const coltura = String(new URLSearchParams(String(search || '').replace(/^\?/, '')).get('coltura') || '').toLowerCase();
    if (COLTURA_TO_MODULE[coltura]) return COLTURA_TO_MODULE[coltura];
  }
  return moduleFromPath(pathname);
}

/**
 * @param {Record<string, { label?: string, href?: string }>|null|undefined} catalog
 * @param {string[]|null|undefined} moduliAttivi null = non ancora noti (i moduli optional restano visibili)
 * @param {Array} [order]
 * @param {string[]|null|undefined} [ruoli] ruoli tenant; serve per voci requireManagerOrAdmin
 */
export function visibleShellEntries(catalog, moduliAttivi, order, ruoli) {
  const active = Array.isArray(moduliAttivi) ? moduliAttivi : null;
  const list = Array.isArray(order) ? order : PELLE_SHELL_ORDER;
  const out = [];
  list.forEach((item) => {
    if (item.catalogId) {
      const meta = catalog && catalog[item.catalogId];
      if (!meta || !meta.href) return;
      if (item.hideWhenManodopera && active && active.indexOf('manodopera') >= 0) return;
      if (item.optional && active && active.indexOf(item.catalogId) < 0) return;
      if (
        item.requireManagerOrAdmin &&
        Array.isArray(ruoli) &&
        ruoli.length > 0 &&
        !puoGestireUtenti(ruoli)
      ) {
        return;
      }
      out.push({
        id: item.catalogId,
        label: meta.label || item.catalogId,
        hint: item.hint || '',
        href: meta.href,
        menu: item.menu || ''
      });
      return;
    }
    if (!item.href || !item.label) return;
    if (item.requireManodopera && active && active.indexOf('manodopera') < 0) return;
    if (
      item.requireManagerOrAdmin &&
      Array.isArray(ruoli) &&
      ruoli.length > 0 &&
      !puoGestireUtenti(ruoli)
    ) {
      return;
    }
    out.push({
      id: item.id,
      label: item.label,
      hint: item.hint || '',
      href: item.href
    });
  });
  return out;
}

/**
 * Quattro–sei azioni in home. Il resto del catalogo sta nello shell.
 * @param {Array<{ id: string, label: string, hint: string, href: string }>} entries
 * @param {number} [max]
 */
export function homeActionsFromShell(entries, max) {
  const limit = typeof max === 'number' ? max : 6;
  return (entries || []).filter((e) => e && !HOME_SKIP[e.id]).slice(0, limit);
}

/** Impostazioni e le voci con menu «opzioni» non stanno nell’elenco moduli. */
export function moduleMenuEntries(entries) {
  return (entries || []).filter((e) => e && e.id !== 'impostazioni' && e.menu !== 'opzioni');
}

/**
 * Chi può gestire utenti e inviti (manager / amministratore). Non dipende dal modulo Manodopera.
 * @param {string[]|null|undefined} ruoli
 */
export function puoGestireUtenti(ruoli) {
  const low = (Array.isArray(ruoli) ? ruoli : []).map((r) => String(r || '').toLowerCase());
  return low.indexOf('manager') >= 0 || low.indexOf('amministratore') >= 0;
}

/**
 * Menu ingranaggio: Impostazioni, (Gestisci utenti per manager/admin), voci «opzioni», Guide, Logout.
 * @param {Array} entries
 * @param {string[]} [ruoli] ruoli dell'utente nel tenant corrente
 */
export function accountMenuEntries(entries, ruoli) {
  const fromShell = (entries || []).filter((e) => e && e.menu === 'opzioni');
  const gestisciUtenti = puoGestireUtenti(ruoli)
    ? [{ id: 'gestisciUtenti', label: 'Gestisci utenti', hint: 'Inviti e permessi', href: 'admin/gestisci-utenti-standalone.html' }]
    : [];
  return [
    { id: 'impostazioni', label: 'Impostazioni', hint: 'Azienda e account', href: 'admin/impostazioni-standalone.html' },
    ...gestisciUtenti,
    ...fromShell,
    { id: 'guide', label: 'Guide', hint: 'Come si usa', href: '../documentazione-utente/index.html', blank: true },
    { id: 'logout', label: 'Logout', hint: 'Esci dall’account', action: 'logout' }
  ];
}

export function mapMenuEntries() {
  return [
    { id: 'mappa', label: 'Mappa aziendale', hint: 'Terreni e lavori', href: 'mappa-aziendale-standalone.html' }
  ];
}

/**
 * Opt-out schede pelle: un solo attributo, `data-gfv-pelle-list="off"` sull’host
 * (tipicamente `.table-responsive` / `.table-container`). Con "off" la tabella resta
 * editabile; non usare altri flag (es. data-gfv-pelle-cards).
 * @param {Element|{ getAttribute?: Function, closest?: Function }|null|undefined} el
 * @returns {boolean}
 */
export function isPelleListHostEnabled(el) {
  if (!el || typeof el.getAttribute !== 'function') return true;
  if (el.getAttribute('data-gfv-pelle-list') === 'off') return false;
  if (typeof el.closest === 'function' && el.closest('[data-gfv-pelle-list="off"]')) return false;
  return true;
}

/**
 * Filtra gli host candidati alle schede lista (stessa logica di listHosts in ui-pelle.js).
 * Esclude modal, nest, e host con data-gfv-pelle-list="off".
 * @param {ArrayLike<Element|{ closest?: Function, parentElement?: Element|null, getAttribute?: Function }>|null|undefined} nodes
 * @returns {Array}
 */
export function filterPelleListHosts(nodes) {
  const list = Array.from(nodes || []);
  return list.filter((el) => {
    if (!el) return false;
    if (typeof el.closest === 'function') {
      if (el.closest('.modal') || el.closest('.gfv-pelle-cards')) return false;
      const parent = el.parentElement;
      if (parent && typeof parent.closest === 'function'
        && parent.closest('[data-gfv-pelle-list], .table-responsive, .table-container')) {
        return false;
      }
    }
    return isPelleListHostEnabled(el);
  });
}

/**
 * Scheda da una riga tabella: titolo, fino a 3 fatti, stato, azioni.
 * @param {string[]} headers
 * @param {Array<{ alert?: boolean, cells: Array<{ text?: string, html?: string }> }>} rows
 */
export function cardsModelFromRows(headers, rows) {
  const heads = Array.isArray(headers) ? headers : [];
  const actionIdx = heads.findIndex((h) => /azioni/i.test(String(h || '')));
  const statoIdx = heads.findIndex((h) => /^stato$/i.test(String(h || '').trim()));
  const dettaglioIdx = heads.findIndex((h) => /dettaglio\s+spese/i.test(String(h || '').trim()));
  const costoIdx = heads.findIndex((h) => /^costo/i.test(String(h || '').trim()));
  return (rows || []).map((row) => {
    const cells = (row && row.cells) || [];
    const title = cells[0] ? String(cells[0].text || '').trim() : '';
    const facts = [];
    const skipFact = new Set([0, actionIdx, statoIdx, dettaglioIdx, costoIdx].filter((index) => index >= 0));
    const factLimit = costoIdx >= 0 ? 2 : 3;
    cells.forEach((cell, i) => {
      if (skipFact.has(i)) return;
      if (facts.length >= factLimit) return;
      const text = String((cell && cell.text) || '').replace(/\s+/g, ' ').trim();
      if (!text) return;
      const label = heads[i] ? String(heads[i]).trim() : '';
      facts.push(label ? label + ': ' + text : text);
    });
    if (costoIdx >= 0 && cells[costoIdx]) {
      const text = String(cells[costoIdx].text || '').replace(/\s+/g, ' ').trim();
      if (text) {
        const label = heads[costoIdx] ? String(heads[costoIdx]).trim() : 'Costo';
        facts.push(label + ': ' + text);
      }
    }
    const dettaglioHtml = dettaglioIdx >= 0 && cells[dettaglioIdx] ? String(cells[dettaglioIdx].html || '') : '';
    const azioniHtml = actionIdx >= 0 && cells[actionIdx] ? String(cells[actionIdx].html || '') : '';
    return {
      title: title || 'Voce',
      facts,
      statoHtml: statoIdx >= 0 && cells[statoIdx] ? String(cells[statoIdx].html || '') : '',
      actionsHtml: [dettaglioHtml, azioniHtml].filter(Boolean).join(' '),
      alert: !!(row && row.alert)
    };
  });
}

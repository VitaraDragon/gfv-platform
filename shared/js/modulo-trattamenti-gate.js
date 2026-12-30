/**
 * Gate unico del modulo Trattamenti (Fase 1–6).
 * La decisione è pura. La lettura del tenant, se l'interruttore è acceso, sta solo negli helper async.
 * Con l'interruttore spento gli helper rispondono true senza leggere il tenant.
 * @module shared/js/modulo-trattamenti-gate
 */

import { hasModuleAccessFromTenant } from '../../core/utils/module-access-resolver.js';

export const MODULO_TRATTAMENTI_ID = 'trattamenti';

/** Interruttore unico dell'Opzione A. Acceso: il modulo segue i moduli effettivi (pagato, prova, bundle). */
export const MODULO_TRATTAMENTI_GATING_ATTIVO = true;

/** Regola di retrocompatibilità predisposta, non attiva. */
export const MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA = false;

/**
 * Campo dedicato del tenant, da scrivere in futuro solo con Admin SDK.
 * Oggi nessun tenant lo ha.
 * @param {object|null|undefined} tenant
 * @returns {boolean}
 */
export function retrocompatTrattamentiTenant(tenant) {
  return !!(tenant && tenant.trattamentiRetrocompat === true);
}

/**
 * Con l'interruttore spento è true per tutti: le pagine non cambiano.
 * @param {object|null|undefined} tenant
 * @param {Date} [now]
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean }} [options]
 *   `options` serve ai test, per accendere l'interruttore senza cambiare le costanti.
 * @returns {boolean}
 */
export function isModuloTrattamentiAttivo(tenant, now = new Date(), options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return true;

  if (hasModuleAccessFromTenant(tenant, MODULO_TRATTAMENTI_ID, now)) return true;

  const retrocompatAttiva = opts.retrocompatAttiva ?? MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA;
  if (retrocompatAttiva && retrocompatTrattamentiTenant(tenant)) return true;

  return false;
}

/** Cache di pagina: solo la lettura reale del tenant, non i tenant passati dai test. */
let cachePagina;

/**
 * Con l'interruttore spento è true e non legge il tenant.
 * Errore di lettura → false solo a interruttore acceso.
 * `options.tenant` e `options.gatingAttivo` servono ai test.
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean, tenant?: object|null, now?: Date }} [options]
 * @returns {Promise<boolean>}
 */
export async function isModuloTrattamentiAttivoAsync(options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return true;
  if (opts.tenant !== undefined) {
    return isModuloTrattamentiAttivo(opts.tenant, opts.now, opts);
  }
  if (opts.gatingAttivo == null && cachePagina !== undefined) return cachePagina;
  try {
    const { getCurrentTenant } = await import('../../core/services/tenant-service.js');
    const tenant = await getCurrentTenant();
    const attivo = isModuloTrattamentiAttivo(tenant, opts.now, opts);
    if (opts.gatingAttivo == null) cachePagina = attivo;
    return attivo;
  } catch (err) {
    if (opts.gatingAttivo == null) cachePagina = false;
    return false;
  }
}

/**
 * Lettura sincrona per la UI. Interruttore spento → true.
 * Interruttore acceso e tenant non ancora noto → false, poi la pagina si aggiorna.
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean, tenant?: object|null, now?: Date }} [options]
 * @param {() => void} [onPronto]
 * @returns {boolean}
 */
export function moduloTrattamentiAttivoNota(options = {}, onPronto) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return true;
  if (opts.tenant !== undefined) return isModuloTrattamentiAttivo(opts.tenant, opts.now, opts);
  if (cachePagina !== undefined) return cachePagina;
  if (opts.gatingAttivo == null && typeof onPronto === 'function') {
    void isModuloTrattamentiAttivoAsync().then(() => onPronto());
  }
  return false;
}

/**
 * False solo per la categoria fitosanitaria `trattamenti` quando il modulo non è attivo.
 * `concimazione` (e ogni altra categoria) resta consentita.
 * @param {string|null|undefined} codiceCategoria
 * @param {{ gatingAttivo?: boolean, tenant?: object|null, now?: Date }} [options]
 * @returns {Promise<boolean>}
 */
export async function creaRecordFitosanitarioDaLavoroConsentito(codiceCategoria, options = {}) {
  if (codiceCategoria !== 'trattamenti') return true;
  return isModuloTrattamentiAttivoAsync(options);
}

/**
 * Sync o scollega del record collegato dopo la modifica di un lavoro.
 * Interruttore spento: non salta e non risolve la categoria.
 * @param {string} tipoLavoro
 * @param {(nome: string) => Promise<string|null>} [risolviCodice]
 * @param {{ gatingAttivo?: boolean, codiceCategoria?: string|null, tenant?: object|null, now?: Date }} [options]
 * @returns {Promise<{ salta: boolean }>}
 */
export async function valutaAllineamentoTrattamentoCollegato(tipoLavoro, risolviCodice, options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return { salta: false };
  const codice = opts.codiceCategoria !== undefined
    ? opts.codiceCategoria
    : (typeof risolviCodice === 'function' ? await risolviCodice(tipoLavoro) : null);
  if (codice !== 'trattamenti') return { salta: false };
  const attivo = await isModuloTrattamentiAttivoAsync(opts);
  return { salta: !attivo };
}

/**
 * Storico base del registro fitosanitario: solo se la pagina è dei trattamenti e il modulo non è attivo.
 * Le concimazioni non passano di qui.
 * @param {string|null|undefined} categoria
 * @param {boolean} moduloAttivo
 * @returns {boolean}
 */
export function registroFitosanitarioRidotto(categoria, moduloAttivo) {
  return categoria === 'trattamenti' && moduloAttivo === false;
}

/**
 * Campi Fase 3 (anagrafiche e UE/AGEA). Visibili solo con interruttore acceso e modulo attivo.
 * Interruttore spento: false, senza leggere il tenant. I campi restano nascosti e fuori dal payload.
 * @param {object|null|undefined} tenant
 * @param {Date} [now]
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean }} [options]
 * @returns {boolean}
 */
export function campiFase3TrattamentiVisibili(tenant, now = new Date(), options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return false;
  return isModuloTrattamentiAttivo(tenant, now, opts);
}

/**
 * Come campiFase3TrattamentiVisibili. La lettura del tenant avviene solo a interruttore acceso.
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean, tenant?: object|null, now?: Date }} [options]
 * @returns {Promise<boolean>}
 */
export async function campiFase3TrattamentiVisibiliAsync(options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return false;
  return isModuloTrattamentiAttivoAsync(opts);
}

/** Messaggio della pagina hub quando l'interruttore è spento. Nessun dato viene caricato. */
export const TESTO_HUB_TRATTAMENTI_NON_DISPONIBILE =
  'Il registro unico dei trattamenti non è ancora disponibile.';

/** Sottotitolo delle pagine coltura a modulo Trattamenti spento (storico base in sola lettura). */
export const TESTO_SOTTOTITOLO_TRATTAMENTI_MODULO_SPENTO =
  'Elenco in sola lettura dei lavori di trattamento svolti. Per gestire miscele, dosi, carenze e registro UE/AGEA attiva il modulo Trattamenti in Abbonamento.';

/**
 * Aggiorna il sottotitolo delle pagine trattamenti di coltura quando il modulo è spento.
 * Con modulo attivo lascia il testo HTML invariato.
 * @param {ParentNode|Document|null|undefined} root
 * @param {boolean} moduloAttivo
 */
export function applicaSottotitoloPaginaTrattamenti(root, moduloAttivo) {
  if (moduloAttivo) return;
  const doc = root || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.querySelector !== 'function') return;
  const el = doc.querySelector('[data-trattamenti-page-subtitle]');
  if (el) el.textContent = TESTO_SOTTOTITOLO_TRATTAMENTI_MODULO_SPENTO;
}

export const TESTO_HUB_TRATTAMENTI_RISERVATO =
  'Riservato al titolare e all\'amministratore';

/**
 * Hub registro: solo manager e amministratore (stessa regola di Gestisci utenti).
 * @param {string[]|null|undefined} ruoli
 * @returns {boolean}
 */
export function hubTrattamentiConsentitoRuolo(ruoli) {
  const low = (Array.isArray(ruoli) ? ruoli : []).map((r) => String(r || '').toLowerCase());
  return low.indexOf('manager') >= 0 || low.indexOf('amministratore') >= 0;
}

/**
 * Hub, registro unico e voce in dashboard.
 * Interruttore spento: `spento`, senza leggere il tenant.
 * Interruttore acceso: se i ruoli sono passati, operaio e caposquadra ricevono `riservato`
 * anche senza modulo. Poi `visibile` solo se il modulo è attivo; altrimenti `senza-modulo`.
 * @param {object|null|undefined} tenant
 * @param {Date} [now]
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean, ruoli?: string[]|null }} [options]
 * @returns {'spento'|'visibile'|'senza-modulo'|'riservato'}
 */
export function esitoHubTrattamenti(tenant, now = new Date(), options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return 'spento';
  if (opts.ruoli !== undefined && !hubTrattamentiConsentitoRuolo(opts.ruoli)) return 'riservato';
  if (!isModuloTrattamentiAttivo(tenant, now, opts)) return 'senza-modulo';
  return 'visibile';
}

/**
 * True solo con interruttore acceso, modulo attivo e (se passati) ruolo manager/admin.
 * Con l'interruttore spento è false e non legge il tenant.
 * @param {object|null|undefined} tenant
 * @param {Date} [now]
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean, ruoli?: string[]|null }} [options]
 * @returns {boolean}
 */
export function hubTrattamentiVisibile(tenant, now = new Date(), options = {}) {
  return esitoHubTrattamenti(tenant, now, options) === 'visibile';
}

/**
 * Come hubTrattamentiVisibile. La lettura del tenant avviene solo a interruttore acceso.
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean, tenant?: object|null, now?: Date, ruoli?: string[]|null }} [options]
 * @returns {Promise<boolean>}
 */
export async function hubTrattamentiVisibileAsync(options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return false;
  if (opts.ruoli !== undefined && !hubTrattamentiConsentitoRuolo(opts.ruoli)) return false;
  return isModuloTrattamentiAttivoAsync(opts);
}

/**
 * Come esitoHubTrattamenti. La lettura del tenant avviene solo a interruttore acceso.
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean, tenant?: object|null, now?: Date, ruoli?: string[]|null }} [options]
 * @returns {Promise<'spento'|'visibile'|'senza-modulo'|'riservato'>}
 */
export async function esitoHubTrattamentiAsync(options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return 'spento';
  if (opts.ruoli !== undefined && !hubTrattamentiConsentitoRuolo(opts.ruoli)) return 'riservato';
  const attivo = await isModuloTrattamentiAttivoAsync(opts);
  if (!attivo) return 'senza-modulo';
  return 'visibile';
}

/**
 * Gestione schede etichetta nell'hub.
 * Interruttore spento: false, senza leggere il tenant. Nessuna voce nuova.
 * Interruttore acceso: true solo se il modulo è attivo (moduli effettivi).
 * @param {object|null|undefined} tenant
 * @param {Date} [now]
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean, tenant?: object|null }} [options]
 * @returns {boolean}
 */
export function schedeEtichettaVisibili(tenant, now = new Date(), options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return false;
  const soggetto = tenant !== undefined ? tenant : opts.tenant;
  const istante = now instanceof Date ? now : (opts.now || new Date());
  return isModuloTrattamentiAttivo(soggetto, istante, opts);
}

/**
 * Come schedeEtichettaVisibili. La lettura del tenant avviene solo a interruttore acceso.
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean, tenant?: object|null, now?: Date }} [options]
 * @returns {Promise<boolean>}
 */
export async function schedeEtichettaVisibiliAsync(options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return false;
  return isModuloTrattamentiAttivoAsync(opts);
}

/**
 * «Leggi scheda» nella categoria trattamenti.
 * Interruttore spento: disponibile, come oggi. Non legge il tenant.
 * Interruttore acceso: solo con modulo attivo.
 * Le concimazioni non passano di qui.
 * @param {object|null|undefined} tenant
 * @param {Date} [now]
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean, tenant?: object|null }} [options]
 * @returns {boolean}
 */
export function leggiSchedaTrattamentiDisponibile(tenant, now = new Date(), options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return true;
  const soggetto = tenant !== undefined ? tenant : opts.tenant;
  const istante = now instanceof Date ? now : (opts.now || new Date());
  return isModuloTrattamentiAttivo(soggetto, istante, opts);
}

/**
 * Come leggiSchedaTrattamentiDisponibile. La lettura del tenant avviene solo a interruttore acceso.
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean, tenant?: object|null, now?: Date }} [options]
 * @returns {Promise<boolean>}
 */
export async function leggiSchedaTrattamentiDisponibileAsync(options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return true;
  return isModuloTrattamentiAttivoAsync(opts);
}

/**
 * Export nuovi (Fase 5).
 * Interruttore spento: `spento`, nessun pulsante nuovo e nessuna lettura del tenant.
 * Acceso senza modulo: `base` — solo i lavori, senza dati fitosanitari.
 * Acceso con modulo: `registro` — registro UE/AGEA nell'hub.
 * @param {object|null|undefined} tenant
 * @param {Date} [now]
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean }} [options]
 * @returns {'spento'|'base'|'registro'}
 */
export function esitoExportTrattamenti(tenant, now = new Date(), options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return 'spento';
  return isModuloTrattamentiAttivo(tenant, now, opts) ? 'registro' : 'base';
}

/**
 * Excel/PDF dei lavori nello storico base. Falso con l'interruttore spento e con il modulo attivo.
 * @param {object|null|undefined} tenant
 * @param {Date} [now]
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean }} [options]
 * @returns {boolean}
 */
export function exportBaseTrattamentiVisibile(tenant, now = new Date(), options = {}) {
  return esitoExportTrattamenti(tenant, now, options) === 'base';
}

/**
 * Excel/PDF del registro UE/AGEA nell'hub. Falso con l'interruttore spento e senza modulo.
 * @param {object|null|undefined} tenant
 * @param {Date} [now]
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean }} [options]
 * @returns {boolean}
 */
export function exportRegistroUeVisibile(tenant, now = new Date(), options = {}) {
  return esitoExportTrattamenti(tenant, now, options) === 'registro';
}

/**
 * Come esitoExportTrattamenti. La lettura del tenant avviene solo a interruttore acceso.
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean, tenant?: object|null, now?: Date }} [options]
 * @returns {Promise<'spento'|'base'|'registro'>}
 */
export async function esitoExportTrattamentiAsync(options = {}) {
  const opts = options || {};
  const gatingAttivo = opts.gatingAttivo ?? MODULO_TRATTAMENTI_GATING_ATTIVO;
  if (!gatingAttivo) return 'spento';
  const attivo = await isModuloTrattamentiAttivoAsync(opts);
  return attivo ? 'registro' : 'base';
}

/**
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean, tenant?: object|null, now?: Date }} [options]
 * @returns {Promise<boolean>}
 */
export async function exportBaseTrattamentiVisibileAsync(options = {}) {
  return (await esitoExportTrattamentiAsync(options)) === 'base';
}

/**
 * @param {{ gatingAttivo?: boolean, retrocompatAttiva?: boolean, tenant?: object|null, now?: Date }} [options]
 * @returns {Promise<boolean>}
 */
export async function exportRegistroUeVisibileAsync(options = {}) {
  return (await esitoExportTrattamentiAsync(options)) === 'registro';
}

/**
 * Costo, riferimento, avvisi, azioni. Restano data, impianto/campagna, lavoro, terreno,
 * prodotti usati (col 4), superficie.
 */
export const INDICI_COLONNE_NASCOSTE_STORICO_BASE = Object.freeze([6, 7, 8, 9]);

export const TESTO_STORICO_BASE_VUOTO = 'Nessun lavoro o attività di trattamento in questo periodo.';

/**
 * @param {ParentNode|null|undefined} table
 */
export function applicaColonneStoricoBase(table) {
  if (!table || typeof table.querySelectorAll !== 'function') return;
  const nascondi = new Set(INDICI_COLONNE_NASCOSTE_STORICO_BASE);
  table.querySelectorAll('tr').forEach((tr) => {
    Array.from(tr.children).forEach((cell, i) => {
      cell.style.display = nascondi.has(i) ? 'none' : '';
    });
  });
  const th = table.querySelector('thead th:nth-child(5)');
  if (th) th.textContent = 'Prodotti usati';
}

export function nascondiExportRegistro(doc) {
  const root = doc || (typeof document !== 'undefined' ? document : null);
  if (!root || typeof root.getElementById !== 'function') return;
  ['btn-export-registro-csv', 'btn-export-registro-xml'].forEach((id) => {
    const el = root.getElementById(id);
    if (el) el.style.display = 'none';
  });
}

/**
 * Apertura diretta della modifica trattamento da indirizzo (?modificaTrattamento=).
 * Funzioni pure più pulizia dell'indirizzo, usate dalle pagine coltura.
 * @module shared/js/trattamenti-modifica-url
 */

export const PARAM_MODIFICA_TRATTAMENTO = 'modificaTrattamento';

export const CHIAVI_URL_MODIFICA_TRATTAMENTO = Object.freeze([
  PARAM_MODIFICA_TRATTAMENTO,
  'vignetoId',
  'fruttetoId',
  'impiantoId',
  'anno'
]);

export const TESTO_TRATTAMENTO_NON_TROVATO = 'Non trovo questo trattamento.';

function testo(value) {
  return String(value == null ? '' : value).trim();
}

/**
 * @param {string} [search]
 * @returns {URLSearchParams}
 */
export function parametriDaSearch(search) {
  const grezzo = String(search == null ? '' : search);
  const senzaPunto = grezzo.charAt(0) === '?' ? grezzo.slice(1) : grezzo;
  return new URLSearchParams(senzaPunto);
}

/**
 * @param {string} [search]
 * @returns {string}
 */
export function leggiIdModificaTrattamento(search) {
  return testo(parametriDaSearch(search).get(PARAM_MODIFICA_TRATTAMENTO));
}

/**
 * @param {string} [search]
 * @param {string[]} [chiavi]
 * @returns {string}
 */
export function leggiImpiantoIdDaUrl(search, chiavi) {
  const params = parametriDaSearch(search);
  const lista = Array.isArray(chiavi) && chiavi.length ? chiavi : ['impiantoId', 'vignetoId', 'fruttetoId'];
  for (let i = 0; i < lista.length; i += 1) {
    const valore = testo(params.get(lista[i]));
    if (valore) return valore;
  }
  return '';
}

/**
 * @param {string} [search]
 * @returns {string} anno a 4 cifre, oppure stringa vuota
 */
export function leggiAnnoDaUrl(search) {
  const anno = testo(parametriDaSearch(search).get('anno'));
  return /^\d{4}$/.test(anno) ? anno : '';
}

/**
 * @param {Array<{ trattamento?: { id?: unknown } }|null|undefined>} rows
 * @param {string} recordId
 * @returns {number}
 */
export function indiceRigaPerTrattamentoId(rows, recordId) {
  const id = testo(recordId);
  if (!id) return -1;
  return (rows || []).findIndex((row) => row && row.trattamento && testo(row.trattamento.id) === id);
}

/**
 * @param {Array<{ trattamento?: { id?: unknown } }|null|undefined>} rows
 * @param {string} recordId
 * @returns {object|null}
 */
export function rigaPerTrattamentoId(rows, recordId) {
  const idx = indiceRigaPerTrattamentoId(rows, recordId);
  return idx >= 0 ? rows[idx] : null;
}

/**
 * @param {string} href
 * @param {string[]} [chiavi]
 * @returns {string} pathname + search + hash, senza i parametri di modifica
 */
export function urlSenzaParametriModifica(href, chiavi) {
  const url = new URL(String(href || ''), 'https://gfv.local/');
  (chiavi || CHIAVI_URL_MODIFICA_TRATTAMENTO).forEach((chiave) => {
    url.searchParams.delete(chiave);
  });
  const query = url.searchParams.toString();
  return url.pathname + (query ? '?' + query : '') + url.hash;
}

/**
 * @param {Window|{ location?: Location, history?: History }|null|undefined} win
 */
export function pulisciParametriModificaTrattamento(win) {
  const finestra = win || (typeof window !== 'undefined' ? window : null);
  if (!finestra || !finestra.location || !finestra.history || typeof finestra.history.replaceState !== 'function') {
    return;
  }
  const next = urlSenzaParametriModifica(finestra.location.href);
  try {
    finestra.history.replaceState(finestra.history.state || {}, '', next);
  } catch (err) {
    // L'indirizzo resta com'è: la pagina continua a funzionare.
  }
}

/**
 * Apre la modifica se l'indirizzo chiede un trattamento. ID mancante: non fa nulla.
 * ID sconosciuto: avvisa e non apre. In ogni caso toglie i parametri dall'indirizzo.
 * @param {{
 *   search?: string,
 *   trovaIndice: (recordId: string) => (number|Promise<number>),
 *   apri: (idx: number) => (void|Promise<void>),
 *   avvisa?: (messaggio: string) => void,
 *   pulisci?: () => void
 * }} opts
 * @returns {Promise<{ aperto: boolean, motivo: 'assente'|'sconosciuto'|'ok'|'errore' }>}
 */
export async function eseguiAperturaModificaDaUrl(opts) {
  const opzioni = opts || {};
  const recordId = leggiIdModificaTrattamento(opzioni.search);
  if (!recordId) return { aperto: false, motivo: 'assente' };
  try {
    const idx = await opzioni.trovaIndice(recordId);
    if (!Number.isInteger(idx) || idx < 0) {
      if (typeof opzioni.avvisa === 'function') opzioni.avvisa(TESTO_TRATTAMENTO_NON_TROVATO);
      return { aperto: false, motivo: 'sconosciuto' };
    }
    await opzioni.apri(idx);
    return { aperto: true, motivo: 'ok' };
  } catch (err) {
    if (typeof opzioni.avvisa === 'function') {
      opzioni.avvisa((err && err.message) || TESTO_TRATTAMENTO_NON_TROVATO);
    }
    return { aperto: false, motivo: 'errore' };
  } finally {
    if (typeof opzioni.pulisci === 'function') opzioni.pulisci();
  }
}

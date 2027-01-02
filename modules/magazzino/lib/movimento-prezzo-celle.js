/**
 * Celle prezzo in Magazzino → Movimenti.
 * `Number(null)` vale 0: un prezzo assente non deve diventare «0,00 €».
 * Se il movimento non ha prezzo, si usa l'anagrafica prodotto; altrimenti «—».
 * Importi in formato italiano (virgola decimale).
 */

const formatoImportoIt = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

/**
 * @param {number} n
 * @returns {string}
 */
function formatImportoItaliano(n) {
  return formatoImportoIt.format(n);
}

/**
 * @param {*} prezzo
 * @returns {number|null}
 */
export function prezzoUnitarioNoto(prezzo) {
  if (prezzo == null || prezzo === '') return null;
  const n = Number(prezzo);
  return Number.isFinite(n) ? n : null;
}

/**
 * Prezzo unitario del movimento, altrimenti anagrafica.
 * @param {*} prezzoMovimento
 * @param {{ prezzoUnitario?: * }|null|undefined} prodottoAnag
 * @returns {number|null}
 */
export function prezzoUnitarioMovimentoOAnagrafica(prezzoMovimento, prodottoAnag) {
  const daMov = prezzoUnitarioNoto(prezzoMovimento);
  if (daMov != null) return daMov;
  return prezzoUnitarioNoto(prodottoAnag && prodottoAnag.prezzoUnitario);
}

/**
 * Cella prezzo unitario.
 * @param {*} prezzo
 * @param {{ prezzoUnitario?: * }|null|undefined} [prodottoAnag]
 * @returns {string}
 */
export function formatPrezzoCell(prezzo, prodottoAnag) {
  const n = prezzoUnitarioMovimentoOAnagrafica(prezzo, prodottoAnag);
  return n == null ? '—' : formatImportoItaliano(n);
}

/**
 * Cella prezzo totale (quantità × prezzo). Mai 0,00 da prezzo null.
 * @param {*} prezzo
 * @param {*} quantita
 * @param {{ prezzoUnitario?: * }|null|undefined} [prodottoAnag]
 * @returns {string}
 */
export function formatPrezzoTotaleCell(prezzo, quantita, prodottoAnag) {
  const pu = prezzoUnitarioMovimentoOAnagrafica(prezzo, prodottoAnag);
  const q = Number(quantita);
  if (pu == null || !Number.isFinite(q)) return '—';
  return formatImportoItaliano(pu * q);
}

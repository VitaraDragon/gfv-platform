/**
 * Quantità in formato italiano, solo visualizzazione.
 * Fino a 3 decimali, virgola decimale, punto delle migliaia.
 * Il risultato non va mai in un `.value`: dose × superficie si ricalcola dai numeri.
 *
 * @module shared/js/formato-quantita
 */

const formatoQuantitaIt = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 3,
  useGrouping: 'always'
});

/**
 * @param {*} valore
 * @returns {number|null} null se assente o non numerico. -0 diventa 0.
 */
function leggiNumero(valore) {
  if (valore == null || valore === '') return null;
  if (typeof valore === 'number') {
    if (!Number.isFinite(valore)) return null;
    return valore === 0 ? 0 : valore;
  }
  if (typeof valore !== 'string') return null;
  const testo = valore.trim();
  if (!testo) return null;
  // Virgola decimale italiana (`3,00`, `1.234,5`); il punto resta valido (`3.00`).
  const normalizzato = testo.includes(',')
    ? testo.replace(/\./g, '').replace(',', '.')
    : testo;
  const n = Number(normalizzato);
  if (!Number.isFinite(n)) return null;
  return n === 0 ? 0 : n;
}

/**
 * Arrotonda una quantità per togliere i residui IEEE-754 (es. -3.699999999999997 → -3.7).
 * @param {*} val
 * @param {number} [decimali=3]
 * @returns {number|null}
 */
export function arrotondaQuantita(val, decimali = 3) {
  const n = leggiNumero(val);
  if (n == null) return null;
  const d = Number.isFinite(Number(decimali)) ? Math.max(0, Math.floor(Number(decimali))) : 3;
  const fattore = 10 ** d;
  const arrotondato = Math.round((n + Number.EPSILON) * fattore) / fattore;
  return arrotondato === 0 ? 0 : arrotondato;
}

/**
 * Testo quantità con virgola italiana, senza zeri finali superflui e senza raggruppamento migliaia.
 * Pensato per avvisi e messaggi (es. -3.699999999999997 → "-3,7").
 * @param {*} val
 * @param {number} [decimali=3]
 * @returns {string}
 */
export function formattaQuantitaIt(val, decimali = 3) {
  const n = arrotondaQuantita(val, decimali);
  if (n == null) return '';
  const d = Number.isFinite(Number(decimali)) ? Math.max(0, Math.floor(Number(decimali))) : 3;
  let testo = n.toFixed(d);
  if (d > 0) testo = testo.replace(/\.?0+$/, '');
  if (testo === '-0') testo = '0';
  return testo.replace('.', ',');
}

/**
 * Ettari in italiano con 2 decimali fissi (0 → "0,00").
 * @param {*} val
 * @returns {string}
 */
export function formattaEttariIt(val) {
  const n = arrotondaQuantita(val == null || val === '' ? 0 : val, 2);
  const v = n == null ? 0 : n;
  return v.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Numero in italiano: virgola decimale e punto delle migliaia.
 * @param {*} val
 * @param {number} [decimali=2]
 * @returns {string}
 */
export function formatDecimaleIt(val, decimali = 2) {
  const d = Number.isFinite(Number(decimali)) ? Math.max(0, Math.floor(Number(decimali))) : 2;
  const n = arrotondaQuantita(val, d);
  if (n == null) return '';
  return n.toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' });
}

/**
 * Ettari in italiano (alias di formattaEttariIt).
 * @param {*} val
 * @returns {string}
 */
export function formatHaIt(val) {
  return formattaEttariIt(val);
}

/**
 * Importo in euro con 2 decimali e formato italiano, senza simbolo.
 * @param {*} val
 * @returns {string}
 */
export function formatEuroIt(val) {
  return formatDecimaleIt(val == null || val === '' ? 0 : val, 2);
}

/**
 * Testo quantità. `useGrouping: 'always'` tiene il punto delle migliaia
 * anche quando ci sono i decimali (senza, 1234,567 esce senza raggruppamento).
 *
 * @param {*} valore
 * @param {string} [unita] aggiunta dopo uno spazio, solo se il numero c'è
 * @param {string} [vuoto='-'] segnaposto della pagina (trattino, «—», «0»)
 * @returns {string}
 */
export function formatQuantita(valore, unita, vuoto) {
  const segnaposto = vuoto == null ? '-' : String(vuoto);
  const n = arrotondaQuantita(valore, 3);
  if (n == null) return segnaposto;
  const testo = formatoQuantitaIt.format(n);
  const u = unita == null ? '' : String(unita).trim();
  return u ? testo + ' ' + u : testo;
}

/**
 * Numero grezzo per `data-valore` sullo span. Stringa vuota se non numerico.
 * Il simulatore legge questo, non il testo italiano.
 *
 * @param {*} valore
 * @returns {string}
 */
export function valoreQuantitaGrezzo(valore) {
  const n = leggiNumero(valore);
  return n == null ? '' : String(n);
}

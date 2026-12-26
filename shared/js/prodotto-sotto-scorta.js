/**
 * Unica regola Magazzino / Dashboard: prodotto sotto scorta o con giacenza negativa.
 * Giacenza sotto zero conta anche se la scorta minima è 0 o assente.
 *
 * @module shared/js/prodotto-sotto-scorta
 */

/**
 * @param {{ giacenza?: *, scortaMinima?: *, sogliaMinima?: * }|null|undefined} prodotto
 * @returns {boolean}
 */
export function isProdottoSottoScortaONegativo(prodotto) {
  if (!prodotto) return false;
  const gRaw = prodotto.giacenza;
  const gNum = gRaw != null && gRaw !== '' ? Number(gRaw) : 0;
  const giacenza = Number.isFinite(gNum) ? gNum : 0;
  if (giacenza < 0) return true;
  const smRaw = prodotto.scortaMinima != null ? prodotto.scortaMinima : prodotto.sogliaMinima;
  const sm = smRaw != null && smRaw !== '' ? Number(smRaw) : 0;
  if (!Number.isFinite(sm) || sm <= 0) return false;
  return giacenza <= sm;
}

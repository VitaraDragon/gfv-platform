/**
 * Divide le righe di una miscela tra difesa (fitofarmaci) e nutrizione (concimi, anche fogliari),
 * in base alla categoria del prodotto in magazzino.
 *
 * @module shared/js/miscela-categorie
 */

import { normalizeCategoriaProdottoId } from '../../modules/magazzino/config/categorie-prodotto.js';

function prodottoPerId(prodottiById, id) {
  if (!prodottiById || id == null || id === '') return null;
  if (prodottiById instanceof Map) return prodottiById.get(id) || prodottiById.get(String(id)) || null;
  return prodottiById[id] || null;
}

/**
 * Le righe libere (senza prodottoId) o con prodotto non trovato restano in difesa.
 * @param {Array<{ prodottoId?: string|null }>} righe
 * @param {Map<string, { categoria?: string }>|Record<string, { categoria?: string }>} prodottiById
 * @returns {{ difesa: Array<Object>, nutrizione: Array<Object> }}
 */
export function separaMiscelaDifesaNutrizione(righe, prodottiById) {
  const difesa = [];
  const nutrizione = [];
  for (const riga of Array.isArray(righe) ? righe : []) {
    if (!riga) continue;
    const prodotto = prodottoPerId(prodottiById, riga.prodottoId);
    const categoria = prodotto ? normalizeCategoriaProdottoId(prodotto.categoria) : null;
    if (categoria === 'fertilizzanti') nutrizione.push(riga);
    else difesa.push(riga);
  }
  return { difesa, nutrizione };
}

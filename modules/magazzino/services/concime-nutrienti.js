/**
 * Concimi: tipo (organico / minerale) e titoli N, P2O5, K2O per la Direttiva Nitrati.
 * Funzioni pure (nessun accesso a Firestore).
 *
 * @module modules/magazzino/services/concime-nutrienti
 */

export const CATEGORIA_CONCIMI = 'fertilizzanti';

export const TIPI_CONCIME = ['organico', 'minerale'];

export const CHIAVI_TITOLI = ['titoloN', 'titoloP2O5', 'titoloK2O'];

export const CHIAVI_CONCIME = ['tipoConcime', ...CHIAVI_TITOLI];

/** Chili per unità di peso. Le unità a volume (litri) non entrano: servirebbe la densità. */
const KG_PER_UNITA = {
  kg: 1,
  q: 100,
  quintali: 100,
  t: 1000,
  tonnellate: 1000
};

/**
 * @param {unknown} v
 * @returns {'organico'|'minerale'|null}
 */
export function normalizzaTipoConcime(v) {
  if (v == null) return null;
  const s = String(v).trim().toLowerCase();
  return TIPI_CONCIME.includes(s) ? s : null;
}

/**
 * Percentuale da 0 a 100. Accetta la virgola come separatore decimale. Fuori intervallo → null.
 * @param {unknown} v
 * @returns {number|null}
 */
export function normalizzaTitolo(v) {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).trim().replace(',', '.'));
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return n;
}

/**
 * @param {unknown} categoria
 * @returns {boolean}
 */
export function isCategoriaConcime(categoria) {
  return String(categoria || '').trim().toLowerCase() === CATEGORIA_CONCIMI;
}

/**
 * Chili di azoto per ettaro distribuiti. null se manca un dato o se l'unità non è un peso.
 * @param {{ quantita: unknown, unita: unknown, titoloN: unknown, superficieHa: unknown }} p
 * @returns {number|null}
 */
export function kgAzotoPerEttaro({ quantita, unita, titoloN, superficieHa } = {}) {
  const q = Number(quantita);
  const ha = Number(superficieHa);
  const titolo = normalizzaTitolo(titoloN);
  const fattore = KG_PER_UNITA[String(unita || '').trim().toLowerCase()];
  if (!fattore || titolo == null) return null;
  if (!Number.isFinite(q) || q < 0 || !Number.isFinite(ha) || ha <= 0) return null;
  const kg = (q * fattore * titolo) / 100 / ha;
  return Math.round(kg * 100) / 100;
}

/**
 * Campi concime da salvare dal form.
 * - Solo per i fertilizzanti.
 * - Un campo vuoto si scrive (null) solo se il prodotto lo aveva già, così un prodotto vecchio non riceve chiavi nuove.
 * - Se un prodotto passa a un'altra categoria, i valori che aveva si azzerano.
 * @param {{ tipoConcime?: unknown, titoloN?: unknown, titoloP2O5?: unknown, titoloK2O?: unknown }} valori
 * @param {Object|null|undefined} esistente - documento prodotto già salvato
 * @param {unknown} categoria
 * @returns {Object}
 */
export function campiConcimePerSalvataggio(valori, esistente, categoria) {
  const v = valori || {};
  const aveva = (chiave) => !!esistente && esistente[chiave] != null;
  const out = {};
  if (!isCategoriaConcime(categoria)) {
    for (const chiave of CHIAVI_CONCIME) {
      if (aveva(chiave)) out[chiave] = null;
    }
    return out;
  }
  const normalizzati = {
    tipoConcime: normalizzaTipoConcime(v.tipoConcime),
    titoloN: normalizzaTitolo(v.titoloN),
    titoloP2O5: normalizzaTitolo(v.titoloP2O5),
    titoloK2O: normalizzaTitolo(v.titoloK2O)
  };
  for (const chiave of CHIAVI_CONCIME) {
    if (normalizzati[chiave] != null) out[chiave] = normalizzati[chiave];
    else if (aveva(chiave)) out[chiave] = null;
  }
  return out;
}

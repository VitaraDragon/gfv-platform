/**
 * Riquadro «Concime» nel form prodotto: tipo organico/minerale e titoli N, P, K.
 * Visibile solo per i fertilizzanti e con i campi del modulo Trattamenti accesi.
 *
 * @module modules/magazzino/js/prodotto-concime-form
 */

import { isCategoriaConcime } from '../services/concime-nutrienti.js';
import { campiFase3TrattamentiVisibiliAsync } from '../../../shared/js/modulo-trattamenti-gate.js';

const ID_CAMPI = {
  tipoConcime: 'prodotto-tipo-concime',
  titoloN: 'prodotto-titolo-n',
  titoloP2O5: 'prodotto-titolo-p2o5',
  titoloK2O: 'prodotto-titolo-k2o'
};

let campiVisibili = false;

function categoriaNelForm() {
  const el = document.getElementById('prodotto-categoria');
  return el ? el.value : '';
}

/** Mostra il riquadro solo se i campi sono accesi e la categoria è «fertilizzanti». */
export function aggiornaVisibilitaConcime() {
  const gruppo = document.getElementById('prodotto-concime-group');
  if (!gruppo) return false;
  const visibile = campiVisibili && isCategoriaConcime(categoriaNelForm());
  if (visibile) gruppo.removeAttribute('hidden');
  else gruppo.setAttribute('hidden', '');
  return visibile;
}

/**
 * Stesso interruttore dei campi Fase 3 dei Trattamenti. Se la lettura fallisce i campi restano nascosti.
 * @returns {Promise<boolean>}
 */
export async function collegaConcimeAlForm() {
  try {
    campiVisibili = !!(await campiFase3TrattamentiVisibiliAsync());
  } catch (err) {
    console.warn('[prodotti] campi concime', err);
    campiVisibili = false;
  }
  const categoria = document.getElementById('prodotto-categoria');
  if (categoria && categoria.dataset.concimeCollegato !== '1') {
    categoria.dataset.concimeCollegato = '1';
    categoria.addEventListener('change', aggiornaVisibilitaConcime);
  }
  aggiornaVisibilitaConcime();
  return campiVisibili;
}

/** @returns {boolean} */
export function campiConcimeAttivi() {
  return campiVisibili;
}

/**
 * @param {Object|null} prodotto
 */
export function scriviConcimeNelForm(prodotto) {
  const p = prodotto || {};
  for (const [chiave, id] of Object.entries(ID_CAMPI)) {
    const el = document.getElementById(id);
    if (el) el.value = p[chiave] != null ? String(p[chiave]) : '';
  }
  aggiornaVisibilitaConcime();
}

/** @returns {{ tipoConcime: string, titoloN: string, titoloP2O5: string, titoloK2O: string }} */
export function leggiConcimeDalForm() {
  const out = {};
  for (const [chiave, id] of Object.entries(ID_CAMPI)) {
    const el = document.getElementById(id);
    out[chiave] = el ? el.value : '';
  }
  return out;
}

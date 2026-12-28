/**
 * Famiglia di coltura del terreno. Preferisce colturaCategoria quando c'è.
 * tipoCampo/tipo (pianura/collina/montagna) NON è una categoria di coltura.
 * @module shared/js/coltura-terreno
 */

import { VITIGNI_UVA_DA_VINO } from '../../core/config/registro-trattamenti-specie.js';

const COLTURE_FRUTTETO = [
  'pesco', 'pesche', 'melo', 'mele', 'pero', 'pere', 'albicocche', 'prugne', 'ciliegio', 'susino', 'fico',
  'nocciolo', 'mandorlo', 'castagno', 'cotogno', 'sorbo', 'nespolo', 'giuggiolo',
  'corbezzolo', 'gelso', 'mora', 'lampone', 'mirtillo', 'ribes', 'uva spina',
  'kiwi', 'melograno', 'fico d\'india', 'kaki', 'noce', 'pistacchio', 'frutteto'
];

const SEMINATIVI = [
  'grano', 'mais', 'orzo', 'favino', 'girasole', 'soia', 'colza', 'avena', 'segale', 'riso',
  'farro', 'triticale', 'sorgo', 'frumento'
];

const ORTIVE = [
  'pomodoro', 'zucchine', 'melanzane', 'peperoni', 'insalata', 'carote', 'patate', 'bietole',
  'fragole', 'cipolle', 'aglio', 'fagioli', 'fagiolini', 'piselli', 'cavolo', 'broccoli',
  'cavolfiore', 'spinaci', 'lattuga', 'radicchio', 'finocchi', 'sedano', 'cetrioli', 'angurie', 'meloni'
];

export function isColturaFrutteto(coltura) {
  if (!coltura) return false;
  const colturaLower = String(coltura).toLowerCase();
  return COLTURE_FRUTTETO.some((f) => colturaLower.includes(f));
}

export function isColturaVigneto(coltura) {
  if (!coltura) return false;
  const k = String(coltura).toLowerCase().trim();
  if (!k) return false;
  if (k.includes('vite') || k.includes('vigneto')) return true;
  return VITIGNI_UVA_DA_VINO.has(k);
}

function idsCategoria(valore) {
  if (!valore) return [];
  if (valore instanceof Set) return Array.from(valore).map((id) => String(id));
  if (Array.isArray(valore)) return valore.map((id) => String(id));
  return [];
}

function famigliaDaIdCategoria(categoria, ctx) {
  const id = String(categoria || '').trim();
  if (!id || !ctx || !ctx.categoriaIds) return '';
  const mappa = ctx.categoriaIds;
  if (idsCategoria(mappa.vigneto).includes(id)) return 'vigneto';
  if (idsCategoria(mappa.frutteto).includes(id)) return 'frutteto';
  if (idsCategoria(mappa.orticole).includes(id)) return 'orticole';
  if (idsCategoria(mappa.seminativo).includes(id)) return 'seminativo';
  return '';
}

/**
 * Mappa gli id categoria del tenant (anche copie omonime) sulla famiglia di coltura.
 * @param {Array<{ id?: string, codice?: string, nome?: string, aliasIds?: string[] }>} categorie
 * @returns {{ categoriaIds: { vigneto: Set<string>, frutteto: Set<string>, orticole: Set<string>, seminativo: Set<string> } }}
 */
export function contestoFamigliaDaCategorie(categorie) {
  const categoriaIds = {
    vigneto: new Set(),
    frutteto: new Set(),
    orticole: new Set(),
    seminativo: new Set()
  };
  (Array.isArray(categorie) ? categorie : []).forEach((c) => {
    if (!c) return;
    const codice = String(c.codice || '').toLowerCase();
    const nome = String(c.nome || '').toLowerCase();
    const ids = (Array.isArray(c.aliasIds) && c.aliasIds.length ? c.aliasIds : [c.id])
      .map((id) => String(id || '').trim())
      .filter(Boolean);
    let famiglia = '';
    if (codice === 'vite' || codice.includes('vigneto') || nome.includes('vite') || nome.includes('vigneto')) {
      famiglia = 'vigneto';
    } else if (codice.includes('frutt') || nome.includes('frutt')) {
      famiglia = 'frutteto';
    } else if (codice.includes('ortiv') || codice.includes('orto') || nome.includes('ortiv') || nome.includes('orto')) {
      famiglia = 'orticole';
    } else if (codice.includes('semin') || nome.includes('semin')) {
      famiglia = 'seminativo';
    }
    if (!famiglia) return;
    ids.forEach((id) => categoriaIds[famiglia].add(id));
  });
  return { categoriaIds };
}

/**
 * @param {object|string|null|undefined} terrenoOColtura
 * @param {{ categoriaIds?: { vigneto?: Set<string>|string[], frutteto?: Set<string>|string[], orticole?: Set<string>|string[], seminativo?: Set<string>|string[] } }} [ctx]
 * @returns {'vigneto'|'frutteto'|'orticole'|'seminativo'|'altro'|'nessuna'}
 */
export function famigliaColtura(terrenoOColtura, ctx = {}) {
  const terreno = terrenoOColtura && typeof terrenoOColtura === 'object' ? terrenoOColtura : null;
  const categoriaRaw = String((terreno && (terreno.colturaCategoria || terreno.categoriaColtura)) || '');
  const categoria = categoriaRaw.toLowerCase();
  const nome = String(
    (terreno && (terreno.colturaSottocategoria || terreno.coltura))
    || (typeof terrenoOColtura === 'string' ? terrenoOColtura : '')
  ).toLowerCase();

  // Preferisci categoria riconoscibile (non morfologia tipoCampo)
  if (categoria.includes('vite') || categoria.includes('vigneto')) return 'vigneto';
  if (categoria.includes('frutt')) return 'frutteto';
  if (categoria.includes('ortiv') || categoria.includes('orto')) return 'orticole';
  if (categoria.includes('semin')) return 'seminativo';

  const daId = famigliaDaIdCategoria(categoriaRaw, ctx);
  if (daId) return daId;

  // Categoria vuota o non riconoscibile (es. id, «Uva da vino») → classifica per nome
  if (isColturaVigneto(nome)) return 'vigneto';
  if (isColturaFrutteto(nome)) return 'frutteto';
  if (ORTIVE.some((s) => nome.includes(s))) return 'orticole';
  if (SEMINATIVI.some((s) => nome.includes(s))) return 'seminativo';

  if (!nome && !categoria) return 'nessuna';
  return 'altro';
}

export function isTerrenoFrutteto(terreno) {
  return famigliaColtura(terreno) === 'frutteto';
}

export function isTerrenoVigneto(terreno) {
  return famigliaColtura(terreno) === 'vigneto';
}

/**
 * Categoria per ordinare i prodotti fitosanitari (colture-prodotti.json):
 * vite | frutta | olivo | seminativi | orticole | altro.
 * Stringa vuota se la coltura manca o non è riconoscibile → niente gruppo «adatti».
 * @param {object|string|null|undefined} terrenoOColtura
 * @returns {''|'vite'|'frutta'|'olivo'|'seminativi'|'orticole'|'altro'}
 */
export function categoriaColturaPerRicercaProdotti(terrenoOColtura) {
  const terreno = terrenoOColtura && typeof terrenoOColtura === 'object' ? terrenoOColtura : null;
  const categoria = String((terreno && terreno.colturaCategoria) || '').toLowerCase();
  const nome = String(
    (terreno && (terreno.colturaSottocategoria || terreno.coltura))
    || (typeof terrenoOColtura === 'string' ? terrenoOColtura : '')
  ).toLowerCase();
  if (!nome && !categoria) return '';
  if (categoria.includes('vite') || categoria.includes('vigneto') || isColturaVigneto(nome)) return 'vite';
  if (categoria.includes('oliv') || nome.includes('oliv')) return 'olivo';
  if (categoria.includes('frutt') || isColturaFrutteto(nome)) return 'frutta';
  if (categoria.includes('semin') || SEMINATIVI.some((s) => nome.includes(s))) return 'seminativi';
  if (categoria.includes('ortiv') || categoria.includes('orto') || ORTIVE.some((s) => nome.includes(s))) {
    return 'orticole';
  }
  return '';
}

/**
 * Tendina: solo i terreni che passano il filtro, più sempre il terreno già collegato.
 * @param {Array} terreni
 * @param {{ filtro?: Function, idCorrente?: string }} [opzioni]
 */
export function terreniPerTendina(terreni, opzioni = {}) {
  const lista = Array.isArray(terreni) ? terreni : [];
  const filtro = opzioni.filtro || (() => true);
  const idCorrente = opzioni.idCorrente ? String(opzioni.idCorrente) : '';
  const scelti = lista.filter((t) => t && t.stato !== 'archiviato' && filtro(t));
  if (idCorrente && !scelti.some((t) => String(t.id) === idCorrente)) {
    const corrente = lista.find((t) => t && String(t.id) === idCorrente);
    if (corrente) scelti.unshift(corrente);
  }
  return scelti;
}

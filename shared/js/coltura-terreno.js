/**
 * Famiglia di coltura del terreno. Preferisce colturaCategoria quando c'è.
 * tipoCampo/tipo (pianura/collina/montagna) NON è una categoria di coltura.
 * @module shared/js/coltura-terreno
 */

const COLTURE_FRUTTETO = [
  'pesco', 'melo', 'pero', 'albicocche', 'prugne', 'ciliegio', 'susino', 'fico',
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
  const k = String(coltura).toLowerCase();
  return k.includes('vite') || k.includes('vigneto');
}

/**
 * @param {object|string|null|undefined} terrenoOColtura
 * @returns {'vigneto'|'frutteto'|'orticole'|'seminativo'|'altro'|'nessuna'}
 */
export function famigliaColtura(terrenoOColtura) {
  const terreno = terrenoOColtura && typeof terrenoOColtura === 'object' ? terrenoOColtura : null;
  const categoria = String((terreno && terreno.colturaCategoria) || '').toLowerCase();
  const nome = String(
    (terreno && (terreno.colturaSottocategoria || terreno.coltura))
    || (typeof terrenoOColtura === 'string' ? terrenoOColtura : '')
  ).toLowerCase();

  // Preferisci categoria riconoscibile (non morfologia tipoCampo)
  if (categoria.includes('vite') || categoria.includes('vigneto')) return 'vigneto';
  if (categoria.includes('frutt')) return 'frutteto';
  if (categoria.includes('ortiv') || categoria.includes('orto')) return 'orticole';
  if (categoria.includes('semin')) return 'seminativo';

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

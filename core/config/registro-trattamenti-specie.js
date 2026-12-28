/**
 * Corrispondenza fra i valori GFV e il nome della coltura che l'azienda conferma.
 * Se il valore manca o non è in questa mappa, il form non precompila la coltura.
 * @module core/config/registro-trattamenti-specie
 */

import { COLTURE_PREDEFINITE } from './app-catalog-seed-data.js';

/**
 * Destinazione uva del vigneto → nome coltura.
 * VITE, VITE DA VINO e VITE DA TAVOLA restano tre nomi distinti.
 * `misto` e la riga generica VITE non si indovinano. UVA SPINA non è vite.
 */
export const MAPPA_DESTINAZIONE_VIGNETO = {
  vino: 'vite da vino',
  vendita_uva: 'vite da tavola',
  misto: null
};

/**
 * Specie frutteto (anagrafica) → nome della coltura.
 * `Altro` non si mappa.
 */
export const MAPPA_SPECIE_FRUTTETO = {
  Melo: 'melo',
  Pesco: 'pesco',
  Pero: 'pero',
  Albicocco: 'albicocco',
  Ciliegio: 'ciliegio',
  Susino: 'susino',
  Kiwi: 'actinidia',
  Fico: 'fico',
  Nocciolo: 'nocciolo',
  Castagno: 'castagno',
  Mandorlo: 'mandorlo',
  Arancio: 'arancio',
  Limone: 'limone',
  Mandarino: 'mandarino',
  Clementine: 'clementine',
  Kaki: 'kaki',
  Noce: 'noce',
  Pistacchio: 'pistacchio',
  Altro: null
};

/**
 * Nome coltura seminativo (catalogo) → coltura della scheda.
 * Il grano in scheda è il frumento.
 */
export const MAPPA_COLTURA_SEMINATIVO = {
  Grano: 'frumento',
  Mais: 'mais',
  Orzo: 'orzo',
  Favino: 'favino',
  Girasole: 'girasole',
  Soia: 'soia',
  Colza: 'colza',
  Avena: 'avena',
  Segale: 'segale',
  Fava: 'fava',
  Lenticchia: 'lenticchia',
  Cece: 'cece',
  Lupino: 'lupino',
  Cicerchia: 'cicerchia',
  Riso: 'riso',
  'Grano Saraceno': 'grano saraceno',
  Amaranto: 'amaranto',
  Quinoa: 'quinoa',
  Canapa: 'canapa',
  Lino: 'lino',
  Carthamo: 'carthamo',
  'Erba Medica': 'erba medica',
  Trifoglio: 'trifoglio',
  Veccia: 'veccia',
  Lupinella: 'lupinella',
  Sulla: 'sulla',
  Sorgo: 'sorgo',
  Miglio: 'miglio',
  Panico: 'panico'
};

/** Altri modi in cui la stessa coltura compare sulla scheda. */
export const ALIAS_COLTURA_SCHEDA = {
  frumento: ['frumento', 'grano', 'grano tenero', 'grano duro'],
  'vite da vino': ['vite da vino'],
  'vite da tavola': ['vite da tavola'],
  actinidia: ['actinidia', 'kiwi'],
  clementine: ['clementine', 'clementino'],
  'erba medica': ['erba medica', 'medica']
};

function daMappa(mappa, valore) {
  const raw = String(valore || '').trim();
  if (!raw) return null;
  if (Object.prototype.hasOwnProperty.call(mappa, raw)) {
    return mappa[raw] || null;
  }
  const key = Object.keys(mappa).find((k) => k.toLowerCase() === raw.toLowerCase());
  if (!key) return null;
  return mappa[key] || null;
}

export function colturaSchedaVigneto(destinazioneUva) {
  return daMappa(MAPPA_DESTINAZIONE_VIGNETO, destinazioneUva);
}

export function colturaSchedaFrutteto(specie) {
  return daMappa(MAPPA_SPECIE_FRUTTETO, specie);
}

export function colturaSchedaSeminativo(colturaNome) {
  return daMappa(MAPPA_COLTURA_SEMINATIVO, colturaNome);
}

/**
 * Nome coltura orticole (catalogo) → coltura della scheda.
 */
export const MAPPA_COLTURA_ORTICOLE = {
  Pomodoro: 'pomodoro',
  Zucchine: 'zucchino',
  Melanzane: 'melanzana',
  Peperoni: 'peperone',
  Insalata: 'insalata',
  Carote: 'carota',
  Patate: 'patata',
  Bietole: 'bietola',
  Fragole: 'fragola',
  Cipolle: 'cipolla',
  Aglio: 'aglio',
  Fagioli: 'fagiolo',
  Fagiolini: 'fagiolino',
  Piselli: 'pisello',
  Cavolo: 'cavolo',
  Broccoli: 'broccolo',
  Cavolfiore: 'cavolfiore',
  Spinaci: 'spinacio',
  Lattuga: 'lattuga',
  Radicchio: 'radicchio',
  Finocchi: 'finocchio',
  Sedano: 'sedano',
  Cetrioli: 'cetriolo',
  Angurie: 'anguria',
  Meloni: 'melone'
};

export function colturaSchedaOrticole(colturaNome) {
  return daMappa(MAPPA_COLTURA_ORTICOLE, colturaNome);
}

/**
 * @param {{ modulo?: string, destinazioneUva?: string, specie?: string, colturaNome?: string }} input
 * @returns {string|null}
 */
export function colturaSchedaRegistro(input = {}) {
  const modulo = String(input.modulo || '').trim().toLowerCase();
  if (modulo === 'vigneto') return colturaSchedaVigneto(input.destinazioneUva);
  if (modulo === 'frutteto') return colturaSchedaFrutteto(input.specie);
  if (modulo === 'seminativo') return colturaSchedaSeminativo(input.colturaNome);
  if (modulo === 'orticole') return colturaSchedaOrticole(input.colturaNome);
  return null;
}

/**
 * Nome coltura del terreno → coltura della scheda, per le colture che nelle schede
 * dei moduli hanno un altro nome o nessuna scheda (olivo).
 */
export const MAPPA_COLTURA_TERRENO = {
  vite: 'vite da vino',
  'vite da vino': 'vite da vino',
  'vite da tavola': 'vite da tavola',
  albicocche: 'albicocco',
  prugne: 'susino',
  olivo: 'olivo'
};

/** Nomi di categoria: dicono il tipo di campo, non la coltura. */
const COLTURE_TERRENO_GENERICHE = new Set([
  'frutteto', 'frutta', 'seminativo', 'seminativi', 'orticole', 'ortive', 'orto', 'ortaggi',
  'vigneto', 'oliveto', 'agrumeto', 'agrumi', 'prato', 'bosco', 'altro'
]);

/**
 * Vitigni del catalogo (Trebbiano, Sangiovese, Pinot…): in etichetta valgono
 * come vite da vino. Vite / Vite da Vino / Vite da Tavola restano sulle mappe.
 */
export const VITIGNI_UVA_DA_VINO = new Set(
  (COLTURE_PREDEFINITE || [])
    .filter((voce) => voce && voce.categoriaCodice === 'vite' && /uva da vino/i.test(String(voce.descrizione || '')))
    .map((voce) => String(voce.nome || '').trim().toLowerCase())
    .filter(Boolean)
);

function chiaveCategoriaTerreno(colturaCategoria) {
  const c = String(colturaCategoria || '').trim().toLowerCase();
  if (!c) return '';
  if (c.includes('frutt') || c.includes('agrum')) return 'frutteto';
  if (c.includes('semin')) return 'seminativo';
  if (c.includes('ort')) return 'orticole';
  return '';
}

function daAliasScheda(nome) {
  const canonica = Object.keys(ALIAS_COLTURA_SCHEDA).find((k) => ALIAS_COLTURA_SCHEDA[k].includes(nome));
  return canonica || null;
}

function colturaSchedaDaNomeTerreno(raw, colturaCategoria) {
  const testo = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!testo) return null;
  const nome = testo.toLowerCase();
  if (COLTURE_TERRENO_GENERICHE.has(nome)) return null;
  const diretta = daMappa(MAPPA_COLTURA_TERRENO, nome);
  if (diretta) return diretta;
  const mappe = {
    frutteto: MAPPA_SPECIE_FRUTTETO,
    seminativo: MAPPA_COLTURA_SEMINATIVO,
    orticole: MAPPA_COLTURA_ORTICOLE
  };
  const prima = chiaveCategoriaTerreno(colturaCategoria);
  const ordine = [prima, 'frutteto', 'seminativo', 'orticole'].filter((k, i, a) => mappe[k] && a.indexOf(k) === i);
  for (const chiave of ordine) {
    const trovata = daMappa(mappe[chiave], testo);
    if (trovata) return trovata;
  }
  if (VITIGNI_UVA_DA_VINO.has(nome)) return 'vite da vino';
  return daAliasScheda(nome);
}

/**
 * Coltura della scheda letta dal terreno, quando manca la scheda del modulo coltura.
 * Conta la coltura precisa (`coltura`); la categoria sceglie soltanto in quale
 * elenco cercare per primo. Una coltura generica ("Frutteto") o vuota dà null.
 * Un vitigno (Trebbiano, Sangiovese) vale come vite da vino. Se la coltura manca,
 * si legge la varietà scritta sul terreno.
 * @param {{ coltura?: string, colturaCategoria?: string, varieta?: string, vitigno?: string }} [terreno]
 * @returns {string|null}
 */
export function colturaSchedaDaTerreno(terreno = {}) {
  const daColtura = colturaSchedaDaNomeTerreno(terreno && terreno.coltura, terreno && terreno.colturaCategoria);
  if (daColtura) return daColtura;
  const coltura = String((terreno && terreno.coltura) || '').trim().toLowerCase();
  if (coltura && !COLTURE_TERRENO_GENERICHE.has(coltura)) return null;
  return colturaSchedaDaNomeTerreno(
    (terreno && (terreno.varieta || terreno.vitigno)) || '',
    terreno && terreno.colturaCategoria
  );
}

export function aliasColturaScheda(coltura) {
  const nome = String(coltura || '').trim().toLowerCase();
  if (!nome) return [];
  const extra = ALIAS_COLTURA_SCHEDA[nome] || [];
  const set = new Set([nome, ...extra.map((v) => String(v).trim().toLowerCase())]);
  return Array.from(set).filter(Boolean);
}

export function slugColturaScheda(coltura) {
  return String(coltura || '').trim().toLowerCase().replace(/\s+/g, '_');
}

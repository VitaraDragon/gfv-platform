/**
 * Riconduzione colture CAA → colture GFV.
 * @module core/services/pcg-import/pcg-colture
 */

import { CODICI_COLTURA_DA_IGNORARE, MAPPA_COLTURA_CAA } from './pcg-constants.js';

/**
 * @param {string|number|null|undefined} raw
 * @returns {{ codice: string|null, testo: string, etichetta: string }}
 */
export function parseColturaCaa(raw) {
  const etichetta = raw == null ? '' : String(raw).trim();
  if (!etichetta) return { codice: null, testo: '', etichetta: '' };

  const match = etichetta.match(/^(\d{3,5})\s*(.*)$/);
  if (match) {
    return {
      codice: match[1],
      testo: (match[2] || '').trim(),
      etichetta
    };
  }
  return { codice: null, testo: etichetta, etichetta };
}

/**
 * @param {string|null|undefined} codice
 * @returns {boolean}
 */
export function isColturaDaIgnorare(codice) {
  if (!codice) return false;
  return CODICI_COLTURA_DA_IGNORARE.includes(String(codice));
}

/**
 * @param {string|number|null|undefined} rawColtura
 * @param {string[]|Array<{nome: string}>} [coltureGfv]
 * @returns {string|null} nome coltura GFV o null
 */
export function mapColturaCaaToGfv(rawColtura, coltureGfv = []) {
  const { codice, testo, etichetta } = parseColturaCaa(rawColtura);
  const candidati = [];

  if (codice && MAPPA_COLTURA_CAA[codice]) candidati.push(MAPPA_COLTURA_CAA[codice]);
  const testoUp = testo.toUpperCase();
  if (testoUp && MAPPA_COLTURA_CAA[testoUp]) candidati.push(MAPPA_COLTURA_CAA[testoUp]);
  if (etichetta && MAPPA_COLTURA_CAA[etichetta.toUpperCase()]) {
    candidati.push(MAPPA_COLTURA_CAA[etichetta.toUpperCase()]);
  }

  const nomiGfv = (coltureGfv || [])
    .map((c) => (typeof c === 'string' ? c : c && c.nome))
    .filter(Boolean);

  for (const nome of candidati) {
    const hit = nomiGfv.find((n) => n.toLowerCase() === nome.toLowerCase());
    if (hit) return hit;
    if (candidati.length && !nomiGfv.length) return nome;
  }

  // Fallback: cerca per parola chiave nel catalogo GFV
  const chiave = (testo || etichetta).toLowerCase();
  if (chiave && nomiGfv.length) {
    if (/vite|vigna|uva/.test(chiave)) {
      const vite = nomiGfv.find((n) => /vite da vino/i.test(n));
      if (vite) return vite;
    }
    if (/prato/.test(chiave)) {
      const prato = nomiGfv.find((n) => /^prato$/i.test(n));
      if (prato) return prato;
    }
  }

  if (candidati.length) return candidati[0];
  return null;
}

/**
 * Nome proposto per un nuovo terreno.
 * @param {object} opts
 * @param {string|null} opts.colturaGfv
 * @param {string|null} opts.colturaRaw
 * @param {string|null} opts.comune
 * @param {string|number|Array|null} opts.foglio
 * @param {string|number|Array|null} opts.particella
 * @param {string|number|null} opts.idAppezzamento
 */
export function proponiNomeTerreno({
  colturaGfv,
  colturaRaw,
  comune,
  foglio,
  particella,
  idAppezzamento
} = {}) {
  const { testo } = parseColturaCaa(colturaRaw);
  let colturaLabel = colturaGfv || testo || '';
  colturaLabel = colturaLabel.replace(/\s+da\s+Vino$/i, '').trim();
  if (/^vite$/i.test(colturaLabel) || /vite da vino/i.test(colturaGfv || '')) {
    colturaLabel = 'Vite';
  }
  if (!colturaLabel) colturaLabel = 'Appezzamento';

  const fogli = normalizzaLista(foglio);
  const particelle = normalizzaLista(particella);
  const pezzi = [colturaLabel];

  if (comune) pezzi.push(String(comune).trim());

  if (fogli.length && particelle.length) {
    const fg = fogli.join('/');
    const pt = particelle.join('+');
    pezzi.push(`fg. ${fg} part. ${pt}`);
  } else if (idAppezzamento != null && String(idAppezzamento).trim() !== '') {
    pezzi.push(`n. ${String(idAppezzamento).trim()}`);
  }

  return pezzi.filter(Boolean).join(' ');
}

function normalizzaLista(val) {
  if (val == null || val === '') return [];
  if (Array.isArray(val)) return val.map((v) => String(v).trim()).filter(Boolean);
  return String(val)
    .split(/[,;/|+]+/)
    .map((v) => v.trim())
    .filter(Boolean);
}

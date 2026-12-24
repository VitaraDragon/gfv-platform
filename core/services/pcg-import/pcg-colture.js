/**
 * Riconduzione colture CAA → colture GFV.
 * @module core/services/pcg-import/pcg-colture
 */

import { CODICI_COLTURA_DA_IGNORARE, MAPPA_COLTURA_CAA } from './pcg-constants.js';
import { COLTURE_PREDEFINITE } from '../../config/app-catalog-seed-data.js';

const ALIAS_COLTURA_CAA = Object.freeze({
  'FRUMENTO TENERO': 'Grano',
  FRUMENTO: 'Grano',
  'GRANO TENERO': 'Grano',
  'FRUMENTO DURO': 'Grano',
  GRANO: 'Grano',
  MAIS: 'Mais',
  ORZO: 'Orzo',
  GIRASOLE: 'Girasole',
  SOIA: 'Soia',
  COLZA: 'Colza',
  AVENA: 'Avena',
  SEGALE: 'Segale',
  SORGO: 'Sorgo'
});

function pulisciTestoColtura(testo) {
  return String(testo || '')
    .replace(/^[\s]*[-–—]+\s*/, '')
    .trim();
}

function normalizzaChiaveColtura(valore) {
  return String(valore || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * @param {string|number|null|undefined} raw
 * @returns {{ codice: string|null, testo: string, etichetta: string }}
 */
export function parseColturaCaa(raw) {
  const etichetta = raw == null ? '' : String(raw).trim();
  if (!etichetta) return { codice: null, testo: '', etichetta: '' };

  const match = etichetta.match(/^(\d{3,5})\s*[-–—]?\s*(.*)$/);
  if (match) {
    return {
      codice: match[1],
      testo: pulisciTestoColtura(match[2] || ''),
      etichetta
    };
  }
  return { codice: null, testo: pulisciTestoColtura(etichetta), etichetta };
}

/**
 * @param {string|null|undefined} codice
 * @returns {boolean}
 */
export function isColturaDaIgnorare(codice) {
  if (!codice) return false;
  return CODICI_COLTURA_DA_IGNORARE.includes(String(codice));
}

function nomiCatalogo(coltureGfv) {
  const daArg = (coltureGfv || [])
    .map((c) => (typeof c === 'string' ? c : c && c.nome))
    .filter(Boolean);
  if (daArg.length) return daArg;
  return (COLTURE_PREDEFINITE || []).map((c) => c && c.nome).filter(Boolean);
}

function trovaNelCatalogo(chiave, nomiGfv) {
  const k = normalizzaChiaveColtura(chiave);
  if (!k || !nomiGfv.length) return null;
  const esatto = nomiGfv.find((n) => normalizzaChiaveColtura(n) === k);
  if (esatto) return esatto;
  const alias = ALIAS_COLTURA_CAA[String(chiave || '').toUpperCase().trim()]
    || ALIAS_COLTURA_CAA[k.toUpperCase()];
  if (alias) {
    const hitAlias = nomiGfv.find((n) => normalizzaChiaveColtura(n) === normalizzaChiaveColtura(alias));
    if (hitAlias) return hitAlias;
    return alias;
  }
  const contenuto = nomiGfv.find((n) => {
    const nn = normalizzaChiaveColtura(n);
    return nn.length >= 4 && (k.includes(nn) || nn.includes(k));
  });
  return contenuto || null;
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

  const nomiGfv = nomiCatalogo(coltureGfv);

  for (const nome of candidati) {
    const hit = nomiGfv.find((n) => n.toLowerCase() === nome.toLowerCase());
    if (hit) return hit;
    if (candidati.length && !nomiGfv.length) return nome;
  }

  const daDescrizione = trovaNelCatalogo(testo || etichetta, nomiGfv);
  if (daDescrizione) return daDescrizione;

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
 * @param {string|null} [opts.nomeDaFile]
 */
export function proponiNomeTerreno({
  colturaGfv,
  colturaRaw,
  comune,
  foglio,
  particella,
  idAppezzamento,
  nomeDaFile
} = {}) {
  const nomeFile = nomeDaFile == null ? '' : String(nomeDaFile).trim();
  if (nomeFile) return nomeFile;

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

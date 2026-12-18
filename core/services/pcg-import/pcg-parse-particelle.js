/**
 * Lettura elenco particelle (.xls / .xlsx / .ods / .csv, anche in .zip) del CAA.
 * @module core/services/pcg-import/pcg-parse-particelle
 */

import { loadXlsx, loadJszip } from './pcg-vendor.js';
import { parseColturaCaa } from './pcg-colture.js';

const HEADER_ALIASES = {
  provincia: ['provincia', 'prov'],
  comune: ['comune', 'comune catastale', 'comune_catastale', 'comune-catastale'],
  foglio: ['foglio', 'fg', 'fg.'],
  particella: ['particella', 'part', 'part.', 'mappale'],
  subalterno: ['subalterno', 'sub', 'sub.'],
  codColtura: [
    'cod. coltura',
    'cod coltura',
    'codice coltura',
    'coltura',
    'cod_coltura',
    'cod-coltura',
    'cod_coltur'
  ],
  superficie: [
    'superficie (ha)',
    'superficie',
    'sup',
    'sup (ha)',
    'superficie ha',
    'sup_ha',
    'area_ha',
    'area'
  ]
};

/**
 * @param {File|Blob|ArrayBuffer|string} input
 * @param {{ fileName?: string }} [opts]
 * @returns {Promise<Array<object>>}
 */
export async function parseElencoParticelle(input, opts = {}) {
  const fileName = (opts.fileName || (input && input.name) || '').toLowerCase();
  const buffer = await toArrayBuffer(input);
  if (!buffer || buffer.byteLength === 0) {
    throw new Error("L'elenco delle particelle è vuoto o non si apre");
  }

  const isNamedSheet =
    fileName.endsWith('.xls') ||
    fileName.endsWith('.xlsx') ||
    fileName.endsWith('.ods');
  const isNamedZipOnly = fileName.endsWith('.zip');

  if (isNamedZipOnly || (looksLikeZip(buffer) && !isNamedSheet && !fileName.endsWith('.csv'))) {
    const fromZip = await tryParseParticelleFromZip(buffer);
    if (fromZip) return fromZip;
    if (isNamedZipOnly) {
      throw new Error(
        "Nel file compresso non trovo l'elenco delle particelle. Usa il foglio del CAA, oppure lascia vuoto."
      );
    }
  }

  if (fileName.endsWith('.csv') || looksLikeCsv(buffer)) {
    return parseParticelleCsv(new TextDecoder('utf-8').decode(buffer));
  }

  if (isNamedSheet || looksLikeXls(buffer)) {
    return parseParticelleXls(buffer);
  }

  // Prova CSV come ripiego
  try {
    return parseParticelleCsv(new TextDecoder('utf-8').decode(buffer));
  } catch (_) {
    throw new Error(
      "Questo file non sembra l'elenco delle particelle. Usa il foglio del CAA, oppure lascia vuoto."
    );
  }
}

/**
 * @param {string} text
 */
export function parseParticelleCsv(text) {
  const rows = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rows.length < 2) {
    throw new Error("Nell'elenco delle particelle non ci sono righe utili");
  }

  const sep = rows[0].includes(';') ? ';' : ',';
  const headers = splitCsvLine(rows[0], sep);
  const map = mapHeaders(headers);
  if (map.foglio == null || map.particella == null) {
    throw new Error(
      "Nell'elenco delle particelle non trovo le colonne Foglio e Particella"
    );
  }

  const out = [];
  for (let i = 1; i < rows.length; i += 1) {
    const cols = splitCsvLine(rows[i], sep);
    const row = rowFromCols(cols, map);
    if (row) out.push(row);
  }
  if (!out.length) {
    throw new Error("Nell'elenco delle particelle non ci sono righe utili");
  }
  return out;
}

/**
 * @param {ArrayBuffer} buffer
 */
export async function parseParticelleXls(buffer) {
  const XLSX = await loadXlsx();
  let workbook;
  try {
    workbook = XLSX.read(buffer, { type: 'array' });
  } catch (_) {
    throw new Error("Non riesco a leggere l'elenco delle particelle");
  }
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error("L'elenco delle particelle non contiene fogli");
  }
  const sheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  if (!Array.isArray(data) || data.length < 2) {
    throw new Error("Nell'elenco delle particelle non ci sono righe utili");
  }

  const headers = (data[0] || []).map((h) => String(h || ''));
  const map = mapHeaders(headers);
  if (map.foglio == null || map.particella == null) {
    throw new Error(
      "Nell'elenco delle particelle non trovo le colonne Foglio e Particella"
    );
  }

  const out = [];
  for (let i = 1; i < data.length; i += 1) {
    const cols = (data[i] || []).map((c) => String(c ?? ''));
    const row = rowFromCols(cols, map);
    if (row) out.push(row);
  }
  if (!out.length) {
    throw new Error("Nell'elenco delle particelle non ci sono righe utili");
  }
  return out;
}

/**
 * Abbina particelle agli appezzamenti per codice coltura + superficie (anche somma).
 * Solo se univoco.
 * Caso inverso: una particella la cui superficie = somma di più appezzamenti
 * (stessa coltura) → quella particella va a tutti quegli appezzamenti.
 * @param {Array<object>} appezzamenti
 * @param {Array<object>} particelle
 * @returns {Array<object>} appezzamenti arricchiti (copia)
 */
export function abbinaParticelleAdAppezzamenti(appezzamenti, particelle) {
  const apps = (appezzamenti || []).map((a) => ({ ...a }));
  const parts = (particelle || []).slice();
  if (!apps.length || !parts.length) return apps;

  const usedParts = new Set();
  const usedApps = new Set();

  // 1) Una particella → più appezzamenti (somma superfici)
  for (let pIdx = 0; pIdx < parts.length; pIdx += 1) {
    if (usedParts.has(pIdx)) continue;
    const p = parts[pIdx];
    const codice = String(p.codColtura || '');
    const target = Number(p.superficie);
    if (!codice || !Number.isFinite(target) || target <= 0) continue;

    const candidati = apps
      .map((a, idx) => ({ a, idx }))
      .filter(({ a, idx }) => {
        if (usedApps.has(idx)) return false;
        const c = a.colturaCodice || parseColturaCaa(a.colturaRaw).codice;
        return String(c) === codice && Number(a.superficieGrafica) > 0;
      });

    const match = trovaCombinazioneUnivoca(
      candidati.map(({ a, idx }) => ({
        p: { superficie: a.superficieGrafica },
        idx
      })),
      target
    );
    if (!match || match.indices.length < 2) continue;

    usedParts.add(pIdx);
    match.indices.forEach((appIdx) => {
      usedApps.add(appIdx);
      applicaCatasto(apps[appIdx], [p]);
    });
  }

  // 2) Un appezzamento ← una o più particelle (somma)
  for (let appIdx = 0; appIdx < apps.length; appIdx += 1) {
    if (usedApps.has(appIdx)) continue;
    const app = apps[appIdx];
    const codice = app.colturaCodice || parseColturaCaa(app.colturaRaw).codice;
    const target = Number(app.superficieGrafica);
    if (!codice || !Number.isFinite(target) || target <= 0) continue;

    const candidati = parts
      .map((p, idx) => ({ p, idx }))
      .filter(({ p, idx }) => !usedParts.has(idx) && String(p.codColtura) === String(codice));

    const match = trovaCombinazioneUnivoca(candidati, target);
    if (!match) continue;

    match.indices.forEach((idx) => usedParts.add(idx));
    usedApps.add(appIdx);
    applicaCatasto(
      app,
      match.indices.map((idx) => parts[idx])
    );
  }

  return apps;
}

function applicaCatasto(app, rows) {
  app.comuneCatastale = uniqueValues(rows.map((r) => r.comune)).join(', ') || null;
  app.foglio = uniqueValues(rows.map((r) => r.foglio));
  app.particella = uniqueValues(rows.map((r) => r.particella));
  app.subalterno = uniqueValues(rows.map((r) => r.subalterno).filter(Boolean));
  if (app.foglio.length === 1) app.foglio = app.foglio[0];
  if (app.particella.length === 1) app.particella = app.particella[0];
  if (app.subalterno.length === 0) app.subalterno = null;
  else if (app.subalterno.length === 1) app.subalterno = app.subalterno[0];
}

function trovaCombinazioneUnivoca(candidati, targetHa) {
  if (!candidati.length) return null;
  const tol = Math.max(0.0005, targetHa * 0.002);
  const singles = candidati.filter(
    ({ p }) => Math.abs(Number(p.superficie) - targetHa) <= tol
  );
  if (singles.length === 1) {
    return { indices: [singles[0].idx] };
  }
  if (singles.length > 1) return null;

  // Somme di 2 o 3 particelle
  const n = Math.min(candidati.length, 8);
  const found = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const sum2 = Number(candidati[i].p.superficie) + Number(candidati[j].p.superficie);
      if (Math.abs(sum2 - targetHa) <= tol) {
        found.push([candidati[i].idx, candidati[j].idx]);
      }
      for (let k = j + 1; k < n; k += 1) {
        const sum3 = sum2 + Number(candidati[k].p.superficie);
        if (Math.abs(sum3 - targetHa) <= tol) {
          found.push([candidati[i].idx, candidati[j].idx, candidati[k].idx]);
        }
      }
    }
  }
  if (found.length === 1) return { indices: found[0] };
  return null;
}

/**
 * Normalizza intestazione: minuscole, senza spazi/punti/trattini.
 * @param {string} h
 */
export function normalizeHeaderKey(h) {
  return String(h || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s._-]+/g, '');
}

function mapHeaders(headers) {
  const norm = headers.map((h) => normalizeHeaderKey(h));
  const map = {};
  Object.entries(HEADER_ALIASES).forEach(([key, aliases]) => {
    const aliasNorm = aliases.map((a) => normalizeHeaderKey(a));
    const idx = norm.findIndex((h) => aliasNorm.includes(h));
    map[key] = idx >= 0 ? idx : null;
  });
  return map;
}

async function tryParseParticelleFromZip(buffer) {
  const JSZip = await loadJszip();
  let zip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch (_) {
    return null;
  }
  const names = Object.keys(zip.files).filter((name) => {
    const f = zip.files[name];
    if (!f || f.dir) return false;
    const n = name.replace(/\\/g, '/');
    if (n.split('/').some((p) => p === '__MACOSX' || p.startsWith('._'))) return false;
    return /\.(csv|xls|xlsx|ods)$/i.test(n);
  });
  if (!names.length) return null;
  const partBuf = await zip.file(names[0]).async('arraybuffer');
  return parseElencoParticelle(partBuf, { fileName: names[0] });
}

function rowFromCols(cols, map) {
  const get = (key) => {
    const idx = map[key];
    if (idx == null) return '';
    return String(cols[idx] ?? '').trim();
  };
  const foglio = togliZeriIniziali(get('foglio'));
  const particella = togliZeriIniziali(get('particella'));
  if (!foglio && !particella) return null;

  const colturaRaw = get('codColtura');
  const parsed = parseColturaCaa(colturaRaw);
  const superficie = parseNumeroIt(get('superficie'));

  return {
    provincia: get('provincia') || null,
    comune: capitalizzaComune(get('comune')) || null,
    foglio,
    particella,
    subalterno: togliZeriIniziali(get('subalterno')) || null,
    codColtura: parsed.codice || colturaRaw || null,
    colturaRaw: parsed.etichetta || colturaRaw || null,
    superficie: Number.isFinite(superficie) ? superficie : null
  };
}

/** 00044 → 44 (lascia vuoto se solo zeri). */
export function togliZeriIniziali(raw) {
  if (raw == null || raw === '') return '';
  const s = String(raw).trim();
  if (!/^\d+$/.test(s)) return s;
  const stripped = s.replace(/^0+/, '');
  return stripped === '' ? '0' : stripped;
}

/** faenza → Faenza; castel bolognese → Castel Bolognese (ogni parola). */
export function capitalizzaComune(raw) {
  if (raw == null || raw === '') return '';
  const s = String(raw).trim();
  if (!s) return '';
  return s
    .split(/\s+/)
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : ''))
    .filter(Boolean)
    .join(' ');
}

function parseNumeroIt(raw) {
  if (raw == null || raw === '') return NaN;
  const s = String(raw).trim().replace(/\s/g, '').replace(',', '.');
  return Number(s);
}

function splitCsvLine(line, sep) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (ch === sep && !inQuotes) {
      out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function uniqueValues(arr) {
  const seen = new Set();
  const out = [];
  (arr || []).forEach((v) => {
    const s = v == null ? '' : String(v).trim();
    if (!s || seen.has(s)) return;
    seen.add(s);
    out.push(s);
  });
  return out;
}

async function toArrayBuffer(input) {
  if (!input) return null;
  if (input instanceof ArrayBuffer) return input;
  if (ArrayBuffer.isView(input)) {
    return input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength);
  }
  if (typeof Blob !== 'undefined' && input instanceof Blob) {
    return input.arrayBuffer();
  }
  if (typeof input === 'string') {
    return new TextEncoder().encode(input).buffer;
  }
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(input)) {
    return input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength);
  }
  return null;
}

function looksLikeCsv(buffer) {
  const text = new TextDecoder('utf-8').decode(buffer.slice(0, 200)).toLowerCase();
  return text.includes('foglio') && (text.includes(';') || text.includes(','));
}

function looksLikeXls(buffer) {
  const u8 = new Uint8Array(buffer);
  // OLE Compound (xls) D0 CF 11 E0; xlsx zip PK
  if (u8.length >= 4 && u8[0] === 0xd0 && u8[1] === 0xcf) return true;
  if (u8.length >= 2 && u8[0] === 0x50 && u8[1] === 0x4b) return true;
  return false;
}

function looksLikeZip(buffer) {
  const u8 = new Uint8Array(buffer);
  return u8.length >= 4 && u8[0] === 0x50 && u8[1] === 0x4b;
}

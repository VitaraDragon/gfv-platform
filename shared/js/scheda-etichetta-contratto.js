/**
 * Contratto della scheda etichetta, indipendente dalla sorgente.
 * Parte da «GFV valori etichetta 1.1» e tiene solo i valori strutturati
 * riportati in etichetta. La sorgente è un id opaco: registro, semaforo
 * ed export non lo interpretano.
 * Un fornitore nuovo (Piano B) traduce il suo formato qui, senza cambiare il contratto.
 * @module shared/js/scheda-etichetta-contratto
 */

import { AVVISO_ETICHETTA_FA_FEDE } from './registro-trattamenti-fonte.js';

export const SCHEMA_SCHEDA_ETICHETTA = 'GFV scheda etichetta 1';
export const SCHEMA_VALORI_ETICHETTA_11 = 'GFV valori etichetta 1.1';

export { AVVISO_ETICHETTA_FA_FEDE };

const CHIAVI_NON_STRUTTURATE = new Set([
  'pdf',
  'file',
  'filepdf',
  'url',
  'urletichetta',
  'percorso',
  'path',
  'pathname',
  'allegato',
  'allegati',
  'blob',
  'base64',
  'citazione',
  'pagina',
  'verifica',
  'stato',
  'daregolagenerale',
  'datadownload',
  'href',
  'filename',
  'nomefile',
  'storagepath'
]);

function compattaChiave(chiave) {
  return String(chiave == null ? '' : chiave).toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Vera se la chiave non entra nel contratto (PDF, percorso, URL di file, traccia di estrazione). */
export function chiaveNonStrutturata(chiave) {
  const k = compattaChiave(chiave);
  if (!k) return false;
  if (CHIAVI_NON_STRUTTURATE.has(k)) return true;
  if (k.includes('pdf') || k.includes('base64') || k.includes('allegat')) return true;
  if (k.includes('percorso') || k.includes('filepath')) return true;
  if (k.includes('consigliat')) return true;
  if (k.includes('url')) return true;
  return false;
}

/** Vera se il testo è un PDF o un percorso/URL di file. */
export function valoreNonStrutturato(value) {
  if (typeof value !== 'string') return false;
  const t = value.trim();
  if (!t) return false;
  if (/\.pdf($|[?#])/i.test(t)) return true;
  if (/^https?:\/\//i.test(t) && /\/[^?\s]+\.pdf/i.test(t)) return true;
  if (/^[a-z]:\\.*\.pdf$/i.test(t)) return true;
  if (/^(\/|\.\/|\.\.\/).+\.pdf$/i.test(t)) return true;
  return false;
}

function numeroONull(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function testo(value) {
  if (value == null) return '';
  const t = String(value).trim();
  return valoreNonStrutturato(t) ? '' : t;
}

function numeroRegistrazione(value) {
  const t = testo(value).replace(/\s+/g, '');
  if (!/^\d+$/.test(t)) return '';
  return t.length >= 6 ? t : t.padStart(6, '0');
}

function leggi(obj, camel, snake) {
  if (!obj || typeof obj !== 'object') return undefined;
  if (obj[camel] != null && obj[camel] !== '') return obj[camel];
  return obj[snake];
}

function listaTesti(value) {
  const grezzo = Array.isArray(value) ? value : (value ? [value] : []);
  const out = [];
  grezzo.forEach((item) => {
    const t = testo(item);
    if (t && !out.includes(t)) out.push(t);
  });
  return out;
}

function raccogliScartati(value, scartati, prefisso) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach((item, i) => raccogliScartati(item, scartati, prefisso + '[' + i + ']'));
    return;
  }
  Object.keys(value).forEach((chiave) => {
    const percorso = prefisso ? prefisso + '.' + chiave : chiave;
    if (chiaveNonStrutturata(chiave) || valoreNonStrutturato(value[chiave])) scartati.push(percorso);
    if (value[chiave] && typeof value[chiave] === 'object') raccogliScartati(value[chiave], scartati, percorso);
  });
}

function doseStrutturata(voce) {
  if (!voce || typeof voce !== 'object') return null;
  const min = numeroONull(voce.min);
  const max = numeroONull(voce.max);
  if (min == null && max == null) return null;
  return {
    min,
    max,
    unita: testo(voce.unita),
    condizione: testo(voce.condizione)
  };
}

function carenzaStrutturata(voce) {
  if (!voce || typeof voce !== 'object') return null;
  const nonNecessario = voce.nonNecessario === true || voce.non_necessario === true;
  const giorni = numeroONull(voce.giorni);
  if (!nonNecessario && giorni == null) return null;
  return { giorni: nonNecessario ? null : giorni, nonNecessario };
}

function intervalloStrutturato(voce) {
  if (!voce || typeof voce !== 'object') return null;
  const min = numeroONull(voce.min);
  const max = numeroONull(voce.max);
  if (min == null && max == null) return null;
  return { min, max };
}

function massimoStrutturato(voce) {
  if (!voce || typeof voce !== 'object') return null;
  const numero = numeroONull(voce.numero);
  if (numero == null) return null;
  return { numero, periodo: testo(voce.periodo) };
}

function volumeStrutturato(voce) {
  if (!voce || typeof voce !== 'object') return null;
  const min = numeroONull(voce.min);
  const max = numeroONull(voce.max);
  if (min == null && max == null) return null;
  return { min, max, unita: testo(voce.unita) || 'l/ha' };
}

function liste(voci, mappa) {
  return (Array.isArray(voci) ? voci : []).map(mappa).filter(Boolean);
}

function rigaStrutturata(riga) {
  if (!riga || typeof riga !== 'object') return null;
  const colture = listaTesti(leggi(riga, 'colture', 'colture'));
  const id = testo(riga.id);
  const out = {
    id: /\.pdf/i.test(id) ? '' : id,
    coltura: testo(riga.coltura),
    colture,
    gruppo: testo(riga.gruppo),
    avversita: testo(leggi(riga, 'avversita', 'avversita')),
    epoca: testo(riga.epoca),
    modalita: testo(riga.modalita),
    ambiente: listaTesti(riga.ambiente),
    esclusioni: listaTesti(riga.esclusioni),
    doseHa: liste(leggi(riga, 'doseHa', 'dose_ha'), doseStrutturata),
    doseHl: liste(leggi(riga, 'doseHl', 'dose_hl'), doseStrutturata),
    carenza: liste(riga.carenza, carenzaStrutturata),
    intervalloGiorni: liste(leggi(riga, 'intervalloGiorni', 'intervallo_giorni'), intervalloStrutturato),
    maxTrattamenti: liste(leggi(riga, 'maxTrattamenti', 'max_trattamenti'), massimoStrutturato),
    volumeAcqua: liste(leggi(riga, 'volumeAcqua', 'volume_acqua'), volumeStrutturato)
  };
  const vuota = !out.coltura && !out.colture.length && !out.avversita
    && !out.doseHa.length && !out.doseHl.length && !out.carenza.length
    && !out.intervalloGiorni.length && !out.maxTrattamenti.length;
  return vuota ? null : out;
}

function lettaIlDi(opzioni) {
  const opts = opzioni || {};
  if (opts.lettaIl) return testo(opts.lettaIl);
  if (opts.ora instanceof Date && !Number.isNaN(opts.ora.getTime())) return opts.ora.toISOString();
  return new Date().toISOString();
}

/**
 * Normalizza una scheda 1.1, un inserimento o un contratto già emesso.
 * Scarta PDF, percorsi, URL di file e chiavi non strutturate.
 * @param {object|null|undefined} input
 * @param {{ sorgente?: string, lettaIl?: string, ora?: Date, confermataDallAzienda?: boolean }} [opzioni]
 * @returns {{ ok: boolean, scheda: object|null, scartati: string[], motivi: string[] }}
 */
export function normalizzaSchedaEtichetta(input, opzioni = {}) {
  const scartati = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, scheda: null, scartati, motivi: ['scheda'] };
  }
  raccogliScartati(input, scartati, '');
  const opts = opzioni || {};
  const sorgente = testo(opts.sorgente || input.sorgente);
  const numero = numeroRegistrazione(leggi(input, 'numeroRegistrazione', 'numero_registrazione'));
  const nome = testo(leggi(input, 'nomeProdotto', 'nome_prodotto'));
  const motivi = [];
  if (!sorgente) motivi.push('sorgente');
  if (!numero) motivi.push('numeroRegistrazione');
  if (!nome) motivi.push('nomeProdotto');
  const righeGrezze = Array.isArray(input.righe) ? input.righe : [];
  const righe = righeGrezze.map(rigaStrutturata).filter(Boolean);
  const confermata = opts.confermataDallAzienda === true || input.confermataDallAzienda === true;
  const scheda = {
    schema: SCHEMA_SCHEDA_ETICHETTA,
    schemaOrigine: SCHEMA_VALORI_ETICHETTA_11,
    sorgente,
    lettaIl: lettaIlDi(opts.lettaIl ? { lettaIl: opts.lettaIl } : (input.lettaIl ? { lettaIl: input.lettaIl } : opts)),
    numeroRegistrazione: numero,
    nomeProdotto: nome,
    titolare: testo(input.titolare),
    dataEtichetta: testo(leggi(input, 'dataEtichetta', 'data_etichetta')),
    dataEstrazione: testo(leggi(input, 'dataEstrazione', 'data_estrazione')),
    etichettaId: testo(leggi(input, 'etichettaId', 'etichetta_id')),
    fonteTesto: testo(leggi(input, 'fonteTesto', 'fonte')),
    confermataDallAzienda: confermata,
    avviso: AVVISO_ETICHETTA_FA_FEDE,
    coltureNonEstratte: listaTesti(leggi(input, 'coltureNonEstratte', 'colture_non_estratte')),
    righe
  };
  if (motivi.length) return { ok: false, scheda: null, scartati, motivi };
  return { ok: true, scheda, scartati, motivi };
}

/**
 * Inserimento dell'azienda: stessi campi del contratto, solo dopo conferma esplicita.
 * @param {object|null|undefined} input
 * @param {{ lettaIl?: string, ora?: Date }} [opzioni]
 */
export function normalizzaInserimentoAzienda(input, opzioni = {}) {
  if (!input || input.confermataDallAzienda !== true) {
    return { ok: false, scheda: null, scartati: [], motivi: ['conferma'] };
  }
  return normalizzaSchedaEtichetta(input, {
    sorgente: 'etichetta_azienda',
    lettaIl: opzioni && opzioni.lettaIl,
    ora: opzioni && opzioni.ora,
    confermataDallAzienda: true
  });
}

/**
 * @param {object|null|undefined} scheda
 * @returns {{ ok: boolean, motivi: string[] }}
 */
export function validaSchedaEtichetta(scheda) {
  const motivi = [];
  if (!scheda || typeof scheda !== 'object') return { ok: false, motivi: ['scheda'] };
  if (scheda.schema !== SCHEMA_SCHEDA_ETICHETTA) motivi.push('schema');
  if (!testo(scheda.sorgente)) motivi.push('sorgente');
  if (!testo(scheda.numeroRegistrazione)) motivi.push('numeroRegistrazione');
  if (!testo(scheda.nomeProdotto)) motivi.push('nomeProdotto');
  if (!testo(scheda.lettaIl)) motivi.push('lettaIl');
  if (scheda.avviso !== AVVISO_ETICHETTA_FA_FEDE) motivi.push('avviso');
  if (!Array.isArray(scheda.righe)) motivi.push('righe');
  if (contieneRiferimentoFile(scheda)) motivi.push('file');
  return { ok: motivi.length === 0, motivi };
}

/** Vera se nell'albero resta un PDF, un percorso o un URL di file. */
export function contieneRiferimentoFile(value) {
  if (valoreNonStrutturato(value)) return true;
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(contieneRiferimentoFile);
  return Object.keys(value).some((chiave) => {
    return chiaveNonStrutturata(chiave) || contieneRiferimentoFile(value[chiave]);
  });
}

function dose11(voce) {
  return {
    min: voce.min,
    max: voce.max,
    unita: voce.unita || '',
    condizione: voce.condizione || ''
  };
}

/**
 * Proietta il contratto sullo schema 1.1 che «Leggi scheda», il semaforo
 * e la conformità già sanno leggere. Nessun campo di sorgente, nessun file.
 * @param {object|null|undefined} scheda
 * @returns {object|null}
 */
export function proiettaSchedaSuValori11(scheda) {
  if (!scheda || scheda.schema !== SCHEMA_SCHEDA_ETICHETTA) return null;
  return {
    schema: SCHEMA_VALORI_ETICHETTA_11,
    avviso: AVVISO_ETICHETTA_FA_FEDE,
    numero_registrazione: scheda.numeroRegistrazione || '',
    nome_prodotto: scheda.nomeProdotto || '',
    titolare: scheda.titolare || '',
    data_etichetta: scheda.dataEtichetta || '',
    data_estrazione: scheda.dataEstrazione || '',
    etichetta_id: scheda.etichettaId || '',
    fonte: scheda.fonteTesto || '',
    colture_non_estratte: Array.isArray(scheda.coltureNonEstratte) ? scheda.coltureNonEstratte.slice() : [],
    righe: (scheda.righe || []).map((riga) => ({
      id: riga.id || '',
      coltura: riga.coltura || '',
      colture: Array.isArray(riga.colture) ? riga.colture.slice() : [],
      gruppo: riga.gruppo || null,
      avversita: riga.avversita || '',
      epoca: riga.epoca || null,
      modalita: riga.modalita || null,
      ambiente: Array.isArray(riga.ambiente) ? riga.ambiente.slice() : [],
      esclusioni: Array.isArray(riga.esclusioni) ? riga.esclusioni.slice() : [],
      dose_ha: (riga.doseHa || []).map(dose11),
      dose_hl: (riga.doseHl || []).map(dose11),
      carenza: (riga.carenza || []).map((voce) => ({
        giorni: voce.giorni,
        non_necessario: voce.nonNecessario === true
      })),
      max_trattamenti: (riga.maxTrattamenti || []).map((voce) => ({
        numero: voce.numero,
        periodo: voce.periodo || ''
      })),
      intervallo_giorni: (riga.intervalloGiorni || []).map((voce) => ({
        min: voce.min,
        max: voce.max
      })),
      volume_acqua: (riga.volumeAcqua || []).map((voce) => ({
        min: voce.min,
        max: voce.max,
        unita: voce.unita || 'l/ha'
      }))
    }))
  };
}

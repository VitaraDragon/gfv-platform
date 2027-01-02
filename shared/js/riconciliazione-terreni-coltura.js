/**
 * Classificazione terreni aziendali vs anagrafiche coltura (vigneto/frutteto/campagne).
 * Puro: nessuna I/O. Usato da Report Economici per riconciliare ore/costi con le Statistiche modulo.
 *
 * Stati:
 * - attribuito (i): esiste almeno un record coltura contato dalle pagine modulo, modulo attivo
 * - modulo_inattivo (ii): famiglia coltura riconosciuta con modulo non attivo (informativo)
 * - senza_anagrafica (iii): modulo attivo ma nessun record collegato (buco da segnalare)
 * - coltura_non_riconosciuta (?): famiglia altro/nessuna (non è «modulo non attivo»).
 *   Sotto-etichette (stesso bucket in somma): «senza modulo dedicato» vs «non riconosciuta».
 *
 * @module shared/js/riconciliazione-terreni-coltura
 */

import { famigliaColtura } from './coltura-terreno.js';
import { isImpiantoAperto } from './impianto-aperto.js';
import { isTerrenoArchiviato } from './terreno-archivio.js';

export const STATO_ATTRIBUITO = 'attribuito';
export const STATO_MODULO_INATTIVO = 'modulo_inattivo';
export const STATO_SENZA_ANAGRAFICA = 'senza_anagrafica';
export const STATO_COLTURA_NON_RICONOSCIUTA = 'coltura_non_riconosciuta';

/** Sotto-etichetta (?): coltura nota ma senza famiglia con modulo (Olivo, Prato, Medica…). */
export const ETICHETTA_SENZA_MODULO_DEDICATO = 'senza_modulo_dedicato';
/** Sotto-etichetta (?): anagrafica vuota o illeggibile. */
export const ETICHETTA_NON_RICONOSCIUTA = 'non_riconosciuta';

/** @type {Record<string, string>} */
export const MODULO_PER_FAMIGLIA = {
  vigneto: 'vigneto',
  frutteto: 'frutteto',
  seminativo: 'seminativo',
  orticole: 'orticole'
};

/** @type {Record<string, string>} */
const ETICHETTA_RECORD = {
  vigneto: 'vigneto',
  frutteto: 'frutteto',
  seminativo: 'campagna',
  orticole: 'campagna'
};

/**
 * @param {Iterable<string>|Array<string>|Set<string>|null|undefined} modules
 * @returns {Set<string>}
 */
export function normalizeEffectiveModules(modules) {
  const set = new Set();
  for (const m of modules || []) {
    const k = String(m || '').trim().toLowerCase();
    if (!k) continue;
    if (k === 'seminativi') set.add('seminativo');
    else set.add(k);
  }
  return set;
}

/**
 * Record contati dalle pagine Statistiche del modulo (stesso criterio delle liste).
 * Vigneto: solo impianti aperti (`impiantiAperti` in vigneto-statistiche-service).
 * Frutteto: tutti i record con terrenoId (getAllFrutteti, anche chiusi).
 * Seminativo/orticole: tutte le campagne con terrenoId (anche chiuse).
 * @param {'vigneto'|'frutteto'|'seminativo'|'orticole'} famiglia
 * @param {object|null|undefined} record
 */
export function recordColturaContatoDallaPagina(famiglia, record) {
  if (!record || !record.terrenoId) return false;
  if (famiglia === 'vigneto') {
    return isImpiantoAperto(record);
  }
  if (famiglia === 'frutteto' || famiglia === 'seminativo' || famiglia === 'orticole') {
    return true;
  }
  return false;
}

/**
 * @param {object} opts
 * @param {Array<object>} [opts.vigneti]
 * @param {Array<object>} [opts.frutteti]
 * @param {Array<object>} [opts.campagneSeminativo]
 * @param {Array<object>} [opts.campagneOrticole]
 * @returns {Map<string, Set<string>>} terrenoId → famiglie con almeno un record contato
 */
export function indexRecordColturaPerTerreno(opts = {}) {
  /** @type {Map<string, Set<string>>} */
  const map = new Map();
  const push = (famiglia, list) => {
    for (const rec of list || []) {
      if (!recordColturaContatoDallaPagina(famiglia, rec)) continue;
      const tid = String(rec.terrenoId);
      let set = map.get(tid);
      if (!set) {
        set = new Set();
        map.set(tid, set);
      }
      set.add(famiglia);
    }
  };
  push('vigneto', opts.vigneti);
  push('frutteto', opts.frutteti);
  push('seminativo', opts.campagneSeminativo);
  push('orticole', opts.campagneOrticole);
  return map;
}

/**
 * Terreno aziendale (no CT cliente, no archiviato), come Economici.
 * @param {object|null|undefined} terreno
 */
export function isTerrenoAziendalePerRiconciliazione(terreno) {
  if (!terreno) return false;
  if (isTerrenoArchiviato(terreno)) return false;
  if (terreno.clienteId && String(terreno.clienteId).trim()) return false;
  return true;
}

/**
 * @param {object} terreno
 * @param {{
 *   effectiveModules?: Iterable<string>|Set<string>,
 *   recordIndex?: Map<string, Set<string>>,
 *   vigneti?: Array<object>,
 *   frutteti?: Array<object>,
 *   campagneSeminativo?: Array<object>,
 *   campagneOrticole?: Array<object>
 * }} [opts]
 */
/**
 * Prima famiglia con record contato sulla pagina (indice terreno).
 * @param {Set<string>} famiglieConRecord
 * @returns {string|null}
 */
function primaFamigliaConRecord(famiglieConRecord) {
  for (const f of ['vigneto', 'frutteto', 'seminativo', 'orticole']) {
    if (famiglieConRecord.has(f)) return f;
  }
  return null;
}

/**
 * True se nome/categoria sono valorizzati e non solo id opachi.
 * @param {object|null|undefined} terreno
 * @param {string} [famiglia]
 * @returns {boolean}
 */
export function colturaHaNomeOCategoriaSensata(terreno, famiglia) {
  if (famiglia === 'nessuna') return false;
  const nome = String(
    (terreno && (terreno.colturaSottocategoria || terreno.coltura)) || ''
  ).trim();
  const cat = String((terreno && terreno.colturaCategoria) || '').trim();
  const sensata = (s) => {
    if (!s) return false;
    // UUID / token opachi senza significato agronomico
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{4,}$/i.test(s)) return false;
    if (/^(cat-|id-|xyz-id)/i.test(s)) return false;
    return true;
  };
  return sensata(nome) || sensata(cat);
}

/**
 * Sotto-etichetta del bucket (?): senza modulo dedicato vs non riconosciuta.
 * @param {object|null|undefined} terreno
 * @param {string} famiglia
 * @returns {typeof ETICHETTA_SENZA_MODULO_DEDICATO|typeof ETICHETTA_NON_RICONOSCIUTA}
 */
export function etichettaDettaglioPuntoInterrogativo(terreno, famiglia) {
  if (colturaHaNomeOCategoriaSensata(terreno, famiglia)) {
    return ETICHETTA_SENZA_MODULO_DEDICATO;
  }
  return ETICHETTA_NON_RICONOSCIUTA;
}

function notaPerPuntoInterrogativo(dettaglio) {
  if (dettaglio === ETICHETTA_SENZA_MODULO_DEDICATO) {
    return 'Coltura senza modulo dedicato (non è «modulo non attivo»).';
  }
  return 'Coltura non riconosciuta (anagrafica vuota o illeggibile).';
}

export function classificaTerrenoColtura(terreno, opts = {}) {
  const mods = opts.effectiveModules instanceof Set
    ? opts.effectiveModules
    : normalizeEffectiveModules(opts.effectiveModules);
  const index = opts.recordIndex || indexRecordColturaPerTerreno(opts);
  const famiglia = famigliaColtura(terreno);
  const modulo = MODULO_PER_FAMIGLIA[famiglia] || null;
  const tid = terreno && terreno.id != null ? String(terreno.id) : '';
  const famiglieConRecord = tid ? (index.get(tid) || new Set()) : new Set();
  const haRecordFamiglia = modulo ? famiglieConRecord.has(famiglia) : false;
  const etichettaRecord = modulo ? (ETICHETTA_RECORD[famiglia] || 'anagrafica') : null;

  // Famiglia altro/nessuna: non è (ii). Prima cerca un record contato → (i) se modulo attivo.
  if (!modulo) {
    const famigliaRecord = primaFamigliaConRecord(famiglieConRecord);
    if (famigliaRecord) {
      const modRecord = MODULO_PER_FAMIGLIA[famigliaRecord];
      const etichetta = ETICHETTA_RECORD[famigliaRecord] || 'anagrafica';
      if (mods.has(modRecord)) {
        return {
          terrenoId: tid,
          famiglia: famigliaRecord,
          modulo: modRecord,
          stato: STATO_ATTRIBUITO,
          codice: 'i',
          etichettaRecord: etichetta,
          etichettaDettaglio: null,
          nota: null,
          segnale: false
        };
      }
      return {
        terrenoId: tid,
        famiglia: famigliaRecord,
        modulo: modRecord,
        stato: STATO_MODULO_INATTIVO,
        codice: 'ii',
        etichettaRecord: etichetta,
        etichettaDettaglio: null,
        nota: `Modulo ${modRecord} non attivo (ore restano in Economici/Statistiche generale).`,
        segnale: false
      };
    }
    const dettaglio = etichettaDettaglioPuntoInterrogativo(terreno, famiglia);
    return {
      terrenoId: tid,
      famiglia,
      modulo: null,
      stato: STATO_COLTURA_NON_RICONOSCIUTA,
      codice: '?',
      etichettaRecord: null,
      etichettaDettaglio: dettaglio,
      nota: notaPerPuntoInterrogativo(dettaglio),
      segnale: false
    };
  }

  // Cerca il record prima di etichettare (ii): se c'è e il modulo è attivo → (i)
  if (haRecordFamiglia && mods.has(modulo)) {
    return {
      terrenoId: tid,
      famiglia,
      modulo,
      stato: STATO_ATTRIBUITO,
      codice: 'i',
      etichettaRecord,
      etichettaDettaglio: null,
      nota: null,
      segnale: false
    };
  }

  if (!mods.has(modulo)) {
    return {
      terrenoId: tid,
      famiglia,
      modulo,
      stato: STATO_MODULO_INATTIVO,
      codice: 'ii',
      etichettaRecord,
      etichettaDettaglio: null,
      nota: `Modulo ${modulo} non attivo (ore restano in Economici/Statistiche generale).`,
      segnale: false
    };
  }

  return {
    terrenoId: tid,
    famiglia,
    modulo,
    stato: STATO_SENZA_ANAGRAFICA,
    codice: 'iii',
    etichettaRecord,
    etichettaDettaglio: null,
    nota: `Ore su terreno senza anagrafica ${etichettaRecord}.`,
    segnale: true
  };
}

/**
 * @param {Array<object>} terreni
 * @param {object} [opts] come classificaTerrenoColtura
 * @returns {Array<object>}
 */
export function classificaTerreniAziendali(terreni, opts = {}) {
  const mods = opts.effectiveModules instanceof Set
    ? opts.effectiveModules
    : normalizeEffectiveModules(opts.effectiveModules);
  const recordIndex = opts.recordIndex || indexRecordColturaPerTerreno(opts);
  const base = { ...opts, effectiveModules: mods, recordIndex };
  return (terreni || [])
    .filter(isTerrenoAziendalePerRiconciliazione)
    .map((t) => {
      const classificazione = classificaTerrenoColtura(t, base);
      return {
        ...classificazione,
        terrenoNome: t.nome || t.podere || classificazione.terrenoId,
        ettari: t.superficie != null ? Number(t.superficie)
          : (t.superficieEttari != null ? Number(t.superficieEttari) : null),
        coltura: t.colturaSottocategoria || t.coltura || null,
        colturaCategoria: t.colturaCategoria || null
      };
    });
}

/**
 * Mappa terrenoId → classificazione.
 * @param {Array<object>} classificazione
 * @returns {Map<string, object>}
 */
export function mappaClassificazionePerTerrenoId(classificazione) {
  const map = new Map();
  for (const c of classificazione || []) {
    if (c && c.terrenoId) map.set(String(c.terrenoId), c);
  }
  return map;
}

/**
 * Arricchisce righe Economici (terreno × coltura) con stato anagrafica.
 * Una sola classificazione per terrenoId (niente doppio conteggio lato stato).
 * @param {Array<object>} rows
 * @param {Map<string, object>|Record<string, object>} classificazioneById
 */
export function arricchisciRigheConStatoColtura(rows, classificazioneById) {
  const get = (id) => {
    if (!id) return null;
    const key = String(id);
    if (classificazioneById instanceof Map) return classificazioneById.get(key) || null;
    return classificazioneById[key] || null;
  };
  return (rows || []).map((r) => {
    if (!r || r.nonAttribuito) {
      return {
        ...r,
        statoAnagrafica: null,
        codiceAnagrafica: null,
        notaAnagrafica: null,
        etichettaDettaglioAnagrafica: null,
        segnaleAnagrafica: false
      };
    }
    const c = get(r.terrenoId);
    if (!c) {
      return {
        ...r,
        statoAnagrafica: null,
        codiceAnagrafica: null,
        notaAnagrafica: null,
        etichettaDettaglioAnagrafica: null,
        segnaleAnagrafica: false
      };
    }
    return {
      ...r,
      statoAnagrafica: c.stato,
      codiceAnagrafica: c.codice,
      notaAnagrafica: c.nota,
      etichettaDettaglioAnagrafica: c.etichettaDettaglio || null,
      segnaleAnagrafica: !!c.segnale,
      famigliaColtura: c.famiglia,
      etichettaRecordColtura: c.etichettaRecord
    };
  });
}

function emptyBucket() {
  return {
    terreni: 0,
    ore: 0,
    costoManodopera: 0,
    costoMacchine: 0,
    costoTotaleMacchineManodopera: 0
  };
}

function addToBucket(bucket, { ore, costoManodopera, costoMacchine }) {
  bucket.ore += Number(ore) || 0;
  bucket.costoManodopera += Number(costoManodopera) || 0;
  bucket.costoMacchine += Number(costoMacchine) || 0;
  bucket.costoTotaleMacchineManodopera =
    bucket.costoManodopera + bucket.costoMacchine;
}

/**
 * Somma ore/costi per stato, **una volta per terreno** (più righe coltura non duplicano).
 * @param {Array<object>} rows - righe già arricchite (o grezze + mappa)
 * @param {Map<string, object>|null} [classificazioneById]
 */
export function sommaRiconciliazionePerStato(rows, classificazioneById = null) {
  /** @type {Map<string, { stato: string, ore: number, costoManodopera: number, costoMacchine: number }>} */
  const perTerreno = new Map();

  for (const r of rows || []) {
    if (!r || r.nonAttribuito) continue;
    const tid = r.terrenoId != null ? String(r.terrenoId) : '';
    if (!tid) continue;

    let stato = r.statoAnagrafica;
    if (!stato && classificazioneById) {
      const c = classificazioneById instanceof Map
        ? classificazioneById.get(tid)
        : classificazioneById[tid];
      stato = c && c.stato;
    }
    if (!stato) continue;

    let acc = perTerreno.get(tid);
    if (!acc) {
      acc = { stato, ore: 0, costoManodopera: 0, costoMacchine: 0 };
      perTerreno.set(tid, acc);
    }
    acc.ore += Number(r.ore) || 0;
    if (r.costoManodopera != null && !Number.isNaN(Number(r.costoManodopera))) {
      acc.costoManodopera += Number(r.costoManodopera);
    }
    if (r.costoMacchine != null && !Number.isNaN(Number(r.costoMacchine))) {
      acc.costoMacchine += Number(r.costoMacchine);
    }
  }

  const buckets = {
    [STATO_ATTRIBUITO]: emptyBucket(),
    [STATO_MODULO_INATTIVO]: emptyBucket(),
    [STATO_SENZA_ANAGRAFICA]: emptyBucket(),
    [STATO_COLTURA_NON_RICONOSCIUTA]: emptyBucket()
  };
  const totale = emptyBucket();

  for (const acc of perTerreno.values()) {
    const b = buckets[acc.stato] || buckets[STATO_COLTURA_NON_RICONOSCIUTA];
    b.terreni += 1;
    addToBucket(b, acc);
    totale.terreni += 1;
    addToBucket(totale, acc);
  }

  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const finish = (b) => ({
    terreni: b.terreni,
    ore: round2(b.ore),
    costoManodopera: round2(b.costoManodopera),
    costoMacchine: round2(b.costoMacchine),
    costoTotaleMacchineManodopera: round2(b.costoTotaleMacchineManodopera)
  });

  return {
    attribuito: finish(buckets[STATO_ATTRIBUITO]),
    modulo_inattivo: finish(buckets[STATO_MODULO_INATTIVO]),
    senza_anagrafica: finish(buckets[STATO_SENZA_ANAGRAFICA]),
    coltura_non_riconosciuta: finish(buckets[STATO_COLTURA_NON_RICONOSCIUTA]),
    totale: finish(totale)
  };
}

/**
 * Note di riconciliazione per UI / export (senza cambiare layout KPI/grafici).
 * @param {ReturnType<typeof sommaRiconciliazionePerStato>} somma
 * @param {{ hasManodopera?: boolean }} [opts]
 * @returns {string[]}
 */
export function noteRiconciliazioneAnagrafica(somma, opts = {}) {
  if (!somma) return [];
  const notes = [];
  const s = somma.senza_anagrafica || emptyBucket();
  if (s.terreni > 0) {
    notes.push(
      `* = ore su terreno senza anagrafica vigneto/frutteto/campagna `
      + `(${s.terreni} terren${s.terreni === 1 ? 'o' : 'i'}, ${s.ore} h manodopera`
      + (opts.hasManodopera ? `, manodopera ${s.costoManodopera} €` : '')
      + `, macchine ${s.costoMacchine} €). Compaiono in Economici/Statistiche generale, non nelle Statistiche del modulo.`
    );
  }
  const nr = somma.coltura_non_riconosciuta || emptyBucket();
  if (nr.terreni > 0) {
    notes.push(
      `? = coltura senza modulo dedicato o non riconosciuta `
      + `(${nr.terreni} terren${nr.terreni === 1 ? 'o' : 'i'}, ${nr.ore} h manodopera`
      + (opts.hasManodopera ? `, manodopera ${nr.costoManodopera} €` : '')
      + `, macchine ${nr.costoMacchine} €). Distinto da «modulo non attivo»; una sola voce in somma.`
    );
  }
  const a = somma.attribuito || emptyBucket();
  const i = somma.modulo_inattivo || emptyBucket();
  const t = somma.totale || emptyBucket();
  notes.push(
    `Riconciliazione ore manodopera: nelle schede coltura ${a.ore} h`
    + ` + modulo non attivo ${i.ore} h`
    + ` + senza anagrafica ${s.ore} h`
    + ` + (?) ${nr.ore} h`
    + ` = totale Economici ${t.ore} h.`
  );
  notes.push(
    `Riconciliazione costi macchine`
    + (opts.hasManodopera ? '/manodopera' : '')
    + `: schede ${roundEuro(a)}`
    + ` + modulo non attivo ${roundEuro(i)}`
    + ` + senza anagrafica ${roundEuro(s)}`
    + ` + (?) ${roundEuro(nr)}`
    + ` = totale ${roundEuro(t)}.`
  );
  return notes;
}

function roundEuro(b) {
  const mac = b.costoMacchine || 0;
  const mano = b.costoManodopera || 0;
  return `${Math.round((mac + mano) * 100) / 100} €`;
}

/**
 * Etichetta stato per export / colonna «Anagrafica coltura».
 * @param {string|null|undefined} stato
 * @param {string|null|undefined} [etichettaDettaglio] sotto-etichetta del bucket (?)
 */
export function etichettaStatoAnagraficaExport(stato, etichettaDettaglio) {
  if (stato === STATO_ATTRIBUITO) return 'attribuito (i)';
  if (stato === STATO_MODULO_INATTIVO) return 'modulo non attivo (ii)';
  if (stato === STATO_SENZA_ANAGRAFICA) return 'senza anagrafica (iii)';
  if (stato === STATO_COLTURA_NON_RICONOSCIUTA) {
    if (etichettaDettaglio === ETICHETTA_SENZA_MODULO_DEDICATO) {
      return 'coltura senza modulo dedicato (?)';
    }
    return 'coltura non riconosciuta (?)';
  }
  return '';
}

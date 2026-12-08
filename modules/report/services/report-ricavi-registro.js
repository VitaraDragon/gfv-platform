/**
 * Ricavi certi dal registro Vendite ed entrate + quota stimata da acconti/saldi.
 * Funzioni pure (nessuna I/O): riusabili da Frutteto / Vigneto / Terreni / Sintesi.
 *
 * Ricavi certi = solo vendita_prodotto con importo > 0 collegata a un campo.
 * Quota stimata = riparto acconti/saldi sulle consegne (mai sommata ai ricavi).
 *
 * @module modules/report/services/report-ricavi-registro
 */

import {
  quantitaInQ,
  campoKeyFromConsegna
} from '../../../core/services/conferimenti-riparto.js';
import { euro, dataIsoFromAny } from './report-economici-aggregate.js';

/** Nota fissa: ricavi certi collocati nel periodo della raccolta collegata. */
export const NOTA_RICAVI_RACCOLTA =
  'Ricavi certi: le vendite collegate a una raccolta contano nel periodo della data della raccolta; le altre alla data della vendita.';

/**
 * Data usata per collocare un ricavo certo nel periodo Report.
 * Preferisce `dataRicavo` (ISO) se presente; altrimenti data entrata.
 * @param {object|null|undefined} e
 * @returns {string}
 */
export function dataRicavoEntrata(e) {
  const dr = e && e.dataRicavo;
  if (typeof dr === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dr)) {
    return dr.slice(0, 10);
  }
  return dataIsoFromAny(e && e.data);
}

/**
 * Parsing chiave composta raccoltaId: `frutteto:{fid}:{rid}`, `vendemmia:{vid}:{rid}`, …
 * @param {string|null|undefined} raw
 * @returns {{ prefix: string|null, id: string|null, raccoltaId: string|null }}
 */
function parseRaccoltaKey(raw) {
  const s = raw == null ? '' : String(raw).trim();
  if (!s) return { prefix: null, id: null, raccoltaId: null };
  const m = /^(frutteto|vendemmia|seminativo|orticole):([^:]+)(?::(.+))?$/.exec(s);
  if (!m) return { prefix: null, id: null, raccoltaId: null };
  return {
    prefix: m[1],
    id: m[2] || null,
    raccoltaId: m[3] != null && m[3] !== '' ? m[3] : null
  };
}

/**
 * Attribuisce un'entrata a un modulo coltura (frutteto / vigneto / terreno).
 * Mai lancia eccezioni su record incompleti.
 *
 * @param {object|null|undefined} entrata
 * @returns {{ modulo: 'frutteto'|'vigneto'|'terreno'|null, id: string|null, raccoltaId: string|null }}
 */
export function attribuzioneEntrata(entrata) {
  try {
    if (!entrata || typeof entrata !== 'object') {
      return { modulo: null, id: null, raccoltaId: null };
    }
    const parsed = parseRaccoltaKey(entrata.raccoltaId);

    if (entrata.fruttetoId) {
      return {
        modulo: 'frutteto',
        id: String(entrata.fruttetoId),
        raccoltaId: parsed.prefix === 'frutteto' ? parsed.raccoltaId : null
      };
    }
    if (entrata.vignetoId) {
      return {
        modulo: 'vigneto',
        id: String(entrata.vignetoId),
        raccoltaId: parsed.prefix === 'vendemmia' ? parsed.raccoltaId : null
      };
    }
    if (entrata.terrenoId) {
      return {
        modulo: 'terreno',
        id: String(entrata.terrenoId),
        raccoltaId: (parsed.prefix === 'seminativo' || parsed.prefix === 'orticole')
          ? parsed.raccoltaId
          : null
      };
    }

    if (parsed.prefix === 'frutteto' && parsed.id) {
      return { modulo: 'frutteto', id: parsed.id, raccoltaId: parsed.raccoltaId };
    }
    if (parsed.prefix === 'vendemmia' && parsed.id) {
      return { modulo: 'vigneto', id: parsed.id, raccoltaId: parsed.raccoltaId };
    }
    if ((parsed.prefix === 'seminativo' || parsed.prefix === 'orticole') && parsed.id) {
      return { modulo: 'terreno', id: parsed.id, raccoltaId: parsed.raccoltaId };
    }

    return { modulo: null, id: null, raccoltaId: null };
  } catch (_) {
    return { modulo: null, id: null, raccoltaId: null };
  }
}

/**
 * True solo per vendita di prodotto con imponibile > 0.
 * @param {object|null|undefined} entrata
 */
export function isEntrataRicavoColtura(entrata) {
  try {
    if (!entrata || typeof entrata !== 'object') return false;
    if (String(entrata.tipo || '') !== 'vendita_prodotto') return false;
    const importo = Number(entrata.importo);
    return Number.isFinite(importo) && importo > 0;
  } catch (_) {
    return false;
  }
}

function emptyEsclusi() {
  return {
    nAltriTipi: 0,
    nIncassiConferimento: 0,
    nNonAttribuite: 0,
    importoNonAttribuite: 0
  };
}

/**
 * Aggrega ricavi certi (vendite) per id di modulo nel periodo.
 *
 * @param {Array<object>} entrate
 * @param {{ startIso?: string, endIso?: string, modulo: 'frutteto'|'vigneto'|'terreno' }} opts
 * @returns {{
 *   perId: Map<string, { ricavi: number, nEntrate: number, perRaccolta: Map<string, number> }>,
 *   esclusi: { nAltriTipi: number, nIncassiConferimento: number, nNonAttribuite: number, importoNonAttribuite: number }
 * }}
 */
export function aggregaRicaviPerModulo(entrate, opts = {}) {
  /** @type {Map<string, { ricavi: number, nEntrate: number, perRaccolta: Map<string, number> }>} */
  const perId = new Map();
  const esclusi = emptyEsclusi();
  const start = String(opts.startIso || '').slice(0, 10);
  const end = String(opts.endIso || '').slice(0, 10);
  const modulo = opts.modulo;

  try {
    /** @type {Set<string>} */
    const seen = new Set();

    for (const e of entrate || []) {
      if (!e) continue;
      const eid = e.id != null ? String(e.id) : null;
      if (eid) {
        if (seen.has(eid)) continue;
        seen.add(eid);
      }

      const tipo = String(e.tipo || '');
      const importo = Number(e.importo);
      const importoOk = Number.isFinite(importo) && importo > 0;
      const dataIso = tipo === 'vendita_prodotto'
        ? dataRicavoEntrata(e)
        : dataIsoFromAny(e.data);
      const inPeriod = dataIso
        && /^\d{4}-\d{2}-\d{2}$/.test(dataIso)
        && (!start || dataIso >= start)
        && (!end || dataIso <= end);

      if (tipo === 'acconto' || tipo === 'saldo') {
        if (inPeriod && importoOk) esclusi.nIncassiConferimento += 1;
        continue;
      }
      if (tipo !== 'vendita_prodotto') {
        if (inPeriod) esclusi.nAltriTipi += 1;
        continue;
      }
      if (!importoOk) continue;
      if (!dataIso || !/^\d{4}-\d{2}-\d{2}$/.test(dataIso)) {
        // candidato ricavo senza data valida → note solo se sarebbe stato ricavo
        esclusi.nNonAttribuite += 1;
        esclusi.importoNonAttribuite = euro(
          (esclusi.importoNonAttribuite || 0) + importo
        ) || 0;
        continue;
      }
      if ((start && dataIso < start) || (end && dataIso > end)) continue;

      const attr = attribuzioneEntrata(e);
      // Solo senza alcun collegamento → note; altri moduli (vigneto/terreno) ignorati in silenzio
      if (attr.modulo == null) {
        esclusi.nNonAttribuite += 1;
        esclusi.importoNonAttribuite = euro(
          (esclusi.importoNonAttribuite || 0) + importo
        ) || 0;
        continue;
      }
      if (attr.modulo !== modulo || !attr.id) continue;

      let bucket = perId.get(attr.id);
      if (!bucket) {
        bucket = { ricavi: 0, nEntrate: 0, perRaccolta: new Map() };
        perId.set(attr.id, bucket);
      }
      bucket.ricavi += importo;
      bucket.nEntrate += 1;
      if (attr.raccoltaId) {
        const prev = bucket.perRaccolta.get(attr.raccoltaId) || 0;
        bucket.perRaccolta.set(attr.raccoltaId, prev + importo);
      }
    }

    for (const bucket of perId.values()) {
      bucket.ricavi = euro(bucket.ricavi) || 0;
      for (const [rid, v] of bucket.perRaccolta.entries()) {
        bucket.perRaccolta.set(rid, euro(v) || 0);
      }
    }
    esclusi.importoNonAttribuite = euro(esclusi.importoNonAttribuite) || 0;
  } catch (_) {
    /* record incompleti: restituisci quanto aggregato */
  }

  return { perId, esclusi };
}

/**
 * Prefisso campoKey per un modulo.
 * @param {'frutteto'|'vigneto'|'terreno'} modulo
 */
function campoPrefixForModulo(modulo) {
  if (modulo === 'frutteto') return 'frutteto:';
  if (modulo === 'vigneto') return 'vigneto:';
  if (modulo === 'terreno') return 'terreno:';
  return null;
}

function emptyQuotaNotes() {
  return {
    nConferimentiSenzaConsegne: 0,
    importoSenzaConsegne: 0,
    nConsegneNonAttribuite: 0,
    quantitaQNonAttribuite: 0,
    quotaEuroNonAttribuita: 0,
    nConsegneSenzaIncassi: 0
  };
}

/**
 * Quota stimata da acconti/saldi ripartiti sulle consegne del periodo.
 * Output distinto dai ricavi certi — mai fuso.
 *
 * Regola (strada A): per ogni conferimento con ≥1 consegna nel periodo,
 * incassi = acconto+saldo di qualsiasi data; qTot = tutte le consegne del conferimento;
 * quota consegna in periodo = incassi × q / qTot. Arrotonda solo alla fine.
 *
 * @param {Array<object>} consegne
 * @param {Array<object>} entrate
 * @param {{ startIso?: string, endIso?: string, modulo: 'frutteto'|'vigneto'|'terreno' }} opts
 * @returns {{
 *   perId: Map<string, { quotaEuro: number|null, quantitaQ: number, nConsegne: number, senzaIncassi: boolean }>,
 *   note: {
 *     nConferimentiSenzaConsegne: number,
 *     importoSenzaConsegne: number,
 *     nConsegneNonAttribuite: number,
 *     quantitaQNonAttribuite: number,
 *     quotaEuroNonAttribuita: number,
 *     nConsegneSenzaIncassi: number
 *   }
 * }}
 */
export function quotaStimataConferimenti(consegne, entrate, opts = {}) {
  /** @type {Map<string, { quotaEuro: number|null, quantitaQ: number, nConsegne: number, senzaIncassi: boolean, _rawQuota: number }>} */
  const perId = new Map();
  const note = emptyQuotaNotes();
  const start = String(opts.startIso || '').slice(0, 10);
  const end = String(opts.endIso || '').slice(0, 10);
  const modulo = opts.modulo;
  const prefix = campoPrefixForModulo(modulo);

  try {
    /** @type {Map<string, object[]>} */
    const consegneByConf = new Map();
    for (const c of consegne || []) {
      if (!c) continue;
      const cid = c.conferimentoId != null ? String(c.conferimentoId) : '';
      if (!cid) continue;
      let list = consegneByConf.get(cid);
      if (!list) {
        list = [];
        consegneByConf.set(cid, list);
      }
      list.push(c);
    }

    /** @type {Map<string, number>} */
    const incassiByConf = new Map();
    /** @type {Map<string, number>} */
    const incassiInPeriodoByConf = new Map();
    for (const e of entrate || []) {
      if (!e) continue;
      const tipo = String(e.tipo || '');
      if (tipo !== 'acconto' && tipo !== 'saldo') continue;
      const cid = e.conferimentoId != null ? String(e.conferimentoId) : '';
      if (!cid) continue;
      const importo = Number(e.importo);
      if (!Number.isFinite(importo) || importo <= 0) continue;
      incassiByConf.set(cid, (incassiByConf.get(cid) || 0) + importo);
      const dataIso = dataIsoFromAny(e.data);
      if (
        dataIso
        && /^\d{4}-\d{2}-\d{2}$/.test(dataIso)
        && (!start || dataIso >= start)
        && (!end || dataIso <= end)
      ) {
        incassiInPeriodoByConf.set(
          cid,
          (incassiInPeriodoByConf.get(cid) || 0) + importo
        );
      }
    }

    /** Conferimenti con almeno una consegna nel periodo */
    /** @type {Set<string>} */
    const confConConsegnaInPeriodo = new Set();

    for (const [cid, list] of consegneByConf.entries()) {
      let qTot = 0;
      /** @type {Array<{ c: object, q: number, key: string, inPeriod: boolean }>} */
      const rows = [];
      for (const c of list) {
        const q = quantitaInQ(c.quantitaNetta, c.unita);
        if (!(q > 0)) continue;
        const dataIso = dataIsoFromAny(c.data);
        const inPeriod = !!(
          dataIso
          && /^\d{4}-\d{2}-\d{2}$/.test(dataIso)
          && (!start || dataIso >= start)
          && (!end || dataIso <= end)
        );
        const key = campoKeyFromConsegna(c);
        rows.push({ c, q, key, inPeriod });
        qTot += q;
        if (inPeriod) confConConsegnaInPeriodo.add(cid);
      }

      if (!confConConsegnaInPeriodo.has(cid)) continue;

      const incassi = incassiByConf.get(cid) || 0;
      const hasIncassi = incassi > 0;

      for (const row of rows) {
        if (!row.inPeriod) continue;

        if (row.key === 'non_attribuito') {
          note.nConsegneNonAttribuite += 1;
          note.quantitaQNonAttribuite += row.q;
          if (hasIncassi && qTot > 0) {
            note.quotaEuroNonAttribuita += (incassi * row.q) / qTot;
          }
          continue;
        }

        // Consegne di altri moduli: ignorate per questo report (non «non attribuite»)
        if (!prefix || !row.key.startsWith(prefix)) continue;

        const id = row.key.slice(prefix.length);
        if (!id) continue;

        let bucket = perId.get(id);
        if (!bucket) {
          bucket = {
            quotaEuro: null,
            quantitaQ: 0,
            nConsegne: 0,
            senzaIncassi: false,
            _rawQuota: 0
          };
          perId.set(id, bucket);
        }
        bucket.quantitaQ += row.q;
        bucket.nConsegne += 1;

        if (!hasIncassi) {
          bucket.senzaIncassi = true;
          note.nConsegneSenzaIncassi += 1;
        } else if (qTot > 0) {
          bucket._rawQuota += (incassi * row.q) / qTot;
        }
      }
    }

    // Conferimenti con almeno un incasso nel periodo ma senza consegne utili (q>0)
    for (const [cid, importoPeriodo] of incassiInPeriodoByConf.entries()) {
      if (!(importoPeriodo > 0)) continue;
      const list = consegneByConf.get(cid) || [];
      const anyQ = list.some((c) => quantitaInQ(c.quantitaNetta, c.unita) > 0);
      if (anyQ) continue;
      note.nConferimentiSenzaConsegne += 1;
      note.importoSenzaConsegne += Number(incassiByConf.get(cid) || importoPeriodo) || 0;
    }

    for (const bucket of perId.values()) {
      bucket.quantitaQ = Math.round(bucket.quantitaQ * 1000) / 1000;
      if (bucket.senzaIncassi && !(bucket._rawQuota > 0)) {
        bucket.quotaEuro = null;
      } else {
        bucket.quotaEuro = euro(bucket._rawQuota);
      }
      delete bucket._rawQuota;
    }

    note.importoSenzaConsegne = euro(note.importoSenzaConsegne) || 0;
    note.quantitaQNonAttribuite = Math.round(note.quantitaQNonAttribuite * 1000) / 1000;
    note.quotaEuroNonAttribuita = euro(note.quotaEuroNonAttribuita) || 0;
  } catch (_) {
    /* record incompleti */
  }

  return { perId, note };
}

export default {
  attribuzioneEntrata,
  isEntrataRicavoColtura,
  aggregaRicaviPerModulo,
  quotaStimataConferimenti,
  dataRicavoEntrata,
  NOTA_RICAVI_RACCOLTA
};

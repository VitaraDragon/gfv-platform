/**
 * Aggregati puri blocco Manodopera su Statistiche (annata, senza confronto anni).
 * Nessuna I/O / DOM.
 * @module core/js/statistiche-manodopera-blocco
 */

import { dateLikeToLocalCalendarIso } from './date-format-it.js';
import {
  dataInAnnoOPeriodo,
  isPeriodoIso,
  isoInPeriodo,
  mesiDelPeriodo
} from './statistiche-periodo.js';
import {
  isLavoroAziendalePerOreReport,
  isLavoroContoTerziPerOreReport
} from '../../modules/report/services/report-labour-ore-periodo.js';
import {
  aggregaOrePerTipoDisplay,
  aggregaOreReport,
  boundsIsoAnnata,
  getTipoOperaioDisplay,
  isOraRifiutata,
  oraInPeriodoIso
} from './statistiche-ore-report.js';
import {
  isLavoroSquadra,
  isOraDelCaposquadraSuLavoroSquadra,
  testoOreDaValidareAziendali
} from '../services/manodopera-ore-validazione-scope.js';

const MESI_IT_BREVI = [
  'Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu',
  'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'
];

/**
 * Lavoro (o riga) con clienteId valorizzato → conto terzi, fuori dal KPI aziendale.
 * Stessa regola del Report manodopera (`l.clienteId && String(...).trim()`).
 * @param {{ clienteId?: * }|null|undefined} row
 * @returns {boolean}
 */
export function hasClienteId(row) {
  return !!(row && row.clienteId && String(row.clienteId).trim());
}

/**
 * @param {{ stato?: string }|null|undefined} lavoro
 * @returns {boolean}
 */
export function isLavoroAnnullato(lavoro) {
  return String((lavoro && lavoro.stato) || '').toLowerCase() === 'annullato';
}

/**
 * @param {{ stato?: string }|null|undefined} lavoro
 * @returns {boolean}
 */
export function isLavoroAttivoStats(lavoro) {
  const stato = String((lavoro && lavoro.stato) || '').toLowerCase();
  return stato === 'in_corso' || stato === 'assegnato' || stato === 'attivo';
}

/**
 * @param {{ stato?: string }|null|undefined} lavoro
 * @returns {boolean}
 */
export function isLavoroCompletatoStats(lavoro) {
  return String((lavoro && lavoro.stato) || '').toLowerCase() === 'completato';
}

/**
 * @param {{ dataInizio?: *, data?: * }|null|undefined} lavoro
 * @param {number} anno
 * @returns {boolean}
 */
export function lavoroInAnnata(lavoro, anno) {
  return dataInAnnoOPeriodo((lavoro && (lavoro.dataInizio || lavoro.data)) || null, anno);
}

/**
 * Conta lavori nel periodo: annullati esclusi dai totali (conteggio a parte).
 *
 * @param {{ stato?: string, dataInizio?: *, data?: * }[]|null|undefined} lavori
 * @param {number} anno
 * @returns {{
 *   attivi: number,
 *   completati: number,
 *   annullati: number,
 *   considerati: number
 * }}
 */
export function calcolaLavoriAnnata(lavori, anno) {
  let attivi = 0;
  let completati = 0;
  let annullati = 0;
  let considerati = 0;
  const lista = Array.isArray(lavori) ? lavori : [];
  for (const lavoro of lista) {
    if (!lavoro || !lavoroInAnnata(lavoro, anno)) continue;
    if (hasClienteId(lavoro)) continue; // CT: fuori dai conteggi aziendali
    if (isLavoroAnnullato(lavoro)) {
      annullati += 1;
      continue;
    }
    considerati += 1;
    if (isLavoroAttivoStats(lavoro)) attivi += 1;
    else if (isLavoroCompletatoStats(lavoro)) completati += 1;
  }
  return { attivi, completati, annullati, considerati };
}

/**
 * Media ore validate / giorni con ore nel periodo ISO inclusivo.
 *
 * @param {{ stato?: string, oreNette?: number, data?: * }[]|null|undefined} oreRows
 * @param {string} isoFrom
 * @param {string} isoTo
 * @param {string} etichetta
 * @returns {{ oreValidateMese: number, giorniConOre: number, mediaOreGiorno: number, etichettaMese: string }}
 */
function mediaOreValidateInPeriodo(oreRows, isoFrom, isoTo, etichetta) {
  const giorni = new Set();
  let oreValidateMese = 0;
  const lista = Array.isArray(oreRows) ? oreRows : [];
  for (const ora of lista) {
    if (!ora || isOraRifiutata(ora.stato)) continue;
    if (String(ora.stato || '') !== 'validate') continue;
    if (!oraInPeriodoIso(ora.data, isoFrom, isoTo)) continue;
    const oreNette = typeof ora.oreNette === 'number' && Number.isFinite(ora.oreNette) ? ora.oreNette : 0;
    if (oreNette <= 0) continue;
    oreValidateMese += oreNette;
    const giorno = dateLikeToLocalCalendarIso(ora.data);
    if (giorno) giorni.add(giorno);
  }
  const giorniConOre = giorni.size;
  return {
    oreValidateMese,
    giorniConOre,
    mediaOreGiorno: giorniConOre > 0 ? oreValidateMese / giorniConOre : 0,
    etichettaMese: etichetta
  };
}

/**
 * Media ore validate / giorni con ore nel mese civile di `oggi`.
 *
 * @param {{ stato?: string, oreNette?: number, data?: * }[]|null|undefined} oreRows
 * @param {Date} [oggi]
 * @returns {{ oreValidateMese: number, giorniConOre: number, mediaOreGiorno: number, etichettaMese: string }}
 */
export function calcolaMediaOreGiornoMeseCorrente(oreRows, oggi = new Date()) {
  const y = oggi.getFullYear();
  const m = oggi.getMonth();
  const isoFrom = `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const lastDay = new Date(y, m + 1, 0).getDate();
  const isoTo = `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return mediaOreValidateInPeriodo(
    oreRows,
    isoFrom,
    isoTo,
    `${MESI_IT_BREVI[m]} ${y}`
  );
}

/**
 * Media ore/giorno allineata all'annata scelta:
 * - se `anno` è l'anno di `oggi` → mese civile corrente;
 * - altrimenti → media sull'intera annata (etichetta «annata YYYY»).
 *
 * @param {{ stato?: string, oreNette?: number, data?: * }[]|null|undefined} oreRows
 * @param {number} anno
 * @param {Date} [oggi]
 * @returns {{ oreValidateMese: number, giorniConOre: number, mediaOreGiorno: number, etichettaMese: string }}
 */
export function calcolaMediaOreGiornoPerAnnata(oreRows, anno, oggi = new Date()) {
  const y = Number(anno);
  if (!Number.isFinite(y)) {
    return calcolaMediaOreGiornoMeseCorrente(oreRows, oggi);
  }
  if (y === oggi.getFullYear()) {
    return calcolaMediaOreGiornoMeseCorrente(oreRows, oggi);
  }
  const { isoFrom, isoTo } = boundsIsoAnnata(y);
  return mediaOreValidateInPeriodo(oreRows, isoFrom, isoTo, `annata ${y}`);
}

/**
 * Media ore/giorno sul periodo:
 * oggi dentro → mese civile in corso ∩ periodo (etichetta «Mon AAAA»);
 * oggi fuori → intero periodo, etichetta = label.
 *
 * @param {{ stato?: string, oreNette?: number, data?: * }[]|null|undefined} oreRows
 * @param {{ isoFrom: string, isoTo: string, label?: string }} periodo
 * @param {Date} [oggi]
 */
function calcolaMediaOreGiornoPerPeriodo(oreRows, periodo, oggi = new Date()) {
  const todayIso = dateLikeToLocalCalendarIso(oggi);
  if (todayIso && isoInPeriodo(todayIso, periodo)) {
    const y = oggi.getFullYear();
    const m = oggi.getMonth();
    const monthFrom = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    const lastDay = new Date(y, m + 1, 0).getDate();
    const monthTo = `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    const isoFrom = monthFrom > periodo.isoFrom ? monthFrom : periodo.isoFrom;
    const isoTo = monthTo < periodo.isoTo ? monthTo : periodo.isoTo;
    return mediaOreValidateInPeriodo(oreRows, isoFrom, isoTo, `${MESI_IT_BREVI[m]} ${y}`);
  }
  return mediaOreValidateInPeriodo(
    oreRows,
    periodo.isoFrom,
    periodo.isoTo,
    periodo.label || ''
  );
}

/**
 * Serie ore validate: un bucket per mese toccato dal periodo.
 *
 * @param {{ stato?: string, oreNette?: number, data?: * }[]|null|undefined} oreRows
 * @param {{ isoFrom: string, isoTo: string }} periodo
 */
function aggregaOreValidateNeiMesi(oreRows, periodo) {
  const buckets = mesiDelPeriodo(periodo);
  const byKey = new Map(buckets.map((b) => [b.chiave, b]));
  const lista = Array.isArray(oreRows) ? oreRows : [];
  for (const ora of lista) {
    if (!ora || isOraRifiutata(ora.stato)) continue;
    if (String(ora.stato || '') !== 'validate') continue;
    const iso = dateLikeToLocalCalendarIso(ora.data);
    if (!iso || !isoInPeriodo(iso, periodo)) continue;
    const bucket = byKey.get(iso.slice(0, 7));
    if (!bucket) continue;
    const oreNette = typeof ora.oreNette === 'number' && Number.isFinite(ora.oreNette) ? ora.oreNette : 0;
    bucket.ore += oreNette;
  }
  return buckets;
}

/**
 * Serie mensile ore validate per l'anno solare (12 bucket). API storica.
 *
 * @param {{ stato?: string, oreNette?: number, data?: * }[]|null|undefined} oreRows
 * @param {number} anno
 * @returns {{ mese: number, label: string, ore: number }[]}
 */
export function aggregaOreValidatePerMeseAnnata(oreRows, anno) {
  const { isoFrom, isoTo } = boundsIsoAnnata(anno);
  const buckets = Array.from({ length: 12 }, (_, i) => ({
    mese: i + 1,
    label: MESI_IT_BREVI[i],
    ore: 0
  }));
  const lista = Array.isArray(oreRows) ? oreRows : [];
  for (const ora of lista) {
    if (!ora || isOraRifiutata(ora.stato)) continue;
    if (String(ora.stato || '') !== 'validate') continue;
    if (!oraInPeriodoIso(ora.data, isoFrom, isoTo)) continue;
    const iso = dateLikeToLocalCalendarIso(ora.data);
    if (!iso || iso.length < 7) continue;
    const monthIdx = Number(iso.slice(5, 7)) - 1;
    if (monthIdx < 0 || monthIdx > 11) continue;
    const oreNette = typeof ora.oreNette === 'number' && Number.isFinite(ora.oreNette) ? ora.oreNette : 0;
    buckets[monthIdx].ore += oreNette;
  }
  return buckets;
}

/**
 * KPI + liste del blocco Manodopera per un'annata.
 *
 * Criteri ore: validate = `stato === 'validate'` (come Report);
 * da validare = `da_validare` escludendo lavori in sola lettura (operativo).
 *
 * @param {{
 *   oreRows?: Array<{
 *     stato?: string,
 *     oreNette?: number,
 *     data?: *,
 *     operaioId?: string,
 *     lavoroId?: string
 *   }>,
 *   lavori?: Array<{
 *     id?: string,
 *     stato?: string,
 *     dataInizio?: *,
 *     data?: *,
 *     terrenoId?: string,
 *     clienteId?: *
 *   }>,
 *   terreniById?: Map<string, object>|Record<string, object>|null,
 *   usersById?: Map<string, object>|Record<string, object>|null,
 *   anno: number,
 *   oggi?: Date,
 *   isLavoroSolaLettura?: (lavoro: object, terreno: object|null) => boolean,
 *   topN?: number
 * }} input
 */
export function calcolaBloccoManodoperaAnnata(input) {
  const periodo = isPeriodoIso(input && input.periodo) ? input.periodo : null;
  const annoNum = Number(input && input.anno);
  const anno = periodo || annoNum;
  const oggi = (input && input.oggi instanceof Date) ? input.oggi : new Date();
  const topN = (input && Number(input.topN) > 0) ? Number(input.topN) : 5;
  const oreRows = (input && Array.isArray(input.oreRows)) ? input.oreRows : [];
  const lavori = (input && Array.isArray(input.lavori)) ? input.lavori : [];
  const isSolaLettura = typeof (input && input.isLavoroSolaLettura) === 'function'
    ? input.isLavoroSolaLettura
    : () => false;

  const lavoriById = new Map();
  for (const lav of lavori) {
    if (lav && lav.id) lavoriById.set(String(lav.id), lav);
  }

  const terrenoById = input.terreniById instanceof Map
    ? input.terreniById
    : new Map(Object.entries((input && input.terreniById) || {}));
  const terreniTuttiById = input.terreniTuttiById instanceof Map
    ? input.terreniTuttiById
    : terrenoById;
  const mostraOreContoTerzi = !!input.mostraOreContoTerzi;
  /** @type {Map<string, number>} */
  const oreCtPerOperaio = new Map();

  const resolveTerreno = (terrenoId) => {
    if (!terrenoId) return null;
    return terrenoById.get(String(terrenoId)) || null;
  };

  const resolveUser = (userId) => {
    if (!userId || !input.usersById) return null;
    if (input.usersById instanceof Map) return input.usersById.get(String(userId)) || null;
    return input.usersById[String(userId)] || null;
  };

  const { isoFrom, isoTo } = periodo
    ? { isoFrom: periodo.isoFrom, isoTo: periodo.isoTo }
    : boundsIsoAnnata(annoNum);
  let oreDaValidare = 0;
  let oreInAttesaCapisquadra = 0;
  /** Validate + da_validare operative (no sola lettura, no CT) → stesso perimetro KPI/tipo/top */
  const oreAnnoPerOperai = [];
  /** Solo validate aziendali → media mese e serie mensile allineate al KPI */
  const oreValidateAziendali = [];

  for (const ora of oreRows) {
    if (!ora || isOraRifiutata(ora.stato)) continue;
    if (!oraInPeriodoIso(ora.data, isoFrom, isoTo)) continue;
    const lav = ora.lavoroId ? lavoriById.get(String(ora.lavoroId)) : null;
    // Stesso perimetro Report: CT / senza terreno aziendale / annullato fuori.
    // Senza lavoroId (riga orfana) resta inclusa — come prima sui test media/KPI.
    if (ora.lavoroId && !isLavoroAziendalePerOreReport(lav, terrenoById)) {
      if (mostraOreContoTerzi && String(ora.stato || '') === 'validate'
        && isLavoroContoTerziPerOreReport(lav, terreniTuttiById)) {
        const oid = ora.operaioId ? String(ora.operaioId) : '';
        const oreNetteCt = typeof ora.oreNette === 'number' && Number.isFinite(ora.oreNette) ? ora.oreNette : 0;
        if (oid && oreNetteCt > 0) {
          oreCtPerOperaio.set(oid, (oreCtPerOperaio.get(oid) || 0) + oreNetteCt);
        }
      }
      continue;
    }
    const stato = String(ora.stato || '');
    if (stato === 'validate') {
      oreAnnoPerOperai.push(ora);
      oreValidateAziendali.push(ora);
      continue;
    }
    if (stato === 'da_validare') {
      const terreno = lav ? resolveTerreno(lav.terrenoId) : null;
      if (lav && isSolaLettura(lav, terreno)) continue;
      const oreNette = typeof ora.oreNette === 'number' && Number.isFinite(ora.oreNette) ? ora.oreNette : 0;
      oreDaValidare += oreNette;
      if (lav && isLavoroSquadra(lav) && !isOraDelCaposquadraSuLavoroSquadra(ora, lav)) {
        oreInAttesaCapisquadra += oreNette;
      }
      oreAnnoPerOperai.push(ora);
    }
  }

  const aggregato = aggregaOreReport(oreAnnoPerOperai);
  const oreValidateAnno = aggregato.oreValidateTotali;

  const operaiLista = Object.values(aggregato.orePerOperaio).map((base) => {
    const user = resolveUser(base.operaioId) || {};
    return {
      operaioId: base.operaioId,
      nome: user.nome || '',
      cognome: user.cognome || '',
      tipoOperaio: user.tipoOperaio || '',
      ruoli: Array.isArray(user.ruoli) ? user.ruoli : [],
      oreTotali: base.oreTotali,
      oreValidate: base.oreValidate,
      oreDaValidare: base.oreDaValidare,
      giorniLavorati: base.giorniLavorati.size
    };
  });
  if (mostraOreContoTerzi) {
    for (const [oid] of oreCtPerOperaio) {
      if (operaiLista.some((o) => String(o.operaioId) === String(oid))) continue;
      const user = resolveUser(oid) || {};
      operaiLista.push({
        operaioId: oid,
        nome: user.nome || '',
        cognome: user.cognome || '',
        tipoOperaio: user.tipoOperaio || '',
        ruoli: Array.isArray(user.ruoli) ? user.ruoli : [],
        oreTotali: 0,
        oreValidate: 0,
        oreDaValidare: 0,
        giorniLavorati: 0
      });
    }
  }

  const topOperai = [...operaiLista]
    .sort((a, b) => {
      const oreA = mostraOreContoTerzi
        ? (Number(a.oreValidate) || 0) + (oreCtPerOperaio.get(String(a.operaioId)) || 0)
        : (Number(a.oreValidate) || 0);
      const oreB = mostraOreContoTerzi
        ? (Number(b.oreValidate) || 0) + (oreCtPerOperaio.get(String(b.operaioId)) || 0)
        : (Number(b.oreValidate) || 0);
      return oreB - oreA;
    })
    .slice(0, topN)
    .map((o) => {
      const oreAz = Number(o.oreValidate) || 0;
      const oreCt = mostraOreContoTerzi ? (oreCtPerOperaio.get(String(o.operaioId)) || 0) : 0;
      return {
        operaioId: o.operaioId,
        nomeCompleto: `${o.nome || ''} ${o.cognome || ''}`.trim() || 'N/A',
        tipoDisplay: getTipoOperaioDisplay(o),
        oreTotali: mostraOreContoTerzi ? oreAz + oreCt : o.oreValidate,
        oreValidate: o.oreValidate,
        oreDaValidare: o.oreDaValidare,
        oreAziendali: mostraOreContoTerzi ? oreAz : undefined,
        oreContoTerzi: mostraOreContoTerzi ? oreCt : undefined,
        mostraOreContoTerzi
      };
    });

  const orePerTipo = aggregaOrePerTipoDisplay(operaiLista, 'oreValidate').map((voce) => {
    const daValidare = operaiLista
      .filter((o) => getTipoOperaioDisplay(o) === voce.tipo)
      .reduce((acc, o) => acc + (Number(o.oreDaValidare) || 0), 0);
    return daValidare > 0 ? Object.assign({}, voce, { oreDaValidare: daValidare }) : voce;
  });
  const lavoriStats = calcolaLavoriAnnata(lavori, anno);
  const mediaMese = periodo
    ? calcolaMediaOreGiornoPerPeriodo(oreValidateAziendali, periodo, oggi)
    : calcolaMediaOreGiornoPerAnnata(oreValidateAziendali, annoNum, oggi);
  const orePerMese = (isoFrom && isoTo)
    ? aggregaOreValidateNeiMesi(oreValidateAziendali, { isoFrom, isoTo })
    : aggregaOreValidatePerMeseAnnata(oreValidateAziendali, annoNum);

  return {
    anno: periodo ? null : annoNum,
    periodo: periodo || null,
    oreValidateAnno,
    oreDaValidare,
    oreInAttesaCapisquadra,
    testoOreDaValidare: testoOreDaValidareAziendali({
      oreTotaliAziendali: oreDaValidare,
      oreInAttesaCapisquadra,
      oreCodaManager: Math.max(0, oreDaValidare - oreInAttesaCapisquadra)
    }),
    lavoriAttiviAnno: lavoriStats.attivi,
    lavoriCompletatiAnno: lavoriStats.completati,
    lavoriAnnullatiAnno: lavoriStats.annullati,
    mediaOreGiornoMeseCorrente: mediaMese.mediaOreGiorno,
    mediaOreGiornoEtichetta: mediaMese.etichettaMese,
    oreValidateMeseCorrente: mediaMese.oreValidateMese,
    orePerMese,
    topOperai,
    orePerTipo,
    mostraOreContoTerzi,
    oreContoTerziAnno: mostraOreContoTerzi
      ? [...oreCtPerOperaio.values()].reduce((s, n) => s + n, 0)
      : 0
  };
}

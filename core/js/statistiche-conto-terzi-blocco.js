/**
 * Aggregati puri blocco Conto terzi su Statistiche (annata, senza €/margine).
 * Nessuna I/O / DOM.
 * @module core/js/statistiche-conto-terzi-blocco
 */

import { dataInAnnoOPeriodo, isPeriodoIso } from './statistiche-periodo.js';
import { resolveEttariDistintiTerreni } from '../../shared/js/ettari-distinti-terreni.js';
import { clienteIdEffettivo } from '../../shared/js/lavoro-conto-terzi.js';

export { resolveEttariDistintiTerreni } from '../../shared/js/ettari-distinti-terreni.js';

/**
 * @param {{ stato?: string }|null|undefined} lavoro
 * @returns {boolean}
 */
export function isLavoroCtAnnullato(lavoro) {
  return String((lavoro && lavoro.stato) || '').toLowerCase() === 'annullato';
}

/**
 * @param {{ clienteId?: * }|null|undefined} row
 * @returns {boolean}
 */
export function hasClienteId(row) {
  return !!(row && row.clienteId && String(row.clienteId).trim());
}

/**
 * @param {{ dataInizio?: *, data?: * }|null|undefined} row
 * @param {number} anno
 * @returns {boolean}
 */
export function rowInAnnata(row, anno) {
  return dataInAnnoOPeriodo((row && (row.dataInizio || row.data)) || null, anno);
}

/**
 * Superficie di un singolo lavoro (lavorata se > 0, altrimenti terreno).
 * Usata solo come fallback quando non c’è terrenoId da deduplicare.
 *
 * @param {{ superficieTotaleLavorata?: * }|null|undefined} lavoro
 * @param {{ superficie?: * }|null|undefined} terreno
 * @returns {number}
 */
export function resolveEttariCtStats(lavoro, terreno = null) {
  const fromLav = lavoro && lavoro.superficieTotaleLavorata != null
    ? Number(lavoro.superficieTotaleLavorata)
    : null;
  if (fromLav != null && Number.isFinite(fromLav) && fromLav > 0) return fromLav;
  const fromTerr = terreno && terreno.superficie != null
    ? Number(terreno.superficie)
    : null;
  if (fromTerr != null && Number.isFinite(fromTerr) && fromTerr > 0) return fromTerr;
  return 0;
}

/**
 * Nome display cliente.
 * @param {object|null|undefined} cliente
 * @param {string|null|undefined} clienteId
 * @returns {string}
 */
export function nomeClienteDisplay(cliente, clienteId) {
  if (cliente) {
    return String(cliente.ragioneSociale || cliente.nome || clienteId || '—');
  }
  return String(clienteId || '—');
}

/**
 * Top N + «Altri» per conteggio (riparto lavori / movimenti).
 *
 * @param {{ id?: string, nome: string, valore: number }[]} items
 * @param {number} [topN=7]
 * @returns {{ id?: string, nome: string, valore: number }[]}
 */
export function topNConAltri(items, topN = 7) {
  const sorted = [...(items || [])]
    .filter((x) => x && Number(x.valore) > 0)
    .sort((a, b) => Number(b.valore) - Number(a.valore));
  const n = Math.max(0, Number(topN) || 0);
  const top = sorted.slice(0, n);
  const rest = sorted.slice(n);
  const out = top.map((x) => ({
    id: x.id,
    nome: x.nome,
    valore: Number(x.valore) || 0
  }));
  if (rest.length) {
    const somma = rest.reduce((acc, x) => acc + (Number(x.valore) || 0), 0);
    out.push({ id: '__altri__', nome: 'Altri', valore: somma });
  }
  return out;
}

/**
 * Attività Diario CT senza lavoroId → conta come lavoro sintetico (come Report),
 * ma non entra negli ettari distinti.
 * @param {{ clienteId?: *, lavoroId?: *, data?: * }|null|undefined} att
 * @param {number} anno
 * @returns {boolean}
 */
export function isAttivitaCtSenzaLavoroInAnnata(att, anno) {
  if (!att || !hasClienteId(att)) return false;
  if (att.lavoroId && String(att.lavoroId).trim()) return false;
  return rowInAnnata(att, anno);
}

/**
 * KPI + riparto lavori per cliente (annata civile).
 *
 * Ettari = superficie distinta dei terreni dei documenti `lavori` (non delle
 * attività Diario, per non raddoppiare).
 * nLavori = lavori CT + attività Diario CT senza `lavoroId` (allineato Report).
 * Ore: non incluse (fonte ore validate lavori CT richiede oreOperai N+1).
 *
 * @param {{
 *   lavori?: Array<object>,
 *   attivita?: Array<object>,
 *   clientiById?: Map<string, object>|Record<string, object>|null,
 *   terreniById?: Map<string, object>|Record<string, object>|null,
 *   anno: number,
 *   topN?: number
 * }} input
 */
export function calcolaBloccoContoTerziAnnata(input) {
  const periodo = isPeriodoIso(input && input.periodo) ? input.periodo : null;
  const annoNum = Number(input && input.anno);
  const anno = periodo || annoNum;
  const topN = (input && Number(input.topN) > 0) ? Number(input.topN) : 7;
  const lavori = (input && Array.isArray(input.lavori)) ? input.lavori : [];
  const attivita = (input && Array.isArray(input.attivita)) ? input.attivita : [];

  const resolveCliente = (id) => {
    if (!id || !input.clientiById) return null;
    if (input.clientiById instanceof Map) return input.clientiById.get(String(id)) || null;
    return input.clientiById[String(id)] || null;
  };

  /** @type {Map<string, { clienteId: string, clienteNome: string, nLavori: number }>} */
  const byCliente = new Map();

  const bumpCliente = (cid) => {
    const id = String(cid);
    let row = byCliente.get(id);
    if (!row) {
      const cliente = resolveCliente(id);
      row = {
        clienteId: id,
        clienteNome: nomeClienteDisplay(cliente, id),
        nLavori: 0
      };
      byCliente.set(id, row);
    }
    row.nLavori += 1;
  };

  /** @type {object[]} */
  const lavoriAnnata = [];
  let nLavori = 0;

  for (const lav of lavori) {
    const clienteId = clienteIdEffettivo(lav, input && input.terreniById);
    if (!lav || !clienteId || !rowInAnnata(lav, anno)) continue;
    if (isLavoroCtAnnullato(lav)) continue;
    nLavori += 1;
    lavoriAnnata.push(lav);
    bumpCliente(clienteId);
  }

  // Diario CT senza lavoroId: solo conteggio / riparto, non ettari
  for (const att of attivita) {
    if (!isAttivitaCtSenzaLavoroInAnnata(att, anno)) continue;
    nLavori += 1;
    bumpCliente(att.clienteId);
  }

  const ettariTot = resolveEttariDistintiTerreni(lavoriAnnata, input && input.terreniById);

  const clientiAttivi = [...byCliente.values()].filter((r) => r.nLavori > 0).length;
  const lavoriPerCliente = topNConAltri(
    [...byCliente.values()]
      .filter((r) => r.nLavori > 0)
      .map((r) => ({
        id: r.clienteId,
        nome: r.clienteNome,
        valore: r.nLavori
      })),
    topN
  );

  return {
    anno: periodo ? null : annoNum,
    periodo: periodo || null,
    nLavori,
    clientiAttivi,
    ettari: ettariTot,
    ettariLabel: 'Superficie servita',
    lavoriPerCliente
  };
}

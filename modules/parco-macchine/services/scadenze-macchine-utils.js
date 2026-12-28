/**
 * Scadenze del parco macchine: stessa lista per Panoramica ed Elenco.
 * @module modules/parco-macchine/services/scadenze-macchine-utils
 */

import { fraseConteggio } from '../../../shared/js/plurale-it.js';

const TIPI_FLOTTA = ['automezzo', 'veicolo', 'furgone'];

export function isTipoFlottaScadenza(tipo) {
  return TIPI_FLOTTA.includes(String(tipo || '').toLowerCase());
}

export function toDateScadenza(val) {
  if (!val) return null;
  if (typeof val.toDate === 'function') return val.toDate();
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * @param {'data'|'ore'|'km'} tipo
 * @param {*} dataScadenza
 * @param {*} attuale
 * @param {*} soglia
 * @param {Date} [oggi]
 */
export function calcolaStatoScadenzaMacchina(tipo, dataScadenza, attuale, soglia, oggi = new Date()) {
  const giorno = new Date(oggi);
  giorno.setHours(0, 0, 0, 0);

  if (tipo === 'data') {
    const scadenza = toDateScadenza(dataScadenza);
    if (!scadenza) return { dot: 'green', rowScaduto: false, statoTesto: '—' };
    const s = new Date(scadenza);
    s.setHours(0, 0, 0, 0);
    const giorni = Math.ceil((s - giorno) / (1000 * 60 * 60 * 24));
    if (giorni < 0) return { dot: 'black', rowScaduto: true, statoTesto: 'Scaduto' };
    if (giorni <= 7) return { dot: 'red', rowScaduto: false, statoTesto: 'Entro 7 gg' };
    if (giorni <= 30) return { dot: 'yellow', rowScaduto: false, statoTesto: 'Entro 30 gg' };
    return { dot: 'green', rowScaduto: false, statoTesto: 'Ok' };
  }

  if (tipo === 'ore') {
    const ore = attuale != null ? parseFloat(attuale) : 0;
    const limite = soglia != null ? parseFloat(soglia) : null;
    if (limite == null) return { dot: 'green', rowScaduto: false, statoTesto: '—' };
    const oreRimanenti = limite - ore;
    if (oreRimanenti <= 0) return { dot: 'black', rowScaduto: true, statoTesto: 'Superato' };
    if (oreRimanenti < 15) return { dot: 'red', rowScaduto: false, statoTesto: '< 15 ore' };
    if (oreRimanenti < 50) return { dot: 'yellow', rowScaduto: false, statoTesto: '< 50 ore' };
    return { dot: 'green', rowScaduto: false, statoTesto: 'Ok' };
  }

  if (tipo === 'km') {
    const km = attuale != null ? parseFloat(attuale) : 0;
    const limite = soglia != null ? parseFloat(soglia) : null;
    if (limite == null) return { dot: 'green', rowScaduto: false, statoTesto: '—' };
    const kmRimanenti = limite - km;
    if (kmRimanenti <= 0) return { dot: 'black', rowScaduto: true, statoTesto: 'Superato' };
    if (kmRimanenti < 500) return { dot: 'red', rowScaduto: false, statoTesto: '< 500 km' };
    if (kmRimanenti < 2000) return { dot: 'yellow', rowScaduto: false, statoTesto: '< 2.000 km' };
    return { dot: 'green', rowScaduto: false, statoTesto: 'Ok' };
  }
  return { dot: 'green', rowScaduto: false, statoTesto: '—' };
}

/**
 * Elenco completo: manutenzione data/ore/km, revisione, assicurazione.
 * @param {Array<object>|null|undefined} macchine
 * @param {Date} [oggi]
 * @returns {Array<object>}
 */
export function buildScadenze(macchine, oggi = new Date()) {
  const out = [];
  const list = Array.isArray(macchine) ? macchine : [];
  for (const m of list) {
    if (!m) continue;
    const nome = m.nome || m.id || '—';
    const id = m.id;
    const tipoMacchina = (m.tipoMacchina || m.tipo || '').toLowerCase();
    const flotta = isTipoFlottaScadenza(tipoMacchina);
    if (m.prossimaManutenzione != null) {
      const stato = calcolaStatoScadenzaMacchina('data', m.prossimaManutenzione, null, null, oggi);
      out.push({
        macchinaId: id,
        mezzo: nome,
        tipoScadenza: 'Manutenzione',
        valoreLimite: toDateScadenza(m.prossimaManutenzione),
        tipoValore: 'data',
        campo: 'prossimaManutenzione',
        dot: stato.dot,
        rowScaduto: stato.rowScaduto,
        statoTesto: stato.statoTesto
      });
    }
    if (flotta && m.kmProssimaManutenzione != null) {
      const kmAttuali = m.kmAttuali != null ? m.kmAttuali : m.kmIniziali;
      const stato = calcolaStatoScadenzaMacchina('km', null, kmAttuali, m.kmProssimaManutenzione, oggi);
      out.push({
        macchinaId: id,
        mezzo: nome,
        tipoScadenza: 'Tagliando (km)',
        valoreLimite: m.kmProssimaManutenzione,
        tipoValore: 'km',
        campo: 'kmProssimaManutenzione',
        contatoreAttuale: kmAttuali,
        dot: stato.dot,
        rowScaduto: stato.rowScaduto,
        statoTesto: stato.statoTesto
      });
    } else if (!flotta && Number.isFinite(Number(m.oreProssimaManutenzione))) {
      const stato = calcolaStatoScadenzaMacchina('ore', null, m.oreAttuali, m.oreProssimaManutenzione, oggi);
      out.push({
        macchinaId: id,
        mezzo: nome,
        tipoScadenza: 'Manutenzione (ore)',
        valoreLimite: m.oreProssimaManutenzione,
        tipoValore: 'ore',
        campo: 'oreProssimaManutenzione',
        contatoreAttuale: m.oreAttuali,
        dot: stato.dot,
        rowScaduto: stato.rowScaduto,
        statoTesto: stato.statoTesto
      });
    }
    if (m.prossimaRevisione != null) {
      const stato = calcolaStatoScadenzaMacchina('data', m.prossimaRevisione, null, null, oggi);
      out.push({
        macchinaId: id,
        mezzo: nome,
        tipoScadenza: 'Revisione',
        valoreLimite: toDateScadenza(m.prossimaRevisione),
        tipoValore: 'data',
        campo: 'prossimaRevisione',
        dot: stato.dot,
        rowScaduto: stato.rowScaduto,
        statoTesto: stato.statoTesto
      });
    }
    if (m.prossimaAssicurazione != null) {
      const stato = calcolaStatoScadenzaMacchina('data', m.prossimaAssicurazione, null, null, oggi);
      out.push({
        macchinaId: id,
        mezzo: nome,
        tipoScadenza: 'Assicurazione',
        valoreLimite: toDateScadenza(m.prossimaAssicurazione),
        tipoValore: 'data',
        campo: 'prossimaAssicurazione',
        dot: stato.dot,
        rowScaduto: stato.rowScaduto,
        statoTesto: stato.statoTesto
      });
    }
  }
  return out;
}

function scadenzaEntro30Giorni(s) {
  if (!s) return false;
  if (s.tipoValore === 'data') {
    return s.rowScaduto || s.dot === 'red' || s.dot === 'yellow' || s.dot === 'black';
  }
  return s.rowScaduto || s.dot === 'red' || s.dot === 'yellow' || s.dot === 'black';
}

/**
 * Scadenze da mostrare in Panoramica: entro 30 giorni, oppure ore/km già in soglia.
 * @param {Array<object>|null|undefined} macchine
 * @param {Date} [oggi]
 */
export function scadenzeEntro30Giorni(macchine, oggi = new Date()) {
  return buildScadenze(macchine, oggi).filter(scadenzaEntro30Giorni);
}

export function testoConteggioScadenzeEntro30(count) {
  const n = Number(count) || 0;
  if (n <= 0) return 'Nessuna scadenza nei prossimi 30 giorni';
  return fraseConteggio(n, 'scadenza entro 30 giorni', 'scadenze entro 30 giorni');
}

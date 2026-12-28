/**
 * Valori effettivi di una riga di registro (concimazioni / trattamenti)
 * quando la scheda manca o è incompleta: prodotti, ettari, costo e azione in lista.
 * Stesso calcolo per seminativo, orticole, vigneto, frutteto e per il quaderno.
 *
 * @module shared/js/riga-registro-da-lavoro
 */

import {
  applicaCostiDaAnagrafica,
  arrotonda,
  numeroFinito,
  righeTrattamentoDaMiscela
} from './registro-trattamenti.js';

function testo(value) {
  return String(value == null ? '' : value).trim();
}

function prodottiDaRecord(record) {
  if (record && Array.isArray(record.prodotti)) {
    const righe = record.prodotti.filter(Boolean);
    if (righe.length) return righe;
  }
  if (record && testo(record.prodotto)) return [{ prodotto: testo(record.prodotto) }];
  return [];
}

/**
 * Indice lavoroId → uscite di magazzino.
 * @param {object[]} movimenti
 * @returns {Map<string, object[]>}
 */
export function indiceMovimentiUscitaPerLavoro(movimenti) {
  const map = new Map();
  (movimenti || []).forEach((m) => {
    if (!m || !m.lavoroId) return;
    const tipo = String(m.tipo || '').toLowerCase();
    if (tipo && tipo !== 'uscita' && tipo !== 'scarico') return;
    const id = String(m.lavoroId);
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(m);
  });
  return map;
}

function prodottiDaMovimenti(lavoroId, movimentiByLavoroId, movimentiLavoro) {
  const lista = Array.isArray(movimentiLavoro) && movimentiLavoro.length
    ? movimentiLavoro
    : (lavoroId && movimentiByLavoroId ? (movimentiByLavoroId.get(String(lavoroId)) || []) : []);
  return lista.map((m) => ({
    prodottoId: m.prodottoId || null,
    prodotto: testo(m.prodotto || m.nomeProdotto || m.nome),
    quantita: numeroFinito(m.quantita),
    unita: testo(m.unita || m.unitaMisura) || null,
    tipoConcime: m.tipoConcime || null,
    titoloN: m.titoloN != null ? m.titoloN : null,
    prezzoUnitario: numeroFinito(m.prezzoUnitario),
    costo: numeroFinito(m.costo != null ? m.costo : m.valore)
  })).filter((p) => p.prodottoId || p.prodotto || p.quantita != null);
}

/**
 * Prodotti della riga: scheda, miscela del lavoro, poi uscite di magazzino.
 * @param {object|null} record
 * @param {object|null} entity
 * @param {number|null} superficieHa
 * @param {Map<string, object[]>} [movimentiByLavoroId]
 * @param {object[]} [movimentiLavoro]
 * @returns {object[]}
 */
export function prodottiRigaRegistro(record, entity, superficieHa, movimentiByLavoroId, movimentiLavoro) {
  const daRecord = prodottiDaRecord(record);
  if (daRecord.length) return daRecord;
  const miscela = (entity && entity.miscelaPrevista) || (record && record.miscelaPrevista) || null;
  if (miscela) {
    const daMiscela = righeTrattamentoDaMiscela(miscela, superficieHa);
    if (daMiscela.prodotti.length) return daMiscela.prodotti;
  }
  const lavoroId = (record && record.lavoroId) || (entity && (entity.lavoroId || entity.id));
  return prodottiDaMovimenti(lavoroId, movimentiByLavoroId, movimentiLavoro);
}

/**
 * Ettari: scheda, ripresa, lavorati, riga, anagrafe terreno.
 * @param {object|null} record
 * @param {object|null} row
 * @param {object|null} [terreno]
 * @returns {number|null}
 */
export function superficieRigaRegistro(record, row, terreno) {
  const dalRecord = numeroFinito(record && record.superficieTrattata);
  if (dalRecord != null) return dalRecord;
  const ripresa = numeroFinito(row && row.superficieRipresaHa);
  if (ripresa != null && ripresa > 0) return ripresa;
  const totale = numeroFinito(row && row.superficieTotaleLavorata);
  if (totale != null && totale > 0) return totale;
  const lavorata = numeroFinito(row && row.superficieLavorata);
  if (lavorata != null && lavorata > 0) return lavorata;
  const campagna = numeroFinito(row && row.superficieEttari);
  if (campagna != null && campagna > 0) return campagna;
  const anagrafe = numeroFinito(terreno && terreno.superficie);
  return anagrafe != null && anagrafe > 0 ? anagrafe : null;
}

function costoDaMovimenti(movimenti) {
  const lista = Array.isArray(movimenti) ? movimenti : [];
  if (!lista.length) return null;
  let somma = 0;
  let almenoUno = false;
  lista.forEach((m) => {
    const prezzo = numeroFinito(m && m.prezzoUnitario);
    const q = numeroFinito(m && m.quantita);
    const costo = numeroFinito(m && (m.costo != null ? m.costo : m.valore));
    if (costo != null) {
      somma += costo;
      almenoUno = true;
      return;
    }
    if (prezzo != null && q != null) {
      somma += prezzo * q;
      almenoUno = true;
    }
  });
  return almenoUno ? arrotonda(somma, 2) : null;
}

function costoDaAnagrafica(prodotti, anagrafica) {
  if (!Array.isArray(prodotti) || !prodotti.length) return null;
  if (!Array.isArray(anagrafica) || !anagrafica.length) return null;
  const conCosti = applicaCostiDaAnagrafica(prodotti, anagrafica);
  const n = numeroFinito(conCosti.costoProdotto);
  return n != null && n > 0 ? n : (n === 0 && conCosti.prodotti.some((p) => numeroFinito(p && p.costo) != null) ? 0 : null);
}

/**
 * Costo: scheda, somma movimenti, stima da anagrafica.
 * @param {object|null} record
 * @param {object[]} prodotti
 * @param {object[]} movimenti
 * @param {object[]} [anagrafica]
 * @returns {number|null}
 */
export function costoRigaRegistro(record, prodotti, movimenti, anagrafica) {
  const dalRecord = numeroFinito(record && record.costoTotale);
  if (dalRecord != null) return dalRecord;
  const daMov = costoDaMovimenti(movimenti);
  if (daMov != null) return daMov;
  return costoDaAnagrafica(prodotti, anagrafica);
}

export function lavoroRegistroCompletato(stato) {
  const s = String(stato || '').trim().toLowerCase();
  return s === 'completato' || s === 'completato_da_approvare';
}

/**
 * True solo se il lavoro è stato eseguito. Un incarico assegnato, in corso o sospeso
 * non entra nel Quaderno UE né nelle viste di registro/storico eseguito.
 * @param {object|string|null|undefined} lavoro
 * @returns {boolean}
 */
export function isLavoroEseguitoPerRegistro(lavoro) {
  const stato = lavoro && typeof lavoro === 'object' ? lavoro.stato : lavoro;
  return lavoroRegistroCompletato(stato);
}

/**
 * Scheda già registrata resta in elenco; senza scheda entra solo il lavoro eseguito.
 * @param {object|null|undefined} lavoro
 * @param {boolean} haRecord
 * @returns {boolean}
 */
export function lavoroAmmessoInVistaEseguita(lavoro, haRecord) {
  if (haRecord) return true;
  return isLavoroEseguitoPerRegistro(lavoro);
}

export function testoProdottiRigaRegistro(prodotti) {
  const nomi = (Array.isArray(prodotti) ? prodotti : [])
    .map((p) => testo(p && (p.prodotto || p.nome)))
    .filter(Boolean);
  return nomi.length ? nomi.join(', ') : '';
}

/**
 * Campi del lavoro da copiare sulla riga di lista.
 * @param {object|null} lavoro
 * @returns {object}
 */
export function campiLavoroPerRigaRegistro(lavoro) {
  const l = lavoro || {};
  return {
    stato: l.stato || '',
    miscelaPrevista: l.miscelaPrevista || null,
    superficieRipresaHa: l.superficieRipresaHa != null ? l.superficieRipresaHa : null,
    superficieTotaleLavorata: l.superficieTotaleLavorata != null ? l.superficieTotaleLavorata : null,
    ripresaDaLavoroId: l.ripresaDaLavoroId || null
  };
}

/**
 * @param {object[]} righe
 * @param {object[]} movimenti
 * @returns {object[]}
 */
export function allegaMovimentiLavoroAlleRighe(righe, movimenti) {
  const map = indiceMovimentiUscitaPerLavoro(movimenti);
  return (righe || []).map((row) => ({
    ...row,
    movimentiLavoro: row && row.lavoroId ? (map.get(String(row.lavoroId)) || []) : []
  }));
}

/**
 * Carica le uscite di magazzino se il modulo è attivo. In errore torna lista vuota.
 * @returns {Promise<object[]>}
 */
export async function caricaMovimentiUscitaRegistro() {
  try {
    const { hasModuleAccess } = await import('../../core/services/tenant-service.js');
    if (!(await hasModuleAccess('magazzino'))) return [];
    const { getAllMovimenti } = await import('../../modules/magazzino/services/movimenti-service.js');
    return (await getAllMovimenti({ tipo: 'uscita' })) || [];
  } catch (err) {
    console.warn('[riga-registro] movimenti magazzino:', err && err.message);
    return [];
  }
}

/**
 * Valori da mostrare in lista quando la scheda manca o è incompleta.
 * @param {object} row
 * @param {{ anagrafica?: object[], terreno?: object|null, movimentiByLavoroId?: Map<string, object[]> }} [ctx]
 */
export function valoriEffettiviRigaRegistro(row, ctx = {}) {
  const r = row || {};
  const trattamento = r.trattamento || null;
  const terreno = ctx.terreno || r.terreno || null;
  const superficieHa = superficieRigaRegistro(trattamento, r, terreno);
  const movimenti = Array.isArray(r.movimentiLavoro) ? r.movimentiLavoro : [];
  const prodotti = prodottiRigaRegistro(
    trattamento,
    r,
    superficieHa,
    ctx.movimentiByLavoroId,
    movimenti
  );
  const costo = costoRigaRegistro(trattamento, prodotti, movimenti, ctx.anagrafica);
  const prodottoTesto = testoProdottiRigaRegistro(prodotti)
    || testo(trattamento && trattamento.prodotto)
    || '';
  const completato = lavoroRegistroCompletato(r.stato);
  const datiPrincipaliNoti = !!(prodottoTesto && superficieHa != null);
  let azione = 'completa';
  if (trattamento) azione = 'modifica';
  else if (completato && datiPrincipaliNoti) azione = 'integra';
  return {
    prodotti,
    prodottoTesto,
    superficieHa,
    costo,
    lavoroCompletato: completato,
    datiPrincipaliNoti,
    azione,
    etichettaAzione: azione === 'integra' ? 'Integra' : (azione === 'modifica' ? 'Modifica' : 'Completa')
  };
}

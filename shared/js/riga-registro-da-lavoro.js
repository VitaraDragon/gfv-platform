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
import { allineaQuantitaProdottiLettura, superficieComeScarico } from './quantita-come-scarico.js';

function testo(value) {
  return String(value == null ? '' : value).trim();
}

function prodottoDaMappa(prodottiById, prodottoId) {
  if (!prodottiById || prodottoId == null || prodottoId === '') return null;
  const id = String(prodottoId);
  if (prodottiById instanceof Map) return prodottiById.get(id) || null;
  if (Array.isArray(prodottiById)) {
    return prodottiById.find((p) => p && String(p.id) === id) || null;
  }
  if (typeof prodottiById === 'object') return prodottiById[id] || null;
  return null;
}

/**
 * Pieno, carico cisterna o prodotto di categoria carburante.
 * @param {object|null|undefined} mov
 * @param {Map<string, object>|object[]|Record<string, object>|null|undefined} [prodottiById]
 * @returns {boolean}
 */
export function isMovimentoCarburante(mov, prodottiById) {
  if (!mov || typeof mov !== 'object') return false;
  const origine = String(mov.origineCarburante || '').toLowerCase().trim().replace(/[\s-]+/g, '_');
  if (origine === 'pieno' || origine === 'pieno_mezzo' || origine === 'carico_cisterna'
    || origine === 'carico' || origine === 'cisterna') {
    return true;
  }
  const catMov = String(mov.categoria || mov.categoriaProdotto || '').toLowerCase();
  if (catMov === 'carburante' || catMov === 'carburanti') return true;
  const prodotto = prodottoDaMappa(prodottiById, mov.prodottoId);
  const catProd = String((prodotto && (prodotto.categoria || prodotto.categoriaId)) || '').toLowerCase();
  return catProd === 'carburante' || catProd === 'carburanti';
}

function movimentiSenzaCarburante(lista, prodottiById) {
  return (Array.isArray(lista) ? lista : []).filter((m) => !isMovimentoCarburante(m, prodottiById));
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
export function indiceMovimentiUscitaPerLavoro(movimenti, prodottiById) {
  const map = new Map();
  (movimenti || []).forEach((m) => {
    if (!m || !m.lavoroId) return;
    if (isMovimentoCarburante(m, prodottiById)) return;
    const tipo = String(m.tipo || '').toLowerCase();
    if (tipo && tipo !== 'uscita' && tipo !== 'scarico') return;
    const id = String(m.lavoroId);
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(m);
  });
  return map;
}

function prodottiDaMovimenti(lavoroId, movimentiByLavoroId, movimentiLavoro, prodottiById) {
  const grezza = Array.isArray(movimentiLavoro) && movimentiLavoro.length
    ? movimentiLavoro
    : (lavoroId && movimentiByLavoroId ? (movimentiByLavoroId.get(String(lavoroId)) || []) : []);
  const lista = movimentiSenzaCarburante(grezza, prodottiById);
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
export function prodottiRigaRegistro(record, entity, superficieHa, movimentiByLavoroId, movimentiLavoro, prodottiById) {
  const lavoroId = (record && record.lavoroId) || (entity && (entity.lavoroId || entity.id));
  const movimenti = Array.isArray(movimentiLavoro) && movimentiLavoro.length
    ? movimentiLavoro
    : (lavoroId && movimentiByLavoroId ? (movimentiByLavoroId.get(String(lavoroId)) || []) : []);
  const ctxQ = {
    lavoro: entity,
    terreno: (entity && entity.terreno) || null,
    movimenti,
    superficieHa
  };
  const daRecord = prodottiDaRecord(record);
  if (daRecord.length) return allineaQuantitaProdottiLettura(daRecord, ctxQ);
  const miscela = (entity && entity.miscelaPrevista) || (record && record.miscelaPrevista) || null;
  if (miscela) {
    const superficie = superficieHa != null ? superficieHa : superficieComeScarico(entity, null);
    const daMiscela = righeTrattamentoDaMiscela(miscela, superficie);
    if (daMiscela.prodotti.length) return allineaQuantitaProdottiLettura(daMiscela.prodotti, ctxQ);
  }
  return prodottiDaMovimenti(lavoroId, movimentiByLavoroId, movimentiLavoro, prodottiById);
}

/**
 * Ettari: scheda, ripresa, lavorati, riga, anagrafe terreno.
 * @param {object|null} record
 * @param {object|null} row
 * @param {object|null} [terreno]
 * @returns {number|null}
 */
export function superficieRigaRegistro(record, row, terreno) {
  const padre = row && typeof row === 'object' ? row : null;
  if (padre && padre.completatoTramiteRipresaId) {
    const prima = numeroFinito(padre.superficieEseguitaPrimaRipresa);
    if (prima != null && prima > 0) return prima;
  }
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
  const daMov = costoDaMovimenti(movimentiSenzaCarburante(movimenti, anagrafica));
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
function lavoroAnnullato(lavoro) {
  const stato = lavoro && typeof lavoro === 'object' ? lavoro.stato : lavoro;
  return String(stato || '').trim().toLowerCase() === 'annullato';
}

function idsScaricoProdottoLavoro(lavoro) {
  const daCampo = (campo) => (Array.isArray(campo) ? campo.filter(Boolean) : []);
  return daCampo(lavoro && lavoro.magazzinoMovimentoIds)
    .concat(daCampo(lavoro && lavoro.movimentiMagazzinoIds));
}

function haScaricoProdottoReale(lavoro, extra) {
  const ctx = extra && typeof extra === 'object' ? extra : {};
  if (ctx.haScaricoProdotto === true) return true;
  if (idsScaricoProdottoLavoro(lavoro).length) return true;
  const movimenti = Array.isArray(ctx.movimenti) ? ctx.movimenti : [];
  return movimentiSenzaCarburante(movimenti, ctx.prodottiById).some((m) => m && (m.prodottoId || m.prodotto || m.nomeProdotto));
}

/**
 * Padre chiuso dalla ripresa senza ettari lavorati e senza scarico di prodotto:
 * resta in Gestione lavori, ma non entra nel Quaderno né nelle viste eseguite.
 */
export function isPadreChiusoSenzaLavoro(lavoro, extra) {
  if (!lavoro || typeof lavoro !== 'object') return false;
  if (!lavoro.completatoTramiteRipresaId) return false;
  const prima = numeroFinito(lavoro.superficieEseguitaPrimaRipresa);
  if (prima != null && prima > 0) return false;
  return !haScaricoProdottoReale(lavoro, extra);
}

export function isLavoroEseguitoPerRegistro(lavoro, extra) {
  const stato = lavoro && typeof lavoro === 'object' ? lavoro.stato : lavoro;
  if (!lavoroRegistroCompletato(stato)) return false;
  if (lavoro && typeof lavoro === 'object' && isPadreChiusoSenzaLavoro(lavoro, extra)) return false;
  return true;
}

/**
 * Scheda già registrata resta in elenco; senza scheda entra solo il lavoro eseguito.
 * @param {object|null|undefined} lavoro
 * @param {boolean} haRecord
 * @returns {boolean}
 */
export function lavoroAmmessoInVistaEseguita(lavoro, haRecord, extra) {
  if (lavoroAnnullato(lavoro)) return false;
  if (lavoro && typeof lavoro === 'object' && isPadreChiusoSenzaLavoro(lavoro, extra)) return false;
  if (haRecord) return true;
  return isLavoroEseguitoPerRegistro(lavoro, extra);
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
    superficieEseguitaPrimaRipresa: l.superficieEseguitaPrimaRipresa != null ? l.superficieEseguitaPrimaRipresa : null,
    completatoTramiteRipresaId: l.completatoTramiteRipresaId || null,
    ripresaDaLavoroId: l.ripresaDaLavoroId || null
  };
}

/**
 * @param {object[]} righe
 * @param {object[]} movimenti
 * @returns {object[]}
 */
export function allegaMovimentiLavoroAlleRighe(righe, movimenti, prodottiById) {
  const map = indiceMovimentiUscitaPerLavoro(movimenti, prodottiById);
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
    movimenti,
    ctx.prodottiById || ctx.anagrafica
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

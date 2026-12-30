/**
 * Quali mezzi sono in guasto, e a quale stato tornano dopo annullo o chiusura.
 * Sul mezzo si scrive solo stato (in_uso, mai in-uso) e updatedAt.
 * @module core/services/guasto-ripristino
 */

import { isGuastoAttivo } from './guasto-stati.js';
import {
  normalizzaStatoMacchina,
  statoMacchinaDopoSegnalazione,
  statoMacchinaBloccaLiberazione
} from './macchina-stati.js';
import { collectMacchineIdsDaLavoriInCorso } from './lavoro-macchine-lifecycle-utils.js';

export { statoMacchinaDopoSegnalazione };

function testo(v) {
  return String(v == null ? '' : v).trim();
}

function idPuliti(ids) {
  const visti = new Set();
  const out = [];
  (ids || []).forEach((id) => {
    const clean = testo(id);
    if (!clean || visti.has(clean)) return;
    visti.add(clean);
    out.push(clean);
  });
  return out;
}

function idONull(id) {
  return testo(id) || null;
}

function componente(guasto) {
  return testo(guasto && guasto.componenteGuasto).toLowerCase();
}

function eGenerico(guasto) {
  return testo(guasto && guasto.tipoGuasto).toLowerCase() === 'generico';
}

/**
 * Id dei mezzi davvero in guasto, secondo il componente.
 * Un guasto «Trattore» che ha anche attrezzoId non coinvolge l'attrezzo.
 * @param {object|null|undefined} guasto
 * @returns {string[]}
 */
export function idMezziCoinvolti(guasto) {
  if (!guasto || eGenerico(guasto)) return [];
  const comp = componente(guasto);
  if (comp === 'trattore') return idPuliti([guasto.macchinaId]);
  if (comp === 'attrezzo') return idPuliti([guasto.attrezzoId]);
  if (comp === 'entrambi') return idPuliti([guasto.macchinaId, guasto.attrezzoId]);
  if (!comp) return idPuliti([guasto.macchinaId]);
  return [];
}

/**
 * Campi mezzo da salvare in creazione. macchinaId dell'attrezzo resta
 * come riferimento: le liste del manager lo leggono da lì.
 * @param {{ componenteGuasto?: string, macchinaId?: string|null, attrezzoId?: string|null }} input
 * @returns {{ macchinaId: string|null, attrezzoId: string|null, mezziInGuasto: string[] }}
 */
export function campiMezziPerCreazione({ componenteGuasto, macchinaId, attrezzoId } = {}) {
  const comp = testo(componenteGuasto).toLowerCase();
  const macchina = idONull(macchinaId);
  const attrezzo = idONull(attrezzoId);
  if (comp === 'trattore') {
    return { macchinaId: macchina, attrezzoId: null, mezziInGuasto: idPuliti([macchina]) };
  }
  if (comp === 'attrezzo') {
    return { macchinaId: macchina, attrezzoId: attrezzo, mezziInGuasto: idPuliti([attrezzo]) };
  }
  if (comp === 'entrambi') {
    return { macchinaId: macchina, attrezzoId: attrezzo, mezziInGuasto: idPuliti([macchina, attrezzo]) };
  }
  return { macchinaId: macchina, attrezzoId: attrezzo, mezziInGuasto: [] };
}

/**
 * Mezzi da rimettere a posto, con lo stato salvato prima del guasto.
 * Senza componente si ripristina solo la macchina, come faceva la pagina.
 * @param {object|null|undefined} guasto
 * @returns {Array<{ id: string, statoPrima: string|null }>}
 */
export function mezziDaRipristinare(guasto) {
  if (!guasto || eGenerico(guasto)) return [];
  const comp = componente(guasto);
  const voci = [];
  const push = (id, statoPrima) => {
    const clean = testo(id);
    if (!clean) return;
    const prima = testo(statoPrima);
    voci.push({ id: clean, statoPrima: prima || null });
  };
  if (comp === 'attrezzo') push(guasto.attrezzoId, guasto.statoAttrezzoPrima);
  else if (comp === 'entrambi') {
    push(guasto.macchinaId, guasto.statoMacchinaPrima);
    push(guasto.attrezzoId, guasto.statoAttrezzoPrima);
  } else if (comp === 'trattore' || !comp) {
    push(guasto.macchinaId, guasto.statoMacchinaPrima);
  }
  return voci;
}

function normalizzaStatoMezzo(stato) {
  return normalizzaStatoMacchina(stato);
}

function lookupMacchina(macchineById, id) {
  const clean = testo(id);
  if (!clean || macchineById == null) return null;
  if (typeof macchineById.get === 'function') {
    return macchineById.get(clean) || macchineById.get(id) || null;
  }
  if (Array.isArray(macchineById)) {
    return macchineById.find((m) => m && testo(m.id) === clean) || null;
  }
  if (typeof macchineById === 'object') {
    return macchineById[clean] || macchineById[id] || null;
  }
  return null;
}

function nomeMacchina(macchineById, id) {
  const clean = testo(id);
  if (!clean) return '';
  const m = lookupMacchina(macchineById, clean);
  if (m && testo(m.nome)) return testo(m.nome);
  return '';
}

/**
 * Nome del mezzo (o dei mezzi) di un guasto, uguale su tutte le liste.
 * @param {object|null|undefined} guasto
 * @param {Map|Array|Record<string, object>|null|undefined} macchineById
 * @returns {string}
 */
export function formatMezzoGuasto(guasto, macchineById) {
  if (!guasto || typeof guasto !== 'object') return '—';
  if (eGenerico(guasto)) {
    const luogo = testo(guasto.ubicazione);
    const problema = testo(guasto.tipoProblema);
    if (luogo && problema) return luogo + ' / ' + problema;
    return luogo || problema || '—';
  }
  const comp = componente(guasto);
  const nomeTrattore = nomeMacchina(macchineById, guasto.macchinaId);
  const nomeAttrezzo = nomeMacchina(macchineById, guasto.attrezzoId);
  if (comp === 'attrezzo') return nomeAttrezzo || '—';
  if (comp === 'trattore') return nomeTrattore || '—';
  if (comp === 'entrambi' || (testo(guasto.macchinaId) && testo(guasto.attrezzoId) && comp !== 'trattore' && comp !== 'attrezzo')) {
    if (nomeTrattore && nomeAttrezzo) return nomeTrattore + ' + ' + nomeAttrezzo;
    return nomeTrattore || nomeAttrezzo || '—';
  }
  if (nomeTrattore) return nomeTrattore;
  if (nomeAttrezzo) return nomeAttrezzo;
  return '—';
}

/**
 * Millisecondi per ordinare: scrittura ancora in corso senza data → adesso, così sta in cima.
 * @param {object|null|undefined} guasto
 * @param {number} [now]
 * @returns {number}
 */
export function timestampSegnalazioneGuasto(guasto, now = Date.now()) {
  if (!guasto) return 0;
  const raw = guasto.segnalatoIl;
  if (raw && typeof raw.toDate === 'function') {
    const d = raw.toDate();
    const t = d && typeof d.getTime === 'function' ? d.getTime() : NaN;
    if (Number.isFinite(t)) return t;
  }
  if (raw instanceof Date) {
    const t = raw.getTime();
    if (Number.isFinite(t)) return t;
  }
  if (raw != null && raw !== '') {
    const t = new Date(raw).getTime();
    if (Number.isFinite(t)) return t;
  }
  const pending = !!(guasto._pendingWrite || (guasto.metadata && guasto.metadata.hasPendingWrites));
  if (pending || raw == null || raw === '') return now;
  return 0;
}

/**
 * Più recente prima. Una segnalazione appena salvata senza data resta in cima.
 * @param {Array<object>|null|undefined} lista
 * @param {number} [now]
 * @returns {Array<object>}
 */
export function ordinaGuastiPerSegnalazione(lista, now = Date.now()) {
  const out = Array.isArray(lista) ? lista.slice() : [];
  out.sort((a, b) => timestampSegnalazioneGuasto(b, now) - timestampSegnalazioneGuasto(a, now));
  return out;
}

function gravitaGuasto(guasto) {
  return testo(guasto && guasto.gravita).toLowerCase();
}

/**
 * Stato da mostrare in elenco: un guasto aperto non può lasciare il mezzo «Disponibile».
 * Un lavoro in corso mostra «in uso» anche se lo stato salvato è ancora disponibile
 * (avvio dal campo, senza scrittura sullo stato del mezzo).
 * Guasto e dismesso restano prioritari. Un lavoro solo assegnato non mette il mezzo in uso.
 * @param {unknown} statoSalvato
 * @param {Array<object>|null|undefined} guasti
 * @param {string} mezzoId
 * @param {Array<object>|null|undefined} [lavoriInCorso]
 * @returns {string}
 */
export function statoMacchinaMostrato(statoSalvato, guasti, mezzoId, lavoriInCorso) {
  const attuale = normalizzaStatoMacchina(statoSalvato);
  if (attuale === 'dismesso') return 'dismesso';
  const lavoriForniti = Array.isArray(lavoriInCorso);
  const impegnato = lavoriForniti ? mezzoImpegnatoDaLavoriInCorso(mezzoId, lavoriInCorso) : null;
  const daGuasti = statoDaGuastiAttiviResidui(guasti, mezzoId);
  if (daGuasti) {
    if (attuale === 'guasto' || daGuasti === 'guasto') return 'guasto';
    if (lavoriForniti && !impegnato && daGuasti === 'guasto-lavoro-in-corso') return 'guasto';
    return daGuasti;
  }
  if (attuale === 'guasto' || attuale === 'guasto-lavoro-in-corso') return attuale;
  if (lavoriForniti && impegnato && (attuale === 'disponibile' || attuale === 'in_uso' || !attuale)) {
    return 'in_uso';
  }
  if (lavoriForniti && attuale === 'in_uso' && !impegnato) return 'disponibile';
  return attuale || String(statoSalvato == null ? '' : statoSalvato);
}

/**
 * True se chiudere un lavoro o liberare il mezzo non deve rimetterlo disponibile.
 * @param {unknown} stato
 * @param {Array<object>|null|undefined} guasti
 * @param {string} mezzoId
 * @returns {boolean}
 */
export function macchinaBloccataDaGuastoOStato(stato, guasti, mezzoId) {
  if (statoMacchinaBloccaLiberazione(stato)) return true;
  return !!statoDaGuastiAttiviResidui(guasti, mezzoId);
}

/**
 * Stato del mezzo in base ai guasti ancora aperti: il peggiore vince.
 * @param {Array<object>|null|undefined} guasti
 * @param {string} mezzoId
 * @param {string} [guastoIdEscluso]
 * @returns {'guasto'|'guasto-lavoro-in-corso'|null}
 */
export function statoDaGuastiAttiviResidui(guasti, mezzoId, guastoIdEscluso) {
  const id = testo(mezzoId);
  if (!id) return null;
  let peggiore = null;
  (Array.isArray(guasti) ? guasti : []).forEach((g) => {
    if (!g) return;
    if (guastoIdEscluso && testo(g.id) === testo(guastoIdEscluso)) return;
    if (!isGuastoAttivo(g.stato)) return;
    if (!idMezziCoinvolti(g).includes(id)) return;
    if (gravitaGuasto(g) === 'grave') peggiore = 'guasto';
    else if (peggiore !== 'guasto') peggiore = 'guasto-lavoro-in-corso';
  });
  return peggiore;
}

/**
 * True se un lavoro in corso tiene ancora il mezzo (trattore, attrezzo o macchina singola).
 * @param {string} mezzoId
 * @param {Array<object>|null|undefined} lavoriList
 * @returns {boolean}
 */
export function mezzoImpegnatoDaLavoriInCorso(mezzoId, lavoriList) {
  const id = testo(mezzoId);
  if (!id) return false;
  const { macchine, attrezzi } = collectMacchineIdsDaLavoriInCorso(lavoriList);
  return macchine.has(id) || attrezzi.has(id);
}

/**
 * Dopo aver chiuso un guasto: ricalcola lo stato dal peggior guasto rimasto.
 * Lo stato reale `impegnato` (lavori in corso) vince su `statoPrima`.
 * @param {{ statoAttuale?: string, statoPrima?: string|null, guasti?: Array<object>, mezzoId?: string, guastoId?: string, impegnato?: boolean }} input
 * @returns {{ scrivi: boolean, stato: string|null, motivo: string }}
 */
export function statoRipristinoMezzoDaGuastiResidui({
  statoAttuale,
  statoPrima,
  guasti,
  mezzoId,
  guastoId,
  impegnato
} = {}) {
  const residuo = statoDaGuastiAttiviResidui(guasti, mezzoId, guastoId);
  if (residuo) {
    const attuale = normalizzaStatoMezzo(statoAttuale);
    if (attuale === residuo) return { scrivi: false, stato: residuo, motivo: 'altro-guasto' };
    return { scrivi: true, stato: residuo, motivo: 'altro-guasto' };
  }
  if (impegnato === true) {
    return statoRipristinoMezzo({
      statoAttuale,
      statoPrima: 'in_uso',
      altroGuastoAttivoSulMezzo: false
    });
  }
  if (impegnato === false) {
    return statoRipristinoMezzo({
      statoAttuale,
      statoPrima: 'disponibile',
      altroGuastoAttivoSulMezzo: false
    });
  }
  return statoRipristinoMezzo({
    statoAttuale,
    statoPrima,
    altroGuastoAttivoSulMezzo: false
  });
}

/**
 * @param {{ statoAttuale?: string, statoPrima?: string|null, altroGuastoAttivoSulMezzo?: boolean }} input
 * @returns {{ scrivi: boolean, stato: string|null, motivo: string }}
 */
export function statoRipristinoMezzo({ statoAttuale, statoPrima, altroGuastoAttivoSulMezzo } = {}) {
  if (altroGuastoAttivoSulMezzo) {
    return { scrivi: false, stato: null, motivo: 'altro-guasto' };
  }
  const attuale = normalizzaStatoMezzo(statoAttuale);
  if (attuale !== 'guasto' && attuale !== 'guasto-lavoro-in-corso') {
    return { scrivi: false, stato: null, motivo: 'gia-cambiato' };
  }
  const prima = normalizzaStatoMezzo(statoPrima);
  if (prima === 'disponibile' || prima === 'in_uso') {
    return { scrivi: true, stato: prima, motivo: 'stato-prima' };
  }
  return {
    scrivi: true,
    stato: attuale === 'guasto-lavoro-in-corso' ? 'in_uso' : 'disponibile',
    motivo: 'senza-stato-prima'
  };
}

/**
 * Un altro guasto attivo conta solo se il mezzo è tra i mezzi coinvolti.
 * Un guasto annullato non blocca. Si guardano tutti i guasti del tenant.
 * @param {Array<object>|null|undefined} guasti
 * @param {string} mezzoId
 * @param {string} guastoId
 * @returns {boolean}
 */
export function altroGuastoAttivoSulMezzo(guasti, mezzoId, guastoId) {
  const id = testo(mezzoId);
  if (!id) return false;
  return (Array.isArray(guasti) ? guasti : []).some((g) => {
    if (!g) return false;
    if (guastoId && testo(g.id) === testo(guastoId)) return false;
    if (!isGuastoAttivo(g.stato)) return false;
    return idMezziCoinvolti(g).includes(id);
  });
}

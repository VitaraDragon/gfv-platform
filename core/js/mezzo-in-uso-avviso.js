/**
 * Avviso «mezzo già in uso» per Diario e Gestione lavori.
 * Il mezzo resta selezionabile: solo etichetta, avviso sotto la tendina, conferma al salvataggio.
 * Lo stato «in uso» segue i lavori in corso, come in anagrafica:
 * se un lavoro è in corso il mezzo risulta in uso anche quando è salvato disponibile.
 *
 * @module core/js/mezzo-in-uso-avviso
 */

import { statoMacchinaMostrato } from '../services/guasto-ripristino.js';
import { formatDateLikeToItalianShort, dateLikeToLocalCalendarIso } from './date-format-it.js';

function lavoriInCorsoDaContesto(lavoriInCorso) {
  if (Array.isArray(lavoriInCorso)) {
    return lavoriInCorso.filter((l) => String((l && l.stato) || '').toLowerCase() === 'in_corso');
  }
  if (typeof window === 'undefined') return null;
  const liste = [
    window.lavoriState && window.lavoriState.lavoriList,
    window.attivitaState && (window.attivitaState.lavoriList || window.attivitaState.lavori),
    window.__tonyLavoriListaCompleta
  ];
  for (const lista of liste) {
    if (Array.isArray(lista)) {
      return lista.filter((l) => String((l && l.stato) || '').toLowerCase() === 'in_corso');
    }
  }
  return null;
}

/**
 * @param {object|null|undefined} macchina
 * @param {Array<object>|null|undefined} [lavoriInCorso]
 * @returns {boolean}
 */
export function isMezzoInUso(macchina, lavoriInCorso) {
  if (!macchina) return false;
  const lavori = lavoriInCorsoDaContesto(lavoriInCorso);
  if (Array.isArray(lavori)) {
    const mostrato = statoMacchinaMostrato(
      macchina.stato,
      macchina.guasti || [],
      macchina.id,
      lavori
    );
    return String(mostrato || '').toLowerCase().trim().replace(/_/g, '-') === 'in-uso';
  }
  const stato = String(macchina.statoMostrato || macchina.stato || '').toLowerCase().trim().replace(/_/g, '-');
  return stato === 'in-uso';
}

/**
 * Etichetta opzione tendina: «Nome — in uso» se in uso, altrimenti testo base.
 * @param {string} etichettaBase
 * @param {object|null|undefined} macchina
 * @param {Array<object>|null|undefined} [lavoriInCorso]
 * @returns {string}
 */
export function etichettaOpzioneMezzo(etichettaBase, macchina, lavoriInCorso) {
  const base = String(etichettaBase || '').trim() || 'Mezzo';
  if (!isMezzoInUso(macchina, lavoriInCorso)) return base;
  return `${base} — in uso`;
}

function giornoLavoro(val) {
  return dateLikeToLocalCalendarIso(val) || '';
}

function lavoroSovrapponeGiorno(lavoro, giorno) {
  if (!giorno) return true;
  const inizio = giornoLavoro(lavoro.dataInizio || lavoro.data);
  if (!inizio) return true;
  const durata = Number(lavoro.durataPrevista);
  if (!Number.isFinite(durata) || durata <= 1) return inizio === giorno;
  const start = new Date(`${inizio}T12:00:00`);
  const end = new Date(start.getTime());
  end.setDate(end.getDate() + Math.max(0, Math.round(durata) - 1));
  const fine = dateLikeToLocalCalendarIso(end);
  return giorno >= inizio && giorno <= fine;
}

/**
 * Attività/lavoro che tiene il mezzo in uso (senza fine / in corso).
 * @param {string} mezzoId
 * @param {{ attivita?: Array, lavori?: Array, escludiAttivitaId?: string|null, escludiLavoroId?: string|null }} [opts]
 * @returns {{ tipo: 'attivita'|'lavoro', id: string, titolo: string, data: string|null, orario: string|null }|null}
 */
export function trovaUtilizzoMezzo(mezzoId, opts = {}) {
  const id = String(mezzoId || '').trim();
  if (!id) return null;
  const escludiAtt = opts.escludiAttivitaId ? String(opts.escludiAttivitaId) : null;
  const escludiLav = opts.escludiLavoroId ? String(opts.escludiLavoroId) : null;

  const attivita = Array.isArray(opts.attivita) ? opts.attivita : [];
  for (const a of attivita) {
    if (!a || (escludiAtt && String(a.id) === escludiAtt)) continue;
    const stessoMezzo = String(a.macchinaId || '') === id || String(a.attrezzoId || '') === id;
    if (!stessoMezzo) continue;
    if (a.orarioFine) continue;
    const tipoLavoro = a.tipoLavoro || a.nome || 'Attività';
    const terreno = a.terrenoNome ? ` – ${a.terrenoNome}` : '';
    return {
      tipo: 'attivita',
      id: String(a.id || ''),
      titolo: `${tipoLavoro}${terreno}`,
      data: a.data || null,
      orario: a.orarioInizio || null
    };
  }

  const lavori = Array.isArray(opts.lavori) ? opts.lavori : [];
  for (const l of lavori) {
    if (!l || (escludiLav && String(l.id) === escludiLav)) continue;
    const stessoMezzo = String(l.macchinaId || '') === id || String(l.attrezzoId || '') === id;
    if (!stessoMezzo) continue;
    const stato = String(l.stato || '').toLowerCase();
    if (stato !== 'in_corso') continue;
    return {
      tipo: 'lavoro',
      id: String(l.id || ''),
      titolo: l.nome || l.tipoLavoro || 'Lavoro',
      data: l.dataInizio || l.data || null,
      orario: l.orarioInizio || null
    };
  }
  return null;
}

/**
 * Altro lavoro che prevede lo stesso mezzo in una data sovrapposta, senza essere in corso.
 * Lo stesso lavoro non segnala sé stesso.
 */
export function trovaLavoroPrevistoMezzo(mezzoId, opts = {}) {
  const id = String(mezzoId || '').trim();
  if (!id) return null;
  const escludiLav = opts.escludiLavoroId ? String(opts.escludiLavoroId) : null;
  const giorno = opts.giorno ? String(opts.giorno) : '';
  const lavori = Array.isArray(opts.lavori) ? opts.lavori : [];
  for (const l of lavori) {
    if (!l || (escludiLav && String(l.id) === escludiLav)) continue;
    const stessoMezzo = String(l.macchinaId || '') === id || String(l.attrezzoId || '') === id;
    if (!stessoMezzo) continue;
    const stato = String(l.stato || '').toLowerCase();
    if (stato === 'completato' || stato === 'annullato' || stato === 'cancellato' || stato === 'in_corso') continue;
    if (stato === 'sospeso' || stato === 'in_standby' || stato === 'rinviato') continue;
    if (!lavoroSovrapponeGiorno(l, giorno)) continue;
    return {
      tipo: 'lavoro',
      id: String(l.id || ''),
      titolo: l.nome || l.tipoLavoro || 'Lavoro',
      data: l.dataInizio || l.data || null,
      orario: l.orarioInizio || null
    };
  }
  return null;
}

/**
 * @param {{ titolo?: string, data?: string|null, orario?: string|null }|null} utilizzo
 * @param {'trattore'|'attrezzo'} [tipoMezzo]
 * @returns {string}
 */
export function messaggioAvvisoMezzoInUso(utilizzo, tipoMezzo = 'trattore') {
  const label = tipoMezzo === 'attrezzo' ? 'attrezzo' : 'trattore';
  if (!utilizzo) {
    return `Questo ${label} risulta già in uso.`;
  }
  const dove = utilizzo.tipo === 'lavoro' ? 'nel lavoro' : "nell'attività";
  let msg = `Questo ${label} è già in uso ${dove} "${utilizzo.titolo}"`;
  const dataIt = formatDateLikeToItalianShort(utilizzo.data);
  if (dataIt && utilizzo.orario) {
    msg += ` (dal ${dataIt} alle ${utilizzo.orario})`;
  } else if (dataIt) {
    msg += ` (dal ${dataIt})`;
  } else if (utilizzo.orario) {
    msg += ` (dalle ${utilizzo.orario})`;
  }
  const chiusura = utilizzo.tipo === 'lavoro' ? 'quel lavoro' : "quell'attività";
  msg += `. Se è un errore, chiudi ${chiusura} mettendo l'ora di fine.`;
  return msg;
}

export function messaggioAvvisoMezzoPrevisto(utilizzo, tipoMezzo = 'trattore') {
  const label = tipoMezzo === 'attrezzo' ? 'attrezzo' : 'trattore';
  if (!utilizzo) return '';
  const dataIt = formatDateLikeToItalianShort(utilizzo.data);
  const giorno = dataIt ? ` il ${dataIt}` : '';
  return `Questo ${label} è previsto per il lavoro "${utilizzo.titolo}"${giorno}.`;
}

/**
 * @param {string} nomeMezzo
 * @param {'trattore'|'attrezzo'} [tipoMezzo]
 * @returns {string}
 */
export function messaggioConfermaMezzoInUso(nomeMezzo, tipoMezzo = 'trattore') {
  const label = tipoMezzo === 'attrezzo' ? 'L\'attrezzo' : 'Il trattore';
  const nome = String(nomeMezzo || '').trim() || (tipoMezzo === 'attrezzo' ? 'selezionato' : 'selezionato');
  return `${label} ${nome} è già in uso in un'altra attività. Salvo lo stesso?`;
}

/**
 * True se il mezzo in uso appartiene già all'attività/lavoro in modifica → niente avviso.
 * @param {string} mezzoId
 * @param {{ macchinaIdCorrente?: string|null, attrezzoIdCorrente?: string|null }} [corrente]
 */
export function mezzoGiaDellEntitaInModifica(mezzoId, corrente = {}) {
  const id = String(mezzoId || '').trim();
  if (!id) return false;
  return String(corrente.macchinaIdCorrente || '') === id
    || String(corrente.attrezzoIdCorrente || '') === id;
}

/**
 * Assicura un elemento avviso subito sotto il select.
 * @param {HTMLElement} selectEl
 * @param {string} [avvisoId]
 * @returns {HTMLElement|null}
 */
export function ensureAvvisoElement(selectEl, avvisoId) {
  if (!selectEl || !selectEl.parentElement) return null;
  const id = avvisoId || `${selectEl.id || 'mezzo'}-in-uso-avviso`;
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    el.setAttribute('role', 'status');
    el.style.cssText = 'display:none;margin-top:6px;padding:8px 10px;background:#fff8e6;border:1px solid #e6c35c;border-radius:6px;color:#6b5200;font-size:13px;';
    selectEl.parentElement.insertBefore(el, selectEl.nextSibling);
  }
  return el;
}

/**
 * Aggiorna l'avviso sotto la tendina in base alla selezione.
 * @param {HTMLSelectElement|null} selectEl
 * @param {object|null} macchina
 * @param {{ utilizzo?: object|null, previsto?: object|null, tipoMezzo?: 'trattore'|'attrezzo', silenzioso?: boolean, avvisoId?: string, lavoriInCorso?: Array }} [opts]
 */
export function aggiornaAvvisoSottoTendina(selectEl, macchina, opts = {}) {
  const el = ensureAvvisoElement(selectEl, opts.avvisoId);
  if (!el) return;
  const inUso = isMezzoInUso(macchina, opts.lavoriInCorso);
  if (opts.silenzioso || (!inUso && !opts.previsto)) {
    el.style.display = 'none';
    el.textContent = '';
    return;
  }
  if (inUso) {
    el.textContent = messaggioAvvisoMezzoInUso(opts.utilizzo || null, opts.tipoMezzo || 'trattore');
  } else {
    el.textContent = messaggioAvvisoMezzoPrevisto(opts.previsto, opts.tipoMezzo || 'trattore');
  }
  el.style.display = 'block';
}

/**
 * Se il mezzo scelto è in uso altrove, chiede conferma. OK → true (salva), Annulla → false.
 * @param {object|null|undefined} macchina
 * @param {{ utilizzo?: object|null, tipoMezzo?: 'trattore'|'attrezzo', silenzioso?: boolean, confirmFn?: Function, lavoriInCorso?: Array }} [opts]
 * @returns {boolean}
 */
export function confermaSalvataggioMezzoInUso(macchina, opts = {}) {
  if (!macchina || opts.silenzioso || !isMezzoInUso(macchina, opts.lavoriInCorso)) return true;
  const msg = messaggioConfermaMezzoInUso(macchina.nome || '', opts.tipoMezzo || 'trattore');
  const confirmFn = typeof opts.confirmFn === 'function' ? opts.confirmFn : (typeof confirm === 'function' ? confirm : () => true);
  return !!confirmFn(msg);
}

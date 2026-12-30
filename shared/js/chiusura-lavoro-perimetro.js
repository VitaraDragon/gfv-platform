/**
 * Chiusura titolare su terreno senza perimetro: avviso esplicito, poi si può chiudere.
 * In campo il blocco resta. Stessa lettura del perimetro della mappa.
 *
 * @module shared/js/chiusura-lavoro-perimetro
 */

import { hasUsableTerrenoPolygon } from '../../core/js/zona-lavorata-slice.js';
import { showConfirmDialog } from './confirm-dialog.js';

export function coordsPerimetroTerreno(terreno) {
  if (!terreno || typeof terreno !== 'object') return null;
  return terreno.polygonCoords || terreno.poligonoCoords || terreno.coordinates || null;
}

export function terrenoHaPerimetroUsabile(terreno) {
  return hasUsableTerrenoPolygon(coordsPerimetroTerreno(terreno));
}

export function nomeTerrenoPerAvviso(terreno, fallback) {
  const nome = terreno && (terreno.nome || terreno.name);
  const testo = String(nome || fallback || '').trim();
  return testo || 'questo terreno';
}

export function messaggioChiusuraSenzaPerimetro(nomi) {
  const lista = (Array.isArray(nomi) ? nomi : [nomi])
    .map((n) => String(n || '').trim())
    .filter(Boolean);
  if (lista.length <= 1) {
    const nome = lista[0] || 'questo terreno';
    return `Il terreno ${nome} non ha il perimetro disegnato. Puoi chiudere il lavoro, ma non risulteranno le zone lavorate e non lavorate sulla mappa.`;
  }
  return `Questi terreni non hanno il perimetro disegnato: ${lista.join(', ')}. Puoi chiudere i lavori, ma non risulteranno le zone lavorate e non lavorate sulla mappa.`;
}

export function messaggioTerrenoNonLettoPerChiusura(nomi) {
  const lista = (Array.isArray(nomi) ? nomi : [nomi])
    .map((n) => String(n || '').trim())
    .filter(Boolean);
  if (lista.length <= 1) {
    const nome = lista[0] || 'questo terreno';
    return `Non riesco a leggere il terreno ${nome}. Puoi chiudere il lavoro, ma non so se il perimetro è disegnato e le zone potrebbero non comparire sulla mappa.`;
  }
  return `Non riesco a leggere questi terreni: ${lista.join(', ')}. Puoi chiudere i lavori, ma non so se il perimetro è disegnato e le zone potrebbero non comparire sulla mappa.`;
}

/**
 * True se la chiusura deve chiedere conferma perimetro.
 * Modifica di un lavoro già completato, senza cambiare terreno né stato, non ripete l'avviso.
 */
export function deveAvvisareChiusuraSenzaPerimetro({
  statoNuovo,
  statoPrecedente,
  terrenoIdNuovo,
  terrenoIdPrecedente
} = {}) {
  if (String(statoNuovo || '') !== 'completato') return false;
  const giaCompletato = String(statoPrecedente || '') === 'completato';
  if (!giaCompletato) return true;
  const terrenoCambiato = String(terrenoIdNuovo || '') !== String(terrenoIdPrecedente || '');
  return terrenoCambiato;
}

/**
 * @param {Array<{ terreno?: object|null, letto?: boolean, nomeFallback?: string }>} voci
 * @returns {{ serveAvviso: boolean, messaggio: string, nomiSenzaPerimetro: string[], nomiNonLetti: string[] }}
 */
export function valutaPerimetriPerChiusura(voci) {
  const nomiSenzaPerimetro = [];
  const nomiNonLetti = [];
  (Array.isArray(voci) ? voci : []).forEach((voce) => {
    if (!voce) return;
    const nome = nomeTerrenoPerAvviso(voce.terreno, voce.nomeFallback);
    if (voce.letto === false || !voce.terreno) {
      if (!nomiNonLetti.includes(nome)) nomiNonLetti.push(nome);
      return;
    }
    if (!terrenoHaPerimetroUsabile(voce.terreno) && !nomiSenzaPerimetro.includes(nome)) {
      nomiSenzaPerimetro.push(nome);
    }
  });
  if (!nomiSenzaPerimetro.length && !nomiNonLetti.length) {
    return { serveAvviso: false, messaggio: '', nomiSenzaPerimetro, nomiNonLetti };
  }
  const parti = [];
  if (nomiSenzaPerimetro.length) parti.push(messaggioChiusuraSenzaPerimetro(nomiSenzaPerimetro));
  if (nomiNonLetti.length) parti.push(messaggioTerrenoNonLettoPerChiusura(nomiNonLetti));
  return {
    serveAvviso: true,
    messaggio: parti.join('\n'),
    nomiSenzaPerimetro,
    nomiNonLetti
  };
}

/**
 * Carica i terreni e, se manca il perimetro o la lettura fallisce, chiede conferma.
 * Annulla → false, nessuna scrittura.
 *
 * @param {{
 *   lavori?: Array<object>,
 *   terreniList?: Array<object>,
 *   leggiTerreno?: (terrenoId: string) => Promise<object|null>,
 *   confirmFn?: (opts: object) => Promise<boolean>|boolean
 * }} opts
 * @returns {Promise<boolean>}
 */
export async function confermaChiusuraLavoriSenzaPerimetro(opts = {}) {
  const lavori = Array.isArray(opts.lavori) ? opts.lavori.filter(Boolean) : [];
  if (!lavori.length) return true;

  const daAvvisare = lavori.filter((lavoro) => deveAvvisareChiusuraSenzaPerimetro({
    statoNuovo: 'completato',
    statoPrecedente: lavoro.statoPrecedente != null ? lavoro.statoPrecedente : lavoro.stato,
    terrenoIdNuovo: lavoro.terrenoId,
    terrenoIdPrecedente: lavoro.terrenoIdPrecedente != null ? lavoro.terrenoIdPrecedente : lavoro.terrenoId
  }));
  if (!daAvvisare.length) return true;

  const listaLocale = Array.isArray(opts.terreniList) ? opts.terreniList : [];
  const voci = [];
  for (const lavoro of daAvvisare) {
    const terrenoId = String(lavoro.terrenoId || '').trim();
    let terreno = terrenoId
      ? listaLocale.find((t) => t && String(t.id) === terrenoId) || null
      : null;
    let letto = !!terreno;
    if (!letto && terrenoId && typeof opts.leggiTerreno === 'function') {
      try {
        terreno = await opts.leggiTerreno(terrenoId);
        letto = !!terreno;
      } catch (err) {
        terreno = null;
        letto = false;
      }
    }
    if (!terrenoId) {
      letto = false;
      terreno = null;
    }
    voci.push({
      terreno,
      letto,
      nomeFallback: lavoro.terrenoNome || lavoro.nomeTerreno || terrenoId || 'questo terreno'
    });
  }

  const esito = valutaPerimetriPerChiusura(voci);
  if (!esito.serveAvviso) return true;

  const confirmFn = typeof opts.confirmFn === 'function'
    ? opts.confirmFn
    : (dialogOpts) => showConfirmDialog(dialogOpts);
  const ok = await confirmFn({
    title: 'Terreno senza perimetro',
    message: esito.messaggio,
    confirmLabel: 'Chiudi comunque',
    cancelLabel: 'Annulla',
    icon: '⚠️'
  });
  return !!ok;
}

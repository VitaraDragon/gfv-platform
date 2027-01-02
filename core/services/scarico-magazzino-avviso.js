/**
 * Avviso unico quando lo scarico automatico dal magazzino non riesce.
 * Il testo è in italiano semplice, con la causa concreta.
 * @module core/services/scarico-magazzino-avviso
 */

import { formattaQuantitaIt } from '../../shared/js/formato-quantita.js';

export const MOTIVI_SENZA_AVVISO = new Set([
  'gia-scaricato',
  'lavoro-mancante',
  'non-trattamento',
  'niente-superficie-eseguita',
  'nessun-prodotto-previsto',
  'modulo-magazzino-spento'
]);

/**
 * @param {{ eseguito?: boolean, skipped?: boolean, motivo?: string }|null|undefined} esito
 * @returns {boolean}
 */
export function scaricoMagazzinoDaAvvisare(esito) {
  if (!esito) return false;
  if (esito.eseguito === true && esito.skipped !== true) return false;
  return !MOTIVI_SENZA_AVVISO.has(esito.motivo);
}

/**
 * @param {string} [motivo]
 * @param {unknown} [scaricoErr]
 * @returns {string}
 */
export function causaScaricoMagazzinoNonRiuscito(motivo, scaricoErr) {
  if (scaricoErr) return 'errore di salvataggio';
  const m = String(motivo || '').trim();
  if (m === 'nessun-prodotto-magazzino') return 'prodotto non collegato al magazzino';
  if (m === 'modulo-magazzino-spento') return 'modulo Magazzino non attivo';
  if (m === 'scarico-saltato') return 'scarico non registrato (modulo Trattamenti non attivo o movimento saltato)';
  if (m === 'errore-scrittura') return 'errore di salvataggio';
  if (m === 'scarico-parziale') return 'non tutti i prodotti sono stati scaricati';
  if (m === 'lavoro-mancante') return 'lavoro non trovato';
  return 'errore di salvataggio';
}

/**
 * @param {{ eseguito?: boolean, skipped?: boolean, motivo?: string }|null|undefined} esito
 * @param {unknown} [scaricoErr]
 * @returns {string}
 */
export function messaggioScaricoMagazzinoNonRiuscito(esito, scaricoErr) {
  const causa = causaScaricoMagazzinoNonRiuscito(esito && esito.motivo, scaricoErr);
  if (esito && esito.motivo === 'scarico-parziale') {
    const mancanti = Array.isArray(esito.prodottiMancanti)
      ? esito.prodottiMancanti.map((n) => String(n || '').trim()).filter(Boolean)
      : [];
    if (mancanti.length) {
      return 'Lavoro completato, ma non ho scaricato dal magazzino: ' + mancanti.join(', ') + '. Controlla i movimenti e riprova.';
    }
    return 'Lavoro completato, ma lo scarico dal magazzino non è riuscito per tutti i prodotti. Controlla i movimenti e riprova.';
  }
  return 'Lavoro completato, ma lo scarico automatico dal magazzino non è riuscito: ' + causa + '. Controlla i movimenti.';
}

/**
 * @param {{ reason?: string }|null|undefined} chiusuraOrigine
 * @returns {string}
 */
export function messaggioChiusuraPadreRipresaNonRiuscita(chiusuraOrigine) {
  const reason = String((chiusuraOrigine && chiusuraOrigine.reason) || '');
  if (reason === 'origine_not_found' || reason === 'no_ripresa_link') {
    return 'Il lavoro è completato, ma non trovo il lavoro sospeso da cui è partita questa ripresa. Controlla la lista lavori.';
  }
  return 'Il lavoro è completato, ma non sono riuscito a chiudere il lavoro sospeso di origine. Controlla la lista lavori.';
}

/**
 * @param {Array<{ motivo?: string, prodottiMancanti?: string[] }>|null|undefined} incoerenze
 * @returns {string}
 */
export function messaggioCatenaRipresaIncompleta(incoerenze) {
  const lista = Array.isArray(incoerenze) ? incoerenze.filter(Boolean) : [];
  if (!lista.length) return '';
  const mancanti = [];
  lista.forEach((voce) => {
    (Array.isArray(voce.prodottiMancanti) ? voce.prodottiMancanti : []).forEach((nome) => {
      const n = String(nome || '').trim();
      if (n && !mancanti.includes(n)) mancanti.push(n);
    });
  });
  if (mancanti.length) {
    return 'Alcuni lavori di ripresa non sono allineati con il lavoro sospeso di origine. Manca lo scarico di: ' + mancanti.join(', ') + '. Controlla la lista e i movimenti di magazzino.';
  }
  return 'Alcuni lavori di ripresa non sono allineati con il lavoro sospeso di origine. Controlla la lista lavori.';
}

/**
 * @param {Array<{ nome?: string, giacenza?: number, unita?: string, sottoZero?: boolean, sottoScorta?: boolean }>|null|undefined} prodotti
 * @returns {string}
 */
export function messaggioGiacenzaDopoScaricoAutomatico(prodotti) {
  const lista = Array.isArray(prodotti) ? prodotti.filter(Boolean) : [];
  if (!lista.length) return '';
  const pezzi = lista.map((p) => {
    const nome = String(p.nome || 'prodotto').trim() || 'prodotto';
    const q = p.giacenza != null && Number.isFinite(Number(p.giacenza))
      ? (formattaQuantitaIt(p.giacenza) || '?')
      : '?';
    const unita = String(p.unita || '').trim();
    const valore = unita ? q + ' ' + unita : q;
    if (p.sottoZero) return nome + ' è andato sotto zero (ora ' + valore + ')';
    return nome + ' è sotto scorta (ora ' + valore + ')';
  });
  return 'Attenzione in magazzino: ' + pezzi.join('; ') + '. Controlla le giacenze.';
}

/**
 * @param {number} quanti
 * @returns {string}
 */
export function messaggioStornoScaricoRiapertura(quanti) {
  const n = Number(quanti) || 0;
  if (n <= 0) return 'Lavoro riaperto. Non c’erano movimenti di magazzino da stornare.';
  if (n === 1) return 'Lavoro riaperto: ho stornato 1 movimento di magazzino e ripristinato la giacenza.';
  return 'Lavoro riaperto: ho stornato ' + n + ' movimenti di magazzino e ripristinato le giacenze.';
}

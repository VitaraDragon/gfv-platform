/**
 * Avviso unico quando lo scarico automatico dal magazzino non riesce.
 * Il testo è in italiano semplice, con la causa concreta.
 * @module core/services/scarico-magazzino-avviso
 */

const MOTIVI_SENZA_AVVISO = new Set([
  'gia-scaricato',
  'lavoro-mancante',
  'non-trattamento'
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
  return 'Lavoro completato, ma lo scarico automatico dal magazzino non è riuscito: ' + causa + '. Controlla i movimenti.';
}

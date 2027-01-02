/**
 * Titolo e note del modale Completa / Integra / Modifica sul registro coltura.
 * @module shared/js/integra-modale-registro
 */

import { noteTrattamentoConMiscelaLavoro } from './miscela-conferma-operaio.js';

function nomeCategoria(categoria) {
  const c = String(categoria || '').toLowerCase();
  if (c.indexOf('concim') >= 0) return 'concimazione';
  return 'trattamento';
}

/**
 * @param {{ azione?: string, categoria?: string, modifica?: boolean, trattamentoEsiste?: boolean }} input
 */
export function titoloModaleRegistro(input = {}) {
  const tipo = nomeCategoria(input.categoria);
  if (input.modifica || input.azione === 'modifica' || input.trattamentoEsiste) {
    return 'Modifica ' + tipo;
  }
  if (input.azione === 'integra') return 'Integra ' + tipo;
  return 'Completa ' + tipo;
}

/**
 * Note del record; se vuote, quelle del lavoro (compresa la riga della miscela).
 */
export function noteModaleDaLavoro(noteRecord, lavoro) {
  const esistenti = String(noteRecord || '').trim();
  const noteLavoro = lavoro && lavoro.note != null ? lavoro.note : '';
  if (esistenti) return noteTrattamentoConMiscelaLavoro(esistenti, noteLavoro);
  const daLavoro = String(noteLavoro || '').trim();
  return daLavoro;
}

/**
 * Etichette stato lavoro per risposte Tony (elenco workspace, TTS senza emoji).
 * Allineate a Lavoro.getStatoFormattato, senza emoji.
 * @module core/js/tony/tony-lavoro-stato-label
 */

var STATO_LAVORO_TONY_LABEL = {
  in_corso: 'in corso',
  assegnato: 'assegnato',
  in_standby: 'in pausa',
  sospeso: 'sospeso',
  completato_da_approvare: 'da approvare',
  completato: 'completato',
  da_pianificare: 'da pianificare',
  annullato: 'annullato'
};

/**
 * @param {string} stato
 * @returns {string}
 */
export function formatFieldWorkspaceJobStatoLabel(stato) {
  var st = String(stato || '').trim();
  if (!st) return '';
  if (Object.prototype.hasOwnProperty.call(STATO_LAVORO_TONY_LABEL, st)) {
    return STATO_LAVORO_TONY_LABEL[st];
  }
  return st.replace(/_/g, ' ');
}

/**
 * Etichette stato lavoro per risposte Tony (elenco workspace, TTS senza emoji).
 * Allineate a Lavoro.getStatoFormattato, senza emoji.
 * @module core/js/tony/tony-lavoro-stato-label
 */

var STATO_LAVORO_TONY_LABEL = {
  in_corso: 'in corso',
  assegnato: 'assegnato',
  in_standby: 'sospeso per assenza',
  sospeso: 'sospeso',
  completato_da_approvare: 'da approvare',
  completato: 'completato',
  da_pianificare: 'da pianificare',
  annullato: 'annullato'
};

function sospensionePerMaltempo(sospensioneCausa) {
  var c = String(sospensioneCausa || '').trim().toLowerCase();
  return c.indexOf('maltempo') === 0;
}

/**
 * @param {string} stato
 * @param {string} [sospensioneCausa]
 * @returns {string}
 */
export function formatFieldWorkspaceJobStatoLabel(stato, sospensioneCausa) {
  var st = String(stato || '').trim();
  if (!st) return '';
  if (st === 'sospeso' && sospensionePerMaltempo(sospensioneCausa)) {
    return 'rinviato';
  }
  if (Object.prototype.hasOwnProperty.call(STATO_LAVORO_TONY_LABEL, st)) {
    return STATO_LAVORO_TONY_LABEL[st];
  }
  return st.replace(/_/g, ' ');
}
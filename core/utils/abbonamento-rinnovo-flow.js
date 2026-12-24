/**
 * Decisioni del flusso di rinnovo Manodopera sulla pagina Abbonamento.
 * Nessuna pagina, nessun Firestore: solo scelte.
 *
 * @module core/utils/abbonamento-rinnovo-flow
 */

export const TITOLO_POPUP_RINNOVO = 'Manodopera non è più attiva';
export const TITOLO_POPUP_STORICO = 'Spostare i lavori nello storico?';
export const ETICHETTA_RINNOVA = 'Rinnova abbonamento';
export const ETICHETTA_RIATTIVA = 'Riattiva';
export const ETICHETTA_CONTINUA_SENZA = 'Continua senza rinnovare';
export const ETICHETTA_SPOSTA_STORICO = 'Sposta nello storico';
export const ETICHETTA_ANNULLA = 'Annulla';
export const MESSAGGIO_PAGAMENTO_NON_APERTO = 'Non riesco ad aprire il pagamento. Riprova tra poco.';

export const SCELTA_RINNOVA = 'rinnova';
export const SCELTA_CONTINUA_SENZA = 'continua_senza_rinnovare';
export const SCELTA_CHIUSURA = 'chiusura';

/**
 * Pacchetti di catalogo che comprendono Manodopera.
 * @type {ReadonlyArray<string>}
 */
export const PACCHETTI_CON_MANODOPERA = Object.freeze([
  'vigneto-operativo',
  'operativo-vigneto',
  'frutteto-operativo',
  'frutticoltore-campo',
  'conto-terzi-operativo',
  'operativo-completo',
  'gfv-completo'
]);

/**
 * @param {string} pacchettoId
 * @returns {boolean}
 */
export function pacchettoComprendeManodopera(pacchettoId) {
  return PACCHETTI_CON_MANODOPERA.indexOf(pacchettoId) >= 0;
}

/**
 * True solo se va mostrato il primo popup di rinnovo.
 * @param {{
 *   manodoperaAttivaOra?: boolean,
 *   manodoperaOsservataPrima?: boolean,
 *   disattivazioneFattaOraDallUtente?: boolean,
 *   giaGestitoInQuestaVisita?: boolean
 * }} input
 * @returns {boolean}
 */
export function servePropostaRinnovo(input = {}) {
  if (input.giaGestitoInQuestaVisita === true) return false;
  if (input.disattivazioneFattaOraDallUtente === true) return false;
  if (input.manodoperaAttivaOra === true) return false;
  return input.manodoperaOsservataPrima === true;
}

/**
 * Sceglie come rinnovare, nel primo caso valido.
 * @param {{
 *   piano?: string,
 *   addonRiattivabile?: { id: string, type?: string }|null,
 *   pacchettoRiconoscibile?: string|null
 * }} input
 * @returns {{
 *   azione: 'riattiva'|'pagamento',
 *   checkoutType: 'plan'|'module'|'bundle',
 *   catalogId: string,
 *   etichettaPulsante: string,
 *   addonType?: 'module'|'bundle'
 * }}
 */
export function scegliRinnovo(input = {}) {
  const addon = input.addonRiattivabile;
  if (addon && addon.id) {
    const addonType = addon.type === 'bundle' ? 'bundle' : 'module';
    return {
      azione: 'riattiva',
      checkoutType: addonType,
      catalogId: addon.id,
      etichettaPulsante: ETICHETTA_RIATTIVA,
      addonType: addonType
    };
  }
  if (input.piano === 'free') {
    return {
      azione: 'pagamento',
      checkoutType: 'plan',
      catalogId: 'base',
      etichettaPulsante: ETICHETTA_RINNOVA
    };
  }
  if (input.pacchettoRiconoscibile) {
    return {
      azione: 'pagamento',
      checkoutType: 'bundle',
      catalogId: input.pacchettoRiconoscibile,
      etichettaPulsante: ETICHETTA_RINNOVA
    };
  }
  return {
    azione: 'pagamento',
    checkoutType: 'module',
    catalogId: 'manodopera',
    etichettaPulsante: ETICHETTA_RINNOVA
  };
}

/**
 * @param {string|boolean|null|undefined} scelta
 * @returns {'pagamento'|'secondo_popup'|'ferma'}
 */
export function passoSuccessivoDopoScelta(scelta) {
  if (scelta === SCELTA_RINNOVA || scelta === true || scelta === 'riattiva') {
    return 'pagamento';
  }
  if (scelta === SCELTA_CONTINUA_SENZA || scelta === false) {
    return 'secondo_popup';
  }
  return 'ferma';
}

/**
 * Testo del primo popup, senza parole tecniche.
 * @param {{
 *   nomeAbbonamento?: string|null,
 *   tipoNome?: 'pacchetto'|'modulo'|null,
 *   riattivabile?: boolean,
 *   messaggioRiattivazione?: string|null,
 *   servePianoBase?: boolean
 * }} [input]
 * @returns {string}
 */
export function testoPopupRinnovo(input = {}) {
  const nome = input.nomeAbbonamento ? String(input.nomeAbbonamento).trim() : '';
  let apertura;
  if (nome && input.tipoNome === 'pacchetto') {
    apertura = 'Il pacchetto “' + nome + '” non è più attivo.';
  } else if (nome) {
    apertura = '“' + nome + '” non è più attivo.';
  } else {
    apertura = 'Il tuo abbonamento che comprende Manodopera è scaduto o è stato disattivato.';
  }
  let testo = apertura
    + ' Se rinnovi, continui a usare i lavori e le squadre come prima.'
    + ' Se non rinnovi, i lavori fatti con Manodopera verranno spostati nello storico del Diario:'
    + ' restano salvati, ma non potrai più lavorarci come adesso.';
  if (input.riattivabile) {
    testo += ' Puoi riattivarlo senza pagare di nuovo, fino alla data già pagata.';
    if (input.messaggioRiattivazione) {
      testo += ' ' + String(input.messaggioRiattivazione).trim();
    }
  }
  if (input.servePianoBase) {
    testo += ' Per rinnovare serve prima il piano Base.';
  }
  return testo;
}

/**
 * Testo del secondo popup.
 * @param {number} [lavoriAperti]
 * @param {string} [messaggioAperti]
 * @returns {string}
 */
export function testoPopupStorico(lavoriAperti, messaggioAperti) {
  let testo = 'I lavori fatti con Manodopera verranno spostati nello storico del Diario.'
    + ' Non viene cancellato niente: li ritrovi nello storico.';
  const n = Number(lavoriAperti) || 0;
  if (n > 0 && messaggioAperti) {
    testo += ' ' + String(messaggioAperti).trim();
  }
  return testo;
}

/**
 * Tutte le scritte nuove dei due popup, per i controlli sui testi.
 * @returns {string[]}
 */
export function scrittePopupRinnovo() {
  return [
    TITOLO_POPUP_RINNOVO,
    TITOLO_POPUP_STORICO,
    ETICHETTA_RINNOVA,
    ETICHETTA_RIATTIVA,
    ETICHETTA_CONTINUA_SENZA,
    ETICHETTA_SPOSTA_STORICO,
    ETICHETTA_ANNULLA,
    MESSAGGIO_PAGAMENTO_NON_APERTO,
    testoPopupRinnovo({}),
    testoPopupRinnovo({ nomeAbbonamento: 'GFV Completo', tipoNome: 'pacchetto' }),
    testoPopupRinnovo({ riattivabile: true, messaggioRiattivazione: 'Riattivazione gratuita fino al 31 marzo 2027.' }),
    testoPopupRinnovo({ servePianoBase: true }),
    testoPopupStorico(0),
    testoPopupStorico(2, 'Hai 2 lavori ancora aperti: chiudili o li vedrai solo in storico.')
  ];
}

/**
 * Taratura dell'irroratrice: suggerimento scadenza, avviso scaduta, campi da salvare.
 * Funzioni pure (nessun accesso a Firestore).
 *
 * @module modules/parco-macchine/lib/macchina-taratura
 */

export const CHIAVI_TARATURA = ['numeroAttestatoTaratura', 'scadenzaTaratura', 'centroProvaTaratura'];

export const ANNI_VALIDITA_TARATURA = 3;

function isoDaParti(anno, mese, giorno) {
  return `${anno}-${String(mese).padStart(2, '0')}-${String(giorno).padStart(2, '0')}`;
}

/**
 * Data del controllo + 3 anni, come suggerimento. Il 29 febbraio diventa 28 febbraio.
 * @param {string|null|undefined} dataControlloIso - YYYY-MM-DD
 * @returns {string} YYYY-MM-DD oppure '' se la data non è valida
 */
export function suggerisciScadenzaTaratura(dataControlloIso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dataControlloIso || '').trim());
  if (!m) return '';
  const anno = Number(m[1]) + ANNI_VALIDITA_TARATURA;
  const mese = Number(m[2]);
  let giorno = Number(m[3]);
  if (mese < 1 || mese > 12 || giorno < 1 || giorno > 31) return '';
  const ultimoGiorno = new Date(Date.UTC(anno, mese, 0)).getUTCDate();
  if (giorno > ultimoGiorno) giorno = ultimoGiorno;
  return isoDaParti(anno, mese, giorno);
}

function inData(valore) {
  if (valore == null || valore === '') return null;
  if (valore instanceof Date) return isNaN(valore.getTime()) ? null : valore;
  if (typeof valore.toDate === 'function') return valore.toDate();
  if (typeof valore === 'object' && typeof valore.seconds === 'number') return new Date(valore.seconds * 1000);
  const d = new Date(valore);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Vero se la scadenza taratura è prima di oggi (il giorno stesso non è ancora scaduta).
 * @param {{ scadenzaTaratura?: unknown }|null|undefined} macchina
 * @param {Date} [oggi]
 * @returns {boolean}
 */
export function taraturaScaduta(macchina, oggi = new Date()) {
  const scadenza = inData(macchina && macchina.scadenzaTaratura);
  if (!scadenza) return false;
  const s = new Date(scadenza.getFullYear(), scadenza.getMonth(), scadenza.getDate());
  const o = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
  return s < o;
}

/**
 * Campi taratura da salvare. Un campo vuoto si scrive (null) solo se la macchina lo aveva già,
 * così una macchina vecchia non riceve chiavi nuove.
 * @param {{ numeroAttestatoTaratura?: string, scadenzaTaratura?: string, centroProvaTaratura?: string }} valori
 * @param {Object|null|undefined} esistente - documento macchina già salvato
 * @param {(iso: string) => unknown} [inTimestamp] - conversione della data per Firestore
 * @returns {Object}
 */
export function campiTaraturaPerSalvataggio(valori, esistente, inTimestamp = (iso) => iso) {
  const v = valori || {};
  const out = {};
  for (const chiave of CHIAVI_TARATURA) {
    const testo = v[chiave] != null ? String(v[chiave]).trim() : '';
    if (testo) {
      out[chiave] = chiave === 'scadenzaTaratura' ? inTimestamp(testo) : testo;
    } else if (esistente && Object.prototype.hasOwnProperty.call(esistente, chiave)) {
      out[chiave] = null;
    }
  }
  return out;
}

/**
 * Giorni effettivi di un lavoro (inizio → oggi o data completamento/approvazione).
 * Non usa aggiornatoIl.
 * @module core/admin/js/lavoro-giorni-effettivi
 */

const MS_GIORNO = 1000 * 60 * 60 * 24;

const STATI_COMPLETATI = new Set(['completato', 'completato_da_approvare']);

/**
 * Normalizza a mezzanotte locale (Date, Timestamp Firestore, ISO string).
 * @param {*} value
 * @returns {Date|null}
 */
export function dataLavoroLikeToDateLocale(value) {
  if (value == null || value === '') return null;
  let d;
  if (value instanceof Date) {
    d = new Date(value.getTime());
  } else if (typeof value === 'object' && typeof value.toDate === 'function') {
    d = value.toDate();
  } else {
    d = new Date(value);
  }
  if (!d || Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
}

function oggiLocaleMezzanotte() {
  const oggi = new Date();
  oggi.setHours(0, 0, 0, 0);
  return oggi;
}

/**
 * @param {Object|null|undefined} lavoro
 * @returns {number|null} giorni inclusivi (min 1) o null se non calcolabile
 */
export function calcolaGiorniEffettiviLavoro(lavoro) {
  if (!lavoro) return null;

  const dataInizio = dataLavoroLikeToDateLocale(lavoro.dataInizio);
  if (!dataInizio) return null;

  let dataFine;
  const stato = lavoro.stato;

  if (STATI_COMPLETATI.has(stato)) {
    const completatoIl = dataLavoroLikeToDateLocale(lavoro.completatoIl);
    const approvatoIl = dataLavoroLikeToDateLocale(lavoro.approvatoIl);
    if (completatoIl) {
      dataFine = completatoIl;
    } else if (approvatoIl) {
      dataFine = approvatoIl;
    } else {
      return null;
    }
  } else {
    dataFine = oggiLocaleMezzanotte();
  }

  const giorni = Math.floor((dataFine - dataInizio) / MS_GIORNO) + 1;
  if (giorni <= 0) return null;
  return Math.max(1, giorni);
}

/**
 * Testo «Giorno X su Y previsto · ne restano N» oppure «In ritardo di N giorni»
 * (Gestione lavori / Caposquadra).
 * @param {number|null|undefined} giorniEffettivi
 * @param {number|null|undefined} durataPrevista
 * @returns {string}
 */
export function testoGiorniPrevistiLavoro(giorniEffettivi, durataPrevista) {
  if (giorniEffettivi == null || !durataPrevista) return '';
  const rimanenti = durataPrevista - giorniEffettivi;
  if (rimanenti < 0) {
    const ritardo = giorniEffettivi - durataPrevista;
    const unita = ritardo === 1 ? 'giorno' : 'giorni';
    return `In ritardo di ${ritardo} ${unita}`;
  }
  let testo = `Giorno ${giorniEffettivi} su ${durataPrevista} previsto`;
  if (rimanenti > 0) testo += ` · ne restano ${rimanenti}`;
  return testo;
}

/**
 * Se il sottotitolo dice «In ritardo di N giorni», il badge non può restare «In tempo» o «In anticipo».
 * @param {string|null|undefined} statoProgresso
 * @param {number|null|undefined} giorniEffettivi
 * @param {number|null|undefined} durataPrevista
 * @returns {string|null}
 */
export function statoProgressoCoerenteConCalendario(statoProgresso, giorniEffettivi, durataPrevista) {
  const durata = Number(durataPrevista);
  if (giorniEffettivi != null && Number.isFinite(durata) && durata > 0 && giorniEffettivi > durata) {
    return 'in_ritardo';
  }
  return statoProgresso || null;
}
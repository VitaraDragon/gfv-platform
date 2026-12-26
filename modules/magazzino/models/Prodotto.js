/**
 * Prodotto Model - Modello dati prodotto (Prodotti e Magazzino)
 * Anagrafica prodotti con giacenza; di norma si disattivano; eliminabili se senza movimenti.
 *
 * @module modules/magazzino/models/Prodotto
 */

import { Base } from '../../../core/models/Base.js';
import {
  CHIAVI_CONCIME,
  CHIAVI_TITOLI,
  isCategoriaConcime,
  normalizzaTipoConcime,
  normalizzaTitolo
} from '../services/concime-nutrienti.js';
import { arrotondaQuantita } from '../../../shared/js/formato-quantita.js';

export class Prodotto extends Base {
  /**
   * Costruttore Prodotto
   * @param {Object} data - Dati prodotto
   * @param {string} data.id - ID prodotto
   * @param {string} data.codice - Codice interno (opzionale)
   * @param {string} data.nome - Nome prodotto (obbligatorio)
   * @param {string} data.categoria - Categoria: fitofarmaci, fertilizzanti, materiale_impianto, ricambi, sementi, carburante, altro
   * @param {string} data.unitaMisura - Unità di misura: kg, L, pezzi, m, m2, confezione, sacchi, altro
   * @param {number} data.scortaMinima - Scorta minima per alert (opzionale, default 0)
   * @param {number} data.prezzoUnitario - Prezzo medio ponderato (€/unità) dalle entrate fatturate dell'anno (sola lettura in UI)
   * @param {number} data.prezzoMedioAnno - Anno di riferimento del prezzo medio (calendario)
   * @param {number} data.prezzoMedioN - Numero di entrate usate per il calcolo
   * @param {string} data.prezzoMedioAggiornatoAt - ISO timestamp ultimo ricalcolo
   * @param {number} data.giacenza - Giacenza corrente (aggiornata dai movimenti)
   * @param {number} data.dosaggioMin - Dosaggio minimo per ha (opzionale; unità = unitaMisura, es. kg/ha o L/ha)
   * @param {number} data.dosaggioMax - Dosaggio massimo per ha (opzionale; deve essere >= dosaggioMin)
   * @param {number} data.giorniCarenza - Giorni di carenza pre-raccolta (opzionale; es. 30)
   * @param {'organico'|'minerale'|null} [data.tipoConcime] - Solo fertilizzanti (Direttiva Nitrati)
   * @param {number|null} [data.titoloN] - Azoto N % (0–100), solo fertilizzanti
   * @param {number|null} [data.titoloP2O5] - Fosforo P2O5 % (0–100), solo fertilizzanti
   * @param {number|null} [data.titoloK2O] - Potassio K2O % (0–100), solo fertilizzanti
   */
  constructor(data = {}) {
    super(data);

    this.codice = data.codice || '';
    this.nome = data.nome || '';
    this.categoria = data.categoria || 'altro';
    this.unitaMisura = data.unitaMisura || 'pezzi';
    this.scortaMinima = data.scortaMinima !== undefined ? parseFloat(data.scortaMinima) : 0;
    this.prezzoUnitario = data.prezzoUnitario !== undefined && data.prezzoUnitario !== null && data.prezzoUnitario !== ''
      ? parseFloat(data.prezzoUnitario)
      : null;
    this.prezzoMedioAnno = data.prezzoMedioAnno != null && data.prezzoMedioAnno !== ''
      ? parseInt(data.prezzoMedioAnno, 10)
      : null;
    this.prezzoMedioN = data.prezzoMedioN != null && data.prezzoMedioN !== ''
      ? parseInt(data.prezzoMedioN, 10)
      : null;
    this.prezzoMedioAggiornatoAt = data.prezzoMedioAggiornatoAt || null;
    this.giacenza = data.giacenza !== undefined ? parseFloat(data.giacenza) : 0;
    if (Number.isFinite(this.giacenza)) {
      const arrotondata = arrotondaQuantita(this.giacenza, 3);
      this.giacenza = arrotondata == null ? this.giacenza : arrotondata;
    }
    // Range dosaggio: min e max per ha (es. 0,5–1 L/ha, 2–5 kg/ha). Retrocompatibilità: se esiste solo dosaggioConsigliato, usalo per entrambi.
    const dMin = data.dosaggioMin !== undefined && data.dosaggioMin !== '' ? parseFloat(data.dosaggioMin) : null;
    const dMax = data.dosaggioMax !== undefined && data.dosaggioMax !== '' ? parseFloat(data.dosaggioMax) : null;
    const dCons = data.dosaggioConsigliato !== undefined && data.dosaggioConsigliato !== '' ? parseFloat(data.dosaggioConsigliato) : null;
    this.dosaggioMin = dMin ?? (dCons != null ? dCons : null);
    this.dosaggioMax = dMax ?? (dCons != null ? dCons : null);
    this.giorniCarenza = data.giorniCarenza !== undefined && data.giorniCarenza !== '' ? parseInt(data.giorniCarenza, 10) : null;
    this.numeroRegistrazione = data.numeroRegistrazione != null && String(data.numeroRegistrazione).trim()
      ? String(data.numeroRegistrazione).trim()
      : null;
    this.principioAttivo = data.principioAttivo != null && String(data.principioAttivo).trim()
      ? String(data.principioAttivo).trim()
      : null;
    this.titolare = data.titolare != null && String(data.titolare).trim()
      ? String(data.titolare).trim()
      : null;
    this.fonteScheda = data.fonteScheda != null && String(data.fonteScheda).trim()
      ? String(data.fonteScheda).trim()
      : null;
    this.dataLetturaScheda = data.dataLetturaScheda || null;
    this.confermeSpecie = data.confermeSpecie && typeof data.confermeSpecie === 'object' ? data.confermeSpecie : {};
    this.letturaSchedaStato = data.letturaSchedaStato || null;
    this.letturaSchedaMotivo = data.letturaSchedaMotivo || null;
    this.letturaSchedaAggiornataAt = data.letturaSchedaAggiornataAt || null;
    this.letturaSchedaRichiestaAt = data.letturaSchedaRichiestaAt || null;
    this.letturaSchedaCompletaAt = data.letturaSchedaCompletaAt || null;
    this.controlloSchedaAt = data.controlloSchedaAt || null;
    this.statoAmministrativoScheda = data.statoAmministrativoScheda || null;
    this.dataVariazioneScheda = data.dataVariazioneScheda != null ? String(data.dataVariazioneScheda) : null;
    this.note = data.note || '';
    this.attivo = data.attivo !== undefined ? !!data.attivo : true;
    /** Tony Occhi — anagrafica creata in automatico, da completare in magazzino */
    this.daCompletare = data.daCompletare === true;
    // Concimi: assenti nel documento → undefined, così non compaiono nel salvataggio
    this.tipoConcime = Object.prototype.hasOwnProperty.call(data, 'tipoConcime')
      ? normalizzaTipoConcime(data.tipoConcime)
      : undefined;
    for (const chiave of CHIAVI_TITOLI) {
      this[chiave] = Object.prototype.hasOwnProperty.call(data, chiave)
        ? normalizzaTitolo(data[chiave])
        : undefined;
    }
  }

  /**
   * Valida dati prodotto
   * @returns {Object} { valid: boolean, errors: Array<string> }
   */
  validate() {
    const errors = [];

    if (!this.nome || this.nome.trim().length === 0) {
      errors.push('Nome prodotto obbligatorio');
    }

    if (this.nome && this.nome.trim().length > 200) {
      errors.push('Nome prodotto non può superare 200 caratteri');
    }

    if (this.scortaMinima < 0) {
      errors.push('Scorta minima non può essere negativa');
    }

    if (this.prezzoUnitario !== null && this.prezzoUnitario < 0) {
      errors.push('Prezzo unitario non può essere negativo');
    }

    if (this.dosaggioMin !== null && this.dosaggioMin < 0) {
      errors.push('Dosaggio minimo non può essere negativo');
    }
    if (this.dosaggioMax !== null && this.dosaggioMax < 0) {
      errors.push('Dosaggio massimo non può essere negativo');
    }
    if (this.dosaggioMin != null && this.dosaggioMax != null && this.dosaggioMin > this.dosaggioMax) {
      errors.push('Dosaggio massimo deve essere >= dosaggio minimo');
    }

    if (this.giorniCarenza !== null && this.giorniCarenza < 0) {
      errors.push('Giorni di carenza non possono essere negativi');
    }

    const cat = String(this.categoria || '').trim().toLowerCase();
    const richiedeDos = !this.daCompletare && (cat === 'fitofarmaci' || cat === 'fertilizzanti');
    const richiedeCar = !this.daCompletare && cat === 'fitofarmaci';
    if (richiedeDos) {
      if (this.dosaggioMin == null || !Number.isFinite(this.dosaggioMin)) {
        errors.push('Dosaggio minimo obbligatorio per fitofarmaci e fertilizzanti');
      }
      if (this.dosaggioMax == null || !Number.isFinite(this.dosaggioMax)) {
        errors.push('Dosaggio massimo obbligatorio per fitofarmaci e fertilizzanti');
      }
    }
    if (richiedeCar && (this.giorniCarenza == null || !Number.isFinite(this.giorniCarenza))) {
      errors.push('Giorni di carenza obbligatori per i fitofarmaci');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Converte modello in formato Firestore
   * @returns {Object} Oggetto pronto per Firestore
   */
  toFirestore() {
    const data = super.toFirestore();
    if (!isCategoriaConcime(this.categoria)) {
      for (const chiave of CHIAVI_CONCIME) delete data[chiave];
    }
    return data;
  }

  /**
   * Verifica se prodotto è sotto scorta minima
   * @returns {boolean}
   */
  isSottoScortaMinima() {
    if (this.scortaMinima == null || this.scortaMinima <= 0) return false;
    return this.giacenza < this.scortaMinima;
  }

  /**
   * Giacenza sotto zero, indipendente dalla soglia minima.
   * I filtri UI restano su isSottoScortaMinima; briefing e Tony usano anche questo flag.
   * @returns {boolean}
   */
  isGiacenzaNegativa() {
    const g = Number(this.giacenza);
    return Number.isFinite(g) && g < 0;
  }

  /**
   * Verifica se prodotto è attivo
   * @returns {boolean}
   */
  isAttivo() {
    return this.attivo === true;
  }
}

export default Prodotto;

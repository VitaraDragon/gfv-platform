/**
 * Lavoro Model - Modello dati lavoro
 * Gestisce dati lavoro con assegnazione flessibile (caposquadra O operaio diretto) e terreno
 * 
 * @module core/models/Lavoro
 */

import { Base } from './Base.js';
import { dateToTimestamp, timestampToDate } from '../services/firebase-service.js';

export class Lavoro extends Base {
  /**
   * Costruttore Lavoro
   * @param {Object} data - Dati lavoro
   * @param {string} data.id - ID lavoro
   * @param {string} data.nome - Nome lavoro (obbligatorio)
   * @param {string} data.terrenoId - ID terreno (obbligatorio)
   * @param {string} data.caposquadraId - ID caposquadra (opzionale, per lavori di squadra)
   * @param {string} data.operaioId - ID operaio (opzionale, per lavori autonomi)
   * @param {string} data.tipoLavoro - Tipo lavoro (es. "Potatura", "Vendemmia", "Trattamento") - obbligatorio
   * @param {Date|string} data.dataInizio - Data inizio lavoro (obbligatorio)
   * @param {number} data.durataPrevista - Durata prevista in giorni (obbligatorio)
   * @param {string} data.stato - Stato lavoro: "assegnato" | "in_corso" | "completato" | "annullato" (default: "assegnato")
   * @param {string} data.note - Note opzionali
   * @param {string} data.creatoDa - ID utente che ha creato il lavoro
   * @param {Date|Timestamp} data.creatoIl - Data creazione (alias createdAt)
   * @param {Date|Timestamp} data.aggiornatoIl - Data ultimo aggiornamento (alias updatedAt)
   * 
   * Campi Parco Macchine (opzionali, solo se modulo Parco Macchine attivo):
   * @param {string} data.macchinaId - ID macchina assegnata (opzionale)
   * @param {string} data.attrezzoId - ID attrezzo assegnato (opzionale)
   * @param {string} data.operatoreMacchinaId - ID operaio che usa la macchina (opzionale)
   * 
   * Dati derivati (calcolati automaticamente, non modificabili direttamente):
   * @param {number} data.superficieTotaleLavorata - Superficie totale lavorata (ha)
   * @param {number} data.superficieRimanente - Superficie rimanente (ha)
   * @param {number} data.percentualeCompletamento - Percentuale completamento (0-100)
   * @param {number} data.giorniEffettivi - Giorni passati dall'inizio
   * @param {string} data.statoProgresso - "in_anticipo" | "in_tempo" | "in_ritardo"
   */
  constructor(data = {}) {
    super(data);
    
    this.nome = data.nome || '';
    this.terrenoId = data.terrenoId || null;
    
    // ASSEGNAZIONE FLESSIBILE: O caposquadra O operaio diretto (mutualmente esclusivi)
    this.caposquadraId = data.caposquadraId || null;    // Per lavori di squadra
    this.operaioId = data.operaioId || null;            // Per lavori autonomi
    
    this.tipoLavoro = data.tipoLavoro || '';
    this.tipoLavoroId = data.tipoLavoroId || null;
    
    // Campi Conto Terzi (opzionali)
    this.clienteId = data.clienteId || null;        // Se presente → lavoro conto terzi
    this.preventivoId = data.preventivoId || null;  // Se creato da preventivo accettato
    
    // Campo Vigneto (opzionale)
    this.pianificazioneId = data.pianificazioneId || null;  // Se creato da pianificazione impianto confermata
    
    // Campi Parco Macchine (opzionali)
    this.macchinaId = data.macchinaId || null;
    this.attrezzoId = data.attrezzoId || null;
    this.operatoreMacchinaId = data.operatoreMacchinaId || null;
    
    // Gestione dataInizio (converte Timestamp Firestore in Date se necessario)
    this.dataInizio = data.dataInizio ? timestampToDate(data.dataInizio) : null;
    
    this.durataPrevista = data.durataPrevista !== undefined 
      ? parseInt(data.durataPrevista) 
      : null;
    
    // Stato lavoro: "da_pianificare" | "assegnato" | "in_corso" | "completato" | "annullato"
    this.stato = data.stato || 'assegnato';
    
    this.note = data.note || '';
    this.creatoDa = data.creatoDa || null;
    
    // Dati derivati (calcolati automaticamente, non modificabili direttamente)
    this.superficieTotaleLavorata = data.superficieTotaleLavorata !== undefined 
      ? parseFloat(data.superficieTotaleLavorata) 
      : 0;
    this.superficieRimanente = data.superficieRimanente !== undefined 
      ? parseFloat(data.superficieRimanente) 
      : null;
    /** Ettari da completare su questo lavoro di ripresa (quota residua del padre). */
    this.superficieRipresaHa = data.superficieRipresaHa !== undefined && data.superficieRipresaHa !== null
      ? parseFloat(data.superficieRipresaHa)
      : null;
    this.percentualeCompletamento = data.percentualeCompletamento !== undefined 
      ? parseFloat(data.percentualeCompletamento) 
      : 0;
    this.giorniEffettivi = data.giorniEffettivi !== undefined 
      ? parseInt(data.giorniEffettivi) 
      : 0;
    this.statoProgresso = data.statoProgresso || null; // "in_anticipo" | "in_tempo" | "in_ritardo"

    /** Collegamento tra segmenti: nuovo lavoro di ripresa punta al lavoro sospeso chiuso */
    this.ripresaDaLavoroId = data.ripresaDaLavoroId || null;
    /** Primo lavoro della catena (ripresa multipla); assente = questo documento è la radice */
    this.lavoroRadiceId = data.lavoroRadiceId || null;
    /** Lavoro sospeso chiuso automaticamente quando la ripresa collegata è completata */
    this.completatoTramiteRipresaId = data.completatoTramiteRipresaId || null;
    /** Ettari già svolti sul padre prima della chiusura da ripresa (anche 0). */
    this.superficieEseguitaPrimaRipresa = data.superficieEseguitaPrimaRipresa !== undefined
      && data.superficieEseguitaPrimaRipresa !== null
      ? parseFloat(data.superficieEseguitaPrimaRipresa)
      : null;
    this.sospensioneCausa = data.sospensioneCausa != null ? String(data.sospensioneCausa) : '';
    this.sospensioneIl = data.sospensioneIl ? timestampToDate(data.sospensioneIl) : null;

    /** Standby per assenza personale (distinto da sospeso/guasto) */
    this.standbyStatoPrecedente = data.standbyStatoPrecedente || null;
    this.standbyCausa = data.standbyCausa || null;
    this.standbyAssenzaId = data.standbyAssenzaId || null;
    this.standbyOperaioId = data.standbyOperaioId || null;
    this.standbyDaIl = data.standbyDaIl ? timestampToDate(data.standbyDaIl) : null;
    this.standbyNota = data.standbyNota != null ? String(data.standbyNota) : '';
    this.standbyGiornoKey = data.standbyGiornoKey || null;
    this.standbyRipristinatoDa = data.standbyRipristinatoDa || null;
    this.standbyRipristinatoIl = data.standbyRipristinatoIl
      ? timestampToDate(data.standbyRipristinatoIl)
      : null;

    /** Operaio assente (storico dopo conferma + sostituto) */
    this.assenzaOperaioAssenteId = data.assenzaOperaioAssenteId || null;
    /** Sostituto scelto dal manager dopo assenza (lavoro autonomo: può aggiornare anche operaioId) */
    this.assenzaSostitutoOperaioId = data.assenzaSostitutoOperaioId || null;
    this.assenzaSostitutoDa = data.assenzaSostitutoDa || null;
    this.assenzaSostitutoIl = data.assenzaSostitutoIl
      ? timestampToDate(data.assenzaSostitutoIl)
      : null;

    /**
     * Roster giornaliero / sostituzioni (non modifica Squadra.operai).
     * Shape: { [giornoKey]: {
     *   partecipazioni: [{ operaioId, stato, origine, ... }],
     *   materializzatoIl, materializzatoDa,
     *   assenti[], sostituzioni[], prestitiUscita[]  // audit / compat
     * } }
     */
    this.equipaggioGiorno =
      data.equipaggioGiorno && typeof data.equipaggioGiorno === 'object'
        ? data.equipaggioGiorno
        : null;

    /** Meta prestito manodopera (lavoro di origine quando qualcuno è spostato altrove) */
    this.manodoperaPrestata =
      data.manodoperaPrestata && typeof data.manodoperaPrestata === 'object'
        ? data.manodoperaPrestata
        : null;

    /** Policy prestito / ranking shortlist (tenant) */
    this.prioritaOperativa = data.prioritaOperativa || data.priorita || null;
    this.sospendibile = data.sospendibile === true;
    this.ritardabile = data.ritardabile === true;

    /** Snapshot costi (opzionale, es. da aggregazioni) — usato come fallback in prefill registro trattamenti/concimazioni */
    this.costi = data.costi && typeof data.costi === 'object' ? data.costi : null;

    /** Miscela prevista del trattamento: dosi, acqua, e botte se l'attrezzo ha i quintali. */
    this.miscelaPrevista = data.miscelaPrevista && typeof data.miscelaPrevista === 'object' ? data.miscelaPrevista : null;
    /** Giorno in cui il lavoro è stato chiuso, se c'è. La carenza della raccolta lo preferisce alla data di inizio. */
    this.completatoIl = data.completatoIl ? timestampToDate(data.completatoIl) : null;
    this.approvatoIl = data.approvatoIl ? timestampToDate(data.approvatoIl) : null;
    this.registroAvvisi = Array.isArray(data.registroAvvisi) ? data.registroAvvisi.map((v) => String(v)) : [];
    const conformita = data.conformitaPianificazione;
    this.conformitaPianificazione = conformita && typeof conformita === 'object'
      ? {
        colore: conformita.colore ? String(conformita.colore) : null,
        confermatoIl: conformita.confermatoIl || null
      }
      : null;
    
    // Alias per compatibilità
    this.creatoIl = this.createdAt;
    this.aggiornatoIl = this.updatedAt;
  }
  
  /**
   * Valida dati lavoro
   * @returns {Object} { valid: boolean, errors: Array<string> }
   */
  validate() {
    const errors = [];
    
    if (!this.nome || this.nome.trim().length === 0) {
      errors.push('Nome lavoro obbligatorio');
    }
    
    if (this.nome && this.nome.trim().length < 3) {
      errors.push('Nome lavoro deve essere di almeno 3 caratteri');
    }
    
    if (this.nome && this.nome.trim().length > 100) {
      errors.push('Nome lavoro non può superare 100 caratteri');
    }
    
    if (!this.terrenoId) {
      errors.push('Terreno obbligatorio');
    }
    
    // VALIDAZIONE ASSEGNAZIONE FLESSIBILE: opzionale (richiesta solo se modulo Manodopera attivo)
    // Se almeno uno è presente, verifica che non siano entrambi presenti (mutualmente esclusivi)
    if (this.caposquadraId && this.operaioId) {
      errors.push('Un lavoro non può essere assegnato sia a un caposquadra che a un operaio diretto');
    }
    
    // Nota: L'assegnazione (caposquadraId o operaioId) è opzionale per supportare modalità semplificata
    // senza modulo Manodopera. La validazione dell'assegnazione obbligatoria viene fatta a livello UI
    // quando il modulo Manodopera è attivo.
    
    if (!this.tipoLavoro || this.tipoLavoro.trim().length === 0) {
      errors.push('Tipo lavoro obbligatorio');
    }
    
    if (!this.dataInizio) {
      errors.push('Data inizio obbligatoria');
    }
    
    if (this.dataInizio && this.dataInizio instanceof Date) {
      // Verifica che data non sia nel passato remoto (più di 1 anno fa)
      const unAnnoFa = new Date();
      unAnnoFa.setFullYear(unAnnoFa.getFullYear() - 1);
      if (this.dataInizio < unAnnoFa) {
        errors.push('Data inizio non può essere più di un anno fa');
      }
    }
    
    if (this.durataPrevista === null || this.durataPrevista === undefined) {
      errors.push('Durata prevista obbligatoria');
    }
    
    if (this.durataPrevista !== null && this.durataPrevista < 1) {
      errors.push('Durata prevista deve essere almeno 1 giorno');
    }
    
    if (this.durataPrevista !== null && this.durataPrevista > 365) {
      errors.push('Durata prevista non può superare 365 giorni');
    }
    
    const statiValidi = [
      'da_pianificare',
      'assegnato',
      'in_corso',
      'in_standby',
      'sospeso',
      'completato',
      'completato_da_approvare',
      'annullato'
    ];
    if (this.stato && !statiValidi.includes(this.stato)) {
      errors.push(`Stato non valido. Stati validi: ${statiValidi.join(', ')}`);
    }
    
    return {
      valid: errors.length === 0,
      errors
    };
  }
  
  /**
   * Calcola data fine prevista
   * @returns {Date|null} Data fine prevista o null se dataInizio non valida
   */
  getDataFinePrevista() {
    if (!this.dataInizio || !this.durataPrevista) {
      return null;
    }
    
    const dataFine = new Date(this.dataInizio);
    dataFine.setDate(dataFine.getDate() + this.durataPrevista - 1); // -1 perché il primo giorno conta
    return dataFine;
  }
  
  /**
   * Verifica se lavoro è completato
   * @returns {boolean} true se lavoro è completato
   */
  isCompletato() {
    return this.stato === 'completato';
  }
  
  /**
   * Verifica se lavoro è annullato
   * @returns {boolean} true se lavoro è annullato
   */
  isAnnullato() {
    return this.stato === 'annullato';
  }
  
  /**
   * Verifica se lavoro è attivo (non completato e non annullato)
   * @returns {boolean} true se lavoro è attivo
   */
  isAttivo() {
    return !this.isCompletato() && !this.isAnnullato();
  }
  
  /**
   * Verifica se lavoro è assegnato a una squadra (tramite caposquadra)
   * @returns {boolean} true se è lavoro di squadra
   */
  isLavoroSquadra() {
    return !!this.caposquadraId && !this.operaioId;
  }
  
  /**
   * Verifica se lavoro è assegnato direttamente a un operaio (lavoro autonomo)
   * @returns {boolean} true se è lavoro autonomo
   */
  isLavoroAutonomo() {
    return !!this.operaioId && !this.caposquadraId;
  }
  
  /**
   * Ottieni tipo assegnazione formattato per visualizzazione
   * @returns {string} "Squadra" | "Autonomo"
   */
  getTipoAssegnazione() {
    if (this.isLavoroSquadra()) {
      return 'Squadra';
    } else if (this.isLavoroAutonomo()) {
      return 'Autonomo';
    }
    return 'Non assegnato';
  }
  
  /**
   * Ottieni stato formattato per visualizzazione
   * @returns {string} Stato formattato
   */
  getStatoFormattato() {
    const causa = this.sospensioneCausa;
    if (this.stato === 'sospeso') {
      const maltempo = String(causa || '').trim().toLowerCase().startsWith('maltempo');
      return maltempo ? '🌧️ Rinviato' : '⏸️ Sospeso';
    }
    const statiFormattati = {
      'da_pianificare': '📝 Da pianificare',
      'assegnato': '📋 Assegnato',
      'in_corso': '🔄 In corso',
      'in_standby': '⏸️ Sospeso per assenza',
      'completato': '✅ Completato',
      'completato_da_approvare': '⏳ In attesa approvazione',
      'annullato': '❌ Annullato'
    };
    return statiFormattati[this.stato] || this.stato;
  }
  
  /**
   * Verifica se lavoro è conto terzi
   * @returns {boolean} true se lavoro è conto terzi
   */
  isContoTerzi() {
    return !!this.clienteId;
  }
  
  /**
   * Ottieni stato progresso formattato per visualizzazione
   * @returns {string} Stato progresso formattato
   */
  getStatoProgressoFormattato() {
    if (!this.statoProgresso) {
      return '⏳ Non disponibile';
    }

    const completato = this.stato === 'completato' || this.stato === 'completato_da_approvare';
    if (this.statoProgresso === 'in_ritardo' && completato) {
      return 'Completato in ritardo';
    }

    const statiFormattati = {
      'in_anticipo': '🟢 In anticipo',
      'in_tempo': '🟡 In tempo',
      'in_ritardo': '🔴 In ritardo'
    };
    return statiFormattati[this.statoProgresso] || this.statoProgresso;
  }
  
  /**
   * Converte modello in formato Firestore
   * @returns {Object} Oggetto pronto per Firestore
   */
  toFirestore() {
    const data = super.toFirestore();
    
    // Converti dataInizio in Timestamp se è Date
    if (this.dataInizio instanceof Date) {
      data.dataInizio = dateToTimestamp(this.dataInizio);
    }
    if (this.sospensioneIl instanceof Date) {
      data.sospensioneIl = dateToTimestamp(this.sospensioneIl);
    }
    if (this.standbyDaIl instanceof Date) {
      data.standbyDaIl = dateToTimestamp(this.standbyDaIl);
    }
    if (this.standbyRipristinatoIl instanceof Date) {
      data.standbyRipristinatoIl = dateToTimestamp(this.standbyRipristinatoIl);
    }
    if (this.assenzaSostitutoIl instanceof Date) {
      data.assenzaSostitutoIl = dateToTimestamp(this.assenzaSostitutoIl);
    }
    if (this.completatoIl instanceof Date) data.completatoIl = dateToTimestamp(this.completatoIl);
    else delete data.completatoIl;
    if (this.approvatoIl instanceof Date) data.approvatoIl = dateToTimestamp(this.approvatoIl);
    else delete data.approvatoIl;

    // Rimuovi dati derivati se sono null o 0 (verranno ricalcolati)
    // Mantieni solo quelli già calcolati se presenti
    if (data.superficieTotaleLavorata === 0) {
      delete data.superficieTotaleLavorata;
    }
    if (data.superficieRimanente === null) {
      delete data.superficieRimanente;
    }
    if (data.superficieRipresaHa === null || !Number.isFinite(data.superficieRipresaHa)) {
      delete data.superficieRipresaHa;
    }
    if (data.superficieEseguitaPrimaRipresa === null || !Number.isFinite(data.superficieEseguitaPrimaRipresa)) {
      delete data.superficieEseguitaPrimaRipresa;
    }
    if (data.percentualeCompletamento === 0) {
      delete data.percentualeCompletamento;
    }
    if (data.giorniEffettivi === 0) {
      delete data.giorniEffettivi;
    }
    if (!data.statoProgresso) {
      delete data.statoProgresso;
    }
    
    return data;
  }
}

export default Lavoro;


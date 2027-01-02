/**
 * TrattamentoFrutteto Model - Modello dati trattamento frutteto
 * Gestisce registrazione trattamenti fitosanitari con calcolo costi e giorni di carenza (allineato a TrattamentoVigneto)
 *
 * @module modules/frutteto/models/TrattamentoFrutteto
 */

import { Base } from '../../../core/models/Base.js';
import { campiConfermaRiga, numeroFinito } from '../../../shared/js/registro-trattamenti.js';
import { assegnaCampiUeAgea } from '../../../shared/js/trattamenti-campi-fase3.js';

export class TrattamentoFrutteto extends Base {
  /**
   * Costruttore TrattamentoFrutteto
   * @param {Object} data - Dati trattamento
   */
  constructor(data = {}) {
    super(data);

    this.fruttetoId = data.fruttetoId || null;
    this.lavoroId = data.lavoroId || null;
    this.attivitaId = data.attivitaId || null;
    this.data = data.data || null;
    this.prodotto = data.prodotto || '';
    this.dosaggio = data.dosaggio || '';
    if (Array.isArray(data.prodotti) && data.prodotti.length > 0) {
      this.prodotti = data.prodotti.map(r => ({
        prodottoId: r.prodottoId || null,
        prodotto: r.prodotto != null ? String(r.prodotto) : '',
        dosaggio: numeroFinito(r.dosaggio),
        unitaDosaggio: r.unitaDosaggio || null,
        quantita: numeroFinito(r.quantita),
        costo: numeroFinito(r.costo),
        principioAttivo: r.principioAttivo || null,
        fonteScheda: r.fonteScheda || null,
        dataLetturaScheda: r.dataLetturaScheda || null,
        ...campiConfermaRiga(r)
      }));
    } else {
      const costoProdottoVal = numeroFinito(data.costoProdotto);
      this.prodotti = [{
        prodottoId: null,
        prodotto: data.prodotto || '',
        dosaggio: data.dosaggio != null && data.dosaggio !== '' ? parseFloat(data.dosaggio) : (typeof data.dosaggio === 'string' ? null : data.dosaggio),
        unitaDosaggio: null,
        quantita: null,
        costo: costoProdottoVal
      }];
    }
    this.tipoTrattamento = data.tipoTrattamento || '';

    this.condizioniMeteo = data.condizioniMeteo || null;
    this.temperatura = data.temperatura !== undefined ? parseFloat(data.temperatura) : null;
    this.umidita = data.umidita !== undefined ? parseFloat(data.umidita) : null;
    this.velocitaVento = data.velocitaVento !== undefined ? parseFloat(data.velocitaVento) : null;

    this.operatore = data.operatore || null;
    this.macchinaId = data.macchinaId || null;
    this.superficieTrattata = numeroFinito(data.superficieTrattata);
    this.superficieDaAnagrafeTerreno = data.superficieDaAnagrafeTerreno === true;
    this.poligonoTrattamento = Array.isArray(data.poligonoTrattamento) ? data.poligonoTrattamento : null;

    this.costoProdotto = data.costoProdotto !== undefined ? parseFloat(data.costoProdotto) : null;
    this.costoManodopera = data.costoManodopera !== undefined ? parseFloat(data.costoManodopera) : 0;
    this.costoMacchina = data.costoMacchina !== undefined ? parseFloat(data.costoMacchina) : 0;
    this.costoTotale = data.costoTotale !== undefined ? parseFloat(data.costoTotale) : 0;

    this.giorniCarenza = data.giorniCarenza !== undefined ? parseInt(data.giorniCarenza) : null;
    this.acquaEttolitriPerEttaro = numeroFinito(data.acquaEttolitriPerEttaro);
    this.acquaEttolitriTotali = numeroFinito(data.acquaEttolitriTotali);
    this.capacitaBotteHl = numeroFinito(data.capacitaBotteHl != null ? data.capacitaBotteHl : data.capacitaBotteQuintali);
    this.specieUsata = data.specieUsata || null;
    this.dataRaccoltaMinima = data.dataRaccoltaMinima || null;

    this.parcella = data.parcella || null;
    assegnaCampiUeAgea(this, data);
    this.note = data.note || '';

    /** Copertura del terreno: `completa` | `parziale` | `non_dichiarata` */
    const cop = data.coperturaTerreno;
    this.coperturaTerreno = cop === 'completa' || cop === 'parziale' || cop === 'non_dichiarata' ? cop : 'non_dichiarata';
    /** Opzionale: ID trattamento precedente (stesso frutteto) */
    this.prosegueDaTrattamentoId = data.prosegueDaTrattamentoId || null;

    /** ID documenti in `movimentiMagazzino` creati dallo scarico automatico (sincronizzati al salvataggio) */
    this.magazzinoMovimentoIds = Array.isArray(data.magazzinoMovimentoIds)
      ? data.magazzinoMovimentoIds.filter(Boolean)
      : [];
    /** Impostata quando lo scarico viene eliminato da Magazzino → Movimenti (nota «Scarico stornato da Movimenti») */
    this.magazzinoScaricoStornatoIl = data.magazzinoScaricoStornatoIl || null;
  }

  validate() {
    const errors = [];
    const fromLavoroAttivita = this.lavoroId || this.attivitaId;
    if (!this.fruttetoId || String(this.fruttetoId).trim().length === 0) errors.push('Frutteto obbligatorio');
    if (!this.data) errors.push('Data trattamento obbligatoria');
    if (!fromLavoroAttivita) {
      if (!this.prodotti || this.prodotti.length === 0) errors.push('Aggiungi almeno una riga prodotto');
      else {
        this.prodotti.forEach((r, i) => {
          if (!r.prodotto || String(r.prodotto).trim().length === 0) errors.push(`Riga prodotto ${i + 1}: Prodotto obbligatorio`);
          if (r.dosaggio == null || (typeof r.dosaggio === 'number' && isNaN(r.dosaggio)) || r.dosaggio < 0) errors.push(`Riga prodotto ${i + 1}: Dosaggio obbligatorio e ≥ 0`);
          if (r.costo != null && r.costo < 0) errors.push(`Riga prodotto ${i + 1}: Costo non negativo`);
        });
      }
    }
    if (!this.tipoTrattamento || this.tipoTrattamento.trim().length === 0) {
      if (!fromLavoroAttivita) errors.push('Tipo trattamento obbligatorio');
    } else {
      const tipiValidi = ['antifungino', 'insetticida', 'acaricida', 'fertilizzante', 'altro'];
      if (!tipiValidi.includes(this.tipoTrattamento)) errors.push(`Tipo trattamento deve essere uno tra: ${tipiValidi.join(', ')}`);
    }
    if (!fromLavoroAttivita && (!this.operatore || String(this.operatore).trim().length === 0)) errors.push('Operatore obbligatorio');
    if (!fromLavoroAttivita && (this.superficieTrattata === null || this.superficieTrattata <= 0)) errors.push('Superficie trattata obbligatoria e maggiore di zero');
    if (this.temperatura !== null && (this.temperatura < -50 || this.temperatura > 50)) errors.push('Temperatura deve essere tra -50 e 50 °C');
    if (this.umidita !== null && (this.umidita < 0 || this.umidita > 100)) errors.push('Umidità relativa deve essere tra 0 e 100%');
    if (this.velocitaVento !== null && this.velocitaVento < 0) errors.push('Velocità vento non può essere negativa');
    return { valid: errors.length === 0, errors };
  }

  calcolaCostoTotale() {
    const totProdotti = (this.prodotti && this.prodotti.length) ? this.prodotti.reduce((s, r) => s + (Number(r.costo) || 0), 0) : (Number(this.costoProdotto) || 0);
    return totProdotti + this.costoManodopera + this.costoMacchina;
  }

  calcolaDataRaccoltaMinima() {
    if (!this.data || !this.giorniCarenza || this.giorniCarenza <= 0) return null;
    const dataTrattamento = this.data instanceof Date ? this.data : new Date(this.data.toDate ? this.data.toDate() : this.data);
    const dataMinima = new Date(dataTrattamento);
    dataMinima.setDate(dataMinima.getDate() + this.giorniCarenza);
    return dataMinima;
  }

  aggiornaCalcoli() {
    this.costoTotale = this.calcolaCostoTotale();
    this.dataRaccoltaMinima = this.calcolaDataRaccoltaMinima();
  }

  getTipoFormattato() {
    const tipiFormattati = {
      antifungino: '🦠 Antifungino',
      insetticida: '🐛 Insetticida',
      acaricida: '🕷️ Acaricida',
      fertilizzante: '🌱 Fertilizzante',
      altro: '📦 Altro'
    };
    return tipiFormattati[this.tipoTrattamento] || this.tipoTrattamento;
  }
}

export default TrattamentoFrutteto;

/**
 * Trattamento fitosanitario collegato a un lavoro o a un'attività di diario
 * e a una campagna orticole. Stesso flusso del vigneto: la riga nasce dal lavoro,
 * qui si completano prodotto, dose e costo.
 *
 * @module modules/orticole/models/OrticolaTrattamento
 */

import { campiConfermaRiga, numeroFinito } from '../../../shared/js/registro-trattamenti.js';
import { assegnaCampiUeAgea, assegnaParcellaOpzionale, omettiUndefined } from '../../../shared/js/trattamenti-campi-fase3.js';
import { messaggiDoseFuoriProdotti } from '../../../shared/js/registro-trattamenti-conformita.js';
import { etichettaTerrenoStorico } from '../../../shared/js/terreno-archivio.js';
import { dataIsoLavorazione, isLavorazioneDiFilare } from './OrticolaLavorazione.js';
import { cicliAttiviPerTerrenoData, defaultCampagnaLabel } from './OrticolaCampagna.js';
import { intervalloCampagna } from './OrticolaSpese.js';
import { TIPI_LAVORO_PREDEFINITI } from '../../../core/config/app-catalog-seed-data.js';
import { campiLavoroPerRigaRegistro, lavoroAmmessoInVistaEseguita } from '../../../shared/js/riga-registro-da-lavoro.js';

export const TRATTAMENTO_UNITA = ['kg/ha', 'l/ha', 'kg', 'l'];

export function nomiSeedCategoriaCampo(codice) {
  const root = String(codice || '').toLowerCase();
  const escludiFilare = root !== 'concimazione' && root !== 'trattamenti';
  return TIPI_LAVORO_PREDEFINITI
    .filter((tipo) => {
      const sotto = String(tipo.sottocategoriaCodice || '').toLowerCase();
      const cat = String(tipo.categoriaCodice || '').toLowerCase();
      return sotto === root || sotto.startsWith(root) || cat === root;
    })
    .map((tipo) => String(tipo.nome || '').trim())
    .filter((nome) => nome && (!escludiFilare || !isLavorazioneDiFilare(nome)))
    .map((nome) => nome.toLowerCase());
}

export class OrticolaTrattamento {
  constructor(data = {}) {
    this.id = data.id || null;
    this.campagnaId = data.campagnaId || null;
    this.terrenoId = data.terrenoId || null;
    this.lavoroId = data.lavoroId || null;
    this.attivitaId = data.attivitaId || null;
    this.data = data.data || null;
    this.tipoLavoro = data.tipoLavoro ? String(data.tipoLavoro).trim() : '';
    this.tipoTrattamento = data.tipoTrattamento || '';
    if (Array.isArray(data.prodotti) && data.prodotti.length > 0) {
      this.prodotti = data.prodotti.map((row) => ({
        prodottoId: row.prodottoId || null,
        prodotto: row.prodotto != null ? String(row.prodotto) : '',
        dosaggio: row.dosaggio !== undefined && row.dosaggio !== '' ? parseFloat(row.dosaggio) : null,
        unitaDosaggio: row.unitaDosaggio || null,
        quantita: row.quantita !== undefined && row.quantita !== '' ? parseFloat(row.quantita) : null,
        costo: row.costo !== undefined && row.costo !== '' ? parseFloat(row.costo) : 0,
        principioAttivo: row.principioAttivo || null,
        fonteScheda: row.fonteScheda || null,
        dataLetturaScheda: row.dataLetturaScheda || null,
        ...campiConfermaRiga(row)
      }));
    } else if (data.prodotto) {
      this.prodotti = [{
        prodottoId: null,
        prodotto: String(data.prodotto),
        dosaggio: data.dosaggio !== undefined && data.dosaggio !== '' ? parseFloat(data.dosaggio) : null,
        unitaDosaggio: data.unitaDosaggio || null,
        quantita: null,
        costo: Number(data.costoProdotto) || 0
      }];
    } else {
      this.prodotti = [];
    }
    this.prodotto = this.prodotti.map((row) => row.prodotto).filter(Boolean).join(', ');
    this.superficieTrattata = data.superficieTrattata !== undefined && data.superficieTrattata !== null && data.superficieTrattata !== ''
      ? parseFloat(data.superficieTrattata)
      : null;
    this.superficieDaAnagrafeTerreno = data.superficieDaAnagrafeTerreno === true;
    this.giorniCarenza = data.giorniCarenza !== undefined && data.giorniCarenza !== null && data.giorniCarenza !== ''
      ? parseInt(data.giorniCarenza, 10)
      : null;
    this.acquaEttolitriPerEttaro = numeroFinito(data.acquaEttolitriPerEttaro);
    this.acquaEttolitriTotali = numeroFinito(data.acquaEttolitriTotali);
    this.capacitaBotteHl = numeroFinito(data.capacitaBotteHl != null ? data.capacitaBotteHl : data.capacitaBotteQuintali);
    this.specieUsata = data.specieUsata || null;
    this.costoProdotto = this.prodotti.reduce((sum, row) => sum + (Number(row.costo) || 0), 0);
    this.costoManodopera = Number(data.costoManodopera) || 0;
    this.costoMacchina = Number(data.costoMacchina) || 0;
    this.note = data.note || '';
    this.condizioniMeteo = data.condizioniMeteo || null;
    const copertura = data.coperturaTerreno;
    this.coperturaTerreno = copertura === 'completa' || copertura === 'parziale' || copertura === 'non_dichiarata'
      ? copertura
      : 'non_dichiarata';
    this.magazzinoMovimentoIds = Array.isArray(data.magazzinoMovimentoIds)
      ? data.magazzinoMovimentoIds.filter(Boolean)
      : [];
    this.operatore = data.operatore || '';
    assegnaParcellaOpzionale(this, data);
    assegnaCampiUeAgea(this, data);
  }

  get costoTotale() {
    return Math.round((this.costoProdotto + this.costoManodopera + this.costoMacchina) * 100) / 100;
  }

  validate() {
    const errors = [];
    if (!this.campagnaId && !this.lavoroId && !this.attivitaId) errors.push('Campagna obbligatoria');
    if (!this.lavoroId && !this.attivitaId) errors.push('Serve un lavoro o un\'attività di diario');
    if (!this.data) errors.push('Data obbligatoria');
    const conNome = (this.prodotti || []).filter((row) => String(row.prodotto || '').trim());
    if (!conNome.length) errors.push('Aggiungi almeno una riga prodotto');
    return { valid: errors.length === 0, errors };
  }

  toFirestore() {
    const prima = (this.prodotti || []).find((row) => String(row.prodotto || '').trim());
    return omettiUndefined({
      campagnaId: this.campagnaId,
      terrenoId: this.terrenoId,
      lavoroId: this.lavoroId,
      attivitaId: this.attivitaId,
      data: this.data,
      tipoLavoro: this.tipoLavoro,
      tipoTrattamento: this.tipoTrattamento,
      prodotto: prima ? prima.prodotto : '',
      dosaggio: prima ? prima.dosaggio : null,
      unitaDosaggio: prima ? prima.unitaDosaggio : null,
      prodotti: this.prodotti,
      superficieTrattata: this.superficieTrattata,
      superficieDaAnagrafeTerreno: this.superficieDaAnagrafeTerreno,
      giorniCarenza: this.giorniCarenza,
      acquaEttolitriPerEttaro: this.acquaEttolitriPerEttaro,
      acquaEttolitriTotali: this.acquaEttolitriTotali,
      capacitaBotteHl: this.capacitaBotteHl,
      specieUsata: this.specieUsata,
      costoProdotto: this.costoProdotto,
      costoManodopera: this.costoManodopera,
      costoMacchina: this.costoMacchina,
      costoTotale: this.costoTotale,
      note: this.note,
      condizioniMeteo: this.condizioniMeteo,
      coperturaTerreno: this.coperturaTerreno,
      operatore: this.operatore,
      magazzinoMovimentoIds: this.magazzinoMovimentoIds,
      oraTrattamento: this.oraTrattamento,
      parcella: this.parcella,
      codiceColturaEppo: this.codiceColturaEppo,
      stadioFenologicoBbch: this.stadioFenologicoBbch,
      patentinoOperatore: this.patentinoOperatore
    });
  }

  static fromData(data) {
    return new OrticolaTrattamento(data);
  }
}

/** Caso automatico a 1 ciclo (o prima corrispondenza tra i candidati). */
export function campagnaPer(terrenoId, dataIso, campagne) {
  return (campagne || []).find((campagna) => {
    if (String(campagna.terrenoId || '') !== String(terrenoId || '')) return false;
    const range = intervalloCampagna(campagna.campagna);
    return range && dataIso >= range.inizio && dataIso <= range.fine;
  }) || null;
}

/**
 * Campagna da mostrare in lista: record già salvato, altrimenti cicli attivi
 * (1 → automatico; 2+ → prima corrispondenza; 0 → null, riga comunque in lista).
 */
function campagnaPerRiga(terrenoId, dataIso, campagne, record) {
  if (record && record.campagnaId) {
    const saved = (campagne || []).find((c) => String(c.id) === String(record.campagnaId));
    if (saved) return saved;
  }
  const candidati = cicliAttiviPerTerrenoData(terrenoId, dataIso, campagne);
  if (candidati.length === 1) return candidati[0];
  if (candidati.length > 1) return campagnaPer(terrenoId, dataIso, candidati);
  return null;
}

function campagnaDaDataLavoro(dataIso) {
  const quando = dataIso ? new Date(dataIso + 'T12:00:00') : new Date();
  return {
    id: null,
    campagna: defaultCampagnaLabel(quando),
    colturaNome: '',
    ciclo: null,
    dataImpiantoPrevista: null,
    superficieEttari: null
  };
}

function campiCampagnaRiga(campagna) {
  if (!campagna) {
    return {
      campagnaId: null,
      campagna: '',
      colturaNome: '',
      ciclo: null,
      dataImpiantoPrevista: null,
      superficieEttari: null
    };
  }
  return {
    campagnaId: campagna.id,
    campagna: campagna.campagna,
    colturaNome: campagna.colturaNome || '',
    ciclo: campagna.ciclo != null ? campagna.ciclo : null,
    dataImpiantoPrevista: campagna.dataImpiantoPrevista || campagna.dataSeminaPrevista || null,
    superficieEttari: campagna.superficieEttari != null ? campagna.superficieEttari : null
  };
}

/**
 * Righe di lista: lavori e diario di categoria Trattamenti, sul terreno di una campagna.
 * @param {Object} input
 */
function nomeTerrenoRiga(terreniById, terrenoId) {
  return etichettaTerrenoStorico(terreniById.get(String(terrenoId || '')), '');
}

export function selezionaRigheTrattamento(input = {}) {
  const terrenoIds = new Set((input.terreni || []).map((t) => String(t.id || '')).filter(Boolean));
  const terreniById = new Map((input.terreni || []).filter((t) => t && t.id).map((t) => [String(t.id), t]));
  const nomi = new Set((input.nomiTipi || []).map((nome) => String(nome || '').trim().toLowerCase()).filter(Boolean));
  const includeLavori = input.includeLavori !== false;
  const campagne = input.campagne || [];
  const byLavoro = new Map();
  const byAttivita = new Map();
  (input.trattamenti || []).forEach((trattamento) => {
    if (trattamento && trattamento.lavoroId) byLavoro.set(String(trattamento.lavoroId), trattamento);
    if (trattamento && trattamento.attivitaId) byAttivita.set(String(trattamento.attivitaId), trattamento);
  });

  const listaConcimazione = Array.from(nomi).some((n) => n.includes('concim') || n.includes('fertirrig'));
  const tipoOk = (nome) => {
    const n = String(nome || '').trim().toLowerCase();
    if (nomi.has(n)) return true;
    return listaConcimazione && (n.includes('concim') || n.includes('fertirrig'));
  };
  const categoriaRiga = input.categoria === 'concimazione'
    ? 'concimazione'
    : (input.categoria === 'trattamenti' ? 'trattamenti' : '');
  const righe = [];
  const chiaviLavoro = new Set();

  if (includeLavori) {
    (input.lavori || []).forEach((lavoro) => {
      if (!lavoro) return;
      const trattamento = byLavoro.get(String(lavoro.id)) || null;
      if (!lavoroAmmessoInVistaEseguita(lavoro, !!trattamento)) return;
      const terrenoId = String(lavoro.terrenoId || '');
      if (!terrenoIds.has(terrenoId)) return;
      const tipo = String(lavoro.tipoLavoro || '').trim();
      if (!tipoOk(tipo)) return;
      const data = dataIsoLavorazione(lavoro.dataInizio || lavoro.data);
      if (!data) return;
      const campagna = campagnaPerRiga(terrenoId, data, campagne, trattamento) || campagnaDaDataLavoro(data);
      chiaviLavoro.add(`${terrenoId}|${data}|${tipo.toLowerCase()}`);
      righe.push({
        source: 'lavoro',
        lavoroId: lavoro.id,
        attivitaId: null,
        data,
        tipoLavoro: tipo,
        categoria: categoriaRiga,
        terrenoId,
        terrenoNome: nomeTerrenoRiga(terreniById, terrenoId),
        ...campiCampagnaRiga(campagna),
        ...campiLavoroPerRigaRegistro(lavoro),
        completatoIl: lavoro.completatoIl || null,
        approvatoIl: lavoro.approvatoIl || null,
        note: lavoro.note || '',
        prodottiUsatiTesto: lavoro.prodottiUsatiTesto || '',
        operatore: lavoro.operatore || lavoro.operaioId || lavoro.caposquadraId || '',
        superficieLavorata: lavoro.superficieTotaleLavorata != null ? lavoro.superficieTotaleLavorata : (lavoro.superficieLavorata != null ? lavoro.superficieLavorata : null),
        macchinaId: lavoro.macchinaId || '',
        macchinaNome: lavoro.macchinaNome || '',
        trattamento
      });
    });
  }

  (input.attivita || []).forEach((att) => {
    if (!att || att.lavoroId || att.clienteId) return;
    const terrenoId = String(att.terrenoId || '');
    if (!terrenoIds.has(terrenoId)) return;
    const tipo = String(att.tipoLavoro || '').trim();
    if (!tipoOk(tipo)) return;
    const data = dataIsoLavorazione(att.data);
    if (!data) return;
    if (chiaviLavoro.has(`${terrenoId}|${data}|${tipo.toLowerCase()}`)) return;
    const trattamento = byAttivita.get(String(att.id)) || null;
    const campagna = campagnaPerRiga(terrenoId, data, campagne, trattamento) || campagnaDaDataLavoro(data);
    righe.push({
      source: 'diario',
      lavoroId: null,
      attivitaId: att.id,
      data,
      tipoLavoro: tipo,
      categoria: categoriaRiga,
      terrenoId,
      terrenoNome: nomeTerrenoRiga(terreniById, terrenoId),
      ...campiCampagnaRiga(campagna),
      note: att.note || '',
      operatore: att.operatore || att.userId || '',
      superficieLavorata: att.superficieTotaleLavorata != null ? att.superficieTotaleLavorata : (att.superficieLavorata != null ? att.superficieLavorata : null),
      miscelaPrevista: att.miscelaPrevista || null,
      superficieRipresaHa: att.superficieRipresaHa != null ? att.superficieRipresaHa : null,
      superficieTotaleLavorata: att.superficieTotaleLavorata != null ? att.superficieTotaleLavorata : null,
      macchinaId: att.macchinaId || '',
      macchinaNome: att.macchinaNome || '',
      trattamento
    });
  });

  righe.sort((a, b) => String(b.data).localeCompare(String(a.data)));
  return righe;
}

/**
 * Dose fuori intervallo. Con la scheda d'etichetta usa quei valori, anche senza anagrafica.
 * @param {Array} prodotti
 * @param {Array} anagrafica
 * @param {object} [pacchetto] schede già caricate
 * @returns {{ hasWarning: boolean, tooltip: string }}
 */
export function avvisoDosaggioProdotti(prodotti, anagrafica, pacchetto) {
  const messaggi = messaggiDoseFuoriProdotti(prodotti, anagrafica, pacchetto);
  return { hasWarning: messaggi.length > 0, tooltip: messaggi.join('; ') };
}

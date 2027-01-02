/**
 * Registro trattamenti privato: conferma riga, miscela, avvisi, export, conservazione.
 * Un solo helper per vigneto, frutteto, seminativo e orticole. Non invia nulla al SIAN.
 * @module shared/js/registro-trattamenti
 */

import {
  FONTE_OPEN_DATA_FITOSANITARI,
  AVVISO_ETICHETTA_FA_FEDE,
  URL_LICENZA_IODL,
  URL_DATASET_FITOSANITARI,
  URL_BANCA_FITOSANITARI,
  classificaStatoAmministrativo,
  dataLetturaItaliana,
  testoAttribuzioneOpenData,
  htmlAttribuzioneOpenData
} from './registro-trattamenti-fonte.js';
import { intervalloDoseHa, righePerColtura } from './registro-trattamenti-etichetta.js';
import { allineaQuantitaProdottiLettura, superficieComeScarico } from './quantita-come-scarico.js';
import { etichettaOperatoreExport } from './registro-operatore.js';

export {
  FONTE_OPEN_DATA_FITOSANITARI,
  AVVISO_ETICHETTA_FA_FEDE,
  URL_LICENZA_IODL,
  URL_DATASET_FITOSANITARI,
  URL_BANCA_FITOSANITARI,
  classificaStatoAmministrativo,
  dataLetturaItaliana,
  testoAttribuzioneOpenData,
  htmlAttribuzioneOpenData
};
export const ANNI_CONSERVAZIONE_REGISTRO = 3;
export const NOTA_REGISTRO_PRIVATO = 'Registro privato. Qui indichi prodotti, acqua, avversità e dose previsti; i dati del prodotto vengono dal Ministero della Salute. Fa fede l\'etichetta autorizzata. GFV non invia nulla al SIAN (il sistema informativo agricolo nazionale).';
export const NOTA_PASSAGGIO_NON_REGISTRATO = 'Se un trattamento di ieri non è ancora stato registrato, questo avviso non lo vede.';

export function numeroFinito(value) {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Un solo numero, con virgola o punto. Un intervallo («da 4 a 8», «4-8») non diventa il minimo. */
export function numeroSingoloTesto(value) {
  if (typeof value === 'number') return numeroFinito(value);
  const t = String(value == null ? '' : value).trim().replace(/\s+/g, '');
  if (!/^-?\d+(?:[.,]\d+)?$/.test(t)) return null;
  return numeroFinito(t);
}

const CHIAVI_ORIGINE_VALORE = ['doseHa', 'doseHl', 'carenza', 'massimo', 'intervallo', 'avversita'];

/** Origine etichetta o azienda, senza citazioni lunghe. Assente sui documenti vecchi. */
export function normalizzaOrigineValori(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  CHIAVI_ORIGINE_VALORE.forEach((chiave) => {
    const v = raw[chiave];
    if (!v || typeof v !== 'object') return;
    if (v.origine !== 'etichetta' && v.origine !== 'azienda') return;
    const voce = { origine: v.origine };
    const pagina = numeroFinito(v.pagina);
    if (pagina != null) voce.pagina = pagina;
    if (v.idRiga != null && String(v.idRiga).trim()) voce.idRiga = String(v.idRiga).trim();
    if (v.unita != null && String(v.unita).trim()) voce.unita = String(v.unita).trim();
    if (v.condizione != null && String(v.condizione).trim()) voce.condizione = String(v.condizione).trim();
    if (v.epoca != null && String(v.epoca).trim()) voce.epoca = String(v.epoca).trim();
    if (v.periodo != null && String(v.periodo).trim()) voce.periodo = String(v.periodo).trim();
    if (v.testo != null && String(v.testo).trim()) voce.testo = String(v.testo).trim();
    if (v.nonNecessario === true) voce.nonNecessario = true;
    out[chiave] = voce;
  });
  const dataEtichetta = raw.dataEtichetta != null ? String(raw.dataEtichetta).trim() : '';
  if (dataEtichetta) out.dataEtichetta = dataEtichetta;
  return Object.keys(out).length ? out : null;
}

export function arrotonda(value, decimals = 2) {
  const n = numeroFinito(value);
  if (n == null) return null;
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

/**
 * Ettari del trattamento: quelli lavorati davvero sul lavoro, se ci sono, altrimenti l'anagrafe del terreno.
 * Arrotonda a 2 decimali. Se il poligono copre il 100% entro ±1%, usa la superficie del terreno.
 */
export function superficieRealeLavoro(lavoro, terreno) {
  const lavorata = numeroFinito(lavoro && lavoro.superficieTotaleLavorata);
  const anagrafe = numeroFinito(terreno && terreno.superficie);
  if (lavorata != null && lavorata > 0) {
    if (anagrafe != null && anagrafe > 0) {
      const scarto = Math.abs(lavorata - anagrafe) / anagrafe;
      if (scarto <= 0.01) return arrotonda(anagrafe, 2);
    }
    return arrotonda(lavorata, 2);
  }
  return anagrafe != null && anagrafe > 0 ? arrotonda(anagrafe, 2) : null;
}

/**
 * Unità della dose, unica fonte per scheda, modulo, lavori, conformità, pianificazione, avvisi ed export.
 * Peso e volume: kg, g, L, ml. A pezzi: trappole, erogatori. Niente conversioni tra pezzi e peso/volume.
 */
export const UNITA_DOSE = Object.freeze([
  { breve: 'kg', fam: 'massa', fattore: 1000, pezzi: false, visibile: 'kg', perEttaro: 'kg/ha' },
  { breve: 'g', fam: 'massa', fattore: 1, pezzi: false, visibile: 'g', perEttaro: 'g/ha' },
  { breve: 'L', fam: 'volume', fattore: 1000, pezzi: false, visibile: 'L', perEttaro: 'L/ha' },
  { breve: 'ml', fam: 'volume', fattore: 1, pezzi: false, visibile: 'ml', perEttaro: 'ml/ha' },
  { breve: 'trappole', fam: 'trappole', fattore: 1, pezzi: true, visibile: 'trappole', perEttaro: 'trappole per ettaro' },
  { breve: 'erogatori', fam: 'erogatori', fattore: 1, pezzi: true, visibile: 'diffusori', perEttaro: 'diffusori per ettaro' }
]);

function voceUnitaDose(breve) {
  return UNITA_DOSE.find((voce) => voce.breve === breve) || null;
}

/**
 * Unità della dose in forma breve: kg, g, ml, L, trappole, erogatori. Vuoto se non riconosciuta.
 * Accetta maiuscole, punti, spazi, lt, litro/litri, grammi, chili, millilitri, trappole, diffusori
 * e i suffissi /ha /hl o «per ettaro».
 */
export function unitaBreveDose(unita) {
  let u = String(unita || '').trim().toLowerCase();
  if (!u) return '';
  u = u.replace(/\./g, '').replace(/\s+/g, '');
  u = u.replace(/\/(ha|hl)$/i, '');
  u = u.replace(/per(ha|ettaro|hl|ettolitro)$/i, '');
  if (!u) return '';
  if (u === 'trappole' || u === 'trappola' || u.startsWith('trappol')) return 'trappole';
  if (u === 'erogatori' || u === 'erogatore' || u.startsWith('erogator')
    || u === 'diffusori' || u === 'diffusore' || u.startsWith('diffusor')) return 'erogatori';
  if (u === 'kg' || u.startsWith('kg') || u.startsWith('chil') || u === 'chili' || u === 'chilo') return 'kg';
  if (u === 'ml' || u.startsWith('ml') || u.startsWith('millil')) return 'ml';
  if (u === 'g' || u === 'gr' || u.startsWith('gramm')) return 'g';
  if (u === 'l' || u === 'lt' || u === 'litro' || u === 'litri' || u.startsWith('lit')) return 'L';
  return '';
}

/** Specifica di famiglia, fattore e «per ha/hl». Null se l'unità non è nell'elenco. */
export function specUnita(unita) {
  const grezzo = String(unita || '').trim().toLowerCase().replace(/\./g, '').replace(/\s+/g, '');
  const perMatch = grezzo.match(/\/(ha|hl)$/);
  let per = perMatch ? perMatch[1] : null;
  if (!per && /per(ha|ettaro)$/.test(grezzo)) per = 'ha';
  if (!per && /per(hl|ettolitro)$/.test(grezzo)) per = 'hl';
  const breve = unitaBreveDose(unita);
  const voce = voceUnitaDose(breve);
  if (!voce) return null;
  return { fam: voce.fam, fattore: voce.fattore, per, pezzi: voce.pezzi === true, breve: voce.breve };
}

/** Trappole o erogatori: unità a pezzi, senza dose per ettolitro. */
export function eUnitaAPezzi(unita) {
  const spec = specUnita(unita);
  return !!(spec && spec.pezzi);
}

/** Scritta per ettaro: invariata per kg/L; «trappole per ettaro» / «diffusori per ettaro» per i pezzi. */
export function testoUnitaDosePerEttaro(unita) {
  const voce = voceUnitaDose(unitaBreveDose(unita));
  if (voce && voce.pezzi) return voce.perEttaro;
  return String(unita == null ? '' : unita).trim();
}

/** Unità da mostrare: breve se riconosciuta, altrimenti quella scritta. */
export function unitaVisibile(unita) {
  const voce = voceUnitaDose(unitaBreveDose(unita));
  if (voce) return voce.visibile;
  return String(unita == null ? '' : unita).trim();
}

/**
 * Unità della dose per ettaro letta dalla scheda.
 * Prima le righe della coltura, poi tutta la scheda. Unità diverse tra loro → vuoto.
 */
export function unitaDoseDaScheda(scheda, coltura, vocabolario) {
  if (!scheda || !Array.isArray(scheda.righe)) return '';
  const raccogli = (righe) => {
    const unita = new Set();
    (righe || []).forEach((riga) => {
      (riga && riga.dose_ha || []).forEach((voce) => {
        const u = unitaBreveDose(voce && voce.unita);
        if (u) unita.add(u);
      });
    });
    return unita.size === 1 ? Array.from(unita)[0] : '';
  };
  const perColtura = coltura ? righePerColtura(scheda, coltura, vocabolario || null) : [];
  return (perColtura.length ? raccogli(perColtura) : '') || raccogli(scheda.righe);
}

/** Numero all'italiana (virgola), al massimo `decimali` decimali, senza zeri finali. Vuoto se manca. */
export function numeroItaliano(value, decimali = 2) {
  const r = arrotonda(value, decimali);
  if (r == null) return '';
  return String(r).replace('.', ',');
}

/** «7,68 kg». Senza unità resta solo il numero; senza numero è vuoto. */
export function quantitaConUnita(value, unita) {
  const n = numeroItaliano(value);
  if (!n) return '';
  const u = unitaVisibile(unita);
  return u ? n + ' ' + u : n;
}

/** «2 kg/ha». Senza unità resta solo il numero. */
export function dosePerEttaroConUnita(value, unita) {
  const n = numeroItaliano(value, 3);
  if (!n) return '';
  const u = unitaVisibile(unita);
  return u ? n + ' ' + u + '/ha' : n;
}

/**
 * Numero per export registro: max 3 decimali, senza zeri finali, punto come separatore.
 * Vuoto, null, undefined o non finito → stringa vuota (mai NaN / Infinity).
 * Non modifica i dati salvati: solo la cella esportata.
 * @param {*} value
 * @returns {number|string}
 */
export function numeroExportRegistro(value) {
  if (value == null || value === '') return '';
  const n = numeroFinito(value);
  if (n == null) return '';
  const r = arrotonda(n, 3);
  if (r == null || !Number.isFinite(r)) return '';
  const out = Number(r);
  return Number.isFinite(out) ? out : '';
}

export function dataRegistro(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value.toDate === 'function') {
    const d = value.toDate();
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
  }
  if (typeof value === 'object' && value.seconds != null) {
    const d = new Date(Number(value.seconds) * 1000);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function normalizzaRiferimentoRiga(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const nomeProdotto = raw.nomeProdotto != null ? String(raw.nomeProdotto).trim() : '';
  const numeroRegistrazione = raw.numeroRegistrazione != null ? String(raw.numeroRegistrazione).trim() : '';
  const colturaScheda = raw.colturaScheda != null ? String(raw.colturaScheda).trim() : '';
  if (!nomeProdotto && !numeroRegistrazione && !colturaScheda) return null;
  return { nomeProdotto, numeroRegistrazione, colturaScheda };
}

/** Campi confermati sulla riga prodotto. Non inventa valori assenti. */
export function campiConfermaRiga(raw = {}) {
  return {
    avversita: raw.avversita != null && String(raw.avversita).trim() ? String(raw.avversita).trim() : null,
    avversitaPianificata: raw.avversitaPianificata != null && String(raw.avversitaPianificata).trim()
      ? String(raw.avversitaPianificata).trim()
      : null,
    specieUsata: raw.specieUsata != null && String(raw.specieUsata).trim() ? String(raw.specieUsata).trim() : null,
    riferimentoRiga: normalizzaRiferimentoRiga(raw.riferimentoRiga),
    confermatoDa: raw.confermatoDa != null && String(raw.confermatoDa).trim() ? String(raw.confermatoDa).trim() : null,
    confermatoIl: raw.confermatoIl || null,
    impieghiMassimiAnno: numeroFinito(raw.impieghiMassimiAnno),
    giorniMinimiTraPassaggi: numeroFinito(raw.giorniMinimiTraPassaggi),
    dosePerEttaroScheda: numeroFinito(raw.dosePerEttaroScheda),
    dosePerEttolitroScheda: numeroFinito(raw.dosePerEttolitroScheda),
    giorniCarenzaConfermata: numeroFinito(raw.giorniCarenzaConfermata),
    epoca: raw.epoca != null && String(raw.epoca).trim() ? String(raw.epoca).trim() : null,
    doseMinHa: numeroFinito(raw.doseMinHa),
    doseMaxHa: numeroFinito(raw.doseMaxHa),
    doseMinHl: numeroFinito(raw.doseMinHl),
    doseMaxHl: numeroFinito(raw.doseMaxHl),
    unitaDose: raw.unitaDose != null && String(raw.unitaDose).trim() ? String(raw.unitaDose).trim() : null,
    carenzaNonNecessaria: raw.carenzaNonNecessaria === true ? true : null,
    origineValori: normalizzaOrigineValori(raw.origineValori),
    numeroRegistrazioneLetto: raw.numeroRegistrazioneLetto != null && String(raw.numeroRegistrazioneLetto).trim()
      ? String(raw.numeroRegistrazioneLetto).trim()
      : null,
    titolare: raw.titolare != null && String(raw.titolare).trim() ? String(raw.titolare).trim() : null,
    statoAmministrativoScheda: raw.statoAmministrativoScheda != null && String(raw.statoAmministrativoScheda).trim()
      ? String(raw.statoAmministrativoScheda).trim()
      : null,
    dataVariazioneScheda: raw.dataVariazioneScheda != null && String(raw.dataVariazioneScheda).trim()
      ? String(raw.dataVariazioneScheda).trim()
      : null,
    dataScadenzaAutorizzazioneScheda: raw.dataScadenzaAutorizzazioneScheda != null && String(raw.dataScadenzaAutorizzazioneScheda).trim()
      ? String(raw.dataScadenzaAutorizzazioneScheda).trim()
      : null,
    avversitaPianificata: raw.avversitaPianificata != null && String(raw.avversitaPianificata).trim()
      ? String(raw.avversitaPianificata).trim()
      : null
  };
}

/**
 * Riga prodotto per il form. Tiene i campi commerciali e tutta la conferma
 * (avversità, numero, etichetta). Il mapping stretto li perdeva in riapertura.
 */
export function righeProdottiPerForm(prodotti) {
  return (Array.isArray(prodotti) ? prodotti : []).map((raw) => {
    const row = raw || {};
    return {
      prodottoId: row.prodottoId || null,
      prodotto: row.prodotto || '',
      dosaggio: row.dosaggio,
      unitaDosaggio: row.unitaDosaggio || null,
      quantita: row.quantita,
      costo: row.costo,
      principioAttivo: row.principioAttivo || null,
      fonteScheda: row.fonteScheda || null,
      dataLetturaScheda: row.dataLetturaScheda || null,
      ...campiConfermaRiga(row)
    };
  });
}

function slugConferma(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, '_');
}

/** Chiave di conferma: coltura della scheda, epoca e avversità. */
export function chiaveConfermaScheda(riga = {}) {
  const coltura = (riga.riferimentoRiga && riga.riferimentoRiga.colturaScheda) || riga.colturaScheda || '';
  const avversita = riga.avversita || '';
  if (!String(coltura).trim() || !String(avversita).trim()) return '';
  return [slugConferma(coltura), slugConferma(riga.epoca), slugConferma(avversita)].join('__');
}

function testoBassoScheda(value) {
  return String(value || '').trim().toLowerCase();
}

function colturaMenuCoincide(richiesta, alias, colturaRiga) {
  const nome = testoBassoScheda(colturaRiga);
  if (!nome) return false;
  const chiavi = [testoBassoScheda(richiesta), ...(alias || []).map(testoBassoScheda)].filter(Boolean);
  return chiavi.some((k) => nome === k);
}

function rigaMenuSerra(row) {
  return /serra/.test([row && row.colturaScheda, row && row.avversita, row && row.epoca].map(testoBassoScheda).join(' '));
}

/**
 * Voci del menu sul lavoro. La specie sceglie la coltura.
 * Se restano più epoche, restano tutte: la data non sceglie la dose.
 * In pieno campo non entra la riga di serra.
 */
export function vociMenuScheda(input = {}) {
  const specie = String(input.specie || '').trim();
  if (!specie) return [];
  const chiedeSerra = /serra/.test(testoBassoScheda(specie));
  const conferme = input.conferme && typeof input.conferme === 'object' ? input.conferme : {};
  const voci = (Array.isArray(input.righe) ? input.righe : []).filter((row) => {
    if (!row || !String(row.avversita || '').trim()) return false;
    if (!chiedeSerra && (row.pienoCampo === false || rigaMenuSerra(row))) return false;
    return colturaMenuCoincide(specie, input.alias, row.colturaScheda);
  }).map((row) => {
    const voce = {
      colturaScheda: String(row.colturaScheda || '').trim(),
      epoca: row.epoca ? String(row.epoca).trim() : null,
      avversita: String(row.avversita).trim(),
      pienoCampo: row.pienoCampo !== false,
      giorniCarenza: numeroFinito(row.giorniCarenza),
      doseMinHa: numeroFinito(row.doseMinHa),
      doseMaxHa: numeroFinito(row.doseMaxHa),
      doseMinHl: numeroFinito(row.doseMinHl),
      doseMaxHl: numeroFinito(row.doseMaxHl),
      unitaDose: row.unitaDose ? String(row.unitaDose).trim() : null,
      impieghiMassimiAnno: numeroFinito(row.impieghiMassimiAnno),
      giorniMinimiTraPassaggi: numeroFinito(row.giorniMinimiTraPassaggi)
    };
    voce.giaConfermata = !!conferme[chiaveConfermaScheda(voce)];
    return voce;
  });
  voci.sort((a, b) => Number(b.giaConfermata) - Number(a.giaConfermata));
  return voci;
}

export function piuFinestreInMenu(voci) {
  const epoche = new Set((voci || []).map((voce) => voce.epoca || ''));
  return epoche.size > 1;
}

/** Con la riga di scheda confermata, minimo e massimo sono quelli. Altrimenti restano quelli scritti in anagrafica. */
export function rangeDoseAvviso(row, anagrafica) {
  const minScheda = numeroFinito(row && row.doseMinHa);
  const maxScheda = numeroFinito(row && row.doseMaxHa);
  if (rigaHaConferma(row) && (minScheda != null || maxScheda != null)) {
    return { min: minScheda, max: maxScheda };
  }
  return {
    min: numeroFinito(anagrafica && anagrafica.dosaggioMin),
    max: numeroFinito(anagrafica && anagrafica.dosaggioMax)
  };
}

function fmtDoseIt(value) {
  const n = numeroFinito(value);
  if (n == null) return '';
  return String(n).replace('.', ',');
}

function testoIntervalloDose(min, max, unita) {
  const a = min != null ? fmtDoseIt(min) : '';
  const b = max != null ? fmtDoseIt(max) : '';
  const u = unita ? ' ' + unita : '';
  if (a && b) return (Number(min) === Number(max) ? a : a + '–' + b) + u;
  if (a) return 'da ' + a + u;
  if (b) return 'fino a ' + b + u;
  return '';
}

/**
 * Avviso sul Salva. Con la scheda (o con min/max già sulla riga) usa l'intervallo
 * d'etichetta, anche senza prodotto in anagrafica. Altrimenti resta il range anagrafica.
 * @returns {string|null}
 */
export function messaggioDoseFuoriRiga(riga, anagrafica, scheda) {
  if (!riga || riga.dosaggio == null || Number.isNaN(Number(riga.dosaggio))) return null;
  const dose = Number(riga.dosaggio);
  const nome = String(
    riga.prodotto || (anagrafica && (anagrafica.nome || anagrafica.codice)) || 'Prodotto'
  ).trim() || 'Prodotto';
  const minSalv = numeroFinito(riga.doseMinHa);
  const maxSalv = numeroFinito(riga.doseMaxHa);
  let fonte = null;
  let min = null;
  let max = null;
  let unita = '';
  if (rigaHaConferma(riga) && (minSalv != null || maxSalv != null)) {
    fonte = 'etichetta';
    min = minSalv;
    max = maxSalv;
    unita = String(riga.unitaDose || '').trim();
  } else if (scheda) {
    const coltura = (riga.riferimentoRiga && riga.riferimentoRiga.colturaScheda)
      || riga.specieUsata
      || riga.colturaScheda
      || '';
    const intervallo = intervalloDoseHa(scheda, { coltura, avversita: riga.avversita });
    if (intervallo) {
      fonte = 'etichetta';
      min = intervallo.min;
      max = intervallo.max;
      unita = intervallo.unita || '';
    }
  }
  if (fonte === 'etichetta') {
    const specRiga = specUnita(riga.unitaDosaggio);
    const specEtichetta = specUnita(unita);
    if (specRiga && specEtichetta && specRiga.fam !== specEtichetta.fam) {
      const attesa = testoUnitaDosePerEttaro(unita) || unita;
      return nome + ': unità della dose diversa da quella dell\'etichetta (' + attesa + ').';
    }
    const fuoriAlto = max != null && dose > max;
    const fuoriBasso = min != null && dose < min;
    if (!fuoriAlto && !fuoriBasso) return null;
    const unitaTesto = unita || String(riga.unitaDosaggio || '').trim();
    const unitaMostrata = eUnitaAPezzi(unitaTesto) ? testoUnitaDosePerEttaro(unitaTesto) : unitaTesto;
    const doseTesto = fmtDoseIt(dose) + (unitaMostrata ? ' ' + unitaMostrata : '');
    const intervallo = testoIntervalloDose(min, max, unitaMostrata);
    return nome + ': dose ' + doseTesto + " fuori dall'intervallo d'etichetta (" + intervallo + ').';
  }
  if (!riga.prodottoId || !anagrafica) return null;
  min = numeroFinito(anagrafica.dosaggioMin);
  max = numeroFinito(anagrafica.dosaggioMax);
  if ((max != null && dose > max) || (min != null && dose < min)) {
    return 'Dosaggio fuori dall\'intervallo indicato in anagrafica per ' + nome
      + '. Fa fede l\'etichetta autorizzata.';
  }
  return null;
}

export function rigaHaConferma(riga) {
  if (!riga) return false;
  if (riga.confermatoIl) return true;
  if (!riga.avversita) return false;
  const numero = String(
    riga.numeroRegistrazioneLetto
    || (riga.riferimentoRiga && riga.riferimentoRiga.numeroRegistrazione)
    || ''
  ).trim();
  return !!numero;
}

export function trattamentoHaConferma(trattamento) {
  const prodotti = trattamento && Array.isArray(trattamento.prodotti) ? trattamento.prodotti : [];
  return prodotti.some(rigaHaConferma);
}

/**
 * Se c'è uno dei due numeri e ci sono gli ettari, calcola l'altro.
 * @returns {{ ettolitriPerEttaro: number|null, ettolitriTotali: number|null }}
 */
export function calcolaAcqua({ ettari, ettolitriPerEttaro, ettolitriTotali } = {}) {
  const ha = numeroFinito(ettari);
  let perHa = numeroFinito(ettolitriPerEttaro);
  let totale = numeroFinito(ettolitriTotali);
  if (perHa != null && ha != null && ha > 0 && totale == null) totale = arrotonda(perHa * ha, 4);
  if (totale != null && ha != null && ha > 0 && perHa == null) perHa = arrotonda(totale / ha, 4);
  return { ettolitriPerEttaro: perHa, ettolitriTotali: totale };
}

/** dose a botte piena = dose per ettolitro × quintali. 1 quintale = 100 litri. */
export function doseBottePiena(dosePerEttolitro, quintali) {
  const dose = numeroFinito(dosePerEttolitro);
  const q = numeroFinito(quintali);
  if (dose == null || q == null || q <= 0) return null;
  return arrotonda(dose * q, 4);
}

/**
 * Legame letto in pianificazione. Non copia avversità né data di conferma:
 * rigaHaConferma resta falso finché l'azienda non conferma nel registro.
 */
function applicaLegameProposto(dest, row) {
  if (!dest || !row || typeof row !== 'object') return dest;
  const rif = row.riferimentoRiga && typeof row.riferimentoRiga === 'object' ? row.riferimentoRiga : null;
  const numero = String(row.numeroRegistrazioneLetto || (rif && rif.numeroRegistrazione) || '').trim();
  const nomeProdotto = String((rif && rif.nomeProdotto) || '').trim();
  const colturaScheda = String((rif && rif.colturaScheda) || '').trim();
  if (!numero && !nomeProdotto) return dest;
  if (numero) dest.numeroRegistrazioneLetto = numero;
  dest.riferimentoRiga = { nomeProdotto, numeroRegistrazione: numero, colturaScheda };
  return dest;
}

/**
 * Miscela prevista. Senza quintali della botte non inventa la botte piena.
 * L'ultima botte, se parziale, usa la dose per ettolitro sull'acqua di quella botte.
 */
export function calcolaMiscela(input = {}) {
  const ettari = numeroFinito(input.ettari);
  const acqua = calcolaAcqua({
    ettari,
    ettolitriPerEttaro: input.ettolitriPerEttaro,
    ettolitriTotali: input.ettolitriTotali
  });
  const quintali = numeroFinito(
    input.capacitaBotteHl != null && input.capacitaBotteHl !== ''
      ? input.capacitaBotteHl
      : input.capacitaBotteQuintali
  );
  const haBotte = quintali != null && quintali > 0;
  const prodottiIn = Array.isArray(input.prodotti) ? input.prodotti : [];
  const prodotti = prodottiIn.map((row) => {
    const dosePerEttaro = numeroFinito(row.dosePerEttaro != null ? row.dosePerEttaro : row.dosaggio);
    const unitaRiga = row.unita || row.unitaDosaggio || null;
    const pezzi = eUnitaAPezzi(unitaRiga);
    let dosePerEttolitro = pezzi
      ? null
      : numeroFinito(row.dosePerEttolitro != null ? row.dosePerEttolitro : row.dosePerEttolitroScheda);
    if (!pezzi && dosePerEttolitro == null && dosePerEttaro != null && acqua.ettolitriPerEttaro != null && acqua.ettolitriPerEttaro > 0) {
      dosePerEttolitro = arrotonda(dosePerEttaro / acqua.ettolitriPerEttaro, 4);
    }
    const quantita = dosePerEttaro != null && ettari != null && ettari > 0
      ? arrotonda(dosePerEttaro * ettari, 4)
      : numeroFinito(row.quantita);
    const prodotto = {
      prodottoId: row.prodottoId || null,
      nome: row.nome || row.prodotto || '',
      unita: unitaRiga,
      dosePerEttaro,
      quantita,
      dosePerEttolitro,
      doseBottePiena: pezzi
        ? null
        : (haBotte
          ? (dosePerEttolitro != null
            ? doseBottePiena(dosePerEttolitro, quintali)
            : (quantita != null && acqua.ettolitriTotali != null && acqua.ettolitriTotali > 0
              ? arrotonda(quantita * (quintali / acqua.ettolitriTotali), 4)
              : null))
          : null)
    };
    const unitaHl = String(row.unitaDosePerEttolitro || '').trim();
    if (unitaHl) prodotto.unitaDosePerEttolitro = unitaHl;
    const pianificata = String(row.avversitaPianificata || '').trim();
    if (pianificata) prodotto.avversitaPianificata = pianificata;
    applicaLegameProposto(prodotto, row);
    return prodotto;
  });

  let bottiPiene = null;
  let ultimaBotte = null;
  if (haBotte && acqua.ettolitriTotali != null && acqua.ettolitriTotali > 0) {
    const intere = Math.floor(acqua.ettolitriTotali / quintali + 1e-6);
    let resto = arrotonda(acqua.ettolitriTotali - intere * quintali, 4);
    if (resto != null && resto < 0.01) resto = 0;
    bottiPiene = resto != null && resto > 0 ? intere : Math.round(acqua.ettolitriTotali / quintali);
    if (resto != null && resto > 0) {
      ultimaBotte = {
        ettolitri: resto,
        prodotti: prodotti.map((p) => ({
          nome: p.nome,
          unita: p.unita,
          quantita: p.dosePerEttolitro != null
            ? arrotonda(p.dosePerEttolitro * resto, 4)
            : (p.quantita != null && acqua.ettolitriTotali != null && acqua.ettolitriTotali > 0
              ? arrotonda(p.quantita * (resto / acqua.ettolitriTotali), 4)
              : null)
        }))
      };
    }
  }

  return {
    ettolitriPerEttaro: acqua.ettolitriPerEttaro,
    ettolitriTotali: acqua.ettolitriTotali,
    superficieHa: ettari != null && ettari > 0 ? ettari : null,
    capacitaBotteHl: haBotte ? quintali : null,
    capacitaBotteQuintali: haBotte ? quintali : null,
    nomeAttrezzo: input.nomeAttrezzo || null,
    prodotti,
    bottiPiene,
    ultimaBotte
  };
}

export function stessoProdotto(a, b) {
  if (!a || !b) return false;
  if (a.prodottoId && b.prodottoId) return String(a.prodottoId) === String(b.prodottoId);
  const na = String(a.nome || a.prodotto || '').trim().toLowerCase();
  const nb = String(b.nome || b.prodotto || '').trim().toLowerCase();
  return !!na && na === nb;
}

/**
 * Una riga del registro appartiene al vigneto, frutteto o campagna scelti.
 * Se la scheda indica un altro impianto, non entra. Senza scheda entra solo
 * se sul terreno c'è un solo impianto; nella vista «tutti» entra una volta sola.
 */
export function rigaDelFiltroImpianto(impiantoId, schedaImpiantoId, impiantiSulTerreno, opzioni = {}) {
  const id = String(impiantoId || '');
  if (!id) return true;
  if (schedaImpiantoId) return String(schedaImpiantoId) === id;
  const ids = [];
  (impiantiSulTerreno || []).forEach((voce) => {
    const chiave = String(voce || '');
    if (chiave && !ids.includes(chiave)) ids.push(chiave);
  });
  if (ids.length <= 1) return true;
  if (opzioni.tutti === true) return ids[0] === id;
  return false;
}

/** Toglie i messaggi uguali, mantenendo l'ordine. */
export function messaggiUnici(messaggi) {
  const visti = new Set();
  const out = [];
  (messaggi || []).forEach((m) => {
    const t = String(m == null ? '' : m).trim();
    if (!t || visti.has(t)) return;
    visti.add(t);
    out.push(m);
  });
  return out;
}

/**
 * Dalla miscela prevista sul lavoro alle righe del trattamento (vigneto, frutteto).
 * Lo stesso prodotto compare una volta sola: vale la prima riga.
 * La quantità è dose per ettaro × superficie; senza superficie resta vuota, non si inventa.
 * @returns {{ prodotti: Array, acquaEttolitriPerEttaro: number|null, acquaEttolitriTotali: number|null }}
 */
export function righeTrattamentoDaMiscela(miscela, superficieHa) {
  const m = miscela && typeof miscela === 'object' ? miscela : {};
  const sup = numeroFinito(superficieHa);
  const haSuperficie = sup != null && sup > 0;
  const prodotti = [];
  (Array.isArray(m.prodotti) ? m.prodotti : []).forEach((p) => {
    if (!p || typeof p !== 'object') return;
    const nome = String(p.nome != null ? p.nome : (p.prodotto != null ? p.prodotto : '')).trim();
    const prodottoId = p.prodottoId ? String(p.prodottoId) : null;
    if (!nome && !prodottoId) return;
    const dosaggio = numeroFinito(p.dosePerEttaro != null ? p.dosePerEttaro : p.dosaggio);
    const quantitaSalvata = numeroFinito(p.quantita);
    const quantitaCalcolata = dosaggio != null && haSuperficie ? arrotonda(dosaggio * sup, 4) : null;
    const riga = {
      prodottoId,
      prodotto: nome,
      dosaggio,
      unitaDosaggio: p.unita ? String(p.unita) : (p.unitaDosaggio ? String(p.unitaDosaggio) : null),
      // Dose × ettari se entrambi ci sono; altrimenti la quantità già scritta sulla miscela.
      quantita: quantitaCalcolata != null
        ? quantitaCalcolata
        : (quantitaSalvata != null && quantitaSalvata > 0 ? quantitaSalvata : null),
      dosePerEttolitroScheda: eUnitaAPezzi(p.unita || p.unitaDosaggio)
        ? null
        : numeroFinito(p.dosePerEttolitro != null ? p.dosePerEttolitro : p.dosePerEttolitroScheda)
    };
    const pianificata = String(p.avversitaPianificata || p.avversita || '').trim();
    if (pianificata) riga.avversitaPianificata = pianificata;
    applicaLegameProposto(riga, p);
    if (pianificata) {
      riga.avversita = pianificata;
      if (riga.numeroRegistrazioneLetto) {
        const coltura = riga.riferimentoRiga && riga.riferimentoRiga.colturaScheda;
        if (coltura) riga.specieUsata = coltura;
      }
    }
    if (prodotti.some((r) => stessoProdotto(r, riga))) return;
    prodotti.push(riga);
  });
  return {
    prodotti,
    acquaEttolitriPerEttaro: numeroFinito(m.ettolitriPerEttaro),
    acquaEttolitriTotali: numeroFinito(m.ettolitriTotali),
    capacitaBotteHl: (() => {
      const hl = numeroFinito(m.capacitaBotteHl != null ? m.capacitaBotteHl : m.capacitaBotteQuintali);
      return hl != null && hl > 0 ? hl : null;
    })()
  };
}

/**
 * Costo riga = quantità × prezzo unitario dell'anagrafica prodotti, se il prezzo c'è.
 * Senza prezzo il costo resta quello già scritto (o vuoto).
 * @returns {{ prodotti: Array, costoProdotto: number }}
 */
export function applicaCostiDaAnagrafica(prodotti, anagrafica) {
  const anag = Array.isArray(anagrafica) ? anagrafica : [];
  const righe = (Array.isArray(prodotti) ? prodotti : []).map((r) => {
    const a = r && r.prodottoId ? anag.find((x) => x && x.id === r.prodottoId) : null;
    const prezzo = numeroFinito(a && a.prezzoUnitario);
    const q = numeroFinito(r && r.quantita);
    if (prezzo != null && prezzo > 0 && q != null) return { ...r, costo: arrotonda(q * prezzo, 2) };
    return { ...r, costo: numeroFinito(r && r.costo) };
  });
  const costoProdotto = righe.reduce((s, r) => s + (numeroFinito(r.costo) || 0), 0);
  return { prodotti: righe, costoProdotto: arrotonda(costoProdotto, 2) || 0 };
}

/**
 * Toglie dalle righe i campi null, così un costruttore che fa parseFloat sui campi presenti
 * non trasforma «vuoto» in NaN.
 */
export function righeSenzaCampiVuoti(prodotti) {
  return (Array.isArray(prodotti) ? prodotti : []).map((r) => {
    const out = {};
    Object.keys(r || {}).forEach((k) => {
      if (r[k] !== null && r[k] !== undefined) out[k] = r[k];
    });
    return out;
  });
}

/**
 * Righe da mostrare in «Completa».
 * Se la scheda non c'è, o ha solo la riga vuota, prende prodotti, dosi, quantità e acqua
 * dalla miscela prevista sul lavoro. Una scheda già compilata non si tocca.
 * Senza prodotti in miscela non inventa righe.
 * @returns {{ daMiscela: boolean, prodotti: Array, acquaEttolitriPerEttaro: number|null, acquaEttolitriTotali: number|null }}
 */
export function prodottiSchedaDaMiscelaLavoro(lavoro, trattamento, superficieHa, anagrafica, extra = {}) {
  const acquaDi = (src) => ({
    acquaEttolitriPerEttaro: numeroFinito(src && src.acquaEttolitriPerEttaro),
    acquaEttolitriTotali: numeroFinito(src && src.acquaEttolitriTotali)
  });
  const compilato = !!(trattamento && !trattamentoHaSoloRigaVuota(trattamento));
  const superficie = superficieComeScarico(lavoro, extra.terreno || null)
    || superficieHa;
  const ctxQ = {
    lavoro,
    terreno: extra.terreno || null,
    movimenti: extra.movimenti || [],
    superficieHa: superficie
  };
  if (compilato) {
    const salvati = Array.isArray(trattamento.prodotti) ? trattamento.prodotti : [];
    const prodotti = salvati.length
      ? allineaQuantitaProdottiLettura(salvati, ctxQ)
      : [{
        prodottoId: null,
        prodotto: trattamento.prodotto || '',
        dosaggio: numeroFinito(trattamento.dosaggio),
        costo: numeroFinito(trattamento.costoProdotto) || 0
      }];
    return { daMiscela: false, prodotti, ...acquaDi(trattamento) };
  }
  const da = righeTrattamentoDaMiscela(lavoro && lavoro.miscelaPrevista, superficie);
  if (!da.prodotti.length) {
    return {
      daMiscela: false,
      prodotti: [{ prodottoId: null, prodotto: '', dosaggio: null, costo: 0 }],
      ...acquaDi(trattamento)
    };
  }
  const conCosti = applicaCostiDaAnagrafica(allineaQuantitaProdottiLettura(da.prodotti, ctxQ), anagrafica);
  return {
    daMiscela: true,
    prodotti: conCosti.prodotti,
    acquaEttolitriPerEttaro: da.acquaEttolitriPerEttaro,
    acquaEttolitriTotali: da.acquaEttolitriTotali
  };
}

/**
 * Testo dello stato vuoto di Trattamenti o Concimazioni.
 * Senza Manodopera non cita Gestione Lavori: la CTA visibile è solo il Diario.
 */
export function testoStatoVuotoRegistro({ coltura, categoria, hasManodopera } = {}) {
  const concimazione = String(categoria || '') === 'concimazione';
  const nomeCategoria = concimazione ? 'Concimazione' : 'Trattamenti';
  const dove = `sul terreno a ${coltura || 'orticole'} già collegato a una campagna`;
  const dopo = concimazione
    ? 'Poi torna in questa pagina e premi Completa per inserire prodotto e dose.'
    : 'Poi torna in questa pagina e premi Completa per inserire prodotto, dose e Leggi scheda.';
  if (hasManodopera) {
    return `Registra un'attività nel Diario oppure un lavoro con Nuovo lavoro in Gestione Lavori, di categoria ${nomeCategoria}, ${dove}. ${dopo}`;
  }
  return `Registra un'attività nel Diario, di categoria ${nomeCategoria}, ${dove}. ${dopo}`;
}

/** Vero se il trattamento ha ancora solo la riga prodotto vuota (nessun dato reale da proteggere). */
export function trattamentoHaSoloRigaVuota(trattamento) {
  if (!trattamento) return false;
  const righe = Array.isArray(trattamento.prodotti) ? trattamento.prodotti : [];
  if (righe.length > 1) return false;
  if (String(trattamento.prodotto || '').trim()) return false;
  if (!righe.length) return true;
  const r = righe[0] || {};
  const vuoto = (v) => v == null || v === '' || (typeof v === 'number' && !Number.isFinite(v));
  return !r.prodottoId
    && !String(r.prodotto || '').trim()
    && vuoto(r.dosaggio)
    && vuoto(r.quantita)
    && (vuoto(r.costo) || Number(r.costo) === 0)
    && !rigaHaConferma(r);
}

function stessoCampo(a, b) {
  return String(a.terrenoId || '') !== '' && String(a.terrenoId) === String(b.terrenoId || '');
}

/**
 * Avvisi non bloccanti su numero massimo e intervallo.
 * Conto per lo stesso prodotto, lo stesso campo, nell'anno.
 * Senza conferma non inventa la soglia.
 */
export function avvisoImpieghiEIntervallo(input = {}) {
  const messaggi = [];
  const data = dataRegistro(input.data) || new Date();
  const anno = data.getFullYear();
  const terrenoId = input.terrenoId || null;
  const corrente = {
    prodottoId: input.prodottoId || null,
    nome: input.nome || input.prodotto || '',
    terrenoId
  };
  const conferma = input.conferma || null;
  const haSoglia = conferma && (
    numeroFinito(conferma.impieghiMassimiAnno) != null ||
    numeroFinito(conferma.giorniMinimiTraPassaggi) != null
  );
  if (!haSoglia) {
    messaggi.push('Per ' + (corrente.nome || 'questo prodotto') + ' non c\'è una conferma dell\'azienda: il controllo sul numero massimo e sull\'intervallo non si può fare.');
  } else {
    const precedenti = (Array.isArray(input.precedenti) ? input.precedenti : []).filter((p) => {
      if (!p || (input.escludiId && p.id && String(p.id) === String(input.escludiId))) return false;
      const d = dataRegistro(p.data);
      if (!d || d.getFullYear() !== anno) return false;
      if (!stessoCampo({ terrenoId }, p)) return false;
      return stessoProdotto(corrente, p);
    });
    const max = numeroFinito(conferma.impieghiMassimiAnno);
    if (max != null && precedenti.length >= max) {
      messaggi.push((corrente.nome || 'Il prodotto') + ' su questo campo è già al numero massimo di impieghi nell\'anno (' + max + ').');
    }
    const minGiorni = numeroFinito(conferma.giorniMinimiTraPassaggi);
    if (minGiorni != null && precedenti.length) {
      const ultimo = precedenti
        .map((p) => dataRegistro(p.data))
        .filter(Boolean)
        .sort((a, b) => b.getTime() - a.getTime())[0];
      if (ultimo) {
        const giorni = Math.round((data.getTime() - ultimo.getTime()) / 86400000);
        if (giorni < minGiorni) {
          messaggi.push('L\'ultimo passaggio registrato di ' + (corrente.nome || 'questo prodotto') + ' su questo campo è troppo vicino (' + giorni + ' giorni, ne servono almeno ' + minGiorni + ').');
        }
      }
    }
  }
  if (input.includiNotaNonRegistrato) messaggi.push(NOTA_PASSAGGIO_NON_REGISTRATO);
  return { avvisi: messaggi, blocca: false };
}

/**
 * Se la quantità di prodotto e l'acqua usata non tornano con la dose per ettolitro, avvisa.
 * 1 ettolitro = 100 litri, quindi quantità attesa = dose per ettolitro × ettolitri.
 */
export function avvisoDiluizione({ nome, quantita, ettolitriTotali, dosePerEttolitro } = {}) {
  const q = numeroFinito(quantita);
  const hl = numeroFinito(ettolitriTotali);
  const dose = numeroFinito(dosePerEttolitro);
  if (q == null || hl == null || dose == null || hl <= 0) return null;
  const attesa = dose * hl;
  const scarto = Math.abs(q - attesa);
  const tolleranza = Math.max(0.05, Math.abs(attesa) * 0.05);
  if (scarto <= tolleranza) return null;
  const etichetta = nome || 'Il prodotto';
  return etichetta + ': la quantità (' + arrotonda(q, 2) + ') e l\'acqua usata (' + arrotonda(hl, 2) + ' hl) non tornano con la dose per ettolitro confermata (' + dose + ', attesi circa ' + arrotonda(attesa, 2) + ').';
}

export function avvisiRegistrazione(input = {}) {
  const messaggi = [];
  const prodotti = Array.isArray(input.prodotti) ? input.prodotti : [];
  prodotti.forEach((row) => {
    const conferma = rigaHaConferma(row) ? row : null;
    const esito = avvisoImpieghiEIntervallo({
      data: input.data,
      terrenoId: input.terrenoId,
      prodottoId: row.prodottoId,
      nome: row.prodotto || row.nome,
      conferma,
      precedenti: input.precedenti,
      escludiId: input.escludiId,
      includiNotaNonRegistrato: false
    });
    messaggi.push(...esito.avvisi);
    const dil = avvisoDiluizione({
      nome: row.prodotto || row.nome,
      quantita: row.quantita,
      ettolitriTotali: input.ettolitriTotali,
      dosePerEttolitro: row.dosePerEttolitroScheda
    });
    if (dil) messaggi.push(dil);
  });
  return { avvisi: messaggiUnici(messaggi), blocca: false };
}

export function valutaCancellazioneRegistro(trattamento, opzioni = {}) {
  // `scaricoMagazzinoStornato`: vigneto/frutteto eliminano anche le uscite collegate (giacenza ripristinata).
  const notaMagazzino = opzioni.scaricoMagazzinoStornato === true
    ? 'Gli scarichi di magazzino collegati vengono stornati e la giacenza dei prodotti ripristinata.'
    : 'I movimenti di magazzino collegati restano: non si tolgono insieme al registro.';
  if (!trattamentoHaConferma(trattamento)) {
    return { consentita: true, messaggio: notaMagazzino };
  }
  const ora = dataRegistro(opzioni.ora) || new Date();
  const data = dataRegistro(trattamento && trattamento.data);
  const limite = new Date(ora.getTime());
  limite.setFullYear(limite.getFullYear() - ANNI_CONSERVAZIONE_REGISTRO);
  const recente = !data || data > limite;
  if (recente && opzioni.exportConfermato !== true) {
    return {
      consentita: false,
      messaggio: 'Questo trattamento è nel registro privato e non ha ancora tre anni. Esporta il registro prima di cancellarlo. ' + notaMagazzino
    };
  }
  return {
    consentita: true,
    messaggio: 'Il registro è stato esportato, oppure sono passati almeno tre anni. ' + notaMagazzino
  };
}

function testoExportSicuro(value) {
  if (value == null) return '';
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  const s = String(value);
  if (s === 'NaN' || s === 'Infinity' || s === '-Infinity') return '';
  return s;
}

function csvCella(value) {
  const s = testoExportSicuro(value);
  if (/[",\n\r;]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function xmlTesto(value) {
  return testoExportSicuro(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const COLONNE_EXPORT = [
  ['azienda', 'azienda'],
  ['indirizzo', 'indirizzo'],
  ['recapiti', 'recapiti'],
  ['dati_fiscali', 'datiFiscali'],
  ['data', 'data'],
  ['terreno', 'terreno'],
  ['coltura', 'coltura'],
  ['varieta', 'varieta'],
  ['ettari', 'ettari'],
  ['prodotto', 'prodotto'],
  ['quantita', 'quantita'],
  ['unita', 'unita'],
  ['dose_per_ettaro', 'dosePerEttaro'],
  ['dose_per_ettolitro', 'dosePerEttolitro'],
  ['acqua_ettolitri_totali', 'acquaEttolitriTotali'],
  ['acqua_ettolitri_per_ettaro', 'acquaEttolitriPerEttaro'],
  ['numero_registrazione', 'numeroRegistrazione'],
  ['principio_attivo', 'principioAttivo'],
  ['fonte', 'fonte'],
  ['data_lettura', 'dataLettura'],
  ['avversita', 'avversita'],
  ['giorni_carenza', 'giorniCarenza'],
  ['specie', 'specie'],
  ['confermato_da', 'confermatoDa'],
  ['confermato_il', 'confermatoIl'],
  ['operatore', 'operatore'],
  ['macchina', 'macchina']
];

/**
 * Data export YYYY-MM-DD sul calendario locale (non UTC di toISOString).
 * Stringhe già `YYYY-MM-DD` restano invariate; non inventa date.
 * @param {*} value
 * @returns {string}
 */
export function dataExportRegistro(value) {
  if (value == null || value === '') return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const soloGiorno = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (soloGiorno) return soloGiorno[1];
  }
  const d = dataRegistro(value);
  if (!d) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

/**
 * Nome macchina in export, altrimenti id. Non inventa controllo funzionale.
 * @param {object} [intervento]
 * @returns {string}
 */
export function etichettaMacchinaExport(intervento = {}) {
  const nome = String(intervento.macchinaNome || '').trim();
  if (nome) return nome;
  const macchina = String(intervento.macchina || '').trim();
  if (macchina) return macchina;
  return String(intervento.macchinaId || '').trim();
}

function testoClassificazioneConcime(value) {
  return String(value == null ? '' : value).trim();
}

function tipoRigaClassificazione(riga) {
  return testoClassificazioneConcime(riga && riga.tipoRiga).toLowerCase();
}

function categoriaCatalogoClassificazione(riga) {
  const diretta = testoClassificazioneConcime(riga && riga.categoria).toLowerCase();
  if (diretta === 'trattamenti' || diretta === 'concimazione') return diretta;
  const nested = riga && riga.trattamento;
  const daNested = testoClassificazioneConcime(nested && nested.categoria).toLowerCase();
  if (daNested === 'trattamenti' || daNested === 'concimazione') return daNested;
  return '';
}

function tipoLavoroVeroClassificazione(riga) {
  const diretto = testoClassificazioneConcime(riga && riga.tipoLavoro);
  if (diretto) return diretto;
  const nested = riga && riga.trattamento;
  return testoClassificazioneConcime(nested && nested.tipoLavoro);
}

function eTipoTrattamentoFertilizzante(riga) {
  if (!riga || typeof riga !== 'object') return false;
  if (testoClassificazioneConcime(riga.tipoTrattamento).toLowerCase() === 'fertilizzante') return true;
  const nested = riga.trattamento;
  return !!(nested && testoClassificazioneConcime(nested.tipoTrattamento).toLowerCase() === 'fertilizzante');
}

/**
 * Parole di concimazione sul solo tipo lavoro di catalogo.
 * Non legge nomi liberi, note o etichette.
 * @param {*} value
 * @returns {boolean}
 */
export function tipoLavoroSembraConcimazione(value) {
  const n = testoClassificazioneConcime(value).toLowerCase();
  if (!n) return false;
  return n.includes('concim')
    || n.includes('fertirrig')
    || n.includes('letam')
    || n.includes('liquam');
}

/**
 * Concimazione fuori dagli export fitosanitari.
 * Non usa lavoroNome, nome, note o lavoroLabel.
 * Se tipoRiga è presente vale quello; poi fertilizzante; poi categoria di catalogo.
 * Le parole valgono solo sul tipoLavoro vero quando la categoria è sconosciuta.
 * Nel dubbio la riga resta un trattamento.
 * @param {object|null|undefined} riga
 * @returns {boolean}
 */
export function eRigaConcimazioneRegistro(riga) {
  if (!riga || typeof riga !== 'object') return true;
  const tipoRiga = tipoRigaClassificazione(riga);
  if (tipoRiga === 'concimazione') return true;
  if (tipoRiga) return false;
  const nestedTipo = tipoRigaClassificazione(riga.trattamento);
  if (nestedTipo === 'concimazione') return true;
  if (nestedTipo) return false;
  if (eTipoTrattamentoFertilizzante(riga)) return true;
  const categoria = categoriaCatalogoClassificazione(riga);
  if (categoria === 'concimazione') return true;
  if (categoria === 'trattamenti') return false;
  return tipoLavoroSembraConcimazione(tipoLavoroVeroClassificazione(riga));
}

function eInterventoConcimazioneExport(intervento) {
  return eRigaConcimazioneRegistro(intervento);
}

/**
 * @param {object[]} [interventi]
 * @param {{ nomiOperatori?: Map|Object }} [opzioni]
 */
export function righeExportRegistro(interventi = [], opzioni = {}) {
  const nomiOperatori = (opzioni && opzioni.nomiOperatori) || {};
  const out = [];
  (interventi || []).forEach((intervento) => {
    if (eInterventoConcimazioneExport(intervento)) return;
    const prodotti = Array.isArray(intervento.prodotti) && intervento.prodotti.length
      ? intervento.prodotti
      : [{ prodotto: intervento.prodotto || '' }];
    prodotti.forEach((row) => {
      const rif = row.riferimentoRiga || {};
      const numeroRegistrazione = String(
        rif.numeroRegistrazione
        || row.numeroRegistrazione
        || row.numeroRegistrazioneLetto
        || rif.numeroRegistrazioneLetto
        || ''
      ).trim();
      const dosePerEttaro = row.dosaggio != null ? row.dosaggio : (row.dosePerEttaro != null ? row.dosePerEttaro : '');
      out.push({
        azienda: intervento.azienda || '',
        indirizzo: intervento.indirizzo || '',
        recapiti: intervento.recapiti || '',
        datiFiscali: intervento.datiFiscali || '',
        data: dataExportRegistro(intervento.data),
        terreno: intervento.terreno || '',
        coltura: intervento.coltura || '',
        varieta: intervento.varieta || '',
        ettari: numeroExportRegistro(intervento.ettari),
        prodotto: row.prodotto || row.nome || '',
        quantita: numeroExportRegistro(row.quantita),
        unita: row.unita || row.unitaDosaggio || '',
        dosePerEttaro: numeroExportRegistro(dosePerEttaro),
        dosePerEttolitro: eUnitaAPezzi(row.unita || row.unitaDosaggio)
          ? ''
          : numeroExportRegistro(row.dosePerEttolitroScheda),
        acquaEttolitriTotali: numeroExportRegistro(intervento.acquaEttolitriTotali),
        acquaEttolitriPerEttaro: numeroExportRegistro(intervento.acquaEttolitriPerEttaro),
        numeroRegistrazione,
        principioAttivo: row.principioAttivo || '',
        fonte: row.fonteScheda || row.fonte || '',
        dataLettura: row.dataLetturaScheda || row.dataLettura || '',
        avversita: row.avversita || '',
        giorniCarenza: numeroExportRegistro(
          row.giorniCarenzaConfermata != null ? row.giorniCarenzaConfermata : intervento.giorniCarenza
        ),
        specie: row.specieUsata || intervento.specie || '',
        confermatoDa: row.confermatoDa || '',
        confermatoIl: row.confermatoIl || '',
        operatore: etichettaOperatoreExport(intervento.operatore, nomiOperatori),
        macchina: etichettaMacchinaExport(intervento)
      });
    });
  });
  return out;
}

export function registroToCsv(righe) {
  const header = COLONNE_EXPORT.map((c) => c[0]).join(';');
  const lines = (righe || []).map((row) => COLONNE_EXPORT.map((c) => csvCella(row[c[1]])).join(';'));
  return '\uFEFF' + [header, ...lines].join('\r\n');
}

export function registroToXml(righe) {
  const body = (righe || []).map((row) => {
    const campi = COLONNE_EXPORT.map((c) => '<' + c[0] + '>' + xmlTesto(row[c[1]]) + '</' + c[0] + '>').join('');
    return '<trattamento>' + campi + '</trattamento>';
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8"?><registroTrattamenti privato="true">' + body + '</registroTrattamenti>';
}

export function aziendaDaTenant(tenant = {}) {
  const recapiti = [tenant.telefono, tenant.email].filter(Boolean).join(' · ');
  const fiscali = [tenant.partitaIva ? 'P.IVA ' + tenant.partitaIva : '', tenant.codiceFiscale ? 'CF ' + tenant.codiceFiscale : '']
    .filter(Boolean)
    .join(' · ');
  return {
    azienda: tenant.nome || tenant.ragioneSociale || '',
    indirizzo: tenant.indirizzo || tenant.sede || '',
    recapiti,
    datiFiscali: fiscali
  };
}

export function unisciConfermaSpecie(prodotto, specie, riga) {
  const slug = slugConferma(specie);
  const conferme = prodotto && prodotto.confermeSpecie && typeof prodotto.confermeSpecie === 'object'
    ? { ...prodotto.confermeSpecie }
    : {};
  const campi = { ...campiConfermaRiga(riga), specieUsata: specie || (riga && riga.specieUsata) || null };
  if (slug && riga && rigaHaConferma(riga)) conferme[slug] = campi;
  const chiave = chiaveConfermaScheda(campi);
  if (chiave && riga && rigaHaConferma(riga)) conferme[chiave] = campi;
  const out = {
    numeroRegistrazione: (riga && riga.riferimentoRiga && riga.riferimentoRiga.numeroRegistrazione) || (prodotto && prodotto.numeroRegistrazione) || null,
    principioAttivo: (riga && riga.principioAttivo) || (prodotto && prodotto.principioAttivo) || null,
    fonteScheda: (riga && riga.fonteScheda) || FONTE_OPEN_DATA_FITOSANITARI,
    dataLetturaScheda: (riga && riga.dataLetturaScheda) || null,
    confermeSpecie: conferme
  };
  if (riga && riga.titolare) out.titolare = String(riga.titolare);
  if (riga && riga.statoAmministrativoScheda) out.statoAmministrativoScheda = String(riga.statoAmministrativoScheda);
  if (riga && riga.dataVariazioneScheda) out.dataVariazioneScheda = String(riga.dataVariazioneScheda);
  if (riga && riga.dataScadenzaAutorizzazioneScheda) {
    out.dataScadenzaAutorizzazioneScheda = String(riga.dataScadenzaAutorizzazioneScheda);
  }
  return out;
}

export function testoStatoLetturaScheda(prodotto) {
  if (!prodotto || String(prodotto.categoria || '').toLowerCase() !== 'fitofarmaci') return '';
  const cls = classificaStatoAmministrativo(prodotto.statoAmministrativoScheda);
  if (cls === 'non_verificato') return '';
  return String(prodotto.statoAmministrativoScheda || '').trim();
}

function escAttrSemaforo(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');
}

/** Pallino accanto al nome. Verde se ancora in commercio, rosso se revocato, scaduto o sospeso. Nessun pallino se lo stato non è stato verificato sul CSV. */
export function htmlSemaforoLetturaScheda(prodotto) {
  const titolo = testoStatoLetturaScheda(prodotto);
  if (!titolo) return '';
  const cls = classificaStatoAmministrativo(prodotto.statoAmministrativoScheda);
  const colore = cls === 'autorizzato' ? 'green' : 'red';
  const t = escAttrSemaforo(titolo);
  return '<span class="gfv-semaforo gfv-semaforo--' + colore + '" title="' + t + '" role="img" aria-label="' + t + '"></span>';
}

export function confermaSpecieSalvata(prodotto, specie) {
  if (!prodotto || !prodotto.confermeSpecie || !specie) return null;
  const slug = slugConferma(specie);
  return prodotto.confermeSpecie[slug] || null;
}

export function confermaSchedaSalvata(prodotto, riga) {
  const chiave = chiaveConfermaScheda(riga || {});
  if (!chiave || !prodotto || !prodotto.confermeSpecie) return null;
  return prodotto.confermeSpecie[chiave] || null;
}

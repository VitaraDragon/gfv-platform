/**
 * Export in sola lettura dei trattamenti (Fase 5).
 * Righe e colonne, senza DOM e senza Firestore.
 * Export A: lavori, nessun dato fitosanitario.
 * Export B: registro UE/AGEA, una riga per prodotto. L'elenco colonne è l'unico punto da estendere.
 * @module modules/trattamenti/services/registro-unico-export
 */

import { dataExportRegistro, numeroExportRegistro } from '../../../shared/js/registro-trattamenti.js';
import { etichettaOperatoreExport } from '../../../shared/js/registro-operatore.js';
import { testoAttribuzioneOpenData } from '../../../shared/js/registro-trattamenti-fonte.js';
import { eRecordFertilizzante } from './registro-unico.js';
import { pulisciNoteDaIdTecnici } from '../../../shared/js/note-agricole.js';

export const NOTA_EXPORT_PRIVATO = 'Registro privato. GFV non invia nulla al SIAN.';

/** Lavori di trattamento, senza dose/carenza/scheda. «Prodotti usati» è testo libero (Opzione A). */
export const COLONNE_EXPORT_BASE = Object.freeze([
  { id: 'data', etichetta: 'Data' },
  { id: 'terreno', etichetta: 'Terreno' },
  { id: 'coltura', etichetta: 'Coltura' },
  { id: 'superficieHa', etichetta: 'Superficie (ha)' },
  { id: 'operatore', etichetta: 'Operatore' },
  { id: 'prodottiUsati', etichetta: 'Prodotti usati' },
  { id: 'macchina', etichetta: 'Macchina' },
  { id: 'note', etichetta: 'Note' }
]);

/**
 * Registro UE/AGEA. L'ordine di questo elenco è l'ordine del file.
 * Una circolare nuova estende o sostituisce l'elenco: le righe lo seguono.
 */
export const COLONNE_EXPORT_REGISTRO_UE = Object.freeze([
  { id: 'prodotto', etichetta: 'Prodotto' },
  { id: 'numeroRegistrazione', etichetta: 'N. registrazione' },
  { id: 'data', etichetta: 'Data' },
  { id: 'ora', etichetta: 'Ora' },
  { id: 'appezzamento', etichetta: 'Appezzamento / parcella' },
  { id: 'coltura', etichetta: 'Coltura' },
  { id: 'codiceColtura', etichetta: 'Codice coltura EPPO/AGEA' },
  { id: 'bbch', etichetta: 'Stadio BBCH' },
  { id: 'superficieHa', etichetta: 'Superficie (ha)' },
  { id: 'doseHa', etichetta: 'Dose/ha' },
  { id: 'quantitaTotale', etichetta: 'Quantità totale' },
  { id: 'unita', etichetta: 'Unità' },
  { id: 'avversita', etichetta: 'Avversità' },
  { id: 'operatore', etichetta: 'Operatore' },
  { id: 'patentino', etichetta: 'Patentino' },
  { id: 'macchina', etichetta: 'Macchina' },
  { id: 'controlloFunzionale', etichetta: 'Controllo funzionale' },
  { id: 'giorniCarenza', etichetta: 'Giorni di carenza' },
  { id: 'note', etichetta: 'Note' }
]);

const CHIAVI_BASE = COLONNE_EXPORT_BASE.map((colonna) => colonna.id);

function testo(value) {
  return String(value == null ? '' : value).trim();
}

function primoTesto(...valori) {
  for (let i = 0; i < valori.length; i += 1) {
    const pulito = testo(valori[i]);
    if (pulito && pulito !== '-' && pulito !== '—') return pulito;
  }
  return '';
}

function primoNumero(...valori) {
  for (let i = 0; i < valori.length; i += 1) {
    const value = valori[i];
    if (value == null || value === '') continue;
    const n = typeof value === 'number' ? value : parseFloat(String(value).replace(',', '.'));
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function sembraConsigliato(value) {
  return /consigliat/i.test(testo(value));
}

/**
 * Testo di cella. I valori che iniziano con = + - @ non diventano formule.
 * @param {*} value
 * @returns {string}
 */
export function testoCellaExport(value) {
  if (value == null) return '';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    const s = String(value);
    return /^[=+\-@]/.test(s) ? "'" + s : s;
  }
  const raw = String(value);
  if (raw === 'NaN' || raw === 'Infinity' || raw === '-Infinity') return '';
  const t = raw.trim();
  if (!t) return '';
  if (/^[=+\-@]/.test(t)) return "'" + t;
  return t;
}

/**
 * Numero finito resta numero (cella Excel numerica). Il resto è testo protetto.
 * @param {*} value
 * @returns {number|string}
 */
export function valoreExcelExport(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return testoCellaExport(value);
}

function csvCella(value) {
  const s = testoCellaExport(value);
  if (/[",\n\r;]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function numeroDose(value) {
  if (sembraConsigliato(value)) return '';
  return numeroExportRegistro(value);
}

function carenzaValida(value) {
  if (value == null || value === '' || sembraConsigliato(value)) return '';
  const n = primoNumero(value);
  if (n == null || n < 0) return '';
  return numeroExportRegistro(n);
}

function superficieExport(value) {
  const n = primoNumero(value);
  if (n == null || n < 0) return '';
  return numeroExportRegistro(n);
}

function tipoRigaConcimazione(riga) {
  return testo(riga && riga.tipoRiga).toLowerCase() === 'concimazione';
}

function nomeSembraConcimazione(value) {
  const n = testo(value).toLowerCase();
  if (!n) return false;
  return n.includes('concim')
    || n.includes('fertirrig')
    || n.includes('letam')
    || n.includes('liquam');
}

/**
 * Concimazione o fertilizzante: fuori da entrambi gli export.
 * Vale `tipoRiga === 'concimazione'` e ogni tipo della categoria, non solo il nome esatto.
 * @param {object|null|undefined} riga
 * @returns {boolean}
 */
export function eRigaConcimazioneExport(riga) {
  if (!riga || typeof riga !== 'object') return true;
  if (tipoRigaConcimazione(riga)) return true;
  if (eRecordFertilizzante(riga)) return true;
  const annidato = riga.trattamento;
  if (annidato && tipoRigaConcimazione(annidato)) return true;
  if (annidato && eRecordFertilizzante(annidato)) return true;
  const campi = [
    riga.tipoTrattamento,
    riga.categoria,
    riga.tipoLavoro,
    riga.lavoroLabel,
    riga.lavoroNome,
    annidato && annidato.tipoTrattamento,
    annidato && annidato.categoria,
    annidato && annidato.tipoLavoro
  ];
  return campi.some((value) => {
    const t = testo(value).toLowerCase();
    return t === 'concimazione' || t === 'fertilizzante' || nomeSembraConcimazione(value);
  });
}

function scheda(riga) {
  return riga && riga.trattamento && typeof riga.trattamento === 'object' ? riga.trattamento : null;
}

function campiBaseDi(riga) {
  const t = scheda(riga);
  return {
    data: (t && t.data != null && t.data !== '') ? t.data : riga.data,
    terreno: primoTesto(riga.terrenoNome, riga.terrenoLabel, riga.terreno),
    coltura: primoTesto(riga.coltura, riga.colturaNome, riga.vignetoNome, riga.fruttetoNome),
    superficie: primoNumero(
      t && t.superficieTrattata,
      riga.superficieTrattata,
      riga.superficieLavorata
    ),
    operatore: primoTesto(t && t.operatore, riga.operatore),
    prodottiUsati: primoTesto(
      riga.prodottiUsatiTesto,
      t && t.prodottiUsatiTesto
    ),
    macchina: primoTesto(t && t.macchinaNome, riga.macchinaNome),
    note: pulisciNoteDaIdTecnici(primoTesto(t && t.note, riga.note))
  };
}

function rigaBase(campi, nomiOperatori) {
  return {
    data: dataExportRegistro(campi.data),
    terreno: campi.terreno || '',
    coltura: campi.coltura || '',
    superficieHa: superficieExport(campi.superficie),
    operatore: etichettaOperatoreExport(campi.operatore, nomiOperatori),
    prodottiUsati: campi.prodottiUsati || '',
    macchina: campi.macchina || '',
    note: pulisciNoteDaIdTecnici(campi.note || '')
  };
}

/** Valori operatore ancora grezzi, prima della risoluzione del nome. */
export function operatoriGrezziExport(righe) {
  return (righe || []).map((riga) => {
    const t = scheda(riga);
    return primoTesto(t && t.operatore, riga && riga.operatore);
  });
}

/**
 * Una riga per lavoro o attività. Nessuna chiave fitosanitaria.
 * @param {object[]} righe
 * @param {{ nomiOperatori?: Map|Object, etichettaColtura?: (riga: object) => string }} [opzioni]
 * @returns {object[]}
 */
export function righeExportBase(righe, opzioni = {}) {
  const opts = opzioni || {};
  const etichetta = opts.etichettaColtura;
  const out = [];
  (righe || []).forEach((riga) => {
    if (!riga || eRigaConcimazioneExport(riga)) return;
    const campi = campiBaseDi(riga);
    if (typeof etichetta === 'function') {
      const nome = primoTesto(etichetta(riga));
      if (nome) campi.coltura = nome;
    }
    const voce = rigaBase(campi, opts.nomiOperatori);
    CHIAVI_BASE.forEach((chiave) => {
      if (!Object.prototype.hasOwnProperty.call(voce, chiave)) voce[chiave] = '';
    });
    out.push(voce);
  });
  return out;
}

function fase3(riga) {
  return (riga && riga.fase3) || {};
}

function numeroRegistrazioneDi(prodotto) {
  if (!prodotto) return '';
  const rif = prodotto.riferimentoRiga || {};
  return testo(
    rif.numeroRegistrazione
    || prodotto.numeroRegistrazione
    || prodotto.numeroRegistrazioneLetto
    || rif.numeroRegistrazioneLetto
  );
}

function patentinoDi(riga) {
  const extra = fase3(riga);
  return testo(extra.patentinoOperatore || riga.patentinoOperatore)
    || testo(extra.numeroPatentino || riga.numeroPatentino);
}

function unitaDi(prodotto) {
  if (!prodotto) return '';
  const u = testo(prodotto.unita || prodotto.unitaDosaggio);
  if (!u || sembraConsigliato(u)) return '';
  return u;
}

function prodottiDellaRiga(riga) {
  if (!riga || riga.haRecord !== true) return [null];
  const lista = Array.isArray(riga.prodotti) ? riga.prodotti.filter(Boolean) : [];
  if (lista.length) return lista;
  const nome = testo(riga.prodotto);
  if (nome) return [{ prodotto: nome }];
  return [null];
}

function rigaRegistro(riga, prodotto, nomiOperatori) {
  const extra = fase3(riga);
  const conScheda = riga.haRecord === true && prodotto;
  const dose = conScheda
    ? numeroDose(prodotto.dosaggio != null ? prodotto.dosaggio : prodotto.dosePerEttaro)
    : '';
  const quantita = conScheda ? numeroDose(prodotto.quantita) : '';
  return {
    prodotto: conScheda ? testo(prodotto.prodotto || prodotto.nome) : '',
    numeroRegistrazione: conScheda ? numeroRegistrazioneDi(prodotto) : '',
    data: dataExportRegistro(riga.data),
    ora: testo(extra.oraTrattamento),
    appezzamento: primoTesto(extra.parcella, riga.terreno, riga.terrenoNome),
    coltura: testo(riga.coltura),
    codiceColtura: testo(extra.codiceColturaEppo),
    bbch: testo(extra.stadioFenologicoBbch),
    superficieHa: superficieExport(riga.superficieTrattata),
    doseHa: dose,
    quantitaTotale: quantita,
    unita: conScheda ? unitaDi(prodotto) : '',
    avversita: primoTesto(
      prodotto && prodotto.avversita,
      prodotto && prodotto.avversitaPianificata,
      riga && riga.avversita,
      riga && riga.avversitaPianificata
    ),
    operatore: etichettaOperatoreExport(riga.operatore, nomiOperatori),
    patentino: patentinoDi(riga),
    macchina: testo(riga.macchinaNome),
    controlloFunzionale: dataExportRegistro(extra.dataControlloFunzionale) || testo(extra.dataControlloFunzionale),
    giorniCarenza: conScheda
      ? carenzaValida(prodotto.giorniCarenzaConfermata != null ? prodotto.giorniCarenzaConfermata : riga.giorniCarenza)
      : '',
    note: pulisciNoteDaIdTecnici(testo(riga.note))
  };
}

/**
 * Una riga per prodotto. Senza scheda i dati fitosanitari restano vuoti.
 * @param {object[]} righe
 * @param {{ nomiOperatori?: Map|Object, colonne?: Array<{ id: string, etichetta: string }> }} [opzioni]
 * @returns {object[]}
 */
export function righeExportRegistroUe(righe, opzioni = {}) {
  const opts = opzioni || {};
  const out = [];
  (righe || []).forEach((riga) => {
    if (!riga || eRigaConcimazioneExport(riga)) return;
    prodottiDellaRiga(riga).forEach((prodotto) => {
      out.push(rigaRegistro(riga, prodotto, opts.nomiOperatori));
    });
  });
  return out;
}

/**
 * @param {Array<{ id: string, etichetta: string }>} colonne
 * @param {object[]} righe
 * @returns {{ intestazioni: string[], righe: Array<Array<number|string>> }}
 */
export function matriceExport(colonne, righe) {
  const elenco = colonne || [];
  return {
    intestazioni: elenco.map((colonna) => colonna.etichetta),
    righe: (righe || []).map((riga) => elenco.map((colonna) => valoreExcelExport(riga[colonna.id])))
  };
}

/**
 * CSV con punto e virgola, BOM e celle protette dalle formule.
 * @param {string[]} intestazioni
 * @param {Array<Array<number|string>>} righe
 * @returns {string}
 */
export function testoCsvExport(intestazioni, righe) {
  const header = (intestazioni || []).map((cella) => csvCella(cella)).join(';');
  const lines = (righe || []).map((riga) => (riga || []).map((cella) => csvCella(cella)).join(';'));
  return '\uFEFF' + [header, ...lines].join('\r\n');
}

function righeMeta(meta) {
  const m = meta || {};
  const azienda = m.azienda || {};
  const out = [];
  if (testo(azienda.azienda)) out.push(['Azienda', testo(azienda.azienda)]);
  if (testo(azienda.indirizzo)) out.push(['Indirizzo', testo(azienda.indirizzo)]);
  if (testo(azienda.recapiti)) out.push(['Recapiti', testo(azienda.recapiti)]);
  if (testo(azienda.datiFiscali)) out.push(['Dati fiscali', testo(azienda.datiFiscali)]);
  if (testo(m.periodo)) out.push(['Periodo', testo(m.periodo)]);
  if (testo(m.filtri)) out.push(['Filtri', testo(m.filtri)]);
  return out;
}

function dataLetturaRighe(righe) {
  let trovata = '';
  (righe || []).forEach((riga) => {
    (riga.prodotti || []).forEach((prodotto) => {
      const data = testo(prodotto && (prodotto.dataLetturaScheda || prodotto.dataLettura));
      if (data && data > trovata) trovata = data;
    });
    const diretta = testo(riga.dataLetturaScheda);
    if (diretta && diretta > trovata) trovata = diretta;
  });
  return trovata;
}

/**
 * Documento pronto per Excel o PDF. Le colonne del registro seguono l'elenco configurabile.
 * @param {'base'|'registro'} tipo
 * @param {object[]} righeOggetto
 * @param {{ azienda?: object, periodo?: string, filtri?: string, colonne?: Array<{ id: string, etichetta: string }>, dataLettura?: string }} [meta]
 */
export function preparaDocumentoExport(tipo, righeOggetto, meta = {}) {
  const registro = tipo === 'registro';
  const colonne = (meta && meta.colonne) || (registro ? COLONNE_EXPORT_REGISTRO_UE : COLONNE_EXPORT_BASE);
  const matrice = matriceExport(colonne, righeOggetto);
  const chiusura = [NOTA_EXPORT_PRIVATO];
  if (registro) {
    chiusura.push(testoAttribuzioneOpenData(meta && meta.dataLettura));
  }
  return {
    tipo: registro ? 'registro' : 'base',
    titolo: registro ? 'Registro trattamenti' : 'Lavori di trattamento',
    nomeFile: registro ? 'registro-trattamenti-ue' : 'lavori-trattamenti',
    foglio: registro ? 'Registro' : 'Lavori',
    orizzontale: true,
    preambolo: righeMeta(meta),
    intestazioni: matrice.intestazioni,
    righe: matrice.righe,
    csv: testoCsvExport(matrice.intestazioni, matrice.righe),
    chiusura,
    colonne
  };
}

export { dataLetturaRighe };

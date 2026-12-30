/**
 * Scarica Excel e PDF degli export trattamenti.
 * Le librerie arrivano dai CDN già usati da Report e Vendemmia meccanica, solo al click.
 * Stile condiviso (verde GFV) per export base e registro UE/AGEA.
 * @module modules/trattamenti/js/registro-export-file
 */

import { aziendaDaTenant } from '../../../shared/js/registro-trattamenti.js';
import { formatEttari } from '../../../shared/js/formato-importi.js';
import { formattaQuantitaIt } from '../../../shared/js/formato-quantita.js';
import { risolviNomeUtente, risolviNomiOperatoriExport } from '../../../shared/js/registro-operatore.js';
import { pulisciNoteDaIdTecnici } from '../../../shared/js/note-agricole.js';
import {
  dataLetturaRighe,
  operatoriGrezziExport,
  preparaDocumentoExport,
  righeExportBase,
  righeExportRegistroUe
} from '../services/registro-unico-export.js';

const SRC_EXCEL = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
const SRC_PDF = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';

/** Verde GFV già usato in PELLE_ACCENT.trattamenti / dashboard. */
export const EXPORT_VERDE_GFV = '#2E7D32';
/** Verde molto chiaro per righe alternate (Material green 50). */
export const EXPORT_VERDE_CHIARO = '#E8F5E9';
const EXCEL_COL_MAX = 42;
const EXCEL_COL_MIN = 10;

function testo(value) {
  return String(value == null ? '' : value).trim();
}

const DATA_ISO_EXPORT = /^(\d{4})-(\d{2})-(\d{2})/;

/** Formato numero Excel italiano: il codice resta con il punto, Excel in Italia mostra la virgola. */
export const NUMFMT_EXCEL_EXPORT_IT = '#,##0.###';

/**
 * Data ISO → GG/MM/AAAA. Altri testi restano invariati.
 * @param {*} value
 * @returns {*}
 */
export function dataItalianaExportRegistro(value) {
  if (typeof value !== 'string') return value;
  const m = value.trim().match(DATA_ISO_EXPORT);
  if (!m) return value;
  return m[3] + '/' + m[2] + '/' + m[1];
}

/**
 * Cella PDF degli export non-Quaderno: date italiane e decimali con la virgola.
 * @param {*} value
 * @returns {*}
 */
export function cellaPdfExportItaliano(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return formattaQuantitaIt(value, 3) || String(value);
  }
  if (typeof value === 'string' && DATA_ISO_EXPORT.test(value.trim()) && value.trim().length <= 10) {
    return dataItalianaExportRegistro(value);
  }
  return value;
}

/**
 * Cella Excel degli export non-Quaderno: date italiane, numeri restano numerici.
 * @param {*} value
 * @returns {*}
 */
export function cellaExcelExportItaliano(value) {
  if (typeof value === 'string' && DATA_ISO_EXPORT.test(value.trim()) && value.trim().length <= 10) {
    return dataItalianaExportRegistro(value);
  }
  return value;
}

/**
 * Righe export non-Quaderno formattate per PDF o Excel.
 * @param {Array<Array<*>>} righe
 * @param {boolean} perPdf
 * @returns {Array<Array<*>>}
 */
export function formattaRigheExportNonQuaderno(righe, perPdf) {
  const fmt = perPdf ? cellaPdfExportItaliano : cellaExcelExportItaliano;
  return (righe || []).map((riga) => (riga || []).map((cella) => fmt(cella)));
}

/**
 * Applica il formato numerico italiano sulle celle numeriche dell'export non-Quaderno.
 * @param {object} ws
 * @param {number} headerRow
 * @param {number} dataCount
 * @param {number} colCount
 */
export function applicaNumFmtExportItaliano(ws, headerRow, dataCount, colCount) {
  if (!ws) return;
  for (let i = 0; i < dataCount; i += 1) {
    const row = ws.getRow(headerRow + 1 + i);
    for (let c = 1; c <= colCount; c += 1) {
      const cell = row.getCell(c);
      if (typeof cell.value === 'number' && Number.isFinite(cell.value)) {
        cell.numFmt = NUMFMT_EXCEL_EXPORT_IT;
      }
    }
  }
}

function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return { r: 46, g: 125, b: 50 };
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16)
  };
}

function caricaScript(src) {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('Documento non disponibile'));
      return;
    }
    const presente = document.querySelector('script[src="' + src + '"]');
    if (presente) {
      if (presente.dataset.pronto === '1') resolve();
      else presente.addEventListener('load', () => resolve(), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.pronto = '1';
      resolve();
    };
    script.onerror = () => reject(new Error('Libreria non disponibile'));
    document.head.appendChild(script);
  });
}

function scaricaBlob(blob, nome) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  URL.revokeObjectURL(a.href);
}

function lunghezzaCella(value) {
  const s = String(value == null ? '' : value);
  const parti = s.split(/\r?\n/);
  let max = 0;
  parti.forEach((p) => {
    if (p.length > max) max = p.length;
  });
  return max;
}

/**
 * Larghezze colonna proporzionali al contenuto, con tetto e wrap.
 * @param {string[]} intestazioni
 * @param {Array<Array<*>>} righe
 * @returns {number[]}
 */
export function larghezzeColonneExport(intestazioni, righe) {
  const cols = Math.max(1, (intestazioni || []).length);
  const out = [];
  for (let i = 0; i < cols; i += 1) {
    let max = lunghezzaCella((intestazioni || [])[i]);
    (righe || []).forEach((riga) => {
      const n = lunghezzaCella((riga || [])[i]);
      if (n > max) max = n;
    });
    out.push(Math.min(EXCEL_COL_MAX, Math.max(EXCEL_COL_MIN, max + 2)));
  }
  return out;
}

function stileBordoSottile() {
  const edge = { style: 'thin', color: { argb: 'FFBDBDBD' } };
  return { top: edge, left: edge, bottom: edge, right: edge };
}

/**
 * Applica intestazione verde, righe alternate, wrap, freeze e filtro.
 * @param {object} ws worksheet ExcelJS
 * Una seconda tabella sullo stesso foglio (`aggiuntiva`) riceve solo lo stile: niente freeze, filtro e preambolo.
 * @param {{ preamboloRighe: number, headerRow: number, dataCount: number, colCount: number, aggiuntiva?: boolean }} meta
 */
export function applicaStileTabellaExcel(ws, meta) {
  const m = meta || {};
  const headerRow = m.headerRow || 1;
  const dataCount = m.dataCount || 0;
  const colCount = Math.max(1, m.colCount || 1);
  const verde = EXPORT_VERDE_GFV.replace('#', '');
  const chiaro = EXPORT_VERDE_CHIARO.replace('#', '');
  const border = stileBordoSottile();

  for (let r = 1; r < headerRow && !m.aggiuntiva; r += 1) {
    const row = ws.getRow(r);
    row.font = { bold: true, size: 11 };
  }

  const header = ws.getRow(headerRow);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  header.alignment = { vertical: 'middle', wrapText: true, horizontal: 'left' };
  for (let c = 1; c <= colCount; c += 1) {
    const cell = header.getCell(c);
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF' + verde }
    };
    cell.border = border;
  }

  for (let i = 0; i < dataCount; i += 1) {
    const row = ws.getRow(headerRow + 1 + i);
    const alternate = i % 2 === 1;
    row.alignment = { vertical: 'top', wrapText: true };
    for (let c = 1; c <= colCount; c += 1) {
      const cell = row.getCell(c);
      cell.border = border;
      if (alternate) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF' + chiaro }
        };
      }
    }
  }

  if (m.aggiuntiva) return;
  ws.views = [{ state: 'frozen', ySplit: headerRow }];
  const lastData = headerRow + dataCount;
  if (dataCount >= 0) {
    ws.autoFilter = {
      from: { row: headerRow, column: 1 },
      to: { row: Math.max(headerRow, lastData), column: colCount }
    };
  }
}

async function nuovoWorkbook() {
  if (typeof globalThis.ExcelJS === 'undefined') await caricaScript(SRC_EXCEL);
  if (typeof globalThis.ExcelJS === 'undefined') throw new Error('Excel non disponibile');
  return new globalThis.ExcelJS.Workbook();
}

async function scaricaWorkbook(wb, nomeFile) {
  const buf = await wb.xlsx.writeBuffer();
  scaricaBlob(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    nomeFile + '.xlsx'
  );
}

/**
 * Preambolo, tabella con stile verde e righe di chiusura su un foglio.
 * @param {object} ws worksheet ExcelJS
 * @param {{ preambolo?: Array, intestazioni?: string[], righe?: Array<Array<*>>, chiusura?: string[] }} documento
 */
function riempiFoglioExcel(ws, documento) {
  (documento.preambolo || []).forEach((riga) => {
    const values = Array.isArray(riga) ? riga : [riga];
    ws.addRow(values);
  });
  if ((documento.preambolo || []).length) ws.addRow([]);
  const headerRowNum = ws.rowCount + 1;
  ws.addRow(documento.intestazioni || []);
  (documento.righe || []).forEach((riga) => ws.addRow(riga));
  const colCount = Math.max(1, (documento.intestazioni || []).length);
  const widths = larghezzeColonneExport(documento.intestazioni || [], documento.righe || []);
  ws.columns = widths.map((w) => ({ width: w }));
  applicaStileTabellaExcel(ws, {
    headerRow: headerRowNum,
    dataCount: (documento.righe || []).length,
    colCount
  });
  ws.addRow([]);
  (documento.chiusura || []).forEach((riga) => ws.addRow([riga]));
}

async function scriviExcel(documento) {
  const wb = await nuovoWorkbook();
  const ws = wb.addWorksheet(documento.foglio || 'Export');
  const docIt = Object.assign({}, documento, {
    righe: formattaRigheExportNonQuaderno(documento.righe, false)
  });
  riempiFoglioExcel(ws, docIt);
  const preambolo = (docIt.preambolo || []).length;
  const headerRow = (preambolo ? preambolo + 1 : 0) + 1;
  applicaNumFmtExportItaliano(
    ws,
    headerRow,
    (docIt.righe || []).length,
    Math.max(1, (docIt.intestazioni || []).length)
  );
  await scaricaWorkbook(wb, documento.nomeFile);
}

/** Intestazioni brevi solo nel PDF se lo spazio non basta per le parole intere. */
export const INTESTAZIONI_PDF_BREVI = Object.freeze({
  'N. registrazione': 'N. reg.',
  'Appezzamento / parcella': 'Appezzamento',
  'Codice coltura EPPO/AGEA': 'Cod. coltura',
  'Stadio BBCH': 'BBCH',
  'Superficie (ha)': 'Sup. (ha)',
  'Quantità totale': 'Q.tà tot.',
  'Controllo funzionale': 'Contr. funz.',
  'Giorni di carenza': 'Carenza',
  'Prodotti usati': 'Prodotti usati',
  Patentino: 'Patentino',
  Macchina: 'Macchina',
  'Dose/ha': 'Dose/ha',
  Particella: 'Part.',
  Subalterno: 'Sub.',
  'Codice PCG': 'PCG',
  'Titolo N (%)': 'N %',
  'Titolo P2O5 (%)': 'P2O5 %',
  'Titolo K2O (%)': 'K2O %',
  'kg N totali': 'kg N',
  'Macchina / attrezzo': 'Macchina',
  'Giacenza a inizio periodo': 'Inizio periodo',
  'Giacenza a fine periodo': 'Fine periodo',
  'N. attestato taratura': 'N. attestato',
  'Ultimo controllo funzionale': 'Ultimo controllo'
});

const ID_COLONNE_RIDUCIBILI_PDF = Object.freeze([
  'appezzamento',
  'avversita',
  'note',
  'prodottiUsati',
  'codiceColtura',
  'controlloFunzionale'
]);

/**
 * Spezza solo tra parole (mai dentro una parola).
 * @param {string} testo
 * @param {number} maxWidthMm
 * @param {{ getTextWidth: (s: string) => number }} misura
 * @returns {string[]}
 */
export function spezzaSoloParole(testo, maxWidthMm, misura) {
  const raw = String(testo == null ? '' : testo).trim();
  if (!raw) return [''];
  const maxW = Math.max(2, maxWidthMm || 2);
  const getW = misura && typeof misura.getTextWidth === 'function'
    ? (s) => misura.getTextWidth(s)
    : (s) => String(s).length * 1.6;
  const parole = raw.split(/\s+/);
  const lines = [];
  let corrente = '';
  parole.forEach((parola) => {
    const prova = corrente ? corrente + ' ' + parola : parola;
    if (getW(prova) <= maxW || !corrente) {
      corrente = prova;
    } else {
      lines.push(corrente);
      corrente = parola;
    }
  });
  if (corrente) lines.push(corrente);
  return lines.length ? lines : [raw];
}

/**
 * Larghezza minima = parola più lunga dell'intestazione (+ padding).
 * @param {string} intestazione
 * @param {{ getTextWidth: (s: string) => number }} misura
 * @param {number} [paddingMm]
 * @returns {number}
 */
export function minLarghezzaIntestazionePdf(intestazione, misura, paddingMm = 1.6) {
  const getW = misura && typeof misura.getTextWidth === 'function'
    ? (s) => misura.getTextWidth(s)
    : (s) => String(s).length * 1.6;
  const parti = String(intestazione == null ? '' : intestazione).trim().split(/\s+/).filter(Boolean);
  if (!parti.length) return getW('—') + paddingMm;
  let max = 0;
  parti.forEach((p) => {
    const w = getW(p);
    if (w > max) max = w;
  });
  return max + paddingMm;
}

/**
 * Pesi relativi per larghezza colonne PDF (contenuto + tetto).
 * @param {string[]} intestazioni
 * @param {Array<Array<*>>} righe
 * @returns {number[]}
 */
export function pesiColonnePdf(intestazioni, righe) {
  return larghezzeColonneExport(intestazioni, righe);
}

/**
 * Larghezze PDF: ogni colonna almeno la parola più lunga dell'intestazione;
 * se non entra, intestazioni brevi; poi riduce Avversità/Appezzamento.
 * @param {object} doc jsPDF
 * @param {string[]} intestazioni
 * @param {Array<Array<*>>} righe
 * @param {number} usableMm
 * `interi`: id di colonne (date, ore, codici) che non scendono sotto il loro contenuto più lungo.
 * `paroleIntere`: id di colonne di testo che non scendono sotto la parola più lunga del contenuto.
 * @param {{ colonne?: Array<{ id: string, etichetta: string }>, fontSize?: number, interi?: string[], paroleIntere?: string[] }} [opzioni]
 * @returns {{ intestazioni: string[], colW: number[], compresso: boolean }} compresso = i minimi non entravano nella pagina
 */
export function larghezzeColonnePdfConMinIntestazione(doc, intestazioni, righe, usableMm, opzioni = {}) {
  const fontSize = (opzioni && opzioni.fontSize) || 7;
  const colonne = (opzioni && opzioni.colonne) || [];
  const interi = (opzioni && opzioni.interi) || [];
  const paroleIntere = (opzioni && opzioni.paroleIntere) || [];
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);
  const misura = { getTextWidth: (s) => doc.getTextWidth(String(s == null ? '' : s)) };
  const minContenuto = colonne.map((colonna, i) => {
    if (!colonna) return 0;
    const celle = (righe || []).map((riga) => String(((riga || [])[i]) == null ? '' : (riga || [])[i]));
    if (interi.indexOf(colonna.id) >= 0) {
      return celle.reduce((max, cella) => Math.max(max, misura.getTextWidth(cella) + 1.6), 0);
    }
    if (paroleIntere.indexOf(colonna.id) >= 0) {
      return celle.reduce((max, cella) => cella.split(/\s+/).filter(Boolean)
        .reduce((m, parola) => Math.max(m, misura.getTextWidth(parola) + 1.6), max), 0);
    }
    return 0;
  });
  const minimo = (lab, i) => Math.max(minLarghezzaIntestazionePdf(lab, misura), minContenuto[i] || 0);

  let compresso = false;
  function prova(labels) {
    const mins = labels.map((lab, i) => minimo(lab, i));
    const pesi = pesiColonnePdf(labels, righe || []);
    const n = labels.length;
    const sommaMin = mins.reduce((a, b) => a + b, 0);
    compresso = sommaMin > usableMm + 0.01;
    if (sommaMin > usableMm && sommaMin > 0) {
      return mins.map((m) => (usableMm * m) / sommaMin);
    }
    let resto = usableMm - sommaMin;
    const extra = pesi.map((p, i) => Math.max(0, p - (mins[i] || 0)));
    const sommaExtra = extra.reduce((a, b) => a + b, 0) || n;
    return mins.map((m, i) => m + (resto * extra[i]) / sommaExtra);
  }

  let labels = (intestazioni || []).map((x) => String(x == null ? '' : x));
  let widths = prova(labels);
  const sommaMinPiena = labels.reduce((a, lab) => a + minLarghezzaIntestazionePdf(lab, misura), 0);
  if (sommaMinPiena > usableMm + 0.01) {
    labels = labels.map((lab) => INTESTAZIONI_PDF_BREVI[lab] || lab);
    widths = prova(labels);
  }

  const riducibili = new Set();
  labels.forEach((_, i) => {
    const id = colonne[i] && colonne[i].id;
    if (id && ID_COLONNE_RIDUCIBILI_PDF.indexOf(id) >= 0) riducibili.add(i);
  });
  let overflow = widths.reduce((a, b) => a + b, 0) - usableMm;
  if (overflow > 0.05 && riducibili.size) {
    const idx = Array.from(riducibili);
    let budget = idx.reduce((a, i) => a + Math.max(0, widths[i] - minimo(labels[i], i)), 0);
    if (budget > 0) {
      idx.forEach((i) => {
        const floor = minimo(labels[i], i);
        const cedibile = Math.max(0, widths[i] - floor);
        const taglio = Math.min(cedibile, (overflow * cedibile) / budget);
        widths[i] -= taglio;
      });
    }
  }
  const somma = widths.reduce((a, b) => a + b, 0) || 1;
  if (Math.abs(somma - usableMm) > 0.05) {
    widths = widths.map((w) => (usableMm * w) / somma);
  }
  return { intestazioni: labels, colW: widths, compresso };
}

/**
 * Layout delle tabelle del quaderno: codici interi, testo a capo tra le parole.
 * Se i minimi non entrano con il carattere 7, si riprova con il 6 prima di comprimere.
 * @param {object} doc jsPDF
 * @param {string[]} intestazioni
 * @param {Array<Array<*>>} righe
 * @param {number} usableMm
 * @param {Array<{ id: string, etichetta: string }>} colonne
 * @returns {{ intestazioni: string[], colW: number[], compresso: boolean, fontSize: number }}
 */
export function layoutTabellaQuadernoPdf(doc, intestazioni, righe, usableMm, colonne) {
  const opzioni = { colonne, interi: COLONNE_PDF_INTERE, paroleIntere: COLONNE_PDF_PAROLE_INTERE };
  const a7 = larghezzeColonnePdfConMinIntestazione(doc, intestazioni, righe, usableMm, Object.assign({ fontSize: 7 }, opzioni));
  if (!a7.compresso) return Object.assign(a7, { fontSize: 7 });
  const a6 = larghezzeColonnePdfConMinIntestazione(doc, intestazioni, righe, usableMm, Object.assign({ fontSize: 6 }, opzioni));
  return Object.assign(a6, { fontSize: 6 });
}

async function nuovoPdf() {
  if (typeof window === 'undefined' || !window.jspdf) await caricaScript(SRC_PDF);
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) {
    throw new Error('PDF non disponibile');
  }
  const { jsPDF } = window.jspdf;
  return new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });
}

/**
 * Disegno PDF condiviso (A4 orizzontale, stile verde GFV): riquadro titolo, tabelle, righe di testo.
 * @param {object} doc jsPDF
 */
function creaDisegnoPdf(doc) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const bottom = 14;
  const usable = pageWidth - margin * 2;
  const verde = hexToRgb(EXPORT_VERDE_GFV);
  const chiaro = hexToRgb(EXPORT_VERDE_CHIARO);
  let y = margin;
  let intestazioni = [];
  let colW = [];
  let fontTabella = 7;

  function layoutTabella(labels, righe, colonne, quaderno) {
    if (quaderno) return layoutTabellaQuadernoPdf(doc, labels || [], righe || [], usable, colonne || []);
    return larghezzeColonnePdfConMinIntestazione(doc, labels || [], righe || [], usable, { colonne, fontSize: 7 });
  }

  function altezzaRiga() {
    return fontTabella <= 6 ? 2.9 : 3.4;
  }

  function spazio(h) {
    if (y + h > pageHeight - bottom) {
      doc.addPage();
      y = margin;
    }
  }

  function scriviRighe(testoRiga, size, bold) {
    doc.setFontSize(size);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setTextColor(0, 0, 0);
    const lines = doc.splitTextToSize(String(testoRiga || ''), usable);
    lines.forEach((line) => {
      spazio(5);
      doc.text(line, margin, y);
      y += 4.5;
    });
  }

  function altezzaCelle(celle, font, widths, soloParole) {
    doc.setFontSize(font);
    let max = 1;
    celle.forEach((cella, i) => {
      const w = Math.max(4, (widths[i] || colW[0]) - 1.5);
      const lines = soloParole
        ? spezzaSoloParole(cella, w, doc)
        : doc.splitTextToSize(String(cella == null ? '' : cella), w);
      if (lines.length > max) max = lines.length;
    });
    return max * altezzaRiga() + 2;
  }

  function disegnaIntestazione() {
    doc.setFont('helvetica', 'bold');
    const h = altezzaCelle(intestazioni, fontTabella, colW, true);
    spazio(h);
    doc.setFillColor(verde.r, verde.g, verde.b);
    doc.rect(margin, y, usable, h, 'F');
    doc.setFontSize(fontTabella);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(255, 255, 255);
    let x = margin;
    intestazioni.forEach((cella, i) => {
      const w = colW[i];
      const lines = spezzaSoloParole(cella, Math.max(4, w - 1.5), doc);
      doc.text(lines, x + 0.8, y + 3.2);
      x += w;
    });
    y += h;
    doc.setTextColor(0, 0, 0);
  }

  function disegnaRiga(celle, idx) {
    const h = altezzaCelle(celle, fontTabella, colW);
    if (y + h > pageHeight - bottom) {
      doc.addPage();
      y = margin;
      disegnaIntestazione();
    }
    if (idx % 2 === 1) {
      doc.setFillColor(chiaro.r, chiaro.g, chiaro.b);
      doc.rect(margin, y, usable, h, 'F');
    }
    doc.setDrawColor(189, 189, 189);
    doc.setLineWidth(0.1);
    doc.rect(margin, y, usable, h);
    doc.setFontSize(fontTabella);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(0, 0, 0);
    let x = margin;
    celle.forEach((cella, i) => {
      const w = colW[i];
      const lines = doc.splitTextToSize(String(cella == null ? '' : cella), Math.max(4, w - 1.5));
      doc.text(lines, x + 0.8, y + 3.2);
      x += w;
    });
    y += h;
  }

  /** Riquadro verde: la prima riga è il titolo (12 pt), le altre 9 pt. */
  function riquadro(titoli) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    let boxH = 4;
    const boxLines = [];
    titoli.forEach((t, i) => {
      const size = i === 0 ? 12 : 9;
      doc.setFontSize(size);
      const lines = doc.splitTextToSize(String(t || ''), usable - 4);
      boxLines.push({ lines, size, bold: true });
      boxH += lines.length * (size === 12 ? 5 : 4) + 1;
    });
    boxH += 2;
    spazio(boxH);
    doc.setDrawColor(verde.r, verde.g, verde.b);
    doc.setLineWidth(0.4);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(margin, y, usable, boxH, 1.5, 1.5, 'FD');
    let ty = y + 5;
    boxLines.forEach((bl) => {
      doc.setFontSize(bl.size);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);
      bl.lines.forEach((line) => {
        doc.text(line, margin + 2, ty);
        ty += bl.size === 12 ? 5 : 4;
      });
      ty += 1;
    });
    y += boxH + 3;
  }

  function tabella(layout, righe) {
    intestazioni = layout.intestazioni;
    colW = layout.colW;
    fontTabella = layout.fontSize || 7;
    disegnaIntestazione();
    (righe || []).forEach((riga, idx) => disegnaRiga(riga, idx));
  }

  function nuovaPagina() {
    doc.addPage();
    y = margin;
  }

  function numeraPagine() {
    const pagine = doc.internal.getNumberOfPages();
    for (let p = 1; p <= pagine; p += 1) {
      doc.setPage(p);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(80, 80, 80);
      doc.text('Pagina ' + p + ' di ' + pagine, pageWidth / 2, pageHeight - 6, { align: 'center' });
    }
  }

  return {
    layoutTabella,
    riquadro,
    tabella,
    scriviRighe,
    nuovaPagina,
    numeraPagine,
    avanza: (mm) => { y += mm; }
  };
}

async function scriviPdf(documento) {
  const doc = await nuovoPdf();
  const disegno = creaDisegnoPdf(doc);
  const righe = formattaRigheExportNonQuaderno(documento.righe, true);
  const layout = disegno.layoutTabella(documento.intestazioni, righe, documento.colonne);
  // Intestazione aziendale in riquadro
  const preambolo = documento.preambolo || [];
  disegno.riquadro([documento.titolo || ''].concat(
    preambolo.map((coppia) => (Array.isArray(coppia) ? coppia[0] + ': ' + coppia[1] : String(coppia)))
  ));
  disegno.tabella(layout, righe);
  disegno.avanza(3);
  // Nota SIAN e attribuzione Open Data: solo in chiusura sotto la tabella (niente piè di pagina).
  (documento.chiusura || []).forEach((riga) => disegno.scriviRighe(riga, 8, false));
  disegno.numeraPagine();
  scaricaBlob(doc.output('blob'), documento.nomeFile + '.pdf');
}

function aziendaDi(meta) {
  if (meta && meta.azienda) return meta.azienda;
  return aziendaDaTenant((meta && meta.tenant) || {});
}

async function conNomiMacchina(righe) {
  const serve = (righe || []).some((riga) => {
    if (!riga) return false;
    const nome = testo(riga.macchinaNome) || testo(riga.trattamento && riga.trattamento.macchinaNome);
    if (nome) return false;
    return testo(riga.macchinaId) || testo(riga.trattamento && riga.trattamento.macchinaId);
  });
  if (!serve) return righe || [];
  let mappa = new Map();
  try {
    const { getAllMacchine } = await import('../../parco-macchine/services/macchine-service.js');
    const lista = (await getAllMacchine()) || [];
    lista.forEach((macchina) => {
      if (!macchina || macchina.id == null) return;
      const nome = testo(macchina.nome || macchina.modello || macchina.targa);
      if (nome) mappa.set(String(macchina.id), nome);
    });
  } catch (_) {
    return righe || [];
  }
  return (righe || []).map((riga) => {
    if (!riga) return riga;
    const id = testo(riga.macchinaId) || testo(riga.trattamento && riga.trattamento.macchinaId);
    const nome = id ? mappa.get(id) : '';
    if (!nome || testo(riga.macchinaNome)) return riga;
    return Object.assign({}, riga, { macchinaNome: nome });
  });
}

async function nomiOperatori(righe) {
  return risolviNomiOperatoriExport(operatoriGrezziExport(righe), risolviNomeUtente);
}

/**
 * Mostra/nasconde un pulsante export. `.btn { display:inline-flex }` batte `[hidden]`
 * senza !important: serve anche style.display (come nascondiExportRegistro).
 * @param {HTMLElement|null|undefined} el
 * @param {boolean} visibile
 */
export function impostaVisibilitaPulsanteExport(el, visibile) {
  if (!el) return;
  el.hidden = !visibile;
  el.style.display = visibile ? '' : 'none';
}

/**
 * Righe lista coltura (vigneto/frutteto/seminativo/orticole) → forma registro UE.
 * @param {object[]} listRows
 * @param {{ colturaDi?: (riga: object) => string }} [opzioni]
 * @returns {object[]}
 */
export function righeRegistroDaListaColtura(listRows, opzioni = {}) {
  const opts = opzioni || {};
  const out = [];
  (listRows || []).forEach((row, idx) => {
    if (!row || !row.trattamento) return;
    const t = row.trattamento;
    const prodotti = Array.isArray(t.prodotti) ? t.prodotti.filter(Boolean).map((p) => ({ ...p })) : [];
    if (!prodotti.length && testo(t.prodotto)) prodotti.push({ prodotto: testo(t.prodotto) });
    const fase3 = {};
    ['patentinoOperatore', 'oraTrattamento', 'parcella', 'codiceColturaEppo', 'stadioFenologicoBbch', 'numeroPatentino'].forEach((k) => {
      const v = testo(t[k]);
      if (v) fase3[k] = v;
    });
    const coltura = typeof opts.colturaDi === 'function'
      ? testo(opts.colturaDi(row))
      : testo(row.coltura || row.vignetoNome || row.fruttetoNome || row.campagnaNome);
    const tipoLavoro = testo(row.tipoLavoro || t.tipoLavoro);
    const tipoTrattamento = testo(t.tipoTrattamento || row.tipoTrattamento);
    out.push({
      id: testo(t.id) || ('coltura:' + idx),
      haRecord: true,
      data: t.data || row.data || '',
      coltura,
      terrenoId: testo(row.terrenoId),
      terrenoNome: testo(row.terrenoLabel || row.terrenoNome),
      operatore: testo(t.operatore),
      macchinaId: testo(t.macchinaId),
      macchinaNome: testo(t.macchinaNome),
      prodotti,
      superficieTrattata: t.superficieTrattata != null ? t.superficieTrattata : null,
      note: pulisciNoteDaIdTecnici(testo(t.note)),
      giorniCarenza: t.giorniCarenza != null ? t.giorniCarenza : null,
      tipoLavoro,
      lavoroLabel: testo(row.lavoroLabel),
      categoria: testo(row.categoria || t.categoria),
      tipoTrattamento,
      tipoRiga: testo(row.tipoRiga || t.tipoRiga),
      trattamento: t,
      fase3
    });
  });
  return out;
}

function avvisaExport(api, messaggio, tipo) {
  if (api && typeof api.onAvviso === 'function') {
    try {
      api.onAvviso(messaggio, tipo || 'error');
      return;
    } catch (_) { /* fallback sotto */ }
  }
  if (typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(messaggio);
  }
}

function collegaPulsanti(doc, idExcel, idPdf, esegui, api) {
  const root = doc || document;
  const excel = root.getElementById(idExcel);
  const pdf = root.getElementById(idPdf);
  impostaVisibilitaPulsanteExport(excel, true);
  impostaVisibilitaPulsanteExport(pdf, true);
  const bind = (el, formato) => {
    if (!el || el.dataset.exportCollegato === '1') return;
    el.dataset.exportCollegato = '1';
    el.addEventListener('click', () => {
      esegui(formato).catch((err) => {
        console.error('[trattamenti-export]', err);
        avvisaExport(api, (err && err.message) || 'Export non riuscito. Riprova.', 'error');
      });
    });
  };
  bind(excel, 'excel');
  bind(pdf, 'pdf');
}

/**
 * Pulsanti Excel/PDF dei lavori. Il chiamante li mostra solo con esito export `base`.
 * @param {Document} doc
 * @param {{ leggiRighe: () => object[], leggiMeta?: () => Promise<object>|object, colturaDi?: (riga: object) => string, onAvviso?: (msg: string, tipo?: string) => void }} api
 */
export async function collegaExportLavori(doc, api) {
  const esegui = async (formato) => {
    const grezze = (api && api.leggiRighe ? api.leggiRighe() : []) || [];
    if (!grezze.length) {
      avvisaExport(api, 'Nessuna riga da esportare con i filtri attuali.', 'warning');
      return;
    }
    const conMacchine = await conNomiMacchina(grezze);
    const meta = (api && api.leggiMeta ? await api.leggiMeta() : {}) || {};
    const oggetti = righeExportBase(conMacchine, {
      nomiOperatori: await nomiOperatori(conMacchine),
      etichettaColtura: api && api.colturaDi
    });
    const documento = preparaDocumentoExport('base', oggetti, {
      azienda: aziendaDi(meta),
      periodo: meta.periodo,
      filtri: meta.filtri
    });
    if (formato === 'pdf') await scriviPdf(documento);
    else await scriviExcel(documento);
  };
  collegaPulsanti(doc, 'btn-export-base-excel', 'btn-export-base-pdf', esegui, api);
}

/**
 * Pulsanti Excel/PDF del registro UE/AGEA sull'hub (id dedicati).
 * @param {Document} doc
 * @param {{ leggiRighe: () => object[], leggiMeta?: () => Promise<object>|object, colonne?: Array<{ id: string, etichetta: string }>, onAvviso?: (msg: string, tipo?: string) => void }} api
 */
export async function collegaExportRegistro(doc, api) {
  const esegui = async (formato) => {
    const grezze = (api && api.leggiRighe ? api.leggiRighe() : []) || [];
    if (!grezze.length) {
      avvisaExport(api, 'Nessuna riga da esportare con i filtri attuali.', 'warning');
      return;
    }
    const conMacchine = await conNomiMacchina(grezze);
    const meta = (api && api.leggiMeta ? await api.leggiMeta() : {}) || {};
    const oggetti = righeExportRegistroUe(conMacchine, { nomiOperatori: await nomiOperatori(conMacchine) });
    const documento = preparaDocumentoExport('registro', oggetti, {
      azienda: aziendaDi(meta),
      periodo: meta.periodo,
      filtri: meta.filtri,
      dataLettura: dataLetturaRighe(conMacchine),
      colonne: api && api.colonne
    });
    if (formato === 'pdf') await scriviPdf(documento);
    else await scriviExcel(documento);
  };
  collegaPulsanti(doc, 'btn-export-registro-ue-excel', 'btn-export-registro-ue-pdf', esegui, api);
}

/**
 * Stesso export registro UE, sui pulsanti Excel/PDF delle pagine coltura (btn-export-base-*).
 * @param {Document} doc
 * @param {{ leggiRighe: () => object[], leggiMeta?: () => Promise<object>|object, colturaDi?: (riga: object) => string, onAvviso?: (msg: string, tipo?: string) => void }} api
 */
export async function collegaExportRegistroSuPulsantiBase(doc, api) {
  const esegui = async (formato) => {
    const grezzeLista = (api && api.leggiRighe ? api.leggiRighe() : []) || [];
    const grezze = righeRegistroDaListaColtura(grezzeLista, { colturaDi: api && api.colturaDi });
    if (!grezze.length) {
      avvisaExport(api, 'Nessun trattamento completato da esportare con i filtri attuali.', 'warning');
      return;
    }
    const conMacchine = await conNomiMacchina(grezze);
    const meta = (api && api.leggiMeta ? await api.leggiMeta() : {}) || {};
    const oggetti = righeExportRegistroUe(conMacchine, { nomiOperatori: await nomiOperatori(conMacchine) });
    const documento = preparaDocumentoExport('registro', oggetti, {
      azienda: aziendaDi(meta),
      periodo: meta.periodo,
      filtri: meta.filtri,
      dataLettura: dataLetturaRighe(conMacchine)
    });
    if (formato === 'pdf') await scriviPdf(documento);
    else await scriviExcel(documento);
  };
  collegaPulsanti(doc, 'btn-export-base-excel', 'btn-export-base-pdf', esegui, api);
}

export const TESTO_ATTESA_QUADERNO = 'Preparo il quaderno…';
export const TESTO_ERRORE_QUADERNO = 'Non sono riuscito a preparare il quaderno, riprova';
export const TESTO_REGISTRO_NON_DISPONIBILE = 'Il registro non è disponibile in questo momento, riprova';
export const TESTO_ATTESA_DATI = 'Caricamento dati in corso…';

/** Pulsanti di export dell'hub che dipendono dal registro già letto. */
export const ID_PULSANTI_EXPORT_HUB = Object.freeze([
  'btn-export-registro-ue-excel',
  'btn-export-registro-ue-pdf',
  'btn-export-quaderno-excel',
  'btn-export-quaderno-pdf'
]);

/**
 * Disattiva i pulsanti finché i dati non sono pronti, poi rimette il testo originale.
 * @param {Document} doc
 * @param {boolean} inAttesa
 * @param {string[]} [ids]
 */
export function impostaAttesaPulsantiExport(doc, inAttesa, ids = ID_PULSANTI_EXPORT_HUB) {
  const root = doc || document;
  ids.forEach((id) => {
    const el = root.getElementById(id);
    if (!el) return;
    if (inAttesa) {
      if (el.dataset.testoOriginale == null) el.dataset.testoOriginale = el.textContent;
      el.disabled = true;
      el.textContent = TESTO_ATTESA_DATI;
      el.title = TESTO_ATTESA_DATI;
      return;
    }
    if (el.dataset.testoOriginale != null) {
      el.textContent = el.dataset.testoOriginale;
      delete el.dataset.testoOriginale;
    }
    el.disabled = false;
    el.removeAttribute('title');
  });
}

/** Codici: mai spezzati, la colonna è larga almeno quanto il codice più lungo. */
export const COLONNE_PDF_INTERE = Object.freeze([
  'data', 'ora', 'controllo', 'scadenza', 'controlloFunzionale',
  'idPcg', 'patentino', 'numeroRegistrazione', 'codiceColtura', 'foglio', 'particella', 'attestato'
]);

/** Testo: a capo tra le parole, la colonna è larga almeno quanto la parola più lunga. */
export const COLONNE_PDF_PAROLE_INTERE = Object.freeze(['coltura', 'avversita', 'prodotto', 'operatore', 'macchina']);

function righeIntestazioneQuaderno(meta) {
  const m = meta || {};
  const out = [];
  if (testo(m.azienda)) out.push(['Azienda', testo(m.azienda)]);
  if (testo(m.periodo)) out.push(['Periodo', testo(m.periodo)]);
  return out;
}

/**
 * Excel del quaderno completo: un foglio per sezione, nello stesso ordine del PDF.
 * @param {{ fogli: object[] }} quaderno da costruisciQuadernoCompleto
 * @param {{ azienda?: string, periodo?: string, nomeFile: string }} meta
 */
export async function scaricaQuadernoCompletoExcel(quaderno, meta) {
  const wb = await nuovoWorkbook();
  ((quaderno && quaderno.fogli) || []).forEach((foglio) => {
    const ws = wb.addWorksheet(foglio.titolo);
    const preambolo = [[foglio.titolo]].concat(righeIntestazioneQuaderno(meta));
    if (foglio.nota) preambolo.push([foglio.nota]);
    riempiFoglioExcel(ws, {
      preambolo,
      intestazioni: foglio.intestazioni,
      righe: foglio.righe,
      chiusura: []
    });
    const headerRowExcel = (preambolo.length ? preambolo.length + 1 : 0) + 1;
    applicaNumFmtQuadernoExcel(ws, foglio.colonne, headerRowExcel, (foglio.righe || []).length);
    (foglio.tabelleExtra || []).forEach((extra) => {
      ws.addRow([extra.titolo]).font = { bold: true, size: 11 };
      if (extra.nota) ws.addRow([extra.nota]);
      const headerRow = ws.rowCount + 1;
      ws.addRow(extra.intestazioni || []);
      (extra.righe || []).forEach((riga) => ws.addRow(riga));
      applicaStileTabellaExcel(ws, {
        headerRow,
        dataCount: (extra.righe || []).length,
        colCount: Math.max(1, (extra.intestazioni || []).length),
        aggiuntiva: true
      });
      ws.addRow([]);
    });
    (foglio.chiusura || []).forEach((riga) => ws.addRow([riga]));
  });
  await scaricaWorkbook(wb, (meta && meta.nomeFile) || 'quaderno-di-campagna');
}

/** Colonne numeriche del quaderno: PDF e testi in italiano, Excel con formato numero. */
const COLONNE_PDF_NUMERICHE = Object.freeze([
  'superficieHa', 'quantita', 'quantitaTotale', 'doseHa', 'volume', 'ore',
  'titoloN', 'titoloP2O5', 'titoloK2O', 'kgN', 'kgNHa', 'kgP2O5Ha', 'kgK2OHa',
  'iniziale', 'carichi', 'scarichi', 'finale'
]);

const formatoNumeroQuadernoIt = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 4
});

function testoNumeroQuaderno(value, colonnaId) {
  if (colonnaId === 'superficieHa') return formatEttari(value);
  return formatoNumeroQuadernoIt.format(value);
}

/**
 * Righe per il PDF del quaderno: quantità, superfici e dosi diventano testo italiano.
 * @param {Array<{ id: string }>} colonne
 * @param {Array<Array<*>>} righe
 * @returns {Array<Array<*>>}
 */
export function righePdfQuaderno(colonne, righe) {
  const numeriche = (colonne || []).map((c) => COLONNE_PDF_NUMERICHE.includes(c && c.id));
  if (!numeriche.some(Boolean)) {
    return (righe || []).map((riga) => (riga || []).map((cella) => (
      typeof cella === 'number' && Number.isFinite(cella) ? formatoNumeroQuadernoIt.format(cella) : cella
    )));
  }
  return (righe || []).map((riga) => (riga || []).map((cella, i) => (
    typeof cella === 'number' && Number.isFinite(cella)
      ? (numeriche[i] || true ? testoNumeroQuaderno(cella, (colonne[i] && colonne[i].id) || '') : cella)
      : cella
  )));
}

export const NUMFMT_EXCEL_QUADERNO = '#,##0.00##';

/**
 * Formato numerico Excel sulle colonne quantità/superficie/dose, lasciando il valore numerico.
 * @param {object} ws
 * @param {Array<{ id: string }>} colonne
 * @param {number} headerRow
 * @param {number} dataCount
 */
export function applicaNumFmtQuadernoExcel(ws, colonne, headerRow, dataCount) {
  if (!ws || !Array.isArray(colonne)) return;
  colonne.forEach((colonna, idx) => {
    if (!colonna || !COLONNE_PDF_NUMERICHE.includes(colonna.id)) return;
    for (let i = 0; i < dataCount; i += 1) {
      const cell = ws.getRow(headerRow + 1 + i).getCell(idx + 1);
      if (typeof cell.value === 'number' && Number.isFinite(cell.value)) {
        cell.numFmt = NUMFMT_EXCEL_QUADERNO;
      }
    }
  });
}

/**
 * PDF del quaderno completo: ogni sezione parte su pagina nuova con il suo titolo.
 * @param {{ fogli: object[] }} quaderno da costruisciQuadernoCompleto
 * @param {{ azienda?: string, periodo?: string, nomeFile: string }} meta
 */
export async function scaricaQuadernoCompletoPdf(quaderno, meta) {
  const doc = await nuovoPdf();
  const disegno = creaDisegnoPdf(doc);
  ((quaderno && quaderno.fogli) || []).forEach((foglio, indice) => {
    if (indice > 0) disegno.nuovaPagina();
    disegno.riquadro([foglio.titolo].concat(
      righeIntestazioneQuaderno(meta).map((coppia) => coppia[0] + ': ' + coppia[1])
    ));
    if (foglio.nota) {
      disegno.scriviRighe(foglio.nota, 9, false);
      disegno.avanza(1);
    }
    const righe = righePdfQuaderno(foglio.colonne, foglio.righe);
    disegno.tabella(disegno.layoutTabella(foglio.intestazioni, righe, foglio.colonne, true), righe);
    (foglio.tabelleExtra || []).forEach((extra) => {
      disegno.avanza(4);
      disegno.scriviRighe(extra.titolo, 10, true);
      if (extra.nota) disegno.scriviRighe(extra.nota, 9, false);
      disegno.avanza(1);
      const extraRighe = righePdfQuaderno(extra.colonne, extra.righe);
      disegno.tabella(disegno.layoutTabella(extra.intestazioni, extraRighe, extra.colonne, true), extraRighe);
    });
    if ((foglio.chiusura || []).length) {
      disegno.avanza(3);
      foglio.chiusura.forEach((riga) => disegno.scriviRighe(riga, 8, false));
    }
  });
  disegno.numeraPagine();
  scaricaBlob(doc.output('blob'), ((meta && meta.nomeFile) || 'quaderno-di-campagna') + '.pdf');
}

/**
 * Quaderno pronto da scaricare. Aspetta prima il registro (`attendiDati`): un clic anticipato
 * non produce un quaderno vuoto. Se il registro non c'è avvisa e restituisce null.
 * @param {{ leggiRighe: () => object[], leggiMeta?: () => Promise<object>|object, attendiDati?: () => Promise<void>,
 *   fase3Visibile?: boolean, magazzinoAttivo?: boolean, lettrici?: Record<string, Function>,
 *   onAvviso?: (msg: string, tipo?: string) => void }} api
 * @returns {Promise<{ quaderno: object, intestazione: object }|null>}
 */
export async function preparaQuadernoCompleto(api) {
  if (api && typeof api.attendiDati === 'function') {
    try {
      await api.attendiDati();
    } catch (err) {
      console.error('[quaderno-export] registro', err);
      avvisaExport(api, TESTO_REGISTRO_NON_DISPONIBILE, 'error');
      return null;
    }
  }
  const [{ leggiDatiQuaderno }, { costruisciQuadernoCompleto, nomeFileQuaderno }] = await Promise.all([
    import('../services/quaderno-completo-lettura.js'),
    import('../services/quaderno-completo-export.js')
  ]);
  const meta = (api && api.leggiMeta ? await api.leggiMeta() : {}) || {};
  const periodo = meta.periodo || {};
  const dati = await leggiDatiQuaderno({
    righeRegistro: (api && api.leggiRighe ? api.leggiRighe() : []) || [],
    tenant: meta.tenant,
    fase3Visibile: !!(api && api.fase3Visibile),
    magazzinoAttivo: !(api && api.magazzinoAttivo === false),
    lettrici: api && api.lettrici
  });
  const oggi = new Date();
  const quaderno = costruisciQuadernoCompleto(dati, { periodo, dataGenerazione: oggi, oggi });
  return {
    quaderno,
    intestazione: {
      azienda: dati.azienda.ragioneSociale,
      periodo: periodo.etichetta,
      nomeFile: nomeFileQuaderno(dati.azienda.ragioneSociale, periodo.etichetta)
    }
  };
}

/**
 * Pulsanti del quaderno di campagna completo nell'hub. Il chiamante li collega solo con il gate del registro UE.
 * @param {Document} doc
 * @param {{ leggiRighe: () => object[], leggiMeta: () => Promise<object>|object, attendiDati?: () => Promise<void>,
 *   fase3Visibile?: boolean, magazzinoAttivo?: boolean, onAvviso?: (msg: string, tipo?: string) => void }} api
 */
export async function collegaExportQuadernoCompleto(doc, api) {
  const root = doc || document;
  const esegui = async (formato) => {
    const pronto = await preparaQuadernoCompleto(api);
    if (!pronto) return;
    const { quaderno, intestazione } = pronto;
    if (formato === 'pdf') await scaricaQuadernoCompletoPdf(quaderno, intestazione);
    else await scaricaQuadernoCompletoExcel(quaderno, intestazione);
  };
  const bind = (el, formato) => {
    if (!el) return;
    impostaVisibilitaPulsanteExport(el, true);
    if (el.dataset.exportCollegato === '1') return;
    el.dataset.exportCollegato = '1';
    el.addEventListener('click', async () => {
      if (el.disabled) return;
      const etichetta = el.textContent;
      el.disabled = true;
      el.textContent = TESTO_ATTESA_QUADERNO;
      try {
        await esegui(formato);
      } catch (err) {
        console.error('[quaderno-export]', err);
        avvisaExport(api, TESTO_ERRORE_QUADERNO, 'error');
      } finally {
        el.disabled = false;
        el.textContent = etichetta;
      }
    });
  };
  bind(root.getElementById('btn-export-quaderno-excel'), 'excel');
  bind(root.getElementById('btn-export-quaderno-pdf'), 'pdf');
}

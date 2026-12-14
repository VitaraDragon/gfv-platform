/**
 * Scarica Excel e PDF degli export trattamenti.
 * Le librerie arrivano dai CDN già usati da Report e Vendemmia meccanica, solo al click.
 * Stile condiviso (verde GFV) per export base e registro UE/AGEA.
 * @module modules/trattamenti/js/registro-export-file
 */

import { aziendaDaTenant } from '../../../shared/js/registro-trattamenti.js';
import { risolviNomeUtente, risolviNomiOperatoriExport } from '../../../shared/js/registro-operatore.js';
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
 * @param {{ preamboloRighe: number, headerRow: number, dataCount: number, colCount: number }} meta
 */
export function applicaStileTabellaExcel(ws, meta) {
  const m = meta || {};
  const headerRow = m.headerRow || 1;
  const dataCount = m.dataCount || 0;
  const colCount = Math.max(1, m.colCount || 1);
  const verde = EXPORT_VERDE_GFV.replace('#', '');
  const chiaro = EXPORT_VERDE_CHIARO.replace('#', '');
  const border = stileBordoSottile();

  for (let r = 1; r < headerRow; r += 1) {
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

  ws.views = [{ state: 'frozen', ySplit: headerRow }];
  const lastData = headerRow + dataCount;
  if (dataCount >= 0) {
    ws.autoFilter = {
      from: { row: headerRow, column: 1 },
      to: { row: Math.max(headerRow, lastData), column: colCount }
    };
  }
}

async function scriviExcel(documento) {
  if (typeof globalThis.ExcelJS === 'undefined') await caricaScript(SRC_EXCEL);
  if (typeof globalThis.ExcelJS === 'undefined') throw new Error('Excel non disponibile');
  const wb = new globalThis.ExcelJS.Workbook();
  const ws = wb.addWorksheet(documento.foglio || 'Export');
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
  const buf = await wb.xlsx.writeBuffer();
  scaricaBlob(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    documento.nomeFile + '.xlsx'
  );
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
  'Dose/ha': 'Dose/ha'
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
 * @param {{ colonne?: Array<{ id: string, etichetta: string }>, fontSize?: number }} [opzioni]
 * @returns {{ intestazioni: string[], colW: number[] }}
 */
export function larghezzeColonnePdfConMinIntestazione(doc, intestazioni, righe, usableMm, opzioni = {}) {
  const fontSize = (opzioni && opzioni.fontSize) || 7;
  const colonne = (opzioni && opzioni.colonne) || [];
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);
  const misura = { getTextWidth: (s) => doc.getTextWidth(String(s == null ? '' : s)) };

  function prova(labels) {
    const mins = labels.map((lab) => minLarghezzaIntestazionePdf(lab, misura));
    const pesi = pesiColonnePdf(labels, righe || []);
    const n = labels.length;
    const sommaMin = mins.reduce((a, b) => a + b, 0);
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
    let budget = idx.reduce((a, i) => a + Math.max(0, widths[i] - minLarghezzaIntestazionePdf(labels[i], misura)), 0);
    if (budget > 0) {
      idx.forEach((i) => {
        const floor = minLarghezzaIntestazionePdf(labels[i], misura);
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
  return { intestazioni: labels, colW: widths };
}

async function scriviPdf(documento) {
  if (typeof window === 'undefined' || !window.jspdf) await caricaScript(SRC_PDF);
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) {
    throw new Error('PDF non disponibile');
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const bottom = 14;
  const usable = pageWidth - margin * 2;
  const layout = larghezzeColonnePdfConMinIntestazione(
    doc,
    documento.intestazioni || [],
    documento.righe || [],
    usable,
    { colonne: documento.colonne, fontSize: 7 }
  );
  const intestazioni = layout.intestazioni;
  const colW = layout.colW;
  const verde = hexToRgb(EXPORT_VERDE_GFV);
  const chiaro = hexToRgb(EXPORT_VERDE_CHIARO);
  let y = margin;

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
    return max * 3.4 + 2;
  }

  function disegnaIntestazione() {
    doc.setFont('helvetica', 'bold');
    const h = altezzaCelle(intestazioni, 7, colW, true);
    spazio(h);
    doc.setFillColor(verde.r, verde.g, verde.b);
    doc.rect(margin, y, usable, h, 'F');
    doc.setFontSize(7);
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
    const h = altezzaCelle(celle, 7, colW);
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
    doc.setFontSize(7);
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

  // Intestazione aziendale in riquadro
  const preambolo = documento.preambolo || [];
  const titoli = [documento.titolo || ''].concat(
    preambolo.map((coppia) => (Array.isArray(coppia) ? coppia[0] + ': ' + coppia[1] : String(coppia)))
  );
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

  disegnaIntestazione();
  (documento.righe || []).forEach((riga, idx) => disegnaRiga(riga, idx));
  y += 3;
  // Nota SIAN e attribuzione Open Data: solo in chiusura sotto la tabella (niente piè di pagina).
  (documento.chiusura || []).forEach((riga) => scriviRighe(riga, 8, false));

  const pagine = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pagine; p += 1) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(80, 80, 80);
    doc.text('Pagina ' + p + ' di ' + pagine, pageWidth / 2, pageHeight - 6, { align: 'center' });
  }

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
      note: testo(t.note),
      giorniCarenza: t.giorniCarenza != null ? t.giorniCarenza : null,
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

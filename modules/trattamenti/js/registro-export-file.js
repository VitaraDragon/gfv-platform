/**
 * Scarica Excel e PDF degli export trattamenti.
 * Le librerie arrivano dai CDN già usati da Report e Vendemmia meccanica, solo al click.
 * @module modules/trattamenti/js/registro-export-file
 */

import { aziendaDaTenant } from '../../../shared/js/registro-trattamenti.js';
import { risolviNomeUtente, risolviNomiOperatoriExport } from '../../../shared/js/registro-operatore.js';
import { NOTA_EXPORT_PRIVATO } from '../services/registro-unico-export.js';
import {
  dataLetturaRighe,
  operatoriGrezziExport,
  preparaDocumentoExport,
  righeExportBase,
  righeExportRegistroUe
} from '../services/registro-unico-export.js';

const SRC_EXCEL = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
const SRC_PDF = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';

function testo(value) {
  return String(value == null ? '' : value).trim();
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

async function scriviExcel(documento) {
  if (typeof globalThis.ExcelJS === 'undefined') await caricaScript(SRC_EXCEL);
  if (typeof globalThis.ExcelJS === 'undefined') throw new Error('Excel non disponibile');
  const wb = new globalThis.ExcelJS.Workbook();
  const ws = wb.addWorksheet(documento.foglio || 'Export');
  (documento.preambolo || []).forEach((riga) => ws.addRow(riga));
  if ((documento.preambolo || []).length) ws.addRow([]);
  const header = ws.addRow(documento.intestazioni || []);
  header.font = { bold: true };
  (documento.righe || []).forEach((riga) => ws.addRow(riga));
  ws.addRow([]);
  (documento.chiusura || []).forEach((riga) => ws.addRow([riga]));
  const buf = await wb.xlsx.writeBuffer();
  scaricaBlob(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    documento.nomeFile + '.xlsx'
  );
}

async function scriviPdf(documento) {
  if (typeof window === 'undefined' || !window.jspdf) await caricaScript(SRC_PDF);
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) {
    throw new Error('PDF non disponibile');
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({
    orientation: documento.orizzontale ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4'
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const bottom = 16;
  const usable = pageWidth - margin * 2;
  const cols = Math.max(1, (documento.intestazioni || []).length);
  const colW = usable / cols;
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
    const lines = doc.splitTextToSize(String(testoRiga || ''), usable);
    lines.forEach((line) => {
      spazio(5);
      doc.text(line, margin, y);
      y += 4.5;
    });
  }

  function altezza(celle, font) {
    doc.setFontSize(font);
    let max = 1;
    celle.forEach((cella) => {
      const lines = doc.splitTextToSize(String(cella == null ? '' : cella), Math.max(4, colW - 1));
      if (lines.length > max) max = lines.length;
    });
    return max * 3.2 + 1.4;
  }

  function disegna(celle, font, bold) {
    const h = altezza(celle, font);
    spazio(h);
    doc.setFontSize(font);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    celle.forEach((cella, i) => {
      const lines = doc.splitTextToSize(String(cella == null ? '' : cella), Math.max(4, colW - 1));
      doc.text(lines, margin + i * colW, y + 3);
    });
    y += h;
  }

  scriviRighe(documento.titolo, 14, true);
  (documento.preambolo || []).forEach((coppia) => {
    scriviRighe(coppia[0] + ': ' + coppia[1], 9, false);
  });
  y += 2;
  disegna(documento.intestazioni || [], 7, true);
  (documento.righe || []).forEach((riga) => disegna(riga, 7, false));
  y += 3;
  (documento.chiusura || []).forEach((riga) => scriviRighe(riga, 8, false));

  const pagine = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pagine; i += 1) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text(NOTA_EXPORT_PRIVATO, margin, pageHeight - 8);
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

function collegaPulsanti(doc, idExcel, idPdf, esegui) {
  const root = doc || document;
  const excel = root.getElementById(idExcel);
  const pdf = root.getElementById(idPdf);
  if (excel) excel.hidden = false;
  if (pdf) pdf.hidden = false;
  const bind = (el, formato) => {
    if (!el || el.dataset.exportCollegato === '1') return;
    el.dataset.exportCollegato = '1';
    el.addEventListener('click', () => {
      esegui(formato).catch((err) => console.error('[trattamenti-export]', err));
    });
  };
  bind(excel, 'excel');
  bind(pdf, 'pdf');
}

/**
 * Pulsanti Excel/PDF dei lavori. Il chiamante li mostra solo con esito export `base`.
 * @param {Document} doc
 * @param {{ leggiRighe: () => object[], leggiMeta?: () => Promise<object>|object, colturaDi?: (riga: object) => string }} api
 */
export async function collegaExportLavori(doc, api) {
  const esegui = async (formato) => {
    const grezze = (api && api.leggiRighe ? api.leggiRighe() : []) || [];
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
  collegaPulsanti(doc, 'btn-export-base-excel', 'btn-export-base-pdf', esegui);
}

/**
 * Pulsanti Excel/PDF del registro UE/AGEA. Il chiamante li mostra solo con esito export `registro`.
 * @param {Document} doc
 * @param {{ leggiRighe: () => object[], leggiMeta?: () => Promise<object>|object, colonne?: Array<{ id: string, etichetta: string }> }} api
 */
export async function collegaExportRegistro(doc, api) {
  const esegui = async (formato) => {
    const grezze = (api && api.leggiRighe ? api.leggiRighe() : []) || [];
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
  collegaPulsanti(doc, 'btn-export-registro-ue-excel', 'btn-export-registro-ue-pdf', esegui);
}

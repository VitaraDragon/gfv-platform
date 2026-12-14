/**
 * Export grafica GFV + colonna «Prodotti usati» (Opzione A, modulo spento).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  COLONNE_EXPORT_BASE,
  COLONNE_EXPORT_REGISTRO_UE,
  preparaDocumentoExport,
  righeExportBase,
  righeExportRegistroUe
} from '../modules/trattamenti/services/registro-unico-export.js';
import {
  EXPORT_VERDE_GFV,
  EXPORT_VERDE_CHIARO,
  applicaStileTabellaExcel,
  larghezzeColonneExport
} from '../modules/trattamenti/js/registro-export-file.js';
import { PELLE_ACCENT } from '../core/js/ui-pelle-state.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const leggi = (rel) => readFileSync(join(root, rel), 'utf8');

describe('prodotti usati in export base, assenti nel registro UE', () => {
  it('aggiunge la colonna solo all’export base', () => {
    expect(COLONNE_EXPORT_BASE.map((c) => c.id)).toContain('prodottiUsati');
    expect(COLONNE_EXPORT_BASE.find((c) => c.id === 'prodottiUsati').etichetta).toBe('Prodotti usati');
    expect(COLONNE_EXPORT_REGISTRO_UE.map((c) => c.id)).not.toContain('prodottiUsati');
  });

  it('esporta il testo libero accanto a data/terreno/coltura/operatore', () => {
    const [riga] = righeExportBase([{
      data: '2026-05-02',
      terrenoLabel: 'Nord',
      coltura: 'Vite',
      operatore: 'Mario',
      prodottiUsatiTesto: 'Rame 300 g/hl, zolfo',
      note: 'mattina'
    }]);
    expect(riga.prodottiUsati).toBe('Rame 300 g/hl, zolfo');
    expect(riga.note).toBe('mattina');
    const doc = preparaDocumentoExport('base', [riga]);
    expect(doc.intestazioni).toContain('Prodotti usati');
    expect(doc.righe[0]).toContain('Rame 300 g/hl, zolfo');
    const ue = righeExportRegistroUe([{
      haRecord: true,
      data: '2026-05-02',
      coltura: 'Vite',
      prodottiUsatiTesto: 'NON-DEVE-COMPARIRE',
      prodotti: [{ prodotto: 'Folpan' }]
    }]);
    expect(JSON.stringify(ue)).not.toContain('NON-DEVE-COMPARIRE');
    expect(preparaDocumentoExport('registro', ue).intestazioni).not.toContain('Prodotti usati');
  });
});

describe('grafica export', () => {
  it('usa il verde GFV già in tema e applica stile intestazione Excel', () => {
    expect(EXPORT_VERDE_GFV).toBe(PELLE_ACCENT.trattamenti);
    expect(EXPORT_VERDE_CHIARO).toMatch(/^#[0-9A-Fa-f]{6}$/);
    const widths = larghezzeColonneExport(['Data', 'Note lunghissime '.repeat(10)], [['2026-01-01', 'x']]);
    expect(widths[0]).toBeGreaterThanOrEqual(10);
    expect(widths[1]).toBeLessThanOrEqual(42);

    const fills = [];
    const fonts = [];
    const makeCell = () => {
      const cell = { fill: null, border: null };
      return new Proxy(cell, {
        set(target, prop, value) {
          if (prop === 'fill') fills.push(value);
          target[prop] = value;
          return true;
        }
      });
    };
    const makeRow = () => {
      const row = { alignment: null, font: null };
      return new Proxy(row, {
        get(target, prop) {
          if (prop === 'getCell') return () => makeCell();
          return target[prop];
        },
        set(target, prop, value) {
          if (prop === 'font') fonts.push(value);
          target[prop] = value;
          return true;
        }
      });
    };
    const fakeWs = {
      views: null,
      autoFilter: null,
      getRow: () => makeRow()
    };
    applicaStileTabellaExcel(fakeWs, { headerRow: 3, dataCount: 2, colCount: 2 });
    expect(fills.some((f) => f && f.fgColor && String(f.fgColor.argb).includes('2E7D32'))).toBe(true);
    expect(fonts.some((f) => f && f.bold && f.color && String(f.color.argb).includes('FFFFFF'))).toBe(true);
    expect(fakeWs.autoFilter).toBeTruthy();
    expect(fakeWs.views && fakeWs.views[0] && fakeWs.views[0].state).toBe('frozen');
  });

  it('il file export carica ExcelJS (già stilabile) e forza PDF orizzontale', () => {
    const src = leggi('modules/trattamenti/js/registro-export-file.js');
    expect(src).toContain('exceljs@4.4.0');
    expect(src).toContain('EXPORT_VERDE_GFV');
    expect(src).toContain("orientation: 'landscape'");
    expect(src).toContain('Pagina ');
    expect(src).toContain('applicaStileTabellaExcel');
    expect(leggi('core/admin/gestione-lavori-standalone.html')).toContain('id="lavoro-prodotti-usati"');
  });
});

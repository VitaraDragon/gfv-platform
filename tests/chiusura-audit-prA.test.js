/**
 * Chiusura audit PR A: fix client (mappa mobile, Tony lavori aperti, export UE,
 * note magazzino, decimali italiani, banner report).
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tonyWantsDashboardArea, tonyWantsDashboardRiassunto } from '../core/js/tony/meteo-dashboard-quick-reply-utils.js';
import { tonyWantsDashboardLavoriOreOggi } from '../core/js/tony/tony-dashboard-lavori-ore-oggi.js';
import { pulisciNoteDaIdTecnici } from '../shared/js/note-agricole.js';
import { formattaEttariIt, formattaQuantitaIt } from '../shared/js/formato-quantita.js';
import { formatRainMmShort } from '../core/js/meteo-ui-helpers.js';
import { numeroExportRegistro } from '../shared/js/registro-trattamenti.js';
import {
  cellaPdfExportItaliano,
  formattaRigheExportNonQuaderno,
  dataItalianaExportRegistro
} from '../modules/trattamenti/js/registro-export-file.js';
import { bannerAvvisiTerreni } from '../modules/report/js/banner-avvisi-terreni.js';
import { AVVISO_SENZA_VENDITE } from '../modules/report/services/report-vigneto-aggregate.js';

const root = process.cwd();
const read = (rel) => readFileSync(join(root, rel), 'utf8');

function bloccoCss(html, selettore) {
  const idx = html.indexOf(selettore);
  expect(idx).toBeGreaterThan(-1);
  const open = html.indexOf('{', idx);
  const close = html.indexOf('}', open);
  return html.slice(open, close + 1);
}

describe('1. mappa mobile senza perimetro', () => {
  const html = read('core/admin/lavori-caposquadra-standalone.html');

  it('posiziona i controlli dentro la mappa, sotto header e banner', () => {
    expect(html).toMatch(/\.map-container\s*\{[^}]*position:\s*relative/s);
    const fullscreenMap = bloccoCss(html, 'body.embed-mobile.map-fullscreen #zona-modal .map-container');
    expect(fullscreenMap).toContain('position: relative');
    const controls = bloccoCss(html, 'body.embed-mobile.map-fullscreen #zona-modal .map-controls');
    expect(controls).toContain('top: 8px');
    expect(controls).not.toContain('top: 54px');
    const mapGroup = bloccoCss(html, 'body.embed-mobile.map-fullscreen #zona-modal .form-group.map-group');
    expect(mapGroup).toMatch(/padding-top:\s*48px/);
    const slice = bloccoCss(html, 'body.embed-mobile.map-fullscreen #zona-modal #zona-slice-status.active');
    expect(slice).toContain('top: 68px');
    expect(slice).not.toContain('top: 114px');
  });

  it('header, banner e controlli non si sovrappongono: padding header, banner in flusso, controlli a 8px nella mappa', () => {
    const header = bloccoCss(html, 'body.embed-mobile.map-fullscreen #zona-modal .modal-header');
    expect(header).toContain('position: absolute');
    const banner = bloccoCss(html, 'body.embed-mobile.map-fullscreen #zona-perimetro-banner.active');
    expect(banner).toContain('position: relative');
    const mapGroup = bloccoCss(html, 'body.embed-mobile.map-fullscreen #zona-modal .form-group.map-group');
    const pad = Number((mapGroup.match(/padding-top:\s*(\d+)px/) || [])[1]);
    expect(pad).toBeGreaterThanOrEqual(44);
    const controls = bloccoCss(html, 'body.embed-mobile.map-fullscreen #zona-modal .map-controls');
    const top = Number((controls.match(/top:\s*(\d+)px/) || [])[1]);
    expect(top).toBe(8);
  });
});

describe('2B. Tony lavori aperti vanno al backend', () => {
  it('domande su lavori aperti/assegnati/sospesi senza oggi → null', () => {
    expect(tonyWantsDashboardArea('quali lavori aperti ci sono?')).toBe(null);
    expect(tonyWantsDashboardArea('dimmi i lavori in attesa')).toBe(null);
    expect(tonyWantsDashboardArea('quali lavori da fare?')).toBe(null);
    expect(tonyWantsDashboardArea('che lavori assegnati abbiamo?')).toBe(null);
    expect(tonyWantsDashboardArea('ci sono lavori sospesi?')).toBe(null);
    expect(tonyWantsDashboardArea('lavori rinviati?')).toBe(null);
    expect(tonyWantsDashboardArea('quali lavori da approvare?')).toBe(null);
  });

  it('riassunto e lavori di oggi restano invariati', () => {
    expect(tonyWantsDashboardRiassunto('fammi un riassunto')).toBe(true);
    expect(tonyWantsDashboardArea('fammi un riassunto')).toBe(null);
    expect(tonyWantsDashboardLavoriOreOggi('Quanti lavori ci sono oggi?')).not.toBe(null);
    expect(tonyWantsDashboardArea('Quanti lavori ci sono oggi?')).toBe(null);
    expect(tonyWantsDashboardArea('lavori di oggi')).toBe(null);
    expect(tonyWantsDashboardArea('dimmi i lavori')).toBe('lavori');
  });
});

describe('3. export Registro UE non-Quaderno in italiano', () => {
  it('date GG/MM/AAAA e decimali con virgola nel PDF; numeri registro restano numerici', () => {
    expect(dataItalianaExportRegistro('2026-12-28')).toBe('28/12/2026');
    expect(cellaPdfExportItaliano('2026-12-28')).toBe('28/12/2026');
    expect(cellaPdfExportItaliano(0.9)).toBe('0,9');
    expect(cellaPdfExportItaliano(1.125)).toBe('1,125');
    expect(numeroExportRegistro(0.9)).toBe(0.9);
    expect(numeroExportRegistro(1.125)).toBe(1.125);
    const pdf = formattaRigheExportNonQuaderno([['2026-12-28', 0.9, 1.125, '2026-03-01']], true);
    expect(pdf[0]).toEqual(['28/12/2026', '0,9', '1,125', '01/03/2026']);
    const excel = formattaRigheExportNonQuaderno([['2026-12-28', 0.9, 1.125]], false);
    expect(excel[0][0]).toBe('28/12/2026');
    expect(excel[0][1]).toBe(0.9);
    expect(excel[0][2]).toBe(1.125);
  });

  it('il Quaderno resta sul proprio percorso di download', () => {
    const src = read('modules/trattamenti/js/registro-export-file.js');
    expect(src).toContain('righePdfQuaderno(foglio.colonne, foglio.righe)');
    expect(src).toContain('applicaNumFmtQuadernoExcel');
    const pdfQuaderno = src.slice(src.indexOf('export async function scaricaQuadernoCompletoPdf'));
    expect(pdfQuaderno).not.toContain('formattaRigheExportNonQuaderno');
    const excelQuaderno = src.slice(
      src.indexOf('export async function scaricaQuadernoCompletoExcel'),
      src.indexOf('export async function scaricaQuadernoCompletoPdf')
    );
    expect(excelQuaderno).not.toContain('formattaRigheExportNonQuaderno');
    expect(read('modules/trattamenti/services/registro-unico-export.js')).toContain(
      'controlloFunzionale: dataExportRegistro(extra.dataControlloFunzionale)'
    );
  });
});

describe('4. note magazzino senza ID abbreviati', () => {
  it('pulisce (RKUWmruq…) e (O9eWnjYh...)', () => {
    expect(pulisciNoteDaIdTecnici('Scarico (RKUWmruq…) lotto A')).toBe('Scarico lotto A');
    expect(pulisciNoteDaIdTecnici('Carico (O9eWnjYh...) serbatoio')).toBe('Carico serbatoio');
  });

  it('il modale Modifica mostra le note pulite e non riscrive se intatte', () => {
    const html = read('modules/magazzino/views/movimenti-standalone.html');
    expect(html).toContain('noteMostrateModifica = pulisciNoteDaIdTecnici(m.note)');
    expect(html).toContain("document.getElementById('mov-note').value = noteMostrateModifica");
    expect(html).toContain('noteCampo === String(noteMostrateModifica || \'\').trim()');
    expect(html).not.toContain("document.getElementById('mov-note').value = m.note || ''");
    expect(read('modules/magazzino/views/tracciabilita-consumi-standalone.html')).toContain(
      'return pulisciNoteDaIdTecnici(note);'
    );
  });
});

describe('5. decimali con virgola, statistiche operaio, segnalazione mobile', () => {
  it('helper e testi visibili usano la virgola', () => {
    expect(formattaEttariIt(1.5)).toBe('1,50');
    expect(formattaQuantitaIt(12.5, 1)).toBe('12,5');
    expect(formatRainMmShort(12.56)).toBe('12,6 mm');
    expect(read('core/js/terreni-controller.js')).toContain('formattaEttariIt(terreno.superficie)');
    expect(read('core/terreni-standalone.html')).toContain("calculated-area').textContent = formattaEttariIt");
    expect(read('core/terreni-standalone.html')).toContain('terreno-superficie\').value = areaHectares.toFixed(2)');
    expect(read('modules/orticole/js/orticole-anagrafica-page.js')).toContain('formattaEttariIt(value)');
    expect(read('modules/seminativo/js/seminativi-anagrafica-page.js')).toContain('formattaEttariIt(value)');
    expect(read('core/admin/js/gestione-macchine-controller.js')).toContain('formattaQuantitaIt(macchina.oreAttuali, 1)');
    expect(read('modules/vigneto/js/vigneti-page.js')).toContain('formattaEttariIt(vigneto.superficieEttari)');
    expect(read('modules/frutteto/js/frutteti-page.js')).toContain('formattaEttariIt(f.superficieEttari)');
    expect(read('shared/js/trattamenti-coltura-page.js')).toContain("formattaEttariIt(areaHa) + ' ha'");
    expect(read('modules/vigneto/js/concimazioni-page.js')).toContain('formattaEttariIt(areaHa)');
    expect(read('modules/frutteto/js/potatura-page.js')).toContain('formattaEttariIt(areaMq / 10000)');
    expect(read('core/mobile/field-workspace-standalone.html')).toContain('id="ora-net-hours">0,00');
    expect(read('core/attivita-standalone.html')).toContain('id="ore-nette-display">0,00');
  });

  it('statistiche operaio e radio group mobile', () => {
    expect(read('core/mobile/statistiche-lavoratore-standalone.html')).toContain('(solo per gli operai)');
    expect(read('core/mobile/statistiche-lavoratore-standalone.html')).not.toContain('(manodopera)');
    const css = read('core/admin/segnalazione-guasti-standalone.html');
    expect(css).toMatch(/\.radio-group\s*\{[^}]*flex-wrap:\s*wrap/s);
    expect(css).toContain('@media (max-width: 480px)');
    expect(css).toMatch(/@media \(max-width: 480px\)\s*\{\s*\.radio-group\s*\{[^}]*flex-direction:\s*column/s);
  });
});

describe('6. banner avvisi multi-terreno', () => {
  const fraseUno = 'Casa senza campagna in anagrafica: costi e ore entrano nei totali; ricavi, produzione e margine non calcolabili.';

  it('un terreno tiene la frase originale', () => {
    expect(bannerAvvisiTerreni([{ label: 'Casa', avviso: fraseUno }])).toBe(fraseUno);
  });

  it('nove terreni elencano al massimo 5 nomi', () => {
    const righe = Array.from({ length: 9 }, (_, i) => ({
      label: 'Campo' + (i + 1),
      avviso: 'Campo' + (i + 1) + ' senza campagna in anagrafica: costi e ore entrano nei totali; ricavi, produzione e margine non calcolabili.'
    }));
    expect(bannerAvvisiTerreni(righe)).toBe(
      '9 terreni senza campagna in anagrafica: Campo1, Campo2, Campo3, Campo4, Campo5 e altri 4'
    );
  });

  it('tipi misti: una frase per tipo', () => {
    const testo = bannerAvvisiTerreni([
      { label: 'Casa', avviso: fraseUno },
      { label: 'Pozzo', avviso: 'Pozzo senza campagna in anagrafica: costi e ore entrano nei totali; ricavi, produzione e margine non calcolabili.' },
      { label: 'Vigna', avvisoSenzaVendite: AVVISO_SENZA_VENDITE },
      { label: 'Orto', avvisoSenzaVendite: AVVISO_SENZA_VENDITE }
    ]);
    expect(testo).toContain('2 terreni senza campagna in anagrafica: Casa, Pozzo');
    expect(testo).toContain('2 terreni senza vendite nel periodo: Vigna, Orto');
  });

  it('vigneti: uno invariato, più vigneti con i nomi', () => {
    expect(bannerAvvisiTerreni(
      [{ label: 'Sangiovese', avvisoSenzaVendite: AVVISO_SENZA_VENDITE }],
      { unitaPlurale: 'vigneti' }
    )).toBe(AVVISO_SENZA_VENDITE);
    const nove = Array.from({ length: 9 }, (_, i) => ({
      label: 'Vigneto' + (i + 1),
      avvisoSenzaVendite: AVVISO_SENZA_VENDITE
    }));
    expect(bannerAvvisiTerreni(nove, { unitaPlurale: 'vigneti' })).toBe(
      '9 vigneti senza vendite nel periodo: Vigneto1, Vigneto2, Vigneto3, Vigneto4, Vigneto5 e altri 4'
    );
  });

  it('le due viste report usano lo helper condiviso', () => {
    expect(read('modules/report/views/report-terreni-standalone.html')).toContain('bannerAvvisiTerreni');
    expect(read('modules/report/views/report-standalone.html')).toContain('bannerAvvisiTerreni');
    expect(read('modules/report/views/report-terreni-standalone.html')).not.toContain("avvisi[0]");
    expect(read('modules/report/views/report-standalone.html')).not.toContain("avvisi[0]");
  });
});

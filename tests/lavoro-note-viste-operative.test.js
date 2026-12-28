/**
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const read = (rel) => readFileSync(join(root, rel), 'utf8');

describe('note del lavoro sulle viste operative', () => {
  it('caposquadra e dettaglio incorporato mostrano le note escaped', () => {
    const html = read('core/admin/lavori-caposquadra-standalone.html');
    expect(html).toContain('Note del lavoro');
    expect(html).toContain('lavoro-note-manager');
    expect(html).toContain('escapeHtml(pulisciNoteDaIdTecnici(lavoro.note))');
    expect(html).toContain('white-space: pre-line');
  });

  it('workspace mobile ha il banner note e lo riempie in sicurezza', () => {
    const html = read('core/mobile/field-workspace-standalone.html');
    const js = read('core/mobile/js/field-workspace-controller.js');
    expect(html).toContain('id="lavoro-note-banner"');
    expect(js).toContain('syncLavoroNoteBanner');
    expect(js).toContain('selectedWork.raw.note');
    expect(js).toContain('escapeHtmlUnsafe(note)');
    expect(js).toContain('Note del lavoro');
  });

  it('dashboard operaio e caposquadra mostrano un’anteprima escaped della nota', () => {
    const src = read('core/js/dashboard-data.js');
    expect(src).toContain('htmlAnteprimaNotaLavoro');
    expect(src).toContain('loadLavoriOggiOperaio');
    expect(src).toContain('loadRecentLavoriCaposquadra');
    expect(src).toContain('escapeHtml(corto)');
    const operaio = src.slice(src.indexOf('export async function loadLavoriOggiOperaio'));
    const capo = src.slice(src.indexOf('export async function loadRecentLavoriCaposquadra'), src.indexOf('export async function loadComunicazioniOperaio'));
    expect(operaio).toContain('htmlAnteprimaNotaLavoro(lavoro.note, escapeHtml)');
    expect(capo).toContain('htmlAnteprimaNotaLavoro(lavoro.note, escapeHtml)');
    expect(capo).toContain('note: lavoro.note');
  });
});

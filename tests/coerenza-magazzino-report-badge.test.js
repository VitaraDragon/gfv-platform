/**
 * Coerenza Magazzino / Report / badge lavori (PR client).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isProdottoSottoScortaONegativo } from '../shared/js/prodotto-sotto-scorta.js';
import {
  formatPrezzoCell,
  formatPrezzoTotaleCell
} from '../modules/magazzino/lib/movimento-prezzo-celle.js';
import { noteRiconciliazioneAnagrafica } from '../shared/js/riconciliazione-terreni-coltura.js';
import { buildSottoScortaBriefingFromProdotti } from '../core/js/dashboard-tony-briefing-text.js';
import {
  calcolaGiorniEffettiviLavoro,
  testoGiorniPrevistiLavoro,
  statoProgressoCoerenteConCalendario
} from '../core/admin/js/lavoro-giorni-effettivi.js';
import {
  calcolaStatoProgresso,
  getStatoProgressoFormattato
} from '../core/admin/js/gestione-lavori-utils.js';

const root = join(__dirname, '..');

describe('isProdottoSottoScortaONegativo', () => {
  it('giacenza negativa conta anche con scortaMinima 0', () => {
    expect(isProdottoSottoScortaONegativo({
      nome: 'PRODOTTO SCARSO TEST',
      giacenza: -3.7,
      scortaMinima: 0
    })).toBe(true);
  });

  it('sotto soglia, sulla soglia e sopra soglia', () => {
    expect(isProdottoSottoScortaONegativo({ giacenza: 2, scortaMinima: 10 })).toBe(true);
    expect(isProdottoSottoScortaONegativo({ giacenza: 10, scortaMinima: 10 })).toBe(true);
    expect(isProdottoSottoScortaONegativo({ giacenza: 11, scortaMinima: 10 })).toBe(false);
  });

  it('giacenza 0 con scorta 0 non è sotto scorta; giacenza 0 con soglia sì', () => {
    expect(isProdottoSottoScortaONegativo({ giacenza: 0, scortaMinima: 0 })).toBe(false);
    expect(isProdottoSottoScortaONegativo({ giacenza: 0, scortaMinima: 5 })).toBe(true);
  });

  it('Dashboard briefing, Magazzino e helper danno lo stesso conteggio', () => {
    const prodotti = [
      { id: 'scarso', nome: 'PRODOTTO SCARSO TEST', giacenza: -3.7, scortaMinima: 0, attivo: true },
      { id: 'urea', nome: 'Urea', giacenza: 2, scortaMinima: 10, attivo: true },
      { id: 'ok', nome: 'Semente', giacenza: 40, scortaMinima: 0, attivo: true },
      { id: 'off', nome: 'Disattivo', giacenza: -1, scortaMinima: 0, attivo: false }
    ];
    const helperCount = prodotti.filter((p) => p.attivo !== false && isProdottoSottoScortaONegativo(p)).length;
    const briefing = buildSottoScortaBriefingFromProdotti(prodotti);
    expect(helperCount).toBe(2);
    expect(briefing.count).toBe(2);
  });

  it('le viste Magazzino e Dashboard usano lo stesso helper', () => {
    const files = [
      'modules/magazzino/views/magazzino-home-standalone.html',
      'modules/magazzino/views/prodotti-standalone.html',
      'core/js/dashboard-tony-briefing-text.js',
      'core/js/dashboard-data.js'
    ];
    for (const f of files) {
      const src = readFileSync(join(root, f), 'utf8');
      expect(src, f).toContain('isProdottoSottoScortaONegativo');
    }
  });
});

describe('formattazione italiana prezzi Movimenti', () => {
  it('usa la virgola decimale', () => {
    expect(formatPrezzoCell(1.35)).toBe('1,35');
    expect(formatPrezzoCell(20.25)).toBe('20,25');
    expect(formatPrezzoTotaleCell(1.35, 15)).toBe('20,25');
    expect(formatPrezzoTotaleCell(1.1, 21)).toBe('23,10');
    expect(formatPrezzoCell(1.35)).not.toMatch(/\d\.\d/);
  });
});

describe('Report Economici: etichette ore e refusi', () => {
  it('le note parlano di ore manodopera e italiano corretto', () => {
    const notes = noteRiconciliazioneAnagrafica({
      senza_anagrafica: { terreni: 1, ore: 4, costoManodopera: 10, costoMacchine: 3 },
      coltura_non_riconosciuta: { terreni: 2, ore: 6, costoManodopera: 8, costoMacchine: 1 },
      attribuito: { terreni: 1, ore: 2, costoManodopera: 0, costoMacchine: 0 },
      modulo_inattivo: { terreni: 0, ore: 0, costoManodopera: 0, costoMacchine: 0 },
      totale: { terreni: 4, ore: 12, costoManodopera: 18, costoMacchine: 4 }
    }, { hasManodopera: true });
    const testo = notes.join('\n');
    expect(testo).toContain('h manodopera');
    expect(testo).not.toContain('h macchine');
    expect(testo).toContain('Compaiono');
    expect(testo).not.toContain('Comparono');
    expect(testo).not.toContain('componono');
    expect(testo).toContain('Riconciliazione ore manodopera');
  });

  it('il modulo non contiene i refusi né l’etichetta sbagliata sulle ore', () => {
    const src = readFileSync(join(root, 'shared/js/riconciliazione-terreni-coltura.js'), 'utf8');
    expect(src).not.toContain('h macchine');
    expect(src).not.toContain('Comparono');
    expect(src).not.toContain('componono');
    expect(src).toContain('h manodopera');
  });
});

describe('badge avanzamento e sottotitolo ritardo', () => {
  afterEach(() => vi.useRealTimers());

  it('lavoro in corso oltre la durata: badge In ritardo, mai In tempo', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 26, 12, 0, 0));
    const lavoro = {
      stato: 'in_corso',
      dataInizio: new Date(2026, 11, 21),
      durataPrevista: 5,
      statoProgresso: 'in_tempo',
      superficieTotaleLavorata: 0.95
    };
    const terreno = { superficie: 1 };
    const giorni = calcolaGiorniEffettiviLavoro(lavoro);
    const sottotitolo = testoGiorniPrevistiLavoro(giorni, lavoro.durataPrevista);
    const badge = calcolaStatoProgresso(lavoro, terreno);
    const etichetta = getStatoProgressoFormattato(badge, { statoLavoro: lavoro.stato });

    expect(giorni).toBe(6);
    expect(sottotitolo).toBe('In ritardo di 1 giorno');
    expect(badge).toBe('in_ritardo');
    expect(etichetta).toMatch(/In ritardo/);
    expect(etichetta).not.toMatch(/In tempo/);
    expect(statoProgressoCoerenteConCalendario('in_tempo', giorni, lavoro.durataPrevista)).toBe('in_ritardo');
  });

  it('lavoro ancora nei giorni previsti può restare In tempo', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 22, 12, 0, 0));
    const lavoro = {
      stato: 'in_corso',
      dataInizio: new Date(2026, 11, 21),
      durataPrevista: 5,
      superficieTotaleLavorata: 0.2
    };
    const giorni = calcolaGiorniEffettiviLavoro(lavoro);
    expect(testoGiorniPrevistiLavoro(giorni, 5)).toMatch(/Giorno 2 su 5/);
    expect(calcolaStatoProgresso(lavoro, { superficie: 1 })).toBe('in_tempo');
  });

  it('Manager e Caposquadra ricalcolano il badge, senza fidarsi del valore salvato', () => {
    const manager = readFileSync(join(root, 'core/admin/js/gestione-lavori-controller.js'), 'utf8');
    const capo = readFileSync(join(root, 'core/admin/lavori-caposquadra-standalone.html'), 'utf8');
    expect(manager).toContain('calcolaStatoProgresso(');
    expect(manager).not.toMatch(/if \(!lavoroConProgressi\.statoProgresso && giorniEffettivi/);
    expect(capo).toContain('statoProgressoCoerenteConCalendario');
    expect(capo).not.toMatch(/\(!statoProgresso \|\| giorniEffettivi !== \(lavoro\.giorniEffettivi \|\| 0\)\)/);
  });
});

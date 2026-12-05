/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { riepilogoCampagne, totaliStatistiche } from '../modules/orticole/models/OrticolaStatistiche.js';
import {
  etichettaCicloCampagna,
  etichettaCicloDaRiga,
  opzioniFiltroCicliCampagna
} from '../modules/orticole/models/OrticolaCampagna.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const CAMPAGNE = [
  {
    id: 'c1',
    terrenoId: 't1',
    campagna: '2026/2027',
    ciclo: 1,
    colturaNome: 'Pomodoro',
    dataImpiantoPrevista: '2026-03-01',
    superficieEttari: 1
  },
  {
    id: 'c2',
    terrenoId: 't1',
    campagna: '2026/2027',
    ciclo: 2,
    colturaNome: 'Pomodoro',
    dataImpiantoPrevista: '2026-05-15',
    superficieEttari: 2
  },
  {
    id: 'c-altro',
    terrenoId: 't2',
    campagna: '2026/2027',
    ciclo: 1,
    colturaNome: 'Pomodoro',
    dataImpiantoPrevista: '2026-04-01',
    superficieEttari: 1
  }
];

describe('Orticole — acqua in riepilogo campagne', () => {
  it('300 m³ su 1 ha diventano acquaM3 e acquaM3Ha', () => {
    const righe = riepilogoCampagne({
      campagne: [{
        id: 'c1',
        terrenoId: 't1',
        campagna: '2026',
        colturaNome: 'Pomodoro',
        superficieEttari: 1
      }],
      irrigazioni: [
        { campagnaId: 'c1', volumeM3: 200 },
        { campagnaId: 'c1', volumeM3: 100 },
        { campagnaId: 'altra', volumeM3: 50 }
      ]
    });
    expect(righe[0].acquaM3).toBe(300);
    expect(righe[0].acquaM3Ha).toBe(300);
    expect(righe[0].costoTotale).toBe(0);
    expect(totaliStatistiche(righe).acquaM3).toBe(300);
  });
});

describe('Orticole — etichetta ciclo in Statistiche / Impianti', () => {
  it('passthrough riepilogoCampagne: ciclo, date, campagnaId e etichetta', () => {
    const campagne = [{
      id: 'c2',
      terrenoId: 't1',
      campagna: '2026/2027',
      ciclo: 2,
      colturaNome: 'Pomodoro',
      dataImpiantoPrevista: '2026-05-15',
      superficieEttari: 2
    }];
    const before = riepilogoCampagne({
      campagne,
      irrigazioni: [{ campagnaId: 'c2', volumeM3: 40 }],
      spese: {
        c2: { costoManodopera: 10, costoMacchine: 5, costoProdotti: 3 }
      },
      raccolte: [{ campagnaId: 'c2', quantitaQli: 12 }]
    });
    const riga = before[0];
    expect(riga.campagnaId).toBe(riga.id);
    expect(riga.ciclo).toBe(2);
    expect(riga.dataImpiantoPrevista).toBe('2026-05-15');
    expect(riga.dataSeminaPrevista).toBeNull();
    expect(etichettaCicloCampagna(riga)).toBe('Pomodoro · Ciclo 2 · dal 15/05/2026');
    expect(riga.produzioneQli).toBe(12);
    expect(riga.acquaM3).toBe(40);
    expect(riga.costoTotale).toBe(18);
    expect(totaliStatistiche(before).produzioneQli).toBe(12);
    expect(totaliStatistiche(before).acquaM3).toBe(40);
    expect(totaliStatistiche(before).costoTotale).toBe(18);
  });

  it('due cicli stessa coltura distinguibili; filtro con terreno davanti', () => {
    const righe = riepilogoCampagne({ campagne: CAMPAGNE.filter((c) => c.id === 'c1' || c.id === 'c2') });
    const e1 = etichettaCicloCampagna(righe[0]);
    const e2 = etichettaCicloCampagna(righe[1]);
    expect(e1).toBe('Pomodoro · Ciclo 1 · dal 01/03/2026');
    expect(e2).toBe('Pomodoro · Ciclo 2 · dal 15/05/2026');
    expect(e1).not.toBe(e2);
    expect(e1).not.toBe('Pomodoro · 2026/2027');
    expect(e2).not.toBe('Pomodoro · 2026/2027');

    const labels = new Map([['t1', 'Campo A'], ['t2', 'Campo Nord']]);
    const opzioni = opzioniFiltroCicliCampagna({
      righe,
      campagne: righe,
      getTerrenoLabel: (id) => labels.get(id) || id
    });
    expect(opzioni).toHaveLength(2);
    expect(new Set(opzioni.map((o) => o.label)).size).toBe(2);
    opzioni.forEach((o) => {
      expect(o.label.startsWith('Campo A · ')).toBe(true);
      expect(o.label).not.toBe('Pomodoro · 2026/2027');
    });
  });

  it('data mancante: etichetta con annata', () => {
    const righe = riepilogoCampagne({
      campagne: [{
        id: 'c-no-date',
        terrenoId: 't1',
        campagna: '2025/2026',
        ciclo: 2,
        colturaNome: 'Pomodoro',
        superficieEttari: 1
      }]
    });
    expect(etichettaCicloCampagna(righe[0])).toBe('Pomodoro · Ciclo 2 · 2025/2026');
  });

  it('Impianti: senza ciclo → «—»; etichetta con terreno', () => {
    expect(etichettaCicloDaRiga({ campagnaId: null }, CAMPAGNE)).toBe('');
    expect(etichettaCicloCampagna(null)).toBe('');
    expect(etichettaCicloCampagna(null)).not.toBe('Campagna');
    expect(etichettaCicloCampagna(CAMPAGNE[2], {
      terrenoLabel: 'Campo Nord'
    })).toBe('Campo Nord · Pomodoro · Ciclo 1 · dal 01/04/2026');
  });

  it('una funzione sola in Impianti e Statistiche, niente Tutte le campagne', () => {
    const pages = [
      'modules/orticole/js/impianti-page.js',
      'modules/orticole/js/statistiche-page.js'
    ];
    const views = [
      'modules/orticole/views/impianto-standalone.html',
      'modules/orticole/views/orticole-statistiche-standalone.html'
    ];
    pages.forEach((rel) => {
      const path = join(ROOT, rel);
      expect(existsSync(path)).toBe(true);
      const src = readFileSync(path, 'utf8');
      expect(src).toMatch(/etichettaCicloCampagna|etichettaCicloDaRiga/);
      expect(src).not.toContain("'Tutte le campagne'");
      expect(src).not.toContain('"Tutte le campagne"');
      expect(src).not.toContain('Tutte le campagne');
      const match = src.match(/function campagnaLabel\([^)]*\)\s*\{([^}]*)\}/);
      expect(match).toBeTruthy();
      expect(match[1]).toMatch(/etichettaCicloCampagna|etichettaCicloDaRiga/);
      expect(src).not.toMatch(/\[.*colturaNome.*campagna.*\]\.filter\(Boolean\)\.join\(/);
      expect(src).not.toMatch(/\$\{.*colturaNome.*\} · \$\{.*campagna/);
    });
    const statsSrc = readFileSync(join(ROOT, 'modules/orticole/js/statistiche-page.js'), 'utf8');
    expect(statsSrc).toContain("campagnaLabel(row) || '—'");
    expect(statsSrc).not.toMatch(/chart-produzione[\s\S]{0,400}colturaNome/);
    expect(statsSrc).not.toMatch(/chart-rese[\s\S]{0,400}colturaNome/);
    views.forEach((rel) => {
      const src = readFileSync(join(ROOT, rel), 'utf8');
      expect(src).not.toContain('Tutte le campagne');
      expect(src).toContain('Tutti i cicli');
    });
  });
});

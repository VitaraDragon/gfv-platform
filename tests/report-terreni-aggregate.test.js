/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildTerreniCampagna,
  filterByFamigliaTerrenoForView,
  oreSenzaTariffaForTerreniView,
  filterNotesForTerreniView,
  prepareTerreniExportData,
  totaliFromTerreniView,
  avvisoAnagraficaTerreno,
  AVVISO_DIVERSO_SINTESI,
  FAMIGLIA_SENZA_COLTURA
} from '../modules/report/services/report-terreni-aggregate.js';
import { getCampagnaBounds } from '../modules/report/js/report-time-range.js';
import { buildSintesiAnnata, areaIdFromFamiglia } from '../modules/report/services/report-sintesi-aggregate.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const famiglieAll = {
  vigneto: true,
  frutteto: true,
  seminativo: true,
  orticole: true
};

function rowEco(partial) {
  return {
    terrenoId: partial.terrenoId,
    famigliaColtura: partial.famigliaColtura,
    coltura: partial.coltura || partial.famigliaColtura,
    statoAnagrafica: partial.statoAnagrafica || 'attribuito',
    costoManodopera: partial.costoManodopera != null ? partial.costoManodopera : 0,
    costoMacchine: partial.costoMacchine != null ? partial.costoMacchine : 0,
    costoProdotti: partial.costoProdotti != null ? partial.costoProdotti : 0,
    costoCarburante: partial.costoCarburante != null ? partial.costoCarburante : 0,
    totale: partial.totale != null ? partial.totale : (
      (Number(partial.costoManodopera) || 0)
      + (Number(partial.costoMacchine) || 0)
      + (Number(partial.costoProdotti) || 0)
      + (Number(partial.costoCarburante) || 0)
    ),
    oreSenzaTariffa: partial.oreSenzaTariffa || 0,
    partialTotale: !!partial.partialTotale,
    partialManodopera: !!partial.partialManodopera,
    nonAttribuito: !!partial.nonAttribuito
  };
}

describe('report-terreni-aggregate', () => {
  it('perimetro: tutte le famiglie + senza coltura; CT/archiviati fuori dall’elenco input', () => {
    const built = buildTerreniCampagna({
      terreni: [
        { terrenoId: 't-vig', terrenoNome: 'Vig', famiglia: 'vigneto', stato: 'attribuito', ettari: 2, coltura: 'Uva' },
        { terrenoId: 't-fru', terrenoNome: 'Fru', famiglia: 'frutteto', stato: 'attribuito', ettari: 1, coltura: 'Mela' },
        { terrenoId: 't-sem', terrenoNome: 'Sem', famiglia: 'seminativo', stato: 'attribuito', ettari: 3, coltura: 'Grano' },
        { terrenoId: 't-ort', terrenoNome: 'Ort', famiglia: 'orticole', stato: 'attribuito', ettari: 1, coltura: 'Pomodoro' },
        { terrenoId: 't-senza', terrenoNome: 'Olivo', famiglia: 'altro', stato: 'coltura_non_riconosciuta', ettari: 1, coltura: 'Olivo' },
        { terrenoId: 't-nocamp', terrenoNome: 'Vuoto', famiglia: 'seminativo', stato: 'senza_anagrafica', ettari: 1, coltura: 'Grano' }
      ],
      impianti: {
        vigneti: [{ id: 'v1', terrenoId: 't-vig', varieta: 'Sangiovese', superficieEttari: 2 }],
        frutteti: [{ id: 'f1', terrenoId: 't-fru', varieta: 'Golden', superficieEttari: 1 }]
      },
      raccolte: { seminativo: [], orticole: [], frutteto: [] },
      vendemmie: [],
      entrate: [],
      consegne: [],
      economiciRows: [],
      famiglieAttive: famiglieAll,
      hasParco: false,
      startIso: '2025-09-01',
      endIso: '2026-08-31',
      includeCosti: true
    });
    expect(built.byTerreno).toHaveLength(6);
    expect(built.byTerreno.find((r) => r.id === 't-vig').famigliaGruppo).toBe('vigneto');
    expect(built.byTerreno.find((r) => r.id === 't-senza').famigliaGruppo).toBe(FAMIGLIA_SENZA_COLTURA);
    expect(built.byTerreno.find((r) => r.id === 't-nocamp').avviso).toMatch(/senza campagna/i);
    expect(built.notes.some((n) => n.includes(AVVISO_DIVERSO_SINTESI.slice(0, 40)))).toBe(true);
  });

  it('terreni senza campagna: l’avviso riporta il nome distinto di ciascun terreno', () => {
    const a = avvisoAnagraficaTerreno({
      terrenoNome: 'Campo Nord',
      nome: 'Campo Nord',
      coltura: 'Pomodoro',
      stato: 'senza_anagrafica'
    }, 'orticole');
    const b = avvisoAnagraficaTerreno({
      terrenoNome: 'Campo Sud',
      nome: 'Campo Sud',
      coltura: 'Pomodoro',
      stato: 'senza_anagrafica'
    }, 'orticole');
    expect(a).toMatch(/Campo Nord/);
    expect(b).toMatch(/Campo Sud/);
    expect(a).not.toBe(b);
    expect(a).not.toMatch(/Terreno Pomodoro/);
    expect(b).not.toMatch(/Terreno Pomodoro/);

    const built = buildTerreniCampagna({
      terreni: [
        { terrenoId: 't-nord', terrenoNome: 'Campo Nord', famiglia: 'orticole', stato: 'senza_anagrafica', ettari: 1, coltura: 'Pomodoro' },
        { terrenoId: 't-sud', terrenoNome: 'Campo Sud', famiglia: 'orticole', stato: 'senza_anagrafica', ettari: 1, coltura: 'Pomodoro' },
        { terrenoId: 't-est', nome: 'Campo Est', famiglia: 'orticole', stato: 'senza_anagrafica', ettari: 1, coltura: 'Pomodoro' }
      ],
      impianti: { vigneti: [], frutteti: [] },
      raccolte: { seminativo: [], orticole: [], frutteto: [] },
      vendemmie: [],
      entrate: [],
      consegne: [],
      economiciRows: [],
      famiglieAttive: famiglieAll,
      hasParco: false,
      startIso: '2025-09-01',
      endIso: '2026-08-31',
      includeCosti: true
    });
    const avvisi = built.byTerreno.map((r) => r.avviso);
    expect(avvisi.some((t) => /Campo Nord/.test(t || ''))).toBe(true);
    expect(avvisi.some((t) => /Campo Sud/.test(t || ''))).toBe(true);
    expect(avvisi.some((t) => /Campo Est/.test(t || ''))).toBe(true);
    expect(new Set(avvisi).size).toBe(3);
  });

  it('ore senza tariffa: Tutte=320, filtri famiglia/terreno; totale aziendale ignorato', () => {
    const economiciRows = [
      rowEco({ terrenoId: 't-sem', famigliaColtura: 'seminativo', oreSenzaTariffa: 100, costoManodopera: 10 }),
      rowEco({ terrenoId: 't-ort', famigliaColtura: 'orticole', oreSenzaTariffa: 60, costoManodopera: 10 }),
      rowEco({ terrenoId: 't-vig', famigliaColtura: 'vigneto', oreSenzaTariffa: 90, costoManodopera: 10 }),
      rowEco({ terrenoId: 't-fru', famigliaColtura: 'frutteto', oreSenzaTariffa: 40, costoManodopera: 10 }),
      rowEco({ terrenoId: 't-senza', famigliaColtura: 'altro', oreSenzaTariffa: 30, costoManodopera: 10 })
    ];
    const terreni = [
      { terrenoId: 't-sem', terrenoNome: 'Sem', famiglia: 'seminativo', stato: 'attribuito', ettari: 1 },
      { terrenoId: 't-ort', terrenoNome: 'Ort', famiglia: 'orticole', stato: 'attribuito', ettari: 1 },
      { terrenoId: 't-vig', terrenoNome: 'Vig', famiglia: 'vigneto', stato: 'attribuito', ettari: 1 },
      { terrenoId: 't-fru', terrenoNome: 'Fru', famiglia: 'frutteto', stato: 'attribuito', ettari: 1 },
      { terrenoId: 't-senza', terrenoNome: 'X', famiglia: 'altro', stato: 'coltura_non_riconosciuta', ettari: 1, coltura: 'Olivo' }
    ];
    const built = buildTerreniCampagna({
      terreni,
      impianti: { vigneti: [{ id: 'v1', terrenoId: 't-vig' }], frutteti: [{ id: 'f1', terrenoId: 't-fru' }] },
      raccolte: { seminativo: [], orticole: [], frutteto: [] },
      vendemmie: [],
      entrate: [],
      consegne: [],
      economiciRows,
      // se qualcuno passasse un totale aziendale errato non deve prevalere
      oreSenzaTariffaAziendale: 9999,
      famiglieAttive: famiglieAll,
      hasParco: false,
      startIso: '2025-09-01',
      endIso: '2026-08-31'
    });
    expect(built.totali.oreSenzaTariffa).toBe(320);
    expect(built.notes.some((n) => /320 h senza tariffa escluse/.test(n))).toBe(true);

    const vistaVig = filterByFamigliaTerrenoForView(built.byTerreno, { famiglia: 'vigneto' });
    expect(oreSenzaTariffaForTerreniView(vistaVig)).toBe(90);
    const vistaSem = filterByFamigliaTerrenoForView(built.byTerreno, { famiglia: 'seminativo' });
    expect(oreSenzaTariffaForTerreniView(vistaSem)).toBe(100);
    const vistaTid = filterByFamigliaTerrenoForView(built.byTerreno, { terrenoId: 't-fru' });
    expect(oreSenzaTariffaForTerreniView(vistaTid)).toBe(40);

    const notesFilt = filterNotesForTerreniView(built.notes, { famiglia: 'vigneto' }, { oreSenzaTariffa: 90 });
    expect(notesFilt.some((n) => /90 h senza tariffa escluse/.test(n))).toBe(true);
    expect(notesFilt.some((n) => /320 h/.test(n))).toBe(false);

    const exportData = prepareTerreniExportData({
      hasParco: false,
      kpi: { ...built.totali, oreSenzaTariffa: built.totali.oreSenzaTariffa },
      confronto: {},
      byTerreno: built.byTerreno,
      notes: built.notes
    });
    expect(exportData.kpi.oreSenzaTariffa).toBe(320);
    expect(exportData.perTerreno.find((r) => r.terreno === 'Vig').oreSenzaTariffa).toBe(90);
  });

  it('tariffa mancante → costi partial e margine null', () => {
    const built = buildTerreniCampagna({
      terreni: [
        { terrenoId: 't1', terrenoNome: 'A', famiglia: 'seminativo', stato: 'attribuito', ettari: 2 }
      ],
      impianti: { vigneti: [], frutteti: [] },
      raccolte: {
        seminativo: [{
          id: 'r1', terrenoId: 't1', data: '2026-07-01', quantitaQli: 10, destinazione: 'vendita'
        }],
        orticole: [],
        frutteto: []
      },
      vendemmie: [],
      entrate: [{
        id: 'e1', tipo: 'vendita_prodotto', terrenoId: 't1', data: '2026-07-10', importo: 100
      }],
      consegne: [],
      economiciRows: [
        rowEco({
          terrenoId: 't1',
          famigliaColtura: 'seminativo',
          costoManodopera: 0,
          totale: 0,
          partialTotale: true,
          partialManodopera: true,
          oreSenzaTariffa: 5
        })
      ],
      famiglieAttive: famiglieAll,
      hasParco: false,
      startIso: '2025-09-01',
      endIso: '2026-08-31'
    });
    const row = built.byTerreno[0];
    expect(row.costi.partial).toBe(true);
    expect(row.margine).toBeNull();
    expect(built.totali.margine).toBeNull();
  });

  it('ricavi: solo vendita_prodotto; mappa vigneto/frutteto/terreno; acconti non contano', () => {
    const built = buildTerreniCampagna({
      terreni: [
        { terrenoId: 't-vig', terrenoNome: 'V', famiglia: 'vigneto', stato: 'attribuito', ettari: 1 },
        { terrenoId: 't-fru', terrenoNome: 'F', famiglia: 'frutteto', stato: 'attribuito', ettari: 1 },
        { terrenoId: 't-sem', terrenoNome: 'S', famiglia: 'seminativo', stato: 'attribuito', ettari: 1 }
      ],
      impianti: {
        vigneti: [
          { id: 'v1', terrenoId: 't-vig' },
          { id: 'v2', terrenoId: 't-vig' }
        ],
        frutteti: [{ id: 'f1', terrenoId: 't-fru' }]
      },
      raccolte: { seminativo: [], orticole: [], frutteto: [] },
      vendemmie: [],
      entrate: [
        { id: 'e1', tipo: 'vendita_prodotto', vignetoId: 'v1', data: '2026-01-10', importo: 50 },
        { id: 'e2', tipo: 'vendita_prodotto', vignetoId: 'v2', data: '2026-01-11', importo: 30 },
        { id: 'e3', tipo: 'vendita_prodotto', fruttetoId: 'f1', data: '2026-02-01', importo: 40 },
        { id: 'e4', tipo: 'vendita_prodotto', terrenoId: 't-sem', data: '2026-03-01', importo: 20 },
        { id: 'e5', tipo: 'acconto', terrenoId: 't-sem', data: '2026-03-02', importo: 999 },
        { id: 'e6', tipo: 'vendita_prodotto', data: '2026-03-03', importo: 15 }
      ],
      consegne: [],
      economiciRows: [],
      famiglieAttive: famiglieAll,
      hasParco: false,
      startIso: '2025-09-01',
      endIso: '2026-08-31',
      includeCosti: false
    });
    expect(built.byTerreno.find((r) => r.id === 't-vig').ricaviCerti).toBe(80);
    expect(built.byTerreno.find((r) => r.id === 't-fru').ricaviCerti).toBe(40);
    expect(built.byTerreno.find((r) => r.id === 't-sem').ricaviCerti).toBe(20);
    expect(built.meta.nNonAttribuite).toBe(1);
    expect(built.totali.ricaviCerti).toBe(140);
  });

  it('vendite su terreno senza coltura o non in elenco: nota n/€, non nei totali', () => {
    const built = buildTerreniCampagna({
      terreni: [
        { terrenoId: 't-sem', terrenoNome: 'S', famiglia: 'seminativo', stato: 'attribuito', ettari: 1 },
        {
          terrenoId: 't-senza',
          terrenoNome: 'Olivo',
          famiglia: 'altro',
          stato: 'coltura_non_riconosciuta',
          ettari: 1,
          coltura: 'Olivo'
        }
      ],
      impianti: { vigneti: [], frutteti: [] },
      raccolte: { seminativo: [], orticole: [], frutteto: [] },
      vendemmie: [],
      entrate: [
        { id: 'e-ok', tipo: 'vendita_prodotto', terrenoId: 't-sem', data: '2026-03-01', importo: 100 },
        { id: 'e-senza', tipo: 'vendita_prodotto', terrenoId: 't-senza', data: '2026-03-02', importo: 40 },
        { id: 'e-out', tipo: 'vendita_prodotto', terrenoId: 't-archiviato', data: '2026-03-03', importo: 25 }
      ],
      consegne: [],
      economiciRows: [],
      famiglieAttive: famiglieAll,
      hasParco: false,
      startIso: '2025-09-01',
      endIso: '2026-08-31',
      includeCosti: false
    });
    expect(built.byTerreno.find((r) => r.id === 't-sem').ricaviCerti).toBe(100);
    expect(built.byTerreno.find((r) => r.id === 't-senza').ricaviCerti).toBeNull();
    expect(built.totali.ricaviCerti).toBe(100);
    expect(built.meta.nVenditeFuoriTotali).toBe(2);
    expect(built.meta.importoVenditeFuoriTotali).toBe(65);
    expect(built.notes.some((n) => (
      /Vendite collegate a terreni senza coltura o non in elenco: 2 per € 65, non nei totali/.test(n)
    ))).toBe(true);
  });

  it('campagna: 31/8 dentro, 1/9 nella successiva; due cicli orticoli; ettari 0 → resa null', () => {
    const b = getCampagnaBounds(2026);
    expect(b.start.getMonth()).toBe(8);
    const built = buildTerreniCampagna({
      terreni: [
        { terrenoId: 't-ort', terrenoNome: 'O', famiglia: 'orticole', stato: 'attribuito', ettari: 0 }
      ],
      impianti: { vigneti: [], frutteti: [] },
      raccolte: {
        seminativo: [],
        orticole: [
          { id: 'r1', terrenoId: 't-ort', data: '2026-08-31', quantitaQli: 5, ciclo: 1, destinazione: 'stoccaggio' },
          { id: 'r2', terrenoId: 't-ort', data: '2026-09-01', quantitaQli: 7, ciclo: 2, destinazione: 'stoccaggio' },
          { id: 'r3', terrenoId: 't-ort', data: '2026-07-01', quantitaQli: 3, ciclo: 2, destinazione: 'uso_aziendale' }
        ],
        frutteto: []
      },
      vendemmie: [],
      entrate: [],
      consegne: [],
      economiciRows: [],
      famiglieAttive: famiglieAll,
      hasParco: false,
      startIso: '2025-09-01',
      endIso: '2026-08-31',
      includeCosti: false
    });
    // 31/8 + 1/7 in campagna; 1/9 fuori
    expect(built.byTerreno[0].produzioneQ).toBe(8);
    expect(built.byTerreno[0].resaQHa).toBeNull();
    expect(built.byTerreno[0].raccolte).toHaveLength(2);
    expect(built.meta.nConPiuCicli).toBe(1);
    expect(built.byTerreno[0].senzaVendite).toBe(false);
  });

  it('avvisi senza vendite: commerciale sì; stoccaggio no; vigneto con prod sì; registro illeggibile no', () => {
    const base = {
      impianti: {
        vigneti: [{ id: 'v1', terrenoId: 't-vig' }],
        frutteti: []
      },
      raccolte: {
        seminativo: [{
          id: 'rs', terrenoId: 't-sem', data: '2026-06-01', quantitaQli: 10, destinazione: 'vendita'
        }],
        orticole: [{
          id: 'ro', terrenoId: 't-ort', data: '2026-06-01', quantitaQli: 4, destinazione: 'stoccaggio'
        }],
        frutteto: []
      },
      vendemmie: [{
        id: 'vd', vignetoId: 'v1', data: '2026-09-15', quantitaQli: 12
      }],
      consegne: [],
      economiciRows: [],
      famiglieAttive: famiglieAll,
      hasParco: false,
      startIso: '2025-09-01',
      endIso: '2026-08-31',
      includeCosti: false
    };
    // vendemmia 15/9/2026 è nella campagna 2026/27 — per campagna 2025/26 usiamo data in range
    base.vendemmie = [{ id: 'vd', vignetoId: 'v1', data: '2026-08-20', quantitaQli: 12 }];

    const withReg = buildTerreniCampagna({
      ...base,
      terreni: [
        { terrenoId: 't-sem', terrenoNome: 'S', famiglia: 'seminativo', stato: 'attribuito', ettari: 1 },
        { terrenoId: 't-ort', terrenoNome: 'O', famiglia: 'orticole', stato: 'attribuito', ettari: 1 },
        { terrenoId: 't-vig', terrenoNome: 'V', famiglia: 'vigneto', stato: 'attribuito', ettari: 1 }
      ],
      entrate: [],
      entrateDisponibili: true
    });
    expect(withReg.byTerreno.find((r) => r.id === 't-sem').senzaVendite).toBe(true);
    expect(withReg.byTerreno.find((r) => r.id === 't-ort').senzaVendite).toBe(false);
    expect(withReg.byTerreno.find((r) => r.id === 't-vig').senzaVendite).toBe(true);

    const noReg = buildTerreniCampagna({
      ...base,
      terreni: [
        { terrenoId: 't-sem', terrenoNome: 'S', famiglia: 'seminativo', stato: 'attribuito', ettari: 1 }
      ],
      entrate: [],
      entrateDisponibili: false
    });
    expect(noReg.byTerreno[0].senzaVendite).toBe(false);
  });

  it('Macchine solo con parco; confronti prima campagna precedente null via totali', () => {
    const withParco = buildTerreniCampagna({
      terreni: [{ terrenoId: 't1', terrenoNome: 'A', famiglia: 'vigneto', stato: 'attribuito', ettari: 1 }],
      impianti: { vigneti: [{ id: 'v1', terrenoId: 't1' }], frutteti: [] },
      raccolte: { seminativo: [], orticole: [], frutteto: [] },
      vendemmie: [],
      entrate: [],
      consegne: [],
      economiciRows: [rowEco({ terrenoId: 't1', famigliaColtura: 'vigneto', costoMacchine: 12, costoManodopera: 5 })],
      famiglieAttive: famiglieAll,
      hasParco: true,
      startIso: '2025-09-01',
      endIso: '2026-08-31'
    });
    expect(withParco.byTerreno[0].costi.macchine).toBe(12);

    const noParco = buildTerreniCampagna({
      terreni: [{ terrenoId: 't1', terrenoNome: 'A', famiglia: 'vigneto', stato: 'attribuito', ettari: 1 }],
      impianti: { vigneti: [{ id: 'v1', terrenoId: 't1' }], frutteti: [] },
      raccolte: { seminativo: [], orticole: [], frutteto: [] },
      vendemmie: [],
      entrate: [],
      consegne: [],
      economiciRows: [rowEco({ terrenoId: 't1', famigliaColtura: 'vigneto', costoMacchine: 12, costoManodopera: 5 })],
      famiglieAttive: famiglieAll,
      hasParco: false,
      startIso: '2025-09-01',
      endIso: '2026-08-31'
    });
    expect(noParco.byTerreno[0].costi.macchine).toBeUndefined();
  });

  it('totali vs Sintesi aree sulle stesse date/righe (Σ famiglie = aree)', () => {
    const startIso = '2025-09-01';
    const endIso = '2026-08-31';
    const economiciRows = [
      rowEco({ terrenoId: 't-vig', famigliaColtura: 'vigneto', costoManodopera: 100 }),
      rowEco({ terrenoId: 't-fru', famigliaColtura: 'frutteto', costoManodopera: 80 }),
      rowEco({ terrenoId: 't-sem', famigliaColtura: 'seminativo', costoManodopera: 50 }),
      rowEco({ terrenoId: 't-ort', famigliaColtura: 'orticole', costoManodopera: 40 }),
      rowEco({ terrenoId: 't-altro', famigliaColtura: 'altro', costoManodopera: 25 }),
      rowEco({ terrenoId: null, famigliaColtura: 'vigneto', costoManodopera: 7, nonAttribuito: true })
    ];
    const classificazione = [
      { terrenoId: 't-vig', famiglia: 'vigneto', stato: 'attribuito', terrenoNome: 'V', ettari: 1 },
      { terrenoId: 't-fru', famiglia: 'frutteto', stato: 'attribuito', terrenoNome: 'F', ettari: 1 },
      { terrenoId: 't-sem', famiglia: 'seminativo', stato: 'attribuito', terrenoNome: 'S', ettari: 1 },
      { terrenoId: 't-ort', famiglia: 'orticole', stato: 'attribuito', terrenoNome: 'O', ettari: 1 },
      { terrenoId: 't-altro', famiglia: 'altro', stato: 'coltura_non_riconosciuta', terrenoNome: 'X', ettari: 1, coltura: 'Olivo' }
    ];
    const terreniRep = buildTerreniCampagna({
      terreni: classificazione,
      impianti: {
        vigneti: [{ id: 'v1', terrenoId: 't-vig' }],
        frutteti: [{ id: 'f1', terrenoId: 't-fru' }]
      },
      raccolte: { seminativo: [], orticole: [], frutteto: [] },
      vendemmie: [],
      entrate: [],
      consegne: [],
      economiciRows,
      famiglieAttive: famiglieAll,
      hasParco: false,
      startIso,
      endIso
    });

    const sumFam = (fam) => {
      const rows = filterByFamigliaTerrenoForView(terreniRep.byTerreno, { famiglia: fam });
      return totaliFromTerreniView(rows, { hasParco: false }).costi;
    };

    expect(sumFam('vigneto')).toBe(100);
    expect(sumFam('frutteto')).toBe(80);
    expect(sumFam('seminativo')).toBe(50);
    expect(sumFam('orticole')).toBe(40);
    expect(sumFam(FAMIGLIA_SENZA_COLTURA)).toBe(25);
    expect(terreniRep.meta.costiNonAttribuitiEuro).toBe(7);
    expect(terreniRep.totali.costi).toBe(100 + 80 + 50 + 40 + 25);

    const areeAttive = { frutteto: true, vigneto: true, terreni: true };
    expect(areaIdFromFamiglia('vigneto', areeAttive)).toBe('vigneto');
    expect(areaIdFromFamiglia('seminativo', areeAttive)).toBe('terreni');
    expect(areaIdFromFamiglia('altro', areeAttive)).toBe('altri');

    const sintesi = buildSintesiAnnata({
      entrate: [],
      consegne: [],
      economiciRows,
      classificazioneTerreni: classificazione,
      areeAttive,
      hasParco: false,
      startIso,
      endIso,
      entrateDisponibili: true,
      consegneDisponibili: true,
      economiciDisponibili: true
    });
    // Sulle stesse date: costi area Sintesi (oggetto) vs Σ famiglie Terreni attribuite
    expect(sintesi.aree.vigneto.costi.totale).toBe(107); // include riga non attribuita famiglia vigneto
    expect(sintesi.aree.frutteto.costi.totale).toBe(80);
    expect(sintesi.aree.terreni.costi.totale).toBe(90);
    // Report Terreni: solo terreni in elenco → vigneto 100; non attribuiti fuori + in nota
    expect(sumFam('vigneto')).toBe(100);
    expect(terreniRep.notes.some((n) => /Costi non attribuiti/.test(n))).toBe(true);
    expect(terreniRep.notes.some((n) => n.includes(AVVISO_DIVERSO_SINTESI.slice(0, 40)))).toBe(true);
    // Economici: Σ terreni + non attribuiti = totale aziendale sulle righe iniettate
    expect((terreniRep.totali.costi || 0) + (terreniRep.meta.costiNonAttribuitiEuro || 0)).toBe(302);
  });

  it('colgroup CSS terreni = vigneto e somma 100% (con/senza macchine)', () => {
    const terreniHtml = readFileSync(join(root, 'modules/report/views/report-terreni-standalone.html'), 'utf8');
    const vignetoHtml = readFileSync(join(root, 'modules/report/views/report-standalone.html'), 'utf8');

    function colPercents(html, tableClass) {
      const re = new RegExp(
        `table\\.data\\.${tableClass}\\s+col\\.col-[a-z]+\\s*\\{\\s*width:\\s*(\\d+)%`,
        'g'
      );
      const vals = [];
      let m;
      while ((m = re.exec(html)) !== null) vals.push(Number(m[1]));
      return vals;
    }

    const tMac = colPercents(terreniHtml, 'has-macchine');
    const vMac = colPercents(vignetoHtml, 'has-macchine');
    expect(tMac.length).toBeGreaterThan(0);
    expect(tMac).toEqual(vMac);
    expect(tMac.reduce((a, b) => a + b, 0)).toBe(100);

    const tNo = colPercents(terreniHtml, 'no-macchine');
    const vNo = colPercents(vignetoHtml, 'no-macchine');
    expect(tNo).toEqual(vNo);
    expect(tNo.reduce((a, b) => a + b, 0)).toBe(100);
  });
});

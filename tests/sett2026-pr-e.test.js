/**
 * PR-E dicembre 2026: seme nel Quaderno, ore conto terzi, pieni in Economici, quantità come lo scarico.
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { costruisciQuadernoCompleto } from '../modules/trattamenti/services/quaderno-completo-export.js';
import { aggregaRegistroUnico } from '../modules/trattamenti/services/registro-unico.js';
import { righeExportRegistroUe } from '../modules/trattamenti/services/registro-unico-export.js';
import {
  assembleManodoperaReport,
  prepareManodoperaExportData
} from '../modules/report/services/report-manodopera-aggregate.js';
import {
  isLavoroAziendalePerOreReport,
  isLavoroContoTerziPerOreReport
} from '../modules/report/services/report-labour-ore-periodo.js';
import { calcolaBloccoManodoperaAnnata } from '../core/js/statistiche-manodopera-blocco.js';
import {
  assembleEconomiciReport,
  buildEconomiciLines,
  filterUsciteMagazzinoPerEconomici
} from '../modules/report/services/report-economici-aggregate.js';
import {
  costiPieniAziendaliPerEconomici,
  decisioneSommaPienoEconomici,
  NOTA_CARBURANTE_NON_SOMMATO
} from '../modules/report/services/report-economici-carburante.js';
import { stimaCostoOrario } from '../core/services/stima-costo-orario.js';
import {
  quantitaLetturaComeScarico,
  superficieComeScarico
} from '../shared/js/quantita-come-scarico.js';
import { prodottiSchedaDaMiscelaLavoro } from '../shared/js/registro-trattamenti.js';
import { eLavoroContoTerzi } from '../shared/js/lavoro-conto-terzi.js';

const metaQuaderno = {
  periodo: { inizio: '2026-12-01', fine: '2026-12-31', etichetta: 'Dicembre 2026' },
  dataGenerazione: new Date(2026, 11, 31),
  oggi: new Date(2026, 11, 31)
};

function foglio(q, id) {
  return (q.fogli || []).find((f) => f.id === id);
}

function colonna(f, etichetta) {
  const i = (f.intestazioni || []).indexOf(etichetta);
  if (i < 0) throw new Error('Colonna assente: ' + etichetta);
  return f.righe.map((r) => r[i]);
}

function datiSeme(extra = {}) {
  return {
    azienda: { ragioneSociale: 'Az. Prova' },
    terreni: [
      { id: 't-grano', nome: 'Campo Grande Grano', coltura: 'Grano', superficie: 3.8 },
      { id: 't-pesche', nome: 'Frutteto Ovest Pesche', coltura: 'Pesche', superficie: 1.2 }
    ],
    lavori: [
      {
        id: 'l-semina',
        tipoLavoro: 'Semina',
        terrenoId: 't-grano',
        dataInizio: new Date(2026, 11, 30),
        stato: 'completato',
        superficieTotaleLavorata: 3.8,
        note: 'Semina del grano',
        miscelaPrevista: {
          prodotti: [{ prodottoId: 'p-favino', nome: 'SEME FAVINO', dosePerEttaro: 60, unita: 'kg/ha', quantita: 228 }]
        }
      }
    ],
    attivita: [],
    righeRegistro: [],
    concimazioni: [],
    prodotti: [
      { id: 'p-favino', nome: 'SEME FAVINO', categoria: 'sementi', unitaMisura: 'kg', giacenza: 72 },
      { id: 'p-gasolio', nome: 'Gasolio', categoria: 'carburanti', unitaMisura: 'L', giacenza: 400 },
      { id: 'p-urea', nome: 'UREA 46%', categoria: 'fertilizzanti', tipoConcime: 'minerale', titoloN: 46, unitaMisura: 'kg', giacenza: 200 }
    ],
    movimenti: [
      { id: 'm-favino', prodottoId: 'p-favino', tipo: 'uscita', quantita: 228, data: new Date(2026, 11, 30), lavoroId: 'l-semina' },
      { id: 'm-gasolio', prodottoId: 'p-gasolio', tipo: 'uscita', quantita: 40, data: new Date(2026, 11, 30), origineCarburante: 'pieno' }
    ],
    macchine: [],
    operai: [],
    magazzinoAttivo: true,
    ...extra
  };
}

describe('Punto 1 — Seme nel Quaderno completo', () => {
  it('semina del 30/12/2026: colonna Seme con SEME FAVINO 228 kg (60 kg/ha)', () => {
    const q = costruisciQuadernoCompleto(datiSeme(), metaQuaderno);
    const f = foglio(q, 'eventi');
    expect(f.intestazioni[f.intestazioni.length - 1]).toBe('Seme');
    expect(f.intestazioni).toContain('Note');
    const iSeme = f.intestazioni.indexOf('Seme');
    const iNote = f.intestazioni.indexOf('Note');
    const riga = f.righe.find((r) => String(r[iSeme] || '').includes('SEME FAVINO'));
    expect(riga).toBeTruthy();
    expect(riga[iSeme]).toBe('SEME FAVINO: 228 kg (60 kg/ha)');
    expect(riga[iNote]).toBe('Semina del grano');
  });

  it('Magazzino prodotti mostra giacenza e scarico del seme; carburanti restano fuori', () => {
    const q = costruisciQuadernoCompleto(datiSeme(), metaQuaderno);
    const f = foglio(q, 'stoccaggio');
    const nomi = colonna(f, 'Prodotto');
    expect(nomi).toContain('SEME FAVINO');
    expect(nomi).not.toContain('Gasolio');
    const iFin = f.intestazioni.indexOf('Giacenza finale') >= 0
      ? f.intestazioni.indexOf('Giacenza finale')
      : f.intestazioni.findIndex((h) => /finale/i.test(h));
    const riga = f.righe.find((r) => r[0] === 'SEME FAVINO' || r.includes('SEME FAVINO'));
    expect(riga).toBeTruthy();
    if (iFin >= 0) expect(Number(riga[iFin])).toBe(72);
    const mov = (f.tabelleExtra || [])[0];
    expect(mov.righe.some((r) => r.includes('SEME FAVINO'))).toBe(true);
    expect(mov.righe.some((r) => r.includes('Gasolio'))).toBe(false);
  });

  it('lavoro e movimento dello stesso seme: una sola quantità; due semi nella stessa semina', () => {
    const dati = datiSeme();
    dati.lavori[0].miscelaPrevista.prodotti.push({
      prodottoId: 'p-orzo', nome: 'SEME ORZO', dosePerEttaro: 20, unita: 'kg/ha', quantita: 76
    });
    dati.prodotti.push({ id: 'p-orzo', nome: 'SEME ORZO', categoria: 'sementi', unitaMisura: 'kg', giacenza: 10 });
    dati.movimenti.push({
      id: 'm-orzo', prodottoId: 'p-orzo', tipo: 'uscita', quantita: 76, data: new Date(2026, 11, 30), lavoroId: 'l-semina'
    });
    const q = costruisciQuadernoCompleto(dati, metaQuaderno);
    const testo = colonna(foglio(q, 'eventi'), 'Seme').join(' ');
    expect(testo).toContain('SEME FAVINO: 228 kg (60 kg/ha)');
    expect(testo).toContain('SEME ORZO: 76 kg (20 kg/ha)');
    expect(testo.match(/228/g) || []).toHaveLength(1);
  });

  it('invariati: semina senza seme, diserbo, Difesa, Concimazioni, UE senza seme, colonne precedenti', () => {
    const dati = datiSeme({
      lavori: [
        {
          id: 'l-semina-vuota',
          tipoLavoro: 'Semina',
          terrenoId: 't-grano',
          dataInizio: new Date(2026, 11, 28),
          stato: 'completato',
          note: 'Senza semente in magazzino'
        },
        {
          id: 'l-diserbo',
          tipoLavoro: 'Diserbo',
          terrenoId: 't-grano',
          dataInizio: new Date(2026, 11, 27),
          stato: 'completato',
          note: 'Diserbo'
        },
        {
          id: 'l-erpice',
          tipoLavoro: 'Erpicatura',
          terrenoId: 't-grano',
          dataInizio: new Date(2026, 11, 26),
          stato: 'completato'
        }
      ],
      movimenti: [],
      prodotti: [
        { id: 'p-urea', nome: 'UREA 46%', categoria: 'fertilizzanti', tipoConcime: 'minerale', titoloN: 46, unitaMisura: 'kg', giacenza: 200 }
      ],
      concimazioni: [{
        id: 'c-urea',
        data: '2026-12-28',
        terrenoId: 't-grano',
        coltura: 'Grano',
        superficieHa: 3.8,
        prodotti: [{ prodottoId: 'p-urea', prodotto: 'UREA 46%', quantita: 380, dosaggio: 100 }]
      }],
      righeRegistro: [{
        id: 'lavoro:l-diserbo',
        haRecord: true,
        tipoLavoro: 'Diserbo',
        data: '2026-12-27',
        terrenoId: 't-grano',
        terrenoNome: 'Campo Grande Grano',
        coltura: 'Grano',
        prodotti: [{ prodottoId: 'p-urea', prodotto: 'UREA 46%', quantita: 10, unita: 'kg' }],
        superficieTrattata: 3.8
      }]
    });
    const q = costruisciQuadernoCompleto(dati, metaQuaderno);
    const eventi = foglio(q, 'eventi');
    expect(eventi.intestazioni.slice(0, -1)).toEqual([
      'Data', 'Terreno', 'Foglio', 'Particella', 'Subalterno', 'Codice PCG',
      'Coltura', 'Varietà', 'Tipo di lavoro', 'Operatore', 'Macchina / attrezzo', 'Ore', 'Note'
    ]);
    colonna(eventi, 'Seme').forEach((v) => expect(v === '' || v === '—' || v == null).toBe(true));
    const difesa = foglio(q, 'trattamentiColture');
    if (difesa) {
      const celle = difesa.righe.flat().join(' ');
      expect(celle).not.toMatch(/SEME FAVINO/i);
    }
    const minerale = foglio(q, 'fertilizzazioneMinerale');
    if (minerale) {
      expect(minerale.righe.flat().join(' ')).not.toMatch(/SEME FAVINO/i);
    }
    const ue = righeExportRegistroUe(dati.righeRegistro);
    expect(JSON.stringify(ue)).not.toMatch(/SEME FAVINO/i);
  });
});

describe('Punto 2 — Ore aziendali, conto terzi e totale', () => {
  const linesAz = [
    {
      operaioId: 'giulia', nome: 'Giulia', tipo: 'semplice', isProprietario: false,
      ore: 9.5, tariffa: 12, tariffaMissing: false, costo: 114,
      terrenoId: 't1', terrenoNome: 'Campo Grande', dataIso: '2026-12-29', lavoroId: 'l-az'
    },
    {
      operaioId: 'mario', nome: 'Mario', tipo: 'semplice', isProprietario: false,
      ore: 18.5, tariffa: 12, tariffaMissing: false, costo: 222,
      terrenoId: 't1', terrenoNome: 'Campo Grande', dataIso: '2026-12-28', lavoroId: 'l-az2'
    }
  ];
  const linesCt = [
    {
      operaioId: 'giulia', nome: 'Giulia', tipo: 'semplice',
      ore: 4, costo: null, terrenoId: 't-ct', terrenoNome: 'Campo cliente', dataIso: '2026-12-30', lavoroId: 'l-ct'
    },
    {
      operaioId: 'luca', nome: 'Luca', tipo: 'semplice',
      ore: 3, costo: null, terrenoId: 't-ct', terrenoNome: 'Campo cliente', dataIso: '2026-12-31', lavoroId: 'l-ct2'
    }
  ];

  it('Giulia 9,5 + 4 = 13,5; totale azienda 28 + 4; operaio solo conto terzi; costi invariati', () => {
    const senza = assembleManodoperaReport({ lines: linesAz, linesDaValidare: [] });
    expect(senza.kpi.oreTotali).toBe(28);
    expect(senza.kpi.costoTotale).toBe(336);
    expect(senza.byOperaio.find((r) => r.operaioId === 'giulia').ore).toBe(9.5);

    const con = assembleManodoperaReport({
      lines: linesAz,
      linesContoTerzi: linesCt,
      mostraOreContoTerzi: true,
      linesDaValidare: [{ operaioId: 'giulia', ore: 2, terrenoId: 't1', dataIso: '2026-12-29' }]
    });
    const giulia = con.byOperaio.find((r) => r.operaioId === 'giulia');
    expect(giulia.oreAziendali).toBe(9.5);
    expect(giulia.oreContoTerzi).toBe(4);
    expect(giulia.oreTotali).toBe(13.5);
    expect(giulia.costo).toBe(114);
    const luca = con.byOperaio.find((r) => r.operaioId === 'luca');
    expect(luca.oreAziendali).toBe(0);
    expect(luca.oreContoTerzi).toBe(3);
    expect(luca.oreTotali).toBe(3);
    expect(con.kpi.oreAziendali).toBe(28);
    expect(con.kpi.oreContoTerzi).toBe(7);
    expect(con.kpi.oreTotali).toBe(35);
    expect(con.kpi.costoTotale).toBe(336);
    expect(con.oreDaValidare).toBe(2);

    const exp = prepareManodoperaExportData(con, { periodoLabel: '28/12/2026 – 31/12/2026' });
    expect(exp.mostraOreContoTerzi).toBe(true);
    expect(exp.perOperaio.find((r) => r.nome === 'Giulia').oreTotali).toBe(13.5);
  });

  it('estate: 37,75 aziendali + 12,25 conto terzi = 50; filtri periodo/operaio; conto terzi spento', () => {
    const linesEstate = [{
      operaioId: 'giulia', nome: 'Giulia', ore: 37.75, tariffa: 10, tariffaMissing: false, costo: 377.5,
      terrenoId: 't1', dataIso: '2026-07-15', lavoroId: 'l1'
    }];
    const ctEstate = [{
      operaioId: 'giulia', nome: 'Giulia', ore: 12.25, terrenoId: 't-ct', dataIso: '2026-07-16', lavoroId: 'l2'
    }];
    const r = assembleManodoperaReport({
      lines: linesEstate,
      linesContoTerzi: ctEstate,
      mostraOreContoTerzi: true
    });
    expect(r.byOperaio[0].oreTotali).toBe(50);
    const filtrato = assembleManodoperaReport({
      lines: linesEstate,
      linesContoTerzi: ctEstate,
      mostraOreContoTerzi: true
    }, { operaioId: 'giulia' });
    expect(filtrato.byOperaio).toHaveLength(1);
    const spento = assembleManodoperaReport({
      lines: linesEstate,
      linesContoTerzi: ctEstate,
      mostraOreContoTerzi: false
    });
    expect(spento.byOperaio[0].ore).toBe(37.75);
    expect(spento.byOperaio[0].oreContoTerzi).toBeUndefined();
    expect(spento.kpi.oreTotali).toBe(37.75);
  });

  it('riconosce il conto terzi dal terreno; ore annullate escluse; aziendali restano aziendali', () => {
    const terreni = new Map([
      ['t1', { id: 't1', nome: 'Campo Grande' }],
      ['t-ct', { id: 't-ct', nome: 'Campo cliente', clienteId: 'cli-1' }]
    ]);
    expect(isLavoroAziendalePerOreReport({ id: 'l1', terrenoId: 't1', stato: 'completato' }, terreni)).toBe(true);
    expect(isLavoroContoTerziPerOreReport({ id: 'l2', terrenoId: 't-ct', stato: 'completato' }, terreni)).toBe(true);
    expect(eLavoroContoTerzi({ terrenoId: 't-ct' }, terreni)).toBe(true);
    expect(isLavoroContoTerziPerOreReport({ id: 'l3', terrenoId: 't-ct', stato: 'annullato' }, terreni)).toBe(false);
    expect(isLavoroAziendalePerOreReport({ id: 'l4', terrenoId: 't-ct', stato: 'completato' }, terreni)).toBe(false);
  });

  it('Statistiche: Giulia 9,5 + 4; da validare separate; conto terzi spento come oggi', () => {
    const base = {
      periodo: { isoFrom: '2026-12-28', isoTo: '2026-12-31' },
      oggi: new Date(2026, 11, 31),
      oreRows: [
        { operaioId: 'giulia', lavoroId: 'l-az', oreNette: 9.5, stato: 'validate', data: new Date(2026, 11, 29) },
        { operaioId: 'giulia', lavoroId: 'l-ct', oreNette: 4, stato: 'validate', data: new Date(2026, 11, 30) },
        { operaioId: 'giulia', lavoroId: 'l-az', oreNette: 1, stato: 'da_validare', data: new Date(2026, 11, 31) },
        { operaioId: 'mario', lavoroId: 'l-az2', oreNette: 18.5, stato: 'validate', data: new Date(2026, 11, 28) }
      ],
      lavori: [
        { id: 'l-az', stato: 'completato', terrenoId: 't1' },
        { id: 'l-az2', stato: 'completato', terrenoId: 't1' },
        { id: 'l-ct', stato: 'completato', terrenoId: 't-ct', clienteId: 'cli-1' }
      ],
      terreniById: new Map([['t1', { id: 't1', nome: 'Campo Grande' }]]),
      terreniTuttiById: new Map([
        ['t1', { id: 't1', nome: 'Campo Grande' }],
        ['t-ct', { id: 't-ct', nome: 'Campo cliente', clienteId: 'cli-1' }]
      ]),
      usersById: {
        giulia: { nome: 'Giulia', cognome: '', tipoOperaio: 'semplice', ruoli: ['operaio'] },
        mario: { nome: 'Mario', cognome: '', tipoOperaio: 'semplice', ruoli: ['operaio'] }
      },
      topN: 10
    };
    const spento = calcolaBloccoManodoperaAnnata(base);
    expect(spento.oreValidateAnno).toBe(28);
    expect(spento.topOperai.find((o) => o.operaioId === 'giulia').oreValidate).toBe(9.5);
    expect(spento.mostraOreContoTerzi).toBe(false);

    const acceso = calcolaBloccoManodoperaAnnata({ ...base, mostraOreContoTerzi: true });
    const g = acceso.topOperai.find((o) => o.operaioId === 'giulia');
    expect(g.oreAziendali).toBe(9.5);
    expect(g.oreContoTerzi).toBe(4);
    expect(g.oreTotali).toBe(13.5);
    expect(acceso.oreValidateAnno).toBe(28);
    expect(acceso.oreDaValidare).toBe(1);
  });
});

describe('Punto 3 — Pieni aziendali in Economici', () => {
  it('la stima oraria può includere il gasolio ma restituisce un solo valore', () => {
    const senza = stimaCostoOrario({ prezzo: 45000, anniUso: 10, oreAnno: 400 });
    const con = stimaCostoOrario({ prezzo: 45000, anniUso: 10, oreAnno: 400, litriOra: 8, prezzoLitro: 1.5 });
    expect(senza.ok).toBe(true);
    expect(con.ok).toBe(true);
    expect(con.stima).toBeGreaterThan(senza.stima);
    expect(typeof con.stima).toBe('number');
  });

  const prodottiById = new Map([
    ['p-gasolio', { id: 'p-gasolio', nome: 'Gasolio', categoria: 'carburanti', prezzoUnitario: 1.701 }]
  ]);

  it('pieno dal campo e dalla scheda: una volta sola; mezzo senza costo orario somma 85,05', () => {
    const movimenti = [
      {
        id: 'pieno-campo', tipo: 'uscita', origineCarburante: 'pieno', macchinaId: 'm1',
        prodottoId: 'p-gasolio', quantita: 30, prezzoUnitario: 1.701, data: '2026-12-29', lavoroId: 'l1'
      },
      {
        id: 'pieno-campo', tipo: 'uscita', origineCarburante: 'pieno', macchinaId: 'm1',
        prodottoId: 'p-gasolio', quantita: 30, prezzoUnitario: 1.701, data: '2026-12-29', lavoroId: 'l1'
      },
      {
        id: 'pieno-scheda', tipo: 'uscita', origineCarburante: 'pieno', macchinaId: 'm1',
        prodottoId: 'p-gasolio', quantita: 20, prezzoUnitario: 1.701, data: '2026-12-30'
      }
    ];
    const out = costiPieniAziendaliPerEconomici({
      movimenti,
      prodottiById,
      macchineById: new Map([['m1', { id: 'm1', costoOra: 0 }]]),
      lavoriById: new Map([['l1', { id: 'l1', terrenoId: 't1' }]]),
      terreniById: new Map([['t1', { id: 't1' }]]),
      oreMacchinaNelPeriodo: new Set()
    });
    expect(out.costi).toHaveLength(2);
    const tot = out.costi.reduce((s, c) => s + (Number(c.costoCarburante) || 0), 0);
    expect(Math.round(tot * 100) / 100).toBe(85.05);
    expect(out.costi.find((c) => c.id === 'pieno-campo').terrenoId).toBe('t1');
    expect(out.costi.find((c) => c.id === 'pieno-scheda').nonAttribuito).toBe(true);
  });

  it('costo orario senza carburante somma; con carburante o non indicato con ore: dettaglio e nota', () => {
    expect(decisioneSommaPienoEconomici({
      macchina: { id: 'm1', costoOra: 25, costoOraComprendeCarburante: false },
      dataIso: '2026-12-29',
      oreMacchinaNelPeriodo: new Set(['m1'])
    }).somma).toBe(true);

    const conCarb = costiPieniAziendaliPerEconomici({
      movimenti: [{
        id: 'p1', tipo: 'uscita', origineCarburante: 'pieno', macchinaId: 'm1',
        prodottoId: 'p-gasolio', quantita: 50, prezzoUnitario: 1.701, data: '2026-12-29'
      }],
      prodottiById,
      macchineById: new Map([['m1', { id: 'm1', costoOra: 40, costoOraComprendeCarburante: true }]]),
      terreniById: new Map(),
      oreMacchinaNelPeriodo: new Set(['m1'])
    });
    expect(conCarb.costi).toHaveLength(0);
    expect(conCarb.dettaglioInformativo).toHaveLength(1);
    expect(conCarb.dettaglioInformativo[0].costoCarburante).toBe(0);

    const nonIndicato = costiPieniAziendaliPerEconomici({
      movimenti: [{
        id: 'p2', tipo: 'uscita', origineCarburante: 'pieno', macchinaId: 'm2',
        prodottoId: 'p-gasolio', quantita: 50, prezzoUnitario: 1.701, data: '2026-12-29'
      }],
      prodottiById,
      macchineById: new Map([['m2', { id: 'm2', costoOra: 40 }]]),
      terreniById: new Map(),
      oreMacchinaNelPeriodo: new Set(['m2'])
    });
    expect(nonIndicato.costi).toHaveLength(0);
    expect(nonIndicato.notes).toContain(NOTA_CARBURANTE_NON_SOMMATO);
  });

  it('niente doppio: carico cisterna, quota litri, pieno annullato, conto terzi, prezzo mancante', () => {
    const out = costiPieniAziendaliPerEconomici({
      movimenti: [
        { id: 'carico', tipo: 'entrata', origineCarburante: 'carico_cisterna', prodottoId: 'p-gasolio', quantita: 1000, data: '2026-12-28' },
        { id: 'quota', tipo: 'uscita', prodottoId: 'p-gasolio', quantita: 12, data: '2026-12-29', lavoroId: 'l1' },
        { id: 'ann', tipo: 'uscita', origineCarburante: 'pieno', macchinaId: 'm1', prodottoId: 'p-gasolio', quantita: 10, data: '2026-12-29', stato: 'annullato' },
        { id: 'storno', tipo: 'uscita', origineCarburante: 'pieno', macchinaId: 'm1', prodottoId: 'p-gasolio', quantita: 10, data: '2026-12-29', stornato: true },
        {
          id: 'ct', tipo: 'uscita', origineCarburante: 'pieno', macchinaId: 'm1',
          prodottoId: 'p-gasolio', quantita: 15, data: '2026-12-29', lavoroId: 'l-ct'
        },
        {
          id: 'manca', tipo: 'uscita', origineCarburante: 'pieno', macchinaId: 'm3',
          prodottoId: 'p-ignoto', prodottoNome: 'Gasolio', quantita: 8, data: '2026-12-30'
        }
      ],
      prodottiById,
      macchineById: new Map([['m1', { id: 'm1' }], ['m3', { id: 'm3' }]]),
      lavoriById: new Map([
        ['l1', { id: 'l1', terrenoId: 't1' }],
        ['l-ct', { id: 'l-ct', terrenoId: 't-ct', clienteId: 'cli-1' }]
      ]),
      terreniById: new Map([['t1', { id: 't1' }]]),
      terreniTuttiById: new Map([
        ['t1', { id: 't1' }],
        ['t-ct', { id: 't-ct', clienteId: 'cli-1' }]
      ]),
      oreMacchinaNelPeriodo: new Set()
    });
    expect(out.costi.map((c) => c.id)).toEqual(['manca']);
    expect(out.costi[0].missingCarburante).toBe(true);
    expect(out.costi[0].costoCarburante).toBeNull();
  });

  it('invariati: uscite già in Economici, filtro origineCarburante, costi prodotti', () => {
    const uscite = filterUsciteMagazzinoPerEconomici([
      { id: 'concime', tipo: 'uscita', quantita: 5 },
      { id: 'pieno', tipo: 'uscita', quantita: 10, origineCarburante: 'pieno' }
    ], []);
    expect(uscite.map((m) => m.id)).toEqual(['concime']);

    const pieni = costiPieniAziendaliPerEconomici({
      movimenti: [{
        id: 'pieno', tipo: 'uscita', origineCarburante: 'pieno', macchinaId: 'm1',
        prodottoId: 'p-gasolio', quantita: 50, prezzoUnitario: 1.701, data: '2026-12-29', lavoroId: 'l1'
      }],
      prodottiById,
      macchineById: new Map([['m1', { id: 'm1' }]]),
      lavoriById: new Map([['l1', { id: 'l1', terrenoId: 't1' }]]),
      terreniById: new Map([['t1', { id: 't1', nome: 'Campo', superficie: 3.8 }]]),
      oreMacchinaNelPeriodo: new Set()
    });
    const lines = buildEconomiciLines({
      terreni: [{ id: 't1', nome: 'Campo', superficie: 3.8 }],
      lavoriCosti: [{
        id: 'l1', terrenoId: 't1', dataIso: '2026-12-29',
        costoManodopera: 100, costoMacchine: 50, costoProdotti: 0, costoCarburante: 0
      }],
      attivitaCosti: [],
      prodottiCosti: [
        { id: 'concime', terrenoId: 't1', dataIso: '2026-12-28', costoProdotti: 20, costoCarburante: 0 },
        ...pieni.costi
      ]
    });
    const report = assembleEconomiciReport({
      terreni: [{ id: 't1', nome: 'Campo', superficie: 3.8 }],
      lines
    });
    expect(report.rows[0].costoManodopera).toBe(100);
    expect(report.rows[0].costoMacchine).toBe(50);
    expect(report.rows[0].costoProdotti).toBe(20);
    expect(report.rows[0].costoCarburante).toBe(85.05);
  });

  it('cambio tariffa nello storico: la scelta segue la data del pieno', () => {
    const macchina = {
      id: 'm1',
      costoOra: 40,
      costoOraComprendeCarburante: false,
      storicoCostoOra: [
        { costoOra: 35, validoDal: null, costoOraComprendeCarburante: true },
        { costoOra: 40, validoDal: '2026-12-15', costoOraComprendeCarburante: false }
      ]
    };
    expect(decisioneSommaPienoEconomici({
      macchina, dataIso: '2026-12-10', oreMacchinaNelPeriodo: new Set(['m1'])
    }).somma).toBe(false);
    expect(decisioneSommaPienoEconomici({
      macchina, dataIso: '2026-12-20', oreMacchinaNelPeriodo: new Set(['m1'])
    }).somma).toBe(true);
  });
});

describe('Punto 4 — Quantità come lo scarico', () => {
  it('Frutteto Ovest Pesche: 5 kg/ha su 1,20 ha → 6 kg; Campo Grande urea → 380 kg; favino 228 kg', () => {
    const pesche = { id: 't-pesche', superficie: 1.2 };
    const lavoroPesche = { superficieTotaleLavorata: 1.197, terrenoId: 't-pesche' };
    expect(superficieComeScarico(lavoroPesche, pesche)).toBe(1.2);
    expect(quantitaLetturaComeScarico(
      { prodotto: 'POLTIGLIA BORDOLESE', dosaggio: 5, unita: 'kg/ha', quantita: 5.985 },
      { lavoro: lavoroPesche, terreno: pesche }
    )).toBe(6);

    const grano = { id: 't-grano', superficie: 3.8 };
    const lavoroUrea = { superficieTotaleLavorata: 3.80099, terrenoId: 't-grano' };
    expect(superficieComeScarico(lavoroUrea, grano)).toBe(3.8);
    expect(quantitaLetturaComeScarico(
      { prodotto: 'UREA 46%', dosaggio: 100, unita: 'kg/ha', quantita: 380.099 },
      { lavoro: lavoroUrea, terreno: grano }
    )).toBe(380);

    expect(quantitaLetturaComeScarico(
      { prodotto: 'SEME FAVINO', dosePerEttaro: 60, unita: 'kg/ha', quantita: 228 },
      { lavoro: { superficieTotaleLavorata: 3.8 }, terreno: grano }
    )).toBe(228);
  });

  it('lavoro già salvato con 5,985 kg e scarico 6 kg: lettura 6 kg', () => {
    const q = quantitaLetturaComeScarico(
      { prodottoId: 'p-polt', prodotto: 'POLTIGLIA BORDOLESE', dosaggio: 5, unita: 'kg/ha', quantita: 5.985 },
      {
        lavoro: { id: 'l1', superficieTotaleLavorata: 1.197 },
        terreno: { superficie: 1.2 },
        movimenti: [{ prodottoId: 'p-polt', tipo: 'uscita', quantita: 6 }]
      }
    );
    expect(q).toBe(6);
  });

  it('scheda, registro e export UE usano 6 kg; seme e concime allineati', () => {
    const lavoro = {
      id: 'l-pesche',
      terrenoId: 't-pesche',
      superficieTotaleLavorata: 1.197,
      miscelaPrevista: {
        prodotti: [{ prodottoId: 'p-polt', nome: 'POLTIGLIA BORDOLESE', dosePerEttaro: 5, unita: 'kg/ha', quantita: 5.985 }]
      }
    };
    const scheda = prodottiSchedaDaMiscelaLavoro(lavoro, null, 1.197, [], { terreno: { superficie: 1.2 } });
    expect(scheda.prodotti[0].quantita).toBe(6);

    const righe = aggregaRegistroUnico({
      lavori: [{
        id: 'l-pesche',
        tipoLavoro: 'Trattamento',
        terrenoId: 't-pesche',
        dataInizio: '2026-12-29',
        stato: 'completato',
        superficieTotaleLavorata: 1.197,
        miscelaPrevista: lavoro.miscelaPrevista
      }],
      terreni: [{ id: 't-pesche', nome: 'Frutteto Ovest Pesche', superficie: 1.2, coltura: 'Pesche' }],
      recordFrutteto: [{
        trattamento: {
          id: 'tr1',
          lavoroId: 'l-pesche',
          terrenoId: 't-pesche',
          data: '2026-12-29',
          superficieTrattata: 1.197,
          prodotti: [{ prodottoId: 'p-polt', prodotto: 'POLTIGLIA BORDOLESE', dosaggio: 5, unita: 'kg/ha', quantita: 5.985 }]
        }
      }],
      categoriaPerNomeTipo: { trattamento: 'trattamenti' }
    });
    const riga = righe.find((r) => r.lavoroId === 'l-pesche' || (r.prodotti && r.prodotti[0] && r.prodotti[0].prodotto === 'POLTIGLIA BORDOLESE'));
    expect(riga).toBeTruthy();
    expect(riga.prodotti[0].quantita).toBe(6);
    const ue = righeExportRegistroUe([{ ...riga, haRecord: true }]);
    expect(ue[0].quantitaTotale).toBe(6);
  });

  it('invariati: scarto oltre 1%, parziale, ripresa, quantità a mano, dose non per ettaro, storno', () => {
    expect(superficieComeScarico(
      { superficieTotaleLavorata: 3.5 },
      { superficie: 3.8 }
    )).toBe(3.5);

    expect(superficieComeScarico(
      { completamentoParziale: true, superficieTotaleLavorata: 1.5 },
      { superficie: 3.8 }
    )).toBe(1.5);

    expect(superficieComeScarico(
      { ripresaDaLavoroId: 'padre', superficieRipresaHa: 0.8, superficieTotaleLavorata: 0.8 },
      { superficie: 3.8 }
    )).toBe(0.8);

    expect(quantitaLetturaComeScarico(
      { prodotto: 'POLTIGLIA BORDOLESE', dosaggio: 5, unita: 'kg/ha', quantita: 7 },
      { lavoro: { superficieTotaleLavorata: 1.197 }, terreno: { superficie: 1.2 } }
    )).toBe(7);

    expect(quantitaLetturaComeScarico(
      { prodotto: 'Rame', dosaggio: 200, unita: 'g/hl', quantita: 1.2 },
      { lavoro: { superficieTotaleLavorata: 1.197 }, terreno: { superficie: 1.2 } }
    )).toBe(1.2);

    expect(quantitaLetturaComeScarico(
      { prodottoId: 'p-polt', prodotto: 'POLTIGLIA BORDOLESE', dosaggio: 5, unita: 'kg/ha', quantita: 6 },
      {
        movimenti: [
          { prodottoId: 'p-polt', tipo: 'uscita', quantita: 6 },
          { prodottoId: 'p-polt', tipo: 'storno', quantita: 6 }
        ]
      }
    )).toBe(0);
  });
});

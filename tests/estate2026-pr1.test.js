/**
 * PR 1 estate 2026: dati, Magazzino, conto terzi, Registro e Quaderno.
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  tipoLavoroConMiscela,
  tipoLavoroConSeme,
  tipoLavoroETrattamento,
  tipoLavoroMostraProdotti
} from '../shared/js/registro-trattamenti-lavoro.js';
import {
  isMovimentoCarburante,
  indiceMovimentiUscitaPerLavoro,
  prodottiRigaRegistro,
  superficieRigaRegistro,
  isLavoroEseguitoPerRegistro,
  lavoroAmmessoInVistaEseguita
} from '../shared/js/riga-registro-da-lavoro.js';
import {
  clienteIdEffettivo,
  clienteIdPerSalvataggioLavoro,
  eLavoroContoTerzi
} from '../shared/js/lavoro-conto-terzi.js';
import { areaCostoSintesi } from '../shared/js/costi-coltura-senza-impianto.js';
import { areaIdFromFamiglia, buildSintesiAnnata } from '../modules/report/services/report-sintesi-aggregate.js';
import { buildVignetoAnnata } from '../modules/report/services/report-vigneto-aggregate.js';
import { assembleFruttetoReport } from '../modules/report/services/report-frutteto-aggregate.js';
import { enrichLavoroCt } from '../modules/report/services/report-conto-terzi-aggregate.js';
import { aggregaRegistroUnico, filtraRegistroUnico } from '../modules/trattamenti/services/registro-unico.js';
import { concimazioniDaFonti } from '../modules/trattamenti/services/quaderno-completo-lettura.js';
import { costruisciQuadernoCompleto } from '../modules/trattamenti/services/quaderno-completo-export.js';
import { righeExportRegistroUe } from '../modules/trattamenti/services/registro-unico-export.js';
import {
  aggregaOreValidatePerLavoroId,
  oreQuadernoPerLavoro
} from '../shared/js/ore-quaderno.js';
import { isLavoroAziendalePerOreReport } from '../modules/report/services/report-labour-ore-periodo.js';
import { calcolaBloccoContoTerziAnnata } from '../core/js/statistiche-conto-terzi-blocco.js';

describe('punto 1 — concime meccanico e seme facoltativo', () => {
  it('concimazione meccanica resta un lavoro con prodotti', () => {
    expect(tipoLavoroConMiscela('Concimazione meccanica a pieno campo')).toBe(true);
    expect(tipoLavoroConMiscela('Concimazione meccanica sulla fila')).toBe(true);
    expect(tipoLavoroConMiscela('Concimazione manuale')).toBe(true);
  });

  it('semina meccanica: seme facoltativo, non trattamento; diserbo e sfalcio restano senza prodotti', () => {
    expect(tipoLavoroConSeme('Semina Meccanica')).toBe(true);
    expect(tipoLavoroMostraProdotti('Semina Meccanica')).toBe(true);
    expect(tipoLavoroETrattamento('Semina Meccanica')).toBe(false);
    expect(tipoLavoroConMiscela('Diserbo Meccanico')).toBe(false);
    expect(tipoLavoroMostraProdotti('Pirodiserbo')).toBe(false);
    expect(tipoLavoroMostraProdotti('Sfalcio')).toBe(false);
    expect(tipoLavoroMostraProdotti('Sarchiatura')).toBe(false);
    expect(tipoLavoroMostraProdotti('Fresatura')).toBe(false);
    expect(tipoLavoroMostraProdotti('Trinciatura meccanica')).toBe(false);
    expect(tipoLavoroETrattamento('Anticrittogamico Meccanico')).toBe(true);
    expect(tipoLavoroConSeme('Lavorazione su seminativo')).toBe(false);
  });
});

describe('punti 2 e 6 — carburante fuori da registro e scarichi prodotto', () => {
  const pieno = {
    id: 'fuel1',
    lavoroId: 'lav1',
    tipo: 'uscita',
    origineCarburante: 'pieno',
    prodottoId: 'gas',
    prodotto: 'GASOLIO AGRICOLO',
    quantita: 12
  };
  const urea = {
    id: 'urea1',
    lavoroId: 'lav1',
    tipo: 'uscita',
    prodottoId: 'urea',
    prodotto: 'UREA 46%',
    quantita: 20
  };

  it('riconosce pieno, carico cisterna e categoria carburante', () => {
    expect(isMovimentoCarburante(pieno)).toBe(true);
    expect(isMovimentoCarburante({ origineCarburante: 'carico_cisterna' })).toBe(true);
    expect(isMovimentoCarburante({ prodottoId: 'gas' }, { gas: { categoria: 'carburante' } })).toBe(true);
    expect(isMovimentoCarburante(urea)).toBe(false);
  });

  it('concimazione senza miscela con pieno non prende il gasolio', () => {
    const idx = indiceMovimentiUscitaPerLavoro([pieno, urea]);
    expect(idx.get('lav1')).toEqual([urea]);
    const prodotti = prodottiRigaRegistro(null, { id: 'lav1', lavoroId: 'lav1' }, 2, idx, [pieno]);
    expect(prodotti.some((p) => String(p.prodotto || '').includes('GASOLIO'))).toBe(false);
  });

  it('scarico di concime resta visibile', () => {
    const idx = indiceMovimentiUscitaPerLavoro([urea]);
    const prodotti = prodottiRigaRegistro(null, { id: 'lav1' }, 2, idx);
    expect(prodotti[0].prodotto).toBe('UREA 46%');
  });
});

describe('punto 3 — clienteId dal terreno', () => {
  const terrenoCliente = { id: 'tc', clienteId: 'cli-1', nome: 'Campo cliente' };
  const terrenoAzienda = { id: 'ta', nome: 'Campo azienda' };

  it('nuovo lavoro su terreno cliente prende il cliente; terreno aziendale lo toglie', () => {
    expect(clienteIdPerSalvataggioLavoro({ terreno: terrenoCliente })).toBe('cli-1');
    expect(clienteIdPerSalvataggioLavoro({
      terreno: terrenoAzienda,
      lavoroOriginale: { clienteId: 'cli-1' }
    })).toBe(null);
  });

  it('lavoro storico senza clienteId si legge dal terreno', () => {
    const lavoro = { id: 'l1', terrenoId: 'tc' };
    expect(clienteIdEffettivo(lavoro, [terrenoCliente])).toBe('cli-1');
    expect(eLavoroContoTerzi(lavoro, [terrenoCliente])).toBe(true);
    const enriched = enrichLavoroCt(lavoro, {
      terrenoById: new Map([['tc', terrenoCliente]]),
      clientiById: new Map([['cli-1', { ragioneSociale: 'Rossi' }]])
    });
    expect(enriched.clienteId).toBe('cli-1');
  });

  it('lavoro aziendale resta aziendale; CT con preventivo non si duplica', () => {
    expect(clienteIdEffettivo({ terrenoId: 'ta', clienteId: null }, [terrenoAzienda])).toBe(null);
    expect(isLavoroAziendalePerOreReport(
      { terrenoId: 'ta', stato: 'completato' },
      new Map([['ta', terrenoAzienda]])
    )).toBe(true);
    const blocco = calcolaBloccoContoTerziAnnata({
      anno: 2026,
      lavori: [{ id: 'l2', terrenoId: 'tc', stato: 'completato', dataInizio: new Date(2026, 3, 1) }],
      terreniById: new Map([['tc', terrenoCliente]]),
      clientiById: new Map([['cli-1', { ragioneSociale: 'Rossi' }]])
    });
    expect(blocco.nLavori).toBe(1);
  });
});

describe('punto 3b — costi vite/frutta senza impianto', () => {
  it('sintesi sposta i costi senza impianto fuori da Altri, totale invariato', () => {
    const rows = [
      {
        terrenoId: 'tv',
        terrenoNome: 'Vigna Est Trebbiano',
        statoAnagrafica: 'senza_anagrafica',
        famigliaColtura: 'vigneto',
        costoManodopera: 0,
        costoMacchine: 0,
        costoProdotti: 124.7,
        costoCarburante: 0
      },
      {
        terrenoId: 'tf',
        terrenoNome: 'Frutteto Ovest Pesche',
        statoAnagrafica: 'senza_anagrafica',
        famigliaColtura: 'frutteto',
        costoManodopera: 0,
        costoMacchine: 0,
        costoProdotti: 2.88,
        costoCarburante: 0
      },
      {
        terrenoId: 'ts',
        statoAnagrafica: 'senza_anagrafica',
        famigliaColtura: 'seminativo',
        costoManodopera: 10,
        costoMacchine: 0,
        costoProdotti: 0,
        costoCarburante: 0
      }
    ];
    const built = buildSintesiAnnata({
      economiciRows: rows,
      areeAttive: { vigneto: true, frutteto: true, terreni: true },
      hasParco: true,
      startIso: '2026-01-01',
      endIso: '2026-12-31',
      entrate: [],
      consegne: []
    });
    expect(built.aree.vigneto.costi.totale).toBe(124.7);
    expect(built.aree.frutteto.costi.totale).toBe(2.88);
    expect(built.aree.altri.costi.totale).toBe(10);
    expect(built.totali.costi).toBe(137.58);
    expect(areaCostoSintesi(rows[0], { vigneto: true }, areaIdFromFamiglia)).toBe('vigneto');
  });

  it('report vigneto mostra il terreno senza impianto; terreno con impianto resta invariato', () => {
    const built = buildVignetoAnnata({
      vigneti: [{ id: 'v1', terrenoId: 't-imp', varieta: 'Sangiovese', superficieEttari: 2 }],
      terreni: [
        { id: 't-imp', nome: 'Vigna impianto', coltura: 'Sangiovese', famigliaColtura: 'vigneto' },
        { id: 't-solo', nome: 'Vigna Est Trebbiano', coltura: 'Trebbiano', famigliaColtura: 'vigneto' }
      ],
      economiciRows: [
        {
          terrenoId: 't-imp',
          statoAnagrafica: 'attribuito',
          famigliaColtura: 'vigneto',
          costoProdotti: 10,
          costoManodopera: 0,
          costoMacchine: 0,
          costoCarburante: 0
        },
        {
          terrenoId: 't-solo',
          statoAnagrafica: 'senza_anagrafica',
          famigliaColtura: 'vigneto',
          costoProdotti: 124.7,
          costoManodopera: 0,
          costoMacchine: 0,
          costoCarburante: 0
        }
      ],
      startIso: '2026-01-01',
      endIso: '2026-12-31',
      vendemmie: [],
      entrate: [],
      consegne: []
    });
    const solo = built.byVigneto.find((r) => r.terrenoId === 't-solo');
    const imp = built.byVigneto.find((r) => r.id === 'v1');
    expect(solo.label).toBe('Vigna Est Trebbiano');
    expect(solo.costi.totale).toBe(124.7);
    expect(imp.costi.totale).toBe(10);
    expect(built.totali.costi).toBe(134.7);
  });

  it('report frutteto attribuisce il terreno senza impianto una sola volta', () => {
    const report = assembleFruttetoReport({
      frutteti: [],
      raccolte: [],
      speseByFruttetoId: new Map(),
      economiciRows: [{
        terrenoId: 'tf',
        terrenoNome: 'Frutteto Ovest Pesche',
        famigliaColtura: 'frutteto',
        coltura: 'Pesche',
        costoProdotti: 2.88,
        costoManodopera: 0,
        costoMacchine: 0,
        costoCarburante: 0
      }],
      terreni: [{ id: 'tf', nome: 'Frutteto Ovest Pesche', coltura: 'Pesche', famigliaColtura: 'frutteto' }],
      startIso: '2026-01-01',
      endIso: '2026-12-31'
    });
    expect(report.byFrutteto).toHaveLength(1);
    expect(report.byFrutteto[0].fruttetoNome).toBe('Frutteto Ovest Pesche');
    expect(report.byFrutteto[0].costi).toBe(2.88);
  });
});

describe('punti 4 e 5 — annullati e padri a 0 ha', () => {
  it('lavoro annullato escluso anche con scheda; completato resta visibile', () => {
    expect(lavoroAmmessoInVistaEseguita({ stato: 'annullato' }, true)).toBe(false);
    expect(lavoroAmmessoInVistaEseguita({ stato: 'completato' }, true)).toBe(true);
    expect(lavoroAmmessoInVistaEseguita({ stato: 'assegnato' }, true)).toBe(true);
  });

  it('padre chiuso a 0 ha escluso; padre con 1,9 ha o scarico prodotto resta', () => {
    expect(isLavoroEseguitoPerRegistro({
      stato: 'completato',
      completatoTramiteRipresaId: 'rip1',
      superficieEseguitaPrimaRipresa: 0
    })).toBe(false);
    expect(isLavoroEseguitoPerRegistro({
      stato: 'completato',
      completatoTramiteRipresaId: 'rip1',
      superficieEseguitaPrimaRipresa: 0
    }, { movimenti: [{ origineCarburante: 'pieno', prodottoId: 'gas' }] })).toBe(false);
    expect(isLavoroEseguitoPerRegistro({
      stato: 'completato',
      completatoTramiteRipresaId: 'rip1',
      superficieEseguitaPrimaRipresa: 1.9
    })).toBe(true);
    expect(isLavoroEseguitoPerRegistro({
      stato: 'completato',
      completatoTramiteRipresaId: 'rip1',
      superficieEseguitaPrimaRipresa: 0,
      magazzinoMovimentoIds: ['mov-urea']
    })).toBe(true);
    expect(isLavoroEseguitoPerRegistro({ stato: 'completato' })).toBe(true);
  });
});

describe('punto 7 — conto terzi fuori dal Quaderno aziendale', () => {
  it('lavoro senza clienteId su terreno cliente escluso; lavoro aziendale resta', () => {
    const conc = concimazioniDaFonti({
      categoriaPerNomeTipo: { concimazione: 'concimazione' },
      terreni: [
        { id: 'ta', nome: 'Nord', coltura: 'Grano' },
        { id: 'tc', nome: 'Cliente', coltura: 'Grano', clienteId: 'cli-1' }
      ],
      lavori: [
        { id: 'la', tipoLavoro: 'Concimazione', terrenoId: 'ta', dataInizio: '2026-04-01', stato: 'completato' },
        { id: 'lc', tipoLavoro: 'Concimazione', terrenoId: 'tc', dataInizio: '2026-04-02', stato: 'completato' }
      ]
    });
    expect(conc.map((c) => c.terrenoId)).toEqual(['ta']);
    const registro = aggregaRegistroUnico({
      categoriaPerNomeTipo: { trattamento: 'trattamenti' },
      terreni: [
        { id: 'ta', nome: 'Nord' },
        { id: 'tc', nome: 'Cliente', clienteId: 'cli-1' }
      ],
      lavori: [
        { id: 't1', tipoLavoro: 'Trattamento', terrenoId: 'ta', dataInizio: '2026-05-01', stato: 'completato' },
        { id: 't2', tipoLavoro: 'Trattamento', terrenoId: 'tc', dataInizio: '2026-05-02', stato: 'completato' }
      ]
    });
    expect(registro.map((r) => r.lavoroId)).toEqual(['t1']);
  });
});

describe('punto 10 — concimazioni nel registro unico', () => {
  it('filtro Tutti / Trattamenti / Concimazioni; export UE solo fitofarmaci', () => {
    const righe = aggregaRegistroUnico({
      categoriaPerNomeTipo: { trattamento: 'trattamenti', concimazione: 'concimazione' },
      terreni: [{ id: 't1', nome: 'Nord' }],
      lavori: [
        { id: 'lt', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-05-01', stato: 'completato' },
        { id: 'lc', tipoLavoro: 'Concimazione', terrenoId: 't1', dataInizio: '2026-05-02', stato: 'completato' }
      ]
    });
    expect(righe).toHaveLength(2);
    expect(filtraRegistroUnico(righe, { tipoRiga: 'trattamenti' })).toHaveLength(1);
    expect(filtraRegistroUnico(righe, { tipoRiga: 'concimazioni' })).toHaveLength(1);
    expect(filtraRegistroUnico(righe, {}).length).toBe(2);
    const ue = righeExportRegistroUe(righe.map((r) => ({ ...r, haRecord: true, prodotti: [{ prodotto: 'X' }] })));
    expect(ue.every((r) => !String(r.tipoLavoro || '').toLowerCase().includes('concim'))).toBe(true);
  });
});

describe('punto 16 — ore validate e superficie padre', () => {
  it('somma le ore validate e non usa quelle da validare', () => {
    const map = aggregaOreValidatePerLavoroId([
      { id: 'o1', lavoroId: 'l1', stato: 'validate', oreNette: 4 },
      { id: 'o2', lavoroId: 'l1', stato: 'validate', oreNette: 2.5 },
      { id: 'o3', lavoroId: 'l1', stato: 'da_validare', oreNette: 9 }
    ]);
    expect(oreQuadernoPerLavoro({ id: 'l1', oreTotali: 20 }, map)).toBe(6.5);
    expect(oreQuadernoPerLavoro({ id: 'l2', oreTotali: 3 }, map)).toBe(3);
    const soloDaValidare = aggregaOreValidatePerLavoroId([
      { id: 'o4', lavoroId: 'l3', stato: 'da_validare', oreNette: 5 }
    ]);
    expect(oreQuadernoPerLavoro({ id: 'l3', oreTotali: 5 }, soloDaValidare)).toBe(null);
  });

  it('padre con 1,9 ha esporta 1,9; lavoro normale tiene la scheda', () => {
    expect(superficieRigaRegistro(
      { superficieTrattata: 3.8 },
      { completatoTramiteRipresaId: 'rip1', superficieEseguitaPrimaRipresa: 1.9 }
    )).toBe(1.9);
    expect(superficieRigaRegistro({ superficieTrattata: 2.2 }, { stato: 'completato' })).toBe(2.2);
  });

  it('quaderno usa le ore validate passate in lettura', () => {
    const q = costruisciQuadernoCompleto({
      lavori: [{
        id: 'l1',
        stato: 'completato',
        tipoLavoro: 'Erpicatura',
        terrenoId: 't1',
        dataInizio: '2026-04-10',
        oreTotali: 99
      }],
      terreni: [{ id: 't1', nome: 'Nord', coltura: 'Grano' }],
      oreValidatePerLavoroId: aggregaOreValidatePerLavoroId([
        { id: 'o1', lavoroId: 'l1', stato: 'validate', oreNette: 4 }
      ]),
      categoriaPerNomeTipo: { erpicatura: null }
    }, { periodo: { inizio: '2026-01-01', fine: '2026-12-31' } });
    const foglio = (q.fogli || []).find((f) => f.titolo === 'Lavorazioni di campo' || f.nome === 'Lavorazioni di campo');
    const testo = JSON.stringify(foglio || q);
    expect(testo).toContain('4');
    expect(testo).not.toContain('99');
  });
});

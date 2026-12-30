/**
 * Regressioni PR 1: concimazioni nel Registro unico, export UE, Quaderno e Hub.
 * @vitest-environment jsdom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { aggregaRegistroUnico, filtraRegistroUnico } from '../modules/trattamenti/services/registro-unico.js';
import {
  eRigaConcimazioneExport,
  preparaDocumentoExport,
  righeExportBase,
  righeExportRegistroUe
} from '../modules/trattamenti/services/registro-unico-export.js';
import { costruisciQuadernoCompleto } from '../modules/trattamenti/services/quaderno-completo-export.js';
import { concimazioniDaFonti } from '../modules/trattamenti/services/quaderno-completo-lettura.js';
import { righeRegistroDaListaColtura } from '../modules/trattamenti/js/registro-export-file.js';
import { righeExportRegistro } from '../shared/js/registro-trattamenti.js';
import {
  esitoHubTrattamenti,
  esitoHubTrattamentiAsync,
  TESTO_HUB_TRATTAMENTI_RISERVATO
} from '../shared/js/modulo-trattamenti-gate.js';
import {
  htmlDettaglioRiga,
  htmlRiga,
  impostaVistaSoloConcimazioni,
  righeDisponibiliHub
} from '../modules/trattamenti/js/hub-trattamenti-page.js';

const now = new Date('2026-06-15T12:00:00Z');
const acceso = { gatingAttivo: true };
const FILTRI_TIPO = ['', 'trattamenti', 'concimazioni'];
const META_QUADERNO = {
  periodo: { inizio: '2026-01-01', fine: '2026-12-31', etichetta: 'Anno 2026' },
  dataGenerazione: new Date(2026, 5, 15),
  oggi: new Date(2026, 5, 15)
};

const CATEGORIE = {
  trattamento: 'trattamenti',
  'concimazione meccanica a pieno campo': 'concimazione',
  fertirrigazione: 'concimazione'
};

function fontiQuattroColture() {
  return {
    categoriaPerNomeTipo: CATEGORIE,
    terreni: [
      { id: 'tv', nome: 'Vigna', coltura: 'Sangiovese', superficie: 2 },
      { id: 'tf', nome: 'Frutteto', coltura: 'Melo', superficie: 1.5 },
      { id: 'ts', nome: 'Campo', coltura: 'Grano', superficie: 3 },
      { id: 'to', nome: 'Orto', coltura: 'Pomodoro', superficie: 0.8 }
    ],
    campagneSeminativo: [{ id: 'cs', colturaNome: 'Grano' }],
    campagneOrticole: [{ id: 'co', colturaNome: 'Pomodoro' }],
    lavori: [
      { id: 'lv-t', tipoLavoro: 'Trattamento', terrenoId: 'tv', dataInizio: '2026-05-02', stato: 'completato' },
      { id: 'lv-c', tipoLavoro: 'Concimazione meccanica a pieno campo', terrenoId: 'tv', dataInizio: '2026-04-01', stato: 'completato' },
      { id: 'lv-f', tipoLavoro: 'Fertirrigazione', terrenoId: 'tv', dataInizio: '2026-04-10', stato: 'completato' },
      { id: 'lv-m', tipoLavoro: 'Trattamento', terrenoId: 'tv', dataInizio: '2026-05-20', stato: 'completato' },
      { id: 'lf-t', tipoLavoro: 'Trattamento', terrenoId: 'tf', dataInizio: '2026-05-03', stato: 'completato' },
      { id: 'lf-c', tipoLavoro: 'Concimazione meccanica a pieno campo', terrenoId: 'tf', dataInizio: '2026-04-02', stato: 'completato' },
      { id: 'lf-f', tipoLavoro: 'Fertirrigazione', terrenoId: 'tf', dataInizio: '2026-04-11', stato: 'completato' },
      { id: 'ls-t', tipoLavoro: 'Trattamento', terrenoId: 'ts', dataInizio: '2026-05-04', stato: 'completato' },
      { id: 'ls-c', tipoLavoro: 'Concimazione meccanica a pieno campo', terrenoId: 'ts', dataInizio: '2026-04-03', stato: 'completato' },
      { id: 'ls-f', tipoLavoro: 'Fertirrigazione', terrenoId: 'ts', dataInizio: '2026-04-12', stato: 'completato' },
      { id: 'lo-t', tipoLavoro: 'Trattamento', terrenoId: 'to', dataInizio: '2026-05-05', stato: 'completato' },
      { id: 'lo-c', tipoLavoro: 'Concimazione meccanica a pieno campo', terrenoId: 'to', dataInizio: '2026-04-04', stato: 'completato' },
      { id: 'lo-f', tipoLavoro: 'Fertirrigazione', terrenoId: 'to', dataInizio: '2026-04-13', stato: 'completato' }
    ],
    recordVigneto: [
      {
        impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 'tv' },
        trattamento: {
          id: 'rv-t', lavoroId: 'lv-t', data: '2026-05-02', tipoTrattamento: 'antifungino',
          prodotti: [{ prodotto: 'RAME-VITE', quantita: 2, unita: 'kg' }]
        }
      },
      {
        impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 'tv' },
        trattamento: {
          id: 'rv-c', lavoroId: 'lv-c', data: '2026-04-01', tipoTrattamento: 'fertilizzante',
          prodotti: [{ prodotto: 'CONCIME-VITE', quantita: 80, unita: 'kg' }]
        }
      },
      {
        impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 'tv' },
        trattamento: {
          id: 'rv-f', lavoroId: 'lv-f', data: '2026-04-10',
          prodotti: [{ prodotto: 'FERTIRR-VITE', quantita: 10, unita: 'kg' }]
        }
      },
      {
        impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 'tv' },
        trattamento: {
          id: 'rv-m', lavoroId: 'lv-m', data: '2026-05-20', tipoTrattamento: 'antifungino',
          prodotti: [
            { prodottoId: 'p-rame', prodotto: 'RAME-MISTO', quantita: 2, unita: 'kg' },
            { prodottoId: 'p-urea', prodotto: 'UREA-MISTO', quantita: 5, unita: 'kg' }
          ]
        }
      }
    ],
    recordFrutteto: [
      {
        impianto: { id: 'f1', specie: 'Melo', varieta: 'Golden', terrenoId: 'tf' },
        trattamento: {
          id: 'rf-t', lavoroId: 'lf-t', data: '2026-05-03',
          prodotti: [{ prodotto: 'ZOLFO-MELO', quantita: 3, unita: 'kg' }]
        }
      },
      {
        impianto: { id: 'f1', specie: 'Melo', varieta: 'Golden', terrenoId: 'tf' },
        trattamento: {
          id: 'rf-c', lavoroId: 'lf-c', data: '2026-04-02',
          prodotti: [{ prodotto: 'CONCIME-MELO', quantita: 40, unita: 'kg' }]
        }
      },
      {
        impianto: { id: 'f1', specie: 'Melo', varieta: 'Golden', terrenoId: 'tf' },
        trattamento: {
          id: 'rf-f', lavoroId: 'lf-f', data: '2026-04-11',
          prodotti: [{ prodotto: 'FERTIRR-MELO', quantita: 8, unita: 'kg' }]
        }
      }
    ],
    recordSeminativo: [
      {
        id: 'rs-t', lavoroId: 'ls-t', terrenoId: 'ts', campagnaId: 'cs', tipoLavoro: 'Trattamento',
        data: '2026-05-04', prodotti: [{ prodotto: 'DISERBO-GRANO', quantita: 1, unita: 'L' }]
      },
      {
        id: 'rs-c', lavoroId: 'ls-c', terrenoId: 'ts', campagnaId: 'cs',
        tipoLavoro: 'Concimazione meccanica a pieno campo',
        data: '2026-04-03', prodotti: [{ prodotto: 'CONCIME-GRANO', quantita: 90, unita: 'kg' }]
      },
      {
        id: 'rs-f', lavoroId: 'ls-f', terrenoId: 'ts', campagnaId: 'cs', tipoLavoro: 'Fertirrigazione',
        data: '2026-04-12', prodotti: [{ prodotto: 'FERTIRR-GRANO', quantita: 6, unita: 'kg' }]
      }
    ],
    recordOrticole: [
      {
        id: 'ro-t', lavoroId: 'lo-t', terrenoId: 'to', campagnaId: 'co', tipoLavoro: 'Trattamento',
        data: '2026-05-05', prodotti: [{ prodotto: 'RAME-POMO', quantita: 1, unita: 'kg' }]
      },
      {
        id: 'ro-c', lavoroId: 'lo-c', terrenoId: 'to', campagnaId: 'co',
        tipoLavoro: 'Concimazione meccanica a pieno campo',
        data: '2026-04-04', prodotti: [{ prodotto: 'CONCIME-POMO', quantita: 20, unita: 'kg' }]
      },
      {
        id: 'ro-f', lavoroId: 'lo-f', terrenoId: 'to', campagnaId: 'co', tipoLavoro: 'Fertirrigazione',
        data: '2026-04-13', prodotti: [{ prodotto: 'FERTIRR-POMO', quantita: 4, unita: 'kg' }]
      }
    ]
  };
}

const PRODOTTI_CONCIME = [
  'CONCIME-VITE', 'FERTIRR-VITE',
  'CONCIME-MELO', 'FERTIRR-MELO',
  'CONCIME-GRANO', 'FERTIRR-GRANO',
  'CONCIME-POMO', 'FERTIRR-POMO'
];
const PRODOTTI_DIFESA = ['RAME-VITE', 'ZOLFO-MELO', 'DISERBO-GRANO', 'RAME-POMO', 'RAME-MISTO'];

function testoExport(documento) {
  return JSON.stringify(documento.righe) + '\n' + documento.csv;
}

function foglio(quaderno, id) {
  return (quaderno.fogli || []).find((f) => f.id === id);
}

function colonna(f, etichetta) {
  if (!f) return [];
  const i = f.intestazioni.indexOf(etichetta);
  if (i < 0) throw new Error('Colonna assente: ' + etichetta);
  return f.righe.map((r) => r[i]);
}

afterEach(() => {
  impostaVistaSoloConcimazioni(false);
});

describe('export UE: concimazioni fuori da Excel e PDF, 4 colture', () => {
  it('«Concimazione meccanica a pieno campo» e fertirrigazione assenti con tutti i filtri', () => {
    const tutte = aggregaRegistroUnico(fontiQuattroColture());
    expect(tutte.filter((r) => r.tipoRiga === 'concimazione').length).toBeGreaterThanOrEqual(8);
    PRODOTTI_CONCIME.forEach((nome) => {
      const riga = tutte.find((item) => (item.prodotti || []).some((p) => p.prodotto === nome));
      expect(riga, nome).toBeTruthy();
      expect(riga.tipoRiga).toBe('concimazione');
      expect(eRigaConcimazioneExport(riga)).toBe(true);
    });

    FILTRI_TIPO.forEach((tipoRiga) => {
      const filtrate = filtraRegistroUnico(tutte, tipoRiga ? { tipoRiga } : {});
      const oggettiUe = righeExportRegistroUe(filtrate);
      const oggettiBase = righeExportBase(filtrate);
      const excel = preparaDocumentoExport('registro', oggettiUe);
      const pdf = preparaDocumentoExport('registro', oggettiUe);
      const lavori = preparaDocumentoExport('base', oggettiBase);
      const testo = testoExport(excel) + testoExport(pdf) + testoExport(lavori);
      PRODOTTI_CONCIME.forEach((nome) => {
        expect(testo, tipoRiga + ' ' + nome).not.toContain(nome);
      });
      if (tipoRiga !== 'concimazioni') {
        PRODOTTI_DIFESA.forEach((nome) => {
          expect(oggettiUe.map((r) => r.prodotto), tipoRiga + ' ' + nome).toContain(nome);
        });
      } else {
        expect(oggettiUe).toHaveLength(0);
      }
    });
  });

  it('un trattamento fitosanitario resta nell’export UE; il misto tiene il fitofarmaco', () => {
    const tutte = aggregaRegistroUnico(fontiQuattroColture());
    const ue = righeExportRegistroUe(tutte);
    expect(ue.some((r) => r.prodotto === 'RAME-VITE')).toBe(true);
    expect(ue.some((r) => r.prodotto === 'RAME-MISTO')).toBe(true);
    expect(ue.some((r) => r.prodotto === 'UREA-MISTO')).toBe(true);
  });

  it('export coltura Excel/PDF e CSV/XML escludono concimazione e fertirrigazione', () => {
    const lista = [
      {
        trattamento: {
          id: 't1', tipoTrattamento: 'antifungino', tipoLavoro: 'Trattamento',
          prodotti: [{ prodotto: 'RAME-LISTA' }]
        },
        lavoroLabel: 'Trattamento'
      },
      {
        trattamento: {
          id: 't2', tipoTrattamento: 'fertilizzante',
          tipoLavoro: 'Concimazione meccanica a pieno campo',
          prodotti: [{ prodotto: 'CONCIME-LISTA' }]
        },
        lavoroLabel: 'Concimazione meccanica a pieno campo'
      },
      {
        trattamento: {
          id: 't3', tipoLavoro: 'Fertirrigazione',
          prodotti: [{ prodotto: 'FERTIRR-LISTA' }]
        },
        lavoroLabel: 'Fertirrigazione'
      }
    ];
    const daLista = righeExportRegistroUe(righeRegistroDaListaColtura(lista));
    expect(daLista.map((r) => r.prodotto)).toEqual(['RAME-LISTA']);
    const csv = righeExportRegistro([
      { tipoLavoro: 'Trattamento', prodotti: [{ prodotto: 'RAME-CSV' }] },
      { tipoLavoro: 'Concimazione meccanica a pieno campo', prodotti: [{ prodotto: 'CONCIME-CSV' }] },
      { tipoLavoro: 'Fertirrigazione', prodotti: [{ prodotto: 'FERTIRR-CSV' }] },
      { tipoRiga: 'concimazione', prodotti: [{ prodotto: 'TIPO-CSV' }] }
    ]);
    expect(csv.map((r) => r.prodotto)).toEqual(['RAME-CSV']);
  });
});

describe('Quaderno completo: concimazioni una sola volta, mai in difesa', () => {
  it('concimazione senza prodotti e duplicato da registro: una riga, fuori dalla difesa', () => {
    const fonti = fontiQuattroColture();
    const righeRegistro = aggregaRegistroUnico(fonti);
    const concimazioni = concimazioniDaFonti(fonti).concat([{
      id: 'lavoro:lv-vuota',
      data: '2026-04-20',
      terrenoId: 'tv',
      terrenoNome: 'Vigna',
      coltura: 'Sangiovese',
      tipoLavoro: 'Concimazione meccanica a pieno campo',
      prodotti: []
    }]);
    const registroConVuota = righeRegistro.concat([{
      id: 'lavoro:lv-vuota',
      fonte: 'lavoro',
      haRecord: false,
      tipoRiga: 'concimazione',
      tipoLavoro: 'Concimazione meccanica a pieno campo',
      data: '2026-04-20',
      terrenoId: 'tv',
      terrenoNome: 'Vigna',
      coltura: 'Sangiovese',
      prodotti: [],
      note: 'SENZA-PRODOTTI-VITE'
    }]);
    const q = costruisciQuadernoCompleto({
      terreni: fonti.terreni,
      righeRegistro: registroConVuota,
      concimazioni: concimazioni.concat(concimazioni.filter((c) => c.prodotti && c.prodotti[0] && c.prodotti[0].prodotto === 'CONCIME-VITE')),
      prodotti: [
        { id: 'p-rame', nome: 'RAME-MISTO', categoria: 'fitofarmaci' },
        { id: 'p-urea', nome: 'UREA-MISTO', categoria: 'fertilizzanti', tipoConcime: 'minerale' }
      ],
      categoriaPerNomeTipo: CATEGORIE,
      fase3Visibile: false,
      magazzinoAttivo: true
    }, META_QUADERNO);

    const difesa = JSON.stringify(foglio(q, 'trattamentiColture') || {});
    PRODOTTI_CONCIME.forEach((nome) => {
      expect(difesa).not.toContain(nome);
    });
    expect(difesa).not.toContain('SENZA-PRODOTTI-VITE');
    expect(difesa).toContain('RAME-VITE');
    expect(difesa).toContain('RAME-MISTO');
    expect(difesa).not.toContain('UREA-MISTO');

    const minerale = colonna(foglio(q, 'fertilizzazioneMinerale'), 'Prodotto');
    const organica = colonna(foglio(q, 'fertilizzazioneOrganica'), 'Prodotto');
    const concimi = minerale.concat(organica);
    expect(concimi.filter((p) => p === 'CONCIME-VITE')).toHaveLength(1);
    expect(concimi.filter((p) => p === 'UREA-MISTO')).toHaveLength(1);
    const date = colonna(foglio(q, 'fertilizzazioneMinerale'), 'Data')
      .concat(colonna(foglio(q, 'fertilizzazioneOrganica'), 'Data'));
    expect(date.filter((d) => d === '20/04/2026')).toHaveLength(1);
  });
});

describe('Hub senza modulo Trattamenti', () => {
  const senzaModulo = { modules: ['vigneto'] };

  it('operaio e caposquadra vedono riservato; titolare entra in solo concimazioni', async () => {
    expect(esitoHubTrattamenti(senzaModulo, now, { ...acceso, ruoli: ['operaio'] })).toBe('riservato');
    expect(esitoHubTrattamenti(senzaModulo, now, { ...acceso, ruoli: ['caposquadra'] })).toBe('riservato');
    expect(esitoHubTrattamenti(senzaModulo, now, { ...acceso, ruoli: ['manager'] })).toBe('senza-modulo');
    expect(esitoHubTrattamenti(senzaModulo, now, { ...acceso, ruoli: ['amministratore'] })).toBe('senza-modulo');
    expect(await esitoHubTrattamentiAsync({ tenant: senzaModulo, now, ...acceso, ruoli: ['operaio'] })).toBe('riservato');
    expect(await esitoHubTrattamentiAsync({ tenant: senzaModulo, now, ...acceso, ruoli: ['manager'] })).toBe('senza-modulo');
    expect(TESTO_HUB_TRATTAMENTI_RISERVATO).toMatch(/titolare e all'amministratore/i);

    const js = readFileSync(join(process.cwd(), 'modules/trattamenti/js/hub-trattamenti-page.js'), 'utf8');
    expect(js).toContain("esitoHubTrattamenti(tenant, new Date(), { ruoli })");
    expect(js).toContain("if (esito === 'riservato')");
    expect(js).toContain('righeDisponibiliHub(righeLette, soloConcimazioni)');
    expect(js).toContain('nascondiFunzioniModuloTrattamenti');
  });

  it('titolare: filtri, dettaglio e dati disponibili solo concimazioni, senza funzioni Trattamenti', () => {
    const tutte = aggregaRegistroUnico(fontiQuattroColture());
    const disponibili = righeDisponibiliHub(tutte, true);
    expect(disponibili.length).toBeGreaterThan(0);
    expect(disponibili.every((r) => r.tipoRiga === 'concimazione')).toBe(true);
    expect(disponibili.some((r) => (r.prodotti || []).some((p) => p.prodotto === 'RAME-VITE'))).toBe(false);
    expect(filtraRegistroUnico(disponibili, { tipoRiga: 'trattamenti' })).toHaveLength(0);
    expect(filtraRegistroUnico(disponibili, {}).every((r) => r.tipoRiga === 'concimazione')).toBe(true);

    const concime = disponibili.find((r) => (r.prodotti || []).some((p) => p.prodotto === 'CONCIME-VITE'));
    impostaVistaSoloConcimazioni(true);
    const html = htmlRiga(concime);
    expect(html).toContain('Concimazione');
    expect(html).not.toContain('Conformità');
    expect(html).not.toContain('modificaTrattamento');
    const dettaglio = htmlDettaglioRiga({
      ...concime,
      giorniCarenza: 14,
      fase3: { patentinoOperatore: 'PAT-X', oraTrattamento: '08:00' }
    });
    expect(dettaglio).not.toContain('Patentino');
    expect(dettaglio).not.toContain('Carenza');
    expect(dettaglio).not.toContain('PAT-X');
    expect(dettaglio).toContain('CONCIME-VITE');
  });
});

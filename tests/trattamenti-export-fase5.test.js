/**
 * Fase 5 — export base e registro UE/AGEA, dietro interruttore spento.
 * @vitest-environment jsdom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MODULO_TRATTAMENTI_GATING_ATTIVO,
  MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA,
  esitoExportTrattamenti,
  esitoExportTrattamentiAsync,
  exportBaseTrattamentiVisibile,
  exportRegistroUeVisibile
} from '../shared/js/modulo-trattamenti-gate.js';
import { OPERATORE_NON_DISPONIBILE } from '../shared/js/registro-operatore.js';
import { FONTE_OPEN_DATA_FITOSANITARI } from '../shared/js/registro-trattamenti-fonte.js';
import { aggregaRegistroUnico, filtraRegistroUnico } from '../modules/trattamenti/services/registro-unico.js';
import {
  COLONNE_EXPORT_BASE,
  COLONNE_EXPORT_REGISTRO_UE,
  NOTA_EXPORT_PRIVATO,
  eRigaConcimazioneExport,
  matriceExport,
  preparaDocumentoExport,
  righeExportBase,
  righeExportRegistroUe,
  testoCellaExport
} from '../modules/trattamenti/services/registro-unico-export.js';

const root = process.cwd();
const now = new Date('2026-06-15T12:00:00Z');
const acceso = { gatingAttivo: true };
const UID = 'abcdefghijklmnopqrstuvwx1234';

function leggi(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

function rigaProdotto(extra = {}) {
  return {
    haRecord: true,
    data: '2026-05-02',
    coltura: 'Vite',
    terrenoNome: 'Nord',
    operatore: 'Mario',
    macchinaNome: 'Atomizzatore',
    superficieTrattata: 1.25,
    note: 'mattina',
    giorniCarenza: 10,
    fase3: {
      oraTrattamento: '06:30',
      parcella: 'P1',
      codiceColturaEppo: 'VITVI',
      stadioFenologicoBbch: '15',
      patentinoOperatore: 'AB12',
      numeroPatentino: 'PAT-99',
      dataControlloFunzionale: '2026-03-01'
    },
    prodotti: [{
      prodotto: 'Rame',
      dosaggio: 1.5,
      quantita: 3,
      unitaDosaggio: 'kg',
      numeroRegistrazioneLetto: 'REG-1',
      avversita: 'Peronospora',
      giorniCarenzaConfermata: 21
    }],
    ...extra
  };
}

describe('colonne registro UE/AGEA', () => {
  it('segue l’elenco configurabile, una riga per prodotto', () => {
    const ids = COLONNE_EXPORT_REGISTRO_UE.map((colonna) => colonna.id);
    expect(ids).toEqual([
      'prodotto', 'numeroRegistrazione', 'data', 'ora', 'appezzamento', 'coltura', 'codiceColtura',
      'bbch', 'superficieHa', 'doseHa', 'quantitaTotale', 'unita', 'avversita', 'operatore',
      'patentino', 'macchina', 'controlloFunzionale', 'giorniCarenza', 'note'
    ]);
    const righe = righeExportRegistroUe([rigaProdotto({
      prodotti: [
        { prodotto: 'Rame', dosaggio: 1.5, unitaDosaggio: 'kg' },
        { prodotto: 'Zolfo', dosaggio: 2, unitaDosaggio: 'kg' }
      ]
    })]);
    expect(righe).toHaveLength(2);
    expect(righe.map((riga) => riga.prodotto)).toEqual(['Rame', 'Zolfo']);
    const doc = preparaDocumentoExport('registro', righe);
    expect(doc.intestazioni).toEqual(COLONNE_EXPORT_REGISTRO_UE.map((colonna) => colonna.etichetta));
    const parziale = [{ id: 'data', etichetta: 'Data' }, { id: 'prodotto', etichetta: 'Prodotto' }];
    expect(preparaDocumentoExport('registro', righe, { colonne: parziale }).intestazioni).toEqual(['Data', 'Prodotto']);
  });

  it('usa il numero letto, i decimali senza zeri e la carenza solo se valida', () => {
    const [riga] = righeExportRegistroUe([rigaProdotto()]);
    expect(riga.numeroRegistrazione).toBe('REG-1');
    expect(riga.doseHa).toBe(1.5);
    expect(riga.quantitaTotale).toBe(3);
    expect(riga.unita).toBe('kg');
    expect(riga.giorniCarenza).toBe(21);
    expect(riga.patentino).toBe('AB12');
    expect(riga.ora).toBe('06:30');
    expect(riga.appezzamento).toBe('P1');
    expect(riga.codiceColtura).toBe('VITVI');
    expect(riga.bbch).toBe('15');
    expect(riga.controlloFunzionale).toBe('2026-03-01');

    const [senzaPatentinoRecord] = righeExportRegistroUe([rigaProdotto({
      fase3: { numeroPatentino: 'PAT-99' },
      prodotti: [{ prodotto: 'Rame', dosaggio: 1.23456, quantita: '2.500', giorniCarenzaConfermata: null }]
    })]);
    expect(senzaPatentinoRecord.patentino).toBe('PAT-99');
    expect(senzaPatentinoRecord.doseHa).toBe(1.235);
    expect(senzaPatentinoRecord.quantitaTotale).toBe(2.5);
    expect(senzaPatentinoRecord.giorniCarenza).toBe(10);

    const invalidi = righeExportRegistroUe([rigaProdotto({
      giorniCarenza: -4,
      prodotti: [{ prodotto: 'Rame', dosaggio: 'consigliato', quantita: 'consigliato', giorniCarenzaConfermata: 'no' }]
    })]);
    expect(invalidi[0].doseHa).toBe('');
    expect(invalidi[0].quantitaTotale).toBe('');
    expect(invalidi[0].giorniCarenza).toBe('');
  });

  it('non scrive uid e lascia vuoti i campi assenti', () => {
    const [uid] = righeExportRegistroUe([rigaProdotto({ operatore: UID, macchinaNome: '', fase3: {}, prodotti: [{}] })]);
    expect(uid.operatore).toBe(OPERATORE_NON_DISPONIBILE);
    expect(JSON.stringify(uid)).not.toContain(UID);
    const [nome] = righeExportRegistroUe(
      [rigaProdotto({ operatore: UID })],
      { nomiOperatori: { [UID]: 'Lucia' } }
    );
    expect(nome.operatore).toBe('Lucia');
    const [vuota] = righeExportRegistroUe([{ haRecord: true, prodotti: [{}] }]);
    Object.values(vuota).forEach((value) => expect(value === '' || value == null).toBe(true));
  });

  it('senza scheda svuota i dati fitosanitari', () => {
    const [riga] = righeExportRegistroUe([{
      haRecord: false,
      data: '2026-06-06',
      coltura: 'Olivo',
      operatore: 'Anna',
      macchinaNome: 'Botte',
      prodotti: [{ prodotto: 'Rame-FANTASMA', dosaggio: 4, avversita: 'Oidio' }],
      fase3: { numeroPatentino: 'PAT-1', dataControlloFunzionale: '2026-01-01' }
    }]);
    expect(riga.prodotto).toBe('');
    expect(riga.numeroRegistrazione).toBe('');
    expect(riga.doseHa).toBe('');
    expect(riga.giorniCarenza).toBe('');
    expect(riga.avversita).toBe('');
    expect(riga.patentino).toBe('PAT-1');
    expect(riga.macchina).toBe('Botte');
    expect(JSON.stringify(riga)).not.toContain('Rame-FANTASMA');
  });
});

describe('export base e concimazioni', () => {
  it('non contiene dati fitosanitari', () => {
    const [riga] = righeExportBase([rigaProdotto({
      prodotti: [{ prodotto: 'Rame-UNICO-999', dosaggio: 3, giorniCarenzaConfermata: 20 }]
    })]);
    expect(Object.keys(riga).sort()).toEqual(COLONNE_EXPORT_BASE.map((colonna) => colonna.id).sort());
    expect(riga).toMatchObject({
      data: '2026-05-02',
      terreno: 'Nord',
      coltura: 'Vite',
      superficieHa: 1.25,
      operatore: 'Mario',
      macchina: 'Atomizzatore',
      note: 'mattina'
    });
    expect(JSON.stringify(riga)).not.toContain('Rame-UNICO-999');
    expect(riga).not.toHaveProperty('prodotto');
    expect(riga).not.toHaveProperty('giorniCarenza');
    const doc = preparaDocumentoExport('base', [riga]);
    expect(doc.chiusura).toEqual([NOTA_EXPORT_PRIVATO]);
    expect(doc.chiusura.join(' ')).not.toContain('Ministero');
    expect(doc.orizzontale).toBe(true);
  });

  it('esclude le concimazioni da A e da B', () => {
    const concime = {
      haRecord: true,
      tipoLavoro: 'Concimazione',
      data: '2026-04-01',
      coltura: 'Grano',
      prodotti: [{ prodotto: 'Urea', dosaggio: 80 }]
    };
    const fertilizzante = {
      haRecord: true,
      tipoTrattamento: 'fertilizzante',
      data: '2026-04-02',
      prodotti: [{ prodotto: 'Letame' }]
    };
    expect(eRigaConcimazioneExport(concime)).toBe(true);
    expect(righeExportBase([concime, fertilizzante, rigaProdotto()])).toHaveLength(1);
    expect(righeExportRegistroUe([concime, fertilizzante, rigaProdotto()])).toHaveLength(1);
    expect(JSON.stringify(righeExportBase([concime]))).not.toContain('Urea');
    expect(JSON.stringify(righeExportRegistroUe([fertilizzante]))).not.toContain('Letame');
  });
});

describe('formule, filtri e campi della riga', () => {
  it('protegge CSV ed Excel e non inventa i vuoti', () => {
    expect(testoCellaExport('=CMD')).toBe("'=CMD");
    expect(testoCellaExport('+1')).toBe("'+1");
    expect(testoCellaExport('-n')).toBe("'-n");
    expect(testoCellaExport('@a')).toBe("'@a");
    expect(testoCellaExport(-2)).toBe("'-2");
    const base = righeExportBase([{
      data: '2026-05-02',
      terrenoNome: 'Nord',
      note: '=SUM(A1)',
      operatore: UID
    }]);
    const doc = preparaDocumentoExport('base', base);
    expect(doc.righe[0].join(';')).toContain("'=SUM(A1)");
    expect(doc.csv.charCodeAt(0)).toBe(0xfeff);
    expect(doc.csv).toContain(';');
    expect(doc.csv).toContain(OPERATORE_NON_DISPONIBILE);
    expect(doc.csv).not.toContain(UID);
    const matrice = matriceExport(COLONNE_EXPORT_BASE, base);
    expect(matrice.righe[0]).toContain("'=SUM(A1)");
  });

  it('esporta solo le righe già filtrate e porta superficie, note e carenza', () => {
    const dati = {
      categoriaPerNomeTipo: { trattamento: 'trattamenti', concimazione: 'concimazione' },
      terreni: [{ id: 't1', nome: 'Nord' }],
      lavori: [
        { id: 'l1', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-05-02', stato: 'completato', note: 'dal lavoro', superficieTotaleLavorata: 0.8 },
        { id: 'l2', tipoLavoro: 'Concimazione', terrenoId: 't1', dataInizio: '2026-04-01', stato: 'completato', note: 'urea' }
      ],
      recordVigneto: [{
        impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1' },
        trattamento: {
          id: 'tv',
          lavoroId: 'lv',
          data: '2026-06-06',
          specieUsata: 'Vite',
          superficieTrattata: 2.5,
          note: 'vento',
          giorniCarenza: 14,
          prodotti: [{ prodotto: 'Rame' }, { prodotto: 'Zolfo' }]
        }
      }],
      recordSeminativo: [{
        id: 'ts',
        terrenoId: 't1',
        tipoLavoro: 'Trattamento',
        data: '2026-06-10',
        specieUsata: 'Grano'
      }]
    };
    const prima = JSON.stringify(dati);
    const tutte = aggregaRegistroUnico(dati);
    expect(JSON.stringify(dati)).toBe(prima);
    expect(tutte.some((riga) => riga.tipoLavoro === 'Concimazione' || riga.note === 'urea')).toBe(true);
    expect(righeExportRegistroUe(tutte).some((riga) => String(riga.tipoLavoro || '').toLowerCase().includes('concim') || riga.note === 'urea')).toBe(false);
    const conScheda = tutte.find((riga) => riga.coltura === 'Vite');
    expect(conScheda.superficieTrattata).toBe(2.5);
    expect(conScheda.note).toBe('vento');
    expect(conScheda.giorniCarenza).toBe(14);
    const soloLavoro = tutte.find((riga) => riga.haRecord === false && riga.note === 'dal lavoro');
    expect(soloLavoro.superficieTrattata).toBe(0.8);
    expect(soloLavoro.giorniCarenza).toBeNull();

    const filtro = { coltura: 'Vite', terrenoId: 't1', dal: '2026-06-01', al: '2026-06-30' };
    const filtrate = filtraRegistroUnico(tutte, filtro);
    const esportate = righeExportRegistroUe(filtrate);
    expect(esportate.map((riga) => riga.prodotto)).toEqual(['Rame', 'Zolfo']);
    expect(righeExportRegistroUe(tutte).length).toBeGreaterThan(esportate.length);
    expect(righeExportBase(filtrate)).toHaveLength(1);
    expect(righeExportBase(filtrate)[0].superficieHa).toBe(2.5);
  });

  it('il registro in PDF ricorda che GFV non invia nulla e cita gli open data', () => {
    const doc = preparaDocumentoExport('registro', righeExportRegistroUe([rigaProdotto()]), { dataLettura: '2026-11-16' });
    expect(doc.orizzontale).toBe(true);
    expect(doc.chiusura[0]).toBe(NOTA_EXPORT_PRIVATO);
    expect(doc.chiusura[1]).toContain(FONTE_OPEN_DATA_FITOSANITARI);
    expect(doc.chiusura[1]).toContain('16/11/2026');
    expect(NOTA_EXPORT_PRIVATO).toBe('Registro privato. GFV non invia nulla al SIAN.');
    // Una sola volta: in chiusura sotto la tabella, non anche nel piè di pagina.
    expect(doc.chiusura.filter((riga) => riga === NOTA_EXPORT_PRIVATO)).toHaveLength(1);
    const pdfSrc = leggi('modules/trattamenti/js/registro-export-file.js');
    expect(pdfSrc).toContain('documento.chiusura');
    expect(pdfSrc).not.toMatch(/doc\.text\(\s*NOTA_EXPORT_PRIVATO/);
    expect(pdfSrc).not.toMatch(/pageHeight\s*-\s*8/);
  });
});

describe('visibilità con l’interruttore', () => {
  it('spento: nessun export nuovo; acceso: solo A senza modulo, B con modulo', async () => {
    const conModulo = { modules: ['trattamenti'] };
    const senza = { modules: ['vigneto'] };
    const spento = { gatingAttivo: false };
    expect(MODULO_TRATTAMENTI_GATING_ATTIVO).toBe(true);
    expect(MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA).toBe(false);
    expect(esitoExportTrattamenti(conModulo, now)).toBe('registro');
    expect(esitoExportTrattamenti(senza, now)).toBe('base');
    expect(esitoExportTrattamenti(conModulo, now, spento)).toBe('spento');
    expect(exportBaseTrattamentiVisibile(conModulo, now, spento)).toBe(false);
    expect(exportRegistroUeVisibile(conModulo, now, spento)).toBe(false);
    expect(await esitoExportTrattamentiAsync({ tenant: conModulo, now, ...spento })).toBe('spento');

    expect(esitoExportTrattamenti(senza, now, acceso)).toBe('base');
    expect(exportBaseTrattamentiVisibile(senza, now, acceso)).toBe(true);
    expect(exportRegistroUeVisibile(senza, now, acceso)).toBe(false);
    expect(esitoExportTrattamenti(conModulo, now, acceso)).toBe('registro');
    expect(exportBaseTrattamentiVisibile(conModulo, now, acceso)).toBe(false);
    expect(exportRegistroUeVisibile(conModulo, now, acceso)).toBe(true);
  });

  it('i pulsanti nuovi restano nascosti nel sorgente e il file carica i CDN già usati', () => {
    ['modules/vigneto/views/trattamenti-standalone.html', 'modules/frutteto/views/trattamenti-standalone.html', 'modules/seminativo/views/trattamenti-standalone.html', 'modules/orticole/views/trattamenti-standalone.html'].forEach((rel) => {
      const html = leggi(rel);
      expect(html).toContain('id="btn-export-base-excel" hidden');
      expect(html).toContain('id="btn-export-base-pdf" hidden');
    });
    ['modules/vigneto/views/concimazioni-standalone.html', 'modules/frutteto/views/concimazioni-standalone.html', 'modules/seminativo/views/concimazioni-standalone.html', 'modules/orticole/views/concimazioni-standalone.html'].forEach((rel) => {
      expect(leggi(rel)).not.toContain('btn-export-base');
    });
    const hub = leggi('modules/trattamenti/views/trattamenti-hub-standalone.html');
    const aperto = hub.indexOf('<div id="hub-app" hidden>');
    const excel = hub.indexOf('btn-export-registro-ue-excel');
    expect(aperto).toBeGreaterThan(-1);
    expect(excel).toBeGreaterThan(aperto);
    expect(hub).toContain('id="btn-export-registro-ue-excel" hidden');
    expect(hub).toContain('id="btn-export-registro-ue-pdf" hidden');
    expect(hub).not.toContain('exceljs');
    expect(hub).not.toContain('jspdf');

    const coltura = leggi('shared/js/trattamenti-coltura-page.js');
    const seminativo = leggi('modules/seminativo/js/trattamenti-page.js');
    const orticole = leggi('modules/orticole/js/trattamenti-page.js');
    const hubJs = leggi('modules/trattamenti/js/hub-trattamenti-page.js');
    [coltura, seminativo, orticole].forEach((src) => {
      expect(src).toContain("esitoExport === 'base'");
      expect(src).toContain('collegaExportLavori');
      expect(src).toContain('collegaExportRegistroSuPulsantiBase');
      expect(src).toContain("esitoExport === 'registro'");
    });
    expect(hubJs).toContain('exportRegistroUeVisibile');
    expect(hubJs).toContain('righeMostrate()');
    const file = leggi('modules/trattamenti/js/registro-export-file.js');
    expect(file).toContain('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
    expect(file).toContain('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    expect(file).toContain('writeBuffer');
    expect(file).toContain('new Blob');
  });
});

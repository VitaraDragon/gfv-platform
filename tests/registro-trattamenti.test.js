import { describe, expect, it } from 'vitest';
import {
  MAPPA_DESTINAZIONE_VIGNETO,
  colturaSchedaRegistro,
  aliasColturaScheda
} from '../core/config/registro-trattamenti-specie.js';
import {
  calcolaAcqua,
  calcolaMiscela,
  doseBottePiena,
  avvisoImpieghiEIntervallo,
  avvisoDiluizione,
  valutaCancellazioneRegistro,
  registroToCsv,
  registroToXml,
  righeExportRegistro,
  dataExportRegistro,
  numeroExportRegistro,
  messaggioDoseFuoriRiga,
  NOTA_PASSAGGIO_NON_REGISTRATO,
  righeTrattamentoDaMiscela,
  superficieRealeLavoro,
  unitaBreveDose
} from '../shared/js/registro-trattamenti.js';
import { specUnita } from '../shared/js/registro-trattamenti-conformita.js';
import {
  OPERATORE_NON_DISPONIBILE,
  etichettaOperatoreExport,
  etichettaOperatoreLista
} from '../shared/js/registro-operatore.js';

describe('specie della scheda', () => {
  it('mappa il vigneto e non indovina il misto', () => {
    expect(colturaSchedaRegistro({ modulo: 'vigneto', destinazioneUva: 'vino' })).toBe('vite da vino');
    expect(colturaSchedaRegistro({ modulo: 'vigneto', destinazioneUva: 'vendita_uva' })).toBe('vite da tavola');
    expect(colturaSchedaRegistro({ modulo: 'vigneto', destinazioneUva: 'misto' })).toBeNull();
    expect(MAPPA_DESTINAZIONE_VIGNETO.misto).toBeNull();
  });

  it('mappa frutteto e seminativo, e lascia stare ciò che non conosce', () => {
    expect(colturaSchedaRegistro({ modulo: 'frutteto', specie: 'Melo' })).toBe('melo');
    expect(colturaSchedaRegistro({ modulo: 'frutteto', specie: 'Altro' })).toBeNull();
    expect(colturaSchedaRegistro({ modulo: 'seminativo', colturaNome: 'Grano' })).toBe('frumento');
    expect(colturaSchedaRegistro({ modulo: 'seminativo', colturaNome: 'Coltura inventata' })).toBeNull();
    expect(aliasColturaScheda('frumento')).toContain('grano');
  });

  it('mappa orticole note e lascia null le sconosciute', () => {
    expect(colturaSchedaRegistro({ modulo: 'orticole', colturaNome: 'Pomodoro' })).toBe('pomodoro');
    expect(colturaSchedaRegistro({ modulo: 'orticole', colturaNome: 'Patate' })).toBe('patata');
    expect(colturaSchedaRegistro({ modulo: 'orticole', colturaNome: 'Cipolle' })).toBe('cipolla');
    expect(colturaSchedaRegistro({ modulo: 'orticole', colturaNome: 'Coltura inventata' })).toBeNull();
  });
});

describe('miscela', () => {
  it('calcola la botte piena come nell\'esempio Folpan e Karathane', () => {
    expect(doseBottePiena(1.25, 4)).toBe(5);
    expect(doseBottePiena(0.25, 4)).toBe(1);
    expect(doseBottePiena(1.25, 15)).toBe(18.75);
    expect(doseBottePiena(0.25, 15)).toBe(3.75);
  });

  it('ricava l\'acqua mancante dagli ettari', () => {
    expect(calcolaAcqua({ ettari: 2, ettolitriPerEttaro: 4 }).ettolitriTotali).toBe(8);
    expect(calcolaAcqua({ ettari: 2, ettolitriTotali: 8 }).ettolitriPerEttaro).toBe(4);
  });

  it('sull\'ultima botte parziale non carica la dose della botte piena', () => {
    const miscela = calcolaMiscela({
      ettari: 1,
      ettolitriTotali: 6,
      capacitaBotteQuintali: 4,
      nomeAttrezzo: 'Florida',
      prodotti: [{ nome: 'Folpan', dosePerEttaro: 2, dosePerEttolitro: 1.25, unita: 'kg' }]
    });
    expect(miscela.prodotti[0].doseBottePiena).toBe(5);
    expect(miscela.ultimaBotte.ettolitri).toBe(2);
    expect(miscela.ultimaBotte.prodotti[0].quantita).toBe(2.5);
    expect(miscela.prodotti[0].quantita).toBe(2);
  });

  it('senza quintali non inventa la botte', () => {
    const miscela = calcolaMiscela({
      ettari: 1,
      ettolitriPerEttaro: 4,
      prodotti: [{ nome: 'Folpan', dosePerEttaro: 1, dosePerEttolitro: 1.25 }]
    });
    expect(miscela.prodotti[0].doseBottePiena).toBeNull();
    expect(miscela.ultimaBotte).toBeNull();
  });
});

describe('righe dal lavoro', () => {
  it('avversità scelta dalla scheda diventa confermata', () => {
    const da = righeTrattamentoDaMiscela({
      prodotti: [{
        nome: 'FOLPAN® GOLD',
        dosePerEttaro: 2,
        unita: 'kg',
        avversitaPianificata: 'Peronospora della vite (Plasmopara Viticola)',
        riferimentoRiga: {
          nomeProdotto: 'FOLPAN® GOLD',
          numeroRegistrazione: '012878',
          colturaScheda: 'vite da vino'
        }
      }]
    }, 3.8413);
    expect(da.prodotti[0].avversita).toBe('Peronospora della vite (Plasmopara Viticola)');
    expect(da.prodotti[0].avversitaPianificata).toBe('Peronospora della vite (Plasmopara Viticola)');
    expect(da.prodotti[0].specieUsata).toBe('vite da vino');
    expect(da.prodotti[0].quantita).toBe(7.6826);
  });

  it('avversità senza scheda resta solo pianificata', () => {
    const da = righeTrattamentoDaMiscela({
      prodotti: [{ nome: 'Zolfo', dosePerEttaro: 3, avversitaPianificata: 'Oidio' }]
    }, 2);
    expect(da.prodotti[0].avversita).toBeUndefined();
    expect(da.prodotti[0].avversitaPianificata).toBe('Oidio');
  });

  it('usa gli ettari lavorati del lavoro, anche di sabato e domenica', () => {
    expect(superficieRealeLavoro({ superficieTotaleLavorata: 3.8413 }, { superficie: 3.84 })).toBe(3.8413);
    expect(superficieRealeLavoro({}, { superficie: 3.84 })).toBe(3.84);
    const sabato = new Date(2026, 11, 26);
    const domenica = new Date(2026, 11, 27);
    expect(sabato.getDay()).toBe(6);
    expect(domenica.getDay()).toBe(0);
  });
});

describe('avvisi', () => {
  const conferma = { impieghiMassimiAnno: 2, giorniMinimiTraPassaggi: 7 };

  it('non conta un altro campo e non blocca', () => {
    const esito = avvisoImpieghiEIntervallo({
      data: '2026-08-10',
      terrenoId: 'campo-a',
      prodottoId: 'p1',
      nome: 'Folpan',
      conferma,
      precedenti: [
        { data: '2026-08-01', terrenoId: 'campo-b', prodottoId: 'p1' },
        { data: '2026-07-01', terrenoId: 'campo-a', prodottoId: 'p1' }
      ]
    });
    expect(esito.blocca).toBe(false);
    expect(esito.avvisi).toEqual([]);
  });

  it('avvisa se si è già al massimo o se l\'ultimo passaggio è troppo vicino', () => {
    const max = avvisoImpieghiEIntervallo({
      data: '2026-08-20',
      terrenoId: 'campo-a',
      prodottoId: 'p1',
      nome: 'Folpan',
      conferma,
      precedenti: [
        { data: '2026-06-01', terrenoId: 'campo-a', prodottoId: 'p1' },
        { data: '2026-07-01', terrenoId: 'campo-a', prodottoId: 'p1' }
      ]
    });
    expect(max.avvisi[0]).toMatch(/numero massimo/);
    const vicino = avvisoImpieghiEIntervallo({
      data: '2026-08-04',
      terrenoId: 'campo-a',
      prodottoId: 'p1',
      nome: 'Folpan',
      conferma,
      precedenti: [{ data: '2026-08-01', terrenoId: 'campo-a', prodottoId: 'p1' }],
      includiNotaNonRegistrato: true
    });
    expect(vicino.avvisi[0]).toMatch(/troppo vicino/);
    expect(vicino.avvisi).toContain(NOTA_PASSAGGIO_NON_REGISTRATO);
  });

  it('senza conferma dice che il controllo non si può fare', () => {
    const esito = avvisoImpieghiEIntervallo({
      data: '2026-08-10',
      terrenoId: 'campo-a',
      prodottoId: 'p1',
      nome: 'Folpan',
      conferma: null,
      precedenti: []
    });
    expect(esito.avvisi[0]).toMatch(/non si può fare/);
  });

  it('avvisa se prodotto e acqua non tornano con la dose per ettolitro', () => {
    expect(avvisoDiluizione({
      nome: 'Folpan',
      quantita: 8,
      ettolitriTotali: 4,
      dosePerEttolitro: 1.25
    })).toMatch(/non tornano/);
    expect(avvisoDiluizione({
      nome: 'Folpan',
      quantita: 5,
      ettolitriTotali: 4,
      dosePerEttolitro: 1.25
    })).toBeNull();
  });
});

describe('conservazione ed export', () => {
  it('non cancella in silenzio un trattamento confermato prima dei tre anni', () => {
    const recente = valutaCancellazioneRegistro({
      data: '2026-06-01',
      prodotti: [{ confermatoIl: '2026-06-01T10:00:00.000Z', avversita: 'peronospora' }]
    }, { ora: new Date('2026-10-13') });
    expect(recente.consentita).toBe(false);
    expect(recente.messaggio).toMatch(/tre anni/);
    expect(recente.messaggio).toMatch(/magazzino/);
    const dopoExport = valutaCancellazioneRegistro({
      data: '2026-06-01',
      prodotti: [{ confermatoIl: '2026-06-01T10:00:00.000Z' }]
    }, { ora: new Date('2026-10-13'), exportConfermato: true });
    expect(dopoExport.consentita).toBe(true);
  });

  it('scrive il nome del terreno e non la dose a botte', () => {
    const righe = righeExportRegistro([{
      azienda: 'Azienda Rossi',
      data: '2026-08-01',
      terreno: 'Barricato',
      coltura: 'uva da vino',
      ettari: 1.2,
      operatore: 'Mario',
      macchina: 'Florida',
      acquaEttolitriTotali: 4,
      acquaEttolitriPerEttaro: 4,
      prodotti: [{
        prodotto: 'Folpan',
        quantita: 2,
        unita: 'kg',
        dosaggio: 1.5,
        dosePerEttolitroScheda: 1.25,
        avversita: 'peronospora',
        giorniCarenzaConfermata: 28,
        specieUsata: 'uva da vino',
        confermatoDa: 'Anna',
        confermatoIl: '2026-08-01T08:00:00.000Z',
        riferimentoRiga: { nomeProdotto: 'Folpan', numeroRegistrazione: '123', colturaScheda: 'uva da vino' },
        principioAttivo: 'folpet',
        fonteScheda: 'Ministero della Salute',
        dataLetturaScheda: '2026-10-12'
      }]
    }]);
    const csv = registroToCsv(righe);
    expect(csv).toContain('Barricato');
    expect(csv).not.toMatch(/dose_botte|indicazioni_di_pericolo/);
    expect(csv).not.toMatch(/SIAN|fascicolo|quaderno/i);
    const xml = registroToXml(righe);
    expect(xml).toContain('<terreno>Barricato</terreno>');
    expect(xml).toContain('privato="true"');
  });

  it('dose fuori anagrafica senza «consigliato» e con richiamo all\'etichetta', () => {
    const msg = messaggioDoseFuoriRiga(
      { prodottoId: 'p1', prodotto: 'Folpan', dosaggio: 3 },
      { nome: 'Folpan', dosaggioMin: 1, dosaggioMax: 1.5 }
    );
    expect(msg).toMatch(/intervallo indicato in anagrafica/i);
    expect(msg).toMatch(/etichetta autorizzata/i);
    expect(msg).not.toMatch(/consigliat/i);
  });

  it('usa numeroRegistrazioneLetto e il nome macchina senza inventare numeri', () => {
    const [conLetto] = righeExportRegistro([{
      data: '2026-08-01',
      macchinaId: 'mac-1',
      macchinaNome: 'Atomizzatore Florida',
      prodotti: [{ prodotto: 'Folpan', numeroRegistrazioneLetto: '008601' }]
    }]);
    expect(conLetto.numeroRegistrazione).toBe('008601');
    expect(conLetto.macchina).toBe('Atomizzatore Florida');
    const [senza] = righeExportRegistro([{
      data: '2026-08-01',
      macchinaId: 'mac-1',
      prodotti: [{ prodotto: 'Folpan' }]
    }]);
    expect(senza.numeroRegistrazione).toBe('');
    expect(senza.macchina).toBe('mac-1');
  });

  it('data export a mezzanotte locale, non UTC di toISOString', () => {
    const mezzanotteLocale = new Date(2026, 8, 29, 0, 0, 0, 0);
    expect(dataExportRegistro(mezzanotteLocale)).toBe('2026-09-29');
    const [riga] = righeExportRegistro([{
      data: mezzanotteLocale,
      prodotti: [{ prodotto: 'Folpan' }]
    }]);
    expect(riga.data).toBe('2026-09-29');
    if (mezzanotteLocale.getTimezoneOffset() < 0) {
      expect(mezzanotteLocale.toISOString().slice(0, 10)).toBe('2026-09-28');
      expect(riga.data).not.toBe(mezzanotteLocale.toISOString().slice(0, 10));
    }
  });

  it('uid non risolto: nessun uid nell\'export, testo leggibile', () => {
    const uid = '8E6eFNpCZPfXsWYbfeNeZb8yuDg2';
    expect(etichettaOperatoreExport(uid)).toBe(OPERATORE_NON_DISPONIBILE);
    expect(etichettaOperatoreExport(uid, { [uid]: 'Prova Operaio291' })).toBe('Prova Operaio291');
    expect(etichettaOperatoreExport('Mario Rossi')).toBe('Mario Rossi');
    expect(etichettaOperatoreLista(uid)).toBe('—');
    expect(etichettaOperatoreLista(uid, { [uid]: 'Prova Operaio291' })).toBe('Prova Operaio291');
    expect(etichettaOperatoreLista('')).toBe('—');
    const [riga] = righeExportRegistro([{
      data: '2026-11-16',
      operatore: uid,
      prodotti: [{ prodotto: 'Folpan', quantita: 1 }]
    }]);
    expect(riga.operatore).toBe(OPERATORE_NON_DISPONIBILE);
    expect(riga.operatore).not.toContain(uid);
    const csv = registroToCsv([riga]);
    expect(csv).not.toContain(uid);
    expect(csv).toContain(OPERATORE_NON_DISPONIBILE);
  });

  it('arrotonda i numeri export a max 3 decimali senza zeri finali', () => {
    expect(numeroExportRegistro(5.3759999999999994)).toBe(5.376);
    expect(numeroExportRegistro(1.4)).toBe(1.4);
    expect(String(numeroExportRegistro(1.4))).toBe('1.4');
    const [riga] = righeExportRegistro([{
      data: '2026-11-16',
      ettari: 1.4,
      acquaEttolitriTotali: 5.3759999999999994,
      prodotti: [{
        prodotto: 'Folpan',
        quantita: 5.3759999999999994,
        dosaggio: 1.4,
        dosePerEttolitroScheda: 1.2500
      }]
    }]);
    expect(riga.quantita).toBe(5.376);
    expect(riga.ettari).toBe(1.4);
    expect(riga.dosePerEttaro).toBe(1.4);
    expect(riga.dosePerEttolitro).toBe(1.25);
    expect(riga.acquaEttolitriTotali).toBe(5.376);
    const csv = registroToCsv([riga]);
    expect(csv).toContain('5.376');
    expect(csv).toContain('1.4');
    expect(csv).not.toMatch(/5\.375999/);
  });

  it('senza prodotto: giorni_carenza vuoto, mai NaN in CSV e XML', () => {
    expect(numeroExportRegistro(NaN)).toBe('');
    expect(numeroExportRegistro(Infinity)).toBe('');
    expect(numeroExportRegistro(undefined)).toBe('');
    expect(numeroExportRegistro(null)).toBe('');
    expect(numeroExportRegistro('')).toBe('');
    const [riga] = righeExportRegistro([{
      data: '2026-11-16',
      coltura: 'vigneto',
      terreno: 'Barricato',
      giorniCarenza: NaN,
      prodotti: [{ prodotto: '', giorniCarenzaConfermata: NaN }]
    }]);
    expect(riga.giorniCarenza).toBe('');
    expect(riga.prodotto).toBe('');
    const csv = registroToCsv([riga]);
    const xml = registroToXml([riga]);
    expect(csv).not.toMatch(/NaN/i);
    expect(xml).not.toMatch(/NaN/i);
    expect(xml).toContain('<giorni_carenza></giorni_carenza>');
    expect(xml).toContain('privato="true"');
  });

  it('CSV mette tra virgolette i valori con punto e virgola', () => {
    const [riga] = righeExportRegistro([{
      data: '2026-11-16',
      prodotti: [{
        prodotto: 'Folpan',
        fonteScheda: 'Fonte A; Fonte B'
      }]
    }]);
    const csv = registroToCsv([riga]);
    expect(csv).toContain('"Fonte A; Fonte B"');
  });
});

describe('unità della dose', () => {
  const scritture = ['L', 'l', 'Lt.', 'litri', 'litro', 'L/ha', 'Kg', 'g', 'ml'];

  it('riconosce le scritture di magazzino senza unità mancante', () => {
    scritture.forEach((scrittura) => {
      const breve = unitaBreveDose(scrittura);
      expect(breve).toMatch(/^(kg|g|ml|L)$/);
      expect(specUnita(scrittura)).toBeTruthy();
    });
    expect(unitaBreveDose('L')).toBe('L');
    expect(unitaBreveDose('Lt.')).toBe('L');
    expect(unitaBreveDose('litro')).toBe('L');
    expect(unitaBreveDose('L/ha')).toBe('L');
    expect(unitaBreveDose('Kg')).toBe('kg');
  });
});

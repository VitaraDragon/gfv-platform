/**
 * Quaderno di campagna completo (PR B + PR C): riepilogo sempre, poi solo le sezioni con dati. Funzioni pure.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ETICHETTA_TOTALE_PER_ETTARO,
  FOGLI_QUADERNO,
  NOTA_MAGAZZINO_NON_IN_USO,
  NOTA_ZVN,
  NOTE_FOGLIO_VUOTO,
  TIPO_CONCIME_DA_INDICARE,
  TRATTINO,
  TUTTE_LE_SEZIONI_CON_DATI,
  VOCE_SEZIONI_OMESSE,
  costruisciQuadernoCompleto,
  nomeFileQuaderno
} from '../modules/trattamenti/services/quaderno-completo-export.js';
import { concimazioniDaFonti } from '../modules/trattamenti/services/quaderno-completo-lettura.js';
import { righeExportBase, righeExportRegistroUe } from '../modules/trattamenti/services/registro-unico-export.js';

const oggi = new Date(2026, 5, 15);
const meta = {
  periodo: { inizio: '2026-01-01', fine: '2026-12-31', etichetta: 'Anno 2026' },
  dataGenerazione: oggi,
  oggi
};

const TITOLI_ATTESI = [
  'Riepilogo aziendale',
  'Difesa colture',
  'Concimazione organica',
  'Concimazione minerale',
  'Irrigazioni',
  'Lavorazioni di campo',
  'Magazzino prodotti',
  'Macchine e tarature',
  'Operai e patentini',
  'Difesa post-raccolta',
  'Concia sementi'
];

function rigaRegistro(extra = {}) {
  return {
    id: 'lavoro:l-tratt',
    fonte: 'vigneto',
    haRecord: true,
    coltura: 'Vite',
    terrenoId: 't1',
    terrenoNome: 'Vigna Alta',
    data: '2026-05-02',
    operatore: 'Mario Rossi',
    macchinaId: 'm1',
    macchinaNome: 'Atomizzatore',
    tipoLavoro: 'Trattamento Meccanico',
    prodotti: [
      { prodottoId: 'p-rame', prodotto: 'Rame', dosaggio: 2, quantita: 4, unita: 'kg', avversita: 'Peronospora' },
      { prodottoId: 'p-fogliare', prodotto: 'Fogliare', quantita: 5, unitaDosaggio: 'L/ha' }
    ],
    superficieTrattata: 2,
    note: '',
    fase3: { patentinoOperatore: 'PAT-1' },
    ...extra
  };
}

function datiCompleti(extra = {}) {
  return {
    azienda: { ragioneSociale: 'Az. Agricola Rossi', cuaa: 'RSSMRA80A01H501U', partitaIva: '01234567890', indirizzo: 'Via dei Campi 1' },
    terreni: [
      { id: 't1', nome: 'Vigna Alta', coltura: 'Vite', superficie: 2, foglio: ['12', '13'], particella: '45', idPcg: 'PCG-1' },
      { id: 't2', nome: 'Campo Basso', coltura: 'Grano', superficie: 1 }
    ],
    lavori: [
      { id: 'l-sab', tipoLavoro: 'Potatura', terrenoId: 't1', dataInizio: new Date(2026, 4, 2), operaioId: 'u1', stato: 'completato' },
      { id: 'l-dom', tipoLavoro: 'Falciatura Manuale', terrenoId: 't2', dataInizio: new Date(2026, 4, 3), stato: 'completato' },
      { id: 'l-fuori', tipoLavoro: 'Aratura', terrenoId: 't2', dataInizio: new Date(2025, 11, 31), stato: 'completato' },
      { id: 'l-irr', tipoLavoro: 'Irrigazione a goccia', terrenoId: 't2', dataInizio: new Date(2026, 6, 1), stato: 'completato' }
    ],
    attivita: [],
    righeRegistro: [rigaRegistro()],
    concimazioni: [
      { id: 'c-urea', data: '2026-03-10', terrenoId: 't1', coltura: 'Vite', superficieHa: 2, operatore: 'Mario Rossi', prodotti: [{ prodottoId: 'p-urea', prodotto: 'Urea', quantita: 100 }] },
      { id: 'c-letame', data: '2026-02-01', terrenoId: 't2', coltura: 'Grano', superficieHa: 1, prodotti: [{ prodottoId: 'p-letame', prodotto: 'Letame', quantita: 40000 }] }
    ],
    prodotti: [
      { id: 'p-rame', nome: 'Rame', categoria: 'fitofarmaci', unitaMisura: 'kg', giacenza: 10 },
      { id: 'p-urea', nome: 'Urea', categoria: 'fertilizzanti', tipoConcime: 'minerale', titoloN: 46, titoloP2O5: 0, titoloK2O: 0, unitaMisura: 'kg', giacenza: 100 },
      { id: 'p-letame', nome: 'Letame', categoria: 'fertilizzanti', tipoConcime: 'organico', titoloN: 0.5, unitaMisura: 'kg', giacenza: 0 },
      { id: 'p-fogliare', nome: 'Fogliare', categoria: 'fertilizzanti', tipoConcime: 'minerale', titoloN: 10, unitaMisura: 'L', giacenza: 3 }
    ],
    movimenti: [
      { prodottoId: 'p-urea', tipo: 'entrata', quantita: 100, data: new Date(2026, 0, 10) },
      { prodottoId: 'p-urea', tipo: 'uscita', quantita: 30, data: new Date(2026, 2, 1), lavoroId: 'l-sab' },
      { prodottoId: 'p-urea', tipo: 'entrata', quantita: 20, data: new Date(2027, 0, 5) }
    ],
    macchine: [
      { id: 'm1', nome: 'Atomizzatore', tipoMacchina: 'attrezzo', scadenzaTaratura: '2027-01-01', numeroAttestatoTaratura: 'ATT-1', dataControlloFunzionale: '2024-01-01' },
      { id: 'm2', nome: 'Botte vecchia', tipoMacchina: 'attrezzo', scadenzaTaratura: '2026-01-01' },
      { id: 'm3', nome: 'Irroratrice nuova', tipoMacchina: 'attrezzo' },
      { id: 'm4', nome: 'Trattore', tipoMacchina: 'trattore' }
    ],
    operai: [
      { id: 'u1', nome: 'Mario Rossi', numeroPatentino: 'PAT-1', scadenzaPatentino: '2026-12-31' },
      { id: 'u2', nome: 'Luca Bianchi', numeroPatentino: 'PAT-2', scadenzaPatentino: '2026-01-01' },
      { id: 'u3', nome: 'Anna Verdi', numeroPatentino: 'PAT-3' }
    ],
    irrigazioni: [{ lavoroId: 'l-irr', volumeM3: 12 }],
    categoriaPerNomeTipo: { 'trattamento meccanico': 'trattamenti', 'irrigazione a goccia': 'trattamenti' },
    nomiPerId: { u1: 'Mario Rossi' },
    fase3Visibile: true,
    magazzinoAttivo: true,
    ...extra
  };
}

function foglio(quaderno, id) {
  return quaderno.fogli.find((f) => f.id === id);
}

function colonna(f, etichetta) {
  const i = f.intestazioni.indexOf(etichetta);
  if (i < 0) throw new Error('Colonna assente: ' + etichetta);
  return f.righe.map((r) => r[i]);
}

function tutteLeCelle(quaderno) {
  const celle = [];
  quaderno.fogli.forEach((f) => {
    f.righe.forEach((r) => celle.push(...r));
    (f.tabelleExtra || []).forEach((t) => t.righe.forEach((r) => celle.push(...r)));
  });
  return celle;
}

function voceRiepilogo(quaderno, voce) {
  const r = foglio(quaderno, 'informazioni').righe.find((x) => x[0] === voce);
  return r ? r[1] : undefined;
}

function datiConTutteLeSezioni() {
  const dati = datiCompleti();
  dati.righeRegistro.push(
    rigaRegistro({ id: 'lavoro:l-post', tipoLavoro: 'Trattamento post-raccolta', data: '2026-09-01', prodotti: [{ prodottoId: 'p-rame', prodotto: 'Rame', quantita: 1, unita: 'kg' }] }),
    rigaRegistro({ id: 'lavoro:l-concia', tipoLavoro: 'Concia sementi', data: '2026-10-01', prodotti: [{ prodottoId: 'p-rame', prodotto: 'Rame', quantita: 1, unita: 'kg' }] })
  );
  return dati;
}

function datiParziali(extra = {}) {
  return {
    terreni: [{ id: 't1', nome: 'Vigna Alta', coltura: 'Vite', superficie: 2 }],
    righeRegistro: [rigaRegistro({ macchinaId: '', prodotti: [{ prodotto: 'Rame', quantita: 4, unita: 'kg' }] })],
    concimazioni: [{ id: 'c-letame', data: '2026-02-01', terrenoId: 't1', superficieHa: 2, prodotti: [{ prodottoId: 'p-letame', prodotto: 'Letame', quantita: 1000 }] }],
    prodotti: [{ id: 'p-letame', nome: 'Letame', categoria: 'fertilizzanti', tipoConcime: 'organico', titoloN: 0.5, unitaMisura: 'kg', attivo: false }],
    operai: [{ id: 'u1', nome: 'Mario Rossi', numeroPatentino: 'PAT-1', scadenzaPatentino: '2026-12-31' }],
    magazzinoAttivo: true,
    ...extra
  };
}

describe('quaderno completo — struttura', () => {
  it('con tutte le sezioni con dati: 11 fogli nel nuovo ordine, titoli ≤ 31 caratteri', () => {
    const q = costruisciQuadernoCompleto(datiConTutteLeSezioni(), meta);
    expect(q.fogli).toHaveLength(11);
    expect(q.fogli.map((f) => f.titolo)).toEqual(TITOLI_ATTESI);
    expect(FOGLI_QUADERNO.map((f) => f.titolo)).toEqual(TITOLI_ATTESI);
    expect(q.omesse).toEqual([]);
    expect(voceRiepilogo(q, VOCE_SEZIONI_OMESSE)).toBe(TUTTE_LE_SEZIONI_CON_DATI);
    q.fogli.forEach((f) => {
      expect(f.titolo.length).toBeLessThanOrEqual(31);
      expect(f.intestazioni.length).toBeGreaterThan(0);
      f.righe.forEach((r) => expect(r).toHaveLength(f.intestazioni.length));
    });
  });

  it('con dati vuoti: solo il Riepilogo aziendale, che elenca le sezioni omesse', () => {
    const q = costruisciQuadernoCompleto({}, meta);
    expect(q.fogli.map((f) => f.titolo)).toEqual(['Riepilogo aziendale']);
    expect(q.fogli[0].righe.length).toBeGreaterThan(0);
    expect(q.omesse).toEqual(TITOLI_ATTESI.slice(1));
    expect(voceRiepilogo(q, VOCE_SEZIONI_OMESSE)).toBe(TITOLI_ATTESI.slice(1).join(', '));
    expect(voceRiepilogo(q, 'Magazzino prodotti')).toBeUndefined();
  });

  it('con dati vuoti e magazzino spento: «Magazzino non in uso» nel riepilogo', () => {
    const q = costruisciQuadernoCompleto({ magazzinoAttivo: false }, meta);
    expect(q.fogli).toHaveLength(1);
    expect(voceRiepilogo(q, 'Magazzino prodotti')).toBe(NOTA_MAGAZZINO_NON_IN_USO);
    expect(q.omesse).not.toContain('Magazzino prodotti');
    expect(voceRiepilogo(q, VOCE_SEZIONI_OMESSE)).toBe(TITOLI_ATTESI.slice(1).filter((t) => t !== 'Magazzino prodotti').join(', '));
  });

  it('dati parziali: solo le sezioni con dati, nel nuovo ordine', () => {
    const q = costruisciQuadernoCompleto(datiParziali(), meta);
    expect(q.fogli.map((f) => f.titolo)).toEqual(['Riepilogo aziendale', 'Difesa colture', 'Concimazione organica', 'Operai e patentini']);
    q.fogli.slice(1).forEach((f) => expect(f.righe.length).toBeGreaterThan(0));
    expect(q.omesse).toEqual(['Concimazione minerale', 'Irrigazioni', 'Lavorazioni di campo', 'Magazzino prodotti', 'Macchine e tarature', 'Difesa post-raccolta', 'Concia sementi']);
    expect(voceRiepilogo(q, VOCE_SEZIONI_OMESSE)).toBe(q.omesse.join(', '));
  });

  it('concimazioni: le sole righe di totale non bastano, serve una concimazione', () => {
    const q = costruisciQuadernoCompleto(datiParziali({ concimazioni: [] }), meta);
    expect(foglio(q, 'fertilizzazioneOrganica')).toBeUndefined();
    expect(foglio(q, 'fertilizzazioneMinerale')).toBeUndefined();
  });

  it('magazzino: spento → assente con nota; attivo ma vuoto → assente; con un movimento o una giacenza → presente', () => {
    const spento = costruisciQuadernoCompleto(datiParziali({ magazzinoAttivo: false }), meta);
    expect(foglio(spento, 'stoccaggio')).toBeUndefined();
    expect(voceRiepilogo(spento, 'Magazzino prodotti')).toBe(NOTA_MAGAZZINO_NON_IN_USO);

    const vuoto = costruisciQuadernoCompleto(datiParziali(), meta);
    expect(foglio(vuoto, 'stoccaggio')).toBeUndefined();
    expect(voceRiepilogo(vuoto, 'Magazzino prodotti')).toBeUndefined();

    const conMovimento = costruisciQuadernoCompleto(datiParziali({
      movimenti: [{ prodottoId: 'p-letame', tipo: 'entrata', quantita: 500, data: '2026-01-15' }]
    }), meta);
    const s = foglio(conMovimento, 'stoccaggio');
    expect(s.titolo).toBe('Magazzino prodotti');
    expect(s.tabelleExtra[0].righe).toHaveLength(1);

    const conGiacenza = costruisciQuadernoCompleto(datiParziali({
      prodotti: [{ id: 'p-letame', nome: 'Letame', categoria: 'fertilizzanti', tipoConcime: 'organico', titoloN: 0.5, unitaMisura: 'kg', giacenza: 200 }]
    }), meta);
    expect(foglio(conGiacenza, 'stoccaggio').righe).toHaveLength(1);
  });

  it('note dei fogli vuoti senza la terminologia di altri software', () => {
    Object.values(NOTE_FOGLIO_VUOTO).forEach((nota) => {
      expect(nota).not.toMatch(/eventi colturali|stoccaggio|fertilizzazione|prodotti agricoli/i);
    });
  });

  it('nome file con azienda e periodo', () => {
    expect(nomeFileQuaderno('Az. Agricola Rossi', 'Anno 2026')).toBe('quaderno-di-campagna-az-agricola-rossi-anno-2026');
  });
});

describe('quaderno completo — miscele e fertilizzazione', () => {
  it('miscela combinata: difesa solo nei trattamenti, nutrizione solo in minerale', () => {
    const soloFogliare = rigaRegistro({
      id: 'lavoro:l-fogliare',
      data: '2026-06-01',
      prodotti: [{ prodottoId: 'p-fogliare', prodotto: 'Fogliare', quantita: 2, unitaDosaggio: 'L/ha' }]
    });
    const q = costruisciQuadernoCompleto(datiCompleti({ righeRegistro: [rigaRegistro(), soloFogliare] }), meta);
    const trattamenti = colonna(foglio(q, 'trattamentiColture'), 'Prodotto');
    expect(trattamenti).toEqual(['Rame']);
    const minerale = colonna(foglio(q, 'fertilizzazioneMinerale'), 'Prodotto');
    expect(minerale.filter((p) => p === 'Fogliare')).toHaveLength(2);
    expect(minerale.filter((p) => p === 'Rame')).toHaveLength(0);
    const organica = colonna(foglio(q, 'fertilizzazioneOrganica'), 'Prodotto');
    expect(organica).not.toContain('Fogliare');
    expect(organica).not.toContain('Rame');
  });

  it('kg N/ha: 100 kg al 46 % su 2 ha = 23; litri → «—»', () => {
    const q = colonna(foglio(costruisciQuadernoCompleto(datiCompleti(), meta), 'fertilizzazioneMinerale'), 'kg N/ha');
    const prodotti = colonna(foglio(costruisciQuadernoCompleto(datiCompleti(), meta), 'fertilizzazioneMinerale'), 'Prodotto');
    expect(q[prodotti.indexOf('Urea')]).toBe(23);
    expect(q[prodotti.indexOf('Fogliare')]).toBe(TRATTINO);
  });

  it('titolo mancante → «—» e la riga resta', () => {
    const dati = datiCompleti();
    dati.prodotti = dati.prodotti.map((p) => (p.id === 'p-urea' ? { ...p, titoloN: null } : p));
    const f = foglio(costruisciQuadernoCompleto(dati, meta), 'fertilizzazioneMinerale');
    const prodotti = colonna(f, 'Prodotto');
    expect(prodotti).toContain('Urea');
    expect(colonna(f, 'kg N/ha')[prodotti.indexOf('Urea')]).toBe(TRATTINO);
  });

  it('totale per terreno oltre 170 kg N/ha genera la nota ZVN; entro 170 no', () => {
    const f = foglio(costruisciQuadernoCompleto(datiCompleti(), meta), 'fertilizzazioneOrganica');
    const note = colonna(f, 'Note');
    const prodotti = colonna(f, 'Prodotto');
    const totale = prodotti.indexOf(ETICHETTA_TOTALE_PER_ETTARO);
    expect(totale).toBeGreaterThan(-1);
    expect(colonna(f, 'kg N/ha')[totale]).toBe(200);
    expect(note[totale]).toBe(NOTA_ZVN);

    const sotto = datiCompleti();
    sotto.concimazioni[1].prodotti[0].quantita = 30000;
    const g = foglio(costruisciQuadernoCompleto(sotto, meta), 'fertilizzazioneOrganica');
    const iTot = colonna(g, 'Prodotto').indexOf(ETICHETTA_TOTALE_PER_ETTARO);
    expect(colonna(g, 'kg N/ha')[iTot]).toBe(150);
    expect(colonna(g, 'Note')[iTot]).not.toBe(NOTA_ZVN);
  });

  it('fertilizzante senza tipo → foglio minerale «Da indicare» e conteggio in Informazioni', () => {
    const dati = datiCompleti();
    dati.prodotti.push({ id: 'p-x', nome: 'Concime X', categoria: 'fertilizzanti', unitaMisura: 'kg' });
    dati.concimazioni.push({ id: 'c-x', data: '2026-04-01', terrenoId: 't2', superficieHa: 1, prodotti: [{ prodottoId: 'p-x', prodotto: 'Concime X', quantita: 10 }] });
    const q = costruisciQuadernoCompleto(dati, meta);
    const f = foglio(q, 'fertilizzazioneMinerale');
    const prodotti = colonna(f, 'Prodotto');
    expect(prodotti.filter((p) => p === 'Concime X')).toHaveLength(1);
    expect(colonna(f, 'Tipo')[prodotti.indexOf('Concime X')]).toBe(TIPO_CONCIME_DA_INDICARE);
    expect(colonna(foglio(q, 'fertilizzazioneOrganica'), 'Prodotto')).not.toContain('Concime X');
    const info = foglio(q, 'informazioni');
    const voce = info.righe.find((r) => String(r[0]).startsWith('Fertilizzanti senza tipo'));
    expect(voce[1]).toBe(1);
  });

  it('concimazioni dalle fonti: record fertilizzante e lavoro di concimazione senza record, senza doppioni', () => {
    const out = concimazioniDaFonti({
      recordVigneto: [{ impianto: { terrenoId: 't1', varieta: 'Sangiovese' }, trattamento: { id: 'r1', tipoTrattamento: 'fertilizzante', lavoroId: 'l1', data: '2026-03-01', prodotti: [{ prodotto: 'Urea' }] } }],
      lavori: [
        { id: 'l1', tipoLavoro: 'Concimazione meccanica a pieno campo', terrenoId: 't1', stato: 'completato' },
        { id: 'l2', tipoLavoro: 'Concimazione manuale sulla fila', terrenoId: 't2', dataInizio: '2026-04-01', stato: 'completato' }
      ],
      categoriaPerNomeTipo: {
        'concimazione meccanica a pieno campo': 'concimazione',
        'concimazione manuale sulla fila': 'concimazione'
      }
    });
    expect(out.map((c) => c.id)).toEqual(['lavoro:l1', 'lavoro:l2']);
    expect(out[0].prodotti).toHaveLength(1);
    expect(out[1].prodotti).toEqual([]);
  });

  it('concimazione senza scheda: prodotti da miscela e da movimenti, su tutte le colture', () => {
    const miscela = {
      prodotti: [
        { nome: 'Nitrato', dosePerEttaro: 10.5, unita: 'kg/ha', prodottoId: 'p-nitrato' },
        { nome: 'Urea', dosePerEttaro: 4.2, unita: 'kg/ha', prodottoId: 'p-urea' }
      ]
    };
    const fontiBase = {
      categoriaPerNomeTipo: { 'concimazione minerale': 'concimazione' }
    };
    const lavoro = {
      id: 'l-conc',
      tipoLavoro: 'Concimazione minerale',
      terrenoId: 't2',
      dataInizio: '2026-04-02',
      superficieLavorata: 2,
      miscelaPrevista: miscela,
      stato: 'completato',
      note: 'Trattamento creato da lavoro: Mais'
    };
    const daMiscela = concimazioniDaFonti({ ...fontiBase, lavori: [lavoro] });
    expect(daMiscela).toHaveLength(1);
    expect(daMiscela[0].prodotti.map((p) => p.prodotto)).toEqual(['Nitrato', 'Urea']);
    expect(daMiscela[0].prodotti[0].quantita).toBe(21);
    expect(daMiscela[0].prodotti[1].quantita).toBe(8.4);
    expect(daMiscela[0].note).toContain('Concimazione registrata dal lavoro');

    const daMovimenti = concimazioniDaFonti({
      ...fontiBase,
      lavori: [{ ...lavoro, miscelaPrevista: null }],
      movimenti: [
        { lavoroId: 'l-conc', tipo: 'uscita', prodottoId: 'p-nitrato', prodotto: 'Nitrato', quantita: 21, unitaMisura: 'kg' },
        { lavoroId: 'l-conc', tipo: 'uscita', prodottoId: 'p-urea', prodotto: 'Urea', quantita: 8.4, unitaMisura: 'kg' }
      ]
    });
    expect(daMovimenti[0].prodotti.map((p) => p.prodotto)).toEqual(['Nitrato', 'Urea']);

    ['vigneto', 'frutteto', 'seminativo', 'orticole'].forEach((fonte) => {
      const recordVuoto = { id: 'r-' + fonte, tipoTrattamento: 'fertilizzante', lavoroId: 'l-conc', data: '2026-04-02', prodotti: [], tipoLavoro: 'Concimazione minerale' };
      const fonti = {
        ...fontiBase,
        lavori: [lavoro],
        recordVigneto: fonte === 'vigneto' ? [{ trattamento: recordVuoto, impianto: { terrenoId: 't2' } }] : [],
        recordFrutteto: fonte === 'frutteto' ? [{ trattamento: recordVuoto, impianto: { terrenoId: 't2' } }] : [],
        recordSeminativo: fonte === 'seminativo' ? [recordVuoto] : [],
        recordOrticole: fonte === 'orticole' ? [recordVuoto] : []
      };
      const out = concimazioniDaFonti(fonti);
      expect(out[0].prodotti.map((p) => p.prodotto)).toEqual(['Nitrato', 'Urea']);
    });

    const q = costruisciQuadernoCompleto({
      terreni: [{ id: 't2', nome: 'Campo Basso', coltura: 'Grano', superficie: 2 }],
      concimazioni: daMiscela,
      prodotti: [
        { id: 'p-nitrato', nome: 'Nitrato', categoria: 'fertilizzanti', tipoConcime: 'minerale', titoloN: 21, unitaMisura: 'kg' },
        { id: 'p-urea', nome: 'Urea', categoria: 'fertilizzanti', tipoConcime: 'minerale', titoloN: 46, unitaMisura: 'kg' }
      ],
      magazzinoAttivo: true
    }, meta);
    const f = foglio(q, 'fertilizzazioneMinerale');
    expect(colonna(f, 'Prodotto')).toEqual(expect.arrayContaining(['Nitrato', 'Urea']));
    expect(colonna(f, 'Quantità').some((v) => String(v).includes('21'))).toBe(true);
  });
});

describe('quaderno completo — catasto, tarature, patentini', () => {
  it('catasto/PCG: valori multipli separati da virgola; terreno senza catasto → «—»', () => {
    const f = foglio(costruisciQuadernoCompleto(datiCompleti(), meta), 'eventi');
    const terreni = colonna(f, 'Terreno');
    const i1 = terreni.indexOf('Vigna Alta');
    const i2 = terreni.indexOf('Campo Basso');
    expect(colonna(f, 'Foglio')[i1]).toBe('12, 13');
    expect(colonna(f, 'Particella')[i1]).toBe('45');
    expect(colonna(f, 'Subalterno')[i1]).toBe(TRATTINO);
    expect(colonna(f, 'Codice PCG')[i1]).toBe('PCG-1');
    expect(colonna(f, 'Foglio')[i2]).toBe(TRATTINO);
    expect(colonna(f, 'Codice PCG')[i2]).toBe(TRATTINO);
    const t = foglio(costruisciQuadernoCompleto(datiCompleti(), meta), 'trattamentiColture');
    expect(colonna(t, 'Foglio')[0]).toBe('12, 13');
  });

  it('taratura: valida, scaduta, da indicare rispetto a oggi', () => {
    const f = foglio(costruisciQuadernoCompleto(datiCompleti(), meta), 'macchine');
    const nomi = colonna(f, 'Macchina / attrezzo');
    const stati = colonna(f, 'Stato');
    expect(stati[nomi.indexOf('Atomizzatore')]).toBe('Valida');
    expect(stati[nomi.indexOf('Botte vecchia')]).toBe('Scaduta');
    expect(stati[nomi.indexOf('Irroratrice nuova')]).toBe('Da indicare');
    expect(nomi).not.toContain('Trattore');
    expect(colonna(f, 'Scadenza taratura')[nomi.indexOf('Atomizzatore')]).toBe('01/01/2027');
  });

  it('patentino: valido, scaduto, da indicare rispetto a oggi', () => {
    const q = costruisciQuadernoCompleto(datiCompleti(), meta);
    const f = foglio(q, 'operatori');
    const nomi = colonna(f, 'Operatore');
    const stati = colonna(f, 'Stato');
    expect(stati[nomi.indexOf('Mario Rossi')]).toBe('Valido');
    expect(stati[nomi.indexOf('Luca Bianchi')]).toBe('Scaduto');
    expect(stati[nomi.indexOf('Anna Verdi')]).toBe('Da indicare');
    const info = foglio(q, 'informazioni');
    expect(info.righe.find((r) => r[0] === 'Patentini scaduti')[1]).toBe(1);
    expect(info.righe.find((r) => r[0] === 'Macchine con taratura scaduta')[1]).toBe(1);
  });

  it('campi Fase 3 nascosti: titoli, taratura e patentino restano «—»', () => {
    const q = costruisciQuadernoCompleto(datiCompleti({ fase3Visibile: false }), meta);
    const m = foglio(q, 'fertilizzazioneMinerale');
    colonna(m, 'Titolo N (%)').slice(0, 2).forEach((v) => expect(v).toBe(TRATTINO));
    colonna(foglio(q, 'macchine'), 'Stato').forEach((v) => expect(v).toBe('Da indicare'));
    colonna(foglio(q, 'operatori'), 'N. patentino').forEach((v) => expect(v).toBe(TRATTINO));
    colonna(foglio(q, 'trattamentiColture'), 'Patentino').forEach((v) => expect(v).toBe(TRATTINO));
  });
});

describe('quaderno completo — retrocompatibilità, periodo, stoccaggio', () => {
  it('documenti vecchi senza i nuovi campi: nessuna eccezione, nessun undefined/null/NaN', () => {
    const vecchi = {
      terreni: [{ id: 'v1', nome: 'Vecchio' }],
      lavori: [{ id: 'x', tipoLavoro: 'Potatura', terrenoId: 'v1', dataInizio: '2026-02-02' }, null, { id: 'y' }],
      attivita: [{ id: 'a', data: '2026-02-03', oreNette: 'abc' }],
      righeRegistro: [{ id: 'r', data: '2026-02-04', haRecord: false }, { id: 'r2', data: '2026-02-05', haRecord: true, prodotti: [null, {}] }],
      concimazioni: [{ data: '2026-02-06' }, { data: '2026-02-07', prodotti: [{ prodottoId: 'nessuno', quantita: 'x' }] }],
      prodotti: [{ id: 'p', categoria: 'fitofarmaci' }, { id: 'q', categoria: 'fertilizzanti', giacenza: 'n/d' }],
      movimenti: [{ prodottoId: 'p' }, { prodottoId: 'q', tipo: 'uscita', quantita: 'x', data: '2026-03-01' }, null],
      macchine: [{ id: 'm', tipoMacchina: 'attrezzo', nome: 'Atomizzatore' }, {}],
      operai: [{ id: 'o' }, null],
      irrigazioni: [{ data: '2026-05-05' }]
    };
    let q;
    expect(() => { q = costruisciQuadernoCompleto(vecchi, meta); }).not.toThrow();
    expect(() => costruisciQuadernoCompleto(undefined, undefined)).not.toThrow();
    tutteLeCelle(q).forEach((cella) => {
      expect(cella === undefined || cella === null).toBe(false);
      expect(String(cella)).not.toMatch(/undefined|null|NaN/);
    });
  });

  it('periodo: sabato e domenica dentro il periodo inclusi, fuori periodo no', () => {
    const f = foglio(costruisciQuadernoCompleto(datiCompleti(), meta), 'eventi');
    const tipi = colonna(f, 'Tipo di lavoro');
    expect(tipi).toContain('Potatura');
    expect(tipi).toContain('Falciatura Manuale');
    expect(tipi).not.toContain('Aratura');
    expect(colonna(f, 'Data')[tipi.indexOf('Potatura')]).toBe('02/05/2026');
    expect(colonna(f, 'Data')[tipi.indexOf('Falciatura Manuale')]).toBe('03/05/2026');
    const t = foglio(costruisciQuadernoCompleto(datiCompleti(), meta), 'trattamentiColture');
    expect(colonna(t, 'Data')).toEqual(['02/05/2026']);
  });

  it('irrigazione: nel registro irrigazioni con il volume, non tra trattamenti ed eventi', () => {
    const dati = datiCompleti();
    dati.righeRegistro.push(rigaRegistro({ id: 'lavoro:l-irr', tipoLavoro: 'Irrigazione a goccia', haRecord: false, prodotti: [], data: '2026-07-01' }));
    const q = costruisciQuadernoCompleto(dati, meta);
    const irr = foglio(q, 'irrigazioni');
    expect(colonna(irr, 'Tipo di irrigazione')).toEqual(['Irrigazione a goccia']);
    expect(colonna(irr, 'Volume (m³)')).toEqual([12]);
    expect(colonna(foglio(q, 'trattamentiColture'), 'Data')).toEqual(['02/05/2026']);
    expect(colonna(foglio(q, 'eventi'), 'Tipo di lavoro')).not.toContain('Irrigazione a goccia');
  });

  it('stoccaggio: giacenza iniziale + carichi − scarichi = finale', () => {
    const s = foglio(costruisciQuadernoCompleto(datiCompleti(), meta), 'stoccaggio');
    const prodotti = colonna(s, 'Prodotto');
    const i = prodotti.indexOf('Urea');
    const iniziale = colonna(s, 'Giacenza a inizio periodo')[i];
    const carichi = colonna(s, 'Carichi')[i];
    const scarichi = colonna(s, 'Scarichi')[i];
    const finale = colonna(s, 'Giacenza a fine periodo')[i];
    expect([iniziale, carichi, scarichi, finale]).toEqual([10, 100, 30, 80]);
    expect(iniziale + carichi - scarichi).toBe(finale);
    s.righe.forEach((r) => {
      const [, , ini, car, sca, fin] = r;
      expect(ini + car - sca).toBeCloseTo(fin, 6);
    });
    const movimenti = s.tabelleExtra[0];
    expect(movimenti.righe).toHaveLength(2);
    expect(movimenti.righe[1][2]).toBe('Scarico');
  });
});

describe('hub: pulsanti e gate', () => {
  it('pulsanti nascosti di default, collegati solo dietro il gate del registro UE', () => {
    const html = readFileSync(join(process.cwd(), 'modules/trattamenti/views/trattamenti-hub-standalone.html'), 'utf8');
    expect(html).toContain('id="btn-export-quaderno-excel" hidden disabled>Quaderno di campagna completo (Excel)</button>');
    expect(html).toContain('id="btn-export-quaderno-pdf" hidden disabled>Quaderno di campagna completo (PDF)</button>');
    const js = readFileSync(join(process.cwd(), 'modules/trattamenti/js/hub-trattamenti-page.js'), 'utf8');
    const gate = js.indexOf('if (!exportRegistroUeVisibile(tenant)) return;');
    expect(gate).toBeGreaterThan(-1);
    expect(js.indexOf('collegaExportQuadernoCompleto(document')).toBeGreaterThan(gate);
    expect(js).toContain('campiFase3TrattamentiVisibili(tenant)');
  });
});

describe('regressione export esistenti', () => {
  it('righeExportBase e righeExportRegistroUe: stesso output di prima', () => {
    const riga = {
      haRecord: true,
      data: '2026-05-02',
      coltura: 'Vite',
      terrenoNome: 'Vigna Alta',
      superficieTrattata: 2,
      operatore: 'Mario Rossi',
      macchinaNome: 'Atomizzatore',
      prodotti: [{ prodotto: 'Rame', numeroRegistrazione: '123', dosaggio: 2, quantita: 4, unita: 'kg', avversita: 'Peronospora', giorniCarenzaConfermata: 20 }],
      fase3: { oraTrattamento: '08:00', parcella: 'A', patentinoOperatore: 'PAT-1', dataControlloFunzionale: '2025-03-01' }
    };
    expect(righeExportRegistroUe([riga])).toEqual([{
      prodotto: 'Rame',
      numeroRegistrazione: '123',
      data: '2026-05-02',
      ora: '08:00',
      appezzamento: 'A',
      coltura: 'Vite',
      codiceColtura: '',
      bbch: '',
      superficieHa: 2,
      doseHa: 2,
      quantitaTotale: 4,
      unita: 'kg',
      avversita: 'Peronospora',
      operatore: 'Mario Rossi',
      patentino: 'PAT-1',
      macchina: 'Atomizzatore',
      controlloFunzionale: '2025-03-01',
      giorniCarenza: 20,
      note: ''
    }]);
    expect(righeExportBase([riga])).toEqual([{
      data: '2026-05-02',
      terreno: 'Vigna Alta',
      coltura: 'Vite',
      superficieHa: 2,
      operatore: 'Mario Rossi',
      prodottiUsati: '',
      macchina: 'Atomizzatore',
      note: ''
    }]);
  });
});

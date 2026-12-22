/**
 * Quaderno PR D: correzioni dopo la prova completa di Uso Reale.
 * Attesa del registro, attrezzo nella difesa, N. registrazione da Magazzino,
 * concimazioni pulite, P2O5/K2O, «In scadenza» a 30 giorni, colonne PDF intere.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  COLONNE_PDF_INTERE,
  ID_PULSANTI_EXPORT_HUB,
  TESTO_ATTESA_DATI,
  TESTO_REGISTRO_NON_DISPONIBILE,
  impostaAttesaPulsantiExport,
  layoutTabellaQuadernoPdf,
  preparaQuadernoCompleto
} from '../modules/trattamenti/js/registro-export-file.js';
import {
  ETICHETTA_TOTALE_PER_ETTARO,
  GIORNI_PREAVVISO_SCADENZA,
  STATO_TARATURA_NON_RICHIESTA,
  TIPO_CONCIME_DA_INDICARE,
  TRATTINO,
  costruisciQuadernoCompleto,
  statoPatentino,
  statoTaratura,
  tipoConcimeDaLavoro
} from '../modules/trattamenti/services/quaderno-completo-export.js';
import { concimazioniDaFonti } from '../modules/trattamenti/services/quaderno-completo-lettura.js';
import { aggregaRegistroUnico } from '../modules/trattamenti/services/registro-unico.js';

/** Lunedì 15 giugno 2026. */
const oggi = new Date(2026, 5, 15);
const periodo = { inizio: '2026-01-01', fine: '2026-12-31', etichetta: 'Anno 2026' };
const meta = { periodo, dataGenerazione: oggi, oggi };

function foglio(q, id) {
  return q.fogli.find((f) => f.id === id);
}

function colonna(f, etichetta) {
  const i = f.intestazioni.indexOf(etichetta);
  if (i < 0) throw new Error('Colonna assente: ' + etichetta);
  return f.righe.map((r) => r[i]);
}

function voceRiepilogo(q, voce) {
  const r = foglio(q, 'informazioni').righe.find((x) => x[0] === voce);
  return r ? r[1] : undefined;
}

function rigaDifesa(extra = {}) {
  return {
    id: 'lavoro:l1',
    fonte: 'vigneto',
    haRecord: true,
    coltura: 'Sangiovese',
    terrenoId: 't1',
    terrenoNome: 'Vigna alta',
    data: '2026-05-02',
    operatore: 'Mario Rossi',
    macchinaId: '',
    macchinaNome: '',
    tipoLavoro: 'Trattamento',
    prodotti: [{ prodottoId: 'p-rame', prodotto: 'Rame', quantita: 4, unita: 'kg', avversita: 'Peronospora' }],
    superficieTrattata: 3.84,
    fase3: {},
    ...extra
  };
}

const MACCHINE = [
  { id: 'tr', nome: 'Trattore', tipoMacchina: 'trattore' },
  { id: 'at', nome: 'Atomizzatore', tipoMacchina: 'attrezzo', dataControlloFunzionale: '2025-03-01', scadenzaTaratura: '2028-03-01', numeroAttestatoTaratura: 'ATT-9' }
];

describe('1. il quaderno aspetta il registro', () => {
  it('clic anticipato: il quaderno esce con la difesa letta dopo', async () => {
    let righe = [];
    const leggiRighe = vi.fn(() => righe);
    const pronto = await preparaQuadernoCompleto({
      leggiRighe,
      leggiMeta: () => ({ tenant: { ragioneSociale: 'Uso Reale' }, periodo }),
      attendiDati: () => new Promise((resolve) => setTimeout(() => {
        righe = [rigaDifesa()];
        resolve();
      }, 10)),
      lettrici: {},
      fase3Visibile: true
    });
    expect(leggiRighe).toHaveBeenCalledTimes(1);
    expect(colonna(foglio(pronto.quaderno, 'trattamentiColture'), 'Prodotto')).toEqual(['Rame']);
    expect(pronto.intestazione.nomeFile).toBe('quaderno-di-campagna-uso-reale-anno-2026');
  });

  it('registro non letto: nessun quaderno e avviso', async () => {
    const onAvviso = vi.fn();
    const leggiRighe = vi.fn(() => []);
    const errore = vi.spyOn(console, 'error').mockImplementation(() => {});
    const pronto = await preparaQuadernoCompleto({
      leggiRighe,
      attendiDati: () => Promise.reject(new Error('giù')),
      lettrici: {},
      onAvviso
    });
    errore.mockRestore();
    expect(pronto).toBeNull();
    expect(leggiRighe).not.toHaveBeenCalled();
    expect(onAvviso).toHaveBeenCalledWith(TESTO_REGISTRO_NON_DISPONIBILE, 'error');
  });

  it('pulsanti disattivati con «Caricamento dati in corso…», poi testo originale', () => {
    const elementi = new Map(ID_PULSANTI_EXPORT_HUB.map((id) => [id, {
      textContent: 'Testo ' + id,
      disabled: false,
      title: '',
      dataset: {},
      removeAttribute(nome) { this[nome] = ''; }
    }]));
    const doc = { getElementById: (id) => elementi.get(id) || null };
    impostaAttesaPulsantiExport(doc, true);
    elementi.forEach((el) => {
      expect(el.disabled).toBe(true);
      expect(el.textContent).toBe(TESTO_ATTESA_DATI);
    });
    impostaAttesaPulsantiExport(doc, false);
    elementi.forEach((el, id) => {
      expect(el.disabled).toBe(false);
      expect(el.textContent).toBe('Testo ' + id);
    });
  });

  it('hub: pulsanti in attesa prima del collegamento, liberi solo dopo la lettura del registro', () => {
    const js = readFileSync(join(process.cwd(), 'modules/trattamenti/js/hub-trattamenti-page.js'), 'utf8');
    expect(js).toContain('attendiDati: attendiRegistro');
    const attesa = js.indexOf('impostaAttesaPulsantiExport(document, true)');
    const collega = js.indexOf('collegaExportRegistro(document');
    expect(attesa).toBeGreaterThan(-1);
    expect(attesa).toBeLessThan(collega);
    const lettura = js.indexOf('tutteLeRighe = await risolviOperatoriHub(await leggiRegistroUnico())');
    const risolto = js.indexOf('registroPronto.risolvi(letto)');
    expect(risolto).toBeGreaterThan(lettura);
    expect(js.indexOf('fineAttesaExport();', risolto)).toBeGreaterThan(risolto);
  });
});

describe('2. trattore + atomizzatore nella difesa', () => {
  const fonti = {
    lavori: [
      { id: 'l1', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-05-02', macchinaId: 'tr', attrezzoId: 'at', stato: 'completato' },
      { id: 'l2', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-05-09', macchinaId: 'tr', attrezzoId: 'at', stato: 'completato' }
    ],
    macchine: MACCHINE,
    categoriaPerNomeTipo: { trattamento: 'trattamenti' },
    recordVigneto: [{
      impianto: { terrenoId: 't1', varieta: 'Sangiovese' },
      trattamento: { id: 'r1', lavoroId: 'l1', data: '2026-05-02', prodotti: [{ prodotto: 'Rame', quantita: 2, unita: 'kg' }] }
    }]
  };

  it('registro unico: nome «Trattore + Atomizzatore», controllo funzionale dell\'atomizzatore', () => {
    const righe = aggregaRegistroUnico(fonti);
    expect(righe).toHaveLength(2);
    righe.forEach((r) => {
      expect(r.macchinaNome).toBe('Trattore + Atomizzatore');
      expect(r.attrezzoId).toBe('at');
      expect(r.attrezzoNome).toBe('Atomizzatore');
      expect(r.fase3.dataControlloFunzionale).toBe('2025-03-01');
    });
  });

  it('irroratrice semovente senza attrezzo: controllo della macchina principale', () => {
    const [riga] = aggregaRegistroUnico({
      lavori: [{ id: 'l3', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-05-02', macchinaId: 'sem', stato: 'completato' }],
      macchine: [{ id: 'sem', nome: 'Semovente', tipoMacchina: 'trattore', dataControlloFunzionale: '2025-06-01' }],
      categoriaPerNomeTipo: { trattamento: 'trattamenti' }
    });
    expect(riga.macchinaNome).toBe('Semovente');
    expect(riga.fase3.dataControlloFunzionale).toBe('2025-06-01');
  });

  it('quaderno: difesa con entrambi, tutti e due in «Macchine e tarature», trattore «Non richiesta»', () => {
    const q = costruisciQuadernoCompleto({
      righeRegistro: aggregaRegistroUnico(fonti),
      macchine: MACCHINE,
      terreni: [{ id: 't1', nome: 'Vigna alta', superficie: 3.84 }],
      fase3Visibile: true
    }, meta);
    const difesa = foglio(q, 'trattamentiColture');
    colonna(difesa, 'Macchina').forEach((v) => expect(v).toBe('Trattore + Atomizzatore'));
    colonna(difesa, 'Controllo funzionale').forEach((v) => expect(v).toBe('01/03/2025'));
    const macchine = foglio(q, 'macchine');
    const nomi = colonna(macchine, 'Macchina / attrezzo');
    const stati = colonna(macchine, 'Stato');
    expect(nomi).toEqual(['Atomizzatore', 'Trattore']);
    expect(stati[nomi.indexOf('Trattore')]).toBe(STATO_TARATURA_NON_RICHIESTA);
    expect(stati[nomi.indexOf('Atomizzatore')]).toBe('Valida');
  });
});

describe('3. numero di registrazione dal Magazzino', () => {
  const prodotti = [
    { id: 'p-karate', nome: 'KARATE ZEON 1.5', categoria: 'fitofarmaci', numeroRegistrazione: '11015' },
    { id: 'p-thio', nome: 'Thiovit', categoria: 'fitofarmaci', numeroRegistrazione: '99999' },
    { id: 'p-rame', nome: 'Rame', categoria: 'fitofarmaci' }
  ];

  it('completa dall\'anagrafica solo se la riga non lo ha; conta i prodotti senza numero', () => {
    const q = costruisciQuadernoCompleto({
      righeRegistro: [
        rigaDifesa({ id: 'a', prodotti: [{ prodottoId: 'p-karate', prodotto: 'KARATE ZEON 1.5', quantita: 1, unita: 'L' }] }),
        rigaDifesa({ id: 'b', data: '2026-05-10', prodotti: [{ prodottoId: 'p-thio', prodotto: 'Thiovit', numeroRegistrazione: '12345', quantita: 1, unita: 'kg' }] }),
        rigaDifesa({ id: 'c', data: '2026-05-20' }),
        rigaDifesa({ id: 'd', data: '2026-05-30' })
      ],
      prodotti,
      fase3Visibile: true
    }, meta);
    const f = foglio(q, 'trattamentiColture');
    const nomi = colonna(f, 'Prodotto');
    const numeri = colonna(f, 'N. registrazione');
    expect(numeri[nomi.indexOf('KARATE ZEON 1.5')]).toBe('11015');
    expect(numeri[nomi.indexOf('Thiovit')]).toBe('12345');
    expect(numeri[nomi.indexOf('Rame')]).toBe(TRATTINO);
    expect(voceRiepilogo(q, 'Prodotti di difesa senza numero di registrazione')).toBe(1);
  });
});

describe('4. concimazioni', () => {
  const terreni = [{ id: 't1', nome: 'Vigna alta', superficie: 3.84 }];
  const prodotti = [
    { id: 'p-npk', nome: 'NPK 15-15-15', categoria: 'fertilizzanti', tipoConcime: 'minerale', titoloN: 15, titoloP2O5: 15, titoloK2O: 15, unitaMisura: 'kg' },
    { id: 'p-x', nome: 'Concime X', categoria: 'fertilizzanti', unitaMisura: 'kg' }
  ];
  const npk = { id: 'c-npk', data: '2026-03-10', terrenoId: 't1', superficieHa: 3.84, prodotti: [{ prodottoId: 'p-npk', prodotto: 'NPK 15-15-15', quantita: 1152 }] };

  it('la riga prodotto vuota non conta e non crea «Da indicare»', () => {
    const conVuota = Object.assign({}, npk, {
      prodotti: npk.prodotti.concat([{ prodottoId: null, prodotto: '', dosaggio: null, unitaDosaggio: null, quantita: null, costo: 0 }])
    });
    const q = costruisciQuadernoCompleto({ terreni, prodotti, concimazioni: [conVuota], fase3Visibile: true }, meta);
    const f = foglio(q, 'fertilizzazioneMinerale');
    expect(colonna(f, 'Prodotto')).toEqual(['NPK 15-15-15', ETICHETTA_TOTALE_PER_ETTARO]);
    expect(voceRiepilogo(q, 'Concimazioni')).toBe(1);
    expect(voceRiepilogo(q, 'Fertilizzanti senza tipo (organico o minerale da indicare)')).toBe(0);
  });

  it('kg P2O5/ha e K2O/ha: 1152 kg di NPK 15-15-15 su 3,84 ha = 45 ciascuno, anche nel totale', () => {
    const f = foglio(costruisciQuadernoCompleto({ terreni, prodotti, concimazioni: [npk], fase3Visibile: true }, meta), 'fertilizzazioneMinerale');
    ['kg N/ha', 'kg P2O5/ha', 'kg K2O/ha'].forEach((etichetta) => {
      expect(colonna(f, etichetta)).toEqual([45, 45]);
    });
  });

  it('lavoro «Concimazione organica» senza prodotto: foglio organico con la superficie del terreno', () => {
    const [letta] = concimazioniDaFonti({
      lavori: [{ id: 'l-org', tipoLavoro: 'Concimazione organica', terrenoId: 't1', dataInizio: '2026-02-01', stato: 'completato' }],
      categoriaPerNomeTipo: { 'concimazione organica': 'concimazione' }
    });
    expect(letta.tipoLavoro).toBe('Concimazione organica');
    expect(letta.superficieHa).toBeNull();
    const q = costruisciQuadernoCompleto({ terreni, prodotti, concimazioni: [letta, npk], fase3Visibile: true }, meta);
    const organica = foglio(q, 'fertilizzazioneOrganica');
    expect(colonna(organica, 'Prodotto')[0]).toBe(TRATTINO);
    expect(colonna(organica, 'Superficie (ha)')[0]).toBe(3.84);
    expect(colonna(foglio(q, 'fertilizzazioneMinerale'), 'Prodotto')).not.toContain(TRATTINO);
    expect(voceRiepilogo(q, 'Fertilizzanti senza tipo (organico o minerale da indicare)')).toBe(0);
  });

  it('senza superficie né sul lavoro né sul terreno resta «—»', () => {
    const q = costruisciQuadernoCompleto({
      terreni: [{ id: 't9', nome: 'Senza misura' }],
      concimazioni: [{ id: 'c', data: '2026-02-01', terrenoId: 't9', superficieHa: 0, tipoLavoro: 'Concimazione organica', prodotti: [] }]
    }, meta);
    expect(colonna(foglio(q, 'fertilizzazioneOrganica'), 'Superficie (ha)')[0]).toBe(TRATTINO);
  });

  it('tipo dal lavoro; i «Da indicare» in coda al foglio minerale, con il tipo scritto', () => {
    expect(tipoConcimeDaLavoro('Concimazione organica')).toBe('organico');
    expect(tipoConcimeDaLavoro('Concimazione minerale a spaglio')).toBe('minerale');
    expect(tipoConcimeDaLavoro('Concimazione meccanica a pieno campo')).toBeNull();
    const senzaTipo = { id: 'c-x', data: '2026-01-05', terrenoId: 't1', superficieHa: 1, prodotti: [{ prodottoId: 'p-x', prodotto: 'Concime X', quantita: 10 }] };
    const f = foglio(costruisciQuadernoCompleto({ terreni, prodotti, concimazioni: [senzaTipo, npk], fase3Visibile: true }, meta), 'fertilizzazioneMinerale');
    const nomi = colonna(f, 'Prodotto');
    expect(nomi.indexOf('NPK 15-15-15')).toBeLessThan(nomi.indexOf('Concime X'));
    expect(colonna(f, 'Tipo')[nomi.indexOf('Concime X')]).toBe(TIPO_CONCIME_DA_INDICARE);
  });
});

describe('5. «In scadenza» entro 30 giorni', () => {
  const giorno = (n) => {
    const d = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() + n);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };

  it('soglia unica di 30 giorni di calendario, sabato e domenica inclusi', () => {
    expect(GIORNI_PREAVVISO_SCADENZA).toBe(30);
    expect(new Date(giorno(19)).getUTCDay()).toBe(6);
    expect(new Date(giorno(20)).getUTCDay()).toBe(0);
    const p = (n) => statoPatentino({ numeroPatentino: 'P', scadenzaPatentino: giorno(n) }, oggi);
    expect(p(19)).toBe('In scadenza');
    expect(p(20)).toBe('In scadenza');
    expect(p(30)).toBe('In scadenza');
    expect(p(31)).toBe('Valido');
    expect(p(0)).toBe('In scadenza');
    expect(p(-1)).toBe('Scaduto');
    const t = (n) => statoTaratura({ scadenzaTaratura: giorno(n) }, oggi);
    expect(t(19)).toBe('In scadenza');
    expect(t(31)).toBe('Valida');
    expect(t(-1)).toBe('Scaduta');
  });

  it('riepilogo: patentini e tarature in scadenza, «Sementi conciate (interventi)»', () => {
    const q = costruisciQuadernoCompleto({
      righeRegistro: [rigaDifesa({ operatore: 'Giulia Neri', macchinaId: 'at' })],
      macchine: [{ id: 'at', nome: 'Atomizzatore', tipoMacchina: 'attrezzo', scadenzaTaratura: giorno(10) }],
      operai: [
        { id: 'g', nome: 'Giulia Neri', numeroPatentino: 'PAT-G', scadenzaPatentino: giorno(19) },
        { id: 'm', nome: 'Mario Rossi', numeroPatentino: 'PAT-M', scadenzaPatentino: giorno(31) }
      ],
      fase3Visibile: true
    }, meta);
    const op = foglio(q, 'operatori');
    expect(colonna(op, 'Stato')[colonna(op, 'Operatore').indexOf('Giulia Neri')]).toBe('In scadenza');
    expect(colonna(op, 'Stato')[colonna(op, 'Operatore').indexOf('Mario Rossi')]).toBe('Valido');
    expect(voceRiepilogo(q, 'Patentini in scadenza entro 30 giorni')).toBe(1);
    expect(voceRiepilogo(q, 'Tarature in scadenza entro 30 giorni')).toBe(1);
    expect(voceRiepilogo(q, 'Sementi conciate (interventi)')).toBe(0);
    expect(voceRiepilogo(q, 'Conce delle sementi')).toBeUndefined();
  });
});

describe('6. PDF: codici interi, a capo solo tra le parole', () => {
  /** Misura finta proporzionale al corpo del carattere. */
  function docFinto(fattore) {
    return {
      size: 7,
      setFont() {},
      setFontSize(s) { this.size = s; },
      getTextWidth(s) { return String(s).length * this.size * fattore; }
    };
  }

  it('colonne codice almeno larghe quanto il codice; «Sangiovese» e «Peronospora» intere', () => {
    const q = costruisciQuadernoCompleto({
      terreni: [{ id: 't1', nome: 'Vigna alta', foglio: '12', particella: '345', idPcg: 'PCG-IT-0012345678' }],
      righeRegistro: [rigaDifesa({
        prodotti: [{ prodottoId: 'p-k', prodotto: 'KARATE ZEON 1.5', numeroRegistrazione: '11015', quantita: 1, unita: 'L', avversita: 'Peronospora' }],
        fase3: { patentinoOperatore: 'PAT-0099887766', codiceColturaEppo: 'VITVI' }
      })],
      fase3Visibile: true
    }, meta);
    const f = foglio(q, 'trattamentiColture');
    const doc = docFinto(0.15);
    const layout = layoutTabellaQuadernoPdf(doc, f.intestazioni, f.righe, 277, f.colonne);
    expect(layout.compresso).toBe(false);
    doc.setFontSize(layout.fontSize);
    f.colonne.forEach((c, i) => {
      if (COLONNE_PDF_INTERE.indexOf(c.id) < 0) return;
      const codice = String(f.righe[0][i]);
      expect(layout.colW[i] - 1.5).toBeGreaterThanOrEqual(doc.getTextWidth(codice));
    });
    const iColtura = f.colonne.findIndex((c) => c.id === 'coltura');
    const iAvversita = f.colonne.findIndex((c) => c.id === 'avversita');
    expect(layout.colW[iColtura] - 1.5).toBeGreaterThanOrEqual(doc.getTextWidth('Sangiovese'));
    expect(layout.colW[iAvversita] - 1.5).toBeGreaterThanOrEqual(doc.getTextWidth('Peronospora'));
  });

  it('se i minimi non entrano con il 7, prova con il 6 prima di comprimere', () => {
    const colonne = [{ id: 'idPcg', etichetta: 'PCG' }, { id: 'foglio', etichetta: 'Foglio' }];
    const codice = 'X'.repeat(36);
    const layout = layoutTabellaQuadernoPdf(docFinto(0.2), ['PCG', 'Foglio'], [[codice, codice]], 100, colonne);
    expect(layout.fontSize).toBe(6);
    expect(layout.compresso).toBe(false);
  });
});

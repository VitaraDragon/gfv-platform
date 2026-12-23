/**
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  chiediSalvaComunque,
  htmlBannerConformita,
  htmlPallinoCampo,
  htmlRiepilogoConformita,
  htmlSemaforoConformita,
  notaDoseEtichettaDaEsito,
  trovaRegistrazionePerNome,
  valutaConformitaEtichetta,
  valutaConformitaRecord,
  valutaConformitaTrattamento,
  parolaConformita,
  specUnita
} from '../shared/js/registro-trattamenti-conformita.js';
import { unitaBreveDose } from '../shared/js/registro-trattamenti.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const folpan = JSON.parse(readFileSync(path.join(root, 'shared/data/fitofarmaci-etichette/per-registrazione/008601.json'), 'utf8'));
const vocabolario = JSON.parse(readFileSync(path.join(root, 'shared/data/fitofarmaci-etichette/colture-vocabolario.json'), 'utf8'));
const vino = folpan.righe.find((riga) => riga.id === '008601-00137');
const tavola = folpan.righe.find((riga) => riga.id === '008601-00144');

function giorno(iso) {
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function fraGiorni(iso, n) {
  const d = giorno(iso);
  d.setDate(d.getDate() + n);
  return d;
}

function riga(over = {}) {
  return {
    prodottoId: 'folpan',
    prodotto: 'FOLPAN 80 WDG',
    dosaggio: 1.4,
    unitaDosaggio: 'kg',
    avversita: 'Peronospora (Plasmopara viticola)',
    riferimentoRiga: {
      nomeProdotto: 'FOLPAN 80 WDG',
      numeroRegistrazione: '008601',
      colturaScheda: 'vite da vino'
    },
    ...over
  };
}

function trattamento(over = {}) {
  return {
    id: 'corrente',
    data: giorno('2026-08-01'),
    terrenoId: 't1',
    specieUsata: 'vite da vino',
    acquaEttolitriPerEttaro: null,
    ...over
  };
}

function precedenti(n, ultimoIso) {
  const ultimo = giorno(ultimoIso || '2026-01-10');
  return Array.from({ length: n }, (_, i) => {
    const data = new Date(ultimo.getFullYear(), ultimo.getMonth(), ultimo.getDate() - (n - 1 - i));
    return {
      id: 'p' + i,
      data,
      terrenoId: 't1',
      prodottoId: 'folpan',
      nome: 'FOLPAN 80 WDG'
    };
  });
}

function valuta(over = {}) {
  return valutaConformitaEtichetta({
    trattamento: over.trattamento || trattamento(),
    riga: over.riga || riga(),
    rigaEtichetta: Object.prototype.hasOwnProperty.call(over, 'rigaEtichetta') ? over.rigaEtichetta : vino,
    scheda: Object.prototype.hasOwnProperty.call(over, 'scheda') ? over.scheda : folpan,
    vocabolario,
    statoProdotto: over.statoProdotto || null,
    precedenti: over.precedenti || [],
    dataRaccolta: over.dataRaccolta || null,
    oggi: over.oggi || giorno('2026-11-21')
  });
}

function senzaConsiglio(esito) {
  (esito.motivi || []).forEach((m) => {
    expect(m.testo).not.toMatch(/\b(usa|riduci|aumenta|consigliat)/i);
  });
}

describe('conformità etichetta FOLPAN', () => {
  it('1,4 kg/ha è verde con i controlli disponibili', () => {
    const esito = valuta();
    expect(esito.colore).toBe('verde');
    expect(esito.motivi.some((m) => m.colore === 'rosso' || m.colore === 'giallo' || m.colore === 'grigio')).toBe(false);
    senzaConsiglio(esito);
  });

  it('2 kg/ha è rosso e riporta l\'intervallo, senza consigliare una dose', () => {
    const esito = valuta({ riga: riga({ dosaggio: 2 }) });
    expect(esito.colore).toBe('rosso');
    const testo = esito.motivi.find((m) => m.codice === 'dose_fuori').testo;
    expect(testo).toBe("Dose 2 kg/ha fuori dall'intervallo d'etichetta (1,25–1,5 kg/ha)");
    senzaConsiglio(esito);
  });

  it('1400 g/ha è verde dopo la conversione', () => {
    const esito = valuta({ riga: riga({ dosaggio: 1400, unitaDosaggio: 'g' }) });
    expect(esito.colore).toBe('verde');
  });

  it('kg contro l/ha resta grigio', () => {
    const esito = valuta({ riga: riga({ dosaggio: 1.4, unitaDosaggio: 'l' }) });
    expect(esito.colore).toBe('grigio');
    expect(esito.motivi.some((m) => /unità diverse/i.test(m.testo))).toBe(true);
  });

  it('1,4 kg/ha con 10 hl/ha è verde; con 5 hl/ha resta verde (g/hl solo informativo)', () => {
    const verde = valuta({ trattamento: trattamento({ acquaEttolitriPerEttaro: 10 }) });
    expect(verde.colore).toBe('verde');
    expect(verde.motivi.some((m) => m.codice === 'dose_hl_fuori' || m.codice === 'dose_hl_info')).toBe(false);
    const conPocaAcqua = valuta({ trattamento: trattamento({ acquaEttolitriPerEttaro: 5 }) });
    expect(conPocaAcqua.colore).toBe('verde');
    const motivoHl = conPocaAcqua.motivi.find((m) => m.codice === 'dose_hl_info');
    expect(motivoHl).toBeTruthy();
    expect(motivoHl.colore).toBeNull();
    expect(motivoHl.testo).toContain('più concentrata');
    expect(motivoHl.testo).toContain('280 g/hl');
    expect(motivoHl.testo).toContain('dose per ettaro è quella dell\'etichetta');
  });

  it('1,25 kg/ha con 2 hl/ha (Sabbie Gialle): verde con nota 625 g/hl', () => {
    const esito = valuta({
      riga: riga({ dosaggio: 1.25 }),
      trattamento: trattamento({ acquaEttolitriPerEttaro: 2 })
    });
    expect(esito.colore).toBe('verde');
    const info = esito.motivi.find((m) => m.codice === 'dose_hl_info');
    expect(info.colore).toBeNull();
    expect(info.testo).toContain('2 hl/ha');
    expect(info.testo).toContain('625 g/hl');
    expect(info.testo).toContain('più concentrata');
  });

  it('1,6 kg/ha fuori dose resta rosso; sola dose/hl fuori range è rosso', () => {
    const fuoriHa = valuta({
      riga: riga({ dosaggio: 1.6 }),
      trattamento: trattamento({ acquaEttolitriPerEttaro: 2 })
    });
    expect(fuoriHa.colore).toBe('rosso');
    expect(fuoriHa.motivi.some((m) => m.codice === 'dose_fuori')).toBe(true);
    expect(fuoriHa.motivi.some((m) => m.codice === 'dose_hl_fuori' && m.colore === 'rosso')).toBe(false);

    const soloHl = {
      id: 'solo-hl',
      coltura: 'VITE',
      colture: ['vite da vino'],
      avversita: 'Peronospora (Plasmopara viticola)',
      dose_ha: [],
      dose_hl: [{ min: 125, max: 150, unita: 'g/hl' }],
      carenza: [],
      max_trattamenti: [],
      intervallo_giorni: []
    };
    const rossoHl = valutaConformitaEtichetta({
      trattamento: trattamento({ acquaEttolitriPerEttaro: 2 }),
      riga: riga({ dosaggio: 1.25 }),
      rigaEtichetta: soloHl,
      scheda: { ...folpan, righe: [soloHl] },
      vocabolario,
      oggi: giorno('2026-11-21'),
      controlli: { carenza: false, massimo: false, intervallo: false }
    });
    expect(rossoHl.colore).toBe('rosso');
    expect(rossoHl.motivi.find((m) => m.codice === 'dose_hl_fuori').colore).toBe('rosso');
  });

  it('carenza: 20 giorni rosso, 30 verde, senza vendemmia solo il motivo informativo', () => {
    const rosso = valuta({ dataRaccolta: giorno('2026-08-21') });
    expect(rosso.colore).toBe('rosso');
    expect(rosso.motivi.find((m) => m.codice === 'carenza_non_rispettata').testo)
      .toBe('Carenza non rispettata: raccolta il 21/08/2026, 20 giorni dopo il trattamento; in etichetta 28 giorni');
    const verde = valuta({ dataRaccolta: giorno('2026-08-31') });
    expect(verde.colore).toBe('verde');
    const senza = valuta();
    expect(senza.colore).toBe('verde');
    expect(senza.motivi.some((m) => m.colore === 'rosso')).toBe(false);
    const info = senza.motivi.find((m) => m.codice === 'carenza_non_verificabile');
    expect(info).toBeTruthy();
    expect(info.testo).toContain('non verificabile');
    expect(info.testo).toContain('29/08/2026');
  });

  it('11° trattamento nell\'anno è rosso', () => {
    const esito = valuta({
      trattamento: trattamento({ data: giorno('2026-06-15') }),
      precedenti: precedenti(10, '2026-06-01')
    });
    expect(esito.colore).toBe('rosso');
    expect(esito.motivi.find((m) => m.codice === 'troppi_trattamenti').testo)
      .toContain("11° trattamento nell'anno: in etichetta al massimo 10 all'anno");
  });

  it('vite da tavola al 5° trattamento è rosso e segnala il periodo non indicato', () => {
    const esito = valuta({
      riga: riga({
        riferimentoRiga: { nomeProdotto: 'FOLPAN 80 WDG', numeroRegistrazione: '008601', colturaScheda: 'vite da tavola' }
      }),
      rigaEtichetta: tavola,
      trattamento: trattamento({ data: giorno('2026-06-15'), specieUsata: 'vite da tavola' }),
      precedenti: precedenti(4, '2026-06-01')
    });
    expect(esito.colore).toBe('rosso');
    const testo = esito.motivi.find((m) => m.codice === 'troppi_trattamenti').testo;
    expect(testo).toContain('5° trattamento');
    expect(testo).toContain('4');
    expect(testo).toContain('periodo non indicato');
  });

  it('intervallo di 5 giorni è rosso', () => {
    const esito = valuta({
      trattamento: trattamento({ data: giorno('2026-06-15') }),
      precedenti: precedenti(1, '2026-06-10')
    });
    expect(esito.colore).toBe('rosso');
    expect(esito.motivi.find((m) => m.codice === 'intervallo_corto').testo)
      .toBe('Passaggio a 5 giorni dal precedente: in etichetta almeno 7');
  });

  it('revocato prima del trattamento è rosso; revocato dopo non lo è', () => {
    const prima = valuta({
      trattamento: trattamento({ data: giorno('2026-05-10') }),
      statoProdotto: { stato: 'Revocato', dataDecorrenzaRevoca: '2026-03-01' }
    });
    expect(prima.colore).toBe('rosso');
    expect(prima.motivi.find((m) => m.codice === 'prodotto_revocato').testo)
      .toBe('Prodotto revocato dal 01/03/2026: il trattamento è del 10/05/2026');
    const dopo = valuta({
      trattamento: trattamento({ data: giorno('2026-05-10') }),
      statoProdotto: { stato: 'Revocato', dataDecorrenzaRevoca: '2026-06-01' }
    });
    expect(dopo.colore).not.toBe('rosso');
    expect(dopo.motivi.some((m) => m.codice === 'revoca_successiva')).toBe(true);
  });

  it('autorizzato ma già scaduto alla data del trattamento è rosso', () => {
    const esito = valuta({
      trattamento: trattamento({ data: giorno('2026-05-10') }),
      statoProdotto: { stato: 'Autorizzato', dataScadenzaAutorizzazione: '2026-01-31' }
    });
    expect(esito.colore).toBe('rosso');
    expect(esito.motivi.some((m) => m.codice === 'autorizzazione_scaduta')).toBe(true);
  });

  it('scadenza tra 60 giorni è gialla; tra 120 resta verde', () => {
    const oggi = giorno('2026-11-21');
    const vicina = valuta({
      oggi,
      statoProdotto: { stato: 'Autorizzato', dataScadenzaAutorizzazione: fraGiorni('2026-11-21', 60) }
    });
    expect(vicina.colore).toBe('giallo');
    expect(vicina.motivi.find((m) => m.codice === 'scadenza_vicina').testo).toMatch(/Autorizzazione in scadenza il \d{2}\/\d{2}\/\d{4}/);
    const lontana = valuta({
      oggi,
      statoProdotto: { stato: 'Autorizzato', dataScadenzaAutorizzazione: fraGiorni('2026-11-21', 120) }
    });
    expect(lontana.colore).toBe('verde');
  });

  it('deroga e smaltimento con dati finti sono gialli; senza quei campi non scatta il giallo', () => {
    const deroga = valuta({
      statoProdotto: { stato: 'Autorizzato', deroga: { fino: '2027-06-01', testo: 'art. 53' } }
    });
    expect(deroga.colore).toBe('giallo');
    expect(deroga.motivi.find((m) => m.codice === 'deroga').testo).toContain('art. 53');
    const senzaDeroga = valuta({ statoProdotto: { stato: 'Autorizzato' } });
    expect(senzaDeroga.motivi.some((m) => m.codice === 'deroga' || m.codice === 'smaltimento')).toBe(false);
    const scorte = valuta({
      trattamento: trattamento({ data: giorno('2026-05-10') }),
      statoProdotto: {
        stato: 'Revocato',
        dataDecorrenzaRevoca: '2026-03-01',
        smaltimentoScorteFino: '2026-12-31'
      }
    });
    expect(scorte.colore).toBe('giallo');
    expect(scorte.motivi.some((m) => m.codice === 'prodotto_revocato')).toBe(false);
    expect(scorte.motivi.some((m) => m.codice === 'smaltimento')).toBe(true);
    const senzaScorte = valuta({
      trattamento: trattamento({ data: giorno('2026-05-10') }),
      statoProdotto: { stato: 'Revocato', dataDecorrenzaRevoca: '2026-03-01' }
    });
    expect(senzaScorte.colore).toBe('rosso');
    senzaConsiglio(deroga);
    senzaConsiglio(scorte);
  });

  it('senza file, coltura non estratta e righe ambigue sono grigi; coltura assente e avversità Altra sono rossi', () => {
    const senzaFile = valutaConformitaEtichetta({
      trattamento: trattamento(),
      riga: riga(),
      scheda: null
    });
    expect(senzaFile.colore).toBe('grigio');

    const nonEstratta = valutaConformitaEtichetta({
      trattamento: trattamento(),
      riga: riga(),
      scheda: { righe: [], colture_non_estratte: ['vite da vino'] },
      vocabolario
    });
    expect(nonEstratta.colore).toBe('grigio');
    expect(nonEstratta.motivi.some((m) => m.codice === 'coltura_non_estratta')).toBe(true);

    const generica = valutaConformitaEtichetta({
      trattamento: trattamento({ specieUsata: 'pomodoro' }),
      riga: riga({
        specieUsata: 'pomodoro',
        avversita: '',
        riferimentoRiga: {
          nomeProdotto: 'TIOVIT JET',
          numeroRegistrazione: '002923',
          colturaScheda: 'pomodoro'
        }
      }),
      scheda: {
        righe: [{
          id: 'o',
          coltura: 'Ortaggi',
          colture: ['ortaggi'],
          gruppo: 'ortaggi',
          avversita: 'oidio',
          ambiente: ['pieno campo'],
          dose_ha: [{ min: 1, max: 1, unita: 'kg/ha' }]
        }],
        colture_non_estratte: []
      },
      vocabolario
    });
    expect(generica.colore).toBe('grigio');
    expect(generica.motivi.some((m) => m.codice === 'coltura_generica')).toBe(true);
    expect(generica.motivi.find((m) => m.codice === 'coltura_generica').testo).toMatch(/ortaggi in generale/i);

    const assente = valutaConformitaEtichetta({
      trattamento: trattamento(),
      riga: riga(),
      scheda: { righe: [], colture_non_estratte: [] },
      vocabolario
    });
    expect(assente.colore).toBe('rosso');
    expect(assente.motivi.find((m) => m.codice === 'coltura_assente').testo).toBe('In etichetta non trovo questa coltura');

    const altra = valutaConformitaEtichetta({
      trattamento: trattamento(),
      riga: riga({ avversita: 'Altra' }),
      scheda: folpan,
      vocabolario
    });
    expect(altra.colore).toBe('rosso');
    expect(altra.motivi.some((m) => m.codice === 'avversita_altra')).toBe(true);

    const ambigua = valutaConformitaEtichetta({
      trattamento: trattamento(),
      riga: riga({ avversita: '' }),
      scheda: {
        righe: [
          { id: 'a', colture: ['vite da vino'], avversita: 'Peronospora', dose_ha: [{ min: 1, max: 2, unita: 'kg/ha' }] },
          { id: 'b', colture: ['vite da vino'], avversita: 'Oidio', dose_ha: [{ min: 3, max: 4, unita: 'kg/ha' }] }
        ],
        colture_non_estratte: []
      },
      vocabolario
    });
    expect(ambigua.colore).toBe('rosso');
    expect(ambigua.motivi.find((m) => m.codice === 'riga_ambigua').testo).toContain("Più righe d'etichetta possibili: scegli l'avversità");
    expect(ambigua.motivi.some((m) => m.codice === 'dose_fuori' && /Oidio/.test(m.testo))).toBe(true);
  });

  it('la miscela prende il colore peggiore', () => {
    const esito = valutaConformitaTrattamento({
      trattamento: trattamento(),
      righe: [riga(), riga({ dosaggio: 2, prodotto: 'FOLPAN 80 WDG' })],
      rigaEtichetta: vino,
      scheda: folpan,
      oggi: giorno('2026-11-21')
    });
    expect(esito.colore).toBe('rosso');
    expect(esito.motivi.some((m) => m.codice === 'dose_fuori')).toBe(true);
  });

  it('unità «-» prende kg/ha dall\'etichetta: 1,4 è verde, 2 è rosso su ha e hl', () => {
    const base = {
      scheda: folpan,
      vocabolario,
      rigaEtichetta: undefined,
      trattamento: trattamento({ acquaEttolitriPerEttaro: 10, specieUsata: 'vite da vino' })
    };
    const verde = valutaConformitaEtichetta({
      ...base,
      riga: riga({ dosaggio: 1.4, unitaDosaggio: '-' })
    });
    expect(verde.colore).toBe('verde');
    expect(verde.motivi.some((m) => /unit[aà] presa dall'etichetta: kg\/ha/i.test(m.testo))).toBe(true);
    expect(htmlBannerConformita(verde)).toContain("Conforme all'etichetta");
    const rosso = valutaConformitaEtichetta({
      ...base,
      riga: riga({ dosaggio: 2, unitaDosaggio: '-' })
    });
    expect(rosso.colore).toBe('rosso');
    expect(rosso.motivi.find((m) => m.codice === 'dose_fuori').testo).toContain('1,25–1,5 kg/ha');
    // Con dose/ha in etichetta i g/hl non colorano: il rosso viene dalla dose/ha.
    expect(rosso.motivi.some((m) => m.codice === 'dose_hl_fuori' && m.colore === 'rosso')).toBe(false);
    senzaConsiglio(rosso);
  });

  it('senza avversità e con dosi diverse controlla ogni avversità', () => {
    const esito = valutaConformitaEtichetta({
      trattamento: trattamento({ acquaEttolitriPerEttaro: 10, specieUsata: 'vite da vino' }),
      riga: riga({ dosaggio: 2, unitaDosaggio: '-', avversita: '' }),
      scheda: folpan,
      vocabolario
    });
    expect(esito.colore).toBe('rosso');
    expect(esito.motivi.some((m) => /scegli l'avversit/i.test(m.testo))).toBe(true);
    expect(esito.motivi.some((m) => /1,25–1,5 kg\/ha/.test(m.testo))).toBe(true);
  });

  it('unità kg e l insieme restano grigie, senza indovinare', () => {
    const esito = valutaConformitaEtichetta({
      trattamento: trattamento({ acquaEttolitriPerEttaro: 10 }),
      riga: riga({ dosaggio: 1, unitaDosaggio: '-', avversita: 'Peronospora' }),
      rigaEtichetta: {
        avversita: 'Peronospora',
        dose_ha: [
          { min: 1, max: 2, unita: 'kg/ha' },
          { min: 1, max: 2, unita: 'l/ha' }
        ],
        dose_hl: [],
        carenza: [],
        max_trattamenti: [],
        intervallo_giorni: []
      }
    });
    expect(esito.colore).toBe('grigio');
    expect(esito.motivi.some((m) => /unit[aà] mancante/i.test(m.testo))).toBe(true);
    expect(esito.motivi.some((m) => m.colore === 'rosso' || m.colore === 'verde')).toBe(false);
  });

  it('il nome folpan 80 wdg ha una sola registrazione', () => {
    const indice = { prodotti: [
      { numero_registrazione: '008601', nome_prodotto: 'FOLPAN 80 WDG' },
      { numero_registrazione: '001583', nome_prodotto: 'MICROTHIOL DISPERSS' },
      { numero_registrazione: '1', nome_prodotto: 'FOLPAN 80 WDG ALTRO' }
    ]};
    expect(trovaRegistrazionePerNome('folpan 80 wdg', indice)).toEqual({ numero: '008601', esito: 'unica' });
    expect(trovaRegistrazionePerNome('folpan', indice).esito).toBe('assente');
    const doppio = { prodotti: [
      { numero_registrazione: '008601', nome_prodotto: 'FOLPAN 80 WDG' },
      { numero_registrazione: '009999', nome_prodotto: 'Folpan 80 WDG' }
    ]};
    expect(trovaRegistrazionePerNome('FOLPAN 80 WDG', doppio).esito).toBe('ambigua');
  });

  it('salvare comunque elenca rossi e gialli e prosegue solo se si conferma', () => {
    let visto = '';
    expect(chiediSalvaComunque(['Dose fuori', 'Autorizzazione in scadenza'], (testo) => {
      visto = testo;
      return true;
    })).toBe(true);
    expect(visto).toContain('Dose fuori');
    expect(visto).toContain('Autorizzazione in scadenza');
    expect(visto).toContain('Salvare comunque?');
    expect(chiediSalvaComunque(['Dose fuori'], () => false)).toBe(false);
    expect(chiediSalvaComunque([], () => false)).toBe(true);
  });

  it('il pallino ha role e aria-label, il riepilogo la parola del colore', () => {
    const esito = valuta({ riga: riga({ dosaggio: 2 }) });
    const html = htmlSemaforoConformita(esito);
    expect(html).toContain('role="img"');
    expect(html).toMatch(/aria-label="[^"]+"/);
    expect(html).toContain('gfv-semaforo--red');
    const riepilogo = htmlRiepilogoConformita(esito);
    expect(riepilogo).toContain('Errore');
    expect(htmlRiepilogoConformita(valuta())).toContain('Conforme');
    expect(htmlPallinoCampo(esito, 'doseHa')).toContain('role="img"');
    senzaConsiglio(esito);
  });
});

function rigaProva(over = {}) {
  return {
    id: 'prova-1',
    coltura: 'VITE',
    colture: ['vite da vino'],
    avversita: 'Oidio',
    dose_ha: [],
    dose_hl: [],
    carenza: [],
    max_trattamenti: [],
    intervallo_giorni: [],
    ...over
  };
}

function valutaProva(rigaEtichetta, over = {}) {
  return valutaConformitaEtichetta({
    trattamento: trattamento(over.trattamento || {}),
    riga: riga({ avversita: 'Oidio', dosaggio: null, unitaDosaggio: 'l', ...(over.riga || {}) }),
    rigaEtichetta,
    scheda: { numero_registrazione: '999999', righe: [rigaEtichetta] },
    vocabolario,
    dataRaccolta: over.dataRaccolta || null,
    oggi: giorno('2026-11-21'),
    controlli: { massimo: false, intervallo: false }
  });
}

describe('dose vuota: dose d\'etichetta visibile', () => {
  it('dose unica: «In etichetta: 1,6 l/ha» nel riquadro grigio e nella nota', () => {
    const esito = valutaProva(rigaProva({ dose_ha: [{ min: 1.6, max: 1.6, unita: 'l/ha' }] }));
    expect(esito.colore).toBe('grigio');
    const m = esito.motivi.find((x) => x.codice === 'dose_non_indicata');
    expect(m.colore).toBe('grigio');
    expect(m.testo).toBe('Dose per ettaro non indicata, non verificabile. In etichetta: 1,6 l/ha');
    expect(notaDoseEtichettaDaEsito(esito)).toBe('In etichetta: 1,6 l/ha');
    expect(htmlBannerConformita(esito)).toContain('In etichetta: 1,6 l/ha');
  });

  it('intervallo l/ha: «In etichetta: da 20 a 35 l/ha»', () => {
    const esito = valutaProva(rigaProva({ dose_ha: [{ min: 20, max: 35, unita: 'l/ha' }] }));
    expect(notaDoseEtichettaDaEsito(esito)).toBe('In etichetta: da 20 a 35 l/ha');
    expect(esito.motivi.find((x) => x.codice === 'dose_non_indicata').testo).toContain('In etichetta: da 20 a 35 l/ha');
  });

  it('solo dose per ettolitro: «In etichetta: da 250 a 300 g/hl»', () => {
    const esito = valutaProva(rigaProva({ dose_hl: [{ min: 250, max: 300, unita: 'g/hl' }] }), { riga: { unitaDosaggio: 'kg' } });
    const hl = esito.motivi.find((x) => x.codice === 'dose_hl_non_verificabile');
    expect(hl.colore).toBeNull();
    expect(hl.testo).toBe('Dose per ettolitro: dose non indicata, non verificabile. In etichetta: da 250 a 300 g/hl');
    expect(notaDoseEtichettaDaEsito(esito)).toBe('In etichetta: da 250 a 300 g/hl');
  });

  it('con dose per ettaro, la nota non ripete la dose per ettolitro', () => {
    const esito = valutaProva(rigaProva({
      dose_ha: [{ min: 1.6, max: 1.6, unita: 'l/ha' }],
      dose_hl: [{ min: 160, max: 160, unita: 'ml/hl' }]
    }));
    expect(esito.motivi.find((x) => x.codice === 'dose_hl_non_verificabile').testo)
      .toBe('Dose per ettolitro: dose non indicata, non verificabile');
    expect(notaDoseEtichettaDaEsito(esito)).toBe('In etichetta: 1,6 l/ha');
  });

  it('senza dose in etichetta nessuna nota; con la dose scritta nessuna nota', () => {
    const senza = valutaProva(rigaProva());
    expect(notaDoseEtichettaDaEsito(senza)).toBe('');
    expect(senza.motivi.find((x) => x.codice === 'dose_non_indicata').testo)
      .toBe('Dose per ettaro non presente in etichetta, non verificabile');
    const scritta = valutaProva(rigaProva({ dose_ha: [{ min: 1.6, max: 1.6, unita: 'l/ha' }] }), { riga: { dosaggio: 1.6 } });
    expect(scritta.colore).toBe('verde');
    expect(notaDoseEtichettaDaEsito(scritta)).toBe('');
  });
});

describe('carenza a fase della pianta', () => {
  const fase = {
    giorni: null,
    non_necessario: false,
    testo: 'fine fioritura (BBCH 69)',
    pagina: 3,
    citazione: 'Non applicare oltre la fine della fioritura (BBCH 69).'
  };

  it('non è mai 0 giorni: solo un motivo informativo grigio', () => {
    const r = rigaProva({ dose_ha: [{ min: 0.8, max: 0.8, unita: 'l/ha' }], carenza: [fase] });
    const esito = valutaProva(r, { riga: { dosaggio: 0.8 }, dataRaccolta: giorno('2026-08-01') });
    expect(esito.colore).toBe('verde');
    const m = esito.motivi.find((x) => x.codice === 'carenza_a_fase');
    expect(m.colore).toBeNull();
    expect(m.campo).toBe('carenza');
    expect(m.testo).toBe('Carenza in etichetta: fine fioritura (BBCH 69) — controlla la fase della coltura');
    expect(esito.motivi.some((x) => /carenza (non rispettata|rispettata)|0 giorni/i.test(x.testo))).toBe(false);
    expect(htmlPallinoCampo(esito, 'carenza')).toContain('gfv-semaforo--grey');
  });

  it('accanto a una carenza in giorni, i giorni restano controllati', () => {
    const r = rigaProva({
      dose_ha: [{ min: 0.8, max: 0.8, unita: 'l/ha' }],
      carenza: [{ ...fase, condizione: 'fine fioritura (BBCH 69)', testo: undefined }, { giorni: 35 }]
    });
    const esito = valutaProva(r, { riga: { dosaggio: 0.8 }, dataRaccolta: giorno('2026-08-21') });
    expect(esito.colore).toBe('rosso');
    expect(esito.motivi.some((x) => x.codice === 'carenza_a_fase')).toBe(true);
    expect(esito.motivi.find((x) => x.codice === 'carenza_non_rispettata').testo).toContain('35 giorni');
  });
});

describe('conformità condivisa tabella e popup', () => {
  it('stesso record, stessa parola', () => {
    const record = {
      trattamento: trattamento(),
      righe: [riga({ avversita: 'Peronospora (Plasmopara viticola)' })],
      precedenti: [],
      dataRaccolta: null,
      legami: {
        scheda: folpan,
        vocabolario,
        riconoscimento: 'scheda'
      }
    };
    const tabella = valutaConformitaRecord(record);
    const popup = valutaConformitaRecord(record);
    expect(parolaConformita(tabella)).toBe(parolaConformita(popup));
    expect(parolaConformita(tabella)).toBeTruthy();
  });
});

describe('unità dose riconosciute', () => {
  it('L, l, Lt., litri, litro, L/ha, Kg, g, ml non danno unità mancante', () => {
    ['L', 'l', 'Lt.', 'litri', 'litro', 'L/ha', 'Kg', 'g', 'ml'].forEach((unita) => {
      expect(unitaBreveDose(unita)).toMatch(/^(kg|g|ml|L)$/);
      expect(specUnita(unita)).not.toBeNull();
      const esito = valuta({ riga: riga({ unitaDosaggio: unita === 'Kg' || unita === 'g' ? unita : 'kg', dosaggio: unita === 'g' ? 1400 : 1.4 }) });
      expect((esito.motivi || []).some((m) => m.codice === 'unita_mancante')).toBe(false);
    });
    const conLitro = valuta({ riga: riga({ unitaDosaggio: 'litro', dosaggio: 1.4 }) });
    expect((conLitro.motivi || []).some((m) => m.codice === 'unita_mancante')).toBe(false);
  });
});

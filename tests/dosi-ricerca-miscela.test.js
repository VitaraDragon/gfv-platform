/**
 * @vitest-environment jsdom
 *
 * Fix dosi e ricerca miscela: g/hl non rosso se dose/ha ok, ricerca stretta,
 * elenco Ministero, condizione in «Da etichetta», svuota acqua.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  candidatoCoincideRicercaStretta,
  cercaProdottiEtichetta,
  cercaProdottiElencoMinistero,
  MSG_SCHEDA_NON_ANCORA_DISPONIBILE,
  normalizzaVociElencoMinistero,
  parolaCoincideNelNome,
  parolaDistintivaNomeProdotto,
  valutaConformitaEtichetta,
  voceElencoPerNumero,
  volumeAcquaRiferimentoHlDaEtichetta
} from '../shared/js/registro-trattamenti-conformita.js';
import { testoDoseDaEtichetta } from '../shared/js/semaforo-etichetta-pianificazione.js';
import {
  bindAcquaCampiLavoro,
  copiaLegameTraNodi,
  ricalcolaAcquaCampiLavoro
} from '../shared/js/registro-trattamenti-lavoro.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const folpan = JSON.parse(readFileSync(path.join(root, 'shared/data/fitofarmaci-etichette/per-registrazione/008601.json'), 'utf8'));
const microthiol = JSON.parse(readFileSync(path.join(root, 'shared/data/fitofarmaci-etichette/per-registrazione/001583.json'), 'utf8'));
const elencoRaw = JSON.parse(readFileSync(path.join(root, 'shared/data/fitofarmaci-etichette/elenco-prodotti.json'), 'utf8'));
const vino = folpan.righe.find((riga) => riga.id === '008601-00137');

const indiceConClinic = {
  prodotti: [
    { numero_registrazione: '008601', nome_prodotto: 'FOLPAN 80 WDG' },
    { numero_registrazione: '016787', nome_prodotto: 'CLINIC ST' },
    { numero_registrazione: '001583', nome_prodotto: 'MICROTHIOL DISPERSS' },
    { numero_registrazione: '018181', nome_prodotto: 'TIOGOLD DISPERSS' },
    { numero_registrazione: '012737', nome_prodotto: 'RIDOMIL GOLD R WG' }
  ]
};

function giorno(iso) {
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

describe('ricerca stretta nomi prodotto', () => {
  it('st corto nel nome non aggancia star nella query', () => {
    expect(parolaCoincideNelNome('star', 'clinic st')).toBe(false);
    expect(parolaDistintivaNomeProdotto('CLINIC ST')).toBe('clinic');
  });

  it('Karathane Star non propone CLINIC ST', () => {
    const hits = cercaProdottiEtichetta('Karathane Star', indiceConClinic);
    expect(hits.map((p) => p.numero_registrazione)).not.toContain('016787');
  });

  it('folpan gold non propone TIOGOLD né RIDOMIL GOLD né FOLPAN 80 WDG', () => {
    const hits = cercaProdottiEtichetta('folpan gold', indiceConClinic);
    const numeri = hits.map((p) => p.numero_registrazione);
    expect(numeri).not.toContain('018181');
    expect(numeri).not.toContain('012737');
    expect(numeri).not.toContain('008601');
  });

  it('folpan 80 trova FOLPAN 80 WDG; microthiol trova MICROTHIOL DISPERSS', () => {
    expect(cercaProdottiEtichetta('folpan 80', indiceConClinic).map((p) => p.numero_registrazione))
      .toContain('008601');
    expect(cercaProdottiEtichetta('microthiol', indiceConClinic).map((p) => p.numero_registrazione))
      .toContain('001583');
  });

  it('candidatoCoincideRicercaStretta richiede la parola distintiva', () => {
    expect(candidatoCoincideRicercaStretta('gold', 'RIDOMIL GOLD R WG')).toBe(false);
    expect(candidatoCoincideRicercaStretta('folpan gold', 'FOLPAN GOLD')).toBe(true);
  });

  it('gold da solo non coincide dentro TIOGOLD (solo parola intera)', () => {
    expect(parolaCoincideNelNome('gold', 'tiogold disperss')).toBe(false);
    expect(cercaProdottiEtichetta('gold', indiceConClinic).map((p) => p.numero_registrazione))
      .not.toContain('018181');
  });
});

describe('elenco Ministero', () => {
  it('normalizza le tuple open data', () => {
    const voci = normalizzaVociElencoMinistero(elencoRaw);
    expect(voci.length).toBe(17754);
    expect(voceElencoPerNumero('12878', elencoRaw).nome_prodotto).toBe('FOLPAN GOLD');
  });

  it('mimic trova 008836; folpan gold trova 012878 e non FOLPAN 80 WDG', () => {
    const mimic = cercaProdottiElencoMinistero('mimic', elencoRaw);
    expect(mimic.some((p) => p.numero_registrazione === '008836')).toBe(true);
    const gold = cercaProdottiElencoMinistero('folpan gold', elencoRaw);
    const numeri = gold.map((p) => p.numero_registrazione);
    expect(numeri).toContain('012878');
    expect(numeri).not.toContain('008601');
  });

  it('karathane star risulta revocato dal 01/04/2025', () => {
    const hits = cercaProdottiElencoMinistero('karathane star', elencoRaw);
    const star = hits.find((p) => p.numero_registrazione === '012886');
    expect(star).toBeTruthy();
    expect(String(star.stato).toLowerCase()).toMatch(/^revoc/);
    expect(star.decorrenza_revoca).toBe('01/04/2025');
  });

  it('kerathane propone i KARATHANE e non KELTHANE, PERTHANE o KORTHANE', () => {
    const hits = cercaProdottiElencoMinistero('kerathane', elencoRaw);
    const nomi = hits.map((p) => String(p.nome_prodotto || '').toUpperCase());
    expect(nomi.some((n) => n.includes('KARATHANE'))).toBe(true);
    expect(nomi.some((n) => n.includes('KELTHANE'))).toBe(false);
    expect(nomi.some((n) => n.includes('PERTHANE'))).toBe(false);
    expect(nomi.some((n) => n.includes('KORTHANE'))).toBe(false);
  });

  it('senza scheda JSON: grigio con messaggio «non ancora disponibile»', () => {
    const esito = valutaConformitaEtichetta({
      riconoscimento: 'senza_json',
      trattamento: { data: giorno('2026-05-10'), specieUsata: 'vite da vino' },
      riga: {
        prodotto: 'FOLPAN GOLD',
        dosaggio: 1.3,
        unitaDosaggio: 'kg',
        numeroRegistrazioneLetto: '012878'
      },
      scheda: null,
      oggi: giorno('2026-12-16'),
      controlli: { carenza: false }
    });
    expect(esito.colore).toBe('grigio');
    expect(esito.motivi.some((m) => m.testo === MSG_SCHEDA_NON_ANCORA_DISPONIBILE)).toBe(true);
  });

  it('MIMIC senza scheda resta grigio anche con autorizzazione in scadenza', () => {
    const esito = valutaConformitaEtichetta({
      riconoscimento: 'senza_json',
      trattamento: { data: giorno('2026-12-16'), specieUsata: 'vite da vino' },
      riga: {
        prodotto: 'MIMIC',
        dosaggio: 0.5,
        unitaDosaggio: 'l',
        numeroRegistrazioneLetto: '008836'
      },
      scheda: null,
      statoProdotto: {
        stato: 'Ri-registrato',
        dataScadenzaAutorizzazione: '31/01/2027'
      },
      oggi: giorno('2026-12-16'),
      controlli: { carenza: false }
    });
    expect(esito.colore).toBe('grigio');
    const scadenza = esito.motivi.find((m) => m.codice === 'scadenza_vicina');
    expect(scadenza).toBeTruthy();
    expect(scadenza.colore).toBeNull();
    expect(scadenza.testo).toContain('31/01/2027');
  });

  it('prodotto revocato in pianificazione: rosso «non si può usare»', () => {
    const esito = valutaConformitaEtichetta({
      riconoscimento: 'senza_json',
      trattamento: { data: giorno('2026-05-10'), specieUsata: 'vite da vino' },
      riga: {
        prodotto: 'KARATHANE STAR',
        dosaggio: 0.5,
        unitaDosaggio: 'l',
        numeroRegistrazioneLetto: '012886'
      },
      scheda: null,
      statoProdotto: {
        stato: 'Revocato',
        dataDecorrenzaRevoca: '01/04/2025'
      },
      oggi: giorno('2026-12-16'),
      controlli: { carenza: false }
    });
    expect(esito.colore).toBe('rosso');
    expect(esito.motivi.find((m) => m.codice === 'prodotto_revocato').testo)
      .toBe('Prodotto revocato dal 01/04/2025: non si può usare');
  });
});

describe('dose hl e dose ha', () => {
  it('1,3 kg/ha in fascia: con 5 o 15 hl/ha resta verde; g/hl solo informativo', () => {
    const base = {
      rigaEtichetta: vino,
      scheda: folpan,
      riga: {
        prodotto: 'FOLPAN 80 WDG',
        dosaggio: 1.3,
        unitaDosaggio: 'kg',
        avversita: 'Peronospora (Plasmopara viticola)',
        riferimentoRiga: { numeroRegistrazione: '008601', colturaScheda: 'vite da vino' }
      },
      oggi: giorno('2026-12-16'),
      controlli: { carenza: false }
    };
    const a5 = valutaConformitaEtichetta({
      ...base,
      trattamento: { data: giorno('2026-05-10'), specieUsata: 'vite da vino', acquaEttolitriPerEttaro: 5 }
    });
    expect(a5.colore).toBe('verde');
    expect(a5.motivi.find((m) => m.codice === 'dose_hl_info').colore).toBeNull();
    expect(a5.motivi.find((m) => m.codice === 'dose_hl_info').testo).toContain('più concentrata');
    const a15 = valutaConformitaEtichetta({
      ...base,
      trattamento: { data: giorno('2026-05-10'), specieUsata: 'vite da vino', acquaEttolitriPerEttaro: 15 }
    });
    expect(a15.colore).toBe('verde');
    expect(a15.motivi.find((m) => m.codice === 'dose_hl_info').colore).toBeNull();
    expect(a15.motivi.find((m) => m.codice === 'dose_hl_info').testo).toContain('più diluita');
  });

  it('volume di riferimento ricavato da dose/ha e dose/hl', () => {
    expect(volumeAcquaRiferimentoHlDaEtichetta(vino)).toBe(10);
  });
});

describe('condizione in Da etichetta', () => {
  it('MICROTHIOL dose 2 mostra la fascia con condizione', () => {
    const testo = testoDoseDaEtichetta(microthiol, 'vite', 'Oidio (Erysiphe necator)', 2);
    expect(testo).toContain('2–4');
    expect(testo.toLowerCase()).toContain('bassa pressione');
  });
});

describe('svuota acqua', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <select id="lavoro-terreno"><option value="t1" selected>Trebbiano</option></select>
      <input id="lavoro-acqua-hl-ha">
      <input id="lavoro-acqua-hl-tot">
    `;
    window.lavoriState = { terreniList: [{ id: 't1', superficie: 0.98, coltura: 'Vite da vino' }] };
  });

  it('svuotare hl/ha svuota anche il totale', () => {
    bindAcquaCampiLavoro();
    const perHa = document.getElementById('lavoro-acqua-hl-ha');
    const tot = document.getElementById('lavoro-acqua-hl-tot');
    perHa.value = '15';
    ricalcolaAcquaCampiLavoro('ha', 0.98);
    expect(Number(tot.value)).toBeCloseTo(14.7, 1);
    perHa.value = '';
    ricalcolaAcquaCampiLavoro('ha', 0.98);
    expect(tot.value).toBe('');
  });
});

describe('copiaLegameTraNodi', () => {
  it('copia anche stato, scadenza e revoca', () => {
    document.body.innerHTML = '<input id="da"><div id="a"></div>';
    const da = document.getElementById('da');
    const a = document.getElementById('a');
    da.setAttribute('data-numero-registrazione', '012886');
    da.setAttribute('data-nome-scheda', 'KARATHANE STAR');
    da.setAttribute('data-stato-scheda', 'Revocato');
    da.setAttribute('data-scadenza-scheda', '31/03/2025');
    da.setAttribute('data-revoca-scheda', '01/04/2025');
    copiaLegameTraNodi(da, a);
    expect(a.getAttribute('data-numero-registrazione')).toBe('012886');
    expect(a.getAttribute('data-nome-scheda')).toBe('KARATHANE STAR');
    expect(a.getAttribute('data-stato-scheda')).toBe('Revocato');
    expect(a.getAttribute('data-scadenza-scheda')).toBe('31/03/2025');
    expect(a.getAttribute('data-revoca-scheda')).toBe('01/04/2025');
  });
});

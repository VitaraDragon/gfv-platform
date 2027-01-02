/**
 * Dosi a pezzi (trappole/ha, erogatori/ha) sulle schede reali e regressione L/ha.
 * @vitest-environment jsdom
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  calcolaMiscela,
  eUnitaAPezzi,
  messaggioDoseFuoriRiga,
  righeExportRegistro,
  righeTrattamentoDaMiscela,
  specUnita,
  testoUnitaDosePerEttaro,
  unitaBreveDose,
  unitaDoseDaScheda,
  unitaVisibile
} from '../shared/js/registro-trattamenti.js';
import { valutaConformitaEtichetta } from '../shared/js/registro-trattamenti-conformita.js';
import { valutaTrattamentoPianificato } from '../shared/js/semaforo-etichetta-pianificazione.js';
import { htmlCellaUnitaDose } from '../shared/js/trattamenti-form-supporto.js';
import { leggiUnitaRigaDom } from '../shared/js/registro-trattamenti-form.js';
import { quantitaRigaProdotto } from '../shared/js/quantita-dose.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dati = path.join(root, 'shared/data/fitofarmaci-etichette');

function leggi(rel) {
  return JSON.parse(readFileSync(path.join(dati, rel), 'utf8'));
}

const vocabolario = leggi('colture-vocabolario.json');
const decisOlivo = leggi('per-registrazione/017259.json');
const biomagnetRuby = leggi('per-registrazione/018423.json');
const roundupFlex = leggi('per-registrazione/011418.json');
const folpan = leggi('per-registrazione/008601.json');

function giorno(iso) {
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function valutaScheda({ scheda, coltura, avversita, dosaggio, unitaDosaggio, acqua }) {
  return valutaConformitaEtichetta({
    trattamento: {
      id: 'corrente',
      data: giorno('2026-06-15'),
      terrenoId: 'oliveto-1',
      specieUsata: coltura,
      acquaEttolitriPerEttaro: acqua == null ? null : acqua
    },
    riga: {
      prodotto: scheda.nome_prodotto,
      dosaggio,
      unitaDosaggio,
      avversita,
      specieUsata: coltura,
      riferimentoRiga: {
        nomeProdotto: scheda.nome_prodotto,
        numeroRegistrazione: scheda.numero_registrazione,
        colturaScheda: coltura
      }
    },
    scheda,
    vocabolario,
    precedenti: [],
    oggi: giorno('2026-11-21')
  });
}

describe('unità a pezzi: elenco condiviso', () => {
  it('riconosce trappole/ha, erogatori/ha e le scritte familiari, senza toccare kg e L', () => {
    expect(unitaBreveDose('trappole/ha')).toBe('trappole');
    expect(unitaBreveDose('erogatori/ha')).toBe('erogatori');
    expect(unitaBreveDose('diffusori per ettaro')).toBe('erogatori');
    expect(unitaBreveDose('L/ha')).toBe('L');
    expect(unitaBreveDose('Kg')).toBe('kg');
    expect(specUnita('trappole/ha').fam).toBe('trappole');
    expect(specUnita('erogatori/ha').fam).toBe('erogatori');
    expect(specUnita('kg').fam).toBe('massa');
    expect(eUnitaAPezzi('trappole')).toBe(true);
    expect(eUnitaAPezzi('kg')).toBe(false);
    expect(testoUnitaDosePerEttaro('trappole/ha')).toBe('trappole per ettaro');
    expect(testoUnitaDosePerEttaro('erogatori/ha')).toBe('diffusori per ettaro');
    expect(unitaVisibile('erogatori/ha')).toBe('diffusori');
    expect(unitaVisibile('Lt.')).toBe('L');
  });
});

describe('DECIS TRAP OLIVO su olivo', () => {
  const avversita = 'mosca dell’olivo (Bactrocera oleae)';

  it('la scheda è in trappole/ha e il modulo propone quella unità', () => {
    expect(decisOlivo.righe[0].dose_ha[0].unita).toBe('trappole/ha');
    expect(unitaDoseDaScheda(decisOlivo, 'olivo', vocabolario)).toBe('trappole');
    document.body.innerHTML = '<table><tbody><tr><td>' + htmlCellaUnitaDose(0, 'trappole/ha') + '</td></tr></tbody></table>';
    expect(document.querySelector('.prodotto-unita').textContent).toBe('trappole');
    expect(document.querySelector('.prodotto-unita-scelta').value).toBe('trappole');
    expect(leggiUnitaRigaDom(document.querySelector('tr'), 'kg')).toBe('trappole');
  });

  it('50 trappole/ha su 2 ha sono 100 trappole e la dose è nell\'intervallo d\'etichetta', () => {
    expect(quantitaRigaProdotto({ dosaggio: 50 }, 2)).toBe(100);
    const daLavoro = righeTrattamentoDaMiscela({
      prodotti: [{
        nome: 'DECIS TRAP OLIVO',
        dosePerEttaro: 50,
        unita: 'trappole',
        avversitaPianificata: avversita,
        numeroRegistrazioneLetto: '017259',
        riferimentoRiga: {
          nomeProdotto: decisOlivo.nome_prodotto,
          numeroRegistrazione: '017259',
          colturaScheda: 'olivo'
        }
      }]
    }, 2).prodotti[0];
    expect(daLavoro.quantita).toBe(100);
    expect(daLavoro.unitaDosaggio).toBe('trappole');
    expect(daLavoro.dosePerEttolitroScheda).toBeNull();

    const esito = valutaScheda({
      scheda: decisOlivo,
      coltura: 'olivo',
      avversita,
      dosaggio: 50,
      unitaDosaggio: 'trappole'
    });
    expect(esito.motivi.some((m) => m.codice === 'unita_mancante')).toBe(false);
    expect(esito.motivi.some((m) => m.codice === 'dose_fuori')).toBe(false);
    expect(esito.motivi.some((m) => /scegli kg o L/i.test(m.testo || ''))).toBe(false);
    expect(esito.colore).not.toBe('rosso');
    expect(esito.colore).not.toBe('grigio');
  });

  it('120 trappole/ha è fuori dose', () => {
    const esito = valutaScheda({
      scheda: decisOlivo,
      coltura: 'olivo',
      avversita,
      dosaggio: 120,
      unitaDosaggio: 'trappole'
    });
    expect(esito.colore).toBe('rosso');
    expect(esito.motivi.some((m) => m.codice === 'dose_fuori')).toBe(true);
    const msg = messaggioDoseFuoriRiga({
      prodotto: 'DECIS TRAP OLIVO',
      dosaggio: 120,
      unitaDosaggio: 'trappole',
      avversita,
      specieUsata: 'olivo',
      riferimentoRiga: { colturaScheda: 'olivo', numeroRegistrazione: '017259' }
    }, null, decisOlivo);
    expect(msg).toMatch(/trappole per ettaro/);
    expect(msg).toMatch(/fuori dall'intervallo/);
  });

  it('con kg l\'avviso è chiaro e non chiede kg o L', () => {
    const esito = valutaScheda({
      scheda: decisOlivo,
      coltura: 'olivo',
      avversita,
      dosaggio: 50,
      unitaDosaggio: 'kg'
    });
    expect(esito.colore).toBe('grigio');
    expect(esito.motivi.some((m) => /trappole per ettaro/.test(m.testo || ''))).toBe(true);
    expect(esito.motivi.some((m) => /scegli kg o L/i.test(m.testo || ''))).toBe(false);
    const msg = messaggioDoseFuoriRiga({
      prodotto: 'DECIS TRAP OLIVO',
      dosaggio: 50,
      unitaDosaggio: 'kg',
      avversita,
      specieUsata: 'olivo',
      riferimentoRiga: { colturaScheda: 'olivo' }
    }, null, decisOlivo);
    expect(msg).toMatch(/unità della dose diversa/i);
    expect(msg).toMatch(/trappole per ettaro/);
  });

  it('in pianificazione 50 trappole/ha non è grigio per unità mancante; 120 è rosso', () => {
    const dentro = valutaTrattamentoPianificato({
      miscela: {
        prodotti: [{
          nome: 'DECIS TRAP OLIVO',
          dosePerEttaro: 50,
          unita: 'trappole',
          avversitaPianificata: avversita
        }]
      },
      data: giorno('2026-06-15'),
      terrenoId: 'oliveto-1',
      specie: 'olivo',
      superficieHa: 2,
      legami: {
        vocabolario,
        schedaPerRiga: () => decisOlivo,
        riconoscimentoPerRiga: () => 'scheda'
      },
      oggi: giorno('2026-06-15')
    });
    expect(dentro.motivi.some((m) => m.codice === 'unita_mancante')).toBe(false);
    expect(dentro.motivi.some((m) => /scegli kg o L/i.test(m.testo || ''))).toBe(false);
    expect(dentro.colore).not.toBe('grigio');

    const fuori = valutaTrattamentoPianificato({
      miscela: {
        prodotti: [{
          nome: 'DECIS TRAP OLIVO',
          dosePerEttaro: 120,
          unita: 'trappole',
          avversitaPianificata: avversita
        }]
      },
      data: giorno('2026-06-15'),
      terrenoId: 'oliveto-1',
      specie: 'olivo',
      superficieHa: 2,
      legami: {
        vocabolario,
        schedaPerRiga: () => decisOlivo,
        riconoscimentoPerRiga: () => 'scheda'
      },
      oggi: giorno('2026-06-15')
    });
    expect(fuori.colore).toBe('rosso');
  });

  it('anche con l\'acqua non calcola una dose per ettolitro', () => {
    const miscela = calcolaMiscela({
      ettari: 2,
      ettolitriPerEttaro: 4,
      capacitaBotteHl: 10,
      prodotti: [{ nome: 'DECIS TRAP OLIVO', dosePerEttaro: 50, unita: 'trappole' }]
    });
    expect(miscela.prodotti[0].quantita).toBe(100);
    expect(miscela.prodotti[0].dosePerEttolitro).toBeNull();
    expect(miscela.prodotti[0].doseBottePiena).toBeNull();
    const [exportRiga] = righeExportRegistro([{
      data: '2026-06-15',
      ettari: 2,
      prodotti: [{
        prodotto: 'DECIS TRAP OLIVO',
        dosaggio: 50,
        unitaDosaggio: 'trappole',
        quantita: 100,
        dosePerEttolitroScheda: 12.5
      }]
    }]);
    expect(exportRiga.unita).toBe('trappole');
    expect(exportRiga.dosePerEttolitro).toBe('');
    expect(exportRiga.quantita).toBe(100);
  });
});

describe('BIOMAGNET RUBY in erogatori/ha', () => {
  const avversita = 'moscerino dei piccoli frutti (Drosophila suzukii)';

  it('100 erogatori/ha su vite è conforme e la quantità resta in diffusori', () => {
    expect(biomagnetRuby.righe[0].dose_ha[0].unita).toBe('erogatori/ha');
    expect(unitaDoseDaScheda(biomagnetRuby, 'vite', vocabolario)).toBe('erogatori');
    expect(quantitaRigaProdotto({ dosaggio: 100 }, 2)).toBe(200);
    const esito = valutaScheda({
      scheda: biomagnetRuby,
      coltura: 'vite',
      avversita,
      dosaggio: 100,
      unitaDosaggio: 'erogatori'
    });
    expect(esito.colore).toBe('verde');
    expect(esito.motivi.some((m) => m.codice === 'unita_mancante' || m.codice === 'dose_fuori')).toBe(false);
    const fuori = valutaScheda({
      scheda: biomagnetRuby,
      coltura: 'vite',
      avversita,
      dosaggio: 40,
      unitaDosaggio: 'diffusori'
    });
    expect(fuori.colore).toBe('rosso');
    expect(fuori.motivi.some((m) => m.codice === 'dose_fuori')).toBe(true);
  });
});

describe('ROUNDUP FLEX resta in L/ha', () => {
  it('2 L/ha su vite per le infestanti annuali resta verde come prima', () => {
    const riga = roundupFlex.righe.find((r) => r.coltura === 'Vite'
      && /Infestanti annuali/.test(r.avversita || ''));
    expect(riga.dose_ha[0].unita).toMatch(/l\/ha/i);
    const esito = valutaScheda({
      scheda: roundupFlex,
      coltura: 'vite',
      avversita: riga.avversita,
      dosaggio: 2,
      unitaDosaggio: 'L'
    });
    expect(esito.colore).toBe('verde');
    const miscela = calcolaMiscela({
      ettari: 2,
      ettolitriPerEttaro: 4,
      prodotti: [{ nome: 'ROUNDUP FLEX', dosePerEttaro: 2, unita: 'L' }]
    });
    expect(miscela.prodotti[0].quantita).toBe(4);
    expect(miscela.prodotti[0].dosePerEttolitro).toBe(0.5);
  });

  it('Folpan 1,4 kg/ha resta verde e 1400 g restano convertiti', () => {
    const verde = valutaConformitaEtichetta({
      trattamento: {
        id: 'corrente',
        data: giorno('2026-08-01'),
        terrenoId: 't1',
        specieUsata: 'vite da vino',
        acquaEttolitriPerEttaro: null
      },
      riga: {
        prodotto: 'FOLPAN 80 WDG',
        dosaggio: 1.4,
        unitaDosaggio: 'kg',
        avversita: 'Peronospora (Plasmopara viticola)',
        riferimentoRiga: {
          nomeProdotto: 'FOLPAN 80 WDG',
          numeroRegistrazione: '008601',
          colturaScheda: 'vite da vino'
        }
      },
      scheda: folpan,
      vocabolario,
      precedenti: [],
      oggi: giorno('2026-11-21')
    });
    expect(verde.colore).toBe('verde');
    const grammi = valutaConformitaEtichetta({
      trattamento: {
        id: 'corrente',
        data: giorno('2026-08-01'),
        terrenoId: 't1',
        specieUsata: 'vite da vino'
      },
      riga: {
        prodotto: 'FOLPAN 80 WDG',
        dosaggio: 1400,
        unitaDosaggio: 'g',
        avversita: 'Peronospora (Plasmopara viticola)',
        riferimentoRiga: {
          nomeProdotto: 'FOLPAN 80 WDG',
          numeroRegistrazione: '008601',
          colturaScheda: 'vite da vino'
        }
      },
      scheda: folpan,
      vocabolario,
      precedenti: [],
      oggi: giorno('2026-11-21')
    });
    expect(grammi.colore).toBe('verde');
  });
});

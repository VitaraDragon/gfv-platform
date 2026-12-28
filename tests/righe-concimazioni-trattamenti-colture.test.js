/**
 * Righe concimazioni/trattamenti senza scheda: prodotti, ettari, costo, salvataggio e chiusura.
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { selezionaRigheTrattamento, SeminativoTrattamento } from '../modules/seminativo/models/SeminativoTrattamento.js';
import { selezionaRigheTrattamento as selezionaOrticole, OrticolaTrattamento } from '../modules/orticole/models/OrticolaTrattamento.js';
import { nomiSeedCategoriaCampo } from '../modules/seminativo/models/SeminativoTrattamento.js';
import {
  campiLavoroPerRigaRegistro,
  valoriEffettiviRigaRegistro
} from '../shared/js/riga-registro-da-lavoro.js';
import { concimazioniDaFonti } from '../modules/trattamenti/services/quaderno-completo-lettura.js';
import { htmlCellaProdottiLista } from '../shared/js/trattamenti-coltura-page.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const MISCELA = {
  prodotti: [
    { nome: 'Nitrato', dosePerEttaro: 10.5, unita: 'kg/ha', prodottoId: 'p-nitrato' },
    { nome: 'Urea', dosePerEttaro: 4.2, unita: 'kg/ha', prodottoId: 'p-urea' }
  ]
};

const ANAGRAFICA = [
  { id: 'p-nitrato', nome: 'Nitrato', prezzoUnitario: 1 },
  { id: 'p-urea', nome: 'Urea', prezzoUnitario: 2 }
];

function rigaSeminativo(extraLavoro = {}, extra = {}) {
  const nomi = nomiSeedCategoriaCampo('concimazione');
  const righe = selezionaRigheTrattamento({
    terreni: [{ id: 't-mais', superficie: 2, coltura: 'Mais' }],
    nomiTipi: nomi,
    campagne: [],
    lavori: [{
      id: 'l-mais',
      terrenoId: 't-mais',
      stato: 'completato',
      tipoLavoro: 'Concimazione minerale',
      dataInizio: '2026-10-02',
      superficieTotaleLavorata: 2,
      miscelaPrevista: MISCELA,
      ...extraLavoro
    }],
    attivita: [],
    trattamenti: []
  });
  return { ...righe[0], ...extra };
}

describe('liste registro senza scheda', () => {
  it('1. Seminativo Concimazioni: miscela Nitrato/Urea, superficie, costo, azione diversa da Completa', () => {
    const row = rigaSeminativo();
    expect(row.trattamento).toBeNull();
    expect(row.miscelaPrevista).toBeTruthy();
    const valori = valoriEffettiviRigaRegistro(row, {
      anagrafica: ANAGRAFICA,
      terreno: { superficie: 2 }
    });
    expect(valori.prodottoTesto).toContain('Nitrato');
    expect(valori.prodottoTesto).toContain('Urea');
    expect(valori.prodotti[0].quantita).toBe(21);
    expect(valori.prodotti[1].quantita).toBe(8.4);
    expect(valori.superficieHa).toBe(2);
    expect(valori.costo).toBe(37.8);
    expect(valori.etichettaAzione).not.toBe('Completa');
    expect(valori.etichettaAzione).toBe('Integra');
  });

  it('2. miscela vuota: fallback da movimenti magazzino (prodotti + costo)', () => {
    const row = rigaSeminativo({ miscelaPrevista: null }, {
      movimentiLavoro: [
        { lavoroId: 'l-mais', tipo: 'uscita', prodottoId: 'p-nitrato', prodotto: 'Nitrato', quantita: 21, prezzoUnitario: 1 },
        { lavoroId: 'l-mais', tipo: 'uscita', prodottoId: 'p-urea', prodotto: 'Urea', quantita: 8.4, prezzoUnitario: 2 }
      ]
    });
    const valori = valoriEffettiviRigaRegistro(row, { terreno: { superficie: 2 } });
    expect(valori.prodottoTesto).toContain('Nitrato');
    expect(valori.prodottoTesto).toContain('Urea');
    expect(valori.costo).toBe(37.8);
    expect(valori.etichettaAzione).toBe('Integra');
  });

  it('3. stesso fallback su Seminativo Trattamenti e Orticole Concimazioni/Trattamenti', () => {
    const nomiTratt = nomiSeedCategoriaCampo('trattamenti');
    const trattSem = selezionaRigheTrattamento({
      terreni: [{ id: 't-grano' }],
      nomiTipi: nomiTratt,
      campagne: [],
      lavori: [{
        id: 'l-tratt',
        terrenoId: 't-grano',
        stato: 'completato',
        tipoLavoro: 'Trattamento Meccanico',
        dataInizio: '2026-05-02',
        superficieTotaleLavorata: 1.5,
        miscelaPrevista: { prodotti: [{ nome: 'Rame', dosePerEttaro: 2, unita: 'kg/ha', prodottoId: 'p-rame' }] }
      }],
      attivita: [],
      trattamenti: []
    })[0];
    const vTratt = valoriEffettiviRigaRegistro(trattSem, {
      anagrafica: [{ id: 'p-rame', prezzoUnitario: 3 }],
      terreno: { superficie: 1.5 }
    });
    expect(vTratt.prodottoTesto).toContain('Rame');
    expect(vTratt.superficieHa).toBe(1.5);
    expect(vTratt.etichettaAzione).toBe('Integra');

    const orto = selezionaOrticole({
      terreni: [{ id: 't-orto' }],
      nomiTipi: nomiSeedCategoriaCampo('concimazione'),
      campagne: [],
      lavori: [{
        id: 'l-orto',
        terrenoId: 't-orto',
        stato: 'completato',
        tipoLavoro: 'Concimazione organica',
        dataInizio: '2026-04-02',
        superficieTotaleLavorata: 1,
        miscelaPrevista: { prodotti: [{ nome: 'Letame', dosePerEttaro: 10, unita: 'kg/ha' }] }
      }],
      attivita: [],
      trattamenti: []
    })[0];
    const vOrto = valoriEffettiviRigaRegistro(orto, { terreno: { superficie: 1 } });
    expect(vOrto.prodottoTesto).toContain('Letame');
    expect(vOrto.etichettaAzione).toBe('Integra');

    const ortoMov = {
      ...orto,
      miscelaPrevista: null,
      movimentiLavoro: [{ lavoroId: 'l-orto', tipo: 'uscita', prodotto: 'Letame', quantita: 10, prezzoUnitario: 0.5 }]
    };
    const vMov = valoriEffettiviRigaRegistro(ortoMov, { terreno: { superficie: 1 } });
    expect(vMov.prodottoTesto).toContain('Letame');
    expect(vMov.costo).toBe(5);
  });

  it('4. fallback identico su Vigneto e Frutteto (Trattamenti e Concimazioni)', () => {
    ['vigneto', 'frutteto'].forEach((coltura) => {
      ['trattamenti', 'concimazione'].forEach((cat) => {
        const row = {
          source: 'lavoro',
          lavoroId: 'l-' + coltura,
          stato: 'completato',
          trattamento: null,
          superficieTotaleLavorata: 2,
          miscelaPrevista: cat === 'concimazione'
            ? MISCELA
            : { prodotti: [{ nome: 'Rame', dosePerEttaro: 2, unita: 'kg/ha' }] },
          ...campiLavoroPerRigaRegistro({
            stato: 'completato',
            superficieTotaleLavorata: 2,
            miscelaPrevista: cat === 'concimazione'
              ? MISCELA
              : { prodotti: [{ nome: 'Rame', dosePerEttaro: 2, unita: 'kg/ha' }] }
          })
        };
        const valori = valoriEffettiviRigaRegistro(row, { anagrafica: ANAGRAFICA, terreno: { superficie: 2 } });
        expect(valori.prodottoTesto.length).toBeGreaterThan(0);
        expect(valori.superficieHa).toBe(2);
        expect(valori.etichettaAzione).toBe('Integra');
        expect(htmlCellaProdottiLista(row, false)).toContain(valori.prodotti[0].prodotto);
      });
    });
  });

  it('5. lavoro di ripresa: superficie mostrata = superficieRipresaHa', () => {
    const row = rigaSeminativo({
      superficieRipresaHa: 0.8,
      superficieTotaleLavorata: 2,
      ripresaDaLavoroId: 'l-padre'
    });
    const valori = valoriEffettiviRigaRegistro(row, { terreno: { superficie: 2 } });
    expect(valori.superficieHa).toBe(0.8);
  });

  it('riga con scheda completa resta invariata nel calcolo prodotti', () => {
    const row = rigaSeminativo({}, {
      trattamento: {
        id: 'tr1',
        prodotto: 'Urea',
        prodotti: [{ prodotto: 'Urea', quantita: 8 }],
        superficieTrattata: 2,
        costoTotale: 16
      }
    });
    const valori = valoriEffettiviRigaRegistro(row);
    expect(valori.prodottoTesto).toBe('Urea');
    expect(valori.superficieHa).toBe(2);
    expect(valori.costo).toBe(16);
    expect(valori.azione).toBe('modifica');
  });
});

describe('salvataggio campagna e diario', () => {
  it('6a. Seminativo e Orticole: campagnaId null con lavoroId passa la validazione', () => {
    const sem = new SeminativoTrattamento({
      campagnaId: null,
      lavoroId: 'l-mais',
      data: '2026-10-02',
      prodotti: [{ prodotto: 'Nitrato', quantita: 21 }]
    });
    expect(sem.validate().valid).toBe(true);
    const orto = new OrticolaTrattamento({
      campagnaId: null,
      lavoroId: 'l-orto',
      data: '2026-10-02',
      prodotti: [{ prodotto: 'Letame', quantita: 10 }]
    });
    expect(orto.validate().valid).toBe(true);
  });

  it('9. diario standalone: attivita-events crea la scheda anche per Seminativo e Orticole', () => {
    const src = readFileSync(join(root, 'core/js/attivita-events.js'), 'utf8');
    expect(src).toContain("hasModuleAccess('seminativo')");
    expect(src).toContain("modules/seminativo/services/trattamenti-service.js");
    expect(src).toContain("hasModuleAccess('orticole')");
    expect(src).toContain("modules/orticole/services/trattamenti-service.js");
    expect(src.match(/createTrattamentoFromAttivita/g).length).toBeGreaterThanOrEqual(6);
  });

  it('le 6 viste usano l\'helper condiviso', () => {
    [
      'modules/seminativo/js/trattamenti-page.js',
      'modules/orticole/js/trattamenti-page.js',
      'shared/js/trattamenti-coltura-page.js',
      'modules/vigneto/js/concimazioni-page.js',
      'modules/frutteto/js/concimazioni-page.js'
    ].forEach((rel) => {
      const src = readFileSync(join(root, rel), 'utf8');
      expect(src).toContain('riga-registro-da-lavoro');
    });
  });
});

describe('11. Quaderno Excel senza regressioni', () => {
  it('concimazione senza scheda: prodotti da miscela e da movimenti', () => {
    const lavoro = {
      id: 'l-conc',
      tipoLavoro: 'Concimazione minerale',
      terrenoId: 't2',
      dataInizio: '2026-04-02',
      superficieLavorata: 2,
      stato: 'completato',
      miscelaPrevista: MISCELA
    };
    const daMiscela = concimazioniDaFonti({
      categoriaPerNomeTipo: { 'concimazione minerale': 'concimazione' },
      lavori: [lavoro]
    });
    expect(daMiscela[0].prodotti.map((p) => p.prodotto)).toEqual(['Nitrato', 'Urea']);
    expect(daMiscela[0].prodotti[0].quantita).toBe(21);
    const daMovimenti = concimazioniDaFonti({
      categoriaPerNomeTipo: { 'concimazione minerale': 'concimazione' },
      lavori: [{ ...lavoro, miscelaPrevista: null }],
      movimenti: [
        { lavoroId: 'l-conc', tipo: 'uscita', prodottoId: 'p-nitrato', prodotto: 'Nitrato', quantita: 21 },
        { lavoroId: 'l-conc', tipo: 'uscita', prodottoId: 'p-urea', prodotto: 'Urea', quantita: 8.4 }
      ]
    });
    expect(daMovimenti[0].prodotti.map((p) => p.prodotto)).toEqual(['Nitrato', 'Urea']);
  });
});

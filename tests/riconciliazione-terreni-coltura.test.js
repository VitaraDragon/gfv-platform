import { describe, expect, it } from 'vitest';
import { famigliaColtura } from '../shared/js/coltura-terreno.js';
import {
  STATO_ATTRIBUITO,
  STATO_MODULO_INATTIVO,
  STATO_SENZA_ANAGRAFICA,
  arricchisciRigheConStatoColtura,
  classificaTerrenoColtura,
  classificaTerreniAziendali,
  mappaClassificazionePerTerrenoId,
  sommaRiconciliazionePerStato
} from '../shared/js/riconciliazione-terreni-coltura.js';
import fixture from './fixtures/riconciliazione-terreni-uso-reale.json';

describe('famigliaColtura — farro / categoria', () => {
  it('riconosce Farro via nome anche senza lista legacy', () => {
    expect(famigliaColtura('Farro')).toBe('seminativo');
    expect(famigliaColtura({ coltura: 'Farro' })).toBe('seminativo');
  });

  it('preferisce colturaCategoria e tipoCampo', () => {
    expect(famigliaColtura({
      coltura: 'Farro',
      colturaCategoria: 'Seminativo'
    })).toBe('seminativo');
    expect(famigliaColtura({
      coltura: 'Coltura sconosciuta XYZ',
      tipoCampo: 'Seminativo'
    })).toBe('seminativo');
  });
});

describe('classificaTerrenoColtura', () => {
  const baseOpts = {
    effectiveModules: fixture.effectiveModules,
    vigneti: fixture.vigneti,
    frutteti: fixture.frutteti,
    campagneSeminativo: fixture.campagneSeminativo,
    campagneOrticole: fixture.campagneOrticole
  };

  it('Vite senza record aperto con modulo vigneto on → (iii)', () => {
    const t = fixture.terreni.find((x) => x.id === 'vigna-grazie');
    const c = classificaTerrenoColtura(t, baseOpts);
    expect(c.stato).toBe(STATO_SENZA_ANAGRAFICA);
    expect(c.codice).toBe('iii');
    expect(c.segnale).toBe(true);
    expect(c.nota).toMatch(/senza anagrafica vigneto/i);
  });

  it('stesso terreno Vite con modulo vigneto off → (ii)', () => {
    const t = fixture.terreni.find((x) => x.id === 'vigna-grazie');
    const c = classificaTerrenoColtura(t, {
      ...baseOpts,
      effectiveModules: ['seminativo', 'manodopera']
    });
    expect(c.stato).toBe(STATO_MODULO_INATTIVO);
    expect(c.codice).toBe('ii');
    expect(c.segnale).toBe(false);
  });

  it('seminativo Grano/Orzo/Farro senza campagna con modulo on → (iii)', () => {
    for (const id of ['campo-farro', 'campo-strada']) {
      const t = fixture.terreni.find((x) => x.id === id);
      const c = classificaTerrenoColtura(t, baseOpts);
      expect(c.stato).toBe(STATO_SENZA_ANAGRAFICA);
      expect(c.famiglia).toBe('seminativo');
      expect(c.nota).toMatch(/campagna/i);
    }
  });

  it('record vigneto chiuso non attribuisce; record aperto sì', () => {
    const grazie = classificaTerrenoColtura(
      fixture.terreni.find((x) => x.id === 'vigna-grazie'),
      baseOpts
    );
    expect(grazie.stato).toBe(STATO_SENZA_ANAGRAFICA);

    const conScheda = classificaTerrenoColtura(
      fixture.terreni.find((x) => x.id === 'vigna-con-anagrafica'),
      baseOpts
    );
    expect(conScheda.stato).toBe(STATO_ATTRIBUITO);
    expect(conScheda.codice).toBe('i');
  });

  it('frutteto con modulo off → (ii) informativo', () => {
    const t = fixture.terreni.find((x) => x.id === 'frutteto-modulo-off');
    const c = classificaTerrenoColtura(t, baseOpts);
    expect(c.stato).toBe(STATO_MODULO_INATTIVO);
    expect(c.modulo).toBe('frutteto');
  });
});

describe('classificaTerreniAziendali — esclusioni', () => {
  it('esclude Conto Terzi cliente e archiviati', () => {
    const list = classificaTerreniAziendali(fixture.terreni, {
      effectiveModules: fixture.effectiveModules,
      vigneti: fixture.vigneti,
      frutteti: [],
      campagneSeminativo: [],
      campagneOrticole: []
    });
    const ids = list.map((c) => c.terrenoId);
    expect(ids).not.toContain('ct-cliente');
    expect(ids).not.toContain('archiviato');
    expect(ids).toContain('vigna-grazie');
  });
});

describe('sommaRiconciliazionePerStato — no doppio conteggio', () => {
  it('due righe coltura sullo stesso terreno contano le ore una sola volta', () => {
    const classificazione = classificaTerreniAziendali(fixture.terreni, {
      effectiveModules: fixture.effectiveModules,
      vigneti: fixture.vigneti,
      frutteti: fixture.frutteti,
      campagneSeminativo: fixture.campagneSeminativo,
      campagneOrticole: fixture.campagneOrticole
    });
    const byId = mappaClassificazionePerTerrenoId(classificazione);
    const rows = arricchisciRigheConStatoColtura(fixture.righeEconomici, byId);
    const somma = sommaRiconciliazionePerStato(rows);

    // vigna-con-anagrafica: 4+1 ore sulle due righe → 5 h in (i), non 5+5
    expect(somma.attribuito.ore).toBe(5);
    expect(somma.attribuito.terreni).toBe(1);
    expect(somma.attribuito.costoMacchine).toBe(100);
    expect(somma.attribuito.costoManodopera).toBe(50);

    // tre terreni senza anagrafica: 10+8+5 = 23 h
    expect(somma.senza_anagrafica.ore).toBe(23);
    expect(somma.senza_anagrafica.terreni).toBe(3);

    // frutteto modulo off: 3 h
    expect(somma.modulo_inattivo.ore).toBe(3);
    expect(somma.modulo_inattivo.terreni).toBe(1);

    // (i)+(ii)+(iii) = totale
    expect(somma.attribuito.ore + somma.modulo_inattivo.ore + somma.senza_anagrafica.ore)
      .toBe(somma.totale.ore);
    expect(somma.totale.ore).toBe(31);
    expect(
      somma.attribuito.costoMacchine
      + somma.modulo_inattivo.costoMacchine
      + somma.senza_anagrafica.costoMacchine
    ).toBe(somma.totale.costoMacchine);
  });
});

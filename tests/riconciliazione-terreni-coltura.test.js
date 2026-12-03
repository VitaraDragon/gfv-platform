import { describe, expect, it } from 'vitest';
import { famigliaColtura, isTerrenoVigneto, isTerrenoFrutteto } from '../shared/js/coltura-terreno.js';
import { getCategoriaFromColtura } from '../core/js/terreni-controller.js';
import { terreniPerTendina } from '../shared/js/coltura-terreno.js';
import {
  STATO_ATTRIBUITO,
  STATO_MODULO_INATTIVO,
  STATO_SENZA_ANAGRAFICA,
  STATO_COLTURA_NON_RICONOSCIUTA,
  ETICHETTA_SENZA_MODULO_DEDICATO,
  ETICHETTA_NON_RICONOSCIUTA,
  arricchisciRigheConStatoColtura,
  classificaTerrenoColtura,
  classificaTerreniAziendali,
  etichettaStatoAnagraficaExport,
  mappaClassificazionePerTerrenoId,
  sommaRiconciliazionePerStato
} from '../shared/js/riconciliazione-terreni-coltura.js';
import fixture from './fixtures/riconciliazione-terreni-uso-reale.json';

describe('famigliaColtura — morfologia vs coltura', () => {
  it('riconosce Farro via nome anche senza lista legacy', () => {
    expect(famigliaColtura('Farro')).toBe('seminativo');
    expect(famigliaColtura({ coltura: 'Farro' })).toBe('seminativo');
  });

  it('preferisce colturaCategoria riconoscibile; ignora tipoCampo morfologia', () => {
    expect(famigliaColtura({
      coltura: 'Farro',
      colturaCategoria: 'Seminativo',
      tipoCampo: 'pianura'
    })).toBe('seminativo');
    expect(famigliaColtura({
      coltura: 'Orzo',
      tipoCampo: 'pianura'
    })).toBe('seminativo');
  });

  it('Vite con tipoCampo collina/pianura → vigneto (non altro)', () => {
    expect(famigliaColtura({ coltura: 'Vite', tipoCampo: 'collina' })).toBe('vigneto');
    expect(famigliaColtura({ coltura: 'Vite da Vino', tipoCampo: 'pianura' })).toBe('vigneto');
  });

  it('categoria-id o «Uva da vino» + coltura Vite da Vino → vigneto', () => {
    expect(famigliaColtura({
      coltura: 'Vite da Vino',
      colturaCategoria: 'cat-uuid-123'
    })).toBe('vigneto');
    expect(famigliaColtura({
      coltura: 'Vite da Vino',
      colturaCategoria: 'Uva da vino'
    })).toBe('vigneto');
  });

  it('frutteto e ortive con tipoCampo valorizzato restano corretti', () => {
    expect(famigliaColtura({ coltura: 'Pesco', tipoCampo: 'collina' })).toBe('frutteto');
    expect(famigliaColtura({
      coltura: 'Melo',
      colturaCategoria: 'Frutteto',
      tipoCampo: 'montagna'
    })).toBe('frutteto');
    expect(famigliaColtura({ coltura: 'Pomodoro', tipoCampo: 'pianura' })).toBe('orticole');
    expect(famigliaColtura({
      coltura: 'Zucchine',
      colturaCategoria: 'Ortive',
      tipoCampo: 'pianura'
    })).toBe('orticole');
  });
});

describe('famigliaColtura — regressione chiamanti (terreni-controller / tendine)', () => {
  it('getCategoriaFromColtura con tipoCampo morfologia', () => {
    expect(getCategoriaFromColtura({
      coltura: 'Vite da Vino',
      colturaCategoria: 'Vigneto',
      tipoCampo: 'collina'
    })).toBe('Vigneto');
    expect(getCategoriaFromColtura({
      coltura: 'Grano',
      colturaCategoria: 'Seminativo',
      tipoCampo: 'pianura'
    })).toBe('Seminativo');
    expect(getCategoriaFromColtura({
      coltura: 'Pesco',
      tipoCampo: 'collina'
    })).toBe('Frutteto');
  });

  it('isTerrenoVigneto/Frutteto e tendina con tipoCampo valorizzato', () => {
    const vigna = { id: 'v1', coltura: 'Vite', tipoCampo: 'collina', stato: 'attivo' };
    const pesco = { id: 'f1', coltura: 'Pesco', tipoCampo: 'pianura', stato: 'attivo' };
    const grano = { id: 's1', coltura: 'Grano', tipoCampo: 'pianura', stato: 'attivo' };
    expect(isTerrenoVigneto(vigna)).toBe(true);
    expect(isTerrenoFrutteto(pesco)).toBe(true);
    expect(isTerrenoVigneto(grano)).toBe(false);

    const tendina = terreniPerTendina([vigna, pesco, grano], {
      filtro: (t) => isTerrenoVigneto(t)
    });
    expect(tendina.map((t) => t.id)).toEqual(['v1']);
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
    expect(c.famiglia).toBe('vigneto');
    expect(c.stato).toBe(STATO_SENZA_ANAGRAFICA);
    expect(c.codice).toBe('iii');
    expect(c.segnale).toBe(true);
    expect(c.nota).toMatch(/senza anagrafica vigneto/i);
  });

  it("Sant'Albino con record vigneto aperto e modulo attivo → (i)", () => {
    const t = fixture.terreni.find((x) => x.id === 'vigna-con-anagrafica');
    const c = classificaTerrenoColtura(t, baseOpts);
    expect(c.stato).toBe(STATO_ATTRIBUITO);
    expect(c.codice).toBe('i');
    expect(c.famiglia).toBe('vigneto');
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
    expect(c.nota).toMatch(/modulo vigneto non attivo/i);
  });

  it('Olivo (nome valorizzato, famiglia altro) → senza modulo dedicato (?), non (ii)', () => {
    const t = {
      id: 'oliveto-1',
      nome: 'Oliveto',
      coltura: 'Olivo',
      colturaCategoria: 'Olivo',
      tipoCampo: 'collina',
      superficie: 2
    };
    const c = classificaTerrenoColtura(t, baseOpts);
    expect(c.famiglia).toBe('altro');
    expect(c.stato).toBe(STATO_COLTURA_NON_RICONOSCIUTA);
    expect(c.codice).toBe('?');
    expect(c.etichettaDettaglio).toBe(ETICHETTA_SENZA_MODULO_DEDICATO);
    expect(etichettaStatoAnagraficaExport(c.stato, c.etichettaDettaglio)).toMatch(/senza modulo dedicato/i);
    expect(c.nota).toMatch(/senza modulo dedicato/i);
    expect(c.stato).not.toBe(STATO_MODULO_INATTIVO);
  });

  it('Prato / Medica → senza modulo dedicato (?)', () => {
    for (const coltura of ['Prato stabile', 'Medica']) {
      const c = classificaTerrenoColtura({
        id: `t-${coltura}`,
        coltura,
        colturaCategoria: coltura,
        tipoCampo: 'pianura'
      }, baseOpts);
      expect(c.stato).toBe(STATO_COLTURA_NON_RICONOSCIUTA);
      expect(c.etichettaDettaglio).toBe(ETICHETTA_SENZA_MODULO_DEDICATO);
    }
  });

  it('coltura vuota → non riconosciuta (?); nome valorizzato senza famiglia → senza modulo', () => {
    const vuoto = classificaTerrenoColtura({
      id: 'vuoto-1',
      coltura: '',
      colturaCategoria: '',
      tipoCampo: 'pianura'
    }, baseOpts);
    expect(vuoto.famiglia).toBe('nessuna');
    expect(vuoto.stato).toBe(STATO_COLTURA_NON_RICONOSCIUTA);
    expect(vuoto.etichettaDettaglio).toBe(ETICHETTA_NON_RICONOSCIUTA);
    expect(etichettaStatoAnagraficaExport(vuoto.stato, vuoto.etichettaDettaglio)).toMatch(/non riconosciuta/i);

    const t = fixture.terreni.find((x) => x.id === 'coltura-sconosciuta');
    const c = classificaTerrenoColtura(t, baseOpts);
    expect(c.famiglia).toBe('altro');
    expect(c.stato).toBe(STATO_COLTURA_NON_RICONOSCIUTA);
    expect(c.codice).toBe('?');
    expect(c.etichettaDettaglio).toBe(ETICHETTA_SENZA_MODULO_DEDICATO);
    expect(etichettaStatoAnagraficaExport(c.stato, c.etichettaDettaglio)).toMatch(/senza modulo dedicato/i);
    expect(c.stato).not.toBe(STATO_MODULO_INATTIVO);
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

  it('altro con record vigneto aperto e modulo on → (i) via record', () => {
    const t = {
      id: 'vigna-con-anagrafica',
      coltura: 'Nome non in lista',
      colturaCategoria: 'xyz',
      tipoCampo: 'collina'
    };
    const c = classificaTerrenoColtura(t, baseOpts);
    expect(c.stato).toBe(STATO_ATTRIBUITO);
    expect(c.codice).toBe('i');
    expect(c.famiglia).toBe('vigneto');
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

    // coltura non riconosciuta: 2 h
    expect(somma.coltura_non_riconosciuta.ore).toBe(2);
    expect(somma.coltura_non_riconosciuta.terreni).toBe(1);

    // (i)+(ii)+(iii)+(?) = totale
    expect(
      somma.attribuito.ore
      + somma.modulo_inattivo.ore
      + somma.senza_anagrafica.ore
      + somma.coltura_non_riconosciuta.ore
    ).toBe(somma.totale.ore);
    expect(somma.totale.ore).toBe(33);
    expect(
      somma.attribuito.costoMacchine
      + somma.modulo_inattivo.costoMacchine
      + somma.senza_anagrafica.costoMacchine
      + somma.coltura_non_riconosciuta.costoMacchine
    ).toBe(somma.totale.costoMacchine);
  });
});

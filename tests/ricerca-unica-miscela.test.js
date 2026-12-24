/**
 * @vitest-environment node
 *
 * Ricerca unica schede+Ministero, tolleranza allineata, prefisso 5 lettere,
 * niente fetch scheda fuori indice, ordine per coltura terreno.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  cercaProdottiEtichetta,
  cercaProdottiElencoMinistero,
  cercaProdottiSuggerimenti,
  cercaProdottiUnificata,
  filtraProdottiSelezionabiliMiscela,
  gradoPrefissoSuggerimento,
  parolaCoincideNelNome,
  prodottoSelezionabileMiscela
} from '../shared/js/registro-trattamenti-conformita.js';
import {
  caricaSchedaEtichetta,
  numeroFileEtichetta,
  numeroHaSchedaInIndice
} from '../shared/js/registro-trattamenti-etichetta.js';
import { categoriaColturaPerRicercaProdotti } from '../shared/js/coltura-terreno.js';
import { classificaStatoAmministrativo } from '../shared/js/registro-trattamenti-fonte.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const elencoRaw = JSON.parse(
  readFileSync(path.join(root, 'shared/data/fitofarmaci-etichette/elenco-prodotti.json'), 'utf8')
);
const indiceRaw = JSON.parse(
  readFileSync(path.join(root, 'shared/data/fitofarmaci-etichette/indice.json'), 'utf8')
);
const coltureRaw = JSON.parse(
  readFileSync(path.join(root, 'shared/data/fitofarmaci-etichette/colture-prodotti.json'), 'utf8')
);

describe('tolleranza e prefisso', () => {
  it('vivando non coincide con sivanto (max 1 lettera)', () => {
    expect(parolaCoincideNelNome('vivando', 'sivanto prime')).toBe(false);
  });

  it('kerat (5 lettere) propone prefisso di karathane anche con 1 errore', () => {
    expect(parolaCoincideNelNome('kerat', 'karathane star')).toBe(true);
    expect(parolaCoincideNelNome('kerat', 'keraton')).toBe(true);
  });

  it('folp resta valido come inizio di folpan', () => {
    expect(parolaCoincideNelNome('folp', 'folpan 80 wdg')).toBe(true);
  });
});

describe('ricerca unica sui dati veri', () => {
  it('folpan propone FOLPAN 80 WDG e anche GOLD, SC, ENERGY', () => {
    const hits = cercaProdottiUnificata('folpan', indiceRaw, elencoRaw);
    const numeri = hits.map((p) => numeroFileEtichetta(p.numero_registrazione));
    expect(numeri[0]).toBe('008601');
    expect(hits[0].haScheda).toBe(true);
    expect(numeri).toContain('012878');
    expect(numeri).toContain('010587');
    expect(numeri).toContain('016749');
  });

  it('vivando propone VIVANDO e non SIVANTO PRIME', () => {
    const hits = cercaProdottiUnificata('vivando', indiceRaw, elencoRaw);
    const numeri = hits.map((p) => numeroFileEtichetta(p.numero_registrazione));
    expect(numeri).toContain('013698');
    expect(numeri).not.toContain('016273');
  });

  it('sivanto propone SIVANTO PRIME', () => {
    const hits = cercaProdottiUnificata('sivanto', indiceRaw, elencoRaw);
    expect(hits.some((p) => numeroFileEtichetta(p.numero_registrazione) === '016273')).toBe(true);
  });

  it('karat propone i KARATHANE e non SIVANTO PRIME', () => {
    const hits = cercaProdottiUnificata('karat', indiceRaw, elencoRaw);
    const nomi = hits.map((p) => String(p.nome_prodotto || '').toUpperCase());
    expect(nomi.some((n) => n.includes('KARATHANE'))).toBe(true);
    expect(hits.some((p) => numeroFileEtichetta(p.numero_registrazione) === '016273')).toBe(false);
  });

  it('nella miscela i revocati e gli scaduti non restano selezionabili', () => {
    const tutti = cercaProdottiUnificata('karat', indiceRaw, elencoRaw);
    expect(tutti.some((p) => classificaStatoAmministrativo(p.stato) === 'revocato')).toBe(true);
    const scelti = cercaProdottiUnificata('karat', indiceRaw, elencoRaw, {
      soloSelezionabili: true,
      dataTrattamento: '2026-12-24'
    });
    expect(scelti.every((p) => prodottoSelezionabileMiscela(p, '2026-12-24'))).toBe(true);
    expect(scelti.some((p) => classificaStatoAmministrativo(p.stato) === 'revocato')).toBe(false);
    const suggeriti = cercaProdottiSuggerimenti('karat', indiceRaw, elencoRaw, {
      limite: 10,
      soloSelezionabili: true,
      dataTrattamento: '2026-12-24'
    });
    expect(suggeriti.every((p) => classificaStatoAmministrativo(p.stato) !== 'revocato')).toBe(true);
    expect(filtraProdottiSelezionabiliMiscela(tutti, '2026-12-24').some((p) => classificaStatoAmministrativo(p.stato) === 'revocato')).toBe(false);
  });

  it('restano validi folpan gold, mimic, kerathane, karathane star, gold, microthiol', () => {
    expect(
      cercaProdottiElencoMinistero('folpan gold', elencoRaw)
        .some((p) => numeroFileEtichetta(p.numero_registrazione) === '012878')
    ).toBe(true);
    expect(
      cercaProdottiElencoMinistero('mimic', elencoRaw)
        .some((p) => numeroFileEtichetta(p.numero_registrazione) === '008836')
    ).toBe(true);
    const kera = cercaProdottiElencoMinistero('kerathane', elencoRaw);
    expect(kera.every((p) => String(p.nome_prodotto || '').toUpperCase().includes('KARATHANE'))).toBe(true);
    expect(
      cercaProdottiElencoMinistero('karathane star', elencoRaw)
        .some((p) => numeroFileEtichetta(p.numero_registrazione) === '012886')
    ).toBe(true);
    expect(cercaProdottiEtichetta('gold', indiceRaw)).toEqual([]);
    expect(
      cercaProdottiUnificata('microthiol', indiceRaw, elencoRaw)
        .some((p) => numeroFileEtichetta(p.numero_registrazione) === '001583')
    ).toBe(true);
  });

  it('con 2 lettere non propone nulla', () => {
    expect(cercaProdottiUnificata('fo', indiceRaw, elencoRaw)).toEqual([]);
  });
});

describe('suggerimenti solo prefisso di parola', () => {
  it('fol non propone SULFOLAC né PARIFOL; su vigneto in testa FOL* per vite, FOLPAN incluso', () => {
    const hits = cercaProdottiSuggerimenti('fol', indiceRaw, elencoRaw, {
      categoriaTerreno: 'vite',
      mappaColture: coltureRaw,
      limite: 10
    });
    const nomi = hits.map((p) => String(p.nome_prodotto || '').toUpperCase());
    expect(nomi.some((n) => n.includes('SULFOLAC'))).toBe(false);
    expect(nomi.some((n) => n.includes('PARIFOL'))).toBe(false);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThanOrEqual(10);
    expect(hits[0].adattoColtura).toBe(true);
    expect(nomi[0].startsWith('FOL')).toBe(true);
    expect(hits.some((p, i) => p.adattoColtura && nomi[i].includes('FOLPAN'))).toBe(true);
  });

  it('viv non propone REVIVE II', () => {
    const hits = cercaProdottiSuggerimenti('viv', indiceRaw, elencoRaw, { limite: 10 });
    const nomi = hits.map((p) => String(p.nome_prodotto || '').toUpperCase());
    expect(nomi.some((n) => n.includes('REVIVE'))).toBe(false);
  });

  it('vivan propone VIVANDO prima di SIVANTO PRIME', () => {
    expect(gradoPrefissoSuggerimento('vivan', 'VIVANDO')).toBe(0);
    expect(gradoPrefissoSuggerimento('vivan', 'SIVANTO PRIME')).toBe(1);
    const hits = cercaProdottiSuggerimenti('vivan', indiceRaw, elencoRaw, { limite: 10 });
    const numeri = hits.map((p) => numeroFileEtichetta(p.numero_registrazione));
    const iVivando = numeri.indexOf('013698');
    const iSivanto = numeri.indexOf('016273');
    expect(iVivando).toBeGreaterThanOrEqual(0);
    if (iSivanto >= 0) expect(iVivando).toBeLessThan(iSivanto);
  });

  it('karat propone i KARATHANE (revocati)', () => {
    const hits = cercaProdottiSuggerimenti('karat', indiceRaw, elencoRaw, { limite: 10 });
    const karat = hits.filter((p) => String(p.nome_prodotto || '').toUpperCase().includes('KARATHANE'));
    expect(karat.length).toBeGreaterThan(0);
    expect(karat.every((p) => classificaStatoAmministrativo(p.stato) === 'revocato')).toBe(true);
  });

  it('kar propone prima gli autorizzati; i KARATHANE possono non esserci', () => {
    const hits = cercaProdottiSuggerimenti('kar', indiceRaw, elencoRaw, { limite: 10 });
    expect(hits.length).toBeGreaterThan(0);
    const primoBloccato = classificaStatoAmministrativo(hits[0].stato);
    expect(['revocato', 'scaduto', 'sospeso']).not.toContain(primoBloccato);
  });
});

describe('categoria coltura terreno', () => {
  it('mappa vigneto/oliveto/frutteto/grano/orticole', () => {
    expect(categoriaColturaPerRicercaProdotti('Vite da vino')).toBe('vite');
    expect(categoriaColturaPerRicercaProdotti({ coltura: 'Oliveto' })).toBe('olivo');
    expect(categoriaColturaPerRicercaProdotti({ coltura: 'Melo' })).toBe('frutta');
    expect(categoriaColturaPerRicercaProdotti('Grano duro')).toBe('seminativi');
    expect(categoriaColturaPerRicercaProdotti({ coltura: 'Pomodoro' })).toBe('orticole');
    expect(categoriaColturaPerRicercaProdotti('')).toBe('');
  });
});

describe('niente 404 fuori indice', () => {
  it('numero assente dall\'indice non fa fetch della scheda', async () => {
    expect(numeroHaSchedaInIndice('999999', indiceRaw)).toBe(false);
    const fetchFn = vi.fn();
    const scheda = await caricaSchedaEtichetta('999999', {
      fetch: fetchFn,
      indice: indiceRaw,
      basePath: ''
    });
    expect(scheda).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('numero in indice può chiedere la scheda', async () => {
    expect(numeroHaSchedaInIndice('008601', indiceRaw)).toBe(true);
    const fetchFn = vi.fn(async () => ({
      ok: true,
      json: async () => ({ righe: [], numero_registrazione: '008601', nome_prodotto: 'FOLPAN 80 WDG' })
    }));
    const scheda = await caricaSchedaEtichetta('008601', {
      fetch: fetchFn,
      indice: indiceRaw,
      basePath: '',
      // bypass cache Map da run precedenti
      forzaFetch: false
    });
    expect(fetchFn).toHaveBeenCalled();
    expect(scheda && scheda.nome_prodotto).toBe('FOLPAN 80 WDG');
  });
});

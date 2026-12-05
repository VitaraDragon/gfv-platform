import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import {
  validateMovimentoCarburante,
  parseCarburanteMovimentoQuery,
  movimentoMatchesCarburanteFiltro,
  matchMezzoByName,
  carburanteMovimentoSearchFromDraft,
  dashboardLinkForCategoria,
  righeScortaCarburante,
  formatGiacenzaCarburante,
  lavoroRichiedeRifornimento,
} from '../modules/magazzino/lib/carburante-movimento.js';
import { generaFlotta } from '../simulator/generators/nomi-italiani.js';

describe('validateMovimentoCarburante', () => {
  it('rifiuta il pieno senza macchinaId', () => {
    const r = validateMovimentoCarburante({ tipo: 'uscita', origineCarburante: 'pieno', macchinaId: '' });
    expect(r.valid).toBe(false);
    expect(r.errors.join(' ')).toMatch(/Mezzo obbligatorio/);
  });

  it('rifiuta il pieno registrato come entrata', () => {
    const r = validateMovimentoCarburante({ tipo: 'entrata', origineCarburante: 'pieno', macchinaId: 't5' });
    expect(r.valid).toBe(false);
    expect(r.errors.join(' ')).toMatch(/uscita/);
  });

  it('accetta il carico cisterna senza mezzo', () => {
    const r = validateMovimentoCarburante({ tipo: 'entrata', origineCarburante: 'carico_cisterna', macchinaId: null });
    expect(r.valid).toBe(true);
    expect(r.origineCarburante).toBe('carico_cisterna');
  });
});

describe('parseCarburanteMovimentoQuery', () => {
  it('carico apre il form entrata', () => {
    const q = parseCarburanteMovimentoQuery('?categoria=carburante&tipo=entrata');
    expect(q.apriForm).toBe(true);
    expect(q.origineForm).toBe('carico_cisterna');
    expect(q.tipo).toBe('entrata');
  });

  it('pieno apre il form uscita', () => {
    const q = parseCarburanteMovimentoQuery('?categoria=carburante&tipo=uscita&pieno=1');
    expect(q.apriForm).toBe(true);
    expect(q.origineForm).toBe('pieno');
  });

  it('pieno con macchinaId precompila il mezzo (B7)', () => {
    const q = parseCarburanteMovimentoQuery('?categoria=carburante&tipo=uscita&pieno=1&macchinaId=abc');
    expect(q.macchinaId).toBe('abc');
    expect(q.origineForm).toBe('pieno');
    expect(q.apriForm).toBe(true);
  });

  it('solo categoria non apre il form', () => {
    const q = parseCarburanteMovimentoQuery('?categoria=carburante');
    expect(q.apriForm).toBe(false);
    expect(q.categoria).toBe('carburante');
  });
});

describe('filtro lista e mezzo', () => {
  it('filtra i movimenti della categoria e dell’origine', () => {
    const gas = { id: 'g', categoria: 'carburante' };
    const urea = { id: 'u', categoria: 'fertilizzanti' };
    expect(movimentoMatchesCarburanteFiltro(
      { tipo: 'entrata', prodottoId: 'g', origineCarburante: 'carico_cisterna' },
      gas,
      { categoria: 'carburante', origineCarburante: 'carico_cisterna' }
    )).toBe(true);
    expect(movimentoMatchesCarburanteFiltro(
      { tipo: 'entrata', prodottoId: 'u' },
      urea,
      { categoria: 'carburante' }
    )).toBe(false);
  });

  it('un solo T5 viene scelto, due omonimi no', () => {
    const one = matchMezzoByName([{ id: 'a', nome: 'Nuovo T5' }], 'T5');
    expect(one.status).toBe('unique');
    expect(one.match.id).toBe('a');
    const two = matchMezzoByName([{ id: 'a', nome: 'Nuovo T5' }, { id: 'b', nome: 'T5 110' }], 'T5');
    expect(two.status).toBe('ambiguous');
    expect(two.match).toBeNull();
  });

  it('T-TRIM-DIRTY-009: «pickup qusi» e «pickup» → due pickup, zero furgoni', () => {
    for (const seed of [0, 1, 42]) {
      const flotta = generaFlotta(4, seed).map((m, i) => ({ id: `f${seed}-${i}`, ...m }));
      for (const hint of ['pickup qusi', 'pickup']) {
        const hit = matchMezzoByName(flotta, hint);
        expect(hit.status, `seed=${seed} hint=${hint}`).toBe('ambiguous');
        expect(hit.matches).toHaveLength(2);
        expect(hit.matches.every((m) => /pickup/i.test(m.nome))).toBe(true);
        expect(hit.matches.some((m) => /furgone/i.test(m.nome) || m.tipoMacchina === 'furgone')).toBe(false);
      }
    }
  });

  it('la query Tony distingue carico e pieno', () => {
    expect(carburanteMovimentoSearchFromDraft({ 'mov-origine-carburante': 'carico_cisterna' }))
      .toBe('categoria=carburante&tipo=entrata');
    expect(carburanteMovimentoSearchFromDraft({ 'mov-origine-carburante': 'pieno' }))
      .toContain('pieno=1');
  });
});

describe('pieno in campo', () => {
  it('compare solo se il lavoro ha un mezzo ancora aperto', () => {
    expect(lavoroRichiedeRifornimento({ macchinaId: 't5', stato: 'assegnato' })).toBe(true);
    expect(lavoroRichiedeRifornimento({ attrezzoId: 'forbici', stato: 'assegnato' })).toBe(false);
    expect(lavoroRichiedeRifornimento({ macchinaId: 't5', stato: 'completato' })).toBe(false);
    expect(lavoroRichiedeRifornimento(null)).toBe(false);
  });
});

describe('scorta per prodotto', () => {
  it('non somma gasolio e AdBlue', () => {
    const rows = righeScortaCarburante([
      { id: 'g', nome: 'Gasolio agricolo', categoria: 'carburante', giacenza: 800, unitaMisura: 'L' },
      { id: 'a', nome: 'AdBlue', categoria: 'carburante', giacenza: 40, unitaMisura: 'L' },
      { id: 'f', nome: 'Rame', categoria: 'fitofarmaci', giacenza: 12 },
      { id: 'x', nome: 'Vecchio gasolio', categoria: 'carburante', giacenza: 5, attivo: false },
    ]);
    expect(rows.map((r) => r.nome)).toEqual(['AdBlue', 'Gasolio agricolo']);
    expect(rows.map((r) => r.giacenza)).toEqual([40, 800]);
    expect(rows.reduce((s, r) => s + r.giacenza, 0)).toBe(840);
  });

  it('segna sotto scorta sul singolo prodotto', () => {
    const rows = righeScortaCarburante([
      { id: 'b', nome: 'Benzina', categoria: 'carburante', giacenza: 8, scortaMinima: 20 },
      { id: 'g', nome: 'Gasolio', categoria: 'carburante', giacenza: 500, scortaMinima: 100 },
    ]);
    expect(rows.find((r) => r.nome === 'Benzina').sottoScorta).toBe(true);
    expect(rows.find((r) => r.nome === 'Gasolio').sottoScorta).toBe(false);
  });
});

describe('dashboard sottopagine carburante', () => {
  it('con categoria carburante torna all’hub, altrimenti al magazzino', () => {
    expect(dashboardLinkForCategoria('carburante')).toEqual({
      href: 'carburante-home-standalone.html',
      label: '← Dashboard carburante',
    });
    expect(dashboardLinkForCategoria('').href).toBe('magazzino-home-standalone.html');
    expect(dashboardLinkForCategoria('fitofarmaco').label).toBe('← Dashboard');
  });

  it('il link in pagina usa le stesse stringhe e sta sulle sottopagine', () => {
    const link = dashboardLinkForCategoria('carburante');
    const src = readFileSync(fileURLToPath(new URL('../modules/magazzino/js/dashboard-sezione-link.js', import.meta.url)), 'utf8');
    expect(src).toContain(link.href);
    expect(src).toContain(link.label);
    for (const page of ['movimenti-standalone.html', 'prodotti-standalone.html', 'tracciabilita-consumi-standalone.html']) {
      const html = readFileSync(fileURLToPath(new URL('../modules/magazzino/views/' + page, import.meta.url)), 'utf8');
      expect(html).toContain('id="link-dashboard-sezione"');
      expect(html).toContain('dashboard-sezione-link.js');
    }
  });
});

describe('formatGiacenzaCarburante', () => {
  it('non arrotonda 0,25 L a un decimale e usa la virgola', () => {
    expect(formatGiacenzaCarburante(0.25)).toBe('0,25');
    expect(formatGiacenzaCarburante(10)).toBe('10');
    expect(formatGiacenzaCarburante(Number.NaN)).toBe('0');
  });
});

/**
 * @vitest-environment node
 * Ore macchina: squadra senza operatore, fallback ore nette, identità Stats/Report.
 */
import { describe, expect, it } from 'vitest';
import {
  attribuisciOreMacchinaRigheLavoro,
  oreMacchinaDaSalvare,
  oreMacchinaEffettive,
  oreMacchinaEffettiveDiario
} from '../core/services/ore-operai-logic.js';
import {
  aggregaMacchinePiuUtilizzate,
  aggregaOreMacchineTotali
} from '../core/js/statistiche-macchine-aggregazioni.js';
import { oreValidateComeAttivita } from '../core/js/statistiche-panoramica-ore.js';
import {
  bumpOreMacchinaPerMezzo,
  oreMacchinaMapFromAttivita,
  risolviOreMacchinaListaLavoro
} from '../modules/report/services/report-macchine-shared.js';
import { oreSessioneMacchinaFromLines } from '../modules/report/services/report-macchine-aggregate.js';

const lavoroSquadra = {
  caposquadraId: 'capo1',
  operaioId: null,
  macchinaId: 'tr1',
  attrezzoId: 'at1',
  terrenoId: 't1',
  tipoLavoro: 'Aratura'
};

function riga(id, operaioId, oreNette, extra = {}) {
  return {
    id,
    operaioId,
    data: '2026-03-10',
    oreNette,
    stato: 'validate',
    ...extra
  };
}

function oreRowsDa(lavoro, ore) {
  return ore.map((ora) => ({ lavoroId: 'L1', lavoro, ora }));
}

function totaleReport(oreList, lavoro) {
  const resolved = risolviOreMacchinaListaLavoro(oreList, lavoro);
  const map = {};
  resolved.forEach((ora) => bumpOreMacchinaPerMezzo(map, ora, lavoro));
  const lines = [];
  resolved.forEach((ora) => {
    const ore = Number(ora.oreMacchina) || 0;
    if (!(ore > 0) || !(ora.macchinaId || ora.attrezzoId)) return;
    if (ora.macchinaId) lines.push({ macchinaId: ora.macchinaId, ore, sessionId: `ora:L1:${ora.id}` });
    if (ora.attrezzoId && ora.attrezzoId !== ora.macchinaId) {
      lines.push({ macchinaId: ora.attrezzoId, ore, sessionId: `ora:L1:${ora.id}` });
    }
  });
  return {
    map,
    sessione: oreSessioneMacchinaFromLines(lines),
    macchine: Object.keys(map).length
  };
}

describe('ore macchina squadra senza operatoreMacchinaId', () => {
  it('3 operai stesso giorno: ore macchina una sola volta, non 0 e non ×3', () => {
    const ore = [
      riga('o1', 'op1', 4),
      riga('o2', 'op2', 8),
      riga('o3', 'op3', 6)
    ];
    const resolved = attribuisciOreMacchinaRigheLavoro(ore, lavoroSquadra);
    const conOre = resolved.filter((o) => Number(o.oreMacchina) > 0);
    expect(conOre).toHaveLength(1);
    expect(conOre[0].id).toBe('o2');
    expect(conOre[0].oreMacchina).toBe(8);
    expect(conOre[0].macchinaId).toBe('tr1');

    const rows = oreRowsDa(lavoroSquadra, ore);
    expect(aggregaOreMacchineTotali([], rows)).toBe(8);
    expect(aggregaOreMacchineTotali([], rows)).not.toBe(0);
    expect(aggregaOreMacchineTotali([], rows)).not.toBe(18);

    const top = aggregaMacchinePiuUtilizzate([], rows, [
      { id: 'tr1', nome: 'Trattore' },
      { id: 'at1', nome: 'Erpice' }
    ], 12);
    expect(top.find((m) => m.macchinaId === 'tr1')?.ore).toBe(8);
    expect(top).toHaveLength(2);

    const report = totaleReport(ore, lavoroSquadra);
    expect(report.sessione).toBe(8);
    expect(report.map).toEqual({ tr1: 8, at1: 8 });

    const pan = oreValidateComeAttivita(rows);
    const orePan = pan.reduce((s, r) => s + (Number(r.oreMacchina) || 0), 0);
    const mezziPan = new Set(pan.flatMap((r) => [r.macchinaId, r.attrezzoId].filter(Boolean)));
    expect(orePan).toBe(8);
    expect(mezziPan.size).toBe(2);
    expect(orePan).toBe(aggregaOreMacchineTotali([], rows));
    expect(orePan).toBe(report.sessione);
  });

  it('se il caposquadra ha segnato quel giorno, usa la sua riga', () => {
    const ore = [
      riga('o1', 'op1', 8),
      riga('oc', 'capo1', 5),
      riga('o3', 'op3', 6)
    ];
    const resolved = attribuisciOreMacchinaRigheLavoro(ore, lavoroSquadra);
    const conOre = resolved.filter((o) => Number(o.oreMacchina) > 0);
    expect(conOre).toHaveLength(1);
    expect(conOre[0].operaioId).toBe('capo1');
    expect(conOre[0].oreMacchina).toBe(5);
    expect(aggregaOreMacchineTotali([], oreRowsDa(lavoroSquadra, ore))).toBe(5);
  });
});

describe('ore macchina con operatoreMacchinaId e lavoro autonomo', () => {
  it('squadra con operatore: solo quell\'operaio', () => {
    const lavoro = { ...lavoroSquadra, operatoreMacchinaId: 'op2' };
    const ore = [
      riga('o1', 'op1', 4, { macchinaId: 'tr1', attrezzoId: 'at1', oreMacchina: 4 }),
      riga('o2', 'op2', 7),
      riga('o3', 'op3', 6, { macchinaId: 'tr1', oreMacchina: 6 })
    ];
    const resolved = attribuisciOreMacchinaRigheLavoro(ore, lavoro);
    expect(resolved.find((o) => o.id === 'o2').oreMacchina).toBe(7);
    expect(resolved.find((o) => o.id === 'o1').oreMacchina).toBe(0);
    expect(resolved.find((o) => o.id === 'o3').oreMacchina).toBe(0);
    const rows = oreRowsDa(lavoro, ore);
    expect(aggregaOreMacchineTotali([], rows)).toBe(7);
    expect(totaleReport(ore, lavoro).sessione).toBe(7);
    const pan = oreValidateComeAttivita(rows);
    expect(pan.reduce((s, r) => s + (Number(r.oreMacchina) || 0), 0)).toBe(7);
  });

  it('lavoro autonomo con mezzo: attribuite all\'operaio', () => {
    const lavoro = {
      operaioId: 'op1',
      caposquadraId: null,
      macchinaId: 'tr1',
      terrenoId: 't1',
      tipoLavoro: 'Aratura'
    };
    const ore = [riga('o1', 'op1', 4)];
    const rows = oreRowsDa(lavoro, ore);
    expect(aggregaOreMacchineTotali([], rows)).toBe(4);
    expect(totaleReport(ore, lavoro).sessione).toBe(4);
    expect(oreValidateComeAttivita(rows)[0].oreMacchina).toBe(4);
    expect(oreValidateComeAttivita(rows)[0].macchinaId).toBe('tr1');
  });
});

describe('fallback oreMacchina mancante o 0', () => {
  it('riga con mezzo e oreMacchina 0 o null → ore nette', () => {
    expect(oreMacchinaEffettive({ macchinaId: 'tr1', oreMacchina: 0, oreNette: 4 })).toBe(4);
    expect(oreMacchinaEffettive({ macchinaId: 'tr1', oreMacchina: null, oreNette: 5 })).toBe(5);
    expect(oreMacchinaEffettive({ attrezzoId: 'at1', oreNette: 3 })).toBe(3);
  });

  it('Diario con mezzo e oreMacchina mancante/0 → ore nette', () => {
    expect(oreMacchinaEffettiveDiario({ macchinaId: 'tr1', oreNette: 3 })).toBe(3);
    expect(oreMacchinaEffettiveDiario({ attrezzoId: 'at1', oreMacchina: 0, oreNette: 2.5 })).toBe(2.5);
    expect(oreMacchinaMapFromAttivita({ macchinaId: 'tr1', oreNette: 3 })).toEqual({ tr1: 3 });
    expect(aggregaOreMacchineTotali([
      { id: 'd1', macchinaId: 'tr1', oreNette: 3, data: '2026-03-10', terrenoId: 't1', tipoLavoro: 'Aratura' }
    ], [])).toBe(3);
  });

  it('salvataggio: campo vuoto con mezzo → ore nette', () => {
    expect(oreMacchinaDaSalvare({ macchinaId: 'tr1', oreMacchina: '' }, 4)).toBe(4);
    expect(oreMacchinaDaSalvare({ attrezzoId: 'at1', oreMacchina: null }, 3.5)).toBe(3.5);
  });
});

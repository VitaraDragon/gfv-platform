/**
 * @vitest-environment node
 * Coerenza client: sotto-scorta, ore macchine, guasti, Segna Ore e testi.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../core/services/auth-service.js', () => ({
  getCurrentUserData: vi.fn()
}));
vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: vi.fn()
}));
vi.mock('../core/services/firebase-service.js', () => ({
  collection: vi.fn(),
  getDocs: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  doc: vi.fn(),
  getDoc: vi.fn(),
  addDoc: vi.fn(),
  updateDoc: vi.fn()
}));
import {
  assembleMagazzinoReport,
  valoreGiacenzaProdotto
} from '../modules/report/services/report-magazzino-aggregate.js';
import { isProdottoSottoScortaONegativo } from '../shared/js/prodotto-sotto-scorta.js';
import {
  aggregaOreMacchinePerMese,
  aggregaOreMacchineTotali,
  buildChiaviDiarioDaOreRows
} from '../core/js/statistiche-macchine-aggregazioni.js';
import {
  aggregateMonthlyOreMacchina,
  assembleMacchineReport,
  oreSessioneMacchinaFromLines
} from '../modules/report/services/report-macchine-aggregate.js';
import { buildChiaviDiarioDaOreValidate } from '../modules/report/services/report-labour-ore-periodo.js';
import { chiaveAntiDoppioDaDiarioMacchina, chiaveAntiDoppioDaOraMacchina } from '../shared/js/ore-macchine-periodo.js';
import { formatIntervalloDateIt } from '../core/js/date-format-it.js';
import {
  filtraLavoriCorrentiSegnalazioneGuasto,
  isLavoroCorrenteSegnalazioneGuasto
} from '../core/js/lavoro-corrente-guasto.js';
import { lavoroSelezionabilePerOre } from '../core/services/ore-lavoro-selezionabile.js';
import '../core/services/manodopera-lavori-scope.js';
import { assertGiornoOreAmmesso } from '../core/services/ore-service.js';
import { t } from '../core/services/field-ui-i18n.js';
import { testoAnteprimaMiscela } from '../shared/js/registro-trattamenti-lavoro.js';
import { formattaQuantitaIt } from '../shared/js/formato-quantita.js';
import {
  buildMotivoDisponibilita,
  DISPONIBILITA_LIBERO
} from '../core/services/manodopera-sostituti-shortlist-logic.js';

const ROOT = process.cwd();
const operaio = { id: 'op1', ruoli: ['operaio'] };

function leggi(rel) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

describe('Report Magazzino sotto scorta', () => {
  it('conta giacenza negativa anche con scorta minima 0 e giacenza uguale alla scorta', () => {
    const negativo = { id: 'n1', nome: 'Rame', giacenza: -4.7, scortaMinima: 0, prezzoUnitario: 10, attivo: true, unitaMisura: 'kg' };
    const uguale = { id: 'u1', nome: 'Zolfo', giacenza: 8, scortaMinima: 8, prezzoUnitario: 4, attivo: true, unitaMisura: 'kg' };
    const ok = { id: 'o1', nome: 'Urea', giacenza: 20, scortaMinima: 8, prezzoUnitario: 2, attivo: true, unitaMisura: 'kg' };

    expect(isProdottoSottoScortaONegativo(negativo)).toBe(true);
    expect(valoreGiacenzaProdotto(negativo).sottoScorta).toBe(true);
    expect(valoreGiacenzaProdotto(uguale).sottoScorta).toBe(true);
    expect(valoreGiacenzaProdotto(ok).sottoScorta).toBe(false);

    const report = assembleMagazzinoReport({
      prodotti: [negativo, uguale, ok],
      movimenti: []
    });
    expect(report.kpi.prodottiSottoScorta).toBe(2);
    expect(report.byProdotto.filter((r) => r.sottoScorta).map((r) => r.nome).sort()).toEqual(['Rame', 'Zolfo']);
  });
});

describe('Ore macchine Statistiche e Report', () => {
  const lavoro = {
    id: 'L1',
    terrenoId: 't1',
    tipoLavoro: 'Aratura',
    macchinaId: 'm1',
    stato: 'in_corso',
    dataInizio: '2026-01-10'
  };
  const oraMarzo = {
    id: 'o1',
    data: '2026-03-12',
    stato: 'validate',
    oreNette: 6,
    oreMacchina: 6,
    macchinaId: 'm1',
    tipoLavoro: 'Erpicatura',
    operaioId: 'op1'
  };
  const oraAprile = {
    id: 'o2',
    data: '2026-04-02',
    stato: 'validate',
    oreNette: 4,
    oreMacchina: 4,
    macchinaId: 'm1',
    tipoLavoro: 'Aratura',
    operaioId: 'op1'
  };
  const diarioCoperto = {
    id: 'd1',
    terrenoId: 't1',
    data: '2026-03-12',
    tipoLavoro: 'Erpicatura',
    oreMacchina: 6,
    macchinaId: 'm1'
  };
  const diarioPuro = {
    id: 'd2',
    terrenoId: 't1',
    data: '2026-05-20',
    tipoLavoro: 'Fresatura',
    oreMacchina: 3,
    macchinaId: 'm1'
  };

  function oreRows() {
    return [
      { lavoroId: 'L1', lavoro, ora: oraMarzo },
      { lavoroId: 'L1', lavoro, ora: oraAprile }
    ];
  }

  function lineeReport() {
    const chiavi = buildChiaviDiarioDaOreValidate(
      [lavoro],
      new Map([['L1', { oreDocs: [oraMarzo, oraAprile] }]]),
      '2026-01-01',
      '2026-06-30',
      { campoOre: 'oreMacchina', includeOreInChiave: true }
    );
    const lines = [
      { sessionId: 'ora:L1:o1', ore: 6, dataIso: '2026-03-12', macchinaId: 'm1' },
      { sessionId: 'ora:L1:o2', ore: 4, dataIso: '2026-04-02', macchinaId: 'm1' }
    ];
    for (const att of [diarioCoperto, diarioPuro]) {
      const chiave = chiaveAntiDoppioDaDiarioMacchina(att, att.oreMacchina);
      if (chiave && chiavi.has(chiave)) continue;
      lines.push({ sessionId: `att:${att.id}`, ore: att.oreMacchina, dataIso: att.data, macchinaId: 'm1', attivitaId: att.id });
    }
    return { chiavi, lines };
  }

  it('usa la stessa chiave anti-doppio e gli stessi totali mensili e trimestrali', () => {
    const chiaveOra = chiaveAntiDoppioDaOraMacchina(oraMarzo, lavoro, 6);
    const chiaveDiario = chiaveAntiDoppioDaDiarioMacchina(diarioCoperto, 6);
    expect(chiaveOra).toBe(chiaveDiario);
    expect(buildChiaviDiarioDaOreRows(oreRows()).has(chiaveDiario)).toBe(true);

    const attivita = [diarioCoperto, diarioPuro];
    const mesiStats = aggregaOreMacchinePerMese(attivita, oreRows());
    const { lines } = lineeReport();
    const mesiReport = aggregateMonthlyOreMacchina(lines);

    const oreStats = Object.fromEntries(mesiStats.map((r) => [r.mese, r.ore]));
    expect(oreStats['2026-03']).toBe(6);
    expect(oreStats['2026-04']).toBe(4);
    expect(oreStats['2026-05']).toBe(3);
    expect(aggregaOreMacchineTotali(attivita, oreRows())).toBe(13);
    expect(oreSessioneMacchinaFromLines(lines)).toBe(13);

    const trimestreStats = mesiStats
      .filter((r) => r.mese >= '2026-04' && r.mese <= '2026-06')
      .reduce((s, r) => s + r.ore, 0);
    const trimestreReport = aggregateMonthlyOreMacchina(lines)
      .filter((r) => r.key >= '2026-04' && r.key <= '2026-06')
      .reduce((s, r) => s + (Number(r.oreValidate) || 0), 0);
    expect(trimestreStats).toBe(7);
    expect(trimestreReport).toBe(7);
    expect(mesiReport.find((r) => r.key === '2026-03').oreValidate).toBe(6);
    expect(mesiReport.find((r) => r.key === '2026-05').oreValidate).toBe(3);
  });

  it('formatta gli intervalli in gg/mm/aaaa con dataDa non successiva a dataA', () => {
    expect(formatIntervalloDateIt('2026-03-10', '2026-01-02')).toBe('02/01/2026 - 10/03/2026');
    expect(formatIntervalloDateIt('10/03/2026', '2026-03-01')).toBe('01/03/2026 - 10/03/2026');
    expect(formatIntervalloDateIt('2026-03-10', '2026-03-10')).toBe('10/03/2026');
    expect(formatIntervalloDateIt('non-una-data', '2026-13-40')).toBe('Tutti i periodi');
    expect(formatIntervalloDateIt('', '')).toBe('Tutti i periodi');
    const html = leggi('core/statistiche-standalone.html');
    expect(html).toContain('formatIntervalloDateIt');
    expect(html).not.toContain('async function getOreMacchineTotali(');
    expect(html).not.toContain('async function getOreMacchinePerMese(');
    expect(html).not.toContain('async function loadStatisticheMacchine(');
  });
});

describe('Segnalazione guasti — Lavoro corrente', () => {
  it('tiene solo assegnato, in corso e attivo', () => {
    const lavori = [
      { id: 'a', stato: 'assegnato' },
      { id: 'b', stato: 'in_corso' },
      { id: 'c', stato: 'attivo' },
      { id: 'd', stato: 'rinviato' },
      { id: 'e', stato: 'sospeso' },
      { id: 'f', stato: 'in_standby' },
      { id: 'g', stato: 'completato_da_approvare' },
      { id: 'h', stato: 'completato' },
      { id: 'i', stato: 'annullato' }
    ];
    expect(filtraLavoriCorrentiSegnalazioneGuasto(lavori).map((l) => l.id)).toEqual(['a', 'b', 'c']);
    expect(isLavoroCorrenteSegnalazioneGuasto('rinviato')).toBe(false);
    expect(isLavoroCorrenteSegnalazioneGuasto('sospeso')).toBe(false);
    expect(isLavoroCorrenteSegnalazioneGuasto('in_standby')).toBe(false);
    const html = leggi('core/admin/segnalazione-guasti-standalone.html');
    expect(html).toContain('isLavoroCorrenteSegnalazioneGuasto');
    expect(html).toContain('guasto.loadMachinesRetry');
    expect(leggi('core/config/field-ui-i18n.js')).toContain('Non riesco a caricare le macchine, riprova');
    expect(html).toContain('selectedIndex = 0');
  });
});

describe('Segna Ore — giorno non prima dell’inizio', () => {
  const oggi = new Date(2026, 9, 11);

  it.each([
    ['assegnato', { stato: 'assegnato', dataInizio: new Date(2026, 9, 20) }],
    ['in_corso', { stato: 'in_corso', dataInizio: new Date(2026, 9, 15) }],
    ['ripresa', { stato: 'assegnato', ripresaDaLavoroId: 's1', dataInizio: new Date(2026, 9, 18) }]
  ])('%s blocca un giorno prima della data di inizio', (_nome, lavoro) => {
    const menu = lavoroSelezionabilePerOre({ lavoro, ruolo: 'operaio', oggi });
    const salva = lavoroSelezionabilePerOre({
      lavoro,
      ruolo: 'operaio',
      oggi,
      giorno: '2026-10-11'
    });
    expect(salva.ok).toBe(false);
    expect(salva.motivo).toMatch(/data di inizio/);
    expect(() => assertGiornoOreAmmesso(lavoro, operaio, '2026-10-11')).toThrow(/data di inizio/);
    if (lavoro.stato === 'in_corso' || lavoro.ripresaDaLavoroId) {
      expect(menu.ok).toBe(true);
    }
  });

  it('senza data di inizio un lavoro aperto resta segnabile oggi', () => {
    const lavoro = { stato: 'in_corso' };
    expect(lavoroSelezionabilePerOre({
      lavoro,
      ruolo: 'operaio',
      oggi,
      giorno: '2026-10-11'
    }).ok).toBe(true);
    expect(() => assertGiornoOreAmmesso(lavoro, operaio, '2026-10-11')).not.toThrow();
  });
});

describe('Testi utente', () => {
  it('usa il singolare con un solo operaio', () => {
    expect(t('squad.ready', 'it', { n: 1 })).toBe('Squadra pronta: il messaggio arriverà a 1 operaio.');
    expect(t('comm.sentCount', 'it', { n: 1 })).toBe('Comunicazione inviata a 1 operaio.');
    expect(t('squad.ready', 'it', { n: 3 })).toContain('3 operai');
    expect(t('squad.ready', 'en', { n: 1 })).toContain('1 worker');
  });

  it('scrive miscela e ettari con la virgola italiana', () => {
    const testo = testoAnteprimaMiscela({
      prodotti: [{ nome: 'Rame', dosePerEttaro: 1.5, quantita: 3.2, unita: 'kg', dosePerEttolitro: 0.375 }],
      ettolitriPerEttaro: 4.5,
      ettolitriTotali: 9
    });
    expect(testo).toContain('1,5');
    expect(testo).toContain('3,2 kg');
    expect(testo).toContain('333,3 g/hl');
    expect(testo).toContain('4,5 hl/ha');
    expect(testo).not.toContain('1.5');
    expect(formattaQuantitaIt(12.5, 2)).toBe('12,5');
    const controller = leggi('core/admin/js/gestione-lavori-controller.js');
    expect(controller).toContain('formattaQuantitaIt');
    expect(controller).not.toContain('totaleSuperficieLavorata.toFixed(2)');
    expect(controller).not.toContain('superficieLavorata.toFixed(2)');
  });

  it('il sostituto libero mostra la data dell’assenza se non è oggi', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 26, 12, 0, 0));
    try {
      const oggi = new Date();
      const oggiIso = `${oggi.getFullYear()}-${String(oggi.getMonth() + 1).padStart(2, '0')}-${String(oggi.getDate()).padStart(2, '0')}`;
      const altra = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() + 2);
      const altraIso = `${altra.getFullYear()}-${String(altra.getMonth() + 1).padStart(2, '0')}-${String(altra.getDate()).padStart(2, '0')}`;
      const altraLabel = `${String(altra.getDate()).padStart(2, '0')}/${String(altra.getMonth() + 1).padStart(2, '0')}`;
      expect(buildMotivoDisponibilita(DISPONIBILITA_LIBERO, null, oggiIso)).toBe('Disponibile oggi');
      expect(buildMotivoDisponibilita(DISPONIBILITA_LIBERO, null, altraIso)).toBe(`Disponibile il ${altraLabel}`);
      expect(buildMotivoDisponibilita(DISPONIBILITA_LIBERO, null)).toBe('Disponibile oggi');
    } finally {
      vi.useRealTimers();
    }
  });

  it('le note dei Report restano in italiano semplice', () => {
    const macchine = assembleMacchineReport({ lines: [], macchine: [] });
    const note = (macchine.notes || []).join(' ');
    expect(note).toContain('da rifornimento');
    expect(note).not.toContain('origineCarburante=pieno');
    const economici = leggi('modules/report/views/report-economici-standalone.html');
    expect(economici).toContain('coltura non ancora indicata');
    expect(economici).not.toContain('senza anagrafica coltura (iii)');
    const movimenti = leggi('modules/magazzino/views/movimenti-standalone.html');
    expect(movimenti).toContain('createMovimento');
    expect(movimenti).toContain('setMovimentoConId');
    expect(movimenti).toContain('La giacenza è sotto zero.');
    expect(movimenti).not.toContain('applyGiacenzaDelta');
  });
});

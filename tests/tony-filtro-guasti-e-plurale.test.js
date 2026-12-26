import { createRequire } from 'module';
import { describe, it, expect } from 'vitest';
import {
  filtroGravitaGuastiDaMessaggio as filtroGravitaClient,
  filtroStatoGuastiDaMessaggio as filtroStatoClient,
} from '../shared/js/filtro-guasti-tony.js';
import {
  tonyWantsDashboardArea,
  tonyResolveDashboardAreaReply,
  buildDashboardAreaText,
} from '../core/js/tony/meteo-dashboard-quick-reply-utils.js';
import { buildGuastiApertiBriefingFromGuasti } from '../core/js/dashboard-tony-briefing-text.js';
import { formatDashboardLavoriOreOggiReply } from '../core/js/tony/tony-dashboard-lavori-ore-oggi.js';

const require = createRequire(import.meta.url);
const {
  filtroGravitaGuastiDaMessaggio,
  filtroStatoGuastiDaMessaggio,
  formatGuastiAperti,
  arricchisciGuastiAperti,
  applicaFiltroGuastiAlContestoLlm,
} = require('../functions/tony-guasti-context.js');
const { tryTonyQuickReplies } = require('../functions/tony-quick-replies.js');
const {
  formatRiepilogoLavoriOreOggiReply,
  tonyWantsRiepilogoLavoriOreOggi,
  buildRiepilogoLavoriOreGiorno,
} = require('../functions/tony-riepilogo-lavori-ore-giorno.js');

const macchine = [
  { id: 'same', nome: 'Trattore Same Dorado 90', tipoMacchina: 'trattore' },
  { id: 't5', nome: 'Trattore T5', tipoMacchina: 'trattore' },
  { id: 'fiat', nome: 'Fiat 880', tipoMacchina: 'trattore' },
  { id: 'at1', nome: 'Atomizzatore Nobili 800 L', tipoMacchina: 'attrezzo' },
];

const guastiMisti = [
  { id: 'g1', stato: 'in-attesa', tipoGuasto: 'macchina', componenteGuasto: 'trattore', macchinaId: 'same', gravita: 'grave' },
  { id: 'g2', stato: 'in-attesa', tipoGuasto: 'macchina', componenteGuasto: 'trattore', macchinaId: 't5', gravita: 'non-grave' },
  { id: 'g3', stato: 'aperto', tipoGuasto: 'macchina', componenteGuasto: 'trattore', macchinaId: 'fiat', gravita: 'non-grave' },
  { id: 'g4', stato: 'in-attesa', tipoGuasto: 'macchina', componenteGuasto: 'attrezzo', attrezzoId: 'at1', gravita: 'non-grave' },
  { id: 'g5', stato: 'risolto', tipoGuasto: 'macchina', componenteGuasto: 'trattore', macchinaId: 't5', gravita: 'grave' },
];

const arricchitiAperti = arricchisciGuastiAperti(
  guastiMisti.filter((g) => g.stato !== 'risolto'),
  macchine
);
const arricchitiTutti = arricchisciGuastiAperti(guastiMisti, macchine);

function briefingDashboard() {
  const brief = buildGuastiApertiBriefingFromGuasti(guastiMisti, macchine);
  return {
    hasParcoMacchine: true,
    availableModules: ['parcoMacchine'],
    guastiAperti: brief.count,
    summaryGuasti: brief.summaryGuasti,
    guastiApertiElenco: brief.elenco,
  };
}

function ctxGuasti() {
  return {
    azienda: {
      guastiAperti: arricchitiAperti,
      guastiTutti: arricchitiTutti,
    },
    moduli_attivi: ['parcoMacchine', 'tony'],
    dashboard: { moduli_attivi: ['parcoMacchine', 'tony'] },
  };
}

describe('parser gravità e stato guasti', () => {
  const casiGravita = [
    ['quali guasti non gravi sono aperti adesso?', 'non-grave'],
    ['ci sono guasti lievi?', 'non-grave'],
    ['guasti piccoli', 'non-grave'],
    ['guasti non bloccanti', 'non-grave'],
    ['quali guasti gravi sono aperti?', 'grave'],
    ['ci sono guasti bloccanti?', 'grave'],
    ['il trattore è fermo?', 'grave'],
    ['quali guasti sono aperti?', 'tutti'],
  ];

  it('allinea client e functions su gravità e stato', () => {
    casiGravita.forEach(([frase, atteso]) => {
      expect(filtroGravitaClient(frase)).toBe(atteso);
      expect(filtroGravitaGuastiDaMessaggio(frase)).toBe(atteso);
    });
    expect(filtroStatoClient('quali guasti sono stati risolti?')).toBe('risolti');
    expect(filtroStatoGuastiDaMessaggio('quali guasti sono stati risolti?')).toBe('risolti');
    expect(filtroStatoClient('quali guasti sono aperti?')).toBe('aperti');
    expect(filtroStatoGuastiDaMessaggio('tutti i guasti')).toBe('tutti');
    expect(filtroStatoClient('quali guasti ci sono adesso')).toBe('aperti');
  });
});

describe('filtro guasti Dashboard e functions', () => {
  it('«quali guasti non gravi sono aperti adesso?» esclude il grave', () => {
    const domanda = 'quali guasti non gravi sono aperti adesso?';
    expect(tonyWantsDashboardArea(domanda)).toBe('guasti');
    const briefing = briefingDashboard();
    expect(tonyResolveDashboardAreaReply('guasti', { message: domanda, briefing })).toBe('guasti');
    const locale = buildDashboardAreaText(briefing, 'guasti', domanda);
    expect(locale).toMatch(/Trattore T5/);
    expect(locale).toMatch(/Fiat 880/);
    expect(locale).toMatch(/Atomizzatore Nobili 800 L/);
    expect(locale).not.toMatch(/Same Dorado 90/);
    expect(locale).toMatch(/non grave/);
    expect(locale).not.toMatch(/non-grave/);

    const server = formatGuastiAperti(arricchitiAperti, domanda);
    expect(server).toMatch(/Trattore T5/);
    expect(server).not.toMatch(/Same Dorado 90/);
    expect(server).not.toMatch(/non-grave/);

    const hit = tryTonyQuickReplies({ message: domanda, ctx: ctxGuasti() });
    expect(hit).not.toBeNull();
    expect(hit.id).toBe('query_guasti_aperti');
    expect(hit.text).not.toMatch(/Same Dorado 90/);
    expect(hit.text).toMatch(/Trattore T5/);
  });

  it('«quali guasti gravi sono aperti?» e «ci sono guasti bloccanti?» includono solo grave', () => {
    ['quali guasti gravi sono aperti?', 'ci sono guasti bloccanti?'].forEach((domanda) => {
      const locale = buildDashboardAreaText(briefingDashboard(), 'guasti', domanda);
      expect(locale).toMatch(/Same Dorado 90/);
      expect(locale).not.toMatch(/Trattore T5/);
      expect(locale).not.toMatch(/Fiat 880/);
      const hit = tryTonyQuickReplies({ message: domanda, ctx: ctxGuasti() });
      expect(hit).not.toBeNull();
      expect(hit.id).toBe('query_guasti_aperti');
      expect(hit.text).toMatch(/Same Dorado 90/);
      expect(hit.text).not.toMatch(/Trattore T5/);
    });
  });

  it('«ci sono guasti lievi?» include solo non grave', () => {
    const domanda = 'ci sono guasti lievi?';
    const locale = buildDashboardAreaText(briefingDashboard(), 'guasti', domanda);
    expect(locale).not.toMatch(/Same Dorado 90/);
    expect(locale).toMatch(/Trattore T5/);
    const hit = tryTonyQuickReplies({ message: domanda, ctx: ctxGuasti() });
    expect(hit).not.toBeNull();
    expect(hit.text).not.toMatch(/Same Dorado 90/);
    expect(hit.text).toMatch(/\(non grave\)/);
  });

  it('«quali guasti sono aperti?» elenca tutti gli aperti con etichetta naturale', () => {
    const domanda = 'quali guasti sono aperti?';
    const locale = buildDashboardAreaText(briefingDashboard(), 'guasti', domanda);
    expect(locale).toMatch(/Same Dorado 90/);
    expect(locale).toMatch(/Trattore T5/);
    expect(locale).toMatch(/\(grave\)/);
    expect(locale).toMatch(/\(non grave\)/);
    expect(locale).not.toMatch(/non-grave/);
    const hit = tryTonyQuickReplies({ message: domanda, ctx: ctxGuasti() });
    expect(hit.text).toMatch(/Same Dorado 90/);
    expect(hit.text).toMatch(/\(non grave\)/);
    expect(hit.text).not.toMatch(/non-grave/);
  });

  it('«quali guasti sono stati risolti?» non resta sul testo degli aperti in Dashboard', () => {
    const domanda = 'quali guasti sono stati risolti?';
    expect(tonyWantsDashboardArea(domanda)).toBe(null);
    expect(tonyResolveDashboardAreaReply(tonyWantsDashboardArea(domanda), { message: domanda, briefing: briefingDashboard() })).toBe(null);
    const hit = tryTonyQuickReplies({ message: domanda, ctx: ctxGuasti() });
    expect(hit).not.toBeNull();
    expect(hit.id).toBe('query_guasti_aperti');
    expect(hit.text).toMatch(/risolt/i);
    expect(hit.text).toMatch(/Trattore T5/);
    expect(hit.text).not.toMatch(/Same Dorado 90/);
    expect(hit.text).not.toMatch(/Atomizzatore Nobili/);
  });

  it('lista filtrata vuota usa un messaggio naturale', () => {
    const soloGravi = {
      hasParcoMacchine: true,
      guastiAperti: 1,
      summaryGuasti: 'C\'è 1 guasto aperto: Trattore Same Dorado 90 (grave).',
      guastiApertiElenco: [{ mezzoLabel: 'Trattore Same Dorado 90', gravita: 'grave', stato: 'in-attesa' }],
    };
    expect(buildDashboardAreaText(soloGravi, 'guasti', 'quali guasti non gravi sono aperti adesso?'))
      .toBe('Non risultano guasti non gravi aperti.');
    const soloLievi = arricchisciGuastiAperti(
      [{ id: 'g2', stato: 'in-attesa', tipoGuasto: 'macchina', macchinaId: 't5', gravita: 'non-grave' }],
      macchine
    );
    expect(formatGuastiAperti(soloLievi, 'quali guasti gravi sono aperti?'))
      .toBe('Non risultano guasti gravi aperti.');
    expect(formatGuastiAperti(arricchitiAperti, 'quali guasti sono stati risolti?'))
      .toBe('Non risultano guasti risolti.');
  });

  it('il contesto LLM riceve solo i guasti del filtro chiesto', () => {
    const filtrato = applicaFiltroGuastiAlContestoLlm(
      { guastiAperti: arricchitiAperti, guastiTutti: arricchitiTutti },
      'quali guasti non gravi sono aperti adesso?'
    );
    expect(filtrato.guastiAperti.map((g) => g.macchinaId || g.attrezzoId).sort()).toEqual(['at1', 'fiat', 't5']);
    expect(filtrato.filtroGuastiApplicato.gravita).toBe('non-grave');
  });
});

describe('concordanza singolare e plurale dei sospesi precedenti', () => {
  it('con 1 lavoro usa «Resta aperto anche 1 lavoro sospeso»', () => {
    const client = formatDashboardLavoriOreOggiReply({
      wantsLavori: true,
      wantsOre: false,
      lavori: {
        attivi: 1,
        sospesi: 0,
        completati: 0,
        totale: 1,
        sospesiAperti: { totale: 1 },
      },
    });
    expect(client).toMatch(/Resta aperto anche 1 lavoro sospeso dei giorni precedenti/);
    expect(client).not.toMatch(/Restano aperti anche 1 /);

    const parsed = tonyWantsRiepilogoLavoriOreOggi('quanti lavori ci sono oggi?', '2026-12-26');
    const server = formatRiepilogoLavoriOreOggiReply(
      parsed,
      buildRiepilogoLavoriOreGiorno(
        [
          { id: 'oggi', stato: 'in_corso', dataInizio: '2026-12-26' },
          { id: 'ieri', stato: 'sospeso', dataInizio: '2026-12-20' },
        ],
        [],
        '2026-12-26'
      )
    );
    expect(server).toMatch(/Resta aperto anche 1 lavoro sospeso dei giorni precedenti/);
    expect(server).not.toMatch(/Restano aperti anche 1 /);
  });

  it('con 2 lavori usa «Restano aperti anche 2 lavori sospesi»', () => {
    const client = formatDashboardLavoriOreOggiReply({
      wantsLavori: true,
      wantsOre: false,
      lavori: {
        attivi: 1,
        sospesi: 0,
        completati: 0,
        totale: 1,
        sospesiAperti: { totale: 2 },
      },
    });
    expect(client).toMatch(/Restano aperti anche 2 lavori sospesi dei giorni precedenti/);

    const parsed = tonyWantsRiepilogoLavoriOreOggi('quanti lavori ci sono oggi?', '2026-12-26');
    const server = formatRiepilogoLavoriOreOggiReply(
      parsed,
      buildRiepilogoLavoriOreGiorno(
        [
          { id: 'oggi', stato: 'in_corso', dataInizio: '2026-12-26' },
          { id: 'a', stato: 'sospeso', dataInizio: '2026-12-20' },
          { id: 'b', stato: 'sospeso', dataInizio: '2026-12-21' },
        ],
        [],
        '2026-12-26'
      )
    );
    expect(server).toMatch(/Restano aperti anche 2 lavori sospesi dei giorni precedenti/);
  });

  it('con 1 ora validata usa il singolare nel dettaglio', () => {
    const client = formatDashboardLavoriOreOggiReply({
      wantsLavori: false,
      wantsOre: true,
      ore: { validate: 1, daValidare: 2, totale: 3 },
    });
    expect(client).toMatch(/1 validata/);
    expect(client).not.toMatch(/1 validate/);
  });
});

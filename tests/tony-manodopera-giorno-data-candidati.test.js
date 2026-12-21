/**
 * @vitest-environment node
 */

import { createRequire } from 'module';
import { describe, test, expect } from 'vitest';
import {
  classifyDisponibilitaCandidato as classifyClient,
  wouldOrigineFallBelowMin as wouldClient,
  rankAndLimitShortlist as rankClient,
  operaioQualificatoPerSkill as qualClient,
  getMinStelleSuSkillRichieste as stelleClient
} from '../core/services/manodopera-sostituti-shortlist-logic.js';
import { isLavoroPrestabile as prestabileClient } from '../core/config/manodopera-sostituzione-policy-config.js';

const require = createRequire(import.meta.url);
const {
  parseGiornoRichiesto,
  formatGiornoEtichetta,
  buildManodoperaGiornoSnapshot,
  buildCandidatiPerRuolo,
  enrichManodoperaGiornoForMessage,
  isManodoperaGiornoQuestion,
  isGuastoManodoperaQuestion,
  formatManodoperaGiornoQuickReply,
  resolveRuoloGuasto,
  parseFiltroTipoLavoro
} = require('../functions/tony-manodopera-giorno-context.js');
const serverLogic = require('../functions/manodopera-shortlist-logic.js');
const { classifyTonyIntentShadow } = require('../functions/tony-intent-router.js');

const NOW = new Date('2026-12-19T10:00:00+01:00'); // sabato

function snapBase(overrides = {}) {
  return buildManodoperaGiornoSnapshot({
    now: NOW,
    giornoKey: '2026-12-19',
    operai: [
      { id: 't1', nome: 'Luca', tipoOperaio: 'trattorista' },
      { id: 't2', nome: 'Marco', tipoOperaio: 'trattorista' },
      { id: 'm1', nome: 'Paolo', tipoOperaio: 'meccanico' },
      { id: 'e1', nome: 'Gino', tipoOperaio: 'elettricista' },
      { id: 'o1', nome: 'Anna', tipoOperaio: 'semplice' },
      { id: 'cap1', nome: 'Bruno', ruoli: ['caposquadra'] }
    ],
    profili: [
      { userId: 't1', skillDichiarate: ['guida_trattore'], skillCalcolate: [{ skillId: 'guida_trattore', stelle: 4 }] },
      { userId: 't2', skillDichiarate: ['guida_trattore'], skillCalcolate: [{ skillId: 'guida_trattore', stelle: 2 }] },
      { userId: 'm1', skillDichiarate: ['manutenzione'], skillCalcolate: [{ skillId: 'manutenzione', stelle: 5 }] },
      { userId: 'e1', skillDichiarate: ['manutenzione'], skillCalcolate: [{ skillId: 'manutenzione', stelle: 3 }] },
      { userId: 'o1', skillDichiarate: ['potatura_manuale'], skillCalcolate: [{ skillId: 'potatura_manuale', stelle: 3 }] }
    ],
    squadre: [{ caposquadraId: 'cap1', operai: ['o1'] }],
    assenze: [],
    terreni: [{ id: 'T-A', nome: 'Sangiovese' }],
    lavori: [
      {
        id: 'L-POT',
        nome: 'Potatura Sangiovese',
        tipoLavoro: 'Potatura',
        sottocategoriaCodice: 'potatura_manuale',
        stato: 'in_corso',
        caposquadraId: 'cap1',
        terrenoId: 'T-A',
        dataInizio: new Date('2026-12-19T08:00:00+01:00'),
        durataPrevista: 1,
        prioritaOperativa: 'normale',
        equipaggioGiorno: {
          '2026-12-19': {
            partecipazioni: [{ operaioId: 'o1', stato: 'previsto', origine: 'squadra' }]
          }
        }
      },
      {
        id: 'L-TRAT',
        nome: 'Trattamento',
        tipoLavoro: 'Trattamento',
        stato: 'assegnato',
        operaioId: 't2',
        terrenoId: 'T-A',
        dataInizio: new Date('2026-12-19T08:00:00+01:00'),
        durataPrevista: 1,
        prioritaOperativa: 'scalabile',
        macchinaId: 'MAC1'
      }
    ],
    ...overrides
  });
}

describe('parseGiornoRichiesto', () => {
  test('oggi / domani / ieri / dopodomani', () => {
    expect(parseGiornoRichiesto('chi è libero oggi', NOW)).toBe('2026-12-19');
    expect(parseGiornoRichiesto('quali lavori ci sono domani', NOW)).toBe('2026-12-20');
    expect(parseGiornoRichiesto('ieri', NOW)).toBe('2026-12-18');
    expect(parseGiornoRichiesto('dopodomani', NOW)).toBe('2026-12-21');
  });

  test('lunedì / sabato / domenica = prossima occorrenza incluso oggi', () => {
    expect(parseGiornoRichiesto('chi lavora sabato', NOW)).toBe('2026-12-19');
    expect(parseGiornoRichiesto('chi lavora domenica', NOW)).toBe('2026-12-20');
    expect(parseGiornoRichiesto('chi lavora lunedì', NOW)).toBe('2026-12-21');
  });

  test('20 dicembre e 20/12', () => {
    expect(parseGiornoRichiesto('lavori del 20 dicembre', NOW)).toBe('2026-12-20');
    expect(parseGiornoRichiesto('il 20/12', NOW)).toBe('2026-12-20');
  });

  test('etichetta familiare', () => {
    expect(formatGiornoEtichetta('2026-12-19', NOW)).toBe('oggi');
    expect(formatGiornoEtichetta('2026-12-20', NOW)).toBe('domani');
    expect(formatGiornoEtichetta('2026-12-21', NOW)).toBe('dopodomani');
    expect(formatGiornoEtichetta('2026-12-22', NOW)).toMatch(/martedì 22 dicembre/);
  });
});

describe('snapshot per data e filtro', () => {
  test('snapshot per data diversa da oggi', () => {
    const snap = buildManodoperaGiornoSnapshot({
      now: NOW,
      giornoKey: '2026-12-20',
      operai: [{ id: 'a', nome: 'Anna' }],
      squadre: [],
      assenze: [],
      lavori: [
        {
          id: 'L1',
          nome: 'Potatura',
          tipoLavoro: 'Potatura',
          stato: 'assegnato',
          operaioId: 'a',
          dataInizio: new Date('2026-12-20T08:00:00+01:00'),
          durataPrevista: 1
        }
      ]
    });
    expect(snap.giornoKey).toBe('2026-12-20');
    expect(snap.giornoEtichetta).toBe('domani');
    expect(snap.kpi.lavoriGiorno).toBe(1);
    expect(snap.perLavoro[0].tipoLavoro).toBe('Potatura');
  });

  test('filtro «a potare»', () => {
    const snap = snapBase({ filtroTipoLavoro: { token: 'potatur', keys: ['potatur', 'potare'] } });
    expect(snap.perLavoro).toHaveLength(1);
    expect(snap.perLavoro[0].lavoroId).toBe('L-POT');
    expect(snap.perLavoro[0].terreno).toBe('Sangiovese');
    expect(snap.perLavoro[0].caposquadraNome).toMatch(/Bruno/);
    expect(snap.perLavoro[0].attiviNomi).toContain('Anna');
  });

  test('data senza lavori', () => {
    const snap = buildManodoperaGiornoSnapshot({
      now: NOW,
      giornoKey: '2026-12-25',
      operai: [{ id: 'a', nome: 'Anna' }],
      squadre: [],
      assenze: [],
      lavori: []
    });
    expect(snap.nessunLavoroMessaggio).toMatch(/non ci sono lavori programmati/);
    const text = formatManodoperaGiornoQuickReply(snap, 'quali lavori ci sono il 25 dicembre');
    expect(text).toMatch(/non ci sono lavori programmati/);
  });
});

describe('buildCandidatiPerRuolo', () => {
  test('liberi prima di spostabili, ordine stelline', () => {
    const snap = snapBase();
    const cand = buildCandidatiPerRuolo(snap, { skillIds: ['guida_trattore'] });
    expect(cand.length).toBeGreaterThanOrEqual(2);
    expect(cand[0].disponibilita).toBe('libero');
    expect(cand[0].operaioId).toBe('t1');
    const spost = cand.find((c) => c.disponibilita === 'spostabile');
    expect(spost && spost.operaioId).toBe('t2');
    const idxLibero = cand.findIndex((c) => c.disponibilita === 'libero');
    const idxSpost = cand.findIndex((c) => c.disponibilita === 'spostabile');
    expect(idxLibero).toBeLessThan(idxSpost);
  });

  test('esclusione sotto-minimo origine', () => {
    const snap = buildManodoperaGiornoSnapshot({
      now: NOW,
      giornoKey: '2026-12-19',
      operai: [
        { id: 't1', nome: 'Luca', tipoOperaio: 'trattorista' },
        { id: 'a', nome: 'Anna' },
        { id: 'b', nome: 'Bruno' },
        { id: 'c', nome: 'Carlo' },
        { id: 'd', nome: 'Dario' }
      ],
      profili: [
        { userId: 't1', skillCalcolate: [{ skillId: 'guida_trattore', stelle: 4 }] }
      ],
      squadre: [{ caposquadraId: 'capX', operai: ['t1', 'a', 'b', 'c'] }],
      assenze: [],
      macchine: [{ id: 'CAR1', nome: 'Carro raccolta', minPersoneEquipaggio: 4 }],
      lavori: [
        {
          id: 'L-CARRO',
          nome: 'Raccolta',
          tipoLavoro: 'Raccolta',
          stato: 'in_corso',
          caposquadraId: 'capX',
          attrezzoId: 'CAR1',
          dataInizio: new Date('2026-12-19T08:00:00+01:00'),
          durataPrevista: 1,
          prioritaOperativa: 'scalabile'
        }
      ]
    });
    const cand = buildCandidatiPerRuolo(snap, { skillIds: ['guida_trattore'] });
    expect(cand.find((c) => c.operaioId === 't1')).toBeUndefined();
  });

  test('trattorista e nessun candidato', () => {
    const snap = snapBase();
    const enriched = enrichManodoperaGiornoForMessage(
      snap,
      'c\'è un trattorista libero?'
    );
    expect(enriched.candidatiPerRuolo.length).toBeGreaterThan(0);
    expect(enriched.candidatiPerRuolo.every((c) => c.tipoOperaio === 'trattorista' || c.stelleMinime >= 2)).toBe(true);

    const empty = enrichManodoperaGiornoForMessage(
      buildManodoperaGiornoSnapshot({
        now: NOW,
        giornoKey: '2026-12-19',
        operai: [{ id: 'o1', nome: 'Anna', tipoOperaio: 'semplice' }],
        profili: [],
        squadre: [],
        assenze: [],
        lavori: []
      }),
      'chi è il trattorista libero?'
    );
    expect(empty.candidatiPerRuolo).toEqual([]);
    expect(empty.candidatiVuotoMessaggio).toMatch(/nessun trattorista libero o spostabile/);
  });

  test('parità con la logica client', () => {
    const profilo = { skillDichiarate: ['guida_trattore'], skillCalcolate: [] };
    expect(serverLogic.operaioQualificatoPerSkill(profilo, ['guida_trattore'])).toBe(
      qualClient(profilo, ['guida_trattore'])
    );
    expect(serverLogic.getMinStelleSuSkillRichieste(profilo, ['guida_trattore'])).toBe(
      stelleClient(profilo, ['guida_trattore'])
    );

    const impegno = { id: 'L0', prioritaOperativa: 'scalabile', nome: 'Potatura' };
    const dest = { id: 'L1', prioritaOperativa: 'critico' };
    const c1 = classifyClient({ impegno, lavoroDestinazione: dest, isPrestabile: prestabileClient });
    const c2 = serverLogic.classifyDisponibilitaCandidato({ impegno, lavoroDestinazione: dest });
    expect(c2.disponibilita).toBe(c1.disponibilita);

    const orig = { caposquadraId: 'cap1' };
    const squadre = [{ caposquadraId: 'cap1', operai: ['o1', 'o2', 'o3', 'o4'] }];
    expect(
      serverLogic.wouldOrigineFallBelowMin({
        lavoroOrigine: orig,
        squadreList: squadre,
        minPersoneOrigine: 4,
        operaioDaPrestareId: 'o2'
      })
    ).toBe(
      wouldClient({
        lavoroOrigine: orig,
        squadreList: squadre,
        minPersoneOrigine: 4,
        operaioDaPrestareId: 'o2'
      })
    );

    const list = [
      { operaioId: 's1', disponibilita: 'spostabile', stelleMinime: 3 },
      { operaioId: 'i1', disponibilita: 'impegnato', stelleMinime: 5 },
      { operaioId: 'l1', disponibilita: 'libero', stelleMinime: 2 }
    ];
    expect(serverLogic.rankAndLimitShortlist(list).map((r) => r.operaioId)).toEqual(
      rankClient(list).map((r) => r.operaioId)
    );
  });
});

describe('guasti meccanico / elettricista', () => {
  test('elettrico → elettricista prima; generico → meccanico; nessuno disponibile', () => {
    expect(resolveRuoloGuasto([{ dettagli: 'batteria scarica e luci' }])).toBe('elettricista');
    expect(resolveRuoloGuasto([{ dettagli: 'perdita olio idraulico' }])).toBe('meccanico');

    const snap = snapBase();
    const elettrico = enrichManodoperaGiornoForMessage(snap, 'chi è libero per il guasto elettrico?', {
      guastiAperti: [{ dettagli: 'centralina e cablaggio', macchina: 'T5' }]
    });
    expect(elettrico.guastoRuoloPreferito).toBe('elettricista');
    expect(elettrico.candidatiGuasto[0].tipoOperaio).toBe('elettricista');

    const generico = enrichManodoperaGiornoForMessage(snap, 'chi può risolvere il guasto?', {
      guastiAperti: [{ dettagli: 'cinghia rotta', macchina: 'T5' }]
    });
    expect(generico.guastoRuoloPreferito).toBe('meccanico');
    expect(generico.candidatiGuasto[0].tipoOperaio).toBe('meccanico');

    const nessuno = enrichManodoperaGiornoForMessage(
      buildManodoperaGiornoSnapshot({
        now: NOW,
        giornoKey: '2026-12-19',
        operai: [{ id: 'o1', nome: 'Anna', tipoOperaio: 'semplice' }],
        profili: [],
        squadre: [],
        assenze: [],
        lavori: []
      }),
      'c\'è qualcuno libero per il guasto?',
      { guastiAperti: [{ dettagli: 'motore' }] }
    );
    expect(nessuno.candidatiGuasto).toEqual([]);
    expect(nessuno.candidatiGuastoVuotoMessaggio).toMatch(/nessun meccanico/);
  });
});

describe('router e isManodoperaGiornoQuestion', () => {
  const frasi = [
    'cosa fanno oggi gli operai',
    'chi c\'è oggi a potare',
    'quali lavori ci sono domani',
    'chi lavora lunedì',
    'chi è libero',
    'chi è spostabile',
    'chi può sostituire Marco'
  ];

  test.each(frasi)('riconosce «%s»', (frase) => {
    expect(isManodoperaGiornoQuestion(frase)).toBe(true);
    const r = classifyTonyIntentShadow({
      message: frase,
      ctx: { moduli_attivi: ['tony', 'manodopera'], dashboard: { moduli_attivi: ['tony', 'manodopera'] } }
    });
    expect(r.domains).toContain('manodopera');
  });

  test('guasto + chi/libero', () => {
    expect(isGuastoManodoperaQuestion('chi è libero per il guasto?')).toBe(true);
    expect(isManodoperaGiornoQuestion('chi può risolvere il guasto')).toBe(true);
  });
});

describe('lavori in ritardo, liberi con stelline, sostituzione', () => {
  test('lavoro in_corso scaduto → operaio impegnato, non libero', () => {
    const snap = buildManodoperaGiornoSnapshot({
      now: NOW,
      giornoKey: '2026-12-19',
      operai: [
        { id: 'a', nome: 'Anna', cognome: 'Verdi' },
        { id: 'lib', nome: 'Luca', cognome: 'Neri' }
      ],
      squadre: [{ caposquadraId: 'cap1', operai: ['a'] }],
      assenze: [],
      lavori: [
        {
          id: 'L-OLD',
          nome: 'Potatura novembre',
          tipoLavoro: 'Potatura',
          stato: 'in_corso',
          caposquadraId: 'cap1',
          dataInizio: new Date('2026-11-21T08:00:00+01:00'),
          durataPrevista: 2
        }
      ]
    });
    const anna = snap.perOperaio.find((r) => r.operaioId === 'a');
    expect(anna.statoDisponibilita).toBe('impegnato');
    expect(snap.kpi.liberi).toBe(1);
    expect(snap.kpi.impegnati).toBeGreaterThanOrEqual(1);
  });

  test('«chi è libero o spostabile oggi?» → liberi poi spostabili con stelline', () => {
    const snap = snapBase();
    const enriched = enrichManodoperaGiornoForMessage(snap, 'chi è libero o spostabile oggi?');
    const text = formatManodoperaGiornoQuickReply(enriched, 'chi è libero o spostabile oggi?');
    expect(text).toMatch(/★/);
    expect(text).not.toMatch(/Manodopera oggi: \d+ liberi/);
    const idxLibero = text.toLowerCase().indexOf('liber');
    const idxSpost = text.toLowerCase().indexOf('spostabil');
    expect(idxLibero).toBeGreaterThanOrEqual(0);
    if (idxSpost >= 0) expect(idxLibero).toBeLessThan(idxSpost);
  });

  test('«chi può sostituire Marco Bianchi?» → nomi, mai solo conteggi', () => {
    const snap = buildManodoperaGiornoSnapshot({
      now: NOW,
      giornoKey: '2026-12-19',
      operai: [
        { id: 'mb', nome: 'Marco', cognome: 'Bianchi', tipoOperaio: 'semplice' },
        { id: 'o1', nome: 'Anna', cognome: 'Verdi', tipoOperaio: 'semplice' },
        { id: 'o2', nome: 'Luca', cognome: 'Neri', tipoOperaio: 'semplice' }
      ],
      profili: [
        { userId: 'mb', skillDichiarate: ['potatura_manuale'], skillCalcolate: [{ skillId: 'potatura_manuale', stelle: 3 }] },
        { userId: 'o1', skillDichiarate: ['potatura_manuale'], skillCalcolate: [{ skillId: 'potatura_manuale', stelle: 4 }] },
        { userId: 'o2', skillDichiarate: ['potatura_manuale'], skillCalcolate: [{ skillId: 'potatura_manuale', stelle: 2 }] }
      ],
      squadre: [],
      assenze: [],
      lavori: [
        {
          id: 'L-MB',
          nome: 'Potatura Sangiovese',
          tipoLavoro: 'Potatura',
          sottocategoriaCodice: 'potatura_manuale',
          stato: 'in_corso',
          operaioId: 'mb',
          dataInizio: new Date('2026-12-19T08:00:00+01:00'),
          durataPrevista: 1
        }
      ]
    });
    const msg = 'chi può sostituire Marco Bianchi?';
    const enriched = enrichManodoperaGiornoForMessage(snap, msg);
    const text = formatManodoperaGiornoQuickReply(enriched, msg);
    expect(text).toMatch(/Anna|Luca/);
    expect(text).toMatch(/★/);
    expect(text).not.toMatch(/^Manodopera oggi: \d+ liberi/);
  });

  test('filtro «a potatura» e «ad aratura»', () => {
    const snapPot = buildManodoperaGiornoSnapshot({
      now: NOW,
      giornoKey: '2026-12-19',
      filtroTipoLavoro: { token: 'potatur', keys: ['potatur', 'potare'] },
      operai: [{ id: 'a', nome: 'Anna' }],
      squadre: [],
      assenze: [],
      lavori: [
        {
          id: 'L-POT',
          nome: 'Potatura',
          tipoLavoro: 'Potatura',
          stato: 'in_corso',
          operaioId: 'a',
          dataInizio: new Date('2026-12-19T08:00:00+01:00'),
          durataPrevista: 1
        },
        {
          id: 'L-ARA',
          nome: 'Aratura',
          tipoLavoro: 'Aratura',
          stato: 'in_corso',
          operaioId: 'a',
          dataInizio: new Date('2026-12-19T08:00:00+01:00'),
          durataPrevista: 1
        }
      ]
    });
    expect(snapPot.perLavoro).toHaveLength(1);
    expect(snapPot.perLavoro[0].lavoroId).toBe('L-POT');

    const fPot = parseFiltroTipoLavoro('chi c\'è oggi a potatura?');
    const fAra = parseFiltroTipoLavoro('chi c\'è oggi ad aratura?');
    expect(fPot && fPot.keys.join(' ')).toMatch(/potar/);
    expect(fAra && fAra.keys.join(' ')).toMatch(/arat/);
  });

  test('«chi può sostituire Marco Bianchi?» non propone chi è già sulla sua squadra', () => {
    const snap = buildManodoperaGiornoSnapshot({
      now: NOW,
      giornoKey: '2026-12-19',
      operai: [
        { id: 'mb', nome: 'Marco', cognome: 'Bianchi', ruoli: ['caposquadra'] },
        { id: 'ip', nome: 'Ion', cognome: 'Popescu', tipoOperaio: 'semplice' },
        { id: 'ff', nome: 'Francesca', cognome: 'Fontana', tipoOperaio: 'semplice' },
        { id: 'sm', nome: 'Simone', cognome: 'Moretti', tipoOperaio: 'semplice' },
        { id: 'pi1', nome: 'Prova', cognome: 'Invito', tipoOperaio: 'semplice' },
        { id: 'pi2', nome: 'Prova', cognome: 'Invito283', tipoOperaio: 'semplice' },
        { id: 'gr', nome: 'Giorgio', cognome: 'Rinaldi', tipoOperaio: 'semplice' }
      ],
      profili: [
        { userId: 'gr', skillCalcolate: [{ skillId: 'potatura_manuale', stelle: 2 }] }
      ],
      squadre: [{ caposquadraId: 'mb', operai: ['ip', 'ff', 'sm'] }],
      assenze: [],
      lavori: [
        {
          id: 'L-222',
          nome: 'PROVA guasti #222',
          tipoLavoro: 'Guasti',
          stato: 'in_corso',
          caposquadraId: 'mb',
          dataInizio: new Date('2026-12-19T08:00:00+01:00'),
          durataPrevista: 1,
          prioritaOperativa: 'normale',
          equipaggioGiorno: {
            '2026-12-19': {
              partecipazioni: [
                { operaioId: 'ip', stato: 'previsto', origine: 'squadra' },
                { operaioId: 'ff', stato: 'previsto', origine: 'squadra' },
                { operaioId: 'sm', stato: 'previsto', origine: 'squadra' }
              ]
            }
          }
        },
        {
          id: 'L-ALTRO',
          nome: 'Potatura Collina',
          tipoLavoro: 'Potatura',
          sottocategoriaCodice: 'potatura_manuale',
          stato: 'in_corso',
          operaioId: 'gr',
          dataInizio: new Date('2026-12-19T08:00:00+01:00'),
          durataPrevista: 1,
          prioritaOperativa: 'scalabile'
        }
      ]
    });
    const msg = 'chi può sostituire Marco Bianchi?';
    const enriched = enrichManodoperaGiornoForMessage(snap, msg);
    const text = formatManodoperaGiornoQuickReply(enriched, msg);
    expect(text).not.toMatch(/Popescu|Fontana|Moretti/);
    expect(text).toMatch(/Prova Invito/);
    expect(text).toMatch(/Prova Invito283/);
    const nomi = (enriched.candidatiPerRuolo || []).map((c) => c.nome);
    expect(nomi.join(' ')).not.toMatch(/Popescu|Fontana|Moretti/);
    expect(nomi).toEqual(expect.arrayContaining(['Prova Invito', 'Prova Invito283']));
  });
});

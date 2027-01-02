/**
 * Tony e moduli spenti: guida solo sui moduli attivi, registro dal Diario, link e riquadri.
 * Casi da agricoltore. Sabato e domenica sono giorni di lavoro.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveEffectiveModules } from '../core/utils/module-access-resolver.js';
import { GUIDA_APP_PER_TONY } from '../core/services/tony-guida-app.js';
import { scaricoMagazzinoDaAvvisare } from '../core/services/scarico-magazzino-avviso.js';
import { aggregaRegistroUnico } from '../modules/trattamenti/services/registro-unico.js';
import {
  COLONNE_EXPORT_REGISTRO_UE,
  righeExportRegistroUe
} from '../modules/trattamenti/services/registro-unico-export.js';
import { hrefCompilaRiga, htmlAzioneCompila } from '../modules/trattamenti/js/hub-trattamenti-page.js';
import { decidiNavigazioneTonyLocale } from '../core/js/tony-nav-moduli.js';
import { deveMostrareRiquadroMeteoHome } from '../core/js/dashboard-meteo-riquadro.js';
import { dettaglioPrezziAbbonamento } from '../core/js/abbonamento-dettaglio-prezzi.js';
import {
  attivitaDiarioRichiedeOperatore,
  campiOperatoreDiarioPerSalvataggio
} from '../core/js/attivita-operatore-diario.js';

const require = createRequire(import.meta.url);
const { resolveEffectiveModules: resolveEffectiveModulesServer } = require('../functions/module-trial.js');
const { isTonyMeteoQuestion } = require('../functions/meteo-service.js');
const { isTonyOperationalCreationIntent, isTonyRegistrazioneCampoIntent } = require('../functions/tony-quick-replies.js');
const { filterAziendaByModuliAttivi, TONY_MODULI_ATTIVI_RULE } = require('../functions/tony-module-gate.js');
const { sliceContextAziendaToTier } = require('../functions/tony-context-tier.js');
const { tryTonyModuliSpentiReply } = require('../functions/tony-moduli-spenti.js');
const { tryTonyNavQuickReply } = require('../functions/tony-nav-quick-reply.js');

const ROOT = process.cwd();
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const BASE_TRATTAMENTI = ['trattamenti'];
const BASE_SOLO = [];
const BASE_MAGAZZINO = ['magazzino'];
const PIANO_COMPLETO = [
  'tony', 'trattamenti', 'magazzino', 'manodopera', 'vigneto', 'frutteto',
  'seminativo', 'orticole', 'meteo', 'parcoMacchine', 'contoTerzi', 'report'
];

const FRASE_LAVORO = 'Crea un lavoro di potatura per domani e assegnalo a Matteo';
const FRASE_RAME = 'Come registro un trattamento col rame?';
const FRASE_POLTIGLIA = 'Registrami un trattamento con poltiglia bordolese sulla Vigna Nord Sangiovese per oggi';
const FRASE_MAGAZZINO = 'Apri la pagina del magazzino';
const FRASE_COSA = 'Cosa ho fatto il 31?';

function ctxCombo(moduli, extraAzienda = {}) {
  return {
    moduli_attivi: moduli,
    dashboard: { moduli_attivi: moduli },
    azienda: {
      attivitaDiario: [
        {
          id: 'att-potatura-31',
          data: '2026-12-31',
          tipoLavoro: 'Potatura',
          terrenoNome: 'Vigna Nord',
          coltura: 'Sangiovese',
          orarioInizio: '08:00',
          oreNette: 4
        },
        {
          id: 'att-tratt-31',
          data: '2026-12-31',
          tipoLavoro: 'Trattamento',
          terrenoNome: 'Vigna Nord',
          coltura: 'Sangiovese',
          orarioInizio: '10:30',
          oreNette: 2
        }
      ],
      trattamentiRiepilogo: {
        elenco: [{ data: '2026-12-31', terreno: 'Vigna Nord', prodotti: ['Poltiglia'] }]
      },
      ...extraAzienda
    }
  };
}

describe('fonte unica moduli attivi: app e funzioni', () => {
  const casi = [
    { modules: ['trattamenti'], moduleTrials: {}, activeBundles: [] },
    {
      modules: ['trattamenti'],
      moduleTrials: { magazzino: { status: 'active', endsAt: '2099-01-01T00:00:00.000Z' } },
      activeBundles: []
    },
    { modules: [], moduleTrials: {}, activeBundles: ['gfv-completo'] }
  ];

  it.each(casi)('stesso elenco client e server %#', (tenant) => {
    const client = resolveEffectiveModules(tenant).slice().sort();
    const server = resolveEffectiveModulesServer(tenant).slice().sort();
    expect(client).toEqual(server);
  });
});

describe('Base + Trattamenti: Tony Guida', () => {
  const moduli = BASE_TRATTAMENTI;

  it('crea lavoro: risposta scritta sul Diario, senza cambio pagina', () => {
    const nav = decidiNavigazioneTonyLocale({
      tonyAvanzato: false,
      moduliAttivi: moduli,
      target: 'gestione lavori',
      messaggioUtente: FRASE_LAVORO
    });
    expect(nav.naviga).toBe(false);
    expect(nav.testo).toMatch(/Diario/i);
    expect(nav.testo).not.toMatch(/ti porto/i);

    const reply = tryTonyModuliSpentiReply({
      message: FRASE_LAVORO,
      moduliAttivi: moduli,
      isTonyAdvanced: false,
      ctx: ctxCombo(moduli)
    });
    expect(reply).toBeTruthy();
    expect(reply.command).toBeNull();
    expect(reply.text).toMatch(/Diario/i);
    expect(reply.text).not.toMatch(/Gestione lavori/i);
  });

  it('come registrare un trattamento col rame: Diario o Trattamenti, non Vigneto', () => {
    const reply = tryTonyModuliSpentiReply({
      message: FRASE_RAME,
      moduliAttivi: moduli,
      isTonyAdvanced: false,
      ctx: ctxCombo(moduli)
    });
    expect(reply).toBeTruthy();
    expect(reply.text).toMatch(/Diario|Trattamenti/i);
    expect(reply.text).not.toMatch(/Vigneto/i);
  });

  it('registrami un trattamento con poltiglia per oggi: spiegazione sul trattamento, non meteo', () => {
    expect(isTonyRegistrazioneCampoIntent(FRASE_POLTIGLIA)).toBe(true);
    expect(isTonyMeteoQuestion(FRASE_POLTIGLIA)).toBe(false);
    const reply = tryTonyModuliSpentiReply({
      message: FRASE_POLTIGLIA,
      moduliAttivi: moduli,
      isTonyAdvanced: false,
      ctx: ctxCombo(moduli)
    });
    expect(reply).toBeTruthy();
    expect(reply.text).toMatch(/trattamento/i);
    expect(reply.text).not.toMatch(/riquadro Meteo|previsioni meteo/i);
  });

  it('apri la pagina del magazzino: Magazzino non attivo', () => {
    const reply = tryTonyModuliSpentiReply({
      message: FRASE_MAGAZZINO,
      moduliAttivi: moduli,
      isTonyAdvanced: false,
      ctx: ctxCombo(moduli)
    });
    expect(reply).toBeTruthy();
    expect(reply.text).toMatch(/Magazzino non è attivo/i);
  });

  it('cosa ho fatto il 31: elenca anche la potatura del Diario', () => {
    const gated = filterAziendaByModuliAttivi(ctxCombo(moduli).azienda, moduli);
    expect(Array.isArray(gated.attivitaDiario)).toBe(true);
    expect(gated.attivitaDiario.some((a) => /potatura/i.test(a.tipoLavoro))).toBe(true);
    const sliced = sliceContextAziendaToTier(gated, 'T3');
    expect(Array.isArray(sliced.attivitaDiario)).toBe(true);
    expect(sliced.attivitaDiario.some((a) => /potatura/i.test(a.tipoLavoro))).toBe(true);

    const reply = tryTonyModuliSpentiReply({
      message: FRASE_COSA,
      moduliAttivi: moduli,
      isTonyAdvanced: false,
      ctx: { ...ctxCombo(moduli), azienda: gated },
      oggiIso: '2027-01-02'
    });
    expect(reply).toBeTruthy();
    expect(reply.text).toMatch(/potatura/i);
    expect(reply.text).toMatch(/31 dicembre|31\/12/i);
  });
});

describe('altre combinazioni di piano e moduli', () => {
  it('Base da solo: crea lavoro indica il Diario', () => {
    const reply = tryTonyModuliSpentiReply({
      message: FRASE_LAVORO,
      moduliAttivi: BASE_SOLO,
      isTonyAdvanced: false,
      ctx: ctxCombo(BASE_SOLO)
    });
    expect(reply.text).toMatch(/Diario/i);
  });

  it('Base da solo: trattamento si registra nel Diario, non in Vigneto', () => {
    const reply = tryTonyModuliSpentiReply({
      message: FRASE_RAME,
      moduliAttivi: BASE_SOLO,
      isTonyAdvanced: false,
      ctx: ctxCombo(BASE_SOLO)
    });
    expect(reply.text).toMatch(/Diario/i);
    expect(reply.text).not.toMatch(/Vigneto/i);
  });

  it('Base + Magazzino senza Manodopera: magazzino raggiungibile, lavori nel Diario', () => {
    const mag = tryTonyModuliSpentiReply({
      message: FRASE_MAGAZZINO,
      moduliAttivi: BASE_MAGAZZINO,
      isTonyAdvanced: false,
      ctx: ctxCombo(BASE_MAGAZZINO)
    });
    expect(mag == null || !/Magazzino non è attivo/i.test(mag.text)).toBe(true);

    const lavoro = tryTonyModuliSpentiReply({
      message: FRASE_LAVORO,
      moduliAttivi: BASE_MAGAZZINO,
      isTonyAdvanced: false,
      ctx: ctxCombo(BASE_MAGAZZINO)
    });
    expect(lavoro.text).toMatch(/Diario/i);
  });

  it('piano completo: Gestione lavori e Magazzino restano raggiungibili', () => {
    const navLavori = decidiNavigazioneTonyLocale({
      tonyAvanzato: true,
      moduliAttivi: PIANO_COMPLETO,
      target: 'gestione lavori',
      messaggioUtente: FRASE_LAVORO
    });
    expect(navLavori.naviga).toBe(true);

    const navMag = tryTonyNavQuickReply({
      message: FRASE_MAGAZZINO,
      ctx: { moduli_attivi: PIANO_COMPLETO, dashboard: { moduli_attivi: PIANO_COMPLETO } }
    });
    expect(navMag).toBeTruthy();
    expect(navMag.command).toBeTruthy();
    expect(String(navMag.command.target || '')).toMatch(/magazzino/i);
  });
});

describe('meteo vero resta meteo', () => {
  it.each([
    'domani conviene trattare?',
    'oggi posso lavorare nella vigna?',
    'che tempo fa oggi?'
  ])('resta domanda sul tempo: %s', (frase) => {
    expect(isTonyMeteoQuestion(frase)).toBe(true);
  });
});

describe('registro dal Diario: operatore, ora, patentino', () => {
  it('trattamento sabato 2 gennaio alle 10:30 con titolare: registro ed export', () => {
    const righe = aggregaRegistroUnico({
      categoriaPerNomeTipo: { trattamento: 'trattamenti', concimazione: 'concimazione' },
      terreni: [{ id: 't1', nome: 'Vigna Nord Sangiovese', superficie: 1.63, coltura: 'Sangiovese' }],
      persone: [{ id: 'titolare-1', nome: 'Anna', cognome: 'Bianchi' }],
      patentiniPerUtente: { 'titolare-1': 'PAT-9988' },
      attivita: [{
        id: 'att-sabato',
        data: '2027-01-02',
        tipoLavoro: 'Trattamento',
        terrenoId: 't1',
        terrenoNome: 'Vigna Nord Sangiovese',
        coltura: 'Sangiovese',
        orarioInizio: '10:30',
        orarioFine: '12:00',
        operatoreId: 'titolare-1',
        operatore: 'Anna Bianchi',
        creatoDa: 'titolare-1',
        miscelaPrevista: {
          prodotti: [{ prodotto: 'Poltiglia bordolese', dosePerEttaro: 4, unita: 'kg/ha', quantita: 6.52 }]
        }
      }]
    });
    expect(righe).toHaveLength(1);
    expect(righe[0].operatore).toMatch(/Anna Bianchi/);
    expect(righe[0].fase3.oraTrattamento).toBe('10:30');
    expect(righe[0].fase3.numeroPatentino || righe[0].fase3.patentinoOperatore).toBe('PAT-9988');

    const exportUe = righeExportRegistroUe(righe);
    expect(exportUe[0].ora).toBe('10:30');
    expect(exportUe[0].operatore).toMatch(/Anna Bianchi/);
    expect(exportUe[0].patentino).toBe('PAT-9988');
    expect(COLONNE_EXPORT_REGISTRO_UE.some((c) => c.id === 'ora')).toBe(true);
  });

  it('attività già salvata senza operatore: usa chi l’ha registrata, senza riscrivere', () => {
    const attivita = {
      id: 'att-vecchia',
      data: '2027-01-02',
      tipoLavoro: 'Trattamento',
      terrenoId: 't1',
      orarioInizio: '10:30',
      creatoDa: 'titolare-1',
      miscelaPrevista: { prodotti: [{ prodotto: 'Rame', dosePerEttaro: 4, unita: 'kg/ha' }] }
    };
    const copia = JSON.parse(JSON.stringify(attivita));
    const righe = aggregaRegistroUnico({
      categoriaPerNomeTipo: { trattamento: 'trattamenti' },
      terreni: [{ id: 't1', nome: 'Nord' }],
      persone: [{ id: 'titolare-1', nome: 'Anna', cognome: 'Bianchi' }],
      patentiniPerUtente: { 'titolare-1': 'PAT-9988' },
      attivita: [attivita]
    });
    expect(righe[0].operatore).toMatch(/Anna Bianchi/);
    expect(attivita).toEqual(copia);
  });

  it('Diario: campo operatore su trattamento e concimazione; salva chi registra', () => {
    expect(attivitaDiarioRichiedeOperatore('Trattamento')).toBe(true);
    expect(attivitaDiarioRichiedeOperatore('Concimazione')).toBe(true);
    expect(attivitaDiarioRichiedeOperatore('Potatura')).toBe(false);
    const campi = campiOperatoreDiarioPerSalvataggio({
      tipoLavoro: 'Trattamento',
      operatoreId: 'titolare-1',
      operatoreNome: 'Anna Bianchi',
      utenteCorrenteId: 'titolare-1'
    });
    expect(campi.operatoreId).toBe('titolare-1');
    expect(campi.creatoDa).toBe('titolare-1');
  });
});

describe('link registro verso moduli spenti', () => {
  const rigaOrticole = {
    id: 'orticole:to1',
    fonte: 'orticole',
    recordId: 'to1',
    haRecord: true,
    data: '2027-01-02'
  };

  it('Modifica su trattamento Orticole con Orticole spento: messaggio chiaro, niente pagina', () => {
    expect(hrefCompilaRiga(rigaOrticole, ['trattamenti'])).toBe('');
    const html = htmlAzioneCompila(rigaOrticole, ['trattamenti']);
    expect(html).toMatch(/Orticole/);
    expect(html).toMatch(/non è attivo/i);
    expect(html).not.toMatch(/trattamenti-standalone\.html/);
  });

  it('con Orticole attivo il link di modifica resta', () => {
    expect(hrefCompilaRiga(rigaOrticole, ['trattamenti', 'orticole'])).toContain('modificaTrattamento=to1');
  });
});

describe('punti bassi', () => {
  it('salvataggio con Magazzino spento: nessun avviso di scarico', () => {
    expect(scaricoMagazzinoDaAvvisare({ skipped: true, motivo: 'modulo-magazzino-spento' })).toBe(false);
  });

  it('Home senza Meteo: nessun riquadro; Free tiene l’invito', () => {
    expect(deveMostrareRiquadroMeteoHome({ planId: 'base', hasMeteoModule: false })).toBe(false);
    expect(deveMostrareRiquadroMeteoHome({ planId: 'base', hasMeteoModule: true })).toBe(true);
    expect(deveMostrareRiquadroMeteoHome({ planId: 'free', hasMeteoModule: false })).toBe(true);
  });

  it('Abbonamento Base + Trattamenti: dettaglio con Base e Trattamenti', () => {
    const det = dettaglioPrezziAbbonamento({
      planId: 'base',
      planPrice: 5,
      moduliSingoli: [{ id: 'trattamenti', nome: 'Trattamenti', prezzo: 4 }],
      totale: 9
    });
    expect(det.testo).toMatch(/Piano Base/);
    expect(det.testo).toMatch(/€5/);
    expect(det.testo).toMatch(/Trattamenti/);
    expect(det.testo).toMatch(/€4/);
    expect(det.testo).toMatch(/€9/);
  });
});

describe('guida e parlato', () => {
  it('Tony Guida riceve la regola sui moduli attivi', () => {
    const src = read('functions/index.js');
    expect(src).toMatch(/TONY_MODULI_ATTIVI_RULE/);
    const guidaBlock = src.slice(src.indexOf('SYSTEM_INSTRUCTION_BASE'), src.indexOf('SYSTEM_INSTRUCTION_ADVANCED'));
    expect(guidaBlock + src).toMatch(/TONY_GUIDA_MODULI_ATTIVI_RULE|MODULI ATTIVI/);
    expect(TONY_MODULI_ATTIVI_RULE).toMatch(/moduli_attivi/);
  });

  it('la guida non manda a moduli spenti come se fossero aperti', () => {
    expect(GUIDA_APP_PER_TONY).toMatch(/moduli attivi|modulo non è attivo|solo i moduli/i);
  });

  it('niente graffetta né ventiquattrore nel testo per l’agricoltore', () => {
    expect(GUIDA_APP_PER_TONY).not.toMatch(/graffetta/i);
    expect(GUIDA_APP_PER_TONY).toMatch(/menu dei moduli/i);
    expect(GUIDA_APP_PER_TONY).toMatch(/pulsante in alto a sinistra/i);
    const indexSrc = read('functions/index.js');
    expect(indexSrc).toMatch(/il giorno dopo, il 29 dicembre|date in modo normale/i);
  });
});

describe('resta uguale', () => {
  it('Diario attività nel Base e registro trattamenti restano nel codice', () => {
    expect(read('core/attivita-standalone.html')).toMatch(/attivita-form/);
    expect(read('modules/trattamenti/js/hub-trattamenti-page.js')).toMatch(/hrefCompilaRiga/);
  });

  it('date a cavallo d’anno e «il 31» restano nei test esistenti', () => {
    expect(read('tests/tony-anno-date.test.js')).toMatch(/dal 28 dicembre al 3 gennaio/);
    expect(read('tests/giro2-tony-giorno-senza-mese.test.js')).toMatch(/il 31/);
  });

  it('sabato e domenica restano giorni di lavoro nel riepilogo', () => {
    expect(read('functions/tony-riepilogo-lavori-ore-giorno.js')).toMatch(/Sabato e domenica restano giorni di lavoro/);
  });

  it('Tony Guida non crea né modifica dati', () => {
    const guida = read('functions/index.js');
    const block = guida.slice(guida.indexOf('SYSTEM_INSTRUCTION_BASE'), guida.indexOf('SYSTEM_INSTRUCTION_ADVANCED'));
    expect(block).toMatch(/NON puoi eseguire azioni operative/);
    expect(block).toMatch(/NON emettere MAI comandi JSON/);
  });
});

describe('client: creazione locale non salta il gate', () => {
  it('main.js controlla Tony Avanzato e Manodopera prima di andare a Gestione lavori', () => {
    const src = read('core/js/tony/main.js');
    expect(src).toMatch(/decidiNavigazioneTonyLocale/);
    expect(src).toMatch(/tony_pending_lavoro_local_intent/);
  });

  it('prodotti e movimenti locali usano lo stesso controllo', () => {
    expect(read('core/js/tony-prodotto-create-local.js')).toMatch(/decidiNavigazioneTonyLocale/);
    expect(read('core/js/tony-movimento-create-local.js')).toMatch(/decidiNavigazioneTonyLocale/);
  });
});

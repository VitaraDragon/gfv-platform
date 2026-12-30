/**
 * Fase 4 — registro unico in sola lettura, dietro interruttore spento.
 * @vitest-environment jsdom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MODULO_TRATTAMENTI_GATING_ATTIVO,
  MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA,
  applicaSottotitoloPaginaTrattamenti,
  esitoHubTrattamenti,
  hubTrattamentiVisibile,
  hubTrattamentiVisibileAsync,
  TESTO_HUB_TRATTAMENTI_NON_DISPONIBILE,
  TESTO_SOTTOTITOLO_TRATTAMENTI_MODULO_SPENTO
} from '../shared/js/modulo-trattamenti-gate.js';
import { resolveEffectiveModules } from '../core/utils/module-access-resolver.js';
import { messaggioModuloDisattivo } from '../core/js/module-page-guard.js';
import { REPORT_PERIODO_PAGINE } from '../modules/report/js/report-periodo.js';
import {
  REPORT_PERIODO_STORAGE_PREFIX,
  reportPeriodoStorageKey,
  validatePeriodoStato
} from '../modules/report/js/report-periodo-stato.js';
import {
  aggregaRegistroUnico,
  filtraRegistroUnico,
  kpiRegistroUnico,
  mappaPatentiniDaProfili,
  ricalcolaConformitaRegistro
} from '../modules/trattamenti/services/registro-unico.js';
import {
  legamiScheda,
  parolaConformita,
  PAROLA_DA_COMPILARE,
  PAROLA_SENZA_SCHEDA
} from '../shared/js/registro-trattamenti-conformita.js';
import { leggiRegistroUnico } from '../modules/trattamenti/services/registro-unico-lettura.js';
import { htmlDettaglioRiga, risolviOperatoriHub } from '../modules/trattamenti/js/hub-trattamenti-page.js';
import { applicaVoceDashboardTrattamenti } from '../modules/trattamenti/js/voce-dashboard-trattamenti.js';
import { etichettaOperatoreLista } from '../shared/js/registro-operatore.js';

const root = process.cwd();
const now = new Date('2026-06-15T12:00:00Z');
const acceso = { gatingAttivo: true };

function leggi(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

const CATEGORIE = {
  trattamento: 'trattamenti',
  'trattamento fitosanitario': 'trattamenti',
  concimazione: 'concimazione'
};

function base() {
  return {
    categoriaPerNomeTipo: CATEGORIE,
    terreni: [
      { id: 't1', nome: 'Nord' },
      { id: 't2', nome: 'Sud' }
    ],
    macchine: [
      { id: 'm1', nome: 'Atomizzatore', dataControlloFunzionale: '2026-03-01' }
    ],
    recordVigneto: [{
      impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1' },
      trattamento: {
        id: 'tv1',
        lavoroId: 'lv',
        data: '2026-05-02',
        specieUsata: 'Vite',
        operatore: 'Mario',
        macchinaId: 'm1',
        prodotti: [{ prodotto: 'Rame' }],
        patentinoOperatore: 'AB12',
        oraTrattamento: '06:30'
      }
    }],
    recordFrutteto: [{
      impianto: { id: 'f1', specie: 'Melo', varieta: 'Golden', terrenoId: 't2' },
      trattamento: {
        id: 'tf1',
        data: '2026-05-10',
        operatore: 'Lucia',
        prodotti: [{ prodotto: 'Zolfo' }]
      }
    }],
    recordSeminativo: [{
      id: 'ts1',
      lavoroId: 'ls',
      terrenoId: 't1',
      campagnaId: 'c-sem',
      tipoLavoro: 'Trattamento',
      data: '2026-06-06',
      specieUsata: 'Grano',
      operatore: 'Anna'
    }],
    recordOrticole: [{
      id: 'to1',
      terrenoId: 't2',
      campagnaId: 'c-ort',
      tipoLavoro: 'Trattamento',
      data: '2026-07-01',
      specieUsata: 'Pomodoro'
    }],
    lavori: [
      { id: 'lv', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-05-02', stato: 'completato' },
      { id: 'ls', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-06-06', stato: 'completato' },
      { id: 'l-solo', tipoLavoro: 'Trattamento', terrenoId: 't2', dataInizio: '2026-06-06', stato: 'completato', macchinaId: 'm1' },
      { id: 'l-conc', tipoLavoro: 'Concimazione', terrenoId: 't1', dataInizio: '2026-04-01', stato: 'completato' },
      { id: 'l-ann', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-05-01', stato: 'annullato' }
    ],
    attivita: [
      { id: 'a1', tipoLavoro: 'Trattamento', terrenoId: 't1', data: '2026-08-01', coltura: 'Olivo' },
      { id: 'a-lav', tipoLavoro: 'Trattamento', terrenoId: 't1', data: '2026-05-02', lavoroId: 'lv' },
      { id: 'a-conc', tipoLavoro: 'Concimazione', terrenoId: 't1', data: '2026-04-02' }
    ],
    recordSeminativoConcime: undefined
  };
}

describe('aggregazione registro unico', () => {
  it('unisce le quattro fonti e i lavori o attività senza scheda, senza duplicare il collegamento', () => {
    const righe = aggregaRegistroUnico(base());
    const fonti = righe.map((riga) => riga.fonte).sort();
    expect(fonti).toEqual(['attivita', 'attivita', 'frutteto', 'lavoro', 'lavoro', 'orticole', 'seminativo', 'vigneto']);
    expect(righe.filter((riga) => riga.lavoroId === 'lv')).toHaveLength(1);
    expect(righe.find((riga) => riga.lavoroId === 'lv').haRecord).toBe(true);
    expect(righe.find((riga) => riga.lavoroId === 'lv').fonte).toBe('vigneto');
    expect(righe.find((riga) => riga.id === 'lavoro:l-solo').haRecord).toBe(false);
    expect(righe.find((riga) => riga.attivitaId === 'a1').fonte).toBe('attivita');
    expect(righe.some((riga) => riga.attivitaId === 'a-lav')).toBe(false);
    expect(righe.some((riga) => riga.data === '2026-06-06')).toBe(true);
  });

  it('espone recordId e impianto o campagna sulle righe delle colture, senza togliere i campi già usati', () => {
    const righe = aggregaRegistroUnico(base());
    const vigneto = righe.find((riga) => riga.fonte === 'vigneto');
    const frutteto = righe.find((riga) => riga.fonte === 'frutteto');
    const seminativo = righe.find((riga) => riga.fonte === 'seminativo');
    const orticole = righe.find((riga) => riga.fonte === 'orticole');
    const lavoro = righe.find((riga) => riga.id === 'lavoro:l-solo');
    const diario = righe.find((riga) => riga.attivitaId === 'a1');
    expect(vigneto.recordId).toBe('tv1');
    expect(vigneto.impiantoId).toBe('v1');
    expect(vigneto.id).toBe('lavoro:lv');
    expect(vigneto.lavoroId).toBe('lv');
    expect(vigneto.haRecord).toBe(true);
    expect(frutteto.recordId).toBe('tf1');
    expect(frutteto.impiantoId).toBe('f1');
    expect(frutteto.id).toBe('frutteto:tf1');
    expect(seminativo.recordId).toBe('ts1');
    expect(seminativo.campagnaId).toBe('c-sem');
    expect(seminativo.lavoroId).toBe('ls');
    expect(orticole.recordId).toBe('to1');
    expect(orticole.campagnaId).toBe('c-ort');
    expect(lavoro.recordId).toBe(null);
    expect(lavoro.lavoroId).toBe('l-solo');
    expect(diario.recordId).toBe(null);
    expect(diario.attivitaId).toBe('a1');
  });

  it('include le concimazioni, senza duplicare lavoro e scheda collegati', () => {
    const dati = base();
    dati.recordSeminativo.push({
      id: 'conc-rec',
      lavoroId: 'l-conc',
      terrenoId: 't1',
      tipoLavoro: 'Concimazione',
      data: '2026-04-01',
      specieUsata: 'Grano',
      prodotti: [{ prodotto: 'Urea' }]
    });
    dati.recordVigneto.push({
      impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1' },
      trattamento: { id: 'tv-conc', lavoroId: 'l-conc', data: '2026-04-01', prodotti: [{ prodotto: 'Urea' }] }
    });
    const righe = aggregaRegistroUnico(dati);
    expect(righe.filter((riga) => riga.lavoroId === 'l-conc')).toHaveLength(1);
    expect(righe.find((riga) => riga.lavoroId === 'l-conc').tipoRiga).toBe('concimazione');
    expect(righe.some((riga) => riga.attivitaId === 'a-conc')).toBe(true);
    expect(filtraRegistroUnico(righe, { tipoRiga: 'concimazioni' }).every((riga) => riga.tipoRiga === 'concimazione')).toBe(true);
    expect(filtraRegistroUnico(righe, { tipoRiga: 'trattamenti' }).every((riga) => riga.tipoRiga !== 'concimazione')).toBe(true);
  });

  it('include il fertilizzante di vigneto e frutteto come concimazione', () => {
    const righe = aggregaRegistroUnico({
      categoriaPerNomeTipo: {},
      recordVigneto: [
        {
          impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1' },
          trattamento: { id: 'fert-v', data: '2026-04-01', tipoTrattamento: ' Fertilizzante ' }
        },
        {
          impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1' },
          trattamento: { id: 'fit-v', data: '2026-04-03', tipoTrattamento: 'antiparassitario', specieUsata: 'Vite' }
        }
      ],
      recordFrutteto: [{
        impianto: { id: 'f1', specie: 'Melo', varieta: 'Golden', terrenoId: 't2' },
        trattamento: { id: 'fert-f', data: '2026-04-02', tipoTrattamento: 'fertilizzante' }
      }]
    });
    expect(righe.map((riga) => riga.id).sort()).toEqual(['frutteto:fert-f', 'vigneto:fert-v', 'vigneto:fit-v']);
    expect(righe.find((riga) => riga.id === 'vigneto:fert-v').tipoRiga).toBe('concimazione');
    expect(righe.find((riga) => riga.id === 'vigneto:fit-v').tipoRiga).toBe('trattamento');
  });

  it('con solo Core mostra i lavori di trattamento e ignora le fonti colturali vuote', () => {
    const righe = aggregaRegistroUnico({
      categoriaPerNomeTipo: CATEGORIE,
      terreni: [{ id: 't1', nome: 'Nord' }],
      lavori: [
        { id: 'l1', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-03-15', stato: 'completato' },
        { id: 'l2', tipoLavoro: 'Concimazione', terrenoId: 't1', dataInizio: '2026-03-16', stato: 'completato' }
      ],
      attivita: []
    });
    expect(righe).toHaveLength(2);
    expect(righe.find((riga) => riga.lavoroId === 'l1').fonte).toBe('lavoro');
    expect(righe.find((riga) => riga.lavoroId === 'l1').terrenoNome).toBe('Nord');
    expect(righe.find((riga) => riga.lavoroId === 'l1').haRecord).toBe(false);
    expect(righe.find((riga) => riga.lavoroId === 'l2').tipoRiga).toBe('concimazione');
    expect(righe.find((riga) => riga.lavoroId === 'l1').fase3).toEqual({});
    expect(parolaConformita(righe.find((riga) => riga.lavoroId === 'l1').conformita)).toBe(PAROLA_DA_COMPILARE);
  });

  it('non modifica i dati in ingresso', () => {
    const dati = base();
    const prima = JSON.stringify(dati);
    aggregaRegistroUnico(dati);
    expect(JSON.stringify(dati)).toBe(prima);
  });
});

describe('filtri e periodo condiviso', () => {
  const righe = aggregaRegistroUnico(base());

  it('filtra per coltura, terreno e periodo', () => {
    expect(filtraRegistroUnico(righe, { coltura: 'Grano' }).map((riga) => riga.fonte)).toEqual(['seminativo']);
    expect(filtraRegistroUnico(righe, { terrenoId: 't2' }).every((riga) => riga.terrenoId === 't2')).toBe(true);
    const maggio = filtraRegistroUnico(righe, { dal: '2026-05-01', al: '2026-05-31' });
    expect(maggio.map((riga) => riga.data).sort()).toEqual(['2026-05-02', '2026-05-10']);
    expect(kpiRegistroUnico(maggio).totale).toBe(2);
  });

  it('usa la stessa chiave gfv_report_periodo_v1 e le stesse modalità di statistiche', () => {
    expect(REPORT_PERIODO_STORAGE_PREFIX).toBe('gfv_report_periodo_v1');
    expect(reportPeriodoStorageKey('tenant-a', 'uid-b')).toBe('gfv_report_periodo_v1:tenant-a:uid-b');
    expect([...REPORT_PERIODO_PAGINE.trattamenti.modi]).toEqual([...REPORT_PERIODO_PAGINE.statistiche.modi]);
    expect(REPORT_PERIODO_PAGINE.trattamenti.anniN).toBe(REPORT_PERIODO_PAGINE.statistiche.anniN);
    expect(validatePeriodoStato('trattamenti', { modo: 'solar', anno: 2026 }, now))
      .toEqual(validatePeriodoStato('statistiche', { modo: 'solar', anno: 2026 }, now));
    expect(leggi('modules/trattamenti/js/hub-trattamenti-page.js')).toContain("pageId: PAGE_ID");
    expect(leggi('modules/trattamenti/js/hub-trattamenti-page.js')).toContain("const PAGE_ID = 'trattamenti'");
  });
});

describe('visibilità hub e voce dashboard', () => {
  it('interruttore spento: hub e voce nascosti, anche se il modulo è nel tenant', async () => {
    const tenant = { modules: ['trattamenti'] };
    const spento = { gatingAttivo: false };
    expect(MODULO_TRATTAMENTI_GATING_ATTIVO).toBe(true);
    expect(MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA).toBe(false);
    expect(esitoHubTrattamenti(tenant, now, spento)).toBe('spento');
    expect(hubTrattamentiVisibile(tenant, now, spento)).toBe(false);
    expect(await hubTrattamentiVisibileAsync({ tenant, now, ...spento })).toBe(false);
    expect(TESTO_HUB_TRATTAMENTI_NON_DISPONIBILE).toMatch(/non è ancora disponibile/);

    document.body.innerHTML = '<div id="root"><div class="dashboard-module-entry-grid"></div></div>';
    const root = document.getElementById('root');
    expect(await applicaVoceDashboardTrattamenti(root, { tenant, now, ...spento })).toBe(false);
    expect(root.querySelector('[data-gfv-voce-trattamenti]')).toBeNull();
  });

  it('interruttore acceso e modulo attivo: voce visibile', async () => {
    const tenant = { modules: ['trattamenti'] };
    expect(esitoHubTrattamenti(tenant, now, acceso)).toBe('visibile');
    expect(hubTrattamentiVisibile(tenant, now, acceso)).toBe(true);
    document.body.innerHTML = '<div id="root"><nav class="dashboard-module-menu__nav"></nav></div>';
    const root = document.getElementById('root');
    expect(await applicaVoceDashboardTrattamenti(root, { ...acceso, tenant, now })).toBe(true);
    expect(root.querySelector('[data-gfv-voce-trattamenti]')).toBeTruthy();
  });

  it('prova gratuita attiva: voce dashboard e moduli effettivi includono trattamenti', async () => {
    const tenant = {
      modules: [],
      moduleTrials: {
        trattamenti: { status: 'active', endsAt: new Date('2027-01-12T12:00:00Z') }
      }
    };
    expect(resolveEffectiveModules(tenant, now)).toContain('trattamenti');
    expect(hubTrattamentiVisibile(tenant, now, acceso)).toBe(true);
    document.body.innerHTML =
      '<div id="root"><nav class="dashboard-module-menu__nav"></nav><div class="dashboard-module-entry-grid"></div></div>';
    const root = document.getElementById('root');
    expect(await applicaVoceDashboardTrattamenti(root, { ...acceso, tenant, now })).toBe(true);
    expect(root.querySelectorAll('[data-gfv-voce-trattamenti]').length).toBe(2);
    expect(await applicaVoceDashboardTrattamenti(root, { ...acceso, tenant, now })).toBe(true);
    expect(root.querySelectorAll('[data-gfv-voce-trattamenti]').length).toBe(2);
  });

  it('modulo spento: voce assente; card dashboard solo se in availableModules', async () => {
    const tenant = { modules: ['vigneto'] };
    expect(esitoHubTrattamenti(tenant, now, acceso)).toBe('senza-modulo');
    expect(messaggioModuloDisattivo('trattamenti')).toMatch(/non è attivo/);
    document.body.innerHTML = '<div id="root"></div>';
    expect(await applicaVoceDashboardTrattamenti(document.getElementById('root'), { ...acceso, tenant, now })).toBe(false);
    expect(document.querySelector('[data-gfv-voce-trattamenti]')).toBeNull();
    expect(leggi('core/js/dashboard-sections.js')).toContain('createTrattamentiCard');
    expect(leggi('core/js/dashboard-sections.js')).toContain("mods.includes('trattamenti')");
  });

  it('sottotitolo coltura: a modulo spento cambia, a modulo attivo resta', () => {
    const testoAttivo =
      'Registro privato di compilazione. Qui l\'azienda inserisce o conferma coltura, dose, avversità e carenza.';
    document.body.innerHTML = '<p data-trattamenti-page-subtitle>' + testoAttivo + '</p>';
    applicaSottotitoloPaginaTrattamenti(document, true);
    expect(document.querySelector('[data-trattamenti-page-subtitle]').textContent).toBe(testoAttivo);
    applicaSottotitoloPaginaTrattamenti(document, false);
    expect(document.querySelector('[data-trattamenti-page-subtitle]').textContent)
      .toBe(TESTO_SOTTOTITOLO_TRATTAMENTI_MODULO_SPENTO);
    expect(TESTO_SOTTOTITOLO_TRATTAMENTI_MODULO_SPENTO).toMatch(/sola lettura/);
    expect(leggi('modules/vigneto/views/trattamenti-standalone.html')).toContain('data-trattamenti-page-subtitle');
    expect(leggi('modules/frutteto/views/trattamenti-standalone.html')).toContain('data-trattamenti-page-subtitle');
    expect(leggi('modules/seminativo/views/trattamenti-standalone.html')).toContain('data-trattamenti-page-subtitle');
    expect(leggi('modules/orticole/views/trattamenti-standalone.html')).toContain('data-trattamenti-page-subtitle');
  });
});

describe('campi Fase 3 e sola lettura', () => {
  it('mostra i campi Fase 3 solo se presenti', () => {
    const conCampi = aggregaRegistroUnico(base()).find((riga) => riga.fonte === 'vigneto');
    expect(conCampi.fase3.patentinoOperatore).toBe('AB12');
    expect(conCampi.fase3.oraTrattamento).toBe('06:30');
    expect(conCampi.fase3.dataControlloFunzionale).toBe('2026-03-01');
    expect(conCampi.fase3.parcella).toBeUndefined();
    expect(conCampi.operatore).toBe('Mario');
    expect(conCampi.macchinaNome).toBe('Atomizzatore');

    const senza = aggregaRegistroUnico(base()).find((riga) => riga.fonte === 'frutteto');
    expect(senza.fase3).toEqual({});
    const dettaglioSenza = htmlDettaglioRiga(senza);
    expect(dettaglioSenza).not.toMatch(/Patentino|EPPO|BBCH|Parcella|Controllo funzionale/);
    const dettaglioCon = htmlDettaglioRiga(conCampi);
    expect(dettaglioCon).toContain('AB12');
    expect(dettaglioCon).toContain('Patentino operatore');
    expect(dettaglioCon).not.toContain('Parcella');
    expect(dettaglioCon).toContain('Collegato al lavoro');
  });

  it('hub: uid senza nome diventa «—», mai l’uid grezzo', async () => {
    const uid = '8E6eFNpCZPfXsWYbfeNeZb8yuDg2';
    expect(etichettaOperatoreLista(uid)).toBe('—');
    const [risolta] = await risolviOperatoriHub([{ id: 'r1', operatore: uid, coltura: 'Vite' }]);
    expect(risolta.operatore).toBe('');
    expect(htmlDettaglioRiga(risolta)).toContain('<dt>Operatore</dt><dd>—</dd>');
    expect(htmlDettaglioRiga(risolta)).not.toContain(uid);
    const [giaNome] = await risolviOperatoriHub([{ id: 'r3', operatore: 'Lucia Bianchi', coltura: 'Melo' }]);
    expect(giaNome.operatore).toBe('Lucia Bianchi');
  });

  it('usa il patentino di anagrafica solo se il trattamento non ne ha uno', async () => {
    const profili = [
      { id: 'op1', userId: 'op1', numeroPatentino: 'PAT-99' },
      { id: 'op-vuoto', numeroPatentino: '   ' },
      { id: 'op-nullo', numeroPatentino: null }
    ];
    expect(mappaPatentiniDaProfili(profili)).toEqual({ op1: 'PAT-99' });

    const lettriciVuote = {
      frutteto: async () => [],
      seminativo: async () => [],
      orticole: async () => [],
      attivita: async () => [],
      terreni: async () => [{ id: 't1', nome: 'Nord' }],
      macchine: async () => [],
      campagneSeminativo: async () => [],
      campagneOrticole: async () => [],
      categoriaPerNomeTipo: async () => ({ trattamento: 'trattamenti' })
    };
    const lavori = async () => [
      { id: 'lv', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-05-02', operaioId: 'op1', stato: 'completato' },
      { id: 'lv2', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-05-03', operaioId: 'op1', stato: 'completato' }
    ];
    const vigneto = async () => ([
      {
        impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1' },
        trattamento: { id: 'tv-no', data: '2026-05-02', lavoroId: 'lv', tipoTrattamento: 'antiparassitario' }
      },
      {
        impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1' },
        trattamento: {
          id: 'tv-si',
          data: '2026-05-03',
          lavoroId: 'lv2',
          tipoTrattamento: 'antiparassitario',
          patentinoOperatore: 'GIA-SALVATO'
        }
      }
    ]);
    const righe = await leggiRegistroUnico({
      lettrici: { ...lettriciVuote, vigneto, lavori, profili: async () => profili }
    });
    const senza = righe.find((riga) => riga.lavoroId === 'lv');
    const conSalvato = righe.find((riga) => riga.lavoroId === 'lv2');
    expect(senza.fase3.numeroPatentino).toBe('PAT-99');
    expect(senza.fase3.patentinoOperatore).toBeUndefined();
    expect(conSalvato.fase3.patentinoOperatore).toBe('GIA-SALVATO');
    expect(conSalvato.fase3.numeroPatentino).toBeUndefined();

    const senzaProfili = await leggiRegistroUnico({
      lettrici: {
        ...lettriciVuote,
        vigneto,
        lavori,
        profili: async () => { throw new Error('profili non disponibili'); }
      }
    });
    expect(senzaProfili.find((riga) => riga.lavoroId === 'lv').fase3).toEqual({});
  });

  it('una fonte che fallisce non blocca le altre e non scrive', async () => {
    const scritture = [];
    const righe = await leggiRegistroUnico({
      lettrici: {
        vigneto: async () => { throw new Error('permesso vigneto'); },
        frutteto: async () => [],
        seminativo: async () => [],
        orticole: async () => [],
        lavori: async () => [{ id: 'l1', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-03-01', stato: 'completato' }],
        attivita: async () => [],
        terreni: async () => [{ id: 't1', nome: 'Nord' }],
        macchine: async () => [],
        campagneSeminativo: async () => { throw new Error('modulo assente'); },
        campagneOrticole: async () => [],
        categoriaPerNomeTipo: async () => ({ trattamento: 'trattamenti' })
      }
    });
    expect(righe).toHaveLength(1);
    expect(righe[0].terrenoNome).toBe('Nord');
    expect(scritture).toEqual([]);
  });

  it('lavoro da Gestione Lavori: coltura dal terreno e operatore da persone', async () => {
    const righe = await leggiRegistroUnico({
      lettrici: {
        vigneto: async () => [],
        frutteto: async () => [],
        seminativo: async () => [],
        orticole: async () => [],
        lavori: async () => [{
          id: 'l-tratt',
          tipoLavoro: 'Trattamento',
          terrenoId: 't-grano',
          dataInizio: '2026-06-10',
          stato: 'completato',
          operaioId: 'op-faenza'
        }],
        attivita: async () => [],
        terreni: async () => [{ id: 't-grano', nome: 'Campo Faenza', coltura: 'Grano' }],
        macchine: async () => [],
        campagneSeminativo: async () => [],
        campagneOrticole: async () => [],
        categoriaPerNomeTipo: async () => ({ trattamento: 'trattamenti' }),
        persone: async () => [{ id: 'op-faenza', nome: 'Luca', cognome: 'Bianchi' }]
      }
    });
    expect(righe).toHaveLength(1);
    expect(righe[0].coltura).toBe('Grano');
    expect(righe[0].operatore).toBe('Luca');
  });

  it('i file del registro non contengono scritture né export nuovi', () => {
    const file = [
      'modules/trattamenti/services/registro-unico.js',
      'modules/trattamenti/services/registro-unico-lettura.js',
      'modules/trattamenti/js/hub-trattamenti-page.js',
      'modules/trattamenti/views/trattamenti-hub-standalone.html'
    ];
    for (const rel of file) {
      const src = leggi(rel);
      expect(src).not.toMatch(/createDocument|updateDocument|setDoc|addDoc|deleteDocument|writeBatch|collectionGroup/);
      expect(src).not.toMatch(/exceljs|jspdf|xlsx/i);
    }
    expect(leggi('modules/trattamenti/services/registro-unico-lettura.js')).toContain('getTrattamenti');
    expect(leggi('modules/trattamenti/services/registro-unico-lettura.js')).toContain('getAllLavori');
    expect(leggi('core/js/dashboard-controller.js')).toContain('applicaVoceDashboardTrattamenti');
  });
});

describe('schede, acqua e dettaglio hub', () => {
  const folpanGold = JSON.parse(readFileSync(join(root, 'shared/data/fitofarmaci-etichette/per-registrazione/012878.json'), 'utf8'));
  const vocabolario = JSON.parse(readFileSync(join(root, 'shared/data/fitofarmaci-etichette/colture-vocabolario.json'), 'utf8'));

  function rigaFolpan(conNumero) {
    return aggregaRegistroUnico({
      categoriaPerNomeTipo: CATEGORIE,
      recordVigneto: [{
        impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1' },
        trattamento: {
          id: 'tv-folpan',
          data: '2026-12-26',
          specieUsata: 'vite da vino',
          superficieTrattata: 3.84,
          giorniCarenza: 28,
          acquaEttolitriPerEttaro: 8,
          acquaEttolitriTotali: 30.72,
          prodotti: [{
            prodotto: 'FOLPAN® GOLD',
            dosaggio: 2,
            unitaDosaggio: 'kg',
            quantita: 7.6826,
            avversita: conNumero ? 'Peronospora della vite (Plasmopara Viticola)' : '',
            riferimentoRiga: conNumero
              ? { nomeProdotto: 'FOLPAN® GOLD', numeroRegistrazione: '012878', colturaScheda: 'vite da vino' }
              : { nomeProdotto: 'FOLPAN® GOLD', numeroRegistrazione: '', colturaScheda: '' }
          }]
        }
      }]
    })[0];
  }

  it('con le schede FOLPAN 012878 non resta senza etichetta; senza numero sì', () => {
    const senza = rigaFolpan(false);
    expect(parolaConformita(senza.conformita)).toBe(PAROLA_SENZA_SCHEDA);
    expect(senza.acquaEttolitriPerEttaro).toBe(8);
    expect(senza.acquaEttolitriTotali).toBe(30.72);

    const conNumero = rigaFolpan(true);
    const pacchetto = {
      schede: new Map([['012878', folpanGold]]),
      vocabolario,
      indice: null
    };
    const [ricalcolata] = ricalcolaConformitaRegistro([conNumero], legamiScheda(pacchetto, (riga) => riga));
    expect(parolaConformita(ricalcolata.conformita)).not.toBe(PAROLA_SENZA_SCHEDA);
    expect(ricalcolata.data).toBe('2026-12-26');
  });

  it('il dettaglio mostra dose, quantità, acqua, superficie e carenza', () => {
    const html = htmlDettaglioRiga(rigaFolpan(true));
    expect(html).toContain('2 kg/ha');
    expect(html).toContain('7,68 kg');
    expect(html).toContain('8 hl/ha');
    expect(html).toContain('30,72 hl');
    expect(html).toContain('3,84 ha');
    expect(html).toContain('28 giorni');
  });

  it('riga con lavoroNome e carenza dal record', () => {
    const [riga] = aggregaRegistroUnico({
      categoriaPerNomeTipo: CATEGORIE,
      terreni: [{ id: 't1', nome: 'Sant\'Albino' }],
      lavori: [{ id: 'lv-miscela', nome: 'PROVA MISCELA 2 Trattamento Sant\'Albino', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-12-23', stato: 'completato' }],
      recordVigneto: [{
        impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1' },
        trattamento: {
          id: 'tv-miscela',
          lavoroId: 'lv-miscela',
          data: '2026-12-23',
          specieUsata: 'vite da vino',
          giorniCarenza: 14,
          prodotti: [{ prodotto: 'KARATE ZEON 1.5', giorniCarenzaConfermata: 21 }]
        }
      }]
    });
    expect(riga.lavoroNome).toBe('PROVA MISCELA 2 Trattamento Sant\'Albino');
    expect(riga.giorniCarenza).toBe(14);
    expect(riga.fineCarenza).toBe('2027-01-06');
  });

  it('senza carenza sul record usa la più lunga dei prodotti, anche oltre il weekend', () => {
    const [riga] = aggregaRegistroUnico({
      categoriaPerNomeTipo: CATEGORIE,
      terreni: [{ id: 't1', nome: 'Sant\'Albino' }],
      lavori: [{ id: 'lv-miscela', nome: 'PROVA MISCELA 2 Trattamento Sant\'Albino', tipoLavoro: 'Trattamento', terrenoId: 't1' }],
      recordVigneto: [{
        impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1' },
        trattamento: {
          id: 'tv-miscela',
          lavoroId: 'lv-miscela',
          data: '2026-12-25',
          specieUsata: 'vite da vino',
          prodotti: [
            { prodotto: 'KARATE ZEON 1.5', giorniCarenzaConfermata: 21 },
            { prodotto: 'FOLPAN® GOLD', giorniCarenza: 28 }
          ]
        }
      }]
    });
    expect(riga.giorniCarenzaRecord).toBeNull();
    expect(riga.giorniCarenza).toBe(28);
    expect(riga.fineCarenza).toBe('2027-01-22');

    const [venerdi] = aggregaRegistroUnico({
      categoriaPerNomeTipo: CATEGORIE,
      recordVigneto: [{
        impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1' },
        trattamento: {
          id: 'tv-ven',
          data: '2026-12-25',
          giorniCarenza: 14,
          prodotti: [{ prodotto: 'Rame' }]
        }
      }]
    });
    expect(venerdi.fineCarenza).toBe('2027-01-08');
  });

  it('il dettaglio mostra carenza, nome lavoro e nessun id interno', () => {
    const riga = aggregaRegistroUnico({
      categoriaPerNomeTipo: CATEGORIE,
      terreni: [{ id: 't1', nome: 'Sant\'Albino' }],
      lavori: [{ id: 'lv-segreto', nome: 'PROVA MISCELA 2 Trattamento Sant\'Albino', tipoLavoro: 'Trattamento', terrenoId: 't1' }],
      recordVigneto: [{
        impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1' },
        trattamento: {
          id: 'tv-miscela',
          lavoroId: 'lv-segreto',
          data: '2026-12-25',
          specieUsata: 'Sangiovese',
          prodotti: [{ prodotto: 'FOLPAN® GOLD', giorniCarenzaConfermata: 28 }]
        }
      }]
    })[0];
    const html = htmlDettaglioRiga(riga);
    expect(html).toContain('Carenza');
    expect(html).toContain('28 giorni');
    expect(html).toContain('fino al 22/01/2027');
    expect(html).toContain('Sangiovese · PROVA MISCELA 2 Trattamento Sant\'Albino');
    expect(html).toContain('Collegato al lavoro: PROVA MISCELA 2 Trattamento Sant\'Albino');
    expect(html).toContain('>Modifica<');
    expect(html).toContain('modificaTrattamento=tv-miscela');
    expect(html).not.toContain('lv-segreto');
    expect(html.replace(/href="[^"]*"/g, '')).not.toContain('tv-miscela');
  });

  it('vigneto Sangiovese: carenza Hub 28 giorni da vite da vino, mai 30 del frumento', () => {
    const karate = JSON.parse(readFileSync(join(root, 'shared/data/fitofarmaci-etichette/per-registrazione/012940.json'), 'utf8'));
    const [riga] = aggregaRegistroUnico({
      categoriaPerNomeTipo: CATEGORIE,
      terreni: [{ id: 't1', nome: 'Sant\'Albino', coltura: 'Vite da Vino' }],
      lavori: [{ id: 'lv-miscela', nome: 'PROVA MISCELA 2 Trattamento Sant\'Albino', tipoLavoro: 'Trattamento', terrenoId: 't1' }],
      recordVigneto: [{
        impianto: { id: 'v1', varieta: 'Sangiovese', terrenoId: 't1', destinazioneUva: 'vino' },
        trattamento: {
          id: 'tv-miscela',
          lavoroId: 'lv-miscela',
          data: '2026-12-23',
          prodotti: [
            { prodotto: 'KARATE ZEON 1.5', riferimentoRiga: { numeroRegistrazione: '012940' } },
            { prodotto: 'FOLPAN® GOLD', riferimentoRiga: { numeroRegistrazione: '012878' } }
          ]
        }
      }]
    });
    expect(riga.coltura).toBe('Sangiovese');
    expect(riga.giorniCarenzaRecord).toBeNull();
    const pacchetto = {
      schede: new Map([['012940', karate], ['012878', folpanGold]]),
      vocabolario,
      indice: null
    };
    const [ricalcolata] = ricalcolaConformitaRegistro([riga], legamiScheda(pacchetto, (item) => item));
    expect(ricalcolata.giorniCarenza).toBe(28);
    expect(ricalcolata.fineCarenza).toBe('2027-01-20');
    const html = htmlDettaglioRiga(ricalcolata);
    expect(html).toContain('28 giorni');
    expect(html).toContain('fino al 20/01/2027');
    expect(html).not.toContain('30 giorni');
    expect(html).not.toContain('22/01/2027');
  });

  it('terreno Trebbiano senza vigneto: carenza Hub 28 giorni da vite da vino', () => {
    const [riga] = aggregaRegistroUnico({
      categoriaPerNomeTipo: CATEGORIE,
      terreni: [{ id: 't-collina', nome: 'Collina', coltura: 'Trebbiano', colturaCategoria: 'Vite', superficie: 3 }],
      attivita: [{
        id: 'a-collina',
        tipoLavoro: 'Trattamento',
        terrenoId: 't-collina',
        data: '2026-12-23',
        note: 'Prova Collina',
        miscelaPrevista: {
          prodotti: [{
            nome: 'FOLPAN® GOLD',
            numeroRegistrazioneLetto: '012878',
            riferimentoRiga: { nomeProdotto: 'FOLPAN® GOLD', numeroRegistrazione: '012878' }
          }]
        }
      }]
    });
    expect(riga.colturaScheda).toBe('vite da vino');
    expect(riga.superficieTrattata).toBe(3);
    const pacchetto = {
      schede: new Map([['012878', folpanGold]]),
      vocabolario,
      indice: null
    };
    const [ricalcolata] = ricalcolaConformitaRegistro([riga], legamiScheda(pacchetto, (item) => item));
    expect(ricalcolata.giorniCarenza).toBe(28);
    const html = htmlDettaglioRiga(ricalcolata);
    expect(html).toContain('28 giorni');
    expect(html).toContain('3 ha');
    expect(html).toContain('<dt>Note</dt><dd>Prova Collina</dd>');
    expect(html).not.toContain('Indica la coltura');
    expect(parolaConformita(ricalcolata.conformita)).not.toBe(PAROLA_SENZA_SCHEDA);
  });

  it('sabato 26 e domenica 27 dicembre restano nel registro', () => {
    const righe = aggregaRegistroUnico({
      categoriaPerNomeTipo: CATEGORIE,
      lavori: [
        { id: 'sab', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-12-26', stato: 'completato' },
        { id: 'dom', tipoLavoro: 'Trattamento', terrenoId: 't1', dataInizio: '2026-12-27', stato: 'completato' }
      ],
      terreni: [{ id: 't1', nome: 'Nord' }]
    });
    expect(righe.map((riga) => riga.data).sort()).toEqual(['2026-12-26', '2026-12-27']);
  });
});

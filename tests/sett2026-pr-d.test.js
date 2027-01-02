/**
 * PR-D settimana dicembre 2026: «Registra assenza» senza sospendere un lavoro.
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const mocks = vi.hoisted(() => ({
  createDocument: vi.fn(),
  updateDocument: vi.fn(),
  getDocumentData: vi.fn(),
  getCollectionData: vi.fn(),
  getAllLavori: vi.fn(),
  updateLavoro: vi.fn()
}));

vi.mock('../core/services/firebase-service.js', () => ({
  createDocument: mocks.createDocument,
  updateDocument: mocks.updateDocument,
  getDocumentData: mocks.getDocumentData,
  getCollectionData: mocks.getCollectionData,
  serverTimestamp: () => ({ __ts: true }),
  getDocs: vi.fn(async () => ({ docs: [] })),
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  getDb: () => ({})
}));

vi.mock('../core/services/tenant-service.js', () => ({
  getCurrentTenantId: vi.fn(() => 'tenant-prova')
}));

vi.mock('../core/services/lavori-service.js', () => ({
  getAllLavori: mocks.getAllLavori,
  getLavoro: vi.fn(),
  updateLavoro: mocks.updateLavoro
}));

vi.mock('../core/js/standalone-alert.js', () => ({
  showStandaloneAlert: vi.fn()
}));

import {
  ASSENZA_TIPI,
  LAVORO_STAND_BY_CAUSA_ASSENZA,
  giornoInIntervalloAssenza,
  intervalliGiornoSiSovrappongono
} from '../core/config/manodopera-assenze-config.js';
import {
  creaAssenzaConfermata,
  findAssenzaConfermataSovrapposta,
  getOperaioIdsAssentiConfermatiPerGiorno,
  listAssenzeConfermatePerGiorno,
  segnalaAssenza
} from '../core/services/manodopera-assenze-service.js';
import {
  buildImpegniGiornoSnapshot,
  IMPEGNO_STATO_ASSENTE,
  IMPEGNO_STATO_LIBERO
} from '../core/services/manodopera-impegni-giorno-logic.js';
import {
  htmlBannerAssenzeImpegni,
  unisciAssenzeConfermateBannerImpegni
} from '../core/js/impegni-assenze-banner.js';
import { assenzaDaGestireNelBanner } from '../core/services/assenze-banner-logic.js';
import {
  closeRegistraAssenzaModal,
  initImpegniRegistraAssenzaUi,
  MSG_DATE_INVERTITE,
  normalizzaIntervalloAssenza,
  openRegistraAssenzaModal,
  puoRegistrareAssenzaTitolare,
  submitRegistraAssenzaModal
} from '../core/js/impegni-registra-assenza-ui.js';
import { LAVORO_STATI_STANDBY_AMMESSI } from '../core/config/manodopera-assenze-config.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const VENERDI = '2026-12-18';
const SABATO = '2026-12-19';
const DOMENICA = '2026-12-20';
const LUNEDI = '2026-12-21';
const GIOVEDI = '2026-12-17';
const MARTEDI = '2026-12-22';

const bannerOpts = {
  giornoKey: VENERDI,
  nomeOperaio: (id) => (id === 'luca' ? 'Luca Ferri' : id),
  escapeHtml: (s) => String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
};

function read(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

function montaModale() {
  document.body.innerHTML = `
    <input type="date" id="impegni-giorno" value="${VENERDI}">
    <button type="button" id="impegni-registra-assenza-btn" hidden>Registra assenza</button>
    <div id="registra-assenza-modal" class="modal">
      <p id="registra-assenza-avviso" hidden></p>
      <select id="registra-assenza-operaio"></select>
      <select id="registra-assenza-tipo"></select>
      <input type="date" id="registra-assenza-inizio">
      <input type="date" id="registra-assenza-fine">
      <textarea id="registra-assenza-nota"></textarea>
      <button type="button" id="registra-assenza-submit-btn">Salva assenza</button>
    </div>
  `;
}

function assenzaConfermata(extra = {}) {
  return {
    id: extra.id || 'A-ferie',
    operaioId: extra.operaioId || 'luca',
    tipo: extra.tipo || 'ferie',
    stato: 'confermata',
    dataInizioGiorno: extra.dataInizioGiorno || VENERDI,
    dataFineGiorno: extra.dataFineGiorno || extra.dataInizioGiorno || VENERDI,
    lavoroId: extra.lavoroId === undefined ? null : extra.lavoroId,
    lavoroIds: extra.lavoroIds || [],
    nota: extra.nota || '',
    sostitutoOperaioId: extra.sostitutoOperaioId || null
  };
}

describe('PR-D registra assenza senza sospendere un lavoro', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createDocument.mockResolvedValue('A-nuova');
    mocks.getCollectionData.mockResolvedValue([]);
    mocks.getAllLavori.mockResolvedValue([]);
    montaModale();
    initImpegniRegistraAssenzaUi({
      getCurrentUserData: () => ({ id: 'mgr-1', uid: 'mgr-1' }),
      getOperaiList: () => [{ id: 'luca', nome: 'Luca', cognome: 'Ferri' }],
      refresh: vi.fn(async () => {}),
      showAlert: vi.fn()
    });
  });

  afterEach(() => {
    closeRegistraAssenzaModal();
  });

  test('titolare registra ferie di un giorno senza lavori: confermata, lavoroId vuoto, nessun lavoro toccato', async () => {
    openRegistraAssenzaModal();
    document.getElementById('registra-assenza-operaio').value = 'luca';
    document.getElementById('registra-assenza-tipo').value = 'ferie';
    document.getElementById('registra-assenza-inizio').value = VENERDI;
    document.getElementById('registra-assenza-fine').value = '';
    document.getElementById('registra-assenza-nota').value = 'Ferie in famiglia';

    const esito = await submitRegistraAssenzaModal();
    expect(esito.ok).toBe(true);
    expect(mocks.createDocument).toHaveBeenCalledTimes(1);
    const [coll, doc] = mocks.createDocument.mock.calls[0];
    expect(coll).toBe('assenzeOperai');
    expect(doc.operaioId).toBe('luca');
    expect(doc.tipo).toBe('ferie');
    expect(doc.stato).toBe('confermata');
    expect(doc.dataInizioGiorno).toBe(VENERDI);
    expect(doc.dataFineGiorno).toBe(VENERDI);
    expect(doc.lavoroId).toBeNull();
    expect(doc.confermatoDa).toBe('mgr-1');
    expect(doc.nota).toBe('Ferie in famiglia');
    expect(mocks.updateLavoro).not.toHaveBeenCalled();
    expect(mocks.updateDocument).not.toHaveBeenCalled();
  });

  test('malattia dal venerdì al lunedì: assente sabato e domenica, libero il giorno prima e il giorno dopo', async () => {
    openRegistraAssenzaModal();
    document.getElementById('registra-assenza-operaio').value = 'luca';
    document.getElementById('registra-assenza-tipo').value = 'malattia';
    document.getElementById('registra-assenza-inizio').value = VENERDI;
    document.getElementById('registra-assenza-fine').value = LUNEDI;

    const esito = await submitRegistraAssenzaModal();
    expect(esito.ok).toBe(true);
    const doc = mocks.createDocument.mock.calls[0][1];
    expect(doc.dataInizioGiorno).toBe(VENERDI);
    expect(doc.dataFineGiorno).toBe(LUNEDI);

    [VENERDI, SABATO, DOMENICA, LUNEDI].forEach((giorno) => {
      expect(giornoInIntervalloAssenza(giorno, doc.dataInizioGiorno, doc.dataFineGiorno)).toBe(true);
    });
    expect(giornoInIntervalloAssenza(GIOVEDI, doc.dataInizioGiorno, doc.dataFineGiorno)).toBe(false);
    expect(giornoInIntervalloAssenza(MARTEDI, doc.dataInizioGiorno, doc.dataFineGiorno)).toBe(false);

    const snapSabato = buildImpegniGiornoSnapshot({
      giornoKey: SABATO,
      operaiList: [{ id: 'luca', nome: 'Luca', cognome: 'Ferri' }],
      lavoriList: [],
      squadreList: [],
      assenzeConfermate: [{ operaioId: 'luca', tipo: 'malattia', tipoLabel: 'Malattia', lavoroId: null }]
    });
    expect(snapSabato.perOperaio[0].statoDisponibilita).toBe(IMPEGNO_STATO_ASSENTE);

    const snapMartedi = buildImpegniGiornoSnapshot({
      giornoKey: MARTEDI,
      operaiList: [{ id: 'luca', nome: 'Luca', cognome: 'Ferri' }],
      lavoriList: [],
      squadreList: [],
      assenzeConfermate: []
    });
    expect(snapMartedi.perOperaio[0].statoDisponibilita).toBe(IMPEGNO_STATO_LIBERO);
  });

  test('l\'assenza senza lavoro compare in Impegni, banner e toglie la persona dai sostituti', async () => {
    mocks.getCollectionData.mockImplementation(async (_col, opts) => {
      const stato = opts.where.find((w) => w[0] === 'stato')?.[2];
      if (stato === 'confermata') {
        return [assenzaConfermata({ tipo: 'ferie' })];
      }
      return [];
    });

    const delGiorno = await listAssenzeConfermatePerGiorno(VENERDI, 'tenant-prova');
    expect(delGiorno).toHaveLength(1);
    expect(delGiorno[0].lavoroId).toBeNull();

    const snap = buildImpegniGiornoSnapshot({
      giornoKey: VENERDI,
      operaiList: [{ id: 'luca', nome: 'Luca', cognome: 'Ferri' }, { id: 'anna', nome: 'Anna', cognome: 'Bianchi' }],
      lavoriList: [],
      squadreList: [],
      assenzeConfermate: delGiorno
    });
    expect(snap.perOperaio.find((r) => r.operaioId === 'luca').statoDisponibilita).toBe(IMPEGNO_STATO_ASSENTE);
    expect(snap.kpi.assenti).toBe(1);

    const banner = unisciAssenzeConfermateBannerImpegni(
      { rows: [], standbyVerificato: true },
      delGiorno
    );
    const html = htmlBannerAssenzeImpegni(banner, bannerOpts);
    expect(html).toContain('Luca Ferri');
    expect(html).toContain('Ferie');
    expect(html).not.toContain('Scegli sostituto');

    const assenti = await getOperaioIdsAssentiConfermatiPerGiorno(VENERDI, 'tenant-prova');
    expect(assenti.has('luca')).toBe(true);
    expect(assenti.has('anna')).toBe(false);
  });

  test('data iniziale della finestra: il giorno visto in Impegni', () => {
    document.getElementById('impegni-giorno').value = LUNEDI;
    openRegistraAssenzaModal();
    expect(document.getElementById('registra-assenza-inizio').value).toBe(LUNEDI);
    expect(document.getElementById('registra-assenza-fine').value).toBe('');
    const tipi = Array.from(document.getElementById('registra-assenza-tipo').options).map((o) => o.value);
    expect(tipi).toEqual(ASSENZA_TIPI.map((t) => t.id));
  });

  test('data finale precedente alla iniziale: messaggio semplice e nessun salvataggio', async () => {
    openRegistraAssenzaModal();
    document.getElementById('registra-assenza-operaio').value = 'luca';
    document.getElementById('registra-assenza-inizio').value = LUNEDI;
    document.getElementById('registra-assenza-fine').value = VENERDI;
    const esito = await submitRegistraAssenzaModal();
    expect(esito.ok).toBe(false);
    expect(esito.messaggio).toBe(MSG_DATE_INVERTITE);
    expect(mocks.createDocument).not.toHaveBeenCalled();
    expect(normalizzaIntervalloAssenza({ giornoInizio: LUNEDI, giornoFine: VENERDI }).ok).toBe(false);
  });

  test('assenza già registrata sugli stessi giorni: avvisa e non crea un doppione', async () => {
    mocks.getCollectionData.mockResolvedValue([
      assenzaConfermata({ dataInizioGiorno: VENERDI, dataFineGiorno: LUNEDI, tipo: 'malattia' })
    ]);
    openRegistraAssenzaModal();
    document.getElementById('registra-assenza-operaio').value = 'luca';
    document.getElementById('registra-assenza-inizio').value = SABATO;
    document.getElementById('registra-assenza-fine').value = DOMENICA;
    const esito = await submitRegistraAssenzaModal();
    expect(esito.ok).toBe(false);
    expect(esito.messaggio).toMatch(/già un'assenza/);
    expect(esito.messaggio).toContain('18/12/2026');
    expect(mocks.createDocument).not.toHaveBeenCalled();
  });

  test('doppio clic su Salva: una sola scrittura', async () => {
    let release;
    mocks.createDocument.mockImplementation(() => new Promise((resolve) => {
      release = () => resolve('A-nuova');
    }));
    openRegistraAssenzaModal();
    document.getElementById('registra-assenza-operaio').value = 'luca';
    document.getElementById('registra-assenza-inizio').value = VENERDI;
    const primo = submitRegistraAssenzaModal();
    await vi.waitFor(() => {
      expect(mocks.createDocument).toHaveBeenCalledTimes(1);
    });
    const secondo = await submitRegistraAssenzaModal();
    expect(secondo.ok).toBe(false);
    expect(secondo.messaggio).toMatch(/già in corso/);
    release();
    const esito = await primo;
    expect(esito.ok).toBe(true);
    expect(mocks.createDocument).toHaveBeenCalledTimes(1);
  });

  test('operai e caposquadra non vedono il pulsante; il titolare sì con Manodopera', () => {
    expect(puoRegistrareAssenzaTitolare({ ruoli: ['manager'], hasManodopera: true })).toBe(true);
    expect(puoRegistrareAssenzaTitolare({ ruoli: ['amministratore'], hasManodopera: true })).toBe(true);
    expect(puoRegistrareAssenzaTitolare({ ruoli: ['operaio'], hasManodopera: true })).toBe(false);
    expect(puoRegistrareAssenzaTitolare({ ruoli: ['caposquadra'], hasManodopera: true })).toBe(false);
    expect(puoRegistrareAssenzaTitolare({ ruoli: ['manager'], hasManodopera: false })).toBe(false);
    const pagina = read('modules/manodopera/views/impegni-giornalieri-standalone.html');
    expect(pagina).toContain('id="impegni-registra-assenza-btn" hidden');
    expect(pagina).toContain('Registra assenza');
    expect(pagina).toContain('puoRegistrareAssenzaTitolare');
  });

  test('sospensione per assenza e scelta sostituto restano sul lavoro; Rinviato distinto', () => {
    const gestione = read('core/admin/gestione-lavori-standalone.html');
    expect(gestione).toContain('id="standby-assenza-modal"');
    expect(gestione).toContain('Sospensione per assenza');
    expect(gestione).toContain('Conferma assenza e sospendi');
    const ui = read('core/admin/js/gestione-lavori-assenze-ui.js');
    expect(ui).toContain('submitStandbyAssenzaModal');
    expect(ui).toContain('mettiLavoroInStandbyPerAssenza');
    const controller = read('core/admin/js/gestione-lavori-controller.js');
    expect(controller).toContain('Sospendi per assenza');
    expect(controller).toContain('openSostitutoAssenzaModal');
    expect(controller).toContain("stato === 'rinviato'");
    expect(LAVORO_STAND_BY_CAUSA_ASSENZA).toBe('assenza_personale');
    expect(LAVORO_STAND_BY_CAUSA_ASSENZA).not.toBe('rinviato');
    expect(LAVORO_STATI_STANDBY_AMMESSI).not.toContain('rinviato');
    expect(LAVORO_STATI_STANDBY_AMMESSI).not.toContain('sospeso');
  });

  test('il caposquadra continua a segnalare assenze da confermare', async () => {
    mocks.createDocument.mockResolvedValue('A-segn');
    const id = await segnalaAssenza({
      operaioId: 'luca',
      tipo: 'malattia',
      dataGiorno: VENERDI,
      nota: 'Febbre',
      segnalatoDa: 'capo-1',
      lavoroId: null
    }, 'tenant-prova');
    expect(id).toBe('A-segn');
    const doc = mocks.createDocument.mock.calls[0][1];
    expect(doc.stato).toBe('segnalata');
    expect(doc.canale).toBe('caposquadra');
    const campo = read('core/mobile/js/field-workspace-controller.js');
    expect(campo).toContain('await segnalaAssenza({');
    expect(read('modules/manodopera/views/impegni-giornalieri-standalone.html')).not.toContain('segnalaAssenza');
  });

  test('banner da gestire: segnalata e lavoro in standby restano come prima', () => {
    expect(assenzaDaGestireNelBanner({ stato: 'segnalata' }, [])).toBe(true);
    expect(assenzaDaGestireNelBanner({ stato: 'confermata', lavoroId: 'L1' }, [{ id: 'L1' }])).toBe(true);
    expect(assenzaDaGestireNelBanner({ stato: 'confermata', lavoroId: 'L1' }, [])).toBe(false);

    const htmlStandby = htmlBannerAssenzeImpegni({
      standbyVerificato: true,
      rows: [{
        id: 'A1',
        operaioId: 'luca',
        stato: 'confermata',
        tipoLabel: 'Malattia',
        dataInizioGiorno: VENERDI,
        lavoroId: 'L1',
        lavoriInStandby: [{ id: 'L1', nome: 'Vigna' }]
      }]
    }, bannerOpts);
    expect(htmlStandby).toContain('Scegli sostituto');
    expect(htmlStandby).toContain('sostitutoLavoroId=L1');

    const htmlSegnalata = htmlBannerAssenzeImpegni({
      standbyVerificato: true,
      rows: [{
        id: 'S1',
        operaioId: 'luca',
        stato: 'segnalata',
        tipoLabel: 'Malattia',
        dataInizioGiorno: VENERDI,
        lavoroId: null,
        lavoriInStandby: []
      }]
    }, bannerOpts);
    expect(htmlSegnalata).toContain('Scegli sostituto');
  });

  test('Tony e i lettori client non scartano le confermate senza lavoroId', () => {
    const tony = read('functions/tony-manodopera-giorno-context.js');
    expect(tony).toContain('tenantRef.collection("assenzeOperai").where("stato", "==", "confermata")');
    expect(tony).toContain('assenzeConf.map((a) => a.operaioId)');
    expect(tony).not.toMatch(/assenzeConf[\s\S]{0,200}lavoroId/);

    const impegni = read('core/services/manodopera-impegni-giorno-logic.js');
    expect(impegni).toContain('(assenzeConfermate || []).map((a) => a.operaioId)');
    const shortlist = read('core/services/manodopera-sostituti-shortlist-service.js');
    expect(shortlist).toContain('getOperaioIdsAssentiConfermatiPerGiorno');
    expect(shortlist).toContain('if (assentiSet.has(operaioId)) continue;');
  });

  test('sovrapposizione: venerdì-lunedì tocca il sabato, non il martedì', async () => {
    expect(intervalliGiornoSiSovrappongono(VENERDI, LUNEDI, SABATO, SABATO)).toBe(true);
    expect(intervalliGiornoSiSovrappongono(VENERDI, LUNEDI, MARTEDI, MARTEDI)).toBe(false);
    mocks.getCollectionData.mockResolvedValue([
      assenzaConfermata({ dataInizioGiorno: VENERDI, dataFineGiorno: LUNEDI })
    ]);
    const hit = await findAssenzaConfermataSovrapposta('luca', SABATO, DOMENICA, 'tenant-prova');
    expect(hit && hit.id).toBe('A-ferie');
    const fuori = await findAssenzaConfermataSovrapposta('luca', MARTEDI, MARTEDI, 'tenant-prova');
    expect(fuori).toBeNull();
  });

  test('creaAssenzaConfermata da sola non sospende lavori (già usata anche dallo standby)', async () => {
    await creaAssenzaConfermata({
      operaioId: 'luca',
      tipo: 'permesso',
      dataInizioGiorno: SABATO,
      dataFineGiorno: SABATO,
      confermatoDa: 'mgr-1'
    }, 'tenant-prova');
    expect(mocks.createDocument.mock.calls[0][1].lavoroId).toBeNull();
    expect(mocks.updateLavoro).not.toHaveBeenCalled();
    const standby = read('core/services/lavoro-standby-assenza-service.js');
    expect(standby).toContain('await creaAssenzaConfermata(');
    expect(standby).toContain('lavoroId');
  });
});

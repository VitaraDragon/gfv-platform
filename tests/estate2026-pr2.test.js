/**
 * Estate 2026 PR 2 — chiusure, assenze, assegnazioni, avvisi, macchine e date (app).
 * @vitest-environment jsdom
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../core/services/firebase-service.js', () => ({
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  getDocs: vi.fn(async () => ({ forEach() {}, docs: [] })),
  getDoc: vi.fn(async () => ({ exists: () => false, data: () => ({}) })),
  doc: vi.fn()
}));
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  coordsPerimetroTerreno,
  terrenoHaPerimetroUsabile,
  messaggioChiusuraSenzaPerimetro,
  deveAvvisareChiusuraSenzaPerimetro,
  valutaPerimetriPerChiusura,
  confermaChiusuraLavoriSenzaPerimetro
} from '../shared/js/chiusura-lavoro-perimetro.js';
import {
  oggiIsoRoma,
  dataPredefinitaLavoro,
  validaDataNonFutura,
  applicaDataPredefinitaAlCampo
} from '../shared/js/data-predefinita-lavoro.js';
import {
  operatoreMacchinaIdPerSalvataggio,
  operatoreMacchinaIdEffettivo
} from '../core/services/ore-operai-logic.js';
import { lavoroAssegnatoDirettamenteAFieldUser } from '../core/services/manodopera-lavori-scope.js';
import {
  isMezzoInUso,
  trovaUtilizzoMezzo,
  etichettaOpzioneMezzo,
  confermaSalvataggioMezzoInUso,
  mezzoGiaDellEntitaInModifica
} from '../core/js/mezzo-in-uso-avviso.js';
import { statoMacchinaMostrato } from '../core/services/guasto-ripristino.js';
import { formatDateLikeToItalianShort } from '../core/js/date-format-it.js';
import { FIELD_UI_STRINGS } from '../core/config/field-ui-i18n.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const triangolo = [
  { lat: 44.10, lng: 11.10 },
  { lat: 44.11, lng: 11.10 },
  { lat: 44.11, lng: 11.11 }
];

describe('punto 9 — chiusura titolare senza perimetro', () => {
  it('poligonoCoords e coordinates valgono come perimetro', () => {
    expect(terrenoHaPerimetroUsabile({ poligonoCoords: triangolo })).toBe(true);
    expect(terrenoHaPerimetroUsabile({ coordinates: triangolo })).toBe(true);
    expect(coordsPerimetroTerreno({ polygonCoords: triangolo })).toEqual(triangolo);
    expect(terrenoHaPerimetroUsabile({ nome: 'Vigna Est Trebbiano' })).toBe(false);
  });

  it('avviso con il nome del terreno e pulsanti Chiudi comunque / Annulla', async () => {
    const confirmFn = vi.fn(async (opts) => {
      expect(opts.confirmLabel).toBe('Chiudi comunque');
      expect(opts.cancelLabel).toBe('Annulla');
      expect(opts.message).toContain('Vigna Est Trebbiano');
      expect(opts.message).toContain('non ha il perimetro disegnato');
      return true;
    });
    const ok = await confermaChiusuraLavoriSenzaPerimetro({
      lavori: [{ id: 'l1', terrenoId: 't1', stato: 'in_corso', terrenoNome: 'Vigna Est Trebbiano' }],
      terreniList: [{ id: 't1', nome: 'Vigna Est Trebbiano' }],
      confirmFn
    });
    expect(ok).toBe(true);
    expect(confirmFn).toHaveBeenCalledTimes(1);
  });

  it('Annulla non procede; terreno con perimetro chiude senza avviso', async () => {
    const annulla = vi.fn(async () => false);
    expect(await confermaChiusuraLavoriSenzaPerimetro({
      lavori: [{ terrenoId: 't1', stato: 'in_corso' }],
      terreniList: [{ id: 't1', nome: 'Orto' }],
      confirmFn: annulla
    })).toBe(false);

    const diretto = vi.fn(async () => true);
    expect(await confermaChiusuraLavoriSenzaPerimetro({
      lavori: [{ terrenoId: 't1', stato: 'in_corso' }],
      terreniList: [{ id: 't1', nome: 'Orto', polygonCoords: triangolo }],
      confirmFn: diretto
    })).toBe(true);
    expect(diretto).not.toHaveBeenCalled();
  });

  it('modifica di un lavoro già completato senza cambiare terreno: nessun avviso', () => {
    expect(deveAvvisareChiusuraSenzaPerimetro({
      statoNuovo: 'completato',
      statoPrecedente: 'completato',
      terrenoIdNuovo: 't1',
      terrenoIdPrecedente: 't1'
    })).toBe(false);
    expect(deveAvvisareChiusuraSenzaPerimetro({
      statoNuovo: 'completato',
      statoPrecedente: 'in_corso',
      terrenoIdNuovo: 't1',
      terrenoIdPrecedente: 't1'
    })).toBe(true);
  });

  it('terreno non letto non viene trattato come se avesse il perimetro', () => {
    const esito = valutaPerimetriPerChiusura([{ terreno: null, letto: false, nomeFallback: 'Vigna Est' }]);
    expect(esito.serveAvviso).toBe(true);
    expect(esito.messaggio).toContain('Non riesco a leggere');
  });

  it('più terreni: un solo messaggio con i nomi', () => {
    expect(messaggioChiusuraSenzaPerimetro(['Vigna Est', 'Orto Nord'])).toContain('Vigna Est, Orto Nord');
  });

  it('in campo il blocco perimetro resta nel codice caposquadra', () => {
    const html = readFileSync(path.join(root, 'core/admin/lavori-caposquadra-standalone.html'), 'utf8');
    expect(html).toContain('function bloccaSeTerrenoSenzaPerimetro');
    expect(html).toContain('hasUsableTerrenoPolygon');
  });
});

describe('punto 11 — assenza del giorno del lavoro', () => {
  it('il form standby precompila la data del lavoro e invia giorno, tipo e nota', () => {
    const ui = readFileSync(path.join(root, 'core/admin/js/gestione-lavori-assenze-ui.js'), 'utf8');
    expect(ui).toContain('findAssenzaSegnalataPerLavoro(lavoroId, null, giornoLavoro)');
    expect(ui).toContain('giornoLavoro || toGiornoKey(new Date())');
    expect(ui).toContain('giornoKey: giorno');
    expect(ui).toContain('tipoAssenza: tipo');
  });

  it('Crea e Modifica hanno l\'avviso non bloccante di assenza', () => {
    const html = readFileSync(path.join(root, 'core/admin/gestione-lavori-standalone.html'), 'utf8');
    const events = readFileSync(path.join(root, 'core/admin/js/gestione-lavori-events.js'), 'utf8');
    expect(html).toContain('id="lavoro-avviso-assenza"');
    expect(events).toContain('getAssenzaConfermataPerOperaioGiorno');
    expect(events).toContain('è assente il');
  });
});

describe('punto 12 — visibilità dopo riassegnazione', () => {
  it('lavoro manuale riassegnato: operatore nullo, visibile al nuovo e non al precedente', () => {
    const salvato = operatoreMacchinaIdPerSalvataggio({
      hasManodopera: true,
      tipoAssegnazione: 'autonomo',
      operaioId: 'matteo',
      operaioIdPrecedente: 'giulia',
      operatoreMacchinaId: 'giulia',
      operatoreMacchinaIdPrecedente: 'giulia'
    });
    expect(salvato).toBeNull();
    const lavoro = { operaioId: 'matteo', operatoreMacchinaId: 'giulia' };
    expect(lavoroAssegnatoDirettamenteAFieldUser(lavoro, 'matteo')).toBe(true);
    expect(lavoroAssegnatoDirettamenteAFieldUser(lavoro, 'giulia')).toBe(false);
  });

  it('vecchio dato manuale con operatore residuo non compare in lettura', () => {
    expect(operatoreMacchinaIdEffettivo({ operaioId: 'matteo', operatoreMacchinaId: 'giulia' })).toBeNull();
    expect(lavoroAssegnatoDirettamenteAFieldUser({
      operaioId: 'matteo',
      operatoreMacchinaId: 'giulia'
    }, 'giulia')).toBe(false);
  });

  it('sostituto e caposquadra restano assegnati come prima', () => {
    expect(lavoroAssegnatoDirettamenteAFieldUser({
      assenzaSostitutoOperaioId: 'luca',
      operaioId: 'giulia'
    }, 'luca')).toBe(true);
  });
});

describe('punto 14 — stato mezzi', () => {
  it('lavoro assegnato non mette il mezzo in uso; in corso sì', () => {
    expect(trovaUtilizzoMezzo('t1', {
      lavori: [{ id: 'l1', stato: 'assegnato', macchinaId: 't1' }]
    })).toBeNull();
    expect(isMezzoInUso({ id: 't1', stato: 'in_uso' }, [
      { id: 'l1', stato: 'in_corso', macchinaId: 't1' }
    ])).toBe(true);
    expect(isMezzoInUso({ id: 't1', stato: 'in_uso' }, [])).toBe(false);
  });

  it('formatDateLikeToItalianShort su ISO', () => {
    expect(formatDateLikeToItalianShort('2026-12-26')).toBe('26/12/2026');
  });

  it('avvio dal campo: mezzi salvati disponibile risultano in uso in Parco, Gestione lavori e Diario', () => {
    const trattore = { id: 't1', nome: 'T4', stato: 'disponibile' };
    const attrezzo = { id: 'a1', nome: 'Erpice', stato: 'disponibile' };
    const assegnato = [{ id: 'l1', stato: 'assegnato', macchinaId: 't1', attrezzoId: 'a1' }];
    expect(statoMacchinaMostrato(trattore.stato, [], trattore.id, assegnato)).toBe('disponibile');
    expect(statoMacchinaMostrato(attrezzo.stato, [], attrezzo.id, assegnato)).toBe('disponibile');
    expect(isMezzoInUso(trattore, assegnato)).toBe(false);
    expect(isMezzoInUso(attrezzo, assegnato)).toBe(false);

    const inCorso = [{ id: 'l1', stato: 'in_corso', macchinaId: 't1', attrezzoId: 'a1' }];
    expect(statoMacchinaMostrato(trattore.stato, [], trattore.id, inCorso)).toBe('in_uso');
    expect(statoMacchinaMostrato(attrezzo.stato, [], attrezzo.id, inCorso)).toBe('in_uso');
    expect(isMezzoInUso(trattore, inCorso)).toBe(true);
    expect(isMezzoInUso(attrezzo, inCorso)).toBe(true);
    expect(etichettaOpzioneMezzo('T4', trattore, inCorso)).toBe('T4 — in uso');
    expect(etichettaOpzioneMezzo('Erpice', attrezzo, inCorso)).toBe('Erpice — in uso');

    const confirmFn = vi.fn(() => true);
    expect(confermaSalvataggioMezzoInUso(trattore, {
      tipoMezzo: 'trattore',
      confirmFn,
      lavoriInCorso: inCorso
    })).toBe(true);
    expect(confirmFn).toHaveBeenCalled();
    expect(String(confirmFn.mock.calls[0][0])).toContain('già in uso');

    expect(readFileSync(path.join(root, 'core/admin/lavori-caposquadra-standalone.html'), 'utf8'))
      .toContain("nuovoStato = 'in_corso'");
    expect(readFileSync(path.join(root, 'modules/macchine/views/trattori-list-standalone.html'), 'utf8'))
      .toContain('statoMacchinaMostrato(m && m.stato, guasti, m && m.id, lavoriInCorso)');
    expect(readFileSync(path.join(root, 'modules/macchine/views/attrezzi-list-standalone.html'), 'utf8'))
      .toContain('statoMacchinaMostrato(m && m.stato, guasti, m && m.id, lavoriInCorso)');
    expect(readFileSync(path.join(root, 'core/admin/js/gestione-macchine-controller.js'), 'utf8'))
      .toContain('statoMacchinaMostrato(macchina.stato, state.guasti || [], macchina.id, state.lavoriInCorso)');
    expect(readFileSync(path.join(root, 'core/admin/js/gestione-lavori-controller.js'), 'utf8'))
      .toContain('etichettaOpzioneMezzo');
    expect(readFileSync(path.join(root, 'core/js/attivita-controller.js'), 'utf8'))
      .toContain('etichettaOpzioneMezzo');
    expect(readFileSync(path.join(root, 'core/js/attivita-controller.js'), 'utf8'))
      .toContain('loadLavoriPerAvvisoMezzi');
    expect(readFileSync(path.join(root, 'core/attivita-standalone.html'), 'utf8'))
      .toContain('loadLavoriPerAvvisoMezzi()');
  });

  it('casi invariati: assegnato, chiusura, due lavori in corso, guasto, dismesso, stesso lavoro', () => {
    const trattore = { id: 't1', stato: 'disponibile' };
    expect(isMezzoInUso(trattore, [{ id: 'l1', stato: 'assegnato', macchinaId: 't1' }])).toBe(false);
    expect(isMezzoInUso(trattore, [{ id: 'l1', stato: 'da_pianificare', macchinaId: 't1' }])).toBe(false);
    expect(statoMacchinaMostrato('disponibile', [], 't1', [])).toBe('disponibile');
    expect(statoMacchinaMostrato('disponibile', [], 't1', [
      { id: 'l2', stato: 'in_corso', macchinaId: 't1' }
    ])).toBe('in_uso');
    expect(statoMacchinaMostrato('guasto', [], 't1', [
      { id: 'l1', stato: 'in_corso', macchinaId: 't1' }
    ])).toBe('guasto');
    expect(statoMacchinaMostrato('dismesso', [], 't1', [
      { id: 'l1', stato: 'in_corso', macchinaId: 't1' }
    ])).toBe('dismesso');
    expect(statoMacchinaMostrato('disponibile', [{
      id: 'g1',
      macchinaId: 't1',
      gravita: 'grave',
      stato: 'in-attesa'
    }], 't1', [{ id: 'l1', stato: 'in_corso', macchinaId: 't1' }])).toBe('guasto');
    expect(mezzoGiaDellEntitaInModifica('t1', { macchinaIdCorrente: 't1' })).toBe(true);
    expect(trovaUtilizzoMezzo('t1', {
      lavori: [{ id: 'l-self', stato: 'in_corso', macchinaId: 't1' }],
      escludiLavoroId: 'l-self'
    })).toBeNull();
  });
});

describe('punto 15 — data pieni e zone', () => {
  const seraRoma = new Date('2026-12-30T22:30:00+01:00');
  const dopoMezzanotteUtc = new Date('2026-12-30T23:30:00Z');

  it('oggi è il giorno di calendario in Europe/Rome anche vicino a mezzanotte', () => {
    expect(oggiIsoRoma(seraRoma)).toBe('2026-12-30');
    expect(oggiIsoRoma(dopoMezzanotteUtc)).toBe('2026-12-31');
  });

  it('lavoro completato il 18/07 inserito il 30/12 → 18/07', () => {
    expect(dataPredefinitaLavoro({
      stato: 'completato',
      dataInizio: '2026-07-18'
    }, new Date('2026-12-30T10:00:00+01:00'))).toBe('2026-07-18');
  });

  it('lavoro in corso iniziato tre giorni prima → oggi; iniziato oggi → oggi', () => {
    const oggi = new Date('2026-12-30T10:00:00+01:00');
    expect(dataPredefinitaLavoro({ stato: 'in_corso', dataInizio: '2026-12-27' }, oggi)).toBe('2026-12-30');
    expect(dataPredefinitaLavoro({ stato: 'in_corso', dataInizio: '2026-12-30' }, oggi)).toBe('2026-12-30');
  });

  it('ripresa usa la propria data; senza data o data futura → oggi; sabato e domenica validi', () => {
    const oggi = new Date('2026-12-30T10:00:00+01:00');
    expect(dataPredefinitaLavoro({
      stato: 'assegnato',
      dataInizio: '2026-07-20',
      ripresaDaLavoroId: 'padre'
    }, oggi)).toBe('2026-07-20');
    expect(dataPredefinitaLavoro({ stato: 'assegnato' }, oggi)).toBe('2026-12-30');
    expect(dataPredefinitaLavoro({ stato: 'assegnato', dataInizio: '2027-01-10' }, oggi)).toBe('2026-12-30');
    expect(validaDataNonFutura('2026-07-18', oggi).ok).toBe(true);
    expect(validaDataNonFutura('2026-07-19', oggi).ok).toBe(true);
    expect(validaDataNonFutura('2026-12-31', oggi).ok).toBe(false);
    expect(validaDataNonFutura('', oggi).ok).toBe(false);
  });

  it('cambio lavoro non porta la data scelta sul precedente; stesso lavoro non sovrascrive', () => {
    const input = document.createElement('input');
    input.type = 'date';
    applicaDataPredefinitaAlCampo(input, { id: 'l1', stato: 'completato', dataInizio: '2026-07-18' }, {
      now: new Date('2026-12-30T10:00:00+01:00')
    });
    expect(input.value).toBe('2026-07-18');
    input.value = '2026-07-19';
    input.dataset.userTouched = '1';
    applicaDataPredefinitaAlCampo(input, { id: 'l1', stato: 'completato', dataInizio: '2026-07-18' }, {
      now: new Date('2026-12-30T10:00:00+01:00')
    });
    expect(input.value).toBe('2026-07-19');
    applicaDataPredefinitaAlCampo(input, { id: 'l2', stato: 'completato', dataInizio: '2026-08-01' }, {
      now: new Date('2026-12-30T10:00:00+01:00')
    });
    expect(input.value).toBe('2026-08-01');
    expect(input.getAttribute('max')).toBe('2026-12-30');
  });

  it('il form pieno chiede la data e il client la invia; senza mezzo resta nascosto nel codice', () => {
    const html = readFileSync(path.join(root, 'core/mobile/field-workspace-standalone.html'), 'utf8');
    const js = readFileSync(path.join(root, 'core/mobile/js/pieno-campo-ui.js'), 'utf8');
    expect(html).toContain('id="pieno-data"');
    expect(html).toContain('Data del pieno');
    expect(js).toContain('data: checkData.giorno');
    expect(js).toContain('lavoroRichiedeRifornimento');
    expect(FIELD_UI_STRINGS['pieno.date'].it).toBe('Data del pieno');
    ['it', 'ro', 'en', 'sq', 'fr'].forEach((lang) => {
      expect(FIELD_UI_STRINGS['pieno.date'][lang]).toBeTruthy();
      expect(FIELD_UI_STRINGS['pieno.needDate'][lang]).toBeTruthy();
    });
  });

  it('le zone salvano il giorno YYYY-MM-DD e rifiutano data futura', () => {
    const html = readFileSync(path.join(root, 'core/admin/lavori-caposquadra-standalone.html'), 'utf8');
    expect(html).toContain('applicaDataPredefinitaAlCampo');
    expect(html).toContain('validaDataNonFutura');
    expect(html).toContain('data: checkDataZona.giorno');
  });
});

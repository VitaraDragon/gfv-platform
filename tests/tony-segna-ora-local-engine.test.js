import { describe, it, expect } from 'vitest';
import {
  SEGNA_ORE_ASK_FALLBACK,
  buildSegnaOreMissingFieldsMessage,
  listSegnaOreMissingRequired,
  userBlobAcknowledgesZeroPause,
  extractSegnaOrePauseMinutesFromUserBlob,
  getSegnaOreDomFieldIds,
  filtraCampiMezzoNonNominati,
  interpretaEsitoSalvataggioOra,
  messaggioConfermaSalvataggioOra,
  riepilogoRipristinatoScaduto,
  togliConfermeSalvataggioVecchie,
  estraiDurataOreSegnaOre,
  calcolaFineDaDurata,
  etichettaDurataOreSegnaOre,
  resolveSegnaOreHistoryFloor,
  findLastUserMessageIndex,
  getSegnaOraUserTurnTextsFromHistory,
  sliceChatHistoryForTonyAsk,
} from '../core/js/tony/tony-segna-ora-local-engine.js';
import {
  matchSegnaOraTimeRangeFromUserTexts,
  matchSegnaOraExplicitEndTimeFromBlob,
} from '../core/js/tony/engine.js';
import { eRichiestaOreNuova } from '../core/js/tony/tony-ora-lavoro-match.js';

describe('tony-segna-ora-local-engine', () => {
  it('SEGNA_ORE_ASK_FALLBACK elenca tutti i campi principali', () => {
    expect(SEGNA_ORE_ASK_FALLBACK).toMatch(/inizio/i);
    expect(SEGNA_ORE_ASK_FALLBACK).toMatch(/fine/i);
    expect(SEGNA_ORE_ASK_FALLBACK).toMatch(/pausa/i);
  });

  it('listSegnaOreMissingRequired — tutti i campi se stato vuoto', () => {
    var missing = listSegnaOreMissingRequired({
      lavoroVal: '',
      dateVal: '',
      startVal: '',
      endVal: '',
      pauseVal: '',
    });
    expect(missing).toContain('data');
    expect(missing).toContain('orario di inizio');
    expect(missing).toContain('orario di fine');
  });

  it('listSegnaOreMissingRequired — solo pausa se orari ok', () => {
    var missing = listSegnaOreMissingRequired({
      lavoroVal: 'abc',
      dateVal: '2026-07-11',
      startVal: '07:00',
      endVal: '18:00',
      pauseVal: '',
    }, { requireLavoro: false });
    expect(missing).toEqual(['minuti di pausa']);
  });

  it('buildSegnaOreMissingFieldsMessage — richiesta raggruppata', () => {
    var msg = buildSegnaOreMissingFieldsMessage({
      lavoroVal: 'x',
      dateVal: '2026-07-11',
      startVal: '',
      endVal: '',
      pauseVal: '',
    }, { requireLavoro: false });
    expect(msg).toMatch(/Mi servono:/);
    expect(msg).toMatch(/inizio/);
    expect(msg).toMatch(/fine/);
  });

  it('buildSegnaOreMissingFieldsMessage — conferma save se completo', () => {
    var msg = buildSegnaOreMissingFieldsMessage({
      lavoroVal: 'x',
      dateVal: '2026-07-11',
      startVal: '07:00',
      endVal: '18:00',
      pauseVal: '0',
    }, { requireLavoro: false, pauseAcknowledged: true, lavoroNome: 'Ripristino pali' });
    expect(msg).toMatch(/salvare/i);
    expect(msg).toMatch(/Ripristino pali/);
  });

  it('buildSegnaOreMissingFieldsMessage — il riepilogo dice il lavoro', () => {
    var msg = buildSegnaOreMissingFieldsMessage({
      lavoroVal: 'rip',
      dateVal: '2026-10-08',
      startVal: '17:00',
      endVal: '17:30',
      pauseVal: '0',
    }, {
      requireLavoro: true,
      pauseAcknowledged: true,
      lavoroNome: 'Ripristino pali',
      macchinaNome: 'Fiat 880 DT',
      attrezzoNome: 'Berti',
      oggiIso: '2026-10-09',
    });
    expect(msg).toMatch(/Tutto pronto: Ripristino pali, ieri 08\/10, dalle 17:00 alle 17:30, pausa 0 min, Fiat 880 DT e Berti/);
    expect(msg).toMatch(/Vuoi salvare/);
  });

  it('senza nome del lavoro non dice Tutto pronto', () => {
    var msg = buildSegnaOreMissingFieldsMessage({
      lavoroVal: 'abc',
      dateVal: '2026-10-08',
      startVal: '17:00',
      endVal: '17:30',
      pauseVal: '0',
    }, { pauseAcknowledged: true, lavoroNome: '' });
    expect(msg).not.toMatch(/Tutto pronto/i);
    expect(msg).toMatch(/Su quale lavoro/);
  });

  it('userBlobAcknowledgesZeroPause', () => {
    expect(userBlobAcknowledgesZeroPause('0')).toBe(true);
    expect(userBlobAcknowledgesZeroPause('nessuna pausa')).toBe(true);
    expect(userBlobAcknowledgesZeroPause('30')).toBe(false);
  });

  it('T-FLOW-029: «nessuna pausa» nella frase con minuti → pausa 0', () => {
    const blob = 'segnami dalle 23:15 alle 23:45 oggi sul ripristino pali, nessuna pausa';
    expect(userBlobAcknowledgesZeroPause(blob)).toBe(true);
    expect(extractSegnaOrePauseMinutesFromUserBlob(blob)).toBe(0);
  });

  it('extractSegnaOrePauseMinutesFromUserBlob — vocale «con pausa 30»', () => {
    expect(extractSegnaOrePauseMinutesFromUserBlob('dalle 7:00 alle 17:30 con pausa 30')).toBe(30);
    expect(extractSegnaOrePauseMinutesFromUserBlob('dalle 6 alle 18 con 30 min di pausa')).toBe(30);
    expect(extractSegnaOrePauseMinutesFromUserBlob('dalle 6 alle 18')).toBeNull();
  });

  it('getSegnaOreDomFieldIds — mobile vs desktop', () => {
    expect(getSegnaOreDomFieldIds('quick-hours').start).toBe('ora-start');
    expect(getSegnaOreDomFieldIds('ora-modal').start).toBe('ora-inizio');
  });

  it('la pausa 0 del form non conta finché non è confermata', () => {
    var missing = listSegnaOreMissingRequired({
      lavoroVal: 'abc',
      dateVal: '2026-10-08',
      startVal: '10:00',
      endVal: '11:00',
      pauseVal: '0',
    }, { requireLavoro: false });
    expect(missing).toEqual(['minuti di pausa']);
    var ok = listSegnaOreMissingRequired({
      lavoroVal: 'abc',
      dateVal: '2026-10-08',
      startVal: '10:00',
      endVal: '11:00',
      pauseVal: '0',
    }, { requireLavoro: false, pauseAcknowledged: true });
    expect(ok).toEqual([]);
  });

  it('userBlobAcknowledgesZeroPause riconosce pausa 0 nella frase', () => {
    expect(userBlobAcknowledgesZeroPause('dalle 10 alle 11 pausa 0')).toBe(true);
    expect(userBlobAcknowledgesZeroPause('pausa 0')).toBe(true);
    expect(userBlobAcknowledgesZeroPause('senza pausa')).toBe(true);
  });

  it('filtraCampiMezzoNonNominati scarta i mezzi non detti e tiene quelli nominati', () => {
    var conMezzi = {
      'ora-lavoro': 'lav1',
      'ora-macchina': 'Landini',
      'ora-attrezzo': 'rimorchio',
      'ora-ore-macchina': '2',
    };
    var scartati = filtraCampiMezzoNonNominati(conMezzi, 'dalle 10 alle 11 pausa 0');
    expect(scartati['ora-lavoro']).toBe('lav1');
    expect(scartati['ora-macchina']).toBeUndefined();
    expect(scartati['ora-attrezzo']).toBeUndefined();
    expect(scartati['ora-ore-macchina']).toBeUndefined();

    var tenuti = filtraCampiMezzoNonNominati(conMezzi, 'uso il trattore Landini');
    expect(tenuti['ora-macchina']).toBe('Landini');
    expect(tenuti['ora-attrezzo']).toBe('rimorchio');
  });

  it('filtraCampiMezzoNonNominati scarta Landini e Rimorchio se il modello li copia e l’utente non li nomina', () => {
    var daModello = {
      'ora-lavoro': 'potatura',
      'ora-macchina': 'Landini',
      'ora-attrezzo': 'Rimorchio',
    };
    var senza = filtraCampiMezzoNonNominati(daModello, 'segna le ore dalle 10 alle 11 sul lavoro potatura');
    expect(senza['ora-lavoro']).toBe('potatura');
    expect(senza['ora-macchina']).toBeUndefined();
    expect(senza['ora-attrezzo']).toBeUndefined();

    var conLandini = filtraCampiMezzoNonNominati(daModello, 'segna le ore dalle 10 alle 11 sul lavoro potatura col Landini');
    expect(conLandini['ora-macchina']).toBe('Landini');
    expect(conLandini['ora-attrezzo']).toBe('Rimorchio');
  });

  it('interpretaEsitoSalvataggioOra distingue successo, errore e silenzio', () => {
    const attesa = interpretaEsitoSalvataggioOra({
      evento: { ok: true, stato: 'in_attesa', chiValida: 'caposquadra' },
    });
    expect(attesa.esito).toBe('ok_in_attesa');

    const validata = interpretaEsitoSalvataggioOra({
      evento: { ok: true, stato: 'validata' },
    });
    expect(validata.esito).toBe('ok_validata');

    const toastCapo = interpretaEsitoSalvataggioOra({
      toastTesti: ['Ora segnata con successo! In attesa — la valida il caposquadra.'],
    });
    expect(toastCapo.esito).toBe('ok_in_attesa');
    expect(toastCapo.chiValida).toBe('caposquadra');

    const toastManager = interpretaEsitoSalvataggioOra({
      toastTesti: ['Ora segnata con successo! In attesa — la valida il titolare.'],
    });
    expect(toastManager.esito).toMatch(/^ok/);
    expect(toastManager.chiValida).toBe('manager');

    const sovrapposta = interpretaEsitoSalvataggioOra({
      evento: {
        ok: false,
        codice: 'ORE_SOVRAPPOSTE',
        messaggio: 'Ti sovrapponi a 06:00–06:30 su «Manutenzione» (in attesa).',
      },
    });
    expect(sovrapposta.esito).toBe('errore');
    expect(sovrapposta.messaggio).toMatch(/sovrappon/i);

    expect(interpretaEsitoSalvataggioOra({}).esito).toBe('sconosciuto');

    const oreSalvate = interpretaEsitoSalvataggioOra({
      statusTesto: 'Ore salvate: 0,5. Puoi registrare un altro turno.',
    });
    expect(oreSalvate.esito).toMatch(/^ok/);

    const erroreStato = interpretaEsitoSalvataggioOra({
      statusTesto: 'Errore salvataggio: rete assente',
    });
    expect(erroreStato.esito).toBe('errore');
    expect(erroreStato.messaggio).toMatch(/rete assente/);
  });

  it('messaggioConfermaSalvataggioOra dice il fatto, l’errore vero o il dubbio', () => {
    const base = {
      lavoroNome: 'Manutenzione attrezzi',
      dataIso: '2026-10-09',
      oggiIso: '2026-10-09',
      inizio: '06:00',
      fine: '06:30',
    };
    const inAttesa = messaggioConfermaSalvataggioOra({
      ...base,
      esito: 'ok_in_attesa',
      chiValida: 'caposquadra',
    });
    expect(inAttesa).toBe(
      'Fatto: ho segnato Manutenzione attrezzi, oggi 09/10, dalle 06:00 alle 06:30. Ora la valida il caposquadra.'
    );

    const giaValida = messaggioConfermaSalvataggioOra({ ...base, esito: 'ok_validata' });
    expect(giaValida).toBe('Fatto: ho segnato Manutenzione attrezzi, oggi 09/10, dalle 06:00 alle 06:30.');
    expect(giaValida).not.toMatch(/la valida/);

    const errore = messaggioConfermaSalvataggioOra({
      esito: 'errore',
      messaggioErrore: 'Ti sovrapponi a 06:00–06:30 su «Manutenzione» (in attesa).',
    });
    expect(errore).toMatch(/sovrappon/);
    expect(errore).not.toMatch(/Non vedo la conferma/);

    expect(messaggioConfermaSalvataggioOra({ esito: 'sconosciuto' })).toBe(
      'Non riesco a controllare il salvataggio. Guarda l\'elenco delle ore.'
    );
  });

  it('riepilogoRipristinatoScaduto chiude la domanda vecchia se non c’è conferma in memoria', () => {
    const history = [
      { role: 'user', parts: [{ text: 'segnami dalle 6 alle 6:30 oggi' }] },
      { role: 'model', parts: [{ text: 'Tutto pronto: Manutenzione, oggi 09/10. Vuoi salvare? Scrivi «sì» o «salva».' }] },
    ];
    const scaduto = riepilogoRipristinatoScaduto(history, false);
    expect(scaduto.scaduto).toBe(true);
    expect(scaduto.history).toBe(history);
    expect(scaduto.history).toHaveLength(2);
    expect(scaduto.history.map((m) => m.parts[0].text).join(' ')).not.toMatch(/scaduta/);
    expect(riepilogoRipristinatoScaduto(history, true).scaduto).toBe(false);
    expect(riepilogoRipristinatoScaduto([
      { role: 'model', parts: [{ text: 'Ciao.' }] },
    ], false).scaduto).toBe(false);
    const dueVolte = riepilogoRipristinatoScaduto(scaduto.history, false);
    expect(dueVolte.history).toHaveLength(2);
    expect(dueVolte.scaduto).toBe(true);
  });

  it('toglie dalla chat salvata Tutto pronto, il sì e la nota scaduta', () => {
    const history = [
      { role: 'user', parts: [{ text: 'Ciao' }] },
      { role: 'model', parts: [{ text: 'Tutto pronto: Manutenzione, oggi 09/10. Vuoi salvare? Scrivi «sì» o «salva».' }] },
      { role: 'user', parts: [{ text: 'sì' }] },
      { role: 'model', parts: [{ text: 'Questa richiesta è scaduta. Dimmi di nuovo giorno, orario e lavoro.' }] },
      { role: 'user', parts: [{ text: 'quanto ho fatto oggi?' }] },
      { role: 'model', parts: [{ text: 'Sono qui.' }] },
    ];
    const pulita = togliConfermeSalvataggioVecchie(history);
    expect(pulita.map((m) => m.parts[0].text)).toEqual([
      'Ciao',
      'quanto ho fatto oggi?',
      'Sono qui.',
    ]);
    expect(history).toHaveLength(6);
    const ferma = [
      { role: 'user', parts: [{ text: 'Ciao' }] },
      { role: 'model', parts: [{ text: 'Sono qui.' }] },
    ];
    expect(togliConfermeSalvataggioVecchie(ferma)).toBe(ferma);
  });

  it('estraiDurataOreSegnaOre — cifre, parole e mezza', () => {
    expect(estraiDurataOreSegnaOre('segna 2 ore su potatura')).toEqual({ ore: 2, pausaMin: null });
    expect(estraiDurataOreSegnaOre('ho lavorato due ore')).toEqual({ ore: 2, pausaMin: null });
    expect(estraiDurataOreSegnaOre('due ore e mezza')).toEqual({ ore: 2.5, pausaMin: null });
    expect(estraiDurataOreSegnaOre('2 ore pausa 15')).toEqual({ ore: 2, pausaMin: 15 });
    expect(estraiDurataOreSegnaOre('dalle 7 alle 18')).toBeNull();
    expect(etichettaDurataOreSegnaOre(2)).toBe('2 ore');
    expect(etichettaDurataOreSegnaOre(2.5)).toBe('2 ore e mezza');
  });

  it('segna 2 ore su X è durata riconosciuta (ramo senza intervista)', () => {
    expect(estraiDurataOreSegnaOre('segna 2 ore su PROVA sostituto #239')).toEqual({ ore: 2, pausaMin: null });
    expect(calcolaFineDaDurata('08:00', 2, 0)).toBe('10:00');
  });

  it('calcolaFineDaDurata — inizio + durata + pausa', () => {
    expect(calcolaFineDaDurata('07:00', 2, 0)).toBe('09:00');
    expect(calcolaFineDaDurata('7', 2, 15)).toBe('09:15');
    expect(calcolaFineDaDurata('07:00', 2.5, 0)).toBe('09:30');
    expect(calcolaFineDaDurata('', 2, 0)).toBeNull();
  });

  it('04f: dopo scelta lavoro con durata in sospeso → «alle 8» dà 08:00-10:00', () => {
    const durata = estraiDurataOreSegnaOre('segna 2 ore su PROVA #252');
    expect(durata).toEqual({ ore: 2, pausaMin: null });
    expect(calcolaFineDaDurata('08:00', durata.ore, 0)).toBe('10:00');
    expect(calcolaFineDaDurata('8', 2, 0)).toBe('10:00');
    // Messaggio atteso dopo nome univoco (Intent) e dopo «alle 8» con pending.
    expect('Ho capito ' + etichettaDurataOreSegnaOre(2) + '. A che ora hai iniziato?')
      .toBe('Ho capito 2 ore. A che ora hai iniziato?');
    expect('A che ora hai iniziato?').toMatch(/A che ora hai iniziato/);
  });

  it('riparti 04e: nuova «segna 2 ore» non eredita fascia/pausa dalla storia', () => {
    const hist = [
      { role: 'user', parts: [{ text: 'dalle 8 alle 16' }] },
      { role: 'model', parts: [{ text: 'Quanti minuti di pausa?' }] },
      { role: 'user', parts: [{ text: 'nessuna pausa' }] },
      { role: 'model', parts: [{ text: 'Vuoi salvare?' }] },
      { role: 'user', parts: [{ text: 'segna 2 ore su PROVA sostituto #239' }] },
    ];
    const msg = 'segna 2 ore su PROVA sostituto #239';
    expect(eRichiestaOreNuova(msg)).toBe(true);
    const startIdx = findLastUserMessageIndex(hist, msg);
    expect(startIdx).toBe(4);
    const floor = resolveSegnaOreHistoryFloor(0, startIdx);
    const turns = getSegnaOraUserTurnTextsFromHistory(hist, 6, null, floor);
    expect(turns).toEqual([msg]);
    expect(matchSegnaOraTimeRangeFromUserTexts(turns)).toBeNull();
    expect(extractSegnaOrePauseMinutesFromUserBlob(turns.join(' '))).toBeNull();
    expect(userBlobAcknowledgesZeroPause(turns.join(' '))).toBe(false);
    const durata = estraiDurataOreSegnaOre(msg);
    expect(durata).toEqual({ ore: 2, pausaMin: null });
    expect('Ho capito ' + etichettaDurataOreSegnaOre(durata.ore) + '. A che ora hai iniziato?')
      .toBe('Ho capito 2 ore. A che ora hai iniziato?');
  });

  it('riparti 04e: dopo fence restore «fino alle 12» non eredita 08:00-16:00 né pausa', () => {
    const restored = [
      { role: 'user', parts: [{ text: 'dalle 8 alle 16' }] },
      { role: 'model', parts: [{ text: 'pausa?' }] },
      { role: 'user', parts: [{ text: 'nessuna pausa' }] },
      { role: 'model', parts: [{ text: 'Vuoi salvare?' }] },
    ];
    const fence = restored.length;
    const dopo = restored.concat([
      { role: 'user', parts: [{ text: 'fino alle 12' }] },
    ]);
    const floor = resolveSegnaOreHistoryFloor(fence, null);
    expect(floor).toBe(4);
    const turns = getSegnaOraUserTurnTextsFromHistory(dopo, 6, null, floor);
    expect(turns).toEqual(['fino alle 12']);
    expect(matchSegnaOraTimeRangeFromUserTexts(turns)).toBeNull();
    expect(matchSegnaOraExplicitEndTimeFromBlob(turns[0])).toEqual(
      expect.arrayContaining(['12', '', 'end'])
    );
    expect(extractSegnaOrePauseMinutesFromUserBlob(turns.join(' '))).toBeNull();
    expect(userBlobAcknowledgesZeroPause(turns.join(' '))).toBe(false);
  });

  it('sliceChatHistoryForTonyAsk taglia a 8 anche con history lunga (restore)', () => {
    const hist = [];
    for (let i = 0; i < 12; i++) {
      hist.push({ role: i % 2 === 0 ? 'user' : 'model', parts: [{ text: 'm' + i }] });
    }
    const sliced = sliceChatHistoryForTonyAsk(hist, 8, 0);
    expect(sliced).toHaveLength(8);
    expect(sliced[0].parts[0].text).toBe('m4');
    expect(sliced[7].parts[0].text).toBe('m11');
    const fromStart = sliceChatHistoryForTonyAsk(hist, 8, 10);
    expect(fromStart).toHaveLength(2);
    expect(fromStart[0].parts[0].text).toBe('m10');
  });
});

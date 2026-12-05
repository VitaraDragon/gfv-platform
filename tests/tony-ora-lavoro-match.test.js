import { describe, it, expect } from 'vitest';
import {
  risolviLavoroDaTesto,
  messaggioSceltaLavoroOre,
  copertura,
  abbinamentoRagionevole,
  risolviValoreSelectLavoro,
  eDiOggi,
  testoRiepilogoHaLavoro,
  unisciAvvisoSovrapposizioneELavoro,
  riepilogoSegnaOreAmmesso,
  decidiUscitaSegnaOre,
  lavoroDaSceltaUi,
  risolviDataSegnaOre,
  etichettaDataRiepilogoOre,
  tokenLavoroSignificativi,
  eRichiestaOreNuova,
  estraiTestoNomeDopoSegnaOreSu,
  normalizzaNomeLavoroConfronto,
} from '../core/js/tony/tony-ora-lavoro-match.js';

const OGGI = '2026-10-08';

describe('risolviLavoroDaTesto', () => {
  const lista = [
    { id: 'tr', nome: 'Trinciatura Vigna di Sant\'Albino (ripresa)', tipoLavoro: 'Trinciatura', dataInizio: '2026-10-13' },
    { id: 'rip', nome: 'Ripristino pali', tipoLavoro: 'Ripristino', dataInizio: OGGI },
  ];

  it('«sul ripristino pali» sceglie Ripristino anche se Trinciatura è prima', () => {
    const esito = risolviLavoroDaTesto('segnami dalle 17:00 alle 17:30 oggi sul ripristino pali, nessuna pausa', lista, { oggiIso: OGGI });
    expect(esito.stato).toBe('unico');
    expect(esito.lavoro.id).toBe('rip');
  });

  it('due lavori «Ripristino pali …» sono ambigui', () => {
    const due = [
      { id: 'n', nome: 'Ripristino pali vigna nord', dataInizio: OGGI },
      { id: 'f', nome: 'Ripristino pali frutteto', dataInizio: OGGI },
    ];
    const esito = risolviLavoroDaTesto('sul ripristino pali', due, { oggiIso: OGGI });
    expect(esito.stato).toBe('ambiguo');
    expect(esito.lavoro).toBeNull();
    expect(messaggioSceltaLavoroOre(esito)).toMatch(/Su quale lavoro/);
    expect(messaggioSceltaLavoroOre(esito)).toMatch(/Ripristino pali vigna nord/);
  });

  it('nessun abbinamento', () => {
    const esito = risolviLavoroDaTesto('sul raccolto delle olive', lista, { oggiIso: OGGI });
    expect(esito.stato).toBe('nessuno');
    expect(esito.nominato).toBe(true);
    expect(esito.lavoro).toBeNull();
    expect(messaggioSceltaLavoroOre(esito)).toMatch(/Non trovo un lavoro/);
  });

  it('lavoro di domani nominato e unico viene scelto', () => {
    const lavori = [
      { id: 'oggi', nome: 'Potatura', dataInizio: OGGI },
      { id: 'domani', nome: 'Ripristino pali', dataInizio: '2026-10-09' },
    ];
    const esito = risolviLavoroDaTesto('sul ripristino pali', lavori, { oggiIso: OGGI });
    expect(esito.stato).toBe('unico');
    expect(esito.lavoro.id).toBe('domani');
  });

  it('lavoro di domani non nominato non viene mai scelto', () => {
    const lavori = [
      { id: 'domani', nome: 'Trinciatura Vigna di Sant\'Albino (ripresa)', dataInizio: '2026-10-13' },
    ];
    const esito = risolviLavoroDaTesto('dalle 17:00 alle 17:30 oggi nessuna pausa', lavori, { oggiIso: OGGI });
    expect(esito.stato).toBe('nessuno');
    expect(esito.lavoro).toBeNull();
    expect(esito.nominato).toBe(false);
  });

  const FRASE_RITEST = 'segnami dalle 17:00 alle 17:30 oggi sul ripristino pali, nessuna pausa';

  function listaRitest(dataSecondo, dataQuarto) {
    return [
      { id: 'tr', nome: 'Trinciatura Vigna di Sant\'Albino (ripresa)', dataInizio: '2026-10-13' },
      { id: 'grazie', nome: 'Ripristino pali Grazie (ripresa)', dataInizio: dataSecondo },
      { id: 'man', nome: 'Manutenzione', dataInizio: '2026-10-09' },
      { id: 'oggi', nome: 'Ripristino pali', dataInizio: dataQuarto },
    ];
  }

  it('a parità di nome sceglie il Ripristino di oggi, mai la Trinciatura', () => {
    const esito = risolviLavoroDaTesto(FRASE_RITEST, listaRitest('2026-10-10', OGGI), { oggiIso: OGGI });
    expect(esito.stato).toBe('unico');
    expect(esito.lavoro.id).toBe('oggi');
    expect(esito.lavoro.id).not.toBe('tr');
  });

  it('due Ripristino pali entrambi di oggi restano ambigui', () => {
    const due = [
      { id: 'a', nome: 'Ripristino pali Grazie (ripresa)', dataInizio: OGGI },
      { id: 'b', nome: 'Ripristino pali', dataInizio: OGGI },
    ];
    const esito = risolviLavoroDaTesto(FRASE_RITEST, due, { oggiIso: OGGI });
    expect(esito.stato).toBe('ambiguo');
    expect(esito.lavoro).toBeNull();
    expect(esito.candidati.map((l) => l.id).sort()).toEqual(['a', 'b']);
  });

  it('due Ripristino pali nessuno di oggi: ambiguo, mai il primo della lista', () => {
    const esito = risolviLavoroDaTesto(FRASE_RITEST, listaRitest('2026-10-10', '2026-10-13'), { oggiIso: OGGI });
    expect(esito.stato).toBe('ambiguo');
    expect(esito.lavoro).toBeNull();
    expect(esito.candidati.map((l) => l.id)).not.toContain('tr');
    expect(esito.candidati.map((l) => l.id).sort()).toEqual(['grazie', 'oggi']);
  });

  it('due Ripristino pali senza data non contano come oggi', () => {
    const due = [
      { id: 'a', nome: 'Ripristino pali Grazie (ripresa)' },
      { id: 'b', nome: 'Ripristino pali' },
    ];
    const esito = risolviLavoroDaTesto('sul ripristino pali', due, { oggiIso: OGGI });
    expect(esito.stato).toBe('ambiguo');
    expect(esito.lavoro).toBeNull();
    expect(eDiOggi(due[0], OGGI)).toBe(false);
    expect(eDiOggi(due[1], OGGI)).toBe(false);
  });

  it('senza lavori di oggi il messaggio elenca i disponibili', () => {
    const lavori = [
      { id: 'a', nome: 'Potatura domani', dataInizio: '2026-10-09' },
    ];
    const esito = risolviLavoroDaTesto('sul raccolto delle olive', lavori, { oggiIso: OGGI });
    expect(messaggioSceltaLavoroOre(esito)).toMatch(/I lavori disponibili sono/);
    expect(messaggioSceltaLavoroOre(esito)).not.toMatch(/I lavori di oggi sono/);
  });

  it('Tutto pronto senza il nome del lavoro non è accettabile', () => {
    const testo = 'Tutto pronto: dalle 17:00 alle 17:30, pausa 0 min. Vuoi salvare?';
    expect(testoRiepilogoHaLavoro(testo, '')).toBe(false);
    expect(testoRiepilogoHaLavoro(testo, 'Ripristino pali')).toBe(false);
    expect(testoRiepilogoHaLavoro('Tutto pronto: Ripristino pali, dalle 17:00 alle 17:30.', 'Ripristino pali')).toBe(true);
    expect(testoRiepilogoHaLavoro('Quanti minuti di pausa?', 'Ripristino pali')).toBe(true);
  });

  it('la sovrapposizione chiede anche il lavoro se non è uno solo', () => {
    const avviso = 'Dalle 10:00 alle 11:00 ti sovrapponi al turno 09:00–12:00 su «altro». Il primo orario libero di 1 ora è dalle 12:00 alle 13:00. Va bene?';
    const esito = {
      stato: 'ambiguo',
      candidati: [
        { id: 'a', nome: 'Ripristino pali Grazie (ripresa)' },
        { id: 'b', nome: 'Ripristino pali' },
      ],
    };
    const msg = unisciAvvisoSovrapposizioneELavoro(avviso, esito);
    expect(msg).toMatch(/Va bene\?/);
    expect(msg).toMatch(/E su quale lavoro: Ripristino pali Grazie \(ripresa\) o Ripristino pali\?/);
  });

  it('il refuso «daklle / aslle» non è un nome di lavoro', () => {
    const esito = risolviLavoroDaTesto('daklle 6 aslle 18', lista, { oggiIso: OGGI });
    expect(esito.stato).toBe('nessuno');
    expect(esito.nominato).toBe(false);
  });

  function listaRitestSospesi() {
    return [
      { id: 'tr-rip', nome: 'Trinciatura vigna (ripresa)', tipoLavoro: 'Trinciatura', dataInizio: '2026-10-13', stato: 'assegnato', ripresaDaLavoroId: 'tr-sosp' },
      { id: 'rip-rip', nome: 'Ripristino pali Grazie (ripresa)', dataInizio: '2026-10-10', stato: 'assegnato', ripresaDaLavoroId: 'rip-sosp' },
      { id: 'man', nome: 'Manutenzione attrezzi', dataInizio: '2026-10-09', stato: 'assegnato' },
      { id: 'rip-sosp', nome: 'Ripristino pali', dataInizio: '2026-10-08', stato: 'sospeso' },
      { id: 'tr-sosp', nome: 'Trinciatura vigna', dataInizio: '2026-10-07', stato: 'sospeso' },
    ];
  }

  it('«sul ripristino pali» con il sospeso di oggi non è unico e propone la ripresa', () => {
    const esito = risolviLavoroDaTesto(FRASE_RITEST, listaRitestSospesi(), { oggiIso: OGGI });
    expect(esito.stato).toBe('sospeso');
    expect(esito.lavoro).toBeNull();
    expect(esito.lavoroSospeso.id).toBe('rip-sosp');
    expect((esito.candidati || []).map((l) => l.id)).not.toContain('tr-rip');
    expect((esito.candidati || [])[0].id).toBe('rip-rip');
    const msg = messaggioSceltaLavoroOre(esito);
    expect(msg).toMatch(/sospeso/i);
    expect(msg).toMatch(/Ripristino pali \(08\/10\)/);
    expect(msg).toMatch(/Ripristino pali Grazie \(ripresa\)/);
    expect(msg).not.toMatch(/Tutto pronto/i);
    expect(msg).not.toMatch(/Trinciatura/i);
  });

  it('«sul ripristino pali grazie» sceglie la ripresa nominata', () => {
    const esito = risolviLavoroDaTesto('segnami dalle 17:00 alle 17:30 oggi sul ripristino pali grazie, nessuna pausa', listaRitestSospesi(), { oggiIso: OGGI });
    expect(esito.stato).toBe('unico');
    expect(esito.lavoro.id).toBe('rip-rip');
  });

  it('due Ripristino pali segnabili, uno di oggi: unico su quello di oggi', () => {
    const due = [
      { id: 'altro', nome: 'Ripristino pali Grazie (ripresa)', dataInizio: '2026-10-10', stato: 'assegnato' },
      { id: 'oggi', nome: 'Ripristino pali', dataInizio: OGGI, stato: 'assegnato' },
    ];
    const esito = risolviLavoroDaTesto(FRASE_RITEST, due, { oggiIso: OGGI });
    expect(esito.stato).toBe('unico');
    expect(esito.lavoro.id).toBe('oggi');
  });

  it('sospeso senza ripresa e senza altri abbinamenti chiede su quale lavoro', () => {
    const solo = [
      { id: 's', nome: 'Ripristino pali', dataInizio: '2026-10-07', stato: 'sospeso' },
      { id: 'm', nome: 'Manutenzione attrezzi', dataInizio: '2026-10-09', stato: 'assegnato' },
    ];
    const esito = risolviLavoroDaTesto('sul ripristino pali', solo, { oggiIso: OGGI });
    expect(esito.stato).toBe('sospeso');
    expect(esito.candidati).toEqual([]);
    expect(messaggioSceltaLavoroOre(esito)).toMatch(/Su quale lavoro segno le ore\?/);
    expect(messaggioSceltaLavoroOre(esito)).toMatch(/sospeso/i);
  });

  it('il filtro sostituisce Tutto pronto senza nome e lascia quello con il nome', () => {
    const testoRitest = 'Tutto pronto: dalle 17:00 alle 17:30, pausa 0 min. Vuoi salvare? Scrivi «sì» o «salva».';
    const senza = riepilogoSegnaOreAmmesso({
      esito: { stato: 'sospeso', lavoro: null },
      nomeLavoro: '',
      testo: testoRitest,
      domanda: 'Su quale lavoro segno le ore?',
    });
    expect(senza.ammesso).toBe(false);
    expect(senza.testo).toBe('Su quale lavoro segno le ore?');
    expect(senza.testo).not.toMatch(/Tutto pronto/i);
    const conNomeSenzaData = 'Tutto pronto: Ripristino pali, dalle 17:00 alle 17:30, pausa 0 min, Fiat e Berti. Vuoi salvare? Scrivi «sì» o «salva».';
    const senzaData = riepilogoSegnaOreAmmesso({
      esito: { stato: 'unico', lavoro: { id: 'rip', nome: 'Ripristino pali' } },
      nomeLavoro: 'Ripristino pali',
      testo: conNomeSenzaData,
      domanda: 'Su quale lavoro segno le ore?',
    });
    expect(senzaData.ammesso).toBe(false);
    expect(senzaData.testo).toBe('Su quale lavoro segno le ore?');
    const conData = 'Tutto pronto: Ripristino pali, oggi 08/10, dalle 17:00 alle 17:30, pausa 0 min, Fiat e Berti. Vuoi salvare? Scrivi «sì» o «salva».';
    const con = riepilogoSegnaOreAmmesso({
      esito: { stato: 'unico', lavoro: { id: 'rip', nome: 'Ripristino pali' } },
      nomeLavoro: 'Ripristino pali',
      testo: conData,
      domanda: 'Su quale lavoro segno le ore?',
    });
    expect(con.ammesso).toBe(true);
    expect(con.testo).toBe(conData);
    const riscritto = riepilogoSegnaOreAmmesso({
      esito: { stato: 'unico', lavoro: { id: 'rip', nome: 'Ripristino pali' } },
      nomeLavoro: 'Ripristino pali',
      testo: conNomeSenzaData,
      dataTesto: 'oggi 09/10',
      domanda: 'Su quale lavoro segno le ore?',
    });
    expect(riscritto.ammesso).toBe(true);
    expect(riscritto.testo).toContain('oggi 09/10');
    expect(riscritto.testo).toContain('Ripristino pali');
  });

  it('il filtro rifiuta Tutto pronto se mancano inizio o fine', () => {
    const testo = 'Tutto pronto: Ripristino pali, oggi 08/10. Vuoi salvare? Scrivi «sì» o «salva».';
    const senzaOrari = riepilogoSegnaOreAmmesso({
      esito: { stato: 'unico', lavoro: { id: 'rip', nome: 'Ripristino pali' } },
      nomeLavoro: 'Ripristino pali',
      testo,
      dataTesto: 'oggi 08/10',
      domanda: 'Su quale lavoro segno le ore?',
      startVal: '',
      endVal: '',
    });
    expect(senzaOrari.ammesso).toBe(false);
    expect(senzaOrari.testo).not.toMatch(/Vuoi salvare/i);
    const soloInizio = riepilogoSegnaOreAmmesso({
      esito: { stato: 'unico', lavoro: { id: 'rip', nome: 'Ripristino pali' } },
      nomeLavoro: 'Ripristino pali',
      testo,
      dataTesto: 'oggi 08/10',
      domanda: 'Su quale lavoro segno le ore?',
      startVal: '07:00',
      endVal: '',
    });
    expect(soloInizio.ammesso).toBe(false);
    const conOrari = riepilogoSegnaOreAmmesso({
      esito: { stato: 'unico', lavoro: { id: 'rip', nome: 'Ripristino pali' } },
      nomeLavoro: 'Ripristino pali',
      testo: 'Tutto pronto: Ripristino pali, oggi 08/10, dalle 07:00 alle 09:00, pausa 0 min. Vuoi salvare? Scrivi «sì» o «salva».',
      dataTesto: 'oggi 08/10',
      domanda: 'Su quale lavoro segno le ore?',
      startVal: '07:00',
      endVal: '09:00',
    });
    expect(conOrari.ammesso).toBe(true);
  });

  it('ogni richiesta ha la sua data e il riepilogo la dice', () => {
    const oggi = '2026-10-09';
    const ieriPoiOggi = risolviDataSegnaOre({
      testoNuovo: 'segnami dalle 06:00 alle 06:30 oggi sulla manutenzione',
      turniPrecedenti: ['segnami ieri sul ripristino pali'],
      oggiIso: oggi,
    });
    expect(ieriPoiOggi).toEqual({ iso: '2026-10-09', fonte: 'esplicita' });

    const senzaData = risolviDataSegnaOre({
      testoNuovo: 'segnami dalle 6 alle 6:30 sulla manutenzione',
      turniPrecedenti: ['ieri'],
      oggiIso: oggi,
    });
    expect(senzaData).toEqual({ iso: '2026-10-09', fonte: 'oggi_default' });

    const pausa = risolviDataSegnaOre({
      testoNuovo: '30',
      turniPrecedenti: ['segnami dalle 7 alle 12 ieri'],
      oggiIso: oggi,
      inAttesaDi: { tipo: 'pausa' },
    });
    expect(pausa).toEqual({ iso: '2026-10-08', fonte: 'continua' });

    expect(risolviDataSegnaOre({ testoNuovo: '07/10', oggiIso: oggi }).iso).toBe('2026-10-07');
    expect(risolviDataSegnaOre({ testoNuovo: '15/10', oggiIso: oggi }).iso).toBe(oggi);
    expect(risolviDataSegnaOre({ testoNuovo: '15/10', oggiIso: oggi }).iso).not.toBe('2026-10-15');

    expect(etichettaDataRiepilogoOre('2026-10-09', oggi)).toBe('oggi 09/10');
    expect(etichettaDataRiepilogoOre('2026-10-08', oggi)).toBe('ieri 08/10');
    expect(etichettaDataRiepilogoOre('2026-10-07', oggi)).toBe('il 07/10');
  });

  it('la scelta in pagina senza nome non è un lavoro unico', () => {
    expect(lavoroDaSceltaUi('abc', null, '')).toBeNull();
    expect(lavoroDaSceltaUi('abc', { id: 'abc', nome: '' }, 'Seleziona lavoro...')).toBeNull();
    const ok = lavoroDaSceltaUi('abc', null, 'Ripristino pali');
    expect(ok.id).toBe('abc');
    expect(ok.nome).toBe('Ripristino pali');
  });

  it('il select non ripiega sulla prima opzione', () => {
    const opzioni = [
      { value: '', text: 'Seleziona lavoro...' },
      { value: 'tr', text: 'Trinciatura Vigna di Sant\'Albino (ripresa)' },
      { value: 'rip', text: 'Ripristino pali' },
    ];
    expect(risolviValoreSelectLavoro('rip', opzioni)).toBe('rip');
    expect(risolviValoreSelectLavoro('qualcosa che non c\'è', opzioni)).toBeNull();
    expect(risolviValoreSelectLavoro('ripristino pali', opzioni)).toBe('rip');
  });
});

describe('abbinamento ragionevole (2026-10-09)', () => {
  const OGGI_MATCH = '2026-10-09';

  it('un lavoro nominato assente e un sospeso non pertinente non vengono proposti', () => {
    const lavori = [
      {
        id: 'tr',
        nome: 'Trinciatura Vigna di Sant\'Albino (ripresa)',
        tipoLavoro: 'manutenzione',
        stato: 'sospeso',
        dataInizio: '2026-10-07',
      },
      {
        id: 'pot',
        nome: 'Potatura verde',
        tipoLavoro: 'Potatura',
        stato: 'assegnato',
        dataInizio: OGGI_MATCH,
      },
    ];
    const esito = risolviLavoroDaTesto('manutenzione attrezzi potatura', lavori, { oggiIso: OGGI_MATCH });
    expect(esito.stato).toBe('nessuno');
    expect(esito.nominato).toBe(true);
    expect(esito.lavoro).toBeNull();
    expect(esito.lavoroSospeso).toBeUndefined();
    expect(esito.candidati.map((l) => l.id)).toEqual(['pot']);
    const msg = messaggioSceltaLavoroOre(esito);
    expect(msg).toMatch(/Non trovo un lavoro attivo con questo nome/);
    expect(msg).toMatch(/Potatura verde/);
    expect(msg).toMatch(/I lavori di oggi sono/);
    expect(msg).not.toMatch(/sospeso/i);
    expect(msg).not.toMatch(/Trinciatura/);
    expect(copertura(['manutenzione', 'attrezzi', 'potatura'], lavori[0])).toBeCloseTo(1 / 3);
    expect(abbinamentoRagionevole(['manutenzione', 'attrezzi', 'potatura'], lavori[0])).toBe(false);
  });

  it('un sospeso nominato con almeno due parole nel nome resta sospeso', () => {
    const lavori = [
      {
        id: 'tr',
        nome: 'Trinciatura Vigna di Sant\'Albino (ripresa)',
        stato: 'sospeso',
        dataInizio: '2026-10-07',
      },
      {
        id: 'pot',
        nome: 'Potatura verde',
        stato: 'assegnato',
        dataInizio: OGGI_MATCH,
      },
    ];
    const esito = risolviLavoroDaTesto('sulla trinciatura vigna', lavori, { oggiIso: OGGI_MATCH });
    expect(esito.stato).toBe('sospeso');
    expect(esito.lavoroSospeso.id).toBe('tr');
    const msg = messaggioSceltaLavoroOre(esito);
    expect(msg).toMatch(/è sospeso/);
    expect(msg).toMatch(/Trinciatura/);
  });

  it('un token debole su un segnabile, con tre parole, non è unico', () => {
    const lavori = [
      {
        id: 'm',
        nome: 'Controllo serre',
        tipoLavoro: 'manutenzione',
        stato: 'assegnato',
        dataInizio: OGGI_MATCH,
      },
    ];
    const tokens = ['manutenzione', 'attrezzi', 'potatura'];
    expect(abbinamentoRagionevole(tokens, lavori[0])).toBe(false);
    const esito = risolviLavoroDaTesto('manutenzione attrezzi potatura', lavori, { oggiIso: OGGI_MATCH });
    expect(esito.stato).not.toBe('unico');
    expect(esito.stato).toBe('nessuno');
    expect(esito.nominato).toBe(true);
    expect(messaggioSceltaLavoroOre(esito)).toMatch(/Non trovo un lavoro attivo/);
  });
});

describe('token #numero e richiesta ore nuova', () => {
  it('tiene #239 tra i token significativi', () => {
    const tokens = tokenLavoroSignificativi('PROVA sostituto #239');
    expect(tokens).toContain('#239');
    expect(tokens).toContain('prova');
    expect(tokens).toContain('sostituto');
  });

  it('«fino» non è refuso: resta fuori dai token ma non blocca il nome', () => {
    const tokens = tokenLavoroSignificativi('segna ore su potatura fino alle 12');
    expect(tokens).toContain('potatura');
    expect(tokens).not.toContain('fine');
  });

  it('#239 nel nome (id casuali): ieri batte #252 di oggi', () => {
    const lavori = [
      { id: 'x7k2m9ab', nome: 'PROVA sostituto #239', stato: 'assegnato', dataInizio: '2026-10-07' },
      { id: 'p4q8n1cd', nome: 'PROVA sostituto #252', stato: 'assegnato', dataInizio: OGGI },
    ];
    const esito = risolviLavoroDaTesto('segna 2 ore su PROVA sostituto #239', lavori, { oggiIso: OGGI });
    expect(esito.stato).toBe('unico');
    expect(esito.lavoro.id).toBe('x7k2m9ab');
    expect(esito.lavoro.id).not.toBe('p4q8n1cd');
  });

  it('#239 nel nome: entrambi di ieri → unico su #239', () => {
    const lavori = [
      { id: 'aa11bb22', nome: 'PROVA sostituto #239', stato: 'assegnato', dataInizio: '2026-10-07' },
      { id: 'cc33dd44', nome: 'PROVA sostituto #252', stato: 'assegnato', dataInizio: '2026-10-07' },
    ];
    const esito = risolviLavoroDaTesto('segna 2 ore su PROVA sostituto #239', lavori, { oggiIso: OGGI });
    expect(esito.stato).toBe('unico');
    expect(esito.lavoro.id).toBe('aa11bb22');
  });

  it('senza #numero e nomi simili → ambiguo, mai nessuno', () => {
    const lavori = [
      { id: 'ee55ff66', nome: 'PROVA sostituto #239', stato: 'assegnato', dataInizio: OGGI },
      { id: 'gg77hh88', nome: 'PROVA sostituto #252', stato: 'assegnato', dataInizio: OGGI },
    ];
    const esito = risolviLavoroDaTesto('segna 2 ore su PROVA sostituto', lavori, { oggiIso: OGGI });
    expect(esito.stato).toBe('ambiguo');
    expect(esito.lavoro).toBeNull();
    expect(messaggioSceltaLavoroOre(esito)).toMatch(/Su quale lavoro/);
    expect(messaggioSceltaLavoroOre(esito)).not.toMatch(/Non trovo/);
  });

  it('id numerico uguale al #nome non basta senza # nel nome', () => {
    const lavori = [
      { id: '239', nome: 'PROVA sostituto', stato: 'assegnato', dataInizio: OGGI },
      { id: '252', nome: 'Altro lavoro', stato: 'assegnato', dataInizio: OGGI },
    ];
    const esito = risolviLavoroDaTesto('segna 2 ore su #239', lavori, { oggiIso: OGGI });
    expect(esito.stato).not.toBe('unico');
  });

  it('«segna ore su X fino alle 12» è richiesta ore nuova', () => {
    expect(eRichiestaOreNuova('segna ore su potatura fino alle 12')).toBe(true);
    expect(eRichiestaOreNuova('segna ore sulla potatura')).toBe(true);
  });

  it('04f: nome esatto «PROVA primo giorno #252» vince su omonimo #252', () => {
    const lavori = [
      { id: 'a1b2c3d4', nome: 'PROVA primo giorno #252', stato: 'assegnato', dataInizio: OGGI },
      { id: 'e5f6g7h8', nome: 'PROVA sostituto #252', stato: 'assegnato', dataInizio: OGGI },
    ];
    const frase = 'segna 2 ore su PROVA primo giorno #252';
    expect(estraiTestoNomeDopoSegnaOreSu(frase)).toBe('PROVA primo giorno #252');
    expect(normalizzaNomeLavoroConfronto('  PROVA   primo giorno #252 ')).toBe('prova primo giorno #252');
    const esito = risolviLavoroDaTesto(frase, lavori, { oggiIso: OGGI });
    expect(esito.stato).toBe('unico');
    expect(esito.lavoro.id).toBe('a1b2c3d4');
    expect(esito.lavoro.id).not.toBe('e5f6g7h8');
  });

  it('04f: solo il nome esatto (risposta a «Su quale lavoro?») sceglie lo stesso lavoro', () => {
    const lavori = [
      { id: 'zz11yy22', nome: 'PROVA primo giorno #252', stato: 'assegnato', dataInizio: OGGI },
      { id: 'ww33xx44', nome: 'PROVA sostituto #252', stato: 'assegnato', dataInizio: OGGI },
    ];
    const esito = risolviLavoroDaTesto('PROVA primo giorno #252', lavori, { oggiIso: OGGI });
    expect(esito.stato).toBe('unico');
    expect(esito.lavoro.id).toBe('zz11yy22');
  });

  it('04f: «segna 2 ore su PROVA #252» resta ambiguo', () => {
    const lavori = [
      { id: 'mm55nn66', nome: 'PROVA primo giorno #252', stato: 'assegnato', dataInizio: OGGI },
      { id: 'oo77pp88', nome: 'PROVA sostituto #252', stato: 'assegnato', dataInizio: OGGI },
    ];
    const esito = risolviLavoroDaTesto('segna 2 ore su PROVA #252', lavori, { oggiIso: OGGI });
    expect(esito.stato).toBe('ambiguo');
    expect(esito.lavoro).toBeNull();
    expect(messaggioSceltaLavoroOre(esito)).toMatch(/Su quale lavoro/);
  });

  it('04f: «primo» non è refuso di «prima»', () => {
    const tokens = tokenLavoroSignificativi('segna 2 ore su PROVA primo giorno #252');
    expect(tokens).toContain('primo');
    expect(tokens).toContain('giorno');
    expect(tokens).toContain('#252');
  });
});

describe('decidiUscitaSegnaOre (T-FLOW-029 / #593 ordine)', () => {
  const stateVuoto = { dateVal: '', startVal: '', endVal: '', lavoroVal: '', pauseVal: '' };
  const domandaSospeso =
    'Ripristino pali e2e029 (05/12) è sospeso: non ci segno ore. Su quale lavoro segno le ore?';
  const testoTuttoPronto =
    'Tutto pronto: dalle 17:00 alle 17:30, oggi 09/10, pausa 0 min. Vuoi salvare? Scrivi «sì» o «salva».';

  it('T-FLOW-029: form vuoto + lavoro sospeso + «Tutto pronto» → domanda sospeso, non «Mi servono»', () => {
    const out = decidiUscitaSegnaOre({
      testo: testoTuttoPronto,
      state: stateVuoto,
      stato: 'sospeso',
      esito: { stato: 'sospeso', nominato: true },
      domanda: domandaSospeso,
    });
    expect(out.azione).toBe('domanda-lavoro');
    expect(out.testo).toMatch(/sospeso|Su quale lavoro/i);
    expect(out.testo).not.toMatch(/Mi servono/i);
    expect(out.testo).not.toMatch(/Tutto pronto/i);
  });

  it('solo «Vuoi salvare?» + lavoro sospeso + DOM vuoto → domanda lavoro', () => {
    const out = decidiUscitaSegnaOre({
      testo: 'Vuoi salvare? Scrivi «sì» o «salva».',
      state: stateVuoto,
      stato: 'sospeso',
      esito: { stato: 'sospeso', nominato: true },
      domanda: domandaSospeso,
    });
    expect(out.azione).toBe('domanda-lavoro');
    expect(out.testo).toMatch(/sospeso|Su quale lavoro/i);
  });

  it('lavoro unico + DOM senza inizio/fine + «Vuoi salvare?» → mancano-campi (#593)', () => {
    const out = decidiUscitaSegnaOre({
      testo: 'Vuoi salvare? Scrivi «sì» o «salva».',
      state: { ...stateVuoto, lavoroVal: 'rip-1' },
      stato: 'unico',
      esito: { stato: 'unico', nominato: true },
      domanda: 'Su quale lavoro segno le ore?',
    });
    expect(out.azione).toBe('mancano-campi');
  });

  it('lavoro ambiguo + DOM vuoto → domanda-lavoro', () => {
    const out = decidiUscitaSegnaOre({
      testo: testoTuttoPronto,
      state: stateVuoto,
      stato: 'ambiguo',
      esito: { stato: 'ambiguo', nominato: true },
      domanda: 'Su quale lavoro? Ho trovato: Ripristino pali A, Ripristino pali B. Dimmi il nome.',
    });
    expect(out.azione).toBe('domanda-lavoro');
    expect(out.testo).toMatch(/Su quale lavoro\? Ho trovato:/i);
  });

  it('lavoro unico con orari completi nel DOM → riepilogo «Tutto pronto»', () => {
    const testo =
      'Tutto pronto: Ripristino pali, oggi 08/10, dalle 07:00 alle 09:00, pausa 0 min. Vuoi salvare? Scrivi «sì» o «salva».';
    const out = decidiUscitaSegnaOre({
      testo,
      state: {
        dateVal: '2026-10-08',
        startVal: '07:00',
        endVal: '09:00',
        lavoroVal: 'rip-1',
        pauseVal: '0',
      },
      stato: 'unico',
      esito: { stato: 'unico', nominato: true },
      domanda: 'Su quale lavoro segno le ore?',
    });
    expect(out.azione).toBe('riepilogo');
    expect(out.testo).toMatch(/Tutto pronto/i);
  });

  it('frase e2e029 su sospeso+ripresa → stato sospeso, candidato = ripresa', () => {
    const oggi = '2026-12-05';
    const lavori = [
      {
        id: 'rip-sosp',
        nome: 'Ripristino pali e2e029',
        dataInizio: oggi,
        stato: 'sospeso',
      },
      {
        id: 'rip-rip',
        nome: 'Ripristino pali Grazie e2e029',
        dataInizio: '2026-12-07',
        stato: 'assegnato',
        ripresaDaLavoroId: 'rip-sosp',
      },
    ];
    const esito = risolviLavoroDaTesto(
      'segnami dalle 23:15 alle 23:45 oggi sul ripristino pali, nessuna pausa',
      lavori,
      { oggiIso: oggi }
    );
    expect(esito.stato).toBe('sospeso');
    expect(esito.lavoroSospeso.id).toBe('rip-sosp');
    expect((esito.candidati || [])[0].id).toBe('rip-rip');
  });
});

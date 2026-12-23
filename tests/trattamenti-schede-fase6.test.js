/**
 * Fase 6 — schede etichetta e sorgenti.
 * I casi con interruttore spento passano gatingAttivo: false.
 * @vitest-environment jsdom
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AVVISO_ETICHETTA_FA_FEDE } from '../shared/js/registro-trattamenti-fonte.js';
import { preparaEtichetta } from '../shared/js/registro-trattamenti-etichetta.js';
import { htmlMetaRegistro } from '../shared/js/registro-trattamenti-form.js';
import { aggiornaSezioneMiscelaLavoro } from '../shared/js/registro-trattamenti-lavoro.js';
import {
  MODULO_TRATTAMENTI_GATING_ATTIVO,
  MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA,
  isModuloTrattamentiAttivoAsync,
  leggiSchedaTrattamentiDisponibile,
  leggiSchedaTrattamentiDisponibileAsync,
  schedeEtichettaVisibili,
  schedeEtichettaVisibiliAsync
} from '../shared/js/modulo-trattamenti-gate.js';
import {
  SCHEMA_SCHEDA_ETICHETTA,
  contieneRiferimentoFile,
  normalizzaInserimentoAzienda,
  normalizzaSchedaEtichetta,
  proiettaSchedaSuValori11,
  validaSchedaEtichetta
} from '../shared/js/scheda-etichetta-contratto.js';
import {
  CONDIVISIONE_ETICHETTE_TRA_AZIENDE_ATTIVA,
  ID_FORNITORE_ESTERNO,
  ID_OPENDATA_MINISTERO,
  ORDINE_SORGENTI_DEFAULT,
  SCRITTURA_SCHEDE_ETICHETTA_PUBBLICATA,
  accessoCollezioneEtichette,
  creaSorgenteFornitoreEsterno,
  preparaScritturaSchedaAzienda,
  registraSorgente,
  registroSorgentiPredefinito,
  risolviSchedaEtichetta
} from '../shared/js/scheda-etichetta-sorgenti.js';
import {
  TESTI_SCHEDA_ETICHETTA,
  htmlSezioneSchede,
  montaSchedeEtichetta,
  schedaCorrispondeRicerca
} from '../modules/trattamenti/js/schede-etichetta-pagina.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lettaIl = '2026-12-13T10:00:00.000Z';
const spento = { gatingAttivo: false };
const accesoSenza = { gatingAttivo: true, tenant: { modules: [], moduleTrials: {} } };
const accesoCon = { gatingAttivo: true, tenant: { modules: ['trattamenti'], moduleTrials: {} } };

function leggi(rel) {
  return readFileSync(path.join(root, rel), 'utf8');
}

function schedaSporca() {
  return {
    schema: 'GFV valori etichetta 1.1',
    numero_registrazione: '99',
    nome_prodotto: 'PROVA',
    titolare: 'Ditta',
    data_etichetta: '01/02/2026',
    file_pdf: 'etichette/prova.pdf',
    url_etichetta: 'https://example.test/files/prova.pdf',
    percorso: '/archivio/prova.pdf',
    righe: [{
      coltura: 'VITE',
      colture: ['vite'],
      avversita: 'Oidio',
      dose_ha: [{ min: 1, max: 2, unita: 'l/ha', citazione: '1-2 l/ha', pagina: 4 }],
      dose_hl: [{ min: 100, max: 100, unita: 'ml/hl' }],
      carenza: [{ giorni: 21 }],
      intervallo_giorni: [{ min: 7, max: 10 }],
      max_trattamenti: [{ numero: 3, periodo: 'anno' }],
      dose_consigliata: { min: 1, max: 1 }
    }]
  };
}

describe('gate Fase 6', () => {
  it('interruttore acceso e retrocompatibilità spenta', () => {
    expect(MODULO_TRATTAMENTI_GATING_ATTIVO).toBe(true);
    expect(MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA).toBe(false);
  });

  it('interruttore spento: nessuna gestione schede, Leggi scheda resta disponibile', async () => {
    expect(schedeEtichettaVisibili(null, new Date(), spento)).toBe(false);
    expect(schedeEtichettaVisibili({ modules: ['trattamenti'] }, new Date(), spento)).toBe(false);
    expect(leggiSchedaTrattamentiDisponibile(null, new Date(), spento)).toBe(true);
    expect(leggiSchedaTrattamentiDisponibile({ modules: [] }, new Date(), spento)).toBe(true);
    expect(await schedeEtichettaVisibiliAsync(spento)).toBe(false);
    expect(await leggiSchedaTrattamentiDisponibileAsync(spento)).toBe(true);
    expect(htmlMetaRegistro({ avversita: 'Oidio' }, spento)).toContain('Leggi scheda');
    expect(leggi('modules/trattamenti/views/trattamenti-hub-standalone.html')).not.toContain('Schede etichetta');
    expect(leggi('modules/trattamenti/views/trattamenti-hub-standalone.html')).not.toContain('schede-etichetta');
  });

  it('acceso con modulo: gestione e Leggi scheda disponibili', async () => {
    expect(schedeEtichettaVisibili(accesoCon.tenant, new Date(), accesoCon)).toBe(true);
    expect(leggiSchedaTrattamentiDisponibile(accesoCon.tenant, new Date(), accesoCon)).toBe(true);
    expect(await schedeEtichettaVisibiliAsync(accesoCon)).toBe(true);
    expect(await leggiSchedaTrattamentiDisponibileAsync(accesoCon)).toBe(true);
    expect(htmlMetaRegistro({}, { categoria: 'trattamenti', ...accesoCon })).toContain('Leggi scheda');
  });

  it('acceso senza modulo: gestione e Leggi scheda non disponibili; le concimazioni no', async () => {
    expect(schedeEtichettaVisibili(accesoSenza.tenant, new Date(), accesoSenza)).toBe(false);
    expect(leggiSchedaTrattamentiDisponibile(accesoSenza.tenant, new Date(), accesoSenza)).toBe(false);
    expect(await schedeEtichettaVisibiliAsync(accesoSenza)).toBe(false);
    expect(await leggiSchedaTrattamentiDisponibileAsync(accesoSenza)).toBe(false);
    const senza = htmlMetaRegistro({}, { categoria: 'trattamenti', ...accesoSenza });
    expect(senza).not.toContain('Leggi scheda');
    const concimazione = htmlMetaRegistro({}, { categoria: 'concimazione', ...accesoSenza });
    expect(concimazione).toContain('Leggi scheda');
  });

  it('le pagine usano lo stato già letto: Leggi scheda segue il modulo senza ridare il tenant al helper', async () => {
    const conModulo = await isModuloTrattamentiAttivoAsync(accesoCon);
    const senzaModulo = await isModuloTrattamentiAttivoAsync(accesoSenza);
    const opzioniCon = { categoria: 'trattamenti', moduloAttivo: conModulo, gatingAttivo: true };
    const opzioniSenza = { categoria: 'trattamenti', moduloAttivo: senzaModulo, gatingAttivo: true };
    expect(opzioniCon.tenant).toBeUndefined();
    expect(opzioniSenza.tenant).toBeUndefined();
    expect(htmlMetaRegistro({ prodotto: 'Rame' }, opzioniCon)).toContain('Leggi scheda');
    expect(htmlMetaRegistro({ prodotto: 'Rame' }, opzioniSenza)).not.toContain('Leggi scheda');
    expect(htmlMetaRegistro({ prodotto: 'Rame' }, { categoria: 'trattamenti', moduloAttivo: false })).not.toContain('Leggi scheda');
    expect(htmlMetaRegistro({ prodotto: 'Rame' }, { categoria: 'trattamenti', moduloAttivo: false, ...spento })).toContain('Leggi scheda');

    expect(leggi('modules/orticole/js/trattamenti-page.js')).toContain(
      "registro.categoria === 'trattamenti' ? htmlMetaRegistro(row, { moduloAttivo: moduloTrattamentiAttivo })"
    );
    expect(leggi('modules/seminativo/js/trattamenti-page.js')).toContain(
      "registro.categoria === 'trattamenti' ? htmlMetaRegistro(row, { moduloAttivo: moduloTrattamentiAttivo })"
    );
    expect(leggi('shared/js/trattamenti-coltura-page.js')).toContain(
      'htmlMetaRegistro(r, { moduloAttivo: moduloTrattamentiAttivo })'
    );
    expect(leggi('modules/vigneto/js/trattamenti-page.js')).toContain('trattamenti-coltura-page.js');
    expect(leggi('modules/frutteto/js/trattamenti-page.js')).toContain('trattamenti-coltura-page.js');
    expect(leggi('shared/js/registro-trattamenti-lavoro.js')).not.toContain('leggiSchedaTrattamentiDisponibile');

    document.body.innerHTML = `
      <section id="lavoro-miscela-section" style="display:block">
        <button type="button" id="btn-leggi-scheda-miscela" class="btn-leggi-scheda">Leggi scheda</button>
        <button type="button" class="btn-leggi-scheda">Leggi scheda</button>
      </section>
      <select id="lavoro-tipo-lavoro"><option selected>Trattamento antiparassitario</option></select>
    `;
    aggiornaSezioneMiscelaLavoro({ gatingAttivo: true, tenant: accesoCon.tenant });
    document.querySelectorAll('.btn-leggi-scheda').forEach((btn) => {
      expect(btn.hidden).toBe(false);
    });
    aggiornaSezioneMiscelaLavoro({ gatingAttivo: true, tenant: accesoSenza.tenant });
    document.querySelectorAll('.btn-leggi-scheda').forEach((btn) => {
      expect(btn.hidden).toBe(true);
    });
    aggiornaSezioneMiscelaLavoro(spento);
    document.querySelectorAll('.btn-leggi-scheda').forEach((btn) => {
      expect(btn.hidden).toBe(false);
    });
  });
});

describe('contratto scheda', () => {
  it('normalizza GFV valori etichetta 1.1 e scarta PDF e percorsi', () => {
    const thiopron = JSON.parse(leggi('shared/data/fitofarmaci-etichette/per-registrazione/000013.json'));
    const daFile = normalizzaSchedaEtichetta(thiopron, { sorgente: 'opendata_ministero', lettaIl });
    expect(daFile.ok).toBe(true);
    expect(daFile.scheda.schema).toBe(SCHEMA_SCHEDA_ETICHETTA);
    expect(daFile.scheda.numeroRegistrazione).toBe('000013');
    expect(daFile.scheda.nomeProdotto).toBe('THIOPRON');
    expect(daFile.scheda.dataEtichetta).toBe('12/03/2025');
    expect(daFile.scheda.avviso).toBe(AVVISO_ETICHETTA_FA_FEDE);
    expect(daFile.scheda.righe.some((riga) => riga.colture.includes('vite') && riga.doseHa.length)).toBe(true);
    expect(contieneRiferimentoFile(daFile.scheda)).toBe(false);
    expect(JSON.stringify(daFile.scheda)).not.toMatch(/consigliat|\.pdf|file_pdf|url_etichetta/i);

    const esito = normalizzaSchedaEtichetta(schedaSporca(), { sorgente: 'opendata_ministero', lettaIl });
    expect(esito.ok).toBe(true);
    expect(esito.scheda.numeroRegistrazione).toBe('000099');
    expect(esito.scartati.some((voce) => voce.includes('file_pdf'))).toBe(true);
    expect(esito.scartati.some((voce) => voce.includes('url_etichetta'))).toBe(true);
    expect(esito.scartati.some((voce) => voce.includes('percorso'))).toBe(true);
    expect(esito.scartati.some((voce) => voce.includes('dose_consigliata'))).toBe(true);
    const piatto = JSON.stringify(esito.scheda);
    expect(piatto).not.toMatch(/\.pdf|https?:|file_pdf|url_etichetta|dose_consigliata|citazione/i);
    expect(contieneRiferimentoFile(esito.scheda)).toBe(false);
    expect(validaSchedaEtichetta(esito.scheda).ok).toBe(true);
    expect(esito.scheda.righe[0].doseHa).toEqual([{ min: 1, max: 2, unita: 'l/ha', condizione: '' }]);
    expect(esito.scheda.righe[0].carenza).toEqual([{ giorni: 21, nonNecessario: false }]);
    expect(esito.scheda.righe[0].maxTrattamenti).toEqual([{ numero: 3, periodo: 'anno' }]);
  });

  it('la proiezione 1.1 resta leggibile da preparaEtichetta, senza sorgente né file', () => {
    const thiopron = JSON.parse(leggi('shared/data/fitofarmaci-etichette/per-registrazione/000013.json'));
    const vocabolario = JSON.parse(leggi('shared/data/fitofarmaci-etichette/colture-vocabolario.json'));
    const esito = normalizzaSchedaEtichetta(thiopron, { sorgente: 'opendata_ministero', lettaIl });
    const proiettata = proiettaSchedaSuValori11(esito.scheda);
    expect(proiettata.schema).toBe('GFV valori etichetta 1.1');
    expect(proiettata).not.toHaveProperty('sorgente');
    expect(JSON.stringify(proiettata)).not.toMatch(/\.pdf|https?:/i);
    const vista = preparaEtichetta({ scheda: proiettata, coltura: 'vite', vocabolario });
    expect(vista.stato).toBe('pronto');
    expect(vista.avversita.length).toBeGreaterThan(0);
  });
});

describe('sorgenti', () => {
  it('risolve nell\'ordine, ignora la sorgente in errore e lascia spento il fornitore', async () => {
    const azienda = vi.fn(async () => {
      throw new Error('azienda giù');
    });
    const opendata = vi.fn(async () => normalizzaSchedaEtichetta(schedaSporca(), {
      sorgente: 'opendata_ministero',
      lettaIl
    }).scheda);
    const fornitoreLeggi = vi.fn(async () => {
      throw new Error('non deve partire');
    });
    const registro = new Map([
      ['etichetta_azienda', { id: 'etichetta_azienda', disponibile: () => true, leggiScheda: azienda }],
      ['opendata_ministero', { id: 'opendata_ministero', disponibile: () => true, leggiScheda: opendata }],
      [ID_FORNITORE_ESTERNO, creaSorgenteFornitoreEsterno({ traduci: fornitoreLeggi })]
    ]);
    const prima = await risolviSchedaEtichetta('99', {
      registro,
      ordine: ['etichetta_azienda', 'opendata_ministero', ID_FORNITORE_ESTERNO],
      lettaIl
    });
    expect(prima.errori.map((voce) => voce.id)).toEqual(['etichetta_azienda']);
    expect(prima.scheda.sorgente).toBe('opendata_ministero');
    expect(opendata).toHaveBeenCalledTimes(1);
    expect(fornitoreLeggi).not.toHaveBeenCalled();
    expect(registroSorgentiPredefinito().get(ID_FORNITORE_ESTERNO).disponibile()).toBe(false);

    const schedaAzienda = normalizzaInserimentoAzienda({
      ...schedaSporca(),
      confermataDallAzienda: true
    }, { lettaIl }).scheda;
    const schedaOpen = normalizzaSchedaEtichetta(schedaSporca(), {
      sorgente: 'opendata_ministero',
      lettaIl
    }).scheda;
    const leggiAzienda = vi.fn(async () => schedaAzienda);
    const leggiOpen = vi.fn(async () => schedaOpen);
    const registroOrdine = new Map([
      ['etichetta_azienda', { id: 'etichetta_azienda', disponibile: () => true, leggiScheda: leggiAzienda }],
      ['opendata_ministero', { id: 'opendata_ministero', disponibile: () => true, leggiScheda: leggiOpen }]
    ]);
    const openPrima = await risolviSchedaEtichetta('99', {
      registro: registroOrdine,
      ordine: ['opendata_ministero', 'etichetta_azienda']
    });
    expect(openPrima.scheda.sorgente).toBe('opendata_ministero');
    expect(leggiOpen).toHaveBeenCalledTimes(1);
    expect(leggiAzienda).not.toHaveBeenCalled();

    const aziendaPrima = await risolviSchedaEtichetta('99', {
      registro: registroOrdine,
      ordine: ['etichetta_azienda', 'opendata_ministero']
    });
    expect(aziendaPrima.scheda.sorgente).toBe('etichetta_azienda');
    expect(aziendaPrima.scheda.confermataDallAzienda).toBe(true);
    expect(leggiAzienda).toHaveBeenCalledTimes(1);
    expect(leggiOpen).toHaveBeenCalledTimes(1);
  });

  it('una sorgente finta si aggiunge senza cambiare il contratto', async () => {
    const finta = {
      id: 'sorgente_finta',
      disponibile: () => true,
      leggiScheda: async () => normalizzaSchedaEtichetta(schedaSporca(), {
        sorgente: 'sorgente_finta',
        lettaIl
      }).scheda
    };
    const esteso = registraSorgente(new Map(), finta, ['sorgente_finta']);
    const esito = await risolviSchedaEtichetta('99', esteso);
    expect(esito.scheda.schema).toBe(SCHEMA_SCHEDA_ETICHETTA);
    expect(esito.scheda.sorgente).toBe('sorgente_finta');
    expect(validaSchedaEtichetta(esito.scheda).ok).toBe(true);
    expect(ORDINE_SORGENTI_DEFAULT).toEqual(['etichetta_azienda', ID_OPENDATA_MINISTERO, ID_FORNITORE_ESTERNO]);
  });

  it('condivisione spenta e nessuna collezione globale letta o scritta', () => {
    expect(CONDIVISIONE_ETICHETTE_TRA_AZIENDE_ATTIVA).toBe(false);
    expect(SCRITTURA_SCHEDE_ETICHETTA_PUBBLICATA).toBe(true);
    expect(accessoCollezioneEtichette('schedeEtichetta')).toEqual({
      eseguita: false,
      motivo: 'collezione non privata'
    });
    expect(accessoCollezioneEtichette('etichetteCondivise/1').eseguita).toBe(false);
    const privata = accessoCollezioneEtichette('tenants/abc/schedeEtichetta/000099');
    expect(privata.eseguita).toBe(false);
    expect(privata.motivo).toBe('rules');
    const scrittura = preparaScritturaSchedaAzienda({
      ...schedaSporca(),
      confermataDallAzienda: true
    }, { lettaIl });
    expect(scrittura.consentita).toBe(false);
    expect(scrittura.motivo).toBe('rules');
    expect(scrittura.scheda.sorgente).toBe('etichetta_azienda');
    expect(scrittura.regolaProposta).toContain('tenants/{tenantId}/schedeEtichetta/{schedaId}');
    expect(normalizzaInserimentoAzienda(schedaSporca(), { lettaIl }).ok).toBe(false);

    const sorgenti = leggi('shared/js/scheda-etichetta-sorgenti.js');
    expect(sorgenti).not.toMatch(/getDocs|getDoc|setDoc|addDoc|collection\(|firebase-service/);
    const rules = leggi('firestore.rules');
    const dopoSchede = rules.split('match /tenants/{tenantId}/schedeEtichetta/{schedaId} {')[1];
    expect(dopoSchede).toBeTruthy();
    const bloccoSchede = dopoSchede.slice(0, dopoSchede.indexOf('\n    }'));
    expect(bloccoSchede).toContain('allow read: if isAuthenticated() && belongsToTenant(tenantId);');
    expect(bloccoSchede).toContain('allow create, update, delete: if isAuthenticated() && belongsToTenant(tenantId) && isManagerOrAdmin(tenantId);');
    const dopoProfili = rules.split('match /tenants/{tenantId}/profiliManodopera/{userId} {')[1];
    const bloccoProfili = dopoProfili.slice(0, dopoProfili.indexOf('\n    }'));
    expect(bloccoProfili).toContain('isManagerOrAdmin(tenantId) || request.auth.uid == userId');
    expect(leggi('storage.rules')).not.toContain('schedeEtichetta');
  });
});

describe('gestione schede e testi', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="hub-app"></div>';
  });

  it('i testi mostrati non dicono consigliato e riportano l\'avviso', () => {
    TESTI_SCHEDA_ETICHETTA.forEach((testo) => {
      expect(testo.toLowerCase()).not.toContain('consigliat');
    });
    expect(TESTI_SCHEDA_ETICHETTA).toContain(AVVISO_ETICHETTA_FA_FEDE);
    const html = htmlSezioneSchede({
      elenco: [{ numeroRegistrazione: '000099', nomeProdotto: 'PROVA', sorgente: 'opendata_ministero' }],
      dettaglio: normalizzaSchedaEtichetta(schedaSporca(), { sorgente: 'opendata_ministero', lettaIl }).scheda
    });
    expect(html).toContain(AVVISO_ETICHETTA_FA_FEDE);
    expect(html.toLowerCase()).not.toContain('consigliat');
    expect(html).not.toMatch(/\.pdf|https?:/i);
    expect(html).toContain('Dose per ettaro in etichetta');
    expect(html).toContain('Ministero della Salute');
  });

  it('interruttore spento: non monta e non carica', async () => {
    const carica = vi.fn(async () => []);
    const esito = await montaSchedeEtichetta(document, { ...spento, caricaElenco: carica });
    expect(esito).toEqual({ montata: false, caricato: false });
    expect(carica).not.toHaveBeenCalled();
    expect(document.getElementById('schede-etichetta')).toBeNull();
  });

  it('acceso con modulo: elenco, sorgente e valori; acceso senza modulo no', async () => {
    const carica = vi.fn(async () => ([
      { numeroRegistrazione: '000099', nomeProdotto: 'PROVA', sorgente: 'opendata_ministero' }
    ]));
    const scheda = normalizzaSchedaEtichetta(schedaSporca(), { sorgente: 'opendata_ministero', lettaIl }).scheda;
    const risolvi = vi.fn(async () => ({ scheda, errori: [] }));
    const spento = await montaSchedeEtichetta(document, { ...accesoSenza, caricaElenco: carica, risolvi });
    expect(spento.montata).toBe(false);
    expect(carica).not.toHaveBeenCalled();

    const acceso = await montaSchedeEtichetta(document, { ...accesoCon, caricaElenco: carica, risolvi });
    expect(acceso.montata).toBe(true);
    expect(carica).toHaveBeenCalledTimes(1);
    const host = document.getElementById('schede-etichetta');
    expect(host.textContent).toContain('Schede etichetta');
    expect(host.textContent).toContain(AVVISO_ETICHETTA_FA_FEDE);
    host.querySelector('[data-numero-scheda]').click();
    await vi.waitFor(() => {
      expect(host.textContent).toContain('VITE');
    });
    expect(risolvi).toHaveBeenCalled();
    expect(host.textContent.toLowerCase()).not.toContain('consigliat');
  });

  it('intestazione del dettaglio con titolare e data etichetta; senza, nessuna riga', () => {
    const scheda = normalizzaSchedaEtichetta(schedaSporca(), { sorgente: 'opendata_ministero', lettaIl }).scheda;
    const html = htmlSezioneSchede({ elenco: [], dettaglio: scheda });
    expect(html).toContain('<p>Titolare: Ditta</p>');
    expect(html).toContain('<p>Etichetta del: 01/02/2026</p>');
    const iso = htmlSezioneSchede({ elenco: [], dettaglio: { ...scheda, dataEtichetta: '2025-03-12' } });
    expect(iso).toContain('<p>Etichetta del: 12/03/2025</p>');
    const senza = htmlSezioneSchede({ elenco: [], dettaglio: { ...scheda, titolare: '', dataEtichetta: '' } });
    expect(senza).not.toContain('Titolare:');
    expect(senza).not.toContain('Etichetta del:');
  });

  it('ricerca per nome (senza maiuscole e accenti) e per numero anche parziale', () => {
    const elenco = [
      { numeroRegistrazione: '016273', nomeProdotto: 'SIVANTO PRIME' },
      { numeroRegistrazione: '008601', nomeProdotto: 'FOLPAN 80 WDG' },
      { numeroRegistrazione: '000013', nomeProdotto: 'THIOPRON' },
      { numeroRegistrazione: '012345', nomeProdotto: 'PRODOTTO ÀCCENTATO' }
    ];
    const nomi = (q) => elenco.filter((v) => schedaCorrispondeRicerca(v, q)).map((v) => v.nomeProdotto);
    expect(nomi('')).toHaveLength(4);
    expect(nomi('folpan')).toEqual(['FOLPAN 80 WDG']);
    expect(nomi('  Sivanto ')).toEqual(['SIVANTO PRIME']);
    expect(nomi('accentato')).toEqual(['PRODOTTO ÀCCENTATO']);
    expect(nomi('16273')).toEqual(['SIVANTO PRIME']);
    expect(nomi('860')).toEqual(['FOLPAN 80 WDG']);
    expect(nomi('80')).toEqual(['FOLPAN 80 WDG']);
    expect(nomi('zzz')).toEqual([]);
  });

  it('la casella filtra al volo, mostra «Nessuna scheda trovata» e resta dopo aver aperto una scheda', async () => {
    const elenco = [
      { numeroRegistrazione: '000099', nomeProdotto: 'PROVA', sorgente: 'opendata_ministero' },
      { numeroRegistrazione: '008601', nomeProdotto: 'FOLPAN 80 WDG', sorgente: 'opendata_ministero' }
    ];
    const scheda = normalizzaSchedaEtichetta(schedaSporca(), { sorgente: 'opendata_ministero', lettaIl }).scheda;
    await montaSchedeEtichetta(document, {
      ...accesoCon,
      caricaElenco: async () => elenco,
      risolvi: async () => ({ scheda, errori: [] })
    });
    const host = document.getElementById('schede-etichetta');
    expect(host.textContent).toContain('Cerca prodotto o numero di registrazione');
    const visibili = () => Array.from(host.querySelectorAll('[data-indice-scheda]'))
      .filter((li) => !li.hidden)
      .map((li) => li.textContent);
    const vuoto = () => host.querySelector('.schede-etichetta-vuoto');
    expect(visibili()).toHaveLength(2);
    expect(vuoto().hidden).toBe(true);

    const input = host.querySelector('.schede-etichetta-cerca-input');
    input.value = 'folpan';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(visibili()).toHaveLength(1);
    expect(visibili()[0]).toContain('FOLPAN 80 WDG');
    expect(host.querySelector('.schede-etichetta-cerca-input')).toBe(input);

    input.value = '99';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(visibili()).toHaveLength(1);
    expect(visibili()[0]).toContain('PROVA');

    input.value = 'nulla di simile';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(visibili()).toHaveLength(0);
    expect(vuoto().hidden).toBe(false);
    expect(vuoto().textContent).toBe('Nessuna scheda trovata');

    input.value = 'prova';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    host.querySelector('[data-numero-scheda="000099"]').click();
    await vi.waitFor(() => {
      expect(host.textContent).toContain('Titolare: Ditta');
    });
    expect(host.querySelector('.schede-etichetta-cerca-input').value).toBe('prova');
    expect(visibili()).toHaveLength(1);
  });
});

describe('confini', () => {
  it('registro, semaforo ed export non importano le sorgenti', () => {
    const file = [
      'shared/js/registro-trattamenti-conformita.js',
      'shared/js/registro-trattamenti-lavoro-semaforo.js',
      'shared/js/registro-trattamenti-form.js',
      'shared/js/registro-trattamenti-lavoro.js',
      'modules/trattamenti/js/registro-export-file.js',
      'modules/trattamenti/services/registro-unico-export.js',
      'functions/registro-trattamenti-scheda.js'
    ];
    file.forEach((rel) => {
      expect(leggi(rel)).not.toContain('scheda-etichetta-sorgenti');
      expect(leggi(rel)).not.toContain('scheda-etichetta-contratto');
    });
  });

  it('le concimazioni dei quattro moduli non vedono la gestione schede', () => {
    const file = [
      'modules/vigneto/js/concimazioni-page.js',
      'modules/vigneto/views/concimazioni-standalone.html',
      'modules/frutteto/js/concimazioni-page.js',
      'modules/frutteto/views/concimazioni-standalone.html',
      'modules/seminativo/views/concimazioni-standalone.html',
      'modules/orticole/views/concimazioni-standalone.html',
      'modules/seminativo/js/trattamenti-page.js',
      'modules/orticole/js/trattamenti-page.js'
    ];
    file.forEach((rel) => {
      const src = leggi(rel);
      expect(src).not.toContain('scheda-etichetta');
      expect(src).not.toContain('schedeEtichettaVisibili');
    });
    expect(leggi('modules/orticole/js/trattamenti-page.js')).toContain("registro.categoria === 'trattamenti' ? htmlMetaRegistro(row, { moduloAttivo: moduloTrattamentiAttivo })");
    expect(leggi('modules/seminativo/js/trattamenti-page.js')).toContain("registro.categoria === 'trattamenti' ? htmlMetaRegistro(row, { moduloAttivo: moduloTrattamentiAttivo })");
  });

  it('i file nuovi non usano la parola consigliato', () => {
    [
      'shared/js/scheda-etichetta-contratto.js',
      'shared/js/scheda-etichetta-sorgenti.js',
      'modules/trattamenti/js/schede-etichetta-pagina.js'
    ].forEach((rel) => {
      expect(leggi(rel).toLowerCase()).not.toContain('consigliato');
    });
  });
});

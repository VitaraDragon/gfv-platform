/**
 * Hub Trattamenti: Modifica anche sulle righe già compilate dei moduli coltura.
 * @vitest-environment jsdom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  htmlAzioneCompila,
  htmlDettaglioRiga,
  htmlRiga,
  htmlScheda,
  hrefCompilaRiga
} from '../modules/trattamenti/js/hub-trattamenti-page.js';
import {
  eseguiAperturaModificaDaUrl,
  indiceRigaPerTrattamentoId,
  leggiAnnoDaUrl,
  leggiIdModificaTrattamento,
  leggiImpiantoIdDaUrl,
  pulisciParametriModificaTrattamento,
  rigaPerTrattamentoId,
  TESTO_TRATTAMENTO_NON_TROVATO,
  urlSenzaParametriModifica
} from '../shared/js/trattamenti-modifica-url.js';

const root = process.cwd();

function leggi(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

const diario = {
  id: 'attivita:a1',
  fonte: 'attivita',
  attivitaId: 'a1',
  haRecord: false,
  data: '2026-05-02',
  coltura: 'Melo',
  terrenoNome: 'Nord'
};
const lavoro = {
  id: 'lavoro:l1',
  fonte: 'lavoro',
  lavoroId: 'l1',
  haRecord: true,
  data: '2026-05-02',
  coltura: 'Melo',
  terrenoNome: 'Nord'
};

const colture = [
  {
    fonte: 'vigneto',
    recordId: 'tv1',
    impiantoId: 'v1',
    href: '../../vigneto/views/trattamenti-standalone.html?modificaTrattamento=tv1&vignetoId=v1&anno=2026'
  },
  {
    fonte: 'frutteto',
    recordId: 'tf1',
    impiantoId: 'f1',
    href: '../../frutteto/views/trattamenti-standalone.html?modificaTrattamento=tf1&fruttetoId=f1&anno=2026'
  },
  {
    fonte: 'seminativo',
    recordId: 'ts1',
    href: '../../seminativo/views/trattamenti-standalone.html?modificaTrattamento=ts1'
  },
  {
    fonte: 'orticole',
    recordId: 'to1',
    href: '../../orticole/views/trattamenti-standalone.html?modificaTrattamento=to1'
  }
].map((voce) => ({
  id: voce.fonte + ':' + voce.recordId,
  fonte: voce.fonte,
  recordId: voce.recordId,
  impiantoId: voce.impiantoId || '',
  haRecord: true,
  data: '2026-05-02',
  coltura: 'Vite',
  terrenoNome: 'Nord',
  hrefAtteso: voce.href
}));

describe('Hub: Modifica sulle colture', () => {
  it('tiene Compila e Modifica per Diario e Gestione lavori', () => {
    expect(hrefCompilaRiga(diario)).toBe('../../../core/attivita-standalone.html?modificaAttivita=a1');
    expect(hrefCompilaRiga(lavoro)).toBe('../../../core/admin/gestione-lavori-standalone.html?modificaLavoro=l1');
    expect(htmlAzioneCompila(diario)).toContain('Compila');
    expect(htmlAzioneCompila(lavoro)).toContain('Modifica');
  });

  it('mostra Modifica con l’indirizzo giusto in tabella, scheda e dettaglio', () => {
    colture.forEach((riga) => {
      expect(hrefCompilaRiga(riga)).toBe(riga.hrefAtteso);
      expect(htmlAzioneCompila(riga)).toContain('>Modifica<');
      expect(htmlAzioneCompila(riga)).toContain(riga.hrefAtteso.replace(/&/g, '&amp;'));
      expect(htmlRiga(riga)).toContain('>Modifica<');
      expect(htmlScheda(riga)).toContain(riga.hrefAtteso.replace(/&/g, '&amp;'));
      expect(htmlDettaglioRiga(riga)).toContain('>Modifica<');
    });
  });

  it('non mette un collegamento rotto se manca il trattamento o l’impianto', () => {
    expect(hrefCompilaRiga({ fonte: 'vigneto', haRecord: true, recordId: 'tv1' })).toBe('');
    expect(hrefCompilaRiga({ fonte: 'frutteto', haRecord: true, impiantoId: 'f1' })).toBe('');
    expect(hrefCompilaRiga({ fonte: 'seminativo', haRecord: true })).toBe('');
    expect(htmlAzioneCompila({ fonte: 'orticole', haRecord: true, recordId: '' })).toBe('');
    expect(htmlRiga({
      id: 'vigneto:x',
      fonte: 'vigneto',
      haRecord: true,
      data: '2026-05-02'
    })).not.toContain('>Modifica<');
  });
});

describe('indirizzo di modifica nelle pagine coltura', () => {
  const lista = [
    { trattamento: { id: 'tv1' } },
    { trattamento: { id: 'tv2' } },
    { lavoroId: 'l-senza' }
  ];

  it('legge il trattamento e l’impianto dall’indirizzo', () => {
    expect(leggiIdModificaTrattamento('?modificaTrattamento=tv1&vignetoId=v1&anno=2025')).toBe('tv1');
    expect(leggiImpiantoIdDaUrl('?modificaTrattamento=tv1&vignetoId=v1', ['vignetoId', 'impiantoId'])).toBe('v1');
    expect(leggiImpiantoIdDaUrl('?impiantoId=f9', ['fruttetoId', 'impiantoId'])).toBe('f9');
    expect(leggiAnnoDaUrl('?anno=2025')).toBe('2025');
    expect(leggiIdModificaTrattamento('')).toBe('');
    expect(leggiIdModificaTrattamento('?lavoroId=l1')).toBe('');
  });

  it('trova la riga del trattamento e ignora ID mancanti o sconosciuti', () => {
    expect(indiceRigaPerTrattamentoId(lista, 'tv2')).toBe(1);
    expect(rigaPerTrattamentoId(lista, 'tv1').trattamento.id).toBe('tv1');
    expect(indiceRigaPerTrattamentoId(lista, '')).toBe(-1);
    expect(indiceRigaPerTrattamentoId(lista, 'manca')).toBe(-1);
    expect(rigaPerTrattamentoId(lista, 'l-senza')).toBe(null);
  });

  it('apre la modifica del record giusto e non fallisce se l’ID manca o non c’è', async () => {
    const aperti = [];
    const avvisi = [];
    const pulizie = [];
    const ok = await eseguiAperturaModificaDaUrl({
      search: '?modificaTrattamento=tv2&vignetoId=v1',
      trovaIndice: (id) => indiceRigaPerTrattamentoId(lista, id),
      apri: (idx) => { aperti.push(lista[idx].trattamento.id); },
      avvisa: (msg) => avvisi.push(msg),
      pulisci: () => pulizie.push('ok')
    });
    expect(ok).toEqual({ aperto: true, motivo: 'ok' });
    expect(aperti).toEqual(['tv2']);
    expect(avvisi).toEqual([]);
    expect(pulizie).toEqual(['ok']);

    const assente = await eseguiAperturaModificaDaUrl({
      search: '?lavoroId=l1',
      trovaIndice: () => { throw new Error('non deve cercare'); },
      apri: () => { throw new Error('non deve aprire'); },
      pulisci: () => { throw new Error('non deve pulire'); }
    });
    expect(assente).toEqual({ aperto: false, motivo: 'assente' });

    const sconosciuto = await eseguiAperturaModificaDaUrl({
      search: '?modificaTrattamento=ignoto',
      trovaIndice: (id) => indiceRigaPerTrattamentoId(lista, id),
      apri: () => { throw new Error('non deve aprire'); },
      avvisa: (msg) => avvisi.push(msg),
      pulisci: () => pulizie.push('sconosciuto')
    });
    expect(sconosciuto).toEqual({ aperto: false, motivo: 'sconosciuto' });
    expect(avvisi).toEqual([TESTO_TRATTAMENTO_NON_TROVATO]);
    expect(pulizie).toEqual(['ok', 'sconosciuto']);
  });

  it('toglie i parametri di modifica e lascia lavoroId', () => {
    expect(urlSenzaParametriModifica(
      'https://example.test/gfv/modules/vigneto/views/trattamenti-standalone.html?modificaTrattamento=tv1&vignetoId=v1&anno=2026&lavoroId=lv'
    )).toBe('/gfv/modules/vigneto/views/trattamenti-standalone.html?lavoroId=lv');

    const replaceState = vi.fn();
    pulisciParametriModificaTrattamento({
      location: { href: 'https://example.test/trattamenti-standalone.html?modificaTrattamento=to1' },
      history: { state: { keep: true }, replaceState }
    });
    expect(replaceState).toHaveBeenCalledWith({ keep: true }, '', '/trattamenti-standalone.html');
  });

  it('le pagine trattamenti delle colture aprono la modifica dall’indirizzo', () => {
    const coltura = leggi('shared/js/trattamenti-coltura-page.js');
    expect(coltura).toContain('apriModificaTrattamentoDaUrl');
    expect(coltura).toContain('trattamenti-modifica-url.js');
    expect(coltura).toContain('openModalEditRow');
    expect(leggi('shared/js/trattamenti-modifica-url.js')).toContain('modificaTrattamento');
    expect(leggi('modules/vigneto/js/trattamenti-page.js')).toContain('trattamenti-coltura-page.js');
    expect(leggi('modules/frutteto/js/trattamenti-page.js')).toContain('trattamenti-coltura-page.js');
    const seminativo = leggi('modules/seminativo/js/trattamenti-page.js');
    const orticole = leggi('modules/orticole/js/trattamenti-page.js');
    expect(seminativo).toContain('apriModificaTrattamentoDaUrl');
    expect(seminativo).toContain('trattamenti-modifica-url.js');
    expect(orticole).toContain('apriModificaTrattamentoDaUrl');
    expect(orticole).toContain('trattamenti-modifica-url.js');
    expect(leggi('modules/seminativo/views/trattamenti-standalone.html')).toContain('initTrattamentiPage');
    expect(leggi('modules/orticole/views/trattamenti-standalone.html')).toContain('initTrattamentiPage');
  });
});

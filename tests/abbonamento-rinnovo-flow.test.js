import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import {
  servePropostaRinnovo,
  scegliRinnovo,
  passoSuccessivoDopoScelta,
  scrittePopupRinnovo,
  TITOLO_POPUP_RINNOVO,
  TITOLO_POPUP_STORICO,
  ETICHETTA_CONTINUA_SENZA,
  ETICHETTA_SPOSTA_STORICO,
  SCELTA_RINNOVA,
  SCELTA_CONTINUA_SENZA,
  SCELTA_CHIUSURA
} from '../core/utils/abbonamento-rinnovo-flow.js';
import { leggiStatoAllineamentoManodopera } from '../core/services/manodopera-migrazione-service.js';

const HTML = readFileSync(
  new URL('../core/admin/abbonamento-standalone.html', import.meta.url),
  'utf8'
);

function corpoFunzione(src, firma) {
  const start = src.indexOf(firma);
  expect(start).toBeGreaterThan(-1);
  const brace = src.indexOf('{', start);
  let depth = 0;
  for (let i = brace; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error('funzione non chiusa: ' + firma);
}

function memoryIo(seed = {}) {
  const db = {
    tenant: { ...(seed.tenant || {}) },
    lavori: (seed.lavori || []).map((row) => ({ ...row })),
    attivita: (seed.attivita || []).map((row) => ({ ...row }))
  };
  const writes = [];
  return {
    db,
    writes,
    currentTenantId: () => 'tenant-a',
    getTenant: async () => ({ ...db.tenant }),
    updateTenant: async (_id, patch) => {
      writes.push({ tipo: 'tenant', patch });
      Object.assign(db.tenant, patch);
    },
    list: async (name) => (db[name] || []).map((row) => ({ ...row })),
    create: async (name, data) => {
      writes.push({ tipo: 'create', name, data });
      throw new Error('anteprima non deve scrivere');
    },
    update: async (name, id, patch) => {
      writes.push({ tipo: 'update', name, id, patch });
      throw new Error('anteprima non deve scrivere');
    }
  };
}

describe('flusso rinnovo Manodopera — decisioni', () => {
  it('Manodopera spenta, prima osservata attiva, nessuna disattivazione appena fatta → primo popup', () => {
    expect(servePropostaRinnovo({
      manodoperaAttivaOra: false,
      manodoperaOsservataPrima: true,
      disattivazioneFattaOraDallUtente: false,
      giaGestitoInQuestaVisita: false
    })).toBe(true);
  });

  it('disattivazione appena confermata dall’utente → nessun popup di rinnovo', () => {
    expect(servePropostaRinnovo({
      manodoperaAttivaOra: false,
      manodoperaOsservataPrima: true,
      disattivazioneFattaOraDallUtente: true,
      giaGestitoInQuestaVisita: false
    })).toBe(false);
  });

  it('Manodopera ancora attiva, o mai stata attiva → nessun popup', () => {
    expect(servePropostaRinnovo({
      manodoperaAttivaOra: true,
      manodoperaOsservataPrima: true,
      disattivazioneFattaOraDallUtente: false,
      giaGestitoInQuestaVisita: false
    })).toBe(false);
    expect(servePropostaRinnovo({
      manodoperaAttivaOra: false,
      manodoperaOsservataPrima: false,
      disattivazioneFattaOraDallUtente: false,
      giaGestitoInQuestaVisita: false
    })).toBe(false);
  });

  it('già gestito in questa visita → non riparte', () => {
    expect(servePropostaRinnovo({
      manodoperaAttivaOra: false,
      manodoperaOsservataPrima: true,
      disattivazioneFattaOraDallUtente: false,
      giaGestitoInQuestaVisita: true
    })).toBe(false);
  });

  it('Rinnova va al pagamento; Continua senza rinnovare apre il secondo popup; chiusura ferma', () => {
    expect(passoSuccessivoDopoScelta(SCELTA_RINNOVA)).toBe('pagamento');
    expect(passoSuccessivoDopoScelta(SCELTA_CONTINUA_SENZA)).toBe('secondo_popup');
    expect(passoSuccessivoDopoScelta(SCELTA_CHIUSURA)).toBe('ferma');
  });

  it('scelta del rinnovo: riattiva, piano Free, pacchetto, altrimenti Manodopera', () => {
    expect(scegliRinnovo({
      piano: 'base',
      addonRiattivabile: { id: 'manodopera', type: 'module' },
      pacchettoRiconoscibile: 'gfv-completo'
    })).toMatchObject({
      azione: 'riattiva',
      catalogId: 'manodopera',
      etichettaPulsante: 'Riattiva'
    });
    expect(scegliRinnovo({
      piano: 'free',
      addonRiattivabile: null,
      pacchettoRiconoscibile: 'gfv-completo'
    })).toMatchObject({
      azione: 'pagamento',
      checkoutType: 'plan',
      catalogId: 'base'
    });
    expect(scegliRinnovo({
      piano: 'base',
      addonRiattivabile: null,
      pacchettoRiconoscibile: 'gfv-completo'
    })).toMatchObject({
      azione: 'pagamento',
      checkoutType: 'bundle',
      catalogId: 'gfv-completo'
    });
    expect(scegliRinnovo({
      piano: 'base',
      addonRiattivabile: null,
      pacchettoRiconoscibile: null
    })).toMatchObject({
      azione: 'pagamento',
      checkoutType: 'module',
      catalogId: 'manodopera'
    });
  });
});

describe('flusso rinnovo Manodopera — pagina e testi', () => {
  it('loadTenantData non chiama più il controllo Manodopera; in avvio parte una volta dopo il disegno', () => {
    const loadBody = corpoFunzione(HTML, 'async function loadTenantData()');
    expect(loadBody).not.toMatch(/allineaManodoperaUi/);
    expect(loadBody).not.toMatch(/eseguiAllineaManodoperaUi/);

    const avvioStart = HTML.indexOf('onAuthStateChanged(auth, async (user) => {');
    expect(avvioStart).toBeGreaterThan(-1);
    const avvioEnd = HTML.indexOf('function resolvePlanIdFromTenant', avvioStart);
    const avvio = HTML.slice(avvioStart, avvioEnd);
    const refreshIdx = avvio.indexOf('refreshSubscriptionUi()');
    const controlloIdx = avvio.indexOf('allineaManodoperaUi()');
    expect(refreshIdx).toBeGreaterThan(-1);
    expect(controlloIdx).toBeGreaterThan(refreshIdx);
    expect(avvio.indexOf('allineaManodoperaUi()', controlloIdx + 1)).toBe(-1);
    expect(avvio.slice(0, refreshIdx)).not.toMatch(/allineaManodoperaUi\(/);
  });

  it('le nuove scritte dei popup non contengono parole tecniche', () => {
    const vietate = /migrazione|tenant|checkout|bundle|\.html/i;
    scrittePopupRinnovo().forEach(function(testo) {
      expect(testo).not.toMatch(vietate);
    });
    expect(HTML).toContain('TITOLO_POPUP_RINNOVO');
    expect(HTML).toContain('TITOLO_POPUP_STORICO');
    expect(HTML).toContain('ETICHETTA_CONTINUA_SENZA');
    expect(HTML).toContain('ETICHETTA_SPOSTA_STORICO');
    expect(HTML).toContain('Sto sistemando i dati dei lavori');
    expect(HTML).toContain('Non sono riuscito a sistemare i dati dei lavori. Puoi riprovare.');
    expect(HTML).not.toContain('Migrazione dati Manodopera');
  });
});

describe('anteprima allineamento Manodopera senza scritture', () => {
  it('in disattivazione in sospeso conta i lavori aperti e non scrive', async () => {
    const io = memoryIo({
      tenant: { manodoperaModuloOsservato: true },
      lavori: [{
        id: 'lav-aperto',
        nome: 'Potatura',
        terrenoId: 'ter-1',
        stato: 'in_corso'
      }]
    });
    const stato = await leggiStatoAllineamentoManodopera('tenant-a', false, { io });
    expect(stato.disattivazioneInSospeso).toBe(true);
    expect(stato.lavoriAperti).toBe(1);
    expect(io.writes).toEqual([]);
    expect(io.db.tenant.manodoperaModuloOsservato).toBe(true);
    expect(io.db.attivita).toHaveLength(0);
    expect(io.db.lavori).toHaveLength(1);
  });

  it('senza lavori aperti segnala comunque la disattivazione in sospeso, senza spostare nulla', async () => {
    const io = memoryIo({
      tenant: { manodoperaModuloOsservato: true },
      lavori: [{
        id: 'lav-chiuso',
        nome: 'Potatura',
        terrenoId: 'ter-1',
        stato: 'completato'
      }]
    });
    const stato = await leggiStatoAllineamentoManodopera('tenant-a', false, { io });
    expect(stato.disattivazioneInSospeso).toBe(true);
    expect(stato.lavoriAperti).toBe(0);
    expect(io.writes).toEqual([]);
    expect(io.db.attivita).toHaveLength(0);
    expect(io.db.tenant.manodoperaModuloOsservato).toBe(true);
  });
});

/**
 * Fase 3 — campi UE/AGEA opzionali, visibili solo con interruttore acceso e modulo attivo.
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../core/services/firebase-service.js', () => ({
  timestampToDate: (value) => (value && value.toDate ? value.toDate() : value),
  dateToTimestamp: (value) => value
}));
import { TrattamentoVigneto } from '../modules/vigneto/models/TrattamentoVigneto.js';
import { TrattamentoFrutteto } from '../modules/frutteto/models/TrattamentoFrutteto.js';
import { SeminativoTrattamento } from '../modules/seminativo/models/SeminativoTrattamento.js';
import { OrticolaTrattamento } from '../modules/orticole/models/OrticolaTrattamento.js';
import { Macchina } from '../modules/parco-macchine/models/Macchina.js';
import {
  normalizeProfiloManodopera,
  patchProfiloPatentino
} from '../core/services/profilo-manodopera-normalize.js';
import {
  campiFase3TrattamentiVisibili,
  campiFase3TrattamentiVisibiliAsync,
  MODULO_TRATTAMENTI_GATING_ATTIVO,
  MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA
} from '../shared/js/modulo-trattamenti-gate.js';
import {
  applicaVisibilitaCampiFase3,
  campiFase3DaInviare,
  codiceEppoSuggerito,
  patentinoPerSelezione,
  scriviCampiFase3NelForm
} from '../shared/js/trattamenti-campi-fase3.js';

const ROOT = process.cwd();
const now = new Date('2026-12-12T12:00:00Z');
const CHIAVI = ['oraTrattamento', 'codiceColturaEppo', 'stadioFenologicoBbch', 'patentinoOperatore'];

const COMPLETI = {
  oraTrattamento: '08:30',
  parcella: 'P12',
  codiceColturaEppo: 'VITVI',
  stadioFenologicoBbch: '65',
  patentinoOperatore: 'AB123'
};

function leggi(rel) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

function formFinto(values = {}, hidden = true) {
  const gruppo = {
    hidden,
    setAttribute(name) {
      if (name === 'hidden') this.hidden = true;
    },
    removeAttribute(name) {
      if (name === 'hidden') this.hidden = false;
    }
  };
  const campi = {
    'trattamento-campi-fase3': gruppo,
    'trattamento-ora': { value: values.oraTrattamento || '' },
    'trattamento-parcella': { value: values.parcella || '' },
    'trattamento-codice-eppo': { value: values.codiceColturaEppo || '' },
    'trattamento-stadio-bbch': { value: values.stadioFenologicoBbch || '' },
    'trattamento-patentino': { value: values.patentinoOperatore || '' },
    'trattamento-operatore': { value: values.operatore || '', setAttribute() {}, addEventListener() {} }
  };
  return {
    getElementById(id) {
      return campi[id] || null;
    }
  };
}

describe('visibilità Fase 3', () => {
  it('interruttore acceso e retrocompatibilità spenta', () => {
    expect(MODULO_TRATTAMENTI_GATING_ATTIVO).toBe(true);
    expect(MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA).toBe(false);
    expect(campiFase3TrattamentiVisibili({ modules: ['trattamenti'] }, now)).toBe(true);
    expect(campiFase3TrattamentiVisibili({ modules: ['vigneto'] }, now)).toBe(false);
  });

  it('interruttore spento nasconde i campi anche se il modulo risulterebbe attivo', async () => {
    const spento = { gatingAttivo: false };
    expect(campiFase3TrattamentiVisibili({ modules: ['trattamenti'] }, now, spento)).toBe(false);
    expect(campiFase3TrattamentiVisibili(null, now, spento)).toBe(false);
    expect(await campiFase3TrattamentiVisibiliAsync(spento)).toBe(false);
  });

  it('interruttore acceso: visibili solo con il modulo', () => {
    const acceso = { gatingAttivo: true };
    expect(campiFase3TrattamentiVisibili({ modules: ['trattamenti'] }, now, acceso)).toBe(true);
    expect(campiFase3TrattamentiVisibili({ modules: ['vigneto'] }, now, acceso)).toBe(false);
    expect(campiFase3TrattamentiVisibili(null, now, acceso)).toBe(false);
  });
});

describe('payload del form', () => {
  it('interruttore spento o concimazione: nessuna chiave nuova', () => {
    const root = formFinto({ parcella: 'Z', oraTrattamento: '09:00' }, false);
    expect(campiFase3DaInviare(root, 'trattamenti', false)).toEqual({});
    expect(campiFase3DaInviare(root, 'concimazione', true)).toEqual({});
    applicaVisibilitaCampiFase3(root, false);
    expect(campiFase3DaInviare(root, 'trattamenti', true)).toEqual({});
  });

  it('visibile: salva i valori del form, anche vuoti', () => {
    const root = formFinto({ oraTrattamento: '07:15', parcella: 'Nord' }, false);
    applicaVisibilitaCampiFase3(root, true);
    expect(campiFase3DaInviare(root, 'trattamenti', true)).toEqual({
      oraTrattamento: '07:15',
      parcella: 'Nord',
      codiceColturaEppo: null,
      stadioFenologicoBbch: null,
      patentinoOperatore: null
    });
  });

  it('precompila l’EPPO solo se il codice salvato manca', () => {
    const root = formFinto({}, false);
    scriviCampiFase3NelForm(root, {}, 'vite da vino');
    expect(root.getElementById('trattamento-codice-eppo').value).toBe('VITVI');
    scriviCampiFase3NelForm(root, { codiceColturaEppo: 'CUSTOM' }, 'vite da vino');
    expect(root.getElementById('trattamento-codice-eppo').value).toBe('CUSTOM');
    expect(codiceEppoSuggerito('coltivazione sconosciuta')).toBe('');
    expect(codiceEppoSuggerito('')).toBe('');
  });

  it('patentino vuoto se l’operatore è testo libero o senza profilo', async () => {
    const altro = formFinto({ operatore: '__altro__' }, false);
    expect(await patentinoPerSelezione(altro, async () => ({ numeroPatentino: 'X' }))).toBe('');
    const senza = formFinto({ operatore: 'uid-operaio' }, false);
    expect(await patentinoPerSelezione(senza, async () => null)).toBe('');
    const con = formFinto({ operatore: 'uid-operaio' }, false);
    expect(await patentinoPerSelezione(con, async () => ({ numeroPatentino: ' PAT-9 ' }))).toBe('PAT-9');
  });
});

describe('modelli trattamento', () => {
  it('salva e rilegge i campi nuovi sui quattro modelli', () => {
    const casi = [
      new TrattamentoVigneto({ vignetoId: 'v1', ...COMPLETI }),
      new TrattamentoFrutteto({ fruttetoId: 'f1', ...COMPLETI }),
      new SeminativoTrattamento({
        campagnaId: 'c1',
        lavoroId: 'l1',
        data: '2026-06-01',
        prodotti: [{ prodotto: 'Rame', dosaggio: 1, costo: 1 }],
        ...COMPLETI
      }),
      new OrticolaTrattamento({
        campagnaId: 'c1',
        lavoroId: 'l1',
        data: '2026-06-01',
        prodotti: [{ prodotto: 'Rame', dosaggio: 1, costo: 1 }],
        ...COMPLETI
      })
    ];
    for (const modello of casi) {
      const scritto = modello.toFirestore();
      for (const chiave of ['parcella', ...CHIAVI]) {
        expect(scritto[chiave]).toBe(COMPLETI[chiave]);
      }
      const riletto = new modello.constructor(scritto);
      expect(riletto.oraTrattamento).toBe('08:30');
      expect(riletto.parcella).toBe('P12');
      expect(riletto.codiceColturaEppo).toBe('VITVI');
      expect(riletto.stadioFenologicoBbch).toBe('65');
      expect(riletto.patentinoOperatore).toBe('AB123');
    }
  });

  it('un documento senza i campi nuovi non inventa valori e non li scrive', () => {
    const vigneto = new TrattamentoVigneto({ vignetoId: 'v1', prodotto: 'Rame' });
    const seminativo = new SeminativoTrattamento({ campagnaId: 'c1', lavoroId: 'l1', data: '2026-03-01' });
    const orticola = new OrticolaTrattamento({ campagnaId: 'c1', lavoroId: 'l1', data: '2026-03-01' });
    const frutteto = new TrattamentoFrutteto({ fruttetoId: 'f1', prodotto: 'Rame' });
    for (const modello of [vigneto, frutteto, seminativo, orticola]) {
      const scritto = modello.toFirestore();
      for (const chiave of CHIAVI) {
        expect(modello[chiave]).toBeUndefined();
        expect(scritto).not.toHaveProperty(chiave);
      }
      expect(modello.codiceColturaEppo).toBeUndefined();
    }
  });

  it('una modifica con campi nascosti non azzera parcella né i campi già salvati', () => {
    const vigneto = new TrattamentoVigneto({ vignetoId: 'v1', ...COMPLETI });
    vigneto.update({ note: 'solo nota' });
    expect(vigneto.parcella).toBe('P12');
    expect(vigneto.oraTrattamento).toBe('08:30');
    expect(vigneto.toFirestore().patentinoOperatore).toBe('AB123');

    const seminativoEsistente = { ...COMPLETI, campagnaId: 'c1', note: 'vecchia' };
    const payloadNascosto = new SeminativoTrattamento({
      campagnaId: 'c1',
      lavoroId: 'l1',
      data: '2026-06-01',
      note: 'nuova',
      prodotti: [{ prodotto: 'Rame', dosaggio: 1, costo: 1 }]
    }).toFirestore();
    for (const chiave of ['parcella', ...CHIAVI]) {
      expect(payloadNascosto).not.toHaveProperty(chiave);
    }
    const dopoMerge = { ...seminativoEsistente, ...payloadNascosto };
    expect(dopoMerge.parcella).toBe('P12');
    expect(dopoMerge.oraTrattamento).toBe('08:30');
    expect(dopoMerge.note).toBe('nuova');

    const payloadVisibile = new SeminativoTrattamento({
      campagnaId: 'c1',
      lavoroId: 'l1',
      data: '2026-06-01',
      prodotti: [{ prodotto: 'Rame', dosaggio: 1, costo: 1 }],
      parcella: 'dal form',
      oraTrattamento: null,
      codiceColturaEppo: null,
      stadioFenologicoBbch: null,
      patentinoOperatore: null
    }).toFirestore();
    expect(payloadVisibile.parcella).toBe('dal form');
    expect(payloadVisibile.oraTrattamento).toBeNull();
  });
});

describe('macchina e patentino', () => {
  it('dataControlloFunzionale resta in update e non compare se assente', () => {
    const conData = new Macchina({
      nome: 'Atomizzatore',
      tipoMacchina: 'attrezzo',
      categoriaId: 'botte',
      cavalliMinimiRichiesti: 50,
      dataControlloFunzionale: new Date('2026-05-01T00:00:00Z')
    });
    conData.update({ note: 'revisione ok' });
    expect(conData.dataControlloFunzionale).toBeInstanceOf(Date);
    expect(conData.toFirestore().dataControlloFunzionale).toBeTruthy();
    const riletta = new Macchina(conData.toFirestore());
    expect(riletta.dataControlloFunzionale).toBeInstanceOf(Date);

    const senza = new Macchina({
      nome: 'Atomizzatore',
      tipoMacchina: 'attrezzo',
      categoriaId: 'botte',
      cavalliMinimiRichiesti: 50
    });
    senza.update({ note: 'niente data' });
    expect(senza.toFirestore()).not.toHaveProperty('dataControlloFunzionale');
  });

  it('il salvataggio del patentino non tocca skill e note', () => {
    const profilo = normalizeProfiloManodopera({
      userId: 'u1',
      skillDichiarate: ['potatura_manuale'],
      skillCalcolate: [{ skillId: 'potatura_manuale', stelle: 3, orePeriodo: 10 }],
      notaProfilo: 'esperienza',
      numeroPatentino: 'PAT-1'
    });
    expect(profilo.skillDichiarate).toEqual(['potatura_manuale']);
    expect(profilo.notaProfilo).toBe('esperienza');
    expect(profilo.numeroPatentino).toBe('PAT-1');
    expect(normalizeProfiloManodopera({ userId: 'u2' }).numeroPatentino).toBeNull();

    const patch = patchProfiloPatentino('u1', ' PAT-2 ', 'manager');
    expect(patch).toEqual({ userId: 'u1', numeroPatentino: 'PAT-2', aggiornatoDa: 'manager' });
    expect(patch).not.toHaveProperty('skillDichiarate');
    expect(patch).not.toHaveProperty('notaProfilo');
    expect(patch).not.toHaveProperty('skillCalcolate');

    const esistente = {
      skillDichiarate: ['potatura_manuale'],
      notaProfilo: 'esperienza',
      skillCalcolate: [{ skillId: 'potatura_manuale' }],
      numeroPatentino: 'PAT-1'
    };
    const dopoSkill = { ...esistente, skillDichiarate: ['raccolta_manuale'], notaProfilo: 'nuova' };
    expect(dopoSkill.numeroPatentino).toBe('PAT-1');
    expect(dopoSkill.skillCalcolate).toEqual(esistente.skillCalcolate);
    const dopoPatentino = { ...esistente, ...patch };
    expect(dopoPatentino.skillDichiarate).toEqual(['potatura_manuale']);
    expect(dopoPatentino.notaProfilo).toBe('esperienza');
    expect(dopoPatentino.numeroPatentino).toBe('PAT-2');
  });
});

describe('concimazioni senza i campi nuovi', () => {
  const viste = [
    'modules/vigneto/views/concimazioni-standalone.html',
    'modules/frutteto/views/concimazioni-standalone.html',
    'modules/seminativo/views/concimazioni-standalone.html',
    'modules/orticole/views/concimazioni-standalone.html'
  ];
  const trattamenti = [
    'modules/vigneto/views/trattamenti-standalone.html',
    'modules/frutteto/views/trattamenti-standalone.html',
    'modules/seminativo/views/trattamenti-standalone.html',
    'modules/orticole/views/trattamenti-standalone.html'
  ];

  it('le viste concimazioni non contengono il gruppo Fase 3', () => {
    for (const file of viste) {
      const html = leggi(file);
      expect(html).not.toContain('trattamento-campi-fase3');
      expect(html).not.toContain('trattamento-codice-eppo');
      expect(html).not.toContain('trattamento-stadio-bbch');
      expect(html).not.toContain('trattamento-patentino');
    }
  });

  it('le viste trattamenti tengono il gruppo nascosto nel markup', () => {
    for (const file of trattamenti) {
      const html = leggi(file);
      expect(html).toContain('id="trattamento-campi-fase3" hidden');
    }
  });

  it('il file condiviso invia i campi solo per la categoria trattamenti', () => {
    for (const file of [
      'modules/seminativo/js/trattamenti-page.js',
      'modules/orticole/js/trattamenti-page.js'
    ]) {
      const src = leggi(file);
      expect(src).toContain('campiFase3DaInviare(document, registro.categoria, campiFase3Visibili)');
      expect(src).toContain("registro.categoria === 'trattamenti'");
    }
  });
});

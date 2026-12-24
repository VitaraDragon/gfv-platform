/**
 * Fase 1 — modulo trattamenti: catalogo nascosto, gate spento, retrocompatibilità predisposta.
 * @vitest-environment node
 */
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALL_AVAILABLE_MODULE_IDS,
  BUNDLES,
  canActivateModule,
  getModuleConfig,
} from '../core/config/subscription-plans.js';
import {
  hasModuleAccessFromTenant,
  resolveEffectiveModules,
} from '../core/utils/module-access-resolver.js';
import { nomeModuloLeggibile } from '../core/js/module-page-guard.js';

async function caricaGate() {
  return import('../shared/js/modulo-trattamenti-gate.js');
}

const require = createRequire(import.meta.url);
const { AVAILABLE_MODULE_IDS } = require('../functions/module-trial.js');

const now = new Date('2026-12-12T12:00:00Z');
const ROOT = process.cwd();

function tenantProva(status, endsAt) {
  return {
    modules: [],
    activeBundles: [],
    moduleTrials: {
      trattamenti: { status, endsAt },
    },
  };
}

describe('catalogo trattamenti', () => {
  it('è acquistabile a 4 euro al mese e non è nascosto', () => {
    const cfg = getModuleConfig('trattamenti');
    expect(cfg).toBeTruthy();
    expect(cfg.name).toBe('Trattamenti');
    expect(cfg.available).toBe(true);
    expect(cfg.hidden).toBeUndefined();
    expect(cfg.price).toBe(4);
    expect(cfg.badge).toBeUndefined();
    expect(cfg.description).toMatch(/UE 2023\/564/);
    expect(cfg.description).toMatch(/AGEA/);
    expect(cfg.description).toMatch(/Excel\/PDF/);
    expect(ALL_AVAILABLE_MODULE_IDS).toContain('trattamenti');

    const esito = canActivateModule('base', 'trattamenti', []);
    expect(esito.canActivate).toBe(true);
  });

  it('Oliveto resta visibile come Prossimamente', () => {
    const oliveto = getModuleConfig('oliveto');
    expect(oliveto).toBeTruthy();
    expect(oliveto.available).toBe(false);
    expect(oliveto.hidden).toBeUndefined();
    expect(oliveto.badge).toBe('Prossimamente');
    expect(ALL_AVAILABLE_MODULE_IDS).not.toContain('oliveto');
  });
});

describe('resolver — moduli effettivi', () => {
  it('trattamenti effettivo se pagato, in prova o coperto da bundle', () => {
    const pagato = { modules: ['trattamenti'], moduleTrials: {} };
    expect(hasModuleAccessFromTenant(pagato, 'trattamenti', now)).toBe(true);
    expect(resolveEffectiveModules(pagato, now)).toContain('trattamenti');

    const prova = tenantProva('active', new Date('2027-01-12T12:00:00Z'));
    expect(hasModuleAccessFromTenant(prova, 'trattamenti', now)).toBe(true);

    const catalogo = [{ id: 'bundle-trattamenti-test', modules: ['trattamenti'] }];
    const daBundle = { modules: [], activeBundles: ['bundle-trattamenti-test'], moduleTrials: {} };
    expect(resolveEffectiveModules(daBundle, now, { bundleCatalog: catalogo })).toContain('trattamenti');

    const assente = { modules: ['vigneto'], moduleTrials: {} };
    expect(hasModuleAccessFromTenant(assente, 'trattamenti', now)).toBe(false);

    const scaduta = tenantProva('active', new Date('2026-01-01T12:00:00Z'));
    expect(hasModuleAccessFromTenant(scaduta, 'trattamenti', now)).toBe(false);
    expect(hasModuleAccessFromTenant(tenantProva('expired', new Date('2027-01-12T12:00:00Z')), 'trattamenti', now)).toBe(false);
  });
});

describe('helper isModuloTrattamentiAttivo', () => {
  it('interruttore acceso e retrocompatibilità spenta', async () => {
    const gate = await caricaGate();
    expect(gate.MODULO_TRATTAMENTI_GATING_ATTIVO).toBe(true);
    expect(gate.MODULO_TRATTAMENTI_RETROCOMPAT_ATTIVA).toBe(false);
    const { isModuloTrattamentiAttivo } = gate;
    expect(isModuloTrattamentiAttivo({ modules: [] }, now)).toBe(false);
    expect(isModuloTrattamentiAttivo({ modules: ['trattamenti'] }, now)).toBe(true);
  });

  it('interruttore spento → true anche senza modulo', async () => {
    const { isModuloTrattamentiAttivo } = await caricaGate();
    const spento = { gatingAttivo: false };
    expect(isModuloTrattamentiAttivo({ modules: [] }, now, spento)).toBe(true);
    expect(isModuloTrattamentiAttivo(null, now, spento)).toBe(true);
  });

  it('gating acceso segue i moduli effettivi (pagato, prova, bundle, assente)', async () => {
    const { isModuloTrattamentiAttivo } = await caricaGate();
    const acceso = { gatingAttivo: true };
    expect(isModuloTrattamentiAttivo({ modules: ['trattamenti'] }, now, acceso)).toBe(true);
    expect(
      isModuloTrattamentiAttivo(tenantProva('active', new Date('2027-01-12T12:00:00Z')), now, acceso)
    ).toBe(true);
    expect(isModuloTrattamentiAttivo({ modules: [] }, now, acceso)).toBe(false);
    expect(
      isModuloTrattamentiAttivo(tenantProva('active', new Date('2026-01-01T12:00:00Z')), now, acceso)
    ).toBe(false);

    const extra = {
      id: 'bundle-trattamenti-test',
      name: 'Test trattamenti',
      modules: ['trattamenti'],
      price: 1,
      description: 'solo test',
    };
    BUNDLES.push(extra);
    try {
      const tenant = { modules: [], activeBundles: ['bundle-trattamenti-test'], moduleTrials: {} };
      expect(hasModuleAccessFromTenant(tenant, 'trattamenti', now)).toBe(true);
      expect(isModuloTrattamentiAttivo(tenant, now, acceso)).toBe(true);
    } finally {
      const idx = BUNDLES.findIndex((b) => b.id === 'bundle-trattamenti-test');
      if (idx >= 0) BUNDLES.splice(idx, 1);
    }
  });

  it('retrocompatibilità solo se gating e regola sono accesi', async () => {
    const { isModuloTrattamentiAttivo, retrocompatTrattamentiTenant } = await caricaGate();
    const tenant = { modules: [], trattamentiRetrocompat: true };
    expect(retrocompatTrattamentiTenant(tenant)).toBe(true);
    expect(retrocompatTrattamentiTenant({ modules: [] })).toBe(false);
    expect(retrocompatTrattamentiTenant({ trattamentiRetrocompat: 'true' })).toBe(false);

    expect(
      isModuloTrattamentiAttivo(tenant, now, { gatingAttivo: true, retrocompatAttiva: true })
    ).toBe(true);
    expect(isModuloTrattamentiAttivo(tenant, now, { gatingAttivo: true })).toBe(false);
    expect(
      isModuloTrattamentiAttivo({ modules: [] }, now, { gatingAttivo: true, retrocompatAttiva: true })
    ).toBe(false);
  });
});

describe('coerenza prova moduli e guard', () => {
  it('AVAILABLE_MODULE_IDS coincide con i moduli acquistabili, con trattamenti e senza oliveto', () => {
    expect(AVAILABLE_MODULE_IDS).toEqual(ALL_AVAILABLE_MODULE_IDS);
    expect(AVAILABLE_MODULE_IDS).toContain('trattamenti');
    expect(AVAILABLE_MODULE_IDS).not.toContain('oliveto');
  });

  it('Abbonamento esclude hidden e il guard conosce il nome', () => {
    const html = readFileSync(join(ROOT, 'core/admin/abbonamento-standalone.html'), 'utf8');
    const start = html.indexOf('function renderModules()');
    const end = html.indexOf('function renderUpgradeSection()');
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const body = html.slice(start, end);
    expect(body).toMatch(/module\.hidden\s*===\s*true/);
    expect(body).toContain('Prossimamente');
    expect(nomeModuloLeggibile('trattamenti')).toBe('Trattamenti');
  });

  it('i chiamanti usano l’helper, non tenant.modules', () => {
    const ammessi = [
      'core/admin/gestione-operai-standalone.html',
      'core/admin/js/gestione-lavori-events.js',
      'core/admin/js/gestione-macchine-events.js',
      'core/js/attivita-miscela.js',
      'core/js/tony-form-injector.js',
      'modules/frutteto/services/trattamenti-frutteto-service.js',
      'modules/magazzino/js/prodotto-concime-form.js',
      'modules/magazzino/services/trattamento-scarico-magazzino-service.js',
      'modules/orticole/js/trattamenti-page.js',
      'modules/seminativo/js/trattamenti-page.js',
      'modules/vigneto/services/trattamenti-vigneto-service.js',
      'shared/js/avviso-carenza-raccolta.js',
      'shared/js/registro-trattamenti-campo.js',
      'shared/js/registro-trattamenti-lavoro-semaforo.js',
      'shared/js/registro-trattamenti-lavoro.js',
      'shared/js/scarico-magazzino-ui.js',
      'shared/js/trattamento-campo-from-lavoro.js',
      'shared/js/trattamenti-coltura-page.js',
      'shared/js/registro-trattamenti-form.js',
      'modules/trattamenti/js/hub-trattamenti-page.js',
      'modules/trattamenti/js/schede-etichetta-pagina.js',
      'modules/trattamenti/js/voce-dashboard-trattamenti.js',
    ];
    const radici = ['core', 'modules', 'shared', 'functions', 'landing'];
    const hits = [];
    for (const radice of radici) {
      const dir = join(ROOT, radice);
      for (const file of walkJs(dir)) {
        const rel = relative(ROOT, file).replace(/\\/g, '/');
        if (rel === 'shared/js/modulo-trattamenti-gate.js') continue;
        const src = readFileSync(file, 'utf8');
        if (src.includes('modulo-trattamenti-gate')) hits.push(rel);
      }
    }
    expect(hits.slice().sort()).toEqual(ammessi.slice().sort());
    for (const rel of hits) {
      const src = readFileSync(join(ROOT, rel), 'utf8');
      expect(src).toMatch(/isModuloTrattamentiAttivo|creaRecordFitosanitarioDaLavoroConsentito|moduloTrattamentiAttivoNota|registroFitosanitarioRidotto|campiFase3TrattamentiVisibili|hubTrattamentiVisibile|esitoHubTrattamenti|esitoExportTrattamenti|exportBaseTrattamentiVisibile|exportRegistroUeVisibile|schedeEtichettaVisibili|leggiSchedaTrattamentiDisponibile|applicaSottotitoloPaginaTrattamenti/);
      expect(src).not.toMatch(/tenant\??\s*\.\s*modules\s*\.\s*(includes|indexOf)\(\s*['"]trattamenti['"]\)/);
    }
  });
});

function walkJs(dir, out = []) {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of names) {
    if (name === 'node_modules' || name === 'dist' || name === 'dist-app') continue;
    const p = join(dir, name);
    let st;
    try {
      st = statSync(p);
    } catch {
      continue;
    }
    if (st.isDirectory()) walkJs(p, out);
    else if (/\.(js|mjs|html)$/.test(name)) out.push(p);
  }
  return out;
}

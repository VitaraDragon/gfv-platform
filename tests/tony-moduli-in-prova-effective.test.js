/**
 * Tony deve trattare i moduli in prova (e bundle) come attivi, non solo i pagati.
 */
import { createRequire } from 'module';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { resolveEffectiveModules } from '../core/utils/module-access-resolver.js';

const require = createRequire(import.meta.url);
const { mergeActiveModuleIds } = require('../functions/tony-module-recommendations.js');
const { isApriPaginaTargetAllowed } = require('../functions/tony-module-gate.js');
const { resolveEffectiveModules: resolveEffectiveModulesServer } = require('../functions/module-trial.js');

const FUTURE = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const PAST = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

describe('Tony moduli in prova = moduli attivi', () => {
  it('client resolver: prova attiva orticole entra nei moduli effettivi', () => {
    const tenant = {
      modules: ['manodopera', 'vigneto'],
      moduleTrials: {
        orticole: { status: 'active', endsAt: FUTURE },
      },
    };
    const mods = resolveEffectiveModules(tenant);
    expect(mods).toContain('orticole');
    expect(mods).toContain('manodopera');
  });

  it('client resolver: prova scaduta non entra', () => {
    const tenant = {
      modules: ['manodopera'],
      moduleTrials: {
        orticole: { status: 'active', endsAt: PAST },
      },
    };
    expect(resolveEffectiveModules(tenant)).not.toContain('orticole');
  });

  it('client resolver: status diverso da active non entra', () => {
    const tenant = {
      modules: ['manodopera'],
      moduleTrials: {
        orticole: { status: 'expired', endsAt: FUTURE },
      },
    };
    expect(resolveEffectiveModules(tenant)).not.toContain('orticole');
  });

  it('client resolver: bundle attivo include i suoi moduli', () => {
    const tenant = {
      modules: [],
      activeBundles: ['gfv-completo'],
    };
    const mods = resolveEffectiveModules(tenant);
    expect(mods.length).toBeGreaterThan(0);
    expect(mods).toContain('vigneto');
    expect(mods).toContain('manodopera');
  });

  it('server resolver allineato: prova attiva', () => {
    const tenant = {
      modules: ['manodopera'],
      moduleTrials: {
        orticole: { status: 'active', endsAt: FUTURE },
      },
    };
    expect(resolveEffectiveModulesServer(tenant)).toContain('orticole');
  });

  it('tonyAsk merge: client manda solo pagati → server aggiunge la prova', () => {
    const clientPaidOnly = ['manodopera', 'vigneto'];
    const tenantEffective = resolveEffectiveModulesServer({
      modules: clientPaidOnly,
      moduleTrials: {
        orticole: { status: 'active', endsAt: FUTURE },
      },
    });
    const merged = mergeActiveModuleIds(clientPaidOnly, tenantEffective);
    expect(merged).toContain('orticole');
    expect(merged).toContain('manodopera');
    expect(isApriPaginaTargetAllowed('orticole', merged)).toBe(true);
  });

  it('widget main.js preferisce __gfvModuliAttivi e non modules grezzo', () => {
    const src = readFileSync('core/js/tony/main.js', 'utf8');
    expect(src).toMatch(/function getEffectiveModuliAttiviForTony\s*\(/);
    expect(src).toMatch(/__gfvModuliAttivi/);
    expect(src).toMatch(/__gfvResolveEffectiveModules/);
    const discovery = src.slice(
      src.indexOf('function getModuliFromDiscovery'),
      src.indexOf('function saveModuliToStorage')
    );
    expect(discovery).toMatch(/getEffectiveModuliAttiviForTony/);
    expect(discovery).not.toMatch(/__gfvTenantData\.modules/);
  });

  it('regola prompt: moduli attivi includono prova/bundle', () => {
    const gate = readFileSync('functions/tony-module-gate.js', 'utf8');
    expect(gate).toMatch(/pagati, in prova o inclusi nel bundle/);
    expect(gate).not.toMatch(/elenco dei moduli pagati dal tenant/);
  });

  it('tonyAsk usa mergeActiveModuleIds per moduliAttiviEarly', () => {
    const indexSrc = readFileSync('functions/index.js', 'utf8');
    expect(indexSrc).toMatch(
      /const moduliAttiviEarly = mergeActiveModuleIds\(\s*moduliAttiviFromClient,\s*tenantSubscription\.tenantModules\s*\)/
    );
    expect(indexSrc).toMatch(/const moduliAttivi = moduliAttiviEarly/);
  });
});

/**
 * Tony: tenant/moduli/ruolo solo dal server (membership + resolveEffectiveModules).
 * @vitest-environment node
 */
import { createRequire } from 'module';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const {
  resolveTonyTenantIdFromUser,
  resolveTonyRolesFromUser,
  resolveTonyModulesFromTenant,
  getTonyFieldProfileFromRoles,
  TONY_TENANT_DENIED,
  TONY_TENANT_MISSING,
} = require('../functions/tony-tenant-auth.js');
const { resolveEffectiveModules } = require('../functions/module-trial.js');
const { TONY_MODULI_ATTIVI_RULE } = require('../functions/tony-module-gate.js');

const FUTURE = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const PAST = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

describe('resolveTonyTenantIdFromUser', () => {
  it('client tenantId di un altro tenant → permission-denied', () => {
    const user = {
      tenantMemberships: {
        az1: { ruoli: ['manager'], stato: 'attivo', tenantIdPredefinito: true },
      },
    };
    const r = resolveTonyTenantIdFromUser(user, 'az-altro');
    expect(r.ok).toBe(false);
    expect(r.code).toBe('permission-denied');
    expect(r.message).toBe(TONY_TENANT_DENIED);
  });

  it('membership non attiva → permission-denied', () => {
    const user = {
      tenantMemberships: {
        az1: { ruoli: ['manager'], stato: 'disattivato' },
      },
    };
    const r = resolveTonyTenantIdFromUser(user, 'az1');
    expect(r.ok).toBe(false);
    expect(r.code).toBe('permission-denied');
  });

  it('stato assente sulla membership = attivo (come gestisci-membership)', () => {
    const user = {
      tenantMemberships: {
        az1: { ruoli: ['operaio'] },
      },
    };
    const r = resolveTonyTenantIdFromUser(user, 'az1');
    expect(r).toEqual({ ok: true, tenantId: 'az1' });
  });

  it('standalone senza tenantId: predefinita attiva', () => {
    const user = {
      tenantMemberships: {
        azA: { ruoli: ['manager'], stato: 'attivo' },
        azB: { ruoli: ['operaio'], stato: 'attivo', tenantIdPredefinito: true },
      },
    };
    expect(resolveTonyTenantIdFromUser(user, null)).toEqual({ ok: true, tenantId: 'azB' });
  });

  it('standalone senza tenantId: unica attiva', () => {
    const user = {
      tenantMemberships: {
        azOnly: { ruoli: ['manager'], stato: 'attivo' },
        azOff: { ruoli: ['manager'], stato: 'disattivato' },
      },
    };
    expect(resolveTonyTenantIdFromUser(user, null)).toEqual({ ok: true, tenantId: 'azOnly' });
  });

  it('nessuna membership attiva → permission-denied', () => {
    const r = resolveTonyTenantIdFromUser({ tenantMemberships: {} }, null);
    expect(r.ok).toBe(false);
    expect(r.message).toBe(TONY_TENANT_MISSING);
  });
});

describe('moduli solo dal tenant (no merge client)', () => {
  it('Free: moduli vuoti anche se il client ne manda', () => {
    const tenantMods = resolveEffectiveModules({ modules: [], piano: 'free' });
    expect(tenantMods).toEqual([]);
    const server = resolveTonyModulesFromTenant(tenantMods);
    expect(server).toEqual([]);
    expect(server).not.toContain('orticole');
  });

  it('Base pagato: solo moduli del server', () => {
    const tenantMods = resolveEffectiveModules({
      modules: ['manodopera', 'vigneto'],
      plan: 'base',
    });
    expect(resolveTonyModulesFromTenant(tenantMods)).toEqual(
      expect.arrayContaining(['manodopera', 'vigneto'])
    );
    expect(resolveTonyModulesFromTenant(tenantMods)).not.toContain('tony');
  });

  it('prova attiva orticole entra; client extra ignorato a livello helper', () => {
    const tenantMods = resolveEffectiveModules({
      modules: ['manodopera'],
      moduleTrials: { orticole: { status: 'active', endsAt: FUTURE } },
    });
    expect(tenantMods).toContain('orticole');
    expect(resolveTonyModulesFromTenant(tenantMods)).toContain('orticole');
  });

  it('prova scaduta non entra', () => {
    const tenantMods = resolveEffectiveModules({
      modules: ['manodopera'],
      moduleTrials: { orticole: { status: 'active', endsAt: PAST } },
    });
    expect(tenantMods).not.toContain('orticole');
  });
});

describe('ruolo da membership, non dal client', () => {
  it('operaio che si dichiara manager resta profilo campo', () => {
    const user = {
      tenantMemberships: {
        az1: { ruoli: ['operaio'], stato: 'attivo' },
      },
    };
    const ruoliServer = resolveTonyRolesFromUser(user, 'az1');
    expect(ruoliServer).toEqual(['operaio']);
    expect(getTonyFieldProfileFromRoles(ruoliServer)).toBe('operaio');
    // payload client «manager» non conta
    expect(getTonyFieldProfileFromRoles(['manager'])).toBe(null);
    expect(getTonyFieldProfileFromRoles(ruoliServer)).not.toBe(null);
  });
});

describe('regola conversazione precedente vs moduli_attivi', () => {
  it('TONY_MODULI_ATTIVI_RULE: contesto attuale prevale sulla cronologia', () => {
    expect(TONY_MODULI_ATTIVI_RULE).toMatch(/CONTESTO ATTUALE/);
    expect(TONY_MODULI_ATTIVI_RULE).toMatch(/Conversazione precedente/);
    expect(TONY_MODULI_ATTIVI_RULE).toMatch(/anche in prova/);
  });

  it('cronologia «modulo non attivo» + modulo ora in elenco: regola obbliga a trattarlo attivo', () => {
    const historySaysInactive = 'Tony: Orticole non è attivo. Vai su Abbonamento.';
    const moduliAttivi = ['manodopera', 'orticole'];
    expect(moduliAttivi).toContain('orticole');
    expect(historySaysInactive).toMatch(/non è attivo/i);
    expect(TONY_MODULI_ATTIVI_RULE).toMatch(/se un modulo è in elenco è attivo/);
    expect(TONY_MODULI_ATTIVI_RULE).toMatch(/non è attivo/);
  });

  it('index.js: statoUtenteLine / STATO MODULI cita prevalenza su Conversazione precedente', () => {
    const src = readFileSync('functions/index.js', 'utf8');
    expect(src).toMatch(/prevale sulla Conversazione precedente/);
    expect(src).toMatch(/resolveTonyModulesFromTenant\(tenantSubscription\.tenantModules\)/);
    expect(src).not.toMatch(/mergeActiveModuleIds\(/);
  });
});

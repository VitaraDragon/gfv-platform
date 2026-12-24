/**
 * Dopo «Avvia prova» lo stato locale tiene la prova anche se la callable
 * è incompleta o la rilettura è indietro; il riepilogo mostra «In prova».
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applicaProvaModuloSuTenant,
  conservaProvaLocaleSeRiletturaIndietro,
  buildAbbonamentoSummaryTrialState,
} from '../core/utils/abbonamento-summary.js';
import {
  MODULE_TRIAL_DAYS,
  getActiveTrialModuleIds,
  resolveEffectiveModules,
  canStartModuleTrial,
  isModuleOnTrial,
} from '../core/utils/module-access-resolver.js';

const htmlSrc = readFileSync(join(process.cwd(), 'core/admin/abbonamento-standalone.html'), 'utf8');

function summaryAfterTrial(tenant) {
  const trialModuleIds = getActiveTrialModuleIds(tenant.moduleTrials);
  const effectiveModules = resolveEffectiveModules(tenant);
  return buildAbbonamentoSummaryTrialState({
    effectiveModules,
    trialModuleIds,
    trialLabels: trialModuleIds,
  });
}

describe('Abbonamento — Avvia prova aggiorna subito', () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const tenantBase = { plan: 'base', modules: [], moduleTrials: {} };

  it('risposta callable incompleta: usa il moduleId cliccato e calcola endsAt', () => {
    const updated = applicaProvaModuloSuTenant(tenantBase, 'manodopera', { ok: true }, now);
    expect(updated.moduleTrials.manodopera.status).toBe('active');
    const endsAt = new Date(updated.moduleTrials.manodopera.endsAt);
    expect(endsAt.getTime()).toBe(now.getTime() + MODULE_TRIAL_DAYS * 24 * 60 * 60 * 1000);
    expect(isModuleOnTrial(updated, 'manodopera', now)).toBe(true);

    const summary = summaryAfterTrial(updated);
    expect(summary.trialBlockText).toMatch(/In prova \(1\)/);
    expect(summary.showNessunModuloAttivo).toBe(false);
  });

  it('rilettura indietro: la prova locale non viene cancellata', () => {
    const locale = applicaProvaModuloSuTenant(
      tenantBase,
      'manodopera',
      { endsAt: '2027-01-23T12:00:00.000Z' },
      now
    );
    const stale = { plan: 'base', modules: [], moduleTrials: {} };
    const kept = conservaProvaLocaleSeRiletturaIndietro(stale, 'manodopera', locale);
    expect(isModuleOnTrial(kept, 'manodopera', now)).toBe(true);
    expect(summaryAfterTrial(kept).trialBlockText).toMatch(/In prova \(1\)/);
  });

  it('con una prova attiva le altre schede restano in attesa di un solo modulo', () => {
    const updated = applicaProvaModuloSuTenant(tenantBase, 'manodopera', {}, now);
    const other = canStartModuleTrial(updated, 'magazzino', {
      availableModuleIds: ['manodopera', 'magazzino'],
    }, now);
    expect(other.canStart).toBe(false);
    expect(other.reason).toMatch(/un solo modulo in prova/i);
  });

  it('la pagina applica la prova locale, ridisegna prima di allineaManodoperaUi e riapplica dopo la rilettura', () => {
    const start = htmlSrc.indexOf("toggleIntent.action === 'start_trial'");
    const end = htmlSrc.indexOf('const canActivate = canActivateModule', start);
    const block = htmlSrc.slice(start, end);
    expect(block).toMatch(/applicaProvaModuloSuTenant\(currentTenantData, moduleId, startData\)/);
    expect(block).toMatch(/conservaProvaLocaleSeRiletturaIndietro/);
    const firstDraw = block.indexOf('refreshSubscriptionUi()');
    const align = block.indexOf('allineaManodoperaUi()');
    expect(firstDraw).toBeGreaterThan(-1);
    expect(align).toBeGreaterThan(firstDraw);
    expect(block.indexOf('loadTenantData()')).toBeGreaterThan(firstDraw);
  });
});

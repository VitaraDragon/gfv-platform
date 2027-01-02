/**
 * Navigazione Tony verso hub Registro trattamenti: PAGE_MAP + gate ruolo client.
 */
import { describe, it, expect } from 'vitest';
import { resolveTarget, getUrlForTarget, TONY_PAGE_MAP, TONY_LABEL_MAP } from '../core/js/tony/engine.js';
import {
  isApriPaginaTargetAllowed,
  isApriPaginaTargetRoleAllowed,
  isHubTrattamentiApriPaginaTarget,
  TESTO_HUB_TRATTAMENTI_TONY_RISERVATO
} from '../core/config/tony-module-gate.js';

describe('Tony hub trattamenti APRI_PAGINA', () => {
  it('TONY_PAGE_MAP risolve trattamenti / registro trattamenti all’hub', () => {
    expect(TONY_PAGE_MAP.trattamenti).toContain('trattamenti-hub-standalone.html');
    expect(TONY_PAGE_MAP['registro trattamenti']).toContain('trattamenti-hub-standalone.html');
    expect(resolveTarget('trattamenti')).toBe('trattamenti');
    expect(resolveTarget('registro trattamenti')).toBe('registro trattamenti');
    expect(resolveTarget('hub trattamenti')).toBe('trattamenti');
    expect(getUrlForTarget('trattamenti', '/core/dashboard-standalone.html')).toMatch(
      /trattamenti-hub-standalone\.html/
    );
    expect(getUrlForTarget('registro trattamenti', '/core/dashboard-standalone.html')).toMatch(
      /trattamenti-hub-standalone\.html/
    );
    expect(TONY_LABEL_MAP.trattamenti).toMatch(/trattamenti/i);
  });

  it('non confonde hub con trattamenti vigneto', () => {
    expect(resolveTarget('trattamenti vigneto')).toBe('trattamenti vigneto');
    expect(getUrlForTarget('trattamenti vigneto', '/core/dashboard-standalone.html')).toMatch(
      /modules\/vigneto\/views\/trattamenti-standalone\.html/
    );
    expect(isHubTrattamentiApriPaginaTarget('trattamenti vigneto')).toBe(false);
    expect(isHubTrattamentiApriPaginaTarget('trattamenti')).toBe(true);
  });

  it('modulo + ruolo: hub solo manager/admin con modulo attivo', () => {
    expect(isApriPaginaTargetAllowed('trattamenti', ['trattamenti'])).toBe(true);
    expect(isApriPaginaTargetAllowed('trattamenti', ['vigneto'])).toBe(false);

    expect(isApriPaginaTargetRoleAllowed('trattamenti', ['manager'])).toBe(true);
    expect(isApriPaginaTargetRoleAllowed('trattamenti', ['amministratore'])).toBe(true);
    expect(isApriPaginaTargetRoleAllowed('trattamenti', ['operaio'])).toBe(false);
    expect(isApriPaginaTargetRoleAllowed('trattamenti', ['caposquadra'])).toBe(false);
    expect(isApriPaginaTargetRoleAllowed('registro trattamenti', ['operaio'])).toBe(false);
    expect(isApriPaginaTargetRoleAllowed('trattamenti vigneto', ['operaio'])).toBe(true);
    expect(TESTO_HUB_TRATTAMENTI_TONY_RISERVATO).toMatch(/titolare e all'amministratore/i);
  });
});

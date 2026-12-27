/**
 * Focus sicuro: niente discendente attivo dentro un riquadro aria-hidden.
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { nascondiConFocusSicuro, mostraConFocusSicuro } from '../shared/js/focus-sicuro.js';
import { showConfirmDialog } from '../shared/js/confirm-dialog.js';

function assertFocusFuoriDaNascosti() {
  const attivo = document.activeElement;
  if (!attivo || attivo === document.body) return;
  const nascosto = attivo.closest('[aria-hidden="true"]');
  expect(nascosto).toBeNull();
}

describe('helper focus sicuro', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('sposta il focus sul trigger prima di aria-hidden e inert', () => {
    document.body.innerHTML = `
      <button id="trigger" type="button">Apri</button>
      <nav id="lab"><a id="voce" href="#x">Voce</a></nav>
    `;
    const lab = document.getElementById('lab');
    const voce = document.getElementById('voce');
    const trigger = document.getElementById('trigger');
    mostraConFocusSicuro(lab);
    voce.focus();
    expect(document.activeElement).toBe(voce);
    nascondiConFocusSicuro(lab, trigger);
    expect(lab.getAttribute('aria-hidden')).toBe('true');
    expect(lab.inert).toBe(true);
    expect(document.activeElement).toBe(trigger);
    assertFocusFuoriDaNascosti();
  });
});

describe('confirm-dialog focus sicuro', () => {
  beforeEach(() => {
    document.body.innerHTML = '<button id="prima" type="button">Prima</button>';
    document.getElementById('prima').focus();
  });

  it('alla chiusura il focus non resta nel overlay nascosto', async () => {
    const p = showConfirmDialog({ title: 'Conferma', message: 'Procedo?' });
    const overlay = document.getElementById('gfv-confirm-overlay');
    expect(overlay.getAttribute('aria-hidden')).toBe('false');
    expect(overlay.inert).toBe(false);
    document.getElementById('gfv-confirm-cancel').click();
    await p;
    expect(overlay.getAttribute('aria-hidden')).toBe('true');
    expect(overlay.inert).toBe(true);
    assertFocusFuoriDaNascosti();
    expect(document.activeElement).toBe(document.getElementById('prima'));
  });
});

describe('pelle lab aria-hidden', () => {
  beforeEach(() => {
    document.documentElement.setAttribute('data-gfv-pelle-host', '1');
    document.body.innerHTML = '<h1>Home</h1>';
    window.__gfvFeatureFlags = { preview: true };
    window.matchMedia = vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      addListener: vi.fn()
    }));
  });

  async function montaPelle() {
    vi.resetModules();
    const pelle = await import('../core/js/ui-pelle.js');
    pelle.bootPelle();
    pelle.applyPelleFromFlags();
    await vi.waitFor(() => {
      expect(document.getElementById('gfv-pelle-lab')).toBeTruthy();
    });
    return pelle;
  }

  it.each([
    ['gfv-pelle-lab', 'gfv-pelle-handle'],
    ['gfv-pelle-alt-lab', 'gfv-pelle-alt']
  ])('%s: click voce, backdrop, Escape', async (labId, triggerId) => {
    await montaPelle();
    const trigger = document.getElementById(triggerId);
    const lab = document.getElementById(labId);
    trigger.click();
    expect(lab.getAttribute('aria-hidden')).toBe('false');
    expect(lab.inert).toBe(false);

    const voce = lab.querySelector('a, button');
    if (voce) {
      voce.focus();
      voce.click();
      expect(lab.getAttribute('aria-hidden')).toBe('true');
      expect(lab.inert).toBe(true);
      assertFocusFuoriDaNascosti();
    }

    trigger.click();
    const backdrop = document.getElementById('gfv-pelle-backdrop');
    const voce2 = lab.querySelector('a, button');
    if (voce2) voce2.focus();
    backdrop.click();
    expect(lab.getAttribute('aria-hidden')).toBe('true');
    expect(lab.inert).toBe(true);
    assertFocusFuoriDaNascosti();

    trigger.click();
    const voce3 = lab.querySelector('a, button');
    if (voce3) voce3.focus();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(lab.getAttribute('aria-hidden')).toBe('true');
    expect(lab.inert).toBe(true);
    assertFocusFuoriDaNascosti();
  });
});

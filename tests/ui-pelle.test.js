/**
 * @vitest-environment node
 */

import { describe, test, expect } from 'vitest';
import {
  computePelleState,
  isFieldWorkspacePath,
  isPelleSkippedPath,
  nascondiShellPerProfiloCampo,
  moduleFromPath,
  moduleFromLocation,
  visibleShellEntries,
  homeActionsFromShell,
  moduleMenuEntries,
  accountMenuEntries,
  mapMenuEntries,
  cardsModelFromRows,
  filterPelleListHosts,
  isPelleListHostEnabled,
  PELLE_ACCENT
} from '../core/js/ui-pelle-state.js';

const catalog = {
  terreni: { label: 'Terreni', href: 'terreni-standalone.html' },
  frutteto: { label: 'Frutteto', href: '../modules/frutteto/views/frutteto-dashboard-standalone.html' },
  manodopera: { label: 'Manodopera', href: '../modules/manodopera/views/manodopera-home-standalone.html' },
  trattamenti: {
    label: 'Trattamenti',
    href: '../modules/trattamenti/views/trattamenti-hub-standalone.html'
  },
  statistiche: {
    label: 'Statistiche',
    href: 'statistiche-standalone.html'
  },
  abbonamento: { label: 'Abbonamento', href: 'admin/abbonamento-standalone.html' },
  diarioAttivita: { label: 'Diario attività', href: 'attivita-standalone.html' }
};

describe('ui-pelle stato', () => {
  test('flag spento: data-pelle oggi, niente shell', () => {
    const state = computePelleState({ host: true, flagOn: false, desktop: false, surface: 'home' });
    expect(state.apply).toBe(true);
    expect(state.pelle).toBe('oggi');
    expect(state.mountShell).toBe(false);
    expect(state.mountCards).toBe(false);
    expect(state.mountHome).toBe(false);
  });

  test('Sabbie + Prova: proposta, schede solo sotto 1024', () => {
    const phone = computePelleState({ host: true, flagOn: true, desktop: false, surface: 'home' });
    expect(phone.pelle).toBe('proposta');
    expect(phone.shell).toBe('phone');
    expect(phone.mountShell).toBe(true);
    expect(phone.mountCards).toBe(true);
    expect(phone.mountHome).toBe(true);

    const desk = computePelleState({ host: true, flagOn: true, desktop: true, surface: 'lista' });
    expect(desk.shell).toBe('desktop');
    expect(desk.mountCards).toBe(false);
    expect(desk.mountHome).toBe(false);
  });

  test('pagina senza host e workspace campo non applicano la pelle', () => {
    expect(computePelleState({ host: false, flagOn: true }).apply).toBe(false);
    expect(computePelleState({ host: true, fieldWorkspace: true, flagOn: true }).apply).toBe(false);
    expect(isFieldWorkspacePath('/modules/manodopera/views/field-workspace-standalone.html')).toBe(true);
    expect(isFieldWorkspacePath('/core/dashboard-standalone.html')).toBe(false);
    expect(isPelleSkippedPath('/core/mobile/field-workspace-standalone.html')).toBe(true);
    expect(isPelleSkippedPath('/core/auth/login-standalone.html')).toBe(true);
    expect(isPelleSkippedPath('/modules/magazzino/views/magazzino-home-standalone.html')).toBe(false);
    expect(nascondiShellPerProfiloCampo({ ultimo: 'workspace', ruoli: ['manager'] })).toBe(true);
    expect(nascondiShellPerProfiloCampo({ ultimo: 'dashboard', ruoli: ['operaio'] })).toBe(false);
    expect(nascondiShellPerProfiloCampo({ ultimo: '', ruoli: ['caposquadra'] })).toBe(true);
    expect(nascondiShellPerProfiloCampo({ ultimo: '', ruoli: ['manager', 'caposquadra'] })).toBe(false);
    expect(nascondiShellPerProfiloCampo({ ultimo: '', ruoli: [] })).toBe(false);
    expect(moduleFromPath('/modules/magazzino/views/magazzino-home-standalone.html')).toBe('magazzino');
    expect(moduleFromPath('/modules/vigneto/views/vigneto-dashboard-standalone.html')).toBe('vigneto');
    expect(moduleFromPath('/core/dashboard-standalone.html')).toBe('home');
    expect(moduleFromPath('/core/admin/gestione-lavori-standalone.html')).toBe('lavori');
    expect(moduleFromLocation(
      '/modules/vigneto/views/calcolo-materiali-standalone.html',
      '?coltura=frutteto'
    )).toBe('frutteto');
    expect(moduleFromLocation(
      '/modules/vigneto/views/calcolo-materiali-standalone.html',
      ''
    )).toBe('vigneto');
  });

  test('shell legge il catalogo e nasconde i moduli non attivi', () => {
    const entries = visibleShellEntries(catalog, ['frutteto'], undefined, ['manager']);
    const ids = entries.map((e) => e.id);
    expect(ids[0]).toBe('home');
    expect(ids).toContain('frutteto');
    expect(ids).not.toContain('lavori');
    expect(ids).not.toContain('trattamenti');
    expect(ids).toContain('impostazioni');
    expect(ids).toContain('entrate');
    expect(moduleMenuEntries(entries).map((e) => e.id)).not.toContain('impostazioni');
    expect(moduleMenuEntries(entries).map((e) => e.id)).not.toContain('abbonamento');
    expect(accountMenuEntries(entries).map((e) => e.id)).toEqual(['impostazioni', 'abbonamento', 'guide', 'logout']);
    expect(accountMenuEntries(entries).find((e) => e.id === 'abbonamento').href).toBe('admin/abbonamento-standalone.html');
    expect(accountMenuEntries().find((e) => e.id === 'logout').action).toBe('logout');
    expect(mapMenuEntries()[0].href).toBe('mappa-aziendale-standalone.html');
    expect(ids).toContain('diarioAttivita');
    expect(ids).not.toContain('manodopera');
    const frutteto = entries.find((e) => e.id === 'frutteto');
    expect(frutteto.href).toBe('../modules/frutteto/views/frutteto-dashboard-standalone.html');
    expect(frutteto.label).toBe('Frutteto');
  });

  test('Trattamenti compare nel menu moduli solo se attivo (pagato o in prova)', () => {
    const spento = visibleShellEntries(catalog, ['vigneto'], undefined, ['manager']).map((e) => e.id);
    expect(spento).not.toContain('trattamenti');

    const attivo = visibleShellEntries(catalog, ['trattamenti'], undefined, ['manager']);
    expect(attivo.map((e) => e.id)).toContain('trattamenti');
    expect(moduleMenuEntries(attivo).map((e) => e.id)).toContain('trattamenti');
    const voce = attivo.find((e) => e.id === 'trattamenti');
    expect(voce.href).toBe('../modules/trattamenti/views/trattamenti-hub-standalone.html');
    expect(voce.label).toBe('Trattamenti');
    expect(moduleFromPath('/modules/trattamenti/views/trattamenti-hub-standalone.html')).toBe('trattamenti');
    expect(PELLE_ACCENT.trattamenti).toBe('#2E7D32');
  });

  test('Vendite ed entrate solo per manager/admin', () => {
    const asManager = visibleShellEntries(catalog, [], undefined, ['manager']).map((e) => e.id);
    const asOperaio = visibleShellEntries(catalog, [], undefined, ['operaio']).map((e) => e.id);
    expect(asManager).toContain('entrate');
    expect(asOperaio).not.toContain('entrate');
  });

  test('statistiche resta sulla pagina generale anche con manodopera attiva', () => {
    const entries = visibleShellEntries(catalog, ['manodopera'], undefined);
    const stats = entries.find((e) => e.id === 'statistiche');
    expect(stats.href).toBe('statistiche-standalone.html');
    expect(entries.map((e) => e.id)).not.toContain('diarioAttivita');
    expect(entries.map((e) => e.id)).toContain('lavori');
  });

  test('home: al massimo 6 azioni, il catalogo non è la home', () => {
    const entries = visibleShellEntries(catalog, ['frutteto', 'manodopera'], undefined);
    const actions = homeActionsFromShell(entries);
    expect(actions.length).toBeLessThanOrEqual(6);
    expect(actions.map((a) => a.id)).not.toContain('home');
    expect(actions.map((a) => a.id)).not.toContain('impostazioni');
    expect(actions[0].id).toBe('terreni');
    expect(actions[1].id).toBe('lavori');
  });

  test('Trattamenti compare nelle Azioni rapide anche con molte colture attive', () => {
    const mods = ['vigneto', 'frutteto', 'seminativo', 'orticole', 'trattamenti', 'manodopera'];
    const entries = visibleShellEntries(catalog, mods, undefined, ['manager']);
    expect(moduleMenuEntries(entries).map((e) => e.id)).toContain('trattamenti');
    const actions = homeActionsFromShell(entries);
    expect(actions.map((a) => a.id)).toContain('trattamenti');
    expect(actions.filter((a) => a.id === 'trattamenti')).toHaveLength(1);
    const spento = homeActionsFromShell(
      visibleShellEntries(catalog, ['vigneto', 'frutteto', 'seminativo', 'orticole', 'manodopera'], undefined, ['manager'])
    );
    expect(spento.map((a) => a.id)).not.toContain('trattamenti');
  });

  test('Trattamenti hub nascosto a operaio/caposquadra in menu e Azioni rapide', () => {
    const mods = ['trattamenti', 'vigneto', 'manodopera'];
    for (const ruolo of ['operaio', 'caposquadra']) {
      const entries = visibleShellEntries(catalog, mods, undefined, [ruolo]);
      expect(entries.map((e) => e.id)).not.toContain('trattamenti');
      expect(moduleMenuEntries(entries).map((e) => e.id)).not.toContain('trattamenti');
      expect(homeActionsFromShell(entries).map((a) => a.id)).not.toContain('trattamenti');
    }
    const manager = visibleShellEntries(catalog, mods, undefined, ['manager']);
    expect(manager.map((e) => e.id)).toContain('trattamenti');
    expect(homeActionsFromShell(manager).map((a) => a.id)).toContain('trattamenti');
  });

  test('host con data-gfv-pelle-list=off escluso dalle schede; altri invariati', () => {
    const offHost = {
      getAttribute: (name) => (name === 'data-gfv-pelle-list' ? 'off' : null),
      closest: () => null,
      parentElement: null
    };
    const onHost = {
      getAttribute: (name) => (name === 'data-gfv-pelle-list' ? '' : null),
      closest: () => null,
      parentElement: null
    };
    const plainHost = {
      getAttribute: () => null,
      closest: () => null,
      parentElement: null
    };
    const nestedChild = {
      getAttribute: () => null,
      closest: () => null,
      parentElement: {
        closest: (sel) => (String(sel).includes('table-responsive') ? {} : null)
      }
    };
    const inModal = {
      getAttribute: () => null,
      closest: (sel) => (sel === '.modal' ? {} : null),
      parentElement: null
    };

    expect(isPelleListHostEnabled(offHost)).toBe(false);
    expect(isPelleListHostEnabled(onHost)).toBe(true);
    expect(isPelleListHostEnabled(plainHost)).toBe(true);

    const filtered = filterPelleListHosts([offHost, onHost, plainHost, nestedChild, inModal]);
    expect(filtered).toEqual([onHost, plainHost]);
  });

  test('scheda lista: titolo, 3 fatti, stato e azioni', () => {
    const cards = cardsModelFromRows(
      ['Nome', 'Terreno', 'Data', 'Stato', 'Azioni'],
      [{
        alert: true,
        cells: [
          { text: 'Potatura' },
          { text: 'Campo Olmo' },
          { text: '22 settembre' },
          { text: 'Assegnato', html: '<span class="badge">Assegnato</span>' },
          { text: 'Apri', html: '<button type="button">Apri</button>' }
        ]
      }]
    );
    expect(cards).toHaveLength(1);
    expect(cards[0].title).toBe('Potatura');
    expect(cards[0].facts).toEqual(['Terreno: Campo Olmo', 'Data: 22 settembre']);
    expect(cards[0].statoHtml).toContain('Assegnato');
    expect(cards[0].actionsHtml).toContain('Apri');
    expect(cards[0].alert).toBe(true);
    expect(PELLE_ACCENT.frutteto).toBe('#FF6F00');
    expect(PELLE_ACCENT.seminativo).toBe('#C9A227');
    expect(PELLE_ACCENT.orticole).toBe('#E65100');
  });
});

describe('icone a tratto', () => {
  test('modulo e emoji già in pagina scelgono la stessa famiglia di segni', async () => {
    const { iconNameForModule, iconNameForEmoji, iconSvg } = await import('../core/js/ui-pelle-icons.js');
    expect(iconNameForModule('frutteto')).toBe('apple');
    expect(iconNameForModule('vigneto')).toBe('grape');
    expect(iconNameForModule('seminativo')).toBe('wheat');
    expect(iconNameForModule('orticole')).toBe('sprout');
    expect(iconNameForModule('trattamenti')).toBe('flask');
    expect(iconNameForEmoji('🍎')).toBe('apple');
    expect(iconNameForEmoji('🥬')).toBe('sprout');
    expect(iconNameForEmoji('🌿')).toBe('sprout');
    expect(iconNameForEmoji('👷‍♂️')).toBe('user');
    expect(iconNameForEmoji('sconosciuto')).toBe('mark');
    expect(iconSvg('apple')).toContain('<svg');
    expect(iconSvg('nonesiste')).toContain('circle');
  });
});

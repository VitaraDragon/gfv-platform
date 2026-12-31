/**
 * @vitest-environment node
 * Statistiche del campo e guasto sul solo attrezzo: controlli sul sorgente.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const workspace = readFileSync('core/mobile/js/field-workspace-controller.js', 'utf8');
const segnalazione = readFileSync('core/admin/segnalazione-guasti-standalone.html', 'utf8');
const gestione = readFileSync('core/admin/gestione-guasti-standalone.html', 'utf8');
const mezzoGuasto = readFileSync('core/services/guasto-ripristino.js', 'utf8');

describe('workspace Statistiche e guasto solo attrezzo', () => {
  it('osserva la slide Statistiche e ricarica il riquadro dopo il riordino', () => {
    expect(workspace).toContain('function osservaSlideStatistiche()');
    expect(workspace).toContain('osservaSlideStatistiche();');
    expect(workspace).toContain('function slideStatisticheVisibileOAttiva()');
    expect(workspace).toContain('if (slideStatisticheVisibileOAttiva()) ensureStatsEmbedLoaded();');
    expect(workspace).toContain('data-slide-title="Statistiche"');
  });

  it('il trattore è obbligatorio solo se il componente non è Attrezzo', () => {
    expect(segnalazione).toContain('function aggiornaObbligoTrattore()');
    expect(segnalazione).toContain("componente.value === 'attrezzo'");
    expect(segnalazione).toContain("componenteSelect.addEventListener('change', aggiornaObbligoTrattore)");
  });

  it('in elenco, senza macchina, mostra il nome dell\'attrezzo', () => {
    expect(gestione).toContain('formatMezzoGuasto');
    expect(gestione).toContain("componente === 'attrezzo'");
    expect(mezzoGuasto).toContain('guasto.attrezzoId');
    expect(mezzoGuasto).toContain("if (comp === 'attrezzo') return nomeAttrezzo || '—'");
  });
});

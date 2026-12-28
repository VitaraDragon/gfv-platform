/**
 * Contrasto intestazioni verdi del workspace di campo.
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../core/mobile/css/field-workspace.css'), 'utf8');

function regola(selettore) {
  const re = new RegExp(selettore.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}');
  const m = css.match(re);
  if (!m) throw new Error(`regola ${selettore} non trovata`);
  const dichiarazioni = {};
  m[1].replace(/\/\*[\s\S]*?\*\//g, '').split(';').forEach((d) => {
    const i = d.indexOf(':');
    if (i > 0) dichiarazioni[d.slice(0, i).trim()] = d.slice(i + 1).trim();
  });
  return dichiarazioni;
}

describe('field-workspace.css: contrasto slide-head-brand', () => {
  it('titolo e sottotitolo delle intestazioni verdi restano chiari', () => {
    expect(regola('.slide-head.slide-head-brand h2').color).toBe('#ffffff');
    expect(regola('.slide-head.slide-head-brand p').color).toBe('rgba(255, 255, 255, 0.92)');
  });
});

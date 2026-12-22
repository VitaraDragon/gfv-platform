import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const files = [
  'functions/index.js',
  'docs-sviluppo/GUIDA/TONY/utente/guida.md',
  'core/GUIDA/TONY/utente/guida.md',
];

describe('lessico agricolo di Tony', () => {
  it.each(files)('%s non parla di «cantiere» (tranne la regola che lo vieta)', (rel) => {
    const lines = readFileSync(join(root, rel), 'utf8').split(/\r?\n/);
    const offending = lines.filter((l) => /cantiere/i.test(l) && !/mai "cantiere"/.test(l));
    expect(offending).toEqual([]);
  });

  it('le istruzioni base e avanzate contengono la regola sul lessico agricolo', () => {
    const src = readFileSync(join(root, 'functions/index.js'), 'utf8');
    const rule = 'Parli come chi lavora in agricoltura: di\' "in campo", "in azienda", "in vigna", mai "cantiere".';
    expect(src.split(rule).length - 1).toBe(2);
    expect(src).not.toMatch(/capocantiere/i);
  });
});

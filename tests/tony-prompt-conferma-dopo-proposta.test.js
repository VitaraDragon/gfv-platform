import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

describe('prompt Tony — conferma dopo proposta', () => {
  it('dice di eseguire la proposta dopo sì/ok + grazie, senza salutare', () => {
    const src = readFileSync('functions/index.js', 'utf8');
    expect(src).toMatch(/s[iì]\/ok \+ grazie dopo una tua proposta/i);
    expect(src).toMatch(/esegui la proposta, non salutare/i);
  });
});

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatFieldWorkspaceJobStatoLabel } from '../core/js/tony/tony-lavoro-stato-label.js';

describe('formatFieldWorkspaceJobStatoLabel', () => {
  it('mappa gli stati noti senza underscore né emoji', () => {
    expect(formatFieldWorkspaceJobStatoLabel('in_corso')).toBe('in corso');
    expect(formatFieldWorkspaceJobStatoLabel('assegnato')).toBe('assegnato');
    expect(formatFieldWorkspaceJobStatoLabel('in_standby')).toBe('sospeso per assenza');
    expect(formatFieldWorkspaceJobStatoLabel('sospeso')).toBe('sospeso');
    expect(formatFieldWorkspaceJobStatoLabel('completato_da_approvare')).toBe('da approvare');
    expect(formatFieldWorkspaceJobStatoLabel('completato')).toBe('completato');
    expect(formatFieldWorkspaceJobStatoLabel('da_pianificare')).toBe('da pianificare');
  });

  it('sospeso per maltempo → rinviato', () => {
    expect(formatFieldWorkspaceJobStatoLabel('sospeso', 'Maltempo – pioggia')).toBe('rinviato');
    expect(formatFieldWorkspaceJobStatoLabel('sospeso', 'altro motivo')).toBe('sospeso');
  });

  it('fallback: sostituisce underscore, nessuna _ nell’output', () => {
    expect(formatFieldWorkspaceJobStatoLabel('stato_custom_xyz')).toBe('stato custom xyz');
    expect(formatFieldWorkspaceJobStatoLabel('in_corso')).not.toMatch(/_/);
    expect(formatFieldWorkspaceJobStatoLabel('')).toBe('');
  });

  it('tony-service elenca i lavori con l’helper (niente stato grezzo)', () => {
    const svcSrc = readFileSync(join(process.cwd(), 'core/services/tony-service.js'), 'utf8');
    expect(svcSrc).toMatch(/formatFieldWorkspaceJobStatoLabel\(it\.stato, it\.sospensioneCausa\)/);
    expect(svcSrc).toMatch(/bits\.push\('stato ' \+ st\)/);
    expect(svcSrc).not.toMatch(/bits\.push\('stato ' \+ String\(it\.stato/);
  });
});

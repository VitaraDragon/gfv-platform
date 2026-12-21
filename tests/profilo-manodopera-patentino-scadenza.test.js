/**
 * Quaderno di campagna — scadenza del patentino nella scheda operaio.
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  normalizeProfiloManodopera,
  normalizzaScadenzaPatentino,
  patchProfiloPatentino,
  patentinoScaduto
} from '../core/services/profilo-manodopera-normalize.js';

describe('profilo-manodopera-normalize — scadenza patentino', () => {
  it('scadenza valida, non valida e assente', () => {
    expect(normalizzaScadenzaPatentino('2027-03-31')).toBe('2027-03-31');
    expect(normalizzaScadenzaPatentino(' 2027-03-31 ')).toBe('2027-03-31');
    expect(normalizzaScadenzaPatentino('2027-02-30')).toBeNull();
    expect(normalizzaScadenzaPatentino('31/03/2027')).toBeNull();
    expect(normalizzaScadenzaPatentino('')).toBeNull();
    expect(normalizzaScadenzaPatentino(undefined)).toBeNull();
  });

  it('il profilo letto riporta la scadenza, null se manca', () => {
    expect(normalizeProfiloManodopera({ userId: 'u1', scadenzaPatentino: '2027-03-31' }).scadenzaPatentino).toBe('2027-03-31');
    expect(normalizeProfiloManodopera({ userId: 'u1', scadenzaPatentino: 'domani' }).scadenzaPatentino).toBeNull();
    expect(normalizeProfiloManodopera({ userId: 'u1' }).scadenzaPatentino).toBeNull();
    expect(normalizeProfiloManodopera(null).scadenzaPatentino).toBeNull();
  });

  it('la chiamata senza scadenza resta invariata', () => {
    expect(patchProfiloPatentino('u1', ' PAT-2 ', 'manager')).toEqual({
      userId: 'u1',
      numeroPatentino: 'PAT-2',
      aggiornatoDa: 'manager'
    });
  });

  it('la scadenza entra nella patch solo se passata; non valida diventa null', () => {
    expect(patchProfiloPatentino('u1', 'PAT', 'm', '2027-03-31').scadenzaPatentino).toBe('2027-03-31');
    expect(patchProfiloPatentino('u1', 'PAT', 'm', '').scadenzaPatentino).toBeNull();
    expect(patchProfiloPatentino('u1', 'PAT', 'm', 'boh').scadenzaPatentino).toBeNull();
    const patch = patchProfiloPatentino('u1', 'PAT', 'm', '2027-03-31');
    expect(patch).not.toHaveProperty('skillDichiarate');
    expect(patch).not.toHaveProperty('notaProfilo');
  });

  it('patentino scaduto solo se la data è prima di oggi', () => {
    const oggi = new Date(2026, 11, 21);
    expect(patentinoScaduto('2026-12-20', oggi)).toBe(true);
    expect(patentinoScaduto('2026-12-21', oggi)).toBe(false);
    expect(patentinoScaduto('', oggi)).toBe(false);
    expect(patentinoScaduto('non valida', oggi)).toBe(false);
  });

  it('la scheda ha la scadenza accanto al numero e l\'avviso', () => {
    const html = readFileSync(join(process.cwd(), 'core/admin/gestione-operai-standalone.html'), 'utf8');
    const inizio = html.indexOf('id="scheda-patentino-group"');
    const gruppo = html.slice(inizio, html.indexOf('Salva scheda', inizio));
    expect(gruppo).toContain('id="scheda-numero-patentino"');
    expect(gruppo).toContain('id="scheda-scadenza-patentino"');
    expect(gruppo).toContain('Scadenza patentino');
    expect(gruppo).toContain('Patentino scaduto');
  });
});

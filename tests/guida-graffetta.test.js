/**
 * Guida: navigazione core via graffetta (non «Dashboard → Terreni») e riga Free corretta.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const SORGENTI = {
  'core/GUIDA/CORE/utente/guida-sintesi.md': read('core/GUIDA/CORE/utente/guida-sintesi.md'),
  'docs-sviluppo/GUIDA/CORE/utente/guida-sintesi.md': read('docs-sviluppo/GUIDA/CORE/utente/guida-sintesi.md'),
  'core/GUIDA/CORE/utente/guida.md': read('core/GUIDA/CORE/utente/guida.md'),
  'docs-sviluppo/GUIDA/CORE/utente/guida.md': read('docs-sviluppo/GUIDA/CORE/utente/guida.md'),
  'core/services/tony-guida-app.js': read('core/services/tony-guida-app.js'),
};

const SORGENTI_GRAFFETTA = Object.fromEntries(
  Object.entries(SORGENTI).filter(([file]) => file !== 'core/services/tony-guida-app.js')
);

const VIETATI = [/Dashboard\s*→\s*Terreni/, /Dalla Dashboard apri/i, /Dashboard\s*→\s*Diario/];

describe('guida graffetta', () => {
  for (const [file, src] of Object.entries(SORGENTI_GRAFFETTA)) {
    it(`${file}: cita la graffetta`, () => {
      expect(src).toMatch(/graffetta/i);
    });
    it(`${file}: nessun percorso «Dashboard → Terreni» / «Dalla Dashboard apri»`, () => {
      for (const re of VIETATI) expect(src).not.toMatch(re);
    });
  }

  it('tony-guida-app: menu dei moduli, senza graffetta nel parlato', () => {
    const src = SORGENTI['core/services/tony-guida-app.js'];
    expect(src).not.toMatch(/graffetta/i);
    expect(src).toMatch(/menu dei moduli/i);
    expect(src).toMatch(/pulsante in alto a sinistra/i);
    for (const re of VIETATI) expect(src).not.toMatch(re);
  });

  it('guida-sintesi: Terreni si raggiunge dalla graffetta', () => {
    expect(SORGENTI['core/GUIDA/CORE/utente/guida-sintesi.md']).toMatch(/graffetta in alto a sinistra → Terreni/);
  });

  it('tony-guida-app: Impostazioni resta l’ingranaggio in alto a destra', () => {
    const src = SORGENTI['core/services/tony-guida-app.js'];
    expect(src).toMatch(/Impostazioni[^.]{0,80}ingranaggio[^.]{0,40}alto a destra|alto a destra[^.]{0,60}Impostazioni/);
  });

  it('tornare alla dashboard: graffetta + Home nella stessa frase (sintesi + tony-guida-app)', () => {
    for (const f of [
      'core/GUIDA/CORE/utente/guida-sintesi.md',
      'docs-sviluppo/GUIDA/CORE/utente/guida-sintesi.md',
    ]) {
      const src = SORGENTI[f];
      expect(src, f).toMatch(/graffetta[\s\S]{0,80}Home|Home[\s\S]{0,80}graffetta/i);
      expect(src, f).toMatch(/tornare alla dashboard|tornare alla Dashboard|Per tornare alla dashboard/i);
      // Vietato indicare all'utente di cliccare «Dashboard» nel menu (la voce è Home).
      expect(src, f).not.toMatch(/clicca sulla voce\s+"Dashboard"/i);
      expect(src, f).not.toMatch(/voce\s+"Dashboard"\s+nel menu principale/i);
    }
    const guidaTony = SORGENTI['core/services/tony-guida-app.js'];
    expect(guidaTony).toMatch(/menu dei moduli[\s\S]{0,80}Home|Home[\s\S]{0,80}menu dei moduli/i);
    expect(guidaTony).toMatch(/tornare alla dashboard|tornare alla Dashboard|Per tornare alla dashboard/i);
    expect(guidaTony).not.toMatch(/clicca sulla voce\s+"Dashboard"/i);
    expect(guidaTony).not.toMatch(/voce\s+"Dashboard"\s+nel menu principale/i);
  });

  it('«← Home» / «← Dashboard»: alto a destra OPPURE graffetta → Home; mai «alto a sinistra» da solo', () => {
    for (const f of [
      'core/GUIDA/CORE/utente/guida-sintesi.md',
      'docs-sviluppo/GUIDA/CORE/utente/guida-sintesi.md',
      'core/GUIDA/CORE/utente/guida.md',
      'docs-sviluppo/GUIDA/CORE/utente/guida.md',
      'core/services/tony-guida-app.js',
    ]) {
      const src = SORGENTI[f];
      // Positivo: pulsante di ritorno associato ad «alto a destra».
      expect(src, f).toMatch(/←\s*(Dashboard|Home)»[^.\n]{0,40}alto a destra/i);
      // Negativo: nessuna frase che lega il pulsante ad «alto a sinistra» (senza graffetta/Home di mezzo).
      const frasi = src.split(/(?<=[.;])\s+/);
      for (const frase of frasi) {
        if (!/←\s*(Dashboard|Home)»/.test(frase)) continue;
        if (!/alto a sinistra/i.test(frase)) continue;
        // Ammesso solo se l'alto a sinistra è il menu dei moduli / graffetta → Home.
        expect(frase, f + ' → ' + frase.slice(0, 80)).toMatch(/graffetta[^.;\n]{0,40}alto a sinistra|alto a sinistra[^.;\n]{0,40}graffetta|menu dei moduli[^.;\n]{0,80}alto a sinistra|alto a sinistra[^.;\n]{0,80}menu dei moduli/i);
        expect(frase, f).toMatch(/alto a destra/i);
      }
    }
  });

  it('guida-app/core.md senza «Dashboard ->»', () => {
    const coreApp = read('core/guida-app/core.md');
    const docsApp = read('docs-sviluppo/guida-app/core.md');
    expect(coreApp).not.toMatch(/Dashboard\s*->/);
    expect(docsApp).not.toMatch(/Dashboard\s*->/);
  });

  it('guida-sintesi: riga Free non dice «no Tony» ma Tony Guida nei primi 7 giorni', () => {
    for (const f of ['core/GUIDA/CORE/utente/guida-sintesi.md', 'docs-sviluppo/GUIDA/CORE/utente/guida-sintesi.md']) {
      const riga = SORGENTI[f].split('\n').find((l) => /^- \*\*Free\*\*/.test(l));
      expect(riga, f).toBeTruthy();
      expect(riga).not.toMatch(/\*\*no\*\*\s+Tony\b/i);
      expect(riga).toMatch(/Tony Guida solo nei primi 7 giorni/);
    }
  });

  it('mirror core/GUIDA e docs-sviluppo/GUIDA CORE identici', () => {
    expect(SORGENTI['core/GUIDA/CORE/utente/guida-sintesi.md']).toBe(SORGENTI['docs-sviluppo/GUIDA/CORE/utente/guida-sintesi.md']);
    expect(SORGENTI['core/GUIDA/CORE/utente/guida.md']).toBe(SORGENTI['docs-sviluppo/GUIDA/CORE/utente/guida.md']);
  });
});

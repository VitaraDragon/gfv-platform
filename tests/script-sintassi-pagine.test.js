/**
 * Controllo sintassi degli script dell'app (inline nelle pagine HTML e file .js).
 * Nasce dal blocco dei Report del 29/12/2026: un apostrofo dritto dentro una stringa
 * tra apici singoli («all'Amministratore») rompeva tutto lo script della pagina.
 */
import { describe, test, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { transformSync } from 'esbuild';

const ROOT = path.resolve(__dirname, '..');
const CARTELLE = ['core', 'modules', 'shared'];
const ESCLUSE = new Set(['node_modules', 'vendor', 'dist', 'build', 'coverage', 'test-results', 'docs-sviluppo', 'tests', 'functions']);

function raccogli(dir, out) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || ESCLUSE.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) raccogli(p, out);
    else if (/\.(html|js|mjs)$/.test(e.name)) out.push(p);
  }
  return out;
}

function fileDaControllare() {
  const out = [];
  for (const c of CARTELLE) raccogli(path.join(ROOT, c), out);
  for (const e of fs.readdirSync(ROOT)) if (e.endsWith('.html')) out.push(path.join(ROOT, e));
  return out;
}

function scriptInline(src) {
  const blocchi = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(src))) {
    const attr = m[1];
    if (/\bsrc\s*=/.test(attr)) continue;
    if (/type\s*=\s*["'](application\/(ld\+)?json|importmap|text\/(template|html|x-template))/i.test(attr)) continue;
    blocchi.push({ codice: m[2], riga: src.slice(0, m.index).split('\n').length });
  }
  return blocchi;
}

describe("sintassi degli script dell'app", () => {
  test('nessuno script inline o file .js ha errori di sintassi', () => {
    const errori = [];
    for (const f of fileDaControllare()) {
      const src = fs.readFileSync(f, 'utf8');
      const blocchi = f.endsWith('.html') ? scriptInline(src) : [{ codice: src, riga: 1 }];
      for (const b of blocchi) {
        try {
          transformSync(b.codice, { loader: 'js', format: 'esm', logLevel: 'silent' });
        } catch (e) {
          const err = e.errors?.[0];
          const riga = err?.location ? b.riga + err.location.line - 1 : b.riga;
          errori.push(`${path.relative(ROOT, f)}:${riga} ${err?.text || e.message}`);
        }
      }
    }
    expect(errori).toEqual([]);
  });
});

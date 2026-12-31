/**
 * @vitest-environment node
 * Gate accesso: niente tenantData.modules grezzo nelle aree campo/vigneto/terreni.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();

/** Eccezioni motivate (prezzo, resolver stesso, commenti). */
const ALLOWLIST = [
  /module-access-resolver\.js$/,
  /getPaidModuleIds/,
  // functions/: il resolver server-side (getPaidModuleIds) e la fatturazione leggono i moduli PAGATI di proposito
  /functions[\\/]module-trial\.js$/,
  /functions[\\/]stripe-billing\.js$/,
];

const RAW_PATTERNS = [
  /tenantData\s*\??\.\s*modules/,
  /tenant\s*\??\.\s*modules/,
  /\btd\s*\??\.\s*modules/,
  /\.data\(\)\s*\.modules/,
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(js|html)$/.test(name)) out.push(p);
  }
  return out;
}

function cartelleViewsModuli() {
  const root = join(ROOT, 'modules');
  const out = [];
  for (const name of readdirSync(root)) {
    const views = join(root, name, 'views');
    try {
      if (statSync(views).isDirectory()) out.push(views);
    } catch (e) { /* modulo senza views */ }
  }
  return out;
}

function cartelleServicesModuli() {
  const root = join(ROOT, 'modules');
  const out = [];
  for (const name of readdirSync(root)) {
    const services = join(root, name, 'services');
    try {
      if (statSync(services).isDirectory()) out.push(services);
    } catch (e) { /* modulo senza services */ }
  }
  return out;
}

/** functions/ senza node_modules (walk salta già node_modules). */
function functionsDir() {
  return join(ROOT, 'functions');
}

function lineeGrezze(filePath) {
  const src = readFileSync(filePath, 'utf8');
  const lines = src.split(/\r?\n/);
  const hits = [];
  lines.forEach((line, i) => {
    if (ALLOWLIST.some((re) => re.test(line) || re.test(filePath))) return;
    if (/getPaidModuleIds|prezzo|price|billing|Stripe/i.test(line)) return;
    if (/console\.(log|info|warn|debug)/.test(line)) return;
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    if (RAW_PATTERNS.some((re) => re.test(line))) {
      // ok se è solo dentro resolveEffectiveModules / commento esplicito paid
      if (/resolveEffectiveModules|hasModuleAccessFromTenant|getPaidModuleIds|\/\/.*modules/.test(line)) {
        return;
      }
      hits.push({ line: i + 1, text: line.trim() });
    }
  });
  return hits;
}

describe('nessun gate grezzo su tenant.modules (#23/#31)', () => {
  const dirs = [
    join(ROOT, 'core', 'mobile'),
    join(ROOT, 'core', 'js'),
    join(ROOT, 'modules', 'vigneto', 'js'),
    join(ROOT, 'modules', 'frutteto', 'js'),
    join(ROOT, 'modules', 'seminativo', 'js'),
    join(ROOT, 'modules', 'vendemmia-meccanica', 'js'),
    join(ROOT, 'core', 'admin'),
    functionsDir(),
    ...cartelleServicesModuli(),
    ...cartelleViewsModuli(),
  ];
  const files = [
    join(ROOT, 'core', 'terreni-standalone.html'),
    join(ROOT, 'core', 'statistiche-standalone.html'),
    join(ROOT, 'core', 'segnatura-ore-standalone.html'),
    ...dirs.flatMap((d) => walk(d)),
  ];

  it('file sotto core/mobile, core/js, views dei moduli, vigneto/js e terreni-standalone non decidono accesso con .modules grezzo', () => {
    const violazioni = [];
    for (const f of files) {
      const hits = lineeGrezze(f);
      for (const h of hits) {
        violazioni.push(`${relative(ROOT, f)}:${h.line}: ${h.text}`);
      }
    }
    expect(violazioni, violazioni.join('\n')).toEqual([]);
  });
});

describe('import non persi passando a resolveEffectiveModules', () => {
  const attesi = [
    ['modules/vigneto/js/vigneti-page.js', 'getAllVigneti'],
    ['modules/vigneto/js/calcolo-materiali-page.js', 'getAllPianificazioni'],
    ['modules/vigneto/js/pianifica-impianto-page.js', 'createPianificazione'],
    ['modules/vigneto/js/potatura-page.js', 'resolveAuthUser'],
    ['modules/vigneto/js/vendemmia-page.js', 'getAllMacchine'],
    ['modules/vigneto/js/vigneto-dashboard-page.js', 'resolveAuthUser'],
    ['modules/vigneto/js/vigneto-statistiche-page.js', 'resolveAuthUser'],
  ];

  it('ogni simbolo è ancora in un import', () => {
    for (const [file, symbol] of attesi) {
      const src = readFileSync(join(ROOT, file), 'utf8');
      expect(src, file + ' → ' + symbol).toMatch(new RegExp('import\\s*\\{[^}]*\\b' + symbol + '\\b'));
    }
  });
});

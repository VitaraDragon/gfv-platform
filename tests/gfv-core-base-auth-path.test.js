/**
 * Base di core per loader Tony e shell: /core/auth/ deve risolvere a ../
 * fuori da GitHub Pages, senza cambiare gli altri percorsi.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const bootstrapSrc = readFileSync(join(process.cwd(), 'core/js/gfv-tony-tenant-bootstrap.js'), 'utf8');
const loaderSrc = readFileSync(join(process.cwd(), 'core/js/gfv-tony-loader.js'), 'utf8');

function extractNamedFunction(src, name) {
  const needle = 'function ' + name + '(';
  const start = src.indexOf(needle);
  if (start < 0) throw new Error('Funzione non trovata: ' + name);
  let i = src.indexOf('{', start);
  let depth = 0;
  for (; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error('Funzione non chiusa: ' + name);
}

function resolveWith(src, name, pathname, origin) {
  const fnSrc = extractNamedFunction(src, name);
  const fakeWindow = {
    location: {
      pathname,
      origin: origin || 'https://gfv-platform-app.web.app',
    },
  };
  return new Function('window', fnSrc + '\nreturn ' + name + '();')(fakeWindow);
}

const AUTH_PATHS = [
  '/core/auth/login-standalone.html',
  '/core/auth/registrazione-standalone.html',
  '/core/auth/registrazione-invito-standalone.html',
  '/core/auth/reset-password-standalone.html',
];

describe('resolveCoreBase — pagine /core/auth/', () => {
  it.each(AUTH_PATHS)('bootstrap shell: %s → ../', (pathname) => {
    expect(resolveWith(bootstrapSrc, 'resolveCoreBaseForShell', pathname)).toBe('../');
  });

  it.each(AUTH_PATHS)('loader: %s → ../', (pathname) => {
    expect(resolveWith(loaderSrc, 'resolveCoreBase', pathname)).toBe('../');
  });

  it('casi già noti restano invariati', () => {
    const cases = [
      ['/core/admin/abbonamento-standalone.html', '../'],
      ['/modules/magazzino/views/prodotti-standalone.html', '../../../core/'],
      ['/core/dashboard-standalone.html', ''],
    ];
    for (const [pathname, expected] of cases) {
      expect(resolveWith(bootstrapSrc, 'resolveCoreBaseForShell', pathname)).toBe(expected);
      expect(resolveWith(loaderSrc, 'resolveCoreBase', pathname)).toBe(expected);
    }
  });

  it('GitHub Pages resta sul prefisso /gfv-platform/core', () => {
    const origin = 'https://vitaradragon.github.io';
    const pathname = '/gfv-platform/core/auth/login-standalone.html';
    expect(resolveWith(bootstrapSrc, 'resolveCoreBaseForShell', pathname, origin)).toBe(
      origin + '/gfv-platform/core'
    );
    expect(resolveWith(loaderSrc, 'resolveCoreBase', pathname, origin)).toBe(
      origin + '/gfv-platform/core'
    );
  });
});

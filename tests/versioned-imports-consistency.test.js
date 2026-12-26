/**
 * Gli import ESM non devono portare un ?v= statico: il Service Worker
 * serviva quelle URL in cache-first e un export nuovo restava invisibile.
 * Restano ammessi i token di build a runtime (es. loader Tony).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const SCAN = ['core', 'modules', 'shared', 'tests'];

function walk(dir, acc) {
    for (const name of readdirSync(dir)) {
        if (name === 'node_modules') continue;
        const abs = path.join(dir, name);
        if (statSync(abs).isDirectory()) walk(abs, acc);
        else if (/\.(js|mjs|html)$/.test(name)) acc.push(abs);
    }
    return acc;
}

function raccogliImportVersionati() {
    const hits = [];
    const re = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/gi;
    const files = SCAN.flatMap((dir) => walk(path.join(root, dir), []));
    for (const abs of files) {
        const src = readFileSync(abs, 'utf8');
        re.lastIndex = 0;
        let match;
        while ((match = re.exec(src))) {
            const spec = match[1] || '';
            if (/[?&]v=[^&'"\s]+/.test(spec)) {
                hits.push(`${path.relative(root, abs).replace(/\\/g, '/')} -> ${spec}`);
            }
        }
    }
    return hits;
}

describe('import ESM senza ?v= statici', () => {
    it('nessun import statico o dinamico porta un ?v= hardcoded', () => {
        expect(raccogliImportVersionati()).toEqual([]);
    });

    it('il loader Tony può ancora aggiungere ?v= a runtime', () => {
        const src = readFileSync(path.join(root, 'core/js/tony-widget-standalone.js'), 'utf8');
        expect(src).toMatch(/import\('\.\/tony\/main\.js\?v='\s*\+\s*encodeURIComponent\(TONY_LOADER_BUILD\)\)/);
    });
});

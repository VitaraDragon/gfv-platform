/**
 * Fallback workspace mobile e hub Report: niente splash o pagina bianca appesi.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('workspace mobile: fallback se il controller non parte', () => {
    const html = readFileSync('core/mobile/field-workspace-standalone.html', 'utf8');

    it('l\'import del controller ha un catch visibile con Ricarica', () => {
        expect(html).toContain("await import('./js/field-workspace-controller.js')");
        expect(html).toMatch(/catch\s*\(\s*errController\s*\)/);
        expect(html).toContain('Aggiornamento in corso o connessione instabile. Ricarica la pagina.');
        expect(html).toContain("btn.textContent = 'Ricarica'");
        expect(html).toContain('field-workspace-reload');
    });
});

describe('standalone-bootstrap: GFVStandaloneReady si chiude sempre', () => {
    const src = readFileSync('core/js/standalone-bootstrap.js', 'utf8');

    it('il return della guardia workspace risolve comunque la Promise', () => {
        const i = src.indexOf("avviaGuardiaRottaCampo() === 'workspace'");
        expect(i).toBeGreaterThan(-1);
        const blocco = src.slice(i, i + 220);
        expect(blocco).toContain('settleStandaloneReady(true)');
        expect(blocco).toContain('resolve()');
        expect(blocco).toMatch(/return;/);
    });
});

describe('hub Report: stato visibile, try/catch e Riprova', () => {
    const html = readFileSync('modules/report/views/report-dashboard-standalone.html', 'utf8');

    it('mostra Carico i report finché auth e gating non finiscono', () => {
        expect(html).toContain('id="report-loading"');
        expect(html).toContain('Carico i report…');
        expect(html).not.toMatch(/id="report-loading"[^>]*hidden/);
    });

    it('il callback auth è in try/catch e c\'è un timeout con Riprova', () => {
        expect(html).toContain('onAuthStateChanged(auth, async (user) => {');
        expect(html).toMatch(/onAuthStateChanged\(auth, async \(user\) => \{\s*try \{/);
        expect(html).toContain('REPORT_LOAD_TIMEOUT_MS');
        expect(html).toContain('id="report-retry"');
        expect(html).toContain('Riprova');
        expect(html).toContain('Non riesco a caricare i report. Controlla la connessione e riprova.');
    });
});

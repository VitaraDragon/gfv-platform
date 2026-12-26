/**
 * Ritocchi UI: ore mobile con virgola, durata 1 giorno / N giorni,
 * ettari Statistiche, etichetta periodo macchine, badge ore dashboard.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fraseConteggio } from '../shared/js/plurale-it.js';
import { formattaEttariIt } from '../shared/js/formato-quantita.js';
import { formatIntervalloDateIt } from '../core/js/date-format-it.js';

describe('ore mobile in validazione', () => {
    it('3.5 si legge 3,50 con la virgola italiana', () => {
        const src = readFileSync('core/mobile/js/field-workspace-controller.js', 'utf8');
        expect(src).toContain("toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })");
        expect(src).not.toMatch(/oreNette \|\| 0\)\.toFixed\(2\)/);
        expect(Number(3.5).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })).toBe('3,50');
    });
});

describe('durata prevista: 1 giorno / N giorni', () => {
    it('fraseConteggio accorda il singolare', () => {
        expect(fraseConteggio(1, 'giorno', 'giorni')).toBe('1 giorno');
        expect(fraseConteggio(2, 'giorno', 'giorni')).toBe('2 giorni');
    });

    it('lista, dettaglio, campo, mappa e segna ore usano fraseConteggio', () => {
        const files = [
            'core/admin/js/gestione-lavori-controller.js',
            'core/admin/lavori-caposquadra-standalone.html',
            'core/js/dashboard-maps.js',
            'core/segnatura-ore-standalone.html'
        ];
        for (const f of files) {
            const src = readFileSync(f, 'utf8');
            expect(src).toContain("fraseConteggio(");
            expect(src).not.toMatch(/durataPrevista\} giorni/);
            expect(src).not.toMatch(/durataPrevista \|\| 0\} giorni/);
            expect(src).not.toMatch(/durataPrevista \|\| 'N\/A'\} giorni/);
        }
    });
});

describe('Statistiche: ettari e periodo macchine', () => {
    it('0 ettari resta 0,00', () => {
        expect(formattaEttariIt(0)).toBe('0,00');
        const controller = readFileSync('core/js/statistiche-controller.js', 'utf8');
        const html = readFileSync('core/statistiche-standalone.html', 'utf8');
        expect(controller).toContain('formattaEttariIt(superficieAffitto)');
        expect(html).toContain('formattaEttariIt(superficieAffitto)');
        expect(controller).not.toContain("formattaQuantitaIt(superficieAffitto, 2) || '0'");
        expect(html).not.toContain("formattaQuantitaIt(superficieAffitto, 2) || '0'");
    });

    it('sui 3 mesi l\'etichetta ore macchine legge il periodo attivo', () => {
        const controller = readFileSync('core/js/statistiche-controller.js', 'utf8');
        expect(controller).toContain('utils.getPeriodoIso');
        expect(controller).toMatch(/loadStatisticheMacchine[\s\S]*getPeriodoIso/);
        expect(formatIntervalloDateIt('2026-10-01', '2026-12-26')).toBe('01/10/2026 - 26/12/2026');
    });
});

describe('Dashboard: badge ore da validare', () => {
    it('la validazione invalida il prefetch e la dashboard ascolta pageshow', () => {
        const ore = readFileSync('core/services/ore-service.js', 'utf8');
        const dash = readFileSync('core/dashboard-standalone.html', 'utf8');
        expect(ore).toContain('invalidaPrefetchDashboardOre');
        expect(ore).toContain('clearDashboardCountsPrefetch');
        expect(dash).toContain("addEventListener('pageshow'");
        expect(dash).toContain('invalidateDashboardCountsSnapshot');
        expect(dash).toContain('clearDashboardCountsPrefetch');
    });
});

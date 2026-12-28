/**
 * @vitest-environment jsdom
 *
 * Ritocchi: nome attrezzo in Officina & Guasti, una sola icona nei guasti
 * operaio, «Miscela prevista» nel dettaglio lavoro, reset miscela su nuovo lavoro.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../core/services/firebase-service.js', () => ({
    collection: (...args) => ({ path: args.slice(1).join('/') }),
    doc: (...args) => ({ path: args.slice(1).join('/') }),
    getDocs: async () => ({ forEach() {} }),
    getDoc: async () => ({ exists: () => false, data: () => ({}) }),
    updateDoc: vi.fn(async () => {}),
    addDoc: vi.fn(async () => ({ id: 'nuovo' })),
    Timestamp: { fromDate: (d) => ({ toDate: () => d }) },
    serverTimestamp: () => ({ server: true }),
    deleteField: () => ({ delete: true }),
    query: (...args) => args,
    where: (...args) => args,
    orderBy: (...args) => args
}));

vi.mock('../core/js/standalone-alert.js', () => ({
    showStandaloneAlert: vi.fn()
}));

vi.mock('../core/services/tenant-service.js', () => ({
    hasModuleAccess: vi.fn(async () => false)
}));

import { htmlMiscelaPrevistaDettaglio, loadDettaglioOverview } from '../core/admin/js/gestione-lavori-controller.js';
import { escapeHtml } from '../core/admin/js/gestione-lavori-utils.js';
import {
    annullaBozzaLavoro,
    openCreaModal,
    openModificaModal
} from '../core/admin/js/gestione-lavori-events.js';
import { scriviMiscelaNelForm, testoAnteprimaMiscela } from '../shared/js/registro-trattamenti-lavoro.js';
import { formatMezzoGuasto } from '../core/services/guasto-ripristino.js';

const ROOT = process.cwd();
const guastiListSrc = readFileSync(join(ROOT, 'modules/macchine/views/guasti-list-standalone.html'), 'utf8');
const segnalazioneSrc = readFileSync(join(ROOT, 'core/admin/segnalazione-guasti-standalone.html'), 'utf8');

const MISCELA = {
    ettolitriPerEttaro: 4,
    ettolitriTotali: 8,
    prodotti: [
        { nome: 'FOLPAN 80 WDG', dosePerEttaro: 1.5, quantita: 3, unita: 'kg', dosePerEttolitro: 0.375 },
        { nome: 'KARATE ZEON', dosePerEttaro: 0.2, quantita: 0.4, unita: 'L', dosePerEttolitro: 0.05 }
    ]
};

function caricaGetMacchinaNome(macchineList) {
    return (guasto) => formatMezzoGuasto(guasto, macchineList);
}

function costruisciRigaGuastoOperaio(guasto, macchineList) {
    const start = segnalazioneSrc.indexOf("const componenteGuasto = guasto.componenteGuasto || 'trattore';");
    const endMark = 'titolo = macchinaNome;';
    const end = segnalazioneSrc.indexOf(endMark, start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const blocco = segnalazioneSrc.slice(start, end + endMark.length);
        const fn = new Function(
        'guasto',
        'macchineList',
        't',
        'linguaGuasto',
        'formatMezzoGuasto',
        `
        let tipoIcon = '❓';
        let titolo = '';
        ${blocco}
        return { tipoIcon, titolo, riga: tipoIcon + ' ' + titolo };
        `
    );
    return fn(guasto, macchineList, (chiave) => chiave, () => 'it', formatMezzoGuasto);
}

function contaIcone(testo) {
    return (String(testo).match(/🚜|⚙️/g) || []).length;
}

function formLavoroConMiscela() {
    document.body.innerHTML = `
      <div id="lavoro-modal" class="modal">
        <form id="lavoro-form">
          <h3 id="modal-title"></h3>
          <input id="lavoro-id">
          <input id="lavoro-nome">
          <select id="lavoro-categoria-principale"><option value=""></option></select>
          <select id="lavoro-sottocategoria"><option value=""></option></select>
          <div id="lavoro-sottocategoria-group"></div>
          <div id="tipo-lavoro-group">
            <select id="lavoro-tipo-lavoro">
              <option value="">—</option>
              <option value="Trattamento fitosanitario">Trattamento fitosanitario</option>
            </select>
          </div>
          <select id="lavoro-terreno"><option value=""></option><option value="t1">Vigna</option></select>
          <input id="lavoro-data-inizio" type="date">
          <input id="lavoro-durata" type="number">
          <select id="lavoro-stato">
            <option value="assegnato">Assegnato</option>
            <option value="in_corso">In corso</option>
          </select>
          <textarea id="lavoro-note"></textarea>
          <input id="lavoro-prodotti-usati">
          <div id="lavoro-miscela-section">
            <select id="lavoro-miscela-prodotto"><option value="">— Nessun prodotto —</option></select>
            <input id="lavoro-miscela-nome">
            <input id="lavoro-miscela-dose-ha">
            <select id="lavoro-miscela-avversita"><option value="">—</option></select>
            <input id="lavoro-acqua-hl-ha">
            <input id="lavoro-acqua-hl-tot">
            <table><tbody id="tbody-miscela-lavoro"></tbody></table>
            <p id="lavoro-miscela-anteprima"></p>
          </div>
          <button type="submit">Salva</button>
        </form>
      </div>
    `;
}

describe('Officina & Guasti: nome attrezzo nella colonna Mezzo', () => {
    const macchineList = [
        { id: 'tr1', nome: 'Fiat 880' },
        { id: 'at1', nome: 'Vendemmiatrice Pellenc' }
    ];

    it('con solo attrezzoId mostra il nome dell\'attrezzo, anche nel contesto Tony', () => {
        const getMacchinaNome = caricaGetMacchinaNome(macchineList);
        expect(getMacchinaNome({ macchinaId: null, attrezzoId: 'at1' })).toBe('Vendemmiatrice Pellenc');
        expect(guastiListSrc).toContain('macchina: getMacchinaNome(g)');
        expect(guastiListSrc).toContain('getMacchinaNome(g)');
        expect(guastiListSrc).toContain('formatMezzoGuasto');
    });

    it('con componente attrezzo mostra l\'attrezzo anche se c\'è macchinaId', () => {
        const getMacchinaNome = caricaGetMacchinaNome(macchineList);
        expect(getMacchinaNome({ componenteGuasto: 'attrezzo', macchinaId: 'tr1', attrezzoId: 'at1' })).toBe('Vendemmiatrice Pellenc');
    });

    it('con entrambi i mezzi mostra trattore e attrezzo', () => {
        const getMacchinaNome = caricaGetMacchinaNome(macchineList);
        expect(getMacchinaNome({ componenteGuasto: 'entrambi', macchinaId: 'tr1', attrezzoId: 'at1' })).toBe('Fiat 880 + Vendemmiatrice Pellenc');
    });

    it('senza macchina e senza attrezzo resta il trattino', () => {
        const getMacchinaNome = caricaGetMacchinaNome(macchineList);
        expect(getMacchinaNome({ macchinaId: null, attrezzoId: null })).toBe('—');
        expect(getMacchinaNome({ attrezzoId: 'manca' })).toBe('—');
    });
});

describe('Segnalazione guasti operaio: una sola icona', () => {
    const macchineList = [
        { id: 'tr1', nome: 'Fiat 880' },
        { id: 'at1', nome: 'Vendemmiatrice Pellenc' }
    ];

    it('il nome del mezzo non porta già l\'icona', () => {
        expect(segnalazioneSrc).not.toMatch(/macchinaNome = `🚜 /);
        expect(segnalazioneSrc).not.toMatch(/macchinaNome = `⚙️ /);
        expect(segnalazioneSrc).toContain('${tipoIcon} ${titolo}');
    });

    it('trattore e attrezzo in elenco hanno una sola icona', () => {
        const trattore = costruisciRigaGuastoOperaio(
            { componenteGuasto: 'trattore', macchinaId: 'tr1' },
            macchineList
        );
        expect(trattore.riga).toBe('🚜 Fiat 880');
        expect(contaIcone(trattore.riga)).toBe(1);

        const attrezzo = costruisciRigaGuastoOperaio(
            { componenteGuasto: 'attrezzo', attrezzoId: 'at1' },
            macchineList
        );
        expect(attrezzo.riga).toBe('⚙️ Vendemmiatrice Pellenc');
        expect(contaIcone(attrezzo.riga)).toBe(1);
    });
});

describe('Dettaglio lavoro: Miscela prevista', () => {
    beforeEach(() => {
        document.body.innerHTML = '<div id="dettaglio-overview-content"></div>';
    });

    it('htmlMiscelaPrevistaDettaglio mostra l\'anteprima e scappa l\'HTML', () => {
        const html = htmlMiscelaPrevistaDettaglio({
            miscelaPrevista: {
                prodotti: [{ nome: 'FOLPAN <b>80</b>', dosePerEttaro: 1.5, quantita: 3, unita: 'kg' }],
                ettolitriPerEttaro: 4,
                ettolitriTotali: 8
            }
        }, escapeHtml);
        expect(html).toContain('Miscela prevista');
        expect(html).toContain('FOLPAN &lt;b&gt;80&lt;/b&gt;');
        expect(html).not.toContain('FOLPAN <b>80</b>');
        expect(htmlMiscelaPrevistaDettaglio({ miscelaPrevista: null }, escapeHtml)).toBe('');
        expect(htmlMiscelaPrevistaDettaglio({}, escapeHtml)).toBe('');
    });

    it('loadDettaglioOverview disegna Miscela prevista solo se c\'è anteprima', async () => {
        const lavoroCon = {
            id: 'lav1',
            nome: 'Trattamento vigna',
            terrenoId: 't1',
            stato: 'assegnato',
            durataPrevista: 1,
            miscelaPrevista: MISCELA
        };
        await loadDettaglioOverview(
            'lav1',
            [lavoroCon],
            [{ id: 't1', nome: 'Vigna', superficie: 2 }],
            [],
            'tenant-1',
            {},
            async () => ({ superficieLavorata: 0 }),
            escapeHtml,
            (stato) => stato,
            false
        );
        const conMiscela = document.getElementById('dettaglio-overview-content').innerHTML;
        expect(conMiscela).toContain('Miscela prevista');
        expect(conMiscela).toContain('Totale per il campo');
        expect(conMiscela).toContain('FOLPAN 80 WDG');

        document.getElementById('dettaglio-overview-content').innerHTML = '';
        await loadDettaglioOverview(
            'lav2',
            [{ id: 'lav2', nome: 'Potatura', terrenoId: 't1', stato: 'assegnato', durataPrevista: 1 }],
            [{ id: 't1', nome: 'Vigna', superficie: 2 }],
            [],
            'tenant-1',
            {},
            async () => ({ superficieLavorata: 0 }),
            escapeHtml,
            (stato) => stato,
            false
        );
        expect(document.getElementById('dettaglio-overview-content').innerHTML).not.toContain('Miscela prevista');
    });
});

describe('Crea Nuovo Lavoro: miscela sempre pulita', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        window.__tonyLavoroBozzaNonSalvata = null;
        window.__tonyNuovaCreazioneLavoro = false;
        window.__tonyChiusuraLavoroSalvata = false;
        formLavoroConMiscela();
    });

    it('dopo Annulla di una Modifica con miscela, Crea riparte senza prodotti né righe extra', async () => {
        const lavoro = {
            id: 'lav-miscela',
            nome: 'Trattamento vigna',
            terrenoId: 't1',
            tipoLavoro: 'Trattamento fitosanitario',
            stato: 'assegnato',
            durataPrevista: 1,
            dataInizio: new Date(2026, 11, 20, 12, 0, 0, 0),
            miscelaPrevista: MISCELA
        };
        await openModificaModal(
            'lav-miscela',
            { currentLavoroId: null, terreniList: [{ id: 't1', nome: 'Vigna' }] },
            () => {},
            [lavoro],
            [{ nome: 'Trattamento fitosanitario', categoriaId: 'cat-tratt' }],
            false,
            false,
            null, null, null, null, null, null, null, null, null, null, null, null, null
        );
        expect(document.getElementById('lavoro-miscela-dose-ha').value).toBe('');
        expect(document.querySelectorAll('#tbody-miscela-lavoro tr[data-extra]').length).toBe(2);
        expect(document.querySelector('#tbody-miscela-lavoro .miscela-dose-extra').value).toBe('1.5');

        annullaBozzaLavoro({ currentLavoroId: 'lav-miscela' }, () => {});
        expect(document.querySelectorAll('#tbody-miscela-lavoro tr').length).toBe(0);
        expect(document.getElementById('lavoro-miscela-anteprima').textContent).toBe('');

        await openCreaModal(
            { currentLavoroId: null },
            () => {},
            false,
            false,
            null, null, null, null, null, null, null, null, null, null
        );
        expect(document.getElementById('modal-title').textContent).toBe('Crea Nuovo Lavoro');
        expect(document.getElementById('lavoro-miscela-nome').value).toBe('');
        expect(document.getElementById('lavoro-miscela-dose-ha').value).toBe('');
        expect(document.getElementById('lavoro-acqua-hl-ha').value).toBe('');
        expect(document.querySelectorAll('#tbody-miscela-lavoro tr').length).toBe(0);
        expect(document.getElementById('lavoro-miscela-anteprima').textContent).toBe('');
    });

    it('Crea Nuovo Lavoro azzera anche se restano righe extra dopo un reset incompleto', async () => {
        scriviMiscelaNelForm(MISCELA);
        document.getElementById('lavoro-miscela-anteprima').textContent = testoAnteprimaMiscela(MISCELA);
        document.getElementById('lavoro-form').reset();
        expect(document.querySelectorAll('#tbody-miscela-lavoro tr[data-extra]').length).toBe(2);

        await openCreaModal(
            { currentLavoroId: null },
            () => {},
            false,
            false,
            null, null, null, null, null, null, null, null, null, null
        );
        expect(document.querySelectorAll('#tbody-miscela-lavoro tr').length).toBe(0);
        expect(document.getElementById('lavoro-miscela-dose-ha').value).toBe('');
        expect(document.getElementById('lavoro-miscela-anteprima').textContent).toBe('');
    });
});

import { describe, it, expect } from 'vitest';
import {
    puoAprireSegnalazioneGuasti,
    ritornoWorkspaceCampoDaGuasti,
    hrefRitornoSegnalazioneGuasti,
    etichettaRitornoSegnalazioneGuasti,
    primoTenantIdUtente,
    testoOpzioneTrattore,
    deveTentareSospensioneLavoroGuasto,
    esitoSegnalazioneGuasto,
    testoConfermaSegnalazione,
    vistaSegnalazionePerModuli,
    scegliLavoroPredefinitoGuasto,
    mezziDaLavoroGuasto,
    macchinePerSegnalazioneGuasto,
} from '../core/js/field-guasti-access.js';
import {
    voceCambiaAziendaVisibile,
    vociMenuCampo,
    ritornoValidazioneOre,
    menuCampoAbilitato,
} from '../core/mobile/js/field-menu-visibility.js';

describe('segnalazione guasti — profilo campo', () => {
    it('operaio, caposquadra, manager e amministratore possono aprire la pagina', () => {
        expect(puoAprireSegnalazioneGuasti(['operaio'])).toBe(true);
        expect(puoAprireSegnalazioneGuasti(['caposquadra'])).toBe(true);
        expect(puoAprireSegnalazioneGuasti(['manager', 'caposquadra'])).toBe(true);
        expect(puoAprireSegnalazioneGuasti(['manager'])).toBe(true);
        expect(puoAprireSegnalazioneGuasti(['amministratore'])).toBe(true);
    });

    it('manager e admin non sono profilo campo puro; contabile non apre la pagina', () => {
        expect(ritornoWorkspaceCampoDaGuasti(['manager', 'operaio'])).toBe(false);
        expect(puoAprireSegnalazioneGuasti([])).toBe(false);
        expect(puoAprireSegnalazioneGuasti(['contabile'])).toBe(false);
    });

    it('tendina mezzi: tutti i non dismessi, anche per il manager', () => {
        const elenco = macchinePerSegnalazioneGuasto([
            { id: 't1', nome: 'Trattore 1', stato: 'disponibile', tipoMacchina: 'trattore' },
            { id: 't2', nome: 'Trattore 2', stato: 'in_uso', tipoMacchina: 'trattore' },
            { id: 't3', nome: 'Vecchio', stato: 'dismesso', tipoMacchina: 'trattore' },
            { id: 'a1', nome: 'Erpice', stato: 'disponibile', tipoMacchina: 'attrezzo' },
            { id: '', nome: 'senza-id' },
            null,
        ]);
        expect(elenco.map((m) => m.id)).toEqual(['t1', 't2', 'a1']);
    });

    it('capo dal desktop torna in dashboard', () => {
        expect(etichettaRitornoSegnalazioneGuasti(['caposquadra'])).toBe('← Dashboard');
        expect(hrefRitornoSegnalazioneGuasti(['caposquadra'])).toMatch(/dashboard-standalone\.html/);
    });

    it('capo da from=field torna al campo', () => {
        expect(etichettaRitornoSegnalazioneGuasti(['Caposquadra'], null, 'field')).toBe('← Campo');
        expect(hrefRitornoSegnalazioneGuasti(['caposquadra'], null, 'field')).toMatch(/field-workspace-standalone\.html/);
        expect(etichettaRitornoSegnalazioneGuasti(['caposquadra'], null, 'mobile')).toBe('← Campo');
    });

    it('manager con from=field torna in dashboard', () => {
        expect(etichettaRitornoSegnalazioneGuasti(['manager', 'caposquadra'], null, 'field')).toBe('← Dashboard');
        expect(hrefRitornoSegnalazioneGuasti(['manager', 'operaio'], null, 'field')).toMatch(/dashboard-standalone\.html/);
        expect(hrefRitornoSegnalazioneGuasti(['amministratore', 'caposquadra'], null, 'mobile')).toMatch(/dashboard-standalone\.html/);
    });

    it('operaio da desktop torna in dashboard', () => {
        expect(etichettaRitornoSegnalazioneGuasti(['operaio'])).toBe('← Dashboard');
        expect(hrefRitornoSegnalazioneGuasti(['operaio'], null, '')).toMatch(/dashboard-standalone\.html/);
    });

    it('risolve il tenant dalla membership se manca tenantId', () => {
        expect(primoTenantIdUtente({ tenantId: 'az-a' })).toBe('az-a');
        expect(primoTenantIdUtente({
            tenantMemberships: {
                'az-b': { stato: 'attivo' },
                'az-c': { stato: 'sospeso' },
            },
        })).toBe('az-b');
        expect(primoTenantIdUtente(null)).toBeNull();
    });

    it('select trattore: messaggio se non ce ne sono', () => {
        expect(testoOpzioneTrattore(0)).toBe('Nessun trattore disponibile');
        expect(testoOpzioneTrattore(2)).toBe('-- Seleziona trattore --');
    });

    it('sospende il lavoro se è del caposquadra, se l’utente è manager, o se l’operaio è sul lavoro autonomo', () => {
        const suo = { caposquadraId: 'capo-1' };
        expect(deveTentareSospensioneLavoroGuasto({
            ruoli: ['caposquadra'], uid: 'capo-1', lavoro: suo,
        })).toBe(true);
        expect(deveTentareSospensioneLavoroGuasto({
            ruoli: ['caposquadra'], uid: 'capo-2', lavoro: suo,
        })).toBe(false);
        expect(deveTentareSospensioneLavoroGuasto({
            ruoli: ['operaio'], uid: 'op-1', lavoro: { operaioId: 'op-1' },
        })).toBe(true);
        expect(deveTentareSospensioneLavoroGuasto({
            ruoli: ['manager'], uid: 'mgr-1', lavoro: suo,
        })).toBe(true);
    });

    it('operaio di squadra non sospende; caposquadra di un altro lavoro nemmeno', () => {
        expect(deveTentareSospensioneLavoroGuasto({
            ruoli: ['operaio'],
            uid: 'ion',
            lavoro: { caposquadraId: 'marco', operaioId: null },
        })).toBe(false);
        expect(deveTentareSospensioneLavoroGuasto({
            ruoli: ['caposquadra'],
            uid: 'capo-2',
            lavoro: { caposquadraId: 'capo-1' },
        })).toBe(false);
    });
});

describe('esitoSegnalazioneGuasto', () => {
    it('principale ok e secondaria negata: chiude con avviso', () => {
        const esito = esitoSegnalazioneGuasto({
            scritturaPrincipaleOk: true,
            secondarie: [{ nome: 'macchina', ok: false, errore: 'Missing or insufficient permissions' }],
        });
        expect(esito.chiudi).toBe(true);
        expect(esito.successo).toBe(true);
        expect(esito.errore).toBeNull();
        expect(esito.avvisi).toEqual([
            'Non ho potuto aggiornare lo stato della macchina/il lavoro: avvisa il tuo responsabile.',
        ]);
    });

    it('principale ko: errore, il form resta aperto', () => {
        const esito = esitoSegnalazioneGuasto({
            scritturaPrincipaleOk: false,
            secondarie: [{ nome: 'principale', ok: false, errore: 'Missing or insufficient permissions' }],
        });
        expect(esito.chiudi).toBe(false);
        expect(esito.successo).toBe(false);
        expect(esito.avvisi).toEqual([]);
        expect(esito.errore).toBe('Missing or insufficient permissions');
    });

    it('tutto ok: chiude senza avvisi', () => {
        const esito = esitoSegnalazioneGuasto({
            scritturaPrincipaleOk: true,
            secondarie: [{ nome: 'lavoro', ok: true }],
        });
        expect(esito).toEqual({ chiudi: true, successo: true, avvisi: [], info: [], errore: null });
    });

    it('sospensione lavoro fallita: avviso chiaro, segnalazione comunque salvata', () => {
        const esito = esitoSegnalazioneGuasto({
            scritturaPrincipaleOk: true,
            secondarie: [{ nome: 'lavoro', ok: false, errore: 'Missing or insufficient permissions' }],
        });
        expect(esito.chiudi).toBe(true);
        expect(esito.successo).toBe(true);
        expect(esito.avvisi).toEqual([
            'La segnalazione è salvata, ma non sono riuscito a sospendere il lavoro collegato. Avvisa il caposquadra o il manager.',
        ]);
    });

    it('sospensione non tentata: info, senza avviso di errore', () => {
        const esito = esitoSegnalazioneGuasto({
            scritturaPrincipaleOk: true,
            secondarie: [{ nome: 'lavoro', ok: false, errore: 'non-tentata' }],
        });
        expect(esito.chiudi).toBe(true);
        expect(esito.successo).toBe(true);
        expect(esito.avvisi).toEqual([]);
        expect(esito.info).toEqual(['sospensione-non-tentata']);
        const banner = testoConfermaSegnalazione({ dalCampo: true, haAvvisi: false, info: esito.info });
        expect(banner.dettaglio).toBe('Segnalazione inviata. Il lavoro lo sospende il caposquadra o il manager.');
        expect(banner.dettaglio).not.toMatch(/Non ho potuto aggiornare/);
        expect(banner.tornaAutomatico).toBe(false);
        expect(banner.mostraTornaWorkspace).toBe(false);
    });
});

describe('vistaSegnalazionePerModuli', () => {
    it('senza parco macchine resta solo la segnalazione generica', () => {
        expect(vistaSegnalazionePerModuli(['manodopera'])).toEqual({
            mostraMacchina: false,
            tipoIniziale: 'generico',
        });
        expect(vistaSegnalazionePerModuli([])).toEqual({
            mostraMacchina: false,
            tipoIniziale: 'generico',
        });
        expect(vistaSegnalazionePerModuli(undefined).mostraMacchina).toBe(false);
    });

    it('con parco macchine il guasto alla macchina resta la scelta iniziale', () => {
        expect(vistaSegnalazionePerModuli(['manodopera', 'parcoMacchine'])).toEqual({
            mostraMacchina: true,
            tipoIniziale: 'macchina',
        });
    });
});

describe('testoConfermaSegnalazione', () => {
    it('dal campo torna da solo; con avviso resta e offre il pulsante', () => {
        expect(testoConfermaSegnalazione({ dalCampo: true, haAvvisi: false })).toEqual({
            titolo: 'Segnalazione inviata. Grazie.',
            dettaglio: 'Torno al workspace…',
            tornaAutomatico: true,
            mostraTornaWorkspace: false,
        });
        const conAvviso = testoConfermaSegnalazione({ dalCampo: true, haAvvisi: true });
        expect(conAvviso.tornaAutomatico).toBe(false);
        expect(conAvviso.mostraTornaWorkspace).toBe(true);
        expect(testoConfermaSegnalazione({ dalCampo: false, haAvvisi: false }).dettaglio)
            .toContain('I Miei Guasti Segnalati');
        const nellaScheda = testoConfermaSegnalazione({ dalCampo: true, haAvvisi: false, incorporata: true });
        expect(nellaScheda.tornaAutomatico).toBe(false);
        expect(nellaScheda.mostraTornaWorkspace).toBe(false);
    });
});

describe('scegliLavoroPredefinitoGuasto', () => {
    const oggi = new Date(2026, 9, 19, 8, 14);
    const futuro = {
        id: 'concimazione',
        stato: 'assegnato',
        nome: 'Concimazione di fondo',
        dataInizio: new Date(2026, 9, 19, 12, 0),
        macchinaId: 'tr-nuovo',
        attrezzoId: 'at-nuovo',
    };
    const inCorso = {
        id: 'prova-222',
        stato: 'in_corso',
        nome: 'PROVA #222',
        dataInizio: new Date(2026, 9, 17, 8, 0),
        macchinaId: 'tr-vecchio',
    };

    it('un lavoro futuro non vince su uno in corso', () => {
        expect(scegliLavoroPredefinitoGuasto([futuro, inCorso], { oggi }).id).toBe('prova-222');
        const iniziato = {
            id: 'sant-albino',
            stato: 'assegnato',
            dataInizio: new Date(2026, 9, 17, 12, 0),
        };
        expect(scegliLavoroPredefinitoGuasto([futuro, iniziato], { oggi }).id).toBe('sant-albino');
        expect(scegliLavoroPredefinitoGuasto([
            { id: 'corso-vecchio', stato: 'in_corso', dataInizio: new Date(2026, 9, 17, 8, 0) },
            { id: 'assegnato-recente', stato: 'assegnato', dataInizio: new Date(2026, 9, 18, 12, 0) },
        ], { oggi }).id).toBe('corso-vecchio');
    });

    it('vince il lavoroId dell’URL, se è tra i lavori dell’operaio', () => {
        expect(scegliLavoroPredefinitoGuasto([futuro, inCorso], {
            oggi,
            lavoroId: 'concimazione',
        }).id).toBe('concimazione');
        expect(scegliLavoroPredefinitoGuasto([futuro, inCorso], {
            oggi,
            lavoroId: 'non-suo',
        }).id).toBe('prova-222');
    });

    it('a parità di inizio sceglie il lavoro autonomo già partito', () => {
        const inizio = new Date(2026, 9, 19, 8, 0);
        const adesso = new Date(2026, 9, 19, 10, 0);
        const squadra = {
            id: 'sq',
            stato: 'assegnato',
            caposquadraId: 'capo',
            dataInizio: inizio,
            macchinaId: 'tr-1',
            attrezzoId: 'at-1',
        };
        const autonomo = {
            id: 'au',
            stato: 'assegnato',
            operaioId: 'op',
            dataInizio: inizio,
        };
        expect(scegliLavoroPredefinitoGuasto([squadra, autonomo], { oggi: adesso }).id).toBe('au');
        const squadraPiuRecente = {
            id: 'sq-recente',
            stato: 'assegnato',
            caposquadraId: 'capo',
            dataInizio: new Date(2026, 9, 18, 12, 0),
            macchinaId: 'tr-2',
        };
        const autonomoVecchio = {
            id: 'au-vecchio',
            stato: 'assegnato',
            operaioId: 'op',
            dataInizio: new Date(2026, 9, 17, 12, 0),
        };
        expect(scegliLavoroPredefinitoGuasto([autonomoVecchio, squadraPiuRecente], {
            oggi: new Date(2026, 9, 19, 15, 0),
        }).id).toBe('sq-recente');
    });

    it('il futuro più vicino precede un lavoro sospeso', () => {
        const lontano = { id: 'lontano', stato: 'assegnato', dataInizio: new Date(2026, 9, 25, 12, 0) };
        const vicino = { id: 'vicino', stato: 'assegnato', dataInizio: new Date(2026, 9, 20, 12, 0) };
        const sospeso = { id: 'sosp', stato: 'sospeso', dataInizio: new Date(2026, 9, 17, 12, 0) };
        expect(scegliLavoroPredefinitoGuasto([lontano, sospeso, vicino], { oggi }).id).toBe('vicino');
        expect(scegliLavoroPredefinitoGuasto([sospeso], { oggi }).id).toBe('sosp');
    });
});

describe('mezziDaLavoroGuasto', () => {
    it('un lavoro senza mezzi svuota trattore e attrezzo', () => {
        expect(mezziDaLavoroGuasto({ id: 'au', operaioId: 'op' })).toEqual({
            trattoreId: null,
            attrezzoId: null,
        });
        expect(mezziDaLavoroGuasto(null)).toEqual({
            trattoreId: null,
            attrezzoId: null,
        });
        expect(mezziDaLavoroGuasto({
            id: 'sq',
            macchinaId: 'tr-1',
            attrezzoId: 'at-1',
        })).toEqual({
            trattoreId: 'tr-1',
            attrezzoId: 'at-1',
        });
        expect(mezziDaLavoroGuasto({ macchinaId: 'tr-1', attrezzoId: '  ' })).toEqual({
            trattoreId: 'tr-1',
            attrezzoId: null,
        });
    });
});

describe('menu campo', () => {
    it('voceCambiaAziendaVisibile solo da due aziende', () => {
        expect(voceCambiaAziendaVisibile(0)).toBe(false);
        expect(voceCambiaAziendaVisibile(1)).toBe(false);
        expect(voceCambiaAziendaVisibile(2)).toBe(true);
        expect(voceCambiaAziendaVisibile(null)).toBe(false);
    });

    it('vociMenuCampo: niente validazione né guasto, cambia azienda da due', () => {
        expect(vociMenuCampo({ ruoli: ['operaio'], moduli: ['manodopera'], numeroAziende: 1 })).toEqual({
            validazioneOre: false,
            segnalaGuasto: false,
            cambiaAzienda: false,
        });
        expect(vociMenuCampo({
            ruoli: ['caposquadra'],
            moduli: ['manodopera', 'parcoMacchine'],
            numeroAziende: 2,
        })).toEqual({
            validazioneOre: false,
            segnalaGuasto: false,
            cambiaAzienda: true,
        });
        expect(vociMenuCampo({
            ruoli: ['operaio', 'caposquadra'],
            moduli: ['parcoMacchine'],
            numeroAziende: 1,
        }).validazioneOre).toBe(false);
        expect(vociMenuCampo({
            ruoli: ['manager', 'operaio'],
            moduli: ['parcoMacchine'],
            numeroAziende: 2,
        }).segnalaGuasto).toBe(false);
    });

    it('ritornoValidazioneOre', () => {
        expect(ritornoValidazioneOre({ da: 'field', ruoli: ['caposquadra'] })).toEqual({
            etichetta: '← Campo',
            href: '../mobile/field-workspace-standalone.html',
        });
        expect(ritornoValidazioneOre({ ruoli: ['operaio'] }).etichetta).toBe('← Campo');
        expect(ritornoValidazioneOre({ da: 'field', ruoli: ['manager', 'caposquadra'] })).toEqual({
            etichetta: '← Dashboard',
            href: '../dashboard-standalone.html',
        });
        expect(ritornoValidazioneOre({ ruoli: ['manager'] })).toEqual({
            etichetta: '← Dashboard',
            href: '../dashboard-standalone.html',
        });
        expect(ritornoValidazioneOre({ da: 'field', ruoli: ['manager'] }).href).toBe('../dashboard-standalone.html');
        expect(ritornoValidazioneOre({ ruoli: ['caposquadra'] })).toEqual({
            etichetta: '← Campo',
            href: '../mobile/field-workspace-standalone.html',
        });
        expect(ritornoValidazioneOre({ da: 'field', ruoli: ['operaio'] }).etichetta).toBe('← Campo');
        expect(ritornoValidazioneOre({ da: 'field' })).toEqual({
            etichetta: '← Campo',
            href: '../mobile/field-workspace-standalone.html',
        });
        expect(ritornoValidazioneOre({ da: 'field', ruoli: [] })).toEqual({
            etichetta: '← Campo',
            href: '../mobile/field-workspace-standalone.html',
        });
        expect(ritornoValidazioneOre({ ruoloSingolo: 'caposquadra' }).etichetta).toBe('← Campo');
        expect(ritornoValidazioneOre({ da: 'field', ruoli: ['amministratore', 'caposquadra'] }).etichetta).toBe('← Dashboard');
    });

    it('menuCampoAbilitato', () => {
        expect(menuCampoAbilitato(false)).toBe(false);
        expect(menuCampoAbilitato(undefined)).toBe(false);
        expect(menuCampoAbilitato(true)).toBe(true);
    });
});

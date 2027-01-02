/**
 * Regole validazione ore: operai (caposquadra) vs ore del caposquadra (manager).
 */

import { isLavoroSolaLettura } from '../../shared/js/storico-sola-lettura.js';

export function isLavoroSquadra(lavoroData) {
    return Boolean(lavoroData?.caposquadraId && !lavoroData?.operaioId);
}

export function isLavoroAutonomo(lavoroData) {
    return Boolean(lavoroData?.operaioId && !lavoroData?.caposquadraId);
}

/** Ore segnate dal caposquadra assegnato su un lavoro di squadra. */
export function isOraDelCaposquadraSuLavoroSquadra(oraData, lavoroData) {
    if (!isLavoroSquadra(lavoroData)) return false;
    const capoId = String(lavoroData.caposquadraId || '');
    const operaioId = String(oraData?.operaioId || '');
    return Boolean(capoId && operaioId && capoId === operaioId);
}

/**
 * L'ora compare nella coda di validazione dell'utente corrente?
 */
export function oreVisibileInCodaValidazione({ oraData, lavoroData, userId, isCaposquadra, isManager }) {
    const uid = String(userId || '');
    if (isManager) {
        if (isLavoroAutonomo(lavoroData)) return true;
        return isOraDelCaposquadraSuLavoroSquadra(oraData, lavoroData);
    }
    if (isCaposquadra) {
        if (!isLavoroSquadra(lavoroData)) return false;
        if (String(lavoroData.caposquadraId) !== uid) return false;
        return !isOraDelCaposquadraSuLavoroSquadra(oraData, lavoroData);
    }
    return false;
}

export function assertUtentePuoValidareOra({ oraData, lavoroData, userId, isCaposquadra, isManager }) {
    if (oreVisibileInCodaValidazione({ oraData, lavoroData, userId, isCaposquadra, isManager })) {
        return;
    }
    if (isOraDelCaposquadraSuLavoroSquadra(oraData, lavoroData)) {
        throw new Error('Le ore del caposquadra sono validate dal titolare');
    }
    if (isLavoroAutonomo(lavoroData)) {
        throw new Error('Solo il Titolare può validare ore di lavori autonomi');
    }
    if (isLavoroSquadra(lavoroData)) {
        throw new Error('Non sei il caposquadra assegnato a questo lavoro');
    }
    throw new Error('Lavoro non valido (deve essere assegnato a caposquadra o operaio)');
}

/**
 * Conteggio ore da_validare nella coda di default del ruolo corrente.
 * Stessa regola di Validazione Ore (`oreVisibileInCodaValidazione`).
 * @param {object} lavoroData
 * @param {Array} oreRecords
 * @param {{ userId?: string, isCaposquadra?: boolean, isManager?: boolean }} [flags]
 * @returns {number}
 */
export function contaOreCodaValidazioneSuLavoro(lavoroData, oreRecords, flags = {}) {
    const isManager = flags.isManager !== false;
    const isCaposquadra = !!flags.isCaposquadra;
    const userId = flags.userId || '';
    let n = 0;
    const list = Array.isArray(oreRecords) ? oreRecords : [];
    for (const rec of list) {
        const data = rec && typeof rec.data === 'function' ? rec.data() : rec;
        if (!data || data.stato !== 'da_validare') continue;
        if (oreVisibileInCodaValidazione({
            oraData: data,
            lavoroData,
            userId,
            isCaposquadra,
            isManager
        })) {
            n += 1;
        }
    }
    return n;
}

/** Conteggio ore da_validare visibili al manager (autonomi + ore capo su squadra). */
export function contaOreManagerDaValidareSuLavoro(lavoroData, oreRecords) {
    return contaOreCodaValidazioneSuLavoro(lavoroData, oreRecords, { isManager: true });
}

/**
 * Quante ore da_validare sono in elenco ma non nella coda di chi guarda.
 * Le già validate o rifiutate non contano. Una riga già visibile non si conta due volte.
 * @param {object[]|undefined|null} righe
 * @param {object[]|undefined|null} visibili
 * @returns {number}
 */
function contaOreDaValidareNonVisibili(righe, visibili) {
    const tutte = Array.isArray(righe) ? righe : [];
    const viste = Array.isArray(visibili) ? visibili : [];
    const visteId = new Set();
    const visteRef = new Set();
    for (const riga of viste) {
        if (!riga || typeof riga !== 'object') continue;
        visteRef.add(riga);
        if (riga.id != null && riga.id !== '') visteId.add(String(riga.id));
    }
    let n = 0;
    for (const riga of tutte) {
        if (!riga || riga.stato !== 'da_validare') continue;
        const lavoro = riga.lavoro || riga.lavoroData || null;
        const terreno = riga.terreno
            || (lavoro && lavoro.terreno && typeof lavoro.terreno === 'object' ? lavoro.terreno : null);
        if (isLavoroSolaLettura(lavoro, terreno)) continue;
        if (visteRef.has(riga)) continue;
        if (riga.id != null && riga.id !== '' && visteId.has(String(riga.id))) continue;
        n += 1;
    }
    return n;
}

/**
 * Testo della coda vuota. Non cambia chi vede le ore.
 * Il manager senza coda propria vede le ore degli operai ancora dal caposquadra.
 * Caposquadra e gli altri ruoli tengono il testo di prima.
 * @param {{ isManager?: boolean, isCaposquadra?: boolean, righe?: object[], visibili?: object[] }} [args]
 * @returns {{ titolo: string, dettaglio: string, inAttesaCapisquadra: string }}
 */
export function testoCodaValidazioneVuota(args) {
    const { isManager = false, isCaposquadra = false, righe, visibili } = args || {};
    const titolo = 'Nessuna ora da validare';
    if (!(isManager && !isCaposquadra)) {
        return {
            titolo,
            dettaglio: 'Tutte le ore sono state validate o rifiutate',
            inAttesaCapisquadra: ''
        };
    }
    const n = contaOreDaValidareNonVisibili(righe, visibili);
    let inAttesaCapisquadra = '';
    if (n === 1) inAttesaCapisquadra = '1 ora in attesa dei capisquadra';
    else if (n > 1) inAttesaCapisquadra = `${n} ore in attesa dei capisquadra`;
    return {
        titolo,
        dettaglio: 'Nessuna ora da validare da te',
        inAttesaCapisquadra
    };
}

function oreNetteRiga(riga) {
    const n = Number(riga && riga.oreNette);
    return Number.isFinite(n) ? n : 0;
}

function lavoroDellaRiga(riga) {
    return (riga && (riga.lavoro || riga.lavoroData)) || null;
}

function terrenoDellaRiga(riga, lavoro) {
    if (riga && riga.terreno) return riga.terreno;
    if (lavoro && lavoro.terreno && typeof lavoro.terreno === 'object') return lavoro.terreno;
    return null;
}

/**
 * Riparto ore da validare: coda di chi guarda, attesa capisquadra, totale aziendale.
 * Non cambia chi può validare.
 * @param {object[]|null|undefined} righe
 * @param {{ userId?: string, isCaposquadra?: boolean, isManager?: boolean }} [ctx]
 * @returns {{
 *   oreCodaCorrente: number,
 *   righeCodaCorrente: object[],
 *   oreInAttesaCapisquadra: number,
 *   righeInAttesaCapisquadra: object[],
 *   oreTotaliAziendali: number
 * }}
 */
export function ripartisciOreDaValidare(righe, ctx) {
    const flags = ctx || {};
    const lista = Array.isArray(righe) ? righe : [];
    const righeCodaCorrente = [];
    const righeInAttesaCapisquadra = [];
    let oreCodaCorrente = 0;
    let oreInAttesaCapisquadra = 0;
    let oreTotaliAziendali = 0;

    for (const riga of lista) {
        if (!riga || riga.stato !== 'da_validare') continue;
        const lavoro = lavoroDellaRiga(riga);
        const terreno = terrenoDellaRiga(riga, lavoro);
        if (isLavoroSolaLettura(lavoro, terreno)) continue;
        const ore = oreNetteRiga(riga);
        oreTotaliAziendali += ore;
        const visibile = oreVisibileInCodaValidazione({
            oraData: riga,
            lavoroData: lavoro,
            userId: flags.userId,
            isCaposquadra: !!flags.isCaposquadra,
            isManager: !!flags.isManager
        });
        if (visibile) {
            righeCodaCorrente.push(riga);
            oreCodaCorrente += ore;
            continue;
        }
        if (
            flags.isManager
            && isLavoroSquadra(lavoro)
            && !isOraDelCaposquadraSuLavoroSquadra(riga, lavoro)
        ) {
            righeInAttesaCapisquadra.push(riga);
            oreInAttesaCapisquadra += ore;
        }
    }

    return {
        oreCodaCorrente,
        righeCodaCorrente,
        oreInAttesaCapisquadra,
        righeInAttesaCapisquadra,
        oreTotaliAziendali
    };
}

function testoOreMinutiSempre(oreDecimali) {
    const n = Number(oreDecimali);
    if (!Number.isFinite(n) || n <= 0) return '0h 00min';
    const ore = Math.floor(n + 1e-9);
    let minuti = Math.round((n - ore) * 60);
    let oreOut = ore;
    if (minuti >= 60) {
        oreOut += 1;
        minuti = 0;
    }
    return `${oreOut}h ${String(minuti).padStart(2, '0')}min`;
}

/**
 * Riga informativa per il Manager: ore operai ancora dai capisquadra + totale aziendale.
 * @param {{ oreInAttesaCapisquadra?: number, oreTotaliAziendali?: number }} riparto
 * @returns {string}
 */
export function testoOreInAttesaCapisquadraManager(riparto) {
    const attesa = Number(riparto && riparto.oreInAttesaCapisquadra) || 0;
    if (!(attesa > 0)) return '';
    const totale = Number(riparto && riparto.oreTotaliAziendali) || 0;
    return `+ ${testoOreMinutiSempre(attesa)} di operai in squadra in attesa di validazione dai capisquadra (totale aziendale: ${testoOreMinutiSempre(totale)})`;
}

/**
 * Sottotitolo Statistiche / Report: totale aziendale con riparto se serve.
 * @param {{ oreTotaliAziendali?: number, oreInAttesaCapisquadra?: number, oreCodaManager?: number }} riparto
 * @returns {string}
 */
export function testoOreDaValidareAziendali(riparto) {
    const totale = Number(riparto && riparto.oreTotaliAziendali) || 0;
    const attesa = Number(riparto && riparto.oreInAttesaCapisquadra) || 0;
    const base = 'Totale aziendale (Titolare + Capisquadra)';
    if (!(attesa > 0)) return base;
    const manager = Number(riparto && riparto.oreCodaManager);
    const parteManager = Number.isFinite(manager) ? manager : Math.max(0, totale - attesa);
    return `${base}: ${testoOreMinutiSempre(parteManager)} da validare in ufficio, ${testoOreMinutiSempre(attesa)} in attesa dei capisquadra`;
}

/**
 * Testi briefing Tony dashboard (ops): prodotti sotto scorta, guasti, scadenze mezzi.
 * Pure helpers — allineati a functions/index.js (buildSummarySottoScorta) e tony-quick-replies (formatGuastiAperti).
 * @module core/js/dashboard-tony-briefing-text
 */

import { STATI_GUASTO_CHIUSI } from '../services/guasto-stati.js';
import { fraseConteggio, fraseAltriEccedenti } from '../../shared/js/plurale-it.js';
import { etichettaGravitaGuasto } from '../../shared/js/etichetta-gravita-guasto.js';
import {
    filtroGravitaGuastiDaMessaggio,
    filtroStatoGuastiDaMessaggio,
    filtraGuastiPerGravitaEStato,
} from '../../shared/js/filtro-guasti-tony.js';
import { isProdottoSottoScortaONegativo } from '../../shared/js/prodotto-sotto-scorta.js';
import { buildScadenze } from '../../modules/parco-macchine/services/scadenze-macchine-utils.js';
const TIPI_FLOTTA = ['automezzo', 'veicolo', 'furgone'];

function isTipoFlottaBriefing(tipo) {
    return TIPI_FLOTTA.includes((tipo || '').toLowerCase());
}

function formatGiacenzaBriefing(val) {
    if (val == null || val === '') return 'non indicata';
    const n = Number(val);
    if (!Number.isFinite(n)) return String(val);
    let rounded = Math.round(n * 1000) / 1000;
    if (!Number.isFinite(rounded) || Object.is(rounded, -0) || Math.abs(rounded) < 0.0005) rounded = 0;
    if (Math.abs(rounded - Math.round(rounded)) < 1e-9) return String(Math.round(rounded));
    return rounded.toFixed(3).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
}

/**
 * @param {Array<{ id?: string, data?: () => object }|object>} prodottiDocsOrRows
 * @returns {{ count: number, summarySottoScorta: string }}
 */
export function buildSottoScortaBriefingFromProdotti(prodottiDocsOrRows) {
    const sottoZero = [];
    const sottoScorta = [];
    (prodottiDocsOrRows || []).forEach(function (row) {
        const data = row && typeof row.data === 'function' ? row.data() : row;
        if (!data || data.attivo === false) return;
        if (!isProdottoSottoScortaONegativo(data)) return;
        const gRaw = data.giacenza;
        const g = gRaw != null && gRaw !== '' ? Number(gRaw) : null;
        const nome = String(data.nome || data.codice || row.id || '').trim() || String(row.id || 'Prodotto');
        if (g != null && Number.isFinite(g) && g < 0) {
            sottoZero.push(nome + ' (' + formatGiacenzaBriefing(g) + ')');
            return;
        }
        sottoScorta.push(nome);
    });

    const count = sottoZero.length + sottoScorta.length;
    if (count === 0) {
        return {
            count: 0,
            summarySottoScorta:
                'Nessun prodotto sotto scorta tra quelli con soglia minima impostata.',
        };
    }

    const parti = [];
    if (sottoZero.length) {
        const names = sottoZero.slice(0, 12);
        const more = sottoZero.length > 12 ? ' (+ ' + fraseAltriEccedenti(sottoZero.length - 12) + ')' : '';
        parti.push(
            sottoZero.length +
            ' prodott' +
            (sottoZero.length === 1 ? 'o' : 'i') +
            ' sotto zero: ' +
            names.join(', ') +
            more
        );
    }
    if (sottoScorta.length) {
        const names = sottoScorta.slice(0, 12);
        const more = sottoScorta.length > 12 ? ' (+ ' + fraseAltriEccedenti(sottoScorta.length - 12) + ')' : '';
        parti.push(
            sottoScorta.length +
            ' prodott' +
            (sottoScorta.length === 1 ? 'o' : 'i') +
            ' sotto scorta: ' +
            names.join(', ') +
            more
        );
    }
    return {
        count: count,
        summarySottoScorta: parti.join('. ') + '.',
    };
}

/**
 * @param {Array<{ id?: string, nome?: string, codice?: string }>} macchineList
 * @param {string} macchinaId
 * @returns {string}
 */
function resolveMacchinaNome(macchineList, macchinaId) {
    if (!macchinaId) return '';
    const hit = (macchineList || []).find(function (m) {
        return m && m.id === macchinaId;
    });
    if (!hit) return String(macchinaId);
    return String(hit.nome || hit.codice || hit.id || macchinaId).trim() || String(macchinaId);
}

function isSegnalazioneGenericaBriefing(g) {
    const tipo = String((g && g.tipoGuasto) || '').trim().toLowerCase();
    const componente = String((g && g.componenteGuasto) || '').trim().toLowerCase();
    return tipo === 'generico' || componente === 'generico';
}

/**
 * Allineato a functions/tony-guasti-context.js: macchinaId, attrezzoId, entrambi.
 * @param {object} g
 * @param {Array<{ id?: string, nome?: string, codice?: string }>} macchineList
 * @returns {string}
 */
function resolveMezzoGuastoBriefing(g, macchineList) {
    const macchinaId = g && g.macchinaId != null ? String(g.macchinaId).trim() : '';
    const attrezzoId = g && g.attrezzoId != null ? String(g.attrezzoId).trim() : '';
    const componente = String((g && g.componenteGuasto) || '').trim().toLowerCase();
    const macchinaNome = (g && g.macchina) || resolveMacchinaNome(macchineList, macchinaId);
    const attrezzoNome = resolveMacchinaNome(macchineList, attrezzoId);
    const entrambi = componente === 'entrambi' || (macchinaId && attrezzoId);
    if (entrambi) {
        const parti = [macchinaNome, attrezzoNome].filter(Boolean);
        return parti.join(' + ') || 'Mezzo';
    }
    if (componente === 'attrezzo' || (!macchinaId && attrezzoId)) {
        return attrezzoNome || macchinaNome || 'Attrezzo';
    }
    if (componente === 'trattore' || macchinaId) {
        return macchinaNome || 'Trattore';
    }
    return macchinaNome || attrezzoNome || 'Mezzo';
}

/**
 * @param {Array<{ id?: string, data?: () => object }|object>} guastiDocsOrRows
 * @param {Array<{ id?: string, nome?: string, codice?: string }>} macchineList
 * @returns {{ count: number, summaryGuasti: string, elenco: Array<object> }}
 */
export function buildGuastiApertiBriefingFromGuasti(guastiDocsOrRows, macchineList) {
    const aperti = [];
    (guastiDocsOrRows || []).forEach(function (row) {
        const g = row && typeof row.data === 'function' ? Object.assign({ id: row.id }, row.data()) : row;
        if (!g) return;
        const stato = String(g.stato || '').toLowerCase();
        if (STATI_GUASTO_CHIUSI.indexOf(stato) >= 0) return;
        if (isSegnalazioneGenericaBriefing(g)) return;
        aperti.push(g);
    });

    const elenco = aperti.map(function (g) {
        return {
            id: g.id || '',
            mezzoLabel: resolveMezzoGuastoBriefing(g, macchineList),
            gravita: g.gravita || '',
            stato: g.stato || 'in-attesa',
            tipoGuasto: g.tipoGuasto || 'macchina',
            componenteGuasto: g.componenteGuasto || '',
        };
    });

    if (aperti.length === 0) {
        return {
            count: 0,
            summaryGuasti: 'Non risultano guasti aperti nel parco macchine.',
            elenco: [],
        };
    }

    const lines = elenco.slice(0, 6).map(function (g) {
        const etichettaGr = etichettaGravitaGuasto(g.gravita);
        const gr = etichettaGr ? ' (' + etichettaGr + ')' : '';
        return String(g.mezzoLabel || 'Mezzo') + gr;
    });

    var text =
        aperti.length === 1 ? 'C\'è 1 guasto aperto' : 'Ci sono ' + aperti.length + ' guasti aperti';
    text += ': ' + lines.join('; ');
    if (aperti.length > 6) text += '; e ' + fraseAltriEccedenti(aperti.length - 6) + '.';
    else text += '.';

    return { count: aperti.length, summaryGuasti: text, elenco: elenco };
}

/**
 * Risposta locale sui guasti aperti, con filtro di gravità se chiesto.
 * @param {object|null|undefined} briefing
 * @param {string} [message]
 * @returns {string}
 */
export function formatDashboardGuastiReply(briefing, message) {
    const data = briefing || {};
    const gravita = filtroGravitaGuastiDaMessaggio(message);
    const stato = filtroStatoGuastiDaMessaggio(message);
    const elenco = Array.isArray(data.guastiApertiElenco) ? data.guastiApertiElenco : null;
    if (stato !== 'aperti') {
        return data.summaryGuasti ? String(data.summaryGuasti).trim() : '';
    }
    if (gravita !== 'tutti' && elenco) {
        const filtrati = filtraGuastiPerGravitaEStato(elenco, { gravita: gravita, stato: 'aperti' });
        if (!filtrati.length) {
            return gravita === 'non-grave'
                ? 'Non risultano guasti non gravi aperti.'
                : 'Non risultano guasti gravi aperti.';
        }
        const n = filtrati.length;
        const gravS = gravita === 'non-grave' ? ' non grave' : ' grave';
        const gravP = gravita === 'non-grave' ? ' non gravi' : ' gravi';
        const lines = filtrati.slice(0, 6).map(function (g) {
            const etichettaGr = etichettaGravitaGuasto(g.gravita);
            const gr = etichettaGr ? ' (' + etichettaGr + ')' : '';
            return String(g.mezzoLabel || 'Mezzo') + gr;
        });
        var testo =
            n === 1
                ? 'C\'è 1 guasto' + gravS + ' aperto'
                : 'Ci sono ' + n + ' guasti' + gravP + ' aperti';
        testo += ': ' + lines.join('; ');
        if (n > 6) testo += '; e ' + fraseAltriEccedenti(n - 6) + '.';
        else testo += '.';
        return testo;
    }
    const gN = Number(data.guastiAperti || (elenco ? elenco.length : 0) || 0);
    if (gN <= 0) return 'Sui guasti oggi è tutto a posto.';
    const gu = data.summaryGuasti ? String(data.summaryGuasti).trim() : '';
    return gu || (gN === 1 ? 'C\'è 1 guasto aperto nel parco macchine.' : 'Ci sono ' + gN + ' guasti aperti nel parco macchine.');
}

/**
 * @param {Array<{ id?: string, data?: () => object }|object>} macchineDocsOrRows
 * @returns {{ count: number, summaryScadenze: string }}
 */
export function buildScadenzeUrgentiBriefingFromMacchine(macchineDocsOrRows) {
    const oggi = new Date();
    oggi.setHours(0, 0, 0, 0);
    const items = [];
    const seen = new Set();
    const macchine = (macchineDocsOrRows || []).map(function (row) {
        const m = row && typeof row.data === 'function' ? row.data() : row;
        if (!m) return null;
        return Object.assign({}, m, { id: m.id || row.id });
    }).filter(Boolean);

    buildScadenze(macchine, oggi).forEach(function (s) {
        const nome = String(s.mezzo || 'Mezzo').trim() || 'Mezzo';
        const key = String(s.macchinaId || nome) + ':' + String(s.campo || s.tipoScadenza);
        if (seen.has(key)) return;
        if (s.tipoValore === 'data') {
            const scadenza = s.valoreLimite instanceof Date ? s.valoreLimite : new Date(s.valoreLimite);
            if (Number.isNaN(scadenza.getTime())) return;
            scadenza.setHours(0, 0, 0, 0);
            const giorni = Math.ceil((scadenza - oggi) / (1000 * 60 * 60 * 24));
            if (!(giorni < 0 || (giorni >= 0 && giorni <= 15))) return;
            const tipo = String(s.tipoScadenza || 'scadenza').toLowerCase();
            const label = giorni < 0
                ? nome + ' (' + tipo + ' scaduta)'
                : nome + ' (' + tipo + ' tra ' + giorni + ' giorni)';
            seen.add(key);
            items.push(label);
            return;
        }
        if (s.tipoValore === 'km') {
            const km = s.contatoreAttuale != null ? parseFloat(s.contatoreAttuale) : 0;
            const soglia = parseFloat(s.valoreLimite);
            if (!Number.isFinite(soglia)) return;
            const rim = soglia - km;
            if (!(rim <= 0 || rim < 500)) return;
            seen.add(key);
            items.push(rim <= 0
                ? nome + ' (tagliando km superato)'
                : nome + ' (tagliando tra ' + Math.round(rim).toLocaleString('it-IT') + ' km)');
            return;
        }
        if (s.tipoValore === 'ore') {
            const ore = s.contatoreAttuale != null ? parseFloat(s.contatoreAttuale) : 0;
            const soglia = parseFloat(s.valoreLimite);
            if (!Number.isFinite(soglia)) return;
            const rim = soglia - ore;
            if (!(rim <= 0 || rim < 15)) return;
            seen.add(key);
            items.push(rim <= 0
                ? nome + ' (ore manutenzione esaurite)'
                : nome + ' (ore manutenzione tra ' + Math.round(rim) + ' ore)');
        }
    });

    if (items.length === 0) {
        return { count: 0, summaryScadenze: 'Nessuna scadenza manutenzione urgente sui mezzi.' };
    }

    const shown = items.slice(0, 8);
    const more = items.length > 8 ? ' (+ ' + fraseAltriEccedenti(items.length - 8, 'f') + ')' : '';
    return {
        count: items.length,
        summaryScadenze:
            fraseConteggio(items.length, 'scadenza urgente sui mezzi', 'scadenze urgenti sui mezzi') +
            ': ' +
            shown.join('; ') +
            more +
            '.',
    };
}

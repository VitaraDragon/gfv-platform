/**
 * Aggregazioni pure Statistiche Macchine (niente Firestore, niente DOM).
 * @module core/js/statistiche-macchine-aggregazioni
 */

import { dateLikeToLocalCalendarIso } from './date-format-it.js';
import { chiaveLavoroDiario } from '../../modules/report/services/report-economici-aggregate.js';
import { isLavoroAziendalePerOreReport } from '../../modules/report/services/report-labour-ore-periodo.js';
import { oreSessioneMacchinaFromLines } from '../../modules/report/services/report-macchine-aggregate.js';
import {
    oreMacchinaEffettiveDiario,
    resolveMezzoOreMacchina,
    risolviOreMacchinaSuOreRows,
    withMezzoOreMacchina
} from '../../modules/report/services/report-macchine-shared.js';

/**
 * Chiave cache filtri (tenant escluso).
 * @param {Object} [periodo]
 * @returns {string}
 */
export function periodoCacheKey(periodo = {}) {
    return [
        periodo.dataDa || '',
        periodo.dataA || '',
        periodo.terrenoId || '',
        periodo.tipoLavoro || ''
    ].join('|');
}

/**
 * Filtra una riga ore su `ora.data` (calendario locale). Data invalida → scarta solo questa riga.
 * @param {Object} ora
 * @param {Object} [periodo]
 * @returns {boolean}
 */
export function oraMatchesPeriodo(ora, periodo = {}) {
    const iso = dateLikeToLocalCalendarIso(ora?.data);
    if (!iso) return false;
    if (periodo.dataDa && iso < periodo.dataDa) return false;
    if (periodo.dataA && iso > periodo.dataA) return false;
    return true;
}

/**
 * Terreno / tipo lavoro da lavoro o dalla riga ore.
 * @param {Object} [lavoro]
 * @param {Object} [periodo]
 * @param {Object} [ora]
 * @returns {boolean}
 */
export function lavoroMatchesTerrenoTipo(lavoro = {}, periodo = {}, ora = null) {
    const terrenoId = (ora && ora.terrenoId) || lavoro.terrenoId || '';
    const tipoLavoro = (ora && ora.tipoLavoro) || lavoro.tipoLavoro || '';
    if (periodo.terrenoId && terrenoId !== periodo.terrenoId) return false;
    if (periodo.tipoLavoro && tipoLavoro !== periodo.tipoLavoro) return false;
    return true;
}

/**
 * Lavoro CT (clienteId) → escluso dalle ore macchine aziendali (come Report).
 * @param {{ clienteId?: * }|null|undefined} lavoro
 * @returns {boolean}
 */
export function isLavoroContoTerzi(lavoro) {
    return !!(lavoro && lavoro.clienteId && String(lavoro.clienteId).trim());
}

/**
 * Diario puro aziendale: senza lavoroId (no doppio conteggio) e senza clienteId (no CT).
 * Come Report: `!lavoroId && !clienteId`.
 * @param {{ lavoroId?: *, clienteId?: * }|null|undefined} att
 * @returns {boolean}
 */
export function isAttivitaDiarioPura(att) {
    if (!att || att.lavoroId) return false;
    if (att.clienteId && String(att.clienteId).trim()) return false;
    return true;
}

/**
 * Normalizza mappa terreni (Map o record) per `isLavoroAziendalePerOreReport`.
 * @param {Map<string, object>|Record<string, object>|null|undefined} terrenoById
 * @returns {Map<string, object>|null}
 */
function asTerrenoMap(terrenoById) {
    if (!terrenoById) return null;
    if (terrenoById instanceof Map) return terrenoById;
    return new Map(Object.entries(terrenoById));
}

/**
 * Estrae ore validate filtrate da un bundle lavori+oreOperai.
 * Solo `stato === 'validate'`; stesso perimetro Report (`isLavoroAziendalePerOreReport`).
 * Errori su un lavoro/riga non azzerano il resto.
 * @param {{ oreByLavoroId?: Map<string, { lavoroData?: Object, oreDocs?: Array }> }|null|undefined} bundle
 * @param {Object} [periodo]
 * @param {Map<string, object>|Record<string, object>|null} [terrenoById]
 * @returns {{ lavoroId: string, lavoro: Object, ora: Object }[]}
 */
export function collectOreValidateFiltrate(bundle, periodo = {}, terrenoById = null) {
    const rows = [];
    if (!bundle || !bundle.oreByLavoroId) return rows;
    const terrenoMap = asTerrenoMap(terrenoById);

    bundle.oreByLavoroId.forEach((entry, lavoroId) => {
        try {
            const lavoro = entry?.lavoroData || {};
            if (!isLavoroAziendalePerOreReport(
                { ...lavoro, id: lavoroId },
                terrenoMap
            )) return;
            if (!lavoroMatchesTerrenoTipo(lavoro, periodo)) return;

            const oreDocs = entry?.oreDocs || [];
            const rawDelLavoro = [];
            for (const oraDoc of oreDocs) {
                try {
                    const oraRaw = typeof oraDoc?.data === 'function' ? oraDoc.data() : (oraDoc || {});
                    if (String(oraRaw.stato || '') !== 'validate') continue;
                    if (!oraMatchesPeriodo(oraRaw, periodo)) continue;
                    if (!lavoroMatchesTerrenoTipo(lavoro, periodo, oraRaw)) continue;
                    const id = oraDoc && oraDoc.id != null ? oraDoc.id : oraRaw.id;
                    rawDelLavoro.push({
                        lavoroId: String(lavoroId),
                        lavoro,
                        ora: id != null ? { ...oraRaw, id } : oraRaw
                    });
                } catch (_) {
                    // scarta solo questa riga
                }
            }
            rows.push(...risolviOreMacchinaSuOreRows(rawDelLavoro));
        } catch (_) {
            // scarta solo questo lavoro
        }
    });

    return rows;
}

/**
 * Chiave anti-doppio Diario: terreno|data|tipo|ore.
 * Include le ore così un Diario genuino (altra sessione, ore diverse) non viene scartato
 * solo perché condivide giorno/terreno/tipo con una validate.
 * @param {*} terrenoId
 * @param {string} dataIso
 * @param {string} tipoLavoro
 * @param {number} ore
 * @returns {string}
 */
export function chiaveDiarioMacchina(terrenoId, dataIso, tipoLavoro, ore) {
    const oreKey = Number.isFinite(Number(ore)) ? String(Number(ore)) : '0';
    return `${chiaveLavoroDiario(terrenoId, dataIso, tipoLavoro)}|${oreKey}`;
}

/**
 * Chiavi terreno|data|tipo|oreMacchina dalle ore validate (anti-doppio Diario).
 * @param {{ lavoro?: Object, ora?: Object }[]} oreRows
 * @returns {Set<string>}
 */
export function buildChiaviDiarioDaOreRows(oreRows) {
    const chiavi = new Set();
    for (const row of risolviOreMacchinaSuOreRows(oreRows) || []) {
        const lavoro = row?.lavoro || {};
        const ora = row?.ora || {};
        const tid = lavoro.terrenoId || ora.terrenoId;
        if (!tid) continue;
        const dataIso = dateLikeToLocalCalendarIso(ora.data);
        if (!dataIso) continue;
        const tipo = ora.tipoLavoro || lavoro.tipoLavoro || '';
        const ore = Number(ora.oreMacchina) || 0;
        chiavi.add(chiaveDiarioMacchina(tid, dataIso, tipo, ore));
    }
    return chiavi;
}

function oreDiarioPerMacchina(att) {
    return oreMacchinaEffettiveDiario(att);
}

/**
 * True se l'attività Diario è già coperta da validate (stessa chiave con ore).
 * @param {object} att
 * @param {Set<string>} chiaviOre
 * @returns {boolean}
 */
export function isDiarioGiaCopertoDaValidate(att, chiaviOre) {
    if (!att || !chiaviOre || !(chiaviOre instanceof Set)) return false;
    const tid = att.terrenoId;
    if (!tid) return false;
    const dataIso = dateLikeToLocalCalendarIso(att.data)
        || (typeof att.data === 'string' ? String(att.data).slice(0, 10) : '');
    if (!dataIso) return false;
    const tipo = att.tipoLavoro || '';
    const ore = oreDiarioPerMacchina(att);
    return chiaviOre.has(chiaveDiarioMacchina(tid, dataIso, tipo, ore));
}

/**
 * True se la riga (dopo eventuale eredità dal lavoro) ha almeno un mezzo.
 * Diario: passare solo la riga (senza lavoro) — senza trattore/attrezzo resta escluso.
 * @param {{ macchinaId?: *, attrezzoId?: *, operaioId?: *, oreMacchinaContabilizzate?: object }|null|undefined} row
 * @param {object|null|undefined} [lavoro]
 * @returns {boolean}
 */
export function rigaHaMezzoMacchina(row, lavoro) {
    const mezzo = resolveMezzoOreMacchina(row, lavoro);
    return !!(mezzo.macchinaId || mezzo.attrezzoId);
}

/**
 * Ore attribuite a un mezzo (trattore e, se diverso, attrezzo) — stessa regola Report.
 * Senza mezzo → 0 (non nel perimetro Report Macchine).
 * @param {{ oreMacchina?: number, macchinaId?: *, attrezzoId?: * }|null|undefined} row
 * @param {object|null|undefined} [lavoro]
 * @returns {number}
 */
export function oreMacchinaAttribuite(row, lavoro) {
    const resolved = withMezzoOreMacchina(row, lavoro);
    const ore = Number(resolved && resolved.oreMacchina) || 0;
    if (!(ore > 0)) return 0;
    if (!rigaHaMezzoMacchina(resolved)) return 0;
    let n = 0;
    if (resolved.macchinaId) n += 1;
    if (resolved.attrezzoId && String(resolved.attrezzoId) !== String(resolved.macchinaId || '')) n += 1;
    return ore * n;
}

/**
 * Linee «una per sessione» da validate + Diario puro (solo con mezzo).
 * Stesso perimetro delle linee Report: senza macchinaId/attrezzoId non contano.
 * Il totale è `oreSessioneMacchinaFromLines` (funzione condivisa col Report).
 *
 * @param {{ lavoro?: Object, ora?: Object, lavoroId?: string }[]} oreRows
 * @param {Array} attivita
 * @param {{ terrenoById?: Map<string, object>|Record<string, object>|null }} [opts]
 * @returns {Array<{ sessionId: string, ore: number, macchinaId?: *, dataIso?: string|null, lavoroId?: *, attivitaId?: * }>}
 */
export function lineeSessioneDaOreEDiario(oreRows, attivita, opts = {}) {
    /** @type {Array<{ sessionId: string, ore: number, macchinaId?: *, dataIso?: string|null, lavoroId?: *, attivitaId?: * }>} */
    const lines = [];
    const oreRowsRisolte = risolviOreMacchinaSuOreRows(oreRows);
    const chiaviOre = buildChiaviDiarioDaOreRows(oreRowsRisolte);
    const terrenoMap = asTerrenoMap(opts.terrenoById);

    (oreRowsRisolte || []).forEach((row) => {
        const resolved = withMezzoOreMacchina(row?.ora, row?.lavoro);
        if (!rigaHaMezzoMacchina(resolved)) return;
        const ore = Number(resolved?.oreMacchina) || 0;
        if (!(ore > 0)) return;
        const dataIso = dateLikeToLocalCalendarIso(resolved.data);
        const lavoroId = row.lavoroId != null ? String(row.lavoroId) : '';
        const oraId = resolved.id != null ? String(resolved.id) : '';
        const operaioId = resolved.operaioId != null ? String(resolved.operaioId) : '';
        const sessionId = `ora:${lavoroId}:${oraId || `${dataIso || ''}|${operaioId}|${ore}`}`;
        lines.push({
            sessionId,
            ore,
            macchinaId: resolved.macchinaId || resolved.attrezzoId,
            dataIso,
            lavoroId: lavoroId || null
        });
    });

    (attivita || []).forEach((att) => {
        if (!isDiarioMacchinaAmmissibile(att, chiaviOre, terrenoMap)) return;
        // Diario: niente eredità dal lavoro; senza mezzo resta escluso.
        if (!rigaHaMezzoMacchina(att)) return;
        const ore = oreDiarioPerMacchina(att);
        if (!(ore > 0)) return;
        const dataIso = dateLikeToLocalCalendarIso(att.data)
            || (typeof att.data === 'string' ? String(att.data).slice(0, 10) : '');
        const tipoLavoro = att.tipoLavoro || '';
        const sessionId = att.id
            ? `att:${att.id}`
            : `att:${att.terrenoId || ''}|${dataIso || ''}|${tipoLavoro}`;
        lines.push({
            sessionId,
            ore,
            macchinaId: att.macchinaId || att.attrezzoId,
            dataIso: dataIso || null,
            attivitaId: att.id ? String(att.id) : null
        });
    });

    return lines;
}

/**
 * Diario puro ammissibile: no doppio, terreno aziendale se mappa presente.
 * @param {object} att
 * @param {Set<string>} chiaviOre
 * @param {Map<string, object>|null} terrenoMap
 * @returns {boolean}
 */
function isDiarioMacchinaAmmissibile(att, chiaviOre, terrenoMap) {
    if (!isAttivitaDiarioPura(att)) return false;
    if (!(oreDiarioPerMacchina(att) > 0)) return false;
    if (terrenoMap && terrenoMap.size > 0) {
        const tid = att.terrenoId != null ? String(att.terrenoId) : '';
        if (!tid || !terrenoMap.has(tid)) return false;
    }
    if (isDiarioGiaCopertoDaValidate(att, chiaviOre)) return false;
    return true;
}

/**
 * KPI ore macchina: stesso totale del Report (`oreSessioneMacchinaFromLines`).
 * Sessioni validate + Diario puro non già coperto; solo con mezzo; una volta per sessione
 * (10 h trattore+attrezzo = 10). Per mezzo (top/tabella) resta l’attribuzione separata.
 * @param {Array} attivita
 * @param {{ ora: Object, lavoro?: Object, lavoroId?: string }[]} oreRows
 * @param {{ terrenoById?: Map<string, object>|Record<string, object>|null }} [opts]
 * @returns {number}
 */
export function aggregaOreMacchineTotali(attivita, oreRows, opts = {}) {
    return oreSessioneMacchinaFromLines(lineeSessioneDaOreEDiario(oreRows, attivita, opts));
}

/**
 * @param {Array} attivita
 * @param {{ ora: Object }[]} oreRows
 * @param {Array} macchine
 * @param {number} [limit=12]
 * @returns {Array<{ macchinaId: string, nome: string, tipo: string, ore: number }>}
 */
export function aggregaMacchinePiuUtilizzate(attivita, oreRows, macchine, limit = 12, opts = {}) {
    const orePerMacchina = {};
    const oreRowsRisolte = risolviOreMacchinaSuOreRows(oreRows);
    const chiaviOre = buildChiaviDiarioDaOreRows(oreRowsRisolte);
    const terrenoMap = asTerrenoMap(opts.terrenoById);

    const add = (id, ore) => {
        if (!id || !(ore > 0)) return;
        orePerMacchina[id] = (orePerMacchina[id] || 0) + ore;
    };

    (attivita || []).forEach((att) => {
        if (!isDiarioMacchinaAmmissibile(att, chiaviOre, terrenoMap)) return;
        if (!rigaHaMezzoMacchina(att)) return;
        const oreDiario = oreDiarioPerMacchina(att);
        add(att.macchinaId, oreDiario);
        add(att.attrezzoId, oreDiario);
    });

    (oreRowsRisolte || []).forEach(({ ora, lavoro }) => {
        const resolved = withMezzoOreMacchina(ora, lavoro);
        if (!resolved?.oreMacchina || resolved.oreMacchina <= 0) return;
        if (!rigaHaMezzoMacchina(resolved)) return;
        add(resolved.macchinaId, resolved.oreMacchina);
        add(resolved.attrezzoId, resolved.oreMacchina);
    });

    const macchineMap = {};
    (macchine || []).forEach((m) => {
        if (m?.id) macchineMap[m.id] = m;
    });

    return Object.entries(orePerMacchina)
        .map(([macchinaId, ore]) => {
            const macchina = macchineMap[macchinaId];
            return {
                macchinaId,
                nome: macchina?.nome || `Macchina ${macchinaId.substring(0, 8)}...`,
                tipo: macchina?.tipoMacchina || macchina?.tipo || 'macchina',
                ore: parseFloat(ore.toFixed(2))
            };
        })
        .sort((a, b) => b.ore - a.ore)
        .slice(0, limit || 12);
}

/**
 * @param {Array} attivita
 * @param {{ lavoro: Object, ora: Object }[]} oreRows
 * @param {Record<string, { nome?: string, clienteId?: string, archiviato?: boolean }>} terreniMap
 * @param {(t: Object) => boolean} [isArchiviatoFn]
 * @returns {Array<{ terrenoNome: string, ore: number }>}
 */
export function aggregaOreMacchinaPerTerreno(attivita, oreRows, terreniMap = {}, isArchiviatoFn = null) {
    const orePerTerreno = {};
    const oreRowsRisolte = risolviOreMacchinaSuOreRows(oreRows);
    const chiaviOre = buildChiaviDiarioDaOreRows(oreRowsRisolte);
    const terrenoMap = asTerrenoMap(terreniMap);

    (attivita || []).forEach((att) => {
        if (!isDiarioMacchinaAmmissibile(att, chiaviOre, terrenoMap)) return;
        if (!rigaHaMezzoMacchina(att)) return;
        const nome = att.terrenoNome
            || (att.terrenoId && terreniMap && (terreniMap[att.terrenoId] || terreniMap.get?.(att.terrenoId))?.nome)
            || null;
        const oreDiario = oreDiarioPerMacchina(att);
        if (nome && oreDiario > 0) {
            orePerTerreno[nome] = (orePerTerreno[nome] || 0) + oreDiario;
        }
    });

    (oreRowsRisolte || []).forEach(({ lavoro, ora }) => {
        const resolved = withMezzoOreMacchina(ora, lavoro);
        if (!(Number(resolved?.oreMacchina) > 0)) return;
        if (!rigaHaMezzoMacchina(resolved)) return;
        const terrenoId = lavoro?.terrenoId;
        if (!terrenoId) return;
        const terrenoData = terreniMap instanceof Map
            ? terreniMap.get(terrenoId)
            : terreniMap[terrenoId];
        if (!terrenoData) return;
        if (terrenoData.clienteId) return;
        if (typeof isArchiviatoFn === 'function' && isArchiviatoFn(terrenoData)) return;
        const terrenoNome = terrenoData.nome || 'Terreno sconosciuto';
        orePerTerreno[terrenoNome] = (orePerTerreno[terrenoNome] || 0) + resolved.oreMacchina;
    });

    return Object.entries(orePerTerreno)
        .map(([terrenoNome, ore]) => ({
            terrenoNome,
            ore: parseFloat(ore.toFixed(2))
        }))
        .sort((a, b) => b.ore - a.ore);
}

/**
 * Stesse fonti del KPI ore macchine: Diario + Manodopera validate.
 * @param {Array} attivita
 * @param {{ ora: Object }[]} oreRows
 * @returns {{ oreLavoratore: number, oreMacchina: number }}
 */
export function aggregaOreMacchinaVsLavoratore(attivita, oreRows, opts = {}) {
    let oreLavoratore = 0;
    let oreMacchina = 0;
    const oreRowsRisolte = risolviOreMacchinaSuOreRows(oreRows);
    const chiaviOre = buildChiaviDiarioDaOreRows(oreRowsRisolte);
    const terrenoMap = asTerrenoMap(opts.terrenoById);

    (attivita || []).forEach((att) => {
        if (!isAttivitaDiarioPura(att)) return;
        if (terrenoMap && terrenoMap.size > 0) {
            const tid = att.terrenoId != null ? String(att.terrenoId) : '';
            if (!tid || !terrenoMap.has(tid)) return;
        }
        const oreDiario = oreDiarioPerMacchina(att);
        const copertoMacchina = (oreDiario > 0) && isDiarioGiaCopertoDaValidate(att, chiaviOre);
        // Ore macchina: solo con mezzo (stesso perimetro Report / KPI).
        if (oreDiario > 0 && !copertoMacchina && rigaHaMezzoMacchina(att)) {
            oreMacchina += oreDiario;
        }
        // oreNette: anche Diario senza ore macchina (es. solo manodopera proprietario)
        if (att?.oreNette && !copertoMacchina) {
            oreLavoratore += att.oreNette;
        }
    });

    (oreRowsRisolte || []).forEach(({ ora, lavoro }) => {
        if (ora?.oreNette) oreLavoratore += ora.oreNette;
        const resolved = withMezzoOreMacchina(ora, lavoro);
        if (resolved?.oreMacchina && rigaHaMezzoMacchina(resolved)) oreMacchina += resolved.oreMacchina;
    });

    return {
        oreLavoratore: parseFloat(oreLavoratore.toFixed(2)),
        oreMacchina: parseFloat(oreMacchina.toFixed(2))
    };
}

/**
 * Mese da calendario locale (non UTC di toISOString).
 * @param {Array} attivita
 * @param {{ ora: Object }[]} oreRows
 * @returns {Array<{ mese: string, ore: number }>}
 */
export function aggregaOreMacchinePerMese(attivita, oreRows, opts = {}) {
    const orePerMese = {};
    const oreRowsRisolte = risolviOreMacchinaSuOreRows(oreRows);
    const chiaviOre = buildChiaviDiarioDaOreRows(oreRowsRisolte);
    const terrenoMap = asTerrenoMap(opts.terrenoById);

    (attivita || []).forEach((att) => {
        if (!isDiarioMacchinaAmmissibile(att, chiaviOre, terrenoMap)) return;
        if (!rigaHaMezzoMacchina(att)) return;
        const iso = dateLikeToLocalCalendarIso(att.data)
            || (typeof att.data === 'string' ? String(att.data).slice(0, 10) : '');
        if (!iso || iso.length < 7) return;
        const mese = iso.substring(0, 7);
        orePerMese[mese] = (orePerMese[mese] || 0) + oreDiarioPerMacchina(att);
    });

    (oreRowsRisolte || []).forEach(({ ora, lavoro }) => {
        const resolved = withMezzoOreMacchina(ora, lavoro);
        if (!(Number(resolved?.oreMacchina) > 0)) return;
        if (!rigaHaMezzoMacchina(resolved)) return;
        const iso = dateLikeToLocalCalendarIso(resolved.data);
        if (!iso) return;
        const mese = iso.substring(0, 7);
        orePerMese[mese] = (orePerMese[mese] || 0) + resolved.oreMacchina;
    });

    return Object.entries(orePerMese)
        .map(([mese, ore]) => ({
            mese,
            ore: parseFloat(ore.toFixed(2))
        }))
        .sort((a, b) => a.mese.localeCompare(b.mese));
}

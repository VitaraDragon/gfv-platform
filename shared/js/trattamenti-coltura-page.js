/**
 * Meccanica condivisa delle pagine Trattamenti vigneto e frutteto.
 * I moduli restano separati: servizi, id del form e testi arrivano da cfg.
 * Gli import dinamici via resolvePath restano relativi all'URL della pagina HTML.
 * @module shared/js/trattamenti-coltura-page
 */

import { formatDateLikeToItalianLongLocal } from '../../core/js/date-format-it.js';
import { formattaEttariIt, formatHaIt, formatEuroIt, formatDecimaleIt } from './formato-quantita.js';
import { escapeHtml, showAlert } from '../../core/js/gfv-page-utils.js';
import { ensureGoogleMapsReady } from './google-maps-ready.js';
import { valoriEffettiviRigaRegistro } from './riga-registro-da-lavoro.js';
import { allineaQuantitaProdottiLettura } from './quantita-come-scarico.js';

/**
 * Contenuto della colonna prodotti in lista, già escaped per innerHTML.
 * Copre testo libero Opzione A e nomi della miscela.
 * @param {object|null|undefined} row
 * @param {boolean} ridotto
 * @returns {string}
 */
export function htmlCellaProdottiLista(row, ridotto) {
    const t = row && row.trattamento;
    const valori = !ridotto && !t ? valoriEffettiviRigaRegistro(row) : null;
    const grezzo = ridotto
        ? (String((row && row.prodottiUsatiTesto) || '').trim() || '—')
        : (t
            ? (t.prodotti && t.prodotti.length
                ? t.prodotti.map((p) => (p.prodotto || '-').trim()).filter(Boolean).join(', ') || '-'
                : (t.prodotto || '-'))
            : ((valori && valori.prodottoTesto) || '-'));
    return escapeHtml(grezzo);
}
import { resolvePath, getBasePath } from '../../core/js/gfv-path.js';
import { resolveAuthUser, loginPageUrl } from '../../core/js/simulator-standalone-page.js';
import { htmlAzioniRegistro, isRegistroSolaLettura } from './storico-sola-lettura.js';
import {
    apriConAvviso,
    bindAzioniLista,
    impiantiPerFiltro,
    impiantiPerInserimento,
    mostraArchiviatiSelezionato
} from './filtri-storico.js';
import { colturaSchedaRegistro, aliasColturaScheda } from '../../core/config/registro-trattamenti-specie.js';
import {
    aziendaDaTenant,
    registroToCsv,
    registroToXml,
    righeExportRegistro,
    unisciConfermaSpecie,
    valutaCancellazioneRegistro,
    campiConfermaRiga,
    messaggiUnici,
    righeProdottiPerForm,
    rigaHaConferma
} from './registro-trattamenti.js';
import {
    caricaPacchettoPerRighe,
    htmlCellaAvvisi,
    chiediSalvaComunque,
    legamiScheda,
    messaggiDoseFuoriProdotti,
    primaDataRaccoltaDopo,
    testiSegnalati,
    inputConformitaRecord,
    valutaConformitaRecord,
    valutaConformitaTrattamento
} from './registro-trattamenti-conformita.js';
import {
    attaccaLetturaScheda,
    bindAcquaCampi,
    collegaBannerConformita,
    htmlMetaRegistro,
    leggiAcquaDalForm,
    leggiCampiAzienda,
    leggiRegistroRiga,
    leggiUnitaRigaDom,
    messaggiAvvisoForm,
    notaRegistroTesto,
    scriviAcquaNelForm,
    scriviEsitoScheda,
    ripristinaCardProdottoSalvato,
    valoreInputNumerico
} from './registro-trattamenti-form.js';
import { leggiSchedaRegistroTrattamento } from './registro-trattamenti-scheda-client.js';
import { noteTrattamentoConMiscelaLavoro } from './miscela-conferma-operaio.js';
import { titoloModaleRegistro, noteModaleDaLavoro } from './integra-modale-registro.js';
import {
    collegaRiepilogoFormTrattamento,
    aggiornaRiepilogoFormTrattamento,
    capacitaBotteHlDalFormTrattamento,
    scriviCapacitaBotteNelFormTrattamento,
    capacitaBotteHlPerAperturaTrattamento
} from './riepilogo-miscela.js';
import { htmlOpzioniProdottoRiga, nomeOpzioneProdotto } from './prodotto-select-riga.js';
import { quantitaRigaProdotto, formattaQuantita } from './quantita-dose.js';
import { valoreQuantitaGrezzo } from './formato-quantita.js';
import {
    leggiOperatoreDalForm,
    mostraOperatoreNelForm,
    risolviNomiOperatoriExport
} from './registro-operatore.js';
import { applyScaricoMagazzinoUi as applyScaricoMagazzinoUiShared } from './scarico-magazzino-ui.js';
import {
    applicaColonneStoricoBase,
    applicaSottotitoloPaginaTrattamenti,
    campiFase3TrattamentiVisibiliAsync,
    esitoExportTrattamentiAsync,
    isModuloTrattamentiAttivoAsync,
    nascondiExportRegistro,
    registroFitosanitarioRidotto,
    TESTO_STORICO_BASE_VUOTO
} from './modulo-trattamenti-gate.js';
import {
    campiFase3DaInviare,
    collegaPatentinoOperatore,
    preparaCampiFase3NelForm
} from './trattamenti-campi-fase3.js';
import {
    applicaVisibilitaOperatoreForm,
    htmlCellaUnitaDose,
    leggiManodoperaAttiva,
    operatoreDaSalvareTrattamento,
    selezionaImpiantoNelForm
} from './trattamenti-form-supporto.js';
import {
    eseguiAperturaModificaDaUrl,
    leggiAnnoDaUrl,
    leggiIdModificaTrattamento,
    leggiImpiantoIdDaUrl,
    indiceRigaPerTrattamentoId,
    pulisciParametriModificaTrattamento
} from './trattamenti-modifica-url.js';

export async function mountTrattamentiColturaPage(cfg) {
    try {
        await window.GFVStandaloneReady;
    } catch (err) {
        console.error('[' + cfg.bootstrapTag + '] Bootstrap failed:', err);
        throw err;
    }

function formatDate(d) {
    if (!d) return '-';
    const s = formatDateLikeToItalianLongLocal(d);
    return s || '-';
}

/**
 * @param {string} colturaId
 * @param {string} currentTrattamentoId
 * @param {{ filterLavoroId?: string|null }} [options]
 */
async function populateTrattamentiPrecedentiSelect(colturaId, currentTrattamentoId, options = {}) {
    const sel = document.getElementById('trattamento-precedente-id');
    if (!sel || !colturaId) return;
    const filterLavoroId = options.filterLavoroId || null;
    const hintEl = document.querySelector('#trattamento-precedente-wrap small');
    if (hintEl) {
        hintEl.textContent = filterLavoroId
            ? 'Solo il trattamento collegato al lavoro sospeso. Scegli quello elencato: i prodotti si possono compilare automaticamente dal trattamento padre.'
            : 'Collega al documento lasciato aperto; utile per tracciabilità e magazzino.';
    }
    sel.innerHTML = '';
    const opt0 = document.createElement('option');
    opt0.value = '';
    opt0.textContent = '— Seleziona —';
    sel.appendChild(opt0);
    try {
        const { getTrattamenti } = await import(resolvePath(cfg.servicePath));
        const { getLavoro } = await import(resolvePath('../../../core/services/lavori-service.js'));
        const list = await getTrattamenti(colturaId, { orderBy: 'data', orderDirection: 'desc' });
        const candidati = list.filter(tr => tr.id !== currentTrattamentoId && (!filterLavoroId || tr.lavoroId === filterLavoroId));
        const lavoroIds = [...new Set(candidati.map(tr => tr.lavoroId).filter(Boolean))];
        const lavoroLabelById = new Map();
        await Promise.all(lavoroIds.map(async (lid) => {
            try {
                const lavoro = await getLavoro(lid);
                if (!lavoro) return;
                const raw = (lavoro.tipoLavoro || lavoro.nome || lavoro.id || '').trim();
                if (raw) lavoroLabelById.set(lid, raw.length > 48 ? raw.slice(0, 48) + '…' : raw);
            } catch (_) { /* ignore */ }
        }));
        function labelFallbackProdotti(tr) {
            if (tr.prodotti && tr.prodotti[0] && tr.prodotti[0].prodotto) return String(tr.prodotti[0].prodotto).slice(0, 24);
            if (tr.prodotto) return String(tr.prodotto).slice(0, 24);
            return '';
        }
        for (const tr of candidati) {
            const ds = formatDateLikeToItalianLongLocal(tr.data) || '—';
            const tipo = tr.tipoTrattamento || '';
            const daLavoro = tr.lavoroId ? lavoroLabelById.get(tr.lavoroId) : '';
            const primi = labelFallbackProdotti(tr);
            const terzo = daLavoro || primi;
            const label = [ds, tipo, terzo].filter(Boolean).join(' · ');
            const o = document.createElement('option');
            o.value = tr.id;
            o.textContent = label || tr.id;
            sel.appendChild(o);
        }
    } catch (e) { console.warn(cfg.logTag + ' lista precedenti', e); }
}

async function applicaDatiDaTrattamentoPrecedente(colturaId, precedenteId) {
    if (!colturaId || !precedenteId) return;
    try {
        const { getTrattamento } = await import(resolvePath(cfg.servicePath));
        const parent = await getTrattamento(colturaId, precedenteId);
        if (!parent) return;
        let rowsProdotti = righeFormDaTrattamento(parent);
        if (!rowsProdotti.length) rowsProdotti = [rigaProdottoVuota()];
        renderProdottiTrattamento(rowsProdotti);
        if (typeof ricalcolaQuantitaCostoProdotti === 'function') ricalcolaQuantitaCostoProdotti();
        const gc = document.getElementById('trattamento-giorni-carenza');
        if (gc && parent.giorniCarenza != null && parent.giorniCarenza !== '') {
            gc.value = valoreInputNumerico(parent.giorniCarenza);
        }
        const cop = document.getElementById('trattamento-copertura-terreno');
        if (cop && parent.coperturaTerreno) cop.value = parent.coperturaTerreno;
    } catch (e) {
        console.warn(cfg.logTag + ' applicaDatiDaTrattamentoPrecedente', e);
    }
}

let colture = [];
let listRows = [];
let currentColturaId = null;
let currentAnno = null;
let trattamentoFromAttivitaOnly = false;
let poligonoCoordsTrattamento = [];
let mappaTrattamento = null;
let poligonoTrattamentoPoly = null;
let terrenoPolygonTrattamento = null;
let terrenoBoundaryCoordsTrattamento = [];
let firstPointTrattamento = null;
let isDrawingPolygonTrattamento = false;
const SNAP_DISTANCE_METERS_TRATTAMENTO = 5;
const VERTEX_SNAP_DISTANCE_METERS_TRATTAMENTO = 8;
let listProdottiAnagrafica = [];
let utenteRegistroNome = '';
let hasMagazzinoModule = false;
let hasManodoperaModule = false;
let moduloTrattamentiAttivo = true;
let campiFase3Visibili = false;

async function caricaPatentinoOperatore(userId) {
    try {
        const { getProfiloManodopera } = await import(resolvePath('../../../core/services/profilo-manodopera-service.js'));
        return await getProfiloManodopera(userId);
    } catch (err) {
        console.warn(cfg.logTag + ' patentino:', err);
        return null;
    }
}

/** Superficie terreno (ha) da anagrafe, per checkbox "tutto il terreno" */
let cachedTerrenoSuperficieHa = null;

async function loadTerrenoSuperficieForModal(colturaId) {
    cachedTerrenoSuperficieHa = null;
    const hint = document.getElementById('trattamento-superficie-anagrafe-hint');
    if (hint) hint.style.display = 'none';
    if (!colturaId) return null;
    const recordColtura = colture.find(v => v.id === colturaId);
    if (!recordColtura || !recordColtura.terrenoId) return null;
    try {
        const { getTerreno } = await import(resolvePath('../../../core/services/terreni-service.js'));
        const terreno = await getTerreno(recordColtura.terrenoId);
        if (terreno && terreno.superficie != null && terreno.superficie !== '') {
            const n = parseFloat(terreno.superficie);
            if (!isNaN(n) && n > 0) cachedTerrenoSuperficieHa = n;
        }
    } catch (e) {
        console.warn(cfg.logTag + ' loadTerrenoSuperficieForModal', e);
    }
    return cachedTerrenoSuperficieHa;
}

function applySuperficieDaAnagrafeTerreno(checked) {
    const sup = document.getElementById('trattamento-superficie');
    const btn = document.getElementById('btn-traccia-zona-trattamento');
    const poligonoInfo = document.getElementById('poligono-info-trattamento');
    if (!sup || !btn) return;
    if (checked) {
        if (cachedTerrenoSuperficieHa != null) {
            sup.value = Number(cachedTerrenoSuperficieHa).toFixed(2);
        }
        sup.readOnly = true;
        poligonoCoordsTrattamento = [];
        if (poligonoInfo) poligonoInfo.style.display = 'none';
        btn.disabled = true;
        btn.style.opacity = '0.6';
        btn.title = 'Non necessario: indicato trattamento su tutta la superficie da anagrafe';
    } else {
        sup.readOnly = false;
        btn.disabled = false;
        btn.style.opacity = '';
        btn.title = 'Traccia o visualizza zona trattata sulla mappa';
    }
    if (typeof ricalcolaQuantitaCostoProdotti === 'function') ricalcolaQuantitaCostoProdotti();
}

async function syncSuperficieAnagrafeCheckboxUi(t, colturaId) {
    await loadTerrenoSuperficieForModal(colturaId);
    const cbAn = document.getElementById('trattamento-superficie-anagrafe');
    const hint = document.getElementById('trattamento-superficie-anagrafe-hint');
    if (!cbAn) return;
    if (cachedTerrenoSuperficieHa == null) {
        cbAn.disabled = true;
        cbAn.checked = false;
        if (hint) hint.style.display = 'block';
        applySuperficieDaAnagrafeTerreno(false);
    } else {
        cbAn.disabled = false;
        if (hint) hint.style.display = 'none';
        cbAn.checked = !!(t && t.superficieDaAnagrafeTerreno);
        applySuperficieDaAnagrafeTerreno(!!cbAn.checked);
    }
}

async function syncSuperficieAnagrafeAfterTonyInject() {
    const vidEl = document.getElementById(cfg.hiddenId);
    const vid = vidEl && vidEl.value ? String(vidEl.value).trim() : '';
    await loadTerrenoSuperficieForModal(vid);
    const cb = document.getElementById('trattamento-superficie-anagrafe');
    if (cb && cb.checked && !cb.disabled) {
        applySuperficieDaAnagrafeTerreno(true);
    }
}

async function loadProdottiAnagrafica() {
    try {
        const { getAllProdotti } = await import(resolvePath('../../../modules/magazzino/services/prodotti-service.js'));
        listProdottiAnagrafica = await getAllProdotti({ soloAttivi: true }) || [];
    } catch (e) {
        console.warn(cfg.logTag + ' Anagrafica prodotti non disponibile:', e);
        listProdottiAnagrafica = [];
    }
}

async function getDisplayNameForUserId(userId) {
    if (!userId || typeof userId !== 'string') return '';
    try {
        const { getDb, getDoc, doc } = await import(resolvePath('../../../core/services/firebase-service.js'));
        const db = getDb();
        if (!db) return userId;
        const userDoc = await getDoc(doc(db, 'users', userId));
        if (!userDoc.exists()) return userId;
        const u = userDoc.data();
        return `${(u.nome || '').trim()} ${(u.cognome || '').trim()}`.trim() || u.email || userId;
    } catch (e) { return userId; }
}

function renderProdottiTrattamento(rows, prodottiAnagrafica) {
    const tbody = document.getElementById('tbody-prodotti-trattamento');
    if (!tbody) return;
    const superficie = parseFloat(document.getElementById('trattamento-superficie')?.value) || 0;
    prodottiAnagrafica = prodottiAnagrafica || listProdottiAnagrafica;
    tbody.innerHTML = rows.map((r, idx) => {
        const qta = quantitaRigaProdotto(r, superficie);
        const prezzoUnit = r.prezzoUnitario != null ? r.prezzoUnitario : (prodottiAnagrafica.find(p => p.id === r.prodottoId)?.prezzoUnitario);
        const costo = (qta != null && prezzoUnit != null && prezzoUnit > 0) ? (qta * prezzoUnit) : (r.costo != null ? r.costo : 0);
        const unita = r.unitaDosaggio || prodottiAnagrafica.find(p => p.id === r.prodottoId)?.unitaMisura || '-';
        const isAltro = !r.prodottoId && r.prodotto;
        const grezzo = valoreQuantitaGrezzo(qta);
        return `<tr data-idx="${idx}">
            <td style="padding: 6px 8px;">
                <select class="prodotto-select" data-idx="${idx}" style="width: 100%; max-width: 180px;">
                    ${htmlOpzioniProdottoRiga(r, prodottiAnagrafica)}
                </select>
                <input type="text" class="prodotto-nome-altro" data-idx="${idx}" placeholder="Nome se Altro" value="${isAltro ? (r.prodotto || '').replace(/"/g, '&quot;') : ''}" style="margin-top: 4px; width: 100%; max-width: 180px; display: ${isAltro ? 'block' : 'none'};">
                ${htmlMetaRegistro(r, { moduloAttivo: moduloTrattamentiAttivo })}
            </td>
            <td style="padding: 6px 8px;"><input type="number" class="prodotto-dosaggio" data-idx="${idx}" min="0" step="0.001" value="${(r.dosaggio != null && Number.isFinite(Number(r.dosaggio))) ? r.dosaggio : ''}" style="min-width: 5.75rem; width: 6.25rem; box-sizing: border-box; padding: 6px 8px;"><span class="registro-pallino-riga" data-idx="${idx}"></span></td>
            <td style="padding: 6px 8px;">${htmlCellaUnitaDose(idx, unita)}</td>
            <td style="padding: 6px 8px;"><span class="prodotto-quantita" data-idx="${idx}"${grezzo !== '' ? ` data-valore="${grezzo}"` : ''}>${formattaQuantita(qta)}</span></td>
            <td style="padding: 6px 8px;"><input type="number" class="prodotto-costo" data-idx="${idx}" min="0" step="0.01" value="${(Number(costo) || 0).toFixed(2)}" style="width: 100px; min-width: 100px; box-sizing: border-box;" ${r.prodottoId && prezzoUnit ? 'readonly' : ''} title="${r.prodottoId ? 'Calcolato da anagrafica' : 'Inserisci manuale'}"></td>
            <td style="padding: 6px 8px;"><button type="button" class="btn btn-sm btn-danger rimuovi-prodotto" data-idx="${idx}">🗑️</button></td>
        </tr>`;
    }).join('');
    tbody.querySelectorAll('.prodotto-select').forEach(sel => {
        sel.addEventListener('change', function() {
            const idx = parseInt(this.getAttribute('data-idx'), 10);
            const row = rows[idx];
            const opt = listProdottiAnagrafica.find(p => p.id === this.value);
            const nomeAltro = tbody.querySelector(`.prodotto-nome-altro[data-idx="${idx}"]`);
            if (nomeAltro) nomeAltro.style.display = this.value ? 'none' : 'block';
            if (opt) {
                const dosaggioInput = tbody.querySelector(`.prodotto-dosaggio[data-idx="${idx}"]`);
                if (dosaggioInput && (opt.dosaggioMin != null || opt.dosaggioMax != null)) {
                    const v = opt.dosaggioMin != null ? opt.dosaggioMin : opt.dosaggioMax;
                    dosaggioInput.value = valoreInputNumerico(v);
                }
                const unitaSpan = tbody.querySelector(`.prodotto-unita[data-idx="${idx}"]`);
                if (unitaSpan) unitaSpan.textContent = opt.unitaMisura || '-';
            }
            ricalcolaQuantitaCostoProdotti();
        });
    });
    tbody.querySelectorAll('.prodotto-dosaggio').forEach(inp => {
        inp.addEventListener('input', () => ricalcolaQuantitaCostoProdotti());
    });
    tbody.querySelectorAll('.prodotto-costo').forEach(inp => {
        inp.addEventListener('input', () => aggiornaTotaleCostoProdotti());
    });
    tbody.querySelectorAll('.rimuovi-prodotto').forEach(btn => {
        btn.addEventListener('click', function() {
            const idx = parseInt(this.getAttribute('data-idx'), 10);
            const currentRows = getProdottiRowsFromTable();
            currentRows.splice(idx, 1);
            renderProdottiTrattamento(currentRows.length ? currentRows : [{ prodottoId: null, prodotto: '', dosaggio: null, unitaDosaggio: null, quantita: null, costo: 0 }]);
        });
    });
    attaccaLetturaScheda({
        tbody,
        specie: specieSchedaCorrente,
        alias: () => aliasColturaScheda(specieSchedaCorrente() || ''),
        nomeProdotto: (idx) => {
            const rowsNow = getProdottiRowsFromTable();
            const row = rowsNow[Number(idx)];
            return row ? row.prodotto : '';
        },
        prodotto: (idx) => {
            const rowsNow = getProdottiRowsFromTable();
            const row = rowsNow[Number(idx)];
            return row && row.prodottoId ? listProdottiAnagrafica.find((p) => p.id === row.prodottoId) : null;
        },
        leggiScheda: leggiSchedaRegistroTrattamento,
        precedenti: () => passaggiDallaLista(document.getElementById('trattamento-id')?.value || null),
        terrenoId: terrenoIdCorrente,
        dataRaccolta: (data) => dataRaccoltaDi(
            document.getElementById(cfg.hiddenId)?.value || document.getElementById(cfg.selectId)?.value,
            data
        ),
        utente: () => utenteRegistroNome,
        salvaSuProdotto: salvaConfermaProdotto,
        onConferma: (idx, registro) => {
            const rowsNow = getProdottiRowsFromTable();
            const i = Number(idx);
            if (!rowsNow[i]) return;
            Object.assign(rowsNow[i], registro);
            renderProdottiTrattamento(rowsNow);
        }
    });
    aggiornaTotaleCostoProdotti();
    aggiornaGiorniCarenzaDaProdotti();
    collegaBannerConformita({
        anagrafica: (id) => listProdottiAnagrafica.find((p) => p.id === id) || null,
        specie: specieSchedaCorrente,
        terrenoId: terrenoIdCorrente,
        precedenti: () => passaggiDallaLista(document.getElementById('trattamento-id')?.value || null),
        dataRaccolta: (data) => dataRaccoltaDi(
            document.getElementById(cfg.hiddenId)?.value || document.getElementById(cfg.selectId)?.value,
            data
        )
    });
}

function getProdottiRowsFromTable() {
    const tbody = document.getElementById('tbody-prodotti-trattamento');
    if (!tbody) return [];
    const superficie = parseFloat(document.getElementById('trattamento-superficie')?.value) || 0;
    const rows = [];
    tbody.querySelectorAll('tr[data-idx]').forEach((tr, i) => {
        const idx = tr.getAttribute('data-idx');
        const sel = tr.querySelector('.prodotto-select');
        const nomeAltro = tr.querySelector('.prodotto-nome-altro');
        const dosaggioInp = tr.querySelector('.prodotto-dosaggio');
        const costoInp = tr.querySelector('.prodotto-costo');
        const prodottoId = sel?.value || null;
        const prodotto = prodottoId
            ? (listProdottiAnagrafica.find(p => p.id === prodottoId)?.nome || nomeOpzioneProdotto(sel) || prodottoId)
            : (nomeAltro?.value?.trim() || '');
        const dosaggio = dosaggioInp?.value !== '' ? parseFloat(dosaggioInp.value) : null;
        const costo = costoInp?.value !== '' ? parseFloat(costoInp.value) : 0;
        const quantita = (dosaggio != null && superficie > 0) ? dosaggio * superficie : null;
        const prodAnag = listProdottiAnagrafica.find(p => p.id === prodottoId);
        const registro = leggiRegistroRiga(tr);
        const unitaDosaggio = leggiUnitaRigaDom(tr, prodAnag?.unitaMisura);
        rows.push({ prodottoId: prodottoId || null, prodotto, dosaggio, unitaDosaggio, quantita, costo, ...registro, unitaDosaggio });
    });
    return rows;
}

function rigaProdottoVuota() {
    return { prodottoId: null, prodotto: '', dosaggio: null, unitaDosaggio: null, quantita: null, costo: 0 };
}

/** Righe del form: commerciali + conferma. I trattamenti vecchi a prodotto singolo passano dallo stesso helper. */
function righeFormDaTrattamento(t, ctxAllinea) {
    if (t && Array.isArray(t.prodotti) && t.prodotti.length) {
        const prodotti = ctxAllinea
            ? allineaQuantitaProdottiLettura(t.prodotti, ctxAllinea)
            : t.prodotti;
        return righeProdottiPerForm(prodotti);
    }
    return righeProdottiPerForm([{
        prodottoId: null,
        prodotto: (t && t.prodotto) || '',
        dosaggio: t && t.dosaggio != null && t.dosaggio !== '' ? parseFloat(t.dosaggio) : null,
        unitaDosaggio: null,
        quantita: null,
        costo: t && t.costoProdotto != null ? t.costoProdotto : 0
    }]);
}

function conAvversitaPannello(riga, idx) {
    if (riga && rigaHaConferma(riga) && riga.avversita) return riga;
    const box = document.getElementById('registro-scheda-esito');
    if (!box || String(box.getAttribute('data-riga-idx')) !== String(idx)) return riga;
    const campi = leggiCampiAzienda(box);
    if (!campi || !String(campi.avversita || '').trim()) return riga;
    return {
        ...riga,
        avversita: campi.avversita,
        specieUsata: campi.coltura || riga.specieUsata || null,
        riferimentoRiga: riga.riferimentoRiga || (campi.coltura ? {
            nomeProdotto: riga.prodotto || '',
            numeroRegistrazione: riga.numeroRegistrazioneLetto || '',
            colturaScheda: campi.coltura
        } : null)
    };
}

/**
 * Dose fuori intervallo. Con la scheda d'etichetta usa quei valori, anche senza prodotto in anagrafica.
 * @param {Array} rowsProdotti - Righe prodotti da getProdottiRowsFromTable()
 * @returns {Promise<{ valid: boolean, message?: string }>}
 */
async function validaDosaggiProdotti(rowsProdotti) {
    const arricchite = (rowsProdotti || []).map((riga, idx) => conAvversitaPannello(riga, idx));
    let pacchetto = null;
    try {
        pacchetto = await caricaPacchettoPerRighe(arricchite, anagraficaRiga);
    } catch (e) {
        pacchetto = null;
    }
    const messaggi = messaggiDoseFuoriProdotti(arricchite, listProdottiAnagrafica, pacchetto);
    if (!messaggi.length) return { valid: true };
    return { valid: false, message: messaggi.join(' ') };
}

/**
 * Verifica se un trattamento in lista ha dosaggi fuori range (per colonna Avvisi).
 * @param {Object} row - Riga lista (row.trattamento.prodotti)
 * @returns {{ hasWarning: boolean, tooltip: string }}
 */
function specieSchedaCorrente() {
    const colturaId = document.getElementById(cfg.hiddenId)?.value || document.getElementById(cfg.selectId)?.value;
    const record = colture.find((v) => v.id === colturaId);
    if (!record) return null;
    return colturaSchedaRegistro({
        modulo: cfg.modulo,
        destinazioneUva: record.destinazioneUva,
        specie: record.specie,
        colturaNome: record.colturaNome
    });
}

function terrenoIdCorrente() {
    const colturaId = document.getElementById(cfg.hiddenId)?.value || document.getElementById(cfg.selectId)?.value;
    const record = colture.find((v) => v.id === colturaId);
    return record && record.terrenoId ? record.terrenoId : null;
}

async function salvaConfermaProdotto(anag, specie, registro) {
    if (!anag || !anag.id) return;
    const { getDb, doc, updateDoc } = await import(resolvePath('../../../core/services/firebase-service.js'));
    const { getCurrentTenantId } = await import(resolvePath('../../../core/services/tenant-service.js'));
    const tenantId = getCurrentTenantId();
    if (!tenantId) return;
    const payload = unisciConfermaSpecie(anag, specie, registro);
    await updateDoc(doc(getDb(), 'tenants', tenantId, 'prodotti', anag.id), payload);
    Object.assign(anag, payload);
}

function passaggiDallaLista(escludiId) {
    const terrenoId = terrenoIdCorrente();
    return listRows.filter((row) => row.trattamento && row.trattamento.id !== escludiId).flatMap((row) => {
        const t = row.trattamento;
        return (t.prodotti || []).map((p) => ({
            id: t.id,
            data: t.data || row.data,
            terrenoId: row.terrenoId || terrenoId,
            prodottoId: p.prodottoId,
            nome: p.prodotto
        }));
    });
}

function testoSelectFiltro(id) {
    const el = document.getElementById(id);
    if (!el || !el.value) return '';
    const opt = el.options && el.selectedIndex >= 0 ? el.options[el.selectedIndex] : null;
    const label = opt ? String(opt.textContent || '').trim() : '';
    if (!label || /^tutti\b/i.test(label) || /^seleziona\b/i.test(label)) return '';
    return label;
}

function testoAnnoFiltro() {
    const anno = testoSelectFiltro('filter-anno');
    return anno ? ('Anno ' + anno) : '';
}

function testoFiltroImpianto() {
    const nome = testoSelectFiltro(cfg.filterId);
    return nome ? ('Impianto: ' + nome) : '';
}

async function esportaRegistro(formato) {
    if (registroFitosanitarioRidotto('trattamenti', moduloTrattamentiAttivo)) return;
    const { getDb, doc, getDoc } = await import(resolvePath('../../../core/services/firebase-service.js'));
    const { getCurrentTenantId } = await import(resolvePath('../../../core/services/tenant-service.js'));
    const tenantId = getCurrentTenantId();
    let azienda = {};
    if (tenantId) {
        const snap = await getDoc(doc(getDb(), 'tenants', tenantId));
        if (snap.exists()) azienda = aziendaDaTenant(snap.data() || {});
    }
    const nomiMacchine = new Map();
    try {
        const { getAllMacchine } = await import(resolvePath('../../../modules/parco-macchine/services/macchine-service.js'));
        const lista = (await getAllMacchine()) || [];
        lista.forEach((m) => {
            if (m && m.id) nomiMacchine.set(String(m.id), String(m.nome || m.marca || '').trim());
        });
    } catch (_) { /* anagrafica macchine opzionale */ }
    const interventi = listRows.filter((row) => row.trattamento).map((row) => {
        const t = row.trattamento;
        const record = colture.find((v) => v.id === row[cfg.idKey]);
        const macchinaId = t.macchinaId || '';
        return {
            ...azienda,
            data: t.data || row.data,
            terreno: row.terrenoLabel || '',
            coltura: specieSchedaDaRecord(record) || '',
            varieta: record && record.varieta ? record.varieta : '',
            ettari: t.superficieTrattata,
            operatore: t.operatore || '',
            macchinaId,
            macchina: macchinaId,
            macchinaNome: macchinaId ? (nomiMacchine.get(String(macchinaId)) || '') : '',
            acquaEttolitriTotali: t.acquaEttolitriTotali,
            acquaEttolitriPerEttaro: t.acquaEttolitriPerEttaro,
            giorniCarenza: t.giorniCarenza,
            specie: t.specieUsata || specieSchedaDaRecord(record) || '',
            tipoLavoro: row.tipoLavoro || t.tipoLavoro || '',
            lavoroLabel: row.lavoroLabel || '',
            categoria: row.categoria || t.categoria || '',
            tipoTrattamento: t.tipoTrattamento || '',
            tipoRiga: row.tipoRiga || t.tipoRiga || '',
            prodotti: t.prodotti || []
        };
    });
    const nomiOperatori = await risolviNomiOperatoriExport(
        interventi.map((i) => i.operatore),
        getDisplayNameForUserId
    );
    const righe = righeExportRegistro(interventi, { nomiOperatori });
    const testo = formato === 'xml' ? registroToXml(righe) : registroToCsv(righe);
    const blob = new Blob([testo], { type: formato === 'xml' ? 'application/xml' : 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'registro-trattamenti.' + (formato === 'xml' ? 'xml' : 'csv');
    a.click();
    URL.revokeObjectURL(a.href);
    showAlert('Export del registro privato scaricato. GFV non lo invia al SIAN.', 'success');
}

function specieSchedaDaRecord(record) {
    if (!record) return null;
    return colturaSchedaRegistro({
        modulo: cfg.modulo,
        destinazioneUva: record.destinazioneUva,
        specie: record.specie,
        colturaNome: record.colturaNome
    });
}

const dateRaccoltaPerImpianto = new Map();

async function caricaDateRaccolta(rows) {
    const ids = [...new Set((rows || []).map((row) => row[cfg.idKey]).filter(Boolean))];
    const mancanti = ids.filter((id) => !dateRaccoltaPerImpianto.has(id));
    await Promise.all(mancanti.map(async (id) => {
        try {
            let lista = [];
            if (cfg.modulo === 'vigneto') {
                const mod = await import(resolvePath('../../../modules/vigneto/services/vendemmia-service.js'));
                lista = await mod.getVendemmie(id);
            } else if (cfg.modulo === 'frutteto') {
                const mod = await import(resolvePath('../../../modules/frutteto/services/raccolta-frutta-service.js'));
                lista = await mod.getRaccolte(id);
            }
            dateRaccoltaPerImpianto.set(id, (lista || []).map((voce) => voce && voce.data).filter(Boolean));
        } catch (e) {
            dateRaccoltaPerImpianto.set(id, []);
        }
    }));
}

function dataRaccoltaDi(impiantoId, dataTrattamento) {
    return primaDataRaccoltaDopo(dataTrattamento, dateRaccoltaPerImpianto.get(impiantoId) || []);
}

function anagraficaRiga(riga) {
    return riga && riga.prodottoId ? listProdottiAnagrafica.find((p) => p.id === riga.prodottoId) : null;
}

async function conformitaDelleRighe({ data, terrenoId, specieUsata, acquaEttolitriPerEttaro, id, righe, precedenti, dataRaccolta }) {
    const pacchetto = await caricaPacchettoPerRighe(righe || [], anagraficaRiga);
    return valutaConformitaTrattamento(inputConformitaRecord({
        trattamento: { id, data, terrenoId, specieUsata, acquaEttolitriPerEttaro },
        righe: righe || [],
        precedenti,
        dataRaccolta,
        legami: legamiScheda(pacchetto, anagraficaRiga)
    }));
}

function avvisoDosaggioTrattamento(row, pacchetto) {
    const t = row && row.trattamento;
    if (!t || !t.prodotti) return { hasWarning: false, tooltip: '' };
    const messaggi = messaggiDoseFuoriProdotti(t.prodotti, listProdottiAnagrafica, pacchetto);
    const registro = messaggiAvvisoForm({
        data: t.data || row.data,
        terrenoId: row.terrenoId,
        prodotti: t.prodotti,
        ettolitriTotali: t.acquaEttolitriTotali,
        precedenti: passaggiDallaLista(t.id),
        escludiId: t.id
    });
    messaggi.push(...registro);
    return { hasWarning: messaggi.length > 0, tooltip: messaggi.join('; ') };
}

function ricalcolaQuantitaCostoProdotti() {
    const rows = getProdottiRowsFromTable();
    const superficie = parseFloat(document.getElementById('trattamento-superficie')?.value) || 0;
    const tbody = document.getElementById('tbody-prodotti-trattamento');
    if (!tbody) return;
    tbody.querySelectorAll('tr[data-idx]').forEach((tr, i) => {
        const idx = tr.getAttribute('data-idx');
        const r = rows[i];
        if (!r) return;
        const qta = quantitaRigaProdotto(r, superficie);
        const prodAnag = listProdottiAnagrafica.find(p => p.id === r.prodottoId);
        const prezzoUnit = prodAnag?.prezzoUnitario;
        const costoCalc = (qta != null && prezzoUnit != null && prezzoUnit > 0) ? qta * prezzoUnit : r.costo;
        const unitaSpan = tr.querySelector('.prodotto-unita');
        const quantitaSpan = tr.querySelector('.prodotto-quantita');
        const costoInp = tr.querySelector('.prodotto-costo');
        if (unitaSpan) unitaSpan.textContent = prodAnag?.unitaMisura || '-';
        if (quantitaSpan) {
            quantitaSpan.textContent = formattaQuantita(qta);
            const grezzo = valoreQuantitaGrezzo(qta);
            if (grezzo !== '') quantitaSpan.setAttribute('data-valore', grezzo);
            else quantitaSpan.removeAttribute('data-valore');
        }
        if (costoInp) {
            costoInp.value = (Number(costoCalc) || 0).toFixed(2);
            costoInp.readOnly = !!(r.prodottoId && prezzoUnit != null);
        }
    });
    aggiornaTotaleCostoProdotti();
    aggiornaGiorniCarenzaDaProdotti();
}

function aggiornaTotaleCostoProdotti() {
    const rows = getProdottiRowsFromTable();
    const totale = rows.reduce((s, r) => s + (Number(r.costo) || 0), 0);
    const el = document.getElementById('totale-costo-prodotti-trattamento');
    if (el) el.textContent = 'Totale costo prodotti: ' + formatEuroIt(totale) + ' €';
}

function aggiornaGiorniCarenzaDaProdotti() {
    const rows = getProdottiRowsFromTable();
    let maxCarenza = null;
    rows.forEach(r => {
        if (r.giorniCarenzaConfermata != null && r.giorniCarenzaConfermata >= 0) {
            if (maxCarenza == null || r.giorniCarenzaConfermata > maxCarenza) maxCarenza = r.giorniCarenzaConfermata;
            return;
        }
        if (!r.prodottoId) return;
        const p = listProdottiAnagrafica.find(pr => pr.id === r.prodottoId);
        if (p && p.giorniCarenza != null && p.giorniCarenza > 0) {
            if (maxCarenza == null || p.giorniCarenza > maxCarenza) maxCarenza = p.giorniCarenza;
        }
    });
    const inp = document.getElementById('trattamento-giorni-carenza');
    if (inp) inp.value = valoreInputNumerico(maxCarenza);
}

function aggiungiRigaProdottoTrattamento() {
    const rows = getProdottiRowsFromTable();
    rows.push({ prodottoId: null, prodotto: '', dosaggio: null, unitaDosaggio: null, quantita: null, costo: 0 });
    renderProdottiTrattamento(rows);
}

async function loadPoligonoFromZoneLavorateTrattamento(lavoroId) {
    const { getCurrentTenantId } = await import(resolvePath('../../../core/services/tenant-service.js'));
    const { getDb } = await import(resolvePath('../../../core/services/firebase-service.js'));
    const { collection, getDocs } = await import(resolvePath('../../../core/services/firebase-service.js'));
    const tenantId = getCurrentTenantId();
    const db = getDb();
    if (!tenantId || !lavoroId || !db) return null;
    try {
        const zoneRef = collection(db, 'tenants', tenantId, 'lavori', lavoroId, 'zoneLavorate');
        const snap = await getDocs(zoneRef);
        for (const docSnap of snap.docs) {
            const data = docSnap.data();
            if (!data.coordinate || data.coordinate.length < 3) continue;
            const isChiuso = data.isChiuso === true || data.tipo === 'poligono';
            if (!isChiuso) continue;
            const coords = data.coordinate.map(c => {
                const lat = typeof c.lat === 'function' ? c.lat() : (c.lat ?? c._lat);
                const lng = typeof c.lng === 'function' ? c.lng() : (c.lng ?? c._lng);
                return { lat: Number(lat), lng: Number(lng) };
            });
            if (coords.length >= 3) return coords;
        }
    } catch (e) { console.warn('[TRATTAMENTI] loadPoligonoFromZoneLavorate:', e); }
    return null;
}

async function initMappaTrattamento(terreno) {
    const container = document.getElementById('mappa-trattamento-container');
    if (!container) return;
    const center = terreno.polygonCoords && terreno.polygonCoords.length > 0
        ? { lat: terreno.polygonCoords[0].lat, lng: terreno.polygonCoords[0].lng }
        : { lat: 43.7228, lng: 10.4017 };
    mappaTrattamento = new google.maps.Map(container, {
        center,
        zoom: 15,
        mapTypeId: 'satellite',
        mapTypeControl: true,
        streetViewControl: false
    });
    await caricaTerrenoSullaMappaTrattamento(terreno);
}

async function caricaTerrenoSullaMappaTrattamento(terreno) {
    if (!mappaTrattamento || !terreno || !terreno.polygonCoords || terreno.polygonCoords.length === 0) return;
    if (terrenoPolygonTrattamento) terrenoPolygonTrattamento.setMap(null);
    const terrenoCoords = terreno.polygonCoords.map(c => new google.maps.LatLng(c.lat, c.lng));
    terrenoPolygonTrattamento = new google.maps.Polygon({
        paths: terrenoCoords,
        fillColor: '#2E8B57',
        fillOpacity: 0.2,
        strokeColor: '#2E8B57',
        strokeWeight: 3,
        editable: false,
        clickable: false,
        zIndex: 1
    });
    terrenoPolygonTrattamento.setMap(mappaTrattamento);
    terrenoBoundaryCoordsTrattamento = terrenoCoords;
    const bounds = new google.maps.LatLngBounds();
    terrenoCoords.forEach(coord => bounds.extend(coord));
    mappaTrattamento.fitBounds(bounds);
}

/** Normalizza coordinate poligono ed esclude punti non numerici (evita NaN su Google Maps). */
function coordsToValidLatLngArrayForTrattamento(coordinate) {
    if (!coordinate || !coordinate.length || typeof google === 'undefined' || !google.maps) return [];
    const out = [];
    for (let i = 0; i < coordinate.length; i++) {
        const c = coordinate[i];
        if (!c) continue;
        let lat;
        let lng;
        if (typeof c.lat === 'function') {
            lat = c.lat();
            lng = c.lng();
        } else {
            lat = Number(c.lat);
            lng = Number(c.lng);
        }
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
            out.push(new google.maps.LatLng(lat, lng));
        }
    }
    return out;
}

function aggiornaInfoPoligonoTrattamento() {
    const infoDiv = document.getElementById('mappa-info-trattamento');
    const superficieDiv = document.getElementById('superficie-calcolata-trattamento');
    const puntiDiv = document.getElementById('punti-tracciati-trattamento');
    const btnClear = document.getElementById('btn-clear-polygon-trattamento');
    const btnConferma = document.getElementById('btn-conferma-polygon-trattamento');
    if (poligonoCoordsTrattamento.length >= 3) {
        const areaMq = google.maps.geometry.spherical.computeArea(poligonoCoordsTrattamento);
        const areaHa = areaMq / 10000;
        if (superficieDiv) superficieDiv.textContent = Number.isFinite(areaHa) ? (formattaEttariIt(areaHa) + ' ha') : '—';
        if (puntiDiv) puntiDiv.textContent = poligonoCoordsTrattamento.length;
        if (infoDiv) infoDiv.style.display = 'block';
        if (btnClear) btnClear.style.display = 'inline-block';
        if (btnConferma) btnConferma.style.display = 'inline-block';
    } else {
        if (infoDiv) infoDiv.style.display = 'none';
        if (btnClear) btnClear.style.display = 'none';
        if (btnConferma) btnConferma.style.display = 'none';
    }
}

function aggiornaPoligonoSullaMappaTrattamento() {
    if (!mappaTrattamento || poligonoCoordsTrattamento.length < 2) return;
    if (poligonoTrattamentoPoly) { poligonoTrattamentoPoly.setMap(null); poligonoTrattamentoPoly = null; }
    poligonoTrattamentoPoly = new google.maps.Polygon({
        paths: poligonoCoordsTrattamento,
        fillColor: '#6A1B9A',
        fillOpacity: 0.4,
        strokeColor: '#4A148C',
        strokeWeight: 4,
        editable: true,
        draggable: false
    });
    poligonoTrattamentoPoly.setMap(mappaTrattamento);
    google.maps.event.addListener(poligonoTrattamentoPoly.getPath(), 'set_at', () => { poligonoCoordsTrattamento = poligonoTrattamentoPoly.getPath().getArray(); aggiornaInfoPoligonoTrattamento(); });
    google.maps.event.addListener(poligonoTrattamentoPoly.getPath(), 'insert_at', () => { poligonoCoordsTrattamento = poligonoTrattamentoPoly.getPath().getArray(); aggiornaInfoPoligonoTrattamento(); });
    google.maps.event.addListener(poligonoTrattamentoPoly.getPath(), 'remove_at', () => { poligonoCoordsTrattamento = poligonoTrattamentoPoly.getPath().getArray(); aggiornaInfoPoligonoTrattamento(); });
}

function caricaPoligonoEsistenteTrattamento(coordinate, soloConsultazione) {
    if (!coordinate || coordinate.length < 3 || !mappaTrattamento) return;
    poligonoCoordsTrattamento = coordsToValidLatLngArrayForTrattamento(coordinate);
    if (poligonoCoordsTrattamento.length < 3) {
        console.warn(cfg.logTag + ' Poligono non mostrato: meno di 3 coordinate valide (lat/lng).');
        return;
    }
    if (soloConsultazione) {
        if (poligonoTrattamentoPoly) poligonoTrattamentoPoly.setMap(null);
        poligonoTrattamentoPoly = new google.maps.Polygon({
            paths: poligonoCoordsTrattamento,
            fillColor: '#6A1B9A',
            fillOpacity: 0.4,
            strokeColor: '#4A148C',
            strokeWeight: 4,
            editable: false,
            draggable: false,
            map: mappaTrattamento
        });
        aggiornaInfoPoligonoTrattamento();
        return;
    }
    aggiornaPoligonoSullaMappaTrattamento();
    aggiornaInfoPoligonoTrattamento();
}

window.apriMappaTracciamentoTrattamento = async function apriMappaTracciamentoTrattamento() {
    const cbAnagrafe = document.getElementById('trattamento-superficie-anagrafe');
    if (cbAnagrafe && cbAnagrafe.checked && !cbAnagrafe.disabled) {
        return;
    }
    try {
        await ensureGoogleMapsReady({ libraries: ['maps', 'geometry'], timeoutMs: 15000 });
    } catch (e) {
        alert('Google Maps non è ancora caricato. Attendi e riprova.');
        return;
    }
    const lavoroId = document.getElementById('trattamento-lavoro-id').value.trim();
    const soloConsultazione = lavoroId !== '' && !trattamentoFromAttivitaOnly;
    const colturaId = document.getElementById(cfg.hiddenId).value || document.getElementById(cfg.selectId).value;
    if (!colturaId) { alert(cfg.alertSelect); return; }
    const recordColtura = colture.find(v => v.id === colturaId);
    if (!recordColtura || !recordColtura.terrenoId) { alert(cfg.alertNoTerreno); return; }
    const { getTerreno } = await import(resolvePath('../../../core/services/terreni-service.js'));
    const terreno = await getTerreno(recordColtura.terrenoId);
    if (!terreno || !terreno.polygonCoords || terreno.polygonCoords.length === 0) {
        alert('Il terreno non ha confini tracciati. Traccia prima i confini del terreno.');
        return;
    }
    document.getElementById('modal-mappa-trattamento').classList.add('active');
    if (!mappaTrattamento) await initMappaTrattamento(terreno);
    else await caricaTerrenoSullaMappaTrattamento(terreno);
    setTimeout(async () => {
        if (!mappaTrattamento) return;
        if (poligonoCoordsTrattamento && poligonoCoordsTrattamento.length >= 3) {
            const coords = poligonoCoordsTrattamento.map(c => {
                if (typeof c.lat === 'function') return { lat: c.lat(), lng: c.lng() };
                return { lat: c.lat, lng: c.lng };
            });
            caricaPoligonoEsistenteTrattamento(coords, soloConsultazione);
        } else if (lavoroId) {
            const fromLavoro = await loadPoligonoFromZoneLavorateTrattamento(lavoroId);
            if (fromLavoro && fromLavoro.length >= 3) {
                poligonoCoordsTrattamento = fromLavoro.map(c => new google.maps.LatLng(c.lat, c.lng));
                caricaPoligonoEsistenteTrattamento(poligonoCoordsTrattamento, true);
            }
        } else {
            const trattamentoId = document.getElementById('trattamento-id').value;
            if (trattamentoId && colturaId) {
                try {
                    const { getTrattamento } = await import(resolvePath(cfg.servicePath));
                    const t = await getTrattamento(colturaId, trattamentoId);
                    if (t && t.poligonoTrattamento && t.poligonoTrattamento.length >= 3) {
                        caricaPoligonoEsistenteTrattamento(t.poligonoTrattamento, soloConsultazione);
                    }
                } catch (e) { console.warn(e); }
            }
        }
        aggiornaInfoPoligonoTrattamento();
    }, 300);
    if (soloConsultazione) {
        document.getElementById('mappa-trattamento-solo-consultazione').style.display = 'block';
        document.getElementById('btn-draw-polygon-trattamento').style.display = 'none';
        document.getElementById('btn-clear-polygon-trattamento').style.display = 'none';
        document.getElementById('btn-conferma-polygon-trattamento').style.display = 'none';
    } else {
        document.getElementById('mappa-trattamento-solo-consultazione').style.display = 'none';
        document.getElementById('btn-draw-polygon-trattamento').style.display = 'inline-block';
    }
};

window.chiudiMappaTracciamentoTrattamento = function() {
    if (isDrawingPolygonTrattamento && mappaTrattamento && mappaTrattamento.clickListenerTrattamento) {
        google.maps.event.removeListener(mappaTrattamento.clickListenerTrattamento);
        mappaTrattamento.clickListenerTrattamento = null;
    }
    isDrawingPolygonTrattamento = false;
    const mapContainer = document.querySelector('#modal-mappa-trattamento .modal-mappa-body');
    if (mapContainer) mapContainer.classList.remove('drawing-mode');
    const mappaElement = document.getElementById('mappa-trattamento-container');
    if (mappaElement) {
        mappaElement.style.cursor = '';
        mappaElement.querySelectorAll('div').forEach(d => { d.style.cursor = ''; });
        mappaElement.querySelectorAll('canvas').forEach(c => { c.style.cursor = ''; });
    }
    const btn = document.getElementById('btn-draw-polygon-trattamento');
    if (btn) { btn.textContent = '✏️ Traccia Poligono'; btn.style.background = '#17a2b8'; }
    document.getElementById('modal-mappa-trattamento').classList.remove('active');
};

window.eliminaPoligonoTrattamento = function(resetDrawingMode = true) {
    if (poligonoTrattamentoPoly) { poligonoTrattamentoPoly.setMap(null); poligonoTrattamentoPoly = null; }
    poligonoCoordsTrattamento = [];
    firstPointTrattamento = null;
    if (resetDrawingMode) {
        isDrawingPolygonTrattamento = false;
        const mapContainer = document.querySelector('#modal-mappa-trattamento .modal-mappa-body');
        if (mapContainer) mapContainer.classList.remove('drawing-mode');
        const mappaElement = document.getElementById('mappa-trattamento-container');
        if (mappaElement) {
            mappaElement.style.cursor = '';
            mappaElement.querySelectorAll('div').forEach(d => { d.style.cursor = ''; });
            mappaElement.querySelectorAll('canvas').forEach(c => { c.style.cursor = ''; });
        }
        const btn = document.getElementById('btn-draw-polygon-trattamento');
        if (btn) { btn.textContent = '✏️ Traccia Poligono'; btn.style.background = '#17a2b8'; }
        if (mappaTrattamento && mappaTrattamento.clickListenerTrattamento) {
            google.maps.event.removeListener(mappaTrattamento.clickListenerTrattamento);
            mappaTrattamento.clickListenerTrattamento = null;
        }
    }
    aggiornaInfoPoligonoTrattamento();
};

window.confermaPoligonoTrattamento = function() {
    if (poligonoCoordsTrattamento.length < 3) { alert('Traccia almeno 3 punti per creare un poligono valido'); return; }
    const areaMq = google.maps.geometry.spherical.computeArea(poligonoCoordsTrattamento);
    const areaHa = areaMq / 10000;
    const supInput = document.getElementById('trattamento-superficie');
    if (supInput) supInput.value = Number.isFinite(areaHa) ? areaHa.toFixed(2) : '';
    const poligonoInfo = document.getElementById('poligono-info-trattamento');
    if (poligonoInfo) poligonoInfo.style.display = 'block';
    chiudiMappaTracciamentoTrattamento();
};

function findNearestVertexTrattamento(point, boundaryCoords, maxDistance) {
    let nearestVertex = null;
    let minDistance = maxDistance;
    boundaryCoords.forEach(vertex => {
        const distance = google.maps.geometry.spherical.computeDistanceBetween(point, vertex);
        if (distance < minDistance) { minDistance = distance; nearestVertex = vertex; }
    });
    return nearestVertex;
}
function findNearestPointOnBoundaryTrattamento(point, boundaryCoords, maxDistance) {
    let nearestPoint = null;
    let minDistance = maxDistance;
    for (let i = 0; i < boundaryCoords.length; i++) {
        const start = boundaryCoords[i];
        const end = boundaryCoords[(i + 1) % boundaryCoords.length];
        const closestPoint = getClosestPointOnSegmentTrattamento(point, start, end);
        const distance = google.maps.geometry.spherical.computeDistanceBetween(point, closestPoint);
        if (distance < minDistance) { minDistance = distance; nearestPoint = closestPoint; }
    }
    return nearestPoint;
}
function getClosestPointOnSegmentTrattamento(point, segmentStart, segmentEnd) {
    const A = point.lat(), B = point.lng();
    const C = segmentStart.lat(), D = segmentStart.lng();
    const E = segmentEnd.lat(), F = segmentEnd.lng();
    const dx = E - C, dy = F - D;
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared === 0) return segmentStart;
    const t = Math.max(0, Math.min(1, ((A - C) * dx + (B - D) * dy) / lengthSquared));
    return new google.maps.LatLng(C + t * dx, D + t * dy);
}
function getDistanceToBoundaryTrattamento(point, boundaryCoords) {
    let minDistance = Infinity;
    for (let i = 0; i < boundaryCoords.length; i++) {
        const start = boundaryCoords[i];
        const end = boundaryCoords[(i + 1) % boundaryCoords.length];
        const closestPoint = getClosestPointOnSegmentTrattamento(point, start, end);
        const distance = google.maps.geometry.spherical.computeDistanceBetween(point, closestPoint);
        minDistance = Math.min(minDistance, distance);
    }
    return minDistance;
}
function movePointInsideBoundaryTrattamento(point, boundaryCoords) {
    const nearestBoundaryPoint = findNearestPointOnBoundaryTrattamento(point, boundaryCoords, 100);
    if (!nearestBoundaryPoint) return point;
    const center = getPolygonCenterTrattamento(boundaryCoords);
    const dx = center.lat() - nearestBoundaryPoint.lat();
    const dy = center.lng() - nearestBoundaryPoint.lng();
    const length = Math.sqrt(dx * dx + dy * dy);
    if (length === 0) return point;
    const moveDistance = 1 / 111000;
    const normalizedDx = dx / length, normalizedDy = dy / length;
    return new google.maps.LatLng(
        nearestBoundaryPoint.lat() + normalizedDx * moveDistance,
        nearestBoundaryPoint.lng() + normalizedDy * moveDistance
    );
}
function getPolygonCenterTrattamento(coords) {
    let sumLat = 0, sumLng = 0;
    coords.forEach(coord => { sumLat += coord.lat(); sumLng += coord.lng(); });
    return new google.maps.LatLng(sumLat / coords.length, sumLng / coords.length);
}

window.iniziaTracciamentoPoligonoTrattamento = function() {
    if (!mappaTrattamento) return;

    if (isDrawingPolygonTrattamento) {
        isDrawingPolygonTrattamento = false;
        const btn = document.getElementById('btn-draw-polygon-trattamento');
        if (btn) { btn.textContent = '✏️ Traccia Poligono'; btn.style.background = '#17a2b8'; }
        const mapContainer = document.querySelector('#modal-mappa-trattamento .modal-mappa-body');
        if (mapContainer) mapContainer.classList.remove('drawing-mode');
        const mappaElement = document.getElementById('mappa-trattamento-container');
        if (mappaElement) {
            mappaElement.style.cursor = '';
            mappaElement.querySelectorAll('div').forEach(d => { d.style.cursor = ''; });
            mappaElement.querySelectorAll('canvas').forEach(c => { c.style.cursor = ''; });
        }
        if (mappaTrattamento.clickListenerTrattamento) {
            google.maps.event.removeListener(mappaTrattamento.clickListenerTrattamento);
            mappaTrattamento.clickListenerTrattamento = null;
        }
        aggiornaInfoPoligonoTrattamento();
        return;
    }

    if (poligonoTrattamentoPoly) { poligonoTrattamentoPoly.setMap(null); poligonoTrattamentoPoly = null; }
    poligonoCoordsTrattamento = [];
    firstPointTrattamento = null;
    if (mappaTrattamento.clickListenerTrattamento) {
        google.maps.event.removeListener(mappaTrattamento.clickListenerTrattamento);
        mappaTrattamento.clickListenerTrattamento = null;
    }
    isDrawingPolygonTrattamento = true;
    const btn = document.getElementById('btn-draw-polygon-trattamento');
    if (btn) { btn.textContent = '⏸️ Pausa Tracciamento'; btn.style.background = '#dc3545'; }
    const mapContainer = document.querySelector('#modal-mappa-trattamento .modal-mappa-body');
    if (mapContainer) mapContainer.classList.add('drawing-mode');
    const mappaElement = document.getElementById('mappa-trattamento-container');
    if (mappaElement) {
        mappaElement.style.cursor = 'crosshair';
        setTimeout(() => {
            mappaElement.querySelectorAll('div').forEach(d => { d.style.cursor = 'crosshair'; });
            mappaElement.querySelectorAll('canvas').forEach(c => { c.style.cursor = 'crosshair'; });
        }, 100);
    }

    let clickTimeout = null;
    mappaTrattamento.clickListenerTrattamento = mappaTrattamento.addListener('click', (event) => {
        if (!isDrawingPolygonTrattamento) return;
        if (clickTimeout) {
            clearTimeout(clickTimeout);
            clickTimeout = null;
            if (poligonoCoordsTrattamento.length >= 3) {
                isDrawingPolygonTrattamento = false;
                if (btn) { btn.textContent = '✏️ Traccia Poligono'; btn.style.background = '#17a2b8'; }
                if (mapContainer) mapContainer.classList.remove('drawing-mode');
                if (mappaElement) {
                    mappaElement.style.cursor = '';
                    mappaElement.querySelectorAll('div').forEach(d => { d.style.cursor = ''; });
                    mappaElement.querySelectorAll('canvas').forEach(c => { c.style.cursor = ''; });
                }
                if (mappaTrattamento.clickListenerTrattamento) {
                    google.maps.event.removeListener(mappaTrattamento.clickListenerTrattamento);
                    mappaTrattamento.clickListenerTrattamento = null;
                }
                aggiornaPoligonoSullaMappaTrattamento();
                aggiornaInfoPoligonoTrattamento();
                alert('Tracciamento completato. Puoi modificare il poligono trascinando i punti.');
                return;
            }
            return;
        }
        clickTimeout = setTimeout(() => {
            clickTimeout = null;
            const disableSnap = event.domEvent && event.domEvent.shiftKey;
            let snappedPoint = event.latLng;
            let snapApplied = false;

            if (!disableSnap && terrenoBoundaryCoordsTrattamento.length > 0) {
                const vertexSnap = findNearestVertexTrattamento(snappedPoint, terrenoBoundaryCoordsTrattamento, VERTEX_SNAP_DISTANCE_METERS_TRATTAMENTO);
                if (vertexSnap) {
                    const snapDistance = google.maps.geometry.spherical.computeDistanceBetween(snappedPoint, vertexSnap);
                    if (snapDistance <= VERTEX_SNAP_DISTANCE_METERS_TRATTAMENTO) { snappedPoint = vertexSnap; snapApplied = true; }
                }
                if (!snapApplied) {
                    const boundarySnap = findNearestPointOnBoundaryTrattamento(snappedPoint, terrenoBoundaryCoordsTrattamento, SNAP_DISTANCE_METERS_TRATTAMENTO);
                    if (boundarySnap) {
                        const snapDistance = google.maps.geometry.spherical.computeDistanceBetween(snappedPoint, boundarySnap);
                        if (snapDistance <= SNAP_DISTANCE_METERS_TRATTAMENTO) { snappedPoint = boundarySnap; snapApplied = true; }
                    }
                }
            }

            if (snapApplied) {
                const snapMarker = new google.maps.Marker({
                    position: snappedPoint,
                    map: mappaTrattamento,
                    icon: { path: google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: '#00ff00', fillOpacity: 0.8, strokeColor: '#ffffff', strokeWeight: 2 },
                    zIndex: 2000
                });
                setTimeout(() => { if (snapMarker) snapMarker.setMap(null); }, 1000);
            }

            if (terrenoPolygonTrattamento) {
                const isInside = google.maps.geometry.poly.containsLocation(snappedPoint, terrenoPolygonTrattamento);
                const distanceToBoundary = getDistanceToBoundaryTrattamento(snappedPoint, terrenoBoundaryCoordsTrattamento);
                if (!isInside && distanceToBoundary > 3) {
                    alert('Il punto deve essere dentro i confini del terreno!');
                    return;
                }
                if (!isInside && distanceToBoundary <= 3) {
                    snappedPoint = movePointInsideBoundaryTrattamento(snappedPoint, terrenoBoundaryCoordsTrattamento);
                }
            }

            if (poligonoCoordsTrattamento.length === 0) firstPointTrattamento = snappedPoint;

            if (firstPointTrattamento && poligonoCoordsTrattamento.length >= 3) {
                const distanzaDalPrimo = google.maps.geometry.spherical.computeDistanceBetween(snappedPoint, firstPointTrattamento);
                if (distanzaDalPrimo < 20) {
                    poligonoCoordsTrattamento.push(firstPointTrattamento);
                    isDrawingPolygonTrattamento = false;
                    if (btn) { btn.textContent = '✏️ Traccia Poligono'; btn.style.background = '#17a2b8'; }
                    if (mapContainer) mapContainer.classList.remove('drawing-mode');
                    if (mappaElement) {
                        mappaElement.style.cursor = '';
                        mappaElement.querySelectorAll('div').forEach(d => { d.style.cursor = ''; });
                        mappaElement.querySelectorAll('canvas').forEach(c => { c.style.cursor = ''; });
                    }
                    if (mappaTrattamento.clickListenerTrattamento) {
                        google.maps.event.removeListener(mappaTrattamento.clickListenerTrattamento);
                        mappaTrattamento.clickListenerTrattamento = null;
                    }
                    aggiornaPoligonoSullaMappaTrattamento();
                    aggiornaInfoPoligonoTrattamento();
                    alert('Poligono chiuso! Puoi modificarlo trascinando i punti.');
                    return;
                }
            }

            poligonoCoordsTrattamento.push(snappedPoint);
            aggiornaPoligonoSullaMappaTrattamento();
            aggiornaInfoPoligonoTrattamento();
        }, 300);
    });
};

async function loadAnagrafica() {
    const anagraficaMod = await import(resolvePath(cfg.anagraficaPath));
    colture = await anagraficaMod[cfg.listExport]();
    riempiSelectImpianti();
    const annoCorrente = new Date().getFullYear();
    const annoSel = document.getElementById('filter-anno');
    annoSel.innerHTML = '';
    for (let i = 0; i < 6; i++) {
        const y = annoCorrente - i;
        const opt = document.createElement('option');
        opt.value = y;
        opt.textContent = y;
        if (i === 0) opt.selected = true;
        annoSel.appendChild(opt);
    }
}

async function loadTrattamenti() {
    const vid = document.getElementById(cfg.filterId).value || null;
    const annoVal = document.getElementById('filter-anno').value;
    const anno = annoVal ? parseInt(annoVal, 10) : null;
    currentColturaId = vid;
    currentAnno = anno;

    const loading = document.getElementById('loading');
    const tableWrap = document.getElementById('table-wrap');
    const empty = document.getElementById('empty-state');
    const tbody = document.getElementById('tbody-trattamenti');

    const annoEffettivo = anno || new Date().getFullYear();
    if (!annoEffettivo) {
        loading.style.display = 'none';
        tableWrap.style.display = 'none';
        empty.style.display = 'block';
        empty.innerHTML = '<p>Seleziona un anno per vedere i lavori e le attività fitosanitarie (categoria Trattamenti).</p>';
        return;
    }

    loading.style.display = 'block';
    tableWrap.style.display = 'none';
    empty.style.display = 'none';

    try {
        const svc = await import(resolvePath(cfg.servicePath));
        const filtroLista = { filtroCategoria: 'trattamenti' };
        if (vid) {
            listRows = await svc[cfg.perMethod](vid, annoEffettivo, filtroLista);
        } else {
            listRows = await svc[cfg.tuttiMethod](annoEffettivo, filtroLista);
        }
    } catch (e) {
        console.error(cfg.logTag + ' view loadTrattamenti errore', e);
        listRows = [];
    }

    const ridotto = registroFitosanitarioRidotto('trattamenti', moduloTrattamentiAttivo);
    let pacchettoSchede = { schede: new Map(), vocabolario: null, indice: { prodotti: [] } };
    if (!ridotto) {
        try {
            await caricaDateRaccolta(listRows);
        } catch (e) {
            console.warn(cfg.logTag + ' date raccolta', e);
        }
        const righeEtichetta = [];
        listRows.forEach((row) => {
            const prodotti = row.trattamento && row.trattamento.prodotti;
            (prodotti || []).forEach((p) => righeEtichetta.push(p));
        });
        try {
            pacchettoSchede = await caricaPacchettoPerRighe(righeEtichetta, anagraficaRiga);
        } catch (e) {
            console.warn(cfg.logTag + ' schede etichetta', e);
        }
    }

    loading.style.display = 'none';
    if (listRows.length === 0) {
        empty.style.display = 'block';
        empty.innerHTML = ridotto
            ? '<p>' + TESTO_STORICO_BASE_VUOTO + '</p>'
            : (vid ? cfg.emptyFiltered : cfg.emptyYear);
        if (ridotto) nascondiExportRegistro(document);
        return;
    }

    tableWrap.style.display = 'block';
    const basePath = getBasePath();
    const rootPrefix = basePath && basePath !== '/' ? basePath.replace(/\/$/, '') : '';
    const gestioneLavoriUrl = `${rootPrefix}/core/admin/gestione-lavori-standalone.html`;
    const attivitaUrl = `${rootPrefix}/core/attivita-standalone.html`;
    tbody.innerHTML = listRows.map((row, idx) => {
        const t = row.trattamento;
        const valori = valoriEffettiviRigaRegistro(row);
        const costo = t && t.costoTotale != null
            ? formatEuroIt(t.costoTotale)
            : (valori.costo != null ? formatEuroIt(valori.costo) : '-');
        const sup = t && Number.isFinite(Number(t.superficieTrattata))
            ? formatHaIt(t.superficieTrattata)
            : (valori.superficieHa != null ? formatHaIt(valori.superficieHa) : '-');
        let refCell = '-';
        if (row.lavoroId) {
            refCell = `<a href="${gestioneLavoriUrl}?lavoroId=${encodeURIComponent(row.lavoroId)}" target="_blank" class="link-lavoro">🔗 Vedi Lavoro</a>`;
        } else if (row.attivitaId) {
            refCell = `<a href="${attivitaUrl}?attivitaId=${encodeURIComponent(row.attivitaId)}" target="_blank" class="link-lavoro">🔗 Vedi Attività</a>`;
        }
        const avviso = ridotto ? { tooltip: '' } : avvisoDosaggioTrattamento(row, pacchettoSchede);
        const hasTrattamento = !!t;
        let cellaConformita = { html: '-', rowClass: '' };
        if (!ridotto && hasTrattamento) {
            const esitoConformita = valutaConformitaRecord({
                trattamento: {
                    id: t.id,
                    data: t.data || row.data,
                    terrenoId: row.terrenoId,
                    specieUsata: t.specieUsata || specieSchedaDaRecord(colture.find((v) => v.id === row[cfg.idKey])) || '',
                    acquaEttolitriPerEttaro: t.acquaEttolitriPerEttaro
                },
                righe: t.prodotti || [],
                precedenti: passaggiDallaLista(t.id),
                dataRaccolta: dataRaccoltaDi(row[cfg.idKey], t.data || row.data),
                legami: legamiScheda(pacchettoSchede, anagraficaRiga)
            });
            cellaConformita = htmlCellaAvvisi(esitoConformita, avviso.tooltip);
        }
        const avvisiCell = cellaConformita.html;
        const foundColtura = colture.find(v => v.id === row[cfg.idKey]);
        const azioni = (ridotto || row.solaLetturaSenzaAnagrafica) ? '' : htmlAzioniRegistro(
            isRegistroSolaLettura({
                registro: t || row,
                terreno: row.terrenoStato ? { stato: row.terrenoStato } : null,
                impianto: foundColtura
            }),
            hasTrattamento
                ? `<button type="button" class="btn btn-secondary btn-sm" data-edit-row="${idx}">Modifica</button>
               <button type="button" class="btn btn-danger btn-sm" data-delete-row="${idx}">Elimina</button>`
                : `<button type="button" class="btn btn-success btn-sm" data-completa-row="${idx}">${escapeHtml(valori.etichettaAzione)}</button>`
        );
        const colturaLabel = row.solaLetturaSenzaAnagrafica
            ? (row.notaAnagraficaMancante || 'Manca l\'anagrafica: puoi solo consultare.')
            : (row[cfg.nomeKey] || (foundColtura ? cfg.optionLabel(foundColtura) : '') || row[cfg.idKey] || '-');
        return `<tr class="${cellaConformita.rowClass}">
            <td>${formatDate(row.data)}</td>
            <td>${colturaLabel}</td>
            <td>${(row.lavoroLabel || '').substring(0, 40)}${(row.lavoroLabel && row.lavoroLabel.length > 40) ? '…' : ''}</td>
            <td>${row.terrenoLabel || '-'}</td>
            <td>${htmlCellaProdottiLista(row, ridotto)}</td>
            <td>${sup}</td>
            <td>${costo}</td>
            <td>${refCell}</td>
            <td>${avvisiCell}</td>
            <td>${azioni}</td>
        </tr>`;
    }).join('');
    if (ridotto) {
        applicaColonneStoricoBase(tableWrap.querySelector('table'));
        nascondiExportRegistro(document);
    }

}

function riempiSelectImpianti() {
    const selFilter = document.getElementById(cfg.filterId);
    const selModal = document.getElementById(cfg.selectId);
    const scrivi = (sel, records, placeholder) => {
        if (!sel) return;
        const prev = sel.value;
        sel.innerHTML = '<option value="">' + placeholder + '</option>';
        records.forEach((record) => {
            const opt = document.createElement('option');
            opt.value = record.id;
            opt.textContent = cfg.optionLabel(record);
            sel.appendChild(opt);
        });
        if (prev && [...sel.options].some((opt) => opt.value === prev)) sel.value = prev;
        else sel.value = '';
    };
    scrivi(selFilter, impiantiPerFiltro(colture, mostraArchiviatiSelezionato()), cfg.filterAllLabel);
    scrivi(selModal, impiantiPerInserimento(colture), cfg.selectPlaceholder);
    const hiddenId = document.getElementById(cfg.hiddenId);
    const campiBase = document.getElementById('form-campi-base');
    if (hiddenId && hiddenId.value && campiBase && campiBase.style.display === 'none') {
        selezionaImpiantoCorrente(hiddenId.value);
    }
}

function etichettaImpiantoForm(colturaId, row) {
    const found = colture.find((item) => item.id === colturaId);
    return (row && row[cfg.nomeKey])
        || (found ? cfg.optionLabel(found) : '')
        || (row && (row.vignetoNome || row.fruttetoNome))
        || '';
}

function selezionaImpiantoCorrente(colturaId, row) {
    selezionaImpiantoNelForm(document.getElementById(cfg.selectId), colturaId, etichettaImpiantoForm(colturaId, row));
}

function operatoreEsistenteDalForm() {
    const id = document.getElementById('trattamento-id') && document.getElementById('trattamento-id').value;
    const row = listRows.find((item) => item && item.trattamento && String(item.trattamento.id) === String(id || ''));
    return row && row.trattamento ? row.trattamento.operatore : '';
}

function aggiornaVisibilitaOperatore(operatore, lavoroId) {
    applicaVisibilitaOperatoreForm(document, {
        manodoperaAttiva: hasManodoperaModule,
        operatore,
        lavoroId
    });
}

function setDatiBaseReadOnly(data, terrenoLabel, riferimentoLabel) {
    document.getElementById('dati-lavoro-section').style.display = 'block';
    document.getElementById('dati-base-data').textContent = formatDate(data);
    document.getElementById('dati-base-terreno').textContent = terrenoLabel || '-';
    document.getElementById('dati-base-riferimento').textContent = riferimentoLabel || '-';
    document.getElementById('form-campi-base').style.display = 'none';
    document.getElementById('form-campi-data-row').style.display = 'none';
    const selImpianto = document.getElementById(cfg.selectId);
    if (selImpianto) selImpianto.disabled = true;
}

function popolaTabellaMacchineTrattamento(macchineData) {
    const section = document.getElementById('macchine-tabella-section');
    const tbody = document.getElementById('macchine-tabella-body');
    const nessuna = document.getElementById('macchine-nessuna');
    if (!section || !tbody) return;
    section.style.display = 'block';
    if (!macchineData || macchineData.length === 0) {
        tbody.innerHTML = '';
        if (nessuna) nessuna.style.display = 'block';
        return;
    }
    if (nessuna) nessuna.style.display = 'none';
    tbody.innerHTML = macchineData.map(m => '<tr><td style="padding:6px 8px;">' + (m.tipo || '-') + '</td><td style="padding:6px 8px;">' + (m.nome || '-') + '</td><td style="padding:6px 8px;">' + (typeof m.ore === 'number' ? formatDecimaleIt(m.ore, 2) : (m.ore || '-')) + '</td></tr>').join('');
}

function nascondiTabellaMacchineTrattamento() {
    const section = document.getElementById('macchine-tabella-section');
    if (section) section.style.display = 'none';
}

async function openModalCompleta(idx) {
    if (registroFitosanitarioRidotto('trattamenti', moduloTrattamentiAttivo)) return;
    const row = listRows[idx];
    if (!row) return;
    if (row.trattamento) { openModalEditRow(idx); return; }
    const azioneApertura = valoriEffettiviRigaRegistro(row).azione;
    try {
        const svc = await import(resolvePath(cfg.servicePath));
        if (row.lavoroId) {
            await svc.createTrattamentoFromLavoro(row.lavoroId);
        } else if (row.attivitaId) {
            await svc.createTrattamentoFromAttivita(row.attivitaId);
        } else { showAlert('Riga senza lavoro/attività', 'error'); return; }
        const found = row.lavoroId ? await svc.findTrattamentoByLavoroId(row.lavoroId) : await svc.findTrattamentoByAttivitaId(row.attivitaId);
        if (!found || found[cfg.idKey] !== row[cfg.idKey]) { showAlert(cfg.alertNotFound, 'error'); await loadTrattamenti(); return; }
        row.trattamento = found.trattamento;
        document.getElementById('modal-title').textContent = titoloModaleRegistro({
            azione: azioneApertura,
            categoria: 'trattamenti'
        });
        setDatiBaseReadOnly(row.data, row.terrenoLabel, row.lavoroLabel);
        document.getElementById('trattamento-id').value = found.trattamentoId;
        document.getElementById(cfg.hiddenId).value = row[cfg.idKey];
        selezionaImpiantoCorrente(row[cfg.idKey], row);
        aggiornaVisibilitaOperatore(found.trattamento && found.trattamento.operatore, row.lavoroId);
        document.getElementById('trattamento-lavoro-id').value = row.lavoroId || '';
        document.getElementById('trattamento-attivita-id').value = row.attivitaId || '';
        const t = found.trattamento;
        const dataVal = t.data instanceof Date ? t.data : (t.data?.toDate ? t.data.toDate() : new Date(t.data));
        document.getElementById('trattamento-data').value = dataVal.toISOString ? dataVal.toISOString().slice(0, 10) : '';
        document.getElementById('trattamento-superficie').value = Number.isFinite(Number(t.superficieTrattata)) && t.superficieTrattata !== ''
            ? Number(t.superficieTrattata).toFixed(2)
            : '';
        await syncSuperficieAnagrafeCheckboxUi(t, row[cfg.idKey]);
        document.getElementById('trattamento-costo-mano').value = valoreInputNumerico(t.costoManodopera);
        document.getElementById('trattamento-costo-macchina').value = valoreInputNumerico(t.costoMacchina);
        document.getElementById('trattamento-giorni-carenza').value = valoreInputNumerico(t.giorniCarenza);
        scriviAcquaNelForm(t);
        document.getElementById('trattamento-note').value = t.note || '';
        setCondizioniMeteoOnForm(t.condizioniMeteo);
        document.getElementById('trattamento-copertura-terreno').value = t.coperturaTerreno || 'non_dichiarata';
        scriviEsitoScheda('');
        let lavoroRipresaDa = null;
        if (row.lavoroId) {
            const { getLavoro } = await import(resolvePath('../../../core/services/lavori-service.js'));
            const lav = await getLavoro(row.lavoroId);
            lavoroRipresaDa = lav && lav.ripresaDaLavoroId ? lav.ripresaDaLavoroId : null;
            const campoNote = document.getElementById('trattamento-note');
            if (campoNote) campoNote.value = noteModaleDaLavoro(t.note, lav);
            scriviCapacitaBotteNelFormTrattamento(
                await capacitaBotteHlPerAperturaTrattamento(t, lav)
            );
        } else {
            scriviCapacitaBotteNelFormTrattamento(await capacitaBotteHlPerAperturaTrattamento(t, null));
        }
        collegaRiepilogoFormTrattamento();
        aggiornaRiepilogoFormTrattamento();
        const prosegueP = !!(t.prosegueDaTrattamentoId) || !!lavoroRipresaDa;
        document.getElementById('trattamento-prosegue-precedente').checked = prosegueP;
        document.getElementById('trattamento-precedente-wrap').style.display = prosegueP ? 'block' : 'none';
        await populateTrattamentiPrecedentiSelect(row[cfg.idKey], found.trattamentoId, lavoroRipresaDa ? { filterLavoroId: lavoroRipresaDa } : {});
        let parentTrattamentoIdRipresa = t.prosegueDaTrattamentoId || '';
        if (lavoroRipresaDa && !parentTrattamentoIdRipresa) {
            const parentFound = await svc.findTrattamentoByLavoroId(lavoroRipresaDa);
            if (parentFound && parentFound[cfg.idKey] === row[cfg.idKey]) {
                parentTrattamentoIdRipresa = parentFound.trattamentoId;
            }
        }
        document.getElementById('trattamento-precedente-id').value = parentTrattamentoIdRipresa || '';
        await mostraOperatoreNelForm(t.operatore || '', { risolviNome: getDisplayNameForUserId });
        await preparaCampiFase3NelForm(document, {
            visibile: campiFase3Visibili,
            dati: t,
            specie: specieSchedaCorrente(),
            caricaProfilo: caricaPatentinoOperatore
        });
        document.getElementById('trattamento-operatore').removeAttribute('required');
        document.getElementById('trattamento-superficie').removeAttribute('required');
        if (lavoroRipresaDa && parentTrattamentoIdRipresa) {
            await applicaDatiDaTrattamentoPrecedente(row[cfg.idKey], parentTrattamentoIdRipresa);
        } else {
            let lavoroAllinea = null;
            if (row.lavoroId) {
                try {
                    const { getLavoro } = await import(resolvePath('../../../core/services/lavori-service.js'));
                    lavoroAllinea = await getLavoro(row.lavoroId);
                } catch (eLav) { lavoroAllinea = null; }
            }
            let terrenoAllinea = null;
            try {
                const recCol = colture.find((v) => v.id === row[cfg.idKey]);
                if (recCol && recCol.terrenoId) {
                    const { getTerreno } = await import(resolvePath('../../../core/services/terreni-service.js'));
                    terrenoAllinea = await getTerreno(recCol.terrenoId);
                }
            } catch (eTer) { terrenoAllinea = null; }
            let rowsProdotti = righeFormDaTrattamento(t, {
                lavoro: lavoroAllinea,
                terreno: terrenoAllinea,
                movimenti: row.movimentiLavoro || [],
                superficieHa: t.superficieTrattata
            });
            if (!rowsProdotti.length) rowsProdotti = [rigaProdottoVuota()];
            renderProdottiTrattamento(rowsProdotti);
        }
        await ripristinaCardProdottoSalvato(getProdottiRowsFromTable(), { coltura: specieSchedaCorrente() || '' });
        try {
            const { getDatiPrecompilazioneTrattamento } = await import(resolvePath(cfg.servicePath));
            const trPrefill = found.trattamento || {};
            const prefill = await getDatiPrecompilazioneTrattamento(row[cfg.idKey], {
                ...trPrefill,
                lavoroId: trPrefill.lavoroId || row.lavoroId || null,
                attivitaId: trPrefill.attivitaId || row.attivitaId || null
            });
            document.getElementById('trattamento-costo-mano').value = valoreInputNumerico(prefill.costoManodopera);
            document.getElementById('trattamento-costo-macchina').value = valoreInputNumerico(prefill.costoMacchina);
            popolaTabellaMacchineTrattamento(prefill.macchine || []);
        } catch (e) {
            console.warn(cfg.logTag + ' prefill costi/macchine:', e);
            popolaTabellaMacchineTrattamento([]);
        }
        trattamentoFromAttivitaOnly = !!(row.attivitaId && !row.lavoroId);
        const btnZona = document.getElementById('btn-traccia-zona-trattamento');
        if (btnZona) btnZona.textContent = row.lavoroId ? '🗺️ Visualizza zona' : '🗺️ Traccia';
        if (t.superficieDaAnagrafeTerreno) {
            poligonoCoordsTrattamento = [];
        } else if (found.trattamento.poligonoTrattamento && found.trattamento.poligonoTrattamento.length >= 3) {
            poligonoCoordsTrattamento = found.trattamento.poligonoTrattamento.map(c => ({ lat: c.lat, lng: c.lng }));
        } else {
            poligonoCoordsTrattamento = [];
        }
        const poligonoInfo = document.getElementById('poligono-info-trattamento');
        if (poligonoInfo) poligonoInfo.style.display = (!t.superficieDaAnagrafeTerreno && poligonoCoordsTrattamento.length >= 3) ? 'block' : 'none';
        await applyScaricoMagazzinoUi({ ...t, lavoroId: row.lavoroId || t.lavoroId });
        document.getElementById('modal-trattamento').classList.add('active');
        suggestTrattamentoMeteoIfAvailable();
    } catch (err) {
        showAlert(err.message || 'Errore creazione trattamento', 'error');
        await loadTrattamenti();
    }
}

/** Checkbox derivato dai movimenti esistenti (non solo dagli ID): vedi scarico-magazzino-ui.js. */
async function applyScaricoMagazzinoUi(t) {
    await applyScaricoMagazzinoUiShared(t, {
        hasMagazzinoModule,
        categoria: 'trattamenti',
        moduloTrattamentiAttivo
    });
}

/** La risposta dell'operaio sulla miscela, scritta nel lavoro, compare anche nelle note del trattamento. */
function scriviNotaMiscelaDalLavoro(noteTrattamento, lavoro) {
    const campo = document.getElementById('trattamento-note');
    if (!campo || !lavoro) return;
    campo.value = noteTrattamentoConMiscelaLavoro(noteTrattamento, lavoro.note);
}

async function openModalEditRow(idx) {
    await apriConAvviso(() => apriModificaTrattamento(idx), showAlert);
}

async function apriModificaTrattamento(idx) {
    if (registroFitosanitarioRidotto('trattamenti', moduloTrattamentiAttivo)) return;
    const row = listRows[idx];
    if (!row || !row.trattamento) return;
    const t = row.trattamento;
    const colturaId = row[cfg.idKey];
    const trattamentoId = t.id;
    document.getElementById('modal-title').textContent = titoloModaleRegistro({
        azione: 'modifica',
        categoria: 'trattamenti',
        modifica: true
    });
    setDatiBaseReadOnly(row.data, row.terrenoLabel, row.lavoroLabel);
    document.getElementById('trattamento-id').value = trattamentoId;
    document.getElementById(cfg.hiddenId).value = colturaId;
    selezionaImpiantoCorrente(colturaId, row);
    aggiornaVisibilitaOperatore(t.operatore, row.lavoroId || t.lavoroId);
    document.getElementById('trattamento-lavoro-id').value = row.lavoroId || '';
    document.getElementById('trattamento-attivita-id').value = row.attivitaId || '';
    const dataVal = t.data instanceof Date ? t.data : (t.data?.toDate ? t.data.toDate() : new Date(t.data));
    document.getElementById('trattamento-data').value = dataVal.toISOString ? dataVal.toISOString().slice(0, 10) : '';
    document.getElementById('trattamento-superficie').value = Number.isFinite(Number(t.superficieTrattata)) && t.superficieTrattata !== ''
        ? Number(t.superficieTrattata).toFixed(2)
        : '';
    await syncSuperficieAnagrafeCheckboxUi(t, colturaId);
    document.getElementById('trattamento-costo-mano').value = valoreInputNumerico(t.costoManodopera);
    document.getElementById('trattamento-costo-macchina').value = valoreInputNumerico(t.costoMacchina);
    document.getElementById('trattamento-giorni-carenza').value = valoreInputNumerico(t.giorniCarenza);
    scriviAcquaNelForm(t);
    document.getElementById('trattamento-note').value = t.note || '';
    scriviEsitoScheda('');
    setCondizioniMeteoOnForm(t.condizioniMeteo);
    document.getElementById('trattamento-copertura-terreno').value = t.coperturaTerreno || 'non_dichiarata';
    let lavoroRipresaDaEd = null;
    if (row.lavoroId) {
        const { getLavoro } = await import(resolvePath('../../../core/services/lavori-service.js'));
        const lavEd = await getLavoro(row.lavoroId);
        lavoroRipresaDaEd = lavEd && lavEd.ripresaDaLavoroId ? lavEd.ripresaDaLavoroId : null;
        const campoNoteEd = document.getElementById('trattamento-note');
        if (campoNoteEd) campoNoteEd.value = t.note || '';
        scriviCapacitaBotteNelFormTrattamento(
            await capacitaBotteHlPerAperturaTrattamento(t, lavEd)
        );
    } else {
        scriviCapacitaBotteNelFormTrattamento(await capacitaBotteHlPerAperturaTrattamento(t, null));
    }
    collegaRiepilogoFormTrattamento();
    aggiornaRiepilogoFormTrattamento();
    const prosegueEd = !!(t.prosegueDaTrattamentoId) || !!lavoroRipresaDaEd;
    document.getElementById('trattamento-prosegue-precedente').checked = prosegueEd;
    document.getElementById('trattamento-precedente-wrap').style.display = prosegueEd ? 'block' : 'none';
    await populateTrattamentiPrecedentiSelect(colturaId, trattamentoId, lavoroRipresaDaEd ? { filterLavoroId: lavoroRipresaDaEd } : {});
    let parentIdEdit = t.prosegueDaTrattamentoId || '';
    if (lavoroRipresaDaEd && !parentIdEdit) {
        const { findTrattamentoByLavoroId } = await import(resolvePath(cfg.servicePath));
        const parentFound = await findTrattamentoByLavoroId(lavoroRipresaDaEd);
        if (parentFound && parentFound[cfg.idKey] === colturaId) parentIdEdit = parentFound.trattamentoId;
    }
    document.getElementById('trattamento-precedente-id').value = parentIdEdit || '';
    await mostraOperatoreNelForm(t.operatore || '', { risolviNome: getDisplayNameForUserId });
    await preparaCampiFase3NelForm(document, {
        visibile: campiFase3Visibili,
        dati: t,
        specie: specieSchedaCorrente(),
        caricaProfilo: caricaPatentinoOperatore
    });
    if (row.lavoroId || row.attivitaId) {
        document.getElementById('trattamento-operatore').removeAttribute('required');
        document.getElementById('trattamento-superficie').removeAttribute('required');
    } else {
        document.getElementById('trattamento-operatore').setAttribute('required', '');
        document.getElementById('trattamento-superficie').setAttribute('required', '');
    }
    const hasProdotti = t.prodotti && t.prodotti.some(r => (r.prodotto || '').trim());
    if (lavoroRipresaDaEd && parentIdEdit && !hasProdotti) {
        await applicaDatiDaTrattamentoPrecedente(colturaId, parentIdEdit);
    } else {
        let lavoroAllineaEd = null;
        if (row.lavoroId) {
            try {
                const { getLavoro } = await import(resolvePath('../../../core/services/lavori-service.js'));
                lavoroAllineaEd = await getLavoro(row.lavoroId);
            } catch (eLavEd) { lavoroAllineaEd = null; }
        }
        let terrenoAllineaEd = null;
        try {
            const recColEd = colture.find((v) => v.id === colturaId);
            if (recColEd && recColEd.terrenoId) {
                const { getTerreno } = await import(resolvePath('../../../core/services/terreni-service.js'));
                terrenoAllineaEd = await getTerreno(recColEd.terrenoId);
            }
        } catch (eTerEd) { terrenoAllineaEd = null; }
        let rowsProdotti = righeFormDaTrattamento(t, {
            lavoro: lavoroAllineaEd,
            terreno: terrenoAllineaEd,
            movimenti: row.movimentiLavoro || [],
            superficieHa: t.superficieTrattata
        });
        if (!rowsProdotti.length) rowsProdotti = [rigaProdottoVuota()];
        renderProdottiTrattamento(rowsProdotti);
    }
    await ripristinaCardProdottoSalvato(getProdottiRowsFromTable(), { coltura: specieSchedaCorrente() || '' });
    try {
        const { getDatiPrecompilazioneTrattamento } = await import(resolvePath(cfg.servicePath));
        const prefill = await getDatiPrecompilazioneTrattamento(colturaId, {
            ...t,
            lavoroId: t.lavoroId || row.lavoroId || null,
            attivitaId: t.attivitaId || row.attivitaId || null
        });
        document.getElementById('trattamento-costo-mano').value = valoreInputNumerico(prefill.costoManodopera ?? t.costoManodopera);
        document.getElementById('trattamento-costo-macchina').value = valoreInputNumerico(prefill.costoMacchina ?? t.costoMacchina);
        popolaTabellaMacchineTrattamento(prefill.macchine || []);
    } catch (e) {
        console.warn(cfg.logTag + ' prefill costi/macchine:', e);
        popolaTabellaMacchineTrattamento([]);
    }
    trattamentoFromAttivitaOnly = !!(row.attivitaId && !row.lavoroId);
    const btnZona = document.getElementById('btn-traccia-zona-trattamento');
    if (btnZona) btnZona.textContent = row.lavoroId ? '🗺️ Visualizza zona' : '🗺️ Traccia';
    if (t.superficieDaAnagrafeTerreno) {
        poligonoCoordsTrattamento = [];
    } else if (t.poligonoTrattamento && t.poligonoTrattamento.length >= 3) {
        poligonoCoordsTrattamento = t.poligonoTrattamento.map(c => ({ lat: c.lat, lng: c.lng }));
    } else if (row.lavoroId) {
        const fromLavoro = await loadPoligonoFromZoneLavorateTrattamento(row.lavoroId);
        poligonoCoordsTrattamento = fromLavoro ? fromLavoro.map(c => ({ lat: c.lat, lng: c.lng })) : [];
    } else {
        poligonoCoordsTrattamento = [];
    }
    const poligonoInfo = document.getElementById('poligono-info-trattamento');
    if (poligonoInfo) poligonoInfo.style.display = (!t.superficieDaAnagrafeTerreno && poligonoCoordsTrattamento.length >= 3) ? 'block' : 'none';
    await applyScaricoMagazzinoUi({ ...t, lavoroId: row.lavoroId || t.lavoroId });
    document.getElementById('modal-trattamento').classList.add('active');
    suggestTrattamentoMeteoIfAvailable();
}

function readCondizioniMeteoFromForm() {
    const el = document.getElementById('trattamento-condizioni-meteo');
    const v = el && el.value ? String(el.value).trim() : '';
    return v || null;
}

function setCondizioniMeteoOnForm(value) {
    const el = document.getElementById('trattamento-condizioni-meteo');
    if (el) el.value = value || '';
    const hint = document.getElementById('trattamento-condizioni-meteo-hint');
    if (hint) hint.remove();
}

function suggestTrattamentoMeteoIfAvailable() {
    if (typeof window.__tonySuggestTrattamentoCondizioniMeteo === 'function') {
        window.__tonySuggestTrattamentoCondizioniMeteo(window.Tony && window.Tony.context);
    }
}

function closeModal() {
    document.getElementById('modal-trattamento').classList.remove('active');
    const copEl = document.getElementById('trattamento-copertura-terreno');
    if (copEl) copEl.value = 'non_dichiarata';
    const cbPr = document.getElementById('trattamento-prosegue-precedente');
    if (cbPr) cbPr.checked = false;
    const wrapPr = document.getElementById('trattamento-precedente-wrap');
    if (wrapPr) wrapPr.style.display = 'none';
    const selPr = document.getElementById('trattamento-precedente-id');
    if (selPr) selPr.innerHTML = '<option value="">— Seleziona —</option>';
    const cbAn = document.getElementById('trattamento-superficie-anagrafe');
    if (cbAn) {
        cbAn.checked = false;
        cbAn.disabled = false;
    }
    const hint = document.getElementById('trattamento-superficie-anagrafe-hint');
    if (hint) hint.style.display = 'none';
    const sup = document.getElementById('trattamento-superficie');
    if (sup) sup.readOnly = false;
    const btnT = document.getElementById('btn-traccia-zona-trattamento');
    if (btnT) {
        btnT.disabled = false;
        btnT.style.opacity = '';
        btnT.title = 'Traccia o visualizza zona trattata sulla mappa';
    }
    const selImpianto = document.getElementById(cfg.selectId);
    if (selImpianto) selImpianto.disabled = false;
    const campiBase = document.getElementById('form-campi-base');
    if (campiBase) campiBase.style.display = 'none';
}

async function saveTrattamento(e) {
    e.preventDefault();
    if (registroFitosanitarioRidotto('trattamenti', moduloTrattamentiAttivo)) return;
    const id = document.getElementById('trattamento-id').value.trim();
    const colturaIdFromHidden = document.getElementById(cfg.hiddenId).value;
    const colturaIdFromSelect = document.getElementById(cfg.selectId).value;
    const colturaId = colturaIdFromHidden || colturaIdFromSelect;
    if (!colturaId) { showAlert(cfg.alertMissing, 'error'); return; }

    let costoManodopera = parseFloat(document.getElementById('trattamento-costo-mano').value) || 0;
    let costoMacchina = parseFloat(document.getElementById('trattamento-costo-macchina').value) || 0;
    const lavoroIdVal = document.getElementById('trattamento-lavoro-id').value.trim();
    const attivitaIdVal = document.getElementById('trattamento-attivita-id').value.trim();
    if ((lavoroIdVal || attivitaIdVal) && costoManodopera === 0 && costoMacchina === 0) {
        try {
            const { getDatiPrecompilazioneTrattamento } = await import(resolvePath(cfg.servicePath));
            const prefill = await getDatiPrecompilazioneTrattamento(colturaId, { lavoroId: lavoroIdVal || null, attivitaId: attivitaIdVal || null });
            const mano = valoreInputNumerico(prefill.costoManodopera);
            const macchina = valoreInputNumerico(prefill.costoMacchina);
            costoManodopera = mano === '' ? 0 : mano;
            costoMacchina = macchina === '' ? 0 : macchina;
        } catch (err) {
            console.warn(cfg.logTag + ' ricalcolo costi in salvataggio:', err);
        }
    }

    const rowsProdotti = getProdottiRowsFromTable();
    if (!rowsProdotti.length || !rowsProdotti.some(r => (r.prodotto || '').trim())) {
        showAlert('Aggiungi almeno una riga prodotto con nome.', 'error');
        return;
    }
    const checkDosaggi = await validaDosaggiProdotti(rowsProdotti);
    if (!checkDosaggi.valid && !confirm('Attenzione: ' + checkDosaggi.message + ' Salvare comunque?')) {
        return;
    }
    const acquaUsata = leggiAcquaDalForm();
    const avvisiRegistro = messaggiAvvisoForm({
        data: document.getElementById('trattamento-data').value,
        terrenoId: terrenoIdCorrente(),
        prodotti: rowsProdotti,
        ettolitriTotali: acquaUsata.ettolitriTotali,
        precedenti: passaggiDallaLista(id),
        escludiId: id
    });
    const conformitaSalva = await conformitaDelleRighe({
        data: document.getElementById('trattamento-data').value,
        terrenoId: terrenoIdCorrente(),
        specieUsata: specieSchedaCorrente(),
        acquaEttolitriPerEttaro: acquaUsata.ettolitriPerEttaro,
        id,
        righe: rowsProdotti,
        precedenti: passaggiDallaLista(id),
        dataRaccolta: dataRaccoltaDi(colturaId, document.getElementById('trattamento-data').value)
    });
    const avvisiUniti = messaggiUnici(avvisiRegistro.concat(testiSegnalati(conformitaSalva)));
    if (!chiediSalvaComunque(avvisiUniti, (testo) => confirm(testo))) {
        return;
    }
    const costoProdottoTotale = rowsProdotti.reduce((s, r) => s + (Number(r.costo) || 0), 0);
    const dataVal = document.getElementById('trattamento-data').value;
    const giorniCarenzaVal = document.getElementById('trattamento-giorni-carenza').value.trim();
    const cbAnagrafe = document.getElementById('trattamento-superficie-anagrafe');
    const usaSuperficieAnagrafe = !!(cbAnagrafe && cbAnagrafe.checked && !cbAnagrafe.disabled);
    let superficieTrattataNum = (() => { const v = document.getElementById('trattamento-superficie').value; const n = parseFloat(v); return isNaN(n) ? null : Math.round(n * 100) / 100; })();
    if (usaSuperficieAnagrafe) {
        const { getTerreno } = await import(resolvePath('../../../core/services/terreni-service.js'));
        const vObj = colture.find(x => x.id === colturaId);
        if (vObj && vObj.terrenoId) {
            const ter = await getTerreno(vObj.terrenoId);
            if (ter && ter.superficie != null && ter.superficie !== '') {
                const n = parseFloat(ter.superficie);
                if (!isNaN(n) && n > 0) superficieTrattataNum = Math.round(n * 100) / 100;
            }
        }
        if (superficieTrattataNum == null || superficieTrattataNum <= 0) {
            showAlert('Superficie terreno non disponibile in anagrafe. Completa il dato sul terreno o deseleziona l’opzione.', 'error');
            return;
        }
    }
    let tipoTrattamentoResolved = '';
    try {
        const { getTrattamento } = await import(resolvePath(cfg.servicePath));
        const existingTr = await getTrattamento(colturaId, id);
        if (existingTr && existingTr.tipoTrattamento) {
            tipoTrattamentoResolved = existingTr.tipoTrattamento;
        }
    } catch (e) {
        console.warn(cfg.logTag + ' tipo trattamento esistente:', e);
    }
    if (!tipoTrattamentoResolved) {
        const { inferTipoTrattamentoColturaFromTipoLavoroNome } = await import(resolvePath('../../../core/config/trattamenti-lavoro-defaults.js'));
        let tipoLavoroNome = '';
        if (lavoroIdVal) {
            const { getLavoro } = await import(resolvePath('../../../core/services/lavori-service.js'));
            const lav = await getLavoro(lavoroIdVal);
            tipoLavoroNome = lav && lav.tipoLavoro ? lav.tipoLavoro : '';
        } else if (attivitaIdVal) {
            const { getAttivita } = await import(resolvePath('../../../core/services/attivita-service.js'));
            const att = await getAttivita(attivitaIdVal);
            tipoLavoroNome = att && att.tipoLavoro ? att.tipoLavoro : '';
        }
        tipoTrattamentoResolved = inferTipoTrattamentoColturaFromTipoLavoroNome(tipoLavoroNome);
    }
    const data = {
        data: dataVal ? new Date(dataVal) : new Date(),
        prodotti: rowsProdotti.map(r => ({
            prodottoId: r.prodottoId || null,
            prodotto: (r.prodotto || '').trim(),
            dosaggio: r.dosaggio,
            unitaDosaggio: r.unitaDosaggio || null,
            quantita: r.quantita,
            costo: Number(r.costo) || 0,
            principioAttivo: r.principioAttivo || null,
            fonteScheda: r.fonteScheda || null,
            dataLetturaScheda: r.dataLetturaScheda || null,
            ...campiConfermaRiga(r),
            specieUsata: r.specieUsata || specieSchedaCorrente()
        })),
        costoProdotto: costoProdottoTotale,
        tipoTrattamento: tipoTrattamentoResolved,
        operatore: operatoreDaSalvareTrattamento({
            gruppoVisibile: !!(document.getElementById('trattamento-operatore-group') && document.getElementById('trattamento-operatore-group').style.display !== 'none'),
            valoreForm: leggiOperatoreDalForm(),
            operatoreEsistente: operatoreEsistenteDalForm()
        }),
        superficieTrattata: superficieTrattataNum,
        superficieDaAnagrafeTerreno: usaSuperficieAnagrafe,
        costoManodopera,
        costoMacchina,
        giorniCarenza: giorniCarenzaVal ? parseInt(giorniCarenzaVal, 10) : null,
        acquaEttolitriPerEttaro: acquaUsata.ettolitriPerEttaro,
        acquaEttolitriTotali: acquaUsata.ettolitriTotali,
        capacitaBotteHl: capacitaBotteHlDalFormTrattamento(),
        specieUsata: specieSchedaCorrente(),
        note: document.getElementById('trattamento-note').value.trim() || null,
        condizioniMeteo: readCondizioniMeteoFromForm()
    };
    Object.assign(data, campiFase3DaInviare(document, 'trattamenti', campiFase3Visibili));
    const copVal = document.getElementById('trattamento-copertura-terreno').value;
    data.coperturaTerreno = ['completa', 'parziale', 'non_dichiarata'].includes(copVal) ? copVal : 'non_dichiarata';
    const prosegueCb = document.getElementById('trattamento-prosegue-precedente');
    data.prosegueDaTrattamentoId = (prosegueCb && prosegueCb.checked)
        ? (document.getElementById('trattamento-precedente-id').value.trim() || null)
        : null;
    if (prosegueCb && prosegueCb.checked) {
        const prevId = data.prosegueDaTrattamentoId;
        if (!prevId) {
            showAlert('Seleziona il trattamento precedente oppure deseleziona l’opzione.', 'error');
            return;
        }
        if (prevId === id) {
            showAlert('Il trattamento precedente non può coincidere con il trattamento corrente.', 'error');
            return;
        }
        try {
            const { getTrattamento } = await import(resolvePath(cfg.servicePath));
            const prev = await getTrattamento(colturaId, prevId);
            if (!prev) {
                showAlert(cfg.alertPrevNotFound, 'error');
                return;
            }
        } catch (ve) {
            showAlert(ve.message || 'Verifica trattamento precedente non riuscita.', 'error');
            return;
        }
    }
    if (usaSuperficieAnagrafe) {
        data.poligonoTrattamento = null;
    } else if (poligonoCoordsTrattamento && poligonoCoordsTrattamento.length >= 3) {
        data.poligonoTrattamento = poligonoCoordsTrattamento.map(c =>
            typeof c.lat === 'function' ? { lat: c.lat(), lng: c.lng() } : { lat: c.lat, lng: c.lng }
        );
    }
    if (lavoroIdVal) data.lavoroId = lavoroIdVal;
    if (attivitaIdVal) data.attivitaId = attivitaIdVal;

    try {
        const { updateTrattamento } = await import(resolvePath(cfg.servicePath));
        if (!id) { showAlert('Trattamento non trovato', 'error'); return; }
        const scaricoGroup = document.getElementById('trattamento-scarico-magazzino-group');
        const scaricoOpts = (scaricoGroup && scaricoGroup.style.display !== 'none')
            ? { registraScaricoMagazzino: !!document.getElementById('trattamento-registra-scarico-magazzino')?.checked }
            : {};
        scaricoOpts.categoriaRegistro = 'trattamenti';
        if (lavoroIdVal) scaricoOpts.lavoroId = lavoroIdVal;
        await updateTrattamento(colturaId, id, data, scaricoOpts);
        showAlert('Trattamento aggiornato.', 'success');
        closeModal();
        await loadTrattamenti();
    } catch (err) {
        showAlert(err.message || 'Errore salvataggio', 'error');
    }
}

async function deleteTrattamentoConfirmRow(idx) {
    if (registroFitosanitarioRidotto('trattamenti', moduloTrattamentiAttivo)) return;
    const row = listRows[idx];
    if (!row || !row.trattamento) return;
    const verdict = valutaCancellazioneRegistro(row.trattamento, { scaricoMagazzinoStornato: true });
    const domanda = verdict.messaggio + '\n\nEliminare i dati trattamento? Il lavoro o l\'attività resta.';
    if (!verdict.consentita) {
        if (!confirm(domanda + '\n\nConfermo di avere già esportato il registro.')) return;
    } else if (!confirm(domanda)) return;
    try {
        const { deleteTrattamento } = await import(resolvePath(cfg.servicePath));
        await deleteTrattamento(row[cfg.idKey], row.trattamento.id, { exportConfermato: !verdict.consentita });
        showAlert('Trattamento eliminato. La riga resta come "da completare".', 'success');
        await loadTrattamenti();
    } catch (err) {
        showAlert(err.message || 'Errore eliminazione', 'error');
    }
}

async function init() {
    const firebaseService = await import(resolvePath('../../../core/services/firebase-service.js'));
    const { initializeTenantService, getCurrentTenantId, getCurrentTenant, setCurrentTenantId, hasModuleAccess, getAvailableModules } = await import(resolvePath('../../../core/services/tenant-service.js'));
    const auth = firebaseService.getAuthInstance();
    initializeTenantService();
    const { onAuthStateChanged } = firebaseService;
    onAuthStateChanged(auth, async (user) => {
        if (!user) user = await resolveAuthUser(auth);
        if (user) utenteRegistroNome = user.displayName || user.email || user.uid || '';
        if (!user) {
            window.location.href = await loginPageUrl(resolvePath('../../../core/auth/login-standalone.html'));
            return;
        }
        let tenantId = getCurrentTenantId();
        if (!tenantId && cfg.waitForTenant) {
            for (let i = 0; i < 10; i++) {
                await new Promise(resolve => setTimeout(resolve, 100));
                tenantId = getCurrentTenantId();
                if (tenantId) break;
            }
        }
        if (tenantId) setCurrentTenantId(tenantId);
        if (!tenantId) {
            showAlert('Nessun tenant selezionato.', 'error');
            return;
        }
        const tenantGate = await getCurrentTenant().catch(() => null);
        const { richiediModulo } = await import(resolvePath('../../../core/js/module-page-guard.js'));
        if (cfg.modulo && !richiediModulo(tenantGate, cfg.modulo)) return;
        hasManodoperaModule = await leggiManodoperaAttiva({
            hasModuleAccess,
            getCurrentTenant,
            getCurrentTenantId
        });
        try {
            hasMagazzinoModule = await hasModuleAccess('magazzino');
            const modules = await getAvailableModules();

            // Inizializza context Tony con i moduli attivi usando helper
            if (window.Tony && window.Tony.initContextWithModules) {
                window.Tony.initContextWithModules(modules);
            } else {
                // Fallback se helper non disponibile (retry manuale)
                var initTonyContext = function(retries) {
                    retries = retries || 0;
                    if (window.Tony && typeof window.Tony.setContext === 'function') {
                        window.Tony.setContext('dashboard', {
                            info_azienda: { moduli_attivi: modules },
                            moduli_attivi: modules
                        });
                        console.log(cfg.tonyLog + ' Context Tony inizializzato con moduli:', modules);
                    } else if (retries < 10) {
                        setTimeout(function() { initTonyContext(retries + 1); }, 500);
                    }
                };
                initTonyContext();
            }
        } catch (err) { console.warn('Verifica moduli magazzino/Tony:', err); }
        aggiornaVisibilitaOperatore('', '');
        await loadAnagrafica();
        await loadProdottiAnagrafica();
        window.__tonyTrattamentoCampoApi = {
            renderProdotti: function(rows) { renderProdottiTrattamento(rows); },
            getProdottiAnagrafica: function() { return listProdottiAnagrafica; },
            syncSuperficieAnagrafeAfterTonyInject: syncSuperficieAnagrafeAfterTonyInject,
            getTerrenoId: function() {
                const vid = document.getElementById(cfg.hiddenId).value;
                const v = colture.find(x => x.id === vid);
                return v && v.terrenoId ? v.terrenoId : null;
            }
        };
        bindAcquaCampi();
        const notaRegistro = document.getElementById('registro-nota');
        if (notaRegistro) notaRegistro.textContent = notaRegistroTesto();
        const btnCsv = document.getElementById('btn-export-registro-csv');
        const btnXml = document.getElementById('btn-export-registro-xml');
        if (btnCsv) btnCsv.addEventListener('click', () => esportaRegistro('csv'));
        if (btnXml) btnXml.addEventListener('click', () => esportaRegistro('xml'));
        document.getElementById('btn-aggiungi-prodotto-trattamento').addEventListener('click', aggiungiRigaProdottoTrattamento);
        document.getElementById('trattamento-superficie').addEventListener('input', ricalcolaQuantitaCostoProdotti);
        document.getElementById(cfg.filterId).addEventListener('change', loadTrattamenti);
        document.getElementById('filter-anno').addEventListener('change', loadTrattamenti);
        const mostraArchiviati = document.getElementById('filter-mostra-archiviati');
        if (mostraArchiviati && mostraArchiviati.getAttribute('data-archivio-bound') !== '1') {
            mostraArchiviati.setAttribute('data-archivio-bound', '1');
            mostraArchiviati.addEventListener('change', async () => {
                riempiSelectImpianti();
                await loadTrattamenti();
            });
        }
        bindAzioniLista(document.getElementById('table-wrap'), {
            onEdit: (idx) => openModalEditRow(idx),
            onCompleta: (idx) => openModalCompleta(idx),
            onDelete: (idx) => deleteTrattamentoConfirmRow(idx),
            onError: (err) => showAlert((err && err.message) || 'Non riesco ad aprire il trattamento.', 'error')
        });
        document.getElementById('close-modal').addEventListener('click', closeModal);
        document.getElementById('cancel-btn').addEventListener('click', closeModal);
        document.getElementById('form-trattamento').addEventListener('submit', saveTrattamento);
        collegaRiepilogoFormTrattamento();
        const cbProsegue = document.getElementById('trattamento-prosegue-precedente');
        if (cbProsegue) {
            cbProsegue.addEventListener('change', function() {
                document.getElementById('trattamento-precedente-wrap').style.display = this.checked ? 'block' : 'none';
                if (!this.checked) document.getElementById('trattamento-precedente-id').value = '';
            });
        }
        const selPrecedente = document.getElementById('trattamento-precedente-id');
        if (selPrecedente) {
            selPrecedente.addEventListener('change', async function() {
                const vid = document.getElementById(cfg.hiddenId).value;
                const pid = this.value;
                if (!pid || !vid) return;
                if (!document.getElementById('trattamento-prosegue-precedente').checked) return;
                await applicaDatiDaTrattamentoPrecedente(vid, pid);
            });
        }
        const cbSupAnag = document.getElementById('trattamento-superficie-anagrafe');
        if (cbSupAnag) cbSupAnag.addEventListener('change', function() { applySuperficieDaAnagrafeTerreno(this.checked); });
        const btnTraccia = document.getElementById('btn-traccia-zona-trattamento');
        if (btnTraccia) btnTraccia.addEventListener('click', () => window.apriMappaTracciamentoTrattamento && window.apriMappaTracciamentoTrattamento());
        document.getElementById('close-mappa-trattamento').addEventListener('click', () => window.chiudiMappaTracciamentoTrattamento && window.chiudiMappaTracciamentoTrattamento());
        document.getElementById('btn-annulla-mappa-trattamento').addEventListener('click', () => window.chiudiMappaTracciamentoTrattamento && window.chiudiMappaTracciamentoTrattamento());
        document.getElementById('btn-draw-polygon-trattamento').addEventListener('click', () => window.iniziaTracciamentoPoligonoTrattamento && window.iniziaTracciamentoPoligonoTrattamento());
        document.getElementById('btn-clear-polygon-trattamento').addEventListener('click', () => window.eliminaPoligonoTrattamento && window.eliminaPoligonoTrattamento());
        document.getElementById('btn-conferma-polygon-trattamento').addEventListener('click', () => window.confermaPoligonoTrattamento && window.confermaPoligonoTrattamento());
        moduloTrattamentiAttivo = await isModuloTrattamentiAttivoAsync();
        applicaSottotitoloPaginaTrattamenti(document, moduloTrattamentiAttivo);
        campiFase3Visibili = await campiFase3TrattamentiVisibiliAsync();
        await preparaCampiFase3NelForm(document, { visibile: campiFase3Visibili });
        collegaPatentinoOperatore(document, caricaPatentinoOperatore);
        if (registroFitosanitarioRidotto('trattamenti', moduloTrattamentiAttivo)) {
            nascondiExportRegistro(document);
        }
        const esitoExport = await esitoExportTrattamentiAsync();
        if (esitoExport === 'base' || esitoExport === 'registro') {
            const exportApi = {
                leggiRighe: () => listRows,
                colturaDi: (row) => {
                    const found = colture.find((v) => v.id === row[cfg.idKey]);
                    return row[cfg.nomeKey] || (found ? cfg.optionLabel(found) : '') || row.vignetoNome || row.fruttetoNome || '';
                },
                leggiMeta: () => ({
                    periodo: testoAnnoFiltro(),
                    filtri: testoFiltroImpianto()
                }),
                onAvviso: (msg, tipo) => showAlert(msg, tipo || 'error')
            };
            const mod = await import('../../modules/trattamenti/js/registro-export-file.js');
            if (esitoExport === 'base') await mod.collegaExportLavori(document, exportApi);
            else await mod.collegaExportRegistroSuPulsantiBase(document, exportApi);
        }
        await loadTrattamenti();
        await apriModificaTrattamentoDaUrl();
    });
}

async function preparaFiltriPerModificaDaUrl() {
    const search = window.location.search;
    const impiantoId = leggiImpiantoIdDaUrl(search, [cfg.idKey, 'impiantoId']);
    const anno = leggiAnnoDaUrl(search);
    let ricarica = false;
    if (impiantoId) {
        const sel = document.getElementById(cfg.filterId);
        const presente = sel && [...sel.options].some((opt) => opt.value === impiantoId);
        if (!presente) {
            const box = document.getElementById('filter-mostra-archiviati');
            if (box && !box.checked) {
                box.checked = true;
                riempiSelectImpianti();
            }
        }
        if (sel && [...sel.options].some((opt) => opt.value === impiantoId) && sel.value !== impiantoId) {
            sel.value = impiantoId;
            ricarica = true;
        }
    }
    if (anno) {
        const annoSel = document.getElementById('filter-anno');
        if (annoSel && [...annoSel.options].some((opt) => opt.value === anno) && annoSel.value !== anno) {
            annoSel.value = anno;
            ricarica = true;
        }
    }
    if (ricarica) await loadTrattamenti();
}

async function trovaIndiceTrattamentoDaUrl(recordId) {
    let idx = indiceRigaPerTrattamentoId(listRows, recordId);
    if (idx >= 0) return idx;
    const annoSel = document.getElementById('filter-anno');
    if (!annoSel) return -1;
    const anni = [...annoSel.options].map((opt) => opt.value).filter(Boolean);
    const annoCorrente = annoSel.value;
    for (let i = 0; i < anni.length; i += 1) {
        if (anni[i] === annoCorrente) continue;
        annoSel.value = anni[i];
        await loadTrattamenti();
        idx = indiceRigaPerTrattamentoId(listRows, recordId);
        if (idx >= 0) return idx;
    }
    if (annoCorrente) annoSel.value = annoCorrente;
    await loadTrattamenti();
    return -1;
}

async function apriModificaTrattamentoDaUrl() {
    if (!leggiIdModificaTrattamento(window.location.search)) return;
    await preparaFiltriPerModificaDaUrl();
    await eseguiAperturaModificaDaUrl({
        search: window.location.search,
        trovaIndice: (recordId) => trovaIndiceTrattamentoDaUrl(recordId),
        apri: (idx) => openModalEditRow(idx),
        avvisa: (messaggio) => showAlert(messaggio, 'error'),
        pulisci: () => pulisciParametriModificaTrattamento(window)
    });
}
init();
}

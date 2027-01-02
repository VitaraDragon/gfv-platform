/**
 * Gestione Lavori Events - Event handlers per modal e form
 * 
 * @module core/admin/js/gestione-lavori-events
 */

// ============================================
// IMPORTS
// ============================================
import {
    showAlert,
    applyLavoroFormContoTerziDaPianificareLock,
    resetLavoroFormContoTerziLock,
    syncRequiredConVisibilita,
    etichettaCampoLavoro,
    primoCampoVisibileNonValido
} from './gestione-lavori-utils.js';
import { listedSelectValue } from '../../js/lavoro-cascade-filters.js';
import { dateLikeToLocalCalendarIso } from '../../js/date-format-it.js';
import {
    parseSospensioneCausa,
    sospensioneFieldsForModificaSave
} from '../../services/lavoro-sospensione.js';
import {
    erroreSalvataggioStato,
    statoPerSelectModifica
} from '../../services/lavoro-ripresa-guasto.js';
import {
    trovaTerrenoPerId,
    confermaMezziInUsoAlSalvataggioLavoro,
    refreshAvvisoMezzoInUsoLavoro
} from './gestione-lavori-controller.js';
import {
    isLavoroSolaLettura,
    MESSAGGIO_SOLA_LETTURA,
    risolviColturaDaTerreno
} from '../../../shared/js/storico-sola-lettura.js';
import { applicaSolaLetturaAlForm } from '../../../shared/js/form-sola-lettura.js';
import {
    caricaProdottiMiscelaNelForm,
    installaMiscelaLavoro,
    registraCaricamentoProdottiMiscela,
    scriviMiscelaNelForm,
    scriviAnteprimaMiscela,
    azzeraAvvisoRegistroForm,
    mostraAvvisoRegistroForm,
    tipoLavoroETrattamento,
    tipoLavoroEConcimazione,
    tipoLavoroConMiscela,
    tipoLavoroConSeme,
    tipoLavoroMostraProdotti,
    valoreTipoLavoroDaOpzioni
} from '../../../shared/js/registro-trattamenti-lavoro.js';
import {
    chiudiSemaforoPianificazione,
    chiediSemaforoPianificazione,
    collegaSemaforoPianificazione
} from '../../../shared/js/registro-trattamenti-lavoro-semaforo.js';
import {
    isModuloTrattamentiAttivoAsync,
    valutaAllineamentoTrattamentoCollegato
} from '../../../shared/js/modulo-trattamenti-gate.js';
import {
    aggiornaCampoVolumeIrrigazione,
    campiVolumeIrrigazione,
    installaCampoVolumeIrrigazione,
    scriviVolumeIrrigazioneNelForm
} from '../../../shared/js/irrigazione-volume-form.js';
import { operatoreMacchinaIdPerSalvataggio } from '../../services/ore-operai-logic.js';

import {
    messaggioScaricoMagazzinoNonRiuscito,
    scaricoMagazzinoDaAvvisare,
    messaggioGiacenzaDopoScaricoAutomatico,
    messaggioStornoScaricoRiapertura,
    messaggioChiusuraPadreRipresaNonRiuscita
} from '../../services/scarico-magazzino-avviso.js';
import { chiusuraRipresaParziale } from '../../services/lavoro-ripresa-criteri.js';
import {
    conAttesaChiusuraLavoro,
    iniziaAttesaChiusuraLavoro,
    fineAttesaChiusuraLavoro
} from '../../../shared/js/chiusura-lavoro-attesa.js';

function avvisaSeScaricoMagazzinoNonRiuscito(esito, scaricoErr) {
    if (scaricoErr || scaricoMagazzinoDaAvvisare(esito)) {
        showAlert(messaggioScaricoMagazzinoNonRiuscito(esito, scaricoErr), 'warning');
        return true;
    }
    const testoGiacenza = messaggioGiacenzaDopoScaricoAutomatico(esito && esito.prodottiSottoSoglia);
    if (testoGiacenza) {
        showAlert(testoGiacenza, 'warning');
        return true;
    }
    return false;
}

function formLavoroEl() {
    return document.getElementById('lavoro-form');
}

function segnaMiscelaLavoroNonPronta() {
    const form = formLavoroEl();
    if (!form) return;
    form.dataset.miscelaPronta = '0';
    form.dataset.miscelaToccata = '0';
}

function segnaMiscelaLavoroPronta() {
    const form = formLavoroEl();
    if (form) form.dataset.miscelaPronta = '1';
}

function installaToccoMiscelaLavoro() {
    const form = formLavoroEl();
    if (!form || form.dataset.miscelaToccoListener === '1') return;
    form.dataset.miscelaToccoListener = '1';
    const marca = (e) => {
        const t = e.target;
        if (!t) return;
        const id = String(t.id || '');
        const nellaSezione = t.closest && t.closest('#lavoro-miscela-section');
        if (id.startsWith('lavoro-miscela') || nellaSezione) {
            form.dataset.miscelaToccata = '1';
        }
    };
    form.addEventListener('input', marca);
    form.addEventListener('change', marca);
}

function extraTipoLavoroDalForm() {
    const cat = document.getElementById('lavoro-categoria-principale');
    const sub = document.getElementById('lavoro-sottocategoria');
    return {
        categoria: cat && cat.value,
        categoriaNome: cat && cat.selectedIndex >= 0 ? (cat.options[cat.selectedIndex].text || '') : '',
        sottocategoria: sub && sub.value,
        sottocategoriaNome: sub && sub.selectedIndex >= 0 ? (sub.options[sub.selectedIndex].text || '') : ''
    };
}

function devePreservareMiscelaOriginale(lavoroOriginale) {
    const prodotti = lavoroOriginale && lavoroOriginale.miscelaPrevista && lavoroOriginale.miscelaPrevista.prodotti;
    if (!Array.isArray(prodotti) || prodotti.length === 0) return false;
    const form = formLavoroEl();
    const pronta = !!(form && form.dataset.miscelaPronta === '1');
    const toccata = !!(form && form.dataset.miscelaToccata === '1');
    return !pronta || !toccata;
}

async function eseguiScaricoMagazzinoLavoro(lavoro, lavoroId, extra = {}) {
    try {
        const { chiudiLavoroEScaricaMagazzino } = await import('../../services/lavoro-trattamento-scarico-chiusura.js');
        const chiusura = await chiudiLavoroEScaricaMagazzino(lavoroId, {
            origine: extra.origine || 'gestione-lavori',
            tenantId: extra.tenantId,
            db: extra.db || null,
            isParziale: extra.isParziale === true,
            lavoroSnapshot: { ...lavoro, id: lavoroId }
        });
        return {
            esito: chiusura && chiusura.esitoScarico,
            chiusuraOrigine: chiusura && chiusura.chiusuraOrigine,
            err: null
        };
    } catch (err) {
        console.warn('[GESTIONE-LAVORI] Scarico magazzino trattamento:', err);
        return { esito: null, chiusuraOrigine: null, err };
    }
}

async function aggiornaPadreInListaDopoRipresa(lavoriList, chiusuraOrigine) {
    if (!chiusuraOrigine || !chiusuraOrigine.updated || !chiusuraOrigine.origineId) return;
    const origine = (lavoriList || []).find((l) => l.id === chiusuraOrigine.origineId);
    if (!origine) return;
    const { applicaChiusuraPadreInLista } = await import('../../services/lavori-service.js');
    applicaChiusuraPadreInLista(origine, chiusuraOrigine.origineAggiornata || {
        stato: 'completato',
        percentualeCompletamento: 100,
        superficieRimanente: 0,
        completatoTramiteRipresaId: chiusuraOrigine.ripresaId || null,
        note: origine.note
    });
    if (typeof window !== 'undefined' && typeof window.applyFilters === 'function') {
        window.applyFilters();
    }
}

async function patchChiusuraSenzaCorrompereRipresa(lavoro, superficieTerreno) {
    const isRipresa = Boolean(lavoro && lavoro.ripresaDaLavoroId);
    if (!isRipresa) {
        return {
            superficieTotaleLavorata: superficieTerreno,
            superficieRimanente: 0
        };
    }
    const { quotaEttariRipresa } = await import('../../services/lavori-service.js');
    const quota = quotaEttariRipresa(lavoro);
    const patch = {};
    if (quota != null && quota > 0) {
        patch.superficieTotaleLavorata = quota;
        if (!(Number(lavoro.superficieRipresaHa) > 0)) patch.superficieRipresaHa = quota;
    }
    // Non azzerare superficieRimanente prima dello scarico: è il fallback della quota.
    return patch;
}

async function eseguiStornoMagazzinoLavoro(lavoroId, lavoroOriginale) {
    try {
        const { stornaScaricoMagazzinoSeLavoroRiaperto } = await import('../../services/lavoro-trattamento-scarico-chiusura.js');
        const esito = await stornaScaricoMagazzinoSeLavoroRiaperto(lavoroId, lavoroOriginale);
        return { esito, err: null };
    } catch (err) {
        console.warn('[GESTIONE-LAVORI] Storno magazzino alla riapertura:', err);
        return { esito: null, err };
    }
}

const CAMPO_VOLUME_IRRIGAZIONE_LAVORO = {
    formId: 'lavoro-form',
    tipoSelectIds: ['lavoro-tipo-lavoro'],
    gruppoId: 'lavoro-volume-irrigazione-group',
    idsCambio: ['lavoro-categoria-principale', 'lavoro-sottocategoria']
};

function terreniInMemoria(state) {
    const sorgente = state || (typeof window !== 'undefined' ? window.lavoriState : null) || {};
    return (sorgente && sorgente.terreniList) || [];
}

async function caricaProdottiMiscela() {
    const terrenoId = document.getElementById('lavoro-terreno')?.value || '';
    let specie = null;
    try {
        const { contestoRegistroTerreno } = await import('../../../shared/js/registro-trattamenti-passaggi.js');
        const ctx = await contestoRegistroTerreno(terrenoId, { terreni: terreniInMemoria() });
        specie = ctx && ctx.specie;
    } catch (err) {
        console.warn('[GESTIONE-LAVORI] specie registro', err);
    }
    try {
        const esito = await caricaProdottiMiscelaNelForm({
            getProdotti: async () => {
                const { getAllProdotti } = await import('../../../modules/magazzino/services/prodotti-service.js');
                return await getAllProdotti({ soloAttivi: true }) || [];
            },
            specie
        });
        if (esito && esito.esito === 'errore') {
            console.warn('[GESTIONE-LAVORI] prodotti miscela', esito.errore);
        }
    } catch (err) {
        console.warn('[GESTIONE-LAVORI] prodotti miscela', err);
    }
}

registraCaricamentoProdottiMiscela(() => { caricaProdottiMiscela(); });

function azzeraAvvisiAperturaLavoro() {
    chiudiSemaforoPianificazione();
    const box = document.getElementById('lavoro-avviso-carenza');
    if (box) {
        box.hidden = true;
        box.textContent = '';
    }
    azzeraAvvisoRegistroForm();
    const assenzaBox = document.getElementById('lavoro-avviso-assenza');
    if (assenzaBox) {
        assenzaBox.hidden = true;
        assenzaBox.textContent = '';
    }
}

async function leggiTerrenoPerChiusura(terrenoId, tenantId, db, terreniList) {
    const id = String(terrenoId || '').trim();
    if (!id) return null;
    const locale = (terreniList || []).find((t) => t && String(t.id) === id);
    if (locale) return locale;
    if (!db || !tenantId) return null;
    const { doc, getDoc } = await import('../../services/firebase-service.js');
    const snap = await getDoc(doc(db, 'tenants', tenantId, 'terreni', id));
    if (!snap.exists()) return null;
    return { id, ...snap.data() };
}

async function chiediConfermaChiusuraSenzaPerimetro(lavori, { tenantId, db, terreniList } = {}) {
    const { confermaChiusuraLavoriSenzaPerimetro } = await import('../../../shared/js/chiusura-lavoro-perimetro.js');
    return confermaChiusuraLavoriSenzaPerimetro({
        lavori,
        terreniList: terreniList || [],
        leggiTerreno: (terrenoId) => leggiTerrenoPerChiusura(terrenoId, tenantId, db, terreniList)
    });
}

let avvisoAssenzaTicket = 0;

async function aggiornaAvvisoAssenzaFormLavoro() {
    const box = document.getElementById('lavoro-avviso-assenza');
    if (!box) return;
    const ticket = ++avvisoAssenzaTicket;
    const data = document.getElementById('lavoro-data-inizio')?.value || '';
    const tipo = document.querySelector('input[name="tipo-assegnazione"]:checked')?.value;
    const operaioId = document.getElementById('lavoro-operaio')?.value || '';
    const capoId = document.getElementById('lavoro-caposquadra')?.value || '';
    const ids = [];
    if (tipo === 'autonomo' && operaioId) ids.push(operaioId);
    if (tipo === 'squadra' && capoId) ids.push(capoId);
    if (tipo === 'squadra' && capoId) {
        const squadre = (typeof window !== 'undefined' && window.lavoriState && window.lavoriState.squadreList) || [];
        const squadra = squadre.find((s) => String(s.caposquadraId) === String(capoId));
        const membri = squadra && Array.isArray(squadra.operai) ? squadra.operai : [];
        membri.forEach((op) => {
            const id = typeof op === 'string' ? op : (op && (op.id || op.uid || op.operaioId || op.userId));
            if (id && !ids.includes(String(id))) ids.push(String(id));
        });
    }
    if (!data || !ids.length) {
        if (ticket === avvisoAssenzaTicket) {
            box.hidden = true;
            box.textContent = '';
        }
        return;
    }
    try {
        const { getAssenzaConfermataPerOperaioGiorno } = await import('../../services/manodopera-assenze-service.js');
        const { getAssenzaTipoLabel } = await import('../../config/manodopera-assenze-config.js');
        const { formatIsoDateToItalianShort } = await import('../../js/date-format-it.js');
        const operai = (typeof window !== 'undefined' && window.lavoriState && (window.lavoriState.operaiList || window.lavoriState.caposquadraList)) || [];
        const testi = [];
        for (const id of ids) {
            const assenza = await getAssenzaConfermataPerOperaioGiorno(id, data);
            if (ticket !== avvisoAssenzaTicket) return;
            if (!assenza) continue;
            const persona = operai.find((p) => String(p.id || p.uid) === String(id));
            const nome = (persona && (persona.nome || persona.displayName || persona.name)) || 'Questa persona';
            const tipoLabel = (assenza.tipoLabel || getAssenzaTipoLabel(assenza.tipo) || assenza.tipo || 'assenza').toLowerCase();
            testi.push(`${nome} è assente il ${formatIsoDateToItalianShort(data)} (${tipoLabel}).`);
        }
        if (ticket !== avvisoAssenzaTicket) return;
        if (!testi.length) {
            box.hidden = true;
            box.textContent = '';
            return;
        }
        box.hidden = false;
        box.textContent = testi.join(' ');
    } catch (err) {
        if (ticket !== avvisoAssenzaTicket) return;
        console.warn('[GESTIONE-LAVORI] avviso assenza', err);
    }
}

async function avvisiLavoroAllApertura(sessione) {
    if (sessione != null && sessione !== lavoroModalSessione) return;
    await chiediSemaforoPianificazione({ subito: true });
    if (sessione != null && sessione !== lavoroModalSessione) return;
    await aggiornaAvvisoCarenzaLavoro(null, sessione);
}

/** Scrive la miscela nel form, oppure la azzera se manca (Crea / lavoro senza miscela). */
function scriviOAzzeraMiscelaApertura(miscela) {
    scriviMiscelaNelForm(miscela || null);
    const anteprima = document.getElementById('lavoro-miscela-anteprima');
    if (anteprima) scriviAnteprimaMiscela(anteprima, miscela);
}

/** Miscela, semaforo e carenza partono a modale già aperto. Un errore non lo chiude. */
function avviaCalcoliAperturaLavoro(miscela, sessione, registroAvvisi) {
    installaCampoVolumeIrrigazione(CAMPO_VOLUME_IRRIGAZIONE_LAVORO);
    // Prima i valori salvati (prodotto/dose/avversità): non dipendono da magazzino/etichetta.
    installaMiscelaLavoro();
    installaToccoMiscelaLavoro();
    segnaMiscelaLavoroNonPronta();
    scriviOAzzeraMiscelaApertura(miscela);
    if (Array.isArray(registroAvvisi) && registroAvvisi.length) {
        mostraAvvisoRegistroForm(registroAvvisi);
    }
    Promise.resolve()
        .then(async () => {
            if (sessione !== lavoroModalSessione) return null;
            await preparaMiscelaNelForm(miscela, sessione);
            if (sessione !== lavoroModalSessione) return null;
            if (Array.isArray(registroAvvisi) && registroAvvisi.length) {
                mostraAvvisoRegistroForm(registroAvvisi);
            }
            return avvisiLavoroAllApertura(sessione);
        })
        .catch((err) => {
            console.error('[GESTIONE-LAVORI] apertura modale', err);
        });
}

async function preparaMiscelaNelForm(miscela, sessione) {
    installaMiscelaLavoro();
    await caricaProdottiMiscela();
    if (sessione != null && sessione !== lavoroModalSessione) return;
    // Dopo le opzioni magazzino, riapplica: la select prodotto resta agganciata.
    // Senza miscela si azzera: form.reset() non toglie le righe extra della tabella.
    scriviOAzzeraMiscelaApertura(miscela);
    if (sessione == null || sessione === lavoroModalSessione) segnaMiscelaLavoroPronta();
}

async function ricalcolaAvvisoRegistroLavoroCorrente() {
    const terrenoId = document.getElementById('lavoro-terreno')?.value || '';
    const dataInizio = document.getElementById('lavoro-data-inizio')?.value || '';
    const tipoLavoro = document.getElementById('lavoro-tipo-lavoro')?.value || '';
    const sel = document.getElementById('lavoro-tipo-lavoro');
    const nomeTipo = sel && sel.selectedIndex >= 0 ? (sel.options[sel.selectedIndex].text || '') : '';
    if (!tipoLavoroETrattamento(nomeTipo) && !tipoLavoroETrattamento(tipoLavoro)) {
        azzeraAvvisoRegistroForm();
        return;
    }
    try {
        const { componiMiscelaDalForm, avvisiMiscelaLavoro } = await import('../../../shared/js/registro-trattamenti-lavoro.js');
        const { avvisiSenzaConteggioDoppione, valutaTrattamentoPianificato } = await import('../../../shared/js/semaforo-etichetta-pianificazione.js');
        const miscela = componiMiscelaDalForm(null, null);
        let precedenti = [];
        let specie = null;
        try {
            const { contestoRegistroTerreno, unisciPassaggiLavoriPianificati } = await import('../../../shared/js/registro-trattamenti-passaggi.js');
            const ctx = await contestoRegistroTerreno(terrenoId, { terreni: (window.lavoriState && window.lavoriState.terreniList) || [] });
            precedenti = unisciPassaggiLavoriPianificati(ctx && ctx.passaggi, (window.lavoriState && window.lavoriState.lavoriList) || [], {
                terrenoId,
                lavoroIdEscluso: document.getElementById('lavoro-id')?.value || '',
                includiLavoriSenzaScheda: true
            });
            specie = ctx && ctx.specie;
        } catch (err) {
            console.warn('[GESTIONE-LAVORI] ricalcolo avviso registro', err);
        }
        const avvisiVecchi = avvisiMiscelaLavoro({
            miscela,
            terrenoId,
            data: dataInizio,
            precedenti,
            prodottiAnagrafica: [],
            specie
        });
        let conformita = { colore: 'grigio', motivi: [], perRiga: [], testiDaConfermare: [] };
        try {
            conformita = valutaTrattamentoPianificato({
                miscela,
                data: dataInizio,
                terrenoId,
                specie,
                lavoroId: document.getElementById('lavoro-id')?.value || '',
                precedenti,
                oggi: new Date()
            });
        } catch (_) { /* semaforo opzionale nel ricalcolo */ }
        mostraAvvisoRegistroForm(avvisiSenzaConteggioDoppione(avvisiVecchi, conformita));
    } catch (err) {
        console.warn('[GESTIONE-LAVORI] ricalcolo avviso registro', err);
    }
}

function installaMiscelaSulFormLavoro() {
    const form = document.getElementById('lavoro-form');
    installaMiscelaLavoro();
    installaToccoMiscelaLavoro();
    collegaSemaforoPianificazione(() => contestoSemaforoLavoro(null));
    if (!form || form.dataset.miscelaProdotti === '1') return;
    form.dataset.miscelaProdotti = '1';
    form.addEventListener('change', (e) => {
        const id = e.target && e.target.id;
        if (id === 'lavoro-terreno') {
            azzeraAvvisoRegistroForm();
            caricaProdottiMiscela();
            aggiornaAvvisoCarenzaLavoro(null);
            ricalcolaAvvisoRegistroLavoroCorrente();
        }
        if (id === 'lavoro-data-inizio' || id === 'lavoro-tipo-lavoro') {
            if (id === 'lavoro-tipo-lavoro') azzeraAvvisoRegistroForm();
            aggiornaAvvisoCarenzaLavoro(null);
            ricalcolaAvvisoRegistroLavoroCorrente();
        }
        if (id === 'lavoro-data-inizio' || id === 'lavoro-operaio' || id === 'lavoro-caposquadra'
            || (e.target && e.target.name === 'tipo-assegnazione')) {
            aggiornaAvvisoAssenzaFormLavoro();
        }
        if (id === 'lavoro-miscela-prodotto' || id === 'lavoro-miscela-nome') {
            azzeraAvvisoRegistroForm();
            ricalcolaAvvisoRegistroLavoroCorrente();
        }
    });
}

async function contestoSemaforoLavoro(state) {
    const sorgente = state || (typeof window !== 'undefined' ? window.lavoriState : null) || {};
    const terrenoId = document.getElementById('lavoro-terreno')?.value || '';
    const data = document.getElementById('lavoro-data-inizio')?.value || '';
    const lavoroId = document.getElementById('lavoro-id')?.value || '';
    const attrezzoId = document.getElementById('lavoro-attrezzo')?.value || '';
    const attrezzo = ((sorgente && sorgente.attrezziList) || []).find((a) => a.id === attrezzoId) || null;
    let precedenti = [];
    let specie = null;
    try {
        const { contestoRegistroTerreno, unisciPassaggiLavoriPianificati } = await import('../../../shared/js/registro-trattamenti-passaggi.js');
        const ctx = await contestoRegistroTerreno(terrenoId, { terreni: terreniInMemoria(sorgente) });
        specie = ctx && ctx.specie;
        precedenti = unisciPassaggiLavoriPianificati(ctx && ctx.passaggi, (sorgente && sorgente.lavoriList) || [], {
            terrenoId,
            lavoroIdEscluso: lavoroId,
            includiLavoriSenzaScheda: true
        });
    } catch (err) {
        console.warn('[GESTIONE-LAVORI] passaggi registro', err);
    }
    let prodotti = [];
    try {
        const { getAllProdotti } = await import('../../../modules/magazzino/services/prodotti-service.js');
        prodotti = await getAllProdotti({ soloAttivi: true }) || [];
    } catch (err) {
        prodotti = [];
    }
    return {
        terreni: (sorgente && sorgente.terreniList) || [],
        terrenoId,
        data,
        lavoroId,
        specie,
        precedenti,
        prodotti,
        attrezzo
    };
}

export async function aggiornaAvvisoCarenzaLavoro(state, sessione) {
    const box = document.getElementById('lavoro-avviso-carenza');
    if (!box) return;
    if (!(await isModuloTrattamentiAttivoAsync())) {
        box.hidden = true;
        box.textContent = '';
        return;
    }
    if (sessione != null && sessione !== lavoroModalSessione) return;
    const sorgente = state || (typeof window !== 'undefined' ? window.lavoriState : null) || {};
    const { tipoLavoroRaccolta } = await import('../../../shared/js/semaforo-etichetta-pianificazione.js');
    const sel = document.getElementById('lavoro-tipo-lavoro');
    const nomeTipo = sel && sel.selectedIndex >= 0 ? (sel.options[sel.selectedIndex].text || sel.value || '') : '';
    if (!tipoLavoroRaccolta(nomeTipo).eRaccolta) {
        box.hidden = true;
        box.textContent = '';
        return;
    }
    const terrenoId = document.getElementById('lavoro-terreno')?.value || '';
    const dataInizio = document.getElementById('lavoro-data-inizio')?.value || '';
    const lavoroId = document.getElementById('lavoro-id')?.value || '';
    const lavoro = ((sorgente && sorgente.lavoriList) || []).find((voce) => voce && String(voce.id) === String(lavoroId));
    const terreno = ((sorgente && sorgente.terreniList) || []).find((t) => t && t.id === terrenoId);
    const { aggiornaAvvisoCarenzaRaccolta, caricaTrattamentiPerCarenza, dataRaccoltaPerCarenza } = await import('../../../shared/js/avviso-carenza-raccolta.js');
    const { contestoRegistroTerreno } = await import('../../../shared/js/registro-trattamenti-passaggi.js');
    let specie = '';
    try {
        const ctx = await contestoRegistroTerreno(terrenoId, { terreni: terreniInMemoria(sorgente) });
        specie = ctx && ctx.specie || '';
    } catch (err) {
        specie = '';
    }
    const trattamenti = await caricaTrattamentiPerCarenza({ terrenoId });
    if (sessione != null && sessione !== lavoroModalSessione) return;
    await aggiornaAvvisoCarenzaRaccolta({
        box,
        dataRaccolta: dataRaccoltaPerCarenza(lavoro, dataInizio),
        coltura: specie,
        tipoLavoro: nomeTipo,
        terrenoColtura: terreno && terreno.coltura,
        trattamenti,
        terrenoId,
        lavori: (sorgente && sorgente.lavoriList) || []
    });
}

export async function miscelaPrevistaPerSalvataggio(state, terrenoId, dataInizio, tipoLavoro, attrezzoId, extra = {}) {
    const sel = document.getElementById('lavoro-tipo-lavoro');
    const nomeTipo = sel && sel.selectedIndex >= 0 ? (sel.options[sel.selectedIndex].text || '') : '';
    const extraTipo = extraTipoLavoroDalForm();
    const eConcimazione = tipoLavoroEConcimazione(nomeTipo) || tipoLavoroEConcimazione(tipoLavoro);
    const eTrattamento = tipoLavoroETrattamento(nomeTipo) || tipoLavoroETrattamento(tipoLavoro);
    const conMiscela = tipoLavoroMostraProdotti(nomeTipo, extraTipo)
        || tipoLavoroMostraProdotti(tipoLavoro, extraTipo)
        || tipoLavoroMostraProdotti(nomeTipo, extra.lavoroOriginale)
        || tipoLavoroMostraProdotti(tipoLavoro, extra.lavoroOriginale)
        || tipoLavoroConSeme(nomeTipo, extraTipo)
        || tipoLavoroConSeme(tipoLavoro, extraTipo);
    if (devePreservareMiscelaOriginale(extra.lavoroOriginale)) {
        return { annullato: false, conserva: true, miscela: undefined, avvisi: [], conformita: null, confermatoIl: null };
    }
    const moduloTrattamentiAttivo = await isModuloTrattamentiAttivoAsync(extra);
    // Registro spento: i trattamenti restano sul testo già salvato. Concimazione, fertirrigazione,
    // semina e tipi con prodotti restano compilabili dalla sezione miscela.
    const eSemina = tipoLavoroConSeme(nomeTipo, extraTipo) || tipoLavoroConSeme(tipoLavoro, extraTipo);
    const prodottiSenzaRegistro = eConcimazione || eSemina || (conMiscela && !eTrattamento);
    if (!moduloTrattamentiAttivo && !prodottiSenzaRegistro) {
        return { annullato: false, conserva: true, miscela: undefined, avvisi: [], conformita: null, confermatoIl: null };
    }
    const { componiMiscelaDalForm, avvisiMiscelaLavoro } = await import('../../../shared/js/registro-trattamenti-lavoro.js');
    const {
        avvisiSenzaConteggioDoppione,
        messaggiConfermaPianificazione,
        pianificazioneGiaConfermata,
        valutaTrattamentoPianificato
    } = await import('../../../shared/js/semaforo-etichetta-pianificazione.js');
    const { chiediSalvaComunque } = await import('../../../shared/js/registro-trattamenti-conformita.js');
    if (!conMiscela) {
        return { annullato: false, miscela: null, avvisi: [], conformita: null, confermatoIl: null };
    }
    const terreno = (state.terreniList || []).find((t) => t.id === terrenoId);
    const { superficieComeScarico } = await import('../../../shared/js/quantita-come-scarico.js');
    const lavoroPerSuperficie = extra.lavoroOriginale || (extra.lavoroId
      ? (state.lavoriList || []).find((l) => l && String(l.id) === String(extra.lavoroId))
      : null);
    const ettariCalc = superficieComeScarico(lavoroPerSuperficie, terreno);
    const ettari = ettariCalc != null ? ettariCalc : (terreno && terreno.superficie != null ? Number(terreno.superficie) : null);
    const attrezzo = (state.attrezziList || []).find((a) => a.id === attrezzoId) || null;
    const miscela = componiMiscelaDalForm(Number.isFinite(ettari) ? ettari : null, attrezzo);
    const anteprimaSubito = document.getElementById('lavoro-miscela-anteprima');
    if (anteprimaSubito) scriviAnteprimaMiscela(anteprimaSubito, miscela);
    if (!eTrattamento) {
        return { annullato: false, miscela, avvisi: [], conformita: null, confermatoIl: null };
    }
    if (eSemina) {
        return { annullato: false, miscela, avvisi: [], conformita: null, confermatoIl: null };
    }
    const lavoroId = extra.lavoroId || document.getElementById('lavoro-id')?.value || '';
    let precedenti = [];
    let specie = null;
    try {
        const { contestoRegistroTerreno, unisciPassaggiLavoriPianificati } = await import('../../../shared/js/registro-trattamenti-passaggi.js');
        const ctx = await contestoRegistroTerreno(terrenoId, { terreni: state.terreniList || [] });
        precedenti = unisciPassaggiLavoriPianificati(ctx && ctx.passaggi, extra.lavori || state.lavoriList || [], {
            terrenoId,
            lavoroIdEscluso: lavoroId,
            includiLavoriSenzaScheda: true
        });
        specie = ctx && ctx.specie;
    } catch (err) {
        console.warn('[GESTIONE-LAVORI] passaggi registro', err);
    }
    let prodotti = [];
    try {
        const { getAllProdotti } = await import('../../../modules/magazzino/services/prodotti-service.js');
        prodotti = await getAllProdotti({ soloAttivi: true }) || [];
    } catch (err) {
        console.warn('[GESTIONE-LAVORI] prodotti miscela', err);
    }
    const anagraficaDi = (riga) => (prodotti || []).find((prodotto) => prodotto && riga && prodotto.id === riga.prodottoId) || null;
    let conformita = { colore: 'grigio', motivi: [], perRiga: [], testiDaConfermare: [] };
    try {
        const { caricaPacchettoPerRighe, legamiScheda } = await import('../../../shared/js/registro-trattamenti-conformita.js');
        const pacchetto = await caricaPacchettoPerRighe(miscela.prodotti || [], anagraficaDi);
        conformita = valutaTrattamentoPianificato({
            miscela,
            data: dataInizio,
            terrenoId,
            specie,
            lavoroId,
            precedenti,
            legami: legamiScheda(pacchetto, anagraficaDi),
            oggi: new Date(),
            superficieHa: Number.isFinite(ettari) ? ettari : null
        });
    } catch (err) {
        console.warn('[GESTIONE-LAVORI] semaforo pianificazione', err);
    }
    const avvisiVecchi = avvisiMiscelaLavoro({
        miscela,
        terrenoId,
        data: dataInizio,
        precedenti,
        prodottiAnagrafica: prodotti,
        specie
    });
    const avvisi = avvisiSenzaConteggioDoppione(avvisiVecchi, conformita);
    const anteprima = document.getElementById('lavoro-miscela-anteprima');
    if (anteprima) scriviAnteprimaMiscela(anteprima, miscela);
    const avvisoEl = document.getElementById('lavoro-registro-avviso');
    if (avvisoEl) avvisoEl.textContent = avvisi.join(' ');
    const originale = extra.lavoroOriginale || null;
    const giaConfermata = pianificazioneGiaConfermata(originale, {
        miscela,
        data: dataInizio,
        terrenoId,
        stato: extra.stato
    });
    const messaggi = messaggiConfermaPianificazione(avvisi, conformita);
    let confermatoIl = null;
    if (!giaConfermata && messaggi.length) {
        const ok = chiediSalvaComunque(messaggi, extra.confirmFn);
        if (!ok) return { annullato: true, miscela: null, avvisi: messaggi, conformita, confermatoIl: null };
        if (conformita.testiDaConfermare && conformita.testiDaConfermare.length) {
            confermatoIl = new Date().toISOString();
        }
    } else if (giaConfermata && originale && originale.conformitaPianificazione) {
        confermatoIl = originale.conformitaPianificazione.confermatoIl || null;
    }
    const testi = (conformita.motivi || []).map((motivo) => motivo && motivo.testo).filter(Boolean);
    return {
        annullato: false,
        miscela,
        avvisi: [...new Set(avvisi.concat(testi))],
        conformita,
        confermatoIl
    };
}

// ============================================
// FUNZIONI SETUP HANDLERS
// ============================================

/**
 * Setup handler per tipo assegnazione (squadra/autonomo)
 * @param {boolean} hasManodoperaModule - Se il modulo Manodopera è attivo
 */
let salvaLavoroInCorso = false;

/** Sale a ogni apertura di Crea/Modifica. Le chiusure in coda non toccano un modale più nuovo. */
let lavoroModalSessione = 0;

export function salvaLavoroInCorsoAttivo() {
    return salvaLavoroInCorso;
}

function nuovaSessioneModaleLavoro() {
    lavoroModalSessione += 1;
    return lavoroModalSessione;
}

function rilasciaSalvataggioLavoro() {
    salvaLavoroInCorso = false;
    const btn = document.querySelector('#lavoro-form button[type="submit"]');
    if (btn) btn.disabled = false;
}

function azzeraToccoMacchineLavoro() {
    ['lavoro-trattore', 'lavoro-attrezzo', 'lavoro-operatore-macchina'].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        delete el.dataset.userTouched;
        delete el.dataset.gfvUserValue;
    });
}

/**
 * Apre la sessione del modale e sblocca Salva.
 * Va chiamato all'inizio di Crea e Modifica, prima dei caricamenti.
 */
function preparaAperturaModaleLavoro() {
    nuovaSessioneModaleLavoro();
    rilasciaSalvataggioLavoro();
    azzeraToccoMacchineLavoro();
    return lavoroModalSessione;
}

function fermaFlussoCreazioneLavoroTony() {
    try {
        if (window.TonyFormInjector && typeof window.TonyFormInjector.stopLavoroCreationFlow === 'function') {
            window.TonyFormInjector.stopLavoroCreationFlow();
        } else {
            window.__tonyLavoroCreationFlow = false;
        }
    } catch (err) {
        window.__tonyLavoroCreationFlow = false;
    }
}

const CAMPI_BOZZA_LAVORO = [
    'lavoro-nome', 'lavoro-terreno', 'lavoro-categoria-principale', 'lavoro-sottocategoria',
    'lavoro-tipo-lavoro', 'lavoro-caposquadra', 'lavoro-operaio', 'lavoro-operatore-macchina',
    'lavoro-trattore', 'lavoro-attrezzo', 'lavoro-data-inizio', 'lavoro-durata', 'lavoro-stato',
    'lavoro-note', 'lavoro-prodotti-usati'
];

function leggiBozzaLavoroNonSalvata() {
    const form = document.getElementById('lavoro-form');
    if (!form) return null;
    const idEl = document.getElementById('lavoro-id');
    if (idEl && String(idEl.value || '').trim()) return null;
    const fields = {};
    const labels = {};
    let any = false;
    CAMPI_BOZZA_LAVORO.forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        const value = String(el.value || '').trim();
        if (!value) return;
        fields[id] = value;
        if (el.tagName === 'SELECT' && el.selectedIndex >= 0) {
            labels[id] = String(el.options[el.selectedIndex].text || '').trim();
        }
        // Lo stato è sempre valorizzato all'apertura (assegnato / in corso): da solo non è una scheda compilata.
        if (id !== 'lavoro-stato') any = true;
    });
    const radio = form.querySelector('input[name="tipo-assegnazione"]:checked');
    if (radio && radio.value) fields['tipo-assegnazione'] = radio.value;
    if (!any) return null;
    return { fields, labels };
}

function applicaBozzaLavoroNonSalvata(bozza) {
    if (!bozza || !bozza.fields) return;
    Object.keys(bozza.fields).forEach((id) => {
        if (id === 'tipo-assegnazione') {
            const radio = document.querySelector(`input[name="tipo-assegnazione"][value="${bozza.fields[id]}"]`);
            if (radio) radio.checked = true;
            return;
        }
        const el = document.getElementById(id);
        if (!el) return;
        const value = bozza.fields[id];
        if (el.tagName === 'SELECT' && !Array.from(el.options).some((o) => o.value === value)) {
            const opt = document.createElement('option');
            opt.value = value;
            opt.textContent = (bozza.labels && bozza.labels[id]) || value;
            el.appendChild(opt);
        }
        el.value = value;
    });
    const sub = document.getElementById('lavoro-sottocategoria-group');
    const tipo = document.getElementById('tipo-lavoro-group');
    if (bozza.fields['lavoro-sottocategoria'] && sub) sub.style.display = '';
    if (bozza.fields['lavoro-tipo-lavoro'] && tipo) tipo.style.display = '';
}

function aggiornaPulsanteBozzaLavoro() {
    const btn = document.getElementById('crea-lavoro-button');
    if (!btn) return;
    if (!btn.dataset.etichettaCrea) btn.dataset.etichettaCrea = btn.textContent;
    btn.textContent = window.__tonyLavoroBozzaNonSalvata ? 'Riprendi scheda lavoro' : btn.dataset.etichettaCrea;
}

function chiudiModaleLavoroSeSessione(sessione, closeLavoroModalCallback) {
    if (sessione !== lavoroModalSessione) return;
    const modal = document.getElementById('lavoro-modal');
    if (!modal || !modal.classList.contains('active')) return;
    window.__tonyChiusuraLavoroSalvata = true;
    window.__tonyLavoroBozzaNonSalvata = null;
    aggiornaPulsanteBozzaLavoro();
    fermaFlussoCreazioneLavoroTony();
    if (typeof closeLavoroModalCallback === 'function') {
        try {
            closeLavoroModalCallback();
            return;
        } catch (closeErr) {
            console.error('[GESTIONE-LAVORI] chiusura modal dopo salvataggio:', closeErr);
        }
    }
    modal.classList.remove('active');
}

function marcaToccoMacchina(el) {
    if (!el) return;
    el.dataset.userTouched = '1';
    el.dataset.gfvUserValue = el.value || '';
}

/**
 * Valore di trattore/attrezzo/operatore da scrivere.
 * Se l'utente ha toccato il campo, vale la sua scelta (anche vuota): un reload che
 * azzera il select non ripristina l'id originale. Altrimenti, select vuoto = originale.
 * @param {string} selectId
 * @param {string|null|undefined} originaleId
 * @returns {string|null}
 */
function valoreMacchinaScelto(selectId, originaleId) {
    const select = document.getElementById(selectId);
    if (!select) return originaleId || null;
    if (select.dataset.userTouched === '1') {
        if (Object.prototype.hasOwnProperty.call(select.dataset, 'gfvUserValue')) {
            return select.dataset.gfvUserValue || null;
        }
        return select.value || null;
    }
    return select.value || originaleId || null;
}

function campoSalvatoConfronto(valore) {
    if (valore == null || valore === '') return null;
    return String(valore);
}

function giornoSalvatoConfronto(valore) {
    if (valore == null || valore === '') return null;
    if (typeof valore === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valore)) return valore;
    return dateLikeToLocalCalendarIso(valore) || null;
}

/** True se il payload non cambia i campi che l'utente vede rispetto al lavoro aperto. */
function lavoroSalvatoSenzaModifiche(originale, lavoroData, dataInizioIso) {
    if (!originale) return false;
    const campi = [
        'nome', 'terrenoId', 'tipoLavoro', 'durataPrevista', 'stato', 'note', 'prodottiUsatiTesto',
        'caposquadraId', 'operaioId', 'macchinaId', 'attrezzoId', 'operatoreMacchinaId',
        'pianificazioneId', 'volumeM3'
    ];
    for (const campo of campi) {
        if (campoSalvatoConfronto(originale[campo]) !== campoSalvatoConfronto(lavoroData[campo])) {
            return false;
        }
    }
    if (giornoSalvatoConfronto(originale.dataInizio) !== giornoSalvatoConfronto(dataInizioIso)) {
        return false;
    }
    const miscelaPrima = JSON.stringify(originale.miscelaPrevista || null);
    const miscelaDopo = JSON.stringify(lavoroData.miscelaPrevista || null);
    return miscelaPrima === miscelaDopo;
}

function ricaricaLavoriSenzaAttendere(loadLavoriCallback, sessioneSalvataggio) {
    if (typeof loadLavoriCallback !== 'function') return;
    void (async () => {
        try {
            await loadLavoriCallback();
        } catch (err) {
            console.warn('[GESTIONE-LAVORI] ricarica lavori', err);
        } finally {
            // La lista può arrivare dopo che l'utente ha riaperto un altro lavoro.
            chiudiModaleLavoroSeSessione(sessioneSalvataggio, null);
        }
    })();
}

/**
 * Listener una sola volta. Non si clona il select: in Chrome il clone perde il value.
 * @param {HTMLElement|null} el
 * @param {string} tipo
 * @param {Function} handler
 */
function ascoltaMacchinaUnaVolta(el, tipo, handler) {
    if (!el || el.dataset.gfvBound === '1') return;
    el.addEventListener(tipo, handler);
    el.dataset.gfvBound = '1';
}

function nascondiBlocchiImpiantoLavoro() {
    ['vigneto-form-group', 'frutteto-form-group', 'pianificazione-impianto-group'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    });
}

export function setupTipoAssegnazioneHandlers(hasManodoperaModule) {
    // Se Manodopera non è attivo, i campi restano nascosti e non obbligatori.
    if (!hasManodoperaModule) {
        const caposquadraSelect = document.getElementById('lavoro-caposquadra');
        const operaioSelect = document.getElementById('lavoro-operaio');
        if (caposquadraSelect) {
            caposquadraSelect.required = false;
            caposquadraSelect.removeAttribute('data-required-orig');
        }
        if (operaioSelect) {
            operaioSelect.required = false;
            operaioSelect.removeAttribute('data-required-orig');
        }
        syncRequiredConVisibilita(document.getElementById('lavoro-form'));
        return;
    }
    
    const tipoSquadra = document.getElementById('tipo-squadra');
    const tipoAutonomo = document.getElementById('tipo-autonomo');
    const caposquadraGroup = document.getElementById('caposquadra-group');
    const operaioGroup = document.getElementById('operaio-group');
    const caposquadraSelect = document.getElementById('lavoro-caposquadra');
    const operaioSelect = document.getElementById('lavoro-operaio');

    if (!tipoSquadra || !tipoAutonomo || !caposquadraGroup || !operaioGroup) {
        return;
    }

    // Usa event delegation sul form invece di listener diretti
    // Questo evita problemi quando i radio button vengono clonati o modificati
    const lavoroForm = document.getElementById('lavoro-form');
    if (!lavoroForm) {
        return;
    }
    
    function updateVisibility(fromUserChange = false) {
        // Riacquista i riferimenti ogni volta per essere sicuri
        const currentTipoSquadra = document.getElementById('tipo-squadra');
        const currentTipoAutonomo = document.getElementById('tipo-autonomo');
        const currentCaposquadraSelect = document.getElementById('lavoro-caposquadra');
        const currentOperaioSelect = document.getElementById('lavoro-operaio');
        
        if (!currentTipoSquadra || !currentTipoAutonomo) {
            syncRequiredConVisibilita(lavoroForm);
            return;
        }
        
        if (currentTipoSquadra.checked) {
            caposquadraGroup.style.display = 'block';
            operaioGroup.style.display = 'none';
            if (currentCaposquadraSelect) {
                currentCaposquadraSelect.required = true;
            }
            if (currentOperaioSelect) {
                currentOperaioSelect.required = false;
                // Solo se l'utente cambia tipo: in modifica non azzerare l'operaio già salvato
                if (fromUserChange) currentOperaioSelect.value = '';
            }
        } else if (currentTipoAutonomo.checked) {
            caposquadraGroup.style.display = 'none';
            operaioGroup.style.display = 'block';
            if (currentCaposquadraSelect) {
                currentCaposquadraSelect.required = false;
                if (fromUserChange) currentCaposquadraSelect.value = '';
            }
            if (currentOperaioSelect) {
                currentOperaioSelect.required = true;
            }
        }
        syncRequiredConVisibilita(lavoroForm);
    }

    // Usa event delegation sul form per intercettare i cambiamenti ai radio button
    // Questo funziona anche se i radio button vengono clonati o modificati
    if (lavoroForm.dataset.tipoAssegnazioneHandlersSetup !== 'true') {
        lavoroForm.addEventListener('change', function(e) {
            if (e.target && e.target.name === 'tipo-assegnazione') {
                updateVisibility(true);
            }
        });
        lavoroForm.dataset.tipoAssegnazioneHandlersSetup = 'true';
        installaMiscelaSulFormLavoro();
    }
    
    // Inizializza visibilità senza cancellare valori già impostati (modifica lavoro)
    updateVisibility(false);
}

/**
 * Setup handler per cambio categoria lavoro
 * @param {Function} populateSottocategorieLavoroCallback - Callback per popolare sottocategorie
 * @param {Function} loadTipiLavoroCallback - Callback per caricare tipi lavoro
 */
function restoreLavoroTipoSelection(currentTipoValue, currentTipoText) {
    const tipoSelect = document.getElementById('lavoro-tipo-lavoro');
    if (!tipoSelect) return;
    const trovato = valoreTipoLavoroDaOpzioni(tipoSelect.options, currentTipoValue, currentTipoText);
    if (trovato != null && trovato !== '') {
        tipoSelect.value = trovato;
        return;
    }
    // Se il tipo non c'è più: lascia il predefinito già scelto da populate, altrimenti il placeholder.
    // Mai forzare la prima voce della lista.
    if (!String(tipoSelect.value || '').trim()) {
        tipoSelect.value = '';
    }
}

function afterLavoroTipiReload(pending, restore) {
    if (pending && typeof pending.then === 'function') {
        pending.then(restore).catch((error) => {
            console.error('[GESTIONE-LAVORI] Ricarico tipi lavoro non riuscito:', error);
        });
        return;
    }
    restore();
}

export function setupCategoriaLavoroHandler(populateSottocategorieLavoroCallback, loadTipiLavoroCallback) {
    const form = document.getElementById('lavoro-form');
    const categoriaPrincipaleSelect = document.getElementById('lavoro-categoria-principale');
    const sottocategoriaSelect = document.getElementById('lavoro-sottocategoria');
    if (!form || !categoriaPrincipaleSelect || !sottocategoriaSelect) return;
    if (typeof populateSottocategorieLavoroCallback !== 'function' || typeof loadTipiLavoroCallback !== 'function') {
        return;
    }

    form.__lavoriCascadePopulate = populateSottocategorieLavoroCallback;
    form.__lavoriCascadeLoad = loadTipiLavoroCallback;
    if (form.dataset.lavoriCascadeBound === '1') return;
    form.dataset.lavoriCascadeBound = '1';

    form.addEventListener('change', function (event) {
        const target = event.target;
        if (!target || !target.id) return;
        const populate = form.__lavoriCascadePopulate;
        const load = form.__lavoriCascadeLoad;
        if (typeof populate !== 'function' || typeof load !== 'function') return;

        if (target.id === 'lavoro-categoria-principale') {
            const categoriaPrincipaleId = listedSelectValue(target);
            if (categoriaPrincipaleId) {
                const tipoSelect = document.getElementById('lavoro-tipo-lavoro');
                const currentTipoValue = tipoSelect ? tipoSelect.value : null;
                const currentTipoText = tipoSelect && tipoSelect.selectedIndex >= 0
                    ? tipoSelect.options[tipoSelect.selectedIndex]?.text
                    : null;
                const preserveSub = listedSelectValue(sottocategoriaSelect);
                populate(categoriaPrincipaleId, preserveSub || null);
                const filterId = listedSelectValue(document.getElementById('lavoro-sottocategoria')) || categoriaPrincipaleId;
                afterLavoroTipiReload(load(filterId), () => {
                    restoreLavoroTipoSelection(currentTipoValue, currentTipoText);
                });
            } else {
                const sottocategoriaGroup = document.getElementById('lavoro-sottocategoria-group');
                const tipoLavoroGroup = document.getElementById('tipo-lavoro-group');
                const tipoLavoroSelect = document.getElementById('lavoro-tipo-lavoro');
                if (sottocategoriaGroup) sottocategoriaGroup.style.display = 'none';
                if (tipoLavoroGroup) tipoLavoroGroup.style.display = 'none';
                if (tipoLavoroSelect) tipoLavoroSelect.value = '';
                syncRequiredConVisibilita(form);
            }
            return;
        }

        if (target.id === 'lavoro-sottocategoria') {
            const sottocategoriaId = listedSelectValue(target);
            const categoriaPrincipaleId = listedSelectValue(document.getElementById('lavoro-categoria-principale'));
            const tipoSelect = document.getElementById('lavoro-tipo-lavoro');
            const currentTipoValue = tipoSelect ? tipoSelect.value : null;
            const currentTipoText = tipoSelect && tipoSelect.selectedIndex >= 0
                ? tipoSelect.options[tipoSelect.selectedIndex]?.text
                : null;
            const categoriaId = sottocategoriaId || categoriaPrincipaleId;
            if (!categoriaId) return;
            afterLavoroTipiReload(load(categoriaId), () => {
                restoreLavoroTipoSelection(currentTipoValue, currentTipoText);
            });
            return;
        }

        if (target.id !== 'lavoro-terreno') return;
        const categoriaPrincipaleId = listedSelectValue(document.getElementById('lavoro-categoria-principale'));
        const sottocategoriaId = listedSelectValue(document.getElementById('lavoro-sottocategoria'));
        const categoriaId = sottocategoriaId || categoriaPrincipaleId;
        if (!categoriaId) return;
        const tipoSelect = document.getElementById('lavoro-tipo-lavoro');
        const currentTipoValue = tipoSelect ? tipoSelect.value : null;
        const currentTipoText = tipoSelect && tipoSelect.selectedIndex >= 0
            ? tipoSelect.options[tipoSelect.selectedIndex]?.text
            : null;
        afterLavoroTipiReload(load(categoriaId), () => {
            restoreLavoroTipoSelection(currentTipoValue, currentTipoText);
        });
    });
}

/**
 * Setup handler per macchine (trattore, attrezzo, operatore)
 * @param {Function} populateAttrezziDropdownCallback - Callback per popolare dropdown attrezzi
 * @param {Function} populateOperatoreMacchinaDropdownCallback - Callback per popolare dropdown operatore macchina
 * @param {Function} [getMezzoInUsoCtx] - () => { macchineList, ctx } per avviso B6
 */
export function setupMacchineHandlers(
    populateAttrezziDropdownCallback,
    populateOperatoreMacchinaDropdownCallback,
    getMezzoInUsoCtx = null
) {
    const trattoreSelect = document.getElementById('lavoro-trattore');
    const attrezzoSelect = document.getElementById('lavoro-attrezzo');
    const operaioSelect = document.getElementById('lavoro-operaio');
    const tipoAssegnazioneRadios = document.querySelectorAll('input[name="tipo-assegnazione"]');
    const attrezzoGroup = document.getElementById('attrezzo-group');
    const operatoreMacchinaGroup = document.getElementById('operatore-macchina-group');

    function refreshAvvisiMezzo() {
        if (typeof getMezzoInUsoCtx !== 'function') return;
        const pack = getMezzoInUsoCtx() || {};
        const list = pack.macchineList || [];
        const ctx = pack.ctx || {};
        const trattoreId = document.getElementById('lavoro-trattore')?.value || null;
        const attrezzoId = document.getElementById('lavoro-attrezzo')?.value || null;
        refreshAvvisoMezzoInUsoLavoro('trattore', trattoreId, list, ctx);
        refreshAvvisoMezzoInUsoLavoro('attrezzo', attrezzoId, list, ctx);
    }
    
    if (trattoreSelect) {
        trattoreSelect.__gfvPopulateAttrezzi = populateAttrezziDropdownCallback;
        trattoreSelect.__gfvPopulateOperatore = populateOperatoreMacchinaDropdownCallback;
        ascoltaMacchinaUnaVolta(trattoreSelect, 'change', function() {
            marcaToccoMacchina(this);
            const trattoreId = this.value;
            const attrezzoSelectEl = document.getElementById('lavoro-attrezzo');
            const preserveAttrezzoId = attrezzoSelectEl?.dataset.userTouched === '1'
                ? (attrezzoSelectEl.dataset.gfvUserValue || null)
                : (attrezzoSelectEl?.value || null);
            const popolaAttrezzi = this.__gfvPopulateAttrezzi;
            const popolaOperatore = this.__gfvPopulateOperatore;

            if (popolaAttrezzi && trattoreId) {
                popolaAttrezzi(trattoreId, preserveAttrezzoId);
            }

            if (attrezzoGroup) {
                if (trattoreId) {
                    attrezzoGroup.style.display = 'block';
                } else {
                    attrezzoGroup.style.display = 'none';
                    if (attrezzoSelect && attrezzoSelect.dataset.userTouched !== '1') attrezzoSelect.value = '';
                }
            }

            if (operatoreMacchinaGroup) {
                if (trattoreId || (attrezzoSelect && attrezzoSelect.value)) {
                    operatoreMacchinaGroup.style.display = 'block';
                } else {
                    operatoreMacchinaGroup.style.display = 'none';
                }
            }

            if (popolaOperatore) popolaOperatore();
            refreshAvvisiMezzo();
        });

        if (trattoreSelect.value) {
            setTimeout(() => {
                const attrezzoEl = document.getElementById('lavoro-attrezzo');
                if (attrezzoEl?.dataset.userTouched === '1') return;
                const preserveAttrezzoId = attrezzoEl?.value || null;
                const popolaAttrezzi = trattoreSelect.__gfvPopulateAttrezzi;
                if (popolaAttrezzi) popolaAttrezzi(trattoreSelect.value, preserveAttrezzoId);
                if (preserveAttrezzoId && attrezzoEl) attrezzoEl.value = preserveAttrezzoId;
                if (operatoreMacchinaGroup && (trattoreSelect.value || preserveAttrezzoId)) {
                    operatoreMacchinaGroup.style.display = 'block';
                }
                if (trattoreSelect.__gfvPopulateOperatore) trattoreSelect.__gfvPopulateOperatore();
            }, 100);
        }
    }

    if (attrezzoSelect) {
        attrezzoSelect.__gfvPopulateOperatore = populateOperatoreMacchinaDropdownCallback;
        ascoltaMacchinaUnaVolta(attrezzoSelect, 'change', function() {
            marcaToccoMacchina(this);
            if (operatoreMacchinaGroup) {
                const trattoreId = document.getElementById('lavoro-trattore')?.value;
                operatoreMacchinaGroup.style.display = (trattoreId || this.value) ? 'block' : 'none';
            }
            if (this.__gfvPopulateOperatore) this.__gfvPopulateOperatore();
            refreshAvvisiMezzo();
        });
    }

    if (operaioSelect) {
        operaioSelect.__gfvPopulateOperatore = populateOperatoreMacchinaDropdownCallback;
        ascoltaMacchinaUnaVolta(operaioSelect, 'change', function() {
            if (this.__gfvPopulateOperatore) this.__gfvPopulateOperatore();
        });
    }

    tipoAssegnazioneRadios.forEach((radio) => {
        radio.__gfvPopulateOperatore = populateOperatoreMacchinaDropdownCallback;
        ascoltaMacchinaUnaVolta(radio, 'change', function() {
            setTimeout(() => {
                if (this.__gfvPopulateOperatore) this.__gfvPopulateOperatore();
            }, 100);
        });
    });
}

// ============================================
// FUNZIONI FILTRI
// ============================================

/**
 * Applica filtri alla lista lavori
 * @param {Array} lavoriList - Array lavori completo
 * @param {Array} filteredLavoriList - Array lavori filtrati (modificato in place)
 * @param {boolean} hasManodoperaModule - Se il modulo Manodopera è attivo
 * @param {Function} renderLavoriCallback - Callback per renderizzare lavori
 * @param {Array} [tipiLavoroList] - Array tipi lavoro per risolvere tipoLavoroId (opzionale)
 */
export function applyFilters(lavoriList, filteredLavoriList, hasManodoperaModule, renderLavoriCallback, tipiLavoroList) {
    const statoFilter = document.getElementById('filter-stato')?.value || '';
    const caposquadraFilterEl = document.getElementById('filter-caposquadra');
    const caposquadraFilter = caposquadraFilterEl ? caposquadraFilterEl.value : '';
    const terrenoFilter = document.getElementById('filter-terreno')?.value || '';
    const tipoFilter = document.getElementById('filter-tipo')?.value || '';
    const tipoLavoroFilter = document.getElementById('filter-tipo-lavoro')?.value || '';
    const operaioFilter = document.getElementById('filter-operaio')?.value || '';

    filteredLavoriList.length = 0; // Pulisci array
    const tipoLavoroFilterNorm = tipoLavoroFilter ? tipoLavoroFilter.toString().trim().toLowerCase() : '';
    lavoriList.forEach(lavoro => {
        if (statoFilter) {
            const causa = String(lavoro.sospensioneCausa || '').trim().toLowerCase();
            const isMaltempo = causa.startsWith('maltempo');
            if (statoFilter === 'rinviato') {
                if (lavoro.stato !== 'sospeso' || !isMaltempo) return;
            } else if (statoFilter === 'sospeso') {
                if (lavoro.stato !== 'sospeso' || isMaltempo) return;
            } else if (lavoro.stato !== statoFilter) {
                return;
            }
        }
        // Filtro caposquadra solo se Manodopera attivo e filtro selezionato
        if (hasManodoperaModule && caposquadraFilter && lavoro.caposquadraId !== caposquadraFilter) return;
        if (terrenoFilter && lavoro.terrenoId !== terrenoFilter) return;
        if (tipoFilter === 'conto_terzi' && !lavoro.clienteId) return;
        if (tipoFilter === 'interno' && lavoro.clienteId) return;
        // Filtro tipo lavoro: match su tipoLavoro (nome), tipoLavoroNome, categoriaLavoroNome, o tipoLavoroId risolto
        if (tipoLavoroFilterNorm) {
            let lavTipo = (lavoro.tipoLavoro || lavoro.tipoLavoroNome || lavoro.categoriaLavoroNome || '').toString().trim();
            if (!lavTipo && lavoro.tipoLavoroId && tipiLavoroList && tipiLavoroList.length > 0) {
                const tipoObj = tipiLavoroList.find(t => t.id === lavoro.tipoLavoroId);
                if (tipoObj) lavTipo = (tipoObj.nome || '').toString().trim();
            }
            const lavTipoNorm = lavTipo.toLowerCase();
            const match = lavTipoNorm === tipoLavoroFilterNorm ||
                (lavTipoNorm.startsWith(tipoLavoroFilterNorm) && (lavTipoNorm.length === tipoLavoroFilterNorm.length || lavTipoNorm.charAt(tipoLavoroFilterNorm.length) === ' ')) ||
                (tipoLavoroFilterNorm.startsWith(lavTipoNorm) && (lavTipoNorm.length === tipoLavoroFilterNorm.length || tipoLavoroFilterNorm.charAt(lavTipoNorm.length) === ' '));
            if (!match) return;
        }
        // Filtro operaio solo se Manodopera attivo
        if (hasManodoperaModule && operaioFilter && lavoro.operaioId !== operaioFilter) return;
        filteredLavoriList.push(lavoro);
    });

    // Il filtro stato progresso viene applicato in renderLavori dopo il calcolo
    if (renderLavoriCallback) renderLavoriCallback();
}

/**
 * Pulisci filtri e mostra tutti i lavori
 * @param {Array} lavoriList - Array lavori completo
 * @param {Array} filteredLavoriList - Array lavori filtrati (modificato in place)
 * @param {boolean} hasManodoperaModule - Se il modulo Manodopera è attivo
 * @param {Function} applyFiltersCallback - Callback per applicare filtri
 */
export function clearFilters(lavoriList, filteredLavoriList, hasManodoperaModule, applyFiltersCallback) {
    const filterStato = document.getElementById('filter-stato');
    const filterProgresso = document.getElementById('filter-progresso');
    const filterCaposquadra = document.getElementById('filter-caposquadra');
    const filterTerreno = document.getElementById('filter-terreno');
    const filterTipo = document.getElementById('filter-tipo');
    const filterTipoLavoro = document.getElementById('filter-tipo-lavoro');
    const filterOperaio = document.getElementById('filter-operaio');
    
    if (filterStato) filterStato.value = '';
    if (filterProgresso) filterProgresso.value = '';
    if (filterCaposquadra) filterCaposquadra.value = '';
    if (filterTerreno) filterTerreno.value = '';
    if (filterTipo) filterTipo.value = '';
    if (filterTipoLavoro) filterTipoLavoro.value = '';
    if (filterOperaio) filterOperaio.value = '';
    
    if (applyFiltersCallback) applyFiltersCallback();
}

// ============================================
// FUNZIONI MODAL LAVORO
// ============================================

/** Imposta la select Stato. `attivo` diventa In corso. Uno stato sconosciuto resta visibile e blocca il salvataggio.
 * `in_standby` compare solo se il lavoro è già in quello stato. */
export function applicaStatoModificaInSelect(select, stato) {
    if (!select) return;
    const vecchia = select.querySelector('option[data-stato-non-valido="1"]');
    if (vecchia) vecchia.remove();
    const optStandby = select.querySelector('option[value="in_standby"]');
    const statoNorm = String(stato || '').trim().toLowerCase();
    const mostraStandby = statoNorm === 'in_standby';
    if (optStandby) {
        optStandby.hidden = !mostraStandby;
        optStandby.disabled = !mostraStandby;
    }
    const mapped = statoPerSelectModifica(stato);
    if (mapped.nonValido) {
        const opt = document.createElement('option');
        opt.value = '__non_valido__';
        opt.dataset.statoNonValido = '1';
        opt.textContent = mapped.etichettaExtra;
        select.appendChild(opt);
        select.value = '__non_valido__';
        return;
    }
    select.value = mapped.valore || 'assegnato';
}

/** Mostra motivo/nota solo quando lo stato del form è Sospeso. */
export function syncLavoroSospensioneFields() {
    const stato = document.getElementById('lavoro-stato')?.value;
    const group = document.getElementById('lavoro-sospensione-group');
    if (!group) return;
    group.style.display = stato === 'sospeso' ? 'block' : 'none';
}

/** Svuota motivo e nota (creazione, o lavoro non sospeso). */
export function clearSospensioneForm() {
    const motivo = document.getElementById('lavoro-sospensione-motivo');
    const note = document.getElementById('lavoro-sospensione-note');
    if (motivo) motivo.value = '';
    if (note) note.value = '';
    syncLavoroSospensioneFields();
}

/**
 * Prefill dal valore già salvato in sospensioneCausa.
 * @param {string} causa
 */
export function applySospensioneCausaToForm(causa) {
    const parsed = parseSospensioneCausa(causa);
    const motivo = document.getElementById('lavoro-sospensione-motivo');
    const note = document.getElementById('lavoro-sospensione-note');
    if (motivo) motivo.value = parsed.motivo || '';
    if (note) note.value = parsed.note || '';
    syncLavoroSospensioneFields();
}

/**
 * Apre modal per creare nuovo lavoro
 * @param {Object} state - State object con { currentLavoroId }
 * @param {Function} updateState - Funzione per aggiornare lo state
 * @param {boolean} hasManodoperaModule - Se il modulo Manodopera è attivo
 * @param {boolean} hasParcoMacchineModule - Se il modulo Parco Macchine è attivo
 * @param {Function} loadCategorieLavoriCallback - Callback per caricare categorie
 * @param {Function} loadTipiLavoroCallback - Callback per caricare tipi lavoro
 * @param {Function} populateTerrenoDropdownCallback - Callback per popolare dropdown terreni
 * @param {Function} populateCategoriaLavoroDropdownCallback - Callback per popolare dropdown categorie
 * @param {Function} populateCaposquadraDropdownCallback - Callback per popolare dropdown caposquadra
 * @param {Function} populateOperaiDropdownCallback - Callback per popolare dropdown operai
 * @param {Function} populateTrattoriDropdownCallback - Callback per popolare dropdown trattori
 * @param {Function} setupTipoAssegnazioneHandlersCallback - Callback per setup tipo assegnazione
 */
export async function openCreaModal(
    state,
    updateState,
    hasManodoperaModule,
    hasParcoMacchineModule,
    loadCategorieLavoriCallback,
    loadTipiLavoroCallback,
    populateTerrenoDropdownCallback,
    populateCategoriaLavoroDropdownCallback,
    populateCaposquadraDropdownCallback,
    populateOperaiDropdownCallback,
    populateTrattoriDropdownCallback,
    setupTipoAssegnazioneHandlersCallback,
    populateAttrezziDropdownCallback,
    populateOperatoreMacchinaDropdownCallback,
    setupMacchineHandlersCallback
) {
    const sessioneApertura = preparaAperturaModaleLavoro();
    resetLavoroFormContoTerziLock();
    updateState({ currentLavoroId: null });
    const modalTitle = document.getElementById('modal-title');
    const lavoroForm = document.getElementById('lavoro-form');
    const lavoroIdInput = document.getElementById('lavoro-id');
    const lavoroStatoSelect = document.getElementById('lavoro-stato');
    
    const nuovaCreazione = window.__tonyNuovaCreazioneLavoro === true;
    window.__tonyNuovaCreazioneLavoro = false;
    if (nuovaCreazione) {
        window.__tonyLavoroBozzaNonSalvata = null;
        aggiornaPulsanteBozzaLavoro();
    }
    const bozza = nuovaCreazione ? null : window.__tonyLavoroBozzaNonSalvata;
    if (modalTitle) modalTitle.textContent = bozza ? 'Scheda lavoro' : 'Crea Nuovo Lavoro';
    if (lavoroForm && !bozza) {
        lavoroForm.reset();
        // form.reset() non riaccende i campi spenti da un lavoro in sola lettura.
        applicaSolaLetturaAlForm(lavoroForm, { solaLettura: false });
        // form.reset() non toglie le righe extra della miscela né l'anteprima.
        scriviOAzzeraMiscelaApertura(null);
    } else if (lavoroForm) {
        applicaSolaLetturaAlForm(lavoroForm, { solaLettura: false });
    }
    nascondiBlocchiImpiantoLavoro();
    if (lavoroIdInput) lavoroIdInput.value = '';
    if (lavoroStatoSelect) {
        applicaStatoModificaInSelect(lavoroStatoSelect, hasManodoperaModule ? 'assegnato' : 'in_corso');
    }
    
    // Assicura che categorie e tipi lavoro siano caricati
    if (loadCategorieLavoriCallback) await loadCategorieLavoriCallback();
    if (loadTipiLavoroCallback) await loadTipiLavoroCallback();
    
    const terrenoBozza = bozza && bozza.fields ? bozza.fields['lavoro-terreno'] : null;
    const categoriaBozza = bozza && bozza.fields ? bozza.fields['lavoro-categoria-principale'] : null;
    if (populateTerrenoDropdownCallback) populateTerrenoDropdownCallback(terrenoBozza || undefined);
    if (populateCategoriaLavoroDropdownCallback) populateCategoriaLavoroDropdownCallback(categoriaBozza || undefined);
    
    const sottocategoriaGroup = document.getElementById('lavoro-sottocategoria-group');
    const tipoLavoroGroup = document.getElementById('tipo-lavoro-group');
    const tipoLavoroSelect = document.getElementById('lavoro-tipo-lavoro');
    if (!bozza) {
        if (sottocategoriaGroup) sottocategoriaGroup.style.display = 'none';
        if (tipoLavoroGroup) tipoLavoroGroup.style.display = 'none';
        if (tipoLavoroSelect) tipoLavoroSelect.value = '';
    }
    
    // Popola dropdown Manodopera solo se modulo attivo
    if (hasManodoperaModule) {
        if (populateCaposquadraDropdownCallback) {
            populateCaposquadraDropdownCallback(bozza && bozza.fields ? bozza.fields['lavoro-caposquadra'] : undefined);
        }
        if (populateOperaiDropdownCallback) {
            populateOperaiDropdownCallback(bozza && bozza.fields ? bozza.fields['lavoro-operaio'] : undefined);
        }
        // Imposta tipo assegnazione default a "squadra"
        const tipoSquadra = document.getElementById('tipo-squadra');
        const tipoAutonomo = document.getElementById('tipo-autonomo');
        if (tipoSquadra) tipoSquadra.checked = true;
        if (tipoAutonomo) tipoAutonomo.checked = false;
    }
    
    // Reset e popola campi macchine se modulo Parco Macchine attivo
    if (hasParcoMacchineModule) {
        if (populateTrattoriDropdownCallback) {
            populateTrattoriDropdownCallback();
        }
        const lavoroTrattore = document.getElementById('lavoro-trattore');
        const lavoroAttrezzo = document.getElementById('lavoro-attrezzo');
        const lavoroOperatoreMacchina = document.getElementById('lavoro-operatore-macchina');
        const attrezzoGroup = document.getElementById('attrezzo-group');
        const operatoreMacchinaGroup = document.getElementById('operatore-macchina-group');
        if (lavoroTrattore) lavoroTrattore.value = '';
        if (lavoroAttrezzo) lavoroAttrezzo.value = '';
        if (lavoroOperatoreMacchina) lavoroOperatoreMacchina.value = '';
        if (attrezzoGroup) attrezzoGroup.style.display = 'none';
        if (operatoreMacchinaGroup) operatoreMacchinaGroup.style.display = 'none';
        
        // Setup handler per macchine (deve essere chiamato dopo aver popolato i dropdown)
        if (setupMacchineHandlersCallback) {
            setupMacchineHandlersCallback(
                populateAttrezziDropdownCallback,
                populateOperatoreMacchinaDropdownCallback
            );
        }
        
        // NOTA: Non popoliamo gli attrezzi qui perché il trattore è stato appena resettato a ''
        // Gli attrezzi verranno popolati quando l'utente seleziona un trattore
    }
    
    // Aggiorna visibilità dropdown (solo se Manodopera attivo)
    if (hasManodoperaModule && setupTipoAssegnazioneHandlersCallback) {
        setupTipoAssegnazioneHandlersCallback();
    }
    
    clearSospensioneForm();
    azzeraAvvisiAperturaLavoro();

    // Prima si mostra il modale, poi si sincronizzano i required.
    // campoLavoroVisibile risale gli antenati: con .modal { display:none } un sync
    // fatto a modale chiuso disabilita anche i campi che l'utente deve compilare.
    if (bozza) applicaBozzaLavoroNonSalvata(bozza);
    const lavoroModal = document.getElementById('lavoro-modal');
    if (lavoroModal) lavoroModal.classList.add('active');
    if (sessioneApertura === lavoroModalSessione) {
        syncRequiredConVisibilita(lavoroForm);
    }
    avviaCalcoliAperturaLavoro(null, sessioneApertura, []);
    aggiornaAvvisoAssenzaFormLavoro();
}

/**
 * Chiude modal lavoro
 * @param {Object} state - State object con { currentLavoroId }
 * @param {Function} updateState - Funzione per aggiornare lo state
 */
export function closeLavoroModal(state, updateState) {
    const lavoroModal = document.getElementById('lavoro-modal');
    if (window.__tonyChiusuraLavoroSalvata) {
        window.__tonyChiusuraLavoroSalvata = false;
        window.__tonyLavoroBozzaNonSalvata = null;
    } else {
        const idEl = document.getElementById('lavoro-id');
        const schedaGiaIdentificata = idEl && String(idEl.value || '').trim();
        if (!schedaGiaIdentificata) {
            window.__tonyLavoroBozzaNonSalvata = leggiBozzaLavoroNonSalvata();
        }
    }
    aggiornaPulsanteBozzaLavoro();
    if (lavoroModal) lavoroModal.classList.remove('active');
    fermaFlussoCreazioneLavoroTony();
    azzeraAvvisiAperturaLavoro();
    applicaSolaLetturaAlForm(document.getElementById('lavoro-form'), { solaLettura: false });
    try {
        resetLavoroFormContoTerziLock();
    } catch (err) {
        console.warn('[GESTIONE-LAVORI] reset lock alla chiusura modal:', err);
    }
    if (typeof updateState === 'function') {
        try {
            updateState({ currentLavoroId: null });
        } catch (err) {
            console.warn('[GESTIONE-LAVORI] updateState alla chiusura modal:', err);
        }
    }
}

/** Annulla esplicito: scarta la bozza e chiude. Non registra il lavoro. */
export function annullaBozzaLavoro(state, updateState) {
    window.__tonyChiusuraLavoroSalvata = true;
    window.__tonyLavoroBozzaNonSalvata = null;
    const form = document.getElementById('lavoro-form');
    if (form) form.reset();
    scriviOAzzeraMiscelaApertura(null);
    closeLavoroModal(state, updateState);
}

/**
 * Cambia tab nel modal dettaglio
 * @param {string} tabName - Nome tab da attivare
 * @param {Object} state - State object con { currentLavoroId }
 * @param {Function} loadDettaglioOverviewCallback - Callback per caricare overview
 * @param {Function} loadDettaglioMapCallback - Callback per caricare mappa
 * @param {Function} loadDettaglioOreCallback - Callback per caricare ore (opzionale)
 */
export async function switchTab(
    tabName,
    state,
    loadDettaglioOverviewCallback,
    loadDettaglioMapCallback,
    loadDettaglioOreCallback
) {
    // Aggiorna tab attivi
    document.querySelectorAll('.modal-tab').forEach(tab => tab.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
        // Assicurati che i tab non attivi siano nascosti
        if (!content.classList.contains('active')) {
            content.style.display = 'none';
        }
    });
    
    const tabButton = document.querySelector(`[onclick*="switchTab('${tabName}')"]`);
    const tabContent = document.getElementById(`tab-${tabName}`);
    if (tabButton) tabButton.classList.add('active');
    if (tabContent) {
        tabContent.classList.add('active');
        tabContent.style.display = 'block';
    }
    
    // Carica contenuto del tab se necessario
    if (tabName === 'map' && state.currentLavoroId && loadDettaglioMapCallback) {
        await loadDettaglioMapCallback(state.currentLavoroId);
    } else if (tabName === 'ore' && state.currentLavoroId && loadDettaglioOreCallback) {
        await loadDettaglioOreCallback(state.currentLavoroId);
    } else if (tabName === 'overview' && state.currentLavoroId && loadDettaglioOverviewCallback) {
        // Pulisci completamente il container della Panoramica prima di ricaricare
        const overviewContainer = document.getElementById('dettaglio-overview-content');
        if (overviewContainer) {
            overviewContainer.innerHTML = '';
        }
        await loadDettaglioOverviewCallback(state.currentLavoroId);
    }
}

/**
 * Apri modal dettaglio lavoro
 * @param {string} lavoroId - ID lavoro
 * @param {Object} state - State object con { currentLavoroId }
 * @param {Function} updateState - Funzione per aggiornare lo state
 * @param {Array} lavoriList - Array lavori
 * @param {Function} loadDettaglioOverviewCallback - Callback per caricare overview
 * @param {Function} switchTabCallback - Callback per cambiare tab
 */
export async function openDettaglioModal(
    lavoroId,
    state,
    updateState,
    lavoriList,
    loadDettaglioOverviewCallback,
    switchTabCallback
) {
    const lavoro = lavoriList.find(l => l.id === lavoroId);
    if (!lavoro) {
        showAlert('Lavoro non trovato', 'error');
        return;
    }

    updateState({ currentLavoroId: lavoroId });
    const dettaglioTitle = document.getElementById('dettaglio-title');
    const dettaglioModal = document.getElementById('dettaglio-modal');
    
    if (dettaglioTitle) dettaglioTitle.textContent = `Dettaglio: ${lavoro.nome}`;
    if (dettaglioModal) dettaglioModal.classList.add('active');
    
    // Reset tabs - switchTabCallback già chiama loadDettaglioOverviewCallback
    if (switchTabCallback) await switchTabCallback('overview');
}

/**
 * Chiudi modal dettaglio
 * @param {Object} state - State object con { dettaglioMap, dettaglioMapMarkers, dettaglioMapPolygons, currentLavoroId }
 * @param {Function} updateState - Funzione per aggiornare lo state
 */
export function closeDettaglioModal(state, updateState) {
    const dettaglioModal = document.getElementById('dettaglio-modal');
    if (dettaglioModal) dettaglioModal.classList.remove('active');
    
    // Pulisci mappa
    if (state.dettaglioMapMarkers) {
        state.dettaglioMapMarkers.forEach(m => m.setMap(null));
    }
    if (state.dettaglioMapPolygons) {
        state.dettaglioMapPolygons.forEach(p => p.setMap(null));
    }
    
    updateState({ 
        currentLavoroId: null,
        dettaglioMapMarkers: [],
        dettaglioMapPolygons: []
    });
}

/**
 * Apri modal modifica lavoro
 * @param {string} lavoroId - ID lavoro da modificare
 * @param {Object} state - State object con { currentLavoroId }
 * @param {Function} updateState - Funzione per aggiornare lo state
 * @param {Array} lavoriList - Array lavori
 * @param {Array} tipiLavoroList - Array tipi lavoro
 * @param {boolean} hasManodoperaModule - Se il modulo Manodopera è attivo
 * @param {boolean} hasParcoMacchineModule - Se il modulo Parco Macchine è attivo
 * @param {Function} populateTerrenoDropdownCallback - Callback per popolare dropdown terreni
 * @param {Function} populateCategoriaLavoroDropdownCallback - Callback per popolare dropdown categorie
 * @param {Function} populateTipoLavoroDropdownCallback - Callback per popolare dropdown tipi lavoro
 * @param {Function} populateCaposquadraDropdownCallback - Callback per popolare dropdown caposquadra
 * @param {Function} populateOperaiDropdownCallback - Callback per popolare dropdown operai
 * @param {Function} populateTrattoriDropdownCallback - Callback per popolare dropdown trattori
 * @param {Function} populateAttrezziDropdownCallback - Callback per popolare dropdown attrezzi
 * @param {Function} populateOperatoreMacchinaDropdownCallback - Callback per popolare dropdown operatore macchina
 * @param {Function} loadTipiLavoroCallback - Callback per caricare tipi lavoro
 * @param {Function} setupTipoAssegnazioneHandlersCallback - Callback per setup tipo assegnazione
 * @param {Function} [applyMacchineFromLavoroCallback] - Callback per applicare macchine al form
 * @param {Function} [applyAssegnazioneFromLavoroCallback] - Callback per applicare operaio/caposquadra al form
 */
export async function openModificaModal(
    lavoroId,
    state,
    updateState,
    lavoriList,
    tipiLavoroList,
    hasManodoperaModule,
    hasParcoMacchineModule,
    populateTerrenoDropdownCallback,
    populateCategoriaLavoroDropdownCallback,
    populateTipoLavoroDropdownCallback,
    populateCaposquadraDropdownCallback,
    populateOperaiDropdownCallback,
    populateTrattoriDropdownCallback,
    populateAttrezziDropdownCallback,
    populateOperatoreMacchinaDropdownCallback,
    loadTipiLavoroCallback,
    setupTipoAssegnazioneHandlersCallback,
    setupMacchineHandlersCallback,
    applyMacchineFromLavoroCallback,
    applyAssegnazioneFromLavoroCallback
) {
    const sessioneApertura = preparaAperturaModaleLavoro();
    updateState({ currentLavoroId: lavoroId });
    const lavoro = lavoriList.find(l => l.id === lavoroId);
    
    if (!lavoro) {
        showAlert('Lavoro non trovato', 'error');
        return;
    }

    const modalTitle = document.getElementById('modal-title');
    const lavoroIdInput = document.getElementById('lavoro-id');
    const lavoroNomeInput = document.getElementById('lavoro-nome');
    const lavoroNoteInput = document.getElementById('lavoro-note');
    const lavoroStatoSelect = document.getElementById('lavoro-stato');
    const lavoroDurataInput = document.getElementById('lavoro-durata');
    const lavoroDataInizioInput = document.getElementById('lavoro-data-inizio');
    
    if (modalTitle) modalTitle.textContent = 'Modifica Lavoro';
    if (lavoroIdInput) lavoroIdInput.value = lavoroId;
    if (lavoroNomeInput) lavoroNomeInput.value = lavoro.nome || '';
    if (lavoroNoteInput) lavoroNoteInput.value = lavoro.note || '';
    const prodottiUsatiInput = document.getElementById('lavoro-prodotti-usati');
    if (prodottiUsatiInput) prodottiUsatiInput.value = lavoro.prodottiUsatiTesto || '';
    scriviVolumeIrrigazioneNelForm('lavoro-volume-irrigazione', lavoro);
    applicaStatoModificaInSelect(lavoroStatoSelect, lavoro.stato);
    if ((lavoro.stato || '') === 'sospeso') {
        applySospensioneCausaToForm(lavoro.sospensioneCausa);
    } else {
        clearSospensioneForm();
    }
    if (lavoroDurataInput) lavoroDurataInput.value = lavoro.durataPrevista || '';
    
    // Giorno di calendario locale (Europe/Rome). toISOString() è UTC e,
    // con un Timestamp a mezzanotte locale, sposta il campo di un giorno indietro.
    if (lavoro.dataInizio && lavoroDataInizioInput) {
        const isoLocale = dateLikeToLocalCalendarIso(lavoro.dataInizio);
        if (isoLocale) lavoroDataInizioInput.value = isoLocale;
    }
    
    // Assegnazione manodopera (autonomo / squadra)
    if (hasManodoperaModule && applyAssegnazioneFromLavoroCallback) {
        applyAssegnazioneFromLavoroCallback(lavoro);
    }
    
    if (populateTerrenoDropdownCallback) await populateTerrenoDropdownCallback(lavoro.terrenoId, lavoro.clienteId || null);

    nascondiBlocchiImpiantoLavoro();

    // Popola categoria e tipo lavoro dopo che le opzioni sono in memoria.
    // Il match sul nome è tollerante: un tipo trovato non deve lasciare la categoria vuota.
    const nomeTipoCercato = (lavoro.tipoLavoro || '').trim().toLowerCase();
    const tipoLavoroObj = nomeTipoCercato
        ? (tipiLavoroList || []).find((t) => (t.nome || '').trim().toLowerCase() === nomeTipoCercato)
        : null;
    const categoriaIdModifica = tipoLavoroObj && tipoLavoroObj.categoriaId
        ? tipoLavoroObj.categoriaId
        : null;

    if (categoriaIdModifica) {
        if (populateCategoriaLavoroDropdownCallback) populateCategoriaLavoroDropdownCallback(categoriaIdModifica);
        if (loadTipiLavoroCallback) {
            await loadTipiLavoroCallback(categoriaIdModifica);
        }
        if (populateTipoLavoroDropdownCallback) {
            populateTipoLavoroDropdownCallback(categoriaIdModifica, lavoro.tipoLavoro);
        }
        if (populateCategoriaLavoroDropdownCallback) populateCategoriaLavoroDropdownCallback(categoriaIdModifica);
    } else if (lavoro.tipoLavoro) {
        if (populateCategoriaLavoroDropdownCallback) populateCategoriaLavoroDropdownCallback();
        const categoriaCorrente = document.getElementById('lavoro-categoria-principale')?.value || null;
        if (categoriaCorrente && populateTipoLavoroDropdownCallback) {
            populateTipoLavoroDropdownCallback(categoriaCorrente, lavoro.tipoLavoro);
        }
    } else {
        if (populateCategoriaLavoroDropdownCallback) populateCategoriaLavoroDropdownCallback();
        if (populateTipoLavoroDropdownCallback) populateTipoLavoroDropdownCallback();
    }
    
    // Popola campi macchine se modulo Parco Macchine attivo
    if (hasParcoMacchineModule && applyMacchineFromLavoroCallback) {
        applyMacchineFromLavoroCallback(lavoro);
    }
    
    // Aggiorna visibilità dropdown
    if (setupTipoAssegnazioneHandlersCallback) setupTipoAssegnazioneHandlersCallback();
    azzeraAvvisiAperturaLavoro();
    applyLavoroFormContoTerziDaPianificareLock(lavoro);

    // Stesso ordine di Crea: il modale è visibile prima del sync dei required.
    const lavoroModal = document.getElementById('lavoro-modal');
    if (lavoroModal) lavoroModal.classList.add('active');
    if (sessioneApertura === lavoroModalSessione) {
        syncRequiredConVisibilita(document.getElementById('lavoro-form'));
    }
    avviaCalcoliAperturaLavoro(
        lavoro && lavoro.miscelaPrevista,
        sessioneApertura,
        lavoro && lavoro.registroAvvisi
    );
    aggiornaAvvisoAssenzaFormLavoro();
    try {
        const { aggiornaSezioneMiscelaLavoro } = await import('../../../shared/js/registro-trattamenti-lavoro.js');
        aggiornaSezioneMiscelaLavoro({ prodottiUsatiTesto: lavoro.prodottiUsatiTesto || '' });
    } catch (_) { /* sezione opzionale */ }
    const terreniLista = (state && state.terreniList) || (typeof window !== 'undefined' && window.lavoriState && window.lavoriState.terreniList) || [];
    const terrenoLavoro = trovaTerrenoPerId(terreniLista, lavoro.terrenoId);
    applicaSolaLetturaAlForm(document.getElementById('lavoro-form'), {
        solaLettura: isLavoroSolaLettura(lavoro, terrenoLavoro),
        messaggio: MESSAGGIO_SOLA_LETTURA
    });

    // Il timer riapplica dal lavoro solo i campi che l'utente non ha ancora toccato.
    setTimeout(() => {
        if (sessioneApertura !== lavoroModalSessione) return;
        if (hasParcoMacchineModule && applyMacchineFromLavoroCallback) {
            applyMacchineFromLavoroCallback(lavoro);
        }
        if (hasManodoperaModule && applyAssegnazioneFromLavoroCallback) {
            applyAssegnazioneFromLavoroCallback(lavoro);
            if (setupTipoAssegnazioneHandlersCallback) setupTipoAssegnazioneHandlersCallback();
        }
        const catSel = document.getElementById('lavoro-categoria-principale');
        if (categoriaIdModifica && catSel && !catSel.value && catSel.dataset.userTouched !== '1' && populateCategoriaLavoroDropdownCallback) {
            populateCategoriaLavoroDropdownCallback(categoriaIdModifica);
        }
        const tipoSel = document.getElementById('lavoro-tipo-lavoro');
        if (
            lavoro.tipoLavoro
            && tipoSel
            && tipoSel.dataset.userTouched !== '1'
            && populateTipoLavoroDropdownCallback
        ) {
            const attuale = (tipoSel.value || '').trim();
            const atteso = String(lavoro.tipoLavoro).trim();
            if (!attuale || attuale.toLowerCase() !== atteso.toLowerCase()) {
                const catId = categoriaIdModifica
                    || document.getElementById('lavoro-sottocategoria')?.value
                    || catSel?.value
                    || null;
                if (catId) populateTipoLavoroDropdownCallback(catId, lavoro.tipoLavoro);
            }
        }
        if (lavoro.miscelaPrevista && sessioneApertura === lavoroModalSessione) {
            const section = document.getElementById('lavoro-miscela-section');
            const dose = document.getElementById('lavoro-miscela-dose-ha');
            const prodotto = document.getElementById('lavoro-miscela-prodotto');
            const nomeLibero = document.getElementById('lavoro-miscela-nome');
            const tbodyMiscela = document.getElementById('tbody-miscela-lavoro');
            const haRigheMiscela = !!(tbodyMiscela && tbodyMiscela.querySelector('tr[data-extra]'));
            const vuota = !haRigheMiscela
                && !(dose && String(dose.value || '').trim())
                && !(prodotto && String(prodotto.value || '').trim())
                && !(nomeLibero && String(nomeLibero.value || '').trim());
            if (section && section.style.display !== 'none' && vuota) {
                scriviMiscelaNelForm(lavoro.miscelaPrevista);
                const anteprima = document.getElementById('lavoro-miscela-anteprima');
                if (anteprima) scriviAnteprimaMiscela(anteprima, lavoro.miscelaPrevista);
            }
        }
        if (sessioneApertura === lavoroModalSessione) segnaMiscelaLavoroPronta();
        aggiornaCampoVolumeIrrigazione(CAMPO_VOLUME_IRRIGAZIONE_LAVORO);
        syncRequiredConVisibilita(document.getElementById('lavoro-form'));
    }, 350);
}

/**
 * Apri modal elimina lavoro
 * @param {string} lavoroId - ID lavoro da eliminare
 * @param {Array} lavoriList - Array lavori
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {boolean} hasParcoMacchineModule - Se il modulo Parco Macchine è attivo
 * @param {Function} updateMacchinaStatoCallback - Callback per aggiornare stato macchina
 * @param {Function} loadTrattoriCallback - Callback per ricaricare trattori
 * @param {Function} loadAttrezziCallback - Callback per ricaricare attrezzi
 * @param {Function} loadLavoriCallback - Callback per ricaricare lavori
 */
export async function openEliminaModal(
    lavoroId,
    lavoriList,
    currentTenantId,
    db,
    hasParcoMacchineModule,
    updateMacchinaStatoCallback,
    loadTrattoriCallback,
    loadAttrezziCallback,
    loadLavoriCallback
) {
    const lavoro = lavoriList.find(l => l.id === lavoroId);
    
    if (!lavoro) {
        showAlert('Lavoro non trovato', 'error');
        return;
    }

    try {
        const {
            countRelatedLavoroData,
            deleteLavoroCascade,
            formatLavoroDeleteConfirmMessage,
            formatLavoroDeleteBlockedByRipreseMessage
        } = await import('../../services/lavori-service.js');
        const { showConfirmDialog } = await import('../../../shared/js/confirm-dialog.js');

        const titolo = lavoro.nome ? `"${lavoro.nome}"` : 'selezionato';
        const intro = `Sei sicuro di voler eliminare il lavoro ${titolo}?`;
        const loadingMessage = `${intro}\n\nControllo dati collegati…`;
        const countFailedMessage =
            `${intro}\n\nNon è stato possibile verificare i dati collegati: eliminando il lavoro verranno comunque rimossi quelli trovati.\n\nQuesta azione non può essere annullata.`;
        const COUNT_TIMEOUT_MS = 15000;
        let blockedByRipreseMessage = null;

        const confermato = await showConfirmDialog({
            title: 'Elimina lavoro',
            message: loadingMessage,
            confirmLabel: 'Elimina',
            cancelLabel: 'Annulla',
            icon: '🗑️',
            confirmDisabled: true,
            prepare: async ({ update, isOpen, close }) => {
                let timer = null;
                try {
                    const counts = await Promise.race([
                        countRelatedLavoroData(lavoroId, {
                            tenantId: currentTenantId,
                            lavoro: { ...lavoro, id: lavoroId }
                        }),
                        new Promise((_, reject) => {
                            timer = setTimeout(() => {
                                const err = new Error('timeout conteggio collegati');
                                err.code = 'LAVORO_DELETE_COUNT_TIMEOUT';
                                reject(err);
                            }, COUNT_TIMEOUT_MS);
                        })
                    ]);
                    if (timer) clearTimeout(timer);
                    if (!isOpen()) return;
                    if ((counts.ripreseFiglie || 0) > 0) {
                        blockedByRipreseMessage = formatLavoroDeleteBlockedByRipreseMessage(counts);
                        close(false);
                        return;
                    }
                    update({
                        message: formatLavoroDeleteConfirmMessage(lavoro.nome, counts),
                        confirmDisabled: false
                    });
                } catch (_) {
                    if (timer) clearTimeout(timer);
                    if (!isOpen()) return;
                    update({
                        message: countFailedMessage,
                        confirmDisabled: false
                    });
                }
            }
        });

        if (blockedByRipreseMessage) {
            showAlert(blockedByRipreseMessage, 'error');
            return;
        }
        if (!confermato) return;

        await deleteLavoroCascade(lavoroId, {
            tenantId: currentTenantId,
            lavoro: { ...lavoro, id: lavoroId },
            lavoriList
        });
        showAlert('Lavoro eliminato con successo!', 'success');

        if (hasParcoMacchineModule) {
            if (loadTrattoriCallback) await loadTrattoriCallback();
            if (loadAttrezziCallback) await loadAttrezziCallback();
        }

        if (loadLavoriCallback) await loadLavoriCallback();
    } catch (error) {
        console.error('Errore eliminazione lavoro:', error);
        if (error && error.code === 'LAVORO_HAS_RIPRESE_FIGLIE') {
            showAlert(error.message, 'error');
            return;
        }
        showAlert(`Errore: ${error.message}`, 'error');
    }
}

/**
 * Approva lavoro completato dal caposquadra
 * @param {string} lavoroId - ID lavoro da approvare
 * @param {Array} lavoriList - Array lavori
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Object} currentUserData - Dati utente corrente
 * @param {boolean} hasParcoMacchineModule - Se il modulo Parco Macchine è attivo
 * @param {boolean} hasContoTerziModule - Se il modulo Conto Terzi è attivo
 * @param {Function} updateMacchinaStatoCallback - Callback per aggiornare stato macchina
 * @param {Function} loadTrattoriCallback - Callback per ricaricare trattori
 * @param {Function} loadAttrezziCallback - Callback per ricaricare attrezzi
 * @param {Function} loadLavoriCallback - Callback per ricaricare lavori
 * @param {Function} generaVoceDiarioContoTerziCallback - Callback per generare voce diario (opzionale)
 */
export async function approvaLavoro(
    lavoroId,
    lavoriList,
    currentTenantId,
    db,
    currentUserData,
    hasParcoMacchineModule,
    hasContoTerziModule,
    updateMacchinaStatoCallback,
    loadTrattoriCallback,
    loadAttrezziCallback,
    loadLavoriCallback,
    generaVoceDiarioContoTerziCallback
) {
    const lavoro = lavoriList.find(l => l.id === lavoroId);
    if (!lavoro) {
        showAlert('Lavoro non trovato', 'error');
        return;
    }

    const percTracciataPreview = Number(
        lavoro.percentualeCompletamentoTracciata ??
        lavoro.percentualeCompletamento ??
        0
    );
    const isRipresa = Boolean(lavoro.ripresaDaLavoroId);
    const isParzialePreview = isRipresa
        ? chiusuraRipresaParziale({}, lavoro)
        : (lavoro.completamentoParziale === true ||
            (Number.isFinite(percTracciataPreview) && percTracciataPreview > 0 && percTracciataPreview < 100));
    const msgParzialePreview = isParzialePreview
        ? `\n\n⚠️ Completamento PARZIALE (${percTracciataPreview}% tracciato).\n` +
          `Verrà approvato solo quanto fatto; per il resto del campo potrai creare una ripresa.`
        : '';

    const msgOrigineRipresa = lavoro.ripresaDaLavoroId && !isParzialePreview
        ? `\n\nIl lavoro sospeso originale verrà chiuso come completato.`
        : '';

    const conferma = confirm(
        `Sei sicuro di voler approvare questo lavoro?\n\n` +
        `Lavoro: ${lavoro.nome}${msgParzialePreview}${msgOrigineRipresa}\n\n` +
        `Il lavoro sarà marcato come completato${isParzialePreview ? ' (parziale)' : ' al 100%'}.`
    );
    
    if (!conferma) return;

    const okPerimetro = await chiediConfermaChiusuraSenzaPerimetro(
        [{ ...lavoro, statoPrecedente: lavoro.stato }],
        { tenantId: currentTenantId, db }
    );
    if (!okPerimetro) return;

    return conAttesaChiusuraLavoro(async () => {
    try {
        const { doc, getDoc, updateDoc, serverTimestamp } = await import('../../services/firebase-service.js');
        const lavoroRef = doc(db, 'tenants', currentTenantId, 'lavori', lavoroId);
        const terrenoDoc = await getDoc(doc(db, 'tenants', currentTenantId, 'terreni', lavoro.terrenoId));
        const terreno = terrenoDoc.exists() ? terrenoDoc.data() : null;
        const superficieTotale = terreno?.superficie || 0;

        const percTracciata = percTracciataPreview;
        const isParziale = isParzialePreview;

        let superficieLavorata = Number(lavoro.superficieTotaleLavorata);
        if (!Number.isFinite(superficieLavorata) || superficieLavorata <= 0) {
            superficieLavorata = superficieTotale > 0 && percTracciata > 0
                ? (superficieTotale * percTracciata / 100)
                : superficieTotale;
        }

        const patchRipresa = !isParziale
            ? await patchChiusuraSenzaCorrompereRipresa(lavoro, superficieTotale)
            : {};
        const lavoroCompletatoData = isParziale
            ? {
                stato: 'completato',
                superficieTotaleLavorata: superficieLavorata,
                superficieRimanente: Math.max(0, superficieTotale - superficieLavorata),
                percentualeCompletamento: Math.round(percTracciata * 10) / 10,
                completamentoParziale: true,
                chiusuraMagazzino: 'in_corso',
                approvatoDa: currentUserData.id,
                approvatoIl: serverTimestamp(),
                aggiornatoIl: serverTimestamp()
            }
            : {
                stato: 'completato',
                ...patchRipresa,
                percentualeCompletamento: 100,
                completamentoParziale: false,
                chiusuraMagazzino: 'in_corso',
                approvatoDa: currentUserData.id,
                approvatoIl: serverTimestamp(),
                aggiornatoIl: serverTimestamp()
            };
        await updateDoc(lavoroRef, lavoroCompletatoData);

        let scaricoAvvisato = false;
        {
            const scarico = await eseguiScaricoMagazzinoLavoro({ ...lavoro, ...lavoroCompletatoData }, lavoroId, {
                origine: 'approvaLavoro',
                tenantId: currentTenantId,
                db,
                isParziale
            });
            scaricoAvvisato = avvisaSeScaricoMagazzinoNonRiuscito(scarico.esito, scarico.err);
            if (scarico.chiusuraOrigine && scarico.chiusuraOrigine.updated) {
                console.log('[GESTIONE-LAVORI] Lavoro sospeso originale chiuso:', scarico.chiusuraOrigine.origineId);
                await aggiornaPadreInListaDopoRipresa(lavoriList, scarico.chiusuraOrigine);
                if (avvisaSeScaricoMagazzinoNonRiuscito(scarico.chiusuraOrigine.scaricoMagazzino)) scaricoAvvisato = true;
            } else if (!isParziale && scarico.chiusuraOrigine && !scarico.chiusuraOrigine.updated
                && scarico.chiusuraOrigine.reason
                && scarico.chiusuraOrigine.reason !== 'origine_non_eligible') {
                console.warn('[GESTIONE-LAVORI] Origine sospeso non chiusa:', scarico.chiusuraOrigine);
                showAlert(messaggioChiusuraPadreRipresaNonRiuscita(scarico.chiusuraOrigine), 'warning');
                scaricoAvvisato = true;
            }
            if (!isParziale && (lavoro.ripresaDaLavoroId || (scarico.chiusuraOrigine && scarico.chiusuraOrigine.origineId))) {
                try {
                    await updateDoc(lavoroRef, { superficieRimanente: 0, aggiornatoIl: serverTimestamp() });
                    lavoro.superficieRimanente = 0;
                } catch (rimErr) {
                    console.warn('[GESTIONE-LAVORI] Azzeramento rimanenza ripresa dopo scarico:', rimErr);
                }
            }
        }
        
        // Genera voce diario automatica se lavoro conto terzi completato
        if (hasContoTerziModule && lavoro.clienteId && generaVoceDiarioContoTerziCallback) {
            const lavoroAggiornato = { ...lavoro, ...lavoroCompletatoData };
            await generaVoceDiarioContoTerziCallback(lavoroId, lavoroAggiornato);
        }
        
        // Libera macchine se modulo Parco Macchine attivo
        if (hasParcoMacchineModule && updateMacchinaStatoCallback) {
            if (lavoro.macchinaId) {
                await updateMacchinaStatoCallback(lavoro.macchinaId, 'disponibile');
            }
            if (lavoro.attrezzoId) {
                await updateMacchinaStatoCallback(lavoro.attrezzoId, 'disponibile');
            }
            
            // Ricarica trattori e attrezzi dopo che i rispettivi stati sono aggiornati
            const ricaricheMezzi = [];
            if (loadTrattoriCallback) ricaricheMezzi.push(loadTrattoriCallback());
            if (loadAttrezziCallback) ricaricheMezzi.push(loadAttrezziCallback());
            if (ricaricheMezzi.length) await Promise.all(ricaricheMezzi);
        }

        // Vigneti e piano stagione sono indipendenti tra loro: stesso esito, avvisi non bloccanti
        let hasModuleAccess = null;
        try {
            ({ hasModuleAccess } = await import('../../../core/services/tenant-service.js'));
        } catch (error) {
            console.warn('[GESTIONE-LAVORI] Moduli per chiusura lavoro:', error);
        }
        await Promise.all([
            (async () => {
                try {
                    const hasVignetoModule = hasModuleAccess ? await hasModuleAccess('vigneto') : false;

                    if (hasVignetoModule && lavoro.terrenoId) {
                        const { aggiornaVignetiDaTerreno } = await import('../../../modules/vigneto/services/lavori-vigneto-service.js');
                        const annoLavoro = lavoro.dataInizio?.toDate ? lavoro.dataInizio.toDate().getFullYear() : new Date().getFullYear();
                        await aggiornaVignetiDaTerreno(lavoro.terrenoId, annoLavoro);
                    }
                } catch (error) {
                    console.warn('[GESTIONE-LAVORI] Errore aggiornamento vigneti:', error);
                }
            })(),
            (async () => {
                try {
                    const hasVmModule = hasModuleAccess ? await hasModuleAccess('vendemmiaMeccanica') : false;
                    if (hasVmModule) {
                        const { syncLavoroCompletatoToPianoStagione } = await import('../../../modules/vendemmia-meccanica/services/lavoro-piano-sync-service.js');
                        const lavoroAggiornato = { ...lavoro, ...lavoroCompletatoData, id: lavoroId };
                        const syncResult = await syncLavoroCompletatoToPianoStagione(lavoroAggiornato, {
                            hasVmModule: true,
                            tenantId: currentTenantId
                        });
                        if (syncResult.synced) {
                            console.log('[GESTIONE-LAVORI] Piano stagione VM aggiornato:', syncResult);
                        }
                    }
                } catch (error) {
                    console.warn('[GESTIONE-LAVORI] Sync piano stagione VM (non critico):', error);
                }
            })()
        ]);
        
        if (!scaricoAvvisato) showAlert('Lavoro approvato con successo!', 'success');
        if (loadLavoriCallback) await loadLavoriCallback(); // Ricarica lavori
    } catch (error) {
        console.error('Errore approvazione lavoro:', error);
        showAlert(`Errore: ${error.message}`, 'error');
    }
    });
}

/**
 * Rifiuta lavoro completato dal caposquadra
 * @param {string} lavoroId - ID lavoro da rifiutare
 * @param {Array} lavoriList - Array lavori
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Object} currentUserData - Dati utente corrente
 * @param {Function} loadLavoriCallback - Callback per ricaricare lavori
 */
export async function rifiutaLavoro(
    lavoroId,
    lavoriList,
    currentTenantId,
    db,
    currentUserData,
    loadLavoriCallback
) {
    const lavoro = lavoriList.find(l => l.id === lavoroId);
    if (!lavoro) {
        showAlert('Lavoro non trovato', 'error');
        return;
    }
    
    const motivo = prompt(
        `Inserisci il motivo del rifiuto (opzionale):\n\n` +
        `Lavoro: ${lavoro.nome}`
    );
    
    if (motivo === null) return; // Utente ha annullato
    
    try {
        const { doc, updateDoc, serverTimestamp } = await import('../../services/firebase-service.js');
        const lavoroRef = doc(db, 'tenants', currentTenantId, 'lavori', lavoroId);
        
        // Riporta stato a "in_corso" per permettere al caposquadra di continuare
        await updateDoc(lavoroRef, {
            stato: 'in_corso',
            rifiutatoDa: currentUserData.id,
            rifiutatoIl: serverTimestamp(),
            motivoRifiuto: motivo || '',
            aggiornatoIl: serverTimestamp()
        });
        
        showAlert('Lavoro rifiutato. Il caposquadra può continuare a tracciare zone.', 'success');
        if (loadLavoriCallback) await loadLavoriCallback(); // Ricarica lavori
    } catch (error) {
        console.error('Errore rifiuto lavoro:', error);
        showAlert(`Errore: ${error.message}`, 'error');
    }
}

// ============================================
// FUNZIONI MODAL CATEGORIA E TIPO LAVORO
// ============================================

/**
 * Apre modal per creare nuova categoria lavoro
 */
export function openCategoriaLavoroModal() {
    const form = document.getElementById('categoria-lavoro-form');
    const modal = document.getElementById('categoria-lavoro-modal');
    if (form) form.reset();
    if (modal) modal.classList.add('active');
}

/**
 * Chiude modal categoria lavoro
 */
export function closeCategoriaLavoroModal() {
    const modal = document.getElementById('categoria-lavoro-modal');
    const form = document.getElementById('categoria-lavoro-form');
    if (modal) modal.classList.remove('active');
    if (form) form.reset();
}

/**
 * Gestisce salvataggio categoria lavoro
 * @param {Event} event - Evento submit del form
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Object} currentUserData - Dati utente corrente
 * @param {Function} loadCategorieLavoriCallback - Callback per ricaricare categorie
 */
export async function handleSalvaCategoriaLavoro(
    event,
    currentTenantId,
    db,
    currentUserData,
    loadCategorieLavoriCallback
) {
    event.preventDefault();

    const nome = document.getElementById('categoria-lavoro-nome').value.trim();
    const descrizione = document.getElementById('categoria-lavoro-descrizione').value.trim() || null;

    if (!nome || nome.length < 3) {
        showAlert('Il nome categoria deve essere di almeno 3 caratteri', 'error');
        return;
    }

    try {
        const { collection, query, where, getDocs, addDoc, serverTimestamp } = await import('../../services/firebase-service.js');
        
        // Genera codice dal nome
        const codice = nome
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '');
        
        // Verifica che il codice non esista già
        const categorieRef = collection(db, `tenants/${currentTenantId}/categorie`);
        const snapshot = await getDocs(query(categorieRef, where('codice', '==', codice)));
        
        if (!snapshot.empty) {
            showAlert('Una categoria con questo nome esiste già', 'error');
            return;
        }
        
        const categoriaData = {
            nome,
            codice,
            descrizione,
            parentId: null, // Categoria principale
            applicabileA: 'lavori', // Di default per lavori
            predefinita: false,
            ordine: null,
            creatoDa: currentUserData.id,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        };
        
        const categoriaDoc = await addDoc(categorieRef, categoriaData);
        
        showAlert('Categoria creata con successo', 'success');
        closeCategoriaLavoroModal();
        
        if (loadCategorieLavoriCallback) await loadCategorieLavoriCallback();
        
        // Seleziona la nuova categoria nel form lavoro
        const categoriaSelect = document.getElementById('lavoro-categoria-principale');
        if (categoriaSelect) {
            categoriaSelect.value = categoriaDoc.id;
            categoriaSelect.dispatchEvent(new Event('change'));
        }
    } catch (error) {
        console.error('Errore salvataggio categoria:', error);
        showAlert('Errore salvataggio categoria: ' + error.message, 'error');
    }
}

/**
 * Apre modal per creare nuovo tipo lavoro
 * @param {Array} categorieLavoriPrincipali - Array categorie principali
 * @param {Map} sottocategorieLavoriMap - Map sottocategorie per categoria
 */
export function openTipoLavoroModal(categorieLavoriPrincipali, sottocategorieLavoriMap) {
    const categoriaPrincipaleId = document.getElementById('lavoro-categoria-principale')?.value;
    const sottocategoriaId = document.getElementById('lavoro-sottocategoria')?.value;
    
    if (!categoriaPrincipaleId) {
        showAlert('Seleziona prima una categoria principale lavoro', 'error');
        return;
    }

    // Usa sottocategoria se selezionata, altrimenti categoria principale
    const categoriaId = sottocategoriaId || categoriaPrincipaleId;

    const form = document.getElementById('tipo-lavoro-form');
    const categoriaSelectModal = document.getElementById('tipo-lavoro-categoria');
    
    if (form) form.reset();
    if (categoriaSelectModal) {
        categoriaSelectModal.value = categoriaId;
        
        // Popola dropdown categoria nel modal (include principali e sottocategorie)
        categoriaSelectModal.innerHTML = '<option value="">-- Seleziona categoria --</option>';
        
        // Aggiungi categorie principali
        if (categorieLavoriPrincipali && Array.isArray(categorieLavoriPrincipali)) {
            categorieLavoriPrincipali.forEach(cat => {
                const option = document.createElement('option');
                option.value = cat.id;
                option.textContent = cat.nome;
                if (cat.id === categoriaId) {
                    option.selected = true;
                }
                categoriaSelectModal.appendChild(option);
                
                // Aggiungi sottocategorie
                if (sottocategorieLavoriMap && sottocategorieLavoriMap.has(cat.id)) {
                    const sottocat = sottocategorieLavoriMap.get(cat.id);
                    if (Array.isArray(sottocat)) {
                        sottocat.forEach(subcat => {
                            const subOption = document.createElement('option');
                            subOption.value = subcat.id;
                            subOption.textContent = `  └ ${subcat.nome}`;
                            if (subcat.id === categoriaId) {
                                subOption.selected = true;
                            }
                            categoriaSelectModal.appendChild(subOption);
                        });
                    }
                }
            });
        }
    }
    
    const modal = document.getElementById('tipo-lavoro-modal');
    if (modal) modal.classList.add('active');
}

/**
 * Chiude modal tipo lavoro
 */
export function closeTipoLavoroModal() {
    const modal = document.getElementById('tipo-lavoro-modal');
    const form = document.getElementById('tipo-lavoro-form');
    if (modal) modal.classList.remove('active');
    if (form) form.reset();
}

/**
 * Gestisce salvataggio tipo lavoro
 * @param {Event} event - Evento submit del form
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Object} currentUserData - Dati utente corrente
 * @param {Array} categorieLavoriPrincipali - Array categorie principali
 * @param {Map} sottocategorieLavoriMap - Map sottocategorie per categoria
 * @param {Function} loadTipiLavoroCallback - Callback per ricaricare tipi lavoro
 */
export async function handleSalvaTipoLavoro(
    event,
    currentTenantId,
    db,
    currentUserData,
    categorieLavoriPrincipali,
    sottocategorieLavoriMap,
    loadTipiLavoroCallback
) {
    event.preventDefault();

    const nome = document.getElementById('tipo-lavoro-nome')?.value.trim();
    const categoriaId = document.getElementById('tipo-lavoro-categoria')?.value;
    const descrizione = document.getElementById('tipo-lavoro-descrizione')?.value.trim() || null;

    if (!nome || nome.length < 2) {
        showAlert('Il nome tipo lavoro deve essere di almeno 2 caratteri', 'error');
        return;
    }

    if (!categoriaId) {
        showAlert('Seleziona una categoria', 'error');
        return;
    }

    try {
        const { doc, getDoc, collection, getDocs, addDoc, serverTimestamp } = await import('../../services/firebase-service.js');
        
        // Verifica che la categoria esista (nella collezione unificata)
        const categoriaDoc = await getDoc(doc(db, `tenants/${currentTenantId}/categorie`, categoriaId));
        if (!categoriaDoc.exists()) {
            showAlert('Categoria lavoro non trovata', 'error');
            return;
        }
        
        // Verifica che non esista già un tipo con lo stesso nome (case-insensitive)
        // Cerca in tutta la collection per evitare duplicati
        const tipiRef = collection(db, `tenants/${currentTenantId}/tipiLavoro`);
        const tipiSnapshot = await getDocs(tipiRef);
        
        const nomeLower = nome.toLowerCase();
        const tipoEsistente = tipiSnapshot.docs.find(doc => {
            const data = doc.data();
            const nomeTipo = (data.nome || '').toLowerCase();
            return nomeTipo === nomeLower;
        });
        
        if (tipoEsistente) {
            const dataEsistente = tipoEsistente.data();
            // Verifica se è nella stessa categoria/sottocategoria
            const stessaCategoria = dataEsistente.categoriaId === categoriaId || 
                                   dataEsistente.sottocategoriaId === categoriaId;
            
            if (stessaCategoria) {
                showAlert(`Un tipo lavoro con nome "${nome}" esiste già in questa categoria/sottocategoria`, 'error');
            } else {
                showAlert(`Un tipo lavoro con nome "${nome}" esiste già in un'altra categoria. Scegli un nome diverso o usa quello esistente.`, 'error');
            }
            return;
        }
        
        // Determina se categoriaId è una sottocategoria o categoria principale
        const allCategorie = [...(categorieLavoriPrincipali || []), ...Array.from((sottocategorieLavoriMap || new Map()).values()).flat()];
        const categoriaTrovata = allCategorie.find(c => c.id === categoriaId);
        const isSottocategoria = categoriaTrovata && categoriaTrovata.parentId;
        
        const tipoLavoroData = {
            nome,
            categoriaId: isSottocategoria ? categoriaTrovata.parentId : categoriaId, // Se è sottocategoria, usa parentId come categoriaId
            sottocategoriaId: isSottocategoria ? categoriaId : null, // Se è sottocategoria, salva l'ID come sottocategoriaId
            descrizione,
            predefinito: false,
            creatoDa: currentUserData.id,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        };
        
        const tipoDoc = await addDoc(tipiRef, tipoLavoroData);
        
        showAlert('Tipo lavoro creato con successo', 'success');
        closeTipoLavoroModal();
        
        // Ricarica tipi lavoro per aggiornare la lista
        // Usa la categoria principale se è stata selezionata una sottocategoria
        const categoriaPrincipaleId = document.getElementById('lavoro-categoria-principale')?.value;
        const sottocategoriaId = document.getElementById('lavoro-sottocategoria')?.value;
        const categoriaIdPerRicarica = sottocategoriaId || categoriaPrincipaleId || categoriaId;
        
        if (loadTipiLavoroCallback) await loadTipiLavoroCallback(categoriaIdPerRicarica);
        
        // Seleziona il nuovo tipo nel form lavoro
        const tipoSelect = document.getElementById('lavoro-tipo-lavoro');
        if (tipoSelect) {
            tipoSelect.value = nome;
        }
    } catch (error) {
        console.error('Errore salvataggio tipo lavoro:', error);
        showAlert('Errore salvataggio tipo lavoro: ' + error.message, 'error');
    }
}

/**
 * Genera automaticamente una voce diario quando un lavoro conto terzi viene completato
 * @param {string} lavoroId - ID del lavoro completato
 * @param {Object} lavoroData - Dati del lavoro completato
 * @param {Object} orariOpzionali - Orari opzionali dalla attività appena salvata {orarioInizio, orarioFine, pauseMinuti, oreNette}
 * @param {boolean} hasContoTerziModule - Se il modulo Conto Terzi è attivo
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Object} currentUserData - Dati utente corrente
 */
export async function generaVoceDiarioContoTerzi(
    lavoroId,
    lavoroData,
    orariOpzionali,
    hasContoTerziModule,
    currentTenantId,
    db,
    currentUserData
) {
    // Verifica se modulo Conto Terzi è attivo e se lavoro è conto terzi
    if (!hasContoTerziModule || !lavoroData.clienteId) {
        return; // Non è un lavoro conto terzi o modulo non attivo
    }

    // Verifica se già esiste una voce diario per questo lavoro
    try {
        const { query, collection, where, getDocs } = await import('../../services/firebase-service.js');
        const attivitaQuery = query(
            collection(db, 'tenants', currentTenantId, 'attivita'),
            where('lavoroId', '==', lavoroId)
        );
        const attivitaSnapshot = await getDocs(attivitaQuery);
        
        if (!attivitaSnapshot.empty) {
            return; // Già esiste una voce diario
        }
    } catch (error) {
        console.warn('Errore verifica voce diario esistente:', error);
    }

    try {
        const { doc, getDoc, collection, addDoc, serverTimestamp } = await import('../../services/firebase-service.js');
        
        // Carica dati terreno
        const terrenoDoc = await getDoc(doc(db, 'tenants', currentTenantId, 'terreni', lavoroData.terrenoId));
        if (!terrenoDoc.exists()) {
            console.warn('Terreno non trovato per lavoro conto terzi:', lavoroData.terrenoId);
            return;
        }
        const terreno = terrenoDoc.data();

        // Carica dati cliente
        let clienteNome = 'Cliente';
        if (lavoroData.clienteId) {
            try {
                const clienteDoc = await getDoc(doc(db, 'tenants', currentTenantId, 'clienti', lavoroData.clienteId));
                if (clienteDoc.exists()) {
                    clienteNome = clienteDoc.data().ragioneSociale || 'Cliente';
                }
            } catch (error) {
                console.warn('Errore caricamento cliente:', error);
            }
        }

        // Calcola data completamento (usa data approvazione se presente, altrimenti oggi)
        const dataCompletamento = lavoroData.approvatoIl?.toDate 
            ? lavoroData.approvatoIl.toDate() 
            : new Date();
        const dataAttivita = dateLikeToLocalCalendarIso(dataCompletamento);

        // Usa orari dalla attività se disponibili, altrimenti default
        const orarioInizio = orariOpzionali?.orarioInizio || '08:00';
        const orarioFine = orariOpzionali?.orarioFine || '17:00';
        const pauseMinuti = orariOpzionali?.pauseMinuti !== undefined ? orariOpzionali.pauseMinuti : 60;
        const oreNette = orariOpzionali?.oreNette !== undefined ? orariOpzionali.oreNette : 8.0;

        // Crea voce diario precompilata
        const attivitaData = {
            data: dataAttivita,
            terrenoId: lavoroData.terrenoId,
            terrenoNome: terreno.nome || 'Terreno Cliente',
            tipoLavoro: lavoroData.tipoLavoro || 'Lavoro Conto Terzi',
            coltura: risolviColturaDaTerreno({
                terreno,
                colturaForm: lavoroData.coltura,
                recordEsistente: lavoroData,
                isNuovo: false
            }).coltura || '',
            orarioInizio: orarioInizio,
            orarioFine: orarioFine,
            pauseMinuti: pauseMinuti,
            oreNette: oreNette,
            note: `Lavoro conto terzi completato: ${lavoroData.nome || ''}\nCliente: ${clienteNome}\n${lavoroData.note || ''}`.trim(),
            clienteId: lavoroData.clienteId,
            lavoroId: lavoroId,
            creatoDa: currentUserData.id,
            creatoIl: serverTimestamp(),
            aggiornatoIl: serverTimestamp()
        };

        // Salva voce diario
        await addDoc(collection(db, 'tenants', currentTenantId, 'attivita'), attivitaData);

    } catch (error) {
        console.error('Errore generazione voce diario conto terzi:', error);
        // Non bloccare il flusso se la generazione fallisce
    }
}

/**
 * Gestisce salvataggio lavoro (crea/modifica)
 * @param {Event} event - Evento submit del form
 * @param {Object} state - State object con lavoriList, currentLavoroId, hasManodoperaModule, hasParcoMacchineModule, hasContoTerziModule
 * @param {Function} updateState - Funzione per aggiornare lo state
 * @param {string} currentTenantId - ID tenant corrente
 * @param {Object} db - Istanza Firestore
 * @param {Object} currentUserData - Dati utente corrente
 * @param {Function} closeLavoroModalCallback - Callback per chiudere il modal
 * @param {Function} loadLavoriCallback - Callback per ricaricare lavori
 * @param {Function} loadStatisticsCallback - Callback per ricaricare statistiche
 * @param {Function} loadTrattoriCallback - Callback per ricaricare trattori
 * @param {Function} loadAttrezziCallback - Callback per ricaricare attrezzi
 * @param {Function} updateMacchinaStatoCallback - Callback per aggiornare stato macchina
 * @param {Function} generaVoceDiarioContoTerziCallback - Callback per generare voce diario conto terzi
 */
/**
 * Crea vigneto da lavoro di tipo "Impianto Nuovo Vigneto"
 * @param {string} lavoroId - ID lavoro creato
 * @param {string} pianificazioneId - ID pianificazione
 * @param {string} terrenoId - ID terreno
 * @param {string} currentTenantId - ID tenant
 * @param {Object} db - Istanza Firestore
 */
async function creaVignetoDaLavoro(lavoroId, pianificazioneId, terrenoId, currentTenantId, db) {
    try {
        // Carica moduli vigneto
        const { getAllPianificazioni, getPianificazione } = await import('../../../modules/vigneto/services/pianificazione-impianto-service.js');
        const { createVigneto } = await import('../../../modules/vigneto/services/vigneti-service.js');
        const { getChiaveTecnica } = await import('../../../modules/vigneto/config/forme-allevamento.js');
        
        // Carica pianificazione
        const pianificazione = await getPianificazione(pianificazioneId);
        if (!pianificazione || pianificazione.tipoColtura !== 'vigneto') {
            throw new Error('Pianificazione non valida o non per vigneto');
        }
        
        // Leggi dati dal form vigneto
        const varieta = document.getElementById('vigneto-varieta')?.value.trim();
        const annataImpianto = parseInt(document.getElementById('vigneto-annata-impianto')?.value);
        const portainnesto = document.getElementById('vigneto-portainnesto')?.value.trim() || null;
        const formaAllevamentoNome = document.getElementById('vigneto-forma-allevamento')?.value.trim();
        const tipoPalo = document.getElementById('vigneto-tipo-palo')?.value.trim();
        const destinazioneUva = document.getElementById('vigneto-destinazione-uva')?.value;
        const note = document.getElementById('vigneto-note')?.value.trim() || '';
        
        // Validazione campi obbligatori
        if (!varieta) throw new Error('Varietà uva obbligatoria');
        if (!annataImpianto || annataImpianto < 1900 || annataImpianto > new Date().getFullYear() + 1) {
            throw new Error('Anno impianto obbligatorio e valido');
        }
        if (!formaAllevamentoNome) throw new Error('Forma di allevamento obbligatoria');
        if (!tipoPalo) throw new Error('Tipo palo obbligatorio');
        if (!destinazioneUva) throw new Error('Destinazione uva obbligatoria');
        
        // Converti nome visualizzato forma allevamento → chiave tecnica
        const formaAllevamentoChiave = getChiaveTecnica(formaAllevamentoNome) || formaAllevamentoNome;
        
        // Prepara dati vigneto
        const vignetoData = {
            terrenoId: terrenoId,
            varieta: varieta,
            annataImpianto: annataImpianto,
            portainnesto: portainnesto,
            formaAllevamento: formaAllevamentoNome, // Salva nome visualizzato
            densita: Math.round(pianificazione.densitaEffettiva || 0), // Numero intero
            superficieEttari: parseFloat((pianificazione.superficieNettaImpianto || 0).toFixed(2)), // 2 decimali
            distanzaFile: pianificazione.distanzaFile || 0,
            distanzaUnita: pianificazione.distanzaUnita || 0,
            tipoPalo: tipoPalo,
            destinazioneUva: destinazioneUva,
            note: note,
            numeroFilari: pianificazione.numeroFile || 0,
            ceppiTotali: pianificazione.numeroUnitaTotale || 0
        };
        
        // Crea vigneto
        const vignetoId = await createVigneto(vignetoData);
        console.log('[GESTIONE-LAVORI] Vigneto creato da lavoro impianto:', vignetoId);
        
        showAlert('Vigneto creato con successo dal lavoro di impianto!', 'success');
    } catch (error) {
        console.error('Errore creazione vigneto da lavoro:', error);
        throw error;
    }
}

/**
 * Crea frutteto da lavoro di tipo "Impianto Nuovo Frutteto"
 * @param {string} lavoroId - ID lavoro creato
 * @param {string} pianificazioneId - ID pianificazione
 * @param {string} terrenoId - ID terreno
 * @param {string} currentTenantId - ID tenant
 * @param {Object} db - Istanza Firestore
 */
async function creaFruttetoDaLavoro(lavoroId, pianificazioneId, terrenoId, currentTenantId, db) {
    try {
        const { getPianificazione } = await import('../../../modules/vigneto/services/pianificazione-impianto-service.js');
        const { createFrutteto } = await import('../../../modules/frutteto/services/frutteti-service.js');
        const pianificazione = await getPianificazione(pianificazioneId);
        if (!pianificazione || pianificazione.tipoColtura !== 'frutteto') {
            throw new Error('Pianificazione non valida o non per frutteto');
        }
        const specie = document.getElementById('frutteto-specie')?.value.trim();
        const varieta = document.getElementById('frutteto-varieta')?.value.trim();
        const annataImpianto = parseInt(document.getElementById('frutteto-annata-impianto')?.value);
        const formaAllevamento = document.getElementById('frutteto-forma-allevamento')?.value.trim();
        const note = document.getElementById('frutteto-note')?.value.trim() || '';
        if (!specie) throw new Error('Specie obbligatoria');
        if (!varieta) throw new Error('Varietà obbligatoria');
        if (!annataImpianto || annataImpianto < 1900 || annataImpianto > new Date().getFullYear() + 1) {
            throw new Error('Anno impianto obbligatorio e valido');
        }
        if (!formaAllevamento) throw new Error('Forma di allevamento obbligatoria');
        const fruttetoData = {
            terrenoId: terrenoId,
            specie: specie,
            varieta: varieta,
            annataImpianto: annataImpianto,
            formaAllevamento: formaAllevamento,
            densita: Math.round(pianificazione.densitaEffettiva || 0),
            superficieEttari: parseFloat((pianificazione.superficieNettaImpianto || 0).toFixed(2)),
            distanzaFile: pianificazione.distanzaFile || 0,
            distanzaUnita: pianificazione.distanzaUnita || 0,
            note: note
        };
        const fruttetoId = await createFrutteto(fruttetoData);
        console.log('[GESTIONE-LAVORI] Frutteto creato da lavoro impianto:', fruttetoId);
        showAlert('Frutteto creato con successo dal lavoro di impianto!', 'success');
    } catch (error) {
        console.error('Errore creazione frutteto da lavoro:', error);
        throw error;
    }
}

export async function handleSalvaLavoro(
    event,
    state,
    updateState,
    currentTenantId,
    db,
    currentUserData,
    closeLavoroModalCallback,
    loadLavoriCallback,
    loadStatisticsCallback,
    loadTrattoriCallback,
    loadAttrezziCallback,
    updateMacchinaStatoCallback,
    generaVoceDiarioContoTerziCallback
) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    const lavoroInModifica = state && state.currentLavoroId
        ? ((state.lavoriList || []).find((l) => l.id === state.currentLavoroId))
        : null;
    if (lavoroInModifica) {
        const terreniLista = (state && state.terreniList) || (typeof window !== 'undefined' && window.lavoriState && window.lavoriState.terreniList) || [];
        const terrenoLavoro = trovaTerrenoPerId(terreniLista, lavoroInModifica.terrenoId);
        if (isLavoroSolaLettura(lavoroInModifica, terrenoLavoro)) {
            showAlert(MESSAGGIO_SOLA_LETTURA, 'error');
            return;
        }
    }
    if (salvaLavoroInCorso) {
        showAlert('Salvataggio precedente ancora in corso…', 'info');
        return;
    }

    const form = document.getElementById('lavoro-form');
    syncRequiredConVisibilita(form);
    if (form && typeof form.checkValidity === 'function' && !form.checkValidity()) {
        const mancante = primoCampoVisibileNonValido(form);
        showAlert(`Manca: ${etichettaCampoLavoro(mancante)}`, 'error');
        if (mancante && typeof mancante.focus === 'function') {
            try { mancante.focus(); } catch (err) { /* alert già mostrato */ }
        }
        return;
    }

    salvaLavoroInCorso = true;
    const submitBtn = (event && event.submitter) || document.querySelector('#lavoro-form button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    const sessioneSalvataggio = lavoroModalSessione;
    try {
    await salvaLavoroCorpo(
        state,
        updateState,
        currentTenantId,
        db,
        currentUserData,
        closeLavoroModalCallback,
        loadLavoriCallback,
        loadStatisticsCallback,
        loadTrattoriCallback,
        loadAttrezziCallback,
        updateMacchinaStatoCallback,
        generaVoceDiarioContoTerziCallback,
        sessioneSalvataggio
    );
    } catch (error) {
        console.error('Errore salvataggio lavoro:', error);
        const motivo = (error && error.message) ? error.message : 'Non sono riuscito a salvare il lavoro.';
        console.warn('[GESTIONE-LAVORI] salvataggio interrotto:', motivo);
        showAlert(`Errore: ${motivo}`, 'error');
    } finally {
        rilasciaSalvataggioLavoro();
    }
}

export async function salvaLavoroCorpo(
    state,
    updateState,
    currentTenantId,
    db,
    currentUserData,
    closeLavoroModalCallback,
    loadLavoriCallback,
    loadStatisticsCallback,
    loadTrattoriCallback,
    loadAttrezziCallback,
    updateMacchinaStatoCallback,
    generaVoceDiarioContoTerziCallback,
    sessioneSalvataggio = lavoroModalSessione
) {
    const lavoroIdSalvataggio = state.currentLavoroId || null;
    const nome = document.getElementById('lavoro-nome').value.trim();
    let terrenoId = document.getElementById('lavoro-terreno').value;
    if (!terrenoId && lavoroIdSalvataggio && state.lavoriList) {
        const lavoroOrig = state.lavoriList.find((l) => l.id === lavoroIdSalvataggio);
        if (lavoroOrig?.terrenoId) terrenoId = lavoroOrig.terrenoId;
    }
    const categoriaPrincipaleId = document.getElementById('lavoro-categoria-principale').value;
    const sottocategoriaId = document.getElementById('lavoro-sottocategoria').value;
    let tipoLavoro = document.getElementById('lavoro-tipo-lavoro').value.trim();
    if (!tipoLavoro && lavoroIdSalvataggio && state.lavoriList) {
        const lavoroOrig = state.lavoriList.find((l) => l.id === lavoroIdSalvataggio);
        if (lavoroOrig?.tipoLavoro) tipoLavoro = lavoroOrig.tipoLavoro;
    }
    const dataInizio = document.getElementById('lavoro-data-inizio').value;
    
    // Usa sottocategoria se selezionata, altrimenti categoria principale
    const categoriaLavoroId = sottocategoriaId || categoriaPrincipaleId;
    const durataPrevista = parseInt(document.getElementById('lavoro-durata').value);
    const statoSelect = document.getElementById('lavoro-stato');
    let stato = 'in_corso';
    if (state.hasManodoperaModule) {
        const lavoroOrigStato = lavoroIdSalvataggio && state.lavoriList
            ? (state.lavoriList.find((l) => l.id === lavoroIdSalvataggio)?.stato || '')
            : '';
        const erroreStato = erroreSalvataggioStato(statoSelect?.value || '', lavoroOrigStato);
        if (erroreStato) {
            console.warn('[GESTIONE-LAVORI] salvataggio interrotto:', erroreStato);
            showAlert(erroreStato, 'error');
            return;
        }
        stato = statoSelect.value;
    }
    const note = document.getElementById('lavoro-note').value.trim();
    
    // Determina tipo assegnazione (solo se Manodopera attivo)
    let tipoAssegnazione = null;
    let caposquadraId = null;
    let operaioId = null;
    
    if (state.hasManodoperaModule) {
        tipoAssegnazione = document.querySelector('input[name="tipo-assegnazione"]:checked')?.value;
        caposquadraId = document.getElementById('lavoro-caposquadra')?.value || null;
        operaioId = document.getElementById('lavoro-operaio')?.value || null;

        const lavoroOrigAssegnazione = lavoroIdSalvataggio
            ? state.lavoriList.find((l) => l.id === lavoroIdSalvataggio)
            : null;
        if (lavoroIdSalvataggio && lavoroOrigAssegnazione) {
            if (tipoAssegnazione === 'autonomo' && !operaioId && lavoroOrigAssegnazione.operaioId) {
                operaioId = lavoroOrigAssegnazione.operaioId;
            }
            if (tipoAssegnazione === 'squadra' && !caposquadraId && lavoroOrigAssegnazione.caposquadraId) {
                caposquadraId = lavoroOrigAssegnazione.caposquadraId;
            }
        }
    }
    
    if (!nome || nome.length < 3) {
        showAlert('Il nome lavoro deve essere di almeno 3 caratteri', 'error');
        return;
    }
    
    if (!categoriaPrincipaleId) {
        showAlert('Seleziona una categoria principale lavoro', 'error');
        return;
    }
    
    if (!tipoLavoro) {
        showAlert('Seleziona un tipo lavoro specifico', 'error');
        return;
    }
    
    if (!terrenoId) {
        showAlert('Seleziona un terreno', 'error');
        return;
    }
    
    // Validazione assegnazione (solo se Manodopera attivo)
    if (state.hasManodoperaModule) {
        if (tipoAssegnazione === 'squadra') {
            if (!caposquadraId) {
                showAlert('Seleziona un caposquadra per lavori di squadra', 'error');
                return;
            }
        } else if (tipoAssegnazione === 'autonomo') {
            if (!operaioId) {
                showAlert('Seleziona un operaio per lavori autonomi', 'error');
                return;
            }
        } else {
            showAlert('Seleziona un tipo di assegnazione', 'error');
            return;
        }
    }
    
    if (!dataInizio) {
        showAlert('Seleziona una data di inizio', 'error');
        return;
    }
    
    if (!durataPrevista || durataPrevista < 1) {
        showAlert('La durata deve essere di almeno 1 giorno', 'error');
        return;
    }

    const lavoroOriginaleIniziale = lavoroIdSalvataggio
        ? (state.lavoriList || []).find((l) => l.id === lavoroIdSalvataggio) || null
        : null;
    const volumeIrrigazioneValore = document.getElementById('lavoro-volume-irrigazione')?.value;
    const volumeIrrigazioneControllo = campiVolumeIrrigazione({ tipoLavoro, valore: volumeIrrigazioneValore });
    if (volumeIrrigazioneControllo.errore) {
        showAlert(volumeIrrigazioneControllo.errore, 'error');
        return;
    }
    // I campi macchina si leggono ora: un await successivo può riaprire il modale e svuotare i select.
    const macchineScelte = {
        macchinaId: valoreMacchinaScelto('lavoro-trattore', lavoroOriginaleIniziale?.macchinaId),
        attrezzoId: valoreMacchinaScelto('lavoro-attrezzo', lavoroOriginaleIniziale?.attrezzoId),
        operatoreMacchinaId: valoreMacchinaScelto('lavoro-operatore-macchina', lavoroOriginaleIniziale?.operatoreMacchinaId),
        operatoreToccato: document.getElementById('lavoro-operatore-macchina')?.dataset.userTouched === '1'
    };

    // B6: mezzo in uso altrove → conferma (non blocco). Nessun avviso se è già il mezzo di questo lavoro.
    if (state.hasParcoMacchineModule && (macchineScelte.macchinaId || macchineScelte.attrezzoId)) {
        const macchineUnite = [
            ...(state.trattoriList || []),
            ...(state.attrezziList || [])
        ];
        const okMezzo = confermaMezziInUsoAlSalvataggioLavoro({
            macchinaId: macchineScelte.macchinaId,
            attrezzoId: macchineScelte.attrezzoId,
            macchineList: macchineUnite,
            ctx: {
                lavori: state.lavoriList || [],
                attivita: state.attivitaList || [],
                escludiLavoroId: lavoroIdSalvataggio,
                macchinaIdCorrente: lavoroOriginaleIniziale?.macchinaId || null,
                attrezzoIdCorrente: lavoroOriginaleIniziale?.attrezzoId || null
            }
        });
        if (!okMezzo) return;
    }

    let lavoroSalvato = false;
    try {
        const { Timestamp, serverTimestamp, doc, collection, addDoc, updateDoc, getDoc, deleteField } = await import('../../services/firebase-service.js');
        
        // Se il lavoro era "da_pianificare" e ora ha tutti i campi necessari, passa automaticamente a "assegnato"
        const lavoroOriginale = lavoroOriginaleIniziale;
        const eraDaPianificare = lavoroOriginale?.stato === 'da_pianificare';
        
        // Verifica se la pianificazione è completa
        // Se Manodopera attivo: richiede caposquadra/operaio e terreno
        // Se Manodopera non attivo: richiede solo terreno
        const pianificazioneCompleta = state.hasManodoperaModule 
            ? ((tipoAssegnazione === 'squadra' && caposquadraId) || (tipoAssegnazione === 'autonomo' && operaioId)) && terrenoId
            : terrenoId;
        
        // Se era da_pianificare e ora è completo, passa automaticamente a "assegnato" (solo con Manodopera)
        // Senza Manodopera, stato forzato a in_corso per mostrarlo subito tra i lavori attivi
        let nuovoStato = state.hasManodoperaModule ? stato : 'in_corso';
        if (state.hasManodoperaModule && eraDaPianificare && pianificazioneCompleta && terrenoId) {
            nuovoStato = 'assegnato';
            showAlert('Pianificazione completata! Il lavoro è stato assegnato.', 'success');
        }

        const sospensionePlan = sospensioneFieldsForModificaSave({
            nuovoStato,
            statoPrecedente: lavoroOriginale?.stato || null,
            motivo: document.getElementById('lavoro-sospensione-motivo')?.value || '',
            note: document.getElementById('lavoro-sospensione-note')?.value || '',
            sospensioneCausaEsistente: lavoroOriginale?.sospensioneCausa || '',
            hasSospensioneIl: !!lavoroOriginale?.sospensioneIl
        });
        if (!sospensionePlan.ok) {
            showAlert(sospensionePlan.error, 'error');
            return;
        }
        
        // Leggi pianificazioneId se presente (per lavori di tipo Impianto)
        const pianificazioneId = document.getElementById('lavoro-pianificazione-impianto')?.value || null;
        
        const lavoroData = {
            nome,
            terrenoId,
            tipoLavoro,
            // Data locale a mezzogiorno (evita shift UTC che può far sparire lavori dai filtri giorno)
            dataInizio: Timestamp.fromDate(
                /^\d{4}-\d{2}-\d{2}$/.test(String(dataInizio))
                    ? new Date(`${dataInizio}T12:00:00`)
                    : new Date(dataInizio)
            ),
            durataPrevista,
            stato: nuovoStato,
            note: note || '',
            aggiornatoIl: serverTimestamp(),
            pianificazioneId: pianificazioneId || null // Collegamento a pianificazione impianto
        };
        const terrenoSalvataggio = trovaTerrenoPerId(state.terreniList, terrenoId);
        const { clienteIdPerSalvataggioLavoro } = await import('../../../shared/js/lavoro-conto-terzi.js');
        lavoroData.clienteId = clienteIdPerSalvataggioLavoro({
            terreno: terrenoSalvataggio || null,
            lavoroOriginale: lavoroOriginaleIniziale,
            preventivoClienteId: lavoroOriginaleIniziale && lavoroOriginaleIniziale.preventivoId
                ? (lavoroOriginaleIniziale.clienteId || null)
                : null
        });
        if (lavoroOriginaleIniziale && lavoroOriginaleIniziale.preventivoId) {
            lavoroData.preventivoId = lavoroOriginaleIniziale.preventivoId;
        }
        if (nuovoStato === 'completato') {
            lavoroData.completamentoParziale = false;
            lavoroData.percentualeCompletamento = 100;
            const okPerimetro = await chiediConfermaChiusuraSenzaPerimetro(
                [{
                    ...(lavoroOriginaleIniziale || {}),
                    terrenoId,
                    stato: 'completato',
                    statoPrecedente: lavoroOriginaleIniziale ? lavoroOriginaleIniziale.stato : '',
                    terrenoIdPrecedente: lavoroOriginaleIniziale ? lavoroOriginaleIniziale.terrenoId : terrenoId
                }],
                { tenantId: currentTenantId, db, terreniList: state.terreniList }
            );
            if (!okPerimetro) return;
        }
        Object.assign(lavoroData, campiVolumeIrrigazione({
            tipoLavoro,
            valore: volumeIrrigazioneValore,
            originale: lavoroOriginaleIniziale,
            eliminaCampo: deleteField
        }).campi);

        if (sospensionePlan.fields && sospensionePlan.fields.clearSospensione) {
            lavoroData.sospensioneCausa = deleteField();
            lavoroData.sospensioneIl = deleteField();
        } else if (sospensionePlan.fields) {
            lavoroData.sospensioneCausa = sospensionePlan.fields.sospensioneCausa;
            if (sospensionePlan.fields.writeSospensioneIl) {
                lavoroData.sospensioneIl = serverTimestamp();
            }
        }
        
        // Assegnazione flessibile: O caposquadra O operaio (non entrambi) - solo se Manodopera attivo
        if (state.hasManodoperaModule) {
            if (tipoAssegnazione === 'squadra') {
                lavoroData.caposquadraId = caposquadraId;
                lavoroData.operaioId = null;
            } else {
                lavoroData.operaioId = operaioId;
                lavoroData.caposquadraId = null;
            }
        } else {
            // Senza Manodopera: nessuna assegnazione
            lavoroData.caposquadraId = null;
            lavoroData.operaioId = null;
        }
        
        // Campi macchine (solo se modulo Parco Macchine attivo).
        // In modifica il fallback all'originale vale solo se l'utente non ha toccato il campo.
        if (state.hasParcoMacchineModule) {
            let macchinaId = macchineScelte.macchinaId;
            let attrezzoId = macchineScelte.attrezzoId;
            const operatoreMacchinaId = operatoreMacchinaIdPerSalvataggio({
                hasManodopera: state.hasManodoperaModule,
                tipoAssegnazione,
                operaioId,
                operaioIdPrecedente: lavoroOriginaleIniziale?.operaioId || null,
                operatoreMacchinaId: macchineScelte.operatoreMacchinaId,
                operatoreMacchinaIdPrecedente: lavoroOriginaleIniziale?.operatoreMacchinaId || null,
                operatoreToccato: macchineScelte.operatoreToccato,
                macchinaId,
                attrezzoId
            });
            
            lavoroData.macchinaId = macchinaId || null;
            lavoroData.attrezzoId = attrezzoId || null;
            lavoroData.operatoreMacchinaId = operatoreMacchinaId || null;
            
            // Gestisci stato macchine (aggiorna solo se macchina assegnata/rimossa)
            if (lavoroIdSalvataggio) {
                // Modifica: verifica se macchina è cambiata
                const lavoroEsistente = state.lavoriList.find(l => l.id === lavoroIdSalvataggio);
                if (lavoroEsistente) {
                    // Libera macchina vecchia se cambiata
                    if (lavoroEsistente.macchinaId && lavoroEsistente.macchinaId !== macchinaId) {
                        if (updateMacchinaStatoCallback) await updateMacchinaStatoCallback(lavoroEsistente.macchinaId, 'disponibile');
                    }
                    if (lavoroEsistente.attrezzoId && lavoroEsistente.attrezzoId !== attrezzoId) {
                        if (updateMacchinaStatoCallback) await updateMacchinaStatoCallback(lavoroEsistente.attrezzoId, 'disponibile');
                    }
                }
            }
            
            const statiCheLiberanoMacchine = ['completato', 'completato_da_approvare', 'annullato', 'in_standby', 'sospeso', 'rinviato'];
            const lavoroMetteMezzoInUso = nuovoStato === 'in_corso';

            if (macchinaId && lavoroMetteMezzoInUso) {
                if (updateMacchinaStatoCallback) await updateMacchinaStatoCallback(macchinaId, 'in_uso');
            }

            if (attrezzoId && lavoroMetteMezzoInUso) {
                if (updateMacchinaStatoCallback) await updateMacchinaStatoCallback(attrezzoId, 'in_uso');
            }

            if (!lavoroMetteMezzoInUso && !statiCheLiberanoMacchine.includes(nuovoStato)) {
                try {
                    const { liberaMacchineDaLavoro } = await import('../../services/lavoro-macchine-lifecycle.js');
                    await liberaMacchineDaLavoro(
                        { id: lavoroIdSalvataggio || null, macchinaId, attrezzoId },
                        { tenantId: currentTenantId, lavoriList: state.lavoriList }
                    );
                } catch (liberaErr) {
                    console.warn('[GESTIONE-LAVORI] Liberazione macchine se il lavoro non è in corso:', liberaErr);
                }
            }

            // Libera macchine se lavoro chiuso o in standby assenza
            if (statiCheLiberanoMacchine.includes(nuovoStato)) {
                if (macchinaId && updateMacchinaStatoCallback) {
                    await updateMacchinaStatoCallback(macchinaId, 'disponibile');
                }
                if (attrezzoId && updateMacchinaStatoCallback) {
                    await updateMacchinaStatoCallback(attrezzoId, 'disponibile');
                }
            }

            // Sospeso operativo: stessa liberazione di sospendiLavoro / Capo
            // (non libera una macchina ancora in uso su un altro lavoro in corso).
            if (nuovoStato === 'sospeso' && (macchinaId || attrezzoId)) {
                try {
                    const { liberaMacchineDaLavoro } = await import('../../services/lavoro-macchine-lifecycle.js');
                    await liberaMacchineDaLavoro(
                        { id: lavoroIdSalvataggio || null, macchinaId, attrezzoId },
                        { tenantId: currentTenantId, lavoriList: state.lavoriList }
                    );
                } catch (liberaErr) {
                    console.warn('[GESTIONE-LAVORI] Liberazione macchine dopo sospensione:', liberaErr);
                }
            }
        }

        const miscelaSalvata = await miscelaPrevistaPerSalvataggio(state, terrenoId, dataInizio, tipoLavoro, lavoroData.attrezzoId || null, {
            lavoroId: lavoroIdSalvataggio,
            lavoroOriginale: lavoroOriginaleIniziale,
            stato: nuovoStato
        });
        if (miscelaSalvata.annullato) return;
        if (!miscelaSalvata.conserva) {
            lavoroData.miscelaPrevista = miscelaSalvata.miscela;
            lavoroData.registroAvvisi = miscelaSalvata.avvisi;
            if (miscelaSalvata.conformita) {
                lavoroData.conformitaPianificazione = {
                    colore: miscelaSalvata.conformita.colore || null,
                    confermatoIl: miscelaSalvata.confermatoIl || null
                };
            }
        }

        // Opzione A: testo libero solo a modulo Trattamenti non effettivo (e tipo trattamento).
        // Con modulo attivo non si sovrascrive un eventuale testo storico.
        const prodottiUsatiEl = document.getElementById('lavoro-prodotti-usati');
        const prodottiUsatiSection = document.getElementById('lavoro-prodotti-usati-section');
        const prodottiUsatiEditabile = prodottiUsatiSection
            && prodottiUsatiSection.style.display !== 'none'
            && prodottiUsatiEl
            && !prodottiUsatiEl.readOnly;
        if (prodottiUsatiEditabile) {
            lavoroData.prodottiUsatiTesto = String(prodottiUsatiEl.value || '').trim() || null;
        }

        if (lavoroIdSalvataggio && lavoroSalvatoSenzaModifiche(lavoroOriginaleIniziale, lavoroData, dataInizio)) {
            rilasciaSalvataggioLavoro();
            showAlert('Nessuna modifica da salvare', 'info');
            chiudiModaleLavoroSeSessione(sessioneSalvataggio, closeLavoroModalCallback);
            return;
        }

        let nuovoLavoroId = lavoroIdSalvataggio;
        let lavoroEraCompletato = false;
        
        if (lavoroIdSalvataggio) {
            // Modifica lavoro esistente
            const lavoroOriginale = state.lavoriList.find(l => l.id === lavoroIdSalvataggio);
            lavoroEraCompletato = lavoroOriginale?.stato === 'completato';
            
            lavoroData.aggiornatoIl = serverTimestamp();
            
            if (lavoroData.stato === 'completato' && !lavoroEraCompletato) {
                lavoroData.chiusuraMagazzino = 'in_corso';
            }
            await updateDoc(doc(db, 'tenants', currentTenantId, 'lavori', lavoroIdSalvataggio), lavoroData);
            lavoroSalvato = true;

            let scaricoAvvisatoModifica = false;
            if (lavoroData.stato === 'completato' && !lavoroEraCompletato) {
                iniziaAttesaChiusuraLavoro();
                let scarico;
                try {
                scarico = await eseguiScaricoMagazzinoLavoro({ ...lavoroOriginale, ...lavoroData }, lavoroIdSalvataggio, {
                    origine: 'modificaLavoro',
                    tenantId: currentTenantId,
                    db,
                    isParziale: chiusuraRipresaParziale({}, { ...lavoroOriginale, ...lavoroData })
                });
                scaricoAvvisatoModifica = avvisaSeScaricoMagazzinoNonRiuscito(scarico.esito, scarico.err);
                if (scarico.chiusuraOrigine && scarico.chiusuraOrigine.updated) {
                    await aggiornaPadreInListaDopoRipresa(state.lavoriList, scarico.chiusuraOrigine);
                    if (avvisaSeScaricoMagazzinoNonRiuscito(scarico.chiusuraOrigine.scaricoMagazzino)) {
                        scaricoAvvisatoModifica = true;
                    }
                } else if (scarico.chiusuraOrigine && !scarico.chiusuraOrigine.updated
                    && scarico.chiusuraOrigine.reason
                    && scarico.chiusuraOrigine.reason !== 'origine_non_eligible') {
                    showAlert(messaggioChiusuraPadreRipresaNonRiuscita(scarico.chiusuraOrigine), 'warning');
                    scaricoAvvisatoModifica = true;
                }
                } finally {
                    fineAttesaChiusuraLavoro();
                }
            }
            if (lavoroEraCompletato && lavoroData.stato !== 'completato') {
                const storno = await eseguiStornoMagazzinoLavoro(lavoroIdSalvataggio, lavoroOriginale);
                if (storno.err) {
                    showAlert('Lavoro riaperto, ma non sono riuscito a stornare i movimenti di magazzino. Controlla le giacenze.', 'warning');
                } else {
                    showAlert(messaggioStornoScaricoRiapertura(storno.esito && storno.esito.stornati), 'info');
                }
            } else if (!scaricoAvvisatoModifica) {
                showAlert('Lavoro modificato con successo!', 'success');
            }
            chiudiModaleLavoroSeSessione(sessioneSalvataggio, closeLavoroModalCallback);
            ricaricaLavoriSenzaAttendere(loadLavoriCallback, sessioneSalvataggio);

            void (async () => {
            // Allineamento registri vigneto collegati (mai cancellare storico)
            try {
                const { hasModuleAccess } = await import('../../../core/services/tenant-service.js');
                const hasVignetoModule = await hasModuleAccess('vigneto');
                
                if (hasVignetoModule) {
                    const {
                        decidiAllineamentoRegistriDopoModifica,
                        motivoNessunAllineamentoRegistri
                    } = await import('../../../core/services/lavoro-registri-allineamento.js');
                    const { getTerreno } = await import('../../../core/services/terreni-service.js');
                    const terrenoNuovoId = lavoroData.terrenoId;
                    const terrenoNuovo = terrenoNuovoId ? await getTerreno(terrenoNuovoId) : null;
                    let terrenoOriginale = null;
                    if (lavoroOriginale?.terrenoId) {
                        terrenoOriginale = await getTerreno(lavoroOriginale.terrenoId);
                    }
                    const baseDecisione = {
                        lavoroOriginale,
                        lavoroData,
                        terrenoOriginale,
                        terrenoNuovo,
                        ambito: 'vigneto'
                    };

                    const { findVendemmiaByLavoroId, updateVendemmia, syncVendemmiaFromLavoro } = await import('../../../modules/vigneto/services/vendemmia-service.js');
                    const vendemmiaCollegata = await findVendemmiaByLavoroId(lavoroIdSalvataggio);
                    if (vendemmiaCollegata) {
                        const azioneV = decidiAllineamentoRegistriDopoModifica({
                            ...baseDecisione,
                            registro: 'vendemmia'
                        });
                        if (azioneV === 'scollega') {
                            console.info('[GESTIONE-LAVORI] Scollego vendemmia collegata (lavoroId: null)');
                            await updateVendemmia(vendemmiaCollegata.vignetoId, vendemmiaCollegata.vendemmiaId, {
                                lavoroId: null
                            });
                        } else if (azioneV === 'sync') {
                            console.info('[GESTIONE-LAVORI] Sincronizzo vendemmia collegata');
                            await syncVendemmiaFromLavoro(lavoroIdSalvataggio);
                        } else {
                            console.info(
                                '[GESTIONE-LAVORI] Vendemmia:',
                                motivoNessunAllineamentoRegistri(baseDecisione)
                            );
                        }
                    }

                    const { findPotaturaByLavoroId, updatePotatura, syncPotaturaFromLavoro } = await import('../../../modules/vigneto/services/potatura-vigneto-service.js');
                    const {
                        findTrattamentoByLavoroId,
                        updateTrattamento,
                        syncTrattamentoFromLavoro,
                        getCodiceCategoriaModuloTrattamentiColtura
                    } = await import('../../../modules/vigneto/services/trattamenti-vigneto-service.js');
                    const potaturaV = await findPotaturaByLavoroId(lavoroIdSalvataggio);
                    const trattamentoV = await findTrattamentoByLavoroId(lavoroIdSalvataggio);
                    if (potaturaV) {
                        const azioneP = decidiAllineamentoRegistriDopoModifica({
                            ...baseDecisione,
                            registro: 'potatura'
                        });
                        if (azioneP === 'scollega') {
                            console.info('[GESTIONE-LAVORI] Scollego potatura collegata (lavoroId: null)');
                            await updatePotatura(potaturaV.vignetoId, potaturaV.potaturaId, { lavoroId: null });
                        } else if (azioneP === 'sync') {
                            await syncPotaturaFromLavoro(lavoroIdSalvataggio);
                        } else {
                            console.info(
                                '[GESTIONE-LAVORI] Potatura:',
                                motivoNessunAllineamentoRegistri(baseDecisione)
                            );
                        }
                    }
                    if (trattamentoV) {
                        const allineamento = await valutaAllineamentoTrattamentoCollegato(
                            lavoroData.tipoLavoro || (lavoroOriginale && lavoroOriginale.tipoLavoro) || '',
                            getCodiceCategoriaModuloTrattamentiColtura
                        );
                        if (allineamento.salta) {
                            console.info('[GESTIONE-LAVORI] Trattamento: modulo non attivo, record esistente non sincronizzato né scollegato');
                        } else {
                        const azioneT = decidiAllineamentoRegistriDopoModifica({
                            ...baseDecisione,
                            registro: 'trattamento'
                        });
                        if (azioneT === 'scollega') {
                            console.info('[GESTIONE-LAVORI] Scollego trattamento collegato (lavoroId: null)');
                            await updateTrattamento(trattamentoV.vignetoId, trattamentoV.trattamentoId, { lavoroId: null });
                        } else if (azioneT === 'sync') {
                            await syncTrattamentoFromLavoro(lavoroIdSalvataggio);
                        } else {
                            console.info(
                                '[GESTIONE-LAVORI] Trattamento:',
                                motivoNessunAllineamentoRegistri(baseDecisione)
                            );
                        }
                        }
                    }
                }
            } catch (error) {
                console.warn('[GESTIONE-LAVORI] Errore gestione vendemmia collegata:', error);
                // Non blocchiamo l'operazione principale
            }
            
            })().catch((err) => console.warn('[GESTIONE-LAVORI] allineamento vendemmia/potatura', err));

            const idxSalvato = state.lavoriList.findIndex((l) => l.id === lavoroIdSalvataggio);
            if (idxSalvato >= 0) {
                state.lavoriList[idxSalvato] = {
                    ...state.lavoriList[idxSalvato],
                    ...lavoroData,
                    id: lavoroIdSalvataggio,
                    dataInizio: lavoroData.dataInizio?.toDate
                        ? lavoroData.dataInizio.toDate()
                        : state.lavoriList[idxSalvato].dataInizio
                };
                updateState({ lavoriList: [...state.lavoriList] });
            }

            void (async () => {
            if (lavoroData.stato === 'completato' && !lavoroEraCompletato) {
                try {
                    const { hasModuleAccess } = await import('../../../core/services/tenant-service.js');
                    const hasVmModule = await hasModuleAccess('vendemmiaMeccanica');
                    if (hasVmModule) {
                        const { syncLavoroCompletatoToPianoStagione } = await import('../../../modules/vendemmia-meccanica/services/lavoro-piano-sync-service.js');
                        await syncLavoroCompletatoToPianoStagione(
                            { ...lavoroOriginale, ...lavoroData, id: lavoroIdSalvataggio },
                            { hasVmModule: true, tenantId: currentTenantId }
                        );
                    }
                } catch (syncErr) {
                    console.warn('[GESTIONE-LAVORI] Sync piano stagione VM:', syncErr);
                }
            }
            })().catch((err) => console.warn('[GESTIONE-LAVORI] aggiornamenti dopo la modifica', err));

        } else {
            // Crea nuovo lavoro
            lavoroData.creatoDa = currentUserData.id;
            lavoroData.creatoIl = serverTimestamp();
            
            if (lavoroData.stato === 'completato') {
                lavoroData.chiusuraMagazzino = 'in_corso';
            }
            const nuovoLavoroRef = await addDoc(collection(db, 'tenants', currentTenantId, 'lavori'), lavoroData);
            nuovoLavoroId = nuovoLavoroRef.id;
            lavoroSalvato = true;
            let scaricoAvvisatoCreazione = false;
            if (lavoroData.stato === 'completato') {
                iniziaAttesaChiusuraLavoro();
                try {
                    const scarico = await eseguiScaricoMagazzinoLavoro({ ...lavoroData, id: nuovoLavoroId }, nuovoLavoroId);
                    scaricoAvvisatoCreazione = avvisaSeScaricoMagazzinoNonRiuscito(scarico.esito, scarico.err);
                } finally {
                    fineAttesaChiusuraLavoro();
                }
            }
            if (!scaricoAvvisatoCreazione) showAlert('Lavoro creato con successo!', 'success');
            chiudiModaleLavoroSeSessione(sessioneSalvataggio, closeLavoroModalCallback);
            ricaricaLavoriSenzaAttendere(loadLavoriCallback, sessioneSalvataggio);
            
            // Se è un lavoro di tipo "Impianto Nuovo Vigneto" con pianificazione, crea anche il vigneto
            if (tipoLavoro.includes('Impianto Nuovo Vigneto') && pianificazioneId) {
                void creaVignetoDaLavoro(nuovoLavoroId, pianificazioneId, terrenoId, currentTenantId, db).catch((error) => {
                    console.warn('[GESTIONE-LAVORI] creazione vigneto da lavoro', error);
                    showAlert('Lavoro creato ma errore nella creazione del vigneto: ' + error.message, 'warning');
                });
            }
            if (tipoLavoro.includes('Impianto Nuovo Frutteto') && pianificazioneId) {
                void creaFruttetoDaLavoro(nuovoLavoroId, pianificazioneId, terrenoId, currentTenantId, db).catch((error) => {
                    console.warn('[GESTIONE-LAVORI] creazione frutteto da lavoro', error);
                    showAlert('Lavoro creato ma errore nella creazione del frutteto: ' + error.message, 'warning');
                });
            }
        }
        
        const lavoroCompletatoOra = nuovoStato === 'completato';
        void (async () => {
        // Genera voce diario automatica se lavoro conto terzi completato
        if (lavoroCompletatoOra && !lavoroEraCompletato && lavoroData.clienteId && generaVoceDiarioContoTerziCallback) {
            // Carica dati completi del lavoro appena salvato
            const lavoroCompletatoDoc = await getDoc(doc(db, 'tenants', currentTenantId, 'lavori', nuovoLavoroId));
            if (lavoroCompletatoDoc.exists()) {
                const lavoroCompletatoData = { id: nuovoLavoroId, ...lavoroCompletatoDoc.data() };
                await generaVoceDiarioContoTerziCallback(nuovoLavoroId, lavoroCompletatoData, null);
            }
        }
        
        // Rilevamento automatico vendemmia: crea vendemmia se lavoro è di tipo vendemmia su terreno VITE
        if (lavoroData.terrenoId && lavoroData.tipoLavoro) {
            try {
                const tipoLavoro = lavoroData.tipoLavoro || '';
                console.log('[GESTIONE-LAVORI] Verifica rilevamento vendemmia:', {
                    tipoLavoro,
                    terrenoId: lavoroData.terrenoId,
                    nuovoLavoroId: nuovoLavoroId || lavoroIdSalvataggio
                });
                
                if (tipoLavoro.toLowerCase().includes('vendemmia')) {
                    console.log('[GESTIONE-LAVORI] ✓ Rilevato lavoro vendemmia, verifica terreno VITE...');
                    
                    const { hasModuleAccess } = await import('../../../core/services/tenant-service.js');
                    const hasVignetoModule = await hasModuleAccess('vigneto');
                    console.log('[GESTIONE-LAVORI] Modulo vigneto attivo?', hasVignetoModule);
                    
                    if (hasVignetoModule) {
                        // Carica terreno per verificare coltura
                        const { getTerreno } = await import('../../../core/services/terreni-service.js');
                        const terreno = await getTerreno(lavoroData.terrenoId);
                        console.log('[GESTIONE-LAVORI] Terreno caricato:', terreno ? { id: terreno.id, nome: terreno.nome, coltura: terreno.coltura } : 'non trovato');
                        
                        if (terreno && terreno.coltura && terreno.coltura.toLowerCase().includes('vite')) {
                            console.log('[GESTIONE-LAVORI] ✓ Terreno VITE confermato (coltura:', terreno.coltura, '), creo vendemmia automatica...');
                            
                            const lavoroIdPerVendemmia = nuovoLavoroId || lavoroIdSalvataggio;
                            console.log('[GESTIONE-LAVORI] ID lavoro per vendemmia:', lavoroIdPerVendemmia);
                            
                            const { createVendemmiaFromLavoro } = await import('../../../modules/vigneto/services/vendemmia-service.js');
                            const vendemmiaId = await createVendemmiaFromLavoro(lavoroIdPerVendemmia);
                            
                            if (vendemmiaId) {
                                console.log('[GESTIONE-LAVORI] ✓✓✓ Vendemmia creata automaticamente:', vendemmiaId);
                            } else {
                                console.warn('[GESTIONE-LAVORI] ⚠ Vendemmia non creata (vigneto non trovato?)');
                            }
                        } else {
                            console.log('[GESTIONE-LAVORI] Terreno non è VITE:', terreno?.coltura);
                        }
                    } else {
                        console.log('[GESTIONE-LAVORI] Modulo vigneto non attivo, skip rilevamento vendemmia');
                    }
                } else {
                    console.log('[GESTIONE-LAVORI] Tipo lavoro non è vendemmia:', tipoLavoro);
                }

                // Rilevamento automatico raccolta frutta: crea raccolta se lavoro tipo "Raccolta" su terreno Frutteto
                if (tipoLavoro.toLowerCase().includes('raccolta') && lavoroData.terrenoId) {
                    try {
                        const { hasModuleAccess } = await import('../../../core/services/tenant-service.js');
                        const { mapColturaToCategoria } = await import('../../../core/js/attivita-utils.js');
                        const hasFruttetoModule = await hasModuleAccess('frutteto');
                        if (hasFruttetoModule) {
                            const { getTerreno } = await import('../../../core/services/terreni-service.js');
                            const terrenoR = await getTerreno(lavoroData.terrenoId);
                            if (terrenoR && mapColturaToCategoria(terrenoR.coltura || '') === 'Frutteto') {
                                const lavoroIdPerRaccolta = nuovoLavoroId || lavoroIdSalvataggio;
                                const { createRaccoltaFromLavoro } = await import('../../../modules/frutteto/services/raccolta-frutta-service.js');
                                const result = await createRaccoltaFromLavoro(lavoroIdPerRaccolta);
                                if (result && result.raccoltaId && result.fruttetoId) {
                                    console.log('[GESTIONE-LAVORI] Raccolta frutta creata automaticamente:', result.raccoltaId);
                                    const url = '../../modules/frutteto/views/raccolta-frutta-standalone.html?fruttetoId=' + encodeURIComponent(result.fruttetoId) + '&raccoltaId=' + encodeURIComponent(result.raccoltaId) + '&openModal=1';
                                    window.location.href = url;
                                    return;
                                }
                            }
                        }
                    } catch (error) {
                        console.error('[GESTIONE-LAVORI] Errore rilevamento automatico raccolta frutta:', error);
                    }
                }
                // Rilevamento automatico potatura/trattamenti vigneto, frutteto, seminativo, orticole
                try {
                    const lavoroIdPerDet = nuovoLavoroId || lavoroIdSalvataggio;
                    if (lavoroIdPerDet && lavoroData.terrenoId) {
                        const { hasModuleAccess } = await import('../../../core/services/tenant-service.js');
                        if (await hasModuleAccess('vigneto')) {
                            const { createPotaturaFromLavoro } = await import('../../../modules/vigneto/services/potatura-vigneto-service.js');
                            const { createTrattamentoFromLavoro } = await import('../../../modules/vigneto/services/trattamenti-vigneto-service.js');
                            await createPotaturaFromLavoro(lavoroIdPerDet);
                            await createTrattamentoFromLavoro(lavoroIdPerDet);
                        }
                        if (await hasModuleAccess('frutteto')) {
                            const { createPotaturaFromLavoro } = await import('../../../modules/frutteto/services/potatura-frutteto-service.js');
                            const { createTrattamentoFromLavoro } = await import('../../../modules/frutteto/services/trattamenti-frutteto-service.js');
                            await createPotaturaFromLavoro(lavoroIdPerDet);
                            await createTrattamentoFromLavoro(lavoroIdPerDet);
                        }
                        if (await hasModuleAccess('seminativo')) {
                            const { createTrattamentoFromLavoro } = await import('../../../modules/seminativo/services/trattamenti-service.js');
                            await createTrattamentoFromLavoro(lavoroIdPerDet);
                        }
                        if (await hasModuleAccess('orticole')) {
                            const { createTrattamentoFromLavoro } = await import('../../../modules/orticole/services/trattamenti-service.js');
                            await createTrattamentoFromLavoro(lavoroIdPerDet);
                        }
                    }
                } catch (error) {
                    console.warn('[GESTIONE-LAVORI] Errore rilevamento potatura/trattamenti:', error);
                }
            } catch (error) {
                console.error('[GESTIONE-LAVORI] Errore rilevamento automatico vendemmia:', error);
                console.error('[GESTIONE-LAVORI] Stack:', error.stack);
                // Non blocchiamo l'operazione principale
            }
        } else {
            console.log('[GESTIONE-LAVORI] Skip rilevamento vendemmia:', {
                hasTerrenoId: !!lavoroData.terrenoId,
                hasTipoLavoro: !!lavoroData.tipoLavoro
            });
        }
        
        // Aggiorna vigneti se modulo Vigneto attivo e lavoro completato
        if (lavoroCompletatoOra && !lavoroEraCompletato && lavoroData.terrenoId) {
            try {
                const { hasModuleAccess } = await import('../../../core/services/tenant-service.js');
                const hasVignetoModule = await hasModuleAccess('vigneto');
                
                if (hasVignetoModule) {
                    const { aggiornaVignetiDaTerreno } = await import('../../../modules/vigneto/services/lavori-vigneto-service.js');
                    const annoLavoro = lavoroData.dataInizio?.toDate 
                        ? lavoroData.dataInizio.toDate().getFullYear() 
                        : (lavoroData.dataInizio instanceof Date 
                            ? lavoroData.dataInizio.getFullYear() 
                            : new Date().getFullYear());
                    await aggiornaVignetiDaTerreno(lavoroData.terrenoId, annoLavoro);
                }
            } catch (error) {
                console.warn('[GESTIONE-LAVORI] Errore aggiornamento vigneti:', error);
            }
        }
        })().catch((err) => console.warn('[GESTIONE-LAVORI] aggiornamenti dopo il salvataggio', err));

        if (!state.hasManodoperaModule && sessioneSalvataggio === lavoroModalSessione) {
            const filterStatoEl = document.getElementById('filter-stato');
            if (filterStatoEl) filterStatoEl.value = '';
        }
    } catch (error) {
        console.error('Errore salvataggio lavoro:', error);
        const motivo = (error && error.message) ? error.message : 'Non sono riuscito a salvare il lavoro.';
        console.warn('[GESTIONE-LAVORI] salvataggio interrotto:', motivo);
        showAlert(`Errore: ${motivo}`, 'error');
        rilasciaSalvataggioLavoro();
    } finally {
        rilasciaSalvataggioLavoro();
        if (lavoroSalvato) chiudiModaleLavoroSeSessione(sessioneSalvataggio, closeLavoroModalCallback);
    }
}

/**
 * Completa un lavoro aperto dalla riga, senza passare da Modifica → Stato.
 */
export async function completaLavoroRapido(
    lavoroId,
    lavoriList,
    currentTenantId,
    db,
    currentUserData,
    loadLavoriCallback
) {
    const lavoro = (lavoriList || []).find((l) => l.id === lavoroId);
    if (!lavoro) {
        showAlert('Lavoro non trovato', 'error');
        return;
    }
    if (lavoro.stato === 'completato' || lavoro.stato === 'annullato') {
        showAlert('Questo lavoro è già chiuso.', 'error');
        return;
    }
    const conferma = confirm(`Segnare come completato il lavoro «${lavoro.nome || ''}»?`);
    if (!conferma) return;
    const okPerimetro = await chiediConfermaChiusuraSenzaPerimetro(
        [{ ...lavoro, statoPrecedente: lavoro.stato }],
        { tenantId: currentTenantId, db }
    );
    if (!okPerimetro) return;
    return conAttesaChiusuraLavoro(async () => {
    try {
        const { doc, getDoc, updateDoc, serverTimestamp } = await import('../../services/firebase-service.js');
        const lavoroRef = doc(db, 'tenants', currentTenantId, 'lavori', lavoroId);
        let superficieTotale = 0;
        if (lavoro.terrenoId) {
            const terrenoDoc = await getDoc(doc(db, 'tenants', currentTenantId, 'terreni', lavoro.terrenoId));
            const terreno = terrenoDoc.exists() ? terrenoDoc.data() : null;
            superficieTotale = terreno?.superficie || 0;
        }
        if (!(Number(superficieTotale) > 0)) {
            superficieTotale = Number(lavoro.superficie) || Number(lavoro.superficieTotaleLavorata) || 0;
        }
        const patchRipresa = await patchChiusuraSenzaCorrompereRipresa(lavoro, superficieTotale);
        const patch = {
            stato: 'completato',
            percentualeCompletamento: 100,
            completamentoParziale: false,
            chiusuraMagazzino: 'in_corso',
            ...patchRipresa,
            completatoIl: serverTimestamp(),
            aggiornatoIl: serverTimestamp(),
            completatoDa: currentUserData && (currentUserData.id || currentUserData.uid) || null
        };
        await updateDoc(lavoroRef, patch);
        let scaricoAvvisato = false;
        try {
            const scarico = await eseguiScaricoMagazzinoLavoro({ ...lavoro, ...patch, id: lavoroId }, lavoroId, {
                origine: 'completaLavoroRapido',
                tenantId: currentTenantId,
                db,
                isParziale: false
            });
            scaricoAvvisato = avvisaSeScaricoMagazzinoNonRiuscito(scarico.esito, scarico.err);
            if (scarico.chiusuraOrigine && scarico.chiusuraOrigine.updated) {
                await aggiornaPadreInListaDopoRipresa(lavoriList, scarico.chiusuraOrigine);
                if (avvisaSeScaricoMagazzinoNonRiuscito(scarico.chiusuraOrigine.scaricoMagazzino)) {
                    scaricoAvvisato = true;
                }
            } else if (scarico.chiusuraOrigine && !scarico.chiusuraOrigine.updated
                && scarico.chiusuraOrigine.reason
                && scarico.chiusuraOrigine.reason !== 'origine_non_eligible') {
                showAlert(messaggioChiusuraPadreRipresaNonRiuscita(scarico.chiusuraOrigine), 'warning');
                scaricoAvvisato = true;
            }
            if (lavoro.ripresaDaLavoroId) {
                try {
                    await updateDoc(lavoroRef, { superficieRimanente: 0, aggiornatoIl: serverTimestamp() });
                    lavoro.superficieRimanente = 0;
                } catch (rimErr) {
                    console.warn('[GESTIONE-LAVORI] Azzeramento rimanenza ripresa dopo scarico:', rimErr);
                }
            }
        } catch (scaricoErr) {
            console.warn('[GESTIONE-LAVORI] Scarico magazzino trattamento:', scaricoErr);
            scaricoAvvisato = avvisaSeScaricoMagazzinoNonRiuscito(null, scaricoErr);
        }
        lavoro.stato = 'completato';
        lavoro.percentualeCompletamento = 100;
        lavoro.completamentoParziale = false;
        lavoro.chiusuraMagazzino = null;
        if (patch.superficieTotaleLavorata != null) lavoro.superficieTotaleLavorata = patch.superficieTotaleLavorata;
        if (patch.superficieRimanente != null) lavoro.superficieRimanente = patch.superficieRimanente;
        if (patch.superficieRipresaHa != null) lavoro.superficieRipresaHa = patch.superficieRipresaHa;
        try {
            const { liberaMacchineDaLavoro } = await import('../../services/lavoro-macchine-lifecycle.js');
            await liberaMacchineDaLavoro(
                { id: lavoroId, macchinaId: lavoro.macchinaId, attrezzoId: lavoro.attrezzoId },
                { tenantId: currentTenantId, lavoriList }
            );
        } catch (liberaErr) {
            console.warn('[GESTIONE-LAVORI] Liberazione macchine dopo completamento rapido:', liberaErr);
        }
        if (!scaricoAvvisato) showAlert('Lavoro completato.', 'success');
        if (loadLavoriCallback) await loadLavoriCallback();
        if (typeof window !== 'undefined' && typeof window.applyFilters === 'function') {
            window.applyFilters();
        }
    } catch (error) {
        console.error('Errore completamento lavoro:', error);
        showAlert(`Errore: ${error.message}`, 'error');
    }
    });
}
/**
 * Gestione Macchine Events - Event handlers per modal e form
 * 
 * @module core/admin/js/gestione-macchine-events
 */

// ============================================
// IMPORTS
// ============================================
import { showAlert, escapeHtml } from './gestione-macchine-utils.js';
import { formatDateTimeItalianReadable } from '../../js/date-format-it.js';
import { formatEuroIt } from '../../../shared/js/formato-quantita.js';
import { isTipoFlotta } from '../../../modules/parco-macchine/lib/macchine-tipo-utils.js';
import { chiaveBadgeStatoGuasto } from '../../services/guasto-stati.js';
import { ordinaGuastiPerSegnalazione, statoMacchinaMostrato, idMezziCoinvolti } from '../../services/guasto-ripristino.js';
import { isGuastoAttivo } from '../../services/guasto-stati.js';
import { stimaCostoOrario } from '../../services/stima-costo-orario.js';
import { buildStoricoCostoOraOnChange } from '../../services/tariffa-macchina.js';
import { campiFase3TrattamentiVisibiliAsync } from '../../../shared/js/modulo-trattamenti-gate.js';
import {
    suggerisciScadenzaTaratura,
    campiTaraturaPerSalvataggio
} from '../../../modules/parco-macchine/lib/macchina-taratura.js';

function dateInputValue(val) {
    if (!val) return '';
    const d = val.toDate ? val.toDate() : new Date(val);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().split('T')[0];
}

async function applicaVisibilitaControlloFunzionale() {
    const gruppo = document.getElementById('macchina-controllo-funzionale-group');
    if (!gruppo) return false;
    const visibile = await campiFase3TrattamentiVisibiliAsync();
    if (visibile) gruppo.removeAttribute('hidden');
    else gruppo.setAttribute('hidden', '');
    return visibile;
}

function aggiornaSuggerimentoScadenzaTaratura() {
    const box = document.getElementById('macchina-scadenza-taratura-suggerimento');
    const proposta = document.getElementById('macchina-scadenza-taratura-proposta');
    const scadenza = document.getElementById('macchina-scadenza-taratura');
    const controllo = document.getElementById('macchina-data-controllo-funzionale');
    if (!box || !scadenza || !controllo) return;
    const iso = scadenza.value ? '' : suggerisciScadenzaTaratura(controllo.value);
    if (!iso) {
        box.setAttribute('hidden', '');
        box.dataset.iso = '';
        return;
    }
    const [anno, mese, giorno] = iso.split('-');
    if (proposta) proposta.textContent = `${giorno}/${mese}/${anno}`;
    box.dataset.iso = iso;
    box.removeAttribute('hidden');
}

function collegaSuggerimentoScadenzaTaratura() {
    const gruppo = document.getElementById('macchina-controllo-funzionale-group');
    if (!gruppo || gruppo.dataset.suggerimentoCollegato === '1') return;
    gruppo.dataset.suggerimentoCollegato = '1';
    document.getElementById('macchina-data-controllo-funzionale')
        ?.addEventListener('input', aggiornaSuggerimentoScadenzaTaratura);
    document.getElementById('macchina-scadenza-taratura')
        ?.addEventListener('input', aggiornaSuggerimentoScadenzaTaratura);
    document.getElementById('macchina-scadenza-taratura-usa')?.addEventListener('click', () => {
        const box = document.getElementById('macchina-scadenza-taratura-suggerimento');
        const scadenza = document.getElementById('macchina-scadenza-taratura');
        if (box && scadenza && box.dataset.iso) scadenza.value = box.dataset.iso;
        aggiornaSuggerimentoScadenzaTaratura();
    });
}

function oggiIsoLocale() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

/** Costo orario originale della macchina aperta in modifica (per storico tariffe). */
let costoOraOriginale = null;
/** Ultima stima calcolata nel pannello. */
let ultimaStimaCostoOra = null;
/** True se l'ultima stima includeva il gasolio. */
let ultimaStimaIncludeGasolio = false;

function syncCostoOraValidoDalVisibility() {
    const gruppo = document.getElementById('gruppo-costo-ora-valido-dal');
    const input = document.getElementById('macchina-costo-ora');
    const dataInput = document.getElementById('macchina-costo-ora-valido-dal');
    if (!gruppo || !input) return;
    const raw = input.value;
    const nuovo = raw === '' || raw == null ? null : parseFloat(raw);
    const changed =
        (costoOraOriginale == null && nuovo != null && !Number.isNaN(nuovo)) ||
        (costoOraOriginale != null && (nuovo == null || Number.isNaN(nuovo) || Number(nuovo) !== Number(costoOraOriginale)));
    const editing = !!(document.getElementById('macchina-id')?.value);
    // Mostra anche se si svuota la tariffa (serve la data da cui manca).
    const show = editing && changed && costoOraOriginale != null;
    gruppo.style.display = show ? 'block' : 'none';
    if (show && dataInput && !dataInput.value) dataInput.value = oggiIsoLocale();
}

function syncStimaGasolioVisibility() {
    const isTrattore = document.getElementById('tipo-trattore')?.checked || false;
    const row = document.getElementById('stima-gasolio-row');
    const avviso = document.getElementById('stima-gasolio-avviso');
    if (row) row.style.display = isTrattore ? 'grid' : 'none';
    if (avviso) avviso.style.display = isTrattore ? 'block' : 'none';
    if (!isTrattore) {
        const litri = document.getElementById('stima-litri-ora');
        const prezzo = document.getElementById('stima-prezzo-litro');
        if (litri) litri.value = '';
        if (prezzo) prezzo.value = '';
    }
}

/**
 * Setup aiuto costo orario + pannello stima + data validità tariffa.
 */
export function setupCostoOraAiuto() {
    const costoInput = document.getElementById('macchina-costo-ora');
    if (costoInput) {
        costoInput.addEventListener('input', syncCostoOraValidoDalVisibility);
        costoInput.addEventListener('change', syncCostoOraValidoDalVisibility);
    }

    const tipoTrattore = document.getElementById('tipo-trattore');
    const tipoAttrezzo = document.getElementById('tipo-attrezzo');
    const tipoFlotta = document.getElementById('tipo-flotta');
    [tipoTrattore, tipoAttrezzo, tipoFlotta].forEach((el) => {
        if (el) el.addEventListener('change', syncStimaGasolioVisibility);
    });

    const btnToggle = document.getElementById('btn-stima-costo-ora');
    const pannello = document.getElementById('pannello-stima-costo-ora');
    if (btnToggle && pannello) {
        btnToggle.addEventListener('click', () => {
            const open = pannello.style.display !== 'none';
            pannello.style.display = open ? 'none' : 'block';
            if (!open) syncStimaGasolioVisibility();
        });
    }

    const btnCalcola = document.getElementById('btn-calcola-stima-costo-ora');
    if (btnCalcola) {
        btnCalcola.addEventListener('click', () => {
            const errEl = document.getElementById('stima-costo-ora-errore');
            const risEl = document.getElementById('stima-costo-ora-risultato');
            const usaBtn = document.getElementById('btn-usa-stima-costo-ora');
            const r = stimaCostoOrario({
                prezzo: document.getElementById('stima-prezzo')?.value,
                anniUso: document.getElementById('stima-anni')?.value,
                oreAnno: document.getElementById('stima-ore-anno')?.value,
                manutenzioneAnno: document.getElementById('stima-manutenzione')?.value,
                litriOra: document.getElementById('stima-litri-ora')?.value,
                prezzoLitro: document.getElementById('stima-prezzo-litro')?.value
            });
            if (!r.ok) {
                ultimaStimaCostoOra = null;
                if (errEl) {
                    errEl.style.display = 'block';
                    errEl.textContent = r.errore;
                }
                if (risEl) risEl.style.display = 'none';
                if (usaBtn) usaBtn.style.display = 'none';
                return;
            }
            ultimaStimaCostoOra = r.stima;
            const litriOra = document.getElementById('stima-litri-ora')?.value;
            const prezzoLitro = document.getElementById('stima-prezzo-litro')?.value;
            ultimaStimaIncludeGasolio = (litriOra != null && String(litriOra).trim() !== '')
                || (prezzoLitro != null && String(prezzoLitro).trim() !== '');
            if (errEl) errEl.style.display = 'none';
            if (risEl) {
                risEl.style.display = 'inline';
                risEl.textContent = `Stima: ${r.stima.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €/ora`;
            }
            if (usaBtn) usaBtn.style.display = 'inline-block';
        });
    }

    const btnUsa = document.getElementById('btn-usa-stima-costo-ora');
    if (btnUsa) {
        btnUsa.addEventListener('click', () => {
            if (ultimaStimaCostoOra == null || !costoInput) return;
            costoInput.value = String(ultimaStimaCostoOra);
            const selCarb = document.getElementById('macchina-costo-ora-carburante');
            if (selCarb) selCarb.value = ultimaStimaIncludeGasolio ? 'si' : 'no';
            syncCostoOraValidoDalVisibility();
        });
    }
}

// ============================================
// FUNZIONI SETUP HANDLERS
// ============================================

/**
 * Setup form dinamico (mostra/nascondi campi in base a trattore/attrezzo)
 * @param {Function} populateSottocategorieCallback - Callback per popolare sottocategorie
 * @param {Function} filterMacchineCallback - Callback per filtrare macchine
 */
export function setupFormDinamico(populateSottocategorieCallback, filterMacchineCallback) {
    const tipoTrattore = document.getElementById('tipo-trattore');
    const tipoAttrezzo = document.getElementById('tipo-attrezzo');
    const tipoFlotta = document.getElementById('tipo-flotta');
    const campoCavalli = document.getElementById('campo-cavalli-group');
    const campoCategoria = document.getElementById('campo-categoria-group');
    const campoSottocategoria = document.getElementById('campo-sottocategoria-group');
    const campoCavalliMinimi = document.getElementById('campo-cavalli-minimi-group');
    const campoFlottaSottotipo = document.getElementById('campo-flotta-sottotipo-group');
    const scadenzeAmminGroup = document.getElementById('scadenze-ammin-group');
    const gruppoContatoreOre = document.getElementById('gruppo-contatore-ore');
    const gruppoContatoreKm = document.getElementById('gruppo-contatore-km');
    const gruppoCostoOra = document.getElementById('gruppo-costo-ora');
    const gruppoManutenzioneOre = document.getElementById('gruppo-manutenzione-ore');
    const gruppoManutenzioneKm = document.getElementById('gruppo-manutenzione-km');
    
    function updateFormFields() {
        const isTrattore = tipoTrattore?.checked || false;
        const isAttrezzo = tipoAttrezzo?.checked || false;
        const isFlotta = tipoFlotta?.checked || false;
        
        if (campoCavalli) campoCavalli.style.display = isTrattore ? 'block' : 'none';
        if (campoCategoria) campoCategoria.style.display = isAttrezzo ? 'block' : 'none';
        if (campoSottocategoria) campoSottocategoria.style.display = isAttrezzo ? 'block' : 'none';
        if (campoCavalliMinimi) campoCavalliMinimi.style.display = isAttrezzo ? 'block' : 'none';
        const campoCapacitaBotte = document.getElementById('campo-capacita-botte-group');
        if (campoCapacitaBotte) campoCapacitaBotte.style.display = isAttrezzo ? 'block' : 'none';
        if (campoFlottaSottotipo) campoFlottaSottotipo.style.display = isFlotta ? 'block' : 'none';
        if (scadenzeAmminGroup) scadenzeAmminGroup.style.display = (isTrattore || isFlotta) ? 'grid' : 'none';
        if (gruppoContatoreOre) gruppoContatoreOre.style.display = isFlotta ? 'none' : 'grid';
        if (gruppoContatoreKm) gruppoContatoreKm.style.display = isFlotta ? 'grid' : 'none';
        if (gruppoCostoOra) gruppoCostoOra.style.display = isFlotta ? 'none' : 'block';
        if (gruppoManutenzioneOre) gruppoManutenzioneOre.style.display = isFlotta ? 'none' : 'block';
        if (gruppoManutenzioneKm) gruppoManutenzioneKm.style.display = isFlotta ? 'block' : 'none';
        
        const cavalliInput = document.getElementById('macchina-cavalli');
        const categoriaSelect = document.getElementById('macchina-categoria-principale');
        const cavalliMinimiInput = document.getElementById('macchina-cavalli-minimi');
        const flottaSelect = document.getElementById('macchina-tipo-flotta');
        
        if (cavalliInput) {
            cavalliInput.required = isTrattore;
            if (!isTrattore) cavalliInput.value = '';
        }
        if (categoriaSelect) {
            categoriaSelect.required = isAttrezzo;
            if (!isAttrezzo) categoriaSelect.value = '';
        }
        if (cavalliMinimiInput) {
            cavalliMinimiInput.required = isAttrezzo;
            if (!isAttrezzo) cavalliMinimiInput.value = '';
        }
        if (flottaSelect) {
            flottaSelect.required = isFlotta;
        }
    }
    
    if (tipoTrattore) tipoTrattore.addEventListener('change', updateFormFields);
    if (tipoAttrezzo) tipoAttrezzo.addEventListener('change', updateFormFields);
    if (tipoFlotta) tipoFlotta.addEventListener('change', updateFormFields);
    updateFormFields();
    
    // Event listener per cambio categoria principale (mostra sottocategorie)
    const categoriaPrincipaleSelect = document.getElementById('macchina-categoria-principale');
    if (categoriaPrincipaleSelect) {
        categoriaPrincipaleSelect.addEventListener('change', function() {
            const categoriaPrincipaleId = this.value;
            if (populateSottocategorieCallback) {
                populateSottocategorieCallback(categoriaPrincipaleId);
            }
        });
    }
    
    // Aggiorna anche filtro categoria quando cambia tipo
    const filterTipo = document.getElementById('filter-tipo');
    if (filterTipo) {
        filterTipo.addEventListener('change', function() {
            const filterCategoriaGroup = document.getElementById('filter-categoria-group');
            if (filterCategoriaGroup) {
                filterCategoriaGroup.style.display = this.value === 'attrezzo' ? 'block' : 'none';
                if (this.value !== 'attrezzo') {
                    const filterCategoria = document.getElementById('filter-categoria');
                    if (filterCategoria) filterCategoria.value = 'tutte';
                }
                if (filterMacchineCallback) {
                    filterMacchineCallback();
                }
            }
        });
    }
}

/**
 * Setup filtri
 * @param {Function} filterMacchineCallback - Callback per filtrare macchine
 */
export function setupFilters(filterMacchineCallback) {
    const filterStato = document.getElementById('filter-stato');
    const filterTipo = document.getElementById('filter-tipo');
    const filterAttive = document.getElementById('filter-attive');
    const filterCategoria = document.getElementById('filter-categoria');
    const filterCategoriaGroup = document.getElementById('filter-categoria-group');
    
    if (filterStato) filterStato.addEventListener('change', () => {
        if (filterMacchineCallback) filterMacchineCallback();
    });
    if (filterAttive) filterAttive.addEventListener('change', () => {
        if (filterMacchineCallback) filterMacchineCallback();
    });
    
    if (filterTipo) {
        filterTipo.addEventListener('change', () => {
            if (filterCategoriaGroup) {
                filterCategoriaGroup.style.display = filterTipo.value === 'attrezzo' ? 'block' : 'none';
                if (filterTipo.value !== 'attrezzo' && filterCategoria) {
                    filterCategoria.value = 'tutte';
                }
            }
            if (filterMacchineCallback) filterMacchineCallback();
        });
    }
    
    if (filterCategoria) {
        filterCategoria.addEventListener('change', () => {
            if (filterMacchineCallback) filterMacchineCallback();
        });
    }
}

/**
 * Reset filtri
 * @param {Function} filterMacchineCallback - Callback per filtrare macchine
 */
export function resetFilters(filterMacchineCallback) {
    const filterStato = document.getElementById('filter-stato');
    const filterTipo = document.getElementById('filter-tipo');
    const filterAttive = document.getElementById('filter-attive');
    const filterCategoria = document.getElementById('filter-categoria');
    const filterCategoriaGroup = document.getElementById('filter-categoria-group');
    
    if (filterStato) filterStato.value = 'tutti';
    if (filterTipo) filterTipo.value = 'tutti';
    if (filterAttive) filterAttive.value = 'false';
    if (filterCategoria) filterCategoria.value = 'tutte';
    if (filterCategoriaGroup) filterCategoriaGroup.style.display = 'none';
    
    if (filterMacchineCallback) filterMacchineCallback();
}

// ============================================
// FUNZIONI MODAL MACCHINA
// ============================================

/**
 * Apri modal macchina
 * @param {string|null} macchinaId - ID macchina (null per nuova)
 * @param {Object} state - State object con macchine, categoriePrincipali, sottocategorieMap
 * @param {Function} populateSottocategorieCallback - Callback per popolare sottocategorie
 * @param {Function} loadStoricoGuastiCallback - Callback per caricare storico guasti
 */
export async function openMacchinaModal(macchinaId, state, populateSottocategorieCallback, loadStoricoGuastiCallback) {
    const { macchine, categoriePrincipali, sottocategorieMap } = state;
    const form = document.getElementById('macchina-form');
    const modalTitle = document.getElementById('modal-title');
    const macchinaIdInput = document.getElementById('macchina-id');
    const tipoTrattore = document.getElementById('tipo-trattore');
    const tipoAttrezzo = document.getElementById('tipo-attrezzo');
    const tipoFlottaRadio = document.getElementById('tipo-flotta');
    
    if (form) form.reset();
    await applicaVisibilitaControlloFunzionale();
    collegaSuggerimentoScadenzaTaratura();
    if (macchinaIdInput) macchinaIdInput.value = macchinaId || '';
    
    // Reset radio buttons
    if (tipoTrattore) tipoTrattore.checked = false;
    if (tipoAttrezzo) tipoAttrezzo.checked = false;
    if (tipoFlottaRadio) tipoFlottaRadio.checked = false;

    if (macchinaId) {
        const macchina = macchine.find(m => m.id === macchinaId);
        if (!macchina) return;

        if (modalTitle) modalTitle.textContent = 'Modifica Macchina';
        
        const tipoMacchina = macchina.tipoMacchina || macchina.tipo || '';
        
        // Imposta tipo macchina e sincronizza visibilità + required (stesso handler del change manuale)
        if (tipoMacchina === 'trattore' && tipoTrattore) {
            tipoTrattore.checked = true;
            tipoTrattore.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (tipoMacchina === 'attrezzo' && tipoAttrezzo) {
            tipoAttrezzo.checked = true;
            tipoAttrezzo.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (isTipoFlotta(tipoMacchina) && tipoFlottaRadio) {
            tipoFlottaRadio.checked = true;
            tipoFlottaRadio.dispatchEvent(new Event('change', { bubbles: true }));
            const flottaSelect = document.getElementById('macchina-tipo-flotta');
            if (flottaSelect) flottaSelect.value = tipoMacchina;
        }
        
        // Popola campi form
        const nomeInput = document.getElementById('macchina-nome');
        const statoSelect = document.getElementById('macchina-stato');
        const marcaInput = document.getElementById('macchina-marca');
        const modelloInput = document.getElementById('macchina-modello');
        const targaInput = document.getElementById('macchina-targa');
        const numeroTelaioInput = document.getElementById('macchina-numero-telaio');
        
        if (nomeInput) nomeInput.value = macchina.nome || '';
        if (statoSelect) {
            const mostrato = statoMacchinaMostrato(
                macchina.stato,
                (state && state.guasti) || [],
                macchina.id,
                state && state.lavoriInCorso
            );
            statoSelect.value = mostrato || macchina.stato || 'disponibile';
        }
        if (marcaInput) marcaInput.value = macchina.marca || '';
        if (modelloInput) modelloInput.value = macchina.modello || '';
        if (targaInput) targaInput.value = macchina.targa || '';
        if (numeroTelaioInput) numeroTelaioInput.value = macchina.numeroTelaio || '';
        
        // Campi trattore
        if (tipoMacchina === 'trattore') {
            const cavalliInput = document.getElementById('macchina-cavalli');
            if (cavalliInput) cavalliInput.value = macchina.cavalli || '';
        }
        
        // Campi attrezzo
        if (tipoMacchina === 'attrezzo') {
            // Usa categoriaId se disponibile, altrimenti categoriaFunzione (retrocompatibilità)
            const categoriaId = macchina.categoriaId || macchina.categoriaFunzione;
            
            // Trova se è una sottocategoria o categoria principale
            let categoriaPrincipaleId = null;
            let sottocategoriaId = null;
            
            // Cerca in tutte le categorie
            const allCategorie = [...categoriePrincipali];
            sottocategorieMap.forEach(sottocat => {
                allCategorie.push(...sottocat);
            });
            
            const categoriaTrovata = allCategorie.find(c => c.id === categoriaId);
            if (categoriaTrovata) {
                if (categoriaTrovata.parentId) {
                    // È una sottocategoria
                    sottocategoriaId = categoriaTrovata.id;
                    categoriaPrincipaleId = categoriaTrovata.parentId;
                } else {
                    // È una categoria principale
                    categoriaPrincipaleId = categoriaTrovata.id;
                }
            }
            
            if (categoriaPrincipaleId) {
                const categoriaPrincipaleSelect = document.getElementById('macchina-categoria-principale');
                if (categoriaPrincipaleSelect) {
                    categoriaPrincipaleSelect.value = categoriaPrincipaleId;
                    if (populateSottocategorieCallback) {
                        populateSottocategorieCallback(categoriaPrincipaleId, sottocategoriaId);
                    }
                }
            }
            
            const cavalliMinimiInput = document.getElementById('macchina-cavalli-minimi');
            if (cavalliMinimiInput) cavalliMinimiInput.value = macchina.cavalliMinimiRichiesti || '';
            const capacitaBotteInput = document.getElementById('macchina-capacita-botte');
            if (capacitaBotteInput) {
                const hl = macchina.capacitaBotteHl != null ? macchina.capacitaBotteHl : macchina.capacitaBotteQuintali;
                capacitaBotteInput.value = hl != null ? hl : '';
            }
        }
        
        // Campi comuni
        if (macchina.dataAcquisto) {
            const dataAcquistoInput = document.getElementById('macchina-data-acquisto');
            if (dataAcquistoInput) {
                const dataAcquisto = macchina.dataAcquisto.toDate ? macchina.dataAcquisto.toDate() : new Date(macchina.dataAcquisto);
                dataAcquistoInput.value = dataAcquisto.toISOString().split('T')[0];
            }
        }
        const controlloFunzionaleInput = document.getElementById('macchina-data-controllo-funzionale');
        if (controlloFunzionaleInput) {
            controlloFunzionaleInput.value = dateInputValue(macchina.dataControlloFunzionale);
        }
        const numeroAttestatoInput = document.getElementById('macchina-numero-attestato-taratura');
        if (numeroAttestatoInput) numeroAttestatoInput.value = macchina.numeroAttestatoTaratura || '';
        const scadenzaTaraturaInput = document.getElementById('macchina-scadenza-taratura');
        if (scadenzaTaraturaInput) scadenzaTaraturaInput.value = dateInputValue(macchina.scadenzaTaratura);
        const centroProvaInput = document.getElementById('macchina-centro-prova-taratura');
        if (centroProvaInput) centroProvaInput.value = macchina.centroProvaTaratura || '';
        
        const oreInizialiInput = document.getElementById('macchina-ore-iniziali');
        const oreAttualiInput = document.getElementById('macchina-ore-attuali');
        const kmInizialiInput = document.getElementById('macchina-km-iniziali');
        const kmAttualiInput = document.getElementById('macchina-km-attuali');
        const costoOraInput = document.getElementById('macchina-costo-ora');
        const prossimaManutenzioneInput = document.getElementById('macchina-prossima-manutenzione');
        const oreProssimaManutenzioneInput = document.getElementById('macchina-ore-prossima-manutenzione');
        const kmProssimaManutenzioneInput = document.getElementById('macchina-km-prossima-manutenzione');
        const prossimaRevisioneInput = document.getElementById('macchina-prossima-revisione');
        const prossimaAssicurazioneInput = document.getElementById('macchina-prossima-assicurazione');
        const noteTextarea = document.getElementById('macchina-note');
        
        if (oreInizialiInput) oreInizialiInput.value = macchina.oreIniziali ?? 0;
        if (oreAttualiInput) oreAttualiInput.value = macchina.oreAttuali ?? '';
        if (kmInizialiInput) kmInizialiInput.value = macchina.kmIniziali ?? macchina.kmAttuali ?? 0;
        if (kmAttualiInput) kmAttualiInput.value = macchina.kmAttuali ?? '';
        if (costoOraInput) costoOraInput.value = macchina.costoOra || '';
        costoOraOriginale = macchina.costoOra != null && macchina.costoOra !== ''
            ? Number(macchina.costoOra)
            : null;
        const selCarbEdit = document.getElementById('macchina-costo-ora-carburante');
        if (selCarbEdit) {
            selCarbEdit.value = macchina.costoOraComprendeCarburante === true
                ? 'si'
                : (macchina.costoOraComprendeCarburante === false ? 'no' : '');
        }
        if (costoOraOriginale != null && Number.isNaN(costoOraOriginale)) costoOraOriginale = null;
        
        if (prossimaManutenzioneInput) {
            prossimaManutenzioneInput.value = dateInputValue(macchina.prossimaManutenzione);
        }
        
        if (oreProssimaManutenzioneInput) oreProssimaManutenzioneInput.value = macchina.oreProssimaManutenzione ?? '';
        if (kmProssimaManutenzioneInput) kmProssimaManutenzioneInput.value = macchina.kmProssimaManutenzione ?? '';
        if (prossimaRevisioneInput) prossimaRevisioneInput.value = dateInputValue(macchina.prossimaRevisione);
        if (prossimaAssicurazioneInput) prossimaAssicurazioneInput.value = dateInputValue(macchina.prossimaAssicurazione);
        if (noteTextarea) noteTextarea.value = macchina.note || '';
        
        // Carica storico guasti
        if (loadStoricoGuastiCallback) {
            await loadStoricoGuastiCallback(macchinaId);
        }
    } else {
        if (modalTitle) modalTitle.textContent = 'Nuova Macchina';
        const oreInizialiInput = document.getElementById('macchina-ore-iniziali');
        const costoOraInput = document.getElementById('macchina-costo-ora');
        const storicoSection = document.getElementById('storico-guasti-section');
        
        if (oreInizialiInput) oreInizialiInput.value = 0;
        if (costoOraInput) costoOraInput.value = '';
        const selCarbNew = document.getElementById('macchina-costo-ora-carburante');
        if (selCarbNew) selCarbNew.value = '';
        if (storicoSection) storicoSection.style.display = 'none';
        costoOraOriginale = null;
    }

    ultimaStimaCostoOra = null;
    const pannelloStima = document.getElementById('pannello-stima-costo-ora');
    if (pannelloStima) pannelloStima.style.display = 'none';
    const risStima = document.getElementById('stima-costo-ora-risultato');
    if (risStima) risStima.style.display = 'none';
    const usaStima = document.getElementById('btn-usa-stima-costo-ora');
    if (usaStima) usaStima.style.display = 'none';
    const errStima = document.getElementById('stima-costo-ora-errore');
    if (errStima) errStima.style.display = 'none';
    const validoDalInput = document.getElementById('macchina-costo-ora-valido-dal');
    if (validoDalInput) validoDalInput.value = oggiIsoLocale();
    syncStimaGasolioVisibility();
    syncCostoOraValidoDalVisibility();
    aggiornaSuggerimentoScadenzaTaratura();

    const modal = document.getElementById('macchina-modal');
    if (modal) modal.classList.add('active');
}

/**
 * Chiudi modal macchina
 */
export function closeMacchinaModal() {
    const modal = document.getElementById('macchina-modal');
    const form = document.getElementById('macchina-form');
    const storicoSection = document.getElementById('storico-guasti-section');
    
    if (modal) modal.classList.remove('active');
    if (form) form.reset();
    if (storicoSection) storicoSection.style.display = 'none';
}

/**
 * Salva macchina
 * @param {Event} e - Event object
 * @param {string} tenantId - ID tenant
 * @param {string} userId - ID utente corrente
 * @param {Object} dependencies - Dipendenze Firebase
 * @param {Function} showAlertCallback - Callback per mostrare alert
 * @param {Function} closeMacchinaModalCallback - Callback per chiudere modal
 */
export async function handleSalvaMacchina(e, tenantId, userId, dependencies, showAlertCallback, closeMacchinaModalCallback, state = null) {
    e.preventDefault();
    const { doc, collection, addDoc, updateDoc, Timestamp, db } = dependencies;

    const macchinaIdInput = document.getElementById('macchina-id');
    const nomeInput = document.getElementById('macchina-nome');
    const tipoTrattore = document.getElementById('tipo-trattore');
    const tipoAttrezzo = document.getElementById('tipo-attrezzo');
    const tipoFlottaRadio = document.getElementById('tipo-flotta');
    const statoSelect = document.getElementById('macchina-stato');
    const marcaInput = document.getElementById('macchina-marca');
    const modelloInput = document.getElementById('macchina-modello');
    const targaInput = document.getElementById('macchina-targa');
    const numeroTelaioInput = document.getElementById('macchina-numero-telaio');
    const dataAcquistoInput = document.getElementById('macchina-data-acquisto');
    const oreInizialiInput = document.getElementById('macchina-ore-iniziali');
    const oreAttualiInput = document.getElementById('macchina-ore-attuali');
    const kmInizialiInput = document.getElementById('macchina-km-iniziali');
    const kmAttualiInput = document.getElementById('macchina-km-attuali');
    const costoOraInput = document.getElementById('macchina-costo-ora');
    const prossimaManutenzioneInput = document.getElementById('macchina-prossima-manutenzione');
    const oreProssimaManutenzioneInput = document.getElementById('macchina-ore-prossima-manutenzione');
    const kmProssimaManutenzioneInput = document.getElementById('macchina-km-prossima-manutenzione');
    const prossimaRevisioneInput = document.getElementById('macchina-prossima-revisione');
    const prossimaAssicurazioneInput = document.getElementById('macchina-prossima-assicurazione');
    const noteTextarea = document.getElementById('macchina-note');

    const macchinaId = macchinaIdInput?.value || '';
    const nome = nomeInput?.value.trim() || '';
    const tipoTrattoreChecked = tipoTrattore?.checked || false;
    const tipoAttrezzoChecked = tipoAttrezzo?.checked || false;
    const tipoFlottaChecked = tipoFlottaRadio?.checked || false;
    let tipoMacchina = null;
    if (tipoTrattoreChecked) tipoMacchina = 'trattore';
    else if (tipoAttrezzoChecked) tipoMacchina = 'attrezzo';
    else if (tipoFlottaChecked) {
        tipoMacchina = document.getElementById('macchina-tipo-flotta')?.value || 'automezzo';
    }
    const stato = statoSelect?.value || 'disponibile';
    if (stato === 'disponibile' && macchinaId && state) {
        const guastiAperti = ((state.guasti || []).filter((g) => g && isGuastoAttivo(g.stato)));
        const mezzoHaGuasto = guastiAperti.some((g) => idMezziCoinvolti(g).includes(String(macchinaId)));
        if (mezzoHaGuasto) {
            if (showAlertCallback) showAlertCallback('C\'è un guasto ancora aperto su questo mezzo: chiudilo prima di rimetterlo disponibile.', 'error');
            return;
        }
    }
    const marca = marcaInput?.value.trim() || null;
    const modello = modelloInput?.value.trim() || null;
    const targa = targaInput?.value.trim() || null;
    const numeroTelaio = numeroTelaioInput?.value.trim() || null;
    const dataAcquisto = dataAcquistoInput?.value || null;
    const isFlottaTipo = isTipoFlotta(tipoMacchina);
    const oreIniziali = isFlottaTipo ? null : (parseFloat(oreInizialiInput?.value) || 0);
    const oreAttualiInputValue = oreAttualiInput?.value || '';
    const oreAttuali = isFlottaTipo
        ? null
        : (oreAttualiInputValue ? parseFloat(oreAttualiInputValue) : oreIniziali);
    const kmIniziali = isFlottaTipo ? (parseFloat(kmInizialiInput?.value) || 0) : null;
    const kmAttualiInputValue = kmAttualiInput?.value || '';
    const kmAttuali = isFlottaTipo
        ? (kmAttualiInputValue ? parseFloat(kmAttualiInputValue) : kmIniziali)
        : null;
    const costoOraInputValue = costoOraInput?.value || '';
    const costoOra = isFlottaTipo ? null : (costoOraInputValue ? parseFloat(costoOraInputValue) : null);
    const prossimaManutenzione = prossimaManutenzioneInput?.value || null;
    const oreProssimaManutenzioneInputValue = oreProssimaManutenzioneInput?.value || '';
    const oreProssimaManutenzione = isFlottaTipo
        ? null
        : (oreProssimaManutenzioneInputValue ? parseFloat(oreProssimaManutenzioneInputValue) : null);
    const kmProssimaManutenzioneInputValue = kmProssimaManutenzioneInput?.value || '';
    const kmProssimaManutenzione = isFlottaTipo
        ? (kmProssimaManutenzioneInputValue ? parseFloat(kmProssimaManutenzioneInputValue) : null)
        : null;
    const prossimaRevisione = prossimaRevisioneInput?.value || null;
    const prossimaAssicurazione = prossimaAssicurazioneInput?.value || null;
    const note = noteTextarea?.value.trim() || null;
    const includeScadenzeAmmin = tipoMacchina === 'trattore' || isTipoFlotta(tipoMacchina);

    // Validazione
    if (!nome || nome.length < 3) {
        if (showAlertCallback) showAlertCallback('Il nome deve essere di almeno 3 caratteri', 'error');
        return;
    }

    if (!tipoMacchina) {
        if (showAlertCallback) showAlertCallback('Seleziona un tipo macchina (Trattore, Attrezzo o Mezzo aziendale)', 'error');
        return;
    }

    // Validazioni specifiche trattore
    if (tipoMacchina === 'trattore') {
        const cavalliInput = document.getElementById('macchina-cavalli');
        const cavalli = parseFloat(cavalliInput?.value);
        if (!cavalli || cavalli <= 0) {
            if (showAlertCallback) showAlertCallback('Inserisci la potenza del trattore in CV (maggiore di 0)', 'error');
            return;
        }
        if (cavalli > 1000) {
            if (showAlertCallback) showAlertCallback('I cavalli non possono superare 1000 CV', 'error');
            return;
        }
    }

    // Validazioni specifiche attrezzo e preparazione categoriaId
    let categoriaId = null;
    if (tipoMacchina === 'attrezzo') {
        const categoriaPrincipaleSelect = document.getElementById('macchina-categoria-principale');
        const sottocategoriaSelect = document.getElementById('macchina-sottocategoria');
        const categoriaPrincipaleId = categoriaPrincipaleSelect?.value;
        const sottocategoriaId = sottocategoriaSelect?.value;
        
        if (!categoriaPrincipaleId) {
            if (showAlertCallback) showAlertCallback('Seleziona una categoria principale per l\'attrezzo', 'error');
            return;
        }
        
        // Usa sottocategoria se selezionata, altrimenti categoria principale
        categoriaId = sottocategoriaId || categoriaPrincipaleId;
        
        const cavalliMinimiInput = document.getElementById('macchina-cavalli-minimi');
        if (!cavalliMinimiInput) {
            if (showAlertCallback) showAlertCallback('Campo cavalli minimi non trovato', 'error');
            return;
        }
        const cavalliMinimi = parseFloat(cavalliMinimiInput.value);
        
        if (!cavalliMinimi || cavalliMinimi <= 0) {
            if (showAlertCallback) showAlertCallback('Inserisci i cavalli minimi richiesti (maggiore di 0)', 'error');
            return;
        }
        if (cavalliMinimi > 1000) {
            if (showAlertCallback) showAlertCallback('I cavalli minimi richiesti non possono superare 1000 CV', 'error');
            return;
        }
    }

    if (!isFlottaTipo && oreAttuali != null && oreIniziali != null && oreAttuali < oreIniziali) {
        if (showAlertCallback) showAlertCallback('Le ore attuali non possono essere inferiori alle ore iniziali', 'error');
        return;
    }

    if (isFlottaTipo && kmAttuali != null && kmIniziali != null && kmAttuali < kmIniziali) {
        if (showAlertCallback) showAlertCallback('I km attuali non possono essere inferiori ai km iniziali', 'error');
        return;
    }

    try {
        const macchinaData = {
            nome,
            tipoMacchina,
            tipo: tipoMacchina, // Manteniamo anche tipo per retrocompatibilità
            stato,
            marca,
            modello,
            targa,
            numeroTelaio,
            dataAcquisto: dataAcquisto ? Timestamp.fromDate(new Date(dataAcquisto)) : null,
            oreIniziali: isFlottaTipo ? null : oreIniziali,
            oreAttuali: isFlottaTipo ? null : oreAttuali,
            kmIniziali: isFlottaTipo ? kmIniziali : null,
            kmAttuali: isFlottaTipo ? kmAttuali : null,
            prossimaManutenzione: prossimaManutenzione ? Timestamp.fromDate(new Date(prossimaManutenzione)) : null,
            oreProssimaManutenzione: isFlottaTipo ? null : oreProssimaManutenzione,
            kmProssimaManutenzione: isFlottaTipo ? kmProssimaManutenzione : null,
            prossimaRevisione: includeScadenzeAmmin && prossimaRevisione
                ? Timestamp.fromDate(new Date(prossimaRevisione)) : null,
            prossimaAssicurazione: includeScadenzeAmmin && prossimaAssicurazione
                ? Timestamp.fromDate(new Date(prossimaAssicurazione)) : null,
            costoOra,
            costoOraComprendeCarburante: (() => {
                const v = document.getElementById('macchina-costo-ora-carburante')?.value || '';
                if (v === 'si') return true;
                if (v === 'no') return false;
                return null;
            })(),
            note,
            creatoDa: userId
        };

        if (macchinaId && !isFlottaTipo) {
            const fromState = (state && Array.isArray(state.macchine))
                ? state.macchine.find((m) => m && m.id === macchinaId)
                : null;
            const macchinaBefore = fromState || {
                costoOra: costoOraOriginale,
                storicoCostoOra: null
            };
            const validoDal = document.getElementById('macchina-costo-ora-valido-dal')?.value || oggiIsoLocale();
            const storico = buildStoricoCostoOraOnChange(macchinaBefore, costoOra, validoDal);
            const flagCarb = macchinaData.costoOraComprendeCarburante;
            if (storico) {
                const prevStorico = Array.isArray(macchinaBefore.storicoCostoOra)
                    ? macchinaBefore.storicoCostoOra
                    : [];
                macchinaData.storicoCostoOra = storico.map((e) => {
                    const stessoGiorno = String((e && e.validoDal) || '') === String(validoDal || '');
                    if (stessoGiorno) {
                        return Object.assign({}, e, { costoOraComprendeCarburante: flagCarb });
                    }
                    const prev = prevStorico.find((p) => p && String(p.validoDal || '') === String((e && e.validoDal) || ''));
                    const flagPrev = prev && (prev.costoOraComprendeCarburante === true || prev.costoOraComprendeCarburante === false)
                        ? prev.costoOraComprendeCarburante
                        : (macchinaBefore.costoOraComprendeCarburante === true || macchinaBefore.costoOraComprendeCarburante === false
                            ? macchinaBefore.costoOraComprendeCarburante
                            : null);
                    return Object.assign({}, e, { costoOraComprendeCarburante: flagPrev });
                });
            } else if (flagCarb === true || flagCarb === false) {
                const prevFlag = macchinaBefore.costoOraComprendeCarburante;
                if (prevFlag !== flagCarb) {
                    const base = Array.isArray(macchinaBefore.storicoCostoOra) && macchinaBefore.storicoCostoOra.length
                        ? macchinaBefore.storicoCostoOra.map((e) => Object.assign({}, e))
                        : [{ costoOra: costoOraOriginale, validoDal: null, costoOraComprendeCarburante: prevFlag === true || prevFlag === false ? prevFlag : null }];
                    base.push({ costoOra, validoDal, costoOraComprendeCarburante: flagCarb });
                    macchinaData.storicoCostoOra = base;
                }
            }
        }
        
        // Campi specifici trattore
        if (tipoMacchina === 'trattore') {
            const cavalliInput = document.getElementById('macchina-cavalli');
            macchinaData.cavalli = parseFloat(cavalliInput?.value);
            macchinaData.categoriaId = null;
            macchinaData.categoriaFunzione = null;
            macchinaData.cavalliMinimiRichiesti = null;
            macchinaData.capacitaBotteQuintali = null;
            macchinaData.capacitaBotteHl = null;
            macchinaData.kmIniziali = null;
            macchinaData.kmAttuali = null;
            macchinaData.kmProssimaManutenzione = null;
        } else if (tipoMacchina === 'attrezzo') {
            macchinaData.categoriaId = categoriaId;
            macchinaData.categoriaFunzione = categoriaId; // Mantenuto per retrocompatibilità
            const cavalliMinimiInput = document.getElementById('macchina-cavalli-minimi');
            macchinaData.cavalliMinimiRichiesti = parseFloat(cavalliMinimiInput?.value);
            const capacitaRaw = document.getElementById('macchina-capacita-botte')?.value;
            const capacitaNum = capacitaRaw != null && String(capacitaRaw).trim() !== '' ? parseFloat(capacitaRaw) : null;
            if (capacitaNum != null && (!Number.isFinite(capacitaNum) || capacitaNum <= 0)) {
                if (showAlertCallback) showAlertCallback('La capacità della botte, se indicata, è in ettolitri e deve essere maggiore di zero', 'error');
                return;
            }
            macchinaData.capacitaBotteQuintali = capacitaNum;
            macchinaData.capacitaBotteHl = capacitaNum;
            macchinaData.cavalli = null;
            macchinaData.prossimaRevisione = null;
            macchinaData.prossimaAssicurazione = null;
            macchinaData.kmIniziali = null;
            macchinaData.kmAttuali = null;
            macchinaData.kmProssimaManutenzione = null;
        } else if (isTipoFlotta(tipoMacchina)) {
            macchinaData.cavalli = null;
            macchinaData.categoriaId = null;
            macchinaData.categoriaFunzione = null;
            macchinaData.cavalliMinimiRichiesti = null;
            macchinaData.capacitaBotteQuintali = null;
            macchinaData.capacitaBotteHl = null;
            macchinaData.costoOra = null;
            macchinaData.oreIniziali = null;
            macchinaData.oreAttuali = null;
            macchinaData.oreProssimaManutenzione = null;
        }

        if (await campiFase3TrattamentiVisibiliAsync()) {
            const controlloRaw = document.getElementById('macchina-data-controllo-funzionale')?.value || '';
            macchinaData.dataControlloFunzionale = controlloRaw
                ? Timestamp.fromDate(new Date(controlloRaw))
                : null;
            const macchinaSalvata = macchinaId && state && Array.isArray(state.macchine)
                ? state.macchine.find((m) => m && m.id === macchinaId)
                : null;
            Object.assign(macchinaData, campiTaraturaPerSalvataggio(
                {
                    numeroAttestatoTaratura: document.getElementById('macchina-numero-attestato-taratura')?.value,
                    scadenzaTaratura: document.getElementById('macchina-scadenza-taratura')?.value,
                    centroProvaTaratura: document.getElementById('macchina-centro-prova-taratura')?.value
                },
                macchinaSalvata,
                (iso) => Timestamp.fromDate(new Date(iso))
            ));
        }

        if (macchinaId) {
            // Aggiorna
            const macchinaRef = doc(db, `tenants/${tenantId}/macchine`, macchinaId);
            await updateDoc(macchinaRef, macchinaData);
            if (showAlertCallback) showAlertCallback('Macchina aggiornata con successo', 'success');
        } else {
            // Crea nuova
            macchinaData.createdAt = Timestamp.now();
            macchinaData.updatedAt = Timestamp.now();
            await addDoc(collection(db, `tenants/${tenantId}/macchine`), macchinaData);
            if (showAlertCallback) showAlertCallback('Macchina creata con successo', 'success');
        }

        if (closeMacchinaModalCallback) closeMacchinaModalCallback();
        // Non serve ricaricare, il listener real-time aggiorna automaticamente
    } catch (error) {
        console.error('Errore salvataggio macchina:', error);
        if (showAlertCallback) showAlertCallback('Errore salvataggio macchina: ' + error.message, 'error');
    }
}

/**
 * Elimina macchina
 * @param {string} macchinaId - ID macchina
 * @param {string} tenantId - ID tenant
 * @param {Object} dependencies - Dipendenze Firebase
 * @param {Function} showAlertCallback - Callback per mostrare alert
 */
export async function deleteMacchina(macchinaId, tenantId, dependencies, showAlertCallback) {
    const { collection, getDocs, query, where, deleteDoc, doc, db } = dependencies;
    
    if (!confirm('Sei sicuro di voler eliminare questa macchina?')) {
        return;
    }

    try {
        // Verifica se macchina è usata in lavori
        const lavoriRef = collection(db, `tenants/${tenantId}/lavori`);
        const lavoriSnapshot = await getDocs(query(lavoriRef, where('macchinaId', '==', macchinaId)));
        
        if (!lavoriSnapshot.empty) {
            if (!confirm(`Questa macchina è utilizzata in ${lavoriSnapshot.size} lavoro/i. Vuoi eliminarla comunque?`)) {
                return;
            }
        }

        await deleteDoc(doc(db, `tenants/${tenantId}/macchine`, macchinaId));
        if (showAlertCallback) showAlertCallback('Macchina eliminata con successo', 'success');
        // Non serve ricaricare, il listener real-time aggiorna automaticamente
    } catch (error) {
        console.error('Errore eliminazione macchina:', error);
        if (showAlertCallback) showAlertCallback('Errore eliminazione macchina: ' + error.message, 'error');
    }
}

// ============================================
// FUNZIONI MODAL CATEGORIA
// ============================================

/**
 * Apri modal categoria
 */
export function openCategoriaModal() {
    const form = document.getElementById('categoria-form');
    const modal = document.getElementById('categoria-modal');
    
    if (form) form.reset();
    if (modal) modal.classList.add('active');
}

/**
 * Chiudi modal categoria
 */
export function closeCategoriaModal() {
    const modal = document.getElementById('categoria-modal');
    const form = document.getElementById('categoria-form');
    
    if (modal) modal.classList.remove('active');
    if (form) form.reset();
}

/**
 * Salva categoria
 * @param {Event} e - Event object
 * @param {string} tenantId - ID tenant
 * @param {string} userId - ID utente corrente
 * @param {Object} dependencies - Dipendenze Firebase
 * @param {Object} state - State object con categoriePrincipali
 * @param {Function} showAlertCallback - Callback per mostrare alert
 * @param {Function} closeCategoriaModalCallback - Callback per chiudere modal
 * @param {Function} loadCategorieCallback - Callback per ricaricare categorie
 * @param {Function} populateSottocategorieCallback - Callback per popolare sottocategorie
 */
export async function handleSalvaCategoria(e, tenantId, userId, dependencies, state, showAlertCallback, closeCategoriaModalCallback, loadCategorieCallback, populateSottocategorieCallback) {
    e.preventDefault();
    const { collection, getDocs, query, where, addDoc, Timestamp, db } = dependencies;
    const { categoriePrincipali } = state;

    const nomeInput = document.getElementById('categoria-nome');
    const descrizioneTextarea = document.getElementById('categoria-descrizione');
    
    const nome = nomeInput?.value.trim() || '';
    const descrizione = descrizioneTextarea?.value.trim() || null;

    // Validazione
    if (!nome || nome.length < 3) {
        if (showAlertCallback) showAlertCallback('Il nome categoria deve essere di almeno 3 caratteri', 'error');
        return;
    }

    try {
        // Genera codice dal nome
        const codice = nome
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '');

        // Verifica che il codice non esista già
        const categorieRef = collection(db, `tenants/${tenantId}/categorie`);
        const snapshot = await getDocs(query(categorieRef, where('codice', '==', codice)));
        
        if (!snapshot.empty) {
            if (showAlertCallback) showAlertCallback('Una categoria con questo nome esiste già', 'error');
            return;
        }

        const categoriaData = {
            nome,
            codice,
            descrizione,
            parentId: null,
            applicabileA: 'attrezzi',
            predefinita: false,
            creatoDa: userId,
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now()
        };

        await addDoc(categorieRef, categoriaData);
        if (showAlertCallback) showAlertCallback('Categoria creata con successo', 'success');
        
        if (closeCategoriaModalCallback) closeCategoriaModalCallback();
        if (loadCategorieCallback) await loadCategorieCallback();
        
        // Seleziona la nuova categoria nel form macchina
        const categoriaPrincipaleSelect = document.getElementById('macchina-categoria-principale');
        if (categoriaPrincipaleSelect && loadCategorieCallback) {
            // Ricarica categorie per includere la nuova
            await loadCategorieCallback();
            // Trova la categoria appena creata
            const nuovaCategoria = categoriePrincipali.find(c => c.codice === codice);
            if (nuovaCategoria && populateSottocategorieCallback) {
                categoriaPrincipaleSelect.value = nuovaCategoria.id;
                populateSottocategorieCallback(nuovaCategoria.id);
            }
        }
    } catch (error) {
        console.error('Errore salvataggio categoria:', error);
        if (showAlertCallback) showAlertCallback('Errore salvataggio categoria: ' + error.message, 'error');
    }
}

// ============================================
// FUNZIONI STORICO GUASTI
// ============================================

/**
 * Carica storico guasti per macchina
 * @param {string} macchinaId - ID macchina
 * @param {string} tenantId - ID tenant
 * @param {Object} dependencies - Dipendenze Firebase
 * @param {Object} state - State object con macchine e usersMap
 * @param {Function} updateState - Funzione per aggiornare state
 */
export async function loadStoricoGuasti(macchinaId, tenantId, dependencies, state, updateState) {
    const { collection, getDocs, getDoc, doc, db } = dependencies;
    const { macchine, usersMap } = state;
    
    try {
        const storicoSection = document.getElementById('storico-guasti-section');
        const storicoList = document.getElementById('storico-guasti-list');
        
        if (!storicoSection || !storicoList || !tenantId) {
            console.warn('loadStoricoGuasti: elementi DOM o tenantId mancanti');
            return;
        }

        storicoSection.style.display = 'block';
        storicoList.innerHTML = '<div style="text-align: center; padding: 20px; color: #666;">Caricamento storico guasti...</div>';

        // Determina il tipo di macchina per sapere se cercare per macchinaId o attrezzoId
        const macchina = macchine.find(m => m.id === macchinaId);
        const tipoMacchina = macchina?.tipoMacchina || macchina?.tipo || '';
        const isAttrezzo = tipoMacchina === 'attrezzo';

        // Carica tutti i guasti e filtra in memoria
        const allGuastiRef = collection(db, `tenants/${tenantId}/guasti`);
        const allGuastiSnapshot = await getDocs(allGuastiRef);
        const guastiArray = [];
        
        allGuastiSnapshot.forEach(doc => {
            const data = doc.data();
            const tipoGuasto = data.tipoGuasto || 'macchina'; // Default per retrocompatibilità
            
            // Filtra solo guasti tipo macchina (escludi generici)
            if (tipoGuasto !== 'macchina') return;
            
            const componenteGuasto = data.componenteGuasto || 'trattore'; // Default per retrocompatibilità
            
            if (isAttrezzo) {
                // Per attrezzi: cerca dove attrezzoId corrisponde E componenteGuasto è 'attrezzo' o 'entrambi'
                if (data.attrezzoId === macchinaId && 
                    (componenteGuasto === 'attrezzo' || componenteGuasto === 'entrambi')) {
                    guastiArray.push({ id: doc.id, ...data });
                }
            } else {
                // Per trattori: cerca dove macchinaId corrisponde E componenteGuasto è 'trattore' o 'entrambi'
                if (data.macchinaId === macchinaId && 
                    (componenteGuasto === 'trattore' || componenteGuasto === 'entrambi')) {
                    guastiArray.push({ id: doc.id, ...data });
                }
            }
        });
        
        const guastiCount = guastiArray.length;
        
        const guastiOrdinati = ordinaGuastiPerSegnalazione(guastiArray);
        guastiArray.length = 0;
        guastiOrdinati.forEach((g) => guastiArray.push(g));
        
        const guastiSnapshot = {
            empty: guastiArray.length === 0,
            size: guastiArray.length,
            forEach: (callback) => {
                guastiArray.forEach(item => {
                    callback({ id: item.id, data: () => item });
                });
            }
        };

        if (guastiSnapshot.empty || guastiCount === 0) {
            storicoList.innerHTML = '<div style="text-align: center; padding: 20px; color: #666;">Nessun guasto segnalato per questa macchina</div>';
            return;
        }

        // Estrai tutti gli ID utente unici dai guasti e caricali
        const userIds = new Set();
        guastiSnapshot.forEach(doc => {
            const guasto = doc.data();
            if (guasto.segnalatoDa) userIds.add(guasto.segnalatoDa);
            if (guasto.risoltoDa) userIds.add(guasto.risoltoDa);
        });

        // Carica solo gli utenti necessari (tollerante ai permessi)
        const updatedUsersMap = new Map(usersMap);
        if (userIds.size > 0) {
            const userPromises = Array.from(userIds).map(async (userId) => {
                // Controlla se già in cache
                if (updatedUsersMap.has(userId)) return;
                
                try {
                    const userDoc = await getDoc(doc(db, 'users', userId));
                    if (userDoc.exists()) {
                        updatedUsersMap.set(userId, userDoc.data());
                    }
                } catch (error) {
                    // Ignora errori di permesso per singoli utenti
                }
            });
            
            await Promise.all(userPromises);
        }
        
        // Aggiorna state con usersMap aggiornato
        updateState({ usersMap: updatedUsersMap });

        let html = '';
        guastiSnapshot.forEach(doc => {
            const guasto = doc.data();
            const operaio = updatedUsersMap.get(guasto.segnalatoDa);
            const operaioNome = operaio ? `${operaio.nome || ''} ${operaio.cognome || ''}`.trim() || operaio.email : 'Operaio sconosciuto';
            
            const risoltoDa = guasto.risoltoDa ? updatedUsersMap.get(guasto.risoltoDa) : null;
            const risoltoDaNome = risoltoDa ? `${risoltoDa.nome || ''} ${risoltoDa.cognome || ''}`.trim() || risoltoDa.email : null;

            const dataSegnalazione = formatDateTimeItalianReadable(guasto.segnalatoIl);

            const dataRisoluzione = guasto.risoltoIl ? formatDateTimeItalianReadable(guasto.risoltoIl) : null;

            const componenteGuasto = guasto.componenteGuasto || 'trattore'; // Default per retrocompatibilità
            const componenteBadge = componenteGuasto === 'trattore' 
                ? '<span style="background: #007bff; color: white; padding: 2px 8px; border-radius: 12px; font-size: 11px;">🚜 Trattore</span>'
                : componenteGuasto === 'attrezzo'
                ? '<span style="background: #6f42c1; color: white; padding: 2px 8px; border-radius: 12px; font-size: 11px;">⚙️ Attrezzo</span>'
                : '<span style="background: #fd7e14; color: white; padding: 2px 8px; border-radius: 12px; font-size: 11px;">🚜⚙️ Entrambi</span>';

            const gravitaBadge = guasto.gravita === 'grave' 
                ? '<span style="background: #dc3545; color: white; padding: 2px 8px; border-radius: 12px; font-size: 11px;">🔴 Grave</span>'
                : '<span style="background: #ffc107; color: #856404; padding: 2px 8px; border-radius: 12px; font-size: 11px;">🟡 Non grave</span>';

            const chiaveStato = chiaveBadgeStatoGuasto(guasto.stato);
            const statoBadge = chiaveStato === 'risolto'
                ? '<span style="background: #28a745; color: white; padding: 2px 8px; border-radius: 12px; font-size: 11px;">✅ Risolto</span>'
                : chiaveStato === 'annullato'
                ? '<span style="background: #757575; color: white; padding: 2px 8px; border-radius: 12px; font-size: 11px;">🚫 Annullato</span>'
                : chiaveStato === 'approvato-continuazione'
                ? '<span style="background: #17a2b8; color: white; padding: 2px 8px; border-radius: 12px; font-size: 11px;">✅ Continuazione approvata</span>'
                : chiaveStato === 'sospeso'
                ? '<span style="background: #6c757d; color: white; padding: 2px 8px; border-radius: 12px; font-size: 11px;">⛔ Sospeso</span>'
                : chiaveStato === 'in-attesa'
                ? '<span style="background: #6c757d; color: white; padding: 2px 8px; border-radius: 12px; font-size: 11px;">⏳ In attesa</span>'
                : '<span style="background: #6c757d; color: white; padding: 2px 8px; border-radius: 12px; font-size: 11px;">' + escapeHtml(String(guasto.stato || '')) + '</span>';

            html += `
                <div style="background: white; padding: 12px; margin-bottom: 10px; border-left: 3px solid ${chiaveStato === 'risolto' ? '#28a745' : chiaveStato === 'annullato' ? '#757575' : guasto.gravita === 'grave' ? '#dc3545' : '#ffc107'}; border-radius: 4px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                        <div style="font-weight: 600; color: #333;">${escapeHtml(dataSegnalazione)}</div>
                        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                            ${componenteBadge}
                            ${gravitaBadge}
                            ${statoBadge}
                        </div>
                    </div>
                    <div style="font-size: 13px; color: #666; margin-bottom: 6px;">
                        <strong>Segnalato da:</strong> ${escapeHtml(operaioNome)}
                    </div>
                    <div style="font-size: 13px; color: #333; margin-bottom: 6px;">
                        <strong>Dettagli:</strong> ${escapeHtml(guasto.dettagli || '-')}
                    </div>
                    ${chiaveStato === 'risolto' ? `
                        <div style="font-size: 13px; color: #155724; margin-top: 8px; padding-top: 8px; border-top: 1px solid #c3e6cb;">
                            <div><strong>Risolto il:</strong> ${escapeHtml(dataRisoluzione || '-')}</div>
                            <div><strong>Risolto da:</strong> ${escapeHtml(risoltoDaNome || 'Sconosciuto')}</div>
                            <div><strong>Note risoluzione:</strong> ${escapeHtml(guasto.noteRisoluzione || '-')}</div>
                            ${guasto.costoRiparazione ? `<div><strong>Costo riparazione:</strong> €${formatEuroIt(guasto.costoRiparazione)}</div>` : ''}
                        </div>
                    ` : ''}
                </div>
            `;
        });

        storicoList.innerHTML = html || '<div style="text-align: center; padding: 20px; color: #666;">Nessun guasto segnalato per questa macchina</div>';
    } catch (error) {
        console.error('Errore caricamento storico guasti:', error);
        const storicoList = document.getElementById('storico-guasti-list');
        if (storicoList) {
            storicoList.innerHTML = '<div style="text-align: center; padding: 20px; color: #dc3545;">Errore caricamento storico guasti</div>';
        }
    }
}


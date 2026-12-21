/**
 * Terreni Events - Event handlers per modal e form
 * 
 * @module core/js/terreni-events
 */

// ============================================
// IMPORTS
// ============================================
import { showAlert } from './terreni-utils.js';
import { isVoceTutti } from './terreni-categorie-colture.js';
import { raggruppaCategorie, trovaCategoriaPerColtura, dedupePerNome } from './catalogo-dedupe.js';
import { catastoPerForm, catastoDaForm, chiaviCatastoSvuotate } from './terreno-catasto-form.js';

const CAMPI_CATASTO_FORM = {
    foglio: 'terreno-foglio',
    particella: 'terreno-particella',
    subalterno: 'terreno-subalterno',
    idPcg: 'terreno-id-pcg'
};

function scriviCatastoNelForm(terreno) {
    const valori = catastoPerForm(terreno);
    let presenti = false;
    for (const [chiave, id] of Object.entries(CAMPI_CATASTO_FORM)) {
        const input = document.getElementById(id);
        if (input) input.value = valori[chiave];
        if (valori[chiave]) presenti = true;
    }
    const sezione = document.getElementById('terreno-catasto-section');
    if (sezione) sezione.open = presenti;
}

function leggiCatastoDalForm() {
    const valori = {};
    for (const [chiave, id] of Object.entries(CAMPI_CATASTO_FORM)) {
        const input = document.getElementById(id);
        valori[chiave] = input ? input.value : '';
    }
    return catastoDaForm(valori);
}

// ============================================
// FUNZIONI EVENT HANDLERS
// ============================================

/**
 * Apre modal per creare/modificare terreno
 * @param {string|null} terrenoId - ID terreno da modificare (null per creare nuovo)
 * @param {Object} state - State object con { currentTerrenoId, terreni, colturePerCategoriaTerreni, map, polygon, currentPolygonCoords, isDrawing }
 * @param {Function} updateState - Funzione per aggiornare lo state
 * @param {Function} loadColtureCallback - Callback per caricare colture
 * @param {Function} populatePoderiDropdownCallback - Callback per popolare dropdown poderi
 * @param {Function} updateColtureDropdownTerreniCallback - Callback per aggiornare dropdown colture
 * @param {Function} toggleDataScadenzaAffittoCallback - Callback per toggle campi affitto
 * @param {Function} initMapCallback - Callback per inizializzare mappa
 * @param {Function} loadExistingPolygonCallback - Callback per caricare poligono esistente
 */
export async function openTerrenoModal(
    terrenoId,
    state,
    updateState,
    loadColtureCallback,
    populatePoderiDropdownCallback,
    updateColtureDropdownTerreniCallback,
    toggleDataScadenzaAffittoCallback,
    initMapCallback,
    loadExistingPolygonCallback
) {
    updateState({ currentTerrenoId: terrenoId });
    const modal = document.getElementById('terreno-modal');
    const form = document.getElementById('terreno-form');
    const title = document.getElementById('modal-title');
    
    if (!modal || !form || !title) return;
    
    // IMPORTANTE: Carica colture e popola dropdown PRIMA di impostare i valori
    // Ricarica colture per assicurarsi che siano aggiornate
    if (loadColtureCallback) {
        await loadColtureCallback();
    }
    if (populatePoderiDropdownCallback) {
        populatePoderiDropdownCallback();
    }
    
    if (terrenoId) {
        title.textContent = 'Modifica Terreno';
        // Carica dati terreno
        const terreno = state.terreni.find(t => t.id === terrenoId);
        if (terreno) {
            const nomeInput = document.getElementById('terreno-nome');
            const superficieInput = document.getElementById('terreno-superficie');
            if (nomeInput) nomeInput.value = terreno.nome || '';
            if (superficieInput) superficieInput.value = terreno.superficie || '';
            
            // Trova la categoria della coltura selezionata
            const colturaNome = terreno.coltura || '';
            if (colturaNome) {
                // Cerca la coltura nelle categorie caricate; se è sotto una copia omonima
                // della categoria, risali alla copia canonica (l'unica presente nel select)
                const { aliasToCanon } = raggruppaCategorie(state.categorieColtureTerreni || []);
                const categoriaIdTrovata = trovaCategoriaPerColtura(
                    colturaNome,
                    state.colturePerCategoriaTerreni,
                    aliasToCanon
                );
                
                // Imposta la categoria se trovata
                const categoriaSelect = document.getElementById('terreno-coltura-categoria');
                if (categoriaSelect && categoriaIdTrovata) {
                    categoriaSelect.value = categoriaIdTrovata;
                    // Aggiorna il dropdown delle colture
                    if (updateColtureDropdownTerreniCallback) {
                        updateColtureDropdownTerreniCallback();
                    }
                }
                
                // Imposta la coltura dopo aver aggiornato il dropdown
                setTimeout(() => {
                    const colturaSelect = document.getElementById('terreno-coltura');
                    if (colturaSelect) colturaSelect.value = colturaNome;
                }, 100);
            }
            
            const podereValue = terreno.podere || '';
            const podereSelect = document.getElementById('terreno-podere');
            if (podereSelect) podereSelect.value = podereValue;

            const tipoCampoSelect = document.getElementById('terreno-tipo-campo');
            if (tipoCampoSelect) {
                tipoCampoSelect.value = terreno.tipoCampo || '';
            }
            
            const noteInput = document.getElementById('terreno-note');
            if (noteInput) noteInput.value = terreno.note || '';
            scriviCatastoNelForm(terreno);
            
            // Carica tipo possesso e campi affitto
            const tipoPossesso = terreno.tipoPossesso || 'proprieta';
            const tipoPossessoSelect = document.getElementById('terreno-tipo-possesso');
            if (tipoPossessoSelect) tipoPossessoSelect.value = tipoPossesso;
            
            if (tipoPossesso === 'affitto' && terreno.dataScadenzaAffitto) {
                const scadenza = terreno.dataScadenzaAffitto.toDate ? terreno.dataScadenzaAffitto.toDate() : new Date(terreno.dataScadenzaAffitto);
                const scadenzaStr = scadenza.toISOString().split('T')[0];
                const dataScadenzaInput = document.getElementById('terreno-data-scadenza-affitto');
                if (dataScadenzaInput) dataScadenzaInput.value = scadenzaStr;
                
                const canoneInput = document.getElementById('terreno-canone-affitto');
                if (canoneInput) canoneInput.value = terreno.canoneAffitto || '';
            }
            
            // Mostra/nascondi campi affitto
            if (toggleDataScadenzaAffittoCallback) {
                toggleDataScadenzaAffittoCallback();
            }
            
            // Inizializza mappa se disponibile
            if (window.googleMapsReady) {
                setTimeout(() => {
                    if (initMapCallback) {
                        initMapCallback(state, updateState);
                    }
                    if (terreno.polygonCoords && terreno.polygonCoords.length > 0) {
                        if (loadExistingPolygonCallback) {
                            loadExistingPolygonCallback(terreno.polygonCoords, state, updateState);
                        }
                        // Calcola superficie dalla mappa esistente e aggiorna il campo
                        setTimeout(() => {
                            if (state.polygon && state.currentPolygonCoords && state.currentPolygonCoords.length >= 3) {
                                const area = google.maps.geometry.spherical.computeArea(state.currentPolygonCoords);
                                const areaHectares = area / 10000;
                                const superficieInput = document.getElementById('terreno-superficie');
                                if (superficieInput) superficieInput.value = areaHectares.toFixed(2);
                            }
                        }, 500);
                    } else if (terreno.coordinate && state.map) {
                        state.map.setCenter(terreno.coordinate);
                        state.map.setZoom(15);
                    }
                }, 300);
            }
        }
    } else {
        title.textContent = 'Aggiungi Terreno';
        form.reset();
        // Reset dropdown categoria colture
        const categoriaSelect = document.getElementById('terreno-coltura-categoria');
        if (categoriaSelect) categoriaSelect.value = '';
        // Reset dropdown colture mantenendo solo l'opzione iniziale
        const colturaSelect = document.getElementById('terreno-coltura');
        if (colturaSelect) {
            colturaSelect.innerHTML = '<option value="">-- Seleziona prima la categoria --</option>';
        }
        const podereSelect = document.getElementById('terreno-podere');
        if (podereSelect) podereSelect.value = '';
        const tipoCampoSelect = document.getElementById('terreno-tipo-campo');
        if (tipoCampoSelect) tipoCampoSelect.value = '';
        const tipoPossessoSelect = document.getElementById('terreno-tipo-possesso');
        if (tipoPossessoSelect) tipoPossessoSelect.value = 'proprieta';
        scriviCatastoNelForm(null);
        
        if (toggleDataScadenzaAffittoCallback) {
            toggleDataScadenzaAffittoCallback(); // Nascondi campi affitto
        }
        
        updateState({ currentPolygonCoords: [], polygon: null });
        
        if (window.googleMapsReady) {
            setTimeout(() => {
                if (initMapCallback) {
                    initMapCallback(state, updateState);
                }
            }, 300);
        }
    }
    
    // Le colture vengono caricate automaticamente quando si seleziona una categoria
    modal.classList.add('active');
}

/**
 * Chiude modal e pulisce stato
 * @param {Object} state - State object con { currentTerrenoId, polygon, currentPolygonCoords, isDrawing, map }
 * @param {Function} updateState - Funzione per aggiornare lo state
 */
export function closeTerrenoModal(state, updateState) {
    const modal = document.getElementById('terreno-modal');
    if (modal) {
        modal.classList.remove('active');
    }
    
    // Pulisci mappa
    if (state.polygon) {
        state.polygon.setMap(null);
    }
    
    updateState({ 
        currentTerrenoId: null,
        polygon: null,
        currentPolygonCoords: [],
        isDrawing: false,
        map: null
    });
}

/**
 * Gestisce salvataggio terreno (crea/modifica)
 * @param {Event} e - Event submit form
 * @param {Object} state - State object con { currentTerrenoId, currentTenantId, currentPolygonCoords, polygon }
 * @param {Function} updateState - Funzione per aggiornare lo state
 * @param {Function} getTerreniCollectionCallback - Callback per ottenere collection terreni
 * @param {Function} loadTerreniCallback - Callback per ricaricare terreni dopo salvataggio
 */
export async function handleSaveTerreno(
    e,
    state,
    updateState,
    getTerreniCollectionCallback,
    loadTerreniCallback
) {
    e.preventDefault();
    
    if (!state.currentTenantId) {
        showAlert('Errore: Tenant ID non disponibile', 'error');
        return;
    }
    
    const nomeInput = document.getElementById('terreno-nome');
    const nome = nomeInput ? nomeInput.value.trim() : '';
    if (!nome) {
        showAlert('Il nome terreno è obbligatorio', 'error');
        return;
    }
    
    const colturaInput = document.getElementById('terreno-coltura');
    const coltura = colturaInput ? colturaInput.value.trim() || null : null;
    
    const podereInput = document.getElementById('terreno-podere');
    const podere = podereInput ? podereInput.value.trim() || null : null;

    const tipoCampoInput = document.getElementById('terreno-tipo-campo');
    const tipoCampo = tipoCampoInput && tipoCampoInput.value ? tipoCampoInput.value : null;
    
    const noteInput = document.getElementById('terreno-note');
    const note = noteInput ? noteInput.value.trim() : '';
    
    const tipoPossessoInput = document.getElementById('terreno-tipo-possesso');
    const tipoPossesso = tipoPossessoInput ? tipoPossessoInput.value : 'proprieta';
    
    const dataScadenzaInput = document.getElementById('terreno-data-scadenza-affitto');
    const dataScadenzaAffitto = dataScadenzaInput ? dataScadenzaInput.value : '';
    
    const canoneInput = document.getElementById('terreno-canone-affitto');
    const canoneAffitto = canoneInput ? canoneInput.value : '';
    
    const { serverTimestamp, Timestamp, doc, setDoc, addDoc, collection, getDocs, query, where, updateDoc, deleteField } = await import('../services/firebase-service.js');
    const catasto = leggiCatastoDalForm();
    
    // Prepara dati terreno
    const terrenoData = {
        nome,
        superficie: null,
        coltura: coltura || null,
        podere: podere || null,
        tipoCampo: tipoCampo,
        note: note || null,
        tipoPossesso: tipoPossesso || 'proprieta',
        ...catasto,
        updatedAt: serverTimestamp()
    };
    
    // Aggiungi campi affitto solo se tipo possesso è affitto
    if (tipoPossesso === 'affitto') {
        if (!dataScadenzaAffitto) {
            showAlert('Data scadenza affitto obbligatoria per terreni in affitto', 'error');
            return;
        }
        terrenoData.dataScadenzaAffitto = Timestamp.fromDate(new Date(dataScadenzaAffitto));
        terrenoData.canoneAffitto = canoneAffitto ? parseFloat(canoneAffitto) : null;
    } else {
        // Se è proprietà, rimuovi eventuali campi affitto esistenti
        terrenoData.dataScadenzaAffitto = null;
        terrenoData.canoneAffitto = null;
    }
    
    // Aggiungi coordinate se disponibili
    if (state.currentPolygonCoords && state.currentPolygonCoords.length > 0) {
        // Funzione helper per estrarre lat/lng da oggetto LatLng o oggetto semplice
        const getLatLng = (coord) => {
            if (!coord) return null;
            // Se coord ha metodi lat() e lng(), è un oggetto LatLng di Google Maps
            if (typeof coord.lat === 'function' && typeof coord.lng === 'function') {
                return { lat: coord.lat(), lng: coord.lng() };
            }
            // Altrimenti è già un oggetto semplice con lat e lng
            if (typeof coord.lat === 'number' && typeof coord.lng === 'number') {
                return { lat: coord.lat, lng: coord.lng };
            }
            return null;
        };
        
        // Calcola punto centrale dal poligono
        let sumLat = 0, sumLng = 0;
        let validCoords = 0;
        state.currentPolygonCoords.forEach(coord => {
            const latLng = getLatLng(coord);
            if (latLng) {
                sumLat += latLng.lat;
                sumLng += latLng.lng;
                validCoords++;
            }
        });
        
        if (validCoords > 0) {
            terrenoData.coordinate = {
                lat: sumLat / validCoords,
                lng: sumLng / validCoords
            };
            
            // Converti coordinate poligono in formato serializzabile
            terrenoData.polygonCoords = state.currentPolygonCoords
                .map(coord => getLatLng(coord))
                .filter(coord => coord !== null);
            
            // Calcola superficie dalla mappa (sempre, se mappa tracciata)
            if (window.googleMapsReady && state.polygon && terrenoData.polygonCoords.length >= 3) {
                // Converti in LatLng per il calcolo dell'area se necessario
                const coordsForArea = state.currentPolygonCoords.map(coord => {
                    const latLng = getLatLng(coord);
                    if (latLng && google && google.maps) {
                        return new google.maps.LatLng(latLng.lat, latLng.lng);
                    }
                    return coord;
                }).filter(coord => coord !== null);
                
                if (coordsForArea.length >= 3) {
                    const area = google.maps.geometry.spherical.computeArea(coordsForArea);
                    terrenoData.superficie = area / 10000; // Converti da m² a ettari
                }
            }
        }
    } else {
        // Se non c'è mappa, usa superficie manuale se inserita
        const superficieInput = document.getElementById('terreno-superficie');
        const superficie = superficieInput ? parseFloat(superficieInput.value) || null : null;
        terrenoData.superficie = superficie;
    }
    
    try {
        // IMPORTANTE: getTerreniCollectionCallback è async, quindi serve await
        const terreniCollection = await getTerreniCollectionCallback(state.currentTenantId);
        
        if (!terreniCollection) {
            throw new Error('Collection terreni non disponibile. Verifica che il tenant ID sia corretto.');
        }
        
        // Rimuovi createdAt se presente (per update)
        const dataToSave = { ...terrenoData };
        if (state.currentTerrenoId) {
            delete dataToSave.createdAt;
        }
        
        // Verifica che non ci siano valori undefined che causano problemi
        const cleanedData = {};
        for (const [key, value] of Object.entries(dataToSave)) {
            if (value !== undefined && value !== null) {
                cleanedData[key] = value;
            }
        }
        
        if (state.currentTerrenoId) {
            const esistente = (state.terreni || []).find((t) => t.id === state.currentTerrenoId) || null;
            const categoriaSelect = document.getElementById('terreno-coltura-categoria');
            const { preparaEffettiSalvataggioTerreno, testoCategoriaColtura } = await import('../../shared/js/effetti-salvataggio-terreno.js');
            const categoriaTesto = testoCategoriaColtura(categoriaSelect);
            const db = terreniCollection.firestore;
            const leggi = async (nome) => {
                const snap = await getDocs(query(
                    collection(db, 'tenants', state.currentTenantId, nome),
                    where('terrenoId', '==', state.currentTerrenoId)
                ));
                return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            };
            let vigneti = [];
            let frutteti = [];
            let lavori = [];
            let campagne = [];
            try {
                vigneti = await leggi('vigneti');
                frutteti = await leggi('frutteti');
                lavori = await leggi('lavori');
                campagne = await leggi('seminativi');
            } catch (erroreLettura) {
                console.warn('Lettura collegamenti terreno:', erroreLettura);
                showAlert('Non riesco a controllare i dati collegati, riprova', 'error');
                return;
            }
            const { showConfirmDialog } = await import('../../shared/js/confirm-dialog.js');
            const effetti = await preparaEffettiSalvataggioTerreno({
                esistente,
                nuovo: {
                    coltura: cleanedData.coltura || null,
                    colturaCategoria: categoriaTesto || (esistente && esistente.colturaCategoria) || null,
                    superficie: cleanedData.superficie
                },
                vigneti,
                frutteti,
                lavori,
                campagne,
                conferma: (messaggio) => showConfirmDialog({
                    title: 'Cambio coltura',
                    message: messaggio,
                    confirmLabel: 'Continua',
                    cancelLabel: 'Annulla'
                })
            });
            if (!effetti.procedi) return;
            if (effetti.storico) {
                cleanedData.colturaDal = effetti.storico.colturaDal;
                cleanedData.storicoColture = effetti.storico.storicoColture;
                if (effetti.storico.colturaCategoria) cleanedData.colturaCategoria = effetti.storico.colturaCategoria;
            }
            for (const chiave of chiaviCatastoSvuotate(esistente, catasto)) {
                cleanedData[chiave] = deleteField();
            }
            const terrenoRef = doc(terreniCollection, state.currentTerrenoId);
            await setDoc(terrenoRef, cleanedData, { merge: true });
            const quando = new Date().toISOString();
            for (const impianto of effetti.chiudi) {
                const collezione = impianto.tipo === 'frutteto' ? 'frutteti' : 'vigneti';
                await updateDoc(doc(collection(db, 'tenants', state.currentTenantId, collezione), impianto.id), {
                    statoImpianto: 'chiuso',
                    dataChiusura: quando,
                    motivoChiusura: 'cambio_coltura'
                });
            }
            let lavoriChiusiOk = 0;
            let lavoriChiusiKo = 0;
            if ((effetti.chiudiLavori || []).length) {
                const { liberaMacchineDaLavoro } = await import('../services/lavoro-macchine-lifecycle.js');
                for (const voce of effetti.chiudiLavori) {
                    try {
                        await updateDoc(
                            doc(collection(db, 'tenants', state.currentTenantId, 'lavori'), voce.id),
                            voce.patch
                        );
                        lavoriChiusiOk += 1;
                        try {
                            await liberaMacchineDaLavoro(
                                {
                                    id: voce.id,
                                    macchinaId: voce.macchinaId,
                                    attrezzoId: voce.attrezzoId,
                                    stato: voce.patch.statoPrimaChiusura
                                },
                                { tenantId: state.currentTenantId, lavoriList: lavori }
                            );
                        } catch (errMacchine) {
                            console.warn('Liberazione macchine dopo cambio coltura:', errMacchine);
                        }
                    } catch (errLavoro) {
                        console.error('Chiusura lavoro al cambio coltura:', errLavoro);
                        lavoriChiusiKo += 1;
                    }
                }
            }
            for (const voce of effetti.superfici) {
                if (typeof cleanedData.superficie !== 'number') continue;
                await updateDoc(doc(collection(db, 'tenants', state.currentTenantId, voce.collezione), voce.id), {
                    superficieEttari: cleanedData.superficie
                });
            }
            if (lavoriChiusiKo > 0) {
                showAlert(
                    `Terreno aggiornato, ma la chiusura lavori è incompleta: chiusi ${lavoriChiusiOk}, non chiusi ${lavoriChiusiKo}. Riprova o chiudili da Gestione lavori.`,
                    'error'
                );
            } else {
                const base = effetti.messaggioToast || 'Terreno aggiornato con successo!';
                const extra = effetti.messaggioSuperficie ? ' ' + effetti.messaggioSuperficie : '';
                showAlert(base + extra, 'success');
            }
        } else {
            const { assertCanCreateTerreno } = await import('../services/plan-limits-service.js');
            const limitCheck = await assertCanCreateTerreno(state.currentTenantId);
            if (!limitCheck.ok) {
                showAlert(limitCheck.message, 'error');
                return;
            }
            // Crea
            cleanedData.createdAt = serverTimestamp();
            await addDoc(terreniCollection, cleanedData);
            showAlert('Terreno creato con successo!', 'success');
        }

        document.dispatchEvent(new CustomEvent('gfv:form-salvato', {
            detail: { form: document.getElementById('terreno-form') }
        }));
        closeTerrenoModal(state, updateState);
        if (loadTerreniCallback) {
            await loadTerreniCallback();
        }
    } catch (error) {
        console.error('Errore salvataggio terreno:', error);
        showAlert('Errore nel salvataggio: ' + error.message, 'error');
    }
}

/**
 * Apre modal in modalità modifica
 * @param {string} terrenoId - ID terreno da modificare
 * @param {Function} openTerrenoModalCallback - Callback per aprire modal
 */
export function editTerreno(terrenoId, openTerrenoModalCallback) {
    if (openTerrenoModalCallback) {
        openTerrenoModalCallback(terrenoId);
    }
}

/**
 * Conferma ed elimina terreno
 * @param {string} terrenoId - ID terreno da eliminare
 * @param {Object} state - State object con { terreni, currentTenantId }
 * @param {Function} getTerreniCollectionCallback - Callback per ottenere collection terreni
 * @param {Function} loadTerreniCallback - Callback per ricaricare terreni dopo eliminazione
 */
export async function confirmDeleteTerreno(
    terrenoId,
    state,
    getTerreniCollectionCallback,
    loadTerreniCallback
) {
    const terreno = state.terreni.find(t => t.id === terrenoId);
    if (!terreno) return;

    if (!state.currentTenantId) {
        showAlert('Errore: Tenant ID non disponibile', 'error');
        return;
    }

    try {
        const { doc, deleteDoc } = await import('../services/firebase-service.js');
        const { getCollegamentiTerreno, archiviaTerreno } = await import('../services/terreni-service.js');
        const { eseguiEliminazioneOArchiviazione } = await import('./azione-eliminazione-terreno.js');
        const { showConfirmDialog, showArchiveTerrenoDialog } = await import('../../shared/js/confirm-dialog.js');

        const esito = await eseguiEliminazioneOArchiviazione(terreno, {
            getCollegamentiTerreno,
            archiviaTerreno,
            eliminaTerreno: async (id) => {
                const terreniCollection = await getTerreniCollectionCallback(state.currentTenantId);
                if (!terreniCollection) {
                    throw new Error('Collection terreni non disponibile. Verifica che il tenant ID sia corretto.');
                }
                await deleteDoc(doc(terreniCollection, id));
            },
            confirm: (messaggio) => showConfirmDialog({
                title: 'Elimina terreno',
                message: messaggio,
                confirmLabel: 'Elimina',
                cancelLabel: 'Annulla'
            }),
            chiediArchiviazione: showArchiveTerrenoDialog,
            avvisa: (messaggio, tipo) => showAlert(messaggio, tipo || 'error')
        });

        if (esito.azione === 'eliminato') {
            showAlert('Terreno eliminato con successo!', 'success');
        } else if (esito.azione === 'archiviato') {
            showAlert('Terreno archiviato. Lo storico resta consultabile e puoi ripristinarlo quando vuoi.', 'success');
        } else if (esito.azione === 'errore' && esito.messaggio) {
            showAlert(esito.messaggio, 'error');
        }

        if (esito.azione === 'eliminato' || esito.azione === 'archiviato') {
            if (loadTerreniCallback) await loadTerreniCallback();
        }
    } catch (error) {
        console.error('Errore eliminazione terreno:', error);
        showAlert('Errore nell\'eliminazione: ' + error.message, 'error');
    }
}

export async function ripristinaTerrenoUi(terrenoId, loadTerreniCallback) {
    if (!confirm('Ripristinare questo terreno negli elenchi? I vigneti e i frutteti chiusi con l\'archiviazione restano nello storico.')) {
        return;
    }
    try {
        const { ripristinaTerreno } = await import('../services/terreni-service.js');
        await ripristinaTerreno(terrenoId);
        showAlert('Terreno ripristinato.', 'success');
        if (loadTerreniCallback) await loadTerreniCallback();
    } catch (error) {
        console.error('Errore ripristino terreno:', error);
        const testo = error && error.message ? error.message : '';
        showAlert(error && error.limitePiano ? testo : ('Errore nel ripristino: ' + testo), 'error');
    }
}

/**
 * Mostra/nasconde campi affitto in base a tipo possesso
 */
export function toggleDataScadenzaAffitto() {
    const tipoPossessoSelect = document.getElementById('terreno-tipo-possesso');
    const affittoFields = document.getElementById('affitto-fields');
    const affittoCanoneField = document.getElementById('affitto-canone-field');
    const dataScadenzaInput = document.getElementById('terreno-data-scadenza-affitto');
    
    if (!tipoPossessoSelect) return;
    
    const tipoPossesso = tipoPossessoSelect.value;
    
    if (tipoPossesso === 'affitto') {
        if (affittoFields) affittoFields.style.display = 'block';
        if (affittoCanoneField) affittoCanoneField.style.display = 'block';
        if (dataScadenzaInput) dataScadenzaInput.required = true;
    } else {
        if (affittoFields) affittoFields.style.display = 'none';
        if (affittoCanoneField) affittoCanoneField.style.display = 'none';
        if (dataScadenzaInput) {
            dataScadenzaInput.required = false;
            dataScadenzaInput.value = '';
        }
        const canoneInput = document.getElementById('terreno-canone-affitto');
        if (canoneInput) canoneInput.value = '';
    }
}

/**
 * Aggiorna dropdown colture in base alla categoria selezionata
 * @param {Object} state - State object con { colturePerCategoriaTerreni, polygon, isDrawing }
 * @param {Function} updateState - Funzione per aggiornare lo state
 * @param {Function} getColturaColorCallback - Callback per ottenere colore coltura
 */
export function updateColtureDropdownTerreni(state, updateState, getColturaColorCallback) {
    const categoriaSelect = document.getElementById('terreno-coltura-categoria');
    const colturaSelect = document.getElementById('terreno-coltura');
    
    // Aggiorna colore poligono se sta tracciando
    if (state.polygon && state.isDrawing && getColturaColorCallback) {
        const colors = getColturaColorCallback();
        state.polygon.setOptions({
            fillColor: colors.fill + '80',
            strokeColor: colors.stroke
        });
    }
    
    if (!categoriaSelect || !colturaSelect) {
        console.warn('⚠️ updateColtureDropdownTerreni: dropdown non trovati');
        return;
    }
    
    const categoriaId = categoriaSelect.value;
    const previousColtura = colturaSelect.value || null;
    
    // Reset dropdown colture
    colturaSelect.innerHTML = '<option value="">-- Seleziona coltura --</option>';
    
    if (!categoriaId) {
        colturaSelect.innerHTML = '<option value="">-- Seleziona prima la categoria --</option>';
        return;
    }
    
    // Popola con le colture della categoria selezionata
    // «Tutti» è solo da filtro: mai come scelta nel form terreno
    const coltureCategoria = dedupePerNome(state.colturePerCategoriaTerreni?.[categoriaId] || [])
        .filter((c) => !isVoceTutti(c && c.nome != null ? c.nome : c));
    
    if (coltureCategoria.length === 0) {
        colturaSelect.innerHTML = '<option value="">-- Nessuna coltura disponibile per questa categoria --</option>';
        return;
    }
    
    // Ordina per nome
    coltureCategoria.sort((a, b) => {
        const nomeA = (a.nome || '').toLowerCase();
        const nomeB = (b.nome || '').toLowerCase();
        return nomeA.localeCompare(nomeB);
    });
    
    coltureCategoria.forEach((coltura) => {
        const nomeColtura = coltura.nome || coltura;
        const option = document.createElement('option');
        option.value = nomeColtura;
        option.textContent = nomeColtura;
        colturaSelect.appendChild(option);
    });

    if (previousColtura && coltureCategoria.some((c) => (c.nome || c) === previousColtura)) {
        colturaSelect.value = previousColtura;
    }
}

/**
 * Setup listener per aggiornare colore poligono quando cambia coltura
 * @param {Object} state - State object con { polygon, isDrawing }
 * @param {Function} getColturaColorCallback - Callback per ottenere colore coltura
 */
export function setupColturaColorListener(state, getColturaColorCallback) {
    const colturaSelect = document.getElementById('terreno-coltura');
    if (colturaSelect && getColturaColorCallback) {
        colturaSelect.addEventListener('change', function() {
            if (state.polygon && state.isDrawing) {
                const colors = getColturaColorCallback();
                state.polygon.setOptions({
                    fillColor: colors.fill + '80',
                    strokeColor: colors.stroke
                });
            }
        });
    }
}




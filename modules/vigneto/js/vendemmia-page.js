/**
 * Pagina Vendemmia vigneto.
 * L'HTML in views/ resta la struttura; qui c'è il comportamento.
 * Gli import dinamici via resolvePath restano relativi all'URL della pagina.
 * @module modules/vigneto/js/vendemmia-page
 */

import { formatDateLikeToItalianLongLocal, dateLikeToLocalCalendarIso } from '../../../core/js/date-format-it.js';
import { formatEuroIt, formatHaIt, formatDecimaleIt } from '../../../shared/js/formato-quantita.js';
import { getCurrentPositionGeo, geolocationErrorMessage } from '../../../core/js/geo-capture.js';
import { resolvePath } from '../../../core/js/gfv-path.js';
import { resolveAuthUser, loginPageUrl } from '../../../core/js/simulator-standalone-page.js';
import { getVendemmie, getVendemmia, createVendemmia, updateVendemmia, deleteVendemmia } from '../services/vendemmia-service.js';
import { getAllVigneti } from '../services/vigneti-service.js';
import { getAllMacchine } from '../../../modules/parco-macchine/services/macchine-service.js';
import { resolveEffectiveModules } from '../../../core/utils/module-access-resolver.js';
import { richiediModulo } from '../../../core/js/module-page-guard.js';
import { tieniImpiantoNellaTendina } from '../../../shared/js/impianto-tendina.js';
import { htmlAzioniRegistro, isRegistroSolaLettura } from '../../../shared/js/storico-sola-lettura.js';
import { getDestinazioneLabel } from '../../../shared/js/destinazione-vendemmia.js';
import { aggiornaAvvisoCarenzaVendemmiaOra, azzeraAvvisoCarenzaRaccolta, installaAvvisoCarenzaVendemmia } from '../../../shared/js/avviso-carenza-raccolta.js';
import { ensureGoogleMapsReady } from '../../../shared/js/google-maps-ready.js';

// Import dinamici dei servizi core con risoluzione percorsi per GitHub Pages
const lavoriServiceModule = await import(resolvePath('../../../core/services/lavori-service.js'));
const attivitaServiceModule = await import(resolvePath('../../../core/services/attivita-service.js'));
const terreniServiceModule = await import(resolvePath('../../../core/services/terreni-service.js'));
const firebaseServiceModule = await import(resolvePath('../../../core/services/firebase-service.js'));
const tenantServiceModule = await import(resolvePath('../../../core/services/tenant-service.js'));
const authServiceModule = await import(resolvePath('../../../core/services/auth-service.js'));

const { getLavoro } = lavoriServiceModule;
const { getAttivita } = attivitaServiceModule;
const { getTerreno } = terreniServiceModule;
const { getAuthInstance, getDb, onAuthStateChanged, getDoc, doc, collection, getDocs, query, where } = firebaseServiceModule;
const { getCurrentTenantId, getCurrentTenant, initializeTenantService } = tenantServiceModule;
const { initializeAuthService } = authServiceModule;

let vendemmie = [];
let allVendemmie = []; // Tutte le vendemmie (senza filtri)
let vigneti = [];
let operai = [];
let macchine = [];
let currentEditingId = null;
let currentVignetoId = null;
let posizioneRilevamentoForm = null; // {lat, lng, accuracyMeters, source}

// Variabili per mappa tracciamento poligono
let mappaVendemmia = null;
let poligonoVendemmia = null;
let terrenoPolygon = null;
let terrenoBoundaryCoords = []; // Coordinate del confine del terreno (per snap)
let isDrawingPolygon = false;
let poligonoCoords = [];
let firstPoint = null; // Primo punto del poligono (per chiusura automatica)
let currentVignetoForMap = null;

// Costanti per snap e tolleranza
const SNAP_DISTANCE_METERS = 5; // Distanza massima per snap al confine (5 metri)
const VERTEX_SNAP_DISTANCE_METERS = 8; // Distanza massima per snap ai vertici (8 metri)

async function init() {
    try {
        const auth = getAuthInstance();
        const db = getDb();
        
        // 2. Inizializza servizi
        initializeAuthService();
        initializeTenantService();
        
        // 3. Verifica autenticazione con onAuthStateChanged
        onAuthStateChanged(auth, async (user) => {
            if (!user) user = await resolveAuthUser(auth);
            if (!user) {
                window.location.href = await loginPageUrl('../../../core/auth/login-standalone.html');
                return;
            }
            
            try {
                // Carica dati utente
                const userDoc = await getDoc(doc(db, 'users', user.uid));
                if (!userDoc.exists()) {
                    window.location.href = await loginPageUrl('../../../core/auth/login-standalone.html');
                    return;
                }
                
                const userData = userDoc.data();
                
                // 4. Verifica che il modulo vigneto sia attivo
                const tenantId = getCurrentTenantId();
                
                if (tenantId) {
                    const tenant = await getCurrentTenant();
                    const modules = resolveEffectiveModules(tenant);
                    
                    // Inizializza context Tony con i moduli attivi usando helper
                    if (window.Tony && window.Tony.initContextWithModules) {
                        window.Tony.initContextWithModules(modules);
                    } else {
                        var initTonyContext = function(retries) {
                            retries = retries || 0;
                            if (window.Tony && typeof window.Tony.setContext === 'function') {
                                window.Tony.setContext('dashboard', {
                                    info_azienda: { moduli_attivi: modules },
                                    moduli_attivi: modules
                                });
                                console.log('[Vendemmia] Context Tony inizializzato con moduli:', modules);
                            } else if (retries < 10) {
                                setTimeout(function() { initTonyContext(retries + 1); }, 500);
                            }
                        };
                        initTonyContext();
                    }
                    
                    if (tenant) {
                        // Salva stato modulo manodopera globalmente
                        window.hasManodoperaModule = modules.includes('manodopera');
                    }
                    if (!richiediModulo(tenant, 'vigneto')) return;
                }

                // 5. Carica dati
                await loadVigneti();
                await loadOperai();
                await loadMacchine();
                await loadVendemmie();

                // §15.6 hub entry: vendemmie incomplete (fasce §15.5, una volta per ingresso)
                try {
                    const { runTonyProactiveHubBriefing } = await import('../../../core/js/tony-proactive-hub-briefing.js');
                    const { countVendemmieIncomplete } = await import('../../../core/config/tony-proactive-signals.js');
                    const tenant = await getCurrentTenant();
                    const modules = resolveEffectiveModules(tenant);
                    const incomplete = countVendemmieIncomplete(allVendemmie || []);
                    runTonyProactiveHubBriefing({
                        hubId: 'vendemmia',
                        tenantId: getCurrentTenantId(),
                        roles: Array.isArray(userData.ruoli) ? userData.ruoli : ['manager'],
                        availableModules: modules,
                        counts: { vendemmieIncomplete: incomplete },
                        speak: true,
                    });
                } catch (eHub) {
                    console.warn('[Tony] hub briefing vendemmia:', eHub);
                }
            } catch (error) {
                console.error('[VENDEMMIA] Errore in onAuthStateChanged:', error);
                alert('Errore nel caricamento dei dati: ' + error.message);
            }
        });
    } catch (error) {
        console.error('[VENDEMMIA] Errore inizializzazione:', error);
        alert('Errore nel caricamento dei dati: ' + error.message);
    }
}

async function loadVigneti() {
    try {
        vigneti = await getAllVigneti();
        const vignetoSelect = document.getElementById('vignetoId');
        const filterVigneto = document.getElementById('filter-vigneto');
        
        vignetoSelect.innerHTML = '<option value="">Seleziona vigneto</option>';
        filterVigneto.innerHTML = '<option value="">Tutti i vigneti</option>';
        
        vigneti.filter((v) => v.statoImpianto !== 'chiuso').forEach(vigneto => {
            const option = `<option value="${vigneto.id}">${vigneto.varieta} - ${vigneto.superficieEttari} ha</option>`;
            vignetoSelect.innerHTML += option;
            filterVigneto.innerHTML += option;
        });

        // Popola filtri varietà
        const varietaSet = new Set(vigneti.map(v => v.varieta).filter(Boolean));
        const filterVarieta = document.getElementById('filter-varieta');
        varietaSet.forEach(varieta => {
            filterVarieta.innerHTML += `<option value="${varieta}">${varieta}</option>`;
        });
    } catch (error) {
        console.error('Errore caricamento vigneti:', error);
    }
}

async function loadOperai() {
    try {
        const tenantId = getCurrentTenantId();
        if (!tenantId) {
            operai = [];
            return;
        }
        
        const db = getDb();
        const usersRef = collection(db, 'users');
        const q = query(
            usersRef,
            where('tenantId', '==', tenantId),
            where('ruoli', 'array-contains', 'operaio'),
            where('stato', '==', 'attivo')
        );
        const snapshot = await getDocs(q);
        
        operai = [];
        snapshot.forEach(doc => {
            operai.push({ id: doc.id, ...doc.data() });
        });
        
        // Ordina operai per nome
        operai.sort((a, b) => {
            const nomeA = `${a.nome || ''} ${a.cognome || ''}`.trim() || a.email || '';
            const nomeB = `${b.nome || ''} ${b.cognome || ''}`.trim() || b.email || '';
            return nomeA.localeCompare(nomeB);
        });
        
        const operaiSelect = document.getElementById('operai');
        operaiSelect.innerHTML = '';
        
        if (operai.length === 0) {
            const option = document.createElement('option');
            option.value = '';
            option.textContent = 'Nessun operaio disponibile';
            operaiSelect.appendChild(option);
            operaiSelect.disabled = true;
            return;
        }
        
        operaiSelect.disabled = false;
        operai.forEach(operaio => {
            const option = document.createElement('option');
            option.value = operaio.id;
            const nomeCompleto = `${operaio.nome || ''} ${operaio.cognome || ''}`.trim() || operaio.email || operaio.id;
            const tipoOperaio = operaio.tipoOperaio ? ` (${operaio.tipoOperaio})` : '';
            option.textContent = `${nomeCompleto}${tipoOperaio}`;
            operaiSelect.appendChild(option);
        });
    } catch (error) {
        console.error('[VENDEMMIA] Errore caricamento operai:', error);
        operai = [];
        const operaiSelect = document.getElementById('operai');
        if (operaiSelect) {
            operaiSelect.innerHTML = '<option value="">Errore caricamento operai</option>';
            operaiSelect.disabled = true;
        }
    }
}

async function loadMacchine() {
    try {
        console.log('[VENDEMMIA] loadMacchine chiamata');
        // Carica macchine solo per la sezione "Dati Lavoro" (sola lettura)
        // Il campo dropdown macchine è stato rimosso
        macchine = await getAllMacchine();
        console.log('[VENDEMMIA] loadMacchine completata:', { 
            macchineLength: macchine ? macchine.length : 0,
            primeMacchine: macchine && macchine.length > 0 ? macchine.slice(0, 3).map(m => ({ id: m.id, nome: m.nome || m.marca })) : []
        });
    } catch (error) {
        console.error('[VENDEMMIA] Errore caricamento macchine:', error);
    }
}

async function loadVendemmie() {
    try {
        document.getElementById('loading').style.display = 'block';
        document.getElementById('vendemmie-table').style.display = 'none';
        document.getElementById('empty-state').style.display = 'none';

        // Carica tutte le vendemmie di tutti i vigneti
        allVendemmie = [];
        for (const vigneto of vigneti) {
            try {
                const vendemmieVigneto = await getVendemmie(vigneto.id);
                const vendemmieConNome = vendemmieVigneto.map(v => ({
                    ...v, 
                    vignetoNome: vigneto.varieta
                }));
                allVendemmie.push(...vendemmieConNome);
            } catch (error) {
                console.error(`Errore caricamento vendemmie per vigneto ${vigneto.id}:`, error);
            }
        }

        // Popola filtro varietà con tutte le varietà disponibili
        const varietaSet = new Set(allVendemmie.map(v => v.varieta).filter(Boolean));
        const filterVarieta = document.getElementById('filter-varieta');
        if (filterVarieta) {
            filterVarieta.innerHTML = '<option value="">Tutte le varietà</option>';
            varietaSet.forEach(varieta => {
                filterVarieta.innerHTML += `<option value="${varieta}">${varieta}</option>`;
            });
        }
        // Popola filtro anno con tutti gli anni disponibili
        const anniSet = new Set();
        allVendemmie.forEach(v => {
            if (v.data) {
                const dataVendemmia = v.data instanceof Date 
                    ? v.data 
                    : (v.data?.toDate ? v.data.toDate() : new Date(v.data));
                anniSet.add(dataVendemmia.getFullYear());
            }
        });
        const filterAnno = document.getElementById('filter-anno');
        if (filterAnno) {
            const anniArray = Array.from(anniSet).sort((a, b) => b - a); // Ordine decrescente
            filterAnno.innerHTML = '<option value="">Tutti gli anni</option>';
            anniArray.forEach(anno => {
                filterAnno.innerHTML += `<option value="${anno}">${anno}</option>`;
            });
        }
        // Applica filtri (o mostra tutte se nessun filtro attivo)
        applyFilters();
    } catch (error) {
        console.error('Errore caricamento vendemmie:', error);
        alert('Errore nel caricamento delle vendemmie: ' + error.message);
    } finally {
        document.getElementById('loading').style.display = 'none';
    }
}

function syncTonyTableDataVendemmia() {
    const n = vendemmie.length;
    const byVarieta = {};
    vendemmie.forEach((v) => {
        const name = (v.varieta && String(v.varieta).trim()) || '';
        if (!name) return;
        const qRaw = v.quantitaQli;
        const q = typeof qRaw === 'number' && !isNaN(qRaw) ? qRaw : 0;
        if (!byVarieta[name]) {
            byVarieta[name] = { varieta: name, totaleQli: 0, numeroVendemmie: 0 };
        }
        byVarieta[name].totaleQli += q;
        byVarieta[name].numeroVendemmie += 1;
    });
    const vendemmiaAggregates = Object.keys(byVarieta).sort(function (a, b) {
        return a.localeCompare(b, 'it', { sensitivity: 'base' });
    }).map(function (k) {
        const row = byVarieta[k];
        return {
            varieta: row.varieta,
            totaleQli: Math.round(row.totaleQli * 100) / 100,
            numeroVendemmie: row.numeroVendemmie
        };
    });
    let summary = n === 0
        ? 'Nessuna vendemmia in elenco con i filtri attuali.'
        : (n === 1 ? '1 vendemmia in elenco (filtri attuali).' : `${n} vendemmie in elenco (filtri attuali).`);
    if (vendemmiaAggregates.length > 0) {
        const parts = vendemmiaAggregates.map(function (a) {
            return `${a.varieta}: ${a.totaleQli} quintali totali (${a.numeroVendemmie} vendemmie)`;
        });
        summary += ' Totali per varietà (lista filtrata): ' + parts.join('; ') + '.';
    }
    const items = vendemmie.map((v) => ({
        id: v.id,
        vignetoId: v.vignetoId,
        data: dateLikeToLocalCalendarIso(v.data),
        dataItaliana: formatDateLikeToItalianLongLocal(v.data),
        vignetoNome: v.vignetoNome || '',
        varieta: v.varieta || '',
        quantitaQli: v.quantitaQli,
        quantitaEttari: v.quantitaEttari,
        resaQliHa: v.resaQliHa,
        destinazione: v.destinazione || '',
        statoCompleta: v.quantitaQli != null && v.quantitaQli > 0 && v.quantitaEttari != null && v.quantitaEttari > 0 && v.destinazione && String(v.destinazione).trim().length > 0,
        lavoroId: v.lavoroId || null
    }));
    window.currentTableData = {
        pageType: 'vendemmia',
        summary,
        items,
        vendemmiaAggregates
    };
    if (window.Tony && typeof window.Tony.setContext === 'function') {
        const page = (window.Tony && window.Tony.context && window.Tony.context.page) || {};
        window.Tony.setContext('page', Object.assign({}, page, {
            tableDataSummary: window.currentTableData.summary,
            currentTableData: window.currentTableData
        }));
    }
    window.dispatchEvent(new CustomEvent('table-data-ready', {
        detail: { currentTableData: window.currentTableData }
    }));
}

function renderVendemmie() {
    const tbody = document.getElementById('vendemmie-tbody');
    tbody.innerHTML = '';

    if (vendemmie.length === 0) {
        document.getElementById('empty-state').style.display = 'block';
        syncTonyTableDataVendemmia();
        return;
    }

    document.getElementById('vendemmie-table').style.display = 'table';

    vendemmie.forEach(vendemmia => {
        const dataFormattata = formatDateLikeToItalianLongLocal(vendemmia.data) || '-';

        // Verifica se vendemmia è completa
        const isCompleta = vendemmia.quantitaQli !== null && 
                           vendemmia.quantitaQli > 0 && 
                           vendemmia.quantitaEttari !== null && 
                           vendemmia.quantitaEttari > 0 && 
                           getDestinazioneLabel(vendemmia.destinazione) !== '-';
        
        const statoBadge = isCompleta 
            ? '<span class="badge badge-completa">✓ Completa</span>'
            : '<span class="badge badge-incompleta">⚠ Incompleta</span>';
        
        const linkLavoro = vendemmia.lavoroId 
            ? `<br><a href="../../../core/admin/gestione-lavori-standalone.html?lavoroId=${vendemmia.lavoroId}" class="link-lavoro" target="_blank">🔗 Vedi Lavoro</a>`
            : '';
        const pos = vendemmia.posizioneRilevamento;
        const posLabel = (pos && typeof pos.lat === 'number' && typeof pos.lng === 'number')
            ? (() => {
                const source = pos.source === 'map' ? 'MAPPA' : 'GPS';
                const sourceColor = source === 'MAPPA' ? '#1976D2' : '#2E7D32';
                const acc = pos.accuracyMeters != null ? ` (±${Math.round(pos.accuracyMeters)} m)` : '';
                return `<a href="https://www.google.com/maps?q=${pos.lat},${pos.lng}" target="_blank" rel="noopener">📍 ${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}</a>${acc}<br><span style="display:inline-block;margin-top:4px;padding:2px 6px;border-radius:10px;font-size:11px;background:${sourceColor};color:#fff;font-weight:600;">${source}</span>`;
            })()
            : '';

        const row = `
            <tr>
                <td>${dataFormattata}</td>
                <td>${vendemmia.vignetoNome || '-'}</td>
                <td><strong>${vendemmia.varieta || '-'}</strong></td>
                <td>${vendemmia.quantitaQli ? Number(vendemmia.quantitaQli).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}</td>
                <td>${vendemmia.quantitaEttari ? Number(vendemmia.quantitaEttari).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}</td>
                <td>${vendemmia.resaQliHa ? Number(vendemmia.resaQliHa).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}</td>
                <td>${vendemmia.gradazione ? Number(vendemmia.gradazione).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '-'}</td>
                <td>${getDestinazioneLabel(vendemmia.destinazione)}</td>
                <td style="font-size:12px;line-height:1.35;">${posLabel || '-'}</td>
                <td>${statoBadge}${linkLavoro}</td>
                <td>${vendemmia.costoTotale ? formatEuroIt(vendemmia.costoTotale) : '0,00'}</td>
                <td class="actions-cell">
                    ${htmlAzioniRegistro(
                        isRegistroSolaLettura({
                            registro: vendemmia,
                            impianto: vigneti.find((v) => v.id === vendemmia.vignetoId)
                        }),
                        `<button class="btn btn-sm btn-primary" onclick="editVendemmia('${vendemmia.vignetoId}', '${vendemmia.id}')">✏️ Modifica</button>
                    <button class="btn btn-sm btn-danger" onclick="deleteVendemmiaConfirm('${vendemmia.vignetoId}', '${vendemmia.id}')">🗑️ Elimina</button>`
                    )}
                </td>
            </tr>
        `;
        tbody.innerHTML += row;
    });
    syncTonyTableDataVendemmia();
}

window.onVignetoChange = function() {
    const vignetoId = document.getElementById('vignetoId').value;
    const vigneto = vigneti.find(v => v.id === vignetoId);
    
    if (vigneto) {
        document.getElementById('varieta').value = vigneto.varieta || '';
        document.getElementById('vigneto-id-hidden').value = vignetoId;
        currentVignetoId = vignetoId;
    }
};

window.calcolaResa = function() {
    const quantitaQli = parseFloat(document.getElementById('quantitaQli').value) || 0;
    const quantitaEttari = parseFloat(document.getElementById('quantitaEttari').value) || 0;
    
    if (quantitaEttari > 0) {
        const resa = quantitaQli / quantitaEttari;
        document.getElementById('resa-calcolata').textContent = Number(resa).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        document.getElementById('resa-info').style.display = 'block';
    } else {
        document.getElementById('resa-info').style.display = 'none';
    }
};

window.openCreateModal = function() {
    currentEditingId = null;
    currentVignetoId = null;
    document.getElementById('modal-title').textContent = 'Nuova Vendemmia';
    document.getElementById('vendemmia-form').reset();
    document.getElementById('vendemmia-id').value = '';
    document.getElementById('vigneto-id-hidden').value = '';
    document.getElementById('lavoro-id-hidden').value = '';
    document.getElementById('resa-info').style.display = 'none';
    document.getElementById('dati-lavoro-section').style.display = 'none';
    
    // Reset poligono
    poligonoCoords = [];
    if (poligonoVendemmia) {
        poligonoVendemmia.setMap(null);
        poligonoVendemmia = null;
    }
    const poligonoInfo = document.getElementById('poligono-info');
    if (poligonoInfo) {
        poligonoInfo.style.display = 'none';
    }
    posizioneRilevamentoForm = null;
    const inclPos = document.getElementById('vendemmia-includi-posizione');
    if (inclPos) inclPos.checked = false;
    updatePosizioneVendemmiaStatus();
    
    // Reset tabella operai e totale
    const tbody = document.getElementById('operai-tabella-body');
    const footer = document.getElementById('operai-tabella-footer');
    if (tbody) {
        tbody.innerHTML = '';
    }
    if (footer) {
        footer.style.display = 'none';
        const totaleElement = document.getElementById('totale-ore-operai');
        if (totaleElement) {
            totaleElement.textContent = '0.0';
        }
    }
    
    // Reset tabella macchine
    const tbodyMacchine = document.getElementById('macchine-tabella-body');
    if (tbodyMacchine) {
        tbodyMacchine.innerHTML = '';
    }
    
    // Gestisci sezione operai in base a modulo manodopera
    const hasManodopera = window.hasManodoperaModule || false;
    const operaiDropdownSection = document.getElementById('operai-dropdown-section');
    const operaiTabellaSection = document.getElementById('operai-tabella-section');
    const macchineTabellaSection = document.getElementById('macchine-tabella-section');
    const operaiSelect = document.getElementById('operai');
    
    // SEMPRE usa tabella editabile per vendemmie (indipendentemente dal modulo manodopera)
    if (operaiDropdownSection) operaiDropdownSection.style.display = 'none';
    if (operaiTabellaSection) operaiTabellaSection.style.display = 'block';
    // Rimuovi required dal dropdown quando si usa tabella editabile
    if (operaiSelect) {
        operaiSelect.removeAttribute('required');
    }
    // Pulisci tabella e aggiungi una riga vuota
    // tbody è già dichiarato sopra (riga 1196), riutilizziamo quello
    if (tbody) {
        tbody.innerHTML = '';
        aggiungiRigaOperaio();
    }
    
    // Nascondi tabella macchine per nuova vendemmia (non c'è ancora attività collegata)
    if (macchineTabellaSection) {
        macchineTabellaSection.style.display = 'none';
    }
    
    // Campi macchine/ore rimossi - non più necessari
    
    document.getElementById('vendemmia-modal').classList.add('active');
    aggiornaAvvisoCarenzaVendemmiaOra();
};

window.closeModal = function() {
    document.getElementById('vendemmia-modal').classList.remove('active');
    azzeraAvvisoCarenzaRaccolta();
    currentEditingId = null;
    currentVignetoId = null;
    
    // Reset poligono (ma mantieni se è stato salvato)
    // Il poligono verrà ricaricato quando si riapre la vendemmia
};

window.editVendemmia = async function(vignetoId, vendemmiaId) {
    try {
        const vendemmia = await getVendemmia(vignetoId, vendemmiaId);
        if (!vendemmia) return;

        currentEditingId = vendemmiaId;
        currentVignetoId = vignetoId;
        document.getElementById('modal-title').textContent = 'Modifica Vendemmia';
        document.getElementById('vendemmia-id').value = vendemmiaId;
        document.getElementById('vigneto-id-hidden').value = vignetoId;
        
        // Gestisci collegamento lavoro
        const lavoroIdHidden = document.getElementById('lavoro-id-hidden');
        const datiLavoroSection = document.getElementById('dati-lavoro-section');
        
        // Gestisci sezione operai in base a modulo manodopera e collegamento lavoro
        const hasManodopera = window.hasManodoperaModule || false;
        const operaiDropdownSection = document.getElementById('operai-dropdown-section');
        const operaiTabellaSection = document.getElementById('operai-tabella-section');
        const macchineTabellaSection = document.getElementById('macchine-tabella-section');
        
        // Variabile per salvare superficie vendemmiata calcolata dal lavoro
        let superficieVendemmiataDalLavoro = null;
        
        if (vendemmia.lavoroId) {
            lavoroIdHidden.value = vendemmia.lavoroId;
            datiLavoroSection.style.display = 'block';
            // Carica dati lavoro e calcola superficie vendemmiata
            superficieVendemmiataDalLavoro = await loadDatiLavoro(vendemmia.lavoroId);
            
            // Se collegata a lavoro: nascondi entrambe le sezioni (dati vengono dal lavoro)
            if (operaiDropdownSection) operaiDropdownSection.style.display = 'none';
            if (operaiTabellaSection) operaiTabellaSection.style.display = 'none';
            
            // Rimuovi required dal campo operai quando è nascosto (per evitare errori di validazione)
            const operaiSelect = document.getElementById('operai');
            if (operaiSelect) {
                operaiSelect.removeAttribute('required');
            }
        } else {
            lavoroIdHidden.value = '';
            datiLavoroSection.style.display = 'none';
            
            // SEMPRE usa tabella editabile per vendemmie (indipendentemente dal modulo manodopera)
            if (operaiDropdownSection) operaiDropdownSection.style.display = 'none';
            if (operaiTabellaSection) operaiTabellaSection.style.display = 'block';
            
            // Rimuovi required dal dropdown quando si usa tabella editabile
            const operaiSelect = document.getElementById('operai');
            if (operaiSelect) {
                operaiSelect.removeAttribute('required');
            }
            // NON popolare qui - verrà popolato più avanti dopo aver compilato tutti i campi
            
            // Mostra anche tabella macchine
            if (macchineTabellaSection) {
                macchineTabellaSection.style.display = 'block';
                
                // Assicurati che le macchine siano caricate prima di usarle
                if (!macchine || macchine.length === 0) {
                    await loadMacchine();
                }
                
                // Carica macchine dalla vendemmia o dall'attività
                await caricaMacchinePerVendemmia(vendemmia);
            }
        }
        
        // Popola form. In modifica resta il vigneto della riga, anche se è chiuso.
        const selectVigneto = document.getElementById('vignetoId');
        tieniImpiantoNellaTendina(
            selectVigneto,
            vigneti.find((v) => v.id === vignetoId),
            (v) => `${v.varieta} - ${v.superficieEttari} ha`
        );
        selectVigneto.value = vignetoId;
        onVignetoChange();
        
        const dataVendemmia = vendemmia.data instanceof Date 
            ? vendemmia.data 
            : (vendemmia.data?.toDate ? vendemmia.data.toDate() : new Date(vendemmia.data));
        document.getElementById('data').value = dataVendemmia.toISOString().split('T')[0];
        document.getElementById('quantitaQli').value = vendemmia.quantitaQli || '';
        
        // Precompila superficie vendemmiata
        let superficieVendemmiata = null;
        
        // Prova a prendere dalla vendemmia
        if (vendemmia.quantitaEttari !== null && vendemmia.quantitaEttari !== undefined) {
            superficieVendemmiata = parseFloat(vendemmia.quantitaEttari);
            if (isNaN(superficieVendemmiata) || superficieVendemmiata <= 0) {
                superficieVendemmiata = null;
            }
        }
        
        // Se non c'è o è 0, e c'è un lavoro collegato, usa quella del lavoro
        if ((!superficieVendemmiata || superficieVendemmiata === 0) && vendemmia.lavoroId && superficieVendemmiataDalLavoro) {
            superficieVendemmiata = superficieVendemmiataDalLavoro;
        }
        
        const quantitaEttariInput = document.getElementById('quantitaEttari');
        if (quantitaEttariInput) {
            if (superficieVendemmiata && superficieVendemmiata > 0) {
                quantitaEttariInput.value = superficieVendemmiata.toFixed(2);
                // Ricalcola resa se quantità è già compilata
                calcolaResa();
            } else {
                quantitaEttariInput.value = '';
            }
        }
        
        // Carica poligono esistente se presente (salva coordinate per uso futuro)
        if (vendemmia.poligonoVendemmiato && vendemmia.poligonoVendemmiato.length >= 3) {
            // Salva coordinate come array di oggetti {lat, lng} per uso futuro
            poligonoCoords = vendemmia.poligonoVendemmiato.map(c => {
                // Se sono già LatLng, mantienili, altrimenti crea oggetti semplici
                if (c.lat && c.lng) {
                    return { lat: c.lat, lng: c.lng };
                }
                return c;
            });
            const poligonoInfo = document.getElementById('poligono-info');
            if (poligonoInfo) {
                poligonoInfo.style.display = 'block';
            }
        } else {
            poligonoCoords = [];
            const poligonoInfo = document.getElementById('poligono-info');
            if (poligonoInfo) {
                poligonoInfo.style.display = 'none';
            }
            if (vendemmia.lavoroId) {
                const fromLavoro = await loadPoligonoFromZoneLavorate(vendemmia.lavoroId);
                if (fromLavoro && fromLavoro.length >= 3) {
                    poligonoCoords = fromLavoro.map(c => ({ lat: c.lat, lng: c.lng }));
                    if (poligonoInfo) poligonoInfo.style.display = 'block';
                }
            }
        }
        
        document.getElementById('gradazione').value = vendemmia.gradazione || '';
        document.getElementById('acidita').value = vendemmia.acidita || '';
        document.getElementById('ph').value = vendemmia.ph || '';
        document.getElementById('destinazione').value = vendemmia.destinazione || '';
        document.getElementById('note').value = vendemmia.note || '';
        posizioneRilevamentoForm = vendemmia.posizioneRilevamento && typeof vendemmia.posizioneRilevamento.lat === 'number'
            ? {
                lat: vendemmia.posizioneRilevamento.lat,
                lng: vendemmia.posizioneRilevamento.lng,
                accuracyMeters: vendemmia.posizioneRilevamento.accuracyMeters || null,
                source: vendemmia.posizioneRilevamento.source || 'gps'
            }
            : null;
        const inclPos = document.getElementById('vendemmia-includi-posizione');
        if (inclPos) inclPos.checked = !!posizioneRilevamentoForm;
        updatePosizioneVendemmiaStatus();

        // Popola operai (solo se non collegata a lavoro)
        // La logica di popolamento è già gestita sopra in base a hasManodopera
        // hasManodopera, operaiDropdownSection e operaiTabellaSection sono già dichiarate sopra (riga 1280-1282)
        
        // SEMPRE usa tabella editabile per vendemmie
        const isTabellaVisible = operaiTabellaSection && operaiTabellaSection.style.display !== 'none';
        
        if (!vendemmia.lavoroId && vendemmia.operai && Array.isArray(vendemmia.operai)) {
            if (isTabellaVisible) {
                // Popola tabella editabile
                // I dati operai potrebbero essere array di ID o array di oggetti
                // Se sono oggetti con nome/data/ore, usali direttamente
                // Altrimenti, crea oggetti vuoti
                const operaiData = vendemmia.operai.map(op => {
                    if (typeof op === 'object' && op.nome) {
                        return op; // Già nel formato corretto
                    } else {
                        // È un ID, crea oggetto vuoto (l'utente dovrà compilare)
                        return { id: op, nome: '', data: null, ore: 0 };
                    }
                });
                popolaTabellaOperai(operaiData);
            }
        } else if (!vendemmia.lavoroId) {
            // Se non ci sono operai ma la tabella è visibile, aggiungi almeno una riga vuota
            if (operaiTabellaSection && operaiTabellaSection.style.display !== 'none') {
                const tbody = document.getElementById('operai-tabella-body');
                if (tbody && tbody.children.length === 0) {
                    aggiungiRigaOperaio();
                }
            }
        }

        // Campo macchine rimosso - non più necessario

        calcolaResa();
        document.getElementById('vendemmia-modal').classList.add('active');
        aggiornaAvvisoCarenzaVendemmiaOra();
    } catch (error) {
        console.error('Errore modifica vendemmia:', error);
        alert('Errore nel caricamento della vendemmia: ' + error.message);
    }
};

/**
 * Carica la prima zona chiusa (poligono) tracciata nel lavoro (operaio/caposquadra).
 * Usata per sync: se la vendemmia è collegata a un lavoro e non ha ancora poligono, mostra la zona del lavoro.
 * @param {string} lavoroId - ID lavoro
 * @returns {Promise<Array<{lat: number, lng: number}>|null>} Coordinate della prima zona chiusa o null
 */
async function loadPoligonoFromZoneLavorate(lavoroId) {
    const tenantId = getCurrentTenantId();
    const db = getDb();
    if (!tenantId || !lavoroId) return null;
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
    } catch (e) {
        console.warn('[VENDEMMIA] loadPoligonoFromZoneLavorate:', e);
    }
    return null;
}

async function loadDatiLavoro(lavoroId) {
    try {
        const tenantId = getCurrentTenantId();
        if (!tenantId) return;

        const db = getDb();
        const lavoro = await getLavoro(lavoroId);
        if (!lavoro) return;
        
        // Aggiorna link - usa gestione-lavori per manager/amministratore (più accessibile)
        const linkLavoro = document.getElementById('link-lavoro');
        linkLavoro.href = `../../../core/admin/gestione-lavori-standalone.html?lavoroId=${lavoroId}`;
        
        // Calcola superficie vendemmiata dal lavoro
        let superficieVendemmiata = null;
        if (lavoro.superficieTotaleLavorata && lavoro.superficieTotaleLavorata > 0) {
            // Usa superficie totale lavorata se disponibile (calcolata dalle zone tracciate)
            superficieVendemmiata = lavoro.superficieTotaleLavorata;
        } else if (lavoro.percentualeCompletamento && lavoro.terrenoId) {
            // Calcola dalla percentuale di completamento
            const terrenoDoc = await getDoc(doc(db, `tenants/${tenantId}/terreni`, lavoro.terrenoId));
            if (terrenoDoc.exists()) {
                const terreno = terrenoDoc.data();
                const superficieTotaleTerreno = terreno.superficie || 0;
                if (superficieTotaleTerreno > 0) {
                    superficieVendemmiata = (lavoro.percentualeCompletamento / 100) * superficieTotaleTerreno;
                }
            }
        }
        
        // Carica ore validate del lavoro
        const oreRef = collection(db, `tenants/${tenantId}/lavori/${lavoroId}/oreOperai`);
        const oreQuery = query(oreRef, where('stato', '==', 'validate'));
        const oreSnapshot = await getDocs(oreQuery);
        
        const operaiMap = {};
        let totaleOre = 0;
        
        for (const oraDoc of oreSnapshot.docs) {
            const ora = oraDoc.data();
            const operaioId = ora.operaioId;
            if (!operaioId) continue;
            
            // Carica dati operaio
            const userDoc = await getDoc(doc(db, 'users', operaioId));
            if (!userDoc.exists()) continue;
            
            const userData = userDoc.data();
            const nomeCompleto = `${userData.nome || ''} ${userData.cognome || ''}`.trim() || userData.email || operaioId;
            
            const oreNette = ora.oreNette || 0;
            totaleOre += oreNette;
            
            if (!operaiMap[operaioId]) {
                operaiMap[operaioId] = {
                    nome: nomeCompleto,
                    oreTotali: 0
                };
            }
            operaiMap[operaioId].oreTotali += oreNette;
        }
        
        // Carica macchine del lavoro con ore dalle oreOperai
        const macchineMap = {};
        
        // Raccogli ore macchina dalle oreOperai validate
        for (const oraDoc of oreSnapshot.docs) {
            const ora = oraDoc.data();
            const oreMacchina = ora.oreMacchina || 0;
            
            if (ora.macchinaId && oreMacchina > 0) {
                if (!macchineMap[ora.macchinaId]) {
                    const macchina = macchine.find(m => m.id === ora.macchinaId);
                    if (macchina) {
                        macchineMap[ora.macchinaId] = {
                            id: ora.macchinaId,
                            nome: macchina.nome || macchina.marca,
                            tipo: 'Trattore',
                            oreTotali: 0
                        };
                    }
                }
                if (macchineMap[ora.macchinaId]) {
                    macchineMap[ora.macchinaId].oreTotali += oreMacchina;
                }
            }
            
            if (ora.attrezzoId && oreMacchina > 0) {
                if (!macchineMap[ora.attrezzoId]) {
                    const attrezzo = macchine.find(m => m.id === ora.attrezzoId);
                    if (attrezzo) {
                        macchineMap[ora.attrezzoId] = {
                            id: ora.attrezzoId,
                            nome: attrezzo.nome || attrezzo.marca,
                            tipo: 'Attrezzo',
                            oreTotali: 0
                        };
                    }
                }
                if (macchineMap[ora.attrezzoId]) {
                    macchineMap[ora.attrezzoId].oreTotali += oreMacchina;
                }
            }
        }
        
        // Se non ci sono ore macchina nelle oreOperai, usa i dati del lavoro (fallback)
        const macchineLavoro = Object.values(macchineMap);
        if (macchineLavoro.length === 0) {
            if (lavoro.macchinaId) {
                const macchina = macchine.find(m => m.id === lavoro.macchinaId);
                if (macchina) {
                    macchineLavoro.push({
                        nome: macchina.nome || macchina.marca,
                        tipo: 'Trattore',
                        oreTotali: 0
                    });
                }
            }
            if (lavoro.attrezzoId) {
                const attrezzo = macchine.find(m => m.id === lavoro.attrezzoId);
                if (attrezzo) {
                    macchineLavoro.push({
                        nome: attrezzo.nome || attrezzo.marca,
                        tipo: 'Attrezzo',
                        oreTotali: 0
                    });
                }
            }
        }
        
        // Renderizza tabelle
        const tabelleContainer = document.getElementById('dati-lavoro-tabelle');
        let html = '';
        
        // Tabella operai
        if (Object.keys(operaiMap).length > 0) {
            html += '<h4 style="margin-top: 15px; margin-bottom: 10px;">Operai Coinvolti</h4>';
            html += '<table><thead><tr><th>Nome Operaio</th><th>Ore</th></tr></thead><tbody>';
            for (const operaioId of Object.keys(operaiMap)) {
                const op = operaiMap[operaioId];
                html += `<tr><td>${op.nome}</td><td>${formatDecimaleIt(op.oreTotali, 2)}h</td></tr>`;
            }
            html += `<tr style="font-weight: bold;"><td>Totale</td><td>${formatDecimaleIt(totaleOre, 2)}h</td></tr>`;
            html += '</tbody></table>';
        }
        
        // Tabella macchine
        if (macchineLavoro.length > 0) {
            html += '<h4 style="margin-top: 15px; margin-bottom: 10px;">Macchine Utilizzate</h4>';
            html += '<table><thead><tr><th>Tipo</th><th>Nome</th><th>Ore</th></tr></thead><tbody>';
            macchineLavoro.forEach(m => {
                const ore = m.oreTotali !== undefined ? formatDecimaleIt(m.oreTotali, 2) : '-';
                html += `<tr><td>${m.tipo}</td><td>${m.nome}</td><td>${ore}h</td></tr>`;
            });
            // Non mostriamo il totale perché trattore+attrezzo lavorano insieme (stesse ore, non cumulabili)
            html += '</tbody></table>';
        }
        
        tabelleContainer.innerHTML = html;
        
        // Ritorna superficie vendemmiata calcolata
        return superficieVendemmiata;
    } catch (error) {
        console.error('Errore caricamento dati lavoro:', error);
        return null;
    }
}

window.deleteVendemmiaConfirm = function(vignetoId, vendemmiaId) {
    if (confirm('Sei sicuro di voler eliminare questa vendemmia?')) {
        deleteVendemmiaAction(vignetoId, vendemmiaId);
    }
};

async function deleteVendemmiaAction(vignetoId, vendemmiaId) {
    try {
        await deleteVendemmia(vignetoId, vendemmiaId);
        await loadVendemmie();
        alert('Vendemmia eliminata con successo');
    } catch (error) {
        console.error('Errore eliminazione vendemmia:', error);
        alert('Errore nell\'eliminazione: ' + error.message);
    }
}

window.applyFilters = function() {
    const filterVigneto = document.getElementById('filter-vigneto')?.value || '';
    const filterVarieta = document.getElementById('filter-varieta')?.value || '';
    const filterAnno = document.getElementById('filter-anno')?.value || '';
    
    // Filtra vendemmie
    vendemmie = allVendemmie.filter(vendemmia => {
        // Filtro vigneto
        if (filterVigneto && vendemmia.vignetoId !== filterVigneto) {
            return false;
        }
        
        // Filtro varietà
        if (filterVarieta && vendemmia.varieta !== filterVarieta) {
            return false;
        }
        
        // Filtro anno
        if (filterAnno) {
            const dataVendemmia = vendemmia.data instanceof Date 
                ? vendemmia.data 
                : (vendemmia.data?.toDate ? vendemmia.data.toDate() : new Date(vendemmia.data));
            const annoVendemmia = dataVendemmia.getFullYear();
            if (annoVendemmia.toString() !== filterAnno) {
                return false;
            }
        }
        
        return true;
    });
    
    // Renderizza vendemmie filtrate
    renderVendemmie();
};

window.resetFilters = function() {
    document.getElementById('filter-vigneto').value = '';
    document.getElementById('filter-varieta').value = '';
    document.getElementById('filter-anno').value = '';
    applyFilters();
};

// Funzioni per gestire tabella editabile operai
let rigaOperaioCounter = 0;

window.aggiungiRigaOperaio = function() {
    const tbody = document.getElementById('operai-tabella-body');
    const rigaId = `riga-operaio-${rigaOperaioCounter++}`;
    const dataVendemmia = document.getElementById('data').value || new Date().toISOString().split('T')[0];
    
    const tr = document.createElement('tr');
    tr.id = rigaId;
    tr.innerHTML = `
        <td style="padding: 8px; border: 1px solid #ddd;">
            <input type="date" class="operaio-data" value="${dataVendemmia}" style="width: 100%; padding: 4px; border: 1px solid #ccc; border-radius: 4px;">
        </td>
        <td style="padding: 8px; border: 1px solid #ddd;">
            <input type="text" class="operaio-nome" placeholder="Nome operaio" style="width: 100%; padding: 4px; border: 1px solid #ccc; border-radius: 4px;">
        </td>
        <td style="padding: 8px; border: 1px solid #ddd;">
            <input type="number" class="operaio-ore" placeholder="Ore" min="0" step="0.5" style="width: 100%; padding: 4px; border: 1px solid #ccc; border-radius: 4px;" onchange="aggiornaTotaleOreOperai()" oninput="aggiornaTotaleOreOperai()">
        </td>
        <td style="padding: 8px; border: 1px solid #ddd; text-align: center;">
            <button type="button" class="btn btn-sm btn-danger" onclick="rimuoviRigaOperaio('${rigaId}')" style="padding: 4px 8px;">🗑️</button>
        </td>
    `;
    tbody.appendChild(tr);
    
    // Mostra footer con totale se non già visibile
    const footer = document.getElementById('operai-tabella-footer');
    if (footer) {
        footer.style.display = 'table-footer-group';
    }
    
    // Aggiorna totale
    aggiornaTotaleOreOperai();
};

window.rimuoviRigaOperaio = function(rigaId) {
    const riga = document.getElementById(rigaId);
    if (riga) {
        riga.remove();
        aggiornaTotaleOreOperai();
        
        // Nascondi footer se non ci sono più righe
        const tbody = document.getElementById('operai-tabella-body');
        const footer = document.getElementById('operai-tabella-footer');
        if (tbody && tbody.children.length === 0 && footer) {
            footer.style.display = 'none';
        }
    }
};

// Funzione per calcolare e aggiornare il totale delle ore
window.aggiornaTotaleOreOperai = function() {
    const tbody = document.getElementById('operai-tabella-body');
    const totaleElement = document.getElementById('totale-ore-operai');
    const footer = document.getElementById('operai-tabella-footer');
    
    if (!tbody || !totaleElement) return;
    
    let totale = 0;
    const righe = tbody.querySelectorAll('tr');
    
    righe.forEach(riga => {
        const oreInput = riga.querySelector('.operaio-ore');
        if (oreInput && oreInput.value) {
            const ore = parseFloat(oreInput.value);
            if (!isNaN(ore) && ore >= 0) {
                totale += ore;
            }
        }
    });
    
    totaleElement.textContent = formatDecimaleIt(totale, 1);
    
    // Mostra/nascondi footer in base alla presenza di righe
    if (footer) {
        if (righe.length > 0) {
            footer.style.display = 'table-footer-group';
        } else {
            footer.style.display = 'none';
        }
    }
};

function popolaTabellaOperai(operaiData) {
    const tbody = document.getElementById('operai-tabella-body');
    const footer = document.getElementById('operai-tabella-footer');
    
    if (!tbody) {
        console.error('[VENDEMMIA] popolaTabellaOperai - tbody NON TROVATO!');
        return;
    }
    
    tbody.innerHTML = '';
    
    // Nascondi footer inizialmente
    if (footer) {
        footer.style.display = 'none';
    }
    
    if (Array.isArray(operaiData) && operaiData.length > 0) {
        // Se operaiData è array di oggetti (da tabella editabile)
        if (operaiData[0] && typeof operaiData[0] === 'object' && operaiData[0].nome) {
            operaiData.forEach(op => {
                const rigaId = `riga-operaio-${rigaOperaioCounter++}`;
                const tr = document.createElement('tr');
                tr.id = rigaId;
                const dataOp = op.data instanceof Date 
                    ? op.data.toISOString().split('T')[0]
                    : (op.data?.toDate ? op.data.toDate().toISOString().split('T')[0] : op.data || '');
                tr.innerHTML = `
                    <td style="padding: 8px; border: 1px solid #ddd;">
                        <input type="date" class="operaio-data" value="${dataOp}" style="width: 100%; padding: 4px; border: 1px solid #ccc; border-radius: 4px;">
                    </td>
                    <td style="padding: 8px; border: 1px solid #ddd;">
                        <input type="text" class="operaio-nome" value="${op.nome || ''}" placeholder="Nome operaio" style="width: 100%; padding: 4px; border: 1px solid #ccc; border-radius: 4px;">
                    </td>
                    <td style="padding: 8px; border: 1px solid #ddd;">
                        <input type="number" class="operaio-ore" value="${op.ore || ''}" placeholder="Ore" min="0" step="0.5" style="width: 100%; padding: 4px; border: 1px solid #ccc; border-radius: 4px;" onchange="aggiornaTotaleOreOperai()" oninput="aggiornaTotaleOreOperai()">
                    </td>
                    <td style="padding: 8px; border: 1px solid #ddd; text-align: center;">
                        <button type="button" class="btn btn-sm btn-danger" onclick="rimuoviRigaOperaio('${rigaId}')" style="padding: 4px 8px;">🗑️</button>
                    </td>
                `;
                tbody.appendChild(tr);
            });
            
            // Mostra footer con totale
            const footer = document.getElementById('operai-tabella-footer');
            if (footer) {
                footer.style.display = 'table-footer-group';
            }
            
            // Aggiorna totale dopo aver popolato la tabella
            setTimeout(() => aggiornaTotaleOreOperai(), 100);
        } else {
            // Se operaiData è array di ID (da dropdown), non popolare tabella (dovrebbe usare dropdown)
            aggiungiRigaOperaio();
        }
    } else {
        // Nessun dato: aggiungi una riga vuota
        aggiungiRigaOperaio();
    }
}

function getOperaiFromTabella() {
    const tbody = document.getElementById('operai-tabella-body');
    const righe = tbody.querySelectorAll('tr');
    const operaiData = [];
    
    righe.forEach(riga => {
        const dataInput = riga.querySelector('.operaio-data');
        const nomeInput = riga.querySelector('.operaio-nome');
        const oreInput = riga.querySelector('.operaio-ore');
        
        if (dataInput && nomeInput && nomeInput.value.trim()) {
            operaiData.push({
                data: dataInput.value ? new Date(dataInput.value) : null,
                nome: nomeInput.value.trim(),
                ore: oreInput.value ? parseFloat(oreInput.value) : 0
            });
        }
    });
    
    return operaiData;
}

// ========== FUNZIONI TABELLA MACCHINE (SOLA LETTURA) ==========

function popolaTabellaMacchine(macchineData) {
    console.log('[VENDEMMIA] popolaTabellaMacchine chiamata con:', macchineData);
    
    const tbody = document.getElementById('macchine-tabella-body');
    if (!tbody) {
        console.error('[VENDEMMIA] tbody macchine-tabella-body non trovato!');
        return;
    }
    
    console.log('[VENDEMMIA] tbody trovato, pulisco...');
    tbody.innerHTML = '';
    
    if (Array.isArray(macchineData) && macchineData.length > 0) {
        console.log('[VENDEMMIA] Aggiungo', macchineData.length, 'righe alla tabella');
        macchineData.forEach((m, index) => {
            const tr = document.createElement('tr');
            
            // Gestisci formato: può essere {id, nome, tipo, ore} o {nome, tipo, oreTotali}
            const tipo = m.tipo || 'Trattore';
            const nome = m.nome || '';
            const ore = m.ore !== undefined ? m.ore : (m.oreTotali !== undefined ? m.oreTotali : 0);
            const macchinaId = m.id || null; // ID macchina se disponibile
            
            console.log(`[VENDEMMIA] Riga ${index + 1}:`, { tipo, nome, ore, macchinaId });
            
            // Imposta data-macchina-id se disponibile
            if (macchinaId) {
                tr.setAttribute('data-macchina-id', macchinaId);
            }
            
            // Tabella di sola lettura (come quando manodopera è attivo)
            tr.innerHTML = `
                <td style="padding: 8px; border: 1px solid #ddd;">${tipo}</td>
                <td style="padding: 8px; border: 1px solid #ddd;">${nome}</td>
                <td style="padding: 8px; border: 1px solid #ddd;">${formatDecimaleIt(ore, 2)}h</td>
            `;
            tbody.appendChild(tr);
        });
        console.log('[VENDEMMIA] Tabella popolata con', macchineData.length, 'righe');
    } else {
        console.log('[VENDEMMIA] Nessun dato macchine, mostro messaggio vuoto');
        // Nessun dato: mostra messaggio
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td colspan="3" style="padding: 8px; border: 1px solid #ddd; text-align: center; color: #6c757d;">
                Nessuna macchina registrata
            </td>
        `;
        tbody.appendChild(tr);
    }
}

// Carica macchine dalla vendemmia o dall'attività collegata
async function caricaMacchinePerVendemmia(vendemmia) {
    console.log('[VENDEMMIA] caricaMacchinePerVendemmia chiamata', { 
        vendemmiaId: vendemmia.id, 
        attivitaId: vendemmia.attivitaId,
        lavoroId: vendemmia.lavoroId,
        macchineVendemmia: vendemmia.macchine 
    });
    
    try {
        // Assicurati che le macchine siano caricate
        console.log('[VENDEMMIA] Stato macchine prima del caricamento:', { 
            macchineLength: macchine ? macchine.length : 0,
            macchineDefinito: typeof macchine !== 'undefined'
        });
        
        if (!macchine || macchine.length === 0) {
            console.log('[VENDEMMIA] Macchine vuote, carico...');
            await loadMacchine();
            console.log('[VENDEMMIA] Macchine caricate:', { 
                macchineLength: macchine ? macchine.length : 0 
            });
        }
        
        let macchineData = [];
        
        // Priorità: 1) Attività collegata, 2) Macchine salvate nella vendemmia
        if (vendemmia.attivitaId) {
            console.log('[VENDEMMIA] Vendemmia ha attivitaId:', vendemmia.attivitaId);
            // Se c'è un'attività collegata, carica macchine da lì (priorità)
            const attivita = await getAttivita(vendemmia.attivitaId);
            console.log('[VENDEMMIA] Attività caricata completa:', attivita);
            console.log('[VENDEMMIA] Attività caricata (campi macchina):', { 
                attivitaId: attivita ? attivita.id : null,
                macchinaId: attivita ? attivita.macchinaId : null,
                attrezzoId: attivita ? attivita.attrezzoId : null,
                oreMacchina: attivita ? attivita.oreMacchina : null,
                oreNette: attivita ? attivita.oreNette : null,
                tutteLeChiavi: attivita ? Object.keys(attivita) : []
            });
            
            if (attivita) {
                if (attivita.macchinaId) {
                    console.log('[VENDEMMIA] Cercando trattore con ID:', attivita.macchinaId);
                    const macchina = macchine.find(m => m.id === attivita.macchinaId);
                    console.log('[VENDEMMIA] Trattore trovato:', { 
                        trovato: !!macchina,
                        nome: macchina ? macchina.nome : null,
                        marca: macchina ? macchina.marca : null
                    });
                    
                    if (macchina) {
                        macchineData.push({
                            id: attivita.macchinaId, // Aggiungi ID per calcolo costi
                            tipo: 'Trattore',
                            nome: macchina.nome || macchina.marca || 'Trattore',
                            ore: attivita.oreMacchina || attivita.oreNette || 0
                        });
                    } else {
                        // Se non trovata nella lista, usa almeno l'ID
                        console.warn('[VENDEMMIA] Trattore non trovato nella lista macchine, uso ID');
                        macchineData.push({
                            id: attivita.macchinaId, // Aggiungi ID per calcolo costi
                            tipo: 'Trattore',
                            nome: `Trattore (ID: ${attivita.macchinaId})`,
                            ore: attivita.oreMacchina || attivita.oreNette || 0
                        });
                    }
                }
                if (attivita.attrezzoId) {
                    console.log('[VENDEMMIA] Cercando attrezzo con ID:', attivita.attrezzoId);
                    const attrezzo = macchine.find(m => m.id === attivita.attrezzoId);
                    console.log('[VENDEMMIA] Attrezzo trovato:', { 
                        trovato: !!attrezzo,
                        nome: attrezzo ? attrezzo.nome : null,
                        marca: attrezzo ? attrezzo.marca : null
                    });
                    
                    if (attrezzo) {
                        macchineData.push({
                            id: attivita.attrezzoId, // Aggiungi ID per calcolo costi
                            tipo: 'Attrezzo',
                            nome: attrezzo.nome || attrezzo.marca || 'Attrezzo',
                            ore: attivita.oreMacchina || attivita.oreNette || 0
                        });
                    } else {
                        // Se non trovato nella lista, usa almeno l'ID
                        console.warn('[VENDEMMIA] Attrezzo non trovato nella lista macchine, uso ID');
                        macchineData.push({
                            id: attivita.attrezzoId, // Aggiungi ID per calcolo costi
                            tipo: 'Attrezzo',
                            nome: `Attrezzo (ID: ${attivita.attrezzoId})`,
                            ore: attivita.oreMacchina || attivita.oreNette || 0
                        });
                    }
                }
            } else {
                console.warn('[VENDEMMIA] Attività non trovata con ID:', vendemmia.attivitaId);
            }
        } else if (vendemmia.macchine && Array.isArray(vendemmia.macchine) && vendemmia.macchine.length > 0) {
            console.log('[VENDEMMIA] Usando macchine salvate nella vendemmia:', vendemmia.macchine);
            // Se non c'è attività ma ci sono macchine salvate nella vendemmia, usale
            macchineData = vendemmia.macchine;
        } else {
            console.log('[VENDEMMIA] Nessuna macchina trovata (nessuna attività collegata e nessuna macchina salvata)');
        }
        
        console.log('[VENDEMMIA] MacchineData finale:', macchineData);
        
        // Popola tabella con i dati trovati (sola lettura)
        popolaTabellaMacchine(macchineData);
    } catch (error) {
        console.error('[VENDEMMIA] Errore caricamento macchine:', error);
        // In caso di errore, mostra tabella vuota
        popolaTabellaMacchine([]);
    }
}

function updatePosizioneVendemmiaStatus() {
    const statusEl = document.getElementById('vendemmia-posizione-status');
    if (!statusEl) return;
    if (!posizioneRilevamentoForm || typeof posizioneRilevamentoForm.lat !== 'number' || typeof posizioneRilevamentoForm.lng !== 'number') {
        statusEl.textContent = 'Nessuna posizione acquisita';
        statusEl.style.color = '#6c757d';
        return;
    }
    const acc = posizioneRilevamentoForm.accuracyMeters != null
        ? ` (±${Math.round(posizioneRilevamentoForm.accuracyMeters)} m)`
        : '';
    statusEl.textContent = `Posizione pronta: ${posizioneRilevamentoForm.lat.toFixed(6)}, ${posizioneRilevamentoForm.lng.toFixed(6)}${acc}`;
    statusEl.style.color = '#1B5E20';
}

async function acquisisciPosizioneVendemmia() {
    const btnGps = document.getElementById('btn-vendemmia-posizione-gps');
    if (btnGps) {
        btnGps.disabled = true;
        btnGps.textContent = '⏳ Acquisizione...';
    }
    try {
        const pos = await getCurrentPositionGeo();
        posizioneRilevamentoForm = {
            lat: pos.lat,
            lng: pos.lng,
            accuracyMeters: pos.accuracyMeters || null,
            source: 'gps'
        };
        updatePosizioneVendemmiaStatus();
    } catch (error) {
        alert(geolocationErrorMessage(error));
    } finally {
        if (btnGps) {
            btnGps.disabled = false;
            btnGps.textContent = '📍 Acquisisci posizione GPS';
        }
    }
}

// Gestione form
document.getElementById('vendemmia-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    try {
        // Rimuovi required dal campo operai se la sezione è nascosta (vendemmia collegata a lavoro)
        const lavoroId = document.getElementById('lavoro-id-hidden').value;
        const operaiDropdownSection = document.getElementById('operai-dropdown-section');
        const operaiTabellaSection = document.getElementById('operai-tabella-section');
        const operaiSelect = document.getElementById('operai');
        
        if (lavoroId || (operaiDropdownSection && operaiDropdownSection.style.display === 'none' && operaiTabellaSection && operaiTabellaSection.style.display === 'none')) {
            // Vendemmia collegata a lavoro o sezioni nascoste: rimuovi required
            if (operaiSelect) {
                operaiSelect.removeAttribute('required');
            }
        }
        
        const vignetoId = document.getElementById('vignetoId').value;
        
        if (!vignetoId) {
            alert('Seleziona un vigneto');
            return;
        }

        // Gestisci operai in base a modulo manodopera
        const hasManodopera = window.hasManodoperaModule || false;
        let operaiData = [];
        
        if (lavoroId) {
            // Vendemmia collegata a lavoro: operai vengono dal lavoro (non modificabili)
            operaiData = [];
        } else if (
            document.getElementById('operai-tabella-section')?.style.display !== 'none'
        ) {
            operaiData = getOperaiFromTabella();
            if (operaiData.length === 0) {
                alert('Inserisci almeno un operaio nella tabella');
                return;
            }
        } else if (hasManodopera) {
            const operaiSelect = document.getElementById('operai');
            operaiData = Array.from(operaiSelect.selectedOptions).map(opt => opt.value).filter(Boolean);
            if (operaiData.length === 0) {
                alert('Seleziona almeno un operaio');
                return;
            }
        } else {
            operaiData = getOperaiFromTabella();
            if (operaiData.length === 0) {
                alert('Inserisci almeno un operaio nella tabella');
                return;
            }
        }
        
        // Macchine: estrai dalla tabella o dal lavoro/attività collegata
        let macchineSelezionate = [];
        
        // Se vendemmia collegata a lavoro, recupera macchine dal lavoro
        if (lavoroId) {
            console.log('[VENDEMMIA] Vendemmia collegata a lavoro, recupero macchine dal lavoro...');
            try {
                const { getLavoro } = await import('../../../core/services/lavori-service.js');
                const lavoro = await getLavoro(lavoroId);
                console.log('[VENDEMMIA] Lavoro caricato:', { id: lavoro?.id, macchinaId: lavoro?.macchinaId, attrezzoId: lavoro?.attrezzoId });
                
                if (lavoro) {
                    if (lavoro.macchinaId) {
                        macchineSelezionate.push(lavoro.macchinaId);
                    }
                    if (lavoro.attrezzoId) {
                        macchineSelezionate.push(lavoro.attrezzoId);
                    }
                }
            } catch (error) {
                console.error('[VENDEMMIA] Errore recupero macchine dal lavoro:', error);
            }
        } else {
            // Estrai macchine dalla tabella (se presente)
            const macchineTabellaBody = document.getElementById('macchine-tabella-body');
            if (macchineTabellaBody) {
                const righe = macchineTabellaBody.querySelectorAll('tr');
                console.log('[VENDEMMIA] Trovate', righe.length, 'righe nella tabella macchine');
                
                righe.forEach((riga, index) => {
                    const macchinaIdAttr = riga.getAttribute('data-macchina-id');
                    const oreInput = riga.querySelector('input[type="number"]');
                    const ore = oreInput ? parseFloat(oreInput.value) || 0 : 0;
                    
                    if (macchinaIdAttr) {
                        console.log(`[VENDEMMIA] Macchina ${index + 1}: ID=${macchinaIdAttr}, Ore=${ore}`);
                        macchineSelezionate.push({
                            id: macchinaIdAttr,
                            ore: ore
                        });
                    }
                });
            }
        }
        
        console.log('[VENDEMMIA] Macchine selezionate per salvataggio:', macchineSelezionate);

        // Calcola ore totali se operai è array di oggetti (tabella editabile)
        let oreImpiegateValue = null;
        if (!hasManodopera && !lavoroId && Array.isArray(operaiData) && operaiData.length > 0 && typeof operaiData[0] === 'object' && operaiData[0].ore !== undefined) {
            // Calcola ore totali dalla tabella editabile
            const oreTotali = operaiData.reduce((sum, op) => sum + (op.ore || 0), 0);
            if (oreTotali > 0) {
                oreImpiegateValue = oreTotali;
            }
        }

        // Prepara coordinate poligono se presente
        let poligonoVendemmiato = null;
        if (poligonoCoords && poligonoCoords.length >= 3) {
            // Usa poligono tracciato/modificato
            // Verifica se sono già oggetti {lat, lng} o LatLng
            if (typeof poligonoCoords[0] === 'object' && poligonoCoords[0].lat !== undefined && typeof poligonoCoords[0].lat === 'function') {
                // Sono LatLng, converti
                poligonoVendemmiato = poligonoCoords.map(coord => ({
                    lat: coord.lat(),
                    lng: coord.lng()
                }));
            } else if (typeof poligonoCoords[0] === 'object' && poligonoCoords[0].lat !== undefined) {
                // Sono già oggetti {lat, lng}
                poligonoVendemmiato = poligonoCoords;
            }
        } else if (currentEditingId && currentVignetoId) {
            // Se si sta modificando e non c'è nuovo poligono, mantieni quello esistente
            try {
                const vendemmiaEsistente = await getVendemmia(currentVignetoId, currentEditingId);
                if (vendemmiaEsistente && vendemmiaEsistente.poligonoVendemmiato) {
                    poligonoVendemmiato = vendemmiaEsistente.poligonoVendemmiato;
                }
            } catch (error) {
                console.error('Errore recupero poligono esistente:', error);
            }
        }

        const includePosizione = !!document.getElementById('vendemmia-includi-posizione')?.checked;
        if (includePosizione && !posizioneRilevamentoForm) {
            try {
                const pos = await getCurrentPositionGeo();
                posizioneRilevamentoForm = {
                    lat: pos.lat,
                    lng: pos.lng,
                    accuracyMeters: pos.accuracyMeters || null,
                    source: 'gps'
                };
                updatePosizioneVendemmiaStatus();
            } catch (error) {
                alert(geolocationErrorMessage(error));
                return;
            }
        }

        const formData = {
            vignetoId: vignetoId,
            data: new Date(document.getElementById('data').value),
            varieta: document.getElementById('varieta').value,
            quantitaQli: parseFloat(document.getElementById('quantitaQli').value),
            quantitaEttari: parseFloat(document.getElementById('quantitaEttari').value),
            gradazione: document.getElementById('gradazione').value ? parseFloat(document.getElementById('gradazione').value) : null,
            acidita: document.getElementById('acidita').value ? parseFloat(document.getElementById('acidita').value) : null,
            ph: document.getElementById('ph').value ? parseFloat(document.getElementById('ph').value) : null,
            destinazione: document.getElementById('destinazione').value,
            operai: operaiData,
            macchine: macchineSelezionate, // Macchine dalla tabella editabile (quando manodopera non attivo)
            oreImpiegate: oreImpiegateValue, // Ore totali calcolate da operai se tabella editabile
            parcella: null, // Campo rimosso
            poligonoVendemmiato: poligonoVendemmiato, // Coordinate poligono area vendemmiata
            note: document.getElementById('note').value || ''
        };
        if (includePosizione && posizioneRilevamentoForm) {
            formData.posizioneRilevamento = {
                lat: posizioneRilevamentoForm.lat,
                lng: posizioneRilevamentoForm.lng,
                accuracyMeters: posizioneRilevamentoForm.accuracyMeters || null,
                source: posizioneRilevamentoForm.source || 'gps'
            };
        }
        
        console.log('[VENDEMMIA] FormData preparato per salvataggio:', {
            vignetoId: formData.vignetoId,
            operaiCount: formData.operai?.length || 0,
            macchineCount: formData.macchine?.length || 0,
            macchine: formData.macchine,
            oreImpiegate: formData.oreImpiegate
        });

        console.log('[VENDEMMIA] ========== SALVATAGGIO VENDEMMIA ==========');
        console.log('[VENDEMMIA] Modo:', currentEditingId && currentVignetoId ? 'UPDATE' : 'CREATE');
        console.log('[VENDEMMIA] FormData completo:', JSON.stringify(formData, null, 2));
        
        if (currentEditingId && currentVignetoId) {
            console.log('[VENDEMMIA] Chiamo updateVendemmia...');
            await updateVendemmia(currentVignetoId, currentEditingId, formData);
            console.log('[VENDEMMIA] updateVendemmia completata');
            alert('Vendemmia aggiornata con successo');
        } else {
            console.log('[VENDEMMIA] Chiamo createVendemmia...');
            const vendemmiaId = await createVendemmia(vignetoId, formData);
            console.log('[VENDEMMIA] createVendemmia completata, ID:', vendemmiaId);
            alert('Vendemmia registrata con successo');
        }

        closeModal();
        await loadVendemmie();
    } catch (error) {
        console.error('Errore salvataggio vendemmia:', error);
        alert('Errore nel salvataggio: ' + error.message);
    }
});

const btnGpsVendemmia = document.getElementById('btn-vendemmia-posizione-gps');
if (btnGpsVendemmia) {
    btnGpsVendemmia.addEventListener('click', async () => {
        await acquisisciPosizioneVendemmia();
    });
}
updatePosizioneVendemmiaStatus();

// Chiudi modal cliccando fuori
document.getElementById('vendemmia-modal').addEventListener('click', (e) => {
    if (e.target.id === 'vendemmia-modal') {
        closeModal();
    }
});

// ========== FUNZIONI MAPPA TRACCIAMENTO POLIGONO ==========

window.apriMappaTracciamento = async function() {
    // Verifica che Google Maps sia caricato
    try {
        await ensureGoogleMapsReady({ libraries: ['maps', 'geometry'], timeoutMs: 15000 });
    } catch (e) {
        alert('Google Maps non è ancora caricato. Attendi qualche secondo e riprova.');
        return;
    }
    
    const vignetoId = document.getElementById('vignetoId').value;
    if (!vignetoId) {
        alert('Seleziona prima un vigneto');
        return;
    }
    
    const vigneto = vigneti.find(v => v.id === vignetoId);
    if (!vigneto) {
        alert('Vigneto non trovato');
        return;
    }
    
    currentVignetoForMap = vigneto;
    
    // Carica terreno per visualizzare confini
    const terreno = await getTerreno(vigneto.terrenoId);
    if (!terreno || !terreno.polygonCoords || terreno.polygonCoords.length === 0) {
        alert('Il terreno selezionato non ha confini tracciati. Traccia prima i confini del terreno.');
        return;
    }
    
    // Apri modal mappa
    document.getElementById('modal-mappa-vendemmia').classList.add('active');
    
    // Inizializza mappa se non già inizializzata
    if (!mappaVendemmia) {
        await initMappaVendemmia(terreno);
    } else {
        // Ricarica terreno se necessario
        await caricaTerrenoSullaMappa(terreno);
    }
    
    // Carica poligono esistente se presente
    // Priorità: 1) poligono tracciato nella sessione corrente, 2) poligono salvato nella vendemmia
    setTimeout(async () => {
        if (!mappaVendemmia) return;
        
        // Se c'è già un poligono tracciato nella sessione, usalo
        if (poligonoCoords && poligonoCoords.length >= 3) {
            // Converti in LatLng se necessario
            if (typeof poligonoCoords[0] === 'object' && poligonoCoords[0].lat !== undefined && typeof poligonoCoords[0].lat !== 'function') {
                // Sono oggetti {lat, lng}, converti in LatLng
                poligonoCoords = poligonoCoords.map(c => new google.maps.LatLng(c.lat, c.lng));
            }
            aggiornaPoligonoSullaMappa();
            aggiornaInfoPoligono();
        } else {
            // Altrimenti, carica poligono salvato nella vendemmia (se si sta modificando)
            const vendemmiaId = document.getElementById('vendemmia-id').value;
            if (vendemmiaId && currentVignetoId) {
                try {
                    const vendemmiaEsistente = await getVendemmia(currentVignetoId, vendemmiaId);
                    if (vendemmiaEsistente && vendemmiaEsistente.poligonoVendemmiato && vendemmiaEsistente.poligonoVendemmiato.length > 0) {
                        caricaPoligonoEsistente(vendemmiaEsistente.poligonoVendemmiato);
                    }
                } catch (error) {
                    console.error('Errore caricamento vendemmia esistente:', error);
                }
            }
        }
    }, 500);
};

window.chiudiMappaTracciamento = function() {
    // Termina tracciamento se attivo
    if (isDrawingPolygon) {
        isDrawingPolygon = false;
        const mapContainer = document.querySelector('.modal-mappa-body');
        console.log('[VENDEMMIA] chiudiMappaTracciamento - Rimozione classe drawing-mode');
        if (mapContainer) {
            mapContainer.classList.remove('drawing-mode');
            // Rimuovi anche il cursore via JavaScript
            const mappaElement = document.getElementById('mappa-vendemmia-container');
            if (mappaElement) {
                mappaElement.style.cursor = '';
                const mapDivs = mappaElement.querySelectorAll('div');
                const mapCanvas = mappaElement.querySelectorAll('canvas');
                mapDivs.forEach(div => {
                    div.style.cursor = '';
                });
                mapCanvas.forEach(canvas => {
                    canvas.style.cursor = '';
                });
            }
        }
        const btn = document.getElementById('btn-draw-polygon');
        if (btn) {
            btn.textContent = '✏️ Traccia Poligono';
            btn.style.background = '#17a2b8';
        }
        if (mappaVendemmia.clickListener) {
            google.maps.event.removeListener(mappaVendemmia.clickListener);
            mappaVendemmia.clickListener = null;
        }
    }
    
    // Chiudi modal
    if (isDrawingPolygon) {
        isDrawingPolygon = false;
        document.getElementById('btn-draw-polygon').textContent = '✏️ Traccia Poligono';
        document.getElementById('btn-draw-polygon').style.background = '#17a2b8';
        
        if (mappaVendemmia && mappaVendemmia.clickListener) {
            google.maps.event.removeListener(mappaVendemmia.clickListener);
            mappaVendemmia.clickListener = null;
        }
    }
    
    document.getElementById('modal-mappa-vendemmia').classList.remove('active');
    
    // NOTA: Non eliminiamo il poligono tracciato, così l'utente può riaprire la mappa
    // e vedere/modificare il poligono. Verrà salvato solo quando si conferma con "Conferma e Applica"
};

async function initMappaVendemmia(terreno) {
    try {
        const container = document.getElementById('mappa-vendemmia-container');
        if (!container) return;
        
        // Inizializza mappa centrata sul terreno
        const center = terreno.polygonCoords && terreno.polygonCoords.length > 0
            ? { lat: terreno.polygonCoords[0].lat, lng: terreno.polygonCoords[0].lng }
            : { lat: 43.7228, lng: 10.4017 }; // Default Toscana
        
        mappaVendemmia = new google.maps.Map(container, {
            center: center,
            zoom: 15,
            mapTypeId: 'satellite',
            mapTypeControl: true,
            streetViewControl: false
        });
        
        // Carica terreno sulla mappa
        await caricaTerrenoSullaMappa(terreno);
        
    } catch (error) {
        console.error('Errore inizializzazione mappa:', error);
        alert('Errore nel caricamento della mappa: ' + error.message);
    }
}

async function caricaTerrenoSullaMappa(terreno) {
    if (!mappaVendemmia || !terreno || !terreno.polygonCoords || terreno.polygonCoords.length === 0) return;
    
    // Rimuovi poligono terreno precedente se presente
    if (terrenoPolygon) {
        terrenoPolygon.setMap(null);
    }
    
    // Crea poligono terreno
    const terrenoCoords = terreno.polygonCoords.map(c => 
        new google.maps.LatLng(c.lat, c.lng)
    );
    
    terrenoPolygon = new google.maps.Polygon({
        paths: terrenoCoords,
        fillColor: '#2E8B57',
        fillOpacity: 0.2,
        strokeColor: '#2E8B57',
        strokeWeight: 3,
        strokeOpacity: 0.8,
        editable: false,
        clickable: false, // IMPORTANTE: false per non intercettare i click
        zIndex: 1 // Sotto al poligono vendemmia
    });
    
    terrenoPolygon.setMap(mappaVendemmia);
    
    // Salva coordinate del confine per lo snap
    terrenoBoundaryCoords = terrenoCoords;
    
    // Centra mappa sul terreno
    const bounds = new google.maps.LatLngBounds();
    terrenoCoords.forEach(coord => bounds.extend(coord));
    mappaVendemmia.fitBounds(bounds);
}

window.iniziaTracciamentoPoligono = function() {
    if (!mappaVendemmia) {
        alert('Mappa non inizializzata');
        return;
    }
    
    if (isDrawingPolygon) {
        // Termina tracciamento
        isDrawingPolygon = false;
        document.getElementById('btn-draw-polygon').textContent = '✏️ Traccia Poligono';
        document.getElementById('btn-draw-polygon').style.background = '#17a2b8';
        
        // Rimuovi classe drawing-mode
        const mapContainer = document.querySelector('.modal-mappa-body');
        console.log('[VENDEMMIA] Termina tracciamento - Rimozione classe drawing-mode:', {
            mapContainer: mapContainer,
            hasMapContainer: !!mapContainer
        });
        if (mapContainer) {
            mapContainer.classList.remove('drawing-mode');
            console.log('[VENDEMMIA] Classe drawing-mode rimossa. Classi dopo:', mapContainer.className);
            
            // Rimuovi anche il cursore via JavaScript
            const mappaElement = document.getElementById('mappa-vendemmia-container');
            if (mappaElement) {
                mappaElement.style.cursor = '';
                const mapDivs = mappaElement.querySelectorAll('div');
                const mapCanvas = mappaElement.querySelectorAll('canvas');
                mapDivs.forEach(div => {
                    div.style.cursor = '';
                });
                mapCanvas.forEach(canvas => {
                    canvas.style.cursor = '';
                });
            }
        }
        
        // Rimuovi listener click
        if (mappaVendemmia.clickListener) {
            google.maps.event.removeListener(mappaVendemmia.clickListener);
            mappaVendemmia.clickListener = null;
        }
    } else {
        // Inizia tracciamento
        // IMPORTANTE: Elimina poligono PRIMA di impostare isDrawingPolygon = true
        // per evitare che eliminaPoligono() resetti il flag
        
        // Elimina poligono precedente se presente (senza resettare isDrawingPolygon)
        if (poligonoVendemmia) {
            poligonoVendemmia.setMap(null);
            poligonoVendemmia = null;
        }
        poligonoCoords = [];
        firstPoint = null;
        
        // Rimuovi listener precedente se presente
        if (mappaVendemmia.clickListener) {
            google.maps.event.removeListener(mappaVendemmia.clickListener);
            mappaVendemmia.clickListener = null;
        }
        
        // ORA imposta il flag a true
        isDrawingPolygon = true;
        console.log('[VENDEMMIA] isDrawingPolygon impostato a true');
        
        document.getElementById('btn-draw-polygon').textContent = '⏸️ Pausa Tracciamento';
        document.getElementById('btn-draw-polygon').style.background = '#dc3545';
        
        // Aggiungi classe drawing-mode per cursore crosshair
        const mapContainer = document.querySelector('.modal-mappa-body');
        console.log('[VENDEMMIA] iniziaTracciamentoPoligono - Aggiunta classe drawing-mode:', {
            mapContainer: mapContainer,
            hasMapContainer: !!mapContainer,
            mapContainerClasses: mapContainer ? mapContainer.className : 'N/A',
            mappaElement: document.getElementById('mappa-vendemmia-container'),
            mappaElementStyle: document.getElementById('mappa-vendemmia-container') ? 
                window.getComputedStyle(document.getElementById('mappa-vendemmia-container')).cursor : 'N/A'
        });
        if (mapContainer) {
            mapContainer.classList.add('drawing-mode');
            console.log('[VENDEMMIA] Classe drawing-mode aggiunta. Classi dopo:', mapContainer.className);
            
            // Forza anche il cursore via JavaScript per Google Maps
            const mappaElement = document.getElementById('mappa-vendemmia-container');
            if (mappaElement) {
                mappaElement.style.cursor = 'crosshair';
                console.log('[VENDEMMIA] Cursore crosshair impostato via JS su mappaElement');
                
                // Prova anche sugli elementi interni
                setTimeout(() => {
                    const mapDivs = mappaElement.querySelectorAll('div');
                    const mapCanvas = mappaElement.querySelectorAll('canvas');
                    console.log('[VENDEMMIA] Elementi trovati nella mappa:', {
                        divs: mapDivs.length,
                        canvas: mapCanvas.length
                    });
                    mapDivs.forEach(div => {
                        div.style.cursor = 'crosshair';
                    });
                    mapCanvas.forEach(canvas => {
                        canvas.style.cursor = 'crosshair';
                    });
                }, 100);
            }
        } else {
            console.warn('[VENDEMMIA] mapContainer non trovato!');
        }
        
        // Listener click sulla mappa con gestione doppio clic e snap
        let clickTimeout = null;
        console.log('[VENDEMMIA] Aggiungo listener click alla mappa');
        mappaVendemmia.clickListener = mappaVendemmia.addListener('click', (event) => {
            console.log('[VENDEMMIA] Click ricevuto sulla mappa:', {
                isDrawingPolygon: isDrawingPolygon,
                hasEvent: !!event,
                hasLatLng: !!(event && event.latLng),
                clickTimeout: !!clickTimeout,
                poligonoCoordsLength: poligonoCoords.length
            });
            
            if (!isDrawingPolygon) {
                console.log('[VENDEMMIA] Click ignorato: isDrawingPolygon = false');
                return;
            }
            
            // Gestisci doppio clic per terminare tracciamento
            if (clickTimeout) {
                console.log('[VENDEMMIA] Doppio clic rilevato');
                clearTimeout(clickTimeout);
                clickTimeout = null;
                // Doppio clic: termina tracciamento
                if (poligonoCoords.length >= 3) {
                    isDrawingPolygon = false;
                    const btn = document.getElementById('btn-draw-polygon');
                    const mapContainer = document.querySelector('.modal-mappa-body');
                    console.log('[VENDEMMIA] Doppio clic - Termina tracciamento:', {
                        mapContainer: mapContainer,
                        hasMapContainer: !!mapContainer
                    });
                    btn.textContent = '✏️ Traccia Poligono';
                    btn.style.background = '#17a2b8';
                    if (mapContainer) {
                        mapContainer.classList.remove('drawing-mode');
                        console.log('[VENDEMMIA] Classe drawing-mode rimossa. Classi dopo:', mapContainer.className);
                        // Rimuovi anche il cursore via JavaScript
                        const mappaElement = document.getElementById('mappa-vendemmia-container');
                        if (mappaElement) {
                            mappaElement.style.cursor = '';
                            const mapDivs = mappaElement.querySelectorAll('div');
                            const mapCanvas = mappaElement.querySelectorAll('canvas');
                            console.log('[VENDEMMIA] Rimozione cursore da elementi:', {
                                divs: mapDivs.length,
                                canvas: mapCanvas.length
                            });
                            mapDivs.forEach(div => {
                                div.style.cursor = '';
                            });
                            mapCanvas.forEach(canvas => {
                                canvas.style.cursor = '';
                            });
                        }
                    }
                    alert('Tracciamento completato. Puoi modificare il poligono trascinando i punti.');
                    return;
                }
                return;
            }
            
            // Singolo clic: aggiungi punto con snap
            console.log('[VENDEMMIA] Singolo clic - Imposto timeout');
            clickTimeout = setTimeout(() => {
                console.log('[VENDEMMIA] Timeout scaduto - Processo click');
                clickTimeout = null;
                
                // Applica snap: prima ai vertici, poi al confine
                // Tieni premuto Shift per disabilitare lo snap temporaneamente
                const disableSnap = event.domEvent && event.domEvent.shiftKey;
                let snappedPoint = event.latLng;
                let snapApplied = false;
                
                if (!disableSnap && terrenoBoundaryCoords.length > 0) {
                    // 1. Snap ai vertici del terreno (solo se molto vicino)
                    const vertexSnap = findNearestVertex(snappedPoint, terrenoBoundaryCoords, VERTEX_SNAP_DISTANCE_METERS);
                    if (vertexSnap) {
                        const snapDistance = google.maps.geometry.spherical.computeDistanceBetween(snappedPoint, vertexSnap);
                        if (snapDistance <= VERTEX_SNAP_DISTANCE_METERS) {
                            snappedPoint = vertexSnap;
                            snapApplied = true;
                        }
                    }
                    
                    // 2. Snap al confine del terreno (solo se non già agganciato a un vertice)
                    if (!snapApplied) {
                        const boundarySnap = findNearestPointOnBoundary(snappedPoint, terrenoBoundaryCoords, SNAP_DISTANCE_METERS);
                        if (boundarySnap) {
                            const snapDistance = google.maps.geometry.spherical.computeDistanceBetween(snappedPoint, boundarySnap);
                            if (snapDistance <= SNAP_DISTANCE_METERS) {
                                snappedPoint = boundarySnap;
                                snapApplied = true;
                            }
                        }
                    }
                }
                
                // Feedback visivo quando applica lo snap
                if (snapApplied) {
                    const snapMarker = new google.maps.Marker({
                        position: snappedPoint,
                        map: mappaVendemmia,
                        icon: {
                            path: google.maps.SymbolPath.CIRCLE,
                            scale: 8,
                            fillColor: '#00ff00',
                            fillOpacity: 0.8,
                            strokeColor: '#ffffff',
                            strokeWeight: 2
                        },
                        zIndex: 2000
                    });
                    setTimeout(() => {
                        if (snapMarker) snapMarker.setMap(null);
                    }, 1000);
                }
                
                // Valida che il punto sia dentro i confini del terreno (con tolleranza)
                if (terrenoPolygon) {
                    const isInside = google.maps.geometry.poly.containsLocation(snappedPoint, terrenoPolygon);
                    const distanceToBoundary = getDistanceToBoundary(snappedPoint, terrenoBoundaryCoords);
                    
                    // Permetti punto se è dentro O se è molto vicino al confine (entro 3 metri)
                    if (!isInside && distanceToBoundary > 3) {
                        alert('Il punto deve essere dentro i confini del terreno!');
                        return;
                    }
                    
                    // Se il punto è stato agganciato al confine ma è leggermente fuori, spostalo leggermente dentro
                    if (!isInside && distanceToBoundary <= 3) {
                        snappedPoint = movePointInsideBoundary(snappedPoint, terrenoBoundaryCoords);
                    }
                }
                
                // Salva il primo punto per la chiusura automatica
                if (poligonoCoords.length === 0) {
                    firstPoint = snappedPoint;
                }
                
                // Verifica se il click è vicino al primo punto (per chiudere il poligono)
                if (firstPoint && poligonoCoords.length >= 3) {
                    const distanzaDalPrimo = google.maps.geometry.spherical.computeDistanceBetween(
                        snappedPoint,
                        firstPoint
                    );
                    // Se il click è entro 20 metri dal primo punto, chiudi il poligono
                    if (distanzaDalPrimo < 20) {
                        poligonoCoords.push(firstPoint);
                        
                        // Termina tracciamento
                        isDrawingPolygon = false;
                        const btn = document.getElementById('btn-draw-polygon');
                        const mapContainer = document.querySelector('.modal-mappa-body');
                        console.log('[VENDEMMIA] Poligono chiuso automaticamente - Rimozione classe drawing-mode');
                        btn.textContent = '✏️ Traccia Poligono';
                        btn.style.background = '#17a2b8';
                        if (mapContainer) {
                            mapContainer.classList.remove('drawing-mode');
                            console.log('[VENDEMMIA] Classe drawing-mode rimossa. Classi dopo:', mapContainer.className);
                            // Rimuovi anche il cursore via JavaScript
                            const mappaElement = document.getElementById('mappa-vendemmia-container');
                            if (mappaElement) {
                                mappaElement.style.cursor = '';
                                const mapDivs = mappaElement.querySelectorAll('div');
                                const mapCanvas = mappaElement.querySelectorAll('canvas');
                                console.log('[VENDEMMIA] Rimozione cursore da elementi:', {
                                    divs: mapDivs.length,
                                    canvas: mapCanvas.length
                                });
                                mapDivs.forEach(div => {
                                    div.style.cursor = '';
                                });
                                mapCanvas.forEach(canvas => {
                                    canvas.style.cursor = '';
                                });
                            }
                        }
                        alert('Poligono chiuso! Puoi modificarlo trascinando i punti.');
                        
                        aggiornaPoligonoSullaMappa();
                        aggiornaInfoPoligono();
                        return;
                    }
                }
                
                poligonoCoords.push(snappedPoint);
                console.log('[VENDEMMIA] Punto aggiunto:', {
                    punto: snappedPoint,
                    totalePunti: poligonoCoords.length,
                    snapped: snapApplied
                });
                
                // Aggiorna poligono sulla mappa
                aggiornaPoligonoSullaMappa();
                
                // Aggiorna info
                aggiornaInfoPoligono();
            }, 300); // Timeout per distinguere singolo da doppio clic
        });
    }
};

function aggiornaPoligonoSullaMappa() {
    if (!mappaVendemmia || poligonoCoords.length < 2) return;
    
    // Rimuovi poligono precedente
    if (poligonoVendemmia) {
        poligonoVendemmia.setMap(null);
    }
    
    // Crea nuovo poligono
    poligonoVendemmia = new google.maps.Polygon({
        paths: poligonoCoords,
        fillColor: '#FF6B35', // Arancione acceso per migliore visibilità
        fillOpacity: 0.4,
        strokeColor: '#FF4500', // Rosso-arancione per bordo più visibile
        strokeWeight: 4,
        strokeOpacity: 1.0,
        editable: true,
        draggable: false
    });
    
    poligonoVendemmia.setMap(mappaVendemmia);
    
    // Listener per modifiche poligono (drag dei vertici)
    google.maps.event.addListener(poligonoVendemmia.getPath(), 'set_at', function() {
        poligonoCoords = poligonoVendemmia.getPath().getArray();
        aggiornaInfoPoligono();
    });
    
    google.maps.event.addListener(poligonoVendemmia.getPath(), 'insert_at', function() {
        poligonoCoords = poligonoVendemmia.getPath().getArray();
        aggiornaInfoPoligono();
    });
    
    google.maps.event.addListener(poligonoVendemmia.getPath(), 'remove_at', function() {
        poligonoCoords = poligonoVendemmia.getPath().getArray();
        aggiornaInfoPoligono();
    });
}

function aggiornaInfoPoligono() {
    const infoDiv = document.getElementById('mappa-info');
    const superficieDiv = document.getElementById('superficie-calcolata');
    const puntiDiv = document.getElementById('punti-tracciati');
    const btnClear = document.getElementById('btn-clear-polygon');
    const btnSave = document.getElementById('btn-save-polygon');
    const btnConferma = document.getElementById('btn-conferma-polygon');
    
    if (poligonoCoords.length >= 3) {
        // Calcola superficie
        const areaMq = google.maps.geometry.spherical.computeArea(poligonoCoords);
        const areaHa = areaMq / 10000; // Converti in ettari
        
        superficieDiv.textContent = formatHaIt(areaHa) + ' ha';
        puntiDiv.textContent = poligonoCoords.length;
        
        infoDiv.style.display = 'block';
        btnClear.style.display = 'inline-block';
        btnSave.style.display = 'inline-block';
        btnConferma.style.display = 'inline-block';
    } else {
        infoDiv.style.display = 'none';
        btnClear.style.display = 'none';
        btnSave.style.display = 'none';
        btnConferma.style.display = 'none';
    }
}

window.eliminaPoligono = function(resetDrawingMode = true) {
    if (poligonoVendemmia) {
        poligonoVendemmia.setMap(null);
        poligonoVendemmia = null;
    }
    poligonoCoords = [];
    firstPoint = null;
    
    // Resetta isDrawingPolygon solo se esplicitamente richiesto
    if (resetDrawingMode) {
        isDrawingPolygon = false;
        const mapContainer = document.querySelector('.modal-mappa-body');
        console.log('[VENDEMMIA] eliminaPoligono - Rimozione classe drawing-mode');
        if (mapContainer) {
            mapContainer.classList.remove('drawing-mode');
            // Rimuovi anche il cursore via JavaScript
            const mappaElement = document.getElementById('mappa-vendemmia-container');
            if (mappaElement) {
                mappaElement.style.cursor = '';
                const mapDivs = mappaElement.querySelectorAll('div');
                const mapCanvas = mappaElement.querySelectorAll('canvas');
                mapDivs.forEach(div => {
                    div.style.cursor = '';
                });
                mapCanvas.forEach(canvas => {
                    canvas.style.cursor = '';
                });
            }
        }
        const btn = document.getElementById('btn-draw-polygon');
        if (btn) {
            btn.textContent = '✏️ Traccia Poligono';
            btn.style.background = '#17a2b8';
        }
        if (mappaVendemmia.clickListener) {
            google.maps.event.removeListener(mappaVendemmia.clickListener);
            mappaVendemmia.clickListener = null;
        }
    }
    aggiornaInfoPoligono();
};

// ========== FUNZIONI HELPER PER SNAP E TOLLERANZA ==========

// Trova il vertice più vicino del terreno entro la distanza massima
function findNearestVertex(point, boundaryCoords, maxDistance) {
    let nearestVertex = null;
    let minDistance = maxDistance;
    
    boundaryCoords.forEach(vertex => {
        const distance = google.maps.geometry.spherical.computeDistanceBetween(point, vertex);
        if (distance < minDistance) {
            minDistance = distance;
            nearestVertex = vertex;
        }
    });
    
    return nearestVertex;
}

// Trova il punto più vicino sul confine del terreno (su un segmento di linea)
function findNearestPointOnBoundary(point, boundaryCoords, maxDistance) {
    let nearestPoint = null;
    let minDistance = maxDistance;
    
    // Itera su tutti i segmenti del confine
    for (let i = 0; i < boundaryCoords.length; i++) {
        const start = boundaryCoords[i];
        const end = boundaryCoords[(i + 1) % boundaryCoords.length]; // Ultimo punto si collega al primo
        
        // Calcola punto più vicino su questo segmento
        const closestPoint = getClosestPointOnSegment(point, start, end);
        const distance = google.maps.geometry.spherical.computeDistanceBetween(point, closestPoint);
        
        if (distance < minDistance) {
            minDistance = distance;
            nearestPoint = closestPoint;
        }
    }
    
    return nearestPoint;
}

// Calcola il punto più vicino su un segmento di linea
function getClosestPointOnSegment(point, segmentStart, segmentEnd) {
    const A = point.lat();
    const B = point.lng();
    const C = segmentStart.lat();
    const D = segmentStart.lng();
    const E = segmentEnd.lat();
    const F = segmentEnd.lng();
    
    // Calcola vettore del segmento
    const dx = E - C;
    const dy = F - D;
    const lengthSquared = dx * dx + dy * dy;
    
    if (lengthSquared === 0) {
        // Segmento degenere (punto)
        return segmentStart;
    }
    
    // Calcola parametro t (0 = start, 1 = end)
    const t = Math.max(0, Math.min(1, ((A - C) * dx + (B - D) * dy) / lengthSquared));
    
    // Calcola punto più vicino
    const closestLat = C + t * dx;
    const closestLng = D + t * dy;
    
    return new google.maps.LatLng(closestLat, closestLng);
}

// Calcola distanza minima da un punto al confine del terreno
function getDistanceToBoundary(point, boundaryCoords) {
    let minDistance = Infinity;
    
    for (let i = 0; i < boundaryCoords.length; i++) {
        const start = boundaryCoords[i];
        const end = boundaryCoords[(i + 1) % boundaryCoords.length];
        const closestPoint = getClosestPointOnSegment(point, start, end);
        const distance = google.maps.geometry.spherical.computeDistanceBetween(point, closestPoint);
        minDistance = Math.min(minDistance, distance);
    }
    
    return minDistance;
}

// Sposta un punto leggermente dentro il confine del terreno
function movePointInsideBoundary(point, boundaryCoords) {
    // Trova il punto più vicino sul confine
    const nearestBoundaryPoint = findNearestPointOnBoundary(point, boundaryCoords, 100);
    if (!nearestBoundaryPoint) return point;
    
    // Calcola vettore dal confine verso il centro del terreno
    const center = getPolygonCenter(boundaryCoords);
    const dx = center.lat() - nearestBoundaryPoint.lat();
    const dy = center.lng() - nearestBoundaryPoint.lng();
    const length = Math.sqrt(dx * dx + dy * dy);
    
    if (length === 0) return point;
    
    // Normalizza e sposta di 1 metro verso l'interno
    const moveDistance = 1 / 111000; // Circa 1 metro in gradi (approssimazione)
    const normalizedDx = dx / length;
    const normalizedDy = dy / length;
    
    return new google.maps.LatLng(
        nearestBoundaryPoint.lat() + normalizedDx * moveDistance,
        nearestBoundaryPoint.lng() + normalizedDy * moveDistance
    );
}

// Calcola centro di un poligono
function getPolygonCenter(coords) {
    let sumLat = 0, sumLng = 0;
    coords.forEach(coord => {
        sumLat += coord.lat();
        sumLng += coord.lng();
    });
    return new google.maps.LatLng(sumLat / coords.length, sumLng / coords.length);
}

window.salvaPoligono = function() {
    if (poligonoCoords.length < 3) {
        alert('Traccia almeno 3 punti per creare un poligono valido');
        return;
    }
    
    // Il poligono è già visibile sulla mappa
    // L'utente può confermare con "Conferma e Applica"
    alert('Poligono tracciato! Clicca "Conferma e Applica" per salvare e applicare la superficie.');
};

window.confermaPoligono = function() {
    if (poligonoCoords.length < 3) {
        alert('Traccia almeno 3 punti per creare un poligono valido');
        return;
    }
    
    // Calcola superficie
    const areaMq = google.maps.geometry.spherical.computeArea(poligonoCoords);
    const areaHa = areaMq / 10000; // Converti in ettari
    
    // Compila campo superficie
    const quantitaEttariInput = document.getElementById('quantitaEttari');
    if (quantitaEttariInput) {
        quantitaEttariInput.value = areaHa.toFixed(2);
        calcolaResa();
    }
    
    // Mostra info poligono salvato
    const poligonoInfo = document.getElementById('poligono-info');
    if (poligonoInfo) {
        poligonoInfo.style.display = 'block';
    }
    
    // Termina tracciamento se attivo
    if (isDrawingPolygon) {
        isDrawingPolygon = false;
        document.getElementById('btn-draw-polygon').textContent = '✏️ Traccia Poligono';
        document.getElementById('btn-draw-polygon').style.background = '#17a2b8';
        
        if (mappaVendemmia && mappaVendemmia.clickListener) {
            google.maps.event.removeListener(mappaVendemmia.clickListener);
            mappaVendemmia.clickListener = null;
        }
    }
    
    // Chiudi modal
    chiudiMappaTracciamento();
};

function caricaPoligonoEsistente(coordinate) {
    if (!coordinate || coordinate.length < 3 || !mappaVendemmia) return;
    
    // Converti coordinate in LatLng se necessario
    if (typeof coordinate[0] === 'object' && coordinate[0].lat !== undefined) {
        poligonoCoords = coordinate.map(c => 
            new google.maps.LatLng(c.lat, c.lng)
        );
    } else {
        // Già LatLng
        poligonoCoords = coordinate;
    }
    
    // Aggiorna poligono sulla mappa
    aggiornaPoligonoSullaMappa();
    aggiornaInfoPoligono();
    
    // Mostra info poligono salvato
    const poligonoInfo = document.getElementById('poligono-info');
    if (poligonoInfo) {
        poligonoInfo.style.display = 'block';
    }
}

// Chiudi modal mappa cliccando fuori
document.getElementById('modal-mappa-vendemmia').addEventListener('click', (e) => {
    if (e.target.id === 'modal-mappa-vendemmia') {
        chiudiMappaTracciamento();
    }
});

// Inizializza al caricamento
init();
installaAvvisoCarenzaVendemmia({ vigneti: () => vigneti });

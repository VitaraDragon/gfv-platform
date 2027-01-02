/**
 * Dashboard Controller - Logica principale dashboard
 * 
 * @module core/js/dashboard-controller
 */

import { dashboardPerfAsync } from './dashboard-perf.js';
import { applicaVoceDashboardTrattamenti } from '../../modules/trattamenti/js/voce-dashboard-trattamenti.js';
import { deveMostrareRiquadroMeteoHome } from './dashboard-meteo-riquadro.js';

// ============================================
// IMPORTS
// ============================================
// Le funzioni create* sono importate da dashboard-sections.js
// Le funzioni load* sono importate da dashboard-data.js
// Le funzioni di utilità sono importate da dashboard-utils-extended.js

// ============================================
// FUNZIONI PRINCIPALI
// ============================================

/**
 * Renderizza la dashboard in base ai ruoli e moduli disponibili
 * @param {Object} userData - Dati utente
 * @param {Array} availableModules - Moduli disponibili
 * @param {Object} callbacks - Callbacks per funzioni create* e load*
 * @param {Object} dependencies - Dipendenze Firebase e utilities
 */
export async function renderDashboard(userData, availableModules = [], callbacks, dependencies) {
    const {
        // Create functions
        createCoreBaseSection,
        createAdminSection,
        createManagerSection,
        createDashboardQuickBarSection,
        createDashboardDeadlinesRow,
        createDashboardModuleSidebar,
        createDashboardPanoramaHubSection,
        createDashboardMeteoSection,
        createDashboardModuleEntryTilesRow,
        createContoTerziCard,
        createVendemmiaMeccanicaCard,
        createVignetoCard,
        createFruttetoCard,
        createMagazzinoCard,
        createMacchineCard,
        createReportCard,
        createCaposquadraSection,
        createOperaioSection,
        // Load functions
        loadCoreStatsForManager,
        loadCaposquadraStats,
        loadRecentLavoriCaposquadra,
        loadComunicazioneRapida,
        loadComunicazioniInviateCaposquadra,
        loadComunicazioniOperaio,
        loadLavoriOggiOperaio,
        loadStatisticheOreOperaio,
        // Utility functions
        hasRole,
        hasOnlyCoreModules,
        hasManodoperaModule,
        setupDashboardTour
    } = callbacks;

    const container = document.getElementById('dashboard-content');
    if (!container) {
        console.error('Container dashboard non trovato');
        return;
    }
    
    container.innerHTML = '';

    const ruoli = userData.ruoli || [];
    const isCoreOnly = hasOnlyCoreModules(availableModules);
    const hasAdvancedModules = !isCoreOnly;
    const hasManodopera = hasManodoperaModule(availableModules);

    // Gestisci visibilità link "Invita Collaboratore" nell'header
    const invitaLink = document.getElementById('invita-collaboratore-link');
    if (invitaLink) {
        if (hasManodopera && (hasRole(userData, 'manager') || hasRole(userData, 'amministratore'))) {
            invitaLink.style.display = 'inline-flex';
        } else {
            invitaLink.style.display = 'none';
        }
    }

    const mappaHeaderLink = document.getElementById('mappa-aziendale-header-link');
    if (mappaHeaderLink) {
        if (hasRole(userData, 'manager') || hasRole(userData, 'amministratore')) {
            mappaHeaderLink.style.display = 'inline-flex';
        } else {
            mappaHeaderLink.style.display = 'none';
        }
    }

    // CORE BASE: Mostra solo se l'utente NON è solo Operaio o solo Caposquadra
    // ECCEZIONE: Se Manager o Amministratore ha modulo Manodopera attivo, nascondi Core Base
    const isOnlyOperaio = ruoli.length === 1 && hasRole(userData, 'operaio');
    const isOnlyCaposquadra = ruoli.length === 1 && hasRole(userData, 'caposquadra');
    const isManagerOrAdminWithManodopera = hasManodopera && (hasRole(userData, 'manager') || hasRole(userData, 'amministratore'));
    const shouldShowCoreBase = !isOnlyOperaio && !isOnlyCaposquadra && !isManagerOrAdminWithManodopera;
    
    if (shouldShowCoreBase) {
        // Per Manager/Amministratore senza Manodopera: colonna card (mappa su pagina dedicata)
        if ((hasRole(userData, 'manager') || hasRole(userData, 'amministratore')) && !hasManodopera) {
            const layout = document.createElement('div');
            layout.className = 'dashboard-panorama-layout';
            layout.setAttribute('data-tour-section', 'panoramica');

            const moduleMenu = createDashboardModuleSidebar({
                variant: 'core',
                availableModules,
                sottoScortaMagazzino: 0,
                ruoli
            });

            const main = document.createElement('div');
            main.className = 'dashboard-panorama-main';
            main.appendChild(moduleMenu);
            if (createDashboardMeteoSection && deveMostrareRiquadroMeteoHome({
                planId: (typeof window !== 'undefined' && window.__gfvSubscriptionPlanId) || 'base',
                hasMeteoModule: Array.isArray(availableModules) && availableModules.includes('meteo')
            })) {
                main.appendChild(createDashboardMeteoSection());
            }
            main.appendChild(createDashboardPanoramaHubSection());
            main.appendChild(createDashboardQuickBarSection());
            main.appendChild(createDashboardDeadlinesRow());

            layout.appendChild(main);
            container.appendChild(layout);
        } else {
            // Per altri utenti: layout normale con sezione Core Base
            const coreSection = createCoreBaseSection(userData, isCoreOnly, availableModules);
            if (coreSection) {
                coreSection.setAttribute('data-tour-section', 'core-base');
                container.appendChild(coreSection);
            }
        }
    }

    // Card Amministrazione (per Manager e Amministratore con Manodopera attivo)
    if (hasManodopera && (hasRole(userData, 'manager') || hasRole(userData, 'amministratore'))) {
        const layout = document.createElement('div');
        layout.className = 'dashboard-panorama-layout';
        layout.setAttribute('data-tour-section', 'panoramica');

        const moduleMenu = createDashboardModuleSidebar({
            variant: 'manodopera',
            availableModules,
            sottoScortaMagazzino: 0,
            ruoli
        });

        const main = document.createElement('div');
        main.className = 'dashboard-panorama-main';
        main.appendChild(moduleMenu);
        if (createDashboardMeteoSection && deveMostrareRiquadroMeteoHome({
            planId: (typeof window !== 'undefined' && window.__gfvSubscriptionPlanId) || 'base',
            hasMeteoModule: Array.isArray(availableModules) && availableModules.includes('meteo')
        })) {
            main.appendChild(createDashboardMeteoSection());
        }
        main.appendChild(createDashboardPanoramaHubSection());
        main.appendChild(createDashboardQuickBarSection());
        main.appendChild(createDashboardDeadlinesRow());

        layout.appendChild(main);
        container.appendChild(layout);

        const entryTiles = createDashboardModuleEntryTilesRow
            ? createDashboardModuleEntryTilesRow({ availableModules, ruoli })
            : null;
        if (entryTiles) container.appendChild(entryTiles);
    }

    // Ruoli avanzati: solo se ci sono moduli avanzati attivi
    if (hasAdvancedModules) {
        // Sezione Manager: con Manodopera la panoramica (hub + barra + scadenze) è già sopra; qui solo variant senza Manodopera
        if (hasRole(userData, 'manager')) {
            if (!hasManodopera) {
                // Layout normale per Manager senza Manodopera
                const managerSection = createManagerSection(
                    userData, 
                    isCoreOnly, 
                    availableModules, 
                    () => loadCoreStatsForManager(dependencies)
                );
                if (managerSection) {
                    managerSection.setAttribute('data-tour-section', 'gestione-core');
                    container.appendChild(managerSection);
                }
                
                // Card Conto Terzi (solo se modulo attivo) anche per Manager senza Manodopera
                const hasContoTerzi = availableModules && availableModules.includes('contoTerzi');
                if (hasContoTerzi) {
                    container.appendChild(createContoTerziCard());
                }

                const hasVendemmiaMeccanica = availableModules && availableModules.includes('vendemmiaMeccanica');
                if (hasVendemmiaMeccanica) {
                    container.appendChild(createVendemmiaMeccanicaCard());
                }
                
                // Card Vigneto (solo se modulo attivo) anche per Manager senza Manodopera
                const hasVigneto = availableModules && availableModules.includes('vigneto');
                if (hasVigneto) {
                    container.appendChild(createVignetoCard());
                }
                
                // Card Frutteto (solo se modulo attivo) anche per Manager senza Manodopera
                const hasFrutteto = availableModules && availableModules.includes('frutteto');
                if (hasFrutteto) {
                    container.appendChild(createFruttetoCard());
                }

                const hasMagazzino = availableModules && availableModules.includes('magazzino');
                if (hasMagazzino) {
                    container.appendChild(createMagazzinoCard(0));
                }

                const hasMacchine = availableModules && availableModules.includes('parcoMacchine');
                if (hasMacchine) {
                    container.appendChild(createMacchineCard());
                }
            }
        }

        // Sezione Caposquadra (solo con modulo Manodopera attivo)
        if (hasRole(userData, 'caposquadra')) {
            if (hasManodopera) {
                const caposquadraSection = createCaposquadraSection(
                    userData, 
                    isCoreOnly, 
                    availableModules, 
                    () => loadCaposquadraStats(userData, dependencies),
                    () => loadRecentLavoriCaposquadra(userData, dependencies),
                    () => loadComunicazioneRapida(userData, dependencies)
                );
                if (caposquadraSection) {
                    caposquadraSection.setAttribute('data-tour-section', 'caposquadra');
                    container.appendChild(caposquadraSection);
                    // Carica comunicazioni inviate dopo il rendering
                    loadComunicazioniInviateCaposquadra(userData, dependencies);
                }
            } else {
                // Messaggio se caposquadra ma modulo Manodopera non attivo
                const noModuleSection = document.createElement('div');
                noModuleSection.className = 'dashboard-section';
                noModuleSection.innerHTML = `
                    <h2><span class="section-icon">👷</span> Gestione Squadra</h2>
                    <div class="empty-state" style="padding: 40px;">
                        <div class="empty-state-icon">⚠️</div>
                        <h3>Modulo Manodopera non attivo</h3>
                        <p>Per accedere alle funzionalità di gestione squadra e lavori, è necessario attivare il modulo Manodopera.</p>
                        <p style="margin-top: 10px; font-size: 14px; color: #666;">Contatta l'amministratore per attivare il modulo.</p>
                    </div>
                `;
                container.appendChild(noModuleSection);
            }
        }

        // Sezione Operaio (solo con modulo Manodopera attivo)
        if (hasRole(userData, 'operaio')) {
            if (hasManodopera) {
                const operaioSection = createOperaioSection(
                    userData, 
                    isCoreOnly, 
                    availableModules, 
                    () => loadComunicazioniOperaio(userData, dependencies),
                    () => loadLavoriOggiOperaio(userData, dependencies),
                    () => loadStatisticheOreOperaio(userData, dependencies)
                );
                if (operaioSection) {
                    operaioSection.setAttribute('data-tour-section', 'operaio');
                    container.appendChild(operaioSection);
                }
            } else {
                // Messaggio se operaio ma modulo Manodopera non attivo
                const noModuleSection = document.createElement('div');
                noModuleSection.className = 'dashboard-section';
                noModuleSection.innerHTML = `
                    <h2><span class="section-icon">🔧</span> I Miei Lavori</h2>
                    <div class="empty-state" style="padding: 40px;">
                        <div class="empty-state-icon">⚠️</div>
                        <h3>Modulo Manodopera non attivo</h3>
                        <p>Per accedere alle funzionalità di gestione lavori e segnatura ore, è necessario attivare il modulo Manodopera.</p>
                        <p style="margin-top: 10px; font-size: 14px; color: #666;">Contatta l'amministratore per attivare il modulo.</p>
                    </div>
                `;
                container.appendChild(noModuleSection);
            }
        }
    }

    // Se non ha ruoli, mostra messaggio
    if (ruoli.length === 0) {
        container.innerHTML = `
            <div class="dashboard-section" style="grid-column: 1 / -1;">
                <div class="empty-state">
                    <div class="empty-state-icon">⚠️</div>
                    <h2>Nessun ruolo assegnato</h2>
                    <p>Contatta l'amministratore per ottenere i permessi necessari.</p>
                </div>
            </div>
        `;
    }

    if (ruoli.length > 0) {
        try {
            // Usa i moduli già risolti (pagati + prova): evita cache tenant stale.
            await applicaVoceDashboardTrattamenti(container, {
                tenant: { modules: Array.isArray(availableModules) ? availableModules.slice() : [] },
                ruoli: userData && userData.ruoli
            });
        } catch (err) {
            console.warn('[dashboard] voce trattamenti non applicata');
        }
    }

    // Setup tour
    if (setupDashboardTour) {
        setupDashboardTour(userData);
    }
}




/**
 * Tony Widget – Engine: mappe pagine, resolve, getUrl, pulizia testo e estrazione risposta.
 * @module core/js/tony/engine
 */

export var TONY_PAGE_MAP = {
    'dashboard': 'core/dashboard-standalone.html',
    'home': 'core/dashboard-standalone.html',
    'pagina principale': 'core/dashboard-standalone.html',
    'terreni': 'core/terreni-standalone.html',
    'mappa': 'core/terreni-standalone.html',
    'mappa aziendale': 'core/mappa-aziendale-standalone.html',
    'mappa azienda': 'core/mappa-aziendale-standalone.html',
    'appezzamenti': 'core/terreni-standalone.html',
    'attivita': 'core/attivita-standalone.html', 'attività': 'core/attivita-standalone.html',
    'lavori': 'core/admin/gestione-lavori-standalone.html', 'gestione lavori': 'core/admin/gestione-lavori-standalone.html',
    'segnatura ore': 'core/segnatura-ore-standalone.html', 'segnare ore': 'core/segnatura-ore-standalone.html',
    'workspace campo': 'core/mobile/field-workspace-standalone.html',
    'field workspace': 'core/mobile/field-workspace-standalone.html',
    'comunicazioni': 'core/mobile/field-workspace-standalone.html?openSlide=comunicazioni',
    'comunicazioni squadra': 'core/mobile/field-workspace-standalone.html?openSlide=comunicazioni',
    'comunicazioni caposquadra': 'core/mobile/field-workspace-standalone.html?openSlide=comunicazioni',
    // Slide mobile nel workspace campo (iframe stats); non la pagina Statistiche desktop manager.
    'statistiche lavoratore': 'core/mobile/field-workspace-standalone.html?openSlide=statistiche',
    'statistiche campo': 'core/mobile/field-workspace-standalone.html?openSlide=statistiche',
    // Slide Lavoro nel workspace mobile (profilo campo); non Gestione Lavori manager.
    'lavoro campo': 'core/mobile/field-workspace-standalone.html?openSlide=lavoro',
    'validazione ore': 'core/admin/validazione-ore-standalone.html', 'validare ore': 'core/admin/validazione-ore-standalone.html',
    'lavori caposquadra': 'core/admin/lavori-caposquadra-standalone.html', 'i miei lavori': 'core/admin/lavori-caposquadra-standalone.html',
    'statistiche': 'core/statistiche-standalone.html',
    'statistiche manodopera': 'core/admin/statistiche-manodopera-standalone.html', 'statistiche ore': 'core/admin/statistiche-manodopera-standalone.html',
    'gestisci utenti': 'core/admin/gestisci-utenti-standalone.html', 'utenti': 'core/admin/gestisci-utenti-standalone.html',
    'gestione squadre': 'core/admin/gestione-squadre-standalone.html', 'squadre': 'core/admin/gestione-squadre-standalone.html',
    'gestione operai': 'core/admin/gestione-operai-standalone.html', 'operai': 'core/admin/gestione-operai-standalone.html',
    'compensi operai': 'core/admin/compensi-operai-standalone.html', 'compensi': 'core/admin/compensi-operai-standalone.html',
    'gestione macchine': 'core/admin/gestione-macchine-standalone.html',
    'macchine': 'modules/macchine/views/macchine-dashboard-standalone.html',
    'parcoMacchine': 'modules/macchine/views/macchine-dashboard-standalone.html',
    'parco macchine': 'modules/macchine/views/macchine-dashboard-standalone.html',
    'trattori': 'modules/macchine/views/macchine-dashboard-standalone.html',
    'mezzi': 'modules/macchine/views/macchine-dashboard-standalone.html',
    'elenco trattori': 'modules/macchine/views/trattori-list-standalone.html',
    'trattori list': 'modules/macchine/views/trattori-list-standalone.html',
    'lista trattori': 'modules/macchine/views/trattori-list-standalone.html',
    'elenco attrezzi': 'modules/macchine/views/attrezzi-list-standalone.html',
    'attrezzi list': 'modules/macchine/views/attrezzi-list-standalone.html',
    'lista attrezzi': 'modules/macchine/views/attrezzi-list-standalone.html',
    'elenco attrezzature': 'modules/macchine/views/attrezzi-list-standalone.html',
    'elenco flotta': 'modules/macchine/views/flotta-list-standalone.html',
    'flotta list': 'modules/macchine/views/flotta-list-standalone.html',
    'lista flotta': 'modules/macchine/views/flotta-list-standalone.html',
    'scadenze': 'modules/macchine/views/scadenze-list-standalone.html',
    'elenco scadenze': 'modules/macchine/views/scadenze-list-standalone.html',
    'scadenze macchine': 'modules/macchine/views/scadenze-list-standalone.html',
    'manodopera': 'modules/manodopera/views/manodopera-home-standalone.html',
    'impegni giornalieri': 'modules/manodopera/views/impegni-giornalieri-standalone.html',
    'impegni giorno': 'modules/manodopera/views/impegni-giornalieri-standalone.html',
    'magazzino': 'modules/magazzino/views/magazzino-home-standalone.html',
    'scorte': 'modules/magazzino/views/magazzino-home-standalone.html',
    'carburante': 'modules/magazzino/views/carburante-home-standalone.html',
    'hub carburante': 'modules/magazzino/views/carburante-home-standalone.html',
    'home carburante': 'modules/magazzino/views/carburante-home-standalone.html',
    'gasolio': 'modules/magazzino/views/carburante-home-standalone.html',
    'prodotti': 'modules/magazzino/views/prodotti-standalone.html', 'anagrafica prodotti': 'modules/magazzino/views/prodotti-standalone.html',
    'movimenti': 'modules/magazzino/views/movimenti-standalone.html', 'movimenti magazzino': 'modules/magazzino/views/movimenti-standalone.html',
    'tracciabilità consumi': 'modules/magazzino/views/tracciabilita-consumi-standalone.html',
    'tracciabilita consumi': 'modules/magazzino/views/tracciabilita-consumi-standalone.html',
    'consumi magazzino': 'modules/magazzino/views/tracciabilita-consumi-standalone.html',
    'trattamenti': 'modules/trattamenti/views/trattamenti-hub-standalone.html',
    'registro trattamenti': 'modules/trattamenti/views/trattamenti-hub-standalone.html',
    'vigneto': 'modules/vigneto/views/vigneto-dashboard-standalone.html',
    'uva': 'modules/vigneto/views/vigneto-dashboard-standalone.html',
    'vigneti': 'modules/vigneto/views/vigneti-standalone.html',
    'statistiche vigneto': 'modules/vigneto/views/vigneto-statistiche-standalone.html',
    'vigneto statistiche': 'modules/vigneto/views/vigneto-statistiche-standalone.html',
    'vendemmia': 'modules/vigneto/views/vendemmia-standalone.html',
    'potatura vigneto': 'modules/vigneto/views/potatura-standalone.html',
    'trattamenti vigneto': 'modules/vigneto/views/trattamenti-standalone.html',
    'concimazioni vigneto': 'modules/vigneto/views/concimazioni-standalone.html',
    'concimazione vigneto': 'modules/vigneto/views/concimazioni-standalone.html',
    'calcolo materiali': 'modules/vigneto/views/calcolo-materiali-standalone.html?coltura=vigneto',
    'calcolo materiali frutteto': 'modules/vigneto/views/calcolo-materiali-standalone.html?coltura=frutteto',
    'pianificazione impianto frutteto': 'modules/vigneto/views/pianifica-impianto-standalone.html?coltura=frutteto',
    'pianifica impianto frutteto': 'modules/vigneto/views/pianifica-impianto-standalone.html?coltura=frutteto',
    'pianificazione impianto': 'modules/vigneto/views/pianifica-impianto-standalone.html?coltura=vigneto',
    'pianifica impianto': 'modules/vigneto/views/pianifica-impianto-standalone.html?coltura=vigneto',
    'impianto': 'modules/vigneto/views/pianifica-impianto-standalone.html?coltura=vigneto',
    'frutteto': 'modules/frutteto/views/frutteto-dashboard-standalone.html',
    'frutteti': 'modules/frutteto/views/frutteti-standalone.html',
    'seminativo': 'modules/seminativo/views/seminativo-dashboard-standalone.html',
    'seminativi': 'modules/seminativo/views/seminativi-standalone.html',
    'piano colturale': 'modules/seminativo/views/piano-colturale-standalone.html',
    'semina seminativo': 'modules/seminativo/views/semina-standalone.html',
    'lavorazioni seminativo': 'modules/seminativo/views/lavorazioni-standalone.html',
    'trattamenti seminativo': 'modules/seminativo/views/trattamenti-standalone.html',
    'concimazioni seminativo': 'modules/seminativo/views/concimazioni-standalone.html',
    'concimazione seminativo': 'modules/seminativo/views/concimazioni-standalone.html',
    'raccolta seminativo': 'modules/seminativo/views/raccolta-standalone.html',
    'statistiche seminativo': 'modules/seminativo/views/seminativo-statistiche-standalone.html',
    'seminativo statistiche': 'modules/seminativo/views/seminativo-statistiche-standalone.html',
    'orticole': 'modules/orticole/views/orticole-dashboard-standalone.html',
    'orticole anagrafica': 'modules/orticole/views/orticole-anagrafica-standalone.html',
    'campagne orticole': 'modules/orticole/views/orticole-anagrafica-standalone.html',
    'semina orticole': 'modules/orticole/views/impianto-standalone.html',
    'trapianto orticole': 'modules/orticole/views/impianto-standalone.html',
    'lavorazioni orticole': 'modules/orticole/views/lavorazioni-standalone.html',
    'irrigazione orticole': 'modules/orticole/views/irrigazione-standalone.html',
    'trattamenti orticole': 'modules/orticole/views/trattamenti-standalone.html',
    'concimazioni orticole': 'modules/orticole/views/concimazioni-standalone.html',
    'concimazione orticole': 'modules/orticole/views/concimazioni-standalone.html',
    'raccolta orticole': 'modules/orticole/views/raccolta-standalone.html',
    'statistiche orticole': 'modules/orticole/views/orticole-statistiche-standalone.html',
    'orticole statistiche': 'modules/orticole/views/orticole-statistiche-standalone.html',
    'oliveto': 'core/dashboard-standalone.html',
    'ulivi': 'core/dashboard-standalone.html',
    'olio': 'core/dashboard-standalone.html',
    'statistiche frutteto': 'modules/frutteto/views/frutteto-statistiche-standalone.html',
    'frutteto statistiche': 'modules/frutteto/views/frutteto-statistiche-standalone.html',
    'raccolta frutta': 'modules/frutteto/views/raccolta-frutta-standalone.html',
    'potatura frutteto': 'modules/frutteto/views/potatura-standalone.html',
    'trattamenti frutteto': 'modules/frutteto/views/trattamenti-standalone.html',
    'concimazioni frutteto': 'modules/frutteto/views/concimazioni-standalone.html',
    'concimazione frutteto': 'modules/frutteto/views/concimazioni-standalone.html',
    'conto terzi': 'modules/conto-terzi/views/conto-terzi-home-standalone.html',
    'contoterzi': 'modules/conto-terzi/views/conto-terzi-home-standalone.html',
    'clienti': 'modules/conto-terzi/views/clienti-standalone.html',
    'preventivi': 'modules/conto-terzi/views/preventivi-standalone.html',
    'tariffe': 'modules/conto-terzi/views/tariffe-standalone.html',
    'terreni clienti': 'modules/conto-terzi/views/terreni-clienti-standalone.html',
    'mappa clienti': 'modules/conto-terzi/views/mappa-clienti-standalone.html',
    'vendemmia meccanica': 'modules/vendemmia-meccanica/views/vm-home-standalone.html',
    'vendemmia meccanizzata': 'modules/vendemmia-meccanica/views/vm-home-standalone.html',
    'vm home': 'modules/vendemmia-meccanica/views/vm-home-standalone.html',
    'piano stagione': 'modules/vendemmia-meccanica/views/piano-stagione-standalone.html',
    'piano stagione vm': 'modules/vendemmia-meccanica/views/piano-stagione-standalone.html',
    'calcolatore': 'modules/vendemmia-meccanica/views/calcolatore-standalone.html',
    'calcolatore vendemmia meccanica': 'modules/vendemmia-meccanica/views/calcolatore-standalone.html',
    'calcoli salvati': 'modules/vendemmia-meccanica/views/calcoli-salvati-standalone.html',
    'tariffe vm': 'modules/vendemmia-meccanica/views/tariffe-vm-standalone.html',
    'bilancio vm': 'modules/vendemmia-meccanica/views/bilancio-vm-standalone.html',
    'report': 'modules/report/views/report-dashboard-standalone.html',
    'report terreni': 'modules/report/views/report-terreni-standalone.html',
    'report vigneto': 'modules/report/views/report-standalone.html',
    'meteo': 'modules/meteo/views/meteo-dashboard-standalone.html',
    'modulo meteo': 'modules/meteo/views/meteo-dashboard-standalone.html',
    'previsioni meteo': 'modules/meteo/views/meteo-dashboard-standalone.html',
    'amministrazione': 'core/admin/amministrazione-standalone.html',
    'guasti': 'modules/macchine/views/guasti-list-standalone.html',
    'gestione guasti': 'modules/macchine/views/guasti-list-standalone.html',
    'elenco guasti': 'modules/macchine/views/guasti-list-standalone.html',
    'segnalazione guasti': 'core/admin/segnalazione-guasti-standalone.html',
    'abbonamento': 'core/admin/abbonamento-standalone.html',
    'impostazioni': 'core/admin/impostazioni-standalone.html',
    'diario': 'core/attivita-standalone.html',
    'statistiche del vigneto': 'modules/vigneto/views/vigneto-statistiche-standalone.html',
    'statistiche del frutteto': 'modules/frutteto/views/frutteto-statistiche-standalone.html',
    'segnala guasto': 'core/admin/segnalazione-guasti-standalone.html',
    'segnalazione guasto': 'core/admin/segnalazione-guasti-standalone.html',
    'nuovo preventivo': 'modules/conto-terzi/views/nuovo-preventivo-standalone.html',
    'accetta preventivo': 'modules/conto-terzi/views/accetta-preventivo-standalone.html'
};

export var TONY_LABEL_MAP = {
    'dashboard': 'Dashboard', 'home': 'Dashboard', 'pagina principale': 'Dashboard',
    'terreni': 'Terreni', 'mappa': 'Terreni', 'mappa aziendale': 'Mappa aziendale', 'mappa azienda': 'Mappa aziendale', 'appezzamenti': 'Terreni',
    'attivita': 'Diario attività', 'attività': 'Diario attività',
    'lavori': 'Gestione Lavori', 'gestione lavori': 'Gestione Lavori',
    'segnatura ore': 'Segnatura Ore', 'segnare ore': 'Segnatura Ore',
    'workspace campo': 'Workspace campo', 'field workspace': 'Workspace campo',
    'comunicazioni': 'Comunicazioni', 'comunicazioni squadra': 'Comunicazioni', 'comunicazioni caposquadra': 'Comunicazioni',
    'statistiche lavoratore': 'Le tue statistiche', 'statistiche campo': 'Le tue statistiche',
    'lavoro campo': 'Lavoro',
    'validazione ore': 'Validazione Ore', 'validare ore': 'Validazione Ore',
    'lavori caposquadra': 'I miei Lavori', 'i miei lavori': 'I miei Lavori',
    'statistiche': 'Statistiche', 'statistiche manodopera': 'Statistiche Manodopera', 'statistiche ore': 'Statistiche Manodopera',
    'gestisci utenti': 'Gestisci Utenti', 'utenti': 'Gestisci Utenti',
    'gestione squadre': 'Gestione Squadre', 'squadre': 'Gestione Squadre',
    'gestione operai': 'Gestione Operai', 'operai': 'Gestione Operai',
    'compensi operai': 'Compensi Operai', 'compensi': 'Compensi Operai',
    'gestione macchine': 'Anagrafica macchine',
    'macchine': 'Parco Macchine', 'parcoMacchine': 'Parco Macchine', 'parco macchine': 'Parco Macchine',
    'trattori': 'Parco Macchine', 'mezzi': 'Parco Macchine',
    'elenco trattori': 'Elenco Trattori', 'trattori list': 'Elenco Trattori', 'lista trattori': 'Elenco Trattori',
    'elenco attrezzi': 'Elenco Attrezzature', 'attrezzi list': 'Elenco Attrezzature', 'lista attrezzi': 'Elenco Attrezzature', 'elenco attrezzature': 'Elenco Attrezzature',
    'elenco flotta': 'Automezzi aziendali', 'flotta list': 'Automezzi aziendali', 'lista flotta': 'Automezzi aziendali',
    'flotta': 'Automezzi aziendali',
    'tracciabilita consumi': 'Consumi per categoria', 'tracciabilità consumi': 'Consumi per categoria', 'consumi magazzino': 'Consumi per categoria',
    'hub trattamenti': 'Registro trattamenti', 'trattamenti hub': 'Registro trattamenti', 'home trattamenti': 'Registro trattamenti',
    'ortive': 'Orticole',
    'standby': 'sospeso per assenza', 'sospeso per assenza': 'sospeso per assenza',
    'rinvia': 'rinviato', 'rinviato': 'rinviato', 'sospendi': 'sospeso',
    'scadenze': 'Scadenze', 'elenco scadenze': 'Scadenze', 'scadenze macchine': 'Scadenze',
    'manodopera': 'Manodopera',
    'impegni giornalieri': 'Impegni giornalieri',
    'impegni giorno': 'Impegni giornalieri',
    'magazzino': 'Magazzino', 'scorte': 'Magazzino',
    'carburante': 'Carburante', 'hub carburante': 'Carburante', 'home carburante': 'Carburante', 'gasolio': 'Carburante',
    'prodotti': 'Prodotti', 'anagrafica prodotti': 'Prodotti',
    'movimenti': 'Movimenti', 'movimenti magazzino': 'Movimenti',
    'trattamenti': 'Registro trattamenti', 'registro trattamenti': 'Registro trattamenti',
    'vigneto': 'Vigneto', 'uva': 'Vigneto', 'vigneti': 'Vigneti',
    'statistiche vigneto': 'Statistiche Vigneto', 'vigneto statistiche': 'Statistiche Vigneto',
    'vendemmia': 'Vendemmia', 'potatura vigneto': 'Potatura Vigneto', 'trattamenti vigneto': 'Trattamenti Vigneto',
    'concimazioni vigneto': 'Concimazioni Vigneto', 'concimazione vigneto': 'Concimazioni Vigneto',
    'calcolo materiali': 'Calcolo Materiali', 'calcolo materiali frutteto': 'Calcolo Materiali Frutteto',
    'pianificazione impianto': 'Pianificazione Impianto', 'pianifica impianto': 'Pianificazione Impianto', 'impianto': 'Pianificazione Impianto',
    'pianificazione impianto frutteto': 'Pianificazione impianto (Frutteto)', 'pianifica impianto frutteto': 'Pianificazione impianto (Frutteto)',
    'frutteto': 'Frutteto', 'frutteti': 'Frutteti',
    'seminativo': 'Seminativo', 'seminativi': 'Anagrafica seminativo',
    'orticole': 'Orticole', 'orticole anagrafica': 'Anagrafica Orticole', 'campagne orticole': 'Campagne Orticole',
    'piano colturale': 'Piano colturale',
    'semina seminativo': 'Semina',
    'lavorazioni seminativo': 'Lavorazioni terreno',
    'trattamenti seminativo': 'Trattamenti Seminativo',
    'concimazioni seminativo': 'Concimazioni Seminativo',
    'concimazione seminativo': 'Concimazioni Seminativo',
    'raccolta seminativo': 'Raccolta / mietitura',
    'statistiche seminativo': 'Statistiche Seminativo',
    'seminativo statistiche': 'Statistiche Seminativo',
    'oliveto': 'Oliveto', 'ulivi': 'Oliveto', 'olio': 'Oliveto',
    'statistiche frutteto': 'Statistiche Frutteto', 'frutteto statistiche': 'Statistiche Frutteto',
    'raccolta frutta': 'Raccolta Frutta', 'potatura frutteto': 'Potatura Frutteto', 'trattamenti frutteto': 'Trattamenti Frutteto',
    'concimazioni frutteto': 'Concimazioni Frutteto', 'concimazione frutteto': 'Concimazioni Frutteto',
    'conto terzi': 'Conto Terzi', 'contoterzi': 'Conto Terzi',
    'clienti': 'Clienti', 'preventivi': 'Preventivi', 'tariffe': 'Tariffe',
    'terreni clienti': 'Terreni Clienti', 'mappa clienti': 'Mappa Clienti',
    'vendemmia meccanica': 'Vendemmia meccanica', 'vendemmia meccanizzata': 'Vendemmia meccanica', 'vm home': 'Vendemmia meccanica',
    'piano stagione': 'Piano stagione', 'piano stagione vm': 'Piano stagione',
    'calcolatore': 'Calcolatore VM', 'calcolatore vendemmia meccanica': 'Calcolatore VM',
    'calcoli salvati': 'Calcoli salvati', 'tariffe vm': 'Tariffe VM', 'bilancio vm': 'Bilancio VM',
    'report': 'Report', 'report terreni': 'Report Terreni', 'report vigneto': 'Report Vigneto', 'amministrazione': 'Amministrazione', 'guasti': 'Elenco Guasti', 'gestione guasti': 'Elenco Guasti', 'elenco guasti': 'Elenco Guasti',
    'meteo': 'Meteo', 'modulo meteo': 'Meteo', 'previsioni meteo': 'Meteo',
    'segnalazione guasti': 'Segnalazione Guasti', 'abbonamento': 'Abbonamento',
    'impostazioni': 'Impostazioni', 'diario': 'Diario attività',
    'statistiche del vigneto': 'Statistiche Vigneto', 'statistiche del frutteto': 'Statistiche Frutteto',
    'segnala guasto': 'Segnalazione Guasti', 'segnalazione guasto': 'Segnalazione Guasti',
    'nuovo preventivo': 'Nuovo Preventivo', 'accetta preventivo': 'Accetta Preventivo'
};

export function resolveTarget(raw) {
    var t = (raw || '').toString().toLowerCase().trim().replace(/\s+/g, ' ').replace(/[àáâãä]/g, 'a').replace(/[èéêë]/g, 'e').replace(/[ìíîï]/g, 'i').replace(/[òóôõö]/g, 'o').replace(/[ùúûü]/g, 'u');
    if (TONY_PAGE_MAP[t]) return t;
    var aliases = {
        'statistiche del vigneto': 'statistiche vigneto', 'statistiche vigneto': 'statistiche vigneto',
        'statistiche del frutteto': 'statistiche frutteto', 'statistiche frutteto': 'statistiche frutteto',
        'anagrafica vigneti': 'vigneti', 'anagrafica terreni': 'terreni', 'anagrafica clienti': 'clienti',
        'anagrafica prodotti': 'prodotti', 'anagrafica operai': 'operai', 'anagrafica squadre': 'squadre',
        'diario attività': 'attivita', 'diario attivita': 'attivita', 'modulo attività': 'attivita',
        'pagina terreni': 'terreni', 'pagina vigneti': 'vigneti', 'pagina frutteti': 'frutteti',
        'pianificazione impianto vigneto': 'pianificazione impianto', 'impianto vigneto': 'pianificazione impianto',
        'pianificazione impianto frutteto': 'pianificazione impianto frutteto', 'impianto frutteto': 'pianificazione impianto frutteto',
        'home vigneto': 'vigneto', 'home frutteto': 'frutteto', 'home magazzino': 'magazzino',
        'hub carburante': 'carburante', 'home carburante': 'carburante', 'dashboard carburante': 'carburante',
        'home seminativo': 'seminativo', 'dashboard seminativo': 'seminativo',
        'anagrafica seminativo': 'seminativi', 'hub seminativo': 'seminativo',
        'home orticole': 'orticole', 'dashboard orticole': 'orticole',
        'anagrafica orticole': 'orticole anagrafica', 'hub orticole': 'orticole',
        'home vendemmia meccanica': 'vendemmia meccanica', 'hub vendemmia meccanica': 'vendemmia meccanica',
        'home report': 'report', 'hub report': 'report',
        'home manodopera': 'manodopera', 'dashboard manodopera': 'manodopera',
        'home trattamenti': 'trattamenti', 'hub trattamenti': 'trattamenti',
        'dashboard trattamenti': 'trattamenti', 'registro unico trattamenti': 'trattamenti',
        'home conto terzi': 'conto terzi', 'contoterzi': 'conto terzi',
        'dashboard frutteto': 'frutteto', 'dashboard vigneto': 'vigneto', 'cosa devo fare': 'lavori',
        'previsioni': 'meteo', 'previsioni del tempo': 'meteo',
        'gestione lavori': 'lavori', 'parco macchine': 'parcoMacchine',
        'field-workspace': 'workspace campo', 'workspace mobile': 'workspace campo',
        'home campo': 'workspace campo', 'flusso campo': 'workspace campo',
        'messaggi': 'comunicazioni', 'messaggi squadra': 'comunicazioni',
        'messaggi caposquadra': 'comunicazioni', 'messaggi del capo': 'comunicazioni',
        'comunicazioni del caposquadra': 'comunicazioni', 'comunicazioni del capo': 'comunicazioni',
        'mie statistiche': 'statistiche lavoratore', 'le mie statistiche': 'statistiche lavoratore',
        'statistiche personali': 'statistiche lavoratore', 'statistiche operaio': 'statistiche lavoratore',
        'lavoro campo': 'lavoro campo', 'slide lavoro': 'lavoro campo', 'il lavoro': 'lavoro campo',
        'alle ore': 'segnatura ore', 'segna ore': 'segnatura ore', 'segna le ore': 'segnatura ore'
    };
    if (aliases[t]) return aliases[t];
    var normalized = t.replace(/\b(del|della|dei|delle|pagina|modulo|sezione|anagrafica)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (TONY_PAGE_MAP[normalized]) return normalized;
    for (var k in TONY_PAGE_MAP) {
        if (t.indexOf(k) !== -1 && k.length >= 4) return k;
    }
    return null;
}

/**
 * Home ERP (`core/dashboard-standalone.html`), non le dashboard di modulo
 * (meteo/vigneto/frutteto/macchine/report).
 * @param {string} [pathname]
 * @returns {boolean}
 */
export function isTonyMainDashboardPath(pathname) {
    var p = String(
        pathname != null
            ? pathname
            : (typeof window !== 'undefined' && window.location && window.location.pathname) || ''
    )
        .toLowerCase()
        .replace(/\\/g, '/');
    return /(?:^|\/)dashboard-standalone(?:\.html)?(?:[?#]|$)/.test(p);
}

/**
 * «Portami alla dashboard / home / pagina principale» senza qualificatore di modulo.
 * @param {string} text
 * @returns {boolean}
 */
export function isTonyMainDashboardNavRequest(text) {
    var m = String(text || '').toLowerCase();
    if (!m) return false;
    if (!/\b(apri|portami|riportami|torna|vai\s+a|vai\s+al|vai\s+alla|vai\s+alle|vai\s+ai|mandami|mostrami\s+la\s+pagina|naviga)\b/i.test(m)) {
        return false;
    }
    var hasModuleHub = /\b(manodopera|magazzino|carburante|gasolio|meteo|vigneto|frutteto|macchine|conto\s+terzi|campo)\b/i.test(m);
    if ((/\bpagina\s+principale\b/i.test(m) || /\bhome\b/i.test(m)) && !hasModuleHub) return true;
    if (/\bdashboard\b/i.test(m) && !hasModuleHub) return true;
    return false;
}

/**
 * Pagina modulo Meteo (`meteo-dashboard-standalone.html`), non la home ERP.
 * @param {string} [pathname]
 * @returns {boolean}
 */
export function isTonyMeteoModulePath(pathname) {
    var p = String(
        pathname != null
            ? pathname
            : (typeof window !== 'undefined' && window.location && window.location.pathname) || ''
    )
        .toLowerCase()
        .replace(/\\/g, '/');
    return /(?:^|\/)meteo-dashboard-standalone(?:\.html)?(?:[?#]|$)/.test(p);
}

export function getUrlForTarget(target, pathname) {
    var resolved = resolveTarget(target);
    if (!resolved) return null;
    var pathFromRoot = TONY_PAGE_MAP[resolved];
    if (!pathFromRoot) return null;
    pathFromRoot = pathFromRoot.replace(/^\//, '');
    var p = (pathname || (typeof window !== 'undefined' && window.location && window.location.pathname) || '').replace(/\\/g, '/');
    var base = (p.indexOf('/gfv-platform/') >= 0) ? '/gfv-platform' : '';
    return (base ? base + '/' : '/') + pathFromRoot;
}

/**
 * Rimuove dal testo discorsivo oggetti JSON che il modello a volte concatena (es. {"command":"APRI_PAGINA",...}).
 */
function stripLeakedTonyCommandJsonFromText(t) {
    if (!t || typeof t !== 'string') return t;
    var out = t;
    var safety = 0;
    while (safety++ < 24) {
        var start = -1;
        for (var k = 0; k < out.length; k++) {
            if (out[k] !== '{') continue;
            var head = out.slice(k, Math.min(out.length, k + 700));
            if (!/"\s*command\s*"\s*:|'\s*command\s*'\s*:|"\s*action\s*"\s*:\s*"/i.test(head)) continue;
            start = k;
            break;
        }
        if (start < 0) break;
        var depth = 0;
        var j = start;
        for (; j < out.length; j++) {
            var c = out[j];
            if (c === '{') depth++;
            else if (c === '}') {
                depth--;
                if (depth === 0) {
                    j++;
                    break;
                }
            }
        }
        if (depth !== 0) {
            // JSON troncato: il payload non è chiudibile, non va in chat.
            return out.slice(0, start).replace(/\s+$/g, '').trim();
        }
        var before = out.slice(0, start).replace(/\s+$/g, '');
        var after = out.slice(j).replace(/^\s*[.,:;]\s*/g, '');
        out = (before + (before.length && after.length ? ' ' : '') + after).replace(/\s{2,}/g, ' ').trim();
    }
    return out;
}

/**
 * Rimuove coda tipo "commands": [ { "type": "QUICK_SAVE", ... quando il modello concatena JSON malformato (senza graffa iniziale).
 */
function stripLeakedTonyCommandsArrayTail(t) {
    if (!t || typeof t !== 'string') return t;
    var idx = t.search(/"commands"\s*:\s*\[/i);
    if (idx < 0) return t;
    var bracket = t.indexOf('[', idx);
    if (bracket < 0) return t;
    var depth = 0;
    var i = bracket;
    for (; i < t.length; i++) {
        var c = t[i];
        if (c === '[') depth++;
        else if (c === ']') {
            depth--;
            if (depth === 0) {
                i++;
                break;
            }
        }
    }
    if (depth !== 0) return t;
    var head = t.slice(0, idx).replace(/[,\s]+$/g, '').trim();
    head = head.replace(/^[\s\n\uFEFF\{,]*["']?text["']?\s*:\s*["']/i, '');
    head = head.replace(/\\n/g, ' ');
    head = head.replace(/["']\s*,?\s*$/g, '').trim();
    var after = t.slice(i).replace(/^[\s,}\]]+/, '').trim();
    var out = (head + (head && after ? ' ' : '') + after).replace(/\s{2,}/g, ' ').trim();
    return out;
}

/**
 * Rimuove residui JSON dal testo (graffe, virgolette, virgole finali) per display e TTS.
 */
export function normalizeTonyTextWhitespace(s) {
    if (s == null || typeof s !== 'string') return '';
    var t = s;
    t = t.replace(/[\u00a0\u2000-\u200b\u202f\u205f\u3000]/g, ' ');
    t = t.replace(/\r\n?|\n+/g, ' ');
    t = t.replace(/([.!?])\s+/g, '$1 ');
    t = t.replace(/\s{2,}/g, ' ');
    return t.trim();
}

/**
 * Euristica: frase utente (STT) probabilmente interrogativa in italiano.
 * @param {string} text
 * @returns {boolean}
 */
export function isItalianLikelyQuestion(text) {
    if (!text || typeof text !== 'string') return false;
    var t = text.trim();
    if (!t) return false;
    if (/[?!]$/.test(t)) return t.endsWith('?');
    if (/[.!]$/.test(t)) return false;

    var lower = t.toLowerCase();

    if (/^(ciao|salve|buongiorno|buonasera|hey)\b/.test(lower) &&
        /\b(tutto bene|tutto ok|come stai)\b/.test(lower)) return false;
    if (/^che\s+(bello|bella|brutto|bene|male|fortuna|figura|schifo|noia|pazzesco|grosso|grossa)\b/.test(lower)) return false;

    if (/^(come|cosa|che\s+cosa|che|chi|dove|quando|quale|quali|quanto|quanta|quanti|quante|perch[eé]|perche)\b/.test(lower)) {
        return true;
    }

    if (/\b(quale|quali|quanto|quanta|quanti|quante|chi|dove|quando|perch[eé]|perche|cosa|come)\b/.test(lower)) {
        return true;
    }

    if (/\b(come|cosa|dove|quando|perch[eé]|perche)\s+(è|e'|e|sono|sta|stanno|stai|state|far[eò]|faccio|fai|fa|facciamo|fate|fanno|sar[aà]|sara|saro|sera|era|erano|posso|puoi|puo|può|devo|devi|deve)\b/i.test(lower)) {
        return true;
    }

    if (/\b(puoi|può|puo|potresti|potrebbe|sai|conosci|mi\s+dici|mi\s+spieghi|mi\s+consigli|sai\s+dirmi|c'è|ci\s+sono)\b/i.test(lower)) {
        return true;
    }
    if (/^[eèé]\s+possibile\b/i.test(lower)) return true;
    if (/^puoi\b/i.test(lower)) return true;

    if (/\bche\s+cosa\s+(posso|puoi|possiamo|devo|faccio|significa|sono)\b/i.test(lower)) return true;
    if (/\bcosa\s+(posso|puoi|possiamo|faccio|devo|significa|sono|fai|fa)\b/i.test(lower)) return true;
    if (/\b(quanto|quanti|quante|quanta)\s+(costa|costano|è|e|sono|ne|tempo|dura)\b/i.test(lower)) return true;

    if (/\b(vero|giusto)\s*$/i.test(lower)) return true;

    return false;
}

/**
 * Aggiunge "?" alla trascrizione vocale se manca punteggiatura e la frase sembra una domanda.
 * @param {string} text
 * @returns {string}
 */
export function applyItalianVoiceQuestionPunctuation(text) {
    if (text == null || typeof text !== 'string') return text;
    var t = text.trim();
    if (!t) return text;
    if (/[?!]$/.test(t)) return t;
    if (/[.!]$/.test(t)) return t;
    if (isItalianLikelyQuestion(t)) return t + '?';
    return t;
}

/**
 * Correzioni conservative Web Speech IT → italiano GFV (word-boundary).
 * Ordine: più specifici prima. Non tocca orari «dalle X alle Y».
 */
export const ITALIAN_STT_LEXICON_REPLACEMENTS = [
    // Artefatti comuni Chrome STT (allah ≈ alla)
    { pattern: /\ballah\b/gi, replacement: 'alla' },
    { pattern: /\ballà\b/gi, replacement: 'alla' },
    { pattern: /\ba\s+lah\b/gi, replacement: 'alla' },
    // Moduli / navigazione GFV
    { pattern: /\bmagazino\b/gi, replacement: 'magazzino' },
    { pattern: /\bmagasino\b/gi, replacement: 'magazzino' },
    { pattern: /\btereni\b/gi, replacement: 'terreni' },
    { pattern: /\bterrano\b/gi, replacement: 'terreno' },
    { pattern: /\bcapo\s+squadra\b/gi, replacement: 'caposquadra' },
    { pattern: /\bmanod\s*opera\b/gi, replacement: 'manodopera' },
    { pattern: /\bvignetto\b/gi, replacement: 'vigneto' },
    { pattern: /\bfruteto\b/gi, replacement: 'frutteto' },
    { pattern: /\btratori\b/gi, replacement: 'trattori' },
    { pattern: /\btratore\b/gi, replacement: 'trattore' },
    // Tipi lavoro — mishear frequenti Web Speech (crea lavoro vocale)
    { pattern: /\bstatura\s+di\s+produzione\b/gi, replacement: 'potatura di produzione' },
    { pattern: /\bstatura\s+di\s+produz\w*\b/gi, replacement: 'potatura di produzione' },
    { pattern: /\bstatura\b(?=\s+(?:di\s+)?(?:manuale|meccanic|verde))/gi, replacement: 'potatura' },
    { pattern: /\bpotature\b/gi, replacement: 'potatura' },
    { pattern: /\berpicature\b/gi, replacement: 'erpicatura' },
    { pattern: /\btrinciature\b/gi, replacement: 'trinciatura' },
    { pattern: /\bmonte\s+olivo\b/gi, replacement: 'Monte Olivo' },
    // Navigazione tipica
    { pattern: /\bportami\s+allah\b/gi, replacement: 'portami alla' },
    { pattern: /\bapri\s+allah\b/gi, replacement: 'apri la' },
    { pattern: /\bvai\s+allah\b/gi, replacement: 'vai alla' }
];

/** Token spurî tipici STT — usati per penalizzare alternative. */
const ITALIAN_STT_SPURIOUS_TOKENS = /\b(allah|allà|statura)\b/i;

/** Termini GFV / navigazione — usati per preferire alternative. */
const ITALIAN_STT_GFV_LEXICON_HITS = /\b(portami|apri|aprire|vai|pagina|modulo|magazzino|terreni|terreno|lavori|lavoro|manodopera|caposquadra|operaio|trattore|trattori|attrezzo|vigneto|frutteto|guasti|preventivo|dashboard|potatura|erpicatura|trinciatura|produzione|squadra|alla|delle|del|della)\b/gi;

/**
 * Normalizza trascrizione Web Speech italiana (artefatti + lessico GFV).
 * @param {string} text
 * @returns {string}
 */
export function normalizeItalianSttTranscript(text) {
    if (text == null || typeof text !== 'string') return text == null ? '' : String(text);
    var s = text.replace(/\s+/g, ' ').trim();
    if (!s) return s;

    for (var i = 0; i < ITALIAN_STT_LEXICON_REPLACEMENTS.length; i++) {
        var rule = ITALIAN_STT_LEXICON_REPLACEMENTS[i];
        s = s.replace(rule.pattern, rule.replacement);
    }

    // Lettere H/h isolate (artefatto STT) — non toccare parole come «ho»
    s = s.replace(/(^|\s)[Hh](\s|$)/g, ' ');
    s = s.replace(/\balla\s+alla\b/gi, 'alla');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
}

/**
 * Web Speech a volte ripete la stessa frase (o «crea lavoro…» due volte con coda più ricca).
 * Tiene la copia più completa.
 * @param {string} text
 * @returns {string}
 */
export function collapseDuplicateVoiceTranscript(text) {
    var s = String(text || '').replace(/\s+/g, ' ').trim();
    if (!s) return s;

    var half = Math.floor(s.length / 2);
    if (half > 8) {
        var a = s.slice(0, half).trim();
        var b = s.slice(half).trim().replace(/\.$/, '');
        if (a && b && a.toLowerCase() === b.toLowerCase()) return a;
    }

    // «crea un lavoro … crea un lavoro … potatura» → tieni la seconda (di solito più completa)
    var creaRe = /\bcrea(?:\s+un)?\s+lavoro\b/gi;
    var idxs = [];
    var m;
    while ((m = creaRe.exec(s)) !== null) idxs.push(m.index);
    if (idxs.length >= 2) {
        var first = s.slice(idxs[0], idxs[1]).trim();
        var second = s.slice(idxs[1]).trim();
        if (second.length >= 20 && second.length >= first.length * 0.75) return second;
        if (first.length >= second.length) return first;
        return second;
    }

    // «nuovo lavoro … nuovo lavoro …»
    var nuovoRe = /\bnuovo\s+lavoro\b/gi;
    idxs = [];
    while ((m = nuovoRe.exec(s)) !== null) idxs.push(m.index);
    if (idxs.length >= 2) {
        var nFirst = s.slice(idxs[0], idxs[1]).trim();
        var nSecond = s.slice(idxs[1]).trim();
        if (nSecond.length >= 20 && nSecond.length >= nFirst.length * 0.75) return nSecond;
        return nFirst.length >= nSecond.length ? nFirst : nSecond;
    }

    // «dalle 7:00 alle dalle 7:00 alle 18:00» (eco STT sulla fascia)
    s = s.replace(/\bdalle\s+(\d{1,2}(?::\d{2})?)\s+alle\s+dalle\s+/gi, 'dalle ');

    return s;
}

/**
 * Punteggio lessicale GFV per scegliere tra alternative Web Speech (oltre al bonus segna-ore).
 * @param {string} t
 * @returns {number}
 */
export function scoreItalianSttLexicon(t) {
    var s = String(t || '').trim();
    if (!s) return 0;
    var score = 0;
    if (ITALIAN_STT_SPURIOUS_TOKENS.test(s)) score -= 40;
    var hits = s.match(ITALIAN_STT_GFV_LEXICON_HITS);
    if (hits) score += Math.min(hits.length * 8, 40);
    // Preferisci forma già normalizzata (allah → alla) rispetto a spurio grezzo
    var norm = normalizeItalianSttTranscript(s);
    if (norm !== s && !ITALIAN_STT_SPURIOUS_TOKENS.test(norm)) score += 5;
    return score;
}

var TONY_CHAT_COMMAND_TOKEN =
    'OPEN_MODAL|INJECT_FORM_DATA|SET_FIELD|APRI_PAGINA|SAVE_ACTIVITY|FILTER_TABLE|QUICK_SAVE|CLICK_BUTTON|SUBMIT_FORM|SUM_COLUMN|SAVE_FAULT';

/**
 * True se la stringa sembra un envelope di comando (anche troncato), non una frase.
 * @param {string} s
 * @returns {boolean}
 */
function looksLikeTonyCommandPayload(s) {
    if (!s) return false;
    if (/\{\s*["']?(?:text|replyText|command|commands|action|type|formData)\b/i.test(s)) return true;
    if (new RegExp('\\b(?:' + TONY_CHAT_COMMAND_TOKEN + ')\\b').test(s)) return true;
    return false;
}

/**
 * Valore di un campo stringa JSON, anche se l'oggetto è troncato dopo la chiusura della stringa.
 * @param {string} raw
 * @param {string} fieldName
 * @returns {string}
 */
function extractQuotedJsonField(raw, fieldName) {
    var re = new RegExp('["\']' + fieldName + '["\']\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)', 'i');
    var m = String(raw || '').match(re);
    if (!m) return '';
    return m[1]
        .replace(/\\n/g, ' ')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\')
        .trim();
}

/**
 * Toglie dalla frase visibile la coda comando (token o JSON troncato).
 * @param {string} t
 * @returns {string}
 */
/**
 * True se dopo «command:» resta residuo JSON (vuoto, {, "type", …), non prosa utile.
 * @param {string} afterColon
 * @returns {boolean}
 */
function tonyLooksLikeLeakedCommandResidue(afterColon) {
    var a = String(afterColon || '').trim();
    if (!a) return true;
    if (/^\{/.test(a)) return true;
    if (/^["']?\s*(?:type|action|params|target|formId|id|formData)\b/i.test(a)) return true;
    if (/^null\b/i.test(a)) return true;
    return false;
}

function stripBareTonyCommandTail(t) {
    if (!t) return '';
    var out = String(t);
    out = out.replace(new RegExp('\\s*\\b(?:' + TONY_CHAT_COMMAND_TOKEN + ')\\b[\\s\\S]*$', 'i'), '');
    out = out.replace(/\{\s*["']?(?:text|replyText|command|commands|action|type|formData|params)["']?[\s\S]*$/i, '');
    // Coda stream / JSON spezzato: solo se dopo «command:» è residuo JSON, non prosa legittima.
    out = out.replace(/["']\s*,\s*["']?command["']?\s*:([\s\S]*)$/i, function (_m, after) {
        return tonyLooksLikeLeakedCommandResidue(after) ? '' : _m;
    });
    out = out.replace(/\s*,\s*["']?command["']?\s*:([\s\S]*)$/i, function (_m, after) {
        return tonyLooksLikeLeakedCommandResidue(after) ? '' : _m;
    });
    out = out.replace(/\b(?:attivita-form|lavoro-form|preventivo-form|prodotto-form|movimento-form|form-trattamento|field-workspace-ore-form|quick-hours-form|attivita-modal|lavoro-modal|preventivo-modal|prodotto-modal|movimento-modal|terreno-modal)\b/gi, '');
    return out.trim();
}

/**
 * Frase da mostrare in chat. I comandi restano fuori, anche se il JSON è troncato.
 * Il campo `text` lo estrae `tonyExtractTextValueLooseClient` (#298): extractQuotedJsonField resta per `replyText`.
 * @param {string} s
 * @returns {string}
 */
export function sanitizeTonyVisibleChatText(s) {
    if (s == null || typeof s !== 'string') return '';
    var t = s.trim();
    if (looksLikeTonyCommandPayload(t)) {
        var speech = tonyExtractTextValueLooseClient(t) || '';
        if (!speech) speech = extractQuotedJsonField(t, 'text') || extractQuotedJsonField(t, 'replyText');
        if (speech) t = speech;
    }
    t = stripBareTonyCommandTail(t);
    return t.trim();
}

/**
 * Se il testo è un JSON di comando completo (o quasi), ricava il comando eseguibile.
 * Un id/formId troncato (senza virgoletta di chiusura) non diventa un comando.
 * @param {string} raw
 * @returns {object|null}
 */
function recoverTonyCommandFromLeakedText(raw) {
    var s = String(raw || '');
    var parsed = null;
    var start = s.indexOf('{');
    if (start >= 0) {
        var jsonStr = s.slice(start);
        var quotes = 0;
        var esc = false;
        for (var i = 0; i < jsonStr.length; i++) {
            var ch = jsonStr[i];
            if (esc) { esc = false; continue; }
            if (ch === '\\') { esc = true; continue; }
            if (ch === '"') quotes++;
        }
        if (quotes % 2 === 0) {
            var open = (jsonStr.match(/\{/g) || []).length;
            var close = (jsonStr.match(/\}/g) || []).length;
            if (open > close && open - close <= 8) jsonStr += '}'.repeat(open - close);
            try {
                var obj = JSON.parse(jsonStr);
                if (obj && typeof obj === 'object') parsed = obj;
            } catch (_) { /* payload troncato */ }
        }
    }
    if (parsed) {
        if (parsed.command && typeof parsed.command === 'object') return normalizeTonyCommand(parsed.command);
        if (parsed.type) return normalizeTonyCommand(parsed);
        if (parsed.action) {
            var action = String(parsed.action);
            var fd = parsed.formData && typeof parsed.formData === 'object' ? parsed.formData : null;
            var formId = parsed.formId || null;
            if (!formId && fd) {
                var keys = Object.keys(fd);
                if (keys.some(function (k) { return k.indexOf('lavoro-') === 0; })) formId = 'lavoro-form';
                else if (keys.some(function (k) { return k.indexOf('attivita-') === 0; })) formId = 'attivita-form';
            }
            return normalizeTonyCommand({
                action: action,
                type: action,
                id: parsed.modalId || parsed.id,
                modalId: parsed.modalId,
                formId: formId,
                formData: fd,
                target: parsed.target || (parsed.params && parsed.params.target),
                params: parsed.params,
                fields: parsed.formData
            });
        }
    }
    var typeM = s.match(/["']type["']\s*:\s*["']([A-Za-z0-9_]+)["']/);
    var actionM = s.match(/["']action["']\s*:\s*["']([A-Za-z0-9_]+)["']/);
    var idM = s.match(/["'](?:id|modalId)["']\s*:\s*["']([^"']+)["']/);
    var formM = s.match(/["']formId["']\s*:\s*["']([^"']+)["']/);
    var targetM = s.match(/["']target["']\s*:\s*["']([^"']+)["']/);
    if (typeM) {
        var type = String(typeM[1]).toUpperCase();
        if (type === 'OPEN_MODAL' && !idM) return null;
        if (type === 'INJECT_FORM_DATA' && !formM) return null;
        if (type === 'APRI_PAGINA' && !targetM) return null;
        return normalizeTonyCommand({
            type: type,
            id: idM ? idM[1] : undefined,
            formId: formM ? formM[1] : undefined,
            target: targetM ? targetM[1] : undefined
        });
    }
    if (actionM && String(actionM[1]).toLowerCase() === 'open_modal' && idM) {
        return normalizeTonyCommand({ type: 'OPEN_MODAL', id: idM[1] });
    }
    if (actionM && /^(fill_form|inject|inject_form_data)$/i.test(actionM[1]) && formM) {
        return normalizeTonyCommand({ type: 'INJECT_FORM_DATA', formId: formM[1] });
    }
    return null;
}

/**
 * Rimuove residui JSON dal testo (graffe, virgolette, virgole finali) per display e TTS.
 */
export function cleanTextFromJsonResidue(s) {
    if (s == null || typeof s !== 'string') return '';
    var t = s.trim();
    // Coda "commands": [...] chiusa: si toglie prima del taglio token, così l'array non resta aperto.
    t = stripLeakedTonyCommandsArrayTail(t);
    t = sanitizeTonyVisibleChatText(t);
    t = stripLeakedTonyCommandJsonFromText(t);
    t = stripLeakedTonyCommandsArrayTail(t);
    t = t.replace(/\s*[}\]]+\s*$/g, '').trim();
    t = t.replace(/^\s*[{\[]+\s*/g, '').trim();
    t = t.replace(/\s*["']\s*}\s*$/g, '');
    t = t.replace(/\s*}\s*["']?\s*$/g, '').trim();
    t = t.replace(/^\s*["']?\s*{\s*/g, '').trim();
    t = t.replace(/\s*,\s*}\s*$/g, '');
    t = t.replace(/\s*[""]+\s*$/g, '').trim();
    t = t.replace(/^\s*[""]+\s*/g, '').trim();
    // Regex aggressiva: rimuove graffe, virgolette, virgole e spazi finali (residui JSON)
    t = t.replace(/[}\]"\s,]+$/, '').trim();
    // Etichetta mittente duplicata (modello a volte scrive "Tony: ..." nel testo)
    while (/^\s*Tony\s*:\s*/i.test(t)) {
        t = t.replace(/^\s*Tony\s*:\s*/i, '').trim();
    }
    return normalizeTonyTextWhitespace(t);
}

var TONY_MAX_TOKENS_NOTICE_CLIENT =
    'La risposta si è interrotta: chiedimi di continuare.';

function tonyStripJsonFencesClient(s) {
    return String(s || '')
        .replace(/```(?:json)?\s*([\s\S]*?)```/gi, '$1')
        .trim();
}

function tonyUnescapeJsonStringClient(s) {
    return String(s || '')
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
}

function tonySplitMaxTokensNoticeClient(raw) {
    var full = String(raw || '');
    var notice = TONY_MAX_TOKENS_NOTICE_CLIENT;
    var idx = full.indexOf(notice);
    if (idx < 0) return { body: full.trim(), noticeSuffix: '' };
    return {
        body: full.slice(0, idx).trim(),
        noticeSuffix: '\n\n' + notice
    };
}

function tonyLooksLikeJsonEnvelopeClient(s) {
    var t = String(s || '').trim();
    if (!t) return false;
    if (/^\s*\{\s*"text"\s*:/i.test(t)) return true;
    if (/^\s*text"\s*:\s*"/i.test(t)) return true;
    if (/^\s*"text"\s*:\s*"/i.test(t)) return true;
    return false;
}

function tonyExtractBalancedObjectClient(str, startIdx) {
    if (!str || startIdx < 0 || str[startIdx] !== '{') return null;
    var depth = 0;
    var inString = false;
    var esc = false;
    for (var i = startIdx; i < str.length; i++) {
        var ch = str[i];
        if (inString) {
            if (esc) { esc = false; continue; }
            if (ch === '\\') { esc = true; continue; }
            if (ch === '"') inString = false;
            continue;
        }
        if (ch === '"') { inString = true; continue; }
        if (ch === '{') depth++;
        else if (ch === '}') {
            depth--;
            if (depth === 0) return str.slice(startIdx, i + 1);
        }
    }
    return null;
}

function tonyExtractTextValueLooseClient(s) {
    var m = String(s || '').match(/"text"\s*:\s*"/);
    if (!m || m.index == null) return null;
    var start = m.index + m[0].length;
    var after = s.slice(start);
    // Preferisci la PRIMA chiusura prima di "command"|"action"|"params".
    // Non usare l'ULTIMA "…}" (le chiavi nested del command riscriverebbero lastGood
    // e lascerebbero in chat/TTS residui tipo ,"command":).
    var firstCommandSep = -1;
    var lastBraceClose = -1;
    for (var i = 0; i < after.length; i++) {
        var ch = after[i];
        if (ch === '\\') { i++; continue; }
        if (ch !== '"') continue;
        var rest = after.slice(i + 1);
        if (/^\s*,\s*"(?:command|action|params)"/.test(rest)) {
            if (firstCommandSep < 0) firstCommandSep = i;
        } else if (/^\s*\}/.test(rest)) {
            lastBraceClose = i;
        }
    }
    var lastGood = firstCommandSep >= 0 ? firstCommandSep : lastBraceClose;
    if (lastGood >= 0) return tonyUnescapeJsonStringClient(after.slice(0, lastGood));
    var t = after.replace(/\s*[}\]]+\s*$/g, '').trim();
    t = t.replace(/\s*,\s*"(?:command|action|params)"[\s\S]*$/i, '').trim();
    t = t.replace(/\s*,\s*["']?command["']?\s*:([\s\S]*)$/i, function (_m, afterCmd) {
        return tonyLooksLikeLeakedCommandResidue(afterCmd) ? '' : _m;
    }).trim();
    return tonyUnescapeJsonStringClient(t) || null;
}

function tonyExtractCommandLooseClient(s) {
    var src = String(s || '');
    var m = src.match(/"command"\s*:\s*/);
    if (!m || m.index == null) return null;
    var i = m.index + m[0].length;
    while (i < src.length && /\s/.test(src[i])) i++;
    if (src.slice(i, i + 4) === 'null') return null;
    if (src[i] !== '{') return null;
    var objStr = tonyExtractBalancedObjectClient(src, i);
    if (!objStr) return null;
    try {
        var cmd = JSON.parse(objStr);
        if (cmd && typeof cmd === 'object' && !Array.isArray(cmd)) {
            if (cmd.type && String(cmd.type).trim()) return cmd;
            if (cmd.action && String(cmd.action).trim()) return cmd;
        }
    } catch (_) { /* mai comando parziale */ }
    return null;
}

function tonyStripJsonResidueFallbackClient(s) {
    var t = String(s || '').trim();
    t = t.replace(/^\s*\{\s*"text"\s*:\s*"/i, '');
    t = t.replace(/^\s*"text"\s*:\s*"/i, '');
    t = t.replace(/^\s*text"\s*:\s*"/i, '');
    t = t.replace(/"\s*,\s*"(?:command|action|params)"\s*:[\s\S]*$/i, '');
    t = t.replace(/"\s*\}\s*$/g, '');
    t = t.replace(/^\s*\{\s*/g, '').replace(/\s*\}\s*$/g, '');
    return tonyUnescapeJsonStringClient(t).trim();
}

/**
 * Estrazione tollerante (virgolette interne non escapate): mai JSON grezzo in chat.
 * @param {string} raw
 * @returns {{ text: string, command: object|null }}
 */
export function extractTonyTextLoose(raw) {
    var split = tonySplitMaxTokensNoticeClient(raw);
    var s = tonyStripJsonFencesClient(split.body);
    if (!s) {
        return { text: (split.noticeSuffix || '').trim() || '', command: null };
    }

    function tryStrict(candidate) {
        try {
            var p = JSON.parse(candidate);
            if (p && typeof p === 'object' && typeof p.text === 'string') {
                var cmd = null;
                if (p.command && typeof p.command === 'object' && !Array.isArray(p.command)) {
                    if (p.command.type || p.command.action) cmd = p.command;
                }
                var text = (String(p.text).trim() + split.noticeSuffix).trim();
                return { text: text || String(p.text), command: cmd };
            }
        } catch (_) {}
        return null;
    }

    var strict = tryStrict(s);
    if (strict) return strict;
    var jsonStart = s.search(/\{\s*"text"\s*:/);
    if (jsonStart >= 0) {
        strict = tryStrict(s.slice(jsonStart));
        if (strict) return strict;
    }

    var textVal = tonyExtractTextValueLooseClient(s);
    var command = tonyExtractCommandLooseClient(s);
    if (textVal != null && String(textVal).trim()) {
        return {
            text: (String(textVal).trim() + split.noticeSuffix).trim(),
            command: command
        };
    }

    var cleaned = tonyStripJsonResidueFallbackClient(s);
    if (!cleaned || tonyLooksLikeJsonEnvelopeClient(cleaned) || /^\s*\{/.test(cleaned)) {
        cleaned = '';
    }
    var outText = (cleaned + split.noticeSuffix).trim();
    return { text: outText || 'Ok.', command: null };
}

/**
 * Estrae text e command da una stringa che contiene JSON (fallback se Cloud Function non parsa).
 */
export function extractTonyResponseFromString(str) {
    if (!str || typeof str !== 'string') return null;
    var s = str.trim();
    var jsonStart = s.search(/\{\s*["']?text["']?\s*:/);
    if (jsonStart < 0) jsonStart = s.indexOf('{');
    if (jsonStart < 0) return null;
    var jsonStr = s.slice(jsonStart).replace(/\b(text|command)\s*:/g, '"$1":');
    for (var tries = 0; tries < 25 && jsonStr.length > 15; tries++) {
        try {
            var parsed = JSON.parse(jsonStr);
            if (parsed && typeof parsed === 'object' && (parsed.text != null || parsed.command != null)) {
                var text = (parsed.text != null ? String(parsed.text).replace(/\s+[}\]]\s*$/g, '').trim() : '') || '';
                var cmd = parsed.command && typeof parsed.command === 'object' ? parsed.command : null;
                return { text: text || 'Ok.', command: cmd };
            }
        } catch (_) {}
        jsonStr = jsonStr.slice(0, -1).trim();
    }
    // Loose solo se c'è la chiave text (non su payload action/replyText)
    if (/"text"\s*:/i.test(s) || tonyLooksLikeJsonEnvelopeClient(s)) {
        var loose = extractTonyTextLoose(s);
        if (loose && loose.text && !tonyLooksLikeJsonEnvelopeClient(loose.text)) {
            return { text: loose.text, command: loose.command || null };
        }
    }
    return null;
}

const TONY_ACTION_TO_TYPE = {
    open_modal: 'OPEN_MODAL',
    apri_pagina: 'APRI_PAGINA',
    apri_modulo: 'APRI_PAGINA',
    fill_form: 'INJECT_FORM_DATA',
    inject_form_data: 'INJECT_FORM_DATA',
    inject: 'INJECT_FORM_DATA',
    ask: 'INJECT_FORM_DATA',
    save: 'SAVE_ACTIVITY',
    save_activity: 'SAVE_ACTIVITY',
    submit: 'QUICK_SAVE',
    quick_save: 'QUICK_SAVE',
    filter_table: 'FILTER_TABLE',
    set_field: 'SET_FIELD',
    click_button: 'CLICK_BUTTON'
};

/** @param {string} [target] */
function isTonyQuickHoursCommandTarget(target) {
    if (target == null || target === '') return false;
    var s = String(target).trim().toLowerCase();
    return s === 'quick-hours-form' ||
        s === 'field-workspace-ore-form' ||
        s === 'ora-form' ||
        s.indexOf('quick-hours') >= 0;
}

/** Alias DOM/CF → chiavi canoniche ora-* per workspace campo. */
function mapTonyQuickHoursFormDataKeys(formData) {
    if (!formData || typeof formData !== 'object' || Array.isArray(formData)) return formData;
    var out = Object.assign({}, formData);
    if (out['ora-start'] != null && out['ora-inizio'] == null) out['ora-inizio'] = out['ora-start'];
    if (out['ora-end'] != null && out['ora-fine'] == null) out['ora-fine'] = out['ora-end'];
    if (out['ora-break'] != null && out['ora-pause'] == null) out['ora-pause'] = out['ora-break'];
    if (out['attivita-orario-inizio'] && !out['ora-inizio']) out['ora-inizio'] = out['attivita-orario-inizio'];
    if (out['attivita-orario-fine'] && !out['ora-fine']) out['ora-fine'] = out['attivita-orario-fine'];
    if (out['attivita-pause'] != null && out['ora-pause'] == null) out['ora-pause'] = out['attivita-pause'];
    if (out['attivita-data'] && !out['ora-data']) out['ora-data'] = out['attivita-data'];
    return out;
}

/**
 * Normalizza comando CF/modello ({ action, params } | { type } | Treasure Map) → { type, ... }.
 * @param {object|null|undefined} cmd
 * @returns {object|null}
 */
export function normalizeTonyCommand(cmd) {
    if (!cmd || typeof cmd !== 'object') return null;
    var c = Object.assign({}, cmd);
    if (!c.type && c.action) {
        var a = String(c.action).trim();
        var low = a.toLowerCase();
        c.type = TONY_ACTION_TO_TYPE[low] || a.toUpperCase().replace(/\s+/g, '_');
        if (c.params && typeof c.params === 'object' && !Array.isArray(c.params)) {
            Object.assign(c, c.params);
        }
    }
    if (c.type) c.type = String(c.type).toUpperCase();
    if (c.type === 'INJECT') {
        var injTarget = c.target || c.formId || c.id || c.modalId;
        var injPayload = c.parameters || c.params || c.formData || c.fields || c.fieldValues;
        c.type = 'INJECT_FORM_DATA';
        if (isTonyQuickHoursCommandTarget(injTarget)) {
            c.formId = 'field-workspace-ore-form';
        } else if (injTarget) {
            c.formId = String(injTarget).trim();
        }
        if (injPayload && typeof injPayload === 'object' && !Array.isArray(injPayload)) {
            c.formData = mapTonyQuickHoursFormDataKeys(injPayload);
        }
    }
    if (c.type === 'SUBMIT') {
        var subTarget = c.target || c.formId || c.id;
        if (isTonyQuickHoursCommandTarget(subTarget) || !subTarget) {
            c.type = 'QUICK_SAVE';
            c.formId = 'field-workspace-ore-form';
        } else {
            c.type = 'SUBMIT_FORM';
            c.formId = String(subTarget).trim();
        }
    }
    if (c.type === 'INJECT_FORM_DATA') {
        if (!c.formId && c.form_id) c.formId = c.form_id;
        if (!c.formId && isTonyQuickHoursCommandTarget(c.target)) c.formId = 'field-workspace-ore-form';
        var fd = c.formData || c.fields || c.fieldValues || c.parameters || c.params;
        if (fd && typeof fd === 'object' && !Array.isArray(fd)) {
            c.formData = mapTonyQuickHoursFormDataKeys(fd);
        }
    }
    if (c.type === 'QUICK_SAVE' || c.type === 'SUBMIT_FORM') {
        if (!c.formId && isTonyQuickHoursCommandTarget(c.target)) c.formId = 'field-workspace-ore-form';
    }
    if (c.type === 'OPEN_MODAL' && !c.id) {
        c.id = c.modalId || c.target || c.id;
    }
    if (c.type === 'APRI_PAGINA' && !c.target) {
        c.target = (c.params && c.params.target) || c.modulo || c.target;
    }
    if (!c.type || !String(c.type).trim()) return null;
    return c;
}

/** Rimuove blocchi ```json ... ``` dal testo mostrato in chat / TTS. */
export function stripTonyMarkdownJsonBlocks(text) {
    if (text == null || typeof text !== 'string') return '';
    return String(text)
        .replace(/```(?:json)?\s*[\s\S]*?```/gi, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
}

var TONY_HARVEST_JOB_RE = /\b(mietut\w*|mietit\w*|mietere|trebbiat\w*|trebbi\w*)\b/i;
var TONY_PLACE_TOKEN_RE = /\b(oliveto|uliveto|ulivi|vigna|vigneto|grano|orzo|mais|frumento)\b/gi;
var TONY_CAMPO_DEL_RE = /\bcampo\s+del\s+([a-zàèéìòù]+)/gi;
var TONY_HOURS_RE = /(?:\d+(?:[.,]\d+)?|un|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)\s+ore\b/i;
var TONY_REPLY_PLACE_RE = /(?:\b(?:sull|nell|sul|nel|sulla|nella|allo|alla|al|del|della|di|in)\b['’]?\s*)?((?:oliveto|uliveto|vigna|vigneto)\b(?:\s+del\s+[a-zàèéìòù']+)?|campo\s+del\s+[a-zàèéìòù']+)/gi;
var TONY_REPLY_HOURS_RE = /\s*,?\s*(?:\bper\s+)?(?:\d+(?:[.,]\d+)?|un|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)\s+ore\b/gi;

function tonyNormSlot(s) {
    return String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/['’]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function tonyHistoryTurnText(entry) {
    if (!entry) return '';
    if (typeof entry.text === 'string') return entry.text;
    if (entry.parts && entry.parts[0] && entry.parts[0].text) return String(entry.parts[0].text);
    return '';
}

function tonyUserMentionsHours(msg) {
    var s = String(msg || '');
    if (TONY_HOURS_RE.test(s)) return true;
    return /\banzi\s+(?:un|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|\d+)/i.test(s);
}

function tonyExtractPlaceTokens(msg) {
    var out = [];
    var s = String(msg || '');
    var m;
    var cropRe = new RegExp(TONY_PLACE_TOKEN_RE.source, 'gi');
    while ((m = cropRe.exec(s))) out.push(tonyNormSlot(m[1]));
    var campoRe = new RegExp(TONY_CAMPO_DEL_RE.source, 'gi');
    while ((m = campoRe.exec(s))) out.push(tonyNormSlot(m[1]));
    return out;
}

function tonyPlacePhraseAllowed(phrase, allowed) {
    var n = tonyNormSlot(phrase);
    if (!n || !allowed || allowed.size === 0) return false;
    var tokens = Array.from(allowed);
    for (var i = 0; i < tokens.length; i++) {
        if (n.indexOf(tokens[i]) >= 0) return true;
    }
    return false;
}

/**
 * Stato del lavoro aperto: dopo «mietuto» campo e ore del turno prima non sono più validi
 * finché l'utente non li ridice per questo lavoro.
 * @param {Array<{role?: string, text?: string, parts?: Array<{text?: string}>}>} history
 * @param {string} [currentUserText]
 */
export function analyzeTonyJobSlots(history, currentUserText) {
    var users = [];
    var list = Array.isArray(history) ? history : [];
    for (var i = 0; i < list.length; i++) {
        var entry = list[i];
        var role = entry && entry.role ? String(entry.role) : '';
        if (role !== 'user') continue;
        var said = tonyHistoryTurnText(entry).trim();
        if (said) users.push(said);
    }
    var cur = String(currentUserText || '').trim();
    if (cur && (users.length === 0 || users[users.length - 1] !== cur)) users.push(cur);

    var job = null;
    var allowed = new Set();
    var hours = false;
    for (var u = 0; u < users.length; u++) {
        var msg = users[u];
        if (TONY_HARVEST_JOB_RE.test(msg) && job !== 'harvest') {
            job = 'harvest';
            allowed = new Set();
            hours = false;
        }
        var tokens = tonyExtractPlaceTokens(msg);
        for (var t = 0; t < tokens.length; t++) allowed.add(tokens[t]);
        if (tonyUserMentionsHours(msg)) hours = true;
    }
    return { job: job, allowed: allowed, hours: hours };
}

function tonyTidySlotText(s) {
    return String(s || '')
        .replace(/\s{2,}/g, ' ')
        .replace(/\s+([,.!?])/g, '$1')
        .replace(/([.!?])\s*[.!?]+/g, '$1')
        .replace(/\s+(['’])/g, '$1')
        .trim();
}

function tonyScrubNamedPlaceFields(bag, allowed) {
    if (!bag || typeof bag !== 'object') return bag;
    var fd = Object.assign({}, bag);
    ['attivita-terreno', 'lavoro-terreno'].forEach(function (key) {
        if (fd[key] == null) return;
        var value = String(fd[key]);
        if (!/oliveto|uliveto|vigna|vigneto|grano|orzo|mais|frumento|campo\s+del/i.test(value)) return;
        if (!tonyPlacePhraseAllowed(value, allowed)) delete fd[key];
    });
    return fd;
}

/**
 * Toglie dal testo e dal comando campo e ore di un lavoro precedente.
 * Vale solo nel filo della mietitura: i turni prima (oliveto, correzione ore) restano intatti.
 * @param {string} replyText
 * @param {object|null} command
 * @param {Array} history
 * @param {string} [currentUserText]
 * @returns {{ text: string, command: object|null }}
 */
export function dropStaleJobCarryover(replyText, command, history, currentUserText) {
    var slots = analyzeTonyJobSlots(history, currentUserText);
    var cmd = command && typeof command === 'object' ? Object.assign({}, command) : null;
    if (slots.job !== 'harvest') {
        return { text: String(replyText || '').trim(), command: cmd };
    }
    var text = String(replyText || '');
    text = text.replace(new RegExp(TONY_REPLY_PLACE_RE.source, 'gi'), function (full, phrase) {
        return tonyPlacePhraseAllowed(phrase, slots.allowed) ? full : '';
    });
    if (!slots.hours) {
        TONY_REPLY_HOURS_RE.lastIndex = 0;
        text = text.replace(TONY_REPLY_HOURS_RE, '');
    }
    text = tonyTidySlotText(text);
    if (slots.allowed.size === 0 && text && !/appezzament|quale\s+campo|quale\s+terren/i.test(text)) {
        text = text.replace(/[.!?]*\s*$/, '');
        text = tonyTidySlotText(text + '. Su quale appezzamento?');
    }
    if (!text) text = 'Ok, segno la mietitura. Su quale appezzamento?';

    if (cmd) {
        if (!slots.hours) {
            ['formData', 'fields'].forEach(function (bagName) {
                if (!cmd[bagName]) return;
                var fd = Object.assign({}, cmd[bagName]);
                delete fd['attivita-ore'];
                delete fd['attivita-ore-macchina'];
                delete fd['attivita-orario-inizio'];
                delete fd['attivita-orario-fine'];
                cmd[bagName] = fd;
            });
        }
        if (cmd.formData) cmd.formData = tonyScrubNamedPlaceFields(cmd.formData, slots.allowed);
        if (cmd.fields) cmd.fields = tonyScrubNamedPlaceFields(cmd.fields, slots.allowed);
    }
    return { text: text, command: cmd };
}

/**
 * Testo utente + comando eseguibile: estrae JSON residuo nel testo, pulisce display.
 * @param {string} [text]
 * @param {object|null} [command]
 * @returns {{ text: string, command: object|null }}
 */
export function resolveTonyUserVisibleText(text, command) {
    var raw = String(text || '');
    var cmd = normalizeTonyCommand(command);
    if (!cmd) {
        var recovered = recoverTonyCommandFromLeakedText(raw);
        if (recovered) cmd = recovered;
    }
    // Unwrap ```json (keep content). stripTonyMarkdownJsonBlocks cancella il blocco intero.
    var t = tonyStripJsonFencesClient(raw);
    if (t.indexOf('```') >= 0) t = stripTonyMarkdownJsonBlocks(t);
    var hasTextKey =
        /\{[\s\S]*"text"\s*:/i.test(t) ||
        tonyLooksLikeJsonEnvelopeClient(t) ||
        /^\s*text"\s*:/i.test(t);
    var hasCmdShape = /\{[\s\S]*"(?:action|command|type)"\s*:/i.test(t);
    if (t && (hasTextKey || hasCmdShape)) {
        var ex = extractTonyResponseFromString(t);
        if (ex) {
            if (!cmd && ex.command) cmd = normalizeTonyCommand(ex.command);
            if (ex.text && String(ex.text).trim()) t = ex.text;
        } else if (hasTextKey) {
            var loose = extractTonyTextLoose(t);
            if (loose && loose.text && String(loose.text).trim()) {
                if (!cmd && loose.command) cmd = normalizeTonyCommand(loose.command);
                t = loose.text;
            }
        }
    }
    t = cleanTextFromJsonResidue(t);
    if (tonyLooksLikeJsonEnvelopeClient(t) || /^\s*text"\s*:/i.test(t) || /^\s*\{\s*"text"/i.test(t)) {
        var finalLoose = extractTonyTextLoose(text || '');
        if (finalLoose && finalLoose.text) t = finalLoose.text;
        t = tonyStripJsonResidueFallbackClient(t);
    }
    if (!t && cmd) t = 'Ok.';
    if (!t) t = 'Ok.';
    return { text: t, command: cmd };
}

/** Minuti opzionali: «18:30», «18,30», «18 30», «18.30» */
var SEGNA_ORA_MIN_SUFFIX = '(?:[:.,\\s](\\d{1,2}))?';

/** STT italiano: congiunzione/virgola tra inizio e fine («dalle 7 e alle 18», «dalle 7, alle 18»). */
var SEGNA_ORA_DALLE_ALLE_GLUE = '\\s*(?:[,;]|\\be\\b|\\bfino\\s+a)?\\s*';

/**
 * Normalizza testo STT italiano prima del parse orari Segna ore.
 * @param {string} blob
 * @returns {string}
 */
export function normalizeSegnaOraSttBlob(blob) {
    if (!blob || typeof blob !== 'string') return '';
    var s = blob.replace(/\s+/g, ' ').trim();
    s = s.replace(/\bsegnale\s+ore\b/gi, 'segna le ore');
    s = s.replace(/\bsegna\s+ore\b/gi, 'segna le ore');
    s = normalizeSegnaOraDalleAlleSttGlue(s);
    s = stripSegnaOraUntrustedClockDalleMarkers(s);
    return s;
}

/**
 * Ripulisce artefatti STT tra «dalle H» e «alle H» (vocale spesso inserisce «e» o virgola).
 * @param {string} blob
 * @returns {string}
 */
function normalizeSegnaOraDalleAlleSttGlue(blob) {
    if (!blob || typeof blob !== 'string') return '';
    var min = SEGNA_ORA_MIN_SUFFIX;
    return blob.replace(
        new RegExp('\\bdalle\\s+(\\d{1,2})' + min + SEGNA_ORA_DALLE_ALLE_GLUE + '(?:alle|al)\\s+(\\d{1,2})' + min, 'gi'),
        function (_full, h1, m1, h2, m2) {
            var out = 'dalle ' + h1;
            if (m1 != null && String(m1).trim() !== '') out += ':' + m1;
            out += ' alle ' + h2;
            if (m2 != null && String(m2).trim() !== '') out += ':' + m2;
            return out;
        }
    );
}

/**
 * Inizio estratto da «dalle H:MM» senza fine: non fidarsi se sembra orologio/STT (es. 17:53).
 * @param {number} h
 * @param {number} mi
 * @returns {boolean}
 */
export function isSegnaOraUntrustedPartialStart(h, mi) {
    return isSegnaOraUntrustedClockTime(h, mi);
}

/**
 * Orario che sembra l'orologio/STT (es. 17:53 adesso) — non usare come inizio/fine lavoro.
 * Ore tonde / mezz'ora (7:00, 18:30) sono orari di lavoro legittimi anche se coincidono
 * con l'ora corrente (CI/runner spesso parte alle :00 — non devono invalidare «dalle 7»).
 * @param {number} h
 * @param {number} mi
 * @param {{ explicitWorkRange?: boolean }} [opts]
 * @returns {boolean}
 */
export function isSegnaOraUntrustedClockTime(h, mi, opts) {
    opts = opts || {};
    if (!Number.isFinite(h) || !Number.isFinite(mi)) return true;
    // Orari tipici di lavoro: mai spurio per coincidenza con l'orologio di sistema.
    if (mi === 0 || mi === 30) return false;
    // Fascia dalle-alle esplicita: minuti liberi (es. «dalle 7:15 alle 18») sono legittimi,
    // anche se coincidono con l'orologio del runner.
    if (opts.explicitWorkRange) return false;
    var now = new Date();
    if (h === now.getHours() && Math.abs(mi - now.getMinutes()) <= 3) return true;
    // Minuti “strani” fuori fascia esplicita: tipico artefatto STT.
    return true;
}

/**
 * Rimuove «dalle/dalle 17:53» spurie (STT = orologio) lasciando «dalle 7» ecc.
 * @param {string} blob
 * @returns {string}
 */
function stripSegnaOraUntrustedClockDalleMarkers(blob) {
    if (!blob || typeof blob !== 'string') return '';
    var min = SEGNA_ORA_MIN_SUFFIX;
    if (new RegExp('\\bdalle\\s+\\d{1,2}' + min + SEGNA_ORA_DALLE_ALLE_GLUE + '(?:alle|al)\\s+\\d{1,2}', 'i').test(blob)) {
        return blob.replace(/\s+/g, ' ').trim();
    }
    var s = blob.replace(new RegExp('\\bdalle\\s+(\\d{1,2})' + min + '\\b', 'gi'), function (full, hStr, miStr) {
        var h = parseInt(hStr, 10);
        var mi = miStr != null && String(miStr).trim() !== '' ? parseInt(miStr, 10) : 0;
        if (isSegnaOraUntrustedClockTime(h, mi)) return '';
        return full;
    });
    return s.replace(/\s+/g, ' ').replace(/^\s*,\s*/g, '').trim();
}

function validateSegnaOraTrustedTimeRangeMatch(m, opts) {
    opts = opts || {};
    if (!m) return null;
    var h1 = parseInt(m[1], 10);
    var mi1 = m[2] ? parseInt(m[2], 10) : 0;
    var h2 = parseInt(m[3], 10);
    var mi2 = m[4] ? parseInt(m[4], 10) : 0;
    var trustOpts = opts.explicitWorkRange ? { explicitWorkRange: true } : null;
    if (isSegnaOraUntrustedClockTime(h1, mi1, trustOpts) || isSegnaOraUntrustedClockTime(h2, mi2, trustOpts)) return null;
    return m;
}

/**
 * STT inverse text normalization: «dalle 7 alle 19» può diventare «dalle 18:53»
 * (l'ITN legge «7 alle 19» come «le 19 meno 7 minuti»). Ricostruisce la fascia probabile:
 * start = 60 − minuti, end = ora + 1. Rifiuta orari che coincidono con l'orologio corrente
 * (bug storico: STT inserisce l'ora attuale) e minuti 0/30 (orario di lavoro plausibile).
 * @param {string} blob
 * @returns {{ startH: number, endH: number, pauseMin: number|null }|null}
 */
export function reconstructSegnaOraItnClockRange(blob) {
    if (!blob || typeof blob !== 'string') return null;
    var s = blob.replace(/\s+/g, ' ').trim();
    if (/\balle\s+\d{1,2}\b/i.test(s)) return null;
    var m = s.match(/\bdalle\s+(\d{1,2})[:.,](\d{2})\b/i);
    if (!m) return null;
    var h = parseInt(m[1], 10);
    var mi = parseInt(m[2], 10);
    if (!Number.isFinite(h) || !Number.isFinite(mi)) return null;
    if (mi === 0 || mi === 30) return null;
    var now = new Date();
    if (h === now.getHours() && Math.abs(mi - now.getMinutes()) <= 3) return null;
    var startH = 60 - mi;
    var endH = h + 1;
    if (startH < 1 || startH > 23 || endH > 23 || startH >= endH) return null;
    return { startH: startH, endH: endH, pauseMin: extractPauseMinutesFromSegnaOraBlob(s) };
}

/**
 * Rimuove «dalle 16:53» / «dalle 17:53» spurie (STT = orologio, non orario di lavoro)
 * e ricostruisce fasce compresse dall'ITN («dalle 18:53» → «dalle 7 alle 19»).
 * @param {string} blob
 * @returns {string}
 */
export function repairSegnaOraVoiceTranscript(blob) {
    if (!blob || typeof blob !== 'string') return '';
    var raw = blob.replace(/\s+/g, ' ').trim();
    var s = normalizeSegnaOraSttBlob(blob);
    if (matchSegnaOraTimeRangeFromBlob(s)) return s;
    if (new RegExp('\\bdalle\\s+\\d{1,2}(?:[:.,]\\d{2})?' + SEGNA_ORA_DALLE_ALLE_GLUE + '(?:alle|al)\\s+\\d{1,2}', 'i').test(s)) return s;
    var rawTimeHints = /\b(dalle|alle|iniziato|inizio|finito)\b/i.test(raw);
    var normTimeHints = /\b(dalle|alle|iniziato|inizio|finito)\b/i.test(s);
    var rawSegna = /\bsegna\b/i.test(raw);
    var normUseful = s.replace(/[^a-zàèéìòù0-9]/gi, '').length;
    function segnaOreFallbackWithPause() {
        var pauseMin = extractPauseMinutesFromSegnaOraBlob(raw);
        if (pauseMin != null) return 'segna le ore con ' + pauseMin + ' minuti di pausa';
        return 'segna le ore';
    }
    var rawClockOnly = raw.match(/\bdalle\s+(\d{1,2})[:.,](\d{2})\b/i);
    if (rawClockOnly && !/\balle\s+\d{1,2}\b/i.test(raw)) {
        var rec = reconstructSegnaOraItnClockRange(raw);
        if (rec) {
            var out = (rawSegna ? 'segna le ore ' : '') + 'dalle ' + rec.startH + ' alle ' + rec.endH;
            if (rec.pauseMin != null) out += ' con ' + rec.pauseMin + ' minuti di pausa';
            return out;
        }
        if (rawSegna) return segnaOreFallbackWithPause();
    }
    if (rawSegna && rawTimeHints && !normTimeHints) {
        return segnaOreFallbackWithPause();
    }
    if (rawSegna && raw.length >= 6 && normUseful <= 5) {
        return segnaOreFallbackWithPause();
    }
    return s;
}

function extractPauseMinutesFromSegnaOraBlob(blob) {
    if (!blob || typeof blob !== 'string') return null;
    var pm = blob.match(/(\d+)\s*min(?:uti)?(?:\s+di\s*pausa)?/i);
    if (pm) {
        var n0 = parseInt(pm[1], 10);
        if (Number.isFinite(n0) && n0 >= 0 && n0 <= 600) return n0;
    }
    var pmBare = blob.match(/(?:con\s+)?pausa\s+(\d{1,3})\b/i);
    if (pmBare) {
        var n1 = parseInt(pmBare[1], 10);
        if (Number.isFinite(n1) && n1 >= 0 && n1 <= 600) return n1;
    }
    return null;
}

/**
 * «orario di inizio 7 … orario di fine 18» / «orario inizio 7 … fine 18» (STT senza «alle»).
 * @param {string} blob
 * @returns {RegExpMatchArray|null}
 */
function matchSegnaOraLabeledInizioFineFromBlob(blob) {
    if (!blob || typeof blob !== 'string') return null;
    var min = SEGNA_ORA_MIN_SUFFIX;
    var clock = '(?:alle\\s+)?(?:ore\\s+)?(?:le\\s+)?(\\d{1,2})' + min;
    var oi = blob.match(new RegExp('orario\\s+(?:di\\s+)?inizio\\s+' + clock, 'i'));
    var of = blob.match(new RegExp('orario\\s+(?:di\\s+)?fine\\s+' + clock, 'i'));
    if (oi && of) {
        return [oi[0] + ' … ' + of[0], oi[1], oi[2] || '', of[1], of[2] || ''];
    }
    var si = blob.match(new RegExp('(?:^|[\\s,])inizio\\s+' + clock, 'i'));
    var sf = blob.match(new RegExp('\\bfine\\s+' + clock, 'i'));
    if (si && sf) {
        return [si[0] + ' … ' + sf[0], si[1], si[2] || '', sf[1], sf[2] || ''];
    }
    return null;
}

/**
 * «dalle 7 con 60 min di pausa» senza fine (STT spesso tronca «alle 18» o mette l'orologio).
 * @param {string} blob
 * @returns {{ startH: number, startMi: number, pauseMin: number|null, untrustedStart: boolean }|null}
 */
export function matchSegnaOraIncompleteDallePausaFromBlob(blob) {
    if (!blob || typeof blob !== 'string') return null;
    blob = normalizeSegnaOraSttBlob(blob);
    if (matchSegnaOraTimeRangeFromBlob(blob)) return null;
    var min = SEGNA_ORA_MIN_SUFFIX;
    var dm = blob.match(new RegExp('\\bdalle\\s+(\\d{1,2})' + min + '\\b', 'i'));
    if (!dm) return null;
    if (/\balle\s+\d{1,2}\b/i.test(blob.replace(/\bdalle\s+\d{1,2}(?:[:.,]\d{2})?\b/i, ''))) return null;
    var pauseMin = extractPauseMinutesFromSegnaOraBlob(blob);
    if (pauseMin == null && !/\bpausa\b/i.test(blob)) return null;
    var h = parseInt(dm[1], 10);
    var mi = dm[2] ? parseInt(dm[2], 10) : 0;
    if (!Number.isFinite(h) || h < 0 || h > 23) return null;
    if (!Number.isFinite(mi) || mi < 0 || mi > 59) return null;
    return {
        startH: h,
        startMi: mi,
        pauseMin: pauseMin,
        untrustedStart: isSegnaOraUntrustedPartialStart(h, mi),
    };
}

/**
 * Estrae fascia oraria da testo libero utente (Segna ore workspace).
 * Ritorna match stile RegExpExecArray: [0]=full, [1]=h1, [2]=m1?, [3]=h2, [4]=m2?
 * @param {string} blob
 * @returns {RegExpMatchArray|null}
 */
export function matchSegnaOraTimeRangeFromBlob(blob) {
    if (!blob || typeof blob !== 'string') return null;
    blob = normalizeSegnaOraSttBlob(blob);
    var min = SEGNA_ORA_MIN_SUFFIX;
    var glue = SEGNA_ORA_DALLE_ALLE_GLUE;
    function trustedRange(m, explicitWorkRange) {
        return validateSegnaOraTrustedTimeRangeMatch(m, explicitWorkRange ? { explicitWorkRange: true } : null);
    }
    var m = blob.match(new RegExp('dalle\\s+(\\d{1,2})' + min + glue + 'alle\\s+(\\d{1,2})' + min, 'i'));
    if (m) return trustedRange(m, true);
    m = blob.match(new RegExp('dalle\\s+(\\d{1,2})' + min + '\\s+alle\\s+(\\d{1,2})' + min, 'i'));
    if (m) return trustedRange(m, true);
    // «dalle 7 fino alle 18» (fino+alle non coperto da glue «fino a»)
    m = blob.match(new RegExp('dalle\\s+(\\d{1,2})' + min + '\\s+fino\\s+alle\\s+(\\d{1,2})' + min, 'i'));
    if (m) return trustedRange(m, true);
    // Typo vocali/STT: «daklle 6 aslle 18», «dalle 6 al 18»
    m = blob.match(new RegExp('\\bd[a-z]{0,4}l+e\\s+(\\d{1,2})' + min + '\\s+a[sxz]{0,2}l+e\\s+(\\d{1,2})' + min, 'i'));
    if (m) return trustedRange(m);
    m = blob.match(new RegExp('dalle\\s+(\\d{1,2})' + min + glue + 'al\\s+(\\d{1,2})' + min, 'i'));
    if (m) return trustedRange(m, true);
    m = blob.match(new RegExp('dalle\\s+(\\d{1,2})' + min + '\\s+al\\s+(\\d{1,2})' + min, 'i'));
    if (m) return trustedRange(m, true);
    m = blob.match(new RegExp('(?:^|\\s)(\\d{1,2})' + min + '\\s+a[sxz]{0,2}l+e\\s+(\\d{1,2})' + min + '\\b', 'i'));
    if (m) return trustedRange(m);
    m = blob.match(new RegExp('(?:^|\\s)(\\d{1,2})' + min + '\\s+alle\\s+(\\d{1,2})' + min + '\\b', 'i'));
    if (m) return trustedRange(m);
    m = blob.match(new RegExp('\\balle\\s+(\\d{1,2})' + min + '\\s+e\\s+(?:sono\\s+)?(?:finito|fine|terminato)\\s+alle\\s+(\\d{1,2})' + min, 'i'));
    if (m) return trustedRange(m, true);
    m = blob.match(new RegExp('\\balle\\s+(\\d{1,2})' + min + '\\s+(?:fino\\s+)?alle\\s+(\\d{1,2})' + min, 'i'));
    if (m) return trustedRange(m, true);
    m = blob.match(new RegExp('(?:ho\\s+)?(?:iniziato|inizio|cominciato|comincio)\\s+alle\\s+(\\d{1,2})' + min + '\\s+e\\s+(?:sono\\s+)?(?:finito|fine|terminato)\\s+alle\\s+(\\d{1,2})' + min, 'i'));
    if (m) return trustedRange(m, true);
    m = blob.match(new RegExp('(?:inizia|iniziato|inizio|cominciato|comincio)\\s+alle\\s+(\\d{1,2})' + min + '\\s+(?:e\\s+)?(?:finito|fine|terminato)?\\s*alle\\s+(\\d{1,2})' + min, 'i'));
    if (m) return trustedRange(m, true);
    m = blob.match(new RegExp('(?:inizia|iniziato|inizio)\\s+alle\\s+(\\d{1,2})' + min + '\\s+fine\\s+alle\\s+(\\d{1,2})' + min, 'i'));
    if (m) return trustedRange(m, true);
    m = matchSegnaOraLabeledInizioFineFromBlob(blob);
    if (m) return trustedRange(m, true);
    var sm = blob.match(new RegExp('(?:ho\\s+)?(?:iniziato|inizio|cominciato|comincio)\\s+alle\\s+(\\d{1,2})' + min, 'i'));
    if (!sm) {
        sm = blob.match(new RegExp('(?:ho\\s+)?(?:iniziato|inizio|cominciato|comincio)\\s+(?!di\\s+fine\\b)(\\d{1,2})' + min, 'i'));
    }
    if (sm) {
        var fm = blob.match(new RegExp('(?:finito|fine|terminato)\\s+alle\\s+(\\d{1,2})' + min, 'i'));
        if (fm) {
            return trustedRange([sm[0] + ' … ' + fm[0], sm[1], sm[2] || '', fm[1], fm[2] || '']);
        }
        var alleMatches = [];
        var reAlle = new RegExp('\\balle\\s+(\\d{1,2})' + min + '\\b', 'gi');
        var mm;
        while ((mm = reAlle.exec(blob)) !== null) {
            var ah = parseInt(mm[1], 10);
            var ami = mm[2] ? parseInt(mm[2], 10) : 0;
            if (isSegnaOraUntrustedClockTime(ah, ami)) continue;
            alleMatches.push({
                h: ah,
                mi: ami,
                index: mm.index
            });
        }
        if (alleMatches.length >= 2) {
            var startIdx = sm.index != null ? sm.index : 0;
            var afterStart = alleMatches.filter(function (a) { return a.index > startIdx; });
            var cand = afterStart.length ? afterStart[afterStart.length - 1] : alleMatches[alleMatches.length - 1];
            var sh = parseInt(sm[1], 10);
            var smi = sm[2] ? parseInt(sm[2], 10) : 0;
            if (cand && (cand.h !== sh || cand.mi !== smi)) {
                return trustedRange([blob, sm[1], sm[2] || '', String(cand.h), cand.mi ? String(cand.mi) : '']);
            }
        }
    }
    if (!sm) {
        var alleFlat = collectSegnaOraAlleTimesFromUserTexts([blob]);
        if (alleFlat.length >= 2) {
            var af0 = alleFlat[0];
            var af1 = alleFlat[alleFlat.length - 1];
            if (af0.h !== af1.h || af0.mi !== af1.mi) {
                return trustedRange([
                    blob,
                    String(af0.h),
                    af0.mi ? String(af0.mi) : '',
                    String(af1.h),
                    af1.mi ? String(af1.mi) : '',
                ]);
            }
        }
    }
    return null;
}

/**
 * Orario di fine esplicito in frase lunga o corta: «fino alle 12», «finito alle 12», «finisco alle 12».
 * @param {string} blob
 * @returns {RegExpMatchArray|null} [0]=full, [1]=h, [2]=m?, [3]='end'
 */
export function matchSegnaOraExplicitEndTimeFromBlob(blob) {
    if (!blob || typeof blob !== 'string') return null;
    var t = blob.trim();
    if (!t || matchSegnaOraTimeRangeFromBlob(t)) return null;
    var min = SEGNA_ORA_MIN_SUFFIX;
    var m = t.match(new RegExp('\\b(?:fino|finito|finisco|fine)\\s+alle\\s+(\\d{1,2})' + min + '\\b', 'i'));
    if (!m) return null;
    return [m[0], m[1], m[2] || '', 'end'];
}

/**
 * Singolo orario «alle 7» / «inizio alle 8» (non fascia completa).
 * @param {string} blob
 * @returns {RegExpMatchArray|null} [0]=full, [1]=h, [2]=m?, [3]=kind start|end
 */
export function matchSegnaOraSingleTimeFromBlob(blob) {
    if (!blob || typeof blob !== 'string') return null;
    var t = blob.trim();
    if (!t || matchSegnaOraTimeRangeFromBlob(t)) return null;
    var min = SEGNA_ORA_MIN_SUFFIX;
    var m = t.match(new RegExp('^(?:ho\\s+)?(?:fino|finito|finisco|fine|terminato)\\s+alle\\s+(\\d{1,2})' + min + '\\s*$', 'i'));
    if (m) return [m[0], m[1], m[2] || '', 'end'];
    m = t.match(new RegExp('^(?:ho\\s+)?(?:iniziato|inizio|cominciato|comincio)\\s+alle\\s+(\\d{1,2})' + min + '\\s*$', 'i'));
    if (m) return [m[0], m[1], m[2] || '', 'start'];
    m = t.match(new RegExp('^(?:orario\\s+(?:di\\s+)?)?(?:iniziato|inizio|cominciato|comincio)\\s+(?:alle\\s+)?(\\d{1,2})' + min + '\\s*$', 'i'));
    if (m) return [m[0], m[1], m[2] || '', 'start'];
    m = t.match(new RegExp('^(?:alle|dalle?)\\s+(\\d{1,2})' + min + '\\s*$', 'i'));
    if (m) return [m[0], m[1], m[2] || '', 'unknown'];
    var embeddedEnd = matchSegnaOraExplicitEndTimeFromBlob(t);
    if (embeddedEnd) return embeddedEnd;
    return null;
}

/**
 * Solo cifra/ora nuda in intervista (es. «7», «18», «18:30») — non pausa se manca fine e h ≤ 23.
 * @param {string} blob
 * @param {{ hasStart?: boolean, hasEnd?: boolean }} [formHint]
 * @returns {RegExpMatchArray|null}
 */
export function matchSegnaOraBareHourFromBlob(blob, formHint) {
    if (!blob || typeof blob !== 'string') return null;
    formHint = formHint || {};
    var t = blob.trim();
    if (!t || matchSegnaOraTimeRangeFromBlob(t) || matchSegnaOraSingleTimeFromBlob(t)) return null;
    var m = t.match(new RegExp('^\\s*(\\d{1,2})' + SEGNA_ORA_MIN_SUFFIX + '\\s*$'));
    if (!m) return null;
    var h = parseInt(m[1], 10);
    var mi = m[2] ? parseInt(m[2], 10) : 0;
    if (!Number.isFinite(h) || h < 0 || h > 23) return null;
    if (!Number.isFinite(mi) || mi < 0 || mi > 59) return null;
    var hasStart = !!formHint.hasStart;
    var hasEnd = !!formHint.hasEnd;
    if (hasStart && hasEnd) return null;
    if (hasStart && !hasEnd) return [m[0], m[1], m[2] || '', 'end'];
    if (!hasStart) return [m[0], m[1], m[2] || '', 'start'];
    return null;
}

/**
 * Estrae coppie «alle H» da turni utente in ordine cronologico (evita duplicati consecutivi).
 * @param {string[]} userTexts
 * @returns {{ h: number, mi: number }[]}
 */
function pushSegnaOraClockPoint(out, hStr, miStr) {
    var h = parseInt(hStr, 10);
    var mi = miStr != null && String(miStr).trim() !== '' ? parseInt(miStr, 10) : 0;
    if (!Number.isFinite(h) || h < 0 || h > 23) return;
    if (!Number.isFinite(mi) || mi < 0 || mi > 59) return;
    if (isSegnaOraUntrustedClockTime(h, mi)) return;
    var prev = out.length ? out[out.length - 1] : null;
    if (prev && prev.h === h && prev.mi === mi) return;
    out.push({ h: h, mi: mi });
}

export function collectSegnaOraAlleTimesFromUserTexts(userTexts) {
    var out = [];
    if (!Array.isArray(userTexts)) return out;
    var min = SEGNA_ORA_MIN_SUFFIX;
    for (var i = 0; i < userTexts.length; i++) {
        var line = normalizeSegnaOraSttBlob(String(userTexts[i] || '').trim());
        if (!line) continue;
        var bare = line.match(new RegExp('^(\\d{1,2})' + min + '\\s*$'));
        if (bare) {
            pushSegnaOraClockPoint(out, bare[1], bare[2]);
            continue;
        }
        var re = new RegExp('\\b(?:alle|dalle?)\\s+(\\d{1,2})' + min + '\\b', 'gi');
        var mm;
        while ((mm = re.exec(line)) !== null) {
            pushSegnaOraClockPoint(out, mm[1], mm[2]);
        }
        var labeled = matchSegnaOraLabeledInizioFineFromBlob(line);
        if (labeled) {
            pushSegnaOraClockPoint(out, labeled[1], labeled[2]);
            pushSegnaOraClockPoint(out, labeled[3], labeled[4]);
        }
    }
    return out;
}

/**
 * Fascia oraria da turni utente ordinati (es. «alle 7» poi «alle 18»), prima prova range per turno.
 * @param {string[]} userTexts
 * @returns {RegExpMatchArray|null}
 */
export function matchSegnaOraTimeRangeFromUserTexts(userTexts) {
    if (!Array.isArray(userTexts) || !userTexts.length) return null;
    for (var i = 0; i < userTexts.length; i++) {
        var perTurn = matchSegnaOraTimeRangeFromBlob(String(userTexts[i] || ''));
        if (perTurn) return perTurn;
    }
    var alle = collectSegnaOraAlleTimesFromUserTexts(userTexts);
    if (alle.length >= 2) {
        var a0 = alle[0];
        var a1 = alle[alle.length - 1];
        if (a0.h !== a1.h || a0.mi !== a1.mi) {
            // Turni «alle 7» + «alle 18»: fascia di lavoro esplicita (ore tonde tipiche).
            return validateSegnaOraTrustedTimeRangeMatch(
                [
                    userTexts.join(' '),
                    String(a0.h),
                    a0.mi ? String(a0.mi) : '',
                    String(a1.h),
                    a1.mi ? String(a1.mi) : '',
                ],
                { explicitWorkRange: true }
            );
        }
    }
    return null;
}

function normalizeItTonySegnaOre(s) {
    return String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Gemella di functions/tony-quick-replies.js isTonySegnaOreIntent.
 * Richiesta di registrare ore, non una domanda sul tempo. «ore» da sola non basta.
 * @param {string} message
 * @returns {boolean}
 */
export function isTonySegnaOreIntent(message) {
    if (!message || typeof message !== 'string') return false;
    var msg = normalizeItTonySegnaOre(message);
    if (!msg) return false;
    if (/\bore\s+lavorate\b/.test(msg)) return true;
    if (/\ble\s+mie\s+ore\b/.test(msg)) return true;
    if (/\bsegna(?:re)?\s+(?:l['’]?[ae]?\s+)?(?:ora|ore)\b/.test(msg)) return true;
    if (!/\bore\b/.test(msg)) return false;
    return /\b(segnare|segna|registrare|registra|inserire|inserisci|mettere|metti|caricare|carica)\b/.test(msg);
}

/** Stesso corpo di MANODOPERA_ORE_MANAGER_INFO_BODY in functions/tony-activity-patterns.js */
export var TONY_MANODOPERA_SEGNA_ORE_MANAGER_TEXT =
    'Con il modulo manodopera le ore le segnano operai e caposquadra dal workspace in campo; tu da manager le validi in Validazione ore e pianifichi in Gestione lavori. ' +
    'Segnare ore proprie da qui non è ancora previsto: dimmi se vuoi aprire Gestione lavori o Validazione ore.';

/**
 * Quando il ramo attività apre Gestione lavori, il testo non deve dire Diario.
 * @param {string} speech
 * @returns {string}
 */
export function rewriteDiarioNavSpeechForGestioneLavori(speech) {
    var s = speech == null ? '' : String(speech);
    if (!/ti porto al diario/i.test(s)) return s;
    return s.replace(/ti porto al diario\.?/gi, 'Ti porto a gestione lavori.');
}

/**
 * Allinea il parlato al target APRI_PAGINA reale (evita «Gestione lavori» + pagina Potatura).
 * Sostituisce solo la destinazione sbagliata: tiene spiegazioni utili (senza «ti porto» incluso).
 * @param {string} speech
 * @param {string} target
 * @returns {string}
 */
export function alignApriPaginaSpeechToTarget(speech, target) {
    var s = speech == null ? '' : String(speech);
    if (!s.trim()) return s;
    var resolved = resolveTarget(target);
    if (!resolved) return s;
    var label = TONY_LABEL_MAP[resolved] || resolved;
    var isLavori = resolved === 'lavori' || resolved === 'gestione lavori';
    var isPotatura = String(resolved).indexOf('potatura') >= 0;
    var isDiario = resolved === 'attivita' || resolved === 'diario';
    var out = s;
    var hasNavVerb = /\b(ti porto|apro|apri|vado|apriamo|andiamo)\b/i.test(out);
    if (/\bgestione\s+lavori\b/i.test(out) && !isLavori) {
        out = out.replace(/\bgestione\s+lavori\b/gi, label);
    }
    if (hasNavVerb && /\bdiario(?:\s+attivit[aà])?\b/i.test(out) && !isDiario) {
        out = out.replace(/\bdiario(?:\s+attivit[aà])?\b/gi, label);
    }
    if (hasNavVerb && /\bpotatura(?:\s+vigneto|\s+frutteto)?\b/i.test(out) && !isPotatura) {
        out = out.replace(/\bpotatura(?:\s+vigneto|\s+frutteto)?\b/gi, label);
    }
    return out;
}

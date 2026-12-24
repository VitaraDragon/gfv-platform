/**
 * Inferisce metadati scenario E2E app da nome file spec.
 * @module tests/e2e/sim/helpers/sim-e2e-scenario-meta
 */

/** @type {Record<string, Partial<object>>} */
const OVERRIDES = {
  'mista-azienda-read': {
    mode: 'gate',
    requiresSeedProfile: 'mista-viticola-frutteto-conto-terzi-manodopera',
    contract: {
      invariant: 'Tenant mista → vigneti + frutteti + CT visibili sullo stesso seed',
      primaryAsserts: ['liste non vuote', 'moduli attivi'],
      avoidAsserts: ['conteggi righe fissi'],
    },
  },
  'flusso-operativo-azienda': {
    mode: 'gate',
    category: 'integration',
    contract: {
      invariant: 'Percorso cross-modulo diario → vigneto → manodopera → CT senza errori',
      primaryAsserts: ['pagine raggiungibili', 'form compilabili'],
      avoidAsserts: ['ordine click hardcoded senza wait semantico'],
    },
  },
  'lavori-caposquadra-write': {
    requiresSeedProfile: 'viticola-conto-terzi-manodopera',
    contract: {
      invariant: 'Caposquadra sospende un lavoro; a zona 100% il lavoro va in approvazione e resta in Segna ore',
      primaryAsserts: ['lavoro sospendibile presente', 'stato aggiornato in UI', 'completato_da_approvare con completatoIl', 'operaio vede il lavoro in Segna ore'],
      avoidAsserts: ['id lavoro hardcoded'],
    },
  },
  'zone-sostituto-mappa': {
    requiresSeedProfile: 'viticola-conto-terzi-manodopera',
    contract: {
      invariant: 'Il sostituto di un autonomo vede le zone già segnate e il pulsante per tracciarne',
      primaryAsserts: ['pulsante Segna zona', 'data-zone-ids della zona del titolare', 'poligono sulla mappa finta'],
      avoidAsserts: ['chiave Google Maps'],
    },
  },
  'zone-permessi-write': {
    requiresSeedProfile: 'viticola-conto-terzi-manodopera',
    contract: {
      invariant: 'L’operaio segna zone solo sui propri autonomi; sulla squadra il pulsante manca e la create è negata',
      primaryAsserts: ['niente pulsante sulle card squadra', 'pulsante sugli autonomi', 'mapOnly non resta bianco', 'permission-denied'],
      avoidAsserts: ['id lavoro hardcoded'],
    },
  },
  'movimenti-uscita-write': {
    contract: {
      invariant: 'Prodotto con giacenza sufficiente → uscita magazzino → riga movimento',
      primaryAsserts: ['prodotto seed con giacenza', 'riga in lista'],
      avoidAsserts: ['nome prodotto fisso senza discovery'],
    },
  },
  'raccolta-completa-write': {
    requiresSeedProfile: 'frutteto-solo-titolare',
  },
  'potatura-frutteto-completa-write': {
    requiresSeedProfile: 'frutteto-solo-titolare',
  },
  'trattamento-frutteto-completa-write': {
    requiresSeedProfile: 'frutteto-solo-titolare',
  },
  'concimazione-frutteto-completa-write': {
    requiresSeedProfile: 'frutteto-solo-titolare',
  },
  'gestione-lavori-modale': {
    category: 'write',
    requiresSeedProfile: 'mista-viticola-frutteto-conto-terzi-manodopera',
    contract: {
      invariant: 'Modifica trattore su vigna resta dopo il reload; Crea non lascia i campi disabilitati',
      primaryAsserts: ['trattore nuovo dopo reload', 'nome lavoro editabile appena il modale è attivo'],
      avoidAsserts: ['attendere i 350 ms prima di leggere i required'],
    },
  },
  'gestione-lavori-data-edit': {
    contract: {
      invariant: 'Edit lavoro con data a mezzanotte locale (Europe/Rome) → campo = giorno salvato, non D−1; il salvataggio non sposta il giorno',
      primaryAsserts: ['input data inizio = 2026-09-29', 'dopo save la riga e il campo restano 29 settembre'],
      avoidAsserts: ['toISOString come giorno del campo'],
    },
  },
  'orticole-hub-read': {
    mode: 'explore',
    requiresSeedProfile: 'lab-multimese-completo',
    contract: {
      invariant: 'Hub Orticole e liste cicli/lavorazioni/raccolte/trattamenti dal seed 90 giorni',
      primaryAsserts: ['h1 Orticole', 'pagine impianti e raccolte'],
      avoidAsserts: ['conteggi fissi'],
    },
  },
  'hub-trattamenti-read': {
    mode: 'explore',
    requiresSeedProfile: 'lab-multimese-completo',
    contract: {
      invariant: 'Hub unico Trattamenti mostra righe compilate e da compilare',
      primaryAsserts: ['KPI registro', 'azioni Compila o Modifica'],
      avoidAsserts: ['id trattamento hardcoded'],
    },
  },
  'diario-senza-manodopera': {
    mode: 'explore',
    requiresSeedProfile: 'lab-multimese-diario-trattamenti',
    contract: {
      invariant: 'Senza Manodopera il Diario crea attività e mostra miscela/semaforo',
      primaryAsserts: ['pulsante Aggiungi Attività', 'modale diario'],
      avoidAsserts: ['id attività hardcoded'],
    },
  },
  'diario-manodopera-passaggio': {
    mode: 'explore',
    requiresSeedProfile: 'lab-multimese-diario-trattamenti',
    contract: {
      invariant: 'Attivare Manodopera disattiva il Diario e apre Gestione lavori',
      primaryAsserts: ['diario storico o senza nuova attività', 'gestione lavori raggiungibile'],
      avoidAsserts: ['scritture fuori emulator'],
    },
  },
  'scadenze-macchine-gps-read': {
    mode: 'explore',
    requiresSeedProfile: 'lab-multimese-completo',
    contract: {
      invariant: 'Scadenze miste, elenco guasti e promemoria dashboard',
      primaryAsserts: ['semafori scadenze', 'pagina guasti'],
      avoidAsserts: ['id macchina hardcoded'],
    },
  },
  'report-storico-ricerca-read': {
    mode: 'explore',
    requiresSeedProfile: 'lab-multimese-completo',
    contract: {
      invariant: 'Report, piano vendemmia e filtri storico per coltura e date',
      primaryAsserts: ['report raggiungibile', 'filtri diario'],
      avoidAsserts: ['totali economici fissi'],
    },
  },
  'abbonamento-scadenza-meta-sim': {
    mode: 'explore',
    requiresSeedProfile: 'lab-multimese-completo',
    contract: {
      invariant: 'Pagina abbonamento e rinnovo a metà simulazione solo su emulatori',
      primaryAsserts: ['riepilogo abbonamento', 'nessuna chiamata Stripe'],
      avoidAsserts: ['checkout Stripe'],
    },
  },
  'import-terreni-sintetico': {
    mode: 'explore',
    requiresSeedProfile: 'lab-multimese-completo',
    contract: {
      invariant: 'Import PCG da GeoJSON e CSV sintetici fino ai terreni salvati',
      primaryAsserts: ['anteprima righe', 'conferma import'],
      avoidAsserts: ['file CAA reali'],
    },
  },
  'resilienza-rete-sessione': {
    mode: 'explore',
    requiresSeedProfile: 'lab-multimese-completo',
    contract: {
      invariant: 'Offline, logout e riapertura senza crash non gestiti',
      primaryAsserts: ['nessun pageerror in offline', 'login o dashboard dopo riapertura'],
      avoidAsserts: ['timeout aumentato senza causa'],
    },
  },
  'concorrenza-10-operai-mobile': {
    mode: 'explore',
    category: 'integration',
    requiresSeedProfile: 'lab-multimese-completo',
    contract: {
      invariant: '10 operai mobile in concorrenza, capo e manager chiudono il giro',
      primaryAsserts: ['10 login operai', 'nessun permission-denied'],
      avoidAsserts: ['id operaio hardcoded'],
    },
  },
  'manodopera-migrazione': {
    mode: 'gate',
    category: 'integration',
    requiresSeedProfile: 'frutteto-solo-titolare',
    contract: {
      invariant: 'Off → on → off copia Diario e lavori senza cancellare e senza duplicare',
      primaryAsserts: ['toast conteggi', 'avviso lavori aperti', 'storico ancora presente'],
      avoidAsserts: ['conteggio righe seed fisso'],
    },
  },
};

/**
 * @param {string} id
 * @returns {string}
 */
function inferCategory(id) {
  if (/flusso-operativo|mista-azienda/.test(id)) return 'integration';
  if (/-write$|write-/.test(id) || id.includes('-write')) return 'write';
  if (/-read$|read-/.test(id) || id.includes('-read')) return 'read';
  if (id.includes('hub') || id.includes('dashboard')) return 'hub';
  return 'read';
}

/**
 * @param {string} id
 * @param {string} category
 * @returns {string}
 */
function inferInvariant(id, category) {
  if (category === 'write') {
    return `Form write ${id} → save → evidenza in lista o toast successo`;
  }
  if (category === 'integration') {
    return `Flusso integrato ${id} → pagine e dati coerenti cross-modulo`;
  }
  if (category === 'hub') {
    return `Hub ${id} → navigazione e widget/moduli visibili`;
  }
  return `Lista/pagina ${id} → contenuto render da seed sim (non errore auth/empty crash)`;
}

/**
 * @param {string} category
 * @returns {string[]}
 */
function inferPrimaryAsserts(category) {
  if (category === 'write') return ['riga in tabella o redirect post-save', 'nessun toast errore'];
  if (category === 'integration') return ['URL attesi', 'assenza errori console critici'];
  return ['h1/titolo visibile', 'tabella o empty state coerente'];
}

/**
 * @param {string} id
 * @returns {string}
 */
function inferSeedProfile(id) {
  if (/frutteto|raccolta-frutta|frutteti/.test(id)) return 'frutteto-solo-titolare';
  if (/mista-azienda/.test(id)) return 'mista-viticola-frutteto-conto-terzi-manodopera';
  if (/conto-terzi|preventivi|tariffe|clienti|terreni-clienti/.test(id)) {
    return 'viticola-conto-terzi-manodopera';
  }
  return 'viticola-conto-terzi-manodopera';
}

/**
 * @param {string} specBasename es. `trattori-write.spec.js`
 * @returns {object}
 */
export function buildScenarioMetaFromSpec(specBasename) {
  const id = specBasename.replace(/\.spec\.js$/i, '');
  const category = inferCategory(id);
  const base = {
    id,
    specFile: `tests/e2e/sim/${specBasename}`,
    mode: 'gate',
    status: 'ready',
    category,
    requiresSeedProfile: inferSeedProfile(id),
    contract: {
      invariant: inferInvariant(id, category),
      primaryAsserts: inferPrimaryAsserts(category),
      avoidAsserts: ['snapshot testo cella esatto', 'timeout aumentato senza fix root cause'],
    },
  };
  const override = OVERRIDES[id];
  if (!override) return base;
  return {
    ...base,
    ...override,
    contract: { ...base.contract, ...(override.contract || {}) },
  };
}

/**
 * @param {string[]} specBasenames
 * @returns {object[]}
 */
export function buildRegistryFromSpecs(specBasenames) {
  return specBasenames
    .filter((f) => f.endsWith('.spec.js'))
    .sort()
    .map(buildScenarioMetaFromSpec);
}

/**
 * @param {object} scenario
 * @returns {'gate'|'explore'}
 */
export function resolveAppScenarioMode(scenario) {
  if (scenario.mode === 'gate' || scenario.mode === 'explore') return scenario.mode;
  return 'gate';
}

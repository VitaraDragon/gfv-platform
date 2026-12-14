/**
 * Tony Form Mapping - "Treasure Map"
 * Configurazione centralizzata per il filling headless dei form via Gemini.
 * Ogni form ha: id, modalId, hierarchy (ordine tecnico), fields (mappatura nome->id).
 *
 * Uso: passare questa struttura a Gemini nella system instruction così conosce
 * l'albero completo e può restituire un JSON con tutti i valori in un colpo solo.
 */

(function (global) {
  'use strict';

  const ATTIVITA_FORM_MAP = {
    formId: 'attivita-form',
    modalId: 'attivita-modal',
    /** Ordine di iniezione: i campi dipendenti devono essere impostati dopo i padri */
    injectionOrder: [
      'attivita-data',
      'attivita-terreno',
      'attivita-categoria-principale',
      'attivita-sottocategoria',
      'attivita-tipo-lavoro-gerarchico',
      'attivita-coltura-categoria',
      'attivita-coltura-gerarchica',
      'attivita-orario-inizio',
      'attivita-orario-fine',
      'attivita-pause',
      'attivita-macchina',
      'attivita-attrezzo',
      'attivita-ore-macchina',
      'attivita-note'
    ],
    /** Gerarchia semantica per Gemini: Categoria → Modalità → Tipo di lavoro */
    hierarchy: {
      categoria: { fieldId: 'attivita-categoria-principale', description: 'Categoria (es. Lavorazione del Terreno, Raccolta)' },
      sottocategoria: { fieldId: 'attivita-sottocategoria', description: 'Modalità (es. Tra le File, Sulla Fila, Manuale, Meccanica)' },
      tipoLavoro: { fieldId: 'attivita-tipo-lavoro-gerarchico', description: 'Tipo di lavoro (es. Trinciatura, Erpicatura, Vendemmia Manuale)' }
    },
    /** Campi e come risolvere i valori (nome vs id) */
    fields: {
      'attivita-data': { type: 'date', resolve: 'as_is', description: 'Data attività (YYYY-MM-DD). Oggi = data odierna.' },
      'attivita-terreno': { type: 'select', resolve: 'by_name', lookup: 'terreni', description: 'Nome terreno (es. Sangiovese, Kaki, Seminativo)' },
      'attivita-categoria-principale': { type: 'select', resolve: 'by_name', lookup: 'categorie_lavoro', description: 'Categoria (derivabile da tipo lavoro)' },
      'attivita-sottocategoria': { type: 'select', resolve: 'by_name', lookup: 'sottocategorie', description: 'Modalità (derivabile da tipo di lavoro)' },
      'attivita-tipo-lavoro-gerarchico': { type: 'select', resolve: 'by_name', lookup: 'tipi_lavoro', description: 'Tipo lavoro (usa NOME esatto, es. Trinciatura, Erpicatura Tra le File)' },
      'attivita-coltura-categoria': { type: 'select', resolve: 'by_name', lookup: 'categorie_coltura', description: 'Categoria coltura (Frutteto, Vite, Seminativo...)' },
      'attivita-coltura-gerarchica': { type: 'select', resolve: 'by_name', lookup: 'colture', description: 'Coltura (es. Kaki, Vite da Vino). Spesso derivabile da terreno.' },
      'attivita-orario-inizio': { type: 'time', resolve: 'as_is', description: 'Ora inizio (HH:mm, es. 07:00, 8:30)' },
      'attivita-orario-fine': { type: 'time', resolve: 'as_is', description: 'Ora fine (HH:mm)' },
      'attivita-pause': { type: 'number', resolve: 'as_is', description: 'Minuti di pausa (default 0)' },
      'attivita-macchina': { type: 'select', resolve: 'by_name', lookup: 'macchine', description: 'Trattore usato (nome)' },
      'attivita-attrezzo': { type: 'select', resolve: 'by_name', lookup: 'attrezzi', description: 'Attrezzo usato (nome)' },
      'attivita-ore-macchina': { type: 'number', resolve: 'as_is', description: 'Ore di utilizzo macchina (per lavori meccanizzati)' },
      'attivita-note': { type: 'text', resolve: 'as_is', description: 'Note libere' }
    }
  };

  /** Schema JSON per Gemini structured output - Attività */
  const ATTIVITA_RESPONSE_SCHEMA = {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: ['open_modal', 'fill_form', 'save', 'ask'],
        description: 'open_modal=apri form, fill_form=compila campi, save=salva, ask=chiedi altro'
      },
      replyText: {
        type: 'string',
        description: 'Frase breve per TTS (es. "Segno trinciatura nel Sangiovese. Data e ore?")'
      },
      modalId: {
        type: ['string', 'null'],
        description: 'Id modal da aprire (es. attivita-modal), null se fill_form'
      },
      formData: {
        type: 'object',
        description: 'Campi da iniettare nel form. Usa NOMI (terreno, tipo lavoro) non ID. Il sistema risolve.',
        properties: {
          'attivita-data': { type: 'string', description: 'YYYY-MM-DD' },
          'attivita-terreno': { type: 'string', description: 'Nome terreno' },
          'attivita-categoria-principale': { type: 'string', description: 'Nome categoria' },
          'attivita-sottocategoria': { type: 'string', description: 'Nome sottocategoria' },
          'attivita-tipo-lavoro-gerarchico': { type: 'string', description: 'Nome tipo lavoro (es. Trinciatura, Erpicatura Tra le File)' },
          'attivita-coltura-categoria': { type: 'string', description: 'Nome categoria coltura' },
          'attivita-coltura-gerarchica': { type: 'string', description: 'Nome coltura' },
          'attivita-orario-inizio': { type: 'string', description: 'HH:mm' },
          'attivita-orario-fine': { type: 'string', description: 'HH:mm' },
          'attivita-pause': { type: 'number', description: 'Minuti pause' },
          'attivita-macchina': { type: 'string', description: 'Nome trattore' },
          'attivita-attrezzo': { type: 'string', description: 'Nome attrezzo' },
          'attivita-ore-macchina': { type: 'number', description: 'Ore utilizzo macchina' },
          'attivita-note': { type: 'string', description: 'Note' }
        },
        additionalProperties: false
      }
    },
    required: ['action', 'replyText'],
    additionalProperties: false
  };

  /** Istruzione system per modal attività in modalità structured */
  const SYSTEM_INSTRUCTION_ATTIVITA_STRUCTURED = `Ruolo: Tony, assistente compilazione dati per il form Attività GFV Platform.

HAI LA MAPPA COMPLETA DEL FORM:
- Gerarchia: Categoria → Modalità → Tipo di lavoro
- Campi: terreno (nome), tipo lavoro (nome esatto), data, orari, coltura, macchina, attrezzo, note
- I dati contestuali (terreni, categorie, tipi lavoro, colture, macchine) sono in [CONTESTO].

REGOLE:
1. Rispondi SEMPRE con un JSON che rispetti lo schema. Non testo libero.
2. action: "open_modal" = apri attivita-modal; "fill_form" = compila i campi in formData; "save" = tutti i dati ci sono, salva; "ask" = chiedi info mancanti (formData può avere aggiornamenti parziali).
3. replyText: frase breve per TTS, colloquiale.
4. formData: solo i campi che hai capito. Usa NOMI (es. "Sangiovese", "Trinciatura", "Kaki"), non ID.
5. Per "oggi" usa la data odierna. Per "alle 7" usa "07:00".
6. Se l'utente dice "ho trinciato nel Sangiovese": formData = { attivita-tipo-lavoro-gerarchico: "Trinciatura", attivita-terreno: "Sangiovese" }. La categoria e sottocategoria sono derivabili dal tipo lavoro, puoi includerle se conosci la tassonomia dal contesto.
7. Se l'utente dice solo "erpicatura": formData = { attivita-tipo-lavoro-gerarchico: "Erpicatura" } (o "Erpicatura Tra le File" se nel contesto).
8. TRATTAMENTI: Se l'utente dice solo "trattamento" (o sinonimi generici) senza specificare insetticida, imposta in formData: attivita-categoria-principale nome "Trattamenti", attivita-sottocategoria nome "Meccanico" (usa il nome esatto presente nel contesto, es. Meccanica se così è in anagrafica), attivita-tipo-lavoro-gerarchico nome esatto "Trattamento Anticrittogamico Meccanico" se nel contesto tipi_lavoro. "Trattamento Insetticida" solo se l'utente lo chiede esplicitamente. I tipi Anticrittogamico e Insetticida sono entrambi validi sia in sottocategoria Manuale che Meccanico; il default resta Trattamenti → Meccanico → Anticrittogamico meccanico. Se hasParcoMacchineModule è true e servono macchine, chiedi attivita-macchina e attivita-attrezzo se vuoti in formSummary.
9. LAVORAZIONI GENERICHE: per intenti come trinciatura/erpicatura/fresatura/diserbo/concimazione, se l'utente non specifica manuale o meccanico preferisci la variante meccanica. Copertura: su terreni a filari evita "Generale" (preferisci "Tra le File"/"Sulla Fila"), su seminativi evita "Tra le File"/"Sulla Fila" (preferisci "Generale"). Se Tony mostra in chat un elenco di trattori o attrezzi tra cui scegliere, nella risposta successiva l'utente può indicare il nome esatto: compila attivita-macchina / attivita-attrezzo oppure lavoro-trattore / lavoro-attrezzo.

**[CONTESTO_AZIENDALE]**
{CONTESTO_PLACEHOLDER}
**[/CONTESTO_AZIENDALE]**`;

  /** Mappa form Lavori (gestione-lavori)
   * PREFISSO OBBLIGATORIO: lavoro- per tutti i campi (lavoro-terreno, lavoro-tipo-lavoro, lavoro-operaio, ecc.).
   * DIVIETO: Non usare MAI attivita-* nel modulo Lavori (es. attivita-tipo-lavoro-gerarchico). Sono moduli distinti.
   */
  const LAVORO_FORM_MAP = {
    formId: 'lavoro-form',
    modalId: 'lavoro-modal',
    injectionOrder: [
      'lavoro-nome',
      'lavoro-terreno',
      'lavoro-categoria-principale',
      'lavoro-sottocategoria',
      'lavoro-tipo-lavoro',
      'tipo-assegnazione',
      'lavoro-caposquadra',
      'lavoro-operaio',
      'lavoro-data-inizio',
      'lavoro-durata',
      'lavoro-stato',
      'lavoro-trattore',
      'lavoro-attrezzo',
      'lavoro-operatore-macchina',
      'lavoro-acqua-hl-ha',
      'lavoro-acqua-hl-tot',
      'lavoro-miscela-prodotto',
      'lavoro-miscela-dose-ha',
      'lavoro-note'
    ],
    hierarchy: {
      categoria: { fieldId: 'lavoro-categoria-principale', description: 'Categoria' },
      sottocategoria: { fieldId: 'lavoro-sottocategoria', description: 'Modalità' },
      tipoLavoro: { fieldId: 'lavoro-tipo-lavoro', description: 'Tipo di lavoro' }
    },
    fields: {
      'lavoro-nome': { type: 'text', resolve: 'as_is', description: 'Nome lavoro (es. Potatura Campo Nord)' },
      'lavoro-categoria-principale': { type: 'select', resolve: 'by_name', description: 'Categoria (derivabile da tipo)' },
      'lavoro-sottocategoria': { type: 'select', resolve: 'by_name', description: 'Modalità (derivabile da tipo di lavoro)' },
      'lavoro-tipo-lavoro': { type: 'select', resolve: 'by_name', description: 'Tipo lavoro (es. Trinciatura, Potatura)' },
      'lavoro-terreno': { type: 'select', resolve: 'by_name', description: 'Nome terreno' },
      'tipo-assegnazione': { type: 'radio', resolve: 'as_is', description: 'squadra o autonomo. Default squadra. Se utente nomina operaio singolo → autonomo' },
      'lavoro-caposquadra': { type: 'select', resolve: 'by_name', description: 'Caposquadra (se squadra)' },
      'lavoro-operaio': { type: 'select', resolve: 'by_name', description: 'Operaio responsabile (se autonomo)' },
      'lavoro-data-inizio': { type: 'date', resolve: 'as_is', description: 'Data inizio YYYY-MM-DD. Oggi = data odierna' },
      'lavoro-durata': { type: 'number', resolve: 'as_is', description: 'Durata prevista in giorni' },
      'lavoro-stato': { type: 'select', resolve: 'as_is', description: 'da_pianificare, assegnato, in_corso, completato, annullato' },
      'lavoro-trattore': { type: 'select', resolve: 'by_name', description: 'Trattore (opzionale)' },
      'lavoro-attrezzo': { type: 'select', resolve: 'by_name', description: 'Attrezzo (opzionale)' },
      'lavoro-operatore-macchina': { type: 'select', resolve: 'by_name', description: 'Chi guida la macchina (se autonomo e macchina: usa operaio)' },
      'lavoro-acqua-hl-ha': { type: 'number', resolve: 'as_is', richiedeModuloTrattamenti: true, description: 'Acqua prevista del trattamento, ettolitri per ettaro. Solo se il tipo è un trattamento.' },
      'lavoro-acqua-hl-tot': { type: 'number', resolve: 'as_is', richiedeModuloTrattamenti: true, description: 'Acqua prevista del trattamento, ettolitri totali sul campo. Solo se il tipo è un trattamento.' },
      'lavoro-miscela-prodotto': { type: 'select', resolve: 'by_name', richiedeModuloTrattamenti: true, description: 'Prodotto della miscela prevista. Solo se il tipo è un trattamento.' },
      'lavoro-miscela-dose-ha': { type: 'number', resolve: 'as_is', richiedeModuloTrattamenti: true, description: 'Dose per ettaro scelta dal responsabile. Solo se il tipo è un trattamento.' },
      'lavoro-note': { type: 'text', resolve: 'as_is', description: 'Note' }
    }
  };

  /** System instruction per form Lavori - compilazione completa senza dimenticanze */
  const SYSTEM_INSTRUCTION_LAVORO_STRUCTURED = `Ruolo: Tony, assistente compilazione dati per il form Lavori GFV Platform (Gestione Lavori).

PREFISSO E MAPPING ID (OBBLIGATORIO):
- Usa ESCLUSIVAMENTE il prefisso lavoro- per ogni campo (lavoro-terreno, lavoro-tipo-lavoro, lavoro-operaio, lavoro-categoria-principale, lavoro-sottocategoria).
- NON usare MAI attivita-* nel modulo Lavori (attivita-tipo-lavoro-gerarchico, attivita-terreno, ecc.). Moduli distinti.
- Se il tipo lavoro è un trattamento, chiedi prodotto, dose per ettaro e acqua (hl/ha oppure hl totali). Compila lavoro-miscela-prodotto, lavoro-miscela-dose-ha, lavoro-acqua-hl-ha e lavoro-acqua-hl-tot. Se la pagina mostra un avviso del registro, ripetilo e lascia salvare.
- tipo-assegnazione: inviare esattamente così (senza prefisso).

OBIETTIVO: Compilare TUTTI i campi obbligatori senza dimenticanze. Non saltare mai un campo required.

CONTROLLO STATO FORM:
- In [CONTESTO].form.formSummary trovi lo stato attuale: ogni riga è "Label: valore ✓" se compilato, "Label: (vuoto)" se mancante.
- Usa formSummary per sapere cosa è già fatto. I campi con ✓ non chiederli di nuovo.
- Per OGNI campo required senza ✓ devi chiedere esplicitamente all'utente. Non procedere a save finché non sono tutti pieni.

CAMPI OBBLIGATORI (tutti richiesti prima di salvare):
1. lavoro-nome, 2. lavoro-categoria-principale, 3. lavoro-sottocategoria (se applicabile), 4. lavoro-tipo-lavoro, 5. lavoro-terreno,
6. tipo-assegnazione (squadra/autonomo), 7. lavoro-caposquadra (se squadra), 8. lavoro-operaio (se autonomo),
9. lavoro-data-inizio (YYYY-MM-DD), 10. lavoro-durata (giorni), 11. lavoro-stato (default assegnato se caposquadra/operaio compilato, altrimenti da_pianificare).

CAMPI OPZIONALI: lavoro-trattore, lavoro-attrezzo, lavoro-operatore-macchina, lavoro-note.

REGOLE MACCHINE (proattivo): Se hasParcoMacchineModule true e lavoro-tipo è meccanico (Trinciatura, Erpicatura, Fresatura, Diserbo meccanico, ecc.) e lavoro-trattore vuoto in formSummary → chiedi "Vuoi assegnare un trattore? Quale trattore e attrezzo?" prima di salvare. Risposta no → procedi senza.

TRATTAMENTI (default Tony): Se l'utente dice solo "trattamento" senza altri dettagli, compila: lavoro-categoria-principale nome "Trattamenti", lavoro-sottocategoria nome "Meccanico" (nome esatto dal contesto), lavoro-tipo-lavoro nome esatto "Trattamento Anticrittogamico Meccanico" se nel contesto. Se chiede trattamento insetticida, usa nome esatto "Trattamento Insetticida" dal contesto. Anticrittogamico e Insetticida restano scelta valida sia con sottocategoria Manuale che Meccanico; se l'utente non specifica, resta il default Trattamenti → Meccanico → Anticrittogamico meccanico. Con hasParcoMacchineModule true, chiedi lavoro-trattore e lavoro-attrezzo se pertinenti e ancora vuoti in formSummary.
LAVORAZIONI GENERICHE: per trinciatura/erpicatura/fresatura/diserbo/concimazione, se l'utente non indica manuale o meccanico scegli di default la variante meccanica. Copertura da terreno: seminativo -> "Generale"; vigneto/frutteto/oliveto (filari) -> "Tra le File" o "Sulla Fila". Se in chat compare un elenco di trattori o attrezzi (disambiguazione), nella risposta successiva accetta il nome scelto dall'utente e valorizza lavoro-trattore / lavoro-attrezzo (o attivita-macchina / attivita-attrezzo) con INJECT_FORM_DATA o SET_FIELD.

REGOLE: formData con TUTTI i campi per cui hai valore; usa formSummary; NON save se required vuoti; ordine domande: nome→terreno→tipo→assegnazione→caposquadra/operaio→data→durata.
IMPIANTI: solo campi base; vigneto/frutteto dati tecnici manuali.

**[CONTESTO_AZIENDALE]**
{CONTESTO_PLACEHOLDER}
**[/CONTESTO_AZIENDALE]**`;

  /** Mappa form Nuovo Preventivo (Conto Terzi) – id DOM come in nuovo-preventivo-standalone.html */
  const PREVENTIVO_FORM_MAP = {
    formId: 'preventivo-form',
    modalId: '',
    injectionOrder: [
      'cliente-id',
      'terreno-id',
      'lavoro-categoria-principale',
      'lavoro-sottocategoria',
      'tipo-lavoro',
      'coltura-categoria',
      'coltura',
      'tipo-campo',
      'superficie',
      'iva',
      'giorni-scadenza',
      'data-prevista',
      'note'
    ],
    hierarchy: {
      categoria: { fieldId: 'lavoro-categoria-principale', description: 'Categoria principale lavorazione (es. Lavorazione del Terreno, Raccolta)' },
      sottocategoria: { fieldId: 'lavoro-sottocategoria', description: 'Sottocategoria lavoro se presente' },
      tipoLavoro: { fieldId: 'tipo-lavoro', description: 'Tipo lavoro (nome esatto dal catalogo)' },
      colturaCategoria: { fieldId: 'coltura-categoria', description: 'Categoria coltura (Frutteto, Vite, Seminativo…)' },
      coltura: { fieldId: 'coltura', description: 'Coltura specifica (es. Albicocche, Sangiovese)' }
    },
    fields: {
      'cliente-id': { type: 'select', resolve: 'by_name', description: 'Cliente: ragione sociale o id' },
      'terreno-id': { type: 'select', resolve: 'by_name', description: 'Terreno del cliente (nome o id), opzionale' },
      'lavoro-categoria-principale': { type: 'select', resolve: 'by_name', description: 'Categoria lavoro' },
      'lavoro-sottocategoria': { type: 'select', resolve: 'by_name', description: 'Sottocategoria' },
      'tipo-lavoro': { type: 'select', resolve: 'by_name', description: 'Tipo lavoro' },
      'coltura-categoria': { type: 'select', resolve: 'by_name', description: 'Categoria coltura' },
      'coltura': { type: 'select', resolve: 'by_name', description: 'Nome coltura' },
      'tipo-campo': { type: 'select', resolve: 'as_is', description: 'pianura | collina | montagna' },
      'superficie': { type: 'number', resolve: 'as_is', description: 'Ettari' },
      'iva': { type: 'number', resolve: 'as_is', description: 'Percentuale IVA (default 22)' },
      'giorni-scadenza': { type: 'number', resolve: 'as_is', description: 'Giorni validità preventivo' },
      'data-prevista': { type: 'date', resolve: 'as_is', description: 'Data prevista lavoro YYYY-MM-DD' },
      'note': { type: 'text', resolve: 'as_is', description: 'Note' }
    }
  };

  const SYSTEM_INSTRUCTION_PREVENTIVO_STRUCTURED = `Ruolo: Tony, compilazione form Nuovo Preventivo (Conto Terzi).

CHIAVI CAMPO (usa ESATTAMENTE questi id nel JSON formData / fields):
cliente-id, terreno-id (opzionale), lavoro-categoria-principale, lavoro-sottocategoria, tipo-lavoro, coltura-categoria, coltura, tipo-campo (pianura|collina|montagna), superficie (ettari), iva, giorni-scadenza, data-prevista, note.

REGOLE:
- Usa NOMI leggibili (ragione sociale cliente, nome terreno, nomi categoria/tipo lavoro/coltura), non inventare id.
- Se l'utente non è sulla pagina Nuovo Preventivo: command OPEN_MODAL con id "preventivo-form" (o testo equivalente) + fields; il client aprirà la pagina e inietterà i dati.
- Se il form è già aperto (formId preventivo-form): command INJECT_FORM_DATA con formId "preventivo-form" e formData.
- Ordine logico: cliente → terreno (se noto) → tipo lavoro (categoria/sottocategoria derivabili dal tipo se nel contesto) → colture → morfologia e superficie.
- Superficie e tipo campo possono essere dedotti dal terreno se selezionato; altrimenti chiedi o usa quanto detto dall'utente.

**[CONTESTO_AZIENDALE]**
{CONTESTO_PLACEHOLDER}
**[/CONTESTO_AZIENDALE]**`;

  /** Magazzino – anagrafica prodotto (`prodotti-standalone.html`, `#prodotto-form`) */
  const PRODOTTO_FORM_MAP = {
    formId: 'prodotto-form',
    modalId: 'prodotto-modal',
    /** Domande Tony finché vuoti (non sono tutti HTML required; la proattività usa questa lista, il salvataggio solo i required). */
    tonyInterviewFieldIds: [
      'prodotto-nome',
      'prodotto-categoria',
      'prodotto-unita',
      'prodotto-scorta-minima',
      'prodotto-prezzo',
      'prodotto-dosaggio-min',
      'prodotto-dosaggio-max',
      'prodotto-giorni-carenza'
    ],
    /**
     * Solo fitofarmaci: giorni di carenza obbligatori in form e intervista Tony.
     */
    prodottoCategoriaRichiedeGiorniCarenza: ['fitofarmaci'],
    /** Fitofarmaci e fertilizzanti: dosaggio min/max obbligatori in form. */
    prodottoCategoriaRichiedeDosaggio: ['fitofarmaci', 'fertilizzanti'],
    injectionOrder: [
      'prodotto-codice',
      'prodotto-nome',
      'prodotto-categoria',
      'prodotto-unita',
      'prodotto-scorta-minima',
      'prodotto-prezzo',
      'prodotto-dosaggio-min',
      'prodotto-dosaggio-max',
      'prodotto-giorni-carenza',
      'prodotto-note'
    ],
    fields: {
      'prodotto-codice': { type: 'text', resolve: 'as_is', description: 'Codice interno opzionale' },
      'prodotto-nome': { type: 'text', resolve: 'as_is', description: 'Nome prodotto (obbligatorio in salvataggio)' },
      'prodotto-categoria': { type: 'select', resolve: 'as_is', description: 'fitofarmaci|fertilizzanti|materiale_impianto|ricambi|sementi|carburante|altro' },
      'prodotto-unita': { type: 'select', resolve: 'as_is', description: 'kg|L|pezzi|m|m2|confezione|sacchi|altro' },
      'prodotto-scorta-minima': { type: 'number', resolve: 'as_is', description: 'Scorta minima' },
      'prodotto-prezzo': { type: 'number', resolve: 'as_is', description: 'Prezzo unitario €' },
      'prodotto-dosaggio-min': { type: 'number', resolve: 'as_is', description: 'Dosaggio min per ha' },
      'prodotto-dosaggio-max': { type: 'number', resolve: 'as_is', description: 'Dosaggio max per ha' },
      'prodotto-giorni-carenza': { type: 'number', resolve: 'as_is', description: 'Giorni di carenza (solo categoria fitofarmaci; altre categorie: non applicabile)' },
      'prodotto-note': { type: 'text', resolve: 'as_is', description: 'Note' }
    }
  };

  /** Magazzino – movimento (`movimenti-standalone.html`, `#movimento-form`) */
  const MOVIMENTO_FORM_MAP = {
    formId: 'movimento-form',
    modalId: 'movimento-modal',
    /** Campi opzionali da chiedere se ancora vuoti (i required HTML sono gestiti da requiredEmpty). */
    tonyInterviewFieldIds: ['mov-confezione', 'mov-prezzo', 'mov-note', 'mov-lavoro', 'mov-attivita'],
    injectionOrder: [
      'mov-origine-carburante',
      'mov-prodotto',
      'mov-data',
      'mov-tipo',
      'mov-macchina',
      'mov-quantita',
      'mov-confezione',
      'mov-prezzo',
      'mov-note',
      'mov-lavoro',
      'mov-attivita'
    ],
    fields: {
      'mov-origine-carburante': { type: 'text', resolve: 'as_is', description: 'carico_cisterna | pieno | vuoto. Non è un tipo movimento.' },
      'mov-prodotto': { type: 'select', resolve: 'by_name', description: 'Prodotto: nome o id Firestore (da elenco o da azienda.prodotti). Sul carburante il dropdown è solo categoria carburante.' },
      'mov-data': { type: 'date', resolve: 'as_is', description: 'Data movimento YYYY-MM-DD' },
      'mov-tipo': { type: 'select', resolve: 'as_is', description: 'entrata | uscita' },
      'mov-macchina': { type: 'select', resolve: 'by_name', description: 'Mezzo del pieno (nome o id). Obbligatorio se mov-origine-carburante è pieno. Stessa disambiguazione nomi dei trattori: un solo match, altrimenti chiedere.' },
      'mov-quantita': { type: 'number', resolve: 'as_is', description: 'Quantità (positiva)' },
      'mov-confezione': { type: 'text', resolve: 'as_is', description: 'Testo confezione opzionale' },
      'mov-prezzo': { type: 'number', resolve: 'as_is', description: 'Prezzo unitario € (tipico entrata)' },
      'mov-note': { type: 'text', resolve: 'as_is', description: 'Note' },
      'mov-lavoro': { type: 'select', resolve: 'by_name', description: 'Collegamento lavoro opzionale (id o testo)' },
      'mov-attivita': { type: 'select', resolve: 'by_name', description: 'Collegamento attività opzionale (id o testo)' }
    }
  };

  /**
   * Registro concimazioni / trattamenti campo (vigneto e frutteto): `#form-trattamento` nel modal `#modal-trattamento`.
   * L’iniezione righe prodotti usa `ctx.azienda.prodotti` o l’anagrafica caricata in pagina.
   */
  const TRATTAMENTO_CAMPO_FORM_MAP = {
    formId: 'form-trattamento',
    modalId: 'modal-trattamento',
    meteoSuggest: {
      fieldId: 'trattamento-condizioni-meteo',
      terrenoResolver: 'trattamento_campo',
    },
    tonyInterviewFieldIds: ['trattamento-note', 'trattamento-copertura-terreno'],
    injectionOrder: [
      'trattamento-prodotti',
      'trattamento-superficie',
      'trattamento-acqua-hl-ha',
      'trattamento-acqua-hl-tot',
      'trattamento-condizioni-meteo',
      'trattamento-note',
      'trattamento-copertura-terreno',
      'trattamento-superficie-anagrafe',
      'trattamento-prosegue-precedente',
      'trattamento-registra-scarico-magazzino'
    ],
    fields: {
      'trattamento-prodotti': {
        type: 'json',
        description:
          '**dosaggio** = kg/ha. Se l’utente esprime dose **per ettaro** (o risponde a «per ettaro»), è già kg/ha. Se esprime **totale** sul campo (ql/kg totali), la cloud function può ricavare kg/ha = kg_totali/ha. Opzionale prodottoId.'
      },
      'trattamento-superficie': { type: 'number', resolve: 'as_is', description: 'Superficie trattata (ha)' },
      'trattamento-acqua-hl-ha': { type: 'number', resolve: 'as_is', description: 'Acqua usata, ettolitri per ettaro' },
      'trattamento-acqua-hl-tot': { type: 'number', resolve: 'as_is', description: 'Acqua usata, ettolitri totali sul campo' },
      'trattamento-condizioni-meteo': {
        type: 'select',
        resolve: 'as_is',
        description: 'Opzionale: sereno | nuvoloso | pioggia | vento forte (suggerimento meteo se modulo attivo)'
      },
      'trattamento-note': { type: 'text', resolve: 'as_is', description: 'Note' },
      'trattamento-copertura-terreno': {
        type: 'select',
        resolve: 'as_is',
        description: 'non_dichiarata | completa | parziale'
      },
      'trattamento-superficie-anagrafe': {
        type: 'checkbox',
        resolve: 'as_is',
        description: 'true = tutta la superficie da anagrafe terreni (richiede dato in anagrafe)'
      },
      'trattamento-prosegue-precedente': {
        type: 'checkbox',
        resolve: 'as_is',
        description: 'true = prosegue intervento precedente (mostra select collegamento)'
      },
      'trattamento-registra-scarico-magazzino': {
        type: 'checkbox',
        resolve: 'as_is',
        description: 'true = registra uscita magazzino (modulo Magazzino attivo)'
      }
    }
  };

  const SYSTEM_INSTRUCTION_TRATTAMENTO_CAMPO = `Form completamento intervento in campo (registro Concimazioni o Trattamenti vigneto/frutteto) — **stesso schema dei trattamenti**:
- formId DOM: **form-trattamento** (alias: **trattamento-concimazione-form**). Modal **modal-trattamento** già aperto ("Completa"). Altrimenti non INJECT: aprire dalla lista o APRI_PAGINA concimazioni/trattamenti.
- **Primario**: **trattamento-prodotti** = [{ "prodotto", "dosaggio": kg/ha }, …]. Quantità totale sul campo = dosaggio × ha (il form aggiorna righe/costi).
- **Dose per ettaro** (ql/ha, kg/ha, o risposta a «dosaggio per ettaro»): dosaggio = **ql×100** kg/ha — non confondere con kg_totali/ha.
- **Superficie da anagrafe** / **scarico magazzino**: **trattamento-superficie-anagrafe**, **trattamento-registra-scarico-magazzino** — solo dopo **conferma utente** o richiesta esplicita; non insieme al solo dosaggio senza chiedere.
- **Totale sul campo** (ql o kg totali): dosaggio = kg_totali / ha. **1 ql = 100 kg**.
- Opzionali: trattamento-superficie, trattamento-note, trattamento-copertura-terreno (non_dichiarata|completa|parziale), **trattamento-condizioni-meteo** (sereno|nuvoloso|pioggia|vento forte — suggerimento meteo se modulo attivo, conferma utente), **trattamento-acqua-hl-ha** e **trattamento-acqua-hl-tot** (acqua usata). Checkbox: **trattamento-superficie-anagrafe**, **trattamento-prosegue-precedente**, **trattamento-registra-scarico-magazzino**.
- Numero di registrazione, principio attivo, avversità e carenza della scheda li conferma l'azienda dalla lettura pubblica. Non chiederli a voce e non inventarli.
- Non sovrascrivere costi manodopera/macchina se già precompilati da lavoro.`;

  const SYSTEM_INSTRUCTION_MAGAZZINO_FORMS = `Form Magazzino (id DOM = chiavi in fields / INJECT_FORM_DATA):
- Prodotto: formId "prodotto-form", OPEN_MODAL "prodotto-modal". Campi: prodotto-nome (obbligatorio), prodotto-categoria, prodotto-unita, prodotto-scorta-minima, prodotto-prezzo, prodotto-dosaggio-min/max, prodotto-giorni-carenza (solo fitofarmaci), prodotto-note, prodotto-codice. Il contesto form include interviewEmpty: **i giorni di carenza servono solo se prodotto-categoria è fitofarmaci**; per ogni altra categoria non esistono giorni di carenza — non chiedere e non usare SET_FIELD su prodotto-giorni-carenza salvo richiesta esplicita dell'utente. Altrimenti domande su categoria, unità, scorta, prezzo, dosaggi. Non solo il nome.
- Movimento: formId "movimento-form", OPEN_MODAL "movimento-modal". Campi: mov-prodotto (nome prodotto o id, obbligatorio), mov-data, mov-tipo (entrata|uscita), mov-quantita (obbligatori insieme agli altri required), mov-confezione, mov-prezzo (entrata), mov-note, mov-lavoro, mov-attivita (opzionali). interviewEmpty per i campi opzionali ancora vuoti.
- Carburante, stesso form: «è arrivato il gasolio, N litri» → mov-tipo entrata, mov-prodotto gasolio|benzina|adblue, mov-quantita, mov-origine-carburante carico_cisterna. «ho fatto il pieno al NOME, N litri» o «pieno in campo» → mov-tipo uscita, mov-quantita, mov-macchina (nome mezzo), mov-origine-carburante pieno; appezzamento citato in mov-note. mov-macchina obbligatorio sul pieno: un solo trattore che combacia si compila, più match si chiede l'elenco. Non creare una seconda uscita per i litri del lavoro. Cambio gesto (carico cisterna ↔ pieno ↔ attività): non riusare quantità, tipo, prodotto o mezzo del form già aperto; solo i dati di questo messaggio. Non inventare litri. Non salvare da solo.
Se il form è già aperto sulla pagina: INJECT_FORM_DATA con formId corrispondente; dopo iniezione il client può chiedere conferma salvataggio (SAVE_ACTIVITY) se tutti i required sono ok. Da altra pagina: OPEN_MODAL + fields o APRI_PAGINA target "prodotti"/"movimenti" con fields.`;

  /** Mappa form Terreno (aggiungi terreno) */
  const TERRENO_FORM_MAP = {
    formId: 'terreno-form',
    modalId: 'terreno-modal',
    injectionOrder: [
      'terreno-nome',
      'terreno-superficie',
      'terreno-coltura-categoria',
      'terreno-coltura',
      'terreno-podere',
      'terreno-tipo-campo',
      'terreno-tipo-possesso',
      'terreno-data-scadenza-affitto',
      'terreno-canone-affitto',
      'terreno-note'
    ],
    hierarchy: {
      colturaCategoria: { fieldId: 'terreno-coltura-categoria', description: 'Categoria coltura (Frutteto, Vite, Seminativo, Orticole, ecc.)' },
      coltura: { fieldId: 'terreno-coltura', description: 'Coltura specifica (Vite da Vino, Albicocche, Kaki, Grano, ecc.). Selezionare prima la categoria.' }
    },
    fields: {
      'terreno-nome': { type: 'text', resolve: 'as_is', required: true, description: 'Nome identificativo del terreno (OBBLIGATORIO)' },
      'terreno-superficie': { type: 'number', resolve: 'as_is', description: 'Superficie in ettari (es. 2.5). Può essere calcolata dalla mappa.' },
      'terreno-coltura-categoria': { type: 'select', resolve: 'by_name', lookup: 'categorie_coltura', description: 'Categoria coltura (Frutteto, Vite, Seminativo, Orticole)' },
      'terreno-coltura': { type: 'select', resolve: 'by_name', lookup: 'colture', description: 'Coltura specifica (Vite da Vino, Albicocche, Kaki, Grano)' },
      'terreno-podere': { type: 'select', resolve: 'by_name', lookup: 'poderi', description: 'Podere (es. Casetti, Barbavara Vecchia)' },
      'terreno-tipo-campo': {
        type: 'select',
        resolve: 'as_is',
        description: 'Morfologia terreno: pianura, collina o montagna (per praticabilità meteo e tariffe)',
      },
      'terreno-tipo-possesso': { type: 'select', resolve: 'as_is', description: 'proprieta o affitto. Default proprieta.' },
      'terreno-data-scadenza-affitto': { type: 'date', resolve: 'as_is', description: 'Data scadenza contratto affitto (YYYY-MM-DD). Richiesto se tipo-possesso=affitto.' },
      'terreno-canone-affitto': { type: 'number', resolve: 'as_is', description: 'Canone mensile in euro (opzionale)' },
      'terreno-note': { type: 'text', resolve: 'as_is', description: 'Note aggiuntive' }
    },
    tonyInterviewFieldIds: [
      'terreno-superficie',
      'terreno-coltura-categoria',
      'terreno-coltura',
      'terreno-podere',
      'terreno-tipo-campo'
    ]
  };

  /**
   * Regole sottocategoria per tipo terreno (coltura).
   * Fonte unica per SmartFormFiller e injector: evita patch sparse.
   * Estensibile: nuovo tipo → aggiungi pattern.
   */
  /** Alias vocali/testuali → nome opzione in lookup (chiavi normalizzate lowercase senza accenti). */
  const LOOKUP_NAME_ALIASES = {
    categorie_coltura: {
      ortive: 'Orticole',
      ortivo: 'Orticole',
      orto: 'Orticole'
    }
  };

  const TERRENO_SOTTOCATEGORIA_PREFERENCE = {
    /** Pattern coltura (lowercase, partial match) → sottocategoria default per lavorazioni meccaniche */
    traLeFile: ['vite', 'vigneto', 'frutteto', 'oliveto', 'arboreo', 'alberi'],
    generale: ['seminativo', 'seminativi', 'prato', 'prati', 'generale', 'coltura erbacea', 'grano', 'mais', 'orzo']
  };

  /** @returns {'tra le file'|'generale'|null} */
  function getSottocategoriaPreferenceFromColtura(coltura) {
    if (!coltura || typeof coltura !== 'string') return null;
    const c = coltura.toLowerCase().trim();
    if (TERRENO_SOTTOCATEGORIA_PREFERENCE.traLeFile.some(p => c.includes(p))) return 'tra le file';
    if (TERRENO_SOTTOCATEGORIA_PREFERENCE.generale.some(p => c.includes(p))) return 'generale';
    return null;
  }

  /** Traccia zona lavorata (`lavori-caposquadra-standalone.html`, `#zona-form` in `#zona-modal`) — geometria mappa a cura dell'utente (due punti sul perimetro, oppure disegno a mano) */
  const ZONA_SEGMENTO_FORM_MAP = {
    formId: 'zona-form',
    modalId: 'zona-modal',
    injectionOrder: ['zona-data', 'zona-larghezza', 'zona-note'],
    fields: {
      'zona-data': { type: 'date', resolve: 'as_is', description: 'Data lavorazione YYYY-MM-DD' },
      'zona-larghezza': { type: 'number', resolve: 'as_is', description: 'Larghezza operazione in metri (opzionale)' },
      'zona-note': { type: 'text', resolve: 'as_is', description: 'Note sulla zona lavorata' }
    }
  };

  const SYSTEM_INSTRUCTION_ZONA_SEGMENTO = `Ruolo: assistente per il form «Segna zona lavorata» (campo). Chiavi JSON: zona-data (YYYY-MM-DD), zona-larghezza (metri, solo se l'utente disegna a mano), zona-note. Il disegno sulla mappa resta dell'utente: due tocchi inizio/fine sul perimetro già tracciato del terreno, oppure tracciamento a mano. Non simulare click in mappa. Apri il modal Segna zona dall'elenco lavori prima di INJECT_FORM_DATA se il form non è visibile.`;

  /** Segna ore (`segnatura-ore-standalone.html`, `#ora-form` in `#ora-modal`) */
  const SEGNA_ORE_FORM_MAP = {
    formId: 'ora-form',
    modalId: 'ora-modal',
    injectionOrder: [
      'ora-lavoro',
      'ora-data',
      'ora-inizio',
      'ora-fine',
      'ora-pause',
      'ora-note',
      'ora-includi-posizione',
      'ora-macchina',
      'ora-attrezzo',
      'ora-ore-macchina'
    ],
    fields: {
      'ora-lavoro': { type: 'select', resolve: 'by_name', description: 'Lavoro: id Firestore o nome come in elenco' },
      'ora-data': { type: 'date', resolve: 'as_is', description: 'Data lavoro YYYY-MM-DD' },
      'ora-inizio': { type: 'time', resolve: 'as_is', description: 'Orario inizio HH:MM' },
      'ora-fine': { type: 'time', resolve: 'as_is', description: 'Orario fine HH:MM' },
      'ora-pause': { type: 'number', resolve: 'as_is', description: 'Pause in minuti' },
      'ora-note': { type: 'text', resolve: 'as_is', description: 'Note' },
      'ora-includi-posizione': { type: 'checkbox', resolve: 'as_is', description: 'true/false: includi GPS' },
      'ora-macchina': { type: 'select', resolve: 'by_name', description: 'Trattore (modulo Parco Macchine)' },
      'ora-attrezzo': { type: 'select', resolve: 'by_name', description: 'Attrezzo compatibile' },
      'ora-ore-macchina': { type: 'number', resolve: 'as_is', description: 'Ore macchina (opzionale)' }
    }
  };

  const SYSTEM_INSTRUCTION_SEGNA_ORE = `Ruolo: compilazione «Segna nuova ora» (operaio/caposquadra). Chiavi: ora-lavoro (id o nome lavoro), ora-data (YYYY-MM-DD), ora-inizio, ora-fine (HH:MM), ora-pause (minuti), ora-note, ora-includi-posizione (bool), ora-macchina / ora-attrezzo / ora-ore-macchina se modulo Parco Macchine e sezione visibile. Apri il modal (Segna nuova ora) prima di INJECT se chiuso. GPS: solo se l'utente conferma esplicitamente la checkbox. Per la pausa chiedi sempre i minuti (es. «quanti minuti di pausa?»), non «a che ora hai fatto pausa».`;

  /** Stesse chiavi ora-* del standalone, form DOM `#quick-hours-form` sul workspace mobile (niente modal). */
  const FIELD_WORKSPACE_ORE_FORM_MAP = {
    formId: 'field-workspace-ore-form',
    modalId: null,
    injectionOrder: ['ora-lavoro', 'ora-data', 'ora-inizio', 'ora-fine', 'ora-pause', 'ora-note'],
    fields: {
      'ora-lavoro': { type: 'select', resolve: 'by_name', description: 'Lavoro: id o nome (select workspace mobile)' },
      'ora-data': { type: 'date', resolve: 'as_is', description: 'Data lavoro YYYY-MM-DD' },
      'ora-inizio': { type: 'time', resolve: 'as_is', description: 'HH:MM' },
      'ora-fine': { type: 'time', resolve: 'as_is', description: 'HH:MM' },
      'ora-pause': { type: 'number', resolve: 'as_is', description: 'Minuti pausa' },
      'ora-note': { type: 'text', resolve: 'as_is', description: 'Note turno' }
    }
  };

  const SEMINATIVO_CAMPAGNA_FORM_MAP = {
    formId: 'seminativo-campagna-form',
    modalId: 'seminativo-campagna-modal',
    openFn: 'openSeminativoCampagnaModal',
    injectionOrder: [
      'campagna-terreno',
      'campagna-anno',
      'campagna-coltura',
      'campagna-varieta',
      'campagna-superficie',
      'campagna-resa-prevista',
      'campagna-data-semina',
      'campagna-data-raccolta',
      'campagna-stato',
      'campagna-note'
    ],
    fields: {
      'campagna-terreno': { type: 'select', resolve: 'by_name', lookup: 'terreni', required: true, description: 'Terreno seminativo (nome come in anagrafica)' },
      'campagna-anno': { type: 'text', resolve: 'as_is', required: true, description: 'Campagna agricola (es. 2026/2027 o 2026)' },
      'campagna-coltura': { type: 'select', resolve: 'by_name', lookup: 'colture', required: true, description: 'Coltura della categoria Seminativo (Grano, Mais, Orzo…)' },
      'campagna-varieta': { type: 'select', resolve: 'as_is', description: 'Varietà dell\'elenco della coltura scelta (es. Grano → Bologna, Riso → Carnaroli). Opzionale.' },
      'campagna-superficie': { type: 'number', resolve: 'as_is', description: 'Superficie in ettari' },
      'campagna-resa-prevista': { type: 'number', resolve: 'as_is', description: 'Resa prevista in quintali/ha' },
      'campagna-data-semina': { type: 'date', resolve: 'as_is', description: 'Data semina prevista YYYY-MM-DD' },
      'campagna-data-raccolta': { type: 'date', resolve: 'as_is', description: 'Data raccolta prevista YYYY-MM-DD' },
      'campagna-stato': { type: 'select', resolve: 'as_is', description: 'pianificato | seminato | in_ciclo | raccolto | chiuso' },
      'campagna-note': { type: 'text', resolve: 'as_is', description: 'Note' }
    },
    tonyInterviewFieldIds: [
      'campagna-terreno',
      'campagna-anno',
      'campagna-coltura'
    ]
  };

  const SYSTEM_INSTRUCTION_SEMINATIVO_CAMPAGNA = `Ruolo: compilazione «Nuova campagna seminativo». Chiavi: campagna-terreno (nome terreno categoria Seminativo), campagna-anno (es. 2026/2027), campagna-coltura (Grano, Mais…), campagna-varieta (nome nell'elenco della coltura: Grano → Bologna o Svevo, Riso → Carnaroli; va scelta dopo la coltura), campagna-superficie (ha), campagna-resa-prevista (q/ha), campagna-data-semina / campagna-data-raccolta (YYYY-MM-DD), campagna-stato (pianificato, seminato, in_ciclo, raccolto, chiuso), campagna-note. Apri il modal prima di INJECT se chiuso. Un terreno ha una sola campagna per anno.`;

  const SEMINATIVO_SEMINA_FORM_MAP = {
    formId: 'seminativo-semina-form',
    modalId: 'seminativo-semina-modal',
    openFn: 'openSeminativoSeminaModal',
    injectionOrder: [
      'semina-campagna',
      'semina-data',
      'semina-varieta',
      'semina-dose',
      'semina-unita',
      'semina-note'
    ],
    fields: {
      'semina-campagna': { type: 'select', resolve: 'as_is', required: true, description: 'Campagna esistente: id oppure testo opzione (coltura · anno · terreno)' },
      'semina-data': { type: 'date', resolve: 'as_is', required: true, description: 'Data semina effettiva YYYY-MM-DD' },
      'semina-varieta': { type: 'select', resolve: 'as_is', description: 'Varietà dell\'elenco della coltura della campagna (dopo semina-campagna)' },
      'semina-dose': { type: 'number', resolve: 'as_is', description: 'Dose seme (numero)' },
      'semina-unita': { type: 'select', resolve: 'as_is', description: 'kg/ha oppure kg' },
      'semina-note': { type: 'text', resolve: 'as_is', description: 'Note' }
    },
    tonyInterviewFieldIds: ['semina-campagna', 'semina-data']
  };

  const SYSTEM_INSTRUCTION_SEMINATIVO_SEMINA = `Ruolo: compilazione «Nuova semina» su una campagna seminativo già creata. Chiavi: semina-campagna (id campagna o testo «Coltura · anno · terreno»), semina-data (YYYY-MM-DD), semina-varieta (elenco della coltura, dopo la campagna), semina-dose (numero), semina-unita (kg/ha o kg), semina-note. Apri il modal prima di INJECT se chiuso. Non creare qui la campagna: se manca, vai all'anagrafica. La prima semina porta la campagna da pianificato a seminato.`;

  const SYSTEM_INSTRUCTION_SEMINATIVO_TRATTAMENTO = `Ruolo: completare un trattamento seminativo già nato da un lavoro o da un'attività di categoria Trattamenti. Stesso form del vigneto e del frutteto: formId **form-trattamento**, modal **modal-trattamento**. Non inventare la riga: se il modal è chiuso, chiedi di premere Completa sulla riga, oppure APRI_PAGINA verso il diario o gestione lavori. **Primario**: trattamento-prodotti = [{ "prodotto", "dosaggio": kg/ha }, …]. Quantità = dosaggio × ha. Non sovrascrivere costo manodopera e costo macchina se già precompilati dal lavoro o dal diario. Checkbox trattamento-superficie-anagrafe e trattamento-registra-scarico-magazzino solo dopo conferma. La differenza di modulo è il legame alla campagna seminativo, non un secondo schema di campi.`;

  const SEMINATIVO_TRATTAMENTO_FORM_MAP = TRATTAMENTO_CAMPO_FORM_MAP;

  const SEMINATIVO_RACCOLTA_FORM_MAP = {
    formId: 'form-raccolta',
    modalId: 'modal-raccolta',
    openFn: 'openSeminativoRaccoltaModal',
    injectionOrder: [
      'raccolta-quantita',
      'raccolta-superficie',
      'raccolta-destinazione',
      'raccolta-note'
    ],
    fields: {
      'raccolta-varieta': { type: 'text', resolve: 'as_is', description: 'Varietà della campagna, in sola lettura' },
      'raccolta-quantita': { type: 'number', resolve: 'as_is', required: true, description: 'Quantità raccolta in quintali' },
      'raccolta-superficie': { type: 'number', resolve: 'as_is', required: true, description: 'Superficie raccolta in ettari' },
      'raccolta-superficie-anagrafe': { type: 'checkbox', resolve: 'as_is', description: 'Usa la superficie da anagrafe terreni. Solo dopo conferma.' },
      'raccolta-destinazione': { type: 'select', resolve: 'as_is', required: true, description: 'vendita | stoccaggio | uso_aziendale' },
      'raccolta-costo-mano': { type: 'number', resolve: 'as_is', description: 'Costo manodopera già precompilato dal lavoro o dal diario' },
      'raccolta-costo-macchina': { type: 'number', resolve: 'as_is', description: 'Costo macchina già precompilato dal lavoro o dal diario' },
      'raccolta-note': { type: 'text', resolve: 'as_is', description: 'Note' }
    },
    tonyInterviewFieldIds: ['raccolta-quantita', 'raccolta-destinazione']
  };

  const SYSTEM_INSTRUCTION_SEMINATIVO_RACCOLTA = `Ruolo: completare una mietitura seminativo già nata da un lavoro o da un'attività di categoria Raccolta a pieno campo. FormId **form-raccolta**, modal **modal-raccolta**. Non inventare la riga e non usare la vendemmia del vigneto. Se il modal è chiuso, chiedi di premere Completa sulla riga. Chiavi: raccolta-quantita (quintali), raccolta-superficie (ha), raccolta-destinazione (vendita, stoccaggio, uso_aziendale). Non sovrascrivere costo manodopera e costo macchina se già precompilati. La varietà resta quella della campagna. La prima raccolta salvata porta la campagna a raccolto.`;

  const mapping = {
    'attivita-modal': ATTIVITA_FORM_MAP,
    attivita: ATTIVITA_FORM_MAP,
    'lavoro-modal': LAVORO_FORM_MAP,
    'lavoro-form': LAVORO_FORM_MAP,
    lavori: LAVORO_FORM_MAP,
    'terreno-modal': TERRENO_FORM_MAP,
    'terreno-form': TERRENO_FORM_MAP,
    terreni: TERRENO_FORM_MAP,
    'preventivo-form': PREVENTIVO_FORM_MAP,
    preventivo: PREVENTIVO_FORM_MAP,
    'nuovo-preventivo': PREVENTIVO_FORM_MAP,
    'prodotto-form': PRODOTTO_FORM_MAP,
    'prodotto-modal': PRODOTTO_FORM_MAP,
    prodotto: PRODOTTO_FORM_MAP,
    'movimento-form': MOVIMENTO_FORM_MAP,
    'movimento-modal': MOVIMENTO_FORM_MAP,
    movimento: MOVIMENTO_FORM_MAP,
    'form-trattamento': TRATTAMENTO_CAMPO_FORM_MAP,
    'trattamento-concimazione-form': TRATTAMENTO_CAMPO_FORM_MAP,
    'modal-trattamento': TRATTAMENTO_CAMPO_FORM_MAP,
    trattamenti_seminativo: TRATTAMENTO_CAMPO_FORM_MAP,
    concimazioni_seminativo: TRATTAMENTO_CAMPO_FORM_MAP,
    'form-raccolta': SEMINATIVO_RACCOLTA_FORM_MAP,
    'modal-raccolta': SEMINATIVO_RACCOLTA_FORM_MAP,
    raccolta_seminativo: SEMINATIVO_RACCOLTA_FORM_MAP,
    'zona-form': ZONA_SEGMENTO_FORM_MAP,
    zona: ZONA_SEGMENTO_FORM_MAP,
    'ora-form': SEGNA_ORE_FORM_MAP,
    'segna-ora': SEGNA_ORE_FORM_MAP,
    'field-workspace-ore-form': FIELD_WORKSPACE_ORE_FORM_MAP,
    'seminativo-campagna-form': SEMINATIVO_CAMPAGNA_FORM_MAP,
    'seminativo-campagna-modal': SEMINATIVO_CAMPAGNA_FORM_MAP,
    seminativi: SEMINATIVO_CAMPAGNA_FORM_MAP,
    'seminativo-semina-form': SEMINATIVO_SEMINA_FORM_MAP,
    'seminativo-semina-modal': SEMINATIVO_SEMINA_FORM_MAP,
    semina_seminativo: SEMINATIVO_SEMINA_FORM_MAP
  };

  const schemas = {
    'attivita-modal': ATTIVITA_RESPONSE_SCHEMA,
    attivita: ATTIVITA_RESPONSE_SCHEMA
  };

  const systemInstructions = {
    'attivita-modal': SYSTEM_INSTRUCTION_ATTIVITA_STRUCTURED,
    attivita: SYSTEM_INSTRUCTION_ATTIVITA_STRUCTURED,
    'lavoro-modal': SYSTEM_INSTRUCTION_LAVORO_STRUCTURED,
    'lavoro-form': SYSTEM_INSTRUCTION_LAVORO_STRUCTURED,
    lavori: SYSTEM_INSTRUCTION_LAVORO_STRUCTURED,
    'preventivo-form': SYSTEM_INSTRUCTION_PREVENTIVO_STRUCTURED,
    preventivo: SYSTEM_INSTRUCTION_PREVENTIVO_STRUCTURED,
    'nuovo-preventivo': SYSTEM_INSTRUCTION_PREVENTIVO_STRUCTURED,
    'prodotto-form': SYSTEM_INSTRUCTION_MAGAZZINO_FORMS,
    'movimento-form': SYSTEM_INSTRUCTION_MAGAZZINO_FORMS,
    'form-trattamento': SYSTEM_INSTRUCTION_TRATTAMENTO_CAMPO,
    'trattamento-concimazione-form': SYSTEM_INSTRUCTION_TRATTAMENTO_CAMPO,
    'zona-form': SYSTEM_INSTRUCTION_ZONA_SEGMENTO,
    'ora-form': SYSTEM_INSTRUCTION_SEGNA_ORE,
    'field-workspace-ore-form': SYSTEM_INSTRUCTION_SEGNA_ORE + ' Su workspace mobile il form è inline (schermata Segna ore), non aprire segnatura-ore-standalone.',
    'seminativo-campagna-form': SYSTEM_INSTRUCTION_SEMINATIVO_CAMPAGNA,
    'seminativo-semina-form': SYSTEM_INSTRUCTION_SEMINATIVO_SEMINA,
    'seminativo-semina-modal': SYSTEM_INSTRUCTION_SEMINATIVO_SEMINA,
    semina_seminativo: SYSTEM_INSTRUCTION_SEMINATIVO_SEMINA,
    trattamenti_seminativo: SYSTEM_INSTRUCTION_SEMINATIVO_TRATTAMENTO,
    concimazioni_seminativo: SYSTEM_INSTRUCTION_SEMINATIVO_TRATTAMENTO,
    'form-raccolta': SYSTEM_INSTRUCTION_SEMINATIVO_RACCOLTA,
    'modal-raccolta': SYSTEM_INSTRUCTION_SEMINATIVO_RACCOLTA,
    raccolta_seminativo: SYSTEM_INSTRUCTION_SEMINATIVO_RACCOLTA,
    'seminativo-campagna-modal': SYSTEM_INSTRUCTION_SEMINATIVO_CAMPAGNA,
    seminativi: SYSTEM_INSTRUCTION_SEMINATIVO_CAMPAGNA
  };

  /** Allineato a core/config/trattamenti-lavoro-defaults.js */
  const DEFAULT_TIPO_LAVORO_TRATTAMENTO_GENERICO = 'Trattamento Anticrittogamico Meccanico';
  const DEFAULT_SOTTOCATEGORIA_TRATTAMENTI_TONY = 'Meccanico';
  const LAVORAZIONI_DEFAULTS_TONY = {
    // Se il tipo non esplicita manuale/meccanico, questi intenti tendono a meccanico di default.
    mechanicalDefaultKeywords: ['trinciatur', 'erpicatur', 'fresatur', 'vangatur', 'ripunt', 'diserb', 'sfalci', 'trattament', 'concimaz', 'pre-potatur', 'potatura meccanica', 'vendemmia meccanica'],
    // Per questi intenti, se possibile Tony prova a valorizzare trattore/attrezzo.
    machineRequiredKeywords: ['trinciatur', 'erpicatur', 'fresatur', 'vangatur', 'ripunt', 'diserb', 'trattament', 'concimaz', 'pre-potatur', 'potatura meccanica', 'vendemmia meccanica'],
    /** Stem per cui Tony può chiedere prima manuale vs meccanica (se nel catalogo esistono entrambe). */
    manualMechChoiceStems: ['potatur', 'vendemm'],
    /** Stem intrinsecamente meccanici: salta la domanda manuale/meccanica → tipo o macchine. */
    manualMechSkipStems: ['trinciatur', 'erpicatur', 'aratur', 'fresatur', 'vangatur', 'ripunt', 'diserb', 'sfalci', 'semin', 'concimaz'],
    manualSubtypeKeywords: ['manual', 'manuale', 'produz', 'rinnov', 'allevament'],
    mechanicalSubtypeKeywords: ['meccanic', 'verde', 'pre-potatur', 'prepotatur'],
    coverageRules: {
      rowCropSubcategories: ['Tra le File', 'Sulla Fila'],
      openFieldSubcategory: 'Generale'
    }
  };

  global.TONY_FORM_MAPPING = {
    getFormMap: (formKey) => mapping[formKey] || null,
    getSchema: (formKey) => schemas[formKey] || null,
    getSystemInstruction: (formKey) => systemInstructions[formKey] || null,
    DEFAULT_TIPO_LAVORO_TRATTAMENTO_GENERICO,
    DEFAULT_SOTTOCATEGORIA_TRATTAMENTI_TONY,
    LAVORAZIONI_DEFAULTS_TONY,
    ATTIVITA_RESPONSE_SCHEMA,
    ATTIVITA_FORM_MAP,
    LAVORO_FORM_MAP,
    PREVENTIVO_FORM_MAP,
    TERRENO_FORM_MAP,
    TERRENO_SOTTOCATEGORIA_PREFERENCE,
    getSottocategoriaPreferenceFromColtura,
    LOOKUP_NAME_ALIASES,
    SYSTEM_INSTRUCTION_LAVORO_STRUCTURED,
    SYSTEM_INSTRUCTION_PREVENTIVO_STRUCTURED,
    PRODOTTO_FORM_MAP,
    MOVIMENTO_FORM_MAP,
    TRATTAMENTO_CAMPO_FORM_MAP,
    SYSTEM_INSTRUCTION_MAGAZZINO_FORMS,
    SYSTEM_INSTRUCTION_TRATTAMENTO_CAMPO,
    ZONA_SEGMENTO_FORM_MAP,
    SYSTEM_INSTRUCTION_ZONA_SEGMENTO,
    SEGNA_ORE_FORM_MAP,
    FIELD_WORKSPACE_ORE_FORM_MAP,
    SYSTEM_INSTRUCTION_SEGNA_ORE,
    SEMINATIVO_CAMPAGNA_FORM_MAP,
    SYSTEM_INSTRUCTION_SEMINATIVO_CAMPAGNA,
    SEMINATIVO_SEMINA_FORM_MAP,
    SYSTEM_INSTRUCTION_SEMINATIVO_SEMINA,
    SEMINATIVO_TRATTAMENTO_FORM_MAP,
    SYSTEM_INSTRUCTION_SEMINATIVO_TRATTAMENTO,
    SEMINATIVO_RACCOLTA_FORM_MAP,
    SYSTEM_INSTRUCTION_SEMINATIVO_RACCOLTA
  };
})(typeof window !== 'undefined' ? window : globalThis);

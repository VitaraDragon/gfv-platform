/**
 * Sospensione operativa di un lavoro (maltempo / guasto / altro).
 * Distinta dallo standby assenza (`in_standby`, campi `standby*`).
 *
 * Stati sospendibili: allineati al Caposquadra (`isLavoroStatoSospendibile`:
 * assegnato | in_corso | attivo). `attivo` è incluso perché il Capo lo tratta
 * come sospendibile e le rules del manager non lo vietano. Il service storico
 * accettava solo assegnato | in_corso.
 * Esclusi: da_pianificare (non è un segmento già in campo), sospeso,
 * in_standby, completato, completato_da_approvare, annullato.
 *
 * UX motivo «Altro»: la nota è obbligatoria (niente conferma extra).
 * Maltempo e Guasto: la nota è facoltativa e, se c'è, viene concatenata.
 *
 * @module core/services/lavoro-sospensione
 */

/** @type {readonly ['assegnato', 'in_corso', 'attivo']} */
export const STATI_LAVORO_SOSPENDIBILI = Object.freeze(['assegnato', 'in_corso', 'attivo']);

/**
 * @param {string|null|undefined} stato
 * @returns {boolean}
 */
export function isLavoroStatoSospendibile(stato) {
  const s = String(stato || 'assegnato').trim();
  return STATI_LAVORO_SOSPENDIBILI.includes(s);
}

/**
 * @param {string} motivo maltempo | guasto | altro
 * @param {string} [note]
 * @returns {string} Causa pronta per `sospensioneCausa`, oppure '' se non valida
 */
export function formatSospensioneCausa(motivo, note) {
  const key = String(motivo || '').trim().toLowerCase();
  const nota = String(note || '').trim();
  if (key === 'maltempo') return nota ? `Maltempo: ${nota}` : 'Maltempo';
  if (key === 'guasto') return nota ? `Guasto: ${nota}` : 'Guasto';
  if (key === 'altro') return nota ? `Altro: ${nota}` : '';
  return '';
}

/**
 * @param {string} motivo
 * @param {string} [note]
 * @returns {{ ok: boolean, error: string, causa: string }}
 */
export function validateSospensioneInput(motivo, note) {
  const key = String(motivo || '').trim().toLowerCase();
  const nota = String(note || '').trim();
  if (!key) {
    return {
      ok: false,
      error: 'Seleziona il motivo della sospensione (maltempo, guasto o altro).',
      causa: ''
    };
  }
  if (key === 'altro' && !nota) {
    return {
      ok: false,
      error: 'Per il motivo Altro scrivi una nota.',
      causa: ''
    };
  }
  const causa = formatSospensioneCausa(key, nota);
  if (!causa) {
    return { ok: false, error: 'Motivo di sospensione non valido.', causa: '' };
  }
  return { ok: true, error: '', causa };
}

/**
 * Ricostruisce motivo/nota da una `sospensioneCausa` già salvata.
 * Il testo libero del Caposquadra (prompt) resta in nota, motivo «altro»,
 * senza riscriverlo finché l'utente non cambia i campi.
 * @param {string} causa
 * @returns {{ motivo: string, note: string }}
 */
export function parseSospensioneCausa(causa) {
  const raw = String(causa || '').trim();
  if (!raw) return { motivo: '', note: '' };
  const match = raw.match(/^(Maltempo|Guasto|Altro)\s*(?::\s*([\s\S]*))?$/i);
  if (match) {
    return { motivo: match[1].toLowerCase(), note: String(match[2] || '').trim() };
  }
  return { motivo: 'altro', note: raw };
}

/**
 * Stato da ripristinare alla ripresa: solo assegnato | in_corso.
 * `attivo` (dato vecchio) diventa in_corso.
 * @param {string|null|undefined} stato
 * @returns {'assegnato'|'in_corso'|null}
 */
export function normalizzaStatoPrimaSospensione(stato) {
  const s = String(stato || '').trim().toLowerCase();
  if (s === 'attivo') return 'in_corso';
  if (s === 'assegnato' || s === 'in_corso') return s;
  return null;
}

/**
 * Patch Firestore della sospensione operativa. Non include campi standby.
 * Se `statoPrecedente` è assegnato/in_corso/attivo, salva `statoPrimaSospensione`
 * per ripristinarlo alla ripresa dopo guasto.
 * @param {string} causa
 * @param {Date} [now]
 * @param {string|null|undefined} [statoPrecedente]
 * @returns {{ ok: true, patch: object } | { ok: false, error: string, patch: null }}
 */
/**
 * @param {unknown} valore
 * @returns {number|null}
 */
export function numeroEttariSospensione(valore) {
  if (valore == null || valore === '') return null;
  const n = Number(String(valore).trim().replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/**
 * Campo facoltativo «Superficie già svolta (ha)».
 * Vuoto = non si registra avanzamento. Altrimenti tra 0 e la superficie del lavoro.
 * @param {unknown} valore
 * @param {unknown} superficieLavoro
 * @returns {{ ok: boolean, vuoto: boolean, ettari: number|null, error: string }}
 */
export function validateSuperficieGiaSvolta(valore, superficieLavoro) {
  if (valore == null || String(valore).trim() === '') {
    return { ok: true, vuoto: true, ettari: null, error: '' };
  }
  const ettari = numeroEttariSospensione(valore);
  if (ettari == null) {
    return {
      ok: false,
      vuoto: false,
      ettari: null,
      error: 'Indica la superficie già svolta in ettari, oppure lascia il campo vuoto.'
    };
  }
  if (ettari < 0) {
    return {
      ok: false,
      vuoto: false,
      ettari: null,
      error: 'La superficie già svolta non può essere negativa.'
    };
  }
  const tot = numeroEttariSospensione(superficieLavoro);
  if (tot != null && tot > 0 && ettari - tot > 1e-9) {
    return {
      ok: false,
      vuoto: false,
      ettari: null,
      error: 'La superficie già svolta non può superare quella del lavoro.'
    };
  }
  return { ok: true, vuoto: false, ettari, error: '' };
}

/**
 * Avanzamento da salvare in sospensione, solo se la superficie svolta è > 0.
 * @param {unknown} superficieSvolta
 * @param {unknown} superficieLavoro
 * @returns {{ superficieTotaleLavorata: number, superficieRimanente: number, percentualeCompletamento: number }|null}
 */
export function progressoDaSuperficieSvolta(superficieSvolta, superficieLavoro) {
  const svolta = numeroEttariSospensione(superficieSvolta);
  const tot = numeroEttariSospensione(superficieLavoro);
  if (svolta == null || !(svolta > 0) || tot == null || !(tot > 0)) return null;
  const lavorata = Math.min(svolta, tot);
  const rimanente = Math.max(0, tot - lavorata);
  const perc = Math.round((lavorata / tot) * 1000) / 10;
  return {
    superficieTotaleLavorata: lavorata,
    superficieRimanente: rimanente,
    percentualeCompletamento: perc
  };
}

export function buildSospendiLavoroPatch(causa, now = new Date(), statoPrecedente = null, progresso = null) {
  const causaTesto = String(causa || '').trim();
  if (!causaTesto) {
    return { ok: false, error: 'Motivo della sospensione obbligatorio', patch: null };
  }
  const patch = {
    stato: 'sospeso',
    sospensioneCausa: causaTesto,
    sospensioneIl: now,
    aggiornatoIl: now
  };
  const prima = normalizzaStatoPrimaSospensione(statoPrecedente);
  if (prima) patch.statoPrimaSospensione = prima;
  if (progresso && Number(progresso.superficieTotaleLavorata) > 0) {
    patch.superficieTotaleLavorata = Number(progresso.superficieTotaleLavorata);
    if (progresso.superficieRimanente != null && Number.isFinite(Number(progresso.superficieRimanente))) {
      patch.superficieRimanente = Number(progresso.superficieRimanente);
    }
    if (progresso.percentualeCompletamento != null && Number.isFinite(Number(progresso.percentualeCompletamento))) {
      patch.percentualeCompletamento = Number(progresso.percentualeCompletamento);
    }
  }
  return { ok: true, patch };
}

/**
 * Campi da aggiungere al save del modal Modifica quando lo stato è sospeso.
 * Se lo stato non è sospeso, `fields` è null: non si inventano campi standby.
 * `writeSospensioneIl` è true solo su transizione fresca o se il timestamp manca.
 * @param {{ nuovoStato?: string, statoPrecedente?: string|null, motivo?: string, note?: string, sospensioneCausaEsistente?: string, hasSospensioneIl?: boolean }} input
 * @returns {{ ok: true, fields: { sospensioneCausa: string, writeSospensioneIl: boolean } | null } | { ok: false, error: string, fields: null }}
 */
export function sospensioneFieldsForModificaSave(input = {}) {
  if (input.nuovoStato !== 'sospeso') {
    const avevaSospensione = input.statoPrecedente === 'sospeso'
      || String(input.sospensioneCausaEsistente || '').trim().length > 0
      || !!input.hasSospensioneIl;
    if (avevaSospensione) {
      return { ok: true, fields: { clearSospensione: true } };
    }
    return { ok: true, fields: null };
  }

  const statoPrecedente = input.statoPrecedente || null;
  const transizioneFresca = statoPrecedente !== 'sospeso';
  const causaEsistente = String(input.sospensioneCausaEsistente || '').trim();
  const motivo = String(input.motivo || '').trim().toLowerCase();
  const nota = String(input.note || '').trim();
  const parsed = parseSospensioneCausa(causaEsistente);
  const invariata = !transizioneFresca
    && !!causaEsistente
    && parsed.motivo === motivo
    && parsed.note === nota;

  if (invariata) {
    return {
      ok: true,
      fields: {
        sospensioneCausa: causaEsistente,
        writeSospensioneIl: !input.hasSospensioneIl
      }
    };
  }

  const check = validateSospensioneInput(motivo, nota);
  if (!check.ok) {
    return { ok: false, error: check.error, fields: null };
  }
  return {
    ok: true,
    fields: {
      sospensioneCausa: check.causa,
      writeSospensioneIl: transizioneFresca || !input.hasSospensioneIl
    }
  };
}

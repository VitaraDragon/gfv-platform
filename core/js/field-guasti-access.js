/**
 * Accesso alla segnalazione guasti.
 * Operaio, caposquadra, manager e amministratore. Il ritorno al workspace
 * resta solo per il profilo campo puro (niente loop col workspace).
 */

export function normalizzaRuoliGuasti(ruoli, ruoloSingolo) {
    const list = [];
    if (Array.isArray(ruoli)) {
        for (let i = 0; i < ruoli.length; i++) list.push(ruoli[i]);
    }
    if (ruoloSingolo) list.push(ruoloSingolo);
    return list
        .map((r) => String(r || '').toLowerCase().trim())
        .filter(Boolean);
}

/**
 * La segnalazione generica (frana, albero, palo) non dipende dal Parco Macchine.
 * Il guasto a trattore o attrezzo sì.
 * @param {string[]|undefined} modules
 * @returns {{ mostraMacchina: boolean, tipoIniziale: 'macchina'|'generico' }}
 */
export function vistaSegnalazionePerModuli(modules) {
    const list = Array.isArray(modules) ? modules : [];
    const parco = list.indexOf('parcoMacchine') >= 0;
    return {
        mostraMacchina: parco,
        tipoIniziale: parco ? 'macchina' : 'generico'
    };
}

/** Operaio, caposquadra, manager o amministratore. */
export function puoAprireSegnalazioneGuasti(ruoli, ruoloSingolo) {
    const n = normalizzaRuoliGuasti(ruoli, ruoloSingolo);
    return n.includes('operaio')
        || n.includes('caposquadra')
        || n.includes('manager')
        || n.includes('amministratore');
}

/**
 * Mezzi da mostrare nella tendina «Segnala guasto»: tutti i non dismessi del tenant.
 * Nessun filtro sui lavori dell'utente (manager e campo vedono lo stesso elenco).
 * @param {Array<object>} macchine
 * @returns {Array<object>}
 */
export function macchinePerSegnalazioneGuasto(macchine) {
    return (Array.isArray(macchine) ? macchine : []).filter((m) => {
        if (!m || m.id == null || String(m.id) === '') return false;
        return String(m.stato || '').toLowerCase() !== 'dismesso';
    });
}

/**
 * true solo per il profilo campo puro (niente manager/amministratore).
 * Il ritorno al workspace per un manager+capo rimbalzerebbe sulla dashboard.
 */
export function ritornoWorkspaceCampoDaGuasti(ruoli, ruoloSingolo) {
    const n = normalizzaRuoliGuasti(ruoli, ruoloSingolo);
    if (n.includes('manager') || n.includes('amministratore')) return false;
    return n.includes('operaio') || n.includes('caposquadra');
}

/**
 * Provenienza della pagina guasti.
 * `field` o `mobile` = aperta dal workspace. Vuoto = desktop / nessun from.
 * @param {string} [da]
 * @returns {'field'|'mobile'|''}
 */
export function normalizzaProvenienzaGuasti(da) {
    const v = String(da || '').toLowerCase().trim();
    if (v === 'field' || v === 'mobile') return v;
    return '';
}

/**
 * La provenienza vince sul ruolo.
 * Dal workspace si torna al campo solo se il profilo è campo puro (niente loop).
 * Senza provenienza si torna sempre in dashboard.
 * @returns {{ href: string, etichetta: string }}
 */
export function ritornoSegnalazioneGuasti(ruoli, ruoloSingolo, da) {
    const dalCampo = normalizzaProvenienzaGuasti(da) !== '';
    const versoCampo = dalCampo && ritornoWorkspaceCampoDaGuasti(ruoli, ruoloSingolo);
    return versoCampo
        ? { href: '../mobile/field-workspace-standalone.html', etichetta: '← Campo' }
        : { href: '../dashboard-standalone.html', etichetta: '← Dashboard' };
}

export function hrefRitornoSegnalazioneGuasti(ruoli, ruoloSingolo, da) {
    return ritornoSegnalazioneGuasti(ruoli, ruoloSingolo, da).href;
}

export function etichettaRitornoSegnalazioneGuasti(ruoli, ruoloSingolo, da) {
    return ritornoSegnalazioneGuasti(ruoli, ruoloSingolo, da).etichetta;
}

/** Prima opzione della select Trattore quando l'elenco è vuoto o c'è scelta. */
export function testoOpzioneTrattore(numeroTrattori) {
    return Number(numeroTrattori) > 0 ? '-- Seleziona trattore --' : 'Nessun trattore disponibile';
}

/**
 * Sospensione del lavoro dopo un guasto grave.
 * Manager/admin: sì. Caposquadra: solo il proprio lavoro.
 * Operaio di un lavoro autonomo (operaioId = uid, senza caposquadra): sì.
 * Operaio di squadra: no. Il lavoro lo sospendono il caposquadra o il manager.
 */
export function deveTentareSospensioneLavoroGuasto({ ruoli, ruoloSingolo, uid, lavoro } = {}) {
    const n = normalizzaRuoliGuasti(ruoli, ruoloSingolo);
    if (n.includes('manager') || n.includes('amministratore')) return true;
    if (!lavoro || !uid) return false;
    const uidTesto = String(uid);
    if (n.includes('caposquadra') && String(lavoro.caposquadraId || '') === uidTesto) return true;
    const autonomo = String(lavoro.operaioId || '') === uidTesto && !lavoro.caposquadraId;
    return n.includes('operaio') && autonomo;
}

export const AVVISO_SECONDARIA_GUASTO = 'Non ho potuto aggiornare lo stato della macchina/il lavoro: avvisa il tuo responsabile.';
export const AVVISO_SOSPENSIONE_LAVORO = 'La segnalazione è salvata, ma non sono riuscito a sospendere il lavoro collegato. Avvisa il caposquadra o il manager.';

/**
 * Esito dopo le scritture della segnalazione.
 * La scrittura su `guasti` è essenziale. Macchina e lavoro sono secondarie.
 * `errore: 'non-tentata'` non è un fallimento: finisce in `info`.
 * @param {{ scritturaPrincipaleOk?: boolean, secondarie?: Array<{ nome?: string, ok?: boolean, errore?: string }> }} input
 * @returns {{ chiudi: boolean, successo: boolean, avvisi: string[], info: string[], errore: string|null }}
 */
export function esitoSegnalazioneGuasto({ scritturaPrincipaleOk, secondarie } = {}) {
    const list = Array.isArray(secondarie) ? secondarie : [];
    if (!scritturaPrincipaleOk) {
        const conErrore = list.find((s) => s && s.errore && s.errore !== 'non-tentata');
        return {
            chiudi: false,
            successo: false,
            avvisi: [],
            info: [],
            errore: (conErrore && conErrore.errore) || 'Errore segnalazione'
        };
    }
    const nonTentate = list.filter((s) => s && s.ok === false && s.errore === 'non-tentata');
    const fallite = list.filter((s) => s && s.ok === false && s.errore !== 'non-tentata');
    const avvisi = [];
    if (fallite.some((s) => s && s.nome === 'lavoro')) avvisi.push(AVVISO_SOSPENSIONE_LAVORO);
    if (fallite.some((s) => s && s.nome !== 'lavoro')) avvisi.push(AVVISO_SECONDARIA_GUASTO);
    return {
        chiudi: true,
        successo: true,
        avvisi,
        info: nonTentate.length ? ['sospensione-non-tentata'] : [],
        errore: null
    };
}

const TESTO_SOSPENSIONE_CAPO = 'Segnalazione inviata. Il lavoro lo sospende il caposquadra o il manager.';

/**
 * Testo del banner dopo un invio riuscito.
 * Dal profilo campo si torna al workspace. Se un aggiornamento secondario
 * è fallito, niente ritorno automatico: l’utente deve poter leggere l’avviso.
 * Se la sospensione non è stata tentata (operaio di squadra), il banner è
 * informativo e non è un avviso di errore.
 * @param {{ dalCampo?: boolean, haAvvisi?: boolean, incorporata?: boolean, info?: string[] }} input
 */
export function testoConfermaSegnalazione({ dalCampo, haAvvisi, incorporata, info } = {}) {
  const capoDecide = !haAvvisi && Array.isArray(info) && info.includes('sospensione-non-tentata');
  const esceDalCampo = !!dalCampo && !haAvvisi && !incorporata && !capoDecide;
  let dettaglio = 'La trovi in «I Miei Guasti Segnalati».';
  if (haAvvisi) {
    dettaglio = 'La segnalazione è salvata. Controlla l’avviso: lo stato del lavoro o della macchina potrebbe non essersi aggiornato.';
  } else if (capoDecide) {
    dettaglio = TESTO_SOSPENSIONE_CAPO;
  } else if (esceDalCampo) {
    dettaglio = 'Torno al workspace…';
  }
  return {
    titolo: 'Segnalazione inviata. Grazie.',
    dettaglio,
    tornaAutomatico: esceDalCampo,
    mostraTornaWorkspace: !!dalCampo && !!haAvvisi && !incorporata
  };
}

/**
 * tenantId sul documento utente, altrimenti la membership attiva.
 * Stesso ordine di resolveCurrentTenantId in dashboard-standalone.html.
 */
export function primoTenantIdUtente(userData) {
    if (!userData || typeof userData !== 'object') return null;
    if (userData.tenantId) return String(userData.tenantId);
    const memberships = userData.tenantMemberships;
    if (!memberships || typeof memberships !== 'object') return null;
    const entries = Object.entries(memberships);
    const active = entries.find(([, m]) => m && m.stato === 'attivo');
    if (active) return active[0];
    const def = entries.find(([, m]) => m && m.tenantIdPredefinito);
    if (def) return def[0];
    if (entries.length === 1) return entries[0][0];
    return null;
}

const STATI_LAVORO_CHIUSO_GUASTO = new Set(['completato', 'annullato', 'completato_da_approvare']);

function statoLavoroGuasto(lavoro) {
    let stato = String((lavoro && lavoro.stato) || 'assegnato').trim();
    if (stato === 'attivo') stato = 'in_corso';
    return stato;
}

function istanteLavoroGuasto(value) {
    if (value == null || value === '') return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    if (typeof value === 'object' && typeof value.toDate === 'function') {
        try {
            const data = value.toDate();
            if (data instanceof Date && !Number.isNaN(data.getTime())) return data;
        } catch (ignora) { /* istante non leggibile */ }
        return null;
    }
    if (typeof value === 'object' && typeof value.seconds === 'number') {
        const data = new Date(value.seconds * 1000);
        return Number.isNaN(data.getTime()) ? null : data;
    }
    if (typeof value === 'string') {
        const soloGiorno = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
        if (soloGiorno) {
            const data = new Date(Number(soloGiorno[1]), Number(soloGiorno[2]) - 1, Number(soloGiorno[3]));
            return Number.isNaN(data.getTime()) ? null : data;
        }
        const data = new Date(value);
        return Number.isNaN(data.getTime()) ? null : data;
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
        const data = new Date(value);
        return Number.isNaN(data.getTime()) ? null : data;
    }
    return null;
}

function tempoInizioLavoroGuasto(lavoro) {
    const data = istanteLavoroGuasto(lavoro && lavoro.dataInizio);
    return data ? data.getTime() : null;
}

function lavoroAutonomoGuasto(lavoro) {
    return !!(lavoro && lavoro.operaioId && !lavoro.caposquadraId);
}

function idMezzoGuasto(value) {
    if (value == null) return null;
    const testo = String(value).trim();
    return testo || null;
}

/**
 * Trattore e attrezzo assegnati al lavoro.
 * Se il lavoro non ne ha, i due id sono null.
 * @param {object|null|undefined} lavoro
 * @returns {{ trattoreId: string|null, attrezzoId: string|null }}
 */
export function mezziDaLavoroGuasto(lavoro) {
    if (!lavoro || typeof lavoro !== 'object') {
        return { trattoreId: null, attrezzoId: null };
    }
    return {
        trattoreId: idMezzoGuasto(lavoro.macchinaId),
        attrezzoId: idMezzoGuasto(lavoro.attrezzoId)
    };
}

/**
 * A parità di inizio il lavoro autonomo precede quello di squadra:
 * in campagna più lavori condividono lo stesso istante (mezzogiorno del giorno).
 * @returns {number} negativo se il candidato è migliore
 */
function pareggioInizioGuasto(candidato, corrente) {
    const candidatoAutonomo = lavoroAutonomoGuasto(candidato) ? 0 : 1;
    const correnteAutonomo = lavoroAutonomoGuasto(corrente) ? 0 : 1;
    if (candidatoAutonomo !== correnteAutonomo) return candidatoAutonomo - correnteAutonomo;
    return String(candidato.id).localeCompare(String(corrente.id));
}

function confrontoInizioGuasto(candidato, corrente, piuVicino) {
    const tempoCandidato = tempoInizioLavoroGuasto(candidato);
    const tempoCorrente = tempoInizioLavoroGuasto(corrente);
    if (tempoCandidato == null && tempoCorrente == null) return pareggioInizioGuasto(candidato, corrente);
    if (tempoCandidato == null) return 1;
    if (tempoCorrente == null) return -1;
    if (tempoCandidato !== tempoCorrente) {
        return piuVicino ? tempoCandidato - tempoCorrente : tempoCorrente - tempoCandidato;
    }
    return pareggioInizioGuasto(candidato, corrente);
}

function miglioreLavoroGuasto(gruppo, piuVicino) {
    if (!gruppo.length) return null;
    return gruppo.reduce((corrente, candidato) => (
        confrontoInizioGuasto(candidato, corrente, piuVicino) < 0 ? candidato : corrente
    ));
}

function scegliPerInizioGuasto(gruppo, oggiMs) {
    const partiti = [];
    const futuri = [];
    gruppo.forEach((lavoro) => {
        const tempo = tempoInizioLavoroGuasto(lavoro);
        if (tempo != null && tempo > oggiMs) futuri.push(lavoro);
        else partiti.push(lavoro);
    });
    return miglioreLavoroGuasto(partiti, false) || miglioreLavoroGuasto(futuri, true);
}

/**
 * Lavoro da preselezionare in «Segnala guasto».
 * 1. lavoroId dell'URL, se è tra i lavori passati
 * 2. un lavoro in corso
 * 3. il lavoro già iniziato più recente
 * 4. il lavoro futuro più vicino
 * 5. un lavoro sospeso
 * @param {Array<object>} lavori
 * @param {{ lavoroId?: string, oggi?: Date }} [opzioni]
 * @returns {object|null}
 */
export function scegliLavoroPredefinitoGuasto(lavori, opzioni = {}) {
    const lista = (Array.isArray(lavori) ? lavori : []).filter((lavoro) => lavoro && lavoro.id != null && String(lavoro.id) !== '');
    const oggi = opzioni.oggi instanceof Date && !Number.isNaN(opzioni.oggi.getTime())
        ? opzioni.oggi
        : new Date();
    const oggiMs = oggi.getTime();
    const lavoroId = opzioni.lavoroId != null ? String(opzioni.lavoroId).trim() : '';
    if (lavoroId) {
        const daUrl = lista.find((lavoro) => String(lavoro.id) === lavoroId);
        if (daUrl) return daUrl;
    }

    const aperti = lista.filter((lavoro) => !STATI_LAVORO_CHIUSO_GUASTO.has(statoLavoroGuasto(lavoro)));
    const inCorso = aperti.filter((lavoro) => statoLavoroGuasto(lavoro) === 'in_corso');
    const sceltoCorso = scegliPerInizioGuasto(inCorso, oggiMs);
    if (sceltoCorso) return sceltoCorso;

    const iniziati = aperti.filter((lavoro) => {
        const stato = statoLavoroGuasto(lavoro);
        if (stato === 'sospeso' || stato === 'in_standby') return false;
        const tempo = tempoInizioLavoroGuasto(lavoro);
        return tempo == null || tempo <= oggiMs;
    });
    const sceltoIniziato = miglioreLavoroGuasto(iniziati, false);
    if (sceltoIniziato) return sceltoIniziato;

    const futuri = aperti.filter((lavoro) => {
        const stato = statoLavoroGuasto(lavoro);
        if (stato === 'sospeso' || stato === 'in_standby') return false;
        const tempo = tempoInizioLavoroGuasto(lavoro);
        return tempo != null && tempo > oggiMs;
    });
    const sceltoFuturo = miglioreLavoroGuasto(futuri, true);
    if (sceltoFuturo) return sceltoFuturo;

    const sospesi = aperti.filter((lavoro) => statoLavoroGuasto(lavoro) === 'sospeso');
    const sceltoSospeso = scegliPerInizioGuasto(sospesi, oggiMs);
    if (sceltoSospeso) return sceltoSospeso;

    const standby = aperti.filter((lavoro) => statoLavoroGuasto(lavoro) === 'in_standby');
    return scegliPerInizioGuasto(standby, oggiMs);
}

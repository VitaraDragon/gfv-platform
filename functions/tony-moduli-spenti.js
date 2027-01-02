/**
 * Risposte deterministiche quando un modulo è spento o Tony è solo Guida.
 * Tony Guida non crea né modifica dati e non cambia pagina.
 */

const {
  hasActiveModule,
  getRequiredModuleForTarget,
  moduleLabel,
} = require("./tony-module-gate");
const { normalizeItTony } = require("./tony-quick-replies");
const { giornoSenzaMese } = require("./tony-anno-date");
const { oggiIsoRoma } = require("./tony-riepilogo-lavori-ore-giorno");

const TESTO_MENU = "menu dei moduli (pulsante in alto a sinistra)";

function moduliDaInput(input) {
  if (Array.isArray(input && input.moduliAttivi)) return input.moduliAttivi;
  const ctx = (input && input.ctx) || {};
  if (Array.isArray(ctx.moduli_attivi)) return ctx.moduli_attivi;
  if (ctx.dashboard && Array.isArray(ctx.dashboard.moduli_attivi)) return ctx.dashboard.moduli_attivi;
  return [];
}

function isCreaLavoro(msg) {
  return /\b(crea(\s+un)?\s+lavoro|nuovo\s+lavoro)\b/.test(msg);
}

function isComeRegistrareTrattamento(msg) {
  return (
    /\b(come|dove)\b/.test(msg) &&
    /\b(registr|segn|inser)\w*/.test(msg) &&
    /\b(trattament|concimaz|rame|poltiglia)\b/.test(msg)
  );
}

function isRegistrazioneTrattamento(msg) {
  if (/\b(posso|conviene|riesco|che tempo|meteo|pioggia|prevision)\b/.test(msg)) return false;
  return (
    /\b(registrami|registra|registrare|segnami|segna|segno|fammi|fai)\b/.test(msg) &&
    /\b(trattament|concimaz)\w*/.test(msg)
  );
}

function isApriPagina(msg) {
  return /\b(apri|portami|vai\s+a|vai\s+al|vai\s+alla|mostrami\s+la\s+pagina)\b/.test(msg);
}

function isCosaHoFatto(msg) {
  return /\bcosa\s+ho\s+fatto\b/.test(msg) || /\bcosa\s+abbiamo\s+fatto\b/.test(msg);
}

function testoDiarioLavori() {
  return (
    "Con il tuo piano i lavori si registrano nel Diario attività: apri il " +
    TESTO_MENU +
    " e scegli Diario attività."
  );
}

function testoComeTrattamento(moduli) {
  const parti = ["Per registrare un trattamento apri il " + TESTO_MENU + " e scegli Diario attività."];
  if (hasActiveModule(moduli, "trattamenti")) {
    parti.push("Poi, se ti serve, apri anche Trattamenti per il registro.");
  }
  parti.push("Lì indichi terreno, prodotto e giorno.");
  return parti.join(" ");
}

function testoRegistrazioneTrattamento(moduli) {
  return (
    "Per registrare il trattamento con il prodotto e il terreno che hai detto, " +
    testoComeTrattamento(moduli)
  );
}

function risolviGiornoCosaHoFatto(message, oggiIso) {
  const oggi = oggiIso || oggiIsoRoma();
  const m = normalizeItTony(message);
  const solo = m.match(/\bil\s+(\d{1,2})\b/);
  if (solo) {
    const iso = giornoSenzaMese(solo[1], oggi, "passato");
    if (iso) return iso;
  }
  if (/\boggi\b/.test(m)) return oggi;
  return oggi;
}

function formattaGiornoItaliano(iso) {
  const mesi = [
    "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
    "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
  ];
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  return Number(m[3]) + " " + mesi[Number(m[2]) - 1];
}

function elencoAttivitaGiorno(azienda, giornoIso) {
  const lista = Array.isArray(azienda && azienda.attivitaDiario) ? azienda.attivitaDiario : [];
  return lista.filter((a) => a && String(a.data || "").slice(0, 10) === giornoIso);
}

function testoCosaHoFatto(azienda, giornoIso) {
  const voci = elencoAttivitaGiorno(azienda, giornoIso);
  const giorno = formattaGiornoItaliano(giornoIso);
  if (!voci.length) {
    const tratt = azienda && azienda.trattamentiRiepilogo && Array.isArray(azienda.trattamentiRiepilogo.elenco)
      ? azienda.trattamentiRiepilogo.elenco.filter((r) => String(r.data || "").slice(0, 10) === giornoIso)
      : [];
    if (!tratt.length) return "Il " + giorno + " non trovo attività nel Diario.";
    return (
      "Il " +
      giorno +
      " risultano questi trattamenti: " +
      tratt.map((r) => (r.terreno || "terreno") + (r.prodotti ? " (" + [].concat(r.prodotti).join(", ") + ")" : "")).join("; ") +
      "."
    );
  }
  const pezzi = voci.map((a) => {
    const tipo = a.tipoLavoro || "attività";
    const dove = a.terrenoNome || a.coltura || "";
    return dove ? tipo + " su " + dove : tipo;
  });
  return "Il " + giorno + " hai fatto: " + pezzi.join("; ") + ".";
}

function targetDaApriPagina(msg) {
  if (/\bmagazzin/.test(msg)) return "magazzino";
  if (/\bvignet/.test(msg)) return "vigneto";
  if (/\bfruttet/.test(msg)) return "frutteto";
  if (/\bseminativ/.test(msg)) return "seminativo";
  if (/\borticole\b/.test(msg)) return "orticole";
  if (/\bgestione\s+lavor|\blavori\b/.test(msg)) return "gestione lavori";
  if (/\bmeteo\b/.test(msg)) return "meteo";
  return "";
}

/**
 * @param {{
 *   message: string,
 *   moduliAttivi?: string[],
 *   isTonyAdvanced?: boolean,
 *   ctx?: object,
 *   oggiIso?: string
 * }} input
 * @returns {{ id: string, text: string, command: null }|null}
 */
function tryTonyModuliSpentiReply(input) {
  const message = input && input.message;
  if (!message || typeof message !== "string") return null;
  const msg = normalizeItTony(message);
  const moduli = moduliDaInput(input);
  const avanzato = input && input.isTonyAdvanced === true;
  const azienda = (input && input.ctx && input.ctx.azienda) || {};
  const manodopera = hasActiveModule(moduli, "manodopera");

  if (isCreaLavoro(msg) && (!avanzato || !manodopera)) {
    if (!manodopera) {
      return { id: "moduli_spenti_crea_lavoro", text: testoDiarioLavori(), command: null };
    }
    return {
      id: "moduli_spenti_crea_lavoro_guida",
      text:
        "Senza Tony Avanzato non posso creare il lavoro al posto tuo. Apri il " +
        TESTO_MENU +
        " e scegli Gestione lavori, poi Crea Nuovo Lavoro.",
      command: null,
    };
  }

  if (isComeRegistrareTrattamento(msg) && !avanzato) {
    return { id: "moduli_spenti_come_trattamento", text: testoComeTrattamento(moduli), command: null };
  }

  if (isRegistrazioneTrattamento(msg) && !avanzato) {
    return { id: "moduli_spenti_registra_trattamento", text: testoRegistrazioneTrattamento(moduli), command: null };
  }

  if (isApriPagina(msg)) {
    const target = targetDaApriPagina(msg);
    const modulo = target ? getRequiredModuleForTarget(target) : null;
    if (modulo && !hasActiveModule(moduli, modulo)) {
      const nome = moduleLabel(modulo);
      return {
        id: "moduli_spenti_apri",
        text: "Il modulo " + nome + " non è attivo sul tuo piano. Puoi attivarlo dalla pagina Abbonamento.",
        command: null,
      };
    }
    if (!avanzato && target) {
      if (modulo && hasActiveModule(moduli, modulo)) {
        return {
          id: "moduli_spenti_apri_guida",
          text: "Apri il " + TESTO_MENU + " e scegli " + moduleLabel(modulo) + ".",
          command: null,
        };
      }
    }
  }

  if (isCosaHoFatto(msg) && !manodopera) {
    const giorno = risolviGiornoCosaHoFatto(message, input && input.oggiIso);
    return {
      id: "moduli_spenti_cosa_ho_fatto",
      text: testoCosaHoFatto(azienda, giorno),
      command: null,
    };
  }

  return null;
}

module.exports = {
  tryTonyModuliSpentiReply,
  TESTO_MENU,
};

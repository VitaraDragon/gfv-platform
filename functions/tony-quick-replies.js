/**
 * Quick reply deterministiche Tony — config > codice (QUICK_REPLY_MAP).
 * Binario A: consultazione numeri/elenco da ctx.azienda senza Gemini.
 */

const {
  getModuliAttiviFromCtx,
  isQuickReplyAllowed,
  quickReplyBlockedMessage,
  filterScadenzeQuickReplyText,
} = require("./tony-module-gate");
const {
  formatGuastiAperti,
  filtroStatoGuastiDaMessaggio,
} = require("./tony-guasti-context");
const {
  formatGiacenzeProdottiReply,
  formatNotaSottoScorta,
  isDomandaSottoScorta,
  isDomandaGiacenze,
} = require("./tony-giacenze-prodotti");
const {
  tonyWantsElencoLavoriSospesi,
  formatElencoLavoriSospesiReply,
} = require("./tony-riepilogo-lavori-ore-giorno");
const { formatRispostaInterventiPeriodo } = require("./tony-trattamenti-perimetri-context");

function normalizeItTony(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/([a-z])-([a-z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

function flexIncludes(hay, needle) {
  const h = normalizeItTony(hay);
  const n = normalizeItTony(needle);
  if (!n || n.length < 2) return false;
  return h.includes(n);
}

function matchTipoLavoro(message, tipiLavoro) {
  const msg = normalizeItTony(message);
  const list = Array.isArray(tipiLavoro) ? tipiLavoro : [];
  let best = null;
  let bestLen = 0;
  for (const t of list) {
    const nome = String(t.nome || t.tipoLavoro || "").trim();
    if (!nome) continue;
    const nn = normalizeItTony(nome);
    if (nn.length >= 4 && msg.includes(nn)) {
      if (nn.length > bestLen) {
        best = nome;
        bestLen = nn.length;
      }
    }
  }
  if (best) return best;

  const synonyms = [
    { re: /\baratur/, name: "aratura" },
    { re: /\berpic/, name: "erpicatura" },
    { re: /\bdiserb/, name: "diserbo" },
    { re: /\bpotatur/, name: "potatura" },
    { re: /\bvendemm/, name: "vendemmia" },
    { re: /\btrinci/, name: "trinciatura" },
    { re: /\bfres/, name: "fresatura" },
    { re: /\bsemina\b/, name: "semina" },
  ];
  let hint = null;
  for (const syn of synonyms) {
    if (syn.re.test(msg)) {
      hint = syn.name;
      break;
    }
  }
  if (!hint) return null;
  for (const t of list) {
    const nome = String(t.nome || t.tipoLavoro || "").trim();
    if (!nome) continue;
    const nn = normalizeItTony(nome);
    if (nn.includes(hint) || hint.includes(nn.split(/\s+/)[0] || "")) {
      if (nn.length > bestLen) {
        best = nome;
        bestLen = nn.length;
      }
    }
  }
  return best;
}

function resolveCategoriaFromMessage(message, categorie, colture) {
  const msg = normalizeItTony(message);
  const cats = Array.isArray(categorie) ? categorie : [];
  const cols = Array.isArray(colture) ? colture : [];

  for (const c of cats) {
    const nome = String(c.nome || "").trim();
    if (nome.length >= 4 && msg.includes(normalizeItTony(nome))) {
      return { categoriaId: c.id, nomeCategoria: nome, colturaRichiesta: null };
    }
  }
  if (/\bseminativ/.test(msg)) {
    const cat = cats.find((c) => flexIncludes(c.nome, "seminativo"));
    if (cat) return { categoriaId: cat.id, nomeCategoria: cat.nome, colturaRichiesta: null };
  }
  if (/\bvignet/.test(msg)) {
    const cat = cats.find((c) => flexIncludes(c.nome, "vigneto"));
    if (cat) return { categoriaId: cat.id, nomeCategoria: cat.nome, colturaRichiesta: null };
  }
  if (/\bfruttet/.test(msg)) {
    const cat = cats.find((c) => flexIncludes(c.nome, "frutteto"));
    if (cat) return { categoriaId: cat.id, nomeCategoria: cat.nome, colturaRichiesta: null };
  }

  for (const col of cols) {
    const nome = String(col.nome || "").trim();
    if (nome.length >= 3 && msg.includes(normalizeItTony(nome))) {
      const cat = cats.find((c) => c.id === col.categoriaId);
      return {
        categoriaId: col.categoriaId || (cat && cat.id),
        nomeCategoria: (cat && cat.nome) || "coltura",
        colturaRichiesta: nome,
      };
    }
  }
  return null;
}

function resolveTipoCampo(message) {
  const msg = normalizeItTony(message);
  if (/\bmontagna\b/.test(msg)) return "montagna";
  if (/\bcollina\b/.test(msg)) return "collina";
  if (/\bpianura\b/.test(msg)) return "pianura";
  return null;
}

function tariffaFinale(t) {
  const base = Number(t.tariffaBase) || 0;
  const coeff = Number(t.coefficiente);
  const c = Number.isFinite(coeff) && coeff > 0 ? coeff : 1;
  return Math.round(base * c * 100) / 100;
}

/**
 * Algoritmo DOMANDE SUI COSTI (allineato a SYSTEM_INSTRUCTION_ADVANCED).
 * @returns {string|null}
 */
function resolveTariffaDeterministica(azienda, message) {
  if (!azienda || typeof message !== "string") return null;
  const tariffe = (azienda.tariffe || []).filter((t) => t.attiva !== false);
  if (!tariffe.length) {
    return "Non ho tariffe attive nel listino. Verifica in Gestione Tariffe.";
  }

  const catInfo = resolveCategoriaFromMessage(message, azienda.categorie, azienda.colture);
  const tipoCampo = resolveTipoCampo(message);
  const tipoLavoroNome = matchTipoLavoro(message, azienda.tipiLavoro);

  if (!tipoLavoroNome) {
    return null;
  }

  const msgNorm = normalizeItTony(message);
  const matchTariffa = (pool, requireColtura) => {
    return pool.find((t) => {
      if (tipoCampo && String(t.tipoCampo || "").toLowerCase() !== tipoCampo) return false;
      const tl = String(t.tipoLavoro || "");
      if (!flexIncludes(tl, tipoLavoroNome) && !flexIncludes(tipoLavoroNome, tl)) return false;
      if (catInfo && catInfo.categoriaId && String(t.categoriaColturaId || "") !== String(catInfo.categoriaId)) {
        return false;
      }
      const col = String(t.coltura || "").trim();
      if (requireColtura && catInfo && catInfo.colturaRichiesta) {
        return flexIncludes(col, catInfo.colturaRichiesta);
      }
      if (!requireColtura) {
        return !col;
      }
      return false;
    });
  };

  let specifica = null;
  if (catInfo && catInfo.colturaRichiesta) {
    specifica = matchTariffa(tariffe, true);
  }
  let generica = matchTariffa(tariffe, false);
  if (!generica && catInfo) {
    generica = tariffe.find((t) => {
      if (tipoCampo && String(t.tipoCampo || "").toLowerCase() !== tipoCampo) return false;
      const tl = String(t.tipoLavoro || "");
      if (!flexIncludes(tl, tipoLavoroNome) && !flexIncludes(tipoLavoroNome, tl)) return false;
      if (catInfo.categoriaId && String(t.categoriaColturaId || "") !== String(catInfo.categoriaId)) return false;
      return !String(t.coltura || "").trim();
    });
  }

  const picked = specifica || generica;
  if (!picked) {
    const catLabel = (catInfo && catInfo.nomeCategoria) || "quella categoria";
    const campoLabel = tipoCampo || "quel tipo di campo";
    return `Non ho trovato una tariffa attiva per ${tipoLavoroNome} nel ${catLabel} in ${campoLabel}. Verifica in Gestione Tariffe.`;
  }

  const euro = tariffaFinale(picked);
  const campoTxt = tipoCampo ? ` in ${tipoCampo}` : "";
  if (specifica) {
    return `Costa ${euro} euro per ettaro (${tipoLavoroNome}${campoTxt}).`;
  }
  if (catInfo && catInfo.colturaRichiesta) {
    return `Non c'è una tariffa specifica per ${catInfo.colturaRichiesta}, ma la tariffa generica per ${catInfo.nomeCategoria}${campoTxt} costa ${euro} euro per ettaro.`;
  }
  return `Costa ${euro} euro per ettaro (${tipoLavoroNome}${campoTxt}).`;
}

/** invia | accetta_manager | null — allineato a index.js */
function detectPreventivoListActionVerb(message) {
  const msgNorm = normalizeItTony(message);
  if (!/\bpreventiv/.test(msgNorm)) return null;
  const invia = /\b(invia|invio|manda|spedisc|inviare|mandare|spedire)\b/.test(msgNorm);
  const accetta = /\b(accetta|accettare|accettalo)\b/.test(msgNorm);
  if (invia && accetta) {
    const mInv = msgNorm.match(/\b(invia|invio|manda|spedisc)\b/);
    const mAcc = msgNorm.match(/\b(accetta|accettare|accettalo)\b/);
    const iInv = mInv ? msgNorm.indexOf(mInv[0]) : 9999;
    const iAcc = mAcc ? msgNorm.indexOf(mAcc[0]) : 9999;
    return iInv < iAcc ? "invia" : "accetta_manager";
  }
  if (invia) return "invia";
  if (accetta) return "accetta_manager";
  return null;
}

function isTonyOperationalCreationIntent(message) {
  if (!message || typeof message !== "string") return false;
  const msg = normalizeItTony(message);
  if (
    /\b(crea|nuovo|compila|prepara|programma|pianifica|assegna|schedula)\s*(un?\s*)?(lavoro|attivit|preventivo|offerta|quotazione)/.test(
      msg
    )
  ) {
    return true;
  }
  if (
    /\b(crea|nuovo|programma|pianifica|assegna|schedula)\s*(un?\s*)?(potatur|erpicatur|trinciatur|vendemmi|fresatur)/.test(
      msg
    )
  ) {
    return true;
  }
  if (/\b(preventivo|offerta|quotazione)\s+(per|di|del|della)\b/.test(msg)) return true;
  if (/\b(preventiv\w*|preventio)\b/.test(msg) && /\b(crea|nuovo|compila|prepara|fai|fammi)\b/.test(msg)) return true;
  if (/\b(mi\s+fai\s+(un\s+)?preventivo|compila\s+(il\s+)?form)\b/.test(msg)) return true;
  if (/\b(dobbiamo|devo|devi|voglio|vogliamo)\s+(trinciare|erpicare|potare|arare|fresare|seminare)\b/.test(msg)) {
    return true;
  }
  if (isTonyRegistrazioneCampoIntent(message)) return true;
  return false;
}

/**
 * Registrare, segnare o fare un trattamento/concimazione/lavoro: non è una domanda sul tempo.
 */
function isTonyRegistrazioneCampoIntent(message) {
  if (!message || typeof message !== "string") return false;
  const msg = normalizeItTony(message);
  if (!msg) return false;
  if (/\b(posso|conviene|riesco|che tempo|meteo|pioggia|previsioni?)\b/.test(msg)) return false;
  if (
    /\b(registrami|registra|registrare|segnami|segna|segno|annota|inserisci|inserire)\b/.test(msg) &&
    /\b(trattament|concimaz|lavoro|attivita)\w*/.test(msg)
  ) {
    return true;
  }
  if (
    /\b(fammi|fai)\b/.test(msg) &&
    /\b(un\s+)?(trattament|concimaz)\w*/.test(msg)
  ) {
    return true;
  }
  return false;
}

/**
 * Richiesta di registrare ore (diario), non una domanda sul tempo.
 * «ore» da sola non basta. Stessa funzione di main (tony-quick-replies.js).
 */
function isTonySegnaOreIntent(message) {
  if (!message || typeof message !== "string") return false;
  const msg = normalizeItTony(message);
  if (!msg) return false;
  if (/\bore\s+lavorate\b/.test(msg)) return true;
  if (/\ble\s+mie\s+ore\b/.test(msg)) return true;
  if (/\bsegna(?:re)?\s+(?:l['’]?[ae]?\s+)?(?:ora|ore)\b/.test(msg)) return true;
  if (!/\bore\b/.test(msg)) return false;
  return /\b(segnare|segna|registrare|registra|inserire|inserisci|mettere|metti|caricare|carica)\b/.test(msg);
}

/**
 * Messaggio utente che corregge tipo/sottocategoria lavoro nel form (es. preventivo aperto),
 * non una domanda meteo operativa.
 */
function isTonyPreventivoFormFieldCorrection(message, ctx) {
  if (!message || typeof message !== "string") return false;
  const msg = normalizeItTony(message);
  const hasWorkWord = /\b(trinciatur\w*|erpicatur\w*|potatur\w*|diserb\w*|aratur\w*|fresatur\w*|semin\w*|lavorazion\w*)\b/.test(msg);
  const hasFormHint =
    /\b(sottocategor|tipo\s+lavoro|tra\s+le\s+file|sulla\s+fila|pieno\s+campo|lavorazione\s+(è|e'))\b/.test(msg) ||
    /^[\s]*(è|e'|e\s)\s+/.test(msg);
  const hasPlanning =
    /\b(posso|conviene|meglio|programm|domani|oggi|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|pioggia|meteo|alternativ|consigli)\b/.test(
      msg
    );
  if (!hasWorkWord || !hasFormHint || hasPlanning) return false;
  if (ctx && ctx.form) {
    const fid = String(ctx.form.formId || ctx.form.modalId || "");
    if (fid === "preventivo-form" || /preventivo/i.test(fid)) return true;
  }
  if (ctx && ctx.page && /preventivo/i.test(String(ctx.page.pageType || ctx.page.url || ""))) return true;
  if (/\b(sottocategor|tipo\s+lavoro)\b/.test(msg)) return true;
  return false;
}

/**
 * True se la frase chiede anche un altro dominio (niente early-return a un solo argomento).
 * @param {string} msgNormalizzato
 * @param {"guasti"|"scadenze"|"magazzino"|"meteo"} dominioCorrente
 */
function messaggioHaSecondoDominioOltre(msgNormalizzato, dominioCorrente) {
  const msg = String(msgNormalizzato || "");
  if (!msg) return false;
  const flags = {
    guasti: /\bguast/.test(msg),
    scadenze: /\b(scaden|scad(?:e|ono|ut[oaie]|enz)\w*|manutenzion|affitt|assicuraz|revision)/.test(msg),
    magazzino: /\b(magazzin|scort|giacenz|sotto\s+scorta|prodott)/.test(msg),
    meteo: /\b(meteo|pioggia|prevision|vento)\b/.test(msg),
  };
  return Object.keys(flags).some((k) => k !== dominioCorrente && flags[k]);
}

function shouldSkipQuickReply(message, ctx) {
  if (!message || typeof message !== "string") return true;
  if (detectPreventivoListActionVerb(message)) return true;
  if (isTonyOperationalCreationIntent(message)) return true;
  if (isTonyPreventivoFormFieldCorrection(message, ctx)) return true;
  const msg = normalizeItTony(message);
  if (ctx && ctx.form) {
    const fid = String(ctx.form.formId || ctx.form.modalId || "");
    if (fid.includes("trattamento") || fid === "form-trattamento") return true;
    if (fid === "preventivo-form" || /preventivo/i.test(fid)) return true;
  }
  if (/\b(ok\s+salva|salva\s+(il|l'|la)|confermo\s+il\s+salvataggio|registra\s+(lo\s+)?scarico)\b/.test(msg)) {
    return true;
  }
  return false;
}

const QUICK_REPLY_MAP = [
  {
    id: "query_manodopera_giorno",
    keywords: [
      /chi\s+[eè]\s+libero/i,
      /operai\s+liberi/i,
      /chi\s+[eè]\s+spostabile/i,
      /operai\s+spostabili/i,
      /chi\s+pu[oò]\s+sostitu/i,
      /sostituire\s+\w+/i,
      /cosa\s+fanno\s+(oggi\s+)?(gli\s+)?operai/i,
      /chi\s+c.?[eè]\s+oggi/i,
      /quali\s+lavori\s+(ci\s+sono\s+)?(oggi|domani|dopodomani|luned|marted|mercoled|gioved|venerd|sabato|domenica)/i,
      /chi\s+lavor[ao]/i,
      /a\s+potar/i,
      /trattorist\w*\s+(liber|spostabil)/i,
      /guast\w*.*\b(chi|qualcuno|liber|risolver)/i,
      /\b(chi|qualcuno|liber).*\bguast/i,
      /impegni\s+(di\s+)?(oggi|giorno)/i,
      /chi\s+[eè]\s+assente/i,
      /assenze?\s+(di\s+)?oggi/i,
      /roster/i,
      /shortlist\s+sostitu/i,
      /candidati\s+sostitu/i,
      /chi\s+posso\s+(mettere|sostitu)/i,
      /chi\s+manca\s+(sul|sul\s+lavoro|in\s+squadra)/i,
    ],
    tierRequired: "T3",
    domains: ["manodopera"],
    execute(ctx, message) {
      const a = ctx.azienda || {};
      const snap = a.manodoperaGiorno;
      if (!snap) {
        return "Non ho ancora il riepilogo manodopera del giorno nel contesto. Apri Impegni giornalieri o riprova tra poco.";
      }
      const {
        formatManodoperaGiornoQuickReply,
        enrichManodoperaGiornoForMessage,
      } = require("./tony-manodopera-giorno-context");
      const enriched =
        snap && !snap.candidatiPerRuolo && snap._motore
          ? enrichManodoperaGiornoForMessage(snap, message)
          : snap;
      return formatManodoperaGiornoQuickReply(enriched, message);
    },
  },
  {
    id: "query_scorte",
    keywords: [
      /sotto[\s-]*scorta/i,
      /scorte\s+basse/i,
      /scorte\s+di\s+.+\bbass/i,
      /scorte\s+minime/i,
      /\besaurit/i,
      /\bfinit/i,
      /da\s+riordin/i,
      /in\s+esaurimento/i,
      /prodott\w+\s+(sotto|in\s+sotto)/i,
      /sotto[\s-]+zero/i,
      /a\s+zero/i,
      /scort\w*\s+negativ/i,
      /giacenz\w*\s+negativ/i,
      /negativ/i,
    ],
    tierRequired: "T1",
    domains: ["magazzino"],
    execute(ctx, message) {
      const a = ctx.azienda || {};
      const prodotti = Array.isArray(a.prodotti) ? a.prodotti : [];
      if (isDomandaGiacenze(message, prodotti)) return null;
      if (!isDomandaSottoScorta(message)) return null;
      return formatNotaSottoScorta(a);
    },
  },
  {
    id: "query_giacenze_prodotti",
    keywords: [
      /giacenz/i,
      /quanto\s+(ne\s+)?(ho|abbiamo|resta|rimane|restano|rimangono)\s+(di|del|della|dei)/i,
      /quant[oaie].{0,50}(abbiamo|ci sono|rimane|resta|restano|rimangono|avanzano|in magazzino)/i,
      /scorte\s+(di|del|della)\s+\w+/i,
    ],
    tierRequired: "T4",
    domains: ["magazzino"],
    execute(ctx, message) {
      const a = ctx.azienda || {};
      const prodotti = Array.isArray(a.prodotti) ? a.prodotti : [];
      if (isDomandaSottoScorta(message) && !isDomandaGiacenze(message, prodotti)) return null;
      if (!isDomandaGiacenze(message, prodotti)) return null;
      return formatGiacenzeProdottiReply(message, prodotti, a);
    },
  },
  {
    id: "query_interventi_periodo",
    keywords: [
      /\b(che|quali|quanti|quante|elenco|elenca)\b.{0,90}\b(trattament|concimaz)/i,
      /\b(trattament|concimaz)\w*.{0,90}\b(fatto|fatti|fatta|fatte|abbiamo)/i,
    ],
    tierRequired: "T3",
    domains: ["trattamenti"],
    execute(ctx, message) {
      return formatRispostaInterventiPeriodo(message, (ctx && ctx.azienda) || {});
    },
  },
  {
    id: "query_lavori_ore_oggi",
    keywords: [
      /quant[ie]\s+lavor\w*.{0,80}(oggi|ieri|altro\s+ieri|avantieri|settimana|mese|ultimi|\d{1,2}[\/\-]\d{1,2}|\d{4}-\d{2}-\d{2}|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|luned|marted|mercoled|gioved|venerd|sabato|domenica)/i,
      /quant[ie]\s+ore(?!\s+di\s+pioggia).{0,80}(oggi|ieri|altro\s+ieri|avantieri|settimana|mese|ultimi|\d{1,2}[\/\-]\d{1,2}|\d{4}-\d{2}-\d{2}|validat|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|luned|marted|mercoled|gioved|venerd|sabato|domenica)/i,
      /(lavori.{0,40}ore|ore.{0,40}lavori).{0,60}(oggi|ieri|altro\s+ieri|avantieri|settimana|mese|ultimi|\d{1,2}[\/\-]\d{1,2}|dicembre|luned|venerd|sabato|domenica)/i,
      /(dimmi|dammi|mostrami|fammi sapere|riepilogo|resoconto|totale).{0,80}(lavor|ore)/i,
      /\b(?:lavori|ore)\b.{0,80}(?:oggi|ieri|altro\s+ieri|avantieri|settimana|mese|ultimi|\d{1,2}[\/\-]\d{1,2}|\d{4}-\d{2}-\d{2}|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|luned|marted|mercoled|gioved|venerd|sabato|domenica)/i,
      /ore\s+(validate|da\s+validare)/i,
      /stato\s+lavori\s+(oggi|ieri|settimana|mese)/i,
    ],
    tierRequired: "T2",
    domains: ["manodopera"],
    execute(ctx, message) {
      const a = ctx.azienda || {};
      const {
        tonyWantsRiepilogoLavoriOreOggi,
        formatRiepilogoLavoriOreOggiReply,
        buildRiepilogoLavoriOreGiorno,
      } = require("./tony-riepilogo-lavori-ore-giorno");
      const giornoBase =
        (a.riepilogoLavoriOreGiorno && a.riepilogoLavoriOreGiorno.giorno) ||
        require("./tony-riepilogo-lavori-ore-giorno").oggiIsoRoma();
      const parsed = tonyWantsRiepilogoLavoriOreOggi(message, giornoBase);
      if (!parsed) return null;
      const fonte = a.riepilogoLavoriOreFonte;
      const fonteOk = fonte && Array.isArray(fonte.lavori) && Array.isArray(fonte.oreRighe);
      const periodi = Array.isArray(parsed.periodi) && parsed.periodi.length ? parsed.periodi : [parsed.periodo];
      const multi = periodi.length >= 2;
      const periodoDiversoDaOggi = parsed.periodo && parsed.periodo.tipo !== "oggi";
      if ((multi || periodoDiversoDaOggi) && !fonteOk) return null;
      let riepilogo = a.riepilogoLavoriOreGiorno;
      if (fonteOk) {
        if (multi) {
          const riepiloghi = periodi.map((uno) =>
            buildRiepilogoLavoriOreGiorno(fonte.lavori, fonte.oreRighe, uno, giornoBase)
          );
          riepilogo = {
            giorno: giornoBase,
            periodo: riepiloghi[0] && riepiloghi[0].periodo,
            periodi: riepiloghi,
            lavoriOggi: riepiloghi[0] && riepiloghi[0].lavoriOggi,
            oreOggi: riepiloghi[0] && riepiloghi[0].oreOggi,
            lavoriSospesiAperti: riepiloghi[0] && riepiloghi[0].lavoriSospesiAperti,
            lavoriApertiRiepilogo: riepiloghi[0] && riepiloghi[0].lavoriApertiRiepilogo,
          };
        } else {
          riepilogo = buildRiepilogoLavoriOreGiorno(fonte.lavori, fonte.oreRighe, parsed.periodo, giornoBase);
        }
      }
      if (!riepilogo) return null;
      return formatRiepilogoLavoriOreOggiReply(parsed, riepilogo);
    },
  },
  {
    id: "query_lavori_sospesi",
    keywords: [
      /lavor\w*.{0,40}sospes/i,
      /sospes\w*.{0,40}lavor/i,
      /sospes[oi]\s+per\s+assenza/i,
      /semplicemente\s+sospes/i,
    ],
    tierRequired: "T2",
    domains: ["manodopera"],
    execute(ctx, message) {
      if (!tonyWantsElencoLavoriSospesi(message)) return null;
      const a = ctx.azienda || {};
      const elenco = Array.isArray(a.lavoriSospesiAperti)
        ? a.lavoriSospesiAperti
        : (a.riepilogoLavoriOreGiorno && a.riepilogoLavoriOreGiorno.lavoriSospesiAperti) || [];
      return formatElencoLavoriSospesiReply(elenco, message);
    },
  },
  {
    id: "query_scadenze",
    keywords: [/scadenze?/i, /affitt/i, /revisione/i, /assicurazione/i, /cosa\s+scade/i, /manutenzion/i, /scad(?:e|ono)\b/i],
    tierRequired: "T1",
    domains: ["scadenze", "macchine", "terreni"],
    execute(ctx, message) {
      const msg = normalizeItTony(message);
      if (messaggioHaSecondoDominioOltre(msg, "scadenze")) return null;
      if (/\btariff|clienti|preventiv|moviment|scort|guast/i.test(msg) && !/scaden|scad(?:e|ono)|manutenzion/i.test(msg)) {
        return null;
      }
      const a = ctx.azienda || {};
      const summary = typeof a.summaryScadenze === "string" ? a.summaryScadenze.trim() : "";
      const moduliAttivi = getModuliAttiviFromCtx(ctx);
      if (summary) return filterScadenzeQuickReplyText(summary, moduliAttivi);
      return "Non ho riepilogo scadenze disponibile al momento.";
    },
  },
  {
    id: "query_tariffa_costo",
    keywords: [
      /quanto\s+costa/i,
      /\bcosta\s+(aratur|erpic|diserb|potatur|vendemm|semin|trinci)/i,
      /\btariffa\s+(per|di)/i,
      /€\s*\/\s*ha/i,
      /euro\s+per\s+ettaro/i,
      /listino/i,
    ],
    tierRequired: "T2",
    domains: ["conto_terzi", "tariffe"],
    execute(ctx, message) {
      return resolveTariffaDeterministica(ctx.azienda, message);
    },
  },
  {
    id: "query_conteggi_clienti",
    keywords: [
      /quanti\s+clienti/i,
      /quante\s+clienti/i,
      /numero\s+(di\s+)?clienti/i,
      /clienti\s+attivi/i,
      /clienti\s+sospesi/i,
    ],
    tierRequired: "T2",
    domains: ["conto_terzi", "clienti"],
    execute(ctx, message) {
      const msg = normalizeItTony(message);
      const clienti = ctx.azienda && Array.isArray(ctx.azienda.clienti) ? ctx.azienda.clienti : [];
      if (!clienti.length) return "Non ho clienti nel contesto aziendale.";
      if (/\battiv/.test(msg)) {
        const n = clienti.filter((c) => String(c.stato || "").toLowerCase() === "attivo").length;
        return `Ci sono ${n} clienti attivi su ${clienti.length} totali.`;
      }
      if (/\bsospes/.test(msg)) {
        const n = clienti.filter((c) => String(c.stato || "").toLowerCase() === "sospeso").length;
        return `Ci sono ${n} clienti sospesi su ${clienti.length} totali.`;
      }
      if (/\barchiviat/.test(msg)) {
        const n = clienti.filter((c) => String(c.stato || "").toLowerCase() === "archiviato").length;
        return `Ci sono ${n} clienti archiviati su ${clienti.length} totali.`;
      }
      return `In anagrafica ci sono ${clienti.length} clienti.`;
    },
  },
  {
    id: "query_conteggi_preventivi",
    keywords: [/quanti\s+preventiv/i, /quante\s+preventiv/i, /numero\s+(di\s+)?preventiv/i],
    tierRequired: "T2",
    domains: ["conto_terzi", "preventivi"],
    execute(ctx, message) {
      const msg = normalizeItTony(message);
      const prev = ctx.azienda && Array.isArray(ctx.azienda.preventivi) ? ctx.azienda.preventivi : [];
      if (!prev.length) return "Non ho preventivi nel contesto aziendale.";
      if (/\bbozz/.test(msg)) {
        const n = prev.filter((p) => String(p.stato || "") === "bozza").length;
        return `Ci sono ${n} preventivi in bozza su ${prev.length} totali.`;
      }
      if (/\binviat/.test(msg)) {
        const n = prev.filter((p) => String(p.stato || "") === "inviato").length;
        return `Ci sono ${n} preventivi inviati su ${prev.length} totali.`;
      }
      if (/\baccettat/.test(msg)) {
        const n = prev.filter((p) => String(p.stato || "").includes("accettat")).length;
        return `Ci sono ${n} preventivi accettati su ${prev.length} totali.`;
      }
      return `In gestione ci sono ${prev.length} preventivi.`;
    },
  },
  {
    id: "query_conteggi_tariffe",
    keywords: [/quante\s+tariffe/i, /quanti\s+tariffe/i, /numero\s+(di\s+)?tariffe/i, /tariffe\s+attive/i],
    tierRequired: "T2",
    domains: ["conto_terzi", "tariffe"],
    execute(ctx, message) {
      const msg = normalizeItTony(message);
      const tar = ctx.azienda && Array.isArray(ctx.azienda.tariffe) ? ctx.azienda.tariffe : [];
      if (!tar.length) return "Non ho tariffe nel contesto aziendale.";
      if (/\battiv/.test(msg)) {
        const n = tar.filter((t) => t.attiva === true).length;
        return `Ci sono ${n} tariffe attive su ${tar.length} totali.`;
      }
      if (/\bdisattiv/.test(msg)) {
        const n = tar.filter((t) => t.attiva === false).length;
        return `Ci sono ${n} tariffe disattivate su ${tar.length} totali.`;
      }
      return `Nel listino ci sono ${tar.length} tariffe.`;
    },
  },
  {
    id: "query_movimenti_recenti",
    keywords: [
      /ultimi\s+movimenti/i,
      /movimenti\s+recenti/i,
      /ultimi\s+(carichi|scarichi)/i,
      /carichi\s+e\s+scarichi/i,
      /cosa\s+[eè]\s+(entrato|uscito)/i,
    ],
    tierRequired: "T4",
    domains: ["magazzino"],
    execute(ctx) {
      const a = ctx.azienda || {};
      const summary = typeof a.summaryMovimentiRecenti === "string" ? a.summaryMovimentiRecenti.trim() : "";
      if (summary) return summary;
      const mov = Array.isArray(a.movimentiRecenti) ? a.movimentiRecenti : [];
      if (!mov.length) return "Non risultano movimenti magazzino recenti nel contesto.";
      return `Ho ${mov.length} movimenti recenti in anagrafica; apri Movimenti per l'elenco completo filtrabile.`;
    },
  },
  {
    id: "query_guasti_aperti",
    keywords: [
      /guasti?\s+apert/i,
      /quanti\s+guasti/i,
      /guasti?\s+da\s+(risolver|ripar)/i,
      /officina/i,
      /\bquali\s+guasti\b/i,
      /\bci sono\s+guasti\b/i,
      /\bguasti\s+(non\s+)?(grav|liev|piccol|bloccant|ferm)/i,
      /\bguasti\s+(risolt|riparat|chius)/i,
      /\b(risolt|riparat|chius)\w*\s+guasti\b/i,
      /\bguasti\s+abbiamo\b/i,
    ],
    tierRequired: "T1",
    domains: ["macchine"],
    execute(ctx, message) {
      const msg = normalizeItTony(message);
      if (messaggioHaSecondoDominioOltre(msg, "guasti")) return null;
      if (/\bportami|\bapri\s+(la\s+)?pagina/i.test(msg)) return null;
      if (/\b(segnala|segnalare|nuovo guasto|registra)\b/i.test(msg)) return null;
      const azienda = (ctx && ctx.azienda) || {};
      const stato = filtroStatoGuastiDaMessaggio(message);
      const fonte =
        stato === "aperti"
          ? azienda.guastiAperti
          : Array.isArray(azienda.guastiTutti)
            ? azienda.guastiTutti
            : azienda.guastiAperti;
      return formatGuastiAperti(fonte, message);
    },
  },
];

/**
 * @param {{ message: string, history?: object[], ctx: object }} input
 * @returns {{ id: string, text: string, command?: object|null }|null}
 */
function tryTonyQuickReplies(input) {
  const message = input && input.message;
  const ctx = (input && input.ctx) || {};
  const history = input && input.history;
  if (shouldSkipQuickReply(message, ctx)) return null;
  const moduliAttivi = getModuliAttiviFromCtx(ctx);

  for (const entry of QUICK_REPLY_MAP) {
    const keywords = entry.keywords || [];
    const msgNorm = normalizeItTony(message);
    const matched = keywords.some((kw) => {
      if (kw instanceof RegExp) {
        const rx = new RegExp(kw.source, kw.flags.replace("g", ""));
        return rx.test(String(message || "")) || rx.test(msgNorm);
      }
      const needle = String(kw).toLowerCase();
      return String(message || "").toLowerCase().includes(needle) || msgNorm.includes(needle);
    });
    if (!matched) continue;
    if (!isQuickReplyAllowed(entry.id, moduliAttivi)) {
      return {
        id: entry.id + "_module_blocked",
        text: quickReplyBlockedMessage(entry.id, moduliAttivi),
        command: null,
      };
    }
    try {
      const text = entry.execute(ctx, message, history);
      if (text != null && String(text).trim()) {
        return { id: entry.id, text: String(text).trim(), command: null };
      }
    } catch (e) {
      console.warn("[Tony Quick Reply]", entry.id, e.message);
    }
  }
  return null;
}

module.exports = {
  QUICK_REPLY_MAP,
  tryTonyQuickReplies,
  resolveTariffaDeterministica,
  normalizeItTony,
  shouldSkipQuickReply,
  isTonyOperationalCreationIntent,
  isTonyRegistrazioneCampoIntent,
  isTonySegnaOreIntent,
  isTonyPreventivoFormFieldCorrection,
};

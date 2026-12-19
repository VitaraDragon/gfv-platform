/**
 * Copia CommonJS fedele della logica shortlist client
 * (`core/services/manodopera-sostituti-shortlist-logic.js` + policy/skill minime).
 * Tony usa queste funzioni; non ricalcola ranking in chat.
 *
 * @module functions/manodopera-shortlist-logic
 */

const SHORTLIST_MIN_STELLE_DEFAULT = 2;
const SHORTLIST_MAX_CANDIDATI = 4;
const LAVORO_STATI_IMPEGNO = Object.freeze(["assegnato", "in_corso"]);
const DISPONIBILITA_LIBERO = "libero";
const DISPONIBILITA_IMPEGNATO = "impegnato";
const DISPONIBILITA_SPOSTABILE = "spostabile";
const ALLOW_IMPEGNATO_IN_SHORTLIST = true;

const SKILL_ID_TRATTAMENTI = "trattamenti";
const SKILL_ID_GUIDA_TRATTORE = "guida_trattore";
const SKILL_ID_RACCOLTA_MANUALE = "raccolta_manuale";
const SKILL_ID_RACCOLTA_MECCANICA = "raccolta_meccanica";
const SKILL_ID_MANUTENZIONE = "manutenzione";
const SKILL_ID_ALTRO = "altro";

const SOTTOCATEGORIA_TO_SKILL_ID = Object.freeze({
  trattamenti_manuale: SKILL_ID_TRATTAMENTI,
  trattamenti_meccanico: SKILL_ID_TRATTAMENTI,
});

const CATEGORIA_PRINCIPALE_TO_SKILL_ID = Object.freeze({
  manutenzione: SKILL_ID_MANUTENZIONE,
  altro: SKILL_ID_ALTRO,
});

const MANODOPERA_SKILL_IDS = Object.freeze([
  "lavorazione_terreno_generale",
  "lavorazione_terreno_tra_file",
  "lavorazione_terreno_sulla_fila",
  SKILL_ID_TRATTAMENTI,
  "concimazione_manuale",
  "concimazione_meccanico",
  "potatura_manuale",
  "potatura_meccanico",
  SKILL_ID_RACCOLTA_MANUALE,
  SKILL_ID_RACCOLTA_MECCANICA,
  "gestione_verde_manuale",
  "gestione_verde_meccanico",
  "semina_piantagione_manuale",
  "semina_piantagione_meccanico",
  "semina_piantagione_impianto",
  "diserbo_manuale",
  "diserbo_meccanico",
  SKILL_ID_MANUTENZIONE,
  SKILL_ID_ALTRO,
  SKILL_ID_GUIDA_TRATTORE,
]);

const SKILL_ID_SET = new Set(MANODOPERA_SKILL_IDS);

const TIPO_OPERAIO_DEFAULT_SKILL_IDS = Object.freeze({
  trattorista: [SKILL_ID_GUIDA_TRATTORE],
  meccanico: [SKILL_ID_MANUTENZIONE],
  elettricista: [SKILL_ID_MANUTENZIONE],
  semplice: [],
  specializzato: [],
  altro: [],
});

const CARRO_RACCOLTA_FRUTTA_RULE = Object.freeze({
  skillIdRichiesta: SKILL_ID_RACCOLTA_MECCANICA,
  minPersoneDefault: 4,
  attrezzoTag: "carro_raccolta",
  nomeAttrezzoKeywords: ["carro", "raccoglit"],
});

const PRIORITA_LIVELLI = Object.freeze({
  critico: 3,
  normale: 2,
  scalabile: 1,
});
const PRIORITA_DEFAULT = "normale";

const SOSTITUZIONE_SCORE_WEIGHTS = Object.freeze({
  stelle: 10,
  bonusLibero: 5,
  bonusSpostabile: 2,
  penalitaOrigineSottoSoglia: 4,
  bonusStessoTerreno: 3,
  bonusStessoPodere: 2,
  penalitaPerKm: 0.2,
  penalitaDistanzaMax: 3,
});

function normalizeSkillCodice(value) {
  return String(value || "")
    .toLowerCase()
    .trim();
}

function resolveSkillIdFromSottocategoriaCodice(sottocategoriaCodice) {
  const code = normalizeSkillCodice(sottocategoriaCodice);
  if (!code) return null;
  if (SOTTOCATEGORIA_TO_SKILL_ID[code]) return SOTTOCATEGORIA_TO_SKILL_ID[code];
  if (SKILL_ID_SET.has(code)) return code;
  return null;
}

function isVendemmiaTipoLavoroNome(tipoLavoroNome) {
  return /\bvendemmia\b/i.test(tipoLavoroNome || "");
}

function resolveSkillIdsFromTipoLavoro(input = {}) {
  const ids = new Set();
  const nome = input.tipoLavoroNome || "";
  const sotto = normalizeSkillCodice(input.sottocategoriaCodice);
  const cat = normalizeSkillCodice(input.categoriaCodice);

  if (cat && CATEGORIA_PRINCIPALE_TO_SKILL_ID[cat]) {
    ids.add(CATEGORIA_PRINCIPALE_TO_SKILL_ID[cat]);
  }

  const fromSotto = resolveSkillIdFromSottocategoriaCodice(sotto);
  if (fromSotto) {
    if (isVendemmiaTipoLavoroNome(nome) && fromSotto === SKILL_ID_RACCOLTA_MECCANICA) {
      ids.add(SKILL_ID_RACCOLTA_MANUALE);
    } else {
      ids.add(fromSotto);
    }
  }
  return Array.from(ids);
}

function isCarroRaccoltaFruttaAttrezzo(attrezzo, opts = {}) {
  if (!attrezzo || typeof attrezzo !== "object") return false;
  if (isVendemmiaTipoLavoroNome(opts.tipoLavoroNome)) return false;
  const tags = attrezzo.skillTags || attrezzo.manodoperaTags;
  if (Array.isArray(tags) && tags.includes(CARRO_RACCOLTA_FRUTTA_RULE.attrezzoTag)) {
    return true;
  }
  const nome = normalizeSkillCodice(String(attrezzo.nome || ""));
  if (!nome) return false;
  if (/vendemmia|uva/.test(nome)) return false;
  return CARRO_RACCOLTA_FRUTTA_RULE.nomeAttrezzoKeywords.some((kw) => nome.includes(kw));
}

function resolveRequiredSkillsForLavoro(lavoroContext = {}) {
  const skillIds = new Set(
    resolveSkillIdsFromTipoLavoro({
      tipoLavoroNome: lavoroContext.tipoLavoroNome,
      sottocategoriaCodice: lavoroContext.sottocategoriaCodice,
      categoriaCodice: lavoroContext.categoriaCodice,
    })
  );
  let equipaggioMinimo = null;
  if (
    isCarroRaccoltaFruttaAttrezzo(lavoroContext.attrezzo, {
      tipoLavoroNome: lavoroContext.tipoLavoroNome,
    })
  ) {
    skillIds.add(CARRO_RACCOLTA_FRUTTA_RULE.skillIdRichiesta);
    const minFromAttrezzo = lavoroContext.attrezzo && lavoroContext.attrezzo.minPersoneEquipaggio;
    equipaggioMinimo =
      typeof minFromAttrezzo === "number" && minFromAttrezzo > 0
        ? minFromAttrezzo
        : CARRO_RACCOLTA_FRUTTA_RULE.minPersoneDefault;
  }
  const minDirect = lavoroContext.attrezzo && lavoroContext.attrezzo.minPersoneEquipaggio;
  if (equipaggioMinimo == null && typeof minDirect === "number" && minDirect > 0) {
    equipaggioMinimo = minDirect;
  }
  const hasMacchina =
    Boolean(lavoroContext.macchinaId) || Boolean(lavoroContext.operatoreMacchinaId);
  if (hasMacchina && isVendemmiaTipoLavoroNome(lavoroContext.tipoLavoroNome)) {
    skillIds.add(SKILL_ID_GUIDA_TRATTORE);
  }
  return {
    skillIds: Array.from(skillIds),
    equipaggioMinimo,
  };
}

function getDefaultDeclaredSkillIdsForTipoOperaio(tipoOperaio) {
  const key = normalizeSkillCodice(tipoOperaio);
  return [...(TIPO_OPERAIO_DEFAULT_SKILL_IDS[key] || [])];
}

function resolvePrioritaLavoro(lavoro = {}) {
  const raw = lavoro.prioritaOperativa || lavoro.priorita;
  if (raw && Object.prototype.hasOwnProperty.call(PRIORITA_LIVELLI, raw)) {
    return raw;
  }
  if (lavoro.sospendibile === true || lavoro.ritardabile === true) {
    return "scalabile";
  }
  return PRIORITA_DEFAULT;
}

function getPrioritaRank(priorita) {
  return PRIORITA_LIVELLI[priorita] ?? PRIORITA_LIVELLI[PRIORITA_DEFAULT];
}

function isLavoroPrestabile(lavoroOrigine, lavoroDestinazione) {
  if (!lavoroOrigine) return false;
  if (lavoroOrigine.sospendibile === true || lavoroOrigine.ritardabile === true) {
    return true;
  }
  const pOrig = getPrioritaRank(resolvePrioritaLavoro(lavoroOrigine));
  const pDest = getPrioritaRank(resolvePrioritaLavoro(lavoroDestinazione || {}));
  return pOrig < pDest;
}

/**
 * Senza lavoro di destinazione: spostabile se origine sospendibile/ritardabile
 * o priorità non alta (non critico), come in Impegni giornalieri.
 * @param {Object|null} lavoroOrigine
 * @returns {boolean}
 */
function isLavoroPrestabileSenzaDestinazione(lavoroOrigine) {
  if (!lavoroOrigine) return false;
  if (lavoroOrigine.sospendibile === true || lavoroOrigine.ritardabile === true) {
    return true;
  }
  return resolvePrioritaLavoro(lavoroOrigine) !== "critico";
}

function computeShortlistScore(candidato, weights = SOSTITUZIONE_SCORE_WEIGHTS) {
  let score = (candidato.stelleMinime || 0) * (weights.stelle || 0);
  if (candidato.disponibilita === "libero") score += weights.bonusLibero || 0;
  if (candidato.disponibilita === "spostabile") score += weights.bonusSpostabile || 0;
  if (candidato.origineSottoSogliaDopoPrestito) {
    score -= weights.penalitaOrigineSottoSoglia || 0;
  }
  if (candidato.stessoTerreno) score += weights.bonusStessoTerreno || 0;
  else if (candidato.stessoPodere) score += weights.bonusStessoPodere || 0;
  if (candidato.distanzaKm != null && Number.isFinite(Number(candidato.distanzaKm))) {
    const km = Math.max(0, Number(candidato.distanzaKm));
    const pen = Math.min(
      km * (weights.penalitaPerKm || 0),
      weights.penalitaDistanzaMax != null ? weights.penalitaDistanzaMax : Infinity
    );
    score -= pen;
  }
  return score;
}

function normalizeProfiloSkills(profilo) {
  const dichiarateRaw = (profilo && profilo.skillDichiarate) || [];
  const dichiarate = [];
  const seen = new Set();
  for (const raw of dichiarateRaw) {
    const id = typeof raw === "string" ? raw.trim() : raw && raw.skillId;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    dichiarate.push(id);
  }
  const calcolate = Array.isArray(profilo && profilo.skillCalcolate)
    ? profilo.skillCalcolate
    : [];
  return { skillDichiarate: dichiarate, skillCalcolate: calcolate };
}

function applyTipoOperaioDefaults(profilo, tipoOperaio) {
  const norm = normalizeProfiloSkills(profilo);
  const defaults = getDefaultDeclaredSkillIdsForTipoOperaio(tipoOperaio);
  const set = new Set(norm.skillDichiarate);
  for (const id of defaults) set.add(id);
  return {
    skillDichiarate: Array.from(set),
    skillCalcolate: norm.skillCalcolate,
  };
}

function getMinStelleSuSkillRichieste(profilo, requiredSkillIds) {
  if (!requiredSkillIds.length) return SHORTLIST_MIN_STELLE_DEFAULT;
  const dichiarate = new Set((profilo && profilo.skillDichiarate) || []);
  const calcolate = new Map(
    ((profilo && profilo.skillCalcolate) || []).map((r) => [r.skillId, r.stelle])
  );
  let min = 5;
  for (const skillId of requiredSkillIds) {
    let stelle = calcolate.has(skillId) ? calcolate.get(skillId) : 0;
    if (!stelle && dichiarate.has(skillId)) stelle = 2;
    min = Math.min(min, stelle);
  }
  return min;
}

function operaioQualificatoPerSkill(profilo, requiredSkillIds) {
  if (!requiredSkillIds.length) return true;
  return getMinStelleSuSkillRichieste(profilo, requiredSkillIds) >= SHORTLIST_MIN_STELLE_DEFAULT;
}

function buildOperaioSquadreMap(squadre) {
  const map = new Map();
  for (const s of squadre || []) {
    const capo = s.caposquadraId;
    if (!capo) continue;
    for (const oid of s.operai || []) {
      if (!oid) continue;
      if (!map.has(oid)) map.set(oid, new Set());
      map.get(oid).add(capo);
    }
  }
  return map;
}

function findImpegnoLavoroOperaio(operaioId, lavori, squadreMap, excludeLavoroId) {
  for (const lav of lavori || []) {
    const id = lav.id;
    const stato = lav.stato;
    if (id === excludeLavoroId) continue;
    if (!LAVORO_STATI_IMPEGNO.includes(stato)) continue;
    if (lav.operaioId === operaioId) return lav;
    const capi = squadreMap.get(operaioId);
    if (capi && lav.caposquadraId && capi.has(lav.caposquadraId)) return lav;
  }
  return null;
}

function resolveAnagraficaPrevistiIds(lavoro, squadre) {
  if (!lavoro) return [];
  if (lavoro.operaioId) return [lavoro.operaioId];
  if (lavoro.caposquadraId) {
    const sq = (squadre || []).find((s) => s.caposquadraId === lavoro.caposquadraId);
    return [...((sq && sq.operai) || [])].filter(Boolean);
  }
  return [];
}

function resolvePrevistiOperaioIds(lavoro, squadreList = []) {
  return resolveAnagraficaPrevistiIds(lavoro, squadreList);
}

function classifyDisponibilitaCandidato(options = {}) {
  const { impegno, lavoroDestinazione, isPrestabile = isLavoroPrestabile } = options;
  if (!impegno) {
    return {
      disponibilita: DISPONIBILITA_LIBERO,
      richiedeConfermaSpostamento: false,
    };
  }
  if (isPrestabile(impegno, lavoroDestinazione)) {
    return {
      disponibilita: DISPONIBILITA_SPOSTABILE,
      richiedeConfermaSpostamento: true,
    };
  }
  return {
    disponibilita: DISPONIBILITA_IMPEGNATO,
    richiedeConfermaSpostamento: true,
  };
}

function evaluateEquipaggioMinimo(options = {}) {
  const minPersone =
    typeof options.minPersone === "number" && options.minPersone > 0
      ? options.minPersone
      : null;
  const previstiIds = [...(options.previstiIds || [])].filter(Boolean);
  const assenti = new Set((options.assentiIds || []).filter(Boolean));
  const sostitutiIds = [...(options.sostitutiIds || []).filter(Boolean)];
  const assentiInPrevisti = previstiIds.filter((id) => assenti.has(id)).length;
  const attivi = Math.max(0, previstiIds.length - assentiInPrevisti + sostitutiIds.length);
  if (minPersone == null) {
    return {
      applicabile: false,
      attivi,
      minPersone: null,
      incompleto: false,
      mancanti: 0,
    };
  }
  const mancanti = Math.max(0, minPersone - attivi);
  return {
    applicabile: true,
    attivi,
    minPersone,
    incompleto: attivi < minPersone,
    mancanti,
  };
}

function wouldOrigineFallBelowMin(options = {}) {
  const {
    lavoroOrigine,
    squadreList = [],
    minPersoneOrigine = null,
    operaioDaPrestareId,
  } = options;
  if (!lavoroOrigine || !operaioDaPrestareId || minPersoneOrigine == null) {
    return false;
  }
  const previsti = resolvePrevistiOperaioIds(lavoroOrigine, squadreList);
  const evalRes = evaluateEquipaggioMinimo({
    minPersone: minPersoneOrigine,
    previstiIds: previsti,
    assentiIds: [operaioDaPrestareId],
    sostitutiIds: [],
  });
  return evalRes.incompleto;
}

function rankAndLimitShortlist(candidati) {
  const orderDisp = {
    [DISPONIBILITA_LIBERO]: 0,
    [DISPONIBILITA_SPOSTABILE]: 1,
    [DISPONIBILITA_IMPEGNATO]: 2,
  };
  return [...(candidati || [])]
    .map((c) => ({
      ...c,
      score: c.score != null ? c.score : computeShortlistScore(c),
    }))
    .filter((c) => {
      if (c.disponibilita === DISPONIBILITA_IMPEGNATO && !ALLOW_IMPEGNATO_IN_SHORTLIST) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const da = orderDisp[a.disponibilita] ?? 3;
      const db = orderDisp[b.disponibilita] ?? 3;
      if (da !== db) return da - db;
      if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
      if ((b.stelleMinime || 0) !== (a.stelleMinime || 0)) {
        return (b.stelleMinime || 0) - (a.stelleMinime || 0);
      }
      const ka =
        a.distanzaKm != null && Number.isFinite(Number(a.distanzaKm))
          ? Number(a.distanzaKm)
          : Number.POSITIVE_INFINITY;
      const kb =
        b.distanzaKm != null && Number.isFinite(Number(b.distanzaKm))
          ? Number(b.distanzaKm)
          : Number.POSITIVE_INFINITY;
      if (ka !== kb) return ka - kb;
      return 0;
    })
    .slice(0, SHORTLIST_MAX_CANDIDATI);
}

/**
 * Ranking Tony: liberi poi spostabili, stelle decrescenti. Esclude impegnati
 * e chi farebbe scendere l'origine sotto il minimo.
 * @param {Array<Object>} candidati
 * @param {number} [limit]
 */
function rankCandidatiLiberiPoiSpostabili(candidati, limit = 12) {
  const orderDisp = {
    [DISPONIBILITA_LIBERO]: 0,
    [DISPONIBILITA_SPOSTABILE]: 1,
  };
  return [...(candidati || [])]
    .filter((c) => c && (c.disponibilita === DISPONIBILITA_LIBERO || c.disponibilita === DISPONIBILITA_SPOSTABILE))
    .filter((c) => !c.origineSottoSogliaDopoPrestito)
    .sort((a, b) => {
      const da = orderDisp[a.disponibilita] ?? 3;
      const db = orderDisp[b.disponibilita] ?? 3;
      if (da !== db) return da - db;
      if ((b.stelleMinime || 0) !== (a.stelleMinime || 0)) {
        return (b.stelleMinime || 0) - (a.stelleMinime || 0);
      }
      return String(a.nome || "").localeCompare(String(b.nome || ""), "it");
    })
    .slice(0, limit);
}

module.exports = {
  SHORTLIST_MIN_STELLE_DEFAULT,
  SHORTLIST_MAX_CANDIDATI,
  LAVORO_STATI_IMPEGNO,
  DISPONIBILITA_LIBERO,
  DISPONIBILITA_IMPEGNATO,
  DISPONIBILITA_SPOSTABILE,
  SKILL_ID_GUIDA_TRATTORE,
  SKILL_ID_MANUTENZIONE,
  TIPO_OPERAIO_DEFAULT_SKILL_IDS,
  normalizeSkillCodice,
  resolveRequiredSkillsForLavoro,
  getDefaultDeclaredSkillIdsForTipoOperaio,
  isLavoroPrestabile,
  isLavoroPrestabileSenzaDestinazione,
  computeShortlistScore,
  applyTipoOperaioDefaults,
  getMinStelleSuSkillRichieste,
  operaioQualificatoPerSkill,
  buildOperaioSquadreMap,
  findImpegnoLavoroOperaio,
  classifyDisponibilitaCandidato,
  evaluateEquipaggioMinimo,
  wouldOrigineFallBelowMin,
  rankAndLimitShortlist,
  rankCandidatiLiberiPoiSpostabili,
};

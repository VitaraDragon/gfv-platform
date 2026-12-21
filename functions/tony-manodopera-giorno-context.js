/**
 * Context Builder — snapshot manodopera del giorno (roster + shortlist materializzata).
 * Pure + fetch Firestore. Tony legge questo JSON; non ricalcola candidati.
 *
 * @module functions/tony-manodopera-giorno-context
 */

const {
  DISPONIBILITA_LIBERO,
  DISPONIBILITA_SPOSTABILE,
  SKILL_ID_GUIDA_TRATTORE,
  SKILL_ID_MANUTENZIONE,
  TIPO_OPERAIO_DEFAULT_SKILL_IDS,
  resolveRequiredSkillsForLavoro,
  applyTipoOperaioDefaults,
  getMinStelleSuSkillRichieste,
  operaioQualificatoPerSkill,
  buildOperaioSquadreMap,
  findImpegnoLavoroOperaio,
  classifyDisponibilitaCandidato,
  wouldOrigineFallBelowMin,
  rankCandidatiLiberiPoiSpostabili,
  isLavoroPrestabileSenzaDestinazione,
} = require("./manodopera-shortlist-logic");

const LAVORO_STATI_VISTA = Object.freeze(["assegnato", "in_corso", "in_standby", "sospeso"]);
const TZ_ROMA = "Europe/Rome";
const CACHE_TTL_MS = 60 * 1000;

/** @type {Map<string, { payload: object, expiresAt: number }>} */
const manodoperaGiornoCache = new Map();

const MESI_IT = Object.freeze({
  gennaio: 1,
  febbraio: 2,
  marzo: 3,
  aprile: 4,
  maggio: 5,
  giugno: 6,
  luglio: 7,
  agosto: 8,
  settembre: 9,
  ottobre: 10,
  novembre: 11,
  dicembre: 12,
});

const WEEKDAY_IT = Object.freeze({
  domenica: 0,
  lunedi: 1,
  martedi: 2,
  mercoledi: 3,
  giovedi: 4,
  venerdi: 5,
  sabato: 6,
});

const WEEKDAY_LABEL = Object.freeze([
  "domenica",
  "lunedì",
  "martedì",
  "mercoledì",
  "giovedì",
  "venerdì",
  "sabato",
]);

const MESE_LABEL = Object.freeze([
  "",
  "gennaio",
  "febbraio",
  "marzo",
  "aprile",
  "maggio",
  "giugno",
  "luglio",
  "agosto",
  "settembre",
  "ottobre",
  "novembre",
  "dicembre",
]);

const TIPO_LAVORO_FILTRI = Object.freeze([
  { re: /\b(?:a|ad)\s+potar|\bpotar|\bpotatur/, keys: ["potatur", "potare"] },
  { re: /\b(?:a|ad)\s+arat|\baratur|\barare/, keys: ["aratur", "arare"] },
  { re: /\bvendemm/, keys: ["vendemm"] },
  { re: /\btrattament|\btrattar/, keys: ["trattament"] },
  { re: /\braccolt|\braccoglier|\bvendemmi/, keys: ["raccolt", "vendemm"] },
  { re: /\berpic/, keys: ["erpic"] },
  { re: /\btrinci/, keys: ["trinci"] },
  { re: /\bconcim/, keys: ["concim"] },
  { re: /\bdiserb/, keys: ["diserb"] },
  { re: /\bsemin/, keys: ["semin"] },
]);

const GUASTO_ELETTRICO_RE =
  /elettric|batteria|\bluci\b|impianto|centralina|cablaggio|motorino\s+avviamento/i;

function normalizeMsg(message) {
  return String(message || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * @param {Date} [d]
 * @returns {string} YYYY-MM-DD in Europe/Rome
 */
function toGiornoKeyLocal(d = new Date()) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ_ROMA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const y = (parts.find((p) => p.type === "year") || {}).value;
  const m = (parts.find((p) => p.type === "month") || {}).value;
  const day = (parts.find((p) => p.type === "day") || {}).value;
  if (!y || !m || !day) return "";
  return `${y}-${m}-${day}`;
}

function parseGiornoKeyParts(giornoKey) {
  const m = String(giornoKey || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return { y: Number(m[1]), mo: Number(m[2]), d: Number(m[3]) };
}

function giornoKeyFromUtcParts(y, mo, d) {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function addDaysGiornoKey(giornoKey, n) {
  const p = parseGiornoKeyParts(giornoKey);
  if (!p) return "";
  return giornoKeyFromUtcParts(p.y, p.mo, p.d + Number(n || 0));
}

function weekdayOfGiornoKey(giornoKey) {
  const p = parseGiornoKeyParts(giornoKey);
  if (!p) return null;
  return new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay();
}

function isValidYmd(y, mo, d) {
  if (!y || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/**
 * Data chiesta nel messaggio. Default oggi, fuso Europe/Rome.
 * Giorni della settimana = prossima occorrenza, oggi incluso (si lavora anche sabato e domenica).
 *
 * @param {string} message
 * @param {Date} [now]
 * @returns {string} YYYY-MM-DD
 */
function parseGiornoRichiesto(message, now = new Date()) {
  const oggi = toGiornoKeyLocal(now instanceof Date ? now : new Date());
  const msg = normalizeMsg(message);
  if (!msg) return oggi;

  const named = msg.match(
    /\b(\d{1,2})\s+(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)(?:\s+(\d{4}))?\b/
  );
  if (named) {
    const day = Number(named[1]);
    const mo = MESI_IT[named[2]];
    let y = named[3] ? Number(named[3]) : Number(oggi.slice(0, 4));
    if (isValidYmd(y, mo, day)) {
      let key = giornoKeyFromUtcParts(y, mo, day);
      if (!named[3] && key < oggi) {
        y += 1;
        key = giornoKeyFromUtcParts(y, mo, day);
      }
      return key;
    }
  }

  const slash = msg.match(/\b(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?\b/);
  if (slash) {
    const day = Number(slash[1]);
    const mo = Number(slash[2]);
    let y = slash[3] ? Number(slash[3]) : Number(oggi.slice(0, 4));
    if (y < 100) y += 2000;
    if (isValidYmd(y, mo, day)) {
      let key = giornoKeyFromUtcParts(y, mo, day);
      if (!slash[3] && key < oggi) {
        y += 1;
        key = giornoKeyFromUtcParts(y, mo, day);
      }
      return key;
    }
  }

  if (/\bdopodomani\b/.test(msg)) return addDaysGiornoKey(oggi, 2);
  if (/\bdomani\b/.test(msg)) return addDaysGiornoKey(oggi, 1);
  if (/\bieri\b/.test(msg)) return addDaysGiornoKey(oggi, -1);
  if (/\boggi\b/.test(msg)) return oggi;

  for (const [name, wd] of Object.entries(WEEKDAY_IT)) {
    if (new RegExp(`\\b${name}\\b`).test(msg)) {
      const todayWd = weekdayOfGiornoKey(oggi);
      const delta = (wd - todayWd + 7) % 7;
      return addDaysGiornoKey(oggi, delta);
    }
  }
  return oggi;
}

/**
 * @param {string} giornoKey
 * @param {Date} [now]
 * @returns {string}
 */
function formatGiornoEtichetta(giornoKey, now = new Date()) {
  const oggi = toGiornoKeyLocal(now instanceof Date ? now : new Date());
  if (!giornoKey) return "oggi";
  if (giornoKey === oggi) return "oggi";
  if (giornoKey === addDaysGiornoKey(oggi, 1)) return "domani";
  if (giornoKey === addDaysGiornoKey(oggi, 2)) return "dopodomani";
  if (giornoKey === addDaysGiornoKey(oggi, -1)) return "ieri";
  const p = parseGiornoKeyParts(giornoKey);
  if (!p) return giornoKey;
  const wd = weekdayOfGiornoKey(giornoKey);
  return `${WEEKDAY_LABEL[wd]} ${p.d} ${MESE_LABEL[p.mo]}`;
}

/**
 * @param {*} dataInizio
 * @returns {Date|null}
 */
function parseDataInizio(dataInizio) {
  if (dataInizio == null) return null;
  if (typeof dataInizio.toDate === "function") {
    try {
      return dataInizio.toDate();
    } catch (_) {
      return null;
    }
  }
  const d = new Date(dataInizio);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * @param {Object} lavoro
 * @returns {Date|null}
 */
function getLavoroDataFine(lavoro) {
  const di = parseDataInizio(lavoro && lavoro.dataInizio);
  const dur = lavoro && lavoro.durataPrevista != null ? Number(lavoro.durataPrevista) : NaN;
  if (!di || !Number.isFinite(dur) || dur < 1) return null;
  const end = new Date(di);
  end.setDate(end.getDate() + dur - 1);
  end.setHours(23, 59, 59, 999);
  return end;
}

/**
 * @param {string} giornoKey
 * @param {Object} lavoro
 * @returns {boolean}
 */
function lavoroCopreGiornoKey(giornoKey, lavoro) {
  if (!giornoKey || !lavoro) return false;
  if (!LAVORO_STATI_VISTA.includes(lavoro.stato || "assegnato")) return false;

  const di = parseDataInizio(lavoro.dataInizio);
  if (!di) {
    return ["assegnato", "in_corso", "in_standby"].includes(lavoro.stato);
  }

  const startKey = toGiornoKeyLocal(di);
  if (giornoKey < startKey) return false;
  // Come Impegni giornalieri: in corso / in attesa restano sul campo anche oltre la durata prevista.
  if (lavoro.stato === "in_corso" || lavoro.stato === "in_standby") {
    return true;
  }
  const dur = lavoro.durataPrevista != null ? Number(lavoro.durataPrevista) : NaN;
  if (!Number.isFinite(dur) || dur < 1) {
    return giornoKey === startKey;
  }
  const endKey = addDaysGiornoKey(startKey, dur - 1);
  return giornoKey <= endKey;
}

/**
 * @param {Object} lavoro
 * @param {string} giornoKey
 * @returns {Object}
 */
function getSlice(lavoro, giornoKey) {
  const empty = {
    assenti: [],
    sostituzioni: [],
    prestitiUscita: [],
    partecipazioni: [],
    shortlistCandidati: [],
  };
  if (!lavoro || !lavoro.equipaggioGiorno || !giornoKey) return empty;
  const s = lavoro.equipaggioGiorno[giornoKey] || {};
  return {
    assenti: [...(s.assenti || [])].filter(Boolean),
    sostituzioni: [...(s.sostituzioni || [])],
    prestitiUscita: [...(s.prestitiUscita || [])],
    partecipazioni: Array.isArray(s.partecipazioni) ? s.partecipazioni : [],
    shortlistCandidati: Array.isArray(s.shortlistCandidati) ? s.shortlistCandidati : [],
  };
}

/**
 * @param {Object} lavoro
 * @param {Array<Object>} squadre
 * @returns {string[]}
 */
function resolveAnagraficaPrevisti(lavoro, squadre) {
  if (!lavoro) return [];
  if (lavoro.operaioId) return [lavoro.operaioId];
  if (lavoro.caposquadraId) {
    const sq = (squadre || []).find((s) => s.caposquadraId === lavoro.caposquadraId);
    return [...((sq && sq.operai) || [])].filter(Boolean);
  }
  return [];
}

/**
 * @param {Object} slice
 * @param {Object} lavoro
 * @param {Array<Object>} squadre
 * @returns {{ previstiIds: string[], attiviIds: string[], assentiIds: string[], sostitutiIds: string[], rosterMaterializzato: boolean }}
 */
function resolveRosterIds(slice, lavoro, squadre) {
  const rosterMaterializzato = Array.isArray(slice.partecipazioni) && slice.partecipazioni.length > 0;
  if (rosterMaterializzato) {
    const previstiIds = [];
    const attiviIds = [];
    const assentiIds = [];
    const sostitutiIds = [];
    for (const p of slice.partecipazioni) {
      if (!p || !p.operaioId) continue;
      const st = p.stato;
      const orig = p.origine;
      if (
        st === "aggiunto" &&
        (orig === "sostituzione" || orig === "prestito_in")
      ) {
        sostitutiIds.push(p.operaioId);
        attiviIds.push(p.operaioId);
        continue;
      }
      if (orig === "sostituzione" || orig === "prestito_in") continue;
      previstiIds.push(p.operaioId);
      if (st === "previsto" || st === "aggiunto") attiviIds.push(p.operaioId);
      if (st === "assente" || st === "sostituito" || st === "prestato_out") {
        assentiIds.push(p.operaioId);
      }
    }
    return { previstiIds, attiviIds, assentiIds, sostitutiIds, rosterMaterializzato };
  }

  const previstiIds = resolveAnagraficaPrevisti(lavoro, squadre);
  const assentiIds = [
    ...new Set(
      [
        ...slice.assenti,
        lavoro.standbyOperaioId,
        lavoro.assenzaOperaioAssenteId,
      ].filter(Boolean)
    ),
  ];
  const sostitutiIds = [
    ...new Set(
      [
        ...slice.sostituzioni.map((x) => x && x.sostitutoOperaioId),
        lavoro.assenzaSostitutoOperaioId,
      ].filter(Boolean)
    ),
  ];
  const assentiSet = new Set(assentiIds);
  const attiviIds = [
    ...previstiIds.filter((id) => !assentiSet.has(id)),
    ...sostitutiIds,
  ];
  return { previstiIds, attiviIds, assentiIds, sostitutiIds, rosterMaterializzato: false };
}

/**
 * @param {string} giornoKey
 * @param {Object} assenza
 * @returns {boolean}
 */
function assenzaCopreGiorno(giornoKey, assenza) {
  if (!giornoKey || !assenza) return false;
  const da = assenza.dataInizioGiorno || assenza.dataInizio || "";
  const a = assenza.dataFineGiorno || assenza.dataFine || da;
  if (!da) return false;
  return giornoKey >= String(da).slice(0, 10) && giornoKey <= String(a).slice(0, 10);
}

function statoLavoroFamiliare(stato) {
  const s = String(stato || "assegnato");
  if (s === "in_standby") return "sospeso per assenza";
  if (s === "in_corso") return "in corso";
  if (s === "sospeso") return "sospeso";
  if (s === "assegnato") return "assegnato";
  return s.replace(/_/g, " ");
}

function nomeTerrenoOf(lavoro, terreniById) {
  if (!lavoro) return null;
  if (lavoro.terrenoNome) return lavoro.terrenoNome;
  if (lavoro.terreno && typeof lavoro.terreno === "object" && lavoro.terreno.nome) {
    return lavoro.terreno.nome;
  }
  if (typeof lavoro.terreno === "string" && lavoro.terreno.trim()) return lavoro.terreno;
  const id = lavoro.terrenoId;
  if (id && terreniById && terreniById.has(id)) {
    const t = terreniById.get(id);
    return (t && (t.nome || t.id)) || id;
  }
  return null;
}

function lavoroMatchFiltroTipo(lavoro, filtro) {
  if (!filtro) return true;
  const blob = normalizeMsg(
    [lavoro.tipoLavoro, lavoro.nome, lavoro.sottocategoriaCodice, lavoro.categoriaCodice]
      .filter(Boolean)
      .join(" ")
  );
  const keys = filtro.keys || [filtro.token].filter(Boolean);
  return keys.some((k) => blob.includes(normalizeMsg(k)));
}

/**
 * @param {string} message
 * @returns {{ token: string, keys: string[] }|null}
 */
function parseFiltroTipoLavoro(message) {
  const msg = normalizeMsg(message);
  if (!msg) return null;
  for (const f of TIPO_LAVORO_FILTRI) {
    if (f.re.test(msg)) return { token: f.keys[0], keys: f.keys };
  }
  return null;
}

function findAttrezzoForLavoro(lavoro, macchine) {
  if (!lavoro) return null;
  if (lavoro.attrezzo && typeof lavoro.attrezzo === "object") return lavoro.attrezzo;
  const id = lavoro.attrezzoId;
  if (!id) return null;
  return (macchine || []).find((m) => m && m.id === id) || null;
}

function minPersoneOrigineForLavoro(lavoro, macchine) {
  if (!lavoro) return null;
  const attrezzo = findAttrezzoForLavoro(lavoro, macchine);
  const req = resolveRequiredSkillsForLavoro({
    tipoLavoroNome: lavoro.tipoLavoro,
    sottocategoriaCodice: lavoro.sottocategoriaCodice,
    categoriaCodice: lavoro.categoriaCodice,
    attrezzo,
    macchinaId: lavoro.macchinaId,
    operatoreMacchinaId: lavoro.operatoreMacchinaId,
  });
  return req.equipaggioMinimo ?? null;
}

function skillIdsForLavoro(lavoro, macchine) {
  if (!lavoro) return [];
  const attrezzo = findAttrezzoForLavoro(lavoro, macchine);
  return (
    resolveRequiredSkillsForLavoro({
      tipoLavoroNome: lavoro.tipoLavoro,
      sottocategoriaCodice: lavoro.sottocategoriaCodice,
      categoriaCodice: lavoro.categoriaCodice,
      attrezzo,
      macchinaId: lavoro.macchinaId,
      operatoreMacchinaId: lavoro.operatoreMacchinaId,
    }).skillIds || []
  );
}

/**
 * Costruisce lo snapshot leggero per ctx.azienda.manodoperaGiorno.
 *
 * @param {Object} input
 * @param {string} input.giornoKey
 * @param {Array<Object>} input.lavori
 * @param {Array<Object>} input.squadre
 * @param {Array<Object>} input.assenze
 * @param {Array<Object>} input.operai
 * @param {Array<Object>} [input.profili]
 * @param {Array<Object>} [input.terreni]
 * @param {Array<Object>} [input.macchine]
 * @param {Date} [input.now]
 * @param {{ token: string, keys: string[] }|null} [input.filtroTipoLavoro]
 * @returns {Object}
 */
function buildManodoperaGiornoSnapshot(input = {}) {
  const now = input.now instanceof Date ? input.now : new Date();
  const {
    giornoKey = toGiornoKeyLocal(now),
    lavori = [],
    squadre = [],
    assenze = [],
    operai = [],
    profili = [],
    terreni = [],
    macchine = [],
    filtroTipoLavoro = null,
  } = input;

  const operaiById = new Map();
  for (const op of operai || []) {
    const id = op.id || op.uid;
    if (id) operaiById.set(id, op);
  }
  const nomeOf = (id) => {
    const op = operaiById.get(id);
    if (!op) return id;
    return [op.nome, op.cognome].filter(Boolean).join(" ") || op.email || id;
  };

  const terreniById = new Map();
  for (const t of terreni || []) {
    if (t && t.id) terreniById.set(t.id, t);
  }

  const profiliByUser = new Map();
  for (const row of profili || []) {
    const uid = row.userId || row.id;
    if (uid) profiliByUser.set(uid, row);
  }

  const assenzeConf = (assenze || []).filter(
    (a) =>
      String(a.stato || "").toLowerCase() === "confermata" &&
      assenzaCopreGiorno(giornoKey, a)
  );
  const assentiSet = new Set(assenzeConf.map((a) => a.operaioId).filter(Boolean));

  const lavoriGiornoAll = (lavori || []).filter((l) => lavoroCopreGiornoKey(giornoKey, l));
  const lavoriGiorno = filtroTipoLavoro
    ? lavoriGiornoAll.filter((l) => lavoroMatchFiltroTipo(l, filtroTipoLavoro))
    : lavoriGiornoAll;

  const perLavoro = [];
  const lavoriInStandbyAssenza = [];
  const impegnatiSet = new Set();
  const sostitutiSet = new Set();
  const prestatiSet = new Set();

  for (const lav of lavoriGiornoAll) {
    const slice = getSlice(lav, giornoKey);
    const ids = resolveRosterIds(slice, lav, squadre);
    for (const id of ids.attiviIds) impegnatiSet.add(id);
    for (const id of ids.sostitutiIds) sostitutiSet.add(id);
    for (const p of slice.prestitiUscita) {
      if (p && p.operaioId) prestatiSet.add(p.operaioId);
    }
    if (
      lav.manodoperaPrestata &&
      lav.manodoperaPrestata.operaioId &&
      (!lav.manodoperaPrestata.giornoKey || lav.manodoperaPrestata.giornoKey === giornoKey)
    ) {
      prestatiSet.add(lav.manodoperaPrestata.operaioId);
    }
  }

  for (const lav of lavoriGiorno) {
    const slice = getSlice(lav, giornoKey);
    const ids = resolveRosterIds(slice, lav, squadre);
    const tipoLavoro = lav.tipoLavoro || lav.nome || "";
    const row = {
      lavoroId: lav.id,
      lavoroNome: lav.nome || lav.tipoLavoro || lav.id,
      tipoLavoro,
      terreno: nomeTerrenoOf(lav, terreniById),
      terrenoId: lav.terrenoId || null,
      stato: lav.stato || "assegnato",
      statoEtichetta: statoLavoroFamiliare(lav.stato),
      caposquadraId: lav.caposquadraId || null,
      caposquadraNome: lav.caposquadraId ? nomeOf(lav.caposquadraId) : null,
      isSquadra: Boolean(lav.caposquadraId && !lav.operaioId),
      rosterMaterializzato: ids.rosterMaterializzato,
      previstiIds: ids.previstiIds,
      previstiNomi: ids.previstiIds.map(nomeOf),
      attiviIds: ids.attiviIds,
      attiviNomi: ids.attiviIds.map(nomeOf),
      assentiIds: ids.assentiIds,
      assentiNomi: ids.assentiIds.map(nomeOf),
      sostitutiIds: ids.sostitutiIds,
      sostitutiNomi: ids.sostitutiIds.map(nomeOf),
    };
    perLavoro.push(row);

    const inStandbyAssenza =
      lav.stato === "in_standby" &&
      (lav.standbyCausa === "assenza_personale" || lav.standbyOperaioId);
    if (inStandbyAssenza) {
      const shortlist = (slice.shortlistCandidati || []).slice(0, 4).map((c) => ({
        operaioId: c.operaioId,
        nome: c.nome || nomeOf(c.operaioId),
        disponibilita: c.disponibilita || null,
        motivo: c.motivo || null,
        stelleDisplay: c.stelleDisplay || null,
        richiedeConfermaSpostamento: !!c.richiedeConfermaSpostamento,
        impegnoLavoroNome: c.impegnoLavoroNome || null,
      }));
      lavoriInStandbyAssenza.push({
        lavoroId: lav.id,
        lavoroNome: row.lavoroNome,
        assenteOperaioId: lav.standbyOperaioId || lav.assenzaOperaioAssenteId || null,
        assenteNome: nomeOf(lav.standbyOperaioId || lav.assenzaOperaioAssenteId || ""),
        giornoKey: lav.standbyGiornoKey || giornoKey,
        shortlistCandidati: shortlist,
        shortlistMaterializzata: shortlist.length > 0,
        attiviNomi: row.attiviNomi,
        previstiNomi: row.previstiNomi,
      });
    }
  }

  const perOperaio = [];
  for (const op of operai || []) {
    const id = op.id || op.uid;
    if (!id) continue;
    const ruoli = Array.isArray(op.ruoli) ? op.ruoli : [];
    if (ruoli.length && !ruoli.includes("operaio") && !op.tipoOperaio) continue;
    let stato = "libero";
    let nota = "Libero";
    let lavoroNome = null;
    if (assentiSet.has(id)) {
      stato = "assente";
      nota = "Assente confermato";
    } else if (prestatiSet.has(id)) {
      stato = "prestato";
      nota = "Prestato ad altro lavoro";
    } else if (sostitutiSet.has(id)) {
      stato = "sostituto";
      const hit = perLavoro.find((r) => (r.sostitutiIds || []).includes(id));
      lavoroNome = hit ? hit.lavoroNome : null;
      nota = lavoroNome ? `Sostituto su «${lavoroNome}»` : "Sostituto";
    } else if (impegnatiSet.has(id)) {
      stato = "impegnato";
      const hitRows = lavoriGiornoAll;
      let hitNome = null;
      for (const lav of hitRows) {
        const ids = resolveRosterIds(getSlice(lav, giornoKey), lav, squadre);
        if ((ids.attiviIds || []).includes(id)) {
          hitNome = lav.nome || lav.tipoLavoro || lav.id;
          break;
        }
      }
      lavoroNome = hitNome;
      nota = lavoroNome ? `Impegnato su «${lavoroNome}»` : "Impegnato";
    }
    const profilo = applyTipoOperaioDefaults(
      profiliByUser.get(id) || { skillDichiarate: [], skillCalcolate: [] },
      op.tipoOperaio
    );
    perOperaio.push({
      operaioId: id,
      nome: nomeOf(id),
      tipoOperaio: op.tipoOperaio || null,
      statoDisponibilita: stato,
      lavoroNome,
      nota,
      skillDichiarate: profilo.skillDichiarate,
      skillCalcolate: profilo.skillCalcolate,
    });
  }

  const kpi = {
    totaleOperai: perOperaio.length,
    liberi: perOperaio.filter((r) => r.statoDisponibilita === "libero").length,
    impegnati: perOperaio.filter((r) =>
      ["impegnato", "sostituto"].includes(r.statoDisponibilita)
    ).length,
    assenti: perOperaio.filter((r) => r.statoDisponibilita === "assente").length,
    prestati: perOperaio.filter((r) => r.statoDisponibilita === "prestato").length,
    lavoriGiorno: perLavoro.length,
    lavoriInStandbyAssenza: lavoriInStandbyAssenza.length,
    shortlistMaterializzate: lavoriInStandbyAssenza.filter((l) => l.shortlistMaterializzata)
      .length,
  };

  const giornoEtichetta = formatGiornoEtichetta(giornoKey, now);
  const summary =
    `Manodopera ${giornoEtichetta}: ${kpi.liberi} liberi, ${kpi.impegnati} impegnati, ` +
    `${kpi.assenti} assenti, ${kpi.prestati} prestati, ${kpi.lavoriGiorno} lavori` +
    (kpi.lavoriInStandbyAssenza
      ? `, ${kpi.lavoriInStandbyAssenza} sospesi per assenza` +
        (kpi.shortlistMaterializzate
          ? ` (${kpi.shortlistMaterializzate} con shortlist salvata)`
          : "")
      : "") +
    ".";

  const lavoriMotore = lavoriGiornoAll.map((lav) => ({
    id: lav.id,
    nome: lav.nome,
    tipoLavoro: lav.tipoLavoro,
    stato: lav.stato,
    operaioId: lav.operaioId,
    caposquadraId: lav.caposquadraId,
    terrenoId: lav.terrenoId,
    sottocategoriaCodice: lav.sottocategoriaCodice,
    categoriaCodice: lav.categoriaCodice,
    macchinaId: lav.macchinaId,
    attrezzoId: lav.attrezzoId,
    operatoreMacchinaId: lav.operatoreMacchinaId,
    prioritaOperativa: lav.prioritaOperativa || lav.priorita || null,
    sospendibile: lav.sospendibile === true,
    ritardabile: lav.ritardabile === true,
    attrezzo: findAttrezzoForLavoro(lav, macchine),
  }));

  return {
    giornoKey,
    giornoEtichetta,
    summary,
    kpi,
    filtroTipoLavoro: filtroTipoLavoro ? filtroTipoLavoro.token : null,
    perLavoro: perLavoro.slice(0, 40),
    perOperaio: perOperaio.slice(0, 80),
    lavoriInStandbyAssenza: lavoriInStandbyAssenza.slice(0, 20),
    nessunLavoroMessaggio:
      perLavoro.length === 0
        ? `Per ${giornoEtichetta} non ci sono lavori programmati.`
        : null,
    _motore: {
      giornoKey,
      lavori: lavoriMotore,
      squadre: (squadre || []).map((s) => ({
        caposquadraId: s.caposquadraId,
        operai: s.operai || [],
      })),
      macchine: macchine || [],
      assentiIds: [...assentiSet],
      users: (operai || [])
        .map((op) => {
          const id = op.id || op.uid;
          return id ? { id, nome: nomeOf(id) } : null;
        })
        .filter(Boolean),
    },
  };
}

/**
 * Candidati per un ruolo/skill: stessa disponibilità della shortlist.
 * Liberi prima, poi spostabili (origine non sotto minimo), stelle decrescenti.
 *
 * @param {Object} snapshot
 * @param {{ skillIds?: string[], escludiOperaioId?: string|null, tipoOperaioPreferito?: string|null, lavoroDestinazione?: Object|null }} [opts]
 * @returns {Array<Object>}
 */
function buildCandidatiPerRuolo(snapshot, opts = {}) {
  if (!snapshot) return [];
  const skillIds = Array.isArray(opts.skillIds) ? opts.skillIds.filter(Boolean) : [];
  const escludi = opts.escludiOperaioId || null;
  const tipoPref = opts.tipoOperaioPreferito
    ? String(opts.tipoOperaioPreferito).toLowerCase()
    : null;
  const motore = snapshot._motore || {};
  const lavori = motore.lavori || [];
  const squadre = motore.squadre || [];
  const macchine = motore.macchine || [];
  const assentiSet = new Set(motore.assentiIds || []);
  const squadreMap = buildOperaioSquadreMap(squadre);
  const destReale = opts.lavoroDestinazione || null;
  const dest =
    destReale ||
    ({
      id: "__ruolo__",
      prioritaOperativa: "normale",
    });

  const giaSuDestinazione = new Set();
  if (destReale && destReale.id) {
    const rowDest = (snapshot.perLavoro || []).find((r) => r && r.lavoroId === destReale.id);
    if (rowDest) {
      for (const id of rowDest.attiviIds || []) if (id) giaSuDestinazione.add(id);
      for (const id of rowDest.previstiIds || []) if (id) giaSuDestinazione.add(id);
      for (const id of rowDest.sostitutiIds || []) if (id) giaSuDestinazione.add(id);
    }
    if (destReale.operaioId) giaSuDestinazione.add(destReale.operaioId);
    if (destReale.caposquadraId) {
      for (const [operaioId, capi] of squadreMap.entries()) {
        if (capi && capi.has(destReale.caposquadraId) && operaioId) {
          giaSuDestinazione.add(operaioId);
        }
      }
    }
  }

  const candidati = [];
  for (const op of snapshot.perOperaio || []) {
    const operaioId = op.operaioId;
    if (!operaioId || operaioId === escludi) continue;
    if (giaSuDestinazione.has(operaioId)) continue;
    if (assentiSet.has(operaioId) || op.statoDisponibilita === "assente") continue;

    const profilo = applyTipoOperaioDefaults(
      {
        skillDichiarate: op.skillDichiarate || [],
        skillCalcolate: op.skillCalcolate || [],
      },
      op.tipoOperaio
    );
    if (skillIds.length && !operaioQualificatoPerSkill(profilo, skillIds)) continue;

    const stelleMinime = skillIds.length
      ? stelleCalcolateSuSkill(profilo, skillIds)
      : stelleMaxDaProfilo(profilo);
    const impegno = findImpegnoLavoroOperaio(operaioId, lavori, squadreMap, dest.id);
    const { disponibilita, richiedeConfermaSpostamento } = classifyDisponibilitaCandidato({
      impegno,
      lavoroDestinazione: dest,
      isPrestabile: destReale
        ? undefined
        : function (origine) {
            return isLavoroPrestabileSenzaDestinazione(origine);
          },
    });
    if (disponibilita !== DISPONIBILITA_LIBERO && disponibilita !== DISPONIBILITA_SPOSTABILE) {
      continue;
    }
    const minOrigine = impegno ? minPersoneOrigineForLavoro(impegno, macchine) : null;
    const origineSottoSogliaDopoPrestito = impegno
      ? wouldOrigineFallBelowMin({
          lavoroOrigine: impegno,
          squadreList: squadre,
          minPersoneOrigine: minOrigine,
          operaioDaPrestareId: operaioId,
        })
      : false;
    if (origineSottoSogliaDopoPrestito) continue;

    candidati.push({
      operaioId,
      nome: op.nome,
      tipoOperaio: op.tipoOperaio || null,
      stelleMinime,
      stelleDisplay: formatStelleDisplay(stelleMinime),
      disponibilita,
      richiedeConfermaSpostamento,
      impegnoLavoroNome: impegno ? impegno.nome || impegno.tipoLavoro || null : null,
      origineSottoSogliaDopoPrestito,
      preferitoTipo: tipoPref ? String(op.tipoOperaio || "").toLowerCase() === tipoPref : false,
    });
  }

  const ranked = rankCandidatiLiberiPoiSpostabili(candidati, 12);
  if (!tipoPref) return ranked;
  const pref = ranked.filter((c) => c.preferitoTipo);
  const restSkill = ranked.filter((c) => !c.preferitoTipo);
  return [...pref, ...restSkill];
}

function stripMotore(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return snapshot;
  const { _motore, ...rest } = snapshot;
  return rest;
}

function matchPersonaByName(msg, persone) {
  let best = null;
  let bestLen = 0;
  for (const p of persone || []) {
    const id = p && (p.operaioId || p.id || p.uid);
    const nomeRaw = (p && p.nome) || "";
    const nome = normalizeMsg(nomeRaw);
    if (!id || !nome || nome.length < 3) continue;
    if (msg.includes(nome) && nome.length > bestLen) {
      best = { operaioId: id, nome: nomeRaw };
      bestLen = nome.length;
    }
    const tokens = nome.split(/\s+/).filter((t) => t.length >= 3);
    const allTokens =
      tokens.length > 1 &&
      tokens.every((t) => new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(msg));
    if (allTokens && nome.length > bestLen) {
      best = { operaioId: id, nome: nomeRaw };
      bestLen = nome.length;
    }
    const first = tokens[0];
    if (first && first.length >= 3 && new RegExp(`\\b${first}\\b`).test(msg) && first.length > bestLen) {
      best = { operaioId: id, nome: nomeRaw };
      bestLen = first.length;
    }
  }
  return best;
}

function collectPersoneAnagraficaGiorno(snapshot) {
  const out = [];
  const seen = new Set();
  const push = (id, nome) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    out.push({ operaioId: id, nome: nome || id });
  };
  for (const op of (snapshot && snapshot.perOperaio) || []) {
    push(op.operaioId, op.nome);
  }
  for (const lav of (snapshot && snapshot.perLavoro) || []) {
    if (lav && lav.caposquadraId) push(lav.caposquadraId, lav.caposquadraNome);
  }
  const users = snapshot && snapshot._motore && snapshot._motore.users;
  for (const u of users || []) {
    push(u && (u.id || u.operaioId || u.uid), u && u.nome);
  }
  return out;
}

function findOperaioByNameInMessage(snapshot, message) {
  const msg = normalizeMsg(message);
  if (!msg || !snapshot) return null;
  return matchPersonaByName(msg, collectPersoneAnagraficaGiorno(snapshot));
}

function lavoroDiOperaio(snapshot, operaioId) {
  if (!snapshot || !operaioId) return null;
  return (
    (snapshot.perLavoro || []).find(
      (r) =>
        (r.attiviIds || []).includes(operaioId) ||
        (r.previstiIds || []).includes(operaioId) ||
        (r.sostitutiIds || []).includes(operaioId) ||
        r.caposquadraId === operaioId
    ) || null
  );
}

function resolveRichiestaCandidati(snapshot, message) {
  const msg = normalizeMsg(message);
  if (!msg) return null;

  if (/\bsostitu/.test(msg) || /\bchi\s+puo\s+sostitu/.test(msg)) {
    const persona = findOperaioByNameInMessage(snapshot, message);
    if (persona) {
      const lavRow = lavoroDiOperaio(snapshot, persona.operaioId);
      const motoreLav =
        lavRow && snapshot._motore
          ? (snapshot._motore.lavori || []).find((l) => l.id === lavRow.lavoroId)
          : null;
      const skillIds = skillIdsForLavoro(
        motoreLav || { tipoLavoro: lavRow && lavRow.tipoLavoro },
        snapshot._motore && snapshot._motore.macchine
      );
      return {
        skillIds: skillIds.length ? skillIds : [],
        escludiOperaioId: persona.operaioId,
        ruoloEtichetta: persona.nome,
        lavoroDestinazione: motoreLav || null,
        vuotoMessaggio: `Per ${snapshot.giornoEtichetta || "oggi"} non c'è nessuno libero o spostabile per sostituire ${persona.nome}.`,
      };
    }
    if (/\bsostituire\b/.test(msg)) {
      return {
        skillIds: [],
        ruoloEtichetta: "operaio",
        vuotoMessaggio: `Per ${snapshot.giornoEtichetta || "oggi"} non c'è nessuno libero o spostabile.`,
      };
    }
  }

  if (/\btrattorist/.test(msg) || (/\btrattor/.test(msg) && /\b(liber|spostabil|chi)\b/.test(msg))) {
    return {
      skillIds: [SKILL_ID_GUIDA_TRATTORE],
      tipoOperaioPreferito: "trattorista",
      ruoloEtichetta: "trattorista",
      vuotoMessaggio: `${capitalizeGiorno(snapshot.giornoEtichetta)} non c'è nessun trattorista libero o spostabile.`,
    };
  }
  if (/\belettricist/.test(msg)) {
    return {
      skillIds: [SKILL_ID_MANUTENZIONE],
      tipoOperaioPreferito: "elettricista",
      ruoloEtichetta: "elettricista",
      vuotoMessaggio: `${capitalizeGiorno(snapshot.giornoEtichetta)} non c'è nessun elettricista libero o spostabile.`,
    };
  }
  if (/\bmeccanic/.test(msg)) {
    return {
      skillIds: [SKILL_ID_MANUTENZIONE],
      tipoOperaioPreferito: "meccanico",
      ruoloEtichetta: "meccanico",
      vuotoMessaggio: `${capitalizeGiorno(snapshot.giornoEtichetta)} non c'è nessun meccanico libero o spostabile.`,
    };
  }
  if (/\bspostabil/.test(msg) || /\bchi\s+e\s+liber/.test(msg) || /\bchi\s+sono\s+i\s+liberi/.test(msg)) {
    return {
      skillIds: [],
      ruoloEtichetta: "operaio",
      vuotoMessaggio: `${capitalizeGiorno(snapshot.giornoEtichetta)} non c'è nessun operaio libero o spostabile.`,
    };
  }
  return null;
}

function capitalizeGiorno(etichetta) {
  const s = String(etichetta || "oggi");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function isGuastoElettrico(guasto) {
  if (!guasto) return false;
  const blob = [guasto.macchina, guasto.dettagli, guasto.descrizione, guasto.gravita, guasto.tipo]
    .filter(Boolean)
    .join(" ");
  return GUASTO_ELETTRICO_RE.test(blob);
}

/**
 * @param {Array<Object>} guastiAperti
 * @returns {'elettricista'|'meccanico'}
 */
function resolveRuoloGuasto(guastiAperti) {
  const list = Array.isArray(guastiAperti) ? guastiAperti : [];
  if (list.some(isGuastoElettrico)) return "elettricista";
  return "meccanico";
}

function buildCandidatiGuasto(snapshot, guastiAperti) {
  const ruolo = resolveRuoloGuasto(guastiAperti);
  const list = buildCandidatiPerRuolo(snapshot, {
    skillIds: [SKILL_ID_MANUTENZIONE],
    tipoOperaioPreferito: ruolo,
  });
  return {
    ruoloPreferito: ruolo,
    candidati: list,
    vuotoMessaggio:
      list.length === 0
        ? `${capitalizeGiorno(snapshot && snapshot.giornoEtichetta)} non c'è nessun ${ruolo} libero o spostabile per il guasto.`
        : null,
  };
}

/**
 * Arricchisce lo snapshot in base alla domanda (filtro, candidati, guasti).
 * Toglie `_motore` prima di esporre il JSON a Tony.
 *
 * @param {Object} snapshot
 * @param {string} message
 * @param {{ guastiAperti?: Array<Object> }} [extras]
 * @returns {Object}
 */
function enrichManodoperaGiornoForMessage(snapshot, message, extras = {}) {
  if (!snapshot) return snapshot;
  const out = { ...snapshot };
  const richiesta = resolveRichiestaCandidati(snapshot, message);
  if (richiesta) {
    const candidati = buildCandidatiPerRuolo(snapshot, richiesta);
    out.candidatiPerRuolo = candidati.map((c) => ({
      operaioId: c.operaioId,
      nome: c.nome,
      tipoOperaio: c.tipoOperaio,
      stelleMinime: c.stelleMinime,
      stelleDisplay: c.stelleDisplay || formatStelleDisplay(c.stelleMinime),
      disponibilita: c.disponibilita,
      impegnoLavoroNome: c.impegnoLavoroNome,
    }));
    out.candidatiRuoloEtichetta = richiesta.ruoloEtichetta || null;
    out.candidatiVuotoMessaggio =
      candidati.length === 0 ? richiesta.vuotoMessaggio : null;
  }
  if (isGuastoManodoperaQuestion(message)) {
    const guasti = extras.guastiAperti || [];
    out.guastiAperti = guasti;
    const g = buildCandidatiGuasto(snapshot, guasti);
    out.candidatiGuasto = g.candidati.map((c) => ({
      operaioId: c.operaioId,
      nome: c.nome,
      tipoOperaio: c.tipoOperaio,
      stelleMinime: c.stelleMinime,
      stelleDisplay: c.stelleDisplay || formatStelleDisplay(c.stelleMinime),
      disponibilita: c.disponibilita,
      impegnoLavoroNome: c.impegnoLavoroNome,
    }));
    out.guastoRuoloPreferito = g.ruoloPreferito;
    out.candidatiGuastoVuotoMessaggio = g.vuotoMessaggio;
  }
  return stripMotore(out);
}

/**
 * Messaggio intenziona impegni/roster/shortlist manodopera del giorno?
 * @param {string} message
 * @returns {boolean}
 */
function isManodoperaGiornoQuestion(message) {
  const msg = normalizeMsg(message);
  if (!msg) return false;
  if (isGuastoManodoperaQuestion(message)) return true;
  if (
    /\b(chi\s+e\s+libero|chi\s+sono\s+i\s+liberi|operai\s+liberi|chi\s+lavor[ao]|chi\s+c.?e\s+oggi|cosa\s+fanno|quali\s+lavori|chi\s+e\s+spostabile|chi\s+sono\s+gli\s+spostabili|operai\s+spostabili|impegni\s+(di\s+)?(oggi|giorno)|roster|chi\s+e\s+assente|assenze?\s+(di\s+)?oggi|chi\s+manca|equipaggio|sostitu(ti|zioni|to|ire)|shortlist|candidati\s+sostitu|chi\s+puo\s+sostitu)/.test(
      msg
    )
  ) {
    return true;
  }
  if (/\b(liberi|impegnati|assenti|spostabili)\b/.test(msg) && /\b(oggi|giorno|manodopera|squadra|domani|dopodomani|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica)\b/.test(msg)) {
    return true;
  }
  if (/\b(a\s+potar|in\s+potatur|chi\s+c.?e\b)/.test(msg) && /\b(oggi|domani|operai|potar)/.test(msg)) {
    return true;
  }
  return false;
}

/**
 * Domanda su chi può occuparsi di un guasto.
 * @param {string} message
 * @returns {boolean}
 */
function isGuastoManodoperaQuestion(message) {
  const msg = normalizeMsg(message);
  if (!msg || !/\bguast/.test(msg)) return false;
  return /\b(chi|qualcuno|liber|risolver|riparar|sistemare|aggiust)/.test(msg);
}

/**
 * @param {string} pagePath
 * @returns {boolean}
 */
function isManodoperaPagePath(pagePath) {
  return /manodopera|gestione-lavori|impegni-giornalieri|gestione-operai|gestione-squadre|validazione-ore|segnatura-ore/i.test(
    String(pagePath || "")
  );
}

function cacheGet(key) {
  const entry = manodoperaGiornoCache.get(key);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    manodoperaGiornoCache.delete(key);
    return null;
  }
  return entry.payload;
}

function cacheSet(key, payload) {
  manodoperaGiornoCache.set(key, { payload, expiresAt: Date.now() + CACHE_TTL_MS });
}

function clearManodoperaGiornoCache() {
  manodoperaGiornoCache.clear();
}

async function fetchRawManodoperaGiorno(db, tenantId, options = {}) {
  const tenantRef = db.collection("tenants").doc(tenantId);
  const [lavoriSnap, squadreSnap, assenzeSnap, usersSnap, profiliSnap, terreniSnap, macchineSnap] =
    await Promise.all([
      tenantRef.collection("lavori").limit(200).get(),
      tenantRef.collection("squadre").limit(50).get(),
      tenantRef.collection("assenzeOperai").where("stato", "==", "confermata").limit(100).get(),
      db.collection("users").where("tenantId", "==", tenantId).limit(150).get(),
      tenantRef.collection("profiliManodopera").limit(150).get(),
      tenantRef.collection("terreni").limit(200).get(),
      tenantRef.collection("macchine").limit(100).get(),
    ]);

  const lavori = lavoriSnap.docs.map((d) => {
    const data = d.data() || {};
    return {
      id: d.id,
      nome: data.nome,
      tipoLavoro: data.tipoLavoro,
      stato: data.stato,
      dataInizio: data.dataInizio,
      durataPrevista: data.durataPrevista,
      operaioId: data.operaioId,
      caposquadraId: data.caposquadraId,
      terrenoId: data.terrenoId || null,
      terrenoNome: data.terrenoNome || null,
      sottocategoriaCodice: data.sottocategoriaCodice || null,
      categoriaCodice: data.categoriaCodice || null,
      macchinaId: data.macchinaId || null,
      attrezzoId: data.attrezzoId || null,
      operatoreMacchinaId: data.operatoreMacchinaId || null,
      prioritaOperativa: data.prioritaOperativa || data.priorita || null,
      sospendibile: data.sospendibile === true,
      ritardabile: data.ritardabile === true,
      equipaggioGiorno: data.equipaggioGiorno || null,
      standbyCausa: data.standbyCausa,
      standbyOperaioId: data.standbyOperaioId,
      standbyGiornoKey: data.standbyGiornoKey,
      assenzaOperaioAssenteId: data.assenzaOperaioAssenteId,
      assenzaSostitutoOperaioId: data.assenzaSostitutoOperaioId,
      manodoperaPrestata: data.manodoperaPrestata || null,
    };
  });

  const squadre = squadreSnap.docs.map((d) => {
    const data = d.data() || {};
    return {
      id: d.id,
      caposquadraId: data.caposquadraId,
      operai: data.operai || [],
    };
  });

  const assenze = assenzeSnap.docs.map((d) => {
    const data = d.data() || {};
    return {
      id: d.id,
      operaioId: data.operaioId,
      stato: data.stato,
      dataInizioGiorno: data.dataInizioGiorno || data.dataInizio,
      dataFineGiorno: data.dataFineGiorno || data.dataFine,
      tipo: data.tipo,
    };
  });

  const operai = usersSnap.docs
    .map((d) => {
      const data = d.data() || {};
      if (data.stato && String(data.stato).toLowerCase() !== "attivo") return null;
      const ruoli = Array.isArray(data.ruoli) ? data.ruoli : [];
      const isOp = ruoli.includes("operaio") || ruoli.includes("caposquadra");
      if (!isOp && !data.tipoOperaio) return null;
      return {
        id: d.id,
        nome: data.nome,
        cognome: data.cognome,
        email: data.email,
        tipoOperaio: data.tipoOperaio || null,
        ruoli,
      };
    })
    .filter(Boolean);

  const profili = profiliSnap.docs.map((d) => {
    const data = d.data() || {};
    return {
      id: d.id,
      userId: data.userId || d.id,
      skillDichiarate: data.skillDichiarate || [],
      skillCalcolate: data.skillCalcolate || [],
    };
  });

  const terreni = (terreniSnap.docs || []).map((d) => {
    const data = d.data() || {};
    return { id: d.id, nome: data.nome || d.id };
  });

  const macchine = (macchineSnap.docs || []).map((d) => {
    const data = d.data() || {};
    return {
      id: d.id,
      nome: data.nome,
      tipoMacchina: data.tipoMacchina || data.tipo,
      minPersoneEquipaggio: data.minPersoneEquipaggio,
      skillTags: data.skillTags,
      manodoperaTags: data.manodoperaTags,
    };
  });

  return { lavori, squadre, assenze, operai, profili, terreni, macchine };
}

/**
 * Fetch + build per Context Builder.
 *
 * @param {FirebaseFirestore.Firestore} db
 * @param {string} tenantId
 * @param {Object} [options]
 * @param {string} [options.giornoKey]
 * @param {string} [options.message]
 * @param {Date} [options.now]
 * @param {Array<Object>} [options.terreni]
 * @param {Array<Object>} [options.macchine]
 * @param {Array<Object>} [options.guastiAperti]
 * @returns {Promise<Object|null>}
 */
async function fetchManodoperaGiornoContext(db, tenantId, options = {}) {
  if (!db || !tenantId) return null;
  const now = options.now instanceof Date ? options.now : new Date();
  const giornoKey =
    options.giornoKey ||
    (options.message ? parseGiornoRichiesto(options.message, now) : toGiornoKeyLocal(now));

  const key = `${tenantId}::${giornoKey}`;
  let raw = cacheGet(key);
  if (!raw) {
    raw = await fetchRawManodoperaGiorno(db, tenantId, options);
    cacheSet(key, raw);
  }

  const filtro = options.message ? parseFiltroTipoLavoro(options.message) : null;
  const snapshot = buildManodoperaGiornoSnapshot({
    giornoKey,
    now,
    filtroTipoLavoro: filtro,
    lavori: raw.lavori,
    squadre: raw.squadre,
    assenze: raw.assenze,
    operai: raw.operai,
    profili: raw.profili,
    terreni: raw.terreni,
    macchine: raw.macchine,
  });

  if (options.message) {
    return enrichManodoperaGiornoForMessage(snapshot, options.message, {
      guastiAperti: options.guastiAperti || [],
    });
  }
  return stripMotore(snapshot);
}

function stelleCalcolateSuSkill(profilo, skillIds) {
  const calc = Array.isArray(profilo && profilo.skillCalcolate) ? profilo.skillCalcolate : [];
  const byId = new Map(calc.map((r) => [r && r.skillId, r]));
  let min = 5;
  let any = false;
  for (const skillId of skillIds || []) {
    const row = byId.get(skillId);
    const n = Number(row && (row.stelle != null ? row.stelle : row.stelleDisplay));
    if (Number.isFinite(n) && n > 0) {
      any = true;
      min = Math.min(min, n);
    }
  }
  return any ? min : 0;
}

function stelleMaxDaProfilo(profilo) {
  const calc = Array.isArray(profilo && profilo.skillCalcolate) ? profilo.skillCalcolate : [];
  let max = 0;
  for (const row of calc) {
    const n = Number(row && (row.stelle != null ? row.stelle : row.stelleDisplay));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max;
}

function formatStelleDisplay(stelle) {
  const n = Math.max(0, Math.min(5, Math.round(Number(stelle) || 0)));
  return n > 0 ? "★".repeat(n) : "";
}

function formatCandidatiLine(list) {
  return (list || [])
    .map((c) => {
      const disp = c.disponibilita === "spostabile" ? "spostabile" : "libero";
      const dove = c.impegnoLavoroNome ? `, ora su ${c.impegnoLavoroNome}` : "";
      const stelle = c.stelleDisplay || formatStelleDisplay(c.stelleMinime);
      const stelleTxt = stelle ? ` ${stelle}` : "";
      return `${c.nome}${stelleTxt} (${disp}${dove})`;
    })
    .join("; ");
}

/**
 * Testo quick reply da snapshot (no Gemini).
 * @param {Object} manodoperaGiorno
 * @param {string} message
 * @returns {string|null}
 */
function formatManodoperaGiornoQuickReply(manodoperaGiorno, message) {
  if (!manodoperaGiorno || !manodoperaGiorno.summary) return null;
  if (
    message &&
    !manodoperaGiorno.candidatiPerRuolo &&
    manodoperaGiorno._motore &&
    resolveRichiestaCandidati(manodoperaGiorno, message)
  ) {
    manodoperaGiorno = enrichManodoperaGiornoForMessage(manodoperaGiorno, message);
  }
  const msg = normalizeMsg(message);
  const kpi = manodoperaGiorno.kpi || {};
  const perOp = manodoperaGiorno.perOperaio || [];
  const standby = manodoperaGiorno.lavoriInStandbyAssenza || [];
  const quando = manodoperaGiorno.giornoEtichetta || "oggi";
  const perLav = manodoperaGiorno.perLavoro || [];

  if (isGuastoManodoperaQuestion(message)) {
    const cand = manodoperaGiorno.candidatiGuasto || [];
    const ruolo = manodoperaGiorno.guastoRuoloPreferito || "meccanico";
    if (!cand.length) {
      return (
        manodoperaGiorno.candidatiGuastoVuotoMessaggio ||
        `${capitalizeGiorno(quando)} non c'è nessun ${ruolo} libero o spostabile per il guasto.`
      );
    }
    return `Per il guasto, ${quando}, prima un ${ruolo}: ${formatCandidatiLine(cand)}.`;
  }

  if (manodoperaGiorno.candidatiPerRuolo) {
    const cand = manodoperaGiorno.candidatiPerRuolo;
    if (!cand.length) {
      return (
        manodoperaGiorno.candidatiVuotoMessaggio ||
        `${capitalizeGiorno(quando)} non c'è nessuno libero o spostabile.`
      );
    }
    if (/\bliber|\bspostabil|\bsostitu|\btrattorist|\bmeccanic|\belettricist/.test(msg)) {
      return `${capitalizeGiorno(quando)}: ${formatCandidatiLine(cand)}.`;
    }
  }

  if (/\bshortlist|candidati\s+sostitu|chi\s+posso\s+mettere|sostitu(ti|to)\b/.test(msg) && !/\bsostituire\b/.test(msg)) {
    if (!standby.length) {
      return `${manodoperaGiorno.summary} Nessun lavoro sospeso per assenza ${quando}; non c'è shortlist da leggere. Apri Gestione lavori se serve assegnare un sostituto.`;
    }
    const lines = standby.map((l) => {
      if (l.shortlistMaterializzata && l.shortlistCandidati.length) {
        const cards = l.shortlistCandidati
          .map(
            (c) =>
              `${c.nome} (${c.disponibilita || "?"}${c.motivo ? `: ${c.motivo}` : ""})`
          )
          .join("; ");
        return `«${l.lavoroNome}» (assente ${l.assenteNome || "?"}): ${cards}`;
      }
      return `«${l.lavoroNome}» (assente ${l.assenteNome || "?"}): shortlist non ancora salvata — apri la shortlist in Gestione lavori.`;
    });
    return `Sospeso per assenza ${quando}: ${lines.join(" | ")}`;
  }

  if (
    /\b(quali\s+lavori|cosa\s+fanno|chi\s+c.?e|chi\s+lavor|a\s+potar|ad\s+arat|a\s+arat|lavori\s+(di\s+)?(oggi|domani))/.test(
      msg
    )
  ) {
    if (!perLav.length) {
      return manodoperaGiorno.nessunLavoroMessaggio || `Per ${quando} non ci sono lavori programmati.`;
    }
    const lines = perLav.slice(0, 12).map((l) => {
      const chi = (l.attiviNomi || []).join(", ") || "nessuno in campo";
      const dove = l.terreno ? ` sul ${l.terreno}` : "";
      const tipo = l.tipoLavoro || l.lavoroNome;
      return `${tipo}${dove} (${l.statoEtichetta || l.stato}): ${chi}`;
    });
    return `Lavori ${quando}: ${lines.join(" | ")}.`;
  }

  if (/\bliber/.test(msg)) {
    if (Array.isArray(manodoperaGiorno.candidatiPerRuolo) && manodoperaGiorno.candidatiPerRuolo.length) {
      return `${capitalizeGiorno(quando)}: ${formatCandidatiLine(manodoperaGiorno.candidatiPerRuolo)}.`;
    }
    const snapForCand = manodoperaGiorno._motore ? manodoperaGiorno : null;
    if (snapForCand) {
      const cand = buildCandidatiPerRuolo(snapForCand, { skillIds: [] });
      if (cand.length) {
        return `${capitalizeGiorno(quando)}: ${formatCandidatiLine(cand)}.`;
      }
    }
    const liberi = perOp
      .filter((r) => r.statoDisponibilita === "libero")
      .slice()
      .sort((a, b) => String(a.nome || "").localeCompare(String(b.nome || ""), "it"))
      .slice(0, 12);
    const names = liberi.map((r) => r.nome).join(", ");
    return names
      ? `${kpi.liberi || liberi.length} operai liberi ${quando}: ${names}${kpi.liberi > 12 ? "…" : ""}.`
      : `Nessun operaio libero ${quando}. ${manodoperaGiorno.summary}`;
  }

  if (/\bassent/.test(msg)) {
    const assenti = perOp.filter((r) => r.statoDisponibilita === "assente").slice(0, 12);
    const names = assenti.map((r) => r.nome).join(", ");
    return names
      ? `${kpi.assenti || assenti.length} assenti ${quando}: ${names}.`
      : `Nessun assente confermato ${quando}. ${manodoperaGiorno.summary}`;
  }

  if (!perLav.length && /\blavor/.test(msg)) {
    return manodoperaGiorno.nessunLavoroMessaggio || `Per ${quando} non ci sono lavori programmati.`;
  }

  return manodoperaGiorno.summary;
}

module.exports = {
  toGiornoKeyLocal,
  parseGiornoRichiesto,
  formatGiornoEtichetta,
  parseFiltroTipoLavoro,
  lavoroCopreGiornoKey,
  buildManodoperaGiornoSnapshot,
  buildCandidatiPerRuolo,
  enrichManodoperaGiornoForMessage,
  fetchManodoperaGiornoContext,
  isManodoperaGiornoQuestion,
  isGuastoManodoperaQuestion,
  isManodoperaPagePath,
  formatManodoperaGiornoQuickReply,
  resolveRuoloGuasto,
  clearManodoperaGiornoCache,
  TIPO_OPERAIO_DEFAULT_SKILL_IDS,
};

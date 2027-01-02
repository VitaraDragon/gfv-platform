/**
 * Contesto Tony: perimetri terreni e riepilogo trattamenti/concimazioni eseguiti.
 * Stessa regola del Registro unico: solo eseguiti, niente duplicati, concimazioni separate.
 */

const STATI_ESEGUITI = Object.freeze(["completato", "completato_da_approvare"]);
const CODICI_CATEGORIA_REGISTRO = Object.freeze(["trattamenti", "concimazione"]);
const CODICI_CATEGORIA_SEMINA = Object.freeze(["semina", "semina_piantagione"]);
const TZ_ROMA = "Europe/Rome";
const MAX_MESI_CON_DETTAGLIO = 18;
const MAX_TERRENI_MESE = 12;
const MAX_PRODOTTI_MESE = 8;

const {
  MESI_NUM,
  MESI_RE,
  annoGiorno,
  annoMese,
  componiIso,
  intervalloMesi,
  normalizzaDateFrase,
} = require("./tony-anno-date");

function testo(value) {
  return String(value == null ? "" : value).trim();
}

function chiaveNome(nome) {
  return testo(nome).toLowerCase();
}

function oggiIsoRoma(now) {
  const d = now instanceof Date ? now : new Date();
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ_ROMA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function dataIso(value) {
  if (value == null || value === "") return "";
  if (typeof value === "string") {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : "";
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return oggiIsoRoma(value);
  }
  if (typeof value === "object" && value && typeof value.toDate === "function") {
    try {
      return dataIso(value.toDate());
    } catch (_) {
      return "";
    }
  }
  if (typeof value === "object" && value && typeof value.seconds === "number") {
    return dataIso(new Date(value.seconds * 1000));
  }
  return "";
}

function annoDaData(iso) {
  const m = String(iso || "").match(/^(\d{4})/);
  return m ? m[1] : "";
}

function meseDaData(iso) {
  const m = String(iso || "").match(/^(\d{4}-\d{2})/);
  return m ? m[1] : "";
}

/**
 * Perimetro disegnato: almeno 3 punti. Non espone le coordinate.
 * @param {unknown} polygonCoords
 * @returns {boolean}
 */
function haPerimetroDaCoords(polygonCoords) {
  return Array.isArray(polygonCoords) && polygonCoords.length >= 3;
}

/**
 * Copia il terreno con haPerimetro e senza polygonCoords.
 * @param {object} terreno
 * @returns {object}
 */
function terrenoConHaPerimetro(terreno) {
  if (!terreno || typeof terreno !== "object") return terreno;
  const { polygonCoords, ...rest } = terreno;
  return {
    ...rest,
    haPerimetro: haPerimetroDaCoords(polygonCoords != null ? polygonCoords : terreno.polygonCoords),
  };
}

function isTerrenoCliente(terreno) {
  return !!(terreno && testo(terreno.clienteId));
}

/**
 * Cliente del lavoro: prima il lavoro, poi il terreno (lavori senza preventivo).
 * @param {object|null} lavoro
 * @param {Map<string, object>|Record<string, object>|null} terreniById
 * @returns {string}
 */
function clienteIdDaLavoroETerreno(lavoro, terreniById) {
  const diretto = testo(lavoro && lavoro.clienteId);
  if (diretto) return diretto;
  const terrenoId = testo(lavoro && lavoro.terrenoId);
  if (!terrenoId || !terreniById) return "";
  const terreno =
    typeof terreniById.get === "function" ? terreniById.get(terrenoId) : terreniById[terrenoId];
  return testo(terreno && terreno.clienteId);
}

function nomiSenzaPerimetro(terreni) {
  return (Array.isArray(terreni) ? terreni : [])
    .filter((t) => t && t.haPerimetro === false)
    .map((t) => testo(t.nome) || testo(t.id))
    .filter(Boolean);
}

/**
 * Terreni senza perimetro: totale/nomi solo aziendali; i campi clienti stanno in `clienti`.
 * @param {object[]} terreni
 * @param {object[]} [terreniClienti]
 * @returns {{ totale: number, nomi: string[], clienti: { totale: number, nomi: string[] } }}
 */
function buildTerreniSenzaPerimetro(terreni, terreniClienti) {
  const lista = Array.isArray(terreni) ? terreni : [];
  const clientiEspliciti = Array.isArray(terreniClienti) ? terreniClienti : [];
  const aziendali = lista.filter((t) => !isTerrenoCliente(t));
  const clientiLista = clientiEspliciti.length ? clientiEspliciti : lista.filter((t) => isTerrenoCliente(t));
  const nomi = nomiSenzaPerimetro(aziendali);
  const nomiClienti = nomiSenzaPerimetro(clientiLista);
  return {
    totale: nomi.length,
    nomi,
    clienti: { totale: nomiClienti.length, nomi: nomiClienti },
  };
}

function isLavoroEseguito(lavoro) {
  const stato = lavoro && typeof lavoro === "object" ? lavoro.stato : lavoro;
  const s = testo(stato).toLowerCase();
  return STATI_ESEGUITI.includes(s);
}

function numeroHa(value) {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).trim().replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function idsScaricoLavoro(lavoro) {
  const daCampo = (campo) => (Array.isArray(campo) ? campo.map((id) => testo(id)).filter(Boolean) : []);
  return daCampo(lavoro && lavoro.magazzinoMovimentoIds).concat(daCampo(lavoro && lavoro.movimentiMagazzinoIds));
}

function prodottiByIdDaLista(prodotti) {
  if (prodotti instanceof Map) return prodotti;
  const map = new Map();
  (Array.isArray(prodotti) ? prodotti : []).forEach((p) => {
    if (p && p.id != null && p.id !== "") map.set(String(p.id), p);
  });
  return map;
}

function categoriaProdotto(prodotto) {
  return testo(prodotto && (prodotto.categoria || prodotto.categoriaId)).toLowerCase();
}

function isNomeCarburante(nome) {
  const n = chiaveNome(nome);
  if (!n) return false;
  return /\bgasolio\b/.test(n) || /\bcarburant/.test(n) || /\bdiesel\b/.test(n) || /\bbenzina\b/.test(n);
}

function isNomeSemente(nome) {
  const n = chiaveNome(nome);
  if (!n) return false;
  return /\bsementi\b/.test(n) || /\bsemente\b/.test(n) || /\bseme\b/.test(n);
}

function isCategoriaCarburante(cat) {
  return cat === "carburante" || cat === "carburanti";
}

function isCategoriaSemente(cat) {
  return cat === "sementi" || cat === "semente" || cat === "seme";
}

function isMovimentoCarburante(mov, prodottiById) {
  if (!mov || typeof mov !== "object") return false;
  const origine = testo(mov.origineCarburante).toLowerCase().replace(/[\s-]+/g, "_");
  if (
    origine === "pieno" ||
    origine === "pieno_mezzo" ||
    origine === "carico_cisterna" ||
    origine === "carico" ||
    origine === "cisterna"
  ) {
    return true;
  }
  const catMov = testo(mov.categoria || mov.categoriaProdotto).toLowerCase();
  if (isCategoriaCarburante(catMov)) return true;
  const prodotto = mov.prodottoId && prodottiById ? prodottiById.get(String(mov.prodottoId)) : null;
  if (isCategoriaCarburante(categoriaProdotto(prodotto))) return true;
  return isNomeCarburante(mov.prodotto || mov.nomeProdotto || mov.nome || (prodotto && prodotto.nome));
}

function isMovimentoSemente(mov, prodottiById) {
  if (!mov || typeof mov !== "object") return false;
  const catMov = testo(mov.categoria || mov.categoriaProdotto).toLowerCase();
  if (isCategoriaSemente(catMov)) return true;
  const prodotto = mov.prodottoId && prodottiById ? prodottiById.get(String(mov.prodottoId)) : null;
  if (isCategoriaSemente(categoriaProdotto(prodotto))) return true;
  return isNomeSemente(mov.prodotto || mov.nomeProdotto || mov.nome || (prodotto && prodotto.nome));
}

function isProdottoFuoriElenco(nome, riga, prodottiById) {
  if (isNomeCarburante(nome) || isNomeSemente(nome)) return true;
  const catRiga = testo(riga && (riga.categoria || riga.categoriaProdotto)).toLowerCase();
  if (isCategoriaCarburante(catRiga) || isCategoriaSemente(catRiga)) return true;
  const id = riga && riga.prodottoId;
  const prodotto = id && prodottiById ? prodottiById.get(String(id)) : null;
  const cat = categoriaProdotto(prodotto);
  if (isCategoriaCarburante(cat) || isCategoriaSemente(cat)) return true;
  if (prodotto && (isNomeCarburante(prodotto.nome) || isNomeSemente(prodotto.nome))) return true;
  return false;
}

function movimentiDelLavoro(lavoro, movimenti) {
  const ids = new Set(idsScaricoLavoro(lavoro));
  const lavoroId = testo(lavoro && lavoro.id);
  return (Array.isArray(movimenti) ? movimenti : []).filter((m) => {
    if (!m) return false;
    if (lavoroId && testo(m.lavoroId) === lavoroId) return true;
    return m.id != null && ids.has(String(m.id));
  });
}

function haScaricoProdottoReale(lavoro, extra) {
  const ctx = extra && typeof extra === "object" ? extra : {};
  if (ctx.haScaricoProdotto === true) return true;
  const prodottiById = ctx.prodottiById || prodottiByIdDaLista(ctx.prodotti);
  const delLavoro = movimentiDelLavoro(lavoro, ctx.movimenti);
  if (delLavoro.length) {
    return delLavoro.some((m) => {
      const tipo = testo(m.tipo).toLowerCase();
      if (tipo && tipo !== "uscita" && tipo !== "scarico") return false;
      if (isMovimentoCarburante(m, prodottiById) || isMovimentoSemente(m, prodottiById)) return false;
      return !!(m.prodottoId || testo(m.prodotto || m.nomeProdotto || m.nome));
    });
  }
  if (ctx.movimentiCaricati === true) return false;
  return idsScaricoLavoro(lavoro).length > 0;
}

/**
 * Padre chiuso dalla ripresa senza ettari lavorati e senza scarico di prodotto.
 * Resta fuori da trattamenti e concimazioni; la ripresa completata resta.
 * @param {object|null} lavoro
 * @param {object} [extra]
 * @returns {boolean}
 */
function isPadreChiusoSenzaLavoro(lavoro, extra) {
  if (!lavoro || typeof lavoro !== "object") return false;
  if (!lavoro.completatoTramiteRipresaId) return false;
  const prima = numeroHa(lavoro.superficieEseguitaPrimaRipresa);
  if (prima != null && prima > 0) return false;
  return !haScaricoProdottoReale(lavoro, extra);
}

function isCandidatoPadreSenzaEttari(lavoro) {
  if (!lavoro || typeof lavoro !== "object") return false;
  if (!lavoro.completatoTramiteRipresaId) return false;
  const prima = numeroHa(lavoro.superficieEseguitaPrimaRipresa);
  return !(prima != null && prima > 0);
}

function lavoroContaComeEseguito(lavoro, extra) {
  if (!isLavoroEseguito(lavoro)) return false;
  return !isPadreChiusoSenzaLavoro(lavoro, extra);
}

function eRecordFertilizzante(record) {
  return testo(record && record.tipoTrattamento).toLowerCase() === "fertilizzante";
}

function categoriaDaMappa(mappa, nome) {
  const key = chiaveNome(nome);
  if (!key || !mappa) return null;
  const raw = mappa instanceof Map ? mappa.get(key) ?? mappa.get(nome) : mappa[key] ?? mappa[nome];
  const cod = testo(raw).toLowerCase();
  if (cod === "trattamenti" || cod === "concimazione") return cod;
  return null;
}

function nomeTipo(entity) {
  if (!entity) return "";
  return testo(entity.tipoLavoro || entity.tipo);
}

function filtraNomiProdotto(righe, extra) {
  const prodottiById = extra && extra.prodottiById ? extra.prodottiById : prodottiByIdDaLista(extra && extra.prodotti);
  return (Array.isArray(righe) ? righe : [])
    .filter(Boolean)
    .filter((riga) => {
      const nome = testo(typeof riga === "string" ? riga : riga.prodotto || riga.nome);
      return nome && !isProdottoFuoriElenco(nome, typeof riga === "string" ? null : riga, prodottiById);
    })
    .map((riga) => testo(typeof riga === "string" ? riga : riga.prodotto || riga.nome))
    .filter(Boolean);
}

function prodottiDi(record, extra) {
  if (!record) return [];
  if (Array.isArray(record.prodotti) && record.prodotti.length) {
    return filtraNomiProdotto(record.prodotti, extra);
  }
  const nome = testo(record.prodotto);
  if (!nome || isProdottoFuoriElenco(nome, record, extra && extra.prodottiById)) return [];
  return [nome];
}

function prodottiDaMiscela(entity, extra) {
  const miscela = entity && entity.miscelaPrevista;
  const righe = miscela && Array.isArray(miscela.prodotti) ? miscela.prodotti : [];
  return filtraNomiProdotto(righe, extra);
}

function indexById(lista) {
  const map = new Map();
  (lista || []).forEach((item) => {
    if (item && item.id != null && item.id !== "") map.set(String(item.id), item);
  });
  return map;
}

/**
 * tipiLavoro + categorie (con parent) → mappa nome tipo → trattamenti|concimazione.
 * @param {object[]} tipiLavoro
 * @param {object[]} categorie
 * @returns {Record<string, string>}
 */
function buildCategoriaPerNomeTipo(tipiLavoro, categorie) {
  const catById = indexById(categorie);
  const mappa = {};
  (tipiLavoro || []).forEach((tipo) => {
    if (!tipo) return;
    const nome = chiaveNome(tipo.nome);
    if (!nome) return;
    let cat = tipo.categoriaId ? catById.get(String(tipo.categoriaId)) : null;
    if (cat && cat.parentId) {
      const parent = catById.get(String(cat.parentId));
      if (parent) cat = parent;
    }
    const cod = testo(cat && cat.codice).toLowerCase();
    if (CODICI_CATEGORIA_REGISTRO.includes(cod)) mappa[nome] = cod;
  });
  return mappa;
}

/**
 * Nome tipo → codice categoria catalogo (anche semina), con risalita al parent.
 * @param {object[]} tipiLavoro
 * @param {object[]} categorie
 * @returns {Record<string, string>}
 */
function buildCodiceCategoriaPerNomeTipo(tipiLavoro, categorie) {
  const catById = indexById(categorie);
  const mappa = {};
  (tipiLavoro || []).forEach((tipo) => {
    if (!tipo) return;
    const nome = chiaveNome(tipo.nome);
    if (!nome) return;
    let cat = tipo.categoriaId ? catById.get(String(tipo.categoriaId)) : null;
    if (cat && cat.parentId) {
      const parent = catById.get(String(cat.parentId));
      if (parent) cat = parent;
    }
    const sotto = tipo.sottocategoriaId ? catById.get(String(tipo.sottocategoriaId)) : null;
    const sottoCod = testo(sotto && sotto.codice).toLowerCase();
    const cod = testo(cat && cat.codice).toLowerCase();
    if (sottoCod) mappa[nome] = sottoCod;
    else if (cod) mappa[nome] = cod;
  });
  return mappa;
}

function nomeTerreno(terrenoId, terreniById, fallback) {
  const id = testo(terrenoId);
  const terreno = id ? terreniById.get(id) : null;
  if (terreno && testo(terreno.nome)) return testo(terreno.nome);
  return testo(fallback) || id;
}

function inferCategoriaDaNome(nome) {
  const n = chiaveNome(nome);
  if (!n) return null;
  if (n.includes("concimaz") || n.includes("fertilizz")) return "concimazione";
  if (n.includes("trattament") || n.includes("anticrittogam") || n.includes("insetticid") || n.includes("acaricid")) {
    return "trattamenti";
  }
  return null;
}

function isCodiceCategoriaSemina(codice) {
  const cat = testo(codice).toLowerCase();
  if (!cat) return false;
  return CODICI_CATEGORIA_SEMINA.includes(cat) || cat.startsWith("semina_piantagione");
}

function nomeIndicaSeminaOTrapianto(nome) {
  const n = chiaveNome(nome);
  if (!n) return false;
  return /\b(semina|semine|seminare|sementi|semente|trapianto|trapianti|trapiantare)\b/.test(n);
}

function isInterventoFuoriRegistro(nome, codiceCategoria, categoriaRegistro) {
  const n = chiaveNome(nome);
  if (!n && !codiceCategoria) return false;
  if (/\bgasolio\b/.test(n) || /\bcarburant/.test(n)) return true;
  const registro = testo(categoriaRegistro).toLowerCase();
  if (registro === "trattamenti" || registro === "concimazione") return false;
  const inferred = inferCategoriaDaNome(nome);
  if (inferred === "trattamenti" || inferred === "concimazione") return false;
  if (isCodiceCategoriaSemina(codiceCategoria) && (nomeIndicaSeminaOTrapianto(nome) || !n)) return true;
  if (isCodiceCategoriaSemina(codiceCategoria) && !inferred) return true;
  if (nomeIndicaSeminaOTrapianto(nome)) return true;
  return false;
}

function interventoDiCliente(lavoro, att, record, terreno) {
  if (testo(lavoro && lavoro.clienteId)) return true;
  if (testo(att && att.clienteId)) return true;
  if (testo(record && record.clienteId)) return true;
  return isTerrenoCliente(terreno);
}

/**
 * Unisce le 4 fonti coltura + lavori/attività eseguiti, senza duplicati.
 * @param {object} input
 * @param {"trattamenti"|"concimazione"} categoriaTarget
 * @returns {object[]}
 */
function aggregaInterventiEseguiti(input = {}, categoriaTarget = "trattamenti") {
  const dati = input || {};
  const lavori = Array.isArray(dati.lavori) ? dati.lavori : [];
  const attivita = Array.isArray(dati.attivita) ? dati.attivita : [];
  const lavoriById = indexById(lavori);
  const attivitaById = indexById(attivita);
  const terreniById = indexById([].concat(dati.terreni || [], dati.terreniClienti || []));
  const categoriaPerNomeTipo =
    dati.categoriaPerNomeTipo || buildCategoriaPerNomeTipo(dati.tipiLavoro, dati.categorie);
  const codicePerNomeTipo =
    dati.codicePerNomeTipo || buildCodiceCategoriaPerNomeTipo(dati.tipiLavoro, dati.categorie);
  const cat = (nome) => categoriaDaMappa(categoriaPerNomeTipo, nome) || inferCategoriaDaNome(nome);
  const codiceCat = (nome) => {
    const key = chiaveNome(nome);
    if (!key) return "";
    return testo(codicePerNomeTipo instanceof Map ? codicePerNomeTipo.get(key) : codicePerNomeTipo[key]);
  };
  const extraScarico = {
    movimenti: Array.isArray(dati.movimenti) ? dati.movimenti : [],
    prodotti: dati.prodotti,
    prodottiById: prodottiByIdDaLista(dati.prodotti),
    movimentiCaricati: dati.movimentiCaricati === true,
  };
  const vuoleConcime = categoriaTarget === "concimazione";

  const righe = [];
  const chiavi = new Set();

  function rivendica(chiave) {
    if (!chiave || chiavi.has(chiave)) return false;
    chiavi.add(chiave);
    return true;
  }

  function lavoroCollegatoEseguito(record) {
    if (!record || !record.lavoroId) return true;
    const lavoro = lavoriById.get(String(record.lavoroId));
    if (!lavoro) return true;
    if (testo(lavoro.stato).toLowerCase() === "annullato") return false;
    if (isPadreChiusoSenzaLavoro(lavoro, extraScarico)) return false;
    return isLavoroEseguito(lavoro);
  }

  function categoriaRecord(record, lavoro, att) {
    const nome = nomeTipo(lavoro) || nomeTipo(att) || nomeTipo(record);
    if (isInterventoFuoriRegistro(nome, codiceCat(nome), categoriaDaMappa(categoriaPerNomeTipo, nome))) return null;
    if (eRecordFertilizzante(record)) return "concimazione";
    const inferred = cat(nome);
    if (inferred) return inferred;
    return vuoleConcime ? null : "trattamenti";
  }

  function aggiungiRecord(fonte, record, impianto) {
    if (!record) return;
    if (!lavoroCollegatoEseguito(record)) return;
    const lavoro = record.lavoroId ? lavoriById.get(String(record.lavoroId)) : null;
    const att = record.attivitaId ? attivitaById.get(String(record.attivitaId)) : null;
    const categoria = categoriaRecord(record, lavoro, att);
    if (categoria !== categoriaTarget) return;

    const chiave = record.lavoroId
      ? `lavoro:${record.lavoroId}`
      : record.attivitaId
        ? `attivita:${record.attivitaId}`
        : `${fonte}:${record.id || ""}`;
    if (!rivendica(chiave)) return;

    const terrenoId = testo(
      (impianto && impianto.terrenoId) || record.terrenoId || (lavoro && lavoro.terrenoId) || (att && att.terrenoId)
    );
    const terreno = terreniById.get(terrenoId);
    const data = dataIso(record.data || record.dataTrattamento || (lavoro && lavoro.dataInizio) || (att && att.data));
    const prodotti = prodottiDi(record, extraScarico);
    if (!prodotti.length && lavoro) prodotti.push(...prodottiDaMiscela(lavoro, extraScarico));
    if (!prodotti.length && att) prodotti.push(...prodottiDaMiscela(att, extraScarico));

    righe.push({
      fonte,
      terrenoId,
      terrenoNome: nomeTerreno(
        terrenoId,
        terreniById,
        record.terrenoNome || (att && att.terrenoNome) || (lavoro && lavoro.terrenoNome) || (impianto && impianto.nome)
      ),
      data,
      prodotti,
      cliente: interventoDiCliente(lavoro, att, record, terreno),
    });
  }

  (dati.recordVigneto || []).forEach((item) => {
    if (!item) return;
    const record = item.trattamento || item.record || item;
    const impianto = item.impianto || item.vigneto || null;
    aggiungiRecord("vigneto", record, impianto);
  });
  (dati.recordFrutteto || []).forEach((item) => {
    if (!item) return;
    const record = item.trattamento || item.record || item;
    const impianto = item.impianto || item.frutteto || null;
    aggiungiRecord("frutteto", record, impianto);
  });
  (dati.recordSeminativo || []).forEach((record) => aggiungiRecord("seminativo", record, null));
  (dati.recordOrticole || []).forEach((record) => aggiungiRecord("orticole", record, null));

  lavori.forEach((lavoro) => {
    if (!lavoro || !lavoroContaComeEseguito(lavoro, extraScarico)) return;
    const nome = nomeTipo(lavoro);
    if (isInterventoFuoriRegistro(nome, codiceCat(nome), categoriaDaMappa(categoriaPerNomeTipo, nome))) return;
    if (cat(nome) !== categoriaTarget) return;
    const chiave = `lavoro:${lavoro.id}`;
    if (!rivendica(chiave)) return;
    const terrenoId = testo(lavoro.terrenoId);
    const terreno = terreniById.get(terrenoId);
    righe.push({
      fonte: "lavoro",
      terrenoId,
      terrenoNome: nomeTerreno(terrenoId, terreniById, lavoro.terrenoNome),
      data: dataIso(lavoro.dataInizio || lavoro.dataFine || lavoro.completatoIl),
      prodotti: prodottiDaMiscela(lavoro, extraScarico),
      cliente: interventoDiCliente(lavoro, null, null, terreno),
    });
  });

  attivita.forEach((att) => {
    if (!att || att.lavoroId) return;
    const nome = nomeTipo(att);
    if (isInterventoFuoriRegistro(nome, codiceCat(nome), categoriaDaMappa(categoriaPerNomeTipo, nome))) return;
    if (cat(nome) !== categoriaTarget) return;
    const chiave = `attivita:${att.id}`;
    if (!rivendica(chiave)) return;
    const terrenoId = testo(att.terrenoId);
    const terreno = terreniById.get(terrenoId);
    righe.push({
      fonte: "attivita",
      terrenoId,
      terrenoNome: nomeTerreno(terrenoId, terreniById, att.terrenoNome),
      data: dataIso(att.data),
      prodotti: prodottiDaMiscela(att, extraScarico),
      cliente: interventoDiCliente(null, att, null, terreno),
    });
  });

  return righe;
}

/**
 * Unisce le 4 fonti coltura + lavori/attività eseguiti, senza duplicati e senza concimazioni.
 * @param {object} input
 * @returns {object[]}
 */
function aggregaTrattamentiEseguiti(input = {}) {
  return aggregaInterventiEseguiti(input, "trattamenti");
}

function aggregaConcimazioniEseguite(input = {}) {
  return aggregaInterventiEseguiti(input, "concimazione");
}

function prodottiPrincipali(conteggio) {
  return Object.keys(conteggio)
    .sort((a, b) => conteggio[b] - conteggio[a] || a.localeCompare(b, "it"))
    .slice(0, 5);
}

function aggregaPerAnno(righe) {
  const perAnnoMap = new Map();

  (Array.isArray(righe) ? righe : []).forEach((riga) => {
    const anno = annoDaData(riga.data) || "sconosciuto";
    if (!perAnnoMap.has(anno)) perAnnoMap.set(anno, new Map());
    const perTerreno = perAnnoMap.get(anno);
    const key = testo(riga.terrenoId) || testo(riga.terrenoNome) || "sconosciuto";
    if (!perTerreno.has(key)) {
      perTerreno.set(key, {
        terrenoId: testo(riga.terrenoId) || null,
        nome: testo(riga.terrenoNome) || key,
        totale: 0,
        ultimo: null,
        prodottiCount: {},
      });
    }
    const bucket = perTerreno.get(key);
    bucket.totale += 1;
    (riga.prodotti || []).forEach((p) => {
      const nome = testo(p);
      if (!nome) return;
      bucket.prodottiCount[nome] = (bucket.prodottiCount[nome] || 0) + 1;
    });
    if (!bucket.ultimo || String(riga.data) > String(bucket.ultimo.data || "")) {
      bucket.ultimo = {
        data: riga.data || null,
        prodotti: (riga.prodotti || []).slice(0, 5),
      };
    }
  });

  const perAnno = Array.from(perAnnoMap.keys())
    .sort((a, b) => String(b).localeCompare(String(a)))
    .map((anno) => {
      const perTerreno = Array.from(perAnnoMap.get(anno).values())
        .map((bucket) => ({
          terrenoId: bucket.terrenoId,
          nome: bucket.nome,
          totale: bucket.totale,
          ultimoTrattamento: bucket.ultimo,
          prodottiPrincipali: prodottiPrincipali(bucket.prodottiCount),
        }))
        .sort((a, b) => String(a.nome).localeCompare(String(b.nome), "it"));
      const totale = perTerreno.reduce((sum, t) => sum + t.totale, 0);
      return { anno, totale, perTerreno };
    });

  return {
    totale: (Array.isArray(righe) ? righe : []).length,
    perAnno,
  };
}

function aggregaTrattamentiPerAnno(righe) {
  return aggregaPerAnno(righe);
}

function aggregaPerMese(righe) {
  const perMeseMap = new Map();
  (Array.isArray(righe) ? righe : []).forEach((riga) => {
    const mese = meseDaData(riga.data) || "sconosciuto";
    if (!perMeseMap.has(mese)) {
      perMeseMap.set(mese, { mese, totale: 0, terreniMap: new Map(), prodottiCount: {} });
    }
    const bucket = perMeseMap.get(mese);
    bucket.totale += 1;
    const key = testo(riga.terrenoId) || testo(riga.terrenoNome) || "sconosciuto";
    if (!bucket.terreniMap.has(key)) {
      bucket.terreniMap.set(key, {
        terrenoId: testo(riga.terrenoId) || null,
        nome: testo(riga.terrenoNome) || key,
        totale: 0,
      });
    }
    bucket.terreniMap.get(key).totale += 1;
    (riga.prodotti || []).forEach((p) => {
      const nome = testo(p);
      if (!nome) return;
      bucket.prodottiCount[nome] = (bucket.prodottiCount[nome] || 0) + 1;
    });
  });

  return Array.from(perMeseMap.keys())
    .sort((a, b) => String(b).localeCompare(String(a)))
    .map((mese) => {
      const bucket = perMeseMap.get(mese);
      const terreni = Array.from(bucket.terreniMap.values()).sort((a, b) =>
        String(a.nome).localeCompare(String(b.nome), "it")
      );
      return {
        mese,
        totale: bucket.totale,
        terreni,
        prodotti: prodottiPrincipali(bucket.prodottiCount),
      };
    });
}

function aggregaPerTerreno(righe) {
  const map = new Map();
  (Array.isArray(righe) ? righe : []).forEach((riga) => {
    const key = testo(riga.terrenoId) || testo(riga.terrenoNome) || "sconosciuto";
    if (!map.has(key)) {
      map.set(key, {
        terrenoId: testo(riga.terrenoId) || null,
        nome: testo(riga.terrenoNome) || key,
        totale: 0,
        prodottiCount: {},
      });
    }
    const bucket = map.get(key);
    bucket.totale += 1;
    (riga.prodotti || []).forEach((p) => {
      const nome = testo(p);
      if (!nome) return;
      bucket.prodottiCount[nome] = (bucket.prodottiCount[nome] || 0) + 1;
    });
  });
  return Array.from(map.values())
    .map((bucket) => ({
      terrenoId: bucket.terrenoId,
      nome: bucket.nome,
      totale: bucket.totale,
      prodottiPrincipali: prodottiPrincipali(bucket.prodottiCount),
    }))
    .sort((a, b) => String(a.nome).localeCompare(String(b.nome), "it"));
}

function meseEstivo(mese) {
  const mm = String(mese || "").slice(5, 7);
  return mm === "06" || mm === "07" || mm === "08" || mm === "09";
}

/**
 * Tiene i totali mensili e il dettaglio recente/estivo, senza gonfiare il contesto.
 * @param {object[]} perMese
 * @returns {object[]}
 */
function limitaPerMeseContesto(perMese) {
  const lista = Array.isArray(perMese) ? perMese.slice() : [];
  lista.sort((a, b) => String(b.mese).localeCompare(String(a.mese)));
  const recenti = new Set(lista.slice(0, MAX_MESI_CON_DETTAGLIO).map((m) => m.mese));
  return lista.map((voce) => {
    const dettaglio = recenti.has(voce.mese) || meseEstivo(voce.mese);
    if (!dettaglio) {
      return { mese: voce.mese, totale: voce.totale };
    }
    return {
      mese: voce.mese,
      totale: voce.totale,
      terreni: (voce.terreni || []).slice(0, MAX_TERRENI_MESE),
      prodotti: (voce.prodotti || []).slice(0, MAX_PRODOTTI_MESE),
    };
  });
}

function prodottiElenco(prodotti) {
  const nomi = (Array.isArray(prodotti) ? prodotti : []).map((p) => testo(p)).filter(Boolean);
  return nomi.length ? nomi : ["prodotto non indicato"];
}

function elencoCompattoDaRighe(righe, categoria) {
  return (Array.isArray(righe) ? righe : [])
    .map((riga) => ({
      data: testo(riga && riga.data),
      categoria,
      terreno: testo(riga && riga.terrenoNome) || testo(riga && riga.terrenoId),
      prodotti: prodottiElenco(riga && riga.prodotti),
    }))
    .sort((a, b) => String(a.data).localeCompare(String(b.data)) || String(a.terreno).localeCompare(String(b.terreno), "it"));
}

function costruisciRiepilogoDaRighe(righe, conPerTerreno, categoria) {
  const anno = aggregaPerAnno(righe);
  const out = {
    totale: anno.totale,
    perAnno: anno.perAnno,
    perMese: limitaPerMeseContesto(aggregaPerMese(righe)),
    elenco: elencoCompattoDaRighe(righe, categoria),
  };
  if (conPerTerreno) out.perTerreno = aggregaPerTerreno(righe);
  return out;
}

/**
 * Aggrega per anno e terreno: nome, totale, ultimo trattamento, prodotti principali.
 * I trattamenti sui campi dei clienti stanno in `clienti`.
 * @param {object} input
 * @returns {{ totale: number, perAnno: object[], perMese: object[], clienti: object }}
 */
function buildTrattamentiRiepilogo(input = {}) {
  const righe = aggregaTrattamentiEseguiti(input);
  const aziendali = righe.filter((riga) => !riga.cliente);
  const clienti = righe.filter((riga) => riga.cliente);
  const riepilogo = costruisciRiepilogoDaRighe(aziendali, false, "trattamento");
  return {
    totale: riepilogo.totale,
    perAnno: riepilogo.perAnno,
    perMese: riepilogo.perMese,
    elenco: riepilogo.elenco,
    clienti: costruisciRiepilogoDaRighe(clienti, false, "trattamento"),
  };
}

/**
 * Concimazioni eseguite delle 4 colture, separate dai trattamenti.
 * @param {object} input
 * @returns {{ totale: number, perAnno: object[], perMese: object[], perTerreno: object[], clienti: object }}
 */
function buildConcimazioniRiepilogo(input = {}) {
  const righe = aggregaConcimazioniEseguite(input);
  const aziendali = righe.filter((riga) => !riga.cliente);
  const clienti = righe.filter((riga) => riga.cliente);
  const riepilogo = costruisciRiepilogoDaRighe(aziendali, true, "concimazione");
  return {
    totale: riepilogo.totale,
    perAnno: riepilogo.perAnno,
    perMese: riepilogo.perMese,
    perTerreno: riepilogo.perTerreno,
    elenco: riepilogo.elenco,
    clienti: costruisciRiepilogoDaRighe(clienti, true, "concimazione"),
  };
}

function normalizzaDomanda(message) {
  return String(message || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Elenco YYYY-MM dal mese di `from` a quello di `to`, anche a cavallo d'anno. */
function mesiTra(from, to) {
  const mesi = [];
  let anno = Number(from.slice(0, 4));
  let mese = Number(from.slice(5, 7));
  while (mesi.length < 120) {
    const voce = componiIso(anno, mese, 1).slice(0, 7);
    if (voce > to.slice(0, 7)) break;
    mesi.push(voce);
    mese += 1;
    if (mese > 12) {
      mese = 1;
      anno += 1;
    }
  }
  return mesi;
}

/**
 * Mesi chiesti nella domanda, sempre YYYY-MM e in ordine. Senza anno vale il passato più vicino.
 * @param {string} message
 * @param {string} [oggiIso]
 * @returns {string[]}
 */
function mesiChiestiDaDomanda(message, oggiIso) {
  const oggi = String(oggiIso || oggiIsoRoma());
  let m = normalizzaDateFrase(normalizzaDomanda(message).replace(/[?!.,;:]+/g, " ").replace(/\s+/g, " ").replace(/\bmese di /g, ""), oggi);
  const estate = /\b(estate|estiv\w*)\b/.test(m);
  if (!estate && !new RegExp("\\b(" + MESI_RE + ")\\b").test(m)) return [];

  const { parseIntervalloPeriodo } = require("./tony-riepilogo-lavori-ore-giorno");
  const giorni = parseIntervalloPeriodo(message, oggi);
  if (giorni) return mesiTra(giorni.from, giorni.to);

  const mesi = new Set();
  if (estate) {
    const annoScritto = m.match(/\b(20\d{2})\b/);
    const anno = annoScritto ? Number(annoScritto[1]) : annoMese(6, oggi);
    mesiTra(componiIso(anno, 6, 1), componiIso(anno, 9, 30)).forEach((voce) => mesi.add(voce));
  }

  const range = m.match(
    new RegExp(
      "\\b(?:(da|dal|tra|fra)\\s+)?(" +
        MESI_RE +
        ")(?:\\s+(20\\d{2}))?\\s*([-–/]|\\bal?\\b|\\be\\b)\\s*(" +
        MESI_RE +
        ")(?:\\s+(20\\d{2}))?\\b"
    )
  );
  if (range) {
    let primo = { mese: MESI_NUM[range[2]], anno: range[3] };
    let secondo = { mese: MESI_NUM[range[5]], anno: range[6] };
    // «dicembre e novembre» è un elenco alla rovescia, «dicembre e gennaio» passa l'anno.
    const indietro = primo.mese - secondo.mese;
    if (range[4] === "e" && !range[1] && !(primo.anno && secondo.anno) && indietro > 0 && indietro < 6) {
      [primo, secondo] = [secondo, primo];
      primo.anno = secondo.anno = primo.anno || secondo.anno;
    }
    const estremi = intervalloMesi({ m1: primo.mese, a1: primo.anno, m2: secondo.mese, a2: secondo.anno }, oggi);
    mesiTra(estremi.from, estremi.to).forEach((voce) => mesi.add(voce));
    m = m.replace(range[0], " ");
  }

  const reMese = new RegExp("(?:\\b(\\d{1,2})\\s+)?\\b(" + MESI_RE + ")(?:\\s+(20\\d{2}))?\\b", "g");
  for (const voce of m.matchAll(reMese)) {
    const mese = MESI_NUM[voce[2]];
    const anno = Number(voce[3]) || (voce[1] ? annoGiorno(voce[1], mese, oggi) : annoMese(mese, oggi));
    mesi.add(componiIso(anno, mese, 1).slice(0, 7));
  }
  return Array.from(mesi).sort();
}

function meseCorrisponde(meseChiave, richiesti) {
  const key = String(meseChiave || "");
  return richiesti.includes(key);
}

function filtraRiepilogoPerMesi(riepilogo, richiesti) {
  if (!riepilogo || typeof riepilogo !== "object") return riepilogo;
  const perMese = (Array.isArray(riepilogo.perMese) ? riepilogo.perMese : []).filter((voce) =>
    meseCorrisponde(voce && voce.mese, richiesti)
  );
  const out = Object.assign({}, riepilogo, { perMese });
  if (riepilogo.clienti && typeof riepilogo.clienti === "object") {
    out.clienti = filtraRiepilogoPerMesi(riepilogo.clienti, richiesti);
  }
  return out;
}

function ultimoGiornoMeseIso(yyyyMm) {
  const y = Number(String(yyyyMm || "").slice(0, 4));
  const m = Number(String(yyyyMm || "").slice(5, 7));
  if (!y || !m) return "";
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return String(yyyyMm) + "-" + String(last).padStart(2, "0");
}

/**
 * Periodo giorno-per-giorno della domanda: intervallo, giorno singolo, mese o più mesi.
 * @param {string} message
 * @param {string} [oggiIso]
 * @returns {{ from: string, to: string }|null}
 */
function periodoInterventiDaDomanda(message, oggiIso) {
  const oggi = String(oggiIso || oggiIsoRoma());
  const { parsePeriodoRiepilogo, parseIntervalloPeriodo } = require("./tony-riepilogo-lavori-ore-giorno");
  const intervalloGiorni = parseIntervalloPeriodo(message, oggi);
  if (intervalloGiorni && intervalloGiorni.from && intervalloGiorni.to) {
    return { from: intervalloGiorni.from, to: intervalloGiorni.to };
  }
  const mesiAnno = mesiChiestiDaDomanda(message, oggi);
  if (mesiAnno.length >= 2) {
    return { from: mesiAnno[0] + "-01", to: ultimoGiornoMeseIso(mesiAnno[mesiAnno.length - 1]) };
  }
  const periodo = parsePeriodoRiepilogo(message, oggi);
  if (periodo && periodo.from && periodo.to && periodo.tipo !== "oggi") {
    return { from: periodo.from, to: periodo.to };
  }
  if (mesiAnno.length === 1) {
    return { from: mesiAnno[0] + "-01", to: ultimoGiornoMeseIso(mesiAnno[0]) };
  }
  const m = normalizzaDomanda(message);
  if (/\boggi\b/.test(m) && periodo && periodo.from && periodo.to) {
    return { from: periodo.from, to: periodo.to };
  }
  return null;
}

function filtraElencoPerPeriodo(elenco, periodo) {
  const lista = Array.isArray(elenco) ? elenco : [];
  if (!periodo || !periodo.from || !periodo.to) return lista.slice();
  return lista.filter((voce) => {
    const data = testo(voce && voce.data);
    return data && data >= periodo.from && data <= periodo.to;
  });
}

function filtraRiepilogoPerPeriodo(riepilogo, periodo) {
  if (!riepilogo || typeof riepilogo !== "object") return riepilogo;
  const out = Object.assign({}, riepilogo, { elenco: filtraElencoPerPeriodo(riepilogo.elenco, periodo) });
  if (riepilogo.clienti && typeof riepilogo.clienti === "object") {
    out.clienti = filtraRiepilogoPerPeriodo(riepilogo.clienti, periodo);
  }
  return out;
}

function dataItaliana(iso) {
  const p = String(iso || "").split("-");
  if (p.length !== 3) return String(iso || "");
  return p[2] + "/" + p[1] + "/" + p[0];
}

function rigaElencoTesto(voce) {
  const prodotti = prodottiElenco(voce && voce.prodotti).join(", ");
  return dataItaliana(voce && voce.data) + " — " + (testo(voce && voce.terreno) || "terreno") + ": " + prodotti;
}

function domandaHaSecondaRichiestaInterventi(m) {
  return /\b(meteo|pioggia|prevision\w*|vento|umidit\w*|giacenz\w*|scaden\w*|guast\w*|magazzino|sotto\s+scorta)\b/.test(m) ||
    /\b(che\s+tempo|tempo\s+che\s+fa|ore\s+(lavorat|degli|dei)|quante\s+ore)\b/.test(m);
}

function domandaChiedeOperaioInterventi(m, azienda) {
  if (/\b(operaio|operai|caposquadra|trattorista)\b/.test(m)) return true;
  const giorno = azienda && azienda.manodoperaGiorno;
  const liste = [];
  if (giorno && typeof giorno === "object") {
    ["operai", "presenti", "liberi", "squadra"].forEach((chiave) => {
      if (Array.isArray(giorno[chiave])) liste.push(giorno[chiave]);
    });
  }
  if (Array.isArray(azienda && azienda.operai)) liste.push(azienda.operai);
  return liste.some((lista) =>
    lista.some((voce) => {
      const nome = normalizzaDomanda((voce && (voce.nome || voce.nomeCompleto || voce.label)) || voce);
      return nome.length >= 3 && new RegExp("\\b" + nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(m);
    })
  );
}

function nomiTerreniDaAzienda(azienda) {
  const a = azienda && typeof azienda === "object" ? azienda : {};
  const nomi = [];
  const visti = new Set();
  function aggiungi(nome) {
    const n = testo(nome);
    const key = normalizzaDomanda(n);
    if (!n || !key || visti.has(key)) return;
    visti.add(key);
    nomi.push(n);
  }
  (Array.isArray(a.terreni) ? a.terreni : []).forEach((t) => aggiungi(t && t.nome));
  (Array.isArray(a.terreniClienti) ? a.terreniClienti : []).forEach((t) => aggiungi(t && t.nome));
  function daElenco(elenco) {
    (Array.isArray(elenco) ? elenco : []).forEach((voce) => aggiungi(voce && voce.terreno));
  }
  daElenco(a.trattamentiRiepilogo && a.trattamentiRiepilogo.elenco);
  daElenco(a.concimazioniRiepilogo && a.concimazioniRiepilogo.elenco);
  daElenco(a.trattamentiRiepilogo && a.trattamentiRiepilogo.clienti && a.trattamentiRiepilogo.clienti.elenco);
  daElenco(a.concimazioniRiepilogo && a.concimazioniRiepilogo.clienti && a.concimazioniRiepilogo.clienti.elenco);
  return nomi.sort((x, y) => y.length - x.length);
}

function terrenoCitatoDaDomanda(m, azienda) {
  const nomi = nomiTerreniDaAzienda(azienda);
  for (let i = 0; i < nomi.length; i += 1) {
    const key = normalizzaDomanda(nomi[i]);
    if (key.length >= 3 && m.includes(key)) return nomi[i];
  }
  return "";
}

function catalogoTerreniColtura(azienda) {
  const a = azienda && typeof azienda === "object" ? azienda : {};
  return []
    .concat(Array.isArray(a.terreni) ? a.terreni : [])
    .concat(Array.isArray(a.terreniClienti) ? a.terreniClienti : []);
}

function colturaCitataDaDomanda(m, azienda) {
  const a = azienda && typeof azienda === "object" ? azienda : {};
  const candidati = [];
  (Array.isArray(a.colture) ? a.colture : []).forEach((c) => {
    const nome = testo(c && (c.nome || c));
    if (nome) candidati.push(nome);
  });
  catalogoTerreniColtura(a).forEach((t) => {
    if (t && t.coltura) candidati.push(testo(t.coltura));
    if (t && t.coltura_categoria) candidati.push(testo(t.coltura_categoria));
  });
  ["vigneto", "vigneti", "vigna", "vigne", "vite", "frutteto", "frutteti", "seminativo", "seminativi", "orticole", "pesche", "grano", "mais", "pomodori", "zucchine"].forEach(
    (voce) => candidati.push(voce)
  );
  const unici = [];
  const visti = new Set();
  candidati
    .map((voce) => normalizzaDomanda(voce))
    .filter(Boolean)
    .sort((x, y) => y.length - x.length)
    .forEach((voce) => {
      if (visti.has(voce) || voce.length < 3) return;
      visti.add(voce);
      unici.push(voce);
    });
  for (let i = 0; i < unici.length; i += 1) {
    if (new RegExp("\\b" + unici[i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(m)) return unici[i];
  }
  return "";
}

function terrenoCorrispondeColtura(nomeTerreno, coltura, azienda) {
  const nome = normalizzaDomanda(nomeTerreno);
  const chiesta = normalizzaDomanda(coltura);
  if (!nome || !chiesta) return false;
  if (nome.includes(chiesta)) return true;
  const alias = {
    vigneto: ["vigna", "vite"],
    vigneti: ["vigna", "vite"],
    vigna: ["vigneto", "vite"],
    vigne: ["vigna", "vite"],
    vite: ["vigna", "vigneto"],
    frutteti: ["frutteto"],
    seminativi: ["seminativo"],
  };
  const extra = alias[chiesta] || [];
  if (extra.some((voce) => nome.includes(voce))) return true;
  return catalogoTerreniColtura(azienda).some((t) => {
    if (normalizzaDomanda(t && t.nome) !== nome) return false;
    const campi = [t.coltura, t.coltura_categoria, t.nome].map((v) => normalizzaDomanda(v));
    return campi.some((campo) => campo && (campo.includes(chiesta) || extra.some((voce) => campo.includes(voce))));
  });
}

function prodottiNotiDaAzienda(azienda) {
  const a = azienda && typeof azienda === "object" ? azienda : {};
  const nomi = [];
  const visti = new Set();
  function aggiungi(nome) {
    const n = testo(nome);
    const key = normalizzaDomanda(n);
    if (!n || !key || key === "prodotto non indicato" || visti.has(key)) return;
    visti.add(key);
    nomi.push(n);
  }
  (Array.isArray(a.prodotti) ? a.prodotti : []).forEach((p) => aggiungi(p && (p.nome || p)));
  function daElenco(elenco) {
    (Array.isArray(elenco) ? elenco : []).forEach((voce) => {
      (Array.isArray(voce && voce.prodotti) ? voce.prodotti : []).forEach(aggiungi);
    });
  }
  daElenco(a.trattamentiRiepilogo && a.trattamentiRiepilogo.elenco);
  daElenco(a.concimazioniRiepilogo && a.concimazioniRiepilogo.elenco);
  daElenco(a.trattamentiRiepilogo && a.trattamentiRiepilogo.clienti && a.trattamentiRiepilogo.clienti.elenco);
  daElenco(a.concimazioniRiepilogo && a.concimazioniRiepilogo.clienti && a.concimazioniRiepilogo.clienti.elenco);
  return nomi;
}

function prodottoCitatoDaDomanda(m, azienda) {
  const prodotti = prodottiNotiDaAzienda(azienda);
  let migliore = "";
  prodotti.forEach((nome) => {
    const key = normalizzaDomanda(nome);
    if (key.length >= 4 && m.includes(key) && key.length > migliore.length) migliore = nome;
    key.split(" ").forEach((token) => {
      if (token.length >= 4 && new RegExp("\\b" + token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(m)) {
        if (token.length > normalizzaDomanda(migliore).length) migliore = nome;
      }
    });
  });
  return migliore;
}

function voceHaProdotto(voce, prodotto) {
  const chiesto = normalizzaDomanda(prodotto);
  if (!chiesto) return true;
  return (Array.isArray(voce && voce.prodotti) ? voce.prodotti : []).some((p) => {
    const nome = normalizzaDomanda(p);
    return nome && (nome.includes(chiesto) || chiesto.includes(nome) || nome.split(" ").some((tok) => tok.length >= 4 && chiesto.includes(tok)));
  });
}

function filtraElencoPerDomanda(elenco, filtri, azienda) {
  return (Array.isArray(elenco) ? elenco : []).filter((voce) => {
    if (filtri.terreno && normalizzaDomanda(voce && voce.terreno) !== normalizzaDomanda(filtri.terreno)) return false;
    if (filtri.coltura && !terrenoCorrispondeColtura(voce && voce.terreno, filtri.coltura, azienda)) return false;
    if (filtri.prodotto && !voceHaProdotto(voce, filtri.prodotto)) return false;
    return true;
  });
}

function domandaClientiInterventi(m) {
  return /\b(campi dei clienti|terreni dei clienti|campo del cliente|terreno del cliente|dei clienti|del cliente|conto terzi)\b/.test(m);
}

function terrenoECampoCliente(nomeTerreno, azienda) {
  const nome = normalizzaDomanda(nomeTerreno);
  if (!nome) return false;
  const a = azienda && typeof azienda === "object" ? azienda : {};
  if ((Array.isArray(a.terreniClienti) ? a.terreniClienti : []).some((t) => normalizzaDomanda(t && t.nome) === nome)) {
    return true;
  }
  const elenchi = [
    a.trattamentiRiepilogo && a.trattamentiRiepilogo.clienti && a.trattamentiRiepilogo.clienti.elenco,
    a.concimazioniRiepilogo && a.concimazioniRiepilogo.clienti && a.concimazioniRiepilogo.clienti.elenco,
  ];
  return elenchi.some((elenco) =>
    (Array.isArray(elenco) ? elenco : []).some((voce) => normalizzaDomanda(voce && voce.terreno) === nome)
  );
}

function luogoSpecificoNonRisolto(m, filtri) {
  if (filtri.terreno || filtri.coltura || filtri.soloClienti) return false;
  return /\b(sulla|sul|sullo|sui|sugli|sulle|nella|nel|nello|nei|negli|nelle)\b/.test(m);
}

/**
 * Risposta deterministica: elenca tutti gli interventi del periodo, trattamenti e concimazioni separati.
 * @param {string} message
 * @param {object} azienda
 * @returns {string|null}
 */
function formatRispostaInterventiPeriodo(message, azienda) {
  const m = normalizzaDomanda(message);
  if (!/\b(trattament|concimaz|fitosanit|concime|fertilizz)/.test(m)) return null;
  if (/\b(apri|portami|vai|mostra(?:mi)? la pagina|registra|segna|crea|nuovo)\b/.test(m)) return null;
  const a = azienda && typeof azienda === "object" ? azienda : {};
  if (domandaHaSecondaRichiestaInterventi(m) || domandaChiedeOperaioInterventi(m, a)) return null;
  const periodo = periodoInterventiDaDomanda(message);
  if (!periodo) return null;
  const filtri = {
    terreno: terrenoCitatoDaDomanda(m, a),
    coltura: "",
    prodotto: prodottoCitatoDaDomanda(m, a),
    soloClienti: domandaClientiInterventi(m),
  };
  if (!filtri.terreno) filtri.coltura = colturaCitataDaDomanda(m, a);
  if (luogoSpecificoNonRisolto(m, filtri)) return null;
  const vuoleTratt = /\b(trattament|fitosanit)/.test(m);
  const vuoleConc = /\b(concimaz|concime|fertilizz)/.test(m);
  const soloTratt = vuoleTratt && !vuoleConc;
  const soloConc = vuoleConc && !vuoleTratt;
  const tratt = filtraElencoPerDomanda(
    filtraElencoPerPeriodo(a.trattamentiRiepilogo && a.trattamentiRiepilogo.elenco, periodo),
    filtri,
    a
  );
  const conc = filtraElencoPerDomanda(
    filtraElencoPerPeriodo(a.concimazioniRiepilogo && a.concimazioniRiepilogo.elenco, periodo),
    filtri,
    a
  );
  const trattCli = filtraElencoPerDomanda(
    filtraElencoPerPeriodo(
      a.trattamentiRiepilogo && a.trattamentiRiepilogo.clienti && a.trattamentiRiepilogo.clienti.elenco,
      periodo
    ),
    filtri,
    a
  );
  const concCli = filtraElencoPerDomanda(
    filtraElencoPerPeriodo(
      a.concimazioniRiepilogo && a.concimazioniRiepilogo.clienti && a.concimazioniRiepilogo.clienti.elenco,
      periodo
    ),
    filtri,
    a
  );
  const parti = [];
  const da = dataItaliana(periodo.from);
  const al = dataItaliana(periodo.to);
  const intestazione = periodo.from === periodo.to ? "Il " + da : "Dal " + da + " al " + al;
  const terrenoCliente = !!(filtri.terreno && terrenoECampoCliente(filtri.terreno, a));
  const mostraAzienda = !filtri.soloClienti && !terrenoCliente;
  const mostraClienti = filtri.soloClienti || terrenoCliente || !filtri.terreno;
  if (!soloConc) {
    if (mostraAzienda) {
      if (tratt.length) {
        parti.push(
          intestazione +
            " abbiamo fatto " +
            tratt.length +
            (tratt.length === 1 ? " trattamento" : " trattamenti") +
            ": " +
            tratt.map(rigaElencoTesto).join("; ") +
            "."
        );
      } else {
        parti.push(intestazione + " non risultano trattamenti.");
      }
    }
    if (mostraClienti && trattCli.length) {
      parti.push(
        (filtri.soloClienti ? intestazione + " s" : "S") +
          "ui campi dei clienti: " +
          trattCli.map(rigaElencoTesto).join("; ") +
          "."
      );
    } else if (filtri.soloClienti && !soloConc) {
      parti.push(intestazione + " non risultano trattamenti sui campi dei clienti.");
    }
  }
  if (!soloTratt) {
    if (mostraAzienda) {
      if (conc.length) {
        parti.push(
          (soloConc ? intestazione + " abbiamo fatto " : "Abbiamo fatto ") +
            conc.length +
            (conc.length === 1 ? " concimazione" : " concimazioni") +
            ": " +
            conc.map(rigaElencoTesto).join("; ") +
            "."
        );
      } else {
        parti.push(soloConc ? intestazione + " non risultano concimazioni." : "Nessuna concimazione in quel periodo.");
      }
    }
    if (mostraClienti && concCli.length) {
      parti.push(
        (filtri.soloClienti && soloConc ? intestazione + " c" : "C") +
          "oncimazioni sui campi dei clienti: " +
          concCli.map(rigaElencoTesto).join("; ") +
          "."
      );
    } else if (filtri.soloClienti && soloConc) {
      parti.push(intestazione + " non risultano concimazioni sui campi dei clienti.");
    }
  }
  return parti.join(" ").trim() || null;
}

/**
 * Per domande su mese, estate o intervallo restringe perMese; i totali annuali restano.
 * Copia il contesto: non muta la cache.
 * @param {object|null|undefined} azienda
 * @param {string} message
 * @returns {object|null|undefined}
 */
function applicaMesiInterventiAlContesto(azienda, message) {
  if (!azienda || typeof azienda !== "object") return azienda;
  const parlaInterventi = /\b(trattament|concimaz|fitosanit|concime|fertilizz)/.test(normalizzaDomanda(message));
  if (!parlaInterventi) return azienda;
  const richiesti = mesiChiestiDaDomanda(message);
  const periodo = periodoInterventiDaDomanda(message);
  if (!richiesti.length && !periodo) return azienda;
  const out = Object.assign({}, azienda);
  if (out.trattamentiRiepilogo) {
    let tratt = out.trattamentiRiepilogo;
    if (richiesti.length) tratt = filtraRiepilogoPerMesi(tratt, richiesti);
    if (periodo) tratt = filtraRiepilogoPerPeriodo(tratt, periodo);
    out.trattamentiRiepilogo = tratt;
  }
  if (out.concimazioniRiepilogo) {
    let conc = out.concimazioniRiepilogo;
    if (richiesti.length) conc = filtraRiepilogoPerMesi(conc, richiesti);
    if (periodo) conc = filtraRiepilogoPerPeriodo(conc, periodo);
    out.concimazioniRiepilogo = conc;
  }
  return out;
}

async function fetchSubcollectionTrattamenti(db, tenantId, impiantiColl) {
  if (!db || !tenantId) return [];
  const impiantiSnap = await db.collection("tenants").doc(tenantId).collection(impiantiColl).get();
  const liste = await Promise.all(
    impiantiSnap.docs.map(async (impiantoDoc) => {
      const impianto = Object.assign({ id: impiantoDoc.id }, impiantoDoc.data() || {});
      try {
        const snap = await impiantoDoc.ref.collection("trattamenti").get();
        return snap.docs.map((d) => ({
          impianto,
          trattamento: Object.assign({ id: d.id }, d.data() || {}),
        }));
      } catch (err) {
        console.warn("[Tony Context Builder] trattamenti", impiantiColl, impiantoDoc.id, err && err.message);
        return [];
      }
    })
  );
  return liste.flat();
}

async function fetchCollectionDocs(db, tenantId, collectionName, limit = 500) {
  if (!db || !tenantId) return [];
  const snap = await db.collection("tenants").doc(tenantId).collection(collectionName).limit(limit).get();
  return snap.docs.map((d) => Object.assign({ id: d.id }, d.data() || {}));
}

/**
 * Scarichi magazzino solo per padri chiusi dalla ripresa con 0 ha o superficie assente.
 * Lettura limitata al tenant e a quei lavori.
 * @param {FirebaseFirestore.Firestore} db
 * @param {string} tenantId
 * @param {object[]} lavori
 * @returns {Promise<object[]>}
 */
async function fetchScarichiPerPadriChiusi(db, tenantId, lavori) {
  if (!db || !tenantId) return [];
  const candidati = (Array.isArray(lavori) ? lavori : []).filter(isCandidatoPadreSenzaEttari);
  if (!candidati.length) return [];
  const coll = db.collection("tenants").doc(String(tenantId)).collection("movimentiMagazzino");
  const ids = new Set();
  candidati.forEach((lavoro) => idsScaricoLavoro(lavoro).forEach((id) => ids.add(id)));
  const byId = await Promise.all(
    Array.from(ids).map(async (id) => {
      try {
        const snap = await coll.doc(id).get();
        if (!snap || !snap.exists) return null;
        return Object.assign({ id: snap.id }, snap.data() || {});
      } catch (err) {
        console.warn("[Tony Context Builder] scarico padre", id, err && err.message);
        return null;
      }
    })
  );
  const byLavoro = await Promise.all(
    candidati.map(async (lavoro) => {
      const lavoroId = testo(lavoro && lavoro.id);
      if (!lavoroId) return [];
      try {
        const snap = await coll.where("lavoroId", "==", lavoroId).get();
        return (snap.docs || []).map((d) => Object.assign({ id: d.id }, d.data() || {}));
      } catch (err) {
        console.warn("[Tony Context Builder] scarichi lavoro", lavoroId, err && err.message);
        return [];
      }
    })
  );
  const visti = new Set();
  const out = [];
  byId.concat(byLavoro.flat()).forEach((mov) => {
    if (!mov || mov.id == null || visti.has(String(mov.id))) return;
    visti.add(String(mov.id));
    out.push(mov);
  });
  return out;
}

/**
 * @param {FirebaseFirestore.Firestore} db
 * @param {string} tenantId
 * @returns {Promise<{ recordVigneto: object[], recordFrutteto: object[], recordSeminativo: object[], recordOrticole: object[] }>}
 */
async function fetchFontiTrattamentiTony(db, tenantId) {
  const [recordVigneto, recordFrutteto, recordSeminativo, recordOrticole] = await Promise.all([
    fetchSubcollectionTrattamenti(db, tenantId, "vigneti").catch((err) => {
      console.warn("[Tony Context Builder] vigneti/trattamenti:", err && err.message);
      return [];
    }),
    fetchSubcollectionTrattamenti(db, tenantId, "frutteti").catch((err) => {
      console.warn("[Tony Context Builder] frutteti/trattamenti:", err && err.message);
      return [];
    }),
    fetchCollectionDocs(db, tenantId, "trattamentiSeminativo", 500).catch((err) => {
      console.warn("[Tony Context Builder] trattamentiSeminativo:", err && err.message);
      return [];
    }),
    fetchCollectionDocs(db, tenantId, "trattamentiOrticole", 500).catch((err) => {
      console.warn("[Tony Context Builder] trattamentiOrticole:", err && err.message);
      return [];
    }),
  ]);
  return { recordVigneto, recordFrutteto, recordSeminativo, recordOrticole };
}

module.exports = {
  STATI_ESEGUITI,
  haPerimetroDaCoords,
  terrenoConHaPerimetro,
  buildTerreniSenzaPerimetro,
  isLavoroEseguito,
  isPadreChiusoSenzaLavoro,
  isCandidatoPadreSenzaEttari,
  buildCategoriaPerNomeTipo,
  clienteIdDaLavoroETerreno,
  aggregaTrattamentiEseguiti,
  aggregaConcimazioniEseguite,
  buildTrattamentiRiepilogo,
  buildConcimazioniRiepilogo,
  mesiChiestiDaDomanda,
  periodoInterventiDaDomanda,
  formatRispostaInterventiPeriodo,
  applicaMesiInterventiAlContesto,
  fetchFontiTrattamentiTony,
  fetchScarichiPerPadriChiusi,
};

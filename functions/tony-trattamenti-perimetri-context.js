/**
 * Contesto Tony: perimetri terreni e riepilogo trattamenti eseguiti.
 * Stessa regola del Registro unico: solo eseguiti, niente duplicati, concimazioni separate.
 */

const STATI_ESEGUITI = Object.freeze(["completato", "completato_da_approvare"]);
const CODICI_CATEGORIA_REGISTRO = Object.freeze(["trattamenti", "concimazione"]);

function testo(value) {
  return String(value == null ? "" : value).trim();
}

function chiaveNome(nome) {
  return testo(nome).toLowerCase();
}

function dataIso(value) {
  if (value == null || value === "") return "";
  if (typeof value === "string") {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : "";
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const p = (n) => String(n).padStart(2, "0");
    return `${value.getFullYear()}-${p(value.getMonth() + 1)}-${p(value.getDate())}`;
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

function prodottiDi(record) {
  if (!record) return [];
  if (Array.isArray(record.prodotti) && record.prodotti.length) {
    return record.prodotti
      .filter(Boolean)
      .map((riga) => testo(riga.prodotto || riga.nome))
      .filter(Boolean);
  }
  const nome = testo(record.prodotto);
  return nome ? [nome] : [];
}

function prodottiDaMiscela(entity) {
  const miscela = entity && entity.miscelaPrevista;
  const righe = miscela && Array.isArray(miscela.prodotti) ? miscela.prodotti : [];
  return righe
    .filter(Boolean)
    .map((riga) => testo(riga.prodotto || riga.nome))
    .filter(Boolean);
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

/**
 * Unisce le 4 fonti coltura + lavori/attività eseguiti, senza duplicati e senza concimazioni.
 * @param {object} input
 * @returns {object[]}
 */
function aggregaTrattamentiEseguiti(input = {}) {
  const dati = input || {};
  const lavori = Array.isArray(dati.lavori) ? dati.lavori : [];
  const attivita = Array.isArray(dati.attivita) ? dati.attivita : [];
  const lavoriById = indexById(lavori);
  const attivitaById = indexById(attivita);
  const terreniById = indexById([].concat(dati.terreni || [], dati.terreniClienti || []));
  const categoriaPerNomeTipo =
    dati.categoriaPerNomeTipo || buildCategoriaPerNomeTipo(dati.tipiLavoro, dati.categorie);
  const cat = (nome) => categoriaDaMappa(categoriaPerNomeTipo, nome) || inferCategoriaDaNome(nome);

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
    return isLavoroEseguito(lavoro);
  }

  function aggiungiRecord(fonte, record, impianto) {
    if (!record || eRecordFertilizzante(record)) return;
    if (!lavoroCollegatoEseguito(record)) return;
    const lavoro = record.lavoroId ? lavoriById.get(String(record.lavoroId)) : null;
    const att = record.attivitaId ? attivitaById.get(String(record.attivitaId)) : null;
    const nome = nomeTipo(lavoro) || nomeTipo(att) || nomeTipo(record);
    if (nome && cat(nome) === "concimazione") return;

    const chiave = record.lavoroId
      ? `lavoro:${record.lavoroId}`
      : record.attivitaId
        ? `attivita:${record.attivitaId}`
        : `${fonte}:${record.id || ""}`;
    if (!rivendica(chiave)) return;

    const terrenoId = testo(
      (impianto && impianto.terrenoId) || record.terrenoId || (lavoro && lavoro.terrenoId) || (att && att.terrenoId)
    );
    const data = dataIso(record.data || record.dataTrattamento || (lavoro && lavoro.dataInizio) || (att && att.data));
    const prodotti = prodottiDi(record);
    if (!prodotti.length && lavoro) prodotti.push(...prodottiDaMiscela(lavoro));
    if (!prodotti.length && att) prodotti.push(...prodottiDaMiscela(att));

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
      cliente: isTerrenoCliente(terreniById.get(terrenoId)),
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
    if (!lavoro || !isLavoroEseguito(lavoro)) return;
    if (cat(nomeTipo(lavoro)) !== "trattamenti") return;
    const chiave = `lavoro:${lavoro.id}`;
    if (!rivendica(chiave)) return;
    const terrenoId = testo(lavoro.terrenoId);
    righe.push({
      fonte: "lavoro",
      terrenoId,
      terrenoNome: nomeTerreno(terrenoId, terreniById, lavoro.terrenoNome),
      data: dataIso(lavoro.dataInizio || lavoro.dataFine || lavoro.completatoIl),
      prodotti: prodottiDaMiscela(lavoro),
      cliente: isTerrenoCliente(terreniById.get(terrenoId)),
    });
  });

  attivita.forEach((att) => {
    if (!att || att.lavoroId) return;
    if (cat(nomeTipo(att)) !== "trattamenti") return;
    const chiave = `attivita:${att.id}`;
    if (!rivendica(chiave)) return;
    const terrenoId = testo(att.terrenoId);
    righe.push({
      fonte: "attivita",
      terrenoId,
      terrenoNome: nomeTerreno(terrenoId, terreniById, att.terrenoNome),
      data: dataIso(att.data),
      prodotti: prodottiDaMiscela(att),
      cliente: isTerrenoCliente(terreniById.get(terrenoId)),
    });
  });

  return righe;
}

function prodottiPrincipali(conteggio) {
  return Object.keys(conteggio)
    .sort((a, b) => conteggio[b] - conteggio[a] || a.localeCompare(b, "it"))
    .slice(0, 5);
}

function aggregaTrattamentiPerAnno(righe) {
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

/**
 * Aggrega per anno e terreno: nome, totale, ultimo trattamento, prodotti principali.
 * I trattamenti sui campi dei clienti stanno in `clienti`.
 * @param {object} input
 * @returns {{ totale: number, perAnno: object[], clienti: { totale: number, perAnno: object[] } }}
 */
function buildTrattamentiRiepilogo(input = {}) {
  const righe = aggregaTrattamentiEseguiti(input);
  const aziendali = righe.filter((riga) => !riga.cliente);
  const clienti = righe.filter((riga) => riga.cliente);
  const riepilogo = aggregaTrattamentiPerAnno(aziendali);
  return {
    totale: riepilogo.totale,
    perAnno: riepilogo.perAnno,
    clienti: aggregaTrattamentiPerAnno(clienti),
  };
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
  buildCategoriaPerNomeTipo,
  aggregaTrattamentiEseguiti,
  buildTrattamentiRiepilogo,
  fetchFontiTrattamentiTony,
};

/**
 * Alla chiusura di un lavoro di trattamento: scarico magazzino una sola volta
 * se il modulo Prodotti e Magazzino è attivo e il trattamento non ha ancora movimenti.
 * I prodotti scritti a mano, senza collegamento al magazzino, restano fuori.
 *
 * @module core/services/lavoro-trattamento-scarico-chiusura
 */

import { hasModuleAccess } from './tenant-service.js';
import { getCurrentTenantId } from './tenant-service.js';
import { getCollectionData, getDocumentData, updateDocument } from './firebase-service.js';

function idsMovimenti(trattamento) {
  return Array.isArray(trattamento && trattamento.magazzinoMovimentoIds)
    ? trattamento.magazzinoMovimentoIds.filter(Boolean)
    : [];
}

/** Id movimenti già salvati sul lavoro (nome attuale e alias eventuale). */
function idsMovimentiLavoro(lavoro) {
  const daCampo = (campo) => (Array.isArray(campo) ? campo.filter(Boolean) : []);
  return [
    ...daCampo(lavoro && lavoro.magazzinoMovimentoIds),
    ...daCampo(lavoro && lavoro.movimentiMagazzinoIds)
  ];
}

function quantitaRiga(riga) {
  const q = riga && riga.quantita != null ? parseFloat(riga.quantita) : NaN;
  return Number.isFinite(q) ? q : NaN;
}

/** Riga scaricabile: collegata al magazzino e con quantità positiva. */
function rigaValidaPerScarico(riga) {
  return !!(riga && riga.prodottoId && quantitaRiga(riga) > 0);
}

function prodottiValidiPerScarico(prodotti) {
  return (Array.isArray(prodotti) ? prodotti : []).filter(rigaValidaPerScarico);
}

function esitoSkip(motivo, extra = {}) {
  return { eseguito: false, skipped: true, motivo, ...extra };
}

function nomeRigaProdotto(riga) {
  if (!riga || typeof riga !== 'object') return '';
  const grezzo = riga.nome != null ? riga.nome : riga.prodotto;
  return String(grezzo == null ? '' : grezzo).trim();
}

/** Nome confrontabile: trim, minuscole, spazi interni collassati. */
export function chiaveNomeProdottoMagazzino(nome) {
  return String(nome == null ? '' : nome).trim().toLowerCase().replace(/\s+/g, ' ');
}

function prodottoIdAssente(riga) {
  return !(riga && riga.prodottoId && String(riga.prodottoId).trim());
}

function rigaGiaPresente(esistenti, candidata) {
  const id = candidata && candidata.prodottoId ? String(candidata.prodottoId).trim() : '';
  const nome = chiaveNomeProdottoMagazzino(nomeRigaProdotto(candidata));
  return (Array.isArray(esistenti) ? esistenti : []).some((riga) => {
    const idEsistente = riga && riga.prodottoId ? String(riga.prodottoId).trim() : '';
    if (id && idEsistente && id === idEsistente) return true;
    const nomeEsistente = chiaveNomeProdottoMagazzino(nomeRigaProdotto(riga));
    return !!(nome && nomeEsistente && nome === nomeEsistente);
  });
}

async function idsMovimentiEsistenti(ids) {
  const tenantId = getCurrentTenantId();
  const lista = (Array.isArray(ids) ? ids : []).map((id) => String(id || '').trim()).filter(Boolean);
  if (!tenantId || !lista.length) return [];
  const esistenti = [];
  for (const id of lista) {
    try {
      const doc = await getDocumentData('movimentiMagazzino', id, tenantId);
      if (doc) esistenti.push(id);
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] lettura movimento:', err && err.message);
    }
  }
  return esistenti;
}

async function movimentiUscitaPerLavoro(lavoroId) {
  const tenantId = getCurrentTenantId();
  const idLavoro = String(lavoroId || '').trim();
  if (!tenantId || !idLavoro) return [];
  try {
    const docs = await getCollectionData('movimentiMagazzino', {
      tenantId,
      where: [['lavoroId', '==', idLavoro]]
    });
    return (Array.isArray(docs) ? docs : [])
      .filter((doc) => doc && String(doc.tipo || '').toLowerCase() === 'uscita')
      .map((doc) => doc.id)
      .filter(Boolean);
  } catch (err) {
    console.warn('[scarico-chiusura-lavoro] ricerca movimenti lavoro:', err && err.message);
    return [];
  }
}

async function idsScaricoGiaPresenti(idsSalvati, lavoroId) {
  const daIds = await idsMovimentiEsistenti(idsSalvati);
  if (daIds.length) return daIds;
  return movimentiUscitaPerLavoro(lavoroId);
}

function logEsitoScarico(lavoroId, esito) {
  const movimentoIds = Array.isArray(esito && esito.movimentoIds) ? esito.movimentoIds.filter(Boolean) : [];
  console.info('[scarico-chiusura-lavoro]', {
    lavoroId: lavoroId || '',
    eseguito: !!(esito && esito.eseguito),
    skipped: !!(esito && esito.skipped),
    motivo: (esito && esito.motivo) || (esito && esito.eseguito && !esito.skipped ? 'eseguito' : ''),
    movimenti: movimentoIds.length
  });
  return esito;
}

function campiPatchRilevanti(lavoroPassato) {
  const patch = {};
  if (!lavoroPassato || typeof lavoroPassato !== 'object') return patch;
  if (lavoroPassato.stato != null && String(lavoroPassato.stato).trim() !== '') {
    patch.stato = lavoroPassato.stato;
  }
  if (lavoroPassato.superficieTotaleLavorata != null) {
    patch.superficieTotaleLavorata = lavoroPassato.superficieTotaleLavorata;
  }
  return patch;
}

async function rileggiEFondiLavoro(lavoroPassato, lavoroId) {
  const passato = lavoroPassato && typeof lavoroPassato === 'object' ? lavoroPassato : {};
  let fresco = null;
  const tenantId = getCurrentTenantId();
  if (tenantId && lavoroId) {
    try {
      fresco = await getDocumentData('lavori', lavoroId, tenantId);
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] rilettura lavoro:', err && err.message);
    }
  }
  return {
    ...passato,
    ...(fresco && typeof fresco === 'object' ? fresco : {}),
    ...campiPatchRilevanti(passato),
    id: lavoroId
  };
}

async function caricaCatalogoProdottiTenant() {
  try {
    const { getAllProdotti } = await import('../../modules/magazzino/services/prodotti-service.js');
    return (await getAllProdotti()) || [];
  } catch (err) {
    console.warn('[scarico-chiusura-lavoro] lettura prodotti:', err && err.message);
    return [];
  }
}

function indiceProdottiPerNome(catalogo) {
  const perNome = new Map();
  (Array.isArray(catalogo) ? catalogo : []).forEach((prodotto) => {
    const chiave = chiaveNomeProdottoMagazzino(prodotto && prodotto.nome);
    if (!chiave) return;
    if (!perNome.has(chiave)) perNome.set(chiave, []);
    perNome.get(chiave).push(prodotto);
  });
  return perNome;
}

function risolviRigaPerNomeUnivoco(riga, perNome) {
  if (!riga || typeof riga !== 'object' || !prodottoIdAssente(riga)) return riga;
  const chiave = chiaveNomeProdottoMagazzino(nomeRigaProdotto(riga));
  if (!chiave) return riga;
  const matches = perNome.get(chiave) || [];
  if (matches.length !== 1) return riga;
  const id = matches[0] && matches[0].id;
  if (!id) return riga;
  return { ...riga, prodottoId: String(id) };
}

function righeSenzaProdottoIdConNome(righe) {
  return (Array.isArray(righe) ? righe : []).some((riga) => riga && prodottoIdAssente(riga) && nomeRigaProdotto(riga));
}

/**
 * Se una riga ha solo il nome, collega il prodotto di magazzino solo quando
 * la corrispondenza sul nome è unica. Zero o più match: la riga resta senza id.
 */
async function risolviProdottiPerNomeSeMancaId(lavoro, found) {
  const righeMiscela = lavoro && lavoro.miscelaPrevista && Array.isArray(lavoro.miscelaPrevista.prodotti)
    ? lavoro.miscelaPrevista.prodotti
    : [];
  const righeScheda = found && found.trattamento && Array.isArray(found.trattamento.prodotti)
    ? found.trattamento.prodotti
    : [];
  if (!righeSenzaProdottoIdConNome(righeMiscela) && !righeSenzaProdottoIdConNome(righeScheda)) {
    return { lavoro, found };
  }

  const perNome = indiceProdottiPerNome(await caricaCatalogoProdottiTenant());
  let lavoroOut = lavoro;
  if (righeMiscela.length) {
    lavoroOut = {
      ...lavoro,
      miscelaPrevista: {
        ...(lavoro.miscelaPrevista || {}),
        prodotti: righeMiscela.map((riga) => risolviRigaPerNomeUnivoco(riga, perNome))
      }
    };
  }
  let foundOut = found;
  if (found && righeScheda.length) {
    foundOut = {
      ...found,
      trattamento: {
        ...(found.trattamento || {}),
        prodotti: righeScheda.map((riga) => risolviRigaPerNomeUnivoco(riga, perNome))
      }
    };
  }
  return { lavoro: lavoroOut, found: foundOut };
}

async function trovaTrattamentoCollegato(lavoroId) {
  const tentativi = [
    async () => {
      const { findTrattamentoByLavoroId } = await import('../../modules/vigneto/services/trattamenti-vigneto-service.js');
      const found = await findTrattamentoByLavoroId(lavoroId);
      if (!found) return null;
      return {
        modulo: 'vigneto',
        colturaId: found.vignetoId,
        trattamentoId: found.trattamentoId,
        trattamento: found.trattamento,
        collectionPath: `vigneti/${found.vignetoId}/trattamenti`
      };
    },
    async () => {
      const { findTrattamentoByLavoroId } = await import('../../modules/frutteto/services/trattamenti-frutteto-service.js');
      const found = await findTrattamentoByLavoroId(lavoroId);
      if (!found) return null;
      return {
        modulo: 'frutteto',
        colturaId: found.fruttetoId,
        trattamentoId: found.trattamentoId,
        trattamento: found.trattamento,
        collectionPath: `frutteti/${found.fruttetoId}/trattamenti`
      };
    },
    async () => {
      const { findTrattamentoByLavoroId } = await import('../../modules/seminativo/services/trattamenti-service.js');
      const found = await findTrattamentoByLavoroId(lavoroId);
      if (!found) return null;
      return {
        modulo: 'seminativo',
        colturaId: found.campagnaId || (found.trattamento && found.trattamento.campagnaId) || '',
        trattamentoId: found.trattamentoId,
        trattamento: found.trattamento,
        collectionPath: 'trattamentiSeminativo'
      };
    },
    async () => {
      const { findTrattamentoByLavoroId } = await import('../../modules/orticole/services/trattamenti-service.js');
      const found = await findTrattamentoByLavoroId(lavoroId);
      if (!found) return null;
      return {
        modulo: 'orticole',
        colturaId: found.campagnaId || (found.trattamento && found.trattamento.campagnaId) || '',
        trattamentoId: found.trattamentoId,
        trattamento: found.trattamento,
        collectionPath: 'trattamentiOrticole'
      };
    }
  ];

  for (const cerca of tentativi) {
    try {
      const found = await cerca();
      if (found && found.trattamentoId) return found;
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] ricerca trattamento:', err && err.message);
    }
  }
  return null;
}

async function creaTrattamentoDaLavoro(lavoroId) {
  const tentativi = [
    async () => {
      const { createTrattamentoFromLavoro } = await import('../../modules/vigneto/services/trattamenti-vigneto-service.js');
      return createTrattamentoFromLavoro(lavoroId);
    },
    async () => {
      const { createTrattamentoFromLavoro } = await import('../../modules/frutteto/services/trattamenti-frutteto-service.js');
      return createTrattamentoFromLavoro(lavoroId);
    },
    async () => {
      const { createTrattamentoFromLavoro } = await import('../../modules/seminativo/services/trattamenti-service.js');
      return createTrattamentoFromLavoro(lavoroId);
    },
    async () => {
      const { createTrattamentoFromLavoro } = await import('../../modules/orticole/services/trattamenti-service.js');
      return createTrattamentoFromLavoro(lavoroId);
    }
  ];

  for (const crea of tentativi) {
    try {
      const id = await crea();
      if (id) return id;
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] creazione trattamento:', err && err.message);
    }
  }
  return null;
}

async function superficiePerMiscela(lavoro) {
  const { superficieRealeLavoro } = await import('../../shared/js/registro-trattamenti.js');
  const daLavoro = superficieRealeLavoro(lavoro, null);
  if (daLavoro != null) return daLavoro;
  const superficieLavoro = Number(lavoro && (lavoro.superficie != null ? lavoro.superficie : lavoro.superficieHa));
  if (Number.isFinite(superficieLavoro) && superficieLavoro > 0) return superficieLavoro;
  if (lavoro && lavoro.terrenoId) {
    try {
      const { getTerreno } = await import('./terreni-service.js');
      const terreno = await getTerreno(lavoro.terrenoId);
      return superficieRealeLavoro(lavoro, terreno);
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] lettura terreno:', err && err.message);
    }
  }
  return null;
}

async function riempiProdottiDaMiscelaSeMancano(found, lavoro) {
  const miscela = lavoro && lavoro.miscelaPrevista;
  if (!miscela) return found;

  const esistenti = Array.isArray(found.trattamento && found.trattamento.prodotti)
    ? found.trattamento.prodotti.slice()
    : [];
  const validi = prodottiValidiPerScarico(esistenti);

  const { righeTrattamentoDaMiscela } = await import('../../shared/js/registro-trattamenti.js');
  const superficie = await superficiePerMiscela(lavoro);
  const daMiscela = righeTrattamentoDaMiscela(miscela, superficie);
  if (!daMiscela.prodotti.length) return found;

  let prodotti;
  if (!validi.length) {
    prodotti = daMiscela.prodotti;
  } else {
    const mancanti = daMiscela.prodotti.filter((riga) => !rigaGiaPresente(esistenti, riga));
    if (!mancanti.length) return found;
    prodotti = esistenti.concat(mancanti);
  }

  if (righeSenzaProdottoIdConNome(prodotti)) {
    const perNome = indiceProdottiPerNome(await caricaCatalogoProdottiTenant());
    prodotti = prodotti.map((riga) => risolviRigaPerNomeUnivoco(riga, perNome));
  }

  const tenantId = getCurrentTenantId();
  if (tenantId && found.collectionPath && found.trattamentoId) {
    await updateDocument(found.collectionPath, found.trattamentoId, { prodotti }, tenantId);
  }
  found.trattamento = { ...(found.trattamento || {}), prodotti };
  return found;
}

function dataScaricoValida(valore) {
  if (valore instanceof Date && !Number.isNaN(valore.getTime())) return valore;
  if (valore && typeof valore.toDate === 'function') {
    try {
      const d = valore.toDate();
      if (d instanceof Date && !Number.isNaN(d.getTime())) return d;
    } catch (_) { /* data non leggibile */ }
  }
  if (valore != null && valore !== '') {
    const d = new Date(valore);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
}

function dataScaricoDaLavoro(lavoro) {
  if (!lavoro) return new Date();
  return dataScaricoValida(lavoro.dataInizio)
    || dataScaricoValida(lavoro.dataFine)
    || dataScaricoValida(lavoro.data)
    || new Date();
}

function tipoLavoroNome(lavoro) {
  return String((lavoro && (lavoro.tipoLavoro || lavoro.tipo || lavoro.tipoLavoroNome)) || '');
}

async function lavoroEUnaConcimazione(lavoro, found) {
  const tipo = tipoLavoroNome(lavoro);
  const { tipoLavoroEConcimazione } = await import('../../shared/js/registro-trattamenti-lavoro.js');
  if (tipoLavoroEConcimazione(tipo)) return true;
  const tipoTrattamento = found && found.trattamento && found.trattamento.tipoTrattamento;
  if (String(tipoTrattamento || '').toLowerCase() === 'fertilizzante') return true;
  const categoria = lavoro && (lavoro.categoria || lavoro.categoriaRegistro);
  return String(categoria || '').toLowerCase() === 'concimazione';
}

async function categoriaScaricoDaLavoro(lavoro, found) {
  if (await lavoroEUnaConcimazione(lavoro, found)) return 'concimazione';
  return 'trattamenti';
}

async function lavoroRichiedeScaricoMagazzino(lavoro, found) {
  const tipo = tipoLavoroNome(lavoro);
  const { tipoLavoroConMiscela } = await import('../../shared/js/registro-trattamenti-lavoro.js');
  if (tipoLavoroConMiscela(tipo, lavoro)) return true;
  if (await lavoroEUnaConcimazione(lavoro, found)) return true;
  const prodotti = lavoro && lavoro.miscelaPrevista && lavoro.miscelaPrevista.prodotti;
  return Array.isArray(prodotti) && prodotti.length > 0;
}

/**
 * Scarico diretto dalla miscela del lavoro, quando non esiste una scheda
 * Vigneto/Frutteto/Seminativo/Orticole collegata, oppure la scheda non è scaricabile.
 */
async function scaricaDirettoDaLavoro(lavoro, lavoroId) {
  const tenantId = getCurrentTenantId();
  let lavoroLetto = lavoro || {};
  if (tenantId) {
    try {
      const fresco = await getDocumentData('lavori', lavoroId, tenantId);
      if (fresco) lavoroLetto = { ...lavoroLetto, ...fresco, ...campiPatchRilevanti(lavoroLetto), id: lavoroId };
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] rilettura lavoro:', err && err.message);
    }
  }

  const giaScaricato = idsMovimentiLavoro(lavoroLetto);
  if (giaScaricato.length) {
    const esistenti = await idsScaricoGiaPresenti(giaScaricato, lavoroId);
    if (esistenti.length) {
      return { eseguito: false, skipped: true, motivo: 'gia-scaricato', movimentoIds: esistenti };
    }
  }

  const risolto = await risolviProdottiPerNomeSeMancaId(lavoroLetto, null);
  lavoroLetto = risolto.lavoro;

  const { righeTrattamentoDaMiscela } = await import('../../shared/js/registro-trattamenti.js');
  const superficie = await superficiePerMiscela(lavoroLetto);
  const daMiscela = righeTrattamentoDaMiscela(lavoroLetto.miscelaPrevista, superficie);
  const prodotti = prodottiValidiPerScarico(daMiscela.prodotti);
  if (!prodotti.length) {
    return esitoSkip('nessun-prodotto-magazzino');
  }

  const { syncScarichiMagazzinoTrattamento } = await import('../../modules/magazzino/services/trattamento-scarico-magazzino-service.js');
  const esito = await syncScarichiMagazzinoTrattamento({
    modulo: 'lavoro',
    colturaId: lavoroLetto.terrenoId || '',
    trattamentoId: lavoroId,
    dataTrattamento: dataScaricoDaLavoro(lavoroLetto),
    lavoroId,
    attivitaId: null,
    prodotti,
    registraScaricoMagazzino: true,
    previousMovimentoIds: [],
    categoria: await categoriaScaricoDaLavoro(lavoroLetto, null)
  });

  if (esito && esito.saltato) {
    return esitoSkip('scarico-saltato', { movimentoIds: esito.movimentoIds || [] });
  }

  const movimentoIds = (esito && esito.movimentoIds) || [];
  if (!movimentoIds.length) {
    return esitoSkip('scarico-saltato');
  }

  if (tenantId) {
    await updateDocument('lavori', lavoroId, { magazzinoMovimentoIds: movimentoIds }, tenantId);
  }

  return {
    eseguito: true,
    skipped: false,
    movimentoIds,
    prodottiSottoSoglia: (esito && esito.prodottiSottoSoglia) || []
  };
}

async function fallbackScaricoDirettoDaMiscela(lavoro, lavoroId, found) {
  const giaScheda = idsMovimenti(found && found.trattamento);
  if (giaScheda.length) {
    const esistentiScheda = await idsScaricoGiaPresenti(giaScheda, lavoroId);
    if (esistentiScheda.length) {
      return { eseguito: true, skipped: true, motivo: 'gia-scaricato', movimentoIds: esistentiScheda };
    }
  }
  const giaLavoro = idsMovimentiLavoro(lavoro);
  if (giaLavoro.length) {
    const esistentiLavoro = await idsScaricoGiaPresenti(giaLavoro, lavoroId);
    if (esistentiLavoro.length) {
      return { eseguito: false, skipped: true, motivo: 'gia-scaricato', movimentoIds: esistentiLavoro };
    }
  }
  const giaUscite = await movimentiUscitaPerLavoro(lavoroId);
  if (giaUscite.length) {
    return { eseguito: true, skipped: true, motivo: 'gia-scaricato', movimentoIds: giaUscite };
  }
  if (!(await lavoroRichiedeScaricoMagazzino(lavoro, found))) {
    return esitoSkip('nessun-prodotto-magazzino');
  }
  return scaricaDirettoDaLavoro(lavoro, lavoroId);
}

/**
 * @param {object} lavoro
 * @param {{ lavoroId?: string }} [opts]
 * @returns {Promise<{ eseguito: boolean, skipped: boolean, motivo?: string, movimentoIds?: string[] }>}
 */
export async function scaricaMagazzinoSeTrattamentoChiuso(lavoro, opts = {}) {
  let lavoroId = '';
  let lavoroCorrente = lavoro;
  let found = null;
  try {
    lavoroId = String((opts && opts.lavoroId) || (lavoro && lavoro.id) || '').trim();
    if (!lavoroId) return logEsitoScarico(lavoroId, esitoSkip('lavoro-mancante'));

    const hasMagazzino = await hasModuleAccess('magazzino');
    if (!hasMagazzino) return logEsitoScarico(lavoroId, esitoSkip('modulo-magazzino-spento'));

    lavoroCorrente = await rileggiEFondiLavoro(lavoro, lavoroId);

    const giaSulLavoro = idsMovimentiLavoro(lavoroCorrente);
    if (giaSulLavoro.length) {
      const esistentiLavoro = await idsScaricoGiaPresenti(giaSulLavoro, lavoroId);
      if (esistentiLavoro.length) {
        return logEsitoScarico(lavoroId, {
          eseguito: false,
          skipped: true,
          motivo: 'gia-scaricato',
          movimentoIds: esistentiLavoro
        });
      }
    }

    found = await trovaTrattamentoCollegato(lavoroId);
    if (!found) {
      await creaTrattamentoDaLavoro(lavoroId);
      found = await trovaTrattamentoCollegato(lavoroId);
    }

    const risolto = await risolviProdottiPerNomeSeMancaId(lavoroCorrente, found);
    lavoroCorrente = risolto.lavoro;
    found = risolto.found;

    if (!found) {
      if (!(await lavoroRichiedeScaricoMagazzino(lavoroCorrente, found))) {
        return logEsitoScarico(lavoroId, esitoSkip('non-trattamento'));
      }
      return logEsitoScarico(lavoroId, await scaricaDirettoDaLavoro(lavoroCorrente, lavoroId));
    }

    const giaScaricato = idsMovimenti(found.trattamento);
    if (giaScaricato.length) {
      const esistentiScheda = await idsScaricoGiaPresenti(giaScaricato, lavoroId);
      if (esistentiScheda.length) {
        return logEsitoScarico(lavoroId, {
          eseguito: true,
          skipped: true,
          motivo: 'gia-scaricato',
          movimentoIds: esistentiScheda
        });
      }
    }

    found = await riempiProdottiDaMiscelaSeMancano(found, lavoroCorrente);

    const prodotti = prodottiValidiPerScarico(found.trattamento && found.trattamento.prodotti);
    if (!prodotti.length) {
      return logEsitoScarico(lavoroId, await fallbackScaricoDirettoDaMiscela(lavoroCorrente, lavoroId, found));
    }

    const { syncScarichiMagazzinoTrattamento } = await import('../../modules/magazzino/services/trattamento-scarico-magazzino-service.js');
    const esito = await syncScarichiMagazzinoTrattamento({
      modulo: found.modulo,
      colturaId: found.colturaId,
      trattamentoId: found.trattamentoId,
      dataTrattamento: dataScaricoValida(found.trattamento.data) || dataScaricoDaLavoro(lavoroCorrente),
      lavoroId,
      attivitaId: found.trattamento.attivitaId || null,
      prodotti: found.trattamento.prodotti,
      registraScaricoMagazzino: true,
      previousMovimentoIds: [],
      categoria: await categoriaScaricoDaLavoro(lavoroCorrente, found)
    });

    const movimentoIds = (esito && esito.movimentoIds) || [];
    if ((esito && esito.saltato) || !movimentoIds.length) {
      return logEsitoScarico(lavoroId, await fallbackScaricoDirettoDaMiscela(lavoroCorrente, lavoroId, found));
    }

    const tenantId = getCurrentTenantId();
    if (tenantId) {
      await updateDocument(
        found.collectionPath,
        found.trattamentoId,
        { magazzinoMovimentoIds: movimentoIds, magazzinoScaricoStornatoIl: null },
        tenantId
      );
      await updateDocument(
        'lavori',
        lavoroId,
        { magazzinoMovimentoIds: movimentoIds, magazzinoScaricoStornatoIl: null },
        tenantId
      );
    }

    return logEsitoScarico(lavoroId, {
      eseguito: true,
      skipped: false,
      movimentoIds,
      prodottiSottoSoglia: (esito && esito.prodottiSottoSoglia) || []
    });
  } catch (err) {
    console.warn('[scarico-chiusura-lavoro] scarico:', err && err.message);
    try {
      if (lavoroId) {
        const idsSalvati = [
          ...idsMovimentiLavoro(lavoroCorrente),
          ...idsMovimenti(found && found.trattamento)
        ];
        const giaPresenti = await idsScaricoGiaPresenti(idsSalvati, lavoroId);
        if (giaPresenti.length) {
          return logEsitoScarico(lavoroId, {
            eseguito: true,
            skipped: true,
            motivo: 'gia-scaricato',
            movimentoIds: giaPresenti
          });
        }
        if (lavoroCorrente && (await lavoroRichiedeScaricoMagazzino(lavoroCorrente, found))) {
          return logEsitoScarico(lavoroId, await scaricaDirettoDaLavoro(lavoroCorrente, lavoroId));
        }
      }
    } catch (fallbackErr) {
      console.warn('[scarico-chiusura-lavoro] fallback miscela:', fallbackErr && fallbackErr.message);
    }
    return logEsitoScarico(lavoroId, esitoSkip('errore-scrittura'));
  }
}

/**
 * Alla riapertura di un lavoro completato: storna gli scarichi automatici
 * sul lavoro e sull'eventuale scheda trattamento collegata.
 * @param {string} lavoroId
 * @param {object|null|undefined} lavoroOriginale
 * @returns {Promise<{ stornati: number, movimentoIds: string[] }>}
 */
export async function stornaScaricoMagazzinoSeLavoroRiaperto(lavoroId, lavoroOriginale) {
  const id = String(lavoroId || (lavoroOriginale && lavoroOriginale.id) || '').trim();
  if (!id) return { stornati: 0, movimentoIds: [] };

  const tenantId = getCurrentTenantId();
  let lavoro = lavoroOriginale && typeof lavoroOriginale === 'object' ? { ...lavoroOriginale } : {};
  if (tenantId) {
    try {
      const fresco = await getDocumentData('lavori', id, tenantId);
      if (fresco) lavoro = { ...lavoro, ...fresco, id };
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] rilettura lavoro per storno:', err && err.message);
    }
  }

  const ids = new Set([
    ...idsMovimentiLavoro(lavoro),
    ...(await movimentiUscitaPerLavoro(id))
  ]);

  let found = null;
  try {
    found = await trovaTrattamentoCollegato(id);
  } catch (err) {
    console.warn('[scarico-chiusura-lavoro] scheda per storno:', err && err.message);
  }
  idsMovimenti(found && found.trattamento).forEach((movId) => ids.add(movId));

  const movimentoIds = [...ids].filter(Boolean);
  if (!movimentoIds.length) return { stornati: 0, movimentoIds: [] };

  const { rimuoviMovimentiTrattamento } = await import('../../modules/magazzino/services/trattamento-scarico-magazzino-service.js');
  await rimuoviMovimentiTrattamento(movimentoIds);

  if (tenantId) {
    try {
      await updateDocument('lavori', id, {
        magazzinoMovimentoIds: [],
        movimentiMagazzinoIds: [],
        magazzinoScaricoStornatoIl: new Date()
      }, tenantId);
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] azzeramento movimenti lavoro:', err && err.message);
    }
    if (found && found.collectionPath && found.trattamentoId) {
      try {
        await updateDocument(
          found.collectionPath,
          found.trattamentoId,
          { magazzinoMovimentoIds: [], magazzinoScaricoStornatoIl: new Date() },
          tenantId
        );
      } catch (err) {
        console.warn('[scarico-chiusura-lavoro] azzeramento movimenti scheda:', err && err.message);
      }
    }
  }

  return { stornati: movimentoIds.length, movimentoIds };
}

function idsMovimentiAttivita(attivita) {
  return idsMovimentiLavoro(attivita);
}

/**
 * Scarico magazzino per un'attività del Diario senza lavoro collegato,
 * se la miscela ha prodotti. Una seconda chiamata non duplica i movimenti.
 * @param {object} attivita
 * @param {{ attivitaId?: string }} [opts]
 */
export async function scaricaMagazzinoSeAttivitaStandalone(attivita, opts = {}) {
  const attivitaId = String((opts && opts.attivitaId) || (attivita && attivita.id) || '').trim();
  if (!attivitaId) return esitoSkip('lavoro-mancante');
  if (attivita && attivita.lavoroId) return esitoSkip('non-trattamento');

  try {
    const hasMagazzino = await hasModuleAccess('magazzino');
    if (!hasMagazzino) return esitoSkip('modulo-magazzino-spento');

    const tenantId = getCurrentTenantId();
    let corrente = attivita && typeof attivita === 'object' ? { ...attivita, id: attivitaId } : { id: attivitaId };
    if (tenantId) {
      try {
        const fresco = await getDocumentData('attivita', attivitaId, tenantId);
        if (fresco) corrente = { ...corrente, ...fresco, id: attivitaId };
      } catch (err) {
        console.warn('[scarico-chiusura-lavoro] rilettura attività:', err && err.message);
      }
    }
    if (corrente.lavoroId) return esitoSkip('non-trattamento');

    const prodottiMiscela = corrente.miscelaPrevista && corrente.miscelaPrevista.prodotti;
    if (!Array.isArray(prodottiMiscela) || !prodottiMiscela.length) {
      return esitoSkip('non-trattamento');
    }

    const gia = idsMovimentiAttivita(corrente);
    if (gia.length) {
      const esistenti = await idsScaricoGiaPresenti(gia, attivitaId);
      if (esistenti.length) {
        return { eseguito: false, skipped: true, motivo: 'gia-scaricato', movimentoIds: esistenti };
      }
    }

    const risolto = await risolviProdottiPerNomeSeMancaId(corrente, null);
    corrente = risolto.lavoro || corrente;

    const { righeTrattamentoDaMiscela } = await import('../../shared/js/registro-trattamenti.js');
    const superficie = await superficiePerMiscela(corrente);
    const daMiscela = righeTrattamentoDaMiscela(corrente.miscelaPrevista, superficie);
    const prodotti = prodottiValidiPerScarico(daMiscela.prodotti);
    if (!prodotti.length) return esitoSkip('nessun-prodotto-magazzino');

    const { syncScarichiMagazzinoTrattamento } = await import('../../modules/magazzino/services/trattamento-scarico-magazzino-service.js');
    const esito = await syncScarichiMagazzinoTrattamento({
      modulo: 'attivita',
      colturaId: corrente.terrenoId || '',
      trattamentoId: attivitaId,
      dataTrattamento: dataScaricoDaLavoro(corrente),
      lavoroId: null,
      attivitaId,
      prodotti,
      registraScaricoMagazzino: true,
      previousMovimentoIds: gia,
      categoria: await categoriaScaricoDaLavoro(corrente, null)
    });

    if (esito && esito.saltato) {
      return esitoSkip('scarico-saltato', { movimentoIds: esito.movimentoIds || [] });
    }
    const movimentoIds = (esito && esito.movimentoIds) || [];
    if (!movimentoIds.length) return esitoSkip('scarico-saltato');

    if (tenantId) {
      await updateDocument('attivita', attivitaId, {
        magazzinoMovimentoIds: movimentoIds,
        magazzinoScaricoStornatoIl: null
      }, tenantId);
    }

    return {
      eseguito: true,
      skipped: false,
      movimentoIds,
      prodottiSottoSoglia: (esito && esito.prodottiSottoSoglia) || []
    };
  } catch (err) {
    console.warn('[scarico-chiusura-lavoro] scarico attività:', err && err.message);
    return esitoSkip('errore-scrittura');
  }
}

/**
 * Storno degli scarichi di un'attività standalone (prodotti tolti, azzerati o attività eliminata).
 * @param {string} attivitaId
 * @param {object|null|undefined} attivitaOriginale
 */
export async function stornaScaricoMagazzinoSeAttivitaStandalone(attivitaId, attivitaOriginale) {
  const id = String(attivitaId || (attivitaOriginale && attivitaOriginale.id) || '').trim();
  if (!id) return { stornati: 0, movimentoIds: [] };

  const tenantId = getCurrentTenantId();
  let attivita = attivitaOriginale && typeof attivitaOriginale === 'object' ? { ...attivitaOriginale } : {};
  if (tenantId) {
    try {
      const fresco = await getDocumentData('attivita', id, tenantId);
      if (fresco) attivita = { ...attivita, ...fresco, id };
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] rilettura attività per storno:', err && err.message);
    }
  }

  const movimentoIds = [...new Set(idsMovimentiAttivita(attivita).filter(Boolean))];
  if (!movimentoIds.length) return { stornati: 0, movimentoIds: [] };

  const { rimuoviMovimentiTrattamento } = await import('../../modules/magazzino/services/trattamento-scarico-magazzino-service.js');
  await rimuoviMovimentiTrattamento(movimentoIds);

  if (tenantId) {
    try {
      await updateDocument('attivita', id, {
        magazzinoMovimentoIds: [],
        movimentiMagazzinoIds: [],
        magazzinoScaricoStornatoIl: new Date()
      }, tenantId);
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] azzeramento movimenti attività:', err && err.message);
    }
  }

  return { stornati: movimentoIds.length, movimentoIds };
}

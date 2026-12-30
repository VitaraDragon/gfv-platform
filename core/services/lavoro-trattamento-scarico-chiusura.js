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
import { chiusuraRipresaParziale } from './lavoro-ripresa-criteri.js';
import { entraLockChiusura, esciLockChiusura } from './chiusura-lavoro-lock.js';

const cacheSchedaChiusura = new Map();

function chiaveCacheScheda(lavoroId) {
  return String(lavoroId || '').trim();
}

export function svuotaCacheSchedaChiusura() {
  cacheSchedaChiusura.clear();
}

async function marcaChiusuraMagazzinoInCorso(lavoroId) {
  const tenantId = getCurrentTenantId();
  const id = String(lavoroId || '').trim();
  if (!tenantId || !id) return;
  try {
    await updateDocument('lavori', id, { chiusuraMagazzino: 'in_corso' }, tenantId);
  } catch (err) {
    console.warn('[scarico-chiusura-lavoro] marcatore chiusura:', err && err.message);
  }
}

async function pulisciChiusuraMagazzino(lavoroId) {
  const tenantId = getCurrentTenantId();
  const id = String(lavoroId || '').trim();
  if (!tenantId || !id) return;
  try {
    await updateDocument('lavori', id, { chiusuraMagazzino: null }, tenantId);
  } catch (err) {
    console.warn('[scarico-chiusura-lavoro] pulizia marcatore chiusura:', err && err.message);
  }
}

function scaricoChiusuraRiuscito(esito) {
  if (!esito) return false;
  if (esito.eseguito === true && esito.skipped !== true) return true;
  const motivo = String(esito.motivo || '');
  return motivo === 'gia-scaricato'
    || motivo === 'non-trattamento'
    || motivo === 'modulo-magazzino-spento'
    || motivo === 'niente-superficie-eseguita'
    || motivo === 'nessun-prodotto-magazzino'
    || motivo === 'nessun-prodotto-previsto'
    || motivo === 'lavoro-mancante';
}

export { chiusuraRipresaParziale };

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
  if (!riga || riga.quantita == null || riga.quantita === '') return NaN;
  const grezza = riga.quantita;
  if (typeof grezza === 'number') return Number.isFinite(grezza) ? grezza : NaN;
  const testo = String(grezza).trim();
  if (!testo) return NaN;
  const normalizzato = testo.includes(',') ? testo.replace(/\./g, '').replace(',', '.') : testo;
  const q = Number(normalizzato);
  return Number.isFinite(q) ? q : NaN;
}

/** Riga scaricabile: collegata al magazzino e con quantità positiva. */
function rigaValidaPerScarico(riga) {
  return !!(riga && riga.prodottoId && quantitaRiga(riga) > 0);
}

function prodottiValidiPerScarico(prodotti) {
  return (Array.isArray(prodotti) ? prodotti : []).filter(rigaValidaPerScarico);
}

function prodottiPresentiInMiscela(prodotti) {
  return (Array.isArray(prodotti) ? prodotti : []).filter((riga) => {
    if (!riga || typeof riga !== 'object') return false;
    return !!(nomeRigaProdotto(riga) || (riga.prodottoId && String(riga.prodottoId).trim()));
  });
}

/** Nessun prodotto in miscela/scheda → skip silenzioso; prodotto senza magazzino → avviso. */
function motivoProdottiAssentiPerScarico(prodotti) {
  if (!prodottiPresentiInMiscela(prodotti).length) return 'nessun-prodotto-previsto';
  return 'nessun-prodotto-magazzino';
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

function movimentoScaricoValido(doc) {
  if (!doc) return false;
  if (String(doc.tipo || '').toLowerCase() !== 'uscita') return false;
  if (doc.giacenzaApplicata === false) return false;
  return true;
}

async function documentiMovimentiEsistenti(ids) {
  const tenantId = getCurrentTenantId();
  const lista = (Array.isArray(ids) ? ids : []).map((id) => String(id || '').trim()).filter(Boolean);
  if (!tenantId || !lista.length) return [];
  const esistenti = [];
  for (const id of lista) {
    try {
      const doc = await getDocumentData('movimentiMagazzino', id, tenantId);
      if (doc) esistenti.push({ id, ...doc });
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] lettura movimento:', err && err.message);
    }
  }
  return esistenti;
}

async function documentiUscitaPerCampo(campo, valore) {
  const tenantId = getCurrentTenantId();
  const id = String(valore || '').trim();
  if (!tenantId || !id) return [];
  try {
    const docs = await getCollectionData('movimentiMagazzino', {
      tenantId,
      where: [[campo, '==', id]]
    });
    const { isMovimentoCarburante } = await import('../../shared/js/riga-registro-da-lavoro.js');
    return (Array.isArray(docs) ? docs : [])
      .filter((doc) => doc && String(doc.tipo || '').toLowerCase() === 'uscita')
      .filter((doc) => !isMovimentoCarburante(doc))
      .map((doc) => ({ id: doc.id, ...doc }))
      .filter((doc) => doc.id);
  } catch (err) {
    console.warn('[scarico-chiusura-lavoro] ricerca movimenti:', err && err.message);
    return [];
  }
}

async function documentiUscitaPerLavoro(lavoroId) {
  return documentiUscitaPerCampo('lavoroId', lavoroId);
}

async function documentiUscitaPerAttivita(attivitaId) {
  return documentiUscitaPerCampo('attivitaId', attivitaId);
}

async function idsMovimentiEsistenti(ids) {
  return (await documentiMovimentiEsistenti(ids)).map((doc) => doc.id).filter(Boolean);
}

async function movimentiUscitaPerLavoro(lavoroId) {
  return (await documentiUscitaPerLavoro(lavoroId)).map((doc) => doc.id).filter(Boolean);
}

async function documentiScaricoGiaPresenti(idsSalvati, lavoroId) {
  const daIds = await documentiMovimentiEsistenti(idsSalvati);
  if (daIds.length) return daIds;
  return documentiUscitaPerLavoro(lavoroId);
}

async function idsScaricoGiaPresenti(idsSalvati, lavoroId) {
  return (await documentiScaricoGiaPresenti(idsSalvati, lavoroId)).map((doc) => doc.id).filter(Boolean);
}

function prodottiDaFonteScarico(lavoro, found) {
  const daScheda = found && found.trattamento && Array.isArray(found.trattamento.prodotti)
    ? found.trattamento.prodotti
    : [];
  if (daScheda.length) return daScheda;
  return lavoro && lavoro.miscelaPrevista && Array.isArray(lavoro.miscelaPrevista.prodotti)
    ? lavoro.miscelaPrevista.prodotti
    : [];
}

function prodottiAttesiDaScarico(lavoro, found) {
  const fonte = prodottiDaFonteScarico(lavoro, found);
  const conId = (Array.isArray(fonte) ? fonte : []).filter((riga) => riga && riga.prodottoId && String(riga.prodottoId).trim());
  if (conId.length) return conId;
  return prodottiValidiPerScarico(fonte);
}

function prodottiNonCollegabili(lavoro, found) {
  return (Array.isArray(prodottiDaFonteScarico(lavoro, found)) ? prodottiDaFonteScarico(lavoro, found) : [])
    .filter((riga) => riga && prodottoIdAssente(riga) && (nomeRigaProdotto(riga) || quantitaRiga(riga) > 0));
}

function nomiProdottiMancanti(righe) {
  return (Array.isArray(righe) ? righe : [])
    .map((riga) => nomeRigaProdotto(riga) || (riga && riga.prodottoId) || 'prodotto')
    .filter(Boolean);
}

function prodottiMancantiDaCopertura(movimenti, prodottiAttesi) {
  const validi = (Array.isArray(movimenti) ? movimenti : []).filter(movimentoScaricoValido);
  const coperti = new Set(validi.map((mov) => String(mov.prodottoId || '').trim()).filter(Boolean));
  return (Array.isArray(prodottiAttesi) ? prodottiAttesi : []).filter((riga) => {
    const id = riga && riga.prodottoId ? String(riga.prodottoId).trim() : '';
    return !id || !coperti.has(id);
  });
}

function scaricoCopreProdottiAttesi(movimenti, prodottiAttesi) {
  const validi = (Array.isArray(movimenti) ? movimenti : []).filter(movimentoScaricoValido);
  const idsAttesi = (Array.isArray(prodottiAttesi) ? prodottiAttesi : [])
    .map((riga) => (riga && riga.prodottoId ? String(riga.prodottoId).trim() : ''))
    .filter(Boolean);
  if (!idsAttesi.length) return validi.length > 0;
  if (!validi.length) return false;
  const coperti = new Set(validi.map((mov) => String(mov.prodottoId || '').trim()).filter(Boolean));
  if (idsAttesi.every((id) => coperti.has(id))) return true;
  const senzaProdotto = validi.filter((mov) => !mov.prodottoId);
  return senzaProdotto.length === validi.length && validi.length >= idsAttesi.length;
}

async function scaricoLavoroGiaCompleto(idsSalvati, lavoroId, lavoro, found) {
  const documenti = await documentiScaricoGiaPresenti(idsSalvati, lavoroId);
  if (!documenti.length) return { completo: false, documenti: [], ids: [] };
  const attesi = prodottiAttesiDaScarico(lavoro, found);
  const completo = scaricoCopreProdottiAttesi(documenti, attesi);
  return {
    completo,
    documenti,
    ids: documenti.map((doc) => doc.id).filter(Boolean)
  };
}

function numeroSuperficie(valore) {
  const n = Number(valore);
  return Number.isFinite(n) ? n : null;
}

function lavoroPadreChiusoDaRipresa(lavoro) {
  // Una ripresa non è mai il padre chiuso, anche se per errore avesse il campo.
  return !!(lavoro && lavoro.completatoTramiteRipresaId && !lavoro.ripresaDaLavoroId);
}

/**
 * Ettari già svolti sul padre chiuso da ripresa.
 * Snapshot `superficieEseguitaPrimaRipresa` se presente (anche 0);
 * sui documenti vecchi solo `superficieTotaleLavorata` > 0.
 * Mai la percentuale dopo la chiusura e mai la superficie piena del terreno.
 */
function superficieEseguitaPadre(lavoro) {
  const snap = numeroSuperficie(lavoro && lavoro.superficieEseguitaPrimaRipresa);
  if (snap != null) return snap > 0 ? snap : 0;
  const lavorata = numeroSuperficie(lavoro && lavoro.superficieTotaleLavorata);
  if (lavorata != null && lavorata > 0) return lavorata;
  const zone = lavoro && (lavoro.zone || lavoro.zoneLavorate);
  if (Array.isArray(zone) && zone.length) {
    let somma = 0;
    zone.forEach((zona) => {
      const ha = numeroSuperficie(zona && (zona.superficieHa != null ? zona.superficieHa : zona.superficie));
      if (ha != null && ha > 0) somma += ha;
    });
    if (somma > 0) return somma;
  }
  const perc = numeroSuperficie(lavoro && lavoro.percentualeCompletamento);
  const tot = numeroSuperficie(lavoro && (lavoro.superficie != null ? lavoro.superficie : lavoro.superficieHa));
  if (perc != null && perc > 0 && perc < 100 && tot != null && tot > 0) {
    return tot * perc / 100;
  }
  return 0;
}

function padreSospesoSenzaLavorazione(lavoro) {
  return superficieEseguitaPadre(lavoro) <= 0;
}

function miscelaHaProdottiMagazzino(lavoro) {
  const prodotti = lavoro && lavoro.miscelaPrevista && lavoro.miscelaPrevista.prodotti;
  if (!Array.isArray(prodotti) || !prodotti.length) return false;
  return prodotti.some((riga) => riga && (
    (riga.prodottoId && String(riga.prodottoId).trim())
    || nomeRigaProdotto(riga)
  ));
}

function skipScaricoAnomalo(esito) {
  if (!esito || (esito.eseguito === true && esito.skipped !== true)) return false;
  const motivo = String(esito.motivo || '');
  return motivo === 'nessun-prodotto-magazzino'
    || motivo === 'scarico-saltato'
    || motivo === 'errore-scrittura'
    || motivo === 'scarico-parziale';
}

function logEsitoScarico(lavoroId, esito) {
  const movimentoIds = Array.isArray(esito && esito.movimentoIds) ? esito.movimentoIds.filter(Boolean) : [];
  const payload = {
    lavoroId: lavoroId || '',
    eseguito: !!(esito && esito.eseguito),
    skipped: !!(esito && esito.skipped),
    motivo: (esito && esito.motivo) || (esito && esito.eseguito && !esito.skipped ? 'eseguito' : ''),
    movimenti: movimentoIds.length
  };
  if (skipScaricoAnomalo(esito) && movimentoIds.length === 0) {
    console.warn('[scarico-chiusura-lavoro] lavoro completato senza movimenti di scarico:', payload);
  } else {
    console.info('[scarico-chiusura-lavoro]', payload);
  }
  return esito;
}

function campiPatchRilevanti(lavoroPassato) {
  const patch = {};
  if (!lavoroPassato || typeof lavoroPassato !== 'object') return patch;
  if (lavoroPassato.stato != null && String(lavoroPassato.stato).trim() !== '') {
    patch.stato = lavoroPassato.stato;
  }
  const isRipresa = !!lavoroPassato.ripresaDaLavoroId;
  // Sulla ripresa la quota stabile è superficieRipresaHa: non far vincere
  // un patch di chiusura che ha messo la superficie piena o azzerato la rimanenza.
  if (!isRipresa && lavoroPassato.superficieTotaleLavorata != null) {
    patch.superficieTotaleLavorata = lavoroPassato.superficieTotaleLavorata;
  }
  if (lavoroPassato.percentualeCompletamento != null) {
    patch.percentualeCompletamento = lavoroPassato.percentualeCompletamento;
  }
  if (!isRipresa && lavoroPassato.superficieRimanente != null) {
    patch.superficieRimanente = lavoroPassato.superficieRimanente;
  }
  if (lavoroPassato.superficieRipresaHa != null) {
    patch.superficieRipresaHa = lavoroPassato.superficieRipresaHa;
  }
  if (lavoroPassato.completatoTramiteRipresaId != null) {
    patch.completatoTramiteRipresaId = lavoroPassato.completatoTramiteRipresaId;
  }
  if (lavoroPassato.superficieEseguitaPrimaRipresa != null) {
    patch.superficieEseguitaPrimaRipresa = lavoroPassato.superficieEseguitaPrimaRipresa;
  }
  if (lavoroPassato.ripresaDaLavoroId != null) {
    patch.ripresaDaLavoroId = lavoroPassato.ripresaDaLavoroId;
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

async function trovaTrattamentoCollegato(lavoroId, lavoro = null) {
  const cacheKey = chiaveCacheScheda(lavoroId);
  if (cacheKey && cacheSchedaChiusura.has(cacheKey)) {
    return cacheSchedaChiusura.get(cacheKey);
  }
  const terrenoId = lavoro && lavoro.terrenoId ? String(lavoro.terrenoId).trim() : '';
  const optsFind = terrenoId ? { terrenoId } : {};
  const tentativi = [
    async () => {
      const { findTrattamentoByLavoroId } = await import('../../modules/vigneto/services/trattamenti-vigneto-service.js');
      const found = await findTrattamentoByLavoroId(lavoroId, optsFind);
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
      const found = await findTrattamentoByLavoroId(lavoroId, optsFind);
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
      if (found && found.trattamentoId) {
        if (cacheKey) cacheSchedaChiusura.set(cacheKey, found);
        return found;
      }
    } catch (err) {
      console.warn('[scarico-chiusura-lavoro] ricerca trattamento:', err && err.message);
    }
  }
  if (cacheKey) cacheSchedaChiusura.set(cacheKey, null);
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

function superficieDaQuantitaMiscela(lavoro) {
  const prodotti = lavoro && lavoro.miscelaPrevista && Array.isArray(lavoro.miscelaPrevista.prodotti)
    ? lavoro.miscelaPrevista.prodotti
    : [];
  for (const riga of prodotti) {
    const quantita = numeroSuperficie(riga && riga.quantita);
    const dose = numeroSuperficie(riga && (riga.dosePerEttaro != null ? riga.dosePerEttaro : riga.dosaggio));
    if (quantita != null && quantita > 0 && dose != null && dose > 0) {
      return quantita / dose;
    }
  }
  return null;
}

async function superficiePerMiscela(lavoro) {
  // Ripresa: mai trattarla come padre chiuso e mai usare la superficie piena del terreno.
  if (lavoro && lavoro.ripresaDaLavoroId) {
    const prevista = numeroSuperficie(lavoro.superficieRipresaHa);
    if (prevista != null && prevista > 0) return prevista;
    const rimanente = numeroSuperficie(lavoro.superficieRimanente);
    if (rimanente != null && rimanente > 0) return rimanente;
    const daQuantita = superficieDaQuantitaMiscela(lavoro);
    if (daQuantita != null && daQuantita > 0) return daQuantita;
    return null;
  }
  if (lavoroPadreChiusoDaRipresa(lavoro)) {
    return superficieEseguitaPadre(lavoro);
  }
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
  const { tipoLavoroConMiscela, tipoLavoroConSeme } = await import('../../shared/js/registro-trattamenti-lavoro.js');
  if (tipoLavoroConMiscela(tipo, lavoro)) return true;
  if (tipoLavoroConSeme(tipo, lavoro)) {
    const prodotti = lavoro && lavoro.miscelaPrevista && lavoro.miscelaPrevista.prodotti;
    return Array.isArray(prodotti) && prodotti.length > 0;
  }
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
    const stato = await scaricoLavoroGiaCompleto(giaScaricato, lavoroId, lavoroLetto, null);
    if (stato.completo) {
      return { eseguito: false, skipped: true, motivo: 'gia-scaricato', movimentoIds: stato.ids };
    }
  }

  const risolto = await risolviProdottiPerNomeSeMancaId(lavoroLetto, null);
  lavoroLetto = risolto.lavoro;

  if (lavoroPadreChiusoDaRipresa(lavoroLetto) && padreSospesoSenzaLavorazione(lavoroLetto)) {
    return esitoSkip('niente-superficie-eseguita');
  }

  const { righeTrattamentoDaMiscela } = await import('../../shared/js/registro-trattamenti.js');
  const superficie = await superficiePerMiscela(lavoroLetto);
  const daMiscela = righeTrattamentoDaMiscela(lavoroLetto.miscelaPrevista, superficie);
  const prodotti = prodottiValidiPerScarico(daMiscela.prodotti);
  if (!prodotti.length) {
    return esitoSkip(motivoProdottiAssentiPerScarico(daMiscela.prodotti));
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
    previousMovimentoIds: giaScaricato,
    categoria: await categoriaScaricoDaLavoro(lavoroLetto, null)
  });

  if (esito && esito.saltato) {
    return esitoSkip('scarico-saltato', { movimentoIds: esito.movimentoIds || [] });
  }

  const movimentoIds = (esito && esito.movimentoIds) || [];
  if (!movimentoIds.length && !(esito && Array.isArray(esito.scartate) && esito.scartate.length)) {
    return esitoSkip('scarico-saltato');
  }

  return riconciliaScaricoDopoScrittura({
    lavoro: lavoroLetto,
    lavoroId,
    found: null,
    prodotti,
    syncParams: {
      modulo: 'lavoro',
      colturaId: lavoroLetto.terrenoId || '',
      trattamentoId: lavoroId,
      dataTrattamento: dataScaricoDaLavoro(lavoroLetto),
      lavoroId,
      attivitaId: null,
      prodotti,
      registraScaricoMagazzino: true,
      previousMovimentoIds: giaScaricato,
      categoria: await categoriaScaricoDaLavoro(lavoroLetto, null)
    },
    movimentoIds,
    prodottiSottoSoglia: (esito && esito.prodottiSottoSoglia) || [],
    aggiornaScheda: false
  });
}

async function fallbackScaricoDirettoDaMiscela(lavoro, lavoroId, found) {
  const giaScheda = idsMovimenti(found && found.trattamento);
  if (giaScheda.length) {
    const statoScheda = await scaricoLavoroGiaCompleto(giaScheda, lavoroId, lavoro, found);
    if (statoScheda.completo) {
      return { eseguito: true, skipped: true, motivo: 'gia-scaricato', movimentoIds: statoScheda.ids };
    }
  }
  const giaLavoro = idsMovimentiLavoro(lavoro);
  if (giaLavoro.length) {
    const statoLavoro = await scaricoLavoroGiaCompleto(giaLavoro, lavoroId, lavoro, found);
    if (statoLavoro.completo) {
      return { eseguito: false, skipped: true, motivo: 'gia-scaricato', movimentoIds: statoLavoro.ids };
    }
  }
  const giaUscite = await documentiUscitaPerLavoro(lavoroId);
  if (giaUscite.length && scaricoCopreProdottiAttesi(giaUscite, prodottiAttesiDaScarico(lavoro, found))) {
    return {
      eseguito: true,
      skipped: true,
      motivo: 'gia-scaricato',
      movimentoIds: giaUscite.map((doc) => doc.id).filter(Boolean)
    };
  }
  if (!(await lavoroRichiedeScaricoMagazzino(lavoro, found))) {
    const prodottiScheda = (found && found.trattamento && found.trattamento.prodotti)
      || (lavoro && lavoro.miscelaPrevista && lavoro.miscelaPrevista.prodotti)
      || [];
    return esitoSkip(motivoProdottiAssentiPerScarico(prodottiScheda));
  }
  return scaricaDirettoDaLavoro(lavoro, lavoroId);
}

/**
 * Dopo la scrittura: rilegge le uscite, riprova solo i prodotti mancanti
 * (ID deterministico, quindi senza duplicare) e, se resta un buco, esito esplicito.
 */
async function riconciliaScaricoDopoScrittura(opts) {
  const lavoro = opts.lavoro;
  const lavoroId = opts.lavoroId;
  const found = opts.found;
  const prodotti = Array.isArray(opts.prodotti) ? opts.prodotti : [];
  const attivitaId = opts.attivitaId || null;
  const tenantId = getCurrentTenantId();

  const leggiUscite = async () => {
    if (attivitaId && !lavoroId) return documentiUscitaPerAttivita(attivitaId);
    const daLavoro = lavoroId ? await documentiUscitaPerLavoro(lavoroId) : [];
    if (daLavoro.length) return daLavoro;
    if (attivitaId) return documentiUscitaPerAttivita(attivitaId);
    return daLavoro;
  };

  const unisciUscite = async (idsExtra) => {
    const daCampo = await leggiUscite();
    const visti = new Set(daCampo.map((doc) => doc.id));
    const daIds = await documentiMovimentiEsistenti(idsExtra);
    daIds.forEach((doc) => {
      if (doc && doc.id && !visti.has(doc.id) && movimentoScaricoValido(doc)) {
        daCampo.push(doc);
        visti.add(doc.id);
      }
    });
    return daCampo;
  };

  let uscite = await unisciUscite(opts.movimentoIds);
  let attesi = prodottiAttesiDaScarico(lavoro, found);
  if (!attesi.length) attesi = prodottiValidiPerScarico(prodotti);
  let coperturaOk = scaricoCopreProdottiAttesi(uscite, attesi);
  let mancanti = coperturaOk ? [] : prodottiMancantiDaCopertura(uscite, attesi);
  const nonCollegabili = prodottiNonCollegabili(lavoro, found);

  if (mancanti.length && opts.syncParams) {
    try {
      const { syncScarichiMagazzinoTrattamento } = await import('../../modules/magazzino/services/trattamento-scarico-magazzino-service.js');
      const retry = await syncScarichiMagazzinoTrattamento({
        ...opts.syncParams,
        prodotti: attesi.length ? attesi : prodotti,
        previousMovimentoIds: uscite.map((doc) => doc.id).filter(Boolean)
      });
      if (retry && Array.isArray(retry.movimentoIds) && retry.movimentoIds.length) {
        opts.movimentoIds = retry.movimentoIds;
      }
      if (retry && Array.isArray(retry.prodottiSottoSoglia)) {
        opts.prodottiSottoSoglia = retry.prodottiSottoSoglia;
      }
    } catch (retryErr) {
      console.warn('[scarico-chiusura-lavoro] retry prodotti mancanti:', retryErr && retryErr.message);
      if (retryErr && Array.isArray(retryErr.movimentoIds)) {
        opts.movimentoIds = retryErr.movimentoIds;
      }
    }
    uscite = await unisciUscite(opts.movimentoIds);
    coperturaOk = scaricoCopreProdottiAttesi(uscite, attesi);
    mancanti = coperturaOk ? [] : prodottiMancantiDaCopertura(uscite, attesi);
  }

  const movimentoIds = (uscite.length
    ? uscite.map((doc) => doc.id)
    : (Array.isArray(opts.movimentoIds) ? opts.movimentoIds : [])
  ).filter(Boolean);

  if (tenantId && movimentoIds.length) {
    if (attivitaId && !lavoroId) {
      await updateDocument('attivita', attivitaId, {
        magazzinoMovimentoIds: movimentoIds,
        magazzinoScaricoStornatoIl: null
      }, tenantId);
    } else if (lavoroId) {
      await updateDocument('lavori', lavoroId, {
        magazzinoMovimentoIds: movimentoIds
      }, tenantId);
      if (opts.aggiornaScheda && found && found.collectionPath && found.trattamentoId) {
        try {
          await updateDocument(
            found.collectionPath,
            found.trattamentoId,
            { magazzinoMovimentoIds: movimentoIds, magazzinoScaricoStornatoIl: null },
            tenantId
          );
        } catch (schedaErr) {
          console.warn('[scarico-chiusura-lavoro] aggiornamento scheda:', schedaErr && schedaErr.message);
        }
      }
    }
  }

  if (mancanti.length || nonCollegabili.length) {
    return esitoSkip('scarico-parziale', {
      movimentoIds,
      prodottiMancanti: nomiProdottiMancanti(mancanti.concat(nonCollegabili)),
      prodottiSottoSoglia: opts.prodottiSottoSoglia || []
    });
  }

  if (!movimentoIds.length) {
    return esitoSkip(attesi.length ? 'scarico-saltato' : motivoProdottiAssentiPerScarico(attesi));
  }

  return {
    eseguito: true,
    skipped: false,
    movimentoIds,
    prodottiSottoSoglia: opts.prodottiSottoSoglia || []
  };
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
    if (lavoroId) cacheSchedaChiusura.delete(chiaveCacheScheda(lavoroId));
    if (!lavoroId) return logEsitoScarico(lavoroId, esitoSkip('lavoro-mancante'));

    lavoroCorrente = await rileggiEFondiLavoro(lavoro, lavoroId);

    found = await trovaTrattamentoCollegato(lavoroId, lavoroCorrente);
    if (!found) {
      await creaTrattamentoDaLavoro(lavoroId);
      if (lavoroId) cacheSchedaChiusura.delete(chiaveCacheScheda(lavoroId));
      found = await trovaTrattamentoCollegato(lavoroId, lavoroCorrente);
    }

    const hasMagazzino = await hasModuleAccess('magazzino');
    if (!hasMagazzino) return logEsitoScarico(lavoroId, esitoSkip('modulo-magazzino-spento'));

    if (lavoroPadreChiusoDaRipresa(lavoroCorrente) && padreSospesoSenzaLavorazione(lavoroCorrente)) {
      return logEsitoScarico(lavoroId, esitoSkip('niente-superficie-eseguita'));
    }

    const giaSulLavoro = idsMovimentiLavoro(lavoroCorrente);
    if (giaSulLavoro.length) {
      const statoLavoro = await scaricoLavoroGiaCompleto(giaSulLavoro, lavoroId, lavoroCorrente, found);
      if (statoLavoro.completo) {
        return logEsitoScarico(lavoroId, {
          eseguito: false,
          skipped: true,
          motivo: 'gia-scaricato',
          movimentoIds: statoLavoro.ids
        });
      }
    }

    const risolto = await risolviProdottiPerNomeSeMancaId(lavoroCorrente, found);
    lavoroCorrente = risolto.lavoro;
    found = risolto.found;

    if (!found) {
      const richiede = await lavoroRichiedeScaricoMagazzino(lavoroCorrente, found);
      if (!richiede && !miscelaHaProdottiMagazzino(lavoroCorrente)) {
        return logEsitoScarico(lavoroId, esitoSkip('non-trattamento'));
      }
      return logEsitoScarico(lavoroId, await scaricaDirettoDaLavoro(lavoroCorrente, lavoroId));
    }

    const giaScaricato = idsMovimenti(found.trattamento);
    if (giaScaricato.length) {
      const statoScheda = await scaricoLavoroGiaCompleto(giaScaricato, lavoroId, lavoroCorrente, found);
      if (statoScheda.completo) {
        return logEsitoScarico(lavoroId, {
          eseguito: true,
          skipped: true,
          motivo: 'gia-scaricato',
          movimentoIds: statoScheda.ids
        });
      }
    }

    found = await riempiProdottiDaMiscelaSeMancano(found, lavoroCorrente);

    if (lavoroPadreChiusoDaRipresa(lavoroCorrente) && padreSospesoSenzaLavorazione(lavoroCorrente)) {
      return logEsitoScarico(lavoroId, esitoSkip('niente-superficie-eseguita'));
    }

    let prodotti = prodottiValidiPerScarico(found.trattamento && found.trattamento.prodotti);
    const ricalcolaDaMiscela = (lavoroCorrente && lavoroCorrente.ripresaDaLavoroId)
      || (lavoroPadreChiusoDaRipresa(lavoroCorrente) && !padreSospesoSenzaLavorazione(lavoroCorrente));
    if (ricalcolaDaMiscela) {
      const superficieQuota = await superficiePerMiscela(lavoroCorrente);
      const { righeTrattamentoDaMiscela } = await import('../../shared/js/registro-trattamenti.js');
      const daMiscelaQuota = righeTrattamentoDaMiscela(lavoroCorrente.miscelaPrevista, superficieQuota);
      const daMiscelaValidi = prodottiValidiPerScarico(daMiscelaQuota.prodotti);
      if (daMiscelaValidi.length) prodotti = daMiscelaValidi;
    }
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
      prodotti,
      registraScaricoMagazzino: true,
      previousMovimentoIds: giaScaricato,
      categoria: await categoriaScaricoDaLavoro(lavoroCorrente, found)
    });

    const movimentoIds = (esito && esito.movimentoIds) || [];
    if ((esito && esito.saltato) || (!movimentoIds.length && !(esito && Array.isArray(esito.scartate) && esito.scartate.length))) {
      return logEsitoScarico(lavoroId, await fallbackScaricoDirettoDaMiscela(lavoroCorrente, lavoroId, found));
    }

    return logEsitoScarico(lavoroId, await riconciliaScaricoDopoScrittura({
      lavoro: lavoroCorrente,
      lavoroId,
      found,
      prodotti,
      syncParams: {
        modulo: found.modulo,
        colturaId: found.colturaId,
        trattamentoId: found.trattamentoId,
        dataTrattamento: dataScaricoValida(found.trattamento.data) || dataScaricoDaLavoro(lavoroCorrente),
        lavoroId,
        attivitaId: found.trattamento.attivitaId || null,
        prodotti,
        registraScaricoMagazzino: true,
        previousMovimentoIds: giaScaricato,
        categoria: await categoriaScaricoDaLavoro(lavoroCorrente, found)
      },
      movimentoIds,
      prodottiSottoSoglia: (esito && esito.prodottiSottoSoglia) || [],
      aggiornaScheda: true
    }));
  } catch (err) {
    console.warn('[scarico-chiusura-lavoro] scarico:', err && err.message);
    try {
      if (lavoroId) {
        const idsSalvati = [
          ...idsMovimentiLavoro(lavoroCorrente),
          ...idsMovimenti(found && found.trattamento)
        ];
        const statoPresenti = await scaricoLavoroGiaCompleto(idsSalvati, lavoroId, lavoroCorrente, found);
        if (statoPresenti.completo) {
          return logEsitoScarico(lavoroId, {
            eseguito: true,
            skipped: true,
            motivo: 'gia-scaricato',
            movimentoIds: statoPresenti.ids
          });
        }
        if (lavoroCorrente && (await lavoroRichiedeScaricoMagazzino(lavoroCorrente, found))) {
          try {
            if (found && found.modulo && found.trattamentoId) {
              return logEsitoScarico(lavoroId, await riconciliaScaricoDopoScrittura({
                lavoro: lavoroCorrente,
                lavoroId,
                found,
                prodotti: prodottiAttesiDaScarico(lavoroCorrente, found),
                syncParams: {
                  modulo: found.modulo,
                  colturaId: found.colturaId,
                  trattamentoId: found.trattamentoId,
                  dataTrattamento: dataScaricoValida(found.trattamento && found.trattamento.data) || dataScaricoDaLavoro(lavoroCorrente),
                  lavoroId,
                  attivitaId: (found.trattamento && found.trattamento.attivitaId) || null,
                  prodotti: prodottiAttesiDaScarico(lavoroCorrente, found),
                  registraScaricoMagazzino: true,
                  previousMovimentoIds: statoPresenti.ids,
                  categoria: await categoriaScaricoDaLavoro(lavoroCorrente, found)
                },
                movimentoIds: (err && err.movimentoIds) || statoPresenti.ids,
                prodottiSottoSoglia: [],
                aggiornaScheda: true
              }));
            }
            return logEsitoScarico(lavoroId, await scaricaDirettoDaLavoro(lavoroCorrente, lavoroId));
          } catch (retryErr) {
            console.warn('[scarico-chiusura-lavoro] retry miscela:', retryErr && retryErr.message);
            const motivoRetry = retryErr && retryErr.code === 'SCARICO_PARZIALE' ? 'scarico-parziale' : 'errore-scrittura';
            return logEsitoScarico(lavoroId, esitoSkip(motivoRetry, {
              movimentoIds: (retryErr && retryErr.movimentoIds) || statoPresenti.ids
            }));
          }
        }
        if (statoPresenti.ids.length) {
          return logEsitoScarico(lavoroId, esitoSkip('scarico-parziale', { movimentoIds: statoPresenti.ids }));
        }
      }
    } catch (fallbackErr) {
      console.warn('[scarico-chiusura-lavoro] fallback miscela:', fallbackErr && fallbackErr.message);
    }
    const motivoCatch = err && err.code === 'SCARICO_PARZIALE' ? 'scarico-parziale' : 'errore-scrittura';
    return logEsitoScarico(lavoroId, esitoSkip(motivoCatch, {
      movimentoIds: (err && err.movimentoIds) || []
    }));
  }
}

function lavoroSembraRipresa(lavoro) {
  if (!lavoro || typeof lavoro !== 'object') return false;
  if (lavoro.ripresaDaLavoroId) return true;
  if (lavoro.lavoroRadiceId) return true;
  if (Number(lavoro.superficieRipresaHa) > 0) return true;
  return /\(ripresa\)\s*$/i.test(String(lavoro.nome || ''));
}

async function risolviPadrePerChiusuraRipresa(lavoro, tenantId) {
  const diretto = lavoro && lavoro.ripresaDaLavoroId
    ? String(lavoro.ripresaDaLavoroId).trim()
    : '';
  if (diretto) return { origineId: diretto, risolto: true };
  if (!lavoroSembraRipresa(lavoro) || !tenantId) {
    return { origineId: '', risolto: false };
  }
  try {
    const { resolveOrigineSospesoForRipresa } = await import('./lavori-service.js');
    const docs = await getCollectionData('lavori', { tenantId });
    const byId = new Map((Array.isArray(docs) ? docs : []).map((row) => [String(row.id), row]));
    const resolved = resolveOrigineSospesoForRipresa(lavoro, byId);
    if (resolved && resolved.id) return { origineId: String(resolved.id), risolto: true };
  } catch (err) {
    console.warn('[scarico-chiusura-lavoro] ricerca padre ripresa:', err && err.message);
  }
  return { origineId: '', risolto: false };
}

/**
 * Dopo che un lavoro è stato salvato come completato: rilegge il documento,
 * scarica il magazzino dalla quota stabile e, se è una ripresa, chiude il padre.
 * Non riscrive ettari né azzera la rimanenza della ripresa.
 *
 * @param {string} lavoroId
 * @param {{ origine?: string, tenantId?: string, db?: object, isParziale?: boolean, lavoroSnapshot?: object }} [options]
 */
export async function chiudiLavoroEScaricaMagazzino(lavoroId, options = {}) {
  const id = String(lavoroId || '').trim();
  const origine = String((options && options.origine) || '').trim();
  if (!id) {
    return {
      esitoScarico: esitoSkip('lavoro-mancante'),
      chiusuraOrigine: null,
      lavoro: null
    };
  }

  const tenantId = (options && options.tenantId) || getCurrentTenantId();
  entraLockChiusura(tenantId);
  svuotaCacheSchedaChiusura();
  let lavoro = options && options.lavoroSnapshot && typeof options.lavoroSnapshot === 'object'
    ? { ...options.lavoroSnapshot, id }
    : { id };
  let esitoScarico = esitoSkip('errore-scrittura');
  let chiusuraOrigine = null;
  try {
    if (tenantId) {
      try {
        const fresco = await getDocumentData('lavori', id, tenantId);
        if (fresco) lavoro = { ...lavoro, ...fresco, id };
      } catch (err) {
        console.warn('[scarico-chiusura-lavoro] rilettura prima dello scarico:', err && err.message);
      }
    }

    await marcaChiusuraMagazzinoInCorso(id);
    lavoro = { ...lavoro, chiusuraMagazzino: 'in_corso' };

    if (typeof globalThis.__gfvHoldChiusuraPerTest === 'function') {
      await globalThis.__gfvHoldChiusuraPerTest();
    }

    esitoScarico = await scaricaMagazzinoSeTrattamentoChiuso(lavoro, { lavoroId: id });

    const isParziale = chiusuraRipresaParziale(options, lavoro);
    const padre = !isParziale ? await risolviPadrePerChiusuraRipresa(lavoro, tenantId) : { origineId: '', risolto: false };
    if (!isParziale && (lavoro.ripresaDaLavoroId || lavoroSembraRipresa(lavoro))) {
      if (!padre.origineId) {
        chiusuraOrigine = {
          updated: false,
          reason: 'origine_not_found',
          scaricoMagazzino: esitoSkip('lavoro-mancante')
        };
      } else {
        try {
          await marcaChiusuraMagazzinoInCorso(padre.origineId);
          const { completaLavoroSospesoOrigineDaRipresa } = await import('./lavori-service.js');
          chiusuraOrigine = await completaLavoroSospesoOrigineDaRipresa(
            { ...lavoro, id, ripresaDaLavoroId: padre.origineId, stato: lavoro.stato || 'completato' },
            {
              tenantId,
              db: options.db || null,
              origineId: padre.origineId,
              ripresaStato: 'completato',
              isParziale: false
            }
          );
          // Il padre viene scaricato una sola volta dentro completaLavoroSospesoOrigineDaRipresa.
          if (chiusuraOrigine && chiusuraOrigine.updated && chiusuraOrigine.origineId) {
            // scarico già presente in chiusuraOrigine.scaricoMagazzino
          } else if (chiusuraOrigine && chiusuraOrigine.reason === 'origine_non_eligible'
            && (chiusuraOrigine.origineStato === 'completato' || chiusuraOrigine.origineStato === 'completato_da_approvare')) {
            const scaricoPadre = await scaricaMagazzinoSeTrattamentoChiuso(
              { id: padre.origineId, stato: 'completato' },
              { lavoroId: padre.origineId }
            );
            chiusuraOrigine = { ...chiusuraOrigine, scaricoMagazzino: scaricoPadre };
          }
        } catch (errOrigine) {
          console.warn('[scarico-chiusura-lavoro] chiusura padre da ripresa:', errOrigine && errOrigine.message);
          chiusuraOrigine = {
            updated: false,
            reason: 'errore-chiusura-origine',
            scaricoMagazzino: esitoSkip('errore-scrittura')
          };
        }
      }
    }

    const ripresaOk = scaricoChiusuraRiuscito(esitoScarico);
    const padreCoinvolto = !!(chiusuraOrigine && (chiusuraOrigine.updated || chiusuraOrigine.origineId || chiusuraOrigine.reason));
    const padreOk = !padreCoinvolto
      || (chiusuraOrigine.reason === 'origine_non_eligible' && !chiusuraOrigine.scaricoMagazzino)
      || (chiusuraOrigine.updated && scaricoChiusuraRiuscito(chiusuraOrigine.scaricoMagazzino))
      || (chiusuraOrigine.reason === 'origine_non_eligible'
        && scaricoChiusuraRiuscito(chiusuraOrigine.scaricoMagazzino));
    if (ripresaOk && padreOk) {
      await pulisciChiusuraMagazzino(id);
      if (padre.origineId) await pulisciChiusuraMagazzino(padre.origineId);
      lavoro = { ...lavoro, chiusuraMagazzino: null };
    }

    if (origine) {
      console.info('[scarico-chiusura-lavoro] chiusura+scarico', { lavoroId: id, origine });
    }

    return { esitoScarico, chiusuraOrigine, lavoro };
  } finally {
    svuotaCacheSchedaChiusura();
    esciLockChiusura(tenantId);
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
    found = await trovaTrattamentoCollegato(id, lavoro);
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
      const stato = await scaricoLavoroGiaCompleto(gia, attivitaId, corrente, null);
      if (stato.completo) {
        return { eseguito: false, skipped: true, motivo: 'gia-scaricato', movimentoIds: stato.ids };
      }
    }

    const risolto = await risolviProdottiPerNomeSeMancaId(corrente, null);
    corrente = risolto.lavoro || corrente;

    const { righeTrattamentoDaMiscela } = await import('../../shared/js/registro-trattamenti.js');
    const superficie = await superficiePerMiscela(corrente);
    const daMiscela = righeTrattamentoDaMiscela(corrente.miscelaPrevista, superficie);
    const prodotti = prodottiValidiPerScarico(daMiscela.prodotti);
    if (!prodotti.length) return esitoSkip(motivoProdottiAssentiPerScarico(daMiscela.prodotti));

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
    if (!movimentoIds.length && !(esito && Array.isArray(esito.scartate) && esito.scartate.length)) {
      return esitoSkip('scarico-saltato');
    }

    return riconciliaScaricoDopoScrittura({
      lavoro: corrente,
      lavoroId: null,
      found: null,
      prodotti,
      attivitaId,
      syncParams: {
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
      },
      movimentoIds,
      prodottiSottoSoglia: (esito && esito.prodottiSottoSoglia) || [],
      aggiornaScheda: false
    });
  } catch (err) {
    console.warn('[scarico-chiusura-lavoro] scarico attività:', err && err.message);
    const motivo = err && err.code === 'SCARICO_PARZIALE' ? 'scarico-parziale' : 'errore-scrittura';
    return esitoSkip(motivo, { movimentoIds: (err && err.movimentoIds) || [] });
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

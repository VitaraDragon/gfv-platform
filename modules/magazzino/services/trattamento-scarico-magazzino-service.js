/**
 * Sincronizza scarichi magazzino da trattamenti Vigneto/Frutteto (stesso pattern per altre colture in futuro).
 * Un solo registro movimenti. Ogni scarico ha un ID deterministico
 * (`trattamento_<modulo>_<colturaId>_<trattamentoId>_<prodottoId>`): salvare due volte lo stesso
 * trattamento riscrive lo stesso documento, non ne crea un altro.
 * `magazzinoMovimentoIds` sul trattamento serve a ritrovare i movimenti da rimuovere
 * (riga tolta, checkbox deselezionato, ID legacy casuali).
 *
 * @module modules/magazzino/services/trattamento-scarico-magazzino-service
 */

import { getCollectionData, getDocumentData, updateDocument } from '../../../core/services/firebase-service.js';
import { getCurrentTenantId, getCurrentUser } from '../../../core/services/tenant-service.js';
import { hasModuleAccessFromTenant } from '../../../core/utils/module-access-resolver.js';
import { isModuloTrattamentiAttivoAsync } from '../../../shared/js/modulo-trattamenti-gate.js';
import { getProdotto } from './prodotti-service.js';
import { setMovimentoConId, deleteMovimento } from './movimenti-service.js';
import { isMovimentoCarburante } from '../../../shared/js/riga-registro-da-lavoro.js';
import { arrotondaQuantita } from '../../../shared/js/formato-quantita.js';

/** Stesso valore di `MOVIMENTO_NON_TROVATO` in movimenti-service (non importato: resta mockabile nei test). */
const CODICE_MOVIMENTO_NON_TROVATO = 'MOVIMENTO_NON_TROVATO';

/**
 * Dove sta il documento trattamento per ogni modulo (serve per aggiornarlo dopo uno storno da Movimenti).
 * @type {Record<string, (colturaId: string) => string>}
 */
const PATH_TRATTAMENTI_PER_MODULO = {
  vigneto: (colturaId) => `vigneti/${colturaId}/trattamenti`,
  frutteto: (colturaId) => `frutteti/${colturaId}/trattamenti`,
  seminativo: () => 'trattamentiSeminativo',
  orticole: () => 'trattamentiOrticole',
  lavoro: () => 'lavori',
  attivita: () => 'attivita'
};

/**
 * Prezzo unitario per valorizzazione movimento: anagrafica prodotto, altrimenti costo riga trattamento / quantità.
 * @param {Map<string, number|undefined>} prezzoDaAnagrafica - id → prezzo (solo se presente in anagrafica)
 * @param {string} prodottoId
 * @param {{ costo?: number|null, quantita?: number|null }} row
 * @returns {number|null}
 */
function prezzoUnitarioPerScarico(prezzoDaAnagrafica, prodottoId, row) {
  if (prezzoDaAnagrafica.has(prodottoId)) {
    const p = prezzoDaAnagrafica.get(prodottoId);
    if (p !== undefined && Number.isFinite(p) && p >= 0) return p;
  }
  const costo = row.costo != null ? parseFloat(row.costo) : NaN;
  const q = row.quantita != null ? parseFloat(row.quantita) : NaN;
  if (Number.isFinite(costo) && Number.isFinite(q) && q > 0) {
    const u = costo / q;
    if (Number.isFinite(u) && u >= 0) return u;
  }
  return null;
}

/**
 * @returns {Promise<boolean>}
 */
export async function tenantHasMagazzinoModule() {
  try {
    const tenantId = getCurrentTenantId();
    if (!tenantId) return false;
    const data = await getDocumentData('tenants', tenantId, null);
    return hasModuleAccessFromTenant(data, 'magazzino');
  } catch (e) {
    console.warn('[trattamento-scarico-magazzino] tenant modules:', e);
    return false;
  }
}

/**
 * ID deterministico del movimento di scarico per un prodotto di un trattamento.
 * @param {{ modulo: string, colturaId: string, trattamentoId: string, prodottoId: string }} p
 * @returns {string}
 */
export function movimentoIdScaricoTrattamento({ modulo, colturaId, trattamentoId, prodottoId }) {
  const part = (v) => String(v == null ? '' : v).trim().replace(/\//g, '_');
  return `trattamento_${part(modulo)}_${part(colturaId)}_${part(trattamentoId)}_${part(prodottoId)}`;
}

function nomeRigaScarico(row) {
  if (!row || typeof row !== 'object') return '';
  const grezzo = row.nome != null ? row.nome : row.prodotto;
  return String(grezzo == null ? '' : grezzo).trim();
}

/**
 * Righe prodotto con lo stesso prodottoId sommate; restituisce anche le righe scartate.
 * @param {Array<{prodottoId?: string|null, quantita?: number|null, costo?: number|null, nome?: string, prodotto?: string}>} rows
 * @returns {{ perId: Map<string, { prodottoId: string, quantita: number, costo: number|null }>, scartate: Array<{ prodottoId: string, nome: string, motivo: string, quantita: * }> }}
 */
export function aggregaRigheProdottoConScarti(rows) {
  /** @type {Map<string, { prodottoId: string, quantita: number, costo: number|null }>} */
  const perId = new Map();
  /** @type {Array<{ prodottoId: string, nome: string, motivo: string, quantita: * }>} */
  const scartate = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const pid = row && row.prodottoId ? String(row.prodottoId).trim() : '';
    const q = arrotondaQuantita(row && row.quantita != null ? row.quantita : null, 3);
    const nome = nomeRigaScarico(row);
    if (!pid) {
      if (nome || (row && row.quantita != null && row.quantita !== '')) {
        scartate.push({ prodottoId: '', nome, motivo: 'senza-prodotto', quantita: row && row.quantita });
      }
      continue;
    }
    if (!(q > 0)) {
      scartate.push({ prodottoId: pid, nome, motivo: 'quantita-non-valida', quantita: row && row.quantita });
      continue;
    }
    const costo = row.costo != null ? arrotondaQuantita(row.costo, 3) : null;
    const costoNum = costo != null ? costo : (row.costo != null ? parseFloat(String(row.costo).replace(',', '.')) : NaN);
    const prev = perId.get(pid);
    if (!prev) {
      perId.set(pid, { prodottoId: pid, quantita: q, costo: Number.isFinite(costoNum) ? costoNum : null });
    } else {
      prev.quantita = arrotondaQuantita(prev.quantita + q, 3) || 0;
      if (Number.isFinite(costoNum)) prev.costo = (prev.costo == null ? 0 : prev.costo) + costoNum;
    }
  }
  return { perId, scartate };
}

/**
 * @param {unknown} e
 * @returns {boolean}
 */
function isMovimentoNonTrovato(e) {
  if (!e) return false;
  if (e.code === CODICE_MOVIMENTO_NON_TROVATO) return true;
  return /movimento non trovato/i.test(String(e.message || ''));
}

/**
 * Elimina movimenti collegati (ripristina giacenze).
 * «Movimento non trovato» = già rimosso (ok). Qualsiasi altro errore interrompe e viene propagato:
 * chi chiama non deve scrivere altro finché lo scarico precedente non è davvero stornato.
 * @param {string[]|null|undefined} movimentoIds
 * @returns {Promise<void>}
 */
export async function rimuoviMovimentiTrattamento(movimentoIds) {
  const ids = [...new Set(Array.isArray(movimentoIds) ? movimentoIds.filter(Boolean) : [])];
  const tenantId = getCurrentTenantId();
  for (const id of ids) {
    try {
      if (tenantId) {
        try {
          const doc = await getDocumentData('movimentiMagazzino', id, tenantId);
          if (doc && isMovimentoCarburante(doc)) continue;
        } catch (_) { /* se non si legge, deleteMovimento gestisce il mancante */ }
      }
      await deleteMovimento(id);
    } catch (e) {
      if (isMovimentoNonTrovato(e)) continue;
      console.error('[trattamento-scarico-magazzino] deleteMovimento', id, e);
      const err = new Error(
        `Impossibile stornare il movimento di magazzino ${id}: ${(e && e.message) || e}`
      );
      err.cause = e;
      throw err;
    }
  }
}

/**
 * Allinea gli scarichi di magazzino al trattamento.
 * 1. Elimina i movimenti precedenti non più voluti (riga rimossa, checkbox tolto, ID legacy); un errore
 *    diverso da «non trovato» ferma tutto prima di qualsiasi scrittura.
 * 2. Se richiesto, scrive (setDoc) un'uscita per ogni prodotto con ID deterministico; righe con lo stesso
 *    prodotto sono sommate; la giacenza varia solo della differenza rispetto al movimento già esistente.
 *
 * @param {Object} params
 * @param {'vigneto'|'frutteto'|'seminativo'|'orticole'} params.modulo
 * @param {string} params.colturaId - vignetoId, fruttetoId o campagnaId
 * @param {string} params.trattamentoId
 * @param {Date|import('firebase/firestore').Timestamp} params.dataTrattamento
 * @param {string|null} [params.lavoroId]
 * @param {string|null} [params.attivitaId]
 * @param {Array<{prodottoId?: string|null, quantita?: number|null, costo?: number|null}>} [params.prodotti]
 * @param {boolean} params.registraScaricoMagazzino
 * @param {string[]|null|undefined} params.previousMovimentoIds - ID registrati sul trattamento
 * @returns {Promise<{ movimentoIds: string[] }>}
 */
async function usciteMagazzinoGiaPresentiPerLavoro(lavoroId) {
  const tenantId = getCurrentTenantId();
  const id = String(lavoroId || '').trim();
  if (!tenantId || !id) return [];
  try {
    const docs = await getCollectionData('movimentiMagazzino', {
      tenantId,
      where: [['lavoroId', '==', id]]
    });
    return (Array.isArray(docs) ? docs : []).filter((doc) => {
      if (!doc || !doc.id) return false;
      if (isMovimentoCarburante(doc)) return false;
      const tipo = String(doc.tipo || '').toLowerCase();
      return tipo === 'uscita' || tipo === 'scarico';
    });
  } catch (err) {
    console.warn('[trattamento-scarico-magazzino] ricerca uscite lavoro:', err && err.message);
    return [];
  }
}

export async function syncScarichiMagazzinoTrattamento(params) {
  const {
    modulo,
    colturaId,
    trattamentoId,
    dataTrattamento,
    lavoroId,
    attivitaId,
    prodotti,
    registraScaricoMagazzino,
    previousMovimentoIds
  } = params;

  const prevGrezzi = Array.isArray(previousMovimentoIds) ? previousMovimentoIds.filter(Boolean) : [];
  const prev = [];
  const tenantPrev = getCurrentTenantId();
  for (const id of prevGrezzi) {
    if (!tenantPrev) {
      prev.push(id);
      continue;
    }
    try {
      const doc = await getDocumentData('movimentiMagazzino', id, tenantPrev);
      if (doc && isMovimentoCarburante(doc)) continue;
    } catch (_) { /* ID già assente: resta nella lista da allineare */ }
    prev.push(id);
  }
  const idsScaricoLavoro = prev.filter((id) => String(id).startsWith('trattamento_lavoro_'));
  // Solo Modifica della scheda coltura: la chiusura lavoro (modulo 'lavoro') deve poter
  // completare uno scarico parziale senza cancellare gli ID già scritti.
  if (modulo !== 'lavoro' && lavoroId && idsScaricoLavoro.length) {
    return { movimentoIds: prev, giaScaricato: true };
  }

  if (lavoroId && registraScaricoMagazzino && prev.length === 0) {
    const giaUscite = await usciteMagazzinoGiaPresentiPerLavoro(lavoroId);
    if (giaUscite.length) {
      return {
        movimentoIds: giaUscite.map((doc) => doc.id).filter(Boolean),
        giaScaricato: true
      };
    }
  }

  if (params.categoria === 'trattamenti') {
    const attivo = await isModuloTrattamentiAttivoAsync(params);
    if (!attivo) return { movimentoIds: prev, saltato: true };
  }

  const hasMod = await tenantHasMagazzinoModule();
  const aggregato = hasMod && registraScaricoMagazzino
    ? aggregaRigheProdottoConScarti(prodotti)
    : { perId: new Map(), scartate: [] };
  const righe = aggregato.perId;

  /** @type {Array<{ id: string, riga: { prodottoId: string, quantita: number, costo: number|null } }>} */
  const target = [...righe.values()].map((riga) => ({
    id: movimentoIdScaricoTrattamento({ modulo, colturaId, trattamentoId, prodottoId: riga.prodottoId }),
    riga
  }));
  const targetIds = new Set(target.map((t) => t.id));

  // Solo ciò che non è più voluto: gli ID deterministici ancora validi vengono riscritti sotto, con delta.
  await rimuoviMovimentiTrattamento(prev.filter((id) => !targetIds.has(id)));

  if (!target.length) {
    return { movimentoIds: [], scartate: aggregato.scartate };
  }

  const dataMov = (() => {
    if (dataTrattamento instanceof Date && !Number.isNaN(dataTrattamento.getTime())) return dataTrattamento;
    if (dataTrattamento && typeof dataTrattamento.toDate === 'function') {
      try {
        const d = dataTrattamento.toDate();
        if (d instanceof Date && !Number.isNaN(d.getTime())) return d;
      } catch (_) { /* data non leggibile */ }
    }
    if (dataTrattamento != null && dataTrattamento !== '') {
      const d = new Date(dataTrattamento);
      if (!Number.isNaN(d.getTime())) return d;
    }
    return new Date();
  })();

  const user = getCurrentUser();
  const userId = user?.uid || null;

  /** @type {Map<string, number>} */
  const prezzoDaAnagrafica = new Map();
  await Promise.all(
    target.map(async ({ riga }) => {
      const id = riga.prodottoId;
      try {
        const prod = await getProdotto(id);
        if (!prod || prod.prezzoUnitario === undefined || prod.prezzoUnitario === null || prod.prezzoUnitario === '') {
          return;
        }
        const p = parseFloat(prod.prezzoUnitario);
        if (Number.isFinite(p) && p >= 0) prezzoDaAnagrafica.set(id, p);
      } catch (e) {
        console.warn('[trattamento-scarico-magazzino] getProdotto', id, e);
      }
    })
  );

  const note = `Scarico da trattamento ${modulo}`;
  const movimentoIds = [];
  const errori = [];
  const tenantId = getCurrentTenantId();

  const movimentoGiaConforme = (esistente, riga) => {
    if (!esistente) return false;
    if (String(esistente.tipo || '').toLowerCase() !== 'uscita') return false;
    if (esistente.giacenzaApplicata !== true) return false;
    if (String(esistente.prodottoId || '') !== String(riga.prodottoId || '')) return false;
    const qEsistente = arrotondaQuantita(esistente.quantita, 3);
    const qAttesa = arrotondaQuantita(riga.quantita, 3);
    if (!(qEsistente > 0) || qEsistente !== qAttesa) return false;
    if (lavoroId && String(esistente.lavoroId || '') !== String(lavoroId)) return false;
    if (attivitaId && !lavoroId && String(esistente.attivitaId || '') !== String(attivitaId)) return false;
    return true;
  };

  const esitiParalleli = await Promise.all(target.map(async ({ id, riga }) => {
    try {
      if (tenantId) {
        try {
          const esistente = await getDocumentData('movimentiMagazzino', id, tenantId);
          if (movimentoGiaConforme(esistente, riga)) {
            return { ok: true, id };
          }
        } catch (letturaErr) {
          console.warn('[trattamento-scarico-magazzino] lettura movimento esistente', id, letturaErr);
        }
      }
      await setMovimentoConId(id, {
        prodottoId: riga.prodottoId,
        data: dataMov,
        tipo: 'uscita',
        quantita: riga.quantita,
        prezzoUnitario: prezzoUnitarioPerScarico(prezzoDaAnagrafica, riga.prodottoId, riga),
        lavoroId: lavoroId || null,
        attivitaId: attivitaId || null,
        note,
        userId,
        origineTrattamentoModulo: modulo,
        origineTrattamentoColturaId: colturaId,
        origineTrattamentoId: trattamentoId
      });
      return { ok: true, id };
    } catch (e) {
      console.error('[trattamento-scarico-magazzino] scarico prodotto', riga.prodottoId, e);
      return {
        ok: false,
        id,
        prodottoId: riga.prodottoId,
        messaggio: (e && e.message) || String(e)
      };
    }
  }));

  esitiParalleli.forEach((esito) => {
    if (esito && esito.ok) movimentoIds.push(esito.id);
    else if (esito) {
      errori.push({
        prodottoId: esito.prodottoId,
        movimentoId: esito.id,
        messaggio: esito.messaggio
      });
    }
  });

  if (errori.length) {
    const err = new Error(
      errori.length === target.length
        ? 'Scarico magazzino non riuscito per i prodotti previsti'
        : 'Scarico magazzino incompleto: alcuni prodotti non sono stati scaricati'
    );
    err.code = 'SCARICO_PARZIALE';
    err.movimentoIds = movimentoIds;
    err.errori = errori;
    throw err;
  }

  const prodottiSottoSoglia = await elencaProdottiSottoSogliaDopoScarico(
    [...righe.values()].map((riga) => riga.prodottoId)
  );
  return { movimentoIds, prodottiSottoSoglia, scartate: aggregato.scartate };
}

/**
 * Dopo uno scarico automatico: prodotti con giacenza sotto zero o sotto scorta.
 * Lo scarico oltre giacenza resta permesso; serve solo l'avviso.
 * @param {string[]} prodottoIds
 * @returns {Promise<Array<{ id: string, nome: string, giacenza: number, unita: string, sottoZero: boolean, sottoScorta: boolean }>>}
 */
export async function elencaProdottiSottoSogliaDopoScarico(prodottoIds) {
  const ids = [...new Set((Array.isArray(prodottoIds) ? prodottoIds : []).map((id) => String(id || '').trim()).filter(Boolean))];
  const out = [];
  for (const id of ids) {
    try {
      const prod = await getProdotto(id);
      if (!prod) continue;
      const giacenza = prod.giacenza != null ? arrotondaQuantita(parseFloat(prod.giacenza), 3) : NaN;
      if (!Number.isFinite(giacenza)) continue;
      const scorta = prod.scortaMinima != null ? parseFloat(prod.scortaMinima) : 0;
      const sottoZero = giacenza < 0;
      const sottoScorta = Number.isFinite(scorta) && scorta > 0 && giacenza < scorta;
      if (!sottoZero && !sottoScorta) continue;
      out.push({
        id,
        nome: String(prod.nome || id),
        giacenza,
        unita: String(prod.unitaMisura || ''),
        sottoZero,
        sottoScorta
      });
    } catch (e) {
      console.warn('[trattamento-scarico-magazzino] giacenza dopo scarico', id, e);
    }
  }
  return out;
}

/**
 * Dopo l'eliminazione di un movimento di scarico da Magazzino → Movimenti: toglie l'ID dal trattamento
 * e imposta `magazzinoScaricoStornatoIl`, così il checkbox del trattamento non resta spuntato.
 * Se il trattamento non esiste più non c'è nulla da aggiornare. Errori di scrittura propagati.
 *
 * @param {{ id: string, origineTrattamentoModulo?: string|null, origineTrattamentoColturaId?: string|null, origineTrattamentoId?: string|null }} movimento
 * @returns {Promise<{ aggiornato: boolean }>}
 */
export async function aggiornaTrattamentoDopoStornoMovimento(movimento) {
  const modulo = movimento && movimento.origineTrattamentoModulo;
  const trattamentoId = movimento && movimento.origineTrattamentoId;
  const pathFor = modulo ? PATH_TRATTAMENTI_PER_MODULO[modulo] : null;
  if (!movimento || !trattamentoId || !pathFor) return { aggiornato: false };

  const tenantId = getCurrentTenantId();
  if (!tenantId) throw new Error('Nessun tenant corrente disponibile');

  const colturaId = movimento.origineTrattamentoColturaId;
  if (modulo !== 'seminativo' && modulo !== 'orticole' && modulo !== 'lavoro' && modulo !== 'attivita' && !colturaId) {
    return { aggiornato: false };
  }

  const path = pathFor(colturaId);
  const trattamento = await getDocumentData(path, trattamentoId, tenantId);
  if (!trattamento) return { aggiornato: false };

  const ids = Array.isArray(trattamento.magazzinoMovimentoIds) ? trattamento.magazzinoMovimentoIds : [];
  await updateDocument(
    path,
    trattamentoId,
    {
      magazzinoMovimentoIds: ids.filter((id) => id && String(id) !== String(movimento.id)),
      magazzinoScaricoStornatoIl: new Date()
    },
    tenantId
  );
  return { aggiornato: true };
}

/**
 * Elimina un movimento con il servizio condiviso e, se è lo scarico di un trattamento,
 * aggiorna anche il trattamento. «Non trovato» = già eliminato.
 * @param {{ id: string, origineTrattamentoModulo?: string|null, origineTrattamentoColturaId?: string|null, origineTrattamentoId?: string|null }} movimento
 * @returns {Promise<void>}
 */
export async function eliminaMovimentoConStornoTrattamento(movimento) {
  if (!movimento || !movimento.id) throw new Error('ID movimento obbligatorio');
  try {
    await deleteMovimento(movimento.id);
  } catch (e) {
    if (!isMovimentoNonTrovato(e)) throw e;
  }
  if (movimento.origineTrattamentoId) {
    await aggiornaTrattamentoDopoStornoMovimento(movimento);
  }
}

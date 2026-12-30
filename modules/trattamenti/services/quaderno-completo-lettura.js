/**
 * Lettura in sola lettura dei dati del quaderno di campagna completo.
 * Riusa le lettrici del registro unico; ogni fonte è isolata (se manca, le altre restano).
 * Il periodo si applica nel servizio puro, con gli stessi limiti del registro.
 * @module modules/trattamenti/services/quaderno-completo-lettura
 */

import { OPERATORE_NON_DISPONIBILE } from '../../../shared/js/registro-operatore.js';
import {
  indiceMovimentiUscitaPerLavoro,
  prodottiRigaRegistro,
  superficieRigaRegistro
} from '../../../shared/js/riga-registro-da-lavoro.js';
import { categoriaDaMappa, dataIsoRegistro, eRecordFertilizzante } from './registro-unico.js';
import { creaLettriciPredefinite } from './registro-unico-lettura.js';
import { isLavoroEseguitoPerRegistro } from '../../../shared/js/riga-registro-da-lavoro.js';
import { eLavoroContoTerzi } from '../../../shared/js/lavoro-conto-terzi.js';
import {
  aggregaOreValidatePerLavoroId,
  unisciOreSenzaDuplicati
} from '../../../shared/js/ore-quaderno.js';
import { pulisciNoteDaIdTecnici } from '../../../shared/js/note-agricole.js';
import { colturaSchedaDaTerreno } from '../../../core/config/registro-trattamenti-specie.js';

async function prova(nome, fn, vuoto) {
  try {
    const value = await fn();
    return value == null ? vuoto : value;
  } catch (err) {
    console.warn('[quaderno] fonte non disponibile:', nome);
    return vuoto;
  }
}

function testo(value) {
  return String(value == null ? '' : value).trim();
}

function numero(value) {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function indexById(lista) {
  const map = new Map();
  (lista || []).forEach((item) => {
    if (item && item.id != null && item.id !== '') map.set(String(item.id), item);
  });
  return map;
}

function superficieDi(record, entity) {
  const daHelper = superficieRigaRegistro(record, entity, null);
  if (daHelper != null) return daHelper;
  const chiavi = ['superficieTotaleLavorata', 'superficieLavorata', 'superficieHa', 'superficieRipresaHa'];
  for (let i = 0; i < chiavi.length; i += 1) {
    const n = numero(entity && entity[chiavi[i]]);
    if (n != null) return n;
  }
  return null;
}

/**
 * Prodotti della concimazione: scheda, miscela del lavoro, poi uscite di magazzino.
 * @param {object|null} record
 * @param {object|null} entity
 * @param {number|null} superficieHa
 * @param {Map<string, object[]>} [movimentiByLavoroId]
 * @returns {object[]}
 */
export function prodottiConcimazioneDaEntita(record, entity, superficieHa, movimentiByLavoroId) {
  return prodottiRigaRegistro(record, entity, superficieHa, movimentiByLavoroId);
}

function noteConcimazioneQuaderno(note) {
  const n = pulisciNoteDaIdTecnici(testo(note));
  if (/^Trattamento creato da lavoro/i.test(n)) {
    return n.replace(/^Trattamento creato da lavoro/i, 'Concimazione registrata dal lavoro');
  }
  return n;
}

function colturaSenzaRecord(entity, campagneById, terreniById) {
  const campagna = entity && entity.campagnaId ? campagneById.get(String(entity.campagnaId)) : null;
  const terreno = entity && entity.terrenoId ? terreniById.get(String(entity.terrenoId)) : null;
  const colturaDaCampagna = testo(campagna && (campagna.colturaNome || campagna.coltura || campagna.nome));
  return testo(entity && entity.coltura)
    || colturaDaCampagna
    || testo(terreno && terreno.coltura)
    || (terreno ? (colturaSchedaDaTerreno(terreno) || '') : '');
}

function indiceMovimentiPerLavoro(movimenti, prodotti) {
  return indiceMovimentiUscitaPerLavoro(movimenti, prodotti);
}

function lavoroAnnullato(lavoro) {
  return String((lavoro && lavoro.stato) || '').trim().toLowerCase() === 'annullato';
}

function esclusoQuadernoAziendale(entity, lavoro, terreni) {
  if (lavoro && lavoroAnnullato(lavoro)) return true;
  if (eLavoroContoTerzi(lavoro || entity, terreni)) return true;
  const terreno = entity && entity.terrenoId
    ? (Array.isArray(terreni) ? terreni.find((t) => t && String(t.id) === String(entity.terrenoId)) : null)
    : null;
  if (terreno && terreno.clienteId && String(terreno.clienteId).trim()) return true;
  if (entity && entity.clienteId && String(entity.clienteId).trim()) return true;
  return false;
}

function colturaDi(fonte, impianto, record, campagneById, terreniById, terrenoId) {
  const specie = testo(record && record.specieUsata);
  if (specie) return specie;
  if (fonte === 'vigneto') return testo(impianto && (impianto.varieta || impianto.nome)) || 'Vigneto';
  if (fonte === 'frutteto') {
    const unito = [testo(impianto && impianto.specie), testo(impianto && impianto.varieta)].filter(Boolean).join(' ');
    return unito || testo(impianto && impianto.nome) || 'Frutteto';
  }
  const campagna = record && record.campagnaId ? campagneById.get(String(record.campagnaId)) : null;
  const nome = testo(campagna && (campagna.colturaNome || campagna.coltura || campagna.nome));
  if (nome) return nome;
  const terreno = terrenoId && terreniById ? terreniById.get(String(terrenoId)) : null;
  const daTerreno = testo(terreno && terreno.coltura) || (terreno ? (colturaSchedaDaTerreno(terreno) || '') : '');
  if (daTerreno) return daTerreno;
  return fonte === 'seminativo' ? 'Seminativo' : (fonte === 'orticole' ? 'Orticole' : '');
}

/**
 * Concimazioni dalle stesse fonti del registro: record di coltura di tipo fertilizzante
 * o di categoria Concimazione, più lavori e attività di Concimazione senza record.
 * Un lavoro collegato a un record non viene ripetuto.
 * @param {object} fonti
 * @returns {object[]}
 */
export function concimazioniDaFonti(fonti = {}) {
  const f = fonti || {};
  const lavoriById = indexById(f.lavori);
  const attivitaById = indexById(f.attivita);
  const campagneById = indexById([].concat(f.campagneSeminativo || [], f.campagneOrticole || []));
  const terreniById = indexById(f.terreni);
  const cat = (nome) => categoriaDaMappa(f.categoriaPerNomeTipo, nome);
  const movimentiByLavoroId = indiceMovimentiPerLavoro(f.movimenti, f.prodotti);
  const chiavi = new Set();
  const out = [];

  function aggiungi(fonte, record, impianto) {
    if (!record) return;
    const lavoro = record.lavoroId ? lavoriById.get(String(record.lavoroId)) : null;
    const att = record.attivitaId ? attivitaById.get(String(record.attivitaId)) : null;
    if (esclusoQuadernoAziendale(record, lavoro || att, f.terreni)) return;
    if (lavoro && !isLavoroEseguitoPerRegistro(lavoro, {
      movimenti: movimentiByLavoroId.get(String(lavoro.id)) || []
    })) return;
    const nome = testo((lavoro && lavoro.tipoLavoro) || (att && att.tipoLavoro) || record.tipoLavoro);
    if (!eRecordFertilizzante(record) && cat(nome) !== 'concimazione') return;
    const chiave = record.lavoroId
      ? 'lavoro:' + record.lavoroId
      : (record.attivitaId ? 'attivita:' + record.attivitaId : fonte + ':' + (record.id || out.length));
    if (chiavi.has(chiave)) return;
    chiavi.add(chiave);
    const superficieHa = superficieDi(record, lavoro || att);
    out.push({
      id: chiave,
      fonte,
      data: dataIsoRegistro(record.data || record.dataTrattamento || (lavoro && lavoro.dataInizio) || (att && att.data)),
      terrenoId: testo((impianto && impianto.terrenoId) || record.terrenoId || (lavoro && lavoro.terrenoId) || (att && att.terrenoId)),
      terrenoNome: testo(record.terrenoNome || (att && att.terrenoNome)),
      coltura: colturaDi(
        fonte,
        impianto,
        record,
        campagneById,
        terreniById,
        testo((impianto && impianto.terrenoId) || record.terrenoId || (lavoro && lavoro.terrenoId) || (att && att.terrenoId))
      ),
      superficieHa,
      operatore: testo(record.operatore)
        || testo(lavoro && (lavoro.operaioId || lavoro.operatoreMacchinaId || lavoro.caposquadraId))
        || testo(att && (att.operaioId || att.userId)),
      note: noteConcimazioneQuaderno(record.note),
      tipoLavoro: nome,
      prodotti: prodottiConcimazioneDaEntita(record, lavoro || att, superficieHa, movimentiByLavoroId),
      completatoTramiteRipresaId: (lavoro && lavoro.completatoTramiteRipresaId) || null,
      superficieEseguitaPrimaRipresa: lavoro && lavoro.superficieEseguitaPrimaRipresa != null
        ? lavoro.superficieEseguitaPrimaRipresa
        : null
    });
  }

  (f.recordVigneto || []).forEach((item) => {
    if (item) aggiungi('vigneto', item.trattamento || item.record || item, item.impianto || item.vigneto || null);
  });
  (f.recordFrutteto || []).forEach((item) => {
    if (item) aggiungi('frutteto', item.trattamento || item.record || item, item.impianto || item.frutteto || null);
  });
  (f.recordSeminativo || []).forEach((record) => aggiungi('seminativo', record, null));
  (f.recordOrticole || []).forEach((record) => aggiungi('orticole', record, null));

  const senzaRecord = (fonte, entity) => {
    const chiave = fonte + ':' + entity.id;
    if (chiavi.has(chiave)) return;
    chiavi.add(chiave);
    const superficieHa = superficieDi(null, entity);
    out.push({
      id: chiave,
      fonte,
      data: dataIsoRegistro(entity.dataInizio || entity.data),
      terrenoId: testo(entity.terrenoId),
      terrenoNome: testo(entity.terrenoNome),
      coltura: colturaSenzaRecord(entity, campagneById, terreniById),
      superficieHa,
      operatore: testo(entity.operatore || entity.operaioId || entity.operatoreMacchinaId || entity.caposquadraId || entity.userId),
      note: noteConcimazioneQuaderno(entity.note),
      tipoLavoro: testo(entity.tipoLavoro),
      prodotti: prodottiConcimazioneDaEntita(null, entity, superficieHa, movimentiByLavoroId),
      completatoTramiteRipresaId: entity.completatoTramiteRipresaId || null,
      superficieEseguitaPrimaRipresa: entity.superficieEseguitaPrimaRipresa != null
        ? entity.superficieEseguitaPrimaRipresa
        : null
    });
  };
  (f.lavori || []).forEach((lavoro) => {
    if (!lavoro || !isLavoroEseguitoPerRegistro(lavoro, { movimenti: movimentiByLavoroId.get(String(lavoro.id)) || [] })) return;
    if (esclusoQuadernoAziendale(lavoro, lavoro, f.terreni)) return;
    if (cat(lavoro.tipoLavoro) === 'concimazione') senzaRecord('lavoro', lavoro);
  });
  (f.attivita || []).forEach((att) => {
    if (!att || att.lavoroId) return;
    if (esclusoQuadernoAziendale(att, null, f.terreni)) return;
    if (cat(att.tipoLavoro) === 'concimazione') senzaRecord('attivita', att);
  });
  return out;
}

/** terrenoId → varietà degli impianti di vigneto e frutteto (più varietà separate da virgola). */
export function varietaPerTerreno(vigneti, frutteti) {
  const perTerreno = new Map();
  [].concat(vigneti || [], frutteti || []).forEach((impianto) => {
    const id = testo(impianto && impianto.terrenoId);
    const varieta = testo(impianto && impianto.varieta);
    if (!id || !varieta) return;
    if (!perTerreno.has(id)) perTerreno.set(id, new Set());
    perTerreno.get(id).add(varieta);
  });
  const mappa = {};
  perTerreno.forEach((set, id) => { mappa[id] = Array.from(set).join(', '); });
  return mappa;
}

/** Dati dell'azienda per il foglio Informazioni. CUAA: campo dedicato o codice fiscale. */
export function aziendaQuaderno(tenant) {
  const t = tenant || {};
  return {
    ragioneSociale: testo(t.ragioneSociale || t.nome),
    cuaa: testo(t.cuaa || t.codiceFiscale),
    partitaIva: testo(t.partitaIva),
    indirizzo: testo(t.indirizzo || t.sede)
  };
}

/**
 * Lettrici del quaderno: quelle del registro più magazzino, impianti e irrigazioni.
 * @returns {Record<string, Function>}
 */
export function creaLettriciQuaderno() {
  return Object.assign({}, creaLettriciPredefinite(), {
    async vigneti() {
      const { getAllVigneti } = await import('../../vigneto/services/vigneti-service.js');
      return getAllVigneti();
    },
    async frutteti() {
      const { getAllFrutteti } = await import('../../frutteto/services/frutteti-service.js');
      return getAllFrutteti();
    },
    async prodotti() {
      const { getAllProdotti } = await import('../../magazzino/services/prodotti-service.js');
      return getAllProdotti();
    },
    async movimenti() {
      const { getAllMovimenti } = await import('../../magazzino/services/movimenti-service.js');
      return getAllMovimenti({ orderDirection: 'asc' });
    },
    async irrigazioni() {
      const { getAllIrrigazioniOrticole } = await import('../../orticole/services/irrigazione-service.js');
      return getAllIrrigazioniOrticole();
    },
    async ore(lavori) {
      const { getCollectionData } = await import('../../../core/services/firebase-service.js');
      const { getCurrentTenantId } = await import('../../../core/services/tenant-service.js');
      const tenantId = getCurrentTenantId();
      if (!tenantId) return [];
      let daCollezione = [];
      try {
        daCollezione = await getCollectionData('ore', { tenantId }) || [];
      } catch (_) {
        daCollezione = [];
      }
      const daOperai = [];
      for (const lavoro of lavori || []) {
        if (!lavoro || !lavoro.id) continue;
        try {
          const righe = await getCollectionData(`lavori/${lavoro.id}/oreOperai`, { tenantId }) || [];
          righe.forEach((ora) => daOperai.push({ ...ora, lavoroId: ora.lavoroId || lavoro.id }));
        } catch (_) { /* sotto-collezione assente */ }
      }
      return unisciOreSenzaDuplicati(daCollezione, daOperai);
    },
    async nomiOperatori(valori) {
      const { risolviNomeUtente, risolviNomiOperatoriExport } = await import('../../../shared/js/registro-operatore.js');
      return risolviNomiOperatoriExport(valori, risolviNomeUtente);
    }
  });
}

function nomiTipo(...liste) {
  const nomi = new Set();
  liste.forEach((lista) => (lista || []).forEach((item) => {
    const record = item && (item.trattamento || item.record || item);
    const nome = testo(record && record.tipoLavoro);
    if (nome) nomi.add(nome);
  }));
  return Array.from(nomi);
}

/**
 * @param {{ righeRegistro?: object[], tenant?: object|null, fase3Visibile?: boolean, magazzinoAttivo?: boolean,
 *   lettrici?: Record<string, Function> }} opzioni
 * @returns {Promise<object>} dati per costruisciQuadernoCompleto
 */
export async function leggiDatiQuaderno(opzioni = {}) {
  const o = opzioni || {};
  const lettrici = o.lettrici || creaLettriciQuaderno();
  const leggi = (nome) => (typeof lettrici[nome] === 'function' ? prova(nome, () => lettrici[nome](), []) : Promise.resolve([]));
  const magazzino = o.magazzinoAttivo !== false;
  const [
    recordVigneto, recordFrutteto, recordSeminativo, recordOrticole,
    lavori, attivita, terreni, macchine, campagneSeminativo, campagneOrticole,
    profili, vigneti, frutteti, prodotti, movimenti, irrigazioni
  ] = await Promise.all([
    leggi('vigneto'), leggi('frutteto'), leggi('seminativo'), leggi('orticole'),
    leggi('lavori'), leggi('attivita'), leggi('terreni'), leggi('macchine'),
    leggi('campagneSeminativo'), leggi('campagneOrticole'),
    leggi('profili'), leggi('vigneti'), leggi('frutteti'),
    magazzino ? leggi('prodotti') : Promise.resolve([]),
    magazzino ? leggi('movimenti') : Promise.resolve([]),
    leggi('irrigazioni')
  ]);
  const oreLette = typeof lettrici.ore === 'function'
    ? await prova('ore', () => lettrici.ore(lavori), [])
    : [];
  const oreValidatePerLavoroId = aggregaOreValidatePerLavoroId(oreLette);

  const nomi = nomiTipo(lavori, attivita, recordVigneto, recordFrutteto, recordSeminativo, recordOrticole);
  const categoriaPerNomeTipo = typeof lettrici.categoriaPerNomeTipo === 'function'
    ? await prova('categorie', () => lettrici.categoriaPerNomeTipo(nomi), {})
    : {};

  const concimazioni = concimazioniDaFonti({
    recordVigneto, recordFrutteto, recordSeminativo, recordOrticole,
    lavori, attivita, campagneSeminativo, campagneOrticole, categoriaPerNomeTipo, movimenti, terreni, prodotti
  });

  const daRisolvere = [];
  (lavori || []).forEach((l) => l && daRisolvere.push(l.operatore, l.operaioId, l.operatoreMacchinaId, l.caposquadraId));
  (attivita || []).forEach((a) => a && daRisolvere.push(a.operatore, a.operaioId, a.userId));
  concimazioni.forEach((c) => daRisolvere.push(c.operatore));
  (profili || []).forEach((p) => p && daRisolvere.push(p.userId || p.id));
  const valori = daRisolvere.map(testo).filter(Boolean);
  const mappaNomi = typeof lettrici.nomiOperatori === 'function'
    ? await prova('nomi', () => lettrici.nomiOperatori(valori), new Map())
    : new Map();
  const nomiPerId = mappaNomi instanceof Map ? Object.fromEntries(mappaNomi) : (mappaNomi || {});

  const operai = (profili || []).filter(Boolean).map((p) => {
    const id = testo(p.userId || p.id);
    const nome = testo(nomiPerId[id]);
    return {
      id,
      nome: nome && nome !== id && nome !== OPERATORE_NON_DISPONIBILE ? nome : '',
      numeroPatentino: p.numeroPatentino,
      scadenzaPatentino: p.scadenzaPatentino
    };
  });

  return {
    azienda: aziendaQuaderno(o.tenant),
    terreni,
    campagneSeminativo,
    campagneOrticole,
    lavori,
    attivita,
    righeRegistro: o.righeRegistro || [],
    concimazioni,
    prodotti,
    movimenti,
    macchine,
    operai,
    irrigazioni,
    oreValidatePerLavoroId,
    categoriaPerNomeTipo,
    nomiPerId,
    varietaPerTerreno: varietaPerTerreno(vigneti, frutteti),
    fase3Visibile: o.fase3Visibile !== false,
    magazzinoAttivo: magazzino
  };
}

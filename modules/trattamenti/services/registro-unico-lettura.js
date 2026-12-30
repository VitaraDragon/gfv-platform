/**
 * Lettura in sola lettura del registro unico.
 * Ogni fonte è isolata: se un modulo colturale manca, le altre restano.
 * Nessuna scrittura e nessuna collezione nuova. Gli impianti si leggono uno per uno.
 * @module modules/trattamenti/services/registro-unico-lettura
 */

import { aggregaRegistroUnico, mappaPatentiniDaProfili } from './registro-unico.js';

/**
 * @param {string} nome
 * @param {() => Promise<unknown>} fn
 * @param {unknown} vuoto
 */
async function prova(nome, fn, vuoto) {
  try {
    const value = await fn();
    return value == null ? vuoto : value;
  } catch (err) {
    console.warn('[registro-unico] fonte non disponibile:', nome);
    return vuoto;
  }
}

function nomiTipoPresenti(fonti) {
  const nomi = new Set();
  const aggiungi = (nome) => {
    const pulito = String(nome || '').trim();
    if (pulito) nomi.add(pulito);
  };
  (fonti.lavori || []).forEach((item) => aggiungi(item && item.tipoLavoro));
  (fonti.attivita || []).forEach((item) => aggiungi(item && item.tipoLavoro));
  const recordPiatti = [].concat(fonti.recordSeminativo || [], fonti.recordOrticole || []);
  recordPiatti.forEach((item) => aggiungi(item && item.tipoLavoro));
  (fonti.recordVigneto || []).forEach((item) => {
    const record = item && (item.trattamento || item.record || item);
    aggiungi(record && record.tipoLavoro);
  });
  (fonti.recordFrutteto || []).forEach((item) => {
    const record = item && (item.trattamento || item.record || item);
    aggiungi(record && record.tipoLavoro);
  });
  return Array.from(nomi);
}

/**
 * Lettrici predefinite. Gli import dei servizi stanno dentro le funzioni,
 * così i test possono sostituirle senza aprire Firestore.
 * @returns {Record<string, Function>}
 */
export function creaLettriciPredefinite() {
  return {
    async vigneto() {
      const { getAllVigneti } = await import('../../vigneto/services/vigneti-service.js');
      const { getTrattamenti } = await import('../../vigneto/services/trattamenti-vigneto-service.js');
      const vigneti = await getAllVigneti();
      const liste = await Promise.all((vigneti || []).map((vigneto) => (
        vigneto && vigneto.id ? getTrattamenti(vigneto.id).catch(() => []) : []
      )));
      const righe = [];
      (vigneti || []).forEach((vigneto, index) => {
        (liste[index] || []).forEach((trattamento) => {
          righe.push({ impianto: vigneto, trattamento });
        });
      });
      return righe;
    },
    async frutteto() {
      const { getAllFrutteti } = await import('../../frutteto/services/frutteti-service.js');
      const { getTrattamenti } = await import('../../frutteto/services/trattamenti-frutteto-service.js');
      const frutteti = await getAllFrutteti();
      const liste = await Promise.all((frutteti || []).map((frutteto) => (
        frutteto && frutteto.id ? getTrattamenti(frutteto.id).catch(() => []) : []
      )));
      const righe = [];
      (frutteti || []).forEach((frutteto, index) => {
        (liste[index] || []).forEach((trattamento) => {
          righe.push({ impianto: frutteto, trattamento });
        });
      });
      return righe;
    },
    async seminativo() {
      const { getAllTrattamentiSeminativo } = await import('../../seminativo/services/trattamenti-service.js');
      return getAllTrattamentiSeminativo();
    },
    async orticole() {
      const { getAllTrattamentiOrticole } = await import('../../orticole/services/trattamenti-service.js');
      return getAllTrattamentiOrticole();
    },
    async lavori() {
      const { getAllLavori } = await import('../../../core/services/lavori-service.js');
      return getAllLavori();
    },
    async attivita() {
      const { getAllAttivita } = await import('../../../core/services/attivita-service.js');
      return getAllAttivita();
    },
    async terreni() {
      const { getAllTerreni } = await import('../../../core/services/terreni-service.js');
      return getAllTerreni({ includiArchiviati: true, includeTerreniClienti: true });
    },
    async macchine() {
      const { getAllMacchine } = await import('../../parco-macchine/services/macchine-service.js');
      return getAllMacchine();
    },
    async campagneSeminativo() {
      const { getAllSeminativi } = await import('../../seminativo/services/seminativi-service.js');
      return getAllSeminativi();
    },
    async campagneOrticole() {
      const { getAllOrticole } = await import('../../orticole/services/orticole-service.js');
      return getAllOrticole();
    },
    async profili() {
      const { getCollectionData } = await import('../../../core/services/firebase-service.js');
      const { getCurrentTenantId } = await import('../../../core/services/tenant-service.js');
      const tenantId = getCurrentTenantId();
      if (!tenantId) return [];
      return getCollectionData('profiliManodopera', { tenantId });
    },
    async persone() {
      const { caricaOperatoriAzienda } = await import('../../../shared/js/registro-operatore.js');
      const operatori = await caricaOperatoriAzienda();
      const { getDb, collection, query, getDocs, where } = await import('../../../core/services/firebase-service.js');
      const { getCurrentTenantId } = await import('../../../core/services/tenant-service.js');
      const db = getDb();
      const tenantId = getCurrentTenantId();
      if (!db || !tenantId) return operatori || [];
      try {
        const q = query(collection(db, 'users'), where('tenantId', '==', tenantId));
        const snap = await getDocs(q);
        const out = [];
        snap.forEach((item) => out.push({ id: item.id, ...item.data() }));
        return out.length ? out : (operatori || []);
      } catch (err) {
        return operatori || [];
      }
    },
    async movimenti() {
      const { getAllMovimenti } = await import('../../magazzino/services/movimenti-service.js');
      return getAllMovimenti({ orderDirection: 'asc' });
    },
    async categoriaPerNomeTipo(nomi) {
      const { getCodiceCategoriaModuloTrattamentiColtura } = await import('../../vigneto/services/trattamenti-vigneto-service.js');
      const cache = new Map();
      const elenco = nomi || [];
      const codici = await Promise.all(elenco.map((nome) => getCodiceCategoriaModuloTrattamentiColtura(nome, cache)));
      const mappa = {};
      elenco.forEach((nome, i) => {
        mappa[String(nome).trim().toLowerCase()] = codici[i];
      });
      return mappa;
    }
  };
}

/**
 * @param {{ lettrici?: Record<string, Function> }} [opzioni]
 * @returns {Promise<object[]>}
 */
export async function leggiRegistroUnico(opzioni = {}) {
  const lettrici = (opzioni && opzioni.lettrici) || creaLettriciPredefinite();
  const [
    recordVigneto,
    recordFrutteto,
    recordSeminativo,
    recordOrticole,
    lavori,
    attivita,
    terreni,
    macchine,
    campagneSeminativo,
    campagneOrticole,
    movimenti
  ] = await Promise.all([
    prova('vigneto', () => lettrici.vigneto(), []),
    prova('frutteto', () => lettrici.frutteto(), []),
    prova('seminativo', () => lettrici.seminativo(), []),
    prova('orticole', () => lettrici.orticole(), []),
    prova('lavori', () => lettrici.lavori(), []),
    prova('attivita', () => lettrici.attivita(), []),
    prova('terreni', () => lettrici.terreni(), []),
    prova('macchine', () => lettrici.macchine(), []),
    prova('campagneSeminativo', () => lettrici.campagneSeminativo(), []),
    prova('campagneOrticole', () => lettrici.campagneOrticole(), []),
    typeof lettrici.movimenti === 'function' ? prova('movimenti', () => lettrici.movimenti(), []) : Promise.resolve([])
  ]);

  const fonti = {
    recordVigneto,
    recordFrutteto,
    recordSeminativo,
    recordOrticole,
    lavori,
    attivita,
    terreni,
    macchine,
    campagneSeminativo,
    campagneOrticole,
    movimenti
  };
  const nomi = nomiTipoPresenti(fonti);
  const [categoriaPerNomeTipo, profili, persone] = await Promise.all([
    prova('categorie', () => lettrici.categoriaPerNomeTipo(nomi), {}),
    typeof lettrici.profili === 'function' ? prova('profili', () => lettrici.profili(), []) : [],
    typeof lettrici.persone === 'function' ? prova('persone', () => lettrici.persone(), []) : []
  ]);
  return aggregaRegistroUnico({
    ...fonti,
    categoriaPerNomeTipo,
    persone,
    patentiniPerUtente: mappaPatentiniDaProfili(profili),
    legami: (opzioni && opzioni.legami) || null
  });
}

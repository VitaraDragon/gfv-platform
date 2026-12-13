/**
 * Campi opzionali Fase 3 (UE/AGEA) sul form trattamento.
 * La visibilità la decide solo `campiFase3TrattamentiVisibili` nel gate.
 * Con il gruppo nascosto il payload non include queste chiavi.
 * @module shared/js/trattamenti-campi-fase3
 */

import { OPERATORE_ALTRO } from './registro-operatore.js';

/** Codici EPPO solo dove la corrispondenza con la coltura del registro è nota. Il resto resta vuoto. */
export const MAPPA_EPPO_COLTURA = Object.freeze({
  'vite da vino': 'VITVI',
  'vite da tavola': 'VITVI',
  vite: 'VITVI',
  melo: 'MABSD',
  pero: 'PYUCO',
  pesco: 'PRNPS',
  ciliegio: 'PRNAV',
  albicocco: 'PRNAR',
  susino: 'PRNDO',
  actinidia: 'ATIDE',
  frumento: 'TRZAX',
  mais: 'ZEAMX',
  orzo: 'HORVX',
  riso: 'ORYSA',
  girasole: 'HELAN',
  soia: 'GLXMA',
  avena: 'AVESA',
  segale: 'SECCE',
  colza: 'BRSNN'
});

/**
 * @param {string|null|undefined} specie
 * @returns {string} codice EPPO oppure stringa vuota
 */
export function codiceEppoSuggerito(specie) {
  const chiave = String(specie || '').trim().toLowerCase();
  if (!chiave || !Object.prototype.hasOwnProperty.call(MAPPA_EPPO_COLTURA, chiave)) return '';
  return MAPPA_EPPO_COLTURA[chiave];
}

/**
 * Chiave assente → undefined (non si scrive). Presente e vuota → null. Altrimenti testo.
 * @param {object|null|undefined} data
 * @param {string} key
 * @returns {string|null|undefined}
 */
export function leggiCampoTestoOpzionale(data, key) {
  if (!data || !Object.prototype.hasOwnProperty.call(data, key)) return undefined;
  if (data[key] == null) return null;
  const testo = String(data[key]).trim();
  return testo || null;
}

/**
 * @param {object} target
 * @param {object|null|undefined} data
 */
export function assegnaCampiUeAgea(target, data) {
  target.oraTrattamento = leggiCampoTestoOpzionale(data, 'oraTrattamento');
  target.codiceColturaEppo = leggiCampoTestoOpzionale(data, 'codiceColturaEppo');
  target.stadioFenologicoBbch = leggiCampoTestoOpzionale(data, 'stadioFenologicoBbch');
  target.patentinoOperatore = leggiCampoTestoOpzionale(data, 'patentinoOperatore');
}

/**
 * @param {object} target
 * @param {object|null|undefined} data
 */
export function assegnaParcellaOpzionale(target, data) {
  target.parcella = leggiCampoTestoOpzionale(data, 'parcella');
}

/**
 * @param {object} data
 * @returns {object}
 */
export function omettiUndefined(data) {
  const out = { ...data };
  Object.keys(out).forEach((key) => {
    if (out[key] === undefined) delete out[key];
  });
  return out;
}

/**
 * @param {ParentNode|null|undefined} root
 * @param {boolean} visibile
 */
export function applicaVisibilitaCampiFase3(root, visibile) {
  if (!root || typeof root.getElementById !== 'function') return;
  const gruppo = root.getElementById('trattamento-campi-fase3');
  if (!gruppo) return;
  if (visibile) {
    gruppo.hidden = false;
    if (typeof gruppo.removeAttribute === 'function') gruppo.removeAttribute('hidden');
  } else {
    gruppo.hidden = true;
    if (typeof gruppo.setAttribute === 'function') gruppo.setAttribute('hidden', '');
  }
}

function valoreCampo(root, id) {
  const el = root.getElementById(id);
  if (!el || el.value == null) return null;
  const testo = String(el.value).trim();
  return testo || null;
}

/**
 * @param {ParentNode} root
 * @returns {{ oraTrattamento: string|null, parcella: string|null, codiceColturaEppo: string|null, stadioFenologicoBbch: string|null, patentinoOperatore: string|null }}
 */
export function leggiCampiFase3DalForm(root) {
  return {
    oraTrattamento: valoreCampo(root, 'trattamento-ora'),
    parcella: valoreCampo(root, 'trattamento-parcella'),
    codiceColturaEppo: valoreCampo(root, 'trattamento-codice-eppo'),
    stadioFenologicoBbch: valoreCampo(root, 'trattamento-stadio-bbch'),
    patentinoOperatore: valoreCampo(root, 'trattamento-patentino')
  };
}

/**
 * Solo trattamenti, e solo se il gruppo è visibile. Altrimenti oggetto vuoto: il salvataggio non tocca i campi.
 * @param {ParentNode|null|undefined} root
 * @param {string|null|undefined} categoria
 * @param {boolean} visibile
 * @returns {object}
 */
export function campiFase3DaInviare(root, categoria, visibile) {
  if (categoria !== 'trattamenti' || !visibile || !root || typeof root.getElementById !== 'function') return {};
  const gruppo = root.getElementById('trattamento-campi-fase3');
  if (!gruppo || gruppo.hidden) return {};
  return leggiCampiFase3DalForm(root);
}

/**
 * @param {ParentNode} root
 * @param {object|null|undefined} dati
 * @param {string|null|undefined} specie
 */
export function scriviCampiFase3NelForm(root, dati, specie) {
  if (!root || typeof root.getElementById !== 'function') return;
  const d = dati || {};
  const set = (id, value) => {
    const el = root.getElementById(id);
    if (el) el.value = value == null ? '' : String(value);
  };
  set('trattamento-ora', d.oraTrattamento || '');
  set('trattamento-parcella', d.parcella || '');
  const gia = d.codiceColturaEppo != null && String(d.codiceColturaEppo).trim();
  set('trattamento-codice-eppo', gia ? String(d.codiceColturaEppo).trim() : (codiceEppoSuggerito(specie) || ''));
  set('trattamento-stadio-bbch', d.stadioFenologicoBbch || '');
  set('trattamento-patentino', d.patentinoOperatore || '');
}

/**
 * @param {ParentNode} root
 * @param {(userId: string) => Promise<object|null|undefined>} [caricaProfilo]
 * @returns {Promise<string>}
 */
export async function patentinoPerSelezione(root, caricaProfilo) {
  const select = root && root.getElementById ? root.getElementById('trattamento-operatore') : null;
  if (!select) return '';
  const id = String(select.value || '').trim();
  if (!id || id === OPERATORE_ALTRO) return '';
  if (typeof caricaProfilo !== 'function') return '';
  try {
    const profilo = await caricaProfilo(id);
    const numero = profilo && profilo.numeroPatentino != null ? String(profilo.numeroPatentino).trim() : '';
    return numero;
  } catch {
    return '';
  }
}

/**
 * @param {ParentNode} root
 * @param {(userId: string) => Promise<object|null|undefined>} [caricaProfilo]
 */
export async function completaPatentinoSeVuoto(root, caricaProfilo) {
  const gruppo = root.getElementById('trattamento-campi-fase3');
  const campo = root.getElementById('trattamento-patentino');
  if (!gruppo || gruppo.hidden || !campo || String(campo.value || '').trim()) return;
  campo.value = await patentinoPerSelezione(root, caricaProfilo);
}

/**
 * @param {ParentNode} root
 * @param {(userId: string) => Promise<object|null|undefined>} [caricaProfilo]
 */
export async function aggiornaPatentinoDaOperatore(root, caricaProfilo) {
  const gruppo = root.getElementById('trattamento-campi-fase3');
  const campo = root.getElementById('trattamento-patentino');
  if (!gruppo || gruppo.hidden || !campo) return;
  campo.value = await patentinoPerSelezione(root, caricaProfilo);
}

/**
 * @param {ParentNode} root
 * @param {(userId: string) => Promise<object|null|undefined>} [caricaProfilo]
 */
export function collegaPatentinoOperatore(root, caricaProfilo) {
  if (!root || typeof root.getElementById !== 'function') return;
  const select = root.getElementById('trattamento-operatore');
  if (!select || select.getAttribute('data-patentino-fase3') === '1') return;
  if (typeof select.setAttribute === 'function') select.setAttribute('data-patentino-fase3', '1');
  select.addEventListener('change', () => {
    void aggiornaPatentinoDaOperatore(root, caricaProfilo);
  });
}

/**
 * @param {ParentNode} root
 * @param {{ visibile: boolean, dati?: object|null, specie?: string|null, caricaProfilo?: (userId: string) => Promise<object|null|undefined> }} opzioni
 */
export async function preparaCampiFase3NelForm(root, opzioni) {
  const opts = opzioni || {};
  applicaVisibilitaCampiFase3(root, !!opts.visibile);
  if (!opts.visibile) return;
  scriviCampiFase3NelForm(root, opts.dati, opts.specie);
  await completaPatentinoSeVuoto(root, opts.caricaProfilo);
}

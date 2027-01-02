/**
 * Ore validate per il Quaderno. Non somma oreTotali se esistono registrazioni.
 * Fonte viva: sotto-collezione lavori/{id}/oreOperai. Se esiste anche tenants/{t}/ore, si unisce per id.
 * @module shared/js/ore-quaderno
 */

function testo(value) {
  return String(value == null ? '' : value).trim();
}

function numero(value) {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function idOra(ora) {
  if (!ora) return '';
  return testo(ora.id) || [testo(ora.lavoroId), testo(ora.operaioId || ora.userId), testo(ora.data)].join(':');
}

/**
 * Unisce due elenchi di ore senza duplicare lo stesso documento.
 * @param {object[]} a
 * @param {object[]} b
 * @returns {object[]}
 */
export function unisciOreSenzaDuplicati(a, b) {
  const out = [];
  const visti = new Set();
  [].concat(a || [], b || []).forEach((ora) => {
    if (!ora) return;
    const id = idOra(ora);
    if (id && visti.has(id)) return;
    if (id) visti.add(id);
    out.push(ora);
  });
  return out;
}

/**
 * @param {object[]} ore
 * @returns {Map<string, { sommaValidate: number, haRegistrazioni: boolean, haValidate: boolean }>}
 */
export function aggregaOreValidatePerLavoroId(ore) {
  const map = new Map();
  (ore || []).forEach((ora) => {
    if (!ora) return;
    const lavoroId = testo(ora.lavoroId);
    if (!lavoroId) return;
    const cur = map.get(lavoroId) || { sommaValidate: 0, haRegistrazioni: false, haValidate: false };
    cur.haRegistrazioni = true;
    if (String(ora.stato || '').toLowerCase() === 'validate') {
      const n = numero(ora.oreNette);
      if (n != null) {
        cur.sommaValidate += n;
        cur.haValidate = true;
      }
    }
    map.set(lavoroId, cur);
  });
  return map;
}

/**
 * Ore da mostrare: somma delle validate; se non c'è alcuna registrazione, oreTotali del lavoro.
 * Se ci sono ore ma nessuna validata, non si usano le oreTotali.
 * @param {object|null|undefined} lavoro
 * @param {Map<string, { sommaValidate: number, haRegistrazioni: boolean, haValidate: boolean }>|Record<string, object>|null|undefined} orePerLavoroId
 * @returns {number|null}
 */
export function oreQuadernoPerLavoro(lavoro, orePerLavoroId) {
  if (!lavoro) return null;
  const id = testo(lavoro.id);
  let bucket = null;
  if (orePerLavoroId instanceof Map) bucket = id ? orePerLavoroId.get(id) : null;
  else if (orePerLavoroId && id) bucket = orePerLavoroId[id] || null;
  if (bucket && bucket.haRegistrazioni) {
    return bucket.haValidate ? bucket.sommaValidate : null;
  }
  return numero(lavoro.oreTotali);
}

/**
 * Cliente del lavoro: salvato sul lavoro, altrimenti letto dal terreno.
 * Nessuna scrittura: i lavori già salvati si correggono in lettura.
 * @module shared/js/lavoro-conto-terzi
 */

export function testoClienteId(value) {
  const s = value == null ? '' : String(value).trim();
  return s || null;
}

/**
 * @param {string|null|undefined} terrenoId
 * @param {Map<string, object>|object[]|Record<string, object>|null|undefined} terreni
 * @returns {object|null}
 */
export function terrenoDaElenco(terrenoId, terreni) {
  if (terrenoId == null || String(terrenoId).trim() === '') return null;
  const id = String(terrenoId);
  if (!terreni) return null;
  if (terreni instanceof Map) return terreni.get(id) || null;
  if (Array.isArray(terreni)) {
    return terreni.find((t) => t && String(t.id) === id) || null;
  }
  if (typeof terreni === 'object') return terreni[id] || null;
  return null;
}

/**
 * @param {object|null|undefined} entity lavoro o attività
 * @param {Map<string, object>|object[]|Record<string, object>|null|undefined} [terreni]
 * @returns {string|null}
 */
export function clienteIdEffettivo(entity, terreni) {
  const diretto = testoClienteId(entity && entity.clienteId);
  if (diretto) return diretto;
  const terreno = (entity && entity.terreno)
    || terrenoDaElenco(entity && entity.terrenoId, terreni);
  return testoClienteId(terreno && terreno.clienteId);
}

/**
 * @param {object|null|undefined} entity
 * @param {Map<string, object>|object[]|Record<string, object>|null|undefined} [terreni]
 * @returns {boolean}
 */
export function eLavoroContoTerzi(entity, terreni) {
  return !!clienteIdEffettivo(entity, terreni);
}

/**
 * Al salvataggio: il terreno scelto decide. Terreno aziendale → nessun cliente.
 * Se il terreno non si legge, resta il cliente già sul lavoro o sul preventivo.
 * @param {{ terreno?: object|null, lavoroOriginale?: object|null, preventivoClienteId?: * }} input
 * @returns {string|null}
 */
export function clienteIdPerSalvataggioLavoro(input = {}) {
  const terreno = input.terreno;
  if (terreno && typeof terreno === 'object') {
    return testoClienteId(terreno.clienteId);
  }
  const originale = testoClienteId(input.lavoroOriginale && input.lavoroOriginale.clienteId);
  if (originale) return originale;
  return testoClienteId(input.preventivoClienteId);
}

/**
 * Copia il cliente effettivo sul lavoro in memoria (nessuna scrittura).
 * @param {object|null|undefined} lavoro
 * @param {Map<string, object>|object[]|Record<string, object>|null|undefined} terreni
 * @returns {object|null|undefined}
 */
export function lavoroConClienteEffettivo(lavoro, terreni) {
  if (!lavoro) return lavoro;
  const clienteId = clienteIdEffettivo(lavoro, terreni);
  if (String(lavoro.clienteId || '') === String(clienteId || '')) return lavoro;
  return { ...lavoro, clienteId };
}

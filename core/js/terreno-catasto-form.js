/**
 * Dati catastali del terreno nel form: foglio, particella, subalterno, codice PCG.
 * Stesso formato dell'import PCG: un solo elemento → valore singolo, più elementi → array.
 *
 * @module core/js/terreno-catasto-form
 */

export const CHIAVI_CATASTO = ['foglio', 'particella', 'subalterno', 'idPcg'];

const CHIAVI_ELENCO = ['foglio', 'particella', 'subalterno'];

function elencoDaTesto(testo) {
  if (testo == null) return [];
  const out = [];
  for (const pezzo of String(testo).split(',')) {
    const voce = pezzo.trim();
    if (voce && !out.includes(voce)) out.push(voce);
  }
  return out;
}

function testoDaValore(valore) {
  if (valore == null || valore === '') return '';
  if (Array.isArray(valore)) {
    return valore
      .filter((v) => v != null && String(v).trim() !== '')
      .map((v) => String(v).trim())
      .join(', ');
  }
  return String(valore).trim();
}

/**
 * Valori del terreno pronti per i campi di testo (elenchi separati da virgola).
 * @param {Object|null|undefined} terreno
 * @returns {{ foglio: string, particella: string, subalterno: string, idPcg: string }}
 */
export function catastoPerForm(terreno) {
  const t = terreno || {};
  return {
    foglio: testoDaValore(t.foglio),
    particella: testoDaValore(t.particella),
    subalterno: testoDaValore(t.subalterno),
    idPcg: testoDaValore(t.idPcg)
  };
}

/**
 * Dati da salvare. I campi vuoti non producono chiavi.
 * @param {{ foglio?: string, particella?: string, subalterno?: string, idPcg?: string }} valori
 * @returns {{ foglio?: string|string[], particella?: string|string[], subalterno?: string|string[], idPcg?: string }}
 */
export function catastoDaForm(valori) {
  const v = valori || {};
  const out = {};
  for (const chiave of CHIAVI_ELENCO) {
    const elenco = elencoDaTesto(v[chiave]);
    if (elenco.length === 1) out[chiave] = elenco[0];
    else if (elenco.length > 1) out[chiave] = elenco;
  }
  const idPcg = v.idPcg != null ? String(v.idPcg).trim() : '';
  if (idPcg) out.idPcg = idPcg;
  return out;
}

/**
 * Chiavi catastali presenti sul terreno salvato ma svuotate nel form (da togliere in modifica).
 * @param {Object|null|undefined} esistente
 * @param {Object} nuovi - risultato di catastoDaForm
 * @returns {string[]}
 */
export function chiaviCatastoSvuotate(esistente, nuovi) {
  if (!esistente) return [];
  return CHIAVI_CATASTO.filter((chiave) => {
    if (Object.prototype.hasOwnProperty.call(nuovi || {}, chiave)) return false;
    return testoDaValore(esistente[chiave]) !== '';
  });
}

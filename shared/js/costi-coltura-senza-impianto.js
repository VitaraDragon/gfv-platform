/**
 * Attribuzione costi vite/frutta quando manca l'impianto in anagrafica.
 * Se c'è un impianto resta l'attribuzione attuale. Un costo si conta una sola volta.
 * @module shared/js/costi-coltura-senza-impianto
 */

import { famigliaColtura } from './coltura-terreno.js';

/**
 * @param {object|null|undefined} row riga Economici
 * @param {{ vigneto?: boolean, frutteto?: boolean }} [areeAttive]
 * @returns {'vigneto'|'frutteto'|null}
 */
export function famigliaCostoSenzaImpianto(row, areeAttive = {}) {
  if (!row || row.nonAttribuito) return null;
  if (row.statoAnagrafica === 'attribuito') return null;
  const famiglia = String(row.famigliaColtura || '').toLowerCase();
  if (famiglia === 'vigneto' && areeAttive.vigneto !== false) return 'vigneto';
  if (famiglia === 'frutteto' && areeAttive.frutteto !== false) return 'frutteto';
  return null;
}

/**
 * Area Sintesi: impianto attribuito, oppure terreno a vite/frutta senza impianto.
 * @param {object|null|undefined} row
 * @param {{ frutteto?: boolean, vigneto?: boolean, terreni?: boolean }} areeAttive
 * @param {(famiglia: string, aree: object) => string} areaIdFromFamiglia
 * @returns {string}
 */
export function areaCostoSintesi(row, areeAttive, areaIdFromFamiglia) {
  if (!row) return 'altri';
  if (row.statoAnagrafica === 'attribuito') {
    return areaIdFromFamiglia(row.famigliaColtura, areeAttive);
  }
  const senza = famigliaCostoSenzaImpianto(row, areeAttive);
  if (senza === 'vigneto' && areeAttive && areeAttive.vigneto) return 'vigneto';
  if (senza === 'frutteto' && areeAttive && areeAttive.frutteto) return 'frutteto';
  return 'altri';
}

/**
 * Terreni aziendali a vite/frutta senza alcun impianto registrato.
 * @param {object[]} terreni
 * @param {object[]} impianti
 * @param {'vigneto'|'frutteto'} famiglia
 * @returns {object[]}
 */
export function terreniSenzaImpianto(terreni, impianti, famiglia) {
  const conImpianto = new Set();
  (impianti || []).forEach((imp) => {
    if (imp && imp.terrenoId != null && String(imp.terrenoId).trim()) {
      conImpianto.add(String(imp.terrenoId));
    }
  });
  return (terreni || []).filter((t) => {
    if (!t || t.id == null) return false;
    if (t.clienteId && String(t.clienteId).trim()) return false;
    if (conImpianto.has(String(t.id))) return false;
    if (String(t.famigliaColtura || '').toLowerCase() === famiglia) return true;
    return famigliaColtura(t) === famiglia;
  });
}

/**
 * Righe costo di un terreno, una sola volta anche se ci fossero più impianti.
 * @param {object[]} rows
 * @param {string} terrenoId
 * @param {'vigneto'|'frutteto'} famiglia
 * @returns {object[]}
 */
export function righeCostoTerrenoFamiglia(rows, terrenoId, famiglia) {
  const tid = String(terrenoId || '');
  if (!tid) return [];
  return (rows || []).filter((r) => {
    if (!r || String(r.terrenoId || '') !== tid) return false;
    const fam = String(r.famigliaColtura || '').toLowerCase();
    if (fam && fam !== famiglia) return false;
    return true;
  });
}

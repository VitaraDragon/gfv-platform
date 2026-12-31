/**
 * Testo della miscela nel workspace di campo. Le frasi arrivano dal catalogo lingua.
 * @module shared/js/registro-trattamenti-campo
 */

import { isModuloTrattamentiAttivoAsync } from './modulo-trattamenti-gate.js';
import { tipoLavoroEConcimazione, tipoLavoroConSeme } from './registro-trattamenti-lavoro.js';
import { htmlRiepilogoMiscela } from './riepilogo-miscela.js';
import { miscelaConQuantitaComeScarico } from './quantita-come-scarico.js';

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Vista operaio: totale per il campo e carico botte, senza carenze né avversità.
 * @param {object|null} miscela
 * @param {(key: string, params?: object) => string} traduci
 */
export function htmlMiscelaCampo(miscela, traduci, ctx = {}) {
  const t = typeof traduci === 'function' ? traduci : (key) => key;
  const allineata = miscelaConQuantitaComeScarico(miscela, ctx);
  if (!allineata || !Array.isArray(allineata.prodotti) || !allineata.prodotti.length) return '';
  const corpo = htmlRiepilogoMiscela(allineata);
  if (!corpo) return '';
  return '<section class="work-select-card gfv-card-inner" id="miscela-lavoro-corpo">'
    + '<h3 class="inline-team-title">' + esc(t('miscela.title')) + '</h3>'
    + corpo
    + '</section>';
}

/**
 * Svuota e nasconde l'host se il modulo trattamenti non è attivo.
 * @param {HTMLElement|null|undefined} host
 * @param {object|null} miscela
 * @param {(key: string, params?: object) => string} traduci
 * @param {{ gatingAttivo?: boolean, tenant?: object|null }} [options]
 */
export async function mostraMiscelaCampo(host, miscela, traduci, options = {}) {
  if (!host) return { visibile: false };
  const attivo = await isModuloTrattamentiAttivoAsync(options);
  const tipo = (options && (options.tipoLavoro || options.tipo)) || '';
  const haProdotti = !!(miscela && Array.isArray(miscela.prodotti) && miscela.prodotti.length > 0);
  const concimazione = tipoLavoroEConcimazione(tipo);
  const semina = tipoLavoroConSeme(tipo);
  if (!attivo && !concimazione && !semina && !haProdotti) {
    host.innerHTML = '';
    host.hidden = true;
    return { visibile: false };
  }
  const html = htmlMiscelaCampo(miscela, traduci, {
    lavoro: options.lavoro || null,
    terreno: options.terreno || null,
    movimenti: options.movimenti || []
  });
  host.innerHTML = html;
  host.hidden = !html;
  return { visibile: !!html };
}

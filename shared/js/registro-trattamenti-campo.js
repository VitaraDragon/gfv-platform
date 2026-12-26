/**
 * Testo della miscela nel workspace di campo. Le frasi arrivano dal catalogo lingua.
 * @module shared/js/registro-trattamenti-campo
 */

import { isModuloTrattamentiAttivoAsync } from './modulo-trattamenti-gate.js';
import { tipoLavoroEConcimazione } from './registro-trattamenti-lavoro.js';
import {
  numeroItaliano,
  quantitaConUnita,
  dosePerEttaroConUnita,
  unitaBreveDose
} from './registro-trattamenti.js';

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function num(value) {
  const testo = numeroItaliano(value);
  return testo ? esc(testo) : '—';
}

/** Senza unità certa la dose per ettolitro non si mostra: un numero nudo confonde. */
function dosePerEttolitroTesto(p) {
  const n = numeroItaliano(p.dosePerEttolitro, 3);
  const u = unitaBreveDose(p.unitaDosePerEttolitro || '');
  if (!n || !u) return '';
  return n + ' ' + u + '/hl';
}

/**
 * Vista operaio: nome, dose per ettaro e quantità totale con unità, acqua.
 * Niente carenze né avversità: all'operaio serve solo preparare la miscela.
 * @param {object|null} miscela
 * @param {(key: string, params?: object) => string} traduci
 */
export function htmlMiscelaCampo(miscela, traduci) {
  const t = typeof traduci === 'function' ? traduci : (key) => key;
  if (!miscela || !Array.isArray(miscela.prodotti) || !miscela.prodotti.length) return '';
  const righe = miscela.prodotti.map((p) => {
    const nomeScheda = p.riferimentoRiga && String(p.riferimentoRiga.nomeProdotto || '').trim();
    const pezzi = ['<strong>' + esc(p.nome || nomeScheda || t('miscela.product')) + '</strong>'];
    const dose = dosePerEttaroConUnita(p.dosePerEttaro, p.unita);
    pezzi.push(esc(t('miscela.doseHa')) + ': ' + (dose ? esc(dose) : '—'));
    const qta = quantitaConUnita(p.quantita, p.unita);
    pezzi.push(esc(t('miscela.qty')) + ': ' + (qta ? esc(qta) : '—'));
    const doseHl = dosePerEttolitroTesto(p);
    if (doseHl) pezzi.push(esc(t('miscela.doseHl')) + ': ' + esc(doseHl));
    if (miscela.capacitaBotteQuintali && p.doseBottePiena != null) {
      const botte = quantitaConUnita(p.doseBottePiena, p.unita);
      if (botte) pezzi.push(esc(t('miscela.tankDose')) + ': ' + esc(botte));
    }
    return '<li>' + pezzi.join(' · ') + '</li>';
  }).join('');
  const acqua = esc(t('miscela.waterHa')) + ': ' + num(miscela.ettolitriPerEttaro)
    + ' · ' + esc(t('miscela.waterTot')) + ': ' + num(miscela.ettolitriTotali);
  let botte = '';
  if (miscela.capacitaBotteQuintali) {
    botte = '<p>' + esc(t('miscela.tank', {
      nome: miscela.nomeAttrezzo || '',
      quintali: miscela.capacitaBotteQuintali,
      botti: miscela.bottiPiene != null ? miscela.bottiPiene : '—'
    })) + '</p>';
    if (miscela.ultimaBotte && Array.isArray(miscela.ultimaBotte.prodotti)) {
      const ultima = miscela.ultimaBotte.prodotti.map((p) =>
        esc(p.nome || '') + ' ' + esc(quantitaConUnita(p.quantita, p.unita) || '—')
      ).join(', ');
      botte += '<p>' + esc(t('miscela.lastTank', { hl: numeroItaliano(miscela.ultimaBotte.ettolitri) })) + ' ' + ultima + '</p>';
    }
  }
  return '<section class="work-select-card gfv-card-inner" id="miscela-lavoro-corpo">'
    + '<h3 class="inline-team-title">' + esc(t('miscela.title')) + '</h3>'
    + '<p>' + acqua + '</p>'
    + '<ul>' + righe + '</ul>'
    + botte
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
  if (!attivo && !concimazione && !haProdotti) {
    host.innerHTML = '';
    host.hidden = true;
    return { visibile: false };
  }
  const html = htmlMiscelaCampo(miscela, traduci);
  host.innerHTML = html;
  host.hidden = !html;
  return { visibile: !!html };
}

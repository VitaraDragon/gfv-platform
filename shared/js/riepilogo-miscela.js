/**
 * Riquadri «Totale per il campo» e «Carico botte».
 * Stesso disegno in pianificazione, dettaglio lavoro e viste di campo.
 * @module shared/js/riepilogo-miscela
 */

import { formattaQuantitaIt } from './formato-quantita.js';
import {
  calcolaCaricoBotte,
  capacitaBotteHlDaFonte,
  concentrazioneMiscela,
  testoRipartizioneBotti
} from './carico-botte.js';

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function testoIt(valore, decimali = 3) {
  if (valore == null || valore === '') return '';
  return formattaQuantitaIt(valore, decimali);
}

function unitaDoseHa(unita) {
  const u = String(unita || '').trim();
  if (!u) return '';
  return /\/ha$/i.test(u) ? u : u + '/ha';
}

function quantitaConUnita(valore, unita) {
  const n = testoIt(valore);
  if (!n) return '';
  const u = String(unita || '').trim();
  return u ? n + ' ' + u : n;
}

function prodottiDaMiscela(miscela) {
  return ((miscela && miscela.prodotti) || []).map((p) => ({
    nome: (p && (p.nome || p.prodotto)) || '',
    doseHa: p && (p.dosePerEttaro != null ? p.dosePerEttaro : p.doseHa),
    dosePerEttaro: p && p.dosePerEttaro,
    unita: (p && (p.unita || p.unitaDosaggio)) || '',
    quantita: p && p.quantita,
    dosePerEttolitro: p && p.dosePerEttolitro,
    unitaDosePerEttolitro: p && p.unitaDosePerEttolitro
  }));
}

function caricoDaMiscela(miscela, superficieHa) {
  const m = miscela || {};
  const ha = superficieHa != null
    ? superficieHa
    : (m.superficieHa != null ? m.superficieHa : null);
  let superficie = ha;
  if (superficie == null && m.ettolitriTotali != null && m.ettolitriPerEttaro > 0) {
    superficie = m.ettolitriTotali / m.ettolitriPerEttaro;
  }
  return calcolaCaricoBotte({
    superficieHa: superficie,
    acquaHlHa: m.ettolitriPerEttaro,
    capacitaBotteHl: capacitaBotteHlDaFonte(m),
    prodotti: prodottiDaMiscela(m)
  });
}

function htmlProdottiBotte(lista) {
  if (!lista || !lista.length) return '';
  return '<ul class="gfv-carico-botte-prodotti">' + lista.map((p) => {
    const q = quantitaConUnita(p.quantita, p.unita);
    return '<li><span>' + esc(p.nome) + '</span> <strong>' + esc(q || '—') + '</strong></li>';
  }).join('') + '</ul>';
}

/**
 * HTML dei due riquadri. `modificabile` mostra il campo capacità botte.
 * @param {object|null} miscela
 * @param {{ modificabile?: boolean, idCapacita?: string, superficieHa?: number|null }} [opzioni]
 */
export function htmlRiepilogoMiscela(miscela, opzioni = {}) {
  const m = miscela || {};
  const prodotti = prodottiDaMiscela(m);
  if (!prodotti.length) return '';
  const carico = caricoDaMiscela(m, opzioni.superficieHa);
  const ha = carico.superficieHa;
  const acquaHa = m.ettolitriPerEttaro;
  const acquaTot = carico.acquaTotaleHl != null ? carico.acquaTotaleHl : m.ettolitriTotali;
  const testa = [];
  if (ha != null) testa.push(testoIt(ha, 2) + ' ha');
  if (acquaHa != null && acquaHa !== '') testa.push(testoIt(acquaHa) + ' hl/ha');
  if (acquaTot != null && acquaTot !== '') testa.push('acqua totale ' + testoIt(acquaTot) + ' hl');

  const righe = prodotti.map((p) => {
    const conc = concentrazioneMiscela({
      doseHa: p.doseHa,
      unita: p.unita,
      acquaHlHa: acquaHa,
      dosePerEttolitro: p.dosePerEttolitro,
      unitaDosePerEttolitro: p.unitaDosePerEttolitro
    });
    const dose = p.doseHa != null ? testoIt(p.doseHa) + (p.unita ? ' ' + unitaDoseHa(p.unita) : '') : '';
    const tot = quantitaConUnita(p.quantita, p.unita);
    const metaParts = [];
    if (dose) metaParts.push('Dose per ettaro: ' + esc(dose));
    if (conc) metaParts.push('Concentrazione: ' + esc(conc.testo));
    return '<li class="gfv-totale-campo-riga">'
      + '<div class="gfv-totale-campo-nome">' + esc(p.nome) + '</div>'
      + '<div class="gfv-totale-campo-meta">'
      + metaParts.join(' · ')
      + '</div>'
      + '<div class="gfv-totale-campo-quantita">' + esc(tot || '—') + '</div>'
      + '</li>';
  }).join('');

  let html = '<section class="gfv-riquadro-miscela gfv-totale-campo">'
    + '<h3>Totale per il campo</h3>'
    + (testa.length ? '<p class="gfv-riquadro-miscela-meta">' + esc(testa.join(' · ')) + '</p>' : '')
    + '<ul class="gfv-totale-campo-lista">' + righe + '</ul>'
    + '</section>';

  const idCap = opzioni.idCapacita || 'capacita-botte-hl';
  html += '<section class="gfv-riquadro-miscela gfv-carico-botte">';
  html += '<h3>Carico botte</h3>';
  if (opzioni.modificabile) {
    const valore = capacitaBotteHlDaFonte(m);
    html += '<label class="gfv-carico-botte-campo" for="' + esc(idCap) + '">Capacità botte (hl)'
      + '<input type="number" id="' + esc(idCap) + '" min="0.01" step="0.01" inputmode="decimal" placeholder="Es. 4"'
      + (valore != null ? ' value="' + esc(String(valore)) + '"' : '')
      + '></label>'
      + '<p class="gfv-carico-botte-aiuto">Es. 4 hl = 400 litri. Si può cambiare per questo lavoro.</p>';
  } else if (carico.capacitaBotteHl != null) {
    html += '<p class="gfv-riquadro-miscela-meta">Botte da ' + esc(testoIt(carico.capacitaBotteHl)) + ' hl</p>';
  }

  if (carico.ok) {
    html += '<p class="gfv-carico-botte-riparto"><strong>' + esc(testoRipartizioneBotti(carico)) + '</strong></p>';
    if (carico.bottiPiene === 0 && carico.acquaBotteParzialeHl > 0) {
      html += '<p class="gfv-carico-botte-sotto">Per 1 botte piena da ' + esc(testoIt(carico.capacitaBotteHl)) + ' hl</p>';
      html += htmlProdottiBotte(carico.prodottiBottePiena);
      html += '<p class="gfv-carico-botte-sotto">Per questa botte parziale (come il totale del campo)</p>';
      html += htmlProdottiBotte(carico.prodottiTotaleCampo);
    } else {
      if (carico.bottiPiene >= 1) {
        html += '<p class="gfv-carico-botte-sotto">Per ciascuna botte piena</p>';
        html += htmlProdottiBotte(carico.prodottiBottePiena);
      }
      if (carico.acquaBotteParzialeHl > 0) {
        html += '<p class="gfv-carico-botte-sotto">Per la botte finale da ' + esc(testoIt(carico.acquaBotteParzialeHl)) + ' hl</p>';
        html += htmlProdottiBotte(carico.prodottiBotteParziale);
      }
    }
  } else if (carico.mancaCapacita) {
    html += '<p class="gfv-carico-botte-suggerimento">Indica la capacità della botte per vedere le dosi per carico.</p>';
  }
  html += '</section>';
  return html;
}

function leggiProdottiTabellaTrattamento() {
  if (typeof document === 'undefined') return [];
  const tbody = document.getElementById('tbody-prodotti-trattamento');
  if (!tbody) return [];
  const superficie = parseFloat(document.getElementById('trattamento-superficie')?.value) || 0;
  const rows = [];
  tbody.querySelectorAll('tr').forEach((tr) => {
    const sel = tr.querySelector('.prodotto-select');
    const nomeAltro = tr.querySelector('.prodotto-nome-altro');
    const doseInp = tr.querySelector('.prodotto-dosaggio');
    const nome = (sel && sel.value
      ? (sel.options[sel.selectedIndex] && sel.options[sel.selectedIndex].text)
      : (nomeAltro && nomeAltro.value)) || '';
    const dose = doseInp && doseInp.value !== '' ? parseFloat(doseInp.value) : null;
    if (!String(nome).trim() && dose == null) return;
    const unitaSel = tr.querySelector('.prodotto-unita-scelta');
    const unitaSpan = tr.querySelector('.prodotto-unita, .unita-dose, select.unita-dosaggio');
    const unitaSelVal = unitaSel && !unitaSel.hidden ? String(unitaSel.value || '').trim() : '';
    const unitaSpanVal = unitaSpan ? String(unitaSpan.value || unitaSpan.textContent || '').trim() : '';
    rows.push({
      nome: String(nome).trim(),
      dosePerEttaro: Number.isFinite(dose) ? dose : null,
      unita: unitaSelVal || (unitaSpanVal && unitaSpanVal !== '—' && unitaSpanVal !== '-' ? unitaSpanVal : ''),
      quantita: Number.isFinite(dose) && superficie > 0 ? dose * superficie : null
    });
  });
  return rows;
}

/** Riquadri sul form Completa/Integra trattamento. */
export function aggiornaRiepilogoFormTrattamento() {
  if (typeof document === 'undefined') return '';
  const host = document.getElementById('trattamento-riepilogo-miscela');
  if (!host) return '';
  const superficie = parseFloat(document.getElementById('trattamento-superficie')?.value);
  const acquaHa = document.getElementById('trattamento-acqua-hl-ha')?.value;
  const acquaTot = document.getElementById('trattamento-acqua-hl-tot')?.value;
  const capacita = document.getElementById('trattamento-capacita-botte-hl')?.value;
  const prodotti = leggiProdottiTabellaTrattamento();
  const miscela = {
    superficieHa: Number.isFinite(superficie) && superficie > 0 ? superficie : null,
    ettolitriPerEttaro: acquaHa,
    ettolitriTotali: acquaTot,
    capacitaBotteHl: capacita,
    prodotti
  };
  return scriviRiepilogoMiscelaNelNodo(host, miscela, { superficieHa: miscela.superficieHa });
}

export function collegaRiepilogoFormTrattamento() {
  if (typeof document === 'undefined') return;
  const form = document.getElementById('form-trattamento');
  if (!form || form.dataset.riepilogoBotte === '1') return;
  form.dataset.riepilogoBotte = '1';
  const aggiorna = () => aggiornaRiepilogoFormTrattamento();
  form.addEventListener('input', aggiorna);
  form.addEventListener('change', aggiorna);
  aggiorna();
}

export function capacitaBotteHlDalFormTrattamento() {
  if (typeof document === 'undefined') return null;
  const raw = document.getElementById('trattamento-capacita-botte-hl')?.value;
  const n = raw != null && String(raw).trim() !== '' ? parseFloat(String(raw).replace(',', '.')) : null;
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function scriviCapacitaBotteNelFormTrattamento(valore) {
  if (typeof document === 'undefined') return;
  const campo = document.getElementById('trattamento-capacita-botte-hl');
  if (!campo) return;
  campo.value = valore != null && valore !== '' ? valore : '';
}

/** Capacità dal record, dalla miscela del lavoro, oppure dall'attrezzo in anagrafica. */
export async function capacitaBotteHlPerAperturaTrattamento(trattamento, lavoro) {
  const diretta = capacitaBotteHlDaFonte(trattamento)
    || capacitaBotteHlDaFonte(lavoro && lavoro.miscelaPrevista);
  if (diretta) return diretta;
  const attrezzoId = lavoro && lavoro.attrezzoId;
  if (!attrezzoId) return null;
  try {
    const { getMacchina } = await import('../../modules/parco-macchine/services/macchine-service.js');
    return capacitaBotteHlDaFonte(await getMacchina(attrezzoId));
  } catch (_) {
    return null;
  }
}

export function scriviRiepilogoMiscelaNelNodo(nodo, miscela, opzioni = {}) {
  if (!nodo) return '';
  const html = htmlRiepilogoMiscela(miscela, opzioni);
  nodo.innerHTML = html;
  return html;
}

/** Testo piano, per anteprime e test. */
export function testoRiepilogoMiscela(miscela, superficieHa) {
  const html = htmlRiepilogoMiscela(miscela, { superficieHa });
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

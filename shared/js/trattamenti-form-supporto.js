/**
 * Helper condivisi dei form trattamento/concimazione.
 * Funzioni pure o DOM mirate: niente Firestore e niente eccezioni per una sola pagina.
 * @module shared/js/trattamenti-form-supporto
 */

import { eUnitaAPezzi, unitaBreveDose, unitaVisibile } from './registro-trattamenti.js';

function testo(value) {
  return String(value == null ? '' : value).trim();
}

/**
 * Gruppo Operatore visibile se Manodopera è attivo, oppure il record ha già un operatore,
 * oppure il trattamento nasce da un lavoro. Il messaggio del proprietario solo nell'ultimo caso negativo.
 * @param {{ manodoperaAttiva?: boolean, operatore?: unknown, lavoroId?: unknown }} input
 * @returns {boolean}
 */
export function mostraOperatoreNelFormTrattamento(input = {}) {
  if (input.manodoperaAttiva === true) return true;
  if (testo(input.operatore)) return true;
  if (testo(input.lavoroId)) return true;
  return false;
}

/**
 * In salvataggio non azzerare l'operatore se il gruppo è nascosto e il record ne aveva uno.
 * @param {{ gruppoVisibile?: boolean, valoreForm?: unknown, operatoreEsistente?: unknown }} input
 * @returns {string}
 */
export function operatoreDaSalvareTrattamento(input = {}) {
  if (input.gruppoVisibile) return testo(input.valoreForm);
  return testo(input.operatoreEsistente);
}

/**
 * Verifica Manodopera in un try/catch proprio. Se torna false e il tenant non è ancora in cache, riprova una volta.
 * @param {{
 *   hasModuleAccess: (nome: string) => Promise<boolean>,
 *   getCurrentTenant?: () => Promise<object|null>,
 *   getCurrentTenantId?: () => string|null,
 *   attesaMs?: number
 * }} api
 * @returns {Promise<boolean>}
 */
export async function leggiManodoperaAttiva(api = {}) {
  const hasModuleAccess = api.hasModuleAccess;
  if (typeof hasModuleAccess !== 'function') return false;
  const prova = async () => {
    try {
      return !!(await hasModuleAccess('manodopera'));
    } catch (_) {
      return false;
    }
  };
  let attivo = await prova();
  if (attivo) return true;
  let tenant = null;
  if (typeof api.getCurrentTenant === 'function') {
    try {
      tenant = await api.getCurrentTenant();
    } catch (_) {
      tenant = null;
    }
  }
  const tenantId = typeof api.getCurrentTenantId === 'function' ? api.getCurrentTenantId() : null;
  if (!tenant && tenantId) {
    const attesa = Number(api.attesaMs);
    await new Promise((resolve) => setTimeout(resolve, Number.isFinite(attesa) ? attesa : 250));
    attivo = await prova();
  }
  return attivo;
}

/**
 * Applica visibilità gruppo Operatore / messaggio proprietario.
 * @param {ParentNode|Document} root
 * @param {{ manodoperaAttiva?: boolean, operatore?: unknown, lavoroId?: unknown }} input
 * @returns {boolean} true se il gruppo Operatore è visibile
 */
export function applicaVisibilitaOperatoreForm(root, input = {}) {
  const doc = root && root.getElementById ? root : (typeof document !== 'undefined' ? document : null);
  if (!doc) return false;
  const visibile = mostraOperatoreNelFormTrattamento(input);
  const gruppo = doc.getElementById('trattamento-operatore-group');
  const messaggio = doc.getElementById('trattamento-proprietario-message');
  if (gruppo) gruppo.style.display = visibile ? 'block' : 'none';
  if (messaggio) messaggio.style.display = visibile ? 'none' : 'block';
  return visibile;
}

/**
 * Cella unità: span con forma breve e selettore preselezionato.
 * @param {number|string} idx
 * @param {unknown} unitaRiga
 * @returns {string}
 */
export function htmlCellaUnitaDose(idx, unitaRiga) {
  const breve = unitaBreveDose(unitaRiga);
  const visibile = unitaVisibile(unitaRiga) || '—';
  const sel = (valore) => (breve === valore ? ' selected' : '');
  const attrPezzi = eUnitaAPezzi(unitaRiga) && breve
    ? ' data-unita-etichetta="' + breve.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"'
    : '';
  return '<span class="prodotto-unita" data-idx="' + idx + '"' + attrPezzi + '>' + visibile.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</span>'
    + '<select class="prodotto-unita-scelta" data-idx="' + idx + '" hidden aria-label="Unità della dose">'
    + '<option value="">Unità</option>'
    + '<option value="kg"' + sel('kg') + '>kg</option>'
    + '<option value="L"' + sel('L') + '>L</option>'
    + '<option value="g"' + sel('g') + '>g</option>'
    + '<option value="ml"' + sel('ml') + '>ml</option>'
    + '<option value="trappole"' + sel('trappole') + '>trappole per ettaro</option>'
    + '<option value="erogatori"' + sel('erogatori') + '>diffusori per ettaro</option>'
    + '</select>';
}

/**
 * In ricalcolo tiene l'unità a pezzi presa dall'etichetta; altrimenti quella di magazzino.
 * @param {Element|null} span
 * @param {unknown} unitaMagazzino
 * @param {string} [vuoto]
 */
export function aggiornaTestoUnitaCella(span, unitaMagazzino, vuoto = '-') {
  if (!span) return;
  const etichetta = span.getAttribute('data-unita-etichetta') || '';
  if (eUnitaAPezzi(etichetta) || eUnitaAPezzi(span.textContent)) {
    const breve = unitaBreveDose(etichetta) || unitaBreveDose(span.textContent);
    span.textContent = unitaVisibile(breve) || span.textContent;
    if (breve) span.setAttribute('data-unita-etichetta', breve);
    return;
  }
  span.removeAttribute('data-unita-etichetta');
  const magazzino = String(unitaMagazzino == null ? '' : unitaMagazzino).trim();
  span.textContent = magazzino || vuoto;
}

/**
 * Seleziona l'impianto nel form. Se manca in tendina (archiviato o filtrato), aggiunge l'opzione.
 * @param {HTMLSelectElement|null} selectEl
 * @param {unknown} colturaId
 * @param {unknown} etichetta
 */
export function selezionaImpiantoNelForm(selectEl, colturaId, etichetta) {
  if (!selectEl || !colturaId) return;
  const id = String(colturaId);
  const presente = Array.from(selectEl.options || []).some((opt) => opt.value === id);
  if (!presente) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = testo(etichetta) || id;
    selectEl.appendChild(opt);
  }
  selectEl.value = id;
}

/**
 * Se dalle ore non esce nessuna macchina, usa quelle assegnate al lavoro.
 * @param {Array<{ tipo?: string, nome?: string, ore?: number|string }>} macchineDaOre
 * @param {{ macchinaId?: unknown, attrezzoId?: unknown }|null} lavoro
 * @param {{ oreMacchina?: number, oreLavorate?: number, nomeMacchina?: string, nomeAttrezzo?: string }} [extra]
 * @returns {Array<{ tipo: string, nome: string, ore: number|string }>}
 */
export function macchinePrefillDaLavoro(macchineDaOre, lavoro, extra = {}) {
  const gia = Array.isArray(macchineDaOre) ? macchineDaOre.filter(Boolean) : [];
  if (gia.length) return gia;
  if (!lavoro) return [];
  const oreMac = Number(extra.oreMacchina);
  const oreLav = Number(extra.oreLavorate);
  const ore = oreMac > 0 ? oreMac : (oreLav > 0 ? oreLav : '-');
  const out = [];
  const macchinaId = testo(lavoro.macchinaId);
  const attrezzoId = testo(lavoro.attrezzoId);
  if (macchinaId) {
    out.push({ tipo: 'Trattore', nome: testo(extra.nomeMacchina) || 'Trattore', ore });
  }
  if (attrezzoId) {
    out.push({ tipo: 'Attrezzo', nome: testo(extra.nomeAttrezzo) || 'Attrezzo', ore });
  }
  return out;
}

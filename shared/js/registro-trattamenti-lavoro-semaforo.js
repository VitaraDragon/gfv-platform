/**
 * Banner e pallini del semaforo nel modale lavoro. Nessuna valutazione propria:
 * legge il form e chiama il motore puro.
 * @module shared/js/registro-trattamenti-lavoro-semaforo
 */

import { preparaEtichetta } from './registro-trattamenti-etichetta.js';
import {
  caricaPacchettoPerRighe,
  dataGiorno,
  htmlBannerConformita,
  htmlSemaforoConformita,
  legamiScheda,
  notaDoseEtichettaDaEsito
} from './registro-trattamenti-conformita.js';
import {
  componiMiscelaDalForm,
  elMiscela,
  idMiscela,
  tipoLavoroETrattamento,
  tipoLavoroConMiscela,
  tipoLavoroMostraProdotti,
  aggiornaAnteprimaMiscelaDalForm
} from './registro-trattamenti-lavoro.js';
import { testoDoseDaEtichetta, valutaTrattamentoPianificato } from './semaforo-etichetta-pianificazione.js';
import { NOTA_PASSAGGIO_NON_REGISTRATO } from './registro-trattamenti.js';
import { htmlRiferimentiEtichettaRiga } from './registro-trattamenti-form.js';
import { moduloTrattamentiAttivoNota } from './modulo-trattamenti-gate.js';

let bannerSeq = 0;
let letturaSeq = 0;
let leggiContestoRegistrato = null;
let timerSemaforo = null;
let cacheSemaforo = null;
let attesaSemaforoMs = 400;
function campiCheNonRicalcolano() {
  return new Set([idMiscela('nomeEntita'), idMiscela('note')].filter(Boolean));
}

function dataCampoSemaforo() {
  return elMiscela('data')?.value || '';
}

function chiaveCacheSemaforo() {
  const terreno = elMiscela('terreno')?.value || '';
  return terreno + '|' + dataCampoSemaforo();
}

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function nomeTipoLavoro() {
  const sel = elMiscela('tipoLavoro');
  if (!sel || sel.selectedIndex < 0) return '';
  return sel.options[sel.selectedIndex].text || sel.value || '';
}

function chiaveGiornoNota(value) {
  const giorno = dataGiorno(value);
  if (!giorno) return '';
  const mm = String(giorno.getMonth() + 1).padStart(2, '0');
  const gg = String(giorno.getDate()).padStart(2, '0');
  return giorno.getFullYear() + '-' + mm + '-' + gg;
}

function giornoPrimaNota(value) {
  const giorno = dataGiorno(value);
  if (!giorno) return null;
  const out = new Date(giorno.getFullYear(), giorno.getMonth(), giorno.getDate());
  out.setDate(out.getDate() - 1);
  return out;
}

function passaggioRegistratoIlGiorno(passaggio, chiave, lavoroId) {
  if (!passaggio || passaggio.pianificato === true) return false;
  const stato = String(passaggio.stato || '').toLowerCase();
  if (stato === 'annullato' || stato === 'eliminato' || stato === 'da_completare') return false;
  if (lavoroId && passaggio.lavoroId && String(passaggio.lavoroId) === String(lavoroId)) return false;
  return chiaveGiornoNota(passaggio.data) === chiave;
}

/**
 * Nota non bloccante. Visibile su un lavoro di trattamento quando il passaggio
 * del giorno prima della data scelta non è nel registro, oppure quando il lavoro
 * stesso è di ieri e non è completato. Resta visibile anche se il banner è nascosto.
 */
export function mostraNotaPassaggioNonRegistrato({
  eTrattamento,
  dataLavoro,
  precedenti,
  oggi,
  lavoroId,
  lavoroCompletato
} = {}) {
  if (!eTrattamento) return false;
  const oggiG = dataGiorno(oggi) || dataGiorno(new Date());
  const data = dataGiorno(dataLavoro);
  if (data && oggiG && chiaveGiornoNota(data) === chiaveGiornoNota(giornoPrimaNota(oggiG)) && !lavoroCompletato) {
    return true;
  }
  const riferimento = data || oggiG;
  if (!riferimento) return true;
  const chiave = chiaveGiornoNota(giornoPrimaNota(riferimento));
  const coperto = (Array.isArray(precedenti) ? precedenti : []).some((p) => (
    passaggioRegistratoIlGiorno(p, chiave, lavoroId)
  ));
  return !coperto;
}

function lavoroCompletatoNelForm() {
  const stato = String(elMiscela('stato')?.value || '').toLowerCase();
  return stato === 'completato' || stato === 'completato_da_approvare';
}

function scriviNotaPassaggio(visibile) {
  const nota = elMiscela('notaPassaggio');
  if (!nota) return;
  if (!visibile) {
    nota.hidden = true;
    nota.textContent = '';
    return;
  }
  nota.hidden = false;
  nota.style.color = '#664d03';
  nota.style.background = '#fff3cd';
  nota.style.padding = '8px 10px';
  nota.style.borderRadius = '6px';
  nota.style.margin = '8px 0';
  nota.textContent = NOTA_PASSAGGIO_NON_REGISTRATO;
}

function scriviNotaDaContesto(ctx) {
  scriviNotaPassaggio(mostraNotaPassaggioNonRegistrato({
    eTrattamento: tipoLavoroETrattamento(nomeTipoLavoro()),
    dataLavoro: dataCampoSemaforo() || (ctx && ctx.data) || '',
    precedenti: (ctx && ctx.precedenti) || [],
    oggi: (ctx && ctx.oggi) || new Date(),
    lavoroId: elMiscela('idEntita')?.value || (ctx && ctx.lavoroId) || '',
    lavoroCompletato: lavoroCompletatoNelForm()
  }));
}

function nascondiBanner() {
  const banner = elMiscela('semaforoBanner');
  if (!banner) return;
  banner.hidden = true;
  banner.innerHTML = '';
  const principale = elMiscela('semaforoRiga');
  if (principale) principale.innerHTML = '';
  const dose = elMiscela('doseEtichetta');
  if (dose) dose.textContent = '';
  document.querySelectorAll('#' + idMiscela('tbody') + ' .lavoro-semaforo-pallino, #' + idMiscela('tbody') + ' .lavoro-dose-etichetta-extra, #' + idMiscela('tbody') + ' .lavoro-etichetta-meta-extra').forEach((el) => {
    el.innerHTML = '';
    el.textContent = '';
  });
}

function scriviSuggerimentoAvversita(select, lista) {
  if (!select) return;
  const dopo = select.nextElementSibling;
  const nota = dopo && dopo.classList && dopo.classList.contains('lavoro-avversita-suggerita') ? dopo : null;
  const pianificata = String(select.getAttribute('data-avversita') || '').trim();
  const mostra = !String(select.value || '').trim() && pianificata && lista.length > 1;
  if (!mostra) {
    if (nota) nota.remove();
    return;
  }
  const el = nota || document.createElement('p');
  el.className = 'lavoro-avversita-suggerita';
  el.textContent = 'In pianificazione: ' + pianificata;
  if (!nota) select.insertAdjacentElement('afterend', el);
}

function voceAvversitaCorrisponde(lista, richiesta) {
  const gia = String(richiesta || '').trim();
  if (!gia) return null;
  return (lista || []).find((voce) => voce.testo === gia || voce.chiave === gia) || null;
}

/**
 * Riempie la tendina e ripristina la scelta già salvata (`value` o `data-avversita`
 * da miscelaPrevista), così in Modifica non serve riscegliere l'avversità.
 */
function datalistPerCampoAvversita(campo) {
  if (!campo) return null;
  const listId = campo.getAttribute('list');
  if (listId) {
    let dl = document.getElementById(listId);
    if (!dl && campo.parentNode) {
      dl = document.createElement('datalist');
      dl.id = listId;
      campo.parentNode.appendChild(dl);
    }
    return dl;
  }
  let dl = campo.nextElementSibling;
  if (dl && dl.tagName === 'DATALIST') return dl;
  dl = document.createElement('datalist');
  const id = (campo.id || 'avversita') + '-list';
  dl.id = id;
  campo.setAttribute('list', id);
  if (campo.parentNode) campo.parentNode.appendChild(dl);
  return dl;
}

export function riempiTendinaAvversita(campo, scheda, coltura, vocabolario) {
  if (!campo) return;
  const vista = preparaEtichetta({
    scheda,
    coltura: coltura || '',
    vocabolario
  });
  const lista = (vista && vista.avversita) || [];
  const chiave = (coltura || '') + '|' + lista.map((voce) => voce.chiave).join('|');
  const gia = String(campo.value || '').trim()
    || String(campo.getAttribute('data-avversita') || '').trim();
  if (campo.tagName === 'SELECT') {
    if (campo.dataset.chiave !== chiave) {
      let html = '<option value="">— da scegliere —</option>' + lista.map((voce) => (
        '<option value="' + esc(voce.testo) + '">' + esc(voce.testo) + '</option>'
      )).join('');
      if (gia && !voceAvversitaCorrisponde(lista, gia)) {
        html += '<option value="' + esc(gia) + '">' + esc(gia) + '</option>';
      }
      campo.innerHTML = html;
      campo.dataset.chiave = chiave;
    }
  } else {
    const dl = datalistPerCampoAvversita(campo);
    if (dl && campo.dataset.chiave !== chiave) {
      dl.innerHTML = lista.map((voce) => (
        '<option value="' + esc(voce.testo) + '"></option>'
      )).join('');
      campo.dataset.chiave = chiave;
    }
    campo.readOnly = false;
    campo.disabled = false;
  }
  if (!String(campo.value || '').trim()) {
    const corrisponde = voceAvversitaCorrisponde(lista, gia);
    if (corrisponde) campo.value = corrisponde.testo;
    else if (gia) campo.value = gia;
    else if (lista.length === 1) campo.value = lista[0].testo;
    else campo.value = '';
  }
  if (String(campo.value || '').trim()) {
    campo.setAttribute('data-avversita', campo.value);
  }
  scriviSuggerimentoAvversita(campo, lista);
}

/** Con la dose vuota mostra «In etichetta: …» dalla riga trovata dal controllo. */
function scriviDose(el, scheda, coltura, avversita, dose, esito) {
  if (!el) return;
  const vuota = dose == null || String(dose).trim() === '';
  const nota = vuota ? notaDoseEtichettaDaEsito(esito) : '';
  el.textContent = nota || testoDoseDaEtichetta(scheda, coltura, avversita, dose);
}

function doseDaRigaMiscela(riga) {
  if (!riga) return null;
  if (riga.dosePerEttaro != null) return riga.dosePerEttaro;
  if (riga.dosaggio != null) return riga.dosaggio;
  return null;
}

/** Toglie il risultato vecchio e mostra «in controllo…» finché arriva il nuovo. */
function mostraSemaforoInControllo() {
  const banner = elMiscela('semaforoBanner');
  if (banner) {
    banner.hidden = false;
    banner.innerHTML = '<p class="gfv-semaforo-banner-titolo" style="margin:0;padding:8px 10px;color:#555;">In controllo…</p>';
  }
  const principale = elMiscela('semaforoRiga');
  if (principale) principale.innerHTML = '';
  document.querySelectorAll('#' + idMiscela('tbody') + ' .lavoro-semaforo-pallino').forEach((el) => {
    el.innerHTML = '';
  });
}

/**
 * Ricalcola banner, pallini, tendine avversità e testo «Da etichetta».
 * Una risposta vecchia non sovrascrive una più nuova.
 */
export async function aggiornaSemaforoPianificazione(ctx = {}) {
  const seq = ++bannerSeq;
  const banner = elMiscela('semaforoBanner');
  if (!tipoLavoroETrattamento(nomeTipoLavoro())) {
    nascondiBanner();
    scriviNotaPassaggio(false);
    return null;
  }
  scriviNotaDaContesto(ctx);
  const terreno = (ctx.terreni || []).find((t) => t && t.id === (elMiscela('terreno')?.value || ctx.terrenoId));
  const { superficieComeScarico } = await import('./quantita-come-scarico.js');
  const ettari = superficieComeScarico(ctx.lavoro || null, terreno);
  const miscela = componiMiscelaDalForm(Number.isFinite(ettari) ? ettari : null, ctx.attrezzo || null);
  const anagrafica = Array.isArray(ctx.prodotti) ? ctx.prodotti : [];
  const anagraficaDi = (riga) => anagrafica.find((prodotto) => prodotto && riga && prodotto.id === riga.prodottoId) || null;
  let pacchetto = { schede: new Map(), vocabolario: null, indice: { prodotti: [] } };
  try {
    pacchetto = await caricaPacchettoPerRighe(miscela.prodotti || [], anagraficaDi);
  } catch (err) {
    pacchetto = { schede: new Map(), vocabolario: null, indice: { prodotti: [] } };
  }
  if (seq !== bannerSeq) return null;
  const legami = legamiScheda(pacchetto, anagraficaDi);
  const coltura = ctx.specie || '';
  const nomeLibero = elMiscela('nome')?.value?.trim() || '';
  const idProdotto = elMiscela('prodotto')?.value || '';
  const haPrincipale = !!(nomeLibero || idProdotto);
  const prodottiBozza = miscela.prodotti || [];
  const selectPrincipale = elMiscela('avversita');
  riempiTendinaAvversita(
    selectPrincipale,
    haPrincipale ? legami.schedaPerRiga(prodottiBozza[0]) : null,
    coltura,
    legami.vocabolario
  );
  const extra = Array.from(document.querySelectorAll('#' + idMiscela('tbody') + ' tr[data-extra]'));
  extra.forEach((tr, index) => {
    const riga = prodottiBozza[haPrincipale ? index + 1 : index];
    riempiTendinaAvversita(
      tr.querySelector('.miscela-avversita-extra'),
      riga ? legami.schedaPerRiga(riga) : null,
      coltura,
      legami.vocabolario
    );
  });
  const miscelaValutata = componiMiscelaDalForm(Number.isFinite(ettari) ? ettari : null, ctx.attrezzo || null);
  const esito = valutaTrattamentoPianificato({
    miscela: miscelaValutata,
    data: elMiscela('data')?.value || ctx.data,
    terrenoId: elMiscela('terreno')?.value || ctx.terrenoId || null,
    specie: ctx.specie || '',
    lavoroId: elMiscela('idEntita')?.value || ctx.lavoroId || '',
    precedenti: ctx.precedenti || [],
    legami,
    oggi: ctx.oggi || new Date(),
    superficieHa: Number.isFinite(ettari) ? ettari : null
  });
  if (seq !== bannerSeq) return null;
  if (banner) {
    banner.hidden = false;
    banner.innerHTML = htmlBannerConformita(esito);
  }
  if (seq !== bannerSeq) return null;
  scriviNotaDaContesto(ctx);
  const principale = haPrincipale ? ((miscelaValutata.prodotti && miscelaValutata.prodotti[0]) || null) : null;
  const schedaPrincipale = principale ? legami.schedaPerRiga(principale) : null;
  scriviDose(
    elMiscela('doseEtichetta'),
    schedaPrincipale,
    coltura,
    selectPrincipale ? selectPrincipale.value : '',
    doseDaRigaMiscela(principale),
    principale && esito.perRiga[0] ? esito.perRiga[0].esito : null
  );
  const pallino = elMiscela('semaforoRiga');
  if (pallino) {
    pallino.innerHTML = haPrincipale && esito.perRiga[0]
      ? htmlSemaforoConformita(esito.perRiga[0].esito, { taglia: 'riga' })
      : '';
  }
  extra.forEach((tr, index) => {
    const voce = esito.perRiga[haPrincipale ? index + 1 : index];
    const select = tr.querySelector('.miscela-avversita-extra');
    const scheda = voce ? legami.schedaPerRiga(voce.riga) : null;
    scriviDose(
      tr.querySelector('.lavoro-dose-etichetta-extra'),
      scheda,
      coltura,
      select ? select.value : '',
      doseDaRigaMiscela(voce && voce.riga),
      voce ? voce.esito : null
    );
    const punto = tr.querySelector('.lavoro-semaforo-pallino');
    if (punto) punto.innerHTML = voce ? htmlSemaforoConformita(voce.esito, { taglia: 'riga' }) : '';
    const meta = tr.querySelector('.lavoro-etichetta-meta-extra');
    if (meta) {
      meta.innerHTML = htmlRiferimentiEtichettaRiga({
        scheda,
        coltura,
        avversita: select ? select.value : '',
        vocabolario: legami.vocabolario
      });
    }
  });
  return esito;
}

export function azzeraCacheSemaforoPianificazione() {
  cacheSemaforo = null;
}

export function chiudiSemaforoPianificazione() {
  if (timerSemaforo) clearTimeout(timerSemaforo);
  timerSemaforo = null;
  cacheSemaforo = null;
  bannerSeq += 1;
  letturaSeq += 1;
  nascondiBanner();
  scriviNotaPassaggio(false);
}

function eseguiLetturaSemaforo() {
  if (!tipoLavoroETrattamento(nomeTipoLavoro())) {
    nascondiBanner();
    scriviNotaPassaggio(false);
    return Promise.resolve(null);
  }
  const seq = ++letturaSeq;
  const dataAttesa = dataCampoSemaforo();
  const ancoraValida = () => seq === letturaSeq && dataCampoSemaforo() === dataAttesa;
  const applica = (ctx) => {
    if (!ancoraValida()) return null;
    return aggiornaSemaforoPianificazione(ctx || {});
  };
  const chiave = chiaveCacheSemaforo();
  if (cacheSemaforo && cacheSemaforo.chiave === chiave) {
    return Promise.resolve(applica(cacheSemaforo.valore));
  }
  const lettura = typeof leggiContestoRegistrato === 'function' ? leggiContestoRegistrato() : {};
  const atteso = lettura && typeof lettura.then === 'function' ? lettura : Promise.resolve(lettura);
  return atteso.then((ctx) => {
    if (!ancoraValida()) return null;
    if (!tipoLavoroETrattamento(nomeTipoLavoro())) return null;
    cacheSemaforo = { chiave, valore: ctx || {} };
    return applica(ctx);
  }).catch(() => null);
}

function programmaSemaforo(subito, opzioni) {
  if (!moduloTrattamentiAttivoNota(opzioni || {})) {
    if (timerSemaforo) clearTimeout(timerSemaforo);
    timerSemaforo = null;
    nascondiBanner();
    scriviNotaPassaggio(false);
    return Promise.resolve(null);
  }
  if (!tipoLavoroETrattamento(nomeTipoLavoro())) {
    if (timerSemaforo) clearTimeout(timerSemaforo);
    timerSemaforo = null;
    nascondiBanner();
    scriviNotaPassaggio(false);
    return Promise.resolve(null);
  }
  if (subito) {
    if (timerSemaforo) clearTimeout(timerSemaforo);
    timerSemaforo = null;
    mostraSemaforoInControllo();
    return eseguiLetturaSemaforo();
  }
  if (timerSemaforo) clearTimeout(timerSemaforo);
  mostraSemaforoInControllo();
  return new Promise((resolve) => {
    timerSemaforo = setTimeout(() => {
      timerSemaforo = null;
      resolve(eseguiLetturaSemaforo());
    }, attesaSemaforoMs);
  });
}

export function chiediSemaforoPianificazione(opzioni = {}) {
  return programmaSemaforo(!!(opzioni && opzioni.subito), opzioni);
}

export function collegaSemaforoPianificazione(leggiContesto, opzioni = {}) {
  leggiContestoRegistrato = leggiContesto;
  if (opzioni && opzioni.attesaMs != null) attesaSemaforoMs = opzioni.attesaMs;
  const form = elMiscela('form');
  if (!form || form.dataset.semaforoPianificazione === '1') return;
  form.dataset.semaforoPianificazione = '1';
  const suEvento = (evento) => {
    const id = evento && evento.target && evento.target.id;
    if (campiCheNonRicalcolano().has(id)) return;
    if (tipoLavoroMostraProdotti(nomeTipoLavoro())) aggiornaAnteprimaMiscelaDalForm();
    else {
      const anteprima = elMiscela('anteprima');
      if (anteprima) anteprima.textContent = '';
    }
    programmaSemaforo(false);
  };
  form.addEventListener('input', suEvento);
  form.addEventListener('change', suEvento);
  form.addEventListener('click', (evento) => {
    const nodo = evento.target;
    if (!nodo || !nodo.closest) return;
    if (nodo.closest('#' + idMiscela('btnAggiungi') + ', .miscela-togli')) programmaSemaforo(false);
  });
  aggiornaAnteprimaMiscelaDalForm();
}

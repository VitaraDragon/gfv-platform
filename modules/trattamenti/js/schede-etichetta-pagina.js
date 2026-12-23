/**
 * Gestione schede etichetta nell'hub trattamenti.
 * Si monta solo se schedeEtichettaVisibili è true. Con l'interruttore spento
 * non crea la sezione e non carica dati.
 * Mostra valori riportati in etichetta e l'avviso che fa fede l'etichetta.
 * @module modules/trattamenti/js/schede-etichetta-pagina
 */

import { schedeEtichettaVisibili } from '../../../shared/js/modulo-trattamenti-gate.js';
import { AVVISO_ETICHETTA_FA_FEDE } from '../../../shared/js/registro-trattamenti-fonte.js';
import { caricaIndiceEtichette, dataItalianaVisibile } from '../../../shared/js/registro-trattamenti-etichetta.js';
import {
  ETICHETTE_SORGENTE,
  risolviSchedaEtichetta
} from '../../../shared/js/scheda-etichetta-sorgenti.js';

export const TITOLO_SCHEDE_ETICHETTA = 'Schede etichetta';
export const ETICHETTA_CERCA_SCHEDA = 'Cerca prodotto o numero di registrazione';
export const MSG_NESSUNA_SCHEDA_TROVATA = 'Nessuna scheda trovata';

export const TESTI_SCHEDA_ETICHETTA = Object.freeze([
  TITOLO_SCHEDE_ETICHETTA,
  ETICHETTA_CERCA_SCHEDA,
  MSG_NESSUNA_SCHEDA_TROVATA,
  'Sorgente',
  'Titolare',
  'Etichetta del',
  'Valori in etichetta',
  'Dose per ettaro in etichetta',
  'Dose per ettolitro in etichetta',
  'Carenza in etichetta',
  'Intervallo in etichetta',
  'Numero massimo di trattamenti in etichetta',
  "Volume d'acqua in etichetta",
  AVVISO_ETICHETTA_FA_FEDE
]);

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(value) {
  if (value == null || value === '') return '';
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return String(n).replace('.', ',');
}

function testoIntervallo(min, max, unita) {
  const a = fmt(min);
  const b = fmt(max);
  const n = a && b && a !== b ? a + '-' + b : (a || b);
  if (!n) return '';
  return unita ? n + ' ' + unita : n;
}

function etichettaSorgente(id) {
  return ETICHETTE_SORGENTE[id] || id || '';
}

function vociDose(lista, etichetta) {
  const testi = (lista || []).map((voce) => {
    const base = testoIntervallo(voce.min, voce.max, voce.unita);
    if (!base) return '';
    return voce.condizione ? base + ' (' + voce.condizione + ')' : base;
  }).filter(Boolean);
  if (!testi.length) return '';
  return '<div><span class="schede-etichetta-voce">' + esc(etichetta) + '</span> ' + esc(testi.join('; ')) + '</div>';
}

function vociCarenza(lista) {
  const testi = (lista || []).map((voce) => {
    if (voce && voce.nonNecessario) return 'non necessaria';
    if (voce && voce.giorni != null) return fmt(voce.giorni) + ' giorni';
    return '';
  }).filter(Boolean);
  if (!testi.length) return '';
  return '<div><span class="schede-etichetta-voce">Carenza in etichetta</span> ' + esc(testi.join('; ')) + '</div>';
}

function vociIntervallo(lista) {
  const testi = (lista || []).map((voce) => testoIntervallo(voce && voce.min, voce && voce.max, 'giorni')).filter(Boolean);
  if (!testi.length) return '';
  return '<div><span class="schede-etichetta-voce">Intervallo in etichetta</span> ' + esc(testi.join('; ')) + '</div>';
}

function vociMassimo(lista) {
  const testi = (lista || []).map((voce) => {
    if (!voce || voce.numero == null) return '';
    const n = fmt(voce.numero);
    return voce.periodo ? n + ' ' + voce.periodo : n;
  }).filter(Boolean);
  if (!testi.length) return '';
  return '<div><span class="schede-etichetta-voce">Numero massimo di trattamenti in etichetta</span> ' + esc(testi.join('; ')) + '</div>';
}

function vociVolume(lista) {
  const testi = (lista || []).map((voce) => testoIntervallo(voce && voce.min, voce && voce.max, (voce && voce.unita) || 'l/ha')).filter(Boolean);
  if (!testi.length) return '';
  return '<div><span class="schede-etichetta-voce">Volume d\'acqua in etichetta</span> ' + esc(testi.join('; ')) + '</div>';
}

function htmlRigaValori(riga) {
  const corpo = [
    vociDose(riga.doseHa, 'Dose per ettaro in etichetta'),
    vociDose(riga.doseHl, 'Dose per ettolitro in etichetta'),
    vociCarenza(riga.carenza),
    vociIntervallo(riga.intervalloGiorni),
    vociMassimo(riga.maxTrattamenti),
    vociVolume(riga.volumeAcqua)
  ].join('');
  const titolo = riga.avversita || 'Senza avversità indicata';
  const epoca = riga.epoca ? '<p class="schede-etichetta-epoca">' + esc(riga.epoca) + '</p>' : '';
  return '<article class="schede-etichetta-riga"><h4>' + esc(titolo) + '</h4>' + epoca + corpo + '</article>';
}

function htmlDettaglio(scheda) {
  if (!scheda) return '';
  const gruppi = new Map();
  (scheda.righe || []).forEach((riga) => {
    const nome = riga.coltura || (riga.colture && riga.colture[0]) || 'Senza coltura';
    if (!gruppi.has(nome)) gruppi.set(nome, []);
    gruppi.get(nome).push(riga);
  });
  const blocchi = [];
  gruppi.forEach((righe, nome) => {
    blocchi.push('<section class="schede-etichetta-coltura"><h3>' + esc(nome) + '</h3>' + righe.map(htmlRigaValori).join('') + '</section>');
  });
  const titolare = String(scheda.titolare || '').trim();
  const dataEtichetta = dataItalianaVisibile(scheda.dataEtichetta || scheda.data_etichetta || '');
  return '<div class="schede-etichetta-dettaglio">'
    + '<p><strong>' + esc(scheda.nomeProdotto || '') + '</strong> · reg. ' + esc(scheda.numeroRegistrazione || '') + '</p>'
    + '<p>Sorgente: ' + esc(etichettaSorgente(scheda.sorgente)) + '</p>'
    + (titolare ? '<p>Titolare: ' + esc(titolare) + '</p>' : '')
    + (dataEtichetta ? '<p>Etichetta del: ' + esc(dataEtichetta) + '</p>' : '')
    + '<h3>Valori in etichetta</h3>'
    + (blocchi.join('') || '<p>Nessun valore strutturato per coltura.</p>')
    + '</div>';
}

function testoRicerca(value) {
  return String(value == null ? '' : value)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Nome senza maiuscole né accenti; un numero anche parziale cerca nel numero di registrazione. */
export function schedaCorrispondeRicerca(voce, query) {
  const q = testoRicerca(query);
  if (!q) return true;
  const nome = testoRicerca(voce && (voce.nomeProdotto || voce.nome_prodotto));
  if (nome.includes(q)) return true;
  const cifre = q.replace(/\s/g, '');
  if (!/^\d+$/.test(cifre)) return false;
  const numero = String((voce && (voce.numeroRegistrazione || voce.numero_registrazione)) || '').replace(/\D/g, '');
  return numero.includes(cifre);
}

/**
 * @param {{ elenco?: object[], dettaglio?: object|null, ricerca?: string }} dati
 * @returns {string}
 */
export function htmlSezioneSchede(dati) {
  const elenco = (dati && dati.elenco) || [];
  const ricerca = (dati && dati.ricerca) || '';
  let visibili = 0;
  const righe = elenco.map((voce, i) => {
    const numero = voce.numeroRegistrazione || voce.numero_registrazione || '';
    const nome = voce.nomeProdotto || voce.nome_prodotto || '';
    const sorgente = etichettaSorgente(voce.sorgente || 'opendata_ministero');
    const vede = schedaCorrispondeRicerca(voce, ricerca);
    if (vede) visibili += 1;
    return '<li data-indice-scheda="' + i + '"' + (vede ? '' : ' hidden') + '>'
      + '<button type="button" class="btn btn-secondary" data-numero-scheda="' + esc(numero) + '">'
      + esc(nome || numero) + '</button> <span class="schede-etichetta-sorgente">' + esc(sorgente) + '</span></li>';
  }).join('');
  const cerca = righe
    ? '<label class="schede-etichetta-cerca">' + esc(ETICHETTA_CERCA_SCHEDA)
      + ' <input type="search" class="schede-etichetta-cerca-input" autocomplete="off" value="' + esc(ricerca) + '"></label>'
      + '<p class="schede-etichetta-vuoto"' + (visibili ? ' hidden' : '') + '>' + esc(MSG_NESSUNA_SCHEDA_TROVATA) + '</p>'
    : '';
  return '<h2>' + esc(TITOLO_SCHEDE_ETICHETTA) + '</h2>'
    + '<p class="schede-avviso">' + esc(AVVISO_ETICHETTA_FA_FEDE) + '</p>'
    + cerca
    + (righe ? '<ul class="schede-etichetta-elenco">' + righe + '</ul>' : '<p>Nessuna scheda da mostrare.</p>')
    + htmlDettaglio(dati && dati.dettaglio);
}

/** Filtra senza ridisegnare, così la casella non perde il cursore. */
function applicaRicerca(host, elenco, ricerca) {
  let visibili = 0;
  host.querySelectorAll('[data-indice-scheda]').forEach((li) => {
    const voce = elenco[Number(li.getAttribute('data-indice-scheda'))];
    const vede = schedaCorrispondeRicerca(voce, ricerca);
    li.hidden = !vede;
    if (vede) visibili += 1;
  });
  const vuoto = host.querySelector('.schede-etichetta-vuoto');
  if (vuoto) vuoto.hidden = visibili > 0;
}

export async function elencoDaIndice(indice) {
  const prodotti = indice && Array.isArray(indice.prodotti) ? indice.prodotti : [];
  return prodotti.map((prodotto) => ({
    numeroRegistrazione: String(prodotto.numero_registrazione || prodotto.numeroRegistrazione || ''),
    nomeProdotto: String(prodotto.nome_prodotto || prodotto.nomeProdotto || ''),
    sorgente: 'opendata_ministero'
  })).filter((voce) => voce.numeroRegistrazione || voce.nomeProdotto);
}

async function caricaElencoPredefinito() {
  const indice = await caricaIndiceEtichette();
  return elencoDaIndice(indice);
}

/**
 * @param {Document} doc
 * @param {{ tenant?: object|null, now?: Date, gatingAttivo?: boolean, caricaElenco?: Function, risolvi?: Function }} [opzioni]
 * @returns {Promise<{ montata: boolean, caricato: boolean }>}
 */
export async function montaSchedeEtichetta(doc, opzioni = {}) {
  const opts = opzioni || {};
  const visibile = schedeEtichettaVisibili(opts.tenant, opts.now, opts);
  if (!visibile) return { montata: false, caricato: false };
  const rootDoc = doc || (typeof document !== 'undefined' ? document : null);
  if (!rootDoc || typeof rootDoc.getElementById !== 'function') return { montata: false, caricato: false };
  const root = rootDoc.getElementById('hub-app') || rootDoc.body;
  if (!root) return { montata: false, caricato: false };

  let host = rootDoc.getElementById('schede-etichetta');
  if (!host) {
    host = rootDoc.createElement('section');
    host.id = 'schede-etichetta';
    host.className = 'schede-etichetta';
    host.setAttribute('aria-label', TITOLO_SCHEDE_ETICHETTA);
    root.appendChild(host);
  }
  host.hidden = false;

  const carica = typeof opts.caricaElenco === 'function' ? opts.caricaElenco : caricaElencoPredefinito;
  const risolvi = typeof opts.risolvi === 'function' ? opts.risolvi : risolviSchedaEtichetta;
  const elenco = await carica();
  let dettaglio = null;
  let ricerca = '';
  const disegna = () => {
    host.innerHTML = htmlSezioneSchede({ elenco, dettaglio, ricerca });
  };
  disegna();
  if (host.dataset.schedeCollegate !== '1') {
    host.dataset.schedeCollegate = '1';
    host.addEventListener('input', (ev) => {
      const campo = ev.target;
      if (!campo || !campo.classList || !campo.classList.contains('schede-etichetta-cerca-input')) return;
      ricerca = campo.value;
      applicaRicerca(host, elenco, ricerca);
    });
    host.addEventListener('click', async (ev) => {
      const bottone = ev.target && ev.target.closest ? ev.target.closest('[data-numero-scheda]') : null;
      if (!bottone || !host.contains(bottone)) return;
      const numero = bottone.getAttribute('data-numero-scheda');
      try {
        const esito = await risolvi(numero, opts);
        if (esito && Object.prototype.hasOwnProperty.call(esito, 'scheda')) dettaglio = esito.scheda || null;
        else dettaglio = esito || null;
      } catch (err) {
        dettaglio = null;
      }
      disegna();
    });
  }
  return { montata: true, caricato: true };
}

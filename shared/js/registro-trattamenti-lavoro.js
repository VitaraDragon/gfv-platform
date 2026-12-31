/**
 * Miscela prevista sul form lavoro. Visibile solo se il tipo è un trattamento.
 * Senza Magazzino resta disponibile l'inserimento a testo libero.
 * @module shared/js/registro-trattamenti-lavoro
 */

import {
  calcolaMiscela,
  calcolaAcqua,
  arrotonda,
  numeroFinito,
  avvisoImpieghiEIntervallo,
  NOTA_REGISTRO_PRIVATO,
  confermaSpecieSalvata,
  stessoProdotto,
  messaggiUnici,
  unitaBreveDose
} from './registro-trattamenti.js';
import {
  gestisciClicMostraFrase,
  htmlCardProdottoAgganciato,
  htmlPannelloOpenData,
  valoreInputNumerico
} from './registro-trattamenti-form.js';
import { cercaProdottiSuggerimenti, cercaProdottiUnificata } from './registro-trattamenti-conformita.js';
import { colturaSchedaDaTerreno } from '../../core/config/registro-trattamenti-specie.js';
import { classificaStatoAmministrativo } from './registro-trattamenti-fonte.js';
import {
  caricaIndiceEtichette,
  caricaElencoProdottiMinistero,
  caricaColtureProdotti,
  caricaSchedaEtichetta,
  caricaVocabolarioColture,
  numeroFileEtichetta,
  preparaEtichetta,
  righePerColtura
} from './registro-trattamenti-etichetta.js';
import { categoriaColturaPerRicercaProdotti } from './coltura-terreno.js';
import { moduloTrattamentiAttivoNota } from './modulo-trattamenti-gate.js';
import { formattaQuantitaIt } from './formato-quantita.js';
import { superficieComeScarico } from './quantita-come-scarico.js';
import { capacitaBotteHlDaFonte, concentrazioneMiscela } from './carico-botte.js';
import { htmlRiepilogoMiscela, scriviRiepilogoMiscelaNelNodo, testoRiepilogoMiscela } from './riepilogo-miscela.js';

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Id predefiniti del form lavoro. Restano il default, così Gestione lavori non cambia. */
export const ID_FORM_MISCELA_LAVORO = Object.freeze({
  form: 'lavoro-form',
  section: 'lavoro-miscela-section',
  prodottiUsatiSection: 'lavoro-prodotti-usati-section',
  prodottiUsati: 'lavoro-prodotti-usati',
  prodottiUsatiHint: 'lavoro-prodotti-usati-hint',
  tipoLavoro: 'lavoro-tipo-lavoro',
  categoriaPrincipale: 'lavoro-categoria-principale',
  sottocategoria: 'lavoro-sottocategoria',
  terreno: 'lavoro-terreno',
  data: 'lavoro-data-inizio',
  stato: 'lavoro-stato',
  idEntita: 'lavoro-id',
  nomeEntita: 'lavoro-nome',
  note: 'lavoro-note',
  prodotto: 'lavoro-miscela-prodotto',
  prodottoGroup: 'lavoro-miscela-prodotto-group',
  nome: 'lavoro-miscela-nome',
  nomeLabel: 'lavoro-miscela-nome-label',
  nomeSuggerimenti: 'lavoro-miscela-nome-suggerimenti',
  avversita: 'lavoro-miscela-avversita',
  doseHa: 'lavoro-miscela-dose-ha',
  acquaHa: 'lavoro-acqua-hl-ha',
  acquaTot: 'lavoro-acqua-hl-tot',
  capacitaBotte: 'lavoro-capacita-botte-hl',
  tbody: 'tbody-miscela-lavoro',
  btnAggiungi: 'btn-miscela-aggiungi',
  btnLeggiScheda: 'btn-leggi-scheda-miscela',
  semaforoBanner: 'lavoro-semaforo-banner',
  semaforoRiga: 'lavoro-semaforo-riga',
  doseEtichetta: 'lavoro-dose-etichetta',
  schedaEsito: 'lavoro-scheda-esito',
  anteprima: 'lavoro-miscela-anteprima',
  registroAvviso: 'lavoro-registro-avviso',
  nota: 'lavoro-miscela-nota',
  prodottiErrore: 'lavoro-miscela-prodotti-errore',
  acquaNota: 'lavoro-acqua-nota-etichetta',
  notaPassaggio: 'lavoro-nota-passaggio',
  stateKey: 'lavoriState'
});

/** Stessa miscela nel Diario attività, con prefisso attivita-. */
export const ID_FORM_MISCELA_ATTIVITA = Object.freeze({
  form: 'attivita-form',
  section: 'attivita-miscela-section',
  prodottiUsatiSection: '',
  prodottiUsati: '',
  prodottiUsatiHint: '',
  tipoLavoro: 'attivita-tipo-lavoro-gerarchico',
  categoriaPrincipale: 'attivita-categoria-principale',
  sottocategoria: 'attivita-sottocategoria',
  terreno: 'attivita-terreno',
  data: 'attivita-data',
  stato: '',
  idEntita: '',
  nomeEntita: '',
  note: 'attivita-note',
  prodotto: 'attivita-miscela-prodotto',
  prodottoGroup: 'attivita-miscela-prodotto-group',
  nome: 'attivita-miscela-nome',
  nomeLabel: 'attivita-miscela-nome-label',
  nomeSuggerimenti: 'attivita-miscela-nome-suggerimenti',
  avversita: 'attivita-miscela-avversita',
  doseHa: 'attivita-miscela-dose-ha',
  acquaHa: 'attivita-acqua-hl-ha',
  acquaTot: 'attivita-acqua-hl-tot',
  capacitaBotte: 'attivita-capacita-botte-hl',
  tbody: 'tbody-miscela-attivita',
  btnAggiungi: 'btn-attivita-miscela-aggiungi',
  btnLeggiScheda: 'btn-attivita-leggi-scheda-miscela',
  semaforoBanner: 'attivita-semaforo-banner',
  semaforoRiga: 'attivita-semaforo-riga',
  doseEtichetta: 'attivita-dose-etichetta',
  schedaEsito: 'attivita-scheda-esito',
  anteprima: 'attivita-miscela-anteprima',
  registroAvviso: 'attivita-registro-avviso',
  nota: 'attivita-miscela-nota',
  prodottiErrore: 'attivita-miscela-prodotti-errore',
  acquaNota: 'attivita-acqua-nota-etichetta',
  notaPassaggio: 'attivita-nota-passaggio',
  stateKey: 'attivitaState'
});

let idsFormMiscela = { ...ID_FORM_MISCELA_LAVORO };

/**
 * Sceglie gli id del form miscela. Senza argomento torna a Gestione lavori.
 * @param {object|null} [ids]
 */
export function usaFormMiscela(ids) {
  idsFormMiscela = ids
    ? Object.assign({}, ID_FORM_MISCELA_LAVORO, ids)
    : { ...ID_FORM_MISCELA_LAVORO };
  return idsFormMiscela;
}

export function idsFormMiscelaCorrenti() {
  return idsFormMiscela;
}

/** Svuota testo e stato visibile degli avvisi di registro del form corrente e del Diario. */
export function azzeraAvvisoRegistroForm() {
  const ids = [
    'lavoro-registro-avviso',
    'attivita-registro-avviso',
    idsFormMiscela && idsFormMiscela.registroAvviso
  ];
  ids.forEach((id) => {
    if (!id) return;
    const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
    if (!el) return;
    el.textContent = '';
    el.hidden = false;
  });
}

export function mostraAvvisoRegistroForm(avvisi) {
  const elId = (idsFormMiscela && idsFormMiscela.registroAvviso) || 'lavoro-registro-avviso';
  const el = typeof document !== 'undefined' ? document.getElementById(elId) : null;
  if (!el) return;
  const testi = Array.isArray(avvisi) ? avvisi.filter(Boolean) : [];
  el.textContent = testi.join(' ');
}

export function idMiscela(chiave) {
  const valore = idsFormMiscela[chiave];
  return valore == null ? '' : String(valore);
}

export function elMiscela(chiave) {
  const id = idMiscela(chiave);
  if (!id || typeof document === 'undefined') return null;
  return document.getElementById(id);
}

function statoFormMiscela(state) {
  if (state) return state;
  const chiave = idMiscela('stateKey') || 'lavoriState';
  return (typeof window !== 'undefined' ? window[chiave] : null) || {};
}

/**
 * Coltura per etichetta, dose e acqua. Se il form ha un risolutore (Diario),
 * usa la stessa catena dei lavori; altrimenti resta la coltura scritta sul terreno.
 */
export async function colturaMiscelaDalForm(state) {
  const risolvi = idsFormMiscela.risolviColtura;
  if (typeof risolvi === 'function') {
    const valore = await risolvi(state);
    return valore ? String(valore).trim() : '';
  }
  const terreno = terrenoLavoroDalForm(state);
  const daScheda = terreno ? colturaSchedaDaTerreno(terreno) : null;
  if (daScheda) return daScheda;
  return colturaTerrenoLavoroDalForm(state);
}

/**
 * Garantisce un'opzione nella select e la seleziona.
 * Serve in Modifica: prodotto/avversità salvati si vedono subito, senza aspettare
 * magazzino o etichetta.
 * @param {HTMLSelectElement|null|undefined} select
 * @param {string} value
 * @param {string} [label]
 */
export function assicuratiOpzioneSelect(select, value, label) {
  if (!select || value == null) return;
  const v = String(value).trim();
  if (!v) return;
  const esiste = Array.from(select.options || []).some((opt) => String(opt.value || '') === v);
  if (!esiste) {
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = label != null && String(label).trim() ? String(label).trim() : v;
    select.appendChild(opt);
  }
  select.value = v;
}

const PAROLE_TIPO_TRATTAMENTO = [
  'trattament',
  'insetticida',
  'anticrittogamico',
  'fungicida',
  'acaricida',
  'diserbo',
  'erbicida',
  'post-raccolta',
  'post raccolta',
  'postraccolta',
  'concia'
];

const PAROLE_LAVORO_MECCANICO_FISICO = [
  'meccanic',
  'pirodiserbo',
  'sarchiat',
  'fresat',
  'trinciat',
  'sfalcio'
];

function testoNomeECategoria(nome, extra) {
  const n = String(nome || '').toLowerCase();
  const cat = testoCategoriaLavoro(extra);
  return (n + ' ' + cat).trim();
}

/** Concimazione, fertirrigazione, spandimento: anche se il nome dice «meccanica». */
export function tipoLavoroHaProdottiConcime(nome, extra) {
  const testo = testoNomeECategoria(nome, extra);
  if (!testo) return false;
  return testo.includes('concim')
    || testo.includes('fertirrig')
    || testo.includes('letam')
    || testo.includes('liquam')
    || (testo.includes('spand') && (testo.includes('letam') || testo.includes('liquam') || testo.includes('concim') || testo.includes('organ')));
}

/**
 * Semina o trapianto (anche meccanici). Non usa la sottostringa «semin»,
 * così «Seminativo» non diventa una semina.
 * @param {string} [nome]
 * @param {object|string} [extra]
 * @returns {boolean}
 */
export function tipoLavoroESeminaOTrapianto(nome, extra) {
  const n = String(nome || '').toLowerCase();
  if (/\b(semina|semine|trapianto|trapianti)\b/.test(n)) return true;
  const extraObj = extra && typeof extra === 'object' ? extra : null;
  const codici = [
    extraObj && extraObj.categoria,
    extraObj && extraObj.categoriaId,
    extraObj && extraObj.sottocategoria,
    typeof extra === 'string' ? extra : ''
  ].map((v) => String(v || '').toLowerCase());
  return codici.some((c) => c === 'semina' || c === 'semina_piantagione' || c.startsWith('semina_piantagione'));
}

/** Seme facoltativo: stesso flusso semplice per semine e trapianti, anche meccanici. */
export function tipoLavoroConSeme(nome, extra) {
  return tipoLavoroESeminaOTrapianto(nome, extra);
}

/** Sezione prodotti: miscela di trattamento/concime oppure seme facoltativo. */
export function tipoLavoroMostraProdotti(nome, extra) {
  return tipoLavoroConMiscela(nome, extra) || tipoLavoroConSeme(nome, extra);
}

/**
 * Lavoro meccanico o fisico (diserbo meccanico, sfalcio, sarchiatura…).
 * Non è un trattamento con miscela, salvo prodotti già inseriti.
 * Concimazioni e semine meccaniche non sono lavori meccanici «puri».
 * @param {string} [nome]
 * @param {object|string} [extra]
 * @returns {boolean}
 */
export function tipoLavoroMeccanicoOFisico(nome, extra) {
  const n = String(nome || '').toLowerCase();
  const cat = testoCategoriaLavoro(extra);
  const testo = (n + ' ' + cat).trim();
  if (!testo) return false;
  if (tipoLavoroHaProdottiConcime(nome, extra)) return false;
  if (tipoLavoroESeminaOTrapianto(nome, extra)) return false;
  if (!PAROLE_LAVORO_MECCANICO_FISICO.some((p) => testo.includes(p))) return false;
  // Trattamento fitosanitario con macchina (es. Anticrittogamico Meccanico) resta un trattamento.
  const eTrattamentoFito = PAROLE_TIPO_TRATTAMENTO.some((p) => {
    if (p === 'diserbo' || p === 'erbicida') return false;
    return testo.includes(p);
  });
  if (eTrattamentoFito && !testo.includes('diserbo') && !testo.includes('erbicida') && !testo.includes('pirodiserbo')) {
    return false;
  }
  return true;
}

/** Vera se il tipo di lavoro è un trattamento fitosanitario (anche senza la parola «trattamento»). */
export function tipoLavoroETrattamento(nome) {
  const n = String(nome || '').toLowerCase();
  if (!n) return false;
  if (tipoLavoroMeccanicoOFisico(n)) return false;
  return PAROLE_TIPO_TRATTAMENTO.some((p) => n.includes(p));
}

/** Vera se il tipo di lavoro è una concimazione (organica, minerale, fogliare…). */
export function tipoLavoroEConcimazione(nome) {
  const n = String(nome || '').toLowerCase();
  if (!n) return false;
  return n.includes('concim');
}

const PAROLE_TIPO_CON_PRODOTTI = [
  'concim',
  'fertirrig',
  'spand',
  'letam',
  'liquam'
];

const CATEGORIE_CON_PRODOTTI = new Set([
  'trattamenti',
  'concimazione',
  'diserbo'
]);

function testoCategoriaLavoro(extra) {
  if (extra == null) return '';
  if (typeof extra === 'string') return extra;
  if (typeof extra !== 'object') return '';
  return [
    extra.categoria,
    extra.categoriaId,
    extra.categoriaRegistro,
    extra.categoriaNome,
    extra.categoriaLavoro,
    extra.categoriaLavoroNome,
    extra.sottocategoria,
    extra.sottocategoriaNome
  ].map((v) => String(v || '').toLowerCase()).join(' ');
}

function lavoroHaProdottiMiscela(extra) {
  const prodotti = extra && extra.miscelaPrevista && extra.miscelaPrevista.prodotti;
  return Array.isArray(prodotti) && prodotti.length > 0;
}

/**
 * Trattamento, concimazione, fertirrigazione, spandimento, semina/trapianto
 * o qualsiasi lavoro/attività con prodotti in miscela (anche tipi creati in azienda).
 * @param {string} [nome]
 * @param {object|string} [extra] lavoro/attività, oppure nome categoria
 * @returns {boolean}
 */
export function tipoLavoroConMiscela(nome, extra) {
  if (lavoroHaProdottiMiscela(extra) || lavoroHaProdottiMiscela(nome)) return true;
  if (tipoLavoroMeccanicoOFisico(nome, extra)) return false;
  const n = String(nome || '').toLowerCase();
  if (n && PAROLE_TIPO_TRATTAMENTO.some((p) => n.includes(p))) return true;
  if (n && PAROLE_TIPO_CON_PRODOTTI.some((p) => n.includes(p))) return true;
  const cat = testoCategoriaLavoro(extra);
  if (cat) {
    const tokens = cat.split(/[^a-z0-9_]+/).filter(Boolean);
    for (const chiave of CATEGORIE_CON_PRODOTTI) {
      if (tokens.includes(chiave) || cat.split(/\s+/).includes(chiave)) return true;
    }
    if (PAROLE_TIPO_CON_PRODOTTI.some((p) => cat.includes(p))) return true;
    if (PAROLE_TIPO_TRATTAMENTO.some((p) => cat.includes(p))) return true;
  }
  return false;
}

/** Chiave per confrontare tipi lavoro: minuscole, senza accenti né spazi. */
export function chiaveNomeTipoLavoro(nome) {
  let s = String(nome == null ? '' : nome).toLowerCase().trim();
  try {
    s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  } catch (e) { /* ambienti senza NFD */ }
  return s.replace(/\s+/g, '');
}

/**
 * Trova il valore dell'opzione tipo lavoro per id o testo (spazi/maiuscole non contano).
 * @returns {string|null}
 */
export function valoreTipoLavoroDaOpzioni(options, currentValue, currentText) {
  const list = Array.from(options || []);
  const byValue = String(currentValue || '').trim();
  if (byValue && list.some((opt) => String(opt.value || '') === byValue)) return byValue;
  const chiave = chiaveNomeTipoLavoro(currentText || currentValue);
  if (!chiave) return null;
  const opt = list.find((o) => chiaveNomeTipoLavoro(o.text || o.value) === chiave);
  return opt ? String(opt.value || '') : null;
}

export function configuraMiscelaPerModuli(moduli = []) {
  const hasMagazzino = Array.isArray(moduli) && moduli.includes('magazzino');
  const contenitore = elMiscela('prodottoGroup');
  const select = elMiscela('prodotto');
  if (contenitore) contenitore.hidden = !hasMagazzino;
  if (select) {
    select.disabled = !hasMagazzino;
    if (!hasMagazzino) select.value = '';
  }
  const nome = elMiscela('nomeLabel');
  if (nome) nome.textContent = hasMagazzino ? 'Nome se non è in magazzino' : 'Nome prodotto';
  if (hasMagazzino) notificaSezioneMiscelaSeVisibile();
  return hasMagazzino;
}

export const MESSAGGIO_ERRORE_PRODOTTI_MISCELA = 'Non riesco a leggere i prodotti del magazzino. Puoi scrivere il nome a mano.';

let onCaricaProdottiMiscela = null;

/** Il form lavoro registra qui il caricamento reale (getAllProdotti). Restituisce il precedente. */
export function registraCaricamentoProdottiMiscela(fn) {
  const precedente = onCaricaProdottiMiscela;
  onCaricaProdottiMiscela = typeof fn === 'function' ? fn : null;
  return precedente;
}

/**
 * Miscela (modulo Trattamenti attivo) oppure testo libero «Prodotti usati» (Opzione A).
 * Con modulo attivo e testo già salvato sul lavoro: il campo resta in sola lettura.
 * @param {{ gatingAttivo?: boolean, tenant?: object|null, now?: Date, retrocompatAttiva?: boolean, prodottiUsatiTesto?: string }} [options]
 * @returns {{ visibile: boolean, prodottiUsatiVisibile?: boolean, prodottiUsatiSolaLettura?: boolean }}
 */
export function aggiornaSezioneMiscelaLavoro(options = {}) {
  const section = elMiscela('section');
  const prodottiSection = elMiscela('prodottiUsatiSection');
  const prodottiInput = elMiscela('prodottiUsati');
  if (!section && !prodottiSection) return { visibile: false };
  const attivo = moduloTrattamentiAttivoNota(options, () => aggiornaSezioneMiscelaLavoro(options));
  const sel = elMiscela('tipoLavoro');
  const nome = sel && sel.options && sel.selectedIndex >= 0
    ? (sel.options[sel.selectedIndex].text || sel.value)
    : '';
  // Miscela (modulo acceso): riconoscimento allargato. «Prodotti usati» a modulo spento: solo «trattament».
  const eTrattamentoMiscela = tipoLavoroETrattamento(nome);
  const eConcimazioneMiscela = tipoLavoroEConcimazione(nome);
  const eSemina = tipoLavoroConSeme(nome);
  const eTrattamentoProdottiUsati = attivo
    ? eTrattamentoMiscela
    : String(nome || '').toLowerCase().includes('trattament');
  const formMiscela = elMiscela('form');
  const lavoroCollegato = options && options.lavoroId != null
    ? !!options.lavoroId
    : !!(formMiscela && formMiscela.dataset.lavoroCollegato);
  // Concimazione e altri lavori con prodotti: miscela anche a modulo Trattamenti spento.
  const eLavoroConProdotti = (tipoLavoroConMiscela(nome) || eSemina) && !eTrattamentoMiscela;
  const visibile = !!(section && !lavoroCollegato && (
    (attivo && (eTrattamentoMiscela || tipoLavoroConMiscela(nome) || eSemina)) || eConcimazioneMiscela || eLavoroConProdotti
  ));
  if (section) section.style.display = visibile ? 'block' : 'none';
  adattaSezioneProdottiPerSemina(section, eSemina && !eTrattamentoMiscela);
  const btnScheda = elMiscela('btnLeggiScheda');
  // Stesso stato già risolto sopra (tenant nelle opzioni, oppure cache della lettura async).
  // Una seconda chiamata senza tenant, a interruttore acceso, nasconderebbe il pulsante.
  const schedaDisponibile = attivo && eTrattamentoMiscela;
  if (btnScheda) btnScheda.hidden = !schedaDisponibile;
  if (section) {
    section.querySelectorAll('.btn-leggi-scheda').forEach((btn) => {
      btn.hidden = !schedaDisponibile;
    });
  }
  if (!attivo) {
    const banner = elMiscela('semaforoBanner');
    if (banner) {
      banner.hidden = true;
      banner.textContent = '';
    }
    const riga = elMiscela('semaforoRiga');
    if (riga) riga.textContent = '';
    document.querySelectorAll('#' + idMiscela('tbody') + ' .lavoro-semaforo-pallino').forEach((el) => {
      el.textContent = '';
    });
  }

  const testoEsistente = String(
    (options && options.prodottiUsatiTesto != null)
      ? options.prodottiUsatiTesto
      : (prodottiInput && prodottiInput.value) || ''
  ).trim();
  const prodottiUsatiSolaLettura = !!(((attivo && eTrattamentoMiscela) || eConcimazioneMiscela) && testoEsistente);
  const prodottiUsatiVisibile = !!(prodottiSection && (eTrattamentoProdottiUsati || eConcimazioneMiscela) && ((!attivo && !eConcimazioneMiscela) || prodottiUsatiSolaLettura));
  if (prodottiSection) {
    prodottiSection.style.display = prodottiUsatiVisibile ? 'block' : 'none';
  }
  if (prodottiInput) {
    prodottiInput.readOnly = prodottiUsatiSolaLettura;
    if (prodottiUsatiSolaLettura && !String(prodottiInput.value || '').trim()) {
      prodottiInput.value = testoEsistente;
    }
  }
  const hint = elMiscela('prodottiUsatiHint');
  if (hint) {
    hint.textContent = prodottiUsatiSolaLettura
      ? 'Testo salvato senza modulo Trattamenti: resta in sola lettura. La miscela non lo converte.'
      : 'Testo libero, senza controllo etichetta né calcolo dose. Con il modulo Trattamenti attivo si usa la miscela.';
  }

  return { visibile, prodottiUsatiVisibile, prodottiUsatiSolaLettura };
}

/** Semina: solo seme e quantità, senza campi da trattamento. */
function adattaSezioneProdottiPerSemina(section, eSemina) {
  if (!section) return;
  const titolo = section.querySelector('label');
  if (titolo && !titolo.dataset.etichettaOriginale) {
    titolo.dataset.etichettaOriginale = titolo.textContent || '';
  }
  if (titolo) {
    titolo.textContent = eSemina
      ? 'Seme da scaricare (facoltativo)'
      : (titolo.dataset.etichettaOriginale || titolo.textContent);
  }
  const nascondi = (el) => {
    if (!el) return;
    el.hidden = !!eSemina;
    if (el.style) el.style.display = eSemina ? 'none' : '';
  };
  section.querySelectorAll('.miscela-campo-avversita, #lavoro-miscela-avversita, #attivita-miscela-avversita').forEach(nascondi);
  ['acqua-hl-ha', 'acqua-hl-tot', 'capacita-botte-hl'].forEach((suffisso) => {
    const lavoro = document.getElementById('lavoro-' + suffisso);
    const diario = document.getElementById('attivita-' + suffisso);
    [lavoro, diario].forEach((input) => {
      if (!input) return;
      const gruppo = input.closest('.form-group') || input.closest('.form-row');
      nascondi(gruppo);
    });
  });
  const doseLabel = section.querySelector('.miscela-campo-dose label');
  if (doseLabel) {
    if (!doseLabel.dataset.etichettaOriginale) doseLabel.dataset.etichettaOriginale = doseLabel.textContent || '';
    doseLabel.textContent = eSemina ? 'Quantità' : doseLabel.dataset.etichettaOriginale;
  }
  const nota = section.querySelector('[id$="miscela-nota"]');
  if (nota) {
    nota.textContent = eSemina
      ? 'Puoi indicare il seme e la quantità, oppure salvare senza seme.'
      : (nota.dataset.testoOriginale || nota.textContent);
    if (!eSemina && nota.dataset.testoOriginale) nota.textContent = nota.dataset.testoOriginale;
    if (!nota.dataset.testoOriginale && !eSemina) nota.dataset.testoOriginale = nota.textContent || '';
  }
}

/** La tendina si riempie solo a sezione visibile e select abilitata (modulo Magazzino). */
export function miscelaPuoCaricareProdotti() {
  const section = elMiscela('section');
  const select = elMiscela('prodotto');
  if (!section || section.style.display === 'none') return false;
  if (!select || select.disabled) return false;
  return true;
}

export function scriviErroreProdottiMiscela(messaggio) {
  const group = elMiscela('prodottoGroup')
    || elMiscela('section');
  if (!group) return;
  let el = elMiscela('prodottiErrore');
  if (!el) {
    el = document.createElement('p');
    el.id = idMiscela('prodottiErrore');
    el.style.color = '#842029';
    el.style.margin = '6px 0 0';
    group.appendChild(el);
  }
  const testo = String(messaggio || '').trim();
  el.textContent = testo;
  el.style.display = testo ? 'block' : 'none';
}

/**
 * Aggiorna la sezione e, se è visibile, carica i prodotti.
 * Copre il tipo impostato in codice, senza un change sul campo tipo lavoro.
 */
export function notificaSezioneMiscelaSeVisibile(options = {}) {
  const esito = aggiornaSezioneMiscelaLavoro(options);
  if (esito.visibile && typeof onCaricaProdottiMiscela === 'function') {
    return onCaricaProdottiMiscela();
  }
  return esito;
}

/**
 * Carica la tendina se la sezione è pronta.
 * Se era nascosta o la select era disabilitata, segna il salto: il prossimo giro visibile riprova.
 */
export async function caricaProdottiMiscelaNelForm({ getProdotti, specie } = {}) {
  aggiornaSezioneMiscelaLavoro();
  const section = elMiscela('section');
  if (!miscelaPuoCaricareProdotti()) {
    if (section) section.dataset.prodottiSaltati = '1';
    return { esito: 'saltato' };
  }
  if (section) delete section.dataset.prodottiSaltati;
  try {
    const prodotti = typeof getProdotti === 'function' ? await getProdotti() : [];
    await riempiSelectProdottiMiscela(prodotti, specie);
    scriviErroreProdottiMiscela('');
    return { esito: 'ok' };
  } catch (err) {
    scriviErroreProdottiMiscela(MESSAGGIO_ERRORE_PRODOTTI_MISCELA);
    return { esito: 'errore', errore: err };
  }
}

function avversitaDalCampo(campo, nodoFallback) {
  const valore = campo && campo.value ? String(campo.value).trim() : '';
  if (valore) return valore;
  const nodo = nodoFallback || campo;
  const salvata = nodo && nodo.getAttribute ? String(nodo.getAttribute('data-avversita') || '').trim() : '';
  if (!campo) return salvata;
  if (campo.tagName === 'SELECT') {
    const opzioni = Array.from(campo.options || []).filter((opt) => String(opt.value || '').trim());
    if (!opzioni.length) return salvata;
    return '';
  }
  return salvata;
}

function testoAvversitaProdotto(prodotto) {
  if (!prodotto) return '';
  return String(prodotto.avversitaPianificata || prodotto.avversita || '').trim();
}

/** In magazzino resta il nome di magazzino. Sul libero si mostra il nome della scheda. */
function nomeVisibileProdotto(p) {
  if (!p) return '';
  if (p.prodottoId) return String(p.nome || '').trim();
  const scheda = p.riferimentoRiga && String(p.riferimentoRiga.nomeProdotto || '').trim();
  return scheda || String(p.nome || '').trim();
}

function testoAttributo(nodo, nome) {
  if (!nodo || !nodo.getAttribute) return '';
  return String(nodo.getAttribute(nome) || '').trim();
}

/**
 * Legame proposto sulla riga (libero o magazzino).
 * Su magazzino resta se l'utente ha scelto la scheda con «Leggi scheda».
 */
function legameDalNodo(nodo, _prodottoId) {
  const numero = numeroFileEtichetta(testoAttributo(nodo, 'data-numero-registrazione'));
  const nomeScheda = testoAttributo(nodo, 'data-nome-scheda');
  if (!numero && !nomeScheda) return null;
  const legame = {
    riferimentoRiga: {
      nomeProdotto: nomeScheda,
      numeroRegistrazione: numero,
      colturaScheda: ''
    }
  };
  if (numero) legame.numeroRegistrazioneLetto = numero;
  const stato = testoAttributo(nodo, 'data-stato-scheda');
  const scadenza = testoAttributo(nodo, 'data-scadenza-scheda');
  const revoca = testoAttributo(nodo, 'data-revoca-scheda');
  if (stato) legame.statoAmministrativoScheda = stato;
  if (scadenza) legame.dataScadenzaAutorizzazioneScheda = scadenza;
  if (revoca) legame.dataDecorrenzaRevoca = revoca;
  return legame;
}

function scriviLegameSulNodo(nodo, prodotto) {
  if (!nodo) return;
  const rif = prodotto && prodotto.riferimentoRiga;
  const numero = numeroFileEtichetta(
    (prodotto && prodotto.numeroRegistrazioneLetto) || (rif && rif.numeroRegistrazione) || ''
  );
  const nomeScheda = String((rif && rif.nomeProdotto) || '').trim();
  if (numero) nodo.setAttribute('data-numero-registrazione', numero);
  else nodo.removeAttribute('data-numero-registrazione');
  if (nomeScheda) nodo.setAttribute('data-nome-scheda', nomeScheda);
  else nodo.removeAttribute('data-nome-scheda');
  const stato = String(
    (prodotto && (prodotto.statoAmministrativoScheda || prodotto.stato)) || ''
  ).trim();
  const scadenza = String(
    (prodotto && (prodotto.dataScadenzaAutorizzazioneScheda || prodotto.dataScadenzaAutorizzazione)) || ''
  ).trim();
  const revoca = String((prodotto && prodotto.dataDecorrenzaRevoca) || '').trim();
  if (stato) nodo.setAttribute('data-stato-scheda', stato);
  else nodo.removeAttribute('data-stato-scheda');
  if (scadenza) nodo.setAttribute('data-scadenza-scheda', scadenza);
  else nodo.removeAttribute('data-scadenza-scheda');
  if (revoca) nodo.setAttribute('data-revoca-scheda', revoca);
  else nodo.removeAttribute('data-revoca-scheda');
  if ((numero || nomeScheda) && nodo.tagName === 'INPUT') {
    const legato = String(nodo.value || '').trim();
    if (legato) nodo.setAttribute('data-nome-legato', legato);
    else nodo.removeAttribute('data-nome-legato');
  } else {
    nodo.removeAttribute('data-nome-legato');
  }
  scriviUnitaSchedaSulNodo(nodo, prodotto && prodotto.unita);
}

/**
 * Unità della dose sul campo nome (prodotto libero). Sulla riga in tabella
 * l'unità di magazzino, se c'è, resta: la scheda la completa solo quando manca.
 */
function scriviUnitaSchedaSulNodo(nodo, unita) {
  if (!nodo || !nodo.setAttribute) return;
  const u = String(unita || '').trim();
  if (nodo.tagName === 'INPUT') {
    if (u) nodo.setAttribute('data-unita', u);
    else nodo.removeAttribute('data-unita');
    return;
  }
  if (u && !testoAttributo(nodo, 'data-unita')) nodo.setAttribute('data-unita', u);
}

/** Spazi e maiuscole non distinguono il nome con cui è stato fatto il legame. */
function nomeLegameConfronto(value) {
  return String(value || '').toLowerCase().replace(/\s+/g, '');
}

function legameNomeAncoraValido(nodo) {
  const legato = testoAttributo(nodo, 'data-nome-legato');
  if (!legato) return false;
  return nomeLegameConfronto(nodo.value) === nomeLegameConfronto(legato);
}

function nodoHaLegameScheda(nodo) {
  return !!(
    testoAttributo(nodo, 'data-numero-registrazione')
    || testoAttributo(nodo, 'data-nome-scheda')
    || testoAttributo(nodo, 'data-nome-legato')
  );
}

/** Il nome libero non è più quello della scheda: il legame non deve valutare l'etichetta vecchia. */
function staccaLegameSeNomeDiverso(nodo) {
  if (!nodo || !nodoHaLegameScheda(nodo) || legameNomeAncoraValido(nodo)) return;
  scriviLegameSulNodo(nodo, null);
  scriviEsitoLavoro('');
  const daEtichetta = elMiscela('doseEtichetta');
  if (daEtichetta) daEtichetta.textContent = '';
  const dose = elMiscela('doseHa');
  if (dose) dose.dispatchEvent(new Event('change', { bubbles: true }));
}

export function copiaLegameTraNodi(da, a) {
  if (!da || !a) return;
  [
    'data-numero-registrazione',
    'data-nome-scheda',
    'data-stato-scheda',
    'data-scadenza-scheda',
    'data-revoca-scheda'
  ].forEach((attr) => {
    const valore = testoAttributo(da, attr);
    if (valore) a.setAttribute(attr, valore);
    else a.removeAttribute(attr);
  });
}

/**
 * Unità della dose per ettaro letta dalla scheda (kg, g, L, ml).
 * Prima le righe della coltura, poi tutta la scheda. Unità diverse tra loro → vuoto.
 */
export function unitaDoseDaScheda(scheda, coltura, vocabolario) {
  if (!scheda || !Array.isArray(scheda.righe)) return '';
  const raccogli = (righe) => {
    const unita = new Set();
    (righe || []).forEach((riga) => {
      (riga && riga.dose_ha || []).forEach((voce) => {
        const u = unitaBreveDose(voce && voce.unita);
        if (u) unita.add(u);
      });
    });
    return unita.size === 1 ? Array.from(unita)[0] : '';
  };
  const perColtura = coltura ? righePerColtura(scheda, coltura, vocabolario || null) : [];
  return (perColtura.length ? raccogli(perColtura) : '') || raccogli(scheda.righe);
}

/** Unità sulla riga: prima il magazzino, poi quella letta dalla scheda sul nodo del nome. */
function unitaDellaRiga(opzioneMagazzino, nodo) {
  const daMagazzino = opzioneMagazzino && opzioneMagazzino.getAttribute
    ? String(opzioneMagazzino.getAttribute('data-unita') || '').trim()
    : '';
  return daMagazzino || testoAttributo(nodo, 'data-unita') || null;
}

export function leggiProdottiMiscelaDalForm() {
  const rows = [];
  const aggiungi = (riga) => {
    if (rows.some((r) => stessoProdotto(r, riga))) return;
    rows.push(riga);
  };
  const id = elMiscela('prodotto')?.value || '';
  const nomeSel = elMiscela('prodotto');
  const nomeOpt = nomeSel && nomeSel.selectedIndex >= 0 ? nomeSel.options[nomeSel.selectedIndex].text : '';
  const nomeInput = elMiscela('nome');
  const nomeLibero = nomeInput?.value?.trim() || '';
  const dose = elMiscela('doseHa')?.value;
  const nome = id ? nomeOpt : nomeLibero;
  const selectAvversita = elMiscela('avversita');
  const avversitaPrincipale = avversitaDalCampo(selectAvversita);
  if (nome && nome !== '— Nessun prodotto —') {
    const opzione = id ? nomeSel?.selectedOptions?.[0] : null;
    const riga = {
      prodottoId: id || null,
      nome,
      dosePerEttaro: dose,
      unita: unitaDellaRiga(opzione, nomeInput),
      dosePerEttolitro: opzione?.getAttribute('data-dose-hl') || null
    };
    const unitaHl = opzione ? String(opzione.getAttribute('data-dose-hl-unita') || '').trim() : '';
    if (unitaHl) riga.unitaDosePerEttolitro = unitaHl;
    if (avversitaPrincipale) riga.avversitaPianificata = avversitaPrincipale;
    const legame = legameDalNodo(nomeInput, id);
    if (legame) Object.assign(riga, legame);
    aggiungi(riga);
  }
  document.querySelectorAll('#' + idMiscela('tbody') + ' tr[data-extra]').forEach((tr) => {
    const extraId = tr.getAttribute('data-prodotto-id') || null;
    const extraNome = tr.getAttribute('data-nome') || '';
    const extraDose = tr.querySelector('.miscela-dose-extra')?.value;
    const extraSelect = tr.querySelector('.miscela-avversita-extra');
    const extraAvversita = avversitaDalCampo(extraSelect, tr);
    if (!extraNome) return;
    const riga = {
      prodottoId: extraId,
      nome: extraNome,
      dosePerEttaro: extraDose,
      unita: tr.getAttribute('data-unita') || null,
      dosePerEttolitro: tr.getAttribute('data-dose-hl') || null
    };
    const extraUnitaHl = testoAttributo(tr, 'data-dose-hl-unita');
    if (extraUnitaHl) riga.unitaDosePerEttolitro = extraUnitaHl;
    if (extraAvversita) riga.avversitaPianificata = extraAvversita;
    const legameExtra = legameDalNodo(tr, extraId);
    if (legameExtra) Object.assign(riga, legameExtra);
    aggiungi(riga);
  });
  return rows;
}

/**
 * Ettari del terreno selezionato nel form lavoro (da window.lavoriState se c'è).
 * @returns {number|null}
 */
export function ettariTerrenoLavoroDalForm(state) {
  const terrenoId = elMiscela('terreno')?.value || '';
  if (!terrenoId) return null;
  const sorgente = statoFormMiscela(state);
  const terreno = (sorgente.terreniList || []).find((t) => t && t.id === terrenoId);
  const lavoroId = (typeof document !== 'undefined' && document.getElementById('lavoro-id')?.value) || '';
  const lavoro = lavoroId
    ? (sorgente.lavoriList || []).find((l) => l && String(l.id) === String(lavoroId))
    : null;
  const ha = superficieComeScarico(lavoro, terreno);
  if (ha != null && ha > 0) return ha;
  const fallback = terreno && terreno.superficie != null ? Number(terreno.superficie) : null;
  return Number.isFinite(fallback) && fallback > 0 ? fallback : null;
}

export function colturaTerrenoLavoroDalForm(state) {
  const terrenoId = elMiscela('terreno')?.value || '';
  if (!terrenoId) return '';
  const sorgente = statoFormMiscela(state);
  const terreno = (sorgente.terreniList || []).find((t) => t && t.id === terrenoId);
  return terreno && terreno.coltura ? String(terreno.coltura).trim() : '';
}

/**
 * Riempie l'altro campo acqua. Il campo scritto per ultimo comanda:
 * non sovrascrive il valore che l'utente sta scrivendo.
 * @param {'ha'|'tot'|null} sorgente
 * @param {number|null} [ettari]
 */
export function ricalcolaAcquaCampiLavoro(sorgente, ettari) {
  const perHa = elMiscela('acquaHa');
  const tot = elMiscela('acquaTot');
  if (!perHa || !tot) return null;
  const haVal = String(perHa.value || '').trim();
  const totVal = String(tot.value || '').trim();
  // Se svuoti un campo che l'app aveva riempito, svuota anche l'altro.
  if (sorgente === 'ha' && !haVal) {
    if (document.activeElement !== tot) tot.value = '';
    notaAcquaEtichetta('');
    return { ettolitriPerEttaro: null, ettolitriTotali: null };
  }
  if (sorgente === 'tot' && !totVal) {
    if (document.activeElement !== perHa) perHa.value = '';
    notaAcquaEtichetta('');
    return { ettolitriPerEttaro: null, ettolitriTotali: null };
  }
  const ha = ettari != null ? numeroFinito(ettari) : ettariTerrenoLavoroDalForm();
  const acqua = calcolaAcqua({
    ettari: ha,
    ettolitriPerEttaro: sorgente === 'tot' ? null : perHa.value,
    ettolitriTotali: sorgente === 'ha' ? null : tot.value
  });
  // 2 decimali come chiesto sul form lavoro
  const perHaOut = acqua.ettolitriPerEttaro != null ? arrotonda(acqua.ettolitriPerEttaro, 2) : null;
  const totOut = acqua.ettolitriTotali != null ? arrotonda(acqua.ettolitriTotali, 2) : null;
  if (sorgente !== 'ha' && perHaOut != null && document.activeElement !== perHa) {
    perHa.value = valoreInputNumerico(perHaOut);
  }
  if (sorgente !== 'tot' && totOut != null && document.activeElement !== tot) {
    tot.value = valoreInputNumerico(totOut);
  }
  return { ettolitriPerEttaro: perHaOut, ettolitriTotali: totOut };
}

function notaAcquaEtichetta(testo) {
  let el = elMiscela('acquaNota');
  const perHa = elMiscela('acquaHa');
  if (!el && perHa && perHa.parentElement) {
    el = document.createElement('small');
    el.id = idMiscela('acquaNota');
    el.style.cssText = 'color:#666;font-size:12px;margin-top:5px;display:block;';
    perHa.parentElement.appendChild(el);
  }
  if (el) el.textContent = testo || '';
}

/**
 * Volume d'acqua dell'etichetta per la coltura → ettolitri per ettaro.
 * Accetta l/ha (divide per 100) oppure hl/ha. Un solo valore univoco, altrimenti null.
 * @returns {number|null}
 */
export function volumeAcquaEtichettaInHlHa(scheda, coltura, vocabolario) {
  if (!scheda) return null;
  const nome = String(coltura || '').trim();
  if (!nome) return null;
  const fonti = righePerColtura(scheda, nome, vocabolario || null);
  if (!fonti.length) return null;
  const valori = [];
  fonti.forEach((riga) => {
    (riga.volume_acqua || riga.volumeAcqua || []).forEach((v) => {
      if (!v) return;
      const min = numeroFinito(v.min);
      const max = numeroFinito(v.max);
      const n = min != null ? min : max;
      if (n == null) return;
      if (min != null && max != null && Math.abs(min - max) > 1e-9) return;
      const unita = String(v.unita || 'l/ha').toLowerCase().replace(/\s+/g, '');
      let hl = null;
      if (unita === 'l/ha' || unita === 'lt/ha' || unita === 'litri/ha') hl = arrotonda(n / 100, 2);
      else if (unita === 'hl/ha' || unita === 'ettolitri/ha') hl = arrotonda(n, 2);
      if (hl != null) valori.push(hl);
    });
  });
  const unici = Array.from(new Set(valori.map((v) => String(v))));
  if (unici.length !== 1) return null;
  return numeroFinito(unici[0]);
}

/**
 * Propone gli hl/ha dall'etichetta solo se il campo è vuoto.
 * @returns {number|null} valore proposto, o null
 */
export function proponiAcquaDaEtichettaSeVuoto(scheda, coltura, vocabolario) {
  const perHa = elMiscela('acquaHa');
  if (!perHa || String(perHa.value || '').trim()) {
    return null;
  }
  const hl = volumeAcquaEtichettaInHlHa(scheda, coltura, vocabolario);
  if (hl == null) return null;
  perHa.value = valoreInputNumerico(hl);
  notaAcquaEtichetta('dall\'etichetta');
  ricalcolaAcquaCampiLavoro('ha');
  return hl;
}

export function bindAcquaCampiLavoro() {
  const perHa = elMiscela('acquaHa');
  const tot = elMiscela('acquaTot');
  if (!perHa || !tot || perHa.dataset.acquaLavoroBound === '1') return;
  perHa.dataset.acquaLavoroBound = '1';
  const toccaHa = () => {
    notaAcquaEtichetta('');
    ricalcolaAcquaCampiLavoro('ha');
  };
  const toccaTot = () => {
    notaAcquaEtichetta('');
    ricalcolaAcquaCampiLavoro('tot');
  };
  perHa.addEventListener('input', toccaHa);
  tot.addEventListener('input', toccaTot);
  const terreno = elMiscela('terreno');
  if (terreno && terreno.dataset.acquaLavoroBound !== '1') {
    terreno.dataset.acquaLavoroBound = '1';
    terreno.addEventListener('change', () => {
      const haVal = String(perHa.value || '').trim();
      const totVal = String(tot.value || '').trim();
      if (haVal) ricalcolaAcquaCampiLavoro('ha');
      else if (totVal) ricalcolaAcquaCampiLavoro('tot');
    });
  }
}

export function componiMiscelaDalForm(ettari, attrezzo) {
  const dalCampo = numeroFinito(elMiscela('capacitaBotte')?.value);
  const dallAttrezzo = capacitaBotteHlDaFonte(attrezzo);
  const capacita = dalCampo != null && dalCampo > 0 ? dalCampo : dallAttrezzo;
  return calcolaMiscela({
    ettari,
    ettolitriPerEttaro: elMiscela('acquaHa')?.value,
    ettolitriTotali: elMiscela('acquaTot')?.value,
    capacitaBotteHl: capacita,
    capacitaBotteQuintali: capacita,
    nomeAttrezzo: attrezzo && attrezzo.nome ? attrezzo.nome : null,
    prodotti: leggiProdottiMiscelaDalForm()
  });
}

export function scriviMiscelaNelForm(miscela) {
  const m = miscela || {};
  const perHa = elMiscela('acquaHa');
  const tot = elMiscela('acquaTot');
  if (perHa) perHa.value = m.ettolitriPerEttaro != null ? m.ettolitriPerEttaro : '';
  if (tot) tot.value = m.ettolitriTotali != null ? m.ettolitriTotali : '';
  const capacita = elMiscela('capacitaBotte');
  if (capacita) {
    const hl = capacitaBotteHlDaFonte(m);
    capacita.value = hl != null ? hl : '';
  }
  const prodotti = Array.isArray(m.prodotti) ? m.prodotti : [];
  puliscaCampiMiscela();
  if (!miscela) {
    ['lavoro-semaforo-banner', 'attivita-semaforo-banner'].forEach((id) => {
      const banner = document.getElementById(id);
      if (!banner) return;
      banner.hidden = true;
      banner.textContent = '';
      banner.innerHTML = '';
    });
    const bannerMappato = elMiscela('semaforoBanner');
    if (bannerMappato) {
      bannerMappato.hidden = true;
      bannerMappato.textContent = '';
      bannerMappato.innerHTML = '';
    }
    azzeraAvvisoRegistroForm();
  }
  const tbody = elMiscela('tbody');
  if (!tbody) return;
  tbody.innerHTML = prodotti.map((p) => rigaExtraMiscela(p)).join('');
}

function attributiLegameHtml(p) {
  const rif = p && p.riferimentoRiga;
  const numero = numeroFileEtichetta((p && p.numeroRegistrazioneLetto) || (rif && rif.numeroRegistrazione) || '');
  const nomeScheda = String((rif && rif.nomeProdotto) || '').trim();
  if (!numero && !nomeScheda) return '';
  let html = ' data-numero-registrazione="' + esc(numero) + '" data-nome-scheda="' + esc(nomeScheda) + '"';
  const stato = String((p && (p.statoAmministrativoScheda || p.stato)) || '').trim();
  const scadenza = String((p && (p.dataScadenzaAutorizzazioneScheda || p.dataScadenzaAutorizzazione)) || '').trim();
  const revoca = String((p && p.dataDecorrenzaRevoca) || '').trim();
  if (stato) html += ' data-stato-scheda="' + esc(stato) + '"';
  if (scadenza) html += ' data-scadenza-scheda="' + esc(scadenza) + '"';
  if (revoca) html += ' data-revoca-scheda="' + esc(revoca) + '"';
  return html;
}

function celleExtraMiscela(p) {
  const avversita = testoAvversitaProdotto(p);
  const nome = nomeVisibileProdotto(p);
  return '<td>' + esc(nome) + ' <span class="lavoro-semaforo-pallino"></span><span class="lavoro-etichetta-meta-extra"></span></td>'
    + '<td class="miscela-cella-avversita"><input type="text" class="miscela-avversita-extra" data-avversita="' + esc(avversita) + '" value="' + esc(avversita) + '" placeholder="Avversità" autocomplete="off"></td>'
    + '<td class="miscela-cella-dose"><input type="number" class="miscela-dose-extra" min="0" step="0.001" value="' + esc(p.dosePerEttaro != null ? p.dosePerEttaro : '') + '"></td>'
    + '<td class="miscela-cella-etichetta"><span class="lavoro-dose-etichetta-extra"></span><span class="lavoro-dose-hl-extra"></span></td>'
    + '<td><button type="button" class="btn btn-sm btn-secondary btn-leggi-scheda">Leggi scheda</button> '
    + '<button type="button" class="btn btn-sm btn-danger miscela-togli">Togli</button></td>';
}

function rigaExtraMiscela(p) {
  const avversita = testoAvversitaProdotto(p);
  const nome = nomeVisibileProdotto(p);
  const unitaHl = p.unitaDosePerEttolitro ? ' data-dose-hl-unita="' + esc(p.unitaDosePerEttolitro) + '"' : '';
  return '<tr data-extra="1" data-prodotto-id="' + esc(p.prodottoId || '') + '" data-nome="' + esc(nome) + '" data-unita="' + esc(p.unita || '') + '" data-dose-hl="' + esc(p.dosePerEttolitro != null ? p.dosePerEttolitro : '') + '"' + unitaHl + ' data-avversita="' + esc(avversita) + '"' + attributiLegameHtml(p) + '>'
    + celleExtraMiscela(p) + '</tr>';
}

function ettariEAttrezzoDalFormMiscela() {
  const terrenoId = elMiscela('terreno')?.value || '';
  const lavori = (typeof window !== 'undefined' && window.lavoriState) || {};
  const diario = (typeof window !== 'undefined' && window.attivitaState) || {};
  const terreni = lavori.terreniList || diario.terreniList || [];
  const terreno = (terreni || []).find((t) => t && t.id === terrenoId);
  const lavoroId = (typeof document !== 'undefined' && document.getElementById('lavoro-id')?.value) || '';
  const lavoro = lavoroId
    ? ((lavori.lavoriList || []).find((l) => l && String(l.id) === String(lavoroId)) || null)
    : null;
  const ettari = superficieComeScarico(lavoro, terreno);
  const attrezzoId = (typeof document !== 'undefined' && (
    document.getElementById('lavoro-attrezzo')?.value
    || document.getElementById('attivita-attrezzo')?.value
  )) || '';
  const attrezzi = lavori.attrezziList || diario.macchineList || diario.attrezziList || [];
  const attrezzo = (attrezzi || []).find((a) => a && a.id === attrezzoId) || null;
  return {
    ettari: Number.isFinite(ettari) ? ettari : null,
    attrezzo
  };
}

/** Aggiorna `#lavoro-miscela-anteprima` / diario su change e input, anche per le concimazioni. */
export function aggiornaAnteprimaMiscelaDalForm() {
  const anteprima = elMiscela('anteprima');
  if (!anteprima) return '';
  const sel = elMiscela('tipoLavoro');
  const nome = sel && sel.options && sel.selectedIndex >= 0
    ? (sel.options[sel.selectedIndex].text || sel.value)
    : '';
  if (!tipoLavoroMostraProdotti(nome)) {
    anteprima.textContent = '';
    return '';
  }
  const { ettari, attrezzo } = ettariEAttrezzoDalFormMiscela();
  prefillCapacitaBotteDaAttrezzo(attrezzo);
  const miscela = componiMiscelaDalForm(ettari, attrezzo);
  scriviRiepilogoMiscelaNelNodo(anteprima, miscela, { superficieHa: ettari });
  aggiornaConcentrazioneRigheMiscela(miscela);
  return testoAnteprimaMiscela(miscela);
}

function aggiornaConcentrazioneRigheMiscela(miscela) {
  const acqua = miscela && miscela.ettolitriPerEttaro;
  const prodotti = (miscela && miscela.prodotti) || [];
  const extra = Array.from(document.querySelectorAll('#' + idMiscela('tbody') + ' tr[data-extra]'));
  const offset = prodotti.length > extra.length ? prodotti.length - extra.length : 0;
  extra.forEach((tr, index) => {
    const cella = tr.querySelector('.lavoro-dose-hl-extra');
    if (!cella) return;
    const p = prodotti[index + offset] || null;
    const conc = p ? concentrazioneMiscela({
      doseHa: p.dosePerEttaro,
      unita: p.unita,
      acquaHlHa: acqua,
      dosePerEttolitro: p.dosePerEttolitro,
      unitaDosePerEttolitro: p.unitaDosePerEttolitro
    }) : null;
    cella.textContent = conc && acqua > 0 ? conc.testo : '';
  });
}

export function prefillCapacitaBotteDaAttrezzo(attrezzo) {
  const campo = elMiscela('capacitaBotte');
  if (!campo) return;
  if (campo.dataset.utente === '1' && String(campo.value || '').trim()) return;
  const hl = capacitaBotteHlDaFonte(attrezzo);
  if (hl != null) campo.value = String(hl);
}

export function bindCapacitaBotteLavoro() {
  const campo = elMiscela('capacitaBotte');
  if (campo && campo.dataset.botteBound !== '1') {
    campo.dataset.botteBound = '1';
    campo.addEventListener('input', () => {
      campo.dataset.utente = '1';
      aggiornaAnteprimaMiscelaDalForm();
    });
  }
  const attrezzo = (typeof document !== 'undefined' && (
    document.getElementById('lavoro-attrezzo') || document.getElementById('attivita-attrezzo')
  )) || null;
  if (attrezzo && attrezzo.dataset.botteBound !== '1') {
    attrezzo.dataset.botteBound = '1';
    attrezzo.addEventListener('change', () => {
      const campoCap = elMiscela('capacitaBotte');
      if (campoCap) delete campoCap.dataset.utente;
      const { attrezzo: scelto } = ettariEAttrezzoDalFormMiscela();
      prefillCapacitaBotteDaAttrezzo(scelto);
      aggiornaAnteprimaMiscelaDalForm();
    });
  }
}

function testoNumeroMiscela(val) {
  if (val == null || val === '') return '—';
  const testo = formattaQuantitaIt(val);
  return testo || '—';
}

export function testoAnteprimaMiscela(miscela) {
  if (!miscela || !miscela.prodotti || !miscela.prodotti.length) return '';
  return testoRiepilogoMiscela(miscela, miscela.superficieHa);
}

export function scriviAnteprimaMiscela(nodo, miscela) {
  if (!nodo) return '';
  if (!miscela || !miscela.prodotti || !miscela.prodotti.length) {
    nodo.innerHTML = '';
    return '';
  }
  return scriviRiepilogoMiscelaNelNodo(nodo, miscela, { superficieHa: miscela.superficieHa });
}

export function avvisiMiscelaLavoro({ miscela, terrenoId, data, precedenti, prodottiAnagrafica, specie }) {
  const messaggi = [];
  ((miscela && miscela.prodotti) || []).forEach((p) => {
    const anag = (prodottiAnagrafica || []).find((a) => a.id === p.prodottoId);
    const conferma = confermaSpecieSalvata(anag, specie);
    const esito = avvisoImpieghiEIntervallo({
      data,
      terrenoId,
      prodottoId: p.prodottoId,
      nome: p.nome,
      conferma,
      precedenti,
      includiNotaNonRegistrato: false
    });
    messaggi.push(...esito.avvisi);
  });
  return messaggiUnici(messaggi);
}

/** Dopo «Aggiungi» i campi di inserimento tornano vuoti: la riga è passata in tabella. */
function puliscaCampiMiscela() {
  const sel = elMiscela('prodotto');
  const nome = elMiscela('nome');
  const dose = elMiscela('doseHa');
  const avversita = elMiscela('avversita');
  if (sel) sel.value = '';
  if (nome) nome.value = '';
  if (dose) dose.value = '';
  if (avversita) {
    avversita.value = '';
    avversita.removeAttribute('data-avversita');
  }
  scriviLegameSulNodo(nome, null);
  togliElencoSceltaScheda();
  scriviEsitoLavoro('');
  nascondiSuggerimentiNome();
  ticketCercaScheda += 1;
  ticketApplicaScheda += 1;
  schedaInArrivo = null;
}

let prodottiLeggiScheda = [];
let rigaLeggiScheda = null;
/** Invalida risultati in ritardo di «Leggi scheda» / applica, così non si pestano. */
let ticketCercaScheda = 0;
let ticketApplicaScheda = 0;
/** Evita doppia scelta su pointerdown+click dello stesso suggerimento. */
let suggerimentoAppenaScelto = false;
/** Scheda scelta dai suggerimenti ancora in caricamento: { nodo, unita: Promise<string> }. */
let schedaInArrivo = null;

function scriviEsitoLavoro(html) {
  const el = elMiscela('schedaEsito');
  if (!el) return null;
  el.innerHTML = html || '';
  return el;
}

/** Toglie l'elenco di scelta di «Leggi scheda» (resta la card se già agganciata). */
export function togliElencoSceltaScheda() {
  const el = elMiscela('schedaEsito');
  if (!el) return false;
  if (!el.querySelector('[data-scegli-prodotto], [data-riprova-numero]')) return false;
  el.innerHTML = '';
  return true;
}

function vociIndice(lista) {
  return (lista || []).map((p) => ({
    denominazione: p && p.nome_prodotto ? String(p.nome_prodotto) : '',
    numeroRegistrazione: numeroFileEtichetta(p && p.numero_registrazione) || '',
    stato: p && p.stato ? String(p.stato) : '',
    dataScadenzaAutorizzazione: p && (p.scadenza || p.dataScadenzaAutorizzazione)
      ? String(p.scadenza || p.dataScadenzaAutorizzazione)
      : '',
    dataDecorrenzaRevoca: p && (p.decorrenza_revoca || p.dataDecorrenzaRevoca)
      ? String(p.decorrenza_revoca || p.dataDecorrenzaRevoca)
      : '',
    haScheda: !!(p && p.haScheda),
    adattoColtura: !!(p && p.adattoColtura),
    categoriaColtura: p && p.categoriaColtura ? String(p.categoriaColtura) : ''
  })).filter((p) => p.denominazione || p.numeroRegistrazione);
}

function terrenoLavoroDalForm(state) {
  const terrenoId = elMiscela('terreno')?.value || '';
  if (!terrenoId) return null;
  const sorgente = statoFormMiscela(state);
  return (sorgente.terreniList || []).find((t) => t && t.id === terrenoId) || null;
}

function disegnaSceltaIndice(nome) {
  scriviEsitoLavoro(htmlPannelloOpenData({
    esito: { prodotti: prodottiLeggiScheda },
    nome,
    soloScelta: true
  }));
}

async function caricaContestoRicercaProdotti() {
  const [indice, elenco, mappaColture] = await Promise.all([
    caricaIndiceEtichette(),
    caricaElencoProdottiMinistero(),
    caricaColtureProdotti()
  ]);
  const categoriaTerreno = categoriaColturaPerRicercaProdotti(terrenoLavoroDalForm());
  const dataTrattamento = elMiscela('data')?.value || '';
  return { indice, elenco, mappaColture, categoriaTerreno, dataTrattamento };
}

async function cercaEDisegna(nome) {
  const richiesto = String(nome || '').trim();
  const ticket = ++ticketCercaScheda;
  // Una nuova ricerca non deve essere cancellata dalla card di una scelta precedente ancora in volo.
  ticketApplicaScheda += 1;
  if (!richiesto) {
    scriviEsitoLavoro('<p>Indica prima il nome del prodotto.</p>');
    return;
  }
  scriviEsitoLavoro('<p>Cerco il prodotto nelle schede e nell\'elenco del Ministero…</p>');
  let contesto;
  try {
    contesto = await caricaContestoRicercaProdotti();
  } catch (e) {
    if (ticket !== ticketCercaScheda) return;
    scriviEsitoLavoro('<p>L\'indice delle etichette non si legge. Non invento numero, titolare o stato.</p>');
    return;
  }
  if (ticket !== ticketCercaScheda) return;
  const trovati = cercaProdottiUnificata(richiesto, contesto.indice, contesto.elenco, {
    categoriaTerreno: contesto.categoriaTerreno,
    mappaColture: contesto.mappaColture,
    soloSelezionabili: true,
    dataTrattamento: contesto.dataTrattamento
  });
  if (ticket !== ticketCercaScheda) return;
  prodottiLeggiScheda = vociIndice(trovati);
  disegnaSceltaIndice(richiesto);
}

function assicuratiBoxSuggerimentiNome() {
  let box = elMiscela('nomeSuggerimenti');
  if (box) return box;
  const nomeCampo = elMiscela('nome');
  if (!nomeCampo || !nomeCampo.parentNode) return null;
  box = document.createElement('div');
  box.id = idMiscela('nomeSuggerimenti');
  box.setAttribute('role', 'listbox');
  box.style.cssText = 'display:none;margin-top:6px;border:1px solid #ccc;border-radius:6px;background:#fff;max-height:220px;overflow:auto;';
  nomeCampo.parentNode.insertBefore(box, nomeCampo.nextSibling);
  return box;
}

function nascondiSuggerimentiNome() {
  const box = elMiscela('nomeSuggerimenti');
  if (!box) return;
  box.style.display = 'none';
  box.innerHTML = '';
}

function dataStatoSuggerimento(prodotto) {
  const cls = classificaStatoAmministrativo(prodotto && prodotto.stato);
  if (cls === 'scaduto') {
    return String(prodotto.dataScadenzaAutorizzazione || '').trim();
  }
  if (cls === 'revocato' || cls === 'sospeso') {
    return String(prodotto.dataDecorrenzaRevoca || '').trim();
  }
  return '';
}

function disegnaSuggerimentiNome(lista) {
  const box = assicuratiBoxSuggerimentiNome();
  if (!box) return;
  if (!lista.length) {
    nascondiSuggerimentiNome();
    return;
  }
  prodottiLeggiScheda = vociIndice(lista);
  box.innerHTML = prodottiLeggiScheda.map((p, i) => {
    const cls = classificaStatoAmministrativo(p.stato);
    const bloccato = cls === 'revocato' || cls === 'scaduto' || cls === 'sospeso';
    const quando = dataStatoSuggerimento(p);
    const note = [];
    if (p.haScheda) note.push('dosi disponibili');
    if (p.adattoColtura && p.categoriaColtura) note.push('per ' + p.categoriaColtura);
    if (bloccato) {
      const etichetta = cls === 'revocato' ? 'Revocato' : (cls === 'scaduto' ? 'Scaduto' : 'Sospeso');
      note.push(etichetta + (quando ? ' ' + quando : ''));
    }
    const colore = bloccato ? 'color:#b00020;' : '';
    return '<button type="button" role="option" data-scegli-suggerimento="' + i + '" style="display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #eee;padding:8px 10px;background:#fff;cursor:pointer;' + colore + '">'
      + esc([p.denominazione, p.numeroRegistrazione ? 'n. ' + p.numeroRegistrazione : ''].filter(Boolean).join(' — '))
      + (note.length ? ' <span style="font-size:12px;opacity:0.85;">(' + esc(note.join(' · ')) + ')</span>' : '')
      + '</button>';
  }).join('');
  box.style.display = 'block';
}

let timerSuggerimentiNome = null;
let richiestaSuggerimenti = 0;

async function aggiornaSuggerimentiNome(testo) {
  const grezzo = String(testo || '').trim();
  if (grezzo.length < 3) {
    nascondiSuggerimentiNome();
    return;
  }
  const ticket = ++richiestaSuggerimenti;
  let contesto;
  try {
    contesto = await caricaContestoRicercaProdotti();
  } catch (e) {
    nascondiSuggerimentiNome();
    return;
  }
  if (ticket !== richiestaSuggerimenti) return;
  const trovati = cercaProdottiSuggerimenti(grezzo, contesto.indice, contesto.elenco, {
    categoriaTerreno: contesto.categoriaTerreno,
    mappaColture: contesto.mappaColture,
    limite: 10,
    soloSelezionabili: true,
    dataTrattamento: contesto.dataTrattamento
  });
  if (ticket !== richiestaSuggerimenti) return;
  disegnaSuggerimentiNome(trovati);
}

function scriviNomeScelto(nodo, nomeScheda) {
  const nome = String(nomeScheda || '').trim();
  if (!nodo || !nome) return;
  if (nodo.tagName === 'INPUT') {
    nodo.value = nome;
    return;
  }
  if (nodo.getAttribute && nodo.getAttribute('data-extra') != null) {
    nodo.setAttribute('data-nome', nome);
    const cella = nodo.querySelector('td');
    if (!cella) return;
    const pallino = cella.querySelector('.lavoro-semaforo-pallino');
    const meta = cella.querySelector('.lavoro-etichetta-meta-extra');
    cella.textContent = nome + ' ';
    if (pallino) cella.appendChild(pallino);
    if (meta) cella.appendChild(meta);
  }
}

function prodottoIdRigaLeggiScheda(nodo) {
  if (!nodo) return '';
  if (nodo.getAttribute && nodo.getAttribute('data-extra') != null) {
    return String(nodo.getAttribute('data-prodotto-id') || '').trim();
  }
  return String(elMiscela('prodotto')?.value || '').trim();
}

/** Ruoli da Tony / sessionStorage (Gestione lavori usa dashboard.utente_corrente). */
export function leggiRuoliUtenteCorrente() {
  try {
    if (typeof window === 'undefined') return [];
    const ctx = window.Tony && window.Tony.context ? window.Tony.context : null;
    const daDashboard = ctx && ctx.dashboard && ctx.dashboard.utente_corrente
      ? ctx.dashboard.utente_corrente.ruoli
      : null;
    if (Array.isArray(daDashboard) && daDashboard.length) return daDashboard.slice();
    const daRoot = ctx && ctx.utente_corrente ? ctx.utente_corrente.ruoli : null;
    if (Array.isArray(daRoot) && daRoot.length) return daRoot.slice();
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem('gfv_tony_utente_ruoli');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch (e) { /* ignora */ }
  return [];
}

/** Solo manager/amministratore. Ruolo assente o sconosciuto → no. */
export function utentePuoSalvareAnagraficaMagazzino(ruoliInput) {
  const ruoli = ruoliInput != null ? ruoliInput : leggiRuoliUtenteCorrente();
  const lista = (Array.isArray(ruoli) ? ruoli : [])
    .map((r) => String(r || '').toLowerCase().trim());
  return lista.includes('manager') || lista.includes('amministratore');
}

/** Vera se sul prodotto c’è già un altro numero e occorre chiedere conferma. */
export function deveConfermareSostituzioneNumero(numeroEsistente, numeroNuovo) {
  const vecchio = numeroFileEtichetta(numeroEsistente);
  const nuovo = numeroFileEtichetta(numeroNuovo);
  if (!nuovo || !vecchio) return false;
  return vecchio !== nuovo;
}

export function messaggioConfermaSostituzioneNumero(numeroEsistente, numeroNuovo, nomeScheda) {
  const vecchio = numeroFileEtichetta(numeroEsistente);
  const nuovo = numeroFileEtichetta(numeroNuovo);
  const nome = String(nomeScheda || '').trim();
  return 'Questo prodotto in magazzino ha già il numero ' + vecchio
    + '. Vuoi sostituirlo con ' + nuovo
    + (nome ? ' («' + nome + '»)' : '')
    + '?';
}

/**
 * Scrive il numero di registrazione sul prodotto (stesso percorso di «Leggi scheda»
 * sul registro coltura: updateDoc diretto; le rules lo consentono a manager/admin).
 * updateProdotto lo scarterebbe perché è campo riservato al server nel service.
 */
async function salvaNumeroRegistrazioneSuProdotto(prodottoId, numero) {
  const { getDb, doc, updateDoc } = await import('../../core/services/firebase-service.js');
  const { getCurrentTenantId } = await import('../../core/services/tenant-service.js');
  const tenantId = getCurrentTenantId();
  if (!tenantId) throw new Error('Azienda non selezionata');
  await updateDoc(doc(getDb(), 'tenants', tenantId, 'prodotti', prodottoId), {
    numeroRegistrazione: numero
  });
}

async function proponiSalvataggioNumeroSuMagazzino(prodottoId, numero, nomeScheda) {
  if (!prodottoId || !numero || !utentePuoSalvareAnagraficaMagazzino()) return;
  let numeroEsistente = '';
  try {
    const { getProdotto } = await import('../../modules/magazzino/services/prodotti-service.js');
    const prodotto = await getProdotto(prodottoId);
    numeroEsistente = prodotto && prodotto.numeroRegistrazione
      ? String(prodotto.numeroRegistrazione).trim()
      : '';
  } catch (e) {
    numeroEsistente = '';
  }
  if (numeroFileEtichetta(numeroEsistente) === numeroFileEtichetta(numero)) {
    // Stesso numero già in anagrafica: niente da salvare.
    return;
  }
  const domanda = deveConfermareSostituzioneNumero(numeroEsistente, numero)
    ? messaggioConfermaSostituzioneNumero(numeroEsistente, numero, nomeScheda)
    : (
      'Vuoi salvare il numero di registrazione'
      + (nomeScheda ? ' di «' + nomeScheda + '»' : '')
      + ' anche sul prodotto in magazzino? La volta dopo si aggancia da solo.'
    );
  const ok = typeof window !== 'undefined' && typeof window.confirm === 'function'
    ? window.confirm(domanda)
    : false;
  if (!ok) return;
  try {
    await salvaNumeroRegistrazioneSuProdotto(prodottoId, numero);
  } catch (e) {
    console.warn('[miscela-lavoro] salvataggio numero su magazzino', e);
    const msg = 'Non sono riuscito a salvare il numero sul prodotto in magazzino. '
      + 'Il collegamento resta solo su questo lavoro.';
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(msg);
    }
    scriviEsitoLavoro('<p>' + esc(msg) + '</p>');
  }
}

async function applicaProdottoScelto(prodotto) {
  if (!prodotto) return;
  const ticket = ++ticketApplicaScheda;
  // Invalida una «Leggi scheda» ancora in corso: non deve riscrivere l'elenco sopra la card.
  ticketCercaScheda += 1;
  // Subito: l'elenco di «Leggi scheda» non deve restare mentre carichiamo la scheda.
  togliElencoSceltaScheda();
  nascondiSuggerimentiNome();
  const numero = numeroFileEtichetta(prodotto.numeroRegistrazione);
  const nomeScheda = String(prodotto.denominazione || '').trim();
  const nodo = rigaLeggiScheda || elMiscela('nome');
  const prodottoId = prodottoIdRigaLeggiScheda(nodo);
  // Sul magazzino non si rinomina la riga: resta il nome di magazzino.
  if (!prodottoId) scriviNomeScelto(nodo, nomeScheda);
  scriviLegameSulNodo(nodo, {
    numeroRegistrazioneLetto: numero || null,
    statoAmministrativoScheda: prodotto.stato || '',
    dataScadenzaAutorizzazioneScheda: prodotto.dataScadenzaAutorizzazione || '',
    dataDecorrenzaRevoca: prodotto.dataDecorrenzaRevoca || '',
    riferimentoRiga: {
      nomeProdotto: nomeScheda,
      numeroRegistrazione: numero,
      colturaScheda: ''
    }
  });
  const coltura = await colturaMiscelaDalForm();
  const lettura = (async () => {
    if (!numero) return { scheda: null, vocabolario: null };
    const s = await caricaSchedaEtichetta(numero);
    const v = s ? await caricaVocabolarioColture() : null;
    return { scheda: s, vocabolario: v };
  })().catch(() => ({ scheda: null, vocabolario: null }));
  // «Aggiungi» premuto prima che arrivi la scheda: la riga prende l'unità quando arriva.
  schedaInArrivo = {
    nodo,
    unita: lettura.then((esito) => unitaDoseDaScheda(esito.scheda, coltura, esito.vocabolario))
  };
  const { scheda, vocabolario } = await lettura;
  if (ticket !== ticketApplicaScheda) return;
  if (scheda) {
    try {
      preparaEtichetta({ scheda, coltura, vocabolario, avversitaScelta: '' });
      proponiAcquaDaEtichettaSeVuoto(scheda, coltura, vocabolario);
    } catch (e) { /* la card resta comunque */ }
    scriviUnitaSchedaSulNodo(nodo, unitaDoseDaScheda(scheda, coltura, vocabolario));
  }
  scriviEsitoLavoro(htmlCardProdottoAgganciato({
    numeroRegistrazioneLetto: numero || null,
    riferimentoRiga: {
      nomeProdotto: nomeScheda,
      numeroRegistrazione: numero,
      colturaScheda: ''
    }
  }, scheda));
  if (prodottoId && numero) {
    await proponiSalvataggioNumeroSuMagazzino(prodottoId, numero, nomeScheda);
  }
  if (ticket !== ticketApplicaScheda) return;
  const dose = elMiscela('doseHa');
  if (dose) dose.dispatchEvent(new Event('change', { bubbles: true }));
}

function scegliProdottoDaSuggerimento(prodotto, evento) {
  if (!prodotto) return;
  if (evento && typeof evento.preventDefault === 'function') evento.preventDefault();
  suggerimentoAppenaScelto = true;
  nascondiSuggerimentiNome();
  rigaLeggiScheda = null;
  applicaProdottoScelto(prodotto);
}

/** «Leggi scheda» sulla miscela prevista: stesso indice e stesso pannello del registro, senza conferma. */
export function attaccaLeggiSchedaLavoro() {
  const section = elMiscela('section');
  if (!section || section.dataset.leggiScheda === '1') return;
  section.dataset.leggiScheda = '1';
  const nomeCampo = elMiscela('nome');
  if (nomeCampo) {
    nomeCampo.addEventListener('input', () => {
      // Qualsiasi modifica al nome toglie l'elenco di «Leggi scheda» (anche dopo una riga Aggiungi).
      suggerimentoAppenaScelto = false;
      togliElencoSceltaScheda();
      ticketCercaScheda += 1;
      staccaLegameSeNomeDiverso(nomeCampo);
      if (!nodoHaLegameScheda(nomeCampo)) nomeCampo.removeAttribute('data-unita');
      if (timerSuggerimentiNome) clearTimeout(timerSuggerimentiNome);
      const testo = nomeCampo.value || '';
      if (!String(testo).trim() && !(elMiscela('prodotto') && elMiscela('prodotto').value)) {
        scriviEsitoLavoro('');
      }
      timerSuggerimentiNome = setTimeout(() => {
        aggiornaSuggerimentiNome(testo);
      }, 180);
    });
    nomeCampo.addEventListener('blur', (evento) => {
      const box = elMiscela('nomeSuggerimenti');
      const verso = evento && evento.relatedTarget;
      if (box && verso && box.contains(verso)) return;
      // Con pointerdown+preventDefault il campo non perde il fuoco al tap sul suggerimento.
      setTimeout(() => {
        if (suggerimentoAppenaScelto) {
          suggerimentoAppenaScelto = false;
          return;
        }
        const attivo = typeof document !== 'undefined' ? document.activeElement : null;
        if (box && attivo && box.contains(attivo)) return;
        nascondiSuggerimentiNome();
      }, 300);
    });
  }
  // pointerdown+preventDefault: sul telefono il fuoco non cade e la scelta parte al tocco,
  // anche se il dito resta giù più di 300 ms (il vecchio mousedown emulato arrivava al sollevamento).
  section.addEventListener('pointerdown', (evento) => {
    suggerimentoAppenaScelto = false;
    if (evento.button != null && evento.button !== 0) return;
    const nodo = evento.target && evento.target.closest ? evento.target : null;
    if (!nodo || !nodo.closest) return;
    const suggerimento = nodo.closest('[data-scegli-suggerimento]');
    if (!suggerimento || !section.contains(suggerimento)) return;
    const indice = Number(suggerimento.getAttribute('data-scegli-suggerimento'));
    scegliProdottoDaSuggerimento(prodottiLeggiScheda[indice], evento);
  });
  section.addEventListener('click', (evento) => {
    const nodo = evento.target && evento.target.closest ? evento.target : null;
    if (!nodo || !nodo.closest) return;
    const suggerimento = nodo.closest('[data-scegli-suggerimento]');
    if (suggerimento && section.contains(suggerimento)) {
      // Già gestito in pointerdown (dito/mouse/penna). Qui resta tastiera (Invio sul bottone).
      if (suggerimentoAppenaScelto) {
        suggerimentoAppenaScelto = false;
        return;
      }
      const indice = Number(suggerimento.getAttribute('data-scegli-suggerimento'));
      scegliProdottoDaSuggerimento(prodottiLeggiScheda[indice], evento);
      return;
    }
    const scegli = nodo.closest('[data-scegli-prodotto]');
    if (scegli && section.contains(scegli)) {
      const indice = Number(scegli.getAttribute('data-scegli-prodotto'));
      applicaProdottoScelto(prodottiLeggiScheda[indice]);
      return;
    }
    const riprova = nodo.closest('[data-riprova-numero]');
    if (riprova && section.contains(riprova)) {
      const numero = String(section.querySelector('.registro-numero-manuale')?.value || '').trim();
      if (!numero) return;
      cercaEDisegna(numero);
      return;
    }
    const btn = nodo.closest('.btn-leggi-scheda');
    if (!btn || !section.contains(btn)) return;
    const tr = btn.closest('tr[data-extra]');
    rigaLeggiScheda = tr || null;
    let nome = '';
    if (tr) {
      nome = String(tr.getAttribute('data-nome') || '').trim();
    } else {
      const idMag = String(elMiscela('prodotto')?.value || '').trim();
      const sel = elMiscela('prodotto');
      const nomeMag = idMag && sel && sel.selectedIndex >= 0
        ? String(sel.options[sel.selectedIndex].text || '').trim()
        : '';
      nome = nomeMag || String(elMiscela('nome')?.value || '').trim();
    }
    nascondiSuggerimentiNome();
    cercaEDisegna(nome);
  });
}

export function installaMiscelaLavoro(opts = {}) {
  bindCapacitaBotteLavoro();
  if (opts && opts.ids) usaFormMiscela(opts.ids);
  const form = elMiscela('form');
  if (!form || form.dataset.miscelaRegistro === '1') return;
  form.dataset.miscelaRegistro = '1';
  attaccaLeggiSchedaLavoro();
  bindAcquaCampiLavoro();
  bindCapacitaBotteLavoro();
  const nota = elMiscela('nota');
  if (nota) nota.textContent = NOTA_REGISTRO_PRIVATO;
  const aggiornaAvversitaDalCampo = (e) => {
    const target = e.target;
    if (target && (target.id === idMiscela('avversita') || (target.classList && target.classList.contains('miscela-avversita-extra')))) {
      target.setAttribute('data-avversita', target.value || '');
      const tr = target.closest ? target.closest('tr') : null;
      if (tr) tr.setAttribute('data-avversita', target.value || '');
    }
  };
  form.addEventListener('input', aggiornaAvversitaDalCampo);
  form.addEventListener('change', (e) => {
    const id = e.target && e.target.id;
    const target = e.target;
    aggiornaAvversitaDalCampo(e);
    if (id === idMiscela('prodotto') && String(target && target.value || '').trim()) {
      scriviLegameSulNodo(elMiscela('nome'), null);
    }
    if (id === idMiscela('tipoLavoro') || id === idMiscela('categoriaPrincipale') || id === idMiscela('sottocategoria')) {
      const esito = aggiornaSezioneMiscelaLavoro();
      if (esito.visibile && typeof onCaricaProdottiMiscela === 'function') onCaricaProdottiMiscela();
    }
  });
  const btn = elMiscela('btnAggiungi');
  if (btn) {
    // Senza questo il campo nome/dose perde il fuoco alla pressione, parte il «change»,
    // il banner sopra il bottone cambia altezza e il rilascio cade fuori: il primo clic si perde.
    btn.addEventListener('mousedown', (evento) => {
      if (evento.button == null || evento.button === 0) evento.preventDefault();
    });
    btn.addEventListener('click', () => {
      const sel = elMiscela('prodotto');
      const nomeLibero = elMiscela('nome')?.value?.trim() || '';
      const dose = elMiscela('doseHa')?.value || '';
      const avversitaScelta = elMiscela('avversita')?.value?.trim() || '';
      const id = sel?.value || '';
      const nome = id && sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex].text : nomeLibero;
      if (!nome) return;
      const tbody = elMiscela('tbody');
      if (!tbody) return;
      const nuovo = { prodottoId: id || null, nome };
      const giaPresente = Array.from(tbody.querySelectorAll('tr[data-extra]')).find((riga) => stessoProdotto({
        prodottoId: riga.getAttribute('data-prodotto-id') || null,
        nome: riga.getAttribute('data-nome') || ''
      }, nuovo));
      if (giaPresente) {
        const inputDose = giaPresente.querySelector('.miscela-dose-extra');
        if (inputDose && dose !== '') inputDose.value = dose;
        puliscaCampiMiscela();
        return;
      }
      const opzione = id ? sel?.selectedOptions?.[0] : null;
      const nomeNodo = elMiscela('nome');
      const tr = document.createElement('tr');
      tr.setAttribute('data-extra', '1');
      tr.setAttribute('data-prodotto-id', id);
      tr.setAttribute('data-nome', nome);
      tr.setAttribute('data-unita', unitaDellaRiga(opzione, nomeNodo) || '');
      tr.setAttribute('data-dose-hl', (opzione && opzione.getAttribute('data-dose-hl')) || '');
      const unitaHl = opzione ? String(opzione.getAttribute('data-dose-hl-unita') || '').trim() : '';
      if (unitaHl) tr.setAttribute('data-dose-hl-unita', unitaHl);
      tr.setAttribute('data-avversita', avversitaScelta);
      copiaLegameTraNodi(nomeNodo, tr);
      tr.innerHTML = celleExtraMiscela({ nome, dosePerEttaro: dose, avversita: avversitaScelta });
      tbody.appendChild(tr);
      const inArrivo = schedaInArrivo && schedaInArrivo.nodo === nomeNodo ? schedaInArrivo.unita : null;
      if (inArrivo && !tr.getAttribute('data-unita')) {
        inArrivo.then((unita) => {
          scriviUnitaSchedaSulNodo(tr, unita);
          if (unita) tbody.dispatchEvent(new Event('change', { bubbles: true }));
        });
      }
      puliscaCampiMiscela();
    });
  }
  form.addEventListener('click', (e) => {
    if (gestisciClicMostraFrase(e)) return;
    const btnTogli = e.target && e.target.closest ? e.target.closest('.miscela-togli') : null;
    if (!btnTogli) return;
    const tr = btnTogli.closest('tr');
    if (tr) tr.remove();
  });
  if (typeof opts.onReady === 'function') opts.onReady();
}

export async function riempiSelectProdottiMiscela(prodotti, specie) {
  const sel = elMiscela('prodotto');
  if (!sel) return;
  const corrente = sel.value;
  const righe = (prodotti || []).filter((p) => p && p.attivo !== false);
  sel.innerHTML = '<option value="">— Nessun prodotto —</option>' + righe.map((p) => {
    const conferma = confermaSpecieSalvata(p, specie);
    const doseHl = conferma && conferma.dosePerEttolitroScheda != null ? conferma.dosePerEttolitroScheda : '';
    const origineHl = conferma && conferma.origineValori && conferma.origineValori.doseHl;
    const unitaHl = doseHl !== '' && origineHl && origineHl.unita ? origineHl.unita : '';
    return '<option value="' + esc(p.id) + '" data-unita="' + esc(p.unitaMisura || '') + '" data-dose-hl="' + esc(doseHl) + '" data-dose-hl-unita="' + esc(unitaHl) + '">'
      + esc(p.nome || p.codice || p.id) + '</option>';
  }).join('');
  if (corrente) sel.value = corrente;
}

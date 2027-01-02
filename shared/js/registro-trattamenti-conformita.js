/**
 * Conformità di un trattamento all'etichetta. Nessun DOM e nessun Firestore:
 * dati in ingresso, colore e motivi in uscita. Non consiglia una dose.
 * @module shared/js/registro-trattamenti-conformita
 */

import {
  numeroFinito,
  dataRegistro,
  messaggioDoseFuoriRiga,
  rigaHaConferma,
  specUnita,
  eUnitaAPezzi,
  testoUnitaDosePerEttaro
} from './registro-trattamenti.js';
import { classificaStatoAmministrativo } from './registro-trattamenti-fonte.js';
import {
  MSG_ETICHETTA_COLTURA_ASSENTE,
  MSG_ETICHETTA_DA_RICONTROLLARE,
  MSG_ETICHETTA_NON_ESTRATTA,
  MSG_ETICHETTA_SENZA_COLTURA,
  messaggioColturaGenerica,
  chiaveAvversita,
  dataItalianaVisibile,
  faseCarenza,
  testoDoseInEtichetta,
  normalizzaNomeColtura,
  numeroFileEtichetta,
  preparaEtichetta,
  righePerColtura,
  caricaSchedaEtichetta,
  caricaVocabolarioColture,
  caricaIndiceEtichette,
  caricaElencoProdottiMinistero
} from './registro-trattamenti-etichetta.js';

/** Copre una stagione di trattamenti e lascia il tempo di finire le scorte. */
export { specUnita } from './registro-trattamenti.js';

export const GIORNI_AVVISO_SCADENZA = 90;

/** Tolleranza sugli arrotondamenti di dose (0,5%). */
export const TOLLERANZA_ARROTONDAMENTO = 0.005;

const CHIAVI_ORIGINE = ['doseHa', 'doseHl', 'carenza', 'massimo', 'intervallo', 'avversita'];

const PAROLE = {
  rosso: 'Errore',
  giallo: 'Attenzione',
  verde: "Conforme all'etichetta",
  grigio: 'Da completare'
};

export const PAROLA_SENZA_SCHEDA = 'Scheda etichetta non disponibile';

/** Riga del Diario o del lavoro senza miscela: manca ancora da compilare. */
export const PAROLA_DA_COMPILARE = 'Da compilare';

/** Aiuto unico per scheda mancante (title/aria, non ripetuto nel testo visibile breve). */
export const AIUTO_SCHEDA_ETICHETTA_MANCANTE =
  "GFV non ha la scheda etichetta di questo prodotto: non può controllare dose e carenza. Controlla l'etichetta autorizzata.";

/** Prodotto agganciato dall'elenco Ministero, ma senza JSON delle dosi. */
export const MSG_SCHEDA_NON_ANCORA_DISPONIBILE =
  'Scheda etichetta non ancora disponibile: dosi da controllare sull\'etichetta';

/** Parole di formulazione / marketing: da sole non bastano a proporre un prodotto. */
export const PAROLE_COMUNI_NOME_PRODOTTO = new Set([
  'gold', 'star', 'plus', 'extra', 'wg', 'wdg', 'sc', 'ec', 'disperss', 'micro'
]);

const CLASSI = {
  rosso: 'red',
  giallo: 'yellow',
  verde: 'green',
  grigio: 'grey'
};

const RANK = { rosso: 4, giallo: 3, grigio: 2, verde: 1 };

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formattaNumeroIt(value) {
  const n = numeroFinito(value);
  if (n == null) return '';
  const r = Math.round(n * 1000) / 1000;
  return String(r).replace('.', ',');
}

export function dataGiorno(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'object' && typeof value.toDate === 'function') return dataGiorno(value.toDate());
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  const t = String(value).trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  const d = dataRegistro(value);
  if (!d) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function formattaDataIt(value) {
  const d = dataGiorno(value);
  if (!d) {
    const vis = dataItalianaVisibile(value);
    return vis || '';
  }
  const gg = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return gg + '/' + mm + '/' + d.getFullYear();
}

function giorniTra(da, a) {
  const x = dataGiorno(da);
  const y = dataGiorno(a);
  if (!x || !y) return null;
  const ms = Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate());
  return Math.round(ms / 86400000);
}

function aggiungiGiorni(data, giorni) {
  const d = dataGiorno(data);
  if (!d || !Number.isFinite(giorni)) return null;
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  out.setDate(out.getDate() + giorni);
  return out;
}

function motivo(codice, colore, campo, testo) {
  return { codice, colore, campo, testo };
}

/** Stessa pulizia del nome di magazzino usata da «Leggi scheda». */
export function nomeProdottoPerRicercaScheda(nome) {
  let s = String(nome == null ? '' : nome).trim();
  s = s.replace(/^(inse\.?|insetticida|fung\.?|fungicida|erb\.?|erbicida|diserbante|conc\.?|concime)\s+/i, '');
  s = s.replace(/\bda\s+\d[\d.,]*\s*(lt|l|kg|g|ml|cl|q\.?li)?\.?\s*$/i, '');
  s = s.replace(/\b\d[\d.,]*\s*(lt|l|kg|g|ml|cl)\.?\s*$/i, '');
  return s.replace(/[.,;:]+$/g, '').replace(/\s+/g, ' ').trim();
}

/** Minuscole, senza accenti, spazi singoli. Per confronti di nomi prodotto. */
export function normalizzaNomeProdottoScheda(nome) {
  let s = nomeProdottoPerRicercaScheda(nome).toLowerCase();
  try {
    s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  } catch (e) { /* ambienti senza NFD */ }
  return s.replace(/\s+/g, ' ').trim();
}

/** Parole utili per un confronto a pezzi (ignora pezzi da 1 carattere). */
export function paroleNomeProdottoScheda(nome) {
  const q = normalizzaNomeProdottoScheda(nome);
  if (!q) return [];
  return q.split(' ').filter((p) => p.length >= 2);
}

/** Distanza di Levenshtein (tolleranza a piccoli errori di battitura). */
export function distanzaBattitura(a, b) {
  const x = String(a || '');
  const y = String(b || '');
  if (x === y) return 0;
  const n = x.length;
  const m = y.length;
  if (!n) return m;
  if (!m) return n;
  const row = new Array(m + 1);
  for (let j = 0; j <= m; j++) row[j] = j;
  for (let i = 1; i <= n; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= m; j++) {
      const tmp = row[j];
      const costo = x.charCodeAt(i - 1) === y.charCodeAt(j - 1) ? 0 : 1;
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + costo);
      prev = tmp;
    }
  }
  return row[m];
}

/**
 * Tolleranza Levenshtein unica (schede e Ministero):
 * max 1 lettera e solo per parole di almeno 6 lettere.
 */
function tolleranzaBattitura(parola) {
  const len = String(parola || '').length;
  if (len < 6) return 0;
  return 1;
}

/** Prefisso di una parola del nome, con al massimo 1 lettera sbagliata (parola ≥ 5). */
function prefissoParolaConTolleranza(parolaQuery, pezzoNome) {
  const q = String(parolaQuery || '');
  const p = String(pezzoNome || '');
  if (!q || !p) return false;
  if (p.startsWith(q)) return true;
  if (q.length < 5 || p.length < q.length) return false;
  return distanzaBattitura(q, p.slice(0, q.length)) <= 1;
}

/** Vera se la parola di ricerca coincide, è contenuta, o è a poca distanza da una parola del nome. */
export function parolaCoincideNelNome(parolaQuery, nomeNormalizzato, opzioni = {}) {
  const q = String(parolaQuery || '');
  const nome = String(nomeNormalizzato || '');
  if (!q || !nome) return false;
  const pezzi = nome.split(' ').filter(Boolean);
  // gold/star/…: solo parola intera (non «gold» dentro TIOGOLD)
  if (PAROLE_COMUNI_NOME_PRODOTTO.has(q)) {
    return pezzi.some((p) => p === q);
  }
  if (nome === q || nome.includes(q)) return true;
  const maxDist = tolleranzaBattitura(q);
  return pezzi.some((p) => {
    if (p === q || prefissoParolaConTolleranza(q, p)) return true;
    // «st» di CLINIC ST non deve agganciare «star»
    if (q.startsWith(p)) {
      if (p.length < 4 && q.length > p.length) return false;
      return true;
    }
    if (maxDist <= 0) return false;
    return distanzaBattitura(q, p) <= maxDist;
  });
}

/** Prima parola non comune del nome commerciale (es. FOLPAN in FOLPAN 80 WDG). */
export function parolaDistintivaNomeProdotto(nome) {
  const parole = paroleNomeProdottoScheda(nome);
  for (let i = 0; i < parole.length; i++) {
    const p = parole[i];
    if (PAROLE_COMUNI_NOME_PRODOTTO.has(p)) continue;
    if (/^\d+$/.test(p)) continue;
    return p;
  }
  return '';
}

function paroleQueryObbligatorie(query) {
  return paroleNomeProdottoScheda(query);
}

/**
 * Candidato valido per ricerca stretta: condivide la parola distintiva del nome
 * e tutte le parole digitate dall'utente compaiono nel nome.
 */
export function candidatoCoincideRicercaStretta(query, nomeProdotto, opzioni = {}) {
  const q = normalizzaNomeProdottoScheda(query);
  const nome = normalizzaNomeProdottoScheda(nomeProdotto);
  if (!q || !nome) return false;
  if (nome === q) return true;
  const distintiva = parolaDistintivaNomeProdotto(nome);
  if (!distintiva) return false;
  const qParole = paroleQueryObbligatorie(q);
  if (!qParole.length) return false;
  const haDistintiva = qParole.some((parola) => (
    parola === distintiva
    || parolaCoincideNelNome(parola, distintiva, opzioni)
    || parolaCoincideNelNome(distintiva, parola, opzioni)
  )) || parolaCoincideNelNome(distintiva, q, opzioni);
  if (!haDistintiva) return false;
  return qParole.every((parola) => parolaCoincideNelNome(parola, nome, opzioni));
}

/**
 * Cerca il nome nel indice delle etichette. Solo un risultato unico ed esatto
 * (maiuscole, accenti e spazi non contano). Un nome solo simile non si aggancia da solo.
 * @returns {{ numero: string, esito: 'unica'|'ambigua'|'assente' }}
 */
export function trovaRegistrazionePerNome(nome, indice) {
  const q = normalizzaNomeProdottoScheda(nome);
  if (!q) return { numero: '', esito: 'assente' };
  const prodotti = indice && Array.isArray(indice.prodotti) ? indice.prodotti : [];
  const hits = prodotti.filter((p) => normalizzaNomeProdottoScheda(p && p.nome_prodotto) === q);
  if (hits.length === 1) {
    return { numero: numeroFileEtichetta(hits[0].numero_registrazione), esito: 'unica' };
  }
  if (hits.length > 1) return { numero: '', esito: 'ambigua' };
  return { numero: '', esito: 'assente' };
}

/**
 * Prodotti dell'indice etichette per «Leggi scheda».
 * Il numero, se è solo cifre, vince. Poi nome esatto; poi contenuto intero; poi ricerca stretta
 * (parola distintiva del nome commerciale + tutte le parole digitate).
 * Una ricerca più corta di 3 caratteri non apre l'elenco parziale.
 * Tolleranza battitura: come Ministero (max 1 lettera, parole ≥ 6; prefisso ≥ 5 con 1 errore).
 * @returns {Array<{ nome_prodotto: string, numero_registrazione: string }>}
 */
export function cercaProdottiEtichetta(query, indice, opzioni = {}) {
  const grezzo = String(query == null ? '' : query).trim();
  const q = normalizzaNomeProdottoScheda(grezzo);
  const prodotti = indice && Array.isArray(indice.prodotti) ? indice.prodotti : [];
  if (!q) return [];
  const cifre = grezzo.replace(/\s+/g, '');
  if (/^\d+$/.test(cifre)) {
    const id = numeroFileEtichetta(cifre);
    return prodotti.filter((p) => numeroFileEtichetta(p && p.numero_registrazione) === id);
  }
  const esatti = prodotti.filter((p) => normalizzaNomeProdottoScheda(p && p.nome_prodotto) === q);
  if (esatti.length) return esatti;
  if (q.length < 3) return [];
  const contenuti = prodotti.filter((p) => {
    const nome = normalizzaNomeProdottoScheda(p && p.nome_prodotto);
    return nome.includes(q) && candidatoCoincideRicercaStretta(q, nome, opzioni);
  });
  const perParole = prodotti.filter((p) => candidatoCoincideRicercaStretta(q, p && p.nome_prodotto, opzioni));
  if (!contenuti.length && !perParole.length) return [];
  const visti = new Set();
  const out = [];
  contenuti.concat(perParole).forEach((p) => {
    const chiave = numeroFileEtichetta(p && p.numero_registrazione)
      || normalizzaNomeProdottoScheda(p && p.nome_prodotto);
    if (!chiave || visti.has(chiave)) return;
    visti.add(chiave);
    out.push(p);
  });
  return out;
}

/**
 * Priorità elenco: con scheda (dosi), poi autorizzati, poi revocati/scaduti/sospesi.
 * @param {Array<object>} lista
 * @returns {Array<object>}
 */
export function ordinaRisultatiRicercaProdotti(lista) {
  const rank = (p) => {
    if (p && p.haScheda) return 0;
    const cls = classificaStatoAmministrativo(p && p.stato);
    if (cls === 'autorizzato' || cls === 'non_verificato') return 1;
    return 2;
  };
  return (lista || []).slice().sort((a, b) => rank(a) - rank(b));
}

/**
 * Unisce schede + Ministero senza doppioni (chiave = numero registrazione).
 * @param {Array<object>} daSchede
 * @param {Array<object>} daMinistero
 * @param {Set<string>|string[]} numeriConScheda numeri presenti in indice.json
 */
export function unisciRisultatiRicercaProdotti(daSchede, daMinistero, numeriConScheda) {
  const setSchede = numeriConScheda instanceof Set
    ? numeriConScheda
    : new Set((numeriConScheda || []).map((n) => numeroFileEtichetta(n)).filter(Boolean));
  const byNum = new Map();
  (daMinistero || []).forEach((p) => {
    const id = numeroFileEtichetta(p && p.numero_registrazione);
    if (!id) return;
    byNum.set(id, Object.assign({}, p, { haScheda: setSchede.has(id) }));
  });
  (daSchede || []).forEach((p) => {
    const id = numeroFileEtichetta(p && p.numero_registrazione);
    if (!id) return;
    const prev = byNum.get(id);
    if (prev) {
      byNum.set(id, Object.assign({}, prev, p, {
        haScheda: true,
        stato: prev.stato || p.stato || '',
        scadenza: prev.scadenza || p.scadenza || '',
        decorrenza_revoca: prev.decorrenza_revoca || p.decorrenza_revoca || ''
      }));
    } else {
      byNum.set(id, Object.assign({}, p, { haScheda: true }));
    }
  });
  return ordinaRisultatiRicercaProdotti(Array.from(byNum.values()));
}

/**
 * Come unisci, poi mette prima i prodotti della coltura del terreno.
 * @param {Array<object>} unificati
 * @param {string} categoriaTerreno vite|frutta|olivo|seminativi|orticole|altro|''
 * @param {Record<string, string[]>|null} mappaColture da colture-prodotti.json
 */
export function ordinaRisultatiPerColturaTerreno(unificati, categoriaTerreno, mappaColture) {
  const cat = String(categoriaTerreno || '').trim().toLowerCase();
  if (!cat) return ordinaRisultatiRicercaProdotti(unificati);
  const mappa = (mappaColture && mappaColture.colture) || mappaColture || {};
  const adatti = [];
  const altri = [];
  (unificati || []).forEach((p) => {
    const id = numeroFileEtichetta(p && p.numero_registrazione);
    const cats = id && Array.isArray(mappa[id]) ? mappa[id] : (p.coltureCategorie || []);
    const adatto = cats.map((c) => String(c || '').toLowerCase()).includes(cat);
    const voce = Object.assign({}, p, { adattoColtura: adatto, categoriaColtura: adatto ? cat : '' });
    if (adatto) adatti.push(voce);
    else altri.push(voce);
  });
  return ordinaRisultatiRicercaProdotti(adatti).concat(ordinaRisultatiRicercaProdotti(altri));
}

/**
 * Prodotto ancora scegliibile nella miscela: autorizzato alla data del trattamento
 * (o a oggi). Revocato, scaduto o sospeso restano fuori dalla scelta.
 * @param {object} prodotto
 * @param {string|Date} [dataRiferimento]
 * @returns {boolean}
 */
export function prodottoSelezionabileMiscela(prodotto, dataRiferimento) {
  if (!prodotto) return false;
  const cls = classificaStatoAmministrativo(prodotto.stato);
  const giorno = dataGiorno(dataRiferimento) || dataGiorno(new Date());
  const revoca = dataGiorno(prodotto.dataDecorrenzaRevoca || prodotto.decorrenza_revoca);
  const scadenza = dataGiorno(prodotto.dataScadenzaAutorizzazione || prodotto.scadenza);
  if (cls === 'sospeso') return false;
  if (cls === 'revocato') {
    return !!(revoca && giorno && revoca.getTime() > giorno.getTime());
  }
  if (cls === 'scaduto') {
    return !!(scadenza && giorno && scadenza.getTime() >= giorno.getTime());
  }
  if (revoca && giorno && revoca.getTime() <= giorno.getTime()) return false;
  if (scadenza && giorno && scadenza.getTime() < giorno.getTime()) return false;
  return true;
}

export function filtraProdottiSelezionabiliMiscela(lista, dataRiferimento) {
  return (lista || []).filter((p) => prodottoSelezionabileMiscela(p, dataRiferimento));
}

/**
 * Ricerca unica: schede con dosi + elenco Ministero, senza doppioni.
 * @returns {Array<object>}
 */
export function cercaProdottiUnificata(query, indice, elenco, opzioni = {}) {
  const prodottiIndice = indice && Array.isArray(indice.prodotti) ? indice.prodotti : [];
  const numeriScheda = new Set(
    prodottiIndice.map((p) => numeroFileEtichetta(p && p.numero_registrazione)).filter(Boolean)
  );
  const daSchede = cercaProdottiEtichetta(query, indice, opzioni);
  const daMinistero = cercaProdottiElencoMinistero(query, elenco);
  let unificati = unisciRisultatiRicercaProdotti(daSchede, daMinistero, numeriScheda);
  if (opzioni.categoriaTerreno) {
    unificati = ordinaRisultatiPerColturaTerreno(
      unificati,
      opzioni.categoriaTerreno,
      opzioni.mappaColture || null
    );
  }
  if (opzioni.soloSelezionabili === true) {
    unificati = filtraProdottiSelezionabiliMiscela(unificati, opzioni.dataTrattamento);
  }
  const limite = opzioni.limite > 0 ? opzioni.limite : 0;
  return limite ? unificati.slice(0, limite) : unificati;
}

/**
 * Suggerimenti mentre si digita: solo inizio di parola del nome
 * (dalla 5ª lettera anche con 1 errore). Niente lettere in mezzo (fol ≠ SULFOLAC).
 * @returns {0|1|2} 0 = prefisso esatto, 1 = solo con tolleranza, 2 = non coincide
 */
export function gradoPrefissoSuggerimento(query, nomeProdotto) {
  const qParole = paroleNomeProdottoScheda(query);
  const nome = normalizzaNomeProdottoScheda(nomeProdotto);
  if (!qParole.length || !nome) return 2;
  const pezzi = nome.split(' ').filter(Boolean);
  let soloTolleranza = false;
  for (let i = 0; i < qParole.length; i++) {
    const parola = qParole[i];
    if (pezzi.some((p) => p.startsWith(parola))) continue;
    if (pezzi.some((p) => prefissoParolaConTolleranza(parola, p))) {
      soloTolleranza = true;
      continue;
    }
    return 2;
  }
  return soloTolleranza ? 1 : 0;
}

function rankStatoSuggerimento(p) {
  if (p && p.haScheda) return 0;
  const cls = classificaStatoAmministrativo(p && p.stato);
  if (cls === 'autorizzato' || cls === 'non_verificato') return 1;
  return 2;
}

/**
 * Elenco suggerimenti (max 10): prefisso di parola, poi coltura, esattezza, stato.
 */
export function cercaProdottiSuggerimenti(query, indice, elenco, opzioni = {}) {
  const grezzo = String(query == null ? '' : query).trim();
  const q = normalizzaNomeProdottoScheda(grezzo);
  if (!q || q.length < 3) return [];
  const cifre = grezzo.replace(/\s+/g, '');
  if (/^\d+$/.test(cifre)) {
    return cercaProdottiUnificata(grezzo, indice, elenco, Object.assign({}, opzioni, {
      limite: opzioni.limite > 0 ? opzioni.limite : 10
    }));
  }
  const prodottiIndice = indice && Array.isArray(indice.prodotti) ? indice.prodotti : [];
  const numeriScheda = new Set(
    prodottiIndice.map((p) => numeroFileEtichetta(p && p.numero_registrazione)).filter(Boolean)
  );
  const daSchede = prodottiIndice.filter((p) => gradoPrefissoSuggerimento(q, p && p.nome_prodotto) < 2);
  const daMinistero = normalizzaVociElencoMinistero(elenco)
    .filter((p) => gradoPrefissoSuggerimento(q, p && p.nome_prodotto) < 2);
  let unificati = unisciRisultatiRicercaProdotti(daSchede, daMinistero, numeriScheda);
  const cat = String(opzioni.categoriaTerreno || '').trim().toLowerCase();
  const mappa = (opzioni.mappaColture && opzioni.mappaColture.colture)
    || opzioni.mappaColture
    || {};
  unificati = unificati.map((p) => {
    const id = numeroFileEtichetta(p && p.numero_registrazione);
    const cats = id && Array.isArray(mappa[id]) ? mappa[id] : (p.coltureCategorie || []);
    const adatto = !!(cat && cats.map((c) => String(c || '').toLowerCase()).includes(cat));
    return Object.assign({}, p, {
      adattoColtura: adatto,
      categoriaColtura: adatto ? cat : '',
      _gradoPrefisso: gradoPrefissoSuggerimento(q, p && p.nome_prodotto)
    });
  });
  unificati.sort((a, b) => {
    const adA = a.adattoColtura ? 0 : 1;
    const adB = b.adattoColtura ? 0 : 1;
    if (adA !== adB) return adA - adB;
    if (a._gradoPrefisso !== b._gradoPrefisso) return a._gradoPrefisso - b._gradoPrefisso;
    return rankStatoSuggerimento(a) - rankStatoSuggerimento(b);
  });
  if (opzioni.soloSelezionabili === true) {
    unificati = filtraProdottiSelezionabiliMiscela(unificati, opzioni.dataTrattamento);
  }
  const limite = opzioni.limite > 0 ? opzioni.limite : 10;
  return unificati.slice(0, limite).map((p) => {
    const copia = Object.assign({}, p);
    delete copia._gradoPrefisso;
    return copia;
  });
}

/**
 * Come cercaProdottiEtichetta, ma sull'elenco completo Ministero (tuple o oggetti).
 * Stessa tolleranza delle schede; oltre 8 candidati gli autorizzati vengono prima.
 * @returns {Array<{ nome_prodotto: string, numero_registrazione: string, stato?: string, scadenza?: string, decorrenza_revoca?: string }>}
 */
export function cercaProdottiElencoMinistero(query, elenco) {
  const prodotti = normalizzaVociElencoMinistero(elenco);
  const hits = cercaProdottiEtichetta(query, { prodotti });
  if (hits.length <= 8) return hits;
  const autorizzati = [];
  const altri = [];
  hits.forEach((p) => {
    if (classificaStatoAmministrativo(p && p.stato) === 'autorizzato') autorizzati.push(p);
    else altri.push(p);
  });
  return autorizzati.concat(altri);
}

/** Converte le tuple open data in oggetti usati dalla ricerca. */
export function normalizzaVociElencoMinistero(elenco) {
  const grezze = elenco && Array.isArray(elenco.prodotti)
    ? elenco.prodotti
    : (Array.isArray(elenco) ? elenco : []);
  return grezze.map((row) => {
    if (!row) return null;
    if (Array.isArray(row)) {
      return {
        numero_registrazione: row[0],
        nome_prodotto: row[1],
        stato: row[2] || '',
        scadenza: row[3] || '',
        decorrenza_revoca: row[4] || '',
        attivita: row[5] || '',
        sostanze: row[6] || ''
      };
    }
    return {
      numero_registrazione: row.numero_registrazione || row.numeroRegistrazione || '',
      nome_prodotto: row.nome_prodotto || row.nomeProdotto || row.denominazione || '',
      stato: row.stato || '',
      scadenza: row.scadenza || row.dataScadenzaAutorizzazione || '',
      decorrenza_revoca: row.decorrenza_revoca || row.dataDecorrenzaRevoca || '',
      attivita: row.attivita || '',
      sostanze: row.sostanze || ''
    };
  }).filter((p) => p && (p.nome_prodotto || p.numero_registrazione));
}

/** Voce elenco per numero di registrazione (lazy: riceve elenco già caricato). */
export function voceElencoPerNumero(numero, elenco) {
  const id = numeroFileEtichetta(numero);
  if (!id) return null;
  const prodotti = normalizzaVociElencoMinistero(elenco);
  return prodotti.find((p) => numeroFileEtichetta(p.numero_registrazione) === id) || null;
}

function unitaBreve(spec) {
  if (!spec) return '';
  if (spec.pezzi) return spec.breve || spec.fam;
  if (spec.fam === 'massa') return spec.fattore === 1000 ? 'kg' : 'g';
  return spec.fattore === 1000 ? 'l' : 'ml';
}

function testoUnitaMancante(righeEtichetta) {
  const comune = unitaComuneDelleRighe(righeEtichetta);
  if (comune && !comune.ambigua && eUnitaAPezzi(comune.testo || comune.breve)) {
    return 'Unità mancante: scegli ' + testoUnitaDosePerEttaro(comune.testo || comune.breve);
  }
  return 'Unità mancante: scegli kg o L';
}

function testoUnitaDiverse(riga, righeEtichetta) {
  const comune = unitaComuneDelleRighe(righeEtichetta);
  if ((comune && !comune.ambigua && eUnitaAPezzi(comune.testo || comune.breve))
    || eUnitaAPezzi(riga && riga.unitaDosaggio)) {
    const attesa = comune && !comune.ambigua
      ? (testoUnitaDosePerEttaro(comune.testo || comune.breve) || comune.testo)
      : '';
    return attesa
      ? 'Unità diverse da quelle dell\'etichetta: usa ' + attesa
      : 'Unità diverse da quelle dell\'etichetta';
  }
  return 'Unità diverse da quelle dell\'etichetta';
}

function testoIntervallo(voci) {
  return voci.map((voce) => {
    const unita = voce.unita ? ' ' + voce.unita : '';
    let intervallo;
    if (voce.min != null && voce.max != null) {
      intervallo = Number(voce.min) === Number(voce.max)
        ? formattaNumeroIt(voce.min) + unita
        : formattaNumeroIt(voce.min) + '–' + formattaNumeroIt(voce.max) + unita;
    } else if (voce.max != null) intervallo = 'fino a ' + formattaNumeroIt(voce.max) + unita;
    else intervallo = 'almeno ' + formattaNumeroIt(voce.min) + unita;
    if (voce.condizione) intervallo += ' (' + String(voce.condizione).trim() + ')';
    return intervallo;
  }).join('; ');
}

function dentro(valore, min, max) {
  const tol = TOLLERANZA_ARROTONDAMENTO;
  const basso = min == null ? -Infinity : min - Math.abs(min) * tol;
  const alto = max == null ? Infinity : max + Math.abs(max) * tol;
  return valore >= basso && valore <= alto;
}

function voceUtile(v) {
  if (!v || typeof v !== 'object') return null;
  const min = numeroFinito(v.min);
  const max = numeroFinito(v.max);
  if (min == null && max == null && v.non_necessario !== true && v.giorni == null && v.numero == null) return null;
  return v;
}

function idRigaOrigine(origine) {
  if (!origine || typeof origine !== 'object') return '';
  for (let i = 0; i < CHIAVI_ORIGINE.length; i += 1) {
    const voce = origine[CHIAVI_ORIGINE[i]];
    if (voce && voce.idRiga != null && String(voce.idRiga).trim()) return String(voce.idRiga).trim();
  }
  return '';
}

function colturaDi(input) {
  const riga = input.riga || {};
  const trattamento = input.trattamento || {};
  const rif = riga.riferimentoRiga || {};
  return String(rif.colturaScheda || riga.specieUsata || trattamento.specieUsata || '').trim();
}

function avversitaDi(riga) {
  return String((riga && riga.avversita) || '').trim();
}

function eAvversitaAltra(testo) {
  const n = normalizzaNomeColtura(testo);
  return n === 'altra' || n.startsWith('altra ');
}

function firmaRiga(riga) {
  const liste = ['dose_ha', 'dose_hl', 'carenza', 'max_trattamenti', 'intervallo_giorni'];
  const out = {};
  liste.forEach((nome) => {
    out[nome] = (riga[nome] || []).map((v) => ({
      min: v.min == null ? null : v.min,
      max: v.max == null ? null : v.max,
      unita: v.unita || '',
      giorni: v.giorni == null ? null : v.giorni,
      non_necessario: v.non_necessario === true,
      numero: v.numero == null ? null : v.numero,
      periodo: v.periodo || '',
      condizione: v.condizione || '',
      testo: v.testo || ''
    }));
  });
  return JSON.stringify(out);
}

function stessoCampo(a, b) {
  const ta = a && a.terrenoId != null ? String(a.terrenoId) : '';
  const tb = b && b.terrenoId != null ? String(b.terrenoId) : '';
  if (!ta || !tb) return !ta && !tb;
  return ta === tb;
}

function coloreDi(motivi, doseOk) {
  let best = doseOk ? 'verde' : 'grigio';
  (motivi || []).forEach((m) => {
    if (m && m.colore && RANK[m.colore] > RANK[best]) best = m.colore;
  });
  return best;
}

/**
 * Trova la riga d'etichetta. Non ne sceglie una a caso se i valori divergono.
 * @returns {{ riga: object|null, blocco: object|null }}
 */
export function trovaRigaEtichetta(input = {}) {
  if (input.rigaEtichetta) return { riga: input.rigaEtichetta, blocco: null };
  const scheda = input.scheda;
  if (!scheda || !Array.isArray(scheda.righe)) {
    return {
      riga: null,
      blocco: motivo('scheda_mancante', 'grigio', null, AIUTO_SCHEDA_ETICHETTA_MANCANTE)
    };
  }
  const id = idRigaOrigine(input.riga && input.riga.origineValori);
  if (id) {
    const trovata = scheda.righe.find((riga) => riga && String(riga.id) === id);
    if (trovata) return { riga: trovata, blocco: null };
  }
  const coltura = colturaDi(input);
  const vista = preparaEtichetta({
    scheda,
    coltura,
    vocabolario: input.vocabolario,
    avversitaScelta: '',
    dataRevisione: input.dataRevisione
  });
  if (vista.stato === 'da-ricontrollare') {
    return { riga: null, blocco: motivo('da_ricontrollare', 'grigio', null, MSG_ETICHETTA_DA_RICONTROLLARE) };
  }
  if (vista.stato === 'senza-coltura') {
    return { riga: null, blocco: motivo('senza_coltura', 'grigio', null, MSG_ETICHETTA_SENZA_COLTURA) };
  }
  if (vista.stato === 'non-estratta') {
    return { riga: null, blocco: motivo('coltura_non_estratta', 'grigio', null, MSG_ETICHETTA_NON_ESTRATTA) };
  }
  if (vista.stato === 'coltura-generica') {
    return {
      riga: null,
      blocco: motivo('coltura_generica', 'grigio', null, vista.messaggio || messaggioColturaGenerica(coltura))
    };
  }
  if (vista.stato === 'coltura-assente') {
    return { riga: null, blocco: motivo('coltura_assente', 'rosso', null, MSG_ETICHETTA_COLTURA_ASSENTE) };
  }
  const righe = righePerColtura(scheda, coltura, input.vocabolario);
  const avversita = avversitaDi(input.riga);
  if (!avversita) {
    if (righe.length === 1 || (vista.avversita || []).length <= 1) {
      const unica = righe.length === 1 ? righe : righe.filter((riga) => chiaveAvversita(riga) === (vista.avversita[0] && vista.avversita[0].chiave));
      if (unica.length === 1) return { riga: unica[0], blocco: null };
      if (unica.length > 1 && new Set(unica.map(firmaRiga)).size === 1) return { riga: unica[0], blocco: null };
    }
    return {
      riga: null,
      candidate: righe,
      blocco: motivo('riga_ambigua', 'grigio', null, "Più righe d'etichetta possibili: scegli l'avversità")
    };
  }
  if (eAvversitaAltra(avversita) || !(vista.avversita || []).some((a) => a.chiave === chiaveAvversita({ avversita }))) {
    return {
      riga: null,
      blocco: motivo('avversita_altra', 'rosso', 'avversita', "Avversità non presente in etichetta per questa coltura")
    };
  }
  const filtrate = righe.filter((riga) => chiaveAvversita(riga) === chiaveAvversita({ avversita }));
  if (!filtrate.length) {
    return {
      riga: null,
      blocco: motivo('avversita_altra', 'rosso', 'avversita', "Avversità non presente in etichetta per questa coltura")
    };
  }
  if (filtrate.length > 1 && new Set(filtrate.map(firmaRiga)).size > 1) {
    return {
      riga: null,
      candidate: filtrate,
      blocco: motivo('riga_ambigua', 'grigio', null, "Più righe d'etichetta possibili: scegli l'avversità")
    };
  }
  return { riga: filtrate[0], blocco: null };
}

function firmaDose(riga) {
  return JSON.stringify(['dose_ha', 'dose_hl'].map((nome) => (riga[nome] || []).map((v) => ({
    min: v && v.min != null ? v.min : null,
    max: v && v.max != null ? v.max : null,
    unita: (v && v.unita) || '',
    condizione: (v && v.condizione) || ''
  }))));
}

function raggruppaDose(righe) {
  const map = new Map();
  (righe || []).forEach((riga) => {
    const chiave = firmaDose(riga);
    if (!map.has(chiave)) map.set(chiave, []);
    map.get(chiave).push(riga);
  });
  return [...map.values()];
}

function unitaComuneDelleRighe(righe) {
  const unita = [];
  (righe || []).forEach((riga) => {
    (riga.dose_ha || []).forEach((v) => {
      if (!v || (v.min == null && v.max == null)) return;
      const u = String(v.unita || '').trim().toLowerCase();
      if (u) unita.push(u);
    });
  });
  if (!unita.length) return null;
  const prima = specUnita(unita[0]);
  if (!prima) return { ambigua: true };
  const stessa = unita.every((u) => {
    const spec = specUnita(u);
    return spec && spec.fam === prima.fam && spec.fattore === prima.fattore && (spec.per || 'ha') === (prima.per || 'ha');
  });
  if (!stessa) return { ambigua: true };
  return { ambigua: false, breve: unitaBreve(prima), testo: unita[0] };
}

/** Se la riga non ha unità, usa quella unica dell'etichetta. Mai tra massa e volume. */
function rigaConUnita(riga, righeEtichetta, motivi) {
  const base = riga && typeof riga === 'object' ? riga : {};
  if (specUnita(base.unitaDosaggio)) return base;
  if (numeroFinito(base.dosaggio) == null) return base;
  const comune = unitaComuneDelleRighe(righeEtichetta);
  if (!comune) return base;
  if (comune.ambigua) {
    if (!motivi.some((m) => m.codice === 'unita_mancante')) {
      motivi.push(motivo('unita_mancante', 'grigio', 'doseHa', testoUnitaMancante(righeEtichetta)));
    }
    return base;
  }
  if (!motivi.some((m) => m.codice === 'unita_da_etichetta')) {
    motivi.push(motivo('unita_da_etichetta', null, 'doseHa', "Unità presa dall'etichetta: " + comune.testo));
  }
  return Object.assign({}, base, { unitaDosaggio: comune.breve });
}

function prefissoAvversita(gruppo) {
  const nomi = [...new Set((gruppo || []).map((r) => String(r.avversita || '').trim()).filter(Boolean))];
  return nomi.length ? nomi.join(', ') + ': ' : '';
}

/** Motivo di dose vuota con la dose d'etichetta in coda, se l'etichetta ne ha una. */
function motivoDoseVuota(codice, colore, campo, testo, rigaEtichetta) {
  const inEtichetta = testoDoseInEtichetta(rigaEtichetta);
  const m = motivo(codice, colore, campo, inEtichetta ? testo + '. ' + inEtichetta : testo);
  if (inEtichetta) m.doseEtichetta = inEtichetta;
  return m;
}

/** Nota sotto la dose vuota: solo se l'esito indica una sola dose d'etichetta. */
export function notaDoseEtichettaDaEsito(esito) {
  const testi = [...new Set(((esito && esito.motivi) || [])
    .map((m) => m && m.doseEtichetta)
    .filter(Boolean))];
  return testi.length === 1 ? testi[0] : '';
}

function controllaDoseHa(riga, rigaEtichetta, motivi) {
  const voci = (rigaEtichetta.dose_ha || []).map(voceUtile).filter((v) => v && (v.min != null || v.max != null));
  const dose = numeroFinito(riga && riga.dosaggio);
  const specDose = specUnita(riga && riga.unitaDosaggio);
  if (!voci.length) {
    motivi.push(motivo('dose_non_indicata', 'grigio', 'doseHa', 'Dose per ettaro non presente in etichetta, non verificabile'));
    return false;
  }
  if (dose == null) {
    motivi.push(motivoDoseVuota('dose_non_indicata', 'grigio', 'doseHa', 'Dose per ettaro non indicata, non verificabile', rigaEtichetta));
    return false;
  }
  if (!specDose) {
    if (!motivi.some((m) => m.codice === 'unita_mancante')) {
      motivi.push(motivo('unita_mancante', 'grigio', 'doseHa', testoUnitaMancante([rigaEtichetta])));
    }
    return false;
  }
  if (specDose.per && specDose.per !== 'ha') {
    motivi.push(motivo('unita_diverse', 'grigio', 'doseHa', testoUnitaDiverse(riga, [rigaEtichetta])));
    return false;
  }
  const doseBase = dose * specDose.fattore;
  const confrontabili = [];
  voci.forEach((voce) => {
    const spec = specUnita(voce.unita || 'kg/ha');
    if (!spec || spec.per === 'hl' || spec.fam !== specDose.fam) return;
    confrontabili.push({ voce, spec, baseMin: voce.min == null ? null : Number(voce.min) * spec.fattore, baseMax: voce.max == null ? null : Number(voce.max) * spec.fattore });
  });
  if (!confrontabili.length) {
    motivi.push(motivo('unita_diverse', 'grigio', 'doseHa', testoUnitaDiverse(riga, [rigaEtichetta])));
    return false;
  }
  const interne = confrontabili.filter((c) => dentro(doseBase, c.baseMin, c.baseMax));
  if (!interne.length) {
    const spec = confrontabili[0].spec;
    const doseVis = doseBase / spec.fattore;
    const unita = confrontabili[0].voce.unita || (unitaBreve(spec) + '/ha');
    motivi.push(motivo(
      'dose_fuori',
      'rosso',
      'doseHa',
      'Dose ' + formattaNumeroIt(doseVis) + ' ' + unita + " fuori dall'intervallo d'etichetta (" + testoIntervallo(confrontabili.map((c) => c.voce)) + ')'
    ));
    return false;
  }
  const senzaCondizione = interne.some((c) => !String(c.voce.condizione || '').trim());
  if (!senzaCondizione) {
    const condizioni = [...new Set(interne.map((c) => String(c.voce.condizione).trim()).filter(Boolean))];
    motivi.push(motivo(
      'dose_con_condizione',
      'giallo',
      'doseHa',
      'Dose ' + formattaNumeroIt(dose) + ' ' + (riga.unitaDosaggio || '') + '/ha è nell\'intervallo d\'etichetta solo con la condizione «' + condizioni.join('», «') + '»'
    ));
  }
  return true;
}

/**
 * Volume d'acqua di riferimento (hl/ha) se ricavabile da dose/ha e dose/hl della stessa riga,
 * oppure dal campo volume_acqua.
 * @returns {number|null}
 */
export function volumeAcquaRiferimentoHlDaEtichetta(rigaEtichetta) {
  if (!rigaEtichetta) return null;
  const volumi = Array.isArray(rigaEtichetta.volume_acqua) ? rigaEtichetta.volume_acqua : [];
  for (let i = 0; i < volumi.length; i++) {
    const v = volumi[i];
    if (!v) continue;
    const min = numeroFinito(v.min);
    const max = numeroFinito(v.max);
    const n = min != null ? min : max;
    if (n == null) continue;
    if (min != null && max != null && Math.abs(min - max) > 1e-9) continue;
    const unita = String(v.unita || 'l/ha').toLowerCase().replace(/\s+/g, '');
    if (unita === 'hl/ha' || unita === 'ettolitri/ha') return n;
    if (unita === 'l/ha' || unita === 'lt/ha' || unita === 'litri/ha') return n / 100;
  }
  const doseHa = (rigaEtichetta.dose_ha || []).map(voceUtile).filter((v) => v && (v.min != null || v.max != null));
  const doseHl = (rigaEtichetta.dose_hl || []).map(voceUtile).filter((v) => v && (v.min != null || v.max != null));
  if (!doseHa.length || !doseHl.length) return null;
  const ha = doseHa[0];
  const hl = doseHl[0];
  const specHa = specUnita(ha.unita || 'kg/ha');
  const specHl = specUnita(hl.unita || 'g/hl');
  if (!specHa || !specHl || specHa.fam !== specHl.fam) return null;
  const midHa = ((ha.min != null ? Number(ha.min) : Number(ha.max))
    + (ha.max != null ? Number(ha.max) : Number(ha.min))) / 2;
  const midHl = ((hl.min != null ? Number(hl.min) : Number(hl.max))
    + (hl.max != null ? Number(hl.max) : Number(hl.min))) / 2;
  const baseHa = midHa * specHa.fattore;
  const baseHl = midHl * specHl.fattore;
  if (!(baseHl > 0) || !Number.isFinite(baseHa)) return null;
  const rif = baseHa / baseHl;
  if (!Number.isFinite(rif) || rif <= 0) return null;
  return Math.round(rif * 100) / 100;
}

function etichettaHaDosePerEttaro(rigaEtichetta) {
  const voci = (rigaEtichetta && rigaEtichetta.dose_ha) || [];
  return voci.some((v) => {
    const u = voceUtile(v);
    return u && (u.min != null || u.max != null);
  });
}

function controllaDoseHl(trattamento, riga, rigaEtichetta, motivi, doseHaOk) {
  if (eUnitaAPezzi(riga && riga.unitaDosaggio)) return;
  const voci = (rigaEtichetta.dose_hl || []).map(voceUtile).filter((v) => v && (v.min != null || v.max != null));
  if (!voci.length) return;
  const hl = numeroFinito(trattamento && trattamento.acquaEttolitriPerEttaro);
  const dose = numeroFinito(riga && riga.dosaggio);
  const specDose = specUnita(riga && riga.unitaDosaggio);
  if (dose == null) {
    const testo = 'Dose per ettolitro: dose non indicata, non verificabile';
    motivi.push(etichettaHaDosePerEttaro(rigaEtichetta)
      ? motivo('dose_hl_non_verificabile', null, 'doseHl', testo)
      : motivoDoseVuota('dose_hl_non_verificabile', null, 'doseHl', testo, rigaEtichetta));
    return;
  }
  if (!specDose) {
    if (!motivi.some((m) => m.codice === 'unita_mancante')) {
      motivi.push(motivo('unita_mancante', 'grigio', 'doseHl', 'Unità mancante: scegli kg o L'));
    }
    return;
  }
  if (hl == null || hl <= 0) {
    motivi.push(motivo('dose_hl_non_verificabile', null, 'doseHl', 'Dose per ettolitro: acqua (hl/ha) non indicata, non verificabile'));
    return;
  }
  const perHl = (dose * specDose.fattore) / hl;
  const confrontabili = [];
  voci.forEach((voce) => {
    const spec = specUnita(voce.unita || 'g/hl');
    if (!spec || spec.fam !== specDose.fam) return;
    confrontabili.push({
      voce,
      spec,
      baseMin: voce.min == null ? null : Number(voce.min) * spec.fattore,
      baseMax: voce.max == null ? null : Number(voce.max) * spec.fattore
    });
  });
  if (!confrontabili.length) {
    motivi.push(motivo('unita_diverse', 'grigio', 'doseHl', "Unità diverse da quelle dell'etichetta"));
    return;
  }
  const interne = confrontabili.filter((c) => dentro(perHl, c.baseMin, c.baseMax));
  if (!interne.length) {
    const spec = confrontabili[0].spec;
    const vis = perHl / spec.fattore;
    const unita = confrontabili[0].voce.unita || (unitaBreve(spec) + '/hl');
    const intervallo = testoIntervallo(confrontabili.map((c) => c.voce));
    // Con dose/ha in etichetta il colore lo decide solo la dose/ha: g/hl è informativo.
    // Rosso per g/hl solo quando l'etichetta dà solo la dose per ettolitro.
    const soloHl = !etichettaHaDosePerEttaro(rigaEtichetta);
    if (!soloHl) {
      if (doseHaOk) {
        const mid = confrontabili.reduce((acc, c) => {
          const a = c.baseMin != null ? c.baseMin : c.baseMax;
          const b = c.baseMax != null ? c.baseMax : c.baseMin;
          return acc + (((a != null ? a : 0) + (b != null ? b : 0)) / 2);
        }, 0) / confrontabili.length;
        const piuConcentrata = perHl > mid;
        const testo = 'Con ' + formattaNumeroIt(hl) + ' hl/ha d\'acqua la miscela è '
          + (piuConcentrata ? 'più concentrata' : 'più diluita')
          + ' (' + formattaNumeroIt(vis) + ' ' + unita
          + '); la dose per ettaro è quella dell\'etichetta.';
        motivi.push(motivo('dose_hl_info', null, 'doseHl', testo));
      }
      return;
    }
    motivi.push(motivo(
      'dose_hl_fuori',
      'rosso',
      'doseHl',
      'Dose ' + formattaNumeroIt(vis) + ' ' + unita + " fuori dall'intervallo d'etichetta (" + intervallo + ')'
    ));
    return;
  }
  const senzaCondizione = interne.some((c) => !String(c.voce.condizione || '').trim());
  if (!senzaCondizione) {
    const condizioni = [...new Set(interne.map((c) => String(c.voce.condizione).trim()).filter(Boolean))];
    motivi.push(motivo(
      'dose_hl_con_condizione',
      'giallo',
      'doseHl',
      'Dose per ettolitro nell\'intervallo d\'etichetta solo con la condizione «' + condizioni.join('», «') + '»'
    ));
  }
}

function controllaCarenza(trattamento, rigaEtichetta, dataRaccolta, motivi) {
  // Una carenza a fase della pianta non ha giorni: si segnala, non si conta mai come 0.
  [...new Set((rigaEtichetta.carenza || []).map(faseCarenza).filter(Boolean))].forEach((fase) => {
    motivi.push(motivo('carenza_a_fase', null, 'carenza', 'Carenza in etichetta: ' + fase + ' — controlla la fase della coltura'));
  });
  const voci = (rigaEtichetta.carenza || []).filter((v) => v && (v.non_necessario === true || numeroFinito(v.giorni) != null));
  if (!voci.length) return;
  if (voci.some((v) => v.non_necessario === true && !String(v.condizione || '').trim())) return;
  const conGiorni = voci.filter((v) => v.non_necessario !== true && numeroFinito(v.giorni) != null);
  if (!conGiorni.length) {
    const cond = voci.map((v) => String(v.condizione || '').trim()).filter(Boolean);
    if (cond.length) {
      motivi.push(motivo('carenza_condizione', null, 'carenza', 'Carenza non necessaria solo con la condizione «' + cond.join('», «') + '»'));
    }
    return;
  }
  const dataT = dataGiorno(trattamento && trattamento.data);
  const raccolta = dataGiorno(dataRaccolta);
  if (!raccolta || !dataT) {
    const giorni = Math.max(...conGiorni.map((v) => Number(v.giorni)));
    const dal = dataT ? formattaDataIt(aggiungiGiorni(dataT, giorni)) : '';
    motivi.push(motivo(
      'carenza_non_verificabile',
      null,
      'carenza',
      'Carenza: data di raccolta non registrata, non verificabile' + (dal ? '. Si potrà raccogliere dal ' + dal : '')
    ));
    return;
  }
  const giorni = giorniTra(dataT, raccolta);
  const rispettate = conGiorni.filter((v) => giorni >= Number(v.giorni));
  if (rispettate.length) {
    if (!rispettate.some((v) => !String(v.condizione || '').trim())) {
      const cond = [...new Set(rispettate.map((v) => String(v.condizione).trim()).filter(Boolean))];
      if (cond.length) {
        motivi.push(motivo('carenza_condizione', 'giallo', 'carenza', 'Carenza rispettata solo con la condizione «' + cond.join('», «') + '»'));
      }
    }
    return;
  }
  const richiesti = Math.max(...conGiorni.map((v) => Number(v.giorni)));
  motivi.push(motivo(
    'carenza_non_rispettata',
    'rosso',
    'carenza',
    'Carenza non rispettata: raccolta il ' + formattaDataIt(raccolta) + ', ' + giorni + ' giorni dopo il trattamento; in etichetta ' + formattaNumeroIt(richiesti) + ' giorni'
  ));
}

function notaPeriodo(periodo) {
  const n = normalizzaNomeColtura(periodo);
  if (!n) return 'periodo non indicato; conteggio sull\'anno solare';
  if (n === 'anno' || n === 'ogni 2 anni') return '';
  return 'conteggio sull\'anno solare';
}

function finestraPeriodo(periodo, data) {
  const n = normalizzaNomeColtura(periodo);
  if (n === 'ogni 2 anni') return { tipo: 'giorni', giorni: 730 };
  return { tipo: 'anno', anno: data ? data.getFullYear() : null };
}

function numeroConteggio(voce) {
  if (!voce) return '';
  const rif = voce.riferimentoRiga && typeof voce.riferimentoRiga === 'object' ? voce.riferimentoRiga : null;
  return numeroFileEtichetta(
    voce.numeroRegistrazioneLetto || voce.numeroRegistrazione || (rif && rif.numeroRegistrazione) || ''
  );
}

/** Annullato o eliminato esce. Errore, da completare e pianificato restano nel conto. */
function passaggioFuoriConteggio(passaggio) {
  if (!passaggio) return true;
  if (passaggio.eliminato === true) return true;
  const stato = String(passaggio.stato || passaggio.statoLavoro || '').toLowerCase();
  return stato === 'annullato' || stato === 'eliminato';
}

/**
 * Stesso fitofarmaco anche se la riga Errore ha un id di magazzino diverso
 * o il nome breve («Folpan») al posto del nome in etichetta.
 */
function stessoProdottoConteggio(a, b) {
  const na = numeroConteggio(a);
  const nb = numeroConteggio(b);
  if (na && nb && na === nb) return true;
  if (a && b && a.prodottoId && b.prodottoId && String(a.prodottoId) === String(b.prodottoId)) return true;
  const nomeA = normalizzaNomeProdottoScheda((a && (a.nome || a.prodotto)) || '');
  const nomeB = normalizzaNomeProdottoScheda((b && (b.nome || b.prodotto)) || '');
  if (nomeA && nomeA === nomeB) return true;
  if (na && nb && na !== nb) return false;
  if (!nomeA || !nomeB) return false;
  const corto = nomeA.length <= nomeB.length ? nomeA : nomeB;
  const lungo = nomeA.length <= nomeB.length ? nomeB : nomeA;
  return corto.length >= 5 && lungo.includes(corto);
}

function passaggiStessoProdotto(input, dataLimite) {
  const riga = input.riga || {};
  const trattamento = input.trattamento || {};
  const corrente = {
    prodottoId: riga.prodottoId || null,
    nome: riga.prodotto || riga.nome || '',
    numeroRegistrazioneLetto: numeroConteggio(riga),
    terrenoId: trattamento.terrenoId || riga.terrenoId || null
  };
  const idCorrente = trattamento.id || riga.id || null;
  return (Array.isArray(input.precedenti) ? input.precedenti : []).filter((p) => {
    if (passaggioFuoriConteggio(p)) return false;
    if (idCorrente && p.id && String(p.id) === String(idCorrente)) return false;
    const d = dataGiorno(p.data);
    if (!d || (dataLimite && d.getTime() > dataLimite.getTime())) return false;
    if (!stessoCampo(corrente, p) && (corrente.terrenoId || p.terrenoId)) return false;
    return stessoProdottoConteggio(corrente, p);
  });
}

function firmaMassimo(riga) {
  return JSON.stringify((riga && riga.max_trattamenti || []).map((v) => ({
    numero: v && v.numero != null ? v.numero : null,
    periodo: (v && v.periodo) || '',
    condizione: (v && v.condizione) || ''
  })));
}

/** Vero se ogni riga candidata ha lo stesso max_trattamenti, e quel massimo c'è. */
function stessoMassimo(righe) {
  if (!righe || !righe.length) return false;
  const firme = righe.map(firmaMassimo);
  if (new Set(firme).size !== 1) return false;
  return (righe[0].max_trattamenti || []).some((v) => v && numeroFinito(v.numero) != null);
}

/**
 * Quanti passaggi dello stesso prodotto contano già, e quanti ne restano dopo questo.
 * `restanti` non scende sotto 0. Lista vuota se in etichetta il massimo non c'è.
 * @returns {Array<{ ordinale: number, massimo: number, restanti: number, periodo: string, nota: string, condizione: string, oltre: boolean }>}
 */
export function conteggioTrattamentiEtichetta(input = {}, rigaEtichetta = {}) {
  const voci = (rigaEtichetta.max_trattamenti || []).filter((v) => v && numeroFinito(v.numero) != null);
  if (!voci.length) return [];
  const data = dataGiorno(input.trattamento && input.trattamento.data) || dataGiorno(input.oggi) || dataGiorno(new Date());
  return voci.map((voce) => {
    const finestra = finestraPeriodo(voce.periodo, data);
    const passaggi = passaggiStessoProdotto(input, data).filter((p) => {
      const d = dataGiorno(p.data);
      if (!d) return false;
      if (finestra.tipo === 'anno') return d.getFullYear() === finestra.anno;
      const delta = giorniTra(d, data);
      return delta != null && delta >= 0 && delta <= finestra.giorni;
    });
    const ordinale = passaggi.length + 1;
    const massimo = Number(voce.numero);
    return {
      ordinale,
      massimo,
      restanti: Math.max(0, massimo - ordinale),
      periodo: voce.periodo || '',
      nota: notaPeriodo(voce.periodo),
      condizione: String(voce.condizione || '').trim(),
      oltre: ordinale > massimo
    };
  });
}

function testoRestanti(nome, voce) {
  const periodo = etichettaPeriodoMassimo(voce.periodo);
  const chi = nome ? nome + ': ' : '';
  return chi + 'sarebbe il ' + voce.ordinale + '° trattamento nell\'anno su questo terreno; in etichetta al massimo '
    + formattaNumeroIt(voce.massimo) + (periodo ? ' ' + periodo : '') + ', ne restano ' + voce.restanti + ' dopo questo';
}

function controllaMassimo(input, rigaEtichetta, motivi) {
  const valutate = conteggioTrattamentiEtichetta(input, rigaEtichetta);
  if (!valutate.length) return;
  const oltreTutte = valutate.every((v) => v.oltre);
  if (oltreTutte) {
    const prima = valutate[0];
    const periodoTesto = prima.nota ? '' : etichettaPeriodoMassimo(prima.periodo);
    const pezzi = [
      prima.ordinale + '° trattamento nell\'anno: in etichetta al massimo ' + formattaNumeroIt(prima.massimo) + (periodoTesto ? ' ' + periodoTesto : '')
    ];
    if (prima.nota) pezzi.push(prima.nota);
    if (prima.condizione) pezzi.push('condizione: ' + prima.condizione);
    motivi.push(motivo('troppi_trattamenti', 'rosso', 'massimo', pezzi.join('; ')));
    return;
  }
  const note = [...new Set(valutate.map((v) => v.nota).filter(Boolean))];
  if (note.length) {
    motivi.push(motivo('periodo_conteggio', null, 'massimo', note.join('; ')));
  }
  if (input.mostraRestanti === true) {
    const nome = String((input.riga && (input.riga.prodotto || input.riga.nome)) || '').trim();
    valutate.forEach((voce) => {
      if (voce.oltre) return;
      motivi.push(motivo('trattamenti_restanti', null, 'massimo', testoRestanti(nome, voce)));
    });
  }
}

function etichettaPeriodoMassimo(periodo) {
  const n = normalizzaNomeColtura(periodo);
  if (!n || n === 'anno') return "all'anno";
  if (n === 'ogni 2 anni') return 'ogni 2 anni';
  if (n === 'stagione') return 'a stagione';
  if (n === 'ciclo') return 'a ciclo';
  return String(periodo).trim();
}

function controllaIntervallo(input, rigaEtichetta, motivi) {
  const voci = (rigaEtichetta.intervallo_giorni || []).filter((v) => v && numeroFinito(v.min) != null);
  if (!voci.length) return;
  const data = dataGiorno(input.trattamento && input.trattamento.data);
  if (!data) return;
  const precedenti = passaggiStessoProdotto(input, data)
    .map((p) => dataGiorno(p.data))
    .filter((d) => d && d.getTime() <= data.getTime())
    .sort((a, b) => b.getTime() - a.getTime());
  if (!precedenti.length) return;
  const ultimo = precedenti[0];
  const giorni = giorniTra(ultimo, data);
  const sottoTutte = voci.every((v) => giorni < Number(v.min));
  if (!sottoTutte) return;
  const minimo = Math.min(...voci.map((v) => Number(v.min)));
  motivi.push(motivo(
    'intervallo_corto',
    'rosso',
    'intervallo',
    'Passaggio a ' + giorni + ' giorni dal precedente: in etichetta almeno ' + formattaNumeroIt(minimo)
  ));
}

function dataRevoca(stato) {
  return dataGiorno(stato.dataDecorrenzaRevoca) || dataGiorno(stato.dataDecretoRevoca);
}

function controllaStato(input, motivi) {
  const stato = input.statoProdotto;
  if (!stato || typeof stato !== 'object') return;
  const cls = classificaStatoAmministrativo(stato.stato);
  const dataT = dataGiorno(input.trattamento && input.trattamento.data) || dataGiorno(input.oggi);
  const oggi = dataGiorno(input.oggi) || dataGiorno(new Date());
  const scadenza = dataGiorno(stato.dataScadenzaAutorizzazione);
  const revoca = dataRevoca(stato);
  const smaltimento = dataGiorno(stato.smaltimentoScorteFino);

  if (cls === 'non_verificato') {
    motivi.push(motivo('stato_non_verificato', 'grigio', null, 'Stato del prodotto non verificato'));
  }

  if ((cls === 'revocato' || cls === 'sospeso') && dataT) {
    const parola = cls === 'sospeso' ? 'sospeso' : 'revocato';
    const dal = revoca ? formattaDataIt(revoca) : '';
    const quandoTrattamento = formattaDataIt(dataT);
    if (!revoca || giorniTra(revoca, dataT) >= 0) {
      const inSmaltimento = smaltimento && revoca && giorniTra(revoca, dataT) >= 0 && giorniTra(dataT, smaltimento) >= 0;
      if (inSmaltimento) {
        motivi.push(motivo(
          'smaltimento',
          'giallo',
          null,
          'Prodotto ' + parola + (dal ? ' dal ' + dal : '') + ': smaltimento scorte fino al ' + formattaDataIt(smaltimento)
        ));
      } else {
        const inPianificazione = !!(input.controlli && input.controlli.carenza === false);
        motivi.push(motivo(
          'prodotto_' + parola,
          'rosso',
          null,
          inPianificazione
            ? ('Prodotto ' + parola + (dal ? ' dal ' + dal : '') + ': non si può usare')
            : ('Prodotto ' + parola + (dal ? ' dal ' + dal : '') + ': il trattamento è del ' + quandoTrattamento)
        ));
      }
    } else {
      motivi.push(motivo(
        'revoca_successiva',
        null,
        null,
        'Prodotto ' + parola + ' dal ' + dal + ': il trattamento è precedente a quella data'
      ));
    }
  }

  if (scadenza && dataT && giorniTra(scadenza, dataT) > 0 && (cls === 'autorizzato' || cls === 'scaduto')) {
    motivi.push(motivo(
      'autorizzazione_scaduta',
      'rosso',
      null,
      'Autorizzazione scaduta il ' + formattaDataIt(scadenza) + ': il trattamento è del ' + formattaDataIt(dataT)
    ));
  } else if (cls === 'scaduto' && dataT && scadenza && giorniTra(dataT, scadenza) >= 0) {
    motivi.push(motivo(
      'scadenza_successiva',
      null,
      null,
      'Prodotto scaduto il ' + formattaDataIt(scadenza) + ': il trattamento è precedente a quella data'
    ));
  } else if (cls === 'scaduto' && !scadenza) {
    motivi.push(motivo('prodotto_scaduto', 'rosso', null, 'Prodotto scaduto: il trattamento è del ' + formattaDataIt(dataT)));
  }

  if (cls === 'autorizzato' && scadenza && oggi && giorniTra(oggi, scadenza) >= 0 && giorniTra(oggi, scadenza) <= GIORNI_AVVISO_SCADENZA) {
    const giaRosso = motivi.some((m) => m.codice === 'autorizzazione_scaduta');
    if (!giaRosso) {
      // Senza scheda dosi: resta grigio; la scadenza è solo una riga di testo in più.
      const senzaScheda = input.riconoscimento === 'senza_json'
        || motivi.some((m) => m && m.codice === 'scheda_mancante');
      motivi.push(motivo(
        'scadenza_vicina',
        senzaScheda ? null : 'giallo',
        null,
        'Autorizzazione in scadenza il ' + formattaDataIt(scadenza)
      ));
    }
  }

  // TODO: deroga (art. 53, uso eccezionale) e smaltimento scorte non sono nel CSV PROD_FTS
  // né nei JSON d'etichetta. Potranno arrivare da un campo esplicito degli open data del Ministero
  // o da un dato confermato in anagrafica. Non dedurli dallo stato amministrativo.
  const deroga = stato.deroga;
  if (deroga && typeof deroga === 'object' && (deroga.fino || deroga.testo)) {
    const pezzi = ['Uso in deroga'];
    if (deroga.testo) pezzi.push(String(deroga.testo).trim());
    if (deroga.fino) pezzi.push('fino al ' + formattaDataIt(deroga.fino));
    motivi.push(motivo('deroga', 'giallo', null, pezzi.join(' ')));
  }
}

export function valutaConformitaEtichetta(input = {}) {
  if (input.riconoscimento === 'non_riconosciuto') {
    return {
      colore: 'grigio',
      motivi: [motivo('prodotto_non_riconosciuto', 'grigio', null, 'Prodotto non riconosciuto: premi Leggi scheda')]
    };
  }
  if (input.riconoscimento === 'vuoto') {
    return { colore: 'grigio', motivi: [] };
  }
  const motivi = [];
  const trovato = trovaRigaEtichetta(input);
  if (trovato.blocco && trovato.blocco.codice === 'scheda_mancante') {
    trovato.blocco.testo = AIUTO_SCHEDA_ETICHETTA_MANCANTE;
  }
  let doseOk = false;
  if (trovato.blocco) {
    if (trovato.blocco.codice === 'scheda_mancante' && input.riconoscimento === 'senza_json') {
      trovato.blocco.testo = MSG_SCHEDA_NON_ANCORA_DISPONIBILE;
    }
    motivi.push(trovato.blocco);
  }
  if (trovato.riga) {
    const rigaDose = rigaConUnita(input.riga || {}, [trovato.riga], motivi);
    const bloccoUnita = motivi.some((m) => m.codice === 'unita_mancante');
    if (!bloccoUnita) doseOk = controllaDoseHa(rigaDose, trovato.riga, motivi);
    controllaDoseHl(input.trattamento || {}, rigaDose, trovato.riga, motivi, doseOk);
    if (!(input.controlli && input.controlli.carenza === false)) {
      controllaCarenza(input.trattamento || {}, trovato.riga, input.dataRaccolta, motivi);
    }
    controllaMassimo(input, trovato.riga, motivi);
    controllaIntervallo(input, trovato.riga, motivi);
  } else if (trovato.candidate && trovato.candidate.length) {
    const rigaDose = rigaConUnita(input.riga || {}, trovato.candidate, motivi);
    const bloccoUnita = motivi.some((m) => m.codice === 'unita_mancante');
    if (!bloccoUnita) {
      const gruppi = raggruppaDose(trovato.candidate);
      let tuttiOk = gruppi.length > 0;
      gruppi.forEach((gruppo) => {
        const locali = [];
        const ok = controllaDoseHa(rigaDose, gruppo[0], locali);
        controllaDoseHl(input.trattamento || {}, rigaDose, gruppo[0], locali, ok);
        if (!ok || locali.some((m) => m.colore === 'rosso' || m.colore === 'giallo' || m.colore === 'grigio')) tuttiOk = false;
        const prefisso = prefissoAvversita(gruppo);
        locali.forEach((m) => {
          if (prefisso && m.testo) m.testo = prefisso + m.testo;
          motivi.push(m);
        });
      });
      doseOk = tuttiOk;
    }
    if (input.mostraRestanti === true && stessoMassimo(trovato.candidate)) {
      controllaMassimo(input, trovato.candidate[0], motivi);
    }
  }
  controllaStato(input, motivi);
  return {
    colore: coloreDi(motivi, doseOk && !trovato.blocco),
    motivi
  };
}

export function valutaConformitaTrattamento(input = {}) {
  const trattamento = input.trattamento || {};
  const righe = Array.isArray(input.righe) ? input.righe : (Array.isArray(trattamento.prodotti) ? trattamento.prodotti : []);
  if (!righe.length) {
    return {
      colore: 'grigio',
      motivi: [motivo('scheda_mancante', 'grigio', null, AIUTO_SCHEDA_ETICHETTA_MANCANTE)]
    };
  }
  const esiti = righe.map((riga) => {
    const scheda = typeof input.schedaPerRiga === 'function'
      ? input.schedaPerRiga(riga)
      : input.scheda;
    const stato = typeof input.statoPerRiga === 'function'
      ? input.statoPerRiga(riga)
      : input.statoProdotto;
    const riconoscimento = typeof input.riconoscimentoPerRiga === 'function'
      ? input.riconoscimentoPerRiga(riga)
      : input.riconoscimento;
    const esito = valutaConformitaEtichetta({
      trattamento,
      riga,
      rigaEtichetta: typeof input.rigaEtichettaPerRiga === 'function' ? input.rigaEtichettaPerRiga(riga) : input.rigaEtichetta,
      scheda,
      vocabolario: input.vocabolario,
      statoProdotto: stato,
      precedenti: input.precedenti,
      dataRaccolta: input.dataRaccolta,
      oggi: input.oggi,
      riconoscimento,
      controlli: input.controlli,
      mostraRestanti: input.mostraRestanti
    });
    if (righe.length < 2) return esito;
    const nome = String(riga.prodotto || riga.nome || '').trim();
    return {
      colore: esito.colore,
      motivi: esito.motivi.map((m) => {
        if (!nome || !m || !m.testo || m.testo.startsWith(nome + ':')) return m;
        return { ...m, testo: nome + ': ' + m.testo };
      })
    };
  });
  const motivi = esiti.reduce((acc, esito) => acc.concat(esito.motivi || []), []);
  const doseOk = esiti.every((esito) => esito.colore === 'verde');
  return { colore: coloreDi(motivi, doseOk), motivi };
}

export const MOTIVO_CONFERMA_AVVERSITA = "Conferma l'avversità";

/** La riga è agganciata a una scheda etichetta (c'è il numero di registrazione). */
export function rigaLegataAScheda(riga) {
  const rif = riga && riga.riferimentoRiga;
  return !!String((riga && riga.numeroRegistrazioneLetto) || (rif && rif.numeroRegistrazione) || '').trim();
}

/**
 * Avversità prevista ma ancora da confermare. Se scelta dalla scheda etichetta è già confermata.
 * Una riga letta dal form può portare la risposta già calcolata in `confermaMancante`.
 */
export function rigaConConfermaAperta(riga) {
  if (!riga) return false;
  if (typeof riga.confermaMancante === 'boolean') return riga.confermaMancante;
  if (rigaHaConferma(riga)) return false;
  if (!String(riga.avversitaPianificata || '').trim()) return false;
  return !rigaLegataAScheda(riga);
}

/** Aggiunge «Conferma l'avversità» per le righe che la aspettano. */
export function conConfermeAperte(esito, righe) {
  const tutte = righe || [];
  const aperte = tutte.filter(rigaConConfermaAperta);
  if (!aperte.length) return esito;
  const base = esito || { colore: 'verde', motivi: [] };
  const motivi = (base.motivi || []).slice();
  aperte.forEach((riga) => {
    const nome = String(riga.prodotto || riga.nome || '').trim();
    motivi.push({
      codice: 'conferma_avversita',
      colore: 'giallo',
      campo: 'avversita',
      testo: (tutte.length > 1 && nome ? nome + ': ' : '') + MOTIVO_CONFERMA_AVVERSITA
    });
  });
  const colore = base.colore === 'verde' || !base.colore ? 'giallo' : base.colore;
  return { ...base, colore, motivi };
}

function rigaPerConformita(riga) {
  if (!riga || String(riga.avversita || '').trim()) return riga;
  const prevista = String(riga.avversitaPianificata || '').trim();
  return prevista ? { ...riga, avversita: prevista } : riga;
}

/**
 * Input di conformità di un record, uguale per tabella e form: stessa parola sullo stesso trattamento.
 * L'avversità prevista vale come avversità da controllare finché non ce n'è una confermata.
 */
export function inputConformitaRecord({ trattamento, righe, precedenti, dataRaccolta, legami, oggi } = {}) {
  const t = trattamento || {};
  return {
    trattamento: {
      id: t.id || null,
      data: t.data || null,
      terrenoId: t.terrenoId || null,
      specieUsata: t.specieUsata || '',
      acquaEttolitriPerEttaro: t.acquaEttolitriPerEttaro != null ? t.acquaEttolitriPerEttaro : null
    },
    righe: (Array.isArray(righe) ? righe : []).map(rigaPerConformita),
    precedenti: Array.isArray(precedenti) ? precedenti : [],
    dataRaccolta: dataRaccolta || null,
    oggi: oggi || new Date(),
    ...(legami || {})
  };
}

/** Esito del record intero, con le conferme d'avversità ancora aperte. */
export function valutaConformitaRecord(opzioni = {}) {
  const input = inputConformitaRecord(opzioni);
  return conConfermeAperte(valutaConformitaTrattamento(input), opzioni.righe);
}

export function primaDataRaccoltaDopo(dataTrattamento, candidati) {
  const inizio = dataGiorno(dataTrattamento);
  if (!inizio) return null;
  const dopo = (candidati || [])
    .map(dataGiorno)
    .filter((d) => d && d.getTime() >= inizio.getTime())
    .sort((a, b) => a.getTime() - b.getTime());
  return dopo[0] || null;
}

export function statoProdottoDaAnagrafica(prodotto) {
  if (!prodotto || typeof prodotto !== 'object') return null;
  const stato = prodotto.statoAmministrativoScheda || prodotto.stato || '';
  if (!String(stato).trim() && !prodotto.dataScadenzaAutorizzazioneScheda && !prodotto.dataScadenzaAutorizzazione) return null;
  const cls = classificaStatoAmministrativo(stato);
  const variazione = prodotto.dataVariazioneScheda || '';
  return {
    stato,
    dataScadenzaAutorizzazione: prodotto.dataScadenzaAutorizzazioneScheda || prodotto.dataScadenzaAutorizzazione || '',
    dataDecorrenzaRevoca: (cls === 'revocato' || cls === 'sospeso')
      ? (prodotto.dataDecorrenzaRevoca || variazione || '')
      : (prodotto.dataDecorrenzaRevoca || ''),
    dataDecretoRevoca: prodotto.dataDecretoRevoca || '',
    deroga: prodotto.deroga || null,
    smaltimentoScorteFino: prodotto.smaltimentoScorteFino || null
  };
}

export function messaggiDoseFuoriProdotti(prodotti, anagrafica, pacchetto) {
  const catalogo = Array.isArray(anagrafica) ? anagrafica : [];
  const schede = pacchetto && pacchetto.schede;
  const indice = pacchetto && pacchetto.indice;
  const messaggi = [];
  (prodotti || []).forEach((row) => {
    if (!row) return;
    const prod = row.prodottoId ? catalogo.find((item) => item && item.id === row.prodottoId) : null;
    let scheda = null;
    if (schede && typeof schede.get === 'function') {
      const n = numeroRegistrazioneRiga(row, prod, indice);
      scheda = n ? schede.get(n) || null : null;
    }
    const msg = messaggioDoseFuoriRiga(row, prod, scheda);
    if (msg) messaggi.push(msg);
  });
  return messaggi;
}

export function numeroRegistrazioneRiga(riga, anagrafica, indice) {
  const rif = riga && riga.riferimentoRiga;
  const dalRiga = rif && rif.numeroRegistrazione;
  const letto = (riga && riga.numeroRegistrazioneLetto) || (rif && rif.numeroRegistrazioneLetto);
  const dalProdotto = anagrafica && anagrafica.numeroRegistrazione;
  const esplicito = numeroFileEtichetta(dalRiga || letto || dalProdotto || '');
  if (esplicito) return esplicito;
  if (!indice) return '';
  const nome = (riga && (riga.prodotto || riga.nome)) || (rif && rif.nomeProdotto) || '';
  const trovato = trovaRegistrazionePerNome(nome, indice);
  return trovato.esito === 'unica' ? trovato.numero : '';
}

function riconoscimentoRiga(riga, numero, scheda) {
  if (scheda) return 'scheda';
  const nome = String((riga && (riga.prodotto || riga.nome)) || '').trim();
  if (!nome && !numero) return 'vuoto';
  if (numero) return 'senza_json';
  return 'non_riconosciuto';
}

export async function caricaPacchettoPerRighe(righe, anagraficaDi) {
  const indice = await caricaIndiceEtichette();
  const anag = typeof anagraficaDi === 'function' ? anagraficaDi : () => null;
  const numeri = (righe || []).map((riga) => numeroRegistrazioneRiga(riga, anag(riga), indice)).filter(Boolean);
  const pacchetto = await caricaSchedeRegistrazione(numeri);
  pacchetto.indice = indice;
  pacchetto.elenco = null;
  const senzaScheda = numeri.some((n) => !pacchetto.schede || !pacchetto.schede.get(n));
  if (senzaScheda) {
    try {
      pacchetto.elenco = await caricaElencoProdottiMinistero();
    } catch (e) {
      pacchetto.elenco = null;
    }
  }
  return pacchetto;
}

function statoDaVoceElenco(voce) {
  if (!voce) return null;
  const stato = String(voce.stato || '').trim();
  if (!stato && !voce.scadenza && !voce.decorrenza_revoca) return null;
  const cls = classificaStatoAmministrativo(stato);
  return {
    stato,
    dataScadenzaAutorizzazione: voce.scadenza || '',
    dataDecorrenzaRevoca: (cls === 'revocato' || cls === 'sospeso')
      ? (voce.decorrenza_revoca || '')
      : (voce.decorrenza_revoca || ''),
    dataDecretoRevoca: '',
    deroga: null,
    smaltimentoScorteFino: null
  };
}

export function legamiScheda(pacchetto, anagraficaDi) {
  const indice = pacchetto && pacchetto.indice;
  const elenco = pacchetto && pacchetto.elenco;
  const anag = typeof anagraficaDi === 'function' ? anagraficaDi : () => null;
  const schede = pacchetto && pacchetto.schede;
  return {
    vocabolario: pacchetto ? pacchetto.vocabolario : null,
    schedaPerRiga(riga) {
      const n = numeroRegistrazioneRiga(riga, anag(riga), indice);
      if (!n || !schede) return null;
      return schede.get(n) || null;
    },
    statoPerRiga(riga) {
      const daAnag = statoProdottoDaAnagrafica(anag(riga) || riga);
      if (daAnag) return daAnag;
      const n = numeroRegistrazioneRiga(riga, anag(riga), indice);
      return statoDaVoceElenco(voceElencoPerNumero(n, elenco));
    },
    riconoscimentoPerRiga(riga) {
      const n = numeroRegistrazioneRiga(riga, anag(riga), indice);
      const scheda = n && schede ? schede.get(n) : null;
      return riconoscimentoRiga(riga, n, scheda);
    }
  };
}

export async function caricaSchedeRegistrazione(numeri) {
  const schede = new Map();
  const ids = [...new Set((numeri || []).map((n) => numeroFileEtichetta(n)).filter(Boolean))];
  await Promise.all(ids.map(async (id) => {
    try {
      schede.set(id, await caricaSchedaEtichetta(id));
    } catch (e) {
      schede.set(id, null);
    }
  }));
  let vocabolario = null;
  try {
    vocabolario = await caricaVocabolarioColture();
  } catch (e) {
    vocabolario = null;
  }
  return { schede, vocabolario };
}

export function testiRossi(esito) {
  return (esito && esito.motivi || []).filter((m) => m && m.colore === 'rosso' && m.testo).map((m) => m.testo);
}

export function testiSegnalati(esito) {
  return (esito && esito.motivi || [])
    .filter((m) => m && (m.colore === 'rosso' || m.colore === 'giallo') && m.testo)
    .map((m) => m.testo);
}

export function chiediSalvaComunque(messaggi, confirmFn) {
  const lista = (messaggi || []).map((t) => String(t || '').trim()).filter(Boolean);
  if (!lista.length) return true;
  const chiedi = typeof confirmFn === 'function'
    ? confirmFn
    : ((testo) => (typeof window !== 'undefined' && window.confirm ? window.confirm(testo) : false));
  return !!chiedi(lista.join('\n') + '\n\nSalvare comunque?');
}

export function parolaConformita(esito) {
  const colore = esito && PAROLE[esito.colore] ? esito.colore : 'grigio';
  if (colore !== 'grigio') return PAROLE[colore];
  const motivi = (esito && esito.motivi) || [];
  if (motivi.some((m) => m && m.codice === 'da_compilare')) return PAROLA_DA_COMPILARE;
  const senza = motivi.some((m) => m && (m.codice === 'scheda_mancante' || m.codice === 'prodotto_non_riconosciuto'));
  return senza ? PAROLA_SENZA_SCHEDA : PAROLE.grigio;
}

function breveMotivoGrigio(m) {
  if (!m || !m.testo) return '';
  const t = String(m.testo);
  if (m.codice === 'riga_ambigua' || /scegli l'avversit/i.test(t)) return "scegli l'avversità";
  if (m.codice === 'unita_mancante' || /unit[aà] mancante/i.test(t)) return 'unità della dose';
  if (m.codice === 'dose_non_indicata' || /dose non indicata/i.test(t)) return 'dose non indicata';
  if (m.codice === 'prodotto_non_riconosciuto') return 'prodotto non riconosciuto';
  return t.replace(/^[^:]{0,80}:\s*/, '');
}

export function titoloBannerConformita(esito) {
  const parola = parolaConformita(esito);
  if (!esito || esito.colore !== 'grigio' || parola !== PAROLE.grigio) return parola;
  const primo = (esito.motivi || []).find((m) => m && m.colore === 'grigio' && m.testo);
  const breve = breveMotivoGrigio(primo);
  return breve ? 'Da completare: ' + breve : 'Da completare';
}

export function htmlSemaforoConformita(esito, opzioni = {}) {
  const colore = esito && CLASSI[esito.colore] ? esito.colore : 'grigio';
  const parola = parolaConformita(esito);
  const testi = (esito && esito.motivi || [])
    .map((m) => m && m.testo)
    .filter((t) => t && t !== parola);
  const label = [parola, ...testi].join('. ');
  let taglia = '';
  if (opzioni.taglia === 'banner') taglia = ' gfv-semaforo--banner';
  else if (opzioni.taglia === 'cella') taglia = ' gfv-semaforo--cella';
  else if (opzioni.taglia === 'riga') taglia = ' gfv-semaforo--riga';
  else if (opzioni.piccolo) taglia = ' gfv-semaforo--sm';
  return '<span class="gfv-semaforo gfv-semaforo--' + CLASSI[colore] + taglia + '" role="img" aria-label="'
    + esc(label) + '" title="' + esc(label) + '"></span>';
}

export function htmlBannerConformita(esito) {
  const colore = esito && CLASSI[esito.colore] ? esito.colore : 'grigio';
  const titolo = titoloBannerConformita(esito);
  const voce = (esito && esito.motivi) || [];
  const lista = voce.filter((m) => m && m.colore && m.testo);
  const note = voce.filter((m) => m && !m.colore && m.testo);
  const ul = lista.map((m) => '<li>' + esc(m.testo) + '</li>').join('');
  const noteHtml = note.map((m) => '<p class="gfv-semaforo-banner-nota">' + esc(m.testo) + '</p>').join('');
  return '<div class="gfv-semaforo-banner gfv-semaforo-banner--' + CLASSI[colore] + '" data-colore="' + colore + '" role="status">'
    + htmlSemaforoConformita(esito, { taglia: 'banner' })
    + '<div class="gfv-semaforo-banner-testo">'
    + '<p class="gfv-semaforo-banner-titolo">' + esc(titolo) + '</p>'
    + (ul ? '<ul class="gfv-semaforo-banner-motivi">' + ul + '</ul>' : '')
    + noteHtml
    + '</div></div>';
}

export function htmlRiepilogoConformita(esito) {
  const colore = esito && PAROLE[esito.colore] ? esito.colore : 'grigio';
  const lista = (esito && esito.motivi || []).map((m) => '<li>' + esc(m.testo) + '</li>').join('');
  return '<div class="registro-conformita" data-colore="' + colore + '">'
    + '<span class="gfv-semaforo-inline">' + htmlSemaforoConformita(esito) + '<span class="gfv-semaforo-parola">' + esc(parolaConformita(esito)) + '</span></span>'
    + (lista ? '<ul class="registro-conformita-motivi">' + lista + '</ul>' : '')
    + '</div>';
}

export function htmlPallinoCampo(esito, campo) {
  const motivi = (esito && esito.motivi || []).filter((m) => m && m.campo === campo);
  if (!motivi.length) return '';
  let colore = 'grigio';
  motivi.forEach((m) => {
    const c = m.colore && RANK[m.colore] ? m.colore : 'grigio';
    if (RANK[c] > RANK[colore]) colore = c;
  });
  return htmlSemaforoConformita({ colore, motivi }, { piccolo: true });
}

export function htmlCellaAvvisi(esito, extraTesti) {
  const base = esito && esito.colore ? esito : {
    colore: 'grigio',
    motivi: [motivo('scheda_mancante', 'grigio', null, AIUTO_SCHEDA_ETICHETTA_MANCANTE)]
  };
  const extra = (Array.isArray(extraTesti) ? extraTesti : String(extraTesti || '').split(';'))
    .map((t) => String(t || '').trim())
    .filter(Boolean);
  const fuso = {
    colore: base.colore,
    motivi: (base.motivi || []).concat(extra.map((testo) => motivo('avviso_precedente', null, null, testo)))
  };
  return {
    html: '<span class="gfv-semaforo-inline">' + htmlSemaforoConformita(fuso, { taglia: 'cella' }) + '<span class="gfv-semaforo-parola">' + esc(parolaConformita(base)) + '</span></span>',
    rowClass: base.colore === 'rosso' ? 'gfv-row-alert--red' : ''
  };
}
